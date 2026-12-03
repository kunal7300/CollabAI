import {
  and,
  asc,
  desc,
  eq,
  ilike,
  lt,
  gt,
  or,
  count,
  sql,
  inArray,
} from "drizzle-orm";
import { randomUUID } from "node:crypto";
import { thumbnail } from "./thumbnail.js";
import { z } from "zod";
import type { Database } from "../db/index.js";
import {
  workspaces,
  workspaceVersions,
  users,
  assets,
  aiGenerations,
} from "../db/schema.js";
import { HttpError } from "../middleware/errors.js";
import { createWorkspaceSchema, patchWorkspaceSchema } from "@collabai/shared";
const notFound = () => new HttpError(404, "NOT_FOUND", "Board not found.");
export const owned = (ownerId: string, id: string) =>
  and(eq(workspaces.ownerId, ownerId), eq(workspaces.id, id));
const summary = {
  id: workspaces.id,
  name: workspaces.name,
  description: workspaces.description,
  thumbnailKey: workspaces.thumbnailKey,
  isArchived: workspaces.isArchived,
  sceneVersion: workspaces.sceneVersion,
  createdAt: workspaces.createdAt,
  updatedAt: workspaces.updatedAt,
};
export const listQuery = z.object({
  archived: z.enum(["true", "false"]).default("false"),
  q: z.string().trim().max(120).default(""),
  sort: z.enum(["recent", "name"]).default("recent"),
  cursor: z.string().max(1000).optional(),
  limit: z.coerce.number().int().min(1).max(50).default(16),
});
export async function listBoards(
  db: Database,
  ownerId: string,
  query: z.infer<typeof listQuery>,
) {
  const conditions = [
    eq(workspaces.ownerId, ownerId),
    eq(workspaces.isArchived, query.archived === "true"),
  ];
  if (query.q)
    conditions.push(
      ilike(workspaces.name, "%" + query.q.replace(/[\\%_]/g, "\\$&") + "%"),
    );
  const edited = sql`date_trunc('milliseconds', ${workspaces.updatedAt})`;
  const alphabetic = query.sort === "name";
  if (query.cursor) {
    let cursor;
    try {
      cursor = z
        .object({ id: z.uuid(), key: z.string(), sort: z.literal(query.sort) })
        .parse(JSON.parse(Buffer.from(query.cursor, "base64url").toString()));
    } catch {
      throw new HttpError(400, "INVALID_CURSOR", "Invalid page cursor.");
    }
    const date = new Date(cursor.key);
    if (!alphabetic && Number.isNaN(date.valueOf()))
      throw new HttpError(400, "INVALID_CURSOR", "Invalid page cursor.");
    conditions.push(
      alphabetic
        ? or(
            gt(workspaces.name, cursor.key),
            and(eq(workspaces.name, cursor.key), gt(workspaces.id, cursor.id)),
          )!
        : or(
            sql`${edited} < ${date.toISOString()}::timestamptz`,
            and(
              sql`${edited} = ${date.toISOString()}::timestamptz`,
              lt(workspaces.id, cursor.id),
            ),
          )!,
    );
  }
  const rows = await db
    .select(summary)
    .from(workspaces)
    .where(and(...conditions))
    .orderBy(
      ...(alphabetic
        ? [asc(workspaces.name), asc(workspaces.id)]
        : [desc(edited), desc(workspaces.id)]),
    )
    .limit(query.limit + 1);
  const items = rows.slice(0, query.limit),
    last = items.at(-1);
  const [{ used }] = await db
    .select({ used: count() })
    .from(workspaces)
    .where(eq(workspaces.ownerId, ownerId));
  return {
    items,
    used,
    nextCursor:
      last && rows.length > query.limit
        ? Buffer.from(
            JSON.stringify({
              id: last.id,
              sort: query.sort,
              key: alphabetic ? last.name : last.updatedAt.toISOString(),
            }),
          ).toString("base64url")
        : null,
  };
}
export async function readBoard(db: Database, ownerId: string, id: string) {
  const board = await db.query.workspaces.findFirst({
    where: owned(ownerId, id),
  });
  if (!board) throw notFound();
  return board;
}
export async function createBoard(
  db: Database,
  ownerId: string,
  input: z.infer<typeof createWorkspaceSchema>,
  duplicateId?: string,
) {
  return db.transaction(async (tx) => {
    const [owner] = await tx
      .select()
      .from(users)
      .where(eq(users.id, ownerId))
      .for("update");
    const [{ total }] = await tx
      .select({ total: count() })
      .from(workspaces)
      .where(eq(workspaces.ownerId, ownerId));
    if (total >= owner.workspaceLimit)
      throw new HttpError(
        409,
        "QUOTA_REACHED",
        "Your workspace limit has been reached. Permanently delete an archived board to free a slot.",
      );
    const [source] = duplicateId
      ? await tx
          .select()
          .from(workspaces)
          .where(owned(ownerId, duplicateId))
          .for("share")
      : [];
    if (duplicateId && !source) throw notFound();
    const [board] = await tx
      .insert(workspaces)
      .values({
        ownerId,
        ...input,
        ...(source
          ? {
              name: source.name.slice(0, 113) + " (copy)",
              description: source.description,
              thumbnailKey: source.thumbnailKey,
              sceneData: source.sceneData,
              documentContent: source.documentContent,
            }
          : {}),
      })
      .returning();
    if (source) {
      const oldMap = z
        .record(z.string(), z.uuid())
        .parse(source.sceneData.assetIds ?? {});
      const newMap: Record<string, string> = {};
      for (const [fileId, assetId] of Object.entries(oldMap)) {
        const [original] = await tx
          .select()
          .from(assets)
          .where(
            and(
              eq(assets.id, assetId),
              eq(assets.workspaceId, source.id),
              eq(assets.ownerId, ownerId),
              eq(assets.status, "ready"),
            ),
          );
        if (!original)
          throw new HttpError(
            409,
            "MISSING_IMAGE",
            "A board image is missing.",
          );
        const id = randomUUID();
        await tx.insert(assets).values({
          ...original,
          id,
          workspaceId: board.id,
          storageKey: `users/${ownerId}/workspaces/${board.id}/images/${id}`,
        });
        newMap[fileId] = id;
      }
      if (Object.keys(newMap).length) {
        const sceneData = { ...source.sceneData, assetIds: newMap };
        await tx
          .update(workspaces)
          .set({ sceneData })
          .where(eq(workspaces.id, board.id));
        board.sceneData = sceneData;
      }
    }
    return board;
  });
}
export async function updateBoard(
  db: Database,
  ownerId: string,
  id: string,
  input: z.infer<typeof patchWorkspaceSchema>,
) {
  return db.transaction(async (tx) => {
    const [prior] = await tx
      .select()
      .from(workspaces)
      .where(owned(ownerId, id))
      .for("update");
    if (!prior) throw notFound();
    if (prior.isArchived)
      throw new HttpError(409, "ARCHIVED", "Restore this board to edit it.");
    if (prior.sceneVersion !== input.expectedVersion)
      throw new HttpError(
        409,
        "VERSION_CONFLICT",
        "This board changed in another session.",
      );
    await tx.insert(workspaceVersions).values({
      workspaceId: id,
      versionNumber: prior.sceneVersion,
      createdBy: ownerId,
      sceneData: prior.sceneData,
      documentContent: prior.documentContent,
    });
    if (input.sceneData) {
      const ids = [...new Set(Object.values(input.sceneData.assetIds ?? {}))];
      if (ids.length) {
        const ready = await tx
          .select({ id: assets.id })
          .from(assets)
          .where(
            and(
              eq(assets.workspaceId, id),
              eq(assets.ownerId, ownerId),
              eq(assets.status, "ready"),
              inArray(assets.id, ids),
            ),
          );
        if (ready.length !== ids.length)
          throw new HttpError(
            400,
            "INVALID_IMAGE",
            "One or more images do not belong to this board.",
          );
      }
    }
    const { expectedVersion, ...changes } = input;
    const [board] = await tx
      .update(workspaces)
      .set({
        ...changes,
        updatedAt: new Date(),
        sceneVersion: expectedVersion + 1,
        ...(input.sceneData
          ? { thumbnailKey: thumbnail(input.sceneData) }
          : {}),
      })
      .where(owned(ownerId, id))
      .returning();
    return board;
  });
}
export async function archiveBoard(
  db: Database,
  ownerId: string,
  id: string,
  archived: boolean,
) {
  const [board] = await db
    .update(workspaces)
    .set({
      isArchived: archived,
      archivedAt: archived ? new Date() : null,
      updatedAt: new Date(),
    })
    .where(owned(ownerId, id))
    .returning();
  if (!board) throw notFound();
  return board;
}
export async function deleteBoard(db: Database, ownerId: string, id: string) {
  return db.transaction(async (tx) => {
    const [board] = await tx
      .select({ archived: workspaces.isArchived })
      .from(workspaces)
      .where(owned(ownerId, id))
      .for("update");
    if (!board) throw notFound();
    if (!board.archived)
      throw new HttpError(
        409,
        "ARCHIVE_REQUIRED",
        "Archive the board before permanent deletion.",
      );
    const [pending] = await tx
      .select({ id: aiGenerations.id })
      .from(aiGenerations)
      .where(
        and(
          eq(aiGenerations.workspaceId, id),
          eq(aiGenerations.status, "pending"),
        ),
      )
      .limit(1);
    if (pending)
      throw new HttpError(
        409,
        "GENERATION_IN_PROGRESS",
        "Wait for this board’s AI request to finish before deleting it.",
      );
    await tx.delete(workspaces).where(owned(ownerId, id));
    return { id };
  });
}
