import { type Address } from "viem";
import { env, CHAIN_IDS } from "../config.js";
import { logger } from "../logging/logger.js";
import { getMarketData } from "../bybit/market-data.js";
import { getVaultState } from "../vault/client.js";
import { evaluateSignal } from "../strategy/signals.js";
import { calculatePositionSize } from "../strategy/sizing.js";
import { openLong, openShort, getPositions, type Position } from "../perps/pike.js";
import { logger as agentLogger } from "../logging/logger.js";

export interface CycleConfig {
  vaultAddress: Address;
  perpToken: Address;
  agentAddress: Address;
  maxLeverage: number;
  preferredLeverage: number;
  maxPositionPct: number;
  stopLossPct: number;
}

export interface CycleResult {
  cycle: number;
  signal: { direction: "LONG" | "SHORT" | null; confidence: number; reason: string };
  positionOpened: boolean;
  txHash?: string;
}

export async function runCycle(
  config: CycleConfig,
  cycleNumber: number,
): Promise<CycleResult> {
  logger.info(`--- Cycle ${cycleNumber} ---`);

  // 1. Market data from Bybit
  const market = await getMarketData();

  // 2. Vault state
  const vault = await getVaultState(config.vaultAddress);

  // 3. Existing positions
  const positions = await getPositions();

  // 4. Strategy signal
  const signal = await evaluateSignal();

  if (!signal.direction || signal.confidence < 0.6) {
    logger.info(`No trade signal: ${signal.reason}`);
    return { cycle: cycleNumber, signal, positionOpened: false };
  }

  if (positions.length > 0) {
    logger.info("Already in position, skipping new trade");
    return { cycle: cycleNumber, signal, positionOpened: false };
  }

  // 5. Calculate position size
  const size = calculatePositionSize({
    capitalUsd: vault.claimableUsd > 0 ? vault.claimableUsd : vault.totalUsd,
    riskPct: 2,
    stopDistancePct: config.stopLossPct,
    maxPositionPct: config.maxPositionPct,
  });

  const collateralAmt = Math.floor(size / config.preferredLeverage * 1e6);
  const leverageBps = config.preferredLeverage * 10000;

  // 6. Execute
  let txHash: string | undefined;
  if (signal.direction === "LONG") {
    txHash = await openLong({
      marketAddress: config.perpToken,
      payAmount: BigInt(collateralAmt),
      leverage: BigInt(leverageBps),
    });
  } else if (signal.direction === "SHORT") {
    txHash = await openShort({
      marketAddress: config.perpToken,
      payAmount: BigInt(collateralAmt),
      leverage: BigInt(leverageBps),
    });
  }

  logger.info(`Trade executed: ${txHash}`);
  return {
    cycle: cycleNumber,
    signal,
    positionOpened: !!txHash,
    txHash,
  };
}
