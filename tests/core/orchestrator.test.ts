import { describe, expect, it } from "vitest";
import { buildTestSystem } from "../helpers/testSystem.js";
import { textMessage, toolUseMessage } from "../helpers/fakeAnthropicClient.js";

describe("JarvisOrchestrator — plain text responses", () => {
  it("returns Claude's text directly when no tool is used, and persists it", async () => {
    const { orchestrator, anthropic, repos } = buildTestSystem();
    anthropic.enqueue(textMessage("Here's a concise answer."));

    const response = await orchestrator.handleRequest({ sessionId: "s1", text: "what can you do?" });

    expect(response.status).toBe("OK");
    expect(response.message).toBe("Here's a concise answer.");
    const convo = await repos.conversations.recent("s1", 10);
    expect(convo.map((m) => m.content)).toEqual(["what can you do?", "Here's a concise answer."]);
  });
});

describe("JarvisOrchestrator — tool selection and execution", () => {
  it("executes a LOW-risk tool and logs it to agent_runs/tool_runs", async () => {
    const { orchestrator, anthropic, repos } = buildTestSystem();
    anthropic.enqueue(toolUseMessage("tu_1", "get_lead", { id: "missing-id" }));
    anthropic.enqueue(textMessage("That lead doesn't exist."));

    const response = await orchestrator.handleRequest({ sessionId: "s1", text: "look up lead missing-id" });

    expect(response.status).toBe("OK");
    expect(response.message).toBe("That lead doesn't exist.");
    expect(anthropic.calls).toHaveLength(2);

    const runs = await repos.agentRuns.list({ sessionId: "s1" });
    expect(runs).toHaveLength(1);
    expect(runs[0]!.agent_name).toBe("lead-research");
    expect(runs[0]!.status).toBe("FAILED"); // get_lead on a missing id reports failure honestly

    const toolRuns = await repos.toolRuns.list({ agentRunId: runs[0]!.id });
    expect(toolRuns).toHaveLength(1);
    expect(toolRuns[0]!.tool_name).toBe("get_lead");
    expect(toolRuns[0]!.success).toBe(false);
  });

  it("chains multiple tool calls in one request before producing a final answer", async () => {
    const { orchestrator, anthropic, repos } = buildTestSystem();
    anthropic.enqueue(toolUseMessage("tu_1", "get_lead", { id: "missing-id" }));
    anthropic.enqueue(toolUseMessage("tu_2", "search_leads", {}));
    anthropic.enqueue(textMessage("No leads found at all."));

    const response = await orchestrator.handleRequest({ sessionId: "s1", text: "find any leads" });

    expect(response.status).toBe("OK");
    expect(anthropic.calls).toHaveLength(3);
    const runs = await repos.agentRuns.list({ sessionId: "s1" });
    expect(runs).toHaveLength(2);
  });

  it("recovers gracefully when Claude names an unregistered tool", async () => {
    const { orchestrator, anthropic } = buildTestSystem();
    anthropic.enqueue(toolUseMessage("tu_1", "does_not_exist", {}));
    anthropic.enqueue(textMessage("Sorry, I made a mistake — let me try something else."));

    const response = await orchestrator.handleRequest({ sessionId: "s1", text: "do something" });

    expect(response.status).toBe("OK");
    expect(anthropic.calls).toHaveLength(2);
    // The second call must have been told the tool call failed.
    const secondCallMessages = anthropic.calls[1]!.messages;
    const toolResultMessage = secondCallMessages.at(-1);
    expect(JSON.stringify(toolResultMessage)).toMatch(/not a registered tool/);
  });
});

describe("JarvisOrchestrator — confirmation gating", () => {
  it("pauses before executing a HIGH-risk tool and does not execute it yet", async () => {
    const { orchestrator, anthropic, repos } = buildTestSystem();
    anthropic.enqueue(toolUseMessage("tu_1", "send_email", { to: "prospect@example.com", subject: "Hi", body: "..." }));

    const response = await orchestrator.handleRequest({ sessionId: "s1", text: "email this prospect" });

    expect(response.status).toBe("NEEDS_CONFIRMATION");
    expect(response.pendingConfirmation).toBeDefined();
    expect(response.pendingConfirmation!.riskLevel).toBe("HIGH");
    expect(anthropic.calls).toHaveLength(1); // no continuation call yet

    const runs = await repos.agentRuns.list({ sessionId: "s1" });
    expect(runs).toHaveLength(0); // tool has not run
  });

  it("executes the tool and resumes the loop once the user confirms", async () => {
    const { orchestrator, anthropic, repos } = buildTestSystem();
    anthropic.enqueue(toolUseMessage("tu_1", "send_email", { to: "prospect@example.com", subject: "Hi", body: "..." }));

    const first = await orchestrator.handleRequest({ sessionId: "s1", text: "email this prospect" });
    expect(first.status).toBe("NEEDS_CONFIRMATION");
    const token = first.pendingConfirmation!.token;

    anthropic.enqueue(textMessage("I tried to send it, but Gmail isn't connected yet, so it wasn't sent."));
    const second = await orchestrator.handleRequest({ sessionId: "s1", text: "", confirmationToken: token, confirmed: true });

    expect(second.status).toBe("OK");
    expect(second.message).toMatch(/Gmail isn't connected/);
    expect(anthropic.calls).toHaveLength(2);

    const runs = await repos.agentRuns.list({ sessionId: "s1" });
    expect(runs).toHaveLength(1);
    expect(runs[0]!.status).toBe("FAILED"); // send_email is not configured
    const toolRuns = await repos.toolRuns.list({ agentRunId: runs[0]!.id });
    expect(toolRuns[0]!.error).toMatch(/GMAIL_CLIENT_ID/);
  });

  it("cancels cleanly without executing the tool or calling Claude again when the user declines", async () => {
    const { orchestrator, anthropic, repos } = buildTestSystem();
    anthropic.enqueue(toolUseMessage("tu_1", "send_email", { to: "prospect@example.com", subject: "Hi", body: "..." }));

    const first = await orchestrator.handleRequest({ sessionId: "s1", text: "email this prospect" });
    const token = first.pendingConfirmation!.token;

    const second = await orchestrator.handleRequest({ sessionId: "s1", text: "", confirmationToken: token, confirmed: false });

    expect(second.status).toBe("OK");
    expect(second.message).toMatch(/Cancelled/);
    expect(anthropic.calls).toHaveLength(1); // never resumed the Claude loop
    expect(await repos.agentRuns.list({ sessionId: "s1" })).toHaveLength(0);
  });

  it("rejects a confirmation token that doesn't exist", async () => {
    const { orchestrator } = buildTestSystem();
    const response = await orchestrator.handleRequest({ sessionId: "s1", text: "", confirmationToken: "bogus-token", confirmed: true });
    expect(response.status).toBe("ERROR");
    expect(response.message).toMatch(/expired|doesn't exist/);
  });

  it("never requires confirmation for LOW-risk tools", async () => {
    const { orchestrator, anthropic } = buildTestSystem();
    anthropic.enqueue(toolUseMessage("tu_1", "search_leads", {}));
    anthropic.enqueue(textMessage("No leads yet."));

    const response = await orchestrator.handleRequest({ sessionId: "s1", text: "any leads?" });
    expect(response.status).toBe("OK");
  });
});

describe("JarvisOrchestrator — error handling", () => {
  it("reports an honest ERROR when the Anthropic API call fails, without crashing", async () => {
    const { orchestrator, anthropic } = buildTestSystem();
    anthropic.createMessage = async () => {
      throw new Error("connection refused");
    };

    const response = await orchestrator.handleRequest({ sessionId: "s1", text: "hello" });
    expect(response.status).toBe("ERROR");
    expect(response.message).toMatch(/connection refused/);
  });

  it("stops after the configured max tool-call budget instead of looping forever", async () => {
    const { orchestrator, anthropic } = buildTestSystem({ maxToolCallsPerRequest: 2 });
    anthropic.enqueue(toolUseMessage("tu_1", "search_leads", {}));
    anthropic.enqueue(toolUseMessage("tu_2", "search_leads", {}));
    anthropic.enqueue(toolUseMessage("tu_3", "search_leads", {})); // must never be consumed

    const response = await orchestrator.handleRequest({ sessionId: "s1", text: "keep searching forever" });

    expect(response.status).toBe("OK");
    expect(response.message).toMatch(/maximum number of steps/i);
    expect(anthropic.calls).toHaveLength(2);
  });
});
