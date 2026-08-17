import type { Tool, ToolResult } from "../registry/types.js";
import type { McpAdapter } from "../../integrations/mcp/types.js";
import { NotConfiguredError } from "../registry/errors.js";

export interface SendInstagramMessageInput {
  instagramHandle: string;
  message: string;
}

export interface SendInstagramMessageOutput {
  messageId: string;
}

// PLACEHOLDER — requires a ManyChat connection. HIGH risk: externally
// visible and irreversible, always confirmation-gated.
export function createSendInstagramMessageTool(manychat: McpAdapter): Tool<SendInstagramMessageInput, SendInstagramMessageOutput> {
  return {
    name: "send_instagram_message",
    description: "Send an Instagram DM to a prospect. NOT YET CONNECTED — requires a ManyChat integration. Always requires user confirmation before sending.",
    riskLevel: "HIGH",
    ownerAgent: "outreach",
    inputSchema: {
      type: "object",
      properties: {
        instagramHandle: { type: "string" },
        message: { type: "string" },
      },
      required: ["instagramHandle", "message"],
      additionalProperties: false,
    },

    async execute(input: SendInstagramMessageInput): Promise<ToolResult<SendInstagramMessageOutput>> {
      try {
        const result = await manychat.call<SendInstagramMessageInput, SendInstagramMessageOutput>("sendMessage", input);
        return { success: true, data: result };
      } catch (err) {
        if (err instanceof NotConfiguredError) return { success: false, error: err.message };
        throw err;
      }
    },
  };
}
