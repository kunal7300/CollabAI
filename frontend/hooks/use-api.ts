"use client";
import { useAuth } from "@clerk/nextjs";
import { useCallback } from "react";
import { apiRequest, ApiError } from "../lib/api-client";
import type { z } from "zod";
export function useApi() {
  const { getToken } = useAuth();
  return useCallback(
    async <S extends z.ZodType>(
      path: string,
      schema: S,
      options: RequestInit = {},
    ) => {
      const token = await getToken();
      if (!token)
        throw new ApiError("UNAUTHORIZED", "Sign in to continue.", 401);
      return apiRequest(path, schema, options, token);
    },
    [getToken],
  );
}
