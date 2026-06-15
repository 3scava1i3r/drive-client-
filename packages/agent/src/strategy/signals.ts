import { getCandles, getFundingRates } from "../bybit/market-data.js";
import { logger } from "../logging/logger.js";

interface SignalResult {
  direction: "LONG" | "SHORT" | null;
  confidence: number;
  reason: string;
  ema20: number;
  ema50: number;
  rsi: number;
  fundingRate: number;
}

function calculateEMA(prices: number[], period: number): number {
  const k = 2 / (period + 1);
  let ema = prices[0];
  for (let i = 1; i < prices.length; i++) {
    ema = prices[i] * k + ema * (1 - k);
  }
  return ema;
}

function calculateRSI(prices: number[], period = 14): number {
  if (prices.length < period + 1) return 50;

  let gains = 0;
  let losses = 0;

  for (let i = 1; i <= period; i++) {
    const change = prices[prices.length - i] - prices[prices.length - i - 1];
    if (change > 0) gains += change;
    else losses -= change;
  }

  const avgGain = gains / period;
  const avgLoss = losses / period;

  if (avgLoss === 0) return 100;
  const rs = avgGain / avgLoss;
  return 100 - (100 / (1 + rs));
}

export async function evaluateSignal(): Promise<SignalResult> {
  logger.info("Running momentum + funding rate strategy");

  const [candles, funding] = await Promise.all([
    getCandles("MNTUSDT", "240", 50),
    getFundingRates("MNTUSDT"),
  ]);

  if (candles.length < 20) {
    return { direction: null, confidence: 0, reason: "Insufficient candle data", ema20: 0, ema50: 0, rsi: 50, fundingRate: 0 };
  }

  const closes = candles.map((c) => c.close);
  const currentPrice = closes[closes.length - 1];

  const ema20 = calculateEMA(closes, 20);
  const ema50 = calculateEMA(closes, 50);
  const rsi = calculateRSI(closes, 14);

  const isUptrend = ema20 > ema50;
  const isDowntrend = ema20 < ema50;
  const aboveEma20 = currentPrice > ema20;
  const belowEma20 = currentPrice < ema20;

  const fundingOk = funding !== null;
  const fundingRate = funding?.rate ?? 0;
  const fundingFavorsLongs = fundingRate < -0.00005;
  const fundingFavorsShorts = fundingRate > 0.0001;

  logger.info(`Price: $${currentPrice.toFixed(2)} | EMA20: $${ema20.toFixed(2)} | EMA50: $${ema50.toFixed(2)}`);
  logger.info(`RSI: ${rsi.toFixed(1)} | Trend: ${isUptrend ? "UP" : isDowntrend ? "DOWN" : "NEUTRAL"}`);

  if (isUptrend && aboveEma20 && rsi < 70 && (!fundingOk || fundingFavorsLongs)) {
    return {
      direction: "LONG",
      confidence: 0.75,
      reason: `Uptrend confirmed, RSI ${rsi.toFixed(1)}, momentum positive`,
      ema20, ema50, rsi, fundingRate,
    };
  }

  if (isDowntrend && belowEma20 && rsi > 30 && (!fundingOk || fundingFavorsShorts)) {
    return {
      direction: "SHORT",
      confidence: 0.7,
      reason: `Downtrend confirmed, RSI ${rsi.toFixed(1)}, momentum negative`,
      ema20, ema50, rsi, fundingRate,
    };
  }

  return {
    direction: null,
    confidence: 0,
    reason: `No clear setup. Trend: ${isUptrend ? "up" : isDowntrend ? "down" : "neutral"}, RSI: ${rsi.toFixed(1)}`,
    ema20, ema50, rsi, fundingRate,
  };
}
