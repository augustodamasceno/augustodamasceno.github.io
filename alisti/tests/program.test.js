/*
  Alisti Program Battery

  Copyright (c) 2026, Augusto Damasceno.
  All rights reserved.

  SPDX-License-Identifier: BSD-2-Clause
*/
/* Battery for alisti/src/program.js. Output: program.json. Checked by test_program.py. */
const { create } = Alisti.workspace;
const runProgram = (source) => runScript(source, undefined, true);
const PROGRAMS = [
  // Cell arrays and structs in blocks and functions (more in cell.test.js).
  "c = {1, 'ab'; [1 2 3], {4}};\nfor k = 1:numel(c)\n  n(k) = numel(c{k});\nend\nn",
  "for x = {1, 'a'; 2, 'b'}\n  x\n  x{2}\nend",
  "s = struct('v', {3, 1, 2});\nt = 0;\nfor e = s\n  t = t + e.v;\nend\nt\ne",
  "for x = {}, a = 1; end\nx",
  "for f = fieldnames(struct('a', 1, 'b', 2))'\n  f{1}\nend",
  "names = {'iron', 'gold'}; z = [26 79];\nfor k = 1:2\n  e(k).name = names{k};\n  e(k).z = z(k);\nend\ne\n[e.z]",
  "q = {};\nwhile numel(q) < 4\n  q{end+1} = numel(q)^2;\nend\nq",
  "s.n = 0;\nwhile s.n < 3, s.n = s.n + 1; end\ns",
  'c = {1, 2}; if c, a = 1; end',
  's.a = 1; while s, a = 1; end',
  'for k = 1:{3}, k, end',
  'if iscell({}), a = 1, end',
  "p = {2, 5};\nadd(p{:})\n[a, b] = both(p{:})\nr = make(3)\nr.f(4)\nfunction y = add(a, b)\n  y = a + b;\nend\nfunction [x, y] = both(a, b)\n  x = {a, b};\n  y.sum = add(a, b);\nend\nfunction s = make(k)\n  s.k = k;\n  s.f = @(x) x * k;\nend",
  'v = cellfun(@(x) twice(x), {1, 2, 3})\nw = cellfun(@twice, {1, 2, 3})\n[p, q] = cellfun(@two, {1, 2})\nfunction y = twice(x)\n  y = 2 * x;\nend\nfunction [a, b] = two(x)\n  a = x; b = -x;\nend',
  'c = {1, 2};\nadd(c{:}, 3)\nfunction y = add(a, b)\n  y = a + b;\nend',
  's = grow(struct(), 3)\nfunction s = grow(s, n)\n  if n == 0, return, end\n  s.next = grow(struct(), n - 1);\nend',
  "c = {1, 2; 3, 4}; c{2, 1}, d = {c{:}}; s.a = {1, 2}; s.a{2}, {5, ...\n6}",
  "c = {1, 2\n3}",
  "c = {1, 2};\nc{3}{2}.a(4) = 7;\nc{3}{2}.a\nc{1}.b = 2",
  // Statements over several lines, and comments from %{ to %}.
  'x = [1 2 3\n     4 5 6]\ny = [1, 2,\n     3, 4]\nz = [ % rows\n  1 -2\n\n  3 - 4, 5\n]',
  "c = {'iron', 26\n     'gold', 79};\nc{2, 1}\nnames = ['ab'\n         'cd']",
  'x = 1 + ... the first\n    2 + ...\n    3\ny = max([1 5 ...\n         3])',
  'if x_(1) > 0 && ...\n   x_(2) > 0\n  a = 1\nend\nfunction y = x_(k)\n  y = k;\nend',
  '%{\nx = 1\n%{\nx = 2\n%}\nx = 3\n%}\nx = 4', '%{\nx = 1', 'x = 1\n%{\n', 'x = 1 ...', 'x = 1\ny = x + ...\n', '%{ x = 1\ny = 2',
  'x = 1;\ny = [1 2\n     3 zz];', 'x = 1;\ny = [1 2\n     3 $];', 'x = [1 2\n     3];', 'x = [1 2\ny = 3\nz = 4', 'x = [1 2\n3 4\n', 'x = f(1,\n2)', 'a = 1; b = [1\n2]; c = zz', 'a = 1; b = [1\n2]; c = 3;\nd = [a\nb\nc]',
  "f = @(x) [x\n 2 * x];\nf(3)\ng = @() {1, ...\n 'a'};\ng()", 's.a = [1\n2];\ns.b = {[1\n2]\n3}', 'function f(a, ...\n  b)\nend', 'y = f(1, ...\n  2)\nfunction y = f(a, ...\n  b)\n  y = a + b;\nend',
  // switch, case and otherwise.
  "x = 3;\nswitch x\n  case 1\n    y = 'one'\n  case {2, 3}\n    y = 'few'\n  otherwise\n    y = 'many'\nend",
  "for x = {1, 'a', \"b\", 7, 'ab', true, 1i}\n  switch class(x{1})\n    case 'double', y = 1\n    case {'char', 'string'}, y = 2\n    otherwise, y = 3\n  end\nend",
  "s = 'on'; switch s, case 'off', a = 0; case \"on\", a = 1; end, a", "switch \"on\", case {'x', 'on'}, a = 1, end", "switch '', case 'a', a = 1, case '', a = 2, end", "switch 'ab', case 5, a = 1, otherwise, a = 2, end",
  "switch 5, case 'ab', a = 1, case '', a = 3, otherwise, a = 2, end", "switch 'a', case 97, a = 1, end", "switch 97, case 'a', a = 1, end", 'switch "97", case 97, a = 1, end', 'switch 97, case "97", a = 1, end', 'switch 1, case true, a = 1, end', 'switch 1i, case {1, 1i}, a = 1, end',
  'switch nan, case nan, a = 1, otherwise, a = 2, end', 'switch 0, case -0, a = 1, end', 'switch [1 2], case 1, end', 'switch [], case 1, end', "switch ['a'; 'b'], case 1, end", 'switch {1}, case 1, end', 'switch struct(), case 1, end', 'switch @sin, case 1, end', 'switch ["a" "b"], case 1, end',
  'switch 1, case [1 2], a = 1, end', 'switch 1, case [], a = 1, end', 'switch 1, case {1, {2}}, a = 1, end', 'switch 1, case {{1}}, a = 1, end', 'switch 1, case {}, a = 1, otherwise, a = 2, end', 'switch 1, case {3, 2; 1, [1 2]}, a = 1, end', "switch 1, case {'b', 1}, a = 1, end",
  'switch 1, case 2, a = 1; end, 5', 'switch 1, otherwise, a = 3, end', 'switch 1\n  a = 1;\n  case 1\nend', 'switch 1\nend', 'switch 1\n  % only a comment\n\n  case 1\n    a = 1\nend', 'switch, case 1, end', 'switch 1, case, end', 'switch 1, otherwise 2, end', 'switch 1, otherwise, a = 1; case 1, a = 2; end',
  'switch 1, otherwise, otherwise, end', 'case 1', 'otherwise', 'if 1, case 1, end', 'switch 1, case 1, else, end', 'switch 1, case 1, a = 1', 'switch x = 1, end', 'switch 1, case x = 1, end', 'switch 1, case zz, end', 'switch zz, case 1, end', 'x = 1;\nswitch x\n  case 2\n  case zz\nend',
  'n = 0;\nfor k = 1:5\n  switch k\n    case 2, continue\n    case 4, break\n  end\n  n = n + k;\nend\nn', 'switch 1, case 1, break, end', 'y = f(2)\nfunction y = f(x)\n  switch x\n    case 2\n      y = 1;\n      return\n  end\n  y = 2;\nend',
  'switch 1\n  case {1, ...\n        2}\n    a = 1\n  case {3\n        4}\n    a = 2\nend', 'switch 2, case 1, a = 1; case 2, switch 3, case 3, a = 9; end, end, a', 'k = 0; switch g(), case 1, case 2, k = 5; end, k\nfunction y = g()\n  y = 2;\nend', 'switch = 1', 'case = 1',
  // Outputs that go to a place of a variable.
  'x = zeros(1, 3);\n[x(2), k] = max([4 9 1])\n[a, x(end+1)] = min([3 2])', '[q(1), q(2)] = max([4 9 1])', '[s.top, s.at] = max([4 9 1])', '[c{1}, c{2}] = size(ones(2, 3))', '[~, k(3)] = max([1 5])', 'for k = 1:3, [m(k), i(k)] = max([k 2 1]); end, m, i',
  '[k, x(k)] = max([1 5])', '[x(k_), k_] = max([1 5])', 'x = 1; [x(1), x(end+1)] = max([1 5])', '[x, x(2)] = max([1 5])', '[x(1, 2), y] = max([1 5; 7 2])', 'x = [1 2 3]; [y, x(2:3)] = max([1 5; 7 2])', '[pi(1), a] = max([1 2])', '[a, sin(1)] = max([1 2])', '[a, b(0)] = max([1 2]), a', '[a, b.c(2).d] = max([1 2])', 'n = 3; [a, b{n}] = max([1 2])',
  'x = 3;\nif x > 2\n  y = 1\nelse\n  y = 2\nend',
  'x = -1;\nif x > 0\n  s = 1;\nelseif x < 0\n  s = -1;\nelse\n  s = 0;\nend\ns',
  'x = 0; if x > 0, s = 1; elseif x < 0, s = -1; else s = 0; end',
  'if [], a = 1; else a = 2; end',
  'if [1 2 0], a = 1; else a = 2; end',
  'if [1 2 3], a = 1; end',
  "if 'a', a = 1; end",
  'if "a", a = 1; end',
  'if nan, a = 1; end',
  'if 1 && [], a = 1; end',
  'if 0 && [], a = 1; else a = 2; end',
  's = 0;\nfor k = 1:10\n  s = s + k;\nend\ns',
  's = 0;\nfor k = 10:-2:1\n  s = s + k;\nend',
  'for k = [], a = 1; end\nk',
  'for k = zeros(0, 3), a = size(k); end',
  'for k = zeros(3, 0), a = 1; end',
  'for c = [1 2; 3 4], c, end',
  "for ch = 'abc', ch, end",
  'for s = ["a" "bc"], s, end',
  'for k = 5, k, end',
  'for k = 0:0.1:0.3, k, end',
  // A loop over a range takes a + k * s, as MATLAB, also in parentheses or brackets; a range kept in a variable
  // gives the values of its row (tests/matlab_values.json).
  'for k = (0:0.1:0.3), k, end', 'for k = [0:0.1:0.3], k, end', 'v = 0:0.1:0.3;\nfor k = v, k, end', 'for k = -1:0.1:1, k, end',
  'for k = 10:-0.3:7, k, end', 'for k = 1:1/3:3, k, end', 'for k = 0.3:0.1:0.31, k, end', 'for k = 0:0.3:2.9, k, end', 'for k = 1:0, k, end',
  'for k = [0:0.1:0.3; 1:4], k, end', 'for k = [0:0.1:0.3, 7], k, end',
  'for k = 1:0, a = 1; end\nk',
  's = 0;\nfor i = 1:3\n  for j = 1:3\n    if j > i, break, end\n    s = s + 1;\n  end\nend\ns',
  's = 0;\nfor k = 1:10\n  if k == 3 | k == 5, continue; end\n  if k > 7, break; end\n  s = s + k;\nend',
  'n = 0;\nwhile n < 5\n  n = n + 1;\nend\nn',
  'n = 10; c = 0;\nwhile n ~= 1\n  if n / 2 == floor(n / 2), n = n / 2; else n = 3 * n + 1; end\n  c = c + 1;\nend\nc',
  'n = 0; while true, n = n + 1; if n >= 4, break, end, end',
  'k = 0; while k < 10, k = k + 1; if k < 8, continue, end, last = k; end',
  'while nan, a = 1; end',
  'while [], a = 1; end',
  'x = 1:5; y = zeros(1, 5);\nfor k = 1:numel(x)\n  y(k) = x(k)^2;\nend\ny',
  'x = [3 -1 4 -1 5];\nfor k = 1:numel(x)\n  if x(k) < 0, x(k) = 0; end\nend\nx',
  'v = [];\nfor k = 1:4\n  v(end+1) = k * 10;\nend\nv',
  'f = @(x) x.^2 + 1;\ny = f(3)\nz = f([1 2 3])',
  'a = 2; f = @(x) a * x;\na = 10;\ny = f(3)',
  'f = @(x, y) x + y; f(1, 2)',
  'f = @() 7; f()',
  'f = @(x) x; f(1, 2)',
  'f = @(x, y) x; f(1)',
  'f = @(x, y) y; f(1)',
  'g = @sin; g(0)',
  'g = @sqrt; g([4 9])',
  'f = @(x) x + 1; f + 1',
  'f = @(x) x + 1; [f f]',
  'f = @(x) x + 1; sin(f)',
  'f = @(x) x + 1; g = f; g(1)',
  'f = @(x) x * 2; h = @(x) f(x) + 1; h(5)',
  'f = @(x) x > 2; v = [1 2 3 4]; v(f(v))',
  'f = @(n) n; [a, b] = f(1)',
  'y = sq(4)\nfunction r = sq(x)\n  r = x * x;\nend',
  '[s, p] = sp(3, 4)\nfunction [s, p] = sp(a, b)\n  s = a + b;\n  p = a * b;\nend',
  '[s, p, q] = sp(3, 4)\nfunction [s, p] = sp(a, b)\n  s = a + b;\n  p = a * b;\nend',
  'show(5)\nfunction show(x)\n  y = x + 1\nend',
  'z = show(5)\nfunction show(x)\n  y = x + 1;\nend',
  'sq(4)\nfunction r = sq(x)\n  r = x * x;\nend',
  'sq\nfunction r = sq()\n  r = 9;\nend',
  'y = sq + 1\nfunction r = sq()\n  r = 9;\nend',
  'y = f(5)\nfunction r = f(n)\n  if n <= 1\n    r = 1;\n  else\n    r = n * f(n - 1);\n  end\nend',
  'y = fib(10)\nfunction r = fib(n)\n  if n < 2, r = n; return; end\n  r = fib(n - 1) + fib(n - 2);\nend',
  'y = f(1)\nfunction r = f(n)\n  r = f(n + 1);\nend',
  'y = f(1)\nfunction r = f(n)\n  a = n;\nend',
  'f(1)\nfunction r = f(n)\n  a = n;\nend',
  'y = f(1, 2)\nfunction r = f(n)\n  r = n;\nend',
  'y = f(1)\nfunction r = f(n, m)\n  r = n;\nend',
  'y = f(1)\nfunction r = f(n, m)\n  r = m;\nend',
  'x = 5;\ny = f(1)\nfunction r = f(n)\n  r = x + n;\nend',
  'y = f(2)\nfunction r = f(x)\n  r = g(x) * 2;\nend\nfunction r = g(x)\n  r = x + 1;\nend',
  'rng(1); a = rand; b = r()\nfunction v = r()\n  v = rand;\nend',
  'x = 1\nfunction f()\nend\ny = 2',
  'function f()\nend\nfunction f()\nend',
  'if 1\nfunction f()\nend\nend',
  'function y = f(x\nend',
  'x = 1;\nif x > 0\n  y = 1;',
  'for k = 1:3\n  y = k;',
  'while 0\n',
  'y = 1;\nend',
  'else\n',
  'if 1, a = 1; else b = 2; else c = 3; end',
  'if 1, a = 1; else b = 2; elseif 1, c = 3; end',
  'break',
  'if 1, continue, end',
  'for k = 1:2, end x',
  'for 1:3, end',
  'for k, end',
  'for pi = 1:3, end',
  'if x = 1, end',
  'if , end',
  'x = 1;\ny = x +;\nz = 3;',
  'x = 1;\ny = zz + 1;\nz = 3;',
  'a = 1;\nfor k = 1:3\n  a = a * undefined_var;\nend',
  'a = 1;\nreturn\nb = 2;',
  'for k = 1:3, if k == 2, return, end, last = k; end',
  'y = f(3)\nfunction r = f(x)\n  r = 0;\n  for k = 1:x\n    if k == 2, return, end\n    r = r + k;\n  end\nend',
  'k = 1; for k = 1:3, end; k',
  'for k = 1:3\n  k = 10;\n  m = k;\nend\nk',
  's = 0; for k = linspace(0, 1, 5), s = s + k; end',
  'x = 1:6;\nevens = x(mod2(x) == 0)\nfunction r = mod2(v)\n  r = v - 2 * floor(v / 2);\nend',
  'n = 0; for k = 1:1e9, n = n + 1; if n == 3, break, end, end',
  'for k = 1:inf, if k > 2, break, end, end',
  'for k = 1:nan, end',
  'if 1 disp(5), end',
  'x = 3; if x == 3 x = 4; end',
  'a = 1; b = 2; if a < b && b < 3, c = 1; end, c',
  'A = [1 2; 3 4]; t = 0;\nfor r = 1:2\n  for c = 1:2\n    t = t + A(r, c);\n  end\nend\nt',
  'f = @(x) sum(x > 0); f([-1 2 3])',
  'p = @(x) x.^2; q = @(x) p(x) + p(x + 1); q(2)',
  'h = @nosuch; h(1)',
  'h = @(x) nosuch(x); h(1)',
  'f = @(x) x; disp(f)',
  // Phase 60 (alisti/full-revision-1.md, decision D5): for (k = 1:3), a statement right after the condition of if,
  // elseif and while and after the values of for, ~ for an input that is not used, and calls that give no value.
  'for (k = 1:3), s = k; end, r = s;\nr', 'for(k=1:3), s = k; end, r = s;\nr', 'for ((k = 1:3)), s = k; end, r = s;\nr', 's = 0; for (k = [1 2; 3 4]), s = s + k(1); end, r = s;\nr',
  'for (k = 1:3) s = k; end, r = s;\nr', 'for k = (1:3), s = k; end, r = s;\nr', 'for (k) = 1:3, s = k; end, r = s;\nr', 's = 0; for (k = 1:3); s = s + k; end; r = s;\nr',
  'for ( k = 1:3 ), s = k; end, r = s;\nr', 'for (k = 1:3, s = k; end, r = s;\nr', 'while (true), r = 1; break, end\nr', 's = 0; for (k = (1:3)), s = s + k; end, r = s;\nr',
  'r = 0; for (k = 1:3) r = r + k; end\nr', 'r = 0; for (k = 1:3)r = r + k; end\nr', 'r = 0; for (k = 1:3)\nr = r + k;\nend\nr', 'r = 0; for k = 1:3\nr = r + k;\nend\nr',
  'r = 0; for (k = 1:3) + 1, r = r + k; end\nr', 'r = 0; for (k = 1:3)(1), r = r + k; end\nr', "r = 0; for (k = 1:3)', r = r + 1; end\nr", 'r = 0; for (k=1:3), r = r + k; end, r = r * 2;\nr',
  'r = 0; if (true), r = 1; end\nr', 'r = 0; if (true) r = 1; end\nr', 'r = 0; while (r < 3) r = r + 1; end\nr', 'r = 0; for (k = {1, 2}), r = r + k{1}; end\nr',
  'r = 0; for ( k=1:3 ) , r = r + k; end\nr', 'r = 0; for (k = 1:3) % note\nr = r + k;\nend\nr', 'r = 0; for [k = 1:3], r = r + k; end\nr', 'r = 0; for (k = 1:3);; r = r + k; end\nr',
  'r = 0; for k=1:3 r = r + k; end\nr', 'r = 0; if true r = 1; end\nr', 'r = 0; while r < 3 r = r + 1; end\nr', 'x = 2; r = 0; if x -1, r = 1; end\nr', 'r = 0; for k = 1:3 r = r + k; end\nr',
  'r = 0; for k = [1 2 3] r = r + k; end\nr', 'r = 0; if 1 r = 5; else r = 6; end\nr', 'r = 0; if 0 r = 5; else r = 6; end\nr', 'r = 0; x = 3; if x > 2 r = 1; end\nr',
  'r = 0; x = 3; if x >2 r = 1; end\nr', 'r = 0; switch 2 case 2 r = 1; end\nr', 'r = 0; x = 1; if x r = 1; end\nr', 'r = 0; x = [1 2]; if x (1) r = 1; end\nr',
  'r = 0; x = 2; if x - 1 r = 1; end\nr', 'r = 0; x = 2; if x -1 r = 1; end\nr', 'r = 0; for k = 1:3 disp(k); end\nr', 'r = 0; try r = 1; catch r = 2; end\nr',
  "r = 0; try error('a'); catch r = 2; end\nr", "r = 0; try, error('a:b', 'c'); catch e r = 2; end\nr", 'r = 0; if true, r = 1; else r = 2; end\nr',
  'r = 0; if false, r = 1; else, r = 2; end\nr', 'r = 0; if false, r = 1; elseif true r = 3; end\nr', 'r = 0; while true r = r + 1; if r > 2 break; end; end\nr',
  'r = 0; for k = 1:3; r = r + k; end\nr', 'r = 0; if true; r = 1; end\nr', 'r = 0; x = 5; if x == 5 r = 1; end\nr', 'r = 0; x = 5; if x==5 r=1; end\nr',
  "r = 0; x = 'a'; if x == 'a' r = 1; end\nr", 'r = 0; x = 2; if x +1 r = 1; end\nr', 'r = 0; a = 1; b = 2; if a b = 5; end; r = b;\nr', 'r = 0; a = 0; if ~a r = 1; end\nr',
  'r = 0; a = [1 2]; if a(1) r = 1; end\nr', 'r = 0; a = [1 2]; if a (1) == 1 r = 1; end\nr', 'r = 0; if true r = 1, end\nr', 'r = 0; for k = 1:2 for j = 1:2 r = r + 1; end, end\nr',
  'r = 0; if (1) + 1 r = 1; end\nr', 'r = 0; k = 3; while k k = k - 1; r = r + 1; end\nr', "r = 0; if true 'a'; r = 1; end\nr", 'r = 0; if 1 -1 r = 1; end\nr',
  'r = keep(1, 2)\nq = keep(5)\nfunction y = keep(~, x)\n  y = x;\nend', 'r = none(7, 8)\nfunction y = none(~, ~)\n  y = 3;\nend', 'function y = bad(~x)\n  y = 1;\nend',
  'r = f2(1)\nfunction y = f2(x, ~)\n  y = nargin;\nend', '[a, ~] = size(ones(2, 3))\nf = @(~, v) v * 2;\nf(0, 4)', 'f = @(x) disp(x);\nf(3)\nfor k = 1:2\n  f(k)\nend\nans',
  "arrayfun(@(k) fprintf('%d\\n', k), 1:3)\ncellfun(@(c) disp(c), {1, 'ab'});\ncellfun(@disp, {})\nans = 5;\narrayfun(@(k) k + 1, 1:2);\nans",
  "s.a = 1; s.b = 2;\nstructfun(@(v) show(v), s)\nfeval(@show, 9)\nfunction show(v)\n  fprintf(1, 'v = %d\\n', v);\nend",
  'x = 1:10;\nx(max(1, end - 2):end)\ny = x(round(end / 2))\nz = x(min(end, 20))\nc = {1, 2, 3};\nc{numel(c(1:end))}',
  'f = @(x) max(x);\n[m, i] = f([3 9 4])\ng = @(c) c{:};\n[a, b] = g({1, 2})\n[a, b, d] = g({1, 2})', "for (k = 'a':'c') disp(k), end\nif 'a':'c' == 'abc' r = 0x1F; end\nr",
  'r = 0;\nfor (k = 1:3\n  r = r + k;\nend', 'r = 0;\nwhile r < 3 r = r + 1; end, r', 'if 1 2\nend', 'for k = 1:3 k\nend', 'r = [1, 2, ...\n  3, ];\nr', 'if true r = 1; else r = 2; end\nr',
  'k = 0;\nif k r = 1; elseif ~k r = 2; else r = 3; end\nr', 'for k = 1:2 3\nend', 'while 0 1, end\nr = 1',
];
// Each program runs only in the part that keeps it (harness.js record).
for (const source of PROGRAMS) record('program', source, () => runProgram(source));
// Random programs: loops over random values with sums, conditions, break and continue.
for (let n = 0; n < 150; n++) {
  const b = int(0, 6);
  const over = pick([`1:${b}`, `${b}:-1:1`, `[${Array.from({ length: int(0, 4) }, () => decimal()).join(' ')}]`, `linspace(0, 1, ${b})`, `0:0.25:${b / 4}`]);
  const op = pick(['+', '-', '.*']);
  const cond = pick(['if', 'if', 'switch']);
  const lines = [`x = ${decimal()};`, `s = ${pick(['0', '1', decimal()])};`, `for k = ${over}`, `  s = s ${op} k${pick(['', '.^2', ' * x', ' / 2'])};`];
  if (random() < 0.6) lines.push(`  if s ${pick(['>', '<', '==', '>=', '~='])} ${decimal()}${pick([', break', ', continue', ', x = -x;'])}${pick([', end', '\n  end'])}`);
  if (cond === 'switch') lines.push(`  switch round(${pick(['k', 's', 'x'])}) + ${int(-1, 2)}`, `    case ${int(0, 3)}, s = s ${op} 1;`, `    case {${int(0, 5)}, ...\n ${int(0, 5)}}, ${pick(['break', 'continue', 'x = x + 1;'])}`, ...(random() < 0.5 ? ['    otherwise', '      x = [x', `           ${decimal()}];`, '      x = x(1);'] : []), '  end');
  lines.push('end');
  if (random() < 0.6) lines.push(`c = 0;\nwhile ${pick(['abs(s) > 1', 's ~= 0', 'x < 10'])} && c < ${int(1, 40)}\n  s = s / 2; x = x + 1; c = c + 1;\nend`);
  if (random() < 0.4) lines.push(`f = @(t) t ${op} ${decimal()};\ny = f(s)`);
  if (random() < 0.3) lines.push(`z = g(s, x)\nfunction r = g(a, b)\n  r = ${pick(['a + b', 'a .* b', 'max(a, b)', 'a - b / 2'])};\nend`);
  record('program', lines.join('\n'), () => runProgram(lines.join('\n')));
}

// The example scripts of alisti/examples/, whole, as the Editor tab runs them.
for (const text of Object.values(EXAMPLES)) record('program', text, () => runProgram(text));

// Calls that never end: an error on the line of the call, and the variables from before it stay.
for (const source of ['x = 5\ny = f(1)\nfunction y = f(n)\n  y = f(n + 1);\nend', 'x = 5\ny = f(1)\nfunction y = f(n)\n  for k = 1:2\n    if n > 0\n      y = (1 + f(n + 1));\n    end\n  end\nend',
  'x = 5\ny = f(1)\nfunction y = f(n)\n  y = cellfun(@(t) f(t), {n});\nend', 'y = f(40)\nfunction y = f(n)\n  if n < 1\n    y = 0;\n  else\n    y = 1 + f(n - 1);\n  end\nend',
  'y = f(1)\nfunction y = f(n)\n  y = fzero(@(t) f(t), 1);\nend', 'y = f(1)\nfunction y = f(n)\n  switch n\n    case 1\n      while true\n        y = integral(@(t) f(1) + t, 0, 1);\n      end\n  end\nend']) record('program', source, () => runProgram(source));
// With many blocks and parentheses in each call the stack of the browser ends before 100 levels: error stack.
for (const n of [60, 90, 300]) for (const m of [1, 12, 80]) {
  const source = 'z = 5\nx = f(' + n + ')\nfunction y = f(n)\n  y = 0;\n  for k = 1:1\n    if n > 0\n      switch 1\n        case 1\n          while y == 0\n            y = 1 + ' + '(0 + '.repeat(m) + 'f(n - 1)' + ')'.repeat(m) + ';\n          end\n      end\n    end\n  end\nend';
  record('stack', [n, source], () => { const { error, vars } = runProgram(source); return { error, vars }; });
}
// A line with ( ), [ ] or { }, calls or handles some hundreds deep ends the stack while it is read: error nesting on its
// line, and nothing runs. It was a JavaScript error. A hundred levels run.
for (const [name, text] of [['paren', 'x = ' + '('.repeat(1500) + '1' + ')'.repeat(1500)], ['bracket', 'x = ' + '['.repeat(900) + '1' + ']'.repeat(900)],
  ['brace', 'x = ' + '{'.repeat(900) + '1' + '}'.repeat(900)], ['call', 'x = ' + 'sin('.repeat(900) + '1' + ')'.repeat(900)],
  ['handle', 'f = ' + '@() '.repeat(900) + '1'], ['fine', 'x = ' + '('.repeat(100) + '1' + ')'.repeat(100)]]) {
  const source = 'z = 5\n' + text;
  record('nesting', [name, source], () => { const { error, vars } = runProgram(source); return { error, vars }; });
}
// A function of the script hides disp, fprintf, plotmf and gensurf also when the call is alone on a line. The built-in ran.
for (const source of ["disp(3)\nx = 1\nfunction disp(x)\n  fprintf('mine %d\\n', x);\nend", "fprintf('%d\\n', 5)\nx = 1\nfunction fprintf(varargin)\n  disp(numel(varargin));\nend",
  'plotmf(2)\nx = 1\nfunction plotmf(x)\n  disp(x + 1);\nend', 'gensurf(2, 3)\nx = 1\nfunction gensurf(a, b)\n  disp(a + b);\nend',
  "x = 1;\ndisp(x)\nfprintf('%d\\n', x)\ny = twice(x)\nfunction y = twice(x)\n  disp(x);\n  y = 2 * x;\nend"]) record('program', source, () => runProgram(source));

// Phase 65 (alisti/full-revision-2.md): a header names each input once and each output once, and a name starts with a
// letter. MATLAB reads none of these, nor **, the signs of a text editor, @(x, x) and end outside an index.
for (const source of ["y = f(1, 2)\nfunction y = f(a, a)\n  y = a;\nend","y = f(1, 2, 3)\nfunction y = f(a, b, a)\n  y = a + b;\nend","[p, q] = f(1)\nfunction [y, y] = f(a)\n  y = a;\nend","y = f(3)\nfunction a = f(a)\n  a = a + 1;\nend","y = _f(1)\nfunction y = _f(a)\n  y = a;\nend","y = f(1)\nfunction y = f(_a)\n  y = 1;\nend","y = f(1)\nfunction _y = f(a)\n  _y = a;\nend","x = 2 ** 3\ny = 1","x = 1\ny = 6 ÷ 3","f = @(x, x) x\ny = 1","x = [1 2 3];\ny = x(end)\nz = end","y = f(2)\nfunction y = f(a)\n  g = @(end) 1;\n  y = a;\nend"]) record('program', source, () => runProgram(source));
