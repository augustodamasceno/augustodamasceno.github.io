/*
  Alisti Program Battery

  Copyright (c) 2026, Augusto Damasceno.
  All rights reserved.

  SPDX-License-Identifier: BSD-2-Clause
*/
/* Battery for alisti/src/program.js. Output: program.json. Checked by test_program.py. */
const { create } = Alisti.workspace;
const runProgram = (source) => runScript(source);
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
];
// Each program runs only in the part that keeps it (harness.js record).
for (const source of PROGRAMS) record('program', source, () => runProgram(source));
// Random programs: loops over random values with sums, conditions, break and continue.
for (let n = 0; n < 150; n++) {
  const b = int(0, 6);
  const over = pick([`1:${b}`, `${b}:-1:1`, `[${Array.from({ length: int(0, 4) }, () => decimal()).join(' ')}]`, `linspace(0, 1, ${b})`, `0:0.25:${b / 4}`]);
  const op = pick(['+', '-', '.*']);
  const lines = [`x = ${decimal()};`, `s = ${pick(['0', '1', decimal()])};`, `for k = ${over}`, `  s = s ${op} k${pick(['', '.^2', ' * x', ' / 2'])};`];
  if (random() < 0.6) lines.push(`  if s ${pick(['>', '<', '==', '>=', '~='])} ${decimal()}${pick([', break', ', continue', ', x = -x;'])}${pick([', end', '\n  end'])}`);
  lines.push('end');
  if (random() < 0.6) lines.push(`c = 0;\nwhile ${pick(['abs(s) > 1', 's ~= 0', 'x < 10'])} && c < ${int(1, 40)}\n  s = s / 2; x = x + 1; c = c + 1;\nend`);
  if (random() < 0.4) lines.push(`f = @(t) t ${op} ${decimal()};\ny = f(s)`);
  if (random() < 0.3) lines.push(`z = g(s, x)\nfunction r = g(a, b)\n  r = ${pick(['a + b', 'a .* b', 'max(a, b)', 'a - b / 2'])};\nend`);
  record('program', lines.join('\n'), () => runProgram(lines.join('\n')));
}

// The example scripts of alisti/examples/, whole, as the Editor tab runs them.
for (const text of Object.values(EXAMPLES)) record('program', text, () => runProgram(text));
