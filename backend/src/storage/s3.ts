import {
  S3Client,
  PutObjectCommand,
  GetObjectCommand,
  DeleteObjectCommand,
  ListObjectsV2Command,
} from "@aws-sdk/client-s3";
import { createPresignedPost } from "@aws-sdk/s3-presigned-post";
import { HttpError } from "../middleware/errors.js";
import {
  sha256,
  validateDigest,
  validateIds,
  uuidPattern,
  type ManagedBlobs,
  type StoredBlob,
  type UploadRegistration,
} from "./blobs.js";
const maxBytes = 10 * 1024 * 1024;
function blobKey(owner: string, digest: string) {
  validateIds(owner);
  validateDigest(digest);
  return `users/${owner}/blobs/${digest}`;
}
export function stagingKey(reg: UploadRegistration) {
  validateIds(reg.ownerId, reg.workspaceId, reg.id);
  return `staging/users/${reg.ownerId}/workspaces/${reg.workspaceId}/images/${reg.id}`;
}
export class S3Blobs implements ManagedBlobs {
  constructor(
    private client: S3Client,
    private bucket: string,
    private notifyWorker = false,
  ) {}
  private async download(
    key: string,
    max: number,
    expected?: UploadRegistration,
  ) {
    let object;
    try {
      object = await this.client.send(
        new GetObjectCommand({ Bucket: this.bucket, Key: key }),
      );
    } catch (error) {
      if (expected && (error as { name?: string }).name === "NoSuchKey")
        throw new HttpError(
          409,
          "UPLOAD_INCOMPLETE",
          "Upload image bytes first.",
        );
      throw error;
    }
    const stream = object.Body;
    if (!stream) throw Error("Stored object has no body.");
    if (
      !object.ContentLength ||
      object.ContentLength > max ||
      (expected &&
        (object.ContentLength !== expected.sizeBytes ||
          object.ContentType !== expected.mimeType))
    ) {
      if ("destroy" in stream) stream.destroy();
      throw new HttpError(
        400,
        "INVALID_UPLOAD",
        "Stored object type or size mismatch.",
      );
    }
    const bytes = Buffer.from(await stream.transformToByteArray());
    if (bytes.length !== object.ContentLength)
      throw new Error("Incomplete stored object.");
    return bytes;
  }
  async put(owner: string, bytes: Buffer) {
    const digest = sha256(bytes);
    await this.client.send(
      new PutObjectCommand({
        Bucket: this.bucket,
        Key: blobKey(owner, digest),
        Body: bytes,
        ChecksumSHA256: Buffer.from(digest, "hex").toString("base64"),
        ServerSideEncryption: "AES256",
      }),
    );
    return digest;
  }
  async get(owner: string, digest: string) {
    const bytes = await this.download(blobKey(owner, digest), maxBytes);
    if (sha256(bytes) !== digest)
      throw new Error("Stored content checksum mismatch.");
    return bytes;
  }
  remove(owner: string, digest: string) {
    return this.delete(blobKey(owner, digest));
  }
  private async delete(key: string) {
    await this.client.send(
      new DeleteObjectCommand({ Bucket: this.bucket, Key: key }),
    );
  }
  presignUpload(reg: UploadRegistration) {
    if (
      !Number.isSafeInteger(reg.sizeBytes) ||
      reg.sizeBytes < 1 ||
      reg.sizeBytes > maxBytes
    )
      throw new HttpError(400, "INVALID_UPLOAD", "Invalid upload size.");
    return createPresignedPost(this.client, {
      Bucket: this.bucket,
      Key: stagingKey(reg),
      Expires: 300,
      Fields: {
        "Content-Type": reg.mimeType,
        "x-amz-server-side-encryption": "AES256",
      },
      Conditions: [
        ["content-length-range", reg.sizeBytes, reg.sizeBytes],
        ["eq", "$Content-Type", reg.mimeType],
        ["eq", "$x-amz-server-side-encryption", "AES256"],
      ],
    });
  }
  readUpload(reg: UploadRegistration) {
    return this.download(stagingKey(reg), maxBytes, reg);
  }
  discardUpload(reg: UploadRegistration) {
    return this.delete(stagingKey(reg));
  }
  async signalDocument(owner: string, workspace: string, document: string) {
    if (!this.notifyWorker) return;
    validateIds(owner, workspace, document);
    await this.client.send(
      new PutObjectCommand({
        Bucket: this.bucket,
        Key: `document-jobs/${owner}/${workspace}/${document}.json`,
        Body: "{}",
        ContentType: "application/json",
        ServerSideEncryption: "AES256",
      }),
    );
  }
  async *stored(): AsyncIterable<StoredBlob> {
    let token: string | undefined;
    do {
      const page = await this.client.send(
        new ListObjectsV2Command({
          Bucket: this.bucket,
          Prefix: "users/",
          ContinuationToken: token,
        }),
      );
      for (const item of page.Contents ?? []) {
        const pieces = item.Key?.split("/");
        if (
          !pieces ||
          pieces.length !== 4 ||
          pieces[2] !== "blobs" ||
          !uuidPattern.test(pieces[1]) ||
          !/^[0-9a-f]{64}$/.test(pieces[3]) ||
          !item.LastModified
        )
          continue;
        yield {
          owner: pieces[1],
          digest: pieces[3],
          modified: item.LastModified,
        };
      }
      token = page.NextContinuationToken;
    } while (token);
  }
}
