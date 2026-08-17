import type Anthropic from "@anthropic-ai/sdk";
import type { Repositories } from "../../database/repositories.js";
import type { RiskLevel } from "../../database/types.js";
import type { AgentRegistry } from "../../agents/types.js";
import type { ToolRegistry } from "../../tools/registry/toolRegistry.js";
import type { Logger } from "../../logging/logger.js";
import type { PermissionPolicy } from "../permissions/types.js";
import type { ConfirmationManager } from "../permissions/confirmationManager.js";
import type { MemoryStore } from "../memory/types.js";

export interface JarvisRequest {
  sessionId: string;
  /** The user's free-text request. Empty string on a pure confirmation follow-up. */
  text: string;
  confirmationToken?: string;
  confirmed?: boolean;
}

export type JarvisStatus = "OK" | "NEEDS_CONFIRMATION" | "ERROR";

export interface JarvisResponse {
  status: JarvisStatus;
  /** Concise, user-facing. Never leaks chain-of-thought or internals. */
  message: string;
  pendingConfirmation?: { token: string; summary: string; riskLevel: RiskLevel };
}

// Thin wrapper interface around the Anthropic SDK so the orchestrator can be
// unit-tested against a scripted FakeAnthropicClient with zero API calls.
export interface AnthropicClient {
  createMessage(params: {
    system: string;
    messages: Anthropic.MessageParam[];
    tools: Anthropic.Tool[];
  }): Promise<Anthropic.Message>;
}

export interface OrchestratorDeps {
  anthropic: AnthropicClient;
  toolRegistry: ToolRegistry;
  agentRegistry: AgentRegistry;
  permissionPolicy: PermissionPolicy;
  confirmations: ConfirmationManager;
  memory: MemoryStore;
  logger: Logger;
  repos: Repositories;
  /** Upper bound on sequential tool calls within a single user request (and, separately, within a single resumed confirmation). Prevents runaway loops/cost. */
  maxToolCallsPerRequest?: number;
}
