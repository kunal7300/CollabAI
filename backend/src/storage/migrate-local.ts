import { readEnv } from "../config/env.js";
import { connectDatabase } from "../db/index.js";
import { LocalBlobs } from "./blobs.js";
import { PostgresBlobs } from "./postgres.js";

const env = readEnv();
if (!env.DATABASE_URL) throw Error("DATABASE_URL is required.");
const { db, pool } = connectDatabase(env.DATABASE_URL, 2);
const source = new LocalBlobs(env.LOCAL_STORAGE_PATH);
const target = new PostgresBlobs(db);
let copied = 0;
try {
  for await (const item of source.stored()) {
    const bytes = await source.get(item.owner, item.digest);
    const digest = await target.put(item.owner, bytes);
    if (digest !== item.digest)
      throw Error("Blob checksum changed during migration.");
    if (!(await target.get(item.owner, digest)).equals(bytes))
      throw Error("Stored blob differs from its local source.");
    copied++;
  }
  console.info(`Copied ${copied} local objects to Postgres.`);
} finally {
  await pool.end();
}
