import type { Tool, ToolResult } from "../registry/types.js";
import type { Client } from "../../database/types.js";

export interface GetClientInput {
  id: string;
}

export const getClientTool: Tool<GetClientInput, Client> = {
  name: "get_client",
  description: "Fetch a single client by id.",
  riskLevel: "LOW",
  ownerAgent: "onboarding",
  inputSchema: {
    type: "object",
    properties: { id: { type: "string" } },
    required: ["id"],
    additionalProperties: false,
  },

  async execute(input: GetClientInput, ctx): Promise<ToolResult<Client>> {
    const client = await ctx.repos.clients.findById(input.id);
    if (!client) return { success: false, error: `No client found with id "${input.id}".` };
    return { success: true, data: client };
  },
};
