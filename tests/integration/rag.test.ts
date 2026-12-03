import { beforeAll, afterAll, describe, it, expect } from "vitest";
import { testDatabase } from "./postgres.js";
import { syncUser } from "../../backend/src/auth.js";
import { createBoard } from "../../backend/src/services/workspaces.js";
import {
  registerDocument,
  processDocument,
  retrieve,
} from "../../backend/src/services/documents.js";
import { createHash } from "node:crypto";
import { documentChunks } from "../../backend/src/db/schema.js";
describe("document retrieval in migrated PostgreSQL", () => {
  let store: Awaited<ReturnType<typeof testDatabase>>;
  beforeAll(async () => {
    store = await testDatabase();
  }, 60000);
  afterAll(async () => {
    await store?.close();
  });
  it("indexes real source text once, scopes searches and returns page references", async () => {
    const db = store.db;
    const user = await syncUser(db, {
        clerkId: "author",
        name: "Author",
        email: "a@example.test",
        imageUrl: null,
      }),
      stranger = await syncUser(db, {
        clerkId: "guest",
        name: "Guest",
        email: "b@example.test",
        imageUrl: null,
      });
    const board = await createBoard(db, user.id, { name: "Evidence" });
    const bytes = new Map<string, Buffer>();
    const blobs = {
      put: async (o: string, b: Buffer) => {
        const k = createHash("sha256").update(b).digest("hex");
        bytes.set(o + k, b);
        return k;
      },
      get: async (o: string, k: string) => bytes.get(o + k)!,
    };
    const embedding = {
      model: "test-only",
      embed: async (texts: string[]) =>
        texts.map(() =>
          Array.from({ length: 768 }, (_, i) => (i === 0 ? 1 : 0)),
        ),
    };
    const d = await registerDocument(
      db,
      blobs,
      user.id,
      board.id,
      "launch.txt",
      "text/plain",
      Buffer.from("The project launches on Wednesday after the review."),
    );
    await processDocument(db, blobs, embedding);
    expect(await processDocument(db, blobs, embedding)).toBe(false);
    const found = await retrieve(
      db,
      user.id,
      board.id,
      "When is launch?",
      [d.id],
      embedding,
    );
    expect(found[0].text).toContain("Wednesday");
    expect(found[0].page).toBe(1);
    expect((await db.select().from(documentChunks)).length).toBe(1);
    const { jsPDF } = await import("jspdf");
    const pdf = new jsPDF();
    pdf.text("Approval is due on Friday.", 20, 20);
    const source = await registerDocument(
      db,
      blobs,
      user.id,
      board.id,
      "approval.pdf",
      "application/pdf",
      Buffer.from(pdf.output("arraybuffer")),
    );
    await processDocument(db, blobs, embedding, source.id);
    const passages = await retrieve(
      db,
      user.id,
      board.id,
      "When is approval due?",
      [source.id],
      embedding,
    );
    expect(passages[0]).toMatchObject({
      page: 1,
      fileName: "approval.pdf",
      text: expect.stringContaining("Friday"),
    });
    await expect(
      retrieve(db, stranger.id, board.id, "When?", [d.id], embedding),
    ).rejects.toMatchObject({ status: 404 });
  }, 20000);
});
