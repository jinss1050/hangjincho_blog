(() => {
  'use strict';

  const byId = id => document.getElementById(id);
  const sizeButtons = document.querySelectorAll('[data-size]');
  const answerButtons = document.querySelectorAll('[data-answer]');
  const modeButtons = document.querySelectorAll('[data-mode]');
  const dimensions = { inputs: 4, depth: 2, outputs: 2 };
  let graph;
  let jacobians;
  let mode = 'forward';
  let seed = 0;

  function showGraph(announce = true) {
    graph = window.SweepMath.makeGraph(dimensions.inputs, dimensions.outputs, Math.random, dimensions.depth);
    jacobians = window.SweepMath.derivatives(graph);
    window.renderSweepDiagram(byId('graph'), graph);
    for (const [kind, count] of Object.entries(dimensions)) {
      byId(kind).value = count;
    }
    for (const button of sizeButtons) {
      const next = dimensions[button.dataset.size] + Number(button.dataset.delta);
      button.disabled = next < 1 || next > 4;
    }
    for (const button of answerButtons) button.setAttribute('aria-pressed', 'false');
    byId('proof').hidden = true;
    if (announce) {
      const describe = (n, unit) => `${n} ${unit}${n === 1 ? '' : 's'}`;
      const { inputs, depth, outputs } = dimensions;
      byId('announcement').textContent = `New graph with ${describe(inputs, 'input')}, ${describe(depth, 'hidden layer')} and ${describe(outputs, 'output')}.`;
    }
  }

  function makeCell(tag, content, active, scope) {
    const cell = document.createElement(tag);
    cell.textContent = content;
    if (active) cell.classList.add('is-seed');
    if (scope) cell.scope = scope;
    return cell;
  }

  function drawMatrix() {
    const inputs = graph.layers[0];
    const outputs = graph.layers.at(-1);
    const forward = mode === 'forward';
    const table = byId('matrix');
    table.replaceChildren();
    const header = table.createTHead().insertRow();
    header.append(makeCell('th', '∂y/∂x', false, 'col'));
    inputs.forEach((node, j) => {
      header.append(makeCell('th', node.label, forward && seed === j, 'col'));
    });
    const body = table.createTBody();
    outputs.forEach((node, i) => {
      const row = body.insertRow();
      row.append(makeCell('th', node.label, !forward && seed === i, 'row'));
      jacobians[mode][i].forEach((value, j) => {
        row.append(makeCell('td', value.toFixed(2), forward ? seed === j : seed === i));
      });
    });
    for (const button of modeButtons) {
      button.setAttribute('aria-pressed', String(button.dataset.mode === mode));
    }
    const seeds = forward ? inputs : outputs;
    byId('seed-caption').textContent = `Seed ${seeds[seed].label} = 1 · ${forward ? 'Column' : 'Row'} ${seed + 1} of ${seeds.length}`;
    byId('next-seed').disabled = seeds.length === 1;
  }

  function answer(choice) {
    const { inputs, outputs } = dimensions;
    let winner = 'tie';
    if (inputs < outputs) winner = 'forward';
    if (inputs > outputs) winner = 'reverse';
    const result = { forward: 'Forward wins.', reverse: 'Reverse wins.', tie: 'It’s a tie.' }[winner];
    const verdict = (choice === winner ? 'Correct. ' : 'Not quite. ') + result;
    const sweeps = n => n + (n === 1 ? ' sweep' : ' sweeps');
    const counts = `Forward takes ${sweeps(inputs)}. Reverse takes ${sweeps(outputs)}.`;
    byId('verdict').textContent = verdict;
    byId('counts').textContent = counts;
    for (const button of answerButtons) {
      button.setAttribute('aria-pressed', String(button.dataset.answer === choice));
    }
    mode = winner === 'tie' ? 'forward' : winner;
    seed = 0;
    drawMatrix();
    byId('proof').hidden = false;
    byId('verdict').focus({ preventScroll: true });
    byId('proof').scrollIntoView({ block: 'nearest' });
  }

  for (const button of sizeButtons) {
    button.addEventListener('click', () => {
      dimensions[button.dataset.size] += Number(button.dataset.delta);
      showGraph();
    });
  }
  for (const button of answerButtons) {
    button.addEventListener('click', () => answer(button.dataset.answer));
  }
  for (const button of modeButtons) {
    button.addEventListener('click', () => {
      mode = button.dataset.mode;
      seed = 0;
      drawMatrix();
    });
  }
  byId('next-seed').addEventListener('click', () => {
    const count = mode === 'forward' ? dimensions.inputs : dimensions.outputs;
    seed = (seed + 1) % count;
    drawMatrix();
  });
  byId('shuffle').addEventListener('click', () => {
    // Choose a different shape uniformly among the other fifteen.
    const current = (dimensions.inputs - 1) * 4 + dimensions.outputs - 1;
    const next = (current + 1 + Math.floor(Math.random() * 15)) % 16;
    dimensions.inputs = Math.floor(next / 4) + 1;
    dimensions.outputs = next % 4 + 1;
    showGraph();
  });
  showGraph(false);
})();
