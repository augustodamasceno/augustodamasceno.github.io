/*
  Alisti Schur Form

  Copyright (c) 2026, Augusto Damasceno.
  All rights reserved.

  The steps of hessenberg, tridiagonal, steqr, realQR and complexQR are those of LAPACK, whose notice is below.

  Copyright (c) 1992-2025 The University of Tennessee and The University of Tennessee Research Foundation.
  All rights reserved.
  Copyright (c) 2000-2025 The University of California Berkeley. All rights reserved.
  Copyright (c) 2006-2025 The University of Colorado Denver. All rights reserved.

  Redistribution and use in source and binary forms, with or without modification, are permitted provided that the
  following conditions are met:
  - Redistributions of source code must retain the above copyright notice, this list of conditions and the following
    disclaimer.
  - Redistributions in binary form must reproduce the above copyright notice, this list of conditions and the following
    disclaimer listed in this license in the documentation and/or other materials provided with the distribution.
  - Neither the name of the copyright holders nor the names of its contributors may be used to endorse or promote
    products derived from this software without specific prior written permission.
  The copyright holders provide no reassurances that the source code provided does not infringe any patent, copyright,
  or any other intellectual property rights of third parties. The copyright holders disclaim any liability to any
  recipient for claims brought against recipient by any third party for infringement of that parties intellectual
  property rights.
  THIS SOFTWARE IS PROVIDED BY THE COPYRIGHT HOLDERS AND CONTRIBUTORS "AS IS" AND ANY EXPRESS OR IMPLIED WARRANTIES,
  INCLUDING, BUT NOT LIMITED TO, THE IMPLIED WARRANTIES OF MERCHANTABILITY AND FITNESS FOR A PARTICULAR PURPOSE ARE
  DISCLAIMED. IN NO EVENT SHALL THE COPYRIGHT OWNER OR CONTRIBUTORS BE LIABLE FOR ANY DIRECT, INDIRECT, INCIDENTAL,
  SPECIAL, EXEMPLARY, OR CONSEQUENTIAL DAMAGES (INCLUDING, BUT NOT LIMITED TO, PROCUREMENT OF SUBSTITUTE GOODS OR
  SERVICES; LOSS OF USE, DATA, OR PROFITS; OR BUSINESS INTERRUPTION) HOWEVER CAUSED AND ON ANY THEORY OF LIABILITY,
  WHETHER IN CONTRACT, STRICT LIABILITY, OR TORT (INCLUDING NEGLIGENCE OR OTHERWISE) ARISING IN ANY WAY OUT OF THE USE
  OF THIS SOFTWARE, EVEN IF ADVISED OF THE POSSIBILITY OF SUCH DAMAGE.

  SPDX-License-Identifier: BSD-2-Clause AND BSD-3-Clause
*/
/* hess, schur, sqrtm, logm and rref, with MATLAB's names, call forms and defaults. Needs matrix.js, complex.js, numeric.js,
 * eigen.js and linalg.js. Tests: alisti/tests/schur.test.js and test_schur.py, against schur_ref.py (the same steps in
 * Python), the exact values (mpmath) and SciPy.
 * - hess(A): Householder reflectors with LAPACK's signs (dgehd2, zgehd2). A symmetric or Hermitian A takes the steps of
 *   dsytd2 and zhetd2 from its upper triangle, so H is tridiagonal and symmetric.
 * - schur(A): the QR iterations of dlahqr and zlahqr after hess. Each 2 × 2 block of a real T holds a pair of complex
 *   eigenvalues and has equal values on its diagonal (dlanv2). A symmetric or Hermitian A takes the QL and QR iterations
 *   of dsteqr: T is diagonal, in ascending order. schur(A, 'complex') of a real A then makes each block triangular with
 *   one rotation.
 * - sqrtm(A): the root of the complex Schur form, column by column (Björck and Hammarling 1983). The third output is
 *   the condition number of the root in the 1-norm (Higham 1987), by the estimator of Higham (1988).
 * - logm(A): the inverse scaling and squaring method on the Schur form (Al-Mohy and Higham 2012): square roots of T until it is
 *   near I, a Padé approximant of degree 7 in partial fractions, and the exact logarithms on the diagonal and beside it.
 * - rref(A) and rref(A, tol): Gauss-Jordan steps with the largest value of the column as the pivot. */
(function (A) {
  'use strict';
  const M = () => A.matrix;
  const C = () => A.complex;
  // [fewest, most] values, and the most outputs.
  const FUNCTIONS = { hess: [1, 1], schur: [1, 2], sqrtm: [1, 1], logm: [1, 1], rref: [1, 2] };
  const OUTPUTS = { hess: 2, schur: 2, sqrtm: 3, logm: 2, rref: 2 };
  const EPS = 2 ** -52;
  const TINY = 2 ** -1022;
  const signed = (x, y) => (y < 0 || Object.is(y, -0) ? -Math.abs(x) : Math.abs(x));
  const cabs1 = (x, y) => Math.abs(x) + Math.abs(y);
  // A matrix here is a pair [re, im] of lists of rows. The im of a real one is all 0.
  const zeros = (n, m = n) => Array.from({ length: n }, () => new Array(m).fill(0));
  const eye = (n) => zeros(n).map((r, i) => { r[i] = 1; return r; });
  const range = (from, to) => Array.from({ length: Math.max(0, to - from) }, (_, k) => from + k);

  // ----- Reflectors -----
  // dlarfg and zlarfg: H = I - tau v v', v[0] = 1, with H' x = [beta; 0; ...] and beta real. null when x is that already.
  const reflector = (x, y) => {
    if (!x.some((t, k) => k && t !== 0) && !y.some((t) => t !== 0)) return null;
    const beta = -signed(A.numeric.norm2([...x, ...y]), x[0]);
    const v = x.map((t, k) => (k ? C().div(t, y[k], x[0] - beta, y[0]) : [1, 0]));
    return { beta, tr: (beta - x[0]) / beta, ti: -y[0] / beta, v: v.map((t) => t[0]), w: v.map((t) => t[1]) };
  };
  // H' X on the rows at[0], at[1], ..., for the columns from "from" up to "to".
  const fromLeft = ([a, b], { tr, ti, v, w }, at, from, to) => {
    for (let j = from; j < to; j++) {
      let s = 0;
      let t = 0;
      for (let k = 0; k < at.length; k++) {
        const [x, y] = [a[at[k]][j], b[at[k]][j]];
        s += v[k] * x + w[k] * y;
        t += v[k] * y - w[k] * x;
      }
      [s, t] = [tr * s + ti * t, tr * t - ti * s];
      for (let k = 0; k < at.length; k++) {
        a[at[k]][j] -= v[k] * s - w[k] * t;
        b[at[k]][j] -= v[k] * t + w[k] * s;
      }
    }
  };
  // X H on the columns at[0], at[1], ..., for the first rows.
  const fromRight = ([a, b], { tr, ti, v, w }, at, rows) => {
    for (let i = 0; i < rows; i++) {
      let s = 0;
      let t = 0;
      for (let k = 0; k < at.length; k++) {
        const [x, y] = [a[i][at[k]], b[i][at[k]]];
        s += x * v[k] - y * w[k];
        t += x * w[k] + y * v[k];
      }
      [s, t] = [tr * s - ti * t, tr * t + ti * s];
      for (let k = 0; k < at.length; k++) {
        a[i][at[k]] -= s * v[k] + t * w[k];
        b[i][at[k]] -= t * v[k] - s * w[k];
      }
    }
  };

  // ----- hess -----
  // X becomes H, and P comes back, with A = P H P'. A complex H has a real first subdiagonal.
  const hessenberg = (X) => {
    const [a, b] = X;
    const n = a.length;
    const P = [eye(n), zeros(n)];
    for (let k = 0; k < n - 1; k++) {
      const at = range(k + 1, n);
      const h = reflector(at.map((i) => a[i][k]), at.map((i) => b[i][k]));
      if (!h) continue;
      fromRight(X, h, at, n);
      fromLeft(X, h, at, k + 1, n);
      fromRight(P, h, at, n);
      at.forEach((i, m) => { a[i][k] = m ? 0 : h.beta; b[i][k] = 0; });
    }
    return P;
  };
  // The same for a Hermitian X, from its last column to its first: { P, d, e }, the diagonal of H and the one beside it.
  const tridiagonal = (X) => {
    const [a, b] = X;
    const n = a.length;
    const P = [eye(n), zeros(n)];
    const d = new Array(n).fill(0);
    const e = new Array(Math.max(0, n - 1)).fill(0);
    for (let i = n - 1; i > 0; i--) {
      const at = [i - 1, ...range(0, i - 1)];
      const h = reflector(at.map((k) => a[k][i]), at.map((k) => b[k][i]));
      e[i - 1] = h ? h.beta : a[i - 1][i];
      d[i] = a[i][i];
      if (!h) continue;
      fromRight(X, h, at, i);
      fromLeft(X, h, at, 0, i);
      fromRight(P, h, at, n);
    }
    if (n) d[0] = a[0][0];
    return { P, d, e };
  };

  // ----- The Schur form of a Hermitian matrix -----
  // dlaev2: [r1, r2, c, s], the eigenvalues of [a b; b c], |r1| >= |r2|, and the unit eigenvector [c; s] of r1.
  const pairOf = (a, b, c) => {
    const [sum, gap, twice] = [a + c, a - c, b + b];
    const [adf, ab] = [Math.abs(gap), Math.abs(twice)];
    const [most, least] = Math.abs(a) > Math.abs(c) ? [a, c] : [c, a];
    const rt = adf > ab ? adf * Math.sqrt(1 + (ab / adf) * (ab / adf)) : adf < ab ? ab * Math.sqrt(1 + (adf / ab) * (adf / ab)) : ab * Math.SQRT2;
    let r1;
    let r2;
    let first = 1;
    if (sum === 0) [r1, r2] = [0.5 * rt, -0.5 * rt];
    else {
      if (sum < 0) first = -1;
      r1 = 0.5 * (sum + first * rt);
      r2 = (most / r1) * least - (b / r1) * b;
    }
    const second = gap >= 0 ? 1 : -1;
    const cs = gap + second * rt;
    let co;
    let si;
    if (Math.abs(cs) > ab) {
      const ct = -twice / cs;
      si = 1 / Math.sqrt(1 + ct * ct);
      co = ct * si;
    } else if (ab === 0) [co, si] = [1, 0];
    else {
      const tn = -cs / twice;
      co = 1 / Math.sqrt(1 + tn * tn);
      si = tn * co;
    }
    return first === second ? [r1, r2, -si, co] : [r1, r2, co, si];
  };
  // dlartg: [c, s, r] with [c s; -s c] [f; g] = [r; 0].
  const rotation = (f, g) => {
    if (g === 0) return [1, 0, f];
    if (f === 0) return [0, signed(1, g), Math.abs(g)];
    const d = Math.sqrt(f * f + g * g);
    const r = f < 0 && Math.abs(f) > Math.abs(g) ? -d : d;
    return [f / r, g / r, r];
  };
  // dsteqr: the eigenvalues of the tridiagonal matrix d, e, in ascending order, and their vectors in the columns of P. False when
  // it does not converge in 30 n steps.
  const steqr = (d, e, P) => {
    const n = d.length;
    const [half, least] = [2 ** -53, 2 ** -106];
    const turn = (j, c, s) => {
      for (const part of P) {
        for (const row of part) {
          const t = row[j + 1];
          row[j + 1] = c * t - s * row[j];
          row[j] = s * t + c * row[j];
        }
      }
    };
    let left = 30 * n;
    let next = 0;
    while (next < n) {
      if (next > 0) e[next - 1] = 0;
      let m = next;
      while (m < n - 1) {
        const t = Math.abs(e[m]);
        if (t === 0) break;
        if (t <= Math.sqrt(Math.abs(d[m])) * Math.sqrt(Math.abs(d[m + 1])) * half) { e[m] = 0; break; }
        m += 1;
      }
      let [l, end] = [next, m];
      const [start, stop] = [l, end];
      next = m + 1;
      if (end === l) continue;
      if (Math.abs(d[end]) < Math.abs(d[l])) [l, end] = [stop, start];
      // QL steps go down from l to end, and QR steps go up.
      const down = end > l;
      const side = down ? 1 : -1;
      // The value of e between i and i + side.
      const at = (i) => (down ? i : i - 1);
      while (down ? l <= end : l >= end) {
        m = l;
        while (m !== end && e[at(m)] * e[at(m)] > (least * Math.abs(d[m])) * Math.abs(d[m + side]) + TINY) m += side;
        if (m !== end) e[at(m)] = 0;
        let p = d[l];
        if (m === l) { l += side; continue; }
        if (m === l + side) {
          const low = Math.min(l, m);
          const [r1, r2, c, s] = pairOf(d[low], e[low], d[low + 1]);
          turn(low, c, s);
          [d[low], d[low + 1]] = [r1, r2];
          e[low] = 0;
          l += 2 * side;
          continue;
        }
        if (left === 0) return false;
        left -= 1;
        let g = (d[l + side] - p) / (2 * e[at(l)]);
        g = d[m] - p + e[at(l)] / (g + signed(C().hypot(g, 1), g));
        let [s, c] = [1, 1];
        p = 0;
        for (let i = m - side; down ? i >= l : i <= l; i -= side) {
          const x = e[at(i)];
          const [f, b] = [s * x, c * x];
          let r;
          [c, s, r] = rotation(g, f);
          if (i !== m - side) e[at(i + side)] = r;
          g = d[i + side] - p;
          r = (d[i] - g) * s + 2 * c * b;
          p = s * r;
          d[i + side] = g + p;
          g = c * r - b;
          turn(Math.min(i, i + side), c, down ? -s : s);
        }
        d[l] -= p;
        e[at(l)] = g;
      }
      // What is left of this block is looked at again.
      if (e.slice(start, stop).some((t) => t !== 0)) next = start;
    }
    // The fewest swaps that put the values in order.
    for (let i = 0; i < n - 1; i++) {
      let k = i;
      for (let j = i + 1; j < n; j++) if (d[j] < d[k]) k = j;
      if (k === i) continue;
      [d[i], d[k]] = [d[k], d[i]];
      for (const part of P) for (const row of part) [row[i], row[k]] = [row[k], row[i]];
    }
    return true;
  };

  // ----- The Schur form of any other matrix -----
  // dlanv2: the rotation [c, s] that takes [a b; c d] to one with c = 0, or with a = d and b c < 0, and that block.
  const standard = (a, b, c, d) => {
    if (c === 0) return [a, b, c, d, 1, 0];
    if (b === 0) return [d, -c, 0, a, 0, 1];
    if (a - d === 0 && (b < 0) !== (c < 0)) return [a, b, c, d, 1, 0];
    const gap = a - d;
    let p = 0.5 * gap;
    const most = Math.max(Math.abs(b), Math.abs(c));
    const least = Math.min(Math.abs(b), Math.abs(c)) * signed(1, b) * signed(1, c);
    const scale = Math.max(Math.abs(p), most);
    let z = (p / scale) * p + (most / scale) * least;
    if (z >= 4 * EPS) {
      z = p + signed(Math.sqrt(scale) * Math.sqrt(z), p);
      const tau = C().hypot(c, z);
      return [d + z, b - c, 0, d - (most / z) * least, z / tau, c / tau];
    }
    // Complex eigenvalues, or real ones almost equal: a rotation makes the diagonal equal.
    const sigma = b + c;
    const tau = C().hypot(sigma, gap);
    let cs = Math.sqrt(0.5 * (1 + Math.abs(sigma) / tau));
    let sn = -(p / (tau * cs)) * signed(1, sigma);
    const [aa, bb, cc, dd] = [a * cs + b * sn, -a * sn + b * cs, c * cs + d * sn, -c * sn + d * cs];
    let [w, x, y, v] = [aa * cs + cc * sn, bb * cs + dd * sn, -aa * sn + cc * cs, -bb * sn + dd * cs];
    w = 0.5 * (w + v);
    v = w;
    if (y !== 0 && x === 0) return [w, -y, 0, v, -sn, cs];
    if (y !== 0 && (x < 0) === (y < 0)) {
      // Real eigenvalues after all.
      const [sab, sac] = [Math.sqrt(Math.abs(x)), Math.sqrt(Math.abs(y))];
      p = signed(sab * sac, y);
      const over = 1 / Math.sqrt(Math.abs(x + y));
      const [c1, s1] = [sab * over, sac * over];
      [cs, sn] = [cs * c1 - sn * s1, cs * s1 + sn * c1];
      return [w + p, x - y, 0, w - p, cs, sn];
    }
    return [w, x, y, v, cs, sn];
  };
  // A subdiagonal value h[k][k-1] small enough to be 0, by the test of Ahues and Tisseur. The values come as |h[k][k-1]|, |h[k-1][k]|,
  // |h[k][k]| and |h[k-1][k-1] - h[k][k]|.
  const negligible = (low, high, here, gap, small) => {
    const [ab, ba, aa, bb] = [Math.max(low, high), Math.min(low, high), Math.max(here, gap), Math.min(here, gap)];
    const s = aa + ab;
    return ba * (ab / s) <= Math.max(small, EPS * (bb * (aa / s)));
  };
  // dlahqr: h, in Hessenberg form, becomes T, and the steps go into z. False when it does not converge.
  const realQR = (h, z) => {
    const n = h.length;
    const small = TINY * (n / EPS);
    const most = 30 * Math.max(10, n);
    let count = 0;
    let i = n - 1;
    while (i >= 0) {
      let l = 0;
      let its = 0;
      for (; its <= most; its++) {
        let k = i;
        for (; k > l; k--) {
          const low = Math.abs(h[k][k - 1]);
          if (low <= small) break;
          let near = Math.abs(h[k - 1][k - 1]) + Math.abs(h[k][k]);
          if (near === 0) {
            if (k - 2 >= 0) near += Math.abs(h[k - 1][k - 2]);
            if (k + 1 <= n - 1) near += Math.abs(h[k + 1][k]);
          }
          if (low <= EPS * near && negligible(low, Math.abs(h[k - 1][k]), Math.abs(h[k][k]), Math.abs(h[k - 1][k - 1] - h[k][k]), small)) break;
        }
        l = k;
        if (l > 0) h[l][l - 1] = 0;
        if (l >= i - 1) break;
        count += 1;
        // The shifts: the eigenvalues of the last 2 × 2, or at every 10 steps values that break a cycle.
        let [a, b, c, d] = [h[i - 1][i - 1], h[i - 1][i], h[i][i - 1], h[i][i]];
        if (count % 10 === 0) {
          const end = count % 20 === 0;
          c = end ? Math.abs(h[i][i - 1]) + Math.abs(h[i - 1][i - 2]) : Math.abs(h[l + 1][l]) + Math.abs(h[l + 2][l + 1]);
          a = 0.75 * c + (end ? h[i][i] : h[l][l]);
          b = -0.4375 * c;
          d = a;
        }
        const size = Math.abs(a) + Math.abs(b) + Math.abs(c) + Math.abs(d);
        let [r1, i1, r2, i2] = [0, 0, 0, 0];
        if (size !== 0) {
          [a, b, c, d] = [a / size, b / size, c / size, d / size];
          const mid = (a + d) / 2;
          const det = (a - mid) * (d - mid) - b * c;
          const root = Math.sqrt(Math.abs(det));
          if (det >= 0) [r1, r2, i1, i2] = [mid * size, mid * size, root * size, -root * size];
          else {
            const near = Math.abs(mid + root - d) <= Math.abs(mid - root - d) ? mid + root : mid - root;
            r1 = near * size;
            r2 = r1;
          }
        }
        // Two small subdiagonal values in a row.
        let m = i - 2;
        let v;
        for (; ; m--) {
          const s = Math.abs(h[m][m] - r2) + Math.abs(i2) + Math.abs(h[m + 1][m]);
          const low = h[m + 1][m] / s;
          v = [low * h[m][m + 1] + (h[m][m] - r1) * ((h[m][m] - r2) / s) - i1 * (i2 / s), low * (h[m][m] + h[m + 1][m + 1] - r1 - r2), low * h[m + 2][m + 1]];
          const t = Math.abs(v[0]) + Math.abs(v[1]) + Math.abs(v[2]);
          v = v.map((x) => x / t);
          if (m === l) break;
          if (Math.abs(h[m][m - 1]) * (Math.abs(v[1]) + Math.abs(v[2]))
            <= EPS * Math.abs(v[0]) * (Math.abs(h[m - 1][m - 1]) + Math.abs(h[m][m]) + Math.abs(h[m + 1][m + 1]))) break;
        }
        // The double shift step, with one reflector for each column.
        for (let j = m; j < i; j++) {
          const nr = Math.min(3, i - j + 1);
          if (j > m) v = range(j, j + nr).map((r) => h[r][j - 1]);
          else v = v.slice(0, nr);
          const f = reflector(v, v.map(() => 0));
          const [beta, t1, ...rest] = f ? [f.beta, f.tr, ...f.v] : [v[0], 0, ...v.map((_, r) => (r ? 0 : 1))];
          if (j > m) {
            h[j][j - 1] = beta;
            h[j + 1][j - 1] = 0;
            if (j < i - 1) h[j + 2][j - 1] = 0;
          } else if (m > l) h[j][j - 1] *= 1 - t1;
          const [, v2, v3 = 0] = rest;
          const [t2, t3] = [t1 * v2, t1 * v3];
          for (let c2 = j; c2 < n; c2++) {
            const s = h[j][c2] + v2 * h[j + 1][c2] + (nr === 3 ? v3 * h[j + 2][c2] : 0);
            h[j][c2] -= s * t1;
            h[j + 1][c2] -= s * t2;
            if (nr === 3) h[j + 2][c2] -= s * t3;
          }
          for (const [part, rows] of [[h, Math.min(j + 3, i) + 1], [z, n]]) {
            for (let r = 0; r < rows; r++) {
              const row = part[r];
              const s = row[j] + v2 * row[j + 1] + (nr === 3 ? v3 * row[j + 2] : 0);
              row[j] -= s * t1;
              row[j + 1] -= s * t2;
              if (nr === 3) row[j + 2] -= s * t3;
            }
          }
        }
      }
      if (its > most) return false;
      if (l === i - 1) {
        const [a, b, c, d, cs, sn] = standard(h[l][l], h[l][i], h[i][l], h[i][i]);
        for (let j = i + 1; j < n; j++) [h[l][j], h[i][j]] = [cs * h[l][j] + sn * h[i][j], cs * h[i][j] - sn * h[l][j]];
        for (const [part, rows] of [[h, l], [z, n]]) {
          for (let r = 0; r < rows; r++) [part[r][l], part[r][i]] = [cs * part[r][l] + sn * part[r][i], cs * part[r][i] - sn * part[r][l]];
        }
        [h[l][l], h[l][i], h[i][l], h[i][i]] = [a, b, c, d];
      }
      count = 0;
      i = l - 1;
    }
    return true;
  };
  // zlahqr: the same for a complex h, whose T is triangular.
  const complexQR = (H, Z) => {
    const [a, b] = H;
    const { abs, sqrt, div, mulPlain: mul } = C();
    const n = a.length;
    const small = TINY * (n / EPS);
    const most = 30 * Math.max(10, n);
    // Row r, and column r of the first rows of X, times x + y i.
    const rowBy = (r, from, x, y) => { for (let j = from; j < n; j++) [a[r][j], b[r][j]] = mul(x, y, a[r][j], b[r][j]); };
    const columnBy = ([p, q], r, rows, x, y) => { for (let k = 0; k < rows; k++) [p[k][r], q[k][r]] = mul(x, y, p[k][r], q[k][r]); };
    let count = 0;
    let i = n - 1;
    while (i >= 0) {
      let l = 0;
      let its = 0;
      for (; its <= most; its++) {
        let k = i;
        for (; k > l; k--) {
          const low = cabs1(a[k][k - 1], b[k][k - 1]);
          if (low <= small) break;
          let near = cabs1(a[k - 1][k - 1], b[k - 1][k - 1]) + cabs1(a[k][k], b[k][k]);
          if (near === 0) {
            if (k - 2 >= 0) near += Math.abs(a[k - 1][k - 2]);
            if (k + 1 <= n - 1) near += Math.abs(a[k + 1][k]);
          }
          if (Math.abs(a[k][k - 1]) <= EPS * near && negligible(low, cabs1(a[k - 1][k], b[k - 1][k]), cabs1(a[k][k], b[k][k]),
            cabs1(a[k - 1][k - 1] - a[k][k], b[k - 1][k - 1] - b[k][k]), small)) break;
        }
        l = k;
        if (l > 0) { a[l][l - 1] = 0; b[l][l - 1] = 0; }
        if (l >= i) break;
        count += 1;
        let tr;
        let ti;
        if (count % 20 === 0) [tr, ti] = [0.75 * Math.abs(a[i][i - 1]) + a[i][i], b[i][i]];
        else if (count % 10 === 0) [tr, ti] = [0.75 * Math.abs(a[l + 1][l]) + a[l][l], b[l][l]];
        else {
          // Wilkinson's shift.
          [tr, ti] = [a[i][i], b[i][i]];
          const [ur, ui] = mul(...sqrt(a[i - 1][i], b[i - 1][i]), ...sqrt(a[i][i - 1], b[i][i - 1]));
          let s = cabs1(ur, ui);
          if (s !== 0) {
            const [xr, xi] = [0.5 * (a[i - 1][i - 1] - tr), 0.5 * (b[i - 1][i - 1] - ti)];
            const sx = cabs1(xr, xi);
            s = Math.max(s, sx);
            const [pr, pi] = mul(xr / s, xi / s, xr / s, xi / s);
            const [qr, qi] = mul(ur / s, ui / s, ur / s, ui / s);
            let [yr, yi] = sqrt(pr + qr, pi + qi);
            [yr, yi] = [s * yr, s * yi];
            if (sx > 0 && (xr / sx) * yr + (xi / sx) * yi < 0) [yr, yi] = [-yr, -yi];
            const [gr, gi] = mul(ur, ui, ...div(ur, ui, xr + yr, xi + yi));
            [tr, ti] = [tr - gr, ti - gi];
          }
        }
        // Two small subdiagonal values in a row.
        let m = i - 1;
        let v;
        for (; ; m--) {
          const [xr, xi, low] = [a[m][m] - tr, b[m][m] - ti, a[m + 1][m]];
          const s = cabs1(xr, xi) + Math.abs(low);
          v = [xr / s, xi / s, low / s];
          if (m === l) break;
          if (Math.abs(a[m][m - 1]) * Math.abs(v[2]) <= EPS * (cabs1(v[0], v[1]) * (cabs1(a[m][m], b[m][m]) + cabs1(a[m + 1][m + 1], b[m + 1][m + 1])))) break;
        }
        let [x, y] = [[v[0], v[2]], [v[1], 0]];
        for (let j = m; j < i; j++) {
          if (j > m) [x, y] = [[a[j][j - 1], a[j + 1][j - 1]], [b[j][j - 1], b[j + 1][j - 1]]];
          const f = reflector(x, y) || { beta: x[0], tr: 0, ti: 0, v: [1, 0], w: [0, 0] };
          if (j > m) {
            [a[j][j - 1], b[j][j - 1]] = [f.beta, 0];
            [a[j + 1][j - 1], b[j + 1][j - 1]] = [0, 0];
          }
          fromLeft(H, f, [j, j + 1], j, n);
          fromRight(H, f, [j, j + 1], Math.min(j + 2, i) + 1);
          fromRight(Z, f, [j, j + 1], n);
          if (j === m && m > l) {
            // The step began at two small values: this keeps h[m][m-1] real.
            const size = abs(1 - f.tr, -f.ti);
            const [gr, gi] = [(1 - f.tr) / size, -f.ti / size];
            [a[m + 1][m], b[m + 1][m]] = mul(a[m + 1][m], b[m + 1][m], gr, -gi);
            if (m + 2 <= i) [a[m + 2][m + 1], b[m + 2][m + 1]] = mul(a[m + 2][m + 1], b[m + 2][m + 1], gr, gi);
            for (let r = m; r <= i; r++) {
              if (r === m + 1) continue;
              rowBy(r, r + 1, gr, gi);
              columnBy(H, r, r, gr, -gi);
              columnBy(Z, r, n, gr, -gi);
            }
          }
        }
        if (b[i][i - 1] !== 0) {
          const size = abs(a[i][i - 1], b[i][i - 1]);
          const [gr, gi] = [a[i][i - 1] / size, b[i][i - 1] / size];
          [a[i][i - 1], b[i][i - 1]] = [size, 0];
          rowBy(i, i + 1, gr, -gi);
          columnBy(H, i, i, gr, gi);
          columnBy(Z, i, n, gr, gi);
        }
      }
      if (its > most) return false;
      count = 0;
      i = l - 1;
    }
    return true;
  };
  // Each 2 × 2 block of a real T made triangular, with its eigenvalue of positive imaginary part first: U and T are complex after it.
  const unblock = (U, T) => {
    const [a, b] = T;
    const { mulPlain: mul, hypot } = C();
    const n = a.length;
    for (let m = n - 1; m > 0; m--) {
      const low = a[m][m - 1];
      if (low === 0) continue;
      const k = m - 1;
      const gap = Math.sqrt(Math.abs(a[k][m])) * Math.sqrt(Math.abs(low));
      const size = hypot(gap, low);
      // c = i gap / size and s: rows [c' s; -s c] X, then columns X [c -s; s c'].
      const [c, s] = [gap / size, low / size];
      for (let j = k; j < n; j++) {
        const [x, y] = [[a[k][j], b[k][j]], [a[m][j], b[m][j]]];
        const [p, q] = [mul(0, -c, ...x), mul(0, c, ...y)];
        [a[k][j], b[k][j]] = [p[0] + s * y[0], p[1] + s * y[1]];
        [a[m][j], b[m][j]] = [q[0] - s * x[0], q[1] - s * x[1]];
      }
      for (const [[p, q], rows] of [[T, m + 1], [U, n]]) {
        for (let i = 0; i < rows; i++) {
          const [x, y] = [[p[i][k], q[i][k]], [p[i][m], q[i][m]]];
          const [f, g] = [mul(...x, 0, c), mul(...y, 0, -c)];
          [p[i][k], q[i][k]] = [f[0] + s * y[0], f[1] + s * y[1]];
          [p[i][m], q[i][m]] = [g[0] - s * x[0], g[1] - s * x[1]];
        }
      }
      [a[m][k], b[m][k]] = [0, 0];
    }
  };

  // ----- The calls -----
  const read = (v, name, fail) => {
    const mm = M();
    if (mm.isFn(v)) fail('fnop', name);
    if (mm.isCell(v)) fail('cellop', name);
    if (mm.isStruct(v)) fail('structop', name);
    if (mm.isStr(v)) fail('strop', name);
    if (mm.isChar(v)) fail('text', name);
    const a = mm.toDouble(v);
    const [m, n] = mm.shape(a);
    const [re, im] = [mm.values(a), mm.imagOf(a)];
    const grid = (list) => Array.from({ length: m }, (_, i) => Array.from({ length: n }, (__, j) => list[i * n + j]));
    return { a, m, n, complex: mm.isComplex(a), X: [grid(re), grid(im)] };
  };
  const write = ([a, b], r = a.length, c = r) => {
    const mm = M();
    return mm.narrow(mm.cplx(r, c, Float64Array.from(a.flat()), Float64Array.from(b.flat())));
  };
  const hermitian = ([a, b]) => a.every((r, i) => r.every((x, j) => x === a[j][i] && b[i][j] === -b[j][i]));
  const allFinite = ([a, b]) => [...a, ...b].every((r) => r.every(Number.isFinite));
  // { U, T, plain }, plain when A is Hermitian: T is then diagonal. Values far from 1 are scaled by powers of 2, as in eigen.js.
  const formOf = ({ X, n, complex }, blocks, name, fail) => {
    const [first, unit] = A.eigen.prescale([...X[0], ...X[1]]);
    const T = X.map((part) => part.map((r) => r.map((x) => x * first * unit)));
    const back = (x) => x / unit / first;
    if (hermitian(X)) {
      const { P, d, e } = tridiagonal(T);
      if (!steqr(d, e, P)) fail('converge', name);
      return { U: P, T: [zeros(n).map((r, i) => { r[i] = back(d[i]); return r; }), zeros(n)], plain: true };
    }
    const U = hessenberg(T);
    if (!(complex ? complexQR(T, U) : realQR(T[0], U[0]))) fail('converge', name);
    // The values below the diagonal, past the blocks, are 0.
    T.forEach((part) => part.forEach((r, i) => { for (let j = 0; j < i - (complex ? 0 : 1); j++) r[j] = 0; }));
    if (!blocks && !complex) unblock(U, T);
    return { U, T: T.map((part) => part.map((r) => r.map(back))), plain: false };
  };
  const hess = (v, n, fail) => {
    const { X, m, n: c } = read(v, 'hess', fail);
    if (m !== c) fail('square', 'hess');
    let P;
    let H = X;
    if (hermitian(X)) {
      const { P: Q, d, e } = tridiagonal(X);
      P = Q;
      H = [zeros(m).map((r, i) => r.map((_, j) => (i === j ? d[i] : i === j + 1 ? e[j] : j === i + 1 ? e[i] : 0))), zeros(m)];
    } else P = hessenberg(X);
    return n < 2 ? [write(H)] : [write(P), write(H)];
  };
  const schur = (v, option, n, fail) => {
    const mm = M();
    let blocks = true;
    if (option !== undefined) {
      const given = mm.isStr(option) && option.list.length === 1 ? option.list[0] : mm.isChar(option) && option.rows === 1 ? mm.string(option) : '';
      const word = given ? ['real', 'complex'].find((w) => w.startsWith(given.toLowerCase())) : null;
      if (!word) fail('schuropt', 'schur');
      blocks = word === 'real';
    }
    const given = read(v, 'schur', fail);
    if (given.m !== given.n) fail('square', 'schur');
    if (!allFinite(given.X)) fail('finite', 'schur');
    const { U, T } = formOf(given, blocks, 'schur', fail);
    return n < 2 ? [write(T)] : [write(U), write(T)];
  };
  // f of the Schur form, back in the basis of A: U F U'. A Hermitian A has a diagonal F, given as its values, and each one that is
  // infinite leaves its column out where U is 0. A real A whose eigenvalues are not negative has a real answer.
  const isEye = ([u, w]) => u.every((r, i) => r.every((x, j) => x === (i === j ? 1 : 0) && w[i][j] === 0));
  const goBack = ({ U, T, plain }, F, real) => {
    const { mulPlain: mul } = C();
    const n = T[0].length;
    const X = [zeros(n), zeros(n)];
    const [u, w] = U;
    if (isEye(U)) F.forEach((r, i) => r.forEach((x, j) => { [X[0][i][j], X[1][i][j]] = x; }));
    else if (plain) {
      for (let i = 0; i < n; i++) {
        for (let j = i; j < n; j++) {
          let [s, t] = [0, 0];
          for (let k = 0; k < n; k++) {
            if ((u[i][k] === 0 && w[i][k] === 0) || (u[j][k] === 0 && w[j][k] === 0)) continue;
            const [p, q] = mul(u[i][k], w[i][k], u[j][k], -w[j][k]);
            const [fr, fi] = F[k][k];
            // A number times a real value has no mixed products, so an infinite one gives no NaN.
            const [x, y] = q === 0 ? [p * fr, fi === 0 ? 0 : p * fi] : fi === 0 ? [p === 0 ? 0 : p * fr, q * fr] : mul(p, q, fr, fi);
            s += x;
            t += y;
          }
          [X[0][i][j], X[1][i][j]] = [s, t];
          if (j === i) continue;
          // The other half is the same sum with U(i, k) U(j, k)' turned to its conjugate.
          let [f, g] = [0, 0];
          for (let k = 0; k < n; k++) {
            if ((u[i][k] === 0 && w[i][k] === 0) || (u[j][k] === 0 && w[j][k] === 0)) continue;
            const [p, q] = mul(u[i][k], w[i][k], u[j][k], -w[j][k]);
            const [fr, fi] = F[k][k];
            const [x, y] = q === 0 ? [p * fr, fi === 0 ? 0 : p * fi] : fi === 0 ? [p === 0 ? 0 : p * fr, -(q * fr)] : mul(p, -q, fr, fi);
            f += x;
            g += y;
          }
          [X[0][j][i], X[1][j][i]] = [f, g];
        }
      }
    } else {
      const times = A.linalg.cproduct;
      const rows = times(times(u.map((r, i) => r.map((x, j) => [x, w[i][j]])), F), u.map((_, i) => u.map((r, j) => [r[i], -w[j][i]])));
      rows.forEach((r, i) => r.forEach((x, j) => { [X[0][i][j], X[1][i][j]] = x; }));
    }
    return real ? [X[0], zeros(n)] : X;
  };
  const pairs = ([a, b]) => a.map((r, i) => r.map((x, j) => [x, b[i][j]]));
  // The complex Schur form for sqrtm and logm, and whether the answer is real.
  const upperForm = (given, name, fail) => {
    const form = formOf(given, true, name, fail);
    const [a] = form.T;
    const real = !given.complex && a.every((r, i) => r[i] >= 0 || (i > 0 && r[i - 1] !== 0) || (i + 1 < r.length && a[i + 1][i] !== 0));
    if (given.complex || form.plain) return { form, real };
    // A real T with nothing past its blocks, as that of any 2 × 2 matrix with complex eigenvalues: f of each block [a b; c a] is
    // [p q; r p], with [p, q, r] from f(a, b, c, w) and w = sqrt(-b c), so no complex step rounds it.
    const n = a.length;
    const inside = (i, j) => i === j || (Math.abs(i - j) === 1 && a[Math.max(i, j)][Math.min(i, j)] !== 0);
    let blocks = null;
    if (real && a.some((r, i) => i && r[i - 1] !== 0) && a.every((r, i) => r.every((x, j) => x === 0 || inside(i, j)))) {
      const T = a.map((r) => r.slice());
      const U = [form.U[0].map((r) => r.slice()), zeros(n)];
      blocks = (f, g) => {
        const F = zeros(n);
        for (let i = 0; i < n; i++) {
          if (i + 1 < n && T[i + 1][i] !== 0) {
            const [b, c] = [T[i][i + 1], T[i + 1][i]];
            const [p, q, r] = f(T[i][i], b, c, Math.sqrt(Math.abs(b)) * Math.sqrt(Math.abs(c)));
            [F[i][i], F[i][i + 1], F[i + 1][i], F[i + 1][i + 1]] = [p, q, r, p];
            i += 1;
          } else F[i][i] = g(T[i][i]);
        }
        return goBack({ U, T: [F], plain: false }, pairs([F, zeros(n)]), true);
      };
    }
    unblock(form.U, form.T);
    return { form, real, blocks };
  };
  // X with X R + R X = E, for the upper triangular R.
  const sylvester = (R, E) => {
    const { cadd, csub } = A.linalg;
    const mul = (x, y) => C().mulPlain(x[0], x[1], y[0], y[1]);
    const n = R.length;
    const X = E.map((r) => r.slice());
    for (let j = 0; j < n; j++) {
      for (let i = n - 1; i >= 0; i--) {
        let s = X[i][j];
        for (let k = 0; k < j; k++) s = csub(s, mul(X[i][k], R[k][j]));
        for (let k = i + 1; k < n; k++) s = csub(s, mul(R[i][k], X[k][j]));
        const by = cadd(R[i][i], R[j][j]);
        X[i][j] = C().div(s[0], s[1], by[0], by[1]);
      }
    }
    return X;
  };
  // The 1-norm of the inverse of X R + R X in the basis of U: column by column up to 16 × 16, and past that by the estimator of
  // LAPACK's zlacn2 (Higham 1988).
  const inverseNorm = (U, R) => {
    const times = A.linalg.cproduct;
    const n = R.length;
    const u = pairs(U);
    const turned = (X) => X.map((_, i) => X.map((r) => [r[i][0], -r[i][1]]));
    const back = turned(u);
    const solve = (E) => times(times(u, sylvester(R, times(times(back, E), u))), back);
    const across = (E) => turned(solve(turned(E)));
    const size = (X) => X.reduce((s, r) => s + r.reduce((t, x) => t + C().abs(...x), 0), 0);
    const signs = (X) => X.map((r) => r.map((x) => { const t = C().abs(...x); return t > TINY ? [x[0] / t, x[1] / t] : [1, 0]; }));
    // The place of the largest value, column by column.
    const top = (X) => { let [at, best] = [0, -1]; for (let k = 0; k < n * n; k++) { const t = C().abs(...X[k % n][Math.floor(k / n)]); if (t > best) [at, best] = [k, t]; } return at; };
    const valueAt = (X, k) => C().abs(...X[k % n][Math.floor(k / n)]);
    const fill = (f) => Array.from({ length: n }, (_, i) => Array.from({ length: n }, (__, j) => [f(j * n + i), 0]));
    const unitAt = (k) => solve(fill((t) => (t === k ? 1 : 0)));
    // A NaN comes only from a number past the largest double.
    const larger = (s, t) => (t <= s ? s : Number.isNaN(t) ? Infinity : t);
    if (n <= 16) return range(0, n * n).reduce((s, k) => larger(s, size(unitAt(k))), 0);
    let Y = solve(fill(() => 1 / (n * n)));
    let best = size(Y);
    let Z = across(signs(Y));
    let at = top(Z);
    for (let turn = 2; turn <= 5; turn++) {
      Y = unitAt(at);
      const now = size(Y);
      if (now <= best) break;
      best = now;
      Z = across(signs(Y));
      const last = at;
      at = top(Z);
      if (valueAt(Z, last) === valueAt(Z, at)) break;
    }
    const other = (2 * size(solve(fill((k) => (k % 2 ? -1 : 1) * (1 + k / (n * n - 1)))))) / (3 * n * n);
    return larger(best, other);
  };
  const sqrtm = (v, n, fail) => {
    const given = read(v, 'sqrtm', fail);
    if (given.m !== given.n) fail('square', 'sqrtm');
    if (!allFinite(given.X)) fail('finite', 'sqrtm');
    const { form, real, blocks } = upperForm(given, 'sqrtm', fail);
    const X = blocks ? blocks((a, b, c, w) => {
      const p = Math.sqrt((Math.abs(a) + C().hypot(a, w)) / 2);
      // The real part of the root of a + w i. For a negative a, the difference in it would lose digits.
      const re = a < 0 ? w / (2 * p) : p;
      return [re, b / (2 * re), c / (2 * re)];
    }, Math.sqrt) : goBack(form, A.linalg.rootOf(pairs(form.T)), real);
    const out = [write(X)];
    if (n < 2) return out;
    if (!given.n) return [...out, NaN, NaN].slice(0, n);
    const norm1 = ([a, b]) => range(0, a.length).reduce((s, j) => Math.max(s, a.reduce((t, r, i) => t + C().abs(r[j], b[i][j]), 0)), 0);
    const whole = norm1(given.X);
    if (n < 3) {
      const square = A.linalg.cproduct(pairs(X), pairs(X));
      return [...out, norm1([0, 1].map((k) => square.map((r, i) => r.map((x, j) => x[k] - given.X[k][i][j])))) / whole];
    }
    const size = norm1(X);
    const singular = form.T[0].some((r, i) => r[i] === 0 && form.T[1][i][i] === 0);
    return [...out, (size * size) / whole, singular ? Infinity : (inverseNorm(form.U, A.linalg.rootOf(pairs(form.T))) * whole) / size];
  };

  // ----- logm -----
  // The points and weights of the Gauss-Legendre rule of 7 points on [0, 1]: the partial fractions of the Padé approximant of
  // degree 7 of log(1 + x), within one rounding for |x| up to 1/4.
  const POINTS = [0.025446043828620736, 0.12923440720030277, 0.2970774243113014, 0.5, 0.7029225756886985, 0.8707655927996972, 0.9745539561713793];
  const WEIGHTS = [0.06474248308443485, 0.13985269574463832, 0.1909150252525595, 0.2089795918367347, 0.1909150252525595, 0.13985269574463832, 0.06474248308443485];
  const NEAR = 0.25;
  const ROOTS = 1000;
  // a^(1 / 2^s) - 1 with no difference of near values (Al-Mohy 2012).
  const rootLess1 = (a, s) => {
    const { sqrt, div, mulPlain: mul } = C();
    let z = a;
    let left = s;
    if (left && a[0] <= 0) { z = sqrt(...z); left -= 1; }
    const top = [z[0] - 1, z[1]];
    if (!left) return top;
    z = sqrt(...z);
    let r = [1 + z[0], z[1]];
    for (let k = 1; k < left; k++) {
      z = sqrt(...z);
      r = mul(r[0], r[1], 1 + z[0], z[1]);
    }
    return div(top[0], top[1], r[0], r[1]);
  };
  // (log b - log a) / 2, from (b - a) / (b + a) when a and b are near (Higham, "Functions of Matrices", 11.6).
  const halfGap = (a, b) => {
    const { abs, log, div, atanh } = C();
    const [p, q] = [log(...a), log(...b)];
    const gap = [q[0] - p[0], q[1] - p[1]];
    const [x, y] = [abs(...a), abs(...b)];
    const z = div(b[0] - a[0], b[1] - a[1], b[0] + a[0], b[1] + a[1]);
    if (x < y / 2 || y < x / 2 || !(abs(...z) < 1)) return [gap[0] / 2, gap[1] / 2];
    const w = atanh(...z);
    return [w[0], w[1] + Math.PI * Math.ceil((gap[1] - Math.PI) / (2 * Math.PI))];
  };
  // log T for an upper triangular T with no 0 on its diagonal.
  const logOf = (T) => {
    const { exp, log, sinh, div, mulPlain } = C();
    const { rootOf, backSolve, cadd, norm1 } = A.linalg;
    const mul = (x, y) => mulPlain(x[0], x[1], y[0], y[1]);
    const over = (x, y) => div(x[0], x[1], y[0], y[1]);
    const n = T.length;
    const map = (f) => T.map((r, i) => r.map((_, j) => (j < i ? [0, 0] : f(i, j))));
    const less1 = (R) => map((i, j) => (i === j ? [R[i][i][0] - 1, R[i][i][1]] : R[i][j]));
    let R = T;
    let s = 0;
    while (s < ROOTS && norm1(A.numeric.fromCRows(less1(R))) > NEAR) { R = rootOf(R); s += 1; }
    const part = 2 ** -s;
    // T^part - I: its diagonal, and the values beside it, straight from T.
    const X = map((i, j) => {
      if (i === j) return rootLess1(T[i][i], s);
      if (j !== i + 1 || !s) return R[i][j];
      const [a, b] = [T[i][i], T[j][j]];
      const [p, q] = [log(...a), log(...b)];
      if (a[0] === b[0] && a[1] === b[1]) return mul(T[i][j], over(exp(p[0] * part, p[1] * part).map((x) => x * part), a));
      const w = halfGap(a, b);
      const up = mul(exp(((p[0] + q[0]) * part) / 2, ((p[1] + q[1]) * part) / 2), sinh(w[0] * part, w[1] * part));
      return mul(T[i][j], over([2 * up[0], 2 * up[1]], [b[0] - a[0], b[1] - a[1]]));
    });
    let F = map(() => [0, 0]);
    POINTS.forEach((x, k) => {
      const Y = backSolve(map((i, j) => [(i === j ? 1 : 0) + x * X[i][j][0], x * X[i][j][1]]), map((i, j) => [WEIGHTS[k] * X[i][j][0], WEIGHTS[k] * X[i][j][1]]));
      F = map((i, j) => cadd(F[i][j], Y[i][j]));
    });
    return map((i, j) => {
      if (i === j) return log(...T[i][i]);
      if (j !== i + 1) return [F[i][j][0] / part, F[i][j][1] / part];
      const [a, b] = [T[i][i], T[j][j]];
      if (a[0] === b[0] && a[1] === b[1]) return over(T[i][j], a);
      const w = halfGap(a, b);
      return mul(T[i][j], over([2 * w[0], 2 * w[1]], [b[0] - a[0], b[1] - a[1]]));
    });
  };
  const logm = (v, n, fail) => {
    const mm = M();
    const given = read(v, 'logm', fail);
    const size = given.n;
    if (given.m !== size) fail('square', 'logm');
    const nothing = () => new mm.Mat(size, size, new Float64Array(size * size).fill(NaN));
    if (!allFinite(given.X)) return [mm.tidy(nothing()), 0].slice(0, n);
    const { form, real, blocks } = upperForm(given, 'logm', fail);
    const T = pairs(form.T);
    const zero = (x) => x[0] === 0 && x[1] === 0;
    const log = (x) => (zero(x) ? [-Infinity, 0] : C().log(...x));
    const straight = T.every((r, i) => r.every((x, j) => i === j || zero(x)));
    // The logarithm of a matrix with a 0 among its eigenvalues exists only as a limit, and only when T is diagonal.
    if (!straight && T.some((r, i) => zero(r[i]))) {
      if (!isEye(form.U)) return [mm.tidy(nothing()), 1].slice(0, n);
      // MATLAB R2026b gives the logarithms of a triangular A, the values beside them, and NaN in the other places.
      const F = T.map((r, i) => r.map((x, j) => {
        if (i === j) return log(x);
        if (j !== i + 1) return [NaN, 0];
        const [a, b] = [T[i][i], T[j][j]];
        if (zero(a) && zero(b)) return [x[0] / 0, 0];
        const slope = zero(a) ? b : [-a[0], -a[1]];
        return C().div(x[0] * Infinity, x[1] && x[1] * Infinity, ...slope);
      }));
      return [write([0, 1].map((k) => F.map((r) => r.map((x) => x[k])))), 1].slice(0, n);
    }
    if (blocks) return [write(blocks((a, b, c, w) => { const t = Math.atan2(w, a) / w; return [Math.log(C().hypot(a, w)), b * t, c * t]; }, Math.log)), 0].slice(0, n);
    const F = straight ? T.map((r, i) => r.map((x, j) => (i === j ? log(x) : [0, 0]))) : logOf(T);
    return [write(goBack({ ...form, plain: straight }, F, real)), 0].slice(0, n);
  };

  // ----- rref -----
  const rref = (v, tol, n, fail) => {
    const mm = M();
    const { X, m, n: c, complex } = read(v, 'rref', fail);
    const { abs, div, mulPlain } = C();
    const rows = complex ? pairs(X) : X[0];
    const [size, over, less] = complex
      ? [(x) => abs(...x), (x, y) => div(...x, ...y), (x, f, y) => { const t = mulPlain(...f, ...y); return [x[0] - t[0], x[1] - t[1]]; }]
      : [Math.abs, (x, y) => x / y, (x, f, y) => x - f * y];
    let limits;
    if (tol === undefined) {
      let top = 0;
      for (const r of rows) { const s = r.reduce((t, x) => t + size(x), 0); if (!(s <= top)) top = s; if (Number.isNaN(s)) break; }
      limits = [Math.max(m, c) * EPS * top];
    } else {
      if (mm.isFn(tol) || mm.isBox(tol) || mm.isStr(tol)) fail('tol', 'rref');
      limits = Array.from(mm.values(mm.toDouble(tol)));
    }
    const used = [];
    for (let i = 0, j = 0; i < m && j < c; j++) {
      let k = i;
      for (let r = i + 1; r < m; r++) if (size(rows[r][j]) > size(rows[k][j]) || (Number.isNaN(size(rows[k][j])) && !Number.isNaN(size(rows[r][j])))) k = r;
      const p = size(rows[k][j]);
      if (limits.length && limits.every((t) => p <= t)) {
        for (let r = i; r < m; r++) rows[r][j] = complex ? [0, 0] : 0;
        continue;
      }
      used.push(j + 1);
      [rows[i], rows[k]] = [rows[k], rows[i]];
      const pivot = rows[i][j];
      for (let q = j; q < c; q++) rows[i][q] = over(rows[i][q], pivot);
      for (let r = 0; r < m; r++) {
        if (r === i) continue;
        const f = rows[r][j];
        for (let q = j; q < c; q++) rows[r][q] = less(rows[r][q], f, rows[i][q]);
      }
      i += 1;
    }
    const out = complex ? A.numeric.fromCRows(rows, m, c) : A.numeric.fromRows(rows, m, c);
    return n < 2 ? [out] : [out, used.length ? mm.tidy(new mm.Mat(1, used.length, Float64Array.from(used))) : mm.empty()];
  };

  const run = (name, args, n, fail) => {
    if (name === 'hess') return hess(args[0], n, fail);
    if (name === 'schur') return schur(args[0], args[1], n, fail);
    if (name === 'sqrtm') return sqrtm(args[0], n, fail);
    if (name === 'logm') return logm(args[0], n, fail);
    return rref(args[0], args[1], n, fail);
  };

  A.schur = { FUNCTIONS, OUTPUTS, run };
})(globalThis.Alisti = globalThis.Alisti || {});
