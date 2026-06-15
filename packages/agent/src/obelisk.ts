import { env, CONTRACTS } from "./config.js";
import { logger } from "./logging/logger.js";
import { runCycle } from "./loop/main.js";

const INTERVAL_MS = 60_000;

export async function runDaemon(vaultAddress: `0x${string}`, perpToken: `0x${string}`) {
  const config = {
    vaultAddress,
    perpToken,
    agentAddress: (await import("viem/accounts")).privateKeyToAccount(env.AGENT_PRIVATE_KEY!).address,
    maxLeverage: 20,
    preferredLeverage: 2,
    maxPositionPct: 20,
    stopLossPct: 5,
  };

  let cycle = 0;
  logger.info({ vaultAddress, perpToken, interval: INTERVAL_MS }, "Daemon starting");

  while (true) {
    const abort = new AbortController();
    const timer = setTimeout(() => abort.abort(), INTERVAL_MS - 1000);

    try {
      cycle++;
      await runCycle(config, cycle);
    } catch (err) {
      logger.error({ cycle, err }, "Daemon cycle failed, continuing...");
    }

    await new Promise<void>((resolve) => {
      const handle = setTimeout(resolve, INTERVAL_MS);
      abort.signal.addEventListener("abort", () => {
        clearTimeout(handle);
        resolve();
      });
    }).finally(() => clearTimeout(timer));
  }
}
