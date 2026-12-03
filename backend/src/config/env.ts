import { z } from "zod";
const origin = z
  .string()
  .url()
  .refine((value) => {
    const url = new URL(value);
    return ["http:", "https:"].includes(url.protocol) && url.origin === value;
  }, "Use an HTTP(S) origin without a trailing slash");
export const envSchema = z
  .object({
    TRUST_PROXY_HOPS: z.coerce.number().int().min(0).max(1).default(0),
    RATE_LIMIT_PER_MINUTE: z.coerce
      .number()
      .int()
      .min(1)
      .max(100000)
      .default(240),
    AI_RATE_LIMIT_PER_MINUTE: z.coerce
      .number()
      .int()
      .min(1)
      .max(10000)
      .default(20),
    PORT: z.coerce.number().int().min(1).max(65535).default(5000),
    STORAGE_PROVIDER: z.enum(["local", "s3", "postgres"]).default("local"),
    LOCAL_STORAGE_PATH: z.string().min(1).default("./storage"),
    AWS_REGION: z.string().optional(),
    AWS_S3_BUCKET: z.string().optional(),
    S3_DOCUMENT_EVENTS: z
      .enum(["true", "false"])
      .default("false")
      .transform((v) => v === "true"),
    FRONTEND_ORIGIN: origin.default("http://localhost:3000"),
    DATABASE_POOL_SIZE: z.coerce.number().int().min(1).max(100).default(10),
    DATABASE_URL: z
      .string()
      .regex(/^postgres(ql)?:\/\//)
      .optional()
      .or(z.literal("")),
    GEMINI_API_KEY: z.string().optional(),
    GEMINI_EMBEDDING_MODEL: z.string().optional(),
    GEMINI_MODEL: z.string().optional(),
    AI_MAX_OUTPUT_TOKENS: z.coerce
      .number()
      .int()
      .min(256)
      .max(32000)
      .default(4096),
    AI_REQUEST_TIMEOUT_MS: z.coerce
      .number()
      .int()
      .min(1000)
      .max(120000)
      .default(60000),
    AI_DIAGRAM_COST: z.coerce.number().int().min(0).max(20).default(1),
    CLERK_SECRET_KEY: z.string().optional(),
    NODE_ENV: z
      .enum(["development", "test", "production"])
      .default("development"),
  })
  .superRefine((env, ctx) => {
    if (env.STORAGE_PROVIDER === "s3") {
      if (
        !env.AWS_REGION ||
        !/^([a-z]{2})-[a-z0-9-]+-\d+$/.test(env.AWS_REGION)
      )
        ctx.addIssue({
          code: "custom",
          path: ["AWS_REGION"],
          message: "S3 requires an AWS region",
        });
      if (
        !env.AWS_S3_BUCKET ||
        !/^(?!.*\.\.)(?!\d+\.\d+\.\d+\.\d+$)[a-z0-9][a-z0-9.-]{1,61}[a-z0-9]$/.test(
          env.AWS_S3_BUCKET,
        )
      )
        ctx.addIssue({
          code: "custom",
          path: ["AWS_S3_BUCKET"],
          message: "S3 requires a valid bucket name",
        });
    } else if (env.S3_DOCUMENT_EVENTS)
      ctx.addIssue({
        code: "custom",
        path: ["S3_DOCUMENT_EVENTS"],
        message: "S3 events require S3 storage",
      });
    if (env.STORAGE_PROVIDER === "postgres" && !env.DATABASE_URL)
      ctx.addIssue({
        code: "custom",
        path: ["DATABASE_URL"],
        message: "Postgres storage requires DATABASE_URL",
      });
  });
export function readEnv(input: NodeJS.ProcessEnv = process.env) {
  const result = envSchema.safeParse(input);
  if (!result.success)
    throw new Error(
      "Invalid configuration for " +
        result.error.issues.map((i) => i.path.join(".")).join(", "),
    );
  return result.data;
}
export type Environment = ReturnType<typeof readEnv>;
