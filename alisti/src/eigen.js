/*
  Alisti Eigen

  Copyright (c) 2026, Augusto Damasceno.
  All rights reserved.

  SPDX-License-Identifier: BSD-2-Clause
*/
/* Eigenvalues and singular values, with MATLAB's names and call forms: eig(A), [V, D] = eig(A), roots(p), svd(A),
 * [U, S, V] = svd(A), svd(A, 'econ') and the 2-norm of a matrix, norm(A). Needs matrix.js and complex.js.
 * Tests: alisti/tests/eigen.test.js and test_eigen.py.
 *
 * NumPy sends these to LAPACK, whose last bits change from one machine to another. Alisti runs fixed algorithms,
 * written step by step, so a run gives the same bits everywhere; eigen_ref.py runs the same steps in Python, and
 * test_eigen.py checks the results against the exact values (mpmath) and against NumPy.
 * - A symmetric A (A equal to A'): cyclic Jacobi rotations, eigenvalues in ascending order, as LAPACK gives them.
 * - Any other square A: balancing by powers of 2 (EISPACK's balanc, without permutations), Householder reduction to
 *   Hessenberg form and Francis double shift QR (EISPACK's orthes and hqr, as JAMA writes them, with LAPACK's test
 *   for a small subdiagonal value). Eigenvalues come in the order of the diagonal of the Schur form; a complex pair
 *   has the positive imaginary part first, as LAPACK. Eigenvectors: back substitution in the Schur form (JAMA's
 *   hqr2), then the balancing undone, each with length 1 and its largest value real and positive.
 * - roots(p): MATLAB's roots, the eigenvalues of the companion matrix, after the zero roots.
 * - svd(A): one-sided Jacobi (Hestenes) on the columns, singular values in descending order. U from the rotated
 *   columns, completed by Gram-Schmidt; V from the product of the rotations.
 * NaN or Inf in the matrix gives the error finite, as MATLAB. */
(function (A) {
  'use strict';
  const M = () => A.matrix;
  const EPS = 2 ** -52;
  const MAX_SWEEPS = 60;
  // LAPACK's smlnum for an n × n matrix is SMALL * n: the smallest normal double over eps, times n.
  const SMALL = 2 ** -1022 / EPS;
  const rowsOf = (v) => {
    const mm = M();
    if (!mm.isMat(v)) return [[v]];
    return Array.from({ length: v.rows }, (_, i) => Array.from(v.data.subarray(i * v.cols, (i + 1) * v.cols)));
  };
  const finite = (rows) => rows.every((r) => r.every(Number.isFinite));
  const square = (v, name, fail) => {
    const [r, c] = M().shape(v);
    if (r !== c) fail('square', name);
    const rows = rowsOf(v);
    if (!finite(rows)) fail('finite', name);
    return rows;
  };
  const symmetric = (a) => a.every((r, i) => r.every((x, j) => x === a[j][i]));
  // The tangent of a Jacobi rotation from zeta = cot(2 theta): the smaller root of t^2 + 2 zeta t - 1 = 0.
  const tangent = (zeta) => {
    if (Math.abs(zeta) > 2 ** 500) return 1 / (2 * zeta);
    const t = 1 / (Math.abs(zeta) + Math.sqrt(1 + zeta * zeta));
    return zeta < 0 ? -t : t;
  };

  // ----- symmetric: cyclic Jacobi -----
  // Two powers of 2 whose product brings the largest |value| into [1, 2), so sums and products of values do not
  // overflow. Scaling by them is exact. Two, because 2^1074 for the smallest value is past the largest double.
  const scaleOf = (rows) => {
    let big = 0;
    for (const r of rows) for (const x of r) big = Math.max(big, Math.abs(x));
    if (big === 0) return [1, 1];
    const first = big < 2 ** -900 ? 2 ** 600 : big > 2 ** 900 ? 2 ** -600 : 1;
    let scale = 1;
    while (big * first * scale >= 2) scale /= 2;
    while (big * first * scale < 1) scale *= 2;
    return [first, scale];
  };
  // Two powers of 2 for a matrix that is not symmetric, only when its largest |value| is outside 2^-300 to 2^459:
  // there a sum of the values or a square inside balance, hqr or cschur would overflow or vanish. Below 2^-300 they
  // are those of scaleOf. Above 2^459 they take the largest |value| to just under 2^459 and no further, as LAPACK's
  // dgeev does (its bignum): a longer step would send the small values of the same matrix to 0. Inside the range
  // nothing is scaled, so the result keeps its bits.
  const SCALE_TOP = 2 ** 459;
  const prescale = (rows) => {
    let big = 0;
    for (const r of rows) for (const x of r) big = Math.max(big, Math.abs(x));
    if (big === 0 || (big >= 2 ** -300 && big < SCALE_TOP)) return [1, 1];
    if (big < 2 ** -300) return scaleOf(rows);
    const first = big >= 2 ** 760 ? 2 ** -300 : 1;
    let unit = 1;
    while (big * first * unit >= SCALE_TOP) unit /= 2;
    return [first, unit];
  };
  // The ends of the scale of a row in balance and cbalance, as LAPACK's dgebal keeps it (sfmin1 and sfmax1): a step
  // that would take the scale past them is not made, so the scale never overflows nor vanishes.
  const SCALE_MIN = 2 ** -970;
  const SCALE_MAX = 2 ** 970;
  const scaleFits = (now, f) => !((f < 1 && now < 1 && f * now <= SCALE_MIN) || (f > 1 && now > 1 && now >= SCALE_MAX / f));
  // [eigenvalues, V], both before sorting. A rotation on (p, q) zeroes a[p][q]; a sweep goes row by row. It stops
  // when every |a[p][q]| is at most eps sqrt(|a[p][p]|) sqrt(|a[q][q]|), or 0. The matrix is scaled by scaleOf.
  const jacobiEig = (rows) => {
    const n = rows.length;
    const [first, scale] = scaleOf(rows);
    const a = rows.map((r) => r.map((x) => x * first * scale));
    const v = Array.from({ length: n }, (_, i) => Array.from({ length: n }, (_, j) => (i === j ? 1 : 0)));
    for (let sweep = 0; sweep < MAX_SWEEPS; sweep++) {
      let rotated = false;
      for (let p = 0; p < n - 1; p++) {
        for (let q = p + 1; q < n; q++) {
          const apq = a[p][q];
          if (apq === 0 || Math.abs(apq) <= EPS * Math.sqrt(Math.abs(a[p][p])) * Math.sqrt(Math.abs(a[q][q]))) continue;
          rotated = true;
          // The updates of Numerical Recipes' jacobi: the diagonal moves by t a[p][q], and every other value by a
          // small change through tau = s / (1 + c), which keeps rounding low.
          const t = tangent((a[q][q] - a[p][p]) / (2 * apq));
          const c = 1 / Math.sqrt(1 + t * t);
          const s = t * c;
          const tau = s / (1 + c);
          a[p][p] -= t * apq;
          a[q][q] += t * apq;
          a[p][q] = 0;
          a[q][p] = 0;
          for (let k = 0; k < n; k++) {
            if (k === p || k === q) continue;
            const g = a[k][p];
            const h = a[k][q];
            a[k][p] = g - s * (h + g * tau);
            a[k][q] = h + s * (g - h * tau);
            a[p][k] = a[k][p];
            a[q][k] = a[k][q];
          }
          for (let k = 0; k < n; k++) {
            const g = v[k][p];
            const h = v[k][q];
            v[k][p] = g - s * (h + g * tau);
            v[k][q] = h + s * (g - h * tau);
          }
        }
      }
      if (!rotated) break;
    }
    return [a.map((r, i) => r[i] / scale / first), v];
  };
  // The order that sorts the values up, stable.
  const ascending = (d) => d.map((x, i) => i).sort((i, j) => d[i] - d[j] || i - j);

  // ----- any square matrix: balance, Hessenberg, Francis QR -----
  // EISPACK's balanc without permutations: scales rows and columns by powers of 2, which changes no eigenvalue, until
  // each row and its column have about the same size. Gives the scale of each row: an eigenvector of the balanced
  // matrix, its row i times scale[i], is one of the matrix (EISPACK's balbak).
  const balance = (h) => {
    const n = h.length;
    const scale = new Array(n).fill(1);
    let noconv = true;
    while (noconv) {
      noconv = false;
      for (let i = 0; i < n; i++) {
        let c = 0;
        let r = 0;
        for (let j = 0; j < n; j++) {
          if (j === i) continue;
          c += Math.abs(h[j][i]);
          r += Math.abs(h[i][j]);
        }
        if (c === 0 || r === 0) continue;
        let g = r / 2;
        let f = 1;
        const s = c + r;
        while (c < g) { f *= 2; c *= 4; }
        g = r * 2;
        while (c >= g) { f /= 2; c /= 4; }
        if ((c + r) / f < 0.95 * s && scaleFits(scale[i], f)) {
          noconv = true;
          g = 1 / f;
          scale[i] *= f;
          // The diagonal value is left alone: times g and then times f it is the same value, unless the first product
          // falls below the smallest double and is lost.
          for (let j = 0; j < n; j++) if (j !== i) h[i][j] *= g;
          for (let j = 0; j < n; j++) if (j !== i) h[j][i] *= f;
        }
      }
    }
    return scale;
  };
  // EISPACK's orthes: Householder reflections down to Hessenberg form, in place. With V, the product of the
  // reflections goes into V (EISPACK's ortran, as JAMA writes it).
  const orthes = (h, V = null) => {
    const n = h.length;
    const ort = new Array(n).fill(0);
    for (let m = 1; m <= n - 2; m++) {
      let scale = 0;
      for (let i = m; i <= n - 1; i++) scale += Math.abs(h[i][m - 1]);
      if (scale === 0) continue;
      let hh = 0;
      for (let i = n - 1; i >= m; i--) {
        ort[i] = h[i][m - 1] / scale;
        hh += ort[i] * ort[i];
      }
      let g = Math.sqrt(hh);
      if (ort[m] > 0) g = -g;
      hh -= ort[m] * g;
      ort[m] -= g;
      for (let j = m; j < n; j++) {
        let f = 0;
        for (let i = n - 1; i >= m; i--) f += ort[i] * h[i][j];
        f /= hh;
        for (let i = m; i <= n - 1; i++) h[i][j] -= f * ort[i];
      }
      for (let i = 0; i <= n - 1; i++) {
        let f = 0;
        for (let j = n - 1; j >= m; j--) f += ort[j] * h[i][j];
        f /= hh;
        for (let j = m; j <= n - 1; j++) h[i][j] -= f * ort[j];
      }
      ort[m] *= scale;
      h[m][m - 1] = scale * g;
    }
    if (!V) return;
    for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) V[i][j] = i === j ? 1 : 0;
    for (let m = n - 2; m >= 1; m--) {
      if (h[m][m - 1] === 0) continue;
      for (let i = m + 1; i <= n - 1; i++) ort[i] = h[i][m - 1];
      for (let j = m; j <= n - 1; j++) {
        let g = 0;
        for (let i = m; i <= n - 1; i++) g += ort[i] * V[i][j];
        // Two divisions, so it cannot underflow.
        g = (g / ort[m]) / h[m][m - 1];
        for (let i = m; i <= n - 1; i++) V[i][j] += g * ort[i];
      }
    }
  };
  // EISPACK's hqr, as JAMA's hqr2 writes it: [re, im, norm] of the eigenvalues, or null when it does not converge in
  // 30 n iterations. With V, each rotation goes into V too, and h ends as the Schur form.
  const hqr = (h, V = null) => {
    const nn = h.length;
    const d = new Array(nn).fill(0);
    const e = new Array(nn).fill(0);
    let n = nn - 1;
    let exshift = 0;
    let p = 0;
    let q = 0;
    let r = 0;
    let s = 0;
    let z = 0;
    let w;
    let x;
    let y;
    let norm = 0;
    for (let i = 0; i < nn; i++) for (let j = Math.max(i - 1, 0); j < nn; j++) norm += Math.abs(h[i][j]);
    let iter = 0;
    let total = 0;
    while (n >= 0) {
      // A small subdiagonal value, by LAPACK's dlahqr test (Ahues and Tisseur), which is stricter than EISPACK's when
      // the values around it differ much in size: then the small eigenvalues keep their digits.
      let l = n;
      while (l > 0) {
        const sub = Math.abs(h[l][l - 1]);
        if (sub <= SMALL * nn) break;
        s = Math.abs(h[l - 1][l - 1]) + Math.abs(h[l][l]);
        if (s === 0) s = norm;
        if (sub <= EPS * s) {
          const ab = Math.max(sub, Math.abs(h[l - 1][l]));
          const ba = Math.min(sub, Math.abs(h[l - 1][l]));
          const aa = Math.max(Math.abs(h[l][l]), Math.abs(h[l - 1][l - 1] - h[l][l]));
          const bb = Math.min(Math.abs(h[l][l]), Math.abs(h[l - 1][l - 1] - h[l][l]));
          const t = aa + ab;
          if (ba * (ab / t) <= Math.max(SMALL * nn, EPS * (bb * (aa / t)))) break;
        }
        l--;
      }
      if (l === n) {
        // One root.
        h[n][n] += exshift;
        d[n] = h[n][n];
        e[n] = 0;
        n--;
        iter = 0;
      } else if (l === n - 1) {
        // Two roots. When the three values that give them are below 2^-480, as in a small block of a matrix with
        // a very large value, their squares and their product would vanish: they are multiplied by u, a power of 2,
        // and the roots are divided by it. With u = 1 every step is the plain one, bit for bit.
        const half = (h[n - 1][n - 1] - h[n][n]) / 2;
        const top = Math.max(Math.abs(h[n][n - 1]), Math.abs(h[n - 1][n]), Math.abs(half));
        const u = top < 2 ** -980 ? 2 ** 1000 : top < 2 ** -480 ? 2 ** 500 : 1;
        const low = h[n][n - 1] * u;
        w = low * (h[n - 1][n] * u);
        p = half * u;
        q = p * p + w;
        z = Math.sqrt(Math.abs(q));
        h[n][n] += exshift;
        h[n - 1][n - 1] += exshift;
        x = h[n][n];
        if (q >= 0) {
          z = p >= 0 ? p + z : p - z;
          d[n - 1] = x + z / u;
          d[n] = d[n - 1];
          if (z !== 0) d[n] = x - w / z / u;
          e[n - 1] = 0;
          e[n] = 0;
          x = low;
          s = Math.abs(x) + Math.abs(z);
          p = x / s;
          q = z / s;
          r = Math.sqrt(p * p + q * q);
          p /= r;
          q /= r;
          for (let j = n - 1; j < nn; j++) {
            z = h[n - 1][j];
            h[n - 1][j] = q * z + p * h[n][j];
            h[n][j] = q * h[n][j] - p * z;
          }
          for (let i = 0; i <= n; i++) {
            z = h[i][n - 1];
            h[i][n - 1] = q * z + p * h[i][n];
            h[i][n] = q * h[i][n] - p * z;
          }
          if (V) {
            for (let i = 0; i < nn; i++) {
              z = V[i][n - 1];
              V[i][n - 1] = q * z + p * V[i][n];
              V[i][n] = q * V[i][n] - p * z;
            }
          }
        } else {
          d[n - 1] = x + p / u;
          d[n] = x + p / u;
          e[n - 1] = z / u;
          e[n] = -z / u;
        }
        n -= 2;
        iter = 0;
      } else {
        // No root yet: a double QR step with the shifts.
        x = h[n][n];
        y = 0;
        w = 0;
        if (l < n) {
          y = h[n - 1][n - 1];
          w = h[n][n - 1] * h[n - 1][n];
        }
        if (iter === 10) {
          // Wilkinson's ad hoc shift.
          exshift += x;
          for (let i = 0; i <= n; i++) h[i][i] -= x;
          s = Math.abs(h[n][n - 1]) + Math.abs(h[n - 1][n - 2]);
          x = 0.75 * s;
          y = x;
          w = -0.4375 * s * s;
        }
        if (iter === 30) {
          // MATLAB's ad hoc shift.
          s = (y - x) / 2;
          s = s * s + w;
          if (s > 0) {
            s = Math.sqrt(s);
            if (y < x) s = -s;
            s = x - w / ((y - x) / 2 + s);
            for (let i = 0; i <= n; i++) h[i][i] -= s;
            exshift += s;
            x = 0.964;
            y = x;
            w = x;
          }
        }
        iter++;
        total++;
        if (total > 30 * nn) return null;
        // Two small subdiagonal values in a row.
        let m = n - 2;
        while (m >= l) {
          z = h[m][m];
          r = x - z;
          s = y - z;
          p = (r * s - w) / h[m + 1][m] + h[m][m + 1];
          q = h[m + 1][m + 1] - z - r - s;
          r = h[m + 2][m + 1];
          s = Math.abs(p) + Math.abs(q) + Math.abs(r);
          p /= s;
          q /= s;
          r /= s;
          if (m === l) break;
          if (Math.abs(h[m][m - 1]) * (Math.abs(q) + Math.abs(r))
            < EPS * (Math.abs(p) * (Math.abs(h[m - 1][m - 1]) + Math.abs(z) + Math.abs(h[m + 1][m + 1])))) break;
          m--;
        }
        for (let i = m + 2; i <= n; i++) {
          h[i][i - 2] = 0;
          if (i > m + 2) h[i][i - 3] = 0;
        }
        for (let k = m; k <= n - 1; k++) {
          const notlast = k !== n - 1;
          if (k !== m) {
            p = h[k][k - 1];
            q = h[k + 1][k - 1];
            r = notlast ? h[k + 2][k - 1] : 0;
            x = Math.abs(p) + Math.abs(q) + Math.abs(r);
            if (x === 0) continue;
            p /= x;
            q /= x;
            r /= x;
          }
          s = Math.sqrt(p * p + q * q + r * r);
          if (p < 0) s = -s;
          if (s !== 0) {
            if (k !== m) h[k][k - 1] = -s * x;
            else if (l !== m) h[k][k - 1] = -h[k][k - 1];
            p += s;
            x = p / s;
            y = q / s;
            z = r / s;
            q /= p;
            r /= p;
            for (let j = k; j < nn; j++) {
              p = h[k][j] + q * h[k + 1][j];
              if (notlast) {
                p += r * h[k + 2][j];
                h[k + 2][j] -= p * z;
              }
              h[k][j] -= p * x;
              h[k + 1][j] -= p * y;
            }
            for (let i = 0; i <= Math.min(n, k + 3); i++) {
              p = x * h[i][k] + y * h[i][k + 1];
              if (notlast) {
                p += z * h[i][k + 2];
                h[i][k + 2] -= p * r;
              }
              h[i][k] -= p;
              h[i][k + 1] -= p * q;
            }
            if (V) {
              for (let i = 0; i < nn; i++) {
                p = x * V[i][k] + y * V[i][k + 1];
                if (notlast) {
                  p += z * V[i][k + 2];
                  V[i][k + 2] -= p * r;
                }
                V[i][k] -= p;
                V[i][k + 1] -= p * q;
              }
            }
          }
        }
      }
    }
    return [d, e, norm];
  };
  // JAMA's complex division in hqr2.
  const cdiv = (xr, xi, yr, yi) => {
    if (Math.abs(yr) > Math.abs(yi)) {
      const r = yi / yr;
      const d = yr + r * yi;
      return [(xr + r * xi) / d, (xi - r * xr) / d];
    }
    const r = yr / yi;
    const d = yi + r * yr;
    return [(r * xr + xi) / d, (r * xi - xr) / d];
  };
  // The end of JAMA's hqr2: the eigenvectors of the Schur form h, by back substitution, then V times them, in V. A
  // real eigenvalue d[n] has its vector in column n; a pair d[n] ± e[n]i with e[n] > 0 has re + im i in columns n
  // and n + 1.
  const schurVectors = (h, d, e, norm, V) => {
    const nn = h.length;
    if (norm === 0) return;
    let p;
    let q;
    let r = 0;
    let s = 0;
    let t;
    let w;
    let x;
    let y;
    let z = 0;
    for (let n = nn - 1; n >= 0; n--) {
      p = d[n];
      q = e[n];
      if (q === 0) {
        // A real vector.
        let l = n;
        h[n][n] = 1;
        for (let i = n - 1; i >= 0; i--) {
          w = h[i][i] - p;
          r = 0;
          for (let j = l; j <= n; j++) r += h[i][j] * h[j][n];
          if (e[i] < 0) {
            z = w;
            s = r;
          } else {
            l = i;
            if (e[i] === 0) {
              h[i][n] = w !== 0 ? -r / w : -r / (EPS * norm);
            } else {
              // Two real equations.
              x = h[i][i + 1];
              y = h[i + 1][i];
              q = (d[i] - p) * (d[i] - p) + e[i] * e[i];
              t = (x * s - z * r) / q;
              h[i][n] = t;
              h[i + 1][n] = Math.abs(x) > Math.abs(z) ? (-r - w * t) / x : (-s - y * t) / z;
            }
            // Overflow control.
            t = Math.abs(h[i][n]);
            if ((EPS * t) * t > 1) for (let j = i; j <= n; j++) h[j][n] /= t;
          }
        }
      } else if (q < 0) {
        // A complex vector: the last value imaginary, so the system is triangular.
        let l = n - 1;
        if (Math.abs(h[n][n - 1]) > Math.abs(h[n - 1][n])) {
          h[n - 1][n - 1] = q / h[n][n - 1];
          h[n - 1][n] = -(h[n][n] - p) / h[n][n - 1];
        } else {
          [h[n - 1][n - 1], h[n - 1][n]] = cdiv(0, -h[n - 1][n], h[n - 1][n - 1] - p, q);
        }
        h[n][n - 1] = 0;
        h[n][n] = 1;
        for (let i = n - 2; i >= 0; i--) {
          let ra = 0;
          let sa = 0;
          for (let j = l; j <= n; j++) {
            ra += h[i][j] * h[j][n - 1];
            sa += h[i][j] * h[j][n];
          }
          w = h[i][i] - p;
          if (e[i] < 0) {
            z = w;
            r = ra;
            s = sa;
          } else {
            l = i;
            if (e[i] === 0) {
              [h[i][n - 1], h[i][n]] = cdiv(-ra, -sa, w, q);
            } else {
              // Two complex equations.
              x = h[i][i + 1];
              y = h[i + 1][i];
              let vr = (d[i] - p) * (d[i] - p) + e[i] * e[i] - q * q;
              const vi = (d[i] - p) * 2 * q;
              if (vr === 0 && vi === 0) {
                vr = EPS * norm * (Math.abs(w) + Math.abs(q) + Math.abs(x) + Math.abs(y) + Math.abs(z));
              }
              [h[i][n - 1], h[i][n]] = cdiv(x * r - z * ra + q * sa, x * s - z * sa - q * ra, vr, vi);
              if (Math.abs(x) > Math.abs(z) + Math.abs(q)) {
                h[i + 1][n - 1] = (-ra - w * h[i][n - 1] + q * h[i][n]) / x;
                h[i + 1][n] = (-sa - w * h[i][n] - q * h[i][n - 1]) / x;
              } else {
                [h[i + 1][n - 1], h[i + 1][n]] = cdiv(-r - y * h[i][n - 1], -s - y * h[i][n], z, q);
              }
            }
            // Overflow control.
            t = Math.max(Math.abs(h[i][n - 1]), Math.abs(h[i][n]));
            if ((EPS * t) * t > 1) {
              for (let j = i; j <= n; j++) {
                h[j][n - 1] /= t;
                h[j][n] /= t;
              }
            }
          }
        }
      }
    }
    // Back to the vectors of the matrix: V times the vectors of h, from the last column.
    for (let j = nn - 1; j >= 0; j--) {
      for (let i = 0; i < nn; i++) {
        z = 0;
        for (let k = 0; k <= j; k++) z += V[i][k] * h[k][j];
        V[i][j] = z;
      }
    }
  };
  // A vector with 2-norm 1 and its largest value (the first of the largest |value|) real and positive, as LAPACK's
  // dgeev, which MATLAB calls, makes it real. The values are divided by the largest |value| first, so no square
  // overflows.
  const unitVector = (re, im) => {
    const C = A.complex;
    let big = 0;
    let at = 0;
    for (let k = 0; k < re.length; k++) {
      const a = C.abs(re[k], im[k]);
      if (a > big) { big = a; at = k; }
    }
    if (big === 0) return [re, im];
    const xr = re.map((t) => t / big);
    const xi = im.map((t) => t / big);
    let s = 0;
    for (let k = 0; k < xr.length; k++) s += xr[k] * xr[k] + xi[k] * xi[k];
    const norm = Math.sqrt(s);
    const size = C.abs(xr[at], xi[at]);
    const ur = xr[at] / size / norm;
    const ui = -xi[at] / size / norm;
    const out = xr.map((t, k) => C.mulPlain(t, xi[k], ur, ui));
    out[at][1] = 0;
    return [out.map((z) => z[0]), out.map((z) => z[1])];
  };
  // [V, D] = eig(A) for any square A that is not symmetric: [V re, V im, d, e] by columns, or null.
  const eigenvectors = (rows) => {
    const n = rows.length;
    const [first, unit] = prescale(rows);
    const h = rows.map((r) => r.map((x) => x * first * unit));
    const scale = balance(h);
    const V = rows.map((r) => r.map(() => 0));
    orthes(h, V);
    const out = hqr(h, V);
    if (!out) return null;
    const [d, e, norm] = out;
    schurVectors(h, d, e, norm, V);
    const cols = [];
    for (let j = 0; j < n; j++) {
      const col = (c) => V.map((r, i) => r[c] * scale[i]);
      let re;
      let im;
      if (e[j] === 0) [re, im] = [col(j), V.map(() => 0)];
      else if (e[j] > 0) [re, im] = [col(j), col(j + 1)];
      else [re, im] = [col(j - 1), col(j).map((t) => -t)];
      cols.push(unitVector(re, im));
    }
    return [cols, d.map((x) => x / unit / first), e.map((x) => x / unit / first)];
  };
  // The eigenvalues of a square matrix, as rows: [re, im], or null when QR does not converge.
  const eigenvalues = (rows) => {
    const n = rows.length;
    if (!n) return [[], []];
    if (symmetric(rows)) {
      const [d] = jacobiEig(rows);
      const order = ascending(d);
      return [order.map((i) => d[i]), order.map(() => 0)];
    }
    const [first, unit] = prescale(rows);
    const h = rows.map((r) => r.map((x) => x * first * unit));
    balance(h);
    orthes(h);
    const out = hqr(h);
    return out && [out[0].map((x) => x / unit / first), out[1].map((x) => x / unit / first)];
  };
  const column = (re, im) => M().narrow(M().cplx(re.length, 1, Float64Array.from(re), Float64Array.from(im)));

  // eig(A): the eigenvalues as a column. [V, D] = eig(A) for a symmetric A: V has unit columns, D is diagonal.
  // Each column of V has its largest value (the first of the largest) positive.
  const eig = (v, n, fail) => {
    const mm = M();
    if (mm.isComplex(v)) return ceig(v, n, fail);
    // NaN or Inf in A: every eigenvalue is NaN, as MATLAB. The vectors are an error there.
    const [r, c] = mm.shape(v);
    if (r === c && n < 2 && !finite(rowsOf(v))) return [mm.tidy(new mm.Mat(r, 1, new Float64Array(r).fill(NaN)))];
    const rows = square(v, 'eig', fail);
    const size = rows.length;
    if (n < 2) {
      const out = eigenvalues(rows);
      if (!out) fail('converge', 'eig');
      return [column(out[0], out[1])];
    }
    if (!symmetric(rows)) {
      const out = eigenvectors(rows);
      if (!out) fail('converge', 'eig');
      const [cols, d, e] = out;
      const Vr = new Float64Array(size * size);
      const Vi = new Float64Array(size * size);
      const Dr = new Float64Array(size * size);
      const Di = new Float64Array(size * size);
      cols.forEach(([re, im], j) => {
        for (let i = 0; i < size; i++) {
          Vr[i * size + j] = re[i];
          Vi[i * size + j] = im[i];
        }
        Dr[j * size + j] = d[j];
        Di[j * size + j] = e[j];
      });
      return [mm.narrow(mm.cplx(size, size, Vr, Vi)), mm.narrow(mm.cplx(size, size, Dr, Di))];
    }
    const [d, vec] = jacobiEig(rows);
    const order = ascending(d);
    const V = new mm.Mat(size, size, new Float64Array(size * size));
    const D = new mm.Mat(size, size, new Float64Array(size * size));
    order.forEach((from, j) => {
      let big = 0;
      for (let i = 0; i < size; i++) if (Math.abs(vec[i][from]) > Math.abs(vec[big][from])) big = i;
      const sign = vec[big][from] < 0 ? -1 : 1;
      for (let i = 0; i < size; i++) V.data[i * size + j] = sign * vec[i][from];
      D.data[j * size + j] = d[from];
    });
    return [mm.tidy(V), mm.tidy(D)];
  };

  // roots(p): leading zeros go, trailing zeros are roots at 0 (they come first), leading values so small that
  // p(2:end) / p(1) overflows go too. Then the eigenvalues of the companion matrix, the method that MATLAB's
  // documentation of roots gives.
  const roots = (v, fail) => {
    const mm = M();
    if (mm.isMat(v) && v.rows > 1 && v.cols > 1) fail('vector', 'roots');
    if (mm.isComplex(v)) return croots(v, fail);
    let c = Array.from(mm.values(v));
    if (mm.isLogical(v)) {
      // A logical p, as MATLAB R2026b: when all its roots are 0, they are logical values. Any other p stops there,
      // since eig takes no logical value.
      const [first, last] = [c.indexOf(1), c.lastIndexOf(1)];
      if (last > first) fail('nological', 'roots');
      const count = first < 0 ? 0 : c.length - 1 - last;
      return new mm.Mat(count, 1, new Float64Array(count), false, true);
    }
    if (!c.every(Number.isFinite)) fail('finite', 'roots');
    const nz = c.map((x, i) => (x !== 0 ? i : -1)).filter((i) => i >= 0);
    if (!nz.length) return new mm.Mat(0, 1);
    const zeros = c.length - 1 - nz[nz.length - 1];
    c = c.slice(nz[0], nz[nz.length - 1] + 1);
    let d = c.slice(1).map((x) => x / c[0]);
    while (d.some((x) => !Number.isFinite(x))) {
      c = c.slice(1);
      d = c.slice(1).map((x) => x / c[0]);
    }
    const re = new Array(zeros).fill(0);
    const im = new Array(zeros).fill(0);
    const n = c.length;
    if (n > 1) {
      const a = Array.from({ length: n - 1 }, (_, i) => Array.from({ length: n - 1 }, (_, j) => (i === j + 1 ? 1 : 0)));
      // -d as MATLAB writes it, a(1,:) = -d: -0 where d is 0.
      for (let j = 0; j < n - 1; j++) a[0][j] = -d[j];
      const out = eigenvalues(a);
      if (!out) fail('converge', 'roots');
      re.push(...out[0]);
      im.push(...out[1]);
    }
    return re.length ? column(re, im) : new mm.Mat(0, 1);
  };

  // ----- singular values: one-sided Jacobi -----
  // One-sided Jacobi (Hestenes) on n columns of length m, m >= n, scaled by a power of 2 so the largest value is near
  // 1, which keeps the sums of squares from overflowing. Rotations make the columns orthogonal; with vectors, their
  // product goes into V (n × n, rows). Gives { u, V, first, scale }: the rotated columns, still scaled.
  const oneSided = (cols, m, n, vectors) => {
    const [first, scale] = scaleOf(cols);
    const u = cols.map((col) => col.map((x) => x * first * scale));
    const V = vectors ? Array.from({ length: n }, (_, i) => Array.from({ length: n }, (_, j) => (i === j ? 1 : 0))) : null;
    const dot = (a, b) => {
      let s = 0;
      for (let k = 0; k < m; k++) s += a[k] * b[k];
      return s;
    };
    for (let sweep = 0; sweep < MAX_SWEEPS; sweep++) {
      let rotated = false;
      for (let p = 0; p < n - 1; p++) {
        for (let q = p + 1; q < n; q++) {
          const alpha = dot(u[p], u[p]);
          const beta = dot(u[q], u[q]);
          const gamma = dot(u[p], u[q]);
          if (gamma === 0 || Math.abs(gamma) <= EPS * Math.sqrt(alpha) * Math.sqrt(beta)) continue;
          rotated = true;
          const t = tangent((beta - alpha) / (2 * gamma));
          const c = 1 / Math.sqrt(1 + t * t);
          const s = t * c;
          for (let k = 0; k < m; k++) {
            const x = u[p][k];
            const y = u[q][k];
            u[p][k] = c * x - s * y;
            u[q][k] = s * x + c * y;
          }
          if (V) {
            for (let k = 0; k < n; k++) {
              const x = V[k][p];
              const y = V[k][q];
              V[k][p] = c * x - s * y;
              V[k][q] = s * x + c * y;
            }
          }
        }
      }
      if (!rotated) break;
    }
    return { u, V, first, scale };
  };
  // The columns of a matrix given as rows, or of its transpose when it is wide: [cols, m, n, wide], m >= n.
  const tall = (rows) => {
    const m = rows.length;
    const n = m ? rows[0].length : 0;
    if (m >= n) return [Array.from({ length: n }, (_, j) => rows.map((r) => r[j])), m, n, false];
    return [rows.map((r) => r.slice()), n, m, true];
  };
  // The singular values of a matrix given as rows, largest first.
  const singular = (rows) => {
    const [cols, m, n] = tall(rows);
    if (!m || !n) return [];
    if (cols.every((col) => col.every((x) => x === 0))) return new Array(n).fill(0);
    const { u, first, scale } = oneSided(cols, m, n, false);
    const sv = u.map((col) => Math.sqrt(M().dot2(col, col)) / scale / first);
    return sv.sort((a, b) => b - a);
  };
  // Columns of length m that are orthonormal, from the k given ones (unit, orthogonal) up to count: each time,
  // Gram-Schmidt, twice, on each of e1, e2... em, and the one with the most left (the first of the largest) joins.
  // Its size is at least sqrt((m - k) / m), so the new column keeps its digits.
  const complete = (basis, m, count) => {
    const out = basis.map((col) => col.slice());
    while (out.length < count) {
      let best = null;
      let bestSize = -1;
      for (let e = 0; e < m; e++) {
        const w = new Array(m).fill(0);
        w[e] = 1;
        for (let pass = 0; pass < 2; pass++) {
          for (const q of out) {
            let d = 0;
            for (let k = 0; k < m; k++) d += q[k] * w[k];
            for (let k = 0; k < m; k++) w[k] -= d * q[k];
          }
        }
        let s = 0;
        for (let k = 0; k < m; k++) s += w[k] * w[k];
        const size = Math.sqrt(s);
        if (size > bestSize) { best = w; bestSize = size; }
      }
      out.push(best.map((x) => x / bestSize));
    }
    return out;
  };
  // [U, S, V] of a matrix given as rows, m × n: A = U S V'. econ: U m × k, S k × k, V n × k with k = min(m, n).
  // Else U m × m, S m × n, V n × n. Each column of the right vectors of the tall form (V, or U when A is wide) has
  // its largest value (the first of the largest) positive.
  const decompose = (rows, econ) => {
    const [cols, m, n, wide] = tall(rows);
    const k = Math.min(m, n);
    let left = [];
    let right = Array.from({ length: n }, (_, i) => Array.from({ length: n }, (_, j) => (i === j ? 1 : 0)));
    let sv = [];
    if (k) {
      const { u, V, first, scale } = oneSided(cols, m, n, true);
      const norms = u.map((col) => Math.sqrt(M().dot2(col, col)));
      const order = norms.map((x, i) => i).sort((i, j) => norms[j] - norms[i] || i - j);
      sv = order.map((j) => norms[j] / scale / first);
      right = Array.from({ length: n }, (_, i) => order.map((j) => V[i][j]));
      const kept = [];
      order.forEach((j, c) => {
        let big = 0;
        for (let i = 0; i < n; i++) if (Math.abs(right[i][c]) > Math.abs(right[big][c])) big = i;
        const sign = right[big][c] < 0 ? -1 : 1;
        for (let i = 0; i < n; i++) right[i][c] *= sign;
        if (norms[j] > 0) kept.push(u[j].map((x) => (sign * x) / norms[j]));
      });
      left = kept;
    }
    // Left vectors as columns: the kept ones, then a completion, up to n (econ) or m.
    const leftCols = complete(left, m, econ ? n : m);
    const L = Array.from({ length: m }, (_, i) => leftCols.map((col) => col[i]));
    const R = right;
    // S is m × n (tall form), or n × n with econ.
    const sRows = econ ? n : m;
    const S = Array.from({ length: sRows }, (_, i) => Array.from({ length: n }, (_, j) => (i === j && i < sv.length ? sv[i] : 0)));
    if (!wide) return [L, S, R];
    // A' = L S R', so A = R S' L'.
    return [R, S[0].map((_, j) => S.map((r) => r[j])), L];
  };
  const fromRows = (rows, r, c) => {
    const mm = M();
    return mm.tidy(new mm.Mat(r, c, Float64Array.from(rows.flat())));
  };
  // svd(A): the singular values as a column. [U, S, V] = svd(A), svd(A, 'econ') and svd(A, 0), as MATLAB: with 0,
  // econ only when A has more rows than columns.
  const svd = (v, n, option, fail) => {
    const mm = M();
    const rows = rowsOf(v);
    const complex = mm.isComplex(v);
    const imag = complex ? crowsOf(v)[1] : null;
    let econ = false;
    if (option !== undefined) {
      if (option === 'econ' || option === 0) econ = option === 'econ' || mm.shape(v)[0] > mm.shape(v)[1];
      else fail('svdopt', 'svd');
    }
    // NaN or Inf in A: every value is NaN, as MATLAB. The vectors are an error there.
    if (!finite(rows) || (complex && !finite(imag))) {
      if (n > 1) fail('finite', 'svd');
      const s = Math.min(...mm.shape(v));
      return [mm.tidy(new mm.Mat(s, 1, new Float64Array(s).fill(NaN)))];
    }
    if (n < 2) {
      const s = complex ? csingular(rows, imag) : singular(rows);
      return [mm.tidy(new mm.Mat(s.length, 1, Float64Array.from(s)))];
    }
    const [r, c] = mm.shape(v);
    const eye = (k) => Array.from({ length: k }, (_, i) => Array.from({ length: k }, (_, j) => (i === j ? 1 : 0)));
    // An empty A, as MATLAB: U = eye(r), S = zeros(r, c), V = eye(c); with econ, r × 0, 0 × 0 and c × 0.
    if (!r || !c) {
      return econ ? [new mm.Mat(r, 0), new mm.Mat(0, 0), new mm.Mat(c, 0)]
        : [fromRows(eye(r), r, r), new mm.Mat(r, c), fromRows(eye(c), c, c)];
    }
    if (complex) {
      const [[Ur, Ui], S, [Vr, Vi]] = cdecompose(rows, imag, econ);
      return [fromCRows(Ur, Ui, r, Ur[0].length), fromRows(S, S.length, S[0].length), fromCRows(Vr, Vi, c, Vr[0].length)];
    }
    const [U, S, V] = decompose(rows, econ);
    return [fromRows(U, r, U[0].length), fromRows(S, S.length, S[0].length), fromRows(V, c, V[0].length)];
  };
  // The 2-norm of a matrix: its largest singular value. 0 for an empty one; NaN when a value is NaN, else Inf when
  // one is infinite.
  const norm2 = (v) => {
    const rows = rowsOf(v);
    const imag = M().isComplex(v) ? crowsOf(v)[1] : null;
    const all = imag ? [...rows, ...imag] : rows;
    if (!finite(all)) return all.some((r) => r.some(Number.isNaN)) ? NaN : Infinity;
    const s = imag ? csingular(rows, imag) : singular(rows);
    return s.length ? s[0] : 0;
  };

  // ----- complex matrices -----
  // A complex matrix is two arrays of rows, re and im. Products are plain (a c - b d, a d + b c), quotients Smith's
  // (complex.js div), sizes complex.js abs (NumPy's), as in numeric.js.
  const cabs1 = (r, i) => Math.abs(r) + Math.abs(i);
  const zeros = (n, m = n) => Array.from({ length: n }, () => new Array(m).fill(0));
  const identity = (n) => Array.from({ length: n }, (_, i) => Array.from({ length: n }, (_, j) => (i === j ? 1 : 0)));
  const crowsOf = (v) => {
    const mm = M();
    const [r, c] = mm.shape(v);
    const im = mm.imagOf(v);
    return [rowsOf(v), Array.from({ length: r }, (_, i) => Array.from(im.subarray(i * c, (i + 1) * c)))];
  };
  const fromCRows = (re, im, r, c) => {
    const mm = M();
    if (!r || !c) return new mm.Mat(r, c);
    return mm.narrow(mm.cplx(r, c, Float64Array.from(re.flat()), Float64Array.from(im.flat())));
  };
  // A = A' (the conjugate transpose), as MATLAB's ishermitian: exact, so the diagonal is real.
  const hermitian = (re, im) => re.every((r, i) => r.every((x, j) => x === re[j][i] && im[i][j] === -im[j][i]));

  // A Hermitian A: cyclic Jacobi. Each rotation on (p, q) first turns a[p][q] real: column q times conj(w) and row q
  // times w, with w = a[p][q] / |a[p][q]|. Then the rotation of the real symmetric case, on complex values. Gives
  // [eigenvalues (real), V re, V im], before sorting.
  const cjacobiEig = (re0, im0) => {
    const C = A.complex;
    const n = re0.length;
    const [first, scale] = scaleOf([...re0, ...im0]);
    const ar = re0.map((r) => r.map((x) => x * first * scale));
    const ai = im0.map((r) => r.map((x) => x * first * scale));
    for (let i = 0; i < n; i++) ai[i][i] = 0;
    const vr = identity(n);
    const vi = zeros(n);
    for (let sweep = 0; sweep < MAX_SWEEPS; sweep++) {
      let rotated = false;
      for (let p = 0; p < n - 1; p++) {
        for (let q = p + 1; q < n; q++) {
          const size = C.abs(ar[p][q], ai[p][q]);
          if (size === 0 || size <= EPS * Math.sqrt(Math.abs(ar[p][p])) * Math.sqrt(Math.abs(ar[q][q]))) continue;
          rotated = true;
          const wr = ar[p][q] / size;
          const wi = ai[p][q] / size;
          for (let k = 0; k < n; k++) {
            if (k !== q) {
              const x = ar[k][q];
              const y = ai[k][q];
              ar[k][q] = x * wr + y * wi;
              ai[k][q] = y * wr - x * wi;
              ar[q][k] = ar[k][q];
              ai[q][k] = -ai[k][q];
            }
            const x = vr[k][q];
            const y = vi[k][q];
            vr[k][q] = x * wr + y * wi;
            vi[k][q] = y * wr - x * wi;
          }
          const t = tangent((ar[q][q] - ar[p][p]) / (2 * size));
          const c = 1 / Math.sqrt(1 + t * t);
          const s = t * c;
          const tau = s / (1 + c);
          ar[p][p] -= t * size;
          ar[q][q] += t * size;
          ar[p][q] = 0;
          ai[p][q] = 0;
          ar[q][p] = 0;
          ai[q][p] = 0;
          const turn = (xr, xi, k, both) => {
            const gr = xr[k][p];
            const gi = xi[k][p];
            const hr = xr[k][q];
            const hi = xi[k][q];
            xr[k][p] = gr - s * (hr + gr * tau);
            xi[k][p] = gi - s * (hi + gi * tau);
            xr[k][q] = hr + s * (gr - hr * tau);
            xi[k][q] = hi + s * (gi - hi * tau);
            if (both) {
              xr[p][k] = xr[k][p];
              xi[p][k] = -xi[k][p];
              xr[q][k] = xr[k][q];
              xi[q][k] = -xi[k][q];
            }
          };
          for (let k = 0; k < n; k++) {
            if (k !== p && k !== q) turn(ar, ai, k, true);
            turn(vr, vi, k, false);
          }
        }
      }
      if (!rotated) break;
    }
    return [ar.map((r, i) => r[i] / scale / first), vr, vi];
  };

  // Any other complex A. EISPACK's cbalance: balance by powers of 2, with |re| + |im| as the size of a value.
  const cbalance = (hr, hi) => {
    const n = hr.length;
    const scale = new Array(n).fill(1);
    let noconv = true;
    while (noconv) {
      noconv = false;
      for (let i = 0; i < n; i++) {
        let c = 0;
        let r = 0;
        for (let j = 0; j < n; j++) {
          if (j === i) continue;
          c += cabs1(hr[j][i], hi[j][i]);
          r += cabs1(hr[i][j], hi[i][j]);
        }
        if (c === 0 || r === 0) continue;
        let g = r / 2;
        let f = 1;
        const s = c + r;
        while (c < g) { f *= 2; c *= 4; }
        g = r * 2;
        while (c >= g) { f /= 2; c /= 4; }
        if ((c + r) / f < 0.95 * s && scaleFits(scale[i], f)) {
          noconv = true;
          g = 1 / f;
          scale[i] *= f;
          for (let j = 0; j < n; j++) if (j !== i) { hr[i][j] *= g; hi[i][j] *= g; }
          for (let j = 0; j < n; j++) if (j !== i) { hr[j][i] *= f; hi[j][i] *= f; }
        }
      }
    }
    return scale;
  };
  // Householder reduction to Hessenberg form, in place; the product of the reflections goes into Q (from I), when
  // given. Reflector k sends x = h[k+1..][k] to alpha e1, alpha = -(x0 / |x0|) |x| (|x| when x0 is 0), as numeric.js
  // clstsq; x is divided by the sum of |re| + |im| first, so no square overflows (the reflector does not change).
  const chessenberg = (hr, hi, Qr = null, Qi = null) => {
    const C = A.complex;
    const n = hr.length;
    for (let k = 0; k < n - 2; k++) {
      let scale = 0;
      for (let i = k + 1; i < n; i++) scale += cabs1(hr[i][k], hi[i][k]);
      if (scale === 0) continue;
      const m = n - k - 1;
      const vr = [];
      const vi = [];
      let ss = 0;
      for (let i = k + 1; i < n; i++) {
        const x = hr[i][k] / scale;
        const y = hi[i][k] / scale;
        vr.push(x);
        vi.push(y);
        ss += x * x + y * y;
      }
      const norm = Math.sqrt(ss);
      const size = C.abs(vr[0], vi[0]);
      const alr = size === 0 ? norm : -(vr[0] / size) * norm;
      const ali = size === 0 ? 0 : -(vi[0] / size) * norm;
      vr[0] -= alr;
      vi[0] -= ali;
      let vv = 0;
      for (let i = 0; i < m; i++) vv += vr[i] * vr[i] + vi[i] * vi[i];
      const f = 2 / vv;
      // From the left, rows k+1.., columns k..: h -= f v (v' h).
      for (let j = k; j < n; j++) {
        let sr = 0;
        let si = 0;
        for (let i = 0; i < m; i++) {
          sr += vr[i] * hr[k + 1 + i][j] + vi[i] * hi[k + 1 + i][j];
          si += vr[i] * hi[k + 1 + i][j] - vi[i] * hr[k + 1 + i][j];
        }
        sr *= f;
        si *= f;
        for (let i = 0; i < m; i++) {
          hr[k + 1 + i][j] -= vr[i] * sr - vi[i] * si;
          hi[k + 1 + i][j] -= vr[i] * si + vi[i] * sr;
        }
      }
      // From the right, every row, columns k+1..: h -= f (h v) v'.
      const right = (Mr, Mi) => {
        for (let r = 0; r < n; r++) {
          let sr = 0;
          let si = 0;
          for (let i = 0; i < m; i++) {
            sr += Mr[r][k + 1 + i] * vr[i] - Mi[r][k + 1 + i] * vi[i];
            si += Mr[r][k + 1 + i] * vi[i] + Mi[r][k + 1 + i] * vr[i];
          }
          sr *= f;
          si *= f;
          for (let i = 0; i < m; i++) {
            Mr[r][k + 1 + i] -= sr * vr[i] + si * vi[i];
            Mi[r][k + 1 + i] -= si * vr[i] - sr * vi[i];
          }
        }
      };
      right(hr, hi);
      if (Qr) right(Qr, Qi);
      hr[k + 1][k] = alr * scale;
      hi[k + 1][k] = ali * scale;
      for (let i = k + 2; i < n; i++) {
        hr[i][k] = 0;
        hi[i][k] = 0;
      }
    }
  };
  // The complex Schur form by single shift QR, as LAPACK's zlahqr, with a Givens rotation for each step of the chase:
  // Wilkinson's shift (the eigenvalue of the last 2 × 2 nearer its last value), exceptional shifts at iterations 10
  // and 20 of a block, and the test of hqr for a small subdiagonal value. h ends upper triangular; each rotation goes
  // into Z too, when given. Gives [re, im] of the diagonal, or null after 30 max(10, n) iterations on one block.
  const cschur = (hr, hi, Zr = null, Zi = null) => {
    const C = A.complex;
    const hyp = C.hypot;
    const nn = hr.length;
    const small = SMALL * nn;
    let norm = 0;
    for (let i = 0; i < nn; i++) for (let j = Math.max(i - 1, 0); j < nn; j++) norm += cabs1(hr[i][j], hi[i][j]);
    const limit = 30 * Math.max(10, nn);
    let top = nn - 1;
    let its = 0;
    while (top >= 0) {
      let l = top;
      while (l > 0) {
        const sub = cabs1(hr[l][l - 1], hi[l][l - 1]);
        if (sub <= small) break;
        let s = cabs1(hr[l - 1][l - 1], hi[l - 1][l - 1]) + cabs1(hr[l][l], hi[l][l]);
        if (s === 0) s = norm;
        if (sub <= EPS * s) {
          const up = cabs1(hr[l - 1][l], hi[l - 1][l]);
          const ab = Math.max(sub, up);
          const ba = Math.min(sub, up);
          const last = cabs1(hr[l][l], hi[l][l]);
          const gap = cabs1(hr[l - 1][l - 1] - hr[l][l], hi[l - 1][l - 1] - hi[l][l]);
          const aa = Math.max(last, gap);
          const bb = Math.min(last, gap);
          const t = aa + ab;
          if (ba * (ab / t) <= Math.max(small, EPS * (bb * (aa / t)))) break;
        }
        l--;
      }
      if (l > 0) {
        hr[l][l - 1] = 0;
        hi[l][l - 1] = 0;
      }
      if (l === top) {
        top--;
        its = 0;
        continue;
      }
      its++;
      if (its > limit) return null;
      let mr;
      let mi;
      if (its === 10) {
        mr = 0.75 * cabs1(hr[l + 1][l], hi[l + 1][l]) + hr[l][l];
        mi = hi[l][l];
      } else if (its === 20) {
        mr = 0.75 * cabs1(hr[top][top - 1], hi[top][top - 1]) + hr[top][top];
        mi = hi[top][top];
      } else {
        // The eigenvalue of [a b; c d] nearer d: d - b c / (p + disc), p = (a - d) / 2, disc = sqrt(p^2 + b c), with
        // the sign of disc that makes the divisor larger.
        const pr = (hr[top - 1][top - 1] - hr[top][top]) / 2;
        const pi = (hi[top - 1][top - 1] - hi[top][top]) / 2;
        const [bcr, bci] = C.mulPlain(hr[top - 1][top], hi[top - 1][top], hr[top][top - 1], hi[top][top - 1]);
        const [p2r, p2i] = C.mulPlain(pr, pi, pr, pi);
        const [dr, di] = C.sqrt(p2r + bcr, p2i + bci);
        const plus = cabs1(pr + dr, pi + di) >= cabs1(pr - dr, pi - di);
        const qr = plus ? pr + dr : pr - dr;
        const qi = plus ? pi + di : pi - di;
        mr = hr[top][top];
        mi = hi[top][top];
        if (qr !== 0 || qi !== 0) {
          const [tr, ti] = C.div(bcr, bci, qr, qi);
          mr -= tr;
          mi -= ti;
        }
      }
      for (let k = l; k < top; k++) {
        const xr = k === l ? hr[l][l] - mr : hr[k][k - 1];
        const xi = k === l ? hi[l][l] - mi : hi[k][k - 1];
        const yr = k === l ? hr[l + 1][l] : hr[k + 1][k - 1];
        const yi = k === l ? hi[l + 1][l] : hi[k + 1][k - 1];
        const ay = C.abs(yr, yi);
        if (ay === 0) continue;
        // G = [c s; -conj(s) c], c real, with G [x; y] = [r; 0].
        const ax = C.abs(xr, xi);
        let c;
        let sr;
        let si;
        if (ax === 0) {
          c = 0;
          sr = yr / ay;
          si = -yi / ay;
        } else {
          const nrm = hyp(ax, ay);
          c = ax / nrm;
          const ur = xr / ax;
          const ui = xi / ax;
          sr = (ur * yr + ui * yi) / nrm;
          si = (ui * yr - ur * yi) / nrm;
        }
        for (let j = Math.max(l, k - 1); j < nn; j++) {
          const ar = hr[k][j];
          const ai = hi[k][j];
          const br = hr[k + 1][j];
          const bi = hi[k + 1][j];
          hr[k][j] = c * ar + (sr * br - si * bi);
          hi[k][j] = c * ai + (sr * bi + si * br);
          hr[k + 1][j] = c * br - (sr * ar + si * ai);
          hi[k + 1][j] = c * bi - (sr * ai - si * ar);
        }
        const right = (Mr, Mi, last) => {
          for (let i = 0; i <= last; i++) {
            const ar = Mr[i][k];
            const ai = Mi[i][k];
            const br = Mr[i][k + 1];
            const bi = Mi[i][k + 1];
            Mr[i][k] = c * ar + (br * sr + bi * si);
            Mi[i][k] = c * ai + (bi * sr - br * si);
            Mr[i][k + 1] = c * br - (ar * sr - ai * si);
            Mi[i][k + 1] = c * bi - (ar * si + ai * sr);
          }
        };
        right(hr, hi, Math.min(k + 2, top));
        if (Zr) right(Zr, Zi, nn - 1);
        if (k > l) {
          hr[k + 1][k - 1] = 0;
          hi[k + 1][k - 1] = 0;
        }
      }
    }
    return [hr.map((r, i) => r[i]), hi.map((r, i) => r[i])];
  };
  // The eigenvectors of the upper triangular T, as LAPACK's ztrevc: for each k, x[k] = 1, then x[i] for i from k - 1
  // down from (T[i][i] - T[k][k]) x[i] = -sum of T[i][j] x[j], j > i, with a difference below
  // smin = max(eps |T[k][k]|, small) taken as smin. A value past 2^500 scales x[i..k] by 2^-500. Then Z x.
  const cvectors = (tr, ti, Zr, Zi) => {
    const C = A.complex;
    const n = tr.length;
    const out = [];
    for (let k = 0; k < n; k++) {
      const smin = Math.max(EPS * cabs1(tr[k][k], ti[k][k]), SMALL * n);
      const xr = new Array(k + 1).fill(0);
      const xi = new Array(k + 1).fill(0);
      xr[k] = 1;
      for (let i = k - 1; i >= 0; i--) {
        let sr = 0;
        let si = 0;
        for (let j = i + 1; j <= k; j++) {
          sr += tr[i][j] * xr[j] - ti[i][j] * xi[j];
          si += tr[i][j] * xi[j] + ti[i][j] * xr[j];
        }
        let dr = tr[i][i] - tr[k][k];
        let di = ti[i][i] - ti[k][k];
        if (cabs1(dr, di) < smin) {
          dr = smin;
          di = 0;
        }
        [xr[i], xi[i]] = C.div(-sr, -si, dr, di);
        if (cabs1(xr[i], xi[i]) > 2 ** 500) {
          for (let j = i; j <= k; j++) {
            xr[j] *= 2 ** -500;
            xi[j] *= 2 ** -500;
          }
        }
      }
      const vr = [];
      const vi = [];
      for (let r = 0; r < n; r++) {
        let a = 0;
        let b = 0;
        for (let j = 0; j <= k; j++) {
          a += Zr[r][j] * xr[j] - Zi[r][j] * xi[j];
          b += Zr[r][j] * xi[j] + Zi[r][j] * xr[j];
        }
        vr.push(a);
        vi.push(b);
      }
      out.push([vr, vi]);
    }
    return out;
  };
  // Eigenvalues of a complex matrix as [re, im], or null: ascending and real for a Hermitian one.
  const ceigenvalues = (re, im) => {
    const n = re.length;
    if (!n) return [[], []];
    if (hermitian(re, im)) {
      const [d] = cjacobiEig(re, im);
      const order = ascending(d);
      return [order.map((i) => d[i]), order.map(() => 0)];
    }
    const [first, unit] = prescale([...re, ...im]);
    const hr = re.map((r) => r.map((x) => x * first * unit));
    const hi = im.map((r) => r.map((x) => x * first * unit));
    cbalance(hr, hi);
    chessenberg(hr, hi);
    const out = cschur(hr, hi);
    return out && [out[0].map((x) => x / unit / first), out[1].map((x) => x / unit / first)];
  };
  // [V, D] of a complex matrix: [columns as [re, im], d re, d im], or null.
  const ceigenvectors = (re, im) => {
    const n = re.length;
    if (hermitian(re, im)) {
      const [d, vr, vi] = cjacobiEig(re, im);
      const order = ascending(d);
      return [order.map((j) => unitVector(vr.map((r) => r[j]), vi.map((r) => r[j]))), order.map((j) => d[j]),
        order.map(() => 0)];
    }
    const [first, unit] = prescale([...re, ...im]);
    const hr = re.map((r) => r.map((x) => x * first * unit));
    const hi = im.map((r) => r.map((x) => x * first * unit));
    const scale = cbalance(hr, hi);
    const Zr = identity(n);
    const Zi = zeros(n);
    chessenberg(hr, hi, Zr, Zi);
    const out = cschur(hr, hi, Zr, Zi);
    if (!out) return null;
    const cols = cvectors(hr, hi, Zr, Zi).map(([vr, vi]) => unitVector(vr.map((t, i) => t * scale[i]), vi.map((t, i) => t * scale[i])));
    return [cols, out[0].map((x) => x / unit / first), out[1].map((x) => x / unit / first)];
  };

  // The Schur form, A = Z T Z' with T upper triangular and Z unitary: [T, Z] as rows of pairs [re, im], or null when QR
  // does not converge. A real A goes through the real QR (hqr), so a real eigenvalue stays real and a pair stays a
  // conjugate pair. A rotation of a complex c and a real s then makes the 2 × 2 block of each pair triangular, as
  // MATLAB's rsf2csf. The matrix is not balanced: that would leave Z with columns that are not orthogonal.
  const schurForm = (v) => {
    const n = v.rows;
    if (M().isComplex(v)) {
      const [re, im] = crowsOf(v);
      const [first, unit] = prescale([...re, ...im]);
      const [hr, hi] = [re, im].map((part) => part.map((r) => r.map((x) => x * first * unit)));
      const Zr = identity(n);
      const Zi = zeros(n);
      chessenberg(hr, hi, Zr, Zi);
      if (!cschur(hr, hi, Zr, Zi)) return null;
      return [hr.map((r, i) => r.map((x, j) => (j < i ? [0, 0] : [x / unit / first, hi[i][j] / unit / first]))),
        Zr.map((r, i) => r.map((x, j) => [x, Zi[i][j]]))];
    }
    const rows = rowsOf(v);
    const [first, unit] = prescale(rows);
    const h = rows.map((r) => r.map((x) => x * first * unit));
    const V = zeros(n);
    orthes(h, V);
    const out = hqr(h, V);
    if (!out) return null;
    const [d, e] = out;
    const T = h.map((r, i) => r.map((x, j) => [j < i ? 0 : x, 0]));
    const Z = V.map((r) => r.map((x) => [x, 0]));
    for (let i = 0; i < n; i++) if (e[i] === 0) T[i][i] = [d[i], 0];
    for (let k = 0; k < n - 1; k++) {
      if (!(e[k] > 0)) continue;
      const low = h[k + 1][k];
      const re = d[k] - T[k + 1][k + 1][0];
      const size = Math.sqrt(re * re + e[k] * e[k] + low * low);
      const [cr, ci, s] = [re / size, e[k] / size, low / size];
      // (c x + s y) with the sign of ci for c or its conjugate, and (c y - s x).
      const near = (x, y, ti) => [cr * x[0] - ti * x[1] + s * y[0], cr * x[1] + ti * x[0] + s * y[1]];
      const far = (x, y, ti) => [cr * y[0] - ti * y[1] - s * x[0], cr * y[1] + ti * y[0] - s * x[1]];
      T[k + 1][k] = [low, 0];
      for (let j = k; j < n; j++) {
        const [x, y] = [T[k][j], T[k + 1][j]];
        T[k][j] = near(x, y, -ci);
        T[k + 1][j] = far(x, y, ci);
      }
      for (const [rowsOfIt, most] of [[T, k + 2], [Z, n]]) {
        for (let i = 0; i < most; i++) {
          const [x, y] = [rowsOfIt[i][k], rowsOfIt[i][k + 1]];
          rowsOfIt[i][k] = near(x, y, ci);
          rowsOfIt[i][k + 1] = far(x, y, -ci);
        }
      }
      T[k][k] = [d[k], e[k]];
      T[k + 1][k + 1] = [d[k], -e[k]];
      T[k + 1][k] = [0, 0];
    }
    return [T.map((r) => r.map(([x, y]) => [x / unit / first, y / unit / first])), Z];
  };

  // svd of a complex matrix: one-sided Jacobi on complex columns. Each rotation on (p, q) first turns
  // gamma = u_p' u_q real (u_q times conj(w), w = gamma / |gamma|), then rotates as in the real case. V gets the same.
  const coneSided = (cr, ci, m, n, vectors) => {
    const C = A.complex;
    const [first, scale] = scaleOf([...cr, ...ci]);
    const ur = cr.map((col) => col.map((x) => x * first * scale));
    const ui = ci.map((col) => col.map((x) => x * first * scale));
    const Vr = vectors ? identity(n) : null;
    const Vi = vectors ? zeros(n) : null;
    for (let sweep = 0; sweep < MAX_SWEEPS; sweep++) {
      let rotated = false;
      for (let p = 0; p < n - 1; p++) {
        for (let q = p + 1; q < n; q++) {
          let alpha = 0;
          let beta = 0;
          let gr = 0;
          let gi = 0;
          for (let k = 0; k < m; k++) {
            alpha += ur[p][k] * ur[p][k] + ui[p][k] * ui[p][k];
            beta += ur[q][k] * ur[q][k] + ui[q][k] * ui[q][k];
            gr += ur[p][k] * ur[q][k] + ui[p][k] * ui[q][k];
            gi += ur[p][k] * ui[q][k] - ui[p][k] * ur[q][k];
          }
          const g = C.abs(gr, gi);
          // As LAPACK's zgesvj, a column whose squared norm is below SMALL is left alone: it is far below
          // eps ||A||, and its products with the other column underflow, which would leave w = gamma / |gamma| without
          // its digits and turn the other column by a phase whose size is not 1.
          if (g === 0 || alpha < SMALL || beta < SMALL || g <= EPS * Math.sqrt(alpha) * Math.sqrt(beta)) continue;
          rotated = true;
          const wr = gr / g;
          const wi = gi / g;
          const t = tangent((beta - alpha) / (2 * g));
          const c = 1 / Math.sqrt(1 + t * t);
          const s = t * c;
          // Columns p and q of X (columns as arrays: X[p]) or of V (as rows: V[k][p]).
          const turn = (get, set, len) => {
            for (let k = 0; k < len; k++) {
              const [xr, xi] = get(p, k);
              const [yr0, yi0] = get(q, k);
              const yr = yr0 * wr + yi0 * wi;
              const yi = yi0 * wr - yr0 * wi;
              set(p, k, c * xr - s * yr, c * xi - s * yi);
              set(q, k, s * xr + c * yr, s * xi + c * yi);
            }
          };
          turn((j, k) => [ur[j][k], ui[j][k]], (j, k, a, b) => { ur[j][k] = a; ui[j][k] = b; }, m);
          if (Vr) turn((j, k) => [Vr[k][j], Vi[k][j]], (j, k, a, b) => { Vr[k][j] = a; Vi[k][j] = b; }, n);
        }
      }
      if (!rotated) break;
    }
    return { ur, ui, Vr, Vi, first, scale };
  };
  // The columns of A, or of A' (conjugate transpose) when A is wide: [re, im, m, n, wide], m >= n.
  const ctall = (re, im) => {
    const m = re.length;
    const n = m ? re[0].length : 0;
    if (m >= n) return [Array.from({ length: n }, (_, j) => re.map((r) => r[j])), Array.from({ length: n }, (_, j) => im.map((r) => r[j])), m, n, false];
    return [re.map((r) => r.slice()), im.map((r) => r.map((x) => -x)), n, m, true];
  };
  const cnorms = (ur, ui) => ur.map((col, j) => Math.sqrt(M().dot2([...col, ...ui[j]], [...col, ...ui[j]])));
  const csingular = (re, im) => {
    const [cr, ci, m, n] = ctall(re, im);
    if (!m || !n) return [];
    if (cr.every((col, j) => col.every((x, k) => x === 0 && ci[j][k] === 0))) return new Array(n).fill(0);
    const { ur, ui, first, scale } = coneSided(cr, ci, m, n, false);
    return cnorms(ur, ui).map((x) => x / scale / first).sort((a, b) => b - a);
  };
  // Columns of length m, orthonormal, from the given ones up to count, as complete, with d = q' w.
  const ccomplete = (basis, m, count) => {
    const out = basis.map(([r, i]) => [r.slice(), i.slice()]);
    while (out.length < count) {
      let best = null;
      let bestSize = -1;
      for (let e = 0; e < m; e++) {
        const wr = new Array(m).fill(0);
        const wi = new Array(m).fill(0);
        wr[e] = 1;
        for (let pass = 0; pass < 2; pass++) {
          for (const [qr, qi] of out) {
            let dr = 0;
            let di = 0;
            for (let k = 0; k < m; k++) {
              dr += qr[k] * wr[k] + qi[k] * wi[k];
              di += qr[k] * wi[k] - qi[k] * wr[k];
            }
            for (let k = 0; k < m; k++) {
              wr[k] -= dr * qr[k] - di * qi[k];
              wi[k] -= dr * qi[k] + di * qr[k];
            }
          }
        }
        let s = 0;
        for (let k = 0; k < m; k++) s += wr[k] * wr[k] + wi[k] * wi[k];
        const size = Math.sqrt(s);
        if (size > bestSize) { best = [wr, wi]; bestSize = size; }
      }
      out.push([best[0].map((x) => x / bestSize), best[1].map((x) => x / bestSize)]);
    }
    return out;
  };
  // [U, S, V] of a complex matrix: as decompose, with the largest value (the first of the largest |value|) of each
  // right vector of the tall form made real and positive, and its left vector turned by the same phase.
  const cdecompose = (re, im, econ) => {
    const C = A.complex;
    const [cr, ci, m, n, wide] = ctall(re, im);
    const k = Math.min(m, n);
    let left = [];
    let Rr = identity(n);
    let Ri = zeros(n);
    let sv = [];
    if (k) {
      const { ur, ui, Vr, Vi, first, scale } = coneSided(cr, ci, m, n, true);
      const norms = cnorms(ur, ui);
      const order = norms.map((x, i) => i).sort((i, j) => norms[j] - norms[i] || i - j);
      sv = order.map((j) => norms[j] / scale / first);
      Rr = Array.from({ length: n }, (_, i) => order.map((j) => Vr[i][j]));
      Ri = Array.from({ length: n }, (_, i) => order.map((j) => Vi[i][j]));
      const kept = [];
      order.forEach((j, c) => {
        let big = 0;
        let at = 0;
        for (let i = 0; i < n; i++) {
          const a = C.abs(Rr[i][c], Ri[i][c]);
          if (a > big) { big = a; at = i; }
        }
        const pr = Rr[at][c] / big;
        const pi = -Ri[at][c] / big;
        for (let i = 0; i < n; i++) [Rr[i][c], Ri[i][c]] = C.mulPlain(Rr[i][c], Ri[i][c], pr, pi);
        Ri[at][c] = 0;
        // A column left alone (squared norm below SMALL, see coneSided) is not orthogonal to the others: complete
        // finds its left vector. These columns have the smallest norms, so they come last.
        if (norms[j] * norms[j] >= SMALL) {
          const turned = ur[j].map((x, t) => C.mulPlain(x, ui[j][t], pr, pi));
          kept.push([turned.map((z) => z[0] / norms[j]), turned.map((z) => z[1] / norms[j])]);
        }
      });
      left = kept;
    }
    const leftCols = ccomplete(left, m, econ ? n : m);
    const Lr = Array.from({ length: m }, (_, i) => leftCols.map((col) => col[0][i]));
    const Li = Array.from({ length: m }, (_, i) => leftCols.map((col) => col[1][i]));
    const sRows = econ ? n : m;
    const S = Array.from({ length: sRows }, (_, i) => Array.from({ length: n }, (_, j) => (i === j && i < sv.length ? sv[i] : 0)));
    if (!wide) return [[Lr, Li], S, [Rr, Ri]];
    // A' = L S R', so A = R S' L'.
    return [[Rr, Ri], S[0].map((_, j) => S.map((r) => r[j])), [Lr, Li]];
  };

  // eig of a complex matrix: the same forms as eig.
  const ceig = (v, n, fail) => {
    const mm = M();
    const [r, c] = mm.shape(v);
    if (r !== c) fail('square', 'eig');
    const [re, im] = crowsOf(v);
    if (!finite(re) || !finite(im)) {
      if (n > 1) fail('finite', 'eig');
      return [mm.tidy(new mm.Mat(r, 1, new Float64Array(r).fill(NaN)))];
    }
    if (n < 2) {
      const out = ceigenvalues(re, im);
      if (!out) fail('converge', 'eig');
      return [column(out[0], out[1])];
    }
    const out = ceigenvectors(re, im);
    if (!out) fail('converge', 'eig');
    const [cols, dr, di] = out;
    const Vr = zeros(r);
    const Vi = zeros(r);
    const Dr = zeros(r);
    const Di = zeros(r);
    cols.forEach(([x, y], j) => {
      for (let i = 0; i < r; i++) {
        Vr[i][j] = x[i];
        Vi[i][j] = y[i];
      }
      Dr[j][j] = dr[j];
      Di[j][j] = di[j];
    });
    return [fromCRows(Vr, Vi, r, r), fromCRows(Dr, Di, r, r)];
  };
  // roots of complex coefficients: the steps of roots, with Smith's quotients, on the complex companion matrix.
  const croots = (v, fail) => {
    const mm = M();
    const C = A.complex;
    let cr = Array.from(mm.values(v));
    let ci = Array.from(mm.imagOf(v));
    if (!cr.every(Number.isFinite) || !ci.every(Number.isFinite)) fail('finite', 'roots');
    const nz = cr.map((x, i) => (x !== 0 || ci[i] !== 0 ? i : -1)).filter((i) => i >= 0);
    if (!nz.length) return new mm.Mat(0, 1);
    const zerosAt = cr.length - 1 - nz[nz.length - 1];
    cr = cr.slice(nz[0], nz[nz.length - 1] + 1);
    ci = ci.slice(nz[0], nz[nz.length - 1] + 1);
    const ratios = () => cr.slice(1).map((x, i) => C.div(x, ci[i + 1], cr[0], ci[0]));
    let d = ratios();
    while (d.some(([x, y]) => !Number.isFinite(x) || !Number.isFinite(y))) {
      cr = cr.slice(1);
      ci = ci.slice(1);
      d = ratios();
    }
    const re = new Array(zerosAt).fill(0);
    const im = new Array(zerosAt).fill(0);
    const n = cr.length;
    if (n > 1) {
      const ar = Array.from({ length: n - 1 }, (_, i) => Array.from({ length: n - 1 }, (_, j) => (i === j + 1 ? 1 : 0)));
      const ai = zeros(n - 1);
      for (let j = 0; j < n - 1; j++) {
        ar[0][j] = -d[j][0];
        ai[0][j] = -d[j][1];
      }
      const out = ceigenvalues(ar, ai);
      if (!out) fail('converge', 'roots');
      re.push(...out[0]);
      im.push(...out[1]);
    }
    return re.length ? column(re, im) : new mm.Mat(0, 1);
  };

  A.eigen = { eig, roots, svd, norm2, eigenvalues, singular, jacobiEig, prescale, balance, cbalance, orthes, hqr, decompose, ceigenvalues,
    ceigenvectors, csingular, cdecompose, schurForm };
})(globalThis.Alisti = globalThis.Alisti || {});
