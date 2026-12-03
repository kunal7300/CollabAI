import { beforeAll, afterAll, describe, it, expect } from "vitest";
import request from "supertest";
import { testDatabase } from "./postgres.js";
import { createApp } from "../../backend/src/app.js";
import { readEnv } from "../../backend/src/config/env.js";
import { HttpError } from "../../backend/src/middleware/errors.js";
describe("private accounts in migrated PostgreSQL", () => {
  let storage: Awaited<ReturnType<typeof testDatabase>>,
    app: ReturnType<typeof createApp>;
  beforeAll(async () => {
    storage = await testDatabase();
    app = createApp(readEnv({}), {
      database: storage.db,
      identify: async (token) => {
        if (!["alice-session", "bob-session"].includes(token))
          throw new HttpError(401, "UNAUTHORIZED", "Invalid session");
        const name = token.split("-")[0];
        return {
          clerkId: "test_" + name,
          email: name + "@example.test",
          name,
          imageUrl: null,
        };
      },
    });
  }, 60000);
  afterAll(async () => {
    await storage?.close();
  });
  it("requires a verified session", async () => {
    await request(app).get("/api/users/me").expect(401);
    await request(app)
      .get("/api/users/me")
      .set("authorization", "Bearer invalid")
      .expect(401);
  });
  it("synchronizes idempotently and derives identity from session", async () => {
    const alice = (
      await request(app)
        .post("/api/users/sync")
        .set("authorization", "Bearer alice-session")
        .expect(200)
    ).body.data;
    const bob = (
      await request(app)
        .get("/api/users/me")
        .set("authorization", "Bearer bob-session")
        .expect(200)
    ).body.data;
    const again = (
      await request(app)
        .post("/api/users/sync")
        .set("authorization", "Bearer alice-session")
        .send({ userId: bob.id })
        .expect(200)
    ).body.data;
    expect(again.id).toBe(alice.id);
    expect(alice.id).not.toBe(bob.id);
    expect(alice.aiCredits).toBe(10);
  });
});
