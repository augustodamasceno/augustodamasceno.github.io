/*
  Alisti Vectors Tests

  Copyright (c) 2026, Augusto Damasceno.
  All rights reserved.

  SPDX-License-Identifier: BSD-2-Clause
*/
/* Battery for alisti/src/vectors.js. Output: vectors.json. Checked by test_vectors.py. */
const { linspace, concat, map2, MAX } = Alisti.vectors;
record('MAX', null, MAX);

// linspace(a, b, n): every kind of range, n from 0 up, and the default of 100.
const HAND = [[0, 1, 5], [0, 1, 100], [1, 0, 4], [0, 2 * Math.PI, 100], [-1, 1, 3], [0, 0, 5], [1, 1, 1], [0, 1, 0],
  [0, 1, 1], [0, 1, 2], [0, 5e-324, 3], [5e-324, 1e-323, 7], [-1e308, 1e308, 5], [0, Infinity, 3], [NaN, 1, 3],
  [0.1, 0.3, 3], [1e16, 1e16 + 2, 3], [-0, 0, 3], [0, -0, 3], [3, 7, 1000]];
for (const [a, b, n] of HAND) record('linspace', [enc(a), enc(b), n], enc(linspace(a, b, n)));
record('linspace', [enc(0), enc(10), null], enc(linspace(0, 10)));
for (let k = 0; k < 400; k++) {
  const a = pick([Number(decimal()) * pick([1, -1]), anyDouble(), int(-100, 100)]);
  const b = pick([Number(decimal()) * pick([1, -1]), anyDouble(), int(-100, 100), a + 1e-12]);
  const n = pick([int(0, 10), int(0, 200), 100]);
  record('linspace', [enc(a), enc(b), n], enc(linspace(a, b, n)));
}

// concat: numbers and vectors one after the other. A vector of one value is that number.
const V = (...xs) => Float64Array.from(xs);
const PARTS = [[1, 2, 3], [V(1, 2), 3], [V(), 5], [V(), V()], [], [V(7)], [V(1, 2), V(3, 4)], [-0, NaN, Infinity]];
for (const parts of PARTS) record('concat', parts.map(enc), enc(concat(parts)));
record('concat_max', null, concat([new Float64Array(MAX), 1]) === null);

// map2: two vectors must have the same length.
record('map2', [enc(V(1, 2)), enc(V(3, 4))], enc(map2((x, y) => x + y, V(1, 2), V(3, 4))));
record('map2', [enc(V(1, 2)), enc(3)], enc(map2((x, y) => x + y, V(1, 2), 3)));
record('map2', [enc(V(1, 2)), enc(V(3, 4, 5))], map2((x, y) => x + y, V(1, 2), V(3, 4, 5)));
