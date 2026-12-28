/*
  Alisti Linear Algebra

  Copyright (c) 2026, Augusto Damasceno.
  All rights reserved.

  SPDX-License-Identifier: BSD-2-Clause
*/
/* rank, pinv, expm, lu, qr, chol, cond, null, orth and the power of a matrix, with MATLAB's names, call forms and
 * defaults. Needs matrix.js, complex.js, numeric.js and
 * eigen.js. Tests: alisti/tests/linalg.test.js and test_linalg.py, against linalg_ref.py (the same steps in Python),
 * NumPy and the exact values (mpmath).
 * - rank(A) and rank(A, tol): the singular values of svd above tol. MATLAB's default tol is
 *   max(size(A)) * eps(norm(A)), norm(A) being the largest singular value.
 * - pinv(A) and pinv(A, tol): V(:, 1:r) * diag(1 ./ s(1:r)) * U(:, 1:r)' from [U, S, V] = svd(A, 'econ'), with r the
 *   singular values above tol (the same default). As numpy.linalg.pinv: each row of U' times 1 / s first, then the
 *   product (by Dot2, as A * B).
 * - expm(A): scaling and squaring with Padé approximants, Algorithm 5.1 of Al-Mohy and Higham (2009). As SciPy's
 *   expm, the norms are exact 1-norms (the matrices here are small), and the tests of lines 5, 13, 22 and 33 of the
 *   paper (the size of p_m(|A|)) are left out. A diagonal A gives exp of its diagonal, as MATLAB's expm.
 *   No log2 or power is taken: each test d_k <= theta becomes ||A^k||_1 <= theta^k, with theta^k rounded once, and
 *   each ceil(log2(x)) a search over powers of 2. So the steps give the same bits everywhere.
 * - A^p: for a whole p, repeated squaring in the order of numpy.linalg.matrix_power, each product by Dot2, and A^-p is
 *   inv(A)^p. For any other p, V * D^p / V from [V, D] = eig(A) (V * D^p * V' when A = A'). When the columns of V are
 *   nearly dependent (cond(V, 1) above 1000), as for [1 1; 0 1], which has one eigenvector, the power comes from the
 *   Schur form, by the method of Higham and Lin (2011): square roots of T until it is near I, a Padé approximant of
 *   (I - X)^p, and squarings, with the powers of the diagonal written again after each one. s^A is expm(log(s) * A).
 * - lu(A): the LU with partial pivoting of A \ b (numeric.js), for any size.
 * - qr(A): Householder reflectors with LAPACK's signs (dgeqr2, dlarfg), as MATLAB and numpy.linalg.qr: R(k, k) has the
 *   sign opposite to the value it replaces, and a column already 0 below the diagonal stays as it is. The length of
 *   each column is by Dot2 (norm2 of numeric.js).
 * - chol(A): column by column, as LAPACK's dpotf2, each sum by Dot2.
 * - cond(A): the largest singular value over the smallest; cond(A, p) is norm(A, p) * norm(inv(A), p).
 * - null(A) and orth(A): the columns of V past the rank, and those of U up to it, from svd, with the tol of rank. */
(function (A) {
  'use strict';
  const M = () => A.matrix;
  const C = () => A.complex;

  // x times 2^-e, in steps of 2^-1000 or 2^1000, so no power of 2 overflows.
  const ldexp = (x, e) => {
    let y = x;
    let k = e;
    while (k > 1000) { y *= 2 ** -1000; k -= 1000; }
    while (k < -1000) { y *= 2 ** 1000; k += 1000; }
    return y * 2 ** -k;
  };
  // MATLAB's default tol for rank and pinv: max(size(A)) * eps(largest singular value).
  const defaultTol = (r, c, top) => Math.max(r, c) * A.numeric.epsOf(top);
  // Smith's quotients and plain products of pairs [re, im], as numeric.js.
  const cmul = (x, y) => C().mulPlain(x[0], x[1], y[0], y[1]);
  const cdiv = (x, y) => C().div(x[0], x[1], y[0], y[1]);
  // tol: one real number. Logical and char values count as numbers.
  const tolOf = (t, name, fail) => {
    const mm = M();
    if (mm.isStr(t) || mm.isFn(t) || mm.isComplex(t) || mm.numel(t) !== 1) fail('tol', name);
    return mm.values(mm.toDouble(t))[0];
  };
  const finite = (v) => {
    const mm = M();
    return mm.values(v).every(Number.isFinite) && mm.imagOf(v).every(Number.isFinite);
  };

  // rank(A) and rank(A, tol).
  const rank = (v, tol, fail) => {
    const mm = M();
    const a = mm.toDouble(v);
    if (!finite(a)) fail('finite', 'rank');
    const t = tol === undefined ? undefined : tolOf(tol, 'rank', fail);
    const [r, c] = mm.shape(a);
    if (!r || !c) return 0;
    const s = mm.values(A.eigen.svd(a, 1, undefined, fail)[0]);
    const limit = t === undefined ? defaultTol(r, c, s[0]) : t;
    let count = 0;
    for (const x of s) if (x > limit) count += 1;
    return count;
  };

  // The values of a matrix (or number) as rows of [re] and [im].
  const parts = (v) => {
    const mm = M();
    const [r, c] = mm.shape(v);
    const re = mm.values(v);
    const im = mm.imagOf(v);
    return [Array.from({ length: r }, (_, i) => Array.from(re.subarray(i * c, (i + 1) * c))),
      Array.from({ length: r }, (_, i) => Array.from(im.subarray(i * c, (i + 1) * c)))];
  };
  const build = (re, im, r, c, complex) => {
    const mm = M();
    const d = Float64Array.from(re.flat());
    return complex ? mm.cplx(r, c, d, Float64Array.from(im.flat())) : new mm.Mat(r, c, d);
  };

  // pinv(A) and pinv(A, tol): n × m for an m × n A.
  const pinv = (v, tol, fail) => {
    const mm = M();
    const a = mm.toDouble(v);
    const t = tol === undefined ? undefined : tolOf(tol, 'pinv', fail);
    const [m, n] = mm.shape(a);
    if (!m || !n) return new mm.Mat(n, m);
    if (!finite(a)) return mm.tidy(new mm.Mat(n, m, new Float64Array(m * n).fill(NaN)));
    const [U, S, V] = A.eigen.svd(a, 3, 'econ', fail);
    const k = Math.min(m, n);
    const s = Array.from({ length: k }, (_, i) => (mm.isMat(S) ? S.data[i * S.cols + i] : S));
    const limit = t === undefined ? defaultTol(m, n, s[0]) : t;
    let r = 0;
    while (r < k && s[r] > limit) r += 1;
    if (!r) return mm.tidy(new mm.Mat(n, m));
    const complex = mm.isComplex(a);
    const [ur, ui] = parts(U);
    const [vr, vi] = parts(V);
    // W = diag(1 ./ s) * U(:, 1:r)': row i is conj(U(:, i)) times 1 / s(i).
    const inv = s.slice(0, r).map((x) => 1 / x);
    const wr = inv.map((f, i) => ur.map((row) => f * row[i]));
    const wi = inv.map((f, i) => ui.map((row) => -(f * row[i])));
    const left = build(vr.map((row) => row.slice(0, r)), vi.map((row) => row.slice(0, r)), n, r, complex);
    const right = build(wr, wi, r, m, complex);
    const out = mm.matmul(left, right);
    if (out === 'big') fail('big', 'pinv');
    return mm.isMat(out) ? mm.narrow(out) : out;
  };

  // ----- expm -----
  // theta_m of Al-Mohy and Higham (2009), Table 3.1, and the powers the tests need, each rounded once from the
  // exact power of the decimal value.
  const THETA13 = 4.25;
  const POW = {
    3: { 4: 5.0031630456006655e-08, 6: 1.1190950742656221e-11 },
    5: { 4: 0.004158371815587934, 6: 0.00026815443116884287 },
    7: { 6: 0.7370342020997932, 8: 0.6657587081002619 },
    9: { 6: 85.24012158171844, 8: 375.13888276025665 },
    13: { 6: 5892.961181640625, 8: 106441.61134338379, 10: 1922601.6048898697 },
  };
  // The coefficients b_j = (2m - j)! / (j! (m - j)!) of the numerator p_m of the [m/m] Padé approximant of e^x
  // (the usual ones times (2m)! / m!, which leaves p_m / q_m the same). Each is a double exactly.
  const B = {
    3: [120, 60, 12, 1],
    5: [30240, 15120, 3360, 420, 30, 1],
    7: [17297280, 8648640, 1995840, 277200, 25200, 1512, 56, 1],
    9: [17643225600, 8821612800, 2075673600, 302702400, 30270240, 2162160, 110880, 3960, 90, 1],
    13: [64764752532480000, 32382376266240000, 7771770303897600, 1187353796428800, 129060195264000, 10559470521600,
      670442572800, 33522128640, 1323241920, 40840800, 960960, 16380, 182, 1],
  };
  // 1 / |c_{2m+1}| = (2m)! (2m + 1)! / (m!)^2, c_{2m+1} being the first term of the error of r_m (the paper's ell).
  const CINV = { 3: 100800, 5: 10059033600, 7: 4487938430976000, 9: 5.914384781877412e+21, 13: 1.1325077560602111e+35 };

  const absAt = (v, t) => {
    const mm = M();
    return mm.isComplex(v) ? C().abs(v.data[t], v.imag[t]) : Math.abs(v.data[t]);
  };
  // The 1-norm: the largest sum of |values| down a column, each sum in row order. NaN when a sum is NaN.
  const norm1 = (v) => {
    let best = 0;
    for (let j = 0; j < v.cols; j++) {
      let s = 0;
      for (let i = 0; i < v.rows; i++) s += absAt(v, i * v.cols + j);
      if (s > best || Number.isNaN(s)) best = s;
    }
    return best;
  };
  // e with 2^e <= x < 2^(e + 1), for x > 0 and finite.
  const expOf = (x) => {
    let e = 0;
    let p = 1;
    while (p * 2 <= x) { p *= 2; e += 1; }
    while (p > x) { p /= 2; e -= 1; }
    return e;
  };
  // ell(A, m) of the paper: the smallest k >= 0 with |c_{2m+1}| ||(|A|)^(2m+1)||_1 / ||A||_1 <= u 2^(2mk), u = 2^-53.
  // ||(|A|)^p||_1 is the largest value of e' |A|^p, a row of ones times |A| p times. So that nothing overflows, |A|
  // is first scaled by 2^-e (e from ||A||_1), and the row by 2^-500 each time it passes 2^500; E keeps the scale.
  const ell = (a, m) => {
    const n = a.rows;
    const p = 2 * m + 1;
    const n1 = norm1(a);
    if (!(n1 > 0)) return 0;
    const e = expOf(n1);
    const abs = Array.from({ length: n * n }, (_, t) => ldexp(absAt(a, t), e));
    let w = new Array(n).fill(1);
    let E = 0;
    for (let step = 0; step < p; step++) {
      const next = new Array(n).fill(0);
      for (let j = 0; j < n; j++) {
        let s = 0;
        for (let i = 0; i < n; i++) s += w[i] * abs[i * n + j];
        next[j] = s;
      }
      w = next;
      let top = 0;
      for (const x of w) if (x > top) top = x;
      if (top > 2 ** 500) { w = w.map((x) => x * 2 ** -500); E += 500; }
    }
    let top = 0;
    for (const x of w) if (x > top || Number.isNaN(x)) top = x;
    if (!(top > 0)) return 0;
    // alpha = |c| ||(|A|)^p|| / ||A|| is this quotient times 2^F.
    const q = top / (ldexp(n1, e) * CINV[m]);
    const F = E + (p - 1) * e;
    // alpha / u <= 2^(2mk), that is q <= 2^(2mk - F - 53).
    let k = 0;
    while (!(ldexp(q, 2 * m * k - F - 53) <= 1)) k += 1;
    return k;
  };

  // Value by value: c0 X0 + c1 X1 + ..., in that order, plus d on the diagonal. Complex when any X is.
  const comb = (terms, d = 0) => {
    const mm = M();
    const [, first] = terms[0];
    const size = first.rows * first.cols;
    const complex = terms.some(([, x]) => mm.isComplex(x));
    const re = new Float64Array(size);
    const im = complex ? new Float64Array(size) : null;
    terms.forEach(([c, x], k) => {
      const xi = mm.imagOf(x);
      for (let t = 0; t < size; t++) {
        re[t] = k ? re[t] + c * x.data[t] : c * x.data[t];
        if (complex) im[t] = k ? im[t] + c * xi[t] : c * xi[t];
      }
    });
    if (d) for (let i = 0; i < first.rows; i++) re[i * first.cols + i] += d;
    return complex ? mm.cplx(first.rows, first.cols, re, im) : new mm.Mat(first.rows, first.cols, re);
  };
  // Two matrices of one size, value by value.
  const zip = (a, b, f) => {
    const mm = M();
    const complex = mm.isComplex(a) || mm.isComplex(b);
    const re = a.data.map((x, t) => f(x, b.data[t]));
    if (!complex) return new mm.Mat(a.rows, a.cols, re);
    const ai = mm.imagOf(a);
    const bi = mm.imagOf(b);
    return mm.cplx(a.rows, a.cols, re, ai.map((x, t) => f(x, bi[t])));
  };
  // X times 2^-e, value by value: exact, but where a value falls below the normal range.
  const scaled = (x, e) => {
    const mm = M();
    const re = x.data.map((t) => ldexp(t, e));
    return mm.isComplex(x) ? mm.cplx(x.rows, x.cols, re, x.imag.map((t) => ldexp(t, e))) : new mm.Mat(x.rows, x.cols, re);
  };

  // e^x from expm1, within 2 ULP: the same steps in Python give the same bits, since numpy.expm1 is the same code as
  // the browser's, and its exp is not.
  const expE = (x) => {
    if (x >= 0) return Math.expm1(x) + 1;
    if (x > -700) return 1 / (Math.expm1(-x) + 1);
    const h = 1 / (Math.expm1(-x / 2) + 1);
    return h * h;
  };
  // t (e^b - e^a) / (b - a) for real values, with no cancellation: t e^hi expm1(lo - hi) / (lo - hi), and t e^a when
  // a = b. When e^hi is out of range it goes in as two factors e^(hi / 2), so a huge or a tiny t can bring it back.
  const slopeTimes = (t, a, b) => {
    if (t === 0) return 0;
    const hi = Math.max(a, b);
    const d = Math.min(a, b) - hi;
    const ratio = d === 0 ? 1 : Math.expm1(d) / d;
    const e = expE(hi);
    if (e > 2 ** -1000 && e < Infinity) return t * (e * ratio);
    const h = expE(hi / 2);
    return ((t * h) * h) * ratio;
  };
  // The same for complex values, pairs [re, im], with p the one of a and b with the larger real part. Far apart, the
  // plain quotient loses nothing and each exp takes its own value. Close, e^p expm1(d) / d with d = q - p and
  // expm1(x + iy) = expm1(x) cos(y) - 2 sin(y / 2)^2 + i e^x sin(y), whose two real terms have one sign.
  const cslopeTimes = (t, a, b) => {
    if (t[0] === 0 && t[1] === 0) return [0, 0];
    const [p, q] = a[0] >= b[0] ? [a, b] : [b, a];
    const d = [q[0] - p[0], q[1] - p[1]];
    const ep = C().exp(p[0], p[1]);
    if (d[0] === 0 && d[1] === 0) return cmul(t, ep);
    if (Math.abs(d[0]) + Math.abs(d[1]) >= 1) {
      const eq = C().exp(q[0], q[1]);
      return cmul(t, cdiv([eq[0] - ep[0], eq[1] - ep[1]], d));
    }
    const s = Math.sin(d[1] / 2);
    const em = [Math.expm1(d[0]) * Math.cos(d[1]) - 2 * s * s, Math.exp(d[0]) * Math.sin(d[1])];
    return cmul(t, cmul(ep, cdiv(em, d)));
  };
  const hasNaN = (v) => {
    const mm = M();
    return mm.values(v).some(Number.isNaN) || mm.imagOf(v).some(Number.isNaN);
  };

  // e^A of a square A.
  // plain: no second try on a balanced A (finish).
  const expm = (v, fail, plain = false) => {
    const mm = M();
    const a0 = mm.toDouble(v);
    const [r, c] = mm.shape(a0);
    if (r !== c) fail('square', 'expm');
    // A NaN or an infinite value in A makes every value NaN, as MATLAB.
    if (!finite(a0)) return mm.tidy(new mm.Mat(r, r, new Float64Array(r * r).fill(NaN)));
    if (!r) return new mm.Mat(0, 0);
    const n = r;
    const complex = mm.isComplex(a0);
    const re = mm.values(a0);
    const im = mm.imagOf(a0);
    // A diagonal A (1 × 1 too): exp of each value on the diagonal, as MATLAB's expm.
    let diagonal = true;
    for (let t = 0; t < n * n && diagonal; t++) if (t % (n + 1) && (re[t] !== 0 || im[t] !== 0)) diagonal = false;
    if (diagonal) {
      const dr = new Float64Array(n * n);
      const di = new Float64Array(n * n);
      for (let i = 0; i < n; i++) {
        const t = i * (n + 1);
        if (complex) [dr[t], di[t]] = C().exp(re[t], im[t]);
        else dr[t] = Math.exp(re[t]);
      }
      return mm.tidy(complex ? mm.narrow(mm.cplx(n, n, dr, di)) : new mm.Mat(n, n, dr));
    }
    // A lower triangular A goes as its transpose, which is upper triangular: e^(A.') is (e^A).'. The LU of the
    // approximant leaves an upper triangular matrix as it is, and a lower one loses its zeros to the pivoting.
    let low = true;
    for (let i = 0; i < n && low; i++) for (let j = i + 1; j < n; j++) if (re[i * n + j] !== 0 || im[i * n + j] !== 0) low = false;
    if (low) {
      const turned = expm(mm.transpose(a0), fail);
      return mm.isMat(turned) ? mm.transpose(turned) : turned;
    }
    const a = complex ? mm.cplx(n, n, Float64Array.from(re), Float64Array.from(im)) : new mm.Mat(n, n, Float64Array.from(re));
    const mul = (x, y) => {
      const out = mm.matmul(x, y);
      if (out === 'big') fail('big', 'expm');
      return out;
    };
    // A triangular A: the squarings lose its diagonal when a value off the diagonal is huge, since 1 + 2^-s is 1. So
    // after the approximant and after each squaring the diagonal of X and the first diagonal beside it are put back
    // from their exact formulas (Al-Mohy and Higham 2009, Code Fragment 2.1): e^a, and t (e^b - e^a) / (b - a).
    let upper = true;
    for (let i = 1; i < n && upper; i++) for (let j = 0; j < i; j++) if (re[i * n + j] !== 0 || im[i * n + j] !== 0) upper = false;
    // band(X, e): X with those values of e^(A 2^-e).
    const band = (X, e) => {
      if (!upper) return X;
      const xr = Float64Array.from(X.data);
      const xi = Float64Array.from(mm.imagOf(X));
      const at = (t) => [ldexp(re[t], e), ldexp(im[t], e)];
      for (let i = 0; i < n; i++) {
        const t = i * (n + 1);
        if (complex) [xr[t], xi[t]] = C().exp(...at(t));
        else xr[t] = expE(at(t)[0]);
      }
      for (let i = 0; i + 1 < n; i++) {
        const t = i * n + i + 1;
        const p = at(i * (n + 1));
        const q = at((i + 1) * (n + 1));
        if (complex) [xr[t], xi[t]] = cslopeTimes(at(t), p, q);
        else xr[t] = slopeTimes(at(t)[0], p[0], q[0]);
      }
      // Below the diagonal e^A is 0. A product of 0 and Inf would leave NaN there.
      for (let i = 1; i < n; i++) for (let j = 0; j < i; j++) { xr[i * n + j] = 0; xi[i * n + j] = 0; }
      return complex ? mm.cplx(n, n, xr, xi) : new mm.Mat(n, n, xr);
    };
    // A NaN where A is finite came from Inf - Inf or 0 times Inf in a product. Then A is balanced first, as eig does:
    // B = D^-1 A D with D a diagonal of powers of 2, so e^A = D e^B D^-1, value (i, j) times d(i) / d(j).
    const finish = (X) => {
      const out = mm.isMat(X) ? mm.narrow(X) : X;
      if (plain || !hasNaN(out)) return out;
      const hr = Array.from({ length: n }, (_, i) => Array.from({ length: n }, (_, j) => re[i * n + j]));
      const hi = Array.from({ length: n }, (_, i) => Array.from({ length: n }, (_, j) => im[i * n + j]));
      const scale = complex ? A.eigen.cbalance(hr, hi) : A.eigen.balance(hr);
      if (scale.every((x) => x === 1)) return out;
      const br = Float64Array.from(hr.flat());
      const Y = expm(complex ? mm.cplx(n, n, br, Float64Array.from(hi.flat())) : new mm.Mat(n, n, br), fail, true);
      if (!mm.isMat(Y) || hasNaN(Y)) return out;
      const steps = scale.map(expOf);
      const yr = Float64Array.from(Y.data, (x, t) => ldexp(x, steps[t % n] - steps[Math.floor(t / n)]));
      if (!mm.isComplex(Y)) return new mm.Mat(n, n, yr);
      return mm.narrow(mm.cplx(n, n, yr, Float64Array.from(Y.imag, (x, t) => ldexp(x, steps[t % n] - steps[Math.floor(t / n)]))));
    };
    const A2 = mul(a, a);
    const A4 = mul(A2, A2);
    const A6 = mul(A2, A4);
    const n4 = norm1(A4);
    const n6 = norm1(A6);
    // A power of A up to the sixth has overflowed, or the sums of ||A||_1 have: the norms below cannot pick m and s,
    // and the search for s never ended when ||A||_1 was Inf. Then e^A = (e^(A 2^-t))^(2^t), with t the power of 2
    // that brings ||A 2^-t||_1 below 2. That scaling is exact, but for values that fall below the normal range.
    if (!Number.isFinite(n4) || !Number.isFinite(n6) || !Number.isFinite(norm1(a))) {
      // A = A' has no need of the powers: e^A = V e^D V' from [V, D] = eig(A). A real A in real sums, so that an
      // e^d past the largest double gives Inf and not NaN.
      if (hermitian(a)) {
        if (mm.isComplex(a)) return viaEig(a, (p) => [Math.exp(p), 0], fail).X;
        const [V, D] = A.eigen.eig(a, 2, (code) => fail(code, 'eig'));
        const w = Array.from({ length: n }, (_, k) => Math.exp(D.data[k * n + k]));
        const out = new Float64Array(n * n);
        for (let i = 0; i < n; i++) {
          for (let j = 0; j < n; j++) {
            let sum = 0;
            for (let k = 0; k < n; k++) sum += (V.data[i * n + k] * w[k]) * V.data[j * n + k];
            out[i * n + j] = sum;
          }
        }
        return mm.tidy(new mm.Mat(n, n, out));
      }
      const high = norm1(scaled(a, 64));
      let t = 64;
      while (ldexp(high, t - 64) >= 2) t += 1;
      let X = expm(scaled(a, t), fail);
      for (let k = 0; k < t; k++) X = band(mul(X, X), t - 1 - k);
      return finish(X);
    }
    // U and V of (3.4) for m = 3, 5, 7, 9: U = A (b_m A_{m-1} + ... + b_1 I), V = b_{m-1} A_{m-1} + ... + b_0 I.
    const small = (m, powers) => {
      const b = B[m];
      const odd = [];
      const even = [];
      for (let k = powers.length - 1; k >= 0; k--) {
        odd.push([b[2 * k + 3], powers[k]]);
        even.push([b[2 * k + 2], powers[k]]);
      }
      return [mul(a, comb(odd, b[1])), comb(even, b[0])];
    };
    let uv = null;
    let s = 0;
    if (n4 <= POW[3][4] && n6 <= POW[3][6] && ell(a, 3) === 0) uv = small(3, [A2]);
    else if (n4 <= POW[5][4] && n6 <= POW[5][6] && ell(a, 5) === 0) uv = small(5, [A2, A4]);
    let n8 = 0;
    let A8 = null;
    if (!uv) {
      A8 = mul(A4, A4);
      n8 = norm1(A8);
      if (n6 <= POW[7][6] && n8 <= POW[7][8] && ell(a, 7) === 0) uv = small(7, [A2, A4, A6]);
      else if (n6 <= POW[9][6] && n8 <= POW[9][8] && ell(a, 9) === 0) uv = small(9, [A2, A4, A6, A8]);
    }
    if (!uv) {
      // m = 13. s: the smallest s >= 0 with 2^-s eta5 <= theta13, eta5 = min(max(d6, d8), max(d8, d10)). As a check
      // on the norms: ||A^6|| 2^-6s <= theta13^6 and ||A^8|| 2^-8s <= theta13^8, or the same for 8 and 10. d_k is at
      // most ||A||_1, so ||A||_1 2^-s <= theta13 stops the search too, when a power has overflowed.
      const n10 = norm1(mul(A4, A6));
      const n1 = norm1(a);
      const fits = (x, k, e) => ldexp(x, k * e) <= POW[13][k];
      while (!((fits(n6, 6, s) && fits(n8, 8, s)) || (fits(n8, 8, s) && fits(n10, 10, s)) || ldexp(n1, s) <= THETA13)) s += 1;
      s += ell(scaled(a, s), 13);
      const b = B[13];
      const S1 = scaled(a, s);
      const S2 = scaled(A2, 2 * s);
      const S4 = scaled(A4, 4 * s);
      const S6 = scaled(A6, 6 * s);
      // (3.5).
      const inner = comb([[1, mul(S6, comb([[b[13], S6], [b[11], S4], [b[9], S2]]))], [b[7], S6], [b[5], S4], [b[3], S2]], b[1]);
      const U = mul(S1, inner);
      const V = comb([[1, mul(S6, comb([[b[12], S6], [b[10], S4], [b[8], S2]]))], [b[6], S6], [b[4], S4], [b[2], S2]], b[0]);
      uv = [U, V];
    }
    const [U, V] = uv;
    // (3.6): (V - U) r_m = (V + U), by LU with partial pivoting (numeric.js, as A \ B). Then s squarings.
    let X = band(A.numeric.mldivide(zip(V, U, (x, y) => x - y), zip(U, V, (x, y) => x + y), fail), s);
    for (let k = 0; k < s; k++) X = band(mul(X, X), s - 1 - k);
    return finish(X);
  };

  // ----- the power of a matrix -----
  const product = (x, y, fail) => {
    const out = M().matmul(x, y);
    if (out === 'big') fail('big', '^', M().MAX);
    return out;
  };
  const eyeRows = (n) => Array.from({ length: n }, (_, i) => Array.from({ length: n }, (_, j) => (i === j ? 1 : 0)));
  // A^p of a whole p, in the order of numpy.linalg.matrix_power: A^3 is (A A) A; past 3, A, A^2, A^4... by squaring,
  // and the product of those in the binary digits of p, from the lowest.
  const wholePower = (a, p, fail) => {
    const mm = M();
    if (p === 0) return A.numeric.fromRows(eyeRows(a.rows));
    const base = p < 0 ? A.numeric.inv(a, fail) : a;
    let k = Math.abs(p);
    if (k <= 3) {
      let out = base;
      for (let t = 1; t < k; t++) out = product(out, base, fail);
      return mm.narrow(out);
    }
    let square = null;
    let out = null;
    while (k > 0) {
      square = square === null ? base : product(square, square, fail);
      if (k % 2) out = out === null ? square : product(out, square, fail);
      k = Math.floor(k / 2);
    }
    return mm.narrow(out);
  };
  const hermitian = (a) => {
    const n = a.rows;
    const im = M().imagOf(a);
    for (let i = 0; i < n; i++) {
      for (let j = i; j < n; j++) if (a.data[i * n + j] !== a.data[j * n + i] || im[i * n + j] !== -im[j * n + i]) return false;
    }
    return true;
  };
  // V f(D) V^-1 from [V, D] = eig(A). f takes an eigenvalue as (re, im) and gives [re, im]. V^-1 is V' for A = A'.
  // { X, d }: the result, and the eigenvalues. With a limit, null when cond(V, 1) is above it.
  const viaEig = (a, f, fail, limit = Infinity) => {
    const mm = M();
    const n = a.rows;
    const [V, D] = A.eigen.eig(a, 2, (code) => fail(code, 'eig'));
    if (limit < Infinity && !hermitian(a) && !(cond(V, 1, fail) <= limit)) return null;
    const di = mm.imagOf(D);
    const d = Array.from({ length: n }, (_, j) => [D.data[j * n + j], di[j * n + j]]);
    const w = d.map(([x, y]) => f(x, y));
    const vi = mm.imagOf(V);
    const re = new Float64Array(n * n);
    const im = new Float64Array(n * n);
    for (let t = 0; t < n * n; t++) [re[t], im[t]] = cmul([V.data[t], vi[t]], w[t % n]);
    const left = mm.narrow(mm.cplx(n, n, re, im));
    const X = hermitian(a) ? product(left, mm.ctranspose(V), fail) : A.numeric.mrdivide(left, V, fail);
    return { X: mm.narrow(X), d };
  };
  // x^y of two numbers, as .^ : real when it can be, else NumPy's complex power.
  const power = (xr, xi, yr, yi) => (xi === 0 && yi === 0 && (!(xr < 0) || Number.isInteger(yr))
    ? [A.arithmetic.pow(xr, yr), 0] : C().pow(xr, xi, yr, yi));
  // ----- A^p from the Schur form -----
  // Matrices here are rows of pairs [re, im], upper triangular.
  const VDEPEND = 1000;
  // The Padé approximant of degree 7 of (1 - x)^p is within one rounding for |p| < 1 and |x| up to 0.27.
  const NEAR = 0.25;
  const cadd = (x, y) => [x[0] + y[0], x[1] + y[1]];
  const csub = (x, y) => [x[0] - y[0], x[1] - y[1]];
  const is0 = (x) => x[0] === 0 && x[1] === 0;
  const upper = (n, f) => Array.from({ length: n }, (_, i) => Array.from({ length: n }, (_, j) => (j < i ? [0, 0] : f(i, j))));
  const cproduct = (x, y, fail) => {
    const mm = M();
    const matrixOf = (rows) => {
      const v = A.numeric.fromCRows(rows);
      return mm.isMat(v) ? v : new mm.Mat(1, 1, Float64Array.of(v));
    };
    return A.numeric.crowsOf(product(matrixOf(x), matrixOf(y), fail));
  };
  // X with U X = B, for the upper triangular U, by back substitution.
  const backSolve = (U, B) => {
    const X = B.map((r) => r.map(() => [0, 0]));
    for (let j = 0; j < (B.length ? B[0].length : 0); j++) {
      for (let i = U.length - 1; i >= 0; i--) {
        let s = B[i][j];
        for (let k = i + 1; k < U.length; k++) s = csub(s, cmul(U[i][k], X[k][j]));
        X[i][j] = cdiv(s, U[i][i]);
      }
    }
    return X;
  };
  // The square root of T, column by column (Björck and Hammarling). Where the two roots add to 0, a 0 above them stays 0, and any
  // other value has no root: it gives Inf.
  const rootOf = (T) => {
    const n = T.length;
    const R = upper(n, () => [0, 0]);
    for (let j = 0; j < n; j++) {
      R[j][j] = C().sqrt(...T[j][j]);
      for (let i = j - 1; i >= 0; i--) {
        let s = T[i][j];
        for (let k = i + 1; k < j; k++) s = csub(s, cmul(R[i][k], R[k][j]));
        const by = cadd(R[i][i], R[j][j]);
        R[i][j] = is0(by) ? s.map((x) => (x === 0 ? 0 : x / 0)) : cdiv(s, by);
      }
    }
    return R;
  };
  // (I - X)^p by its continued fraction I + c1 X / (I + c2 X / (I + ... c14 X)), from the bottom up.
  const padeOf = (X, [pr, pi]) => {
    const n = X.length;
    const c = (i) => {
      const j = Math.floor(i / 2);
      if (i === 1) return [-pr, -pi];
      return i % 2 ? [(-j - pr) / (2 * (2 * j + 1)), -pi / (2 * (2 * j + 1))] : [(pr - j) / (2 * (2 * j - 1)), pi / (2 * (2 * j - 1))];
    };
    const plusI = (Y) => upper(n, (i, j) => (i === j ? [1 + Y[i][j][0], Y[i][j][1]] : Y[i][j]));
    let Y = upper(n, (i, j) => cmul(c(14), X[i][j]));
    for (let i = 13; i >= 1; i--) Y = backSolve(plusI(Y), upper(n, (a, b) => cmul(c(i), X[a][b])));
    return plusI(Y);
  };
  // T^p, for a T with no 0 on its diagonal. The whole part of p goes to repeated squaring, and p is halved until |p| < 1.
  const powerOf = (T, [pr, pi], fail) => {
    const n = T.length;
    if (!n) return [];
    if (n === 1) return [[power(...T[0][0], pr, pi)]];
    if (pr >= 1) {
      const whole = A.numeric.crowsOf(wholePower(A.numeric.fromCRows(T), Math.floor(pr), fail));
      return pr === Math.floor(pr) && pi === 0 ? whole : cproduct(whole, powerOf(T, [pr - Math.floor(pr), pi], fail), fail);
    }
    let up = 0;
    while (C().abs(pr, pi) / 2 ** up >= 1) up += 1;
    const less = (R) => upper(n, (i, j) => [(i === j ? 1 : 0) - R[i][j][0], 0 - R[i][j][1]]);
    let R = T;
    let roots = 0;
    while (norm1(A.numeric.fromCRows(less(R))) > NEAR && roots < 1100) { R = rootOf(R); roots += 1; }
    let F = padeOf(less(R), [pr / 2 ** up, pi / 2 ** up]);
    for (let step = roots; step >= -up; step--) {
      if (step < roots) F = cproduct(F, F, fail);
      const by = 2 ** -(step + up);
      F = upper(n, (i, j) => (i === j ? power(...T[i][i], pr * by, pi * by) : F[i][j]));
    }
    return F;
  };
  // Takes the zeros of the diagonal of T to the end, by rotations that go into Z too. Gives how many there are.
  const zerosLast = (T, Z) => {
    const n = T.length;
    let zeros = 0;
    for (let i = 0; i < n; i++) zeros += is0(T[i][i]) ? 1 : 0;
    for (let pass = 0; pass < n; pass++) {
      for (let k = 0; k < n - 1; k++) {
        const [a, b, c] = [T[k][k], T[k][k + 1], T[k + 1][k + 1]];
        if (!is0(a) || is0(c)) continue;
        // u = (b, c) / size is the eigenvector of c in the block, and w = (-conj(c), conj(b)) / size is at a right angle to it.
        const size = C().hypot(C().abs(...b), C().abs(...c));
        const u = [b, c].map((x) => [x[0] / size, x[1] / size]);
        const w = [[-u[1][0], u[1][1]], [u[0][0], -u[0][1]]];
        const conj = (x) => [x[0], -x[1]];
        for (const rows of [T, Z]) {
          for (const row of rows) {
            const [x, y] = [row[k], row[k + 1]];
            row[k] = cadd(cmul(x, u[0]), cmul(y, u[1]));
            row[k + 1] = cadd(cmul(x, w[0]), cmul(y, w[1]));
          }
        }
        for (let j = 0; j < n; j++) {
          const [x, y] = [T[k][j], T[k + 1][j]];
          T[k][j] = cadd(cmul(conj(u[0]), x), cmul(conj(u[1]), y));
          T[k + 1][j] = cadd(cmul(conj(w[0]), x), cmul(conj(w[1]), y));
        }
        T[k][k] = c;
        T[k + 1][k] = [0, 0];
        T[k + 1][k + 1] = [0, 0];
      }
    }
    return zeros;
  };
  // A^p of a finite A that is not Hermitian: { X, d }, as viaEig. A 0 among the eigenvalues, in T = [P Q; 0 N] with the
  // zeros in N, has a power only when the real part of p is above m - 1, with m the first power of N that is 0: x^p
  // needs its first m - 1 slopes at 0. Then T^p = [P^p S; 0 0], with P S - S N = P^p Q. Otherwise every value is NaN.
  const viaSchur = (a, p, fail) => {
    const mm = M();
    const { crowsOf, fromCRows } = A.numeric;
    const form = A.eigen.schurForm(a);
    if (!form) fail('converge', '^');
    const [T, Z] = form;
    const n = T.length;
    const small = n * 2 ** -52 * norm1(fromCRows(T));
    const zeros = zerosLast(T, Z);
    const k = n - zeros;
    const d = T.map((r, i) => r[i]);
    const nan = () => new Float64Array(n * n).fill(NaN);
    let F;
    if (!zeros) F = powerOf(T, p, fail);
    else {
      const N = T.slice(k).map((r) => r.slice(k).map((x) => (C().abs(...x) <= small ? [0, 0] : x)));
      let m = 1;
      for (let Q = N; Q.some((r) => r.some((x) => !is0(x))); Q = cproduct(Q, N, fail)) m += 1;
      if (!(p[0] > m - 1)) return { X: p[1] !== 0 || mm.isComplex(a) ? mm.cplx(n, n, nan(), nan()) : new mm.Mat(n, n, nan()), d };
      F = upper(n, () => [0, 0]);
      const P = T.slice(0, k).map((r) => r.slice(0, k));
      const top = powerOf(P, p, fail);
      const side = k ? cproduct(top, T.slice(0, k).map((r) => r.slice(k)), fail) : [];
      for (let i = 0; i < k; i++) for (let j = 0; j < k; j++) F[i][j] = top[i][j];
      for (let j = 0; j < zeros; j++) {
        const right = side.map((r, i) => {
          let s = r[j];
          for (let t = 0; t < j; t++) s = cadd(s, cmul(F[i][k + t], N[t][j]));
          return [s];
        });
        backSolve(P, right).forEach(([x], i) => { F[i][k + j] = x; });
      }
    }
    const back = Z.map((_, i) => Z.map((r) => [r[i][0], -r[i][1]]));
    return { X: fromCRows(cproduct(cproduct(Z, F, fail), back, fail)), d };
  };
  // A^p and s^A, for a square A of 2 × 2 or more (or empty) and one number on the other side.
  const mpower = (a, b, fail) => {
    const mm = M();
    const up = mm.numel(b) === 1;
    const [x, s] = (up ? [a, b] : [b, a]).map(mm.toDouble);
    const [r, c] = mm.shape(x);
    if (mm.numel(s) !== 1 || r !== c) fail('matrix', '^');
    if (!r) return new mm.Mat(0, 0);
    const sr = mm.values(s)[0];
    const si = mm.imagOf(s)[0];
    // A NaN or an Inf in the matrix, or a NaN as the number, leaves NaN in every place, as MATLAB. The Inf of a finite matrix
    // is an error: there MATLAB gives what the last bits of the eigenvectors leave.
    const odd = !finite(x) && !(up && si === 0 && Number.isInteger(sr));
    if (odd || Number.isNaN(sr) || Number.isNaN(si)) {
      const nan = () => new Float64Array(r * r).fill(NaN);
      return si !== 0 || (!odd && mm.isComplex(x)) ? mm.cplx(r, r, nan(), nan()) : new mm.Mat(r, r, nan());
    }
    if (!finite(s)) fail('finite', '^');
    // A^0 is the identity, but every value is NaN when A holds a NaN, as MATLAB.
    if (up && sr === 0 && si === 0 && (mm.values(x).some(Number.isNaN) || mm.imagOf(x).some(Number.isNaN))) return new mm.Mat(r, r, new Float64Array(r * r).fill(NaN));
    if (up && si === 0 && Number.isInteger(sr)) return wholePower(x, sr, fail);
    if (up) {
      const { X, d } = viaEig(x, (p, q) => power(p, q, sr, si), fail, VDEPEND) || viaSchur(x, [sr, si], fail);
      // The principal power of a real A is real when no eigenvalue is negative: what is left there is rounding.
      return !mm.isComplex(x) && si === 0 && d.every(([p, q]) => q !== 0 || p >= 0) ? mm.realOf(X) : X;
    }
    const n = r;
    const xi = mm.imagOf(x);
    if (x.data.every((t, k) => k % (n + 1) === 0 || (t === 0 && xi[k] === 0))) {
      const re = new Float64Array(n * n);
      const im = new Float64Array(n * n);
      for (let t = 0; t < n * n; t += n + 1) [re[t], im[t]] = power(sr, si, x.data[t], xi[t]);
      return mm.narrow(mm.cplx(n, n, re, im));
    }
    // log(0) has no value, so 0^A goes through eig.
    if (sr === 0 && si === 0) {
      const { X } = viaEig(x, (p, q) => power(0, 0, p, q), fail);
      return mm.isComplex(x) ? X : mm.realOf(X);
    }
    const L = si === 0 && sr > 0 ? Math.log(sr) : mm.cplx(1, 1, ...C().log(sr, si).map((t) => Float64Array.of(t)));
    const LA = typeof L === 'number' && !mm.isComplex(x) ? new mm.Mat(n, n, x.data.map((t) => L * t)) : mm.cmap2(C().mul, L, x);
    return expm(LA, (code) => fail(code, '^'));
  };

  // ----- lu -----
  // The rows of v, each value a number, or a pair [re, im] when v is complex, and the way back.
  const read = (v) => {
    const mm = M();
    const a = mm.toDouble(v);
    const [m, n] = mm.shape(a);
    const complex = mm.isComplex(a);
    return { a, m, n, complex, rows: complex ? A.numeric.crowsOf(a) : A.numeric.rowsOf(a) };
  };
  const write = (rows, r, c, complex) => (complex ? A.numeric.fromCRows : A.numeric.fromRows)(rows, r, c);
  const grid = (r, c, f) => Array.from({ length: r }, (_, i) => Array.from({ length: c }, (_, j) => f(i, j)));
  // Y = lu(A), [L, U] = lu(A) with P' * L for L, and [L, U, P] = lu(A), P a matrix or, with 'vector', a row.
  const lu = (v, n, option, fail) => {
    if (option !== undefined && option !== 'matrix' && option !== 'vector') fail('luopt', 'lu');
    const { m, n: c, complex, rows } = read(v);
    const { lu: f, piv } = (complex ? A.numeric.clu : A.numeric.lu)(rows);
    if (n < 2) return [write(f, m, c, complex)];
    const k = Math.min(m, c);
    const [zero, one] = complex ? [[0, 0], [1, 0]] : [0, 1];
    const L = grid(m, k, (i, j) => (i > j ? f[i][j] : i === j ? one : zero));
    const U = write(grid(k, c, (i, j) => (i <= j ? f[i][j] : zero)), k, c, complex);
    if (n === 2) {
      const back = [];
      piv.forEach((p, i) => { back[p] = L[i]; });
      return [write(back, m, k, complex), U];
    }
    const P = option === 'vector' ? A.numeric.fromRows([piv.map((p) => p + 1)], 1, m)
      : A.numeric.fromRows(grid(m, m, (i, j) => (piv[i] === j ? 1 : 0)), m, m);
    return [write(L, m, k, complex), U, P];
  };

  // ----- qr -----
  // The sign LAPACK takes: -0 counts as negative.
  const negative = (x) => x < 0 || Object.is(x, -0);
  // R and the reflectors H = I - tau v v', v(1) = 1, of the columns of a matrix given as rows (null: H is I).
  const reflectors = (rows, m, n) => {
    const a = rows.map((r) => r.slice());
    const hs = [];
    for (let j = 0; j < Math.min(m, n); j++) {
      const x = [];
      for (let i = j; i < m; i++) x.push(a[i][j]);
      if (!x.some((t, i) => i && t !== 0)) { hs.push(null); continue; }
      const size = A.numeric.norm2(x);
      const beta = negative(x[0]) ? size : -size;
      const h = { tau: (beta - x[0]) / beta, v: x.map((t, i) => (i ? t / (x[0] - beta) : 1)) };
      for (let c = j + 1; c < n; c++) reflect(a, h, j, c);
      for (let i = j; i < m; i++) a[i][j] = i === j ? beta : 0;
      hs.push(h);
    }
    return { a, hs };
  };
  // Column c of a, from row j down, minus tau (v' a) v.
  const reflect = (a, { tau, v }, j, c) => {
    let w = a[j][c];
    for (let i = 1; i < v.length; i++) w += v[i] * a[j + i][c];
    w *= tau;
    for (let i = 0; i < v.length; i++) a[j + i][c] -= v[i] * w;
  };
  // The same on pairs [re, im], as LAPACK's zlarfg: beta is real, so R has a real diagonal. R takes H', Q takes H.
  const creflectors = (rows, m, n) => {
    const a = rows.map((r) => r.slice());
    const hs = [];
    for (let j = 0; j < Math.min(m, n); j++) {
      const x = [];
      for (let i = j; i < m; i++) x.push(a[i][j]);
      const [p, q] = x[0];
      if (q === 0 && !x.some((t, i) => i && (t[0] !== 0 || t[1] !== 0))) { hs.push(null); continue; }
      const size = A.numeric.norm2(x.flat());
      const beta = negative(p) ? size : -size;
      const h = { tau: [(beta - p) / beta, -q / beta], v: x.map((t, i) => (i ? cdiv(t, [p - beta, q]) : [1, 0])) };
      for (let c = j + 1; c < n; c++) creflect(a, { tau: [h.tau[0], -h.tau[1]], v: h.v }, j, c);
      for (let i = j; i < m; i++) a[i][j] = i === j ? [beta, 0] : [0, 0];
      hs.push(h);
    }
    return { a, hs };
  };
  const creflect = (a, { tau, v }, j, c) => {
    let w = a[j][c];
    for (let i = 1; i < v.length; i++) {
      const t = cmul([v[i][0], -v[i][1]], a[j + i][c]);
      w = [w[0] + t[0], w[1] + t[1]];
    }
    w = cmul(tau, w);
    for (let i = 0; i < v.length; i++) {
      const t = cmul(v[i], w);
      a[j + i][c] = [a[j + i][c][0] - t[0], a[j + i][c][1] - t[1]];
    }
  };
  // R = qr(A), [Q, R] = qr(A), and the economy size with 'econ' or 0: Q m × k and R k × n, k = min(m, n).
  const qr = (v, n, option, fail) => {
    if (option !== undefined && option !== 'econ' && option !== 0) fail('qropt', 'qr');
    const { m, n: c, complex, rows } = read(v);
    const size = option === undefined ? m : Math.min(m, c);
    const { a, hs } = (complex ? creflectors : reflectors)(rows, m, c);
    const [zero, one] = complex ? [[0, 0], [1, 0]] : [0, 1];
    const R = write(grid(size, c, (i, j) => (i <= j ? a[i][j] : zero)), size, c, complex);
    if (n < 2) return [R];
    // Q = H1 H2 ... Hk times the first columns of I, from the last reflector.
    const q = grid(m, size, (i, j) => (i === j ? one : zero));
    for (let j = hs.length - 1; j >= 0; j--) {
      if (hs[j]) for (let t = j; t < size; t++) (complex ? creflect : reflect)(q, hs[j], j, t);
    }
    return [write(q, m, size, complex), R];
  };

  // ----- chol -----
  // R = chol(A), R upper with R' * R = A, from the diagonal and the upper triangle of A; chol(A, 'lower') gives L with
  // L * L' = A, from the lower one. [R, p] = chol(A): p is 0, or the first column where A is not positive definite,
  // and then R is that of A(1:p-1, 1:p-1).
  const chol = (v, n, option, fail) => {
    const mm = M();
    if (option !== undefined && option !== 'upper' && option !== 'lower') fail('cholopt', 'chol');
    const lower = option === 'lower';
    const { m, n: c, complex, rows } = read(v);
    if (m !== c) fail('square', 'chol');
    const at = (i, j) => {
      const t = lower ? rows[j][i] : rows[i][j];
      return complex ? [t[0], lower ? -t[1] : t[1]] : [t, 0];
    };
    const R = grid(m, m, () => [0, 0]);
    let p = 0;
    for (let j = 0; j < m && !p; j++) {
      for (let i = 0; i <= j && !p; i++) {
        // A(i, j) minus the sum of conj(R(k, i)) R(k, j) over k < i.
        const [re, im] = at(i, j);
        const xs = [re];
        const yr = [1];
        const zs = [im];
        const yi = [1];
        for (let k = 0; k < i; k++) {
          const [a, b] = R[k][i];
          const [e, f] = R[k][j];
          xs.push(-a);
          yr.push(e);
          if (complex) {
            xs.push(-b);
            yr.push(f);
            zs.push(-a, b);
            yi.push(f, e);
          }
        }
        const sr = mm.dot2(xs, yr);
        if (i < j) R[i][j] = [sr / R[i][i][0], complex ? mm.dot2(zs, yi) / R[i][i][0] : 0];
        else if (im !== 0 || !(sr > 0)) p = j + 1;
        else R[j][j] = [Math.sqrt(sr), 0];
      }
    }
    if (p && n < 2) fail('posdef', 'chol');
    const size = p ? p - 1 : m;
    const out = grid(size, size, (i, j) => (lower ? [R[j][i][0], -R[j][i][1]] : R[i][j]));
    return [complex ? write(out, size, size, true) : write(out.map((row) => row.map((t) => t[0])), size, size, false), p];
  };

  // ----- cond, null and orth -----
  // cond(A) and cond(A, p), p = 1, 2, inf or 'fro'. Infinity for a singular A, as MATLAB and numpy.linalg.cond. As
  // MATLAB (found by typing calls in MATLAB R2026b): NaN for an A with a NaN or an Inf, and NaN for a matrix of zeros
  // when p is not 2, where the norm 0 multiplies the norm Inf of the inverse.
  const cond = (v, p, fail) => {
    const mm = M();
    const a = mm.toDouble(v);
    const kind = p === undefined ? 2 : p === 'inf' || p === 'Inf' ? Infinity : p;
    if (![1, 2, Infinity, 'fro'].includes(kind)) fail('condp', 'cond');
    const [r, c] = mm.shape(a);
    // Only the 2-norm takes a matrix that is not square, also an empty one, as MATLAB.
    if (kind !== 2 && r !== c) fail('square', 'cond');
    if (!r || !c) return 0;
    if (!finite(a)) return NaN;
    if (kind === 2) {
      const s = mm.values(A.eigen.svd(a, 1, undefined, fail)[0]);
      const out = s[0] / s[s.length - 1];
      return Number.isNaN(out) ? Infinity : out;
    }
    const back = A.numeric.norm(A.numeric.inv(a, fail), kind, fail);
    return A.numeric.norm(a, kind, fail) * (Number.isNaN(back) ? Infinity : back);
  };
  // The columns from up to to of a matrix.
  const columnsOf = (v, from, to) => {
    const mm = M();
    const [re, im] = parts(v);
    const out = build(re.map((row) => row.slice(from, to)), im.map((row) => row.slice(from, to)), mm.shape(v)[0], to - from, mm.isComplex(v));
    return mm.isComplex(out) ? mm.narrow(out) : mm.tidy(out);
  };
  // { U, V, r } from svd, with r the singular values above tol.
  const split = (v, tol, name, option, fail) => {
    const mm = M();
    const a = mm.toDouble(v);
    if (!finite(a)) fail('finite', name);
    const t = tol === undefined ? undefined : tolOf(tol, name, fail);
    const [m, n] = mm.shape(a);
    if (!m || !n) return { m, n, r: 0 };
    const [U, S, V] = A.eigen.svd(a, 3, option, fail);
    const s = Array.from({ length: Math.min(m, n) }, (_, i) => (mm.isMat(S) ? S.data[i * S.cols + i] : S));
    const limit = t === undefined ? defaultTol(m, n, s[0]) : t;
    return { m, n, U, V, r: s.filter((x) => x > limit).length };
  };
  // null(A): an orthonormal basis of the x with A x = 0, n × (n - rank). orth(A): one of the columns of A, m × rank.
  const nullOf = (v, tol, fail) => {
    const { m, n, V, r } = split(v, tol, 'null', 0, fail);
    if (!n) return new (M().Mat)(0, 0);
    return m ? columnsOf(V, r, n) : A.numeric.fromRows(eyeRows(n));
  };
  const orth = (v, tol, fail) => {
    const { m, n, U, r } = split(v, tol, 'orth', 'econ', fail);
    return m && n ? columnsOf(U, 0, r) : new (M().Mat)(m, 0);
  };

  A.linalg = { rank, pinv, expm, mpower, lu, qr, chol, cond, null: nullOf, orth, ell, norm1, ldexp, expOf,
    cadd, csub, cproduct, backSolve, rootOf };
})(globalThis.Alisti = globalThis.Alisti || {});
