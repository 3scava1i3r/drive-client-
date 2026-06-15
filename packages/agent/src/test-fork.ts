import {
  createPublicClient, createWalletClient, http,
  type Address, type Chain, parseAbi,
} from "viem";
import { privateKeyToAccount } from "viem/accounts";
import { getMarketData } from "./bybit/market-data.js";
import { evaluateSignal } from "./strategy/signals.js";
import { calculatePositionSize } from "./strategy/sizing.js";
import { CONTRACTS } from "./config.js";

const ANVIL_RPC = "http://localhost:8545";
const ANVIL_PK = "0xac0974bec39a17e36ba4a6b4d238ff944bacb478cbed5efcae784d7bf4f2ff80" as `0x${string}`;
const VAULT_HARNESS = process.env.VAULT_HARNESS_ADDRESS as Address | undefined;

const anvilChain = {
  id: 31_337,
  name: "Anvil",
  nativeCurrency: { name: "MNT", symbol: "MNT", decimals: 18 },
  rpcUrls: { default: { http: [ANVIL_RPC] } },
} as const satisfies Chain;

const VAULT_ABI = parseAbi([
  "function owner() view returns (address)",
  "function agent() view returns (address)",
  "function vaultAsset() view returns (address)",
  "function rateFeed() view returns (address)",
  "function getCurrentPositionValue() view returns (uint256)",
  "function getClaimableAmount() view returns (uint256)",
  "function principalBaseline() view returns (uint256)",
  "function perTxCap() view returns (uint256)",
  "function claim(uint256 amount, address recipient)",
  "function deposit(uint256 amount)",
]);
const ERC20_ABI = parseAbi([
  "function balanceOf(address) view returns (uint256)",
  "function decimals() view returns (uint8)",
  "function approve(address,uint256) returns (bool)",
]);
const FEED_ABI = parseAbi([
  "function latestRoundData() view returns (uint80, int256, uint256, uint256, uint80)",
  "function decimals() view returns (uint8)",
]);

async function main() {
  if (!VAULT_HARNESS) {
    console.error("❌ VAULT_HARNESS_ADDRESS env var not set");
    process.exit(1);
  }

  console.log("\n═══════════════════════════════════════════");
  console.log("  OBELISK Fork Demo — Real Chain + Live Data");
  console.log("═══════════════════════════════════════════\n");

  const pc = createPublicClient({ chain: anvilChain, transport: http(ANVIL_RPC) });
  const wc = createWalletClient({ chain: anvilChain, transport: http(ANVIL_RPC), account: privateKeyToAccount(ANVIL_PK) });

  // ── Phase 1: On-chain vault state (real USDC + real feed) ──
  console.log("◆ PHASE 1 — Protection Vault (Mantle Mainnet Fork)");
  console.log("────────────────────────────────────────────────────");

  // Verify deployed addresses
  const [owner, agent, vaultAsset, rateFeed] = await Promise.all([
    pc.readContract({ address: VAULT_HARNESS, abi: VAULT_ABI, functionName: "owner" }),
    pc.readContract({ address: VAULT_HARNESS, abi: VAULT_ABI, functionName: "agent" }),
    pc.readContract({ address: VAULT_HARNESS, abi: VAULT_ABI, functionName: "vaultAsset" }),
    pc.readContract({ address: VAULT_HARNESS, abi: VAULT_ABI, functionName: "rateFeed" }),
  ]);

  const usdcMatch = vaultAsset.toLowerCase() === CONTRACTS.USDC.toLowerCase();
  const feedMatch = rateFeed.toLowerCase() === CONTRACTS.FEED_USDC_USD.toLowerCase();
  console.log(`  Vault:        ${VAULT_HARNESS}`);
  console.log(`  Owner:        ${owner}${owner.toLowerCase() === privateKeyToAccount(ANVIL_PK).address.toLowerCase() ? " (us)" : ""}`);
  console.log(`  Agent:        ${agent}`);
  console.log(`  Vault Asset:  ${vaultAsset} ${usdcMatch ? "✅ USDC" : "⚠️ unknown"}`);
  console.log(`  Rate Feed:    ${rateFeed} ${feedMatch ? "✅ USDC/USD" : "⚠️ unknown"}`);

  // Read Chainlink feed
  const feedDecimals = await pc.readContract({ address: rateFeed, abi: FEED_ABI, functionName: "decimals" });
  const [, feedAnswer, , feedUpdatedAt,] = await pc.readContract({ address: rateFeed, abi: FEED_ABI, functionName: "latestRoundData" });
  const feedPrice = Number(feedAnswer) / 10 ** feedDecimals;
  const feedAge = Math.floor((Date.now() / 1000) - Number(feedUpdatedAt));
  console.log(`  Chainlink Feed: $${feedPrice.toFixed(6)} (${feedAge}s old, decimals=${feedDecimals})`);

  // Read vault balances
  const assetDecimals = await pc.readContract({ address: vaultAsset, abi: ERC20_ABI, functionName: "decimals" });
  const vaultBalance = await pc.readContract({ address: vaultAsset, abi: ERC20_ABI, functionName: "balanceOf", args: [VAULT_HARNESS] });
  const vaultBalanceFormatted = Number(vaultBalance) / 10 ** assetDecimals;
  console.log(`  Vault USDC balance: ${vaultBalanceFormatted.toLocaleString()} USDC`);

  // Read vault state
  const [posValue, claimable, baseline, cap] = await Promise.all([
    pc.readContract({ address: VAULT_HARNESS, abi: VAULT_ABI, functionName: "getCurrentPositionValue" }),
    pc.readContract({ address: VAULT_HARNESS, abi: VAULT_ABI, functionName: "getClaimableAmount" }),
    pc.readContract({ address: VAULT_HARNESS, abi: VAULT_ABI, functionName: "principalBaseline" }),
    pc.readContract({ address: VAULT_HARNESS, abi: VAULT_ABI, functionName: "perTxCap" }),
  ]);

  const scale = 10 ** assetDecimals;
  console.log(`  ─────────────────────────────────────`);
  console.log(`  Position Value:            $${(Number(posValue) / scale).toLocaleString()}`);
  console.log(`  Principal Baseline:        $${(Number(baseline) / scale).toLocaleString()}`);
  console.log(`  Claimable Yield:           $${(Number(claimable) / scale).toLocaleString()}`);
  console.log(`  Per-Tx Cap:                ${(Number(cap) / scale).toLocaleString()} USDC`);

  // Claim yield
  if (claimable > 0n) {
    console.log(`  ─────────────────────────────────────`);
    console.log(`  ◆ Agent claiming ${(Number(claimable) / scale).toLocaleString()} USDC yield...`);
    const claimHash = await wc.writeContract({
      address: VAULT_HARNESS,
      abi: VAULT_ABI,
      functionName: "claim",
      args: [claimable, privateKeyToAccount(ANVIL_PK).address],
    });
    const claimReceipt = await pc.waitForTransactionReceipt({ hash: claimHash });
    console.log(`  ✅ Claimed — tx: ${claimReceipt.transactionHash}`);
  }

  // ── Phase 2: Market data (Bybit live) ──
  console.log("\n◆ PHASE 2 — Market Data (Bybit Live)");
  console.log("─────────────────────────────────────");
  const market = await getMarketData();
  console.log(`  MNT: $${market.currentPrice}`);
  console.log(`  Funding Rate: ${((market.funding?.rate ?? 0) * 100).toFixed(4)}%`);
  console.log(`  Candles: ${market.candles.length} (4h, spot)`);

  // ── Phase 3: Strategy signal ──
  console.log("\n◆ PHASE 3 — Strategy Signal");
  console.log("─────────────────────────────");
  const signal = await evaluateSignal();
  console.log(`  Direction:  ${signal.direction ?? "NONE"}`);
  console.log(`  Confidence: ${(signal.confidence * 100).toFixed(0)}%`);
  console.log(`  Reason:     ${signal.reason}`);

  // ── Phase 4: Position sizing ──
  console.log("\n◆ PHASE 4 — Position Sizing");
  console.log("─────────────────────────────");
  const vaultCapital = Number(claimable > 0n ? claimable : posValue) / 1e6;
  const size = calculatePositionSize({
    capitalUsd: vaultCapital,
    riskPct: 2,
    stopDistancePct: 5,
    maxPositionPct: 20,
  });

  if (signal.direction) {
    const lev = 2;
    const collateral = Math.floor(size / lev * 1e6);
    console.log(`  Claimable Capital: $${vaultCapital.toFixed(2)}`);
    console.log(`  Risk Budget:       2% ($${(vaultCapital * 0.02).toFixed(2)})`);
    console.log(`  Position:          ${signal.direction} ${size.toFixed(2)} USDC @ ${lev}x`);
    console.log(`  Collateral:        ${(collateral / 1e6).toFixed(2)} USDC`);
    console.log(`  → WOULD EXECUTE on PikePerps (${CONTRACTS.PIKEPERPS_TRADING})`);
    console.log(`    (mainnet-only — fork has no sequencer for executions)`);
  } else {
    console.log(`  No trade — ${signal.reason}`);
  }

  // ── Summary ──
  console.log("\n═══════════════════════════════════════════");
  console.log("  ✅ Fork demo complete");
  console.log("═══════════════════════════════════════════\n");
  console.log(`  Real USDC token:      ${CONTRACTS.USDC}`);
  console.log(`  Real USDC/USD feed:   ${CONTRACTS.FEED_USDC_USD}`);
  console.log(`  Live Bybit market:    MNT @ $${market.currentPrice}`);
  console.log(`  Strategy:             ${signal.direction ?? "HOLD"} @ ${(signal.confidence * 100).toFixed(0)}%`);
}

main().catch((err) => {
  console.error("❌ Fork demo failed:", err);
  process.exit(1);
});
