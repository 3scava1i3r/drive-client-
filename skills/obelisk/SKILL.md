---
name: obelisk
description: |
  Obelisk is an autonomous principal-protected vault agent on Mantle.
  It deploys RWA yield into directional perp trades via PikePerps,
  using Bybit market data and a momentum + funding rate strategy.
user-invocable: true
---

# Obelisk

Obelisk is an autonomous principal-protected vault agent on Mantle. It deploys yield from a ProtectionVault into directional perp trades via PikePerps, using Bybit market data and a momentum + funding rate strategy.

## Agent API

The Obelisk agent runs an HTTP API server on port 3147. Use these endpoints to query state and trigger actions:

### Health
`GET http://localhost:3147/health`

### Vault State
`GET http://localhost:3147/api/vault/state?address=<vault_contract_address>`

Returns: owner, agent, position value, claimable yield, principal baseline, per-tx cap as USD values.

### Market Data
`GET http://localhost:3147/api/market/state`

Returns: current MNT price, funding rate, 50 4h candles from Bybit.

### Strategy Signal
`GET http://localhost:3147/api/strategy/signal`

Returns: direction (LONG/SHORT/null), confidence, reason.

Uses EMA20/50 crossover + RSI(14) + funding rate thresholds.

### Open Positions
`GET http://localhost:3147/api/positions`

Returns: open PikePerps positions (size, margin, leverage, PnL).

## Starting the Agent

```bash
cd /path/to/obelisk
pnpm dev
```

Requires `.env` with:
- `MANTLE_RPC_URL` — Mantle RPC endpoint
- `AGENT_PRIVATE_KEY` — agent wallet key
- `VAULT_PRODUCTION_ADDRESS` — deployed ProtectionVault address

## How It Works

1. Agent daemon runs every 60 seconds
2. Fetches Bybit market data (MNT price, 4h candles, funding rate)
3. Evaluates strategy: EMA20 > EMA50 = uptrend, RSI < 70 for longs, funding rate < -0.005% favors longs
4. Checks vault state on-chain for claimable yield
5. If signal is clear and no position is open, calculates position size (1% risk rule)
6. Executes on PikePerps via openLong/openShort
7. Continues loop — next cycle checks for stop/take profit, new signals

## Contracts (Mantle Mainnet)

- **ProtectionVault**: configurable per deployment
- **PikePerps Trading**: `0x6b9bb36519538e0C073894E964E90172E1c0B41F`
- **MNT**: `0x78c1b0C915c4FAA5FffA6CAbf0219DA63d7f4cb8`
- **ERC-8004 Identity**: `0x8004A818BFB912233c491871b3d84c89A494BD9e`
