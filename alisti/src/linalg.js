/*
  Alisti Linear Algebra

  Copyright (c) 2026, Augusto Damasceno.
  All rights reserved.

  SPDX-License-Identifier: BSD-2-Clause
*/
/* rank, pinv and expm, with MATLAB's names, call forms and defaults. Needs matrix.js, complex.js, numeric.js and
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
 *   each ceil(log2(x)) a search over powers of 2. So the steps give the same bits everywhere. */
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
    if (!finite(a)) fail('finite', 'pinv');
    const t = tol === undefined ? undefined : tolOf(tol, 'pinv', fail);
    const [m, n] = mm.shape(a);
    if (!m || !n) return new mm.Mat(n, m);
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

  // e^A of a square A.
  const expm = (v, fail) => {
    const mm = M();
    const a0 = mm.toDouble(v);
    const [r, c] = mm.shape(a0);
    if (r !== c) fail('square', 'expm');
    if (!finite(a0)) fail('finite', 'expm');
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
    const a = complex ? mm.cplx(n, n, Float64Array.from(re), Float64Array.from(im)) : new mm.Mat(n, n, Float64Array.from(re));
    const mul = (x, y) => {
      const out = mm.matmul(x, y);
      if (out === 'big') fail('big', 'expm');
      return out;
    };
    const A2 = mul(a, a);
    const A4 = mul(A2, A2);
    const A6 = mul(A2, A4);
    const n4 = norm1(A4);
    const n6 = norm1(A6);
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
    let X = A.numeric.mldivide(zip(V, U, (x, y) => x - y), zip(U, V, (x, y) => x + y), fail);
    for (let k = 0; k < s; k++) X = mul(X, X);
    return mm.isMat(X) ? mm.narrow(X) : X;
  };

  A.linalg = { rank, pinv, expm, ell, norm1, ldexp, expOf };
})(globalThis.Alisti = globalThis.Alisti || {});
