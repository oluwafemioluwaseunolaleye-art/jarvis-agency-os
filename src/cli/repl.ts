#!/usr/bin/env node
import { randomUUID } from "node:crypto";
import * as readline from "node:readline/promises";
import { stdin, stdout } from "node:process";
import { createJarvisSystem } from "../bootstrap.js";
import type { JarvisResponse } from "../core/jarvis/types.js";

async function main(): Promise<void> {
  let system;
  try {
    system = createJarvisSystem();
  } catch (err) {
    process.stderr.write(`\nJARVIS failed to start:\n${err instanceof Error ? err.message : String(err)}\n\n`);
    process.exitCode = 1;
    return;
  }

  const { orchestrator, agentRegistry } = system;
  const rl = readline.createInterface({ input: stdin, output: stdout });
  const sessionId = randomUUID();

  stdout.write("JARVIS — AI Agency Operating System\n");
  const implemented = agentRegistry.list().filter((a) => a.status === "IMPLEMENTED").map((a) => a.name);
  const stubs = agentRegistry.list().filter((a) => a.status === "STUB").map((a) => a.name);
  stdout.write(`Implemented agents: ${implemented.join(", ")}\n`);
  stdout.write(`Architecture-only agents: ${stubs.join(", ")}\n`);
  stdout.write('Type your request, or "exit" to quit.\n\n');

  let pendingToken: string | undefined;

  while (true) {
    const prompt = pendingToken ? 'confirm ("yes"/"no")> ' : "jarvis> ";
    const line = (await rl.question(prompt)).trim();

    if (!line) continue;
    if (!pendingToken && (line.toLowerCase() === "exit" || line.toLowerCase() === "quit")) break;

    let response: JarvisResponse;
    try {
      if (pendingToken) {
        const confirmed = line.toLowerCase() === "yes" || line.toLowerCase() === "y";
        response = await orchestrator.handleRequest({ sessionId, text: "", confirmationToken: pendingToken, confirmed });
        pendingToken = undefined;
      } else {
        response = await orchestrator.handleRequest({ sessionId, text: line });
      }
    } catch (err) {
      stdout.write(`\nJARVIS hit an unexpected internal error: ${err instanceof Error ? err.message : String(err)}\n\n`);
      continue;
    }

    stdout.write(`\nJARVIS: ${response.message}\n\n`);
    if (response.status === "NEEDS_CONFIRMATION" && response.pendingConfirmation) {
      pendingToken = response.pendingConfirmation.token;
    }
  }

  rl.close();
  stdout.write("Goodbye.\n");
}

main().catch((err) => {
  process.stderr.write(`Fatal error: ${err instanceof Error ? err.stack ?? err.message : String(err)}\n`);
  process.exitCode = 1;
});
