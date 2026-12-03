"use client";
import { useEffect, useState } from "react";
import { z } from "zod";
import { useApi } from "@/hooks/use-api";
import { Button, ErrorState, ConfirmDialog } from "@/components/ui";
import { generationResult, type Diagram } from "@collabai/shared";
const source = z.object({
  id: z.uuid(),
  fileName: z.string(),
  page: z.number().nullable(),
  text: z.string(),
});
const doc = z.object({
  id: z.uuid(),
  fileName: z.string(),
  processingStatus: z.string(),
  pageCount: z.number().nullable(),
});
const result = z.object({
  answer: z.string(),
  insufficientContext: z.boolean(),
  sources: z.array(source),
});
export function Sources({
  id,
  close,
  version,
  insert,
}: {
  id: string;
  close: () => void;
  version: () => Promise<number>;
  insert: (d: Diagram) => Promise<void>;
}) {
  const api = useApi(),
    [docs, setDocs] = useState<z.infer<typeof doc>[]>([]),
    [selected, setSelected] = useState<string[]>([]),
    [query, setQuery] = useState(""),
    [answer, setAnswer] = useState<z.infer<typeof result> | null>(null),
    [busy, setBusy] = useState(false),
    [error, setError] = useState(""),
    [remove, setRemove] = useState<string | null>(null),
    [preview, setPreview] = useState<Diagram | null>(null),
    [refresh, setRefresh] = useState(0);
  useEffect(() => {
    const abort = new AbortController();
    const poll = () =>
      api("/documents?workspaceId=" + id, z.array(doc), {
        signal: abort.signal,
      }).then(setDocs, (e) => {
        if (!abort.signal.aborted) setError(e.message);
      });
    void poll();
    const timer = setInterval(poll, 5000);
    return () => {
      abort.abort();
      clearInterval(timer);
    };
  }, [api, id, refresh]);
  async function run(fn: () => Promise<void>) {
    if (busy) return;
    setBusy(true);
    setError("");
    try {
      await fn();
      setRefresh((n) => n + 1);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Request failed.");
    } finally {
      setBusy(false);
    }
  }
  return (
    <aside className="helper">
      <header>
        <h2>Knowledge Base</h2>
        <Button onClick={close}>Close</Button>
      </header>
      <label className="ui-field">
        Upload a source
        <input
          disabled={busy}
          type="file"
          accept=".pdf,.txt,.md"
          onChange={(e) => {
            const f = e.target.files?.[0];
            if (!f) return;
            e.target.value = "";
            void run(async () => {
              if (f.size > 10 * 1024 * 1024)
                throw Error("Maximum file size is 10 MB.");
              const mime = f.name.toLowerCase().endsWith(".pdf")
                ? "application/pdf"
                : f.name.toLowerCase().endsWith(".md")
                  ? "text/markdown"
                  : "text/plain";
              await api(
                "/documents?" +
                  new URLSearchParams({ workspaceId: id, fileName: f.name }),
                z.object({ id: z.uuid() }),
                { method: "POST", headers: { "Content-Type": mime }, body: f },
              );
            });
          }}
        />
      </label>
      {docs.length === 0 && <p>No sources uploaded.</p>}
      {docs.map((d) => (
        <article key={d.id}>
          <label>
            <input
              type="checkbox"
              disabled={d.processingStatus !== "indexed"}
              checked={selected.includes(d.id)}
              onChange={(e) =>
                setSelected((ids) =>
                  e.target.checked
                    ? [...ids, d.id]
                    : ids.filter((v) => v !== d.id),
                )
              }
            />{" "}
            {d.fileName}
          </label>
          <p>
            {d.processingStatus}
            {d.pageCount ? " · " + d.pageCount + " pages" : ""}
          </p>
          {d.processingStatus === "failed" && (
            <Button
              onClick={() =>
                void run(async () => {
                  await api(
                    "/documents/" + d.id + "/retry",
                    z.object({ id: z.uuid() }),
                    { method: "POST" },
                  );
                })
              }
            >
              Retry
            </Button>
          )}
          <Button onClick={() => setRemove(d.id)}>Remove</Button>
        </article>
      ))}
      <label className="ui-field">
        Question or diagram request
        <textarea
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          maxLength={4000}
        />
      </label>
      <div className="helper-actions">
        <Button
          disabled={busy || !query.trim()}
          onClick={() =>
            void run(async () => {
              setAnswer(
                await api("/rag/chat", result, {
                  method: "POST",
                  body: JSON.stringify({
                    workspaceId: id,
                    query,
                    documentIds: selected,
                  }),
                }),
              );
            })
          }
        >
          Ask sources
        </Button>
        <Button
          disabled={busy || !query.trim()}
          onClick={() =>
            void run(async () => {
              const output = await api(
                "/rag/generate",
                generationResult.extend({ sources: z.array(source) }),
                {
                  method: "POST",
                  body: JSON.stringify({
                    workspaceId: id,
                    type: "flowchart",
                    prompt: query,
                    documentIds: selected,
                    sceneVersion: await version(),
                    requestId: crypto.randomUUID(),
                  }),
                },
              );
              setPreview(output.diagram);
              setAnswer({
                answer: "",
                sources: output.sources,
                insufficientContext: false,
              });
            })
          }
        >
          Create diagram
        </Button>
      </div>
      {answer && (
        <section>
          <p>
            {answer.insufficientContext
              ? "Insufficient source context."
              : answer.answer}
          </p>
          {answer.sources.map((s) => (
            <details key={s.id}>
              <summary>
                {s.fileName} · page {s.page ?? 1}
              </summary>
              <p>{s.text}</p>
            </details>
          ))}
        </section>
      )}
      {preview && (
        <section>
          <h3>{preview.title}</h3>
          <ul>
            {preview.nodes.map((n) => (
              <li key={n.id}>{n.label}</li>
            ))}
          </ul>
          <Button onClick={() => void run(() => insert(preview))}>
            Insert diagram
          </Button>
        </section>
      )}
      {error && <ErrorState message={error} />}
      <ConfirmDialog
        open={!!remove}
        title="Remove source document?"
        detail="This removes its indexed passages from the workspace."
        busy={busy}
        onClose={() => setRemove(null)}
        onConfirm={() =>
          void run(async () => {
            await api("/documents/" + remove, z.object({ id: z.uuid() }), {
              method: "DELETE",
            });
            setSelected((ids) => ids.filter((v) => v !== remove));
            setRemove(null);
          })
        }
      />
    </aside>
  );
}
