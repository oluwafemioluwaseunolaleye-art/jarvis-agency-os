import type { Repositories } from "../../database/repositories.js";
import type { MemoryStore } from "../../core/memory/types.js";
import type { Logger } from "../../logging/logger.js";

export type RiskLevel = "LOW" | "MEDIUM" | "HIGH";

// A hand-written subset of JSON Schema — deliberately small (this is all
// Anthropic's tool-use `input_schema` needs), not a generic JSON Schema type.
export interface JSONSchema {
  type: "object";
  properties: Record<string, unknown>;
  required?: string[];
  additionalProperties?: boolean;
}

export interface ToolContext {
  requestId: string;
  sessionId: string;
  memory: MemoryStore;
  logger: Logger;
  repos: Repositories;
}

export interface ToolResult<T = unknown> {
  success: boolean;
  data?: T;
  // Human-readable and safe to relay to the user verbatim — never leak stack
  // traces or internal details here.
  error?: string;
  meta?: Record<string, unknown>;
}

export interface Tool<TInput = any, TOutput = any> {
  /** Unique, snake_case, called verbatim by Claude's tool-use API. */
  name: string;
  /** Shown to Claude verbatim — be precise about side effects and risk. */
  description: string;
  inputSchema: JSONSchema;
  riskLevel: RiskLevel;
  /** Name of the Agent that owns this tool (see AgentRegistry.findByTool). */
  ownerAgent: string;
  execute(input: TInput, ctx: ToolContext): Promise<ToolResult<TOutput>>;
}
