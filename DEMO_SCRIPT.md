# Demo Video Script (~3 minutes)

## Scene 1: Overview (30s)

**Screen**: Terminal, split into panes
**Narration**:

"Obelisk is an autonomous AI agent on Mantle that protects principal in a vault while deploying yield into directional perp trades."

"The user deposits yield-bearing RWA assets into a ProtectionVault — principal is always protected via Chainlink oracle tracking. Only the surplus yield above the principal baseline is available for the agent to trade."

## Scene 2: Smart Contracts (45s)

**Screen**: ProtectionVault.sol in VS Code

"First, the smart contract. ProtectionVault uses a Chainlink price feed to track the vault's value in base units. When the owner deposits, the principal baseline increases by the asset's USD value. When the agent claims, it can only claim above that baseline — principal is always protected."

**Scroll to show**: constructor, deposit, claim, getClaimableAmount

"22 Solidity unit tests verify every edge case: rate increases, rate decreases, stale oracles, partial claims, multiple deposits, and the harness with simulated yield."

**Screen**: forge test output showing 22/22 passed

## Scene 3: Agent + Strategy (45s)

**Screen**: Terminal running `tsx src/test-full.ts`

"The agent runs on a 60-second daemon loop. Let me show the full pipeline demo."

[Run test-full.ts — show output:]
- Phase 1: Vault state on-chain (position value, claimable yield, principal baseline)
- Phase 2: Live Bybit market data (MNT price, funding rate, 4h candles)
- Phase 3: Strategy signal (EMA20/50 crossover + RSI(14) + funding rate)
- Phase 4: Position sizing

**Point to**: the signal output showing LONG/SHORT direction and confidence

## Scene 4: API Server (30s)

**Screen**: Terminal showing curl commands

"The agent also exposes an HTTP API server. Query vault state, market data, strategy signal, or open positions:"

```bash
curl http://localhost:3147/health
curl http://localhost:3147/api/market/state
curl http://localhost:3147/api/strategy/signal
```

## Scene 5: OpenClaw Skill (30s)

**Screen**: skills/obelisk/SKILL.md in VS Code

"The project integrates with RealClaw via an OpenClaw skill. Installed with one command:"

```bash
openclaw skills install ./skills/obelisk --global
```

"This teaches any OpenClaw agent how to interact with Obelisk — query vault state, fetch market data, get strategy signals."

## Scene 6: Closing (15s)

**Screen**: README.md

"Full project: open-source, MIT-licensed. Vault deployed on Mantle Sepolia. Check the README for architecture, setup, and deployment addresses."

"Narration**: "Obelisk — autonomous principal-protected vault agent on Mantle."
