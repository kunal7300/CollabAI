"use client";
import dynamic from "next/dynamic";
import { useEffect, useState } from "react";
import { z } from "zod";
import { apiRequest } from "@/lib/api-client";
import { loadFiles } from "@/lib/images";
import type { AssetMap } from "@/lib/images";
import type { ExcalidrawInitialDataState } from "@excalidraw/excalidraw/types";
import { cleanDocument, documentSchema } from "@collabai/shared";
import "./document.css";
import { Brand } from "@/components/brand";
import { ErrorState, Skeleton } from "@/components/ui";
import "@/components/workspace/workspace.css";
const Editor = dynamic(() => import("@/components/workspace/editor"), {
  ssr: false,
});
const DocumentEditor = dynamic(
  () => import("./document-editor").then((m) => m.DocumentEditor),
  { ssr: false },
);
export function PublicView({ token }: { token: string }) {
  const [tab, setTab] = useState<"whiteboard" | "doc">("whiteboard");
  const [board, setBoard] = useState<{
      name: string;
      documentContent: ReturnType<typeof cleanDocument>;
      initial: ExcalidrawInitialDataState;
    } | null>(null),
    [error, setError] = useState("");
  useEffect(() => {
    let live = true;
    const path = "/sharing/view/" + encodeURIComponent(token);
    (async () => {
      const b = await apiRequest(
        path,
        z.object({
          name: z.string(),
          documentContent: documentSchema,
          sceneData: z.record(z.string(), z.unknown()),
        }),
      );
      const files = await loadFiles(
        (b.sceneData.assetIds as AssetMap) ?? {},
        undefined,
        path + "/images/",
      );
      if (live)
        setBoard({
          name: b.name,
          documentContent: cleanDocument(b.documentContent),
          initial: {
            ...b.sceneData,
            files,
            scrollToContent: true,
          } as ExcalidrawInitialDataState,
        });
    })().catch((e) => {
      if (live) setError(e.message);
    });
    return () => {
      live = false;
    };
  }, [token]);
  if (error)
    return (
      <main className="message">
        <ErrorState message={error} />
      </main>
    );
  if (!board) return <Skeleton />;
  return (
    <main className="workspace">
      <header>
        <Brand />
        <h1>{board.name}</h1>
        <div
          className="view-switch"
          role="group"
          aria-label="Shared workspace view"
        >
          <button
            aria-pressed={tab === "whiteboard"}
            onClick={() => setTab("whiteboard")}
          >
            Whiteboard
          </button>
          <button aria-pressed={tab === "doc"} onClick={() => setTab("doc")}>
            Doc
          </button>
        </div>
        <span>Read only</span>
      </header>
      {tab === "whiteboard" ? (
        <Editor name={board.name} initial={board.initial} readOnly />
      ) : (
        <DocumentEditor initial={board.documentContent} readOnly />
      )}
    </main>
  );
}
