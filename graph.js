(() => {
  'use strict';

  const subscripts = '₀₁₂₃₄₅₆₇₈₉';

  function makeNodes(prefix, count, offset = 0) {
    return Array.from({ length: count }, (_, i) => {
      const index = String(offset + i + 1);
      return {
        id: prefix + index,
        label: prefix + index.replace(/\d/g, digit => subscripts[digit]),
        value: 0,
      };
    });
  }

  function makeGraph(n, m, random = Math.random, depth = 2) {
    if (![n, m].every(size => Number.isInteger(size) && size >= 1 && size <= 4)) {
      throw new RangeError('Each input and output layer must have 1 to 4 nodes.');
    }
    if (!Number.isInteger(depth) || depth < 1 || depth > 4) {
      throw new RangeError('Choose 1 to 4 hidden layers.');
    }

    const inputs = makeNodes('x', n);
    const hiddenLayers = [];
    let hiddenCount = 0;
    for (let i = 0; i < depth; i++) {
      const layer = makeNodes('h', 2 + Math.floor(random() * 2), hiddenCount);
      hiddenLayers.push(layer);
      hiddenCount += layer.length;
    }
    const outputs = makeNodes('y', m);
    const edges = [];
    for (const input of inputs) {
      input.value = (Math.floor(random() * 9) - 4) / 10;
    }

    function connect(from, to) {
      const weight = (2 + Math.floor(random() * 7)) / 10;
      edges.push({ from: from.id, to: to.id, weight });
      to.value += weight * from.value;
    }

    // The first node of each hidden layer receives every predecessor. Connecting
    // the last layer's first node to every output preserves all input-output paths.
    let previousLayer = inputs;
    for (const layer of hiddenLayers) {
      for (const [i, node] of layer.entries()) {
        const requiredInput = Math.floor(random() * previousLayer.length);
        for (const [j, previous] of previousLayer.entries()) {
          if (i === 0 || j === requiredInput || random() < 0.4) connect(previous, node);
        }
        node.value = Math.tanh(node.value);
      }
      previousLayer = layer;
    }
    for (const [i, node] of previousLayer.entries()) {
      const requiredOutput = Math.floor(random() * m);
      for (const [j, output] of outputs.entries()) {
        if (i === 0 || j === requiredOutput || random() < 0.4) connect(node, output);
      }
    }
    return { layers: [inputs, ...hiddenLayers, outputs], edges };
  }

  function traceSweep(graph, mode, seedIndex) {
    if (mode !== 'forward' && mode !== 'reverse') {
      throw new RangeError('Choose forward or reverse mode.');
    }
    const forward = mode === 'forward';
    const [seeds, ...layers] = forward ? graph.layers : [...graph.layers].reverse();
    if (!Number.isInteger(seedIndex) || seedIndex < 0 || seedIndex >= seeds.length) {
      throw new RangeError('Choose a seed in the starting layer.');
    }

    // Both sweep directions use the same local partial d(to)/d(from) on each
    // edge. The activation slope belongs to its destination, even in reverse.
    const hidden = graph.layers.slice(1, -1).flat();
    const slopes = new Map(hidden.map(node => [node.id, 1 - node.value ** 2]));
    const links = new Map(graph.layers.flat().map(node => [node.id, []]));
    for (const { from, to, weight } of graph.edges) {
      const partial = weight * (slopes.get(to) ?? 1);
      const [node, neighbor] = forward ? [to, from] : [from, to];
      links.get(node).push({ neighbor, partial });
    }

    const seed = seeds[seedIndex];
    const values = new Map(seeds.map(node => [node.id, Number(node === seed)]));
    const frames = [{ nodeId: seed.id, neighbors: [], value: 1, factors: [], terms: [], seed: true }];
    for (const layer of layers) {
      for (const node of layer) {
        const contributions = links.get(node.id);
        const neighbors = contributions.map(link => link.neighbor);
        const factors = contributions.map(link => ({
          local: link.partial,
          carried: values.get(link.neighbor),
        }));
        const terms = factors.map(({ local, carried }) => local * carried);
        const value = terms.length ? terms.reduce((sum, term) => sum + term) : 0;
        values.set(node.id, value);
        frames.push({ nodeId: node.id, neighbors, value, factors, terms, seed: false });
      }
    }
    return frames;
  }

  function derivatives(graph) {
    const inputs = graph.layers[0];
    const outputs = graph.layers.at(-1);
    // The last layer of each forward trace fills a column; a reverse trace fills a row.
    const columns = inputs.map((_, j) =>
      traceSweep(graph, 'forward', j).slice(-outputs.length).map(frame => frame.value));
    const forward = outputs.map((_, i) => columns.map(column => column[i]));
    const reverse = outputs.map((_, i) =>
      traceSweep(graph, 'reverse', i).slice(-inputs.length).map(frame => frame.value));
    return { forward, reverse };
  }

  window.SweepMath = { makeGraph, derivatives, traceSweep };
})();
