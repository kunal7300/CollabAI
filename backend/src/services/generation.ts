import { createHash } from "node:crypto";
import { and, desc, eq, lt, sql } from "drizzle-orm";
import { z } from "zod";
import { generationInput, diagramSchema } from "@collabai/shared";
import type { GeminiEngine, Source } from "@collabai/ai-engine";
import type { Database } from "../db/index.js";
import {
  aiGenerations,
  users,
  creditTransactions,
  workspaces,
} from "../db/schema.js";
import { owned } from "./workspaces.js";
import { HttpError } from "../middleware/errors.js";
export type DiagramRequest = z.infer<typeof generationInput>;
export async function refund(db: Database, generationId: string, code: string) {
  await db.transaction(async (tx) => {
    const [row] = await tx
      .update(aiGenerations)
      .set({ status: "failed", errorCode: code })
      .where(
        and(
          eq(aiGenerations.id, generationId),
          eq(aiGenerations.status, "pending"),
        ),
      )
      .returning();
    if (!row) return;
    await tx
      .update(users)
      .set({ aiCredits: sql`${users.aiCredits} + ${row.creditsUsed}` })
      .where(eq(users.id, row.userId));
    await tx.insert(creditTransactions).values({
      userId: row.userId,
      generationId: row.id,
      requestId: row.requestId,
      amount: row.creditsUsed,
      transactionType: "refund",
      status: "posted",
    });
  });
}
export async function recoverCredits(db: Database, olderThan: Date) {
  const rows = await db
    .select({ id: aiGenerations.id })
    .from(aiGenerations)
    .where(
      and(
        eq(aiGenerations.status, "pending"),
        lt(aiGenerations.createdAt, olderThan),
      ),
    )
    .limit(100);
  for (const r of rows) await refund(db, r.id, "RESERVATION_EXPIRED");
}
export async function generateDiagram(
  db: Database,
  userId: string,
  input: DiagramRequest,
  engine: Pick<GeminiEngine, "generate">,
  model: string,
  options: {
    cost?: number;
    sources?: Source[];
    image?: { mimeType: string; data: string };
    operation?: string;
  } = {},
) {
  const cost = options.cost ?? 1,
    operation = options.operation ?? input.type;
  const fingerprint = createHash("sha256")
    .update(
      JSON.stringify([
        input,
        operation,
        options.image
          ? createHash("sha256").update(options.image.data).digest("hex")
          : null,
      ]),
    )
    .digest("hex");
  const charged = await chargedOperation(
    db,
    userId,
    input,
    model,
    cost,
    operation,
    fingerprint,
    "diagram",
    diagramSchema,
    async () => {
      const result = await engine.generate(
        input.prompt,
        input.type,
        options.sources ?? [],
        options.image,
      );
      return { ...result, value: result.diagram };
    },
  );
  return {
    generationId: charged.generationId,
    diagram: charged.value,
    creditBalance: charged.creditBalance,
    sourceIds: charged.value.sourceIds ?? [],
  };
}
export async function chargedOperation<T>(
  db: Database,
  userId: string,
  input: Pick<
    DiagramRequest,
    "requestId" | "workspaceId" | "sceneVersion" | "prompt"
  >,
  model: string,
  cost: number,
  operation: string,
  fingerprint: string,
  field: "diagram" | "proposal",
  schema: z.ZodType<T>,
  run: () => Promise<{
    value: T;
    inputTokens: number | null;
    outputTokens: number | null;
    latencyMs: number;
  }>,
) {
  const reservation = await db.transaction(async (tx) => {
    const [owner] = await tx
      .select()
      .from(users)
      .where(eq(users.id, userId))
      .for("update");
    const [board] = await tx
      .select()
      .from(workspaces)
      .where(owned(userId, input.workspaceId))
      .for("share");
    if (!board) throw new HttpError(404, "NOT_FOUND", "Board not found.");
    const existing = await tx.query.aiGenerations.findFirst({
      where: and(
        eq(aiGenerations.userId, userId),
        eq(aiGenerations.requestId, input.requestId),
      ),
    });
    if (existing) {
      const payload = existing.output as Record<string, unknown>;
      if (payload?.fingerprint !== fingerprint)
        throw new HttpError(
          409,
          "REQUEST_MISMATCH",
          "Request ID already used.",
        );
      if (existing.status === "succeeded")
        return {
          previous: {
            generationId: existing.id,
            value: schema.parse(payload[field]),
            creditBalance: owner.aiCredits,
          },
        };
      throw new HttpError(
        409,
        "REQUEST_" + existing.status.toUpperCase(),
        "This request is " + existing.status + ".",
      );
    }
    if (board.isArchived || board.sceneVersion !== input.sceneVersion)
      throw new HttpError(
        409,
        "VERSION_CONFLICT",
        "Save and reload this board before generating.",
      );
    if (owner.aiCredits < cost)
      throw new HttpError(
        409,
        "INSUFFICIENT_CREDITS",
        "There are not enough credits for this request.",
      );
    const [row] = await tx
      .insert(aiGenerations)
      .values({
        workspaceId: board.id,
        userId,
        requestId: input.requestId,
        prompt: input.prompt,
        generationType: operation,
        model,
        output: { fingerprint },
        status: "pending",
        creditsUsed: cost,
      })
      .returning({ id: aiGenerations.id });
    await tx
      .update(users)
      .set({ aiCredits: owner.aiCredits - cost })
      .where(eq(users.id, userId));
    await tx.insert(creditTransactions).values({
      userId,
      generationId: row.id,
      requestId: input.requestId,
      amount: -cost,
      transactionType: "reserve",
      status: "posted",
    });
    return { id: row.id };
  });
  if (reservation.previous) return reservation.previous;
  const generationId = reservation.id!;
  try {
    const result = await run();
    return await db.transaction(async (tx) => {
      const value = schema.parse(result.value);
      const [row] = await tx
        .update(aiGenerations)
        .set({
          output: { fingerprint, [field]: value },
          status: "succeeded",
          inputTokens: result.inputTokens,
          outputTokens: result.outputTokens,
          latencyMs: result.latencyMs,
        })
        .where(
          and(
            eq(aiGenerations.id, generationId),
            eq(aiGenerations.status, "pending"),
          ),
        )
        .returning({ id: aiGenerations.id });
      if (!row)
        throw new HttpError(
          409,
          "RESERVATION_EXPIRED",
          "The generation reservation has expired.",
        );
      await tx.insert(creditTransactions).values({
        userId,
        generationId,
        requestId: input.requestId,
        amount: 0,
        transactionType: "finalize",
        status: "posted",
      });
      const [owner] = await tx
        .select({ balance: users.aiCredits })
        .from(users)
        .where(eq(users.id, userId));
      return {
        generationId,
        value,
        creditBalance: owner.balance,
      };
    });
  } catch (error) {
    await refund(db, generationId, "GENERATION_FAILED");
    if (error instanceof HttpError) throw error;
    throw new HttpError(
      503,
      "GENERATION_FAILED",
      "Generation failed. Reserved credits were returned.",
    );
  }
}
export async function history(
  db: Database,
  userId: string,
  workspaceId: string,
) {
  return db
    .select({
      id: aiGenerations.id,
      prompt: aiGenerations.prompt,
      status: aiGenerations.status,
      createdAt: aiGenerations.createdAt,
      output: aiGenerations.output,
    })
    .from(aiGenerations)
    .where(
      and(
        eq(aiGenerations.userId, userId),
        eq(aiGenerations.workspaceId, workspaceId),
      ),
    )
    .orderBy(desc(aiGenerations.createdAt))
    .limit(30);
}
