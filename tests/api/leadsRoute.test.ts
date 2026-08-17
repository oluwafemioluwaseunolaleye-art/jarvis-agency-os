import { afterEach, describe, expect, it } from "vitest";
import { buildTestJarvisSystem, TEST_API_KEY } from "../helpers/testApp.js";
import { startTestServer } from "./testServer.js";

let closeServer: (() => Promise<void>) | undefined;
afterEach(async () => {
  await closeServer?.();
  closeServer = undefined;
});

const authHeaders = { "content-type": "application/json", authorization: `Bearer ${TEST_API_KEY}` };

describe("GET/POST /api/leads", () => {
  it("creates a lead via POST and computes its score server-side", async () => {
    const system = buildTestJarvisSystem();
    const { baseUrl, close } = await startTestServer(system);
    closeServer = close;

    const res = await fetch(`${baseUrl}/api/leads`, {
      method: "POST",
      headers: authHeaders,
      body: JSON.stringify({ business_name: "Joe's Barbershop", city: "Winnipeg", industry: "barbershop" }),
    });
    expect(res.status).toBe(201);
    const body = await res.json();
    expect(body.lead.business_name).toBe("Joe's Barbershop");
    expect(typeof body.lead.lead_score).toBe("number");
    expect(["HOT", "WARM", "COLD"]).toContain(body.lead.lead_temperature);
  });

  it("merges a duplicate lead on POST instead of creating a second row", async () => {
    const system = buildTestJarvisSystem();
    const { baseUrl, close } = await startTestServer(system);
    closeServer = close;

    const first = await fetch(`${baseUrl}/api/leads`, {
      method: "POST",
      headers: authHeaders,
      body: JSON.stringify({ business_name: "Joe's", website: "https://joes.example" }),
    });
    const firstBody = await first.json();

    const second = await fetch(`${baseUrl}/api/leads`, {
      method: "POST",
      headers: authHeaders,
      body: JSON.stringify({ business_name: "Joe's", website: "https://www.joes.example/" }),
    });
    expect(second.status).toBe(200);
    const secondBody = await second.json();
    expect(secondBody.duplicate).toBe(true);
    expect(secondBody.lead.id).toBe(firstBody.lead.id);
  });

  it("lists leads via GET and supports filtering", async () => {
    const system = buildTestJarvisSystem();
    const { baseUrl, close } = await startTestServer(system);
    closeServer = close;

    await fetch(`${baseUrl}/api/leads`, { method: "POST", headers: authHeaders, body: JSON.stringify({ business_name: "A", city: "Winnipeg" }) });
    await fetch(`${baseUrl}/api/leads`, { method: "POST", headers: authHeaders, body: JSON.stringify({ business_name: "B", city: "Regina" }) });

    const all = await (await fetch(`${baseUrl}/api/leads`, { headers: authHeaders })).json();
    expect(all.leads).toHaveLength(2);

    const filtered = await (await fetch(`${baseUrl}/api/leads?city=Winnipeg`, { headers: authHeaders })).json();
    expect(filtered.leads).toHaveLength(1);
    expect(filtered.leads[0].business_name).toBe("A");
  });

  it("returns a single lead by id, and 404 for an unknown id", async () => {
    const system = buildTestJarvisSystem();
    const { baseUrl, close } = await startTestServer(system);
    closeServer = close;

    const created = await (await fetch(`${baseUrl}/api/leads`, { method: "POST", headers: authHeaders, body: JSON.stringify({ business_name: "A" }) })).json();

    const found = await fetch(`${baseUrl}/api/leads/${created.lead.id}`, { headers: authHeaders });
    expect(found.status).toBe(200);

    const missing = await fetch(`${baseUrl}/api/leads/00000000-0000-0000-0000-000000000000`, { headers: authHeaders });
    expect(missing.status).toBe(404);
  });

  it("rejects an invalid POST body", async () => {
    const system = buildTestJarvisSystem();
    const { baseUrl, close } = await startTestServer(system);
    closeServer = close;

    const res = await fetch(`${baseUrl}/api/leads`, { method: "POST", headers: authHeaders, body: JSON.stringify({}) });
    expect(res.status).toBe(400);
  });

  it("requires authentication", async () => {
    const system = buildTestJarvisSystem();
    const { baseUrl, close } = await startTestServer(system);
    closeServer = close;

    const res = await fetch(`${baseUrl}/api/leads`);
    expect(res.status).toBe(401);
  });
});
