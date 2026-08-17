import type { Agent } from "../../agents/types.js";
import type { Tool, ToolResult } from "../../tools/registry/types.js";
import type { Repositories } from "../../database/repositories.js";
import type { MemoryStore } from "../memory/types.js";
import type { Logger } from "../../logging/logger.js";

// Shared by the orchestrator's tool-use loop AND the API's direct
// agent/tool invocation route, so every tool execution — regardless of how
// it was triggered — is logged identically to agent_runs/tool_runs.
export async function runToolWithLogging(params: {
  agent: Agent;
  tool: Tool;
  input: unknown;
  sessionId: string;
  repos: Repositories;
  logger: Logger;
  memory: MemoryStore;
}): Promise<ToolResult> {
  const { agent, tool, input, sessionId, repos, logger, memory } = params;
  const agentRun = await repos.agentRuns.start({ sessionId, agentName: agent.name, userRequest: JSON.stringify(input) });
  const startedAt = Date.now();

  try {
    const result = await tool.execute(input, { requestId: agentRun.id, sessionId, memory, logger, repos });
    const durationMs = Date.now() - startedAt;
    await repos.toolRuns.record({
      agent_run_id: agentRun.id,
      tool_name: tool.name,
      risk_level: tool.riskLevel,
      input,
      output: result.data ?? null,
      success: result.success,
      error: result.error ?? null,
      duration_ms: durationMs,
    });
    await repos.agentRuns.finish(agentRun.id, { status: result.success ? "SUCCEEDED" : "FAILED", error: result.error });
    logger.info("tool executed", { sessionId, agent: agent.name, tool: tool.name, success: result.success, durationMs });
    return result;
  } catch (err) {
    const durationMs = Date.now() - startedAt;
    const error = err instanceof Error ? err.message : String(err);
    await repos.toolRuns.record({
      agent_run_id: agentRun.id,
      tool_name: tool.name,
      risk_level: tool.riskLevel,
      input,
      output: null,
      success: false,
      error,
      duration_ms: durationMs,
    });
    await repos.agentRuns.finish(agentRun.id, { status: "FAILED", error });
    logger.error("tool threw", { sessionId, agent: agent.name, tool: tool.name, error });
    return { success: false, error };
  }
}
