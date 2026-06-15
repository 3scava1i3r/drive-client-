import { useApi, VaultState, MarketData, StrategySignal, Position } from "./hooks/useApi";
import VaultStateCard from "./components/VaultState";
import MarketDataCard from "./components/MarketData";
import StrategySignalCard from "./components/StrategySignal";
import PositionsCard from "./components/Positions";
import WalletBar from "./components/WalletBar";

const API_BASE = "";
const DEFAULT_VAULT_ADDRESS = import.meta.env.VITE_VAULT_ADDRESS || "";

export default function App() {
  const vaultEndpoint = DEFAULT_VAULT_ADDRESS
    ? `${API_BASE}/api/vault/state?address=${DEFAULT_VAULT_ADDRESS}`
    : null;

  const vault = useApi<VaultState>(vaultEndpoint ?? "/api/vault/state?address=not-set", 10_000);
  const market = useApi<MarketData>(`${API_BASE}/api/market/state`, 10_000);
  const signal = useApi<StrategySignal>(`${API_BASE}/api/strategy/signal`, 10_000);
  const positions = useApi<Position[]>(`${API_BASE}/api/positions`, 10_000);
  const health = useApi<{ status: string; agent: string }>(`${API_BASE}/health`, 30_000);

  return (
    <div className="app">
      <header className="header">
        <div className="header-left">
          <h1>🏛️ Obelisk</h1>
          <p className="subtitle">Principal-Protected Autonomous Trading Agent on Mantle</p>
        </div>
        <div className="header-right">
          <div className="agent-status">
            <span className={`status-dot ${health.data?.status === "ok" ? "online" : "offline"}`} />
            <span>Agent {health.data?.status === "ok" ? "Online" : "Offline"}</span>
          </div>
        </div>
      </header>

      <div className="nav-bar">
        <div className="vault-input-bar">
          <label>Vault:</label>
          <input
            type="text"
            placeholder="0x..."
            defaultValue={DEFAULT_VAULT_ADDRESS}
            onChange={(e) => {
              const addr = e.target.value.trim();
              if (addr.length === 42 && addr.startsWith("0x")) {
                window.location.href = `/?address=${addr}`;
              }
            }}
          />
        </div>
        <WalletBar />
      </div>

      <main className="dashboard-grid">
        <VaultStateCard data={vault.data} loading={vault.loading} error={vault.error} />
        <MarketDataCard data={market.data} loading={market.loading} error={market.error} />
        <StrategySignalCard data={signal.data} loading={signal.loading} error={signal.error} />
      </main>

      <section className="positions-section">
        <PositionsCard data={positions.data} loading={positions.loading} error={positions.error} />
      </section>

      <footer className="footer">
        <p>Obelisk — AI & RWA Track (Sponsored by Mantle Network) — DoraHacks Submission</p>
        <p className="footnote">Auto-refreshes every 10 seconds</p>
      </footer>
    </div>
  );
}