/*
  Alisti Layout Tests

  Copyright (c) 2026, Augusto Damasceno.
  All rights reserved.

  SPDX-License-Identifier: BSD-2-Clause
*/
/* Battery for alisti/src/layout.js. Output: layout.json. Checked by test_layout.py against layout_ref.py. */
const L = Alisti.layout;
const KEYS = [...L.FIXED, 'plot:1', 'plot:2', 'plot:3', 'plot:4', 'plot:5', 'plot:12'];
const BAD = ['x', 'plot:0', 'plot:12345', 'plot:01', '', 'CMD', 7, null];
const SIDES = ['left', 'right', 'top', 'bottom'];
const anyKey = () => (int(0, 24) ? pick(KEYS) : pick(BAD));
const somePlots = () => KEYS.filter((k) => L.isPlot(k) && int(0, 1));

// tidy: sizes with a common factor, sizes of one, and sizes past the limit.
for (const sizes of [[1], [2, 2], [6, 9, 15], [100000, 1], [100001, 1], [200000, 100000], [90000000000, 1, 7], [1, 1, 1, 1, 1, 1, 1, 1, 1]]) record('tidy', sizes, L.tidy(sizes));
for (let k = 0; k < 400; k++) {
  const top = pick([10, 1000, 100000, 200000, 90000000000]);
  const f = pick([1, 1, 2, 3, 10, 360]);
  const sizes = Array.from({ length: int(1, 9) }, () => f * int(1, Math.floor(top / f)));
  record('tidy', sizes, L.tidy(sizes));
}

// preset: each arrangement, with and without plots, and a name that is not one.
for (const name of [...L.PRESETS, 'other']) {
  for (const plots of [[], ['plot:1'], ['plot:3', 'plot:1', 'plot:3', 'x', 'plot:12']]) record('preset', [name, plots], L.preset(name, plots));
}

// run: steps one after the other, each on the state the step before gave. Every state goes out.
// Most steps name a group and a split that the state has, so they do something.
const anyWhere = (state) => {
  const g = int(0, 11) ? int(0, Math.max(0, L.leaves(state.tree).length - 1)) : pick([-1, 9, 1.5, null]);
  switch (int(0, 11)) {
    case 0: case 1: return { group: g, at: int(0, 9) ? int(0, 5) : pick([-2, 99, 1.5, null]) };
    case 2: return { group: g };
    case 3: case 4: case 5: case 6: case 7: return { group: g, edge: pick(SIDES) };
    case 8: case 9: case 10: return { edge: pick(SIDES) };
    default: return pick([{}, { edge: 'middle' }, { edge: 'toString' }, { group: 0, edge: null }, { at: 1 }, null, 'left']);
  }
};
const splits = (node, path = [], out = []) => {
  if (node === null || L.isLeaf(node)) return out;
  out.push([path, node.kids.length]);
  node.kids.forEach((k, i) => splits(k, [...path, i], out));
  return out;
};
const anyOp = (state) => {
  const n = int(0, 99);
  if (n < 45) return ['place', anyKey(), anyWhere(state)];
  if (n < 60) return ['show', anyKey()];
  if (n < 75) return ['hide', anyKey()];
  if (n < 80) return ['drop', anyKey()];
  if (n < 85) return ['swap'];
  if (n < 96) {
    const all = splits(state.tree);
    const [at, kids] = all.length && int(0, 9) ? pick(all) : [Array.from({ length: int(0, 3) }, () => (int(0, 9) ? int(0, 2) : pick([-1, 5, 1.5]))), int(1, 4)];
    const sizes = Array.from({ length: int(0, 14) ? kids : int(1, 4) }, () => (int(0, 29) ? int(1, pick([5, 2000, 100000])) : pick([0, -3, 1.5, 100001, null, '2'])));
    return ['resize', at, sizes];
  }
  return ['preset', pick(L.PRESETS), somePlots()];
};
const step = (state, op) => {
  const [name, ...args] = op;
  return name === 'preset' ? L.preset(...args) : L[name](state, ...args);
};
const everyKey = (state) => [...L.keys(state.tree), ...state.hidden.map((h) => h.key)];
for (let k = 0; k < 700; k++) {
  const start = int(0, 3) ? L.preset(pick(L.PRESETS), somePlots()) : { v: 2, tree: null, hidden: [] };
  const ops = [];
  const states = [];
  let state = start;
  for (let n = int(4, 14); n > 0; n--) {
    const op = anyOp(state);
    ops.push(op);
    state = step(state, op);
    states.push(state);
  }
  // A state that the functions gave goes through clean as it is.
  record('run', { start, ops }, { states, again: L.clean(JSON.parse(JSON.stringify(state)), everyKey(state)) });
}

// clean: data that may hold anything, as a file would.
const junk = () => pick([null, 0, 1, -1, 1.5, 100001, true, false, 'row', 'cmd', [], {}, [1, 2], { tabs: 'cmd' }]);
const anyNode = (depth) => {
  if (!int(0, 14)) return junk();
  if (depth > 0 && int(0, 2)) {
    const kids = Array.from({ length: int(0, 4) }, () => anyNode(depth - 1));
    const sizes = int(0, 9) ? Array.from({ length: int(0, 9) ? kids.length : int(0, 5) }, () => (int(0, 9) ? int(1, pick([4, 100000])) : junk())) : junk();
    return { dir: int(0, 11) ? pick(['row', 'col']) : junk(), sizes, kids: int(0, 14) ? kids : junk() };
  }
  const tabs = Array.from({ length: int(0, 4) }, () => (int(0, 11) ? anyKey() : junk()));
  return { tabs: int(0, 14) ? tabs : junk(), on: int(0, 5) ? (tabs.length ? pick(tabs) : null) : junk(), ...(int(0, 2) ? {} : { plots: int(0, 5) ? true : junk() }) };
};
const anyHidden = () => (int(0, 11)
  ? { key: anyKey(), mates: int(0, 9) ? Array.from({ length: int(0, 3) }, anyKey) : junk(), at: int(0, 9) ? int(0, 6) : junk() }
  : junk());
for (let k = 0; k < 900; k++) {
  const raw = JSON.parse(JSON.stringify(int(0, 19)
    ? { v: pick([1, 2, 'x']), tree: anyNode(int(0, 8)), hidden: int(0, 9) ? Array.from({ length: int(0, 4) }, anyHidden) : junk() }
    : junk()));
  const known = int(0, 5) ? KEYS.filter(() => int(0, 3)) : [...KEYS.filter(() => int(0, 1)), 'x', 'cmd', 7];
  record('clean', { raw, known }, L.clean(raw, known));
}
// A tree with more groups than the limit goes back to the usual arrangement.
{
  const many = (n) => ({ dir: 'col', sizes: Array.from({ length: n }, () => 1), kids: Array.from({ length: n }, (_, i) => ({ tabs: [`plot:${i + 1}`], on: null })) });
  const row = (n) => ({ dir: 'row', sizes: Array.from({ length: n }, () => 1), kids: Array.from({ length: n }, (_, i) => ({ tabs: [`plot:${i + 1}`], on: null })) });
  for (const n of [9, 10, 12]) {
    const known = [...L.FIXED, ...Array.from({ length: n }, (_, i) => `plot:${i + 1}`)];
    for (const tree of [many(n), { dir: 'row', sizes: [1, 1], kids: [many(n), { tabs: ['cmd'], on: 'cmd' }] }, { dir: 'row', sizes: [3, 1], kids: [row(n), { tabs: ['cmd'], on: 'cmd' }] }]) {
      const raw = { v: 2, tree, hidden: [] };
      record('clean', { raw, known }, L.clean(raw, known));
    }
  }
}

// tile: the plots in groups of their own, from every arrangement, and inside runs of other steps.
const PLOTS9 = Array.from({ length: 9 }, (_, i) => `plot:${i + 1}`);
for (const name of L.PRESETS) {
  for (const n of [0, 1, 2, 3, 4, 5, 7, 9]) {
    for (const mode of [...L.TILES, 'other']) {
      const start = L.preset(name, PLOTS9.slice(0, n));
      record('tile', { start, mode }, L.tile(start, mode));
    }
  }
}
// The plots shared one way and then another keep their room: the same as shared the second way at once.
for (const name of L.PRESETS) {
  for (const n of [1, 2, 4, 6, 9]) {
    for (const a of L.TILES) {
      for (const b of L.TILES) {
        const start = L.preset(name, PLOTS9.slice(0, n));
        record('retile', { start, a, b }, { twice: L.tile(L.tile(start, a), b), once: L.tile(start, b) });
      }
    }
  }
}
for (let k = 0; k < 400; k++) {
  const ops = [];
  const states = [];
  let state = int(0, 5) ? L.preset(pick(L.PRESETS), PLOTS9.filter(() => int(0, 2))) : { v: 2, tree: null, hidden: [] };
  const start = state;
  for (let n = int(3, 10); n > 0; n--) {
    const op = int(0, 2) ? anyOp(state) : ['tile', int(0, 19) ? pick(L.TILES) : pick(['x', null, 3])];
    ops.push(op);
    state = step(state, op);
    states.push(state);
  }
  record('run', { start, ops }, { states, again: L.clean(JSON.parse(JSON.stringify(state)), everyKey(state)) });
}
// resize with a path whose items are not whole numbers: the state as it was. '0' resized the split, and 'length' threw.
for (const name of L.PRESETS) {
  const start = L.preset(name, PLOTS9.slice(0, 3));
  const ops = [['0'], ['length'], [null], [0, '0'], ['kids'], [0.5], [true], [[0]], [{}], ['__proto__'], [0, 'sizes'], [-0], [0], []].map((path) => ['resize', path, [3, 1]]);
  const states = [];
  let state = start;
  for (const op of ops) {
    state = step(state, op);
    states.push(state);
  }
  record('run', { start, ops }, { states, again: L.clean(JSON.parse(JSON.stringify(state)), everyKey(state)) });
}
