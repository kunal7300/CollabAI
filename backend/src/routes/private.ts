import { Router, type RequestHandler } from "express";
import type { Database } from "../db/index.js";
import type { users } from "../db/schema.js";
import type { Identity } from "../auth.js";
import { syncUser } from "../auth.js";
import { HttpError } from "../middleware/errors.js";
import { workspaceRoutes } from "./workspaces.js";
import { uploadRoutes } from "./uploads.js";
import { LocalBlobs, type BlobStore } from "../storage/blobs.js";
import { aiRoutes } from "./ai.js";
import { documentRoutes, ragRoutes } from "./documents.js";
import type { GeminiEmbeddings, GeminiEngine } from "@collabai/ai-engine";
import { shareRoutes } from "./sharing.js";
import { desc, eq } from "drizzle-orm";
import { creditTransactions } from "../db/schema.js";
export type Profile = typeof users.$inferSelect;
export interface Services {
  database?: Database;
  storage?: BlobStore;
  ai?: GeminiEngine;
  embeddings?: GeminiEmbeddings;
  model?: string;
  diagramCost?: number;
  identify: (token: string) => Promise<Identity>;
}
export function privateApi(services: Services) {
  const router = Router();
  const account: RequestHandler = async (req, res, next) => {
    const token = /^Bearer ([^\s]+)$/i.exec(
      req.get("authorization") || "",
    )?.[1];
    if (!token)
      throw new HttpError(401, "UNAUTHORIZED", "Sign in to continue.");
    const identity = await services.identify(token);
    if (!services.database)
      throw new HttpError(
        503,
        "DATABASE_UNAVAILABLE",
        "Database configuration is required.",
      );
    res.locals.user = await syncUser(services.database, identity);
    next();
  };
  router.use(
    [
      "/users",
      "/workspaces",
      "/ai",
      "/documents",
      "/rag",
      "/uploads",
      "/credits",
      "/sharing",
    ],
    account,
  );
  router.get("/users/me", (_req, res) =>
    res.json({ success: true, data: res.locals.user }),
  );
  router.post("/users/sync", (_req, res) =>
    res.json({ success: true, data: res.locals.user }),
  );
  if (services.database)
    router.use("/workspaces", workspaceRoutes(services.database));
  if (services.database)
    router.use(
      "/uploads",
      uploadRoutes(
        services.database,
        services.storage ??
          new LocalBlobs(process.env.LOCAL_STORAGE_PATH || "./storage"),
      ),
    );
  if (services.database)
    router.use(
      "/ai",
      aiRoutes(
        services.database,
        services.ai,
        services.model || "",
        services.diagramCost ?? 1,
        services.storage ??
          new LocalBlobs(process.env.LOCAL_STORAGE_PATH || "./storage"),
      ),
    );
  if (services.database) {
    const db = services.database;
    router.use(
      "/documents",
      documentRoutes(
        db,
        services.storage ??
          new LocalBlobs(process.env.LOCAL_STORAGE_PATH || "./storage"),
        services.embeddings,
      ),
    );
    router.use(
      "/rag",
      ragRoutes(db, services.ai, services.embeddings, services.model || ""),
    );
    router.use("/sharing", shareRoutes(db));
    router.get("/credits", (_req, res) =>
      res.json({ success: true, data: { balance: res.locals.user.aiCredits } }),
    );
    router.get("/credits/history", async (_req, res) =>
      res.json({
        success: true,
        data: await db
          .select()
          .from(creditTransactions)
          .where(eq(creditTransactions.userId, res.locals.user.id))
          .orderBy(desc(creditTransactions.createdAt))
          .limit(100),
      }),
    );
  }
  return router;
}
