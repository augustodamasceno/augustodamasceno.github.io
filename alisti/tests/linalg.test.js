/*
  Alisti Linear Algebra Battery

  Copyright (c) 2026, Augusto Damasceno.
  All rights reserved.

  SPDX-License-Identifier: BSD-2-Clause
*/
/* Battery for alisti/src/linalg.js. Output: linalg.json. Checked by test_linalg.py.
 * Each case is { name, args }: the function and the values given, words as they are; out is what came back or
 * { error }. lu, qr and chol add n, the number of outputs asked for. */
const L = Alisti.linalg;
const mx = Alisti.matrix;
const { Mat } = mx;
const fail = (code) => { throw new Alisti.AlistiError(code, 0, ''); };
const uniform = (lo, hi) => lo + random() * (hi - lo);
const value = () => pick([uniform(-10, 10), uniform(-1, 1), int(-5, 5), Number(uniform(-100, 100).toPrecision(3))]);
const mat = (r, c, f) => mx.tidy(new Mat(r, c, Float64Array.from({ length: r * c }, (_, i) => f(i))));
const cmat = (r, c, f, g) => mx.narrow(mx.cplx(r, c, Float64Array.from({ length: r * c }, (_, i) => f(i)),
  Float64Array.from({ length: r * c }, (_, i) => g(i))));
const M = (r, c, ...xs) => mx.tidy(new Mat(r, c, Float64Array.from(xs)));
const CM = (r, c, re, im) => cmat(r, c, (i) => re[i], (i) => im[i]);
const word = (x) => (typeof x === 'string' ? { word: x } : enc(x));
// lu, qr and chol with n outputs.
const factor = (name, n, a, option) => record(name, { args: option === undefined ? [enc(a)] : [enc(a), word(option)], n },
  attempt(() => L[name](a, n, option, fail).map(enc)));
const run = (name, args) => record(name, { args: args.map(word) }, attempt(() => {
  const [a, t] = args;
  if (name === 'mpower' || name === 'cond' || name === 'null' || name === 'orth') return [enc(L[name](a, t, fail))];
  if (name === 'rank') return [enc(L.rank(a, t, fail))];
  if (name === 'pinv') return [enc(L.pinv(a, t, fail))];
  return [enc(L.expm(a, fail))];
}));
// A matrix of rank k at most: a sum of k outer products, real or complex.
const lowRank = (r, c, k, complex) => {
  const re = new Float64Array(r * c);
  const im = new Float64Array(r * c);
  for (let t = 0; t < k; t++) {
    const x = Array.from({ length: r }, value);
    const y = Array.from({ length: c }, value);
    const xi = Array.from({ length: r }, () => (complex ? value() : 0));
    for (let i = 0; i < r; i++) {
      for (let j = 0; j < c; j++) {
        re[i * c + j] += x[i] * y[j];
        im[i * c + j] += xi[i] * y[j];
      }
    }
  }
  return complex ? mx.narrow(mx.cplx(r, c, re, im)) : mx.tidy(new Mat(r, c, re));
};

// rank and pinv: full, low rank, scaled, sparse, tall, wide; the default tol and a given one.
for (let k = 0; k < 500; k++) {
  const [r, c] = [int(1, 9), int(1, 9)];
  const complex = random() < 0.3;
  const kind = random();
  let a;
  if (kind < 0.35) a = complex ? cmat(r, c, value, value) : mat(r, c, value);
  else if (kind < 0.7) a = lowRank(r, c, int(0, Math.min(r, c)), complex);
  else if (kind < 0.8) { const e = int(-300, 300); a = mat(r, c, () => value() * 2 ** e); }
  else if (kind < 0.9) a = mat(r, c, () => pick([0, 0, 1, -1, 2]));
  else a = mat(r, c, (i) => (random() < 0.6 ? 0 : value()) * (1 + (i % 3) * 1e-15));
  run('rank', [a]);
  run('pinv', [a]);
  if (k % 4 === 0) {
    const t = pick([1e-10, 0.5, 1, 10, 0, -1]);
    run('rank', [a, t]);
    run('pinv', [a, t]);
  }
}
// expm: norms from 2^-20 to about 2^9, so each degree m = 3, 5, 7, 9, 13 and many s are taken.
const shape = (n, kind) => {
  if (kind < 0.3) return mat(n, n, value);
  if (kind < 0.4) { const v = Array.from({ length: n * n }, value); return mat(n, n, (i) => (i % n >= Math.floor(i / n) ? v[i] : 0)); }
  if (kind < 0.5) { const v = Array.from({ length: n * n }, value); return mat(n, n, (i) => (i % n > Math.floor(i / n) ? v[i] : 0)); }
  if (kind < 0.6) {
    const v = Array.from({ length: n * n }, value);
    return mat(n, n, (i) => { const [p, q] = [Math.floor(i / n), i % n]; return p === q ? 0 : p < q ? v[i] : -v[q * n + p]; });
  }
  if (kind < 0.7) return mat(n, n, () => pick([0, 0, 1, -1, 2]));
  if (kind < 0.85) return cmat(n, n, value, value);
  return cmat(n, n, () => 0, value);
};
for (let k = 0; k < 700; k++) {
  const n = pick([2, 2, 3, 3, 4, 5, 6, 8, 10]);
  const a = shape(n, random());
  const big = mx.values(a).reduce((s, x) => Math.max(s, Math.abs(x)), 0) || 1;
  const e = int(-20, 6);
  const f = 2 ** e / big;
  const b = mx.isComplex(a) ? cmat(n, n, (i) => a.data[i] * f, (i) => a.imag[i] * f) : mat(n, n, (i) => a.data[i] * f);
  run('expm', [b]);
}
// Known cases and errors.
for (const a of [M(0, 0), M(0, 3), M(3, 0), 0, 5, -0, M(2, 2, 1, 2, 2, 4), M(3, 3, 1, 0, 0, 0, 1, 0, 0, 0, 1),
  M(2, 3, 1, 2, 3, 4, 5, 6), M(3, 2, 1, 2, 3, 4, 5, 6), M(2, 2, 0, 0, 0, 0), M(1, 3, 1, 1, 1), M(2, 2, 1e-300, 0, 0, 1),
  M(2, 2, 5e-324, 0, 0, 5e-324), M(2, 2, 1e300, 1e300, 1e300, 1e300), M(2, 2, NaN, 1, 1, 1), M(2, 2, Infinity, 1, 1, 1),
  CM(2, 2, [1, 2, 3, 4], [1, 0, 0, -1]), CM(2, 2, [1, 1, 1, 1], [1, 1, 1, 1]), mx.text('ab'), mx.toLogical(M(2, 2, 1, 0, 0, 1)),
  M(4, 4, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16)]) {
  run('rank', [a]);
  run('pinv', [a]);
  run('expm', [a]);
}
for (const t of [M(1, 2, 1, 2), CM(1, 1, [1], [1]), mx.text('a'), mx.text('ab'), mx.toLogical(M(1, 1, 1)), NaN, Infinity, -Infinity, 1e-14, M(0, 0)]) {
  run('rank', [M(3, 3, 1, 2, 3, 4, 5, 6, 7, 8, 9), t]);
  run('pinv', [M(3, 3, 1, 2, 3, 4, 5, 6, 7, 8, 9), t]);
}
for (const a of [M(2, 2, 0, 1, -1, 0), M(2, 2, 1, 2, 3, 4), M(2, 2, -49, 24, -64, 31), M(3, 3, 0, 1, 0, 0, 0, 1, 0, 0, 0),
  M(2, 2, 1, 1000, 0, 2), M(2, 2, 0, 1e-30, 0, 0), M(2, 2, -1000, 0.5, 0.5, -1000), M(2, 2, 700, 1, 0, 700), M(2, 2, 800, 1, 0, 1),
  M(2, 2, 1e10, 1, 1, -1e10), M(2, 2, 0, 1e300, -1e-300, 0), M(2, 2, 1e-300, 1e-300, 1e-300, 1e-300), M(2, 2, 0, 3e-17, 3e-17, 0),
  M(2, 2, 2 ** 52, 1, 0, 0), M(3, 3, 1, 1, 1, 1, 1, 1, 1, 1, 1), M(2, 2, 1, 1e8, 0, 1 + 1e-8), M(3, 2, 1, 2, 3, 4, 5, 6),
  M(2, 2, 3, 0, 0, -1), CM(2, 2, [0, 0, 0, 0], [3, 0, 0, -1]), CM(2, 2, [0, 1, 0, 0], [1, 0, 0, 1]), M(1, 1, 1), M(1, 1, -745.5),
  CM(1, 1, [1], [Math.PI]), M(2, 2, -1, 1e4, 0, -2), M(3, 3, -1, 100, 1e4, 0, -2, 100, 0, 0, -3), M(2, 2, -10, 1e6, 0, -10.5)]) {
  run('expm', [a]);
}
// A power of A, or the sums of its 1-norm, overflow: A is scaled first. The first one made the search for s loop for ever.
for (const a of [M(2, 2, -1e308, -1e308, -1e308, -1e308), M(2, 2, -1e308, 1e308, 1e308, -1e308), M(2, 2, -1e200, 1, 0, -1e200),
  M(3, 3, -2e200, 1e200, 0, 1e200, -2e200, 1e200, 0, 1e200, -2e200), M(2, 2, 0, 1e200, -1e200, 0), M(2, 2, 1e308, 1e308, 1e308, 1e308),
  M(2, 2, -1e60, 1e60, 0, -2e60), CM(2, 2, [-1e200, 1e200, 1e200, -1e200], [1e200, 0, 0, 1e200]), M(2, 2, 1e300, 1e300, 1e300, -3e300),
  M(3, 3, 0, 1e200, 0, 0, 0, 1e200, 0, 0, 0), M(2, 2, -3e307, 1e307, 2e307, -4e307), CM(2, 2, [-1e200, 1e200, 1e200, -3e200], [0, 1e200, -1e200, 0]),
  M(3, 3, -1e308, 1e308, 0, 1e308, -1e308, 0, 0, 0, -5)]) {
  run('expm', [a]);
}

// A^p and s^A. Whole p (and -p), fractions, complex numbers; s from 0 up, negative and complex.
const complexOf = (re, im) => mx.cplx(1, 1, Float64Array.of(re), Float64Array.of(im));
const small = () => pick([int(-3, 3), uniform(-2, 2), Number(uniform(-3, 3).toPrecision(2))]);
const squareOf = (n, kind) => {
  if (kind < 0.35) return mat(n, n, small);
  if (kind < 0.5) return cmat(n, n, small, small);
  const v = Array.from({ length: n * n }, small);
  if (kind < 0.6) return mat(n, n, (i) => v[Math.min(i, (i % n) * n + Math.floor(i / n))]);
  // B' * B, positive definite, or its complex form.
  const b = kind < 0.85 ? mat(n, n, small) : cmat(n, n, small, small);
  return mx.isMat(b) ? mx.narrow(mx.matmul(mx.ctranspose(b), b)) : b;
};
for (let k = 0; k < 500; k++) {
  const a = squareOf(pick([2, 2, 3, 3, 4, 5, 7]), random());
  run('mpower', [a, pick([0, 1, 2, 3, 4, 5, 6, 7, 8, 11, 16, 25, -1, -2, -3, -5])]);
  if (k % 2) run('mpower', [a, pick([0.5, -0.5, 1 / 3, 1.5, 2.5, -1.25, 0.1, complexOf(0.5, 1), complexOf(2, -0.5)])]);
  else run('mpower', [pick([2, 0.5, 10, Math.E, 1, 1.5, -2, -0.5, complexOf(1, 1), complexOf(0, 2)]), a]);
}
// lu, qr and chol: square, tall, wide, low rank, scaled, sparse, complex.
const anyMatrix = () => {
  const [r, c] = [int(1, 8), int(1, 8)];
  const kind = random();
  if (kind < 0.35) return mat(r, c, value);
  if (kind < 0.55) return cmat(r, c, value, value);
  if (kind < 0.7) return lowRank(r, c, int(0, Math.min(r, c)), random() < 0.3);
  if (kind < 0.8) { const e = int(-300, 300); return mat(r, c, () => value() * 2 ** e); }
  if (kind < 0.9) return cmat(r, c, () => pick([0, 0, 1, -1]), () => pick([0, 0, 0, 2]));
  return mat(r, c, () => pick([0, 0, 1, -1, 2, -0]));
};
for (let k = 0; k < 400; k++) {
  const a = anyMatrix();
  factor('lu', int(1, 3), a);
  factor('lu', 3, a, pick(['vector', 'matrix']));
  factor('qr', int(1, 2), a);
  factor('qr', 2, a, pick(['econ', 0]));
  run('cond', [a]);
  run('null', [a]);
  run('orth', [a]);
  if (k % 4 === 0) { run('null', [a, pick([1e-10, 1, 0, -1])]); run('orth', [a, pick([1e-10, 1, 0, -1])]); }
  const b = squareOf(int(1, 7), 0.6 + 0.4 * random());
  const option = pick([undefined, 'upper', 'lower']);
  factor('chol', int(1, 2), b, option);
  factor('chol', 2, squareOf(int(2, 5), random()), option);
  run('cond', [squareOf(int(2, 6), random()), pick([1, 2, Infinity, 'inf', 'fro'])]);
}
// Known cases and errors.
for (const a of [M(0, 0), M(0, 3), M(3, 0), 0, 5, -0, -3, M(2, 2, 1, 2, 2, 4), M(3, 3, 1, 0, 0, 0, 1, 0, 0, 0, 1),
  M(2, 3, 1, 2, 3, 4, 5, 6), M(3, 2, 1, 2, 3, 4, 5, 6), M(2, 2, 0, 0, 0, 0), M(1, 3, 1, 1, 1), M(3, 1, 0, 3, 4), M(2, 2, 1e-300, 0, 0, 1),
  M(2, 2, 5e-324, 0, 0, 5e-324), M(2, 2, 1e300, 1e300, 1e300, 1e300), M(2, 2, NaN, 1, 1, 1), M(2, 2, Infinity, 1, 1, 1),
  CM(2, 2, [2, 1, 1, 2], [0, 1, -1, 0]), CM(2, 2, [2, 1, 1, 2], [1, 0, 0, 0]), CM(1, 1, [3], [4]), mx.text('ab'), mx.toLogical(M(2, 2, 1, 0, 0, 1)),
  M(2, 2, 4, 2, 9, 3), M(2, 2, -0, 1, 1, 0), M(3, 3, 4, 2, 1, 2, 1, 5, 1, 5, 9), M(3, 3, 2, -1, 0, -1, 2, -1, 0, -1, 2),
  M(4, 4, 16, 2, 3, 13, 5, 11, 10, 8, 9, 7, 6, 12, 4, 14, 15, 1)]) {
  for (const n of [1, 2, 3]) factor('lu', n, a);
  for (const n of [1, 2]) { factor('qr', n, a); factor('chol', n, a); factor('chol', n, a, 'lower'); }
  for (const option of ['econ', 0, 1, 'full']) factor('qr', 2, a, option);
  for (const name of ['cond', 'null', 'orth']) run(name, [a]);
  for (const p of [1, 2, 'fro', Infinity, -Infinity, 3, 'x', NaN]) run('cond', [a, p]);
  for (const p of [0, 1, 2, 3, 10, -1, 0.5, NaN, Infinity, 1e300, complexOf(0, 1)]) if (mx.isMat(a) && mx.numel(a) !== 1) run('mpower', [a, p]);
  for (const s of [2, 0, -1, 1, NaN, Infinity, complexOf(0, 1)]) if (mx.isMat(a) && mx.numel(a) !== 1) run('mpower', [s, a]);
}
factor('lu', 1, M(2, 2, 1, 2, 3, 4), 'full');
factor('chol', 1, M(2, 2, 1, 2, 3, 4), 'full');
for (const [a, b] of [[M(2, 2, 1, 2, 3, 4), M(2, 2, 1, 2, 3, 4)], [M(2, 2, 0, 1, -1, 0), 0.5], [M(2, 2, 1, 1, 0, 1), 0.5], [M(2, 2, 1, 1, 0, 1), 100],
  [M(2, 2, 1, 1, 1, 0), 70], [M(2, 2, 1, 1, 1, 0), 1000], [M(2, 2, 4, 0, 0, 9), 0.5], [M(2, 2, -4, 0, 0, 9), 0.5], [2, M(2, 2, 1, 0, 0, 3)],
  [-2, M(2, 2, 2, 0, 0, 0.5)], [2, M(2, 2, 1, 1, 0, 1)], [0, M(2, 2, 2, 1, 1, 2)], [0, M(2, 2, 0, 1, -1, 0)], [M(2, 2, 0, 1, 0, 0), 2],
  [M(2, 2, 1, 2, 2, 4), -1], [M(2, 2, 2, 1, 1, 2), 0.5], [CM(2, 2, [2, 0, 0, 2], [0, 1, -1, 0]), 0.5], [M(2, 2, 2, 1, 1, 2), complexOf(2, 0)]]) run('mpower', [a, b]);
// expm of a triangular A with a huge value off the diagonal: the squarings lost the diagonal, and e came out as 1. Lower
// and complex triangular ones too.
for (const a of [M(2, 2, 1, 1e90, 0, 1), M(2, 2, 1, 1e100, 0, 1), M(2, 2, 1, 1e110, 0, 2), M(2, 2, 1, 1e200, 0, 1), M(2, 2, 1, 0, 1e200, 1), M(3, 3, 1, 1e200, 0, 0, 1, 1, 0, 0, 1),
  M(3, 3, 1, 1e100, 1e50, 0, 2, 1e100, 0, 0, 3), M(3, 3, 1, 0, 0, 1e100, 2, 0, 1e50, 1e100, 3), M(2, 2, -1000, 1e300, 0, -2000), M(2, 2, 0, 1, 0, -2000), M(2, 2, -2000, 1, 0, 0),
  M(2, 2, 700, 1e5, 0, 709), M(2, 2, 1, 1e308, 0, 1), M(2, 2, -800, 1, 0, -800), M(2, 2, -720, 1, 0, -730), M(2, 2, 1, 5e-324, 0, 1), M(2, 2, 3, 4, 0, 3), M(2, 2, 3, 4, 0, 3 + 2 ** -40),
  M(2, 2, 0, 1, 0, 0), M(2, 2, 0, 0, 1e200, 0), CM(2, 2, [1, 1e200, 0, 1], [1, 0, 0, 2]), CM(2, 2, [1, 0, 1e100, 1], [0, 0, 1e100, 3]),
  CM(3, 3, [1, 2, 3, 0, 4, 5, 0, 0, 6], [1, 0, 2, 0, -1, 0, 0, 0, 3]), CM(2, 2, [0, 1, 0, 0], [1e3, 0, 0, -1e3]), CM(2, 2, [1, 1e150, 0, 1], [0, 1e150, 0, 0])]) run('expm', [a]);
for (let k = 0; k < 300; k++) {
  const n = pick([2, 2, 3, 3, 4, 5, 6]);
  const complex = random() < 0.4;
  const up = random() < 0.5;
  const part = (i) => {
    const [p, q] = [Math.floor(i / n), i % n];
    if (p === q) return value();
    if (up ? q < p : q > p) return 0;
    return random() < 0.2 ? value() * 2 ** int(0, 300) : value() * 2 ** int(-20, 4);
  };
  run('expm', [complex ? cmat(n, n, part, part) : mat(n, n, part)]);
}

// D18 of the first review: expm of a matrix with a NaN or an Inf is all NaN, and so is A^0 when A holds a NaN, as
// MATLAB. A^0 with an Inf and no NaN is the identity.
for (const a of [M(2, 2, NaN, 1, 0, 1), M(2, 2, Infinity, 1, 0, 1), M(2, 2, 1, 1, 0, -Infinity), M(3, 3, 1, 2, 3, 4, NaN, 6, 7, 8, 9), M(2, 2, NaN, 1, 1, 1), M(2, 2, Infinity, 1, 1, 1), M(2, 2, NaN, NaN, NaN, NaN)]) {
  run('expm', [a]);
  run('mpower', [a, 0]);
}

// A^p with p not whole and the eigenvectors nearly dependent, or fewer than the columns of A: the power comes from the
// Schur form. Triangular matrices with equal or near values on the diagonal, Jordan blocks (also of a conjugate pair)
// moved by whole row and column steps, which keep every value exact, and zeros among the eigenvalues.
const moved = (rows, steps) => {
  const n = rows.length;
  const a = rows.map((r) => r.slice());
  for (let k = 0; k < steps; k++) {
    const [i, j, t] = [int(0, n - 1), int(0, n - 1), pick([-1, 1, 2])];
    if (i === j) continue;
    for (let c = 0; c < n; c++) a[i][c] += t * a[j][c];
    for (let r = 0; r < n; r++) a[r][j] -= t * a[r][i];
  }
  return a;
};
const jordan = (n, values) => {
  let at = 0;
  const rows = Array.from({ length: n }, () => new Array(n).fill(0));
  while (at < n) {
    const size = Math.min(int(1, 3), n - at);
    const x = pick(values);
    for (let k = 0; k < size; k++) { rows[at + k][at + k] = x; if (k) rows[at + k - 1][at + k] = 1; }
    at += size;
  }
  return rows;
};
const FRACTIONS = [0.5, -0.5, 1 / 3, 1.5, 2.5, 0.1, -1.25, 5.5, 20.5, -3.5, complexOf(0, 1), complexOf(0.5, 0.5), complexOf(-2.3, 1), complexOf(1, 2)];
for (let k = 0; k < 480; k++) {
  const n = pick([2, 2, 3, 3, 4, 5, 6]);
  const flat = (rows) => mat(n, n, (i) => rows[Math.floor(i / n)][i % n]);
  const part = (diagonal, off) => (i) => { const [p, q] = [Math.floor(i / n), i % n]; return p === q ? diagonal() : q > p ? off() : 0; };
  const kind = k % 8;
  const same = pick([1, 2, 0.5, 4, 1e-3, 1e5]);
  let a;
  if (kind === 0) a = mat(n, n, part(() => int(1, 3), () => int(-3, 3)));
  else if (kind === 1) a = mat(n, n, part(() => same, () => value() * 2 ** int(-10, 20)));
  else if (kind === 2) { const e = 10 ** -int(3, 15); a = mat(n, n, part(() => same * (1 + e * int(-3, 3)), value)); }
  else if (kind === 3) a = cmat(n, n, part(() => int(1, 2), () => int(-2, 2)), part(() => int(-1, 1), () => int(-1, 1)));
  else if (kind === 4) a = flat(moved(jordan(n, [1, 2, 3, 4, 9]), 2 * n));
  else if (kind === 5) {
    const pair = [[0, 0, 1, 0], [0, 0, 0, 1], [0, 0, 0, 0], [0, 0, 0, 0]];
    const [x, y] = [int(-2, 3), int(1, 3)];
    for (const t of [0, 2]) { pair[t][t] = x; pair[t + 1][t + 1] = x; pair[t][t + 1] = y; pair[t + 1][t] = -y; }
    a = mat(4, 4, ((rows) => (i) => rows[Math.floor(i / 4)][i % 4])(moved(pair, 5)));
  } else if (kind === 6) a = mat(n, n, part(() => pick([0, 0, 1, 1, 2]), () => int(-2, 2)));
  else a = flat(jordan(n, [0, 0, 1, 4]));
  run('mpower', [a, pick(FRACTIONS)]);
}
for (const p of FRACTIONS) {
  for (const a of [M(2, 2, 1, 1, 0, 1), M(2, 2, 3, 1, -1, 1), M(2, 2, -1, 1, 0, -1), M(2, 2, 0, 1, 0, 0), M(3, 3, 0, 0, 0, 0, 1, 1, 0, 0, 1), M(3, 3, 0, 1, 0, 0, 0, 0, 0, 0, 1),
    M(2, 2, 1, 1e10, 0, 1), M(2, 2, 1, 1, 0, 1 + 1e-10), M(2, 2, 1e-300, 1, 0, 1e-300), M(2, 2, 1e300, 1e300, 0, 1e300), CM(2, 2, [0, 1, 0, 0], [0, 1, 0, 0]),
    M(4, 4, 5, 4, 2, 1, 0, 1, -1, -1, -1, -1, 3, 0, 1, 1, -1, 2), M(3, 3, 0, 1, 0, 0, 0, 1, 0, 0, 0)]) run('mpower', [a, p]);
}
