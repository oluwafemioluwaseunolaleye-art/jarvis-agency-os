// Row types mirroring database/migrations/001_init.sql. Kept hand-written and
// in sync manually (no codegen) since the schema is small and stable in this
// foundation release.

export type LeadTemperature = "HOT" | "WARM" | "COLD";
export type LeadStatus = "NEW" | "RESEARCHED" | "QUALIFIED" | "CONTACTED" | "CONVERTED" | "DISQUALIFIED";
export type ClientStatus = "ONBOARDING" | "ACTIVE" | "PAUSED" | "CHURNED";
export type TaskStatus = "TODO" | "IN_PROGRESS" | "BLOCKED" | "DONE" | "CANCELLED";
export type AgentRunStatus = "RUNNING" | "SUCCEEDED" | "FAILED" | "AWAITING_CONFIRMATION" | "CANCELLED";
export type RiskLevel = "LOW" | "MEDIUM" | "HIGH";
export type MemoryScope = "GLOBAL" | "CLIENT" | "LEAD";
export type MemorySource = "USER_INSTRUCTION" | "AGENT_INFERENCE";
export type ConfirmationStatus = "PENDING" | "CONFIRMED" | "CANCELLED" | "EXPIRED";
export type AutomationSeverity = "LOW" | "MEDIUM" | "HIGH" | "CRITICAL";

export interface Lead {
  id: string;
  business_name: string;
  website: string | null;
  instagram: string | null;
  facebook: string | null;
  phone: string | null;
  email: string | null;
  city: string | null;
  industry: string | null;
  booking_system: string | null;
  has_online_booking: boolean;
  has_website_chat: boolean;
  has_instagram_dm_automation: boolean;
  problems_found: string[];
  ai_opportunity: string | null;
  lead_score: number;
  lead_temperature: LeadTemperature;
  research_notes: string | null;
  status: LeadStatus;
  dedupe_key: string;
  source: string;
  created_at: string;
  updated_at: string;
}

export type NewLead = Omit<Lead, "id" | "created_at" | "updated_at">;

export interface Client {
  id: string;
  business_name: string;
  primary_contact_name: string | null;
  email: string | null;
  phone: string | null;
  website: string | null;
  industry: string | null;
  status: ClientStatus;
  source_lead_id: string | null;
  notes: string | null;
  created_at: string;
  updated_at: string;
}

export type NewClient = Omit<Client, "id" | "created_at" | "updated_at">;

export interface Contact {
  id: string;
  lead_id: string | null;
  client_id: string | null;
  name: string;
  role: string | null;
  email: string | null;
  phone: string | null;
  is_primary: boolean;
  created_at: string;
  updated_at: string;
}

export type NewContact = Omit<Contact, "id" | "created_at" | "updated_at">;

export interface Task {
  id: string;
  title: string;
  description: string | null;
  related_lead_id: string | null;
  related_client_id: string | null;
  assigned_agent: string;
  status: TaskStatus;
  due_at: string | null;
  created_at: string;
  updated_at: string;
}

export type NewTask = Omit<Task, "id" | "created_at" | "updated_at">;

export interface AgentRun {
  id: string;
  session_id: string;
  agent_name: string;
  user_request: string;
  status: AgentRunStatus;
  error: string | null;
  started_at: string;
  finished_at: string | null;
  created_at: string;
}

export interface ToolRun {
  id: string;
  agent_run_id: string;
  tool_name: string;
  risk_level: RiskLevel;
  input: unknown;
  output: unknown;
  success: boolean;
  error: string | null;
  duration_ms: number | null;
  started_at: string;
  created_at: string;
}

export type NewToolRun = Omit<ToolRun, "id" | "created_at" | "started_at">;

export interface ConversationMessage {
  id: string;
  session_id: string;
  role: "user" | "assistant" | "system" | "tool";
  content: string;
  tool_name: string | null;
  created_at: string;
}

export interface MemoryEntry {
  id: string;
  scope: MemoryScope;
  scope_id: string | null;
  key: string;
  value: string;
  source: MemorySource;
  created_at: string;
  updated_at: string;
}

export type NewMemoryEntry = Omit<MemoryEntry, "id" | "created_at" | "updated_at">;

export interface AutomationError {
  id: string;
  source: string;
  error_message: string;
  severity: AutomationSeverity;
  raw_payload: unknown;
  resolved: boolean;
  detected_at: string;
  resolved_at: string | null;
  created_at: string;
}

export type NewAutomationError = Omit<AutomationError, "id" | "created_at" | "detected_at" | "resolved_at"> & {
  resolved_at?: string | null;
};

export interface PendingConfirmation {
  token: string;
  session_id: string;
  agent_name: string;
  tool_name: string;
  risk_level: RiskLevel;
  input: unknown;
  summary: string;
  original_user_text: string;
  /** Anthropic MessageParam[] snapshot — see migration 001_init.sql for why. */
  conversation_state: unknown;
  status: ConfirmationStatus;
  created_at: string;
  expires_at: string;
  resolved_at: string | null;
}

export type NewPendingConfirmation = Pick<
  PendingConfirmation,
  "session_id" | "agent_name" | "tool_name" | "risk_level" | "input" | "summary" | "original_user_text" | "conversation_state"
>;
