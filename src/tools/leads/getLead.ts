import type { Tool, ToolResult } from "../registry/types.js";
import type { Lead } from "../../database/types.js";

export interface GetLeadInput {
  id: string;
}

export const getLeadTool: Tool<GetLeadInput, Lead> = {
  name: "get_lead",
  description: "Fetch a single lead by id.",
  riskLevel: "LOW",
  ownerAgent: "lead-research",
  inputSchema: {
    type: "object",
    properties: { id: { type: "string" } },
    required: ["id"],
    additionalProperties: false,
  },

  async execute(input: GetLeadInput, ctx): Promise<ToolResult<Lead>> {
    const lead = await ctx.repos.leads.findById(input.id);
    if (!lead) return { success: false, error: `No lead found with id "${input.id}".` };
    return { success: true, data: lead };
  },
};
