import type { Agent, AgentRegistry } from "../types.js";
import type { ToolRegistry } from "../../tools/registry/toolRegistry.js";
import type { McpAdapterRegistry } from "../../integrations/mcp/registry.js";
import { createStubTool } from "../stubTool.js";
import { createCheckAutomationTool } from "../../tools/automation/checkAutomation.js";

const AGENT_NAME = "monitoring";

const investigateAutomationErrorTool = createStubTool({
  name: "investigate_automation_error",
  description: "Investigate a failed client automation (Make.com scenario) and propose a fix.",
  ownerAgent: AGENT_NAME,
});

const agentDefinition: Agent = {
  name: AGENT_NAME,
  status: "STUB",
  description: "Will investigate and propose fixes for failed client automations. Architecture-only for now; check_automation exists but is not yet connected to Make.com.",
  toolNames: [investigateAutomationErrorTool.name, "check_automation"],
  systemPromptFragment: "The full investigation workflow (investigate_automation_error) is not implemented. check_automation is LOW risk but not yet connected to Make.com.",
};

export function registerMonitoringAgent(toolRegistry: ToolRegistry, agentRegistry: AgentRegistry, mcp: McpAdapterRegistry): void {
  toolRegistry.register(investigateAutomationErrorTool);
  toolRegistry.register(createCheckAutomationTool(mcp.get("make")));
  agentRegistry.register(agentDefinition);
}
