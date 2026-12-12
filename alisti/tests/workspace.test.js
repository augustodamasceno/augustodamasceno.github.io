/*
  Alisti Workspace Battery

  Copyright (c) 2026, Augusto Damasceno.
  All rights reserved.

  SPDX-License-Identifier: BSD-2-Clause
*/
/* Battery for alisti/src/workspace.js. Output: workspace.json. Checked by test_workspace.py. */
const { create, BYTES } = Alisti.workspace;
record('BYTES', null, BYTES);

// Each case: a list of steps, the state after each step, and every byte of memory at the end.
const state = (ws) => ({
  list: ws.list().map((v) => ({ name: v.name, address: v.address, rows: v.rows, cols: v.cols, length: v.length, value: enc(v.value), bytes: v.bytes })),
  used: ws.used(),
  size: ws.size(),
});
const steps = (list) => {
  const ws = create();
  const out = list.map(([op, name, x]) => {
    const result = op === 'set' ? ws.set(name, x) : op === 'remove' ? ws.remove(name) : op === 'get' ? enc(ws.get(name))
      : op === 'clear' ? (ws.clear(), null) : ws.has(name);
    return { result: typeof result === 'number' && op !== 'set' ? enc(result) : result, state: state(ws) };
  });
  record('steps', list.map(([op, name, x]) => (x === undefined ? [op, name ?? null] : [op, name, enc(x)])), { steps: out, dump: ws.dump() });
};
const mat = (rows, cols, ...xs) => new Alisti.matrix.Mat(rows, cols, Float64Array.from(xs));
const vec = (...xs) => mat(1, xs.length, ...xs);
const randomMat = () => {
  const [rows, cols] = pick([[0, 0], [1, 0], [0, 3], [1, 2], [2, 1], [1, 3], [3, 1], [2, 2], [2, 3], [3, 3], [1, 9], [4, 5]]);
  return mat(rows, cols, ...Array.from({ length: rows * cols }, () => pick([anyDouble(), Number(decimal()), pick(SPECIAL)])));
};

steps([['set', 'a', 1], ['set', 'b', 2], ['get', 'a'], ['has', 'c'], ['remove', 'a'], ['remove', 'a'], ['set', 'c', 3], ['get', 'c']]);
steps(SPECIAL.map((x, i) => ['set', `v${i}`, x]));
steps([['set', 'a', -0], ['set', 'a', NaN], ['set', 'a', Infinity], ['get', 'a'], ['remove', 'a'], ['has', 'a']]);
// clear deletes everything and starts again at address 0 with 64 bytes, after the buffer grew.
steps([...'abcdefghij'.split('').map((v, i) => ['set', v, i]), ['remove', 'c'], ['clear'], ['has', 'a'], ['set', 'z', 7], ['get', 'z']]);
// Vectors: n values in a row. A freed block is joined with free neighbors; first fit; the buffer doubles to fit.
steps([['set', 'a', 1], ['set', 'v', vec(1, 2, 3)], ['set', 'b', 2], ['get', 'v'], ['remove', 'v'], ['set', 'w', vec(4, 5)],
  ['set', 'c', 3], ['set', 'd', 4], ['remove', 'a'], ['remove', 'b'], ['set', 'u', vec(7, 8, 9)], ['get', 'u']]);
steps([['set', 'e', vec()], ['get', 'e'], ['set', 'e', 5], ['set', 'e', vec(1, -0, NaN)], ['set', 'e', vec(2, 3, 4)], ['get', 'e'],
  ['set', 'big', mat(1, 40, ...Array.from({ length: 40 }, (_, i) => i / 3))], ['remove', 'e'], ['set', 'f', vec()]]);
// Matrices: row by row in memory, as NumPy keeps them. Same number of values, other shape: same address.
steps([['set', 'A', mat(2, 3, 1, 2, 3, 4, 5, 6)], ['get', 'A'], ['set', 'A', mat(3, 2, 1, 2, 3, 4, 5, 6)], ['get', 'A'],
  ['set', 'B', mat(3, 1, 7, 8, 9)], ['set', 'A', mat(6, 1, 6, 5, 4, 3, 2, 1)], ['set', 'A', mat(2, 2, 0, 0, 0, 1)],
  ['set', 'C', mat(0, 3)], ['get', 'C'], ['set', 'D', mat(1, 2, -0, NaN)], ['remove', 'B'], ['get', 'A']]);

const NAMES = ['a', 'b', 'c', 'x', 'y', 'z', 'ans', 'v1', 'v2', 'long_name_1'];
for (let n = 0; n < 80; n++) {
  const list = Array.from({ length: int(1, 20) }, () => {
    const r = random();
    if (r < 0.4) return ['set', pick(NAMES), pick([anyDouble(), Number(decimal()), pick(SPECIAL)])];
    if (r < 0.6) return ['set', pick(NAMES), randomMat()];
    if (r < 0.8) return ['remove', pick(NAMES)];
    if (r < 0.83) return ['clear'];
    return ['has', pick(NAMES)];
  });
  steps(list);
}
