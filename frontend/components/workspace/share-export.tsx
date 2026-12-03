"use client";
import { useCallback, useEffect, useState } from "react";
import { z } from "zod";
import { useApi } from "@/hooks/use-api";
import { Button, Dialog, ErrorState } from "@/components/ui";
import type { ExcalidrawImperativeAPI } from "@excalidraw/excalidraw/types";
const linkSchema = z.object({ id: z.uuid(), expiresAt: z.string() });
export function ShareExport({
  mode,
  name,
  boardId,
  canvas,
  flush,
  close,
}: {
  mode: "share" | "export";
  name: string;
  boardId: string;
  canvas: () => ExcalidrawImperativeAPI | null;
  flush: () => Promise<unknown>;
  close: () => void;
}) {
  const api = useApi();
  const [links, setLinks] = useState<z.infer<typeof linkSchema>[]>([]),
    [url, setUrl] = useState(""),
    [days, setDays] = useState(7),
    [pending, setPending] = useState(false),
    [error, setError] = useState("");
  const [format, setFormat] = useState("png"),
    [selection, setSelection] = useState(false),
    [scale, setScale] = useState(1),
    [background, setBackground] = useState(true);
  const refresh = useCallback(
    async () =>
      setLinks(
        await api("/sharing?workspaceId=" + boardId, z.array(linkSchema)),
      ),
    [api, boardId],
  );
  useEffect(() => {
    if (mode !== "share") return;
    const abort = new AbortController();
    api("/sharing?workspaceId=" + boardId, z.array(linkSchema), {
      signal: abort.signal,
    }).then(setLinks, (e) => {
      if (!abort.signal.aborted) setError(e.message);
    });
    return () => abort.abort();
  }, [api, boardId, mode]);
  async function action(fn: () => Promise<void>) {
    if (pending) return;
    setPending(true);
    setError("");
    try {
      await fn();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Request failed.");
    } finally {
      setPending(false);
    }
  }
  return (
    <Dialog
      open
      title={mode === "share" ? "Share a read-only board" : "Export board"}
      onClose={close}
    >
      {mode === "share" ? (
        <>
          <label className="ui-field">
            Link expires in
            <select
              value={days}
              onChange={(e) => setDays(Number(e.target.value))}
            >
              {[1, 7, 30].map((d) => (
                <option key={d} value={d}>
                  {d} days
                </option>
              ))}
            </select>
          </label>
          <Button
            disabled={pending}
            onClick={() =>
              void action(async () => {
                await flush();
                const item = await api(
                  "/sharing",
                  linkSchema.extend({ token: z.string() }),
                  {
                    method: "POST",
                    body: JSON.stringify({ workspaceId: boardId, days }),
                  },
                );
                setUrl(window.location.origin + "/share/" + item.token);
                await refresh();
              })
            }
          >
            Create link
          </Button>
          {url && (
            <label className="ui-field">
              Read-only link
              <input readOnly value={url} onFocus={(e) => e.target.select()} />
            </label>
          )}
          {links.map((l) => (
            <p key={l.id}>
              Expires {new Date(l.expiresAt).toLocaleDateString()}{" "}
              <Button
                disabled={pending}
                onClick={() =>
                  void action(async () => {
                    await api("/sharing/" + l.id, z.object({ id: z.uuid() }), {
                      method: "DELETE",
                    });
                    setUrl("");
                    await refresh();
                  })
                }
              >
                Revoke
              </Button>
            </p>
          ))}
        </>
      ) : (
        <>
          <label className="ui-field">
            Format
            <select value={format} onChange={(e) => setFormat(e.target.value)}>
              {["png", "svg", "excalidraw", "pdf"].map((f) => (
                <option key={f} value={f}>
                  {f === "excalidraw" ? "Editable Excalidraw JSON" : f.toUpperCase()}
                </option>
              ))}
            </select>
          </label>
          <label className="ui-field">
            Scale
            <select
              value={scale}
              onChange={(e) => setScale(Number(e.target.value))}
            >
              {[1, 2, 3].map((s) => (
                <option key={s} value={s}>
                  {s}×
                </option>
              ))}
            </select>
          </label>
          <p>
            <label>
              <input
                type="checkbox"
                checked={selection}
                onChange={(e) => setSelection(e.target.checked)}
              />{" "}
              Selected elements only
            </label>
          </p>
          <p>
            <label>
              <input
                type="checkbox"
                checked={background}
                onChange={(e) => setBackground(e.target.checked)}
              />{" "}
              Include background
            </label>
          </p>
          <Button
            disabled={pending}
            onClick={() =>
              void action(async () => {
                const instance = canvas();
                if (!instance) throw Error("Canvas is loading.");
                await (
                  await import("@/lib/export-board")
                ).exportBoard(
                  instance,
                  format,
                  name,
                  selection,
                  scale,
                  background,
                );
                close();
              })
            }
          >
            Download
          </Button>
        </>
      )}
      {error && <ErrorState message={error} />}
    </Dialog>
  );
}
