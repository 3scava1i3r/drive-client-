# Obelisk

> An autonomous AI agent on Mantle that lets users deposit USDY or mETH into a principal-protected vault, then deploys only the surplus yield into directional perp trades on PikePerps — using Bybit momentum signals and funding rate analysis — so users earn amplified returns on their RWA without ever risking principal.

## Architecture

```
┌─────────────────────────────────────────────────────────┐
│                    Obelisk Agent                         │
│                                                         │
│  ┌──────────┐  ┌──────────┐  ┌──────────┐  ┌────────┐  │
│  │  Daemon  │  │   API    │  │ Strategy │  │Identity│  │
│  │ (60s)    │  │  Server  │  │ (signal) │  │ERC-8004│  │
│  └────┬─────┘  └────┬─────┘  └────┬─────┘  └───┬────┘  │
│       │              │            │             │       │
│  ┌────┴──────────────┴────────────┴─────────────┴────┐  │
│  │                  Core Modules                      │  │
│  │  ┌──────────┐  ┌───────────┐  ┌────────────────┐  │  │
│  │  │  Bybit   │  │  Vault    │  │   PikePerps    │  │  │
│  │  │ Market   │  │  Client   │  │   Trading      │  │  │
│  │  │  Data    │  │ (on-chain)│  │   (on-chain)   │  │  │
│  │  └──────────┘  └───────────┘  └────────────────┘  │  │
│  └────────────────────────────────────────────────────┘  │
└─────────────────────────────────────────────────────────┘
           │                          │
           ▼                          ▼
┌──────────────────────┐  ┌──────────────────────────────┐
│   Bybit API (v5)     │  │     Mantle Network           │
│   (market data,      │  │  ┌──────────────────────┐    │
│    funding rates)    │  │  │  ProtectionVault      │    │
└──────────────────────┘  │  │  (principal-protected)│    │
                          │  ├──────────────────────┤    │
                          │  │  PikePerps            │    │
                          │  │  (perp trading)       │    │
                          │  ├──────────────────────┤    │
                          │  │  ERC-8004 Identity    │    │
                          │  └──────────────────────┘    │
                          └──────────────────────────────┘
```

### Components

| Component | Description |
|---|---|
| **ProtectionVault** | Principal-protected vault storing yield-bearing assets. Owner deposits, agent claims only surplus yield above the principal baseline. |
| **PikePerps** | Perpetual futures exchange on Mantle. Agent executes long/short positions with claimable yield. |
| **Bybit Market Data** | Live MNT price, 4h candles (EMA20/50, RSI), and funding rates for strategy signals. |
| **Strategy** | Momentum + funding rate strategy: EMA crossover detects trend, RSI filters extremes, funding rate validates direction. |
| **ERC-8004 Identity** | On-chain agent identity registration for verifiable autonomous operation. |
| **OpenClaw Skill** | RealClaw-compatible skill that teaches an OpenClaw agent how to interact with Obelisk via its API. |

### Workflow

1. **Deposit** -> Owner deposits yield-bearing assets into ProtectionVault
2. **Monitor** -> Daemon polls Bybit market data every 60s
3. **Signal** -> Strategy evaluates EMA20/50 crossover + RSI(14) + funding rate
4. **Execute** -> If signal is clear, agent opens perp position on PikePerps with claimable yield as collateral
5. **Protect** -> Principal stays in vault, only surplus yield is deployed
6. **Claim** -> Agent claims yield and distributes to whitelisted recipients

## Smart Contracts

### ProtectionVault (`contracts/src/ProtectionVault.sol`)

Principal-protected vault with:
- Deposits tracked in base-value units (MNT/USD oracle via Chainlink)
- Only yield above principal baseline is claimable
- Agent can claim up to `perTxCap` per transaction
- Owner controls agent, recipient whitelist, and per-tx cap
- 24-hour stale oracle protection

### ProtectionVaultHarness (`contracts/src/ProtectionVaultHarness.sol`)

Test/demo harness extending ProtectionVault with:
- `grantSpendableDelta` — simulate yield without oracle movement
- `resetSpendableDelta` — clear simulated yield
- Used for testing claim logic independent of oracle

### Deployments

| Contract | Address (Mantle Sepolia) |
|---|---|
| ProtectionVault | `_to_be_deployed_` |

### Mainnet Addresses

| Contract | Address |
|---|---|
| PikePerps Trading | `0x6b9bb36519538e0C073894E964E90172E1c0B41F` |
| MNT | `0x78c1b0C915c4FAA5FffA6CAbf0219DA63d7f4cb8` |
| ERC-8004 Identity | `0x8004A818BFB912233c491871b3d84c89A494BD9e` |
| ERC-8004 Reputation | `0x8004B663056A597Dffe9eCcC1965A193B7388713` |
| ERC-8004 Validation | `0x8004Cb1BF31DAf7788923b405b754f57acEB4272` |

## Setup

### Prerequisites

- Node 22+
- pnpm 10+
- Foundry (forge, cast)
- OpenClaw (optional, for RealClaw integration)

### Environment

```bash
cp .env.example .env
# Edit .env with your keys
```

Key variables:
- `MANTLE_RPC_URL` — Mantle RPC endpoint
- `MANTLE_SEPOLIA_RPC_URL` — Mantle Sepolia RPC endpoint
- `AGENT_PRIVATE_KEY` — agent wallet private key
- `VAULT_PRODUCTION_ADDRESS` — deployed ProtectionVault address

### Install & Build

```bash
pnpm install
pnpm build                # TypeScript build
cd contracts && forge build  # Solidity build
```

### Test

```bash
cd contracts && forge test              # Solidity unit tests (22 tests)
cd contracts && forge test --match-path test/VaultFork.t.sol  # Fork test (requires MANTLE_RPC_URL)
cd contracts && forge test --match-path test/PikePerpsFork.t.sol  # Pike fork test
pnpm test                  # TypeScript tests
```

### Run

```bash
bash setup.sh   # One-command: install → build → anvil → deploy → server → dashboard
# Opens at http://localhost:3147
```

### OpenClaw Skill

```bash
openclaw skills install ./skills/obelisk --global
```

Installs the Obelisk skill, teaching any OpenClaw agent how to query vault state, market data, and strategy signals via the Obelisk API.

## API

| Endpoint | Description |
|---|---|
| `GET /health` | Health check |
| `GET /api/vault/state?address=<vault>` | Read vault state from Mantle |
| `GET /api/market/state` | Live Bybit market data (MNT price, funding, 4h candles) |
| `GET /api/strategy/signal` | Strategy signal (LONG/SHORT/null with confidence) |
| `GET /api/positions` | Open PikePerps positions |

## Demo

```bash
# One-command demo
bash setup.sh

# Or manually:
# Start anvil
anvil --fork-url https://rpc.mantle.xyz

# Deploy contracts
cd contracts && forge script script/DeployFork.s.sol:DeployFork --rpc-url http://localhost:8545 --broadcast

# Run full pipeline demo
VAULT_HARNESS_ADDRESS=<deployed-address> npx tsx packages/agent/src/test-fork.ts
```

## Project Structure

```
obelisk/
├── contracts/              # Solidity smart contracts
│   ├── src/                # ProtectionVault, harness, mocks
│   │   ├── ProtectionVault.sol
│   │   └── ProtectionVaultHarness.sol
│   ├── test/               # Forge tests (22 unit + fork tests)
│   └── script/             # Deployment scripts
├── packages/
│   ├── agent/              # TypeScript agent
│   │   ├── src/
│   │   │   ├── bybit/      # Market data client
│   │   │   ├── strategy/   # Signal evaluation, sizing, risk
│   │   │   ├── vault/      # On-chain vault client
│   │   │   ├── perps/      # PikePerps trading
│   │   │   ├── identity/   # ERC-8004 registration
│   │   │   ├── loop/       # Orchestrator
│   │   │   ├── obelisk.ts  # Daemon entry
│   │   │   ├── server.ts   # API server
│   │   │   └── config.ts   # Configuration
│   │   └── ...
│   └── common/             # Shared types
├── skills/
│   └── obelisk/            # OpenClaw/RealClaw skill
│       ├── SKILL.md
│       └── tool.json
└── README.md
```

## License

MIT
