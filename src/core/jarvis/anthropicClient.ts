import Anthropic from "@anthropic-ai/sdk";
import type { AnthropicClient } from "./types.js";

const MAX_TOKENS = 2048;

export class RealAnthropicClient implements AnthropicClient {
  private readonly client: Anthropic;

  constructor(
    apiKey: string,
    private readonly model: string,
  ) {
    this.client = new Anthropic({ apiKey });
  }

  async createMessage(params: {
    system: string;
    messages: Anthropic.MessageParam[];
    tools: Anthropic.Tool[];
  }): Promise<Anthropic.Message> {
    return this.client.messages.create({
      model: this.model,
      max_tokens: MAX_TOKENS,
      system: params.system,
      messages: params.messages,
      tools: params.tools,
      // Keep the orchestrator loop to exactly one tool call per Claude turn —
      // simpler bookkeeping for logging, permission checks, and confirmation
      // pausing than reconciling several tool_use blocks in one turn.
      tool_choice: { type: "auto", disable_parallel_tool_use: true },
    });
  }
}
