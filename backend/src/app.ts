import { randomUUID } from "node:crypto";
import express, { type ErrorRequestHandler } from "express";
import cors from "cors";
import helmet from "helmet";
import { healthSchema } from "@collabai/shared";
import { readEnv } from "./config/env.js";
export function createApp(env = readEnv()) {
  const app = express();
  app.disable("x-powered-by");
  app.use(helmet());
  app.use((_req,res,next) => { res.set("X-Request-Id", randomUUID()); next(); });
  app.use(cors({ origin: (origin,cb) => cb(null, !origin || origin === env.FRONTEND_ORIGIN), allowedHeaders: ["Authorization","Content-Type"], exposedHeaders: ["X-Request-Id"] }));
  app.use(express.json({ limit: "2mb" }));
  app.get("/api/health", (_req,res) => res.json({ success:true, data:healthSchema.parse({status:"ok",service:"collabai-api"}) }));
  app.use((_req,res) => res.status(404).json({ success:false, error:{code:"NOT_FOUND",message:"Route not found"} }));
  const handleError: ErrorRequestHandler = (err,_req,res,next) => {
    if(res.headersSent) return next(err);
    const status = err.type === "entity.too.large" ? 413 : err.type === "entity.parse.failed" ? 400 : 500;
    const error = status === 413 ? {code:"PAYLOAD_TOO_LARGE",message:"Request is too large"} : status === 400 ? {code:"VALIDATION_ERROR",message:"Invalid JSON"} : {code:"INTERNAL_ERROR",message:"Request failed"};
    res.status(status).json({success:false,error});
  };
  app.use(handleError);
  return app;
}
