/*
  Alisti Linear Algebra Battery

  Copyright (c) 2026, Augusto Damasceno.
  All rights reserved.

  SPDX-License-Identifier: BSD-2-Clause
*/
/* Battery for alisti/src/linalg.js. Output: linalg.json. Checked by test_linalg.py.
 * Each case is { name, args }: rank, pinv or expm and the values given; out is what came back or { error }. */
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
const run = (name, args) => record(name, { args: args.map(enc) }, attempt(() => {
  const [a, t] = args;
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
