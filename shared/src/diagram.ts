import { z } from "zod";
export const diagramType = z.enum([
  "diagram",
  "flowchart",
  "architecture",
  "web-mockup",
  "mobile-mockup",
  "mind-map",
  "er",
  "sequence",
]);
const label = z.string().trim().min(1).max(240),
  nodeId = z.string().regex(/^[\w-]{1,64}$/);
export const diagramBase = z.object({
  title: label,
  type: diagramType,
  nodes: z
    .array(
      z.object({
        id: nodeId,
        type: z.enum(["rectangle", "diamond", "ellipse"]),
        label,
      }),
    )
    .min(1)
    .max(60),
  edges: z
    .array(
      z.object({
        source: nodeId,
        target: nodeId,
        label: z.string().max(160).optional(),
      }),
    )
    .max(120),
  sourceIds: z.array(z.uuid()).max(20).optional(),
});
export const diagramSchema = diagramBase.superRefine((d, ctx) => {
  const ids = new Set(d.nodes.map((n) => n.id));
  if (ids.size !== d.nodes.length)
    ctx.addIssue({ code: "custom", message: "Node IDs must be unique" });
  if (d.edges.some((e) => !ids.has(e.source) || !ids.has(e.target)))
    ctx.addIssue({ code: "custom", message: "Edge endpoint missing" });
});
export const generationInput = z.strictObject({
  workspaceId: z.uuid(),
  requestId: z.uuid(),
  type: diagramType,
  prompt: z.string().trim().min(3).max(5000),
  sceneVersion: z.int().positive(),
  documentIds: z.array(z.uuid()).max(20).optional(),
});
export type Diagram = z.infer<typeof diagramSchema>;
export const generationResult = z.object({
  generationId: z.uuid(),
  diagram: diagramSchema,
  creditBalance: z.int().nonnegative(),
  sourceIds: z.array(z.uuid()).default([]),
});
