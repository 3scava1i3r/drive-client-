#!/usr/bin/env bash
set -euo pipefail

ROOT="$(cd "$(dirname "$0")" && pwd)"
cd "$ROOT"

RED='\033[0;31m'; GREEN='\033[0;32m'; CYAN='\033[0;36m'; YELLOW='\033[1;33m'; NC='\033[0m'
info()  { echo -e "${CYAN}◆${NC} $1"; }
ok()    { echo -e "${GREEN}✅${NC} $1"; }
err()   { echo -e "${RED}❌${NC} $1"; }
header(){ echo -e "\n${CYAN}═══════════════════════════════════════${NC}"; echo -e "${CYAN}  $1${NC}"; echo -e "${CYAN}═══════════════════════════════════════${NC}"; }

cleanup() {
  echo ""
  info "Shutting down..."
  if [ -n "${ANVIL_PID:-}" ]; then kill "$ANVIL_PID" 2>/dev/null || true; fi
  if [ -n "${SERVER_PID:-}" ]; then kill "$SERVER_PID" 2>/dev/null || true; fi
  ok "Done"
}
trap cleanup EXIT

header "OBELISK"

# ── Prerequisites ──
command -v node  >/dev/null 2>&1 || { err "node not found"; exit 1; }
command -v pnpm  >/dev/null 2>&1 || { err "pnpm not found"; exit 1; }
command -v forge >/dev/null 2>&1 || { err "forge not found"; exit 1; }
command -v anvil >/dev/null 2>&1 || { err "anvil not found"; exit 1; }
ok "node $(node -v), pnpm $(pnpm -v), forge OK, anvil OK"

# ── Env ──
: "${MANTLE_RPC_URL:=https://rpc.mantle.xyz}"
: "${AGENT_PRIVATE_KEY:=}"
if [ -n "$AGENT_PRIVATE_KEY" ]; then
  [[ "$AGENT_PRIVATE_KEY" =~ ^0x ]] && AGENT_PRIVATE_KEY="0x${AGENT_PRIVATE_KEY#0x}"
  export AGENT_PRIVATE_KEY
fi
export MANTLE_RPC_URL

# ── Install ──
header "Install"
pnpm install --frozen-lockfile 2>/dev/null || pnpm install

# ── Build dashboard ──
header "Build Dashboard"
(cd packages/dashboard && pnpm build)
ok "Dashboard built"

# ── Build contracts ──
(cd contracts && forge build --quiet 2>&1 | tail -1)
ok "Contracts built"

# ── Start anvil fork ──
header "Anvil Fork"
if lsof -ti :8545 >/dev/null 2>&1; then
  info "Port 8545 already in use — reusing existing fork"
else
  anvil --port 8545 --fork-url "$MANTLE_RPC_URL" --silent &
  ANVIL_PID=$!
  sleep 3
  kill -0 "$ANVIL_PID" 2>/dev/null || { err "anvil failed to start"; exit 1; }
  ok "Forked on :8545"
fi

# ── Deploy vault ──
header "Deploy Vault"
ANVIL_PK="0xac0974bec39a17e36ba4a6b4d238ff944bacb478cbed5efcae784d7bf4f2ff80"
ANVIL_ADDR="0xf39Fd6e51aad88F6F4ce6aB8827279cffFb92266"

DEPLOY_OUTPUT=$(cd contracts && DEPLOYER_ADDRESS="$ANVIL_ADDR" DEPLOYER_PRIVATE_KEY="$ANVIL_PK" forge script script/DeployFork.s.sol:DeployFork \
  --rpc-url "http://localhost:8545" \
  --tc DeployFork \
  --private-key "$ANVIL_PK" \
  --broadcast 2>&1)

VAULT_ADDR=$(echo "$DEPLOY_OUTPUT" | grep -oE 'Vault: (0x[a-fA-F0-9]+)' | head -1 | cut -d' ' -f2)
USDC_ADDR=$(echo "$DEPLOY_OUTPUT" | grep -oE 'USDC: (0x[a-fA-F0-9]+)' | head -1 | cut -d' ' -f2)
FEED_ADDR=$(echo "$DEPLOY_OUTPUT" | grep -oE 'Feed: (0x[a-fA-F0-9]+)' | head -1 | cut -d' ' -f2)

if [ -z "$VAULT_ADDR" ]; then
  err "Deploy failed — did you set MANTLE_RPC_URL?"
  echo "$DEPLOY_OUTPUT"
  exit 1
fi
ok "Vault: $VAULT_ADDR"

# ── Pipeline demo ──
header "Pipeline"
VAULT_HARNESS_ADDRESS="$VAULT_ADDR" npx --yes tsx packages/agent/src/test-fork.ts 2>&1
ok "Pipeline done"

# ── Start server (foreground) ──
header "Dashboard"
export VAULT_HARNESS_ADDRESS="$VAULT_ADDR"
export MANTLE_RPC_URL="http://localhost:8545"
echo -e "  ${GREEN}http://localhost:3147${NC}"
echo ""
npx --yes tsx packages/agent/src/index.ts &
SERVER_PID=$!
sleep 2
kill -0 "$SERVER_PID" 2>/dev/null || { err "Server failed to start"; exit 1; }

wait "$SERVER_PID"
