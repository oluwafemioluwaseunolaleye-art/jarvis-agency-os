# Architecture

## Design principles

1. **JARVIS orchestrates; it never acts directly.** The orchestrator (`src/core/jarvis/orchestrator.ts`)
   has no knowledge of what a "lead" or an "email" is. It only knows how to: ask Claude what to do
   next, resolve which registered tool/agent that maps to, check a risk level, execute, log, and
   feed the real result back. All domain logic lives in tools and agents.
2. **Single-stage tool selection.** Claude sees the full flattened tool list (from
   `ToolRegistry.toAnthropicToolDefs()`) in one `messages.create` call. Each tool is owned by exactly
   one agent (`AgentRegistry.findByTool`). There is no separate "classify intent, then pick a tool"
   LLM call — the tool schema *is* the intent classifier, which is what Anthropic's tool-use API is
   designed for.
3. **The LLM never computes a lead's score.** `research_website` returns raw signals (booking system
   detected, chat widget detected, social links, etc.). `create_lead` calls `scoreLead()` — a pure,
   deterministic function — itself. Any `lead_score`/`lead_temperature`-shaped fields the model might
   pass are simply not part of `create_lead`'s input schema, so they're ignored. This is the one
   number the whole pipeline depends on, so it can never be fabricated or drift between runs.
4. **Stub agents are real, runnable code, not comments.** Each of the seven not-yet-implemented
   agents registers one real tool (via `src/agents/stubTool.ts`) whose `execute()` returns an honest
   "not implemented yet" failure. This exercises the full orchestration/logging/permission path
   today, and lets Claude correctly route a matching request to the right agent instead of
   hallucinating a workaround.
5. **Placeholder tools depend on an interface, never a concrete SDK.** `src/integrations/mcp/types.ts`
   defines `McpAdapter`. Every tool that needs Gmail/Google Calendar/ManyChat/Vapi/Make depends on an
   `McpAdapter`, and every adapter registered today is a `NotConfiguredMcpAdapter` that always fails
   with a specific, actionable message. Connecting a real integration later means writing one new
   `McpAdapter` implementation and swapping the registration — zero tool code changes.
6. **Tests run with zero live credentials.** The Anthropic client and every database repository are
   injected behind an interface (`AnthropicClient`, `Repositories`). `src/database/fakes/` and
   `tests/helpers/fakeAnthropicClient.ts` provide in-memory/scripted implementations used throughout
   the test suite.

## Request flow

```
JarvisRequest { sessionId, text }
        │
        ▼
handleNewRequest()                 — appends the user's message to short-term memory + conversations
        │
        ▼
runToolLoop()  ◄──────────────────────────────────────┐
        │  1. build system prompt from AgentRegistry    │
        │  2. anthropic.createMessage(system, messages,  │  (repeats — see below)
        │     tools) — tool_choice forces at most one     │
        │     tool_use block per turn                     │
        │  3a. no tool_use → Claude's text is the final   │
        │      answer. Done.                              │
        │  3b. tool_use → resolve (tool, agent) via        │
        │      ToolRegistry / AgentRegistry.findByTool     │
        │  4. permissionPolicy.requiresConfirmation(tool)? │
        │       │                                          │
        │      YES → persist a pending confirmation        │
        │            (see below), return NEEDS_CONFIRMATION│
        │            WITHOUT executing. Loop ends here.     │
        │       │                                          │
        │      NO  → runToolWithLogging() executes it,     │
        │            appends the REAL tool_result to the   │
        │            message list, go to step 2 ───────────┘
        ▼
JarvisResponse { status, message, pendingConfirmation? }
```

A single user request can therefore involve many sequential tool calls — e.g. "find 10 barbershops"
requires one `search_businesses` call plus up to 10 pairs of `research_website`/`create_lead` calls,
each one a full loop iteration, each one logged individually. The loop is bounded
(`maxToolCallsPerRequest`, default 40) so a confused model can't run away at the user's expense; if
the budget is exhausted, JARVIS says so honestly instead of pretending it finished.

Claude's final text response is what gets shown to the user. It is grounded in the real
`tool_result` blocks fed back to it during the loop (never invented), and the system prompt
(`src/core/jarvis/systemPrompt.ts`) explicitly instructs Claude to never claim success unless a
`tool_result` said so, and to state failures plainly.

## Confirmation pause/resume

A HIGH-risk tool call pauses the loop rather than executing. The full Anthropic message history up
to and including the assistant turn that requested the tool call is persisted alongside the pending
confirmation (`pending_confirmations.conversation_state`, jsonb). This is what lets a multi-step
request resume exactly where it left off:

```
POST /api/jarvis { sessionId, text: "research 5 leads, then email the hot ones" }
  → JARVIS runs several tool calls (research_website × 5, create_lead × 5) — all LOW risk, no pause
  → Claude tries send_email for the first HOT lead → HIGH risk → loop pauses
  → response: { status: "NEEDS_CONFIRMATION", pendingConfirmation: { token, summary, riskLevel } }

POST /api/jarvis { sessionId, confirmationToken: token, confirmed: true }
  → ConfirmationManager resolves the token (checked against its TTL, single-use)
  → the tool executes for real, logged like any other tool call
  → the tool_result is appended to the SAVED conversation_state
  → the loop resumes from exactly that point — Claude can continue (e.g. move on to the next hot
    lead, or wrap up with a final summary)
```

Declining (`confirmed: false`) short-circuits: JARVIS reports the cancellation directly without
calling Claude again, so a "no" is always cheap and predictable.

This is why pending confirmations live in Postgres rather than an in-process `Map` — the API is
stateless, and a follow-up request may land on a different process (or after a restart) than the one
that created the pending confirmation.

## Memory — three distinct layers

| Layer | Where | Bounding |
|---|---|---|
| **SHORT_TERM_CONTEXT** | In-process (`ShortTermStore`), per `sessionId` | Capped at 20 messages; oldest dropped. Lost on restart by design — it's "this conversation," not a durable record. |
| **LONG_TERM_MEMORY** | `memory` table (`LongTermMemory`) | Always scope-qualified (`GLOBAL` / `CLIENT` / `LEAD` + `scopeId`) — there is no "recall everything" API. Capped at 500 rows per scope; upserts on `(scope, scope_id, key)` so repeated facts don't accumulate duplicates. |
| **TASK_HISTORY** | `tasks` table (`TaskHistory`) | Always filtered by `leadId`/`clientId` and limited (default 50) — never an unbounded dump. |

All three are composed into one `MemoryStore` facade (`src/core/memory/memoryStore.ts`) that the
orchestrator and tools depend on.

## Logging

Every tool execution — whether triggered by the orchestrator's loop, a confirmation resume, or the
API's direct `/api/agents` invocation route — goes through `runToolWithLogging()`
(`src/core/jarvis/runTool.ts`), which:

1. Inserts an `agent_runs` row (`RUNNING`) before calling `tool.execute()`.
2. Records an `tool_runs` row with the tool name, risk level, input, output, success, error, and
   duration in milliseconds.
3. Updates the `agent_runs` row to `SUCCEEDED`/`FAILED` with the error message if any.
4. Emits a structured console log line via `ConsoleLogger`.

If `tool.execute()` throws instead of returning `{ success: false, error }`, the same logging happens
— the orchestrator never lets an exception silently disappear or get reported as success.

## Why Express, Zod, and cheerio (and not more)

- **Express** — 7 REST routes plus auth middleware is materially clearer with a router than
  hand-rolled `http` dispatch, and it's the most widely understood choice for this shape of API.
- **Zod** — one schema validates config at startup (fail fast, name every missing variable) and the
  same pattern validates every API route's request body — avoids hand-rolled nested-optional
  validation across a dozen endpoints/tools.
- **cheerio** — `research_website` needs real static-HTML parsing (script/iframe/anchor tags) to
  detect booking/chat widgets and social links without a paid API. No headless browser is needed
  since these widgets embed a recognizable tag before any client-side JS executes.
- **Deliberately excluded:** axios/uuid (Node's native `fetch`/`crypto.randomUUID` suffice),
  pino/winston (the console logger is ~40 lines), commander/inquirer (native
  `node:readline/promises` is enough for the REPL), supertest (tests bind `app.listen(0)` and use
  native `fetch`).
