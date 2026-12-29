/*
  Alisti Figure

  Copyright (c) 2026, Augusto Damasceno.
  All rights reserved.

  SPDX-License-Identifier: BSD-2-Clause
*/
/* The math of a figure: axes with round ticks, and the text of each tick; MATLAB's line specs such as '--o'; the bins of a histogram, by MATLAB's rule; the
 * color map of imagesc, surf and mesh, with MATLAB's scaled color index, and the maps gray, hot, jet and cool; the
 * values inside a face for shading interp; the points of a polar plot; MATLAB's 3-D view (viewmtx); and the lines and
 * filled regions of contour and contourf, by marching squares.
 * The page draws it (assets/js/pages/alisti.js). Tests: alisti/tests/figure.test.js and test_figure.py. */
(function (A) {
  'use strict';
  const BIG = Number.MAX_VALUE;
  const MOST_BINS = 65536; // the most bins of a histogram with no count

  // A round step near span / count: 1, 2 or 5 times a power of ten.
  const roundStep = (span, count) => {
    const raw = span / count;
    const power = 10 ** Math.floor(Math.log10(raw));
    const m = raw / power;
    return (m <= 1 ? 1 : m <= 2 ? 2 : m <= 5 ? 5 : 10) * power;
  };

  // An axis from lo to hi with about count ticks: { lo, hi, step, ticks }. lo and hi grow to the ticks around the
  // data, so 0 to 6.28 becomes 0 to 7. A single value v gets room around it: v - |v| / 10 to v + |v| / 10, or -1 to 1.
  // Each tick is k * step for a whole k, so its error does not add up from tick to tick.
  // A range too small for round steps (subnormal numbers, where 10^k is 0) is treated as a single value. So is a range
  // of a few steps of the doubles, such as 1e16 to 1e16 + 4: past 1e13 steps from 0 the ticks k * step would repeat,
  // and their labels too.
  const axis = (lo, hi, count = 5) => {
    let step = roundStep(hi / 2 - lo / 2, count / 2);
    if (lo === hi || !(step > 0) || !Number.isFinite(step) || (hi - lo) / step > 100 || Math.max(Math.abs(lo), Math.abs(hi)) / step > 1e13) {
      const wide = Math.max(Math.abs(lo), Math.abs(hi)) / 10;
      const room = wide > 1e-300 ? wide : 1;
      lo = Math.max(lo - room, -BIG);
      hi = Math.min(hi + room, BIG);
      step = roundStep(hi / 2 - lo / 2, count / 2);
    }
    let first = Math.floor(lo / step);
    let last = Math.ceil(hi / step);
    // k * step is rounded, and lo / step may round to 0: move one step out until the ticks cover the data.
    if (first * step > lo) first -= 1;
    if (last * step < hi) last += 1;
    // Past the largest double, stay inside it.
    if (!Number.isFinite(first * step)) first += 1;
    if (!Number.isFinite(last * step)) last -= 1;
    const ticks = [];
    for (let k = first; k <= last && ticks.length < 50; k++) ticks.push(k * step || 0);
    return { lo: Math.min(lo, ticks[0]), hi: Math.max(hi, ticks[ticks.length - 1]), step, ticks };
  };

  // The text of a tick: as many decimals as the step needs, so 0.30000000000000004 is 0.3. Very large or very
  // small ticks use powers of ten: 2e+6, 5e-5.
  const label = (v, step) => {
    if (v === 0) return '0';
    const big = Math.max(Math.abs(v), step);
    if (big >= 1e6 || step < 1e-4) {
      const digits = Math.max(0, Math.floor(Math.log10(big)) - Math.floor(Math.log10(step)));
      return v.toExponential(Math.min(digits, 20)).replace(/\.?0+e/, 'e');
    }
    const decimals = Math.max(0, -Math.floor(Math.log10(step)));
    return v.toFixed(decimals);
  };

  // A MATLAB line spec, such as '--o', 'r' or ':*': { line, marker, color }, or null if it is not one. line is
  // '-', '--', ':', '-.' or 'none'; marker one of o + * . x s d ^ v > < p h, or 'none'; color a letter of rgbcmykw,
  // or null. Each part at most once, in any order. A marker with no line draws markers only, as MATLAB.
  const MARKERS = 'o+*.xsd^v<>ph';
  const LETTERS = 'rgbcmykw';
  const lineSpec = (text) => {
    let line = null;
    let marker = null;
    let color = null;
    for (let i = 0; i < text.length; i++) {
      const two = text.slice(i, i + 2);
      const c = text[i];
      if (two === '--' || two === '-.' || c === '-' || c === ':') {
        if (line) return null;
        line = two === '--' || two === '-.' ? two : c;
        if (line.length === 2) i += 1;
      } else if (MARKERS.includes(c)) {
        if (marker) return null;
        marker = c;
      } else if (LETTERS.includes(c)) {
        if (color) return null;
        color = c;
      } else return null;
    }
    return { line: line || (marker ? 'none' : '-'), marker: marker || 'none', color };
  };

  // ----- The bins of histcounts and histogram -----
  // MATLAB does not say how it chooses the edges. This rule was found by typing calls in MATLAB R2026b: it gives the
  // same edges, bit for bit, in all the cases of tests/matlab_values.json but one (alisti/README.md).
  const pow10 = (k) => (Number.isNaN(k) ? NaN : Number('1e' + k));
  // How far the double next to 10^j is from 10^j, as a fraction of it. 10^0 to 10^22 are exact.
  const offBy = (j) => {
    if (j >= 0 && j <= 22) return 0;
    const f = new Float64Array([pow10(j)]);
    const bits = new BigUint64Array(f.buffer)[0];
    const e = Number((bits >> 52n) & 2047n) - 1075;
    const m = (bits & ((1n << 52n) - 1n)) | (1n << 52n);
    const [tn, td] = e >= 0 ? [m << BigInt(e), 1n] : [m, 1n << BigInt(-e)];
    const [pn, pd] = j >= 0 ? [10n ** BigInt(j), 1n] : [1n, 10n ** BigInt(-j)];
    const d = tn * pd - pn * td;
    const q = Number(((d < 0n ? -d : d) << 80n) / (pn * td)) / 2 ** 80;
    return d < 0n ? -q : q;
  };
  // floor(log10(r)) with log10 rounded to the nearest double, as MATLAB has it: a value a few bits under 10^j counts as
  // 10^j, because its log10 rounds to j.
  const decade = (r) => {
    if (!(r > 0) || r === Infinity) return NaN; // no power of ten: the edges come out NaN, and the caller stops
    let k = Math.floor(Math.log10(r));
    while (pow10(k) > r) k -= 1;
    while (pow10(k + 1) <= r) k += 1;
    const j = k + 1;
    const size = Math.abs(j);
    const top = pow10(j);
    if (j === 0 || size > 300 || top - r > top * 1e-12) return k;
    const step = 2 ** (31 - Math.clz32(size) - 52); // from |j| to the next double away from 0
    const half = (j > 0 && (size & (size - 1)) === 0 ? step / 2 : step) / 2; // half the way from j to the double on the side of log10(r)
    return (top - r) / top - offBy(j) < half * Math.LN10 ? j : k;
  };
  // The distance from |x| to the next larger double.
  const gapAt = (x) => {
    const a = Math.abs(x);
    if (a < 2 ** -1021) return Number.MIN_VALUE;
    let e = Math.floor(Math.log2(a));
    if (2 ** e > a) e -= 1;
    if (2 ** (e + 1) <= a) e += 1;
    return 2 ** (e - 52);
  };
  // The edges for the finite values v: n bins, or with n null the bins MATLAB chooses. deviation(v): their std.
  // Null when the values are too far apart.
  const binEdges = (v, n, deviation) => {
    const count = n === null ? 1 : n;
    if (!v.length) return Float64Array.from({ length: count + 1 }, (_, k) => k);
    const lo = v.reduce((a, b) => Math.min(a, b));
    const hi = v.reduce((a, b) => Math.max(a, b));
    if (!Number.isFinite(hi - lo)) return null;
    // The last edge is never under the largest value.
    const ramp = (left, w, bins) => Float64Array.from({ length: bins + 1 }, (_, k) => (k === bins ? Math.max(left + k * w, hi) : left + k * w));
    if (lo === hi) {
      // One value: a range of 1 around it that starts and ends on a half. Past 2^52 the range grows with the gap between doubles.
      const range = Math.max(1, Math.ceil(count * gapAt(lo)));
      const left = Math.floor(2 * (lo - range / 4)) / 2;
      const right = Math.ceil(2 * (lo + range / 4)) / 2;
      return ramp(left, (right - left) / count, count);
    }
    if (n === null) {
      // Whole numbers at most 50 apart get one bin each.
      if (hi - lo <= 50 && v.every(Number.isInteger)) return ramp(lo - 0.5, 1, hi - lo + 1);
      // Scott's rule, with the width moved to 1, 2, 3, 5 or 10 times a power of ten.
      const raw = (3.5 * deviation(v)) / Math.cbrt(v.length);
      if (!(raw > 0) || !Number.isFinite(raw)) return null;
      const p = pow10(decade(raw));
      const rel = raw / p;
      const w = (rel < 1.5 ? 1 : rel < 2.5 ? 2 : rel < 4 ? 3 : rel < 7.5 ? 5 : 10) * p;
      const left = Math.min(w * Math.floor(lo / w), lo);
      const bins = Math.max(1, Math.ceil((hi - left) / w));
      return bins > MOST_BINS ? null : ramp(left, w, bins);
    }
    // n bins: the left edge on a round number at or under the smallest value, then the smallest round width that
    // keeps the largest value in the last bin.
    const r = (hi - lo) / n;
    const p = pow10(decade(r));
    const unit = p * Math.floor(r / p);
    const at = unit * Math.floor(lo / unit);
    const left = at <= lo ? at : lo; // a width just under a power of ten gives a unit of 0, and the smallest value stays
    if (n === 1) return Float64Array.of(left, hi);
    const [least, most] = [(hi - left) / n, (hi - left) / (n - 1)];
    const q = pow10(decade(most - least));
    return ramp(left, q * Math.ceil(least / q), n);
  };
  // histogram(values, n) and histcounts(values, n): those edges and the count of each bin. A bin takes its left edge, and
  // the last one its right edge too. NaN and inf are left out, as MATLAB. Returns { edges, counts }, or null when the
  // values are too far apart or two edges are the same double.
  const histogram = (values, n = null) => {
    const v = Array.from(values).filter(Number.isFinite);
    const deviation = (list) => {
      const s = A.data.std(new A.matrix.Mat(1, list.length, Float64Array.from(list)), 0, 2);
      return typeof s === 'number' ? s : A.matrix.values(s)[0];
    };
    const given = n !== null && typeof n !== 'number';
    const edges = given ? n : binEdges(v, n, deviation);
    if (!edges) return null;
    const bins = edges.length - 1;
    if (!given) for (let i = 0; i < bins; i++) if (!(edges[i] < edges[i + 1])) return null;
    const counts = new Float64Array(bins);
    for (const x of v) {
      if (given && (x < edges[0] || x > edges[bins])) continue;
      let [a, b] = [0, bins]; // a: the last edge at or under x
      while (b - a > 1) {
        const m = (a + b) >> 1;
        if (edges[m] <= x) a = m; else b = m;
      }
      counts[a] += 1;
    }
    return { edges, counts };
  };

  // ----- the colors of the page -----
  // What the page draws with when no statement chooses a color: the first three lines (series), the text, what is less
  // strong (muted), the page, the surface of a plot, and the three anchors of the color map. These are the ones of the
  // site. _data/alisti_colors.json has the other palettes of the Colors menu, and paint takes one of them, as
  // { colors: { text, muted, page, surface }, series, map } with codes such as #b069ff. paint() goes back to the site's.
  const bytesOf = (code) => [1, 3, 5].map((k) => parseInt(code.slice(k, k + 2), 16));
  const SITE = { colors: { text: '#ece6f5', muted: '#9a90ad', page: '#0e0b16', surface: '#161122' }, series: ['#b069ff', '#02b902', '#d26dc5'], map: ['#553396', '#b069ff', '#f1e8ff'] };
  const inks = {};
  const paint = ({ colors, series, map } = SITE) => {
    for (const key of Object.keys(SITE.colors)) inks[key] = bytesOf(colors[key]);
    inks.series = series.map(bytesOf);
    inks.map = map.map(bytesOf);
  };
  paint();

  // ----- colors of values -----
  // The color map: one hue, from the color nearest to the surface of the plot (low values) to the one farthest from it
  // (high values), so the order of the values shows in the lightness. The site's is purple, from dark to light, and a
  // palette with a light surface goes from light to dark. 256 colors, as MATLAB's default map. Each color is linear in
  // sRGB between the three anchors of the palette, #553396, #b069ff (the site's purple) and #f1e8ff here. No channel turns
  // back from one anchor to the next, so the lightness goes one way only. The first color has 2:1 contrast with the
  // surface, so low cells still show.
  const MAP_SIZE = 256;
  const colormap = (m = MAP_SIZE) => Array.from({ length: m }, (_, k) => {
    const s = (m > 1 ? k / (m - 1) : 0) * 2;
    const part = Math.min(1, Math.floor(s));
    const u = s - part;
    const [a, b] = [inks.map[part], inks.map[part + 1]];
    return a.map((v, i) => Math.floor(v + (b[i] - v) * u + 0.5));
  });
  // MATLAB's maps that a formula gives: maps.hot(m) has m rows [r, g, b] with values from 0 to 1. Each channel is made of
  // straight ramps along the rows.
  const clip = (v) => Math.min(1, Math.max(0, v));
  const mapRows = (m, row) => Array.from({ length: m }, (_, k) => row(k));
  const maps = {
    // From black to white.
    gray: (m) => mapRows(m, (k) => { const v = k / Math.max(m - 1, 1); return [v, v, v]; }),
    // Black, red, yellow, white: red goes up over the first n rows, green over the next n and blue over the rest.
    hot: (m) => {
      const n = Math.floor((3 * m) / 8);
      return mapRows(m, (k) => [n ? clip((k + 1) / n) : 1, n ? clip((k + 1 - n) / n) : 1, clip((k + 1 - 2 * n) / (m - 2 * n))]);
    },
    // From cyan to magenta.
    cool: (m) => mapRows(m, (k) => { const v = k / Math.max(m - 1, 1); return [v, 1 - v, 1]; }),
    // Blue, cyan, yellow, red: each channel is the same trapezoid, up over n rows, flat, and down over n rows. The one of
    // red starts n rows after the one of green, and the one of blue n rows before.
    jet: (m) => {
      const n = Math.ceil(m / 4);
      const start = Math.ceil(n / 2) - (m % 4 === 1 ? 1 : 0);
      const up = (j) => clip(Math.min(j, 3 * n - j) / n);
      return mapRows(m, (k) => [up(k + 1 - start - n), up(k + 1 - start), up(k + 1 - start + n)]);
    },
  };
  // A channel from 0 to 1 as a whole number from 0 to 255.
  const channel = (v) => Math.floor(v * 255 + 0.5);
  // shading interp: the values at the centers of the n × n parts of a face, row by row, from its corners z[0] at (i, j),
  // z[1] at (i, j + 1), z[2] at (i + 1, j + 1) and z[3] at (i + 1, j), linear along each side.
  const shade = (z, n) => Float64Array.from({ length: n * n }, (_, q) => {
    const u = ((q % n) + 0.5) / n;
    const v = (Math.floor(q / n) + 0.5) / n;
    return (z[0] * (1 - u) + z[1] * u) * (1 - v) + (z[3] * (1 - u) + z[2] * u) * v;
  });
  // The point at angle theta, in radians, and radius rho. A negative radius goes to the opposite side.
  const polar = (theta, rho) => [rho * Math.cos(theta), rho * Math.sin(theta)];
  // The color limits of some values: the smallest and largest finite ones, or null when none is finite.
  const climOf = (values) => {
    let lo = Infinity;
    let hi = -Infinity;
    for (const v of values) {
      if (!Number.isFinite(v)) continue;
      if (v < lo) lo = v;
      if (v > hi) hi = v;
    }
    return lo <= hi ? [lo, hi] : null;
  };
  // MATLAB's scaled color index, from 0: floor((c - lo) / (hi - lo) * m), kept from 0 to m - 1, so lo takes the first
  // color, hi the last, and values outside the limits the end colors. The differences are taken in halves, so that
  // -MAX to MAX does not overflow. NaN gives -1: the cell is not drawn. With lo = hi every number takes the middle
  // color.
  const colorIndex = (c, lo, hi, m = MAP_SIZE) => {
    if (Number.isNaN(c)) return -1;
    if (!(lo < hi)) return Math.floor(m / 2);
    const k = Math.floor(((c / 2 - lo / 2) / (hi / 2 - lo / 2)) * m);
    return k < 0 ? 0 : k > m - 1 ? m - 1 : k;
  };

  // ----- 3-D -----
  // sin and cos of an angle in degrees, exact at multiples of 90, as MATLAB's sind and cosd.
  const turn = (d) => ((d % 360) + 360) % 360;
  const sind = (d) => {
    const r = turn(d);
    return r % 90 === 0 ? [0, 1, 0, -1][r / 90] : Math.sin((r * Math.PI) / 180);
  };
  const cosd = (d) => {
    const r = turn(d);
    return r % 90 === 0 ? [1, 0, -1, 0][r / 90] : Math.cos((r * Math.PI) / 180);
  };
  // MATLAB's default view, and view(2) from above.
  const VIEW3 = [-37.5, 30];
  const VIEW2 = [0, 90];
  // The rows of MATLAB's orthographic viewmtx(az, el): a point p goes to x = r1 . p across the screen, y = r2 . p up
  // the screen, and r3 . p toward the viewer, so the faces with the smallest r3 . p are drawn first.
  const viewMatrix = (az, el) => [
    [cosd(az), sind(az), 0],
    [-sind(el) * sind(az), sind(el) * cosd(az), cosd(el)],
    [cosd(el) * sind(az), -cosd(el) * cosd(az), sind(el)],
  ];

  // ----- contours -----
  // The places between the ticks of an axis from lo to hi, for grid minor: a step of 2 is cut in 4 parts and any other in 5, and the
  // steps go on past the first tick and the last. On a log axis they are 2, 3 and so on to 9 times each power of ten.
  const minorTicks = (lo, hi, ticks, log = false) => {
    const out = [];
    const add = (v) => { if (v >= lo && v <= hi && out.length < 1000 && !ticks.includes(v)) out.push(v); };
    if (log) {
      const [from, to] = [Math.floor(Math.log10(lo)), Math.ceil(Math.log10(hi))];
      if (to - from <= 12) for (let k = from; k <= to; k++) for (let m = 2; m < 10; m++) add(Number(`${m}e${k}`));
      return out;
    }
    const between = (a, step) => {
      const parts = Number(step.toExponential(0)[0]) === 2 ? 4 : 5;
      for (let k = 1; k < parts; k++) add(a + (step * k) / parts);
    };
    const n = ticks.length;
    if (n < 2) return out;
    between(ticks[0] - (ticks[1] - ticks[0]), ticks[1] - ticks[0]);
    for (let k = 0; k + 1 < n; k++) between(ticks[k], ticks[k + 1] - ticks[k]);
    between(ticks[n - 1], ticks[n - 1] - ticks[n - 2]);
    return out;
  };

  // Contours on a grid of rows × cols points, row by row: x, y and z hold rows * cols values each. A cell has corners
  // 0 (i, j), 1 (i, j + 1), 2 (i + 1, j + 1) and 3 (i + 1, j). A corner is inside when z >= level. Where a side goes from inside
  // to outside, the level crosses it at t = (level - za) / (zb - za) of the way, by linear interpolation. A cell with one
  // corner that is not finite is the triangle of the other three, and one with more is left out. A saddle, two opposite corners
  // inside and the other two outside, joins its inside corners when the mean of the four, ((z0 + z1) + z2) + z3 divided by
  // 4, is inside too.
  const cornersOf = (z, cols, i, j) => {
    const c = [i * cols + j, i * cols + j + 1, (i + 1) * cols + j + 1, (i + 1) * cols + j];
    const hole = c.findIndex((k) => !Number.isFinite(z[k]));
    if (hole < 0) return c;
    const three = [1, 2, 3].map((k) => c[(hole + k) % 4]);
    return three.every((k) => Number.isFinite(z[k])) ? three : null;
  };
  const crossing = (x, y, z, a, b, level) => {
    const t = (level - z[a]) / (z[b] - z[a]);
    return [x[a] + t * (x[b] - x[a]), y[a] + t * (y[b] - y[a])];
  };
  const joined = (z, c, level) => (((z[c[0]] + z[c[1]]) + z[c[2]]) + z[c[3]]) / 4 >= level;
  // The curves of one level, each as [x0, y0, x1, y1, ...], with the high side on the left. MATLAB does not say in which order it
  // gives them. This rule was found by typing calls in MATLAB R2026b. It goes over the cells one row at a time. In a row, the pieces
  // of cells side by side join. Each of these then joins the open curves of the rows before, where the ends are the same numbers
  // to the last bit. Open curves come first, in the order of the piece that each starts with. Closed curves come after them, in
  // the order of their first piece, and start there. The bits depend on which end of a side the crossing is counted from: the
  // lower row or column, and in a triangle the first corner after the one that is missing.
  const contourCurves = (x, y, z, rows, cols, level) => {
    const inside = (k) => z[k] >= level;
    // The pieces of a cell: { p, q, from, to }, with the ends p and q, and the column of the side between two cells they are on.
    const pieces = (i, j) => {
      const c = cornersOf(z, cols, i, j);
      if (!c) return [];
      const [a, b, e, d] = c.length === 4 ? c : [];
      const sides = c.length === 4 ? [[a, b, false], [b, e, false], [d, e, true], [a, d, true]] : [[c[0], c[1], false], [c[1], c[2], false], [c[0], c[2], true]];
      const starts = [];
      const ends = [];
      for (const [u, v, back] of sides) {
        if (inside(u) === inside(v)) continue;
        const column = u % cols === v % cols ? u % cols : -1;
        (inside(back ? v : u) ? starts : ends).push({ at: crossing(x, y, z, u, v, level), column });
      }
      const piece = (s, t) => ({ p: s.at, q: t.at, from: s.column, to: t.column });
      if (starts.length < 2) return starts.map((s, k) => piece(s, ends[k]));
      const both = joined(z, c, level);
      if (inside(a)) {
        const [low, high] = starts;
        const [right, left] = ends;
        return both ? [piece(high, left), piece(low, right)] : [piece(low, left), piece(high, right)];
      }
      const [right, left] = starts;
      const [low, high] = ends;
      return both ? [piece(left, low), piece(right, high)] : [piece(left, high), piece(right, low)];
    };
    const same = (p, q) => p[0] === q[0] && p[1] === q[1];
    const keyOf = (p) => `${p[0]},${p[1]}`;
    const open = new Set();
    const [byStart, byEnd] = [new Map(), new Map()];
    const put = (map, p, one) => { const key = keyOf(p); if (map.has(key)) map.get(key).push(one); else map.set(key, [one]); };
    // The oldest open curve that starts or ends at p.
    const take = (map, p) => {
      const list = same(p, p) ? map.get(keyOf(p)) : null;
      while (list && list.length) { const one = list.shift(); if (open.delete(one)) return one; }
      return null;
    };
    const closed = [];
    let count = 0;
    for (let i = 0; i + 1 < rows; i++) {
      const parts = [];
      for (let j = 0; j + 1 < cols; j++) parts.push(...pieces(i, j));
      // The piece that goes on from an end on the side of a column, and whether some piece ends where one starts.
      const goes = new Map();
      const ended = new Map();
      for (const one of parts) { if (one.from >= 0) goes.set(one.from, one); if (one.to >= 0) ended.set(one.to, one); }
      const next = (one) => { const to = one.to >= 0 && goes.get(one.to); return to && same(one.q, to.p) ? to : null; };
      for (const first of parts) {
        const before = first.from >= 0 && ended.get(first.from);
        if (before && same(before.q, first.p)) continue;
        let points = [first.p, first.q];
        for (let one = next(first); one; one = next(one)) points.push(one.q);
        // turn: the first piece of the curve, and the place where that piece starts.
        count += 1;
        let key = count;
        let turn = [count, first.p];
        const earlier = (b) => { if (b[0] < turn[0]) turn = b; };
        const head = take(byEnd, points[0]);
        if (head) { points = head.points.concat(points.slice(1)); key = head.key; earlier(head.turn); }
        const ring = () => same(points[0], points[points.length - 1]);
        const tail = head && ring() ? null : take(byStart, points[points.length - 1]);
        if (tail) { points = points.concat(tail.points.slice(1)); earlier(tail.turn); }
        if (ring()) {
          const k = points.findIndex((p) => same(p, turn[1]));
          closed.push([turn[0], k > 0 ? [...points.slice(k, -1), ...points.slice(0, k + 1)] : points]);
        } else {
          const one = { points, key, turn };
          open.add(one);
          put(byStart, points[0], one);
          put(byEnd, points[points.length - 1], one);
        }
      }
    }
    const ordered = [...[...open].sort((a, b) => a.key - b.key).map((one) => one.points), ...closed.sort((a, b) => a[0] - b[0]).map(([, points]) => points)];
    return ordered.map((points) => Float64Array.from(points.flat()));
  };
  // The contour matrix of all the levels: for each curve a column with the level and the count of points, then a column for
  // each point. { cols, data } with the 2 rows of data one after the other.
  const contourMatrix = (x, y, z, rows, cols, levels) => {
    const [up, down] = [[], []];
    for (const level of levels) {
      for (const curve of contourCurves(x, y, z, rows, cols, level)) {
        up.push(level);
        down.push(curve.length / 2);
        for (let k = 0; k < curve.length; k += 2) { up.push(curve[k]); down.push(curve[k + 1]); }
      }
    }
    return { cols: up.length, data: Float64Array.from([...up, ...down]) };
  };
  // The part of a cell where z >= level, as a polygon [x0, y0, x1, y1, ...]: the inside corners in order with the
  // crossings between them. A saddle whose center is outside gives a triangle for each inside corner.
  const insideOf = (x, y, z, c, level) => {
    const n = c.length;
    const at = c.map((a, k) => { const b = c[(k + 1) % n]; return (z[a] >= level) !== (z[b] >= level) ? crossing(x, y, z, a, b, level) : null; });
    const corner = (k) => [x[c[k]], y[c[k]]];
    if (n === 4 && at.every(Boolean) && !joined(z, c, level)) {
      const out = [];
      for (let k = 0; k < 4; k++) if (z[c[k]] >= level) out.push([...at[(k + 3) % 4], ...corner(k), ...at[k]]);
      return out;
    }
    const poly = [];
    for (let k = 0; k < n; k++) {
      if (z[c[k]] >= level) poly.push(...corner(k));
      if (at[k]) poly.push(...at[k]);
    }
    return [poly];
  };
  // The filled regions of contourf, cell by cell: [band, polygon]. levels go up. Band k is from level k to level k + 1;
  // band -1 is below the first level. Each cell is first filled with the band of its lowest corner, then, for each
  // level above that corner and at or below its highest one, the part at or above the level gets that level's band,
  // drawn over it.
  const contourFill = (x, y, z, rows, cols, levels) => {
    const out = [];
    for (let i = 0; i + 1 < rows; i++) {
      for (let j = 0; j + 1 < cols; j++) {
        const c = cornersOf(z, cols, i, j);
        if (!c) continue;
        const lo = Math.min(...c.map((k) => z[k]));
        const hi = Math.max(...c.map((k) => z[k]));
        let base = -1;
        while (base + 1 < levels.length && levels[base + 1] <= lo) base += 1;
        out.push([base, c.flatMap((k) => [x[k], y[k]])]);
        for (let k = base + 1; k < levels.length && levels[k] <= hi; k++) {
          for (const poly of insideOf(x, y, z, c, levels[k])) out.push([k, poly]);
        }
      }
    }
    return out;
  };

  A.figure = { inks, paint, axis, label, minorTicks, roundStep, lineSpec, histogram, colormap, maps, channel, shade, polar, climOf, colorIndex, MAP_SIZE,
    sind, cosd, viewMatrix, VIEW3, VIEW2, contourCurves, contourMatrix, contourFill };
})(globalThis.Alisti = globalThis.Alisti || {});
