import { VaultState as VaultStateType } from "../hooks/useApi";

interface Props {
  data: VaultStateType | null;
  loading: boolean;
  error: string | null;
}

export default function VaultState({ data, loading, error }: Props) {
  if (loading) return <div className="card"><h2>🏦 Vault State</h2><p className="loading">Loading vault state...</p></div>;
  if (error) return <div className="card"><h2>🏦 Vault State</h2><p className="error">⚠️ {error}</p></div>;
  if (!data) return <div className="card"><h2>🏦 Vault State</h2><p className="empty">No vault data available</p></div>;

  return (
    <div className="card">
      <h2>🏦 Vault State</h2>
      <table className="dashboard-table">
        <tbody>
          <tr><td className="label">Asset</td><td className="value">{data.assetSymbol}</td></tr>
          <tr><td className="label">Deposit Amount</td><td className="value">{data.depositAmount}</td></tr>
          <tr><td className="label">Deposit Value (USD)</td><td className="value highlight">${parseFloat(data.depositValueUsd).toFixed(2)}</td></tr>
          <tr><td className="label">Principal Baseline</td><td className="value highlight">${parseFloat(data.principalBaselineUsd).toFixed(2)}</td></tr>
          <tr><td className="label">Claimable Yield</td><td className="value yield">${parseFloat(data.claimableYieldUsd).toFixed(2)}</td></tr>
          <tr><td className="label">Per-Tx Cap</td><td className="value">${parseFloat(data.perTxCapUsd).toFixed(2)}</td></tr>
        </tbody>
      </table>
      <p className="footnote">Last updated: {new Date(data.lastUpdate).toLocaleTimeString()}</p>
    </div>
  );
}