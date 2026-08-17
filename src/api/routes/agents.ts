import { randomUUID } from "node:crypto";
import { Router } from "express";
import { z } from "zod";
import type { ToolRegistry } from "../../tools/registry/toolRegistry.js";
import type { AgentRegistry } from "../../agents/types.js";
import type { Repositories } from "../../database/repositories.js";
import type { MemoryStore } from "../../core/memory/types.js";
import type { Logger } from "../../logging/logger.js";
import { runToolWithLogging } from "../../core/jarvis/runTool.js";

const bodySchema = z.object({
  agentName: z.string().min(1),
  toolName: z.string().min(1),
  input: z.unknown().optional(),
  sessionId: z.string().optional(),
});

export interface AgentsRouterDeps {
  toolRegistry: ToolRegistry;
  agentRegistry: AgentRegistry;
  repos: Repositories;
  memory: MemoryStore;
  logger: Logger;
}

// GET lists every agent (implemented + architecture-only) so a caller can
// discover what's available. POST invokes one tool directly by name,
// bypassing Claude's natural-language routing — useful for another system
// calling a specific capability programmatically.
//
// HIGH-risk tools are refused here (403): direct invocation must never be
// a way to bypass the confirmation requirement, so those always have to go
// through POST /api/jarvis's natural-language + confirmation flow instead.
export function createAgentsRouter(deps: AgentsRouterDeps): Router {
  const router = Router();

  router.get("/", (_req, res) => {
    res.status(200).json({ agents: deps.agentRegistry.list() });
  });

  router.post("/", async (req, res, next) => {
    const parsed = bodySchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: "Invalid request body.", details: parsed.error.issues });
      return;
    }

    const { agentName, toolName, input, sessionId } = parsed.data;

    const agent = deps.agentRegistry.get(agentName);
    if (!agent) {
      res.status(404).json({ error: `No agent named "${agentName}".` });
      return;
    }

    const tool = deps.toolRegistry.get(toolName);
    if (!tool || !agent.toolNames.includes(toolName)) {
      res.status(404).json({ error: `Agent "${agentName}" does not own a tool named "${toolName}".` });
      return;
    }

    if (tool.riskLevel === "HIGH") {
      res.status(403).json({
        error: `"${toolName}" is HIGH risk and requires user confirmation — call it via POST /api/jarvis instead of direct invocation.`,
      });
      return;
    }

    try {
      const result = await runToolWithLogging({
        agent,
        tool,
        input,
        sessionId: sessionId ?? randomUUID(),
        repos: deps.repos,
        logger: deps.logger,
        memory: deps.memory,
      });
      res.status(200).json(result);
    } catch (err) {
      next(err);
    }
  });

  return router;
}
