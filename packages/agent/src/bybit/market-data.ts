import { env } from "../config.js";
import { logger } from "../logging/logger.js";

interface BybitCandle {
  timestamp: number;
  open: number;
  high: number;
  low: number;
  close: number;
}

interface FundingRate {
  rate: number;
  openInterest: number;
}

export interface MarketData {
  currentPrice: number;
  candles: BybitCandle[];
  funding: FundingRate | null;
}

async function bybitRequest(endpoint: string): Promise<any> {
  const base = "https://api.bybit.com/v5";
  const url = `${base}${endpoint}`;

  try {
    const response = await fetch(url, { 
      headers: { "Content-Type": "application/json" },
      signal: AbortSignal.timeout(10_000),
    });
    if (!response.ok) {
      throw new Error(`Bybit API ${response.status}: ${await response.text()}`);
    }
    const data = await response.json();
    if (data.retCode !== 0) {
      throw new Error(`Bybit error ${data.retCode}: ${data.retMsg}`);
    }
    return data.result;
  } catch (err) {
    logger.warn({ err }, "Bybit API request failed");
    throw err;
  }
}

export async function getCandles(
  symbol: string,
  interval = "240",
  limit = 50,
): Promise<BybitCandle[]> {
  const result = await bybitRequest(
    `/market/kline?category=spot&symbol=${symbol}&interval=${interval}&limit=${limit}`,
  );
  return (result.list || []).map((c: string[]) => ({
    timestamp: parseInt(c[0]),
    open: parseFloat(c[1]),
    high: parseFloat(c[2]),
    low: parseFloat(c[3]),
    close: parseFloat(c[4]),
  })).reverse();
}

export async function getFundingRates(symbol: string): Promise<FundingRate | null> {
  try {
    const result = await bybitRequest(
      `/market/tickers?category=linear&symbol=${symbol}`,
    );
    const ticker = result.list?.[0];
    if (!ticker) return null;

    return {
      rate: parseFloat(ticker.fundingRate) || 0,
      openInterest: parseFloat(ticker.openInterest) || 0,
    };
  } catch (err) {
    logger.warn({ err }, "Failed to fetch funding rates");
    return null;
  }
}

export async function getMarketData(): Promise<MarketData> {
  const [candles, funding] = await Promise.all([
    getCandles("MNTUSDT", "240", 50),
    getFundingRates("MNTUSDT"),
  ]);

  const currentPrice = candles.length > 0 ? candles[candles.length - 1].close : 0;

  return { currentPrice, candles, funding };
}
