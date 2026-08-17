import type Anthropic from "@anthropic-ai/sdk";
import type { Agent } from "../../agents/types.js";
import type { Tool, ToolResult } from "../../tools/registry/types.js";
import { buildSystemPrompt } from "./systemPrompt.js";
import { runToolWithLogging } from "./runTool.js";
import type { JarvisRequest, JarvisResponse, OrchestratorDeps } from "./types.js";

// A single user request may require several sequential tool calls (e.g.
// "find 10 barbershops" -> search once, then research + save each one). This
// bounds how many tool calls the orchestrator will make before giving up,
// so a confused model can't loop forever at the user's expense.
const DEFAULT_MAX_TOOL_CALLS = 40;

export class JarvisOrchestrator {
  constructor(private readonly deps: OrchestratorDeps) {}

  async handleRequest(req: JarvisRequest): Promise<JarvisResponse> {
    if (req.confirmationToken) return this.handleConfirmation(req);
    return this.handleNewRequest(req);
  }

  private async handleNewRequest(req: JarvisRequest): Promise<JarvisResponse> {
    const { memory, repos } = this.deps;

    // Capture prior turns before appending this one so we don't duplicate it.
    const history = this.buildHistoryMessages(req.sessionId);
    memory.appendShortTerm(req.sessionId, { role: "user", content: req.text, timestamp: new Date() });
    await repos.conversations.append({ sessionId: req.sessionId, role: "user", content: req.text });

    const messages: Anthropic.MessageParam[] = [...history, { role: "user", content: req.text }];
    return this.runToolLoop(req.sessionId, messages, req.text);
  }

  private async handleConfirmation(req: JarvisRequest): Promise<JarvisResponse> {
    const { confirmations, toolRegistry, agentRegistry, logger } = this.deps;

    const pending = await confirmations.confirm(req.confirmationToken!, Boolean(req.confirmed));
    if (!pending) {
      return {
        status: "ERROR",
        message: "That confirmation has expired, was already resolved, or doesn't exist — please make the request again.",
      };
    }

    if (!req.confirmed) {
      const message = `Cancelled — I will not run "${pending.tool_name}" as described.`;
      await this.recordAssistantMessage(pending.session_id, message);
      return { status: "OK", message };
    }

    const tool = toolRegistry.get(pending.tool_name);
    const agent = agentRegistry.get(pending.agent_name);
    if (!tool || !agent) {
      logger.error("Confirmed tool/agent is no longer registered", { tool: pending.tool_name, agent: pending.agent_name });
      return { status: "ERROR", message: `Internal error: "${pending.tool_name}" is no longer available.` };
    }

    const toolResult = await this.runTool(agent, tool, pending.input, pending.session_id);
    const priorMessages = Array.isArray(pending.conversation_state) ? (pending.conversation_state as Anthropic.MessageParam[]) : [];
    const toolUseId = this.lastToolUseId(priorMessages);

    const messages: Anthropic.MessageParam[] = [
      ...priorMessages,
      {
        role: "user",
        content: [
          {
            type: "tool_result",
            tool_use_id: toolUseId,
            content: JSON.stringify(this.serializeResult(toolResult)),
            is_error: !toolResult.success,
          },
        ],
      },
    ];

    return this.runToolLoop(pending.session_id, messages, pending.original_user_text);
  }

  // The core agentic loop: ask Claude what to do next, run at most one tool
  // per turn, feed the real result back, repeat until Claude produces a
  // final text answer (or a HIGH-risk tool needs confirmation, or the step
  // budget runs out).
  private async runToolLoop(sessionId: string, messages: Anthropic.MessageParam[], originalUserText: string): Promise<JarvisResponse> {
    const { anthropic, toolRegistry, agentRegistry, permissionPolicy, confirmations, logger } = this.deps;
    const maxCalls = this.deps.maxToolCallsPerRequest ?? DEFAULT_MAX_TOOL_CALLS;
    const systemPrompt = buildSystemPrompt(agentRegistry.list());
    const working = [...messages];

    for (let step = 0; step < maxCalls; step++) {
      let response: Anthropic.Message;
      try {
        response = await anthropic.createMessage({ system: systemPrompt, messages: working, tools: toolRegistry.toAnthropicToolDefs() });
      } catch (err) {
        const errorMessage = err instanceof Error ? err.message : String(err);
        logger.error("Anthropic API call failed", { sessionId, error: errorMessage });
        return { status: "ERROR", message: `I couldn't reach Claude to process that request: ${errorMessage}` };
      }

      const toolUse = response.content.find((b): b is Anthropic.ToolUseBlock => b.type === "tool_use");
      if (!toolUse) {
        const text =
          response.content
            .filter((b): b is Anthropic.TextBlock => b.type === "text")
            .map((b) => b.text)
            .join("\n")
            .trim() || "I don't have anything further to report.";
        await this.recordAssistantMessage(sessionId, text);
        return { status: "OK", message: text };
      }

      working.push({ role: "assistant", content: response.content });

      const tool = toolRegistry.get(toolUse.name);
      const agent = agentRegistry.findByTool(toolUse.name);
      if (!tool || !agent) {
        logger.error("Claude selected an unregistered tool", { sessionId, tool: toolUse.name });
        working.push({
          role: "user",
          content: [{ type: "tool_result", tool_use_id: toolUse.id, content: `"${toolUse.name}" is not a registered tool.`, is_error: true }],
        });
        continue;
      }

      if (permissionPolicy.requiresConfirmation(tool)) {
        const summary = this.buildActionSummary(tool, toolUse.input);
        const pending = await confirmations.request({
          session_id: sessionId,
          agent_name: agent.name,
          tool_name: tool.name,
          risk_level: tool.riskLevel,
          input: toolUse.input,
          summary,
          original_user_text: originalUserText,
          conversation_state: working,
        });
        const message = `${summary}\n\nReply "yes" to confirm or "no" to cancel.`;
        await this.recordAssistantMessage(sessionId, message);
        return { status: "NEEDS_CONFIRMATION", message, pendingConfirmation: { token: pending.token, summary, riskLevel: tool.riskLevel } };
      }

      const toolResult = await this.runTool(agent, tool, toolUse.input, sessionId);
      working.push({
        role: "user",
        content: [
          {
            type: "tool_result",
            tool_use_id: toolUse.id,
            content: JSON.stringify(this.serializeResult(toolResult)),
            is_error: !toolResult.success,
          },
        ],
      });
    }

    const message =
      "I've reached the maximum number of steps allowed for a single request. Here's as far as I got — ask me to continue and I'll pick up from here.";
    logger.warn("Tool loop exceeded max steps", { sessionId, maxCalls });
    await this.recordAssistantMessage(sessionId, message);
    return { status: "OK", message };
  }

  private async runTool(agent: Agent, tool: Tool, input: unknown, sessionId: string): Promise<ToolResult> {
    const { repos, logger, memory } = this.deps;
    return runToolWithLogging({ agent, tool, input, sessionId, repos, logger, memory });
  }

  private async recordAssistantMessage(sessionId: string, content: string): Promise<void> {
    this.deps.memory.appendShortTerm(sessionId, { role: "assistant", content, timestamp: new Date() });
    await this.deps.repos.conversations.append({ sessionId, role: "assistant", content });
  }

  private buildHistoryMessages(sessionId: string): Anthropic.MessageParam[] {
    return this.deps.memory.getShortTerm(sessionId).messages.map((m) => ({ role: m.role, content: m.content }));
  }

  private serializeResult(result: ToolResult): unknown {
    return { success: result.success, data: result.data, error: result.error, meta: result.meta };
  }

  // Deliberately generic/deterministic — not phrased per-tool. A richer,
  // tool-specific confirmation summary (e.g. rendering a drafted email body)
  // is a natural enhancement once the Outreach/Sales agents are implemented.
  private buildActionSummary(tool: Tool, input: unknown): string {
    return `I'd like to run "${tool.name}" (${tool.riskLevel} risk — ${tool.description}) with these arguments: ${JSON.stringify(input)}`;
  }

  private lastToolUseId(conversationState: Anthropic.MessageParam[]): string {
    const last = conversationState[conversationState.length - 1];
    if (!last || last.role !== "assistant" || !Array.isArray(last.content)) {
      throw new Error("Corrupt pending confirmation: no assistant tool_use turn found in conversation_state.");
    }
    const toolUse = last.content.find((b): b is Anthropic.ToolUseBlockParam => (b as { type?: string }).type === "tool_use");
    if (!toolUse) throw new Error("Corrupt pending confirmation: no tool_use block found in conversation_state.");
    return toolUse.id;
  }
}
