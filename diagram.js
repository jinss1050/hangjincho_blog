(() => {
  const svgNS = "http://www.w3.org/2000/svg";
  const nodeColors = ["#a7dbba", "#fff2d8", "#f7b48d"];
  const lineColors = ["#a4cdb5", "#ded0ae"];
  const diagrams = new WeakMap();
  let diagramCount = 0;

  window.renderSweepDiagram = function renderSweepDiagram(svg, graph) {
    let state = diagrams.get(svg);
    if (!state) {
      state = { prefix: "sweep-diagram-" + ++diagramCount, width: 0, graph };
      diagrams.set(svg, state);
      // Width alone determines orientation. Ignore the height change after drawing.
      const observer = new ResizeObserver(([entry]) => {
        const width = Math.round(entry.contentRect.width);
        if (width > 0 && width !== state.width) drawDiagram(svg, state, width);
      });
      observer.observe(svg);
    }
    state.graph = graph;
    drawDiagram(svg, state, Math.round(svg.getBoundingClientRect().width) || 480);
  };

  function drawDiagram(svg, state, availableWidth) {
    state.width = availableWidth;
    const { graph, prefix } = state;
    const last = graph.layers.length - 1;
    const width = Math.min(560, availableWidth);
    const vertical = availableWidth < 74 * last + 64;
    const height = vertical ? 54 + 59 * last : 220;
    const radius = width < 360 ? 16 : 18;
    function element(name, attributes = {}, text = "") {
      const result = svg.ownerDocument.createElementNS(svgNS, name);
      for (const [key, value] of Object.entries(attributes)) {
        result.setAttribute(key, value);
      }
      if (text) result.textContent = text;
      return result;
    }

    const points = new Map();
    const headings = element("g", { class: "graph-headings" });
    const layerDescriptions = [];
    graph.layers.forEach((layer, column) => {
      const kind = column === 0 ? 0 : column === last ? 2 : 1;
      const label = ["Inputs", "H" + column, "Outputs"][kind];
      const fullLabel = kind === 1 ? "Hidden layer " + column : label;
      const axis = vertical ? 27 + 59 * column : 34 + (width - 68) * column / last;
      headings.append(element("text", {
        x: vertical ? 5 : axis, y: vertical ? axis + 3 : 15,
        "text-anchor": vertical ? "start" : "middle",
        fill: nodeColors[kind], "aria-label": fullLabel
      }, label));
      layerDescriptions.push(fullLabel + " (" + layer.length + " nodes)");
      layer.forEach((node, row) => {
        const offset = row - (layer.length - 1) / 2;
        points.set(node.id, {
          ...node,
          kind,
          x: vertical ? (width + 50) / 2 + offset * Math.min(55, (width - 108) / 3) : axis,
          y: vertical ? axis : 124 + offset * 48
        });
      });
    });

    const title = element("title", { id: prefix + "-title" }, "Computation graph");
    const connections = graph.edges.map(({ from, to }) =>
      points.get(from).label + " to " + points.get(to).label
    );
    const description = element("desc", { id: prefix + "-desc" },
      "Layers run " + (vertical ? "from top to bottom" : "from left to right") + ". " +
      layerDescriptions.join(", ") + ". Connections: " + connections.join(", ") + ".");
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
        stroke: lineColors[a.kind], "stroke-width": 1.65,
        "marker-end": "url(#" + prefix + "-arrow-" + a.kind + ")"
      });
      const edgeLabel = a.label + " → " + b.label;
      path.append(element("title", {}, Number.isFinite(weight)
        ? edgeLabel + ", weight " + Number(weight.toFixed(3)) : edgeLabel));
      lines.append(path);
    });

    const vertices = element("g");
    points.forEach(({ x, y, kind, label, value }) => {
      const group = element("g", { transform: "translate(" + x + " " + y + ")" });
      group.append(
        element("title", {}, Number.isFinite(value) ? label + " = " + Number(value.toFixed(3)) : label),
        element("circle", { r: radius, fill: nodeColors[kind] }),
        element("text", {
          x: 0, y: 0, dy: "0.32em", fill: "#162d2f", "text-anchor": "middle",
          "font-family": "Georgia, 'Times New Roman', serif", "font-size": radius + 3, "font-style": "italic"
        }, label)
      );
      vertices.append(group);
    });
    svg.setAttribute("viewBox", "0 0 " + width + " " + height);
    svg.setAttribute("role", "img");
    svg.setAttribute("aria-labelledby", title.id);
    svg.setAttribute("aria-describedby", description.id);
    svg.replaceChildren(title, description, defs, headings, lines, vertices);
  }
})();
