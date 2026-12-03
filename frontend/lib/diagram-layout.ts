import dagre from "@dagrejs/dagre";
import type { Diagram } from "@collabai/shared";
export function layoutDiagram(d: Diagram) {
  const graph = new dagre.graphlib.Graph()
    .setGraph({
      rankdir: "LR",
      ranksep: 90,
      nodesep: 50,
      marginx: 15,
      marginy: 15,
    })
    .setDefaultEdgeLabel(() => ({}));
  const wire = d.type === "web-mockup" || d.type === "mobile-mockup";
  const width = d.type === "mobile-mockup" ? 240 : 190;
  for (const n of d.nodes) graph.setNode(n.id, { width, height: 80 });
  for (const e of d.edges) graph.setEdge(e.source, e.target);
  if (!wire) dagre.layout(graph);
  return d.nodes.map((n, i) => {
    const p = graph.node(n.id);
    return {
      ...n,
      width,
      height: 80,
      x: wire
        ? d.type === "mobile-mockup"
          ? 15
          : 15 + (i % 3) * 230
        : p.x - width / 2,
      y: wire
        ? 15 + (d.type === "mobile-mockup" ? i : Math.floor(i / 3)) * 110
        : p.y - 40,
    };
  });
}
