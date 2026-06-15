import { config as dotenvConfig } from "dotenv";
import { resolve } from "path";
import { z } from "zod";
import { type Chain, type Address, type Transport, http, fallback } from "viem";

dotenvConfig({ path: resolve(process.cwd(), ".env"), quiet: true });
dotenvConfig({ path: resolve(process.cwd(), "..", "..", ".env"), quiet: true });

const envSchema = z.object({
  VENICE_API_KEY: z.string().optional(),
  VENICE_BASE_URL: z.string().url().default("https://api.venice.ai/api/v1/"),
  BYBIT_API_KEY: z.string().optional(),
  BYBIT_API_SECRET: z.string().optional(),
  REALCLAW_API_KEY: z.string().optional(),
  AGENT_PRIVATE_KEY: z.string().optional().transform((v) =>
    v?.startsWith("0x") ? (v as `0x${string}`) : undefined,
  ),
  JUDGE_PRIVATE_KEY: z.string().optional().transform((v) =>
    v?.startsWith("0x") ? (v as `0x${string}`) : undefined,
  ),
  MANTLE_RPC_URL: z.string().url().default("https://rpc.mantle.xyz"),
  MANTLE_SEPOLIA_RPC_URL: z.string().url().default("https://rpc.sepolia.mantle.xyz"),
  VAULT_PRODUCTION_ADDRESS: z.string().optional(),
  VAULT_HARNESS_ADDRESS: z.string().optional(),
});

const parsed = envSchema.safeParse(process.env);
if (!parsed.success) {
  console.error("Missing or invalid environment variables:");
  for (const issue of parsed.error.issues) {
    console.error(`  ${issue.path.join(".")}: ${issue.message}`);
  }
  process.exit(1);
}

export const env = parsed.data;

export type ChainEnv = "mantle" | "mantle-sepolia";

export const CHAIN_IDS = {
  "mantle": 5000,
  "mantle-sepolia": 5003,
} as const;

export const CONTRACTS = {
  VAULT_PRODUCTION: env.VAULT_PRODUCTION_ADDRESS as Address | undefined,
  VAULT_HARNESS: env.VAULT_HARNESS_ADDRESS as Address | undefined,

  // Mantle tokens (mainnet)
  MNT: "0x78c1b0C915c4FAA5FffA6CAbf0219DA63d7f4cb8" as Address,
  USDC: "0x09Bc4E0D864854c6aFB6eB9A9cdF58aC190D0dF9" as Address,
  METH: "0xcDA86A272531e8640cD7F1a92c01839911B90bb0" as Address,
  USDY: "0x5bE26527e817998A7206475496fDE1E68957c5A6" as Address,

  // Chainlink feed addresses (Mantle mainnet)
  FEED_USDC_USD: "0x22b422CECb0D4Bd5afF3EA999b048FA17F5263bD" as Address,
  FEED_MNT_USD: "0xD97F20bEbeD74e8144134C4b148fE93417dd0F96" as Address,
  FEED_ETH_USD: "0x5bc7Cf88EB131DB18b5d7930e793095140799aD5" as Address,

  // PikePerps
  PIKEPERPS_TRADING: "0x6b9bb36519538e0C073894E964E90172E1c0B41F" as Address,
  PIKEPERPS_FACTORY: "0x083c920Eb055997a4becf51d9854dCd441a40b3E" as Address,

  // ERC-8004 on Mantle (to be confirmed)
  IDENTITY_REGISTRY: "0x8004A818BFB912233c491871b3d84c89A494BD9e" as Address,
  REPUTATION_REGISTRY: "0x8004B663056A597Dffe9eCcC1965A193B7388713" as Address,
  VALIDATION_REGISTRY: "0x8004Cb1BF31DAf7788923b405b754f57acEB4272" as Address,
} as const;

const RPC_URLS: Record<string, string> = {
  "mantle": env.MANTLE_RPC_URL,
  "mantle-sepolia": env.MANTLE_SEPOLIA_RPC_URL,
};

const FALLBACK_RPC_URLS: Record<string, string> = {
  "mantle": "https://mantle-rpc.publicnode.com",
  "mantle-sepolia": "https://mantle-sepolia-rpc.publicnode.com",
};

const RPC_OPTIONS = { retryCount: 3, retryDelay: 1000, timeout: 30_000 } as const;

export function rpcTransport(chainEnv: ChainEnv): Transport {
  return fallback([
    http(RPC_URLS[chainEnv], RPC_OPTIONS),
    http(FALLBACK_RPC_URLS[chainEnv], RPC_OPTIONS),
  ]);
}
