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
    'class', 'isequal', 'isequaln', 'ischar', 'isstring', 'iscellstr', 'isnumeric', 'numel', 'length', 'isempty', 'islogical', 'disp', 'sprintf', 'fprintf',
    'string', 'horzcat', 'vertcat', 'cat', 'ndims', 'isvector', 'isrow', 'iscolumn', 'isscalar', 'ismatrix', 'ismissing', 'strcmp', 'strcmpi', 'upper',
    'lower']);
  // Functions that move values: the first is as it is, and the numbers after it become double.
  const MOVES = new Set(['size', 'reshape', 'repmat', 'fliplr', 'flipud', 'circshift', 'flip', 'rot90']);
  // Functions that take these values as double, since only their size or whether they are 0 counts.
  const AS_DOUBLE = new Set(['double', 'char', 'logical', 'not', 'and', 'or', 'xor', 'isnan', 'isinf', 'isfinite', 'any', 'all', 'nnz', 'find', 'isreal',
    'cell', 'rand', 'randn', 'true', 'false', 'strings', 'NaN', 'nan', 'Inf', 'inf']);
  // Functions of single: the double result, rounded to single.
  const OF_SINGLE = new Set(['sqrt', 'exp', 'expm1', 'log', 'log1p', 'log2', 'log10', 'sin', 'cos', 'tan', 'asin', 'acos', 'atan', 'sinh', 'cosh',
    'tanh', 'asinh', 'acosh', 'atanh', 'atan2', 'hypot', 'mod', 'rem']);
  const ORDERED = new Set(['sort', 'unique', 'cummax', 'cummin']);
  // What the other functions do with single and integer values, as MATLAB R2026b showed for each one (tests/matlab_values.json).
  // One letter for each value: k, the result takes its class. f, the result is single with a single, and an integer stops with
  // an error. s, as f, and an integer is read as double. d, it is read as double. g, as d, and an integer stops with an error.
  // After a space, one letter for each output, r when there are none: r, the class of the result. d, double. 1 or 2, the class
  // of that value. h, the class of the edges of histcounts. The function works in double, and its result goes to the class at the end.
  const RULES = {
    sind: 'f', cosd: 'f', tand: 'f', deg2rad: 'f', rad2deg: 'f', nthroot: 'ff', gcd: 'kk', lcm: 'kk', gamma: 'f', gammaln: 'f', beta: 'ff',
    erf: 'f', erfc: 'f', erfinv: 'f', factorial: 'k', nchoosek: 'kk', primes: 'k', isprime: 'd d', factor: 'k', perms: 'k',
    randperm: 'dd d', randi: 'dddd d', linspace: 'ffd', logspace: 'ffd', meshgrid: 'dd 12', diag: 'kd', triu: 'kd', tril: 'kd', magic: 'd d',
    sub2ind: 'ddd d', ind2sub: 'dd dd', round: 'fd', diff: 'kdd', trapz: 'ssd', cumtrapz: 'kkd', median: 'kd', mode: 'kd rdr', var: 'sdd', std: 'sdd',
    cov: 'ffd', corrcoef: 'ffd', histcounts: 'dd dhd', accumarray: 'dsddd', quantile: 'ksd', prctile: 'ksd', iqr: 'kd', skewness: 'fdd', kurtosis: 'fdd',
    strfind: 'dd d', strcat: 'd d', strrep: 'kdd', str2double: 'd', zscore: 'fdd', movmean: 'sdd', sortrows: 'kd rd', ismember: 'dd dd', union: 'kk rdd', intersect: 'kk rdd', setdiff: 'kd rd', setxor: 'kk rdd',
    normpdf: 'fff', normcdf: 'fff', norminv: 'fkk', tcdf: 'ff', binopdf: 'sss', poisspdf: 'kf',
    polyval: 'ff', polyfit: 'ffd rr1', polyder: 'ss r2', polyint: 'fk', deconv: 'ss', residue: 'ffd r2d', roots: 'f', gradient: 'kd', interp1: 'fffdd',
    interp2: 'k', spline: 'fff', pchip: 'fff', conv: 'ss', conv2: 'ss', filter: 'sss', dot: 'ffd', cross: 'kkd', kron: 'kk', trace: 's', det: 'f',
    inv: 'f', pinv: 'fd', norm: 'fd', cond: 'fd', rank: 'gd d', eig: 'f', svd: 'f', lu: 'f', qr: 'f', chol: 'f rd', null: 'fd', orth: 'fd', expm: 'f',
    hess: 'f', schur: 'f', sqrtm: 'f', logm: 'f rd', rref: 'fd rd',
    fft: 'sdd', ifft: 'sdd', fft2: 'sdd', ifft2: 'sdd', fftshift: 'kd', ifftshift: 'kd', filtfilt: 'fff', freqz: 'ffdd', xcorr: 'ssd rd', hann: 'd d',
    hamming: 'd d', butter: 'dd d', detrend: 'fd', unwrap: 'fdd', step: 'dd d', impulse: 'dd d', lsim: 'ddd', rlocus: 'dg d2', bode: 'dd d', nyquist: 'dd d', fzero: 'df',
    optimset: 'd d', odeset: 'd d', integral: 'dffg', quadgk: 'dffg', quad: 'dffddf rd', quadl: 'dffddf rd', quadv: 'dffddf rd', del2: 'ff', integral2: 'dffffg', split: 'ddd d', join: 'ddd d', strncmp: 'ddd d', strncmpi: 'ddd d', cell: 'dd', find: 'kd ddr', cat: 'd', ode45: 'dffd', ode23: 'dffd', pad: 'dd', sscanf: 'ddd', extractBefore: 'dd', extractAfter: 'dd', extractBetween: 'ddd',
    gray: 'd d', hot: 'd d', jet: 'd d', cool: 'd d', tf: 'ddd d', ss: 'ddddd d', feedback: 'ddd d', series: 'dd d', parallel: 'dd d', c2d: 'ddd d', evalfr: 'df d',
  };
  // Text read as its codes in these functions, one letter for each value: d, as double. c, the result is text. -, it stays text.
  const LETTERS = {
    nthroot: 'dd', gcd: 'dd', lcm: 'dd', primes: 'd', factor: 'c', real: 'd', imag: 'd', conj: 'd', angle: 'd', complex: 'dd', randperm: 'd',
    linspace: 'ddd', logspace: 'ddd', diag: '-d', triu: '-d', tril: '-d', magic: 'd', sub2ind: 'ddd', ind2sub: 'dd', mean: 'd',
    median: 'c', var: 'd', std: 'd', find: 'd', nnz: 'd', diff: '-d', trapz: 'dd', cumtrapz: 'd', mode: 'c', cov: 'd', corrcoef: 'd', accumarray: '-d', quantile: 'd',
    prctile: 'd', iqr: 'd', skewness: 'd', kurtosis: 'd', normpdf: 'ddd', normcdf: 'ddd', norminv: '-dd', tcdf: 'dd', binopdf: 'ddd', poisspdf: 'dd',
    int2str: 'd', cell: 'dd', logical: 'd', not: 'd', and: 'dd', or: 'dd', xor: 'dd', dec2bin: 'dd', dec2hex: 'dd', polyint: 'd', deconv: 'd',
    residue: 'dd', gradient: 'dd', dot: 'dd', cross: 'dd', kron: 'dd', trace: 'd', fftshift: 'c', ifftshift: 'c', rot90: '-d',
    union: 'cc', intersect: 'cc', setdiff: 'cd', setxor: 'cc', gray: 'd', hot: 'd', jet: 'd', cool: 'd',
  };
  const SETS = new Set(['union', 'intersect', 'setdiff', 'setxor']);
  // Of two values of these functions, an integer goes with its own class or with one double, as with an operator.
  const PAIRED = new Set(['gcd', 'lcm', 'norminv', 'kron']);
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
  // A \ b, A / B, A ^ p and p ^ A with matrices of singles: worked out in double, and each value then goes to single once. The
  // rank of a matrix with more rows than columns goes by the eps of single.
  const solved = (op, a, b, bad) => {
    const mm = M();
    const [x, y] = [a, b].map((v) => double(convert(v, 'single')));
    const mat = (v) => (mm.isMat(v) || mm.isComplex(v) ? v : new mm.Mat(1, 1, Float64Array.of(v)));
    const out = op === '\\' ? A.numeric.mldivide(mat(x), y, bad, false, 2 ** -23) : op === '/' ? A.numeric.mrdivide(x, mat(y), bad, 2 ** -23) : A.linalg.mpower(x, y, bad);
    if (mm.isComplex(out)) bad('typedcomplex');
    return convert(out, 'single');
  };
  // The operators + - * / \ ^ and those with a dot. Of two arrays, integers have only the ones with a dot.
  const NAMES = { '+': 'add', '-': 'sub', '*': 'mul', '/': 'div', '^': 'pow', '.*': 'mul', './': 'div', '.^': 'pow' };
  const operate = (op, left, right, bad) => {
    const mm = M();
    // One letter counts as its code, also beside an integer, as MATLAB.
    const [a, b] = [left, right].map((v) => (mm.isChar(v) && mm.numel(v) === 1 ? mm.toDouble(v) : v));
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
    if (op === '\\') return p ? binary('div', b, a, bad) : kind === 'single' ? solved(op, a, b, bad) : bad('typed');
    if ((op === '/' && !q) || (op === '^' && !(p && q))) return kind === 'single' ? solved(op, a, b, bad) : bad('typed');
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
  // As in MATLAB, a single beside a double keeps its own value: single(0.1) == 0.1 is false.
  const compare = (op, a, b, bad) => {
    [a, b].forEach((v) => numbers(v, bad));
    const { shape, list } = pairs(COMPARE[op], a, b, bad);
    return new (M().Mat)(...shape, Float64Array.from(list, Number), false, true);
  };
  // isequal of two arrays of the same size, one of them typed.
  const same = (a, b, bad, nan = false) => {
    // A complex value beside one of these is equal when its imaginary part is 0 and its real part is equal.
    const flat = (v) => (M().isComplex(v) ? new (M().Mat)(...M().shape(v), v.data) : v);
    if ([a, b].some((v) => M().isComplex(v) && v.imag.some((t) => t !== 0))) return false;
    const [x, y] = [items(flat(a)), items(flat(b))];
    const f = COMPARE['=='];
    // nan: NaN is equal to NaN, for isequaln.
    return Array.from(x).every((v, k) => f(v, y[k]) || (nan && Number.isNaN(v) && Number.isNaN(y[k])));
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
    // In single the end may be a fraction: 1:single(2.5) is [1 2].
    const end = all[all.length - 1];
    if (kind === 'single' && Number.isFinite(end)) all[all.length - 1] = (all.length === 3 ? all[1] : 1) < 0 ? Math.ceil(end) : Math.floor(end);
    if (all.some((x) => typeof x === 'number' && !Number.isInteger(x))) bad(kind === 'single' ? 'typed' : 'integer');
    const [a, s, b] = (all.length === 3 ? all : [all[0], 1, all[1]]).map(BigInt);
    const inside = (x) => (kind === 'single' ? x >= -16777216n && x <= 16777216n : BigInt(one(x, kind)) === x);
    if (!inside(a) || !inside(b)) bad('intrange');
    const n = s === 0n || (s > 0n ? b < a : b > a) ? 0n : (b - a) / s + 1n;
    if (n > BigInt(mm.MAX)) bad('big', '', mm.MAX);
    return typed(1, Number(n), kind, Array.from({ length: Number(n) }, (_, i) => one(a + BigInt(i) * s, kind)));
  };
  // The value v for x(k) = v, in the class of x: [old, v]. The class of x stays, as MATLAB's, x = [] too. A new x takes the
  // class of v.
  const forAssign = (old, rhs, bad) => {
    const mm = M();
    if (old === null) return [typed(0, 0, rhs.kind, []), rhs];
    numbers(rhs, bad);
    numbers(old, bad);
    if (mm.isTyped(old)) return [old, convert(rhs, old.kind)];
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
  // mod and rem of integers. By 0, mod gives the value itself and rem gives 0, as MATLAB.
  const remainder = (name, a, b, bad, call) => {
    const kind = pairOf(a, b, bad);
    // With a double, the remainder is that of the doubles, and it goes to the class at the end: mod(int8(-7), 200) is 127.
    if (!isBig(kind) && !(M().isTyped(a) && M().isTyped(b))) return convert(call(name, [double(a), double(b)], 1)[0], kind);
    const [x, y] = [a, b].map((v) => fitting(v, kind, bad));
    return paired((p, q) => {
      if (Number(q) === 0) return name === 'mod' ? p : p - p;
      const r = p % q;
      return name === 'mod' && Number(r) !== 0 && (r < 0) !== (q < 0) ? r + q : r === 0 ? 0 : r;
    }, x, y, kind, bad);
  };
  // bitand, bitor and bitxor on two's complement bits, and bitshift: to the left the bits past the class are lost.
  const bits = (name, a, b, bad) => {
    const put = (x, kind) => { const n = bitsOf(kind); const y = kind[0] === 'u' ? BigInt.asUintN(n, x) : BigInt.asIntN(n, x); return isBig(kind) ? y : Number(y); };
    if (name === 'bitshift') {
      // As in MATLAB, a single is neither the value nor the count of places of a double.
      if (!M().isTyped(a)) return b.kind === 'single' ? bad('typed') : null;
      if (a.kind === 'single') bad('typed');
      const { kind } = a;
      const k = double(numbers(b, bad));
      if (!Array.from(M().values(k)).every(Number.isInteger)) bad('integer');
      return paired((x, s) => {
        const by = BigInt(Math.max(-64, Math.min(64, s)));
        return put(by < 0n ? BigInt(x) >> -by : BigInt(x) << by, kind);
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
    // With a double, the division is that of the doubles: idivide(int32(7), 2.5) is 2.
    if (!(mm.isTyped(a) && mm.isTyped(b)) && ![a, b].every((v) => mm.isTyped(v) || Number(one(v, kind)) === v)) {
      const cut = { fix: Math.trunc, round: nearest, floor: Math.floor, ceil: Math.ceil }[how];
      return paired((p, q) => one(cut(p / q), kind), a, b, kind, bad);
    }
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
    if ((mm.isChar(x) && mm.numel(x)) || mm.isLogical(x)) bad('typed');
    const [r, c] = mm.shape(x);
    if (!(r * c)) return kind === 'double' ? new mm.Mat(r, c) : typed(r, c, kind, []);
    if (r !== 1 && c !== 1) bad('vector');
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
    if (name === 'single' && mm.isAbsent(a)) return typed(...mm.shape(a), 'single', a.list.map(() => NaN));
    if (KINDS.includes(name)) return convert(numbers(a, bad), name);
    switch (name) {
      case 'isinteger': return flag(mm.isTyped(a) && a.kind !== 'single');
      case 'isfloat': return flag(GROUPS.float.includes(classOf()));
      case 'isa': {
        const w = wordOf(args[1]);
        if (w === null) bad('classname');
        if (mm.isGraphics(a) && w === 'handle') return flag(true);
        return flag(own(GROUPS, w) ? GROUPS[w].includes(classOf()) : classOf() === w);
      }
      case 'cast': {
        // cast(x, 'char') and cast(x, 'logical'), and with 'like' a value of that class.
        const like = args.length === 3 && isText(args[1]) && String(wordOf(args[1])).toLowerCase() === 'like' ? args[2] : null;
        const to = like !== null ? (mm.isChar(like) ? 'char' : mm.isLogical(like) ? 'logical' : null) : args.length === 2 ? wordOf(args[1]) : null;
        if (to === 'char' || to === 'logical') return ctx.call(to, [to === 'char' && mm.isTyped(a) ? double(a) : a], 1)[0];
        const { args: rest, kind } = asked(args.slice(1), bad, NUMERIC);
        if (kind === null || rest.length) bad('classname');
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
  // Is value i of the call text that is read as its codes? 'upper' is a word of normcdf and tcdf. The functions of sets.js
  // read text as text when both values are text.
  const asCodes = (name, list, i) => {
    const mm = M();
    const v = list[i];
    if (!mm.isChar(v) || !own(LETTERS, name) || !'cd'.includes(LETTERS[name][i] || '-')) return false;
    // cumtrapz takes text as x and not as y.
    if (name === 'cumtrapz') return i === 0 && list.length > 1 && !isText(list[1]) && mm.numel(list[1]) !== 1;
    if (SETS.has(name)) return i < 2 && list.length > 1 && [list[1 - i]].every((w) => typeof w === 'number' || mm.isTyped(w) || (mm.isMat(w) && !w.char));
    return !(i && name.endsWith('cdf') && String(wordOf(v)).toLowerCase() === 'upper');
  };
  // The quantiles of integers of 8 and 16 bits go through single before their class, as MATLAB R2026b: a value just below a
  // half becomes the half, and quantile(int16([-32000 5]), 0.3) is -28800.
  const QUANTILES = new Set(['quantile', 'prctile', 'iqr']);
  // Integers one operation at a time, as MATLAB R2026b: each sum, product and half is rounded and held at the limits of the
  // class (binary). A double beside an array of integers must be one number, as with the operators.
  // The values of v at these places, as an array of its class.
  const taken = (v, rows, cols, places) => {
    const from = items(v);
    const list = places.map((k) => from[k]);
    return M().isTyped(v) ? typed(rows, cols, v.kind, list) : M().tidy(new (M().Mat)(rows, cols, Float64Array.from(list)));
  };
  // cross(a, b) with integers: c0 = a1 b2 - a2 b1 and so on. [r, c] is the size of the result, with 3 values along dim.
  const crossed = (a, b, [r, c], dim, bad) => {
    if ([a, b].some(M().isLogical)) bad('intmix');
    const lanes = dim === 1 ? c : r;
    const at = (k, l) => (dim === 1 ? k * c + l : l * c + k);
    const part = (v, k) => taken(v, 1, lanes, Array.from({ length: lanes }, (_, l) => at(k, l)));
    const times = (p, i, q, j) => binary('mul', part(p, i), part(q, j), bad);
    const parts = [[1, 2], [2, 0], [0, 1]].map(([u, v]) => binary('sub', times(a, u, b, v), times(a, v, b, u), bad));
    const list = new Array(r * c);
    parts.forEach((p, k) => p.list.forEach((x, l) => { list[at(k, l)] = x; }));
    return typed(r, c, parts[0].kind, list);
  };
  // The sums of two neighbors of y along dim, y of 2 values or more there: one row for each pair and one column for each lane.
  const neighbors = (y, dim, bad) => {
    const [r, c] = M().shape(y);
    const [len, lanes] = dim === 1 ? [r, c] : [c, r];
    const n = (len - 1) * lanes;
    const from = (first) => taken(y, len - 1, lanes, Array.from({ length: n }, (_, k) => {
      const [i, l] = [first + Math.floor(k / lanes), k % lanes];
      return dim === 1 ? i * c + l : l * c + i;
    }));
    if (M().isTyped(y)) return binary('add', from(0), from(1), bad);
    return n === 1 ? from(0) + from(1) : bad('intmix');
  };
  // cumtrapz(x, y) with integers, x a vector, one spacing or undefined. With a vector, half of each step times the sums is
  // added up. With one spacing the sums are added up first, and then come the spacing and the half.
  const cumulated = (x, y, dim, bad) => {
    const mm = M();
    const sums = neighbors(y, dim, bad);
    const len = mm.shape(y)[dim - 1];
    let all;
    if (x !== undefined && mm.numel(x) > 1) {
      const from = (first) => taken(x, len - 1, 1, Array.from({ length: len - 1 }, (_, k) => first + k));
      const half = mm.isTyped(x) ? binary('div', binary('sub', from(1), from(0), bad), 2, bad)
        : mm.map2((p, q) => (p - q) / 2, from(1), from(0));
      all = running('cumsum', binary('mul', half, sums, bad), 1, bad);
    } else {
      if (x !== undefined && mm.isLogical(x)) bad('intmix');
      all = mm.isTyped(sums) ? running('cumsum', sums, 1, bad) : sums;
      if (x !== undefined) all = binary('mul', x, all, bad);
      all = binary('div', all, 2, bad);
    }
    const [r, c] = mm.shape(y);
    const lanes = dim === 1 ? c : r;
    return typed(r, c, all.kind, Array.from({ length: r * c }, (_, k) => {
      const [i, l] = dim === 1 ? [Math.floor(k / c), k % c] : [k % c, Math.floor(k / c)];
      return i ? all.list[(i - 1) * lanes + l] : one(0, all.kind);
    }));
  };
  // trapz(y) of integers: half of the sum of those sums, as a double. With half false, the sums alone. y can be of doubles.
  const halved = (y, dim, bad, half = true) => {
    const mm = M();
    const [r, c] = mm.shape(y);
    const lanes = dim === 1 ? c : r;
    const total = new Float64Array(lanes);
    if (!mm.numel(y)) total.fill(0);
    else if (mm.isTyped(y)) neighbors(y, dim, bad).list.forEach((x, k) => { total[k % lanes] += Number(x); });
    else {
      const d = mm.values(y);
      const at = (i, l) => (dim === 1 ? i * c + l : l * c + i);
      for (let i = 1; i < mm.shape(y)[dim - 1]; i++) for (let l = 0; l < lanes; l++) total[l] += d[at(i - 1, l)] + d[at(i, l)];
    }
    return mm.tidy(new mm.Mat(dim === 1 ? 1 : lanes, dim === 1 ? lanes : 1, half ? total.map((x) => x / 2) : total));
  };
  // trapz(x, y) with integers. One spacing multiplies the sums as doubles, and the class of the spacing is the class of the
  // result. Two points give one step, which multiplies the sums in their class. With more points MATLAB stops, since the
  // product of a row and a matrix takes no integers.
  const spanned = (x, y, dim, bad) => {
    const mm = M();
    if (mm.isComplex(x) || mm.isComplex(y)) bad('typedcomplex');
    if (mm.numel(x) === 1) {
      if (mm.isTyped(x) && x.kind !== 'single' && mm.isTyped(y) && y.kind === 'single') bad('intmix');
      const sums = halved(y, dim, bad, false);
      if (mm.isTyped(x)) return binary('div', binary('mul', x, sums, bad), 2, bad);
      return mm.map1((v) => (double(x) * v) / 2, sums);
    }
    if (mm.numel(x) !== 2) bad('intmix');
    const [from, to] = [taken(x, 1, 1, [0]), taken(x, 1, 1, [1])];
    const step = mm.isTyped(x) ? binary('sub', to, from, bad) : to - from;
    const sums = mm.isTyped(y) ? neighbors(y, dim, bad) : halved(y, dim, bad, false);
    const out = binary('div', binary('mul', step, sums, bad), 2, bad);
    return typed(dim === 1 ? 1 : out.list.length, dim === 1 ? out.list.length : 1, out.kind, out.list);
  };
  // A call by its letters in RULES and LETTERS: { args } when the class of the result does not change or when the call
  // draws (ctx.draws), else { outs }.
  const ruled = (name, list, n, ctx) => {
    const mm = M();
    const { bad, here } = ctx;
    // The functions of sets take integers and single beside doubles, and not beside text or logical values.
    if (SETS.has(name) || name === 'ismember') {
      const two = list.slice(0, 2);
      if (two.some(mm.isLogical) && two.some((v) => mm.isChar(v) || mm.isTyped(v))) bad('setkind');
      if (two.some(mm.isTyped) && two.some(mm.isChar)) bad('setkind');
      if (two.every(mm.isTyped) && two.length > 1 && two[0].kind !== two[1].kind) bad('intmix');
    }
    let text = false;
    const read = list.map((v, i) => {
      if (!asCodes(name, list, i)) return v;
      if (LETTERS[name][i] === 'c') text = true;
      return double(v);
    });
    const [places, ends = 'r'] = own(RULES, name) ? RULES[name].split(' ') : ['', 'r'];
    const kinds = [];
    // In interp2 the values of the surface give the class, and the two of the grid are of one class, single or double, and so are the two of the points.
    const surface = list.filter((v) => !isText(v)).length > 3 ? 2 : 0;
    if (name === 'interp2') {
      const points = list.filter((v, i) => i !== surface && !isText(v)).map((v) => (mm.isTyped(v) ? v.kind : 'double'));
      if (points.some((k, i) => (k !== 'single' && k !== 'double') || k !== points[i - (i % 2)])) bad('interpclass');
    }
    read.forEach((v, i) => {
      if (!mm.isTyped(v)) return;
      if (!places) bad('typed');
      if (isBig(v.kind) && Array.from(v.list).some((x) => BigInt(Number(x)) !== x || Math.abs(Number(x)) > 2 ** 53)) bad('typed');
      // The second value of trapz(y, dim) is the dimension. The third value of xcorr is a count. The points of 'Waypoints' give
      // their class to the result of integral, and the tolerances do not.
      const how = name === 'trapz' && i === 1 && list.length === 2 && mm.numel(v) === 1 ? 'd'
        : (name === 'integral' || name === 'quadgk') && i > 3 && /^waypoints$/i.test(wordOf(list[i - 1]) || '') ? 'f' : name === 'polyder' && list.length === 1 ? 'f'
        : name === 'xcorr' && i === 1 && mm.numel(v) === 1 ? 'd' : (name === 'var' || name === 'std') && i === 1 && mm.numel(v) > 1 ? 's' : name === 'residue' && i === 2 && mm.numel(v) ? 'f'
          : name === 'interp2' && i !== surface ? 'd' : places[Math.min(i, places.length - 1)];
      const single = v.kind === 'single';
      if (!single && 'fg'.includes(how)) bad('floatonly');
      // nchoosek(v, k) of a list takes the class of the list.
      if (name === 'nchoosek' && i === 1 && mm.numel(read[0]) > 1) return;
      if (how === 'k' || (single && 'fs'.includes(how))) kinds.push(v.kind);
    });
    if (PAIRED.has(name) && kinds.some((k) => k !== 'single')) {
      const vals = read.filter((v) => mm.isTyped(v) || mm.numel(v) !== 1);
      if (vals.some((v) => !mm.isTyped(v)) || new Set(kinds.filter((k) => k !== 'single')).size > 1) bad('intmix');
      // A single or a logical value goes with no integer here.
      if (name !== 'norminv' && (kinds.includes('single') || list.some(mm.isLogical))) bad('intmix');
      const [lo, hi] = LIMITS[kinds.find((k) => k !== 'single')].map(Number);
      if (name === 'gcd' || name === 'lcm') {
        if (list.some(mm.isChar)) bad('intmix');
        if (read.some((v) => typeof v === 'number' && (v < lo || v > hi))) bad('intrange');
      }
    }
    const kind = kinds.find((k) => k !== 'single') || kinds[0] || null;
    if (name === 'var' || name === 'std') {
      if (mm.isTyped(read[0]) && isBig(read[0].kind)) bad('floatonly');
      // Weights are of class double or single, and go with no integers.
      const weights = read.length > 1 && mm.numel(read[1]) && !(mm.numel(read[1]) === 1 && [0, 1].includes(double(read[1])));
      if (weights && read.slice(0, 2).some((v) => mm.isTyped(v) && v.kind !== 'single')) bad('weights');
    }
    const doubles = read.map((v) => (mm.isTyped(v) ? double(v) : v));
    // cumtrapz of an empty double is a double, whatever the class of x.
    if (name === 'cumtrapz' && read.length > 1 && mm.isTyped(read[0]) && !mm.isTyped(read[1]) && !mm.numel(read[1])) return { args: doubles };
    const own2 = (i) => (mm.isTyped(read[i]) ? read[i].kind : null);
    const edges = () => {
      const [x, e] = [own2(0), read.length > 1 && mm.numel(read[1]) > 1 ? own2(1) : null];
      return e && e !== 'single' ? e : e || (x === 'single' ? x : null);
    };
    const classOf = (letter) => ({ r: () => kind, d: () => null, h: edges, 1: () => own2(0), 2: () => own2(read.length > 1 && !isText(read[1]) ? 1 : 0) }[letter]());
    const to = Array.from({ length: Math.max(n, 1) }, (_, k) => classOf(ends[Math.min(k, ends.length - 1)]));
    const put = (v, k) => {
      if (mm.isCell(v)) return new mm.Cell(v.rows, v.cols, v.list.map((x) => put(x, k)));
      // The struct of [p, S] = polyfit has its fields in the class of p, but for df, a count.
      if (name === 'polyfit' && mm.isStruct(v)) return new mm.Struct(v.rows, v.cols, v.fields, v.list.map((record) => record.map((x, i) => (v.fields[i] === 'df' ? x : put(x, k)))));
      if (typeof v !== 'number' && !(mm.isMat(v) && !v.char && !v.logical)) return v;
      if (k === null || (name === 'fzero' && Number.isNaN(v))) return v;
      if (mm.isComplex(v)) bad('typedcomplex');
      if (isBig(k) && Array.from(mm.values(v)).some((x) => Number.isFinite(x) && Math.abs(x) > 2 ** 53)) bad('typed');
      return convert(QUANTILES.has(name) && /^u?int(8|16)$/.test(k) ? convert(v, 'single') : v, k);
    };
    if (name === 'del2' && read.some(mm.isTyped)) return { outs: A.signal.run(name, read, 1, bad).map((v) => put(v, own2(0))) };
    if (name === 'gradient' && read.some(mm.isTyped)) {
      // The class of the values and of the spacing counts at each step of gradient. MATLAB divides an array of integers by an
      // array of doubles when a row or a column has more than 3, and that is an error.
      const [f] = read;
      if (own2(0) && own2(0) !== 'single' && (Math.max(f.rows, f.cols) > 3 || (mm.numel(f) > 1 && read.slice(1).some((v, i) => own2(i + 1) === 'single')))) bad('intmix');
      const outs = A.signal.run(name, read.map((v, i) => (i && own2(i) && own2(i) !== 'single' ? double(v) : v)), Math.max(n, 1), bad);
      return { outs: outs.map((v) => put(v, own2(0))) };
    }
    // The remainder of [q, r] = deconv(b, a) takes b, a double, with the integers of a.
    if (name === 'deconv' && n > 1 && own2(1) && own2(1) !== 'single' && !own2(0)) bad('intmix');
    if (name === 'evalfr' && own2(1) === 'single') {
      const near = (v) => Float64Array.from(v, Math.fround);
      return { outs: here(name, doubles, 1).map((v) => (mm.isComplex(v) ? mm.cplx(v.rows, v.cols, near(mm.values(mm.realOf(v))), near(mm.imagOf(v))) : mm.map1(Math.fround, v))) };
    }
    if (ctx.draws || (!text && to.every((k) => k === null) && !(name === 'trapz' && read.slice(0, 2).some((v) => mm.isTyped(v))))) return { args: doubles };
    const outs = here(name, doubles, Math.max(n, 1));
    const integers = read.some((v) => mm.isTyped(v) && v.kind !== 'single');
    if (integers && name === 'cross') {
      const [r, c] = mm.shape(outs[0]);
      const line = [read[0], read[1]].every((v) => mm.shape(v).includes(1));
      return { outs: [crossed(read[0], read[1], [r, c], read.length > 2 && !line ? double(read[2]) : r === 3 ? 1 : 2, bad)] };
    }
    if (integers && name.endsWith('trapz')) {
      const xy = read.length === 3 || (read.length === 2 && mm.numel(read[1]) !== 1);
      const [x, y, d] = xy ? read : [undefined, ...read];
      const dim = d === undefined ? A.data.firstDim(mm.isMat(y) || mm.isTyped(y) ? y : { rows: 1, cols: 1 }) : double(d);
      if (name === 'trapz' && d === undefined && mm.isTyped(y) && !y.rows && !y.cols) return { outs: [typed(1, 1, y.kind, [one(0, y.kind)])] };
      const len = dim === 1 || dim === 2 ? mm.shape(y)[dim - 1] : 1;
      // With no value in a lane, the spacing times 0 still has the class of the spacing.
      const many = (mm.numel(y) > 1 && len > 1) || (name === 'trapz' && !len && mm.shape(y).some((k) => k) && mm.isTyped(x === undefined ? 0 : x) && mm.numel(x) === 1);
      if (many) return { outs: [name === 'cumtrapz' ? cumulated(x, y, dim, bad) : x === undefined ? halved(y, dim, bad) : spanned(x, y, dim, bad)] };
      if (name === 'trapz' || (!mm.numel(y) && !mm.isTyped(y))) return { outs };
    }
    // iqr of integers: the two quantiles go to the class before the difference.
    if (integers && name === 'iqr') {
      const [lo, hi] = [0.25, 0.75].map((p) => put(here('quantile', [doubles[0], p, ...doubles.slice(1)], 1)[0], kind));
      return { outs: [binary('sub', hi, lo, bad)] };
    }
    // Two values that are one in the class of the result count once, in the order of that class: union(int8(127), 300) is 127.
    if ((name === 'union' || name === 'setxor') && kind !== null) {
      const all = put(outs[0], kind);
      const [once] = here('unique', [all, ...list.slice(2)], 1);
      if (once.list.length !== all.list.length || once.list.some((x, k) => x !== all.list[k])) return n > 1 ? bad('typed') : { outs: [once] };
    }
    return { outs: outs.slice(0, to.length).map((v, k) => (text && !k && kind === null ? mm.toChar(v) : put(v, to[k]))) };
  };
  // Does this file look at the call first? For its own functions, for a typed value, and for the name of a class.
  // The functions of helpers.js take these values themselves.
  const asks = (name, list) => own(A.helpers.FUNCTIONS, name) ? false : own(FUNCTIONS, name) || list.some(M().isTyped) || list.some((v, i) => asCodes(name, list, i))
    || (own(EXTRA, name) && list.some((v, i) => isText(v) && (i > 0 || !['sum', 'prod'].includes(name))));
  // Looks at a call: { outs }, its outputs, or { args }, the values that the function itself then takes.
  // ctx: { bad(code, text, count), call(name, args, n), arity() }.
  const run = (name, list, n, ctx) => {
    const mm = M();
    const { bad, call } = ctx;
    if (own(FUNCTIONS, name)) return { outs: [mine(name, list, ctx)] };
    // accumarray with a function gives it the values in their own class.
    if (name === 'accumarray' && list.length > 3 && mm.isFn(list[3])) return { args: list.map((v, i) => (mm.isTyped(v) && (i === 0 || i === 2) ? double(v) : v)) };
    if (name === 'cat') return { args: [mm.isTyped(list[0]) ? double(list[0]) : list[0], ...list.slice(1)] };
    if (PASS.has(name) || own(A.language.FUNCTIONS, name)) return { args: list };
    if (!list.some(mm.isTyped) && !(own(EXTRA, name) && list.some(isText))) return ruled(name, list, n, ctx);
    if (own(EXTRA, name)) {
      list.forEach((v) => (isText(v) ? v : numbers(v, bad)));
      return classed(name, list, ctx);
    }
    const doubles = (vals) => vals.map((v) => (mm.isTyped(v) ? double(v) : v));
    if (MOVES.has(name)) return { args: [list[0], ...doubles(list.slice(1))] };
    if (AS_DOUBLE.has(name) && !(name === 'find' && n > 2)) return { args: doubles(list) };
    if (own(RULES, name) && name !== 'diff' && !(name === 'round' && list.length === 1)) return ruled(name, list, n, ctx);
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
      // An integer is held at the limits of its class after each difference.
      const rest = doubles(list.slice(1));
      const steps = rest.length && mm.numel(rest[0]) ? rest[0] : 1;
      if (kind === 'single' || !(steps > 1) || (rest.length < 2 && mm.numel(a) === 1)) return ruled(name, list, n, ctx);
      const along = rest.length > 1 ? rest[1] : A.data.firstDim(a);
      let out = a;
      for (let k = 0; k < steps && (k === 0 || out.list.length); k++) out = convert(call(name, [double(out), 1, along], 1)[0], kind);
      return { outs: [out] };
    }
    if (count === 1 && ['abs', 'sign', 'round', 'floor', 'ceil', 'fix', 'real', 'conj', 'imag'].includes(name)) {
      if (name === 'imag') return { outs: [typed(a.rows, a.cols, kind, Array.from(a.list, () => one(0, kind)))] };
      if (kind === 'single') return { outs: [convert(call(name, [double(a)], 1)[0], kind)] };
      if (name === 'abs') return { outs: [typed(a.rows, a.cols, kind, Array.from(a.list, (x) => (x < 0 ? one(-x, kind) : x)))] };
      if (name === 'sign') return { outs: [typed(a.rows, a.cols, kind, Array.from(a.list, (x) => one(x > 0 ? 1 : x < 0 ? -1 : 0, kind)))] };
      return { outs: [a] };
    }
    if ((name === 'mod' || name === 'rem') && pairOf(a, b, bad) !== 'single') return { outs: [remainder(name, a, b, bad, call)] };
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
    return own(RULES, name) ? ruled(name, list, n, ctx) : bad('typed');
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
