// Generic adapter interface so placeholder tools (email, calendar,
// messaging, voice, automation monitoring) depend on THIS interface, never
// on a concrete SDK or MCP client library directly. When a real MCP server
// (or direct API integration) is wired up later for e.g. Gmail, only a new
// class implementing McpAdapter needs to be written and registered — no
// tool code changes. No real MCP servers or credentials are invented here.
export interface McpAdapter {
  readonly name: string;
  isConfigured(): boolean;
  /** Human-readable explanation of what's needed to configure this adapter. */
  configurationHint(): string;
  call<TInput, TOutput>(capability: string, input: TInput): Promise<TOutput>;
}
