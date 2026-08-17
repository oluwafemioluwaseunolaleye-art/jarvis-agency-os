import express, { type Express } from "express";
import type { JarvisSystem } from "../bootstrap.js";
import { createAuthMiddleware } from "./authMiddleware.js";
import { createErrorHandler } from "./errorHandler.js";
import { createJarvisRouter } from "./routes/jarvis.js";
import { createAgentsRouter } from "./routes/agents.js";
import { createLeadsRouter } from "./routes/leads.js";
import { createTasksRouter } from "./routes/tasks.js";
import { createAgentRunsRouter } from "./routes/agentRuns.js";

// Factory (not a bound server) so tests can spin up an app on an ephemeral
// port with app.listen(0) and hit it with native fetch — see tests/api/.
export function createApp(system: JarvisSystem): Express {
  const app = express();
  app.use(express.json());

  // Unauthenticated liveness check — no agency data, safe to expose.
  app.get("/health", (_req, res) => {
    res.status(200).json({ status: "ok" });
  });

  const auth = createAuthMiddleware(system.config);
  const api = express.Router();
  api.use(auth);

  api.use("/jarvis", createJarvisRouter(system.orchestrator));
  api.use(
    "/agents",
    createAgentsRouter({
      toolRegistry: system.toolRegistry,
      agentRegistry: system.agentRegistry,
      repos: system.repos,
      memory: system.memory,
      logger: system.logger,
    }),
  );
  api.use("/leads", createLeadsRouter(system.repos.leads));
  api.use("/tasks", createTasksRouter(system.repos.tasks));
  api.use("/agent-runs", createAgentRunsRouter(system.repos.agentRuns));

  app.use("/api", api);
  app.use(createErrorHandler(system.logger));

  return app;
}
