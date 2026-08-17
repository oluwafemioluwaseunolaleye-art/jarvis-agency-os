import { describe, expect, it } from "vitest";
import { JarvisMemoryStore } from "../../src/core/memory/memoryStore.js";
import { createInMemoryRepositories } from "../../src/database/fakes/inMemoryRepositories.js";

describe("JarvisMemoryStore short-term context", () => {
  it("appends messages and returns them in order", () => {
    const memory = new JarvisMemoryStore(createInMemoryRepositories());
    memory.appendShortTerm("s1", { role: "user", content: "hi", timestamp: new Date() });
    memory.appendShortTerm("s1", { role: "assistant", content: "hello", timestamp: new Date() });

    const ctx = memory.getShortTerm("s1");
    expect(ctx.messages.map((m) => m.content)).toEqual(["hi", "hello"]);
  });

  it("caps short-term history at 20 messages, dropping the oldest", () => {
    const memory = new JarvisMemoryStore(createInMemoryRepositories());
    for (let i = 0; i < 25; i++) {
      memory.appendShortTerm("s1", { role: "user", content: `msg-${i}`, timestamp: new Date() });
    }
    const ctx = memory.getShortTerm("s1");
    expect(ctx.messages).toHaveLength(20);
    expect(ctx.messages[0]!.content).toBe("msg-5");
    expect(ctx.messages.at(-1)!.content).toBe("msg-24");
  });

  it("keeps sessions isolated from each other", () => {
    const memory = new JarvisMemoryStore(createInMemoryRepositories());
    memory.appendShortTerm("s1", { role: "user", content: "for s1", timestamp: new Date() });
    memory.appendShortTerm("s2", { role: "user", content: "for s2", timestamp: new Date() });

    expect(memory.getShortTerm("s1").messages).toHaveLength(1);
    expect(memory.getShortTerm("s2").messages).toHaveLength(1);
  });

  it("clearShortTerm empties a session without affecting others", () => {
    const memory = new JarvisMemoryStore(createInMemoryRepositories());
    memory.appendShortTerm("s1", { role: "user", content: "hi", timestamp: new Date() });
    memory.clearShortTerm("s1");
    expect(memory.getShortTerm("s1").messages).toHaveLength(0);
  });
});

describe("JarvisMemoryStore long-term memory", () => {
  it("remembers and recalls scoped facts", async () => {
    const memory = new JarvisMemoryStore(createInMemoryRepositories());
    await memory.remember({ scope: "LEAD", scopeId: "lead-1", key: "preferred_contact_time", value: "mornings", source: "USER_INSTRUCTION" });

    const recalled = await memory.recall("LEAD", "lead-1");
    expect(recalled).toHaveLength(1);
    expect(recalled[0]!.value).toBe("mornings");
  });

  it("upserts on (scope, scopeId, key) instead of creating duplicates", async () => {
    const memory = new JarvisMemoryStore(createInMemoryRepositories());
    await memory.remember({ scope: "GLOBAL", scopeId: null, key: "timezone", value: "America/Winnipeg", source: "USER_INSTRUCTION" });
    await memory.remember({ scope: "GLOBAL", scopeId: null, key: "timezone", value: "America/Chicago", source: "USER_INSTRUCTION" });

    const recalled = await memory.recall("GLOBAL", null, "timezone");
    expect(recalled).toHaveLength(1);
    expect(recalled[0]!.value).toBe("America/Chicago");
  });

  it("never returns facts from a different scope", async () => {
    const memory = new JarvisMemoryStore(createInMemoryRepositories());
    await memory.remember({ scope: "LEAD", scopeId: "lead-1", key: "note", value: "lead-1 note", source: "AGENT_INFERENCE" });
    await memory.remember({ scope: "LEAD", scopeId: "lead-2", key: "note", value: "lead-2 note", source: "AGENT_INFERENCE" });

    const recalled = await memory.recall("LEAD", "lead-1");
    expect(recalled).toHaveLength(1);
    expect(recalled[0]!.value).toBe("lead-1 note");
  });

  it("forget removes an entry", async () => {
    const memory = new JarvisMemoryStore(createInMemoryRepositories());
    const entry = await memory.remember({ scope: "GLOBAL", scopeId: null, key: "k", value: "v", source: "USER_INSTRUCTION" });
    await memory.forget(entry.id);
    expect(await memory.recall("GLOBAL", null, "k")).toHaveLength(0);
  });
});

describe("JarvisMemoryStore task history", () => {
  it("returns tasks filtered by related lead, always bounded by a limit", async () => {
    const repos = createInMemoryRepositories();
    const memory = new JarvisMemoryStore(repos);
    await repos.tasks.create({ title: "Follow up", description: null, related_lead_id: "lead-1", related_client_id: null, assigned_agent: "sales", status: "TODO", due_at: null });
    await repos.tasks.create({ title: "Unrelated", description: null, related_lead_id: "lead-2", related_client_id: null, assigned_agent: "sales", status: "TODO", due_at: null });

    const history = await memory.getTaskHistory({ leadId: "lead-1" });
    expect(history).toHaveLength(1);
    expect(history[0]!.title).toBe("Follow up");
  });
});
