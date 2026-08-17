import type { Tool, ToolResult } from "../registry/types.js";
import type { McpAdapter } from "../../integrations/mcp/types.js";
import { NotConfiguredError } from "../registry/errors.js";
import type { AutomationError } from "../../database/types.js";

export interface CheckAutomationInput {
  resolvedOnly?: boolean;
}

// PLACEHOLDER for live Make.com scenario status — requires a Make.com
// connection (see integrations/make/makeClient.ts). LOW risk (read-only).
// Note: this is distinct from ctx.repos.automationErrors, which already
// stores errors JARVIS has previously recorded — use that repository
// directly (e.g. via a future dedicated read tool) for historical errors
// once any have been recorded; this tool is specifically for pulling LIVE
// status from Make.com itself.
export function createCheckAutomationTool(make: McpAdapter): Tool<CheckAutomationInput, AutomationError[]> {
  return {
    name: "check_automation",
    description: "Check whether any client automations (Make.com scenarios) have failed recently. NOT YET CONNECTED — requires a Make.com integration.",
    riskLevel: "LOW",
    ownerAgent: "monitoring",
    inputSchema: {
      type: "object",
      properties: {
        resolvedOnly: { type: "boolean", description: "If true, only return already-resolved errors" },
      },
      additionalProperties: false,
    },

    async execute(input: CheckAutomationInput): Promise<ToolResult<AutomationError[]>> {
      try {
        const result = await make.call<CheckAutomationInput, AutomationError[]>("checkAutomation", input);
        return { success: true, data: result };
      } catch (err) {
        if (err instanceof NotConfiguredError) return { success: false, error: err.message };
        throw err;
      }
    },
  };
}
