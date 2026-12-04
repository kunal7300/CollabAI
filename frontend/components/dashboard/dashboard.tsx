"use client";
import { UserButton } from "@clerk/nextjs";
import Link from "next/link";
import Image from "next/image";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useState, useSyncExternalStore } from "react";
import {
  Archive,
  LayoutGrid,
  List,
  PanelLeftClose,
  Plus,
  Search,
  Settings,
  Sparkles,
  BookOpen,
  SquareDashed,
  Files,
  SunMoon,
} from "lucide-react";
import { z } from "zod";
import {
  listSchema,
  profileSchema,
  workspaceSchema,
  type BoardSummary,
  type Profile,
} from "@collabai/shared";
import { useApi } from "@/hooks/use-api";
import {
  saveTheme,
  serverThemeIsDark,
  subscribeTheme,
  themeIsDark,
} from "@/lib/theme";
import { Brand } from "@/components/brand";
import {
  Button,
  ConfirmDialog,
  Dialog,
  EmptyState,
  ErrorState,
  Input,
  Progress,
  Skeleton,
} from "@/components/ui";
import { toast } from "sonner";
import "./dashboard.css";
const sections = [
  ["", "All Files", Files],
  ["archived", "Archived", Archive],
  ["ai-helper", "AI Helper", Sparkles],
  ["knowledge-base", "Knowledge Base", BookOpen],
  ["settings", "Settings", Settings],
] as const;
type Mode = "create" | "rename" | "delete" | null;
export function DashboardView({
  section,
  initialCreate = false,
}: {
  section: string;
  initialCreate?: boolean;
}) {
  const api = useApi(),
    router = useRouter();
  const [profile, setProfile] = useState<Profile | null>(null),
    [items, setItems] = useState<BoardSummary[]>([]),
    [used, setUsed] = useState(0),
    [next, setNext] = useState<string | null>(null);
  const [query, setQuery] = useState(""),
    [sort, setSort] = useState("recent"),
    [layout, setLayout] = useState<"grid" | "list">("grid"),
    [collapsed, setCollapsed] = useState(false);
  const dark = useSyncExternalStore(
    subscribeTheme,
    themeIsDark,
    serverThemeIsDark,
  );
  const [error, setError] = useState(""),
    [busy, setBusy] = useState(false),
    [loading, setLoading] = useState(true),
    [revision, setRevision] = useState(0);
  const [mode, setMode] = useState<Mode>(initialCreate ? "create" : null),
    [target, setTarget] = useState<BoardSummary | null>(null),
    [name, setName] = useState(""),
    [description, setDescription] = useState("");
  const archived = section === "archived";
  function toggleTheme() {
    const next = !dark;
    saveTheme(next ? "dark" : "light");
  }
  const path = useCallback(
    (cursor?: string) => {
      const params = new URLSearchParams({
        archived: String(archived),
        q: query,
        sort,
      });
      if (cursor) params.set("cursor", cursor);
      return "/workspaces?" + params.toString();
    },
    [archived, query, sort],
  );
  useEffect(() => {
    const abort = new AbortController();
    const timer = setTimeout(async () => {
      setLoading(true);
      setError("");
      try {
        const data = await Promise.all([
          api("/users/me", profileSchema, { signal: abort.signal }),
          api(path(), listSchema, { signal: abort.signal }),
        ]);
        if (!abort.signal.aborted) {
          setProfile(data[0]);
          setItems(data[1].items);
          setNext(data[1].nextCursor);
          setUsed(data[1].used);
        }
      } catch (e) {
        if (!abort.signal.aborted)
          setError(e instanceof Error ? e.message : "Unable to load boards.");
      } finally {
        if (!abort.signal.aborted) setLoading(false);
      }
    }, 150);
    return () => {
      clearTimeout(timer);
      abort.abort();
    };
  }, [api, path, revision]);
  function open(mode: Mode, board?: BoardSummary) {
    setTarget(board ?? null);
    setName(board?.name ?? "");
    setDescription(board?.description ?? "");
    setMode(mode);
  }
  async function act(action: string, board?: BoardSummary) {
    if (busy) return;
    setBusy(true);
    try {
      if (action === "create") {
        const created = await api("/workspaces", workspaceSchema, {
          method: "POST",
          body: JSON.stringify({ name, description }),
        });
        router.push("/workspace/" + created.id);
        return;
      }
      if (!board) return;
      const url = "/workspaces/" + board.id;
      if (action === "delete")
        await api(url, z.object({ id: z.uuid() }), { method: "DELETE" });
      else if (action === "rename")
        await api(url, workspaceSchema, {
          method: "PATCH",
          body: JSON.stringify({
            name,
            description,
            expectedVersion: board.sceneVersion,
          }),
        });
      else await api(url + "/" + action, workspaceSchema, { method: "POST" });
      setMode(null);
      setRevision((r) => r + 1);
      toast.success("Board updated");
    } catch (e) {
      toast.error(
        e instanceof Error ? e.message : "The board could not be updated.",
      );
    } finally {
      setBusy(false);
    }
  }
  async function more() {
    if (!next || busy) return;
    setBusy(true);
    try {
      const page = await api(path(next), listSchema);
      setItems((old) => [...old, ...page.items]);
      setNext(page.nextCursor);
    } catch (e) {
      toast.error(
        e instanceof Error ? e.message : "Could not load more boards",
      );
    } finally {
      setBusy(false);
    }
  }
  const title = sections.find(([key]) => key === section)?.[1] ?? "Your boards";
  return (
    <div
      className={
        "dash " + (collapsed ? "collapsed " : "") + (dark ? "night" : "")
      }
    >
      <aside>
        <Brand />
        <Button className="primary" onClick={() => open("create")}>
          <Plus size={16} />
          Create New Board
        </Button>
        <nav aria-label="Dashboard">
          {sections.map(([key, label, Icon]) => (
            <Link
              aria-current={key === section ? "page" : undefined}
              key={key}
              href={"/dashboard" + (key ? "/" + key : "")}
            >
              <Icon size={18} />
              {label}
            </Link>
          ))}
        </nav>
        <div className="usage">
          {profile && (
            <>
              <strong>
                {used} boards of {profile.workspaceLimit}
              </strong>
              <Progress
                label="Workspace usage"
                value={used}
                max={profile.workspaceLimit}
              />
              <p>{profile.aiCredits} AI credits</p>
            </>
          )}
          <UserButton />
        </div>
      </aside>
      <main>
        <header>
          <Button
            aria-label="Toggle sidebar"
            onClick={() => setCollapsed(!collapsed)}
          >
            <PanelLeftClose size={17} />
          </Button>
          <div className="board-search">
            <Search size={16} />
            <input
              aria-label="Search boards"
              placeholder="Search boards"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
            />
          </div>
          <Button aria-label="Toggle theme" onClick={toggleTheme}>
            <SunMoon size={17} />
          </Button>
          <UserButton />
        </header>
        <div className="dash-content">
          {section === "" && (
            <div className="welcome">
              <span>
                <Sparkles size={15} /> Your creative workspace
              </span>
              <h1>
                Welcome back{profile ? ", " + profile.name.split(" ")[0] : ""}
              </h1>
              <p>
                Turn your ideas into diagrams, notes, and visuals on an infinite
                canvas.
              </p>
              <div className="ui-actions">
                <Button className="primary" onClick={() => open("create")}>
                  <Plus size={16} />
                  Create New Board
                </Button>
                <Link className="ui-button" href="/dashboard/ai-helper">
                  <Sparkles size={16} />
                  Ask AI
                </Link>
              </div>
            </div>
          )}
          <div className="dash-title">
            <h2>{section === "" ? "Your Boards" : title}</h2>
            {(section === "" || archived) && (
              <div>
                <select
                  value={sort}
                  onChange={(e) => setSort(e.target.value)}
                  aria-label="Sort boards"
                >
                  <option value="recent">Last edited</option>
                  <option value="name">Name</option>
                </select>
                <Button
                  aria-label="Grid view"
                  aria-pressed={layout === "grid"}
                  onClick={() => setLayout("grid")}
                >
                  <LayoutGrid size={16} />
                </Button>
                <Button
                  aria-label="List view"
                  aria-pressed={layout === "list"}
                  onClick={() => setLayout("list")}
                >
                  <List size={16} />
                </Button>
              </div>
            )}
          </div>
          {error ? (
            <ErrorState
              message={error}
              onRetry={() => setRevision((r) => r + 1)}
            />
          ) : loading ? (
            <Skeleton />
          ) : section === "settings" ? (
            <article className="ui-card">
              <h3>{profile?.name}</h3>
              <p>{profile?.email}</p>
              <p>{profile?.aiCredits} AI credits available</p>
              <UserButton />
            </article>
          ) : (
            <>
              {section === "ai-helper" && (
                <p>Select a board to open its AI Helper.</p>
              )}
              {section === "knowledge-base" && (
                <p>Open a workspace to view its source documents.</p>
              )}
              {items.length === 0 ? (
                <EmptyState
                  title={
                    query
                      ? "No matching boards"
                      : archived
                        ? "No archived boards"
                        : "Create your first board"
                  }
                >
                  {!archived && !query && (
                    <Button onClick={() => open("create")}>
                      Create New Board
                    </Button>
                  )}
                </EmptyState>
              ) : (
                <div className={"boards " + layout}>
                  {items.map((board) => (
                    <article key={board.id} className="board-card">
                      <Link
                        className="board-preview"
                        href={
                          "/workspace/" +
                          board.id +
                          (section === "ai-helper"
                            ? "?ai=1"
                            : section === "knowledge-base"
                              ? "?sources=1"
                              : "")
                        }
                        aria-label={"Open " + board.name}
                      >
                        {board.thumbnailKey ? (
                          <Image
                            unoptimized
                            src={board.thumbnailKey}
                            alt=""
                            width={320}
                            height={180}
                            style={{
                              width: "100%",
                              height: "100%",
                              objectFit: "contain",
                            }}
                          />
                        ) : (
                          <SquareDashed size={28} />
                        )}
                      </Link>
                      <div className="board-info">
                        <Link
                          href={
                            "/workspace/" +
                            board.id +
                            (section === "ai-helper"
                              ? "?ai=1"
                              : section === "knowledge-base"
                                ? "?sources=1"
                                : "")
                          }
                        >
                          <strong>{board.name}</strong>
                        </Link>
                        <p>
                          Edited{" "}
                          {new Date(board.updatedAt).toLocaleDateString()}
                        </p>
                        <span>Whiteboard</span>
                        <div className="card-actions">
                          {(archived
                            ? ["restore", "delete"]
                            : ["rename", "duplicate", "archive"]
                          ).map((action) => (
                            <button
                              disabled={busy}
                              key={action}
                              onClick={() =>
                                action === "rename" || action === "delete"
                                  ? open(action, board)
                                  : void act(action, board)
                              }
                            >
                              {action}
                            </button>
                          ))}
                        </div>
                      </div>
                    </article>
                  ))}
                </div>
              )}
              {next && (
                <Button disabled={busy} onClick={more}>
                  Load more
                </Button>
              )}
            </>
          )}
        </div>
      </main>
      <Dialog
        open={mode === "create" || mode === "rename"}
        title={mode === "rename" ? "Rename board" : "Create New Board"}
        onClose={() => {
          if (!busy) setMode(null);
        }}
      >
        <form
          onSubmit={(e) => {
            e.preventDefault();
            void act(
              mode === "rename" ? "rename" : "create",
              target ?? undefined,
            );
          }}
        >
          <Input
            label="Board name"
            required
            maxLength={120}
            value={name}
            onChange={(e) => setName(e.target.value)}
          />
          <label className="ui-field">
            Description (optional)
            <textarea
              maxLength={2000}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
            />
          </label>
          <Button
            type="submit"
            className="primary"
            disabled={
              busy ||
              !name.trim() ||
              Boolean(
                mode === "create" && profile && used >= profile.workspaceLimit,
              )
            }
          >
            {busy
              ? "Saving…"
              : mode === "rename"
                ? "Save changes"
                : "Create board"}
          </Button>
        </form>
      </Dialog>
      <ConfirmDialog
        open={mode === "delete"}
        title="Permanently delete board?"
        detail={
          "This removes " +
          (target?.name ?? "this board") +
          " and its contents."
        }
        busy={busy}
        onClose={() => setMode(null)}
        onConfirm={() => void act("delete", target ?? undefined)}
      />
    </div>
  );
}
