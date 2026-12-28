/*
  Alisti Solvers

  Copyright (c) 2026, Augusto Damasceno.
  All rights reserved.

  SPDX-License-Identifier: BSD-2-Clause
*/
/* Integrals, roots, minimums and differential equations, with MATLAB's call forms: integral, quadgk, quad, quadl, quadv, fzero,
 * fminbnd, fminsearch, ode45, ode23, deval, and the options of odeset and optimset. Needs matrix.js, numeric.js and complex.js.
 * Tests: alisti/tests/solve.test.js and test_solve.py. NumPy has none of these, so solve_ref.py takes the same steps in
 * Python doubles, and the results are checked against the exact answer and the numbers MATLAB's documentation prints.
 *
 * - integral and quadgk: adaptive Gauss-Kronrod with 7 and 15 points on many intervals at once, after L. F. Shampine, "Vectorized
 *   adaptive quadrature in MATLAB" (2008), with its change of variable for the ends and for infinite limits. With complex limits
 *   or waypoints the way is made of straight lines, and there is no change of variable.
 * - quad and quadv: adaptive Simpson, and quadl: adaptive Lobatto, both after W. Gander and W. Gautschi, "Adaptive quadrature,
 *   revisited" (2000). The first points of quad, its test and the limits of the work were found by typing calls in MATLAB R2026b.
 * - fminbnd: golden section search with parabolas (R. P. Brent, 1973).
 * - fminsearch: the Nelder-Mead simplex, as Lagarias, Reeds, Wright and Wright (1998).
 * - ode45 and ode23: the pairs of Dormand and Prince, and of Bogacki and Shampine, with the step control of Shampine and
 *   Reichelt, "The MATLAB ODE Suite" (1997). */
(function (A) {
  'use strict';
  const M = () => A.matrix;
  // [fewest, most] values, and the most outputs.
  const FUNCTIONS = { integral: [3, Infinity], quadgk: [3, Infinity], quad: [3, Infinity], quadl: [3, Infinity], quadv: [3, Infinity], fminbnd: [3, 4], fminsearch: [2, 3], ode45: [3, 4], ode23: [3, 4],
    fzero: [2, 3], deval: [2, 3], odeset: [0, Infinity], optimset: [0, Infinity] };
  const OUTPUTS = { integral: 1, quadgk: 2, quad: 2, quadl: 2, quadv: 2, fminbnd: 4, fminsearch: 4, ode45: 2, ode23: 2, fzero: 4, deval: 2, odeset: 1, optimset: 1 };
  const EPS = 2 ** -52;

  // [re, im] of each value of v, down the columns.
  const pairs = (v) => {
    const mm = M();
    const [r, c] = mm.shape(v);
    const re = mm.values(v);
    const im = mm.imagOf(v);
    const out = [];
    for (let j = 0; j < c; j++) for (let i = 0; i < r; i++) out.push([re[i * c + j], im[i * c + j]]);
    return out;
  };
  const reals = (v) => pairs(v).map((z) => z[0]);
  const column = (list) => M().tidy(new (M().Mat)(list.length, 1, Float64Array.from(list)));

  // ----- options -----
  // The fields of each options struct. Those in USED work. Any other must stay [].
  const FIELDS = {
    odeset: ['AbsTol', 'BDF', 'Events', 'InitialStep', 'Jacobian', 'JConstant', 'JPattern', 'Mass', 'MassSingular', 'MaxOrder',
      'MaxStep', 'MinStep', 'NonNegative', 'NormControl', 'OutputFcn', 'OutputSel', 'Refine', 'RelTol', 'Stats', 'Vectorized',
      'MStateDependence', 'MvPattern', 'InitialSlope'],
    optimset: ['Display', 'FunValCheck', 'MaxFunEvals', 'MaxIter', 'OutputFcn', 'PlotFcns', 'TolFun', 'TolX'],
  };
  const USED = {
    odeset: new Set(['AbsTol', 'InitialStep', 'MaxStep', 'Refine', 'RelTol']),
    optimset: new Set(['Display', 'MaxFunEvals', 'MaxIter', 'TolFun', 'TolX']),
  };
  const isText = (v) => (M().isChar(v) && v.rows === 1) || (M().isStr(v) && v.list.length === 1 && v.list[0] !== null);
  const textOf = (v) => (M().isStr(v) ? v.list[0] : M().string(v));
  // The fields of an options struct that hold something, as a Map.
  const filled = (kind, s, bad) => {
    if (!M().isStruct(s) || s.list.length !== 1) bad('optstruct');
    const out = new Map();
    s.fields.forEach((field, k) => {
      const v = s.list[0][k];
      if (!M().isFn(v) && M().numel(v) === 0) return;
      if (!USED[kind].has(field)) bad('optname', field);
      out.set(field, v);
    });
    return out;
  };
  // What optimset takes for an option, checked when it is set, as MATLAB R2026b does (tests/matlab_refused.json): a
  // tolerance is one real number from 0 up, a count is one whole number from 0 up or Inf (no text; engine.js stops a logical value), and Display is one of the
  // words the solvers of Alisti take, kept in lower case as a row of char. odeset checks nothing there, as MATLAB.
  const COUNTS = new Set(['MaxIter', 'MaxFunEvals']);
  const checked = (field, v, bad) => {
    const mm = M();
    if (field === 'Display') {
      const w = isText(v) ? textOf(v).toLowerCase() : null;
      if (!['off', 'none', 'notify'].includes(w)) bad('optdisplay');
      return mm.text(w);
    }
    if (mm.isFn(v) || mm.isBox(v) || mm.isChar(v) || mm.isStr(v) || mm.isComplex(v) || mm.numel(v) !== 1) bad('optvalue', field);
    const x = Number(mm.values(v)[0]);
    if (!(x >= 0) || (COUNTS.has(field) && x !== Infinity && !Number.isInteger(x))) bad('optvalue', field);
    return v;
  };
  // odeset and optimset: an old struct, then a new one or names and values. Later ones win.
  const optionSet = (kind, args, bad) => {
    const mm = M();
    const got = new Map();
    const keep = (field, v) => got.set(field, kind === 'optimset' ? checked(field, v, bad) : v);
    let k = 0;
    for (; k < 2 && k < args.length && mm.isStruct(args[k]); k++) filled(kind, args[k], bad).forEach((v, field) => keep(field, v));
    if (k === 2 && args.length > 2) bad('optpairs');
    if ((args.length - k) % 2) bad('optpairs');
    for (; k < args.length; k += 2) {
      if (!isText(args[k])) bad('optpairs');
      const given = textOf(args[k]);
      const low = given.toLowerCase();
      // Any case. optimset also takes the first letters, when only one name has them.
      const start = kind === 'optimset' && low ? FIELDS[kind].filter((f) => f.toLowerCase().startsWith(low)) : [];
      const field = FIELDS[kind].find((f) => f.toLowerCase() === low) || (start.length === 1 ? start[0] : null);
      const v = args[k + 1];
      const none = !mm.isFn(v) && mm.numel(v) === 0;
      if (!field || (!none && !USED[kind].has(field))) bad('optname', given);
      if (none) got.delete(field);
      else keep(field, v);
    }
    return new mm.Struct(1, 1, FIELDS[kind], [FIELDS[kind].map((f) => (got.has(f) ? got.get(f) : mm.empty()))]);
  };
  // The options given to a solver: get(name, usual, ok) is one number that ok accepts, or usual.
  const optionsOf = (kind, v, bad) => {
    const mm = M();
    const got = v === undefined || (mm.isMat(v) && mm.numel(v) === 0) ? new Map() : filled(kind, v, bad);
    const numbers = (name) => {
      const x = got.get(name);
      if (mm.isFn(x) || mm.isBox(x) || mm.isChar(x) || mm.isComplex(x)) bad('optvalue', name);
      return reals(x);
    };
    const get = (name, usual, ok) => {
      if (!got.has(name)) return usual;
      const d = numbers(name);
      if (d.length !== 1 || !ok(d[0])) bad('optvalue', name);
      return d[0];
    };
    return { got, numbers, get };
  };
  const positive = (x) => x > 0 && x < Infinity;
  const count = (x) => Number.isInteger(x) && x > 0;

  // ----- integral -----
  // The points of the 15-point Kronrod rule from the middle out, its weights, and those of the 7-point Gauss rule.
  const X = [0, 0.207784955007898467600689403773245, 0.405845151377397166906606412076961, 0.586087235467691130294144398259,
    0.741531185599394439863864773280788, 0.864864423359769072789712788640926, 0.949107912342758524526189684047851,
    0.991455371120812639206854697526329];
  const W = [0.209482141084727828012999174891714, 0.204432940075298892414161999234649, 0.190350578064785409913256402421014,
    0.16900472663926790282658342659855, 0.140653259715525918745189590510238, 0.104790010322250183839876322541518,
    0.063092092629978553290700663189204, 0.02293532201052922496373200805897];
  const G = [0.417959183673469387755102040816327, 0, 0.38183005050511894495036977548897, 0, 0.27970539148927666790146777142378, 0,
    0.129484966168869693270611432679082, 0];
  const NODES = [];
  for (let k = -7; k <= 7; k++) NODES.push([k < 0 ? -X[-k] : X[k], W[Math.abs(k)], W[Math.abs(k)] - G[Math.abs(k)]]);
  const MAX_INTERVALS = 650;
  // integral goes on for longer. Its limit was found by typing calls in MATLAB R2026b whose area is infinite.
  const MOST_INTERVALS = 65536;
  // The adaptive rule on t. f gives, for a list of x, the values one x after the other: { size, data, pair }, size values for
  // each x. With pair they are complex, and data has the two parts of each one side by side. change(t) is [x, dx/dt], and
  // stops holds the t where the first intervals end. An integral of an array (size above 1) stops when its worst value is
  // within the tolerance. o has { tol(), most, exact }: the absolute and the relative tolerance, the most intervals, and
  // how area() takes x near the ends. With exact, a sum that is not finite gives back the one before it. The answer is { q, e, pair, why }: the values, the bound of their
  // errors, and the code of what stopped the work before the tolerance, or null.
  const adaptive = (f, change, stops, o) => {
    const width = stops[stops.length - 1] - stops[0];
    const each = Math.ceil(10 / (stops.length - 1));
    let parts = stops.slice(1).flatMap((hi, i) => {
      const [lo, w] = [stops[i], hi - stops[i]];
      return Array.from({ length: each }, (_, k) => [lo + (w * k) / each, lo + (w * (k + 1)) / each]);
    });
    let pair = false;
    const wide = (list) => list.flatMap((x) => [x, 0]);
    // The size of each value: |x|, or |x + yi|.
    const sizes = (list) => (pair ? Array.from({ length: list.length / 2 }, (_, j) => A.complex.hypot(list[2 * j], list[2 * j + 1])) : list.map(Math.abs));
    const worst = (list) => sizes(list).reduce((m, x) => Math.max(m, x), 0);
    let sumOk = null;
    let errOk = null;
    let last = null;
    for (;;) {
      const xs = [];
      const ws = [];
      for (const [lo, hi] of parts) {
        const half = (hi - lo) / 2;
        const mid = (hi + lo) / 2;
        for (const [node] of NODES) {
          const [x, w] = change(node * half + mid);
          xs.push(x);
          ws.push(w);
        }
        // Points this close mean that f has a bad point here.
        for (let k = xs.length - 14; k < xs.length; k++) {
          if (Math.abs(xs[k] - xs[k - 1]) <= 100 * EPS * Math.max(Math.abs(xs[k]), Math.abs(xs[k - 1]))) return { ...(last || { q: [NaN], e: NaN, pair }), why: 'integraltol' };
        }
      }
      const got = f(xs);
      const count = got.size * (got.pair ? 2 : 1);
      if (!sumOk) { sumOk = new Array(count).fill(0); errOk = new Array(count).fill(0); pair = !!got.pair; }
      if (got.pair && !pair) { pair = true; sumOk = wide(sumOk); errOk = wide(errOk); }
      const data = pair && !got.pair ? wide(Array.from(got.data)) : got.data;
      const size = sumOk.length;
      const sums = [];
      const q = sumOk.slice();
      parts.forEach(([lo, hi], p) => {
        const half = (hi - lo) / 2;
        const [ss, es] = [[], []];
        for (let j = 0; j < size; j++) {
          let s = 0;
          let e = 0;
          for (let k = 0; k < 15; k++) {
            const y = data[(15 * p + k) * size + j] * ws[15 * p + k];
            s += NODES[k][1] * y;
            e += NODES[k][2] * y;
          }
          ss.push(s * half);
          es.push(e * half);
          q[j] += s * half;
        }
        sums.push([ss, es, half]);
      });
      const [abstol, reltol] = o.tol();
      const tol = Math.max(abstol, reltol * worst(q));
      let errLeft = sizes(errOk).map(() => 0);
      const left = [];
      sums.forEach(([ss, es, half], p) => {
        if (worst(es) <= (2 / width) * half * tol) ss.forEach((s, j) => { errOk[j] += es[j]; sumOk[j] += s; });
        else { const e = sizes(es); errLeft = errLeft.map((x, j) => x + e[j]); left.push(parts[p]); }
      });
      const bounds = sizes(errOk).map((e, j) => e + errLeft[j]);
      const before = last;
      last = { q, e: bounds[0], pair };
      if (!q.every(Number.isFinite)) return { ...(o.exact && before ? before : last), why: 'integralnan' };
      if (!left.length || bounds.every((e) => e <= tol)) return { ...last, why: null };
      if (2 * left.length > o.most) return { ...last, why: 'integraltol' };
      parts = left.flatMap(([lo, hi]) => [[lo, (lo + hi) / 2], [(lo + hi) / 2, hi]]);
    }
  };
  // The integral of f from a to b, two real numbers. ways: points where the first intervals end. Those outside [a, b] do
  // not count, as in MATLAB.
  const area = (f, a, b, ways, o) => {
    // An end that is NaN, or two that are the same Inf, give NaN, as MATLAB.
    if (Number.isNaN(a) || Number.isNaN(b) || (a === b && !Number.isFinite(a))) return { q: new Array(f([0]).size).fill(NaN), e: NaN, pair: false, why: null };
    if (a === b) return { q: new Array(f([a]).size).fill(0), e: 0, pair: false, why: null };
    if (a > b) { const back = area(f, b, a, ways, o); return { ...back, q: back.q.map((x) => -x) }; }
    // x(t) and dx/dt on the interval of t. They bunch the points at the ends, where f may go to infinity. With exact, x is taken
    // from the end that is nearer, so its distance to that end keeps its digits. integral does this in MATLAB R2026b and quadgk does
    // not: integral(@(x) x.^-0.9, 0, 1) is 9.99 there and quadgk gives Inf.
    const [from, to, change] = a === -Infinity && b === Infinity ? [-1, 1, (t) => { const u = 1 - t * t; return [t / u, (1 + t * t) / (u * u)]; }]
      : b === Infinity ? [0, 1, (t) => { const u = 1 - t; const s = t / u; return [a + s * s, (2 * s) / (u * u)]; }]
        : a === -Infinity ? [-1, 0, (t) => { const u = 1 + t; const s = t / u; return [b - s * s, (-2 * s) / (u * u)]; }]
          : [-1, 1, o.exact ? (t) => [t < 0 ? ((b - a) / 4) * (t + 1) * (t + 1) * (2 - t) + a : b - ((b - a) / 4) * (1 - t) * (1 - t) * (2 + t), ((b - a) / 4) * 3 * (1 - t) * (1 + t)]
            : (t) => [((b - a) / 4) * t * (3 - t * t) + (b + a) / 2, ((b - a) / 4) * 3 * (1 - t * t)]];
    // The t of a waypoint, by bisection, since x(t) goes up.
    const place = (x) => {
      let [lo, hi] = [from, to];
      for (let k = 0; k < 60; k++) { const mid = (lo + hi) / 2; if (change(mid)[0] < x) lo = mid; else hi = mid; }
      return (lo + hi) / 2;
    };
    const inside = ways.filter((x) => x > a && x < b).sort((x, y) => x - y);
    return adaptive(f, change, [from, ...inside.filter((x, k) => x !== inside[k - 1]).map(place), to], o);
  };
  // The integral along straight lines between the points of a list, each [re, im]. t is the length of the way so far.
  // f(re, im) gives the values at a list of complex points.
  const along = (f, points, o) => {
    const lines = [];
    let t = 0;
    for (let k = 1; k < points.length; k++) {
      const [[x, y], [u, v]] = [points[k - 1], points[k]];
      const len = A.complex.hypot(u - x, v - y);
      if (!len) continue;
      lines.push({ t, x, y, dx: (u - x) / len, dy: (v - y) / len });
      t += len;
    }
    if (!lines.length) return { q: new Array(f([points[0][0]], [points[0][1]]).size).fill(0), e: 0, pair: false, why: null };
    const at = (ts) => {
      const on = ts.map((s) => { let k = lines.length - 1; while (k && lines[k].t > s) k--; return lines[k]; });
      const { size, data, pair } = f(on.map((l, k) => l.x + (ts[k] - l.t) * l.dx), on.map((l, k) => l.y + (ts[k] - l.t) * l.dy));
      // Each value times dz/dt.
      const out = new Float64Array(2 * size * ts.length);
      on.forEach(({ dx, dy }, k) => {
        for (let j = 0; j < size; j++) {
          const p = k * size + j;
          const [re, im] = pair ? [data[2 * p], data[2 * p + 1]] : [data[p], 0];
          out[2 * p] = re * dx - im * dy;
          out[2 * p + 1] = re * dy + im * dx;
        }
      });
      return { size, data: out, pair: true };
    };
    return adaptive(at, (s) => [s, 1], [...lines.map((l) => l.t), t], o);
  };
  // The integral as a list of values, for integral2 (optim.js). What stops the work is an error there.
  const integral = (f, a, b, abstol, reltol, ways, bad) => {
    const { q, why } = area(f, a, b, ways, { tol: () => [abstol, reltol], most: MAX_INTERVALS, exact: true });
    if (why) bad(why);
    return q;
  };

  // ----- quad, quadl and quadv -----
  // f(xs) gives a list for each x: the values of f there, each as its two parts. cx() says whether any value so far is complex.
  // The answer is { q, calls, fine }: the values, how many points f got, and false when the work stopped before the tolerance.
  const MOST_CALLS = 10000;
  // The first points, the values there, and what both rules need.
  const opening = (f, xs, cx) => {
    const [a, b] = [xs[0], xs[xs.length - 1]];
    const ys = f(xs);
    const run = { calls: xs.length, fine: true, least: (EPS / 1024) * Math.abs(b - a) };
    const finite = (y) => y.every((v, k) => (k % 2 && !cx()) || Number.isFinite(v));
    // Where f is not finite at an end, a point next to it takes its place.
    if (!finite(ys[0])) { [ys[0]] = f([a + EPS * (b - a)]); run.calls += 1; }
    if (!finite(ys[ys.length - 1])) { [ys[ys.length - 1]] = f([b - EPS * (b - a)]); run.calls += 1; }
    // The size of the largest value.
    const top = (y) => { let m = 0; for (let k = 0; k < y.length; k += 2) m = Math.max(m, cx() ? A.complex.hypot(y[k], y[k + 1]) : Math.abs(y[k])); return m; };
    const stop = (q) => { run.fine = false; return q; };
    return { ys, run, finite, top, stop };
  };
  // Simpson's rule on an interval and on its two halves, with one step of Richardson: quad and quadv.
  const simpson = (f, a, b, tol, cx) => {
    const s = 0.13579 * (b - a);
    const xs = [a, a + s, a + 2 * s, (a + b) / 2, b - 2 * s, b - s, b];
    const { ys, run, finite, top, stop } = opening(f, xs, cx);
    const step = (lo, hi, y0, ym, y1) => {
      const h = hi - lo;
      const c = (lo + hi) / 2;
      const [yd, ye] = f([(lo + c) / 2, (c + hi) / 2]);
      run.calls += 2;
      const two = y0.map((v, k) => (h / 12) * (v + 4 * yd[k] + 2 * ym[k] + 4 * ye[k] + y1[k]));
      const q = y0.map((v, k) => two[k] + (two[k] - (h / 6) * (v + 4 * ym[k] + y1[k])) / 15);
      if (!finite(q) || run.calls > MOST_CALLS || Math.abs(h) < run.least || c === lo || c === hi) return lo === hi && finite(q) ? q : stop(q);
      if (top(two.map((v, k) => v - q[k])) <= tol) return q;
      const [left, right] = [step(lo, c, y0, yd, ym), step(c, hi, ym, ye, y1)];
      return left.map((v, k) => v + right[k]);
    };
    const thirds = [0, 2, 4].map((k) => step(xs[k], xs[k + 2], ys[k], ys[k + 1], ys[k + 2]));
    return { ...run, q: thirds[0].map((v, k) => v + thirds[1][k] + thirds[2][k]) };
  };
  // The rules of Gauss and Lobatto with 4 points and of Kronrod with 7: quadl. A rule with 13 points sets the tolerance.
  const NEAR = [0.942882415695480, Math.sqrt(2 / 3), 0.641853342345781, 1 / Math.sqrt(5), 0.236383199662150];
  const LOBATTO = [0.0158271919734802, 0.0942738402188500, 0.155071987336585, 0.188821573960182, 0.199773405226859, 0.224926465333340, 0.242611071901408];
  const lobatto = (f, a, b, abstol, cx) => {
    const mid = (a + b) / 2;
    const half = (b - a) / 2;
    const xs = [a, ...NEAR.map((t) => mid - half * t), mid, ...NEAR.map((t) => mid + half * t).reverse(), b];
    const { ys, run, finite, top, stop } = opening(f, xs, cx);
    const four = (h, y0, y, y1) => y0.map((v, k) => (h / 6) * (v + 5 * (y[1][k] + y[3][k]) + y1[k]));
    const seven = (h, y0, y, y1) => y0.map((v, k) => (h / 1470) * (77 * v + 432 * y[0][k] + 625 * y[1][k] + 672 * y[2][k] + 625 * y[3][k] + 432 * y[4][k] + 77 * y1[k]));
    const five = [2, 4, 6, 8, 10].map((k) => ys[k]);
    const whole = ys[0].map((_, k) => half * (LOBATTO.slice(0, 6).reduce((s, w, i) => s + w * (ys[i][k] + ys[12 - i][k]), 0) + LOBATTO[6] * ys[6][k]));
    const off = (q) => top(q.map((v, k) => v - whole[k]));
    // How much better the rule with 7 points is here. The steps test the difference of the two rules, which is the error of the
    // rule with 4, so the tolerance goes up by as much.
    const gain = off(seven(half, ys[0], five, ys[12])) / off(four(half, ys[0], five, ys[12]));
    const tol = gain > 0 && gain < 1 ? abstol / gain : abstol;
    const step = (lo, hi, y0, y1) => {
      const h = (hi - lo) / 2;
      const c = (lo + hi) / 2;
      const ends = () => y0.map((v, k) => h * (v + y1[k]));
      if (Math.abs(h) < run.least || c === lo || c === hi) return lo === hi ? ends() : stop(ends());
      const at = [c - NEAR[1] * h, c - NEAR[3] * h, c, c + NEAR[3] * h, c + NEAR[1] * h];
      const y = f(at);
      run.calls += 5;
      if (run.calls > MOST_CALLS) return stop(ends());
      const q = seven(h, y0, y, y1);
      if (!finite(q)) return stop(q);
      const low = four(h, y0, y, y1);
      if (top(low.map((v, k) => v - q[k])) <= tol) return q;
      const [x, v] = [[lo, ...at, hi], [y0, ...y, y1]];
      return x.slice(1).map((to, k) => step(x[k], to, v[k], v[k + 1])).reduce((s, part) => s.map((w, k) => w + part[k]));
    };
    const q = step(a, b, ys[0], ys[12]);
    return { ...run, q };
  };

  // ----- fminbnd and fminsearch -----
  const GOLD = 0.5 * (3 - Math.sqrt(5));
  // [x, f(x), 1 when it met the tolerance or else 0, iterations, calls of f].
  const fminbnd = (f, x1, x2, tolx, maxcalls, maxiter) => {
    let [a, b] = [x1, x2];
    let x = a + GOLD * (b - a);
    let [w, v] = [x, x];
    let [d, e] = [0, 0];
    let fx = f(x);
    let [fw, fv] = [fx, fx];
    let calls = 1;
    let iter = 0;
    for (;;) {
      const xm = 0.5 * (a + b);
      const tol1 = Math.sqrt(EPS) * Math.abs(x) + tolx / 3;
      const tol2 = 2 * tol1;
      if (!(Math.abs(x - xm) > tol2 - 0.5 * (b - a))) return [x, fx, 1, iter, calls];
      if (calls >= maxcalls || iter >= maxiter) return [x, fx, 0, iter, calls];
      let golden = true;
      if (Math.abs(e) > tol1) {
        // The lowest point of the parabola through x, w and v, if it falls inside and the steps are getting shorter.
        let r = (x - w) * (fx - fv);
        let q = (x - v) * (fx - fw);
        let p = (x - v) * q - (x - w) * r;
        q = 2 * (q - r);
        if (q > 0) p = -p;
        q = Math.abs(q);
        r = e;
        e = d;
        if (Math.abs(p) < Math.abs(0.5 * q * r) && p > q * (a - x) && p < q * (b - x)) {
          d = p / q;
          const u = x + d;
          if (u - a < tol2 || b - u < tol2) d = xm >= x ? tol1 : -tol1;
          golden = false;
        }
      }
      if (golden) {
        e = x >= xm ? a - x : b - x;
        d = GOLD * e;
      }
      const u = x + (d >= 0 ? 1 : -1) * Math.max(Math.abs(d), tol1);
      const fu = f(u);
      calls += 1;
      iter += 1;
      if (fu <= fx) {
        if (u >= x) a = x;
        else b = x;
        [v, fv, w, fw, x, fx] = [w, fw, x, fx, u, fu];
      } else {
        if (u < x) a = u;
        else b = u;
        if (fu <= fw || w === x) [v, fv, w, fw] = [w, fw, u, fu];
        else if (fu <= fv || v === x || v === w) [v, fv] = [u, fu];
      }
    }
  };
  const epsAt = (x) => A.numeric.epsOf(x);
  const fminsearch = (f, x0, tolx, tolf, maxcalls, maxiter) => {
    const n = x0.length;
    // The simplex: n + 1 points with their values, the lowest first. Points with the same value keep their order.
    let S = [[x0, f(x0)]];
    for (let j = 0; j < n; j++) {
      const y = x0.slice();
      y[j] = y[j] !== 0 ? 1.05 * y[j] : 0.00025;
      S.push([y, f(y)]);
    }
    const sort = () => { S = S.map((p, k) => [p, k]).sort(([p, i], [q, j]) => (p[1] < q[1] ? -1 : p[1] > q[1] ? 1 : Number.isNaN(p[1]) - Number.isNaN(q[1]) || i - j)).map(([p]) => p); };
    sort();
    let calls = n + 1;
    let iter = 1;
    const at = (g) => { const y = Array.from({ length: n }, (_, i) => g(i)); calls += 1; return [y, f(y)]; };
    while (calls < maxcalls && iter < maxiter) {
      const [best, fbest] = S[0];
      let gap = 0;
      let size = 0;
      for (let k = 1; k <= n; k++) {
        gap = Math.max(gap, Math.abs(fbest - S[k][1]));
        for (let i = 0; i < n; i++) size = Math.max(size, Math.abs(S[k][0][i] - best[i]));
      }
      if (gap <= Math.max(tolf, 10 * epsAt(fbest)) && size <= Math.max(tolx, 10 * epsAt(Math.max(...best)))) return [best, fbest, 1, iter, calls];
      const [worst, fworst] = S[n];
      const mid = best.map((_, i) => {
        let s = 0;
        for (let k = 0; k < n; k++) s += S[k][0][i];
        return s / n;
      });
      const back = at((i) => 2 * mid[i] - worst[i]);
      let next = null;
      if (back[1] < fbest) {
        const far = at((i) => 3 * mid[i] - 2 * worst[i]);
        next = far[1] < back[1] ? far : back;
      } else if (back[1] < S[n - 1][1]) next = back;
      else if (back[1] < fworst) {
        const near = at((i) => 1.5 * mid[i] - 0.5 * worst[i]);
        if (near[1] < back[1]) next = near;
      } else {
        const near = at((i) => 0.5 * mid[i] + 0.5 * worst[i]);
        if (near[1] < fworst) next = near;
      }
      if (next) S[n] = next;
      else for (let k = 1; k <= n; k++) { const p = S[k][0]; S[k] = at((i) => best[i] + 0.5 * (p[i] - best[i])); }
      sort();
      iter += 1;
    }
    return [S[0][0], S[0][1], 0, iter, calls];
  };
  // The output struct of both, with the fields MATLAB gives.
  const report = ([, , flag, iter, calls], algorithm) => {
    const mm = M();
    const message = flag ? 'Found a minimum within the tolerance.' : 'Stopped at MaxIter or MaxFunEvals, before the tolerance was met.';
    return new mm.Struct(1, 1, ['iterations', 'funcCount', 'algorithm', 'message'], [[iter, calls, mm.text(algorithm), mm.text(message)]]);
  };

  // ----- ode45 and ode23 -----
  // t^(1/3) for t >= 0 with + - * / only, as root5 of numeric.js.
  const root3 = (t) => {
    if (t === 0 || !Number.isFinite(t)) return t;
    let s = 1;
    let u = t;
    while (u >= 8) { u /= 8; s *= 2; }
    while (u < 1) { u *= 8; s /= 2; }
    let r = 1.5;
    for (let i = 0; i < 8; i++) r -= (r - u / (r * r)) / 3;
    return r * s;
  };
  // Each pair: the times of its stages, a column of weights for each stage, the weights of the error, those of the
  // points inside a step for s, s^2..., the root for its order, its usual Refine, and the most a first failure shrinks a step.
  const PAIRS = {
    ode45: {
      A: [1 / 5, 3 / 10, 4 / 5, 8 / 9, 1, 1],
      B: [
        [1 / 5, 3 / 40, 44 / 45, 19372 / 6561, 9017 / 3168, 35 / 384],
        [0, 9 / 40, -56 / 15, -25360 / 2187, -355 / 33, 0],
        [0, 0, 32 / 9, 64448 / 6561, 46732 / 5247, 500 / 1113],
        [0, 0, 0, -212 / 729, 49 / 176, 125 / 192],
        [0, 0, 0, 0, -5103 / 18656, -2187 / 6784],
        [0, 0, 0, 0, 0, 11 / 84],
        [0, 0, 0, 0, 0, 0],
      ],
      E: [71 / 57600, 0, -71 / 16695, 71 / 1920, -17253 / 339200, 22 / 525, -1 / 40],
      BI: [
        [1, -183 / 64, 37 / 12, -145 / 128],
        [0, 0, 0, 0],
        [0, 1500 / 371, -1000 / 159, 1000 / 371],
        [0, -125 / 32, 125 / 12, -375 / 64],
        [0, 9477 / 3392, -729 / 106, 25515 / 6784],
        [0, -11 / 7, 11 / 3, -55 / 28],
        [0, 3 / 2, -4, 5 / 2],
      ],
      root: (t) => A.numeric.root5(t),
      refine: 4,
      shrink: 0.1,
    },
    // The points inside a step are on the cubic with the values and slopes at both ends (Hermite).
    ode23: {
      A: [1 / 2, 3 / 4, 1],
      B: [[1 / 2, 0, 2 / 9], [0, 3 / 4, 1 / 3], [0, 0, 4 / 9], [0, 0, 0]],
      E: [-5 / 72, 1 / 12, 1 / 9, -1 / 8],
      BI: [[1, -4 / 3, 5 / 9], [0, 1, -2 / 3], [0, 4 / 3, -8 / 9], [0, -1, 1]],
      root: root3,
      refine: 1,
      shrink: 0.5,
    },
  };
  // f * w for f as columns of neq values and w as their weights: each value summed in order of the columns.
  const combine = (f, w) => f[0].map((_, i) => {
    let s = 0;
    for (let j = 0; j < f.length; j++) s += f[j][i] * w[j];
    return s;
  });
  const MAX_STEPS = 100000;
  const MAX_REFINE = 1000;
  // y and f carry real and imaginary parts apart, so a complex y0 or a complex f works as in MATLAB. Each part goes
  // through the real steps on its own; |y| and the error take NumPy's abs of the pair (complex.js abs), which is
  // |re| when im is 0. y and t come out as columns, y narrowed to real when every imaginary part is 0.
  // mesh, when given, gets the steps for deval: their t and y, the stages of each one, and the counts of the solver.
  const ode = (name, call, tspan, y0, opts, bad, mesh = null) => {
    const mm = M();
    const C = A.complex;
    const { epsOf } = A.numeric;
    const P = PAIRS[name];
    const stages = P.B.length;
    const ts = reals(tspan);
    const start = pairs(y0);
    const neq = start.length;
    if (ts.length < 2 || !ts.every(Number.isFinite)) bad('tspan');
    if (!neq) bad('y0');
    const t0 = ts[0];
    const tfinal = ts[ts.length - 1];
    if (t0 === tfinal) bad('tspan');
    const tdir = Math.sign(tfinal - t0);
    for (let i = 1; i < ts.length; i++) if (tdir * (ts[i] - ts[i - 1]) <= 0) bad('tspan');
    const rtol = opts.get('RelTol', 1e-3, (x) => positive(x) && x >= 100 * EPS);
    const atol = opts.got.has('AbsTol') ? opts.numbers('AbsTol') : [1e-6];
    if ((atol.length !== 1 && atol.length !== neq) || !atol.every(positive)) bad('optvalue', 'AbsTol');
    const threshold = Array.from({ length: neq }, (_, i) => atol[atol.length === 1 ? 0 : i] / rtol);
    const hmax = Math.min(Math.abs(tfinal - t0), opts.get('MaxStep', 0.1 * Math.abs(tfinal - t0), positive));
    const first = opts.get('InitialStep', 0, positive);
    const parts = opts.get('Refine', P.refine, (x) => count(x) && x <= MAX_REFINE);
    // The handle gets y as a column, complex while some imaginary part is not 0. It gives [re, im] of its values.
    let calls = 0;
    let failed = 0;
    const F = (t, vr, vi) => {
      calls += 1;
      const arg = vi.some((x) => x !== 0) ? mm.narrow(mm.cplx(neq, 1, Float64Array.from(vr), Float64Array.from(vi))) : column(vr);
      const out = call(t, arg);
      if (typeof out !== 'number' && !mm.isMat(out)) bad('odeout');
      const vals = pairs(out);
      if (vals.length !== neq || (mm.isMat(out) && out.cols !== 1)) bad('odeout');
      return [vals.map((z) => z[0]), vals.map((z) => z[1])];
    };
    const size = (re, im) => C.abs(re, im);
    const refine = ts.length === 2;
    let t = t0;
    let yr = start.map((z) => z[0]);
    let yi = start.map((z) => z[1]);
    if (mesh) Object.assign(mesh, { t: [t0], y: [[yr, yi]], f: [] });
    const fr = Array.from({ length: stages }, () => new Array(neq).fill(0));
    const fi = Array.from({ length: stages }, () => new Array(neq).fill(0));
    [fr[0], fi[0]] = F(t, yr, yi);
    const tout = [t];
    const yout = [[yr.slice(), yi.slice()]];
    let hmin = 16 * epsOf(t);
    let absh = Math.min(hmax, Math.abs(ts[1] - ts[0]));
    if (first) absh = Math.min(hmax, Math.max(hmin, first));
    else {
      let rh = 0;
      for (let i = 0; i < neq; i++) {
        const w = Math.max(size(yr[i], yi[i]), threshold[i]);
        rh = Math.max(rh, size(fr[0][i] / w, fi[0][i] / w));
      }
      rh /= 0.8 * P.root(rtol);
      if (absh * rh > 1) absh = 1 / rh;
      absh = Math.max(absh, hmin);
    }
    let next = 1;
    let done = false;
    let steps = 0;
    const inside = (tq, h) => {
      const s = (tq - t) / h;
      const hb = P.BI.map((r) => r.map((c) => h * c));
      const ss = [s];
      while (ss.length < hb[0].length) ss.push(ss[ss.length - 1] * s);
      const part = (f, yv) => {
        const g = ss.map((_, k) => combine(f, hb.map((r) => r[k])));
        return yv.map((v, i) => {
          let acc = 0;
          for (let k = 0; k < ss.length; k++) acc += g[k][i] * ss[k];
          return v + acc;
        });
      };
      return [part(fr, yr), part(fi, yi)];
    };
    const step = (f, yv, w) => {
      const add = combine(f, w);
      return yv.map((v, i) => v + add[i]);
    };
    while (!done) {
      if (++steps > MAX_STEPS) bad('odesteps');
      hmin = 16 * epsOf(t);
      absh = Math.min(hmax, Math.max(hmin, absh));
      let h = tdir * absh;
      if (1.1 * absh >= Math.abs(tfinal - t)) {
        h = tfinal - t;
        absh = Math.abs(h);
        done = true;
      }
      let nofailed = true;
      let tnew;
      let nr;
      let ni;
      let err;
      for (;;) {
        const hB = P.B.map((r) => r.map((c) => h * c));
        const weights = (k) => hB.map((r) => r[k]);
        for (let k = 0; k < stages - 2; k++) {
          [fr[k + 1], fi[k + 1]] = F(t + h * P.A[k], step(fr, yr, weights(k)), step(fi, yi, weights(k)));
        }
        tnew = t + h * P.A[stages - 2];
        if (done) tnew = tfinal;
        h = tnew - t;
        nr = step(fr, yr, weights(stages - 2));
        ni = step(fi, yi, weights(stages - 2));
        [fr[stages - 1], fi[stages - 1]] = F(tnew, nr, ni);
        const er = combine(fr, P.E);
        const ei = combine(fi, P.E);
        let worst = 0;
        for (let i = 0; i < neq; i++) {
          const w = Math.max(Math.max(size(yr[i], yi[i]), size(nr[i], ni[i])), threshold[i]);
          const q = size(er[i] / w, ei[i] / w);
          worst = Number.isNaN(q) || Number.isNaN(worst) ? NaN : Math.max(worst, q);
        }
        err = absh * worst;
        if (err > rtol) {
          failed += 1;
          if (absh <= hmin) bad('odetol');
          if (nofailed) {
            nofailed = false;
            absh = Math.max(hmin, absh * Math.max(P.shrink, 0.8 * P.root(rtol / err)));
          } else {
            absh = Math.max(hmin, 0.5 * absh);
          }
          h = tdir * absh;
          done = false;
        } else {
          if (Number.isNaN(err)) bad('odenan');
          break;
        }
      }
      if (refine) {
        for (let k = 1; k < parts; k++) {
          const tq = t + (tnew - t) * (k / parts);
          tout.push(tq);
          yout.push(inside(tq, h));
        }
        tout.push(tnew);
        yout.push([nr, ni]);
      } else {
        while (next < ts.length && tdir * (tnew - ts[next]) >= 0) {
          tout.push(ts[next]);
          yout.push(ts[next] === tnew ? [nr, ni] : inside(ts[next], h));
          next += 1;
        }
      }
      if (yout.length * neq > mm.MAX) bad('big', '', mm.MAX);
      if (mesh) {
        mesh.t.push(tnew);
        mesh.y.push([nr, ni]);
        for (let k = 0; k < stages; k++) mesh.f.push([fr[k].slice(), fi[k].slice()]);
        if (mesh.f.length * neq > mm.MAX) bad('big', '', mm.MAX);
      }
      if (done) break;
      if (nofailed) {
        const temp = 1.25 * P.root(err / rtol);
        if (temp > 0.2) absh /= temp;
        else absh *= 5.0;
      }
      t = tnew;
      yr = nr;
      yi = ni;
      fr[0] = fr[stages - 1];
      fi[0] = fi[stages - 1];
    }
    if (mesh) Object.assign(mesh, { steps: mesh.t.length - 1, failed, calls });
    const rows = yout.length;
    const re = new Float64Array(rows * neq);
    const im = new Float64Array(rows * neq);
    yout.forEach(([r, i], k) => { re.set(r, k * neq); im.set(i, k * neq); });
    const ys = im.some((x) => x !== 0) ? mm.narrow(mm.cplx(rows, neq, re, im)) : mm.tidy(new mm.Mat(rows, neq, re));
    return [column(tout), ys];
  };

  // The matrix whose columns are the [re, im] lists of list.
  const fromColumns = (list, rows) => {
    const mm = M();
    const cols = list.length;
    const part = (q) => Float64Array.from({ length: rows * cols }, (_, k) => list[k % cols][q][Math.floor(k / cols)]);
    return list.some((z) => z[1].some((x) => x !== 0)) ? mm.narrow(mm.cplx(rows, cols, part(0), part(1))) : mm.tidy(new mm.Mat(rows, cols, part(0)));
  };
  // The struct of sol = ode45(...): MATLAB's fields. idata.f3d holds the stages of each step side by side, since Alisti has
  // no arrays of three dimensions. deval reads it.
  const solution = (name, f, opts, mesh) => {
    const mm = M();
    const one = (fields, values) => new mm.Struct(1, 1, fields, [values]);
    const neq = mesh.y[0][0].length;
    return one(['solver', 'extdata', 'x', 'y', 'stats', 'idata'], [mm.text(name),
      one(['odefun', 'options', 'varargin'], [f, opts === undefined ? mm.empty() : opts, new mm.Cell(0, 0, [])]),
      mm.tidy(new mm.Mat(1, mesh.t.length, Float64Array.from(mesh.t))), fromColumns(mesh.y, neq),
      one(['nsteps', 'nfailed', 'nfevals'], [mesh.steps, mesh.failed, mesh.calls]), one(['f3d'], [fromColumns(mesh.f, neq)])]);
  };
  // deval(sol, x), deval(x, sol) and deval(sol, x, idx): the solution at each x, a column for each one, by the polynomial the
  // solver uses inside a step. The second output is its derivative.
  const deval = (args, bad) => {
    const mm = M();
    const [s, xs] = mm.isStruct(args[0]) ? args : [args[1], args[0]];
    const numeric = (v) => v !== undefined && !mm.isFn(v) && !mm.isBox(v) && !mm.isChar(v);
    const real = (v) => numeric(v) && !mm.isComplex(v);
    if (!mm.isStruct(s) || s.list.length !== 1) bad('devalsol');
    const get = (v, field) => (mm.isStruct(v) && v.list.length === 1 && v.fields.includes(field) ? v.list[0][v.fields.indexOf(field)] : undefined);
    const solver = get(s, 'solver');
    const P = solver !== undefined && isText(solver) ? PAIRS[textOf(solver)] : undefined;
    const [x, y, f3d] = [get(s, 'x'), get(s, 'y'), get(get(s, 'idata'), 'f3d')];
    if (!P || !real(x) || !numeric(y) || !numeric(f3d)) bad('devalsol');
    const mesh = reals(x);
    const m = mesh.length;
    const stages = P.B.length;
    const [neq, cols] = mm.shape(y);
    const [fr, fc] = mm.shape(f3d);
    const dir = Math.sign(mesh[m - 1] - mesh[0]);
    if (m < 2 || cols !== m || fr !== neq || fc !== stages * (m - 1) || !mesh.every((t, i) => !i || dir * (t - mesh[i - 1]) > 0)) bad('devalsol');
    if (!real(xs)) bad('devalx');
    const want = reals(xs);
    if (!want.every((t) => dir * (t - mesh[0]) >= 0 && dir * (mesh[m - 1] - t) >= 0)) bad('devalx');
    let rows = Array.from({ length: neq }, (_, i) => i);
    if (args.length > 2) {
      if (!real(args[2])) bad('devalidx');
      rows = reals(args[2]).map((i) => i - 1);
      if (!rows.every((i) => Number.isInteger(i) && i >= 0 && i < neq)) bad('devalidx');
    }
    const [ys, fs] = [pairs(y), pairs(f3d)];
    const out = [];
    const slopes = [];
    for (const t of want) {
      let k = 0;
      while (k < m - 2 && dir * (t - mesh[k + 1]) >= 0) k++;
      const h = mesh[k + 1] - mesh[k];
      const u = (t - mesh[k]) / h;
      const val = [[], []];
      const der = [[], []];
      for (const i of rows) for (const q of [0, 1]) {
        let [acc, slope] = [0, 0];
        let p = 1;
        for (let j = 0; j < P.BI[0].length; j++) {
          let g = 0;
          for (let r = 0; r < stages; r++) g += fs[(k * stages + r) * neq + i][q] * P.BI[r][j];
          slope += (j + 1) * g * p;
          p *= u;
          acc += h * g * p;
        }
        const end = t === mesh[k + 1];
        val[q].push(end ? ys[(k + 1) * neq + i][q] : ys[k * neq + i][q] + acc);
        der[q].push(slope);
      }
      out.push(val);
      slopes.push(der);
    }
    return [fromColumns(out, rows.length), fromColumns(slopes, rows.length)];
  };

  // The outputs of a call. bad(code, text, count) stops with that error. caller(f, real) is a handle as a function of
  // values, which must give real ones when real is true.
  const run = (name, args, n, bad, caller) => {
    const mm = M();
    if (name === 'deval') return deval(args, bad);
    if (name === 'odeset' || name === 'optimset') return [optionSet(name, args, bad)];
    const main = args.slice(0, name === 'fminsearch' || name === 'fzero' ? 2 : 3);
    if (main.some((v, i) => i && mm.isFn(v))) bad('fnop');
    if (main.some(mm.isCell)) bad('cellop');
    if (main.some(mm.isStruct)) bad('structop');
    const quads = name === 'integral' || name === 'quadgk';
    if (!name.startsWith('ode') && !quads && main.some(mm.isComplex)) bad('realonly');
    if (main.some(mm.isStr)) bad('strop');
    if (main.some(mm.isChar)) bad('text');
    if (name.startsWith('ode') && mm.isComplex(main[1])) bad('complex');
    if (!mm.isFn(main[0])) bad('fnarg');
    if (name.startsWith('ode')) {
      const mesh = n < 2 ? {} : null;
      const out = ode(name, caller(main[0], false), main[1], main[2], optionsOf('odeset', args[3], bad), bad, mesh);
      return mesh ? [solution(name, main[0], args[3], mesh)] : out;
    }
    // fzero stops its search at a complex value, with the flag -4. An integral takes them. The others need real ones.
    const call = caller(main[0], name !== 'fzero' && !quads && !name.startsWith('quad'));
    const number = (v) => {
      if (mm.numel(v) !== 1) bad('scalar');
      return mm.values(v)[0];
    };
    // The values that a function gave to an integral: { re, im, shape }, down the columns, im null when they are real. One of
    // class single makes the result single. MATLAB stops with an integer, a logical value or text.
    let single = false;
    const taken = (y) => {
      if (mm.isTyped(y) && y.kind === 'single') { single = true; y = mm.toDouble(y); }
      if (mm.isFn(y) || mm.isBox(y) || mm.isChar(y) || mm.isStr(y) || mm.isLogical(y)) bad('integralclass');
      const all = pairs(y);
      return { re: all.map((z) => z[0]), im: mm.isComplex(y) ? all.map((z) => z[1]) : null, shape: mm.shape(y) };
    };
    const line = (xs, im) => {
      if (im && im.some((x) => x !== 0)) return mm.cplx(1, xs.length, Float64Array.from(xs), Float64Array.from(im));
      return mm.tidy(new mm.Mat(1, xs.length, Float64Array.from(xs)));
    };
    // The list of values, with the two parts of each when pair, as an array of the shape given.
    const made = (list, pair, [r, c]) => {
      const at = (part) => Float64Array.from({ length: r * c }, (_, k) => { const p = (k % c) * r + Math.floor(k / c); return pair ? list[2 * p + part] : list[p]; });
      const v = pair ? mm.narrow(mm.cplx(r, c, at(0), at(1))) : mm.tidy(new mm.Mat(r, c, at(0)));
      if (single && mm.isComplex(v)) bad('typedcomplex');
      return single ? A.types.convert(v, 'single') : v;
    };
    const warn = () => A.numeric.note('quadtol');
    if (quads) {
      const one = (v) => {
        if (mm.numel(v) !== 1) bad('scalar');
        return pairs(v)[0];
      };
      const [a, b] = [one(main[1]), one(main[2])];
      const given = {};
      let ways = [];
      let arrays = false;
      // A name in any case, or its first letters, as MATLAB. integral takes two of them in full too.
      const NAMES = ['AbsTol', 'RelTol', 'Waypoints', name === 'integral' ? 'ArrayValued' : 'MaxIntervalCount'];
      const FULL = name === 'integral' ? { AbsoluteTolerance: 'AbsTol', RelativeTolerance: 'RelTol' } : {};
      if (args.length % 2 === 0) bad('optpairs');
      for (let k = 3; k < args.length; k += 2) {
        if (!isText(args[k])) bad('optpairs');
        const text = textOf(args[k]);
        const v = args[k + 1];
        const close = text ? NAMES.filter((key) => key.toLowerCase().startsWith(text.toLowerCase())) : [];
        const what = Object.prototype.hasOwnProperty.call(FULL, text) ? FULL[text] : close.length === 1 ? close[0] : bad('optname', text);
        if (what === 'Waypoints') {
          if (mm.isFn(v) || mm.isBox(v) || mm.isChar(v)) bad('integralways');
          ways = pairs(v);
          if (!ways.flat().every(Number.isFinite)) bad('integralways');
          continue;
        }
        const x = mm.isFn(v) || mm.isBox(v) || mm.isChar(v) || mm.isComplex(v) || mm.numel(v) !== 1 ? NaN : mm.values(v)[0];
        if (what === 'ArrayValued' ? x !== 0 && x !== 1 : what === 'MaxIntervalCount' ? !count(x) && x !== Infinity : !(x >= 0 && x < Infinity)) bad('optvalue', text);
        if (what === 'ArrayValued') arrays = x === 1;
        else given[what] = x;
      }
      // With 'ArrayValued' f takes one x and gives an array, of the same size each time. Without it f takes a row of x.
      let shape = [1, 1];
      let seen = false;
      const packed = (re, im) => ({ data: im ? re.flatMap((x, k) => [x, im[k]]) : re, pair: !!im });
      const values = arrays ? (xs, im) => {
        const all = xs.map((x, k) => {
          const y = call(line([x], im && [im[k]]));
          if (mm.isStr(y) || mm.isChar(y) || !mm.numel(y)) bad('integralarray');
          const got = taken(y);
          if (!seen) shape = got.shape;
          seen = true;
          if (got.shape.join() !== shape.join()) bad('integralarray');
          return got;
        });
        const cx = all.some((y) => y.im);
        return { size: shape[0] * shape[1], ...packed(all.flatMap((y) => y.re), cx ? all.flatMap((y) => y.im || y.re.map(() => 0)) : null) };
      } : (xs, im) => {
        const y = call(line(xs, im));
        if (!mm.isFn(y) && !mm.isCell(y) && mm.shape(y).join() !== [1, xs.length].join()) bad('integralsize');
        const got = taken(y);
        return { size: 1, ...packed(got.re, got.im) };
      };
      const o = { tol: () => [given.AbsTol ?? (single ? 1e-5 : 1e-10), given.RelTol ?? (single ? 1e-4 : 1e-6)], most: name === 'integral' && !arrays ? MOST_INTERVALS : given.MaxIntervalCount || MAX_INTERVALS, exact: name === 'integral' };
      const points = [a, ...ways, b];
      if (ways.length > 600) bad('integralways');
      const bent = points.some((z) => z[1] !== 0);
      if (bent && !points.flat().every(Number.isFinite)) bad('integralpath');
      const out = bent ? along(values, points, o) : area(values, a[0], b[0], ways.map((z) => z[0]), o);
      if (out.why) warn();
      return [made(out.q, out.pair, shape), made([out.e], false, [1, 1])].slice(0, n);
    }
    if (name.startsWith('quad')) {
      const [a, b] = [number(main[1]), number(main[2])];
      const none = (k) => args.length <= k || (!mm.isFn(args[k]) && !mm.isBox(args[k]) && !mm.numel(args[k]));
      const plain = (k) => { if (mm.isFn(args[k]) || mm.isBox(args[k]) || mm.isChar(args[k]) || mm.isComplex(args[k])) bad('scalar'); return number(args[k]); };
      const tol = none(3) ? 1e-6 : plain(3);
      if (!none(4) && plain(4) !== 0) bad('quadtrace');
      let shape = [1, 1];
      let cx = false;
      const point = (y) => { const got = taken(mm.isLogical(y) ? mm.toDouble(y) : y); if (got.im) cx = true; return got; };
      // quadv calls f with one x at a time and takes an array. The others give it a row, and take a row or a column.
      let seen = false;
      const f = name === 'quadv' ? (xs) => xs.map((x) => {
        const { re, im, shape: is } = point(call(x, ...args.slice(5)));
        if (!seen) shape = is;
        seen = true;
        if (is.join() !== shape.join()) bad('integralarray');
        return re.flatMap((v, k) => [v, im ? im[k] : 0]);
      }) : (xs) => {
        const { re, im, shape: is } = point(call(line(xs), ...args.slice(5)));
        if (re.length !== xs.length || !is.includes(1)) bad('integralsize');
        return re.map((v, k) => [v, im ? im[k] : 0]);
      };
      const out = (name === 'quadl' ? lobatto : simpson)(f, a, b, tol, () => cx);
      if (!out.fine) warn();
      return [made(cx ? out.q : out.q.filter((_, k) => k % 2 === 0), cx, shape), out.calls].slice(0, n);
    }
    const f = (x) => {
      const y = call(x);
      if (mm.isMat(y) && y.data.length === 1) return y.data[0];
      if (typeof y !== 'number') bad('fzeroval');
      return y;
    };
    const opts = optionsOf('optimset', args[main.length], bad);
    if (opts.got.has('Display') && !(isText(opts.got.get('Display')) && ['off', 'none', 'notify'].includes(textOf(opts.got.get('Display'))))) bad('optdisplay');
    if (name === 'fzero') {
      const [x, fx, flag, passes, steps, calls] = A.numeric.fzero(call, main[1], bad, opts.get('TolX', EPS, positive));
      const message = { 1: 'Found a root within the tolerance.', [-3]: 'The search met a value of the function that is not finite.', [-4]: 'The search met a complex value of the function.', [-5]: 'The point may be a pole, not a root.', [-6]: 'The search found no change of sign.' }[flag];
      return [x, fx, flag, new mm.Struct(1, 1, ['intervaliterations', 'iterations', 'funcCount', 'algorithm', 'message'],
        [[passes, steps, calls, mm.text('bisection, interpolation'), mm.text(message)]])].slice(0, n);
    }
    if (name === 'fminbnd') {
      const [a, b] = [number(main[1]), number(main[2])];
      if (!Number.isFinite(a) || !Number.isFinite(b)) bad('fminrange');
      // The lower bound above the upper one leaves nowhere to search: x and fval are [] and the flag is -2, as MATLAB.
      if (a > b) {
        const fields = [0, 0, mm.text('golden section search, parabolic interpolation'), mm.text('The lower bound is above the upper bound.')];
        return [mm.empty(), mm.empty(), -2, new mm.Struct(1, 1, ['iterations', 'funcCount', 'algorithm', 'message'], [fields])].slice(0, n);
      }
      const out = fminbnd(f, a, b, opts.get('TolX', 1e-4, positive), opts.get('MaxFunEvals', 500, count), opts.get('MaxIter', 500, count));
      return [out[0], out[1], out[2], report(out, 'golden section search, parabolic interpolation')].slice(0, n);
    }
    const [r, c] = mm.shape(main[1]);
    const x0 = reals(main[1]);
    if (!x0.length || !x0.every(Number.isFinite)) bad('fminstart');
    // x in the shape of x0.
    const shaped = (x) => mm.tidy(new mm.Mat(r, c, Float64Array.from({ length: r * c }, (_, k) => x[(k % c) * r + Math.floor(k / c)])));
    const most = 200 * x0.length;
    const out = fminsearch((x) => f(shaped(x)), x0, opts.get('TolX', 1e-4, positive), opts.get('TolFun', 1e-4, positive), opts.get('MaxFunEvals', most, count), opts.get('MaxIter', most, count));
    return [shaped(out[0]), out[1], out[2], report(out, 'Nelder-Mead simplex direct search')].slice(0, n);
  };

  A.solve = { FUNCTIONS, OUTPUTS, run, root3, reals, isText, textOf, optionsOf, integral };
})(globalThis.Alisti = globalThis.Alisti || {});
