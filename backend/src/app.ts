import { requestLog } from "./middleware/request-log.js";
import { requestLimit } from "./middleware/rate-limit.js";
import express, { type ErrorRequestHandler } from "express";
import cors from "cors";
import helmet from "helmet";
import { healthSchema } from "@collabai/shared";
import { readEnv } from "./config/env.js";
import { clerkIdentity } from "./auth.js";
import { privateApi, type Services } from "./routes/private.js";
import { HttpError } from "./middleware/errors.js";
import { publicShare } from "./routes/sharing.js";
import { createStorage } from "./storage/index.js";
import { ZodError } from "zod";
export function createApp(
  env = readEnv(),
  services: Services = { identify: clerkIdentity(env) },
) {
  const app = express();
  const storage = services.storage ?? createStorage(env, services.database);
  app.disable("x-powered-by");
  app.set("trust proxy", env.TRUST_PROXY_HOPS);
  app.use(helmet());
  app.use(requestLog(env.NODE_ENV === "production"));
  app.use(
    cors({
      origin: (origin, cb) =>
        cb(null, !origin || origin === env.FRONTEND_ORIGIN),
      allowedHeaders: ["Authorization", "Content-Type"],
      exposedHeaders: ["X-Request-Id"],
    }),
  );

  app.get("/api/health", (_req, res) =>
    res.json({
      success: true,
      data: healthSchema.parse({ status: "ok", service: "collabai-api" }),
    }),
  );
  if (services.database)
    app.use(
      "/api",
      requestLimit(services.database, {
        api: env.RATE_LIMIT_PER_MINUTE,
        ai: env.AI_RATE_LIMIT_PER_MINUTE,
      }),
    );
  app.use(express.json({ limit: "2mb" }));
  if (services.database)
    app.use("/api/sharing/view", publicShare(services.database, storage));
  app.use("/api", privateApi({ ...services, storage }));
  app.use((_req, res) =>
    res.status(404).json({
      success: false,
      error: { code: "NOT_FOUND", message: "Route not found" },
    }),
  );
  const handleError: ErrorRequestHandler = (err, _req, res, next) => {
    res.locals.errorCode =
      err instanceof HttpError
        ? err.code
        : err instanceof ZodError
          ? "VALIDATION_ERROR"
          : "REQUEST_FAILED";
    if (res.headersSent) return next(err);
    if (err instanceof HttpError) {
      res.status(err.status).json({
        success: false,
        error: { code: err.code, message: err.message },
      });
      return;
    }
    if (err instanceof ZodError) {
      res.status(400).json({
        success: false,
        error: { code: "VALIDATION_ERROR", message: "Invalid request" },
      });
      return;
    }
    const status =
      err.type === "entity.too.large"
        ? 413
        : err.type === "entity.parse.failed"
          ? 400
          : 500;
    const error =
      status === 413
        ? { code: "PAYLOAD_TOO_LARGE", message: "Request is too large" }
        : status === 400
          ? { code: "VALIDATION_ERROR", message: "Invalid JSON" }
          : { code: "INTERNAL_ERROR", message: "Request failed" };
    res.status(status).json({ success: false, error });
  };
  app.use(handleError);
  return app;
}
