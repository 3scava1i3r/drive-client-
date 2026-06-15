import { type Address, type PublicClient, parseEventLogs } from "viem";
import { env, CONTRACTS, CHAIN_IDS, rpcTransport } from "../config.js";
import { logger } from "../logging/logger.js";
import { createPublicClient, createWalletClient } from "viem";
import { privateKeyToAccount } from "viem/accounts";

const MANTLE_CHAIN = {
  id: CHAIN_IDS["mantle"],
  name: "Mantle",
  nativeCurrency: { name: "MNT", symbol: "MNT", decimals: 18 },
  rpcUrls: { default: { http: [env.MANTLE_RPC_URL] } },
} as const;

function getPublicClient(): PublicClient {
  return createPublicClient({
    chain: MANTLE_CHAIN,
    transport: rpcTransport("mantle"),
  });
}

const IDENTITY_ABI = [
  {
    type: "function",
    name: "registerAgent",
    inputs: [{ type: "string", name: "agentURI" }],
    outputs: [{ type: "uint256", name: "agentId" }],
    stateMutability: "nonpayable",
  },
  {
    type: "event",
    name: "Registered",
    inputs: [
      { type: "address", name: "agent", indexed: true },
      { type: "uint256", name: "agentId", indexed: false },
    ],
    outputs: [],
    anonymous: false,
  },
] as const;

export async function registerAgent(agentURI: string): Promise<{ txHash: `0x${string}`; agentId: bigint | null }> {
  if (!env.AGENT_PRIVATE_KEY) throw new Error("AGENT_PRIVATE_KEY not set");
  const account = privateKeyToAccount(env.AGENT_PRIVATE_KEY);
  const walletClient = createWalletClient({
    account,
    chain: MANTLE_CHAIN,
    transport: rpcTransport("mantle"),
  });

  try {
    const txHash = await walletClient.writeContract({
      address: CONTRACTS.IDENTITY_REGISTRY,
      abi: IDENTITY_ABI,
      functionName: "registerAgent",
      args: [agentURI],
    });
    logger.info({ txHash }, "ERC-8004 agent registered, waiting for receipt");

    const receipt = await getPublicClient().waitForTransactionReceipt({ hash: txHash });
    const logs = parseEventLogs({
      abi: IDENTITY_ABI,
      logs: receipt.logs,
      eventName: "Registered",
    });

    const agentId = logs.length > 0 ? logs[0].args.agentId : null;
    logger.info({ agentId: agentId?.toString() }, "ERC-8004 agent ID obtained");
    return { txHash, agentId };
  } catch (err) {
    logger.error({ err }, "ERC-8004 registration failed");
    throw err;
  }
}
