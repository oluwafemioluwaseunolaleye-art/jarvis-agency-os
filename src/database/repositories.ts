// Repository interfaces: the only way the rest of JARVIS touches the
// database. Every interface here has exactly two implementations:
//   - src/integrations/supabase/*Repository.ts  (real, used in prod/dev)
//   - src/database/fakes/*.ts                    (in-memory, used in tests)
// Tools, agents, and the orchestrator depend only on these interfaces —
// never on @supabase/supabase-js directly — so tests never need live
// credentials.

import type {
  AgentRun,
  AutomationError,
  Client,
  ClientStatus,
  Contact,
  ConversationMessage,
  Lead,
  LeadStatus,
  LeadTemperature,
  MemoryEntry,
  MemoryScope,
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
  TaskStatus,
  ToolRun,
} from "./types.js";

export interface LeadRepository {
  findById(id: string): Promise<Lead | null>;
  findByDedupeKey(dedupeKey: string): Promise<Lead | null>;
  search(filter: {
    city?: string;
    industry?: string;
    temperature?: LeadTemperature;
    status?: LeadStatus;
    limit?: number;
  }): Promise<Lead[]>;
  create(input: NewLead): Promise<Lead>;
  update(id: string, patch: Partial<Lead>): Promise<Lead>;
}

export interface ClientRepository {
  findById(id: string): Promise<Client | null>;
  create(input: NewClient): Promise<Client>;
  list(filter?: { status?: ClientStatus }): Promise<Client[]>;
}

export interface ContactRepository {
  create(input: NewContact): Promise<Contact>;
  listFor(filter: { leadId?: string; clientId?: string }): Promise<Contact[]>;
}

export interface TaskRepository {
  create(input: NewTask): Promise<Task>;
  update(id: string, patch: Partial<Task>): Promise<Task>;
  list(filter: { status?: TaskStatus; relatedLeadId?: string; relatedClientId?: string; limit?: number }): Promise<Task[]>;
}

export interface AgentRunRepository {
  start(input: { sessionId: string; agentName: string; userRequest: string }): Promise<AgentRun>;
  finish(id: string, patch: { status: AgentRun["status"]; error?: string }): Promise<void>;
  list(filter: { sessionId?: string; limit?: number }): Promise<AgentRun[]>;
}

export interface ToolRunRepository {
  record(entry: NewToolRun): Promise<ToolRun>;
  list(filter: { agentRunId?: string; toolName?: string; limit?: number }): Promise<ToolRun[]>;
}

export interface ConversationRepository {
  append(entry: { sessionId: string; role: ConversationMessage["role"]; content: string; toolName?: string }): Promise<void>;
  recent(sessionId: string, limit: number): Promise<ConversationMessage[]>;
}

export interface MemoryRepository {
  upsert(entry: NewMemoryEntry): Promise<MemoryEntry>;
  query(scope: MemoryScope, scopeId: string | null, key?: string): Promise<MemoryEntry[]>;
  delete(id: string): Promise<void>;
}

export interface AutomationErrorRepository {
  record(entry: NewAutomationError): Promise<AutomationError>;
  list(filter: { resolved?: boolean; limit?: number }): Promise<AutomationError[]>;
}

export interface ConfirmationRepository {
  create(input: NewPendingConfirmation): Promise<PendingConfirmation>;
  get(token: string): Promise<PendingConfirmation | undefined>;
  markResolved(token: string, status: "CONFIRMED" | "CANCELLED" | "EXPIRED"): Promise<void>;
}

export interface Repositories {
  leads: LeadRepository;
  clients: ClientRepository;
  contacts: ContactRepository;
  tasks: TaskRepository;
  agentRuns: AgentRunRepository;
  toolRuns: ToolRunRepository;
  conversations: ConversationRepository;
  memory: MemoryRepository;
  automationErrors: AutomationErrorRepository;
  confirmations: ConfirmationRepository;
}
