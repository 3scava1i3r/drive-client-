import { privateKeyToAccount } from "viem/accounts";
import { env, CONTRACTS } from "./config.js";
import { logger } from "./logging/logger.js";
import type { Address } from "viem";

async function main() {
  logger.info("Obelisk Agent Starting");

  let agentAddress: Address | undefined;
  if (env.AGENT_PRIVATE_KEY) {
    agentAddress = privateKeyToAccount(env.AGENT_PRIVATE_KEY!).address;
    logger.info(`Agent address: ${agentAddress}`);
  } else {
    logger.info("No agent private key configured - running in read-only mode");
  }

  const vault = (env.VAULT_PRODUCTION_ADDRESS || env.VAULT_HARNESS_ADDRESS) as Address | undefined;
  const perpToken = CONTRACTS.MNT as Address;

  if (vault) {
    const { runDaemon } = await import("./obelisk.js");
    runDaemon(vault, perpToken, agentAddress ?? vault).catch((err) => {
      logger.error({ err }, "Daemon exited");
      process.exit(1);
    });
  } else {
    logger.info("No vault address configured - daemon not started");
  }

  const { default: app } = await import("./server.js");
}

main().catch((err) => {
  logger.error({ err }, "Fatal error");
  process.exit(1);
});
