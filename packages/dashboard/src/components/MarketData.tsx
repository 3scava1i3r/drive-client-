import { MarketData as MarketDataType } from "../hooks/useApi";

interface Props {
  data: MarketDataType | null;
  loading: boolean;
  error: string | null;
}

export default function MarketData({ data, loading, error }: Props) {
  if (loading) return <div className="card"><h2>📊 Market Data</h2><p className="loading">Loading market data...</p></div>;
  if (error) return <div className="card"><h2>📊 Market Data</h2><p className="error">⚠️ {error}</p></div>;
  if (!data) return <div className="card"><h2>📊 Market Data</h2><p className="empty">No market data available</p></div>;

  const priceChange = parseFloat(data.priceChangePercent24h);
  const isPositive = priceChange >= 0;

  return (
    <div className="card">
      <h2>📊 Market Data</h2>
      <table className="dashboard-table">
        <tbody>
          <tr><td className="label">MNT Price</td><td className="value highlight">${parseFloat(data.price).toFixed(4)}</td></tr>
          <tr>
            <td className="label">24h Change</td>
            <td className={`value ${isPositive ? "positive" : "negative"}`}>
              {isPositive ? "▲" : "▼"} ${parseFloat(data.priceChange24h).toFixed(4)} ({priceChange.toFixed(2)}%)
            </td>
          </tr>
          <tr><td className="label">24h High</td><td className="value">${parseFloat(data.high24h).toFixed(4)}</td></tr>
          <tr><td className="label">24h Low</td><td className="value">${parseFloat(data.low24h).toFixed(4)}</td></tr>
          <tr><td className="label">Funding Rate</td><td className={`value ${parseFloat(data.fundingRate) < 0 ? "negative" : "positive"}`}>{data.fundingRatePercent}</td></tr>
        </tbody>
      </table>
      <p className="footnote">Last updated: {new Date(data.timestamp).toLocaleTimeString()}</p>
    </div>
  );
}