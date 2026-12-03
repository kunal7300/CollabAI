import {
  CaptureUpdateAction,
  convertToExcalidrawElements,
} from "@excalidraw/excalidraw";
import type { ExcalidrawImperativeAPI } from "@excalidraw/excalidraw/types";
import type { Diagram } from "@collabai/shared";
import { layoutDiagram } from "./diagram-layout";
export function insertDiagram(api: ExcalidrawImperativeAPI, diagram: Diagram) {
  const current = api.getSceneElements(),
    nodes = layoutDiagram(diagram),
    byId = new Map(nodes.map((n) => [n.id, n])),
    ids = new Map(nodes.map((n) => [n.id, crypto.randomUUID()]));
  const x =
    current.reduce((right, e) => Math.max(right, e.x + Math.abs(e.width)), 0) +
    (current.length ? 100 : 0);
  const added = convertToExcalidrawElements(
    [
      ...nodes.map((n) => ({
        type: n.type,
        id: ids.get(n.id)!,
        x: x + n.x,
        y: n.y,
        width: n.width,
        height: n.height,
        backgroundColor: n.type === "diamond" ? "#fff3bf" : "#dbeafe",
        fillStyle: "solid" as const,
        roughness: 0,
        label: { text: n.label, fontSize: 16 },
      })),
      ...diagram.edges.map((e) => {
        const source = byId.get(e.source)!;
        const target = byId.get(e.target)!;
        const sourceCenterX = source.x + source.width / 2;
        const sourceCenterY = source.y + source.height / 2;
        const targetCenterX = target.x + target.width / 2;
        const targetCenterY = target.y + target.height / 2;
        const horizontal =
          Math.abs(targetCenterX - sourceCenterX) >=
          Math.abs(targetCenterY - sourceCenterY);
        const direction = horizontal
          ? Math.sign(targetCenterX - sourceCenterX) || 1
          : Math.sign(targetCenterY - sourceCenterY) || 1;
        const fromX =
          x + sourceCenterX + (horizontal ? (direction * source.width) / 2 : 0);
        const fromY =
          sourceCenterY + (horizontal ? 0 : (direction * source.height) / 2);
        const toX =
          x + targetCenterX - (horizontal ? (direction * target.width) / 2 : 0);
        const toY =
          targetCenterY - (horizontal ? 0 : (direction * target.height) / 2);
        return {
          type: "arrow" as const,
          x: fromX,
          y: fromY,
          points: [
            [0, 0],
            [toX - fromX, toY - fromY],
          ] as const,
          start: { id: ids.get(e.source)! },
          end: { id: ids.get(e.target)! },
          ...(e.label ? { label: { text: e.label, fontSize: 13 } } : {}),
        };
      }),
    ],
    { regenerateIds: false },
  );
  api.updateScene({
    elements: [...current, ...added],
    captureUpdate: CaptureUpdateAction.IMMEDIATELY,
  });
  api.scrollToContent(added, { fitToContent: true });
}
