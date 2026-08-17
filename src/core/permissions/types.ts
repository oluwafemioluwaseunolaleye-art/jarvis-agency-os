import type { Tool } from "../../tools/registry/types.js";

export interface PermissionPolicy {
  requiresConfirmation(tool: Tool): boolean;
}
