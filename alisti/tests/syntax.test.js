/*
  Alisti Syntax Battery

  Copyright (c) 2026, Augusto Damasceno.
  All rights reserved.

  SPDX-License-Identifier: BSD-2-Clause
*/
/* Battery for alisti/src/syntax.js. Output: syntax.json. Checked by test_syntax.py. */
const { tokenize, parse, show } = Alisti.syntax;
const tokens = (text) => attempt(() => tokenize(text).map((t) => [t.type, t.text, t.pos]));
const tree = (text) => attempt(() => show(parse(text)));

const HAND = [
  '1+2', '1 + 2 * 3', '(1 + 2) * 3', '2^3^2', '2**3**2', '-2^2', '2^-1', '-2^-2', '--2', '-+-2', '2*-3', '2/-3',
  '1-2-3', '8/4/2', '2*3/4*5', '1+2-3+4', '((((1))))', '2^(1+2)', '(2^3)^2', '-(2)', '2 ^ - 3 ^ 2', 'ans', 'ans*2',
  '−3 × 4 ÷ 2', '1.5e3+.5', '5.+1', '  7  ', '\t1\t+\n2', '1e', '2x', '2(3)', '(1)(2)', '()', '(', ')', '(1', '1)',
  '1+', '+', '*2', '2**', '2^^3', '2***3', '2* *3', '1 2', 'x y', '1..2', '1.2.3', '$', '2 $ 3', '2 € 3', '2 😀 3',
  '', '   ', 'sin(0)', 'a_b1 + _c', '2 ** 3', '_a = 2', '6 ÷ 3', '@(x, x) x', '@(end) 1', 'end + 1', 'x(end)', '@(x) x(end)', '2,5', '1_000', '0x10', '(((1+2)', '1+(2*(3-(4/(5^6))))', '+-+-+1',
  '1 + 2 )', '2 ^', '^2', '2 3 +', 'ans ^ ans ^ ans', '6.02214076e23 * 1.380649e-23',
  'sin(x)', 'sin (x)', 'sin(x)^2', '-sin(x)', 'atan2(1, 2)', 'atan2(1,2,3)', 'f()', 'f(,)', 'f(1,)', 'f(,1)', 'sin(1',
  'sin(1,', 'sin(', 'sin)', 'sqrt(sqrt(2))', 'hypot(3, 4) / 5', '2(3)', 'sin x', 'a = 2', 'a=2', 'a = ', '= 2',
  'a = b = 3', 'a == 2', 'a === 2', 'a =< b', '2 = a', '(a) = 2', 'a = sin(pi/2)', 'ans = ans + 1', 'a b = 2', 'a = 2,', '1, 2', 'f(a = 1)',
  // Vectors, element-wise operators and ; as in MATLAB.
  '[1 2 3]', '[1,2,3]', '[1, 2, 3]', '[1 -2]', '[1 - 2]', '[1 -2 + 3]', '[1 +2]', '[1 + 2]', '[a -b]', '[a - b]', '[]',
  '[ ]', '[1]', '[[1 2] 3]', '[1 (2)]', '[x (1)]', '[sin(1) 2]', '[sin (1) 2]', '[(1 -2)]', '[1 .5]', '[1 .*2]',
  '[1 2]+[3 4]', '[1\t2]', '[1,  2]', '[1 , 2]', '[ 1 2 ]', '[1 2', '[', ']', '[1,]', '[,1]', '[1,,2]', '[1;2]',
  '[1 2]]', 'x[1]', '[1][2]', '[(1 2)]', '[-1 -2]', '[1 2]*3', 'x .* y', 'x ./ y', 'x .^ 2', '2.*3', '2./3', '2.^3',
  // % starts a comment, as in MATLAB.
  '1 + 2 % three', 'a = 2; % two', '% only a comment', '1 + % comment', '[1 % 2]', 'sin(1 %)', 'x%y', '%', '', ' % a % b',
  '2. * 3', '1.5.*2', '-x.^2', 'x.^-1', 'x .^ y ^ 2', 'a .* b * c ./ d', '1 + 2;', 'a = 2;', '1;;', ';', '1; 2',
  'a = ;', '2 .* ', '.5.*.5', 'plot(x, y)', 'plot(x, sin(x));', 'linspace(0, 1, 5)', 'x(2)', '[x(1) x(2)]',
  // Matrices, ranges, transpose, : and end in an index, and x(i) = v, as in MATLAB.
  '[1 2; 3 4]', '[1, 2; 3, 4]', '[1 2;3 4]', '[1;2;3]', '[1;]', '[;1]', '[1;;2]', '[;]', '[1 2; 3 4;]', '[1;,2]',
  '[1 2; 3', '[[1 2]; [3 4]]', '[a; b c]', "x'", "x''", "x.'", "x '", "'a'", "[x' y']", "[x 'y']", "[1 2]'", "(1+2)'",
  "2'", "2.'", "x'*y", "-x'", "x'^2", "x^2'", "2^x'", "a.^b'", "x.'.", '1:5', '1:0.5:3', '1 : 5', 'a:b+1', '-1:1',
  '1:2:3:4', '1:', ':', '[1:3]', '[1:3 5]', '[1 :3]', 'x(:)', 'x(:, 1)', 'x(1, :)', 'x(:,:)', 'x(end)', 'x(end-1)',
  'x(2:end)', 'x(end, end)', 'x([1 end])', 'f(:', 'x(1)(2)', 'sin(:)', 'x(:)\'', 'x(1) = 2', 'x(1, 2) = 3',
  'x(:) = 0', 'x(2:end) = []', 'x(end+1) = 7;', 'x() = 1', 'x(1) = ', 'x(:) = :', '2(1) = 3', '(x)(1) = 2',
  'A = zeros(2, 3)', 'A(2, :) = [5 6 7]', 'rand', 'rng(1)', 'size(A, 1)', 'end', 'x(1:end/2)', '2^3^2', '2^-1^2',
  '-2^-2^2', 'a*b\'*c', 'x.^2.^3',
  // Several outputs, as in MATLAB: [m, i] = max(x), and ~ to skip one.
  '[m, i] = max(x)', '[m i] = max(x)', '[~, i] = max(x)', '[m, ~] = max(x);', '[~ ~] = f(x)', '[r,c]=size(A)',
  '[a] = f(x)', '[] = f(x)', '[a, ] = f(x)', '[a,, b] = f(x)', '[1, b] = f(x)', '[a(1), b] = f(x)', '[a, b] = ',
  '[a, b] = [1 2]', '[a, b]', '[a, b] == 1', '[a, b] + 1 = 2', '[a b', '~', 'x = ~1', '[1 ~2]', '[a, b] = c = 2',
  '[a; b] = f(x)', '[[a] b] = f(x)', '~ = 2', '[a ~b] = f(x)', '[a ~ b] = f(x)', '[ a , b ] = f(x)', '[a, b] = 1:3',
  '[a, b] = (f(x))', '[a, b]\' = f(x)', '[a, b](1) = 2', 'x([1 2]) = [3 4]', '[x(1) x(2)] = 5',
  // Text: char arrays in ' and strings in ", quotes doubled inside, and % or ; inside a text.
  "'abc'", "'it''s'", "''", "'a", "\"a", "'a''", "x = 'it", "[a 'b]", "'a' 'b'", "'a'b", "x = 'hi'", "[a 'b']", "[a' 'b']", "['a' 'b'; 'cd']", "['a', 66]", "'a'''", "'%d' % comment", "sprintf('%d; %d', 1, 2)", "\"abc\"", "\"say \"\"hi\"\"\"", "\"\"", "x = \"hi\" % c", "'a'.'", "'a''b'", "a = 'x';b='y'", "disp('hello, world')", "'é😀'", "'a' + 1", "s(1)'", "'tab\there'", "[x' y']", "[x 'y']", "f('a', \"b\")", "'%'", "\"'\"", "'\"'", "x = '';", "['ab';'cd']'", "s(end:-1:1)", "'a':'e'", "[\"a\" \"b\"]", "x '", "x.'.",
  // Logic, as MATLAB: comparisons bind looser than : and +, then & | && ||; ~ is not.
  'a == b', 'a ~= b', 'a < b', 'a <= b', 'a > b', 'a >= b', 'a & b', 'a | b', 'a && b', 'a || b', '~a', '~~a', '~a == b',
  '1:3 == 1:3', 'a + 1 > b * 2', 'a < b < c', 'a == b == c', 'a & b | c', 'a | b & c', 'a || b && c', 'a && b || c',
  'a & b && c | d', 'x(x > 0)', 'x(x > 0 & x < 5) = 0', '[a == b, c]', '[a ~= b]', '[a ~=b]', '[a ~b]', '[a ~ b]', '[1 <2]',
  '-a < -b', 'a^~b', '2^~0', '~-1', '-~1', "x' == y'", 'a = b == c', 'a == (b = c)', 'a =< b', 'a => b', 'a = = b',
  'a === b', 'a &&& b', 'a ||| b', 'a ~', 'a <', '&a', '|a', '== a', '~(a > b)', 'f(a > b, ~c)', '[~a, b] = f(x)', 'a<>b',
  'x(end) > x(1)', 'any(x == 2) || all(y)', 'a<=b', 'a>=-1', 'a~=~b', '[a<b c>d]', '[a < b; c > d]',
  // Handles: @name and @(params) body. The body takes the rest of the expression, as MATLAB.
  '@sin', 'f = @sin', 'f = @(x) x.^2 + 1', 'f = @(x, y) x + y', 'f = @() 7', 'f = @(x)x', 'g = @(x) f(x) * 2',
  'h = @(x) x > 0 & x < 1', 'f = @(x) [x, x]', '[@sin]', 'f(@(t) t + 1, 2)', 'f = @(x) @(y) x + y', '@(x) x;', '@',
  '@(', '@()', '@(x', '@(x)', '@(1) x', '@(x,) x', '@(x y) x', '@ sin', '@(x) x = 1', 'f = @(x) (x)', '@sin(1)',
  'a@b', '@@', '@(a, b, c) a * b - c', "f = @(s) [s 'x']",
  // A \\ b solves, at the level of * and /, left to right.
  'A \\ b', 'a \\ b \\ c', 'a * b \\ c', 'a \\ b * c', '-a \\ b', "A' \\ b'", '\\', 'a \\', '\\ a', 'x = A \\ [1; 2]', 'a \\ b ^ 2',
];
// Cell arrays and structs: { } holds values, c{k} and s.a read them, and steps go on in a row.
HAND.push('{}', '{ }', '{1, 2}', '{1 2; 3 4}', '{1; 2}', '{1 -2}', '{1 - 2}', "{1 'a'}", "{'a' 'b'}", '{[1 2] {3}}', '{{}}', '{{} {}}', '{1', '{', '}', '{1}}', '{1]', '[1}', '(1}',
  '{1)', '{,1}', '{1,}', '{;}', '{1;;2}', 'c{1}', 'c{1, 2}', 'c{:}', 'c{:, 1}', 'c{end}', 'c{}', 'c{1', 'c{', 'c {1}', '[c {1}]', '[c{1} {2}]', '{c {1}}', '{c{1 + 1}}', '{c{1 +1}}', 'c{1}{2}', 'c{1}(2)', 'c(1){2}',
  'c(1)(2)', 'c{1}(2){3}', 'c{1}.a', 'c(1).a', 'c(1).a(2)', 'c(1).a(2)(3)', 's.a', 's.a.b', 's.a.b.c', 's.a{1}.b(2)', 's .a', 's. a', 's . a', 's.1', 's.a1_', 's._a', 's.', 's..a', "s.('a')", 's.(n)', "s.([n 'x'])",
  's.(n).b', 's.()', 's.(', 's.(1', 's.(1){2}', 's.a = 1', 's.a.b = 1', 's(2).a = 1', 'c{1} = 2', 'c{1}{2} = 3', 'c{end+1} = 4;', 's.(n) = 1', '[a, b] = c{:}', '[a, b] = s.a', '[a.b, c] = f(x)', '[c{1}, b] = f(x)',
  "s.a'", "s.a.'", "c{1}'", "c{1}.'", 's.a.*2', 's.a.^2', 's.a./2', '2.a', '(s).a', '(s){1}', '[s].a', "x'.a", 's.a + s.b', '-s.a', '~s.a', 's.a:s.b', '[s.a s.b]', '[s.a .b]', '[s .a]', '[s.a -1]', '{s.a (1)}', '{s.a(1)}', '{s.a {1}}',
  '{@sin}', '{@sin @cos}', '{@(x) x, 1}', '{@(x) x + 1, 2}', '{@(x) x +1}', '{@(x) x 1}', '{@() 1}', '{@(x)x}', '[@(x) x, 1]', '{1 @sin}', '@(x) {x, 1}', '@(s) s.a', '@(c) c{1}', '@(x){x}', '@(x).5', 'f(c{:})', 'f(s.a, c{1:2})',
  'c{1}, d', "c{'a'}", "{'%', 1} % c", '{1, 2};', 's.end', 's.a.end', 'c{1}.5', 'c{1}.', 'f{1}(2).a{3}.(n)(4)', 'f().a', 'f(1).a.b = 2', '(c{1}) = 2', 'c{1} == c{2}', 'end.a', 'end{1}', 'x.i', '2i.a');
// Imaginary numbers: a number followed by i or j, unless a name goes on.
HAND.push('2i', '3j', '1.5i', '.5j', '1e3i', '2E-2j', '3.i', '2ix', '2i2', '2i_', '2jj', '2 i', '1 + 2i', '[1 2i]', '[1 -2i]',
  '[1 - 2i]', "3i'", "2i.'", '2i^2', 'x(2i)', 'i', 'j', '1i*1i', '0xi', '2I', '4.5e-3j + 1');
// Phase 60: a , at the end of a row, ~ as an input, A .\ B, numbers in base 16 and 2, and 1d3.
HAND.push('[1, 2, ]', '[1, 2,; 3, 4,]', '{1, 2, }', '[1,,]', '[1, 2, , ]', '[1 2 ,]', '{1,; 2}', '[,]', '@(~) 1', '@(~, y) y', '@(x, ~) x', '@(~, ~) 1', '@(~x) 1', '@(~ , y) ~y', '@(~',
  'a .\\ b', '2.\\4', '[2 .\\4]', '[2 .\\ 4]', 'a .\\ b ./ c', 'a .\\ b ^ 2', '-a .\\ b', '. \\', 'a .\\', '.\\ a', '2. \\ 4', "a' .\\ b'",
  '0x1F', '0XfF', '0b101', '0B11', '0x1Fu8', '0xFFs16', '0b1u64', '0x1G', '0x', '0b', '0b2', '0x1Fu', '0x1Fs7', '0x100u8', '0x1.8', '0x1F.^2', '0x1F.a', '0x1Fi', '[0x1 0x2]', '-0x1F', '0x1F + 1',
  '0xFFFFFFFFFFFFFFFF', '0x1FFFFFFFFFFFFFFFF', '1d3', '1D3', '1.5d-2', '.5d1', '5.d1', '1d', '1d+', '1d3i', '1d3.5', '2d0x', 'x0x1F', '0x1F0x1');
for (const text of HAND) { record('tokenize', text, tokens(text)); record('parse', text, tree(text)); }
// The line without its comment, and whether anything is left to run.
for (const text of [...HAND, 'a % b % c', '%%', '   ', '\t% x', 'x = 1 %']) {
  record('uncomment', text, Alisti.syntax.uncomment(text));
  record('blank', text, Alisti.syntax.blank(text));
}
// Statements: split by ; or , outside ( ), [ ] and { }.
const STATEMENTS = ['a = 1; b = 2', 'clear; close all', 'a = 1, b = 2', 'plot(x, y); z = [1, 2; 3]', '1;;2', ';', ',,',
  'f(a, (b, c)), d', '[1, 2], 3;', 'x = 1;  % a; b', ' ; a ; ', '((1, 2', '1))), 2', 'a = 1;', '', 'a, b; c, d;',
  "a = 'x;y', b = 2", "disp('a, b'); c = 3", "s = \"%;\"; t = 1", 'c = {1, 2; 3, 4}; d = c{1, 2}, e', '{1, {2; 3}}, 4', '}, a', '{1, 2', "x = 'it''s; ok', y = 1", "f(')'), g", "'a"];
for (const text of [...STATEMENTS, ...HAND]) record('statements', text, Alisti.syntax.statements(text));

// The lines of a script, with those that go on joined: ... outside a text, a new row inside [ ] or { }, and the
// comments from %{ to %}. A line break inside [ ] is a new row for the tokens and the tree too.
const LINES = ['', '\n\n', 'a = 1\nb = 2', 'a = 1\r\nb = 2\rc', 'x = [1 2\n3 4]', 'x = [1 2;\n3 4];\ny', 'x = [\n1 2\n\n3 4 % c\n]', 'x = [1, 2,\n3, 4]', 'x = [1, 2, % c\n 3, 4]\'', 'x = {1, \'a\'\n[1 2\n3 4], 5}',
  'x = [1 2 ...\n3 4]', 'x = 1 + ...\n2', 'x = 1 ... a comment, don\'t stop\n + 2', 'x = 1 ... % c\n+ 2; y = 3', 'x = 1 % ... c\ny', "x = 'a...b'", "x = 'a...b' ...\n;", 'f(1, ...\n2, ...\n3)', 'f(1,\n2)', 'f([1\n2], ...\n 3)', '[f(1\n2)]', '[(1\n2)]',
  'x = 1 ...', 'x = 1 ...\n', 'x = 1 ...\n\n+ 2', 'x = 1 ...\n% c\n+ 2', '...\nx = 1', '1...\n+2', '1....\n+2', 'a...\nb', '[a...\nb]', '[a ...\n\'b\']', "[a\n'b']", "[a'\nb']", "x = 'abc\ny = 2'", "x = ['abc\n'def']", '[1 2\n', '[1 2\ny = 3\nz = 4', '{1 2\ny = 3', '[1 2\n[3 4]\n]',
  'c{1\n2}', 'c{1, ...\n2}', '[c{1\n2}]', '[c {1\n2}]', 'if {1\n2}', 'case {1\n2}\n x', 'x = 2; case {1\n2}', 's.a{1\n}', 'case.a{1\n}', '{@(x) x\n@(y) y}', '{@(x) {x\nx}\n1}', '{@(x){1\n2}}', 'f = @() [1\n2]', 'f = @(x) [x,\n\n  2;\n3\n]', 'f = @(x) {\n\'a\'\n}', 'f = @(x) x + ...\n 1',
  '%{\na = 1\n%}\nb = 2', '%{\n%{\na\n%}\nb\n%}\nc', '%{ a\nb', '  %{  \na\n\t%}\nb', '%{\na', 'a\n%{\nb\n%{\n%}\nc', '%}\na', '[1\n%{\n9\n%}\n2]', 'x = 1 + ...\n%{\n9\n%}\n2', 'a %{\nb', '%{\n%} x\n%}\ny',
  'a = 1; b = [1\n2]; c = 3\nd', 'a, ...\nb', 'hold ...\non', '[1 -...\n2]', '[1 ...\n-2]', '[1\n-2]', '[1 +\n2]', '[1\n+ 2]', '[1;\n;\n2]', '[1\n,2]', '[,\n1]', '[1,,\n2]', '[1, ...\n2]', '[]\n1', '[1 2]\n[3]', '$\n1', '[$ {\n1', '😀 [1\n2]', '[a, b(1)] = ...\nf(x)', '[a, ...\nb] = f(x)', '[a\nb] = f(x)'];
const lines = (text) => { const { list, open } = Alisti.syntax.lines(text); return { list: list.map((l) => [l.text, l.parts.map((p) => [p.at, p.line, p.col]), l.code]), open: open && [open.code, open.line] }; };
for (const text of LINES) {
  record('lines', text, lines(text));
  for (const { text: one } of Alisti.syntax.lines(text).list) if (one.includes('\n')) { record('tokenize', one, tokens(one)); record('parse', one, tree(one)); }
}
for (const text of ['[a, b(2)] = f(x)', '[a(1), a(2)] = f(x)', '[a{1} s.b] = f(x)', '[a (1)] = f(x)', '[s.a(end+1), ~] = f(x)', '[a.(n), b] = f(x)', '[a + 1] = f(x)', '[(a)] = f(x)', '[1] = 2', '[a(1)(2)] = f(x)', "[a'] = 1", '[a(:, 1), b{:}] = c{:}', '[a(1) b(2)', '[a(1), b(2)]', '[a(1) == 2]']) {
  record('tokenize', text, tokens(text)); record('parse', text, tree(text));
}

// Random token soup: mostly wrong lines, to check every error.
const SOUP = ['1', '25', '0.5', '.5', '3.', '1e3', '2E-2', '2i', '3j', '1e2i', 'i', 'ans', 'x', 'sin', 'atan2', '+', '-', '*', '/', '^', '**', '(', ')', ',', '=', ' ',
  '[', ']', ';', '.*', './', '.^', ' ', '[', ']', '%', ':', "'", ".'", 'end', '(:)', '(1)', 'x(', '; ', '~', '[a, b] =',
  '[~ x]=', "'a'", "'b c'", '"d"', "'%'", "''", '==', '~=', '<', '<=', '>', '>=', '&', '|', '&&', '||', '~', '@', '@(x)', '@(', '{', '}', '{', '}', '{1}', 'x{', '.a', '.b', '.(', 's.a'];
for (let n = 0; n < 1500; n++) {
  const text = Array.from({ length: int(1, 12) }, () => pick(SOUP)).join(pick(['', '', ' ']));
  record('tokenize', text, tokens(text));
  record('parse', text, tree(text));
}

// Random scripts made of pieces, with line breaks, ... and block comments in any place. The field is .a1, since @ and
// .a before a letter can look like an email to the commit check.
const PIECES = ['1', 'x', "'a'", '"b"', "'", '[', ']', '{', '}', '(', ')', ',', ';', ' ', ' ', '...', '%', '%{', '%}', '\n', '\n', '\n', '\n%{\n', '\n%}\n', '=', '+', '-', '@(', '@', '.a1', 'c{', 'case', 'if ', "x'", '2i'];
for (let n = 0; n < 1500; n++) {
  const text = Array.from({ length: int(1, 24) }, () => pick(PIECES)).join('');
  record('lines', text, lines(text));
  for (const { text: one } of Alisti.syntax.lines(text).list) if (one.includes('\n')) { record('tokenize', one, tokens(one)); record('parse', one, tree(one)); }
}

// Random valid lines, with deep trees.
const expr = (depth) => {
  if (depth <= 0 || random() < 0.25) return pick([decimal(), decimal(), 'ans', 'x']);
  switch (int(0, 11)) {
    case 9: {
      const row = () => Array.from({ length: int(1, 3) }, () => expr(depth - 1)).join(pick([' ', ',', ', ']));
      return `{${Array.from({ length: int(0, 2) }, row).join('; ')}}`;
    }
    case 10: return `${pick(['x', 'c'])}{${pick([':', 'end', expr(depth - 1)])}}${pick(['', '.a', '(1)', '{2}'])}`;
    case 11: return `s${pick(['', '(2)', '{1}'])}.${pick(['a', 'b1', `(${expr(depth - 1)})`])}${pick(['', '.k', '(1, end)', `{${expr(depth - 1)}}`])}`;
    case 4: return random() < 0.7 ? `${pick(['sin', 'sqrt', 'log'])}(${expr(depth - 1)})` : `atan2(${expr(depth - 1)},${pick([' ', ''])}${expr(depth - 1)})`;
    case 5: {
      const row = () => Array.from({ length: int(0, 3) }, () => expr(depth - 1)).join(pick([' ', ',', ', ', '  ']));
      return `[${Array.from({ length: int(1, 3) }, row).join(pick(['; ', ';', ' ; ']))}]`;
    }
    case 6: return `${expr(depth - 1)}${pick(["'", ".'"])}`;
    case 7: return `${expr(depth - 1)}:${random() < 0.4 ? `${expr(depth - 1)}:` : ''}${expr(depth - 1)}`;
    case 8: return `x(${pick([':', 'end', expr(depth - 1), `${expr(depth - 1)}, ${pick([':', 'end'])}`])})`;
    case 0: return `${pick(['-', '+ ', '~'])}${expr(depth - 1)}`;
    case 1: return `(${expr(depth - 1)})`;
    default: {
      // '+' always has a space after it: '+' and many digits look like a phone number to the commit check.
      const op = pick(['+', '-', '*', '/', '^', '.*', './', '.^', '==', '~=', '<', '<=', '>', '>=', '&', '|', '&&', '||']);
      return `${expr(depth - 1)}${pick([' ', ''])}${op}${op === '+' ? ' ' : pick([' ', ''])}${expr(depth - 1)}`;
    }
  }
};
for (let n = 0; n < 1500; n++) {
  const target = pick(['a', 'b', 'x1', 'ans', 'x(1)', 'x(:, 2)', 'x(end+1)', '[a, b]', '[~ x1]', '[a,~,b]', 's.a', 'c{2}', 's.b{end}(3)', 's.(n)']);
  const text = (random() < 0.25 ? `${target}${pick([' = ', '='])}` : '') + expr(int(1, 6)) + (random() < 0.1 ? ';' : '');
  record('tokenize', text, tokens(text));
  record('parse', text, tree(text));
}

// command(text): MATLAB's command syntax for figure words, hold on is hold('on'). Other lines stay as they are.
for (const text of ['hold on', 'hold off;', '  grid on % grid', 'axis tight', 'legend off', 'hold', 'hold on off', 'holdon',
  'hold 1', 'hold on;;', 'x = hold on', 'grid  minor ;', 'plot on', 'hold(\'on\')', 'legend a b', 'axis equal % e', '']) {
  record('command', text, Alisti.syntax.command(text));
}
