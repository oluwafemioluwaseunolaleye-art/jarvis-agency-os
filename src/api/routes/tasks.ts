import { Router } from "express";
import { z } from "zod";
import type { TaskRepository } from "../../database/repositories.js";

const querySchema = z.object({
  status: z.enum(["TODO", "IN_PROGRESS", "BLOCKED", "DONE", "CANCELLED"]).optional(),
  relatedLeadId: z.string().optional(),
  relatedClientId: z.string().optional(),
  limit: z.coerce.number().int().positive().optional(),
});

export function createTasksRouter(tasks: TaskRepository): Router {
  const router = Router();

  router.get("/", async (req, res, next) => {
    const parsed = querySchema.safeParse(req.query);
    if (!parsed.success) {
      res.status(400).json({ error: "Invalid query parameters.", details: parsed.error.issues });
      return;
    }
    try {
      const results = await tasks.list(parsed.data);
      res.status(200).json({ tasks: results });
    } catch (err) {
      next(err);
    }
  });

  return router;
}
