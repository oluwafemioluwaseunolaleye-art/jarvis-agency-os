import { describe, expect, it, vi } from "vitest";
import { ConfirmationManager } from "../../src/core/permissions/confirmationManager.js";
import { createInMemoryRepositories } from "../../src/database/fakes/inMemoryRepositories.js";

function buildManager(ttlMinutes = 15) {
  const repos = createInMemoryRepositories({ confirmationTtlMinutes: ttlMinutes });
  return { manager: new ConfirmationManager(repos.confirmations), repos };
}

const baseRequest = {
  session_id: "s1",
  agent_name: "outreach",
  tool_name: "send_email",
  risk_level: "HIGH" as const,
  input: { to: "a@b.com" },
  summary: "Send an email",
  original_user_text: "email joe",
  conversation_state: [],
};

describe("ConfirmationManager", () => {
  it("creates a pending confirmation and confirms it exactly once", async () => {
    const { manager } = buildManager();
    const pending = await manager.request(baseRequest);
    expect(pending.status).toBe("PENDING");

    const confirmed = await manager.confirm(pending.token, true);
    expect(confirmed?.token).toBe(pending.token);

    // Second attempt on the same token must not silently succeed again.
    const secondAttempt = await manager.confirm(pending.token, true);
    expect(secondAttempt).toBeUndefined();
  });

  it("cancels when the user declines", async () => {
    const { manager, repos } = buildManager();
    const pending = await manager.request(baseRequest);
    const result = await manager.confirm(pending.token, false);
    expect(result?.token).toBe(pending.token);

    const stored = await repos.confirmations.get(pending.token);
    expect(stored?.status).toBe("CANCELLED");
  });

  it("returns undefined for an unknown token", async () => {
    const { manager } = buildManager();
    const result = await manager.confirm("00000000-0000-0000-0000-000000000000", true);
    expect(result).toBeUndefined();
  });

  it("expires a confirmation once its TTL has passed", async () => {
    vi.useFakeTimers();
    try {
      const { manager, repos } = buildManager(15);
      const pending = await manager.request(baseRequest);

      vi.advanceTimersByTime(16 * 60_000);

      const result = await manager.confirm(pending.token, true);
      expect(result).toBeUndefined();

      const stored = await repos.confirmations.get(pending.token);
      expect(stored?.status).toBe("EXPIRED");
    } finally {
      vi.useRealTimers();
    }
  });
});
