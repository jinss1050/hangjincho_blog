(() => {
  const svgNS = "http://www.w3.org/2000/svg";
  const nodeColors = ["#a7dbba", "#fff2d8", "#f7b48d"];
  const lineColors = ["#a4cdb5", "#ded0ae"];
  const columnX = [60, 240, 420];
  const radius = 18;
  let diagramCount = 0;

  window.renderSweepDiagram = function renderSweepDiagram(svg, graph) {
    const prefix = "sweep-diagram-" + ++diagramCount;
    function element(name, attributes = {}, text = "") {
      const result = svg.ownerDocument.createElementNS(svgNS, name);
      for (const [key, value] of Object.entries(attributes)) {
        result.setAttribute(key, value);
      }
      if (text) result.textContent = text;
      return result;
    }

    const points = new Map();
    graph.layers.forEach((layer, column) => {
      layer.forEach((node, row) => {
        points.set(node.id, {
          ...node,
          column,
          x: columnX[column],
          y: 100 + (row - (layer.length - 1) / 2) * 48
        });
      });
    });

    const title = element("title", { id: prefix + "-title" }, "Computation graph");
    const [inputs, hidden, outputs] = graph.layers;
    const connections = graph.edges.map(({ from, to }) =>
      points.get(from).label + " to " + points.get(to).label
    );
    const description = element("desc", { id: prefix + "-desc" },
      "Inputs (" + inputs.length + "), hidden nodes (" + hidden.length +
      "), and outputs (" + outputs.length + ") run from left to right. Connections: " +
      connections.join(", ") + ".");
    const defs = element("defs");
    lineColors.forEach((color, column) => {
      const arrow = element("marker", {
        id: prefix + "-arrow-" + column, viewBox: "0 0 8 8",
        refX: 7, refY: 4, markerWidth: 7, markerHeight: 7,
        markerUnits: "userSpaceOnUse", orient: "auto"
      });
      arrow.append(element("path", { d: "M0 0.5 L7 4 L0 7.5 L1.5 4 Z", fill: color }));
      defs.append(arrow);
    });

    const lines = element("g", { fill: "none" });
    graph.edges.forEach(({ from, to, weight }) => {
      const a = points.get(from);
      const b = points.get(to);
      // Approach the circumference along each edge's own angle so arrows fan out.
      const distance = Math.hypot(b.x - a.x, b.y - a.y);
      const dx = (b.x - a.x) / distance;
      const dy = (b.y - a.y) / distance;
      const path = element("line", {
        x1: a.x + (radius + 1) * dx, y1: a.y + (radius + 1) * dy,
        x2: b.x - (radius + 3) * dx, y2: b.y - (radius + 3) * dy,
        stroke: lineColors[a.column], "stroke-width": 1.65,
        "marker-end": "url(#" + prefix + "-arrow-" + a.column + ")"
      });
      const edgeLabel = a.label + " → " + b.label;
      path.append(element("title", {}, Number.isFinite(weight)
        ? edgeLabel + ", weight " + Number(weight.toFixed(3)) : edgeLabel));
      lines.append(path);
    });

    const vertices = element("g");
    points.forEach(({ x, y, column, label, value }) => {
      const group = element("g", { transform: "translate(" + x + " " + y + ")" });
      group.append(
        element("title", {}, Number.isFinite(value) ? label + " = " + Number(value.toFixed(3)) : label),
        element("circle", { r: radius, fill: nodeColors[column] }),
        element("text", {
          x: 0, y: 0, dy: "0.32em", fill: "#162d2f", "text-anchor": "middle",
          "font-family": "Georgia, 'Times New Roman', serif", "font-size": 21, "font-style": "italic"
        }, label)
      );
      vertices.append(group);
    });
    svg.setAttribute("viewBox", "0 0 480 200");
    svg.setAttribute("role", "img");
    svg.setAttribute("aria-labelledby", title.id);
    svg.setAttribute("aria-describedby", description.id);
    svg.replaceChildren(title, description, defs, lines, vertices);
  };
})();
