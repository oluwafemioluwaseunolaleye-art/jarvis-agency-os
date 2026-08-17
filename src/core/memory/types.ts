// Three deliberately distinct memory layers (see the user-facing MEMORY
// requirements in the project brief): SHORT_TERM_CONTEXT is the current
// conversation only, in-process and bounded. LONG_TERM_MEMORY is durable but
// always scope-qualified — there is no "recall everything" API, by design,
// so memory cannot silently balloon into an unrestricted permanent store.
// TASK_HISTORY is derived from the tasks table, always filtered/limited.

export interface ShortTermMessage {
  role: "user" | "assistant";
  content: string;
  timestamp: Date;
}

export interface ShortTermContext {
  sessionId: string;
  messages: ShortTermMessage[];
}

export type MemoryScope = "GLOBAL" | "CLIENT" | "LEAD";
export type MemorySource = "USER_INSTRUCTION" | "AGENT_INFERENCE";

export interface LongTermMemoryEntry {
  id: string;
  scope: MemoryScope;
  scopeId: string | null;
  key: string;
  value: string;
  source: MemorySource;
  createdAt: Date;
  updatedAt: Date;
}

export interface TaskHistoryEntry {
  taskId: string;
  title: string;
  status: string;
  relatedLeadId?: string;
  relatedClientId?: string;
}

export interface MemoryStore {
  getShortTerm(sessionId: string): ShortTermContext;
  appendShortTerm(sessionId: string, msg: ShortTermMessage): void;
  clearShortTerm(sessionId: string): void;

  /** Scope is mandatory on every write and read — no unscoped/global dump API exists. */
  remember(entry: Omit<LongTermMemoryEntry, "id" | "createdAt" | "updatedAt">): Promise<LongTermMemoryEntry>;
  recall(scope: MemoryScope, scopeId: string | null, key?: string): Promise<LongTermMemoryEntry[]>;
  forget(id: string): Promise<void>;

  getTaskHistory(filter: { leadId?: string; clientId?: string; limit?: number }): Promise<TaskHistoryEntry[]>;
}
