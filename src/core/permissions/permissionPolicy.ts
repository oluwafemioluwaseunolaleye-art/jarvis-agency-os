import type { Tool } from "../../tools/registry/types.js";
import type { PermissionPolicy } from "./types.js";

// SAFETY: this is the entire gate. Any tool with riskLevel "HIGH" MUST be
// confirmed by the user before it executes — see the orchestrator's dispatch
// step. Sending cold emails/DMs, making phone calls, and booking calendar
// events (which commit real time and likely notify an external party) are
// all HIGH. See TOOLS.md for the full risk-level table and rationale.
export class DefaultPermissionPolicy implements PermissionPolicy {
  requiresConfirmation(tool: Tool): boolean {
    return tool.riskLevel === "HIGH";
  }
}
