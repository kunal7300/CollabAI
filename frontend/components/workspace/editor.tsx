"use client";
import { useState } from "react";
import {
  Excalidraw,
  MainMenu,
  convertToExcalidrawElements,
  CaptureUpdateAction,
  viewportCoordsToSceneCoords,
} from "@excalidraw/excalidraw";
import type {
  ExcalidrawImperativeAPI,
  ExcalidrawInitialDataState,
  AppState,
  BinaryFiles,
} from "@excalidraw/excalidraw/types";
import type { ExcalidrawElement } from "@excalidraw/excalidraw/element/types";
import "@excalidraw/excalidraw/index.css";
import {
  MousePointer2,
  Hand,
  Square,
  Diamond,
  Circle,
  MoveUpRight,
  Minus,
  Pencil,
  Type,
  ImagePlus,
  Eraser,
  StickyNote,
  Smile,
  Scan,
} from "lucide-react";
import { Button, Dialog, Input } from "../ui";
import { readTheme, saveTheme } from "../../lib/theme";
const tools = [
  ["selection", "Select", MousePointer2, "#7037c2"],
  ["hand", "Pan", Hand, "#0c9dab"],
  ["rectangle", "Rectangle", Square, "#2773cd"],
  ["diamond", "Diamond", Diamond, "#18a071"],
  ["ellipse", "Ellipse", Circle, "#c48618"],
  ["arrow", "Arrow", MoveUpRight, "#7d45cb"],
  ["line", "Line", Minus, "#a63765"],
  ["freedraw", "Free draw", Pencil, "#bb590e"],
  ["text", "Text", Type, "#5444b7"],
  ["image", "Image", ImagePlus, "#168349"],
  ["eraser", "Eraser", Eraser, "#c22b56"],
] as const;
const colors = [
  ["Yellow", "#fff3bf"],
  ["Pink", "#ffdeeb"],
  ["Blue", "#d0ebff"],
  ["Green", "#d3f9d8"],
  ["Purple", "#e5dbff"],
];
const emoji = [
  ["happy", "😄"],
  ["idea", "💡"],
  ["check", "✅"],
  ["fire", "🔥"],
  ["target", "🎯"],
  ["eyes", "👀"],
  ["star", "⭐"],
  ["launch", "🚀"],
  ["think", "🤔"],
  ["love", "❤️"],
];
export interface CanvasProps {
  name: string;
  initial: ExcalidrawInitialDataState;
  readOnly?: boolean;
  onReady?: (api: ExcalidrawImperativeAPI) => void;
  onScene?: (
    elements: readonly ExcalidrawElement[],
    state: AppState,
    files: BinaryFiles,
  ) => void;
}
export default function Editor({
  name,
  initial,
  readOnly = false,
  onReady,
  onScene,
}: CanvasProps) {
  const [api, setApi] = useState<ExcalidrawImperativeAPI | null>(null),
    [active, setActive] = useState("selection");
  const [picker, setPicker] = useState<"note" | "emoji" | null>(null),
    [search, setSearch] = useState(""),
    [color, setColor] = useState(colors[0][1]),
    [note, setNote] = useState("");
  const [initialTheme] = useState(readTheme);
  function insert(value: string, sticky: boolean) {
    if (!api || readOnly) return;
    const state = api.getAppState();
    const { x, y } = viewportCoordsToSceneCoords(
      {
        clientX: state.offsetLeft + state.width / 2,
        clientY: state.offsetTop + state.height / 2,
      },
      state,
    );
    const added = convertToExcalidrawElements(
      sticky
        ? [
            {
              type: "rectangle",
              x: x - 85,
              y: y - 65,
              width: 170,
              height: 130,
              backgroundColor: color,
              fillStyle: "solid",
              strokeColor: "#ad8c47",
              roundness: { type: 3 },
              label: { text: value, fontSize: 18 },
            },
          ]
        : [{ type: "text", x, y, text: value, fontSize: 46 }],
    );
    api.updateScene({
      elements: [...api.getSceneElements(), ...added],
      captureUpdate: CaptureUpdateAction.IMMEDIATELY,
    });
    setPicker(null);
    setNote("");
    setSearch("");
  }
  return (
    <div className="canvas-shell">
      <div className="drawing-surface">
        <Excalidraw
          initialData={{
            ...initial,
            appState: { ...initial.appState, theme: initialTheme },
          }}
          name={name}
          viewModeEnabled={readOnly}
          excalidrawAPI={(instance) => {
            setApi(instance);
            onReady?.(instance);
          }}
          onChange={(elements, state, files) => {
            setActive(state.activeTool.type);
            if (state.theme !== readTheme()) saveTheme(state.theme);
            onScene?.(elements, state, files);
          }}
          UIOptions={{
            canvasActions: { loadScene: false, saveToActiveFile: false },
          }}
        >
          <MainMenu>
            <MainMenu.DefaultItems.LoadScene />
            <MainMenu.DefaultItems.SaveToActiveFile />
            <MainMenu.DefaultItems.Export />
            <MainMenu.DefaultItems.SaveAsImage />
            <MainMenu.DefaultItems.SearchMenu />
            <MainMenu.DefaultItems.Help />
            <MainMenu.DefaultItems.ClearCanvas />
            <MainMenu.Separator />
            <MainMenu.DefaultItems.ToggleTheme />
            <MainMenu.DefaultItems.ChangeCanvasBackground />
          </MainMenu>
        </Excalidraw>
      </div>
      {!readOnly && (
        <>
          <div
            className="drawing-tools"
            role="toolbar"
            aria-label="Drawing tools"
          >
            {tools.map(([tool, label, Icon, c]) => (
              <button
                key={tool}
                type="button"
                aria-label={label}
                title={label}
                aria-pressed={active === tool}
                onClick={() => api?.setActiveTool({ type: tool })}
                style={{ color: c }}
              >
                <Icon size={18} />
              </button>
            ))}
          </div>
          <div className="canvas-bottom">
            <Button onClick={() => setPicker("note")}>
              <StickyNote size={16} />
              Notes
            </Button>
            <Button onClick={() => setPicker("emoji")}>
              <Smile size={16} />
              Emoji
            </Button>
            <Button
              aria-label="Fit board"
              onClick={() =>
                api?.scrollToContent(api.getSceneElements(), {
                  fitToContent: true,
                })
              }
            >
              <Scan size={16} />
            </Button>
          </div>
        </>
      )}
      <Dialog
        open={picker === "note"}
        onClose={() => setPicker(null)}
        title="Add a sticky note"
      >
        <form
          onSubmit={(e) => {
            e.preventDefault();
            insert(note.trim(), true);
          }}
        >
          <Input
            label="Note text"
            maxLength={1500}
            value={note}
            onChange={(e) => setNote(e.target.value)}
          />
          <div className="swatches">
            {colors.map(([name, c]) => (
              <button
                key={c}
                type="button"
                aria-label={name}
                aria-pressed={c === color}
                style={{ background: c }}
                onClick={() => setColor(c)}
              />
            ))}
          </div>
          <Button type="submit" disabled={!note.trim()}>
            Insert note
          </Button>
        </form>
      </Dialog>
      <Dialog
        open={picker === "emoji"}
        onClose={() => setPicker(null)}
        title="Insert emoji"
      >
        <Input
          label="Search emoji"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />
        <div className="emojis">
          {emoji
            .filter(([name]) => name.includes(search.toLowerCase()))
            .map(([name, value]) => (
              <button
                key={name}
                aria-label={name}
                onClick={() => insert(value, false)}
              >
                {value}
              </button>
            ))}
        </div>
      </Dialog>
    </div>
  );
}
