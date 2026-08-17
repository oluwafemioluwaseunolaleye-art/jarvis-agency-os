import type { Agent, AgentRegistry } from "../types.js";
import type { ToolRegistry } from "../../tools/registry/toolRegistry.js";
import type { McpAdapterRegistry } from "../../integrations/mcp/registry.js";
import { createStubTool } from "../stubTool.js";
import { createSendEmailTool } from "../../tools/email/sendEmail.js";
import { createSendInstagramMessageTool } from "../../tools/messaging/sendInstagramMessage.js";

const AGENT_NAME = "outreach";

const runOutreachSequenceTool = createStubTool({
  name: "run_outreach_sequence",
  description: "Plan and run a multi-touch outreach sequence (email + Instagram) across a batch of leads.",
  ownerAgent: AGENT_NAME,
});

const agentDefinition: Agent = {
  name: AGENT_NAME,
  status: "STUB",
  description: "Will plan and run outbound email/Instagram outreach sequences to leads. Architecture-only for now; the underlying send_email/send_instagram_message tools exist but always require confirmation and are not yet connected to Gmail/ManyChat.",
  toolNames: [runOutreachSequenceTool.name, "send_email", "send_instagram_message"],
  systemPromptFragment: "The full outreach workflow (run_outreach_sequence) is not implemented. send_email and send_instagram_message exist individually, are HIGH risk, always require confirmation, and are not yet connected to Gmail/ManyChat.",
};

export function registerOutreachAgent(toolRegistry: ToolRegistry, agentRegistry: AgentRegistry, mcp: McpAdapterRegistry): void {
  toolRegistry.register(runOutreachSequenceTool);
  toolRegistry.register(createSendEmailTool(mcp.get("gmail")));
  toolRegistry.register(createSendInstagramMessageTool(mcp.get("manychat")));
  agentRegistry.register(agentDefinition);
}
