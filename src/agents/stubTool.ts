import type { Tool, ToolResult } from "../tools/registry/types.js";
import { NotImplementedError } from "../tools/registry/errors.js";

// Shared factory for the one "symbolic" tool each architecture-only agent
// registers. Its execute() always returns an honest failure — this lets
// Claude route a matching request to the right agent and get a truthful
// "not implemented yet" answer instead of hallucinating a workaround, while
// still exercising the full orchestrator/logging/permission path today.
export function createStubTool(input: {
  name: string;
  description: string;
  ownerAgent: string;
  inputSchemaDescription?: string;
}): Tool {
  return {
    name: input.name,
    description: `${input.description} NOT YET IMPLEMENTED — this agent is architecture-only in the current foundation release.`,
    riskLevel: "LOW",
    ownerAgent: input.ownerAgent,
    inputSchema: {
      type: "object",
      properties: {
        details: { type: "string", description: input.inputSchemaDescription ?? "Free-text description of what you're asking this agent to do." },
      },
      additionalProperties: true,
    },
    async execute(): Promise<ToolResult<never>> {
      const err = new NotImplementedError(input.ownerAgent);
      return { success: false, error: err.message };
    },
  };
}
