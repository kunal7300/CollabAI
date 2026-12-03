import { S3Client } from "@aws-sdk/client-s3";
import { LocalBlobs, type ManagedBlobs } from "./blobs.js";
import { S3Blobs } from "./s3.js";
import { PostgresBlobs } from "./postgres.js";
import type { Database } from "../db/index.js";
import type { Environment } from "../config/env.js";
export function createStorage(env: Environment, db?: Database): ManagedBlobs {
  if (env.STORAGE_PROVIDER === "local")
    return new LocalBlobs(env.LOCAL_STORAGE_PATH);
  if (env.STORAGE_PROVIDER === "postgres") {
    if (!db) throw Error("Postgres storage requires a database connection.");
    return new PostgresBlobs(db);
  }
  if (!env.AWS_REGION || !env.AWS_S3_BUCKET)
    throw Error("S3 requires AWS_REGION and AWS_S3_BUCKET.");
  return new S3Blobs(
    new S3Client({ region: env.AWS_REGION }),
    env.AWS_S3_BUCKET,
    env.S3_DOCUMENT_EVENTS,
  );
}
