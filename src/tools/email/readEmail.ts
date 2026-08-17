import type { Tool, ToolResult } from "../registry/types.js";
import type { McpAdapter } from "../../integrations/mcp/types.js";
import { NotConfiguredError } from "../registry/errors.js";

export interface ReadEmailInput {
  query?: string;
  limit?: number;
}

export interface EmailSummary {
  id: string;
  from: string;
  subject: string;
  snippet: string;
  receivedAt: string;
}

// PLACEHOLDER — requires a Gmail connection. Reading email is LOW risk (no
// external side effect), so it is not confirmation-gated once connected.
export function createReadEmailTool(gmail: McpAdapter): Tool<ReadEmailInput, EmailSummary[]> {
  return {
    name: "read_email",
    description: "Search/read recent emails (e.g. to find interested prospect replies). NOT YET CONNECTED — requires a Gmail integration.",
    riskLevel: "LOW",
    ownerAgent: "sales",
    inputSchema: {
      type: "object",
      properties: {
        query: { type: "string", description: "Optional search query, e.g. 'is:unread'" },
        limit: { type: "number" },
      },
      additionalProperties: false,
    },

    async execute(input: ReadEmailInput): Promise<ToolResult<EmailSummary[]>> {
      try {
        const result = await gmail.call<ReadEmailInput, EmailSummary[]>("readEmail", input);
        return { success: true, data: result };
      } catch (err) {
        if (err instanceof NotConfiguredError) return { success: false, error: err.message };
        throw err;
      }
    },
  };
}
