/*
  Alisti Numeric

  Copyright (c) 2026, Augusto Damasceno.
  All rights reserved.

  SPDX-License-Identifier: BSD-2-Clause
*/
/* Numerical methods, with MATLAB's names and call forms: polyval, polyfit, interp1, conv, conv2, filter, det, inv, A\b,
 * A/B, norm, fzero and ode45. Needs matrix.js and complex.js. Tests: alisti/tests/numeric.test.js and
 * test_numeric.py.
 *
 * polyval and interp1 give numpy.polyval's and numpy.interp's doubles, bit for bit. NumPy sends the others to BLAS
 * or LAPACK, whose last bits change from one machine to another, or has none (filter, fzero, ode45). For those Alisti
 * runs one fixed algorithm, written step by step, so a run gives the same bits everywhere:
 * - conv and conv2: each value is a Dot2 dot product (matrix.js), within 1 ULP of the exact value.
 * - filter: direct form II transposed, the order of operations of scipy.signal.lfilter.
 * - det, inv, A\b: LU with partial pivoting (LAPACK's dgetf2 without blocks). polyfit and A\b with more rows than
 *   columns: Householder QR, least squares. Complex matrices take the same steps on complex values, with plain
 *   products and Smith's quotients (complex.js).
 * - fzero: MATLAB's fzero, a search for a sign change, then Brent's method.
 * - ode45: MATLAB's ode45, Dormand-Prince 5(4) with its step control and 4 output points a step.
 * test_numeric.py runs the same steps in Python with NumPy doubles and checks each result against the exact value. */
(function (A) {
  'use strict';
  const M = () => A.matrix;
  // The values of v, in MATLAB's order: down the columns.
  const colValues = (v) => {
    const mm = M();
    if (!mm.isMat(v)) return [v];
    const out = [];
    for (let j = 0; j < v.cols; j++) for (let i = 0; i < v.rows; i++) out.push(v.data[i * v.cols + j]);
    return out;
  };
  const isVec = (v) => !M().isMat(v) || v.rows === 1 || v.cols === 1;
  const isCol = (v) => M().isMat(v) && v.cols === 1 && v.rows > 1;
  const row = (list) => M().tidy(new (M().Mat)(1, list.length, Float64Array.from(list)));
  const col = (list) => M().tidy(new (M().Mat)(list.length, 1, Float64Array.from(list)));
  // A row-major copy of a matrix as rows of numbers.
  const rowsOf = (v) => {
    const mm = M();
    if (!mm.isMat(v)) return [[v]];
    return Array.from({ length: v.rows }, (_, i) => Array.from(v.data.subarray(i * v.cols, (i + 1) * v.cols)));
  };
  const fromRows = (rows, r = rows.length, c = r ? rows[0].length : 0) => {
    const mm = M();
    const data = new Float64Array(r * c);
    rows.forEach((x, i) => data.set(x, i * c));
    return mm.tidy(new mm.Mat(r, c, data));
  };
  const shapeOf = (v) => (M().isMat(v) ? [v.rows, v.cols] : [1, 1]);
  // v with each value through f, in memory order, as NumPy keeps it.
  // A sum as numpy.sum of a vector: pairwise, from 0.
  const sumPairwise = (xs) => 0 + A.data.pairwise(Float64Array.from(xs), 0, xs.length, 1);
  const each = (v, f) => {
    const mm = M();
    if (!mm.isMat(v)) return f(v);
    return mm.tidy(new mm.Mat(v.rows, v.cols, v.data.map(f)));
  };

  // ----- polyval: numpy.polyval, y = y * x + p(k) from y = 0 -----
  const polyval = (p, x, fail) => {
    if (!isVec(p)) fail('vector', 'polyval');
    if (M().isComplex(p) || M().isComplex(x)) return cpolyval(p, x);
    const ps = colValues(p);
    return each(x, (xv) => {
      let y = 0;
      for (const pv of ps) y = y * xv + pv;
      return y;
    });
  };

  // ----- interp1: numpy.interp, with NaN outside, as MATLAB -----
  // The index j with xs[j] <= x < xs[j + 1], -1 below, n above; n - 1 at the last point.
  const search = (xs, x) => {
    const n = xs.length;
    if (x < xs[0]) return -1;
    if (x > xs[n - 1]) return n;
    let lo = 0;
    let hi = n - 1;
    while (hi - lo > 1) {
      const mid = (lo + hi) >> 1;
      if (xs[mid] <= x) lo = mid;
      else hi = mid;
    }
    return x === xs[n - 1] ? n - 1 : lo;
  };
  const interp1 = (x, v, xq, method, fail) => {
    if (method !== undefined && method !== 'linear') fail('method', method);
    if (M().isComplex(x) || M().isComplex(xq)) fail('complex', 'interp1');
    if (!isVec(x) || !isVec(v)) fail('vector', 'interp1');
    const xs0 = colValues(x);
    const vs0 = colValues(v);
    if (xs0.length !== vs0.length) fail('interplen', 'interp1');
    if (xs0.length < 2) fail('interpfew', 'interp1');
    if (xs0.some(Number.isNaN)) fail('interpx', 'interp1');
    // MATLAB sorts the sample points, keeping each value with its point.
    const order = xs0.map((_, i) => i).sort((a, b) => xs0[a] - xs0[b] || a - b);
    const xs = order.map((i) => xs0[i]);
    const fs = order.map((i) => vs0[i]);
    for (let i = 1; i < xs.length; i++) if (!(xs[i] > xs[i - 1])) fail('interpx', 'interp1');
    const n = xs.length;
    if (M().isComplex(v)) return cinterp(xs, order.map((i) => ccolValues(v)[i]), xq);
    const slope = (j) => (fs[j + 1] - fs[j]) / (xs[j + 1] - xs[j]);
    const at = (xv) => {
      if (Number.isNaN(xv)) return xv;
      const j = search(xs, xv);
      if (j === -1 || j === n) return NaN;
      if (j === n - 1) return fs[j];
      if (xs[j] === xv) return fs[j];
      const s = slope(j);
      let r = s * (xv - xs[j]) + fs[j];
      if (Number.isNaN(r)) {
        r = s * (xv - xs[j + 1]) + fs[j + 1];
        if (Number.isNaN(r) && fs[j] === fs[j + 1]) r = fs[j];
      }
      return r;
    };
    return each(xq, at);
  };

  // ----- conv2: each value a Dot2 dot product, as conv -----
  // conv2(A, B) is the full 2-D convolution, (ma + mb - 1) × (na + nb - 1): value (i, j), from 0, is the sum of
  // A(p, q) B(i - p, j - q) over every p and q where both exist, p then q in order. 'same' keeps the middle part the
  // size of A, from row floor(mb / 2) and column floor(nb / 2) of the full one, as MATLAB; 'valid' the part where B
  // fits inside A, max(ma - mb + 1, 0) × max(na - nb + 1, 0). An empty A or B gives 0×0.
  const conv2 = (a, b, shape, fail) => {
    const mm = M();
    if (shape !== 'full' && shape !== 'same' && shape !== 'valid') fail('convshape', 'conv2');
    const grid = (v) => (mm.isMat(v) ? v : new mm.Mat(1, 1, Float64Array.of(v)));
    const x = grid(a);
    const y = grid(b);
    const [ma, na, mb, nb] = [x.rows, x.cols, y.rows, y.cols];
    if (!ma || !na || !mb || !nb) return new mm.Mat(0, 0);
    let [r0, c0, rows, cols] = [0, 0, ma + mb - 1, na + nb - 1];
    if (shape === 'same') [r0, c0, rows, cols] = [Math.floor(mb / 2), Math.floor(nb / 2), ma, na];
    if (shape === 'valid') [r0, c0, rows, cols] = [mb - 1, nb - 1, Math.max(ma - mb + 1, 0), Math.max(na - nb + 1, 0)];
    if (rows * cols > mm.MAX || ma * na * mb * nb > mm.WORK) fail('big', 'conv2', mm.MAX);
    const out = new Float64Array(rows * cols);
    for (let i = 0; i < rows; i++) {
      for (let j = 0; j < cols; j++) {
        const [I, J] = [i + r0, j + c0];
        const xs = [];
        const ys = [];
        for (let p = Math.max(0, I - mb + 1); p <= Math.min(I, ma - 1); p++) {
          for (let q = Math.max(0, J - nb + 1); q <= Math.min(J, na - 1); q++) {
            xs.push(x.data[p * na + q]);
            ys.push(y.data[(I - p) * nb + (J - q)]);
          }
        }
        out[i * cols + j] = mm.dot2(xs, ys);
      }
    }
    return mm.tidy(new mm.Mat(rows, cols, out));
  };

  // ----- conv: each value a Dot2 dot product -----
  const conv = (u, v, fail) => {
    const mm = M();
    if (!isVec(u) || !isVec(v)) fail('vector', 'conv');
    const a = colValues(u);
    const b = colValues(v);
    if (!a.length || !b.length) return new mm.Mat(isCol(u) && isCol(v) ? 0 : 1, 0);
    if (mm.isComplex(u) || mm.isComplex(v)) return cconv(ccolValues(u), ccolValues(v), isCol(u) && isCol(v));
    const out = [];
    for (let k = 0; k < a.length + b.length - 1; k++) {
      const xs = [];
      const ys = [];
      for (let i = Math.max(0, k - b.length + 1); i <= Math.min(k, a.length - 1); i++) { xs.push(a[i]); ys.push(b[k - i]); }
      out.push(mm.dot2(xs, ys));
    }
    // A row, unless both are columns, as MATLAB since R2026a.
    return isCol(u) && isCol(v) ? col(out) : row(out);
  };

  // ----- filter: direct form II transposed, as scipy.signal.lfilter -----
  const filter = (b, a, x, fail) => {
    const mm = M();
    if (!isVec(b) || !isVec(a)) fail('vector', 'filter');
    if (mm.isComplex(b) || mm.isComplex(a) || mm.isComplex(x)) return cfilter(b, a, x, fail);
    let bs = colValues(b);
    let as = colValues(a);
    if (!bs.length || !as.length) fail('filterab', 'filter');
    if (as[0] === 0) fail('filtera0', 'filter');
    const n = Math.max(bs.length, as.length);
    while (bs.length < n) bs.push(0);
    while (as.length < n) as.push(0);
    if (as[0] !== 1) {
      const a0 = as[0];
      bs = bs.map((t) => t / a0);
      as = as.map((t) => t / a0);
    }
    const run = (xs) => {
      const z = new Array(n).fill(0);
      return xs.map((xn) => {
        if (n === 1) return xn * bs[0];
        const yn = z[0] + bs[0] * xn;
        for (let k = 0; k < n - 2; k++) z[k] = z[k + 1] + xn * bs[k + 1] - yn * as[k + 1];
        z[n - 2] = xn * bs[n - 1] - yn * as[n - 1];
        return yn;
      });
    };
    // A vector as it is; a matrix column by column, as MATLAB.
    if (isVec(x)) return each(x, ((ys) => { let i = 0; return () => ys[i++]; })(run(colValues(x))));
    const out = new mm.Mat(x.rows, x.cols);
    for (let j = 0; j < x.cols; j++) {
      const ys = run(Array.from({ length: x.rows }, (_, i) => x.data[i * x.cols + j]));
      ys.forEach((y, i) => { out.data[i * x.cols + j] = y; });
    }
    return out;
  };

  // ----- LU with partial pivoting, as LAPACK's dgetf2 without blocks -----
  // { lu, piv, sign }: lu holds L below the diagonal (1 on it) and U on and above it, row by row. rows may be m × n;
  // det, inv and A \ b pass square ones, lu (linalg.js) any.
  const lu = (rows) => {
    const m = rows.length;
    const n = m ? rows[0].length : 0;
    const a = rows.map((r) => r.slice());
    const piv = [...Array(m).keys()];
    let sign = 1;
    for (let k = 0; k < Math.min(m, n); k++) {
      // The first row with the largest |value| in column k.
      let p = k;
      for (let i = k + 1; i < m; i++) if (Math.abs(a[i][k]) > Math.abs(a[p][k])) p = i;
      if (p !== k) {
        [a[p], a[k]] = [a[k], a[p]];
        [piv[p], piv[k]] = [piv[k], piv[p]];
        sign = -sign;
      }
      const d = a[k][k];
      if (d === 0) continue;
      for (let i = k + 1; i < m; i++) {
        const l = a[i][k] / d;
        a[i][k] = l;
        for (let j = k + 1; j < n; j++) a[i][j] -= l * a[k][j];
      }
    }
    return { lu: a, piv, sign };
  };
  // x with L U x = P b, for each column of b (rows of numbers).
  const luSolve = ({ lu: a, piv }, b) => {
    const n = a.length;
    const m = b[0] ? b[0].length : 0;
    const x = piv.map((p) => b[p].slice());
    for (let c = 0; c < m; c++) {
      for (let i = 0; i < n; i++) for (let k = 0; k < i; k++) x[i][c] -= a[i][k] * x[k][c];
      for (let i = n - 1; i >= 0; i--) {
        for (let k = i + 1; k < n; k++) x[i][c] -= a[i][k] * x[k][c];
        x[i][c] /= a[i][i];
      }
    }
    return x;
  };
  const square = (v, name, fail) => {
    const [r, c] = shapeOf(v);
    if (r !== c) fail('square', name);
    return rowsOf(v);
  };
  // det: the product of U's diagonal, in order, with the sign of the row swaps. det([]) is 1, as MATLAB.
  const det = (v, fail) => {
    const rows = square(v, 'det', fail);
    if (!rows.length || !M().isMat(v)) return M().isMat(v) ? 1 : v;
    if (M().isComplex(v)) {
      const f = clu(crowsOf(v));
      let d = [f.sign, 0];
      for (let i = 0; i < rows.length; i++) d = cmul(d, f.lu[i][i]);
      return fromCRows([[d]]);
    }
    const f = lu(rows);
    let d = f.sign;
    for (let i = 0; i < rows.length; i++) d *= f.lu[i][i];
    return d;
  };
  const identity = (n) => Array.from({ length: n }, (_, i) => Array.from({ length: n }, (_, j) => (i === j ? 1 : 0)));
  const inv = (v, fail) => {
    const rows = square(v, 'inv', fail);
    if (!M().isMat(v)) return 1 / v;
    if (!rows.length) return new (M().Mat)(0, 0);
    if (M().isComplex(v)) {
      const eye = identity(rows.length).map((r) => r.map((t) => [t, 0]));
      return fromCRows(cluSolve(clu(crowsOf(v)), eye));
    }
    return fromRows(luSolve(lu(rows), identity(rows.length)));
  };

  // ----- least squares: Householder QR, as LAPACK's dgeqr2 -----
  // x that makes |A x - b| smallest, for A with at least as many rows as columns. Each column of b in turn.
  const lstsq = (rows, b) => {
    const m = rows.length;
    const n = rows[0].length;
    const a = rows.map((r) => r.slice());
    const y = b.map((r) => r.slice());
    const nb = y[0].length;
    const diag = [];
    for (let k = 0; k < n; k++) {
      // The reflector that sends column k below the diagonal to one value.
      let s = 0;
      for (let i = k; i < m; i++) s += a[i][k] * a[i][k];
      const norm = Math.sqrt(s);
      const alpha = a[k][k] > 0 ? -norm : norm;
      if (norm === 0) { diag.push(0); continue; }
      const v = [];
      for (let i = k; i < m; i++) v.push(a[i][k]);
      v[0] -= alpha;
      let vv = 0;
      for (const t of v) vv += t * t;
      // H = I - 2 v v' / (v' v), on the columns after k and on b.
      const reflect = (get, set) => {
        let d = 0;
        for (let i = k; i < m; i++) d += v[i - k] * get(i);
        const f = (2 * d) / vv;
        for (let i = k; i < m; i++) set(i, get(i) - f * v[i - k]);
      };
      for (let j = k + 1; j < n; j++) reflect((i) => a[i][j], (i, t) => { a[i][j] = t; });
      for (let c = 0; c < nb; c++) reflect((i) => y[i][c], (i, t) => { y[i][c] = t; });
      diag.push(alpha);
    }
    // R x = Q' b, from the last row up.
    const x = Array.from({ length: n }, () => new Array(nb).fill(0));
    for (let c = 0; c < nb; c++) {
      for (let i = n - 1; i >= 0; i--) {
        let t = y[i][c];
        for (let k = i + 1; k < n; k++) t -= a[i][k] * x[k][c];
        x[i][c] = t / diag[i];
      }
    }
    return x;
  };

  // ----- the same on complex matrices -----
  // Each value a pair [re, im]. Products are plain (complex.js mulPlain), quotients Smith's (complex.js div). The
  // pivot is the largest |re| + |im|, as LAPACK's izamax. A reflector is I - 2 v v' / (v' v), with v' the conjugate
  // transpose, and sends a column to alpha e1 with alpha = -(a / |a|) |x|, so v' x is real.
  const C = () => A.complex;
  const csub = (x, y) => [x[0] - y[0], x[1] - y[1]];
  const cmul = (x, y) => C().mulPlain(x[0], x[1], y[0], y[1]);
  const cdiv = (x, y) => C().div(x[0], x[1], y[0], y[1]);
  const cabs1 = (x) => Math.abs(x[0]) + Math.abs(x[1]);
  const crowsOf = (v) => {
    const mm = M();
    if (!mm.isMat(v)) return [[[v, 0]]];
    const im = mm.imagOf(v);
    return Array.from({ length: v.rows }, (_, i) => Array.from({ length: v.cols }, (_, j) => [v.data[i * v.cols + j], im[i * v.cols + j]]));
  };
  const fromCRows = (rows, r = rows.length, c = r ? rows[0].length : 0) => {
    const mm = M();
    if (!r || !c) return new mm.Mat(r, c);
    const re = new Float64Array(r * c);
    const im = new Float64Array(r * c);
    rows.forEach((x, i) => x.forEach(([p, q], j) => { re[i * c + j] = p; im[i * c + j] = q; }));
    return mm.narrow(mm.cplx(r, c, re, im));
  };
  const clu = (rows) => {
    const m = rows.length;
    const n = m ? rows[0].length : 0;
    const a = rows.map((r) => r.slice());
    const piv = [...Array(m).keys()];
    let sign = 1;
    for (let k = 0; k < Math.min(m, n); k++) {
      let p = k;
      for (let i = k + 1; i < m; i++) if (cabs1(a[i][k]) > cabs1(a[p][k])) p = i;
      if (p !== k) {
        [a[p], a[k]] = [a[k], a[p]];
        [piv[p], piv[k]] = [piv[k], piv[p]];
        sign = -sign;
      }
      const d = a[k][k];
      if (d[0] === 0 && d[1] === 0) continue;
      for (let i = k + 1; i < m; i++) {
        const l = cdiv(a[i][k], d);
        a[i][k] = l;
        for (let j = k + 1; j < n; j++) a[i][j] = csub(a[i][j], cmul(l, a[k][j]));
      }
    }
    return { lu: a, piv, sign };
  };
  const cluSolve = ({ lu: a, piv }, b) => {
    const n = a.length;
    const m = b[0] ? b[0].length : 0;
    const x = piv.map((p) => b[p].slice());
    for (let c = 0; c < m; c++) {
      for (let i = 0; i < n; i++) for (let k = 0; k < i; k++) x[i][c] = csub(x[i][c], cmul(a[i][k], x[k][c]));
      for (let i = n - 1; i >= 0; i--) {
        for (let k = i + 1; k < n; k++) x[i][c] = csub(x[i][c], cmul(a[i][k], x[k][c]));
        x[i][c] = cdiv(x[i][c], a[i][i]);
      }
    }
    return x;
  };
  const clstsq = (rows, b) => {
    const m = rows.length;
    const n = rows[0].length;
    const a = rows.map((r) => r.slice());
    const y = b.map((r) => r.slice());
    const nb = y[0].length;
    const diag = [];
    for (let k = 0; k < n; k++) {
      let s = 0;
      for (let i = k; i < m; i++) s += a[i][k][0] * a[i][k][0] + a[i][k][1] * a[i][k][1];
      const norm = Math.sqrt(s);
      if (norm === 0) { diag.push([0, 0]); continue; }
      const top = a[k][k];
      const size = C().abs(top[0], top[1]);
      const alpha = size === 0 ? [norm, 0] : [-(top[0] / size) * norm, -(top[1] / size) * norm];
      const v = [];
      for (let i = k; i < m; i++) v.push(a[i][k]);
      v[0] = csub(v[0], alpha);
      let vv = 0;
      for (const t of v) vv += t[0] * t[0] + t[1] * t[1];
      const reflect = (get, set) => {
        let d = [0, 0];
        for (let i = k; i < m; i++) {
          const w = cmul([v[i - k][0], -v[i - k][1]], get(i));
          d = [d[0] + w[0], d[1] + w[1]];
        }
        const f = [(2 * d[0]) / vv, (2 * d[1]) / vv];
        for (let i = k; i < m; i++) set(i, csub(get(i), cmul(f, v[i - k])));
      };
      for (let j = k + 1; j < n; j++) reflect((i) => a[i][j], (i, t) => { a[i][j] = t; });
      for (let c = 0; c < nb; c++) reflect((i) => y[i][c], (i, t) => { y[i][c] = t; });
      diag.push(alpha);
    }
    const x = Array.from({ length: n }, () => Array.from({ length: nb }, () => [0, 0]));
    for (let c = 0; c < nb; c++) {
      for (let i = n - 1; i >= 0; i--) {
        let t = y[i][c];
        for (let k = i + 1; k < n; k++) t = csub(t, cmul(a[i][k], x[k][c]));
        x[i][c] = cdiv(t, diag[i]);
      }
    }
    return x;
  };

  // A \ B: LU for a square A, least squares for more rows than columns, as MATLAB. A number on the left divides.
  const mldivide = (a, b, fail) => {
    const mm = M();
    const [ra, ca] = shapeOf(a);
    const [rb, cb] = shapeOf(b);
    if (!mm.isMat(a)) return mm.isComplex(b) ? mm.cmap2(C().div, b, a) : each(b, (t) => t / a);
    if (ra !== rb) fail('solve', '\\');
    if (!ra || !ca || !cb) return new mm.Mat(ca, cb);
    const complex = mm.isComplex(a) || mm.isComplex(b);
    if (ra === ca) {
      return complex ? fromCRows(cluSolve(clu(crowsOf(a)), crowsOf(b)), ca, cb) : fromRows(luSolve(lu(rowsOf(a)), rowsOf(b)), ca, cb);
    }
    if (ra < ca) fail('underdetermined', '\\');
    return complex ? fromCRows(clstsq(crowsOf(a), crowsOf(b)), ca, cb) : fromRows(lstsq(rowsOf(a), rowsOf(b)), ca, cb);
  };
  // A / B = (B' \ A')', as MATLAB. A number below divides.
  const mrdivide = (a, b, fail) => {
    const mm = M();
    if (!mm.isMat(b)) return mm.isComplex(a) ? mm.cmap2(C().div, a, b) : each(a, (t) => t / b);
    const t = (v) => (mm.isMat(v) ? mm.transpose(v) : v);
    return t(mldivide(t(b), t(a), (code) => fail(code === 'solve' ? 'solve' : code, '/')));
  };

  // ----- complex values in polyval, interp1, conv and filter -----
  // The values of v down the columns, as pairs [re, im].
  const ccolValues = (v) => {
    const mm = M();
    if (!mm.isMat(v)) return [[v, 0]];
    const im = mm.imagOf(v);
    const out = [];
    for (let j = 0; j < v.cols; j++) for (let i = 0; i < v.rows; i++) out.push([v.data[i * v.cols + j], im[i * v.cols + j]]);
    return out;
  };
  // numpy.polyval with complex values. y starts as zeros_like(x): real for a real x. A real y times x plus a complex
  // p(k) is (y x + re p(k)) + (0 + im p(k)) i, as NumPy casts the real array. From then on each step is a complex
  // product with x + 0i (complex.js mul, NumPy's loop) and a complex sum.
  const cpolyval = (p, x) => {
    const mm = M();
    const ps = ccolValues(p);
    const pc = mm.isComplex(p);
    const xc = mm.isComplex(x);
    return mm.cmap1((xr, xi) => {
      let yr = 0;
      let yi = 0;
      let cy = xc;
      for (const [pr, pi] of ps) {
        if (cy) {
          const [tr, ti] = C().mul(yr, yi, xr, xi);
          yr = tr + pr;
          yi = ti + pi;
        } else if (pc) {
          yr = yr * xr + pr;
          yi = 0 + pi;
          cy = true;
        } else yr = yr * xr + pr;
      }
      return cy ? [yr, yi] : yr;
    }, x);
  };
  // numpy.interp with complex values (compiled_base.c, arr_interp_complex): the slope of each part is its step times
  // 1 / (x[j + 1] - x[j]), and each part goes as the real interp does. NaN outside, and at a NaN point, as NaN + 0i.
  const cinterp = (xs, gs, xq) => {
    const n = xs.length;
    const part = (j, xv, q) => {
      const inv = 1 / (xs[j + 1] - xs[j]);
      const s = (gs[j + 1][q] - gs[j][q]) * inv;
      let r = s * (xv - xs[j]) + gs[j][q];
      if (Number.isNaN(r)) {
        r = s * (xv - xs[j + 1]) + gs[j + 1][q];
        if (Number.isNaN(r) && gs[j][q] === gs[j + 1][q]) r = gs[j][q];
      }
      return r;
    };
    return M().cmap1((xv) => {
      if (Number.isNaN(xv)) return [xv, 0];
      const j = search(xs, xv);
      if (j === -1 || j === n) return [NaN, 0];
      if (j === n - 1 || xs[j] === xv) return gs[j].slice();
      return [part(j, xv, 0), part(j, xv, 1)];
    }, xq);
  };
  // conv of complex vectors: each part of each value a Dot2 dot product of twice the length, re = sum(ar br - ai bi)
  // and im = sum(ar bi + ai br), so each part is within 1 ULP of its exact value, as for real values.
  const cconv = (a, b, both) => {
    const mm = M();
    const out = [];
    for (let k = 0; k < a.length + b.length - 1; k++) {
      const xs = [];
      const yr = [];
      const yi = [];
      for (let i = Math.max(0, k - b.length + 1); i <= Math.min(k, a.length - 1); i++) {
        const [br, bi] = b[k - i];
        xs.push(a[i][0], a[i][1]);
        yr.push(br, -bi);
        yi.push(bi, br);
      }
      out.push([mm.dot2(xs, yr), mm.dot2(xs, yi)]);
    }
    return both ? fromCRows(out.map((t) => [t])) : fromCRows([out]);
  };
  // filter with complex values: the steps of the real filter on pairs, with plain products, Smith's quotients by a(1)
  // when it is not 1, and complex sums.
  const cadd = (x, y) => [x[0] + y[0], x[1] + y[1]];
  const cfilter = (b, a, x, fail) => {
    const mm = M();
    let bs = ccolValues(b);
    let as = ccolValues(a);
    if (!bs.length || !as.length) fail('filterab', 'filter');
    if (as[0][0] === 0 && as[0][1] === 0) fail('filtera0', 'filter');
    const n = Math.max(bs.length, as.length);
    while (bs.length < n) bs.push([0, 0]);
    while (as.length < n) as.push([0, 0]);
    if (!(as[0][0] === 1 && as[0][1] === 0)) {
      const a0 = as[0];
      bs = bs.map((t) => cdiv(t, a0));
      as = as.map((t) => cdiv(t, a0));
    }
    const run = (xs) => {
      const z = Array.from({ length: n }, () => [0, 0]);
      return xs.map((xn) => {
        if (n === 1) return cmul(xn, bs[0]);
        const yn = cadd(z[0], cmul(bs[0], xn));
        for (let k = 0; k < n - 2; k++) z[k] = csub(cadd(z[k + 1], cmul(xn, bs[k + 1])), cmul(yn, as[k + 1]));
        z[n - 2] = csub(cmul(xn, bs[n - 1]), cmul(yn, as[n - 1]));
        return yn;
      });
    };
    const [r, c] = shapeOf(x);
    const out = Array.from({ length: r }, () => new Array(c));
    // A vector as it is; a matrix column by column, as MATLAB.
    const cols = isVec(x) ? [ccolValues(x)] : Array.from({ length: c }, (_, j) => crowsOf(x).map((row) => row[j]));
    cols.forEach((xs, j) => run(xs).forEach((y, k) => {
      if (isVec(x)) out[r === 1 ? 0 : k][r === 1 ? k : 0] = y;
      else out[k][j] = y;
    }));
    return r && c ? fromCRows(out, r, c) : new mm.Mat(r, c);
  };

  // ----- polyfit: least squares on the Vandermonde matrix, coefficients from the highest power -----
  const polyfit = (x, y, n, fail) => {
    if (!isVec(x) || !isVec(y)) fail('vector', 'polyfit');
    const xs = colValues(x);
    const ys = colValues(y);
    if (xs.length !== ys.length) fail('interplen', 'polyfit');
    if (!Number.isInteger(n) || n < 0) fail('integer', 'polyfit');
    if (xs.length < n + 1) fail('polyfew', 'polyfit');
    if (M().isComplex(x) || M().isComplex(y)) {
      const crows = ccolValues(x).map((t) => {
        const r = new Array(n + 1);
        let p = [1, 0];
        for (let k = n; k >= 0; k--) { r[k] = p; p = cmul(p, t); }
        return r;
      });
      return fromCRows([clstsq(crows, ccolValues(y).map((t) => [t])).map((r) => r[0])]);
    }
    const rows = xs.map((t) => {
      const r = new Array(n + 1);
      let p = 1;
      for (let k = n; k >= 0; k--) { r[k] = p; p *= t; }
      return r;
    });
    return row(lstsq(rows, ys.map((t) => [t])).map((r) => r[0]));
  };

  // ----- norm -----
  // The 2-norm of a vector, scaled by a power of 2 so no square overflows, the squares added with Dot2.
  const norm2 = (xs) => {
    let big = 0;
    for (const t of xs) {
      if (Number.isNaN(t)) return NaN;
      big = Math.max(big, Math.abs(t));
    }
    if (big === Infinity) return Infinity;
    if (big === 0) return 0;
    let scale = 1;
    while (big * scale > 2 ** 500) scale /= 2 ** 500;
    while (big * scale < 2 ** -500) scale *= 2 ** 500;
    const s = xs.map((t) => t * scale);
    return Math.sqrt(M().dot2(s, s)) / scale;
  };
  const norm = (v, p, fail) => {
    const mm = M();
    if (mm.isComplex(p)) fail('complex', 'norm');
    const kind = p === undefined ? 2 : mm.isChar(p) || mm.isStr(p) ? (mm.isStr(p) ? p.list[0] : mm.string(p)) : p;
    // A complex value: the 2-norm and 'fro' square both parts; the others take abs(z), as numpy.linalg.norm.
    const complex = mm.isComplex(v);
    const parts = complex ? ccolValues(v).flat() : null;
    if (isVec(v)) {
      const xs = complex ? ccolValues(v).map(([q, r]) => C().abs(q, r)) : colValues(v);
      if (kind === 2) return norm2(complex ? parts : xs);
      if (kind === 'fro') return norm2(complex ? parts : xs);
      if (kind === Infinity || kind === 'inf' || kind === 'Inf') return xs.reduce((m, t) => (Number.isNaN(t) || Number.isNaN(m) ? NaN : Math.max(m, Math.abs(t))), 0);
      if (kind === -Infinity) return xs.reduce((m, t) => (Number.isNaN(t) || Number.isNaN(m) ? NaN : Math.min(m, Math.abs(t))), Infinity);
      if (kind === 1) return sumPairwise(xs.map(Math.abs));
      if (typeof kind === 'number' && kind > 0) return sumPairwise(xs.map((t) => Math.abs(t) ** kind)) ** (1 / kind);
      fail('normp', 'norm');
    }
    const rows = complex ? crowsOf(v).map((r) => r.map(([q, t]) => C().abs(q, t))) : rowsOf(v);
    if (kind === 1) return Math.max(...rows[0].map((_, j) => sumPairwise(rows.map((r) => Math.abs(r[j])))));
    if (kind === Infinity || kind === 'inf' || kind === 'Inf') return Math.max(...rows.map((r) => sumPairwise(r.map(Math.abs))));
    if (kind === 'fro') return norm2(complex ? parts : colValues(v));
    // The 2-norm of a matrix: its largest singular value (eigen.js).
    if (kind === 2) return A.eigen.norm2(v);
    fail('normp', 'norm');
    return 0;
  };

  // ----- fzero: MATLAB's search for a sign change, then Brent's method, to TolX = eps -----
  const EPS = 2 ** -52;
  const fzero = (call, x0, fail) => {
    // The handle must give one number.
    const real = (v) => {
      const mm = M();
      if (mm.isMat(v) && v.data.length === 1) return v.data[0];
      if (typeof v !== 'number') fail('fzeroval', 'fzero');
      return v;
    };
    const f = (t) => real(call(t));
    const x0s = colValues(x0);
    if (!x0s.length || x0s.length > 2 || !x0s.every(Number.isFinite)) fail('fzerox', 'fzero');
    let a;
    let b;
    let fa;
    let fb;
    if (x0s.length === 2) {
      [a, b] = x0s;
      fa = f(a);
      fb = f(b);
      if (fa === 0) return [a, fa];
      if (fb === 0) return [b, fb];
      if ((fa > 0) === (fb > 0)) fail('fzerosign', 'fzero');
    } else {
      const x = x0s[0];
      const fx = f(x);
      if (fx === 0) return [x, fx];
      if (!Number.isFinite(fx)) fail('fzerox', 'fzero');
      let dx = x !== 0 ? x / 50 : 1 / 50;
      const twosqrt = Math.sqrt(2);
      a = x; fa = fx; b = x; fb = fx;
      // As MATLAB, the search stops at a NaN or Inf and gives NaN.
      while ((fa > 0) === (fb > 0)) {
        dx *= twosqrt;
        a = x - dx;
        fa = f(a);
        if (!Number.isFinite(fa) || !Number.isFinite(a)) return [NaN, NaN];
        if ((fa > 0) !== (fb > 0)) break;
        b = x + dx;
        fb = f(b);
        if (!Number.isFinite(fb) || !Number.isFinite(b)) return [NaN, NaN];
      }
    }
    let fc = fb;
    let c = 0;
    let d = 0;
    let e = 0;
    while (fb !== 0 && a !== b) {
      if ((fb > 0) === (fc > 0)) { c = a; fc = fa; d = b - a; e = d; }
      if (Math.abs(fc) < Math.abs(fb)) { a = b; b = c; c = a; fa = fb; fb = fc; fc = fa; }
      const m = 0.5 * (c - b);
      const toler = 2.0 * EPS * Math.max(Math.abs(b), 1.0);
      if (Math.abs(m) <= toler || fb === 0.0) break;
      if (Math.abs(e) < toler || Math.abs(fa) <= Math.abs(fb)) {
        d = m; e = m;
      } else {
        const s = fb / fa;
        let p;
        let q;
        if (a === c) {
          p = 2.0 * m * s;
          q = 1.0 - s;
        } else {
          q = fa / fc;
          const r = fb / fc;
          p = s * (2.0 * m * q * (q - r) - (b - a) * (r - 1.0));
          q = (q - 1.0) * (r - 1.0) * (s - 1.0);
        }
        if (p > 0) q = -q;
        else p = -p;
        if (2.0 * p < 3.0 * m * q - Math.abs(toler * q) && p < Math.abs(0.5 * e * q)) { e = d; d = p / q; }
        else { d = m; e = m; }
      }
      a = b;
      fa = fb;
      if (Math.abs(d) > toler) b += d;
      else if (b > c) b -= toler;
      else b += toler;
      fb = f(b);
    }
    return [b, fb];
  };

  // ----- ode45: MATLAB's Dormand-Prince 5(4), RelTol 1e-3, AbsTol 1e-6, 4 output points a step -----
  // t^(1/5) for t >= 0 with + - * / only, so Python gives the same bits: t is scaled by 32 to [1, 32), then 8 Newton
  // steps from 1.5. Within 1 ULP of the true root.
  const root5 = (t) => {
    if (t === 0 || !Number.isFinite(t)) return t;
    let s = 1;
    let u = t;
    while (u >= 32) { u /= 32; s *= 2; }
    while (u < 1) { u *= 32; s /= 2; }
    let r = 1.5;
    for (let i = 0; i < 8; i++) r -= (r - u / (r * r * r * r)) / 5;
    return r * s;
  };
  // MATLAB's eps(t): the gap from |t| to the next double.
  const epsOf = (t) => {
    const x = Math.abs(t);
    if (!Number.isFinite(x)) return NaN;
    if (x < 2 ** -1022) return 2 ** -1074;
    let e = 0;
    let p = 1;
    while (p * 2 <= x) { p *= 2; e += 1; }
    while (p > x) { p /= 2; e -= 1; }
    return 2 ** (e - 52);
  };
  const DP_A = [1 / 5, 3 / 10, 4 / 5, 8 / 9, 1, 1];
  const DP_B = [
    [1 / 5, 3 / 40, 44 / 45, 19372 / 6561, 9017 / 3168, 35 / 384],
    [0, 9 / 40, -56 / 15, -25360 / 2187, -355 / 33, 0],
    [0, 0, 32 / 9, 64448 / 6561, 46732 / 5247, 500 / 1113],
    [0, 0, 0, -212 / 729, 49 / 176, 125 / 192],
    [0, 0, 0, 0, -5103 / 18656, -2187 / 6784],
    [0, 0, 0, 0, 0, 11 / 84],
    [0, 0, 0, 0, 0, 0],
  ];
  const DP_E = [71 / 57600, 0, -71 / 16695, 71 / 1920, -17253 / 339200, 22 / 525, -1 / 40];
  const DP_BI = [
    [1, -183 / 64, 37 / 12, -145 / 128],
    [0, 0, 0, 0],
    [0, 1500 / 371, -1000 / 159, 1000 / 371],
    [0, -125 / 32, 125 / 12, -375 / 64],
    [0, 9477 / 3392, -729 / 106, 25515 / 6784],
    [0, -11 / 7, 11 / 3, -55 / 28],
    [0, 3 / 2, -4, 5 / 2],
  ];
  // f * w for f as 7 columns of neq values and w as 7 weights: each value summed in order of the columns.
  const combine = (f, w) => f[0].map((_, i) => {
    let s = 0;
    for (let j = 0; j < 7; j++) s += f[j][i] * w[j];
    return s;
  });
  const MAX_STEPS = 100000;
  // y and f carry real and imaginary parts apart, so a complex y0 or a complex f works as in MATLAB. Each part goes
  // through the real steps on its own; |y| and the error take NumPy's abs of the pair (complex.js abs), which is
  // |re| when im is 0, so a real problem gives the same bits as before. y and t come out as columns, y narrowed to
  // real when every imaginary part is 0.
  const ode45 = (call, tspan, y0, fail) => {
    const mm = M();
    const C = A.complex;
    const ts = colValues(tspan);
    const y = colValues(y0);
    if (ts.length < 2 || !ts.every(Number.isFinite)) fail('tspan', 'ode45');
    if (!y.length) fail('y0', 'ode45');
    const t0 = ts[0];
    const tfinal = ts[ts.length - 1];
    if (t0 === tfinal) fail('tspan', 'ode45');
    const tdir = Math.sign(tfinal - t0);
    for (let i = 1; i < ts.length; i++) if (tdir * (ts[i] - ts[i - 1]) <= 0) fail('tspan', 'ode45');
    const neq = y.length;
    const yim = ccolValues(y0).map((z) => z[1]);
    // The handle gets y as a column, complex while some imaginary part is not 0. It gives [re, im] of its values.
    const F = (t, vr, vi) => {
      const arg = vi.some((x) => x !== 0) ? mm.narrow(mm.cplx(neq, 1, Float64Array.from(vr), Float64Array.from(vi))) : col(vr);
      const out = call(t, arg);
      if (typeof out !== 'number' && !mm.isMat(out)) fail('odeout', 'ode45');
      const vals = ccolValues(out);
      if (vals.length !== neq || (mm.isMat(out) && out.cols !== 1)) fail('odeout', 'ode45');
      return [vals.map((z) => z[0]), vals.map((z) => z[1])];
    };
    const size = (re, im) => C.abs(re, im);
    const rtol = 1e-3;
    const atol = 1e-6;
    const threshold = atol / rtol;
    const pow5 = root5(rtol);
    const hmax = 0.1 * Math.abs(tfinal - t0);
    const htspan = Math.abs(ts[1] - ts[0]);
    const refine = ts.length === 2;
    let t = t0;
    let yr = y.slice();
    let yi = yim.slice();
    const fr = Array.from({ length: 7 }, () => new Array(neq).fill(0));
    const fi = Array.from({ length: 7 }, () => new Array(neq).fill(0));
    [fr[0], fi[0]] = F(t, yr, yi);
    const tout = [t];
    const yout = [[yr.slice(), yi.slice()]];
    let hmin = 16 * epsOf(t);
    let absh = Math.min(hmax, htspan);
    let rh = 0;
    for (let i = 0; i < neq; i++) {
      const w = Math.max(size(yr[i], yi[i]), threshold);
      rh = Math.max(rh, size(fr[0][i] / w, fi[0][i] / w));
    }
    rh /= 0.8 * pow5;
    if (absh * rh > 1) absh = 1 / rh;
    absh = Math.max(absh, hmin);
    let next = 1;
    let done = false;
    let steps = 0;
    const ntrp = (tq, h) => {
      const s = (tq - t) / h;
      const hb = DP_BI.map((r) => r.map((c) => h * c));
      const ss = [s, s * s, s * s * s, s * s * s * s];
      const part = (f, yv) => {
        const g = [0, 1, 2, 3].map((k) => combine(f, hb.map((r) => r[k])));
        return yv.map((v, i) => {
          let acc = 0;
          for (let k = 0; k < 4; k++) acc += g[k][i] * ss[k];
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
      if (++steps > MAX_STEPS) fail('odesteps', 'ode45');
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
        const hA = DP_A.map((c) => h * c);
        const hB = DP_B.map((r) => r.map((c) => h * c));
        const col_ = (k) => hB.map((r) => r[k]);
        for (let k = 0; k < 5; k++) {
          [fr[k + 1], fi[k + 1]] = F(t + hA[k], step(fr, yr, col_(k)), step(fi, yi, col_(k)));
        }
        tnew = t + hA[5];
        if (done) tnew = tfinal;
        h = tnew - t;
        nr = step(fr, yr, col_(5));
        ni = step(fi, yi, col_(5));
        [fr[6], fi[6]] = F(tnew, nr, ni);
        const er = combine(fr, DP_E);
        const ei = combine(fi, DP_E);
        let worst = 0;
        for (let i = 0; i < neq; i++) {
          const w = Math.max(Math.max(size(yr[i], yi[i]), size(nr[i], ni[i])), threshold);
          const q = size(er[i] / w, ei[i] / w);
          worst = Number.isNaN(q) || Number.isNaN(worst) ? NaN : Math.max(worst, q);
        }
        err = absh * worst;
        if (err > rtol) {
          if (absh <= hmin) fail('odetol', 'ode45');
          if (nofailed) {
            nofailed = false;
            absh = Math.max(hmin, absh * Math.max(0.1, 0.8 * root5(rtol / err)));
          } else {
            absh = Math.max(hmin, 0.5 * absh);
          }
          h = tdir * absh;
          done = false;
        } else {
          if (Number.isNaN(err)) fail('odenan', 'ode45');
          break;
        }
      }
      if (refine) {
        for (let k = 1; k < 4; k++) {
          const tq = t + (tnew - t) * (k / 4);
          tout.push(tq);
          yout.push(ntrp(tq, h));
        }
        tout.push(tnew);
        yout.push([nr, ni]);
      } else {
        while (next < ts.length && tdir * (tnew - ts[next]) >= 0) {
          tout.push(ts[next]);
          yout.push(ts[next] === tnew ? [nr, ni] : ntrp(ts[next], h));
          next += 1;
        }
      }
      if (done) break;
      if (nofailed) {
        const temp = 1.25 * root5(err / rtol);
        if (temp > 0.2) absh /= temp;
        else absh *= 5.0;
      }
      t = tnew;
      yr = nr;
      yi = ni;
      fr[0] = fr[6];
      fi[0] = fi[6];
    }
    const rows = yout.length;
    const re = new Float64Array(rows * neq);
    const im = new Float64Array(rows * neq);
    yout.forEach(([r, i], k) => { re.set(r, k * neq); im.set(i, k * neq); });
    const ys = im.some((x) => x !== 0) ? mm.narrow(mm.cplx(rows, neq, re, im)) : mm.tidy(new mm.Mat(rows, neq, re));
    return [col(tout), ys];
  };

  A.numeric = {
    polyval, polyfit, interp1, conv, conv2, filter, det, inv, mldivide, mrdivide, norm, fzero, ode45, lu, lstsq, root5, epsOf,
    clu, rowsOf, fromRows, crowsOf, fromCRows, norm2,
  };
})(globalThis.Alisti = globalThis.Alisti || {});
