# Setup

## 1. Prerequisites

- Node.js ≥ 18
- A Supabase project (or any Postgres instance you control)
- An Anthropic API key

## 2. Install

```bash
npm install
cp .env.example .env
```

## 3. Database (Supabase)

1. Create a project at [supabase.com](https://supabase.com) (or use an existing Postgres instance).
2. Open the SQL editor (or connect with `psql`) and run the full contents of
   [`database/migrations/001_init.sql`](database/migrations/001_init.sql). This creates every table
   JARVIS needs: `leads`, `clients`, `contacts`, `tasks`, `agent_runs`, `tool_runs`,
   `automation_errors`, `conversations`, `memory`, and `pending_confirmations`.
   ```bash
   psql "$DATABASE_URL" -f database/migrations/001_init.sql
   ```
3. From your Supabase project settings, copy:
   - **Project URL** → `SUPABASE_URL`
   - **anon/public key** → `SUPABASE_ANON_KEY` (optional in this foundation — nothing currently uses
     it, but it's there for a future client-facing surface)
   - **service_role key** → `SUPABASE_SERVICE_ROLE_KEY` — **required**. JARVIS runs entirely
     server-side and uses this key to bypass Row Level Security. Never expose this key to a browser
     or any client-side code.
4. Row Level Security: the migration does not enable RLS policies, since every access in this
   foundation goes through the service-role key server-side. If you later add a client-facing
   surface that talks to Supabase directly (not through JARVIS), enable and configure RLS on the
   relevant tables first.

## 4. Anthropic

1. Get an API key from the [Anthropic Console](https://console.anthropic.com/).
2. Set `ANTHROPIC_API_KEY` in `.env`.
3. `ANTHROPIC_MODEL` defaults to a Claude Sonnet 5 model — override if you want a different one.

At this point `npm run jarvis` will start and can research real websites and save real leads —
`SUPABASE_URL`/`SUPABASE_SERVICE_ROLE_KEY`/`ANTHROPIC_API_KEY` are the only three variables required
to get a working system.

## 5. Optional integrations

Each of these unlocks exactly one placeholder tool (see [TOOLS.md](TOOLS.md)). None are required to
run JARVIS; each stays cleanly disabled (with a specific error explaining what's missing) until
configured. **None of these integrations have been built or tested against a real account in this
repository** — connecting them means writing the corresponding `McpAdapter` implementation (see
`src/integrations/mcp/`), not just filling in the env vars.

| Integration | Env vars | Unlocks |
|---|---|---|
| Google Places (or Yelp) | `GOOGLE_PLACES_API_KEY` | `search_businesses` |
| Gmail | `GMAIL_CLIENT_ID`, `GMAIL_CLIENT_SECRET`, `GMAIL_REFRESH_TOKEN` | `send_email`, `read_email` |
| Google Calendar | `GOOGLE_CALENDAR_CLIENT_ID`, `GOOGLE_CALENDAR_CLIENT_SECRET`, `GOOGLE_CALENDAR_REFRESH_TOKEN` | `create_calendar_event`, `check_calendar` |
| ManyChat | `MANYCHAT_API_KEY` | `send_instagram_message` |
| Vapi | `VAPI_API_KEY` | `make_phone_call` |
| Make.com | `MAKE_API_URL`, `MAKE_API_KEY` | `check_automation` |
| Generic MCP server | `MCP_SERVER_URL` | Whatever adapters you point it at — see [README §11](README.md#11-connecting-mcp) |

## 6. HTTP API (optional)

Only needed if another system will call JARVIS over HTTP instead of using the terminal.

1. Generate a strong random string for `JARVIS_API_KEY` in `.env`. **If this is unset, the API
   refuses every request** rather than running open.
2. `PORT` defaults to `3000`.
3. Start it: `npm run api`.
4. Every request needs `Authorization: Bearer <JARVIS_API_KEY>` except `GET /health`.

## 7. Running JARVIS

```bash
npm run jarvis     # interactive terminal REPL
npm run api        # HTTP API server
npm test           # test suite (no credentials needed)
npm run typecheck  # tsc --noEmit
npm run build      # compile to dist/
```

## 8. Troubleshooting

- **"JARVIS configuration is invalid"** — `src/config/index.ts` lists exactly which required env
  vars are missing/invalid. Fix `.env` and retry; nothing starts with a guessed default.
- **A tool says "not configured yet"** — expected for any integration you haven't connected. The
  message names the exact env vars needed; see the table in [§5](#5-optional-integrations).
- **"JARVIS_API_KEY is not configured on the server"** (API, 500) — set `JARVIS_API_KEY` in `.env`
  and restart `npm run api`. This is deliberate: the API never runs open by accident.
