# Agents

An **agent** is a named capability grouping — see `src/agents/types.ts` for the `Agent` interface.
An agent doesn't contain logic itself; it owns a set of tools (registered in `ToolRegistry`) and
contributes a fragment to the orchestrator's system prompt so Claude knows what it's for and what
state it's in.

```ts
interface Agent {
  name: string;               // kebab-case, unique
  description: string;
  status: "IMPLEMENTED" | "STUB";
  toolNames: string[];        // must all be registered in ToolRegistry
  systemPromptFragment: string;
}
```

## Roster

| Agent | Status | Owns |
|---|---|---|
| **lead-research** | **IMPLEMENTED** | `search_businesses` (placeholder), `research_website` (real), `search_leads`, `get_lead`, `create_lead`, `update_lead` (real) |
| lead-qualification | STUB | `qualify_lead` |
| outreach | STUB | `run_outreach_sequence`, `send_email` (placeholder, HIGH risk), `send_instagram_message` (placeholder, HIGH risk) |
| sales | STUB | `create_sales_proposal`, `read_email` (placeholder), `create_calendar_event` (placeholder, HIGH risk), `check_calendar` (placeholder), `make_phone_call` (placeholder, HIGH risk) |
| onboarding | STUB | `onboard_client`, `get_client` (real), `create_client` (real) |
| support | STUB | `handle_support_request` |
| monitoring | STUB | `investigate_automation_error`, `check_automation` (placeholder) |
| executive | STUB | `generate_executive_report` |

"STUB" means the agent's higher-level workflow is architecture-only: it owns exactly one symbolic
tool (via `src/agents/stubTool.ts`) whose `execute()` always returns an honest
`NotImplementedError`. Some stub agents additionally own real or placeholder lower-level tools (e.g.
`onboarding` owns real `get_client`/`create_client` even though the full onboarding *workflow* isn't
built) — see [TOOLS.md](TOOLS.md) for exactly which.

## Lead Research Agent

The only fully-implemented agent. Given a business (a URL, or eventually a city+industry once
`search_businesses` is connected), it:

1. Fetches and analyzes the website (`research_website` — real, no API key needed).
2. Saves it as a lead (`create_lead`), which computes `lead_score`/`lead_temperature` server-side
   and merges into an existing lead if a duplicate is detected.
3. Can search/update previously saved leads (`search_leads`, `get_lead`, `update_lead`).

See `src/agents/lead-research/agent.ts` and [TOOLS.md](TOOLS.md) for the scoring formula and
duplicate-detection strategy.

## Adding a new agent

1. Create `src/agents/<name>/agent.ts`.
2. If it's a new capability that isn't ready to be fully built, use the stub pattern:
   ```ts
   import { createStubTool } from "../stubTool.js";
   const myTool = createStubTool({ name: "my_symbolic_tool", description: "...", ownerAgent: "my-agent" });
   ```
3. Define the `Agent` object (`status: "STUB"` or `"IMPLEMENTED"`, `toolNames`, a
   `systemPromptFragment` telling Claude what's real vs. not).
4. Export `registerMyAgent(toolRegistry: ToolRegistry, agentRegistry: AgentRegistry, ...extraDeps): void`
   that registers every tool the agent owns, then registers the agent itself.
5. Call it from `src/bootstrap.ts` (both the CLI and the API use this single wiring point).
6. Add tests: at minimum, confirm the agent's tools are all owned correctly
   (`tests/agents/agentRegistry.test.ts` already asserts every registered tool has exactly one
   owner) and that any stub tool honestly reports not-implemented.
7. Update this file and [TOOLS.md](TOOLS.md).

## Promoting a stub agent to fully implemented

1. Replace the stub tool's `execute()` (or add new real tools) with real logic — ideally
   Supabase-backed via the `Repositories` interface, or backed by a real `McpAdapter` once one exists
   for the relevant external service.
2. Change `status: "STUB"` to `"IMPLEMENTED"` and rewrite `systemPromptFragment` to describe what it
   can now actually do.
3. Update the risk level of any newly-real tool honestly (see [TOOLS.md](TOOLS.md)'s risk table) —
   don't leave a now-real, externally-visible action at LOW risk.
4. Add tests exercising the real behavior with the in-memory repository fakes.
