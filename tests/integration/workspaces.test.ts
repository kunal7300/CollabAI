import { beforeAll, afterAll, describe, it, expect } from "vitest";
import { testDatabase } from "./postgres.js";
import { syncUser } from "../../backend/src/auth.js";
import { users } from "../../backend/src/db/schema.js";
import { eq } from "drizzle-orm";
import {
  createBoard,
  readBoard,
  updateBoard,
  archiveBoard,
  deleteBoard,
  listBoards,
  listQuery,
} from "../../backend/src/services/workspaces.js";
describe("workspace lifecycle and tenant isolation", () => {
  let storage: Awaited<ReturnType<typeof testDatabase>>,
    alice: string,
    bob: string;
  beforeAll(async () => {
    storage = await testDatabase();
    [alice, bob] = await Promise.all(
      ["owner", "other"].map(
        async (name) =>
          (
            await syncUser(storage.db, {
              clerkId: name,
              name,
              email: name + "@example.test",
              imageUrl: null,
            })
          ).id,
      ),
    );
  }, 60000);
  afterAll(async () => {
    await storage?.close();
  });
  it("creates, renames, reloads, duplicates, archives, restores and deletes", async () => {
    const db = storage.db,
      board = await createBoard(db, alice, { name: "First" });
    const edited = await updateBoard(db, alice, board.id, {
      name: "Renamed",
      expectedVersion: 1,
    });
    expect(edited.sceneVersion).toBe(2);
    expect((await readBoard(db, alice, board.id)).name).toBe("Renamed");
    await expect(
      updateBoard(db, alice, board.id, { name: "Stale", expectedVersion: 1 }),
    ).rejects.toMatchObject({ status: 409 });
    const copy = await createBoard(db, alice, { name: "Copy" }, board.id);
    expect(copy.id).not.toBe(board.id);
    for (const op of [
      () => readBoard(db, bob, board.id),
      () => createBoard(db, bob, { name: "Copy" }, board.id),
      () => archiveBoard(db, bob, board.id, true),
    ])
      await expect(op()).rejects.toMatchObject({ status: 404 });
    expect((await listBoards(db, bob, listQuery.parse({}))).items).toEqual([]);
    const first = await listBoards(db, alice, listQuery.parse({ limit: 1 }));
    expect(first.nextCursor).toBeTruthy();
    const second = await listBoards(
      db,
      alice,
      listQuery.parse({ limit: 1, cursor: first.nextCursor }),
    );
    expect(second.items[0].id).not.toBe(first.items[0].id);
    await expect(deleteBoard(db, alice, board.id)).rejects.toMatchObject({
      status: 409,
    });
    await archiveBoard(db, alice, board.id, true);
    expect(
      (await listBoards(db, alice, listQuery.parse({ archived: "true" })))
        .items[0].id,
    ).toBe(board.id);
    await archiveBoard(db, alice, board.id, false);
    await archiveBoard(db, alice, board.id, true);
    await deleteBoard(db, alice, board.id);
    await expect(readBoard(db, alice, board.id)).rejects.toMatchObject({
      status: 404,
    });
  });
  it("includes archived records in quota", async () => {
    const db = storage.db;
    await db.update(users).set({ workspaceLimit: 1 }).where(eq(users.id, bob));
    const board = await createBoard(db, bob, { name: "One" });
    await archiveBoard(db, bob, board.id, true);
    await expect(createBoard(db, bob, { name: "Two" })).rejects.toMatchObject({
      code: "QUOTA_REACHED",
    });
  });
});
