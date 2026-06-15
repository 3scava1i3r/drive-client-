import { type Address } from "viem";
import { logger } from "../logging/logger.js";
import { getVaultState, claimYield } from "./client.js";

export interface YieldStrategy {
  vaultAddress: Address;
  claimRecipient: Address;
  minClaimUsd: number;
  bufferUsd: number;
}

export async function checkAndClaimYield(
  strategy: YieldStrategy,
): Promise<{ claimed: boolean; amount: bigint; txHash?: string }> {
  const vault = await getVaultState(strategy.vaultAddress);

  logger.info({
    positionValueUsd: vault.totalUsd,
    claimableUsd: vault.claimableUsd,
    baselineUsd: Number(vault.baseline) / 1e18,
  }, "Vault state");

  if (vault.claimableUsd < strategy.minClaimUsd) {
    logger.info("Claimable yield below minimum threshold, skipping");
    return { claimed: false, amount: 0n };
  }

  const claimAmount = vault.claimable;
  const txHash = await claimYield(strategy.vaultAddress, claimAmount, strategy.claimRecipient);

  logger.info({ txHash, amount: claimAmount.toString() }, "Yield claimed successfully");
  return { claimed: true, amount: claimAmount, txHash };
}
