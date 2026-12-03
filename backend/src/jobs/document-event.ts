import { eq, and } from "drizzle-orm";
import { z } from "zod";
import { GeminiEmbeddings } from "@collabai/ai-engine";
import { readEnv } from "../config/env.js";
import { connectDatabase } from "../db/index.js";
import { documents } from "../db/schema.js";
import { createStorage } from "../storage/index.js";
import { processDocument } from "../services/documents.js";

const eventSchema = z.object({
  Records: z
    .array(
      z.object({
        s3: z.object({
          bucket: z.object({ name: z.string() }),
          object: z.object({ key: z.string() }),
        }),
      }),
    )
    .max(100),
});
export async function handler(event: unknown) {
  const env = readEnv(),
    records = eventSchema.parse(event).Records;
  if (
    env.STORAGE_PROVIDER !== "s3" ||
    !env.DATABASE_URL ||
    !env.GEMINI_API_KEY ||
    !env.GEMINI_EMBEDDING_MODEL
  )
    throw Error(
      "Document worker requires database, storage and embedding configuration.",
    );
  const { db, pool } = connectDatabase(env.DATABASE_URL, 1),
    storage = createStorage(env, db),
    embed = new GeminiEmbeddings(
      env.GEMINI_API_KEY,
      env.GEMINI_EMBEDDING_MODEL,
    );
  try {
    for (const { s3 } of records) {
      if (s3.bucket.name !== env.AWS_S3_BUCKET) continue;
      const parts = decodeURIComponent(s3.object.key).split("/");
      if (
        parts.length !== 4 ||
        parts[0] !== "document-jobs" ||
        !parts[3].endsWith(".json")
      )
        continue;
      const ids = z
        .tuple([z.uuid(), z.uuid(), z.uuid()])
        .safeParse([parts[1], parts[2], parts[3].slice(0, -5)]);
      if (!ids.success) continue;
      const [owner, workspace, id] = ids.data;
      const registered = await db.query.documents.findFirst({
        where: and(
          eq(documents.id, id),
          eq(documents.ownerId, owner),
          eq(documents.workspaceId, workspace),
        ),
      });
      if (registered) {
        await processDocument(db, storage, embed, id);
        const state = await db.query.documents.findFirst({
          where: eq(documents.id, id),
        });
        if (state?.processingStatus === "pending")
          throw Error("Indexing will be retried.");
      }
    }
  } finally {
    await pool.end();
  }
}
