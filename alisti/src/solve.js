/*
  Alisti Solvers

  Copyright (c) 2026, Augusto Damasceno.
  All rights reserved.

  SPDX-License-Identifier: BSD-2-Clause
*/
/* Integrals, minimums and differential equations, with MATLAB's call forms: integral, fminbnd, fminsearch, ode45, ode23,
 * and the options of odeset and optimset. Needs matrix.js, numeric.js and complex.js.
 * Tests: alisti/tests/solve.test.js and test_solve.py. NumPy has none of these, so solve_ref.py takes the same steps in
 * Python doubles, and the results are checked against the exact answer and the numbers MATLAB's documentation prints.
 *
 * - integral: adaptive Gauss-Kronrod with 7 and 15 points on many intervals at once, after L. F. Shampine, "Vectorized
 *   adaptive quadrature in MATLAB" (2008), with its change of variable for the ends and for infinite limits.
 * - fminbnd: golden section search with parabolas (R. P. Brent, 1973).
 * - fminsearch: the Nelder-Mead simplex, as Lagarias, Reeds, Wright and Wright (1998).
 * - ode45 and ode23: the pairs of Dormand and Prince, and of Bogacki and Shampine, with the step control of Shampine and
 *   Reichelt, "The MATLAB ODE Suite" (1997). */
(function (A) {
  'use strict';
  const M = () => A.matrix;
  // [fewest, most] values, and the most outputs.
  const FUNCTIONS = { integral: [3, Infinity], fminbnd: [3, 4], fminsearch: [2, 3], ode45: [3, 4], ode23: [3, 4], odeset: [0, Infinity], optimset: [0, Infinity] };
  const OUTPUTS = { integral: 1, fminbnd: 4, fminsearch: 4, ode45: 2, ode23: 2, odeset: 1, optimset: 1 };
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
  // odeset and optimset: an old struct, then a new one or names and values. Later ones win.
  const optionSet = (kind, args, bad) => {
    const mm = M();
    const got = new Map();
    let k = 0;
    for (; k < 2 && k < args.length && mm.isStruct(args[k]); k++) filled(kind, args[k], bad).forEach((v, field) => got.set(field, v));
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
      else got.set(field, v);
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
  const integral = (f, a, b, abstol, reltol, bad) => {
    const mm = M();
    if (Number.isNaN(a) || Number.isNaN(b) || (a === b && !Number.isFinite(a))) bad('integrallim');
    if (a === b) return 0;
    if (a > b) return -integral(f, b, a, abstol, reltol, bad);
    // x(t) and dx/dt on the interval of t. They bunch the points at the ends, where f may go to infinity.
    const [from, to, change] = a === -Infinity && b === Infinity ? [-1, 1, (t) => { const u = 1 - t * t; return [t / u, (1 + t * t) / (u * u)]; }]
      : b === Infinity ? [0, 1, (t) => { const u = 1 - t; const s = t / u; return [a + s * s, (2 * s) / (u * u)]; }]
        : a === -Infinity ? [-1, 0, (t) => { const u = 1 + t; const s = t / u; return [b - s * s, (-2 * s) / (u * u)]; }]
          : [-1, 1, (t) => [((b - a) / 4) * t * (3 - t * t) + (b + a) / 2, ((b - a) / 4) * 3 * (1 - t * t)]];
    const width = to - from;
    let parts = Array.from({ length: 10 }, (_, k) => [from + (width * k) / 10, from + (width * (k + 1)) / 10]);
    let sumOk = 0;
    let errOk = 0;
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
          if (Math.abs(xs[k] - xs[k - 1]) <= 100 * EPS * Math.max(Math.abs(xs[k]), Math.abs(xs[k - 1]))) bad('integraltol');
        }
      }
      const out = f(new mm.Mat(1, xs.length, Float64Array.from(xs)));
      if (!mm.isMat(out) || mm.isChar(out) || out.rows !== 1 || out.cols !== xs.length) bad('integralsize');
      const sums = [];
      let q = sumOk;
      parts.forEach(([lo, hi], p) => {
        const half = (hi - lo) / 2;
        let s = 0;
        let e = 0;
        for (let k = 0; k < 15; k++) {
          const y = out.data[15 * p + k] * ws[15 * p + k];
          s += NODES[k][1] * y;
          e += NODES[k][2] * y;
        }
        sums.push([s * half, e * half, half]);
        q += s * half;
      });
      if (!Number.isFinite(q)) bad('integralnan');
      const tol = Math.max(abstol, reltol * Math.abs(q));
      let errLeft = 0;
      const left = [];
      sums.forEach(([s, e, half], p) => {
        if (Math.abs(e) <= (2 / width) * half * tol) { errOk += e; sumOk += s; }
        else { errLeft += Math.abs(e); left.push(parts[p]); }
      });
      if (!left.length || Math.abs(errOk) + errLeft <= tol) return q;
      if (2 * left.length > MAX_INTERVALS) bad('integraltol');
      parts = left.flatMap(([lo, hi]) => [[lo, (lo + hi) / 2], [(lo + hi) / 2, hi]]);
    }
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
  const ode = (name, call, tspan, y0, opts, bad) => {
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
    const F = (t, vr, vi) => {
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
    const rows = yout.length;
    const re = new Float64Array(rows * neq);
    const im = new Float64Array(rows * neq);
    yout.forEach(([r, i], k) => { re.set(r, k * neq); im.set(i, k * neq); });
    const ys = im.some((x) => x !== 0) ? mm.narrow(mm.cplx(rows, neq, re, im)) : mm.tidy(new mm.Mat(rows, neq, re));
    return [column(tout), ys];
  };

  // The outputs of a call. bad(code, text, count) stops with that error. caller(f, real) is a handle as a function of
  // values, which must give real ones when real is true.
  const run = (name, args, n, bad, caller) => {
    const mm = M();
    if (name === 'odeset' || name === 'optimset') return [optionSet(name, args, bad)];
    const main = args.slice(0, name === 'fminsearch' ? 2 : 3);
    if (main.some((v, i) => i && mm.isFn(v))) bad('fnop');
    if (main.some(mm.isCell)) bad('cellop');
    if (main.some(mm.isStruct)) bad('structop');
    if (!name.startsWith('ode') && main.some(mm.isComplex)) bad('realonly');
    if (main.some(mm.isStr)) bad('strop');
    if (main.some(mm.isChar)) bad('text');
    if (name.startsWith('ode')) {
      // MATLAB gives a struct with the solution to one output. Alisti asks for two.
      if (n < 2) bad('ode45out');
      if (mm.isComplex(main[1])) bad('complex');
    }
    if (!mm.isFn(main[0])) bad('fnarg');
    if (name.startsWith('ode')) return ode(name, caller(main[0], false), main[1], main[2], optionsOf('odeset', args[3], bad), bad);
    const call = caller(main[0], true);
    const number = (v) => {
      if (mm.numel(v) !== 1) bad('scalar');
      return mm.values(v)[0];
    };
    if (name === 'integral') {
      const [a, b] = [number(main[1]), number(main[2])];
      const tol = { AbsTol: 1e-10, RelTol: 1e-6 };
      const NAMES = { AbsTol: 'AbsTol', RelTol: 'RelTol', AbsoluteTolerance: 'AbsTol', RelativeTolerance: 'RelTol' };
      if (args.length % 2 === 0) bad('optpairs');
      for (let k = 3; k < args.length; k += 2) {
        if (!isText(args[k])) bad('optpairs');
        const given = textOf(args[k]);
        const v = args[k + 1];
        if (!Object.prototype.hasOwnProperty.call(NAMES, given)) bad('optname', given);
        if (mm.isFn(v) || mm.isBox(v) || mm.isChar(v) || mm.isComplex(v) || mm.numel(v) !== 1 || !(mm.values(v)[0] >= 0 && mm.values(v)[0] < Infinity)) bad('optvalue', given);
        tol[NAMES[given]] = mm.values(v)[0];
      }
      return [integral((x) => { const y = call(x); return mm.isLogical(y) ? mm.toDouble(y) : y; }, a, b, tol.AbsTol, tol.RelTol, bad)];
    }
    const f = (x) => {
      const y = call(x);
      if (mm.isMat(y) && y.data.length === 1) return y.data[0];
      if (typeof y !== 'number') bad('fzeroval');
      return y;
    };
    const opts = optionsOf('optimset', args[name === 'fminsearch' ? 2 : 3], bad);
    if (opts.got.has('Display') && !(isText(opts.got.get('Display')) && ['off', 'none', 'notify'].includes(textOf(opts.got.get('Display'))))) bad('optdisplay');
    if (name === 'fminbnd') {
      const [a, b] = [number(main[1]), number(main[2])];
      if (!Number.isFinite(a) || !Number.isFinite(b) || a > b) bad('fminrange');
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

  A.solve = { FUNCTIONS, OUTPUTS, run, root3 };
})(globalThis.Alisti = globalThis.Alisti || {});
