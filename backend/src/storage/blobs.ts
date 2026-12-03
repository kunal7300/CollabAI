import { createHash, randomUUID } from "node:crypto";
import {
  mkdir,
  opendir,
  readFile,
  rename,
  stat,
  unlink,
  writeFile,
} from "node:fs/promises";
import { dirname, resolve } from "node:path";
import { HttpError } from "../middleware/errors.js";
export const imageTypes = [
  "image/png",
  "image/jpeg",
  "image/webp",
  "image/gif",
] as const;
export function verifyImage(data: Buffer, mime: string) {
  const valid =
    mime === "image/png"
      ? data
          .subarray(0, 8)
          .equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]))
      : mime === "image/jpeg"
        ? data[0] === 255 && data[1] === 216 && data[2] === 255
        : mime === "image/webp"
          ? data.toString("ascii", 0, 4) === "RIFF" &&
            data.toString("ascii", 8, 12) === "WEBP"
          : mime === "image/gif"
            ? ["GIF87a", "GIF89a"].includes(data.toString("ascii", 0, 6))
            : false;
  if (!valid)
    throw new HttpError(
      400,
      "INVALID_IMAGE",
      "Image contents do not match their declared type.",
    );
}
export const uuidPattern =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export function validateIds(...ids: string[]) {
  if (ids.some((id) => !uuidPattern.test(id)))
    throw new Error("Invalid storage identifier.");
}
export function validateDigest(digest: string) {
  if (!/^[0-9a-f]{64}$/.test(digest))
    throw new Error("Invalid content digest.");
}
export const sha256 = (bytes: Buffer) =>
  createHash("sha256").update(bytes).digest("hex");
export interface UploadRegistration {
  ownerId: string;
  workspaceId: string;
  id: string;
  mimeType: string;
  sizeBytes: number;
}
export interface PostPolicy {
  url: string;
  fields: Record<string, string>;
}
export interface StoredBlob {
  owner: string;
  digest: string;
  modified: Date;
}
export interface BlobStore {
  put(owner: string, data: Buffer): Promise<string>;
  get(owner: string, digest: string): Promise<Buffer>;
  presignUpload?(registration: UploadRegistration): Promise<PostPolicy>;
  readUpload?(registration: UploadRegistration): Promise<Buffer>;
  discardUpload?(registration: UploadRegistration): Promise<void>;
  signalDocument?(
    owner: string,
    workspace: string,
    document: string,
  ): Promise<void>;
}
export interface ManagedBlobs extends BlobStore {
  stored(): AsyncIterable<StoredBlob>;
  remove(owner: string, digest: string): Promise<void>;
}
export class LocalBlobs implements ManagedBlobs {
  constructor(private root: string) {}
  private file(owner: string, digest: string) {
    validateIds(owner);
    validateDigest(digest);
    return resolve(this.root, owner, digest);
  }
  async put(owner: string, data: Buffer) {
    const digest = sha256(data),
      file = this.file(owner, digest);
    await mkdir(dirname(file), { recursive: true });
    const tmp = file + "." + randomUUID();
    try {
      await writeFile(tmp, data, { flag: "wx" });
      await rename(tmp, file);
    } finally {
      await unlink(tmp).catch(() => {});
    }
    return digest;
  }
  async get(owner: string, digest: string) {
    const data = await readFile(this.file(owner, digest));
    if (sha256(data) !== digest)
      throw new Error("Stored content checksum mismatch.");
    return data;
  }
  async remove(owner: string, digest: string) {
    await unlink(this.file(owner, digest)).catch(
      (error: NodeJS.ErrnoException) => {
        if (error.code !== "ENOENT") throw error;
      },
    );
  }
  async *stored(): AsyncIterable<StoredBlob> {
    let directory;
    try {
      directory = await opendir(resolve(this.root));
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code === "ENOENT") return;
      throw error;
    }
    for await (const entry of directory) {
      if (!entry.isDirectory() || !uuidPattern.test(entry.name)) continue;
      for await (const item of await opendir(resolve(this.root, entry.name))) {
        if (!item.isFile() || !/^[0-9a-f]{64}$/.test(item.name)) continue;
        const metadata = await stat(this.file(entry.name, item.name));
        yield {
          owner: entry.name,
          digest: item.name,
          modified: metadata.mtime,
        };
      }
    }
  }
}
