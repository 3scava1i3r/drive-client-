import { useWallet, FAUCET_DEFAULTS } from "../hooks/useWallet";
import { useFaucet } from "../hooks/useFaucet";

export default function WalletBar() {
  const wallet = useWallet();
  const faucet = useFaucet();

  const handleFaucet = async () => {
    if (!wallet.address) return;
    await faucet.mintTokens(wallet.address, 50000);
  };

  const truncate = (addr: string) =>
    `${addr.slice(0, 6)}...${addr.slice(-4)}`;

  return (
    <div className="wallet-bar">
      {/* Connect / Network Switch */}
      {!wallet.hasMetaMask ? (
        <span className="wallet-hint">Install MetaMask</span>
      ) : !wallet.address ? (
        <button
          className="wallet-btn connect"
          onClick={wallet.connect}
          disabled={wallet.isConnecting}
        >
          {wallet.isConnecting ? "Connecting..." : "🔌 Connect Wallet"}
        </button>
      ) : !wallet.isCorrectNetwork ? (
        <button className="wallet-btn network" onClick={wallet.switchToAnvil}>
          ⛓️ Switch to Anvil (31337)
        </button>
      ) : (
        <>
          <span className="wallet-address" title={wallet.address}>
            🟢 {truncate(wallet.address)}
          </span>
          <span className="network-badge">Anvil ✓</span>
        </>
      )}

      {/* Faucet */}
      <button
        className="wallet-btn faucet"
        onClick={handleFaucet}
        disabled={!wallet.isCorrectNetwork || faucet.loading}
        title="Mint 50,000 TYA test tokens + approve vault"
      >
        {faucet.loading ? "⏳ Minting..." : "💰 Faucet (50k TYA)"}
      </button>

      {/* Faucet feedback */}
      {faucet.txHash && (
        <span className="faucet-success" title={faucet.txHash}>
          ✅ Minted! Tx: {truncate(faucet.txHash)}
        </span>
      )}
      {faucet.error && (
        <span className="faucet-error">⚠️ {faucet.error}</span>
      )}
      {wallet.error && (
        <span className="faucet-error">⚠️ {wallet.error}</span>
      )}
    </div>
  );
}