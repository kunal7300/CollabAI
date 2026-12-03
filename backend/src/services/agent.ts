import { createHash } from "node:crypto";
import { and, eq, desc, sql } from "drizzle-orm";
import { z } from "zod";
import {
  agentPlanSchema,
  patchWorkspaceSchema,
  type AgentRequest,
} from "@collabai/shared";
import {
  applyScenePatch,
  planCanvasChanges,
  type GeminiEngine,
  type AgentContext,
} from "@collabai/ai-engine";
import { aiGenerations, documents, documentChunks } from "../db/schema.js";
import type { Database } from "../db/index.js";
import { chargedOperation } from "./generation.js";
import { readBoard, updateBoard } from "./workspaces.js";
import { HttpError } from "../middleware/errors.js";
const stored = z.object({
  baseVersion: z.int().positive(),
  plan: agentPlanSchema,
});
function summaries(scene: Record<string, unknown>, request: AgentRequest) {
  const all = (scene.elements ?? []) as (Record<string, unknown> & {
      id: string;
      type: string;
    })[],
    selected = new Set(request.selectedIds);
  const labels = new Map(
    all
      .filter((e) => e.type === "text" && typeof e.containerId === "string")
      .map((e) => [e.containerId, e.text]),
  );
  const keywords = request.prompt
    .toLocaleLowerCase()
    .split(/\W+/)
    .filter((w) => w.length > 2)
    .slice(0, 30);
  return all
    .filter((e) => !e.isDeleted)
    .map((e) => {
      const label = String(e.text ?? labels.get(e.id) ?? "").slice(0, 260);
      const score =
        (selected.has(e.id) || selected.has(String(e.containerId)) ? 100 : 0) +
        keywords.filter((word) => label.toLocaleLowerCase().includes(word))
          .length;
      return {
        score,
        element: {
          id: e.id,
          type: e.type,
          label,
          x: typeof e.x === "number" ? e.x : undefined,
          y: typeof e.y === "number" ? e.y : undefined,
          locked: !!e.locked,
          containerId:
            typeof e.containerId === "string" ? e.containerId : undefined,
        },
      };
    })
    .sort((a, b) => b.score - a.score)
    .slice(0, 100)
    .map((r) => r.element);
}
export async function proposeChanges(
  db: Database,
  uid: string,
  input: AgentRequest,
  engine: Pick<GeminiEngine, "text">,
  model: string,
  cost: number,
) {
  const board = await readBoard(db, uid, input.workspaceId);
  const fingerprint = createHash("sha256")
    .update(JSON.stringify(["modify", input]))
    .digest("hex");
  const result = await chargedOperation(
    db,
    uid,
    input,
    model,
    cost,
    "modify",
    fingerprint,
    "proposal",
    stored,
    async () => {
      const start = Date.now();
      const elements = summaries(board.sceneData, input);
      const recent = await db
        .select({ request: aiGenerations.prompt, result: aiGenerations.output })
        .from(aiGenerations)
        .where(
          and(
            eq(aiGenerations.workspaceId, board.id),
            eq(aiGenerations.userId, uid),
            eq(aiGenerations.generationType, "modify"),
            eq(aiGenerations.status, "succeeded"),
          ),
        )
        .orderBy(desc(aiGenerations.createdAt))
        .limit(16);
      const memory = recent.map((r) => {
        const record = z.object({ proposal: stored }).safeParse(r.result);
        return {
          request: r.request.slice(0, 200),
          explanation: record.success
            ? record.data.proposal.plan.explanation.slice(0, 250)
            : "",
        };
      });
      const context: AgentContext = {
        elements,
        selectedIds: input.selectedIds.filter((id) =>
          elements.some((e) => e.id === id),
        ),
        memory: {
          recent: memory
            .slice(0, 5)
            .reverse()
            .map((m) => m.request + " — " + m.explanation),
          older: memory
            .slice(5)
            .map((m) => m.explanation.split(/[.!?]/)[0].slice(0, 90))
            .join(". ")
            .slice(0, 600),
        },
        searchDocuments: async (query) => {
          const match = sql`to_tsvector('simple', ${documentChunks.content}) @@ plainto_tsquery('simple', ${query})`;
          return db
            .select({
              title: documents.fileName,
              text: sql<string>`left(${documentChunks.content}, 1000)`,
            })
            .from(documentChunks)
            .innerJoin(documents, eq(documents.id, documentChunks.documentId))
            .where(
              and(
                eq(documents.ownerId, uid),
                eq(documents.workspaceId, board.id),
                eq(documentChunks.workspaceId, board.id),
                eq(documents.processingStatus, "indexed"),
                match,
              ),
            )
            .limit(3);
        },
      };
      const plan = await planCanvasChanges(engine, input.prompt, context);
      try {
        applyScenePatch(board.sceneData, plan);
      } catch {
        throw new HttpError(
          422,
          "INVALID_PATCH",
          "The proposal contains an invalid or locked target.",
        );
      }
      return {
        value: { baseVersion: input.sceneVersion, plan },
        inputTokens: null,
        outputTokens: null,
        latencyMs: Date.now() - start,
      };
    },
  );
  return {
    proposalId: result.generationId,
    baseVersion: result.value.baseVersion,
    plan: result.value.plan,
    creditBalance: result.creditBalance,
  };
}
export async function approveChanges(
  db: Database,
  uid: string,
  workspaceId: string,
  proposalId: string,
) {
  const board = await readBoard(db, uid, workspaceId);
  const row = await db.query.aiGenerations.findFirst({
    where: and(
      eq(aiGenerations.id, proposalId),
      eq(aiGenerations.userId, uid),
      eq(aiGenerations.workspaceId, workspaceId),
      eq(aiGenerations.generationType, "modify"),
      eq(aiGenerations.status, "succeeded"),
    ),
  });
  if (!row) throw new HttpError(404, "NOT_FOUND", "Proposal not found.");
  const { proposal } = z.object({ proposal: stored }).parse(row.output);
  if (board.sceneVersion !== proposal.baseVersion)
    throw new HttpError(
      409,
      "VERSION_CONFLICT",
      "The board changed after this proposal. Preview a new proposal.",
    );
  const p = proposal.plan;
  if (
    !(
      p.additions.length +
      p.connections.length +
      p.updates.length +
      p.deletions.length
    )
  )
    throw new HttpError(
      400,
      "NO_CHANGES",
      "This proposal contains no board edits.",
    );
  let scene;
  try {
    scene = applyScenePatch(board.sceneData, p);
  } catch {
    throw new HttpError(
      422,
      "INVALID_PATCH",
      "The proposal no longer matches this board.",
    );
  }
  return updateBoard(
    db,
    uid,
    workspaceId,
    patchWorkspaceSchema.parse({
      expectedVersion: proposal.baseVersion,
      sceneData: scene,
    }),
  );
}
