import type { Agent, AgentRegistry } from "../types.js";
import type { ToolRegistry } from "../../tools/registry/toolRegistry.js";
import { createStubTool } from "../stubTool.js";

const AGENT_NAME = "support";

const handleSupportRequestTool = createStubTool({
  name: "handle_support_request",
  description: "Triage and respond to an existing client's support request.",
  ownerAgent: AGENT_NAME,
});

const agentDefinition: Agent = {
  name: AGENT_NAME,
  status: "STUB",
  description: "Will triage and respond to client support requests. Architecture-only for now.",
  toolNames: [handleSupportRequestTool.name],
  systemPromptFragment: "Not implemented — if asked to handle a client support request, call handle_support_request and report its honest not-implemented result.",
};

export function registerSupportAgent(toolRegistry: ToolRegistry, agentRegistry: AgentRegistry): void {
  toolRegistry.register(handleSupportRequestTool);
  agentRegistry.register(agentDefinition);
}
