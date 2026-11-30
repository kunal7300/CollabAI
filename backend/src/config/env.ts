import { z } from "zod";
const origin = z.string().url().refine(value => {
  const url = new URL(value);
  return ["http:", "https:"].includes(url.protocol) && url.origin === value;
}, "Use an HTTP(S) origin without a trailing slash");
export const envSchema = z.object({
  PORT: z.coerce.number().int().min(1).max(65535).default(5000),
  FRONTEND_ORIGIN: origin.default("http://localhost:3000"),
  NODE_ENV: z.enum(["development","test","production"]).default("development"),
});
export function readEnv(input: NodeJS.ProcessEnv = process.env) {
  const result = envSchema.safeParse(input);
  if (!result.success) throw new Error("Invalid configuration for " + result.error.issues.map(i => i.path.join(".")).join(", "));
  return result.data;
}
export type Environment = ReturnType<typeof readEnv>;
