import type { Tool, ToolResult } from "../registry/types.js";
import type { Lead } from "../../database/types.js";

export interface UpdateLeadInput {
  id: string;
  status?: Lead["status"];
  website?: string;
  instagram?: string;
  facebook?: string;
  phone?: string;
  email?: string;
  city?: string;
  industry?: string;
  booking_system?: string;
  has_online_booking?: boolean;
  has_website_chat?: boolean;
  has_instagram_dm_automation?: boolean;
  problems_found?: string[];
  ai_opportunity?: string;
  research_notes?: string;
}

// Simple field patch — does NOT recompute lead_score/lead_temperature. To
// refresh scoring after new research, call create_lead again (it merges
// into the existing lead via duplicate detection and rescoring).
export const updateLeadTool: Tool<UpdateLeadInput, Lead> = {
  name: "update_lead",
  description: "Update fields on an existing lead by id (e.g. change status to CONTACTED). Does not recompute lead_score — call create_lead again to rescore after new research.",
  riskLevel: "LOW",
  ownerAgent: "lead-research",
  inputSchema: {
    type: "object",
    properties: {
      id: { type: "string" },
      status: { type: "string", enum: ["NEW", "RESEARCHED", "QUALIFIED", "CONTACTED", "CONVERTED", "DISQUALIFIED"] },
      website: { type: "string" },
      instagram: { type: "string" },
      facebook: { type: "string" },
      phone: { type: "string" },
      email: { type: "string" },
      city: { type: "string" },
      industry: { type: "string" },
      booking_system: { type: "string" },
      has_online_booking: { type: "boolean" },
      has_website_chat: { type: "boolean" },
      has_instagram_dm_automation: { type: "boolean" },
      problems_found: { type: "array", items: { type: "string" } },
      ai_opportunity: { type: "string" },
      research_notes: { type: "string" },
    },
    required: ["id"],
    additionalProperties: false,
  },

  async execute(input: UpdateLeadInput, ctx): Promise<ToolResult<Lead>> {
    const { id, ...patch } = input;
    const existing = await ctx.repos.leads.findById(id);
    if (!existing) return { success: false, error: `No lead found with id "${id}".` };

    const updated = await ctx.repos.leads.update(id, patch);
    return { success: true, data: updated };
  },
};
