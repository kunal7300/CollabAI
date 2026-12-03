export * from "./gemini.js";
export * from "./rag.js";
/** The API injects provider configuration when an AI operation is enabled. */
export interface ModelConfiguration {
  readonly apiKey: string;
  readonly model: string;
  readonly maxOutputTokens: number;
  readonly timeoutMs: number;
}
export * from "./agents/graph.js";
export * from "./agents/scene-patch.js";
