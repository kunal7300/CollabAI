import { insertDiagram } from "../../frontend/lib/insert-diagram";
import { diagramSchema } from "@collabai/shared";
import { createRoot } from "react-dom/client";
import { exportBoard } from "../../frontend/lib/export-board";
import type { ExcalidrawImperativeAPI } from "@excalidraw/excalidraw/types";
import { useRef, useState } from "react";
import Editor from "../../frontend/components/workspace/editor";
import "../../frontend/components/workspace/workspace.css";
import "../../frontend/app/ui.css";
function Fixture() {
  const api = useRef<ExcalidrawImperativeAPI | null>(null);
  const [text, setText] = useState("");
  return (
    <main className="workspace">
      <div>
        {["png", "svg", "excalidraw", "pdf"].map((f) => (
          <button
            key={f}
            onClick={() =>
              api.current &&
              void exportBoard(api.current, f, "Test", false, 1, true)
            }
          >
            Export {f}
          </button>
        ))}
      </div>
      <button
        onClick={() => {
          if (api.current)
            insertDiagram(
              api.current,
              diagramSchema.parse({
                title: "Approval",
                type: "flowchart",
                nodes: [
                  { id: "review", type: "rectangle", label: "Review request" },
                  { id: "done", type: "ellipse", label: "Decision recorded" },
                ],
                edges: [
                  { source: "review", target: "done", label: "Approved" },
                ],
              }),
            );
        }}
      >
        Insert test diagram
      </button>
      <output aria-label="Scene">{text}</output>
      <Editor
        onReady={(instance) => {
          api.current = instance;
        }}
        name="Test document"
        initial={{ elements: [] }}
        onScene={(elements) =>
          setText(
            elements
              .filter((e) => !e.isDeleted)
              .map((e) => (e.type === "text" ? e.text : e.type))
              .join(" "),
          )
        }
      />
    </main>
  );
}
createRoot(document.getElementById("root")!).render(<Fixture />);
