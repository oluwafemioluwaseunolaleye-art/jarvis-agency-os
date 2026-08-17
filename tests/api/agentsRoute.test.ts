import { afterEach, describe, expect, it } from "vitest";
import { buildTestJarvisSystem, TEST_API_KEY } from "../helpers/testApp.js";
import { startTestServer } from "./testServer.js";

let closeServer: (() => Promise<void>) | undefined;
afterEach(async () => {
  await closeServer?.();
  closeServer = undefined;
});

const authHeaders = { "content-type": "application/json", authorization: `Bearer ${TEST_API_KEY}` };

describe("GET/POST /api/agents", () => {
  it("lists every registered agent", async () => {
    const system = buildTestJarvisSystem();
    const { baseUrl, close } = await startTestServer(system);
    closeServer = close;

    const res = await fetch(`${baseUrl}/api/agents`, { headers: authHeaders });
    const body = await res.json();
    expect(body.agents.map((a: { name: string }) => a.name)).toContain("lead-research");
    expect(body.agents).toHaveLength(8);
  });

  it("invokes a LOW-risk tool directly and logs it", async () => {
    const system = buildTestJarvisSystem();
    const { baseUrl, close } = await startTestServer(system);
    closeServer = close;

    const res = await fetch(`${baseUrl}/api/agents`, {
      method: "POST",
      headers: authHeaders,
      body: JSON.stringify({ agentName: "lead-research", toolName: "search_leads", input: {} }),
    });
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.success).toBe(true);

    const runs = await system.repos.agentRuns.list({});
    expect(runs).toHaveLength(1);
  });

  it("refuses to directly invoke a HIGH-risk tool — it must go through the confirmation flow", async () => {
    const system = buildTestJarvisSystem();
    const { baseUrl, close } = await startTestServer(system);
    closeServer = close;

    const res = await fetch(`${baseUrl}/api/agents`, {
      method: "POST",
      headers: authHeaders,
      body: JSON.stringify({ agentName: "outreach", toolName: "send_email", input: { to: "a@b.com", subject: "hi", body: "hi" } }),
    });
    expect(res.status).toBe(403);

    const runs = await system.repos.agentRuns.list({});
    expect(runs).toHaveLength(0);
  });

  it("404s for an agent/tool ownership mismatch", async () => {
    const system = buildTestJarvisSystem();
    const { baseUrl, close } = await startTestServer(system);
    closeServer = close;

    const res = await fetch(`${baseUrl}/api/agents`, {
      method: "POST",
      headers: authHeaders,
      body: JSON.stringify({ agentName: "lead-research", toolName: "send_email", input: {} }),
    });
    expect(res.status).toBe(404);
  });
});
