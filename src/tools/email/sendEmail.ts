import type { Tool, ToolResult } from "../registry/types.js";
import type { McpAdapter } from "../../integrations/mcp/types.js";
import { NotConfiguredError } from "../registry/errors.js";

export interface SendEmailInput {
  to: string;
  subject: string;
  body: string;
}

export interface SendEmailOutput {
  messageId: string;
}

// PLACEHOLDER — requires a Gmail connection (see integrations/mcp/registry.ts).
// HIGH risk: sending a cold email is externally visible and irreversible,
// so this tool is gated behind explicit user confirmation regardless of
// whether Gmail is configured (see core/permissions/permissionPolicy.ts).
export function createSendEmailTool(gmail: McpAdapter): Tool<SendEmailInput, SendEmailOutput> {
  return {
    name: "send_email",
    description: "Send an email to a prospect or contact. NOT YET CONNECTED — requires a Gmail integration. Always requires user confirmation before sending.",
    riskLevel: "HIGH",
    ownerAgent: "outreach",
    inputSchema: {
      type: "object",
      properties: {
        to: { type: "string" },
        subject: { type: "string" },
        body: { type: "string" },
      },
      required: ["to", "subject", "body"],
      additionalProperties: false,
    },

    async execute(input: SendEmailInput): Promise<ToolResult<SendEmailOutput>> {
      try {
        const result = await gmail.call<SendEmailInput, SendEmailOutput>("sendEmail", input);
        return { success: true, data: result };
      } catch (err) {
        if (err instanceof NotConfiguredError) return { success: false, error: err.message };
        throw err;
      }
    },
  };
}
