import { afterEach, describe, expect, it } from "vitest";
import { buildTestJarvisSystem, TEST_API_KEY } from "../helpers/testApp.js";
import { startTestServer } from "./testServer.js";
import { textMessage, toolUseMessage } from "../helpers/fakeAnthropicClient.js";

let closeServer: (() => Promise<void>) | undefined;
afterEach(async () => {
  await closeServer?.();
  closeServer = undefined;
});

describe("POST /api/jarvis", () => {
  it("rejects requests without a valid bearer token", async () => {
    const system = buildTestJarvisSystem();
    const { baseUrl, close } = await startTestServer(system);
    closeServer = close;

    const res = await fetch(`${baseUrl}/api/jarvis`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ sessionId: "s1", text: "hi" }),
    });
    expect(res.status).toBe(401);
  });

  it("refuses every request with 500 when JARVIS_API_KEY is not configured server-side", async () => {
    const system = buildTestJarvisSystem({ apiKeyConfigured: false });
    const { baseUrl, close } = await startTestServer(system);
    closeServer = close;

    const res = await fetch(`${baseUrl}/api/jarvis`, {
      method: "POST",
      headers: { "content-type": "application/json", authorization: "Bearer anything" },
      body: JSON.stringify({ sessionId: "s1", text: "hi" }),
    });
    expect(res.status).toBe(500);
    const body = await res.json();
    expect(body.error).toMatch(/JARVIS_API_KEY/);
  });

  it("returns a plain OK response for a text-only reply", async () => {
    const system = buildTestJarvisSystem();
    system.test.anthropic.enqueue(textMessage("Hello there."));
    const { baseUrl, close } = await startTestServer(system);
    closeServer = close;

    const res = await fetch(`${baseUrl}/api/jarvis`, {
      method: "POST",
      headers: { "content-type": "application/json", authorization: `Bearer ${TEST_API_KEY}` },
      body: JSON.stringify({ sessionId: "s1", text: "hi" }),
    });
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body).toEqual({ status: "OK", message: "Hello there." });
  });

  it("returns NEEDS_CONFIRMATION for a HIGH-risk tool, then resolves on a confirmation follow-up", async () => {
    const system = buildTestJarvisSystem();
    system.test.anthropic.enqueue(toolUseMessage("tu_1", "send_email", { to: "a@b.com", subject: "hi", body: "hi" }));
    const { baseUrl, close } = await startTestServer(system);
    closeServer = close;

    const first = await fetch(`${baseUrl}/api/jarvis`, {
      method: "POST",
      headers: { "content-type": "application/json", authorization: `Bearer ${TEST_API_KEY}` },
      body: JSON.stringify({ sessionId: "s1", text: "email them" }),
    });
    expect(first.status).toBe(200);
    const firstBody = await first.json();
    expect(firstBody.status).toBe("NEEDS_CONFIRMATION");
    const token = firstBody.pendingConfirmation.token;

    system.test.anthropic.enqueue(textMessage("Couldn't send — Gmail isn't connected."));
    const second = await fetch(`${baseUrl}/api/jarvis`, {
      method: "POST",
      headers: { "content-type": "application/json", authorization: `Bearer ${TEST_API_KEY}` },
      body: JSON.stringify({ sessionId: "s1", confirmationToken: token, confirmed: true }),
    });
    expect(second.status).toBe(200);
    const secondBody = await second.json();
    expect(secondBody.status).toBe("OK");
    expect(secondBody.message).toMatch(/Gmail/);
  });

  it("rejects a body with neither text nor a confirmationToken", async () => {
    const system = buildTestJarvisSystem();
    const { baseUrl, close } = await startTestServer(system);
    closeServer = close;

    const res = await fetch(`${baseUrl}/api/jarvis`, {
      method: "POST",
      headers: { "content-type": "application/json", authorization: `Bearer ${TEST_API_KEY}` },
      body: JSON.stringify({ sessionId: "s1" }),
    });
    expect(res.status).toBe(400);
  });
});
