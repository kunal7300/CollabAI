import { z } from "zod";
type Node = {
  type: string;
  text?: string;
  attrs?: Record<string, unknown>;
  content?: Node[];
  marks?: { type: string; attrs?: Record<string, unknown> }[];
};
const nodeTypes = new Set([
  "doc",
  "paragraph",
  "heading",
  "text",
  "blockquote",
  "codeBlock",
  "hardBreak",
  "horizontalRule",
  "orderedList",
  "bulletList",
  "listItem",
  "taskList",
  "taskItem",
  "image",
]);
const basicMarks = new Set(["bold", "italic", "underline", "strike", "code"]);
function url(value: unknown, image = false) {
  if (typeof value !== "string" || value.length > 4096) return false;
  try {
    return (image ? ["https:"] : ["https:", "http:", "mailto:"]).includes(
      new URL(value).protocol,
    );
  } catch {
    return false;
  }
}
export function cleanDocument(raw: unknown): Node {
  let count = 0;
  function clean(node: unknown, depth: number): Node {
    if (!node || typeof node !== "object" || depth > 24 || ++count > 12000)
      throw Error("Invalid document structure.");
    const n = node as Node;
    if (!nodeTypes.has(n.type)) throw Error("Unsupported document content.");
    const copy: Node = { type: n.type },
      attrs = n.attrs ?? {};
    if (n.type === "text") {
      if (typeof n.text !== "string" || n.text.length > 120000)
        throw Error("Invalid text.");
      copy.text = n.text;
    }
    if (n.type === "heading") {
      if (![1, 2, 3, 4, 5, 6].includes(Number(attrs.level)))
        throw Error("Invalid heading.");
      copy.attrs = { level: Number(attrs.level) };
    }
    if (n.type === "image") {
      if (!url(attrs.src, true)) throw Error("Images require HTTPS.");
      copy.attrs = {
        src: attrs.src,
        alt: typeof attrs.alt === "string" ? attrs.alt.slice(0, 250) : null,
      };
    }
    if (n.type === "taskItem") copy.attrs = { checked: attrs.checked === true };
    if (n.type === "orderedList")
      copy.attrs = {
        start:
          Number.isInteger(attrs.start) && Number(attrs.start) > 0
            ? Number(attrs.start)
            : 1,
      };
    if (n.type === "codeBlock")
      copy.attrs = {
        language:
          typeof attrs.language === "string" &&
          /^[a-z0-9_+-]{1,24}$/i.test(attrs.language)
            ? attrs.language
            : null,
      };
    if (n.content) {
      if (!Array.isArray(n.content) || n.content.length > 12000)
        throw Error("Invalid document children.");
      copy.content = n.content.map((c) => clean(c, depth + 1));
    }
    if (n.marks) {
      if (!Array.isArray(n.marks) || n.marks.length > 10)
        throw Error("Invalid marks.");
      copy.marks = n.marks.map((m) => {
        if (basicMarks.has(m.type)) return { type: m.type };
        if (m.type === "link" && url(m.attrs?.href))
          return {
            type: "link",
            attrs: {
              href: m.attrs!.href,
              rel: "noopener noreferrer nofollow",
              target: "_blank",
            },
          };
        throw Error("Invalid link or mark.");
      });
    }
    return copy;
  }
  const doc = clean(raw, 0);
  if (doc.type !== "doc") throw Error("Expected a document.");
  return doc;
}
export const documentSchema = z
  .record(z.string(), z.unknown())
  .transform((v, ctx) => {
    try {
      return cleanDocument(v) as Record<string, unknown>;
    } catch {
      ctx.addIssue({ code: "custom", message: "Invalid rich-text document" });
      return z.NEVER;
    }
  });
