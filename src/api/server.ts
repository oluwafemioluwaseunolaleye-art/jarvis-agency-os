#!/usr/bin/env node
import { createJarvisSystem } from "../bootstrap.js";
import { createApp } from "./app.js";

function main(): void {
  let system;
  try {
    system = createJarvisSystem();
  } catch (err) {
    process.stderr.write(`\nJARVIS API failed to start:\n${err instanceof Error ? err.message : String(err)}\n\n`);
    process.exitCode = 1;
    return;
  }

  if (!system.config.integrationStatus.jarvisApi) {
    system.logger.warn("JARVIS_API_KEY is not set — every request will be refused until it is configured.");
  }

  const app = createApp(system);
  app.listen(system.config.api.port, () => {
    system.logger.info(`JARVIS API listening on port ${system.config.api.port}`);
  });
}

main();
