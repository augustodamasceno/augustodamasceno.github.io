/*
  Alisti Types

  Copyright (c) 2026, Augusto Damasceno.
  All rights reserved.

  SPDX-License-Identifier: BSD-2-Clause
*/
/* Single and integer values (Typed in matrix.js): single, int8 to uint64, cast, typecast, idivide, intmax, intmin, flintmax,
 * isinteger, isfloat and isa, and what the operators and the other functions do with these values.
 * The rules of MATLAB: an integer joins only integers of its own class or one double number. The result keeps the class of the
 * integer, is computed in double, rounded to the nearest whole number with halves away from 0, and held at the limits of
 * the class. NaN becomes 0. With 64 bits the result is exact before it is rounded. A single with a double gives a single.
 * The values of single are those of NumPy's float32: each double goes to single first, and each result is rounded to single.
 * Where the class of a result, or its value, is not clear from MATLAB's documentation, there is an error and not a guess.
 * Needs matrix.js, data.js, arithmetic.js and text.js. Tests: alisti/tests/types.test.js and test_types.py. */
(function (A) {
  'use strict';
  const M = () => A.matrix;
  const { fround } = Math;
  const INTS = ['int8', 'int16', 'int32', 'int64', 'uint8', 'uint16', 'uint32', 'uint64'];
  const KINDS = ['single', ...INTS];
  // [fewest, most] values.
  const FUNCTIONS = { ...Object.fromEntries(KINDS.map((k) => [k, [1, 1]])), cast: [2, 3], typecast: [2, 2], idivide: [2, 3],
    intmax: [0, 2], intmin: [0, 2], flintmax: [0, 2], isinteger: [1, 1], isfloat: [1, 1], isa: [2, 2] };
  // Called with no parentheses as well.
  const BARE = new Set(['intmax', 'intmin', 'flintmax']);
  // Functions that take the name of a class at the end, or 'like' and a value: how many more values than without it.
  const EXTRA = { zeros: 2, ones: 2, eye: 2, eps: 0, realmax: 2, realmin: 2, sum: 1, prod: 1 };
  // Functions that take any kind of value: they get these as they are.
  const PASS = new Set(['iscell', 'isstruct', 'cellfun', 'arrayfun', 'structfun', 'num2cell', 'struct', 'fieldnames', 'isfield', 'rmfield',
    'class', 'isequal', 'ischar', 'isstring', 'iscellstr', 'isnumeric', 'numel', 'length', 'isempty', 'islogical', 'disp', 'sprintf', 'fprintf',
    'string', 'horzcat', 'vertcat', 'cat', 'ndims', 'isvector', 'isrow', 'iscolumn', 'isscalar', 'ismatrix']);
  // Functions that move values: the first is as it is, and the numbers after it become double.
  const MOVES = new Set(['size', 'reshape', 'repmat', 'fliplr', 'flipud', 'circshift', 'flip', 'rot90']);
  // Functions that take these values as double, since only their size or whether they are 0 counts.
  const AS_DOUBLE = new Set(['double', 'char', 'logical', 'not', 'and', 'or', 'xor', 'isnan', 'isinf', 'isfinite', 'any', 'all', 'nnz', 'find', 'isreal',
    'cell', 'rand', 'randn', 'true', 'false', 'NaN', 'nan', 'Inf', 'inf']);
  // Functions of single: the double result, rounded to single.
  const OF_SINGLE = new Set(['sqrt', 'exp', 'expm1', 'log', 'log1p', 'log2', 'log10', 'sin', 'cos', 'tan', 'asin', 'acos', 'atan', 'sinh', 'cosh',
    'tanh', 'asinh', 'acosh', 'atanh', 'atan2', 'hypot', 'mod', 'rem']);
  const ORDERED = new Set(['sort', 'unique', 'cummax', 'cummin']);
  const own = (object, key) => Object.prototype.hasOwnProperty.call(object, key);
  const isBig = (kind) => kind === 'int64' || kind === 'uint64';
  const bitsOf = (kind) => Number(kind.replace(/\D+/, ''));
  // The limits of an integer class, as BigInt for 64 bits and as numbers for the others.
  const LIMITS = Object.fromEntries(INTS.map((kind) => {
    const n = BigInt(bitsOf(kind));
    const ends = kind[0] === 'u' ? [0n, (1n << n) - 1n] : [-(1n << (n - 1n)), (1n << (n - 1n)) - 1n];
    return [kind, isBig(kind) ? ends : ends.map(Number)];
  }));
  const clip = (x, kind) => (x < LIMITS[kind][0] ? LIMITS[kind][0] : x > LIMITS[kind][1] ? LIMITS[kind][1] : x);
  // The nearest whole number, halves away from 0.
  const nearest = (x) => {
    const t = Math.trunc(x);
    return Math.abs(x - t) >= 0.5 ? t + Math.sign(x) : t;
  };
  // A BigInt as the nearest single. A double on the way would round twice: past 53 bits, the bits below the first 40 only
  // count as 0 or not 0.
  const singleOf = (x) => {
    const a = x < 0n ? -x : x;
    const over = a.toString(2).length - 53;
    if (over <= 0) return fround(Number(x));
    const s = BigInt(over + 12);
    const top = a >> s;
    const sticky = (top << s) === a ? top : top | 1n;
    return fround(Number(x < 0n ? -sticky : sticky) * 2 ** Number(s));
  };
  // One value, a number or a BigInt, in a class.
  const one = (x, kind) => {
    if (kind === 'single') return typeof x === 'bigint' ? singleOf(x) : fround(x);
    if (typeof x === 'bigint') {
      const [lo, hi] = LIMITS[kind].map(BigInt);
      const y = x < lo ? lo : x > hi ? hi : x;
      return isBig(kind) ? y : Number(y);
    }
    if (!isBig(kind)) return Number.isNaN(x) ? 0 : clip(nearest(x), kind);
    if (Number.isNaN(x)) return 0n;
    return Number.isFinite(x) ? clip(BigInt(nearest(x)), kind) : LIMITS[kind][x > 0 ? 1 : 0];
  };
  const typed = (rows, cols, kind, items) => new (M().Typed)(rows, cols, kind, M().LISTS[kind].from(items));
  const double = (v) => M().toDouble(v);
  // The values of v row by row, as numbers, or as BigInt for 64 bits.
  const items = (v) => (M().isTyped(v) ? v.list : M().values(double(v)));
  // v, a real array of any class of numbers, letters or logical values, in the class kind.
  const convert = (v, kind) => {
    if (M().isTyped(v) && v.kind === kind) return v;
    return typed(...M().shape(v), kind, Array.from(items(v), (x) => one(x, kind)));
  };
  const isText = (v) => M().isChar(v) || M().isStr(v);
  // Stops at a value that is not a real array of numbers, letters or logical values.
  const numbers = (v, bad) => {
    const mm = M();
    if (mm.isFn(v)) bad('fnop');
    if (mm.isCell(v)) bad('cellop');
    if (mm.isStruct(v)) bad('structop');
    if (mm.isStr(v)) bad('strop');
    if (mm.isComplex(v)) bad('typedcomplex');
    return v;
  };

  // ----- operators -----
  // The class of the result of a and b, at least one of them typed. bad stops with an error.
  const pairOf = (a, b, bad) => {
    const mm = M();
    [a, b].forEach((v) => numbers(v, bad));
    if (mm.isTyped(a) && mm.isTyped(b)) {
      if (a.kind !== b.kind) bad('intmix');
      return a.kind;
    }
    const [t, other] = mm.isTyped(a) ? [a, b] : [b, a];
    if (t.kind !== 'single' && typeof other !== 'number') bad('intmix');
    return t.kind;
  };
  // f on each pair of values, with NumPy broadcasting: { rows, cols, list }.
  const pairs = (f, a, b, bad) => {
    const mm = M();
    const [x, y] = [items(a), items(b)];
    const list = [];
    const out = mm.map2((i, j) => { list.push(f(x[i - 1], y[j - 1])); return 0; }, mm.numbered(a), mm.numbered(b));
    if (out === null) bad('size', mm.shape(a).join('×'), mm.shape(b).join('×'));
    if (out === 'big') bad('big', '', mm.MAX);
    return { shape: mm.shape(out), list };
  };
  // x to a whole power y >= 0, for x whole: exact up to 2^40, and then only its sign and that it is past any limit.
  const power = (x, y) => {
    if (Math.abs(x) <= 1) return y === 0 ? 1 : x === -1 && y % 2 === 0 ? 1 : x;
    let p = 1;
    for (let k = 0; k < y; k++) {
      p *= x;
      if (Math.abs(p) > 2 ** 40) return x < 0 && y % 2 === 1 ? -Infinity : Infinity;
    }
    return p;
  };
  // A finite number as a fraction n / d of BigInt.
  const fraction = (x) => {
    if (typeof x === 'bigint') return [x, 1n];
    let e = 0n;
    let m = x;
    for (; !Number.isInteger(m); m *= 2) e += 1n;
    return [BigInt(m), 1n << e];
  };
  // n / d to the nearest whole number, halves away from 0.
  const quotient = (n, d) => {
    const [p, q] = d < 0n ? [-n, -d] : [n, d];
    const r = (2n * (p < 0n ? -p : p) + q) / (2n * q);
    return p < 0n ? -r : r;
  };
  // x op y for 64 bits, exact and then rounded. One of them may be a double.
  const exactly = (op, x, y, bad) => {
    const f = A.arithmetic[op];
    if ([x, y].some((v) => typeof v === 'number' && !Number.isFinite(v)) || (op === 'div' && Number(y) === 0)) return f(Number(x), Number(y));
    if (op === 'pow') {
      if (![x, y].every((v) => typeof v === 'bigint' || Number.isInteger(v)) || y < 0) bad('typed');
      const [p, q] = [BigInt(x), BigInt(y)];
      if (p >= -1n && p <= 1n) return q === 0n ? 1n : p === -1n && q % 2n === 0n ? 1n : p;
      return q > 64n ? (p < 0n && q % 2n === 1n ? -Infinity : Infinity) : p ** q;
    }
    const [[an, ad], [bn, bd]] = [fraction(x), fraction(y)];
    if (op === 'mul') return quotient(an * bn, ad * bd);
    if (op === 'div') return quotient(an * bd, ad * bn);
    return quotient(op === 'add' ? an * bd + bn * ad : an * bd - bn * ad, ad * bd);
  };
  // a op b value by value, op one of add, sub, mul, div and pow.
  const binary = (op, a, b, bad) => {
    const kind = pairOf(a, b, bad);
    const g = A.arithmetic[op];
    const root = (x, y) => op === 'pow' && x < 0 && Number.isFinite(y) && !Number.isInteger(y);
    // An integer class takes whole powers from 0 up, as MATLAB: 2 ^ -1 is 0.5, which no integer class holds.
    // Inf is taken too, and gives the end of the class. NaN and -Inf are not.
    const whole = (y) => { const t = Number(y); if (op === 'pow' && t !== Infinity && !(Number.isInteger(t) && t >= 0)) bad('intpower'); };
    let f;
    if (isBig(kind)) f = (x, y) => { whole(y); return exactly(op, x, y, bad); };
    else if (kind === 'single') {
      f = (x, y) => {
        if (root(x, fround(y))) bad('typedcomplex');
        return g(fround(x), fround(y));
      };
    } else {
      f = (x, y) => {
        whole(y);
        return op === 'pow' && Number.isInteger(x) && Number.isInteger(y) && y >= 0 ? power(x, y) : g(x, y);
      };
    }
    const { shape, list } = pairs(f, a, b, bad);
    return typed(...shape, kind, list.map((x) => one(x, kind)));
  };
  // The operators + - * / \ ^ and those with a dot. * / \ and ^ of two arrays: only the product of single values.
  const NAMES = { '+': 'add', '-': 'sub', '*': 'mul', '/': 'div', '^': 'pow', '.*': 'mul', './': 'div', '.^': 'pow' };
  const operate = (op, a, b, bad) => {
    const mm = M();
    const kind = pairOf(a, b, bad);
    const [p, q] = [mm.numel(a) === 1, mm.numel(b) === 1];
    if (op === '*' && !p && !q) {
      if (kind !== 'single') bad('intmatmul');
      const matrix = (v) => { const d = double(convert(v, kind)); return mm.isMat(d) ? d : new mm.Mat(1, 1, Float64Array.of(d)); };
      const out = mm.matmul(matrix(a), matrix(b));
      if (out === null) bad('inner', mm.shape(a).join('×'), mm.shape(b).join('×'));
      if (out === 'big') bad('big', '', mm.MAX);
      return convert(out, kind);
    }
    if (op === '\\') return p ? binary('div', b, a, bad) : bad('typed');
    if ((op === '/' && !q) || (op === '^' && !(p && q))) bad('typed');
    return binary(NAMES[op], a, b, bad);
  };
  const negate = (v) => {
    const { kind } = v;
    return typed(v.rows, v.cols, kind, Array.from(v.list, (x) => (kind === 'single' ? -x : one(-x, kind))));
  };
  // Comparisons by value: a number and a BigInt compare exactly.
  /* eslint-disable eqeqeq */
  const COMPARE = {
    '==': (x, y) => x == y, '~=': (x, y) => x != y, '<': (x, y) => x < y, '<=': (x, y) => x <= y, '>': (x, y) => x > y, '>=': (x, y) => x >= y,
  };
  /* eslint-enable eqeqeq */
  // One comparison. With a single on one side only, the other side may be read as it is or rounded to single first. When
  // these two do not agree, as in single(0.1) == 0.1, there is an error.
  const comparer = (op, a, b, bad) => {
    const f = COMPARE[op];
    const single = [a, b].map((v) => M().isTyped(v) && v.kind === 'single');
    if (single[0] === single[1]) return f;
    return (x, y) => {
      const out = f(x, y);
      if (out !== (single[0] ? f(x, one(y, 'single')) : f(one(x, 'single'), y))) bad('singlecmp');
      return out;
    };
  };
  const compare = (op, a, b, bad) => {
    [a, b].forEach((v) => numbers(v, bad));
    const { shape, list } = pairs(comparer(op, a, b, bad), a, b, bad);
    return new (M().Mat)(...shape, Float64Array.from(list, Number), false, true);
  };
  // isequal of two arrays of the same size, one of them typed.
  const same = (a, b, bad) => {
    if (M().isComplex(a) || M().isComplex(b)) return bad('typedcomplex');
    const [x, y] = [items(a), items(b)];
    const f = comparer('==', a, b, bad);
    return Array.from(x).every((v, k) => f(v, y[k]));
  };
  // The class of [a b; c d]: the first integer class, or single. With letters in it the result is text.
  const joinKind = (list) => {
    const kinds = list.filter(M().isTyped).map((v) => v.kind);
    return kinds.find((k) => k !== 'single') || kinds[0];
  };
  // a:s:b with a typed value in it. Every value must be whole, and inside the class.
  const colon = (parts, bad) => {
    const mm = M();
    parts.forEach((v) => numbers(v, bad));
    if (parts.some(mm.isChar)) bad('text');
    const list = parts.map((v) => (mm.isLogical(v) ? double(v) : v));
    if (list.some((v) => mm.numel(v) !== 1)) bad('scalar');
    const kinds = new Set(list.filter(mm.isTyped).map((v) => v.kind));
    if (kinds.size > 1) bad('intmix');
    const [kind] = kinds;
    const all = list.map((v) => items(v)[0]);
    if (all.some((x) => typeof x === 'number' && !Number.isInteger(x))) bad(kind === 'single' ? 'typed' : 'integer');
    const [a, s, b] = (all.length === 3 ? all : [all[0], 1, all[1]]).map(BigInt);
    const inside = (x) => (kind === 'single' ? x >= -16777216n && x <= 16777216n : BigInt(one(x, kind)) === x);
    if (!inside(a) || !inside(b)) bad('intrange');
    const n = s === 0n || (s > 0n ? b < a : b > a) ? 0n : (b - a) / s + 1n;
    if (n > BigInt(mm.MAX)) bad('big', '', mm.MAX);
    return typed(1, Number(n), kind, Array.from({ length: Number(n) }, (_, i) => one(a + BigInt(i) * s, kind)));
  };
  // The value v for x(k) = v, in the class of x, or old itself in the class it takes: [old, v]. The class of x stays, as
  // MATLAB's. x = [] and a single put in an array of double are not clear, and give an error.
  const forAssign = (old, rhs, bad) => {
    const mm = M();
    if (old === null) return [typed(0, 0, rhs.kind, []), rhs];
    numbers(rhs, bad);
    numbers(old, bad);
    if (mm.isTyped(old)) return [old, convert(rhs, old.kind)];
    if (mm.isChar(old) || mm.isLogical(old) || !mm.numel(old) || rhs.kind === 'single') bad('typedassign');
    return [old, double(rhs)];
  };

  // ----- functions -----
  // The word of a value, or null.
  const wordOf = (v) => A.cell.wordOf(v);
  // The class asked for by the end of a call, the name of a class or 'like' and a value: { args, kind }, kind null when there is none.
  const asked = (args, bad, allowed) => {
    const mm = M();
    const n = args.length;
    let kind = null;
    let rest = args;
    if (n > 1 && isText(args[n - 2]) && String(wordOf(args[n - 2])).toLowerCase() === 'like') {
      const v = args[n - 1];
      if (mm.isComplex(v)) bad('typedcomplex');
      kind = mm.isTyped(v) ? v.kind : typeof v === 'number' || (mm.isMat(v) && !v.char && !v.logical) ? 'double' : null;
      rest = args.slice(0, -2);
      if (!allowed.includes(kind)) bad('classname');
    } else if (n && isText(args[n - 1])) {
      kind = wordOf(args[n - 1]);
      rest = args.slice(0, -1);
      if (!allowed.includes(kind)) bad('classname');
    }
    if (rest.some(isText)) bad('classname');
    return { args: rest, kind };
  };
  const NUMERIC = ['double', ...KINDS];
  const inClass = (v, kind) => (kind === null || kind === 'double' ? v : convert(v, kind));
  // zeros, ones, eye, eps, realmax and realmin with a class, and sum and prod with 'native', 'double' or 'default'.
  const classed = (name, list, ctx) => {
    const mm = M();
    const { bad, call } = ctx;
    if (name === 'sum' || name === 'prod') {
      let args = list;
      let out = 'default';
      if (list.length > 1 && isText(list[list.length - 1])) {
        out = wordOf(list[list.length - 1]);
        if (!['default', 'double', 'native'].includes(out)) bad('outtype');
        args = list.slice(0, -1);
      }
      if (args.length > 2) ctx.arity();
      const [a, d] = args;
      const rest = args.slice(1).map(double);
      if (!mm.isTyped(a)) {
        if (mm.isMat(a) && (a.char || a.logical) && out === 'native') bad('typed');
        return { args: [a, ...rest] };
      }
      if (out === 'double' || (out === 'default' && a.kind !== 'single')) return { args: [double(a), ...rest] };
      return { outs: [reduced(name, a, d === undefined ? null : double(d), bad)] };
    }
    const { args, kind } = asked(list, bad, name === 'eps' || name.startsWith('real') ? ['double', 'single'] : NUMERIC);
    if (args.length > (name === 'eps' ? 1 : name.startsWith('real') ? 0 : 2)) ctx.arity();
    if (name === 'realmax' || name === 'realmin') {
      if (kind !== 'single') return { args };
      return { outs: [typed(1, 1, 'single', [name === 'realmax' ? 2 ** 128 - 2 ** 104 : 2 ** -126])] };
    }
    if (name === 'eps') {
      if (kind !== null && args.length) ctx.arity();
      if (kind !== null) return { outs: [kind === 'single' ? typed(1, 1, 'single', [2 ** -23]) : 2 ** -52] };
      const [x] = args;
      if (x.kind !== 'single') bad('typed');
      // The distance to the next larger single: 2^(e - 23) for the exponent e of |x|.
      const gap = (v) => (Number.isFinite(v) ? Math.max(2 ** -149, 2 ** (expOf(Math.abs(v)) - 23)) : NaN);
      return { outs: [typed(x.rows, x.cols, 'single', Array.from(x.list, gap))] };
    }
    return { outs: [inClass(call(name, args.map((v) => (mm.isTyped(v) ? double(v) : v)), 1)[0], kind)] };
  };
  // The exponent e of 2^e <= x < 2^(e + 1), for a single x, read from its bits.
  const view = new DataView(new ArrayBuffer(4));
  const expOf = (x) => {
    view.setFloat32(0, x);
    return Math.max(view.getUint32(0) >>> 23, 1) - 127;
  };
  // The lanes of v along dim (null: the first size that is not 1, and all of a 0×0 array).
  const lanesOf = (v, d, bad) => {
    if (d !== null && d !== 1 && d !== 2) bad('dim');
    if (d === null && v.rows === 0 && v.cols === 0) return { dim: 1, count: 1, len: 0, at: () => 0 };
    const dim = d === null ? A.data.firstDim(v) : d;
    return dim === 1 ? { dim, count: v.cols, len: v.rows, at: (l, k) => k * v.cols + l } : { dim, count: v.rows, len: v.cols, at: (l, k) => l * v.cols + k };
  };
  // Pairwise summation in single, with the steps of pairwise in data.js, as NumPy's FLOAT_pairwise_sum.
  const pairwise = (d, s, n) => {
    let res = 0;
    if (n < 8) {
      for (let i = 0; i < n; i++) res = fround(res + d[s + i]);
      return res;
    }
    if (n <= 128) {
      const r = Array.from({ length: 8 }, (_, j) => d[s + j]);
      let i = 8;
      for (; i < n - (n % 8); i += 8) for (let j = 0; j < 8; j++) r[j] = fround(r[j] + d[s + i + j]);
      const add = (x, y) => fround(x + y);
      res = add(add(add(r[0], r[1]), add(r[2], r[3])), add(add(r[4], r[5]), add(r[6], r[7])));
      for (; i < n; i++) res = fround(res + d[s + i]);
      return res;
    }
    let half = Math.floor(n / 2);
    half -= half % 8;
    return fround(pairwise(d, s, half) + pairwise(d, s + half, n - half));
  };
  // One step of a sum or a product in the class of v, held at its limits.
  const stepOf = (name, kind) => {
    const f = name.endsWith('sum') ? (x, y) => x + y : (x, y) => x * y;
    return kind === 'single' ? (x, y) => fround(f(x, y)) : (x, y) => clip(f(x, y), kind);
  };
  // sum, prod and mean of each lane in the class of v. An integer goes value by value and stops at the limits on the way.
  const reduced = (name, v, d, bad) => {
    const { dim, count, len, at } = lanesOf(v, d, bad);
    const f = stepOf(name === 'mean' ? 'sum' : name, v.kind);
    const [zero, unit] = isBig(v.kind) ? [0n, 1n] : [0, 1];
    // In one run in memory, NumPy adds pairwise; across the rows, in order.
    const run = v.kind === 'single' && name !== 'prod' && (dim === 2 || v.cols === 1);
    const list = Array.from({ length: count }, (_, l) => {
      let r = name === 'prod' ? unit : zero;
      if (run && len) r = fround(0 + pairwise(v.list, at(l, 0), len));
      else for (let k = 0; k < len; k++) r = f(r, v.list[at(l, k)]);
      return name === 'mean' ? fround(r / len) : r;
    });
    return typed(dim === 1 ? 1 : count, dim === 1 ? count : 1, v.kind, list);
  };
  const running = (name, v, d, bad) => {
    if (!v.list.length) { lanesOf(v, d, bad); return v; }
    const { count, len, at } = lanesOf(v, d, bad);
    const f = stepOf(name, v.kind);
    const out = v.list.slice();
    for (let l = 0; l < count; l++) for (let k = 1; k < len; k++) out[at(l, k)] = f(out[at(l, k - 1)], v.list[at(l, k)]);
    return new (M().Typed)(v.rows, v.cols, v.kind, out);
  };
  // Doubles in the same order as the values of each v, and the way back. 64 bits do not fit in a double: there each value
  // gives its place among all values, from 1.
  const keyed = (list, kind) => {
    const mm = M();
    if (!isBig(kind)) return { keys: list.map(double), back: (out) => convert(out, kind) };
    const sorted = [...new Set(list.flatMap((v) => Array.from(v.list)))].sort((x, y) => (x < y ? -1 : x > y ? 1 : 0));
    const at = new Map(sorted.map((x, k) => [x, k + 1]));
    return {
      keys: list.map((v) => mm.tidy(new mm.Mat(v.rows, v.cols, Float64Array.from(v.list, (x) => at.get(x))))),
      back: (out) => typed(...mm.shape(out), kind, Array.from(mm.values(out), (k) => sorted[k - 1])),
    };
  };
  // The one double of a pair as a value of an integer class. It must be whole and inside the limits.
  const fitting = (v, kind, bad) => {
    if (M().isTyped(v)) return v;
    const x = one(v, kind);
    if (Number(x) !== v) bad('intrange');
    return typed(1, 1, kind, [x]);
  };
  const paired = (f, a, b, kind, bad) => {
    const { shape, list } = pairs(f, a, b, bad);
    return typed(...shape, kind, list);
  };
  // mod and rem of integers. The remainder of a division by 0 is not clear for rem.
  const remainder = (name, a, b, bad) => {
    const kind = pairOf(a, b, bad);
    const [x, y] = [a, b].map((v) => fitting(v, kind, bad));
    return paired((p, q) => {
      if (Number(q) === 0) return name === 'mod' ? p : bad('remzero');
      const r = p % q;
      return name === 'mod' && Number(r) !== 0 && (r < 0) !== (q < 0) ? r + q : r === 0 ? 0 : r;
    }, x, y, kind, bad);
  };
  // bitand, bitor and bitxor on two's complement bits, and bitshift: to the left the bits past the class are lost.
  const bits = (name, a, b, bad) => {
    const put = (x, kind) => { const n = bitsOf(kind); const y = kind[0] === 'u' ? BigInt.asUintN(n, x) : BigInt.asIntN(n, x); return isBig(kind) ? y : Number(y); };
    if (name === 'bitshift') {
      if (!M().isTyped(a)) return null;
      if (a.kind === 'single') bad('typed');
      const { kind } = a;
      const k = double(numbers(b, bad));
      if (!Array.from(M().values(k)).every(Number.isInteger)) bad('integer');
      return paired((x, s) => {
        const by = BigInt(Math.max(-64, Math.min(64, s)));
        const out = by < 0n ? BigInt(x) >> -by : BigInt(x) << by;
        // A signed value that leaves its class to the left: the sign bit is not clear.
        if (kind[0] !== 'u' && by > 0n && BigInt(one(out, kind)) !== out) bad('intrange');
        return put(out, kind);
      }, a, k, kind, bad);
    }
    const kind = pairOf(a, b, bad);
    if (kind === 'single') bad('typed');
    const [x, y] = [a, b].map((v) => fitting(v, kind, bad));
    const f = { bitand: (p, q) => p & q, bitor: (p, q) => p | q, bitxor: (p, q) => p ^ q }[name];
    return paired((p, q) => put(f(BigInt(p), BigInt(q)), kind), x, y, kind, bad);
  };
  // idivide(a, b, how): a / b rounded by how, 'fix' when there is none.
  const idivide = (args, bad) => {
    const mm = M();
    const [a, b] = args;
    const how = args.length > 2 ? wordOf(args[2]) : 'fix';
    if (!['fix', 'round', 'floor', 'ceil'].includes(how)) bad('idivideopt');
    if (![a, b].some((v) => mm.isTyped(v) && v.kind !== 'single')) {
      [a, b].forEach((v) => numbers(v, bad));
      bad('idivide');
    }
    const kind = pairOf(a, b, bad);
    // MATLAB takes no double beside 64 bits here.
    if (isBig(kind) && !(mm.isTyped(a) && mm.isTyped(b))) bad('intmix');
    const [x, y] = [a, b].map((v) => fitting(v, kind, bad));
    return paired((p, q) => {
      const [n, d] = [BigInt(p), BigInt(q)];
      if (d === 0n) return one(n === 0n ? NaN : n > 0n ? Infinity : -Infinity, kind);
      if (how === 'round') return one(quotient(n, d), kind);
      const t = n / d;
      const off = t * d !== n;
      const below = off && (n < 0n) !== (d < 0n);
      return one(how === 'floor' && below ? t - 1n : how === 'ceil' && off && !below ? t + 1n : t, kind);
    }, x, y, kind, bad);
  };
  // A whole number typed in int64( ) or uint64( ), alone or after a minus sign, keeps every digit in MATLAB, where a double
  // would round it past 2^53. node: the argument in the tree of syntax.js. Returns the value, or null for anything else.
  const typedWhole = (kind, node) => {
    const minus = node.type === 'neg' && !node.paren;
    const num = minus ? node.arg : node;
    if (num.type !== 'num' || num.imag || num.paren || !/^[0-9]+$/.test(num.text) || Number.isSafeInteger(num.value)) return null;
    const big = BigInt(num.text);
    return typed(1, 1, kind, [one(minus ? -big : big, kind)]);
  };
  // A whole number written in base 16 or 2, as in MATLAB R2026b (tests/matlab_values.json): 0x1F and 0b101 are of the
  // smallest unsigned class that holds the digits written, so 0x00FF is a uint16. A class may follow the digits: u or
  // s and the bits. A signed one reads the digits as two's complement: 0xFFs8 is int8(-1). Returns null when the class
  // does not hold the digits.
  const LITERAL = /^0([xXbB])([0-9A-Fa-f]+)(?:([suSU])(8|16|32|64))?$/;
  const literal = (text) => {
    const [, base, digits, sign, size] = LITERAL.exec(text);
    const hex = base.toLowerCase() === 'x';
    const bits = digits.length * (hex ? 4 : 1);
    const width = size ? Number(size) : [8, 16, 32, 64].find((w) => bits <= w);
    let big = BigInt(`0${hex ? 'x' : 'b'}${digits}`);
    if (!width || big >= 2n ** BigInt(width)) return null;
    const signed = Boolean(sign) && sign.toLowerCase() === 's';
    if (signed && big >= 2n ** BigInt(width - 1)) big -= 2n ** BigInt(width);
    const kind = `${signed ? 'int' : 'uint'}${width}`;
    return typed(1, 1, kind, [one(big, kind)]);
  };
  // typecast(x, kind): the bytes of x, a row or a column, read in another class. The first byte is the lowest, as in memory.
  const typecast = (x, kind, bad) => {
    const mm = M();
    numbers(x, bad);
    if (!NUMERIC.includes(kind)) bad('classname');
    if (mm.isChar(x) || mm.isLogical(x)) bad('typed');
    const [r, c] = mm.shape(x);
    if ((r !== 1 && c !== 1) || !(r * c)) bad('vector');
    const from = mm.isTyped(x) ? x.list : mm.values(x);
    const List = kind === 'double' ? Float64Array : mm.LISTS[kind];
    const bytes = from.length * from.BYTES_PER_ELEMENT;
    if (bytes % List.BYTES_PER_ELEMENT) bad('typecast');
    const list = new List(from.slice().buffer);
    const size = c === 1 && r > 1 ? [list.length, 1] : [1, list.length];
    return kind === 'double' ? mm.tidy(new mm.Mat(...size, list)) : new mm.Typed(...size, kind, list);
  };
  // The groups of classes that isa takes, beside the name of one class.
  const GROUPS = { integer: INTS, float: ['double', 'single'], numeric: NUMERIC };
  const flag = (yes) => M().toLogical(yes ? 1 : 0);
  // The functions of this file.
  const mine = (name, args, ctx) => {
    const mm = M();
    const { bad, call } = ctx;
    const [a] = args;
    const classOf = () => mm.string(call('class', [a], 1)[0]);
    if (KINDS.includes(name)) return convert(numbers(a, bad), name);
    switch (name) {
      case 'isinteger': return flag(mm.isTyped(a) && a.kind !== 'single');
      case 'isfloat': return flag(GROUPS.float.includes(classOf()));
      case 'isa': {
        const w = wordOf(args[1]);
        if (w === null) bad('classname');
        return flag(own(GROUPS, w) ? GROUPS[w].includes(classOf()) : classOf() === w);
      }
      case 'cast': {
        const { args: rest, kind } = asked(args, bad, NUMERIC);
        if (kind === null || rest.length !== 1) bad('classname');
        numbers(a, bad);
        return kind === 'double' ? double(a) : convert(a, kind);
      }
      case 'typecast': return typecast(a, wordOf(args[1]), bad);
      case 'idivide': return idivide(args, bad);
      default: {
        const { args: rest, kind } = asked(args, bad, name === 'flintmax' ? GROUPS.float : INTS);
        if (rest.length) bad('classname');
        if (name === 'flintmax') return kind === 'single' ? typed(1, 1, 'single', [2 ** 24]) : 2 ** 53;
        const k = kind || 'int32';
        return typed(1, 1, k, [LIMITS[k][name === 'intmax' ? 1 : 0]]);
      }
    }
  };
  // Does this file look at the call first? For its own functions, for a typed value, and for the name of a class.
  const asks = (name, list) => own(FUNCTIONS, name) || list.some(M().isTyped)
    || (own(EXTRA, name) && list.some((v, i) => isText(v) && (i > 0 || !['sum', 'prod'].includes(name))));
  // Looks at a call: { outs }, its outputs, or { args }, the values that the function itself then takes.
  // ctx: { bad(code, text, count), call(name, args, n), arity() }.
  const run = (name, list, n, ctx) => {
    const mm = M();
    const { bad, call } = ctx;
    if (own(FUNCTIONS, name)) return { outs: [mine(name, list, ctx)] };
    if (PASS.has(name) || own(A.language.FUNCTIONS, name)) return { args: list };
    if (own(EXTRA, name)) {
      list.forEach((v) => (isText(v) ? v : numbers(v, bad)));
      return classed(name, list, ctx);
    }
    const doubles = (vals) => vals.map((v) => (mm.isTyped(v) ? double(v) : v));
    if (MOVES.has(name)) return { args: [list[0], ...doubles(list.slice(1))] };
    if (AS_DOUBLE.has(name)) {
      if (name === 'find' && n > 2) bad('typed');
      return { args: doubles(list) };
    }
    const [a, b] = list;
    const words = ORDERED.has(name) || name === 'mat2str' || name === 'num2str';
    list.forEach((v, i) => { if (!(words && i > 0 && isText(v))) numbers(v, bad); });
    const t = mm.isTyped(a);
    const kind = t ? a.kind : null;
    const count = list.length;
    if (['bitand', 'bitor', 'bitxor', 'bitshift'].includes(name)) {
      const out = bits(name, a, b, bad);
      return out ? { outs: [out] } : { args: doubles(list) };
    }
    if (name === 'max' || name === 'min') {
      if (count === 2) {
        const k = pairOf(a, b, bad);
        const pair = isBig(k) ? [a, b].map((v) => fitting(v, k, bad)) : k === 'single' ? [a, b].map((v) => convert(v, k)) : [a, b];
        const { keys, back } = keyed(pair, k);
        return { outs: [back(call(name, keys, 1)[0])] };
      }
      if (!t) return { args: doubles(list) };
      const { keys, back } = keyed([a], kind);
      const [m, i] = call(name, [keys[0], ...doubles(list.slice(1))], 2);
      return { outs: [back(m), i] };
    }
    if (ORDERED.has(name)) {
      if (!t) return { args: doubles(list) };
      const { keys, back } = keyed([a], kind);
      const most = { sort: 2, unique: 3 }[name] || 1;
      const [first, ...rest] = call(name, [keys[0], ...doubles(list.slice(1))], most);
      return { outs: [back(first), ...rest] };
    }
    if (name === 'mean' && (!t || kind !== 'single')) return { args: doubles(list) };
    if (['cumsum', 'cumprod', 'mean'].includes(name)) {
      if (!t) return { args: doubles(list) };
      const d = count > 1 ? double(b) : null;
      return { outs: [name === 'mean' ? reduced(name, a, d, bad) : running(name, a, d, bad)] };
    }
    if (name === 'diff' && t && !isBig(kind)) {
      if (count > 1 && double(b) !== 1 && mm.numel(b)) bad('typed');
      return { outs: [convert(call(name, doubles(list), 1)[0], kind)] };
    }
    if (count === 1 && ['abs', 'sign', 'round', 'floor', 'ceil', 'fix', 'real', 'conj', 'imag'].includes(name)) {
      if (name === 'imag') return { outs: [typed(a.rows, a.cols, kind, Array.from(a.list, () => one(0, kind)))] };
      if (kind === 'single') return { outs: [convert(call(name, [double(a)], 1)[0], kind)] };
      if (name === 'abs') return { outs: [typed(a.rows, a.cols, kind, Array.from(a.list, (x) => (x < 0 ? one(-x, kind) : x)))] };
      if (name === 'sign') return { outs: [typed(a.rows, a.cols, kind, Array.from(a.list, (x) => one(x > 0 ? 1 : x < 0 ? -1 : 0, kind)))] };
      return { outs: [a] };
    }
    if ((name === 'mod' || name === 'rem') && pairOf(a, b, bad) !== 'single') return { outs: [remainder(name, a, b, bad)] };
    if (OF_SINGLE.has(name) && list.every((v) => !mm.isTyped(v) || v.kind === 'single')) {
      // mod and rem of a single and a double are computed in double and rounded at the end, as MATLAB R2026b shows.
      const mixed = (name === 'mod' || name === 'rem') && !list.every((v) => mm.isTyped(v));
      const doubles = list.map((v) => (mixed ? double(v) : double(convert(v, 'single'))));
      let out = call(name, doubles, 1)[0];
      if (mm.isComplex(out)) bad('typedcomplex');
      if ((name === 'mod' || name === 'rem') && !mixed) {
        // MATLAB's rule of a whole quotient (functions.js), with the quotient and the unit of a single.
        const { whole } = A.functions.remainders;
        const zero = (x, y) => (!whole(x, y, 2 ** -23, fround) ? 1 : name === 'mod' ? (y < 0 ? -0 : 0) : (x < 0 || Object.is(x, -0) ? -0 : 0));
        out = mm.map2((v, z) => (z === 1 ? v : z), out, mm.map2(zero, doubles[0], doubles[1]));
      }
      return { outs: [convert(out, 'single')] };
    }
    if (['num2str', 'int2str', 'mat2str', 'dec2bin', 'dec2hex'].includes(name)) {
      // Past 2^53 a double does not hold every value: there only one number, with no format, has its text.
      const wide = list.some((v) => mm.isTyped(v) && isBig(v.kind) && Array.from(v.list).some((x) => BigInt(Number(x)) !== x || Math.abs(Number(x)) > 2 ** 53));
      if (wide && count === 1 && (name === 'num2str' || name === 'int2str') && a.list.length === 1) return { outs: [mm.text(String(a.list[0]))] };
      if (name === 'mat2str' && t) {
        // 'class' puts the name of the class around the code of the values. A value of int64 or uint64 has all its
        // digits when no precision is given. From 2^53 on, inside a matrix with 'class', it takes the name of its
        // class too, as MATLAB R2026b writes it: uint64([1 uint64(18446744073709551615)]).
        const named = list.slice(1).some(isText);
        const rest = list.slice(1).filter((v) => !isText(v));
        if (list.slice(1).filter(isText).some((v) => String(A.cell.wordOf(v)).toLowerCase() !== 'class') || count - 1 - rest.length > 1) bad('textopt');
        let text;
        if (isBig(kind) && a.list.length) {
          // The digits go through the checks of mat2str. Then each value is written from its exact digits.
          let digits = null;
          if (rest.length) {
            call(name, doubles([a, ...rest]), 1);
            [digits] = doubles(rest);
          }
          // MATLAB's text of a matrix with 'class', digits and a value past 2^53 was not measured.
          if (wide && named && digits !== null && a.list.length > 1) bad('typed');
          const one = (x) => {
            const s = digits === null ? String(x) : wholeG(x, digits);
            return named && a.list.length > 1 && (x >= 2n ** 53n || x <= -(2n ** 53n)) ? `${kind}(${s})` : s;
          };
          const lines = Array.from({ length: a.rows }, (_, i) => Array.from({ length: a.cols }, (__, j) => one(BigInt(a.list[i * a.cols + j]))).join(' '));
          text = a.list.length === 1 ? lines[0] : `[${lines.join(';')}]`;
        } else {
          text = mm.string(call(name, doubles([a, ...rest]), 1)[0]);
        }
        return { outs: [mm.text(named ? `${kind}(${text})` : text)] };
      }
      if (wide) bad('typed');
      return { args: doubles(list) };
    }
    return bad('typed');
  };

  // A whole number of int64 or uint64 as %.{n}g writes it, from its exact digits: all of them when they are n or
  // fewer, else n digits and an exponent, a tie to the even digit. mat2str(intmax('uint64'), 5) is 1.8447e+19.
  const wholeG = (x, n) => {
    const sign = x < 0n ? '-' : '';
    const s = String(x < 0n ? -x : x);
    if (s.length <= n) return sign + s;
    let head = BigInt(s.slice(0, n));
    const tail = s.slice(n);
    const half = '5' + '0'.repeat(tail.length - 1);
    if (tail > half || (tail === half && head % 2n === 1n)) head += 1n;
    let d = String(head);
    const e = s.length - 1 + (d.length > n ? 1 : 0);
    d = d.slice(0, n).replace(/0+$/, '');
    return `${sign}${d[0]}${d.length > 1 ? `.${d.slice(1)}` : ''}e+${String(e).padStart(2, '0')}`;
  };

  // ----- text -----
  // A single as the double of its shortest text: the fewest digits that give the same single.
  const shortest = (x) => {
    if (!Number.isFinite(x)) return x;
    for (let p = 1; p < 9; p++) {
      const y = Number(x.toPrecision(p));
      if (fround(y) === x) return y;
    }
    return Number(x.toPrecision(9));
  };
  // The text of one value for string(x).
  const textOf = (x, kind) => (kind === 'single' ? (Number.isNaN(x) ? null : A.text.num2str(x)) : String(x));

  A.types = { FUNCTIONS, BARE, EXTRA, KINDS, INTS, LIMITS, isBig, convert, numbers, operate, negate, compare, same, joinKind, colon, forAssign, asks, run, shortest, textOf, typedWhole, literal };
})(globalThis.Alisti = globalThis.Alisti || {});
