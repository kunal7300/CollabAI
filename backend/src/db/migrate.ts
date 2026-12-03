import { migrate } from "drizzle-orm/node-postgres/migrator";
import { resolve } from "node:path";
import { connectDatabase } from "./index.js";
const url = process.env.DATABASE_URL;
if (!url) throw new Error("DATABASE_URL is required");
const { db, pool } = connectDatabase(url);
try {
  await migrate(db, { migrationsFolder: resolve("src/db/migrations") });
  console.info("CollabAI migrations applied");
} finally {
  await pool.end();
}
