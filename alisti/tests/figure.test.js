/*
  Alisti Figure Tests

  Copyright (c) 2026, Augusto Damasceno.
  All rights reserved.

  SPDX-License-Identifier: BSD-2-Clause
*/
/* Battery for alisti/src/figure.js. Output: figure.json. Checked by test_figure.py. */
const { axis, label, lineSpec, histogram } = Alisti.figure;

// axis(lo, hi): ticks for ranges of every size, a single value, and the ends of the doubles.
const out = (lo, hi) => {
  const a = axis(lo, hi);
  return { lo: enc(a.lo), hi: enc(a.hi), step: enc(a.step), ticks: a.ticks.map(enc), labels: a.ticks.map((t) => label(t, a.step)) };
};
const HAND = [[0, 1], [0, 6.283185307179586], [-1, 1], [0, 100], [1, 1], [0, 0], [-3, -3], [0.1, 0.3], [1e6, 3e6],
  [0, 1e-5], [123456, 123457], [-1e-300, 1e-300], [5e-324, 1e-323], [1e300, 1.7e308], [-1.7e308, 1.7e308],
  [-Number.MAX_VALUE, Number.MAX_VALUE], [Number.MAX_VALUE, Number.MAX_VALUE], [0.999, 1.001], [-0.5, 0.25], [2, 2000],
  // A few steps of the doubles from end to end: the ticks must not repeat.
  [1e16, 1e16 + 4], [1e15, 1e15 + 0.25], [1, 1 + 2.220446049250313e-16], [-1e16 - 4, -1e16], [4503599627370496, 4503599627370497],
  [1e13, 1e13 + 1], [1e14, 1e14 + 1], [123456789012345, 123456789012346], [1e300, 1e300 * (1 + 4.440892098500626e-16)]];
for (const [lo, hi] of HAND) record('axis', [enc(lo), enc(hi)], out(lo, hi));
for (let k = 0; k < 400; k++) {
  const a = pick([Number(decimal()) * pick([1, -1]), anyDouble(), int(-1000, 1000) / pick([1, 10, 1000])]);
  const b = pick([Number(decimal()) * pick([1, -1]), anyDouble(), a + Math.abs(a) * 1e-6, a]);
  const lo = Math.min(a, b);
  const hi = Math.max(a, b);
  if (Number.isFinite(lo) && Number.isFinite(hi)) record('axis', [enc(lo), enc(hi)], out(lo, hi));
}

// minorTicks(lo, hi, ticks, log): the places between the ticks, for grid minor, with the ticks of axis and with ticks of a script.
const { minorTicks } = Alisti.figure;
const fine = (lo, hi, ticks, log) => record('minorTicks', [enc(lo), enc(hi), ticks.map(enc), log], minorTicks(lo, hi, ticks, log).map(enc));
for (const [lo, hi] of [[0, 1], [0, 2], [0, 5], [-1, 1], [0.3, 9.7], [0, 0.5], [-3, 250], [1e-5, 3e-5], [0, 1e8], [7, 7.25]]) fine(lo, hi, axis(lo, hi).ticks, false);
for (const ticks of [[], [2], [1, 2, 4, 8], [0, 3], [1, 1.5, 4], [-5, 20]]) fine(0, 10, ticks, false);
for (const [lo, hi] of [[1, 100], [3, 700], [2, 3], [0.004, 0.2], [1e-3, 1e3], [1, 1e12], [1, 1e14], [1e-300, 1e-298], [9, 11]]) fine(lo, hi, [1, 10, 100].filter((t) => t >= lo && t <= hi), true);
for (let k = 0; k < 200; k++) {
  const lo = pick([int(-50, 50), random() * 10, -random() * 1e6, random() * 1e-4]);
  const hi = lo + pick([int(1, 100), random() * 50 + 0.1, random() * 1e6 + 1]);
  fine(lo, hi, axis(lo, hi).ticks, false);
  const from = 10 ** int(-20, 20) * (1 + 8 * random());
  fine(from, from * 10 ** (5 * random() + 0.01), [], true);
}

// lineSpec: every short mix of parts, and wrong ones.
const PARTS = ['-', '--', ':', '-.', 'o', '+', '*', '.', 'x', 's', 'd', '^', 'v', '>', '<', 'p', 'h', 'r', 'g', 'b', 'c', 'm', 'y', 'k', 'w', 'q', ' ', 'O', '1'];
const SPECS = ['', '-', '--o', 'r:', 'ro', '-.*', 'o-', '--r', 'k.', '---', '--:', 'oo', 'rg', 'x-x', 'red', ' -', '- '];
for (let k = 0; k < 400; k++) SPECS.push(Array.from({ length: int(1, 3) }, () => pick(PARTS)).join(''));
for (const s of SPECS) record('lineSpec', s, lineSpec(s));

// histogram(values, n), and with n null the bins that MATLAB chooses: compared with the same rule in numeric_ref.py.
const HISTS = [[[1, 2, 2, 3, 3, 3], 3], [[5], 10], [[], 4], [[0, 1], 1], [[0.1, 0.2, 0.3], 3], [[NaN, 1, Infinity, 2], 2],
  [[-1e308, 1e308], 2], [[1, 1, 1], 5], [[0, 0.1, 0.2, 0.30000000000000004, 0.4], 4], [[0.37, 0.41], 4], [[1, 5], 7], [[5.25, 5.25], 3],
  [[1, 2, 3, 4, 5], null], [[0, 50], null], [[0, 51], null], [[0.5, 1.5, 2.5, 3.5], null], [[7], null], [[], null], [[5.3, 5.3], null],
  [[1, 2, 3, 4, 1000], null], [[NaN, 1, Infinity, 3], null], [[-1e308, 1e308], null], [[0.13, 0.52, 0.91, 0.27, 0.66, 0.05], null]];
for (let k = 0; k < 300; k++) {
  const n = int(1, 40);
  const count = int(0, 60);
  const scale = pick([1, 0.1, 1e-300, 1e300, 1000, 3]);
  const values = Array.from({ length: count }, () => pick([random() * scale, int(-5, 5) * scale / 4, Number(decimal()), pick(SPECIAL)]));
  HISTS.push([values, n], [values, null], [values.map((x) => Math.round(x)), null]);
}
for (const [v, n] of HISTS) {
  const h = histogram(Float64Array.from(v), n);
  record('histogram', [v.map(enc), n], h && { edges: Array.from(h.edges, enc), counts: Array.from(h.counts, enc) });
}

// colormap(m): the color map as whole numbers from 0 to 255. colorIndex(c, lo, hi, m): the color of c. climOf(values):
// the smallest and largest finite values. sind and cosd of an angle in degrees, and viewMatrix(az, el) from them.
const { colormap, colorIndex, climOf, sind, cosd, viewMatrix } = Alisti.figure;
for (const m of [256, 1, 2, 3, 7, 64, 255, 257, 1000]) record('colormap', m, colormap(m));
const CI = [[0, 0, 1], [1, 0, 1], [0.5, 0, 1], [NaN, 0, 1], [Infinity, 0, 1], [-Infinity, 0, 1], [2, 0, 1], [-1, 0, 1], [5, 5, 5],
  [NaN, 5, 5], [0.999999, 0, 1], [1e308, -1e308, 1e308], [-1e308, -1e308, 1e308], [0, -1e308, 1e308], [3, 1, 2], [4, 2, 1],
  [5e-324, 0, 1e-323], [1e-323, 0, 1e-323], [0.1 + 0.2, 0, 0.3]];
for (let k = 0; k < 3000; k++) {
  const a = pick([Number(decimal()), random() * 10, int(-5, 5), anyDouble()]);
  const b = pick([a + random() * 10, a * (1 + random()), Number(decimal()), a + 1, anyDouble()]);
  const [lo, hi] = Number.isFinite(a) && Number.isFinite(b) ? [Math.min(a, b), Math.max(a, b)] : [0, 1];
  const c = pick([lo + random() * (hi - lo), lo, hi, lo - random(), hi + random(), Number(decimal()), pick(SPECIAL), anyDouble(), lo + (hi - lo) * int(0, 8) / 8]);
  CI.push([c, lo, hi]);
}
for (const [c, lo, hi] of CI) for (const m of [256, 64, 2, 1, 7]) record('colorIndex', [enc(c), enc(lo), enc(hi), m], colorIndex(c, lo, hi, m));
const CL = [[], [NaN], [1], [1, 2], [NaN, Infinity, -Infinity], [-0, 0], [0, -0], [3, NaN, -2, Infinity], [5e-324], [-1e308, 1e308]];
for (let k = 0; k < 300; k++) CL.push(Array.from({ length: int(0, 12) }, () => pick([Number(decimal()), random(), pick(SPECIAL), anyDouble()])));
for (const v of CL) {
  const out = climOf(v);
  record('climOf', v.map(enc), out && out.map(enc));
}
// contourCurves, contourMatrix and contourFill on random grids, with levels at grid values, between them and outside, saddles, NaN and
// inf corners, and grids that are not evenly spaced.
{
  const { contourCurves, contourMatrix, contourFill } = Alisti.figure;
  const GRIDS = [];
  GRIDS.push({ rows: 2, cols: 2, x: [0, 1, 0, 1], y: [0, 0, 1, 1], z: [1, 0, 1, 0], levels: [0.5] });
  GRIDS.push({ rows: 2, cols: 2, x: [0, 1, 0, 1], y: [0, 0, 1, 1], z: [1, 0, 0, 1], levels: [0.4, 0.5, 0.6] });
  GRIDS.push({ rows: 2, cols: 2, x: [0, 1, 0, 1], y: [0, 0, 1, 1], z: [0, 1, 1, 0], levels: [0.5, 0.25, 0.75].sort() });
  GRIDS.push({ rows: 3, cols: 3, x: [0, 1, 2, 0, 1, 2, 0, 1, 2], y: [0, 0, 0, 1, 1, 1, 2, 2, 2], z: [0, 1, 0, 1, NaN, 1, 0, Infinity, 0], levels: [0.5] });
  for (let k = 0; k < 600; k++) {
    const rows = int(2, 7);
    const cols = int(2, 7);
    const n = rows * cols;
    const xs = Array.from({ length: cols }, (_, j) => j * pick([1, 0.5, 0.1]) + (random() < 0.3 ? random() * 0.1 : 0));
    const ys = Array.from({ length: rows }, (_, i) => i * pick([1, 2, 0.3]) - pick([0, 5]));
    const z = Array.from({ length: n }, () => (random() < k % 5 * 0.03 ? pick([NaN, Infinity]) : k % 3 === 0 ? int(0, 3) : pick([int(-3, 3), Number(decimal()), random() * 10 - 5])));
    const fin = z.filter(Number.isFinite);
    const levels = Array.from({ length: int(0, 5) }, () => pick([pick(fin.length ? fin : [0]), random() * 10 - 5, int(-3, 3) + 0.5, Number(decimal())]));
    const sorted = Array.from(new Set(levels)).sort((a, b) => a - b);
    GRIDS.push({ rows, cols, x: Array.from({ length: n }, (_, q) => xs[q % cols]), y: Array.from({ length: n }, (_, q) => ys[Math.floor(q / cols)]), z, levels: sorted });
  }
  for (const g of GRIDS) {
    const x = Float64Array.from(g.x);
    const y = Float64Array.from(g.y);
    const z = Float64Array.from(g.z);
    const input = [g.rows, g.cols, g.x.map(enc), g.y.map(enc), g.z.map(enc), g.levels.map(enc)];
    record('contourCurves', input, g.levels.map((L) => contourCurves(x, y, z, g.rows, g.cols, L).map((c) => Array.from(c, enc))));
    record('contourMatrix', input, Array.from(contourMatrix(x, y, z, g.rows, g.cols, Float64Array.from(g.levels)).data, enc));
    record('contourFill', input, contourFill(x, y, z, g.rows, g.cols, Float64Array.from(g.levels)).map(([b, p]) => [b, p.map(enc)]));
  }
}

const ANGLES = [0, 90, 180, 270, 360, -90, -180, -270, -360, 450, 720, -37.5, 30, 45, -45, 60, 1e20, -1e20, 0.5, 89.99999999999999,
  5e-324, -0, 1e-300, 359.99999999999994, 3600, 135, 225, 315];
for (let k = 0; k < 800; k++) ANGLES.push(pick([Number(decimal()), random() * 720 - 360, int(-720, 720), int(-8, 8) * 45, anyDouble()]));
for (const d of ANGLES) if (Number.isFinite(d)) record('sincosd', enc(d), [enc(sind(d)), enc(cosd(d))]);
for (let k = 0; k < 600; k++) {
  const az = pick(ANGLES);
  const el = pick(ANGLES);
  if (Number.isFinite(az) && Number.isFinite(el)) record('viewMatrix', [enc(az), enc(el)], viewMatrix(az, el).map((r) => r.map(enc)));
}

// maps: gray, hot, jet and cool with m rows. shade: the values inside a face. polar: the point of an angle and a radius.
{
  const { maps, channel, shade, polar } = Alisti.figure;
  for (const name of Object.keys(maps)) for (const m of [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 13, 16, 64, 100, 255, 256, 257]) record('maps', [name, m], maps[name](m).map((r) => r.map(enc)));
  for (let k = 0; k <= 1000; k++) record('channel', enc(k / 1000), channel(k / 1000));
  for (let k = 0; k < 400; k++) {
    const z = Array.from({ length: 4 }, () => pick([Number(decimal()), random() * 10, int(-5, 5)]));
    const n = int(1, 8);
    record('shade', [z.map(enc), n], enc(shade(z, n)));
  }
  for (let k = 0; k < 600; k++) {
    const [t, r] = [pick([random() * 7, random() * 100 - 50, int(-8, 8) * Math.PI / 4]), pick([random() * 10, -random(), int(-3, 3), Number(decimal())])];
    record('polar', [enc(t), enc(r)], polar(t, r).map(enc));
  }
}
