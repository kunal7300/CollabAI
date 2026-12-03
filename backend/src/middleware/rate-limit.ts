import { createHash } from "node:crypto";
import type { RequestHandler } from "express";
import { lt, sql } from "drizzle-orm";
import { rateLimitWindows } from "../db/schema.js";
import type { Database } from "../db/index.js";
import { HttpError } from "./errors.js";
export interface RatePolicy {
  api: number;
  ai: number;
}
export async function countRequest(
  db: Database,
  identity: string,
  bucket: string,
  limit: number,
  now = Date.now(),
) {
  const start = new Date(Math.floor(now / 60000) * 60000);
  const key = createHash("sha256")
    .update(bucket + "|" + identity)
    .digest("hex");
  const [row] = await db
    .insert(rateLimitWindows)
    .values({ key, windowStart: start, count: 1 })
    .onConflictDoUpdate({
      target: [rateLimitWindows.key, rateLimitWindows.windowStart],
      set: { count: sql`${rateLimitWindows.count}+1` },
    })
    .returning({ count: rateLimitWindows.count });
  return {
    allowed: row.count <= limit,
    retryAfter: Math.max(1, Math.ceil((start.getTime() + 60000 - now) / 1000)),
  };
}
export function requestLimit(db: Database, policy: RatePolicy): RequestHandler {
  return async (req, res, next) => {
    const expensive = req.method === "POST" && /^\/(?:ai|rag)\//.test(req.path);
    const result = await countRequest(
      db,
      req.ip ?? "unknown",
      expensive ? "model" : "api",
      expensive ? policy.ai : policy.api,
    );
    if (!result.allowed) {
      res.set("Retry-After", String(result.retryAfter));
      throw new HttpError(
        429,
        "RATE_LIMIT",
        "Too many requests. Try again shortly.",
      );
    }
    next();
  };
}
export async function expireRateLimits(db: Database) {
  await db
    .delete(rateLimitWindows)
    .where(lt(rateLimitWindows.windowStart, new Date(Date.now() - 120_000)));
}
