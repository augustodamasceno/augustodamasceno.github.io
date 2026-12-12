/*
  Alisti Figure

  Copyright (c) 2026, Augusto Damasceno.
  All rights reserved.

  SPDX-License-Identifier: BSD-2-Clause
*/
/* The math of a figure: the range of the data, axes with round ticks, and the text of each tick.
 * The page draws it (assets/js/pages/alisti.js). Tests: alisti/tests/figure.test.js and test_figure.py. */
(function (A) {
  'use strict';
  const BIG = Number.MAX_VALUE;

  // The smallest and largest finite x and y of the lines: { x: [lo, hi], y: [lo, hi] }, or null when there is no
  // finite point. NaN and inf are gaps in a line, as in MATLAB.
  const bounds = (lines) => {
    const r = { x: [Infinity, -Infinity], y: [Infinity, -Infinity] };
    let any = false;
    for (const { x, y } of lines) {
      for (let i = 0; i < x.length; i++) {
        if (!Number.isFinite(x[i]) || !Number.isFinite(y[i])) continue;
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

  A.figure = { bounds, axis, label, roundStep };
})(globalThis.Alisti = globalThis.Alisti || {});
