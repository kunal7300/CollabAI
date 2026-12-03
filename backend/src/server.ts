import { createApp } from "./app.js";
import { readEnv } from "./config/env.js";
import { connectDatabase } from "./db/index.js";
import { clerkIdentity } from "./auth.js";
import { createStorage } from "./storage/index.js";
import { processDocument } from "./services/documents.js";
import { GeminiEmbeddings, GeminiEngine } from "@collabai/ai-engine";
import { expireRateLimits } from "./middleware/rate-limit.js";
import { recoverCredits } from "./services/generation.js";
const env = readEnv();
const database = env.DATABASE_URL
  ? connectDatabase(env.DATABASE_URL, env.DATABASE_POOL_SIZE)
  : undefined;
const storage = createStorage(env, database?.db);
const embeddings =
  env.GEMINI_API_KEY && env.GEMINI_EMBEDDING_MODEL
    ? new GeminiEmbeddings(env.GEMINI_API_KEY, env.GEMINI_EMBEDDING_MODEL)
    : undefined;
const ai =
  env.GEMINI_API_KEY && env.GEMINI_MODEL
    ? new GeminiEngine({
        apiKey: env.GEMINI_API_KEY,
        model: env.GEMINI_MODEL,
        maxOutputTokens: env.AI_MAX_OUTPUT_TOKENS,
        timeoutMs: env.AI_REQUEST_TIMEOUT_MS,
      })
    : undefined;
const server = createApp(env, {
  database: database?.db,
  ai,
  storage,
  embeddings,
  model: env.GEMINI_MODEL,
  diagramCost: env.AI_DIAGRAM_COST,
  identify: clerkIdentity(env),
}).listen(env.PORT);
server.on("listening", () =>
  console.info("CollabAI API listening on port", env.PORT),
);
server.on("error", async () => {
  console.error("Unable to start CollabAI API on port", env.PORT);
  await database?.pool.end();
  process.exitCode = 1;
});
if (database) {
  const recover = () =>
    void recoverCredits(database.db, new Date(Date.now() - 10 * 60_000)).catch(
      () => console.error("Credit recovery is unavailable."),
    );
  recover();
  const timer = setInterval(() => {
    recover();
    void expireRateLimits(database.db).catch(() =>
      console.error("Request window cleanup unavailable."),
    );
  }, 60_000);
  timer.unref();
  server.on("close", () => clearInterval(timer));
}
if (database && embeddings) {
  let busy = false;
  const tick = async () => {
    if (busy) return;
    busy = true;
    try {
      await processDocument(database.db, storage, embeddings);
    } catch {
      console.error("Document worker unavailable.");
    } finally {
      busy = false;
    }
  };
  const timer = setInterval(() => void tick(), 5000);
  timer.unref();
  server.once("close", () => clearInterval(timer));
}
server.requestTimeout = 65000;
server.headersTimeout = 15000;
for (const signal of ["SIGINT", "SIGTERM"])
  process.once(signal, () =>
    server.close(async () => {
      await database?.pool.end();
    }),
  );
