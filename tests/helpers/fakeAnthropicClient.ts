import type Anthropic from "@anthropic-ai/sdk";
import type { AnthropicClient } from "../../src/core/jarvis/types.js";

export interface RecordedCall {
  system: string;
  messages: Anthropic.MessageParam[];
  tools: Anthropic.Tool[];
}

// Scripted double for AnthropicClient — tests enqueue exactly the
// Message objects Claude would have returned, so the orchestrator's loop
// can be exercised deterministically with zero live API calls.
export class FakeAnthropicClient implements AnthropicClient {
  private queue: Anthropic.Message[] = [];
  public readonly calls: RecordedCall[] = [];

  enqueue(message: Anthropic.Message): this {
    this.queue.push(message);
    return this;
  }

  async createMessage(params: { system: string; messages: Anthropic.MessageParam[]; tools: Anthropic.Tool[] }): Promise<Anthropic.Message> {
    this.calls.push(params);
    const next = this.queue.shift();
    if (!next) throw new Error("FakeAnthropicClient: no more queued responses — the orchestrator called createMessage more times than the test expected.");
    return next;
  }
}

export function textMessage(text: string): Anthropic.Message {
  return {
    id: "msg_test",
    type: "message",
    role: "assistant",
    model: "test-model",
    stop_reason: "end_turn",
    stop_sequence: null,
    content: [{ type: "text", text }],
    usage: { input_tokens: 0, output_tokens: 0 },
  };
}

export function toolUseMessage(id: string, name: string, input: unknown): Anthropic.Message {
  return {
    id: "msg_test",
    type: "message",
    role: "assistant",
    model: "test-model",
    stop_reason: "tool_use",
    stop_sequence: null,
    content: [{ type: "tool_use", id, name, input }],
    usage: { input_tokens: 0, output_tokens: 0 },
  };
}
