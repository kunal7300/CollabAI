import { and, eq } from "drizzle-orm";
import type { Database } from "../db/index.js";
import { storedBlobs } from "../db/schema.js";
import {
  sha256,
  validateDigest,
  validateIds,
  type ManagedBlobs,
  type StoredBlob,
} from "./blobs.js";

export class PostgresBlobs implements ManagedBlobs {
  constructor(private db: Database) {}

  async put(owner: string, bytes: Buffer) {
    validateIds(owner);
    const digest = sha256(bytes);
    await this.db
      .insert(storedBlobs)
      .values({ ownerId: owner, digest, bytes })
      .onConflictDoNothing();
    return digest;
  }

  async get(owner: string, digest: string) {
    validateIds(owner);
    validateDigest(digest);
    const row = await this.db.query.storedBlobs.findFirst({
      where: and(
        eq(storedBlobs.ownerId, owner),
        eq(storedBlobs.digest, digest),
      ),
    });
    if (!row) throw new Error("Stored object not found.");
    const bytes = Buffer.from(row.bytes);
    if (sha256(bytes) !== digest)
      throw new Error("Stored content checksum mismatch.");
    return bytes;
  }

  async remove(owner: string, digest: string) {
    validateIds(owner);
    validateDigest(digest);
    await this.db
      .delete(storedBlobs)
      .where(
        and(eq(storedBlobs.ownerId, owner), eq(storedBlobs.digest, digest)),
      );
  }

  async *stored(): AsyncIterable<StoredBlob> {
    for (const row of await this.db
      .select({
        ownerId: storedBlobs.ownerId,
        digest: storedBlobs.digest,
        createdAt: storedBlobs.createdAt,
      })
      .from(storedBlobs))
      yield { owner: row.ownerId, digest: row.digest, modified: row.createdAt };
  }
}
