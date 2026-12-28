/*
  Alisti Helpers Tests

  Copyright (c) 2026, Augusto Damasceno.
  All rights reserved.

  SPDX-License-Identifier: BSD-2-Clause
*/
/* Battery for alisti/src/helpers.js: the names of the operators, short functions on text, cells, structs and arrays, and
 * strncmpi and isequaln of strings.js. Output: helpers.json. Checked by test_helpers.py. */
const { evaluate } = Alisti.engine;
const session = (lines, fn = 'session') => {
  const ws = Alisti.workspace.create();
  record(fn, lines, () => lines.map((text) => attempt(() => encodeStatement(text, evaluate(text, ws)))));
};
const num = (x) => (Number.isNaN(x) ? 'NaN' : x === Infinity ? 'Inf' : x === -Infinity ? '-Inf' : Object.is(x, -0) ? '-0' : String(x));
const many = (n, f) => Array.from({ length: n }, (_, k) => f(k));
const mat = (r, c, f) => (r && c ? '[' + many(r, () => many(c, () => num(f())).join(' ')).join('; ') + ']' : `zeros(${r}, ${c})`);
const uniform = (lo, hi) => lo + random() * (hi - lo);
const few = () => pick([int(-3, 3), int(-3, 3), int(0, 4), 0, -0, 0.5, NaN, Infinity]);
const plain = () => int(-4, 5);
const wide = () => pick([int(-1000, 1000) / 8, uniform(-1e3, 1e3), uniform(-1, 1) * 10 ** int(-300, 300)]);
const shape = () => pick([[1, int(1, 7)], [int(1, 7), 1], [int(1, 4), int(1, 4)], [1, 0], [0, 1], [0, 0], [3, 2]]);
const quote = (s) => "'" + s.replaceAll("'", "''") + "'";
const string = (s) => '"' + s + '"';
const letters = (n, from) => many(n, () => pick([...from])).join('');

// Written by hand: every function with no value, with too many values and with too many outputs.
const HELPERS = Alisti.engine.HELPERS;
for (const [name, [fewest, most]] of Object.entries(HELPERS)) {
  session(['r = ' + name, ...[0, 1, 2, 3, 4, 5, 6].filter((n) => n < fewest || n > most).map((n) => 'r = ' + name + '(' + many(n, () => '1').join(', ') + ')')], 'arity');
  session(['[a, b, c] = ' + name + '(' + many(Math.max(fewest, 1), () => '1').join(', ') + ')'], 'arity');
  // A script may use the name for a variable or for a handle.
  session([name + ' = 3', name + ' * 2', 'clear ' + name, 'f = @' + name, 'func2str(f)'], 'names');
}
// Every function with a value of every kind.
const KINDS = ['5', '[]', '[1 2; 3 4]', '[1 NaN 3]', '1+2i', 'true', 'single(2.5)', 'int8([1 2 3])', 'uint64(7)', "'abc'", "''", "['ab'; 'cd']", '"abc"', '""', '["a" "b"]',
  'missing', 'string(missing)', "{1, 'a'}", '{}', "{'a', 'b'}", "struct('a', 1)", "struct('a', {1, 2})", '@sin', '@(x) x + 1', 'tf(1, [1 1])', 'zeros(0, 3)'];
for (const [name, [fewest]] of Object.entries(HELPERS)) {
  if (fewest < 2) for (const v of KINDS) session(['r = ' + name + '(' + v + ')'], 'kinds');
  else {
    for (const v of KINDS) {
      const rest = fewest > 2 ? ", 'z'" : '';
      session(['r = ' + name + '(' + v + ', 2' + rest + ')', 'r = ' + name + "('ab', " + v + rest + ')', 'r = ' + name + "(struct('a', 1), 'a'" + (fewest > 2 ? ', ' + v : '') + ')'], 'kinds');
    }
  }
}
for (const name of ['strncmpi', 'isequaln']) for (const v of KINDS) for (const w of KINDS) session(['r = ' + name + '(' + v + ', ' + w + (name === 'strncmpi' ? ', 1)' : ')')], 'kinds');
for (const lines of [
  ['cellfun(@isspace, {"a b", \'c d\'}, \'UniformOutput\', false)', "cellfun(@deblank, {'a ', 'b  '}, 'UniformOutput', false)", 'arrayfun(@uminus, [1 2 3])', "cellfun(@plus, {1, 2}, {3, 4})", 'cellfun(@height, {1, [1; 2]})'],
  ['x = 5', "str2num('x')", "str2num('pi * 2')", "[v, ok] = str2num('[1 2; 3 4]')", "[v, ok] = str2num('1 +')", "[v, ok] = str2num(['1 2'; '3 4'])", "[v, ok] = str2num('5 % five')", "str2num('int8(5)')", "str2num('@sin')", "str2num(\"1:3\")", "[v, ok] = str2num('''a''')", "[v, ok] = str2num('{1}')", "[v, ok] = str2num('')", "[v, ok] = str2num('[]')", "[v, ok] = str2num('y = 3')", "str2num('0x1F')", "[v, ok] = str2num('disp(1)')", "[v, ok] = str2num('1; 2')"],
  ['s.a = 1', "s = setfield(s, 'b', 'c', {3}, 7)", "getfield(s, 'b', 'c')", "getfield(s, 'b', 'c', {3})", "getfield(s, 'b', 'c', {4})", "getfield(s, 'q')", "s = setfield(s, {2}, 'a', 5)", "getfield(s, {2}, 'a')", "getfield(s, 'a')", "setfield(s, 'a', 1)", "t = setfield(s, {1}, 'a', [])", "u = setfield(struct('a', [1 2 3]), 'a', {2}, [])", "getfield(s, {':'}, 'a')", "getfield(s, {3}, 'a')", 'getfield(s, 5)', "getfield(struct('m', magic(4)), 'm', {2, ':'})", "getfield(struct('m', magic(4)), 'm', {':', 3})"],
  ['s.b = 1', 's.a = 2', 's.C = 3', '[t, k] = orderfields(s)', "[t, k] = orderfields(s, {'b', 'C', 'a'})", '[t, k] = orderfields(s, [3 1 2])', '[t, k] = orderfields(s, t)', 'orderfields(s, [1 2])', "orderfields(s, {'a', 'b', 'x'})", "orderfields(s, {'a', 'b', 'b'})", 'orderfields(s, [1 2 4])', 'c = struct2cell(s)', "cell2struct(c, {'x', 'y', 'z'})", "cell2struct(c', {'x', 'y', 'z'}, 2)", "cell2struct(c, {'x', 'y'})", "cell2struct(c, {'x', 'x', 'y'})", "cell2struct(c, {'x', '1y', 'z'})", 'isequal(cell2struct(struct2cell(s), fieldnames(s)), s)'],
  ['cell2mat({1 2; 3 4})', 'cell2mat({[1 2; 3 4] [5; 6]; [7 8] 9})', "cell2mat({'ab'; 'cd'})", 'cell2mat({1, [2; 3]})', 'cell2mat({[], 1; 2, []})', 'cell2mat({zeros(0, 2), 1})', 'cell2mat({int8(1), 2.7})', 'cell2mat({true, false})', 'cell2mat({})', 'cell2mat({{1}})', 'cell2mat({@sin, 1})', "cell2mat({'a', true})", "cell2mat({struct('a', 1), struct('b', 1)})"],
  ['1:[]', '[]:3', '1:[]:3', "'a':''", "'a':[]", 'int8([]):3', '1:single([])', '[]:[]', 'colon(1, 2, 7)', "colon('a', 'e')", 'colon(5, 1)', 'size(1:[])', '1i:[]', '[1 2]:[]', 'int8([]):single([])'],
  ['class(string(missing))', 'string(missing) + 1', 'isstring(string(missing))', 'isstring(missing)', 'class([string(missing) missing])', 'class(repmat(missing, 1, 2))', "class(missing')", 'class(reshape([missing missing], 2, 1))'],
  ['newline', "['a' newline 'b']", 'double(newline())', 'iskeyword', "iskeyword('for')", "isvarname('for')", "isvarname('a1')", "isvarname('1a')", "isvarname('a b')", "isvarname('_a')", "isvarname(repmat('a', 1, 2048))", "isvarname(repmat('a', 1, 2049))"],
  ['poly([1 2; 3 4])', 'poly(magic(3))', 'poly([0 1; -1 0])', 'poly([])', 'poly([1 NaN 2 Inf])', 'poly([1 2; 3 4; 5 6])', 'poly([1i -1i])', 'poly([1i 2])', 'poly(int8([1 2 3]))', 'poly(int8([10 20 30]))', 'poly(single([1 2 3]))', 'poly([true false])', "poly('a')", 'poly(int8([1 2; 3 4]))', 'roots(poly([1 2 3]))'],
  ['x = [3 1 2]; r = range(x)', '[a, b] = bounds(x)', "range([1 NaN 3], 'omitnan')", "[a, b] = bounds([1 NaN 3], 'includenan')", "[a, b] = bounds(magic(4), 'all')", 'range(magic(4), 2)', "range(magic(4), 'all')", 'range(int8([-100 100]))', 'range({1})', 'range("a")', 'bounds(x, 0)', "range('abc')", 'range([])', 'bounds(zeros(0, 3))'],
]) session(lines);

// The names of the operators beside the operators, with every class.
const TWO = { plus: '+', minus: '-', times: '.*', rdivide: './', ldivide: '.\\', power: '.^', mtimes: '*', mrdivide: '/', mldivide: '\\', mpower: '^', eq: '==', ne: '~=', lt: '<', gt: '>', le: '<=', ge: '>=' };
const ONE = { uminus: '-A', uplus: '+A', transpose: "A.'", ctranspose: "A'" };
const classed = (r, c, k) => pick([() => mat(r, c, few), () => mat(r, c, plain), () => mat(r, c, wide), () => 'single(' + mat(r, c, plain) + ')', () => 'int8(' + mat(r, c, plain) + ')',
  () => 'uint16(' + mat(r, c, () => int(0, 9)) + ')', () => mat(r, c, plain) + ' > 0', () => mat(r, c, plain) + ' + 1i * ' + mat(r, c, plain), () => (r === 1 && c ? quote(letters(c, 'abcAB 1')) : mat(r, c, plain)),
  () => (r === 1 && c === 1 ? string(letters(int(0, 3), 'abc')) : mat(r, c, plain))])(k);
for (let k = 0; k < 400; k++) {
  const [r, c] = shape();
  const [p, q] = pick([[r, c], [1, 1], [1, c], [c, pick([1, 2, r])], [r, r]]);
  const tests = Object.entries(TWO).flatMap(([name, op]) => ['r = ' + name + '(A, B)', 's = A ' + op + ' B']);
  session(['A = ' + classed(r, c), 'B = ' + classed(p, q), ...tests, ...Object.entries(ONE).flatMap(([name, code]) => ['r = ' + name + '(A)', 's = ' + code])], 'operators');
}
for (let k = 0; k < 100; k++) {
  const f = pick([plain, few, () => int(-20, 20) / 4]);
  const [a, s, b] = [num(f()), num(f()), num(f())];
  session(['r = colon(' + a + ', ' + b + ')', 's = ' + a + ':' + b, 'r = colon(' + a + ', ' + s + ', ' + b + ')', 's = ' + a + ':' + s + ':' + b], 'colon');
}

// Text made of few letters, so that pieces are found often.
const word = () => letters(int(0, 9), pick(['ab', 'abc ', 'aB(b)', 'a\t b', 'éàA1,']));
const part = () => letters(pick([0, 1, 1, 1, 2, 2]), pick(['ab', 'abc', '()', 'éA ', ',']));
const kinds = [(f) => quote(f()), (f) => string(f()), (f) => '{' + many(3, () => quote(f())).join(', ') + '}', (f) => '[' + many(3, () => (int(0, 5) ? string(f()) : 'missing')).join(' ') + ']',
  (f) => '{' + many(3, () => quote(f())).join('; ') + '}'];
const any = (f, k = pick(kinds)) => k(f);
for (let k = 0; k < 900; k++) {
  const t = any(word);
  const one = () => pick([() => quote(part()), () => string(part()), () => num(int(0, 6)), () => any(part), () => '[' + many(3, () => int(1, 4)).join(' ') + ']'])();
  const edge = pick(['', '', ", 'Boundaries', 'inclusive'", ", 'Boundaries', 'exclusive'", ", 'bound', 'INCL'"]);
  session(['t = ' + t, 'a = count(t, ' + pick([quote(part()), string(part()), '{' + quote(part()) + ', ' + quote(letters(int(1, 2), 'ab')) + '}', any(part)]) + pick(['', ", 'IgnoreCase', true"]) + ')',
    'b = insertAfter(t, ' + one() + ', ' + pick([quote(part()), string('X'), any(part)]) + ')', 'c = insertBefore(t, ' + one() + ', ' + pick([quote(part()), string('X')]) + ')',
    'd = eraseBetween(t, ' + one() + ', ' + one() + edge + ')', '[e, f] = strtok(t)', '[e, f] = strtok(t, ' + pick([quote(part()), string(part()), '{' + quote('a') + ', ' + quote('b') + '}', '[97 32]']) + ')',
    'g = reverse(t)', 'h = deblank(t)', 'm = cellstr(t)', 'n = strncmpi(t, ' + any(word) + ', ' + pick([0, 1, 2, 3, 9, -1, 1.5]) + ')', 'p = isspace(t)', 'q = isletter(t)', 'r = isStringScalar(t)'], 'text');
}
for (let k = 0; k < 200; k++) {
  const lines = many(int(1, 3), word).map((s) => s + pick(['', ' ', '  ']));
  const wideRow = Math.max(...lines.map((s) => s.length));
  const M = '[' + lines.map((s) => quote(s.padEnd(wideRow))).join('; ') + ']';
  const cuts = () => many(int(1, 3), word).join(pick(['\n', '\r\n', '\r'])).replaceAll('\t', ' ');
  const text = cuts().replaceAll('\r', '\\r').replaceAll('\n', '\\n');
  session(['M = ' + M, 'a = deblank(M)', 'b = cellstr(M)', 'c = isspace(M)', 'd = deblank(double(M))', '[e, f] = strtok(M)', '[e, f] = strtok(double(M))', "s = sprintf('" + text.replaceAll('%', '%%') + "')", 'g = splitlines(s)', 'h = splitlines(string(s))',
    'm = splitlines({s; s})', 'n = splitlines([string(s) string(s)])', "p = splitlines({s, 'a'})"], 'lines');
}
// Every kind of letter, over the blocks of Unicode that both programs know, and half a pair of UTF-16.
const CODES = ['0:255', '256:591', '880:887', '890:895', '900:906', '910:929', '931:1023', '1024:1279', '1488:1514', '1536:1540', '1542:1563', '1569:1610', '1632:1641', '2304:2361', '2406:2415', '3664:3673', '5760', '8192:8292', '8304:8305',
  '8308:8334', '8352:8383', '8448:8587', '8592:9254', '9312:10239', '12288:12351', '12353:12438', '12449:12543', '19968:20100', '44032:44100', '55296:55300', '57344:57350', '64256:64262', '65281:65380', '65535', '[65 65.5 -1 NaN Inf 65601 70000]', 'int8(-3:100)',
  'single([32 48 97])', 'uint16([955 1078])'];
const WORDS = ['alpha', 'alphanum', 'cntrl', 'digit', 'graphic', 'lower', 'print', 'punct', 'upper', 'wspace', 'xdigit'];
for (const list of CODES) session(['c = ' + list, ...WORDS.map((w) => 'r = isstrprop(c, ' + quote(w) + ')'), 't = char(c)', 'r = isspace(t)', 'r = isletter(t)', "r = isstrprop(t, 'AlphaNum')"], 'letters');
session(["isstrprop('a1 ', 'al')", "isstrprop({'a1', 'B'}, 'alpha')", 'isstrprop(["a1" "b" ""], "digit")', "isstrprop({5, 'a'}, 'digit')", "isstrprop('', 'digit')", "isstrprop('a', 5)", "isstrprop(-0.5, 'cntrl')"], 'letters');

// cell2mat of a matrix that was cut in pieces gives the matrix back.
for (let k = 0; k < 200; k++) {
  const cuts = () => many(int(1, 3), () => pick([0, 1, 1, 2, 3]));
  const [rows, cols] = [cuts(), cuts()];
  const wrap = pick(['', '', 'single', 'int16', 'logical', 'char', 'string']);
  const f = wrap === 'logical' ? () => int(0, 1) : wrap === 'char' ? () => int(65, 90) : pick([plain, wide]);
  const cells = rows.map((r) => cols.map((c) => (wrap ? wrap + '(' : '') + mat(r, c, f) + (wrap ? ')' : '')));
  // Now and then one piece has another size.
  if (k % 5 === 0) cells[int(0, rows.length - 1)][int(0, cols.length - 1)] = mat(int(0, 3), int(0, 3), plain);
  session(['c = {' + cells.map((row) => row.join(', ')).join('; ') + '}', 'M = cell2mat(c)', '[height(M) width(M)]'], 'pieces');
}
for (let k = 0; k < 200; k++) {
  const names = [...new Set(many(int(1, 5), () => pick(['a', 'b', 'B', 'a1', 'a_', 'x10', 'x2', 'Z'])))];
  const size = pick([1, 1, 2, 3]);
  const vals = (i) => (size === 1 ? pick([num(plain()), quote(word().trim()), '[1 2 3]', '{4}']) : '{' + many(size, () => num(plain() + i)).join('; ') + '}');
  session(['s = struct(' + names.map((n, i) => quote(n) + ', ' + (size === 1 ? '{' + vals(i) + '}' : vals(i))).join(', ') + ')', '[t, k] = orderfields(s)', 'u = orderfields(t, k)', 'v = orderfields(t, s)', 'w = orderfields(s, flip(fieldnames(s)))', 'c = struct2cell(s)',
    'r = cell2struct(c, fieldnames(s))', "q = cell2struct(c', fieldnames(s), 2)", 'isequal(r, s) & isequal(q, s)', 'x = getfield(s, {' + int(1, size) + '}, ' + quote(names[0]) + ')', 'y = setfield(s, {' + int(1, size + 1) + '}, ' + quote(pick([names[0], 'new'])) + ', 9)'], 'fields');
}

// Order: random values, and values that sort has put in order.
const WAYS = ['ascend', 'descend', 'monotonic', 'strictascend', 'strictdescend', 'strictmonotonic'];
for (let k = 0; k < 500; k++) {
  const [r, c] = shape();
  const f = pick([few, () => int(0, 3), wide]);
  const v = pick([() => mat(r, c, f), () => mat(r, c, f), () => 'single(' + mat(r, c, f) + ')', () => 'int8(' + mat(r, c, () => int(-3, 3)) + ')', () => mat(r, c, () => int(0, 1)) + ' > 0',
    () => mat(r, c, () => int(-2, 2)) + ' + 1i * ' + mat(r, c, () => int(-1, 1)), () => quote(letters(int(1, 5), 'abc')), () => '[' + many(int(1, 5), () => (int(0, 6) ? string(letters(int(0, 2), 'ab')) : 'missing')).join(pick([' ', '; '])) + ']'])();
  const d = int(1, 3);
  session(['A = ' + v, 'a = issorted(A)', ...WAYS.map((w) => 'b = issorted(A, ' + quote(w) + ')'), "B = sort(A, 'descend')", 'c = issorted(B)', "d = issorted(B, 'descend')", "e = issorted(B, 'strictdescend')", "f = issorted(B, 'monotonic')", 'g = issorted(A, ' + d + ')', 'h = issorted(A, ' + d + ', ' + quote(pick(WAYS)) + ')', "m = issorted(A, 'rows')"], 'order');
}
for (let k = 0; k < 60; k++) {
  const list = many(int(1, 5), () => quote(letters(int(0, 2), 'ab')));
  session(['C = {' + list.join(pick([', ', '; '])) + '}', 'issorted(C)', 'issorted(sort(C))', "issorted(C, 'descend')", 'M = sortrows([' + many(4, () => many(2, () => int(0, 2)).join(' ')).join('; ') + '])', "issorted(M, 'rows')", 'issorted(M)'], 'order');
}
for (let k = 0; k < 300; k++) {
  const [r, c] = shape();
  const f = pick([few, plain, wide]);
  const wrap = pick(['', '', 'single', 'int8', 'logical']);
  const v = wrap ? wrap + '(' + mat(r, c, wrap === 'logical' ? () => int(0, 1) : plain) + ')' : mat(r, c, f);
  const more = pick(['', '', ', 1', ', 2', ', 3', ", 'all'", ', [1 2]', ", 'omitnan'", ", 'includenan'"]);
  const how = pick(['', '', ", 'omitnan'", ", 'includenan'"]);
  session(['A = ' + v, 'a = range(A' + more + ')', '[b, c] = bounds(A' + more + ')', '[b, c] = bounds(A, 2' + how + ')', 'd = bounds(A)', '[X, Y] = ndgrid(A, ' + mat(1, int(0, 3), plain) + ')', 'X = ndgrid(A)', '[X, Y] = ndgrid(A(1:min(end, 4)))', 'e = isequaln(A, A)', 'f = isequaln(A, A + 0, double(A))', 'g = isequaln(A, -A)',
    'h = [height(A) width(A)]'], 'extent');
}
// Matrices with the shape that each test looks for, now and then with one value changed.
for (let k = 0; k < 300; k++) {
  const n = int(1, 5);
  const f = pick([plain, few, () => int(1, 3)]);
  const z = k % 3 === 0 ? ' + 1i * ' + mat(n, n, () => int(-1, 1)) : '';
  const make = pick(["A + A'", "A - A'", "A + A.'", "A - A.'", 'diag(diag(A))', 'triu(A)', 'tril(A)', 'triu(tril(A, 1), -1)', 'A', 'A(1:end - 1, :)', 'zeros(' + n + ')', 'single(A + A.\')', "double(A > 0) + double(A > 0)' > 0"]);
  session(['A = ' + mat(n, n, f) + z, 'B = ' + make, ...(k % 4 ? [] : ['B(' + int(1, n) + ', ' + int(1, n) + ') = ' + num(f())]), ...['issymmetric', 'ishermitian'].flatMap((g) => ['r = ' + g + '(B)', 'r = ' + g + "(B, 'skew')", 'r = ' + g + "(B, 'nonskew')"]), 'r = isdiag(B)', 'r = istril(B)', 'r = istriu(B)'], 'shapes');
}
for (let k = 0; k < 200; k++) {
  const n = int(1, 7);
  const roots = pick([() => many(n, () => num(plain())), () => many(n, () => num(int(-20, 20) / 4)), () => many(n, () => num(uniform(-3, 3))), () => many(n, () => num(few()))])();
  session(['z = [' + roots.join(' ') + ']', 'p = poly(z)', 'polyval(p, 0)', "q = poly(z')"], 'poly');
}
for (let k = 0; k < 80; k++) {
  const pairs = many(int(1, 3), () => { const [a, b] = [int(-9, 9) / 2, int(1, 9) / 2]; return [a + '+' + b + 'i', a + '-' + b + 'i']; }).flat();
  session(['z = [' + [...pairs, ...many(int(0, 2), () => num(plain()))].join(' ') + ']', 'p = poly(z)', 'isreal(p)', 'q = poly(z(2:end))', 'u = poly(' + pick(['single', 'int16']) + '([' + many(int(1, 5), () => int(-6, 6)).join(' ') + ']))'], 'poly');
}

// missing alone, in each place of the functions that take text, numbers or any value. Each line was typed in MATLAB, and
// the ones that give a number, a class or an error are in matlab_values.json and matlab_refused.json too.
for (const line of [
  "r=size(missing)",
  "r=numel(missing)",
  "r=length(missing)",
  "r=char(missing)",
  "r=string(missing)",
  "r=strlength(missing)",
  "r=isempty(missing)",
  "r=islogical(missing)",
  "r=sort(missing)",
  "r=unique(missing)",
  "r=double(missing)",
  "r=str2double(missing)",
  "r=fliplr(missing)",
  "r=flipud(missing)",
  "r=bin2dec(missing)",
  "r=hex2dec(missing)",
  "r=sum(missing)",
  "r=max(missing)",
  "r=min(missing)",
  "r=any(missing)",
  "r=all(missing)",
  "r=isnan(missing)",
  "r=isinf(missing)",
  "r=num2str(missing)",
  "r=mat2str(missing)",
  "r=int2str(missing)",
  "r=upper(missing)",
  "r=lower(missing)",
  "r=strtrim(missing)",
  "r=strip(missing)",
  "r=isstring(missing)",
  "r=ischar(missing)",
  "r=iscellstr(missing)",
  "r=isnumeric(missing)",
  "r=isreal(missing)",
  "r=isfloat(missing)",
  "r=ismissing(missing)",
  "r=class(missing)",
  "r=logical(missing)",
  "r=single(missing)",
  "r=int8(missing)",
  "r=abs(missing)",
  "r=sin(missing)",
  "r=cumsum(missing)",
  "r=mean(missing)",
  "r=diff(missing)",
  "r=find(missing)",
  "r=nnz(missing)",
  "r=isvector(missing)",
  "r=isscalar(missing)",
  "r=isrow(missing)",
  "r=ndims(missing)",
  "r=num2cell(missing)",
  "r=iscell(missing)",
  "r=isstruct(missing)",
  "r=cellstr(missing)",
  "r=isvarname(missing)",
  "r=str2num(missing)",
  "r=reverse(missing)",
  "r=diag(missing)",
  "r=transpose(missing)",
  "r=uminus(missing)",
  "r=not(missing)",
  "r=func2str(missing)",
  "r=height(missing)",
  "r=width(missing)",
  "r=range(missing)",
  "r=issorted(missing)",
  "r=isdiag(missing)",
  "r=isprime(missing)",
  "r=fieldnames(missing)",
  "r=real(missing)",
  "r=round(missing)",
  "r=isa(missing,'missing')",
  "r=isa(missing,'string')",
  "r=isequal(missing,missing)",
  "r=isequaln(missing,missing)",
  "r=strcmp(missing,missing)",
  "r=strcmp(missing,\"a\")",
  "r=contains(missing,\"a\")",
  "r=startsWith(missing,\"a\")",
  "r=strrep(missing,\"a\",\"b\")",
  "r=strcat(missing,\"a\")",
  "r=strcat(\"a\",missing)",
  "r=strfind(missing,\"a\")",
  "r=strsplit(missing,\"a\")",
  "r=split(missing,\"a\")",
  "r=join(missing,\"a\")",
  "r=strjoin(missing,\"a\")",
  "r=replace(missing,\"a\",\"b\")",
  "r=regexp(missing,'a')",
  "r=regexprep(missing,'a','b')",
  "r=extractBefore(missing,\"a\")",
  "r=erase(missing,\"a\")",
  "r=pad(missing,3)",
  "r=sprintf('%s|',missing)",
  "r=sprintf('%d|',missing)",
  "r=1+missing",
  "r=missing+\"a\"",
  "r=\"a\"+missing",
  "r=missing==missing",
  "r=1==missing",
  "r=missing=='a'",
  "r=missing==\"a\"",
  "r=-missing",
  "r=~missing",
  "r=missing*2",
  "r=missing.^2",
  "r=[missing 1]",
  "r=[missing 'a']",
  "r=[missing true]",
  "r=[missing int8(1)]",
  "r=[missing single(1)]",
  "r=[missing 1i]",
  "r={missing}",
  "r=[missing {1}]",
  "r=ismember(missing,missing)",
  "r=ismember(\"a\",missing)",
  "r=union(missing,missing)",
  "r=union(\"a\",missing)",
  "r=unique([\"a\" missing])",
  "r=sort([\"b\" missing \"a\"])",
  "r=max(\"a\",missing)",
  "r=linspace(missing,1,2)",
  "r=zeros(missing)",
  "r=1:missing",
  "r=ones(1,missing)",
  "r=isspace(missing)",
  "r=repmat(missing,2,2)",
  "r=reshape([missing missing],2,1)",
  "r=circshift([missing missing],1)",
  "r=meshgrid(missing,1)",
  "r=ndgrid(missing,1)",
  "r=size(missing,1)",
  "r=numel([missing missing])",
  "r=struct('a',missing).a",
  "r=cellfun(@ismissing,{missing,1})",
  "r=arrayfun(@ismissing,[missing missing])",
  "r=ismissing([1 2],missing)",
  "r=ismissing([\"a\" missing],missing)",
  "r=sum([missing missing])",
  "r=class([missing missing]')",
  "r=rot90([missing missing])",
  "r=flip([missing missing])",
  "r=sortrows([missing missing])",
  "r=setdiff(missing,\"a\")",
  "r=plus(missing,1)",
  "r=eq(missing,missing)",
  "r=horzcat(missing,\"a\")",
  "r=vertcat(missing,1)",
  "r=cat(1,missing,missing)",
  "r=fliplr([missing missing])",
  "r=tril([missing missing])",
  "r=kron(missing,1)",
  "r=num2str(missing,3)",
  "x=missing; if x, r=1; else, r=0; end",
  "x=missing; x(1)=[]; r=size(x)",
  "x=[missing missing]; x(1)=[]; r=size(x)",
  "x=[missing missing missing]; r=numel(x(2:3))",
  "x=missing; r=numel(x(end))",
  "x=missing; r=[x \"a\"]+\"b\"",
  "s.a=missing; r=class(s.a)",
  "c={missing}; r=class(c{1})",
  "x=[\"a\" \"b\"]; x(1)=missing; r=x",
  "x='abc'; x(1)=missing; r=x",
  "x=true; x(2)=missing; r=x",
  "x=int8(1); x(2)=missing; r=x",
  "x=single(1); x(2)=missing; r=x",
  "x=1i; x(2)=missing; r=x",
  "x={1}; x(2)=missing; r=x",
  "x={1}; x{2}=missing; r=class(x{2})",
  "x=[]; x(1)=missing; r=x",
  "x=[]; x(1)=missing; r=class(x)",
  "switch missing, case missing, r=1; otherwise, r=0; end",
  "switch \"a\", case missing, r=1; otherwise, r=0; end",
  "f=@()missing; r=class(f())",
  "x=missing; r=x{1}",
  "x=missing; x{1}='a'; r=x",
  "for x=missing, r=class(x); end",
  "r=class(num2cell([missing missing]))",
  "c=num2cell([missing missing]); r=class(c{1})",
  "r=contains(\"a\",missing)",
  "r=startsWith(\"a\",missing)",
  "r=endsWith(\"a\",missing)",
  "r=replace(\"a\",missing,\"b\")",
  "r=replace(\"a\",\"a\",missing)",
  "r=strip(\"a\",missing)",
  "r=strip(\"a\",\"left\",missing)",
  "r=pad(\"a\",3,missing)",
  "r=join([\"a\" \"b\"],missing)",
  "r=strjoin([\"a\" \"b\"],missing)",
  "r=split(\"a\",missing)",
  "r=strsplit(\"a\",missing)",
  "r=extractBefore(\"a\",missing)",
  "r=extractAfter(\"a\",missing)",
  "r=extractBetween(\"abc\",missing,\"c\")",
  "r=erase(\"a\",missing)",
  "r=regexprep(\"a\",missing,\"b\")",
  "r=regexprep(\"a\",\"a\",missing)",
  "r=regexp(\"a\",missing)",
  "r=strrep(\"a\",missing,\"b\")",
  "r=strrep(\"a\",\"a\",missing)",
  "r=strfind(\"a\",missing)",
  "r=strcmp(\"a\",missing)",
  "r=strcmpi(\"a\",missing)",
  "r=strncmp(\"a\",missing,1)",
  "r=strcmp({1},missing)",
  "r=strncmpi(\"a\",missing,1)",
  "r=ismember(missing,\"a\")",
  "r=intersect(\"a\",missing)",
  "r=setxor(\"a\",missing)",
  "r=setdiff(\"a\",missing)",
  "r=count(\"a\",missing)",
  "r=eraseBetween(\"abc\",missing,\"c\")",
  "r=strtok(\"a\",missing)",
  "r=['a' missing]",
  "r='a'==missing",
  "r=missing~='a'",
  "r=missing<\"a\"",
  "r='a'+missing",
  "r=missing+1",
  "r=[{1} missing]",
  "r=[missing; \"a\"]",
  "r=[missing struct()]",
  "r=isequal(missing,\"a\")",
  "r=isequal(\"a\",missing)",
  "r=strcat('a',missing)",
  "r=strcat({'a'},missing)",
  "r=sprintf(\"%s\",missing)",
  "r=sprintf(\"%d\",missing)",
  "r=cellfun(@isempty,{missing})",
  "r=ismissing([1 NaN],missing)",
  "r=ismissing(\"a\",missing)",
  "r=ismissing([true false],missing)",
  "r=ismissing(int8([1 2]),missing)",
  "r=ismissing('ab',missing)",
  "r=strlength([missing \"a\"])",
  "r=max(missing,1)",
  "r=min(1,missing)",
  "r=string(missing)==\"a\"",
  "r=sort([missing \"b\"])",
  "r=error(missing)",
  "r=isa(missing,'char')",
  "r=isstring([missing \"a\"])",
  "r=strtrim([missing \" a\"])",
  "r=lower([missing \"A\"])",
  "r=reverse([missing \"ab\"])",
  "r=contains(\"a\",string(missing))",
  "r=startsWith(\"a\",string(missing))",
  "r=endsWith(\"a\",string(missing))",
  "r=replace(\"a\",string(missing),\"b\")",
  "r=replace(\"a\",\"a\",string(missing))",
  "r=strip(\"a\",string(missing))",
  "r=strip(\"a\",\"left\",string(missing))",
  "r=pad(\"a\",3,string(missing))",
  "r=join([\"a\" \"b\"],string(missing))",
  "r=strjoin([\"a\" \"b\"],string(missing))",
  "r=split(\"a\",string(missing))",
  "r=strsplit(\"a\",string(missing))",
  "r=extractBefore(\"a\",string(missing))",
  "r=extractAfter(\"a\",string(missing))",
  "r=extractBetween(\"abc\",string(missing),\"c\")",
  "r=erase(\"a\",string(missing))",
  "r=regexprep(\"a\",string(missing),\"b\")",
  "r=regexprep(\"a\",\"a\",string(missing))",
  "r=regexp(\"a\",string(missing))",
  "r=strrep(\"a\",string(missing),\"b\")",
  "r=strrep(\"a\",\"a\",string(missing))",
  "r=strfind(\"a\",string(missing))",
  "r=strcmp(\"a\",string(missing))",
  "r=strcmpi(\"a\",string(missing))",
  "r=strncmp(\"a\",string(missing),1)",
  "r=strcmp({1},string(missing))",
  "r=strncmpi(\"a\",string(missing),1)",
  "r=ismember(string(missing),\"a\")",
  "r=intersect(\"a\",string(missing))",
  "r=setxor(\"a\",string(missing))",
  "r=setdiff(\"a\",string(missing))",
  "r=count(\"a\",string(missing))",
  "r=eraseBetween(\"abc\",string(missing),\"c\")",
  "r=strtok(\"a\",string(missing))",
  "r=[string(missing) 'a']",
  "r=['a' string(missing)]",
  "r=string(missing)=='a'",
  "r='a'==string(missing)",
  "r=string(missing)~='a'",
  "r=string(missing)<\"a\"",
  "r=\"a\"+string(missing)",
  "r=string(missing)+\"a\"",
  "r='a'+string(missing)",
  "r=string(missing)+1",
  "r=[string(missing) {1}]",
  "r=[{1} string(missing)]",
  "r=[string(missing); \"a\"]",
  "r=[string(missing) struct()]",
  "r=isequal(string(missing),\"a\")",
  "r=isequal(\"a\",string(missing))",
  "r=strcat('a',string(missing))",
  "r=strcat({'a'},string(missing))",
  "r=num2str(string(missing))",
  "r=sprintf(\"%s\",string(missing))",
  "r=sprintf(\"%d\",string(missing))",
  "r=str2double(string(missing))",
  "r=double(string(missing))",
  "r=char(string(missing))",
  "r=cellfun(@isempty,{string(missing)})",
  "r=ismissing([1 NaN],string(missing))",
  "r=ismissing(\"a\",string(missing))",
  "r=ismissing([true false],string(missing))",
  "r=ismissing(int8([1 2]),string(missing))",
  "r=ismissing('ab',string(missing))",
  "r=fieldnames(string(missing))",
  "r=strlength([string(missing) \"a\"])",
  "r=max(string(missing),1)",
  "r=min(1,string(missing))",
  "r=str2num(string(missing))",
  "r=string(string(missing))==\"a\"",
  "r=isa(string(missing),'char')",
  "r=isstring([string(missing) \"a\"])",
  "r=strtrim([string(missing) \" a\"])",
  "r=upper(string(missing))",
  "r=lower([string(missing) \"A\"])",
  "r=reverse([string(missing) \"ab\"])",
  "x=missing; r=class(x)",
  "x=missing; r=[x 5]",
  "x=missing; r=[x \"a\"]",
  "x=[missing missing]; r=class(x)",
  "x=missing; r=x==1",
  "x=missing; r=class(x')",
  "x=missing; x(3)=missing; r=class(x)",
  "x=[missing missing]; r=class(x(1))",
  "x=missing; r=class(reshape([x x],2,1))",
  "x=missing; r=isequal(x,x)",
  "x=missing; r=isequaln(x,x)",
  "x=missing; x(2)=\"a\"; r=class(x)",
  "x=\"a\"; x(2)=missing; r=class(x)",
  "x=[1 2]; x(2)=missing; r=x",
  "x=missing; f=@() x; r=class(f())",
  "x=missing; r=ismissing(x)",
  "x=missing; r=numel(x)",
  "x=missing; r=string(x)",
  "r=class(fliplr([missing missing]))",
  "r=class(circshift([missing missing],1))",
  "r=class(flip([missing missing]))",
  "x=missing; x(2)=5; r=x",
  "r=class(cat(1,missing,missing))",
  "r=count([missing missing],\"a\")",
  "r=reverse([missing missing])",
  "r=isspace([missing missing])",
  "r=strtok([missing missing])",
  "r=cellstr([missing missing])",
  "r=issorted([missing missing],'rows')",
  "r=ismissing(single([1 NaN]), missing)", "r=ismissing(5, missing)", "x=[missing, missing]; r=class(x')", "x=missing; y=x; y(3)=x; r=class(y)", "s=struct('a',{missing,1}); r=class(s(1).a)",
]) session(line.split('; '), 'missing');
