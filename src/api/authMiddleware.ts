import type { NextFunction, Request, Response } from "express";
import type { Config } from "../config/types.js";

// Deny-by-default: if JARVIS_API_KEY isn't set, the API refuses every
// request with a clear explanation rather than silently running open.
export function createAuthMiddleware(config: Config) {
  return function authMiddleware(req: Request, res: Response, next: NextFunction): void {
    if (!config.api.jarvisApiKey) {
      res.status(500).json({ error: "JARVIS_API_KEY is not configured on the server — the API refuses all requests until it is set. See .env.example." });
      return;
    }

    const header = req.header("authorization") ?? "";
    const [scheme, token] = header.split(" ");
    if (scheme !== "Bearer" || token !== config.api.jarvisApiKey) {
      res.status(401).json({ error: 'Unauthorized. Provide "Authorization: Bearer <JARVIS_API_KEY>".' });
      return;
    }

    next();
  };
}
