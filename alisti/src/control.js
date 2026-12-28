/*
  Alisti Control

  Copyright (c) 2026, Augusto Damasceno.
  All rights reserved.

  SPDX-License-Identifier: BSD-2-Clause
*/
/* Control systems with one input and one output, with MATLAB's names and call forms. Needs matrix.js, signal.js, numeric.js, eigen.js
 * and figure.js. Tests: alisti/tests/control.test.js and test_control.py.
 *
 * A system is a struct with one of two fixed lists of fields (matrix.js): Numerator, Denominator and Ts for the class tf, and A, B, C, D
 * and Ts for the class ss. Ts is 0 for continuous time. + - * / \ and ^ with a system come here (operate).
 *
 * - ss of a tf is the controllable companion form. tf of an ss: the denominator is the characteristic polynomial, by a Hessenberg form
 *   and its recurrence (R. Rehman and I. Ipsen, La Budde's method, 2011), and the numerator comes from the products C A^k B.
 * - step, impulse and lsim are exact at the samples: the matrix exponential of one step, by its Taylor series with scaling and
 *   squaring, and then x = Ad x + Bd u. lsim takes the input as straight lines between the samples, or holds each sample
 *   when the input jumps, as MATLAB.
 * - margin solves for the crossings as roots of polynomials in w^2, with no search on a grid.
 * - bode, nyquist and rlocus work out the system itself at each point. */
(function (A) {
  'use strict';
  const M = () => A.matrix;
  const FUNCTIONS = {
    tf: [1, 3], ss: [1, 5], feedback: [2, 3], series: [2, 2], parallel: [2, 2], pole: [1, 1], zero: [1, 1], dcgain: [1, 1], evalfr: [2, 2],
    c2d: [2, 3], step: [1, 10], impulse: [1, 10], lsim: [2, 5], bode: [1, 10], nyquist: [1, 10], rlocus: [1, 2], margin: [1, 1],
  };
  const OUTPUTS = { step: 2, impulse: 2, lsim: 2, rlocus: 2, margin: 4 };
  const ORDER = 50; // the largest order of a system
  const MOST = 100000; // the most samples of a response
  const TURN = 2 * Math.PI;

  // ----- Lists and small matrices (arrays of rows) -----
  const strip = (x) => {
    const k = x.findIndex((v) => v !== 0);
    return k < 0 ? [0] : x.slice(k);
  };
  const times = (x, y) => A.signal.times(x, y);
  const plus = (x, y) => {
    const n = Math.max(x.length, y.length);
    const at = (v, k) => (k < n - v.length ? 0 : v[k - n + v.length]);
    return Array.from({ length: n }, (_, k) => at(x, k) + at(y, k));
  };
  const scale = (x, k) => x.map((v) => v * k);
  // A sum whose terms have the size total: 0 when only rounding is left.
  const clean = (v, total) => (Math.abs(v) <= 1e-14 * total ? 0 : v);
  const table = (r, c, f) => Array.from({ length: r }, (_, i) => Array.from({ length: c }, (__, j) => f(i, j)));
  const product = (X, Y) => X.map((row) => Array.from({ length: Y.length ? Y[0].length : 0 }, (_, j) => row.reduce((s, v, k) => s + v * Y[k][j], 0)));
  // Powers of ten and ten to the 1/32, with products and square roots only, so they are the same everywhere.
  const ten = (k) => { let p = 1; for (let i = 0; i < Math.abs(k); i++) p *= 10; return k < 0 ? 1 / p : p; };
  const FINE = [1];
  {
    let r = 10;
    for (let k = 0; k < 5; k++) r = Math.sqrt(r);
    for (let k = 1; k < 32; k++) FINE.push(FINE[k - 1] * r);
  }
  // The largest k with 10^k <= x.
  const decade = (x) => {
    let k = 0;
    while (k > -300 && ten(k) > x) k -= 1;
    while (k < 300 && ten(k + 1) <= x) k += 1;
    return k;
  };

  // ----- Complex numbers as pairs -----
  const cmul = (x, y) => [x[0] * y[0] - x[1] * y[1], x[0] * y[1] + x[1] * y[0]];
  const cdiv = (x, y) => A.complex.div(x[0], x[1], y[0], y[1]);
  const size = (x) => Math.sqrt(x[0] * x[0] + x[1] * x[1]);
  const horner = (p, z) => p.reduce((y, v) => { const t = cmul(y, z); return [t[0] + v, t[1]]; }, [0, 0]);

  // ----- Numbers with twice the digits, as a sum of two doubles (T. J. Dekker, 1971) -----
  const fast = (s, e) => { const h = s + e; return [h, e - (h - s)]; };
  const halves = (x) => { const t = 134217729 * x; const h = t - (t - x); return [h, x - h]; };
  const dadd = (x, y) => {
    const s = x[0] + y[0];
    const v = s - x[0];
    return fast(s, (x[0] - (s - v)) + (y[0] - v) + (x[1] + y[1]));
  };
  const dmul = (x, y) => {
    const p = x[0] * y[0];
    const [a, b] = halves(x[0]);
    const [c, d] = halves(y[0]);
    return fast(p, (((a * c - p) + a * d) + b * c) + b * d + (x[0] * y[1] + x[1] * y[0]));
  };
  const dneg = (x) => [-x[0], -x[1]];
  const ddiv = (x, y) => {
    const q = x[0] / y[0];
    return fast(q, dadd(x, dneg(dmul([q, 0], y)))[0] / y[0]);
  };
  const double = (v) => [v, 0];
  const dsum = (list, start = [0, 0]) => list.reduce(dadd, start);

  // ----- The two forms -----
  // { num, den, ts } and { a, b, c, d, ts }: b and c are lists. ts null: a number, which goes with any sample time.
  const toStruct = (s) => {
    const mm = M();
    const row = (x) => mm.tidy(new mm.Mat(1, x.length, Float64Array.from(x)));
    if (s.num) {
      const [n, d] = [strip(s.num), strip(s.den)];
      const len = Math.max(n.length, d.length);
      const pad = (x) => new mm.Cell(1, 1, [row([...new Array(len - x.length).fill(0), ...x])]);
      return new mm.Struct(1, 1, mm.TF, [[pad(n), pad(d), s.ts || 0]]);
    }
    const n = s.a.length;
    const make = (r, c, f) => mm.tidy(new mm.Mat(r, c, Float64Array.from({ length: r * c }, (_, k) => f(Math.floor(k / c), k % c))));
    return new mm.Struct(1, 1, mm.SS, [[make(n, n, (i, j) => s.a[i][j]), make(n, 1, (i) => s.b[i]), make(1, n, (i, j) => s.c[j]), s.d, s.ts || 0]]);
  };
  const read = (v, bad) => {
    const mm = M();
    const kind = mm.objectOf(v);
    if (kind === 'tf' || kind === 'ss') {
      if (v.list.length !== 1) bad('notsystem');
      const [x, y, z, d, ts] = v.list[0];
      if (kind === 'tf') return { num: strip(Array.from(mm.values(x.list[0]))), den: strip(Array.from(mm.values(y.list[0]))), ts: z };
      const n = mm.shape(x)[0];
      const a = mm.values(x);
      return { a: table(n, n, (i, j) => a[i * n + j]), b: Array.from(mm.values(y)), c: Array.from(mm.values(z)), d, ts };
    }
    if (typeof v !== 'number' && !mm.isLogical(v)) bad('notsystem');
    const k = mm.numel(v) === 1 ? mm.values(mm.toDouble(v))[0] : NaN;
    if (!Number.isFinite(k)) bad('notsystem');
    return { num: [k], den: [1], ts: null };
  };
  const proper = (s) => !s.num || strip(s.num).length <= strip(s.den).length;
  const toState = (s, bad) => {
    if (!s.num) return s;
    if (!proper(s)) bad('improper');
    const d = strip(s.den);
    const a = d.slice(1).map((v) => v / d[0]);
    const n = a.length;
    const num = [...new Array(n + 1 - s.num.length).fill(0), ...s.num].map((v) => v / d[0]);
    return { a: table(n, n, (i, j) => (i === 0 ? -a[j] : i === j + 1 ? 1 : 0)), b: a.map((_, i) => (i ? 0 : 1)), c: a.map((v, j) => num[j + 1] - num[0] * v), d: num[0], ts: s.ts };
  };
  // The characteristic polynomial of a, by Hessenberg form and La Budde's recurrence. It takes and gives numbers with twice the digits:
  // the numerator of an ss comes from sums that lose most of the digits when the poles are far apart.
  const characteristic = (rows) => {
    const n = rows.length;
    const h = rows.map((r) => r.map(double));
    const take = (x, k, y) => dadd(x, dneg(dmul(k, y)));
    for (let m = 1; m < n - 1; m++) {
      let p = m;
      for (let i = m + 1; i < n; i++) if (Math.abs(h[i][m - 1][0]) > Math.abs(h[p][m - 1][0])) p = i;
      if (h[p][m - 1][0] === 0) continue;
      if (p !== m) {
        [h[p], h[m]] = [h[m], h[p]];
        for (const r of h) [r[p], r[m]] = [r[m], r[p]];
      }
      for (let i = m + 1; i < n; i++) {
        if (h[i][m - 1][0] === 0) continue;
        const y = ddiv(h[i][m - 1], h[m][m - 1]);
        h[i][m - 1] = [0, 0];
        for (let j = m; j < n; j++) h[i][j] = take(h[i][j], y, h[m][j]);
        for (const r of h) r[m] = dadd(r[m], dmul(y, r[i]));
      }
    }
    const polys = [[[1, 0]]];
    for (let i = 0; i < n; i++) {
      const p = [...polys[i], [0, 0]];
      polys[i].forEach((v, k) => { p[k + 1] = take(p[k + 1], h[i][i], v); });
      let w = [1, 0];
      for (let j = i - 1; j >= 0; j--) {
        w = dmul(w, h[j + 1][j]);
        const f = dmul(w, h[j][i]);
        const from = p.length - polys[j].length;
        polys[j].forEach((v, k) => { p[from + k] = take(p[from + k], f, v); });
      }
      polys.push(p);
    }
    return polys[n];
  };
  const toFraction = (s) => {
    if (s.num) return s;
    const n = s.a.length;
    const den = characteristic(s.a);
    // The products C A^k B, 0 where only rounding is left.
    const a = s.a.map((r) => r.map(double));
    let x = s.b.map(double);
    const marks = [];
    for (let k = 0; k < n; k++) {
      const parts = s.c.map((v, i) => dmul([v, 0], x[i]));
      const m = dsum(parts);
      marks.push(Math.abs(m[0]) <= 1e-15 * parts.reduce((t, v) => t + Math.abs(v[0]), 0) ? [0, 0] : m);
      x = a.map((r) => dsum(r.map((v, i) => dmul(v, x[i]))));
    }
    const num = den.map((v, k) => {
      const parts = marks.slice(0, k).map((m, j) => dmul(den[k - 1 - j], m));
      const start = dmul([s.d, 0], v);
      const most = parts.reduce((t, p) => t + Math.abs(p[0]), Math.abs(start[0]));
      const out = dsum(parts, start)[0];
      return Math.abs(out) <= 1e-28 * most ? 0 : out;
    });
    return { num: strip(num), den: den.map((v) => v[0]), ts: s.ts };
  };
  const roots = (p, bad) => {
    const mm = M();
    const list = strip(p);
    if (list.length < 2) return [];
    // An error names the function of the line, and not roots.
    const r = A.eigen.roots(mm.tidy(new mm.Mat(1, list.length, Float64Array.from(list))), (code) => bad(code));
    const im = mm.imagOf(r);
    return Array.from(mm.values(r), (v, k) => [v, im[k]]);
  };
  const poles = (s, bad) => {
    if (s.num) return roots(s.den, bad);
    if (!s.a.length) return [];
    const mm = M();
    const n = s.a.length;
    const [e] = A.eigen.eig(mm.tidy(new mm.Mat(n, n, Float64Array.from(s.a.flat()))), 1, bad);
    const im = mm.imagOf(e);
    return Array.from(mm.values(e), (v, k) => [v, im[k]]);
  };
  const zeros = (s, bad) => roots(toFraction(s).num, bad);

  // ----- Connections -----
  const sample = (x, y, bad) => {
    if (x.ts !== null && y.ts !== null && x.ts !== y.ts) bad('sampletime');
    return x.ts === null ? y.ts : x.ts;
  };
  const both = (f) => (x, y, bad, ...more) => {
    const ts = sample(x, y, bad);
    const state = !x.num || !y.num;
    const out = f(...(state ? [toState(x, bad), toState(y, bad)] : [x, y]), state, bad, ...more);
    const order = out.num ? Math.max(strip(out.num).length, strip(out.den).length) - 1 : out.a.length;
    if (order > ORDER) bad('systemorder', undefined, ORDER);
    return { ...out, ts };
  };
  const join = (p, q, r, s) => { // the blocks [p q; r s]
    const [n, m] = [p.length, s.length];
    return table(n + m, n + m, (i, j) => (i < n ? (j < n ? p[i][j] : q[i][j - n]) : j < n ? r[i - n][j] : s[i - n][j - n]));
  };
  const nil = (r, c) => table(r, c, () => 0);
  const outer = (b, c, k = 1) => b.map((x) => c.map((y) => x * y * k));
  const sum = both((x, y, state) => (state
    ? { a: join(x.a, nil(x.a.length, y.a.length), nil(y.a.length, x.a.length), y.a), b: [...x.b, ...y.b], c: [...x.c, ...y.c], d: x.d + y.d }
    : { num: plus(times(x.num, y.den), times(y.num, x.den)), den: times(x.den, y.den) }));
  // x * y: the signal goes through y first.
  const chain = both((x, y, state) => (state
    ? { a: join(x.a, outer(x.b, y.c), nil(y.a.length, x.a.length), y.a), b: [...x.b.map((v) => v * y.d), ...y.b], c: [...x.c, ...y.c.map((v) => v * x.d)], d: x.d * y.d }
    : { num: times(x.num, y.num), den: times(x.den, y.den) }));
  const loop = both((x, y, state, bad, sign) => {
    if (!state) {
      const den = plus(times(x.den, y.den), scale(times(x.num, y.num), -sign));
      if (den.every((v) => v === 0)) bad('algebraic');
      return { num: times(x.num, y.den), den };
    }
    const e = 1 / (1 - sign * x.d * y.d);
    if (!Number.isFinite(e)) bad('algebraic');
    const add = (P, Q) => P.map((r, i) => r.map((v, j) => v + Q[i][j]));
    return {
      a: join(add(x.a, outer(x.b, x.c, sign * y.d * e)), outer(x.b, y.c, sign * e), outer(y.b, x.c, e), add(y.a, outer(y.b, y.c, sign * e * x.d))),
      b: [...x.b.map((v) => v * e), ...y.b.map((v) => v * (e * x.d))], c: [...x.c.map((v) => v * e), ...y.c.map((v) => v * (sign * e * x.d))], d: e * x.d,
    };
  });
  const negative = (s) => (s.num ? { ...s, num: scale(s.num, -1) } : { ...s, c: scale(s.c, -1), d: -s.d });
  const inverse = (s, bad) => {
    if (s.num) {
      if (s.num.every((v) => v === 0)) bad('zerosystem');
      return { num: s.den, den: s.num, ts: s.ts };
    }
    if (s.d === 0) bad('noinverse');
    return { a: s.a.map((r, i) => r.map((v, j) => v - (s.b[i] * s.c[j]) / s.d)), b: s.b.map((v) => v / s.d), c: s.c.map((v) => -v / s.d), d: 1 / s.d, ts: s.ts };
  };
  // The value of left op right, when one of them is a system. op 'neg' and 'pos' take left only.
  // A sum, a product or a power with nothing in the numerator is 0 over 1, as MATLAB R2026b shows (tests/matlab_values.json).
  const nothing = (s) => (s.num && s.num.every((v) => v === 0) ? { ...s, num: [0], den: [1] } : s);
  const operate = (op, left, right, bad) => {
    if (op === '^') {
      const base = read(left, bad);
      if (typeof right !== 'number' || !Number.isInteger(right) || Math.abs(right) > ORDER || base.ts === null) bad('systempower');
      let out = base.num ? { num: [1], den: [1], ts: base.ts } : { a: [], b: [], c: [], d: 1, ts: base.ts };
      const one = right < 0 ? inverse(base, bad) : base;
      for (let k = 0; k < Math.abs(right); k++) out = chain(out, one, bad);
      return toStruct(nothing(out));
    }
    const x = read(left, bad);
    if (op === 'neg') return toStruct(negative(x));
    if (op === 'pos') return left;
    const y = read(right, bad);
    switch (op) {
      case '+': return toStruct(nothing(sum(x, y, bad)));
      case '-': return toStruct(nothing(sum(x, negative(y), bad)));
      case '*': return toStruct(nothing(chain(x, y, bad)));
      case '/': return toStruct(nothing(chain(x, inverse(y, bad), bad)));
      case '\\': return toStruct(nothing(chain(inverse(x, bad), y, bad)));
      default: return bad('systemop', op);
    }
  };

  // ----- Time -----
  // The exponential of a small matrix: Taylor, with the matrix halved until its norm is at most 1/2.
  const exponential = (X) => {
    const n = X.length;
    let norm = 0;
    for (let j = 0; j < n; j++) norm = Math.max(norm, X.reduce((s, r) => s + Math.abs(r[j]), 0));
    let halves = 0;
    while (norm > 0.5 && halves < 1100) { norm /= 2; halves += 1; }
    let f = 1;
    for (let k = 0; k < halves; k++) f /= 2;
    const Y = X.map((r) => r.map((v) => v * f));
    let E = table(n, n, (i, j) => (i === j ? 1 : 0));
    for (let k = 18; k > 0; k--) E = product(Y, E).map((r, i) => r.map((v, j) => v / k + (i === j ? 1 : 0)));
    for (let k = 0; k < halves; k++) E = product(E, E);
    return E;
  };
  // Ad and the effect of an input that stays (hold) and that grows by 1 (ramp) over one step.
  const advance = (s, dt) => {
    const n = s.a.length;
    const E = exponential(table(n + 2, n + 2, (i, j) => (i < n ? (j < n ? s.a[i][j] * dt : j === n ? s.b[i] * dt : 0) : i === n && j === n + 1 ? 1 : 0)));
    return { ad: E.slice(0, n).map((r) => r.slice(0, n)), hold: E.slice(0, n).map((r) => r[n]), ramp: E.slice(0, n).map((r) => r[n + 1]) };
  };
  const output = (s, x, u) => s.c.reduce((t, v, i) => t + v * x[i], s.d * u);
  // The values at n samples from the state x, with the input u(k). smooth: straight lines between the inputs.
  const simulate = (s, dt, n, x, u, smooth) => {
    const step = s.ts ? { ad: s.a, hold: s.b, ramp: s.b.map(() => 0) } : advance(s, dt);
    const y = [];
    let now = x;
    for (let k = 0; k < n; k++) {
      y.push(output(s, now, u(k)));
      if (k === n - 1) break;
      const [p, q] = [u(k), smooth && !s.ts ? u(k + 1) - u(k) : 0];
      now = step.ad.map((r, i) => r.reduce((t, v, j) => t + v * now[j], 0) + step.hold[i] * p + step.ramp[i] * q);
    }
    return y;
  };
  // How long the response takes: until each stable part is below 0.001, 10 turns of one that never stops, and the start of one
  // that grows. For discrete time, the number of samples.
  const settle = (s, bad) => {
    const list = poles(s, bad);
    if (s.ts) {
      let most = 10;
      for (const p of list) {
        const r = size(p);
        let n = 0;
        let left = 1;
        while (n < 1000 && left > 1e-3 && left < 1e3) { left *= r; n += 1; }
        most = Math.max(most, Math.abs(r - 1) < 1e-9 ? 100 : n);
      }
      return Math.min(most, 1000);
    }
    let longest = 0;
    let grows = Infinity;
    for (const p of list) {
      const w = size(p);
      if (w < 1e-12) continue;
      if (Math.abs(p[0]) < 1e-9 * w) longest = Math.max(longest, (10 * TURN) / w);
      else if (p[0] < 0) longest = Math.max(longest, 7 / -p[0]);
      else grows = Math.min(grows, 5 / p[0]);
    }
    const t = grows < Infinity ? grows : longest || (list.length ? 10 : 1);
    const k = ten(decade(t));
    return [1, 1.5, 2, 3, 4, 5, 6, 8, 10].find((v) => v * k >= t * 0.999) * k;
  };
  // The samples up to the time end: at least 200, and 20 for each turn of the fastest pole, up to 5000.
  const samples = (s, end, bad) => {
    if (s.ts) {
      const n = Math.floor(end / s.ts + 1e-9) + 1;
      if (n > MOST) bad('big', undefined, MOST);
      return Array.from({ length: n }, (_, k) => k * s.ts);
    }
    const fast = poles(s, bad).reduce((m, p) => Math.max(m, size(p)), 0);
    const n = Math.min(5000, Math.max(200, Math.ceil((end * fast * 20) / TURN)));
    return Array.from({ length: n + 1 }, (_, k) => (k * end) / n);
  };
  // The step or impulse response at the times t.
  const response = (s, t, impulse) => {
    const dt = t.length > 1 ? t[t.length - 1] / (t.length - 1) : 1;
    if (!impulse) return simulate(s, dt, t.length, s.b.map(() => 0), () => 1, false);
    if (s.ts) return simulate(s, dt, t.length, s.b.map(() => 0), (k) => (k ? 0 : 1 / s.ts), false);
    return simulate(s, dt, t.length, s.b, () => 0, false);
  };

  // ----- Frequency -----
  const valueAt = (s, z) => {
    if (s.num) return cdiv(horner(s.num, z), horner(s.den, z));
    if (!s.a.length) return [s.d, 0];
    const N = A.numeric;
    const x = N.cluSolve(N.clu(s.a.map((r, i) => r.map((v, j) => [i === j ? z[0] - v : -v, i === j ? z[1] : 0]))), s.b.map((v) => [[v, 0]]));
    return s.c.reduce((t, v, i) => [t[0] + v * x[i][0][0], t[1] + v * x[i][0][1]], [s.d, 0]);
  };
  const at = (s, w) => valueAt(s, s.ts ? A.signal.circle(w * s.ts) : [0, w]);
  // evalfr(sys, z) where the plain value has a part that is not a number, as MATLAB R2026b gives it
  // (tests/matlab_values.json). A NaN in z: NaN. An infinite z: the limit, which is 0, the ratio of the first
  // coefficients, or Inf, by the degrees. A pole: Inf. A real z goes through real arithmetic, so the imaginary part is
  // 0 and an overflow is Inf. The imaginary part of each of these is 0.
  const pointValue = (s, z) => {
    if (Number.isNaN(z[0]) || Number.isNaN(z[1])) return [NaN, 0];
    const far = !Number.isFinite(z[0]) || !Number.isFinite(z[1]);
    if (!s.num) {
      const h = valueAt(s, z);
      return far || (Number.isFinite(h[0]) && Number.isFinite(h[1])) ? h : [Infinity, 0];
    }
    if (far) {
      const lead = (p) => p.slice(p.findIndex((t) => t !== 0));
      const [n, d] = [lead(s.num), lead(s.den)];
      if (s.num.every((t) => t === 0) || n.length < d.length) return [0, 0];
      return n.length > d.length ? [Infinity, 0] : [n[0] / d[0], 0];
    }
    const den = horner(s.den, z);
    if (den[0] === 0 && den[1] === 0) return [Infinity, 0];
    if (z[1] !== 0) return valueAt(s, z);
    const real = (p) => p.reduce((y, t) => y * z[0] + t, 0);
    const h = real(s.num) / real(s.den);
    return [h === -Infinity ? Infinity : h, 0];
  };
  // The sizes of the poles and zeros in rad/s. In discrete time, by the bilinear transform.
  const corners = (s, bad) => [...poles(s, bad), ...zeros(s, bad)].map((p) => {
    if (!s.ts) return size(p);
    const d = size([p[0] + 1, p[1]]);
    return d === 0 ? 0 : Math.min((2 * size([p[0] - 1, p[1]])) / d, Math.PI) / s.ts;
  }).filter((w) => w > 1e-12 && w < 1e15);
  // The frequencies of a plot: 32 for each ten times, from ten times below the lowest corner to ten times above the highest, and
  // more next to each corner.
  const frequencies = (list, bad) => {
    const ws = list.flatMap((s) => corners(s, bad));
    const top = Math.min(...list.map((s) => (s.ts ? Math.PI / s.ts : Infinity)));
    const low = ws.length ? Math.min(...ws) : top < Infinity ? top / 10 : 1;
    const high = ws.length ? Math.max(...ws) : 1;
    const from = decade(low) - 1;
    const to = top < Infinity ? decade(top) + 1 : decade(high) + 2;
    const out = [];
    for (let k = from; k < Math.min(to, from + 24); k++) for (const f of FINE) out.push(ten(k) * f);
    out.push(ten(Math.min(to, from + 24)));
    for (const w of ws) for (const f of [0.9, 0.95, 0.98, 0.99, 1, 1.01, 1.02, 1.05, 1.1]) out.push(w * f);
    const kept = out.filter((w) => w < top);
    if (top < Infinity) kept.push(top);
    return kept.sort((x, y) => x - y).filter((w, k, all) => !k || w > all[k - 1]);
  };
  // The size in dB and the angle in degrees at each frequency. The angle starts where the sum of the angles of each pole and zero
  // says, and goes on with no jumps.
  const curves = (s, w, bad) => {
    const points = w.map((v) => [v, at(s, v)]).filter(([, g]) => Number.isFinite(g[0]) && Number.isFinite(g[1]) && (g[0] !== 0 || g[1] !== 0));
    if (!points.length) return { w: [], db: [], angle: [] };
    const f = toFraction(s);
    const z = s.ts ? A.signal.circle(points[0][0] * s.ts) : [0, points[0][0]];
    const deg = (g) => (Math.atan2(g[1], g[0]) * 180) / Math.PI;
    const turnOf = (list) => list.reduce((t, p) => t + deg([z[0] - p[0], z[1] - p[1]]), 0);
    const start = (strip(f.num)[0] / strip(f.den)[0] < 0 ? 180 : 0) + turnOf(zeros(s, bad)) - turnOf(poles(s, bad));
    let last = start;
    const angle = points.map(([, g]) => {
      const a = deg(g);
      last = a + 360 * Math.ceil((last - a) / 360 - 0.5); // a jump of 180 goes down
      return last;
    });
    return { w: points.map((p) => p[0]), db: points.map((p) => 20 * Math.log10(size(p[1]))), angle };
  };

  // ----- margin -----
  // The real and imaginary parts of p(j w), as polynomials in w, highest power first.
  const onAxis = (p) => {
    const re = p.map(() => 0);
    const im = p.map(() => 0);
    p.forEach((v, k) => {
      const e = p.length - 1 - k;
      (e % 2 ? im : re)[k] = e % 4 < 2 ? v : -v;
    });
    return [re, im];
  };
  // The w > 0 where a polynomial with even powers only, or odd ones only, is 0.
  const crossings = (p, odd, bad) => {
    const q = strip(p.filter((_, k) => (p.length - 1 - k) % 2 === (odd ? 1 : 0)));
    const slope = q.slice(0, -1).map((v, k) => v * (q.length - 1 - k));
    const value = (list, x) => list.reduce((y, v) => y * x + v, 0);
    return roots(q, bad).filter((r) => r[0] > 0 && Math.abs(r[1]) <= 1e-7 * r[0]).map(([x]) => {
      for (let k = 0; k < 3; k++) {
        const step = value(q, x) / value(slope, x);
        if (Number.isFinite(step) && Math.abs(step) < x / 1000) x -= step;
      }
      return Math.sqrt(x);
    });
  };
  // p((1 + s) / (1 - s)) (1 - s)^n, to read the unit circle as the axis.
  const unroll = (p, n) => {
    let out = [0];
    p.forEach((v, k) => {
      const e = p.length - 1 - k;
      let term = [v];
      for (let i = 0; i < e; i++) term = times(term, [1, 1]);
      for (let i = 0; i < n - e; i++) term = times(term, [-1, 1]);
      out = plus(out, term);
    });
    return out;
  };
  const margins = (s, bad) => {
    let { num, den } = toFraction(s);
    [num, den] = [strip(num), strip(den)];
    const top = Math.PI / s.ts;
    const far = s.ts ? cdiv(horner(num, [-1, 0]), horner(den, [-1, 0]))[0] : 0; // the value at the highest frequency
    const back = (v) => (s.ts ? (2 * Math.atan(v)) / s.ts : v);
    if (s.ts) {
      const n = Math.max(num.length, den.length) - 1;
      [num, den] = [unroll(num, n), unroll(den, n)];
    }
    const g = (v) => cdiv(horner(num, [0, v]), horner(den, [0, v]));
    const [nr, ni] = onAxis(num);
    const [dr, di] = onAxis(den);
    // x - y, with 0 where only rounding is left.
    const less = (x, y) => {
      const n = Math.max(x.length, y.length);
      const at_ = (v, k) => (k < n - v.length ? 0 : v[k - n + v.length]);
      return Array.from({ length: n }, (_, k) => clean(at_(x, k) - at_(y, k), Math.abs(at_(x, k)) + Math.abs(at_(y, k))));
    };
    // The angle is 180 where the imaginary part is 0 and the real one below 0.
    let [gain, wg] = [Infinity, NaN];
    const see = (value, w) => {
      if (!(value < 0) || value === -Infinity) return;
      const m = -1 / value;
      if (Math.max(m, 1 / m) < Math.max(gain, 1 / gain)) [gain, wg] = [m, w];
    };
    see(cdiv([num[num.length - 1], 0], [den[den.length - 1], 0])[0], 0);
    for (const v of crossings(less(times(ni, dr), times(nr, di)), true, bad)) see(g(v)[0], back(v));
    see(far, top);
    // The size is 1.
    let [angle, wp] = [Infinity, NaN];
    const square = (x, y) => plus(times(x, x), times(y, y));
    for (const v of crossings(less(square(nr, ni), square(dr, di)), false, bad)) {
      const z = g(v);
      const a = (Math.atan2(z[1], z[0]) * 180) / Math.PI;
      const m = a > 0 ? a - 180 : a + 180;
      if (Math.abs(m) < Math.abs(angle)) [angle, wp] = [m, back(v)];
    }
    return [gain, angle, wg, wp];
  };

  // ----- rlocus -----
  // The poles of the loop for each gain: one list for each branch, each taking the pole nearest its last one.
  const locus = (s, gains, bad) => {
    const { num, den } = toFraction(s);
    if (strip(num).length > strip(den).length) bad('improper');
    const n = strip(den).length - 1;
    if (n < 1) bad('nopoles');
    const at_ = (k) => {
      const r = roots(plus(strip(den), scale(strip(num), k)), bad);
      while (r.length < n) r.push([Infinity, 0]);
      return r;
    };
    let list = gains;
    if (!list) {
      const far = [...poles(s, bad), ...zeros(s, bad)].reduce((m, p) => Math.max(m, size(p)), 0) || 1;
      const amount = (p) => strip(p).reduce((y, v) => y * far + Math.abs(v), 0);
      const middle = amount(den) / amount(num);
      if (!Number.isFinite(middle)) bad('zerosystem');
      list = [0];
      for (let k = -4; k < 3; k++) for (const f of FINE) list.push(middle * ten(k) * f);
      // The gains where two branches meet: the slope of den / num is 0.
      const [a, b] = [strip(den), strip(num)];
      const slope = (p) => (p.length > 1 ? p.slice(0, -1).map((v, k) => v * (p.length - 1 - k)) : [0]);
      for (const [x, y] of roots(plus(times(slope(a), b), scale(times(a, slope(b)), -1)), bad)) {
        const k = -horner(a, [x, 0])[0] / horner(b, [x, 0])[0];
        if (Math.abs(y) <= 1e-9 * Math.abs(x) && k > 0 && k < middle * 1000) list.push(k);
      }
      list = list.sort((x, y) => x - y).filter((v, k, all) => !k || v > all[k - 1]);
    }
    const branches = Array.from({ length: n }, () => []);
    list.forEach((k, m) => {
      const left = at_(k);
      branches.forEach((b) => {
        let best = 0;
        if (m) left.forEach((p, i) => { if (size([p[0] - b[m - 1][0], p[1] - b[m - 1][1]]) < size([left[best][0] - b[m - 1][0], left[best][1] - b[m - 1][1]])) best = i; });
        b.push(left.splice(best, 1)[0]);
      });
    });
    return { gains: list, branches };
  };

  // ----- c2d -----
  const discrete = (s, ts, way, bad) => {
    if (way === 'tustin' && s.num) {
      // s = (2 / ts) (z - 1) / (z + 1), times (z + 1)^n.
      const n = Math.max(strip(s.num).length, strip(s.den).length) - 1;
      const swap = (p) => p.reduce((out, v, k) => {
        const e = p.length - 1 - k;
        let term = [v];
        for (let i = 0; i < e; i++) term = scale(times(term, [1, -1]), 2 / ts);
        for (let i = 0; i < n - e; i++) term = times(term, [1, 1]);
        return plus(out, term);
      }, [0]);
      const [num, den] = [swap(strip(s.num)), swap(strip(s.den))];
      if (den[0] === 0) bad('tustinpole');
      return { num: num.map((v) => v / den[0]), den: den.map((v) => v / den[0]), ts };
    }
    const x = toState(s, bad);
    let out;
    if (way === 'tustin') {
      const n = x.a.length;
      const N = A.numeric;
      const half = table(n, n, (i, j) => [(i === j ? 1 : 0) - (x.a[i][j] * ts) / 2, 0]);
      const lu = n ? N.clu(half) : null;
      if (n && lu.lu.some((r, i) => r[i][0] === 0)) bad('tustinpole');
      const solve = (B) => (n ? N.cluSolve(lu, B.map((r) => r.map((v) => [v, 0]))).map((r) => r.map((v) => v[0])) : []);
      const ad = solve(table(n, n, (i, j) => (i === j ? 1 : 0) + (x.a[i][j] * ts) / 2));
      const full = solve(table(n, n, (i, j) => (i === j ? 1 : 0)));
      const b = solve(x.b.map((v) => [v * ts])).map((r) => r[0]);
      out = { a: ad, b, c: x.c.map((_, j) => x.c.reduce((t, v, i) => t + v * full[i][j], 0)), d: x.d + x.c.reduce((t, v, i) => t + (v * b[i]) / 2, 0), ts };
    } else {
      const step = advance(x, ts);
      out = { a: step.ad, b: step.hold, c: x.c, d: x.d, ts };
    }
    return s.num ? toFraction(out) : out;
  };

  // The fraction of a tf in three lines, for the screen. num writes a number.
  const write = (v, num) => {
    const s = read(v, () => {});
    const name = s.ts ? 'z' : 's';
    const poly = (p) => {
      let out = '';
      p.forEach((c, k) => {
        const e = p.length - 1 - k;
        if (c === 0 && p.length > 1) return;
        const x = e ? (e > 1 ? name + '^' + e : name) : '';
        const n = Math.abs(c) === 1 && e ? x : num(Math.abs(c)) + (e ? ' ' + x : '');
        out += (out ? (c < 0 ? ' - ' : ' + ') : c < 0 ? '-' : '') + n;
      });
      return out || '0';
    };
    const [top, low] = [poly(s.num), poly(s.den)];
    if (low === '1') return ['  ' + top];
    const wide = Math.max(top.length, low.length);
    const middle = (t) => '  ' + ' '.repeat(Math.floor((wide - t.length) / 2)) + t;
    return [middle(top), '  ' + '-'.repeat(wide), middle(low)];
  };

  // ----- The calls -----
  const kit = (bad) => {
    const mm = M();
    const word = (v) => (mm.isStr(v) ? (v.list.length === 1 ? v.list[0] : null) : mm.isChar(v) && v.rows <= 1 ? mm.string(v) : null);
    // A real array of finite numbers.
    const numbers = (v) => {
      if (mm.isFn(v)) bad('fnop');
      if (mm.isCell(v)) bad('cellop');
      if (mm.isStruct(v)) bad('structop');
      if (mm.isStr(v)) bad('strop');
      if (mm.isChar(v)) bad('text');
      if (mm.isComplex(v)) bad('realonly');
      const x = mm.toDouble(v);
      if (!Array.from(mm.values(x)).every(Number.isFinite)) bad('finite');
      return x;
    };
    const vector = (v) => {
      const x = numbers(v);
      const [r, c] = mm.shape(x);
      if (r !== 1 && c !== 1) bad('vector');
      return Array.from(mm.values(x));
    };
    const single = (v) => {
      const x = numbers(v);
      return mm.numel(x) === 1 ? mm.values(x)[0] : NaN;
    };
    const none = (v) => v === undefined || (mm.isMat(v) && !mm.isChar(v) && !mm.numel(v));
    const column = (x) => mm.tidy(new mm.Mat(x.length, 1, Float64Array.from(x)));
    const pairs = (x) => (x.length ? mm.narrow(mm.cplx(x.length, 1, Float64Array.from(x, (v) => v[0]), Float64Array.from(x, (v) => v[1]))) : new mm.Mat(0, 1));
    // Times from 0 in equal steps.
    const clock = (v, ts) => {
      const t = vector(v);
      const dt = t.length > 1 ? t[t.length - 1] / (t.length - 1) : ts;
      if (!t.length || t[0] !== 0 || (t.length > 1 && !(dt > 0)) || !t.every((x, k) => Math.abs(x - k * dt) <= 1e-6 * dt)) bad('timegrid');
      if (ts && t.length > 1 && Math.abs(dt - ts) > 1e-6 * ts) bad('timestep');
      return t;
    };
    return { mm, word, numbers, vector, single, none, column, pairs, clock };
  };
  // Systems, and after them the end of the time or a list of times or frequencies: { systems, rest }.
  const split = (args) => {
    const systems = args.filter((v, k) => k === 0 || M().isSystem(v));
    const rest = args.slice(systems.length);
    return { systems, rest: rest.length ? rest : null };
  };
  const timed = (name, args, bad) => {
    const K = kit(bad);
    const { systems, rest } = split(args);
    if (args.slice(0, systems.length).some((v, k) => k && !K.mm.isSystem(v)) || (rest && rest.length > 1)) bad('responseargs');
    const list = systems.map((v) => toState(read(v, bad), bad));
    const end = rest && K.mm.numel(K.numbers(rest[0])) === 1 ? K.single(rest[0]) : null;
    if (rest && end !== null && !(end > 0)) bad('timegrid');
    // The longest time of all the systems, when none is given.
    const own = end === null && !rest ? Math.max(...list.map((s) => (s.ts ? settle(s, bad) * s.ts : settle(s, bad)))) : end;
    return list.map((s) => {
      const t = rest && end === null ? K.clock(rest[0], s.ts) : samples(s, own, bad);
      if (t.length > MOST) bad('big', undefined, MOST);
      return { t, y: response(s, t, name === 'impulse'), ts: s.ts };
    });
  };

  // The outputs of a call. bad(code, text, count) stops with that error.
  const run = (name, args, n, bad) => {
    const K = kit(bad);
    const { mm } = K;
    const one = (v) => {
      if (mm.isSystem(v)) return read(v, bad);
      return bad('notsystem');
    };
    switch (name) {
      case 'tf': {
        const w = K.word(args[0]);
        if (w !== null) {
          if (w === 's' && args.length === 1) return [toStruct({ num: [1, 0], den: [1], ts: 0 })];
          const ts = w === 'z' && args.length === 2 ? K.single(args[1]) : NaN;
          if (!(ts > 0)) bad('tfargs');
          return [toStruct({ num: [1, 0], den: [1], ts })];
        }
        if (args.length === 1) return [toStruct(toFraction(read(args[0], bad)))];
        const [num, den] = [K.vector(args[0]), K.vector(args[1])];
        // The two polynomials are rows, as MATLAB asks: tf([1; 2; 3], 1) is an error there.
        if (args.slice(0, 2).some((v) => mm.numel(v) > 1 && mm.shape(v)[0] !== 1)) bad('rowvec');
        const ts = args.length > 2 ? K.single(args[2]) : 0;
        if (!(ts >= 0)) bad('sampletime');
        if (!num.length || !den.length) bad('novalues');
        if (den.every((v) => v === 0)) bad('zeroden');
        if (Math.max(strip(num).length, strip(den).length) - 1 > ORDER) bad('systemorder', name, ORDER);
        return [toStruct({ num, den, ts })];
      }
      case 'ss': {
        if (args.length === 1) return [toStruct(toState(read(args[0], bad), bad))];
        if (args.length < 4) bad('ssargs');
        const [a, b, c, d] = args.slice(0, 4).map(K.numbers);
        const m = mm.shape(a)[0];
        const ts = args.length > 4 ? K.single(args[4]) : 0;
        if (!(ts >= 0)) bad('sampletime');
        if (mm.shape(a)[1] !== m || mm.shape(b).join() !== [m, 1].join() || mm.shape(c).join() !== [1, m].join() || mm.numel(d) !== 1) bad('sssizes');
        if (m > ORDER) bad('systemorder', name, ORDER);
        const x = mm.values(a);
        return [toStruct({ a: table(m, m, (i, j) => x[i * m + j]), b: Array.from(mm.values(b)), c: Array.from(mm.values(c)), d: mm.values(d)[0], ts })];
      }
      case 'series': case 'parallel': case 'feedback': {
        if (!mm.isSystem(args[0]) && !mm.isSystem(args[1])) bad('notsystem');
        const [x, y] = args.slice(0, 2).map((v) => read(v, bad));
        if (name === 'series') return [toStruct(nothing(chain(y, x, bad)))];
        if (name === 'parallel') return [toStruct(nothing(sum(x, y, bad)))];
        const sign = args.length > 2 ? K.single(args[2]) : -1;
        if (sign !== 1 && sign !== -1) bad('loopsign');
        return [toStruct(loop(x, y, bad, sign))];
      }
      case 'pole': return [K.pairs(poles(one(args[0]), bad))];
      case 'zero': return [K.pairs(zeros(one(args[0]), bad))];
      case 'dcgain': {
        const s = one(args[0]);
        const f = toFraction(s);
        let [num, den] = [f.num, f.den];
        if (s.ts) {
          // A pole and a zero at z = 1 cancel, as the ones at s = 0 do below: while both polynomials add to 0, both are
          // divided by z - 1, whose quotient is the running sum of the coefficients.
          const sum = (p) => p.reduce((t, v) => t + v, 0);
          const lower = (p) => p.slice(0, -1).map(((t) => (v) => { t += v; return t; })(0));
          while (num.length > 1 && den.length > 1 && sum(num) === 0 && sum(den) === 0) [num, den] = [lower(num), lower(den)];
          return [sum(num) / sum(den)];
        }
        while (num.length > 1 && den.length > 1 && num[num.length - 1] === 0 && den[den.length - 1] === 0) [num, den] = [num.slice(0, -1), den.slice(0, -1)];
        return [num[num.length - 1] / den[den.length - 1]];
      }
      case 'evalfr': {
        const s = one(args[0]);
        if (mm.isFn(args[1]) || mm.isBox(args[1]) || mm.isStr(args[1]) || mm.isChar(args[1]) || mm.numel(args[1]) !== 1) bad('onepoint');
        const v = mm.toDouble(args[1]);
        return [K.pairs([pointValue(s, [mm.values(v)[0], mm.imagOf(v)[0]])])];
      }
      case 'c2d': {
        const s = one(args[0]);
        const ts = K.single(args[1]);
        const way = args.length > 2 && !((mm.isMat(args[2]) || mm.isCell(args[2])) && !mm.numel(args[2])) ? (K.word(args[2]) || '').toLowerCase() : 'zoh';
        if (s.ts) bad('alreadydiscrete');
        if (!(ts > 0)) bad('sampletime');
        if (way !== 'zoh' && way !== 'tustin') bad('c2dway');
        return [toStruct(discrete(s, ts, way, bad))];
      }
      case 'step': case 'impulse': {
        one(args[0]);
        const list = timed(name, args, bad);
        if (list.length > 1) bad('responseargs');
        return [K.column(list[0].y), K.column(list[0].t)];
      }
      case 'lsim': {
        const { y, t } = driven(args, bad);
        return [K.column(y), K.column(t)];
      }
      case 'rlocus': {
        const { gains, branches } = locus(one(args[0]), args.length > 1 && mm.numel(args[1]) ? K.vector(args[1]) : null, bad);
        const all = branches.flat();
        return [mm.narrow(mm.cplx(branches.length, gains.length, Float64Array.from(all, (p) => p[0]), Float64Array.from(all, (p) => p[1]))),
          mm.tidy(new mm.Mat(1, gains.length, Float64Array.from(gains)))];
      }
      case 'margin': return margins(one(args[0]), bad);
      default: return bad('plotonly');
    }
  };
  // lsim: the response to the input u at the times t.
  const driven = (args, bad) => {
    const K = kit(bad);
    if (!K.mm.isSystem(args[0])) bad('notsystem');
    const raw = read(args[0], bad);
    const s = toState(raw, bad);
    const u = K.vector(args[1]);
    if (K.none(args[2]) && !s.ts) bad('timegrid');
    const t = K.none(args[2]) ? u.map((_, k) => k * s.ts) : K.clock(args[2], s.ts);
    if (!u.length || u.length !== t.length) bad('inputsize');
    const x0 = K.none(args[3]) ? s.b.map(() => 0) : K.vector(args[3]);
    if (!K.none(args[3]) && (raw.num || x0.length !== s.b.length)) bad('startstate');
    // With no method MATLAB looks at how smooth the input is. Typing 81 inputs in MATLAB R2026b shows the rule
    // (tests/matlab_values.json): it holds each sample ('zoh') when the largest jump between two samples is more than
    // 75% of the range of the input, as in a step, and it joins the samples with lines ('foh') otherwise.
    const jump = u.reduce((m, v, k) => (k ? Math.max(m, Math.abs(v - u[k - 1])) : 0), 0);
    const range = u.reduce((m, v) => Math.max(m, v), -Infinity) - u.reduce((m, v) => Math.min(m, v), Infinity);
    const way = args.length > 4 ? (K.word(args[4]) || '').toLowerCase() : jump > 0.75 * range ? 'zoh' : 'foh';
    if (way !== 'zoh' && way !== 'foh') bad('holdway');
    const dt = t.length > 1 ? t[t.length - 1] / (t.length - 1) : 1;
    return { t, u, ts: s.ts, y: simulate(s, dt, t.length, x0, (k) => u[k], way === 'foh') };
  };

  // ----- The plots of a call alone on a line -----
  const PLOTS = new Set(['step', 'impulse', 'lsim', 'bode', 'nyquist', 'rlocus', 'margin', 'freqz']);
  const line = (x, y, spec = '') => ({ x: Float64Array.from(x), y: Float64Array.from(y), spec: A.figure.lineSpec(spec) });
  // Discrete values stay until the next sample.
  const held = ({ t, y, ts }) => (ts ? [t.flatMap((v, k) => (k ? [v, v] : [v])), y.flatMap((v, k) => (k < y.length - 1 ? [v, v] : [v]))] : [t, y]);
  const TITLES = { step: 'Step Response', impulse: 'Impulse Response', lsim: 'Linear Simulation Results' };
  // Two plots, one over the other, with the same frequencies. The one on top stays the current one.
  const pair = (kind, top, low) => ({ parts: [{ figure: { subplot: [2, 1, 1], chart: 'new' } }, { draw: { kind, series: top.series }, figure: { ...top.figure, grid: true } },
    { figure: { subplot: [2, 1, 2], chart: 'same' } }, { draw: { kind, series: low.series }, figure: { ...low.figure, grid: true } }, { figure: { subplot: [2, 1, 1], chart: 'same' } }] });
  const plot = (name, args, bad) => {
    const { mm } = kit(bad);
    if (name === 'freqz') {
      const [h, w] = A.signal.run('freqz', args, 2, bad);
      const [re, im, f] = [mm.values(h), mm.imagOf(h), mm.values(w)];
      const rate = args.length > 3 && !(mm.isChar(args[args.length - 1]) || mm.isStr(args[args.length - 1]));
      let last = 0;
      const angle = Array.from(re, (v, k) => {
        const a = (Math.atan2(im[k], v) * 180) / Math.PI;
        last = Number.isFinite(a) ? a + 360 * Math.floor((last - a) / 360 + 0.5) : last;
        return Number.isFinite(a) ? last : NaN;
      });
      const x = Array.from(f, (v) => (rate ? v : v / Math.PI));
      const xlabel = rate ? 'Frequency (Hz)' : 'Normalized Frequency (x pi rad/sample)';
      const db = Array.from(re, (v, k) => 20 * Math.log10(size([v, im[k]]))).map((v) => (Number.isFinite(v) ? v : NaN));
      return pair('plot', { series: [line(x, db)], figure: { ylabel: 'Magnitude (dB)' } }, { series: [line(x, angle)], figure: { xlabel, ylabel: 'Phase (degrees)' } });
    }
    if (!mm.isSystem(args[0])) bad('notsystem');
    if (name === 'step' || name === 'impulse') {
      const list = timed(name, args, bad);
      if (list.length > 9) bad('lines9', name, list.length);
      return { draw: { kind: 'plot', series: list.map((r) => line(...held(r))) }, figure: { title: TITLES[name], xlabel: 'Time (seconds)', ylabel: 'Amplitude' } };
    }
    if (name === 'lsim') {
      const r = driven(args, bad);
      return { draw: { kind: 'plot', series: [line(...held(r)), line(...held({ ...r, y: r.u }), '--')] }, figure: { title: TITLES.lsim, xlabel: 'Time (seconds)', ylabel: 'Amplitude', legend: ['output', 'input'] } };
    }
    if (name === 'rlocus') {
      const s = read(args[0], bad);
      const { branches } = locus(s, args.length > 1 && mm.numel(args[1]) ? kit(bad).vector(args[1]) : null, bad);
      const [p, z] = [poles(s, bad), zeros(s, bad)];
      const far = 4 * ([...p, ...z].reduce((m, v) => Math.max(m, size(v)), 0) || 1);
      const path = branches.flatMap((b, k) => [...(k ? [[NaN, NaN]] : []), ...b.map((v) => (size(v) <= far ? v : [NaN, NaN]))]);
      const series = [line(path.map((v) => v[0]), path.map((v) => v[1])), line(p.map((v) => v[0]), p.map((v) => v[1]), 'x')];
      if (z.length) series.push(line(z.map((v) => v[0]), z.map((v) => v[1]), 'o'));
      return { draw: { kind: 'plot', series }, figure: { title: 'Root Locus', xlabel: 'Real Axis', ylabel: 'Imaginary Axis' } };
    }
    if (name === 'margin') {
      const s = read(args[0], bad);
      const [gm, pm, wg, wp] = margins(s, bad);
      const w = frequencies([s], bad);
      const c = curves(s, w, bad);
      const near = (v) => (v === Infinity ? 'Inf' : String(Number(v.toPrecision(3))));
      const title = 'Gm = ' + near(20 * Math.log10(gm)) + ' dB (at ' + near(wg) + ' rad/s), Pm = ' + near(pm) + ' deg (at ' + near(wp) + ' rad/s)';
      // From 0 dB and from 180 degrees to the curves, at each crossing.
      const base = Number.isFinite(wp) ? -180 + 360 * Math.floor(((c.angle[c.w.findIndex((v) => v >= wp)] ?? c.angle[c.angle.length - 1]) - pm + 180) / 360 + 0.5) : -180;
      const top = [line(c.w, c.db)];
      const low = [line(c.w, c.angle)];
      if (Number.isFinite(wg) && wg > 0) top.push(line([wg, wg], [0, -20 * Math.log10(gm)], 'o-'));
      if (Number.isFinite(wp)) low.push(line([wp, wp], [base, base + pm], 'o-'));
      return pair('semilogx', { series: top, figure: { title, ylabel: 'Magnitude (dB)', legend: ['system', 'gain margin'].slice(0, top.length) } },
        { series: low, figure: { xlabel: 'Frequency (rad/s)', ylabel: 'Phase (deg)', legend: ['system', 'phase margin'].slice(0, low.length) } });
    }
    // bode and nyquist: systems, and then the frequencies.
    const K = kit(bad);
    const { systems, rest } = split(args);
    if (args.slice(0, systems.length).some((v, k) => k && !mm.isSystem(v)) || (rest && rest.length > 1)) bad('responseargs');
    const list = systems.map((v) => read(v, bad));
    if (list.length > (name === 'bode' ? 9 : 8)) bad('lines9', name, list.length);
    const w = rest ? K.vector(rest[0]) : frequencies(list, bad);
    if (!w.length || !w.every((v, k) => v > 0 && (!k || v > w[k - 1]))) bad('freqlist');
    if (list.some((s) => s.ts && w[w.length - 1] * s.ts > 1e6)) bad('freqrange');
    if (name === 'bode') {
      const all = list.map((s) => curves(s, s.ts ? w.filter((v) => v <= (Math.PI / s.ts) * (1 + 1e-12)) : w, bad));
      return pair('semilogx', { series: all.map((c) => line(c.w, c.db)), figure: { title: 'Bode Diagram', ylabel: 'Magnitude (dB)' } },
        { series: all.map((c) => line(c.w, c.angle)), figure: { xlabel: 'Frequency (rad/s)', ylabel: 'Phase (deg)' } });
    }
    const series = list.map((s) => {
      // With a pole on the axis the curve goes to infinity: only the part up to 10 is drawn.
      const open = poles(s, bad).some((p) => Math.abs(s.ts ? size(p) - 1 : p[0]) <= 1e-9 * (s.ts ? 1 : Math.max(size(p), 1e-300)) || (size(p) === 0 && !s.ts));
      // From 0 on, so that the two halves meet.
      const points = (rest || open ? w : [0, ...w]).map((v) => at(s, v));
      const shown = points.map((g) => (Number.isFinite(g[0]) && Number.isFinite(g[1]) && (!open || size(g) <= 10) ? g : [NaN, NaN]));
      const way = [...shown, [NaN, NaN], ...shown.map((g) => [g[0], -g[1]]).reverse()];
      return line(way.map((g) => g[0]), way.map((g) => g[1]));
    });
    return { draw: { kind: 'plot', series: [...series, line([-1], [0], '+')] }, figure: { title: 'Nyquist Diagram', xlabel: 'Real Axis', ylabel: 'Imaginary Axis' } };
  };

  A.control = { FUNCTIONS, OUTPUTS, PLOTS, run, plot, operate, write };
})(globalThis.Alisti = globalThis.Alisti || {});
