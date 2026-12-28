/*
  Alisti Schur Form Battery

  Copyright (c) 2026, Augusto Damasceno.
  All rights reserved.

  SPDX-License-Identifier: BSD-2-Clause
*/
/* Battery for alisti/src/schur.js. Output: schur.json. Checked by test_schur.py.
 * Each case is { name, args, n }: the function, the values given, words as they are, and the number of outputs asked for;
 * out is what came back or { error }. */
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
const run = (name, n, ...args) => record(name, { args: args.map(word), n },
  attempt(() => Alisti.schur.run(name, args.map((x) => (typeof x === 'string' ? mx.text(x) : x)), n, fail).map(enc)));
// Every form of the five functions on one matrix.
const all = (a) => {
  for (const n of [1, 2]) { run('hess', n, a); run('schur', n, a); run('rref', n, a); }
  run('schur', 2, a, pick(['complex', 'comp', 'COMPLEX', 'c']));
  run('schur', 1, a, pick(['real', 'r', 'Real']));
  run('sqrtm', int(1, 2), a);
  run('sqrtm', 3, a);
  run('logm', 2, a);
};

// Whole steps on rows and columns: the values stay exact, and so do the eigenvalues.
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
const flat = (rows) => mat(rows.length, rows.length, (i) => rows[Math.floor(i / rows.length)][i % rows.length]);
// Jordan blocks, with one eigenvalue each.
const jordan = (n, values) => {
  const rows = Array.from({ length: n }, () => new Array(n).fill(0));
  for (let at = 0; at < n;) {
    const size = Math.min(int(1, 3), n - at);
    const x = pick(values);
    for (let k = 0; k < size; k++) { rows[at + k][at + k] = x; if (k) rows[at + k - 1][at + k] = 1; }
    at += size;
  }
  return rows;
};
// Turns by an angle, side by side, some with a length: normal matrices.
const turns = (n) => {
  const rows = Array.from({ length: n }, () => new Array(n).fill(0));
  for (let k = 0; k < n; k++) {
    if (k + 1 < n && random() < 0.7) {
      const [t, r] = [uniform(-3, 3), pick([1, 1, 2, 0.5, 1e3])];
      [rows[k][k], rows[k][k + 1], rows[k + 1][k], rows[k + 1][k + 1]] = [r * Math.cos(t), -r * Math.sin(t), r * Math.sin(t), r * Math.cos(t)];
      k += 1;
    } else rows[k][k] = pick([1, 2, 0.5, 3]);
  }
  return rows;
};
const KINDS = {
  real: (n) => mat(n, n, value),
  complex: (n) => cmat(n, n, value, value),
  whole: (n) => mat(n, n, () => int(-3, 3)),
  zeros: (n) => mat(n, n, () => pick([0, 0, 0, 1, -1])),
  symmetric: (n) => { const v = Array.from({ length: n * n }, value); return mat(n, n, (i) => v[Math.min(i, (i % n) * n + Math.floor(i / n))]); },
  hermitian: (n) => {
    const [v, w] = [0, 1].map(() => Array.from({ length: n * n }, value));
    return cmat(n, n, (i) => v[Math.min(i, (i % n) * n + Math.floor(i / n))], (i) => { const t = (i % n) * n + Math.floor(i / n); return i === t ? 0 : i < t ? w[i] : -w[t]; });
  },
  positive: (n) => { const b = random() < 0.5 ? mat(n + 1, n, value) : cmat(n + 1, n, value, value); return mx.isMat(b) ? mx.narrow(mx.matmul(mx.ctranspose(b), b)) : b * b; },
  upper: (n) => { const same = pick([null, 1, 2]); return mat(n, n, (i) => { const [p, q] = [Math.floor(i / n), i % n]; return q < p ? 0 : p === q ? same || pick([1, 2, 3, 0.5, uniform(0, 5)]) : value(); }); },
  lower: (n) => cmat(n, n, (i) => (i % n > Math.floor(i / n) ? 0 : value()), (i) => (i % n > Math.floor(i / n) || random() < 0.5 ? 0 : value())),
  near: (n) => { const e = 10 ** -int(3, 15); return mat(n, n, (i) => { const [p, q] = [Math.floor(i / n), i % n]; return q < p ? 0 : p === q ? 2 * (1 + e * int(-3, 3)) : value(); }); },
  jordan: (n) => flat(moved(jordan(n, [1, 2, 4, 9, -1]), 2 * n)),
  singular: (n) => flat(moved(jordan(n, [0, 1, 4]), n)),
  turns: (n) => flat(turns(n)),
  spread: (n) => mat(n, n, () => value() * 2 ** int(-30, 30)),
  far: (n) => { const e = pick([int(-600, -200), int(200, 600)]); return mat(n, n, () => value() * 2 ** e); },
};
for (const [name, make] of Object.entries(KINDS)) {
  for (let k = 0; k < 24; k++) all(make(name === 'positive' ? int(1, 6) : pick([1, 2, 2, 3, 3, 4, 5, 6, 8])));
}
// Larger ones, past the size where the condition number is counted column by column.
for (const n of [12, 16, 17, 20]) {
  for (const make of [KINDS.real, KINDS.complex, KINDS.symmetric, KINDS.hermitian]) {
    const a = make(n);
    run('hess', 2, a);
    run('schur', 2, a);
    run('schur', 2, a, 'complex');
    run('sqrtm', 2, a);
  }
  run('sqrtm', 3, mat(n, n, (i) => (i % (n + 1) === 0 ? 30 : uniform(-1, 1))));
  run('logm', 2, mat(n, n, (i) => (i % (n + 1) === 0 ? 30 : uniform(-1, 1))));
}
// The cycles the plain shifts do not leave: permutations, and the like.
for (const n of [3, 4, 5, 6, 8]) {
  all(mat(n, n, (i) => ((i % n) === (Math.floor(i / n) + 1) % n ? 1 : 0)));
  all(cmat(n, n, (i) => ((i % n) === (Math.floor(i / n) + 1) % n ? 1 : 0), (i) => (i === 0 ? 1 : 0)));
  all(mat(n, n, (i) => (Math.floor(i / n) === i % n + 1 ? 1 : i % n === n - 1 ? int(-2, 2) : 0)));
}
// rref: any size, low rank, a tol.
for (let k = 0; k < 400; k++) {
  const [r, c] = [int(1, 7), int(1, 7)];
  const kind = k % 5;
  let a;
  if (kind === 0) a = mat(r, c, value);
  else if (kind === 1) a = cmat(r, c, () => int(-2, 2), () => int(-1, 1));
  else if (kind === 2) a = mat(r, c, () => int(-3, 3));
  else if (kind === 3) {
    const rank = int(0, Math.min(r, c));
    const [x, y] = [r, c].map((m) => Array.from({ length: m * Math.max(rank, 1) }, () => int(-3, 3)));
    a = mat(r, c, (i) => { let s = 0; for (let t = 0; t < rank; t++) s += x[Math.floor(i / c) * rank + t] * y[(i % c) * rank + t]; return s; });
  } else a = mat(r, c, () => pick([0, 0, 0, 1, 2, -0]));
  run('rref', int(1, 2), a);
  if (k % 4 === 0) run('rref', 2, a, pick([0.5, 1, 0, -1, 1e-10, 10, NaN, Infinity, M(1, 2, 1, 2), M(0, 0), mx.text('a'), mx.toLogical(M(1, 1, 1))]));
}
// Known cases and errors.
for (const a of [M(0, 0), M(0, 3), M(3, 0), 0, 5, -4, -0, NaN, Infinity, -Infinity, CM(1, 1, [0], [1]), CM(1, 1, [-4], [0]), CM(1, 1, [3], [4]), M(1, 3, 1, 2, 3), M(3, 1, 1, 2, 3), M(2, 3, 1, 2, 3, 4, 5, 6),
  M(2, 2, 1, 2, 3, 4), M(2, 2, 2, 1, 1, 2), M(2, 2, 1, 2, 0, 3), M(2, 2, 1, 0, 2, 3), M(2, 2, 0, 1, -1, 0), M(2, 2, 1, 1, 0, 1), M(2, 2, 0, 1, 0, 0), M(2, 2, 0, 0, 1, 0), M(2, 2, 0, 1, 0, 4), M(2, 2, 1, 1, 0, 0),
  M(2, 2, -1, 0, 0, 2), M(2, 2, -1, 0, 0, -2), M(2, 2, -1, 1, 0, -1), M(2, 2, 1, 2, -2, 1), M(2, 2, 1, 2, 2, 4), M(2, 2, 0, 0, 0, 0), M(2, 2, 1, 0, 0, 1), M(2, 2, 1, 4, -1, 5), M(2, 2, -3, 1, -1, -3), M(2, 2, -3, 1e-9, -1, -3),
  M(2, 2, 1, 1e-9, 0, 1), M(2, 2, 1, 1, 0, 1 + 1e-9), M(2, 2, 1, 1e8, 0, 1), M(2, 2, 1e-300, 1, 0, 1), M(2, 2, 1, 1e200, 0, 1), M(2, 2, 5e-324, 0, 0, 1), M(2, 2, 1e300, 1e300, 1e300, 2e300), M(2, 2, 1e-300, 2e-300, 3e-300, 4e-300),
  M(3, 3, 8, 1, 6, 3, 5, 7, 4, 9, 2), M(4, 4, 16, 2, 3, 13, 5, 11, 10, 8, 9, 7, 6, 12, 4, 14, 15, 1), M(3, 3, 0, 1, 0, 0, 0, 1, 1, 0, 0), M(3, 3, 0, 1, 0, 0, 0, 1, 0, 0, 0), M(3, 3, 4, 1, 0, 0, 4, 1, 0, 0, 4),
  M(3, 3, 0, 0, 1, 0, 0, 0, 0, 0, 4), M(3, 3, 1, 2, 3, 4, 5, 6, 7, 8, 9), M(4, 4, 1, 2, 3, 4, 5, 6, 7, 8, 9, 1, 2, 3, 4, 5, 6, 1), M(3, 3, 1, 2, 2, 2, 4, 1, 2, 1, 4),
  M(2, 2, NaN, 1, 1, 1), M(2, 2, Infinity, 1, 1, 1), M(3, 3, 1, 2, 3, NaN, 4, 5, 6, 7, 8), M(3, 3, 1, 2, 3, Infinity, 4, 5, 6, 7, 8), M(2, 2, 1, NaN, 2, 3),
  CM(2, 2, [0, 0, 0, 0], [1, 2, 3, 4]), CM(2, 2, [1, 0, 0, 2], [0, 1, -1, 0]), CM(2, 2, [1, 2, 0, 3], [1, 0, 0, 0]), CM(2, 2, [0, 1, 0, 0], [0, 1, 0, 0]), CM(3, 3, [1, 2, 3, 4, 5, 0, 7, 8, 9], [0, 1, 0, 0, 0, 6, 0, 0, 0]),
  CM(3, 3, [2, 0, 0, 1, 2, 1, 0, 1, 2], [0, 1, 0, 0, 0, 0, 0, 0, 0]), CM(3, 3, [1, 2, 0, 3, 4, 0, 0, 0, 0], [0, 0, 0, 0, 0, 0, 0, 0, 1]), CM(2, 2, [0, 0, 0, 0], [0, 1, 0, 0]), CM(2, 2, [NaN, 1, 1, 1], [1, 0, 0, 0]),
  mx.text('ab'), mx.text('a'), new mx.Str(1, 1, ['a']), new mx.Cell(1, 1, [1])]) all(a);
for (const w of ['real', 'complex', 'R', 'x', 'realx', '']) run('schur', 2, M(2, 2, 0, 1, -1, 0), w);
for (const w of [1, 0, M(0, 0), new mx.Str(1, 1, ['complex']), new mx.Str(1, 2, ['real', 'complex']), new mx.Cell(1, 1, [mx.text('real')])]) run('schur', 2, M(2, 2, 0, 1, -1, 0), w);
for (const t of [new mx.Str(1, 1, ['a']), new mx.Cell(1, 1, [1])]) run('rref', 1, M(2, 2, 1, 2, 3, 4), t);
