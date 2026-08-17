import { describe, expect, it } from "vitest";
import { AgentRegistry, type Agent } from "../../src/agents/types.js";
import { buildFullAgentRegistry } from "../helpers/testSystem.js";

function makeAgent(overrides: Partial<Agent> = {}): Agent {
  return {
    name: "test-agent",
    description: "A test agent",
    status: "STUB",
    toolNames: ["test_tool"],
    systemPromptFragment: "",
    ...overrides,
  };
}

describe("AgentRegistry", () => {
  it("registers and retrieves agents by name", () => {
    const registry = new AgentRegistry();
    const agent = makeAgent();
    registry.register(agent);
    expect(registry.get("test-agent")).toBe(agent);
    expect(registry.list()).toEqual([agent]);
  });

  it("resolves the owning agent for a tool via findByTool", () => {
    const registry = new AgentRegistry();
    const agent = makeAgent({ toolNames: ["alpha_tool", "beta_tool"] });
    registry.register(agent);
    expect(registry.findByTool("alpha_tool")?.name).toBe("test-agent");
    expect(registry.findByTool("beta_tool")?.name).toBe("test-agent");
    expect(registry.findByTool("unknown_tool")).toBeUndefined();
  });

  it("rejects registering two agents with the same name", () => {
    const registry = new AgentRegistry();
    registry.register(makeAgent());
    expect(() => registry.register(makeAgent())).toThrow(/already registered/);
  });

  it("rejects two agents claiming ownership of the same tool", () => {
    const registry = new AgentRegistry();
    registry.register(makeAgent({ name: "agent-a", toolNames: ["shared_tool"] }));
    expect(() => registry.register(makeAgent({ name: "agent-b", toolNames: ["shared_tool"] }))).toThrow(/already owned/);
  });
});

describe("the full agent roster", () => {
  it("registers exactly one IMPLEMENTED agent (lead-research) and seven STUB agents", () => {
    const { agentRegistry } = buildFullAgentRegistry();
    const agents = agentRegistry.list();
    const implemented = agents.filter((a) => a.status === "IMPLEMENTED");
    const stubs = agents.filter((a) => a.status === "STUB");

    expect(implemented.map((a) => a.name)).toEqual(["lead-research"]);
    expect(stubs).toHaveLength(7);
  });

  it("every registered tool is owned by exactly one registered agent", () => {
    const { toolRegistry, agentRegistry } = buildFullAgentRegistry();
    for (const tool of toolRegistry.list()) {
      const owner = agentRegistry.findByTool(tool.name);
      expect(owner, `tool "${tool.name}" should have an owning agent`).toBeDefined();
      expect(owner!.toolNames).toContain(tool.name);
    }
  });

  it("every stub agent owns at least one tool", () => {
    const { agentRegistry } = buildFullAgentRegistry();
    const stubAgents = agentRegistry.list().filter((a) => a.status === "STUB");
    for (const agent of stubAgents) {
      expect(agent.toolNames.length, `agent "${agent.name}" should own at least one tool`).toBeGreaterThan(0);
    }
  });

  it.each(["qualify_lead", "run_outreach_sequence", "create_sales_proposal", "onboard_client", "handle_support_request", "investigate_automation_error", "generate_executive_report"])(
    "%s honestly reports not-implemented rather than fabricating a result",
    async (toolName) => {
      const { toolRegistry } = buildFullAgentRegistry();
      const tool = toolRegistry.get(toolName)!;
      const result = await tool.execute({}, {} as never);
      expect(result.success).toBe(false);
      expect(result.error).toMatch(/not implemented/i);
    },
  );
});
