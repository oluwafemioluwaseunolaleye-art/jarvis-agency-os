import type { NextFunction, Request, Response } from "express";
import type { Logger } from "../logging/logger.js";

// Central handler: never leaks internal error details/stack traces to the
// caller, but always logs them server-side and always reports failure
// honestly (never a fabricated 200).
export function createErrorHandler(logger: Logger) {
  return function errorHandler(err: unknown, req: Request, res: Response, _next: NextFunction): void {
    const message = err instanceof Error ? err.message : String(err);
    logger.error("Unhandled API error", { path: req.path, method: req.method, error: message });
    if (res.headersSent) return;
    res.status(500).json({ error: "Internal server error." });
  };
}
