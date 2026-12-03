import { and, eq, lt, or, asc, inArray, cosineDistance } from "drizzle-orm";
import {
  chunkPages,
  type GeminiEmbeddings,
  type PageText,
} from "@collabai/ai-engine";
import { documents, documentChunks, processingJobs } from "../db/schema.js";
import type { Database } from "../db/index.js";
import { readBoard } from "./workspaces.js";
import type { BlobStore } from "../storage/blobs.js";
import { HttpError } from "../middleware/errors.js";
export async function registerDocument(
  db: Database,
  store: BlobStore,
  ownerId: string,
  workspaceId: string,
  fileName: string,
  mimeType: string,
  bytes: Buffer,
) {
  const board = await readBoard(db, ownerId, workspaceId);
  if (board.isArchived)
    throw new HttpError(409, "ARCHIVED", "Restore the board before uploading.");
  if (!bytes.length || bytes.length > 10 * 1024 * 1024)
    throw new HttpError(
      413,
      "INVALID_SIZE",
      "Source files must be between 1 byte and 10 MB.",
    );
  if (mimeType === "application/pdf") {
    if (bytes.toString("ascii", 0, 5) !== "%PDF-")
      throw new HttpError(400, "INVALID_DOCUMENT", "Invalid PDF header.");
  } else {
    try {
      if (bytes.includes(0)) throw Error();
      new TextDecoder("utf8", { fatal: true }).decode(bytes);
    } catch {
      throw new HttpError(
        400,
        "INVALID_DOCUMENT",
        "Text sources must use UTF-8.",
      );
    }
  }
  const storageKey = await store.put(ownerId, bytes);
  return db.transaction(async (tx) => {
    const [doc] = await tx
      .insert(documents)
      .values({
        ownerId,
        workspaceId,
        fileName,
        mimeType,
        sizeBytes: bytes.length,
        storageKey,
      })
      .returning();
    await tx.insert(processingJobs).values({ documentId: doc.id });
    return doc;
  });
}
async function extract(bytes: Buffer, mime: string): Promise<PageText[]> {
  if (mime !== "application/pdf") {
    if (bytes.length > 800000) throw Error("Source exceeds text budget.");
    return [{ page: 1, text: bytes.toString("utf8") }];
  }
  const { getDocument } = await import("pdfjs-dist/legacy/build/pdf.mjs");
  const task = getDocument({
    data: new Uint8Array(bytes),
    useSystemFonts: false,
    stopAtErrors: true,
  });
  try {
    const pdf = await task.promise;
    if (pdf.numPages > 150) throw Error("Page limit exceeded.");
    const pages: PageText[] = [];
    let characters = 0;
    for (let n = 1; n <= pdf.numPages; n++) {
      const page = await pdf.getPage(n);
      const content = await page.getTextContent();
      const text = content.items
        .map((i) => ("str" in i ? i.str : ""))
        .join(" ");
      characters += text.length;
      if (characters > 400000) throw Error("Document text limit exceeded.");
      pages.push({ page: n, text });
      page.cleanup();
    }
    return pages;
  } finally {
    await task.destroy();
  }
}
export async function processDocument(
  db: Database,
  store: BlobStore,
  embed: Pick<GeminiEmbeddings, "embed" | "model">,
  documentId?: string,
) {
  const now = new Date();
  const job = await db.transaction(async (tx) => {
    const [item] = await tx
      .select()
      .from(processingJobs)
      .where(
        and(
          documentId ? eq(processingJobs.documentId, documentId) : undefined,
          or(
            eq(processingJobs.status, "pending"),
            and(
              eq(processingJobs.status, "processing"),
              lt(processingJobs.leaseUntil, now),
            ),
          ),
        ),
      )
      .orderBy(asc(processingJobs.createdAt))
      .limit(1)
      .for("update", { skipLocked: true });
    if (!item) return;
    const [claimed] = await tx
      .update(processingJobs)
      .set({
        status: "processing",
        leaseUntil: new Date(Date.now() + 1800000),
        attempts: item.attempts + 1,
        updatedAt: now,
      })
      .where(eq(processingJobs.id, item.id))
      .returning();
    await tx
      .update(documents)
      .set({ processingStatus: "processing" })
      .where(eq(documents.id, item.documentId));
    return claimed;
  });
  if (!job) return false;
  const doc = await db.query.documents.findFirst({
    where: eq(documents.id, job.documentId),
  });
  if (!doc) return false;
  const match = and(
    eq(processingJobs.id, job.id),
    eq(processingJobs.status, "processing"),
    eq(processingJobs.attempts, job.attempts),
  );
  try {
    if (job.attempts > 3) throw Error("Retry limit exceeded.");
    const pages = await extract(
        await store.get(doc.ownerId, doc.storageKey),
        doc.mimeType,
      ),
      chunks = await chunkPages(pages);
    const embeddings = await embed.embed(
      chunks.map((c) => c.content),
      "RETRIEVAL_DOCUMENT",
    );
    await db.transaction(async (tx) => {
      const [locked] = await tx
        .select()
        .from(processingJobs)
        .where(match)
        .for("update");
      if (!locked) return;
      await tx
        .delete(documentChunks)
        .where(eq(documentChunks.documentId, doc.id));
      for (let i = 0; i < chunks.length; i += 10)
        await tx
          .insert(documentChunks)
          .values(
            chunks
              .slice(i, i + 10)
              .map((c, j) => ({
                documentId: doc.id,
                workspaceId: doc.workspaceId,
                content: c.content,
                pageNumber: c.page,
                chunkIndex: c.index,
                embedding: embeddings[i + j],
                embeddingModel: embed.model,
              })),
          );
      await tx
        .update(documents)
        .set({
          pageCount: pages.length,
          processingStatus: "indexed",
          errorMessage: null,
          updatedAt: new Date(),
        })
        .where(eq(documents.id, doc.id));
      await tx
        .update(processingJobs)
        .set({
          status: "done",
          leaseUntil: null,
          error: null,
          updatedAt: new Date(),
        })
        .where(match);
    });
  } catch {
    await db.transaction(async (tx) => {
      const status = job.attempts >= 3 ? "failed" : "pending";
      const [changed] = await tx
        .update(processingJobs)
        .set({
          status,
          leaseUntil: null,
          error: "Document indexing failed.",
          updatedAt: new Date(),
        })
        .where(match)
        .returning({ id: processingJobs.id });
      if (changed)
        await tx
          .update(documents)
          .set({
            processingStatus: status,
            errorMessage: "Text extraction or embedding failed.",
            updatedAt: new Date(),
          })
          .where(eq(documents.id, doc.id));
    });
  }
  return true;
}
export async function retrieve(
  db: Database,
  owner: string,
  workspace: string,
  query: string,
  ids: string[],
  embed: Pick<GeminiEmbeddings, "embed" | "model">,
) {
  await readBoard(db, owner, workspace);
  if (ids.length) {
    const allowed = await db
      .select({ id: documents.id })
      .from(documents)
      .where(
        and(
          eq(documents.ownerId, owner),
          eq(documents.workspaceId, workspace),
          inArray(documents.id, ids),
        ),
      );
    if (allowed.length !== new Set(ids).size)
      throw new HttpError(404, "NOT_FOUND", "A source document was not found.");
  }
  const [embedding] = await embed.embed([query], "RETRIEVAL_QUERY");
  const distance = cosineDistance(documentChunks.embedding, embedding);
  const rows = await db
    .select({
      id: documentChunks.id,
      text: documentChunks.content,
      fileName: documents.fileName,
      page: documentChunks.pageNumber,
      distance,
    })
    .from(documentChunks)
    .innerJoin(documents, eq(documents.id, documentChunks.documentId))
    .where(
      and(
        eq(documents.ownerId, owner),
        eq(documents.workspaceId, workspace),
        eq(documents.processingStatus, "indexed"),
        eq(documentChunks.workspaceId, workspace),
        eq(documentChunks.embeddingModel, embed.model),
        ids.length ? inArray(documents.id, ids) : undefined,
      ),
    )
    .orderBy(asc(distance))
    .limit(5);
  return rows
    .filter(
      (r) => Number.isFinite(Number(r.distance)) && Number(r.distance) < 0.8,
    )
    .map(({ id, text, fileName, page }) => ({ id, text, fileName, page }));
}
