import { describe, expect, it } from "vitest";
import { ToolRegistry } from "../../src/tools/registry/toolRegistry.js";
import type { Tool } from "../../src/tools/registry/types.js";

function makeTool(overrides: Partial<Tool> = {}): Tool {
  return {
    name: "test_tool",
    description: "A test tool",
    riskLevel: "LOW",
    ownerAgent: "test-agent",
    inputSchema: { type: "object", properties: { foo: { type: "string" } }, required: ["foo"] },
    async execute() {
      return { success: true, data: null };
    },
    ...overrides,
  };
}

describe("ToolRegistry", () => {
  it("registers and retrieves tools by name", () => {
    const registry = new ToolRegistry();
    const tool = makeTool();
    registry.register(tool);
    expect(registry.get("test_tool")).toBe(tool);
    expect(registry.list()).toEqual([tool]);
  });

  it("rejects duplicate tool names", () => {
    const registry = new ToolRegistry();
    registry.register(makeTool());
    expect(() => registry.register(makeTool())).toThrow(/Duplicate tool name/);
  });

  it("returns undefined for an unregistered tool", () => {
    const registry = new ToolRegistry();
    expect(registry.get("nope")).toBeUndefined();
  });

  it("converts registered tools into Anthropic tool definitions", () => {
    const registry = new ToolRegistry();
    registry.register(makeTool({ name: "alpha" }));
    registry.register(makeTool({ name: "beta", description: "Beta tool" }));

    const defs = registry.toAnthropicToolDefs();
    expect(defs).toHaveLength(2);
    expect(defs[0]).toEqual({
      name: "alpha",
      description: "A test tool",
      input_schema: { type: "object", properties: { foo: { type: "string" } }, required: ["foo"] },
    });
    expect(defs[1]!.name).toBe("beta");
  });
});
