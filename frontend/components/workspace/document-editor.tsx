"use client";
import { useRef, useState } from "react";
import { EditorContent, useEditor, useEditorState } from "@tiptap/react";
import type { JSONContent } from "@tiptap/core";
import StarterKit from "@tiptap/starter-kit";
import { TaskItem, TaskList } from "@tiptap/extension-list";
import Image from "@tiptap/extension-image";
import { Markdown } from "@tiptap/markdown";
import { cleanDocument } from "@collabai/shared";
import { Button, Dialog, Input } from "../ui";
import { toast } from "sonner";
import "./document.css";
type Action = "summarize" | "improve" | "actions" | "canvas";
interface Props {
  initial: JSONContent;
  readOnly: boolean;
  onUpdate?: (value: JSONContent) => void;
  onDiagram?: (text: string) => void;
  assist?: (action: Action, text: string) => Promise<string>;
  selection?: () => string;
}
export function DocumentEditor({
  initial,
  onUpdate,
  onDiagram,
  assist,
  selection,
  readOnly,
}: Props) {
  const [link, setLink] = useState<"link" | "image" | null>(null),
    [url, setUrl] = useState(""),
    [busy, setBusy] = useState(false),
    [preview, setPreview] = useState("");
  const pending = useRef<{ from: number; to: number; doc: unknown } | null>(
    null,
  );
  const editor = useEditor({
    immediatelyRender: false,
    editable: !readOnly,
    extensions: [
      StarterKit.configure({ link: { openOnClick: false, autolink: false } }),
      TaskList,
      TaskItem.configure({ nested: true }),
      Image,
      Markdown,
    ],
    content: cleanDocument(initial),
    editorProps: {
      attributes: {
        "aria-label": "Document content",
        role: "textbox",
        "aria-multiline": "true",
      },
    },
    onUpdate: ({ editor }) => onUpdate?.(editor.getJSON()),
  });
  const words = useEditorState({
    editor,
    selector: ({ editor }) =>
      editor?.getText().trim().split(/\s+/).filter(Boolean).length ?? 0,
  });
  if (!editor) return null;
  const chain = () => editor.chain().focus();
  const text = () => {
    const { from, to } = editor.state.selection;
    return from === to
      ? editor.getText()
      : editor.state.doc.textBetween(from, to, "\n");
  };
  const actions = [
    ["Heading", () => chain().toggleHeading({ level: 2 }).run()],
    ["Bold", () => chain().toggleBold().run()],
    ["Italic", () => chain().toggleItalic().run()],
    ["Underline", () => chain().toggleUnderline().run()],
    ["Strike", () => chain().toggleStrike().run()],
    ["Bullets", () => chain().toggleBulletList().run()],
    ["Numbers", () => chain().toggleOrderedList().run()],
    ["Tasks", () => chain().toggleTaskList().run()],
    ["Quote", () => chain().toggleBlockquote().run()],
    ["Code", () => chain().toggleCodeBlock().run()],
    ["Undo", () => chain().undo().run()],
    ["Redo", () => chain().redo().run()],
  ] as const;
  const download = (markdown: boolean) => {
    const blob = new Blob(
      [markdown ? editor.getMarkdown() : editor.getText()],
      { type: markdown ? "text/markdown" : "text/plain" },
    );
    const u = URL.createObjectURL(blob),
      a = document.createElement("a");
    a.href = u;
    a.download = markdown ? "document.md" : "document.txt";
    a.click();
    setTimeout(() => URL.revokeObjectURL(u), 1000);
  };
  async function ask(action: Action) {
    if (!assist || !editor || busy) return;
    const selected = action === "canvas" ? selection?.() : text();
    if (!selected?.trim()) {
      toast.error(
        action === "canvas"
          ? "Select canvas elements first."
          : "Enter or select some text first.",
      );
      return;
    }
    const { from, to } = editor.state.selection;
    pending.current = { from, to, doc: editor.state.doc };
    setBusy(true);
    setPreview("");
    try {
      setPreview(await assist(action, selected));
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "The request failed.");
    } finally {
      setBusy(false);
    }
  }
  return (
    <section className="doc-sheet">
      <div
        className="doc-tools"
        role="toolbar"
        aria-label="Document formatting"
      >
        {!readOnly && (
          <>
            {actions.map(([label, fn]) => (
              <Button key={label} onClick={() => fn()}>
                {label}
              </Button>
            ))}
            {(["link", "image"] as const).map((type) => (
              <Button
                key={type}
                onClick={() => {
                  setUrl("");
                  setLink(type);
                }}
              >
                {type === "link" ? "Link" : "Image"}
              </Button>
            ))}
          </>
        )}
        <Button onClick={() => download(true)}>Markdown</Button>
        <Button onClick={() => download(false)}>Plain text</Button>
      </div>
      <EditorContent editor={editor} />
      <div className="doc-tools">
        <span>{words} words</span>
        {!readOnly && assist && (
          <>
            {(
              [
                ["summarize", "Summarize"],
                ["improve", "Improve writing"],
                ["actions", "Extract actions"],
                ["canvas", "Document selected shapes"],
              ] as const
            ).map(([id, label]) => (
              <Button disabled={busy} key={id} onClick={() => void ask(id)}>
                {label}
              </Button>
            ))}
            <Button disabled={!words} onClick={() => onDiagram?.(text())}>
              Text to diagram
            </Button>
          </>
        )}
      </div>
      {preview && (
        <aside aria-label="AI preview">
          <h3>Suggested text</h3>
          <p>{preview}</p>
          <Button
            onClick={() => {
              const range = pending.current;
              if (!range || range.doc !== editor.state.doc) {
                toast.error("The document changed. Request a new suggestion.");
                return;
              }
              chain()
                .insertContentAt(
                  { from: range.from, to: range.to },
                  preview.split(/\n+/).map((line) => ({
                    type: "paragraph",
                    content: [{ type: "text", text: line }],
                  })),
                )
                .run();
              setPreview("");
            }}
          >
            Apply suggestion
          </Button>
          <Button onClick={() => setPreview("")}>Dismiss</Button>
        </aside>
      )}
      <Dialog
        title={link === "image" ? "Insert image" : "Add link"}
        open={!!link}
        onClose={() => setLink(null)}
      >
        <form
          onSubmit={(e) => {
            e.preventDefault();
            let u: URL;
            try {
              u = new URL(url);
            } catch {
              toast.error("Enter a valid URL.");
              return;
            }
            if (
              !(
                link === "image" ? ["https:"] : ["http:", "https:", "mailto:"]
              ).includes(u.protocol)
            ) {
              toast.error("Unsupported URL.");
              return;
            }
            if (link === "image") chain().setImage({ src: u.href }).run();
            else if (editor.state.selection.empty)
              chain()
                .insertContent({
                  type: "text",
                  text: u.href,
                  marks: [{ type: "link", attrs: { href: u.href } }],
                })
                .run();
            else
              chain().extendMarkRange("link").setLink({ href: u.href }).run();
            setLink(null);
          }}
        >
          <Input
            label="URL"
            type="url"
            required
            value={url}
            onChange={(e) => setUrl(e.target.value)}
          />
          <Button type="submit">Insert</Button>
        </form>
      </Dialog>
    </section>
  );
}
