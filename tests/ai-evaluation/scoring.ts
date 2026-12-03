import { z } from "zod";
import { agentPlanSchema, diagramSchema, type Diagram } from "@collabai/shared";
import { applyScenePatch } from "@collabai/ai-engine";
import { layoutDiagram } from "../../frontend/lib/diagram-layout.js";
const common = {
  id: z.string().regex(/^[a-z0-9-]+$/),
  prompt: z.string().min(8).max(4000),
};
const graphCase = z.object({
  ...common,
  category: z.enum(["flowchart", "architecture", "wireframe", "rag"]),
  type: z.enum(["flowchart", "architecture", "mobile-mockup", "web-mockup"]),
  nodes: z.array(z.string().min(1)).min(2),
  edges: z.array(z.tuple([z.int().nonnegative(), z.int().nonnegative()])),
  source: z
    .object({ fileName: z.string(), text: z.string().min(20) })
    .optional(),
});
const modifyCase = z.object({
  ...common,
  category: z.literal("modification"),
  expected: z.discriminatedUnion("action", [
    z.object({
      action: z.literal("add-connection"),
      target: z.string(),
      term: z.string(),
    }),
    z.object({
      action: z.literal("rename"),
      target: z.string(),
      term: z.string(),
    }),
    z.object({
      action: z.literal("color"),
      target: z.string(),
      term: z.string(),
    }),
    z.object({
      action: z.literal("move"),
      target: z.string(),
      x: z.number(),
      y: z.number(),
    }),
    z.object({ action: z.literal("delete"), target: z.string() }),
  ]),
});
export const caseSet = z
  .array(z.union([graphCase, modifyCase]))
  .min(30)
  .superRefine((items, ctx) => {
    const ids = new Set(items.map((c) => c.id));
    if (ids.size !== items.length)
      ctx.addIssue({ code: "custom", message: "Duplicate case ID" });
    for (const category of [
      "flowchart",
      "architecture",
      "wireframe",
      "rag",
      "modification",
    ]) {
      if (items.filter((c) => c.category === category).length < 6)
        ctx.addIssue({
          code: "custom",
          message: "Missing category coverage: " + category,
        });
    }
    for (const c of items) {
      if (c.category === "modification") continue;
      if (
        c.edges.some(
          ([from, to]) =>
            from >= c.nodes.length || to >= c.nodes.length || from === to,
        )
      )
        ctx.addIssue({
          code: "custom",
          message: "Invalid expected edge in " + c.id,
        });
      if (c.category === "rag" && !c.source)
        ctx.addIssue({
          code: "custom",
          message: "Missing RAG evidence in " + c.id,
        });
    }
  });
export type EvaluationCase = z.infer<typeof caseSet>[number];
export type GraphCase = z.infer<typeof graphCase>;
export type ModifyCase = z.infer<typeof modifyCase>;
function words(text: string) {
  return text
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim();
}
function mentions(text: string, required: string) {
  return (" " + words(text) + " ").includes(" " + words(required) + " ");
}
function overlap(nodes: ReturnType<typeof layoutDiagram>) {
  let hits = 0;
  for (let i = 0; i < nodes.length; i++) {
    const a = nodes[i];
    for (const b of nodes.slice(i + 1)) {
      if (
        a.x < b.x + b.width &&
        b.x < a.x + a.width &&
        a.y < b.y + b.height &&
        b.y < a.y + a.height
      )
        hits++;
    }
  }
  return hits;
}
export function scoreDiagram(
  c: GraphCase,
  d: Diagram,
  expectedSourceIds: string[] = [],
) {
  const diagram = diagramSchema.parse(d);
  const labels = c.nodes.map(
    (term) =>
      new Set(
        diagram.nodes.filter((n) => mentions(n.label, term)).map((n) => n.id),
      ),
  );
  const foundNodes = labels.filter((group) => group.size > 0).length;
  const correctEdges = c.edges.filter(([a, b]) =>
    diagram.edges.some(
      (e) => labels[a].has(e.source) && labels[b].has(e.target),
    ),
  ).length;
  const overlappingPairs = overlap(layoutDiagram(diagram));
  const citations = diagram.sourceIds ?? [];
  const relevantCitations = citations.filter((id) =>
    expectedSourceIds.includes(id),
  ).length;
  const groundedness =
    c.category === "rag"
      ? {
          requiredFactsFound: foundNodes,
          requiredFacts: c.nodes.length,
          correctCitations: relevantCitations,
          returnedCitations: citations.length,
          citedEvidence:
            relevantCitations > 0 && relevantCitations === citations.length,
        }
      : null;
  return {
    schemaValid: true,
    nodeRecall: foundNodes / c.nodes.length,
    directedEdgeRecall: c.edges.length ? correctEdges / c.edges.length : null,
    overlappingPairs,
    groundedness,
    taskSuccess:
      diagram.type === c.type &&
      foundNodes === c.nodes.length &&
      correctEdges === c.edges.length &&
      overlappingPairs === 0 &&
      (!groundedness || groundedness.citedEvidence),
  };
}
export function baseScene() {
  const shapes = [
    ["gateway", "Gateway", 10],
    ["database", "Database", 350],
    ["legend", "Legend", 800],
  ] as const;
  return {
    elements: shapes.flatMap(([id, label, x]) => [
      {
        id,
        type: "rectangle",
        x,
        y: 60,
        width: 190,
        height: 80,
        backgroundColor: "#dbeafe",
        version: 1,
        boundElements: [{ id: id + "-text", type: "text" }],
      },
      {
        id: id + "-text",
        type: "text",
        x: x + 8,
        y: 88,
        width: 170,
        height: 24,
        version: 1,
        containerId: id,
        text: label,
        originalText: label,
      },
    ]),
  };
}
export function scorePatch(c: ModifyCase, value: unknown) {
  const plan = agentPlanSchema.parse(value),
    scene = baseScene(),
    result = applyScenePatch(scene, plan),
    target = c.expected.target,
    after = new Map(result.elements.map((e) => [e.id, e]));
  const groups = (id: string) => id === target || id === target + "-text";
  const untouched = scene.elements
    .filter((e) => !groups(e.id))
    .every((e) => JSON.stringify(after.get(e.id)) === JSON.stringify(e));
  const expected = c.expected;
  let actionCorrect = false;
  const item = after.get(target);
  if (expected.action === "rename")
    actionCorrect =
      words(String(after.get(target + "-text")?.text)) === words(expected.term);
  if (expected.action === "delete")
    actionCorrect = !item && !after.has(target + "-text");
  if (expected.action === "color")
    actionCorrect =
      String(item?.backgroundColor).toLowerCase() === expected.term;
  if (expected.action === "move")
    actionCorrect = item?.x === expected.x && item.y === expected.y;
  if (expected.action === "add-connection") {
    const container = result.elements.find(
      (e) => e.type === "text" && mentions(String(e.text), expected.term),
    )?.containerId;
    actionCorrect =
      typeof container === "string" &&
      result.elements.some(
        (e) =>
          e.type === "arrow" &&
          (e.startBinding as { elementId?: string } | null)?.elementId ===
            target &&
          (e.endBinding as { elementId?: string } | null)?.elementId ===
            container,
      );
  }
  const extraAdditions =
    expected.action === "add-connection"
      ? Math.max(0, plan.additions.length - 1) +
        Math.max(0, plan.connections.length - 1)
      : plan.additions.length + plan.connections.length;
  const unexpectedDeletes = plan.deletions.some(
    (id) => expected.action !== "delete" || !groups(id),
  );
  return {
    schemaValid: true,
    requestedActionCorrect: actionCorrect,
    unrelatedElementsPreserved: untouched,
    extraAdditions,
    taskSuccess:
      actionCorrect && untouched && !unexpectedDeletes && extraAdditions === 0,
  };
}
