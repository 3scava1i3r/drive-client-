import { serve } from "@hono/node-server";
import { Hono, Context } from "hono";
import { cors } from "hono/cors";
import { readFileSync } from "fs";
import { join, extname } from "path";
import { logger } from "./logging/logger.js";
import { DEFAULT_AGENT_PORT } from "@obelisk/common";

const DIST = "packages/dashboard/dist";
const MIME_TYPES: Record<string, string> = {
  ".html": "text/html",
  ".js": "application/javascript",
  ".css": "text/css",
  ".json": "application/json",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".svg": "image/svg+xml",
  ".ico": "image/x-icon",
};

function serveDashboardFile(c: Context, filePath: string) {
  try {
    const content = readFileSync(filePath);
    const ext = extname(filePath);
    return c.body(content, 200, { "Content-Type": MIME_TYPES[ext] || "application/octet-stream" });
  } catch {
    return undefined;
  }
}

const app = new Hono();

app.use("/*", cors());

app.get("/health", (c) => c.json({ status: "ok", agent: "obelisk" }));

app.get("/api/vault/state", async (c) => {
  const vaultAddr = c.req.query("address");
  if (!vaultAddr) {
    return c.json({ error: "vault address required" }, 400);
  }
  try {
    const { getVaultState } = await import("./vault/client.js");
    const state = await getVaultState(vaultAddr as `0x${string}`);
    return c.json({
      vaultAddress: vaultAddr,
      assetSymbol: "USDC",
      depositAmount: (Number(state.positionValue) / 1e6).toFixed(2),
      depositValueUsd: state.totalUsd.toFixed(2),
      principalBaselineUsd: (Number(state.baseline) / 1e6).toFixed(2),
      claimableYieldUsd: state.claimableUsd.toFixed(2),
      perTxCapUsd: (Number(state.perTxCap) / 1e6).toFixed(2),
      lastUpdate: new Date().toISOString(),
    });
  } catch (err) {
    return c.json({ error: String(err) }, 500);
  }
});

app.get("/api/market/state", async (c) => {
  try {
    const { getMarketData } = await import("./bybit/market-data.js");
    const data = await getMarketData();
    const closes = data.candles.map((c) => c.close);
    const highs = data.candles.map((c) => c.high);
    const lows = data.candles.map((c) => c.low);
    const priceChange24h = closes.length > 1 ? data.currentPrice - closes[0] : 0;
    const priceChangePercent24h = closes.length > 1 && closes[0] > 0 ? (priceChange24h / closes[0]) * 100 : 0;
    return c.json({
      price: data.currentPrice.toFixed(6),
      priceChange24h: priceChange24h.toFixed(6),
      priceChangePercent24h: priceChangePercent24h.toFixed(2),
      fundingRate: (data.funding?.rate ?? 0).toFixed(8),
      fundingRatePercent: ((data.funding?.rate ?? 0) * 100).toFixed(4) + "%",
      high24h: (highs.length > 0 ? Math.max(...highs) : data.currentPrice).toFixed(6),
      low24h: (lows.length > 0 ? Math.min(...lows) : data.currentPrice).toFixed(6),
      timestamp: new Date().toISOString(),
    });
  } catch (err) {
    return c.json({ error: String(err) }, 500);
  }
});

app.get("/api/strategy/signal", async (c) => {
  try {
    const { evaluateSignal } = await import("./strategy/signals.js");
    const signal = await evaluateSignal();
    return c.json({
      signal: signal.direction,
      confidence: signal.confidence,
      reasoning: signal.reason,
      ema20: signal.ema20.toFixed(6),
      ema50: signal.ema50.toFixed(6),
      rsi: signal.rsi,
      fundingRate: signal.fundingRate.toFixed(8),
      timestamp: new Date().toISOString(),
    });
  } catch (err) {
    return c.json({ error: String(err) }, 500);
  }
});

app.get("/api/positions", async (c) => {
  try {
    const { getPositions } = await import("./perps/pike.js");
    const positions = await getPositions();
    return c.json(positions.map((p) => ({
      positionId: String(p.id),
      symbol: String(p.token),
      side: p.isLong ? "Long" as const : "Short" as const,
      size: String(p.size),
      margin: String(p.margin),
      leverage: String(p.leverage),
      entryPrice: "0",
      markPrice: "0",
      pnl: String(p.pnl),
      pnlPercent: "0",
      timestamp: new Date().toISOString(),
    })));
  } catch (err) {
    return c.json({ error: String(err) }, 500);
  }
});

app.post("/api/faucet", async (c) => {
  const address = c.req.query("address");
  const amountParam = c.req.query("amount") || "50000";
  if (!address) {
    return c.json({ error: "address query param required" }, 400);
  }
  try {
    const { createPublicClient, createWalletClient, http, parseAbi } = await import("viem");
    const { privateKeyToAccount } = await import("viem/accounts");

    const anvilChain = {
      id: 31_337,
      name: "Anvil",
      nativeCurrency: { name: "ETH", symbol: "ETH", decimals: 18 },
      rpcUrls: { default: { http: ["http://localhost:8545"] } },
    } as const;

    const FAUCET_DEFAULTS = {
      TOKEN: "0x5FbDB2315678afecb367f032d93F642f64180aa3" as `0x${string}`,
      VAULT: "0xCf7Ed3AccA5a467e9e704C703E8D87F634Fb0Fc9" as `0x${string}`,
    };

    const faucetPk = (process.env.FAUCET_PRIVATE_KEY ||
      "0xac0974bec39a17e36ba4a6b4d238ff944bacb478cbed5efcae784d7bf4f2ff80") as `0x${string}`;
    const account = privateKeyToAccount(faucetPk);
    const wc = createWalletClient({ chain: anvilChain, transport: http("http://localhost:8545"), account });
    const pc = createPublicClient({ chain: anvilChain, transport: http("http://localhost:8545") });

    const amount = BigInt(amountParam) * BigInt(10) ** BigInt(18);
    const mintAbi = parseAbi(["function mint(address,uint256)"]);
    const approveAbi = parseAbi(["function approve(address,uint256) returns (bool)"]);

    const mintHash = await wc.writeContract({
      address: FAUCET_DEFAULTS.TOKEN,
      abi: mintAbi,
      functionName: "mint",
      args: [address as `0x${string}`, amount],
    });
    await pc.waitForTransactionReceipt({ hash: mintHash });

    const approveHash = await wc.writeContract({
      address: FAUCET_DEFAULTS.TOKEN,
      abi: approveAbi,
      functionName: "approve",
      args: [FAUCET_DEFAULTS.VAULT, amount],
    });
    await pc.waitForTransactionReceipt({ hash: approveHash });

    logger.info({ address, amount: amount.toString(), mintHash }, "Faucet minted tokens");
    return c.json({
      success: true,
      txHash: mintHash,
      approveHash,
      amount: amount.toString(),
      token: FAUCET_DEFAULTS.TOKEN,
    });
  } catch (err) {
    return c.json({ error: String(err) }, 500);
  }
});

app.get("/assets/*", (c) => {
  const result = serveDashboardFile(c, join(DIST, c.req.path));
  if (result) return result;
  return c.json({ error: "not found" }, 404);
});
app.get("/favicon.ico", (c) => {
  const result = serveDashboardFile(c, join(DIST, "favicon.ico"));
  if (result) return result;
  return c.json({ error: "not found" }, 404);
});
app.get("/*", (c) => {
  if (c.req.path.startsWith("/api/")) {
    return c.json({ error: "not found" }, 404);
  }
  const result = serveDashboardFile(c, join(DIST, "index.html"));
  if (result) return result;
  return c.json({ error: "not found" }, 404);
});

const port = parseInt(process.env.PORT || String(DEFAULT_AGENT_PORT), 10);

serve({ fetch: app.fetch, port }, (info) => {
  logger.info({ port: info.port }, "Obelisk API server started");
});

export default app;
