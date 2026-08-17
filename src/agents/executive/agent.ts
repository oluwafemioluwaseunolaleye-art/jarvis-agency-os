import type { Agent, AgentRegistry } from "../types.js";
import type { ToolRegistry } from "../../tools/registry/toolRegistry.js";
import { createStubTool } from "../stubTool.js";

const AGENT_NAME = "executive";

const generateExecutiveReportTool = createStubTool({
  name: "generate_executive_report",
  description: "Generate a cross-agent executive summary (pipeline health, client status, automation health, priorities for today).",
  ownerAgent: AGENT_NAME,
});

const agentDefinition: Agent = {
  name: AGENT_NAME,
  status: "STUB",
  description: "Will generate cross-agent executive summaries (e.g. \"show me today's priorities\"). Architecture-only for now.",
  toolNames: [generateExecutiveReportTool.name],
  systemPromptFragment: "Not implemented — if asked for an executive summary or today's priorities, call generate_executive_report and report its honest not-implemented result. In the meantime, search_leads/list-style tools can answer narrower questions directly.",
};

export function registerExecutiveAgent(toolRegistry: ToolRegistry, agentRegistry: AgentRegistry): void {
  toolRegistry.register(generateExecutiveReportTool);
  agentRegistry.register(agentDefinition);
}
