export interface PositionSizingParams {
  capitalUsd: number;
  riskPct: number;
  stopDistancePct: number;
  maxPositionPct: number;
}

export function calculatePositionSize(params: PositionSizingParams): number {
  const riskAmount = params.capitalUsd * (params.riskPct / 100);
  const positionSize = riskAmount / (params.stopDistancePct / 100);
  return Math.min(positionSize, params.capitalUsd * (params.maxPositionPct / 100));
}
