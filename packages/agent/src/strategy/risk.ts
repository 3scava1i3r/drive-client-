export interface RiskConfig {
  maxLeverage: number;
  preferredLeverage: number;
  maxDrawdownPct: number;
  stopLossPct: number;
  takeProfitPct: number;
  minCollateralUsd: number;
}

export const DEFAULT_RISK: RiskConfig = {
  maxLeverage: 20,
  preferredLeverage: 5,
  maxDrawdownPct: 20,
  stopLossPct: 2.5,
  takeProfitPct: 6,
  minCollateralUsd: 40,
};

export function checkRiskLimits(
  balanceUsd: number,
  openPositions: number,
  config: RiskConfig = DEFAULT_RISK,
): string[] {
  const warnings: string[] = [];

  if (balanceUsd < config.minCollateralUsd) {
    warnings.push(`Insufficient collateral: $${balanceUsd.toFixed(2)} < $${config.minCollateralUsd}`);
  }

  if (openPositions > 0) {
    warnings.push("Already in an open position");
  }

  return warnings;
}
