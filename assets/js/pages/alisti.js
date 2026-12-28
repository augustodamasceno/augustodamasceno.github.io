/*
  Alisti Command Line

  Copyright (c) 2026, Augusto Damasceno.
  All rights reserved.

  SPDX-License-Identifier: BSD-2-Clause
*/
/* Alisti command line, workspace memory, plots and script editor. Lines and scripts run in a Web Worker
   (alisti-worker.js), with alisti/src/program.js and engine.js, so Stop can end a long loop. Memory,
   the editor, the doc and each plot are panels: tabs in groups that alisti-screen.js draws from the layout
   (alisti/src/layout.js). The Screen menu shows, hides and arranges them. */
(() => {
  const { $, s, fill } = App;
  const { literal, figure, syntax, matrix } = Alisti;
  // format short: MATLAB's 4 decimals (text.js short). format long, and at the start: the exact shortest text.
  let formatShort = false;
  const num = (x) => (formatShort ? Alisti.text.short(x) : literal.format(x));
  const root = $('alisti');
  const consoleBox = $('alisti-cmd');
  const log = $('alisti-log');
  const form = $('alisti-form');
  const input = $('alisti-input');
  const L = Alisti.layout;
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
  let draft = ''; // the line being typed when ArrowUp went into the history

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
      const rows = Array.from({ length: x.rows }, (_, i) => `'${matrix.letters(x.data.subarray(i * x.cols, small ? i * x.cols + Math.min(x.cols, 24) : (i + 1) * x.cols))}'`);
      if (!x.rows) return "''";
      if (small && rows.join('').length > 24) return `${rows[0].slice(0, 20)}…'`;
      return small ? rows.join(' ') : rows.length > 1 ? rows.map((row) => `\n  ${row}`).join('') : rows[0];
    }
    // Single and integer values as other numbers: a single by the shortest text that gives it back, an integer whole.
    if (matrix.isTyped(x)) return numbersText(x, x.list, typedText(x), small);
    if (!x.data.length) return x.rows || x.cols ? `[] (${x.rows}×${x.cols})` : '[]';
    // A single logical value shows as its 0 or 1, as a number does.
    if (x.logical && x.data.length === 1) return num(x.data[0]);
    // A complex number as a + bi, as MATLAB shows it. Values of a complex row are apart by commas.
    const complex = matrix.isComplex(x);
    const at = (k) => (complex ? Alisti.text.complexText(x.data[k], x.imag[k], num) : num(x.data[k]));
    return numbersText(x, x.data, at, small, complex);
  };
  // The text of place k of a single or integer array: every digit of an integer, and of a single the few that give it back.
  const typedText = (x) => {
    const one = x.kind !== 'single' ? String : (v) => (formatShort ? Alisti.text.short(v) : literal.format(Alisti.types.shortest(v)));
    return (k) => one(x.list[k]);
  };
  // The numbers of x, whose place k has the text at(k), on one line, or null for a matrix that needs a grid.
  const numbersText = (x, data, at, small, complex = false) => {
    if (!data.length) return x.rows || x.cols ? `[] (${x.rows}×${x.cols})` : '[]';
    const sep = complex ? ', ' : ' ';
    if (data.length === 1) return at(0);
    if (x.rows > 1) {
      if (!small) return null;
      if (data.length > (complex ? 2 : 4)) return fill(s.dims, { rows: x.rows, cols: x.cols });
      const rows = Array.from({ length: x.rows }, (_, i) => Array.from({ length: x.cols }, (_, j) => at(i * x.cols + j)).join(sep));
      return `[${rows.join('; ')}]`;
    }
    const all = Array.from(data, (_, k) => at(k));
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
        const value = () => (matrix.isTyped(x) ? typedText(x)(k) : matrix.isComplex(x) ? Alisti.text.complexText(x.data[k], x.imag[k], num) : num(matrix.get(x, i, j)));
        const text = i < 0 ? (j < 0 ? '⋱' : '⋮') : j < 0 ? '…' : value();
        tr.append(el('td', '', text));
      }
      table.append(tr);
    }
    box.append(el('p', '', label), table);
    log.append(box);
    if (x.rows > GRID_ROWS || x.cols > GRID_COLS) say(fill(s.values_dims, { rows: x.rows, cols: x.cols, n: x.rows * x.cols }), 'alisti__note');
  };

  // ----- panels: the command line, Memory, Editor, Doc, then Plot 1, Plot 2... -----
  // The open figures by number and the current one, as MATLAB's gcf. hold is kept by each axes, as MATLAB.
  const figs = new Map();
  let current = null;
  // The figures in the order they became the current one, the last at the end. When the current one closes, the one
  // before it takes its place, as in MATLAB.
  const order = [];
  const turnTo = (n) => {
    // again: figure(n) asked for this figure, so the next plot is drawn in it. Another figure ends that.
    if (n !== current && figs.has(current)) figs.get(current).again = false;
    const at = order.indexOf(n);
    if (at >= 0) order.splice(at, 1);
    order.push(n);
    current = n;
  };
  // Where each panel is stays in this browser.
  const LAYOUT_KEY = 'alisti-layout';
  const screen = AlistiScreen.create({
    root,
    dock: $('alisti-dock'),
    pool: $('alisti-pool'),
    texts: s,
    saved: (() => { try { return JSON.parse(localStorage.getItem(LAYOUT_KEY)); } catch { return null; } })(),
    // A figure tab chosen by hand becomes the current figure, as in MATLAB.
    onSelect: (key) => { if (L.isPlot(key) && figs.has(L.plotN(key))) turnTo(L.plotN(key)); },
    onClose: (key, focus) => closePlot(L.plotN(key), focus),
    onChange: (state) => { try { localStorage.setItem(LAYOUT_KEY, JSON.stringify(state)); } catch { /* private mode */ } },
  });
  AlistiScreen.menu(screen);
  const showPlot = (f) => screen.show(L.plotKey(f.n));
  // What a run writes goes to the command line, so it comes to the front, unless it shares its tabs with the panel
  // the run came from. A command line that the user hid stays hidden, until an error has to be read (failed).
  const showLog = (from) => { if (screen.has('cmd') && !screen.inFront('cmd') && !screen.together('cmd', from)) screen.show('cmd'); };

  // ----- memory tab -----
  const hex = (n, width) => n.toString(16).padStart(width, '0');
  // changed: the name, or the names, that the last line set.
  const showMemory = (changed) => {
    const vars = mem.vars;
    const isNew = (name) => (Array.isArray(changed) ? changed.includes(name) : name === changed);
    // What a cell or a struct holds comes under it, each value with its own address.
    const kindOf = (v) => (v.char ? ` ${s.char}` : v.string ? ` ${s.string}` : v.logical ? ` ${s.logical}` : v.complex ? ` ${s.complex}`
      : v.kind ? ` ${v.kind}` : v.cell ? ` ${s.cell}` : v.struct ? ` ${matrix.objectOf(v.live) || s.struct}` : '');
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
  // opens a new tab, unless the current one is empty. subplot with another grid opens a new tab too, unless nothing
  // is drawn on the current one, which then takes the new grid.
  // Series colors were checked for color vision deficiency on the dark surface, in this order. An axes takes 9 lines:
  // the 3 colors, then the 3 colors dashed, then dashed with circles (decision 47). MATLAB's color letters pick from
  // them; k and w take the text colors.
  const COLORS = ['var(--chart-1)', 'var(--chart-2)', 'var(--chart-3)'];
  const LETTERS = {
    b: COLORS[0], c: COLORS[0], g: COLORS[1], r: COLORS[2], m: COLORS[2], y: COLORS[2],
    k: 'var(--color-text-muted)', w: 'var(--color-text)',
  };
  // A color from the engine: one of the letters, or a code such as #ff8800.
  const inkOf = (c) => (c[0] === '#' ? c : LETTERS[c]);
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
  const SOLID = new Set(['plot3', 'scatter3', 'surf', 'mesh']);
  const BARS = new Set(['bar', 'barh', 'histogram']);
  // With 3 colors, the bars of the first 3 series are solid, those of the next 3 are hollow, and the last ones have stripes.
  // A color of their own keeps them solid. The face is mixed when the axes is drawn.
  const barLook = (sr) => (sr.k < 3 || (sr.spec && sr.spec.color) ? 0 : sr.k < 6 ? 1 : 2);
  const mixFaces = (root, a) => {
    for (const sr of a.series) {
      if (FACED.has(sr.kind)) sr.face = mixed(root, sr.color, 0.35);
      else if (BARS.has(sr.kind) && barLook(sr)) sr.face = mixed(root, sr.color, barLook(sr) === 1 ? 0.3 : 0.12);
    }
  };
  // Lines at 45 degrees, 5 px apart, cut at the sides of each box [left, right, top, bottom].
  const stripes = (boxes) => {
    let d = '';
    for (const [l, r, t, b] of boxes) {
      for (let c = Math.ceil((l + t) / 5) * 5; c < r + b; c += 5) {
        const [x0, x1] = [Math.max(l, c - b), Math.min(r, c - t)];
        if (x1 > x0) d += `M${x0.toFixed(1)} ${(c - x0).toFixed(1)}L${x1.toFixed(1)} ${(c - x1).toFixed(1)}`;
      }
    }
    return d;
  };
  // The two sides of a bar, from a to b on the screen, with 1 px of room at each one. An outline takes half its width more, so
  // all look as wide. A thin bar keeps 1 px or more.
  const sidesOf = (sr, a, b) => {
    const room = Math.min(barLook(sr) && sr.face ? 1.75 : 1, Math.max(0, (b - a - 1) / 2));
    return [a + room, b - room];
  };
  // The bars of a series: d is their outline and boxes their places.
  const barMarks = (sr, d, boxes) => {
    if (!barLook(sr) || !sr.face) return [svg('path', { d, class: 'alisti__bar', fill: sr.color })];
    const out = [svg('path', { d, class: 'alisti__fill', fill: sr.face, stroke: sr.color })];
    if (barLook(sr) === 2) out.push(svg('path', { d: stripes(boxes), class: 'alisti__stripe', stroke: sr.color }));
    return out;
  };
  // A series colored by its values: those above, and patch with a value for each face.
  const shaded = (sr) => SHADED.has(sr.kind) || (sr.kind === 'patch' && Boolean(sr.c));
  // The line of each plot on one side of yyaxis, in turn.
  const TURNS = ['-', '--', ':', '-.'];
  // The size of a text in px: 'FontSize' is in points, 3 of them in 4 px. Then its style, and the room of a title and of a label.
  const sizeOf = (st, usual) => (st && st.size ? (st.size * 4) / 3 : usual);
  const worded = (st, color) => {
    const css = [];
    if (st && st.size) css.push(`font-size: ${sizeOf(st).toFixed(2)}px`);
    if (st && st.weight) css.push(`font-weight: ${st.weight}`);
    if ((st && st.color) || color) css.push(`fill: ${st && st.color ? inkOf(st.color) : color}`);
    return css.length ? { style: css.join('; ') } : {};
  };
  // A text may have more than one line, as title({'a', 'b'}) gives. Lines are 1.25 sizes apart.
  const linesOf = (value) => String(value).split('\n');
  const inOne = (value) => linesOf(value).join(' ');
  const moreLines = (value, size) => Math.ceil((linesOf(value).length - 1) * size * 1.25);
  const headRoom = (a) => (a.title ? Math.max(26, Math.ceil(sizeOf(a.titleStyle, 14) * 1.25 + 8)) + moreLines(a.title, sizeOf(a.titleStyle, 14)) : 0);
  const labelRoom = (value, st) => (value ? Math.max(22, Math.ceil(sizeOf(st, 12) * 1.2 + 7)) + moreLines(value, sizeOf(st, 12)) : 0);
  // Shapes with a face, drawn under the lines.
  const FACED = new Set(['fill', 'area', 'patch']);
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
  // Writes a text at x, y, with a text element for each line, so every export keeps the lines. at says which line stands at
  // y: 0 the first, 1 the last and 0.5 the middle. up is for a text that reads from the foot to the top.
  const written = (to, value, attrs, size, at = 0, up = false) => {
    const lines = linesOf(value);
    lines.forEach((line, i) => {
      const off = (i - at * (lines.length - 1)) * size * 1.25;
      const [x, y] = [up ? Number(attrs.x) + off : attrs.x, up || !off ? attrs.y : (Number(attrs.y) + off).toFixed(1)];
      const t = svg('text', { ...attrs, x, y, ...(up && { transform: `rotate(-90 ${x} ${y})` }) });
      t.textContent = line;
      to.append(t);
    });
  };
  // Marker shapes as path data around (x, y): about 9 px across, as MATLAB's marker letters. k makes them larger.
  const near = (v) => Math.round(v * 100) / 100;
  const star = (x, y, points, outer, inner) => {
    let d = '';
    for (let k = 0; k < points * 2; k++) {
      const r = k % 2 ? inner : outer;
      const t = (Math.PI * k) / points - Math.PI / 2;
      d += `${k ? 'L' : 'M'}${(x + r * Math.cos(t)).toFixed(1)} ${(y + r * Math.sin(t)).toFixed(1)}`;
    }
    return `${d}Z`;
  };
  const ring = (x, y, r) => `M${near(x - r)} ${y}a${r} ${r} 0 1 0 ${near(2 * r)} 0a${r} ${r} 0 1 0 ${near(-2 * r)} 0`;
  const joined = (x, y, k, list) => list.map(([u, v], i) => `${i ? 'L' : 'M'}${near(x + u * k)} ${near(y + v * k)}`).join('');
  const MARKS = {
    o: (x, y, k = 1) => ring(x, y, near(4.5 * k)),
    '.': (x, y, k = 1) => ring(x, y, near(4 * k)),
    '+': (x, y, k = 1) => `M${near(x - 5 * k)} ${y}H${near(x + 5 * k)}M${x} ${near(y - 5 * k)}V${near(y + 5 * k)}`,
    x: (x, y, k = 1) => `${joined(x, y, k, [[-4, -4], [4, 4]])}${joined(x, y, k, [[-4, 4], [4, -4]])}`,
    '*': (x, y, k = 1) => `${MARKS['+'](x, y, k)}${MARKS.x(x, y, k)}`,
    s: (x, y, k = 1) => `${joined(x, y, k, [[-4, -4], [4, -4], [4, 4], [-4, 4]])}Z`,
    d: (x, y, k = 1) => `${joined(x, y, k, [[0, -5.5], [5.5, 0], [0, 5.5], [-5.5, 0]])}Z`,
    '^': (x, y, k = 1) => `${joined(x, y, k, [[0, -5], [5, 4], [-5, 4]])}Z`,
    v: (x, y, k = 1) => `${joined(x, y, k, [[0, 5], [5, -4], [-5, -4]])}Z`,
    '>': (x, y, k = 1) => `${joined(x, y, k, [[5, 0], [-4, -5], [-4, 5]])}Z`,
    '<': (x, y, k = 1) => `${joined(x, y, k, [[-5, 0], [4, -5], [4, 5]])}Z`,
    p: (x, y, k = 1) => star(x, y, 5, 6 * k, 2.5 * k),
    h: (x, y, k = 1) => star(x, y, 6, 6 * k, 3 * k),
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
  // The same for a bar of barh, from y0 to y1, with the round corners at its far end. A stacked bar has none.
  const barAcross = (y0, y1, base, end) => {
    const h = y1 - y0;
    const w = Math.abs(end - base);
    if (!(w > 0) || !(h > 0)) return '';
    const r = Math.min(4, h / 2, w);
    const s = end > base ? 1 : -1;
    const f = (v) => v.toFixed(1);
    return `M${f(base)} ${f(y0)}H${f(end - s * r)}Q${f(end)} ${f(y0)} ${f(end)} ${f(y0 + r)}V${f(y1 - r)}Q${f(end)} ${f(y1)} ${f(end - s * r)} ${f(y1)}H${f(base)}Z`;
  };
  const block = (x0, x1, y0, y1) => (x1 > x0 && y1 !== y0 ? `M${x0.toFixed(1)} ${y0.toFixed(1)}H${x1.toFixed(1)}V${y1.toFixed(1)}H${x0.toFixed(1)}Z` : '');
  // The smallest and the largest of a list, in a loop: Math.min(...list) overflows the stack of JavaScript past about
  // 125,000 values.
  const lowHigh = (list) => {
    let lo = Infinity;
    let hi = -Infinity;
    for (const v of list) { if (v < lo) lo = v; if (v > hi) hi = v; }
    return [lo, hi];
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
    // Near a pole fplot shows the middle of its values, over the whole interval.
    if (sr.room) { const xs = sr.x.filter(Number.isFinite); return { x: [xs[0], xs[xs.length - 1]] }; }
    if (sr.kind === 'boxplot') {
      const v = [...sr.low, ...sr.high, ...sr.outy].filter(Number.isFinite);
      return { x: [0.5, sr.x.length + 0.5], ...(v.length && { y: lowHigh(v) }) };
    }
    // barh has its places on y and its values on x.
    const lying = sr.kind === 'barh';
    if (!lying && sr.kind !== 'bar') return null;
    const xs = lying ? sr.y : sr.x;
    let gap = Infinity;
    for (let i = 1; i < xs.length; i++) gap = Math.min(gap, xs[i] - xs[i - 1]);
    // The bars of a group share 0.8 of the step. The width that bar(x, y, width) gives, 0.8 when there is none, makes
    // each bar wider or narrower around the middle of its share.
    const all = (Number.isFinite(gap) ? gap : 1) * 0.8;
    const [k, n] = sr.group || [0, 1];
    const mid = -all / 2 + ((k + 0.5) * all) / n;
    const half = ((all / n) * ((sr.wide ?? 0.8) / 0.8)) / 2;
    sr.from = mid - half;
    sr.to = mid + half;
    const reach = Math.max(all / 2, Math.abs(sr.from), Math.abs(sr.to));
    const side = [xs[0] - reach, xs[xs.length - 1] + reach];
    const feet = (sr.foot ? Array.from(sr.foot) : []).filter(Number.isFinite);
    const long = lowHigh(feet);
    return lying ? { x: long, y: side } : { x: side, y: long };
  };

  // The y axis on the right, which yyaxis adds.
  const newSide = () => ({ logy: false, ylabel: '', ylabelStyle: undefined, limits: {}, ticks: {}, names: {} });
  const newAxes = (cmap = null) => ({
    series: [], logx: false, logy: false, title: '', xlabel: '', ylabel: '', zlabel: '', legend: undefined, grid: 'default',
    limits: {}, texts: [], crosses: [], off: false, view: null, colorbar: false, reverse: false, aspect: 'normal',
    polar: false, cmap, pie: false, logz: false, ticks: {}, names: {}, yy: false, side: 'left', right: newSide(), hold: false,
  });
  const nameOf = (sr, k, a) => (Array.isArray(a.legend) && k < a.legend.length ? a.legend[k] : sr.name || fill(s.line, { n: k + 1 }));
  // The attributes of a line of series sr. 'LineWidth' of 0.5, MATLAB's default, is the usual 2 px, and each point more adds 4/3 px.
  const stroke = (sr, line = sr.spec.line) => ({ class: 'alisti__line', stroke: sr.color, 'stroke-dasharray': DASH[line], ...(sr.width && { style: `stroke-width: ${Math.max(0.5, 2 + ((sr.width - 0.5) * 4) / 3).toFixed(2)}px` }) });
  // The attributes of the markers of a series: a dot and 'filled' have a full face, the others show the background.
  const face = (sr, marker = sr.spec.marker, color = sr.color) => {
    const full = marker === '.' || (sr.filled && !OPEN.has(marker));
    return { class: full ? 'alisti__mark alisti__mark--fill' : 'alisti__mark', stroke: full ? null : color, fill: full ? color : OPEN.has(marker) ? 'none' : 'var(--color-surface)' };
  };
  // The markers of a series at the places pts, each null or [x, y]: one path, or one for each color when scatter has a
  // value for each point. A size is in square points, as MATLAB's, where the usual one is 36.
  const tinted = (sr) => sr.kind.startsWith('scatter') && Boolean(sr.c);
  const markers = (sr, pts, clim, marker = sr.spec.marker) => {
    const paths = new Map();
    pts.forEach((p, i) => {
      const color = tinted(sr) ? colorAt(sr.c[i], clim) : sr.color;
      if (!p || !color) return;
      const k = sr.size ? Math.sqrt(sr.size[sr.size.length > 1 ? i : 0] / 36) : 1;
      if (k > 0) paths.set(color, (paths.get(color) || '') + MARKS[marker](Math.round(p[0] * 10) / 10, Math.round(p[1] * 10) / 10, k));
    });
    if (!paths.size) paths.set(sr.color, '');
    return [...paths].map(([color, d]) => svg('path', { d, ...face(sr, marker, color) }));
  };
  // The ticks of axis d (x, y or z): those of xticks, or auto, with the texts of xticklabels. Ticks past the last text have none.
  const ticksOf = (a, d, auto) => {
    const list = a.ticks[d] ? a.ticks[d].map((t) => ({ t, text: short(t, 6) })) : auto;
    const names = a.names[d];
    return names ? list.map(({ t }, i) => ({ t, text: i < names.length ? names[i] : '' })) : list;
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
      const c = sr.kind === 'imagesc' || (sr.kind === 'patch' && sr.c) || tinted(sr) ? figure.climOf(sr.c) : sr.kind === 'surf' || sr.kind === 'mesh' || FLAT.has(sr.kind) ? figure.climOf(sr.c || sr.z) : null;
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
  // An image as pictures of one pixel for each cell, { from, first, cols, rows, href }: href(flipx, flipy) is a PNG as text.
  // A browser draws a picture of up to some 16000 pixels a side, so a longer image takes more of them. They are kept until the
  // colors change.
  const MAX_CELLS = 40000;
  const SIDE = 8192;
  const pictures = (sr, clim) => {
    const key = `${clim[0]} ${clim[1]} ${clim[2].join()}`;
    if (!sr.shots || sr.shots.key !== key) {
      const list = [];
      const inks = clim[2].map((c) => /(\d+),\s*(\d+),\s*(\d+)/.exec(c).slice(1).map(Number));
      for (let first = 0; first < sr.rows; first += SIDE) for (let from = 0; from < sr.cols; from += SIDE) {
        const [cols, rows] = [Math.min(SIDE, sr.cols - from), Math.min(SIDE, sr.rows - first)];
        const made = new Map();
        const href = (flipx, flipy) => {
          const way = `${flipx}${flipy}`;
          if (!made.has(way)) {
            const canvas = document.createElement('canvas');
            [canvas.width, canvas.height] = [cols, rows];
            const ctx = canvas.getContext('2d');
            const shot = ctx.createImageData(cols, rows);
            for (let i = 0; i < rows; i++) for (let j = 0; j < cols; j++) {
              const k = figure.colorIndex(sr.c[(first + i) * sr.cols + from + j], clim[0], clim[1], inks.length);
              if (k < 0) continue;
              const q = 4 * ((flipy ? rows - 1 - i : i) * cols + (flipx ? cols - 1 - j : j));
              [shot.data[q], shot.data[q + 1], shot.data[q + 2]] = inks[k];
              shot.data[q + 3] = 255;
            }
            ctx.putImageData(shot, 0, 0);
            made.set(way, canvas.toDataURL('image/png'));
          }
          return made.get(way);
        };
        list.push({ from, first, cols, rows, href });
      }
      // Kept out of the session file, which copies what a series lists.
      Object.defineProperty(sr, 'shots', { value: { key, list }, enumerable: false, configurable: true });
    }
    return sr.shots.list;
  };
  // Measures text in the SVG itself, so the room for labels fits their width.
  const measurer = (root) => (text, cls, look) => {
    const t = svg('text', { class: cls, x: 0, y: -100, ...look });
    root.append(t);
    const w = Math.max(...linesOf(text).map((line) => { t.textContent = line; return t.getComputedTextLength(); }));
    t.remove();
    return w;
  };
  // Legend entries go in rows over the plot: a key with the line and marker of the series, then its name. Only lines,
  // markers and bars have entries. An explicit legend names as many of them as it has names, as MATLAB.
  // room is the width from where they start to the edge of the cell.
  const legendRows = (a, measure, room) => {
    const lined = a.series.filter((sr) => sr.k >= 0);
    const shown = a.legend !== null && (a.legend === 'show' || Array.isArray(a.legend) || (lined.length > 1 && !a.pie));
    const named = Array.isArray(a.legend) ? lined.slice(0, a.legend.length) : lined;
    // A name wider than the room is cut, with … at its end.
    const cut = (name) => (32 + measure(name, 'alisti__legend-text') > room ? fitted(measure, name, 'alisti__legend-text', 0, (32 - room) / 2, (room - 32) / 2).text : name);
    const entries = shown ? named.map((sr) => cut(nameOf(sr, sr.k, a))).map((name, i) => ({ sr: named[i], name, w: 28 + measure(name, 'alisti__legend-text') })) : [];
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
      const y = 12 + headRoom(a) + r * 20 + 4;
      for (const { sr, name, w } of row) {
        if (BARS.has(sr.kind)) legend.append(...barMarks(sr, barPath(x + 4, x + 20, y + 5, y - 5), [[x + 4, x + 20, y - 5, y + 5]]));
        else if ((FACED.has(sr.kind) || a.pie) && sr.face) legend.append(svg('rect', { x: x + 2, y: y - 6, width: 20, height: 12, class: 'alisti__fill', fill: sr.face, stroke: sr.color }));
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
        const p = place(t.x[i], t.y[i], t.z ? t.z[i] : 0, t);
        if (!p || !Number.isFinite(p[0]) || !Number.isFinite(p[1])) continue;
        written(g, t.labels ? t.labels[i] : t.label, { class: 'alisti__annot', x: p[0].toFixed(1), y: p[1].toFixed(1), 'dominant-baseline': 'middle', 'text-anchor': { center: 'middle', right: 'end' }[(t.style || {}).align], ...worded(t.style) }, sizeOf(t.style, 12), 0.5);
      }
    }
    to.append(g);
  };

  // Text centered at mid that stays between lo and hi: it moves when it would pass an end, and is cut with ... when it is
  // longer than the room.
  // Of the ticks of an axis, the ones that show their label: every k-th one, with the smallest k that leaves gap px
  // between two labels. at(v) is the place of a tick along the axis and size(v) the room its label takes there. The
  // mark and the grid line of every tick stay, so a short axis, as on a phone, keeps its scale.
  const labelled = (list, at, size, gap) => {
    for (let k = 1; k < list.length; k++) {
      let clear = true;
      for (let i = k; i < list.length && clear; i += k) clear = Math.abs(at(list[i]) - at(list[i - k])) >= (size(list[i]) + size(list[i - k])) / 2 + gap;
      if (clear) return new Set(list.filter((_, i) => i % k === 0));
    }
    return new Set(list.slice(0, 1));
  };
  const fitted = (measure, value, cls, mid, lo, hi, look) => {
    const room = hi - lo;
    const clipped = (line) => {
      const w = measure(line, cls, look);
      if (w <= room) return line;
      let n = Math.max(1, Math.floor((line.length * room) / w));
      const cut = () => `${line.slice(0, n).trimEnd()}…`;
      while (n > 1 && measure(cut(), cls, look) > room) n -= 1;
      return cut();
    };
    const text = linesOf(value).map(clipped).join('\n');
    const w = measure(text, cls, look);
    return { text, at: Math.max(lo + w / 2, Math.min(hi - w / 2, mid)) };
  };
  // A title: centered at mid between lo and hi, with its last line at y.
  const titled = (to, measure, a, mid, lo, hi, y) => {
    const look = worded(a.titleStyle);
    const p = fitted(measure, a.title, 'alisti__title', mid, lo, hi, look);
    written(to, p.text, { class: 'alisti__title', x: p.at, y, 'text-anchor': 'middle', ...look }, sizeOf(a.titleStyle, 14), 1);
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
    if (a.pie) { drawPie(a, cell, W, H, figName); return; }
    if (a.view || a.series.some((sr) => sr.z && !FLAT.has(sr.kind) && sr.kind !== 'patch')) { drawAxes3(a, cell, W, H, figName); return; }
    mixFaces(root, a);
    const measure = measurer(root);
    const top = headRoom(a);
    const xRoom = labelRoom(a.xlabel, a.xlabelStyle);
    const yRoom = labelRoom(a.ylabel, a.ylabelStyle);
    // The legend starts at the y axis, after its labels, which are not known yet: 4 digits is the usual size. It starts
    // at the edge of the cell when that takes fewer rows.
    let rows = legendRows(a, measure, W - 12 - measure('0.00', 'alisti__tick') - yRoom);
    const wideRows = legendRows(a, measure, W - 4);
    const atEdge = wideRows.length < rows.length;
    if (atEdge) rows = wideRows;
    // Texts under the x axis turn when they are wider than their places.
    const boxes = a.series.find((sr) => sr.kind === 'boxplot');
    const under = a.names.x || (boxes && !a.ticks.x ? boxes.labels : null);
    const longest = under ? Math.min(110, Math.max(0, ...under.map((t) => measure(t, 'alisti__tick')))) : 0;
    const wideTicks = boxes || a.series.some((sr) => sr.kind === 'bar');
    const tilt = under && longest + 8 > (W - 60) / Math.max(1, under.length - (wideTicks ? 0 : 1));
    const foot = 32 + (tilt ? Math.ceil(longest * 0.64) : 0);
    const plotH0 = H - (12 + top + rows.length * 20) - (foot + xRoom);
    const bar = colorbarRoom(a, measure, Math.max(3, Math.round(plotH0 / 60)));
    const pad = { top: 12 + top + rows.length * 20, right: 16 + bar.w, bottom: foot + xRoom, left: 0 };
    // imagesc makes the axes tight around the image, with y going down, as MATLAB.
    const image = a.series.find((sr) => sr.kind === 'imagesc');
    // contour and contourf are tight around the grid too, as MATLAB.
    const contours = a.series.filter((sr) => FLAT.has(sr.kind));

    // yyaxis: the series of the right side have a y axis of their own.
    const R = a.yy ? a.right : null;
    const onRight = (v) => Boolean(R) && v.side === 'right';
    const lying = a.series.some((sr) => sr.kind === 'barh');
    // Data range. Bars stand on 0 on a linear axis; on a log axis they start at its low end.
    const spanOf = (list, logy) => {
      let b = figure.bounds(list.map((sr) => (sr.room ? { x: sr.x, y: sr.y.map((v) => (v < sr.room[0] || v > sr.room[1] ? NaN : v)) } : sr)), a.logx, logy);
      for (const sr of list) {
        const ext = extent(sr);
        if (!ext || !b) continue;
        // A log axis has no room for 0 and below.
        const lowest = (now, v, log) => (log && !(v > 0) ? now : Math.min(now, v));
        b.x = [lowest(b.x[0], ext.x[0], a.logx), Math.max(b.x[1], ext.x[1])];
        if (ext.y) b.y = [lowest(b.y[0], ext.y[0], logy), Math.max(b.y[1], ext.y[1])];
        if (!logy && (sr.kind === 'bar' || sr.kind === 'histogram')) b.y = [Math.min(b.y[0], 0), Math.max(b.y[1], 0)];
        if (!a.logx && sr.kind === 'barh') b.x = [Math.min(b.x[0], 0), Math.max(b.x[1], 0)];
      }
      // stem stands on y = 0.
      if (b && !logy && list.some((sr) => sr.kind === 'stem')) b.y = [Math.min(b.y[0], 0), Math.max(b.y[1], 0)];
      return b;
    };
    const ofLeft = spanOf(a.series.filter((v) => !onRight(v)), a.logy);
    const ofRight = R && spanOf(a.series.filter(onRight), R.logy);
    const empty = !a.series.length;
    const none = !empty && !ofLeft && !ofRight;
    const usual = (log) => (log ? [1, 10] : [0, 1]);
    const xs = [ofLeft, ofRight].filter(Boolean).map((v) => v.x);
    const b = { x: xs.length ? [Math.min(...xs.map((v) => v[0])), Math.max(...xs.map((v) => v[1]))] : usual(a.logx), y: ofLeft ? ofLeft.y : usual(a.logy) };
    const b2 = { y: ofRight ? ofRight.y : usual(R && R.logy) };
    // The lines of xline and yline count, so each one shows.
    for (const c of a.crosses) {
      const [to, log] = c.d === 'x' ? [b, a.logx] : onRight(c) ? [b2, R.logy] : [b, a.logy];
      for (const v of c.at) if (!(log && v <= 0)) to[c.d] = [Math.min(to[c.d][0], v), Math.max(to[c.d][1], v)];
    }
    const range = (d, log, tight, count, from = b, set = a.limits[d]) => {
      const [lo, hi] = from[d];
      const axis = (from, to) => (log ? figure.logAxis(from, to) : figure.axis(from, to, count));
      const auto = () => {
        const ax = axis(lo, hi);
        // Tight, or x of data with a span: the axis ends at the data. Otherwise it ends on ticks.
        return (tight || set === 'tight') && lo < hi ? { lo, hi, ax } : { lo: ax.lo, hi: ax.hi, ax };
      };
      const fixed = ends(set, log, auto);
      return fixed ? { lo: fixed[0], hi: fixed[1], ax: axis(fixed[0], fixed[1]) } : auto();
    };
    let plotH = H - pad.top - pad.bottom;
    const ry = range('y', a.logy, Boolean(image) || contours.length > 0 || lying, Math.max(3, Math.round(plotH / 60)));
    // Up to 20 bars get a tick each, as MATLAB.
    const each = (kind) => a.series.length > 0 && a.series.every((sr) => sr.kind === kind) && a.series[0].x.length <= 20;
    const within = (r) => (v) => v.t >= r.lo && v.t <= r.hi;
    const autoOf = (r) => r.ax.ticks.map((t, i) => ({ t, text: r.ax.log ? r.ax.labels[i] : figure.label(t, r.ax.step) })).filter(within(r));
    // A long text takes up to 40% of the width.
    const cropped = (list) => list.map((v) => ({ t: v.t, text: fitted(measure, v.text, 'alisti__tick', 0, -0.2 * W, 0.2 * W).text }));
    const yLabels = cropped(ticksOf(a, 'y', each('barh') ? Array.from(a.series[0].y, (t) => ({ t, text: short(t, 6) })) : autoOf(ry)).filter(within(ry)));
    const wide = Math.max(0, ...yLabels.map((l) => measure(l.text, 'alisti__tick')));
    pad.left = Math.ceil(wide) + 12 + yRoom;
    const ry2 = R && range('y', R.logy, false, Math.max(3, Math.round(plotH / 60)), b2, R.limits.y);
    const yLabels2 = R ? cropped(ticksOf(R, 'y', autoOf(ry2)).filter(within(ry2))) : [];
    const rRoom = R ? Math.ceil(Math.max(0, ...yLabels2.map((l) => measure(l.text, 'alisti__tick')))) + labelRoom(R.ylabel, R.ylabelStyle) : 0;
    pad.right += rRoom;
    let plotW = W - pad.left - pad.right;
    const rx = range('x', a.logx, !lying, Math.max(5, Math.round(plotW / 80)));
    const xTicks = ticksOf(a, 'x', each('bar') ? Array.from(a.series[0].x, (t) => ({ t, text: short(t, 6) }))
      : boxes ? Array.from(boxes.x, (t, i) => ({ t, text: boxes.labels[i] })) : autoOf(rx));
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
    const py2 = R ? scale(ry2.lo, ry2.hi, R.logy, pad.top, plotH, true).to : py;
    // The y axis of a series: its place on the screen, whether it is a log axis, and where bars and stems stand.
    const sideOf = (v) => {
      const [to, logy] = onRight(v) ? [py2, R.logy] : [py, a.logy];
      return { py: to, logy, yBase: logy ? H - pad.bottom : Math.min(H - pad.bottom, Math.max(pad.top, to(0))) };
    };

    // Title, grid, ticks and labels, all in text colors.
    const frame = svg('g', { class: 'alisti__grid', 'aria-hidden': 'true' });
    const text = (value, attrs) => {
      const t = svg('text', attrs);
      t.textContent = value;
      frame.append(t);
      return t;
    };
    if (a.title) titled(frame, measure, a, pad.left + plotW / 2, 4, W - 4, top - 6);
    const gx = a.grid === true;
    const gy = a.grid !== false;
    // A tilted label takes 14 px along the axis, and one that lies flat takes its width. A label of the y axis takes a line of text.
    const xShown = xTicks.filter((v) => v.t >= rx.lo && v.t <= rx.hi);
    const xNamed = labelled(xShown, (v) => px(v.t), (v) => (tilt ? 14 : measure(v.text, 'alisti__tick')), tilt ? 0 : 6);
    const yNamed = labelled(yLabels, (v) => py(v.t), () => 14, 2);
    const yNamed2 = labelled(yLabels2, (v) => py2(v.t), () => 14, 2);
    for (const v of xShown) {
      const { t, text: label } = v;
      const x = px(t).toFixed(1);
      if (gx) frame.append(svg('line', { x1: x, x2: x, y1: pad.top, y2: H - pad.bottom }));
      else frame.append(svg('line', { x1: x, x2: x, y1: H - pad.bottom, y2: H - pad.bottom + 4 }));
      if (!xNamed.has(v)) continue;
      if (tilt) text(fitted(measure, label, 'alisti__tick', 0, -55, 55).text, { class: 'alisti__tick', x, y: H - pad.bottom + 14, 'text-anchor': 'end', transform: `rotate(-40 ${x} ${H - pad.bottom + 14})` });
      else text(label, { class: 'alisti__tick', x, y: H - pad.bottom + 20, 'text-anchor': 'middle' });
    }
    for (const v of yLabels) {
      const { t, text: label } = v;
      const y = py(t).toFixed(1);
      if (gy) frame.append(svg('line', { x1: pad.left, x2: W - pad.right, y1: y, y2: y }));
      if (yNamed.has(v)) text(label, { class: 'alisti__tick', x: pad.left - 8, y, 'text-anchor': 'end', 'dominant-baseline': 'middle', ...(R && { style: `fill: ${COLORS[0]}` }) });
    }
    for (const v of yLabels2) {
      const { t, text: label } = v;
      const y = py2(t).toFixed(1);
      frame.append(svg('line', { x1: W - pad.right, x2: W - pad.right + 4, y1: y, y2: y }));
      if (yNamed2.has(v)) text(label, { class: 'alisti__tick', x: W - pad.right + 8, y, 'dominant-baseline': 'middle', style: `fill: ${COLORS[1]}` });
    }
    frame.append(svg('line', { class: 'alisti__base', x1: pad.left, x2: W - pad.right, y1: H - pad.bottom, y2: H - pad.bottom }));
    if (a.xlabel) {
      const p = fitted(measure, a.xlabel, 'alisti__label', pad.left + plotW / 2, 4, W - 4, worded(a.xlabelStyle));
      written(frame, p.text, { class: 'alisti__label', x: p.at, y: H - 8, 'text-anchor': 'middle', ...worded(a.xlabelStyle) }, sizeOf(a.xlabelStyle, 12), 1);
    }
    // The labels of the y axes go from below the legend to the foot of the axes.
    const upright = (value, st, x, color) => {
      const look = worded(st, color);
      const { text: name, at: y } = fitted(measure, value, 'alisti__label', pad.top + plotH / 2, pad.top - 4, H - xRoom - 2, look);
      written(frame, name, { class: 'alisti__label', x, y, 'text-anchor': 'middle', ...look }, sizeOf(st, 12), 1, true);
    };
    if (a.ylabel) upright(a.ylabel, a.ylabelStyle, yRoom - 8, R && COLORS[0]);
    if (R && R.ylabel) upright(R.ylabel, R.ylabelStyle, W - bar.w - 6, COLORS[1]);
    if (a.off) bare(frame);
    if (none) text(s.no_points, { class: 'alisti__label', x: pad.left + plotW / 2, y: pad.top + plotH / 2, 'text-anchor': 'middle' });
    drawColorbar(bar, frame, W - pad.right + rRoom + 16, pad.top, H - pad.bottom);

    // The series, clipped to the plot area for axis limits.
    cell.clip = cell.clip || `alisti-clip-${Math.random().toString(36).slice(2)}`;
    const clip = svg('clipPath', { id: cell.clip });
    clip.append(svg('rect', { x: pad.left - 6, y: pad.top - 6, width: plotW + 12, height: plotH + 12 }));
    const marks = svg('g', { 'clip-path': `url(#${cell.clip})`, 'aria-hidden': 'true' });
    const whole = svg('g', { 'aria-hidden': 'true' });
    const xBase = a.logx ? pad.left : Math.min(W - pad.right, Math.max(pad.left, px(0)));
    // Images first, then bars, so lines and markers stay on top.
    const clim = climOf(a);
    for (const sr of a.series.filter((v) => v.kind === 'imagesc')) {
      // Many cells go in one picture, a pixel for each. Fewer cells are paths: one for each color, made of the cells of that
      // color, so at most 256. A log axis has cells of many widths, which only paths can draw.
      if (sr.rows * sr.cols > MAX_CELLS && !a.logx && !a.logy) {
        for (const at of pictures(sr, clim)) {
          // Two pictures meet at a whole pixel, so no line shows between them.
          const edge = (v, k, count) => (k > 0 && k < count ? Math.round(v) : v);
          const [xa, xb] = [at.from, at.from + at.cols].map((j) => edge(px(sr.x[0] + (j - 0.5) * sr.dx), j, sr.cols));
          const [ya, yb] = [at.first, at.first + at.rows].map((i) => edge(py(sr.y[0] + (i - 0.5) * sr.dy), i, sr.rows));
          marks.append(svg('image', { href: at.href(xb < xa, yb < ya), x: Math.min(xa, xb).toFixed(2), y: Math.min(ya, yb).toFixed(2), width: Math.abs(xb - xa).toFixed(2), height: Math.abs(yb - ya).toFixed(2), preserveAspectRatio: 'none', class: 'alisti__image' }));
        }
        continue;
      }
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
    const isBar = (sr) => BARS.has(sr.kind);
    // What the pointer reads on boxes, lying bars and polygons: a place on the screen, and the box around it if any.
    const spots = [];
    const naming = (sr) => (a.series.length > 1 ? `${tagOf(sr, a)}: ` : '');
    const order = [...a.series.filter(isBar), ...a.series.filter((v) => FACED.has(v.kind)),
      ...a.series.filter((v) => !isBar(v) && !FACED.has(v.kind) && v.kind !== 'imagesc' && !FLAT.has(v.kind))];
    for (const sr of order) {
      const { x, y } = sr;
      const { py, logy, yBase } = sideOf(sr);
      if (sr.kind === 'patch') {
        // A polygon for each column, with the color of its value, or all with one color.
        for (let j = 0; j < sr.faces; j++) {
          let d = '';
          for (let i = j * sr.rows; i < (j + 1) * sr.rows; i++) {
            const [X, Y] = [px(x[i]), py(y[i])];
            if (!ok(sr, i) || !Number.isFinite(X) || !Number.isFinite(Y)) continue;
            d += `${d ? 'L' : 'M'}${X.toFixed(1)} ${Y.toFixed(1)}`;
            spots.push({ X, Y, color: sr.color, head: `${naming(sr)}x = ${short(x[i], 6)}, y = ${short(y[i], 6)}`, rows: sr.c ? [`${s.value} = ${short(sr.c[j], 6)}`] : [] });
          }
          const c = sr.c && colorAt(sr.c[j], clim);
          if (d && (c || !sr.c)) marks.append(svg('path', { d: `${d}Z`, class: c ? 'alisti__face' : 'alisti__fill', fill: c || sr.face, stroke: c ? null : sr.color }));
        }
        continue;
      }
      if (sr.kind === 'boxplot') {
        // The box goes from the first to the third quartile, with a line at the median. Whiskers reach the last values that are not
        // outliers, each marked with +.
        const half = Math.min(28, Math.abs(px(1.25) - px(1)));
        const face = mixed(root, sr.color, 0.35);
        let box = '';
        let lines = '';
        let whiskers = '';
        for (let i = 0; i < x.length; i++) {
          const [X, q1, q2, q3, low, high] = [px(x[i]), ...[sr.q1, y, sr.q3, sr.low, sr.high].map((v) => py(v[i]))];
          if (![X, q1, q2, q3, low, high].every(Number.isFinite)) continue;
          const [l, r, m] = [(X - half).toFixed(1), (X + half).toFixed(1), X.toFixed(1)];
          box += `M${l} ${q1.toFixed(1)}H${r}V${q3.toFixed(1)}H${l}Z`;
          lines += `M${l} ${q2.toFixed(1)}H${r}`;
          whiskers += `M${m} ${q1.toFixed(1)}V${low.toFixed(1)}M${m} ${q3.toFixed(1)}V${high.toFixed(1)}M${(X - half / 2).toFixed(1)} ${low.toFixed(1)}h${half.toFixed(1)}M${(X - half / 2).toFixed(1)} ${high.toFixed(1)}h${half.toFixed(1)}`;
          spots.push({ X, Y: q2, box: [X - half, X + half, Math.min(low, high), Math.max(low, high)], color: sr.color, head: sr.labels[i], rows: [`Q2 = ${short(y[i], 6)}`, `Q1 = ${short(sr.q1[i], 6)}, Q3 = ${short(sr.q3[i], 6)}`, `min = ${short(sr.low[i], 6)}, max = ${short(sr.high[i], 6)}`] });
        }
        let out = '';
        sr.outx.forEach((v, i) => {
          const [X, Y] = [px(v), py(sr.outy[i])];
          if (!Number.isFinite(X) || !Number.isFinite(Y)) return;
          out += MARKS['+'](Math.round(X * 10) / 10, Math.round(Y * 10) / 10);
          spots.push({ X, Y, color: sr.color, head: sr.labels[v - 1], rows: [`y = ${short(sr.outy[i], 6)}`] });
        });
        marks.append(svg('path', { d: whiskers, class: 'alisti__line alisti__error', stroke: sr.color }), svg('path', { d: box, class: 'alisti__fill', fill: face, stroke: sr.color }),
          svg('path', { d: lines, class: 'alisti__line', stroke: 'var(--color-text)' }), svg('path', { d: out, class: 'alisti__mark', fill: 'none', stroke: sr.color }));
        continue;
      }
      if (sr.kind === 'barh') {
        let d = '';
        const boxes = [];
        for (let i = 0; i < x.length; i++) {
          if (!ok(sr, i) || (a.logx && !(x[i] > 0))) continue;
          const [ya, yb] = sidesOf(sr, py(y[i] + sr.to), py(y[i] + sr.from));
          const base = sr.foot && !(a.logx && !(sr.foot[i] > 0)) ? px(sr.foot[i]) : xBase;
          const end = px(x[i]);
          d += sr.foot ? block(Math.min(base, end), Math.max(base, end), ya, yb) : barAcross(ya, yb, base, end);
          boxes.push([Math.min(base, end), Math.max(base, end), Math.min(ya, yb), Math.max(ya, yb)]);
          spots.push({ X: end, Y: (ya + yb) / 2, box: [Math.min(base, end), Math.max(base, end), ya, yb], color: sr.color, head: `${naming(sr)}x = ${short(y[i], 6)}`, rows: [`y = ${short((sr.v || x)[i], 6)}`] });
        }
        marks.append(...barMarks(sr, d, boxes));
        continue;
      }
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
            const E = logy && !(v > 0) ? H - pad.bottom : py(v);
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
      if (isBar(sr)) {
        // Bars with a 2 px gap between them.
        let d = '';
        const boxes = [];
        for (let i = 0; i < x.length; i++) {
          const x0 = sr.edges ? sr.edges[i] : x[i] + sr.from;
          const x1 = sr.edges ? sr.edges[i + 1] : x[i] + sr.to;
          if (!Number.isFinite(y[i]) || (logy && !(y[i] > 0))) continue;
          const [from, to] = [sr.foot ? (logy && !(sr.foot[i] > 0) ? H - pad.bottom : py(sr.foot[i])) : yBase, py(y[i])];
          const [left, right] = sidesOf(sr, px(x0), px(x1));
          d += (sr.foot ? block : barPath)(left, right, from, to);
          boxes.push([left, right, Math.min(from, to), Math.max(from, to)]);
        }
        marks.append(...barMarks(sr, d, boxes));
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
        const pts = Array.from(x, (v, i) => { const p = [px(v), py(y[i])]; return ok(sr, i) && p.every(Number.isFinite) ? p : null; });
        // A marker of any size shows whole when its place is inside the axes, as in MATLAB.
        const inside = ([X, Y]) => X > pad.left - 1 && X < W - pad.right + 1 && Y > pad.top - 1 && Y < H - pad.bottom + 1;
        if (sr.size) whole.append(...markers(sr, pts.map((p) => (p && inside(p) ? p : null)), clim));
        else marks.append(...markers(sr, pts, clim));
      }
    }
    // xline and yline: a line across the plot at each value, with its label at the top or the right end.
    for (const { d, at, spec, label: one, labels, width, side } of a.crosses) {
      const { py } = sideOf({ side });
      const sr = { spec, width, color: spec.color ? inkOf(spec.color) : 'var(--color-text-muted)' };
      for (const [i, v] of at.entries()) {
        const label = labels ? labels[i] : one;
        const p = d === 'x' ? px(v) : py(v);
        if (!Number.isFinite(p)) continue;
        const [x1, x2, y1, y2] = d === 'x' ? [p, p, pad.top, H - pad.bottom] : [pad.left, W - pad.right, p, p];
        marks.append(svg('line', { x1: x1.toFixed(1), x2: x2.toFixed(1), y1: y1.toFixed(1), y2: y2.toFixed(1), ...stroke(sr) }));
        if (!label) continue;
        const left = d === 'x' && p + 6 + measure(label, 'alisti__annot') <= W - pad.right;
        // Over its line a label of yline ends at the line, and under it, near the top, it starts there.
        const under = p - pad.top < 18 + moreLines(label, 12);
        written(marks, label, { class: 'alisti__annot', x: (d === 'x' ? (left ? p + 6 : p - 6) : W - pad.right - 4).toFixed(1), y: (d === 'x' ? pad.top + 10 : under ? p + 12 : p - 9).toFixed(1), 'text-anchor': left ? 'start' : 'end', 'dominant-baseline': 'middle' }, 12, d === 'x' || under ? 0 : 1);
      }
    }
    // The rows were split for the usual y axis. With wide labels there, or with the axes in the middle of the cell, as
    // axis equal puts them, the legend moves left so that its longest row ends inside the cell.
    const widest = Math.max(0, ...rows.map((row) => row.reduce((sum, e) => sum + e.w + 16, -16)));
    const legend = drawLegend(rows, a, atEdge ? 4 : Math.max(4, Math.min(pad.left, W - 4 - widest)));
    drawTexts(a, marks, (x, y, z, t) => [px(x), sideOf(t).py(y)]);
    // Crosshair and a dot per series for the hover layer.
    const cross = svg('line', { class: 'alisti__cross', y1: pad.top, y2: H - pad.bottom, visibility: 'hidden' });
    const dots = a.series.map((sr) => svg('circle', { r: 4, class: 'alisti__dot', fill: sr.color, visibility: 'hidden' }));
    const pin = svg('circle', { r: 4, class: 'alisti__dot', visibility: 'hidden' });
    root.append(svg('defs'), frame, marks, whole, legend, cross, ...dots, pin);
    root.firstChild.append(clip);
    const label = inOne(a.title || figName);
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
    // Boxes, lying bars and polygons: the box under the pointer, or the nearest place within 24 px.
    const pickSpot = spots.length > 0 && ((mx, my) => {
      let best = spots.find((v) => v.box && mx >= v.box[0] && mx <= v.box[1] && my >= v.box[2] && my <= v.box[3]) || null;
      let gap = 24;
      for (const v of spots) {
        const d = Math.hypot(v.X - mx, v.Y - my);
        if (d < gap && (!v.box || !best)) { gap = d; best = v; }
      }
      return best;
    });
    const pick = pickSpot || pickGrid || image && ((mx, my) => {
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
    cell.hit = { px, pyOf: (sr) => sideOf(sr).py, back: sx.back, pad, W, cross, dots, pin, pick };
  };

  // Draws a polar axes: circles at round radii, a line each 30 degrees, and 0 degrees at the right, as MATLAB. x of a series
  // is the angle in radians and y the radius. rlim puts its first value at the center, and thetalim keeps one sector.
  const drawPolar = (a, cell, W, H, figName) => {
    const root = cell.svg;
    const measure = measurer(root);
    const rows = legendRows(a, measure, W - 8);
    const top = 12 + headRoom(a) + rows.length * 20;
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
    if (a.title) titled(frame, measure, a, cx, 4, W - 4, headRoom(a) - 6);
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
      if (sr.spec.marker !== 'none') marks.append(...markers(sr, pts, null));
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
    root.setAttribute('aria-label', fill(s.chart_polar, { name: inOne(a.title || figName), r: short(R, 4) }));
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

  // Draws pie: slices against the clock from the top, as MATLAB, with a text by each. Their colors come from the map.
  const drawPie = (a, cell, W, H, figName) => {
    const root = cell.svg;
    const measure = measurer(root);
    const map = a.cmap || CMAP;
    const n = a.series.length;
    a.series.forEach((sr, k) => { sr.color = map[Math.round((n > 1 ? 0.15 + (0.85 * k) / (n - 1) : 0.6) * (map.length - 1))]; sr.face = sr.color; });
    const rows = legendRows(a, measure, W - 8);
    const top = 12 + headRoom(a) + rows.length * 20;
    const side = Math.min(0.28 * W, Math.max(...a.series.map((sr) => measure(sr.label, 'alisti__annot'))) + 14);
    const pushed = a.series.some((sr) => sr.push) ? 1.1 : 1;
    const size = Math.max(20, Math.min(W / 2 - side, (H - top - 40) / 2) / pushed);
    const cx = W / 2;
    const cy = top + (H - top) / 2;
    const f1 = (v) => v.toFixed(1);
    const frame = svg('g', { class: 'alisti__grid', 'aria-hidden': 'true' });
    const marks = svg('g', { 'aria-hidden': 'true' });
    if (a.title) titled(frame, measure, a, cx, 4, W - 4, headRoom(a) - 6);
    // The direction of a place on the circle, from 0 to 1.
    const way = (t) => [-figure.sind(360 * t), -figure.cosd(360 * t)];
    const slices = [];
    for (const sr of a.series) {
      const part = sr.to - sr.from;
      if (!(part > 0)) continue;
      const mid = way((sr.from + sr.to) / 2);
      const [x, y] = [cx + sr.push * 0.1 * size * mid[0], cy + sr.push * 0.1 * size * mid[1]];
      const at = (t) => { const [u, v] = way(t); return `${f1(x + size * u)} ${f1(y + size * v)}`; };
      const d = part > 0.9999 ? `M${f1(x - size)} ${f1(y)}a${f1(size)} ${f1(size)} 0 1 0 ${f1(2 * size)} 0a${f1(size)} ${f1(size)} 0 1 0 ${f1(-2 * size)} 0Z`
        : `M${f1(x)} ${f1(y)}L${at(sr.from)}A${f1(size)} ${f1(size)} 0 ${part > 0.5 ? 1 : 0} 0 ${at(sr.to)}Z`;
      marks.append(svg('path', { d, class: 'alisti__slice', fill: sr.color }));
      const [X, Y] = [x + (size + 10) * mid[0], y + (size + 12) * mid[1]];
      const anchor = mid[0] > 0.2 ? 'start' : mid[0] < -0.2 ? 'end' : 'middle';
      const [lo, hi] = anchor === 'start' ? [X, W - 2] : anchor === 'end' ? [2, X] : [2, W - 2];
      written(marks, fitted(measure, sr.label, 'alisti__annot', X, lo, Math.max(hi, lo + 12)).text, { class: 'alisti__annot', x: f1(X), y: f1(Y), 'text-anchor': anchor, 'dominant-baseline': 'middle' }, 12, 0.5);
      slices.push({ sr, x, y, mid });
    }
    drawTexts(a, marks, (x, y) => [cx + x * size, cy - y * size]);
    const pin = svg('circle', { r: 4, class: 'alisti__dot', visibility: 'hidden' });
    root.append(frame, marks, drawLegend(rows, a, 8), pin);
    root.setAttribute('aria-label', fill(s.chart_pie, { name: inOne(a.title || figName), n }));
    const pick = (mx, my) => {
      for (const { sr, x, y, mid } of slices) {
        const r = Math.hypot(mx - x, my - y);
        const t = (((Math.atan2(-(mx - x), -(my - y)) / (2 * Math.PI)) % 1) + 1) % 1;
        if (r <= size && t >= sr.from && t <= sr.to) return { X: x + size * 0.6 * mid[0], Y: y + size * 0.6 * mid[1], color: sr.color, head: inOne(sr.label), rows: [`${s.value} = ${short(sr.y[0], 6)}`, `${short(100 * (sr.to - sr.from), 4)}%`] };
      }
      return null;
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
    const logs = [a.logx, a.logy, a.logz];
    const fits = (d, v) => Number.isFinite(v) && !(logs[d] && !(v > 0));
    const take = (d, v) => { if (fits(d, v)) { lohi[d][0] = Math.min(lohi[d][0], v); lohi[d][1] = Math.max(lohi[d][1], v); } };
    for (const sr of a.series) {
      const ext = extent(sr);
      if (sr.kind === 'imagesc') { ext.x.forEach((v) => take(0, v)); ext.y.forEach((v) => take(1, v)); take(2, 0); continue; }
      if (ext) ext.x.forEach((v) => take(0, v));
      for (let i = 0; i < sr.x.length; i++) {
        if (!fits(0, sr.x[i]) || !fits(1, sr.y[i]) || (sr.z && !fits(2, sr.z[i]))) continue;
        take(0, sr.x[i]);
        take(1, sr.y[i]);
        take(2, sr.z ? sr.z[i] : 0);
      }
    }
    const none = a.series.length > 0 && !(lohi[0][0] <= lohi[0][1]);
    const count = Math.max(3, Math.round(Math.min(W, H) / 100));
    const span = (d) => {
      const set = a.limits['xyz'[d]];
      const [lo, hi] = lohi[d][0] <= lohi[d][1] ? lohi[d] : logs[d] ? [1, 10] : [0, 1];
      const axis = (from, to) => (logs[d] ? figure.logAxis(from, to) : figure.axis(from, to, count));
      const auto = () => { const ax = axis(lo, hi); return set === 'tight' && lo < hi ? { lo, hi, ax } : { lo: ax.lo, hi: ax.hi, ax }; };
      const fixed = ends(set, logs[d], auto);
      return fixed ? { lo: fixed[0], hi: fixed[1], ax: axis(fixed[0], fixed[1]) } : auto();
    };
    const dims = [0, 1, 2].map(span);
    dims.forEach((d, i) => { const inside = (v) => v.t >= d.lo && v.t <= d.hi; d.ticks = ticksOf(a, 'xyz'[i], d.ax.ticks.map((t, k) => ({ t, text: d.ax.log ? d.ax.labels[k] : figure.label(t, d.ax.step) })).filter(inside)).filter(inside); });
    // Value to the cube from -0.5 to 0.5, taken in halves so that -MAX to MAX does not overflow.
    const unit = (v, d) => (logs[d] ? Math.log10(v / dims[d].lo) / Math.log10(dims[d].hi / dims[d].lo) : (v / 2 - dims[d].lo / 2) / (dims[d].hi / 2 - dims[d].lo / 2)) - 0.5;
    const dot = (r, u) => r[0] * u[0] + r[1] * u[1] + r[2] * u[2];
    // The 8 corners on the screen, before scaling, give the room the box needs.
    const corners = [];
    for (const x of [-0.5, 0.5]) for (const y of [-0.5, 0.5]) for (const z of [-0.5, 0.5]) corners.push([dot(r1, [x, y, z]), dot(r2, [x, y, z])]);
    const minX = Math.min(...corners.map((c) => c[0]));
    const maxX = Math.max(...corners.map((c) => c[0]));
    const minY = Math.min(...corners.map((c) => c[1]));
    const maxY = Math.max(...corners.map((c) => c[1]));
    const wide = Math.max(0, ...dims.flatMap((d) => d.ticks.map((t) => measure(t.text, 'alisti__tick'))));
    const plotH0 = H - (12 + headRoom(a) + rows.length * 20) - 40;
    const bar = colorbarRoom(a, measure, Math.max(3, Math.round(plotH0 / 60)));
    const labels = Math.max(labelRoom(a.xlabel, a.xlabelStyle), labelRoom(a.ylabel, a.ylabelStyle), labelRoom(a.zlabel, a.zlabelStyle));
    const pad = { top: 12 + headRoom(a) + rows.length * 20 + 8, right: 16 + wide + 10 + labels + bar.w, bottom: 30 + labels, left: 16 + wide + 10 + labels };
    const plotW = W - pad.left - pad.right;
    const plotH = H - pad.top - pad.bottom;
    const k = Math.min(plotW / Math.max(maxX - minX, 1e-9), plotH / Math.max(maxY - minY, 1e-9));
    const cx = pad.left + plotW / 2;
    const cy = pad.top + plotH / 2;
    const mx = (minX + maxX) / 2;
    const my = (minY + maxY) / 2;
    // A point of the cube on the screen, with its depth: larger is nearer the viewer.
    const at = (u) => [cx + (dot(r1, u) - mx) * k, cy - (dot(r2, u) - my) * k, dot(r3, u)];
    // Null for a value that a log axis cannot show.
    const place = (x, y, z) => ([x, y, z].every((v, d) => fits(d, v)) ? at([unit(x, 0), unit(y, 1), unit(z, 2)]) : null);

    const frame = svg('g', { class: 'alisti__grid', 'aria-hidden': 'true' });
    const text = (value, attrs) => {
      const t = svg('text', attrs);
      t.textContent = value;
      frame.append(t);
      return t;
    };
    if (a.title) titled(frame, measure, a, (W - bar.w) / 2, 4, W - 4, headRoom(a) - 6);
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
      const st = [a.xlabelStyle, a.ylabelStyle, a.zlabelStyle][d];
      const look = worded(st);
      if (name) {
        const off = 14 + (anchor === 'middle' ? 14 : wide);
        const x = edge.mid[0] + dx * off;
        const y = edge.mid[1] + dy * off;
        // The lines go away from the box.
        if (d === 2) written(frame, name, { class: 'alisti__label', x: x.toFixed(1), y: y.toFixed(1), 'text-anchor': 'middle', ...look }, sizeOf(st, 12), dx > 0 ? 0 : 1, true);
        else written(frame, name, { class: 'alisti__label', x: x.toFixed(1), y: y.toFixed(1), 'text-anchor': anchor, 'dominant-baseline': base, ...look }, sizeOf(st, 12), { hanging: 0, auto: 1, middle: 0.5 }[base]);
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
        // In 3-D an image has MAX_CELLS cells at most: past that, one of every few rows or columns is drawn, as wide as those.
        let [down, right] = [1, 1];
        while (Math.ceil(sr.rows / down) * Math.ceil(sr.cols / right) > MAX_CELLS) if (sr.rows / down > sr.cols / right) down += 1; else right += 1;
        for (let i = 0; i < sr.rows; i += down) for (let j = 0; j < sr.cols; j += right) {
          const c = colorAt(sr.c[i * sr.cols + j], clim);
          if (!c) continue;
          const xs = [j, Math.min(j + right, sr.cols)].map((v) => sr.x[0] + (v - 0.5) * sr.dx);
          const ys = [i, Math.min(i + down, sr.rows)].map((v) => sr.y[0] + (v - 0.5) * sr.dy);
          const p = [[0, 0], [1, 0], [1, 1], [0, 1]].map(([u, v]) => place(xs[u], ys[v], 0));
          if (p.some((v) => !v)) continue;
          faces.push({ d: quad(p), depth: (p[0][2] + p[2][2]) / 2, fill: c, stroke: c, cls: 'alisti__cells' });
        }
        continue;
      }
      if (sr.kind === 'patch') {
        const face = sr.c ? null : mixed(root, sr.color, 0.35);
        for (let j = 0; j < sr.faces; j++) {
          const p = [];
          for (let i = j * sr.rows; i < (j + 1) * sr.rows; i++) { const v = ok(sr, i) ? place(sr.x[i], sr.y[i], sr.z ? sr.z[i] : 0) : null; if (v) p.push(v); }
          const c = sr.c ? colorAt(sr.c[j], clim) : face;
          if (p.length && c) faces.push({ d: `${p.map((v, i) => `${i ? 'L' : 'M'}${f1(v[0])} ${f1(v[1])}`).join('')}Z`, depth: p.reduce((t, v) => t + v[2], 0) / p.length, fill: c, ...(!sr.c && { stroke: sr.color }), cls: sr.c ? 'alisti__face' : 'alisti__fill' });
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
        const c = colorAt((sr.c || sr.z)[ids[0]], clim);
        const depth = (p[0][2] + p[1][2] + p[2][2] + p[3][2]) / 4;
        if (sr.kind === 'surf' && sr.shading === 'interp') {
          // The color follows the value inside the face, as MATLAB's interp. Parts of one color make one path.
          const at2 = (u, v) => [0, 1].map((q) => (p[0][q] * (1 - u) + p[1][q] * u) * (1 - v) + (p[3][q] * (1 - u) + p[2][q] * u) * v);
          const byColor = new Map();
          figure.shade(ids.map((v) => (sr.c || sr.z)[v]), parts).forEach((z, q) => {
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
      if (SHADED.has(sr.kind) || sr.kind === 'patch') continue;
      const pts = Array.from(sr.x, (x, i) => (ok(sr, i) && (!sr.z || Number.isFinite(sr.z[i])) ? place(x, sr.y[i], sr.z ? sr.z[i] : 0) : null));
      // Bars have no 3-D form here: a turned bar plot draws a line through the tops of its bars.
      const spec = BARS.has(sr.kind) ? { line: '-', marker: 'none' } : sr.spec;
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
      if (spec.marker !== 'none') marks.append(...markers(sr, pts, clim, spec.marker));
    }
    drawTexts(a, marks, place);
    const legend = drawLegend(rows, a, 16);
    const pin = svg('circle', { r: 4, class: 'alisti__dot', visibility: 'hidden' });
    root.append(frame, marks, legend, pin);
    root.setAttribute('aria-label', fill(s.chart_3d, { name: inOne(a.title || figName) }));
    // The point under the pointer: of the drawn points within 16 px, the one nearest the viewer, as a point on the
    // front of a surface hides those behind it.
    const points = [];
    for (const sr of a.series) {
      if (sr.kind === 'imagesc') continue;
      for (let i = 0; i < sr.x.length; i++) {
        const z = sr.z ? sr.z[i] : 0;
        if (!Number.isFinite(sr.x[i]) || !Number.isFinite(sr.y[i]) || !Number.isFinite(z)) continue;
        const p = place(sr.x[i], sr.y[i], z);
        if (p) points.push({ p, sr, i, z });
      }
    }
    const pick = (px0, py0) => {
      let best = null;
      for (const v of points) {
        if (Math.hypot(v.p[0] - px0, v.p[1] - py0) <= 16 && (!best || v.p[2] > best.p[2])) best = v;
      }
      if (!best) return null;
      const { sr, i, z } = best;
      const own = SHADED.has(sr.kind) ? (sr.c ? sr.c[i] : z) : !sr.c ? null : tinted(sr) ? sr.c[i] : sr.c[Math.floor(i / sr.rows)];
      const color = own === null ? sr.color : colorAt(own, clim) || 'var(--color-text)';
      const many = a.series.length > 1 ? `${tagOf(sr, a)}: ` : '';
      return { X: best.p[0], Y: best.p[1], color, head: `${many}x = ${short(sr.x[i], 6)}, y = ${short(sr.y[i], 6)}`, rows: [`z = ${short(z, 6)}`, ...(own !== null && sr.c ? [`${s.value} = ${short(own, 6)}`] : [])] };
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
  // The y that a point shows. Stacked bars and areas keep in v the value before it was stacked. quiver has a v too, the
  // height of its arrows, which is not its y.
  const ownY = (sr) => (sr.kind !== 'quiver' && sr.v) || sr.y;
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
      const { px, pyOf, cross, dots, W } = cell.hit;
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
        const Y = j >= 0 ? pyOf(sr)(sr.y[j]) : NaN;
        const has = Number.isFinite(Y) && Number.isFinite(px(sr.x[j]));
        dots[k].setAttribute('visibility', has ? 'visible' : 'hidden');
        if (has) { dots[k].setAttribute('cx', px(sr.x[j]).toFixed(1)); dots[k].setAttribute('cy', Y.toFixed(1)); }
        const row = el('div', 'alisti__tip-row');
        const key = el('span', 'alisti__key');
        key.style.background = sr.color;
        // A series with no point at this x shows its nearest one, with its own x.
        const own = j >= 0 && sr.x[j] !== xv && !first.edges ? ` (x = ${short(sr.x[j], 6)})` : '';
        row.append(key, el('span', '', `${a.series.length > 1 ? `${tagOf(sr, a)}: ` : ''}y = ${j >= 0 ? short(ownY(sr)[j], 6) : '-'}${j >= 0 ? spread(sr, j) : ''}${own}`));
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
    // A box: its quartiles and the ends of its whiskers, then the outliers with the number of their box.
    if (sr.kind === 'boxplot') {
      const parts = [['Q1', sr.q1], ['Q2', sr.y], ['Q3', sr.q3], ['min', sr.low], ['max', sr.high], ['+ x', sr.outx], ['+ y', sr.outy]];
      return { n: Math.max(sr.x.length, sr.outx.length), cols: [['x', (i) => sr.labels[i]], ...parts.map(([name, v]) => [name, (i) => v[i]])] };
    }
    if (sr.kind === 'barh') return { n: sr.x.length, cols: [['x', (i) => sr.y[i]], ['y', (i) => (sr.v || sr.x)[i]]] };
    // quiver: where each arrow starts, and the u and v given. The arrows are drawn at another scale.
    if (sr.kind === 'quiver') return { n: sr.x.length, cols: [['x', (i) => sr.x[i]], ['y', (i) => sr.y[i]], ['u', (i) => (sr.ug || sr.u)[i]], ['v', (i) => (sr.vg || sr.v)[i]]] };
    const names = sr.kind === 'polarplot' ? ['theta', 'rho'] : ['x', 'y'];
    const out = [[names[0], (i) => sr.x[i]], [names[1], (i) => (sr.v || sr.y)[i]]];
    for (const name of ['yneg', 'ypos', 'xneg', 'xpos']) if (sr[name]) out.push([name, (i) => sr[name][i]]);
    if (sr.z) out.push(['z', (i) => sr.z[i]]);
    if (sr.c) out.push([s.value, (i) => sr.c[sr.faces ? Math.floor(i / sr.rows) : i]]);
    if (sr.u) out.push(['u', (i) => sr.u[i]], ['v', (i) => sr.v[i]]);
    return { n: sr.x.length, cols: out };
  };
  // The data as tables, one per axes, for screen readers and for reading exact values.
  const dataTables = (f) => {
    const wrap = f.tables;
    wrap.replaceChildren();
    for (const [place, a] of [...f.axes].sort((p, q) => p[0] - q[0])) {
      if (!a.series.length) continue;
      if (f.axes.size > 1) wrap.append(el('p', 'alisti__note', inOne(a.title || fill(s.axes, { n: place }))));
      const table = el('table');
      const head = el('tr');
      // A pie is one table, a row for each slice.
      const columns = a.pie ? [{ n: a.series.length, cols: [[s.slice, (i) => inOne(a.series[i].label)], [s.value, (i) => a.series[i].y[0]], ['%', (i) => 100 * (a.series[i].to - a.series[i].from)]] }] : a.series.map(columnsOf);
      a.series.slice(0, columns.length).forEach((sr, k) => {
        const tag = columns.length > 1 ? ` (${tagOf(sr, a)})` : '';
        for (const [name] of columns[k].cols) head.append(el('th', '', `${name}${tag}`));
      });
      table.append(el('thead'));
      table.tHead.append(head);
      const body = el('tbody');
      const most = Math.max(...columns.map((c) => c.n));
      for (let i = 0; i < Math.min(most, TABLE_MAX); i++) {
        const row = el('tr');
        for (const c of columns) for (const [, get] of c.cols) { const v = i < c.n ? get(i) : undefined; row.append(el('td', '', v === undefined ? '' : typeof v === 'string' ? v : literal.format(v))); }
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
    'font-size', 'font-weight', 'dominant-baseline', 'text-anchor', 'shape-rendering', 'image-rendering'];
  const CONTROL = /[\x00-\x08\x0B\x0C\x0E-\x1F]/g;
  const exportSvg = (f) => {
    const box = f.grid.getBoundingClientRect();
    const up = f.sgtitle ? Math.round(f.head.getBoundingClientRect().height) : 0;
    const high = Math.round(box.height) + up;
    const out = svg('svg', { xmlns: SVG, width: Math.round(box.width), height: high, viewBox: `0 0 ${Math.round(box.width)} ${high}` });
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
    for (const cell of [...(up ? [{ svg: f.head }] : []), ...f.cells.values()]) {
      const r = cell.svg.getBoundingClientRect();
      const c = cell.svg.cloneNode(true);
      copy(cell.svg, c, true);
      for (const n of c.querySelectorAll('.alisti__cross, .alisti__dot')) n.remove();
      // A control character, as in title(char(7)), cannot be in a file of SVG: it is left out.
      const texts = document.createTreeWalker(c, NodeFilter.SHOW_TEXT);
      const bare = (t) => t.replace(CONTROL, '');
      while (texts.nextNode()) if (bare(texts.currentNode.data) !== texts.currentNode.data) texts.currentNode.data = bare(texts.currentNode.data);
      for (const n of [c, ...c.querySelectorAll('*')]) for (const at of [...n.attributes]) if (bare(at.value) !== at.value) n.setAttribute(at.name, bare(at.value));
      c.removeAttribute('class');
      c.removeAttribute('tabindex');
      c.setAttribute('x', Math.round(r.left - box.left));
      c.setAttribute('y', cell.svg === f.head ? 0 : Math.round(r.top - box.top) + up);
      out.append(c);
    }
    return { node: out, text: new XMLSerializer().serializeToString(out), width: box.width, height: high };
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
    // A figure with no axes, as after clf, has nothing to save.
    if (!f.axes.size) { say(fill(s.export_none, { name: f.name }), 'alisti__error'); log.scrollTop = log.scrollHeight; return; }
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
    // A picture the browser cannot draw or encode, as one too large, is told.
    const lost = () => { say(fill(s.export_fail, { name: f.name, kind: kind.toUpperCase() }), 'alisti__error'); log.scrollTop = log.scrollHeight; };
    const img = new Image();
    img.onerror = lost;
    img.onload = () => {
      const canvas = document.createElement('canvas');
      canvas.width = Math.round(width * 2);
      canvas.height = Math.round(height * 2);
      const ctx = canvas.getContext('2d');
      ctx.scale(2, 2);
      ctx.drawImage(img, 0, 0);
      const jpg = kind === 'jpg';
      canvas.toBlob((blob) => (blob ? download(blob, `${file}.${jpg ? 'jpg' : 'png'}`) : lost()), jpg ? 'image/jpeg' : 'image/png', 0.92);
    };
    img.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(text)}`;
  };

  // A new figure tab with an m×n grid of axes. As in MATLAB, it takes the lowest number not in use.
  // at: the number of a figure that a session brings back.
  const addFigure = (m = 1, k = 1, at = 1) => {
    const used = new Set(figs.keys());
    let n = at;
    while (used.has(n)) n += 1;
    const name = fill(s.plot, { n });
    const id = `alisti-plot-${n}`;
    const panel = el('div', 'alisti__panel alisti__panel--plot');
    panel.id = id;
    panel.setAttribute('role', 'tabpanel');
    const box = el('div', 'alisti__chart');
    const tools = el('div', 'alisti__plot-tools');
    const grid = el('div', 'alisti__figure');
    grid.style.gridTemplateColumns = `repeat(${k}, minmax(0, 1fr))`;
    const details = el('details', 'alisti__data');
    details.append(el('summary', '', s.data));
    const tables = el('div');
    details.append(tables);
    // The title over all the axes, from sgtitle.
    const head = svg('svg', { class: 'alisti__sgtitle' });
    head.style.display = 'none';
    box.append(tools, head, grid, details);
    panel.append(box);
    const f = { n, name, rows: m, cols: k, place: 1, axes: new Map(), cells: new Map(), cmap: null, map: null, sgtitle: '', sgtitleStyle: undefined, head, panel, box, grid, details, tables, W: 0, room: 0, narrow: false };
    for (const kind of ['svg', 'pdf', 'png', 'jpg']) {
      const b = el('button', 'btn btn--ghost btn--sm', kind.toUpperCase());
      b.type = 'button';
      b.setAttribute('aria-label', fill(s.save_plot, { name, kind: kind.toUpperCase() }));
      b.addEventListener('click', () => save(f, kind));
      tools.append(b);
    }
    // Drawn when the panel is shown and each time its size changes.
    // A figure that cannot be drawn, as one that a session brought with data Alisti does not know, closes, and a line
    // says so. Without this it would fail again at each change of size, with nothing said.
    const later = () => {
      try {
        fit(f);
      } catch {
        if (figs.get(n) !== f) return;
        closePlot(n);
        say(fill(s.plot_lost, { n }), 'alisti__error');
      }
    };
    const watch = new ResizeObserver(later);
    watch.observe(grid);
    watch.observe(panel);
    details.addEventListener('toggle', later);
    figs.set(n, f);
    turnTo(n);
    // The layout puts the tab among the plots, in number order.
    screen.add(L.plotKey(n), name, panel, fill(s.close, { name }));
    return f;
  };
  // Where each cell of a figure goes. Places count along the rows, as in MATLAB. When the axes of a grid would be
  // less than SLIM px wide each, as two side by side on a phone, the grid becomes one column, in the order of the
  // places. A grid of two columns in a panel of 500 px stays a grid.
  const SLIM = 220;
  const place = (f) => {
    f.grid.style.gridTemplateColumns = `repeat(${f.narrow ? 1 : f.cols}, minmax(0, 1fr))`;
    const order = [...f.cells.keys()].sort((a, b) => a - b);
    for (const [p, cell] of f.cells) {
      cell.div.style.gridRow = String(f.narrow ? order.indexOf(p) + 1 : Math.floor((p - 1) / f.cols) + 1);
      cell.div.style.gridColumn = String(f.narrow ? 1 : ((p - 1) % f.cols) + 1);
    }
  };
  // The cell of axes p, made on first use.
  const cellOf = (f, p) => {
    if (f.cells.has(p)) return f.cells.get(p);
    const div = el('div', 'alisti__axes');
    const root = svg('svg', { role: 'img', class: 'alisti__svg', tabindex: '0' });
    const tip = el('div', 'alisti__tip');
    tip.hidden = true;
    div.append(root, tip);
    f.grid.append(div);
    const cell = { div, svg: root, tip };
    f.cells.set(p, cell);
    place(f);
    if (!f.axes.has(p)) f.axes.set(p, newAxes(f.cmap));
    hover({ get series() { return f.axes.get(p).series; }, get legend() { return f.axes.get(p).legend; } }, cell);
    return cell;
  };
  // The panel height left below the tools and the data, split among the rows: each axes 160 px or more, and at most
  // 0.8 of its width. In one column, as on a phone, each axes is 200 px or more and the panel scrolls.
  const fit = (f, force = false) => {
    const width = f.grid.clientWidth;
    if (!width || f.panel.hidden) return;
    const narrow = f.cols > 1 && (width - 16 * (f.cols - 1)) / f.cols < SLIM;
    if (narrow !== f.narrow) {
      f.narrow = narrow;
      place(f);
      force = true;
    }
    const rows = narrow ? Math.max(1, f.cells.size) : f.rows;
    if (f.sgtitle) {
      const tall = Math.max(30, Math.ceil(sizeOf(f.sgtitleStyle, 16) * 1.25 + 10)) + moreLines(f.sgtitle, sizeOf(f.sgtitleStyle, 16));
      f.head.style.display = 'block';
      f.head.setAttribute('width', Math.round(width));
      f.head.setAttribute('height', tall);
      f.head.replaceChildren();
      const p = fitted(measurer(f.head), f.sgtitle, 'alisti__title alisti__title--all', width / 2, 4, width - 4, worded(f.sgtitleStyle));
      written(f.head, p.text, { class: 'alisti__title alisti__title--all', x: p.at, y: tall - 10, 'text-anchor': 'middle', ...worded(f.sgtitleStyle) }, sizeOf(f.sgtitleStyle, 16), 1);
    }
    const style = getComputedStyle(f.panel);
    const room = f.panel.clientHeight - parseFloat(style.paddingTop) - parseFloat(style.paddingBottom)
      - (f.box.offsetHeight - f.grid.offsetHeight) + (f.details.open ? f.tables.offsetHeight : 0) - 8;
    if (!force && Math.round(width) === f.W && Math.round(room) === f.room) return;
    f.W = Math.round(width);
    f.room = Math.round(room);
    const gap = 16;
    for (const [p, cell] of f.cells) {
      const W = Math.round(cell.div.clientWidth);
      const each = (room - gap * (rows - 1)) / rows;
      // A plot in a small group, as when the plots are shared, goes down to 96 px, so it fits with no scroll.
      const H = Math.round(Math.max(narrow ? 200 : rows > 1 ? 160 : 96, Math.min(W * 0.8, each)));
      if (cell.hide) cell.hide();
      drawAxes(f.axes.get(p), cell, W, H, f.name);
    }
  };
  // A run sends its events in groups, and the screen shows nothing before a group ends. So a figure that several
  // events of a group change is drawn once, at the end of the group: later holds the figures to draw then, and is
  // null outside a group, when a figure is drawn at once.
  let later = null;
  const redrawNow = (f) => {
    dataTables(f);
    fit(f, true);
  };
  const redraw = (f) => {
    for (const p of f.axes.keys()) cellOf(f, p);
    if (later) later.add(f);
    else redrawNow(f);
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
      if (a.polar || a.view || a.pie) say(s.cross_flat, 'alisti__error');
      else a.crosses.push({ d: kind[0], ...all[0], ...(a.yy && { side: a.side }) });
      showPlot(f);
      redraw(f);
      return { f, fresh };
    }
    if (kind === 'text') {
      const fresh = !figs.get(current);
      const { f, a } = currentAxes();
      a.texts.push({ ...all[0], ...(a.yy && { side: a.side }) });
      showPlot(f);
      redraw(f);
      return { f, fresh };
    }
    let series = all;
    let f = figs.get(current);
    let a = f && f.axes.get(f.place);
    const polar = kind === 'polarplot';
    const pie = kind === 'pie';
    // yyaxis takes flat plots only. With hold off, a plot starts its side over and leaves the other. patch adds to the axes with hold off
    // too, as MATLAB.
    const twoSides = Boolean(a && a.yy) && !polar && !pie && !SOLID.has(kind) && !SHADED.has(kind) && kind !== 'barh';
    const held = Boolean(a && a.hold);
    const keep = held || kind === 'patch' || twoSides;
    // After figure(n), the plot goes in that figure, in the place of what it shows.
    const fresh = !f || (!keep && ((f.rows * f.cols === 1 && a && a.series.length > 0 && !f.again) || (f.chart && !inner)));
    // A new tab takes the place of the figure that MATLAB would draw over, so it keeps its color map.
    if (fresh) { const { cmap = null, map = null } = f || {}; f = addFigure(); Object.assign(f, { cmap, map }); a = undefined; }
    if (a && keep && a.series.length && (a.polar !== polar || a.pie || pie || (a.yy && !twoSides))) {
      say(s.polar_mix, 'alisti__error');
      return { f, fresh: false };
    }
    if (twoSides && a && !held && kind !== 'patch') {
      const other = (v) => (v.side === 'right') !== (a.side === 'right');
      for (const list of ['series', 'texts', 'crosses']) a[list] = a[list].filter(other);
      if (a.side === 'right') a.right = newSide();
      else { delete a.limits.y; delete a.ticks.y; delete a.names.y; Object.assign(a, { logy: false, ylabel: '', ylabelStyle: undefined }); }
      if (kind === 'loglog' || kind === 'semilogx') a.logx = true;
      if (kind === 'loglog' || kind === 'semilogy') (a.side === 'right' ? a.right : a).logy = true;
    }
    if (!a || !keep) {
      a = newAxes(f.cmap);
      a.logx = kind === 'loglog' || kind === 'semilogx';
      a.logy = kind === 'loglog' || kind === 'semilogy';
      // plot3, surf and mesh turn to MATLAB's 3-D view; imagesc puts row 1 at the top.
      if (SOLID.has(kind)) a.view = figure.VIEW3;
      a.reverse = kind === 'imagesc';
      f.axes.set(f.place, a);
    }
    a.polar = polar;
    a.pie = pie && series.length > 0;
    // An axes takes 9 lines (styled); the others are left out, with a note. imagesc, surf, mesh, contour and contourf
    // take their colors from the map, so they do not count.
    const lines = a.series.filter((v) => v.k >= 0).length;
    const toned = SHADED.has(kind) || pie || Boolean(series[0] && shaded({ ...series[0], kind }));
    if (!toned && lines + series.length > MAX_SERIES) {
      say(fill(s.series_skip, { n: MAX_SERIES }), 'alisti__error');
      series = series.slice(0, MAX_SERIES - lines);
    }
    for (const sr of series) {
      // k counts the lines, markers and bars, which take a color and a legend entry; colored series have k = -1.
      const k = toned && !pie ? -1 : a.series.filter((v) => v.k >= 0).length;
      const add = { ...sr, kind, k, color: k < 0 ? 'var(--color-text)' : sr.spec.color ? inkOf(sr.spec.color) : COLORS[k % 3] };
      if (pie) add.name = inOne(sr.label);
      // Each side of yyaxis has one color, and its lines differ by their dashes.
      if (a.yy) {
        add.side = a.side;
        const turn = a.series.filter((v) => v.side === a.side || (a.side === 'left' && !v.side)).length;
        if (!sr.spec.color) add.color = COLORS[a.side === 'right' ? 1 : 0];
        if (sr.spec.line === '-') add.spec = { ...sr.spec, line: TURNS[turn % 4] };
      } else if (k >= 0 && sr.spec && !BARS.has(kind) && !['fill', 'patch', 'boxplot', 'pie'].includes(kind)) add.spec = styled(sr.spec, k);
      // Stacked bars stand on foot. barh has its places on y.
      if (BARS.has(kind) && sr.y0) add.foot = sr.y0;
      if (kind === 'barh') Object.assign(add, { x: sr.y, y: sr.x });
      if (sr.clim) a.limits.c = Array.from(sr.clim);
      if (kind === 'imagesc') Object.assign(add, { dx: cellStep(sr.x, sr.cols), dy: cellStep(sr.y, sr.rows) });
      a.series.push(add);
    }
    // A plot after title(...) on an empty axes, with hold off, starts it over, as in MATLAB.
    f.again = false;
    showPlot(f);
    redraw(f);
    return { f, fresh };
  };
  // title, labels, legend, grid, hold, axis, subplot, colorbar, colormap, shading and view.
  const change = (c) => {
    // hold belongs to the current axes, as MATLAB, and makes them when there are none. A new figure, a new subplot and
    // a plot with hold off start with hold off. The two plots of bode and margin hold together.
    if ('hold' in c) {
      const fresh = !figs.get(current);
      const { f, a } = currentAxes();
      const on = c.hold === 'toggle' ? !a.hold : c.hold;
      for (const v of f.chart ? f.axes.values() : [a]) v.hold = on;
      showPlot(f);
      redraw(f);
      return fresh ? f : null;
    }
    // clf empties the current figure: no axes, no title, hold off. With no figure it opens one, as MATLAB.
    if ('clf' in c) {
      const fresh = !figs.get(current);
      const f = figs.get(current) || addFigure();
      for (const cell of f.cells.values()) cell.div.remove();
      f.cells.clear();
      f.axes.clear();
      Object.assign(f, { rows: 1, cols: 1, place: 1, chart: false, sgtitle: '', sgtitleStyle: undefined, W: 0, again: false, narrow: false });
      f.grid.style.gridTemplateColumns = 'repeat(1, minmax(0, 1fr))';
      f.head.style.display = 'none';
      showPlot(f);
      redraw(f);
      return fresh ? f : null;
    }
    if ('subplot' in c) {
      const [m, k, p] = c.subplot;
      let f = figs.get(current);
      // A figure with nothing drawn, as the one that figure opens, takes the grid asked, as in MATLAB.
      const blank = f && !f.chart && !f.sgtitle && [...f.axes.values()].every((a) => !a.series.length);
      const other = f && (f.rows !== m || f.cols !== k);
      const held = Boolean(f) && [...f.axes.values()].some((a) => a.hold);
      const fresh = !f || (!blank && (other || (c.chart ? c.chart === 'new' && !(f.chart && held) : f.chart)));
      if (fresh) f = addFigure(m, k);
      else if (other) {
        for (const cell of f.cells.values()) cell.div.remove();
        f.cells.clear();
        f.axes.clear();
        Object.assign(f, { rows: m, cols: k, W: 0, narrow: false });
        f.grid.style.gridTemplateColumns = `repeat(${k}, minmax(0, 1fr))`;
        // hold on before bode or margin, on an empty figure, holds their two plots.
        if (c.chart && held) for (let q = 1; q <= m * k; q++) f.axes.set(q, { ...newAxes(f.cmap), hold: true });
      }
      if (c.chart) f.chart = true;
      f.place = p;
      f.again = false;
      // The axes show at once, empty, as in MATLAB.
      cellOf(f, p);
      showPlot(f);
      redraw(f);
      return fresh ? f : null;
    }
    const fresh = !figs.get(current);
    const { f, a } = currentAxes();
    // The y axis that yyaxis chose: that of the axes, or the one on the right.
    const right = a.yy && a.side === 'right';
    const word = Object.keys(c).find((v) => ['title', 'xlabel', 'ylabel', 'zlabel', 'sgtitle'].includes(v));
    // What MATLAB refuses on polar axes: the limits, ticks, labels and scales of x, y and z, view, and axis equal.
    const flat = ('limits' in c && ['x', 'y', 'z'].includes(c.limits[0])) || 'ticks' in c || 'ticklabels' in c || 'scale' in c || 'view' in c
      || ['xlabel', 'ylabel', 'zlabel'].includes(word) || c.axis === 'equal';
    if (a.polar && flat) {
      say(s.polar_flat, 'alisti__error');
      return fresh ? f : null;
    }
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
      // With yyaxis right, auto and tight change x and the y axis on the right, as MATLAB. The left one keeps its limits.
      else if (c.axis === 'auto' && right) { delete a.limits.x; delete a.right.limits.y; }
      else if (c.axis === 'tight' && right) { a.limits.x = 'tight'; a.right.limits.y = 'tight'; }
      else if (c.axis === 'auto') a.limits = kept;
      else if (c.axis === 'tight') a.limits = { ...kept, x: 'tight', y: 'tight', z: 'tight' };
      else if (right) { a.limits.x = c.axis.slice(0, 2); a.right.limits.y = c.axis.slice(2, 4); } else a.limits = { ...a.limits, x: c.axis.slice(0, 2), y: c.axis.slice(2, 4), ...(c.axis.length > 4 && { z: c.axis.slice(4) }) };
    }
    else if ('limits' in c) {
      const [d, v] = c.limits;
      // rlim and thetalim need polar axes, as MATLAB, also before anything is drawn.
      if ((d === 'r' || d === 'theta') && !a.polar) say(s.limits_polar, 'alisti__error');
      else if (v === 'auto') delete (right && d === 'y' ? a.right : a).limits[d];
      else (right && d === 'y' ? a.right : a).limits[d] = v;
    } else if ('colormap' in c) {
      // One map for every axes of the figure, as MATLAB.
      f.cmap = c.colormap && cssMap(c.colormap);
      for (const v of f.axes.values()) v.cmap = f.cmap;
    } else if ('shading' in c) for (const sr of a.series) sr.shading = c.shading;
    else if ('ticks' in c || 'ticklabels' in c) {
      const [d, v] = c.ticks || c.ticklabels;
      const to = (right && d === 'y' ? a.right : a)[c.ticks ? 'ticks' : 'names'];
      if (v === 'auto') delete to[d];
      else to[d] = v;
    } else if ('scale' in c) (right && c.scale[0] === 'y' ? a.right : a)[`log${c.scale[0]}`] = c.scale[1] === 'log';
    else if ('yyaxis' in c) {
      const solid = a.view || a.series.some((sr) => shaded(sr) || sr.z || sr.kind === 'barh');
      if (a.polar || a.pie || solid) say(s.yy_flat, 'alisti__error');
      else Object.assign(a, { yy: true, side: c.yyaxis });
    } else if (word && !c.legend) {
      // A new text takes the usual look unless it says another.
      const to = word === 'sgtitle' ? f : word === 'ylabel' && right ? a.right : a;
      Object.assign(to, { [`${word}Style`]: undefined }, c);
      if (word === 'sgtitle' && !c.sgtitle) f.head.style.display = 'none';
    } else Object.assign(a, c);
    showPlot(f);
    redraw(f);
    return fresh ? f : null;
  };
  const closePlot = (n, focus = false) => {
    const f = figs.get(Number(n));
    if (!f) return null;
    // The tab that comes to the front in its place, when it is a plot, becomes the current figure (onSelect).
    screen.remove(L.plotKey(n), focus);
    figs.delete(Number(n));
    const at = order.indexOf(Number(n));
    if (at >= 0) order.splice(at, 1);
    // As in MATLAB, the figure that was the current one before it takes its place.
    if (current === Number(n)) current = order.length ? order[order.length - 1] : null;
    return f.name;
  };

  // MATLAB's close: close closes the current plot, close all every plot, close(n) plot n. The engine reads them.
  const closeCommand = (which) => {
    const open = [...figs.keys()].sort((a, b) => a - b);
    // As in MATLAB, close all with no plot open does nothing.
    if (which === 'all' && !open.length) return;
    if (which === null && !figs.has(current)) { say(s.close_none, 'alisti__note'); return; }
    // MATLAB stops at close(n) when plot n is not open. The plots are in the page, so the page says it and goes on.
    if (typeof which === 'number' && !figs.has(which)) { say(fill(s.close_missing, { n: which }), 'alisti__error'); return; }
    const names = (which === 'all' ? open : [which === null ? current : which]).map((n) => closePlot(n));
    say(fill(s.close_done, { text: names.join(', ') }), 'alisti__note');
  };
  // figure opens a new, empty figure, as MATLAB, and the next plot goes in it. figure(n) shows plot n when it is open,
  // and the next plot is drawn there. When it is not open, it opens with that number.
  const figureCommand = (c) => {
    if ('close' in c) { closeCommand(c.close); return; }
    const old = c.open === null ? null : figs.get(c.open);
    if (old) {
      turnTo(old.n);
      old.again = true;
      showPlot(old);
      return;
    }
    const fig = addFigure(1, 1, c.open === null ? 1 : c.open);
    cellOf(fig, 1);
    redraw(fig);
    say(fill(s.plot_done, { n: fig.n }), 'alisti__note');
  };

  // clear, done by the worker: clear deletes every variable, clear a b deletes a and b, as MATLAB.
  const cleared = ({ names, missing, all }) => {
    if (all) say(s.clear_all, 'alisti__note');
    if (names.length) say(fill(s.clear_done, { text: names.join(', ') }), 'alisti__note');
    // MATLAB says nothing of a name that is not there. Alisti notes it, and goes on.
    if (missing.length) say(fill(s.clear_missing, { text: missing.join(', ') }), 'alisti__note');
  };

  // Commands of the page have MATLAB's names: clc clears the screen, format short and format long set how numbers
  // show, help lists what Alisti does, help name and doc name show name in the Doc tab. The worker finds them, with
  // clear, which it runs itself. figure, close, clf and hold are statements, which the engine reads.
  // format short or format long, as MATLAB; format alone goes back to the start, the exact text. format compact and
  // format loose change the blank lines in MATLAB, which Alisti does not write: they do nothing.
  const FORMAT = /^format(?:\s+(short|long|compact|loose))?$/;
  const HELP = /^(help|doc)(?:\s+(\S+))?$/;
  const pageCommand = (command) => {
    if (command === 'clc') { log.replaceChildren(); open = null; return; }
    const h = HELP.exec(command);
    if (h) {
      if (h[1] === 'help' && !h[2]) help();
      else docOf(h[2] || '');
      return;
    }
    const f = FORMAT.exec(command);
    if (f) {
      if (f[1] === 'compact' || f[1] === 'loose') return;
      formatShort = f[1] === 'short';
      showMemory();
      return;
    }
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
    if (r.figure && !r.draw && ('open' in r.figure || 'close' in r.figure)) { figureCommand(r.figure); return; }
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
      else if (v && v.char) for (let i = 0; i < v.rows; i++) say(matrix.letters(v.data.subarray(i * v.cols, (i + 1) * v.cols)), 'alisti__print');
      else if (show(v) === null) grid('', v);
      else if (!(v && (v.data || matrix.isTyped(v)) && !matrix.numel(v))) say(show(v), 'alisti__result');
      return;
    }
    const result = (label, value) => {
      const shown = show(value);
      // The class of a single or integer value follows it: x = 5 (int8).
      const kind = matrix.isTyped(value) ? ` (${value.kind})` : '';
      if (shown === null) grid(`${label}${kind}`, value);
      else say(`${label} ${shown}${kind}`, 'alisti__result');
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
    const width = rows[0].map((_, k) => rows.reduce((most, r) => Math.max(most, r[k].length), 0));
    say(rows.map((r) => r.map((cell, k) => (k === 2 ? cell.padStart(width[k]) : cell.padEnd(width[k]))).join('   ').trimEnd()).join('\n'), 'alisti__print');
  };
  // save: the file the worker wrote, as a download.
  const savedFile = ({ file, n, text }) => {
    const url = URL.createObjectURL(new Blob([text], { type: 'text/plain;charset=utf-8' }));
    const a = document.createElement('a');
    a.href = url;
    a.download = file;
    document.body.append(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    say(fill(n === 1 ? s.save_done_one : s.save_done, { n, name: file }), 'alisti__note');
  };
  // An error, with its line in a script. The column counts from the start of the line.
  const failed = (e, job) => {
    // An error has to be read: the command line shows, also when it was hidden.
    if (!screen.inFront('cmd')) screen.show('cmd');
    const message = Alisti.language.message(e, s.errors);
    say(job && job.script && e.line ? fill(s.run_error, { n: e.line, text: message }) : message, 'alisti__error');
  };

  // ----- the worker: lines and scripts run there, one at a time, in the order they came -----
  // The addresses of alisti/src/, with the version of this build, for the worker to load.
  const scripts = [...document.querySelectorAll('script[src]')].map((x) => x.src).filter((src) => /\/alisti\/src\/\w+\.js/.test(src));
  // Stop is next to the command line and next to Run in the Editor: one of them is in reach when the other panel is hidden
  // or behind a tab.
  const stopButtons = [$('alisti-stop'), $('alisti-stop-editor')];
  const runButton = $('alisti-run');
  let worker = null;
  let crashed = null; // set below: what the page does when the worker breaks
  const queue = []; // jobs not sent yet: { echo, source, script, ran }
  let job = null; // the job the worker runs
  let shown = null; // the timer that shows Stop
  const start = () => {
    const w = new Worker(root.dataset.worker);
    // Messages of a worker that Stop ended are dropped.
    w.onmessage = ({ data }) => { if (w === worker) { broken = 0; receive(data); } };
    // A worker that cannot load a file of the engine, or that breaks outside a run, would leave the page busy for good.
    const broke = (e) => {
      if (e && e.preventDefault) e.preventDefault();
      // A file that is not found gives an error with no message: the name of the worker says where it was.
      if (w === worker) crashed(String((e && e.message) || 'alisti-worker.js'));
    };
    w.onerror = broke;
    w.onmessageerror = broke;
    w.postMessage({ type: 'init', scripts, errors: s.errors });
    worker = w;
  };
  // Stop shows only when a run takes more than a moment, so a quick line does not make it blink.
  const busy = (on) => {
    clearTimeout(shown);
    runButton.disabled = on;
    runButton.setAttribute('aria-busy', on ? 'true' : 'false');
    if (on) shown = setTimeout(() => { for (const b of stopButtons) b.hidden = false; }, 300);
    else for (const b of stopButtons) b.hidden = true;
  };
  const next = () => {
    job = queue.shift() || null;
    if (!job) { busy(false); return; }
    busy(true);
    if (job.echo) say(job.echo, 'alisti__echo');
    if (!worker) begin();
    worker.postMessage({ type: 'run', source: job.source, map: figs.has(current) ? figs.get(current).map : null });
  };
  const submit = (j) => {
    queue.push(j);
    if (!job) next();
  };
  // One result that the page fails to show must not take the others with it, nor the memory: the page says so and goes on.
  const guarded = (show_) => {
    try {
      show_();
    } catch (err) {
      failed({ code: 'internal', pos: 0, text: String(err && err.message), count: 0, at: 0 }, null);
    }
  };
  const receive = (data) => {
    if (data.type === 'events') {
      later = new Set();
      for (const ev of data.events) {
        guarded(() => {
          // The variables of a session come back with nothing shown. Its error goes to the note of the session.
          if (job && job.session) { if (ev.e === 'error') job.error = ev; return; }
          if (ev.e === 'stmt') display(ev.r, ev.text);
          else if (ev.e === 'cmd') pageCommand(ev.text);
          // What a solve noted, as the dependent columns of A \ b, where MATLAB warns.
          else if (ev.e === 'note') { for (const n of ev.notes) if (s.notes[n.code]) say(fill(s.notes[n.code], n), 'alisti__note'); }
          else if (ev.e === 'clear') { if (!job || !job.quiet) cleared(ev); }
          else if (ev.e === 'who') { if (ev.vars.length) say(`${s.who}\n${ev.vars.map((v) => v.name).join('  ')}`, 'alisti__print'); }
          else if (ev.e === 'whos') whos(ev.vars);
          else if (ev.e === 'save') savedFile(ev);
          else if (ev.e === 'error') failed(ev, job);
        });
      }
      const drawn = later;
      later = null;
      for (const f of drawn) if (figs.get(f.n) === f) guarded(() => redrawNow(f));
      if (data.memory) {
        guarded(() => {
          const live = (v) => ({ ...v, live: matrix.unpack(v.value), ...(v.parts && { parts: v.parts.map(live) }) });
          // A variable that did not change comes with no value: the row the page has stays.
          const had = new Map(mem.vars.map((v) => [v.name, v]));
          mem = { ...data.memory, vars: data.memory.vars.map((v) => (v.same ? had.get(v.name) : live(v))).filter(Boolean) };
          showMemory(data.changed);
        });
      }
      // The log keeps its last 2000 lines, so a long loop that prints does not slow the page.
      while (log.childElementCount > 2000) log.firstElementChild.remove();
      log.scrollTop = log.scrollHeight;
    } else if (data.type === 'done') {
      if (job && job.script && data.ok) say(fill(job.ran === 1 ? s.run_done_one : s.run_done, { n: job.ran, name: job.script }), 'alisti__note');
      log.scrollTop = log.scrollHeight;
      // then: what a session does once its variables are back, or when they stopped at an error.
      const then = job && job.then;
      const error = job && job.error;
      next();
      if (then) then(data.ok, error);
    }
  };
  // A new worker, with the variables the page has.
  const begin = () => {
    start();
    if (mem.vars.length) worker.postMessage({ type: 'restore', vars: mem.vars.map((v) => [v.name, v.value]) });
  };
  // Ends the worker and what waits for it, and starts a new one.
  const restart = () => {
    worker.terminate();
    const waiting = [job, ...queue].filter((j) => j && j.then);
    queue.length = 0;
    job = null;
    busy(false);
    open = null;
    begin();
    return waiting;
  };
  // The worker broke: the page says so and is free again. When the new worker breaks too, as when a file of the engine
  // does not load, the page is left with none, and says nothing more. The next line typed starts one, and is told if
  // that one breaks.
  let broken = 0;
  crashed = (text) => {
    const typed = job !== null;
    broken += 1;
    if (broken > 2 && !typed) {
      worker.terminate();
      worker = null;
      return;
    }
    const waiting = restart();
    if (broken === 1 || typed) failed({ code: 'internal', pos: 0, text, count: 0, at: 0 }, null);
    for (const j of waiting) j.then(false);
    log.scrollTop = log.scrollHeight;
  };
  // Stop ends the worker and starts a new one with the variables it had at its last message, 100 ms old at most, or up
  // to 2 s old when they are large. Lines waiting to run are dropped.
  const stop = (from) => {
    if (!job) return;
    const waiting = restart();
    say(s.stopped, 'alisti__error');
    for (const j of waiting) j.then(false);
    log.scrollTop = log.scrollHeight;
    // The focus stays where Stop was asked: in the Editor, or on the command line.
    (from === 'editor' ? code : input).focus({ preventScroll: true });
  };
  stopButtons[0].addEventListener('click', () => stop());
  stopButtons[1].addEventListener('click', () => stop('editor'));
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
    draft = '';
    input.value = '';
    // load opens a file now, while the key press allows it, then runs it as a script.
    if (LOAD.test(text)) {
      say(`› ${text}`, 'alisti__echo');
      loadInput.click();
      return;
    }
    run(text);
  });
  // Several lines pasted run in order, as in the command window of MATLAB: each one joins the history, and what comes
  // after the last line break stays in the line. An input holds one line, so without this they would become one.
  input.addEventListener('paste', (e) => {
    const text = e.clipboardData ? e.clipboardData.getData('text') : '';
    if (!/[\r\n]/.test(text)) return;
    e.preventDefault();
    const lines = (input.value.slice(0, input.selectionStart) + text + input.value.slice(input.selectionEnd)).split(/\r\n|\r|\n/);
    const rest = lines.pop();
    const whole = lines.filter((line) => line.trim());
    for (const line of whole) if (history[history.length - 1] !== line) history.push(line);
    keepHistory();
    back = history.length;
    draft = '';
    input.value = rest;
    input.setSelectionRange(rest.length, rest.length);
    if (whole.length) run(whole.join('\n'));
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
    if (text === null || text.includes('\0')) { say(fill(s.load_error, { name: file.name }), 'alisti__error'); return; }
    submit({ echo: null, source: text, script: file.name, ran: codeLines(text) });
  });
  // Tab completes a name: a variable, a function or a command. With several, it goes as far as they agree, then
  // lists them. With nothing to complete, Tab moves on, as usual.
  const COMMANDS = ['clc', 'clear', 'clearvars', 'doc', 'format', 'help', 'load', 'save', 'who', 'whos'];
  const allNames = () => {
    const E = Alisti.engine;
    const tables = [Alisti.functions.functions, Alisti.functions.constants, E.SPECIAL, E.DATA, E.TEXT, E.FIGURE, E.LOGIC, E.NUMERIC, E.COMPLEX, E.ARRAY, E.BITS, E.CELLS, E.STRINGS, E.FUZZY, E.NUMBERS, E.SOLVE, E.INTERP, E.SETS, E.HELPERS, E.LANGUAGE, E.STATS, E.SIGNAL, E.CONTROL, E.OPTIM, E.PATTERN, E.TYPES];
    return [...new Set([...mem.vars.map((v) => v.name), ...tables.flatMap(Object.keys), ...E.KEYWORDS, ...COMMANDS])].sort();
  };
  const complete = (e) => {
    const at = input.selectionStart;
    if (at !== input.selectionEnd) return;
    const m = /[A-Za-z_][A-Za-z0-9_]*$/.exec(input.value.slice(0, at));
    if (!m) return;
    const found = allNames().filter((n) => n.startsWith(m[0]));
    if (!found.length) return;
    let common = found[0];
    for (const n of found) while (!n.startsWith(common)) common = common.slice(0, -1);
    // Tab stays in the line only when it adds letters or lists names. A word that is already whole lets it move on.
    if (common.length > m[0].length) {
      e.preventDefault();
      input.setRangeText(common.slice(m[0].length), at, at, 'end');
    } else if (found.length > 1) {
      e.preventDefault();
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
    // The line being typed is kept, and comes back below the last line of the history.
    if (back === history.length) draft = input.value;
    back = Math.max(0, Math.min(history.length, back + step));
    input.value = history[back] ?? draft;
    input.setSelectionRange(input.value.length, input.value.length);
  });
  // A click on the console goes to the input, unless it selects text.
  consoleBox.addEventListener('click', () => { if (!String(window.getSelection())) input.focus({ preventScroll: true }); });

  // ----- doc tab: the syntax and every function, each example with a Run button -----
  const docSearch = $('alisti-doc-search');
  const docPanel = $('alisti-doc');
  const entries = [...docPanel.querySelectorAll('.alisti__doc-entry')];
  // Every word typed must be somewhere in the entry: its name, call forms or text.
  // The entry with the name typed comes first, then the names that start with it, the names that hold it, and the
  // entries that only mention it. A section goes up with its best entry. With nothing typed the Doc is in its own order.
  const docList = $('alisti-doc-list');
  const sections = [...docPanel.querySelectorAll('.alisti__doc-section')].map((node) => ({ node, entries: [...node.querySelectorAll('.alisti__doc-entry')] }));
  const rankOf = (e, q) => {
    const names = e.dataset.names.toLowerCase().split(' ');
    return !q ? 0 : names.includes(q) ? 0 : names.some((n) => n.startsWith(q)) ? 1 : names.some((n) => n.includes(q)) ? 2 : 3;
  };
  docSearch.addEventListener('input', () => {
    const words = docSearch.value.toLowerCase().split(/\s+/).filter(Boolean);
    const q = words.join(' ');
    let found = 0;
    for (const sec of sections) {
      sec.best = 4;
      for (const e of sec.entries) {
        const on = words.every((w) => e.dataset.search.includes(w));
        e.hidden = !on;
        found += on;
        e.rank = on ? rankOf(e, q) : 4;
        sec.best = Math.min(sec.best, e.rank);
      }
      sec.node.hidden = sec.best === 4;
      // sort keeps the order of the Doc among entries of the same rank.
      sec.node.append(...[...sec.entries].sort((a, b) => a.rank - b.rank));
    }
    docList.append(...[...sections].sort((a, b) => a.best - b.best).map((sec) => sec.node));
    $('alisti-doc-none').hidden = found > 0;
  });
  // help name and doc name: the Doc tab comes to the front with name in its search, at the entry of that name. doc
  // alone shows the whole tab.
  const docOf = (name) => {
    screen.show('doc');
    docSearch.value = name;
    docSearch.dispatchEvent(new Event('input'));
    if (!name) return;
    const hit = entries.find((e) => e.dataset.names.split(' ').includes(name));
    if (hit) hit.scrollIntoView({ block: 'start' });
    else say(fill(entries.some((e) => !e.hidden) ? s.doc_near : s.doc_missing, { name }), 'alisti__note');
  };
  // The section links scroll the panel, and leave the address alone: #code= links use it.
  const toSection = (id) => {
    const target = $(id);
    target.scrollIntoView({ block: 'start', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
    target.querySelector('h2').setAttribute('tabindex', '-1');
    target.querySelector('h2').focus({ preventScroll: true });
  };
  docPanel.querySelector('.alisti__doc-nav').addEventListener('click', (e) => {
    const a = e.target.closest('a');
    if (!a) return;
    e.preventDefault();
    toSection(a.getAttribute('href').slice(1));
  });
  // In a narrow panel the sections are a list. It goes back to its first line, which names it, after each choice.
  const docPick = $('alisti-doc-pick');
  docPick.addEventListener('change', () => {
    const id = docPick.value;
    docPick.value = '';
    if (id && !$(id).hidden) toSection(id);
  });
  // The header of the Doc stays on top, and its height changes with the width: sections and entries stop below it.
  const docTop = docPanel.querySelector('.alisti__doc-top');
  new ResizeObserver(() => { if (docTop.offsetHeight) docPanel.style.setProperty('--doc-top', `${docTop.offsetHeight}px`); }).observe(docTop);
  // Run: a line goes through the command line, as if typed, so it joins the history. A block of lines runs as a
  // script. On a phone the command line is above the tabs, so it comes into view.
  docPanel.addEventListener('click', (e) => {
    const button = e.target.closest('.alisti__doc-run');
    if (!button) return;
    const text = button.dataset.code;
    showLog('doc');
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
  // What the Editor has to say goes next to its buttons, and on the command line, which may be out of sight.
  const editorStatus = $('alisti-editor-status');
  const tell = (text, kind = 'alisti__note') => {
    say(text, kind);
    log.scrollTop = log.scrollHeight;
    editorStatus.textContent = text;
    editorStatus.className = `alisti__status ${kind}`;
    editorStatus.hidden = false;
  };
  // The files stay in this browser. When it has no room, or keeps nothing, as a private window may, the Editor says so
  // once.
  let keepTimer = 0;
  let keepFailed = false;
  const keepScript = () => {
    clearTimeout(keepTimer);
    files[active].text = code.value;
    const kept = { files: files.map((f) => ({ name: f.name, code: f.text, clean: f.text === f.clean })), active };
    try {
      localStorage.setItem(SCRIPT_KEY, JSON.stringify(kept));
      keepFailed = false;
    } catch {
      if (!keepFailed) tell(s.keep_fail, 'alisti__error');
      keepFailed = true;
    }
  };
  // While the user types, the files are written a moment after the last key, and when the page goes away.
  const keepSoon = () => {
    clearTimeout(keepTimer);
    keepTimer = setTimeout(keepScript, 400);
  };
  window.addEventListener('pagehide', () => { if (keepTimer) keepScript(); });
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
  // The text area keeps line ends as \n, so a file with \r\n comes in with \n: it opens clean, and opens once.
  const load = (name, raw) => {
    const text = raw.replace(/\r\n?/g, '\n');
    files[active].text = code.value;
    const same = files.findIndex((f) => f.name === name && f.text === text);
    if (same >= 0) { showFile(same); return true; }
    const blank = !files[active].text.trim() && files[active].clean === '';
    if (!blank && files.length >= FILES_MAX) { tell(fill(s.files_max, { n: FILES_MAX }), 'alisti__error'); return false; }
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
    if (!ran && !syntax.lines(code.value).open) { tell(s.run_empty); return; }
    const fileName = files[active].name;
    showLog('editor');
    submit({ echo: `› ${fill(s.run_line, { name: fileName })}`, source: code.value, script: fileName, ran });
  };
  $('alisti-run').addEventListener('click', runScript);
  code.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) { e.preventDefault(); if (!job) runScript(); }
    // Ctrl+C stops a run from the Editor too, when no text is selected to copy.
    if (e.key === 'c' && e.ctrlKey && job && code.selectionStart === code.selectionEnd && !String(window.getSelection())) {
      e.preventDefault();
      stop('editor');
    }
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
  // The colored copy scrolls with the text. The text area loses the size of its scrollbars and the copy has none, so
  // the copy gets that much more padding: without it, it stops short at the end of a long script and the colors sit
  // some pixels away from the text.
  const follow = () => {
    hl.style.setProperty('--bar-right', `${code.offsetWidth - code.clientWidth}px`);
    hl.style.setProperty('--bar-bottom', `${code.offsetHeight - code.clientHeight}px`);
    hl.scrollTop = code.scrollTop;
    hl.scrollLeft = code.scrollLeft;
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
    follow();
  };
  code.addEventListener('input', () => {
    const was = dirty(files[active]);
    numbers();
    files[active].text = code.value;
    keepSoon();
    editorStatus.hidden = true;
    highlight();
    if (dirty(files[active]) !== was) drawFiles();
  });
  code.addEventListener('scroll', () => {
    gutter.scrollTop = code.scrollTop;
    follow();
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
  // A link longer than this is cut by chat and mail tools, and then it opens half a script or nothing.
  const LINK_MAX = 8000;
  $('alisti-share').addEventListener('click', async () => {
    if (!code.value.trim()) { tell(s.run_empty); return; }
    const url = `${location.origin}${location.pathname}#code=${b64(code.value)}`;
    if (url.length > LINK_MAX) { tell(fill(s.share_long, { n: LINK_MAX }), 'alisti__error'); return; }
    let inBar = true;
    try { window.history.replaceState(null, '', url); } catch { inBar = false; }
    try {
      await navigator.clipboard.writeText(url);
      tell(s.share_done);
    } catch {
      tell(inBar ? s.share_bar : s.share_fail, inBar ? 'alisti__note' : 'alisti__error');
    }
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
      tell(s.example_error, 'alisti__error');
    }
  });
  $('alisti-open').addEventListener('click', () => fileInput.click());
  fileInput.addEventListener('change', async () => {
    const file = fileInput.files[0];
    fileInput.value = '';
    if (!file) return;
    const text = file.size <= FILE_MAX ? await file.text().catch(() => null) : null;
    // A text file has no NUL bytes.
    if (text === null || text.includes('\0')) { tell(fill(s.open_error, { name: file.name }), 'alisti__error'); return; }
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
    // The files kept in this browser know that this one is saved.
    keepScript();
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
  numbers();
  highlight();
  // A shared link opens its script in a new file of the Editor, or shows the file that already holds that text. The
  // link is read once: the address goes back to that of the page, so a reload does not open the script again.
  const openShared = () => {
    if (!location.hash.startsWith('#code=')) return false;
    let text = null;
    try { text = unb64(location.hash.slice(6)).replace(/\r\n?/g, '\n'); } catch { tell(s.share_bad, 'alisti__error'); }
    try { window.history.replaceState(null, '', `${location.pathname}${location.search}`); } catch { /* the address stays */ }
    if (text === null) return false;
    files[active].text = code.value;
    const same = files.findIndex((f) => f.text === text);
    if (same >= 0) showFile(same);
    else if (!load('shared.alt', text)) return false;
    tell(s.share_loaded);
    return true;
  };
  const shared = openShared();
  window.addEventListener('hashchange', () => { if (openShared()) screen.show('editor'); });

  // ----- sessions: what a profile or a session file keeps, and how it comes back (alisti/src/session.js) -----
  const SN = Alisti.session;
  const takeSession = (parts) => {
    const out = { app: SN.APP, v: SN.VERSION, saved: new Date().toISOString() };
    if (parts.layout) out.layout = screen.state();
    // The variables as the code that save writes, a line each, which gives every value back bit for bit.
    if (parts.memory) out.memory = mem.vars.map((v) => `${v.name} = ${Alisti.text.source(v.live)};\n`).join('');
    if (parts.plots) {
      // hold is kept by each axes. The hold of the plots is that of the current axes, as sessions wrote it before.
      const now = figs.get(current);
      out.plots = {
        current,
        hold: Boolean(now && now.axes.get(now.place) && now.axes.get(now.place).hold),
        list: [...figs.values()].sort((a, b) => a.n - b.n).map((f) => ({
          n: f.n, rows: f.rows, cols: f.cols, place: f.place, chart: Boolean(f.chart), sgtitle: f.sgtitle, sgtitleStyle: SN.encode(f.sgtitleStyle),
          cmap: SN.encode(f.cmap), map: SN.encode(f.map), axes: [...f.axes].map(([p, a]) => [p, SN.encode(a)]),
        })),
      };
    }
    if (parts.files) {
      files[active].text = code.value;
      out.files = { active, list: files.map((f) => ({ name: f.name, text: f.text })) };
    }
    return out;
  };
  // Opens a session that Alisti.session.check read. Each part it has takes the place of what is open: the files of
  // the Editor, then the variables, which the interpreter runs after clear, then the plots and the layout. done
  // gets the numbers of the plots that could not be drawn.
  const putSession = (session, done) => {
    if (session.files) {
      files.splice(0, files.length, ...session.files.list.map((f) => ({ name: f.name, text: f.text.replace(/\r\n?/g, '\n'), clean: f.text.replace(/\r\n?/g, '\n'), top: 0 })));
      active = session.files.active;
      code.value = files[active].text;
      showFile(active);
    }
    // stopped: the error that stopped the variables, or true when Stop did.
    const rest = (ok = true, error = null) => {
      const lost = [];
      if (session.plots) {
        for (const n of [...figs.keys()]) closePlot(n);
        for (const p of session.plots.list) {
          try {
            const f = addFigure(p.rows, p.cols, p.n);
            Object.assign(f, { place: p.place, chart: p.chart, sgtitle: p.sgtitle, sgtitleStyle: SN.decode(p.sgtitleStyle), cmap: SN.decode(p.cmap), map: SN.decode(p.map) });
            // An axes written before a part existed, as hold, gets it as a new axes has it.
            for (const [k, a] of p.axes) {
              const axes = { ...newAxes(f.cmap), ...SN.decode(a) };
              axes.right = { ...newSide(), ...axes.right };
              f.axes.set(k, axes);
            }
            redraw(f);
          } catch {
            closePlot(p.n);
            lost.push(p.n);
          }
        }
        if (figs.has(session.plots.current)) turnTo(session.plots.current);
        // A session written when hold was one switch for the page: it goes to the current axes.
        const now = figs.get(current);
        if (session.plots.hold && now && now.axes.get(now.place)) now.axes.get(now.place).hold = true;
      }
      if (session.layout) screen.load(session.layout);
      // The line counts from the first variable: clear is the line before it.
      done(lost, ok ? null : { n: error && error.line ? error.line - 1 : 0, text: error ? Alisti.language.message(error, s.errors) : s.stopped });
    };
    if (session.memory === undefined) rest();
    else submit({ echo: null, source: `clear\n${session.memory}`, script: null, quiet: true, session: true, then: rest });
  };
  AlistiProfiles.create({
    texts: s,
    fill,
    session: SN,
    take: takeSession,
    put: putSession,
    open: () => ({ memory: mem.vars.length > 0, plots: figs.size > 0, files: files.some((f, i) => (i === active ? code.value : f.text).trim() !== '') }),
    reset: () => screen.arrange('default'),
    note: (text, bad) => {
      say(text, bad ? 'alisti__error' : 'alisti__note');
      log.scrollTop = log.scrollHeight;
    },
  });

  if (shared) screen.show('editor');
  showMemory();
})();
