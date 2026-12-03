import { beforeAll, afterAll, describe, it, expect } from "vitest";
import { randomUUID } from "node:crypto";
import { testDatabase } from "./postgres.js";
import { syncUser } from "../../backend/src/auth.js";
import {
  createBoard,
  updateBoard,
  readBoard,
} from "../../backend/src/services/workspaces.js";
import {
  approveChanges,
  proposeChanges,
} from "../../backend/src/services/agent.js";
import { applyScenePatch } from "@collabai/ai-engine";
import type { AgentPlan } from "@collabai/shared";
import { createApp } from "../../backend/src/app.js";
import { readEnv } from "../../backend/src/config/env.js";
import request from "supertest";
import { assets } from "../../backend/src/db/schema.js";
import { GeminiEngine } from "@collabai/ai-engine";
const proposal: AgentPlan = {
  explanation: "Add a cache.",
  additions: [
    { ref: "cache", label: "Redis cache", type: "rectangle", x: 330, y: 30 },
  ],
  connections: [],
  updates: [],
  deletions: [],
};
describe("agent approvals and multimodal inputs", () => {
  let storage: Awaited<ReturnType<typeof testDatabase>>;
  beforeAll(async () => {
    storage = await testDatabase();
  }, 60000);
  afterAll(async () => {
    await storage?.close();
  });
  it("proposes before applying and rejects a replay against the newer scene", async () => {
    const db = storage.db,
      owner = await syncUser(db, {
        clerkId: "agent-user",
        name: "Author",
        email: "a@example.test",
        imageUrl: null,
      });
    const board = await createBoard(db, owner.id, { name: "Architecture" });
    const scene = {
      elements: [
        {
          id: "api",
          type: "rectangle",
          x: 0,
          y: 0,
          width: 100,
          height: 60,
          version: 1,
        },
      ],
    };
    const initial = await updateBoard(db, owner.id, board.id, {
      sceneData: scene,
      expectedVersion: 1,
    });
    const engine = {
      text: async (s: string) =>
        s.includes("Select applicable")
          ? JSON.stringify({ tools: ["getCanvasElements", "createShape"] })
          : JSON.stringify(proposal),
    };
    const out = await proposeChanges(
      db,
      owner.id,
      {
        workspaceId: board.id,
        requestId: randomUUID(),
        sceneVersion: initial.sceneVersion,
        prompt: "Add Redis caching",
        selectedIds: [],
      },
      engine,
      "test-only",
      1,
    );
    expect((await readBoard(db, owner.id, board.id)).sceneData).toEqual(scene);
    const updated = await approveChanges(
      db,
      owner.id,
      board.id,
      out.proposalId,
    );
    expect(updated.sceneData.elements).toContainEqual(scene.elements[0]);
    expect(JSON.stringify(updated.sceneData)).toContain("Redis cache");
    await expect(
      approveChanges(db, owner.id, board.id, out.proposalId),
    ).rejects.toMatchObject({ status: 409 });
    expect(() =>
      applyScenePatch(scene, {
        ...proposal,
        updates: [{ id: "missing", changes: { x: 1 } }],
      }),
    ).toThrow();
  });
  it("reads a registered private image and returns editable diagram nodes", async () => {
    const db = storage.db,
      identity = {
        clerkId: "vision",
        name: "Vision",
        email: "v@example.test",
        imageUrl: null,
      },
      owner = await syncUser(db, identity),
      board = await createBoard(db, owner.id, { name: "Sketch" });
    const png = Buffer.from(
      "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+/lP8AAAAASUVORK5CYII=",
      "base64",
    );
    const id = randomUUID();
    await db
      .insert(assets)
      .values({
        id,
        ownerId: owner.id,
        workspaceId: board.id,
        storageKey: id,
        originalName: "sketch.png",
        mimeType: "image/png",
        sizeBytes: png.length,
        checksum: "a".repeat(64),
        status: "ready",
      });
    class VisionFixture extends GeminiEngine {
      override generate: GeminiEngine["generate"] = async (
        _prompt,
        type,
        _sources,
        image,
      ) => {
        expect(image?.mimeType).toBe("image/png");
        return {
          diagram: {
            title: "Sketch",
            type,
            nodes: [{ id: "box", label: "Cache", type: "rectangle" }],
            edges: [],
          },
          inputTokens: 1,
          outputTokens: 1,
          latencyMs: 1,
        };
      };
    }
    const app = createApp(readEnv({}), {
      database: db,
      identify: async () => identity,
      storage: { put: async () => "", get: async () => png },
      ai: new VisionFixture({
        apiKey: "test-only",
        model: "fixture",
        timeoutMs: 1000,
        maxOutputTokens: 300,
      }),
      model: "test-only",
    });
    const res = await request(app)
      .post("/api/ai/image-to-diagram")
      .set("Authorization", "Bearer fixture")
      .send({
        workspaceId: board.id,
        requestId: randomUUID(),
        sceneVersion: 1,
        prompt: "Reconstruct this sketch",
        type: "architecture",
        assetId: id,
      })
      .expect(200);
    expect(res.body.data.diagram.nodes[0].label).toBe("Cache");
    expect(res.body.data.creditBalance).toBe(8);
  });
});
