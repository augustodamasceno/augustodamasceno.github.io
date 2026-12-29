/*
  Alisti Cell Battery

  Copyright (c) 2026, Augusto Damasceno.
  All rights reserved.

  SPDX-License-Identifier: BSD-2-Clause
*/
/* Battery for alisti/src/cell.js, and for cell arrays and structs in engine.js, text.js and matrix.js. Output:
 * cell.json. Checked by test_cell.py. */
const { evaluate } = Alisti.engine;
const { create } = Alisti.workspace;
// Lines run one after the other in one workspace: what each gives, the variables at the end, and for each variable
// the code save writes and the value that code gives, which must be the same.
const session = (lines) => {
  const ws = create();
  const outs = lines.map((text) => attempt(() => encodeStatement(text, evaluate(text, ws))));
  const vars = ws.list().map((v) => [v.name, enc(v.value)]);
  record('session', lines, { outs, vars });
  // A handle comes back as other code than a value, so variables that hold one are left to test_engine.py.
  for (const v of ws.list()) {
    if (JSON.stringify(enc(v.value)).includes('"fn"')) continue;
    const src = Alisti.text.source(v.value);
    record('source', src, { before: enc(v.value), after: attempt(() => enc(evaluate(src, create()).value)) });
    record('pack', v.name, { before: enc(v.value), after: enc(Alisti.matrix.unpack(structuredClone(Alisti.matrix.pack(v.value)))) });
  }
};

// Cell arrays: making them, reading a place and a part, lists, assignment, deletion.
session(["c = {1, 'a'; [1 2], \"s\"}", 'c{2}', 'c{2, 1}', 'c{2, 1}(2)', 'c(1, :)', 'c(:)', 'c(end)', 'c{end}', 'c{end, 1}(end)',
  'c{:}', 'c{:, 1}', '[a, b] = c{:, 2}', '[a, b] = c{1}', '[a, b] = c{:}', '[a, ~] = c{1, :}', 'x = c{:}', 'c{5}', 'c{0}', 'c{1.5}',
  'c{3, 1}', 'c{1, 2, 3}', 'c{3, 1} = true', 'c{3, 1}', 'c{3, 2}', 'c(2, :) = []', 'c(1, 1) = []', 'c(:) = []', 'c']);
session(['x = {}', 'isempty(x)', 'size(x)', 'x{3} = 5', 'x(2) = []', 'x{end+1} = {}', 'x{end+1} = []', 'x(end+1) = {7}', 'x(1:2) = {0}',
  "x([1 3]) = {'a', 'b'}", 'x(1:3) = {1, 2}', 'x(2) = 5', 'x(2) = {}', 'x{2, 2} = 1', 'x(3, :) = x(1, :)', 'x{9}', 'x{20} = 1', "x'", 'numel(x)']);
session(['{}', '{1}', '{1 2}', '{1, 2; 3, 4}', '{1, 2; 3}', '{1; 2, 3}', '{[]}', '{{}}', '{{}, {}}', '{1 -2}', '{1 - 2}', '{1, -2}', "{1 'a'}",
  '{(1) (2)}', '{[1 2] [3 4]}', '{{1} {2}}', '{1;}', '{;}', '{1,}', '{,1}', '{1', '{1}}', '}', '{ }', '{1 2;}', '{1:3}', '{1 : 3}', '{~true}',
  '{true ~false}', '{@sin}', '{@sin @cos}', '{@(x) x + 1, 2}', '{@(x) x + 1 2}', '{@(x, y) [x y], 3}', "{'a' ; \"b\"}", '{3i}', '{ans{:}}', '{1}{1}',
  '{1}(1)', '({1})']);
session(['c = {1, {2, {3, {4, 5}}}}', 'c{2}', 'c{2}{2}', 'c{2}{2}{2}{1}', 'c{2}{2}{2}{1} = 40', 'c{2}{3} = 9', 'c{2}{2}(1) = []', 'c{1}{1}', 'c{1}{1} = 2',
  'c{2}{:}', '[c{2}{[1 3]}]', 'c{:}{1}', 'c{2}(1)', 'c{2}(1) = {8}', 'c{2}(1) = 8', 'c{4}.a.b{2} = 1', 'c{4}.a', 'c{4}.a.b{:}']);
session(['c = {4, 2, 8}', '[c{:}]', 'max([c{:}])', 'max(c{:})', 'max(c{1:2})', 'A = magicless', 'A = [1 2; 3 4]', 'A(c{2}, :)', 'A(c{1:2})', 'A(c{2}, c{2})',
  'A(c{2}, c{2}) = 7', 'zeros(c{1:2})', 'd = {c{:}, 1}', '{c{2:3}; c{1:2}}', 'e = {}', '[e{:}]', '{e{:}}', '{e{:}; 1}', 'max(e{:})', 'e{:}', 'numel(c{:})', 'x = [c{:}] * 2',
  'c{:} + 1', '-c{:}', 'c{1} + c{2}', 'c{1}:c{3}', "c{1}'", '~c{1}', 'c{1} && c{2}', 'c{:} && 1', 'c{:} = 1', 'c{[1 2]} = 3', 'c{[]} = 3', 'c{logical([0 1 0])} = 3']);
// Structs and struct arrays.
session(['s.a = 1', "s.b.c{2} = 'hi'", 's', 's.a', 's.b', 's.b.c', 's.b.c{2}', 's.b.c{end}(1)', 's.z', 's.a.b = 2', 's.a(3) = 5', 's.a(2)', 's.a(1) = []', 's.b = []', 's.b.d = 4',
  's(1)', 's(1).a', 's(2)', 's{1}', 's(1, 1).a = 9', "s.name = \"Ana\"", 's.f = @(x) x + 1', 's.f(3)', '[p, q] = s.f(3)', 's.f', 's.f()', 's.g = {@sin, @(t) t * 2}', 's.g{2}(4)', 's.g{2}(4)(1)']);
session(['s.a = 1', 's(3).a = 7', 's.a', '[s.a]', '{s.a}', 's(2)', 's(2).a', 's(2).b = 5', 's(1)', 's.b', 's(2) = []', 'numel(s)', 'size(s)', 's(end).a', 's(end+1).a = 2', 's(1:2)', 's(1:2).a',
  '[x, y] = s.a', '[x, y] = s(1:2).a', 's.a = 5', 's(1:2).a = 5', 's(1) = s(2)', "s(1) = struct('b', 1, 'a', 2)", "s(1) = struct('b', 1)", 's(1) = 5', 's(5) = s(1)', 's(:).a', 's(:, 2)', "s'", 's(2, 1).a = 3',
  's(1).a.b.c = 1', 's(1).a.b(3).c = 1', 's(1).a.b', 's(1).a.b.c', 's(4).a = []', 's(0).a = 1', 's(1.5).a = 1', 's(1, 2, 3).a = 1', 's().a = 1']);
session(["t = struct('a', 1, 'b', 'x')", "t = struct('a', {1, 2, 3}, 'b', 'x')", 't(2)', 't(3).a', "struct('a', {{1, 2}})", "struct('a', {5})", "struct('a', {})", "u = struct('a', {}, 'b', 1)", 'numel(u)', 'u(2).a = 1',
  "struct('a', {1, 2}, 'b', {3, 4, 5})", "struct('a', {1, 2}, 'b', {3; 4})", "struct('a')", 'struct(1, 2)', "struct('1a', 2)", "struct('a b', 2)", "struct('a', 1, 'a', 2)", "struct('end', 1)", "struct(\"a\", 1)",
  "struct('', 1)", 'struct()', 'struct', 'v = struct', 'v.x = 1', "struct('a', @sin)", "struct('a', {{}})", "struct('a', [])", "struct('_a', 1)", "struct('A1_', 1)", "struct(['a'; 'b'], 1)"]);
session(["n = 'fld'", 'r.(n) = 4', 'r.(n)', "r.('b') = 2", "r.([n 'x']) = 3", 'r.(1)', "r.('9')", "r.('') = 1", 'r.("s") = 1', "r.('zz')", "r.(n)(2) = 7", 'r.(n)(end)', 'r . fld', 'r. fld', 'r .fld', 'r.fld .^ 2', "r.fld'", "r.fld.'",
  '[r.fld 1]', '[r.b -1]', '[r.b - 1]', '[r.b (1)]', '{r.b {1}}', '[r .b]', 'r.b.', 'r..b', 'r.1', 'r.(', 'r.()', 'r.b(1).c', 'r.end = 1', 'r.if = 2', '5.a', '(r).b']);
session(["s = struct('a', {1, 2}, 'b', {'p', 'q'})", 'fieldnames(s)', "isfield(s, 'a')", "isfield(s, 'z')", "isfield(s, {'a', 'z'; 1, 'b'})", 'isfield(s, ["a" "b" "c"])', 'isfield(s, 1)', "isfield(5, 'a')", "isfield({1}, 'a')", "rmfield(s, 'a')", "rmfield(s, {'a', 'b'})",
  "rmfield(s, 'z')", 'rmfield(s, 1)', "rmfield(5, 'a')", 'rmfield(s, ["a" "b"])', 'fieldnames(5)', 'fieldnames(rmfield(s, {\'a\', \'b\'}))', 'isstruct(s)', 'isstruct(5)', 'isstruct({})', 'iscell(s)', 'iscell({})', 'iscell(1)', 'iscell(@sin)', 'isstruct(s(1))',
  'fieldnames()', 'fieldnames(s, 1)', "isfield(s)", 'iscell()', 'isstruct(1, 2)', 'rmfield(s)', "s = rmfield(s, 'a')", 's.b', "f = fieldnames(s)", 'f{1}']);
// cellfun, num2cell and cell.
session(["c = {1, [1 2], 'abc', {}}", 'cellfun(@numel, c)', 'cellfun(@isempty, c)', 'cellfun(@(x) numel(x) * 2, c)', "cellfun(@(x) x, c, 'UniformOutput', false)", "cellfun(@(x) x, c)", "cellfun(@iscell, c)", "cellfun(@(x) 'k', c)", 'cellfun(@size, c)', "[a, b] = cellfun(@size, c)",
  "[a, b] = cellfun(@max, {[1 5 2], [9 3]})", "[a, b] = cellfun(@max, {[1 5 2], [9 3]}, 'UniformOutput', false)", 'cellfun(@(x, y) x + y, {1, 2}, {3, 4})', 'cellfun(@(x, y) x + y, {1, 2}, {3; 4})', 'cellfun(@(x, y) x + y, {1, 2}, {3})', 'cellfun(@numel, {})', 'cellfun(@numel, cell(0, 3))', "cellfun(@numel, {}, 'UniformOutput', false)",
  "cellfun(@numel, c, 'uniformoutput', true)", "cellfun(@numel, c, 'Uniform', false)", "cellfun(@numel, c, 'UniformOutput', 2)", "cellfun(@numel, c, 'UniformOutput', 'x')", "cellfun(@numel, c, 'UniformOutput')", "cellfun('isempty', c)", 'cellfun(@numel, 5)', 'cellfun(@numel)', 'cellfun(5, c)', 'cellfun(@(x) [], c)', 'cellfun(@(x) {x}, c)', 'cellfun(@(x) @sin, c)', 'cellfun(@(x) "s", c)',
  'cellfun(@(x) x, {1, true})', "cellfun(@(x) x, {'a', 1})", 'cellfun(@(x) x, {1, 2i})', 'cellfun(@(x) x, {1; 2; 3})', 'cellfun(@(x) x, {1 2; 3 4})', 'cellfun(@(x) x > 1, {1 2; 3 4})', "cellfun(@(x, y) [x y], {'a', 'b'}, {'c', 'd'}, 'UniformOutput', false)", 'cellfun(@foo, c)', 'cellfun(@(x) x + 1, {1, {2}})', 'k = 3', 'cellfun(@(x) x + k, {1, 2})', '[a, b] = cellfun(@numel, c)']);
// Strings from arrayfun, cellfun and structfun.
session(['arrayfun(@(x) string(x), 1:3)', 'arrayfun(@(x) "a", [1 2; 3 4])', 'cellfun(@string, {1, 2; 3, 4})', "cellfun(@(s) s + \"a\", {\"a\", 'b'})", 'x = arrayfun(@(x) "a", [])', 'class(x)', 'arrayfun(@(x) ["a" "b"], 1:2)', 'cellfun(@(s) s, {"a", 1})', "cellfun(@(s) s, {\"a\", 'b'})", 'arrayfun(@(s) strlength(s), ["ab" "c"])', 'arrayfun(@(s) s + "q", ["ab" "c"; "d" "ef"])', 'x = cellfun(@(s) string(missing), {1, 2})', 'ismissing(x)',
  "arrayfun(@(x) string(x), 1:2, 'UniformOutput', false)", "structfun(@(x) string(x), struct('a', 1, 'b', 2))", '[r, q] = arrayfun(@(x) deal(string(x), x), 1:2)', '[r, q] = arrayfun(@(x) deal(x, string(x)), [1; 2]);', 'class(q)', 'join(arrayfun(@(k) string(k ^ 2), 1:4), ", ")', 'structfun(@(s) s, struct(\'a\', "x", \'b\', 2))', 'arrayfun(@(x) string.empty, 1:2)']);
session(['num2cell([1 2; 3 4])', "num2cell('ab')", 'num2cell(["a" "b"])', 'num2cell([true false])', 'num2cell([1 2i])', 'num2cell(5)', 'num2cell([])', 'num2cell({1, 2})', 'num2cell(@sin)', "num2cell(struct('a', {1, 2}))", 'num2cell()', 'num2cell(1, 2)', 'cell(2)', 'cell(1, 3)', 'cell([2 1])', 'cell(0)', 'cell(0, 2)', 'cell(-1)', 'cell(1.5)',
  "cell('a')", 'cell({1})', 'cell()', 'cell', 'cell(1, 2, 3)', 'cell(1e4)', 'cell(true)', 'c = cell(2, 2)', 'c{2, 1} = 5', 'c{1}']);
// Functions that move the places of any array, joins and errors of the rest.
session(["c = {1, 'a', [1 2]}", "c'", "c.'", 'c(:)', 'reshape(c, 3, 1)', 'reshape(c, 2, 2)', 'repmat(c, 2, 1)', 'repmat({0}, 2, 3)', 'repmat(c, 0, 1)', 'fliplr(c)', "flipud(c')", 'circshift(c, 1)', 'circshift(c, 1, 1)', "circshift(c', -1)", 'size(c)', 'size(c, 2)', '[r, k] = size(c)', 'numel(c)', 'length(c)', 'isempty(c)', 'islogical(c)', 'horzcat(c, c)', 'vertcat(c, c)',
  '[c, 5]', '[c; c]', '[c; {1}]', '[c, {}]', '[c, []]', "[c, 'xyz']", '[5, c]', '[{1} 5 "s" @sin]', '[{1}, struct(\'a\', 1)]', '[{}, {}]', '[{}; 1]', '[c{1}, c]', 'disp(c)', 'disp(c);', 'horzcat({1}, 2)', 'vertcat({1}, {2, 3})']);
session(["s = struct('a', {1, 2}, 'b', 'x')", "[s, struct('b', 5, 'a', 6)]", "[s, struct('a', 5)]", '[s, 5]', '[s, []]', '[s; s]', '[s; s(1)]', "s'", 's(:)', 'reshape(s, 2, 1)', 'repmat(s(1), 2, 2)', 'fliplr(s)', 'circshift(s, 1)', 'size(s)', 'numel(s)', 'length(s)', 'isempty(s)', 'islogical(s)', 'horzcat(s, s)', 'disp(s)', '[s{:}]', "[s 'a']", '[s, "b"]', '[s, {1}]']);
session(['c = {1, 2}', 's.a = 1', ...['+', '-', '*', '/', '\\', '^', '.*', './', '.^', '==', '~=', '<', '<=', '>', '>=', '&', '|', '&&', '||', ':'].flatMap((op) => [`c ${op} 1`, `1 ${op} s`]), '-c', '+s', '~c', '~s', 'c + s', 's + @sin',
  'c + "a"', "c == 'a'", 'x(c)', 'ans(c)', 'ans(s)', 'x = 5', 'x(c) = 1', 'x(1) = c', 'x(1) = s', 'x{1} = 1', 'x.a = 1', 'x{1}', 'x.a', 'x(1).a', 'x(1){1}', 'x(1) = @sin', 'x(@sin)', 'x(2) = 3', 'c(1) = s', 'c(1) = @sin', 's(1) = c', 's(1) = @sin', "y = 'text'", 'y(1) = c', 'y = "s"', 'y(1) = s', 'y(1) = c',
  'y = @sin', 'y(1) = 2', 'y.a', 'y{1}', 'rng(c)', 'rng(s)', 'rng(@sin)', 'plot(c)', 'plot(1, s)', 'plot(@sin)', 'surf(c)', 'title(c)', 'hold(c)', 'xlim(c)', 'fzero(@(x) c, 1)', 'fzero(c, 1)', 'fzero(@(x) s, [0 1])', 'c.a', 'c.a = 1', 's{1} = 2', 's(1){1}']);
// Every other function refuses a cell array and a struct, in each place.
for (const table of ['NUMERIC', 'LOGIC', 'COMPLEX', 'BITS', 'ARRAY']) {
  for (const [name, [fewest]] of Object.entries(Alisti.engine[table])) {
    const rest = Array(Math.max(fewest, 1) - 1).fill(', 1').join('');
    session([`${name}({1}${rest})`, `${name}(struct('a', 1)${rest})`, ...(rest ? [`${name}(1${rest.slice(0, -1)}{})`] : [])]);
  }
}
session(['sum({1})', 'sort({2, 1})', "sort({'b', 'a'})", "unique({'b', 'a'})", 'max({1})', 'mean(struct())', 'find({1})', 'any({1})', 'cumsum({1})', 'sin({1})', 'round({1.5})', 'round(1.5, {1})', 'abs(struct())', "num2str({1})", "sprintf('%d', {1})", "string({'a'})", "char({'a', 'b'})", 'double({1})', 'linspace({1}, 2)', 'zeros({1})', 'reshape(1:4, {2}, 2)', 'repmat({1}, {2})',
  'size({1}, {1})', 'circshift({1}, {1})', "strlength({'a'})", 'fprintf({1})', 'isnan({1})', 'isequal({1}, {1})']);
// if, while and for work on columns, and mode has a third output.
session(['[m, f, c] = mode([1 1 2 2 3])', '[m, f, c] = mode([1 2; 1 3; 4 3])', '[m, f, c] = mode([1 2; 1 3; 4 3], 2)', '[m, f, c] = mode([])', '[m, f, c] = mode([NaN NaN])', '[m, f, c] = mode([0 -0 1])', '[m, f, c] = mode([3 1 2])', '[~, ~, c] = mode([5 NaN 5; 1 1 2], 2)', '[m, f, c, d] = mode(1)', 'c{1}', '[m, f, c] = mode(zeros(0, 3))', '[m, f, c] = mode(zeros(3, 0))']);
// Limits: values in all, and levels.
const limit = (lines) => {
  const ws = create();
  record('limit', lines, lines.map((text) => attempt(() => { evaluate(text, ws); return 'ok'; })));
};
limit(['c = {1}', ...Array(101).fill('c = {c};'), 'iscell(c)']);
limit(['c = {1, 2}', ...Array(20).fill('c = {c, c};'), 'numel(c)']);
limit(['x = zeros(1000, 900);', 'c = {x}; ', 'c{2} = x;', 'numel(c)', 's.a = x;', 's.b = x;', 'fieldnames(s)']);
// Handles keep the cells and structs they use; a name after a . is a field, not a variable.
session(['c = {5, 6}', 's.k = 7', 'k = 100', 'f = @(i) c{i} + s.k', 'c = 0', 's = 0', 'f(1)', 'f(2)', 'g = @() {1, 2}', 'g()', 'h = @(t) t.a * 2', "h(struct('a', 4))", 'h(3)', 'w = @(varname) varname.k', 'w(5)']);

// Random sessions: a few names, values of every kind, nested reads and writes. Many lines are errors, the same in both.
const value = (depth) => {
  const r = random();
  if (depth <= 0 || r < 0.35) return pick([String(int(-3, 9)), decimal(), "'ab'", "'x'", '"st"', '[]', '[1 2]', '[3; 4]', 'true', '2i', "''", '1:3', '[1 2; 3 4]']);
  if (r < 0.6) {
    const cols = int(1, 3);
    return `{${Array.from({ length: pick([1, 1, 2]) }, () => Array.from({ length: cols }, () => value(depth - 1)).join(', ')).join('; ')}}`;
  }
  if (r < 0.75) return `struct(${pick([['a'], ['a', 'b'], ['b', 'a'], ['k']]).map((f) => `'${f}', ${value(depth - 1)}`).join(', ')})`;
  if (r < 0.9) return place(depth - 1);
  return pick(['{}', 'cell(1, 2)', `[${place(0)}, ${value(depth - 1)}]`, `num2cell([4 5])`, `{${place(0)}}`]);
};
const step = (depth) => pick([
  () => `{${index(depth)}}`, () => `{${index(depth)}}`, () => `.${pick(['a', 'b', 'k'])}`, () => `.${pick(['a', 'b'])}`, () => `(${index(depth)}).${pick(['a', 'b'])}`,
  () => ".('a')"])();
const index = (depth) => pick([':', '1', '1', '2', '3', 'end', 'end', '1, 1', '1, 2', '2, :', ':, 1', '[1 2]', '1:2', 'end+1', depth > 0 ? 'x' : '1', '[]', 'true']);
const place = (depth) => {
  const name = pick(['c', 'd', 's', 't', 'x']);
  return name + Array.from({ length: int(0, 2) }, () => step(depth)).join('') + (random() < 0.15 ? `(${index(depth)})` : '');
};
const callOf = () => pick([
  () => `cellfun(@numel, ${place(1)})`, () => `cellfun(@(q) q, ${place(1)}, 'UniformOutput', false)`, () => `cellfun(@isempty, ${value(2)})`, () => `numel(${place(1)})`,
  () => `size(${place(1)})`, () => `isfield(${place(1)}, 'a')`, () => `fieldnames(${place(1)})`, () => `rmfield(${place(1)}, 'a')`, () => `num2cell(${place(1)})`,
  () => `[${place(1)}, ${place(1)}]`, () => `[${place(1)}; ${value(1)}]`, () => `{${place(1)}, ${place(1)}}`, () => `${place(1)}'`, () => `repmat(${place(1)}, 1, 2)`,
  () => `iscell(${place(1)})`, () => `isstruct(${place(1)})`, () => `isempty(${place(1)})`, () => `${place(1)} + 1`, () => `struct('a', ${place(1)}, 'b', ${value(1)})`, () => `fliplr(${place(1)})`])();
for (let n = 0; n < 700; n++) {
  const lines = ["c = {1, 'a', [1 2]};", `d = ${value(2)};`, "s = struct('a', 1, 'b', 'x');", "t = struct('a', {1, 2, 3}, 'b', {{1}, 'z', []});", `x = ${pick(['1', '2', '[1 2]', '[]'])};`];
  for (let k = int(4, 12); k > 0; k--) {
    lines.push(pick([
      () => `${place(1)} = ${value(2)}`, () => `${place(1)} = ${value(1)}`, () => `${place(1)} = []`, () => `${pick(['c', 'd', 's', 't'])}(${index(1)}) = ${pick([value(1), '[]', '{1}', 's', 't(1)', 'c(1)'])}`,
      () => place(1), () => place(2), () => `[p, q] = ${place(1)}`, callOf, callOf, () => `${pick(['c', 'd', 's', 't', 'x'])} = ${callOf()}`])());
  }
  session(lines);
}

// Phase 74: a list of places on the left, as in [c{:}] = deal(0) and [s.a] = f(x).
session(['c = cell(1, 3);', '[c{:}] = deal(0)', '[c{1:2}] = deal(1, 2)', '[c{[3 1]}] = deal(5, 6)', '[c{end+1}] = deal(7)', '[c{1:0}] = deal(5)', '[c{:}] = deal(1, 2)', 'c{:} = 5', 'c{1:2} = 5', '[c{:}] = 5', '[c{1}] = 5', '[c{2:3}] = max([3 9 2])', '[c{1:4}] = max([3 9 2])',
  'd = {4, 5, 6, 7};', '[c{:}] = d{:}', '[c{:}] = d{1:3}', '[c{1:2}] = d{:}', 'x = d{:}', 'x(2) = d{:}', 'x = d{[]}', '[a, b] = d{:}', '[x, c{1:2}, y] = deal(1, 2, 3, 4)', '[~, c{1:2}] = deal(1, 2, 3)', '[q{1:2}] = deal(1, 2)', '[w{:}] = deal(1)', 'e = {};', '[e{:}] = deal(1)', '[e{2, 1:2}] = deal(1, 2)',
  '[e{:, 2}] = deal(8, 9)', '[e{3, :}] = deal(8)', '[e{1, 1, 1:2}] = deal(8)', '[e{1:2}.a] = deal(8)', '[e{1.5}] = deal(1)', '[e{0:1}] = deal(1)']);
session(["s = struct('a', {1, 2, 3});", '[s.a] = deal(0)', "[s.b] = deal('x')", '[s(1:2).a] = deal(5, 6)', '[s([3 1]).a] = deal(7, 8)', '[s(5:6).a] = deal(9)', '[s(end+1).a] = deal(1)', '[s.a] = deal(1, 2)', '[s.a] = 5', '[s(2).a] = 5', 's.a = 5', 'v = num2cell(1:numel(s));', '[s.a] = v{:}', 't = s;', '[t.b] = s.a',
  "f = 'c';", '[s.(f)] = deal(4)', '[s.a.b] = deal(4)', '[s(1:2).c.d] = deal(4)', 'x = s.a', '[s(1).c(2), s(2).c] = deal(8, 9)', 'k = struct();', 'k.c = {1, 2};', '[k.c{:}] = deal(5)', '[k.c{2:4}] = deal(1, 2, 3)', '[k.d(1:2).z] = deal(1, 2)', '[n.a] = deal(1)', '[m(1:3).a] = deal(1)', 'z = struct([]);', '[z.a] = deal(1)']);
session(['c = {1, 2};', 'k = 1;', '[k, c{k}] = deal(2, 5)', '[c{1}, c{end+1}] = deal(5, 6)', '[c{end+1}, c{end+1}] = deal(7, 8)', 'x = [1 2];', '[k, x(k)] = deal(3, 5)', '[x(end+1), x(end+1)] = deal(5, 6)', '[a] = 5', '[a] = c{1}', '[a] = c', '[a, b] = c', '[a] = (max([1 2]))', '[a, b] = (max([1 2]))', '[a, b] = tic', '[a] = pi']);
for (let i = 0; i < 200; i++) {
  const n = int(1, 4);
  const place = () => pick([':', '1:2', '[2 1]', 'end', 'end+1', '1:0', '2:end', '[true false]', `${int(1, 5)}`]);
  const target = () => pick([() => `c{${place()}}`, () => `c{${place()}}`, () => `c{1, ${place()}}`, () => 's.a', () => `s(${place()}).a`, () => `s(${place()}).b`, () => 's.b', () => 'x', () => '~', () => `p.q{${place()}}`])();
  const right = () => pick([() => 'deal(7)', () => `deal(${Array.from({ length: int(1, 5) }, () => int(0, 9)).join(', ')})`, () => 'd{:}', () => `d{${place()}}`, () => 's.a', () => 'max([3 9 2])', () => 'size(ones(2, 3))', () => 'c{:}'])();
  session([`c = {${Array.from({ length: n }, () => int(0, 9)).join(', ')}};`, "s = struct('a', {1, 2});", 'd = {5, [1 2], \'a\'};', 'p.q = {1};', ...Array.from({ length: 5 }, () => `[${Array.from({ length: pick([1, 1, 2, 3]) }, target).join(', ')}] = ${right()}`)]);
}
