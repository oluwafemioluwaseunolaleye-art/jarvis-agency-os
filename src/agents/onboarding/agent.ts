import type { Agent, AgentRegistry } from "../types.js";
import type { ToolRegistry } from "../../tools/registry/toolRegistry.js";
import { createStubTool } from "../stubTool.js";
import { getClientTool } from "../../tools/clients/getClient.js";
import { createClientTool } from "../../tools/clients/createClient.js";

const AGENT_NAME = "onboarding";

const onboardClientTool = createStubTool({
  name: "onboard_client",
  description: "Run the full new-client onboarding workflow (contract, welcome sequence, initial automation setup tasks).",
  ownerAgent: AGENT_NAME,
});

const agentDefinition: Agent = {
  name: AGENT_NAME,
  status: "STUB",
  description: "Will run full client onboarding workflows. Architecture-only for now; get_client/create_client are real, plain data operations you can use directly.",
  toolNames: [onboardClientTool.name, getClientTool.name, createClientTool.name],
  systemPromptFragment: "The full onboarding workflow (onboard_client) is not implemented. get_client and create_client are real, LOW-risk data operations against the clients table you can use directly if asked to just create/look up a client record.",
};

export function registerOnboardingAgent(toolRegistry: ToolRegistry, agentRegistry: AgentRegistry): void {
  toolRegistry.register(onboardClientTool);
  toolRegistry.register(getClientTool);
  toolRegistry.register(createClientTool);
  agentRegistry.register(agentDefinition);
}
