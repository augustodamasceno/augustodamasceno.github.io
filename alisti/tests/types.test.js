/*
  Alisti Types Battery

  Copyright (c) 2026, Augusto Damasceno.
  All rights reserved.

  SPDX-License-Identifier: BSD-2-Clause
*/
/* Battery for alisti/src/types.js, and for single and integer values in the operators, the index, the joins and the other
 * functions. Output: types.json. Checked by test_types.py. */
const { evaluate } = Alisti.engine;
const session = (lines, fn = 'session') => {
  const ws = Alisti.workspace.create();
  record(fn, lines, () => lines.map((text) => attempt(() => encodeStatement(text, evaluate(text, ws)))));
};
const CLASSES = Alisti.types.KINDS;
const INTS = Alisti.types.INTS;

// Every kind of value in each place of each function.
const VALUES = ['3', '0', '-1', '2.5', 'NaN', 'Inf', '[]', 'zeros(0, 3)', '[1 2 3]', '[4; 5]', '[1 2; 3 4]', 'true', '[true false]', '2i', "''", "'a'", "'abc'", '"b"', '["a" "b"]', '{1}', "struct('a', 1)", '@sin',
  'int8(3)', 'int8(-7)', 'int8([1 2 3])', 'int8([4; 5])', 'int8([])', 'int8(zeros(0, 3))', 'uint8(3)', 'uint8([1 2 3])', 'int64(5)', 'int64([3 1 2])', "intmax('int64')", "intmin('int64')", "intmax('uint64')", 'single(2.5)', 'single([1.5 2 -3])', 'single([1 2; 3 4])', 'single(NaN)', 'single(-Inf)', 'single([])',
  "'int8'", "'single'", "'double'", "'like'", "'native'", '"uint16"', "'integer'", "'floor'"];
const places = (name, good) => session(VALUES.flatMap((v) => good.map((_, k) => name + '(' + good.map((g, j) => (j === k ? v : g)).join(', ') + ')')));
for (const name of [...CLASSES, 'double', 'char', 'logical', 'isinteger', 'isfloat', 'isnumeric', 'isreal', 'class', 'abs', 'sign', 'round', 'floor', 'ceil', 'fix', 'real', 'imag', 'conj', 'eps', 'intmax', 'flintmax', 'realmax',
  'sum', 'prod', 'mean', 'median', 'cumsum', 'cumprod', 'cummax', 'max', 'min', 'sort', 'unique', 'diff', 'any', 'all', 'find', 'nnz', 'isnan', 'isinf', 'isfinite', 'isempty', 'not', 'size', 'numel', 'length', 'fliplr', 'flipud', 'flip', 'rot90',
  'sqrt', 'exp', 'sin', 'asin', 'num2str', 'int2str', 'mat2str', 'string', 'dec2bin', 'num2cell', 'zeros', 'ones', 'eye', 'isvector', 'isscalar', 'ismatrix', 'islogical', 'ischar', 'det', 'fft', 'primes', 'factorial', 'var', 'strlength', 'cell', 'disp', 'plot', 'title', 'std', 'gamma', 'quantile', 'upper', 'iscell']) places(name, ['int8(5)']);
for (const name of ['mod', 'rem', 'max', 'min', 'bitand', 'bitor', 'bitxor', 'bitshift', 'idivide', 'isequal', 'and', 'xor', 'horzcat', 'vertcat', 'atan2', 'hypot', 'gcd', 'power', 'linspace', 'nchoosek', 'ismember', 'dot', 'strcat', 'plot', 'cross', 'kron']) {
  places(name, ['int8(5)', 'int8(3)']);
  places(name, ['single(5)', '3']);
}
places('cast', ['2.6', "'int8'"]);
places('cast', ['int8(5)', "'like'", 'single(1)']);
places('typecast', ['single(1)', "'uint8'"]);
places('isa', ['int8(5)', "'integer'"]);
places('idivide', ['int8(7)', 'int8(2)', "'round'"]);
places('max', ['int8([3 9 2])', '[]', '2']);
places('sort', ['int8([3 9 2])', '2', "'descend'"]);
places('unique', ['int8([3 9 3])', "'stable'"]);
places('sum', ['int8([100 100])', '2', "'native'"]);
places('prod', ['single([3 9 2])', "'double'"]);
places('zeros', ['2', '3', "'int8'"]);
places('ones', ['1', '3', "'like'", 'int8(1)']);
places('eye', ['2', "'single'"]);
places('intmin', ["'like'", 'int8(1)']);
places('realmin', ["'like'", 'single(1)']);
places('repmat', ['int8([1 2])', 'int8(2)', '1']);
places('reshape', ['int8([1 2 3])', '[]', 'int8(1)']);
places('circshift', ['int8([1 2 3])', 'int8(1)']);
places('sprintf', ["'%d,'", 'int8([1 2])', '3']);
places('num2str', ['int8([1 2])', "'%d,'"]);
places('mat2str', ['int8([1 2])', '5', "'class'"]);
places('diff', ['int8([1 2])', '1', '2']);
places('cumsum', ['int8([100 100])', '2']);
places('mean', ['single([1 2])', '2']);
places('find', ['int8([0 2 3])', 'int8(1)']);
places('strfind', ["'abab'", "'a'"]);
places('interp1', ['[1 2 3]', '[4 5 6]', 'single(1.5)']);
// Phase 61: 'all', 'omitnan', 'includenan', cat, deal, ndims, find(X, n, 'last') and interp1(v, xq).
places('ndims', ['int8(5)']);
places('deal', ['int8(5)']);
places('cat', ['1', 'int8([1 2])', 'single([3 4])']);
places('cat', ['2', "'ab'", '[99 100]']);
places('sum', ['single([1.5 NaN 3])', "'omitnan'"]);
places('sum', ['int8([100 100; 3 4])', "'all'"]);
places('prod', ['single([1.5 NaN 3])', '2', "'omitnan'"]);
places('mean', ['int8([1 5; 3 2])', "'all'"]);
places('mean', ['single([1.5 NaN 3])', "'all'", "'omitnan'"]);
places('median', ['[1 NaN 3]', '2', "'omitnan'"]);
places('var', ['[1 2 4]', '0', "'all'"]);
places('std', ['[1 NaN 4]', '0', '2', "'omitnan'"]);
places('cumsum', ['single([1 NaN 3])', '2', "'omitnan'"]);
places('cumprod', ['int8([1 2 3])', "'omitnan'"]);
places('cummax', ['single([1 NaN 3])', '2', "'includenan'"]);
places('max', ['int8([3 9 2])', '[]', "'all'"]);
places('max', ['single([3 NaN 2])', '[]', '2', "'includenan'"]);
places('min', ['single([3 NaN 2])', '2', "'includenan'"]);
places('min', ['int8([3 9 2])', 'int8(4)', "'omitnan'"]);
places('any', ['int8([0 1; 0 0])', "'all'"]);
places('all', ['single([1 NaN])', "'all'"]);
places('find', ['int8([0 2 3])', '1', "'last'"]);
places('interp1', ['[10 20 30]', '1.5']);
places('interp1', ['[10 20 30]', '1.5', "'nearest'"]);
for (const op of ['+', '-', '*', '/', '\\', '^', '.*', './', '.^', '==', '~=', '<', '<=', '>', '>=', '&', '|', '&&', '||', ':']) {
  for (const x of ['int8(5)', 'single(1.5)', 'uint64(7)', 'int8([1 2 3])', 'single([1 2; 3 4])']) {
    session(VALUES.flatMap((v) => [x + ' ' + op + ' ' + v, v + ' ' + op + ' ' + x]));
  }
}
session(VALUES.flatMap((v) => ['-' + v, '+' + v, '~' + v, v + "'", v + ".'", '[' + v + ', int8(5)]', '[' + v + '; int8(5)]', '[int8(5), ' + v + ']', '[single(5), ' + v + ']', '[' + v + ', uint8(5), int8(-5)]', '{' + v + ', int8(5)}', '1:int8(2):' + v, 'int8(1):' + v, v + ':uint8(5)', 'single(1):' + v]));

// Index and assignment.
for (const x of ['int8([1 2 3])', 'int64([1 2; 3 4])', 'single([1.5; 2.5])', '[1 2 3]', '[]', "'abc'", '[true false]', '{1, 2}', '[1i 2]', '["a" "b"]', "struct('a', 1)"]) {
  session(VALUES.flatMap((v) => ['x = ' + x + ';', 'x(2) = ' + v + ';', 'x', 'x = ' + x + ';', 'x(' + v + ')', 'x(5) = ' + v + ';', 'x', 'y(2) = ' + v + ';', 'y', 'clear y']).filter((t) => t !== 'clear y'));
}
session(['x = int8([1 2; 3 4]);', 'x(:)', 'x(:, 1)', 'x(end, end)', 'x(:, 3) = [9; 300]', 'x(1, :) = []', 'x(x > 3)', 'x(logical([1 0 1]))', 'x(int8(2)) = 7', 'x(uint8([1 2])) = single([1.5 2.5])', 'x(:) = 0', 'x(2, 2) = 5', "x(1) = 'a'", 'x(1) = true', 'x(1) = 2i', 'x(1) = "a"', 'x(1) = {1}', 'x(3) = int16(500)', 'x(:, :) = []',
  'u = uint64([1 2 3]);', "u(2) = intmax('uint64')", 'u(1) = -5', "u(2) - 1 == intmax('uint64') - 1", "u(2) == intmax('int64')", 's.a = int8(5);', 's.a(3) = 2;', 's.a', 's.b.c = single(1) / 3;', 's.b.c', 'c = {};', 'c{2} = uint8(200);', 'c{2} + 100', 'c{2}(3) = 7;', 'c{2}', 'n = int8(100);', 'n = n + n', 'n = n / 3', '[a, b] = size(int8([1 2 3]))', '[m, i] = max(uint8([3 9 2; 8 1 9]))', '[m, i] = min(int64([3 9 2; 8 1 9]), [], 2)', '[r, k] = sort(int64([3 1 2 1]), \'descend\')', '[q, ia, ic] = unique(int64([3 1 3 2]))', '[r, k, v] = find(int8([0 2]))', '[r, k] = find(int8([0 2]))',
  'f = @(x) x + int8(1);', 'f(5)', 'f(int8(127))', 'g = @int8;', 'g(5.5)', 'arrayfun(@(v) v * 2, int8([100 2]))', 'arrayfun(@(v) double(v) * 2, int8([100 2]))', "arrayfun(@(v) {v}, int8([1 2]), 'UniformOutput', false)", 'cellfun(@(v) single(v), {1, 2.5; 3, 4})', 'cellfun(@class, {1, int8(1), single(1), true}, \'UniformOutput\', false)', 'cellfun(@(v) v, {int8(1), 2})', "structfun(@(v) int16(v), struct('a', 1, 'b', 2))", 'isequal(int8([1 2]), [1 2], single([1 2]))', 'isequal({int8(1)}, {1})', 'isequal(int8(1), true)', "isequal(int8(97), 'a')", 'int8 = 5', 'int8 * 2', 'clear int8', 'single = 3; single + 1', 'intmax', 'intmin', 'flintmax', 'intmax + 1', 'intmin - 1', 'intmax()', "flintmax('single') + 1", 'eps(single([1 2 1000 0]))', "eps(realmax('single'))", "single(realmin('single')) / 2", 'realmax(\'single\') * 2',
  'whos', 'x = 1:int8(5)', 'x = int8(5):-1:1', 'uint8(3):-1:0', 'uint8(0):-1', 'int64(2) ^ 62', 'int64(2) ^ 63', 'int64(-2) ^ 63', 'int64(3) ^ 0.5', 'int64(2) ^ -1', 'uint64(2) ^ 64', '2 ^ uint64(63)', 'int32(-8) ^ (1 / 3)', 'single(-8) ^ (1 / 3)', 'int8(-2) .^ 3', 'int8(2) .^ int8([1 2; 6 7])', '0 ^ int8(0)', 'int8(0) ^ -1', '1.5 .^ int8([1 2 3])', "sprintf('%d %i %u|', intmax('uint64'), intmin('int64'), int8(5))", "sprintf('%u|%x|%o|%X', intmin('int64'), intmax('int64'), intmax('uint64'), uint8(255))", "sprintf('%5d|%-5d|%05d|%+d', int8([1 2 3 4]))", "sprintf('%.3f|%g|%e', int64(9007199254740993), intmax('int64'), single(0.1))", "sprintf('%s|%c', int8(72), uint16(105))", "sprintf('%d', single(1.5))", "sprintf('%d', single(3))", "sprintf('%.10f', single(0.1))", "sprintf('%*d', int8(6), int8(3))", '"n = " + int8(5)', '"n = " + single(0.1)', '["a" int8(5)]', "[int8(72) 'i']", "['i' single(72)]", "['i' single(1.5)]", "['i' int8(-1)]", "string(intmax('int64'))", 'string(single([0.1 NaN]))', "num2str(intmax('uint64'))", "num2str(int64([1 2; 3 4]))", "mat2str(single([0.1 0.2]), 'class')", 'mat2str(int8([1 2; 3 4]))', "double(intmax('int64'))", "double(intmax('uint64')) == intmax('uint64')", "single(intmax('int64'))", "int64(single(16777217))", 'int8(5) + true', 'single(5) + true', "single(5) + 'a'", "int8('a')", "single('ab')", 'error(\'n %d\', int8(5))', "assert(int8(1) == 1)", 'x = single([1 2 3]); x(2) = 1/3; x', 'bar(int8([1 2 3]))', 'plot(int8([1 2 3]), single([1.5 2.5 3.5]))', 'pie(uint8([1 2 3]))', 'text(int8(1), 2, "a")', 'save']);
Object.entries({ 'x = 0; for k = int8(1):int8(5), x = x + double(k); end': 'x', 'x = uint8(1); for k = 1:20, x = x * 2; end': 'x', 'x = {}; for k = int64([3 4; 5 6]), x{end + 1} = k; end': 'x', 'x = 0; for k = single(1):3, x = x + k; end': 'x', 'if int8(3), x = 1; else, x = 2; end': 'x', 'if int8([1 0]), x = 1; else, x = 2; end': 'x', 'if single(NaN), x = 1; end': 'x', 'if int8([]), x = 1; else, x = 2; end': 'x',
  'x = 0; n = uint8(5); while n > 2, n = n - 1; x = x + 1; end': 'x', 'switch int8(3), case 3, x = 1; otherwise, x = 2; end': 'x', 'switch 3, case {int8(1), uint8(3)}, x = 1; otherwise, x = 2; end': 'x', 'switch single(0.1), case 0.1, x = 1; end': 'x', "switch intmax('int64'), case 3, x = 1; end": 'x', "switch 'a', case int8(97), x = 1; end": 'x', 'x = int8(0) || int8(2);': 'x', 'x = int8(5) && single(0);': 'x', 'x = int8([1 2]) && true;': 'x' })
  .forEach(([text, name]) => record('script', text + '\n' + name, () => { const r = runScript(text.replace(/, (?=(x|n|else|end|case|otherwise)\b)/g, '\n').replace(/; (?=(end|else|otherwise|case|for|while)\b)/g, ';\n') + '\n' + name); return { source: text.replace(/, (?=(x|n|else|end|case|otherwise)\b)/g, '\n').replace(/; (?=(end|else|otherwise|case|for|while)\b)/g, ';\n') + '\n' + name, ...r }; }));

// Random values, written as code that gives them back.
const code = (x) => (Number.isNaN(x) ? 'NaN' : x === Infinity ? 'Inf' : x === -Infinity ? '-Inf' : Object.is(x, -0) ? '-0' : String(x));
const list = (n, make) => '[' + Array.from({ length: n }, make).join(' ') + ']';
const near = (kind) => {
  const [lo, hi] = kind === 'single' ? [-1000, 1000] : Alisti.types.LIMITS[kind].map(Number);
  return pick([() => int(-12, 12), () => int(-300, 300) / 2, () => lo + int(-3, 3) / 2, () => hi + int(-3, 3) / 2, () => lo + random() * (hi - lo), () => (random() * 40 - 20).toFixed(2), () => random() * 2 * hi, () => pick([NaN, Infinity, -Infinity, 0, 0.5, -0.5, 1.5, 2.5, 0.49999999999999994])])();
};
const num = (kind) => { const x = near(kind); return typeof x === 'string' ? x : code(x); };
for (const kind of CLASSES) {
  session(Array.from({ length: 60 }, () => kind + '(' + list(int(1, 6), () => num(kind)) + ')'), 'convert');
  session(Array.from({ length: 60 }, () => kind + '(' + code(anyDouble()) + ')'), 'convert');
  session(Array.from({ length: 40 }, () => { const k = pick(CLASSES); return kind + '(' + k + '(' + list(int(1, 5), () => num(k)) + '))'; }), 'recast');
  session(Array.from({ length: 160 }, () => {
    const [n, op] = [int(1, 4), pick(['+', '-', '.*', './', '.^', '+', '-', '.*', './'])];
    const typed = () => kind + '(' + (random() < 0.4 ? num(kind) : list(n, () => num(kind))) + ')';
    const plain = () => (op === '.^' ? String(int(-1, 7)) : num(kind));
    return pick([() => typed() + ' ' + op + ' ' + (op === '.^' ? kind + '(' + int(0, 7) + ')' : typed()), () => typed() + ' ' + op + ' ' + plain(), () => '(' + plain() + ') ' + op + ' ' + (op === '.^' ? kind + '(' + int(0, 5) + ')' : typed())])();
  }), 'arithmetic');
  session(Array.from({ length: 60 }, () => {
    const [r, c] = [int(1, 4), int(1, 4)];
    const m = kind + '([' + Array.from({ length: r }, () => Array.from({ length: c }, () => num(kind)).join(' ')).join('; ') + '])';
    const f = pick(['sum', 'prod', 'cumsum', 'cumprod', 'max', 'min', 'sort', 'mean', 'diff', 'abs', 'sign', 'any', 'all', 'cummax', 'unique']);
    const d = ['max', 'min', 'diff'].includes(f) ? pick(['', ', [], 1', ', [], 2']) : ['unique', 'abs', 'sign'].includes(f) ? '' : pick(['', ', 1', ', 2']);
    return f + '(' + m + d + (f === 'sum' || f === 'prod' ? pick(['', ", 'native'", ", 'double'"]) : '') + ')';
  }), 'reduce');
  session(Array.from({ length: 40 }, () => { const op = pick(['==', '~=', '<', '<=', '>', '>=']); const k = pick(CLASSES); return kind + '(' + list(3, () => num(kind)) + ') ' + op + ' ' + pick([() => k + '(' + list(3, () => num(k)) + ')', () => '(' + num(kind) + ')'])(); }), 'compare');
  if (kind !== 'single') {
    session(Array.from({ length: 50 }, () => { const f = pick(['mod', 'rem', 'idivide', 'idivide', 'bitand', 'bitor', 'bitxor', 'max', 'min']); const v = () => kind + '(' + list(3, () => num(kind)) + ')'; return f + '(' + v() + ', ' + pick([v, () => kind + '(' + int(1, 9) + ')', () => String(int(1, 9))])() + (f === 'idivide' ? pick(['', ", 'fix'", ", 'floor'", ", 'ceil'", ", 'round'"]) : '') + ')'; }), 'whole');
    session(Array.from({ length: 30 }, () => 'bitshift(' + kind + '(' + list(3, () => num(kind)) + '), ' + int(-9, 4) + ')'), 'whole');
    session(Array.from({ length: 12 }, () => { const [a, s] = [int(0, 20), pick([1, 2, 3, -1, -2])]; return kind + '(' + a + '):' + pick([s, kind + '(' + Math.abs(s) + ')']) + ':' + int(0, 60); }), 'ranges');
  }
  session(Array.from({ length: 20 }, () => { const k = pick([...CLASSES, 'double']); return 'typecast(' + kind + '(' + list(pick([1, 2, 4, 8]), () => num(kind)) + ')' + pick(['', "'"]) + ", '" + k + "')"; }), 'bytes');
}
// Long sums in single: NumPy adds them pairwise along a row, and in order down the columns.
const singles = (r, c) => 'single(reshape(' + list(r * c, () => (random() * 10 ** int(-3, 3)).toPrecision(6)) + ', ' + r + ', ' + c + '))';
session([[1, 7], [1, 8], [1, 9], [1, 100], [1, 129], [1, 300], [140, 1], [40, 5], [5, 40], [2, 150]].flatMap(([r, c]) => ['x = ' + singles(r, c) + ';', 'sum(x)', 'sum(x, 1)', 'sum(x, 2)', 'mean(x)', 'mean(x, 2)', 'prod(x / 10)', 'cumsum(x, 2)', "sum(x, 'double')"]), 'long');
// Functions of single, and the product of matrices.
const SINGLE = ['sqrt', 'exp', 'expm1', 'log', 'log1p', 'log2', 'log10', 'sin', 'cos', 'tan', 'asin', 'acos', 'atan', 'sinh', 'cosh', 'tanh', 'asinh', 'acosh', 'atanh'];
for (const f of SINGLE) session(Array.from({ length: 30 }, () => f + '(single(' + code(pick([random(), random() * 10, 1 + random(), 10 ** (random() * 6 - 3)])) + '))'), 'functions');
session(Array.from({ length: 60 }, () => pick(['atan2', 'hypot', 'mod', 'rem']) + '(single(' + num('single') + '), ' + pick(['single(' + num('single') + ')', num('single')]) + ')'), 'functions');
session(Array.from({ length: 40 }, () => { const [r, n, c] = [int(1, 4), int(1, 4), int(1, 4)]; const m = (p, q) => '[' + Array.from({ length: p }, () => Array.from({ length: q }, () => (random() * 20 - 10).toFixed(4)).join(' ')).join('; ') + ']'; return 'single(' + m(r, n) + ') * ' + pick(['single(' + m(n, c) + ')', m(n, c)]); }), 'products');

// Results that MATLAB's documentation prints. test_types.py has them.
session(['int8(-100) * 3', 'int8(100) * 3', 'int8(127) + 1', 'idivide(int32([-2 2]), int32(3))', "idivide(int32([-2 2]), int32(3), 'floor')", "idivide(int32([-2 2]), int32(3), 'ceil')", "idivide(int32([-2 2]), int32(3), 'round')", '[int8(50); int16(5000)]', "sum([intmax('int8') intmax('int8') intmin('int8')])", 'eps(single(5))', "flintmax('single')", 'bitshift(uint8(255), 1)'], 'documented');

// An integer class takes whole powers from 0 up. A negative or fractional power gave a rounded value with no error.
session(['int8(2) .^ -1', 'int8(2) ^ 0.5', 'int8(-8) ^ (1 / 3)', 'int8(2) ^ 0', 'int8(2) ^ 3', 'int8(2) ^ 7', '2 .^ int8(-1)', '2 ^ int8(3)', '2.5 .^ int8(2)', '0.5 .^ int8([0 1 2])',
  'uint8([1 2 3]) .^ [2 1 0]', 'uint8([1 2 3]) .^ [2 -1 0]', 'int16([1 2 3]) .^ 1.5', 'int32(1) ^ -1', 'int32(0) ^ -1', 'uint64(2) ^ -1', 'int64(3) ^ 0.5', '2.5 ^ int64(2)', '(-2) .^ int8([1 2 3])',
  'int8(2) .^ Inf', 'int8(2) .^ NaN', 'int8(2) .^ -Inf', 'int8(1) ^ -0', 'int8([2 3]) .^ int8([2 3])', 'int8(-2) .^ int8([1 2 3 7 8])', 'uint16(7) ^ 5', 'int8(0) ^ 0', 'int64(2) .^ [1 2 -1]'], 'powers');

// D18 of the first review: the conventions that follow MATLAB, in single and in the integer classes.
session(['round(single([0.5 1.5 2.5 -0.5 -1.5 -2.5]))', 'class(round(single(2.5)))', 'single(NaN) ^ 0', 'single(1) ^ NaN', 'single([NaN 1 2]) .^ single([0 NaN 2])', 'NaN ^ single(0)', "mat2str(single([]), 'class')",
  "mat2str(int8(zeros(0, 3)), 'class')", "mat2str(int8([]), 'class')", "mat2str(single(zeros(0, 3)), 'class')", 'mat2str(int8([]))', 'mat2str(single(zeros(2, 0)))', 'class(max(true, 2))', 'class(max(true, []))', "class(max('a'))",
  '[m, k] = max([true false true])', 'class(k)', '[m, k] = min([true false; false true], [], 2)', 'cummax([false true false])', 'cummin([true false true])', 'class(cummax(true))', 'class(cummin([true; false], 1))', 'max([true false], [], 2)',
  'max(true, [false true])', 'min(false, [true false; true true])', 'class(min(true, 1))', 'class(tic)', 'any(single([NaN 0]))', 'all(single(NaN))', 'int2str(single(2.5))', 'var(single(5))', 'any(int8([0 0]))']);

// Phase 64: mat2str of int64 and uint64, as MATLAB R2026b writes it. Every digit with no digits asked; with n digits,
// %.{n}g of the exact value; 'class' in any place, and around a value from 2^53 on inside a matrix.
session(["mat2str(intmax('uint64'))", "mat2str(intmax('int64'), 20)", "mat2str(intmax('uint64'), 17)", "mat2str(intmax('uint64'), 16)", "mat2str(intmax('uint64'), 15)",
  "mat2str(intmax('uint64'), 5)", 'mat2str(int64(9007199254740993), 17)', 'mat2str(int64(9007199254740993), 16)', 'mat2str(int64(9007199254740993), 15)',
  'mat2str(int64(-9007199254740993), 20)', "mat2str(intmin('int64'), 25)", "mat2str(intmin('int64'), 3)", 'mat2str(uint64(9007199254740993), 100)',
  "mat2str([intmax('int64') 1], 20)", "mat2str([intmax('int64') 1], 4)", "mat2str(intmax('uint64'), 20, 'class')", "mat2str(intmax('uint64'), 'class', 20)",
  "mat2str(uint64([1 18446744073709551615]), 'class')", "mat2str(int64([1 9007199254740992]), 'class')", "mat2str(int64([1 9007199254740991]), 'class')",
  "mat2str(int64([1 -9007199254740992; 3 4]), 'class')", "mat2str([intmax('int64') 1], 20, 'class')", "mat2str([intmax('int64') 1], 'class', 3)",
  "mat2str(intmax('int64'), 'CLASS')", "mat2str(intmax('int64'), 'cla')", "mat2str(intmax('int64'), 'class', 'class')", "mat2str(intmax('int64'), 0)",
  "mat2str(intmax('int64'), 2.5)", "mat2str(intmax('int64'), 3, 4)", "mat2str(intmax('int64'), 101)", "mat2str(int64(25), 1)", "mat2str(int64(35), 1)",
  "mat2str(int64([150 250 999 995]), 2)", "mat2str(int64(123456), 3)", "mat2str(uint64(99999), 4)", "mat2str(int64(-99999), 4, 'class')", "mat2str(int64([]), 'class')",
  "mat2str(int64(zeros(0, 3)), 5)", "mat2str(int8(100), 1)", "mat2str(int32([1 2147483647]), 'class')", "mat2str(single(pi), 'class', 3)", "mat2str(pi, int8(3))",
  "mat2str(int64(5), int8(3))", "mat2str(uint64(18446744073709551615) - 1)", "mat2str(int64(10) .^ int64(18), 1)", "mat2str(uint64(10) .^ uint64(19), 7)",
  "sprintf('%d|%u|%x|%o', intmax('int64'), intmax('uint64'), intmax('uint64'), intmax('uint64'))", "sprintf('%d|%i', intmax('uint64'), intmin('int64'))",
  "sprintf('%u|%x', intmin('int64'), int64(-1))", "sprintf('%5.2f|%g|%e', intmax('uint64'), intmax('int64'), intmin('int64'))", "sprintf('%s|%c', int64(65), uint64(66))",
  "sprintf('%s|', uint8([72 105]))", "sprintf('%s|', int8([72 -1 105]))", "sprintf('%d', int8([]))", "sprintf('[%5d]', uint64([]))", "sprintf('%*d|', int8(-5), 3)",
  "sprintf('%+d|% d|%05d', int8(5), int8(5), int8(-5))", "sprintf('%.0d|%#x|%+x', uint8(0), uint8(0), uint8(255))", "sprintf('%d', single(2.5))", "sprintf('%s', single([72 105]))",
  "num2str(int8([1 2; 30 4]), '%d ')", "num2str(int8([1 22; 33 4]), '%-2d')", "num2str(int8(5), true)", "num2str(single(2.5), 0)", "num2str(int64(9007199254740993))",
  "num2str([intmax('int64') 1])", "string(intmax('uint64'))", "string(single(1e16))", "string(single([1.5 NaN]))"], 'text of whole numbers');

// Phase 73: A \ b, A / B, A ^ p and p ^ A with matrices of singles, and one letter beside an integer.
{
  const M = (r, c, f) => '[' + Array.from({ length: r }, () => Array.from({ length: c }, f).join(' ')).join('; ') + ']';
  const whole = () => int(-5, 5);
  const part = () => (random() < 0.5 ? whole() : Number((random() * 8 - 4).toPrecision(4)));
  const cast = (s, on = random() < 0.6) => (on ? `single(${s})` : s);
  for (let k = 0; k < 260; k++) {
    const f = pick([whole, part]);
    const [m, n] = pick([[2, 2], [2, 2], [3, 3], [4, 4], [3, 2], [4, 3], [2, 3], [1, 3], [3, 1], [5, 2]]);
    const one = random() < 0.5;
    const p = pick(['2', '3', '-1', '0', '-2', '5', '0.5', '1i', '[1 2]', 'single(3)', "'a'", 'true', 'NaN', 'int8(2)']);
    session([`A = ${cast(M(m, n, f), one)};`, `b = ${cast(M(m, int(1, 2), f), !one)};`, `c = ${cast(M(int(1, 2), n, f), !one)};`, 'x = A \\ b', 'x = c / A', `y = A ^ ${p}`, `y = ${pick(['2', 'single(3)', '0', '-1', '1i', '0.5'])} ^ A`]);
  }
  session(['single([1 2; 2 4; 3 6]) \\ [1; 2; 3]', 'single([1 1; 1 1 + 2 ^ -22; 1 1]) \\ [1; 2; 3]', '[1 1; 1 1 + 2 ^ -22; 1 1] \\ single([1; 2; 3])', 'single(zeros(2)) \\ [1; 2]', 'single([1 2; 2 4]) \\ [1; 2]', 'single([]) \\ single([])', 'single([]) ^ 2',
    'single(zeros(0, 2)) \\ zeros(0, 1)', 'single([NaN 1; 1 1]) \\ [1; 2]', 'single([Inf 1; 1 1]) ^ 2', 'single([1e30 0; 0 1]) ^ 2', 'int8([4 2; 1 3]) \\ [2; 1]', 'int8([4 2; 1 3]) ^ 2', '[2 1] / int8([4 2; 1 3])', 'single([4 2; 1 3]) \\ int8([2; 1])',
    "single([4 2; 1 3]) \\ 'ab'", "single([4 2; 1 3]) \\ 'ab''", 'single([4 2; 1 3]) \\ {1}', 'single([4 2; 1 3]) \\ [1 2 3]', 'single([4 2; 1 3]) / [1 2 3]', 'mldivide(single([4 2; 1 3]), [2; 1])', 'mrdivide([2 1], single([4 2; 1 3]))', 'mpower(single([4 2; 1 3]), 2)']);
  for (const op of ['+', '-', '*', '.*', '/', './', '^', '.^', '\\', '.\\', '==', '<']) session([`int8(2) ${op} 'a'`, `'a' ${op} int8(2)`, `int8([1 2]) ${op} 'a'`, `'a' ${op} uint8([1 200])`, `int8([1 2]) ${op} 'ab'`, `int8(1) ${op} ''`, `single(2) ${op} 'a'`]);
}
