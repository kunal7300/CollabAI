import { PGlite } from "@electric-sql/pglite";
import { vector } from "@electric-sql/pglite/vector";
import { PGLiteSocketServer } from "@electric-sql/pglite-socket";
import { createServer } from "node:net";
import { once } from "node:events";
import { resolve } from "node:path";
import { migrate } from "drizzle-orm/node-postgres/migrator";
import { connectDatabase } from "../../backend/src/db/index.js";
export async function testDatabase() {
  const probe = createServer().listen(0, "127.0.0.1");
  await once(probe, "listening");
  const address = probe.address();
  if (!address || typeof address === "string")
    throw new Error("Local test port unavailable");
  await new Promise<void>((resolve) => probe.close(() => resolve()));
  const db = await PGlite.create({ extensions: { vector } });
  const server = new PGLiteSocketServer({
    db,
    host: "127.0.0.1",
    port: address.port,
  });
  await server.start();
  const client = connectDatabase(
    "postgres://postgres@127.0.0.1:" + address.port + "/postgres",
    1,
  );
  try {
    await migrate(client.db, {
      migrationsFolder: resolve("backend/src/db/migrations"),
    });
  } catch (error) {
    await client.pool.end();
    await server.stop();
    await db.close();
    throw error;
  }
  return {
    ...client,
    close: async () => {
      await client.pool.end();
      await server.stop();
      await db.close();
    },
  };
}
