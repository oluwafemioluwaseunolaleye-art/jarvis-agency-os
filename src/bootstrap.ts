// Single place that wires the whole system together: config -> Supabase ->
// repositories -> memory -> permissions -> tool/agent registries (every
// agent's register* function) -> Anthropic client -> orchestrator. Both the
// CLI (src/cli/repl.ts) and the API server (src/api/server.ts) call this so
// they share identical behavior.

import { loadConfig } from "./config/index.js";
import { ConsoleLogger, type Logger } from "./logging/logger.js";
import { createSupabaseClient } from "./integrations/supabase/client.js";
import { createSupabaseRepositories } from "./integrations/supabase/supabaseRepositories.js";
import { createDefaultMcpAdapterRegistry } from "./integrations/mcp/registry.js";
import type { Repositories } from "./database/repositories.js";
import { ToolRegistry } from "./tools/registry/toolRegistry.js";
import { AgentRegistry } from "./agents/types.js";
import { JarvisMemoryStore } from "./core/memory/memoryStore.js";
import type { MemoryStore } from "./core/memory/types.js";
import { DefaultPermissionPolicy } from "./core/permissions/permissionPolicy.js";
import { ConfirmationManager } from "./core/permissions/confirmationManager.js";
import { RealAnthropicClient } from "./core/jarvis/anthropicClient.js";
import { JarvisOrchestrator } from "./core/jarvis/orchestrator.js";
import type { Config } from "./config/types.js";

import { registerLeadResearchAgent } from "./agents/lead-research/agent.js";
import { registerLeadQualificationAgent } from "./agents/lead-qualification/agent.js";
import { registerOutreachAgent } from "./agents/outreach/agent.js";
import { registerSalesAgent } from "./agents/sales/agent.js";
import { registerOnboardingAgent } from "./agents/onboarding/agent.js";
import { registerSupportAgent } from "./agents/support/agent.js";
import { registerMonitoringAgent } from "./agents/monitoring/agent.js";
import { registerExecutiveAgent } from "./agents/executive/agent.js";

export interface JarvisSystem {
  config: Config;
  logger: Logger;
  repos: Repositories;
  toolRegistry: ToolRegistry;
  agentRegistry: AgentRegistry;
  memory: MemoryStore;
  orchestrator: JarvisOrchestrator;
}

export function createJarvisSystem(): JarvisSystem {
  const config = loadConfig();
  const logger = new ConsoleLogger();

  const supabase = createSupabaseClient(config.supabase.url, config.supabase.serviceRoleKey);
  const repos = createSupabaseRepositories(supabase, { confirmationTtlMinutes: config.confirmation.ttlMinutes });

  const mcp = createDefaultMcpAdapterRegistry(config);

  const toolRegistry = new ToolRegistry();
  const agentRegistry = new AgentRegistry();

  registerLeadResearchAgent(toolRegistry, agentRegistry, config.integrations.googlePlacesApiKey);
  registerLeadQualificationAgent(toolRegistry, agentRegistry);
  registerOutreachAgent(toolRegistry, agentRegistry, mcp);
  registerSalesAgent(toolRegistry, agentRegistry, mcp);
  registerOnboardingAgent(toolRegistry, agentRegistry);
  registerSupportAgent(toolRegistry, agentRegistry);
  registerMonitoringAgent(toolRegistry, agentRegistry, mcp);
  registerExecutiveAgent(toolRegistry, agentRegistry);

  const memory = new JarvisMemoryStore(repos);
  const permissionPolicy = new DefaultPermissionPolicy();
  const confirmations = new ConfirmationManager(repos.confirmations);
  const anthropic = new RealAnthropicClient(config.anthropic.apiKey, config.anthropic.model);

  const orchestrator = new JarvisOrchestrator({
    anthropic,
    toolRegistry,
    agentRegistry,
    permissionPolicy,
    confirmations,
    memory,
    logger,
    repos,
  });

  return { config, logger, repos, toolRegistry, agentRegistry, memory, orchestrator };
}
