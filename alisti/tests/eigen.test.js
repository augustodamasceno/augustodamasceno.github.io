/*
  Alisti Eigen Battery

  Copyright (c) 2026, Augusto Damasceno.
  All rights reserved.

  SPDX-License-Identifier: BSD-2-Clause
*/
/* Battery for alisti/src/eigen.js. Output: eigen.json. Checked by test_eigen.py.
 * Each case is { name, args, n }: eig, roots, svd or norm, the values given and the outputs asked for; out is what
 * came back or { error }. */
const E = Alisti.eigen;
const { Mat } = Alisti.matrix;
const fail = (code) => { throw new Alisti.AlistiError(code, 0, ''); };
const uniform = (lo, hi) => lo + random() * (hi - lo);
const mat = (r, c, f) => Alisti.matrix.tidy(new Mat(r, c, Float64Array.from({ length: r * c }, (_, i) => f(i))));
const sym = (n, f) => {
  const a = Array.from({ length: n }, () => new Array(n).fill(0));
  for (let i = 0; i < n; i++) for (let j = i; j < n; j++) { a[i][j] = f(); a[j][i] = a[i][j]; }
  return Alisti.matrix.tidy(new Mat(n, n, Float64Array.from(a.flat())));
};
const value = () => pick([uniform(-10, 10), uniform(-1, 1), int(-5, 5), Number(uniform(-100, 100).toPrecision(3))]);
const run = (name, args, n, f) => record(name, { args: args.map(enc), n }, attempt(() => f().map(enc)));

for (let k = 0; k < 400; k++) {
  const n = pick([1, 2, 2, 3, 3, 4, 5, 6, 8, 10, 12]);
  const r = random();
  // Symmetric, general, triangular, with a scale far from 1, with repeated values, and sparse.
  let a;
  if (r < 0.3) a = sym(n, value);
  else if (r < 0.65) a = mat(n, n, value);
  else if (r < 0.72) a = mat(n, n, () => 0), a = Alisti.matrix.tidy(new Mat(n, n, Float64Array.from({ length: n * n }, (_, i) => (i % n >= Math.floor(i / n) ? value() : 0))));
  else if (r < 0.8) a = mat(n, n, () => value() * 2 ** int(-200, 200));
  else if (r < 0.9) a = mat(n, n, () => pick([0, 1, -1, 2]));
  else a = mat(n, n, () => (random() < 0.7 ? 0 : value()));
  run('eig', [a], 1, () => E.eig(a, 1, fail));
  if (Alisti.matrix.isMat(a) || typeof a === 'number') run('eig', [a], 2, () => E.eig(a, 2, fail));
  run('svd', [a], 1, () => E.svd(a, 1, undefined, fail));
  run('svd', [a], 3, () => E.svd(a, 3, undefined, fail));
  run('norm', [a], 1, () => [E.norm2(a)]);
}
for (let k = 0; k < 150; k++) {
  const [r, c] = [int(1, 9), int(1, 9)];
  const a = mat(r, c, value);
  run('svd', [a], 1, () => E.svd(a, 1, undefined, fail));
  run('svd', [a], 3, () => E.svd(a, 3, undefined, fail));
  run('norm', [a], 1, () => [E.norm2(a)]);
}
for (let k = 0; k < 300; k++) {
  const n = int(1, 12);
  const p = mat(1, n, () => (random() < 0.15 ? 0 : value()));
  run('roots', [p], 1, () => [E.roots(p, fail)]);
}
// Known cases and errors.
const M = (r, c, ...xs) => Alisti.matrix.tidy(new Mat(r, c, Float64Array.from(xs)));
for (const a of [M(0, 0), 5, -0, M(2, 2, 2, 0, 0, 3), M(2, 2, 0, 1, -1, 0), M(2, 2, 1, 2, 3, 4), M(2, 3, 1, 2, 3, 4, 5, 6),
  M(2, 2, NaN, 1, 1, 1), M(2, 2, Infinity, 1, 1, 1), M(3, 3, 1, 1, 0, 0, 1, 1, 0, 0, 1), M(2, 2, 1e300, 1e300, 1e300, -1e300),
  M(2, 2, 5e-324, 0, 0, 5e-324), M(3, 3, 0, 0, 1, 0, 1, 0, 1, 0, 0), M(4, 4, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 1, 0, 0, 0)]) {
  run('eig', [a], 1, () => E.eig(a, 1, fail));
  run('eig', [a], 2, () => E.eig(a, 2, fail));
  run('svd', [a], 1, () => E.svd(a, 1, undefined, fail));
  run('svd', [a], 3, () => E.svd(a, 3, undefined, fail));
  run('norm', [a], 1, () => [E.norm2(a)]);
}
for (const p of [M(1, 3, 1, -3, 2), M(1, 3, 1, 0, 1), M(1, 4, 0, 0, 1, -1), M(1, 4, 1, 0, 0, 0), M(1, 3, 0, 0, 0), M(0, 0), 7,
  M(3, 1, 1, 2, 1), M(2, 2, 1, 2, 3, 4), M(1, 3, 1, NaN, 1), M(1, 3, 1e-310, 1, 1e300), M(1, 6, 1, 0, 0, 0, 0, -1),
  M(1, 5, 1, -10, 35, -50, 24)]) {
  run('roots', [p], 1, () => [E.roots(p, fail)]);
}
// [U, S, V] = svd(A, 'econ') and svd(A, 0) on tall, wide and square matrices, with low rank too.
for (let k = 0; k < 150; k++) {
  const [r, c] = [int(1, 8), int(1, 8)];
  let a = mat(r, c, value);
  if (random() < 0.3 && r > 1 && c > 1) {
    // Rank 1: an outer product.
    const x = Array.from({ length: r }, value);
    const y = Array.from({ length: c }, value);
    a = mat(r, c, (i) => x[Math.floor(i / c)] * y[i % c]);
  }
  const opt = pick([Alisti.matrix.text('econ'), 0]);
  run('svd', [a, opt], 3, () => E.svd(a, 3, Alisti.matrix.isMat(opt) ? 'econ' : 0, fail));
  run('svd', [a, opt], 1, () => E.svd(a, 1, Alisti.matrix.isMat(opt) ? 'econ' : 0, fail));
}
for (const a of [M(0, 3), M(3, 0), M(0, 0), M(2, 3, 0, 0, 0, 0, 0, 0), M(3, 2, 1, 1, 1, 1, 1, 1), 5, -2, M(1, 4, 1, 2, 3, 4)]) {
  for (const opt of [undefined, 'econ', 0]) {
    const args = opt === undefined ? [a] : [a, opt === 'econ' ? Alisti.matrix.text('econ') : 0];
    run('svd', args, 3, () => E.svd(a, 3, opt, fail));
  }
}
run('svd', [M(2, 2, 1, 2, 3, 4), Alisti.matrix.text('full')], 3, () => E.svd(M(2, 2, 1, 2, 3, 4), 3, 'full', fail));
// Complex matrices: Hermitian, general, triangular, scaled, with repeated values, sparse; tall and wide for svd.
const cmat = (r, c, f, g) => Alisti.matrix.narrow(Alisti.matrix.cplx(r, c, Float64Array.from({ length: r * c }, (_, i) => f(i)),
  Float64Array.from({ length: r * c }, (_, i) => g(i))));
const herm = (n) => {
  const re = Array.from({ length: n }, () => new Array(n).fill(0));
  const im = Array.from({ length: n }, () => new Array(n).fill(0));
  for (let i = 0; i < n; i++) {
    for (let j = i; j < n; j++) {
      re[i][j] = value();
      re[j][i] = re[i][j];
      if (j > i) { im[i][j] = value(); im[j][i] = -im[i][j]; }
    }
  }
  return cmat(n, n, (k) => re[Math.floor(k / n)][k % n], (k) => im[Math.floor(k / n)][k % n]);
};
for (let k = 0; k < 250; k++) {
  const n = pick([1, 2, 2, 3, 3, 4, 5, 6, 8]);
  const r = random();
  let a;
  if (r < 0.3) a = herm(n);
  else if (r < 0.65) a = cmat(n, n, value, value);
  else if (r < 0.72) a = cmat(n, n, (i) => (i % n >= Math.floor(i / n) ? value() : 0), (i) => (i % n >= Math.floor(i / n) ? value() : 0));
  else if (r < 0.8) { const s = Array.from({ length: n * n }, () => 2 ** int(-200, 200)); a = cmat(n, n, (i) => value() * s[i], (i) => value() * s[i]); }
  else if (r < 0.9) a = cmat(n, n, () => pick([0, 1, -1, 2]), () => pick([0, 1, -1]));
  else a = cmat(n, n, () => (random() < 0.7 ? 0 : value()), () => (random() < 0.7 ? 0 : value()));
  run('eig', [a], 1, () => E.eig(a, 1, fail));
  run('eig', [a], 2, () => E.eig(a, 2, fail));
  run('svd', [a], 1, () => E.svd(a, 1, undefined, fail));
  run('svd', [a], 3, () => E.svd(a, 3, undefined, fail));
  run('norm', [a], 1, () => [E.norm2(a)]);
}
for (let k = 0; k < 120; k++) {
  const [r, c] = [int(1, 8), int(1, 8)];
  let a = cmat(r, c, value, value);
  if (random() < 0.3 && r > 1 && c > 1) {
    const x = Array.from({ length: r }, value);
    const y = Array.from({ length: c }, value);
    const z = Array.from({ length: c }, value);
    a = cmat(r, c, (i) => x[Math.floor(i / c)] * y[i % c], (i) => x[Math.floor(i / c)] * z[i % c]);
  }
  const opt = pick([undefined, Alisti.matrix.text('econ'), 0]);
  const word = opt === undefined ? undefined : Alisti.matrix.isMat(opt) ? 'econ' : 0;
  const args = opt === undefined ? [a] : [a, opt];
  run('svd', args, 1, () => E.svd(a, 1, word, fail));
  run('svd', args, 3, () => E.svd(a, 3, word, fail));
  run('norm', [a], 1, () => [E.norm2(a)]);
}
for (let k = 0; k < 200; k++) {
  const n = int(2, 12);
  const p = cmat(1, n, () => (random() < 0.15 ? 0 : value()), () => (random() < 0.3 ? 0 : value()));
  run('roots', [p], 1, () => [E.roots(p, fail)]);
}
const CM = (r, c, re, im) => cmat(r, c, (i) => re[i], (i) => im[i]);
for (const a of [CM(1, 1, [2], [3]), CM(2, 2, [0, 0, 0, 0], [1, 0, 0, 1]), CM(2, 2, [1, 0, 0, 1], [0, 1, -1, 0]),
  CM(2, 2, [0, 1, 0, 0], [0, 0, 0, 0]).imag ? CM(2, 2, [0, 1, 0, 0], [0, 0, 1, 0]) : 0, CM(2, 3, [1, 2, 3, 4, 5, 6], [1, 0, 0, 0, 0, -1]),
  CM(2, 2, [NaN, 1, 1, 1], [1, 0, 0, 0]), CM(2, 2, [1, 1, 1, 1], [Infinity, 0, 0, 0]),
  CM(3, 3, [1, 1, 0, 0, 1, 1, 0, 0, 1], [1, 0, 0, 0, 1, 0, 0, 0, 1]), CM(2, 2, [1e300, 1e300, 1e300, -1e300], [1e300, 0, 0, 1e300]),
  CM(2, 2, [5e-324, 0, 0, 5e-324], [5e-324, 0, 0, 0]), CM(3, 3, [0, 0, 0, 0, 0, 0, 0, 0, 0], [0, 0, 1, 0, 1, 0, 1, 0, 0])]) {
  run('eig', [a], 1, () => E.eig(a, 1, fail));
  run('eig', [a], 2, () => E.eig(a, 2, fail));
  run('svd', [a], 1, () => E.svd(a, 1, undefined, fail));
  run('svd', [a], 3, () => E.svd(a, 3, undefined, fail));
  run('norm', [a], 1, () => [E.norm2(a)]);
}
for (const p of [CM(1, 3, [1, 0, 1], [0, 0, 0]).imag ? 0 : CM(1, 3, [1, 0, 1], [0, 2, 0]), CM(1, 3, [0, 1, 0], [1, 0, 1]),
  CM(1, 4, [0, 0, 1, 0], [0, 0, 0, -1]), CM(1, 4, [0, 0, 0, 0], [1, 0, 0, 0]), CM(1, 2, [0, 3], [2, 0]),
  CM(1, 3, [1, NaN, 1], [1, 0, 0]), CM(1, 3, [1e-310, 1, 1e300], [1e-310, 0, 0]), CM(1, 6, [0, 0, 0, 0, 0, -1], [1, 0, 0, 0, 0, 0]),
  CM(2, 2, [1, 2, 3, 4], [1, 0, 0, 0])]) {
  run('roots', [p], 1, () => [E.roots(p, fail)]);
}
