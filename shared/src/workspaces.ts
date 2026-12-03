import { z } from "zod";
import { documentSchema } from "./document.js";
export const profileSchema = z.object({
  id: z.uuid(),
  name: z.string(),
  email: z.string(),
  imageUrl: z.string().nullable(),
  workspaceLimit: z.number().int(),
  aiCredits: z.number().int(),
});
export const workspaceSummarySchema = z.object({
  id: z.uuid(),
  name: z.string(),
  description: z.string(),
  isArchived: z.boolean(),
  sceneVersion: z.number().int(),
  thumbnailKey: z.string().nullable(),
  updatedAt: z.string(),
  createdAt: z.string(),
});
export const workspaceSchema = workspaceSummarySchema.extend({
  sceneData: z.record(z.string(), z.unknown()),
  documentContent: z.record(z.string(), z.unknown()),
});
export const listSchema = z.object({
  items: z.array(workspaceSummarySchema),
  nextCursor: z.string().nullable(),
  used: z.number().int(),
});
export const createWorkspaceSchema = z.strictObject({
  name: z.string().trim().min(1).max(120),
  description: z.string().trim().max(2000).optional(),
});
export const sceneSchema = z.strictObject({
  assetIds: z.record(z.string().max(160), z.uuid()).optional(),
  elements: z
    .array(
      z.record(z.string(), z.unknown()).and(
        z.object({
          id: z.string().min(1).max(160),
          type: z.string().min(1).max(50),
        }),
      ),
    )
    .max(12000),
  appState: z
    .object({
      viewBackgroundColor: z
        .string()
        .regex(/^#[0-9a-f]{3,8}$/i)
        .optional(),
    })
    .optional(),
});
export const patchWorkspaceSchema = z
  .strictObject({
    expectedVersion: z.number().int().positive(),
    name: z.string().trim().min(1).max(120).optional(),
    description: z.string().trim().max(2000).optional(),
    sceneData: sceneSchema.optional(),
    documentContent: documentSchema.optional(),
  })
  .refine((input) => Object.keys(input).length > 1, "Include a change");
export type Workspace = z.infer<typeof workspaceSchema>;
export type BoardSummary = z.infer<typeof workspaceSummarySchema>;
export type Profile = z.infer<typeof profileSchema>;
