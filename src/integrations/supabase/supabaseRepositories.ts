// Real, Supabase-backed implementations of every repository interface.
// Mirrors src/database/fakes/inMemoryRepositories.ts field-for-field so
// swapping between them (prod vs. tests) never changes calling code.

import type { SupabaseClient } from "@supabase/supabase-js";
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
} from "../../database/repositories.js";
import type {
  AgentRun,
  AutomationError,
  Client,
  Contact,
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
} from "../../database/types.js";
import { DuplicateLeadError } from "../../database/errors.js";

function assertNoError<T>(result: { data: T; error: { message: string } | null }, context: string): T {
  if (result.error) throw new Error(`Supabase error (${context}): ${result.error.message}`);
  return result.data;
}

class SupabaseLeadRepository implements LeadRepository {
  constructor(private db: SupabaseClient) {}

  async findById(id: string): Promise<Lead | null> {
    const { data, error } = await this.db.from("leads").select("*").eq("id", id).maybeSingle();
    if (error) throw new Error(`Supabase error (leads.findById): ${error.message}`);
    return (data as Lead | null) ?? null;
  }

  async findByDedupeKey(dedupeKey: string): Promise<Lead | null> {
    const { data, error } = await this.db.from("leads").select("*").eq("dedupe_key", dedupeKey).maybeSingle();
    if (error) throw new Error(`Supabase error (leads.findByDedupeKey): ${error.message}`);
    return (data as Lead | null) ?? null;
  }

  async search(filter: { city?: string; industry?: string; temperature?: Lead["lead_temperature"]; status?: Lead["status"]; limit?: number }): Promise<Lead[]> {
    let query = this.db.from("leads").select("*");
    if (filter.city) query = query.ilike("city", filter.city);
    if (filter.industry) query = query.ilike("industry", filter.industry);
    if (filter.temperature) query = query.eq("lead_temperature", filter.temperature);
    if (filter.status) query = query.eq("status", filter.status);
    query = query.order("lead_score", { ascending: false }).limit(filter.limit ?? 50);
    const { data, error } = await query;
    if (error) throw new Error(`Supabase error (leads.search): ${error.message}`);
    return (data as Lead[]) ?? [];
  }

  async create(input: NewLead): Promise<Lead> {
    const { data, error } = await this.db.from("leads").insert(input).select("*").single();
    if (error) {
      if (error.code === "23505") {
        const existing = await this.findByDedupeKey(input.dedupe_key);
        throw new DuplicateLeadError(input.dedupe_key, existing?.id ?? "unknown");
      }
      throw new Error(`Supabase error (leads.create): ${error.message}`);
    }
    return data as Lead;
  }

  async update(id: string, patch: Partial<Lead>): Promise<Lead> {
    const { data, error } = await this.db
      .from("leads")
      .update({ ...patch, updated_at: new Date().toISOString() })
      .eq("id", id)
      .select("*")
      .single();
    if (error) throw new Error(`Supabase error (leads.update): ${error.message}`);
    return data as Lead;
  }
}

class SupabaseClientRepository implements ClientRepository {
  constructor(private db: SupabaseClient) {}

  async findById(id: string): Promise<Client | null> {
    const { data, error } = await this.db.from("clients").select("*").eq("id", id).maybeSingle();
    if (error) throw new Error(`Supabase error (clients.findById): ${error.message}`);
    return (data as Client | null) ?? null;
  }

  async create(input: NewClient): Promise<Client> {
    const { data, error } = await this.db.from("clients").insert(input).select("*").single();
    if (error) throw new Error(`Supabase error (clients.create): ${error.message}`);
    return data as Client;
  }

  async list(filter?: { status?: Client["status"] }): Promise<Client[]> {
    let query = this.db.from("clients").select("*");
    if (filter?.status) query = query.eq("status", filter.status);
    const { data, error } = await query;
    if (error) throw new Error(`Supabase error (clients.list): ${error.message}`);
    return (data as Client[]) ?? [];
  }
}

class SupabaseContactRepository implements ContactRepository {
  constructor(private db: SupabaseClient) {}

  async create(input: NewContact): Promise<Contact> {
    const { data, error } = await this.db.from("contacts").insert(input).select("*").single();
    if (error) throw new Error(`Supabase error (contacts.create): ${error.message}`);
    return data as Contact;
  }

  async listFor(filter: { leadId?: string; clientId?: string }): Promise<Contact[]> {
    let query = this.db.from("contacts").select("*");
    if (filter.leadId) query = query.eq("lead_id", filter.leadId);
    if (filter.clientId) query = query.eq("client_id", filter.clientId);
    const { data, error } = await query;
    if (error) throw new Error(`Supabase error (contacts.listFor): ${error.message}`);
    return (data as Contact[]) ?? [];
  }
}

class SupabaseTaskRepository implements TaskRepository {
  constructor(private db: SupabaseClient) {}

  async create(input: NewTask): Promise<Task> {
    const { data, error } = await this.db.from("tasks").insert(input).select("*").single();
    if (error) throw new Error(`Supabase error (tasks.create): ${error.message}`);
    return data as Task;
  }

  async update(id: string, patch: Partial<Task>): Promise<Task> {
    const { data, error } = await this.db
      .from("tasks")
      .update({ ...patch, updated_at: new Date().toISOString() })
      .eq("id", id)
      .select("*")
      .single();
    if (error) throw new Error(`Supabase error (tasks.update): ${error.message}`);
    return data as Task;
  }

  async list(filter: { status?: Task["status"]; relatedLeadId?: string; relatedClientId?: string; limit?: number }): Promise<Task[]> {
    let query = this.db.from("tasks").select("*");
    if (filter.status) query = query.eq("status", filter.status);
    if (filter.relatedLeadId) query = query.eq("related_lead_id", filter.relatedLeadId);
    if (filter.relatedClientId) query = query.eq("related_client_id", filter.relatedClientId);
    query = query.limit(filter.limit ?? 50);
    const { data, error } = await query;
    if (error) throw new Error(`Supabase error (tasks.list): ${error.message}`);
    return (data as Task[]) ?? [];
  }
}

class SupabaseAgentRunRepository implements AgentRunRepository {
  constructor(private db: SupabaseClient) {}

  async start(input: { sessionId: string; agentName: string; userRequest: string }): Promise<AgentRun> {
    const { data, error } = await this.db
      .from("agent_runs")
      .insert({ session_id: input.sessionId, agent_name: input.agentName, user_request: input.userRequest, status: "RUNNING" })
      .select("*")
      .single();
    if (error) throw new Error(`Supabase error (agent_runs.start): ${error.message}`);
    return data as AgentRun;
  }

  async finish(id: string, patch: { status: AgentRun["status"]; error?: string }): Promise<void> {
    const { error } = await this.db
      .from("agent_runs")
      .update({ status: patch.status, error: patch.error ?? null, finished_at: new Date().toISOString() })
      .eq("id", id);
    if (error) throw new Error(`Supabase error (agent_runs.finish): ${error.message}`);
  }

  async list(filter: { sessionId?: string; limit?: number }): Promise<AgentRun[]> {
    let query = this.db.from("agent_runs").select("*");
    if (filter.sessionId) query = query.eq("session_id", filter.sessionId);
    query = query.order("started_at", { ascending: false }).limit(filter.limit ?? 50);
    const { data, error } = await query;
    if (error) throw new Error(`Supabase error (agent_runs.list): ${error.message}`);
    return (data as AgentRun[]) ?? [];
  }
}

class SupabaseToolRunRepository implements ToolRunRepository {
  constructor(private db: SupabaseClient) {}

  async record(entry: NewToolRun): Promise<ToolRun> {
    const { data, error } = await this.db.from("tool_runs").insert(entry).select("*").single();
    if (error) throw new Error(`Supabase error (tool_runs.record): ${error.message}`);
    return data as ToolRun;
  }

  async list(filter: { agentRunId?: string; toolName?: string; limit?: number }): Promise<ToolRun[]> {
    let query = this.db.from("tool_runs").select("*");
    if (filter.agentRunId) query = query.eq("agent_run_id", filter.agentRunId);
    if (filter.toolName) query = query.eq("tool_name", filter.toolName);
    query = query.limit(filter.limit ?? 50);
    const { data, error } = await query;
    if (error) throw new Error(`Supabase error (tool_runs.list): ${error.message}`);
    return (data as ToolRun[]) ?? [];
  }
}

class SupabaseConversationRepository implements ConversationRepository {
  constructor(private db: SupabaseClient) {}

  async append(entry: { sessionId: string; role: ConversationMessage["role"]; content: string; toolName?: string }): Promise<void> {
    const { error } = await this.db
      .from("conversations")
      .insert({ session_id: entry.sessionId, role: entry.role, content: entry.content, tool_name: entry.toolName ?? null });
    if (error) throw new Error(`Supabase error (conversations.append): ${error.message}`);
  }

  async recent(sessionId: string, limit: number): Promise<ConversationMessage[]> {
    const { data, error } = await this.db
      .from("conversations")
      .select("*")
      .eq("session_id", sessionId)
      .order("created_at", { ascending: false })
      .limit(limit);
    if (error) throw new Error(`Supabase error (conversations.recent): ${error.message}`);
    return ((data as ConversationMessage[]) ?? []).reverse();
  }
}

class SupabaseMemoryRepository implements MemoryRepository {
  constructor(private db: SupabaseClient) {}

  async upsert(entry: NewMemoryEntry): Promise<MemoryEntry> {
    const { data, error } = await this.db
      .from("memory")
      .upsert(
        { ...entry, updated_at: new Date().toISOString() },
        { onConflict: "scope,scope_id,key" },
      )
      .select("*")
      .single();
    if (error) throw new Error(`Supabase error (memory.upsert): ${error.message}`);
    return data as MemoryEntry;
  }

  async query(scope: MemoryEntry["scope"], scopeId: string | null, key?: string): Promise<MemoryEntry[]> {
    let query = this.db.from("memory").select("*").eq("scope", scope);
    query = scopeId === null ? query.is("scope_id", null) : query.eq("scope_id", scopeId);
    if (key) query = query.eq("key", key);
    const { data, error } = await query;
    if (error) throw new Error(`Supabase error (memory.query): ${error.message}`);
    return (data as MemoryEntry[]) ?? [];
  }

  async delete(id: string): Promise<void> {
    const { error } = await this.db.from("memory").delete().eq("id", id);
    if (error) throw new Error(`Supabase error (memory.delete): ${error.message}`);
  }
}

class SupabaseAutomationErrorRepository implements AutomationErrorRepository {
  constructor(private db: SupabaseClient) {}

  async record(entry: NewAutomationError): Promise<AutomationError> {
    const { data, error } = await this.db.from("automation_errors").insert(entry).select("*").single();
    if (error) throw new Error(`Supabase error (automation_errors.record): ${error.message}`);
    return data as AutomationError;
  }

  async list(filter: { resolved?: boolean; limit?: number }): Promise<AutomationError[]> {
    let query = this.db.from("automation_errors").select("*");
    if (filter.resolved !== undefined) query = query.eq("resolved", filter.resolved);
    query = query.order("detected_at", { ascending: false }).limit(filter.limit ?? 50);
    const { data, error } = await query;
    if (error) throw new Error(`Supabase error (automation_errors.list): ${error.message}`);
    return (data as AutomationError[]) ?? [];
  }
}

class SupabaseConfirmationRepository implements ConfirmationRepository {
  constructor(
    private db: SupabaseClient,
    private ttlMinutes: number,
  ) {}

  async create(input: NewPendingConfirmation): Promise<PendingConfirmation> {
    const expiresAt = new Date(Date.now() + this.ttlMinutes * 60_000).toISOString();
    const { data, error } = await this.db
      .from("pending_confirmations")
      .insert({ ...input, expires_at: expiresAt })
      .select("*")
      .single();
    if (error) throw new Error(`Supabase error (pending_confirmations.create): ${error.message}`);
    return data as PendingConfirmation;
  }

  async get(token: string): Promise<PendingConfirmation | undefined> {
    const { data, error } = await this.db.from("pending_confirmations").select("*").eq("token", token).maybeSingle();
    if (error) throw new Error(`Supabase error (pending_confirmations.get): ${error.message}`);
    return (data as PendingConfirmation | null) ?? undefined;
  }

  async markResolved(token: string, status: "CONFIRMED" | "CANCELLED" | "EXPIRED"): Promise<void> {
    const { error } = await this.db
      .from("pending_confirmations")
      .update({ status, resolved_at: new Date().toISOString() })
      .eq("token", token);
    if (error) throw new Error(`Supabase error (pending_confirmations.markResolved): ${error.message}`);
  }
}

export function createSupabaseRepositories(db: SupabaseClient, options: { confirmationTtlMinutes?: number } = {}): Repositories {
  return {
    leads: new SupabaseLeadRepository(db),
    clients: new SupabaseClientRepository(db),
    contacts: new SupabaseContactRepository(db),
    tasks: new SupabaseTaskRepository(db),
    agentRuns: new SupabaseAgentRunRepository(db),
    toolRuns: new SupabaseToolRunRepository(db),
    conversations: new SupabaseConversationRepository(db),
    memory: new SupabaseMemoryRepository(db),
    automationErrors: new SupabaseAutomationErrorRepository(db),
    confirmations: new SupabaseConfirmationRepository(db, options.confirmationTtlMinutes ?? 15),
  };
}
