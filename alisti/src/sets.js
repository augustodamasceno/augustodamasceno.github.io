/*
  Alisti Arrays and Sets

  Copyright (c) 2026, Augusto Damasceno.
  All rights reserved.

  SPDX-License-Identifier: BSD-2-Clause
*/
/* Everyday functions of arrays and sets, with MATLAB's names and call forms: counts, turns, indexes, groups, sets of values,
 * rows in order, random whole numbers, magic squares and the spacing of numbers. Needs matrix.js and data.js.
 * Tests: alisti/tests/sets.test.js and test_sets.py, against NumPy: count_nonzero, flip, rot90, ravel_multi_index,
 * unravel_index, bincount, isin, unique, lexsort, spacing and RandomState.random_sample.
 *
 * - NaN is never equal to NaN, nor <missing> to <missing>, so each one stays in a set. 0 and -0 are equal.
 * - union, intersect, setdiff and setxor give C in order, or with 'stable' in the order the values first come. ia and ib are
 *   columns, with the first place of each value.
 * - magic: the methods for odd n, n divisible by 4 and the other even n in C. Moler, Experiments with MATLAB,
 *   2011. */
(function (A) {
  'use strict';
  const M = () => A.matrix;
  const FUNCTIONS = {
    nnz: [1, 1], flip: [1, 2], rot90: [1, 2], sub2ind: [2, Infinity], ind2sub: [2, 2], accumarray: [2, 5], ismember: [2, 3],
    union: [2, 4], intersect: [2, 4], setdiff: [2, 4], setxor: [2, 4], sortrows: [1, 3], randi: [1, 3], magic: [1, 1],
    isvector: [1, 1], isrow: [1, 1], iscolumn: [1, 1], isscalar: [1, 1], ismatrix: [1, 1],
    eps: [0, 1], realmax: [0, 0], realmin: [0, 0],
  };
  const OUTPUTS = { ind2sub: Infinity, ismember: 2, union: 3, intersect: 3, setdiff: 2, setxor: 3, sortrows: 2 };
  // These also work with no parentheses.
  const BARE = new Set(['eps', 'realmax', 'realmin']);
  const own = (table, name) => Object.prototype.hasOwnProperty.call(table, name);
  const column = (list) => M().tidy(new (M().Mat)(list.length, 1, Float64Array.from(list)));
  const flag = (b) => M().toLogical(b ? 1 : 0);
  const whole = (x, lo, hi) => Number.isInteger(x) && x >= lo && x <= hi;
  // A 1×1 real number or logical value, and its value, NaN for anything else.
  const isSingle = (v) => {
    const mm = M();
    return !mm.isBox(v) && !mm.isFn(v) && !mm.isChar(v) && !mm.isStr(v) && !mm.isComplex(v) && mm.numel(v) === 1;
  };
  const single = (v) => {
    const mm = M();
    return isSingle(v) ? mm.values(mm.toDouble(v))[0] : NaN;
  };
  // Stops for a value that is not an array of numbers or logical values. text: letters go too, as their codes.
  const numbers = (v, bad, { real = true, text = false } = {}) => {
    const mm = M();
    if (mm.isFn(v)) bad('fnop');
    if (mm.isCell(v)) bad('cellop');
    if (mm.isStruct(v)) bad('structop');
    if (mm.isStr(v)) bad('strop');
    if (!text && mm.isChar(v)) bad('text');
    if (real && mm.isComplex(v)) bad('complex');
    return mm.toDouble(v);
  };
  // The place in the row-major data of the value k of A(:), from 0.
  const down = (r, c) => (k) => (k % r) * c + Math.floor(k / r);
  const none = (v) => M().isMat(v) && !M().isChar(v) && !M().numel(v);
  // The text of one row of char or of one string, or null.
  const word = (v) => {
    const mm = M();
    if (mm.isStr(v)) return v.list.length === 1 ? v.list[0] : null;
    return mm.isChar(v) && v.rows <= 1 ? mm.string(v) : null;
  };

  // ----- Counts, shapes and turns -----
  const shapeOf = (v) => (M().isFn(v) ? [1, 1] : M().shape(v));
  const SHAPES = {
    isvector: (r, c) => r === 1 || c === 1, isrow: (r) => r === 1, iscolumn: (r, c) => c === 1,
    isscalar: (r, c) => r === 1 && c === 1, ismatrix: () => true,
  };
  const nnz = (v, bad) => {
    const mm = M();
    const a = numbers(v, bad, { real: false });
    const [re, im] = [mm.values(a), a.imag];
    let n = 0;
    for (let k = 0; k < re.length; k++) if (re[k] !== 0 || (im && im[k] !== 0)) n++;
    return n;
  };
  // flip(A) turns the first dimension that is not 1, as MATLAB.
  const flip = (v, d, bad, moved) => {
    if (M().isFn(v)) bad('fnop');
    const [r, c] = M().shape(v);
    const dim = d === undefined ? (r === 1 ? 2 : 1) : single(d);
    if (dim !== 1 && dim !== 2) bad('dim');
    return moved(v, r, c, dim === 1 ? (i, j) => (r - 1 - i) * c + j : (i, j) => i * c + c - 1 - j);
  };
  // rot90(A, k): k quarter turns, against the clock.
  const rot90 = (v, k, bad, moved) => {
    if (M().isFn(v)) bad('fnop');
    const [r, c] = M().shape(v);
    const n = k === undefined ? 1 : single(k);
    if (!Number.isInteger(n)) bad('integer');
    const turns = ((n % 4) + 4) % 4;
    if (turns === 0) return moved(v, r, c, (i, j) => i * c + j);
    if (turns === 1) return moved(v, c, r, (i, j) => j * c + c - 1 - i);
    if (turns === 2) return moved(v, r, c, (i, j) => (r - 1 - i) * c + c - 1 - j);
    return moved(v, c, r, (i, j) => (r - 1 - j) * c + i);
  };

  // ----- Indexes and groups -----
  const sizePair = (v, bad) => {
    const mm = M();
    const a = numbers(v, bad);
    if (mm.numel(a) !== 2 || !mm.values(a).every((x) => whole(x, 0, mm.MAX))) bad('sizes');
    return Array.from(mm.values(a));
  };
  // The sizes of an array of two dimensions or more, seen with count subscripts: the last one runs over all the dimensions
  // left, and a dimension past the last has size 1, as MATLAB.
  const sizesFor = (v, count, bad) => {
    const mm = M();
    const list = Array.from(mm.values(numbers(v, bad, { text: true })));
    if (list.length < 2 || !mm.isVector(v) || !list.every((x) => whole(x, 0, 2 ** 53))) bad('sizes');
    const kept = list.slice(0, count);
    if (count < list.length) kept[count - 1] = list.slice(count - 1).reduce((p, x) => p * x, 1);
    while (kept.length < count) kept.push(1);
    return kept;
  };
  const sub2ind = ([size, ...subs], bad) => {
    const mm = M();
    const dims = sizesFor(size, subs.length, bad);
    const list = subs.map((v) => numbers(v, bad));
    // One number goes with an array of any size.
    const big = list.find((v) => mm.numel(v) !== 1) || list[0];
    const [r, c] = mm.shape(big);
    if (list.some((v) => mm.numel(v) !== 1 && mm.shape(v).join() !== [r, c].join())) bad('samesize');
    const vals = list.map((v) => mm.values(v));
    vals.forEach((x, d) => { if (!x.every((t) => t >= 1 && t <= dims[d])) bad('subrange', dims.join('×')); });
    const out = new Float64Array(r * c);
    let step = 1;
    vals.forEach((x, d) => {
      for (let k = 0; k < out.length; k++) out[k] += d ? (x[x.length === 1 ? 0 : k] - 1) * step : x[x.length === 1 ? 0 : k];
      step *= dims[d];
    });
    return mm.tidy(new mm.Mat(r, c, out));
  };
  const ind2sub = ([size, I], n, bad) => {
    const mm = M();
    const dims = sizesFor(size, Math.max(n, 1), bad);
    const a = numbers(I, bad);
    // With one output the index comes back as it is, with no look at the size, as MATLAB.
    if (n < 2) return [a];
    const [r, c] = mm.shape(a);
    let left = Float64Array.from(mm.values(a), (t) => t - 1);
    if (!left.every((t) => whole(t, 0, dims.reduce((p, x) => p * x, 1) - 1))) bad('subrange', dims.join('×'));
    return dims.map((d, j) => {
      const now = left;
      left = now.map((t) => Math.floor(t / d));
      return mm.tidy(new mm.Mat(r, c, now.map((t) => (j < dims.length - 1 ? t % d : t) + 1)));
    });
  };
  // accumarray(subs, vals, sz, fun, fill): each row of subs says where its value goes. The values that go to one place are
  // added in order, or given to fun as a column. A place with no values takes fill, 0 without it.
  // fun gets the values in their own class, and the result has the class that fun gives, as MATLAB: accumarray(subs, true,
  // [], @max) is logical, and with 'abc' it is text. A cell from fun gives a cell array. fill then needs the class of the result.
  const accumarray = ([S, V, size, fun, fill], bad, { call, moved }) => {
    const mm = M();
    const subs = numbers(S, bad);
    const custom = fun !== undefined && !none(fun);
    if (custom && !mm.isFn(fun)) bad('accfun');
    if (custom && (mm.isStr(V) || mm.isCell(V) || mm.isStruct(V) || mm.isFn(V))) numbers(V, bad);
    const vals = custom ? V : numbers(V, bad);
    const [n, d] = mm.shape(subs);
    const s = mm.values(subs);
    if (n === 0 || d < 1 || d > 2 || !s.every((x) => whole(x, 1, mm.MAX))) bad('accsubs');
    const count = mm.numel(vals);
    if (count !== 1 && (count !== n || !mm.shape(vals).includes(1))) bad('accvals');
    const top = [1, 1];
    for (let k = 0; k < n; k++) for (let j = 0; j < d; j++) top[j] = Math.max(top[j], s[k * d + j]);
    let [r, c] = top;
    if (size !== undefined && !none(size)) {
      const [m, w] = sizePair(size, bad);
      if (m < r || w < c || (d === 1 && w !== 1)) bad('accsize', `${r}×${c}`);
      [r, c] = [m, w];
    }
    if (r * c > mm.MAX) bad('big', '', mm.MAX);
    const plain = fill === undefined || none(fill);
    const place = (k) => (s[k * d] - 1) * c + (d === 2 ? s[k * d + 1] - 1 : 0);
    if (!custom) {
      if (!plain && !isSingle(fill)) bad('scalar');
      const rest = plain ? 0 : single(fill);
      if (mm.isLogical(fill)) bad('accfill');
      const v = mm.values(vals);
      const value = (k) => (count === 1 ? v[0] : v[k]);
      const out = new Float64Array(r * c);
      const seen = new Uint8Array(r * c);
      for (let k = 0; k < n; k++) { out[place(k)] += value(k); seen[place(k)] = 1; }
      if (rest !== 0) for (let p = 0; p < out.length; p++) if (!seen[p]) out[p] = rest;
      return mm.tidy(new mm.Mat(r, c, out));
    }
    const groups = new Map();
    for (let k = 0; k < n; k++) {
      const p = place(k);
      if (!groups.has(p)) groups.set(p, []);
      groups.get(p).push(count === 1 ? 0 : k);
    }
    const f = call(fun);
    const { kindOf, gather } = A.cell;
    const out = new Array(r * c).fill(null);
    let first = null;
    // The groups in the order of the places of the result, down the columns.
    for (const p of [...groups.keys()].sort((a, b) => (a % c) - (b % c) || a - b)) {
      const ks = groups.get(p);
      const y = f(moved(vals, ks.length, 1, (i) => ks[i]));
      if (mm.isFn(y) || mm.isStr(y) || mm.isStruct(y) || mm.numel(y) !== 1) bad('accfun');
      if (first === null) first = y;
      else if (kindOf(first) !== kindOf(y)) bad('accfun');
      out[p] = y;
    }
    // max and min of letters give the letter here, as MATLAB, where max('abc') alone is its code.
    const letters = mm.isChar(vals) && (fun.name === 'max' || fun.name === 'min');
    const kind = letters ? 'char' : kindOf(first);
    if (!plain && (mm.numel(fill) !== 1 || kindOf(fill) !== kind)) bad('accfill');
    // The value of a place that no row of subs names: fill, or the 0 of the class, or [] in a cell array.
    const rest = !plain ? fill : mm.isTyped(first) ? mm.boxed(first, 1, 1, [typeof first.list[0] === 'bigint' ? 0n : 0])
      : kind === 'cell' ? new mm.Cell(1, 1, [mm.empty()]) : 0;
    return gather(out.map((y) => (y === null ? rest : y)), r, c, kind);
  };

  // ----- Sets -----
  // A side of a set function: { kind, v, r, c }. kind is string, cell, char, logical or double. texts holds the texts of a
  // string or a cell array, row by row, and items the values of its cells.
  const side = (v, bad) => {
    const mm = M();
    if (mm.isFn(v)) bad('fnop');
    if (mm.isStruct(v)) bad('structop');
    const [r, c] = mm.shape(v);
    if (mm.isStr(v)) return { kind: 'string', r, c, texts: v.list };
    if (mm.isCell(v)) {
      if (!v.list.every((x) => mm.isChar(x) && x.rows <= 1)) bad('celltext');
      return { kind: 'cell', r, c, texts: v.list.map((x) => mm.string(x)), items: v.list };
    }
    return { kind: mm.isChar(v) ? 'char' : mm.isLogical(v) ? 'logical' : 'double', r, c, v, d: mm.values(v), im: mm.isComplex(v) ? v.imag : null };
  };
  // A row of letters beside strings or cells is one text.
  const asText = (s, bad) => {
    if (s.texts) return s;
    if (s.kind !== 'char') bad('setkind');
    if (s.r > 1) bad('textrow');
    return { kind: 'text', r: 1, c: 1, texts: [M().string(s.v)], items: [s.v] };
  };
  const sides = (a, b, bad, strict, first = false) => {
    let [x, y] = [side(a, bad), side(b, bad)];
    if (x.texts || y.texts) [x, y] = [asText(x, bad), asText(y, bad)];
    // Logical values beside numbers are numbers, as MATLAB, and setdiff keeps the class of its first value.
    else if (strict && x.kind !== y.kind) {
      if (x.kind === 'char' || y.kind === 'char') bad('setkind');
      if (!first) [x, y] = [{ ...x, kind: 'double' }, { ...y, kind: 'double' }];
    }
    return [x, y];
  };
  // The units of a side: its values down the columns, or its rows. Each has a key, equal for equal units, or null for one
  // that equals nothing (NaN and <missing>).
  const unitsOf = (s, rows) => {
    const at = down(s.r, s.c);
    const key = (p) => {
      if (s.texts) return s.texts[p];
      const [re, im] = [s.d[p], s.im ? s.im[p] : 0];
      return re !== re || im !== im ? null : `${re === 0 ? 0 : re},${im === 0 ? 0 : im}`;
    };
    if (!rows) return Array.from({ length: s.r * s.c }, (_, k) => key(at(k)));
    return Array.from({ length: s.r }, (_, i) => {
      const parts = Array.from({ length: s.c }, (_, j) => key(i * s.c + j));
      return parts.includes(null) ? null : parts.join('|');
    });
  };
  // The first place of each key.
  const firsts = (keys) => {
    const map = new Map();
    keys.forEach((k, i) => { if (k !== null && !map.has(k)) map.set(k, i); });
    return map;
  };
  const setOptions = (list, bad, allowed) => {
    const got = {};
    for (const v of list) {
      const w = word(v);
      const group = w === 'rows' ? 'rows' : w === 'stable' || w === 'sorted' ? 'order' : null;
      if (!group || !allowed.includes(group) || got[group]) bad('setopt');
      got[group] = w;
    }
    return { rows: got.rows === 'rows', stable: got.order === 'stable' };
  };
  const rowsFit = (x, y, rows, bad) => {
    if (rows && x.texts) bad('setrows');
    if (rows && x.c !== y.c) bad('setrows');
  };
  const ismember = (args, bad) => {
    const mm = M();
    const { rows } = setOptions(args.slice(2), bad, ['rows']);
    const [x, y] = sides(args[0], args[1], bad, false);
    rowsFit(x, y, rows, bad);
    const where = firsts(unitsOf(y, rows));
    const found = unitsOf(x, rows).map((k) => (k !== null && where.has(k) ? where.get(k) + 1 : 0));
    const [r, c] = rows ? [x.r, 1] : [x.r, x.c];
    // From down the columns to row by row.
    const loc = new Float64Array(r * c);
    found.forEach((p, k) => { loc[down(r, c)(k)] = p; });
    const L = mm.tidy(new mm.Mat(r, c, loc));
    return [mm.toLogical(mm.map1((p) => (p ? 1 : 0), L)), L];
  };
  // union, intersect, setdiff and setxor choose places of a and b; unique of data.js puts them in order.
  const setCall = (name, args, bad) => {
    const mm = M();
    const { rows, stable } = setOptions(args.slice(2), bad, ['rows', 'order']);
    const [x, y] = sides(args[0], args[1], bad, true, name === 'setdiff');
    rowsFit(x, y, rows, bad);
    const [kx, ky] = [unitsOf(x, rows), unitsOf(y, rows)];
    const [fx, fy] = [firsts(kx), firsts(ky)];
    // The first of each value of one side that is not in other; one that equals nothing always stays.
    const only = (keys, first, other) => keys.map((_, i) => i).filter((i) => keys[i] === null || (first.get(keys[i]) === i && !other.has(keys[i])));
    const nothing = new Map();
    let [px, py] = [[], []];
    if (name === 'union') [px, py] = [only(kx, fx, nothing), only(ky, fy, fx)];
    else if (name === 'intersect') px = kx.map((_, i) => i).filter((i) => kx[i] !== null && fx.get(kx[i]) === i && fy.has(kx[i]));
    else if (name === 'setdiff') px = only(kx, fx, fy);
    else [px, py] = [only(kx, fx, fy), only(ky, fy, fx)];
    const chosen = [...px.map((u) => [x, u]), ...py.map((u) => [y, u])];
    const n = chosen.length;
    const width = rows ? x.c : 1;
    const at = ([s, u], j) => (rows ? u * s.c + j : down(s.r, s.c)(u));
    const cells = chosen.flatMap((e) => Array.from({ length: width }, (_, j) => [e[0], at(e, j)]));
    const complex = Boolean(x.im || y.im);
    const table = (list, r, c) => {
      if (x.texts) return new mm.Str(r, c, list.map(([s, p]) => s.texts[p]));
      const re = Float64Array.from(list, ([s, p]) => s.d[p]);
      return new mm.Mat(r, c, re, false, false, complex ? Float64Array.from(list, ([s, p]) => (s.im ? s.im[p] : 0)) : null);
    };
    let order = chosen.map((_, i) => i);
    if (!stable && n) order = Array.from(mm.values(A.data.unique(table(cells, n, width), false, { rows })[1]), (i) => i - 1);
    // C is a row when the sides are rows (setdiff looks only at the first), and a column otherwise. A 0 × 0 side is
    // no row, as MATLAB: union([], [2 1]) is a column, and so is intersect([], [1 2]), 0 × 1.
    const shaped = name === 'setdiff' ? [x] : [x, y];
    const [r, c] = rows ? [n, width] : shaped.every((s) => s.r === 1) ? [1, n] : [n, 1];
    const list = order.flatMap((i) => cells.slice(i * width, (i + 1) * width));
    let C;
    if (x.kind === 'string' || y.kind === 'string') C = table(list, r, c);
    else if (x.texts) C = new mm.Cell(r, c, list.map(([s, p]) => s.items[p]));
    else {
      const t = table(list, r, c);
      C = complex ? mm.narrow(t) : mm.tidy(new mm.Mat(r, c, t.data, x.kind === 'char', x.kind === 'logical'));
    }
    const places = (s) => column(order.filter((i) => chosen[i][0] === s).map((i) => chosen[i][1] + 1));
    if (name === 'setdiff') return [C, places(x)];
    if (name === 'intersect') return [C, places(x), column(order.map((i) => fy.get(kx[chosen[i][1]]) + 1))];
    return [C, places(x), places(y)];
  };

  // [B, I] = sortrows(A), sortrows(A, columns) and a direction at the end. A negative column goes down. Equal rows keep their
  // order; NaN goes last, or first going down, as in sort.
  const sortrows = (args, bad, moved) => {
    const mm = M();
    // Texts are ordered by their place among all the texts of the array, <missing> last.
    const ranked = (v) => {
      const list = v.list.map((x) => (mm.isStr(v) ? x : mm.isChar(x) && x.rows <= 1 ? mm.string(x) : bad('celltext')));
      const place = new Map([...new Set(list.filter((s) => s !== null))].sort((s, t) => (s < t ? -1 : s > t ? 1 : 0)).map((s, k) => [s, k]));
      return new mm.Mat(v.rows, v.cols, Float64Array.from(list, (s) => (s === null ? NaN : place.get(s))));
    };
    const a = mm.isStr(args[0]) || mm.isCell(args[0]) ? ranked(args[0]) : numbers(args[0], bad, { text: true });
    const [r, c] = mm.shape(a);
    const f = mm.values(a);
    const rest = args.slice(1);
    let turn = null;
    if (rest.length && (mm.isChar(rest[rest.length - 1]) || mm.isStr(rest[rest.length - 1]))) {
      // The first letters are enough, as in sort.
      const start = (word(rest.pop()) || '').toLowerCase();
      turn = (start && ['ascend', 'descend'].find((full) => full.startsWith(start))) || null;
      if (!turn) bad('sortdir');
    }
    if (rest.length > 1) bad('sortdir');
    let cols = Array.from({ length: c }, (_, j) => j + 1);
    if (rest.length) {
      const w = numbers(rest[0], bad);
      cols = Array.from(mm.values(w));
      // No columns: the rows stay as they are, as MATLAB.
      if ((cols.length && !mm.shape(w).includes(1)) || !cols.every((j) => whole(Math.abs(j), 1, c)) || (turn && cols.some((j) => j < 0))) bad('rowcols', undefined, c);
    }
    const idx = Array.from({ length: r }, (_, i) => i).sort((p, q) => {
      for (const j of cols) {
        const [s, t] = [f[p * c + Math.abs(j) - 1], f[q * c + Math.abs(j) - 1]];
        const d = s !== s || t !== t ? (s !== s) - (t !== t) : s < t ? -1 : s > t ? 1 : 0;
        if (d) return j < 0 || turn === 'descend' ? -d : d;
      }
      return p - q;
    });
    return [moved(args[0], r, c, (i, j) => idx[i] * c + j), column(idx.map((i) => i + 1))];
  };

  // ----- Numbers -----
  // randi(imax, ...) and randi([lo hi], ...): lo + floor((hi - lo + 1) * rand), one draw for each value.
  const randi = (args, bad, tools) => {
    const mm = M();
    const a = numbers(args[0], bad);
    const ends = Array.from(mm.values(a));
    if (ends.length === 1) ends.unshift(1);
    const [lo, hi] = ends;
    if (ends.length !== 2 || !ends.every((x) => whole(x, -(2 ** 52), 2 ** 52)) || lo > hi) bad('randrange');
    for (const v of args.slice(1)) numbers(v, bad);
    const [m, n] = tools.sizes(args.slice(1).map((v) => mm.toDouble(v)));
    // The draws fill the matrix down its columns, as MATLAB.
    const data = new Float64Array(m * n);
    for (let j = 0; j < n; j++) for (let i = 0; i < m; i++) data[i * n + j] = lo + Math.floor((hi - lo + 1) * tools.rand());
    return mm.tidy(new mm.Mat(m, n, data));
  };
  // The rows of a magic square of side n: every row, column and diagonal has the same sum.
  const square = (n) => {
    const cell = (f) => Array.from({ length: n }, (_, i) => Array.from({ length: n }, (_, j) => f(i + 1, j + 1)));
    if (n % 2) {
      const mod = (x) => ((x % n) + n) % n;
      return cell((i, j) => n * mod(i + j - (n + 3) / 2) + mod(i + 2 * j - 2) + 1);
    }
    if (n % 4 === 0) {
      // 1 to n^2 row by row, with the blocks near the diagonals counted from the end.
      const half = (k) => (k % 4 === 2 || k % 4 === 3 ? 1 : 0);
      return cell((i, j) => { const v = (i - 1) * n + j; return half(i) === half(j) ? n * n + 1 - v : v; });
    }
    // Four squares of side p = n / 2, then some columns change places between the top and the bottom half.
    const p = n / 2;
    const quarter = square(p);
    const out = cell((i, j) => quarter[(i - 1) % p][(j - 1) % p] + p * p * (i <= p ? (j <= p ? 0 : 2) : j <= p ? 3 : 1));
    if (n === 2) return out;
    const k = (n - 2) / 4;
    const change = (i, j) => { [out[i][j], out[i + p][j]] = [out[i + p][j], out[i][j]]; };
    for (let i = 0; i < p; i++) {
      for (let j = 0; j < k; j++) change(i, j);
      for (let j = n - k + 1; j < n; j++) change(i, j);
    }
    change(k, 0);
    change(k, k);
    return out;
  };
  const magic = (v, bad) => {
    const mm = M();
    // A side that is not whole loses its fraction, and one below 0 is 0, as MATLAB.
    const n = Math.max(Math.floor(single(v)), 0);
    const most = Math.floor(Math.sqrt(mm.MAX));
    if (!whole(n, 0, most)) bad('magicside', undefined, most);
    return mm.tidy(new mm.Mat(n, n, Float64Array.from(square(n).flat())));
  };
  // The distance from |x| to the next larger double: 2^(e - 52) for the exponent e of x. At realmax it is 2^971 as well, where
  // numpy.spacing gives Inf.
  const bits = new DataView(new ArrayBuffer(8));
  const spacing = (x) => {
    if (!Number.isFinite(x)) return NaN;
    bits.setFloat64(0, Math.abs(x));
    const e = bits.getUint32(0) >>> 20;
    if (e > 52) {
      bits.setUint32(0, (e - 52) << 20);
      bits.setUint32(4, 0);
      return bits.getFloat64(0);
    }
    let d = Number.MIN_VALUE;
    for (let k = 1; k < e; k++) d *= 2;
    return d;
  };

  // tools: moved(v, rows, cols, from) of engine.js, sizes(list) for the last values of randi, rand() and call(fn), a handle as a function of values.
  const run = (name, args, n, bad, tools) => {
    const mm = M();
    if (own(SHAPES, name)) return [flag(SHAPES[name](...shapeOf(args[0])))];
    switch (name) {
      case 'nnz': return [nnz(args[0], bad)];
      // A dimension past 2 has one place, so the values stay.
      case 'flip': return args.length > 1 && whole(mm.isTyped(args[1]) || mm.isBox(args[1]) || mm.isFn(args[1]) ? NaN : single(args[1]), 3, Infinity) ? [args[0]] : [flip(args[0], args[1], bad, tools.moved)];
      case 'rot90': return [rot90(args[0], args[1], bad, tools.moved)];
      case 'sub2ind': return [sub2ind(args, bad)];
      case 'ind2sub': return ind2sub(args, n, bad);
      case 'accumarray': return [accumarray(args, bad, tools)];
      case 'ismember': return ismember(args, bad);
      case 'sortrows': return sortrows(args, bad, tools.moved);
      case 'randi': return [randi(args, bad, tools)];
      case 'magic': return [magic(args[0], bad)];
      case 'eps': return [args.length ? mm.map1(spacing, numbers(args[0], bad)) : 2 ** -52];
      case 'realmax': return [Number.MAX_VALUE];
      case 'realmin': return [2.2250738585072014e-308];
      default: return setCall(name, args, bad);
    }
  };

  A.sets = { FUNCTIONS, OUTPUTS, BARE, run };
})(globalThis.Alisti = globalThis.Alisti || {});
