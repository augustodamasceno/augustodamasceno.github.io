/*
  Alisti Figure

  Copyright (c) 2026, Augusto Damasceno.
  All rights reserved.

  SPDX-License-Identifier: BSD-2-Clause
*/
/* The math of a figure: the range of the data, axes with round ticks, and the text of each tick; log axes with a
 * tick at each power of ten; MATLAB's line specs such as '--o'; the bins of a histogram, as numpy.histogram; the
 * color map of imagesc, surf and mesh, with MATLAB's scaled color index, and the maps gray, hot, jet and cool; the
 * values inside a face for shading interp; the points of a polar plot; MATLAB's 3-D view (viewmtx); and the lines and
 * filled regions of contour and contourf, by marching squares.
 * The page draws it (assets/js/pages/alisti.js). Tests: alisti/tests/figure.test.js and test_figure.py. */
(function (A) {
  'use strict';
  const BIG = Number.MAX_VALUE;

  // The smallest and largest finite x and y of the lines: { x: [lo, hi], y: [lo, hi] }, or null when there is no
  // finite point. NaN and inf are gaps in a line, as in MATLAB.
  // On a log axis (logx, logy), values of 0 and below are gaps too.
  const bounds = (lines, logx = false, logy = false) => {
    const r = { x: [Infinity, -Infinity], y: [Infinity, -Infinity] };
    let any = false;
    for (const { x, y } of lines) {
      for (let i = 0; i < x.length; i++) {
        if (!Number.isFinite(x[i]) || !Number.isFinite(y[i])) continue;
        if ((logx && !(x[i] > 0)) || (logy && !(y[i] > 0))) continue;
        any = true;
        r.x = [Math.min(r.x[0], x[i]), Math.max(r.x[1], x[i])];
        r.y = [Math.min(r.y[0], y[i]), Math.max(r.y[1], y[i])];
      }
    }
    return any ? r : null;
  };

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
  // A range too small for round steps (subnormal numbers, where 10^k is 0) is treated as a single value.
  const axis = (lo, hi, count = 5) => {
    let step = roundStep(hi / 2 - lo / 2, count / 2);
    if (lo === hi || !(step > 0) || !Number.isFinite(step) || (hi - lo) / step > 100) {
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

  // A log axis from lo to hi, both above 0: { lo, hi, ticks, labels, log: true }. The ticks are powers of ten,
  // 10^k read from the text 1ek so each is the double nearest the power, every stride-th one so there are at most
  // 10. lo and hi grow to the ticks around them; a range inside one decade gets the decades on both sides.
  const POWER = (k) => Number(`1e${k}`);
  const logAxis = (lo, hi) => {
    // 1e-323 is the smallest power of ten above 0 as a double; 1e308 the largest below infinity.
    let first = Math.max(-323, Math.floor(Math.log10(lo)));
    let last = Math.min(308, Math.ceil(Math.log10(hi)));
    // log10 may round across a power: step until 10^first <= lo and 10^last >= hi.
    while (first > -323 && POWER(first) > lo) first -= 1;
    while (first < 308 && POWER(first + 1) <= lo) first += 1;
    while (last < 308 && POWER(last) < hi) last += 1;
    while (last > -323 && POWER(last - 1) >= hi) last -= 1;
    if (first === last) {
      first = Math.max(-323, first - 1);
      last = Math.min(308, last + 1);
    }
    // The smallest stride whose ticks fit inside 1e-323 to 1e308; they start at first, or lower when the last one
    // would pass 1e308.
    const span = last - first;
    let stride = Math.ceil(span / 9);
    let start;
    let total;
    for (; ; stride++) {
      total = Math.ceil(span / stride) * stride;
      start = Math.min(first, 308 - total);
      if (start >= -323) break;
    }
    const ticks = [];
    const labels = [];
    for (let k = start; k <= start + total; k += stride) {
      ticks.push(POWER(k));
      labels.push(k >= -3 && k <= 4 ? String(POWER(k)) : `1e${k}`);
    }
    // Below 1e-323 or above 1e308 there is no power of ten: the axis ends at the data there.
    return { lo: Math.min(lo, ticks[0]), hi: Math.max(hi, ticks[ticks.length - 1]), ticks, labels, log: true };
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

  // histogram(values, n): n bins of the same width from the smallest to the largest finite value, as
  // numpy.histogram(v, bins=n): edges from numpy.linspace, each value placed by (v - lo) / (hi - lo) * n and then
  // moved one bin where that lands on the wrong side of an edge; the last bin takes its right edge. One value v gets
  // v - 0.5 to v + 0.5; no value, 0 to 1. NaN and inf are left out, as MATLAB. Returns { edges, counts }, or null
  // when hi - lo is past the largest double or two edges are the same double, where NumPy stops too.
  const histogram = (values, n) => {
    const v = Array.from(values).filter(Number.isFinite);
    let lo = v.length ? v.reduce((a, b) => Math.min(a, b)) : 0;
    let hi = v.length ? v.reduce((a, b) => Math.max(a, b)) : 1;
    if (lo === hi) {
      lo -= 0.5;
      hi += 0.5;
    }
    if (!Number.isFinite(hi - lo)) return null;
    const edges = A.matrix.values(A.matrix.linspace(lo, hi, n + 1)).slice();
    for (let i = 0; i < n; i++) if (!(edges[i] < edges[i + 1])) return null;
    const counts = new Float64Array(n);
    const width = hi - lo;
    for (const x of v) {
      let k = Math.trunc(((x - lo) / width) * n);
      if (k === n) k -= 1;
      if (x < edges[k]) k -= 1;
      if (x >= edges[k + 1] && k !== n - 1) k += 1;
      counts[k] += 1;
    }
    return { edges, counts };
  };

  // ----- colors of values -----
  // The color map: one hue, the site's purple, from dark (low values, near the dark background) to light (high
  // values), so the order of the values shows in the lightness. 256 colors, as MATLAB's default map. Each color is
  // linear in sRGB between three anchors: #553396, #b069ff (the site's purple) and #f1e8ff. Every channel grows or
  // stays from one anchor to the next, so the lightness only grows. The darkest color has 2:1 contrast with the plot
  // surface, so low cells still show.
  const ANCHORS = [[0x55, 0x33, 0x96], [0xb0, 0x69, 0xff], [0xf1, 0xe8, 0xff]];
  const MAP_SIZE = 256;
  const colormap = (m = MAP_SIZE) => Array.from({ length: m }, (_, k) => {
    const s = (m > 1 ? k / (m - 1) : 0) * 2;
    const part = Math.min(1, Math.floor(s));
    const u = s - part;
    const [a, b] = [ANCHORS[part], ANCHORS[part + 1]];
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
  // Marching squares on a grid of rows × cols points, row by row: x, y and z hold rows * cols values each. A cell has
  // corners 0 (i, j), 1 (i, j + 1), 2 (i + 1, j + 1) and 3 (i + 1, j), and edge k goes from corner k to corner k + 1.
  // A corner is inside when z >= level. Where an edge goes from inside to outside, the level crosses it at
  // t = (level - za) / (zb - za) of the way, by linear interpolation. A cell with a corner that is not finite is left
  // out. A saddle, two opposite corners inside and the other two outside, joins its inside corners when the mean of the
  // four, ((z0 + z1) + z2) + z3 divided by 4, is inside too.
  const cornersOf = (cols, i, j) => [i * cols + j, i * cols + j + 1, (i + 1) * cols + j + 1, (i + 1) * cols + j];
  const crossing = (x, y, z, a, b, level) => {
    const t = (level - z[a]) / (z[b] - z[a]);
    return [x[a] + t * (x[b] - x[a]), y[a] + t * (y[b] - y[a])];
  };
  // The crossings of one cell, in edge order: [edge, x, y].
  const crossingsOf = (x, y, z, c, level) => {
    const out = [];
    for (let e = 0; e < 4; e++) {
      const [a, b] = [c[e], c[(e + 1) % 4]];
      if ((z[a] >= level) !== (z[b] >= level)) out.push([e, ...crossing(x, y, z, a, b, level)]);
    }
    return out;
  };
  const joined = (z, c, level) => (((z[c[0]] + z[c[1]]) + z[c[2]]) + z[c[3]]) / 4 >= level;
  // The segments of one level: [x1, y1, x2, y2] for each, cell by cell.
  const contourLines = (x, y, z, rows, cols, level) => {
    const out = [];
    for (let i = 0; i + 1 < rows; i++) {
      for (let j = 0; j + 1 < cols; j++) {
        const c = cornersOf(cols, i, j);
        if (!c.every((k) => Number.isFinite(z[k]))) continue;
        const p = crossingsOf(x, y, z, c, level);
        if (p.length === 2) out.push(p[0][1], p[0][2], p[1][1], p[1][2]);
        else if (p.length === 4) {
          // The inside corners joined through the center, or each cut off on its own: the segments go around the
          // corners that stand apart, 1 and 3 or 0 and 2.
          const around13 = joined(z, c, level) === (z[c[0]] >= level);
          const pairs = around13 ? [[0, 1], [2, 3]] : [[3, 0], [1, 2]];
          for (const [u, v] of pairs) out.push(p[u][1], p[u][2], p[v][1], p[v][2]);
        }
      }
    }
    return out;
  };
  // The part of a cell where z >= level, as a polygon [x0, y0, x1, y1, ...]: the inside corners in order with the
  // crossings between them. A saddle whose center is outside gives a triangle for each inside corner.
  const insideOf = (x, y, z, c, level) => {
    const p = crossingsOf(x, y, z, c, level);
    const at = (e) => p.find((q) => q[0] === e);
    const corner = (k) => [x[c[k]], y[c[k]]];
    if (p.length === 4 && !joined(z, c, level)) {
      const out = [];
      for (let k = 0; k < 4; k++) {
        if (z[c[k]] < level) continue;
        const a = at((k + 3) % 4);
        const b = at(k);
        out.push([a[1], a[2], ...corner(k), b[1], b[2]]);
      }
      return out;
    }
    const poly = [];
    for (let k = 0; k < 4; k++) {
      if (z[c[k]] >= level) poly.push(...corner(k));
      const q = at(k);
      if (q) poly.push(q[1], q[2]);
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
        const c = cornersOf(cols, i, j);
        if (!c.every((k) => Number.isFinite(z[k]))) continue;
        const lo = Math.min(z[c[0]], z[c[1]], z[c[2]], z[c[3]]);
        const hi = Math.max(z[c[0]], z[c[1]], z[c[2]], z[c[3]]);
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

  A.figure = { bounds, axis, label, roundStep, logAxis, lineSpec, histogram, colormap, maps, channel, shade, polar, climOf, colorIndex, MAP_SIZE,
    sind, cosd, viewMatrix, VIEW3, VIEW2, contourLines, contourFill };
})(globalThis.Alisti = globalThis.Alisti || {});
