import { describe, expect, it } from "vitest";
import { createLeadTool } from "../../src/tools/leads/createLead.js";
import { createInMemoryRepositories } from "../../src/database/fakes/inMemoryRepositories.js";
import { SilentLogger } from "../../src/logging/logger.js";
import { JarvisMemoryStore } from "../../src/core/memory/memoryStore.js";
import type { ToolContext } from "../../src/tools/registry/types.js";

function buildCtx(): ToolContext {
  const repos = createInMemoryRepositories();
  return { requestId: "req1", sessionId: "session1", memory: new JarvisMemoryStore(repos), logger: new SilentLogger(), repos };
}

describe("createLeadTool", () => {
  it("requires business_name", async () => {
    const ctx = buildCtx();
    const result = await createLeadTool.execute({ business_name: "  " }, ctx);
    expect(result.success).toBe(false);
    expect(result.error).toMatch(/business_name/);
  });

  it("computes lead_score/lead_temperature server-side — any score-like fields on the input are ignored", async () => {
    const ctx = buildCtx();
    const result = await createLeadTool.execute(
      {
        business_name: "Joe's Barbershop",
        website: "https://joesbarbershop.example",
        phone: "2045550134",
        instagram: "https://instagram.com/joes",
        industry: "barbershop",
        booking_system_type: "NONE",
        has_website_chat: false,
        // @ts-expect-error -- intentionally passing fields not in the schema to prove they're ignored
        lead_score: 1,
        // @ts-expect-error
        lead_temperature: "COLD",
      },
      ctx,
    );

    expect(result.success).toBe(true);
    expect(result.data!.lead_score).toBeGreaterThan(1);
    expect(result.data!.lead_temperature).not.toBe("COLD");
    expect(result.data!.status).toBe("RESEARCHED");
  });

  it("detects a duplicate by website and merges instead of creating a second row", async () => {
    const ctx = buildCtx();
    const first = await createLeadTool.execute(
      { business_name: "Joe's Barbershop", website: "https://joesbarbershop.example", city: "Winnipeg" },
      ctx,
    );
    expect(first.success).toBe(true);

    const second = await createLeadTool.execute(
      {
        business_name: "Joe's Barbershop",
        website: "https://www.joesbarbershop.example/", // same domain, different formatting
        city: "Winnipeg",
        phone: "2045550134", // new info discovered on re-research
      },
      ctx,
    );

    expect(second.success).toBe(true);
    expect(second.meta?.duplicate).toBe(true);
    expect(second.data!.id).toBe(first.data!.id);
    expect(second.data!.phone).toBe("2045550134");

    const all = await ctx.repos.leads.search({});
    expect(all).toHaveLength(1);
  });

  it("falls back to name+city dedupe when neither website nor phone is provided", async () => {
    const ctx = buildCtx();
    const first = await createLeadTool.execute({ business_name: "Joe's Barbershop", city: "Winnipeg" }, ctx);
    const second = await createLeadTool.execute({ business_name: "Joe's Barbershop LLC", city: "Winnipeg" }, ctx);

    expect(second.meta?.duplicate).toBe(true);
    expect(second.data!.id).toBe(first.data!.id);
  });

  it("stores a score breakdown inside research_notes for auditability", async () => {
    const ctx = buildCtx();
    const result = await createLeadTool.execute({ business_name: "Joe's Barbershop" }, ctx);
    expect(result.data!.research_notes).toMatch(/Score breakdown/);
  });
});
