"use client";
import { useState } from "react";
import { z } from "zod";
import {
  proposalSchema,
  workspaceSchema,
  type Proposal,
} from "@collabai/shared";
import { useApi } from "@/hooks/use-api";
import { Button, ErrorState, ConfirmDialog } from "@/components/ui";
const versionList = z.array(
  z.object({
    id: z.uuid(),
    versionNumber: z.int().positive(),
    createdAt: z.string(),
  }),
);
export function AgentActions({
  id,
  version,
  selection,
  onBalance,
}: {
  id: string;
  version: () => Promise<number>;
  selection: () => string[];
  onBalance: (value: number) => void;
}) {
  const api = useApi();
  const [prompt, setPrompt] = useState(""),
    [plan, setPlan] = useState<Proposal | null>(null),
    [versions, setVersions] = useState<z.infer<typeof versionList>>([]),
    [selected, setSelected] = useState<string | null>(null);
  const [confirm, setConfirm] = useState<"apply" | "restore" | null>(null),
    [busy, setBusy] = useState(false),
    [error, setError] = useState("");
  async function run(fn: () => Promise<void>) {
    if (busy) return;
    setBusy(true);
    setError("");
    try {
      await fn();
    } catch (e) {
      setError(e instanceof Error ? e.message : "The operation failed.");
    } finally {
      setBusy(false);
    }
  }
  async function propose() {
    setPlan(null);
    const result = await api("/ai/modify", proposalSchema, {
      method: "POST",
      body: JSON.stringify({
        workspaceId: id,
        requestId: crypto.randomUUID(),
        sceneVersion: await version(),
        selectedIds: selection(),
        prompt,
      }),
    });
    setPlan(result);
    onBalance(result.creditBalance);
  }
  async function apply() {
    if (!plan) return;
    if ((await version()) !== plan.baseVersion)
      throw Error("The board changed. Preview the request again.");
    await api("/ai/apply", workspaceSchema, {
      method: "POST",
      body: JSON.stringify({
        workspaceId: id,
        proposalId: plan.proposalId,
        approve: true,
      }),
    });
    window.location.reload();
  }
  async function restore() {
    if (!selected) return;
    await api(
      "/workspaces/" + id + "/versions/" + selected + "/restore",
      workspaceSchema,
      {
        method: "POST",
        body: JSON.stringify({ expectedVersion: await version() }),
      },
    );
    window.location.reload();
  }
  const changeCount = plan
    ? plan.plan.additions.length +
      plan.plan.connections.length +
      plan.plan.updates.length +
      plan.plan.deletions.length
    : 0;
  return (
    <details className="agent-actions">
      <summary>Modify board</summary>
      <label className="ui-field">
        Describe the change
        <textarea
          value={prompt}
          maxLength={4000}
          onChange={(e) => setPrompt(e.target.value)}
          placeholder="Add a Redis cache to this architecture"
        />
      </label>
      <Button
        disabled={busy || prompt.trim().length < 3}
        onClick={() => void run(propose)}
      >
        {busy ? "Working…" : "Preview changes"}
      </Button>
      {plan && (
        <div className="diagram-result">
          <h3>Proposed changes</h3>
          <p>{plan.plan.explanation}</p>
          <ul>
            {plan.plan.additions.map((a) => (
              <li key={a.ref}>
                Add {a.type}: {a.label}
              </li>
            ))}
            {plan.plan.connections.map((c, i) => (
              <li key={i}>
                Connect {c.from} to {c.to}
                {c.label ? " (" + c.label + ")" : ""}
              </li>
            ))}
            {plan.plan.updates.map((u) => (
              <li key={u.id}>
                Update {u.id}:{" "}
                {Object.entries(u.changes)
                  .map(([k, v]) => k + " = " + v)
                  .join(", ")}
              </li>
            ))}
            {plan.plan.deletions.map((id) => (
              <li key={id}>Delete {id}</li>
            ))}
          </ul>
          {changeCount > 0 && (
            <Button disabled={busy} onClick={() => setConfirm("apply")}>
              Review approval
            </Button>
          )}
        </div>
      )}
      <h3>Version history</h3>
      <Button
        disabled={busy}
        onClick={() =>
          void run(async () => {
            setVersions(
              await api("/workspaces/" + id + "/versions", versionList),
            );
            setSelected(null);
          })
        }
      >
        Load saved versions
      </Button>
      {versions.length > 0 && (
        <>
          <label className="ui-field">
            Restore a snapshot
            <select
              value={selected ?? ""}
              onChange={(e) => setSelected(e.target.value || null)}
            >
              <option value="">Choose a version</option>
              {versions.map((v) => (
                <option key={v.id} value={v.id}>
                  Version {v.versionNumber} ·{" "}
                  {new Date(v.createdAt).toLocaleString()}
                </option>
              ))}
            </select>
          </label>
          <Button
            disabled={!selected || busy}
            onClick={() => setConfirm("restore")}
          >
            Restore version
          </Button>
        </>
      )}
      <ConfirmDialog
        open={Boolean(confirm)}
        title={
          confirm === "apply"
            ? "Apply these board changes?"
            : "Restore this saved version?"
        }
        detail={
          confirm === "apply"
            ? changeCount +
              " proposed changes will be applied. A snapshot of this board will be saved."
            : "The selected snapshot will become a new version of this board."
        }
        busy={busy}
        onClose={() => setConfirm(null)}
        onConfirm={() =>
          void run(async () => {
            const op = confirm;
            setConfirm(null);
            if (op === "apply") await apply();
            else await restore();
          })
        }
      />
      {error && <ErrorState message={error} />}
    </details>
  );
}
