import { randomInt, randomUUID } from "node:crypto";
import type { AgentPlan } from "@collabai/shared";
type Element = Record<string, unknown> & { id: string; type: string };
const fontSize = 18;
function nonce() {
  return randomInt(2147483647);
}
function base(
  type: string,
  x: number,
  y: number,
  width: number,
  height: number,
): Element {
  return {
    id: randomUUID(),
    type,
    x,
    y,
    width,
    height,
    angle: 0,
    strokeColor: "#334155",
    backgroundColor:
      type === "text" || type === "arrow" ? "transparent" : "#dbeafe",
    fillStyle: "solid",
    strokeWidth: 2,
    strokeStyle: "solid",
    roughness: 0,
    opacity: 100,
    groupIds: [],
    frameId: null,
    roundness: null,
    seed: nonce(),
    version: 1,
    versionNonce: nonce(),
    updated: Date.now(),
    isDeleted: false,
    boundElements: null,
    link: null,
    locked: false,
  };
}
function textElement(
  label: string,
  x: number,
  y: number,
  containerId: string | null,
): Element {
  return {
    ...base(
      "text",
      x,
      y,
      Math.min(360, Math.max(60, label.length * 10)),
      fontSize * 1.25,
    ),
    text: label,
    originalText: label,
    fontSize,
    fontFamily: 2,
    textAlign: containerId ? "center" : "left",
    verticalAlign: containerId ? "middle" : "top",
    containerId,
    autoResize: true,
    lineHeight: 1.25,
  };
}
function touch(e: Element, changes: Record<string, unknown>) {
  if (e.locked) throw Error("A locked element would change.");
  Object.assign(e, changes, {
    updated: Date.now(),
    version: Number(e.version || 0) + 1,
    versionNonce: nonce(),
  });
}
function bound(e: Element): { id: string; type: string }[] {
  return Array.isArray(e.boundElements) ? e.boundElements : [];
}
function bind(e: Element, t: Element) {
  touch(e, { boundElements: [...bound(e), { id: t.id, type: t.type }] });
}
function bindingId(value: unknown) {
  return typeof value === "object" &&
    value &&
    "elementId" in value &&
    typeof value.elementId === "string"
    ? value.elementId
    : null;
}
function attachText(
  elements: Map<string, Element>,
  container: Element,
  label: string,
) {
  const text = textElement(
    label,
    Number(container.x) + 8,
    Number(container.y) +
      Math.max(4, (Number(container.height) - fontSize * 1.25) / 2),
    container.id,
  );
  text.width = Math.max(16, Number(container.width) - 16);
  elements.set(text.id, text);
  bind(container, text);
}
function addConnection(a: Element, b: Element) {
  const x = Number(a.x) + Number(a.width),
    y = Number(a.y) + Number(a.height) / 2;
  const dx = Number(b.x) - x,
    dy = Number(b.y) + Number(b.height) / 2 - y;
  return {
    ...base("arrow", x, y, Math.abs(dx), Math.abs(dy)),
    points: [
      [0, 0],
      [dx, dy],
    ],
    startBinding: { elementId: a.id, focus: 0, gap: 1 },
    endBinding: { elementId: b.id, focus: 0, gap: 1 },
    startArrowhead: null,
    endArrowhead: "arrow",
    lastCommittedPoint: null,
    elbowed: false,
  };
}
export function applyScenePatch(
  scene: Record<string, unknown>,
  plan: AgentPlan,
) {
  const source = (scene.elements ?? []) as Element[];
  const elements = new Map(source.map((e) => [e.id, { ...e }])),
    aliases = new Map<string, string>();
  const removed = new Set(plan.deletions);
  function existing(id: string) {
    const item = elements.get(id);
    if (!item || item.isDeleted || removed.has(id))
      throw Error("Unknown or deleted element.");
    return item;
  }
  for (const a of plan.additions) {
    if (aliases.has(a.ref) || elements.has(a.ref) || removed.has(a.ref))
      throw Error("Duplicate proposed reference.");
    const item =
      a.type === "text"
        ? textElement(a.label, a.x, a.y, null)
        : base(a.type, a.x, a.y, 190, 80);
    elements.set(item.id, item);
    aliases.set(a.ref, item.id);
    if (item.type !== "text") attachText(elements, item, a.label);
  }
  for (const u of plan.updates) {
    const e = existing(u.id);
    const { text, ...values } = u.changes;
    const oldX = Number(e.x),
      oldY = Number(e.y);
    touch(e, values);
    const label =
      e.type === "text"
        ? e
        : [...elements.values()].find(
            (item) => item.type === "text" && item.containerId === e.id,
          );
    if (
      label &&
      label !== e &&
      (values.x !== undefined || values.y !== undefined)
    ) {
      touch(label, {
        x: Number(label.x) + Number(e.x) - oldX,
        y: Number(label.y) + Number(e.y) - oldY,
      });
    }
    if (text !== undefined) {
      if (!label) attachText(elements, e, text);
      else touch(label, { text, originalText: text });
    }
  }
  for (const c of plan.connections) {
    const a = existing(aliases.get(c.from) ?? c.from),
      b = existing(aliases.get(c.to) ?? c.to);
    if (a === b) throw Error("A connection needs distinct endpoints.");
    const arrow = addConnection(a, b);
    elements.set(arrow.id, arrow);
    bind(a, arrow);
    bind(b, arrow);
    if (c.label) attachText(elements, arrow, c.label);
  }
  for (const id of removed) {
    const item = elements.get(id);
    if (!item || item.isDeleted || item.locked)
      throw Error("Unknown or locked deletion target.");
  }
  for (const item of elements.values()) {
    if (typeof item.containerId === "string" && removed.has(item.containerId)) {
      if (item.locked) throw Error("A locked label would be deleted.");
      removed.add(item.id);
    }
  }
  for (const item of elements.values()) {
    if (removed.has(item.id)) continue;
    for (const k of ["startBinding", "endBinding"]) {
      const target = bindingId(item[k]);
      if (target && removed.has(target)) touch(item, { [k]: null });
    }
    const links = bound(item);
    const retained = links.filter((link) => !removed.has(link.id));
    if (links.length !== retained.length)
      touch(item, { boundElements: retained });
  }
  return {
    ...scene,
    elements: [...elements.values()].filter((e) => !removed.has(e.id)),
  };
}
