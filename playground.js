(() => {
  'use strict';

  const byId = id => document.getElementById(id);
  const sizeButtons = document.querySelectorAll('[data-size]');
  const answerButtons = document.querySelectorAll('[data-answer]');
  const modeButtons = document.querySelectorAll('[data-mode]');
  const dimensions = { inputs: 4, depth: 2, outputs: 2 };
  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
  let frameDuration;
  let graph;
  let mode = 'forward';
  let timeline = [];
  let cursor = 0;
  let timer = null;

  function clearPlayback() {
    window.clearTimeout(timer);
    timer = null;
  }

  function showQuestion() {
    clearPlayback();
    timeline = [];
    byId('graph').dataset.playing = 'false';
    byId('announcement').textContent = '';
    byId('quiz').hidden = false;
    for (const id of ['proof', 'trace-summary', 'trace-player']) byId(id).hidden = true;
    for (const button of answerButtons) button.setAttribute('aria-pressed', 'false');
    window.highlightSweepDiagram(byId('graph'), null, mode);
  }

  function showGraph(announce = true) {
    graph = window.SweepMath.makeGraph(dimensions.inputs, dimensions.outputs, Math.random, dimensions.depth);
    // Use the same pace in both directions, with shorter steps for larger graphs.
    frameDuration = Math.max(340, Math.min(850, 5200 / graph.layers.flat().length));
    byId('graph').style.setProperty('--flow-duration', Math.min(650, frameDuration * .85) + 'ms');
    window.renderSweepDiagram(byId('graph'), graph);
    showQuestion();
    for (const [kind, count] of Object.entries(dimensions)) {
      byId(kind).value = count;
    }
    for (const button of sizeButtons) {
      const next = dimensions[button.dataset.size] + Number(button.dataset.delta);
      button.disabled = next < 1 || next > 4;
    }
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

  function buildTimeline() {
    const inputs = graph.layers[0];
    const outputs = graph.layers.at(-1);
    const forward = mode === 'forward';
    const seeds = forward ? inputs : outputs;
    const destinations = forward ? outputs : inputs;
    const nodes = new Map(graph.layers.flat().map(node => [node.id, node]));
    let multiplies = 0;
    let adds = 0;
    return seeds.flatMap((seedNode, seed) => {
      return window.SweepMath.traceSweep(graph, mode, seed).map(frame => {
        const endpoint = destinations.findIndex(node => node.id === frame.nodeId);
        const cell = endpoint < 0 ? null : {
          row: forward ? endpoint : seed,
          column: forward ? seed : endpoint,
        };
        const sourceLabels = frame.neighbors.map(id => nodes.get(id).label);
        // A seed has no terms. Joining k products takes k − 1 additions.
        const products = frame.factors.length;
        multiplies += products;
        adds += Math.max(0, products - 1);
        return {
          ...frame,
          label: nodes.get(frame.nodeId).label,
          sourceLabels,
          seedLabel: seedNode.label,
          seedIndex: seed,
          cell,
          multiplies,
          adds,
        };
      });
    });
  }

  function drawMatrix(frame) {
    const inputs = graph.layers[0];
    const outputs = graph.layers.at(-1);
    const forward = mode === 'forward';
    // Seeking to a seed must reconstruct exactly the cells reached by that point.
    const values = outputs.map(() => Array(inputs.length).fill(null));
    for (const step of timeline.slice(0, cursor + 1)) {
      if (step.cell) values[step.cell.row][step.cell.column] = step.value;
    }
    const table = byId('matrix');
    table.replaceChildren();
    const header = table.createTHead().insertRow();
    header.append(makeCell('th', '∂y/∂x', false, 'col'));
    inputs.forEach((node, j) => {
      header.append(makeCell('th', node.label, forward && frame.seedIndex === j, 'col'));
    });
    const body = table.createTBody();
    outputs.forEach((node, i) => {
      const row = body.insertRow();
      row.append(makeCell('th', node.label, !forward && frame.seedIndex === i, 'row'));
      values[i].forEach((value, j) => {
        let text = '·';
        if (value !== null) text = (value > 0 && value < 0.005) ? value.toExponential(1) : value.toFixed(2);
        const td = makeCell('td', text, forward ? frame.seedIndex === j : frame.seedIndex === i);
        if (value === null) td.setAttribute('aria-label', 'Pending');
        if (frame.cell?.row === i && frame.cell.column === j) td.classList.add('just-filled');
        row.append(td);
      });
    });
  }

  function formatFactor(value) {
    if (value > 0 && value < 0.01) return value.toExponential(1);
    return String(Number(value.toFixed(2)));
  }

  function drawEquation(readout, frame, count) {
    const derivative = mode === 'forward'
      ? `∂${frame.label}/∂${frame.seedLabel}`
      : `∂${frame.seedLabel}/∂${frame.label}`;
    if (frame.seed) {
      readout.textContent = derivative + ' = 1' + (count > 1 ? ' · other seeds = 0' : '');
      return;
    }
    readout.replaceChildren(derivative + ' ≈ ');
    frame.factors.forEach(({ local, carried }, i) => {
      const term = document.createElement('span');
      term.className = 'chain-term';
      const source = document.createElement('small');
      source.textContent = frame.sourceLabels[i];
      term.append(source, formatFactor(local) + '×' + formatFactor(carried));
      if (i) readout.append(' + ');
      readout.append(term);
    });
    readout.append(' ≈ ' + formatFactor(frame.value));
  }

  function advance(autoplay) {
    if (cursor + 1 < timeline.length) showFrame(cursor + 1, autoplay);
    else if (mode === 'forward') startMode('reverse', autoplay);
  }

  function showFrame(index, autoplay) {
    clearPlayback();
    cursor = index;
    const frame = timeline[cursor];
    const forward = mode === 'forward';
    const lastInMode = cursor === timeline.length - 1;
    const finished = lastInMode && !forward;
    const playing = autoplay && !finished;
    const count = forward ? dimensions.inputs : dimensions.outputs;
    byId('multiplication-count').textContent = frame.multiplies;
    byId('addition-count').textContent = frame.adds;
    byId('operation-count').textContent = frame.multiplies + frame.adds;
    const status = lastInMode ? (forward ? ' · Reverse next' : ' · Done') : '';
    byId('seed-caption').textContent = `${forward ? 'Forward' : 'Reverse'} · Sweep ${frame.seedIndex + 1}/${count} · Seed ${frame.seedLabel}${status}`;
    const readout = byId('calculation');
    readout.setAttribute('aria-live', playing ? 'off' : 'polite');
    drawEquation(readout, frame, count);
    byId('play').textContent = playing ? 'Pause' : 'Play';
    byId('play').disabled = finished;
    byId('step').disabled = finished;
    byId('next-seed').disabled = count === 1;
    const svg = byId('graph');
    svg.dataset.playing = String(playing);
    window.highlightSweepDiagram(svg, frame, mode);
    drawMatrix(frame);
    // Leave the completed forward matrix visible before starting the reverse trace.
    if (playing) timer = window.setTimeout(() => advance(true), lastInMode ? 1600 : frameDuration);
  }

  function startMode(direction, autoplay) {
    mode = direction;
    byId('announcement').textContent = mode === 'forward' ? 'Forward mode, followed by reverse mode.' : 'Reverse mode.';
    for (const button of modeButtons) button.setAttribute('aria-pressed', String(button.dataset.mode === mode));
    timeline = buildTimeline();
    showFrame(0, autoplay);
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
    byId('quiz').hidden = true;
    for (const id of ['proof', 'trace-summary', 'trace-player']) byId(id).hidden = false;
    startMode('forward', true);
    byId('verdict').focus({ preventScroll: true });
    if (byId('trace-summary').getBoundingClientRect().top < 0 ||
        byId('trace-player').getBoundingClientRect().bottom > window.innerHeight) {
      byId('trace-summary').scrollIntoView({ block: 'start', behavior: 'instant' });
    }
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
    button.addEventListener('click', () => startMode(button.dataset.mode, timer !== null || byId('play').disabled));
  }
  byId('play').addEventListener('click', () => showFrame(cursor, timer === null));
  byId('step').addEventListener('click', () => advance(false));
  byId('replay').addEventListener('click', () => startMode('forward', true));
  byId('predict-again').addEventListener('click', () => {
    showQuestion();
    answerButtons[0].focus();
  });
  byId('next-seed').addEventListener('click', () => {
    const count = mode === 'forward' ? dimensions.inputs : dimensions.outputs;
    const seed = (timeline[cursor].seedIndex + 1) % count;
    showFrame(timeline.findIndex(frame => frame.seedIndex === seed), timer !== null);
  });
  function pauseIfPlaying() {
    if (timer !== null) showFrame(cursor, false);
  }
  reducedMotion.addEventListener('change', () => { if (reducedMotion.matches) pauseIfPlaying(); });
  document.addEventListener('visibilitychange', () => { if (document.hidden) pauseIfPlaying(); });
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
