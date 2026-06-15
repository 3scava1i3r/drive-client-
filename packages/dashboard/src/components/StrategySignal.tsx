import { StrategySignal as SignalType } from "../hooks/useApi";

interface Props {
  data: SignalType | null;
  loading: boolean;
  error: string | null;
}

function SignalBadge({ signal }: { signal: "LONG" | "SHORT" | null }) {
  if (!signal) return <span className="badge neutral">NEUTRAL</span>;
  if (signal === "LONG") return <span className="badge long">LONG ▲</span>;
  return <span className="badge short">SHORT ▼</span>;
}

export default function StrategySignal({ data, loading, error }: Props) {
  if (loading) return <div className="card"><h2>🧠 Strategy Signal</h2><p className="loading">Evaluating strategy...</p></div>;
  if (error) return <div className="card"><h2>🧠 Strategy Signal</h2><p className="error">⚠️ {error}</p></div>;
  if (!data) return <div className="card"><h2>🧠 Strategy Signal</h2><p className="empty">No signal data available</p></div>;

  return (
    <div className="card">
      <h2>🧠 Strategy Signal</h2>
      <div style={{ textAlign: "center", margin: "1rem 0" }}>
        <SignalBadge signal={data.signal} />
        <p style={{ fontSize: "1.1rem", marginTop: "0.5rem" }}>
          Confidence: <strong>{(data.confidence * 100).toFixed(0)}%</strong>
        </p>
      </div>
      <table className="dashboard-table">
        <tbody>
          <tr><td className="label">EMA 20</td><td className="value">{parseFloat(data.ema20).toFixed(4)}</td></tr>
          <tr><td className="label">EMA 50</td><td className="value">{parseFloat(data.ema50).toFixed(4)}</td></tr>
          <tr>
            <td className="label">RSI (14)</td>
            <td className={`value ${data.rsi > 70 ? "negative" : data.rsi < 30 ? "positive" : ""}`}>
              {data.rsi.toFixed(2)}
            </td>
          </tr>
          <tr><td className="label">Funding Rate</td><td className="value">{data.fundingRate}</td></tr>
        </tbody>
      </table>
      <div className="reasoning-box">
        <p><strong>Reasoning:</strong> {data.reasoning}</p>
      </div>
      <p className="footnote">Last evaluated: {new Date(data.timestamp).toLocaleTimeString()}</p>
    </div>
  );
}