import type { Agent, AgentRegistry } from "../types.js";
import type { ToolRegistry } from "../../tools/registry/toolRegistry.js";
import type { McpAdapterRegistry } from "../../integrations/mcp/registry.js";
import { createStubTool } from "../stubTool.js";
import { createReadEmailTool } from "../../tools/email/readEmail.js";
import { createCreateCalendarEventTool } from "../../tools/calendar/createCalendarEvent.js";
import { createCheckCalendarTool } from "../../tools/calendar/checkCalendar.js";
import { createMakePhoneCallTool } from "../../tools/voice/makePhoneCall.js";

const AGENT_NAME = "sales";

const createSalesProposalTool = createStubTool({
  name: "create_sales_proposal",
  description: "Draft a sales proposal/pricing for a qualified lead based on the researched automation opportunity.",
  ownerAgent: AGENT_NAME,
});

const agentDefinition: Agent = {
  name: AGENT_NAME,
  status: "STUB",
  description: "Will draft proposals and move qualified leads through the deal cycle (checking email replies, booking demos, calling prospects). Architecture-only for now.",
  toolNames: [createSalesProposalTool.name, "read_email", "create_calendar_event", "check_calendar", "make_phone_call"],
  systemPromptFragment: "The full sales workflow (create_sales_proposal) is not implemented. read_email/check_calendar are LOW risk; create_calendar_event and make_phone_call are HIGH risk and always require confirmation. None are connected to real providers yet.",
};

export function registerSalesAgent(toolRegistry: ToolRegistry, agentRegistry: AgentRegistry, mcp: McpAdapterRegistry): void {
  toolRegistry.register(createSalesProposalTool);
  toolRegistry.register(createReadEmailTool(mcp.get("gmail")));
  toolRegistry.register(createCreateCalendarEventTool(mcp.get("googleCalendar")));
  toolRegistry.register(createCheckCalendarTool(mcp.get("googleCalendar")));
  toolRegistry.register(createMakePhoneCallTool(mcp.get("vapi")));
  agentRegistry.register(agentDefinition);
}
