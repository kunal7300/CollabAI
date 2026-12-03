import { describe, it, expect, beforeAll, afterAll } from "vitest";
import { randomUUID } from "node:crypto";
import { diagramSchema } from "@collabai/shared";
import type { Diagram } from "@collabai/shared";
import { generateDiagram } from "../../backend/src/services/generation.js";
import { testDatabase } from "./postgres.js";
import { syncUser } from "../../backend/src/auth.js";
import { createBoard } from "../../backend/src/services/workspaces.js";
import { eq } from "drizzle-orm";
import { users } from "../../backend/src/db/schema.js";
const sample: Diagram = {
  title: "Example",
  type: "flowchart",
  nodes: [
    { id: "start", type: "ellipse", label: "Start" },
    { id: "end", type: "rectangle", label: "Finish" },
  ],
  edges: [{ source: "start", target: "end" }],
};
describe("canonical diagram and credit accounting", () => {
  let storage: Awaited<ReturnType<typeof testDatabase>>,
    owner: string,
    board: string;
  beforeAll(async () => {
    storage = await testDatabase();
    const user = await syncUser(storage.db, {
      clerkId: "test-engine",
      name: "Tester",
      email: "test@example.test",
      imageUrl: null,
    });
    owner = user.id;
    board = (await createBoard(storage.db, owner, { name: "Test board" })).id;
  }, 60000);
  afterAll(async () => {
    await storage?.close();
  });
  it("rejects duplicated nodes and dangling edges", () => {
    expect(
      diagramSchema.safeParse({
        ...sample,
        nodes: [sample.nodes[0], sample.nodes[0]],
      }).success,
    ).toBe(false);
    expect(
      diagramSchema.safeParse({
        ...sample,
        edges: [{ source: "start", target: "missing" }],
      }).success,
    ).toBe(false);
  });
  it("returns a validated preview and replays the same request without a second charge", async () => {
    let calls = 0;
    const provider = {
      generate: async () => {
        calls++;
        return {
          diagram: sample,
          inputTokens: 10,
          outputTokens: 20,
          latencyMs: 10,
        };
      },
    };
    const input = {
      requestId: randomUUID(),
      workspaceId: board,
      type: "flowchart" as const,
      prompt: "Map this process",
      sceneVersion: 1,
    };
    const a = await generateDiagram(
      storage.db,
      owner,
      input,
      provider,
      "test-only",
    );
    const b = await generateDiagram(
      storage.db,
      owner,
      input,
      provider,
      "test-only",
    );
    expect(b.generationId).toBe(a.generationId);
    expect(calls).toBe(1);
    expect(a.creditBalance).toBe(9);
  });
  it("refunds a failed provider call exactly once", async () => {
    const input = {
        requestId: randomUUID(),
        workspaceId: board,
        type: "flowchart" as const,
        prompt: "Test failure",
        sceneVersion: 1,
      },
      provider = {
        generate: async () => {
          throw Error("Fixture failure");
        },
      };
    await expect(
      generateDiagram(storage.db, owner, input, provider, "test-only"),
    ).rejects.toMatchObject({ code: "GENERATION_FAILED" });
    await expect(
      generateDiagram(storage.db, owner, input, provider, "test-only"),
    ).rejects.toMatchObject({ status: 409 });
    const user = await storage.db.query.users.findFirst({
      where: eq(users.id, owner),
    });
    expect(user!.aiCredits).toBe(9);
  });
});
