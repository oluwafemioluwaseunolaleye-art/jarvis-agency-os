import { describe, expect, it } from "vitest";
import { createSendEmailTool } from "../../src/tools/email/sendEmail.js";
import { createReadEmailTool } from "../../src/tools/email/readEmail.js";
import { createCreateCalendarEventTool } from "../../src/tools/calendar/createCalendarEvent.js";
import { createCheckCalendarTool } from "../../src/tools/calendar/checkCalendar.js";
import { createSendInstagramMessageTool } from "../../src/tools/messaging/sendInstagramMessage.js";
import { createMakePhoneCallTool } from "../../src/tools/voice/makePhoneCall.js";
import { createCheckAutomationTool } from "../../src/tools/automation/checkAutomation.js";
import { createSearchBusinessesTool } from "../../src/tools/search/searchBusinesses.js";
import { NotConfiguredMcpAdapter } from "../../src/integrations/mcp/notConfiguredAdapter.js";
import type { Tool } from "../../src/tools/registry/types.js";

const notConfigured = new NotConfiguredMcpAdapter("test-integration", "Set TEST_API_KEY in .env.");

const placeholderTools: Array<{ tool: Tool; input: unknown }> = [
  { tool: createSendEmailTool(notConfigured), input: { to: "a@b.com", subject: "hi", body: "hi" } },
  { tool: createReadEmailTool(notConfigured), input: {} },
  { tool: createCreateCalendarEventTool(notConfigured), input: { title: "Demo", startTime: "2026-01-01T10:00:00Z", endTime: "2026-01-01T10:30:00Z" } },
  { tool: createCheckCalendarTool(notConfigured), input: { fromDate: "2026-01-01", toDate: "2026-01-02" } },
  { tool: createSendInstagramMessageTool(notConfigured), input: { instagramHandle: "@joes", message: "hi" } },
  { tool: createMakePhoneCallTool(notConfigured), input: { phoneNumber: "2045550134", purpose: "confirm demo" } },
  { tool: createCheckAutomationTool(notConfigured), input: {} },
];

describe("placeholder tools never fabricate success", () => {
  it.each(placeholderTools.map((p) => [p.tool.name, p] as const))("%s fails with a clear configuration error", async (_name, { tool, input }) => {
    const result = await tool.execute(input, {} as never);
    expect(result.success).toBe(false);
    expect(result.error).toMatch(/TEST_API_KEY/);
  });

  it("search_businesses fails honestly when no API key is configured", async () => {
    const result = await createSearchBusinessesTool(null).execute({ city: "Winnipeg", industry: "barbershop" }, {} as never);
    expect(result.success).toBe(false);
    expect(result.error).toMatch(/GOOGLE_PLACES_API_KEY/);
  });
});

describe("HIGH-risk placeholder tools are correctly flagged", () => {
  it("send_email, send_instagram_message, make_phone_call, create_calendar_event are HIGH risk", () => {
    expect(createSendEmailTool(notConfigured).riskLevel).toBe("HIGH");
    expect(createSendInstagramMessageTool(notConfigured).riskLevel).toBe("HIGH");
    expect(createMakePhoneCallTool(notConfigured).riskLevel).toBe("HIGH");
    expect(createCreateCalendarEventTool(notConfigured).riskLevel).toBe("HIGH");
  });

  it("read_email, check_calendar, check_automation, search_businesses are not HIGH risk", () => {
    expect(createReadEmailTool(notConfigured).riskLevel).not.toBe("HIGH");
    expect(createCheckCalendarTool(notConfigured).riskLevel).not.toBe("HIGH");
    expect(createCheckAutomationTool(notConfigured).riskLevel).not.toBe("HIGH");
    expect(createSearchBusinessesTool(null).riskLevel).not.toBe("HIGH");
  });
});
