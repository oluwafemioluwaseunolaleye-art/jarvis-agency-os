import type { Tool, ToolResult } from "../registry/types.js";
import type { McpAdapter } from "../../integrations/mcp/types.js";
import { NotConfiguredError } from "../registry/errors.js";

export interface CreateCalendarEventInput {
  title: string;
  startTime: string;
  endTime: string;
  attendeeEmail?: string;
  description?: string;
}

export interface CreateCalendarEventOutput {
  eventId: string;
}

// PLACEHOLDER — requires a Google Calendar connection. HIGH risk: booking a
// demo commits real time and likely sends an external invite, so this is
// confirmation-gated (see the "Book a demo with this prospect" example in
// the project brief).
export function createCreateCalendarEventTool(googleCalendar: McpAdapter): Tool<CreateCalendarEventInput, CreateCalendarEventOutput> {
  return {
    name: "create_calendar_event",
    description: "Book a calendar event (e.g. a demo) and optionally invite an attendee. NOT YET CONNECTED — requires a Google Calendar integration. Always requires user confirmation before booking.",
    riskLevel: "HIGH",
    ownerAgent: "sales",
    inputSchema: {
      type: "object",
      properties: {
        title: { type: "string" },
        startTime: { type: "string", description: "ISO 8601 datetime" },
        endTime: { type: "string", description: "ISO 8601 datetime" },
        attendeeEmail: { type: "string" },
        description: { type: "string" },
      },
      required: ["title", "startTime", "endTime"],
      additionalProperties: false,
    },

    async execute(input: CreateCalendarEventInput): Promise<ToolResult<CreateCalendarEventOutput>> {
      try {
        const result = await googleCalendar.call<CreateCalendarEventInput, CreateCalendarEventOutput>("createEvent", input);
        return { success: true, data: result };
      } catch (err) {
        if (err instanceof NotConfiguredError) return { success: false, error: err.message };
        throw err;
      }
    },
  };
}
