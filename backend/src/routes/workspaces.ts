import { Router } from "express";
import { z } from "zod";
import { createWorkspaceSchema, patchWorkspaceSchema } from "@collabai/shared";
import { and, eq, desc } from "drizzle-orm";
import { workspaceVersions } from "../db/schema.js";
import type { Database } from "../db/index.js";
import { HttpError } from "../middleware/errors.js";
import {
  createBoard,
  listBoards,
  listQuery,
  readBoard,
  updateBoard,
  archiveBoard,
  deleteBoard,
} from "../services/workspaces.js";
export function workspaceRoutes(db: Database) {
  const router = Router();
  const id = z.uuid();
  router.get("/", async (req, res) =>
    res.json({
      success: true,
      data: await listBoards(
        db,
        res.locals.user.id,
        listQuery.parse(req.query),
      ),
    }),
  );
  router.post("/", async (req, res) =>
    res.status(201).json({
      success: true,
      data: await createBoard(
        db,
        res.locals.user.id,
        createWorkspaceSchema.parse(req.body),
      ),
    }),
  );
  router.get("/:id", async (req, res) =>
    res.json({
      success: true,
      data: await readBoard(db, res.locals.user.id, id.parse(req.params.id)),
    }),
  );
  router.patch("/:id", async (req, res) =>
    res.json({
      success: true,
      data: await updateBoard(
        db,
        res.locals.user.id,
        id.parse(req.params.id),
        patchWorkspaceSchema.parse(req.body),
      ),
    }),
  );
  router.delete("/:id", async (req, res) =>
    res.json({
      success: true,
      data: await deleteBoard(db, res.locals.user.id, id.parse(req.params.id)),
    }),
  );
  for (const [action, archived] of [
    ["archive", true],
    ["restore", false],
  ] as const)
    router.post("/:id/" + action, async (req, res) =>
      res.json({
        success: true,
        data: await archiveBoard(
          db,
          res.locals.user.id,
          id.parse(req.params.id),
          archived,
        ),
      }),
    );
  router.post("/:id/duplicate", async (req, res) =>
    res.status(201).json({
      success: true,
      data: await createBoard(
        db,
        res.locals.user.id,
        { name: "Copy" },
        id.parse(req.params.id),
      ),
    }),
  );
  router.get("/:id/versions", async (req, res) => {
    const board = await readBoard(
      db,
      res.locals.user.id,
      id.parse(req.params.id),
    );
    const versions = await db
      .select({
        id: workspaceVersions.id,
        versionNumber: workspaceVersions.versionNumber,
        createdAt: workspaceVersions.createdAt,
      })
      .from(workspaceVersions)
      .where(eq(workspaceVersions.workspaceId, board.id))
      .orderBy(desc(workspaceVersions.versionNumber))
      .limit(100);
    res.json({ success: true, data: versions });
  });
  router.post("/:id/versions/:versionId/restore", async (req, res) => {
    const board = await readBoard(
        db,
        res.locals.user.id,
        id.parse(req.params.id),
      ),
      { expectedVersion } = z
        .strictObject({ expectedVersion: z.int().positive() })
        .parse(req.body);
    const version = await db.query.workspaceVersions.findFirst({
      where: and(
        eq(workspaceVersions.workspaceId, board.id),
        eq(workspaceVersions.id, id.parse(req.params.versionId)),
      ),
    });
    if (!version) throw new HttpError(404, "NOT_FOUND", "Version not found.");
    const restored = await updateBoard(
      db,
      res.locals.user.id,
      board.id,
      patchWorkspaceSchema.parse({
        expectedVersion,
        sceneData: version.sceneData,
        documentContent: version.documentContent,
      }),
    );
    res.json({ success: true, data: restored });
  });
  return router;
}
