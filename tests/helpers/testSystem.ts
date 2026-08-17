import { createInMemoryRepositories } from "../../src/database/fakes/inMemoryRepositories.js";
import type { Repositories } from "../../src/database/repositories.js";
import { SilentLogger } from "../../src/logging/logger.js";
import { ToolRegistry } from "../../src/tools/registry/toolRegistry.js";
import { AgentRegistry } from "../../src/agents/types.js";
import { JarvisMemoryStore } from "../../src/core/memory/memoryStore.js";
import { DefaultPermissionPolicy } from "../../src/core/permissions/permissionPolicy.js";
import { ConfirmationManager } from "../../src/core/permissions/confirmationManager.js";
import { JarvisOrchestrator } from "../../src/core/jarvis/orchestrator.js";
import { registerLeadResearchAgent } from "../../src/agents/lead-research/agent.js";
import { registerLeadQualificationAgent } from "../../src/agents/lead-qualification/agent.js";
import { registerOutreachAgent } from "../../src/agents/outreach/agent.js";
import { registerSalesAgent } from "../../src/agents/sales/agent.js";
import { registerOnboardingAgent } from "../../src/agents/onboarding/agent.js";
import { registerSupportAgent } from "../../src/agents/support/agent.js";
import { registerMonitoringAgent } from "../../src/agents/monitoring/agent.js";
import { registerExecutiveAgent } from "../../src/agents/executive/agent.js";
import { createDefaultMcpAdapterRegistry } from "../../src/integrations/mcp/registry.js";
import type { Config } from "../../src/config/types.js";
import { FakeAnthropicClient } from "./fakeAnthropicClient.js";

const TEST_CONFIG: Config = {
  anthropic: { apiKey: "test-key", model: "test-model" },
  supabase: { url: "http://localhost", anonKey: null, serviceRoleKey: "test" },
  api: { jarvisApiKey: "test-api-key", port: 3000 },
  confirmation: { ttlMinutes: 15 },
  integrations: {
    googlePlacesApiKey: null,
    gmail: { clientId: null, clientSecret: null, refreshToken: null },
    googleCalendar: { clientId: null, clientSecret: null, refreshToken: null },
    manychatApiKey: null,
    vapiApiKey: null,
    make: { apiUrl: null, apiKey: null },
    mcpServerUrl: null,
  },
  integrationStatus: {
    supabase: true,
    anthropic: true,
    jarvisApi: true,
    googlePlaces: false,
    gmail: false,
    googleCalendar: false,
    manychat: false,
    vapi: false,
    make: false,
    mcp: false,
  },
};

export function buildFullAgentRegistry(): { toolRegistry: ToolRegistry; agentRegistry: AgentRegistry } {
  const toolRegistry = new ToolRegistry();
  const agentRegistry = new AgentRegistry();
  const mcp = createDefaultMcpAdapterRegistry(TEST_CONFIG);

  registerLeadResearchAgent(toolRegistry, agentRegistry);
  registerLeadQualificationAgent(toolRegistry, agentRegistry);
  registerOutreachAgent(toolRegistry, agentRegistry, mcp);
  registerSalesAgent(toolRegistry, agentRegistry, mcp);
  registerOnboardingAgent(toolRegistry, agentRegistry);
  registerSupportAgent(toolRegistry, agentRegistry);
  registerMonitoringAgent(toolRegistry, agentRegistry, mcp);
  registerExecutiveAgent(toolRegistry, agentRegistry);

  return { toolRegistry, agentRegistry };
}

export interface TestSystem {
  repos: Repositories;
  toolRegistry: ToolRegistry;
  agentRegistry: AgentRegistry;
  memory: JarvisMemoryStore;
  logger: SilentLogger;
  anthropic: FakeAnthropicClient;
  orchestrator: JarvisOrchestrator;
}

export function buildTestSystem(options: { maxToolCallsPerRequest?: number } = {}): TestSystem {
  const repos = createInMemoryRepositories();
  const { toolRegistry, agentRegistry } = buildFullAgentRegistry();
  const memory = new JarvisMemoryStore(repos);
  const logger = new SilentLogger();
  const anthropic = new FakeAnthropicClient();
  const permissionPolicy = new DefaultPermissionPolicy();
  const confirmations = new ConfirmationManager(repos.confirmations);

  const orchestrator = new JarvisOrchestrator({
    anthropic,
    toolRegistry,
    agentRegistry,
    permissionPolicy,
    confirmations,
    memory,
    logger,
    repos,
    maxToolCallsPerRequest: options.maxToolCallsPerRequest,
  });

  return { repos, toolRegistry, agentRegistry, memory, logger, anthropic, orchestrator };
}
