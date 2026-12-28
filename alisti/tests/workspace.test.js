/*
  Alisti Workspace Battery

  Copyright (c) 2026, Augusto Damasceno.
  All rights reserved.

  SPDX-License-Identifier: BSD-2-Clause
*/
/* Battery for alisti/src/workspace.js. Output: workspace.json. Checked by test_workspace.py. */
const { create, BYTES } = Alisti.workspace;
record('BYTES', null, BYTES);

const line = (v) => ({ name: v.name, address: v.address, rows: v.rows, cols: v.cols, length: v.length, char: Boolean(v.char), logical: v.logical, string: v.string, cell: v.cell, struct: v.struct, value: enc(v.value), bytes: v.bytes });
// Each case: a list of steps, the state after each step, and every byte of memory at the end.
const state = (ws) => ({
  list: ws.list().map((v) => ({ ...line(v), ...(v.parts && { parts: v.parts.map(line), more: v.more }) })),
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
// Text: 4 bytes a letter, as NumPy's '<U'. A block is rounded up to 8 bytes, so numbers stay 8-byte aligned.
const txt = (s) => Alisti.matrix.text(s);
const chars = (rows, cols, s) => new Alisti.matrix.Mat(rows, cols, Alisti.matrix.codes(s), true);
steps([['set', 's', txt('abc')], ['set', 'x', 1], ['get', 's'], ['set', 's', txt('abcd')], ['set', 's', txt('a')],
  ['get', 's'], ['set', 'y', 2], ['set', 'e', txt('')], ['get', 'e'], ['set', 'x', txt('hi')], ['get', 'x'],
  ['set', 'M', chars(2, 3, 'abcdef')], ['get', 'M'], ['set', 'u', txt('ação €')], ['set', 'z', chars(1, 2, '\0A')],
  ['remove', 's'], ['set', 'w', vec(1, 2)], ['set', 'x', 5], ['get', 'x'], ['set', 'n', txt('\uffff\ud800')]]);
steps([['set', 'a', txt('x')], ['set', 'b', txt('yy')], ['set', 'c', txt('zzz')], ['set', 'd', 4], ['remove', 'b'],
  ['set', 'e', 1], ['remove', 'a'], ['set', 'f', txt('abcdefghijklmnopq')], ['clear'], ['set', 'g', txt('g')]]);
// Strings: 4k bytes each, k the longest, as NumPy's '<Uk'. <missing> is all zeros.
const strs = (rows, cols, ...list) => new Alisti.matrix.Str(rows, cols, list);
steps([['set', 's', strs(1, 1, 'hello')], ['set', 'x', 1], ['get', 's'], ['set', 's', strs(1, 2, 'a', 'bcd')],
  ['set', 's', strs(1, 1, '')], ['get', 's'], ['set', 't', strs(2, 2, 'ab', null, 'c\0', '😀')], ['get', 't'],
  ['set', 'u', strs(0, 0)], ['set', 'x', strs(1, 1, 'abcdefgh')], ['remove', 's'], ['set', 'y', strs(3, 1, 'p', 'qq', 'rrr')]]);
const randomStrs = () => {
  const [rows, cols] = pick([[0, 0], [1, 1], [1, 2], [2, 1], [2, 2], [1, 4]]);
  return strs(rows, cols, ...Array.from({ length: rows * cols }, () => (random() < 0.1 ? null
    : Array.from({ length: int(0, 6) }, () => String.fromCharCode(pick([int(32, 126), int(0, 65535), 0]))).join(''))));
};
const randomText = () => {
  const [rows, cols] = pick([[0, 0], [1, 0], [1, 1], [1, 2], [1, 3], [2, 2], [3, 1], [1, 7], [2, 5]]);
  return chars(rows, cols, Array.from({ length: rows * cols }, () => String.fromCharCode(pick([int(32, 126), int(0, 65535), 0]))).join(''));
};

// Logical arrays: 1 byte a value, as NumPy's bool, in a block rounded up to 8 bytes.
const bools = (rows, cols, ...v) => new Alisti.matrix.Mat(rows, cols, Float64Array.from(v), false, true);
steps([['set', 'b', bools(1, 1, 1)], ['set', 'x', 2], ['get', 'b'], ['set', 'b', bools(1, 3, 1, 0, 1)], ['get', 'b'],
  ['set', 'c', bools(3, 3, 1, 0, 0, 0, 1, 0, 0, 0, 1)], ['set', 'b', 7], ['get', 'c'], ['set', 'e', bools(0, 0)],
  ['set', 'd', bools(2, 5, 1, 1, 1, 1, 1, 1, 1, 1, 1, 0)], ['remove', 'c'], ['set', 'x', bools(1, 1, 0)], ['get', 'x']]);
// Complex values: 16 bytes a value, the real part then the imaginary part, as NumPy's complex128.
const cmat = (rows, cols, re, im) => Alisti.matrix.cplx(rows, cols, Float64Array.from(re), Float64Array.from(im));
const randomComplex = () => {
  const [rows, cols] = pick([[1, 1], [1, 2], [2, 1], [2, 2], [1, 5], [3, 3]]);
  const part = () => Array.from({ length: rows * cols }, () => pick([anyDouble(), Number(decimal()), pick(SPECIAL)]));
  return cmat(rows, cols, part(), part());
};
steps([['set', 'z', cmat(1, 1, [3], [4])], ['set', 'x', 1], ['get', 'z'], ['set', 'z', cmat(1, 2, [1, -0], [NaN, -0])],
  ['get', 'z'], ['set', 'y', vec(1, 2)], ['set', 'z', 5], ['set', 'w', cmat(2, 2, [1, 2, 3, 4], [5, 6, 7, 8])], ['get', 'w'],
  ['remove', 'x'], ['set', 'u', cmat(1, 1, [Infinity], [-Infinity])], ['get', 'u']]);
const randomBools = () => {
  const [rows, cols] = pick([[0, 0], [1, 1], [1, 2], [2, 3], [1, 8], [3, 3], [1, 9], [4, 4]]);
  return bools(rows, cols, ...Array.from({ length: rows * cols }, () => int(0, 1)));
};

// Cell arrays and structs: a block of addresses, 8 bytes each, and a block for each value.
const cell = (rows, cols, ...list) => new Alisti.matrix.Cell(rows, cols, list);
const struct = (rows, cols, fields, ...list) => new Alisti.matrix.Struct(rows, cols, fields, list);
const handle = new Alisti.matrix.Fn({ params: ['x'], text: '@(x) x' });
steps([['set', 'c', cell(1, 3, 1, txt('abc'), vec(1, 2))], ['set', 'x', 5], ['get', 'c'], ['set', 'c', cell(1, 3, 1, txt('abc'), vec(1, 2, 3))],
  ['set', 'd', cell(2, 2, 1, cell(1, 2, 2, vec()), handle, bools(1, 1, 1))], ['get', 'd'], ['set', 'c', 7], ['set', 'x', cell(1, 1, 8)], ['remove', 'd'], ['set', 'e', cell(0, 0)], ['get', 'e'],
  ['set', 'e', cell(0, 3)], ['set', 's', struct(1, 1, ['a', 'bc'], [1, txt('hi')])], ['get', 's'], ['set', 't', struct(1, 2, ['a'], [cell(1, 2, 3, 4)], [struct(1, 1, ['k'], [cmat(1, 1, [1], [2])])])],
  ['get', 't'], ['remove', 's'], ['set', 'u', struct(1, 1, [], [])], ['set', 'v', struct(0, 0, ['a'])], ['get', 'u'], ['set', 'f', handle], ['set', 'f', cell(1, 1, strs(1, 2, 'a', 'bcd'))], ['set', 'f', handle], ['clear'], ['set', 'z', cell(1, 1, cell(1, 1, 1))]]);
steps([['set', 'big', cell(6, 10, ...Array.from({ length: 60 }, (_, i) => i))], ['set', 'big', cell(1, 1, 1)], ['set', 'v', vec(1, 2, 3)]]);
const randomLeaf = () => pick([() => Number(decimal()), anyDouble, randomMat, randomText, randomStrs, randomBools, randomComplex, () => handle])();
const randomBox = (depth) => {
  const inner = () => (depth > 0 && random() < 0.35 ? randomBox(depth - 1) : randomLeaf());
  const [rows, cols] = pick([[1, 1], [1, 1], [1, 2], [2, 1], [2, 2], [1, 3], [0, 0], [0, 2]]);
  const many = (n, f) => Array.from({ length: n }, f);
  if (random() < 0.6) return cell(rows, cols, ...many(rows * cols, inner));
  const fields = pick([['a'], ['a', 'b'], ['x', 'y_1', 'z'], []]);
  return struct(rows, cols, fields, ...many(rows * cols, () => fields.map(inner)));
};
const NAMES = ['a', 'b', 'c', 'x', 'y', 'z', 'ans', 'v1', 'v2', 'long_name_1'];
for (let n = 0; n < 80; n++) {
  const list = Array.from({ length: int(1, 20) }, () => {
    const r = random();
    if (r < 0.4) return ['set', pick(NAMES), pick([anyDouble(), Number(decimal()), pick(SPECIAL)])];
    if (r < 0.5) return ['set', pick(NAMES), randomMat()];
    if (r < 0.55) return ['set', pick(NAMES), randomText()];
    if (r < 0.6) return ['set', pick(NAMES), randomStrs()];
    if (r < 0.65) return ['set', pick(NAMES), randomBools()];
    if (r < 0.7) return ['set', pick(NAMES), randomComplex()];
    if (n % 2 && r < 0.78) return ['set', pick(NAMES), randomBox(2)];
    if (r < 0.8) return ['remove', pick(NAMES)];
    if (r < 0.83) return ['clear'];
    return ['has', pick(NAMES)];
  });
  steps(list);
}

// whos: size, class and bytes of each kind of value, as numpy.array(v).nbytes.
for (let n = 0; n < 120; n++) {
  const r = random();
  const x = r < 0.25 ? randomMat() : r < 0.4 ? randomText() : r < 0.55 ? randomStrs() : r < 0.7 ? randomBools() : r < 0.8 ? randomComplex()
    : r < 0.9 ? anyDouble() : n % 3 ? randomBox(2) : mat(0, int(0, 3));
  const ws = create();
  ws.set('v', x);
  record('whos', enc(x), Alisti.workspace.whos(ws.list()[0]));
}
// Single and integer values: 1, 2, 4 or 8 bytes a value, as NumPy's float32 and int8 to uint64, in a block rounded up to 8 bytes.
const randomTyped = () => {
  const [rows, cols] = pick([[0, 0], [1, 1], [1, 1], [1, 2], [2, 1], [2, 3], [1, 8], [1, 9], [3, 3], [0, 2]]);
  return Alisti.types.convert(mat(rows, cols, ...Array.from({ length: rows * cols }, () => pick([anyDouble(), Number(decimal()), int(-300, 300), random() * 2 ** 65 - 2 ** 64]))), pick(Alisti.types.KINDS));
};
for (let n = 0; n < 60; n++) {
  steps(Array.from({ length: int(1, 16) }, () => {
    const r = random();
    if (r < 0.5) return ['set', pick(NAMES), randomTyped()];
    if (r < 0.6) return ['set', pick(NAMES), cell(1, 2, randomTyped(), pick([randomTyped, randomLeaf])())];
    if (r < 0.65) return ['set', pick(NAMES), struct(1, 1, ['a', 'b'], [randomTyped(), 1])];
    if (r < 0.75) return ['set', pick(NAMES), pick([randomMat, randomText, randomBools])()];
    return r < 0.9 ? ['remove', pick(NAMES)] : ['has', pick(NAMES)];
  }));
}
for (let n = 0; n < 60; n++) {
  const x = n % 4 ? randomTyped() : cell(1, 2, randomTyped(), randomLeaf());
  const ws = create();
  ws.set('v', x);
  record('whos', enc(x), Alisti.workspace.whos(ws.list()[0]));
  record('pack', enc(x), enc(Alisti.matrix.unpack(structuredClone(Alisti.matrix.pack(x)))));
}
// touched, list(names), plain, one and put: what the page and the engine use so that a large matrix is not copied at
// each message or at each x(k) of a loop. After every step the case tells what plain says of each name. A touched
// step tells the names set since the last one, the list with the values of those names alone, and the whole list.
const fresh = (list) => {
  const ws = create();
  const out = list.map(([op, name, x, y]) => {
    let result = null;
    if (op === 'set') ws.set(name, x);
    else if (op === 'remove') ws.remove(name);
    else if (op === 'clear') ws.clear();
    else if (op === 'put') ws.put(name, x, y);
    else if (op === 'one') result = enc(ws.one(name, x));
    else {
      const names = ws.touched();
      result = { names: [...names].sort(), rows: ws.list(names).map((v) => [v.name, v.same ? null : enc(v.value)]), all: ws.list().map((v) => [v.name, enc(v.value)]) };
    }
    return { result, plain: NAMES.map((n) => ws.plain(n)) };
  });
  record('fresh', list.map(([op, name, x, y]) => [op, name ?? null, x === undefined ? null : op === 'set' ? enc(x) : x, y === undefined ? null : enc(y)]), out);
};
for (let n = 0; n < 150; n++) {
  // The sizes of the matrices of numbers the case has, to pick a place for one and put.
  const sizes = new Map();
  const list = [];
  const count = int(4, 24);
  for (let k = 0; k < count; k++) {
    const r = random();
    const name = pick(NAMES);
    const held = [...sizes.keys()];
    if (r < 0.3) {
      const x = randomMat();
      list.push(['set', name, x]);
      if (x.rows * x.cols) sizes.set(name, x.rows * x.cols);
      else sizes.delete(name);
    } else if (r < 0.45) {
      list.push(['set', name, pick([randomText, randomBools, randomTyped, randomLeaf, () => anyDouble(), () => cell(1, 2, randomMat(), 3)])()]);
      sizes.delete(name);
    } else if (r < 0.52) {
      list.push(['remove', name]);
      sizes.delete(name);
    } else if (r < 0.54) {
      list.push(['clear']);
      sizes.clear();
    } else if (r < 0.74 && held.length) {
      const to = pick(held);
      list.push(['put', to, int(0, sizes.get(to) - 1), pick([anyDouble(), Number(decimal()), pick(SPECIAL)])]);
    } else if (r < 0.86 && held.length) {
      const from = pick(held);
      list.push(['one', from, int(0, sizes.get(from) - 1)]);
    } else list.push(['touched']);
  }
  list.push(['touched']);
  fresh(list);
}
const ws1 = create();
ws1.set('f', new Alisti.matrix.Fn({ params: ['x'], text: '@(x) x' }));
record('whos_fn', null, Alisti.workspace.whos(ws1.list()[0]));
