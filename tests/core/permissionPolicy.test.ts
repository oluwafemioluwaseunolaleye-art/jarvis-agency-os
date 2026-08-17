import { describe, expect, it } from "vitest";
import { DefaultPermissionPolicy } from "../../src/core/permissions/permissionPolicy.js";
import type { Tool } from "../../src/tools/registry/types.js";

function toolWithRisk(riskLevel: Tool["riskLevel"]): Tool {
  return {
    name: "t",
    description: "t",
    riskLevel,
    ownerAgent: "test",
    inputSchema: { type: "object", properties: {} },
    async execute() {
      return { success: true };
    },
  };
}

describe("DefaultPermissionPolicy", () => {
  const policy = new DefaultPermissionPolicy();

  it("requires confirmation only for HIGH risk tools", () => {
    expect(policy.requiresConfirmation(toolWithRisk("HIGH"))).toBe(true);
    expect(policy.requiresConfirmation(toolWithRisk("MEDIUM"))).toBe(false);
    expect(policy.requiresConfirmation(toolWithRisk("LOW"))).toBe(false);
  });
});
