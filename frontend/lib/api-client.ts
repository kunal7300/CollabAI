import { responseSchema } from "@collabai/shared";
import { z } from "zod";
export class ApiError extends Error {
  constructor(
    readonly code: string,
    message: string,
    readonly status: number,
  ) {
    super(message);
  }
}
const base = process.env.NEXT_PUBLIC_API_URL || "/api";
export async function apiRequest<T extends z.ZodType>(
  path: string,
  schema: T,
  options: RequestInit = {},
  token?: string,
): Promise<z.output<T>> {
  const headers = new Headers(options.headers);
  if (typeof options.body === "string")
    headers.set("Content-Type", "application/json");
  if (token) headers.set("Authorization", "Bearer " + token);
  const response = await fetch(base + path, {
    ...options,
    headers,
    cache: "no-store",
  });
  const result = responseSchema(z.unknown()).safeParse(
    await response.json().catch(() => null),
  );
  if (!result.success)
    throw new ApiError(
      "INVALID_RESPONSE",
      "The service returned an unreadable response.",
      response.status,
    );
  if (!result.data.success)
    throw new ApiError(
      result.data.error.code,
      result.data.error.message,
      response.status,
    );
  if (!response.ok)
    throw new ApiError("REQUEST_FAILED", "Request failed", response.status);
  return schema.parse(result.data.data);
}
