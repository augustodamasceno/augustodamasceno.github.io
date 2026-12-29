/*
  Alisti Plots

  Copyright (c) 2026, Augusto Damasceno.
  All rights reserved.

  SPDX-License-Identifier: BSD-2-Clause
*/
/* The plot statements pie, scatter3, fplot, boxplot and patch, and those that change the axes: xticks, yticks, xticklabels,
 * yticklabels, xscale, yscale, zscale, sgtitle and yyaxis. Each gives { draw } or { figure }, as the statements in engine.js, which
 * lends its tools (t). The page draws them (assets/js/pages/alisti.js).
 * - pie: each slice as a part of the circle, from 0 to 1. The page turns it to angles, from the top and against the clock.
 * - fplot: 101 points over the interval, then more where a straight line misses the curve.
 * - boxplot: the quartiles of quantile (stats.js), whiskers to the last value within w times q3 - q1, and the values past them.
 * Tests: alisti/tests/plots.test.js and test_plots.py. */
(function (A) {
  'use strict';
  const M = () => A.matrix;
  // [fewest, most] values, without options.
  const FUNCTIONS = {
    pie: [1, 3], scatter3: [3, 7], fplot: [1, 5], boxplot: [1, 2], patch: [3, 4], xticks: [1, 1], yticks: [1, 1], xticklabels: [1, 1],
    yticklabels: [1, 1], xscale: [1, 1], yscale: [1, 1], zscale: [1, 1], sgtitle: [1, 1], yyaxis: [1, 1],
  };
  const MAX_SLICES = 100;
  const MAX_BOXES = 100;
  const MAX_TICKS = 100;
  const NO_LINE = { line: 'none', marker: 'none', color: null };
  const isText = (v) => M().isChar(v) || M().isStr(v);

  // pie(x), pie(x, explode), pie(x, labels) and pie(x, explode, labels). With a sum of 1 or less, the values are the parts of the
  // circle; otherwise each is divided by the sum. Without labels a slice shows its percentage. A matrix gives its
  // values down the columns, as x(:) in MATLAB R2026b: pie([1 2; 3 4]) draws 10%, 30%, 20%, 40%.
  const pie = (args, t) => {
    const mm = M();
    const x = mm.valuesF(mm.toDouble(t.drawable(args[0])));
    const n = x.length;
    if (!n || n > MAX_SLICES || !Array.from(x).every((v) => Number.isFinite(v) && v >= 0)) t.bad('pievalues', undefined, MAX_SLICES);
    let sum = 0;
    for (const v of x) sum += v;
    if (!Number.isFinite(sum)) t.bad('pievalues', undefined, MAX_SLICES);
    const rest = args.slice(1);
    let push = null;
    if (rest.length && !isText(rest[0]) && !mm.isCell(rest[0])) {
      const out = Array.from(mm.valuesF(mm.toDouble(t.drawable(rest.shift()))));
      // NaN is neither out nor in: MATLAB stops there.
      if (out.some(Number.isNaN)) t.bad('pieparts');
      // [] pulls no slice out.
      if (out.length) push = out.map((v) => (v !== 0 ? 1 : 0));
      if (push && push.length !== n) t.bad('pieparts');
    }
    let labels = null;
    if (rest.length) {
      labels = t.texts(rest[0]);
      if (labels.length !== n) t.bad('pieparts');
      if (rest.length > 1) t.bad('pieparts');
    }
    const parts = sum > 1 ? x.map((v) => v / sum) : x;
    let at = 0;
    return Array.from(parts, (part, k) => {
      const from = at;
      at += part;
      const percent = Math.floor(part * 100 + 0.5);
      return { x: Float64Array.of(k + 1), y: Float64Array.of(x[k]), from, to: at, push: push ? push[k] : 0, label: labels ? labels[k] : percent < 1 && x[k] ? '< 1%' : percent + '%', spec: NO_LINE };
    });
  };

  // The functions of fplot, as a list of { f, each }: a handle, a text such as 'x^2' or 'sin', which is read one point at a time
  // (each), the numbers of a matrix, each a line across the plot, or a cell array of handles and texts.
  const functionsOf = (v, t, inside = false) => {
    const mm = M();
    if (mm.isFn(v)) return [{ f: t.call(v, true), each: false }];
    if (mm.isCell(v) && !inside) return Array.from({ length: v.list.length }, (_, p) => v.list[(p % v.rows) * v.cols + Math.floor(p / v.rows)]).flatMap((c) => functionsOf(c, t, true));
    if (isText(v)) {
      const f = t.formula(t.word(v));
      if (!f) t.bad('fplotform');
      return [{ f: t.call(f, true), each: true }];
    }
    if (inside || mm.isBox(v) || mm.isLogical(v) || mm.isComplex(v)) t.bad('fplotform');
    return Array.from(mm.valuesF(mm.toDouble(v)), (c) => ({ f: (s) => (mm.numel(s) === 1 ? c : new mm.Mat(1, mm.numel(s), new Float64Array(mm.numel(s)).fill(c))), each: false }));
  };
  // fplot(f), fplot(f, [a b]), fplot(fx, fy) and fplot(fx, fy, [a b]), then a line spec. With several functions there is a line for
  // each. A number after the interval is the count of points MATLAB starts with, which Alisti does not need.
  const MAX_LINES = 9;
  const POINTS = 101;
  const ROUNDS = 5;
  const fplot = (args, t) => {
    const mm = M();
    let i = 1;
    let curves = functionsOf(args[0], t).map((f) => [f]);
    if (i < args.length && mm.isFn(args[i])) { const [fy] = functionsOf(args[i], t); curves = curves.map(([fx]) => [fx, fy]); i += 1; }
    if (curves.length > MAX_LINES) t.bad('lines9', undefined, curves.length);
    let [a, b] = [-5, 5];
    if (i < args.length && !isText(args[i])) {
      const v = mm.isFn(args[i]) || mm.isBox(args[i]) || mm.isComplex(args[i]) ? [] : mm.values(mm.toDouble(args[i]));
      if (v.length !== 2 || !Number.isFinite(v[0]) || !Number.isFinite(v[1]) || !(v[0] < v[1])) t.bad('fplotform');
      [a, b] = v;
      i += 1;
      if (i < args.length && !isText(args[i]) && !mm.isFn(args[i]) && !mm.isBox(args[i]) && !mm.isComplex(args[i]) && mm.numel(args[i]) === 1) i += 1;
    }
    let spec = A.figure.lineSpec('');
    if (i < args.length && isText(args[i])) { spec = t.spec(args[i]); i += 1; }
    if (i < args.length) t.bad('fplotform');
    return curves.map((fns) => curveOf(fns, a, b, spec, t));
  };
  // One line of fplot: f against x, or fy against fx, from a to b.
  const curveOf = (fns, a, b, spec, t) => {
    const mm = M();
    // The values of f at every point: in one call, as MATLAB, or point by point when f gives another size.
    const evaluate = ({ f, each }, at) => {
      if (!each) {
        const got = f(mm.tidy(new mm.Mat(1, at.length, Float64Array.from(at))));
        if (isText(got) || mm.isBox(got)) t.bad('fplotvalue');
        const v = mm.values(mm.toDouble(got));
        const [r, c] = mm.shape(got);
        if (r === 1 && c === at.length) return Array.from(v);
      }
      return Array.from(at, (s) => {
        const one = f(s);
        if (isText(one) || mm.isBox(one) || mm.numel(one) !== 1) t.bad('fplotvalue');
        return mm.values(mm.toDouble(one))[0];
      });
    };
    const all = (at) => { const got = fns.map((f) => evaluate(f, at)); return at.map((s, k) => [s, ...got.map((v) => v[k])]); };
    let points = all(Array.from(mm.values(mm.linspaceNp(a, b, POINTS))));
    // The span of each value over the first points, which says how far from a line is too far.
    const first = fns.map((_, d) => points.map((p) => p[d + 1]).filter(Number.isFinite).sort((p, q) => p - q));
    const span = first.map((v) => (v.length ? v[v.length - 1] - v[0] : 0));
    const same = (p, q) => p.slice(1).every((v, d) => Number.isFinite(v) === Number.isFinite(q[d + 1]));
    // open[k]: the part from point k to point k + 1 needs a point in the middle.
    let open = Array(points.length - 1).fill(true);
    for (let round = 0; round < ROUNDS; round++) {
      const places = [];
      for (let k = 0; k < open.length; k++) if (open[k]) places.push(points[k][0] / 2 + points[k + 1][0] / 2);
      if (!places.length) break;
      const mids = all(places);
      const next = [points[0]];
      const more = [];
      let m = 0;
      for (let k = 0; k < open.length; k++) {
        if (open[k]) {
          const [p, q, mid] = [points[k], points[k + 1], mids[m]];
          m += 1;
          const bent = !same(p, mid) || !same(q, mid)
            || mid.slice(1).some((v, d) => Math.abs(v - (p[d + 1] / 2 + q[d + 1] / 2)) > 0.002 * span[d]);
          next.push(mid);
          more.push(bent, bent);
        } else more.push(false);
        next.push(points[k + 1]);
      }
      points = next;
      open = more;
    }
    // A part that is still open and jumps by a tenth of the span is a break in the curve.
    const xs = [];
    const ys = [];
    let breaks = false;
    points.forEach((p, k) => {
      const [x, y] = fns.length === 2 ? [p[1], p[2]] : [p[0], p[1]];
      xs.push(x);
      ys.push(y);
      if (k < open.length && open[k] && p.slice(1).some((v, d) => Math.abs(points[k + 1][d + 1] - v) > 0.1 * span[d])) {
        breaks = true;
        xs.push(NaN);
        ys.push(NaN);
      }
    });
    const out = { x: Float64Array.from(xs), y: Float64Array.from(ys), spec };
    // Near a pole the values have no end: the y axis then shows the middle 90% of the first ones.
    if (breaks && fns.length === 1) {
      const v = first[0];
      const [lo, hi] = [v[Math.floor(0.05 * (v.length - 1))], v[Math.ceil(0.95 * (v.length - 1))]];
      const wide = hi - lo;
      if (v[v.length - 1] > hi + wide || v[0] < lo - wide) out.room = [lo, hi];
    }
    return out;
  };

  // boxplot(X), a box for each column, and boxplot(x, g), a box for each group: g has a group for each value, for each column of
  // X, or one for all. 'Whisker' and 'Labels' come after. No values draw no box.
  const boxplot = (args, t) => {
    const mm = M();
    let k = args.findIndex((v, i) => i > 0 && ['whisker', 'labels'].includes(t.lower(v)));
    if (k < 0) k = args.length;
    const pairs = args.slice(k);
    const data = args.slice(0, k);
    if (data.length > 2) t.bad('boxform');
    let w = 1.5;
    let labels = null;
    if (pairs.length % 2) t.bad('boxform');
    for (let i = 0; i < pairs.length; i += 2) {
      const key = t.lower(pairs[i]);
      const v = pairs[i + 1];
      if (key === 'whisker') {
        w = isText(v) || mm.isBox(v) || mm.isFn(v) || mm.isComplex(v) || mm.numel(v) !== 1 ? NaN : mm.values(mm.toDouble(v))[0];
        if (!(w >= 0) || !Number.isFinite(w)) t.bad('boxform');
      } else if (key === 'labels') labels = t.texts(v);
      else t.bad('boxform');
    }
    const none = (v) => (mm.isCell(v) || mm.isChar(v) || (mm.isMat(v) && !mm.isComplex(v))) && !mm.numel(v);
    if (none(data[0]) && (data.length > 1 || (!data[0].rows && !data[0].cols))) return [];
    const X = mm.toDouble(t.drawable(data[0]));
    let samples = t.isVec(X) ? [Array.from(mm.values(X))] : t.columns(X).map((c) => Array.from(c));
    let names = samples.map((_, i) => String(i + 1));
    if (data.length === 2 && !none(data[1])) {
      const g = data[1];
      const x = samples.flat();
      // The groups in order: numbers go up, texts as they first appear.
      const text = isText(g) || mm.isCell(g);
      const one = text ? (mm.isChar(g) ? t.label(g).map((s) => s.trimEnd()) : t.texts(g)) : Array.from(mm.valuesF(mm.toDouble(t.drawable(g))));
      // One number for a matrix leaves its columns as they are, as MATLAB.
      if (samples.length > 1 && one.length === 1 && !text) return boxplot([data[0], ...pairs], t);
      const keys = one.length === x.length ? one : one.length === 1 && samples.length === 1 ? x.map(() => one[0]) : one.length === samples.length ? samples.flatMap((c, k) => c.map(() => one[k])) : t.bad('boxform');
      let kinds = Array.from(new Set(keys));
      if (!text) kinds = kinds.filter((v) => !Number.isNaN(v)).sort((p, q) => p - q);
      samples = kinds.map((v) => x.filter((_, i) => keys[i] === v));
      names = kinds.map((v) => (text ? v : t.written(v)));
    }
    if (!samples.length || samples.length > MAX_BOXES) t.bad('boxes', undefined, MAX_BOXES);
    if (labels && labels.length !== samples.length) t.bad('boxform');
    const cols = { x: [], y: [], count: [], q1: [], q3: [], low: [], high: [], outx: [], outy: [] };
    samples.forEach((all, i) => {
      const v = all.filter((s) => !Number.isNaN(s)).sort((p, q) => p - q);
      const at = v.length ? Array.from(mm.values(A.stats.run('quantile', [new mm.Mat(1, v.length, Float64Array.from(v)), new mm.Mat(1, 3, Float64Array.of(0.25, 0.5, 0.75))], t.bad)[0])) : [NaN, NaN, NaN];
      const [q1, q2, q3] = at;
      const [from, to] = [q1 - w * (q3 - q1), q3 + w * (q3 - q1)];
      const inside = v.filter((s) => !(s < from) && !(s > to));
      cols.x.push(i + 1);
      cols.y.push(q2);
      cols.count.push(v.length);
      cols.q1.push(q1);
      cols.q3.push(q3);
      cols.low.push(v.length ? Math.min(inside[0], q1) : NaN);
      cols.high.push(v.length ? Math.max(inside[inside.length - 1], q3) : NaN);
      for (const s of v) if (s < from || s > to) { cols.outx.push(i + 1); cols.outy.push(s); }
    });
    const out = Object.fromEntries(Object.entries(cols).map(([key, v]) => [key, Float64Array.from(v)]));
    return [{ ...out, labels: labels || names, spec: { line: '-', marker: 'none', color: null } }];
  };

  // patch(X, Y, C) and patch(X, Y, Z, C): a polygon for each column, all with one color, or each with a value that takes its color
  // from the map.
  const patch = (args, t) => {
    const mm = M();
    const grids = args.slice(0, -1).map((v) => { const a = mm.toDouble(t.drawable(v)); const [r, c] = mm.shape(a); return t.isVec(a) ? [r * c, 1, Array.from(mm.values(a))] : [r, c, t.columns(a).flatMap((s) => Array.from(s))]; });
    const [rows, faces] = grids[0];
    if (grids.some((g) => g[0] !== rows || g[1] !== faces)) t.bad('patchsize');
    if (rows < 1 || rows * faces > 40000) t.bad('patchsize');
    const [x, y, z] = grids.map((g) => Float64Array.from(g[2]));
    const c = args[args.length - 1];
    const color = t.color(c);
    const out = { x, y, ...(z && { z }), rows, faces, spec: { line: '-', marker: 'none', color }, ...(color !== null && { tones: t.tones('FaceColor', c) }) };
    if (color === null) {
      const v = isText(c) || mm.isBox(c) || mm.isFn(c) || mm.isComplex(c) ? [] : mm.values(mm.toDouble(c));
      if (v.length !== faces && v.length !== 1) t.bad('patchcolor');
      out.c = Float64Array.from({ length: faces }, (_, k) => (v.length === 1 ? v[0] : v[k]));
    }
    return [out];
  };

  // xticks(v), v going up, or 'auto'. [] takes the ticks away. The ends may be -Inf and Inf, and one NaN is no tick, as MATLAB.
  const ticks = (v, t) => {
    const mm = M();
    if ((mm.isChar(v) || mm.isCell(v)) && !mm.numel(v)) return [];
    if (isText(v)) { if (t.word(v) !== 'auto') t.bad('ticks', undefined, MAX_TICKS); return 'auto'; }
    if (mm.isBox(v) || mm.isFn(v) || mm.isComplex(v)) t.bad('ticks', undefined, MAX_TICKS);
    const at = Array.from(mm.values(mm.toDouble(v)));
    // A row or a column, as MATLAB: a matrix is an error.
    const grid = mm.isMat(v) && mm.shape(v)[0] > 1 && mm.shape(v)[1] > 1;
    if (grid || at.length > MAX_TICKS || !at.every((s, k) => (k ? s > at[k - 1] : at.length === 1 || !Number.isNaN(s)))) t.bad('ticks', undefined, MAX_TICKS);
    return at;
  };
  // xticklabels(c): the lines of a label, one for each tick: texts, numbers, or a cell array of them. 'auto' goes back to the
  // values.
  const tickLabels = (v, t) => {
    const mm = M();
    if (t.lower(v) === 'auto') return 'auto';
    if (mm.isStruct(v) || mm.isFn(v)) t.bad('ticklabels');
    return mm.isMat(v) && !mm.isChar(v) && !mm.numel(v) ? [] : t.label(v);
  };

  const run = (name, args, t) => {
    const axis = name[0];
    const option = (words, code) => { const w = t.lower(args[0]); if (!words.includes(w)) t.bad(code); return w; };
    switch (name) {
      case 'pie': return { draw: { kind: name, series: pie(args, t) } };
      case 'fplot': return { draw: { kind: name, series: fplot(args, t) } };
      case 'boxplot': return { draw: { kind: name, series: boxplot(args, t) } };
      case 'patch': return { draw: { kind: name, series: patch(args, t) } };
      case 'xticks': case 'yticks': return { figure: { ticks: [axis, ticks(args[0], t)] } };
      case 'xticklabels': case 'yticklabels': return { figure: { ticklabels: [axis, tickLabels(args[0], t)] } };
      case 'xscale': case 'yscale': case 'zscale': return { figure: { scale: [axis, option(['linear', 'log'], 'scale')] } };
      default: return { figure: { yyaxis: option(['left', 'right'], 'yyaxis') } };
    }
  };

  A.plots = { FUNCTIONS, run };
})(globalThis.Alisti = globalThis.Alisti || {});
