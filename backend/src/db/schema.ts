import {
  pgTable,
  primaryKey,
  uuid,
  text,
  integer,
  timestamp,
  jsonb,
  boolean,
  index,
  uniqueIndex,
  vector,
  check,
  customType,
} from "drizzle-orm/pg-core";
import { sql } from "drizzle-orm";
export const rateLimitWindows = pgTable(
  "rate_limit_windows",
  {
    key: text("key").notNull(),
    windowStart: timestamp("window_start", { withTimezone: true }).notNull(),
    count: integer("count").notNull(),
  },
  (t) => [
    primaryKey({ columns: [t.key, t.windowStart] }),
    index("rate_windows_expiry").on(t.windowStart),
  ],
);
const id = () => uuid("id").primaryKey().defaultRandom();
const created = () =>
  timestamp("created_at", { withTimezone: true }).notNull().defaultNow();
const updated = () =>
  timestamp("updated_at", { withTimezone: true }).notNull().defaultNow();
const bytea = customType<{ data: Buffer; driverData: Buffer }>({
  dataType: () => "bytea",
});
export const users = pgTable(
  "users",
  {
    id: id(),
    clerkId: text("clerk_id").notNull().unique(),
    name: text("name").notNull(),
    email: text("email").notNull(),
    imageUrl: text("image_url"),
    workspaceLimit: integer("workspace_limit").notNull().default(10),
    aiCredits: integer("ai_credits").notNull().default(10),
    createdAt: created(),
    updatedAt: updated(),
  },
  (t) => [check("credits_nonnegative", sql`${t.aiCredits} >= 0`)],
);
export const storedBlobs = pgTable(
  "stored_blobs",
  {
    ownerId: uuid("owner_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    digest: text("digest").notNull(),
    bytes: bytea("bytes").notNull(),
    createdAt: created(),
  },
  (t) => [primaryKey({ columns: [t.ownerId, t.digest] })],
);
const owner = () =>
  uuid("owner_id")
    .notNull()
    .references(() => users.id, { onDelete: "cascade" });
export const workspaces = pgTable(
  "workspaces",
  {
    id: id(),
    ownerId: owner(),
    name: text("name").notNull(),
    description: text("description").notNull().default(""),
    thumbnailKey: text("thumbnail_key"),
    sceneData: jsonb("scene_data")
      .$type<Record<string, unknown>>()
      .notNull()
      .default({ elements: [] }),
    documentContent: jsonb("document_content")
      .$type<Record<string, unknown>>()
      .notNull()
      .default({ type: "doc", content: [] }),
    sceneVersion: integer("scene_version").notNull().default(1),
    isArchived: boolean("is_archived").notNull().default(false),
    archivedAt: timestamp("archived_at", { withTimezone: true }),
    createdAt: created(),
    updatedAt: updated(),
  },
  (t) => [index("workspace_owner_updated").on(t.ownerId, t.updatedAt, t.id)],
);
const workspace = () =>
  uuid("workspace_id")
    .notNull()
    .references(() => workspaces.id, { onDelete: "cascade" });
export const assets = pgTable("assets", {
  id: id(),
  workspaceId: workspace(),
  ownerId: owner(),
  storageKey: text("storage_key").unique().notNull(),
  originalName: text("original_name").notNull(),
  mimeType: text("mime_type").notNull(),
  sizeBytes: integer("size_bytes").notNull(),
  checksum: text("checksum"),
  status: text("status").notNull().default("pending"),
  createdAt: created(),
});
export const documents = pgTable(
  "documents",
  {
    id: id(),
    workspaceId: workspace(),
    ownerId: owner(),
    fileName: text("file_name").notNull(),
    storageKey: text("storage_key").notNull(),
    mimeType: text("mime_type").notNull(),
    sizeBytes: integer("size_bytes").notNull(),
    processingStatus: text("processing_status").notNull().default("pending"),
    pageCount: integer("page_count"),
    errorMessage: text("error_message"),
    createdAt: created(),
    updatedAt: updated(),
  },
  (t) => [
    index("documents_workspace_status").on(t.workspaceId, t.processingStatus),
  ],
);
export const documentChunks = pgTable(
  "document_chunks",
  {
    id: id(),
    documentId: uuid("document_id")
      .notNull()
      .references(() => documents.id, { onDelete: "cascade" }),
    workspaceId: workspace(),
    content: text("content").notNull(),
    embedding: vector("embedding", { dimensions: 768 }).notNull(),
    embeddingModel: text("embedding_model").notNull(),
    pageNumber: integer("page_number"),
    chunkIndex: integer("chunk_index").notNull(),
    metadata: jsonb("metadata"),
    createdAt: created(),
  },
  (t) => [
    uniqueIndex("document_chunk_position").on(t.documentId, t.chunkIndex),
    index("chunks_workspace_document").on(t.workspaceId, t.documentId),
  ],
);
export const aiGenerations = pgTable(
  "ai_generations",
  {
    id: id(),
    workspaceId: workspace(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    requestId: uuid("request_id").notNull(),
    generationType: text("generation_type").notNull(),
    prompt: text("prompt").notNull(),
    model: text("model").notNull(),
    output: jsonb("output"),
    status: text("status").notNull(),
    creditsUsed: integer("credits_used").notNull().default(0),
    inputTokens: integer("input_tokens"),
    outputTokens: integer("output_tokens"),
    latencyMs: integer("latency_ms"),
    errorCode: text("error_code"),
    createdAt: created(),
  },
  (t) => [
    uniqueIndex("generation_user_request").on(t.userId, t.requestId),
    index("generation_user_created").on(t.userId, t.createdAt),
  ],
);
export const conversationMessages = pgTable("conversation_messages", {
  id: id(),
  workspaceId: workspace(),
  userId: uuid("user_id")
    .notNull()
    .references(() => users.id, { onDelete: "cascade" }),
  role: text("role").notNull(),
  content: text("content").notNull(),
  metadata: jsonb("metadata"),
  createdAt: created(),
});
export const creditTransactions = pgTable(
  "credit_transactions",
  {
    id: id(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    generationId: uuid("generation_id").references(() => aiGenerations.id, {
      onDelete: "set null",
    }),
    requestId: uuid("request_id").notNull(),
    amount: integer("amount").notNull(),
    transactionType: text("transaction_type").notNull(),
    status: text("status").notNull(),
    createdAt: created(),
  },
  (t) => [
    uniqueIndex("credit_operation").on(
      t.userId,
      t.requestId,
      t.transactionType,
    ),
  ],
);
export const workspaceVersions = pgTable(
  "workspace_versions",
  {
    id: id(),
    workspaceId: workspace(),
    versionNumber: integer("version_number").notNull(),
    sceneData: jsonb("scene_data").notNull(),
    documentContent: jsonb("document_content").notNull(),
    createdBy: uuid("created_by")
      .notNull()
      .references(() => users.id),
    createdAt: created(),
  },
  (t) => [
    uniqueIndex("workspace_version_number").on(t.workspaceId, t.versionNumber),
  ],
);
export const workspaceShares = pgTable("workspace_shares", {
  id: id(),
  workspaceId: workspace(),
  tokenHash: text("token_hash").notNull().unique(),
  permission: text("permission").notNull().default("read"),
  expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
  revokedAt: timestamp("revoked_at", { withTimezone: true }),
  createdAt: created(),
});
export const processingJobs = pgTable("processing_jobs", {
  id: id(),
  documentId: uuid("document_id")
    .notNull()
    .unique()
    .references(() => documents.id, { onDelete: "cascade" }),
  status: text("status").notNull().default("pending"),
  attempts: integer("attempts").notNull().default(0),
  leaseUntil: timestamp("lease_until", { withTimezone: true }),
  error: text("error"),
  createdAt: created(),
  updatedAt: updated(),
});
