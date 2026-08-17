import type { Tool, ToolResult } from "../registry/types.js";
import type { McpAdapter } from "../../integrations/mcp/types.js";
import { NotConfiguredError } from "../registry/errors.js";

export interface MakePhoneCallInput {
  phoneNumber: string;
  purpose: string;
}

export interface MakePhoneCallOutput {
  callId: string;
}

// PLACEHOLDER — requires a Vapi connection. HIGH risk: externally visible
// and irreversible, always confirmation-gated.
export function createMakePhoneCallTool(vapi: McpAdapter): Tool<MakePhoneCallInput, MakePhoneCallOutput> {
  return {
    name: "make_phone_call",
    description: "Place an outbound AI phone call to a prospect. NOT YET CONNECTED — requires a Vapi integration. Always requires user confirmation before calling.",
    riskLevel: "HIGH",
    ownerAgent: "sales",
    inputSchema: {
      type: "object",
      properties: {
        phoneNumber: { type: "string" },
        purpose: { type: "string", description: "What the call is for, e.g. 'confirm demo time'" },
      },
      required: ["phoneNumber", "purpose"],
      additionalProperties: false,
    },

    async execute(input: MakePhoneCallInput): Promise<ToolResult<MakePhoneCallOutput>> {
      try {
        const result = await vapi.call<MakePhoneCallInput, MakePhoneCallOutput>("makeCall", input);
        return { success: true, data: result };
      } catch (err) {
        if (err instanceof NotConfiguredError) return { success: false, error: err.message };
        throw err;
      }
    },
  };
}
