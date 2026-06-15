import {
  createPublicClient, createWalletClient, http,
  type Address, type Chain, parseAbi,
} from "viem";
import { privateKeyToAccount } from "viem/accounts";
import { getMarketData } from "./bybit/market-data.js";
import { evaluateSignal } from "./strategy/signals.js";
import { calculatePositionSize } from "./strategy/sizing.js";

const ANVIL_RPC = "http://localhost:8545";
const VAULT = "0xCf7Ed3AccA5a467e9e704C703E8D87F634fB0Fc9" as Address;
const ASSET = "0x5FbDB2315678afecb367f032d93F642f64180aa3" as Address;
const OWNER_PK = "0xac0974bec39a17e36ba4a6b4d238ff944bacb478cbed5efcae784d7bf4f2ff80" as `0x${string}`;

const anvilChain = {
  id: 31_337,
  name: "Anvil",
  nativeCurrency: { name: "ETH", symbol: "ETH", decimals: 18 },
  rpcUrls: { default: { http: [ANVIL_RPC] } },
} as const satisfies Chain;

const VAULT_ABI = parseAbi([
  "function owner() view returns (address)",
  "function agent() view returns (address)",
  "function getCurrentPositionValue() view returns (uint256)",
  "function getClaimableAmount() view returns (uint256)",
  "function principalBaseline() view returns (uint256)",
  "function perTxCap() view returns (uint256)",
  "function claim(uint256 amount, address recipient)",
  "function deposit(uint256 amount)",
  "function withdrawYield()",
]);
const ERC20_ABI = parseAbi([
  "function balanceOf(address) view returns (uint256)",
  "function approve(address,uint256) returns (bool)",
  "function decimals() view returns (uint8)",
]);
const MINT_ABI = parseAbi(["function mint(address,uint256)"]);

const account = privateKeyToAccount(OWNER_PK);

async function main() {
  console.log("\n═══════════════════════════════════");
  console.log("  OBelisk Full Pipeline Demo");
  console.log("═══════════════════════════════════\n");

  const pc = createPublicClient({ chain: anvilChain, transport: http(ANVIL_RPC) });
  const wc = createWalletClient({ chain: anvilChain, transport: http(ANVIL_RPC), account });

  // ── Phase 1: On-chain vault ──
  console.log("◆ PHASE 1 — Protection Vault (on anvil local chain)");
  console.log("─────────────────────────────────────");

  const decimals = await pc.readContract({ address: ASSET, abi: ERC20_ABI, functionName: "decimals" });
  const denom = 10n ** BigInt(decimals);

  const depositAmt = 50_000n * denom;
  const mint1 = await wc.writeContract({ address: ASSET, abi: MINT_ABI, functionName: "mint", args: [account.address, depositAmt] });
  await pc.waitForTransactionReceipt({ hash: mint1 });
  console.log(`  • Minted ${depositAmt / denom} TYA to vault owner`);

  const approve = await wc.writeContract({ address: ASSET, abi: ERC20_ABI, functionName: "approve", args: [VAULT, depositAmt] });
  await pc.waitForTransactionReceipt({ hash: approve });

  const deposit = await wc.writeContract({ address: VAULT, abi: VAULT_ABI, functionName: "deposit", args: [depositAmt] });
  await pc.waitForTransactionReceipt({ hash: deposit });
  console.log(`  • Deposited ${depositAmt / denom} TYA into vault (principal protected)`);

  // simulate yield
  const yieldAmt = 200n * denom;
  const mintYield = await wc.writeContract({ address: ASSET, abi: MINT_ABI, functionName: "mint", args: [VAULT, yieldAmt] });
  await pc.waitForTransactionReceipt({ hash: mintYield });
  console.log(`  • Simulated ${yieldAmt / denom} TYA yield → vault`);
  console.log("");

  const [posValue, claimable, baseline, cap] = await Promise.all([
    pc.readContract({ address: VAULT, abi: VAULT_ABI, functionName: "getCurrentPositionValue" }),
    pc.readContract({ address: VAULT, abi: VAULT_ABI, functionName: "getClaimableAmount" }),
    pc.readContract({ address: VAULT, abi: VAULT_ABI, functionName: "principalBaseline" }),
    pc.readContract({ address: VAULT, abi: VAULT_ABI, functionName: "perTxCap" }),
  ]);
  console.log(`  Position Value:  ${Number(posValue) / 1e18} TYA`);
  console.log(`  Principal Base:  ${Number(baseline) / 1e18} TYA`);
  console.log(`  Claimable Yield: ${Number(claimable) / 1e18} TYA`);
  console.log(`  Per-Tx Cap:      ${Number(cap) / 1e18} TYA`);
  if (claimable > 0n) {
    const claim = await wc.writeContract({ address: VAULT, abi: VAULT_ABI, functionName: "claim", args: [claimable, account.address] });
    await pc.waitForTransactionReceipt({ hash: claim });
    console.log(`  ✅ Agent claimed ${Number(claimable) / 1e18} TYA yield → owner`);
  }

  // ── Phase 2: Market data ──
  console.log("\n◆ PHASE 2 — Market Data (Bybit live)");
  console.log("─────────────────────────────────────");
  const market = await getMarketData();
  console.log(`  MNT: $${market.currentPrice}`);
  console.log(`  Funding: ${(market.funding?.rate ?? 0) * 100}%`);
  console.log(`  Candles: ${market.candles.length} (4h, spot)`);

  // ── Phase 3: Strategy ──
  console.log("\n◆ PHASE 3 — Strategy Signal");
  console.log("─────────────────────────────────────");
  const signal = await evaluateSignal();
  console.log(`  Direction:  ${signal.direction ?? "NONE"}`);
  console.log(`  Confidence: ${(signal.confidence * 100).toFixed(0)}%`);
  console.log(`  Reason:     ${signal.reason}`);

  // ── Phase 4: Position sizing ──
  console.log("\n◆ PHASE 4 — Position Sizing (simulated)");
  console.log("─────────────────────────────────────");
  const vaultCapital = Number(claimable > 0n ? claimable : posValue) / 1e18;
  const size = calculatePositionSize({
    capitalUsd: vaultCapital,
    riskPct: 2,
    stopDistancePct: 5,
    maxPositionPct: 20,
  });

  if (signal.direction) {
    const lev = 2;
    const collateral = Math.floor(size / lev * 1e6);
    console.log(`  Capital:      $${vaultCapital.toFixed(2)}`);
    console.log(`  Risk Budget:  2% ($${(vaultCapital * 0.02).toFixed(2)})`);
    console.log(`  Position:     ${signal.direction} ${size.toFixed(2)} USDT @ ${lev}x`);
    console.log(`  Collateral:   ${collateral / 1e6} USDC`);
    console.log(`  → WOULD EXECUTE on PikePerps (mainnet only)`);
  } else {
    console.log(`  No trade — ${signal.reason}`);
  }

  console.log("\n═══════════════════════════════════");
  console.log("  ✅ Demo complete — all systems go");
  console.log("═══════════════════════════════════\n");
}

main().catch((err) => {
  console.error("❌ Demo failed:", err);
  process.exit(1);
});
