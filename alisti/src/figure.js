/*
  Alisti Figure

  Copyright (c) 2026, Augusto Damasceno.
  All rights reserved.

  SPDX-License-Identifier: BSD-2-Clause
*/
/* The math of a figure: the range of the data, axes with round ticks, and the text of each tick; log axes with a
 * tick at each power of ten; MATLAB's line specs such as '--o'; and the bins of a histogram, as numpy.histogram.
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

  A.figure = { bounds, axis, label, roundStep, logAxis, lineSpec, histogram };
})(globalThis.Alisti = globalThis.Alisti || {});
