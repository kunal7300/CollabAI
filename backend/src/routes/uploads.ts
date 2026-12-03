import express, { Router } from "express";
import { eq, and, sql } from "drizzle-orm";
import { randomUUID } from "node:crypto";
import { z } from "zod";
import { assets, workspaces, workspaceVersions } from "../db/schema.js";
import type { Database } from "../db/index.js";
import { readBoard, owned } from "../services/workspaces.js";
import { HttpError } from "../middleware/errors.js";
import { imageTypes, verifyImage, type BlobStore } from "../storage/blobs.js";
export function uploadRoutes(db: Database, store: BlobStore) {
  const router = Router();
  // Canvas images use one request so saving does not wait on three round trips.
  router.post(
    "/inline",
    express.raw({ type: () => true, limit: "10mb" }),
    async (req, res) => {
      const input = z
        .strictObject({
          workspaceId: z.uuid(),
          originalName: z.string().trim().min(1).max(160),
        })
        .parse(req.query);
      const mimeType = z.enum(imageTypes).parse(req.get("content-type"));
      const data = req.body;
      if (
        !Buffer.isBuffer(data) ||
        !data.length ||
        data.length > 10 * 1024 * 1024
      )
        throw new HttpError(400, "INVALID_UPLOAD", "Invalid image size.");
      verifyImage(data, mimeType);
      const ownerId = res.locals.user.id;
      const board = await readBoard(db, ownerId, input.workspaceId);
      if (board.isArchived)
        throw new HttpError(
          409,
          "ARCHIVED",
          "Restore this board to add images.",
        );
      const id = randomUUID();
      const checksum = await store.put(ownerId, data);
      await db.insert(assets).values({
        ...input,
        id,
        ownerId,
        mimeType,
        sizeBytes: data.length,
        checksum,
        status: "ready",
        storageKey: `users/${ownerId}/workspaces/${board.id}/images/${id}`,
      });
      res.status(201).json({ success: true, data: { id } });
    },
  );
  async function registered(owner: string, id: unknown) {
    const item = await db.query.assets.findFirst({
      where: and(eq(assets.ownerId, owner), eq(assets.id, z.uuid().parse(id))),
    });
    if (!item) throw new HttpError(404, "NOT_FOUND", "Asset not found.");
    return item;
  }
  router.post("/presign", async (req, res) => {
    const input = z
        .strictObject({
          workspaceId: z.uuid(),
          originalName: z.string().trim().min(1).max(160),
          mimeType: z.enum(imageTypes),
          sizeBytes: z
            .int()
            .positive()
            .max(10 * 1024 * 1024),
        })
        .parse(req.body),
      ownerId = res.locals.user.id;
    const board = await readBoard(db, ownerId, input.workspaceId);
    if (board.isArchived)
      throw new HttpError(409, "ARCHIVED", "Restore this board to add images.");
    const id = randomUUID();
    const registration = { ...input, id, ownerId };
    const directUpload = await store.presignUpload?.(registration);
    await db.insert(assets).values({
      ...input,
      id,
      ownerId,
      storageKey: `users/${ownerId}/workspaces/${board.id}/images/${id}`,
    });
    res.status(201).json({
      success: true,
      data: directUpload
        ? { id, directUpload }
        : { id, uploadPath: "/uploads/" + id + "/content" },
    });
  });
  router.put(
    "/:id/content",
    express.raw({ type: () => true, limit: "10mb" }),
    async (req, res) => {
      const row = await registered(res.locals.user.id, req.params.id);
      if (
        !Buffer.isBuffer(req.body) ||
        req.body.length !== row.sizeBytes ||
        req.get("content-type") !== row.mimeType
      )
        throw new HttpError(
          400,
          "INVALID_UPLOAD",
          "Upload type or length mismatch.",
        );
      verifyImage(req.body, row.mimeType);
      const digest = await store.put(row.ownerId, req.body);
      const [updated] = await db
        .update(assets)
        .set({ checksum: digest, status: "uploaded" })
        .where(and(eq(assets.id, row.id), eq(assets.status, "pending")))
        .returning({ id: assets.id });
      if (!updated && row.checksum !== digest)
        throw new HttpError(
          409,
          "UPLOAD_CONFLICT",
          "This upload has already been written.",
        );
      res.json({ success: true, data: { id: row.id } });
    },
  );
  router.post("/complete", async (req, res) => {
    const row = await registered(
      res.locals.user.id,
      z.strictObject({ id: z.uuid() }).parse(req.body).id,
    );
    if (row.status === "pending" && store.readUpload) {
      const data = await store.readUpload(row);
      verifyImage(data, row.mimeType);
      if (data.length !== row.sizeBytes)
        throw new HttpError(400, "INVALID_UPLOAD", "Upload length mismatch.");
      const checksum = await store.put(row.ownerId, data);
      const [committed] = await db
        .update(assets)
        .set({ checksum, status: "ready" })
        .where(and(eq(assets.id, row.id), eq(assets.status, "pending")))
        .returning({ id: assets.id });
      if (!committed) {
        const current = await registered(row.ownerId, row.id);
        if (current.status !== "ready" || current.checksum !== checksum)
          throw new HttpError(
            409,
            "UPLOAD_CONFLICT",
            "This upload has already been written.",
          );
      }
      await store.discardUpload?.(row).catch(() => {});
      res.json({ success: true, data: { id: row.id } });
      return;
    }
    if (!row.checksum || !["uploaded", "ready"].includes(row.status))
      throw new HttpError(
        409,
        "UPLOAD_INCOMPLETE",
        "Upload image bytes first.",
      );
    await db
      .update(assets)
      .set({ status: "ready" })
      .where(eq(assets.id, row.id));
    res.json({ success: true, data: { id: row.id } });
  });
  router.get("/:id", async (req, res) => {
    const row = await registered(res.locals.user.id, req.params.id);
    if (row.status !== "ready" || !row.checksum)
      throw new HttpError(404, "NOT_FOUND", "Image is unavailable.");
    res
      .set("Cache-Control", "private, no-store")
      .type(row.mimeType)
      .send(await store.get(row.ownerId, row.checksum));
  });
  router.delete("/:id", async (req, res) => {
    const row = await registered(res.locals.user.id, req.params.id);
    await db.transaction(async (tx) => {
      const [board] = await tx
        .select({ id: workspaces.id })
        .from(workspaces)
        .where(owned(row.ownerId, row.workspaceId))
        .for("update");
      if (!board) throw new HttpError(404, "NOT_FOUND", "Board not found.");
      const ref = (
        map: typeof workspaces.sceneData | typeof workspaceVersions.sceneData,
      ) =>
        sql`exists (select 1 from jsonb_each_text(coalesce(${map}->'assetIds','{}'::jsonb)) as entry where entry.value=${row.id})`;
      const [inScene] = await tx
        .select({ id: workspaces.id })
        .from(workspaces)
        .where(and(eq(workspaces.id, board.id), ref(workspaces.sceneData)))
        .limit(1);
      const [inHistory] = await tx
        .select({ id: workspaceVersions.id })
        .from(workspaceVersions)
        .where(
          and(
            eq(workspaceVersions.workspaceId, board.id),
            ref(workspaceVersions.sceneData),
          ),
        )
        .limit(1);
      if (inScene || inHistory)
        throw new HttpError(
          409,
          "ASSET_IN_USE",
          "This image is referenced by the board or its saved history.",
        );
      await tx
        .delete(assets)
        .where(and(eq(assets.id, row.id), eq(assets.ownerId, row.ownerId)));
    });
    await store.discardUpload?.(row).catch(() => {});
    res.json({ success: true, data: { id: row.id } });
  });
  return router;
}
