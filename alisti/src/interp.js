/*
  Alisti Interpolation

  Copyright (c) 2026, Augusto Damasceno.
  All rights reserved.

  SPDX-License-Identifier: BSD-2-Clause
*/
/* Curves and surfaces through points, and counts by bins, with MATLAB's names and call forms: spline, pchip, interp2,
 * histcounts, and the methods of interp1 beside 'linear'. Needs matrix.js, numeric.js and figure.js.
 * Tests: alisti/tests/interp.test.js and test_interp.py. NumPy has no spline, so interp_ref.py takes the same steps in Python
 * doubles, and the results are checked against the exact spline in fractions and against SciPy.
 *
 * - spline: a cubic on each interval, with two continuous derivatives. The slopes at the points solve a tridiagonal system
 *   (C. de Boor, A Practical Guide to Splines, 1978). The ends are not-a-knot, or have the slopes given.
 * - pchip: a cubic on each interval that keeps the shape of the data, with the slopes of F. N. Fritsch and J. Butland (1984).
 * - interp2: linear along x, then along y.
 * - histcounts: the bins of MATLAB's rule (figure.js), and each value counted as numpy.histogram counts it. */
(function (A) {
  'use strict';
  const M = () => A.matrix;
  const FUNCTIONS = { spline: [3, 3], pchip: [3, 3], interp2: [3, 6], histcounts: [1, 2] };
  const OUTPUTS = { histcounts: 3 };
  const METHODS = ['linear', 'nearest', 'next', 'previous', 'pchip', 'spline'];
  const row = (list) => M().tidy(new (M().Mat)(1, list.length, Float64Array.from(list)));
  // The values of v, down the columns.
  const down = (v) => {
    const mm = M();
    const [r, c] = mm.shape(v);
    const d = mm.values(v);
    return Array.from({ length: r * c }, (_, p) => d[(p % r) * c + Math.floor(p / r)]);
  };
  const isVec = (v) => M().shape(v).includes(1);
  const each = (v, f) => (M().isMat(v) ? M().tidy(new (M().Mat)(v.rows, v.cols, Float64Array.from(M().values(v), f))) : f(v, 0));
  const rising = (xs) => xs.every((x, i) => Number.isFinite(x) && (!i || x > xs[i - 1]));

  // The points in the order of x, each y with its x. more: y may have two more values, the slopes at the ends.
  const points = (x, y, bad, more = false, finite = true) => {
    if (!isVec(x) || !isVec(y)) bad('vector');
    const [xs, ys] = [down(x), down(y)];
    const n = xs.length;
    if (ys.length !== n && !(more && ys.length === n + 2)) bad('interplen');
    if (n < 2) bad('interpfew');
    if (finite && !ys.every(Number.isFinite)) bad('interpnan');
    const ends = ys.length === n + 2 ? [ys[0], ys[n + 1]] : null;
    const mid = ends ? ys.slice(1, -1) : ys;
    const order = xs.map((_, i) => i).sort((a, b) => xs[a] - xs[b] || a - b);
    const sorted = order.map((i) => xs[i]);
    if (!rising(sorted)) bad('interpx');
    return { xs: sorted, ys: order.map((i) => mid[i]), ends };
  };
  // The interval of q: the last i with xs[i] <= q, from 0 to n - 2.
  const place = (xs, q) => {
    let lo = 0;
    let hi = xs.length - 1;
    while (hi - lo > 1) {
      const mid = (lo + hi) >> 1;
      if (xs[mid] <= q) lo = mid; else hi = mid;
    }
    return lo;
  };

  // The slope of the spline at each point.
  const splineSlopes = (xs, ys, ends) => {
    const n = xs.length;
    const h = xs.slice(1).map((x, i) => x - xs[i]);
    const d = h.map((w, i) => (ys[i + 1] - ys[i]) / w);
    if (n === 2) return ends || [d[0], d[0]];
    if (n === 3 && !ends) {
      // The parabola through three points.
      const c = (d[1] - d[0]) / (xs[2] - xs[0]);
      return [d[0] - c * h[0], d[0] + c * h[0], d[1] + c * h[1]];
    }
    // Row i: a[i] s[i-1] + b[i] s[i] + c[i] s[i+1] = r[i].
    const [a, b, c, r] = [[], [], [], []].map(() => new Array(n).fill(0));
    if (ends) {
      [b[0], r[0], b[n - 1], r[n - 1]] = [1, ends[0], 1, ends[1]];
    } else {
      const first = xs[2] - xs[0];
      const last = xs[n - 1] - xs[n - 3];
      b[0] = h[1];
      c[0] = first;
      r[0] = ((h[0] + 2 * first) * h[1] * d[0] + h[0] * h[0] * d[1]) / first;
      b[n - 1] = h[n - 3];
      a[n - 1] = last;
      r[n - 1] = (h[n - 2] * h[n - 2] * d[n - 3] + (2 * last + h[n - 2]) * h[n - 3] * d[n - 2]) / last;
    }
    for (let i = 1; i < n - 1; i++) {
      a[i] = h[i];
      b[i] = 2 * (h[i - 1] + h[i]);
      c[i] = h[i - 1];
      r[i] = 3 * (h[i] * d[i - 1] + h[i - 1] * d[i]);
    }
    for (let i = 1; i < n; i++) {
      const w = a[i] / b[i - 1];
      b[i] -= w * c[i - 1];
      r[i] -= w * r[i - 1];
    }
    const s = new Array(n);
    s[n - 1] = r[n - 1] / b[n - 1];
    for (let i = n - 2; i >= 0; i--) s[i] = (r[i] - c[i] * s[i + 1]) / b[i];
    return s;
  };
  // The slope of pchip at each point: 0 where the data turns, a weighted harmonic mean elsewhere, and at an end the slope of
  // the parabola through three points, held back so the curve keeps the shape.
  const pchipSlopes = (xs, ys) => {
    const n = xs.length;
    const h = xs.slice(1).map((x, i) => x - xs[i]);
    const d = h.map((w, i) => (ys[i + 1] - ys[i]) / w);
    if (n === 2) return [d[0], d[0]];
    const end = (h0, h1, d0, d1) => {
      const s = ((2 * h0 + h1) * d0 - h0 * d1) / (h0 + h1);
      if (Math.sign(s) !== Math.sign(d0)) return 0;
      if (Math.sign(d0) !== Math.sign(d1) && Math.abs(s) > 3 * Math.abs(d0)) return 3 * d0;
      return s;
    };
    const s = new Array(n);
    for (let k = 1; k < n - 1; k++) {
      if (Math.sign(d[k - 1]) * Math.sign(d[k]) <= 0) { s[k] = 0; continue; }
      const w1 = 2 * h[k] + h[k - 1];
      const w2 = h[k] + 2 * h[k - 1];
      s[k] = (w1 + w2) / (w1 / d[k - 1] + w2 / d[k]);
    }
    s[0] = end(h[0], h[1], d[0], d[1]);
    s[n - 1] = end(h[n - 2], h[n - 3], d[n - 2], d[n - 3]);
    return s;
  };
  // The cubics with these slopes, at q. Outside the points the first and the last cubic go on. At a point it is its y.
  const cubic = ({ xs, ys }, s) => {
    const n = xs.length;
    return (q) => {
      if (q === xs[n - 1]) return ys[n - 1];
      const i = place(xs, q);
      const h = xs[i + 1] - xs[i];
      const d = (ys[i + 1] - ys[i]) / h;
      const c = (3 * d - 2 * s[i] - s[i + 1]) / h;
      const e = (s[i] - 2 * d + s[i + 1]) / h / h;
      const t = q - xs[i];
      return ys[i] + t * (s[i] + t * (c + t * e));
    };
  };

  // interp1(x, v, xq, method, extra). Outside the points spline and pchip go on and the others give NaN, as MATLAB. extra:
  // 'extrap' to go on, or the number to give there.
  const interp1 = (x, v, xq, method, extra, bad) => {
    const mm = M();
    if (!METHODS.includes(method)) bad('method', String(method));
    if (mm.isComplex(x) || mm.isComplex(xq)) bad('complex');
    if (method === 'linear' && extra === undefined) return A.numeric.interp1(x, v, xq, method, bad);
    if (mm.isComplex(v) || mm.isComplex(extra)) bad('complex');
    if (extra !== undefined && extra !== 'extrap' && typeof extra !== 'number') bad('extrap');
    if (extra === 'extrap' && (method === 'next' || method === 'previous')) bad('extrap');
    const p = points(x, v, bad, false, method === 'spline' || method === 'pchip');
    const { xs, ys } = p;
    const n = xs.length;
    const near = (q) => { const i = place(xs, q); return q - xs[i] < xs[i + 1] - q ? ys[i] : ys[i + 1]; };
    const at = {
      linear: (q) => { const i = place(xs, q); return ((ys[i + 1] - ys[i]) / (xs[i + 1] - xs[i])) * (q - xs[i]) + ys[i]; },
      nearest: near,
      previous: (q) => (q === xs[n - 1] ? ys[n - 1] : ys[place(xs, q)]),
      next: (q) => { const i = place(xs, q); return q === xs[i] ? ys[i] : ys[i + 1]; },
      spline: method === 'spline' ? cubic(p, splineSlopes(xs, ys, null)) : null,
      pchip: method === 'pchip' ? cubic(p, pchipSlopes(xs, ys)) : null,
    }[method];
    // Between the points 'linear' is numpy.interp's value, worked out for all of xq at once.
    const linear = method === 'linear' ? mm.values(A.numeric.interp1(x, v, xq, method, bad)) : null;
    const goesOn = extra === 'extrap' || (extra === undefined && (method === 'spline' || method === 'pchip'));
    const fill = typeof extra === 'number' ? extra : NaN;
    return each(xq, (q, k) => {
      if (Number.isNaN(q)) return NaN;
      if (q >= xs[0] && q <= xs[n - 1]) return linear ? linear[k] : at(q);
      return goesOn ? at(q) : fill;
    });
  };

  // interp2(V, Xq, Yq) and interp2(X, Y, V, Xq, Yq), with 'linear' or 'nearest' last. V has a row for each y. Xq and Yq have
  // the same size, or one is a row and the other a column, and then they make a grid. Outside it gives NaN.
  const interp2 = (args, bad) => {
    const mm = M();
    const isText = (v) => mm.isChar(v) || mm.isStr(v);
    let rest = args;
    let method = 'linear';
    const last = args[args.length - 1];
    if (isText(last)) {
      method = mm.isStr(last) ? last.list[0] : mm.string(last);
      rest = args.slice(0, -1);
      if (method !== 'linear' && method !== 'nearest') bad('interp2method', String(method));
    }
    if ((rest.length !== 3 && rest.length !== 5) || rest.some(isText)) bad('interp2args');
    const [V, Xq, Yq] = rest.slice(-3);
    const [r, c] = mm.shape(V);
    if (r < 2 || c < 2) bad('interp2size');
    // The x of each column, or the y of each row: a vector, or a matrix as meshgrid makes it.
    const axis = (v, n, along) => {
      const [p, q] = mm.shape(v);
      if (p * q === n && isVec(v)) return down(v);
      if (p !== r || q !== c) bad('interp2size');
      const d = mm.values(v);
      const out = Array.from({ length: n }, (_, k) => (along ? d[k] : d[k * c]));
      if (!d.every((x, k) => x === out[along ? k % c : Math.floor(k / c)])) bad('interp2size');
      return out;
    };
    const xs = rest.length === 5 ? axis(rest[0], c, true) : Array.from({ length: c }, (_, k) => k + 1);
    const ys = rest.length === 5 ? axis(rest[1], r, false) : Array.from({ length: r }, (_, k) => k + 1);
    if (!rising(xs) || !rising(ys)) bad('interpx');
    const d = mm.values(V);
    const at = (x, y) => {
      if (!(x >= xs[0] && x <= xs[c - 1] && y >= ys[0] && y <= ys[r - 1])) return NaN;
      const [j, i] = [place(xs, x), place(ys, y)];
      if (method === 'nearest') {
        return d[(y - ys[i] < ys[i + 1] - y ? i : i + 1) * c + (x - xs[j] < xs[j + 1] - x ? j : j + 1)];
      }
      const t = (x - xs[j]) / (xs[j + 1] - xs[j]);
      const u = (y - ys[i]) / (ys[i + 1] - ys[i]);
      // A value whose weight is 0 does not count, as MATLAB: a NaN or an Inf beside a grid point, or beside a line
      // of the grid, leaves the result as it is. 0 times NaN would make it NaN.
      const mix = (w, a, b) => {
        const v = (1 - w) * a + w * b;
        return Number.isNaN(v) && (w === 0 || w === 1) ? (w === 0 ? a : b) : v;
      };
      return mix(u, mix(t, d[i * c + j], d[i * c + j + 1]), mix(t, d[(i + 1) * c + j], d[(i + 1) * c + j + 1]));
    };
    const [rx, cx] = mm.shape(Xq);
    const [ry, cy] = mm.shape(Yq);
    const [qx, qy] = [mm.values(Xq), mm.values(Yq)];
    if (rx === ry && cx === cy) return mm.tidy(new mm.Mat(rx, cx, Float64Array.from(qx, (x, k) => at(x, qy[k]))));
    if (!(rx === 1 && cy === 1) && !(cx === 1 && ry === 1)) bad('interp2query');
    if (qx.length * qy.length > mm.MAX) bad('big', '', mm.MAX);
    const out = new Float64Array(qx.length * qy.length);
    qy.forEach((y, i) => qx.forEach((x, j) => { out[i * qx.length + j] = at(x, y); }));
    return mm.tidy(new mm.Mat(qy.length, qx.length, out));
  };

  // [N, edges, bin] = histcounts(x), histcounts(x, n) and histcounts(x, edges). A bin takes its left edge, and the last one its
  // right edge too. The edges of the first two forms follow MATLAB's rule (figure.js), as in histogram. bin has the number of
  // the bin of each value, and 0 for a value in none.
  const histcounts = (args, bad) => {
    const mm = M();
    const v = down(args[0]);
    const bins = (edges) => each(args[0], (x) => (x >= edges[0] && x <= edges[edges.length - 1] ? place(edges, x) + 1 : 0));
    const b = args.length > 1 ? args[1] : null;
    if (b === null || !mm.isMat(b)) {
      if (b !== null && (!Number.isInteger(b) || b < 1 || b > 1000)) bad('bins');
      const h = A.figure.histogram(v, b);
      if (!h) bad('histrange');
      return [row(h.counts), row(h.edges), bins(h.edges)];
    }
    const edges = down(b);
    if (!isVec(b) || edges.length < 2 || !edges.every((x, i) => x === x && (!i || x >= edges[i - 1]))) bad('edges');
    const counts = new Array(edges.length - 1).fill(0);
    for (const x of v) if (x >= edges[0] && x <= edges[edges.length - 1]) counts[place(edges, x)]++;
    return [row(counts), row(edges), bins(edges)];
  };

  const run = (name, args, n, bad) => {
    if (name === 'interp2') return [interp2(args, bad)];
    if (name === 'histcounts') return histcounts(args, bad);
    const p = points(args[0], args[1], bad, name === 'spline');
    const at = cubic(p, name === 'spline' ? splineSlopes(p.xs, p.ys, p.ends) : pchipSlopes(p.xs, p.ys));
    return [each(args[2], at)];
  };

  A.interp = { FUNCTIONS, OUTPUTS, METHODS, run, interp1 };
})(globalThis.Alisti = globalThis.Alisti || {});
