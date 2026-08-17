import type { Tool, ToolResult } from "../registry/types.js";
import type { McpAdapter } from "../../integrations/mcp/types.js";
import { NotConfiguredError } from "../registry/errors.js";

export interface CheckCalendarInput {
  fromDate: string;
  toDate: string;
}

export interface CalendarEventSummary {
  id: string;
  title: string;
  startTime: string;
  endTime: string;
}

// PLACEHOLDER — requires a Google Calendar connection. LOW risk (read-only).
export function createCheckCalendarTool(googleCalendar: McpAdapter): Tool<CheckCalendarInput, CalendarEventSummary[]> {
  return {
    name: "check_calendar",
    description: "List calendar events in a date range (e.g. to check availability before proposing a demo time). NOT YET CONNECTED — requires a Google Calendar integration.",
    riskLevel: "LOW",
    ownerAgent: "sales",
    inputSchema: {
      type: "object",
      properties: {
        fromDate: { type: "string", description: "ISO 8601 date" },
        toDate: { type: "string", description: "ISO 8601 date" },
      },
      required: ["fromDate", "toDate"],
      additionalProperties: false,
    },

    async execute(input: CheckCalendarInput): Promise<ToolResult<CalendarEventSummary[]>> {
      try {
        const result = await googleCalendar.call<CheckCalendarInput, CalendarEventSummary[]>("checkCalendar", input);
        return { success: true, data: result };
      } catch (err) {
        if (err instanceof NotConfiguredError) return { success: false, error: err.message };
        throw err;
      }
    },
  };
}
