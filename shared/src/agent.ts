import { z } from "zod";
const id = z.string().min(1).max(160);
const coordinate = z.number().finite().min(-100000).max(100000);
const color = z.string().regex(/^#[a-f0-9]{6}$/i);
const changes = z
  .strictObject({
    x: coordinate.optional(),
    y: coordinate.optional(),
    width: z.number().min(16).max(4000).optional(),
    height: z.number().min(16).max(4000).optional(),
    text: z.string().min(1).max(300).optional(),
    strokeColor: color.optional(),
    backgroundColor: color.optional(),
  })
  .refine((value) => Object.keys(value).length > 0);
export const agentPlanSchema = z.strictObject({
  explanation: z.string().trim().min(1).max(2000),
  additions: z
    .array(
      z.strictObject({
        ref: id,
        type: z.enum(["rectangle", "diamond", "ellipse", "text"]),
        label: z.string().trim().min(1).max(300),
        x: coordinate,
        y: coordinate,
      }),
    )
    .max(20),
  connections: z
    .array(
      z.strictObject({
        from: id,
        to: id,
        label: z.string().max(120).optional(),
      }),
    )
    .max(30),
  updates: z.array(z.strictObject({ id, changes })).max(40),
  deletions: z.array(id).max(40),
});
export const agentInputSchema = z.strictObject({
  workspaceId: z.uuid(),
  requestId: z.uuid(),
  sceneVersion: z.int().positive(),
  prompt: z.string().trim().min(3).max(4000),
  selectedIds: z.array(id).max(100).default([]),
});
export const proposalSchema = z.object({
  proposalId: z.uuid(),
  baseVersion: z.int().positive(),
  plan: agentPlanSchema,
  creditBalance: z.int().nonnegative(),
});
export type AgentPlan = z.infer<typeof agentPlanSchema>;
export type AgentRequest = z.infer<typeof agentInputSchema>;
export type Proposal = z.infer<typeof proposalSchema>;
