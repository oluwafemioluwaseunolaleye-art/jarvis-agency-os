import type { Tool, ToolResult } from "../registry/types.js";
import type { Lead } from "../../database/types.js";

export interface SearchLeadsInput {
  city?: string;
  industry?: string;
  temperature?: Lead["lead_temperature"];
  status?: Lead["status"];
  limit?: number;
}

export const searchLeadsTool: Tool<SearchLeadsInput, Lead[]> = {
  name: "search_leads",
  description: "Search previously saved leads by city, industry, temperature (HOT/WARM/COLD), and/or status. Results are sorted by lead_score descending.",
  riskLevel: "LOW",
  ownerAgent: "lead-research",
  inputSchema: {
    type: "object",
    properties: {
      city: { type: "string" },
      industry: { type: "string" },
      temperature: { type: "string", enum: ["HOT", "WARM", "COLD"] },
      status: { type: "string", enum: ["NEW", "RESEARCHED", "QUALIFIED", "CONTACTED", "CONVERTED", "DISQUALIFIED"] },
      limit: { type: "number", description: "Defaults to 50" },
    },
    additionalProperties: false,
  },

  async execute(input: SearchLeadsInput, ctx): Promise<ToolResult<Lead[]>> {
    const leads = await ctx.repos.leads.search(input);
    return { success: true, data: leads };
  },
};
