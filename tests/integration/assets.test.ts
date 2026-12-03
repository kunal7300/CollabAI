import { afterAll, beforeAll, describe, it, expect } from "vitest";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { randomUUID } from "node:crypto";
import request from "supertest";
import { testDatabase } from "./postgres.js";
import { createApp } from "../../backend/src/app.js";
import { readEnv } from "../../backend/src/config/env.js";
import { LocalBlobs } from "../../backend/src/storage/blobs.js";
import { PostgresBlobs } from "../../backend/src/storage/postgres.js";
describe("private canvas images", () => {
  let db: Awaited<ReturnType<typeof testDatabase>>,
    app: ReturnType<typeof createApp>,
    dir: string;
  beforeAll(async () => {
    db = await testDatabase();
    dir = await mkdtemp(join(tmpdir(), "collabai-assets-"));
    app = createApp(readEnv({}), {
      database: db.db,
      storage: new LocalBlobs(dir),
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
    if (dir) await rm(dir, { recursive: true, force: true });
  });
  it("persists private image bytes in Postgres across storage instances", async () => {
    const board = (
      await request(app)
        .post("/api/workspaces")
        .set("Authorization", "Bearer database-artist")
        .send({ name: "Database image" })
        .expect(201)
    ).body.data;
    const owner = (
      await request(app)
        .get("/api/users/me")
        .set("Authorization", "Bearer database-artist")
        .expect(200)
    ).body.data.id;
    expect(board.id).toBeTruthy();
    const first = new PostgresBlobs(db.db);
    const second = new PostgresBlobs(db.db);
    const bytes = Buffer.from("private image bytes");
    const digest = await first.put(owner, bytes);
    expect(await second.get(owner, digest)).toEqual(bytes);
    await expect(second.get(randomUUID(), digest)).rejects.toThrow();
    const stored = [];
    for await (const item of second.stored()) stored.push(item);
    expect(stored.some((item) => item.digest === digest)).toBe(true);
    await second.remove(owner, digest);
    await expect(first.get(owner, digest)).rejects.toThrow();
  });
  it("inserts a canvas image with one request and keeps it private", async () => {
    const board = (
      await request(app)
        .post("/api/workspaces")
        .set("Authorization", "Bearer artist")
        .send({ name: "Quick image" })
        .expect(201)
    ).body.data;
    const png = Buffer.from(
      "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+/lP8AAAAASUVORK5CYII=",
      "base64",
    );
    const asset = (
      await request(app)
        .post("/api/uploads/inline")
        .query({ workspaceId: board.id, originalName: "Canvas image" })
        .set("Authorization", "Bearer artist")
        .set("Content-Type", "image/png")
        .send(png)
        .expect(201)
    ).body.data;
    const bytes = await request(app)
      .get("/api/uploads/" + asset.id)
      .set("Authorization", "Bearer artist")
      .expect(200);
    expect(bytes.body).toEqual(png);
    await request(app)
      .get("/api/uploads/" + asset.id)
      .set("Authorization", "Bearer other")
      .expect(404);
  });
  it("uploads, saves, reloads and duplicates an image with private access", async () => {
    const auth = { Authorization: "Bearer artist" },
      board = (
        await request(app)
          .post("/api/workspaces")
          .set(auth)
          .send({ name: "Drawing" })
          .expect(201)
      ).body.data;
    const png = Buffer.from(
      "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+/lP8AAAAASUVORK5CYII=",
      "base64",
    );
    const asset = (
      await request(app)
        .post("/api/uploads/presign")
        .set(auth)
        .send({
          workspaceId: board.id,
          originalName: "pixel.png",
          mimeType: "image/png",
          sizeBytes: png.length,
        })
        .expect(201)
    ).body.data;
    await request(app)
      .put("/api" + asset.uploadPath)
      .set(auth)
      .set("Content-Type", "image/png")
      .send(png)
      .expect(200);
    await request(app)
      .post("/api/uploads/complete")
      .set(auth)
      .send({ id: asset.id })
      .expect(200);
    await request(app)
      .get("/api/uploads/" + asset.id)
      .set("Authorization", "Bearer other")
      .expect(404);
    const sceneData = {
      elements: [
        {
          id: "shape",
          type: "image",
          fileId: "file",
          x: 2,
          y: 3,
          width: 4,
          height: 5,
        },
      ],
      assetIds: { file: asset.id },
    };
    await request(app)
      .patch("/api/workspaces/" + board.id)
      .set(auth)
      .send({ expectedVersion: 1, sceneData })
      .expect(200);
    const restored = (
      await request(app)
        .get("/api/workspaces/" + board.id)
        .set(auth)
        .expect(200)
    ).body.data;
    expect(restored.sceneData).toEqual(sceneData);
    await request(app)
      .delete("/api/uploads/" + asset.id)
      .set(auth)
      .expect(409);
    await request(app)
      .delete("/api/uploads/" + asset.id)
      .set("Authorization", "Bearer other")
      .expect(404);
    expect(restored.thumbnailKey).toContain("data:image/svg+xml");
    const copy = (
      await request(app)
        .post("/api/workspaces/" + board.id + "/duplicate")
        .set(auth)
        .expect(201)
    ).body.data;
    expect(copy.sceneData.assetIds.file).not.toBe(asset.id);
    const bytes = await request(app)
      .get("/api/uploads/" + copy.sceneData.assetIds.file)
      .set(auth)
      .expect(200);
    expect(bytes.body).toEqual(png);
  }, 20000);
});
