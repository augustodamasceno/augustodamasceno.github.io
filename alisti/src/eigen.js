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
        if ((c + r) / f < 0.95 * s) {
          noconv = true;
          g = 1 / f;
          scale[i] *= f;
          for (let j = 0; j < n; j++) h[i][j] *= g;
          for (let j = 0; j < n; j++) h[j][i] *= f;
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
        // Two roots.
        w = h[n][n - 1] * h[n - 1][n];
        p = (h[n - 1][n - 1] - h[n][n]) / 2;
        q = p * p + w;
        z = Math.sqrt(Math.abs(q));
        h[n][n] += exshift;
        h[n - 1][n - 1] += exshift;
        x = h[n][n];
        if (q >= 0) {
          z = p >= 0 ? p + z : p - z;
          d[n - 1] = x + z;
          d[n] = d[n - 1];
          if (z !== 0) d[n] = x - w / z;
          e[n - 1] = 0;
          e[n] = 0;
          x = h[n][n - 1];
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
          d[n - 1] = x + p;
          d[n] = x + p;
          e[n - 1] = z;
          e[n] = -z;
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
    const h = rows.map((r) => r.slice());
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
    return [cols, d, e];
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
    const h = rows.map((r) => r.slice());
    balance(h);
    orthes(h);
    return hqr(h);
  };
  const column = (re, im) => M().narrow(M().cplx(re.length, 1, Float64Array.from(re), Float64Array.from(im)));

  // eig(A): the eigenvalues as a column. [V, D] = eig(A) for a symmetric A: V has unit columns, D is diagonal.
  // Each column of V has its largest value (the first of the largest) positive.
  const eig = (v, n, fail) => {
    const mm = M();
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

  // roots(p), as MATLAB's roots.m: leading zeros go, trailing zeros are roots at 0 (they come first), leading
  // values so small that p(2:end) / p(1) overflows go too. Then the eigenvalues of the companion matrix.
  const roots = (v, fail) => {
    const mm = M();
    if (mm.isMat(v) && v.rows > 1 && v.cols > 1) fail('vector', 'roots');
    let c = Array.from(mm.values(v));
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
  // Columns of length m that are orthonormal, from the k given ones (unit, orthogonal) up to count: Gram-Schmidt,
  // twice, on e1, e2... in turn, each kept when at least half of it is left.
  const complete = (basis, m, count) => {
    const out = basis.map((col) => col.slice());
    for (let e = 0; e < m && out.length < count; e++) {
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
      if (size > 0.5) out.push(w.map((x) => x / size));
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
    if (!finite(rows)) fail('finite', 'svd');
    let econ = false;
    if (option !== undefined) {
      if (option === 'econ' || option === 0) econ = option === 'econ' || mm.shape(v)[0] > mm.shape(v)[1];
      else fail('svdopt', 'svd');
    }
    if (n < 2) {
      const s = singular(rows);
      return [mm.tidy(new mm.Mat(s.length, 1, Float64Array.from(s)))];
    }
    const [r, c] = mm.shape(v);
    const eye = (k) => Array.from({ length: k }, (_, i) => Array.from({ length: k }, (_, j) => (i === j ? 1 : 0)));
    // An empty A, as MATLAB: U = eye(r), S = zeros(r, c), V = eye(c); with econ, r × 0, 0 × 0 and c × 0.
    if (!r || !c) {
      return econ ? [new mm.Mat(r, 0), new mm.Mat(0, 0), new mm.Mat(c, 0)]
        : [fromRows(eye(r), r, r), new mm.Mat(r, c), fromRows(eye(c), c, c)];
    }
    const [U, S, V] = decompose(rows, econ);
    return [fromRows(U, r, U[0].length), fromRows(S, S.length, S[0].length), fromRows(V, c, V[0].length)];
  };
  // The 2-norm of a matrix: its largest singular value. 0 for an empty one; NaN when a value is NaN, else Inf when
  // one is infinite.
  const norm2 = (v) => {
    const rows = rowsOf(v);
    if (!finite(rows)) return rows.some((r) => r.some(Number.isNaN)) ? NaN : Infinity;
    const s = singular(rows);
    return s.length ? s[0] : 0;
  };

  A.eigen = { eig, roots, svd, norm2, eigenvalues, singular, jacobiEig, balance, orthes, hqr, decompose };
})(globalThis.Alisti = globalThis.Alisti || {});
