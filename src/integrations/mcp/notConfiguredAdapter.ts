import { NotConfiguredError } from "../../tools/registry/errors.js";
import type { McpAdapter } from "./types.js";

// The only McpAdapter implementation that exists in this foundation
// release. Every placeholder tool depends on an McpAdapter, and every
// McpAdapter instance handed to those tools today is one of these — always
// configured === false, always throws a clear, specific error naming what's
// missing. Swapping in a real adapter later is a one-class change.
export class NotConfiguredMcpAdapter implements McpAdapter {
  constructor(
    public readonly name: string,
    private readonly hint: string,
  ) {}

  isConfigured(): boolean {
    return false;
  }

  configurationHint(): string {
    return this.hint;
  }

  async call<TInput, TOutput>(capability: string, _input: TInput): Promise<TOutput> {
    throw new NotConfiguredError(`${this.name}.${capability}`, this.hint);
  }
}
