import { afterAll, beforeAll, describe, it, expect } from "vitest";
import request from "supertest";
import { testDatabase } from "./postgres.js";
import { createApp } from "../../backend/src/app.js";
import { readEnv } from "../../backend/src/config/env.js";
describe("read-only shares", () => {
  let db: Awaited<ReturnType<typeof testDatabase>>,
    app: ReturnType<typeof createApp>;
  beforeAll(async () => {
    db = await testDatabase();
    app = createApp(readEnv({}), {
      database: db.db,
      identify: async (name) => ({
        clerkId: name,
        name,
        email: name + "@example.test",
        imageUrl: null,
      }),
    });
  }, 60000);
  afterAll(async () => {
    await db?.close();
  });
  it("isolates link management and enforces revocation", async () => {
    const auth = { Authorization: "Bearer author" };
    const board = (
      await request(app)
        .post("/api/workspaces")
        .set(auth)
        .send({ name: "Share me" })
        .expect(201)
    ).body.data;
    const link = (
      await request(app)
        .post("/api/sharing")
        .set(auth)
        .send({ workspaceId: board.id })
        .expect(201)
    ).body.data;
    const path = "/api/sharing/view/" + link.token;
    const data = (await request(app).get(path).expect(200)).body.data;
    expect(data.name).toBe(board.name);
    expect(data).not.toHaveProperty("ownerId");
    await request(app).patch(path).send({ name: "new" }).expect(401);
    await request(app)
      .delete("/api/sharing/" + link.id)
      .set("Authorization", "Bearer outsider")
      .expect(404);
    await request(app)
      .delete("/api/sharing/" + link.id)
      .set(auth)
      .expect(200);
    await request(app).get(path).expect(404);
  });
});
