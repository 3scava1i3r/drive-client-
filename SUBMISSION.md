# DoraHacks Submission — Obelisk

## One-Sentence Description

Obelisk lets users deposit USDY or mETH into a principal-protected vault on Mantle, then an AI agent autonomously deploys only the surplus yield into directional perp trades on PikePerps — using Bybit momentum signals and funding rate analysis — so users earn amplified returns on their RWA without ever risking principal.

## Track: AI & RWA Track (Sponsored by Mantle Network)

> *"Dynamic yield strategies and automated risk management for assets including USDY and mETH, built on Mantle's RWA infrastructure."*

Obelisk directly targets this track brief:
- **Dynamic yield strategies** — Agent evaluates EMA20/50 crossover + RSI(14) + funding rate every 60 seconds, allocating yield to longs or shorts based on live market regime
- **Automated risk management** — Core innovation: principal baseline tracked via Chainlink oracle. Only yield above baseline is tradable. Per-tx cap, stop loss, 1% risk sizing provide layered risk controls
- **USDY & mETH** — Both assets are configured as vault targets (USDY: `0x5bE26527e817998A7206475496fDE1E68957c5A6`, mETH: `0xcDA86A272531e8640cD7F1a92c01839911B90bb0`)
- **Mantle's RWA infrastructure** — Chainlink oracle, Mantle RPC, PikePerps perp exchange — all Mantle-native

## Which RealClaw Capabilities Are Used

- **OpenClaw Skill** (RealClaw integration): The project includes a complete OpenClaw skill at `skills/obelisk/SKILL.md` that teaches any OpenClaw agent how to interact with Obelisk's API. Installed via:
  ```bash
  openclaw skills install ./skills/obelisk --global
  ```
  The skill covers vault state queries, market data fetches, strategy signal evaluation, and position monitoring — making Obelisk a discoverable, extensible agent workflow compatible with the RealClaw ecosystem.

## How They Are Integrated

The Obelisk agent runs as an HTTP API server (port 3147) with a 60-second daemon loop. The OpenClaw skill teaches any RealClaw/OpenClaw agent the following toolset:

1. **Vault State** — Read on-chain vault position value, claimable yield, principal baseline, per-tx cap
2. **Market Data** — Fetch live Bybit MNT price, funding rate, and 50 4h candles
3. **Strategy Signal** — Get current LONG/SHORT/null signal with confidence score and reasoning
4. **Positions** — View open PikePerps positions with size, margin, leverage, and PnL

The skill is a standard OpenClaw `SKILL.md` with YAML frontmatter, installed into `~/.openclaw/skills/obelisk/`.

## What User Problem It Solves

**Problem**: RWA yield (USDY treasuries, mETH staking) is safe but slow. On-chain perp trading offers higher returns, but risking RWA principal to chase yield defeats the purpose of holding these assets.

**Solution**: Obelisk separates principal protection from active yield deployment:
- User deposits USDY or mETH into the ProtectionVault
- Principal baseline is tracked in real-time via a Chainlink oracle feed
- Only accrued yield **above the principal baseline** is available for the agent to deploy
- The agent runs autonomously 24/7 on a 60-second cycle — fetching market data, evaluating strategy, sizing positions, and executing trades on PikePerps
- If the perp trade loses, it only consumes yield — **principal is never touched**
- Owner can withdraw principal at any time at the current oracle rate

## AI Integration — What the Agent Does Autonomously

All actions in the trade loop are fully autonomous with no human intervention:

1. **Perceive** — Fetches live Bybit market data (MNT price, 4h candles for EMA/RSI, funding rate) every 60s
2. **Decide** — Evaluates strategy: EMA20 > EMA50 detects trend direction, RSI(14) filters extreme entries (RSI < 70 for longs, > 30 for shorts), funding rate validates direction (rate < -0.005% favors longs, > 0.01% favors shorts)
3. **Size** — Calculates position size using 1% risk rule: `position = (capital × risk%) / stopDistance%`
4. **Execute** — Opens long/short positions on PikePerps using accrued yield as collateral
5. **Recover** — Catches errors gracefully, logs failures, continues the next cycle

## Compliance Awareness

Obelisk is designed with real-world RWA regulatory constraints in mind:

- **Permissioned transfers**: The vault's recipient whitelist system (`setRecipientWhitelist`) is architecturally compatible with KYC-gated payout flows — only pre-approved addresses can receive claimed yield
- **Auditable agent activity**: All agent actions are on-chain transactions — every claim, trade, and position is permanently recorded and verifiable on Mantle Explorer
- **Principal protection as fiduciary boundary**: The vault contract enforces that no action can reduce the principal below the oracle-tracked baseline — this provides a legally coherent separation between custodied principal and actively managed yield
- **ERC-8004 identity**: On-chain agent identity registration enables verifiable autonomous operation with a reputational anchor
- **Future work**: Integration with accredited investor verification, jurisdiction-filtered recipient whitelists, and automated compliance reporting for RWA issuers

## Technical Architecture

```
┌───────────────────────────────────────────────────────────────┐
│                      Obelisk Agent                            │
│                                                               │
│  ┌──────────┐  ┌──────────┐  ┌──────────┐  ┌──────────────┐  │
│  │  Daemon  │  │   API    │  │ Strategy │  │   OpenClaw   │  │
│  │ (60s)    │  │  Server  │  │ (signal) │  │    Skill     │  │
│  └────┬─────┘  └────┬─────┘  └────┬─────┘  └──────┬───────┘  │
│       │              │            │                │          │
│  ┌────┴──────────────┴────────────┴────────────────┴────────┐ │
│  │                     Core Modules                          │ │
│  │  ┌─────────┐  ┌───────────┐  ┌──────────┐  ┌─────────┐  │ │
│  │  │ Bybit   │  │   Vault    │  │ PikePerps│  │ Identity│  │ │
│  │  │ Market  │  │   Client   │  │  Trading │  │ ERC-8004│  │ │
│  │  │  Data   │  │ (on-chain) │  │(on-chain)│  │         │  │ │
│  │  └─────────┘  └───────────┘  └──────────┘  └─────────┘  │ │
│  └────────────────────────────────────────────────────────────┘ │
└────────────────────────────────────────────────────────────────┘
           │                              │
           ▼                              ▼
┌──────────────────────┐    ┌──────────────────────────────┐
│   Bybit API (v5)     │    │     Mantle Network           │
│   market data,       │    │  ┌──────────────────────┐    │
│   funding rates      │    │  │  ProtectionVault      │    │
└──────────────────────┘    │  │  (principal-protected)│    │
                            │  ├──────────────────────┤    │
                            │  │  PikePerps            │    │
                            │  │  (perp trading)       │    │
                            │  ├──────────────────────┤    │
                            │  │  ERC-8004 Identity    │    │
                            │  │  Chainlink Oracle     │    │
                            │  └──────────────────────┘    │
                            └──────────────────────────────┘
```

## Target Assets

| Asset | Type | Mantle Address | Yield Source |
|---|---|---|---|
| USDY | Ondo US Dollar Yield | `0x5bE26527e817998A7206475496fDE1E68957c5A6` | US Treasury bills |
| mETH | Mantle LRT | `0xcDA86A272531e8640cD7F1a92c01839911B90bb0` | ETH staking |

## Smart Contracts

### ProtectionVault (`contracts/src/ProtectionVault.sol` — 191 lines)

Principal-protected vault with:
- Deposits tracked in base-value units via Chainlink oracle
- Only yield above principal baseline is claimable by the agent
- Agent can claim up to `perTxCap` per transaction
- Owner controls agent address, recipient whitelist, and per-tx cap
- 2-day stale oracle protection with explicit error handling

### ProtectionVaultHarness (`contracts/src/ProtectionVaultHarness.sol` — 40 lines)

Test harness with `grantSpendableDelta` for simulating yield without oracle movement.

### Contract Addresses (Mainnet)

| Contract | Address |
|---|---|
| PikePerps Trading | `0x6b9bb36519538e0C073894E964E90172E1c0B41F` |
| MNT | `0x78c1b0C915c4FAA5FffA6CAbf0219DA63d7f4cb8` |
| USDC | `0x09Bc4E0D10E52467bde4D26bC7b4F0a684B8A1e0` |
| USDY | `0x5bE26527e817998A7206475496fDE1E68957c5A6` |
| mETH | `0xcDA86A272531e8640cD7F1a92c01839911B90bb0` |
| ERC-8004 Identity | `0x8004A818BFB912233c491871b3d84c89A494BD9e` |
| ERC-8004 Reputation | `0x8004B663056A597Dffe9eCcC1965A193B7388713` |
| ERC-8004 Validation | `0x8004Cb1BF31DAf7788923b405b754f57acEB4272` |

### Deployments (Mantle Sepolia)

| Contract | Address |
|---|---|
| ProtectionVault | `_to_be_deployed_` |

## Testing & Verification

- **22 Solidity unit tests** — all pass, covering: deposit, claim, withdraw principal, oracle rate changes, stale feed, partial claims, multiple deposits at different rates, harness grant/reset, boundary conditions
- **Fork tests** — verify contract ABI against live Mantle mainnet contracts (PikePerps, Chainlink feeds)
- **TypeScript** — full pipeline demo (`test-full.ts`) exercises vault state reads, live Bybit market data, strategy signals, and position sizing against local anvil

## Demo

### One-command demo (local)
```bash
bash setup.sh
# Opens dashboard at http://localhost:3147
```

### API endpoints (when server is running)
```bash
curl http://localhost:3147/api/vault/state?address=<vault>
curl http://localhost:3147/api/market/state
curl http://localhost:3147/api/strategy/signal
```

### OpenClaw Integration
```bash
openclaw skills install ./skills/obelisk --global
```

## Verification Links

- GitHub: [your-repo-url]
- Mantle Sepolia Vault: [explorer link — add after deployment]
- ERC-8004 Registration: [explorer link — add after deployment]

## Project Structure

```
obelisk/
├── contracts/                  # Solidity smart contracts (Forge)
│   ├── src/                    # ProtectionVault, harness, mocks
│   ├── test/                   # 22 unit tests + fork tests
│   └── script/                 # Deployment scripts
├── packages/
│   ├── agent/                  # TypeScript agent (viem, Hono)
│   │   └── src/
│   │       ├── bybit/          # Market data client
│   │       ├── strategy/       # Signal, sizing, risk
│   │       ├── vault/          # On-chain vault client
│   │       ├── perps/          # PikePerps trading
│   │       ├── identity/       # ERC-8004 registration
│   │       ├── loop/           # Orchestrator
│   │       ├── obelisk.ts      # Daemon entry
│   │       ├── server.ts       # API server
│   │       └── config.ts       # Configuration
│   └── common/                 # Shared types
├── skills/obelisk/             # OpenClaw/RealClaw skill
│   ├── SKILL.md
│   └── tool.json
├── README.md
├── SUBMISSION.md
├── DEMO_SCRIPT.md
└── .env.example
```

## License

MIT
