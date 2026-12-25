/*
  Alisti Command Line

  Copyright (c) 2026, Augusto Damasceno.
  All rights reserved.

  SPDX-License-Identifier: BSD-2-Clause
*/
/* Alisti command line, workspace memory, plots and script editor. Lines and scripts run in a Web Worker
   (alisti-worker.js), with alisti/src/program.js and engine.js, so Stop can end a long loop. Memory,
   the editor and each plot are tabs on the side panel. The side panel can move to the other side and the split between them can move. */
(() => {
  const { $, s, fill } = App;
  const { literal, figure, syntax, matrix } = Alisti;
  // format short: MATLAB's 4 decimals (text.js short). format long, and at the start: the exact shortest text.
  let formatShort = false;
  const num = (x) => (formatShort ? Alisti.text.short(x) : literal.format(x));
  const root = $('alisti');
  const consoleBox = document.querySelector('.alisti__console');
  const log = $('alisti-log');
  const form = $('alisti-form');
  const input = $('alisti-input');
  const tablist = $('alisti-tabs');
  const panels = $('alisti-panels');
  // The memory the worker sent last: the variables in address order, each value packed (to put it back after Stop)
  // and unpacked (to show it).
  let mem = { vars: [], used: 0, size: 0 };
  // The lines typed, kept in this browser: the last 200 come back after a reload.
  const HISTORY_KEY = 'alisti-history';
  const history = (() => {
    try {
      const h = JSON.parse(localStorage.getItem(HISTORY_KEY));
      return Array.isArray(h) ? h.filter((x) => typeof x === 'string').slice(-200) : [];
    } catch { return []; }
  })();
  const keepHistory = () => { try { localStorage.setItem(HISTORY_KEY, JSON.stringify(history.slice(-200))); } catch { /* private mode */ } };
  let back = history.length;

  const el = (tag, className, text) => {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text !== undefined) node.textContent = text;
    return node;
  };
  const say = (text, className) => {
    const p = el('p', className, text);
    log.append(p);
    return p;
  };
  // The line that fprintf left open, with no line break at its end.
  let open = null;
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
    if (typeof x === 'number') return num(x);
    // A function handle as it was written, as MATLAB shows it.
    if (matrix.isFn(x)) return x.text;
    // A cell array and a struct with each value on its place, as MATLAB shows them: rows of { }, or a line a field.
    if (matrix.isCell(x) || matrix.isStruct(x)) return small ? brief(x, 24) : boxText(x);
    // Strings in double quotes, as MATLAB shows them; <missing> as it is. Rows go each on its own line.
    if (matrix.isStr(x)) {
      const one = (t) => (t === null ? '<missing>' : `"${t}"`);
      if (!x.list.length) return `"" (${x.rows}×${x.cols})`;
      const rows = Array.from({ length: x.rows }, (_, i) => x.list.slice(i * x.cols, (i + 1) * x.cols).map(one).join('    '));
      if (small) {
        const all = rows.join('; ');
        return all.length > 24 ? `${all.slice(0, 20)}…` : all;
      }
      return rows.length > 1 ? rows.map((row) => `\n  ${row}`).join('') : rows[0];
    }
    // Text in quotes, as MATLAB shows it. Rows of a char matrix go each on its own line, under the name.
    if (x.char) {
      const rows = Array.from({ length: x.rows }, (_, i) => `'${String.fromCharCode(...x.data.subarray(i * x.cols, (i + 1) * x.cols))}'`);
      if (!x.rows) return "''";
      if (small && rows.join('').length > 24) return `${rows[0].slice(0, 20)}…'`;
      return small ? rows.join(' ') : rows.length > 1 ? rows.map((row) => `\n  ${row}`).join('') : rows[0];
    }
    if (!x.data.length) return x.rows || x.cols ? `[] (${x.rows}×${x.cols})` : '[]';
    // A single logical value shows as its 0 or 1, as a number does.
    if (x.logical && x.data.length === 1) return num(x.data[0]);
    // A complex number as a + bi, as MATLAB shows it. Values of a complex row are apart by commas.
    const complex = matrix.isComplex(x);
    const at = (k) => (complex ? Alisti.text.complexText(x.data[k], x.imag[k], num) : num(x.data[k]));
    const sep = complex ? ', ' : ' ';
    if (x.data.length === 1) return at(0);
    if (x.rows > 1) {
      if (!small) return null;
      if (x.data.length > (complex ? 2 : 4)) return fill(s.dims, { rows: x.rows, cols: x.cols });
      const rows = Array.from({ length: x.rows }, (_, i) => Array.from({ length: x.cols }, (_, j) => at(i * x.cols + j)).join(sep));
      return `[${rows.join('; ')}]`;
    }
    const all = Array.from(x.data, (_, k) => at(k));
    const most = (small ? 4 : 10) / (complex ? 2 : 1);
    if (all.length <= most) return `[${all.join(sep)}]`;
    if (small) return `[${all[0]}${sep}… ${all[all.length - 1]}]`;
    return `[${all.slice(0, most - 2).join(sep)}${sep}… ${all.slice(-2).join(sep)}] (${fill(s.values, { n: all.length })})`;
  };
  // struct, or the class of an object: MException for the value of catch err, tf and ss for systems.
  const kindOf = (x) => (matrix.objectOf(x) || s.struct);
  // A value inside a cell or a struct on one line, cut after most letters.
  const brief = (x, most) => {
    let t;
    if (matrix.isCell(x)) {
      t = !x.list.length ? `{} (${x.rows}×${x.cols})` : x.list.length > 6 ? `{${x.rows}×${x.cols}}`
        : `{${Array.from({ length: x.rows }, (_, i) => x.list.slice(i * x.cols, (i + 1) * x.cols).map((y) => brief(y, 16)).join(', ')).join('; ')}}`;
    } else if (matrix.isStruct(x)) t = x.list.length === 1 ? `${kindOf(x)} (${x.fields.join(', ')})` : `${s.struct} ${x.rows}×${x.cols} (${x.fields.join(', ')})`;
    else t = show(x, true);
    return t.length > most ? `${t.slice(0, most - 1)}…` : t;
  };
  // A cell array: a line for each row, up to 12 rows and 8 columns. A struct: a line for each field. A struct array: its
  // size and its fields.
  const boxText = (x) => {
    if (matrix.isStruct(x)) {
      if (x.list.length !== 1) return brief(x, 200);
      if (matrix.objectOf(x) === 'tf') return `tf\n${Alisti.control.write(x, num).join('\n')}${x.list[0][2] ? `\n  Ts: ${num(x.list[0][2])}` : ''}`;
      const wide = Math.max(0, ...x.fields.map((f) => f.length));
      return x.fields.length ? `${kindOf(x)}${x.fields.map((f, k) => `\n  ${f.padStart(wide)}: ${brief(x.list[0][k], 60)}`).join('')}` : `${s.struct} ()`;
    }
    if (!x.list.length) return `{} (${x.rows}×${x.cols})`;
    const text = picks(x.rows, GRID_ROWS).map((i) => picks(x.cols, GRID_COLS).map((j) => {
      if (i < 0) return '⋮';
      return j < 0 ? '…' : `{${brief(x.list[i * x.cols + j], 30)}}`;
    }));
    const wide = text[0].map((_, j) => Math.max(...text.map((r) => r[j].length)));
    return `${x.rows}×${x.cols} ${s.cell}${text.map((r) => `\n  ${r.map((t, j) => t.padEnd(wide[j])).join('  ').trimEnd()}`).join('')}`;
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
        const k = i * x.cols + j;
        const value = () => (matrix.isComplex(x) ? Alisti.text.complexText(x.data[k], x.imag[k], num) : num(matrix.get(x, i, j)));
        const text = i < 0 ? (j < 0 ? '⋱' : '⋮') : j < 0 ? '…' : value();
        tr.append(el('td', '', text));
      }
      table.append(tr);
    }
    box.append(el('p', '', label), table);
    log.append(box);
    if (x.rows > GRID_ROWS || x.cols > GRID_COLS) say(fill(s.values_dims, { rows: x.rows, cols: x.cols, n: x.data.length }), 'alisti__note');
  };

  // ----- tabs: Memory, then Plot 1, Plot 2... -----
  // The open figures by number, the current one, and hold, as MATLAB's gcf and hold.
  const figs = new Map();
  let current = null;
  let holdOn = false;
  const tabs = () => [...tablist.querySelectorAll('[role="tab"]')];
  const select = (tab, focus = false) => {
    for (const t of tabs()) {
      const on = t === tab;
      t.setAttribute('aria-selected', String(on));
      t.tabIndex = on ? 0 : -1;
      $(t.getAttribute('aria-controls')).hidden = !on;
    }
    // A figure tab chosen by hand becomes the current figure, as in MATLAB.
    if (tab.dataset.plot) current = Number(tab.dataset.plot);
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
    const vars = mem.vars;
    const isNew = (name) => (Array.isArray(changed) ? changed.includes(name) : name === changed);
    // What a cell or a struct holds comes under it, each value with its own address.
    const kindOf = (v) => (v.char ? ` ${s.char}` : v.string ? ` ${s.string}` : v.logical ? ` ${s.logical}` : v.complex ? ` ${s.complex}`
      : v.cell ? ` ${s.cell}` : v.struct ? ` ${matrix.objectOf(v.live) || s.struct}` : '');
    $('alisti-vars').replaceChildren(...vars.flatMap((v) => [v, ...(v.parts || []), ...(v.more ? [{ left: v.more }] : [])]).map((v) => {
      if (v.left) return el('li', 'alisti__note alisti__var--part', fill(s.more_values, { n: v.left }));
      const li = el('li', 'alisti__var' + (isNew(v.name) ? ' alisti__var--new' : '') + (/[.{]/.test(v.name) ? ' alisti__var--part' : ''));
      li.append(
        el('span', 'alisti__name', v.name),
        el('span', 'alisti__value', show(v.live, true)),
        el('span', 'alisti__addr', v.fn ? s.handle : v.address === null ? s.empty
          : v.matrix ? `0x${hex(v.address, 4)} · ${v.rows}×${v.cols}${kindOf(v)}` : `0x${hex(v.address, 4)}`),
        el('span', 'alisti__bytes', v.bytes.map((b) => hex(b, 2)).join(' ')),
      );
      return li;
    }));
    $('alisti-empty').hidden = vars.length > 0;
    const size = $('alisti-size');
    size.hidden = !vars.length;
    size.textContent = fill(vars.length === 1 ? s.count_one : s.count_other, { n: vars.length, used: mem.used, size: mem.size });
  };

  // ----- figures: one tab each -----
  // A figure holds a grid of axes, 1×1 unless subplot made more. Each axes keeps its series, scales, title, labels,
  // legend, grid and limits, and draws itself as SVG at the width of its cell, 1 SVG unit per pixel, so the text keeps
  // its size. As MATLAB: plot with hold off starts the axes over, hold on adds to it. A plot outside a subplot grid
  // opens a new tab, unless the current one is empty.
  // Series colors were checked for color vision deficiency on the dark surface, in this order. An axes takes 9 lines:
  // the 3 colors, then the 3 colors dashed, then dashed with circles (decision 47). MATLAB's color letters pick from
  // them; k and w take the text colors.
  const COLORS = ['var(--chart-1)', 'var(--chart-2)', 'var(--chart-3)'];
  const LETTERS = {
    b: COLORS[0], c: COLORS[0], g: COLORS[1], r: COLORS[2], m: COLORS[2], y: COLORS[2],
    k: 'var(--color-text-muted)', w: 'var(--color-text)',
  };
  const DASH = { '-': null, '--': '8 5', ':': '2 4', '-.': '8 4 2 4', none: null };
  const MAX_SERIES = 9;
  // The style of line k: from the 4th, a solid line becomes dashed; from the 7th, a line with no marker gets circles.
  const styled = (spec, k) => (k < 3 ? spec : { ...spec, line: spec.line === '-' ? '--' : spec.line, marker: k >= 6 && spec.marker === 'none' ? 'o' : spec.marker });
  // imagesc, surf, mesh, contour and contourf color their values from one map, dark to light (figure.colormap). They
  // take no line color and no legend entry. plot3, surf and mesh draw in 3-D. contour and contourf hold z but are flat.
  const SHADED = new Set(['imagesc', 'surf', 'mesh', 'contour', 'contourf']);
  const FLAT = new Set(['contour', 'contourf']);
  // A solid color share parts of the way from the surface to color, for the face of fill: PDF has no see-through.
  const mixed = (root, color, share) => {
    const cs = getComputedStyle(root);
    const read = (c) => { const m = /var\((--[\w-]+)\)/.exec(c); return (m ? cs.getPropertyValue(m[1]) : c).trim(); };
    const rgb = (h) => { const m = /^#([0-9a-f]{6})$/i.exec(h); return m ? [0, 2, 4].map((i) => parseInt(m[1].slice(i, i + 2), 16)) : null; };
    const a = rgb(read(color));
    const b = rgb(read('var(--color-surface)'));
    if (!a || !b) return color;
    return `rgb(${a.map((v, i) => Math.round(v * share + b[i] * (1 - share))).join(',')})`;
  };
  const SOLID = new Set(['plot3', 'surf', 'mesh']);
  // Shapes with a face, drawn under the lines.
  const FACED = new Set(['fill', 'area']);
  const cssMap = (rows) => rows.map(([r, g, b]) => `rgb(${r},${g},${b})`);
  const CMAP = cssMap(figure.colormap());
  const SVG = 'http://www.w3.org/2000/svg';
  const svg = (tag, attrs = {}) => {
    const node = document.createElementNS(SVG, tag);
    for (const [k, v] of Object.entries(attrs)) if (v !== null && v !== undefined) node.setAttribute(k, v);
    return node;
  };
  const TABLE_MAX = 200;
  const short = (v, digits) => literal.format(Number(v.toPrecision(digits)));
  const ok = (sr, i) => Number.isFinite(sr.x[i]) && Number.isFinite(sr.y[i]);
  // The point of a series nearest to x = v, or -1.
  const nearest = (sr, v) => {
    let best = -1;
    let gap = Infinity;
    for (let i = 0; i < sr.x.length; i++) {
      const d = Math.abs(sr.x[i] - v);
      if (ok(sr, i) && d < gap) { gap = d; best = i; }
    }
    return best;
  };
  // Marker shapes as path data around (x, y): about 9 px across, as MATLAB's marker letters.
  const star = (x, y, points, outer, inner) => {
    let d = '';
    for (let k = 0; k < points * 2; k++) {
      const r = k % 2 ? inner : outer;
      const t = (Math.PI * k) / points - Math.PI / 2;
      d += `${k ? 'L' : 'M'}${(x + r * Math.cos(t)).toFixed(1)} ${(y + r * Math.sin(t)).toFixed(1)}`;
    }
    return `${d}Z`;
  };
  const MARKS = {
    o: (x, y) => `M${x - 4.5} ${y}a4.5 4.5 0 1 0 9 0a4.5 4.5 0 1 0 -9 0`,
    '.': (x, y) => `M${x - 4} ${y}a4 4 0 1 0 8 0a4 4 0 1 0 -8 0`,
    '+': (x, y) => `M${x - 5} ${y}H${x + 5}M${x} ${y - 5}V${y + 5}`,
    x: (x, y) => `M${x - 4} ${y - 4}L${x + 4} ${y + 4}M${x - 4} ${y + 4}L${x + 4} ${y - 4}`,
    '*': (x, y) => `${MARKS['+'](x, y)}${MARKS.x(x, y)}`,
    s: (x, y) => `M${x - 4} ${y - 4}h8v8h-8Z`,
    d: (x, y) => `M${x} ${y - 5.5}L${x + 5.5} ${y}L${x} ${y + 5.5}L${x - 5.5} ${y}Z`,
    '^': (x, y) => `M${x} ${y - 5}L${x + 5} ${y + 4}L${x - 5} ${y + 4}Z`,
    v: (x, y) => `M${x} ${y + 5}L${x + 5} ${y - 4}L${x - 5} ${y - 4}Z`,
    '>': (x, y) => `M${x + 5} ${y}L${x - 4} ${y - 5}L${x - 4} ${y + 5}Z`,
    '<': (x, y) => `M${x - 5} ${y}L${x + 4} ${y - 5}L${x + 4} ${y + 5}Z`,
    p: (x, y) => star(x, y, 5, 6, 2.5),
    h: (x, y) => star(x, y, 6, 6, 3),
  };
  const OPEN = new Set(['+', 'x', '*']);
  // A bar from x0 to x1 and from the base to the top, with 4 px round corners at the top end only.
  const barPath = (x0, x1, base, top) => {
    const w = x1 - x0;
    const h = Math.abs(top - base);
    if (!(w > 0) || !(h > 0)) return '';
    const r = Math.min(4, w / 2, h);
    const s = top < base ? 1 : -1;
    const f = (v) => v.toFixed(1);
    return `M${f(x0)} ${f(base)}V${f(top + s * r)}Q${f(x0)} ${f(top)} ${f(x0 + r)} ${f(top)}H${f(x1 - r)}`
      + `Q${f(x1)} ${f(top)} ${f(x1)} ${f(top + s * r)}V${f(base)}Z`;
  };
  // The extent of a series in x, with the room its bars take. Bars of a group (bar of a matrix) share that room:
  // bar k of n takes the k-th of n equal parts.
  const extent = (sr) => {
    if (sr.edges) return { x: [sr.edges[0], sr.edges[sr.edges.length - 1]] };
    // An image reaches half a cell past the first and last centers.
    if (sr.kind === 'imagesc') {
      const side = (ends, d) => [Math.min(ends[0], ends[1]) - Math.abs(d) / 2, Math.max(ends[0], ends[1]) + Math.abs(d) / 2];
      return { x: side(sr.x, sr.dx), y: side(sr.y, sr.dy) };
    }
    // Arrows reach from each tail to its head.
    if (sr.kind === 'quiver') {
      const r = { x: [Infinity, -Infinity], y: [Infinity, -Infinity] };
      for (let i = 0; i < sr.x.length; i++) {
        for (const [px, py] of [[sr.x[i], sr.y[i]], [sr.x[i] + sr.u[i], sr.y[i] + sr.v[i]]]) {
          if (!Number.isFinite(px) || !Number.isFinite(py)) continue;
          r.x = [Math.min(r.x[0], px), Math.max(r.x[1], px)];
          r.y = [Math.min(r.y[0], py), Math.max(r.y[1], py)];
        }
      }
      return r.x[0] <= r.x[1] ? r : null;
    }
    // Error bars reach past their points, and an area goes down to its base.
    if (sr.kind === 'errorbar' || sr.kind === 'area') {
      const r = { x: [Infinity, -Infinity], y: [Infinity, -Infinity] };
      const take = (d, v) => { if (Number.isFinite(v)) r[d] = [Math.min(r[d][0], v), Math.max(r[d][1], v)]; };
      for (let i = 0; i < sr.x.length; i++) {
        if (!ok(sr, i)) continue;
        take('x', sr.x[i]);
        take('y', sr.y[i]);
        if (sr.y0) take('y', sr.y0[i]);
        if (sr.yneg) take('y', sr.y[i] - sr.yneg[i]);
        if (sr.ypos) take('y', sr.y[i] + sr.ypos[i]);
        if (sr.xneg) take('x', sr.x[i] - sr.xneg[i]);
        if (sr.xpos) take('x', sr.x[i] + sr.xpos[i]);
      }
      return r.x[0] <= r.x[1] ? r : null;
    }
    if (sr.kind !== 'bar') return null;
    const xs = sr.x;
    let gap = Infinity;
    for (let i = 1; i < xs.length; i++) gap = Math.min(gap, xs[i] - xs[i - 1]);
    sr.width = (Number.isFinite(gap) ? gap : 1) * 0.8;
    const [k, n] = sr.group || [0, 1];
    sr.from = -sr.width / 2 + (k * sr.width) / n;
    sr.to = sr.from + sr.width / n;
    return { x: [xs[0] - sr.width / 2, xs[xs.length - 1] + sr.width / 2] };
  };

  const newAxes = (cmap = null) => ({
    series: [], logx: false, logy: false, title: '', xlabel: '', ylabel: '', zlabel: '', legend: undefined, grid: 'default',
    limits: {}, texts: [], crosses: [], off: false, view: null, colorbar: false, reverse: false, aspect: 'normal',
    polar: false, cmap,
  });
  const nameOf = (sr, k, a) => (Array.isArray(a.legend) && k < a.legend.length ? a.legend[k] : sr.name || fill(s.line, { n: k + 1 }));
  // The attributes of a line of series sr. 'LineWidth' of 0.5, MATLAB's default, is the usual 2 px, and each point more adds 4/3 px.
  const stroke = (sr, line = sr.spec.line) => ({ class: 'alisti__line', stroke: sr.color, 'stroke-dasharray': DASH[line], ...(sr.width && { style: `stroke-width: ${Math.max(0.5, 2 + ((sr.width - 0.5) * 4) / 3).toFixed(2)}px` }) });
  // The attributes of the markers of a series: a dot and 'filled' have a full face, the others show the background.
  const face = (sr, marker = sr.spec.marker) => {
    const full = marker === '.' || (sr.filled && !OPEN.has(marker));
    return { class: full ? 'alisti__mark alisti__mark--fill' : 'alisti__mark', stroke: full ? null : sr.color, fill: full ? sr.color : OPEN.has(marker) ? 'none' : 'var(--color-surface)' };
  };
  // The ends of one axis: limits set by axis or by xlim and the others. An end left as null goes with the data.
  const ends = (set, log, auto) => {
    if (!Array.isArray(set)) return null;
    let [lo, hi] = set;
    if (lo === null || hi === null) { const free = auto(); lo = lo ?? free.lo; hi = hi ?? free.hi; }
    return lo < hi && !(log && lo <= 0) ? [lo, hi] : null;
  };
  // The name of a series in the tooltip and the table: its legend name, or the function that drew a colored one.
  const tagOf = (sr, a) => (sr.k >= 0 ? nameOf(sr, sr.k, a) : sr.kind);
  // The step from one cell center to the next of imagesc, along x (columns) or y (rows). One cell is 1 wide.
  const cellStep = (ends, count) => (count > 1 && ends[1] !== ends[0] ? (ends[1] - ends[0]) / (count - 1) : 1);
  // The color limits of an axes: the last ones clim or imagesc was given, else the smallest and largest finite values of
  // its colored series, as MATLAB's CLim. A single value v spans v - 1 to v + 1; no value, 0 to 1. The third value is the
  // color map of the axes.
  const climOf = (a) => {
    const map = a.cmap || CMAP;
    let lo = Infinity;
    let hi = -Infinity;
    for (const sr of a.series) {
      const c = sr.kind === 'imagesc' ? figure.climOf(sr.c) : sr.kind === 'surf' || sr.kind === 'mesh' || FLAT.has(sr.kind) ? figure.climOf(sr.z) : null;
      if (c) { lo = Math.min(lo, c[0]); hi = Math.max(hi, c[1]); }
    }
    if (a.limits.c) return [...a.limits.c, map];
    if (!(lo <= hi)) return [0, 1, map];
    return lo < hi ? [lo, hi, map] : [lo - 1, hi + 1, map];
  };
  // The color of value v within limits [lo, hi], or null for NaN.
  const colorAt = (v, [lo, hi, map]) => {
    const k = figure.colorIndex(v, lo, hi, map.length);
    return k < 0 ? null : map[k];
  };
  // Measures text in the SVG itself, so the room for labels fits their width.
  const measurer = (root) => (text, cls) => {
    const t = svg('text', { class: cls, x: 0, y: -100 });
    t.textContent = text;
    root.append(t);
    const w = t.getComputedTextLength();
    t.remove();
    return w;
  };
  // Legend entries go in rows over the plot: a key with the line and marker of the series, then its name. Only lines,
  // markers and bars have entries. An explicit legend names as many of them as it has names, as MATLAB.
  // room is the width from where they start to the edge of the cell.
  const legendRows = (a, measure, room) => {
    const lined = a.series.filter((sr) => sr.k >= 0);
    const shown = a.legend !== null && (a.legend === 'show' || Array.isArray(a.legend) || lined.length > 1);
    const named = Array.isArray(a.legend) ? lined.slice(0, a.legend.length) : lined;
    const entries = shown ? named.map((sr) => ({ sr, name: nameOf(sr, sr.k, a), w: 28 + measure(nameOf(sr, sr.k, a), 'alisti__legend-text') })) : [];
    const rows = [];
    let used = Infinity;
    for (const e of entries) {
      if (used + e.w + 4 > room) { rows.push([]); used = 0; }
      rows[rows.length - 1].push(e);
      used += e.w + 16;
    }
    return rows;
  };
  // The legend: a key that repeats the line, the marker or the bar, then the name in the text color.
  const drawLegend = (rows, a, left) => {
    const legend = svg('g', { class: 'alisti__legend' });
    rows.forEach((row, r) => {
      let x = left;
      const y = (a.title ? 38 : 12) + r * 20 + 4;
      for (const { sr, name, w } of row) {
        if (sr.kind === 'bar' || sr.kind === 'histogram') legend.append(svg('path', { d: barPath(x + 4, x + 20, y + 5, y - 5), class: 'alisti__bar', fill: sr.color }));
        else if (FACED.has(sr.kind) && sr.face) legend.append(svg('rect', { x: x + 2, y: y - 6, width: 20, height: 12, class: 'alisti__fill', fill: sr.face, stroke: sr.color }));
        else {
          if (sr.spec.line !== 'none') legend.append(svg('line', { x1: x, x2: x + 24, y1: y, y2: y, ...stroke(sr) }));
          if (sr.spec.marker !== 'none') legend.append(svg('path', { d: MARKS[sr.spec.marker](x + 12, y), ...face(sr) }));
        }
        const t = svg('text', { class: 'alisti__legend-text', x: x + 30, y, 'dominant-baseline': 'middle' });
        t.textContent = name;
        legend.append(t);
        x += w + 16;
      }
    });
    return legend;
  };
  // The color bar right of the plot: one band for each color of the map, low values at the bottom, with ticks.
  // Its width with the tick labels, and the drawing at x from top to bottom.
  const BAR_W = 14;
  const colorbarRoom = (a, measure, count) => {
    if (!a.colorbar) return { w: 0 };
    const [lo, hi, map] = climOf(a);
    const ax = figure.axis(lo, hi, count);
    const ticks = ax.ticks.filter((t) => t >= lo && t <= hi).map((t) => ({ t, text: figure.label(t, ax.step) }));
    return { w: 16 + BAR_W + 6 + Math.ceil(Math.max(0, ...ticks.map((v) => measure(v.text, 'alisti__tick')))), lo, hi, ticks, map };
  };
  const drawColorbar = (bar, frame, x, top, bottom) => {
    if (!bar.w) return;
    const g = svg('g', { 'aria-hidden': 'true' });
    const m = bar.map.length;
    const h = (bottom - top) / m;
    bar.map.forEach((c, k) => {
      const y1 = bottom - k * h;
      g.append(svg('rect', { x: x.toFixed(1), y: (y1 - h - 0.5).toFixed(2), width: BAR_W, height: (h + 0.5).toFixed(2), fill: c, class: 'alisti__cells' }));
    });
    g.append(svg('rect', { x: x.toFixed(1), y: top.toFixed(1), width: BAR_W, height: (bottom - top).toFixed(1), class: 'alisti__cbar' }));
    for (const { t, text: label } of bar.ticks) {
      const y = (bottom - ((t - bar.lo) / (bar.hi - bar.lo)) * (bottom - top)).toFixed(1);
      frame.append(svg('line', { x1: x + BAR_W, x2: x + BAR_W + 3, y1: y, y2: y }));
      const n = svg('text', { class: 'alisti__tick', x: x + BAR_W + 6, y, 'dominant-baseline': 'middle' });
      n.textContent = label;
      frame.append(n);
    }
    frame.append(g);
  };
  // text(x, y, 'label') on the plot: the label starts at each point, its middle at the point's height, as MATLAB.
  const drawTexts = (a, to, place) => {
    const g = svg('g', { 'aria-hidden': 'true' });
    for (const t of a.texts) {
      for (let i = 0; i < t.x.length; i++) {
        const p = place(t.x[i], t.y[i], t.z ? t.z[i] : 0);
        if (!p || !Number.isFinite(p[0]) || !Number.isFinite(p[1])) continue;
        const n = svg('text', { class: 'alisti__annot', x: p[0].toFixed(1), y: p[1].toFixed(1), 'dominant-baseline': 'middle' });
        n.textContent = t.label;
        g.append(n);
      }
    }
    to.append(g);
  };

  // Text centered at mid that stays between lo and hi: it moves when it would pass an end, and is cut with ... when it is
  // longer than the room.
  const fitted = (measure, value, cls, mid, lo, hi) => {
    const room = hi - lo;
    let w = measure(value, cls);
    if (w > room) {
      let n = Math.max(1, Math.floor((value.length * room) / w));
      const cut = () => `${value.slice(0, n).trimEnd()}…`;
      while (n > 1 && measure(cut(), cls) > room) n -= 1;
      value = cut();
      w = measure(value, cls);
    }
    return { text: value, at: Math.max(lo + w / 2, Math.min(hi - w / 2, mid)) };
  };
  // axis off: the frame of an axes with its title alone.
  const bare = (frame) => { for (const n of [...frame.children]) if (!n.classList.contains('alisti__title')) n.remove(); };
  // Draws axes a in its cell, at width W and height H. Sets a.hit for the crosshair.
  const drawAxes = (a, cell, W, H, figName) => {
    const root = cell.svg;
    root.setAttribute('viewBox', `0 0 ${W} ${H}`);
    root.setAttribute('width', W);
    root.setAttribute('height', H);
    root.replaceChildren();
    cell.tip.hidden = true;
    // An axes with plot3, surf or mesh, or one turned by view, is drawn in 3-D.
    if (a.polar) { drawPolar(a, cell, W, H, figName); return; }
    if (a.view || a.series.some((sr) => sr.z && !FLAT.has(sr.kind))) { drawAxes3(a, cell, W, H, figName); return; }
    for (const sr of a.series) if (FACED.has(sr.kind)) sr.face = mixed(root, sr.color, 0.35);
    const measure = measurer(root);
    // The legend starts at the y axis, after its labels, which are not known yet: 4 digits is the usual size. It starts
    // at the edge of the cell when that takes fewer rows.
    let rows = legendRows(a, measure, W - 12 - measure('0.00', 'alisti__tick') - (a.ylabel ? 22 : 0));
    const wideRows = legendRows(a, measure, W - 4);
    const atEdge = wideRows.length < rows.length;
    if (atEdge) rows = wideRows;
    const plotH0 = H - (12 + (a.title ? 26 : 0) + rows.length * 20) - (32 + (a.xlabel ? 22 : 0));
    const bar = colorbarRoom(a, measure, Math.max(3, Math.round(plotH0 / 60)));
    const pad = { top: 12 + (a.title ? 26 : 0) + rows.length * 20, right: 16 + bar.w, bottom: 32 + (a.xlabel ? 22 : 0), left: 0 };
    // imagesc makes the axes tight around the image, with y going down, as MATLAB.
    const image = a.series.find((sr) => sr.kind === 'imagesc');
    // contour and contourf are tight around the grid too, as MATLAB.
    const contours = a.series.filter((sr) => FLAT.has(sr.kind));

    // Data range. Bars stand on 0 on a linear y axis; on a log axis they start at its low end.
    const all = a.series.map((sr) => ({ sr, ext: extent(sr) }));
    let b = figure.bounds(a.series, a.logx, a.logy);
    for (const { sr, ext } of all) {
      if (!ext || !b) continue;
      // A log axis has no room for 0 and below.
      const lowest = (now, v, log) => (log && !(v > 0) ? now : Math.min(now, v));
      b.x = [lowest(b.x[0], ext.x[0], a.logx), Math.max(b.x[1], ext.x[1])];
      if (ext.y) b.y = [lowest(b.y[0], ext.y[0], a.logy), Math.max(b.y[1], ext.y[1])];
      if (!a.logy && (sr.kind === 'bar' || sr.kind === 'histogram')) b.y = [Math.min(b.y[0], 0), Math.max(b.y[1], 0)];
    }
    // stem stands on y = 0.
    if (b && !a.logy && a.series.some((sr) => sr.kind === 'stem')) b.y = [Math.min(b.y[0], 0), Math.max(b.y[1], 0)];
    const empty = !a.series.length;
    const none = !empty && !b;
    if (!b) b = { x: a.logx ? [1, 10] : [0, 1], y: a.logy ? [1, 10] : [0, 1] };
    // The lines of xline and yline count, so each one shows.
    for (const { d, at } of a.crosses) for (const v of at) if (!(a[`log${d}`] && v <= 0)) b[d] = [Math.min(b[d][0], v), Math.max(b[d][1], v)];
    const range = (d, log, tight, count) => {
      const [lo, hi] = b[d];
      const axis = (from, to) => (log ? figure.logAxis(from, to) : figure.axis(from, to, count));
      const auto = () => {
        const ax = axis(lo, hi);
        // Tight, or x of data with a span: the axis ends at the data. Otherwise it ends on ticks.
        return (tight || a.limits[d] === 'tight') && lo < hi ? { lo, hi, ax } : { lo: ax.lo, hi: ax.hi, ax };
      };
      const fixed = ends(a.limits[d], log, auto);
      return fixed ? { lo: fixed[0], hi: fixed[1], ax: axis(fixed[0], fixed[1]) } : auto();
    };
    let plotH = H - pad.top - pad.bottom;
    const ry = range('y', a.logy, Boolean(image) || contours.length > 0, Math.max(3, Math.round(plotH / 60)));
    const yLabels = ry.ax.ticks.filter((t) => t >= ry.lo && t <= ry.hi).map((t, i) => ({ t, text: ry.ax.log ? ry.ax.labels[ry.ax.ticks.indexOf(t)] : figure.label(t, ry.ax.step), i }));
    const wide = Math.max(0, ...yLabels.map((l) => measure(l.text, 'alisti__tick')));
    pad.left = Math.ceil(wide) + 12 + (a.ylabel ? 22 : 0);
    let plotW = W - pad.left - pad.right;
    const rx = range('x', a.logx, true, Math.max(5, Math.round(plotW / 80)));
    // Up to 20 bars get a tick each, as MATLAB.
    const bars = a.series.length > 0 && a.series.every((sr) => sr.kind === 'bar') && a.series[0].x.length <= 20;
    const xTicks = bars ? Array.from(a.series[0].x, (t) => ({ t, text: short(t, 6) }))
      : rx.ax.ticks.map((t, i) => ({ t, text: rx.ax.log ? rx.ax.labels[i] : figure.label(t, rx.ax.step) }));
    // Value to pixel. Spans are taken in halves so that -MAX to MAX does not overflow.
    const scale = (lo, hi, log, from, size, flip) => {
      const l0 = Math.log10(lo);
      const l1 = Math.log10(hi);
      const f = log ? (v) => (Math.log10(v) - l0) / (l1 - l0) : (v) => (v / 2 - lo / 2) / (hi / 2 - lo / 2);
      const back = log ? (p) => 10 ** (l0 + p * (l1 - l0)) : (p) => lo + p * (hi / 2 - lo / 2) * 2;
      return { to: flip ? (v) => from + size - f(v) * size : (v) => from + f(v) * size, back };
    };
    // axis square makes the plot box square; axis equal makes a unit as long on x as on y, by shrinking the box along
    // one side, centered. Log axes keep their box.
    let fitW = plotW;
    let fitH = plotH;
    if (a.aspect === 'square') fitW = fitH = Math.min(plotW, plotH);
    if (a.aspect === 'equal' && !a.logx && !a.logy && rx.hi > rx.lo && ry.hi > ry.lo) {
      const unit = Math.max((rx.hi - rx.lo) / plotW, (ry.hi - ry.lo) / plotH);
      fitW = (rx.hi - rx.lo) / unit;
      fitH = (ry.hi - ry.lo) / unit;
    }
    if (fitW < plotW || fitH < plotH) {
      pad.left += (plotW - fitW) / 2;
      pad.right += (plotW - fitW) / 2;
      pad.top += (plotH - fitH) / 2;
      pad.bottom += (plotH - fitH) / 2;
      plotW = fitW;
      plotH = fitH;
    }
    const sx = scale(rx.lo, rx.hi, a.logx, pad.left, plotW, false);
    const sy = scale(ry.lo, ry.hi, a.logy, pad.top, plotH, !a.reverse);
    const px = sx.to;
    const py = sy.to;

    // Title, grid, ticks and labels, all in text colors.
    const frame = svg('g', { class: 'alisti__grid', 'aria-hidden': 'true' });
    const text = (value, attrs) => {
      const t = svg('text', attrs);
      t.textContent = value;
      frame.append(t);
      return t;
    };
    const inRow = (value, cls, y) => { const p = fitted(measure, value, cls, pad.left + plotW / 2, 4, W - 4); text(p.text, { class: cls, x: p.at, y, 'text-anchor': 'middle' }); };
    if (a.title) inRow(a.title, 'alisti__title', 20);
    const gx = a.grid === true;
    const gy = a.grid !== false;
    for (const { t, text: label } of xTicks.filter((v) => v.t >= rx.lo && v.t <= rx.hi)) {
      const x = px(t).toFixed(1);
      if (gx) frame.append(svg('line', { x1: x, x2: x, y1: pad.top, y2: H - pad.bottom }));
      else frame.append(svg('line', { x1: x, x2: x, y1: H - pad.bottom, y2: H - pad.bottom + 4 }));
      text(label, { class: 'alisti__tick', x, y: H - pad.bottom + 20, 'text-anchor': 'middle' });
    }
    for (const { t, text: label } of yLabels) {
      const y = py(t).toFixed(1);
      if (gy) frame.append(svg('line', { x1: pad.left, x2: W - pad.right, y1: y, y2: y }));
      text(label, { class: 'alisti__tick', x: pad.left - 8, y, 'text-anchor': 'end', 'dominant-baseline': 'middle' });
    }
    frame.append(svg('line', { class: 'alisti__base', x1: pad.left, x2: W - pad.right, y1: H - pad.bottom, y2: H - pad.bottom }));
    if (a.xlabel) inRow(a.xlabel, 'alisti__label', H - 8);
    if (a.ylabel) {
      // From below the legend to the foot of the axes.
      const { text: name, at: y } = fitted(measure, a.ylabel, 'alisti__label', pad.top + plotH / 2, pad.top - 4, H - (a.xlabel ? 22 : 0) - 2);
      text(name, { class: 'alisti__label', x: 14, y, 'text-anchor': 'middle', transform: `rotate(-90 14 ${y})` });
    }
    if (a.off) bare(frame);
    if (none) text(s.no_points, { class: 'alisti__label', x: pad.left + plotW / 2, y: pad.top + plotH / 2, 'text-anchor': 'middle' });
    drawColorbar(bar, frame, W - pad.right + 16, pad.top, H - pad.bottom);

    // The series, clipped to the plot area for axis limits.
    cell.clip = cell.clip || `alisti-clip-${Math.random().toString(36).slice(2)}`;
    const clip = svg('clipPath', { id: cell.clip });
    clip.append(svg('rect', { x: pad.left - 6, y: pad.top - 6, width: plotW + 12, height: plotH + 12 }));
    const marks = svg('g', { 'clip-path': `url(#${cell.clip})`, 'aria-hidden': 'true' });
    const yBase = a.logy ? H - pad.bottom : Math.min(H - pad.bottom, Math.max(pad.top, py(0)));
    // Images first, then bars, so lines and markers stay on top.
    const clim = climOf(a);
    for (const sr of a.series.filter((v) => v.kind === 'imagesc')) {
      // One path for each color, made of the cells of that color: at most 256 paths for up to 40000 cells.
      const paths = new Map();
      for (let i = 0; i < sr.rows; i++) {
        const yc = sr.y[0] + i * sr.dy;
        const [ya, yb] = [py(yc - sr.dy / 2), py(yc + sr.dy / 2)];
        for (let j = 0; j < sr.cols; j++) {
          const c = colorAt(sr.c[i * sr.cols + j], clim);
          if (!c) continue;
          const xc = sr.x[0] + j * sr.dx;
          const [xa, xb] = [px(xc - sr.dx / 2), px(xc + sr.dx / 2)];
          const d = `M${Math.min(xa, xb).toFixed(1)} ${Math.min(ya, yb).toFixed(1)}H${Math.max(xa, xb).toFixed(1)}V${Math.max(ya, yb).toFixed(1)}H${Math.min(xa, xb).toFixed(1)}Z`;
          paths.set(c, (paths.get(c) || '') + d);
        }
      }
      // A thin stroke of the same color closes the seams that smoothing leaves between cells in PDF viewers.
      for (const [c, d] of paths) marks.append(svg('path', { d, fill: c, stroke: c, class: 'alisti__cells' }));
    }
    // contourf: the regions of each band in its color, one path for each color, then the level lines over them. contour:
    // the lines of each level in the color of the level.
    const poly = (p) => {
      let d = '';
      for (let k = 0; k + 1 < p.length; k += 2) d += `${k ? 'L' : 'M'}${px(p[k]).toFixed(1)} ${py(p[k + 1]).toFixed(1)}`;
      return `${d}Z`;
    };
    const segments = (s) => {
      let d = '';
      for (let k = 0; k + 3 < s.length; k += 4) d += `M${px(s[k]).toFixed(1)} ${py(s[k + 1]).toFixed(1)}L${px(s[k + 2]).toFixed(1)} ${py(s[k + 3]).toFixed(1)}`;
      return d;
    };
    for (const sr of contours) {
      if (sr.kind === 'contourf') {
        const paths = new Map();
        for (const [band, p] of figure.contourFill(sr.x, sr.y, sr.z, sr.rows, sr.cols, sr.levels)) {
          const c = colorAt(band < 0 ? clim[0] : sr.levels[band], clim);
          if (c) paths.set(c, (paths.get(c) || '') + poly(p));
        }
        for (const [c, d] of paths) marks.append(svg('path', { d, fill: c, stroke: c, class: 'alisti__band' }));
      }
      for (const L of sr.levels) {
        const d = segments(figure.contourLines(sr.x, sr.y, sr.z, sr.rows, sr.cols, L));
        if (d) marks.append(svg('path', { d, class: sr.kind === 'contourf' ? 'alisti__contour alisti__contour--edge' : 'alisti__contour', stroke: sr.kind === 'contourf' ? null : colorAt(L, clim) }));
      }
    }
    const isBar = (sr) => sr.kind === 'bar' || sr.kind === 'histogram';
    const order = [...a.series.filter(isBar), ...a.series.filter((v) => FACED.has(v.kind)),
      ...a.series.filter((v) => !isBar(v) && !FACED.has(v.kind) && v.kind !== 'imagesc' && !FLAT.has(v.kind))];
    for (const sr of order) {
      const { x, y } = sr;
      if (sr.kind === 'fill') {
        let d = '';
        for (let i = 0; i < x.length; i++) {
          if (!ok(sr, i)) continue;
          d += `${d ? 'L' : 'M'}${px(x[i]).toFixed(1)} ${py(y[i]).toFixed(1)}`;
        }
        if (d) marks.append(svg('path', { d: `${d}Z`, class: 'alisti__fill', fill: sr.face, stroke: sr.color }));
        continue;
      }
      if (sr.kind === 'area') {
        // One shape for each run of points without a gap: along the top, then back along the base. The line on top has the
        // full color.
        const foot = (i) => { const Y = py(sr.y0[i]); return Number.isFinite(Y) ? Y : H - pad.bottom; };
        let shape = '';
        let top = '';
        let run = [];
        const close = () => {
          if (run.length) {
            const along = run.map((i, k) => `${k ? 'L' : 'M'}${px(x[i]).toFixed(1)} ${py(y[i]).toFixed(1)}`).join('');
            top += along;
            shape += `${along}${run.reverse().map((i) => `L${px(x[i]).toFixed(1)} ${foot(i).toFixed(1)}`).join('')}Z`;
          }
          run = [];
        };
        for (let i = 0; i < x.length; i++) {
          if (ok(sr, i) && Number.isFinite(px(x[i])) && Number.isFinite(py(y[i]))) run.push(i);
          else close();
        }
        close();
        if (shape) marks.append(svg('path', { d: shape, class: 'alisti__fill', fill: sr.face, stroke: 'none' }), svg('path', { d: top, ...stroke(sr) }));
        continue;
      }
      if (sr.kind === 'errorbar') {
        // A bar from y - neg to y + pos, with a cap at each end, and the same along x. On a log axis a bar that passes 0
        // goes to the edge.
        const f = (v) => v.toFixed(1);
        let d = '';
        for (let i = 0; i < x.length; i++) {
          const [X, Y] = [px(x[i]), py(y[i])];
          if (!ok(sr, i) || !Number.isFinite(X) || !Number.isFinite(Y)) continue;
          for (const [len, sign] of [[sr.yneg, -1], [sr.ypos, 1]]) {
            if (!len || !Number.isFinite(len[i])) continue;
            const v = y[i] + sign * len[i];
            const E = a.logy && !(v > 0) ? H - pad.bottom : py(v);
            d += `M${f(X)} ${f(Y)}V${f(E)}M${f(X - 4)} ${f(E)}h8`;
          }
          for (const [len, sign] of [[sr.xneg, -1], [sr.xpos, 1]]) {
            if (!len || !Number.isFinite(len[i])) continue;
            const v = x[i] + sign * len[i];
            const E = a.logx && !(v > 0) ? pad.left : px(v);
            d += `M${f(X)} ${f(Y)}H${f(E)}M${f(E)} ${f(Y - 4)}v8`;
          }
        }
        if (d) marks.append(svg('path', { d, ...stroke(sr, '-'), class: 'alisti__line alisti__error' }));
      }
      if (sr.kind === 'quiver') {
        // Each arrow from its tail to its head, with two short strokes at the head, 30% of its length, at most 10 px.
        let d = '';
        for (let i = 0; i < x.length; i++) {
          const [X0, Y0, X1, Y1] = [px(x[i]), py(y[i]), px(x[i] + sr.u[i]), py(y[i] + sr.v[i])];
          if (![X0, Y0, X1, Y1].every(Number.isFinite)) continue;
          d += `M${X0.toFixed(1)} ${Y0.toFixed(1)}L${X1.toFixed(1)} ${Y1.toFixed(1)}`;
          const len = Math.hypot(X1 - X0, Y1 - Y0);
          if (len < 1) continue;
          const h = Math.min(10, len * 0.3);
          const t = Math.atan2(Y1 - Y0, X1 - X0);
          for (const side of [-0.45, 0.45]) d += `M${X1.toFixed(1)} ${Y1.toFixed(1)}l${(h * Math.cos(t + Math.PI + side)).toFixed(1)} ${(h * Math.sin(t + Math.PI + side)).toFixed(1)}`;
        }
        marks.append(svg('path', { d, ...stroke(sr) }));
        continue;
      }
      if (sr.kind === 'stem' && sr.spec.line !== 'none') {
        // A line from y = 0 up to each value.
        let d = '';
        for (let i = 0; i < x.length; i++) {
          const X = px(x[i]);
          const Y = py(y[i]);
          if (ok(sr, i) && Number.isFinite(X) && Number.isFinite(Y)) d += `M${X.toFixed(1)} ${yBase.toFixed(1)}V${Y.toFixed(1)}`;
        }
        marks.append(svg('path', { d, ...stroke(sr) }));
      }
      if (sr.kind === 'bar' || sr.kind === 'histogram') {
        // Bars with a 2 px gap between them.
        let d = '';
        for (let i = 0; i < x.length; i++) {
          const x0 = sr.edges ? sr.edges[i] : x[i] + sr.from;
          const x1 = sr.edges ? sr.edges[i + 1] : x[i] + sr.to;
          if (!Number.isFinite(y[i]) || (a.logy && !(y[i] > 0))) continue;
          d += barPath(px(x0) + 1, px(x1) - 1, yBase, py(y[i]));
        }
        marks.append(svg('path', { d, class: 'alisti__bar', fill: sr.color }));
        continue;
      }
      if (sr.spec.line !== 'none' && sr.kind !== 'stem') {
        let d = '';
        let pen = false;
        for (let i = 0; i < x.length; i++) {
          const X = px(x[i]);
          const Y = py(y[i]);
          // NaN, inf and values a log axis cannot show leave a gap, as in MATLAB.
          if (!ok(sr, i) || !Number.isFinite(X) || !Number.isFinite(Y)) { pen = false; continue; }
          // stairs goes across at the last value, then up or down to the new one.
          if (sr.kind === 'stairs' && pen) d += `H${X.toFixed(1)}V${Y.toFixed(1)}`;
          else d += `${pen ? 'L' : 'M'}${X.toFixed(1)} ${Y.toFixed(1)}`;
          pen = true;
        }
        marks.append(svg('path', { d, ...stroke(sr) }));
      }
      if (sr.spec.marker !== 'none') {
        let d = '';
        for (let i = 0; i < x.length; i++) {
          const X = px(x[i]);
          const Y = py(y[i]);
          if (ok(sr, i) && Number.isFinite(X) && Number.isFinite(Y)) d += MARKS[sr.spec.marker](Math.round(X * 10) / 10, Math.round(Y * 10) / 10);
        }
        marks.append(svg('path', { d, ...face(sr) }));
      }
    }
    // xline and yline: a line across the plot at each value, with its label at the top or the right end.
    for (const { d, at, spec, label, width } of a.crosses) {
      const sr = { spec, width, color: spec.color ? LETTERS[spec.color] : 'var(--color-text-muted)' };
      for (const v of at) {
        const p = d === 'x' ? px(v) : py(v);
        if (!Number.isFinite(p)) continue;
        const [x1, x2, y1, y2] = d === 'x' ? [p, p, pad.top, H - pad.bottom] : [pad.left, W - pad.right, p, p];
        marks.append(svg('line', { x1: x1.toFixed(1), x2: x2.toFixed(1), y1: y1.toFixed(1), y2: y2.toFixed(1), ...stroke(sr) }));
        if (!label) continue;
        const left = d === 'x' && p + 6 + measure(label, 'alisti__annot') <= W - pad.right;
        const n = svg('text', { class: 'alisti__annot', x: (d === 'x' ? (left ? p + 6 : p - 6) : W - pad.right - 4).toFixed(1), y: (d === 'x' ? pad.top + 10 : p - pad.top < 18 ? p + 12 : p - 9).toFixed(1), 'text-anchor': left ? 'start' : 'end', 'dominant-baseline': 'middle' });
        n.textContent = label;
        marks.append(n);
      }
    }
    const legend = drawLegend(rows, a, atEdge ? 4 : pad.left);
    drawTexts(a, marks, (x, y) => [px(x), py(y)]);
    // Crosshair and a dot per series for the hover layer.
    const cross = svg('line', { class: 'alisti__cross', y1: pad.top, y2: H - pad.bottom, visibility: 'hidden' });
    const dots = a.series.map((sr) => svg('circle', { r: 4, class: 'alisti__dot', fill: sr.color, visibility: 'hidden' }));
    const pin = svg('circle', { r: 4, class: 'alisti__dot', visibility: 'hidden' });
    root.append(svg('defs'), frame, marks, legend, cross, ...dots, pin);
    root.firstChild.append(clip);
    const label = a.title || figName;
    root.setAttribute('aria-label', empty ? label : image ? fill(s.chart_image, { name: label, rows: image.rows, cols: image.cols })
      : fill(s.chart, { name: label, x0: short(rx.lo, 4), x1: short(rx.hi, 4), y0: short(ry.lo, 4), y1: short(ry.hi, 4) }));
    // An axes with an image shows the cell under the pointer: its x, y and value.
    // An axes with contour shows the grid point nearest the pointer, within 24 px: its x, y and z.
    const pickGrid = !image && contours.length > 0 && ((mx, my) => {
      let best = null;
      let gap = 24 * 24;
      for (const sr of contours) {
        for (let i = 0; i < sr.x.length; i++) {
          const X = px(sr.x[i]);
          const Y = py(sr.y[i]);
          const d = (X - mx) ** 2 + (Y - my) ** 2;
          if (d < gap) { gap = d; best = { X, Y, sr, i }; }
        }
      }
      if (!best) return null;
      const { sr, i } = best;
      return { X: best.X, Y: best.Y, color: colorAt(sr.z[i], clim) || 'var(--color-text)', head: `x = ${short(sr.x[i], 6)}, y = ${short(sr.y[i], 6)}`, rows: [`z = ${literal.format(sr.z[i])}`] };
    });
    const pick = pickGrid || image && ((mx, my) => {
      const xv = rx.lo + ((mx - pad.left) / plotW) * (rx.hi - rx.lo);
      const yv = a.reverse ? ry.lo + ((my - pad.top) / plotH) * (ry.hi - ry.lo) : ry.hi - ((my - pad.top) / plotH) * (ry.hi - ry.lo);
      for (const sr of a.series.filter((v) => v.kind === 'imagesc').reverse()) {
        const j = Math.round((xv - sr.x[0]) / sr.dx);
        const i = Math.round((yv - sr.y[0]) / sr.dy);
        if (i < 0 || j < 0 || i >= sr.rows || j >= sr.cols) continue;
        const xc = sr.x[0] + j * sr.dx;
        const yc = sr.y[0] + i * sr.dy;
        return { X: px(xc), Y: py(yc), color: colorAt(sr.c[i * sr.cols + j], clim) || 'var(--color-text)', head: `x = ${short(xc, 6)}, y = ${short(yc, 6)}`, rows: [`${s.value} = ${literal.format(sr.c[i * sr.cols + j])}`] };
      }
      return null;
    });
    cell.hit = { px, py, back: sx.back, pad, W, cross, dots, pin, pick };
  };

  // Draws a polar axes: circles at round radii, a line each 30 degrees, and 0 degrees at the right, as MATLAB. x of a series
  // is the angle in radians and y the radius. rlim puts its first value at the center, and thetalim keeps one sector.
  const drawPolar = (a, cell, W, H, figName) => {
    const root = cell.svg;
    const measure = measurer(root);
    const rows = legendRows(a, measure, W - 8);
    const top = 12 + (a.title ? 26 : 0) + rows.length * 20;
    let far = 0;
    let any = false;
    for (const sr of a.series) for (let i = 0; i < sr.x.length; i++) if (ok(sr, i)) { any = true; far = Math.max(far, Math.abs(sr.y[i])); }
    // The sector in degrees, and the box around it for a radius of 1: its corners, and each quarter turn inside.
    const [from, to] = Array.isArray(a.limits.theta) ? a.limits.theta : [0, 360];
    const whole = to - from >= 360;
    const turns = whole ? [0, 90, 180, 270] : [from, to];
    if (!whole) for (let d = Math.ceil(from / 90) * 90; d < to; d += 90) turns.push(d);
    const us = turns.map((d) => figure.cosd(d)).concat(0);
    const vs = turns.map((d) => figure.sind(d)).concat(0);
    const box = [Math.min(...us), Math.max(...us), Math.min(...vs), Math.max(...vs)];
    const size = Math.max(20, Math.min((W - 72) / (box[1] - box[0]), (H - top - 48) / (box[3] - box[2])));
    const count = Math.max(2, Math.round(size / 40));
    const set = Array.isArray(a.limits.r) ? a.limits.r : null;
    const ax = set ? figure.axis(set[0], set[1], count) : figure.axis(0, far || 1, count);
    const [R0, R] = set || [0, ax.hi];
    const cx = W / 2 - ((box[0] + box[1]) / 2) * size;
    const cy = top + 24 + (H - top - 48) / 2 + ((box[2] + box[3]) / 2) * size;
    // The radius on the screen, over size, or NaN below the first value of rlim. A radius below 0 goes to the other side.
    const reach = (r) => (r / 2 - R0 / 2) / (R / 2 - R0 / 2);
    const place = (theta, rho) => {
      const r = R0 < 0 ? reach(rho) : reach(Math.abs(rho));
      if (!(r >= 0)) return null;
      const [u, v] = figure.polar(theta, R0 < 0 || rho >= 0 ? 1 : -1);
      return [cx + u * r * size, cy - v * r * size];
    };
    const frame = svg('g', { class: 'alisti__grid', 'aria-hidden': 'true' });
    const text = (value, attrs) => { const t = svg('text', attrs); t.textContent = value; frame.append(t); };
    if (a.title) { const p = fitted(measure, a.title, 'alisti__title', cx, 4, W - 4); text(p.text, { class: 'alisti__title', x: p.at, y: 20, 'text-anchor': 'middle' }); }
    const f1 = (v) => v.toFixed(1);
    const rings = ax.ticks.filter((t) => t > R0 && t <= R);
    // An arc of radius r along the sector, or the whole circle.
    const arc = (r, cls) => {
      if (whole) return svg('circle', { cx: f1(cx), cy: f1(cy), r: f1(r), class: cls });
      const end = (d) => `${f1(cx + r * figure.cosd(d))} ${f1(cy - r * figure.sind(d))}`;
      return svg('path', { d: `M${end(from)}A${f1(r)} ${f1(r)} 0 ${to - from > 180 ? 1 : 0} 0 ${end(to)}`, class: cls });
    };
    const spokes = [];
    for (let d = whole ? 0 : Math.ceil(from / 30) * 30; whole ? d < 360 : d <= to; d += 30) spokes.push(d);
    if (a.grid !== false) {
      for (const t of rings.filter((v) => v < R)) frame.append(arc(reach(t) * size, 'alisti__ring'));
      for (const d of spokes) frame.append(svg('line', { x1: f1(cx), y1: f1(cy), x2: f1(cx + size * figure.cosd(d)), y2: f1(cy - size * figure.sind(d)), class: 'alisti__spoke' }));
    }
    frame.append(arc(size, 'alisti__ring alisti__ring--edge'));
    if (!whole) for (const d of [from, to]) frame.append(svg('line', { x1: f1(cx), y1: f1(cy), x2: f1(cx + size * figure.cosd(d)), y2: f1(cy - size * figure.sind(d)), class: 'alisti__ring alisti__ring--edge' }));
    for (const d of spokes) {
      const [c, v] = [figure.cosd(d), figure.sind(d)];
      text(`${d}°`, { class: 'alisti__tick', x: f1(cx + (size + 8) * c), y: f1(cy - (size + 11) * v), 'text-anchor': c > 0.1 ? 'start' : c < -0.1 ? 'end' : 'middle', 'dominant-baseline': 'middle' });
    }
    if (a.off) bare(frame);
    // Limits set by hand cut what lies outside them.
    cell.clip = cell.clip || `alisti-clip-${Math.random().toString(36).slice(2)}`;
    const clip = svg('clipPath', { id: cell.clip });
    const edge = size + 6;
    const rim = (d) => `${f1(cx + edge * figure.cosd(d))} ${f1(cy - edge * figure.sind(d))}`;
    clip.append(whole ? svg('circle', { cx: f1(cx), cy: f1(cy), r: f1(edge) })
      : svg('path', { d: `M${f1(cx)} ${f1(cy)}L${rim(from)}A${f1(edge)} ${f1(edge)} 0 ${to - from > 180 ? 1 : 0} 0 ${rim(to)}Z` }));
    const marks = svg('g', { 'clip-path': set || !whole ? `url(#${cell.clip})` : null, 'aria-hidden': 'true' });
    const inside = (p) => { const t = (Math.atan2(cy - p[1], p[0] - cx) * 180) / Math.PI; return Math.hypot(p[0] - cx, p[1] - cy) <= edge && (whole || (((t - from) % 360) + 360) % 360 <= to - from + 0.01); };
    const spots = [];
    for (const sr of a.series) {
      const pts = Array.from(sr.x, (t, i) => (ok(sr, i) ? place(t, sr.y[i]) : null));
      pts.forEach((p, i) => { if (p && inside(p)) spots.push({ p, sr, i }); });
      if (sr.spec.line !== 'none') {
        let d = '';
        let pen = false;
        for (const p of pts) {
          if (!p) { pen = false; continue; }
          d += `${pen ? 'L' : 'M'}${f1(p[0])} ${f1(p[1])}`;
          pen = true;
        }
        marks.append(svg('path', { d, ...stroke(sr) }));
      }
      if (sr.spec.marker !== 'none') {
        let d = '';
        for (const p of pts) if (p) d += MARKS[sr.spec.marker](Math.round(p[0] * 10) / 10, Math.round(p[1] * 10) / 10);
        marks.append(svg('path', { d, ...face(sr) }));
      }
    }
    // The radius labels go over the lines, along 80 degrees, as MATLAB.
    const labels = svg('g', { 'aria-hidden': 'true' });
    const along = whole || (from <= 80 && to >= 80) ? 80 : (from + to) / 2;
    for (const t of a.off ? [] : rings) {
      const n = svg('text', { class: 'alisti__tick', x: f1(cx + reach(t) * size * figure.cosd(along) + 3), y: f1(cy - reach(t) * size * figure.sind(along) + 8), 'dominant-baseline': 'middle' });
      n.textContent = figure.label(t, ax.step);
      labels.append(n);
    }
    if (a.series.length && !any) text(s.no_points, { class: 'alisti__label', x: cx, y: cy, 'text-anchor': 'middle' });
    drawTexts(a, marks, place);
    const pin = svg('circle', { r: 4, class: 'alisti__dot', visibility: 'hidden' });
    root.append(svg('defs'), frame, marks, labels, drawLegend(rows, a, 8), pin);
    root.firstChild.append(clip);
    root.setAttribute('aria-label', fill(s.chart_polar, { name: a.title || figName, r: short(R, 4) }));
    // The point nearest the pointer, within 24 px.
    const pick = (mx, my) => {
      let best = null;
      let gap = 24;
      for (const v of spots) {
        const d = Math.hypot(v.p[0] - mx, v.p[1] - my);
        if (d < gap) { gap = d; best = v; }
      }
      if (!best) return null;
      const { p, sr, i } = best;
      const many = a.series.length > 1 ? `${tagOf(sr, a)}: ` : '';
      return { X: p[0], Y: p[1], color: sr.color, head: `${many}theta = ${short(sr.x[i], 6)}`, rows: [`rho = ${short(sr.y[i], 6)}`] };
    };
    cell.hit = { pad: { left: 0, right: 0 }, W, cross: null, dots: [], pin, pick };
  };

  // Draws a 3-D axes: a box scaled to a cube, turned by MATLAB's view (az, el) and seen from far away (viewmtx).
  // Grid lines go on the three walls at the back, ticks on the front edges of the floor and on the left edge.
  // Faces are drawn from the back to the front (painter's order); lines and markers go over them.
  const drawAxes3 = (a, cell, W, H, figName) => {
    const root = cell.svg;
    const measure = measurer(root);
    const rows = legendRows(a, measure, W - 16);
    const [az, el] = a.view || figure.VIEW2;
    const [r1, r2, r3] = figure.viewMatrix(az, el);
    // The data range of each axis. 2-D series lie at z = 0, and so does an image, with half a cell past its centers.
    const lohi = [[Infinity, -Infinity], [Infinity, -Infinity], [Infinity, -Infinity]];
    const take = (d, v) => { if (Number.isFinite(v)) { lohi[d][0] = Math.min(lohi[d][0], v); lohi[d][1] = Math.max(lohi[d][1], v); } };
    for (const sr of a.series) {
      const ext = extent(sr);
      if (sr.kind === 'imagesc') { ext.x.forEach((v) => take(0, v)); ext.y.forEach((v) => take(1, v)); take(2, 0); continue; }
      if (ext) ext.x.forEach((v) => take(0, v));
      for (let i = 0; i < sr.x.length; i++) {
        if (!Number.isFinite(sr.x[i]) || !Number.isFinite(sr.y[i]) || (sr.z && !Number.isFinite(sr.z[i]))) continue;
        take(0, sr.x[i]);
        take(1, sr.y[i]);
        take(2, sr.z ? sr.z[i] : 0);
      }
    }
    const none = a.series.length > 0 && !(lohi[0][0] <= lohi[0][1]);
    const count = Math.max(3, Math.round(Math.min(W, H) / 100));
    const span = (d) => {
      const set = a.limits['xyz'[d]];
      const [lo, hi] = lohi[d][0] <= lohi[d][1] ? lohi[d] : [0, 1];
      const auto = () => { const ax = figure.axis(lo, hi, count); return set === 'tight' && lo < hi ? { lo, hi, ax } : { lo: ax.lo, hi: ax.hi, ax }; };
      const fixed = ends(set, false, auto);
      return fixed ? { lo: fixed[0], hi: fixed[1], ax: figure.axis(fixed[0], fixed[1], count) } : auto();
    };
    const dims = [0, 1, 2].map(span);
    for (const d of dims) d.ticks = d.ax.ticks.filter((t) => t >= d.lo && t <= d.hi).map((t) => ({ t, text: figure.label(t, d.ax.step) }));
    // Value to the cube from -0.5 to 0.5, taken in halves so that -MAX to MAX does not overflow.
    const unit = (v, d) => (v / 2 - dims[d].lo / 2) / (dims[d].hi / 2 - dims[d].lo / 2) - 0.5;
    const dot = (r, u) => r[0] * u[0] + r[1] * u[1] + r[2] * u[2];
    // The 8 corners on the screen, before scaling, give the room the box needs.
    const corners = [];
    for (const x of [-0.5, 0.5]) for (const y of [-0.5, 0.5]) for (const z of [-0.5, 0.5]) corners.push([dot(r1, [x, y, z]), dot(r2, [x, y, z])]);
    const minX = Math.min(...corners.map((c) => c[0]));
    const maxX = Math.max(...corners.map((c) => c[0]));
    const minY = Math.min(...corners.map((c) => c[1]));
    const maxY = Math.max(...corners.map((c) => c[1]));
    const wide = Math.max(0, ...dims.flatMap((d) => d.ticks.map((t) => measure(t.text, 'alisti__tick'))));
    const plotH0 = H - (12 + (a.title ? 26 : 0) + rows.length * 20) - 40;
    const bar = colorbarRoom(a, measure, Math.max(3, Math.round(plotH0 / 60)));
    const labels = a.xlabel || a.ylabel || a.zlabel ? 22 : 0;
    const pad = { top: 12 + (a.title ? 26 : 0) + rows.length * 20 + 8, right: 16 + wide + 10 + labels + bar.w, bottom: 30 + labels, left: 16 + wide + 10 + labels };
    const plotW = W - pad.left - pad.right;
    const plotH = H - pad.top - pad.bottom;
    const k = Math.min(plotW / Math.max(maxX - minX, 1e-9), plotH / Math.max(maxY - minY, 1e-9));
    const cx = pad.left + plotW / 2;
    const cy = pad.top + plotH / 2;
    const mx = (minX + maxX) / 2;
    const my = (minY + maxY) / 2;
    // A point of the cube on the screen, with its depth: larger is nearer the viewer.
    const at = (u) => [cx + (dot(r1, u) - mx) * k, cy - (dot(r2, u) - my) * k, dot(r3, u)];
    const place = (x, y, z) => at([unit(x, 0), unit(y, 1), unit(z, 2)]);

    const frame = svg('g', { class: 'alisti__grid', 'aria-hidden': 'true' });
    const text = (value, attrs) => {
      const t = svg('text', attrs);
      t.textContent = value;
      frame.append(t);
      return t;
    };
    if (a.title) { const p = fitted(measure, a.title, 'alisti__title', (W - bar.w) / 2, 4, W - 4); text(p.text, { class: 'alisti__title', x: p.at, y: 20, 'text-anchor': 'middle' }); }
    const line = (p, q, cls) => frame.append(svg('line', { x1: p[0].toFixed(1), y1: p[1].toFixed(1), x2: q[0].toFixed(1), y2: q[1].toFixed(1), class: cls }));
    // The back wall of each axis d is the side of the cube that faces away from the viewer. A wall seen edge on, as
    // the side walls of view(2), is not drawn; its side is then the low one, so view(0, 0) has its floor at the bottom.
    const EDGE = 1e-9;
    const back = r3.map((v) => (v < -EDGE ? 0.5 : -0.5));
    const grid = a.grid !== false;
    for (let d = 0; d < 3; d++) {
      if (Math.abs(r3[d]) <= EDGE) continue;
      const [e, f] = [0, 1, 2].filter((v) => v !== d);
      const pt = (ue, uf) => { const u = [0, 0, 0]; u[d] = back[d]; u[e] = ue; u[f] = uf; return at(u); };
      if (grid) {
        for (const { t } of dims[e].ticks) line(pt(unit(t, e), -0.5), pt(unit(t, e), 0.5));
        for (const { t } of dims[f].ticks) line(pt(-0.5, unit(t, f)), pt(0.5, unit(t, f)));
      }
      const c = [pt(-0.5, -0.5), pt(0.5, -0.5), pt(0.5, 0.5), pt(-0.5, 0.5)];
      for (let i = 0; i < 4; i++) line(c[i], c[(i + 1) % 4], 'alisti__base');
    }
    // The edge of each axis that takes its ticks: on the floor and at the front for x and y, the left one for z. Ties
    // go to the edge lower on the screen, then to the left one.
    const center = at([0, 0, 0]);
    const edgeOf = (d) => {
      const [e, f] = [0, 1, 2].filter((v) => v !== d);
      const options = [];
      for (const ue of [-0.5, 0.5]) for (const uf of [-0.5, 0.5]) {
        const u0 = [0, 0, 0];
        u0[e] = ue;
        u0[f] = uf;
        const u1 = [...u0];
        u0[d] = -0.5;
        u1[d] = 0.5;
        const p0 = at(u0);
        const p1 = at(u1);
        const mid = [(p0[0] + p1[0]) / 2, (p0[1] + p1[1]) / 2];
        // For x and y, e is the other of the two and f is z: the edge on the floor, at the front, lowest on the screen.
        let score;
        if (d === 2) score = [-mid[0], mid[1]];
        else {
          const floor = uf === back[2] ? 0 : -1;
          const front = Math.abs(r3[e]) <= EDGE || ue !== back[e] ? 0 : -1;
          score = [floor * 1e6 + front * 1e3 + mid[1], -mid[0]];
        }
        options.push({ u0, u1, p0, p1, mid, score });
      }
      options.sort((p, q) => q.score[0] - p.score[0] || q.score[1] - p.score[1]);
      return options[0];
    };
    // Tick labels where two axes meet would overlap: a label that touches one already placed is left out.
    const placed = [];
    const room = (x, y, w, anchor, base) => {
      const left = anchor === 'end' ? x - w : anchor === 'middle' ? x - w / 2 : x;
      const top = base === 'hanging' ? y : base === 'middle' ? y - 6 : y - 12;
      const r = [left - 2, top - 1, left + w + 2, top + 13];
      if (placed.some((p) => r[0] < p[2] && p[0] < r[2] && r[1] < p[3] && p[1] < r[3])) return false;
      placed.push(r);
      return true;
    };
    for (let d = 0; d < 3; d++) {
      const edge = edgeOf(d);
      const len = Math.hypot(edge.p1[0] - edge.p0[0], edge.p1[1] - edge.p0[1]);
      if (len < 1) continue;
      let dx = edge.mid[0] - center[0];
      let dy = edge.mid[1] - center[1];
      const n = Math.hypot(dx, dy) || 1;
      [dx, dy] = [dx / n, dy / n];
      const anchor = dx < -0.35 ? 'end' : dx > 0.35 ? 'start' : 'middle';
      const base = dy > 0.35 ? 'hanging' : dy < -0.35 ? 'auto' : 'middle';
      line(edge.p0, edge.p1, 'alisti__base');
      for (const { t, text: label } of dims[d].ticks) {
        const u = [...edge.u0];
        u[d] = unit(t, d);
        const p = at(u);
        line(p, [p[0] + dx * 4, p[1] + dy * 4]);
        const [tx, ty] = [p[0] + dx * 8, p[1] + dy * 8];
        if (room(tx, ty, measure(label, 'alisti__tick'), anchor, base)) text(label, { class: 'alisti__tick', x: tx.toFixed(1), y: ty.toFixed(1), 'text-anchor': anchor, 'dominant-baseline': base });
      }
      const name = [a.xlabel, a.ylabel, a.zlabel][d];
      if (name) {
        const off = 14 + (anchor === 'middle' ? 14 : wide);
        const x = edge.mid[0] + dx * off;
        const y = edge.mid[1] + dy * off;
        if (d === 2) text(name, { class: 'alisti__label', x: x.toFixed(1), y: y.toFixed(1), 'text-anchor': 'middle', transform: `rotate(-90 ${x.toFixed(1)} ${y.toFixed(1)})` });
        else text(name, { class: 'alisti__label', x: x.toFixed(1), y: y.toFixed(1), 'text-anchor': anchor, 'dominant-baseline': base });
      }
    }
    if (a.off) bare(frame);
    if (none) text(s.no_points, { class: 'alisti__label', x: cx, y: cy, 'text-anchor': 'middle' });
    drawColorbar(bar, frame, W - 16 - bar.w + 16, pad.top, H - pad.bottom);

    // Faces of surf and mesh, and the cells of an image at z = 0, from the back to the front.
    const clim = climOf(a);
    const faces = [];
    // shading interp cuts each face in parts by parts, fewer when there are many faces, so there are 40000 at most.
    const many = a.series.reduce((n, sr) => n + (sr.kind === 'surf' && sr.shading === 'interp' ? (sr.rows - 1) * (sr.cols - 1) : 0), 0);
    const parts = Math.max(1, Math.min(8, Math.floor(Math.sqrt(40000 / Math.max(many, 1)))));
    const f1 = (v) => v.toFixed(1);
    const quad = (p) => `M${f1(p[0][0])} ${f1(p[0][1])}L${f1(p[1][0])} ${f1(p[1][1])}L${f1(p[2][0])} ${f1(p[2][1])}L${f1(p[3][0])} ${f1(p[3][1])}Z`;
    for (const sr of a.series) {
      if (sr.kind === 'imagesc') {
        for (let i = 0; i < sr.rows; i++) for (let j = 0; j < sr.cols; j++) {
          const c = colorAt(sr.c[i * sr.cols + j], clim);
          if (!c) continue;
          const xc = sr.x[0] + j * sr.dx;
          const yc = sr.y[0] + i * sr.dy;
          const p = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([u, v]) => place(xc + (u * sr.dx) / 2, yc + (v * sr.dy) / 2, 0));
          faces.push({ d: quad(p), depth: (p[0][2] + p[2][2]) / 2, fill: c, stroke: c, cls: 'alisti__cells' });
        }
        continue;
      }
      if (sr.kind !== 'surf' && sr.kind !== 'mesh') continue;
      const P = Array.from(sr.z, (z, i) => (Number.isFinite(sr.x[i]) && Number.isFinite(sr.y[i]) && Number.isFinite(z) ? place(sr.x[i], sr.y[i], z) : null));
      for (let i = 0; i + 1 < sr.rows; i++) for (let j = 0; j + 1 < sr.cols; j++) {
        const ids = [i * sr.cols + j, i * sr.cols + j + 1, (i + 1) * sr.cols + j + 1, (i + 1) * sr.cols + j];
        const p = ids.map((v) => P[v]);
        if (p.some((v) => !v)) continue;
        // The color of a face is that of its first corner, as MATLAB's flat and faceted shading.
        const c = colorAt(sr.z[ids[0]], clim);
        const depth = (p[0][2] + p[1][2] + p[2][2] + p[3][2]) / 4;
        if (sr.kind === 'surf' && sr.shading === 'interp') {
          // The color follows the value inside the face, as MATLAB's interp. Parts of one color make one path.
          const at2 = (u, v) => [0, 1].map((q) => (p[0][q] * (1 - u) + p[1][q] * u) * (1 - v) + (p[3][q] * (1 - u) + p[2][q] * u) * v);
          const byColor = new Map();
          figure.shade(ids.map((v) => sr.z[v]), parts).forEach((z, q) => {
            const [u, v] = [(q % parts) / parts, Math.floor(q / parts) / parts];
            const e = 1 / parts;
            const t = colorAt(z, clim);
            byColor.set(t, (byColor.get(t) || '') + quad([at2(u, v), at2(u + e, v), at2(u + e, v + e), at2(u, v + e)]));
          });
          for (const [t, d] of byColor) faces.push({ d, depth, fill: t, stroke: t, cls: 'alisti__band' });
          continue;
        }
        if (sr.kind === 'surf' && sr.shading === 'flat') { faces.push({ d: quad(p), depth, fill: c, stroke: c, cls: 'alisti__band' }); continue; }
        faces.push(sr.kind === 'surf' ? { d: quad(p), depth, fill: c, cls: 'alisti__face' } : { d: quad(p), depth, stroke: c, cls: 'alisti__mesh' });
      }
    }
    faces.sort((p, q) => p.depth - q.depth);
    const marks = svg('g', { 'aria-hidden': 'true' });
    for (const v of faces) marks.append(svg('path', { d: v.d, fill: v.fill, stroke: v.stroke, class: v.cls }));
    // Lines and markers: plot3, and 2-D series at z = 0.
    for (const sr of a.series) {
      if (SHADED.has(sr.kind)) continue;
      const pts = Array.from(sr.x, (x, i) => (ok(sr, i) && (!sr.z || Number.isFinite(sr.z[i])) ? place(x, sr.y[i], sr.z ? sr.z[i] : 0) : null));
      // Bars have no 3-D form here: a turned bar plot draws a line through the tops of its bars.
      const spec = sr.kind === 'bar' || sr.kind === 'histogram' ? { line: '-', marker: 'none' } : sr.spec;
      if (spec.line !== 'none') {
        let d = '';
        let pen = false;
        for (const p of pts) {
          if (!p) { pen = false; continue; }
          d += `${pen ? 'L' : 'M'}${f1(p[0])} ${f1(p[1])}`;
          pen = true;
        }
        marks.append(svg('path', { d, ...stroke(sr, spec.line) }));
      }
      if (spec.marker !== 'none') {
        let d = '';
        for (const p of pts) if (p) d += MARKS[spec.marker](Math.round(p[0] * 10) / 10, Math.round(p[1] * 10) / 10);
        marks.append(svg('path', { d, ...face(sr, spec.marker) }));
      }
    }
    drawTexts(a, marks, place);
    const legend = drawLegend(rows, a, 16);
    const pin = svg('circle', { r: 4, class: 'alisti__dot', visibility: 'hidden' });
    root.append(frame, marks, legend, pin);
    root.setAttribute('aria-label', fill(s.chart_3d, { name: a.title || figName }));
    // The point under the pointer: of the drawn points within 16 px, the one nearest the viewer, as a point on the
    // front of a surface hides those behind it.
    const points = [];
    for (const sr of a.series) {
      if (sr.kind === 'imagesc') continue;
      for (let i = 0; i < sr.x.length; i++) {
        const z = sr.z ? sr.z[i] : 0;
        if (!Number.isFinite(sr.x[i]) || !Number.isFinite(sr.y[i]) || !Number.isFinite(z)) continue;
        const p = place(sr.x[i], sr.y[i], z);
        points.push({ p, sr, i, z });
      }
    }
    const pick = (px0, py0) => {
      let best = null;
      for (const v of points) {
        if (Math.hypot(v.p[0] - px0, v.p[1] - py0) <= 16 && (!best || v.p[2] > best.p[2])) best = v;
      }
      if (!best) return null;
      const { sr, i, z } = best;
      const color = SHADED.has(sr.kind) ? colorAt(z, clim) || 'var(--color-text)' : sr.color;
      const many = a.series.length > 1 ? `${tagOf(sr, a)}: ` : '';
      return { X: best.p[0], Y: best.p[1], color, head: `${many}x = ${short(sr.x[i], 6)}, y = ${short(sr.y[i], 6)}`, rows: [`z = ${short(z, 6)}`] };
    };
    cell.hit = { pad, W, cross: null, dots: [], pin, pick };
  };

  // The error bar of point j in the tooltip: ± 0.5, or - 0.5 + 0.7 when the sides differ. x bars come after.
  const spread = (sr, j) => {
    const side = (lo, hi, tag) => {
      const [p, q] = [lo && Number.isFinite(lo[j]) ? lo[j] : null, hi && Number.isFinite(hi[j]) ? hi[j] : null];
      if (p === null && q === null) return '';
      if (p === q) return `${tag} ± ${short(p, 6)}`;
      return `${tag}${p === null ? '' : ` - ${short(p, 6)}`}${q === null ? '' : ` + ${short(q, 6)}`}`;
    };
    return sr.kind === 'errorbar' ? side(sr.yneg, sr.ypos, '') + side(sr.xneg, sr.xpos, ', x') : '';
  };
  // The hover layer of one axes: the point of the first series nearest the pointer, and every series' value there.
  const hover = (a, cell) => {
    let at = -1;
    const hide = () => {
      if (!cell.hit) return;
      if (cell.hit.cross) cell.hit.cross.setAttribute('visibility', 'hidden');
      if (cell.hit.pin) cell.hit.pin.setAttribute('visibility', 'hidden');
      for (const d of cell.hit.dots) d.setAttribute('visibility', 'hidden');
      cell.tip.hidden = true;
      at = -1;
    };
    const point = (i) => {
      const { px, py, cross, dots, W } = cell.hit;
      const first = a.series[0];
      at = i;
      if (i < 0 || !first) { hide(); return; }
      const xv = first.x[i];
      const x = px(xv);
      if (!Number.isFinite(x)) { hide(); return; }
      cross.setAttribute('x1', x.toFixed(1));
      cross.setAttribute('x2', x.toFixed(1));
      cross.setAttribute('visibility', 'visible');
      const where = first.edges ? fill(s.bin, { a: short(first.edges[i], 6), b: short(first.edges[i + 1], 6) }) : `x = ${short(xv, 6)}`;
      cell.tip.replaceChildren(el('div', 'alisti__tip-x', where));
      a.series.forEach((sr, k) => {
        const j = k ? nearest(sr, xv) : i;
        const Y = j >= 0 ? py(sr.y[j]) : NaN;
        const has = Number.isFinite(Y) && Number.isFinite(px(sr.x[j]));
        dots[k].setAttribute('visibility', has ? 'visible' : 'hidden');
        if (has) { dots[k].setAttribute('cx', px(sr.x[j]).toFixed(1)); dots[k].setAttribute('cy', Y.toFixed(1)); }
        const row = el('div', 'alisti__tip-row');
        const key = el('span', 'alisti__key');
        key.style.background = sr.color;
        // A series with no point at this x shows its nearest one, with its own x.
        const own = j >= 0 && sr.x[j] !== xv && !first.edges ? ` (x = ${short(sr.x[j], 6)})` : '';
        row.append(key, el('span', '', `${a.series.length > 1 ? `${tagOf(sr, a)}: ` : ''}y = ${j >= 0 ? short((sr.v || sr.y)[j], 6) : '-'}${j >= 0 ? spread(sr, j) : ''}${own}`));
        cell.tip.append(row);
      });
      cell.tip.hidden = false;
      // Right of the crosshair, or left of it when there is no room.
      const room = W - x - 12 >= cell.tip.offsetWidth;
      cell.tip.style.left = `${Math.max(0, room ? x + 12 : x - 12 - cell.tip.offsetWidth)}px`;
    };
    // Images and 3-D plots show the cell or the point under the pointer.
    const pickAt = (mx, my) => {
      const got = cell.hit.pick(mx, my);
      if (!got) { hide(); return; }
      const { pin, W } = cell.hit;
      pin.setAttribute('cx', got.X.toFixed(1));
      pin.setAttribute('cy', got.Y.toFixed(1));
      pin.setAttribute('fill', got.color);
      pin.setAttribute('visibility', 'visible');
      cell.tip.replaceChildren(el('div', 'alisti__tip-x', got.head), ...got.rows.map((t) => el('div', 'alisti__tip-row', t)));
      cell.tip.hidden = false;
      const room = W - got.X - 12 >= cell.tip.offsetWidth;
      cell.tip.style.left = `${Math.max(0, room ? got.X + 12 : got.X - 12 - cell.tip.offsetWidth)}px`;
    };
    cell.svg.addEventListener('pointermove', (e) => {
      if (!cell.hit || !a.series.length) return;
      const r = cell.svg.getBoundingClientRect();
      if (cell.hit.pick) { pickAt(e.clientX - r.left, e.clientY - r.top); return; }
      const { pad, W } = cell.hit;
      point(nearest(a.series[0], cell.hit.back((e.clientX - r.left - pad.left) / (W - pad.left - pad.right))));
    });
    cell.svg.addEventListener('pointerleave', hide);
    cell.svg.addEventListener('blur', hide);
    // Keyboard: arrows walk the points of the first series, Home and End go to the ends, Escape hides the values.
    cell.svg.addEventListener('keydown', (e) => {
      const first = a.series[0];
      if (!first || !cell.hit) return;
      if (cell.hit.pick) { if (e.key === 'Escape') hide(); return; }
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
      const dir = step || (e.key === 'End' ? -1 : 1);
      while (i >= 0 && i < n && !ok(first, i)) i += dir;
      if (i >= 0 && i < n) point(i);
    });
    cell.hide = hide;
  };

  // The columns of a series in its table: x and y, z for 3-D, and an image's cells row by row with their centers.
  const columnsOf = (sr) => {
    if (sr.kind === 'imagesc') {
      const { cols } = sr;
      return {
        n: sr.rows * cols,
        cols: [['x', (i) => sr.x[0] + (i % cols) * sr.dx], ['y', (i) => sr.y[0] + Math.floor(i / cols) * sr.dy], [s.value, (i) => sr.c[i]]],
      };
    }
    const names = sr.kind === 'polarplot' ? ['theta', 'rho'] : ['x', 'y'];
    const out = [[names[0], (i) => sr.x[i]], [names[1], (i) => (sr.v || sr.y)[i]]];
    for (const name of ['yneg', 'ypos', 'xneg', 'xpos']) if (sr[name]) out.push([name, (i) => sr[name][i]]);
    if (sr.z) out.push(['z', (i) => sr.z[i]]);
    if (sr.u) out.push(['u', (i) => sr.u[i]], ['v', (i) => sr.v[i]]);
    return { n: sr.x.length, cols: out };
  };
  // The data as tables, one per axes, for screen readers and for reading exact values.
  const dataTables = (f) => {
    const wrap = f.tables;
    wrap.replaceChildren();
    for (const [place, a] of [...f.axes].sort((p, q) => p[0] - q[0])) {
      if (!a.series.length) continue;
      if (f.axes.size > 1) wrap.append(el('p', 'alisti__note', a.title || fill(s.axes, { n: place })));
      const table = el('table');
      const head = el('tr');
      const columns = a.series.map(columnsOf);
      a.series.forEach((sr, k) => {
        const tag = a.series.length > 1 ? ` (${tagOf(sr, a)})` : '';
        for (const [name] of columns[k].cols) head.append(el('th', '', `${name}${tag}`));
      });
      table.append(el('thead'));
      table.tHead.append(head);
      const body = el('tbody');
      const most = Math.max(...columns.map((c) => c.n));
      for (let i = 0; i < Math.min(most, TABLE_MAX); i++) {
        const row = el('tr');
        for (const c of columns) for (const [, get] of c.cols) row.append(el('td', '', i < c.n ? literal.format(get(i)) : ''));
        body.append(row);
      }
      table.append(body);
      const box = el('div', 'alisti__table');
      box.append(table);
      wrap.append(box);
      if (most > TABLE_MAX) wrap.append(el('p', 'alisti__note', fill(s.table_more, { shown: TABLE_MAX, n: most })));
    }
    f.details.hidden = !wrap.childElementCount;
  };

  // Export: the axes of a figure as one SVG, with the computed styles written into it, so it looks the same outside
  // the page. PNG draws that SVG at twice the size.
  const STYLES = ['fill', 'stroke', 'stroke-width', 'stroke-dasharray', 'stroke-linecap', 'stroke-linejoin', 'font-family',
    'font-size', 'font-weight', 'dominant-baseline', 'text-anchor', 'shape-rendering'];
  const exportSvg = (f) => {
    const box = f.grid.getBoundingClientRect();
    const out = svg('svg', { xmlns: SVG, width: Math.round(box.width), height: Math.round(box.height), viewBox: `0 0 ${Math.round(box.width)} ${Math.round(box.height)}` });
    // The first color behind the figure that is not see-through.
    let back = f.panel;
    while (back && /^(transparent|rgba\(0, 0, 0, 0\))$/.test(getComputedStyle(back).backgroundColor)) back = back.parentElement;
    out.append(svg('rect', { width: '100%', height: '100%', fill: back ? getComputedStyle(back).backgroundColor : '#0e0b16' }));
    // These styles pass down in SVG, so each element gets only the ones that differ from its parent.
    const copy = (from, to, top = false) => {
      if (from.nodeType !== 1) return;
      const cs = getComputedStyle(from);
      const up = getComputedStyle(from.parentElement);
      for (const p of STYLES) if (top || cs.getPropertyValue(p) !== up.getPropertyValue(p)) to.style.setProperty(p, cs.getPropertyValue(p));
      for (let i = 0; i < from.childNodes.length; i++) copy(from.childNodes[i], to.childNodes[i]);
    };
    for (const cell of f.cells.values()) {
      const r = cell.svg.getBoundingClientRect();
      const c = cell.svg.cloneNode(true);
      copy(cell.svg, c, true);
      for (const n of c.querySelectorAll('.alisti__cross, .alisti__dot')) n.remove();
      c.removeAttribute('class');
      c.removeAttribute('tabindex');
      c.setAttribute('x', Math.round(r.left - box.left));
      c.setAttribute('y', Math.round(r.top - box.top));
      out.append(c);
    }
    return { node: out, text: new XMLSerializer().serializeToString(out), width: box.width, height: box.height };
  };
  const download = (blob, name) => {
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = name;
    document.body.append(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };
  // SVG and PDF keep the plot as lines and text, which scale with no loss. PNG and JPG are pictures at twice the size
  // on screen.
  const save = async (f, kind) => {
    const { node, text, width, height } = exportSvg(f);
    const file = `plot-${f.n}`;
    if (kind === 'svg') { download(new Blob([text], { type: 'image/svg+xml' }), `${file}.svg`); return; }
    if (kind === 'pdf') {
      // The PDF writer reads computed styles and places, so the copy goes in the page, out of sight, for a moment.
      const holder = el('div');
      holder.style.cssText = 'position: fixed; left: -100000px; top: 0; pointer-events: none;';
      holder.setAttribute('aria-hidden', 'true');
      holder.append(node);
      document.body.append(holder);
      try {
        download(await globalThis.AlistiPdf.fromSvg(node, width, height), `${file}.pdf`);
      } finally {
        holder.remove();
      }
      return;
    }
    const img = new Image();
    img.onload = () => {
      const canvas = document.createElement('canvas');
      canvas.width = Math.round(width * 2);
      canvas.height = Math.round(height * 2);
      const ctx = canvas.getContext('2d');
      ctx.scale(2, 2);
      ctx.drawImage(img, 0, 0);
      const jpg = kind === 'jpg';
      canvas.toBlob((blob) => blob && download(blob, `${file}.${jpg ? 'jpg' : 'png'}`), jpg ? 'image/jpeg' : 'image/png', 0.92);
    };
    img.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(text)}`;
  };

  // A new figure tab with an m×n grid of axes. As in MATLAB, it takes the lowest number not in use.
  const addFigure = (m = 1, k = 1) => {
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
    const box = el('div', 'alisti__chart');
    const tools = el('div', 'alisti__plot-tools');
    const grid = el('div', 'alisti__figure');
    grid.style.gridTemplateColumns = `repeat(${k}, minmax(0, 1fr))`;
    const details = el('details', 'alisti__data');
    details.append(el('summary', '', s.data));
    const tables = el('div');
    details.append(tables);
    box.append(tools, grid, details);
    panel.append(box);
    panels.append(panel);
    const f = { n, name, rows: m, cols: k, place: 1, axes: new Map(), cells: new Map(), cmap: null, map: null, panel, box, grid, details, tables, W: 0, room: 0 };
    for (const kind of ['svg', 'pdf', 'png', 'jpg']) {
      const b = el('button', 'btn btn--ghost btn--sm', kind.toUpperCase());
      b.type = 'button';
      b.setAttribute('aria-label', fill(s.save_plot, { name, kind: kind.toUpperCase() }));
      b.addEventListener('click', () => save(f, kind));
      tools.append(b);
    }
    // Drawn when the panel is shown and each time its size changes.
    const watch = new ResizeObserver(() => fit(f));
    watch.observe(grid);
    watch.observe(panel);
    details.addEventListener('toggle', () => fit(f));
    figs.set(n, f);
    current = n;
    select(tab);
    tab.scrollIntoView({ block: 'nearest', inline: 'nearest' });
    return f;
  };
  // The cell of axes p, made on first use. Places count along the rows, as in MATLAB.
  const cellOf = (f, p) => {
    if (f.cells.has(p)) return f.cells.get(p);
    const div = el('div', 'alisti__axes');
    div.style.gridRow = String(Math.floor((p - 1) / f.cols) + 1);
    div.style.gridColumn = String(((p - 1) % f.cols) + 1);
    const root = svg('svg', { role: 'img', class: 'alisti__svg', tabindex: '0' });
    const tip = el('div', 'alisti__tip');
    tip.hidden = true;
    div.append(root, tip);
    f.grid.append(div);
    const cell = { div, svg: root, tip };
    f.cells.set(p, cell);
    if (!f.axes.has(p)) f.axes.set(p, newAxes(f.cmap));
    hover({ get series() { return f.axes.get(p).series; }, get legend() { return f.axes.get(p).legend; } }, cell);
    return cell;
  };
  // The panel height left below the tools and the data, split among the rows: each axes 160 px or more, and at most
  // 0.8 of its width.
  const fit = (f, force = false) => {
    const width = f.grid.clientWidth;
    if (!width || f.panel.hidden) return;
    const style = getComputedStyle(f.panel);
    const room = f.panel.clientHeight - parseFloat(style.paddingTop) - parseFloat(style.paddingBottom)
      - (f.box.offsetHeight - f.grid.offsetHeight) + (f.details.open ? f.tables.offsetHeight : 0) - 8;
    if (!force && Math.round(width) === f.W && Math.round(room) === f.room) return;
    f.W = Math.round(width);
    f.room = Math.round(room);
    const gap = 16;
    for (const [p, cell] of f.cells) {
      const W = Math.round(cell.div.clientWidth);
      const each = (room - gap * (f.rows - 1)) / f.rows;
      const H = Math.round(Math.max(f.rows > 1 ? 160 : 200, Math.min(W * 0.8, each)));
      if (cell.hide) cell.hide();
      drawAxes(f.axes.get(p), cell, W, H, f.name);
    }
  };
  const redraw = (f) => {
    for (const p of f.axes.keys()) cellOf(f, p);
    dataTables(f);
    fit(f, true);
  };
  // The current axes, or a new figure with one when there is none.
  const currentAxes = () => {
    let f = figs.get(current);
    if (!f) f = addFigure();
    cellOf(f, f.place);
    return { f, a: f.axes.get(f.place) };
  };
  // A plot, bar or histogram from the engine. Returns the figure, and whether it is new.
  // inner: one of the two plots of bode or margin. Their figure (chart) takes no other plot, unless hold is on.
  const draw = ({ kind, series: all }, inner) => {
    // text writes on the current axes, with hold on or off, as MATLAB. It is not a series.
    if (kind === 'xline' || kind === 'yline') {
      const fresh = !figs.get(current);
      const { f, a } = currentAxes();
      if (a.polar || a.view) say(s.cross_flat, 'alisti__error');
      else a.crosses.push({ d: kind[0], ...all[0] });
      select($(`alisti-plot-${f.n}-tab`));
      redraw(f);
      return { f, fresh };
    }
    if (kind === 'text') {
      const fresh = !figs.get(current);
      const { f, a } = currentAxes();
      a.texts.push(all[0]);
      select($(`alisti-plot-${f.n}-tab`));
      redraw(f);
      return { f, fresh };
    }
    let series = all;
    let f = figs.get(current);
    let a = f && f.axes.get(f.place);
    const fresh = !f || (!holdOn && ((f.rows * f.cols === 1 && a && a.series.length > 0) || (f.chart && !inner)));
    // A new tab takes the place of the figure that MATLAB would draw over, so it keeps its color map.
    if (fresh) { const { cmap = null, map = null } = f || {}; f = addFigure(); Object.assign(f, { cmap, map }); a = undefined; }
    const polar = kind === 'polarplot';
    if (a && holdOn && a.series.length && a.polar !== polar) {
      say(s.polar_mix, 'alisti__error');
      return { f, fresh: false };
    }
    if (!a || !holdOn) {
      a = newAxes(f.cmap);
      a.logx = kind === 'loglog' || kind === 'semilogx';
      a.logy = kind === 'loglog' || kind === 'semilogy';
      // plot3, surf and mesh turn to MATLAB's 3-D view; imagesc puts row 1 at the top.
      if (SOLID.has(kind)) a.view = figure.VIEW3;
      a.reverse = kind === 'imagesc';
      f.axes.set(f.place, a);
    }
    a.polar = polar;
    // An axes takes 9 lines (styled); the others are left out, with a note. imagesc, surf, mesh, contour and contourf
    // take their colors from the map, so they do not count.
    const lines = a.series.filter((v) => v.k >= 0).length;
    if (!SHADED.has(kind) && lines + series.length > MAX_SERIES) {
      say(fill(s.series_skip, { n: MAX_SERIES }), 'alisti__error');
      series = series.slice(0, MAX_SERIES - lines);
    }
    for (const sr of series) {
      // k counts the lines, markers and bars, which take a color and a legend entry; colored series have k = -1.
      const k = SHADED.has(kind) ? -1 : a.series.filter((v) => v.k >= 0).length;
      const add = { ...sr, kind, k, color: k < 0 ? 'var(--color-text)' : sr.spec.color ? LETTERS[sr.spec.color] : COLORS[k % 3] };
      if (k >= 0 && sr.spec && kind !== 'bar' && kind !== 'histogram' && kind !== 'fill') add.spec = styled(sr.spec, k);
      if (sr.clim) a.limits.c = Array.from(sr.clim);
      if (kind === 'imagesc') Object.assign(add, { dx: cellStep(sr.x, sr.cols), dy: cellStep(sr.y, sr.rows) });
      a.series.push(add);
    }
    // A plot after title(...) on an empty axes, with hold off, starts it over, as in MATLAB.
    select($(`alisti-plot-${f.n}-tab`));
    redraw(f);
    return { f, fresh };
  };
  // title, labels, legend, grid, hold, axis, subplot, colorbar, colormap, shading and view.
  const change = (c) => {
    if ('hold' in c) { holdOn = c.hold === 'toggle' ? !holdOn : c.hold; return null; }
    if ('subplot' in c) {
      const [m, k, p] = c.subplot;
      let f = figs.get(current);
      const fresh = !f || f.rows !== m || f.cols !== k || (c.chart ? c.chart === 'new' && !(f.chart && holdOn) : f.chart);
      if (fresh) f = addFigure(m, k);
      if (c.chart) f.chart = true;
      f.place = p;
      select($(`alisti-plot-${f.n}-tab`));
      redraw(f);
      return fresh ? f : null;
    }
    const fresh = !figs.get(current);
    const { f, a } = currentAxes();
    // grid alone switches: a 2-D axes shows the y lines at first, so it turns all on; a 3-D one shows all, so it turns
    // them off.
    if ('grid' in c) {
      const { grid, ...words } = c;
      a.grid = grid === 'toggle' ? (a.view ? a.grid === false : a.grid !== true) : grid;
      Object.assign(a, words);
    }
    else if ('axis' in c) {
      const { x, y, z, ...kept } = a.limits;
      if (['equal', 'square', 'normal'].includes(c.axis)) a.aspect = c.axis;
      else if (c.axis === 'on' || c.axis === 'off') a.off = c.axis === 'off';
      else if (c.axis === 'auto') a.limits = kept;
      else if (c.axis === 'tight') a.limits = { ...kept, x: 'tight', y: 'tight', z: 'tight' };
      else a.limits = { ...a.limits, x: c.axis.slice(0, 2), y: c.axis.slice(2, 4), ...(c.axis.length > 4 && { z: c.axis.slice(4) }) };
    }
    else if ('limits' in c) {
      const [d, v] = c.limits;
      if ((d === 'r' || d === 'theta') && a.series.length && !a.polar) say(s.limits_polar, 'alisti__error');
      else if (v === 'auto') delete a.limits[d];
      else a.limits[d] = v;
    } else if ('colormap' in c) {
      // One map for every axes of the figure, as MATLAB.
      f.cmap = c.colormap && cssMap(c.colormap);
      for (const v of f.axes.values()) v.cmap = f.cmap;
    } else if ('shading' in c) for (const sr of a.series) sr.shading = c.shading;
    else Object.assign(a, c);
    select($(`alisti-plot-${f.n}-tab`));
    redraw(f);
    return fresh ? f : null;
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
    figs.delete(Number(n));
    // As in MATLAB, another open figure becomes the current one.
    if (current === Number(n)) current = figs.size ? Math.max(...figs.keys()) : null;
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

  // clear, done by the worker: clear deletes every variable, clear a b deletes a and b, as MATLAB.
  const cleared = ({ names, missing, all }) => {
    if (all) say(s.clear_all, 'alisti__note');
    if (names.length) say(fill(s.clear_done, { text: names.join(', ') }), 'alisti__note');
    if (missing.length) say(fill(s.clear_missing, { text: missing.join(', ') }), 'alisti__error');
  };

  // Commands of the page have MATLAB's names: clc clears the screen, figure opens a plot, close closes plots,
  // format short and format long set how numbers show, help lists what Alisti does. The worker finds them, with
  // clear, which it runs itself.
  const CLOSE = /^close(\s+all)?$/;
  // figure opens a new, empty figure, as MATLAB. The next plot goes in it.
  const FIGURE = /^figure$/;
  // format short or format long, as MATLAB; format alone goes back to the start, the exact text.
  const FORMAT = /^format(?:\s+(short|long))?$/;
  const pageCommand = (command) => {
    if (command === 'clc') { log.replaceChildren(); open = null; return; }
    if (command === 'help') { help(); return; }
    const f = FORMAT.exec(command);
    if (f) {
      formatShort = f[1] === 'short';
      showMemory();
      return;
    }
    if (FIGURE.test(command)) {
      const fig = addFigure();
      cellOf(fig, 1);
      redraw(fig);
      say(fill(s.plot_done, { n: fig.n }), 'alisti__note');
      return;
    }
    const k = CLOSE.exec(command);
    if (k) closeCommand(Boolean(k[1]));
    // load opens a file, which needs a click or a key: it works from the command line only.
    if (/^load\b/.test(command)) say(s.load_line, 'alisti__note');
  };
  // What one statement gave, from the worker. text: the statement, to tell ans = ... from a value.
  const display = (r, text) => {
    // bode and margin draw two plots.
    if (r.parts) {
      r.parts.forEach((p, k) => display({ ...p, inner: true, quiet: r.quiet || k > 0 }, text));
      return;
    }
    // Plots go to the current axes; title, hold and the others change it. A new tab says where it is.
    if (r.draw || r.figure) {
      const made = r.draw ? draw(r.draw, r.inner) : { f: change(r.figure), fresh: true };
      if (r.figure && 'colormap' in r.figure) figs.get(current).map = r.map || null;
      // plotmf and gensurf give a plot with its labels.
      if (r.draw && r.figure) change(r.figure);
      if (made.f && made.fresh && !r.quiet) say(fill(s.plot_done, { n: made.f.n }), 'alisti__note');
      return;
    }
    // rng(s) gives no value, as in MATLAB, nor does a function with no outputs.
    if (r.none) return;
    // fprintf writes its text as it is. Text with no line break at the end goes on with the next fprintf.
    if (r.print !== undefined) {
      const lines = r.print.split('\n');
      lines.forEach((line, i) => {
        if (i === 0 && open && open === log.lastElementChild) open.textContent += line;
        else if (line || i < lines.length - 1) open = say(line, 'alisti__print');
        if (i < lines.length - 1) open = null;
      });
      return;
    }
    open = null;
    // disp(x): the value without its name; text without quotes.
    if (r.disp !== undefined) {
      const v = matrix.unpack(r.disp);
      if (matrix.isStr(v) && v.list.length === 1) say(v.list[0] ?? '<missing>', 'alisti__print');
      else if (matrix.isStr(v)) say(show(v).replace(/^\n/, ''), 'alisti__result');
      else if (v && v.char) for (let i = 0; i < v.rows; i++) say(String.fromCharCode(...v.data.subarray(i * v.cols, (i + 1) * v.cols)), 'alisti__print');
      else if (show(v) === null) grid('', v);
      else if (!(v && v.data && !v.data.length)) say(show(v), 'alisti__result');
      return;
    }
    const result = (label, value) => {
      const shown = show(value);
      if (shown === null) grid(label, value);
      else say(`${label} ${shown}`, 'alisti__result');
    };
    // [m, i] = max(x): each output, in order.
    if (r.outputs) {
      if (!r.quiet) for (const o of r.outputs) result(`${o.name} =`, matrix.unpack(o.value));
      return;
    }
    // ans = ..., ans(k) = ... and ans.a = ... set ans by name; any other line gives ans as its result.
    if (!r.quiet) result(r.name === 'ans' && !/^\s*ans\s*([({.][^=]*[)}\w])?\s*=(?!=)/.test(text) ? '=' : `${r.name} =`, matrix.unpack(r.value));
  };
  // whos: a table of the variables, with MATLAB's columns. Bytes are those NumPy keeps.
  const whos = (vars) => {
    if (!vars.length) return;
    const rows = [s.whos, ...vars.map((v) => [v.name, v.size, String(v.bytes), v.kind, v.attr || ''])];
    const width = rows[0].map((_, k) => Math.max(...rows.map((r) => r[k].length)));
    say(rows.map((r) => r.map((cell, k) => (k === 2 ? cell.padStart(width[k]) : cell.padEnd(width[k]))).join('   ').trimEnd()).join('\n'), 'alisti__print');
  };
  // save: the file the worker wrote, as a download.
  const savedFile = ({ file, n, missing, text }) => {
    if (missing.length) say(fill(s.clear_missing, { text: missing.join(', ') }), 'alisti__error');
    const url = URL.createObjectURL(new Blob([text], { type: 'text/plain;charset=utf-8' }));
    const a = document.createElement('a');
    a.href = url;
    a.download = file;
    document.body.append(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    say(fill(s.save_done, { n, name: file }), 'alisti__note');
  };
  // An error, with its line in a script. The column counts from the start of the line.
  const failed = (e, job) => {
    const message = Alisti.language.message(e, s.errors);
    say(job && job.script && e.line ? fill(s.run_error, { n: e.line, text: message }) : message, 'alisti__error');
  };

  // ----- the worker: lines and scripts run there, one at a time, in the order they came -----
  // The addresses of alisti/src/, with the version of this build, for the worker to load.
  const scripts = [...document.querySelectorAll('script[src]')].map((x) => x.src).filter((src) => /\/alisti\/src\/\w+\.js/.test(src));
  const stopButton = $('alisti-stop');
  const runButton = $('alisti-run');
  let worker = null;
  const queue = []; // jobs not sent yet: { echo, source, script, ran }
  let job = null; // the job the worker runs
  let shown = null; // the timer that shows Stop
  const start = () => {
    const w = new Worker(root.dataset.worker);
    // Messages of a worker that Stop ended are dropped.
    w.onmessage = ({ data }) => { if (w === worker) receive(data); };
    w.postMessage({ type: 'init', scripts, errors: s.errors });
    worker = w;
  };
  // Stop shows only when a run takes more than a moment, so a quick line does not make it blink.
  const busy = (on) => {
    clearTimeout(shown);
    runButton.disabled = on;
    if (on) shown = setTimeout(() => { stopButton.hidden = false; }, 300);
    else stopButton.hidden = true;
  };
  const next = () => {
    job = queue.shift() || null;
    if (!job) { busy(false); return; }
    busy(true);
    if (job.echo) say(job.echo, 'alisti__echo');
    worker.postMessage({ type: 'run', source: job.source, map: figs.has(current) ? figs.get(current).map : null });
  };
  const submit = (j) => {
    queue.push(j);
    if (!job) next();
  };
  const receive = (data) => {
    if (data.type === 'events') {
      for (const ev of data.events) {
        if (ev.e === 'stmt') display(ev.r, ev.text);
        else if (ev.e === 'cmd') pageCommand(ev.text);
        else if (ev.e === 'clear') cleared(ev);
        else if (ev.e === 'who') { if (ev.vars.length) say(`${s.who}\n${ev.vars.map((v) => v.name).join('  ')}`, 'alisti__print'); }
        else if (ev.e === 'whos') whos(ev.vars);
        else if (ev.e === 'save') savedFile(ev);
        else if (ev.e === 'error') failed(ev, job);
      }
      if (data.memory) {
        const live = (v) => ({ ...v, live: matrix.unpack(v.value), ...(v.parts && { parts: v.parts.map(live) }) });
        mem = { ...data.memory, vars: data.memory.vars.map(live) };
        showMemory(data.changed);
      }
      // The log keeps its last 2000 lines, so a long loop that prints does not slow the page.
      while (log.childElementCount > 2000) log.firstElementChild.remove();
      log.scrollTop = log.scrollHeight;
    } else if (data.type === 'done') {
      if (job && job.script && data.ok) say(fill(s.run_done, { n: job.ran, name: job.script }), 'alisti__note');
      log.scrollTop = log.scrollHeight;
      next();
    }
  };
  // Stop ends the worker and starts a new one with the variables it had at its last message, at most 100 ms old.
  // Lines waiting to run are dropped.
  const stop = () => {
    if (!job) return;
    worker.terminate();
    queue.length = 0;
    job = null;
    busy(false);
    open = null;
    say(s.stopped, 'alisti__error');
    start();
    if (mem.vars.length) worker.postMessage({ type: 'restore', vars: mem.vars.map((v) => [v.name, v.value]) });
    log.scrollTop = log.scrollHeight;
    input.focus({ preventScroll: true });
  };
  stopButton.addEventListener('click', stop);
  start();
  // A line from the command line, echoed when it starts. clc is not echoed, since it clears the screen.
  const run = (text) => {
    submit({ echo: syntax.uncomment(text).trim().replace(/;$/, '') === 'clc' ? null : `› ${text}`, source: text, script: null });
  };

  form.addEventListener('submit', (e) => {
    e.preventDefault();
    const text = input.value;
    if (!text.trim()) return;
    if (history[history.length - 1] !== text) history.push(text);
    keepHistory();
    back = history.length;
    input.value = '';
    // load opens a file now, while the key press allows it, then runs it as a script.
    if (LOAD.test(text)) {
      say(`› ${text}`, 'alisti__echo');
      loadInput.click();
      return;
    }
    run(text);
  });
  // The lines of a script with something to run.
  const codeLines = (text) => syntax.lines(text).list.reduce((n, l) => n + l.code, 0);
  const LOAD = /^\s*load(\s+\S+)?\s*;?\s*$/;
  const loadInput = Object.assign(document.createElement('input'), { type: 'file', accept: '.alt,text/plain', hidden: true });
  document.body.append(loadInput);
  loadInput.addEventListener('change', async () => {
    const file = loadInput.files[0];
    loadInput.value = '';
    const text = file && file.size <= 8 * 1024 * 1024 ? await file.text().catch(() => null) : null;
    if (!file) return;
    if (text === null || text.includes('\0')) { say(fill(s.open_error, { name: file.name }), 'alisti__error'); return; }
    submit({ echo: null, source: text, script: file.name, ran: codeLines(text) });
  });
  // Tab completes a name: a variable, a function or a command. With several, it goes as far as they agree, then
  // lists them. With nothing to complete, Tab moves on, as usual.
  const COMMANDS = ['clc', 'clear', 'close', 'figure', 'format', 'help', 'load', 'save', 'who', 'whos'];
  const allNames = () => {
    const E = Alisti.engine;
    const tables = [Alisti.functions.functions, Alisti.functions.constants, E.SPECIAL, E.DATA, E.TEXT, E.FIGURE, E.LOGIC, E.NUMERIC, E.COMPLEX, E.ARRAY, E.BITS, E.CELLS, E.STRINGS, E.FUZZY, E.NUMBERS, E.SOLVE, E.INTERP, E.SETS, E.LANGUAGE, E.STATS, E.SIGNAL, E.CONTROL, E.OPTIM, E.PATTERN];
    return [...new Set([...mem.vars.map((v) => v.name), ...tables.flatMap(Object.keys), ...E.KEYWORDS, ...COMMANDS])].sort();
  };
  const complete = (e) => {
    const at = input.selectionStart;
    if (at !== input.selectionEnd) return;
    const m = /[A-Za-z_][A-Za-z0-9_]*$/.exec(input.value.slice(0, at));
    if (!m) return;
    const found = allNames().filter((n) => n.startsWith(m[0]));
    if (!found.length) return;
    e.preventDefault();
    let common = found[0];
    for (const n of found) while (!n.startsWith(common)) common = common.slice(0, -1);
    if (common.length > m[0].length) {
      input.setRangeText(common.slice(m[0].length), at, at, 'end');
    } else if (found.length > 1) {
      say(found.slice(0, 40).join('  ') + (found.length > 40 ? '  …' : ''), 'alisti__note');
      log.scrollTop = log.scrollHeight;
    }
  };
  input.addEventListener('keydown', (e) => {
    if (e.key === 'Tab' && !e.shiftKey && !e.ctrlKey && !e.altKey && !e.metaKey) { complete(e); return; }
    // Ctrl+C stops a run, as in MATLAB, when no text is selected to copy.
    if (e.key === 'c' && e.ctrlKey && job && input.selectionStart === input.selectionEnd && !String(window.getSelection())) {
      e.preventDefault();
      stop();
      return;
    }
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

  // ----- doc tab: the syntax and every function, each example with a Run button -----
  const docSearch = $('alisti-doc-search');
  const docPanel = $('alisti-doc');
  const entries = [...docPanel.querySelectorAll('.alisti__doc-entry')];
  // Every word typed must be somewhere in the entry: its name, call forms or text.
  docSearch.addEventListener('input', () => {
    const words = docSearch.value.toLowerCase().split(/\s+/).filter(Boolean);
    let found = 0;
    for (const e of entries) {
      const on = words.every((w) => e.dataset.search.includes(w));
      e.hidden = !on;
      found += on;
    }
    for (const sec of docPanel.querySelectorAll('.alisti__doc-section')) sec.hidden = !sec.querySelector('.alisti__doc-entry:not([hidden])');
    $('alisti-doc-none').hidden = found > 0;
  });
  // The section links scroll the panel, and leave the address alone: #code= links use it.
  docPanel.querySelector('.alisti__doc-nav').addEventListener('click', (e) => {
    const a = e.target.closest('a');
    if (!a) return;
    e.preventDefault();
    const target = $(a.getAttribute('href').slice(1));
    target.scrollIntoView({ block: 'start', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
    target.querySelector('h2').setAttribute('tabindex', '-1');
    target.querySelector('h2').focus({ preventScroll: true });
  });
  // Run: a line goes through the command line, as if typed, so it joins the history. A block of lines runs as a
  // script. On a phone the command line is above the tabs, so it comes into view.
  docPanel.addEventListener('click', (e) => {
    const button = e.target.closest('.alisti__doc-run');
    if (!button) return;
    const text = button.dataset.code;
    if (!text.includes('\n')) {
      input.value = text;
      form.requestSubmit();
    } else {
      say(text.split('\n').map((l) => `› ${l}`).join('\n'), 'alisti__echo');
      submit({ echo: null, source: text, script: null });
    }
    if (matchMedia('(max-width: 599.98px)').matches) form.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
  });

  // ----- editor tab: a script runs line by line, as if typed in the command line -----
  const code = $('alisti-code');
  const gutter = $('alisti-gutter');
  const fileTabs = $('alisti-files');
  const codeLabel = code.getAttribute('aria-label');
  const examples = $('alisti-examples');
  const areas = $('alisti-area');
  const exampleList = JSON.parse($('alisti-example-list').textContent);
  const fileInput = $('alisti-file');
  const SCRIPT_KEY = 'alisti-script';
  const FILE_MAX = 1024 * 1024;
  // The open files: name, text, the text as last opened or saved, and where the view was scrolled.
  const FILES_MAX = 12;
  const files = [{ name: 'script.alt', text: '', clean: '', top: 0 }];
  let active = 0;
  let rows = 0;
  const numbers = () => {
    const n = code.value.split('\n').length;
    if (n !== rows) { rows = n; gutter.textContent = Array.from({ length: n }, (_, i) => i + 1).join('\n'); }
    gutter.scrollTop = code.scrollTop;
  };
  const keepScript = () => {
    files[active].text = code.value;
    const kept = { files: files.map((f) => ({ name: f.name, code: f.text, clean: f.text === f.clean })), active };
    try { localStorage.setItem(SCRIPT_KEY, JSON.stringify(kept)); } catch { /* private mode, or full */ }
  };
  const dirty = (f) => f.text !== f.clean && f.text.trim() !== '';
  const drawFiles = () => {
    fileTabs.replaceChildren(...files.map((f, i) => {
      const tab = el('button', 'alisti__tab');
      tab.type = 'button';
      tab.setAttribute('role', 'tab');
      tab.setAttribute('aria-selected', String(i === active));
      tab.setAttribute('aria-controls', 'alisti-code');
      tab.tabIndex = i === active ? 0 : -1;
      tab.dataset.file = String(i);
      tab.append(el('span', '', f.name));
      if (dirty(f)) tab.append(el('span', 'alisti__dirty', '•'));
      const close = el('span', 'alisti__close', '×');
      close.setAttribute('aria-hidden', 'true');
      close.title = fill(s.close, { name: f.name });
      tab.append(close);
      return tab;
    }));
    code.setAttribute('aria-label', `${codeLabel}: ${files[active].name}`);
  };
  const showFile = (i, focus = false) => {
    files[active].text = code.value;
    files[active].top = code.scrollTop;
    active = i;
    code.value = files[i].text;
    numbers();
    highlight();
    code.scrollTop = files[i].top;
    drawFiles();
    keepScript();
    if (focus) fileTabs.children[i].focus();
    fileTabs.children[i].scrollIntoView({ block: 'nearest', inline: 'nearest' });
  };
  // A new name in the list: script.alt, script2.alt...
  const freeName = (name) => {
    const [, stem, ext] = /^(.*?)(\.alt)?$/i.exec(name);
    let out = name;
    for (let k = 2; files.some((f) => f.name === out); k++) out = `${stem}${k}${ext || '.alt'}`;
    return out;
  };
  // A file that comes in opens in its own tab, or in the current one when that is empty and untouched.
  const load = (name, text) => {
    const same = files.findIndex((f) => f.name === name && f.text === text);
    if (same >= 0) { showFile(same); return true; }
    files[active].text = code.value;
    const blank = !files[active].text.trim() && files[active].clean === '';
    if (!blank && files.length >= FILES_MAX) { say(fill(s.files_max, { n: FILES_MAX }), 'alisti__error'); return false; }
    if (blank) {
      files[active] = { name: name === files[active].name ? name : freeName(name), text, clean: text, top: 0 };
      // showFile keeps the text area in the current file first, so the text area must hold the new text.
      code.value = text;
    } else files.push({ name: freeName(name), text, clean: text, top: 0 });
    showFile(blank ? active : files.length - 1);
    return true;
  };
  const closeFile = (i, focus = false) => {
    files[active].text = code.value;
    if (dirty(files[i]) && !window.confirm(fill(s.close_file, { name: files[i].name }))) return;
    files.splice(i, 1);
    if (!files.length) files.push({ name: 'script.alt', text: '', clean: '', top: 0 });
    active = Math.min(i <= active && active > 0 ? active - 1 : active, files.length - 1);
    code.value = files[active].text;
    showFile(active, focus);
  };
  fileTabs.addEventListener('click', (e) => {
    const tab = e.target.closest('[role="tab"]');
    if (!tab) return;
    const i = Number(tab.dataset.file);
    if (e.target.closest('.alisti__close')) closeFile(i);
    else if (i !== active) showFile(i);
  });
  // Arrow keys move between files, Home and End go to the ends, Delete closes one.
  fileTabs.addEventListener('keydown', (e) => {
    const n = files.length;
    const to = { ArrowLeft: active - 1, ArrowRight: active + 1, Home: 0, End: n - 1 }[e.key];
    if (to !== undefined) { e.preventDefault(); showFile((to + n) % n, true); }
    else if (e.key === 'Delete') { e.preventDefault(); closeFile(active, true); }
  });
  $('alisti-new').addEventListener('click', () => {
    if (files.length >= FILES_MAX) { say(fill(s.files_max, { n: FILES_MAX }), 'alisti__error'); return; }
    files[active].text = code.value;
    files.push({ name: freeName('script.alt'), text: '', clean: '', top: 0 });
    showFile(files.length - 1);
    code.focus();
  });

  // The whole script goes to the worker, which parses it before it runs, as MATLAB.
  const runScript = () => {
    const ran = codeLines(code.value);
    if (!ran && !syntax.lines(code.value).open) { say(s.run_empty, 'alisti__note'); return; }
    const fileName = files[active].name;
    submit({ echo: `› ${fill(s.run_line, { name: fileName })}`, source: code.value, script: fileName, ran });
  };
  $('alisti-run').addEventListener('click', runScript);
  code.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) { e.preventDefault(); if (!job) runScript(); }
  });
  // Syntax colors: keywords, text in quotes and comments, on a copy of the text under the text area.
  const hl = $('alisti-hl');
  const KEYWORD = /\b(if|elseif|else|end|for|while|break|continue|function|return|switch|case|otherwise|try|catch)\b/g;
  const esc = (x) => x.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  const span = (kind, x) => `<span class="alisti__hl-${kind}">${esc(x)}</span>`;
  const paint = (line) => {
    const body = line.slice(0, syntax.code(line).end);
    const inside = syntax.quoted(body);
    let html = '';
    let i = 0;
    while (i < body.length) {
      let j = i;
      while (j < body.length && Boolean(inside[j]) === Boolean(inside[i])) j++;
      const piece = body.slice(i, j);
      html += inside[i] ? span('s', piece) : esc(piece).replace(KEYWORD, '<span class="alisti__hl-k">$1</span>');
      i = j;
    }
    return html + (body.length < line.length ? span('c', line.slice(body.length)) : '');
  };
  const highlight = () => {
    // The lines from %{ to %} are comments; they can hold other such blocks.
    let depth = 0;
    const one = (line) => {
      const mark = line.trim();
      if (mark === '%{') depth++;
      else if (!depth) return paint(line);
      else if (mark === '%}') depth--;
      return span('c', line);
    };
    hl.innerHTML = `${code.value.split('\n').map(one).join('\n')}\n`;
    hl.scrollTop = code.scrollTop;
    hl.scrollLeft = code.scrollLeft;
  };
  code.addEventListener('input', () => {
    const was = dirty(files[active]);
    numbers();
    keepScript();
    highlight();
    if (dirty(files[active]) !== was) drawFiles();
  });
  code.addEventListener('scroll', () => {
    gutter.scrollTop = code.scrollTop;
    hl.scrollTop = code.scrollTop;
    hl.scrollLeft = code.scrollLeft;
  });

  // Share: a link with the script in its address, after #code=, so no server keeps it. The page opens it in the
  // Editor.
  const b64 = (text) => {
    const bytes = new TextEncoder().encode(text);
    let bin = '';
    for (let i = 0; i < bytes.length; i += 8192) bin += String.fromCharCode(...bytes.subarray(i, i + 8192));
    return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  };
  const unb64 = (code64) => {
    const bin = atob(code64.replace(/-/g, '+').replace(/_/g, '/'));
    return new TextDecoder('utf-8', { fatal: true }).decode(Uint8Array.from(bin, (ch) => ch.charCodeAt(0)));
  };
  $('alisti-share').addEventListener('click', async () => {
    if (!code.value.trim()) { say(s.run_empty, 'alisti__note'); return; }
    const url = `${location.origin}${location.pathname}#code=${b64(code.value)}`;
    window.history.replaceState(null, '', url);
    try {
      await navigator.clipboard.writeText(url);
      say(s.share_done, 'alisti__note');
    } catch {
      say(s.share_bar, 'alisti__note');
    }
    log.scrollTop = log.scrollHeight;
  });

  // The example menu: an area first, then the scripts of that area in a second list.
  areas.addEventListener('change', () => {
    const g = exampleList[Number(areas.value)];
    examples.hidden = !g;
    if (!g) return;
    const first = new Option(examples.dataset.pick, '');
    examples.replaceChildren(first, ...g.list.map((e) => new Option(e.name, `${g.dir}/${e.file}`)));
    examples.focus();
  });
  examples.addEventListener('change', async () => {
    const file = examples.value;
    examples.value = '';
    if (!file) return;
    try {
      const r = await fetch(`${examples.dataset.base}${file}.alt`);
      if (!r.ok) throw new Error(r.status);
      load(`${file.split('/').pop()}.alt`, await r.text());
    } catch {
      say(s.example_error, 'alisti__error');
    }
  });
  $('alisti-open').addEventListener('click', () => fileInput.click());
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
    a.download = files[active].name;
    document.body.append(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    files[active].clean = code.value;
    drawFiles();
  });
  // The last script comes back after a reload. It stays in this browser only.
  try {
    const last = JSON.parse(localStorage.getItem(SCRIPT_KEY));
    // Before the tabs, one script was kept as { name, code }.
    const kept = last && Array.isArray(last.files) ? last.files : last && typeof last.code === 'string' ? [last] : [];
    const good = kept.filter((f) => f && typeof f.code === 'string' && typeof f.name === 'string').slice(0, FILES_MAX);
    if (good.length) {
      files.splice(0, files.length, ...good.map((f) => ({ name: f.name, text: f.code, clean: f.clean === false ? '' : f.code, top: 0 })));
      active = Math.min(Math.max(0, Number(last.active) || 0), files.length - 1);
    }
  } catch { /* nothing kept */ }
  code.value = files[active].text;
  drawFiles();
  // A shared link opens its script in a new file of the Editor.
  let shared = false;
  if (location.hash.startsWith('#code=')) {
    let text = null;
    try { text = unb64(location.hash.slice(6)); } catch { say(s.share_bad, 'alisti__error'); }
    if (text !== null && load('shared.alt', text)) {
      shared = true;
      say(s.share_loaded, 'alisti__note');
    }
  }
  numbers();
  highlight();

  select(shared ? $('alisti-tab-editor') : tabs()[0]);
  showMemory();
})();
