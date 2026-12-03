import { and, eq } from "drizzle-orm";
import { readEnv } from "../config/env.js";
import { connectDatabase } from "../db/index.js";
import { documents, assets } from "../db/schema.js";
import { createStorage } from "../storage/index.js";
const env = readEnv();
if (!env.DATABASE_URL)
  throw Error("Set DATABASE_URL for the storage installation.");
const apply = process.argv.includes("--apply-offline");
const { db, pool } = connectDatabase(env.DATABASE_URL, 1);
const storage = createStorage(env, db);
let candidates = 0;
try {
  for await (const item of storage.stored()) {
    if (Date.now() - item.modified.valueOf() < 86400000) continue;
    const image = await db.query.assets.findFirst({
      where: and(
        eq(assets.ownerId, item.owner),
        eq(assets.checksum, item.digest),
      ),
      columns: { id: true },
    });
    if (image) continue;
    const source = await db.query.documents.findFirst({
      where: and(
        eq(documents.ownerId, item.owner),
        eq(documents.storageKey, item.digest),
      ),
      columns: { id: true },
    });
    if (source) continue;
    candidates++;
    if (apply) await storage.remove(item.owner, item.digest);
  }
  console.info(
    JSON.stringify({ mode: apply ? "removed" : "dry-run", candidates }),
  );
} finally {
  await pool.end();
}
