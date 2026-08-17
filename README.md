# JARVIS — AI Agency Operating System

JARVIS is a command/API-driven operating system for running an AI automation agency. It is **not** a
dashboard or a web UI — it's an orchestrator you talk to (in a terminal, or over a small HTTP API)
that understands a request, picks the right agent/tool, executes it, and reports back honestly.

```
YOU:    Research example.com and save it as a lead.
JARVIS: Understood. Researching example.com...
JARVIS: Saved as a lead. Score: 78/100 (HOT). No online booking detected, no website chat — strong
        automation opportunity.
```

This repository is the **foundation**: the orchestrator, the tool/agent/permission/memory
architecture, a fully-working **Lead Research Agent**, and architecture-only stubs for seven more
agents. See [ARCHITECTURE.md](ARCHITECTURE.md), [TOOLS.md](TOOLS.md), [AGENTS.md](AGENTS.md), and
[SETUP.md](SETUP.md) for deeper dives on each area.

## 1. What JARVIS is

- **An orchestrator, not a monolith.** JARVIS itself does not research businesses, send emails, or
  book calendars. It understands your request (via Claude's tool-use API), selects one registered
  tool at a time, executes it, and reports the real result. Multi-step requests (e.g. "research 10
  barbershops") are handled by JARVIS calling several tools in sequence within one request.
- **Honest by construction.** Every tool either does something real or fails with a specific,
  actionable error (e.g. "Gmail isn't connected — set GMAIL_CLIENT_ID/..."). Nothing is faked.
- **Safety-gated.** High-impact actions (sending emails/DMs, phone calls, booking calendar events,
  and — once added — deleting records or charging customers) always require your explicit
  confirmation before they run. See [§14](#14-confirmation-system).
- **Modular.** Adding a new tool or a new agent never requires touching the orchestrator itself.

## 2. Architecture

```
USER
 │
 ▼
JARVIS ORCHESTRATOR  (src/core/jarvis/orchestrator.ts)
 │  - understands the request (Claude tool-use)
 │  - selects a tool (each tool is owned by exactly one agent)
 │  - checks the tool's risk level (src/core/permissions/)
 │  - executes it, or pauses for your confirmation first
 │  - logs everything (agent_runs / tool_runs tables)
 │  - updates memory (short-term / long-term / task history)
 ▼
CONCISE RESULT reported back to you
```

Full detail — including the exact request/response flow, the confirmation pause/resume mechanism,
and why the LLM never computes a lead's score itself — is in [ARCHITECTURE.md](ARCHITECTURE.md).

## 3. Folder structure

```
src/
  core/
    jarvis/         orchestrator, system prompt, Anthropic client wrapper
    memory/         short-term context, long-term memory, task history
    planning/       TaskPlanner — lets agents leave durable follow-up tasks
    permissions/    risk policy + confirmation manager
  agents/           one folder per agent — lead-research is fully implemented,
                    the other 7 are architecture-only (see AGENTS.md)
  tools/            one Tool per capability, grouped by domain (leads, search,
                    email, calendar, messaging, voice, automation, clients)
  integrations/
    supabase/       real repository implementations
    mcp/            generic adapter interface + NotConfiguredMcpAdapter
    make/           thin Make.com REST client (not yet connected)
  api/              Express app: routes, auth middleware, error handler
  database/         repository interfaces + in-memory fakes (used by tests)
  config/           env loading/validation (zod)
  logging/          tiny structured console logger
  cli/              the `npm run jarvis` REPL
  bootstrap.ts      wires everything together — used by both the CLI and the API
database/
  migrations/001_init.sql   the full Postgres/Supabase schema
tests/              vitest suite — mirrors the src/ structure, zero live credentials needed
```

## 4. Installation

Requires Node.js ≥ 18.

```bash
npm install
cp .env.example .env
```

Fill in `.env` — see [§5](#5-environment-variables) and [SETUP.md](SETUP.md).

## 5. Environment variables

See [.env.example](.env.example) for the full list with inline documentation. Required for JARVIS
to start at all:

| Variable | Why |
|---|---|
| `ANTHROPIC_API_KEY` | JARVIS cannot understand a request without Claude. |
| `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY` | JARVIS cannot persist leads/clients/logs without a database. |

Everything else (`GOOGLE_PLACES_API_KEY`, `GMAIL_*`, `GOOGLE_CALENDAR_*`, `MANYCHAT_API_KEY`,
`VAPI_API_KEY`, `MAKE_API_*`, `MCP_SERVER_URL`, `JARVIS_API_KEY`) is optional — its absence just
means the corresponding tool/route stays disabled and explains itself clearly when called. JARVIS
never invents a default for a missing credential; `src/config/index.ts` validates required
variables at startup and refuses to boot with a clear list of what's missing.

## 6. Database setup

1. Create a Supabase project (or any Postgres instance).
2. Run `database/migrations/001_init.sql` against it (Supabase SQL editor, or `psql`).
3. Put the project URL and service-role key into `.env`.

Full detail (including what each table is for, and how the RLS/service-role model works here) is in
[SETUP.md](SETUP.md).

## 7. Running JARVIS

```bash
npm run jarvis
```

Starts an interactive terminal REPL. Type a request; if it needs a high-risk action, JARVIS will
show you what it wants to do and wait for `yes`/`no` before proceeding.

To run the HTTP API instead (for another system to call JARVIS programmatically):

```bash
npm run api
```

See [TOOLS.md](TOOLS.md) for the API endpoints, or below.

## 8. Running tests

```bash
npm test
```

The entire suite runs with **zero live credentials** — every external dependency (the Anthropic
client, the database) is injected behind an interface, and tests use fakes/in-memory
implementations (`src/database/fakes/`, `tests/helpers/fakeAnthropicClient.ts`).

```bash
npm run typecheck   # tsc --noEmit
npm run build        # compiles to dist/
```

## 9. Adding a new agent

1. Create `src/agents/<name>/agent.ts`.
2. Define an `Agent` object: `{ name, description, status: "IMPLEMENTED" | "STUB", toolNames, systemPromptFragment }`.
3. Export `registerXAgent(toolRegistry, agentRegistry, ...anyExtraDeps)` that registers the agent's
   tools into `toolRegistry` and the agent itself into `agentRegistry`.
4. Call your new `registerXAgent` from `src/bootstrap.ts`.
5. If the agent isn't fully built yet, give it exactly one symbolic tool via
   `src/agents/stubTool.ts`'s `createStubTool()` — see any of the 7 existing stub agents for the
   pattern. Never fabricate a working capability.

Full detail in [AGENTS.md](AGENTS.md).

## 10. Adding a new tool

1. Create the tool in the relevant `src/tools/<domain>/` folder, implementing the `Tool` interface
   from `src/tools/registry/types.ts` (`name`, `description`, `inputSchema`, `riskLevel`,
   `ownerAgent`, `execute`).
2. Set `riskLevel: "HIGH"` if the action is externally visible or hard to reverse (sending a
   message, booking a calendar event, deleting a record, charging money, deploying) — this is what
   gates it behind user confirmation. Otherwise `"LOW"`/`"MEDIUM"`.
3. If it depends on an external service that isn't connected yet, depend on an `McpAdapter` (see
   `src/integrations/mcp/types.ts`) and throw/return `NotConfiguredError` — never fake success.
4. Register it inside the owning agent's `registerXAgent` function.

Full detail in [TOOLS.md](TOOLS.md).

## 11. Connecting MCP

`src/integrations/mcp/` defines a generic `McpAdapter` interface. Every placeholder tool
(email/calendar/messaging/voice/automation-monitoring) depends on an `McpAdapter`, never on a
concrete SDK. Today, `src/integrations/mcp/registry.ts` registers a `NotConfiguredMcpAdapter` for
each integration (gmail, googleCalendar, manychat, vapi, make) — every call fails with a clear
message naming the missing env vars. To connect a real MCP server: implement `McpAdapter` for it and
swap the registration in `createDefaultMcpAdapterRegistry()`. No tool code changes. No MCP servers
or credentials are invented in this repository — `MCP_SERVER_URL` in `.env` is a placeholder for you
to point at a real server once one exists.

## 12. Connecting Make

`src/integrations/make/makeClient.ts` is a thin, intentionally-unimplemented REST wrapper for the
Make.com API — a place to add real HTTP calls once `MAKE_API_URL`/`MAKE_API_KEY` are set. The
`check_automation` tool (owned by the Automation Monitoring agent) is the first consumer; it's
currently wired to the generic `"make"` `McpAdapter`, which is also not-configured by default.

## 13. Security model

- **Deny-by-default API auth.** If `JARVIS_API_KEY` isn't set, the HTTP API refuses every request
  (500, not open) rather than running unauthenticated.
- **No fabricated integrations.** Every unconnected external service fails loudly and specifically.
- **No unbounded memory.** Long-term memory is always scope-qualified (`GLOBAL`/`CLIENT`/`LEAD`) and
  capped per scope — there is no "recall everything" API. See [ARCHITECTURE.md](ARCHITECTURE.md).
- **Every action is logged.** `agent_runs`/`tool_runs` record who/what/when/success/duration/error
  for every tool execution, whether triggered via the CLI, the natural-language API, or the direct
  `/api/agents` invocation route.
- **Direct API invocation cannot bypass confirmation.** `POST /api/agents` refuses (403) to run any
  `HIGH`-risk tool directly — those must go through `POST /api/jarvis`'s confirmation flow.

## 14. Confirmation system

Any tool with `riskLevel: "HIGH"` is gated: the orchestrator asks Claude what to do, and when Claude
wants to call a HIGH-risk tool, JARVIS does **not** execute it. Instead it stores a pending
confirmation (in Postgres, with a TTL — default 15 minutes) and reports back what it wants to do and
why, then waits.

```
JARVIS: I'd like to run "send_email" (HIGH risk — ...) with these arguments: {...}
        Reply "yes" to confirm or "no" to cancel.
YOU:    yes
JARVIS: <executes it, or reports honestly why it couldn't (e.g. Gmail not connected)>
```

Because the pending confirmation is persisted with the full in-progress conversation state, a
multi-step request (e.g. "research 10 leads, then email the hot ones") can pause mid-task at the
risky step and resume exactly where it left off once you respond — nothing already completed is
lost, and nothing risky runs without your explicit yes. This works identically whether you're using
the CLI or the stateless HTTP API. See [ARCHITECTURE.md](ARCHITECTURE.md) for the full sequence.

---

## License

Private/internal project — no license file included.
