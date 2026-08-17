export type AgentStatus = "IMPLEMENTED" | "STUB";

export interface Agent {
  /** Unique, kebab-case, e.g. "lead-research". */
  name: string;
  description: string;
  status: AgentStatus;
  /** Tool names this agent owns — each must also be registered in ToolRegistry. */
  toolNames: string[];
  /** Appended into the orchestrator's system prompt when composing agent context. */
  systemPromptFragment: string;
}

export class AgentRegistry {
  private agents = new Map<string, Agent>();
  private toolOwner = new Map<string, string>();

  register(agent: Agent): void {
    if (this.agents.has(agent.name)) {
      throw new Error(`Duplicate agent name: "${agent.name}" is already registered.`);
    }
    this.agents.set(agent.name, agent);
    for (const toolName of agent.toolNames) {
      if (this.toolOwner.has(toolName)) {
        throw new Error(`Tool "${toolName}" is already owned by agent "${this.toolOwner.get(toolName)}".`);
      }
      this.toolOwner.set(toolName, agent.name);
    }
  }

  get(name: string): Agent | undefined {
    return this.agents.get(name);
  }

  list(): Agent[] {
    return [...this.agents.values()];
  }

  findByTool(toolName: string): Agent | undefined {
    const owner = this.toolOwner.get(toolName);
    return owner ? this.agents.get(owner) : undefined;
  }
}
