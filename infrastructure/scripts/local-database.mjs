import { mkdir } from "node:fs/promises";
import { resolve } from "node:path";
import { PGlite } from "@electric-sql/pglite";
import { vector } from "@electric-sql/pglite/vector";
import { PGLiteSocketServer } from "@electric-sql/pglite-socket";
import { drizzle } from "drizzle-orm/pglite";
import { migrate } from "drizzle-orm/pglite/migrator";
const directory = resolve(".local/postgres");
await mkdir(directory, { recursive: true });
const engine = await PGlite.create(directory, { extensions: { vector } });
try {
  await migrate(drizzle(engine), {
    migrationsFolder: resolve("backend/src/db/migrations"),
  });
  const server = new PGLiteSocketServer({
    db: engine,
    host: "127.0.0.1",
    port: 55433,
  });
  await server.start();
  console.info("Local CollabAI database ready on 127.0.0.1:55433");
  let stopping = false;
  async function close() {
    if (stopping) return;
    stopping = true;
    await server.stop();
    await engine.close();
  }
  process.once("SIGTERM", close);
  process.once("SIGINT", close);
} catch (error) {
  await engine.close();
  throw error;
}
