import { randomUUID } from "node:crypto";
import type { RequestHandler } from "express";
export function requestLog(enabled: boolean): RequestHandler {
  return (req, res, next) => {
    const requestId = randomUUID();
    res.set("X-Request-Id", requestId);
    if (enabled) {
      const start = performance.now();
      res.on("finish", () =>
        console.info(
          JSON.stringify({
            requestId,
            method: req.method,
            status: res.statusCode,
            errorCode: res.locals.errorCode ?? null,
            latencyMs: Math.round(performance.now() - start),
          }),
        ),
      );
    }
    next();
  };
}
