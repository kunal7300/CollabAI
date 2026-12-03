import { beforeAll, afterAll, it, describe, expect } from "vitest";
import { testDatabase } from "./postgres.js";
import {
  readBoard,
  updateBoard,
  createBoard,
} from "../../backend/src/services/workspaces.js";
import { syncUser } from "../../backend/src/auth.js";
import { patchWorkspaceSchema } from "@collabai/shared";
describe("rich-text persistence", () => {
  let store: Awaited<ReturnType<typeof testDatabase>>;
  beforeAll(async () => {
    store = await testDatabase();
  }, 60000);
  afterAll(async () => {
    await store?.close();
  });
  it("validates new content and preserves it across a canvas update", async () => {
    const db = store.db,
      owner = await syncUser(db, {
        clerkId: "doc-owner",
        name: "Writer",
        email: "writer@example.test",
        imageUrl: null,
      });
    const board = await createBoard(db, owner.id, { name: "Notes" });
    const doc = {
      type: "doc",
      content: [
        {
          type: "heading",
          attrs: { level: 2, onclick: "ignored" },
          content: [{ type: "text", text: "Requirements" }],
        },
      ],
    };
    const saved = await updateBoard(
      db,
      owner.id,
      board.id,
      patchWorkspaceSchema.parse({ expectedVersion: 1, documentContent: doc }),
    );
    expect(saved.documentContent).toEqual({
      type: "doc",
      content: [{ ...doc.content[0], attrs: { level: 2 } }],
    });
    await updateBoard(db, owner.id, board.id, {
      expectedVersion: 2,
      sceneData: { elements: [] },
    });
    expect((await readBoard(db, owner.id, board.id)).documentContent).toEqual(
      saved.documentContent,
    );
    await expect(
      updateBoard(db, owner.id, board.id, {
        expectedVersion: 2,
        documentContent: doc,
      }),
    ).rejects.toMatchObject({ status: 409 });
  });
  it("rejects executable URL schemes in document marks", () => {
    expect(
      patchWorkspaceSchema.safeParse({
        expectedVersion: 1,
        documentContent: {
          type: "doc",
          content: [
            {
              type: "paragraph",
              content: [
                {
                  type: "text",
                  text: "x",
                  marks: [
                    { type: "link", attrs: { href: "javascript:alert(1)" } },
                  ],
                },
              ],
            },
          ],
        },
      }).success,
    ).toBe(false);
  });
});
