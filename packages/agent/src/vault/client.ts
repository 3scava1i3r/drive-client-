import { type Address, createPublicClient, createWalletClient, http } from "viem";
import { privateKeyToAccount } from "viem/accounts";
import { env, CHAIN_IDS, rpcTransport, CONTRACTS } from "../config.js";
import { logger } from "../logging/logger.js";

const MANTLE_CHAIN = {
  id: CHAIN_IDS["mantle"],
  name: "Mantle",
  nativeCurrency: { name: "MNT", symbol: "MNT", decimals: 18 },
  rpcUrls: { default: { http: [env.MANTLE_RPC_URL] } },
} as const;

const VAULT_ABI = [
  {
    type: "function",
    name: "owner",
    inputs: [],
    outputs: [{ type: "address" }],
    stateMutability: "view",
  },
  {
    type: "function",
    name: "agent",
    inputs: [],
    outputs: [{ type: "address" }],
    stateMutability: "view",
  },
  {
    type: "function",
    name: "getCurrentPositionValue",
    inputs: [],
    outputs: [{ type: "uint256" }],
    stateMutability: "view",
  },
  {
    type: "function",
    name: "getClaimableAmount",
    inputs: [],
    outputs: [{ type: "uint256" }],
    stateMutability: "view",
  },
  {
    type: "function",
    name: "principalBaseline",
    inputs: [],
    outputs: [{ type: "uint256" }],
    stateMutability: "view",
  },
  {
    type: "function",
    name: "perTxCap",
    inputs: [],
    outputs: [{ type: "uint256" }],
    stateMutability: "view",
  },
  {
    type: "function",
    name: "claim",
    inputs: [
      { type: "uint256", name: "amount" },
      { type: "address", name: "recipient" },
    ],
    outputs: [],
    stateMutability: "nonpayable",
  },
  {
    type: "function",
    name: "deposit",
    inputs: [{ type: "uint256", name: "amount" }],
    outputs: [],
    stateMutability: "nonpayable",
  },
  {
    type: "function",
    name: "setAgent",
    inputs: [{ type: "address", name: "newAgent" }],
    outputs: [],
    stateMutability: "nonpayable",
  },
  {
    type: "function",
    name: "setRecipientWhitelist",
    inputs: [
      { type: "address", name: "recipient" },
      { type: "bool", name: "allowed" },
    ],
    outputs: [],
    stateMutability: "nonpayable",
  },
  {
    type: "function",
    name: "setPerTxCap",
    inputs: [{ type: "uint256", name: "newCap" }],
    outputs: [],
    stateMutability: "nonpayable",
  },
] as const;

function getPublicClient() {
  return createPublicClient({
    chain: MANTLE_CHAIN,
    transport: rpcTransport("mantle"),
  });
}

function getAccount() {
  if (!env.AGENT_PRIVATE_KEY) throw new Error("AGENT_PRIVATE_KEY not set");
  return privateKeyToAccount(env.AGENT_PRIVATE_KEY);
}

function getWalletClient() {
  const account = getAccount();
  return createWalletClient({
    account,
    chain: MANTLE_CHAIN,
    transport: rpcTransport("mantle"),
  });
}

export interface VaultState {
  owner: Address;
  agent: Address;
  positionValue: string;
  claimable: string;
  baseline: string;
  perTxCap: string;
  totalUsd: number;
  claimableUsd: number;
}

export async function getVaultState(vaultAddress: Address): Promise<VaultState> {
  const pc = getPublicClient();
  const [owner, agent, positionValue, claimable, baseline, perTxCap] = await Promise.all([
    pc.readContract({ address: vaultAddress, abi: VAULT_ABI, functionName: "owner" }),
    pc.readContract({ address: vaultAddress, abi: VAULT_ABI, functionName: "agent" }),
    pc.readContract({ address: vaultAddress, abi: VAULT_ABI, functionName: "getCurrentPositionValue" }),
    pc.readContract({ address: vaultAddress, abi: VAULT_ABI, functionName: "getClaimableAmount" }),
    pc.readContract({ address: vaultAddress, abi: VAULT_ABI, functionName: "principalBaseline" }),
    pc.readContract({ address: vaultAddress, abi: VAULT_ABI, functionName: "perTxCap" }),
  ]);

  return {
    owner,
    agent,
    positionValue: positionValue.toString(),
    claimable: claimable.toString(),
    baseline: baseline.toString(),
    perTxCap: perTxCap.toString(),
    totalUsd: Number(positionValue) / 1e6,
    claimableUsd: Number(claimable) / 1e6,
  };
}

export async function claimYield(
  vaultAddress: Address,
  amount: bigint,
  recipient: Address,
): Promise<`0x${string}`> {
  logger.info({ amount: amount.toString(), recipient }, "Claiming yield from vault");
  const wc = getWalletClient();
  const txHash = await wc.writeContract({
    address: vaultAddress,
    abi: VAULT_ABI,
    functionName: "claim",
    args: [amount, recipient],
  });
  logger.info({ txHash }, "Yield claimed");
  return txHash;
}

export async function depositToVault(
  vaultAddress: Address,
  amount: bigint,
): Promise<`0x${string}`> {
  logger.info({ amount: amount.toString() }, "Depositing to vault");
  const wc = getWalletClient();
  const txHash = await wc.writeContract({
    address: vaultAddress,
    abi: VAULT_ABI,
    functionName: "deposit",
    args: [amount],
  });
  logger.info({ txHash }, "Deposit confirmed");
  return txHash;
}
