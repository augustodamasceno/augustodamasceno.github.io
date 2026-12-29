/*
  Alisti Engine

  Copyright (c) 2026, Augusto Damasceno.
  All rights reserved.

  SPDX-License-Identifier: BSD-2-Clause
*/
/* The objects of plots, as h = plot(x, y), gca and gcf give: their classes, their properties by name, and get, set, delete,
 * findobj and the other functions that take them. An object is a number, its id, and what it holds is in the figures (axes.js).
 * h.LineWidth = 2 and set(h, 'LineWidth', 2) give a change of the figures, which the worker makes in its own and the page in what it
 * draws. A property has the value that MATLAB R2026b gives for the same call (tests/matlab_values.json), but for the colors that no
 * statement chose: those are the ones the page draws. A property that Alisti does not have is the error noprop.
 * Tests: alisti/tests/handles.test.js and test_handles.py. */
(function (A) {
  'use strict';
  const M = () => A.matrix;
  const own = (object, key) => Object.prototype.hasOwnProperty.call(object, key);

  // Functions: [fewest, most] values.
  const FUNCTIONS = {
    gca: [0, 0], gcf: [0, 0], axes: [0, Infinity], cla: [0, 2], linkaxes: [1, 2], clabel: [2, 2], get: [1, 2], set: [2, Infinity], delete: [1, 1], findobj: [0, Infinity],
    isgraphics: [1, 2], ishandle: [1, 1], ishghandle: [1, 2], isvalid: [1, 1], isprop: [2, 2], gobjects: [0, 2],
  };
  // These may stand alone, with no ( ).
  const BARE = new Set(['gca', 'gcf', 'axes', 'cla', 'gobjects', 'findobj']);

  const CHART = 'matlab.graphics.chart.primitive.';
  const PLAIN = 'matlab.graphics.primitive.';
  const CLASSES = {
    line: CHART + 'Line', stair: CHART + 'Stair', stem: CHART + 'Stem', bar: CHART + 'Bar', area: CHART + 'Area', histogram: CHART + 'Histogram',
    scatter: CHART + 'Scatter', errorbar: CHART + 'ErrorBar', surface: CHART + 'Surface', contour: CHART + 'Contour', quiver: CHART + 'Quiver',
    patch: PLAIN + 'Patch', image: PLAIN + 'Image', text: PLAIN + 'Text', hggroup: PLAIN + 'Group',
    functionline: 'matlab.graphics.function.FunctionLine', constantline: 'matlab.graphics.chart.decoration.ConstantLine',
    subplottext: 'matlab.graphics.illustration.subplot.Text', legend: 'matlab.graphics.illustration.Legend',
    colorbar: 'matlab.graphics.illustration.ColorBar', axes: 'matlab.graphics.axis.Axes', polaraxes: 'matlab.graphics.axis.PolarAxes',
    figure: 'matlab.ui.Figure', placeholder: 'matlab.graphics.GraphicsPlaceholder',
  };
  const ONOFF = 'matlab.lang.OnOffSwitchState';
  // The type of a series, by the word that drew it.
  const TYPES = {
    plot: 'line', semilogx: 'line', semilogy: 'line', loglog: 'line', polarplot: 'line', plot3: 'line', stairs: 'stair', stem: 'stem', bar: 'bar',
    barh: 'bar', area: 'area', histogram: 'histogram', scatter: 'scatter', scatter3: 'scatter', errorbar: 'errorbar', fill: 'patch', patch: 'patch',
    pie: 'patch', surf: 'surface', mesh: 'surface', contour: 'contour', contourf: 'contour', imagesc: 'image', quiver: 'quiver',
    fplot: 'functionline', boxplot: 'hggroup',
  };
  // The type of what a word draws, for its options.
  const WORDS = { ...TYPES, xline: 'constantline', yline: 'constantline', text: 'text', title: 'text', xlabel: 'text', ylabel: 'text', zlabel: 'text', sgtitle: 'subplottext', legend: 'legend', subplot: 'axes' };
  const TITLES = ['title', 'xlabel', 'ylabel', 'zlabel', 'yright'];
  const typeOf = ({ kind, a, o }) => (kind === 'series' ? TYPES[o.kind] : kind === 'cross' ? 'constantline' : TITLES.includes(kind) ? 'text'
    : kind === 'sgtitle' ? 'subplottext' : kind === 'axes' && a.polar ? 'polaraxes' : kind);
  const short = (type) => CLASSES[type].split('.').pop();
  // The class of an array of objects: that of all of them, or the one MATLAB gives to a mix.
  const classOf = (v) => {
    if (M().isOnOff(v)) return ONOFF;
    const types = [...new Set(v.list.map(([, type]) => type))];
    if (types.length < 2) return CLASSES[types[0] || 'placeholder'];
    return types.every((type) => !['axes', 'polaraxes', 'figure', 'legend', 'colorbar', 'placeholder'].includes(type)) ? PLAIN + 'Data' : 'matlab.graphics.Graphics';
  };

  // ----- values -----
  // A text of one row, or null.
  const wordOf = (v) => {
    const mm = M();
    if (mm.isStr(v)) return v.list.length === 1 ? v.list[0] : null;
    return mm.isChar(v) && v.rows <= 1 ? mm.string(v) : null;
  };
  // The word of a list that a text stands for: in any case, and cut short when no other starts the same way. null for none.
  const pick = (w, words) => {
    if (!w) return null;
    const low = w.toLowerCase();
    const exact = words.find((x) => x.toLowerCase() === low);
    if (exact !== undefined) return exact;
    const near = words.filter((x) => x.toLowerCase().startsWith(low));
    return near.length === 1 ? near[0] : null;
  };
  // Real numbers as a list, or null: no text, and no logical value unless it is data.
  const numbers = (v, logical = false) => {
    const mm = M();
    if (mm.isTyped(v)) return Array.from(mm.values(mm.toDouble(v)));
    if (mm.isBox(v) || mm.isFn(v) || mm.isChar(v) || mm.isComplex(v) || (mm.isLogical(v) && !logical)) return null;
    return Array.from(mm.values(mm.toDouble(v)));
  };
  // The most levels of contour, as in engine.js.
  const MAX_LEVELS = 100;
  const above0 = (v) => {
    const list = numbers(v);
    return list && list.length === 1 && list[0] > 0 && list[0] < Infinity ? list[0] : null;
  };
  // 'on', 'off', or a number, as true or false. null for anything else.
  const flagOf = (v) => {
    const w = wordOf(v);
    if (w !== null) { const on = pick(w, ['on', 'off']); return on === null ? null : on === 'on'; }
    const list = numbers(v, true);
    return list && list.length === 1 && !Number.isNaN(list[0]) ? list[0] !== 0 : null;
  };
  const LETTERS = { r: [1, 0, 0], g: [0, 1, 0], b: [0, 0, 1], c: [0, 1, 1], m: [1, 0, 1], y: [1, 1, 0], k: [0, 0, 0], w: [1, 1, 1] };
  const NAMES = { red: 'r', green: 'g', blue: 'b', cyan: 'c', magenta: 'm', yellow: 'y', black: 'k', white: 'w' };
  // The colors of the page (figure.js), from 0 to 1: those of the first three lines, of the text, of what is less strong, of the
  // page and of the surface of a plot. The user may pick another palette, so each one is read when a property is.
  const unit = (c) => c.map((x) => x / 255);
  const inked = (key) => unit(A.figure.inks[key]);
  // Where legend may go in MATLAB. Alisti keeps the word, and the legend stays over the plot.
  const PLACES = ['north', 'south', 'east', 'west', 'northeast', 'northwest', 'southeast', 'southwest', 'best'];
  const SPOTS = [...PLACES, ...PLACES.map((p) => p + 'outside'), 'layout', 'none'];
  const rgbOf = (css) => (own(LETTERS, css) ? LETTERS[css] : [1, 3, 5].map((k) => parseInt(css.slice(k, k + 2), 16) / 255));
  const hexOf = (rgb) => {
    const code = '#' + rgb.map((x) => A.figure.channel(x).toString(16).padStart(2, '0')).join('');
    return code === '#000000' ? 'k' : code === '#ffffff' ? 'w' : code;
  };
  // A color as a property takes it: { css, rgb }, or { word } for one of words, such as none and auto. null for anything else.
  const colorOf = (v, words = ['none']) => {
    const w = wordOf(v);
    if (w !== null) {
      const low = w.toLowerCase();
      if (own(LETTERS, low)) return { css: low, rgb: LETTERS[low] };
      if (/^#(?:[0-9a-f]{3}|[0-9a-f]{6})$/.test(low)) {
        const code = low.length === 4 ? low.replace(/[0-9a-f]/g, (c) => c + c) : low;
        return { css: hexOf(rgbOf(code)), rgb: rgbOf(code) };
      }
      const name = pick(low, [...Object.keys(NAMES), ...words]);
      return name === null ? null : own(NAMES, name) ? { css: NAMES[name], rgb: LETTERS[NAMES[name]] } : { word: name };
    }
    const mm = M();
    if (mm.isTyped(v) && v.kind !== 'single' && v.kind !== 'uint8') return null;
    let list = numbers(v);
    if (!list || (list.length !== 3 && list.length !== 4) || (mm.isMat(v) && !mm.isVector(v))) return null;
    if (mm.isTyped(v) && v.kind === 'uint8') list = list.map((x) => x / 255);
    if (!list.every((x) => x >= 0 && x <= 1)) return null;
    const rgb = list.slice(0, 3);
    return { css: hexOf(rgb), rgb };
  };
  // A vector of data as numbers, or null.
  const dataOf = (v) => {
    const list = M().isMat(v) && M().numel(v) && !M().isVector(v) ? null : numbers(v, true);
    return list && Float64Array.from(list);
  };
  // The text of a String: a text, the rows of a char array, or the parts of a cell array, one line each. A number as %g writes it.
  const linesOf = (v) => {
    const mm = M();
    const w = wordOf(v);
    if (w !== null) return w;
    const down = (box) => mm.listF(box);
    if (mm.isStr(v)) return v.list.includes(null) ? null : down(v).join('\n');
    if (mm.isChar(v)) return Array.from({ length: v.rows }, (_, i) => mm.letters(v.data.subarray(i * v.cols, (i + 1) * v.cols))).join('\n');
    if (mm.isCell(v)) { const parts = down(v).map(linesOf); return parts.includes(null) ? null : parts.join('\n'); }
    const list = numbers(v);
    return list && list.length === 1 ? short6(list[0]) : null;
  };
  const short6 = (x) => (Number.isNaN(x) ? 'NaN' : Math.abs(x) === Infinity ? (x < 0 ? '-Inf' : 'Inf') : (x < 0 ? '-' : '') + A.text.general(Math.abs(x), 6, false));

  const word = (s) => (s ? M().text(s) : new (M().Mat)(0, 0, new Float64Array(0), true));
  const row = (list) => M().row(Float64Array.from(list));
  const column = (list) => M().tidy(new (M().Mat)(list.length, 1, Float64Array.from(list)));
  const flag = (v) => M().onOff(v);
  const none = () => M().graphics(0, 0, []);
  const cellOf = (rows, cols, list) => new (M().Cell)(rows, cols, list);

  // ----- objects -----
  // The type a value keeps for the object id, and that value.
  const refOf = (F, id) => { const at = F.find(id); return at ? [id, typeOf(at)] : [...M().HOLE]; };
  const valueOf = (F, ids, wide = false) => M().graphics(wide ? 1 : ids.length, wide ? ids.length : 1, ids.map((id) => refOf(F, id)));
  // MATLAB's old way to keep an object is a number: that of a figure, and one with a fraction for the others.
  const PART = 2 ** -13;
  const numberOf = (F, [id]) => { const at = F.find(id); return at && at.kind === 'figure' ? at.f.n : id + PART; };
  const idOf = (F, x) => {
    if (Number.isInteger(x)) return F.figs.has(x) ? F.figs.get(x).id : null;
    return x % 1 === PART && F.find(Math.floor(x)) ? Math.floor(x) : null;
  };
  // The ids in a value, objects or their numbers, row by row. null when it is neither, and null in the place of a number with no object.
  const idsOf = (F, v) => {
    const mm = M();
    if (mm.isGraphics(v)) return v.list.map(([id]) => id);
    if (mm.isBox(v) || mm.isFn(v) || mm.isChar(v) || mm.isLogical(v) || mm.isComplex(v)) return null;
    return Array.from(mm.values(v), (x) => idOf(F, x));
  };
  // every: both sides of yyaxis, for findobj.
  const children = (F, at, every = false) => {
    // Each axes comes after its legend and its color bar.
    if (at.kind === 'figure') {
      const { f } = at;
      const tops = [...f.axes.values()].filter((a) => !a.ghost).map((a) => [A.axes.rankOf(a), a.id, ['legend', 'colorbar'].filter((part) => a[part]).map((part) => a.heads[part])]);
      if (f.sgtitle !== '') tops.push([f.sub, f.sub, []]);
      return tops.sort(([x], [y]) => y - x).flatMap(([, id, beside]) => [...beside.sort((x, y) => y - x), id]);
    }
    // With yyaxis, what is on the side in use.
    const { a } = at;
    const mine = (o) => every || !a.yy || (o.side === 'right') === (a.side === 'right');
    if (at.kind === 'axes') return [...a.series, ...a.texts, ...a.crosses].filter(mine).map((o) => o.id).sort((x, y) => y - x);
    return [];
  };

  // ----- properties -----
  // Each is [name, read, write]. read(t) gives the value and write(t, v) makes the change, where t has the object: its id, its type, f,
  // a and o as F.find gives them, and F, the figures. With no write the property only reads here. bad(code) stops with an error.
  const look = (t) => t.o.look || t.o.spec || {};
  const put = (t, patch) => t.change({ set: { id: t.id, ...patch } });
  // A color that a statement gave comes back as it was given.
  const tone = (t, key, css, auto) => (t.o.tones && t.o.tones[key] ? row(t.o.tones[key]) : css === 'none' ? word('none') : css ? row(rgbOf(css)) : typeof auto === 'string' ? word(auto) : row(auto));
  const toned = (t, key, c) => ({ tones: { ...t.o.tones, [key]: c.rgb || null } });
  const lineColor = (t) => unit(A.figure.inks.series[t.a.yy ? (t.o.side === 'right' ? 1 : 0) : Math.max(0, t.o.k) % 3]);
  const colored = (name, auto, words) => [name, (t) => tone(t, name, look(t).color, typeof auto === 'function' ? auto(t) : auto), (t, v) => {
    const c = colorOf(v, words) || t.bad();
    put(t, { spec: { color: c.word === 'auto' ? null : c.word || c.css }, ...toned(t, name, c) });
  }];
  const LINE_STYLES = ['-', '--', ':', '-.', 'none'];
  const styled = ['LineStyle', (t) => word(look(t).line), (t, v) => put(t, { spec: { line: pick(wordOf(v), LINE_STYLES) || t.bad() } })];
  const wide = ['LineWidth', (t) => t.o.width || 0.5, (t, v) => put(t, { width: above0(v) || t.bad() })];
  const LONG = { s: 'square', d: 'diamond', p: 'pentagram', h: 'hexagram' };
  const markerIn = (v) => {
    const w = wordOf(v);
    if (!w) return null;
    const low = w.toLowerCase();
    if (low.length === 1) return 'o+*.xsd^v<>ph'.includes(low) ? low : null;
    const name = pick(low, [...Object.values(LONG), 'none']);
    return name === null || name === 'none' ? name : Object.keys(LONG).find((k) => LONG[k] === name);
  };
  const marked = ['Marker', (t) => word(LONG[look(t).marker] || look(t).marker), (t, v) => put(t, { spec: { marker: markerIn(v) || t.bad() } })];
  const markerSize = ['MarkerSize', (t) => t.o.msize || 6, (t, v) => put(t, { msize: above0(v) || t.bad() })];
  // A color of its own beside that of the line, for the two of a marker and for an edge: a color or one of words. auto(t) is the one with none set.
  const usual = (c) => (typeof c === 'string' ? word(c) : row(c));
  const markerColor = (name, key, auto, words) => [name, (t) => { const c = t.o[key]; return c === undefined || c === null ? usual(auto(t)) : words.includes(c) ? word(c) : tone(t, name, c); }, (t, v) => {
    const c = colorOf(v, words) || t.bad();
    put(t, { [key]: c.word || c.css, ...toned(t, name, c) });
  }];
  const face = markerColor('MarkerFaceColor', 'mface', (t) => (t.o.filled ? 'auto' : 'none'), ['none', 'auto']);
  const edge = markerColor('MarkerEdgeColor', 'medge', () => 'auto', ['none', 'auto']);
  // How much of the color shows: from 0, clear, to 1.
  const shareOf = (v) => { const list = numbers(v); return list && list.length === 1 && list[0] >= 0 && list[0] <= 1 ? list[0] : null; };
  const clear = (name, key, first = 1) => [name, (t) => (t.o[key] === undefined ? first : t.o[key]), (t, v) => { const x = shareOf(v); put(t, { [key]: x === null ? t.bad() : x }); }];
  // The edge of a filled shape: its color, its dashes, its width and how much of it shows.
  const edged = (auto, words, share = 1) => [markerColor('EdgeColor', 'edge', auto, words), ['LineStyle', (t) => word(t.o.rim || '-'), (t, v) => put(t, { rim: pick(wordOf(v), LINE_STYLES) || t.bad() })], wide,
    clear('FaceAlpha', 'alpha', share), clear('EdgeAlpha', 'ealpha')];
  // The data. New values of y with another length take new places too, when the places were 1, 2, 3...
  const counted = (x) => x.every((v, k) => v === k + 1);
  const shown = (key) => (t) => row(t.o[key] || []);
  const given = (key) => (t, v) => {
    const list = dataOf(v) || t.bad();
    const again = key === 'y' && list.length !== t.o.x.length && counted(t.o.x);
    put(t, { [key]: list, ...(again && { x: Float64Array.from(list, (_, k) => k + 1) }) });
  };
  const dataX = ['XData', shown('x'), given('x')];
  const dataY = ['YData', shown('y'), given('y')];
  const dataZ = ['ZData', shown('z'), (t, v) => (t.o.z ? given('z')(t, v) : t.bad('noset'))];
  // The name in the legend: data1 and so on for a line with none.
  const nameNow = (t) => {
    const at = t.o.name === undefined && t.a.legend === 'show' && A.axes.named(t.a).find(({ sr }) => sr === t.o);
    return at ? at.name : t.o.name;
  };
  const index = ['SeriesIndex', (t) => t.o.k + 1];
  const named = ['DisplayName', (t) => word(nameNow(t)), (t, v) => { const w = wordOf(v); put(t, { name: w === null ? t.bad() : w }); }];
  const auto = ['XDataMode', (t) => word(counted(t.o.x) ? 'auto' : 'manual')];

  const TAGS = { legend: 'legend', colorbar: 'Colorbar' };
  const tag = ['Tag', (t) => word(t.held.tag === undefined && TAGS[t.type] ? TAGS[t.type] : t.held.tag), (t, v) => { const w = wordOf(v); put(t, t.keep({ tag: w === null ? t.bad() : w })); }];
  const user = ['UserData', (t) => (t.held.user === undefined ? M().empty() : M().unpack(t.held.user)), (t, v) => put(t, t.keep({ user: M().pack(v) }))];
  const type = ['Type', (t) => word(t.type)];
  const seen = ['Visible', (t) => flag(!t.held.hidden), (t, v) => { const on = flagOf(v); put(t, t.keep({ hidden: on === null ? t.bad() : !on })); }];
  // What holds an object: a figure holds axes, legends and color bars. An object stays where it was drawn, so only what holds it may be given.
  const homeOf = (t) => (['axes', 'polaraxes', 'subplottext', 'legend', 'colorbar'].includes(t.type) ? t.f.id : t.a.id);
  const parent = ['Parent', (t) => valueOf(t.F, [homeOf(t)]), (t, v) => {
    const ids = M().isGraphics(v) ? idsOf(t.F, v) : t.bad();
    if (ids.length !== 1 || ids[0] !== homeOf(t)) t.bad('noset');
  }];
  const kids = ['Children', (t) => { const ids = children(t.F, t.at); return ids.length ? valueOf(t.F, ids) : none(); }];
  const base = [type, tag, user, parent, kids];
  const all = [...base, seen];

  const barX = (t) => (t.o.kind === 'barh' ? 'y' : 'x');
  const barY = (t) => (t.o.kind === 'barh' ? 'x' : 'y');
  const barMiddle = (t) => { const [lo, hi] = A.axes.barPlace(t.o); return (lo + hi) / 2; };
  const kept = (t) => (t.a.series.filter((v) => v.kind === t.o.kind && v.group && t.o.group && v.group[1] === t.o.group[1]));
  const grid = (m, n, list) => M().tidy(new (M().Mat)(m, n, Float64Array.from(list)));
  // New values of a matrix, of the same size.
  const sheet = (t, v, size) => {
    const mm = M();
    const list = numbers(v, true);
    if (!list) t.bad();
    if (mm.shape(v).join() !== size.join()) t.bad('noset');
    return Float64Array.from(list);
  };
  // The places of a grid: a row of x and a column of y when they are the same in every row or column, and a matrix otherwise.
  const across = (t, d) => {
    const { rows: m, cols: n } = t.o;
    const v = t.o[d];
    if (v.length !== m * n) return d === 'x' ? row(v) : column(v);
    const flat = Array.from(v).every((x, k) => x === (d === 'x' ? v[k % n] : v[Math.floor(k / n) * n]));
    if (!flat) return grid(m, n, v);
    return d === 'x' ? row(v.slice(0, n)) : column(Array.from({ length: m }, (_, i) => v[i * n]));
  };
  const scatterColor = (t) => (t.o.tints ? grid(t.o.x.length, 3, tintsOf(t)) : t.o.c ? row(t.o.c) : tone(t, 'CData', look(t).color, lineColor(t)));
  // The color of each bar or point, one row of red, green and blue for each. One with none has the color of its plot.
  const tintsOf = (t) => Float64Array.from({ length: 3 * t.o.x.length }, (_, k) => (t.o.tints && k < t.o.tints.length ? t.o.tints[k] : lineColor(t)[k % 3]));
  // One color for each of n, as a matrix with three columns, or null.
  const tintsIn = (v, n) => {
    const list = numbers(v);
    const [p, q] = list ? M().shape(v) : [0, 0];
    return q === 3 && p === n && list.every((x) => x >= 0 && x <= 1) ? Float64Array.from(list) : null;
  };
  // The color of a bar: 'flat' takes it from CData. That is a color for each bar, one color for all, or a number for each or for all, which
  // takes its color from the map.
  const barFace = ['FaceColor', (t) => (t.o.flat ? word('flat') : fills[1](t)), (t, v) => {
    const c = colorOf(v, ['none', 'flat']);
    if (c && c.word === 'flat') put(t, { flat: true, spec: { color: null }, ...toned(t, 'FaceColor', {}) });
    else { fills[2](t, v); if (t.o.flat) put(t, { flat: false }); }
  }];
  const barColor = ['CData', (t) => (t.o.c ? column(t.o.c) : grid(t.o.x.length, 3, tintsOf(t))), (t, v) => {
    const n = t.o.x.length;
    const list = numbers(v) || t.bad();
    const [p, q] = M().shape(v);
    const one = tintsIn(v, 1);
    const tints = tintsIn(v, n) || (one && Float64Array.from({ length: 3 * n }, (_, k) => one[k % 3]));
    if (tints) put(t, { tints, c: undefined });
    else if (q === 1 && (p === 1 || p === n)) put(t, { c: Float64Array.from({ length: n }, (_, k) => list[p === 1 ? 0 : k]), tints: undefined });
    else t.bad();
  }];

  const ALIGN = ['left', 'center', 'right'];
  const WEIGHT = ['normal', 'bold'];
  // Where a text is kept: title and titleStyle for a title, label and style for text, and the right y label in a.right.
  const FIELD = { text: 'label', cross: 'label', yright: 'ylabel' };
  const field = (t) => FIELD[t.at.kind] || t.at.kind;
  const holder = (t) => (t.at.kind === 'yright' ? t.a.right : t.o);
  const styleKey = (t) => (t.at.kind === 'text' ? 'style' : field(t) + 'Style');
  const styleOf = (t) => holder(t)[styleKey(t)] || {};
  const restyle = (t, part) => put(t, { [styleKey(t)]: { ...styleOf(t), ...part } });
  const FONT = { text: 10, sgtitle: 13 };
  const texted = [
    ['String', (t) => { const s = holder(t)[field(t)]; return s.includes('\n') ? cellOf(s.split('\n').length, 1, s.split('\n').map(word)) : word(s); },
      (t, v) => { const s = linesOf(v); put(t, { [field(t)]: s === null ? t.bad() : s }); }],
    ['FontSize', (t) => styleOf(t).size || FONT[t.at.kind] || 11, (t, v) => restyle(t, { size: Math.min(72, above0(v) || t.bad()) })],
    ['FontWeight', (t) => word(styleOf(t).weight || (t.at.kind === 'title' ? 'bold' : 'normal')), (t, v) => restyle(t, { weight: pick(wordOf(v), WEIGHT) || t.bad() })],
    ['Color', (t) => (styleOf(t).rgb ? row(styleOf(t).rgb) : styleOf(t).color ? row(rgbOf(styleOf(t).color)) : row(inked('text'))),
      (t, v) => { const c = colorOf(v, []) || t.bad(); restyle(t, { color: c.css, rgb: c.rgb }); }],
    ['HorizontalAlignment', (t) => word(styleOf(t).align || (t.at.kind === 'text' ? 'left' : 'center')),
      (t, v) => { const w = pick(wordOf(v), ALIGN) || t.bad(); if (t.at.kind === 'text') restyle(t, { align: w }); else if (w !== 'center') t.bad('noset'); }],
  ];

  const at = (t, c) => t.change({ at: t.id, ...c });
  const limits = (d, name) => [name, (t) => row(t.F.read(d === 'c' ? 'clim' : d === 'r' ? 'rlim' : d === 'theta' ? 'thetalim' : d + 'lim', false, t.id)), (t, v) => {
    const list = numbers(v);
    if (!list || list.length !== 2 || !(list[0] < list[1]) || (d === 'c' && !list.every(Number.isFinite))) t.bad();
    at(t, { limits: [d, list.map((x) => (Number.isFinite(x) ? x : null))] });
  }];
  const MODES = ['auto', 'manual'];
  const mode = (name, read, set) => [name, (t) => word(read(t)), (t, v) => set(t, pick(wordOf(v), MODES) || t.bad())];
  const side = (t, d) => (d === 'y' && t.a.yy && t.a.side === 'right' ? t.a.right : t.a);
  const ofAxis = (d) => {
    const D = d.toUpperCase();
    const lim = d + 'lim';
    return [
      limits(d, D + 'Lim'),
      mode(D + 'LimMode', (t) => t.F.read(lim, true, t.id), (t, w) => at(t, { limits: [d, w === 'auto' ? 'auto' : t.F.read(lim, false, t.id)] })),
      ...(d === 'z' ? [] : [
        [D + 'Tick', (t) => { const v = t.F.read(d + 'ticks', false, t.id); return v ? row(v) : M().empty(); }, (t, v) => {
          const list = numbers(v);
          if (!list || !list.every((x, k) => Number.isFinite(x) && (!k || x > list[k - 1]))) t.bad();
          at(t, { ticks: [d, list] });
        }],
        mode(D + 'TickMode', (t) => t.F.read(d + 'ticks', true, t.id), (t, w) => at(t, { ticks: [d, w === 'auto' ? 'auto' : Array.from(t.F.read(d + 'ticks', false, t.id) || [])] })),
        [D + 'TickLabel', (t) => {
          const names = side(t, d).names[d] || (t.F.read(d + 'ticks', false, t.id) || []).map(short6);
          return cellOf(names.length, names.length ? 1 : 0, names.map(word));
        }, (t, v) => {
          const list = M().isChar(v) || M().isStr(v) || M().isCell(v) ? null : numbers(v);
          const s = list ? list.map(short6).join('\n') : linesOf(v);
          if (s === null) t.bad();
          at(t, { ticklabels: [d, M().numel(v) ? s.split('\n') : []], bare: true });
        }],
        mode(D + 'TickLabelMode', (t) => (side(t, d).names[d] ? 'manual' : 'auto'), (t, w) => at(t, { ticklabels: [d, w === 'auto' ? 'auto' : (t.F.read(d + 'ticks', false, t.id) || []).map(short6)], bare: true })),
      ]),
      [D + 'Scale', (t) => word(t.F.read(d + 'scale', false, t.id)), (t, v) => at(t, { scale: [d, pick(wordOf(v), ['linear', 'log']) || t.bad()] })],
      [D + 'Dir', (t) => word(d === 'y' && t.a.reverse ? 'reverse' : 'normal'), (t, v) => {
        const w = pick(wordOf(v), ['normal', 'reverse']) || t.bad();
        if (d === 'y') at(t, { axis: [w === 'reverse' ? 'ij' : 'xy'] });
        else if (w === 'reverse') t.bad('noset');
      }],
      [D + 'Grid', (t) => flag(A.axes.gridOf(t.a)[d]), (t, v) => { const on = flagOf(v); at(t, { grid: { [d]: on === null ? t.bad() : on } }); }],
      minor(D + 'MinorGrid', d),
      [D + 'Label', (t) => valueOf(t.F, [t.a.heads[d === 'y' && side(t, d) !== t.a ? 'yright' : d + 'label']])],
    ];
  };
  const mapped = ['Colormap', (t) => {
    const map = (t.a || t.f).exact;
    return map ? new (M().Mat)(map.length / 3, 3, Float64Array.from(map)) : t.colormap();
  }];
  const ofAxes = [
    ...all.filter((p) => p !== seen),
    ['Visible', (t) => flag(!t.a.off), (t, v) => { const on = flagOf(v); at(t, { axis: [on === null ? t.bad() : on ? 'on' : 'off'] }); }],
    ['Title', (t) => valueOf(t.F, [t.a.heads.title])],
    ...['Legend', 'Colorbar'].map((name) => [name, (t) => (t.a[name.toLowerCase()] ? valueOf(t.F, [t.a.heads[name.toLowerCase()]]) : none())]),
    ['NextPlot', (t) => word(t.a.hold ? 'add' : 'replace'), (t, v) => at(t, { hold: (pick(wordOf(v), ['add', 'replace']) || t.bad()) === 'add' })],
    mapped,
    ['FontSize', (t) => t.a.font || 10, (t, v) => at(t, { font: Math.min(72, above0(v) || t.bad()) })],
    ['FontWeight', (t) => word(t.a.weight || 'normal'), (t, v) => at(t, { weight: pick(wordOf(v), WEIGHT) || t.bad() })],
    ['LineWidth', (t) => t.a.thick || 0.5, (t, v) => at(t, { thick: above0(v) || t.bad() })],
    ['Box', (t) => flag(t.a.box), (t, v) => { const on = flagOf(v); at(t, { box: on === null ? t.bad() : on }); }],
  ];
  const minor = (name, d) => [name, (t) => flag(Boolean(t.a.minor && t.a.minor[d])), (t, v) => { const on = flagOf(v); at(t, { minor: { [d]: on === null ? t.bad() : on } }); }];

  const fills = colored('FaceColor', lineColor, ['none']);
  // The edge that the page draws when no statement chose one: none on a solid bar, and the color of the shape on the others.
  const outline = (t) => (look(t).color === 'none' ? inked('muted') : look(t).color ? rgbOf(look(t).color) : lineColor(t));
  const barEdge = (t) => (look(t).color === 'none' || (t.o.k > 2 && !look(t).color) ? outline(t) : 'none');
  // The faces and the lines of surf and mesh, which shading changes.
  const skin = markerColor('FaceColor', 'skin', (t) => (t.o.kind === 'mesh' ? inked('surface') : t.o.shading === 'interp' ? 'interp' : 'flat'), ['none', 'flat', 'interp']);
  const net = (t) => (t.o.kind === 'mesh' ? (t.o.shading === 'interp' ? 'interp' : 'flat') : t.o.shading === 'flat' || t.o.shading === 'interp' ? 'none' : inked('page'));
  const PROPS = {
    line: [...all, named, index, colored('Color', lineColor), styled, wide, marked, markerSize, face, edge, dataX, dataY, dataZ, auto,
      ...[['ThetaData', 'x'], ['RData', 'y']].map(([name, key]) => [name, shown(key), given(key)])],
    stair: [...all, named, index, colored('Color', lineColor), styled, wide, marked, markerSize, face, edge, dataX, dataY, auto],
    stem: [...all, named, index, colored('Color', lineColor), styled, wide, marked, markerSize, face, edge, dataX, dataY, auto, ['BaseValue', () => 0]],
    errorbar: [...all, named, index, colored('Color', lineColor), styled, wide, marked, markerSize, face, edge, dataX, dataY,
      ...[['YNegativeDelta', 'yneg'], ['YPositiveDelta', 'ypos'], ['XNegativeDelta', 'xneg'], ['XPositiveDelta', 'xpos'], ['LData', 'yneg'], ['UData', 'ypos']]
        .map(([name, key]) => [name, shown(key), (t, v) => put(t, { [key]: dataOf(v) || t.bad() })]),
      ['CapSize', (t) => (t.o.cap === undefined ? 6 : t.o.cap), (t, v) => { const list = numbers(v); put(t, { cap: list && list.length === 1 && list[0] >= 0 && list[0] < Infinity ? list[0] : t.bad() }); }]],
    functionline: [...all, index, colored('Color', lineColor), styled, wide, marked, markerSize, face, edge, named,
      ['XData', shown('x')], ['YData', shown('y')], ['XRange', (t) => row([t.o.x[0], t.o.x[t.o.x.length - 1]])]],
    bar: [...all, named, index, barFace, barColor, ...edged(barEdge, ['none', 'flat']),
      ['XData', (t) => row(t.o[barX(t)]), (t, v) => put(t, { [barX(t)]: dataOf(v) || t.bad() })],
      ['YData', (t) => row(t.o.v || t.o[barY(t)]), (t, v) => {
        const list = dataOf(v) || t.bad();
        if (t.o.y0 || (t.o.group && list.length !== t.o.x.length)) t.bad('noset');
        const again = list.length !== t.o.x.length && counted(t.o[barX(t)]);
        put(t, { [barY(t)]: list, ...(again && { [barX(t)]: Float64Array.from(list, (_, k) => k + 1) }) });
      }],
      ['BarWidth', (t) => (t.o.wide === undefined ? 0.8 : t.o.wide), (t, v) => {
        const w = above0(v) || t.bad();
        for (const o of t.o.group ? kept(t) : [t.o]) t.change({ set: { id: o.id, wide: w } });
      }],
      ['BarLayout', (t) => word(t.o.y0 ? 'stacked' : 'grouped')], ['Horizontal', (t) => flag(t.o.kind === 'barh')], ['BaseValue', () => 0],
      ['XEndPoints', (t) => row(Array.from(t.o[barX(t)], (x) => x + barMiddle(t)))], ['YEndPoints', (t) => row(t.o[barY(t)])]],
    area: [...all, named, index, fills, ...edged(outline, ['none', 'flat']), dataX, ['YData', (t) => row(t.o.v || t.o.y)], ['BaseValue', (t) => t.o.base || 0]],
    histogram: [...all, named, index, colored('FaceColor', 'auto', ['none', 'auto']), ...edged(barEdge, ['none', 'auto'], 0.6), ['Values', shown('y')], ['BinCounts', shown('y')], ['BinEdges', shown('edges')],
      ['NumBins', (t) => t.o.y.length], ['BinWidth', (t) => (t.o.edges[t.o.edges.length - 1] - t.o.edges[0]) / t.o.y.length],
      ['DisplayStyle', () => word('bar')], ['Orientation', () => word('vertical')], ['BinLimits', (t) => row([t.o.edges[0], t.o.edges[t.o.edges.length - 1]])], ['Normalization', () => word('count')]],
    scatter: [...all, named, index, marked, wide, dataX, dataY, dataZ,
      markerColor('MarkerFaceColor', 'mface', (t) => (t.o.filled ? 'flat' : 'none'), ['none', 'auto', 'flat']),
      markerColor('MarkerEdgeColor', 'medge', (t) => (t.o.filled ? 'none' : 'flat'), ['none', 'flat']), clear('MarkerFaceAlpha', 'alpha'), clear('MarkerEdgeAlpha', 'ealpha'),
      ['SizeData', (t) => (t.o.size ? row(t.o.size) : 36), (t, v) => {
        const list = dataOf(v) || t.bad();
        if (!list.length || !list.every((x) => x > 0 && x < Infinity) || (list.length > 1 && list.length !== t.o.x.length)) t.bad();
        put(t, { size: list });
      }],
      ['CData', scatterColor, (t, v) => {
        const list = numbers(v);
        const tints = t.o.x.length > 1 ? tintsIn(v, t.o.x.length) : null;
        if (tints) { put(t, { tints, c: undefined }); return; }
        // Three numbers in a row are one color, also for three points.
        const c = list && list.length === 3 && M().shape(v)[0] === 1 ? colorOf(v) || t.bad() : wordOf(v) !== null ? colorOf(v, []) : null;
        if (c) put(t, { c: undefined, tints: undefined, spec: { color: c.css }, ...toned(t, 'CData', c) });
        else if (list && list.length === t.o.x.length) put(t, { c: Float64Array.from(list), tints: undefined });
        else t.bad();
      }]],
    patch: [...all, named, ['FaceColor', (t) => (t.o.c || (t.o.kind === 'pie' && !look(t).color) ? word('flat') : tone(t, 'FaceColor', look(t).color, lineColor(t))), fills[2]],
      ...edged((t) => (t.o.c ? inked('page') : outline(t)), ['none', 'flat', 'interp']), ['XData', (t) => column(t.o.x)], ['YData', (t) => column(t.o.y)]],
    surface: [...all, named, skin, ...edged(net, ['none', 'flat', 'interp']), ['XData', (t) => across(t, 'x')], ['YData', (t) => across(t, 'y')], ['ZData', (t) => grid(t.o.rows, t.o.cols, t.o.z), (t, v) => put(t, { z: sheet(t, v, [t.o.rows, t.o.cols]) })],
      ['CData', (t) => grid(t.o.rows, t.o.cols, t.o.c || t.o.z), (t, v) => put(t, { c: sheet(t, v, [t.o.rows, t.o.cols]) })]],
    contour: [...all, named, ['XData', (t) => across(t, 'x')], ['YData', (t) => across(t, 'y')], ['ZData', (t) => grid(t.o.rows, t.o.cols, t.o.z)], ['Fill', (t) => flag(t.o.kind === 'contourf')],
      ['LineColor', (t) => (look(t).color === 'flat' ? word('flat') : tone(t, 'LineColor', look(t).color, t.o.kind === 'contourf' ? inked('page') : 'flat')), (t, v) => {
        const c = colorOf(v, ['none', 'flat']) || t.bad();
        put(t, { spec: { color: c.word || c.css }, ...toned(t, 'LineColor', c) });
      }], styled, wide,
      ['LevelList', (t) => row(t.o.levels), (t, v) => {
        const mm = M();
        const list = numbers(v);
        if (!list || list.length > MAX_LEVELS || (mm.numel(v) && !mm.isVector(v)) || !list.every((x, k) => Number.isFinite(x) && (!k || x > list[k - 1]))) t.bad();
        put(t, { levels: Float64Array.from(list) });
      }],
      ['ShowText', (t) => flag(Boolean(t.o.written)), (t, v) => { const on = flagOf(v); put(t, { written: on === null ? t.bad() : on }); }],
      ['ContourMatrix', (t) => { const c = A.figure.contourMatrix(t.o.x, t.o.y, t.o.z, t.o.rows, t.o.cols, t.o.levels); return new (M().Mat)(2, c.cols, c.data); }]],
    image: [...all, ['CData', (t) => grid(t.o.rows, t.o.cols, t.o.c), (t, v) => put(t, { c: sheet(t, v, [t.o.rows, t.o.cols]) })],
      ['XData', (t) => row(t.o.x)], ['YData', (t) => row(t.o.y)], ['CDataMapping', () => word('scaled')]],
    quiver: [...all, named, index, colored('Color', lineColor), styled, wide, ['XData', shown('x')], ['YData', shown('y')],
      ['UData', (t) => row(t.o.ug || t.o.u)], ['VData', (t) => row(t.o.vg || t.o.v)]],
    constantline: [...all, named, colored('Color', () => inked('muted')), styled, wide, ['InterceptAxis', (t) => word(t.o.d)],
      ['Value', (t) => t.o.at[0], (t, v) => { const list = numbers(v); put(t, { at: Float64Array.of(list && list.length === 1 ? list[0] : t.bad()) }); }],
      ['Label', (t) => word(t.o.label), texted[0][2]]],
    text: [...all, ...texted, ['Position', (t) => (t.at.kind === 'text' ? row([t.o.x[0], t.o.y[0], t.o.z ? t.o.z[0] : 0]) : t.bad('noprop')), (t, v) => {
      const list = numbers(v);
      if (!list || (list.length !== 2 && list.length !== 3)) t.bad();
      if (t.at.kind !== 'text') t.bad('noset');
      const [x, y, z] = list;
      put(t, { x: Float64Array.of(x), y: Float64Array.of(y), ...((z || t.o.z) && { z: Float64Array.of(z || 0) }), ...(t.o.slice && { slice: null }) });
    }]],
    subplottext: [...base, ...texted],
    hggroup: all,
    legend: [...base, ['String', (t) => { const names = A.axes.named(t.a).map(({ name }) => name); return cellOf(names.length ? 1 : 0, names.length, names.map(word)); },
      (t, v) => { const s = linesOf(v); if (s === null) t.bad(); at(t, { legend: s.split('\n'), picked: A.axes.named(t.a).map(({ sr }) => sr.id) }); }],
      ['FontSize', (t) => t.a.legendSize || 0.9 * (t.a.font || 10), (t, v) => at(t, { legendSize: Math.min(72, above0(v) || t.bad()) })],
      ['Location', (t) => word(t.a.spot || 'northeast'), (t, v) => at(t, { spot: pick(wordOf(v), SPOTS) || t.bad() })],
      ['Orientation', (t) => word(t.a.flow || 'vertical'), (t, v) => at(t, { flow: pick(wordOf(v), ['vertical', 'horizontal']) || t.bad() })]],
    colorbar: [...base, ['Limits', (t) => row(A.axes.colors(t.a))]],
    axes: [...ofAxes, ...['x', 'y', 'z'].flatMap(ofAxis), limits('c', 'CLim'),
      mode('CLimMode', (t) => t.F.read('clim', true, t.id), (t, w) => at(t, { limits: ['c', w === 'auto' ? 'auto' : t.F.read('clim', false, t.id)] })),
      ['View', (t) => row(t.F.read('view', false, t.id)), (t, v) => { const list = numbers(v); at(t, { view: list && list.length === 2 && list.every(Number.isFinite) ? list : t.bad() }); }]],
    polaraxes: [...ofAxes, minor('RMinorGrid', 'y'), minor('ThetaMinorGrid', 'x'), limits('r', 'RLim'), limits('theta', 'ThetaLim')],
    figure: [type, tag, user, kids, mapped,
      ['Number', (t) => t.f.n], ['Name', (t) => word(t.f.label), (t, v) => { const w = wordOf(v); put(t, { label: w === null ? t.bad() : w }); }],
      ['CurrentAxes', (t) => { const a = t.f.axes.get(t.f.place); return a && !a.ghost ? valueOf(t.F, [a.id]) : none(); }, (t, v) => {
        const ids = M().isGraphics(v) ? idsOf(t.F, v) : t.bad();
        const to = ids.length === 1 && t.F.find(ids[0]);
        if (!to || to.kind !== 'axes' || to.f !== t.f) t.bad();
        put(t, { place: to.p });
      }],
      // The page sets the place, the size and the colors of a tab. These are kept, and change nothing there.
      ...[['Position', (v) => { const list = numbers(v); return list && list.length === 4 ? list : null; }, () => row([100, 100, 560, 420])],
        ['Color', (v) => { const c = colorOf(v); return c && (c.rgb || c.word); }, () => row([1, 1, 1])],
        ['NumberTitle', flagOf, () => flag(true)], ['Visible', flagOf, () => flag(true)], ['Units', (v) => pick(wordOf(v), ['pixels', 'normalized', 'inches', 'centimeters', 'points', 'characters']), () => word('pixels')]]
        .map(([name, read, first]) => [name, (t) => { const v = t.f.props[name]; return v === undefined ? first() : typeof v === 'boolean' ? flag(v) : typeof v === 'string' ? word(v) : row(v); },
          (t, v) => { const x = read(v); put(t, { props: { ...t.f.props, [name]: x === null ? t.bad() : x } }); }])],
  };
  // The properties of each type by name, in the order MATLAB lists them.
  const TABLE = Object.fromEntries(Object.entries(PROPS).map(([kind, list]) => [kind, new Map([...list].sort((p, q) => (p[0].toLowerCase() < q[0].toLowerCase() ? -1 : 1)).map((p) => [p[0], p]))]));
  // Names that may be cut short, with the fewest letters. MATLAB takes any part of a name that no other name starts with, and it has
  // names that Alisti does not.
  const SHORT = { LineWidth: 5, LineStyle: 5, MarkerSize: 7, DisplayName: 7, FontSize: 5, FontWeight: 5 };
  const nameIn = (kind, w) => {
    const low = w.toLowerCase();
    for (const name of TABLE[kind].keys()) if (name.toLowerCase() === low) return name;
    return Object.keys(SHORT).find((name) => TABLE[kind].has(name) && low.length >= SHORT[name] && name.toLowerCase().startsWith(low)) || null;
  };

  // The object id for a read or a change of a property. ctx: { F, bad(code, text), change(c), colormap() }.
  const reach = (ctx, id, name) => {
    const found = ctx.F.find(id);
    if (!found) ctx.bad('gone');
    const kind = typeOf(found);
    // Titles have no fields of their own for these: they go in marks of the axes.
    const inside = !['series', 'text', 'cross', 'axes', 'figure'].includes(found.kind);
    const marks = inside ? ((found.a || found.f).marks || {})[found.kind] || {} : found.o;
    return {
      id, F: ctx.F, at: found, f: found.f, a: found.a, o: found.o, type: kind, held: marks, change: ctx.change, colormap: ctx.colormap,
      keep: (part) => (inside ? { marks: { ...(found.a || found.f).marks, [found.kind]: { ...marks, ...part } } } : part),
      bad: (code = 'propvalue') => ctx.bad(code, name),
    };
  };
  // Properties that only some objects of a type have: the Position of a text, and the data of a line on polar axes or on the others.
  // The points around a slice of pie do not read here.
  const there = ({ kind, a, o }, name) => (name === 'Position' ? kind === 'text' || kind === 'figure' : name === 'ThetaData' || name === 'RData' ? Boolean(a && a.polar)
    : (name === 'XData' || name === 'YData') && kind === 'series' ? !a.polar && o.kind !== 'pie' : true);
  const get = (ctx, id, name) => {
    const t = reach(ctx, id, name);
    const p = (there(t.at, name) && TABLE[t.type].get(name)) || t.bad('noprop');
    return p[1](t);
  };
  const set = (ctx, id, name, v) => {
    const t = reach(ctx, id, name);
    const p = (there(t.at, name) && TABLE[t.type].get(name)) || t.bad('noprop');
    if (!p[2]) t.bad(name === 'Type' || name === 'Children' ? 'propread' : 'noset');
    p[2](t, v);
  };
  // The name of a property that a text stands for, in get and set.
  const known = (ctx, id, v) => {
    const w = wordOf(v);
    if (w === null) ctx.bad('needtext');
    const found = ctx.F.find(id);
    if (!found) ctx.bad('gone');
    return nameIn(typeOf(found), w) || ctx.bad('noprop', w);
  };
  // The ids of the objects in a value, all of them there.
  const live = (ctx, v) => {
    const ids = idsOf(ctx.F, v);
    if (!ids) ctx.bad('handleneed');
    if (!ids.every((id) => id && ctx.F.find(id))) ctx.bad('gone');
    // Down the columns, as MATLAB takes them.
    const [r, c] = M().shape(v);
    return ids.map((_, p) => ids[(p % r) * c + Math.floor(p / r)]);
  };

  // set(h, name, value, ...), set(h, s) with a struct, and set(h, {names}, {values}), with one row of values for each object.
  const setAll = (ctx, args) => {
    const mm = M();
    const ids = live(ctx, args[0]);
    let k = 1;
    while (k < args.length) {
      const v = args[k];
      if (mm.isStruct(v) && !mm.objectOf(v)) {
        if (v.list.length !== 1) ctx.bad('proppairs');
        v.fields.forEach((name, i) => ids.forEach((id) => set(ctx, id, known(ctx, id, mm.text(name)), v.list[0][i])));
        k += 1;
        continue;
      }
      if (k + 1 >= args.length) ctx.bad('proppairs');
      const value = args[k + 1];
      if (mm.isCell(v)) {
        const names = mm.listF(v);
        if (!mm.isCell(value) || value.cols !== names.length || (value.rows !== 1 && value.rows !== ids.length)) ctx.bad('proppairs');
        ids.forEach((id, i) => names.forEach((name, j) => set(ctx, id, known(ctx, id, name), value.list[(value.rows === 1 ? 0 : i) * value.cols + j])));
      } else ids.forEach((id) => set(ctx, id, known(ctx, id, v), value));
      k += 2;
    }
  };
  const getAll = (ctx, [h, name]) => {
    const mm = M();
    const ids = live(ctx, h);
    if (!ids.length) return mm.empty();
    if (name === undefined) {
      const kinds = ids.map((id) => typeOf(ctx.F.find(id)));
      if (kinds.some((kind) => kind !== kinds[0])) ctx.bad('getmix');
      const names = [...TABLE[kinds[0]].keys()].filter((key) => there(ctx.F.find(ids[0]), key));
      return new mm.Struct(ids.length, 1, names, ids.map((id) => names.map((key) => get(ctx, id, key))));
    }
    if (mm.isCell(name)) {
      const names = mm.listF(name);
      return cellOf(ids.length, names.length, ids.flatMap((id) => names.map((w) => get(ctx, id, known(ctx, id, w)))));
    }
    const list = ids.map((id) => get(ctx, id, known(ctx, id, name)));
    return list.length === 1 ? list[0] : cellOf(list.length, 1, list);
  };

  // findobj, findobj(h), findobj(name, value, ...), and findobj(h, 'flat', ...) for the objects of h alone. The objects come from the
  // newest, level by level: figures, then what they hold, then what that holds. Titles and labels are not found, as MATLAB.
  const findobj = (ctx, args) => {
    const mm = M();
    let rest = args;
    let from = null;
    if (rest.length && wordOf(rest[0]) === null) { from = live(ctx, rest[0]); rest = rest.slice(1); }
    const flat = rest.length > 0 && wordOf(rest[0]) !== null && wordOf(rest[0]).toLowerCase() === 'flat';
    if (flat) rest = rest.slice(1);
    if (rest.length % 2) ctx.bad('proppairs');
    if (from === null) from = [...ctx.F.order].reverse().map((n) => ctx.F.figs.get(n).id);
    const list = [];
    for (let level = from; level.length; level = flat ? [] : level.flatMap((id) => children(ctx.F, ctx.F.find(id), true))) list.push(...level);
    const found = list.filter((id) => {
      const kind = typeOf(ctx.F.find(id));
      for (let k = 0; k < rest.length; k += 2) {
        const w = wordOf(rest[k]);
        if (w === null) ctx.bad('needtext');
        if (w.toLowerCase() === '-property') { if (!nameIn(kind, wordOf(rest[k + 1]) || '')) return false; continue; }
        if (w.startsWith('-')) ctx.bad('proppairs');
        const name = nameIn(kind, w);
        if (!name || !there(ctx.F.find(id), name)) return false;
        const read = get(ctx, id, name);
        const value = mm.isOnOff(read) && wordOf(rest[k + 1]) !== null ? word(read.data[0] ? 'on' : 'off') : read;
        const same = name === 'Type' ? (wordOf(rest[k + 1]) || '').toLowerCase() === wordOf(value) : A.strings.isequal(value, rest[k + 1], ctx.bad);
        if (!same) return false;
      }
      return true;
    });
    return found.length ? valueOf(ctx.F, found) : none();
  };

  // The outputs of a function. ctx as in reach, with none: true when nothing asks for a value.
  const run = (name, args, ctx) => {
    const mm = M();
    const { F, bad, change } = ctx;
    const [a, b] = args;
    // The axes that is the current one, made when there is none, with its figure.
    const current = () => {
      const f = F.figs.get(F.current);
      const now = f && f.axes.get(f.place);
      if (!now || now.ghost) change({ turn: null });
      const g = F.figs.get(F.current);
      return g.axes.get(g.place).id;
    };
    const axesIn = (v) => {
      const ids = idsOf(F, v);
      const at_ = ids && ids.length === 1 && ids[0] ? F.find(ids[0]) : null;
      if (ids && ids.length === 1 && !at_) bad('gone');
      return at_ && at_.kind === 'axes' ? ids[0] : bad('axesneed');
    };
    const flags = (rows, cols, list) => new mm.Mat(rows, cols, Float64Array.from(list, (v) => (v ? 1 : 0)), false, true);
    switch (name) {
      case 'gca': return [valueOf(F, [current()])];
      case 'gcf':
        if (!F.figs.has(F.current)) ctx.open();
        return [valueOf(F, [F.figs.get(F.current).id])];
      case 'axes': {
        // axes('FontSize', 14): the names and the values of the new axes.
        const pairs = args.length && wordOf(a) !== null ? args : [];
        if (pairs.length % 2) bad('proppairs');
        if (args.length && !pairs.length) {
          if (args.length > 1) bad('axesneed');
          change({ turn: axesIn(a), front: true });
          return [valueOf(F, [axesIn(a)])];
        }
        // New axes go where there are none. MATLAB puts them over the ones there, which Alisti does not do.
        const f = F.figs.get(F.current);
        const now = f && f.axes.get(f.place);
        if (now && !now.ghost) bad('axesover');
        const id = current();
        for (let k = 0; k < pairs.length; k += 2) set(ctx, id, known(ctx, id, pairs[k]), pairs[k + 1]);
        return [valueOf(F, [id])];
      }
      case 'cla': {
        const words = args.filter((v) => wordOf(v) !== null);
        const id = args.length > words.length ? axesIn(a) : current();
        if (args.length - words.length > 1 || words.length > 1 || (words.length && wordOf(words[0]).toLowerCase() !== 'reset')) bad('claarg');
        change({ at: id, cla: words.length ? 'reset' : true });
        return [valueOf(F, [id])];
      }
      // linkaxes(a), linkaxes(a, 'x'), 'y', 'xy' and 'off': the axes keep the same limits from here on (axes.js).
      case 'linkaxes': {
        const found = mm.isGraphics(a) ? idsOf(F, a).map((id) => (id ? F.find(id) : null)) : [];
        const by = b === undefined ? 'xy' : (wordOf(b) || '').toLowerCase();
        if (!found.length || !found.every((at_) => at_ && at_.kind === 'axes' && !at_.a.polar) || !['x', 'y', 'xy', 'off'].includes(by)) bad('linkaxes');
        change({ link: { ids: idsOf(F, a), by } });
        return [];
      }
      // clabel(C, h): the level of each curve is written on it. C is the matrix that contour gave.
      case 'clabel': {
        const [id] = mm.isGraphics(b) && b.list.length === 1 ? idsOf(F, b) : [];
        const found = id ? F.find(id) : null;
        if (!found || typeOf(found) !== 'contour' || !numbers(a)) bad('clabel');
        set(ctx, id, 'ShowText', mm.onOff(true));
        return [];
      }
      case 'get': return [getAll(ctx, args)];
      case 'set': setAll(ctx, args); return [];
      case 'delete': {
        const ids = idsOf(F, a) || bad('handleneed');
        if (!mm.isGraphics(a) && ids.includes(null)) bad('gone');
        const gone = ids.filter((id) => id && F.find(id));
        if (gone.length) change({ remove: gone });
        return [];
      }
      case 'findobj': return [findobj(ctx, args)];
      case 'isvalid':
        // A place with no object counts, as MATLAB.
        if (!mm.isGraphics(a)) bad('handleneed');
        return [flags(a.rows, a.cols, a.list.map(([id]) => !id || F.find(id)))];
      case 'isprop': {
        const ids = live(ctx, a);
        const w = wordOf(b);
        if (w === null) bad('needtext');
        const [r, c] = mm.shape(a);
        return [flags(r, c, ids.map((_, p) => nameIn(typeOf(F.find(ids[(p % c) * r + Math.floor(p / c)])), w)))];
      }
      case 'isgraphics': case 'ishandle': case 'ishghandle': {
        const kind = b === undefined ? null : wordOf(b) ?? bad('needtext');
        const [r, c] = mm.shape(a);
        const ids = idsOf(F, a) || new Array(r * c).fill(null);
        return [flags(r, c, ids.map((id) => { const found = id ? F.find(id) : null; return found && (kind === null || typeOf(found) === kind.toLowerCase()); }))];
      }
      default: {
        const [r, c] = args.length ? ctx.sizes(args) : [0, 0];
        return [mm.graphics(r, c, Array.from({ length: r * c }, () => [...mm.HOLE]))];
      }
    }
  };

  // What h shows on the command line, as MATLAB: the class and the main properties, in its order.
  const LINE = ['Color', 'LineStyle', 'LineWidth', 'Marker', 'MarkerSize', 'MarkerFaceColor', 'BaseValue', 'ThetaData', 'RData', 'XData', 'YData', 'ZData'];
  const MAIN = {
    line: LINE, stair: LINE, stem: LINE, functionline: ['XRange', 'Color', 'LineStyle', 'LineWidth'],
    bar: ['BarLayout', 'BarWidth', 'FaceColor', 'EdgeColor', 'BaseValue', 'XData', 'YData'], area: ['FaceColor', 'EdgeColor', 'LineStyle', 'LineWidth', 'BaseValue', 'XData', 'YData'],
    histogram: ['Values', 'NumBins', 'BinEdges', 'BinWidth', 'BinLimits', 'Normalization', 'FaceColor', 'EdgeColor'],
    scatter: ['Marker', 'MarkerEdgeColor', 'MarkerFaceColor', 'LineWidth', 'XData', 'YData', 'ZData', 'SizeData', 'CData'],
    errorbar: ['Color', 'LineStyle', 'LineWidth', 'Marker', 'XData', 'YData', 'XNegativeDelta', 'XPositiveDelta', 'YNegativeDelta', 'YPositiveDelta'],
    patch: ['FaceColor', 'FaceAlpha', 'EdgeColor', 'LineStyle', 'XData', 'YData'], surface: ['EdgeColor', 'LineStyle', 'FaceColor', 'FaceAlpha', 'XData', 'YData', 'ZData', 'CData'], contour: ['LineColor', 'LineStyle', 'LineWidth', 'Fill', 'LevelList', 'XData', 'YData', 'ZData'],
    image: ['CData', 'CDataMapping'], quiver: ['Color', 'LineStyle', 'LineWidth', 'XData', 'YData', 'UData', 'VData'],
    constantline: ['InterceptAxis', 'Value', 'Color', 'LineStyle', 'LineWidth', 'Label', 'DisplayName'],
    text: ['String', 'FontSize', 'FontWeight', 'Color', 'HorizontalAlignment', 'Position'], subplottext: ['String', 'FontSize', 'FontWeight', 'Color', 'HorizontalAlignment'],
    legend: ['String', 'Location', 'Orientation', 'FontSize'], colorbar: ['Limits'], axes: ['XLim', 'YLim', 'XScale', 'YScale'], polaraxes: ['ThetaLim', 'RLim'], hggroup: ['Children', 'Visible', 'Tag'],
    figure: ['Number', 'Name', 'Color', 'Position', 'Units'],
  };
  const describe = (F, v) => {
    const mm = M();
    const none_ = () => { throw new A.AlistiError('noprop', 0, ''); };
    const ctx = { F, bad: none_, change: () => {}, colormap: mm.empty };
    const title = ([id, kind]) => (kind === 'placeholder' ? 'GraphicsPlaceholder' : F.find(id) ? short(kind) : 'handle to deleted ' + short(kind));
    if (v.list.length !== 1) {
      const kinds = [...new Set(v.list.map(([, kind]) => short(kind)))];
      const name = kinds.length === 1 ? kinds[0] : v.list.length ? 'graphics' : 'empty GraphicsPlaceholder';
      const rows = Array.from({ length: v.list.length ? v.rows : 0 }, (_, i) => '  ' + v.list.slice(i * v.cols, (i + 1) * v.cols).map(title).join('    '));
      return [v.rows + '×' + v.cols + ' ' + name + ' array' + (rows.length ? ':' : ''), ...rows].join('\n');
    }
    const [id, kind] = v.list[0];
    const found = F.find(id);
    if (!found) return title(v.list[0]);
    const digits = (x) => (Number.isFinite(x) ? (x < 0 ? '-' : '') + A.text.general(Math.abs(x), 15, false) : short6(x));
    const shows = (x) => {
      if (mm.isOnOff(x)) return x.data[0] ? 'on' : 'off';
      if (mm.isChar(x)) return "'" + mm.string(x) + "'";
      const [r, c] = mm.shape(x);
      if (!(r + c)) return '[]';
      if (mm.isBox(x) || r !== 1 || !c || c > 10) return '[' + r + '×' + c + ' ' + A.strings.classOf(x) + ']';
      const list = Array.from(mm.values(x), digits);
      return list.length === 1 ? list[0] : '[' + list.join(' ') + ']';
    };
    const rows = [];
    for (const key of MAIN[kind]) {
      if (!TABLE[kind].has(key) || !there(found, key) || (key === 'ZData' && !found.o.z)) continue;
      rows.push([key, shows(get(ctx, id, key))]);
    }
    const name = kind === 'figure' ? ' (' + found.f.n + ')' : kind === 'text' ? ' (' + (rows[0][1].startsWith("'") ? rows[0][1].slice(1, -1) : '') + ')' : '';
    const width = Math.max(...rows.map(([key]) => key.length));
    return [short(kind) + name + ' with properties:', ...rows.map(([key, text]) => '  ' + key.padStart(width) + ': ' + text)].join('\n');
  };

  // The size and the class, for a value in a cell, in a struct or in Memory: 1×1 Line.
  const brief = (v) => v.rows + '×' + v.cols + ' ' + classOf(v).split('.').pop();

  A.handles = { FUNCTIONS, BARE, CLASSES, WORDS, TABLE, PART, classOf, typeOf, nameIn, wordOf, valueOf, refOf, numberOf, idOf, idsOf, get, set, run, describe, brief };
})(globalThis.Alisti = globalThis.Alisti || {});
