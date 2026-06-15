import { useState, useEffect, useCallback, useRef } from "react";

export interface VaultState {
  vaultAddress: string;
  assetSymbol: string;
  depositAmount: string;
  depositValueUsd: string;
  principalBaselineUsd: string;
  claimableYieldUsd: string;
  perTxCapUsd: string;
  lastUpdate: string;
}

export interface MarketData {
  price: string;
  priceChange24h: string;
  priceChangePercent24h: string;
  fundingRate: string;
  fundingRatePercent: string;
  high24h: string;
  low24h: string;
  timestamp: string;
}

export interface StrategySignal {
  signal: "LONG" | "SHORT" | null;
  confidence: number;
  reasoning: string;
  ema20: string;
  ema50: string;
  rsi: number;
  fundingRate: string;
  timestamp: string;
}

export interface Position {
  positionId: string;
  symbol: string;
  side: "Long" | "Short";
  size: string;
  margin: string;
  leverage: string;
  entryPrice: string;
  markPrice: string;
  pnl: string;
  pnlPercent: string;
  timestamp: string;
}

export interface HealthStatus {
  status: string;
  agent: string;
}

type ApiData<T> = {
  data: T | null;
  error: string | null;
  loading: boolean;
};

export function useApi<T>(endpoint: string, intervalMs = 10_000): ApiData<T> {
  const [data, setData] = useState<T | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const mountedRef = useRef(true);

  const fetchData = useCallback(async () => {
    try {
      const res = await fetch(endpoint);
      if (!res.ok) {
        throw new Error(`HTTP ${res.status}: ${res.statusText}`);
      }
      const json = await res.json();
      if (mountedRef.current) {
        setData(json as T);
        setError(null);
        setLoading(false);
      }
    } catch (err) {
      if (mountedRef.current) {
        setError(err instanceof Error ? err.message : String(err));
        setLoading(false);
      }
    }
  }, [endpoint]);

  useEffect(() => {
    mountedRef.current = true;
    fetchData();
    const id = setInterval(fetchData, intervalMs);
    return () => {
      mountedRef.current = false;
      clearInterval(id);
    };
  }, [fetchData, intervalMs]);

  return { data, error, loading };
}