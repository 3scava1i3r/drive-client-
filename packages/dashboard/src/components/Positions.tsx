import { Position as PositionType } from "../hooks/useApi";

interface Props {
  data: PositionType[] | null;
  loading: boolean;
  error: string | null;
}

function PnLCell({ pnl, pnlPercent }: { pnl: string; pnlPercent: string }) {
  const isPositive = parseFloat(pnl) >= 0;
  return (
    <span className={isPositive ? "positive" : "negative"}>
      {isPositive ? "▲" : "▼"} ${parseFloat(pnl).toFixed(2)} ({parseFloat(pnlPercent).toFixed(2)}%)
    </span>
  );
}

export default function Positions({ data, loading, error }: Props) {
  if (loading) return <div className="card"><h2>📈 Open Positions</h2><p className="loading">Loading positions...</p></div>;
  if (error) return <div className="card"><h2>📈 Open Positions</h2><p className="error">⚠️ {error}</p></div>;

  const positions = Array.isArray(data) ? data : (data ? [data] : []);

  if (positions.length === 0) {
    return (
      <div className="card">
        <h2>📈 Open Positions</h2>
        <p className="empty">No open positions</p>
      </div>
    );
  }

  return (
    <div className="card">
      <h2>📈 Open Positions ({positions.length})</h2>
      <div className="positions-grid">
        {positions.map((pos, i) => (
          <div key={pos.positionId || i} className="position-card">
            <div className="position-header">
              <span className="position-symbol">{pos.symbol}</span>
              <span className={`badge ${pos.side === "Long" ? "long" : "short"}`}>
                {pos.side === "Long" ? "LONG ▲" : "SHORT ▼"}
              </span>
            </div>
            <table className="dashboard-table">
              <tbody>
                <tr><td className="label">Size</td><td className="value">{pos.size}</td></tr>
                <tr><td className="label">Margin</td><td className="value">{pos.margin}</td></tr>
                <tr><td className="label">Leverage</td><td className="value">{pos.leverage}x</td></tr>
                <tr><td className="label">Entry Price</td><td className="value">${parseFloat(pos.entryPrice).toFixed(4)}</td></tr>
                <tr><td className="label">Mark Price</td><td className="value">${parseFloat(pos.markPrice).toFixed(4)}</td></tr>
                <tr><td className="label">PnL</td><td className="value"><PnLCell pnl={pos.pnl} pnlPercent={pos.pnlPercent} /></td></tr>
              </tbody>
            </table>
          </div>
        ))}
      </div>
    </div>
  );
}