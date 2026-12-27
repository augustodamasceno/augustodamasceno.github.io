/*
  Alisti Arrays and Sets Tests

  Copyright (c) 2026, Augusto Damasceno.
  All rights reserved.

  SPDX-License-Identifier: BSD-2-Clause
*/
/* Battery for alisti/src/sets.js: nnz, flip, rot90, sub2ind, ind2sub, accumarray, ismember, union, intersect, setdiff, setxor,
 * sortrows, randi, magic, isvector and the like, eps, realmax and realmin. Output: sets.json. Checked by test_sets.py. */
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
const plain = () => int(0, 5);
const wide = () => pick([int(-1000, 1000) / 8, uniform(-1e3, 1e3), uniform(-1, 1) * 10 ** int(-300, 300)]);
const shape = () => pick([[1, int(1, 7)], [int(1, 7), 1], [int(1, 4), int(1, 4)], [1, 0], [0, 1], [0, 0], [3, 2]]);

// Written by hand: every form, and every error.
const FIXED = [
  'nnz([1 0 2; 0 0 3])', 'nnz([])', 'nnz(NaN)', 'nnz([1i 0 0i])', 'nnz([true false])', "nnz('a')", 'nnz("a")', 'nnz({1})', 'nnz(@sin)',
  'nnz()', 'nnz(1, 2)', 'flip([1 2 3])', 'flip([1; 2; 3])', 'flip([1 2; 3 4])', 'flip([1 2; 3 4], 1)', 'flip([1 2; 3 4], 2)',
  "flip('abc')", 'flip(["a" "b"])', "flip({1, 'b'; [], 3})", 'flip([1+2i 3])', 'flip([true false])', 'flip(5)', 'flip([])',
  'flip([1 2], 3)', "flip([1 2], 'a')", 'flip(1, [1 2])', 'flip(@sin)', "flip(struct('a', {1, 2}))",
  'rot90([1 2 3; 4 5 6])', 'rot90([1 2 3; 4 5 6], 2)', 'rot90([1 2 3; 4 5 6], 3)', 'rot90([1 2 3; 4 5 6], -1)', 'rot90([1 2 3; 4 5 6], 4)',
  'rot90([1 2 3; 4 5 6], 1.5)', 'rot90([1 2], Inf)', "rot90('abc')", 'rot90({1, 2; 3, 4})', 'rot90([])', 'rot90(zeros(0, 3))', 'rot90([1 2i])', 'rot90(@sin)',
  'sub2ind([3 4], 2, 3)', 'sub2ind([3 4], [1 2 3], [4 1 2])', 'sub2ind([3 4], 4, 1)', 'sub2ind([3 4], 1, 0)', 'sub2ind([3 4], 1.5, 1)',
  'sub2ind([3 4], [1 2], 1)', 'sub2ind(3, 1, 1)', 'sub2ind([3 -1], 1, 1)', 'sub2ind([3 4], [], [])', "sub2ind([3 4], 'a', 1)", 'sub2ind([3 4], 1i, 1)', 'sub2ind([3 4], 1)',
  '[r, c] = ind2sub([3 4], 8)', '[r, c] = ind2sub([3 4], [1 5; 9 12])', 'ind2sub([3 4], 8)', 'ind2sub([3 4], 13)', 'ind2sub([3 4], 0)', '[a, b, c] = ind2sub([3 4], 1)', '[r, c] = ind2sub([3 4], [])', 'ind2sub([3 4 5], 1)',
  'accumarray([1; 2; 1], [10; 20; 30])', 'accumarray([1; 2; 4], 1)', 'accumarray([1 1; 2 3; 1 1], [1 2 3])', 'accumarray([1; 2], [1; 2], [4 1])', 'accumarray([1; 2], [1; 2], [1 4])',
  'accumarray([1; 2], [1; 2], [1 1])', 'accumarray([1; 3], [1; 2], [], @max, -1)', 'accumarray([1; 3; 3], [1; 2; 5], [], @(v) numel(v))', 'accumarray([1; 1], [1; 2], [], @(v) v)', "accumarray([1; 1], [1; 2], [], @(v) 'a')",
  'accumarray([1; 1], [1; 2], [], 5)', 'accumarray([1; 1], [1; 2], [], @(v) 1i)', 'accumarray([1; 3], [1; 2], [], [], NaN)', 'accumarray([1; 3], [1; 2], [], [], [1 2])', "accumarray([1; 3], [1; 2], [], [], 'a')",
  'accumarray([1; 3], [1; 2], [], @(v) max(v) > 1)', 'accumarray([], [])', 'accumarray([0; 1], 1)', 'accumarray([1 2 3], 1)', 'accumarray([1; 2], [1 2 3])', 'accumarray([1; 2], [1 2; 3 4])', 'accumarray([2000 2000], 1)', 'accumarray([1; 2], -0)', 'accumarray([1; 2], [1; 2], [], {1})',
  'accumarray([1; 2; 1], true, [], @max)', 'accumarray([1; 3; 1], true, [], @max, false)', 'accumarray([1; 3; 1], true, [], @max, 0)', 'accumarray([1; 3; 1], [1; 2; 3], [], @max, true)',
  'accumarray([1; 3; 1], [1; 2; 3], [], [], true)', 'accumarray([1; 2; 1], true, [], @(v) v(1))', 'accumarray([1 1; 2 2], true, [], @any)', 'accumarray([1; 2; 1], [true; false; true])', 'accumarray([1; 2; 1], true, [], @sum)',
  'accumarray([1; 1], [1; 2], [], @(v) {1})', 'accumarray([1; 1], [1; 2], [], @(v) "a")', 'accumarray([1; 1], [NaN; 2], [], @(v) sum(v))',
  'ismember(3, [1 2 3])', '[t, k] = ismember([1 5 2; 2 2 9], [2 1 2])', 'ismember(NaN, NaN)', 'ismember(0, -0)', "ismember('b', 'abc')", "ismember('ab', {'a', 'ab'})", "ismember({'a', 'q'; 'c', ''}, {'a', 'c', ''})", 'ismember(["a" "z"], ["z" "y"])',
  'ismember("a", {\'a\'})', "ismember(1, {'a'})", 'ismember([1 2; 3 4], [3 4; 5 6], \'rows\')', "[t, k] = ismember([1 2; 3 4; 1 2], [3 4; 1 2], 'rows')", "ismember([1 2], [1 2 3], 'rows')", "ismember(1, 1, 'stable')", 'ismember(1, 1, 2)', "ismember({'a'}, {'a'}, 'rows')", 'ismember(1i, [1i 2])', 'ismember([], [1 2])', 'ismember([1 2], [])', 'ismember({1}, {1})', 'ismember(@sin, 1)', "ismember('a', [97 98])", 'ismember(true, [1 2])', "ismember(['ab'; 'cd'], {'ab'})", "ismember(struct('a', 1), 1)",
  'union([3 1 2], [2 5])', 'union([3; 1], [2 5])', '[c, a, b] = union([3 1 3], [2 1 5])', "[c, a, b] = union([3 1 3], [2 1 5], 'stable')", 'union([], [2 1])', 'union([], [])', 'union([1 NaN], [NaN 2])', 'union([0 1], [-0 2])', "union('hello', 'world')", "union({'b', 'a'}, {'c', 'a'})", "union({'b', 'a'}, 'c')", 'union(["b" "a"], "c")', "union([1 2; 3 4], [1 2; 0 9], 'rows')", "union([1 2; 3 4], [1 2 3], 'rows')", "union(1, 'a')", 'union(true, 1)', "union([1 2], [2 3], 'rows', 'stable')", "union([1 2], [2 3], 'rows', 'rows')", "union([1 2], [2 3], 'legacy')", 'union([1i 2], [2 1])', '[a, b, c, d] = union(1, 2)', 'union([true false], [true true])', "union({'a'}, {'b'}, 'rows')", 'union(1)',
  'intersect([5 1 3 3], [3 5 7])', '[c, a, b] = intersect([5 1 3 3], [3 5 7 5])', "[c, a, b] = intersect([5 1 3 3], [3 5 7], 'stable')", 'intersect([1 2], [3 4])', 'intersect([1; 2], [3 2])', "intersect({'a', 'b'}, {'b', 'c'})", "intersect([1 2; 3 4], [3 4; 5 6], 'rows')", 'intersect([NaN 1], [NaN 1])', 'intersect([], [])', 'intersect("a", ["b" "a"])', 'intersect([1i 2], [2 1])',
  'setdiff([5 4 3 3 1], [4 1])', '[c, a] = setdiff([5 4 3 3 1], [4 1])', "setdiff([5 4 3 3 1], [4 1], 'stable')", 'setdiff([1; 2], [2 3])', 'setdiff([1 2], [2; 3])', 'setdiff([NaN 1], [NaN 1])', "setdiff({'a', 'b'}, {'b'})", "setdiff('hello', 'l')", '[a, b, c] = setdiff(1, 2)', "setdiff([1 2; 3 4; 1 2], [3 4], 'rows')", 'setdiff([], 1)', "setdiff({'a', 1}, {'b'})", "setdiff({'a'}, 1)",
  'setxor([1 2 3], [3 4])', '[c, a, b] = setxor([5 1 2 2], [2 9 7 9])', "setxor([5 1 2], [2 9 7], 'stable')", "setxor([1 2; 3 4], [3 4; 5 6], 'rows')",
  'sortrows([3 1; 1 2; 2 0; 1 1])', '[B, k] = sortrows([3 1; 1 2; 2 0; 1 1])', 'sortrows([3 1; 1 2; 2 0; 1 1], 2)', 'sortrows([3 1; 1 2; 2 0; 1 1], -1)', 'sortrows([3 1; 1 2; 2 0; 1 1], [1 -2])', "sortrows([3 1; 1 2; 2 0], 'descend')", "sortrows([3 1; 1 2; 2 0], 2, 'descend')", 'sortrows([NaN 1; 1 2])', "sortrows([NaN 1; 1 2], 'descend')", "sortrows(['cab'; 'abc'])", 'sortrows([1 2], 3)', 'sortrows([1 2], 0)', "sortrows([1 2], 'up')", "sortrows([1 2], -1, 'ascend')", 'sortrows([1 2], 1, 2)', 'sortrows([])', 'sortrows([true false; false true])', "sortrows({'b'; 'a'})", 'sortrows(1i)', 'sortrows([1 2], [])', 'sortrows("a")',
  'magic(3)', 'magic(4)', 'magic(6)', 'magic(0)', 'magic(1)', 'magic(2)', 'magic(-1)', 'magic(2.5)', 'magic([1 2])', "magic('a')", 'magic(1001)', 'magic',
  'isvector([1 2])', 'isvector(5)', 'isvector([1 2; 3 4])', 'isvector([])', 'isvector(zeros(1, 0))', "isvector('abc')", 'isvector({1, 2})', 'isrow([1 2])', 'isrow([1; 2])', 'iscolumn([1; 2])', 'iscolumn("a")', 'isscalar(5)', 'isscalar([1 2])', "isscalar(struct('a', 1))", 'ismatrix([1 2])', 'ismatrix({})', 'isscalar(@sin)', 'isrow()',
  'eps', 'eps(1)', 'eps(1000)', 'eps(0)', 'eps([1 NaN Inf -8])', 'eps(realmax)', 'eps(realmin)', 'eps(1e-320)', 'eps(1i)', "eps('a')", 'eps(1, 2)', 'x = 2 * eps', 'eps()', 'realmax', 'realmin', 'realmax()', 'realmax(1)', '2 * realmax', 'realmin / 2 ^ 52',
  'randi(0)', 'randi([5 2])', 'randi(2.5)', 'randi([1 2 3])', "randi('a')", 'randi(5, 2.5)', 'randi(5, [2 3 4])', 'randi(5, 0)', 'randi(5, 2000, 2000)', 'randi()', 'randi(5, {1})', 'randi(1i)', 'randi',
  // A script may use the names for its own variables.
  'flip = 3', 'eps = 1e-6', 'union = [1 2 3]', 'realmax = 2',
];
for (const text of FIXED) session([text]);
session(['eps = 5', 'eps * 2', 'clear eps', 'eps']);
session(['f = @flip', 'f([1 2 3])', 'cellfun(@nnz, {[1 0], [2 3]})', 'arrayfun(@magic, 3)', "cellfun(@isrow, {[1 2], [1; 2]})"]);

for (let k = 0; k < 250; k++) {
  const [r, c] = shape();
  session([`A = ${mat(r, c, pick([few, plain, wide]))}`, 'a = nnz(A)', 'b = flip(A)', `c = flip(A, ${int(1, 2)})`, `d = rot90(A, ${int(-5, 5)})`, 'e = rot90(rot90(A), -1)', 'f = eps(A)', 'g = [isvector(A) isrow(A) iscolumn(A) isscalar(A) ismatrix(A)]']);
}
for (let k = 0; k < 150; k++) {
  const [m, n] = [int(1, 9), int(1, 9)];
  const [r, c] = shape();
  session([`i = ${mat(r, c, () => int(1, m))}`, `j = ${mat(r, c, () => int(1, n + (k % 10 === 0)))}`, `p = sub2ind([${m} ${n}], i, j)`, `[a, b] = ind2sub([${m} ${n}], p)`], 'index');
}
for (let k = 0; k < 300; k++) {
  const n = int(1, 12);
  const d = int(1, 2);
  const vals = k % 7 === 0 ? num(wide()) : mat(...pick([[n, 1], [1, n]]), k % 3 ? wide : few);
  const size = pick(['[]', d === 1 ? `[${int(3, 6)} 1]` : `[${int(3, 6)} ${int(3, 6)}]`]);
  const fun = pick(['[]', '@max', '@sum', '@(v) numel(v)', '@mean', '@(v) v(1)', '@(v) v(end)']);
  session([`s = ${mat(n, d, () => int(1, 5))}`, `v = ${vals}`, 'a = accumarray(s, v)', `b = accumarray(s, v, ${size})`, `c = accumarray(s, v, ${size}, ${fun}, ${pick(['0', 'NaN', '-1', '[]'])})`], 'group');
}
const SETS = ['union', 'intersect', 'setdiff', 'setxor'];
const texts = (n) => many(n, () => `'${pick(['a', 'b', 'ab', 'B', '', 'abc', 'é'])}'`);
for (let k = 0; k < 500; k++) {
  const f = pick([few, plain, plain, () => int(0, 40)]);
  const [a, b] = [shape(), shape()];
  const opt = pick(['', '', ", 'stable'", ", 'sorted'"]);
  session([`A = ${mat(...a, f)}`, `B = ${mat(...b, f)}`, '[t, k] = ismember(A, B)', ...SETS.map((s) => `[c, i${s === 'setdiff' ? '' : ', j'}] = ${s}(A, B${opt})`)], opt === ", 'stable'" ? 'stable' : 'sets');
}
for (let k = 0; k < 200; k++) {
  const w = int(1, 3);
  const f = k % 4 ? () => int(0, 2) : few;
  const opt = pick(['', ", 'stable'"]);
  session([`A = ${mat(int(1, 7), w, f)}`, `B = ${mat(int(1, 7), w, f)}`, "[t, k] = ismember(A, B, 'rows')", ...SETS.map((s) => `[c, i${s === 'setdiff' ? '' : ', j'}] = ${s}(A, B, 'rows'${opt})`)], 'rows');
}
for (let k = 0; k < 150; k++) {
  const list = (n) => (k % 3 ? `{${texts(n).join(', ')}}` : `string({${texts(n).join(', ')}})`);
  const opt = pick(['', ", 'stable'"]);
  session([`A = ${list(int(1, 6))}`, `B = ${list(int(1, 6))}${pick(['', ".'"])}`, '[t, k] = ismember(A, B)', ...SETS.map((s) => `[c, i${s === 'setdiff' ? '' : ', j'}] = ${s}(A, B${opt})`)], 'texts');
}
for (let k = 0; k < 60; k++) {
  const z = () => pick(['1', '1i', '1+1i', '0', '2-1i', '-1', 'NaN']);
  const list = (n) => `[${many(n, z).join(' ')}]`;
  session([`A = ${list(int(1, 6))}`, `B = ${list(int(1, 6))}`, '[t, k] = ismember(A, B)', ...SETS.map((s) => `[c, i] = ${s}(A, B)`)], 'complex');
}
for (let k = 0; k < 250; k++) {
  const [r, c] = [int(1, 9), int(1, 4)];
  const cols = many(int(1, c), () => int(1, c) * pick([1, -1]));
  session([`A = ${mat(r, c, pick([few, () => int(0, 2), wide]))}`, '[a, k] = sortrows(A)', `[b, k] = sortrows(A, [${cols.join(' ')}])`, "[d, k] = sortrows(A, 'descend')", `[e, k] = sortrows(A, [${cols.map(Math.abs).join(' ')}], '${pick(['ascend', 'descend'])}')`], 'rowsort');
}
for (let n = 0; n < 31; n++) session([`M = magic(${n})`], 'magic');
session(['s = sum(magic(1000)) == 500000500', 'nnz(s)', 'nnz(sum(magic(998), 2) == 998 * (998 ^ 2 + 1) / 2)']);
for (let k = 0; k < 80; k++) {
  const lo = pick([1, 0, -5, int(-1000, 1000), -(2 ** 40)]);
  const hi = lo + pick([0, 1, 5, 99, 2 ** 41]);
  session([`rng(${k})`, `a = randi([${lo} ${hi}], 3, 4)`, `b = randi(${int(1, 50)}, 1, 6)`, 'c = randi(6)', 'd = randi(9, 2)', 'e = randi([0 1], [2 5])', 'f = rand'], 'randi');
}

// D18 of the first review (alisti/full-revision-1.md, chapter 9.3): the conventions that follow MATLAB. Each list is a
// group of lines typed in MATLAB R2026b; test_matlab.py holds the values it gave for some of them.
for (const lines of [["size(intersect({}, {'a'}))"],
  ["size(setdiff({}, {'a'}))"],
  ["size(union([], [2 1], 'stable'))"],
  ["size(union(zeros(1,0), []))"],
  ["size(union('', ''))"],
  ["size(intersect('ab', ''))"],
  ["size(setdiff('', 'ab'))"],
  ["size(union({}, {}))"],
  ["size(setxor({}, {}))"],
  ["size(intersect(5, []))"],
  ["size(intersect([], 5))"],
  ["size(unique([]))"],
  ["size(unique(zeros(1,0)))"],
  ["size(unique(zeros(0,1)))"],
  ["size(unique(zeros(0,3)))"],
  ["size(unique([1 2;3 4]))"],
  ["size(unique([3 1 2]))"],
  ["size(unique(''))"],
  ["size(unique({}))"],
  ["size(union([], [2 1]))"],
  ["size(union([2 1], []))"],
  ["size(union(zeros(1,0), [2 1]))"],
  ["size(union([], []))"],
  ["size(union([1 2], [3;4]))"],
  ["size(union([1;2], [3;4]))"],
  ["size(union('', 'ab'))"],
  ["size(intersect([], [1 2]))"],
  ["size(intersect([1 2], [3 4]))"],
  ["size(intersect([1 2]', [1 2]))"],
  ["size(intersect([1 2], []))"],
  ["size(intersect([1;2], [3;4]))"],
  ["size(intersect([], []))"],
  ["size(setdiff([1 2 3], []))"],
  ["size(setdiff([], [1 2]))"],
  ["size(setdiff([1 2 3], [1 2 3]))"],
  ["size(setdiff([1;2;3], [1;2;3]))"],
  ["size(setdiff([1 2 3], [1;2]))"],
  ["size(setdiff([1 2 3]', [1 2]))"],
  ["size(setdiff([1 2; 3 4], 1))"],
  ["size(setdiff(zeros(1,0), [1 2]))"],
  ["size(setxor([], []))"],
  ["size(setxor([1 2], [1 2]))"],
  ["size(setxor([1 2], []))"],
  ["size(setxor([], [1 2]))"],
  ["size(setxor([1 2]', [3 4]))"],
  ["size(setxor([1;2], [1;2]))"],
  ["size(unique([1 2; 3 4], 'rows'))"],
  ["size(unique(zeros(0,3), 'rows'))"],
  ["size(union([1 2], [1 2; 3 4]))"]]) session(lines);
