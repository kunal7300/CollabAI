"use client";
import dynamic from "next/dynamic";
import Link from "next/link";
import { useAuth } from "@clerk/nextjs";
import { useCallback, useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import type {
  AppState,
  BinaryFiles,
  ExcalidrawInitialDataState,
  ExcalidrawImperativeAPI,
} from "@excalidraw/excalidraw/types";
import type { ExcalidrawElement } from "@excalidraw/excalidraw/element/types";
import { workspaceSchema, type Workspace } from "@collabai/shared";
import { useApi } from "@/hooks/use-api";
import { Brand } from "@/components/brand";
import { Button, Skeleton, ErrorState } from "@/components/ui";
import { SaveQueue, type SaveStatus } from "@/lib/save-queue";
import { readLocalDraft, saveLocalDraft, type LocalDraft } from "@/lib/drafts";
import { loadFiles, uploadFile, type AssetMap } from "@/lib/images";
import { z } from "zod";
import "./document.css";
const DocumentEditor = dynamic(
  () => import("./document-editor").then((m) => m.DocumentEditor),
  { ssr: false, loading: () => <Skeleton /> },
);
import { ShareExport } from "./share-export";
import { Sources } from "./sources";
import { AIHelper } from "./ai-helper";
import "./workspace.css";
const Editor = dynamic(() => import("./editor"), {
  ssr: false,
  loading: () => <Skeleton />,
});
type Session = {
  board: Workspace;
  files: BinaryFiles;
  draft?: LocalDraft;
  recovered?: LocalDraft;
  key: string;
};
export function WorkspaceOverview({ id }: { id: string }) {
  const api = useApi(),
    { userId, getToken } = useAuth();
  const [session, setSession] = useState<Session | null>(null),
    [error, setError] = useState(""),
    [reload, setReload] = useState(0);
  useEffect(() => {
    if (!userId) return;
    let active = true;
    (async () => {
      const token = await getToken();
      if (!token) throw Error("Sign in to open this board.");
      const board = await api("/workspaces/" + id, workspaceSchema);
      const key = userId + "/" + id,
        files = await loadFiles(
          (board.sceneData.assetIds ?? {}) as AssetMap,
          token,
        );
      const draft = await readLocalDraft(key).catch(() => undefined);
      if (active) setSession({ board, files, draft, key });
    })().catch((e) => {
      if (active) setError(e.message);
    });
    return () => {
      active = false;
    };
  }, [id, userId, getToken, api, reload]);
  if (error)
    return (
      <ErrorState
        message={error}
        onRetry={() => {
          setError("");
          setReload((r) => r + 1);
        }}
      />
    );
  if (!session) return <Skeleton />;
  if (session.draft)
    return (
      <main className="message">
        <h1>Unsaved local changes</h1>
        <p>
          {session.draft.version === session.board.sceneVersion
            ? "Restore your local draft or open the saved version."
            : "The saved board has changed. Download your draft before opening the latest version."}
        </p>
        <div className="ui-actions">
          {session.draft.version === session.board.sceneVersion && (
            <Button
              onClick={() =>
                setSession({
                  ...session,
                  board: { ...session.board, ...session.draft!.changes },
                  files: {
                    ...session.files,
                    ...session.draft!.files,
                  } as BinaryFiles,
                  recovered: session.draft,
                  draft: undefined,
                  key: session.key,
                })
              }
            >
              Restore draft
            </Button>
          )}
          <Button
            onClick={() => {
              const url = URL.createObjectURL(
                new Blob([JSON.stringify(session.draft)], {
                  type: "application/json",
                }),
              );
              const a = document.createElement("a");
              a.href = url;
              a.download = "collabai-local-draft.json";
              a.click();
              setTimeout(() => URL.revokeObjectURL(url), 1000);
            }}
          >
            Download draft
          </Button>
          <Button
            onClick={async () => {
              await saveLocalDraft(session.key, null);
              setSession({ ...session, draft: undefined });
            }}
          >
            Use saved version
          </Button>
        </div>
      </main>
    );
  return <BoardSession key={session.key} session={session} />;
}
function BoardSession({ session }: { session: Session }) {
  const [tab, setTab] = useState<"whiteboard" | "doc">("whiteboard"),
    [docOpened, setDocOpened] = useState(false),
    [diagramPrompt, setDiagramPrompt] = useState("");
  const [sources, setSources] = useState(
    () =>
      typeof window !== "undefined" &&
      new URLSearchParams(window.location.search).has("sources"),
  );
  const [menu, setMenu] = useState<"share" | "export" | null>(null);
  const [helper, setHelper] = useState(
    () =>
      typeof window !== "undefined" &&
      new URLSearchParams(window.location.search).has("ai"),
  );
  const { board } = session,
    api = useApi(),
    { getToken } = useAuth();
  const [status, setStatus] = useState<SaveStatus>("Saved"),
    [title, setTitle] = useState(board.name);
  const lastTitle = useRef(board.name);
  const queue = useRef<SaveQueue | null>(null),
    files = useRef<BinaryFiles>(session.files),
    assetIds = useRef<AssetMap>({ ...(board.sceneData.assetIds as AssetMap) }),
    last = useRef<string | null>(null);
  const canvas = useRef<ExcalidrawImperativeAPI | null>(null);
  const [initial] = useState(
    () =>
      ({
        ...board.sceneData,
        files: session.files,
        scrollToContent: true,
      }) as ExcalidrawInitialDataState,
  );
  useEffect(() => {
    const writer = new SaveQueue(
      board.sceneVersion,
      async (changes, expectedVersion) => {
        const scene = changes.sceneData;
        if (scene) {
          const token = await getToken();
          if (!token) throw Error("Sign in again to save.");
          const map: AssetMap = {};
          const elements = scene.elements as ExcalidrawElement[];
          for (const e of elements) {
            if (e.type !== "image" || e.isDeleted || !e.fileId) continue;
            const file = files.current[e.fileId];
            if (!assetIds.current[e.fileId]) {
              if (!file) throw Error("Image bytes are unavailable.");
              assetIds.current[e.fileId] = await uploadFile(
                board.id,
                file,
                token,
              );
            }
            map[e.fileId] = assetIds.current[e.fileId];
          }
          changes = { ...changes, sceneData: { ...scene, assetIds: map } };
        }
        const result = await api("/workspaces/" + board.id, workspaceSchema, {
          method: "PATCH",
          body: JSON.stringify({ ...changes, expectedVersion }),
        });
        return result.sceneVersion;
      },
      (draft) => {
        const localFiles = Object.fromEntries(
          Object.entries(files.current).filter(([id]) => !assetIds.current[id]),
        );
        void saveLocalDraft(
          session.key,
          draft ? { ...draft, files: localFiles } : null,
        ).catch(() => toast.error("Browser draft storage is unavailable."));
      },
      setStatus,
    );
    queue.current = writer;
    if (session.recovered) writer.change(session.recovered.changes);
    return () => {
      writer.stop();
      queue.current = null;
    };
  }, [
    api,
    board.id,
    board.sceneVersion,
    getToken,
    session.key,
    session.recovered,
  ]);
  const change = useCallback(
    (
      elements: readonly ExcalidrawElement[],
      state: AppState,
      images: BinaryFiles,
    ) => {
      if (board.isArchived || state.isLoading) return;
      files.current = images;
      const signature =
        state.viewBackgroundColor +
        elements
          .map((e) => e.id + ":" + e.versionNonce + ":" + e.isDeleted)
          .join("|");
      if (last.current === null) {
        last.current = signature;
        return;
      }
      if (last.current === signature) return;
      last.current = signature;
      queue.current?.change({
        sceneData: {
          elements: elements.filter((e) => !e.isDeleted),
          appState: { viewBackgroundColor: state.viewBackgroundColor },
        },
      });
    },
    [board.isArchived],
  );
  useEffect(() => {
    function guard(e: BeforeUnloadEvent) {
      if (status !== "Saved") {
        e.preventDefault();
        e.returnValue = "";
      }
    }
    window.addEventListener("beforeunload", guard);
    return () => window.removeEventListener("beforeunload", guard);
  }, [status]);
  const save = () =>
    void queue.current?.flush().catch((e) => toast.error(e.message));
  return (
    <main className="workspace">
      <header>
        <Brand />
        <Link className="back" href="/dashboard">
          All Files
        </Link>
        <input
          aria-label="Board title"
          maxLength={120}
          disabled={board.isArchived}
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          onBlur={() => {
            const next = title.trim();
            if (next && next !== lastTitle.current) {
              lastTitle.current = next;
              queue.current?.change({ name: next });
            }
            setTitle(lastTitle.current);
          }}
        />
        <div className="view-switch" role="group" aria-label="Workspace view">
          <button
            aria-pressed={tab === "whiteboard"}
            onClick={() => setTab("whiteboard")}
          >
            Whiteboard
          </button>
          <button
            aria-pressed={tab === "doc"}
            onClick={() => {
              setDocOpened(true);
              setTab("doc");
              setHelper(false);
            }}
          >
            Doc
          </button>
        </div>
        <div className="right">
          <Button
            onClick={() => {
              setHelper(false);
              setSources((x) => !x);
            }}
          >
            Sources
          </Button>
          <Button onClick={() => setMenu("share")}>Share</Button>
          <Button onClick={() => setMenu("export")}>Export</Button>
          {!board.isArchived && (
            <Button
              onClick={() => {
                setSources(false);
                setHelper((v) => !v);
              }}
            >
              AI Helper
            </Button>
          )}
          <Button
            disabled={board.isArchived || status === "Version conflict"}
            onClick={save}
          >
            Save
          </Button>
        </div>
      </header>
      <div className="canvas-tab" hidden={tab !== "whiteboard"}>
        <Editor
          name={title}
          readOnly={board.isArchived}
          initial={initial}
          onReady={(instance) => {
            canvas.current = instance;
          }}
          onScene={change}
        />
      </div>
      {docOpened && (
        <div className="document-tab" hidden={tab !== "doc"}>
          <DocumentEditor
            initial={board.documentContent}
            readOnly={board.isArchived}
            onUpdate={(doc) => queue.current?.change({ documentContent: doc })}
            onDiagram={(text) => {
              setDiagramPrompt(text.slice(0, 5000));
              setTab("whiteboard");
              setHelper(true);
            }}
            selection={() => {
              const c = canvas.current;
              if (!c) return "";
              const selected = c.getAppState().selectedElementIds;
              return c
                .getSceneElements()
                .filter((e) => selected[e.id])
                .map((e) => (e.type === "text" ? e.text : e.type + " " + e.id))
                .join("\n");
            }}
            assist={async (action, text) => {
              const data = await api(
                "/ai/document",
                z.object({ text: z.string() }),
                {
                  method: "POST",
                  body: JSON.stringify({
                    workspaceId: board.id,
                    action,
                    text: text.slice(0, 12000),
                  }),
                },
              );
              return data.text;
            }}
          />
        </div>
      )}
      {sources && (
        <Sources
          id={board.id}
          close={() => setSources(false)}
          version={async () => {
            if (!queue.current) throw Error("Board is loading.");
            await queue.current.flush();
            return queue.current.version;
          }}
          insert={async (d) => {
            if (!canvas.current) throw Error("Canvas is loading.");
            const { insertDiagram } = await import("@/lib/insert-diagram");
            insertDiagram(canvas.current, d);
          }}
        />
      )}
      {helper && !board.isArchived && (
        <AIHelper
          selectedIds={() =>
            Object.keys(
              canvas.current?.getAppState().selectedElementIds ?? {},
            ).filter(
              (id) => canvas.current?.getAppState().selectedElementIds[id],
            )
          }
          initialPrompt={diagramPrompt}
          id={board.id}
          onClose={() => setHelper(false)}
          version={async () => {
            if (!queue.current) throw Error("Board is loading.");
            await queue.current.flush();
            return queue.current.version;
          }}
          onInsert={async (d) => {
            if (!canvas.current) throw Error("Canvas is loading.");
            const { insertDiagram } = await import("@/lib/insert-diagram");
            insertDiagram(canvas.current, d);
          }}
        />
      )}
      {menu && (
        <ShareExport
          mode={menu}
          name={title}
          boardId={board.id}
          canvas={() => canvas.current}
          flush={async () => queue.current?.flush()}
          close={() => setMenu(null)}
        />
      )}
      <div className="save-status" role="status">
        {status}
        {status === "Version conflict" && (
          <Button onClick={() => window.location.reload()}>Review draft</Button>
        )}
        {status === "Save failed" && <Button onClick={save}>Retry</Button>}
      </div>
    </main>
  );
}
