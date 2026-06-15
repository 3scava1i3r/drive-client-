import { createPublicClient, http } from "viem";
import { CHAIN_IDS, CONTRACTS, env } from "./config.js";

const MANTLE_CHAIN = {
  id: CHAIN_IDS["mantle"],
  name: "Mantle",
  nativeCurrency: { name: "MNT", symbol: "MNT", decimals: 18 },
  rpcUrls: { default: { http: [env.MANTLE_RPC_URL] } },
} as const;

const MANTLE_SEPOLIA = {
  id: CHAIN_IDS["mantle-sepolia"],
  name: "Mantle Sepolia",
  nativeCurrency: { name: "MNT", symbol: "MNT", decimals: 18 },
  rpcUrls: { default: { http: [env.MANTLE_SEPOLIA_RPC_URL] } },
} as const;

async function test() {
  console.log("\n🔍 OBelisk Integration Test");
  console.log("==========================");

  // 1. Test Bybit API
  console.log("\n1️⃣  Testing Bybit API...");
  try {
    const resp = await fetch(
      "https://api.bybit.com/v5/market/tickers?category=linear&symbol=MNTUSDT",
    );
    const data = await resp.json();
    const ticker = data.result.list[0];
    console.log(`   MNT Price: $${ticker.lastPrice}`);
    console.log(`   Funding Rate: ${ticker.fundingRate}`);
    console.log(`   24h Volume: ${ticker.volume24h}`);
    console.log("   ✅ Bybit API works");
  } catch (err) {
    console.error("   ❌ Bybit API failed:", err);
  }

  // 2. Test strategy signal
  console.log("\n2️⃣  Testing strategy signal...");
  try {
    const { evaluateSignal } = await import("./strategy/signals.js");
    const signal = await evaluateSignal();
    console.log(`   Signal: ${signal.direction || "NONE"}`);
    console.log(`   Confidence: ${(signal.confidence * 100).toFixed(0)}%`);
    console.log(`   Reason: ${signal.reason}`);
    console.log("   ✅ Strategy works");
  } catch (err) {
    console.error("   ❌ Strategy failed:", err);
  }

  // 3. Test Mantle Mainnet RPC
  console.log("\n3️⃣  Testing Mantle Mainnet RPC...");
  try {
    const client = createPublicClient({
      chain: MANTLE_CHAIN,
      transport: http(),
    });
    const block = await client.getBlockNumber();
    console.log(`   Latest block: ${block}`);
    console.log("   ✅ Mantle RPC works");
  } catch (err) {
    console.error("   ❌ Mantle RPC failed:", err);
  }

  // 4. Test Mantle Sepolia RPC
  console.log("\n4️⃣  Testing Mantle Sepolia RPC...");
  try {
    const client = createPublicClient({
      chain: MANTLE_SEPOLIA,
      transport: http(),
    });
    const block = await client.getBlockNumber();
    console.log(`   Latest block: ${block}`);
    console.log("   ✅ Mantle Sepolia RPC works");
  } catch (err) {
    console.error("   ❌ Mantle Sepolia RPC failed:", err);
  }

  // 5. Test token balance read
  console.log("\n5️⃣  Testing MNT token read...");
  try {
    const client = createPublicClient({
      chain: MANTLE_CHAIN,
      transport: http(),
    });
    const erc20Abi = [
      { type: "function", name: "totalSupply", inputs: [], outputs: [{ type: "uint256" }], stateMutability: "view" },
      { type: "function", name: "decimals", inputs: [], outputs: [{ type: "uint8" }], stateMutability: "view" },
    ] as const;
    const decimals = await client.readContract({
      address: CONTRACTS.MNT,
      abi: erc20Abi,
      functionName: "decimals",
    });
    const supply = await client.readContract({
      address: CONTRACTS.MNT,
      abi: erc20Abi,
      functionName: "totalSupply",
    });
    console.log(`   MNT decimals: ${decimals}`);
    console.log(`   MNT total supply: ${(Number(supply) / 10 ** decimals).toLocaleString()}`);
    console.log("   ✅ MNT token readable");
  } catch (err) {
    console.error("   ❌ MNT read failed:", err);
  }

  console.log("\n==========================");
  console.log("✅ Integration test complete");
}

test().catch(console.error);
