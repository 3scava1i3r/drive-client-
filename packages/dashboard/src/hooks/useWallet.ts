import { useState, useEffect, useCallback } from "react";

declare global {
  interface Window {
    ethereum?: {
      isMetaMask?: boolean;
      request: (args: { method: string; params?: unknown[] }) => Promise<unknown>;
      on: (event: string, handler: (...args: unknown[]) => void) => void;
      removeListener: (event: string, handler: (...args: unknown[]) => void) => void;
    };
  }
}

export const ANVIL_CHAIN = {
  chainId: "0x7a69", // 31337
  chainName: "Anvil Local",
  nativeCurrency: { name: "Ether", symbol: "ETH", decimals: 18 },
  rpcUrls: ["http://localhost:8545"],
  blockExplorerUrls: [],
};

export const FAUCET_DEFAULTS = {
  tokenAddress: "0x5FbDB2315678afecb367f032d93F642f64180aa3",
  vaultAddress: "0xCf7Ed3AccA5a467e9e704C703E8D87F634Fb0Fc9",
};

export interface WalletState {
  address: string | null;
  chainId: number | null;
  isConnecting: boolean;
  error: string | null;
}

export function useWallet() {
  const [state, setState] = useState<WalletState>({
    address: null,
    chainId: null,
    isConnecting: false,
    error: null,
  });

  const updateAccounts = useCallback((accounts: unknown) => {
    if (Array.isArray(accounts) && accounts.length > 0) {
      setState((prev) => ({ ...prev, address: accounts[0] as string, error: null }));
    } else {
      setState((prev) => ({ ...prev, address: null }));
    }
  }, []);

  const updateChainId = useCallback((chainId: unknown) => {
    setState((prev) => ({ ...prev, chainId: Number(chainId) }));
  }, []);

  // Listen for MetaMask events
  useEffect(() => {
    const ethereum = window.ethereum;
    if (!ethereum) return;

    const handleAccountsChanged = (accounts: unknown) => updateAccounts(accounts);
    const handleChainChanged = (chainId: unknown) => updateChainId(chainId);

    ethereum.on("accountsChanged", handleAccountsChanged);
    ethereum.on("chainChanged", handleChainChanged);

    // Restore previous connection if available
    ethereum
      .request({ method: "eth_accounts" })
      .then((accounts) => updateAccounts(accounts))
      .catch(() => {});

    ethereum
      .request({ method: "eth_chainId" })
      .then((id) => updateChainId(id))
      .catch(() => {});

    return () => {
      ethereum.removeListener("accountsChanged", handleAccountsChanged);
      ethereum.removeListener("chainChanged", handleChainChanged);
    };
  }, [updateAccounts, updateChainId]);

  const connect = useCallback(async () => {
    const ethereum = window.ethereum;
    if (!ethereum) {
      setState((prev) => ({ ...prev, error: "MetaMask not installed" }));
      return;
    }

    setState((prev) => ({ ...prev, isConnecting: true, error: null }));

    try {
      const accounts = (await ethereum.request({
        method: "eth_requestAccounts",
      })) as string[];

      const chainId = (await ethereum.request({
        method: "eth_chainId",
      })) as string;

      setState({
        address: (accounts[0] ?? null) as string | null,
        chainId: Number(chainId),
        isConnecting: false,
        error: null,
      });
    } catch (err) {
      setState((prev) => ({
        ...prev,
        isConnecting: false,
        error: err instanceof Error ? err.message : "Failed to connect",
      }));
    }
  }, []);

  const addAnvilNetwork = useCallback(async () => {
    const ethereum = window.ethereum;
    if (!ethereum) return;

    try {
      await ethereum.request({
        method: "wallet_addEthereumChain",
        params: [ANVIL_CHAIN],
      });
    } catch (err) {
      setState((prev) => ({
        ...prev,
        error: err instanceof Error ? err.message : "Failed to add Anvil network",
      }));
    }
  }, []);

  const switchToAnvil = useCallback(async () => {
    const ethereum = window.ethereum;
    if (!ethereum) return;

    try {
      await ethereum.request({
        method: "wallet_switchEthereumChain",
        params: [{ chainId: ANVIL_CHAIN.chainId }],
      });
    } catch (err: unknown) {
      const switchErr = err as { code?: number };
      if (switchErr.code === 4902) {
        // Chain not added yet, add it
        await addAnvilNetwork();
      } else {
        setState((prev) => ({
          ...prev,
          error: err instanceof Error ? err.message : "Failed to switch network",
        }));
      }
    }
  }, [addAnvilNetwork]);

  const isCorrectNetwork = state.chainId === 31337;
  const hasMetaMask = typeof window !== "undefined" && !!window.ethereum?.isMetaMask;

  return {
    ...state,
    connect,
    addAnvilNetwork,
    switchToAnvil,
    isCorrectNetwork,
    hasMetaMask,
  };
}