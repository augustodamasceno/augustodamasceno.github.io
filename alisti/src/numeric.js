/*
  Alisti Numeric

  Copyright (c) 2026, Augusto Damasceno.
  All rights reserved.

  SPDX-License-Identifier: BSD-2-Clause
*/
/* Numerical methods, with MATLAB's names and call forms: polyval, polyfit, interp1, conv, conv2, filter, det, inv, A\b,
 * A/B, norm and fzero. Needs matrix.js and complex.js. Tests: alisti/tests/numeric.test.js and
 * test_numeric.py.
 *
 * polyval and interp1 give numpy.polyval's and numpy.interp's doubles, bit for bit, and polyval gives MATLAB's value
 * where a step has Inf or NaN. NumPy sends the others to BLAS
 * or LAPACK, whose last bits change from one machine to another, or has none (filter, fzero). For those Alisti
 * runs one fixed algorithm, written step by step, so a run gives the same bits everywhere:
 * - conv and conv2: each value is a Dot2 dot product (matrix.js), within 1 ULP of the exact value.
 * - filter: direct form II transposed, the order of operations of scipy.signal.lfilter.
 * - det, inv, A\b: LU with partial pivoting (LAPACK's dgetf2 without blocks). polyfit and A\b with more rows than
 *   columns: Householder QR, least squares. Complex matrices take the same steps on complex values, with plain
 *   products and Smith's quotients (complex.js).
 * - fzero: MATLAB's fzero, a search for a sign change, then Brent's method.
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

  // ----- polyval: Horner's rule, y = y * x + p(k) from y = p(1) -----
  // It starts at p(1), as MATLAB, so polyval([1 0 -1], Inf) is Inf. numpy.polyval starts at 0, and 0 * Inf is NaN; at a
  // finite x the two give the same double. No coefficients: 0 for each x, as MATLAB.
  // [y, delta] = polyval(p, x, S, mu). mu: x goes to (x - mu(1)) / mu(2) first. delta is the standard error of a new value at x,
  // normr / sqrt(df) * sqrt(1 + e e') with e the row of x in the Vandermonde matrix over R, from the S of polyfit.
  const polyval = (p, x, S, mu, n, fail) => {
    const mm = M();
    const none = mm.isMat(p) && !mm.isChar(p) && mm.numel(p) === 0;
    if (!none && !isVec(p)) fail('vector', 'polyval');
    if (mu !== undefined) {
      if (mm.isComplex(x) || mm.isComplex(mu)) fail('realonly', 'polyval');
      const [m, s] = colValues(mu);
      if (s === undefined) fail('polymu', 'polyval');
      x = each(x, (t) => (t - m) / s);
    }
    const y = polyvalAt(p, x, none);
    if (n < 2) return [y];
    const fields = mm.isStruct(S) && S.list.length === 1 ? ['R', 'df', 'normr'].map((k) => S.fields.indexOf(k)) : [-1];
    if (fields.some((k) => k < 0)) fail('polys', 'polyval');
    const [R, df, normr] = fields.map((k) => { const v = S.list[0][k]; return mm.isTyped(v) ? mm.toDouble(v) : v; });
    const count = none ? 0 : mm.numel(p);
    if ([R, df, normr].some((v) => (typeof v !== 'number' && !mm.isMat(v)) || mm.isChar(v) || mm.isComplex(v)) || shapeOf(R).some((k) => k !== count) || [df, normr].some((v) => mm.numel(v) !== 1)) fail('polys', 'polyval');
    if (mm.isComplex(x) || mm.isComplex(p)) fail('realonly', 'polyval');
    const [r, c] = shapeOf(x);
    if (!(r * c) || !count) return [y, new mm.Mat(r, c)];
    // No spare points: nothing says how large the errors are.
    if (df === 0) return [y, mm.tidy(new mm.Mat(r, c, new Float64Array(r * c).fill(Infinity)))];
    const e = rowsOf(mrdivide(fromRows(vandermonde(colValues(x), count - 1)), R, fail));
    const list = e.map((t) => (normr / Math.sqrt(df)) * Math.sqrt(1 + t.reduce((s, v) => s + v * v, 0)));
    let k = 0;
    return [y, viaColumns(r, c, () => list[k++])];
  };
  // The r by c matrix whose values, down the columns, are next().
  const viaColumns = (r, c, next) => {
    const out = new (M().Mat)(r, c);
    for (let j = 0; j < c; j++) for (let i = 0; i < r; i++) out.data[i * c + j] = next();
    return M().tidy(out);
  };
  // The powers n to 0 of each x.
  const vandermonde = (xs, n) => xs.map((t) => {
    const r = new Array(n + 1);
    let p = 1;
    for (let k = n; k >= 0; k--) { r[k] = p; p *= t; }
    return r;
  });
  const polyvalAt = (p, x, none) => {
    if (!none && (M().isComplex(p) || M().isComplex(x))) return cpolyval(p, x);
    const ps = none ? [0] : colValues(p);
    return each(x, (xv) => {
      let y = ps[0];
      for (let k = 1; k < ps.length; k++) y = y * xv + ps[k];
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
    if (!xs0.every(Number.isFinite)) fail('interpx', 'interp1');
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
  // fits inside A, max(ma - mb + 1, 0) × max(na - nb + 1, 0). An empty A or B gives zeros, of the size MATLAB R2026b
  // gives (tests/matlab_values.json): 'full' the largest of ma + mb - 1, ma and mb, and the same with the columns;
  // 'same' the size of A; 'valid' max(ma - max(mb - 1, 0), 0), and the same with the columns.
  const conv2 = (a, b, shape, fail) => {
    const mm = M();
    if (shape !== 'full' && shape !== 'same' && shape !== 'valid') fail('convshape', 'conv2');
    const grid = (v) => (mm.isMat(v) ? v : new mm.Mat(1, 1, Float64Array.of(v)));
    const x = grid(a);
    const y = grid(b);
    const [ma, na, mb, nb] = [x.rows, x.cols, y.rows, y.cols];
    if (!ma || !na || !mb || !nb) {
      const [er, ec] = shape === 'full' ? [Math.max(ma + mb - 1, ma, mb), Math.max(na + nb - 1, na, nb)]
        : shape === 'same' ? [ma, na] : [Math.max(ma - Math.max(mb - 1, 0), 0), Math.max(na - Math.max(nb - 1, 0), 0)];
      if (er * ec > mm.MAX) fail('big', 'conv2', mm.MAX);
      return mm.tidy(new mm.Mat(er, ec));
    }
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
  // shape: 'full', or 'same' and 'valid', the parts of conv2, with the direction of u.
  // With an empty vector (1×0 or 0×1) the result is zeros, of the length MATLAB R2026b gives (tests/matlab_values.json):
  // 'full' the largest of nu + nv - 1, nu and nv; 'same' nu; 'valid' max(nu - max(nv - 1, 0), 0).
  const conv = (u, v, fail, shape = 'full') => {
    const mm = M();
    if (shape !== 'full' && shape !== 'same' && shape !== 'valid') fail('convshape', 'conv');
    if (!isVec(u) || !isVec(v)) fail('vector', 'conv');
    const [nu, nv] = [mm.numel(u), mm.numel(v)];
    if (!nu || !nv) {
      // A column when u and v are both columns ('full'), or when u is one. 0×1 is a column here.
      const n = shape === 'full' ? Math.max(nu + nv - 1, nu, nv) : shape === 'same' ? nu : Math.max(nu - Math.max(nv - 1, 0), 0);
      const column = (x) => mm.isMat(x) && x.cols === 1 && x.rows !== 1;
      const down = shape === 'full' ? column(u) && column(v) : column(u);
      return mm.tidy(down ? new mm.Mat(n, 1) : new mm.Mat(1, n));
    }
    if (shape !== 'full') {
      const [a, b] = [ccolValues(u), ccolValues(v)];
      const whole = conv(u, v, fail);
      const all = ccolValues(whole);
      const from = shape === 'same' ? Math.floor(b.length / 2) : b.length - 1;
      const part = all.slice(from, from + (shape === 'same' ? a.length : Math.max(a.length - b.length + 1, 0)));
      const [r, c] = isCol(u) ? [part.length, 1] : [1, part.length];
      const re = Float64Array.from(part, (z) => z[0]);
      return mm.isComplex(whole) ? mm.narrow(mm.cplx(r, c, re, Float64Array.from(part, (z) => z[1]))) : mm.tidy(new mm.Mat(r, c, re));
    }
    const a = colValues(u);
    const b = colValues(v);
    // A row, unless both are columns, as MATLAB since R2026a. One number goes with a column too.
    const down = (isCol(u) && (isCol(v) || nv === 1)) || (isCol(v) && nu === 1);
    if (mm.isComplex(u) || mm.isComplex(v)) return cconv(ccolValues(u), ccolValues(v), down);
    const out = [];
    for (let k = 0; k < a.length + b.length - 1; k++) {
      const xs = [];
      const ys = [];
      for (let i = Math.max(0, k - b.length + 1); i <= Math.min(k, a.length - 1); i++) { xs.push(a[i]); ys.push(b[k - i]); }
      out.push(mm.dot2(xs, ys));
    }
    return down ? col(out) : row(out);
  };

  // ----- filter: direct form II transposed, as scipy.signal.lfilter -----
  // [y, zf] = filter(b, a, x, zi, dim). zi and zf are what the filter keeps between two values: one value less than the
  // longer of b and a, for each column (or row) that it runs along. b, a, x and zi may be complex.
  const filter = (b, a, x, zi, dim, fail) => {
    const mm = M();
    if (!isVec(b) || !isVec(a)) fail('vector', 'filter');
    const cx = [b, a, x, zi].some((v) => v !== undefined && mm.isComplex(v));
    const all = cx ? ccolValues : colValues;
    let bs = all(b);
    let as = all(a);
    if (!bs.length || !as.length) fail('filterab', 'filter');
    // The first value of a divides the others: MATLAB stops at 0, NaN and Inf.
    const [first] = as;
    if (cx ? (first[0] === 0 && first[1] === 0) || !first.every(Number.isFinite) : first === 0 || !Number.isFinite(first)) fail('filtera0', 'filter');
    const n = Math.max(bs.length, as.length);
    // With one value in a the result does not go back into the filter, so a NaN in x stays in the values it touches, as MATLAB.
    const back = as.length > 1;
    while (bs.length < n) bs.push(cx ? [0, 0] : 0);
    while (as.length < n) as.push(cx ? [0, 0] : 0);
    if (cx ? !(first[0] === 1 && first[1] === 0) : first !== 1) {
      bs = bs.map((t) => (cx ? cdiv(t, first) : t / first));
      as = as.map((t) => (cx ? cdiv(t, first) : t / first));
    }
    const [r, c] = shapeOf(x);
    // Along the columns, or along the row when x is one, as MATLAB.
    const side = dim === undefined ? (r === 1 ? 2 : 1) : dim;
    if (side !== 1 && side !== 2) fail('dim', 'filter');
    const [len, count] = side === 1 ? [r, c] : [c, r];
    const given = all(x);
    // The values of x along lane j, and the place of value k of lane j down the columns.
    const at = (j, k) => (side === 1 ? j * r + k : k * r + j);
    // zi: a vector with a value for each state, the same for every lane, or a matrix with a column for each lane, as MATLAB.
    const start = zi === undefined || !mm.numel(zi) ? null : all(zi);
    const same = start && isVec(zi) && start.length === n - 1;
    if (start && !same && shapeOf(zi).join() !== [n - 1, count].join()) fail('filterzi', 'filter', n - 1);
    const zero = cx ? [0, 0] : 0;
    const out = new Array(r * c);
    const end = [];
    const run = cx ? crunFilter : runFilter;
    for (let j = 0; j < count; j++) {
      const z = Array.from({ length: n }, (_, k) => (!start || k === n - 1 ? zero : start[(same ? 0 : j * (n - 1)) + k]));
      run(bs, as, Array.from({ length: len }, (_, k) => given[at(j, k)]), z, back).forEach((y, k) => { out[at(j, k)] = y; });
      end.push(...z.slice(0, n - 1));
    }
    const matrix = (list, rows, cols) => {
      const v = new mm.Mat(rows, cols);
      const im = cx ? new Float64Array(rows * cols) : null;
      list.forEach((y, p) => {
        const to = (p % rows) * cols + Math.floor(p / rows);
        v.data[to] = cx ? y[0] : y;
        if (cx) im[to] = y[1];
      });
      return cx && rows * cols ? mm.narrow(mm.cplx(rows, cols, v.data, im)) : mm.tidy(v);
    };
    return [matrix(out, r, c), matrix(end, n - 1, count)];
  };
  // The filter along one lane. z, the states, keeps the last ones.
  const runFilter = (bs, as, xs, z, back) => {
    const n = bs.length;
    return xs.map((xn) => {
      if (n === 1) return xn * bs[0];
      const yn = z[0] + bs[0] * xn;
      if (!back) {
        for (let k = 0; k < n - 2; k++) z[k] = z[k + 1] + xn * bs[k + 1];
        z[n - 2] = xn * bs[n - 1];
        return yn;
      }
      for (let k = 0; k < n - 2; k++) z[k] = z[k + 1] + xn * bs[k + 1] - yn * as[k + 1];
      z[n - 2] = xn * bs[n - 1] - yn * as[n - 1];
      return yn;
    });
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
  // The inverse of a matrix that is singular to the last bit, as MATLAB R2026b gives it (tests/matlab_values.json):
  // a diagonal one has 1 / d on the diagonal, so Inf where d is 0, and 0 elsewhere; a triangular one with a 0 on the
  // diagonal has Inf in its triangle and 0 in the other; any other one whose LU factors have a pivot 0 is all Inf.
  // rows: numbers, or pairs for complex values. null when the matrix is not singular in this way.
  // With a NaN in the matrix, each of these Inf is a NaN.
  const singular = (rows, pivots) => {
    const pair = Array.isArray(rows[0][0]);
    const zero = (t) => (pair ? t[0] === 0 && t[1] === 0 : t === 0);
    const top = rows.some((r) => r.some((t) => (pair ? t.some(Number.isNaN) : Number.isNaN(t)))) ? NaN : Infinity;
    const [inf, none] = pair ? [[top, 0], [0, 0]] : [top, 0];
    const upper = rows.every((r, i) => r.every((t, j) => j >= i || zero(t)));
    const lower = rows.every((r, i) => r.every((t, j) => j <= i || zero(t)));
    const flat = rows.some((r, i) => zero(r[i]));
    if (upper && lower && flat) {
      return rows.map((r, i) => r.map((_, j) => (i !== j ? none : zero(r[i]) ? (pair ? [Infinity, 0] : Infinity) : pair ? C().div(1, 0, r[i][0], r[i][1]) : 1 / r[i])));
    }
    if ((upper || lower) && flat) return rows.map((r, i) => r.map((_, j) => ((upper ? j >= i : j <= i) ? inf : none)));
    return pivots().some(zero) ? rows.map((r) => r.map(() => inf)) : null;
  };
  // A triangular matrix with a NaN or an Inf in it, or beside such a b: MATLAB R2026b goes through the triangle alone, so a
  // value that does not depend on the NaN stays (tests/matlab_values.json). The steps for numbers, and for pairs.
  const REAL = { add: (x, y) => x + y, mul: (x, y) => x * y, div: (x, y) => x / y, minus: (x) => -x, zero: 0, one: 1, is0: (x) => x === 0, fine: Number.isFinite };
  const PAIR = {
    add: (x, y) => [x[0] + y[0], x[1] + y[1]], mul: (x, y) => cmul(x, y), div: (x, y) => cdiv(x, y), minus: ([x, y]) => [-x, -y],
    zero: [0, 0], one: [1, 0], is0: ([x, y]) => x === 0 && y === 0, fine: (x) => x.every(Number.isFinite),
  };
  // The triangle of rows: 'lower', which a diagonal matrix is too, 'upper', or null.
  const triangle = (rows, op) => {
    if (rows.length < 2) return null;
    if (rows.every((r, i) => r.every((t, j) => j <= i || op.is0(t)))) return 'lower';
    return rows.every((r, i) => r.every((t, j) => j >= i || op.is0(t))) ? 'upper' : null;
  };
  // The rows from the last to the first, and so the columns: a lower triangle becomes an upper one.
  const turned = (rows) => rows.map((r) => r.slice().reverse()).reverse();
  // The inverse by columns, as LAPACK's dtrtri. A diagonal matrix has 1 / d on the diagonal, and 0 elsewhere.
  const triangleInv = (rows, side, op) => {
    if (side === 'lower') {
      if (rows.every((r, i) => r.every((t, j) => i === j || op.is0(t)))) return rows.map((r, i) => r.map((t, j) => (i === j ? op.div(op.one, t) : op.zero)));
      return turned(triangleInv(turned(rows), 'upper', op));
    }
    const x = rows.map((r) => r.map(() => op.zero));
    for (let j = 0; j < rows.length; j++) {
      x[j][j] = op.div(op.one, rows[j][j]);
      const c = rows.slice(0, j).map((r) => r[j]);
      for (let k = 0; k < j; k++) {
        const t = c[k];
        for (let i = 0; i < k; i++) c[i] = op.add(c[i], op.mul(t, x[i][k]));
        c[k] = op.mul(t, x[k][k]);
      }
      c.forEach((t, i) => { x[i][j] = op.mul(t, op.minus(x[j][j])); });
    }
    return x;
  };
  // x with rows x = b, one value of x after the other, as BLAS's dtrsm.
  const triangleSolve = (rows, side, b, op) => {
    const n = rows.length;
    const x = b.map((r) => r.slice());
    for (let step = 0; step < n; step++) {
      const j = side === 'lower' ? step : n - 1 - step;
      for (let q = 0; q < x[j].length; q++) {
        x[j][q] = op.div(x[j][q], rows[j][j]);
        for (let i = side === 'lower' ? j + 1 : 0; i < (side === 'lower' ? n : j); i++) x[i][q] = op.add(x[i][q], op.minus(op.mul(rows[i][j], x[j][q])));
      }
    }
    return x;
  };
  const inv = (v, fail) => {
    const rows = square(v, 'inv', fail);
    if (!M().isMat(v)) return 1 / v;
    if (!rows.length) return new (M().Mat)(0, 0);
    const complex = M().isComplex(v);
    const all = complex ? crowsOf(v) : rows;
    const op = complex ? PAIR : REAL;
    const side = all.every((r) => r.every(op.fine)) || all.some((r, i) => op.is0(r[i])) ? null : triangle(all, op);
    if (side) return (complex ? fromCRows : fromRows)(triangleInv(all, side, op));
    if (M().isComplex(v)) {
      const f = clu(crowsOf(v));
      const eye = identity(rows.length).map((r) => r.map((t) => [t, 0]));
      const odd = singular(crowsOf(v), () => f.lu.map((r, i) => r[i]));
      return fromCRows(odd || cluSolve(f, eye));
    }
    const f = lu(rows);
    const odd = singular(rows, () => f.lu.map((r, i) => r[i]));
    return fromRows(odd || luSolve(f, identity(rows.length)));
  };

  // ----- least squares: Householder QR with column pivoting -----
  // x that makes |A x - b| smallest, for A with at least as many rows as columns. Each column of b in turn. The
  // reflectors are those of LAPACK's dgeqr2. Each step first brings the column with the largest norm left to its place
  // (Businger and Golub), so the diagonal of R falls, and the rank is the count of its values above
  // max(m, n) eps |R(1, 1)|. With dependent columns x is a basic answer, as MATLAB gives: the columns past the rank get
  // 0. A and b are first scaled by powers of 2^500, so no square overflows or becomes 0. A value of A that is not
  // finite gives NaN.
  const STEP = 2 ** 500;
  // k that takes big times 2^(500 k) into 2^-500 to 2^500. 0 for 0 and for values already there.
  const stepsOf = (big) => {
    let k = 0;
    let s = big;
    if (s === 0) return 0;
    while (s > STEP) { s /= STEP; k -= 1; }
    while (s < 1 / STEP) { s *= STEP; k += 1; }
    return k;
  };
  // t times 2^(500 k), one step at a time, so only a result out of range overflows.
  const stepped = (t, k) => {
    let out = t;
    for (let i = 0; i < k; i++) out *= STEP;
    for (let i = 0; i > k; i--) out /= STEP;
    return out;
  };
  // What a solve has to say besides its answer: [{ code, n, count }]. A \ b with dependent columns notes rankdef, with
  // the rank n and the count of columns, where MATLAB warns of a rank deficient matrix. The page shows the notes.
  // An integral that stops before its tolerance notes quadtol (solve.js). takeNotes gives the list and empties it. At most 20
  // are kept between two reads.
  let notes = [];
  let lastRank = 0;
  const note = (code, n = 0, count = 0) => { if (notes.length < 20) notes.push({ code, n, count }); };
  const takeNotes = () => {
    const out = notes;
    notes = [];
    return out;
  };
  const lstsq = (rows, b, eps = EPS) => {
    const m = rows.length;
    const n = rows[0].length;
    const nb = b[0].length;
    let big = 0;
    let finite = true;
    for (const r of rows) for (const t of r) { if (!Number.isFinite(t)) finite = false; else if (Math.abs(t) > big) big = Math.abs(t); }
    lastRank = n;
    if (!finite) return Array.from({ length: n }, () => new Array(nb).fill(NaN));
    let bigB = 0;
    for (const r of b) for (const t of r) if (Number.isFinite(t) && Math.abs(t) > bigB) bigB = Math.abs(t);
    const ka = stepsOf(big);
    const kb = stepsOf(bigB);
    const a = rows.map((r) => r.map((t) => stepped(t, ka)));
    const y = b.map((r) => r.map((t) => stepped(t, kb)));
    const perm = Array.from({ length: n }, (_, j) => j);
    const diag = [];
    let tol = 0;
    for (let k = 0; k < n; k++) {
      // The column with the largest norm from row k down comes to place k. The first one wins a tie.
      let best = -1;
      let p = k;
      for (let j = k; j < n; j++) {
        let s = 0;
        for (let i = k; i < m; i++) s += a[i][j] * a[i][j];
        if (s > best) { best = s; p = j; }
      }
      if (p !== k) {
        for (const r of a) { const t = r[k]; r[k] = r[p]; r[p] = t; }
        const t = perm[k]; perm[k] = perm[p]; perm[p] = t;
      }
      // The last row has one value left in its column, and needs no reflector.
      const norm = k === m - 1 ? Math.abs(a[k][k]) : Math.sqrt(best);
      if (k === 0) tol = Math.max(m, n) * eps * norm;
      // The columns left depend on the ones taken: the rank is k.
      if (!(norm > tol)) break;
      if (k === m - 1) { diag.push(a[k][k]); continue; }
      // The reflector that sends column k below the diagonal to one value.
      const alpha = a[k][k] > 0 ? -norm : norm;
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
    // R x = Q' b on the columns taken, from the last row up. Each value goes back to its column and to its scale.
    const rank = diag.length;
    lastRank = rank;
    const x = Array.from({ length: n }, () => new Array(nb).fill(0));
    for (let c = 0; c < nb; c++) {
      const z = new Array(rank);
      for (let i = rank - 1; i >= 0; i--) {
        let t = y[i][c];
        for (let k = i + 1; k < rank; k++) t -= a[i][k] * z[k];
        z[i] = t / diag[i];
      }
      for (let i = 0; i < rank; i++) x[perm[i]][c] = stepped(z[i], ka - kb);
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
  // The steps of lstsq: column pivoting, the rank, the scale.
  const clstsq = (rows, b) => {
    const m = rows.length;
    const n = rows[0].length;
    const nb = b[0].length;
    let big = 0;
    let finite = true;
    for (const r of rows) for (const t of r) for (const part of t) { if (!Number.isFinite(part)) finite = false; else if (Math.abs(part) > big) big = Math.abs(part); }
    lastRank = n;
    if (!finite) return Array.from({ length: n }, () => Array.from({ length: nb }, () => [NaN, NaN]));
    let bigB = 0;
    for (const r of b) for (const t of r) for (const part of t) if (Number.isFinite(part) && Math.abs(part) > bigB) bigB = Math.abs(part);
    const ka = stepsOf(big);
    const kb = stepsOf(bigB);
    const a = rows.map((r) => r.map((t) => [stepped(t[0], ka), stepped(t[1], ka)]));
    const y = b.map((r) => r.map((t) => [stepped(t[0], kb), stepped(t[1], kb)]));
    const perm = Array.from({ length: n }, (_, j) => j);
    const diag = [];
    let tol = 0;
    for (let k = 0; k < n; k++) {
      let best = -1;
      let p = k;
      for (let j = k; j < n; j++) {
        let s = 0;
        for (let i = k; i < m; i++) s += a[i][j][0] * a[i][j][0] + a[i][j][1] * a[i][j][1];
        if (s > best) { best = s; p = j; }
      }
      if (p !== k) {
        for (const r of a) { const t = r[k]; r[k] = r[p]; r[p] = t; }
        const t = perm[k]; perm[k] = perm[p]; perm[p] = t;
      }
      const norm = Math.sqrt(best);
      if (k === 0) tol = Math.max(m, n) * EPS * norm;
      if (!(norm > tol)) break;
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
    const rank = diag.length;
    lastRank = rank;
    const x = Array.from({ length: n }, () => Array.from({ length: nb }, () => [0, 0]));
    for (let c = 0; c < nb; c++) {
      const z = new Array(rank);
      for (let i = rank - 1; i >= 0; i--) {
        let t = y[i][c];
        for (let k = i + 1; k < rank; k++) t = csub(t, cmul(a[i][k], z[k]));
        z[i] = cdiv(t, diag[i]);
      }
      for (let i = 0; i < rank; i++) x[perm[i]][c] = [stepped(z[i][0], ka - kb), stepped(z[i][1], ka - kb)];
    }
    return x;
  };

  // A \ B: LU for a square A, and least squares by QR for the others, as MATLAB. A number on the left divides.
  // With dependent columns, or fewer rows than columns, the answer is a basic one (lstsq).
  // eps: the one of the class of A, for the rank.
  const mldivide = (a, b, fail, turn = false, eps = EPS) => {
    const mm = M();
    const [ra, ca] = shapeOf(a);
    const [rb, cb] = shapeOf(b);
    if (!mm.isMat(a)) return mm.isComplex(b) ? mm.cmap2(C().div, b, a) : each(b, (t) => t / a);
    if (ra !== rb) fail('solve', '\\');
    if (!ra || !ca || !cb) return mm.tidy(new mm.Mat(ca, cb));
    const complex = mm.isComplex(a) || mm.isComplex(b);
    if (ra === ca) {
      const spoiled = [a, b].some((v) => [mm.values(v), mm.imagOf(v)].some((part) => !part.every(Number.isFinite)));
      if (complex && !mm.isComplex(a) && (spoiled || lu(rowsOf(a)).lu.some((r, i) => r[i] === 0))) {
        // A real A that is singular, or a value that is not finite, takes the real and the imaginary parts of b apart.
        const [re, im] = [mm.realOf(b), mm.isMat(b) ? new mm.Mat(rb, cb, mm.imagOf(b)) : mm.imagOf(b)[0]].map((part) => mldivide(a, part, fail, turn));
        return mm.narrow(mm.cplx(ca, cb, re.data, im.data));
      }
      const op = complex ? PAIR : REAL;
      const all = complex ? crowsOf(a) : rowsOf(a);
      let side = spoiled ? triangle(all, op) : null;
      if (side && turn && all.every((r, i) => r.every((t, j) => i === j || op.is0(t)))) side = 'upper';
      if (side) return (complex ? fromCRows : fromRows)(triangleSolve(all, side, complex ? crowsOf(b) : rowsOf(b), op), ca, cb);
      // A lower triangular matrix with a 0 on its diagonal: MATLAB R2026b goes down the rows, x(i) = (b(i) - sum) /
      // a(i, i), so zeros(2) \ [1; 2] is [Inf; NaN] (tests/matlab_values.json).
      const rows = complex ? null : rowsOf(a);
      if (rows && rows.every((r, i) => r.every((t, j) => j <= i || t === 0)) && rows.some((r, i) => r[i] === 0)) {
        const cols = rowsOf(b);
        const x = rows.map(() => new Array(cb).fill(0));
        for (let q = 0; q < cb; q++) {
          for (let i = 0; i < ra; i++) {
            let t = cols[i][q];
            for (let j = 0; j < i; j++) t -= rows[i][j] * x[j][q];
            x[i][q] = t / rows[i][i];
          }
        }
        return fromRows(x, ca, cb);
      }
      return complex ? fromCRows(cluSolve(clu(crowsOf(a)), crowsOf(b)), ca, cb) : fromRows(luSolve(lu(rowsOf(a)), rowsOf(b)), ca, cb);
    }
    const x = complex ? fromCRows(clstsq(crowsOf(a), crowsOf(b)), ca, cb) : fromRows(lstsq(rowsOf(a), rowsOf(b), eps), ca, cb);
    if (lastRank < Math.min(ra, ca)) note('rankdef', lastRank, Math.min(ra, ca));
    return x;
  };
  // A / B = (B' \ A')', as MATLAB. A number below divides.
  const mrdivide = (a, b, fail, eps = EPS) => {
    const mm = M();
    if (!mm.isMat(b)) return mm.isComplex(a) ? mm.cmap2(C().div, a, b) : each(a, (t) => t / b);
    const t = (v) => (mm.isMat(v) ? mm.transpose(v) : v);
    return t(mldivide(t(b), t(a), (code) => fail(code === 'solve' ? 'solve' : code, '/'), true, eps));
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
  // polyval with complex values: y = y * x + p(k) from y = p(1), as the real one. Each step is a complex product
  // (complex.js mul, NumPy's loop) and a complex sum, as numpy.polyval on complex128. A product with a part that is not
  // finite follows MATLAB's rule (arithmetic.js, lined), so polyval([1i 2], Inf) is 2 + Inf i.
  const cpolyval = (p, x) => {
    const ps = ccolValues(p);
    const mul = A.arithmetic.lined('mul', C().mul);
    return M().cmap1((xr, xi) => {
      let [yr, yi] = ps[0];
      for (let k = 1; k < ps.length; k++) {
        const [tr, ti] = mul(yr, yi, xr, xi);
        yr = tr + ps[k][0];
        yi = ti + ps[k][1];
      }
      return [yr, yi];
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
  // The filter along one lane of complex values: the steps of the real one on pairs, with plain products, Smith's quotients by
  // a(1) when it is not 1, and complex sums.
  const cadd = (x, y) => [x[0] + y[0], x[1] + y[1]];
  const crunFilter = (bs, as, xs, z, back) => {
    const n = bs.length;
    return xs.map((xn) => {
      if (n === 1) return cmul(xn, bs[0]);
      const yn = cadd(z[0], cmul(bs[0], xn));
      const less = (v, k) => (back ? csub(v, cmul(yn, as[k])) : v);
      for (let k = 0; k < n - 2; k++) z[k] = less(cadd(z[k + 1], cmul(xn, bs[k + 1])), k + 1);
      z[n - 2] = less(cmul(xn, bs[n - 1]), n - 1);
      return yn;
    });
  };

  // ----- polyfit: least squares on the Vandermonde matrix, coefficients from the highest power -----
  // [p, S, mu] = polyfit(x, y, n). S has what polyval needs for its errors: R of the QR of the Vandermonde matrix, df, the count
  // of spare points, normr, the norm of what the fit leaves, and rsquared. mu is [mean(x); std(x)], and with it the fit takes
  // (x - mu(1)) / mu(2). The values of a matrix go down its columns, as MATLAB. call(name, values, n) is a call of another function of Alisti.
  const polyfit = (x, y, n, outs, fail, call) => {
    const mm = M();
    if (outs < 2) return [fitted(x, y, n, fail)];
    if (mm.isComplex(x) || mm.isComplex(y)) fail('realonly', 'polyfit');
    let xs = colValues(x);
    const ys = colValues(y);
    let mu = null;
    if (xs.length !== ys.length) fail('interplen', 'polyfit');
    if (outs > 2) {
      mu = [call('mean', [col(xs)])[0], call('std', [col(xs)])[0]];
      xs = xs.map((t) => (t - mu[0]) / mu[1]);
    }
    const p = fitted(col(xs), y, n, fail);
    const V = fromRows(vandermonde(xs, n));
    const ps = colValues(p);
    const normr = norm2(ys.map((v, k) => v - mm.dot2(rowsOf(V)[k], ps)));
    const middle = call('mean', [col(ys)])[0];
    const share = normr / norm2(ys.map((v) => v - middle));
    const S = new mm.Struct(1, 1, ['R', 'df', 'normr', 'rsquared'], [[call('qr', [V, 0], 2)[1], ys.length - (n + 1), normr, 1 - share * share]]);
    return [p, S, ...(mu ? [col(mu)] : [])];
  };
  const fitted = (x, y, n, fail) => {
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
    return row(lstsq(vandermonde(xs, n), ys.map((t) => [t])).map((r) => r[0]));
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
      // p = 0 counts nothing, as MATLAB: n^(1/0) is Inf, or 1 for one value.
      if (kind === 0) return xs.some(Number.isNaN) ? NaN : xs.length === 1 ? 1 : Infinity;
      // Any other p, below 0 too. NaN gives NaN.
      if (typeof kind === 'number') return A.arithmetic.pow(sumPairwise(xs.map((t) => A.arithmetic.pow(Math.abs(t), kind))), 1 / kind);
      fail('normp', 'norm');
    }
    const rows = complex ? crowsOf(v).map((r) => r.map(([q, t]) => C().abs(q, t))) : rowsOf(v);
    // The largest sum of a column, or of a row. An empty matrix has none: its norm is 0, as MATLAB's.
    const largest = (sums) => sums.reduce((m, t) => Math.max(m, t), 0);
    if (kind === 1) return largest((rows.length ? rows[0] : []).map((_, j) => sumPairwise(rows.map((r) => Math.abs(r[j])))));
    if (kind === Infinity || kind === 'inf' || kind === 'Inf') return largest(rows.map((r) => sumPairwise(r.map(Math.abs))));
    if (kind === 'fro') return norm2(complex ? parts : colValues(v));
    // The 2-norm of a matrix: its largest singular value (eigen.js).
    if (kind === 2) return A.eigen.norm2(v);
    fail('normp', 'norm');
    return 0;
  };

  // ----- fzero: MATLAB's search for a sign change, then Brent's method, to TolX = tol (eps) -----
  // It gives [x, fx, flag, passes of the search, steps, calls of f]. The flag is 1 for a root, -3 when the search meets a value
  // of f that is not finite, -4 when it meets a complex one, -6 when it finds no change of sign, and -5 when |f| grew: a
  // pole, not a root.
  const EPS = 2 ** -52;
  const fzero = (call, x0, fail, tol = EPS) => {
    let calls = 0;
    let passes = 0;
    let steps = 0;
    // The handle must give one number.
    const real = (v) => {
      const mm = M();
      if (mm.isComplex(v)) fail('realonly', 'fzero');
      if (mm.isMat(v) && v.data.length === 1) return v.data[0];
      if (typeof v !== 'number') fail('fzeroval', 'fzero');
      return v;
    };
    const f = (t) => { calls += 1; return real(call(t)); };
    // The search ends at a complex value, which is null here.
    const seek = (t) => {
      calls += 1;
      const v = call(t);
      return M().isComplex(v) && M().numel(v) === 1 ? null : real(v);
    };
    const stopped = (y, t) => (y === null ? -4 : !Number.isFinite(y) ? -3 : !Number.isFinite(t) ? -6 : 0);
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
      // As MATLAB, the function must give a finite value at both ends.
      if (!Number.isFinite(fa) || !Number.isFinite(fb)) fail('fzerox', 'fzero');
      if (fa === 0) return [a, fa, 1, 0, 0, calls];
      if (fb === 0) return [b, fb, 1, 0, 0, calls];
      if ((fa > 0) === (fb > 0)) fail('fzerosign', 'fzero');
    } else {
      const x = x0s[0];
      const fx = f(x);
      if (fx === 0) return [x, fx, 1, 0, 0, calls];
      if (!Number.isFinite(fx)) fail('fzerox', 'fzero');
      let dx = x !== 0 ? x / 50 : 1 / 50;
      // A step below the normal range stops growing (5e-324 times sqrt(2) is 5e-324 again), and the search would
      // never end. So the first step is at least the smallest normal number, with the sign of x.
      if (Math.abs(dx) < 2 ** -1022) dx = x < 0 ? -(2 ** -1022) : 2 ** -1022;
      const twosqrt = Math.sqrt(2);
      a = x; fa = fx; b = x; fb = fx;
      // As MATLAB, the search stops at a NaN, an Inf or a complex value and gives NaN.
      while ((fa > 0) === (fb > 0)) {
        passes += 1;
        dx *= twosqrt;
        a = x - dx;
        fa = seek(a);
        if (stopped(fa, a)) return [NaN, NaN, stopped(fa, a), passes, 0, calls];
        if ((fa > 0) !== (fb > 0)) break;
        b = x + dx;
        fb = seek(b);
        if (stopped(fb, b)) return [NaN, NaN, stopped(fb, b), passes, 0, calls];
      }
    }
    const most = Math.max(Math.abs(fa), Math.abs(fb));
    let fc = fb;
    let c = 0;
    let d = 0;
    let e = 0;
    while (fb !== 0 && a !== b) {
      if ((fb > 0) === (fc > 0)) { c = a; fc = fa; d = b - a; e = d; }
      if (Math.abs(fc) < Math.abs(fb)) { a = b; b = c; c = a; fa = fb; fb = fc; fc = fa; }
      const m = 0.5 * (c - b);
      const toler = 2.0 * tol * Math.max(Math.abs(b), 1.0);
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
      steps += 1;
    }
    return [b, fb, Math.abs(fb) <= most ? 1 : -5, passes, steps, calls];
  };

  // ----- roots and gaps for the solvers of solve.js -----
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
  A.numeric = {
    polyval, polyfit, interp1, conv, conv2, filter, det, inv, mldivide, mrdivide, norm, fzero, lu, luSolve, lstsq, root5, epsOf,
    clu, cluSolve, rowsOf, fromRows, crowsOf, fromCRows, norm2, note, takeNotes, rankOf: () => lastRank,
  };
})(globalThis.Alisti = globalThis.Alisti || {});
