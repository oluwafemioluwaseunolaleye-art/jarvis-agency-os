import type { ConfirmationRepository } from "../../database/repositories.js";
import type { NewPendingConfirmation, PendingConfirmation } from "../../database/types.js";

// Pending confirmations are persisted (Postgres in prod, in-memory in tests)
// rather than held in a process-local Map. That's what lets the exact same
// confirm flow work for both the CLI (single process) and the HTTP API
// (stateless, possibly multiple instances, possibly restarted in between
// the proposal and the "yes").
export class ConfirmationManager {
  constructor(private readonly store: ConfirmationRepository) {}

  async request(input: NewPendingConfirmation): Promise<PendingConfirmation> {
    return this.store.create(input);
  }

  // Returns the resolved PendingConfirmation on success, or undefined if the
  // token is unknown, already resolved, or expired (each is a legitimate,
  // honestly-reported outcome — never treated as a silent success).
  async confirm(token: string, approve: boolean): Promise<PendingConfirmation | undefined> {
    const pending = await this.store.get(token);
    if (!pending || pending.status !== "PENDING") return undefined;

    if (new Date(pending.expires_at).getTime() < Date.now()) {
      await this.store.markResolved(token, "EXPIRED");
      return undefined;
    }

    await this.store.markResolved(token, approve ? "CONFIRMED" : "CANCELLED");
    return pending;
  }
}
