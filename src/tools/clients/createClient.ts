import type { Tool, ToolResult } from "../registry/types.js";
import type { Client } from "../../database/types.js";

export interface CreateClientInput {
  business_name: string;
  primary_contact_name?: string;
  email?: string;
  phone?: string;
  website?: string;
  industry?: string;
  source_lead_id?: string;
  notes?: string;
}

// REAL — a plain data write. The higher-level onboarding *workflow*
// (contracts, welcome sequence, task creation, etc.) is NOT implemented —
// see agents/onboarding/agent.ts's onboard_client stub tool for that.
export const createClientTool: Tool<CreateClientInput, Client> = {
  name: "create_client",
  description: "Create a client record (business_name required). Does not run any onboarding workflow — just the data write.",
  riskLevel: "LOW",
  ownerAgent: "onboarding",
  inputSchema: {
    type: "object",
    properties: {
      business_name: { type: "string" },
      primary_contact_name: { type: "string" },
      email: { type: "string" },
      phone: { type: "string" },
      website: { type: "string" },
      industry: { type: "string" },
      source_lead_id: { type: "string", description: "id of the lead this client converted from, if any" },
      notes: { type: "string" },
    },
    required: ["business_name"],
    additionalProperties: false,
  },

  async execute(input: CreateClientInput, ctx): Promise<ToolResult<Client>> {
    if (!input.business_name.trim()) return { success: false, error: "business_name is required." };

    const client = await ctx.repos.clients.create({
      business_name: input.business_name.trim(),
      primary_contact_name: input.primary_contact_name ?? null,
      email: input.email ?? null,
      phone: input.phone ?? null,
      website: input.website ?? null,
      industry: input.industry ?? null,
      status: "ONBOARDING",
      source_lead_id: input.source_lead_id ?? null,
      notes: input.notes ?? null,
    });

    return { success: true, data: client };
  },
};
