import { RecursiveCharacterTextSplitter } from "@langchain/textsplitters";
import { GoogleGenAI } from "@google/genai";
export interface PageText {
  page: number;
  text: string;
}
export async function chunkPages(pages: PageText[]) {
  const splitter = new RecursiveCharacterTextSplitter({
    chunkSize: 1000,
    chunkOverlap: 150,
  });
  const chunks: { content: string; page: number; index: number }[] = [];
  for (const page of pages) {
    for (const content of await splitter.splitText(page.text.trim())) {
      if (chunks.length >= 400) throw Error("Document exceeds indexing limit.");
      if (content.trim())
        chunks.push({ page: page.page, content, index: chunks.length });
    }
  }
  if (!chunks.length) throw Error("No extractable text.");
  return chunks;
}
export class GeminiEmbeddings {
  private client: GoogleGenAI;
  constructor(
    key: string,
    readonly model: string,
  ) {
    this.client = new GoogleGenAI({ apiKey: key });
  }
  async embed(texts: string[], task: "RETRIEVAL_DOCUMENT" | "RETRIEVAL_QUERY") {
    const vectors: number[][] = [];
    for (let i = 0; i < texts.length; i += 16) {
      const rows = texts.slice(i, i + 16);
      const response = await this.client.models.embedContent({
        model: this.model,
        contents: rows.map((text) => ({ parts: [{ text }] })),
        config: {
          outputDimensionality: 768,
          taskType: task,
          abortSignal: AbortSignal.timeout(60000),
        },
      });
      const batch = response.embeddings ?? [];
      if (batch.length !== rows.length)
        throw Error("Embedding count mismatch.");
      for (const entry of batch) {
        if (
          entry.values?.length !== 768 ||
          !entry.values.every(Number.isFinite)
        )
          throw Error("Invalid embedding dimensions.");
        vectors.push(entry.values);
      }
    }
    return vectors;
  }
}
