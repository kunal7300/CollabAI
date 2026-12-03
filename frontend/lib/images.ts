import { z } from "zod";
import type {
  BinaryFiles,
  BinaryFileData,
  DataURL,
} from "@excalidraw/excalidraw/types";
import { apiRequest } from "./api-client";
const idSchema = z.object({ id: z.uuid() });
export type AssetMap = Record<string, string>;
export async function uploadFile(
  workspaceId: string,
  file: BinaryFileData,
  token: string,
) {
  const blob = await (await fetch(file.dataURL)).blob();
  const query = new URLSearchParams({
    workspaceId,
    originalName: "Canvas image",
  });
  const result = await apiRequest(
    "/uploads/inline?" + query,
    idSchema,
    { method: "POST", headers: { "Content-Type": blob.type }, body: blob },
    token,
  );
  return result.id;
}
export async function uploadBlob(
  workspaceId: string,
  blob: Blob,
  token: string,
  originalName: string,
) {
  const reg = await apiRequest(
    "/uploads/presign",
    z.union([
      idSchema.extend({ uploadPath: z.string() }),
      idSchema.extend({
        directUpload: z.object({
          url: z.url({ protocol: /^https$/ }),
          fields: z.record(z.string(), z.string()),
        }),
      }),
    ]),
    {
      method: "POST",
      body: JSON.stringify({
        workspaceId,
        originalName,
        mimeType: blob.type,
        sizeBytes: blob.size,
      }),
    },
    token,
  );
  if ("directUpload" in reg) {
    const form = new FormData();
    for (const [name, value] of Object.entries(reg.directUpload.fields))
      form.append(name, value);
    form.append("file", blob);
    const upload = await fetch(reg.directUpload.url, {
      method: "POST",
      body: form,
      credentials: "omit",
      referrerPolicy: "no-referrer",
    });
    if (!upload.ok) throw Error("Image upload failed.");
  } else
    await apiRequest(
      reg.uploadPath,
      idSchema,
      { method: "PUT", headers: { "Content-Type": blob.type }, body: blob },
      token,
    );
  await apiRequest(
    "/uploads/complete",
    idSchema,
    { method: "POST", body: JSON.stringify({ id: reg.id }) },
    token,
  );
  return reg.id;
}
export async function loadFiles(
  map: AssetMap,
  token?: string,
  path = "/uploads/",
) {
  const files: BinaryFiles = {};
  await Promise.all(
    Object.entries(map).map(async ([fileId, id]) => {
      const res = await fetch(
        (process.env.NEXT_PUBLIC_API_URL || "/api") + path + id,
        {
          headers: token ? { Authorization: "Bearer " + token } : {},
          cache: "no-store",
        },
      );
      if (!res.ok) throw Error("A saved board image could not be loaded.");
      const blob = await res.blob();
      const dataURL = await new Promise<DataURL>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(reader.result as DataURL);
        reader.onerror = () => reject(Error("Image could not be read"));
        reader.readAsDataURL(blob);
      });
      files[fileId] = {
        id: fileId as BinaryFileData["id"],
        dataURL,
        mimeType: blob.type as BinaryFileData["mimeType"],
        created: 0,
      };
    }),
  );
  return files;
}
