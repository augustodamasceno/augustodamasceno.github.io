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
