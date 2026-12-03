import {
  exportToBlob,
  exportToSvg,
  serializeAsJSON,
} from "@excalidraw/excalidraw";
import type { ExcalidrawImperativeAPI } from "@excalidraw/excalidraw/types";
export async function exportBoard(
  api: ExcalidrawImperativeAPI,
  format: string,
  name: string,
  selection: boolean,
  scale: number,
  background: boolean,
) {
  const state = api.getAppState(),
    all = api.getSceneElements();
  const selected = all.filter((e) => state.selectedElementIds[e.id]);
  const ids = new Set(selected.map((e) => e.id));
  const elements = selection
    ? all.filter(
        (e) =>
          ids.has(e.id) ||
          (e.type === "text" && e.containerId && ids.has(e.containerId)),
      )
    : all;
  if (!elements.length) throw Error("Select or draw an element to export.");
  const used = new Set<string>(
    elements.flatMap((e) => (e.type === "image" && e.fileId ? [e.fileId] : [])),
  );
  const files = Object.fromEntries(
    Object.entries(api.getFiles()).filter(([id]) => used.has(id)),
  );
  const cleanName =
    name
      .replace(/[^\p{L}\p{N} _-]/gu, "")
      .trim()
      .slice(0, 90) || "CollabAI";
  const appState = {
    ...state,
    exportBackground: background,
    exportScale: scale,
  };
  let blob: Blob;
  if (format === "excalidraw") {
    blob = new Blob([serializeAsJSON(elements, appState, files, "local")], {
      type: "application/json",
    });
  } else if (format === "svg") {
    const svg: SVGSVGElement = await exportToSvg({ elements, appState, files });
    svg.querySelectorAll("script,foreignObject").forEach((n) => n.remove());
    svg.querySelectorAll("a").forEach((a) => a.replaceWith(...a.childNodes));
    blob = new Blob([svg.outerHTML], { type: "image/svg+xml" });
  } else {
    const png = await exportToBlob({
      elements,
      appState,
      files,
      mimeType: "image/png",
      maxWidthOrHeight: Math.min(4096, 1600 * scale),
    });
    if (format === "pdf") {
      const { jsPDF } = await import("jspdf");
      const bitmap = await createImageBitmap(png);
      const doc = new jsPDF({
        orientation: bitmap.width >= bitmap.height ? "landscape" : "portrait",
        unit: "px",
        format: [bitmap.width, bitmap.height],
        hotfixes: ["px_scaling"],
      });
      doc.addImage(
        new Uint8Array(await png.arrayBuffer()),
        "PNG",
        0,
        0,
        bitmap.width,
        bitmap.height,
      );
      bitmap.close();
      blob = doc.output("blob");
    } else blob = png;
  }
  const url = URL.createObjectURL(blob),
    a = document.createElement("a");
  a.href = url;
  a.download = cleanName + "." + format;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
