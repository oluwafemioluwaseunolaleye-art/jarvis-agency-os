-- JARVIS — AI Agency Operating System
-- Initial schema. Run this against your Supabase/Postgres project
-- (Supabase SQL editor, or `psql $DATABASE_URL -f database/migrations/001_init.sql`).
-- See SETUP.md for step-by-step instructions.

create extension if not exists pgcrypto;

-- ============================================================================
-- Enums
-- ============================================================================

create type lead_temperature as enum ('HOT', 'WARM', 'COLD');
create type lead_status as enum ('NEW', 'RESEARCHED', 'QUALIFIED', 'CONTACTED', 'CONVERTED', 'DISQUALIFIED');
create type client_status as enum ('ONBOARDING', 'ACTIVE', 'PAUSED', 'CHURNED');
create type task_status as enum ('TODO', 'IN_PROGRESS', 'BLOCKED', 'DONE', 'CANCELLED');
create type agent_run_status as enum ('RUNNING', 'SUCCEEDED', 'FAILED', 'AWAITING_CONFIRMATION', 'CANCELLED');
create type risk_level as enum ('LOW', 'MEDIUM', 'HIGH');
create type memory_scope as enum ('GLOBAL', 'CLIENT', 'LEAD');
create type memory_source as enum ('USER_INSTRUCTION', 'AGENT_INFERENCE');
create type confirmation_status as enum ('PENDING', 'CONFIRMED', 'CANCELLED', 'EXPIRED');
create type automation_severity as enum ('LOW', 'MEDIUM', 'HIGH', 'CRITICAL');

-- ============================================================================
-- leads
-- ============================================================================

create table leads (
  id uuid primary key default gen_random_uuid(),
  business_name text not null,
  website text,
  instagram text,
  facebook text,
  phone text,
  email text,
  city text,
  industry text,
  booking_system text,
  has_online_booking boolean not null default false,
  has_website_chat boolean not null default false,
  has_instagram_dm_automation boolean not null default false,
  problems_found text[] not null default '{}',
  ai_opportunity text,
  lead_score integer not null default 0 check (lead_score between 0 and 100),
  lead_temperature lead_temperature not null default 'COLD',
  research_notes text,
  status lead_status not null default 'NEW',
  dedupe_key text not null,
  source text not null default 'manual',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create unique index leads_dedupe_key_uidx on leads (dedupe_key);
create index leads_temperature_idx on leads (lead_temperature);
create index leads_status_idx on leads (status);
create index leads_city_industry_idx on leads (city, industry);

-- ============================================================================
-- clients
-- ============================================================================

create table clients (
  id uuid primary key default gen_random_uuid(),
  business_name text not null,
  primary_contact_name text,
  email text,
  phone text,
  website text,
  industry text,
  status client_status not null default 'ONBOARDING',
  source_lead_id uuid references leads(id),
  notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index clients_status_idx on clients (status);

-- ============================================================================
-- contacts
-- ============================================================================

create table contacts (
  id uuid primary key default gen_random_uuid(),
  lead_id uuid references leads(id) on delete cascade,
  client_id uuid references clients(id) on delete cascade,
  name text not null,
  role text,
  email text,
  phone text,
  is_primary boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint contacts_owner_chk check (lead_id is not null or client_id is not null)
);

create index contacts_lead_idx on contacts (lead_id);
create index contacts_client_idx on contacts (client_id);

-- ============================================================================
-- tasks
-- ============================================================================

create table tasks (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  description text,
  related_lead_id uuid references leads(id),
  related_client_id uuid references clients(id),
  assigned_agent text not null,
  status task_status not null default 'TODO',
  due_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index tasks_status_idx on tasks (status);
create index tasks_lead_idx on tasks (related_lead_id);
create index tasks_client_idx on tasks (related_client_id);

-- ============================================================================
-- agent_runs / tool_runs — execution logging (see LOGGING requirements)
-- ============================================================================

create table agent_runs (
  id uuid primary key default gen_random_uuid(),
  session_id text not null,
  agent_name text not null,
  user_request text not null,
  status agent_run_status not null default 'RUNNING',
  error text,
  started_at timestamptz not null default now(),
  finished_at timestamptz,
  created_at timestamptz not null default now()
);

create index agent_runs_session_idx on agent_runs (session_id, started_at desc);
create index agent_runs_status_idx on agent_runs (status);

create table tool_runs (
  id uuid primary key default gen_random_uuid(),
  agent_run_id uuid not null references agent_runs(id) on delete cascade,
  tool_name text not null,
  risk_level risk_level not null,
  input jsonb not null default '{}',
  output jsonb,
  success boolean not null,
  error text,
  duration_ms integer,
  started_at timestamptz not null default now(),
  created_at timestamptz not null default now()
);

create index tool_runs_agent_run_idx on tool_runs (agent_run_id);
create index tool_runs_tool_name_idx on tool_runs (tool_name, started_at desc);

-- ============================================================================
-- conversations — SHORT_TERM_CONTEXT durable trail
-- ============================================================================

create table conversations (
  id uuid primary key default gen_random_uuid(),
  session_id text not null,
  role text not null check (role in ('user', 'assistant', 'system', 'tool')),
  content text not null,
  tool_name text,
  created_at timestamptz not null default now()
);

create index conversations_session_idx on conversations (session_id, created_at);

-- ============================================================================
-- memory — LONG_TERM_MEMORY (not in the user's original table list, but
-- required to satisfy the memory architecture: durable, scoped facts,
-- distinct from the per-session conversations table and from task history).
-- ============================================================================

create table memory (
  id uuid primary key default gen_random_uuid(),
  scope memory_scope not null,
  scope_id uuid,
  key text not null,
  value text not null,
  source memory_source not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint memory_scope_id_chk check (
    (scope = 'GLOBAL' and scope_id is null) or (scope <> 'GLOBAL' and scope_id is not null)
  ),
  constraint memory_unique_key unique (scope, scope_id, key)
);

create index memory_scope_idx on memory (scope, scope_id);

-- ============================================================================
-- automation_errors
-- ============================================================================

create table automation_errors (
  id uuid primary key default gen_random_uuid(),
  source text not null,
  error_message text not null,
  severity automation_severity not null default 'MEDIUM',
  raw_payload jsonb,
  resolved boolean not null default false,
  detected_at timestamptz not null default now(),
  resolved_at timestamptz,
  created_at timestamptz not null default now()
);

create index automation_errors_resolved_idx on automation_errors (resolved, detected_at desc);

-- ============================================================================
-- pending_confirmations — required so the SAFETY/confirmation system works
-- identically (and survives restarts) across both the CLI and the stateless
-- HTTP API. Not in the user's original table list, added to satisfy the
-- explicit confirmation requirement. See ARCHITECTURE.md.
-- ============================================================================

create table pending_confirmations (
  token uuid primary key default gen_random_uuid(),
  session_id text not null,
  agent_name text not null,
  tool_name text not null,
  risk_level risk_level not null,
  input jsonb not null,
  summary text not null,
  original_user_text text not null default '',
  -- Full Anthropic message history up to and including the assistant turn
  -- that requested this tool call. Lets the orchestrator resume the exact
  -- same multi-step tool-use loop after the user confirms/cancels, rather
  -- than losing everything computed so far in a multi-step request (e.g.
  -- "research 10 leads, then email the hot ones" pausing only at the send).
  conversation_state jsonb not null default '[]',
  status confirmation_status not null default 'PENDING',
  created_at timestamptz not null default now(),
  expires_at timestamptz not null default (now() + interval '15 minutes'),
  resolved_at timestamptz
);

create index pending_confirmations_status_idx on pending_confirmations (status, expires_at);
