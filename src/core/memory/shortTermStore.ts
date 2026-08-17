import type { ShortTermContext, ShortTermMessage } from "./types.js";

// In-process only, per session — lost on restart by design. This is the
// "current conversation" window fed to Claude on every turn, not a durable
// store (that's long-term memory / conversations table).
const MAX_SHORT_TERM_MESSAGES = 20;

export class ShortTermStore {
  private sessions = new Map<string, ShortTermMessage[]>();

  getShortTerm(sessionId: string): ShortTermContext {
    return { sessionId, messages: [...(this.sessions.get(sessionId) ?? [])] };
  }

  appendShortTerm(sessionId: string, msg: ShortTermMessage): void {
    const existing = this.sessions.get(sessionId) ?? [];
    existing.push(msg);
    while (existing.length > MAX_SHORT_TERM_MESSAGES) existing.shift();
    this.sessions.set(sessionId, existing);
  }

  clearShortTerm(sessionId: string): void {
    this.sessions.delete(sessionId);
  }
}
