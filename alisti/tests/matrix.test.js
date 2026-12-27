/*
  Alisti Matrix Battery

  Copyright (c) 2026, Augusto Damasceno.
  All rights reserved.

  SPDX-License-Identifier: BSD-2-Clause
*/
/* Battery for alisti/src/matrix.js. Output: matrix.json. Checked by test_matrix.py. */
const M = Alisti.matrix;
const mat = (rows, cols, data) => new M.Mat(rows, cols, Float64Array.from(data));
const out = (v) => (typeof v === 'string' || v === null ? { error: v } : enc(v));
const SHAPES = [[0, 0], [1, 0], [0, 2], [1, 1], [1, 3], [3, 1], [2, 2], [2, 3], [3, 2], [4, 4], [1, 7], [5, 1]];
const anyValue = () => pick([anyDouble(), Number(decimal()), pick(SPECIAL), int(-9, 9)]);
const randomMat = (rows, cols, value = anyValue) => mat(rows, cols, Array.from({ length: rows * cols }, value));
const randomOf = ([rows, cols]) => (random() < 0.15 && rows === 1 && cols === 1 ? anyValue() : randomMat(rows, cols));

// Joins: [a b], [a; b] and [a b; c d]. Empty values are left out, the rest must fit. When all are empty, the result
// is empty, of the size MATLAB gives.
for (let n = 0; n < 300; n++) {
  const rows = Array.from({ length: int(1, 3) }, () => Array.from({ length: int(1, 3) }, () => randomOf(pick(SHAPES))));
  record('concat', rows.map((items) => items.map(enc)), out(M.concat(rows)));
}
for (let n = 0; n < 200; n++) {
  const r = int(0, 3);
  const items = Array.from({ length: int(1, 4) }, () => randomOf(random() < 0.8 ? [r, int(0, 3)] : pick(SHAPES)));
  record('hcat', items.map(enc), out(M.hcat(items)));
  const c = int(0, 3);
  const under = Array.from({ length: int(1, 4) }, () => randomOf(random() < 0.8 ? [int(0, 3), c] : pick(SHAPES)));
  record('vcat', under.map(enc), out(M.vcat(under)));
}

// a + b with broadcasting, as numpy.add.
for (let n = 0; n < 300; n++) {
  const a = randomOf(pick(SHAPES));
  const b = random() < 0.5 ? randomOf(pick(SHAPES)) : randomOf(M.shape(a).map((d) => (random() < 0.3 ? 1 : d)));
  record('add', [enc(a), enc(b)], out(M.map2((x, y) => x + y, a, b)));
}
for (const [rows, cols] of SHAPES) {
  const a = randomMat(rows, cols);
  record('transpose', enc(a), out(M.transpose(a)));
}

// A * B: Dot2. Small whole numbers (exact sums), decimals, numbers of every size, sums that cancel, and non-finite.
const KINDS = {
  small: () => int(-9, 9),
  decimal: () => Number(decimal()),
  any: anyValue,
  mixed: () => pick([1e16, -1e16, 1, -1, 0.1, 3, 1e-16]),
  tiny: () => pick([5e-324, 1e-310, -2.2e-308, 1e-160, 3]),
  huge: () => pick([1e154, 1e200, -1e300, 1e308, 2]),
};
for (let n = 0; n < 600; n++) {
  const kind = pick(Object.keys(KINDS));
  const [r, k, c] = [int(0, 4), int(0, 8), int(0, 4)];
  const a = randomMat(r, k, KINDS[kind]);
  const b = randomMat(random() < 0.95 ? k : int(0, 4), c, KINDS[kind]);
  record('matmul', [kind, enc(a), enc(b)], out(M.matmul(a, b)));
}
// Long dot products, where order and rounding matter most.
for (let n = 0; n < 100; n++) {
  const k = pick([16, 50, 100, 1000]);
  const kind = pick(['decimal', 'any', 'mixed']);
  const a = randomMat(1, k, KINDS[kind]);
  const b = randomMat(k, 1, KINDS[kind]);
  record('matmul', [kind, enc(a), enc(b)], out(M.matmul(a, b)));
}
record('matmul', ['hand', enc(mat(1, 3, [0.1, 0.2, 0.3])), enc(mat(3, 1, [3, 2, 1]))], out(M.matmul(mat(1, 3, [0.1, 0.2, 0.3]), mat(3, 1, [3, 2, 1]))));
record('matmul', ['hand', enc(mat(1, 3, [1e16, 1, -1e16])), enc(mat(3, 1, [1, 1, 1]))], out(M.matmul(mat(1, 3, [1e16, 1, -1e16]), mat(3, 1, [1, 1, 1]))));
record('matmul', ['hand', enc(mat(1, 2, [1e308, 1e308])), enc(mat(2, 1, [10, -10]))], out(M.matmul(mat(1, 2, [1e308, 1e308]), mat(2, 1, [10, -10]))));
record('matmul', ['hand', enc(mat(1, 2, [Infinity, 1])), enc(mat(2, 1, [1, -Infinity]))], out(M.matmul(mat(1, 2, [Infinity, 1]), mat(2, 1, [1, -Infinity]))));
record('matmul', ['hand', enc(mat(2, 0, [])), enc(mat(0, 3, []))], out(M.matmul(mat(2, 0, []), mat(0, 3, []))));

// a:s:b. MATLAB's count, numpy.arange's values.
const STEPS = [1, -1, 0.1, -0.1, 0.5, 0.25, 3, 1 / 3, 0.2, 0.7, 1e-3, 2.5, -0.3, 0, 1e15, 1e-15];
const START = () => pick([0, 1, -1, 0.1, -5, 10, 0.3, 1e15, -2.5, int(-50, 50), Number(decimal()) % 100]);
for (let n = 0; n < 1500; n++) {
  const [a, s] = [START(), pick(STEPS)];
  const b = random() < 0.5 ? a + s * int(-3, 200) : a + s * int(0, 200) * (1 + (random() - 0.5) * 1e-14);
  record('colon', [enc(a), enc(s), enc(b)], out(M.colon(a, s, b)));
}
for (const [a, s, b] of [[0, 0.1, 0.3], [0, 0.1, 1], [1, 1, 0], [0, 1, Infinity], [NaN, 1, 2], [0, 1e-300, 1],
  [0, 0.1, 0.30000000000000004], [1, 0.2, 2], [-1, 0.1, 1], [5, -1, 1], [0, 1, 1e6 - 1], [0, 1, 1e6]]) {
  record('colon', [enc(a), enc(s), enc(b)], out(M.colon(a, s, b)));
}

// linspace(a, b, n), as numpy.linspace.
for (let n = 0; n < 500; n++) {
  const a = pick([anyValue, START])();
  const b = random() < 0.2 ? a : pick([anyValue, START])();
  const count = pick([0, 1, 2, 3, 5, 10, 100, int(0, 300)]);
  record('linspace', [enc(a), enc(b), count], out(M.linspace(a, b, count)));
}

// zeros, ones, eye, reshape and repmat.
for (let r = 0; r < 4; r++) {
  for (let c = 0; c < 4; c++) {
    record('filled', [r, c, 0], out(M.filled(r, c, 0)));
    record('filled', [r, c, 1], out(M.filled(r, c, 1)));
    record('eye', [r, c], out(M.eye(r, c)));
  }
}
for (let n = 0; n < 200; n++) {
  const a = randomOf(pick(SHAPES));
  const count = M.numel(a);
  const shapes = [[1, count], [count, 1]];
  for (let r = 2; r <= count; r++) if (count % r === 0) shapes.push([r, count / r]);
  const [r, c] = pick(shapes);
  record('reshape', [enc(a), r, c], out(M.reshape(a, r, c)));
  const [m, k] = [int(0, 3), int(0, 3)];
  record('repmat', [enc(a), m, k], out(M.repmat(a, m, k)));
}

// Column-major places: getF, valuesF and fromF, the order of A(k), A(:) and reshape.
for (const [rows, cols] of SHAPES) {
  const a = randomMat(rows, cols);
  record('valuesF', enc(a), enc(M.valuesF(a)));
  record('getF', enc(a), Array.from({ length: rows * cols }, (_, p) => enc(M.getF(a, p))));
  record('fromF', [rows, cols, enc(a.data)], out(M.fromF(rows, cols, a.data)));
}
