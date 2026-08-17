import { Router } from "express";
import { z } from "zod";
import type { JarvisOrchestrator } from "../../core/jarvis/orchestrator.js";

// Handles both a fresh natural-language request and a confirmation
// follow-up on the same endpoint (matches the project brief). Pending
// confirmations are stored in Postgres (see ConfirmationManager), so a
// follow-up can land on a different process/instance and still resolve
// correctly.
const bodySchema = z
  .object({
    sessionId: z.string().min(1, "sessionId is required."),
    text: z.string().optional(),
    confirmationToken: z.string().optional(),
    confirmed: z.boolean().optional(),
  })
  .refine((body) => Boolean(body.confirmationToken) || Boolean(body.text), {
    message: "Provide either 'text' (new request) or 'confirmationToken' + 'confirmed' (confirmation follow-up).",
  });

export function createJarvisRouter(orchestrator: JarvisOrchestrator): Router {
  const router = Router();

  router.post("/", async (req, res, next) => {
    const parsed = bodySchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: "Invalid request body.", details: parsed.error.issues });
      return;
    }

    const { sessionId, text, confirmationToken, confirmed } = parsed.data;
    try {
      const response = await orchestrator.handleRequest({ sessionId, text: text ?? "", confirmationToken, confirmed });
      res.status(200).json(response);
    } catch (err) {
      next(err);
    }
  });

  return router;
}
