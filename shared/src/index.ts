import { z } from "zod";
export const healthSchema = z.object({
  status: z.literal("ok"),
  service: z.literal("collabai-api"),
});
export const errorSchema = z.object({
  success: z.literal(false),
  error: z.object({ code: z.string(), message: z.string() }),
});
export const responseSchema = <T extends z.ZodType>(data: T) =>
  z.discriminatedUnion("success", [
    z.object({ success: z.literal(true), data }),
    errorSchema,
  ]);
export type Health = z.infer<typeof healthSchema>;
export * from "./workspaces.js";
export * from "./document.js";
export * from "./diagram.js";
export * from "./agent.js";
