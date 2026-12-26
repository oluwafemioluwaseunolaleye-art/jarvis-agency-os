# Tools

A **tool** is the unit of capability JARVIS can call — see `src/tools/registry/types.ts` for the
`Tool` interface. Every tool is owned by exactly one agent (`ownerAgent`), has a `riskLevel` that
determines whether it needs user confirmation (see [ARCHITECTURE.md](ARCHITECTURE.md)), and either
does something real or fails with a specific, actionable error. Nothing here is faked.

## Risk levels and confirmation

`DefaultPermissionPolicy` (`src/core/permissions/permissionPolicy.ts`) requires confirmation for
`riskLevel: "HIGH"` only. Assignment, matching the project's safety requirements:

| Risk | Meaning | Tools |
|---|---|---|
| **HIGH** | Externally visible and/or hard to reverse — always confirmed first | `send_email`, `send_instagram_message`, `make_phone_call`, `create_calendar_event` |
| **LOW / MEDIUM** | Internal, reversible, or read-only — runs immediately | everything else below |

When a future tool deletes records, charges a customer, deploys code, or changes a production
automation, it must be `HIGH` by this same rule.

## Real tools (Lead Research Agent)

| Tool | What it does | Status |
|---|---|---|
| `research_website` | Fetches a URL and parses static HTML for booking widgets (Calendly, Acuity, Square, Booksy, Vagaro, Setmore, Schedulicity, Fresha, Mindbody), chat widgets (Intercom, Drift, Tawk.to, Tidio, Crisp, LiveChat, Zendesk), Instagram/Facebook links, phone/email, and evidence-based problems (no HTTPS, no mobile viewport, missing title, stale copyright, no booking method, no social links). | **REAL** — plain HTTP fetch, no API key needed. Public websites only: local, private-network and cloud-metadata addresses are refused, including after a redirect. |
| `search_leads` | Search saved leads by city/industry/temperature/status, sorted by score. | **REAL** — Supabase-backed. |
| `get_lead` | Fetch a single lead by id. | **REAL** |
| `create_lead` | Save a researched business as a lead. Computes `lead_score`/`lead_temperature` server-side (see `src/tools/leads/scoring.ts`) and merges into an existing lead on duplicate (see `src/tools/leads/duplicate.ts`) rather than erroring or double-inserting. | **REAL** |
| `update_lead` | Patch fields (e.g. `status`) on an existing lead by id. Does not recompute score — call `create_lead` again to rescore. | **REAL** |
| `search_businesses` | Find businesses by city/industry (e.g. "barbershops in Winnipeg"). | **PLACEHOLDER** — needs `GOOGLE_PLACES_API_KEY` (Google Places API) or an equivalent business-directory integration. Not connected. |

### Lead scoring

`scoreLead()` (`src/tools/leads/scoring.ts`) is pure and deterministic, 0–100:

| Signal | Max points |
|---|---|
| Reachability (website + Instagram + phone/email) | 15 |
| Booking opportunity (inverse of how modern their current booking is: NONE=30, PHONE_ONLY=20, BASIC_FORM=15, THIRD_PARTY_WIDGET=10, MODERN=0) | 30 |
| Chat automation opportunity (no chat=20, human chat only=10, AI chat already=0) | 20 |
| Instagram DM automation opportunity (has IG but no DM automation=15) | 15 |
| Service-industry fit (barbershop, salon, spa, dental, fitness studio, etc.) | 10 |
| Evidence-backed problems found (+2 each, capped) | 10 |

**Thresholds:** HOT ≥ 70, WARM 40–69, COLD < 40. The full breakdown is stored into `research_notes`
for auditability.

### Duplicate detection

`computeDedupeKey()` (`src/tools/leads/duplicate.ts`) picks, in priority order: normalized website
domain (`web:acmebarbers.com`) → normalized phone, last 10 digits (`phone:2045551234`) → normalized
`name|city` (`namecity:joes barbershop|winnipeg`) — the weakest signal, used only when neither of the
above is available (a known false-negative risk for name-only leads). `create_lead` looks up by this
key first; on a match it merges new information into the existing lead rather than creating a
duplicate row. `leads.dedupe_key` has a unique index as a last line of defense against races.

## Real tools (Client Onboarding — data only)

| Tool | What it does | Status |
|---|---|---|
| `get_client` | Fetch a client by id. | **REAL** |
| `create_client` | Create a client record. Does **not** run any onboarding workflow (contract, welcome sequence, task creation) — that's `onboard_client`, below. | **REAL** |

## Placeholder tools (architecture-only agents)

Every tool below depends on an `McpAdapter` (`src/integrations/mcp/types.ts`) and today always fails
with a `NotConfiguredError` naming the exact environment variables needed. See
[README §11](README.md#11-connecting-mcp) for how to connect a real integration.

| Tool | Owner agent | Risk | Needs |
|---|---|---|---|
| `send_email` | outreach | **HIGH** | `GMAIL_CLIENT_ID`, `GMAIL_CLIENT_SECRET`, `GMAIL_REFRESH_TOKEN` |
| `read_email` | sales | LOW | same as above |
| `send_instagram_message` | outreach | **HIGH** | `MANYCHAT_API_KEY` |
| `create_calendar_event` | sales | **HIGH** | `GOOGLE_CALENDAR_CLIENT_ID`, `GOOGLE_CALENDAR_CLIENT_SECRET`, `GOOGLE_CALENDAR_REFRESH_TOKEN` |
| `check_calendar` | sales | LOW | same as above |
| `make_phone_call` | sales | **HIGH** | `VAPI_API_KEY` |
| `check_automation` | monitoring | LOW | `MAKE_API_URL`, `MAKE_API_KEY` |

## Stub-agent symbolic tools

Each architecture-only agent also owns exactly one symbolic tool representing its full (not yet
built) workflow. Calling it always returns an honest `NotImplementedError`. See
[AGENTS.md](AGENTS.md).

`qualify_lead` · `run_outreach_sequence` · `create_sales_proposal` · `onboard_client` ·
`handle_support_request` · `investigate_automation_error` · `generate_executive_report`

## API endpoints

All routes except `GET /health` require `Authorization: Bearer <JARVIS_API_KEY>`. If
`JARVIS_API_KEY` isn't set, the API refuses every request (deny-by-default).

| Method & path | Purpose |
|---|---|
| `GET /health` | Unauthenticated liveness check. |
| `POST /api/jarvis` | Main orchestration entrypoint. `{ sessionId, text }` for a new request, or `{ sessionId, confirmationToken, confirmed }` to resolve a pending confirmation. Same response shape as the CLI. |
| `GET /api/agents` | List every registered agent and its status/tools. |
| `POST /api/agents` | Directly invoke one tool by `{ agentName, toolName, input, sessionId }`, bypassing natural-language routing. **Refuses (403) any HIGH-risk tool** — those must go through `POST /api/jarvis`'s confirmation flow; direct invocation can never be used to bypass it. |
| `GET /api/leads` | Search leads — query params `city`, `industry`, `temperature`, `status`, `limit`. |
| `POST /api/leads` | Create/merge a lead directly (same scoring/dedupe logic as `create_lead`). |
| `GET /api/leads/:id` | Fetch a single lead. |
| `GET /api/tasks` | List tasks — query params `status`, `relatedLeadId`, `relatedClientId`, `limit`. |
| `GET /api/agent-runs` | List agent execution log entries — query params `sessionId`, `limit`. |
