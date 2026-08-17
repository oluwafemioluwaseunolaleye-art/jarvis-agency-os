import type { Config } from "../../src/config/types.js";
import type { JarvisSystem } from "../../src/bootstrap.js";
import { buildTestSystem, type TestSystem } from "./testSystem.js";

export const TEST_API_KEY = "test-jarvis-api-key";

function buildConfig(overrides: Partial<Config["api"]> = {}): Config {
  return {
    anthropic: { apiKey: "test", model: "test-model" },
    supabase: { url: "http://localhost", anonKey: null, serviceRoleKey: "test" },
    api: { jarvisApiKey: TEST_API_KEY, port: 0, ...overrides },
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
      jarvisApi: Boolean(overrides.jarvisApiKey ?? TEST_API_KEY),
      googlePlaces: false,
      gmail: false,
      googleCalendar: false,
      manychat: false,
      vapi: false,
      make: false,
      mcp: false,
    },
  };
}

export function buildTestJarvisSystem(options: { apiKeyConfigured?: boolean } = {}): JarvisSystem & { test: TestSystem } {
  const test = buildTestSystem();
  const config = buildConfig(options.apiKeyConfigured === false ? { jarvisApiKey: null } : {});

  return {
    config,
    logger: test.logger,
    repos: test.repos,
    toolRegistry: test.toolRegistry,
    agentRegistry: test.agentRegistry,
    memory: test.memory,
    orchestrator: test.orchestrator,
    test,
  };
}
