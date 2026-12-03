import { readFile, mkdir, writeFile, mkdtemp, rm } from "node:fs/promises";
import { join, resolve } from "node:path";
import { tmpdir } from "node:os";
import { randomUUID } from "node:crypto";
import { performance } from "node:perf_hooks";
import {
  diagramSchema,
  generationInput,
  agentInputSchema,
} from "@collabai/shared";
import {
  caseSet,
  baseScene,
  scoreDiagram,
  scorePatch,
  type EvaluationCase,
} from "./scoring.js";
import type { Source } from "@collabai/ai-engine";

const raw = await readFile(new URL("./cases.json", import.meta.url), "utf8");
const cases = caseSet.parse(JSON.parse(raw));
const args = process.argv.slice(2);
if (args.some((a) => a !== "--live" && !a.startsWith("--case=")))
  throw Error("Supported flags are --live and --case=<case-id>.");
const filter = args.find((a) => a.startsWith("--case="))?.slice(7);
const selected = filter ? cases.filter((c) => c.id === filter) : cases;
if (!selected.length) throw Error("Unknown case ID.");
const fixtureId = "b4448b67-24c6-47df-9a58-b6668e7d2f00";
for (const c of cases) {
  const input = {
    workspaceId: fixtureId,
    requestId: randomUUID(),
    sceneVersion: 1,
    prompt: c.prompt,
  };
  if (c.category === "modification")
    agentInputSchema.parse({ ...input, selectedIds: [c.expected.target] });
  else
    generationInput.parse({
      ...input,
      type: c.type,
      documentIds: c.category === "rag" ? [fixtureId] : [],
    });
}
const coverage = Object.fromEntries(
  [...new Set(cases.map((c) => c.category))].map((k) => [
    k,
    cases.filter((c) => c.category === k).length,
  ]),
);
console.log(
  JSON.stringify(
    {
      mode: "offline-preflight",
      validatedCases: cases.length,
      coverage,
      providerCalls: 0,
    },
    null,
    2,
  ),
);
if (args.includes("--live")) await runLive(selected);
async function runLive(items: EvaluationCase[]) {
  const key = process.env.GEMINI_API_KEY,
    model = process.env.GEMINI_MODEL,
    embeddingModel = process.env.GEMINI_EMBEDDING_MODEL;
  if (!key || !model)
    throw Error(
      "Set GEMINI_API_KEY and GEMINI_MODEL in backend/.env for a live run.",
    );
  const needsRag = items.some((c) => c.category === "rag");
  if (needsRag && !embeddingModel)
    throw Error("RAG cases require GEMINI_EMBEDDING_MODEL.");
  const { GeminiEngine, GeminiEmbeddings, planCanvasChanges } =
    await import("@collabai/ai-engine");
  const engine = new GeminiEngine({
    apiKey: key,
    model,
    maxOutputTokens: 4096,
    timeoutMs: 60000,
  });
  const embeddings = needsRag
    ? new GeminiEmbeddings(key, embeddingModel!)
    : undefined;
  const { testDatabase } = await import("../integration/postgres.js");
  const pg = needsRag ? await testDatabase() : undefined;
  const folder = await mkdtemp(join(tmpdir(), "collabai-evaluation-"));
  const { LocalBlobs } = await import("../../backend/src/storage/blobs.js");
  const { registerDocument, processDocument, retrieve } =
    await import("../../backend/src/services/documents.js");
  const { createBoard } =
    await import("../../backend/src/services/workspaces.js");
  const { syncUser } = await import("../../backend/src/auth.js");
  const storage = new LocalBlobs(folder);
  const timestamp = new Date(),
    report: Record<string, unknown>[] = [];
  const outDir = resolve(".local/ai-evaluation");
  await mkdir(outDir, { recursive: true });
  const path = join(
    outDir,
    timestamp.toISOString().replaceAll(":", "-") + "-" + randomUUID() + ".json",
  );
  let failures = 0;
  try {
    const owner = pg
      ? await syncUser(pg.db, {
          clerkId: randomUUID(),
          name: "Evaluation",
          email: "evaluation@example.test",
          imageUrl: null,
        })
      : null;
    for (const c of items) {
      const started = performance.now();
      let stage = "generation";
      let metrics: Record<string, unknown> = {
        jsonValid: null,
        schemaValid: null,
        inputTokens: null,
        outputTokens: null,
      };
      let success = false;
      try {
        if (c.category === "modification") {
          const scene = baseScene();
          const elements = scene.elements.map((e) => ({
            id: e.id,
            type: e.type,
            x: e.x,
            y: e.y,
            label: "text" in e ? e.text : undefined,
            containerId: "containerId" in e ? e.containerId : undefined,
          }));
          const plan = await planCanvasChanges(engine, c.prompt, {
            elements,
            selectedIds: [c.expected.target],
            memory: { recent: [], older: "" },
            searchDocuments: async () => [],
          });
          const score = scorePatch(c, plan);
          metrics = { ...metrics, jsonValid: true, ...score };
          success = score.taskSuccess;
        } else {
          let sources: Source[] = [],
            expectedIds: string[] = [];
          if (c.category === "rag" && pg && owner && embeddings && c.source) {
            stage = "indexing";
            const board = await createBoard(pg.db, owner.id, { name: c.id });
            const fixture = c.source;
            for (const f of [
              fixture,
              {
                fileName: "unrelated.txt",
                text: "A completely separate note describes violet garden flowers and their watering schedule.",
              },
            ]) {
              const doc = await registerDocument(
                pg.db,
                storage,
                owner.id,
                board.id,
                f.fileName,
                "text/plain",
                Buffer.from(f.text),
              );
              await processDocument(pg.db, storage, embeddings, doc.id);
              const indexed = await pg.db.query.documents.findFirst({
                where: (d, op) => op.eq(d.id, doc.id),
              });
              if (indexed?.processingStatus !== "indexed")
                throw Error("Indexing failed.");
            }
            stage = "retrieval";
            sources = await retrieve(
              pg.db,
              owner.id,
              board.id,
              c.prompt,
              [],
              embeddings,
            );
            expectedIds = sources
              .filter((s) => s.fileName === fixture.fileName)
              .map((s) => s.id);
            metrics.retrievedSources = sources.length;
            metrics.requiredSourceRetrieved = expectedIds.length > 0;
          }
          stage = "generation";
          const result = await engine.generate(c.prompt, c.type, sources);
          metrics.inputTokens = result.inputTokens;
          metrics.outputTokens = result.outputTokens;
          metrics.providerGenerationMs = result.latencyMs;
          stage = "scoring";
          const score = scoreDiagram(
            c,
            diagramSchema.parse(result.diagram),
            expectedIds,
          );
          metrics = { ...metrics, jsonValid: true, ...score };
          success = score.taskSuccess;
        }
      } catch (e) {
        if (e instanceof SyntaxError) metrics.jsonValid = false;
        if (
          e instanceof SyntaxError ||
          (e instanceof Error &&
            (e.name === "ZodError" ||
              e.message.includes("invalid diagram twice")))
        )
          metrics.schemaValid = false;
        metrics.taskSuccess = false;
        metrics.failureStage = stage;
      }
      if (!success) failures++;
      report.push({
        id: c.id,
        category: c.category,
        latencyMs: Math.round(performance.now() - started),
        ...metrics,
      });
      // Keep results from completed cases if interrupted. The report contains no prompts, keys or model output.
      await writeFile(
        path,
        JSON.stringify(
          {
            mode: "live",
            model,
            embeddingModel: needsRag ? embeddingModel : null,
            startedAt: timestamp.toISOString(),
            selected: items.length,
            completed: report.length,
            passed: report.length - failures,
            failed: failures,
            cases: report,
          },
          null,
          2,
        ) + "\n",
      );
      console.log(c.id + " " + (success ? "PASS" : "FAIL"));
    }
  } finally {
    await pg?.close();
    await rm(folder, { force: true, recursive: true });
  }
  console.log("Saved " + path);
  if (failures) process.exitCode = 1;
}
