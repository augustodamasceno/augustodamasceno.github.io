/*
  Alisti Strings Battery

  Copyright (c) 2026, Augusto Damasceno.
  All rights reserved.

  SPDX-License-Identifier: BSD-2-Clause
*/
/* Battery for alisti/src/strings.js. Output: strings.json. Checked by test_strings.py. */
const { evaluate } = Alisti.engine;
const { create } = Alisti.workspace;
// Lines run one after the other in one workspace, and what each gives.
const session = (lines) => {
  const ws = create();
  record('session', lines, lines.map((text) => attempt(() => encodeStatement(text, evaluate(text, ws)))));
};

// The examples of MATLAB's documentation. test_strings.py holds the results the pages print.
for (const line of ["strrep('abc 2 def 22 ghi 222 jkl 2222', '22', '*')", "replace('abc 2 def 22 ghi 222 jkl 2222', '22', '*')",
  "strfind('abc 2 def 22 ghi 222 jkl 2222', '22')", "strcat('Good', 'morning')", "strcat({'abcde', 'fghi'}, {'jkl', 'mn'})",
  'strcat(["John ", "Mary "], ["Smith", "Jones"])', "strsplit('bacon, lettuce, and tomato', {', ', ',', ', and '})",
  "strsplit('bacon, lettuce, and tomato', {', and ', ', '})", "strjoin({'one', 'two', 'three'}, {' + ', ' = '})",
  "strjoin({'Newton', 'Gauss', 'Euclid', 'Lagrange'}, ', ')", "strcmp('upon', {'Once', 'upon'; 'a', 'time'})",
  "strcmp({'Time', 'flies', 'when'; 'you''re', 'having', 'fun.'}, {'Time', 'drags', 'when'; 'you''re', 'anxiously', 'waiting.'})",
  'strcmp(["A" "bc"; "def" "G"], ["B" "c"; "def" "G"])', "strcmpi('once', {'Once', 'upon'; 'a', 'time'})",
  "strcmpi({'Tinker', 'Tailor'; '  Soldier', 'Spy'}, {'Tinker', 'Baker'; 'Soldier', 'SPY'})",
  "strncmp('Kansas City, KS', 'Kansas City, MO', 11)", 'strncmp(["Jacques"; "Jean"; "Jeanne"; "Jean-Luc"; "Julie"], "Jean", 4)', "strncmp('a', 'b', 0)",
  "strfind({'How much wood would a woodchuck chuck'; 'if a woodchuck could chuck wood?'}, 'wood')",
  'contains(["Mary Ann Jones", "Christopher Matthew Burns", "John Paul Smith"], ["Ann", "Paul"])',
  'contains(["Anne" "Elizabeth" "Marianne" "Tracy"], "anne", \'IgnoreCase\', true)', "contains('abc', '')",
  'startsWith(["abstract.docx" "data.tar.gz" "mycode.m" "results.ptx"], ["abstract" "data"])',
  'endsWith(["data.tar.gz" "mycode.m" "outputs.xlsx" "results.pptx"], [".docx" ".xlsx" ".gz"])',
  "int2str([5 10 20; 100 200 400])", "int2str(3.14159)", "int2str(256)", "mat2str([3.85 2.91; 7.74 8.99])", "mat2str([3.1416 2.7183], 3)",
  "isequal('A', 65)", 'isequal("foo", \'foo\')', "isequal([1 NaN NaN], [1 NaN NaN])", "isequal(struct('a', 1, 'b', 2), struct('b', 2, 'a', 1))",
  "strtrim({'     Trim leading whitespace'; 'Trim trailing whitespace     '})", "class(@sin)", "iscellstr({'red', 'blue', 1})", "isnumeric([NaN NaN])"]) {
  record('matlab', line, attempt(() => encodeStatement(line, evaluate(line, create()))));
}

// Every letter from 0 to 65535 in the other case: the ones that change, as [letter, new letter].
for (const name of ['upper', 'lower']) {
  const all = new Alisti.matrix.Mat(1, 65536, Float64Array.from({ length: 65536 }, (_, i) => i), true);
  const [out] = Alisti.strings.run(name, [all], () => {});
  record('case', name, Array.from(out.data, (c, i) => [i, c]).filter(([i, c]) => i !== c));
}
// The letters strtrim takes away.
record('trim', null, Array.from({ length: 65536 }, (_, i) => i).filter((i) => {
  const [out] = Alisti.strings.run('strtrim', [Alisti.matrix.text(String.fromCharCode(i, 97, i))], () => {});
  return out.cols === 1;
}));

// Each function on each kind of value, in each place.
const KINDS = ["'ab'", "''", "['ab'; 'cd']", 'zeros(1, 0)', '"ab"', '""', '["ab" "b"; "" "a"]', "{'ab', 'b'; '', 'a'}", '{}', "{'ab'}", "{'ab', 5}", "{['a'; 'b']}", '{"ab"}',
  'string(NaN)', '["ab" string(NaN)]', '5', '[1 2]', '[]', 'true', '2i', '@sin', '@(x) x', "struct('a', 'ab')", 'NaN', "sprintf('')"];
for (const [name, [fewest, most]] of Object.entries(Alisti.strings.FUNCTIONS)) {
  const good = name === 'strncmp' ? ["'ab'", "'ab'", '2'] : ["'ab'", "'b'", "'x'"];
  const lines = [name + '()', name, ...[1, 2, 3, 4, 5].map((n) => name + '(' + Array(n).fill("'a'").join(', ') + ')'), '[a, b] = ' + name + '(' + good.slice(0, fewest).join(', ') + ')'];
  for (let i = 0; i < Math.min(most, 3); i++) {
    for (const v of KINDS) lines.push(name + '(' + good.slice(0, Math.max(fewest, i + 1)).map((g, j) => (j === i ? v : g)).join(', ') + ')');
  }
  if (fewest > 1 || name === 'strcat') for (const v of KINDS) for (const w of KINDS) lines.push(name + '(' + [v, w, ...good.slice(2, fewest)].join(', ') + ')');
  session(lines);
}

// Rules with more than one part.
session(["strtrim(sprintf(' \\t a b \\n'))", "strtrim(['  a '; ' bc '])", "strtrim(['   '; '   '])", "strtrim([' a'; 'b '])", "strtrim('   ')", "strtrim(char([160 97 160]))", 'strtrim(char([8195 97 12288 0]))',
  "strcat('a ', 'b ')", "strcat({'a '}, 'b ')", 'strcat("a ", \'b \')', "strcat(' a', sprintf('\\t'), 'b')", "strcat('a', {'b', 'c'; 'd', 'e'}, \"f\")", "strcat({'a', 'b'}, {'c'; 'd'})", "strcat({'a', 'b'}, {})", "strcat({}, 'a')", "strcat('a', 'b', 'c', 'd')", "strcat({'a'}, {'b'})", 'strcat(["a" "b"], {\'c\', \'d\'})',
  "strrep('ababa', 'aba', 'X')", "strrep('abc', 'b', \"X\")", "strrep({'abc', 'bcd'}, \"b\", 'X')", "strrep('', 'b', \"X\")", "strrep('abc', \"\", \"X\")", "strrep({}, 'b', \"X\")", "strrep('aaaa', 'aa', 'b')", "strrep('aXbXc', 'X', '')", "strrep('abc', 'abcd', 'x')", "strrep('a.b', '.', '\\n')", "strrep({'one two', 'two'}, 'two', '2')", 'strrep(["a b" "b"], "b", \'c\')', "strrep('a$b', '$', '$&')",
  "replace('abcabc', {'a', 'ab'}, 'x')", "replace('abcabc', {'ab', 'a'}, 'x')", "replace('abcabc', {'a', 'c'}, {'1', '2'})", "replace('abc', {'a', 'c'}, {'1'; '2'})", "replace('abc', {'a', 'c'}, {'1', '2', '3'})", "replace('abc', {}, 'x')", "replace('abc', {}, {})", "replace(\"abc\", [\"a\" \"c\"], [\"c\" \"a\"])", "replace('a+b', '+', '$1')"]);
session(["strsplit('The rain in Spain stays mainly in the plain.', {' ', 'ain'}, 'CollapseDelimiters', true)", "[c, m] = strsplit('a,,b', ',')", "[c, m] = strsplit('a,,b', ',', 'CollapseDelimiters', false)", "[c, m] = strsplit(',a,', ',')", "strsplit('')", 'strsplit("")', '[c, m] = strsplit("a b  c")',
  "strsplit(sprintf('a\\tb\\nc d'))", "strsplit(sprintf('a\\tb'), '\\t')", "strsplit('a\\b', '\\')", "strsplit('a\\tb', '\\\\')", "strsplit('a.b', '.')", "strsplit('abc', {})", "strsplit('abc', '')", "strsplit('abc', {'b', ''})", "strsplit('abc', 'b', 'collapsedelimiters', 0)", "strsplit('abc', 'b', 'Collapse', 0)", "strsplit('abc', 'b', 'CollapseDelimiters', 2)", "strsplit('a b', 'CollapseDelimiters', false)", "strsplit('a  b', 'CollapseDelimiters', false)", "strsplit('abc', 'b', 'CollapseDelimiters')", "[a, b, c] = strsplit('a b')", "strsplit('aabab', {'a', 'ab'})", "strsplit('aabab', {'ab', 'a'})", "c = strsplit('1 2 3')", 'str2double(string(c{2}))', "numel(strsplit('a b c'))"]);
session(["strjoin({'a', 'b', 'c'})", "strjoin({'a'; 'b'}, ', ')", "strjoin({'a', 'b'; 'c', 'd'}, '-')", 'strjoin(["a" "b"])', 'strjoin(["a"; "b"])', 'strjoin(["a" "b"], \'\\t\')', "strjoin({'a', 'b'}, {'\\n'})", "strjoin({'a', 'b'}, {})", "strjoin({'a'}, {})", "strjoin({}, {})", 'strjoin({})', "strjoin({''})", "strjoin({'a', 'b', 'c'}, {'1'; '2'})", 'strjoin({\'a\', \'b\', \'c\'}, ["1" "2"])', "strjoin({'a', 'b'}, '')", 'strjoin(["a" string(NaN)])', "strjoin(fieldnames(struct('x', 1, 'y', 2)), ', ')",
  "strcmp('', '')", "strcmp('', sprintf(''))", 'strcmp("", sprintf(\'\'))', "strcmp({''}, sprintf(''))", "strcmp(['ab'; 'cd'], ['ab'; 'cd'])", "strcmp(['ab'; 'cd'], ['ab'; 'ce'])", "strcmp(['ab'; 'cd'], {'ab'; 'cd'})", "strcmp({['a'; 'b']}, {['a'; 'b']})", "strcmp({'a', 'b'}, {'a'; 'b'})", "strcmpi('ÁÇ', 'áç')", "strncmp('ab', 'ab', 5)", "strncmp('ab', 'abc', 5)", "strncmp('ab', 'b', -1)", "strncmp('ab', 'ab', 1.5)", "strncmp('ab', 'ab', Inf)", "strncmp({'abc', 'abd', 'x'}, 'abz', 2)", "strncmp(['a'; 'b'], 'a', 1)", "strncmp({['a'; 'b'], 'a'}, 'a', 1)",
  "strfind('aaa', 'aa')", "strfind('abc', 'c')", "strfind('abc', 'd')", 'strfind(["aba" "b"], \'a\')', "k = strfind('hello', 'l')", 'k(1)', "contains('Hello', 'hello', 'IgnoreCase', true)", "contains('Hello', 'hello', 'IgnoreCase', false)", "contains('Hello', 'hello', 'ignore', true)", "contains('Hello', 'hello', 'IgnoreCase')", "contains('a', {})", "startsWith('', '')", "endsWith('abc', {'c', 'x'}, 'IgnoreCase', 1)", "contains({'ab', 'c'}, 'b')", "if contains('abc', 'b'), x = 1, end"]);
session(['int2str(2.5)', 'int2str(3.5)', 'int2str(-0.3)', 'int2str(1e20)', 'int2str([])', 'int2str([1.4 -2.6; NaN Inf])', 'int2str(true)', 'int2str(-Inf)', 'int2str([1; 100])', "['x' int2str(7)]", 'mat2str(pi)', 'mat2str(pi, 4)', "mat2str(pi, 4, 'class')", "mat2str(pi, 'class')", "mat2str(pi, 'x')", "mat2str(pi, 'class', 4)", 'mat2str(pi, 0)', 'mat2str(pi, 2.5)', 'mat2str(pi, 100)', 'mat2str(pi, 101)', 'mat2str([1 2; 3 4] > 2)', 'mat2str(true)', 'mat2str([])', 'mat2str(zeros(0, 3))', 'mat2str(1 > [])', "mat2str('it''s')", "mat2str(['ab'; 'cd'])", 'mat2str("say ""hi""")', 'mat2str(["a" "b"; "c" "d"])', 'mat2str([1+2i 3])', 'mat2str(complex(1, -0))', 'mat2str(complex(NaN, 1))', 'mat2str([1 NaN; Inf -Inf])', 'mat2str(-0)', 'mat2str(1e20)', 'mat2str([1; 2; 3])', 'mat2str(0.1 + 0.2, 17)', 'mat2str(1e-5)', "mat2str(sprintf(''))"]);
session(['f = @(x) x', 'g = f', 'isequal(f, g)', 'isequal(@sin, @sin)', 'isequal(@sin, @cos)', 'isequal(@sin, f)', 'isequal(f, 1)', 'isequal({1, @sin}, {1, @sin})', "isequal({1, 'a', [1 2]}, {1, 'a', [1 2]})", "isequal({1, 'a'}, {1; 'a'})", "isequal({1, {2, 'x'}}, {1, {2, 'x'}})", 'isequal({1}, {NaN})', 'isequal(0, -0)', 'isequal(1, true, 1+0i)', 'isequal(1, 1, 2)', 'isequal([1 2], [1; 2])', 'isequal([], {})', "isequal([], '')", "isequal(zeros(1, 0), [])", "isequal('', \"\")", 'isequal("a", "a", \'a\')', 'isequal(["a" "b"], ["a" "b"])', 'isequal(["a" "b"], {\'a\', \'b\'})', 'isequal("5", 5)', 'isequal(string(NaN), string(NaN))', 'isequal(1i, 1i)', 'isequal(1i, 1)', "isequal('ab', [97 98])", "isequal(struct('a', {1, 2}), struct('a', {1, 2}))", "isequal(struct('a', 1), struct('b', 1))", "isequal(struct('a', NaN), struct('a', NaN))", "isequal(struct('a', {}), struct('a', {}))", "isequal(struct('a', @(x) x), struct('a', @(x) x))",
  "c = {'b', 'a'}", 'class(c)', 'class(c{1})', 'class(1 > 0)', 'class("a")', 'class(struct())', 'class(1i)', 'class([])', "cellfun(@class, {1, 'a', true}, 'UniformOutput', false)", 'cellfun(@ischar, c)', 'iscellstr(c)', "upper(c{:})", "strcat(c{:})", "isequal(c{:})", "class = 5", "upper('straße ŉ')", "lower('ÀÉÎ ΣΔ İ')", "upper(['ab'; 'cd'])", 'upper({})', "upper(sprintf(''))", "size(upper(sprintf('')))"]);

// Random text in random calls.
const word = () => Array.from({ length: pick([0, 1, 1, 2, 3, 5, 8]) }, () => pick(['a', 'a', 'b', 'b', 'A', 'B', ' ', ',', '.', 'ab', 'é', '\\', 'n'])).join('');
const single = () => (random() < 0.7 ? "'" + word() + "'" : '"' + word() + '"');
const many = () => {
  const [r, c, q] = [int(1, 2), int(1, 3), pick(["'", '"'])];
  const rows = Array.from({ length: r }, () => Array.from({ length: c }, () => q + word() + q).join(', ')).join('; ');
  return q === "'" ? '{' + rows + '}' : '[' + rows + ']';
};
const any = () => (random() < 0.6 ? single() : random() < 0.95 ? many() : pick(KINDS));
const FNS = [() => pick(['upper', 'lower', 'strtrim', 'strjoin', 'strsplit', 'mat2str', 'class', 'iscellstr']) + '(' + any() + ')', () => 'strcat(' + Array.from({ length: int(2, 4) }, any).join(', ') + ')',
  () => pick(['strrep', 'replace']) + '(' + [any(), single(), single()].join(', ') + ')', () => 'replace(' + [any(), many(), pick([single, many])()].join(', ') + ')', () => '[c, m] = strsplit(' + single() + ', ' + any() + pick(['', ", 'CollapseDelimiters', false"]) + ')',
  () => 'strjoin(' + many() + ', ' + any() + ')', () => pick(['strcmp', 'strcmpi', 'isequal']) + '(' + any() + ', ' + any() + ')', () => 'strncmp(' + any() + ', ' + any() + ', ' + int(-1, 4) + ')', () => 'strfind(' + any() + ', ' + single() + ')',
  () => pick(['contains', 'startsWith', 'endsWith']) + '(' + any() + ', ' + any() + pick(['', '', ", 'IgnoreCase', true"]) + ')'];
for (let n = 0; n < 300; n++) session(Array.from({ length: 20 }, () => pick(FNS)()));

// mat2str(A, 17) is code that gives A back bit for bit, and mat2str(A) has 15 digits.
const real = () => pick([() => pick(SPECIAL), anyDouble, () => int(-100, 100), () => random() * 10 ** int(-8, 8)])();
for (let n = 0; n < 1500; n++) {
  const [r, c] = [int(0, 3), int(0, 4)];
  const size = r * c;
  let v = Alisti.matrix.tidy(new Alisti.matrix.Mat(r, c, Float64Array.from({ length: size }, real)));
  if (n % 5 === 4 && size) {
    const part = () => (int(0, 1) ? 1 : -1) * (0.1 + random()) * 10 ** int(-20, 20);
    v = Alisti.matrix.cplx(r, c, Float64Array.from({ length: size }, part), Float64Array.from({ length: size }, part));
  }
  if (n % 5 === 3) v = new Alisti.matrix.Mat(r, c, Float64Array.from({ length: size }, () => int(0, 1)), false, true);
  const run = (...rest) => Alisti.matrix.string(Alisti.strings.run('mat2str', [v, ...rest], (code) => { throw new Error(code); })[0]);
  record('mat2str', enc(v), [run(), run(17), run(1 + (n % 20))]);
  record('digits', enc(v), 1 + (n % 20));
}

// D18 of the first review (alisti/full-revision-1.md, chapter 9.3): the conventions that follow MATLAB. Each list is a
// group of lines typed in MATLAB R2026b; test_matlab.py holds the values it gave for some of them.
for (const lines of [["str2double('1D+3')"],
  ["isequal('a', \"a\", 97)"],
  ["isequal(\"a\", 97)"],
  ["isequal([\"a\" \"b\"], {'a','b'})"],
  ["isequal([\"a\" \"b\"], {'a';'b'})"],
  ["isequal(\"1\", 1)"],
  ["isequal(\"a\", {'a'; 'b'})"],
  ["isequal(\"\", [])"],
  ["isequal(\"a\", {1})"],
  ["isequal(\"a\", {})"],
  ["isequal(@(x) x, @(x) x)"],
  ["isequal({'a','b'}, [\"a\" \"b\"])"],
  ["isequal({'a',1}, [\"a\" \"b\"])"],
  ["isequal(\"a\", {\"a\"})"],
  ["isequal(\"a\", 'a', {'a'})"],
  ["isequal(\"a\", \"a\", 1)"],
  ["f = @(x) x","s = struct()","s.f = f","c = {f}","g = f","h = @(x) x","[isequal(s.f, f) isequal(c{1}, f) isequal(g, f) isequal(h, f)]"],
  ["a = 1","f1 = @() a","f2 = f1","f3 = @() a","[isequal(f1, f2) isequal(f1, f3)]"],
  ["['<' mat2str([], 'class') '>']"],
  ["['<' mat2str(single([]), 'class') '>']"],
  ["['<' mat2str(true(0,0), 'class') '>']"],
  ["['<' mat2str(int8(zeros(0,3)), 'class') '>']"],
  ["['<' mat2str(false(1,0)) '>']"],
  ["['<' mat2str(false(0,3), 'class') '>']"],
  ["['<' mat2str(single(zeros(0,3)), 'class') '>']"],
  ["['<' mat2str(int8([]), 'class') '>']"],
  ["v = strcat(' ', ' ')","class(v)","size(v)"],
  ["v = strcat(\"\", 'a ')","class(v)","size(v)"],
  ["v = strcat('a ', \"\")","class(v)","size(v)"],
  ["v = strcat([\"a \" \"b \"], 'c ')","class(v)","size(v)"],
  ["v = strcat('a ', [\"b \" \"c \"])","class(v)","size(v)"],
  ["strcat('a ', \"b\")"],
  ["strcat({'a '}, 'b ')"],
  ["strcat('a ', 'b ')"],
  ["strcat(\"a \", \"b \")"],
  ["strcat('a ', {'b '})"],
  ["strcat('a', ' ')"],
  ["strcat(' a', 'b')"],
  ["strcat(['a ';'b '], 'c')"],
  ["strcat(\"a\", ' b ')"],
  ["strcat('a ', 'b', ' c ')"],
  ["strcat({'a ', 'b'}, 'c ')"],
  ["strcat('a', sprintf('\\t'), 'b')"],
  ["strcat('x ', 1)"],
  ["strcat()"],
  ["strcat('a ')"],
  ["strcat({'a '})"],
  ["isequal(\"a\", 1)"],
  ["isequal('a', 97)"],
  ["isequal(\"a\", 'a')"],
  ["isequal({1}, 1)"],
  ["isequal(struct('a', 1), 1)"],
  ["isequal(@sin, @sin)"],
  ["isequal({'a'}, \"a\")"],
  ["isequal(\"a\", {'a'})"],
  ["isequal(1, true)"],
  ["isequal([], '')"],
  ["isequal([], {})"],
  ["isequal(zeros(0,3), [])"],
  ["isequal(NaN, NaN)"],
  ["isequal(int8(1), 1)"],
  ["isequal(\"a\", \"a\", 'a')"],
  ["isequal(1, 1, 2)"],
  ["f = @(x) x","g = f","[isequal(f, f) isequal(f, g)]"],
  ["mat2str([])"],
  ["mat2str(zeros(0,3))"],
  ["mat2str(false(0,0))"],
  ["mat2str(true(0,0))"],
  ["mat2str(false(0,3))"],
  ["mat2str('')"],
  ["mat2str(single([]))"],
  ["mat2str(int8([]))"],
  ["mat2str(zeros(3,0))"]]) session(lines);
// ndims: 2 for every value, since a value here has rows and columns. The first lines were typed in MATLAB R2026b.
session(["r = ndims(5);","r = ndims([]);","r = ndims([1 2; 3 4]);","r = ndims('abc');","r = ndims({1, 2});","r = ndims(struct('a', 1));","r = ndims();","r = ndims(1, 2);","r = ndims(zeros(0, 3));","r = ndims(\"ab\");","r = ndims(true);","r = ndims(@sin);","r = ndims(int8([1 2]));","r = ndims(1+2i);","r = class(ndims(5));","r = double(r);","r = ndims(zeros(2, 3, 1));","r = ndims(ones(1, 1, 1));","[a, b] = ndims(5);","r = 1;","ndims('abc')","ndims(\"abc\")","ndims({1, 2})","ndims(struct('a', 1))","ndims(@sin)","ndims(int8([1 2]))","ndims(single(1))","ndims(true)","ndims(1i)","ndims(zeros(0, 3))","ndims([])","ndims()","ndims(1, 2)","class(ndims(int8(1)))","[a, b] = ndims(1)","ndims([\"a\" \"b\"; \"c\" \"d\"])"]);
