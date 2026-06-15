import { serve } from "@hono/node-server";
import { Hono } from "hono";
import { cors } from "hono/cors";
import { logger } from "./logging/logger.js";
import { DEFAULT_AGENT_PORT } from "@obelisk/common";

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
    return c.json(state);
  } catch (err) {
    return c.json({ error: String(err) }, 500);
  }
});

app.get("/api/market/state", async (c) => {
  try {
    const { getMarketData } = await import("./bybit/market-data.js");
    const data = await getMarketData();
    return c.json(data);
  } catch (err) {
    return c.json({ error: String(err) }, 500);
  }
});

app.get("/api/strategy/signal", async (c) => {
  try {
    const { evaluateSignal } = await import("./strategy/signals.js");
    const signal = await evaluateSignal();
    return c.json(signal);
  } catch (err) {
    return c.json({ error: String(err) }, 500);
  }
});

app.get("/api/positions", async (c) => {
  try {
    const { getPositions } = await import("./perps/pike.js");
    const positions = await getPositions();
    return c.json(positions);
  } catch (err) {
    return c.json({ error: String(err) }, 500);
  }
});

const port = parseInt(process.env.PORT || String(DEFAULT_AGENT_PORT), 10);

serve({ fetch: app.fetch, port }, (info) => {
  logger.info({ port: info.port }, "Obelisk API server started");
});

export default app;
