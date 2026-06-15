import { useState, useCallback } from "react";

export function useFaucet() {
  const [loading, setLoading] = useState(false);
  const [txHash, setTxHash] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const mintTokens = useCallback(async (address: string, amount?: number) => {
    setLoading(true);
    setError(null);
    setTxHash(null);

    try {
      const params = new URLSearchParams({ address });
      if (amount) params.set("amount", String(amount));
      const res = await fetch(`/api/faucet?${params.toString()}`, { method: "POST" });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Faucet request failed");
      setTxHash(json.txHash);
      return json;
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Faucet request failed";
      setError(msg);
      return null;
    } finally {
      setLoading(false);
    }
  }, []);

  return { mintTokens, loading, txHash, error };
}