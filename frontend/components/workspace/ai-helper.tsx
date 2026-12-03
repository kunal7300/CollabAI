"use client";
import { useEffect, useState } from "react";
import { z } from "zod";
import {
  Sparkles,
  X,
  Workflow,
  Network,
  Monitor,
  Smartphone,
  WandSparkles,
} from "lucide-react";
import {
  diagramType,
  diagramSchema,
  generationResult,
  profileSchema,
  type Diagram,
} from "@collabai/shared";
import { useAuth } from "@clerk/nextjs";
import { uploadBlob } from "@/lib/images";
import { useApi } from "@/hooks/use-api";
import { Button, ErrorState } from "@/components/ui";
import { layoutDiagram } from "@/lib/diagram-layout";
import { AgentActions } from "./agent-actions";
import "./helper.css";
const modes = [
  ["diagram", "Generate diagrams", WandSparkles],
  ["flowchart", "Flowchart", Workflow],
  ["architecture", "Architecture", Network],
  ["web-mockup", "Web mockup", Monitor],
  ["mobile-mockup", "Mobile mockup", Smartphone],
] as const;
const history = z.array(
  z.object({
    id: z.uuid(),
    prompt: z.string(),
    status: z.string(),
    output: z.unknown(),
  }),
);
export function AIHelper({
  initialPrompt = "",
  id,
  version,
  selectedIds,
  onInsert,
  onClose,
}: {
  id: string;
  initialPrompt?: string;
  version: () => Promise<number>;
  selectedIds: () => string[];
  onInsert: (d: Diagram) => Promise<void>;
  onClose: () => void;
}) {
  const api = useApi(),
    { getToken } = useAuth();
  const [image, setImage] = useState<File | null>(null);
  const [prompt, setPrompt] = useState(initialPrompt),
    [type, setType] = useState<Diagram["type"]>("diagram"),
    [busy, setBusy] = useState(false),
    [error, setError] = useState(""),
    [result, setResult] = useState<Diagram | null>(null),
    [balance, setBalance] = useState<number | null>(null),
    [past, setPast] = useState<z.infer<typeof history>>([]),
    [refresh, setRefresh] = useState(0);
  useEffect(() => {
    let live = true;
    Promise.all([
      api("/users/me", profileSchema),
      api("/ai/history?workspaceId=" + id, history),
    ]).then(
      ([p, h]) => {
        if (live) {
          setBalance(p.aiCredits);
          setPast(h);
        }
      },
      (e) => {
        if (live) setError(e.message);
      },
    );
    return () => {
      live = false;
    };
  }, [api, id, refresh]);
  async function generate() {
    if (busy || prompt.trim().length < 3) return;
    setBusy(true);
    setResult(null);
    setError("");
    try {
      let assetId: string | undefined;
      if (image) {
        if (image.size > 10 * 1024 * 1024)
          throw Error("Maximum image size is 10 MB.");
        const token = await getToken();
        if (!token) throw Error("Sign in again.");
        assetId = await uploadBlob(id, image, token, image.name);
      }
      const output = await api(
        assetId ? "/ai/image-to-diagram" : "/ai/generate",
        generationResult,
        {
          method: "POST",
          body: JSON.stringify({
            workspaceId: id,
            assetId,
            sceneVersion: await version(),
            requestId: crypto.randomUUID(),
            type,
            prompt: prompt.trim(),
          }),
        },
      );
      setResult(output.diagram);
      setBalance(output.creditBalance);
      setRefresh((x) => x + 1);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Generation failed.");
    } finally {
      setBusy(false);
    }
  }
  const [reply, setReply] = useState("");
  async function assist(mode: "chat" | "enhance-prompt" | "summarize") {
    setBusy(true);
    setError("");
    try {
      const { text } = await api(
        "/ai/" + mode,
        z.object({ text: z.string() }),
        {
          method: "POST",
          body: JSON.stringify({
            workspaceId: id,
            prompt: prompt.trim() || "Summarize this board.",
          }),
        },
      );
      if (mode === "enhance-prompt") setPrompt(text.slice(0, 5000));
      else setReply(text);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Request failed.");
    } finally {
      setBusy(false);
    }
  }
  const nodes = result ? layoutDiagram(result) : [];
  const w = Math.max(1, ...nodes.map((n) => n.x + n.width)) + 12,
    h = Math.max(1, ...nodes.map((n) => n.y + n.height)) + 12;
  return (
    <aside className="helper" aria-label="AI Helper">
      <header>
        <span>
          <Sparkles />
        </span>
        <div>
          <h2>AI Helper</h2>
          <p>Turn your ideas into visual content</p>
        </div>
        <button onClick={onClose} aria-label="Close AI Helper">
          <X size={18} />
        </button>
      </header>
      <label className="ui-field">
        Reference image (optional)
        <input
          type="file"
          accept="image/png,image/jpeg,image/webp,image/gif"
          disabled={busy}
          onChange={(e) => setImage(e.target.files?.[0] ?? null)}
        />
      </label>
      {image && (
        <p>
          Reconstruction uses two credits. Review inferred labels and
          connections before inserting.
        </p>
      )}
      <h3>What do you want to create?</h3>
      <div className="modes">
        {modes.map(([key, label, Icon]) => (
          <button
            disabled={busy}
            key={key}
            aria-pressed={type === key}
            onClick={() => setType(key)}
          >
            <Icon size={17} />
            {label}
          </button>
        ))}
      </div>
      <label className="ui-field">
        Diagram type
        <select
          disabled={busy}
          value={type}
          onChange={(e) => setType(diagramType.parse(e.target.value))}
        >
          {diagramType.options.map((v) => (
            <option key={v}>{v}</option>
          ))}
        </select>
      </label>
      <label className="ui-field">
        Describe your idea
        <textarea
          placeholder="Describe a customer onboarding flow…"
          rows={4}
          maxLength={5000}
          value={prompt}
          onChange={(e) => setPrompt(e.target.value)}
        />
      </label>
      <div className="helper-actions">
        <Button
          disabled={busy || !prompt.trim()}
          onClick={() => void assist("enhance-prompt")}
        >
          Improve prompt
        </Button>
        <Button
          disabled={busy || !prompt.trim()}
          onClick={() => void assist("chat")}
        >
          Ask about board
        </Button>
        <Button disabled={busy} onClick={() => void assist("summarize")}>
          Summarize
        </Button>
      </div>
      {reply && <p role="status">{reply}</p>}
      <div className="helper-actions">
        <span>{balance === null ? "" : balance + " credits"}</span>
        <Button
          className="primary"
          onClick={generate}
          disabled={busy || balance === 0 || prompt.trim().length < 3}
        >
          {busy ? "Generating…" : result ? "Regenerate" : "Generate"}
        </Button>
      </div>
      {error && <ErrorState message={error} />}
      {result && (
        <div className="diagram-result">
          <h3>{result.title}</h3>
          <svg viewBox={`0 0 ${w} ${h}`} aria-label="Diagram preview">
            {result.edges.map((e, i) => {
              const a = nodes.find((n) => n.id === e.source)!,
                b = nodes.find((n) => n.id === e.target)!;
              return (
                <line
                  key={i}
                  x1={a.x + a.width / 2}
                  y1={a.y + 40}
                  x2={b.x + b.width / 2}
                  y2={b.y + 40}
                  stroke="#8496b3"
                  strokeWidth={3}
                />
              );
            })}
            {nodes.map((n) => (
              <g key={n.id}>
                <rect
                  x={n.x}
                  y={n.y}
                  width={n.width}
                  height={n.height}
                  rx={9}
                  fill="#dfebff"
                  stroke="#7198d5"
                />
                <text
                  x={n.x + n.width / 2}
                  y={n.y + 42}
                  textAnchor="middle"
                  fontSize="14"
                >
                  {n.label.slice(0, 24)}
                </text>
              </g>
            ))}
          </svg>
          <Button
            onClick={() =>
              void onInsert(result).catch((e) => setError(e.message))
            }
          >
            Insert editable diagram
          </Button>
        </div>
      )}
      <AgentActions
        id={id}
        version={version}
        selection={selectedIds}
        onBalance={setBalance}
      />
      {past.length > 0 && (
        <details>
          <summary>Generation history</summary>
          {past.map((item) => (
            <button
              className="history-item"
              key={item.id}
              disabled={item.status !== "succeeded"}
              onClick={() => {
                const parsed = z
                  .object({ diagram: diagramSchema })
                  .safeParse(item.output);
                if (parsed.success) setResult(parsed.data.diagram);
              }}
            >
              {item.prompt} · {item.status}
            </button>
          ))}
        </details>
      )}
    </aside>
  );
}
