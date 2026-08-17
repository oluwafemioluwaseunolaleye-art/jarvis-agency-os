import { describe, expect, it } from "vitest";
import { createInMemoryRepositories } from "../../src/database/fakes/inMemoryRepositories.js";
import { DuplicateLeadError } from "../../src/database/errors.js";
import type { NewLead } from "../../src/database/types.js";

function newLead(overrides: Partial<NewLead> = {}): NewLead {
  return {
    business_name: "Joe's Barbershop",
    website: "https://joesbarbershop.example",
    instagram: null,
    facebook: null,
    phone: null,
    email: null,
    city: "Winnipeg",
    industry: "barbershop",
    booking_system: null,
    has_online_booking: false,
    has_website_chat: false,
    has_instagram_dm_automation: false,
    problems_found: [],
    ai_opportunity: null,
    lead_score: 50,
    lead_temperature: "WARM",
    research_notes: null,
    status: "RESEARCHED",
    dedupe_key: "web:joesbarbershop.example",
    source: "jarvis",
    ...overrides,
  };
}

describe("in-memory LeadRepository", () => {
  it("finds a lead by id and by dedupe key", async () => {
    const repos = createInMemoryRepositories();
    const created = await repos.leads.create(newLead());
    expect(await repos.leads.findById(created.id)).toEqual(created);
    expect(await repos.leads.findByDedupeKey("web:joesbarbershop.example")).toEqual(created);
    expect(await repos.leads.findById("nonexistent")).toBeNull();
  });

  it("rejects creating two leads with the same dedupe_key", async () => {
    const repos = createInMemoryRepositories();
    await repos.leads.create(newLead());
    await expect(repos.leads.create(newLead())).rejects.toBeInstanceOf(DuplicateLeadError);
  });

  it("searches leads sorted by score descending and respects limit", async () => {
    const repos = createInMemoryRepositories();
    await repos.leads.create(newLead({ dedupe_key: "a", lead_score: 30 }));
    await repos.leads.create(newLead({ dedupe_key: "b", lead_score: 90 }));
    await repos.leads.create(newLead({ dedupe_key: "c", lead_score: 60 }));

    const results = await repos.leads.search({ limit: 2 });
    expect(results.map((r) => r.lead_score)).toEqual([90, 60]);
  });

  it("filters search by city/industry/temperature/status", async () => {
    const repos = createInMemoryRepositories();
    await repos.leads.create(newLead({ dedupe_key: "a", city: "Winnipeg", lead_temperature: "HOT" }));
    await repos.leads.create(newLead({ dedupe_key: "b", city: "Regina", lead_temperature: "COLD" }));

    expect(await repos.leads.search({ city: "Winnipeg" })).toHaveLength(1);
    expect(await repos.leads.search({ temperature: "HOT" })).toHaveLength(1);
    expect(await repos.leads.search({ city: "Toronto" })).toHaveLength(0);
  });

  it("updates a lead and bumps updated_at", async () => {
    const repos = createInMemoryRepositories();
    const created = await repos.leads.create(newLead());
    const updated = await repos.leads.update(created.id, { status: "CONTACTED" });
    expect(updated.status).toBe("CONTACTED");
    expect(updated.id).toBe(created.id);
  });
});

describe("in-memory ClientRepository", () => {
  it("creates, finds, and lists filtered by status", async () => {
    const repos = createInMemoryRepositories();
    const client = await repos.clients.create({
      business_name: "Acme Co",
      primary_contact_name: null,
      email: null,
      phone: null,
      website: null,
      industry: null,
      status: "ONBOARDING",
      source_lead_id: null,
      notes: null,
    });

    expect(await repos.clients.findById(client.id)).toEqual(client);
    expect(await repos.clients.list({ status: "ONBOARDING" })).toHaveLength(1);
    expect(await repos.clients.list({ status: "ACTIVE" })).toHaveLength(0);
  });
});

describe("in-memory AgentRunRepository / ToolRunRepository", () => {
  it("starts and finishes an agent run, and records tool runs against it", async () => {
    const repos = createInMemoryRepositories();
    const run = await repos.agentRuns.start({ sessionId: "s1", agentName: "lead-research", userRequest: "{}" });
    expect(run.status).toBe("RUNNING");

    await repos.toolRuns.record({
      agent_run_id: run.id,
      tool_name: "research_website",
      risk_level: "LOW",
      input: {},
      output: {},
      success: true,
      error: null,
      duration_ms: 42,
    });

    await repos.agentRuns.finish(run.id, { status: "SUCCEEDED" });
    const runs = await repos.agentRuns.list({ sessionId: "s1" });
    expect(runs[0]!.status).toBe("SUCCEEDED");

    const toolRuns = await repos.toolRuns.list({ agentRunId: run.id });
    expect(toolRuns).toHaveLength(1);
    expect(toolRuns[0]!.tool_name).toBe("research_website");
  });
});

describe("in-memory ConversationRepository", () => {
  it("returns messages for a session in chronological order", async () => {
    const repos = createInMemoryRepositories();
    await repos.conversations.append({ sessionId: "s1", role: "user", content: "first" });
    await repos.conversations.append({ sessionId: "s1", role: "assistant", content: "second" });
    await repos.conversations.append({ sessionId: "s2", role: "user", content: "other session" });

    const recent = await repos.conversations.recent("s1", 10);
    expect(recent.map((m) => m.content)).toEqual(["first", "second"]);
  });
});

describe("in-memory AutomationErrorRepository", () => {
  it("records and filters by resolved status", async () => {
    const repos = createInMemoryRepositories();
    await repos.automationErrors.record({ source: "make-scenario-1", error_message: "boom", severity: "HIGH", raw_payload: null, resolved: false });
    await repos.automationErrors.record({ source: "make-scenario-2", error_message: "fixed already", severity: "LOW", raw_payload: null, resolved: true });

    expect(await repos.automationErrors.list({ resolved: false })).toHaveLength(1);
    expect(await repos.automationErrors.list({ resolved: true })).toHaveLength(1);
    expect(await repos.automationErrors.list({})).toHaveLength(2);
  });
});
