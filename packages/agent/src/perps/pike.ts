import { type Address, createPublicClient, createWalletClient, http } from "viem";
import { privateKeyToAccount } from "viem/accounts";
import { env, CHAIN_IDS, CONTRACTS, rpcTransport } from "../config.js";
import { logger } from "../logging/logger.js";

const MANTLE_CHAIN = {
  id: CHAIN_IDS["mantle"],
  name: "Mantle",
  nativeCurrency: { name: "MNT", symbol: "MNT", decimals: 18 },
  rpcUrls: { default: { http: [env.MANTLE_RPC_URL] } },
} as const;

const PIKEPERPS_ABI = [
  {
    type: "function",
    name: "openLong",
    inputs: [
      { type: "address", name: "token" },
      { type: "uint256", name: "margin" },
      { type: "uint256", name: "leverage" },
    ],
    outputs: [{ type: "uint256", name: "positionId" }],
    stateMutability: "nonpayable",
  },
  {
    type: "function",
    name: "openShort",
    inputs: [
      { type: "address", name: "token" },
      { type: "uint256", name: "margin" },
      { type: "uint256", name: "leverage" },
    ],
    outputs: [{ type: "uint256", name: "positionId" }],
    stateMutability: "nonpayable",
  },
  {
    type: "function",
    name: "closePosition",
    inputs: [{ type: "uint256", name: "positionId" }],
    outputs: [],
    stateMutability: "nonpayable",
  },
  {
    type: "function",
    name: "getPositions",
    inputs: [{ type: "address", name: "trader" }],
    outputs: [{
      type: "tuple[]",
      components: [
        { type: "uint256", name: "id" },
        { type: "address", name: "token" },
        { type: "bool", name: "isLong" },
        { type: "uint256", name: "size" },
        { type: "uint256", name: "margin" },
        { type: "uint256", name: "leverage" },
        { type: "int256", name: "pnl" },
      ],
    }],
    stateMutability: "view",
  },
] as const;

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

function getPublicClient() {
  return createPublicClient({
    chain: MANTLE_CHAIN,
    transport: rpcTransport("mantle"),
  });
}

export interface Position {
  id: bigint;
  token: Address;
  isLong: boolean;
  size: bigint;
  margin: bigint;
  leverage: bigint;
  pnl: bigint;
}

export interface LongParams {
  marketAddress: Address;
  payAmount: bigint;
  leverage: bigint;
}

export interface ShortParams {
  marketAddress: Address;
  payAmount: bigint;
  leverage: bigint;
}

export async function openLong(params: LongParams): Promise<string> {
  logger.info({
    market: params.marketAddress,
    amount: params.payAmount.toString(),
    leverage: params.leverage.toString(),
  }, "Opening long position");

  try {
    const wc = getWalletClient();
    const txHash = await wc.writeContract({
      address: CONTRACTS.PIKEPERPS_TRADING,
      abi: PIKEPERPS_ABI,
      functionName: "openLong",
      args: [params.marketAddress, params.payAmount, params.leverage],
    });
    logger.info({ txHash }, "Long position opened");
    return txHash;
  } catch (err) {
    logger.error({ err }, "Failed to open long position");
    throw err;
  }
}

export async function openShort(params: ShortParams): Promise<string> {
  logger.info({
    market: params.marketAddress,
    amount: params.payAmount.toString(),
    leverage: params.leverage.toString(),
  }, "Opening short position");

  try {
    const wc = getWalletClient();
    const txHash = await wc.writeContract({
      address: CONTRACTS.PIKEPERPS_TRADING,
      abi: PIKEPERPS_ABI,
      functionName: "openShort",
      args: [params.marketAddress, params.payAmount, params.leverage],
    });
    logger.info({ txHash }, "Short position opened");
    return txHash;
  } catch (err) {
    logger.error({ err }, "Failed to open short position");
    throw err;
  }
}

export async function closePosition(positionId: bigint): Promise<string> {
  logger.info({ positionId: positionId.toString() }, "Closing position");

  const wc = getWalletClient();
  const txHash = await wc.writeContract({
    address: CONTRACTS.PIKEPERPS_TRADING,
    abi: PIKEPERPS_ABI,
    functionName: "closePosition",
    args: [positionId],
  });
  logger.info({ txHash }, "Position closed");
  return txHash;
}

export async function getPositions(): Promise<Position[]> {
  try {
    const account = getAccount();
    const result = await getPublicClient().readContract({
      address: CONTRACTS.PIKEPERPS_TRADING,
      abi: PIKEPERPS_ABI,
      functionName: "getPositions",
      args: [account.address],
    });
    return result as unknown as Position[];
  } catch (err) {
    logger.warn({ err }, "Failed to fetch positions");
    return [];
  }
}
