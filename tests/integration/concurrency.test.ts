import { randomUUID } from "node:crypto";
import { resolve } from "node:path";
import { expect, it } from "vitest";
import { migrate } from "drizzle-orm/node-postgres/migrator";
import { eq } from "drizzle-orm";
import { connectDatabase } from "../../backend/src/db/index.js";
import { users } from "../../backend/src/db/schema.js";
import { syncUser } from "../../backend/src/auth.js";
import { createBoard } from "../../backend/src/services/workspaces.js";
import { generateDiagram } from "../../backend/src/services/generation.js";

const url = process.env.COLLABAI_RACE_DATABASE_URL;
it.skipIf(!url)(
  "serializes concurrent quota and credit requests across PostgreSQL connections",
  async () => {
    const { db, pool } = connectDatabase(url!, 5);
    try {
      await migrate(db, {
        migrationsFolder: resolve("backend/src/db/migrations"),
      });
      const user = await syncUser(db, {
        clerkId: randomUUID(),
        name: "Race fixture",
        email: "race@example.test",
        imageUrl: null,
      });
      await db
        .update(users)
        .set({ workspaceLimit: 1, aiCredits: 1 })
        .where(eq(users.id, user.id));
      const boards = await Promise.allSettled(
        [1, 2, 3].map((i) => createBoard(db, user.id, { name: "Race " + i })),
      );
      const saved = boards.filter((b) => b.status === "fulfilled");
      expect(saved).toHaveLength(1);
      for (const b of boards)
        if (b.status === "rejected")
          expect(b.reason.code).toBe("QUOTA_REACHED");
      const board = saved[0].value;
      let calls = 0;
      const results = await Promise.allSettled(
        [1, 2, 3].map(() =>
          generateDiagram(
            db,
            user.id,
            {
              requestId: randomUUID(),
              workspaceId: board.id,
              sceneVersion: 1,
              type: "flowchart",
              prompt: "A single step",
            },
            {
              generate: async () => {
                calls++;
                return {
                  diagram: {
                    type: "flowchart",
                    title: "Step",
                    nodes: [{ id: "one", type: "rectangle", label: "Start" }],
                    edges: [],
                  },
                  inputTokens: 1,
                  outputTokens: 1,
                  latencyMs: 1,
                };
              },
            },
            "test-only",
          ),
        ),
      );
      expect(calls).toBe(1);
      expect(results.filter((r) => r.status === "fulfilled")).toHaveLength(1);
      for (const r of results)
        if (r.status === "rejected")
          expect(r.reason.code).toBe("INSUFFICIENT_CREDITS");
    } finally {
      await pool.end();
    }
  },
  60000,
);
