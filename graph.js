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

  function derivatives(graph) {
    const inputs = graph.layers[0];
    const outputs = graph.layers.at(-1);
    const hidden = graph.layers.slice(1, -1).flat();
    const forwardOrder = [...hidden, ...outputs];
    const reverseOrder = [...forwardOrder].reverse();
    const incoming = new Map(graph.layers.flat().map(node => [node.id, []]));
    for (const edge of graph.edges) incoming.get(edge.to).push(edge);

    // tanh'(z) = 1 - tanh(z)². The linear output activation has slope 1.
    const slope = new Map(hidden.map(node => [node.id, 1 - node.value ** 2]));
    for (const output of outputs) slope.set(output.id, 1);

    // A unit tangent on input j fills column j of the Jacobian.
    const forward = outputs.map(() => []);
    for (const seed of inputs) {
      const tangent = new Map(inputs.map(input => [input.id, Number(input === seed)]));
      for (const node of forwardOrder) {
        let sum = 0;
        for (const edge of incoming.get(node.id)) {
          sum += edge.weight * tangent.get(edge.from);
        }
        tangent.set(node.id, slope.get(node.id) * sum);
      }
      outputs.forEach((node, i) => forward[i].push(tangent.get(node.id)));
    }

    // A unit adjoint on output i fills row i. Contributions from all paths add.
    const reverse = outputs.map(seed => {
      const adjoint = new Map([[seed.id, 1]]);
      for (const node of reverseOrder) {
        const delta = (adjoint.get(node.id) ?? 0) * slope.get(node.id);
        for (const edge of incoming.get(node.id)) {
          const previous = adjoint.get(edge.from) ?? 0;
          adjoint.set(edge.from, previous + delta * edge.weight);
        }
      }
      return inputs.map(node => adjoint.get(node.id));
    });
    return { forward, reverse };
  }

  window.SweepMath = { makeGraph, derivatives };
})();
