import { z } from "zod";

export const ParsedIntentSchema = z.object({
  targetAllocation: z.record(z.string(), z.number()),
  dailyBudgetUsd: z.number(),
  timeWindowDays: z.number(),
  maxTradesPerDay: z.number(),
  maxPerTradeUsd: z.number().optional().default(0),
  maxSlippage: z.number(),
  driftThreshold: z.number(),
});

export type ParsedIntent = z.infer<typeof ParsedIntentSchema>;

export const SwapRecordSchema = z.object({
  txHash: z.string(),
  direction: z.string(),
  token: z.string(),
  size: z.string(),
  status: z.string(),
  timestamp: z.string(),
});

export type SwapRecord = z.infer<typeof SwapRecordSchema>;

export const AuditReportSchema = z.object({
  allows: z.array(z.string()),
  prevents: z.array(z.string()),
  worstCase: z.string(),
  warnings: z.array(z.string()),
});

export type AuditReport = z.infer<typeof AuditReportSchema>;

export const AgentLogEntrySchema = z.object({
  timestamp: z.string(),
  sequence: z.number(),
  action: z.string(),
  cycle: z.number().optional(),
  tool: z.string().optional(),
  parameters: z.record(z.string(), z.unknown()).optional(),
  result: z.record(z.string(), z.unknown()).optional(),
  duration_ms: z.number().optional(),
  error: z.string().optional(),
});

export type AgentLogEntry = z.infer<typeof AgentLogEntrySchema>;

export const IntentRecordSchema = z.object({
  id: z.string(),
  walletAddress: z.string(),
  intentText: z.string(),
  parsedIntent: z.string(),
  status: z.string(),
  createdAt: z.number(),
  expiresAt: z.number(),
  cycle: z.number(),
  tradesExecuted: z.number(),
  totalSpentUsd: z.number(),
  lastCycleAt: z.number().nullable().optional(),
  workerStatus: z.string().optional(),
  agentId: z.string().nullable().optional(),
  permissions: z.string().nullable().optional(),
  delegationManager: z.string().nullable().optional(),
  dependencies: z.string().nullable().optional(),
});

export type IntentRecord = z.infer<typeof IntentRecordSchema>;
