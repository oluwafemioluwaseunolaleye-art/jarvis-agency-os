import type { Agent, AgentRegistry } from "../types.js";
import type { ToolRegistry } from "../../tools/registry/toolRegistry.js";
import { createStubTool } from "../stubTool.js";

const AGENT_NAME = "lead-qualification";

const qualifyLeadTool = createStubTool({
  name: "qualify_lead",
  description: "Deeper-qualify a researched lead (budget/authority/need/timing signals) beyond the initial HOT/WARM/COLD score.",
  ownerAgent: AGENT_NAME,
});

const agentDefinition: Agent = {
  name: AGENT_NAME,
  status: "STUB",
  description: "Will deep-qualify leads beyond the initial score (budget, authority, need, timing). Architecture-only for now.",
  toolNames: [qualifyLeadTool.name],
  systemPromptFragment: "Not implemented — if asked to qualify a lead beyond its lead_score/lead_temperature, call qualify_lead and report its honest not-implemented result.",
};

export function registerLeadQualificationAgent(toolRegistry: ToolRegistry, agentRegistry: AgentRegistry): void {
  toolRegistry.register(qualifyLeadTool);
  agentRegistry.register(agentDefinition);
}
