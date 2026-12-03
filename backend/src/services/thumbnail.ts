export function thumbnail(scene: { elements: Record<string, unknown>[] }) {
  const boxes = scene.elements
    .filter(
      (e) =>
        !e.isDeleted &&
        [e.x, e.y, e.width, e.height].every(
          (v) =>
            typeof v === "number" && Number.isFinite(v) && Math.abs(v) < 1e7,
        ),
    )
    .slice(0, 100)
    .map((e) => ({
      type: e.type,
      x: Number(e.x),
      y: Number(e.y),
      w: Math.max(1, Number(e.width)),
      h: Math.max(1, Number(e.height)),
      fill:
        typeof e.backgroundColor === "string" &&
        /^#[0-9a-f]{3,8}$/i.test(e.backgroundColor)
          ? e.backgroundColor
          : "none",
      stroke:
        typeof e.strokeColor === "string" &&
        /^#[0-9a-f]{3,8}$/i.test(e.strokeColor)
          ? e.strokeColor
          : "#61738c",
    }));
  if (!boxes.length) return null;
  const x = Math.min(...boxes.map((b) => b.x)) - 12,
    y = Math.min(...boxes.map((b) => b.y)) - 12,
    w = Math.max(...boxes.map((b) => b.x + b.w)) - x + 12,
    h = Math.max(...boxes.map((b) => b.y + b.h)) - y + 12;
  const body = boxes
    .map((b) => {
      const attr = `fill="${b.fill}" stroke="${b.stroke}" vector-effect="non-scaling-stroke"`;
      if (b.type === "ellipse")
        return `<ellipse cx="${b.x + b.w / 2}" cy="${b.y + b.h / 2}" rx="${b.w / 2}" ry="${b.h / 2}" ${attr}/>`;
      if (b.type === "diamond")
        return `<polygon points="${b.x + b.w / 2},${b.y} ${b.x + b.w},${b.y + b.h / 2} ${b.x + b.w / 2},${b.y + b.h} ${b.x},${b.y + b.h / 2}" ${attr}/>`;
      if (
        b.type === "line" ||
        b.type === "arrow" ||
        b.type === "text" ||
        b.type === "freedraw"
      )
        return `<path d="M${b.x} ${b.y}l${b.w} ${b.type === "text" ? 0 : b.h}" ${attr}/>`;
      return `<rect x="${b.x}" y="${b.y}" width="${b.w}" height="${b.h}" rx="2" ${attr}/>`;
    })
    .join("");
  return (
    "data:image/svg+xml;base64," +
    Buffer.from(
      `<svg xmlns="http://www.w3.org/2000/svg" width="320" height="180" viewBox="${x} ${y} ${w} ${h}">${body}</svg>`,
    ).toString("base64")
  );
}
