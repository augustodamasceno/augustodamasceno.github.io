/*
  Alisti Command Line

  Copyright (c) 2026, Augusto Damasceno.
  All rights reserved.

  SPDX-License-Identifier: BSD-2-Clause
*/
/* Alisti command line, workspace memory, plots and script editor. Each line goes to alisti/src/engine.js. Memory,
   the editor and each plot are tabs on the side panel. The side panel can move to the other side and the split between them can move. */
(() => {
  const { $, s, fill } = App;
  const { engine, literal, workspace, figure, syntax, matrix, AlistiError } = Alisti;
  const root = $('alisti');
  const consoleBox = document.querySelector('.alisti__console');
  const log = $('alisti-log');
  const form = $('alisti-form');
  const input = $('alisti-input');
  const tablist = $('alisti-tabs');
  const panels = $('alisti-panels');
  const ws = workspace.create();
  const history = [];
  let back = 0;

  const el = (tag, className, text) => {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text !== undefined) node.textContent = text;
    return node;
  };
  const say = (text, className) => log.append(el('p', className, text));
  const help = () => {
    const dl = el('dl');
    for (const item of s.help) {
      const row = el('div');
      row.append(el('dt', '', item.name), el('dd', '', item.text));
      dl.append(row);
    }
    log.append(dl);
    say(s.help_note, 'alisti__note');
  };

  // A value as one line of text, or null for a matrix that needs a grid. A number as literal.format writes it. A
  // row: up to 10 values in full, or the first 4, then … and the last 2, with the count. In the Memory tab, which
  // shows the size on its own line: up to 4 values, or the first 2 and the last one. There a matrix with up to 4
  // values is [a b; c d], and a larger one is its size.
  const show = (x, small = false) => {
    if (typeof x === 'number') return literal.format(x);
    if (!x.data.length) return x.rows || x.cols ? `[] (${x.rows}×${x.cols})` : '[]';
    if (x.rows > 1) {
      if (!small) return null;
      if (x.data.length > 4) return fill(s.dims, { rows: x.rows, cols: x.cols });
      const rows = Array.from({ length: x.rows }, (_, i) => Array.from(x.data.subarray(i * x.cols, (i + 1) * x.cols), literal.format).join(' '));
      return `[${rows.join('; ')}]`;
    }
    const all = Array.from(x.data, literal.format);
    if (all.length <= (small ? 4 : 10)) return `[${all.join(' ')}]`;
    if (small) return `[${all.slice(0, 2).join(' ')} … ${all[all.length - 1]}]`;
    return `[${all.slice(0, 4).join(' ')} … ${all.slice(-2).join(' ')}] (${fill(s.values, { n: all.length })})`;
  };
  // A matrix as a grid, up to 12 rows and 8 columns. A larger one shows its first rows and columns, then ⋮ and …,
  // then the last row and column.
  const GRID_ROWS = 12;
  const GRID_COLS = 8;
  const picks = (n, most) => (n <= most ? [...Array(n).keys()] : [...Array(most - 2).keys(), -1, n - 1]);
  const grid = (label, x) => {
    const box = el('div', 'alisti__result alisti__matrix');
    const table = el('table', 'alisti__grid');
    table.setAttribute('aria-label', fill(s.dims, { rows: x.rows, cols: x.cols }));
    for (const i of picks(x.rows, GRID_ROWS)) {
      const tr = el('tr');
      for (const j of picks(x.cols, GRID_COLS)) {
        const text = i < 0 ? (j < 0 ? '⋱' : '⋮') : j < 0 ? '…' : literal.format(matrix.get(x, i, j));
        tr.append(el('td', '', text));
      }
      table.append(tr);
    }
    box.append(el('p', '', label), table);
    log.append(box);
    if (x.rows > GRID_ROWS || x.cols > GRID_COLS) say(fill(s.values_dims, { rows: x.rows, cols: x.cols, n: x.data.length }), 'alisti__note');
  };

  // ----- tabs: Memory, then Plot 1, Plot 2... -----
  const tabs = () => [...tablist.querySelectorAll('[role="tab"]')];
  const select = (tab, focus = false) => {
    for (const t of tabs()) {
      const on = t === tab;
      t.setAttribute('aria-selected', String(on));
      t.tabIndex = on ? 0 : -1;
      $(t.getAttribute('aria-controls')).hidden = !on;
    }
    if (focus) tab.focus();
  };
  tablist.addEventListener('click', (e) => {
    const close = e.target.closest('.alisti__close');
    if (close) { closePlot(close.dataset.plot); return; }
    const tab = e.target.closest('[role="tab"]');
    if (tab) select(tab);
  });
  // Arrow keys move between tabs, Home and End go to the ends, Delete closes a plot.
  tablist.addEventListener('keydown', (e) => {
    const list = tabs();
    const i = list.indexOf(document.activeElement);
    if (i < 0) return;
    const to = { ArrowLeft: i - 1, ArrowRight: i + 1, Home: 0, End: list.length - 1 }[e.key];
    if (to !== undefined) {
      e.preventDefault();
      select(list[(to + list.length) % list.length], true);
    } else if (e.key === 'Delete' && list[i].dataset.plot) {
      e.preventDefault();
      closePlot(list[i].dataset.plot, true);
    }
  });

  // ----- memory tab -----
  const hex = (n, width) => n.toString(16).padStart(width, '0');
  // changed: the name, or the names, that the last line set.
  const showMemory = (changed) => {
    const vars = ws.list();
    const isNew = (name) => (Array.isArray(changed) ? changed.includes(name) : name === changed);
    $('alisti-vars').replaceChildren(...vars.map((v) => {
      const li = el('li', 'alisti__var' + (isNew(v.name) ? ' alisti__var--new' : ''));
      li.append(
        el('span', 'alisti__name', v.name),
        el('span', 'alisti__value', show(v.value, true)),
        el('span', 'alisti__addr', v.address === null ? s.empty
          : v.matrix ? `0x${hex(v.address, 4)} · ${v.rows}×${v.cols}` : `0x${hex(v.address, 4)}`),
        el('span', 'alisti__bytes', v.bytes.map((b) => hex(b, 2)).join(' ')),
      );
      return li;
    }));
    $('alisti-empty').hidden = vars.length > 0;
    const size = $('alisti-size');
    size.hidden = !vars.length;
    size.textContent = fill(vars.length === 1 ? s.count_one : s.count_other, { n: vars.length, used: ws.used(), size: ws.size() });
  };

  // ----- plot tabs -----
  // Line colors were checked for color vision deficiency on the dark surface, in this order.
  const COLORS = ['var(--chart-1)', 'var(--chart-2)', 'var(--chart-3)'];
  const SVG = 'http://www.w3.org/2000/svg';
  const svg = (tag, attrs = {}) => {
    const node = document.createElementNS(SVG, tag);
    for (const [k, v] of Object.entries(attrs)) node.setAttribute(k, v);
    return node;
  };
  // The chart is drawn at the width of its panel, 1 SVG unit per pixel, so the text keeps its size. It is drawn
  // again when the panel changes width.
  const PAD = { left: 64, right: 16, top: 12, bottom: 32 };
  const TABLE_MAX = 200;

  // One path per line. NaN and inf leave a gap, as in MATLAB.
  const path = (x, y, px, py) => {
    let d = '';
    let pen = false;
    for (let i = 0; i < x.length; i++) {
      if (!Number.isFinite(x[i]) || !Number.isFinite(y[i])) { pen = false; continue; }
      d += `${pen ? 'L' : 'M'}${px(x[i]).toFixed(1)} ${py(y[i]).toFixed(1)}`;
      pen = true;
    }
    return d;
  };
  const ok = (line, i) => Number.isFinite(line.x[i]) && Number.isFinite(line.y[i]);
  // The point of a line nearest to x = v, or -1.
  const nearest = (line, v) => {
    let best = -1;
    let gap = Infinity;
    for (let i = 0; i < line.x.length; i++) {
      const d = Math.abs(line.x[i] - v);
      if (ok(line, i) && d < gap) { gap = d; best = i; }
    }
    return best;
  };
  const short = (v, digits) => literal.format(Number(v.toPrecision(digits)));

  const chart = (lines, name) => {
    const box = el('div', 'alisti__chart');
    const b = figure.bounds(lines);
    if (!b) { box.append(el('p', 'alisti__note', s.no_points)); return box; }
    const plotSvg = svg('svg', { role: 'img', class: 'alisti__svg', tabindex: '0' });
    plotSvg.setAttribute('aria-label', fill(s.chart, {
      name, x0: short(b.x[0], 4), x1: short(b.x[1], 4), y0: short(b.y[0], 4), y1: short(b.y[1], 4),
    }));
    const tip = el('div', 'alisti__tip');
    tip.hidden = true;
    const stage = el('div', 'alisti__stage');
    stage.append(plotSvg, tip);
    box.append(stage);
    const first = lines[0];
    // Set by draw(): the size, the axes, and value to pixel in x and y. Spans are taken in halves so that -MAX to
    // MAX does not overflow.
    let W = 0;
    let H = 0;
    let ax;
    let ay;
    let xlo;
    let xhi;
    let cross;
    let dots = [];
    const px = (v) => PAD.left + ((v / 2 - xlo / 2) / (xhi / 2 - xlo / 2)) * (W - PAD.left - PAD.right);
    const py = (v) => H - PAD.bottom - ((v / 2 - ay.lo / 2) / (ay.hi / 2 - ay.lo / 2)) * (H - PAD.top - PAD.bottom);
    // The chart takes the width of the panel and the height left in it below the legend and the data, from 200 px
    // up to 0.8 of the width.
    const draw = (width, height) => {
      W = Math.round(width);
      H = Math.round(Math.max(200, Math.min(W * 0.8, height)));
      ax = figure.axis(b.x[0], b.x[1], Math.max(3, Math.round((W - PAD.left) / 90)));
      ay = figure.axis(b.y[0], b.y[1], Math.max(3, Math.round(H / 60)));
      // x fits the data, y ends on ticks. One x value gets the room axis() gives it.
      [xlo, xhi] = b.x[0] < b.x[1] ? b.x : [ax.lo, ax.hi];
      plotSvg.setAttribute('viewBox', `0 0 ${W} ${H}`);
      plotSvg.setAttribute('width', W);
      plotSvg.setAttribute('height', H);
      const grid = svg('g', { class: 'alisti__grid', 'aria-hidden': 'true' });
      for (const t of ax.ticks.filter((v) => v >= xlo && v <= xhi)) {
        const x = px(t).toFixed(1);
        grid.append(svg('line', { x1: x, x2: x, y1: PAD.top, y2: H - PAD.bottom }));
        const text = svg('text', { x, y: H - PAD.bottom + 20, 'text-anchor': 'middle' });
        text.textContent = figure.label(t, ax.step);
        grid.append(text);
      }
      for (const t of ay.ticks) {
        const y = py(t).toFixed(1);
        grid.append(svg('line', { x1: PAD.left, x2: W - PAD.right, y1: y, y2: y }));
        const text = svg('text', { x: PAD.left - 8, y, 'text-anchor': 'end', 'dominant-baseline': 'middle' });
        text.textContent = figure.label(t, ay.step);
        grid.append(text);
      }
      const paths = lines.map(({ x, y }, k) => svg('path', { d: path(x, y, px, py), class: 'alisti__line', stroke: COLORS[k], 'aria-hidden': 'true' }));
      // Crosshair: the nearest point of the first line, with the value of every line at that place.
      cross = svg('line', { class: 'alisti__cross', y1: PAD.top, y2: H - PAD.bottom, visibility: 'hidden' });
      dots = lines.map((_, k) => svg('circle', { r: 4, class: 'alisti__dot', fill: COLORS[k], visibility: 'hidden' }));
      plotSvg.replaceChildren(grid, ...paths, cross, ...dots);
      tip.hidden = true;
    };
    let at = -1;
    const hide = () => {
      if (cross) cross.setAttribute('visibility', 'hidden');
      for (const d of dots) d.setAttribute('visibility', 'hidden');
      tip.hidden = true;
    };
    const point = (i) => {
      at = i;
      if (i < 0) { hide(); return; }
      const xv = first.x[i];
      const x = px(xv);
      cross.setAttribute('x1', x.toFixed(1));
      cross.setAttribute('x2', x.toFixed(1));
      cross.setAttribute('visibility', 'visible');
      tip.replaceChildren(el('div', 'alisti__tip-x', `x = ${short(xv, 6)}`));
      lines.forEach((line, k) => {
        // Other lines show their own point nearest in x.
        const j = k ? nearest(line, xv) : i;
        const has = j >= 0;
        dots[k].setAttribute('visibility', has ? 'visible' : 'hidden');
        if (has) { dots[k].setAttribute('cx', px(line.x[j]).toFixed(1)); dots[k].setAttribute('cy', py(line.y[j]).toFixed(1)); }
        const row = el('div', 'alisti__tip-row');
        const key = el('span', 'alisti__key');
        key.style.background = COLORS[k];
        row.append(key, el('span', '', `${lines.length > 1 ? `${fill(s.line, { n: k + 1 })}: ` : ''}y = ${has ? short(line.y[j], 6) : '-'}`));
        tip.append(row);
      });
      tip.hidden = false;
      // Right of the crosshair, or left of it when there is no room.
      const room = W - x - 12 >= tip.offsetWidth;
      tip.style.left = `${Math.max(0, room ? x + 12 : x - 12 - tip.offsetWidth)}px`;
    };
    plotSvg.addEventListener('pointermove', (e) => {
      const r = plotSvg.getBoundingClientRect();
      const f = (e.clientX - r.left - PAD.left) / (W - PAD.left - PAD.right);
      point(nearest(first, xlo + f * (xhi / 2 - xlo / 2) * 2));
    });
    plotSvg.addEventListener('pointerleave', hide);
    plotSvg.addEventListener('blur', hide);
    // Keyboard: arrows walk the points of the first line, Home and End go to the ends, Escape hides the values.
    plotSvg.addEventListener('keydown', (e) => {
      const n = first.x.length;
      const step = { ArrowRight: 1, ArrowLeft: -1, ArrowUp: 1, ArrowDown: -1 }[e.key];
      let i;
      if (step) i = at < 0 ? 0 : at + step;
      else if (e.key === 'Home') i = 0;
      else if (e.key === 'End') i = n - 1;
      else if (e.key === 'Escape') { hide(); return; }
      else return;
      e.preventDefault();
      i = Math.max(0, Math.min(n - 1, i));
      // Skip gaps in the walking direction.
      const dir = step || (e.key === 'End' ? -1 : 1);
      while (i >= 0 && i < n && !ok(first, i)) i += dir;
      if (i >= 0 && i < n) point(i);
    });
    // Draw when the panel is shown and each time its size changes.
    let room = 0;
    const fit = () => {
      const panel = box.parentElement;
      const width = stage.clientWidth;
      if (!panel || !width) return;
      const style = getComputedStyle(panel);
      const height = panel.clientHeight - parseFloat(style.paddingTop) - parseFloat(style.paddingBottom)
        - (box.offsetHeight - stage.offsetHeight) + (details.open ? details.offsetHeight - details.firstChild.offsetHeight : 0) - 8;
      if (Math.round(width) !== W || Math.round(height) !== room) { room = Math.round(height); draw(width, height); at = -1; }
    };
    const watch = new ResizeObserver(fit);
    watch.observe(stage);
    requestAnimationFrame(() => box.parentElement && watch.observe(box.parentElement));

    // A legend only when there is more than one line. Text stays in the text color, the swatch carries the color.
    if (lines.length > 1) {
      const legend = el('ul', 'alisti__legend');
      lines.forEach((_, k) => {
        const li = el('li');
        const key = el('span', 'alisti__key');
        key.style.background = COLORS[k];
        li.append(key, el('span', '', fill(s.line, { n: k + 1 })));
        legend.append(li);
      });
      box.append(legend);
    }

    // The data as a table, for screen readers and for reading exact values.
    const details = el('details', 'alisti__data');
    details.append(el('summary', '', s.data));
    const table = el('table');
    const head = el('tr');
    lines.forEach((_, k) => {
      const tag = lines.length > 1 ? ` (${fill(s.line, { n: k + 1 })})` : '';
      head.append(el('th', '', `x${tag}`), el('th', '', `y${tag}`));
    });
    table.append(el('thead'));
    table.tHead.append(head);
    const body = el('tbody');
    const most = Math.max(...lines.map((l) => l.x.length));
    for (let i = 0; i < Math.min(most, TABLE_MAX); i++) {
      const row = el('tr');
      for (const l of lines) row.append(el('td', '', i < l.x.length ? literal.format(l.x[i]) : ''), el('td', '', i < l.y.length ? literal.format(l.y[i]) : ''));
      body.append(row);
    }
    table.append(body);
    const wrap = el('div', 'alisti__table');
    wrap.append(table);
    details.append(wrap);
    if (most > TABLE_MAX) details.append(el('p', 'alisti__note', fill(s.table_more, { shown: TABLE_MAX, n: most })));
    box.append(details);
    return box;
  };

  // Each plot goes in a new tab, and that tab is selected. As in MATLAB, it takes the lowest number not in use.
  const addPlot = (lines) => {
    const used = new Set(tabs().map((t) => Number(t.dataset.plot)));
    let n = 1;
    while (used.has(n)) n += 1;
    const name = fill(s.plot, { n });
    const id = `alisti-plot-${n}`;
    const tab = el('button', 'alisti__tab alisti__tab--plot');
    tab.type = 'button';
    tab.setAttribute('role', 'tab');
    tab.id = `${id}-tab`;
    tab.dataset.plot = String(n);
    tab.setAttribute('aria-controls', id);
    tab.append(el('span', '', name));
    const close = el('span', 'alisti__close', '×');
    close.dataset.plot = String(n);
    close.setAttribute('aria-hidden', 'true');
    close.title = fill(s.close, { name });
    tab.append(close);
    // Tabs stay in number order.
    const after = tabs().find((t) => Number(t.dataset.plot) > n);
    tablist.insertBefore(tab, after || null);
    const panel = el('div', 'alisti__panel alisti__panel--plot');
    panel.id = id;
    panel.setAttribute('role', 'tabpanel');
    panel.setAttribute('aria-labelledby', tab.id);
    panel.append(chart(lines, name));
    panels.append(panel);
    select(tab);
    tab.scrollIntoView({ block: 'nearest', inline: 'nearest' });
    return n;
  };
  const closePlot = (n, focus = false) => {
    const tab = $(`alisti-plot-${n}-tab`);
    if (!tab) return null;
    const list = tabs();
    const i = list.indexOf(tab);
    const name = tab.firstChild.textContent;
    const wasOn = tab.getAttribute('aria-selected') === 'true';
    tab.remove();
    $(`alisti-plot-${n}`).remove();
    if (wasOn) select(list[i - 1], focus);
    return name;
  };

  // MATLAB's close: close closes the last plot, close all closes every plot.
  const closeCommand = (all) => {
    const open = tabs().filter((t) => t.dataset.plot);
    // As in MATLAB, close all with no plot open does nothing.
    if (!open.length) { if (!all) say(s.close_none, 'alisti__note'); return; }
    const names = (all ? open : open.slice(-1)).map((t) => closePlot(t.dataset.plot));
    say(fill(s.close_done, { text: names.join(', ') }), 'alisti__note');
  };

  // MATLAB's clear: clear deletes every variable, clear a b deletes a and b.
  const clear = (names) => {
    if (!names.length) {
      ws.clear();
      say(s.clear_all, 'alisti__note');
    } else {
      const missing = names.filter((name) => !ws.remove(name));
      const done = names.filter((name) => !missing.includes(name));
      if (done.length) say(fill(s.clear_done, { text: done.join(', ') }), 'alisti__note');
      if (missing.length) say(fill(s.clear_missing, { text: missing.join(', ') }), 'alisti__error');
    }
    showMemory();
  };

  // Commands have MATLAB's names: clc clears the screen, clear deletes variables, close closes plots, help lists
  // what Alisti does.
  const CLEAR = /^clear((?:\s+[A-Za-z_][A-Za-z0-9_]*)*)$/;
  const CLOSE = /^close(\s+all)?$/;
  // One statement. at: where it starts in its line, for the column of an error. line: its line in a script, or 0.
  // A command may end with ; and a % starts a comment. Returns false on an error.
  const statement = (text, at, line) => {
    const command = syntax.uncomment(text).trim().replace(/;$/, '').trim();
    if (command === 'clc') { log.replaceChildren(); return true; }
    if (command === 'help') { help(); return true; }
    const c = CLEAR.exec(command);
    if (c) { clear(c[1].trim().split(/\s+/).filter(Boolean)); return true; }
    const k = CLOSE.exec(command);
    if (k) { closeCommand(Boolean(k[1])); return true; }
    try {
      const r = engine.evaluate(text, ws);
      if (r.plot) {
        const n = addPlot(r.plot);
        if (!r.quiet) say(fill(s.plot_done, { n }), 'alisti__note');
        return true;
      }
      // rng(s) gives no value, as in MATLAB.
      if (r.none) return true;
      const result = (label, value) => {
        const shown = show(value);
        if (shown === null) grid(label, value);
        else say(`${label} ${shown}`, 'alisti__result');
      };
      // [m, i] = max(x): each output, in order.
      if (r.outputs) {
        if (!r.quiet) for (const o of r.outputs) result(`${o.name} =`, o.value);
        showMemory(r.outputs.map((o) => o.name));
        return true;
      }
      // ans = ... and ans(k) = ... set ans by name; any other line gives ans as its result.
      if (!r.quiet) result(r.name === 'ans' && !/^\s*ans\s*(\([^=]*\))?\s*=/.test(text) ? '=' : `${r.name} =`, r.value);
      showMemory(r.name);
      return true;
    } catch (e) {
      if (!(e instanceof AlistiError)) throw e;
      const code = e.code === 'arity' || e.code === 'outputs' ? `${e.code}${e.count}` : e.code;
      const message = fill(s.errors[code], { text: e.text, col: at + e.pos + 1, count: e.count });
      say(line ? fill(s.run_error, { n: line, text: message }) : message, 'alisti__error');
      return false;
    }
  };
  // One line, from the command line (line 0, echoed) or from a script. Its statements, split by ; or , as in
  // MATLAB, run in order up to the first error. Returns false on an error.
  const run = (text, line = 0) => {
    if (!line && syntax.uncomment(text).trim() !== 'clc') say(`› ${text}`, 'alisti__echo');
    return syntax.statements(text).every((st) => statement(st.text, st.offset, line));
  };

  form.addEventListener('submit', (e) => {
    e.preventDefault();
    const text = input.value;
    if (!text.trim()) return;
    if (history[history.length - 1] !== text) history.push(text);
    back = history.length;
    input.value = '';
    run(text);
    log.scrollTop = log.scrollHeight;
  });
  input.addEventListener('keydown', (e) => {
    const step = { ArrowUp: -1, ArrowDown: 1 }[e.key];
    if (!step || !history.length) return;
    e.preventDefault();
    back = Math.max(0, Math.min(history.length, back + step));
    input.value = history[back] ?? '';
    input.setSelectionRange(input.value.length, input.value.length);
  });
  // A click on the console goes to the input, unless it selects text.
  consoleBox.addEventListener('click', () => { if (!String(window.getSelection())) input.focus({ preventScroll: true }); });

  // ----- layout: swap sides and move the split. Saved in this browser. -----
  const KEY = 'alisti-layout';
  const saved = (() => { try { return JSON.parse(localStorage.getItem(KEY)) || {}; } catch { return {}; } })();
  const layout = { swap: Boolean(saved.swap), side: Number(saved.side) || 0 };
  const keep = () => { try { localStorage.setItem(KEY, JSON.stringify(layout)); } catch { /* private mode */ } };
  const swapButton = $('alisti-swap');
  const split = $('alisti-split');
  const wide = window.matchMedia('(min-width: 900px)');
  const MIN = 280;
  const apply = () => {
    root.classList.toggle('alisti--swap', layout.swap);
    swapButton.setAttribute('aria-pressed', String(layout.swap));
    const total = root.clientWidth;
    const max = Math.max(MIN, total - MIN - 16);
    if (layout.side) layout.side = Math.max(MIN, Math.min(max, layout.side));
    root.style.setProperty('--alisti-side', layout.side ? `${layout.side}px` : '');
    split.hidden = !wide.matches;
    const now = layout.side || $('alisti-side').getBoundingClientRect().width;
    split.setAttribute('aria-valuemin', String(MIN));
    split.setAttribute('aria-valuemax', String(Math.round(max)));
    split.setAttribute('aria-valuenow', String(Math.round(now)));
  };
  swapButton.addEventListener('click', () => { layout.swap = !layout.swap; apply(); keep(); });
  // Drag the split. With the side panel on the right, moving left makes it wider.
  split.addEventListener('pointerdown', (e) => {
    e.preventDefault();
    split.setPointerCapture(e.pointerId);
    root.classList.add('alisti--drag');
    const r = root.getBoundingClientRect();
    const move = (m) => {
      layout.side = layout.swap ? m.clientX - r.left : r.right - m.clientX;
      apply();
    };
    const up = () => {
      split.removeEventListener('pointermove', move);
      root.classList.remove('alisti--drag');
      keep();
    };
    split.addEventListener('pointermove', move);
    split.addEventListener('pointerup', up, { once: true });
    split.addEventListener('pointercancel', up, { once: true });
  });
  // Keyboard: arrows move the split by 24 px, Home and End go to the limits, Enter goes back to the default.
  split.addEventListener('keydown', (e) => {
    const now = layout.side || $('alisti-side').getBoundingClientRect().width;
    const sign = layout.swap ? 1 : -1;
    const step = { ArrowLeft: -24 * sign, ArrowRight: 24 * sign }[e.key];
    if (step) layout.side = now + step;
    else if (e.key === 'Home') layout.side = MIN;
    else if (e.key === 'End') layout.side = 10000;
    else if (e.key === 'Enter') layout.side = 0;
    else return;
    e.preventDefault();
    apply();
    keep();
  });
  wide.addEventListener('change', apply);
  window.addEventListener('resize', apply);
  apply();

  // ----- editor tab: a script runs line by line, as if typed in the command line -----
  const code = $('alisti-code');
  const gutter = $('alisti-gutter');
  const fileLabel = $('alisti-file-name');
  const examples = $('alisti-examples');
  const fileInput = $('alisti-file');
  const SCRIPT_KEY = 'alisti-script';
  const FILE_MAX = 1024 * 1024;
  let fileName = 'script.alt';
  let clean = ''; // the text as last opened, loaded or saved
  let rows = 0;
  const numbers = () => {
    const n = code.value.split('\n').length;
    if (n !== rows) { rows = n; gutter.textContent = Array.from({ length: n }, (_, i) => i + 1).join('\n'); }
    gutter.scrollTop = code.scrollTop;
  };
  const keepScript = () => {
    try { localStorage.setItem(SCRIPT_KEY, JSON.stringify({ name: fileName, code: code.value })); } catch { /* private mode */ }
  };
  const load = (name, text) => {
    fileName = name;
    fileLabel.textContent = name;
    code.value = text;
    clean = text;
    code.scrollTop = 0;
    numbers();
    keepScript();
  };
  // Changes not saved are lost when another script comes in, so ask first.
  const mayReplace = () => code.value === clean || !code.value.trim() || window.confirm(s.replace);

  const runScript = () => {
    const lines = code.value.split(/\r?\n/);
    if (lines.every(syntax.blank)) { say(s.run_empty, 'alisti__note'); return; }
    say(`› ${fill(s.run_line, { name: fileName })}`, 'alisti__echo');
    let ran = 0;
    let ok = true;
    for (let i = 0; i < lines.length && ok; i++) {
      if (syntax.blank(lines[i])) continue;
      ran += 1;
      ok = run(lines[i], i + 1);
    }
    if (ok) say(fill(s.run_done, { n: ran, name: fileName }), 'alisti__note');
    log.scrollTop = log.scrollHeight;
  };
  $('alisti-run').addEventListener('click', runScript);
  code.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) { e.preventDefault(); runScript(); }
  });
  code.addEventListener('input', () => { numbers(); keepScript(); });
  code.addEventListener('scroll', () => { gutter.scrollTop = code.scrollTop; });

  examples.addEventListener('change', async () => {
    const file = examples.value;
    examples.value = '';
    if (!file || !mayReplace()) return;
    try {
      const r = await fetch(`${examples.dataset.base}${file}.alt`);
      if (!r.ok) throw new Error(r.status);
      load(`${file}.alt`, await r.text());
    } catch {
      say(s.example_error, 'alisti__error');
    }
  });
  $('alisti-open').addEventListener('click', () => { if (mayReplace()) fileInput.click(); });
  fileInput.addEventListener('change', async () => {
    const file = fileInput.files[0];
    fileInput.value = '';
    if (!file) return;
    const text = file.size <= FILE_MAX ? await file.text().catch(() => null) : null;
    // A text file has no NUL bytes.
    if (text === null || text.includes('\0')) { say(fill(s.open_error, { name: file.name }), 'alisti__error'); return; }
    load(/\.alt$/i.test(file.name) ? file.name : `${file.name}.alt`, text);
  });
  $('alisti-save').addEventListener('click', () => {
    const url = URL.createObjectURL(new Blob([code.value], { type: 'text/plain;charset=utf-8' }));
    const a = document.createElement('a');
    a.href = url;
    a.download = fileName;
    document.body.append(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    clean = code.value;
  });
  // The last script comes back after a reload. It stays in this browser only.
  try {
    const last = JSON.parse(localStorage.getItem(SCRIPT_KEY));
    if (last && typeof last.code === 'string') { load(String(last.name || fileName), last.code); }
  } catch { /* nothing kept */ }
  numbers();

  select(tabs()[0]);
  showMemory();
})();
