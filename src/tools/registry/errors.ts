// Thrown by placeholder tools instead of faking success. Every message names
// the exact env vars/integration required so the failure is immediately
// actionable — see TOOLS.md for the full list per tool.
export class NotConfiguredError extends Error {
  constructor(toolName: string, requirement: string) {
    super(`"${toolName}" is not configured yet. ${requirement}`);
    this.name = "NotConfiguredError";
  }
}

// Thrown by stub agents/tools (lead-qualification, outreach, sales,
// onboarding, support, monitoring, executive) — architecture-only in this
// foundation release.
export class NotImplementedError extends Error {
  constructor(agentName: string) {
    super(`The "${agentName}" agent is architecture-only in this foundation release and is not implemented yet.`);
    this.name = "NotImplementedError";
  }
}
