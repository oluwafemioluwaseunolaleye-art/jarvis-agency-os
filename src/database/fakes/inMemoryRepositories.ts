// In-memory implementations of every repository interface, used exclusively
// by tests so the suite never needs live Supabase credentials. Behavior is
// intended to match the real Supabase-backed implementations closely enough
// (dedupe uniqueness, filtering, ordering) that tests are meaningful.

import { randomUUID } from "node:crypto";
import type {
  AgentRunRepository,
  AutomationErrorRepository,
  ClientRepository,
  ConfirmationRepository,
  ContactRepository,
  ConversationRepository,
  LeadRepository,
  MemoryRepository,
  Repositories,
  TaskRepository,
  ToolRunRepository,
} from "../repositories.js";
import type {
  AgentRun,
  AutomationError,
  Client,
  ConversationMessage,
  Lead,
  MemoryEntry,
  NewAutomationError,
  NewClient,
  NewContact,
  NewLead,
  NewMemoryEntry,
  NewPendingConfirmation,
  NewTask,
  NewToolRun,
  PendingConfirmation,
  Task,
  ToolRun,
} from "../types.js";
import { DuplicateLeadError } from "../errors.js";

const MAX_MEMORY_ROWS_PER_SCOPE = 500;

function now(): string {
  return new Date().toISOString();
}

class InMemoryLeadRepository implements LeadRepository {
  private rows = new Map<string, Lead>();

  async findById(id: string): Promise<Lead | null> {
    return this.rows.get(id) ?? null;
  }

  async findByDedupeKey(dedupeKey: string): Promise<Lead | null> {
    for (const row of this.rows.values()) if (row.dedupe_key === dedupeKey) return row;
    return null;
  }

  async search(filter: { city?: string; industry?: string; temperature?: Lead["lead_temperature"]; status?: Lead["status"]; limit?: number }): Promise<Lead[]> {
    let results = [...this.rows.values()];
    if (filter.city) results = results.filter((r) => r.city?.toLowerCase() === filter.city!.toLowerCase());
    if (filter.industry) results = results.filter((r) => r.industry?.toLowerCase() === filter.industry!.toLowerCase());
    if (filter.temperature) results = results.filter((r) => r.lead_temperature === filter.temperature);
    if (filter.status) results = results.filter((r) => r.status === filter.status);
    results.sort((a, b) => b.lead_score - a.lead_score);
    return results.slice(0, filter.limit ?? 50);
  }

  async create(input: NewLead): Promise<Lead> {
    const existing = await this.findByDedupeKey(input.dedupe_key);
    if (existing) throw new DuplicateLeadError(input.dedupe_key, existing.id);
    const row: Lead = { ...input, id: randomUUID(), created_at: now(), updated_at: now() };
    this.rows.set(row.id, row);
    return row;
  }

  async update(id: string, patch: Partial<Lead>): Promise<Lead> {
    const existing = this.rows.get(id);
    if (!existing) throw new Error(`Lead not found: ${id}`);
    const updated: Lead = { ...existing, ...patch, id: existing.id, updated_at: now() };
    this.rows.set(id, updated);
    return updated;
  }
}

class InMemoryClientRepository implements ClientRepository {
  private rows = new Map<string, Client>();

  async findById(id: string): Promise<Client | null> {
    return this.rows.get(id) ?? null;
  }

  async create(input: NewClient): Promise<Client> {
    const row: Client = { ...input, id: randomUUID(), created_at: now(), updated_at: now() };
    this.rows.set(row.id, row);
    return row;
  }

  async list(filter?: { status?: Client["status"] }): Promise<Client[]> {
    let results = [...this.rows.values()];
    if (filter?.status) results = results.filter((r) => r.status === filter.status);
    return results;
  }
}

class InMemoryContactRepository implements ContactRepository {
  private rows: Array<ReturnType<typeof this.toRow>> = [];

  private toRow(input: NewContact) {
    return { ...input, id: randomUUID(), created_at: now(), updated_at: now() };
  }

  async create(input: NewContact) {
    const row = this.toRow(input);
    this.rows.push(row);
    return row;
  }

  async listFor(filter: { leadId?: string; clientId?: string }) {
    return this.rows.filter(
      (r) => (filter.leadId ? r.lead_id === filter.leadId : true) && (filter.clientId ? r.client_id === filter.clientId : true),
    );
  }
}

class InMemoryTaskRepository implements TaskRepository {
  private rows = new Map<string, Task>();

  async create(input: NewTask): Promise<Task> {
    const row: Task = { ...input, id: randomUUID(), created_at: now(), updated_at: now() };
    this.rows.set(row.id, row);
    return row;
  }

  async update(id: string, patch: Partial<Task>): Promise<Task> {
    const existing = this.rows.get(id);
    if (!existing) throw new Error(`Task not found: ${id}`);
    const updated: Task = { ...existing, ...patch, id: existing.id, updated_at: now() };
    this.rows.set(id, updated);
    return updated;
  }

  async list(filter: { status?: Task["status"]; relatedLeadId?: string; relatedClientId?: string; limit?: number }): Promise<Task[]> {
    let results = [...this.rows.values()];
    if (filter.status) results = results.filter((r) => r.status === filter.status);
    if (filter.relatedLeadId) results = results.filter((r) => r.related_lead_id === filter.relatedLeadId);
    if (filter.relatedClientId) results = results.filter((r) => r.related_client_id === filter.relatedClientId);
    return results.slice(0, filter.limit ?? 50);
  }
}

class InMemoryAgentRunRepository implements AgentRunRepository {
  private rows = new Map<string, AgentRun>();

  async start(input: { sessionId: string; agentName: string; userRequest: string }): Promise<AgentRun> {
    const row: AgentRun = {
      id: randomUUID(),
      session_id: input.sessionId,
      agent_name: input.agentName,
      user_request: input.userRequest,
      status: "RUNNING",
      error: null,
      started_at: now(),
      finished_at: null,
      created_at: now(),
    };
    this.rows.set(row.id, row);
    return row;
  }

  async finish(id: string, patch: { status: AgentRun["status"]; error?: string }): Promise<void> {
    const existing = this.rows.get(id);
    if (!existing) throw new Error(`AgentRun not found: ${id}`);
    this.rows.set(id, { ...existing, status: patch.status, error: patch.error ?? null, finished_at: now() });
  }

  async list(filter: { sessionId?: string; limit?: number }): Promise<AgentRun[]> {
    let results = [...this.rows.values()];
    if (filter.sessionId) results = results.filter((r) => r.session_id === filter.sessionId);
    results.sort((a, b) => b.started_at.localeCompare(a.started_at));
    return results.slice(0, filter.limit ?? 50);
  }
}

class InMemoryToolRunRepository implements ToolRunRepository {
  private rows: ToolRun[] = [];

  async record(entry: NewToolRun): Promise<ToolRun> {
    const row: ToolRun = { ...entry, id: randomUUID(), started_at: now(), created_at: now() };
    this.rows.push(row);
    return row;
  }

  async list(filter: { agentRunId?: string; toolName?: string; limit?: number }): Promise<ToolRun[]> {
    let results = this.rows;
    if (filter.agentRunId) results = results.filter((r) => r.agent_run_id === filter.agentRunId);
    if (filter.toolName) results = results.filter((r) => r.tool_name === filter.toolName);
    return results.slice(0, filter.limit ?? 50);
  }
}

class InMemoryConversationRepository implements ConversationRepository {
  private rows: ConversationMessage[] = [];

  async append(entry: { sessionId: string; role: ConversationMessage["role"]; content: string; toolName?: string }): Promise<void> {
    this.rows.push({
      id: randomUUID(),
      session_id: entry.sessionId,
      role: entry.role,
      content: entry.content,
      tool_name: entry.toolName ?? null,
      created_at: now(),
    });
  }

  async recent(sessionId: string, limit: number): Promise<ConversationMessage[]> {
    return this.rows.filter((r) => r.session_id === sessionId).slice(-limit);
  }
}

class InMemoryMemoryRepository implements MemoryRepository {
  private rows = new Map<string, MemoryEntry>();

  private keyOf(scope: MemoryEntry["scope"], scopeId: string | null, key: string): string {
    return `${scope}:${scopeId ?? ""}:${key}`;
  }

  async upsert(entry: NewMemoryEntry): Promise<MemoryEntry> {
    const compositeKey = this.keyOf(entry.scope, entry.scope_id, entry.key);
    const existing = [...this.rows.values()].find((r) => this.keyOf(r.scope, r.scope_id, r.key) === compositeKey);
    if (existing) {
      const updated: MemoryEntry = { ...existing, value: entry.value, source: entry.source, updated_at: now() };
      this.rows.set(existing.id, updated);
      return updated;
    }

    const scopeRows = [...this.rows.values()].filter((r) => r.scope === entry.scope && r.scope_id === entry.scope_id);
    if (scopeRows.length >= MAX_MEMORY_ROWS_PER_SCOPE) {
      const oldest = scopeRows.sort((a, b) => a.updated_at.localeCompare(b.updated_at))[0];
      if (oldest) this.rows.delete(oldest.id);
    }

    const row: MemoryEntry = { ...entry, id: randomUUID(), created_at: now(), updated_at: now() };
    this.rows.set(row.id, row);
    return row;
  }

  async query(scope: MemoryEntry["scope"], scopeId: string | null, key?: string): Promise<MemoryEntry[]> {
    return [...this.rows.values()].filter(
      (r) => r.scope === scope && r.scope_id === scopeId && (key ? r.key === key : true),
    );
  }

  async delete(id: string): Promise<void> {
    this.rows.delete(id);
  }
}

class InMemoryAutomationErrorRepository implements AutomationErrorRepository {
  private rows: AutomationError[] = [];

  async record(entry: NewAutomationError): Promise<AutomationError> {
    const row: AutomationError = {
      ...entry,
      id: randomUUID(),
      resolved_at: entry.resolved_at ?? null,
      detected_at: now(),
      created_at: now(),
    };
    this.rows.push(row);
    return row;
  }

  async list(filter: { resolved?: boolean; limit?: number }): Promise<AutomationError[]> {
    let results = this.rows;
    if (filter.resolved !== undefined) results = results.filter((r) => r.resolved === filter.resolved);
    return results.slice(0, filter.limit ?? 50);
  }
}

class InMemoryConfirmationRepository implements ConfirmationRepository {
  private rows = new Map<string, PendingConfirmation>();
  constructor(private ttlMinutes: number) {}

  async create(input: NewPendingConfirmation): Promise<PendingConfirmation> {
    const token = randomUUID();
    const row: PendingConfirmation = {
      ...input,
      token,
      status: "PENDING",
      created_at: now(),
      expires_at: new Date(Date.now() + this.ttlMinutes * 60_000).toISOString(),
      resolved_at: null,
    } satisfies PendingConfirmation;
    this.rows.set(token, row);
    return row;
  }

  async get(token: string): Promise<PendingConfirmation | undefined> {
    return this.rows.get(token);
  }

  async markResolved(token: string, status: "CONFIRMED" | "CANCELLED" | "EXPIRED"): Promise<void> {
    const existing = this.rows.get(token);
    if (!existing) return;
    this.rows.set(token, { ...existing, status, resolved_at: now() });
  }
}

export function createInMemoryRepositories(options: { confirmationTtlMinutes?: number } = {}): Repositories {
  return {
    leads: new InMemoryLeadRepository(),
    clients: new InMemoryClientRepository(),
    contacts: new InMemoryContactRepository(),
    tasks: new InMemoryTaskRepository(),
    agentRuns: new InMemoryAgentRunRepository(),
    toolRuns: new InMemoryToolRunRepository(),
    conversations: new InMemoryConversationRepository(),
    memory: new InMemoryMemoryRepository(),
    automationErrors: new InMemoryAutomationErrorRepository(),
    confirmations: new InMemoryConfirmationRepository(options.confirmationTtlMinutes ?? 15),
  };
}
