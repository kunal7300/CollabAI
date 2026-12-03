import { describe, it, expect } from "vitest";
import {
  scoreDiagram,
  scorePatch,
  baseScene,
  type GraphCase,
  type ModifyCase,
} from "./scoring.js";
import { planCanvasChanges } from "@collabai/ai-engine";
const c: GraphCase = {
  id: "fixture",
  category: "rag",
  type: "flowchart",
  prompt: "Test fixture",
  nodes: ["Amber", "Mica"],
  edges: [[0, 1]],
};
const sourceId = "d930665d-7d6c-4f87-903f-1eb231b046a2";
const graph = {
  title: "Fixture",
  type: "flowchart" as const,
  nodes: [
    { id: "a", type: "rectangle" as const, label: "Amber" },
    { id: "b", type: "rectangle" as const, label: "Mica" },
  ],
  edges: [{ source: "a", target: "b" }],
  sourceIds: [sourceId],
};
describe("evaluation scoring", () => {
  it("requires the expected direction, all terms, and cited source", () => {
    expect(scoreDiagram(c, graph, [sourceId]).taskSuccess).toBe(true);
    expect(
      scoreDiagram(c, { ...graph, edges: [{ source: "b", target: "a" }] }, [
        sourceId,
      ]).directedEdgeRecall,
    ).toBe(0);
    expect(scoreDiagram(c, graph, []).taskSuccess).toBe(false);
  });
  it("checks actual applied changes and preservation of unrelated elements", async () => {
    const request: ModifyCase = {
      id: "rename",
      category: "modification",
      prompt: "Rename Gateway to Router",
      expected: { action: "rename", target: "gateway", term: "Router" },
    };
    const plan = {
      explanation: "Rename the gateway label.",
      additions: [],
      connections: [],
      updates: [{ id: "gateway", changes: { text: "Router" } }],
      deletions: [],
    };
    const text = async (instruction: string) =>
      instruction.startsWith("Select applicable")
        ? JSON.stringify({ tools: ["updateElement"] })
        : JSON.stringify(plan);
    const observed = await planCanvasChanges({ text }, request.prompt, {
      elements: baseScene().elements,
      selectedIds: ["gateway"],
      memory: { recent: [], older: "" },
      searchDocuments: async () => [],
    });
    expect(scorePatch(request, observed).taskSuccess).toBe(true);
    expect(
      scorePatch(request, { ...plan, deletions: ["legend"] }).taskSuccess,
    ).toBe(false);
  });
});
