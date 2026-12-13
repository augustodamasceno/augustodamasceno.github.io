/*
  Alisti Figure Tests

  Copyright (c) 2026, Augusto Damasceno.
  All rights reserved.

  SPDX-License-Identifier: BSD-2-Clause
*/
/* Battery for alisti/src/figure.js. Output: figure.json. Checked by test_figure.py. */
const { bounds, axis, label } = Alisti.figure;

// axis(lo, hi): ticks for ranges of every size, a single value, and the ends of the doubles.
const out = (lo, hi) => {
  const a = axis(lo, hi);
  return { lo: enc(a.lo), hi: enc(a.hi), step: enc(a.step), ticks: a.ticks.map(enc), labels: a.ticks.map((t) => label(t, a.step)) };
};
const HAND = [[0, 1], [0, 6.283185307179586], [-1, 1], [0, 100], [1, 1], [0, 0], [-3, -3], [0.1, 0.3], [1e6, 3e6],
  [0, 1e-5], [123456, 123457], [-1e-300, 1e-300], [5e-324, 1e-323], [1e300, 1.7e308], [-1.7e308, 1.7e308],
  [-Number.MAX_VALUE, Number.MAX_VALUE], [Number.MAX_VALUE, Number.MAX_VALUE], [0.999, 1.001], [-0.5, 0.25], [2, 2000]];
for (const [lo, hi] of HAND) record('axis', [enc(lo), enc(hi)], out(lo, hi));
for (let k = 0; k < 400; k++) {
  const a = pick([Number(decimal()) * pick([1, -1]), anyDouble(), int(-1000, 1000) / pick([1, 10, 1000])]);
  const b = pick([Number(decimal()) * pick([1, -1]), anyDouble(), a + Math.abs(a) * 1e-6, a]);
  const lo = Math.min(a, b);
  const hi = Math.max(a, b);
  if (Number.isFinite(lo) && Number.isFinite(hi)) record('axis', [enc(lo), enc(hi)], out(lo, hi));
}

// bounds: the finite points only. NaN and inf are gaps.
const V = (...xs) => Float64Array.from(xs);
const LINES = [
  [{ x: V(1, 2, 3), y: V(4, -5, 6) }],
  [{ x: V(1, 2, 3), y: V(NaN, 2, Infinity) }, { x: V(-1, 0), y: V(10, 0) }],
  [{ x: V(), y: V() }],
  [{ x: V(NaN), y: V(1) }],
  [{ x: V(0, 1), y: V(-0, 0) }],
];
for (const lines of LINES) {
  const b = bounds(lines);
  record('bounds', lines.map(({ x, y }) => [enc(x), enc(y)]), b && { x: b.x.map(enc), y: b.y.map(enc) });
}

// logAxis(lo, hi), lo and hi above 0: ticks at powers of ten that cover the data.
const { logAxis, lineSpec, histogram } = Alisti.figure;
const LOGS = [[1, 10], [1, 1], [0.5, 2], [3, 7], [1e-3, 1e3], [5e-324, 1.7976931348623157e308], [1e-300, 1e-299], [2, 2],
  [0.1, 0.1], [1e-5, 1], [123, 4567], [1e100, 1e101], [9.99e-1, 1.001], [1e-323, 1e-322], [1e307, 1e308], [7, 7e15]];
for (let k = 0; k < 300; k++) {
  const a = Math.abs(pick([anyDouble(), Number(decimal()), random() * 1000]));
  const b = Math.abs(pick([anyDouble(), Number(decimal()), a * (1 + random()), a]));
  if (a > 0 && b > 0 && Number.isFinite(a) && Number.isFinite(b)) LOGS.push([Math.min(a, b), Math.max(a, b)]);
}
for (const [lo, hi] of LOGS) {
  const a = logAxis(lo, hi);
  record('logAxis', [enc(lo), enc(hi)], { lo: enc(a.lo), hi: enc(a.hi), ticks: a.ticks.map(enc), labels: a.labels });
}

// lineSpec: every short mix of parts, and wrong ones.
const PARTS = ['-', '--', ':', '-.', 'o', '+', '*', '.', 'x', 's', 'd', '^', 'v', '>', '<', 'p', 'h', 'r', 'g', 'b', 'c', 'm', 'y', 'k', 'w', 'q', ' ', 'O', '1'];
const SPECS = ['', '-', '--o', 'r:', 'ro', '-.*', 'o-', '--r', 'k.', '---', '--:', 'oo', 'rg', 'x-x', 'red', ' -', '- '];
for (let k = 0; k < 400; k++) SPECS.push(Array.from({ length: int(1, 3) }, () => pick(PARTS)).join(''));
for (const s of SPECS) record('lineSpec', s, lineSpec(s));

// histogram(values, n): compared with numpy.histogram.
const HISTS = [[[1, 2, 2, 3, 3, 3], 3], [[5], 10], [[], 4], [[0, 1], 1], [[0.1, 0.2, 0.3], 3], [[NaN, 1, Infinity, 2], 2],
  [[-1e308, 1e308], 2], [[1, 1, 1], 5], [[0, 0.1, 0.2, 0.30000000000000004, 0.4], 4]];
for (let k = 0; k < 300; k++) {
  const n = int(1, 40);
  const count = int(0, 60);
  const scale = pick([1, 0.1, 1e-300, 1e300, 1000, 3]);
  HISTS.push([Array.from({ length: count }, () => pick([random() * scale, int(-5, 5) * scale / 4, Number(decimal()), pick(SPECIAL)])), n]);
}
for (const [v, n] of HISTS) {
  const h = histogram(Float64Array.from(v), n);
  record('histogram', [v.map(enc), n], h && { edges: Array.from(h.edges, enc), counts: Array.from(h.counts, enc) });
}
