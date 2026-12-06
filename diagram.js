(() => {
  const svgNS = "http://www.w3.org/2000/svg";
  const nodeColors = ["#a7dbba", "#fff2d8", "#f7b48d"];
  const lineColors = ["#a4cdb5", "#ded0ae"];
  const traceColor = "#ffe39f";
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
    if (state.graph !== graph) state.frame = null;
    state.graph = graph;
    drawDiagram(svg, state, Math.round(svg.getBoundingClientRect().width) || 480);
  };

  window.highlightSweepDiagram = function highlightSweepDiagram(svg, frame, mode) {
    const state = diagrams.get(svg);
    if (!state) return;
    state.frame = frame;
    state.reverse = mode === "reverse";
    paintFrame(svg, state);
  };

  function edgeCoordinates(a, b, startGap, endGap) {
    const distance = Math.hypot(b.x - a.x, b.y - a.y);
    const dx = (b.x - a.x) / distance;
    const dy = (b.y - a.y) / distance;
    return {
      x1: a.x + startGap * dx, y1: a.y + startGap * dy,
      x2: b.x - endGap * dx, y2: b.y - endGap * dy
    };
  }

  function paintFrame(svg, state) {
    const { frame, points, vertices, edges, flow, description, originalDescription } = state;
    const current = frame && points.get(frame.nodeId);
    const operands = new Set(current ? frame.neighbors : []);
    flow.replaceChildren();
    svg.classList.toggle("sweep-tracing", Boolean(current));
    for (const [id, group] of vertices) {
      group.classList.toggle("sweep-current", Boolean(current && id === frame.nodeId));
      group.classList.toggle("sweep-operand", operands.has(id));
    }
    for (const { from, to, line } of edges) {
      const source = state.reverse ? to : from;
      const destination = state.reverse ? from : to;
      const active = Boolean(current && destination === frame.nodeId && operands.has(source));
      line.classList.toggle("sweep-replaced", active);
      if (!active) continue;
      const highlight = line.cloneNode(false);
      const gap = state.radius + 6;
      const ends = edgeCoordinates(points.get(source), current, gap, gap);
      for (const [key, value] of Object.entries(ends)) highlight.setAttribute(key, value);
      highlight.setAttribute("class", "sweep-flow-edge");
      highlight.setAttribute("stroke", traceColor);
      highlight.setAttribute("stroke-width", 2.65);
      highlight.setAttribute("marker-end", "url(#" + state.prefix + "-arrow-2)");
      flow.append(highlight);
    }
    let summary = originalDescription;
    if (current) {
      summary += " Current derivative at " + current.label + ".";
      if (operands.size) {
        const sources = [...operands].map(id => points.get(id).label);
        summary += " Arrows lead from " + sources.join(", ") + " to " + current.label + ".";
      }
      if (Number.isFinite(frame.value)) summary += " Value " + Number(frame.value.toPrecision(5)) + ".";
    }
    description.textContent = summary;
  }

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
    [...lineColors, traceColor].forEach((color, column) => {
      const arrow = element("marker", {
        id: prefix + "-arrow-" + column, viewBox: "0 0 8 8",
        refX: 7, refY: 4, markerWidth: column === 2 ? 9 : 7, markerHeight: column === 2 ? 9 : 7,
        markerUnits: "userSpaceOnUse", orient: "auto"
      });
      arrow.append(element("path", { d: "M0 0.5 L7 4 L0 7.5 L1.5 4 Z", fill: color }));
      defs.append(arrow);
    });

    const lines = element("g", { class: "sweep-edges", fill: "none" });
    const flow = element("g", { fill: "none", "aria-hidden": "true", "pointer-events": "none" });
    const edgeElements = [];
    graph.edges.forEach(({ from, to, weight }) => {
      const a = points.get(from);
      const b = points.get(to);
      // Approach the circumference along each edge's own angle so arrows fan out.
      const path = element("line", {
        ...edgeCoordinates(a, b, radius + 1, radius + 3),
        stroke: lineColors[a.kind], "stroke-width": 1.65,
        "marker-end": "url(#" + prefix + "-arrow-" + a.kind + ")"
      });
      const edgeLabel = a.label + " → " + b.label;
      path.append(element("title", {}, Number.isFinite(weight)
        ? edgeLabel + ", weight " + Number(weight.toFixed(3)) : edgeLabel));
      lines.append(path);
      edgeElements.push({ from, to, line: path });
    });

    const vertices = element("g");
    const vertexElements = new Map();
    points.forEach(({ id, x, y, kind, label, value }) => {
      const group = element("g", { class: "sweep-vertex", transform: "translate(" + x + " " + y + ")" });
      group.append(
        element("title", {}, Number.isFinite(value) ? label + " = " + Number(value.toFixed(3)) : label),
        element("ellipse", { class: "sweep-ring", rx: radius + 3.5, ry: radius + 3.5, fill: "none" }),
        element("circle", { r: radius, fill: nodeColors[kind] }),
        element("text", {
          x: 0, y: 0, dy: "0.32em", fill: "#162d2f", "text-anchor": "middle",
          "font-family": "Georgia, 'Times New Roman', serif", "font-size": radius + 3, "font-style": "italic"
        }, label)
      );
      vertices.append(group);
      vertexElements.set(id, group);
    });
    svg.setAttribute("viewBox", "0 0 " + width + " " + height);
    svg.setAttribute("role", "img");
    svg.setAttribute("aria-labelledby", title.id);
    svg.setAttribute("aria-describedby", description.id);
    svg.replaceChildren(title, description, defs, headings, lines, flow, vertices);
    Object.assign(state, {
      points, radius, flow, description, originalDescription: description.textContent,
      edges: edgeElements, vertices: vertexElements
    });
    if (state.frame || svg.classList.contains("sweep-tracing")) paintFrame(svg, state);
  }
})();
