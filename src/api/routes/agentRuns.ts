import { Router } from "express";
import { z } from "zod";
import type { AgentRunRepository } from "../../database/repositories.js";

const querySchema = z.object({
  sessionId: z.string().optional(),
  limit: z.coerce.number().int().positive().optional(),
});

export function createAgentRunsRouter(agentRuns: AgentRunRepository): Router {
  const router = Router();

  router.get("/", async (req, res, next) => {
    const parsed = querySchema.safeParse(req.query);
    if (!parsed.success) {
      res.status(400).json({ error: "Invalid query parameters.", details: parsed.error.issues });
      return;
    }
    try {
      const results = await agentRuns.list(parsed.data);
      res.status(200).json({ agentRuns: results });
    } catch (err) {
      next(err);
    }
  });

  return router;
}
