import { Router } from "express";
import { randomBytes, createHash } from "node:crypto";
import { and, eq, gt, isNull } from "drizzle-orm";
import { z } from "zod";
import { workspaceShares, workspaces, assets } from "../db/schema.js";
import type { Database } from "../db/index.js";
import type { BlobStore } from "../storage/blobs.js";
import { readBoard } from "../services/workspaces.js";
import { HttpError } from "../middleware/errors.js";
const hash = (s: string) => createHash("sha256").update(s).digest("hex");
export function shareRoutes(db: Database) {
  const router = Router();
  router.post("/", async (req, res) => {
    const { workspaceId, days } = z
      .strictObject({
        workspaceId: z.uuid(),
        days: z.int().min(1).max(30).default(7),
      })
      .parse(req.body);
    await readBoard(db, res.locals.user.id, workspaceId);
    const token = randomBytes(32).toString("base64url"),
      expiresAt = new Date(Date.now() + days * 86400000);
    const [row] = await db
      .insert(workspaceShares)
      .values({ workspaceId, tokenHash: hash(token), expiresAt })
      .returning({ id: workspaceShares.id });
    res.status(201).json({ success: true, data: { ...row, token, expiresAt } });
  });
  router.get("/", async (req, res) => {
    const board = await readBoard(
      db,
      res.locals.user.id,
      z.uuid().parse(req.query.workspaceId),
    );
    const links = await db
      .select({ id: workspaceShares.id, expiresAt: workspaceShares.expiresAt })
      .from(workspaceShares)
      .where(
        and(
          eq(workspaceShares.workspaceId, board.id),
          isNull(workspaceShares.revokedAt),
          gt(workspaceShares.expiresAt, new Date()),
        ),
      );
    res.json({ success: true, data: links });
  });
  router.delete("/:id", async (req, res) => {
    const id = z.uuid().parse(req.params.id);
    const found = await db
      .select({ workspaceId: workspaceShares.workspaceId })
      .from(workspaceShares)
      .innerJoin(workspaces, eq(workspaceShares.workspaceId, workspaces.id))
      .where(
        and(
          eq(workspaceShares.id, id),
          eq(workspaces.ownerId, res.locals.user.id),
        ),
      );
    if (!found.length)
      throw new HttpError(404, "NOT_FOUND", "Share not found.");
    await db
      .update(workspaceShares)
      .set({ revokedAt: new Date() })
      .where(eq(workspaceShares.id, id));
    res.json({ success: true, data: { id } });
  });
  return router;
}
export function publicShare(db: Database, storage: BlobStore) {
  const router = Router();
  async function find(token: unknown) {
    const key = z
      .string()
      .regex(/^[a-zA-Z0-9_-]{43}$/)
      .parse(token);
    const [result] = await db
      .select({ board: workspaces })
      .from(workspaceShares)
      .innerJoin(workspaces, eq(workspaces.id, workspaceShares.workspaceId))
      .where(
        and(
          eq(workspaceShares.tokenHash, hash(key)),
          gt(workspaceShares.expiresAt, new Date()),
          isNull(workspaceShares.revokedAt),
        ),
      );
    if (!result)
      throw new HttpError(
        404,
        "NOT_FOUND",
        "This link has expired or was revoked.",
      );
    return result.board;
  }
  router.use((_req, res, next) => {
    res.set({ "Cache-Control": "no-store", "Referrer-Policy": "no-referrer" });
    next();
  });
  router.get("/:token", async (req, res) => {
    const b = await find(req.params.token);
    res.json({
      success: true,
      data: {
        name: b.name,
        sceneData: b.sceneData,
        documentContent: b.documentContent,
      },
    });
  });
  router.get("/:token/images/:id", async (req, res) => {
    const b = await find(req.params.token),
      id = z.uuid().parse(req.params.id);
    if (
      !Object.values(
        (b.sceneData.assetIds as Record<string, string>) ?? {},
      ).includes(id)
    )
      throw new HttpError(404, "NOT_FOUND", "Image not found.");
    const row = await db.query.assets.findFirst({
      where: and(
        eq(assets.id, id),
        eq(assets.workspaceId, b.id),
        eq(assets.ownerId, b.ownerId),
        eq(assets.status, "ready"),
      ),
    });
    if (!row?.checksum)
      throw new HttpError(404, "NOT_FOUND", "Image not found.");
    res.type(row.mimeType).send(await storage.get(row.ownerId, row.checksum));
  });
  return router;
}
