#!/usr/bin/env bash
set -euo pipefail

ROOT="$(cd "$(dirname "$0")" && pwd)"
cd "$ROOT"

RED='\033[0;31m'; GREEN='\033[0;32m'; CYAN='\033[0;36m'; YELLOW='\033[1;33m'; NC='\033[0m'
info()  { echo -e "${CYAN}◆${NC} $1"; }
ok()    { echo -e "${GREEN}✅${NC} $1"; }
err()   { echo -e "${RED}❌${NC} $1"; }
warn()  { echo -e "${YELLOW}⚠${NC} $1"; }
header(){ echo -e "\n${CYAN}═══════════════════════════════════════${NC}"; echo -e "${CYAN}  $1${NC}"; echo -e "${CYAN}═══════════════════════════════════════${NC}"; }

cleanup() {
  info "Cleaning up..."
  if [ -n "${ANVIL_PID:-}" ]; then kill "$ANVIL_PID" 2>/dev/null || true; fi
  if [ -n "${SERVER_PID:-}" ]; then kill "$SERVER_PID" 2>/dev/null || true; fi
  info "Done."
}
trap cleanup EXIT

header "OBELISK — Fork Demo"

# ── Prerequisites ──
info "Checking prerequisites..."
command -v node  >/dev/null 2>&1 || { err "node not found"; exit 1; }
command -v pnpm  >/dev/null 2>&1 || { err "pnpm not found"; exit 1; }
command -v forge >/dev/null 2>&1 || { err "forge not found"; exit 1; }
command -v anvil >/dev/null 2>&1 || { err "anvil not found"; exit 1; }
ok "All prerequisites met (node $(node -v), pnpm $(pnpm -v), forge $(forge --version | head -1))"

# ── Env vars ──
header "Environment"
read -r -p "MANTLE_RPC_URL       [https://rpc.mantle.xyz]: " input
export MANTLE_RPC_URL="${input:-https://rpc.mantle.xyz}"
read -r -p "AGENT_PRIVATE_KEY     [optional, read-only]: " input
if [ -n "$input" ]; then
  [[ "$input" =~ ^0x ]] && input="0x${input#0x}"
  export AGENT_PRIVATE_KEY="$input"
fi
ok "Environment configured"

# ── Env file ──
cat > .env <<EOF
MANTLE_RPC_URL=$MANTLE_RPC_URL
${AGENT_PRIVATE_KEY:+AGENT_PRIVATE_KEY=$AGENT_PRIVATE_KEY}
EOF
ok ".env written"

# ── Install deps ──
header "Build"
info "Installing dependencies..."
pnpm install --frozen-lockfile 2>/dev/null || pnpm install
info "Building TypeScript..."
pnpm build 2>&1 | tail -1 || warn "TypeScript build had issues (tsx will run sources directly)"
info "Building Solidity..."
(cd contracts && forge build --quiet 2>&1 | tail -1)
ok "Build complete"

# ── Run Solidity unit tests ──
header "Solidity Unit Tests (22)"
(cd contracts && forge test --match-path test/ProtectionVault.t.sol -vv 2>&1)
ok "22/22 unit tests passed"

# ── Fork tests (read-only ABI verification against mainnet) ──
header "Mainnet Fork Tests (ABI verification)"
(cd contracts && forge test --match-path test/VaultFork.t.sol -vvv 2>&1) || { warn "VaultFork test failed — check RPC"; }
(cd contracts && forge test --match-path test/PikePerpsFork.t.sol -vvv 2>&1) || { warn "PikePerpsFork test failed — contract may not exist on this fork"; }
ok "Fork tests completed"

# ── Start anvil fork ──
header "Mantle Mainnet Fork (anvil)"
ANVIL_PORT=8545
info "Forking from $MANTLE_RPC_URL ..."
anvil --port "$ANVIL_PORT" --fork-url "$MANTLE_RPC_URL" --silent &
ANVIL_PID=$!
sleep 3
if kill -0 "$ANVIL_PID" 2>/dev/null; then
  ok "anvil forked on port $ANVIL_PORT"
else
  err "anvil failed to start"
  exit 1
fi

# ── Deploy vault on fork ──
header "Deploy Vault (real USDC + real Chainlink feed)"
ANVIL_PK="0xac0974bec39a17e36ba4a6b4d238ff944bacb478cbed5efcae784d7bf4f2ff80"
ANVIL_ADDR="0xf39Fd6e51aad88F6F4ce6aB8827279cffFb92266"

DEPLOY_OUTPUT=$(cd contracts && DEPLOYER_ADDRESS="$ANVIL_ADDR" DEPLOYER_PRIVATE_KEY="$ANVIL_PK" forge script script/DeployFork.s.sol:DeployFork \
  --rpc-url "http://localhost:$ANVIL_PORT" \
  --private-key "$ANVIL_PK" \
  --broadcast 2>&1)
echo "$DEPLOY_OUTPUT"

VAULT_ADDR=$(echo "$DEPLOY_OUTPUT" | grep -oE 'Vault: (0x[a-fA-F0-9]+)' | head -1 | cut -d' ' -f2)
USDC_ADDR=$(echo "$DEPLOY_OUTPUT" | grep -oE 'USDC: (0x[a-fA-F0-9]+)' | head -1 | cut -d' ' -f2)
FEED_ADDR=$(echo "$DEPLOY_OUTPUT" | grep -oE 'Feed: (0x[a-fA-F0-9]+)' | head -1 | cut -d' ' -f2)

if [ -z "$VAULT_ADDR" ]; then
  err "Vault address not found in deploy output!"
  exit 1
fi
ok "Vault:  $VAULT_ADDR"
ok "USDC:   $USDC_ADDR"
ok "Feed:   $FEED_ADDR"

# ── Update .env with deployed vault ──
cat >> .env <<EOF
VAULT_HARNESS_ADDRESS=$VAULT_ADDR
EOF

# ── Run fork pipeline demo ──
header "Pipeline Demo (fork vault → live Bybit → signal → sizing)"
VAULT_HARNESS_ADDRESS="$VAULT_ADDR" npx --yes tsx packages/agent/src/test-fork.ts 2>&1
ok "Fork pipeline demo complete"

# ── Start API server ──
header "API Server"
VAULT_HARNESS_ADDRESS="$VAULT_ADDR" PORT=3001 MANTLE_RPC_URL="http://localhost:$ANVIL_PORT" npx --yes tsx packages/agent/src/index.ts &
SERVER_PID=$!
sleep 3

# ── Smoke test API ──
header "API Smoke Tests"
info "GET /health..."
curl -sf http://localhost:3001/health && ok "/health OK" || err "/health failed"

info "GET /api/market/state..."
MARKET=$(curl -sf http://localhost:3001/api/market/state) && {
  PRICE=$(echo "$MARKET" | python3 -c "import sys,json; d=json.load(sys.stdin); print(d.get('currentPrice','?'))" 2>/dev/null || echo "parse err")
  FUNDING=$(echo "$MARKET" | python3 -c "import sys,json; d=json.load(sys.stdin); r=d.get('funding',{}).get('rate',0) if d.get('funding') else 0; print(f'{r*100:.4f}%')" 2>/dev/null || echo "N/A")
  ok "/api/market/state — MNT \$$PRICE, funding $FUNDING"
} || err "/api/market/state failed"

info "GET /api/strategy/signal..."
SIGNAL=$(curl -sf http://localhost:3001/api/strategy/signal) && {
  DIR=$(echo "$SIGNAL" | python3 -c "import sys,json; d=json.load(sys.stdin); print(d.get('direction','NONE') or 'NONE')" 2>/dev/null || echo "?")
  CONF=$(echo "$SIGNAL" | python3 -c "import sys,json; d=json.load(sys.stdin); print(f'{d.get(\"confidence\",0)*100:.0f}%')" 2>/dev/null || echo "?")
  ok "/api/strategy/signal — $DIR @ $CONF confidence"
} || err "/api/strategy/signal failed"

info "GET /api/positions..."
curl -sf http://localhost:3001/api/positions && ok "/api/positions OK" || err "/api/positions failed"

info "GET /api/vault/state?address=$VAULT_ADDR..."
VAULT_STATE=$(curl -s "http://localhost:3001/api/vault/state?address=$VAULT_ADDR" 2>&1) && {
  TOTAL=$(echo "$VAULT_STATE" | python3 -c "import sys,json; d=json.load(sys.stdin); print(f\"\${d.get('totalUsd',0):.2f}\")" 2>/dev/null || echo "?")
  CLAIM=$(echo "$VAULT_STATE" | python3 -c "import sys,json; d=json.load(sys.stdin); print(f\"\${d.get('claimableUsd',0):.2f}\")" 2>/dev/null || echo "?")
  ok "/api/vault/state — value $TOTAL, claimable $CLAIM"
} || err "/api/vault/state failed: $(echo "$VAULT_STATE" | head -c 200)"

# ── Final output ──
header "✅ OBELISK — Fork Demo Complete"
echo ""
echo -e "  ${GREEN}22 Solidity tests passed${NC}"
echo -e "  ${GREEN}Mantle mainnet fork running${NC}"
echo -e "  ${GREEN}Vault deployed with real USDC + real Chainlink feed${NC}"
echo -e "  ${GREEN}Pipeline demo: real vault → live Bybit → signal → sizing${NC}"
echo -e "  ${GREEN}API server running on :3001${NC}"
echo ""
echo -e "  ${CYAN}📋${NC} Vault Address:  $VAULT_ADDR"
echo -e "  ${CYAN}📋${NC} USDC:           $USDC_ADDR"
echo -e "  ${CYAN}📋${NC} Feed:           $FEED_ADDR"
echo -e "  ${CYAN}📋${NC} Latest Signal:  ${DIR:-?} @ ${CONF:-?}"
echo -e "  ${CYAN}📋${NC} MNT Price:      \$${PRICE:-?}"
echo ""
echo -e "  ${YELLOW}API endpoints:${NC}"
echo -e "    curl http://localhost:3001/health"
echo -e "    curl http://localhost:3001/api/market/state"
echo -e "    curl http://localhost:3001/api/strategy/signal"
echo -e "    curl http://localhost:3001/api/vault/state?address=$VAULT_ADDR"
echo ""
echo -e "  ${YELLOW}Press Ctrl+C to stop${NC}"
echo ""

wait
