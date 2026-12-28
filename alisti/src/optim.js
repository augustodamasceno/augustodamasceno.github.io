/*
  Alisti Optimization

  Copyright (c) 2026, Augusto Damasceno.
  All rights reserved.

  SPDX-License-Identifier: BSD-2-Clause
*/
/* More solvers, with MATLAB's call forms: integral2, ode15s, fsolve, lsqcurvefit, lsqnonneg, linprog and quadprog. Needs matrix.js, solve.js,
 * numeric.js and eigen.js. Tests: alisti/tests/optim.test.js and test_optim.py.
 *
 * - integral2: integral of solve.js inside itself, y first and then x.
 * - ode15s: the numerical differentiation formulas of orders 1 to 5, on backward differences, from L. F. Shampine and M. W. Reichelt,
 *   "The MATLAB ODE Suite" (1997). The matrix of derivatives comes from differences.
 * - fsolve and lsqcurvefit: Levenberg-Marquardt with the scaling of J. J. Moré (1978). Bounds hold back the variables that push on them.
 * - lsqnonneg: the active set method of C. L. Lawson and R. J. Hanson, "Solving Least Squares Problems" (1974), chapter 23.
 * - linprog: the simplex method with bounds on the variables, in two phases. R. G. Bland's rule stops it from going in circles.
 * - quadprog: an active set method for convex problems, on the directions that keep the active constraints. */
(function (A) {
  'use strict';
  const M = () => A.matrix;
  // [fewest, most] values, and the most outputs.
  const FUNCTIONS = { integral2: [5, 11], ode15s: [3, 4], fsolve: [2, 3], lsqcurvefit: [4, 7], lsqnonneg: [2, 3], linprog: [3, 8], quadprog: [2, 10] };
  const OUTPUTS = { integral2: 1, ode15s: 2, fsolve: 5, lsqcurvefit: 5, lsqnonneg: 6, linprog: 4, quadprog: 4 };
  const EPS = 2 ** -52;
  const ROOT_EPS = 2 ** -26;
  const MOST = 200; // rows of constraints, and variables of quadprog
  const positive = (x) => x > 0 && x < Infinity;
  const count = (x) => Number.isInteger(x) && x > 0;
  const dot = (x, y) => { let s = 0; for (let i = 0; i < x.length; i++) s += x[i] * y[i]; return s; };
  // The largest |x|. NaN when one is NaN.
  const largest = (x) => x.reduce((m, v) => (Number.isNaN(v) || Number.isNaN(m) ? NaN : Math.max(m, Math.abs(v))), 0);
  const column = (list) => M().tidy(new (M().Mat)(list.length, 1, Float64Array.from(list)));
  // t^(1/n) for t >= 0 with + - * / only.
  const root = (t, n) => {
    if (t === 0 || !Number.isFinite(t)) return t;
    const big = 2 ** n;
    let s = 1;
    let u = t;
    while (u >= big) { u /= big; s *= 2; }
    while (u < 1) { u *= big; s /= 2; }
    let r = 2;
    for (let i = 0; i < 20; i++) {
      let p = 1;
      for (let k = 1; k < n; k++) p *= r;
      r -= (r - u / p) / n;
    }
    return r * s;
  };

  // ----- ode15s -----
  const KAPPA = [0, -0.185, -1 / 9, -0.0823, -0.0415, 0];
  const GAMMA = [0];
  for (let k = 1; k < 7; k++) GAMMA.push(GAMMA[k - 1] + 1 / k);
  const ALPHA = KAPPA.map((v, k) => (1 - v) * GAMMA[k]);
  const ERROR = KAPPA.map((v, k) => v * GAMMA[k] + 1 / (k + 1));
  const MAX_STEPS = 100000;
  const ode15s = (F, ts, y0, o, bad) => {
    const { epsOf, lu, luSolve } = A.numeric;
    const n = y0.length;
    const [t0, tfinal] = [ts[0], ts[ts.length - 1]];
    const tdir = Math.sign(tfinal - t0);
    const { rtol, threshold, hmax, first, parts } = o;
    const weigh = (...ys) => threshold.map((v, i) => ys.reduce((m, y) => Math.max(m, Math.abs(y[i])), v));
    const norm = (v, w) => largest(v.map((x, i) => x / w[i]));
    // The derivatives of f by each value of y, by differences.
    const jacobian = (t, y, f) => {
      const cols = y.map((v, j) => {
        const moved = y.slice();
        moved[j] = v + ROOT_EPS * Math.max(Math.abs(v), threshold[j]) * (f[j] < 0 ? -1 : 1);
        const d = moved[j] - v;
        return F(t, moved).map((x, i) => (x - f[i]) / d);
      });
      return f.map((_, i) => cols.map((c) => c[i]));
    };
    let t = t0;
    let f = F(t, y0);
    let hmin = 16 * epsOf(t);
    let absh = Math.min(hmax, Math.abs(ts[1] - ts[0]));
    if (first) absh = Math.min(hmax, Math.max(hmin, first));
    else {
      const rh = (1.25 * norm(f, weigh(y0))) / Math.sqrt(rtol);
      if (absh * rh > 1) absh = 1 / rh;
      absh = Math.max(absh, hmin);
    }
    // D[j] is the backward difference of order j, for steps of the size absh.
    const D = [y0.slice(), f.map((v) => v * tdir * absh)];
    while (D.length < 8) D.push(new Array(n).fill(0));
    let k = 1;
    let same = 0;
    let J = jacobian(t, y0, f);
    let fresh = true;
    let factors = null;
    // The same polynomial with steps q times as long.
    const change = (q) => {
      const table = (r) => {
        const R = [new Array(k + 1).fill(1)];
        for (let i = 1; i <= k; i++) R.push(R[i - 1].map((v, j) => v * ((i - 1 - r * j) / i)));
        return R;
      };
      const [R, U] = [table(q), table(1)];
      const now = [];
      for (let j = 0; j <= k; j++) {
        const w = R.map((r) => dot(r, U.map((u) => u[j])));
        now.push(D[0].map((_, i) => { let s = 0; for (let m = 0; m <= k; m++) s += w[m] * D[m][i]; return s; }));
      }
      now.forEach((v, j) => { D[j] = v; });
      absh *= q;
      same = 0;
      factors = null;
    };
    const tout = [t];
    const yout = [y0.slice()];
    let next = 1;
    let done = false;
    const newton = rtol * Math.max((10 * EPS) / rtol, Math.min(0.03, Math.sqrt(rtol)));
    for (let steps = 1; !done; steps++) {
      if (steps > MAX_STEPS) bad('odesteps');
      hmin = 16 * epsOf(t);
      if (absh > hmax) change(hmax / absh);
      if (absh < hmin) change(hmin / absh);
      if (1.1 * absh >= Math.abs(tfinal - t)) {
        change(Math.abs(tfinal - t) / absh);
        done = true;
      }
      let tnew;
      let h;
      let d;
      let w;
      let err;
      let tried = false;
      for (;;) {
        tnew = done ? tfinal : t + tdir * absh;
        h = tnew - t;
        const c = h / ALPHA[k];
        const guess = D[0].map((_, i) => { let s = 0; for (let m = 0; m <= k; m++) s += D[m][i]; return s; });
        const psi = guess.map((_, i) => { let s = 0; for (let m = 1; m <= k; m++) s += GAMMA[m] * D[m][i]; return s / ALPHA[k]; });
        if (!factors) factors = lu(J.map((r, i) => r.map((v, j) => (i === j ? 1 : 0) - c * v)));
        // Newton's method for y = guess + d.
        w = weigh(guess, D[0]);
        d = new Array(n).fill(0);
        let y = guess;
        let ok = false;
        let last = null;
        for (let it = 0; it < 4; it++) {
          const g = F(tnew, y);
          const move = luSolve(factors, g.map((v, i) => [c * v - psi[i] - d[i]])).map((r) => r[0]);
          const size = norm(move, w);
          if (!Number.isFinite(size)) break;
          const rate = last === null ? null : size / last;
          if (rate !== null && rate >= 1) break;
          d = d.map((v, i) => v + move[i]);
          y = guess.map((v, i) => v + d[i]);
          if (size === 0 || (rate !== null && (rate / (1 - rate)) * size < newton)) { ok = true; break; }
          last = size;
        }
        if (!ok) {
          if (!fresh) {
            f = F(t, D[0]);
            J = jacobian(t, D[0], f);
            fresh = true;
            factors = null;
            continue;
          }
          if (absh <= hmin) bad(y.every(Number.isFinite) ? 'odetol' : 'odenan');
          change(Math.max(0.3, hmin / absh));
          done = false;
          continue;
        }
        w = weigh(y, D[0]);
        err = norm(d.map((v) => v * ERROR[k]), w);
        if (err <= rtol) break;
        if (absh <= hmin) bad('odetol');
        change(Math.max(tried ? 0.5 : Math.max(0.1, 0.8 * root(rtol / err, k + 1)), hmin / absh));
        tried = true;
        done = false;
      }
      D[k + 2] = d.map((v, i) => v - D[k + 1][i]);
      D[k + 1] = d;
      for (let j = k; j >= 0; j--) D[j] = D[j].map((v, i) => v + D[j + 1][i]);
      const before = t;
      t = tnew;
      fresh = false;
      const inside = (tq) => {
        const s = (tq - t) / h;
        let p = 1;
        let y = D[0];
        for (let j = 1; j <= k; j++) {
          p *= (s + j - 1) / j;
          const q = p;
          y = y.map((v, i) => v + D[j][i] * q);
        }
        return y;
      };
      if (ts.length === 2) {
        for (let j = 1; j < parts; j++) {
          const tq = before + (t - before) * (j / parts);
          tout.push(tq);
          yout.push(inside(tq));
        }
        tout.push(t);
        yout.push(D[0]);
      } else {
        while (next < ts.length && tdir * (t - ts[next]) >= 0) {
          tout.push(ts[next]);
          yout.push(ts[next] === t ? D[0] : inside(ts[next]));
          next += 1;
        }
      }
      if (yout.length * n > M().MAX) bad('big', '', M().MAX);
      same += 1;
      if (done || same < k + 1) continue;
      // The order whose next step is the longest.
      const lower = k > 1 ? root(rtol / norm(D[k].map((v) => v * ERROR[k - 1]), w), k) : 0;
      const equal = root(rtol / err, k + 1);
      const higher = k < 5 ? root(rtol / norm(D[k + 2].map((v) => v * ERROR[k + 1]), w), k + 2) : 0;
      const best = Math.max(lower, equal, higher);
      const order = best === equal ? k : best === lower ? k - 1 : k + 1;
      const q = Math.min(10, 0.8 * best);
      if (order === k && q > 0.9 && q < 1.2) continue;
      k = order;
      change(q);
    }
    return [tout, yout];
  };

  // ----- fsolve and lsqcurvefit -----
  // The x between lo and hi with the least sum of f(x)^2. Returns { x, r, J, flag, iter, calls }: flag 1 when no direction makes it
  // smaller, 2 when the steps are below tolx and f within goal, 0 when it ran out of turns.
  const least = (f, x0, lo, hi, o, bad) => {
    const n = x0.length;
    const inside = (x) => x.map((v, j) => Math.min(Math.max(v, lo[j]), hi[j]));
    let calls = 0;
    const F = (x) => { calls += 1; return f(x); };
    let x = inside(x0);
    let r = F(x);
    if (!r.every(Number.isFinite)) bad('fitstart');
    const m = r.length;
    const scale = new Array(n).fill(0);
    let lambda = 0.01;
    let flag = null;
    for (let iter = 0; ; iter++) {
      const cols = x.map((v, j) => {
        let h = ROOT_EPS * Math.max(1, Math.abs(v)) * (v < 0 ? -1 : 1);
        if (v + h > hi[j] || v + h < lo[j]) h = -h;
        const moved = x.slice();
        moved[j] = v + h;
        h = moved[j] - v;
        return F(moved).map((y, i) => (y - r[i]) / h);
      });
      const J = r.map((_, i) => cols.map((c) => c[i]));
      if (!cols.every((c) => c.every(Number.isFinite))) bad('fitnan');
      const out = (code) => ({ x, r, J, flag: code, iter, calls });
      if (flag !== null) return out(flag);
      const total = dot(r, r);
      const g = cols.map((c) => dot(c, r));
      const sizes = cols.map((c) => Math.sqrt(dot(c, c)));
      const free = [];
      for (let j = 0; j < n; j++) if (!((x[j] <= lo[j] && g[j] >= 0) || (x[j] >= hi[j] && g[j] <= 0))) free.push(j);
      if (free.every((j) => Math.abs(g[j]) <= 1e-9 * sizes[j] * Math.sqrt(total))) return out(1);
      if (iter >= o.turns || calls >= o.calls) return out(0);
      sizes.forEach((v, j) => { scale[j] = Math.max(scale[j], v); });
      for (;;) {
        const damp = Math.sqrt(lambda);
        const rows = [...J.map((row) => free.map((j) => row[j])), ...free.map((j, a) => free.map((_, b) => (a === b ? damp * (scale[j] || 1) : 0)))];
        const p = A.numeric.lstsq(rows, rows.map((_, i) => [i < m ? -r[i] : 0]));
        const to = x.slice();
        free.forEach((j, a) => { to[j] = x[j] + p[a][0]; });
        const xn = inside(to);
        const step = xn.map((v, j) => v - x[j]);
        const small = largest(step) <= o.tolx * Math.max(o.tolx, largest(x));
        const rn = F(xn);
        const now = dot(rn, rn);
        if (now < total) {
          const model = J.map((row, i) => r[i] + dot(row, step));
          const wanted = total - dot(model, model);
          const got = total - now;
          if (got > 0.75 * wanted) lambda = Math.max(lambda / 10, 1e-20);
          else if (got < 0.25 * wanted) lambda *= 4;
          x = xn;
          r = rn;
          if (small && largest(r) <= o.goal) flag = 2;
          break;
        }
        // No better point, however short the step.
        if (small || lambda > 1e30) return out(2);
        if (calls >= o.calls) return out(0);
        lambda *= 10;
      }
    }
  };

  // ----- linprog -----
  // The least c x with P x <= p, E x = e and lo <= x <= hi. Returns { flag, x, iter }: flag 1 when found, 0 when out of turns, -2 when
  // no x fits, -3 when there is no least value.
  const simplex = (c, P, p, E, e, lo, hi, turns) => {
    const { lu, luSolve } = A.numeric;
    const n = c.length;
    const m = P.length + E.length;
    if (lo.some((v, j) => v > hi[j])) return { flag: -2, iter: 0 };
    const rows = [...P, ...E];
    const b = [...p, ...e];
    // The columns: the variables, a slack for each row of P, and an artificial one where the start does not fit.
    const cols = c.map((_, j) => rows.map((r) => r[j]));
    const low = lo.slice();
    const high = hi.slice();
    const unit = (i, v) => rows.map((_, k) => (k === i ? v : 0));
    P.forEach((_, i) => { cols.push(unit(i, 1)); low.push(0); high.push(Infinity); });
    const at = low.map((v, j) => (v > -Infinity ? v : high[j] < Infinity ? high[j] : 0));
    const basis = [];
    const first = cols.length;
    rows.forEach((r, i) => {
      const left = b[i] - dot(r, at.slice(0, n));
      if (i < P.length && left >= 0) { basis.push(n + i); return; }
      basis.push(cols.length);
      cols.push(unit(i, left < 0 ? -1 : 1));
      low.push(0);
      high.push(Infinity);
      at.push(0);
    });
    let iter = 0;
    let stuck = 0;
    const solveBasis = () => {
      const B = rows.map((_, i) => basis.map((j) => cols[j][i]));
      const inBasis = new Set(basis);
      const left = b.map((v, i) => { let s = v; for (let j = 0; j < cols.length; j++) if (!inBasis.has(j) && at[j] !== 0) s -= cols[j][i] * at[j]; return [s]; });
      const f = lu(B);
      return { B, f, inBasis, xb: luSolve(f, left).map((r) => r[0]) };
    };
    const go = (cost) => {
      const top = largest(cost);
      for (;;) {
        const { B, f, inBasis, xb } = solveBasis();
        const y = luSolve(lu(basis.map((_, i) => B.map((r) => r[i]))), basis.map((j) => [cost[j]])).map((r) => r[0]);
        let enter = -1;
        let best = 0;
        let way = 0;
        for (let j = 0; j < cols.length; j++) {
          if (inBasis.has(j) || low[j] === high[j]) continue;
          const d = cost[j] - dot(y, cols[j]);
          const near = 1e-10 * (top + dot(y.map(Math.abs), cols[j].map(Math.abs)));
          const up = d < -near && at[j] < high[j];
          const down = d > near && at[j] > low[j];
          if (!up && !down) continue;
          if (Math.abs(d) > best) { best = Math.abs(d); enter = j; way = up ? 1 : -1; }
          if (stuck > 30) break; // Bland: the first one
        }
        if (enter < 0) return 1;
        if (iter >= turns) return 0;
        iter += 1;
        const w = luSolve(f, cols[enter].map((v) => [v])).map((r) => r[0]);
        const least_ = 1e-10 * largest(w);
        let t = high[enter] - low[enter];
        let leave = -1;
        w.forEach((v, i) => {
          if (Math.abs(v) <= least_) return;
          const goes = -way * v;
          const end = goes < 0 ? low[basis[i]] : high[basis[i]];
          if (!Number.isFinite(end)) return;
          const s = Math.max(0, (end - xb[i]) / goes);
          const tie = leave >= 0 && Math.abs(s - t) <= 1e-12 * (1 + t);
          if (tie ? (stuck > 30 ? basis[i] < basis[leave] : Math.abs(v) > Math.abs(w[leave])) : s < t) { t = tie ? Math.min(s, t) : s; leave = i; }
        });
        if (t === Infinity) return -3;
        stuck = t > 0 ? 0 : stuck + 1;
        if (leave < 0) { at[enter] = way > 0 ? high[enter] : low[enter]; continue; }
        const out = basis[leave];
        at[out] = -way * w[leave] < 0 ? low[out] : high[out];
        basis[leave] = enter;
      }
    };
    if (cols.length > first) {
      const flag = go(cols.map((_, j) => (j < first ? 0 : 1)));
      if (flag !== 1) return { flag: 0, iter };
      const { xb } = solveBasis();
      const over = basis.reduce((s, j, i) => (j < first ? s : s + Math.abs(xb[i])), 0);
      if (over > 1e-9 * (1 + largest(b))) return { flag: -2, iter };
      for (let j = first; j < cols.length; j++) high[j] = 0;
    }
    const flag = go(cols.map((_, j) => (j < n ? c[j] : 0)));
    if (flag === -3) return { flag, iter };
    const { xb } = solveBasis();
    const x = at.slice(0, n);
    basis.forEach((j, i) => { if (j < n) x[j] = Math.min(Math.max(xb[i], lo[j]), hi[j]); });
    return { flag, x, iter };
  };

  // ----- quadprog -----
  // The rows made orthonormal, one after the other. Those that depend on the ones before are left out: { Q, kept }.
  const orthonormal = (list) => {
    const Q = [];
    const kept = [];
    list.forEach((row, k) => {
      const v = clear(row, Q);
      const s = Math.sqrt(dot(v, v));
      if (s > 1e-10 * Math.sqrt(dot(row, row))) { Q.push(v.map((x) => x / s)); kept.push(k); }
    });
    return { Q, kept };
  };
  // v without its parts along Q, taken out twice.
  const clear = (v, Q) => {
    let u = v;
    for (let turn = 0; turn < 2; turn++) for (const q of Q) { const s = dot(u, q); u = u.map((x, i) => x - s * q[i]); }
    return u;
  };
  // Orthonormal directions that complete Q to the whole space.
  const across = (Q, n) => {
    const all = Q.slice();
    const left = Array.from({ length: n }, (_, i) => 1 - Q.reduce((s, q) => s + q[i] * q[i], 0));
    while (all.length < n) {
      let j = 0;
      left.forEach((v, i) => { if (v > left[j]) j = i; });
      const v = clear(left.map((_, i) => (i === j ? 1 : 0)), all);
      const s = Math.sqrt(dot(v, v));
      const q = v.map((x) => x / s);
      all.push(q);
      q.forEach((x, i) => { left[i] -= x * x; });
    }
    return all.slice(Q.length);
  };
  const quadratic = (H, f, P, p, E, e, lo, hi, turns) => {
    const n = f.length;
    const [values] = A.eigen.jacobiEig(H);
    const top = largest(values);
    if (values.some((v) => v < -1e-10 * top)) return { flag: -6, iter: 0 };
    const start = simplex(f.map(() => 0), P, p, E, e, lo, hi, turns);
    if (start.flag !== 1) return { flag: start.flag, iter: start.iter };
    let { x } = start;
    // Every inequality as a x <= b, with a of length 1.
    const rows = [];
    const ends = [];
    const add = (a, b) => { const s = Math.sqrt(dot(a, a)); if (s > 0) { rows.push(a.map((v) => v / s)); ends.push(b / s); } };
    const unit = (j, v) => f.map((_, i) => (i === j ? v : 0));
    P.forEach((a, i) => add(a, p[i]));
    lo.forEach((v, j) => { if (v > -Infinity) add(unit(j, -1), -v); });
    hi.forEach((v, j) => { if (v < Infinity) add(unit(j, 1), v); });
    const fixed = orthonormal(E).Q;
    let active = [];
    for (let iter = 0; ; iter++) {
      if (iter >= turns) return { flag: 0, x, iter };
      const g = H.map((r, i) => dot(r, x) + f[i]);
      const heavy = Math.max(largest(f), top * largest(x));
      const normals = [...fixed, ...active.map((i) => rows[i])];
      const { Q } = orthonormal(normals);
      const Z = across(Q, n);
      const HZ = Z.map((z) => H.map((r) => dot(r, z)));
      const [d, V] = Z.length ? A.eigen.jacobiEig(Z.map((z, a) => Z.map((_, b) => (a <= b ? dot(z, HZ[b]) : dot(Z[b], HZ[a]))))) : [[], []];
      const gz = Z.map((z) => dot(z, g));
      // Along each direction: the step to its lowest point, or a ray when the function goes down with no end.
      let ray = false;
      const u = d.map((_, k) => gz.reduce((s, v, a) => s + v * V[a][k], 0));
      // A direction is flat only when its curvature is at the size of the rounding of H: a small curvature that is
      // real has a lowest point, far away.
      const flat = d.map((v) => v <= 4 * n * EPS * top);
      if (u.some((v, k) => flat[k] && Math.abs(v) > 1e-9 * heavy)) ray = true;
      const along = u.map((v, k) => (ray ? (flat[k] && Math.abs(v) > 1e-9 * heavy ? -v : 0) : flat[k] ? 0 : -v / d[k]));
      const step = f.map((_, i) => Z.reduce((s, z, a) => s + z[i] * dot(V[a], along), 0));
      if (!ray && largest(step) <= 1e-11 * Math.max(largest(x), top > 0 ? heavy / top : 0)) {
        // The forces of the active constraints. One that pulls is let go.
        if (!active.length) return { flag: 1, x, iter };
        const force = A.numeric.lstsq(f.map((_, i) => normals.map((r) => r[i])), g.map((v) => [-v])).map((r) => r[0]).slice(fixed.length);
        let worst = -1;
        force.forEach((v, k) => { if (v < -1e-9 * heavy && (worst < 0 || (iter < 20 * (n + rows.length) && v < force[worst]))) worst = k; });
        if (worst < 0) return { flag: 1, x, iter };
        active = active.filter((_, k) => k !== worst);
        continue;
      }
      let t = ray ? Infinity : 1;
      let hit = -1;
      const long = Math.sqrt(dot(step, step));
      rows.forEach((a, i) => {
        if (active.includes(i)) return;
        const s = dot(a, step);
        if (s <= 1e-11 * long) return;
        const q = Math.max(0, (ends[i] - dot(a, x)) / s);
        if (q < t) { t = q; hit = i; }
      });
      if (t === Infinity) return { flag: -3, iter };
      const q = t;
      x = x.map((v, i) => Math.min(Math.max(v + q * step[i], lo[i]), hi[i]));
      if (hit >= 0) active.push(hit);
    }
  };

  // ----- The calls -----
  // The x >= 0 with the least |C x - d|, both as Mats. The free variables solve a least squares problem of their own, and the others
  // are 0. A variable becomes free when more of it makes the sum smaller, the one with the largest slope first.
  const nonnegative = (C, d, tol) => {
    const mm = M();
    const { lstsq, lu, luSolve, rankOf } = A.numeric;
    const n = C.cols;
    const m = C.rows;
    const free = new Array(n).fill(false);
    let x = new Array(n).fill(0);
    // d - C x, and its product with each column of C.
    const turned = new mm.Mat(n, m, Float64Array.from({ length: n * m }, (_, k) => C.data[(k % m) * n + Math.floor(k / m)]));
    const residual = () => { const p = mm.values(mm.matmul(C, new mm.Mat(n, 1, Float64Array.from(x)))); return Array.from(d.data, (t, i) => t - p[i]); };
    const slopes = (r) => Array.from(mm.values(mm.matmul(turned, new mm.Mat(m, 1, Float64Array.from(r)))));
    // The least squares answer for the free variables, 0 for the others, or null when their columns are dependent.
    const solve = () => {
      const at = free.flatMap((f, j) => (f ? [j] : []));
      const rows = Array.from({ length: m }, (_, i) => at.map((j) => C.data[i * n + j]));
      const b = Array.from(d.data, (t) => [t]);
      let z = lstsq(rows, b);
      if (rankOf() < at.length) return null;
      if (at.length === m && rows.every((r) => r.every(Number.isFinite))) z = luSolve(lu(rows), b);
      const all = new Array(n).fill(0);
      at.forEach((j, k) => { all[j] = z[k][0]; });
      return all;
    };
    let r = residual();
    let w = slopes(r);
    let steps = 0;
    let left = 3 * n;
    let out = new Set();
    while (free.filter(Boolean).length < m) {
      let t = -1;
      for (let j = 0; j < n; j++) if (!free[j] && !out.has(j) && w[j] > tol && (t < 0 || w[j] > w[t])) t = j;
      if (t < 0) break;
      free[t] = true;
      let z = solve();
      if (!z || z[t] <= 0) {
        // Rounding made the slope: this variable cannot help from here.
        free[t] = false;
        out.add(t);
        continue;
      }
      out = new Set();
      steps += 1;
      while (z.some((v, j) => free[j] && v <= 0)) {
        if (!left) { r = residual(); return { x, r, w: slopes(r), steps, flag: 0 }; }
        left -= 1;
        // As far toward z as every variable stays at 0 or more. The one that stops it goes back to 0.
        let part = Infinity;
        let stop = -1;
        z.forEach((v, j) => { if (free[j] && v <= 0 && x[j] / (x[j] - v) < part) { part = x[j] / (x[j] - v); stop = j; } });
        x = x.map((v, j) => (j === stop || !free[j] ? 0 : v + part * (z[j] - v)));
        x.forEach((v, j) => { if (v <= 0) { free[j] = false; x[j] = 0; } });
        z = solve();
      }
      x = z;
      r = residual();
      w = slopes(r);
    }
    return { x, r, w, steps, flag: 1 };
  };

  const run = (name, args, n, bad, caller) => {
    const mm = M();
    const { reals, isText, textOf, optionsOf, integral } = A.solve;
    const none = (v) => v === undefined || (mm.isMat(v) && !mm.isChar(v) && mm.numel(v) === 0);
    const one = (v) => new mm.Struct(1, 1, Object.keys(v), [Object.values(v).map((x) => (typeof x === 'string' ? mm.text(x) : x))]);
    // A real array.
    const numbers = (v) => {
      if (mm.isFn(v)) bad('fnop');
      if (mm.isCell(v)) bad('cellop');
      if (mm.isStruct(v)) bad('structop');
      if (mm.isStr(v)) bad('strop');
      if (mm.isChar(v)) bad('text');
      if (mm.isComplex(v)) bad('realonly');
      return v;
    };
    const single = (v) => { if (mm.numel(numbers(v)) !== 1) bad('scalar'); return mm.values(v)[0]; };
    const handle = (v) => { if (!mm.isFn(v)) bad('fnarg'); return caller(v, true); };
    // The values of what a handle gave, which must be numbers.
    const given = (v) => { if ((typeof v !== 'number' && !mm.isMat(v)) || mm.isChar(v)) bad('odeout'); return v; };
    const settings = (v) => {
      const opts = optionsOf('optimset', v, bad);
      if (opts.got.has('Display') && !(isText(opts.got.get('Display')) && ['off', 'none', 'notify'].includes(textOf(opts.got.get('Display'))))) bad('optdisplay');
      return opts;
    };

    if (name === 'integral2') {
      const f = handle(args[0]);
      const [a, b] = [single(args[1]), single(args[2])];
      const sides = [args[3], args[4]].map((v) => (mm.isFn(v) ? caller(v, true) : single(v)));
      const tol = { AbsTol: 1e-10, RelTol: 1e-6 };
      if (args.length % 2 === 0) bad('optpairs');
      for (let k = 5; k < args.length; k += 2) {
        if (!isText(args[k])) bad('optpairs');
        const key = textOf(args[k]);
        const v = args[k + 1];
        if (key === 'Method') {
          if (!isText(v) || !['auto', 'tiled', 'iterated'].includes(textOf(v))) bad('optvalue', key);
          continue;
        }
        if (!(key in tol)) bad('optname', key);
        if (mm.isFn(v) || mm.isBox(v) || mm.isChar(v) || mm.isStr(v) || mm.isComplex(v) || mm.numel(v) !== 1 || !(mm.values(v)[0] >= 0 && mm.values(v)[0] < Infinity)) bad('optvalue', key);
        tol[key] = mm.values(v)[0];
      }
      const row = (list) => mm.tidy(new mm.Mat(1, list.length, Float64Array.from(list)));
      let near = null;
      const same = (v, size, code) => {
        // The function gives double or single values, as in MATLAB. One of class single makes the result single.
        if (code === 'integral2size' && (mm.isLogical(v) || (mm.isTyped(v) && v.kind !== 'single'))) bad('integralclass');
        if (code === 'integral2size' && mm.isTyped(v)) { near = 'single'; v = mm.toDouble(v); }
        if (mm.isStr(v) || mm.isChar(v) || (typeof v !== 'number' && !mm.isMat(v)) || mm.shape(v).join() !== '1,' + size) bad(code);
        return mm.values(v);
      };
      const lines = (xs) => {
        const [lows, highs] = sides.map((v) => (typeof v === 'number' ? xs.map(() => v) : same(v(row(xs)), xs.length, 'integral2side')));
        const data = xs.map((x, k) => integral((ys) => ({ size: 1, data: same(f(row(ys.map(() => x)), row(ys)), ys.length, 'integral2size') }),
          lows[k], highs[k], tol.AbsTol / 10, tol.RelTol / 10, [], bad)[0]);
        return { size: 1, data };
      };
      const [q] = integral(lines, a, b, tol.AbsTol, tol.RelTol, [], bad);
      return [near ? A.types.convert(q, near) : q];
    }

    if (name === 'ode15s') {
      if (n < 2) bad('stiffout');
      const f = handle(args[0]);
      const ts = reals(numbers(args[1]));
      const y0 = reals(numbers(args[2]));
      const opts = optionsOf('odeset', args[3], bad);
      if (ts.length < 2 || !ts.every(Number.isFinite) || ts[0] === ts[ts.length - 1]) bad('tspan');
      const tdir = Math.sign(ts[ts.length - 1] - ts[0]);
      if (!ts.every((t, i) => !i || tdir * (t - ts[i - 1]) > 0)) bad('tspan');
      if (!y0.length) bad('y0');
      const rtol = opts.get('RelTol', 1e-3, (x) => positive(x) && x >= 100 * EPS);
      const atol = opts.got.has('AbsTol') ? opts.numbers('AbsTol') : [1e-6];
      if ((atol.length !== 1 && atol.length !== y0.length) || !atol.every(positive)) bad('optvalue', 'AbsTol');
      const span = Math.abs(ts[ts.length - 1] - ts[0]);
      const o = { rtol, threshold: y0.map((_, i) => atol[atol.length === 1 ? 0 : i] / rtol), hmax: Math.min(span, opts.get('MaxStep', 0.1 * span, positive)),
        first: opts.get('InitialStep', 0, positive), parts: opts.get('Refine', 1, (x) => count(x) && x <= 1000) };
      const F = (t, y) => {
        const v = given(f(t, column(y)));
        if (mm.numel(v) !== y0.length || (mm.isMat(v) && v.cols !== 1)) bad('odeout');
        return Array.from(mm.values(v));
      };
      const [tout, yout] = ode15s(F, ts, y0, o, bad);
      return [column(tout), mm.tidy(new mm.Mat(yout.length, y0.length, Float64Array.from(yout.flat())))];
    }

    if (name === 'fsolve' || name === 'lsqcurvefit') {
      const f = handle(args[0]);
      const fit = name === 'lsqcurvefit';
      const x0 = reals(numbers(args[1]));
      if (!x0.length || !x0.every(Number.isFinite)) bad('fminstart');
      const [r, c] = mm.shape(args[1]);
      const shaped = (x) => mm.tidy(new mm.Mat(r, c, Float64Array.from({ length: r * c }, (_, k) => x[(k % c) * r + Math.floor(k / c)])));
      const limit = (v, usual) => {
        if (none(v)) return x0.map(() => usual);
        const list = reals(numbers(v));
        if (list.length !== x0.length || list.some(Number.isNaN)) bad('lpbounds');
        return list;
      };
      const [lo, hi] = fit ? [limit(args[4], -Infinity), limit(args[5], Infinity)] : [x0.map(() => -Infinity), x0.map(() => Infinity)];
      if (lo.some((v, j) => v > hi[j])) bad('lpbounds');
      const want = fit ? reals(numbers(args[3])) : null;
      if (fit) numbers(args[2]);
      let shape = null;
      const F = (x) => {
        const v = fit ? f(shaped(x), args[2]) : f(shaped(x));
        if (mm.isStr(v) || mm.isChar(v) || (typeof v !== 'number' && !mm.isMat(v)) || !mm.numel(v)) bad(fit ? 'fitsize' : 'fsolveout');
        const now = mm.shape(v);
        if (!shape) shape = now;
        if (now.join() !== shape.join() || (fit && now.join() !== mm.shape(args[3]).join())) bad(fit ? 'fitsize' : 'fsolveout');
        const list = reals(v);
        return fit ? list.map((y, i) => y - want[i]) : list;
      };
      const opts = settings(args[fit ? 6 : 2]);
      const tolf = opts.get('TolFun', 1e-6, positive);
      const got = least(F, x0, lo, hi, { goal: fit ? Infinity : tolf, tolx: opts.get('TolX', 1e-6, positive), turns: opts.get('MaxIter', 400, count), calls: opts.get('MaxFunEvals', 100 * x0.length * 10, count) }, bad);
      const box = (list) => mm.tidy(new mm.Mat(shape[0], shape[1], Float64Array.from({ length: list.length }, (_, k) => list[(k % shape[1]) * shape[0] + Math.floor(k / shape[1])])));
      // Nothing below the rounding of f can be asked: a few eps of the terms that add up to it.
      const floor = largest(got.J.map((row) => dot(row.map(Math.abs), got.x.map(Math.abs))));
      const solved = largest(got.r) <= Math.max(tolf, 16 * EPS * floor);
      const flag = fit ? got.flag : solved ? 1 : got.flag === 0 ? 0 : -2;
      const message = flag === 0 ? 'Stopped at MaxIter or MaxFunEvals, before the tolerance was met.'
        : fit ? 'Found a minimum within the tolerance.' : flag > 0 ? 'Found a root within the tolerance.' : 'Stopped at a point that is not a root.';
      const report = one({ iterations: got.iter, funcCount: got.calls, algorithm: 'levenberg-marquardt', message });
      if (fit) return [shaped(got.x), dot(got.r, got.r), box(got.r), flag, report].slice(0, n);
      return [shaped(got.x), box(got.r), flag, report, mm.tidy(new mm.Mat(got.r.length, x0.length, Float64Array.from(got.J.flat())))].slice(0, n);
    }

    if (name === 'lsqnonneg') {
      const [C, d] = args.slice(0, 2).map((v) => (typeof numbers(v) === 'number' ? new mm.Mat(1, 1, Float64Array.of(v)) : v));
      if (C.rows !== d.rows || (d.cols !== 1 && d.data.length + d.rows)) bad('lsqsizes');
      let sum = 0;
      for (let j = 0; j < C.cols; j++) { let s = 0; for (let i = 0; i < C.rows; i++) s += Math.abs(C.data[i * C.cols + j]); if (!(s <= sum)) sum = s; }
      let tol = 10 * EPS * sum * Math.max(C.rows, C.cols);
      // Any other value than a struct changes nothing, as in MATLAB R2026b.
      const at = mm.isStruct(args[2]) && args[2].list.length === 1 ? args[2].fields.indexOf('TolX') : -1;
      if (at >= 0) tol = optionsOf('optimset', new mm.Struct(1, 1, ['TolX'], [[args[2].list[0][at]]]), bad).get('TolX', tol, positive);
      if (!d.data.length) {
        const r = mm.tidy(new mm.Mat(0, d.cols));
        const square = (v) => (mm.isMat(v) ? mm.tidy(mm.matmul(mm.transpose(v), v)) : v * v);
        return [column(new Array(C.cols).fill(0)), square(r), r, 1, one({ iterations: 0, algorithm: 'active-set', message: 'Found the minimum.' }),
          mm.tidy(new mm.Mat(C.cols, d.cols))].slice(0, n);
      }
      const got = nonnegative(C, d, tol);
      const message = got.flag ? 'Found the minimum.' : 'Stopped before the tolerance was met.';
      const [r, side] = [got.r, new mm.Mat(1, got.r.length, Float64Array.from(got.r))];
      return [column(got.x), mm.matmul(side, new mm.Mat(r.length, 1, side.data)), column(r), got.flag, one({ iterations: got.steps, algorithm: 'active-set', message }),
        column(got.w)].slice(0, n);
    }

    // linprog(f, A, b, Aeq, beq, lb, ub, options) and quadprog(H, f, A, b, Aeq, beq, lb, ub, x0, options).
    const quad = name === 'quadprog';
    const rest = quad ? args.slice(2) : args.slice(1);
    const finite = (v) => { if (!Array.from(mm.values(numbers(v))).every(Number.isFinite)) bad('finite'); return v; };
    const rowsOf = (v) => { const [r, c] = mm.shape(v); const x = mm.values(v); return Array.from({ length: r }, (_, i) => Array.from(x.slice(i * c, (i + 1) * c))); };
    const H = quad ? rowsOf(finite(args[0])) : null;
    if (quad && (!H.length || H[0].length !== H.length)) bad('quadsquare');
    const cost = quad && none(args[1]) ? H.map(() => 0) : reals(finite(quad ? args[1] : args[0]));
    if (!cost.length || (quad && cost.length !== H.length)) bad('lpsizes');
    const size = cost.length;
    const pairOf = (v, b) => {
      if (none(v) && none(b)) {
        // MATLAB counts the rows of an empty A, and quadprog its columns too: zeros(1, 0) has one row, and b has no value.
        const [rows, cols] = v === undefined ? [0, 0] : mm.shape(v);
        if (rows || (quad && cols && cols !== size)) bad('lpsizes');
        return [[], []];
      }
      if (v === undefined || b === undefined) bad('lpsizes');
      const list = rowsOf(finite(v));
      const ends = reals(finite(b));
      if (!list.length || list[0].length !== size || ends.length !== list.length) bad('lpsizes');
      return [list, ends];
    };
    const [P, p] = pairOf(rest[0], rest[1]);
    const [E, e] = pairOf(rest[2], rest[3]);
    if (P.length + E.length > MOST || (quad && size > MOST)) bad('lpbig', name, MOST);
    const limit = (v, usual) => {
      if (none(v)) return cost.map(() => usual);
      const list = reals(numbers(v));
      if (list.length !== size || list.some((x) => Number.isNaN(x) || x === -usual)) bad('lpbounds');
      return list;
    };
    const lo = limit(rest[4], -Infinity);
    const hi = limit(rest[5], Infinity);
    if (quad && !none(rest[6]) && mm.numel(numbers(rest[6])) !== size) bad('lpsizes');
    const opts = settings(rest[quad ? 7 : 6]);
    const turns = opts.get('MaxIter', 100 * (size + P.length + E.length) + 1000, count);
    let got;
    if (quad) {
      const even = H.map((r, i) => r.map((v, j) => (v + H[j][i]) / 2));
      got = quadratic(even, cost, P, p, E, e, lo, hi, turns);
      if (got.x) got.value = 0.5 * dot(got.x, even.map((r) => dot(r, got.x))) + dot(cost, got.x);
    } else {
      got = simplex(cost, P, p, E, e, lo, hi, turns);
      if (got.x) got.value = dot(cost, got.x);
    }
    const message = { 1: 'Found the minimum.', 0: 'Stopped at MaxIter.', [-2]: 'No point meets all the constraints.', [-3]: 'The value goes down with no end.', [-6]: 'The problem is not convex.' }[got.flag];
    const report = one({ iterations: got.iter, algorithm: quad ? 'active-set' : 'simplex', message });
    return [got.x ? column(got.x) : mm.empty(), got.x ? got.value : mm.empty(), got.flag, report].slice(0, n);
  };

  A.optim = { FUNCTIONS, OUTPUTS, run };
})(globalThis.Alisti = globalThis.Alisti || {});
