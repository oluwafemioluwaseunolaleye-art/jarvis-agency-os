import type { Agent, AgentRegistry } from "../types.js";
import type { ToolRegistry } from "../../tools/registry/toolRegistry.js";
import { createSearchBusinessesTool } from "../../tools/search/searchBusinesses.js";
import { researchWebsiteTool } from "../../tools/search/researchWebsite.js";
import { searchLeadsTool } from "../../tools/leads/searchLeads.js";
import { getLeadTool } from "../../tools/leads/getLead.js";
import { createLeadTool } from "../../tools/leads/createLead.js";
import { updateLeadTool } from "../../tools/leads/updateLead.js";

const AGENT_NAME = "lead-research";

const agentDefinition: Agent = {
  name: AGENT_NAME,
  status: "IMPLEMENTED",
  description:
    "Finds and researches businesses, analyzes their booking/chat/social setup, scores them 0-100, classifies them " +
    "HOT/WARM/COLD, and saves them as leads with duplicate detection.",
  toolNames: ["search_businesses", researchWebsiteTool.name, searchLeadsTool.name, getLeadTool.name, createLeadTool.name, updateLeadTool.name],
  systemPromptFragment:
    "To research businesses: call research_website on their site (real, works today), then call create_lead with " +
    "the signals it returned so scoring/dedup happen server-side. search_businesses (finding businesses by " +
    "city/industry) is not connected yet and will fail with a clear configuration error — report that honestly " +
    "if asked to find businesses rather than research a specific one.",
};

export function registerLeadResearchAgent(toolRegistry: ToolRegistry, agentRegistry: AgentRegistry, googlePlacesApiKey: string | null = null): void {
  for (const tool of [
    createSearchBusinessesTool(googlePlacesApiKey),
    researchWebsiteTool,
    searchLeadsTool,
    getLeadTool,
    createLeadTool,
    updateLeadTool,
  ]) {
    toolRegistry.register(tool);
  }
  agentRegistry.register(agentDefinition);
}
