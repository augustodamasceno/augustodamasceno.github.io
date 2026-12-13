/*
  Alisti Engine Battery

  Copyright (c) 2026, Augusto Damasceno.
  All rights reserved.

  SPDX-License-Identifier: BSD-2-Clause
*/
/* Battery for alisti/src/engine.js. Output: engine.json. Checked by test_engine.py. */
const { evaluate } = Alisti.engine;
const { create } = Alisti.workspace;
// One line, with ans already set (or not, when ans is null). An expression gives its value; name = expr gives
// { set, value }; plot(...) gives { draw: { kind, series: [{ x, y, spec }] } }, title(...) and the other figure
// statements { figure: change }; [a, b] = f(x) gives { outputs: [[name, value]] }. A line that
// ends with ; gives { quiet: true, out }. disp(x) gives { disp: value }, fprintf(...) gives { print: text }.
const line = (ws, text) => attempt(() => encode(text, evaluate(text, ws)));
// What a statement gave, as line() records it.
const encode = (text, r) => {
  let out;
  if (r.none) out = { none: true };
  else if (r.disp !== undefined) out = { disp: enc(r.disp) };
  else if (r.print !== undefined) out = { print: r.print };
  else if (r.outputs) out = { outputs: r.outputs.map((o) => [o.name, enc(o.value)]) };
  else if (r.draw) {
    const series = r.draw.series.map((s) => ({ x: enc(s.x), y: enc(s.y), spec: s.spec, ...(s.edges ? { edges: enc(s.edges) } : {}) }));
    out = { draw: { kind: r.draw.kind, series } };
  } else if (r.figure) out = { figure: r.figure };
  else out = r.name === 'ans' && !/^\s*ans\s*(\([^=]*\))?\s*=(?!=)/.test(text) ? enc(r.value) : { set: r.name, value: enc(r.value) };
  return r.quiet ? { quiet: true, out } : out;
};
const value = (text, ans) => {
  const ws = create();
  if (ans !== null) ws.set('ans', ans);
  return line(ws, text);
};

const R = (...v) => Alisti.matrix.row(Float64Array.from(v));
const complexOf = (re, im) => Alisti.matrix.cplx(1, 1, Float64Array.of(re), Float64Array.of(im));
const HAND = [
  ['1+2', 0], ['0.1+0.2', 0], ['1 + 2 * 3', 0], ['(1 + 2) * 3', 0], ['2^3^2', 0], ['-2^2', 0], ['2^-1', 0],
  ['2^0.5', 0], ['10/3', 0], ['1/0', 0], ['-1/0', 0], ['0/0', 0], ['1/-0', 0], ['-0', 0], ['0*-1', 0],
  ['1e308*10', 0], ['5e-324/2', 0], ['(-8)^(1/3)', 0], ['1^(0/0)', 0], ['(0/0)^0', 0], ['(-1)^(1/0)', 0],
  ['0^-1', 0], ['(-0)^-1', 0], ['(-0)^-2', 0], ['2^1024', 0], ['2^-1075', 0], ['ans', 42], ['ans*2', 21],
  ['ans^ans', 3], ['-ans', -0], ['ans', null], ['x', 0], ['1+y', 0], ['', 0], ['1+', 0], ['(1', 0], ['2 $ 3', 0],
  ['−3 × 4 ÷ 2', 0], ['9007199254740992 + 1', 0], ['9007199254740992 + 2', 0], ['1 - 0.9', 0],
  ['6.02214076e23 * 1.380649e-23', 0], ['299792458^2 * 1.66053906660e-27', 0], ['(1 + 1e-15)^1e15', 0],
  ['3*0.1', 0], ['0.1*3', 0], ['1e16 + 1 - 1e16', 0], ['1e16 - 1e16 + 1', 0], ['-(-(-(1)))', 0],
  // Functions and constants.
  ['sin(0)', 0], ['sin(pi)', 0], ['cos(pi)', 0], ['sin(pi/6)', 0], ['tan(pi/4)', 0], ['sqrt(2)', 0], ['sqrt(-1)', 0],
  ['sqrt(-0)', 0], ['log(0)', 0], ['log(-1)', 0], ['log(exp(1))', 0], ['exp(1)', 0], ['e', 0], ['log10(1000)', 0],
  ['log2(1024)', 0], ['atan2(1, 1)', 0], ['atan2(-0, -1)', 0], ['hypot(3, 4)', 0], ['hypot(1e300, 1e300)', 0],
  ['round(2.5)', 0], ['round(-0.5)', 0], ['round(3.5)', 0], ['abs(-0)', 0], ['floor(-0.5)', 0], ['ceil(-0.5)', 0],
  ['nthroot(-27, 3)', 0], ['nthroot(16, 4)', 0], ['nthroot(-16, 4)', 0], ['nthroot(8, -3)', 0], ['nthroot(2, 0.5)', 0],
  ['round(2.567, 2)', 0], ['round(1234, -2)', 0], ['round(2.675, 2)', 0], ['round(-2.5)', 0], ['2*pi', 0], ['nan', 0],
  ['NaN', 0], ['inf - inf', 0], ['Inf - inf', 0], ['-inf', 0], ['-Inf', 0], ['sqrt(sqrt(16))', 0],
  ['1 + sin(pi/2)', 0], ['sin(x)^2 + cos(x)^2', 0], ['asin(1)*2', 0], ['acosh(1)', 0], ['atanh(1)', 0],
  ['expm1(1e-10)', 0], ['log1p(1e-10)', 0], ['sinh(1)', 0], ['cosh(0)', 0], ['tanh(20)', 0], ['asinh(-0)', 0],
  // Errors of the engine.
  ['sin', 0], ['sin + 1', 0], ['sin()', 0], ['sin(1, 2)', 0], ['atan2(1)', 0], ['foo(1)', 0], ['ans(2)', 5],
  ['pi = 3', 0], ['sin = 2', 0], ['e = 1', 0], ['inf = 1', 0], ['Inf = 1', 0], ['NaN = 0', 0], ['nan(1)', 0],
  ['round(2.5, 0.5)', 0], ['round(1, 1/0)', 0], ['round(1, 2^31)', 0], ['round(1, 2, 3)', 0], ['round()', 0],
  ['nthroot(8)', 0], ['cbrt(8)', 0], ['round(foo, 0.5)', 0],
  // Vectors, as in MATLAB, computed as NumPy arrays.
  ['[1 2 3]', 0], ['[1, 2, 3]', 0], ['[1 -2]', 0], ['[1 - 2]', 0], ['[1 , -2]', 0], ['[1 -2 + 3]', 0], ['[]', 0],
  ['[5]', 0], ['[[1 2] 3 [4]]', 0], ['[ans ans]', 7], ['[1 2] + 1', 0], ['[1 2] .* [3 4]', 0], ['[1 2] * [3 4]', 0],
  ['[1 2] * 2', 0], ['2 * [1 2]', 0], ['[1 2] / 2', 0], ['2 / [1 2]', 0], ['2 ./ [1 2]', 0], ['[1 2] ./ [0 -0]', 0],
  ['[1 2] ^ 2', 0], ['[1 2] .^ 2', 0], ['2 .^ [1 2]', 0], ['[-0 -inf 4] .^ 0.5', 0], ['[1 2 3] + [1 2]', 0],
  ['sin([0 pi])', 0], ['sqrt([4 -1 0])', 0], ['round([2.5 3.5 -0.5])', 0], ['round([1.234 5.678], 1)', 0],
  ['round(1.5, [1 2])', 0], ['hypot([3 5], 4)', 0], ['hypot([3 5], [4 12])', 0], ['hypot([3 5], [4 12 1])', 0],
  ['nthroot([8 -27 16], 3)', 0], ['atan2([1 -1], [-1 -1])', 0], ['-[1 2]', 0], ['+[1 -0]', 0], ['abs([-1 -0])', 0],
  ['linspace(0, 1, 5)', 0], ['linspace(0, 1)', 0], ['linspace(0, 1, 1)', 0], ['linspace(0, 1, 0)', 0],
  ['linspace(1, 0, 4)', 0], ['linspace(0, 1, 2.5)', 0], ['linspace(0, 1, -1)', 0], ['linspace([0 1], 1)', 0],
  // Matrices, as in MATLAB, computed as 2-D NumPy arrays.
  ['[1 2; 3 4]', 0], ['[1 2; 3]', 0], ['[1; 2; 3]', 0], ['[[1 2]; [3 4]]', 0], ['[[1; 2] [3; 4]]', 0], ['[1 2; []]', 0],
  ['[[] []; 5]', 0], ['[1 2]\'', 0], ['[1 2; 3 4]\'', 0], ["[1 2].'", 0], ["5'", 0], ["[]'", 0],
  ['[1 2; 3 4] * [5; 6]', 0], ['[1 2; 3 4] * [5 6]', 0], ['[1 2] * [3; 4]', 0], ['[1; 2] * [3 4]', 0],
  ['[1 2; 3 4] * [1 0; 0 1]', 0], ['zeros(2, 0) * zeros(0, 3)', 0], ['[0.1 0.2 0.3] * [3; 2; 1]', 0],
  ['[1e308 1e308] * [10; -10]', 0], ['[inf 1] * [1; -inf]', 0], ['[nan 1] * [0; 1]', 0], ['[1 2; 3 4] / [1 2; 3 4]', 0],
  ['[1 2; 3 4] ^ 2', 0], ['[1 2; 3 4] .^ 2', 0], ['[1 2; 3 4] + [10 20]', 0], ['[1 2; 3 4] + [10; 20]', 0],
  ['[1 2 3] + [10; 20]', 0], ['[1 2; 3 4] + [1 2 3]', 0], ['sin([0 1; 2 3])', 0], ['hypot([3; 5], [4 12])', 0],
  ['1:5', 0], ['5:-1:1', 0], ['0:0.1:0.3', 0], ['0:0.1:1', 0], ['1:0', 0], ['1:0:5', 0], ['1:inf', 0], ['1:nan', 0],
  ['0:1e-300:1', 0], ['[1:3; 4:6]', 0], ['(1:3)\'', 0], ['-1:1', 0], ['1:3 + 1', 0], ['[1 2]:3', 0], ['0.5:2.5', 0],
  ['-5:2.5:5', 0], ['1e15:1e15+3', 0], ['10:-3:-10', 0],
  ['size([1 2; 3 4; 5 6])', 0], ['size([])', 0], ['size(5)', 0], ['size([1 2 3], 2)', 0], ['size([1 2 3], 3)', 0],
  ['size([1 2], 0)', 0], ['numel([1 2; 3 4])', 0], ['length([1 2; 3 4; 5 6])', 0], ['length([])', 0], ['numel([])', 0],
  ['zeros(2)', 0], ['zeros(2, 3)', 0], ['zeros([2 3])', 0], ['zeros', 0], ['zeros(0)', 0], ['zeros(-1)', 0],
  ['zeros(1.5)', 0], ['zeros(1, 2, 3)', 0], ['zeros([1 2 3])', 0], ['zeros(1e7)', 0], ['ones(2, 1)', 0], ['ones(1)', 0],
  ['eye(3)', 0], ['eye(2, 3)', 0], ['eye', 0], ['rand', 0], ['rand(2)', 0], ['rand(1, 3)', 0], ['randn(2, 2)', 0],
  ['reshape(1:6, 2, 3)', 0], ['reshape(1:6, [3 2])', 0], ['reshape([1 2; 3 4], 1, 4)', 0], ['reshape(1:6, 4, 2)', 0],
  ['reshape(1:6, 6)', 0], ['repmat([1 2], 2, 3)', 0], ['repmat([1; 2], 2)', 0], ['repmat(7, [1 3])', 0], ['repmat(1, -1)', 0],
  ['end', 0], ['end + 1', 0], ['ans(end)', 7], ['ans(:)', 7], ['plot([1 2; 3 4])', 0], ['plot([1 2]\', [3 4])', 0],
  ['rng(1)', 0], ['rng(-1)', 0], ['rng(1.5)', 0], ['rng(2^32)', 0], ['rng()', 0], ['1 + rng(1)', 0], ['rng = 3', 0],
  ['zeros = 1', 0], ['end = 1', 0], ['size = 2', 0], ['x(1) = 5', 0], ['x(3) = 5', 0], ['x(2, 3) = 1', 0],
  ['x(:) = 1', 0], ['x(0) = 1', 0], ['x(1.5) = 1', 0], ['x() = 1', 0], ['x(1, 2, 3) = 1', 0], ['x(2) = []', 0],
  ['ans(2) = 9', 4], ['ans(1:3) = [7 8 9]', 4], ['ans(1:3) = [7 8]', 4], ['pi(1) = 3', 0], ['sin(1) = 2', 0],
  ['linspace(0, 1, 1e7)', 0], ['linspace(0)', 0], ['linspace(0, 5e-324, 3)', 0], ['linspace(-1e308, 1e308, 5)', 0],
  ['2.*3', 0], ['2./4', 0], ['2.^3', 0], ['2. * 3', 0], ['1 + 2;', 0], ['[1 2];', 0], ['ans(1)', 4],
  ['ans(2)', 4], ['ans(0)', 4], ['ans(1.5)', 4], ['ans([1 1])', 4], ['ans(1, 1)', 4],
  ['plot([1 2 3])', 0], ['plot([1 2], [3 4])', 0], ['plot(1, 2)', 0], ['plot([1 2], [3 4 5])', 0], ['plot()', 0],
  ['plot(1, 2, 3)', 0], ['plot(1, 2, 3, 4, 5, 6, 7, 8)', 0], ['plot([1 2], [3 4], [1 2], [5 6]);', 0],
  ['p = plot(1)', 0], ['1 + plot(1)', 0], ['plot = 2', 0], ['linspace = 2', 0], ['plot', 0], ['plot([])', 0],
  ['1 + 2 % three', 0], ['a = 2; % two', 0], ['[1 2] % [3 4]', 0], ['% only a comment', 0],
  ['[1 2', 0], ['[1, 2,]', 0], ['[1; 2]', 0], ['1;;', 0], ['a = [1 2];', 0], ['a = b', 0], ['a = 2 +', 0],
  ['a = 2', 0], ['ans = 7', 0], ['x1 = sqrt(2)', 0], ['sin(foo(1))', 0], ['sqrt(1) + x', 0],
  // Data functions, with MATLAB's call forms and NumPy's values.
  ['sum([1 2 3])', 0], ['sum([1 2; 3 4])', 0], ['sum([1 2; 3 4], 2)', 0], ['sum([1; 2; 3])', 0], ['sum(5)', 0],
  ['sum([])', 0], ['sum([], 1)', 0], ['sum([], 2)', 0], ['sum(zeros(0, 3))', 0], ['sum(zeros(3, 0))', 0],
  ['sum([1 2], 3)', 0], ['sum([1 2], 0)', 0], ['sum([1 2], 1.5)', 0], ['sum([1 2], [1 2])', 0], ['sum()', 0],
  ['sum(1, 2, 3)', 0], ['sum', 0], ['sum = 3', 0], ['sum(0.1 * ones(1, 10))', 0], ['sum([1e16 1 -1e16])', 0],
  ['prod([1 2 3 4])', 0], ['prod([])', 0], ['prod([1 2; 3 4])', 0], ['mean([1 2 3 4])', 0], ['mean([])', 0],
  ['mean([1 2; 3 4], 2)', 0], ['mean(zeros(0, 2))', 0], ['median([3 1 2])', 0], ['median([4 1 3 2])', 0],
  ['median([])', 0], ['median([1 nan 3])', 0], ['median([-0 -0])', 0], ['median([1 2; 3 4; 5 6])', 0],
  ['cumsum([1 2 3])', 0], ['cumsum([1 2; 3 4])', 0], ['cumsum([1 2; 3 4], 2)', 0], ['cumsum([])', 0],
  ['cumprod([1 2 3 4])', 0], ['var([1 2 3 4])', 0], ['var([1 2 3 4], 1)', 0], ['var([1 2 3 4], [])', 0],
  ['var([1 2; 3 5], 0, 2)', 0], ['var([1 2; 3 5], [], 1)', 0], ['var(5)', 0], ['var(5, 1)', 0], ['var([])', 0],
  ['var([1 2], 2)', 0], ['var([1 2], 0.5)', 0], ['var([1 2], [0 1])', 0], ['var([1 2], 0, 3)', 0], ['std([2 4 4 4 5 5 7 9])', 0],
  ['std([2 4 4 4 5 5 7 9], 1)', 0], ['std([1 2; 3 5], 0, 2)', 0], ['max([3 1 4 1 5])', 0], ['max([1 2; 3 4])', 0],
  ['max([1 2; 3 4], [], 2)', 0], ['max([1 nan 3])', 0], ['max([nan nan])', 0], ['max([])', 0], ['max(zeros(0, 3))', 0],
  ['max([1 5 3], 2)', 0], ['max([1 5 3], [4 2 6])', 0], ['max([1 nan], [nan nan])', 0], ['max([1 2], [1 2 3])', 0],
  ['max([1 2], 1, 2)', 0], ['max([1 2], [], 3)', 0], ['max(-0, 0)', 0], ['max(0, -0)', 0], ['min([3 1 4 1 5])', 0],
  ['min([1 2; 3 4], [], 1)', 0], ['min([nan -inf])', 0], ['sort([3 1 2])', 0], ['sort([3 1 2]\')', 0],
  ['sort([3 nan 1 -inf])', 0], ['sort([1 2; 0 5], 2)', 0], ['sort([0 -0 0])', 0], ['sort([])', 0], ['find([0 1 0 2])', 0],
  ['find([0 1; 2 0])', 0], ['find([0 1 0 2], 1)', 0], ['find([0 0])', 0], ['find([])', 0], ['find([nan 0])', 0],
  ['find([1 2], 0)', 0], ['find([1 2], 1.5)', 0], ['find(zeros(0, 3))', 0], ['find(zeros(1, 0))', 0], ['find(5)', 0],
  ['any([0 0 1])', 0], ['any([0 0])', 0], ['any([])', 0], ['any([nan 0])', 0], ['any([0 1; 0 0])', 0],
  ['any([0 1; 0 0], 2)', 0], ['all([1 2 3])', 0], ['all([1 0])', 0], ['all([])', 0], ['all([1 1; 0 1])', 0],
  ['diff([1 4 9 16])', 0], ['diff([1 4 9 16], 2)', 0], ['diff([1 4 9 16], 5)', 0], ['diff([1 2; 4 8])', 0],
  ['diff([1 2; 4 8], 1, 2)', 0], ['diff([1 4 9], [])', 0], ['diff([1 4 9], 0)', 0], ['diff([1 4 9], 1.5)', 0],
  ['diff(5)', 0], ['diff([])', 0], ['trapz([1 2 3])', 0], ['trapz([1 2; 3 4])', 0], ['trapz([1 2; 3 4], 2)', 0],
  ['trapz([0 1 3], [1 2 3])', 0], ['trapz(0.5, [1 2 3])', 0], ['trapz([0 1], [1 2; 3 4])', 0],
  ['trapz([0 1], [1 2; 3 4], 2)', 0], ['trapz([0 1 2], [1 2; 3 4])', 0], ['trapz([1 2; 3 4], [1 2; 3 5])', 0],
  ['trapz([1 2 3], 3)', 0], ['trapz([])', 0], ['trapz(5)', 0], ['trapz(linspace(0, pi, 101), sin(linspace(0, pi, 101)))', 0],
  // Several outputs, as in MATLAB.
  ['[m, i] = max([3 1 4 1 5])', 0], ['[m i] = min([3 1 4 1 5])', 0], ['[~, i] = max([1 5 5])', 0],
  ['[m, ~] = max([1 5 5]);', 0], ['[m, i] = max([1 2; 4 3])', 0], ['[m, i] = max([1 2; 4 3], [], 2)', 0],
  ['[m, i] = max([nan nan])', 0], ['[m, i] = max([nan -inf])', 0], ['[m, i] = max([])', 0], ['[m, i] = max(1, 2)', 0],
  ['[m, i, j] = max([1 2])', 0], ['[b, k] = sort([3 1 2])', 0], ['[b, k] = sort([2 1; 1 2], 2)', 0],
  ['[r, c] = size([1 2 3; 4 5 6])', 0], ['[r, c] = size(5)', 0], ['[r, c] = size([1 2], 1)', 0], ['[r] = size([1 2])', 0],
  ['[r, c, d] = size([1 2])', 0], ['[r, c] = find([0 1; 2 0])', 0], ['[r, c, v] = find([0 7; 8 0])', 0],
  ['[r, c] = find([0 1 1], 1)', 0], ['[k] = find([0 1])', 0], ['[a, b] = sum([1 2])', 0], ['[a, b] = sin(1)', 0],
  ['[a, b] = 5', 0], ['[a, b] = [1 2]', 0], ['[a, b] = (max([1 2]))', 0], ['[a, b] = plot(1)', 0], ['[a, b] = foo(1)', 0],
  ['[pi, i] = max([1 2])', 0], ['[m, sum] = max([1 2])', 0], ['[a, a] = max([1 5])', 0], ['[~, ~] = max([1 2])', 0],
  ['[ans, i] = max([4 9])', 0], ['[m, i] = ans(1)', 5], ['[m, i] = max(x)', 0], ['[m, i] = max([1 2]', 0],
  // Text: char arrays, as in MATLAB. Arithmetic takes the codes of the letters.
  ["'abc'", 0], ["''", 0], ["'it''s'", 0], ["'a'", 0], ["'a' + 1", 0], ["'abc' + 1", 0], ["'abc' * 2", 0], ["-'a'", 0],
  ["+'a'", 0], ["'ab' .* 'cd'", 0], ["'ab' == 'cd'", 0], ["'abc' + [1 2]", 0], ["'abc'''", 0], ["'abc'.'", 0],
  ["['ab' 'cd']", 0], ["['ab'; 'cd']", 0], ["['ab'; 'c']", 0], ["['a' 66 67]", 0], ["[72 'i']", 0], ["['a' 1.5]", 0],
  ["['a' -1]", 0], ["['a' 65536]", 0], ["['a' 65535]", 0], ["['a' []]", 0], ["['' '']", 0], ["['' 65]", 0],
  ["[ans 'b']", 97], ["[ans 'b']", 0.5], ["['x' ans]", 0], ["'abc'(2)", 0], ["'a':'e'", 0], ["1:'c'", 0],
  ["\"abc\"", 0], ["double('Hi')", 0], ["double('')", 0], ["double(5)", 0], ["char([72 105])", 0], ["char(72)", 0],
  ["char('ok')", 0], ["char([72; 105])", 0], ["char(1.5)", 0], ["char(-1)", 0], ["char(65536)", 0], ["char([])", 0],
  ["char(nan)", 0], ["char()", 0], ["char(1, 2)", 0], ["double", 0], ["char = 1", 0], ["sprintf = 2", 0],
  ["sin('a')", 0], ["sqrt('abc')", 0], ["round('a', 1)", 0], ["round(1.25, '1')", 0], ["hypot('a', 1)", 0],
  ["max('abc')", 0], ["mean('abc')", 0], ["sum('abc')", 0], ["sum('')", 0], ["sum(['ab'; 'cd'], 2)", 0],
  ["sum('abc', 'a')", 0], ["sort('hello')", 0], ["sort(['db'; 'ca'], 2)", 0], ["[s, k] = sort('cab')", 0],
  ["size('hello')", 0], ["size('')", 0], ["size('abc', 2)", 0], ["[r, c] = size('ab')", 0], ["numel('hello')", 0],
  ["length('hello')", 0], ["reshape('abcd', 2, 2)", 0], ["repmat('ab', 2, 2)", 0], ["reshape(1:4, 'a', 2)", 0],
  ["linspace('a', 5)", 0], ["zeros('a')", 0], ["plot('abc')", 0], ["find('ab')", 0], ["numel(sprintf(''))", 0],
  // sprintf, num2str, disp and fprintf.
  ["sprintf('%d', 42)", 0], ["sprintf('%d', 1.5)", 0], ["sprintf('%5.2f|', pi)", 0], ["sprintf('%e', 12345.678)", 0],
  ["sprintf('%g', 0.0001)", 0], ["sprintf('%g', 1e-5)", 0], ["sprintf('%x', 255)", 0], ["sprintf('%o', 8)", 0],
  ["sprintf('%c', 72, 105)", 0], ["sprintf('%s', 'hi')", 0], ["sprintf('%s and %s', 'a', 'b')", 0],
  ["sprintf('%d,', [1 2 3])", 0], ["sprintf('%d,', [1 2; 3 4])", 0], ["sprintf('%d %d\\n', 1:5)", 0],
  ["sprintf('x')", 0], ["sprintf('x', 1)", 0], ["sprintf('%d')", 0], ["sprintf('')", 0], ["sprintf('%%')", 0],
  ["sprintf('%d', inf)", 0], ["sprintf('%d', -inf)", 0], ["sprintf('%f', nan)", 0], ["sprintf('%d', [])", 0],
  ["sprintf('%q', 1)", 0], ["sprintf('%', 1)", 0], ["sprintf(5)", 0], ["sprintf(['a'; 'b'])", 0], ["sprintf()", 0],
  ["sprintf('%s', 65)", 0], ["sprintf('%d', 'ab')", 0], ["sprintf('%s', 3.5)", 0], ["sprintf('%.3s', 'abcdef')", 0],
  ["sprintf('%d', ans)", 0.1], ["sprintf('%.20f', ans)", 0.1], ["sprintf('%.17g', ans)", 2 / 3],
  ["sprintf('%s', ['ab'; 'cd'])", 0], ["sprintf('%d', 2^53 + 2)", 0], ["sprintf('%f', 1e300)", 0],
  ["sprintf('%5.1f|%-5d|%+d', 2.25, 3, 4)", 0], ["sprintf('it''s %d', 1)", 0], ["sprintf('\\t%d\\\\', 1)", 0],
  ["num2str(pi)", 0], ["num2str(42)", 0], ["num2str(-0.5)", 0], ["num2str(123456.789)", 0], ["num2str(1e-10)", 0],
  ["num2str(inf)", 0], ["num2str(-inf)", 0], ["num2str(nan)", 0], ["num2str(-0)", 0], ["num2str(1e20)", 0],
  ["num2str(pi, 8)", 0], ["num2str(pi, 0)", 0], ["num2str(pi, 1.5)", 0], ["num2str(pi, '%10.5f')", 0],
  ["num2str('abc')", 0], ["num2str([1 2])", 0], ["num2str()", 0], ["num2str(pi, [1 2])", 0], ["num2str(2^60)", 0],
  ["disp(5)", 0], ["disp('hello')", 0], ["disp([1 2; 3 4])", 0], ["disp([])", 0], ["disp(ans)", 7], ["disp()", 0],
  ["disp(1, 2)", 0], ["x = disp(1)", 0], ["fprintf('%d\\n', 42)", 0], ["fprintf('hello')", 0],
  ["fprintf('%d %d\\n', [1 2; 3 4])", 0], ["fprintf('%s\\n', 'abc')", 0], ["fprintf(5)", 0], ["fprintf('%q')", 0],
  ["y = fprintf('a')", 0], ["fprintf()", 0], ["disp(sprintf('%.2f', pi))", 0], ["['x = ' num2str(42)]", 0],
  ["['pi is ' num2str(pi)]", 0], ["[num2str(1) 'a'; 'bc']", 0], ["'abc' (2)", 0],
  ["'a😀b'", 0], ["size('a😀b')", 0], ["double('😀')", 0], ['"a😀"', 0], ['strlength("a😀")', 0],
  // Strings: "text" is a 1×1 string array. + joins them.
  ['"abc"', 0], ['""', 0], ['"say ""hi"""', 0], ['"it\'s"', 0], ['"a" + "b"', 0], ['"a" + \'bc\'', 0],
  ["'bc' + \"a\"", 0], ['"x" + 1', 0], ['"x" + pi', 0], ['1.5 + "x"', 0], ['"x" + [1 2]', 0], ['"x" + []', 0],
  ['"x" + inf', 0], ['"x" + nan', 0], ['"x" + -0', 0], ['"a" - "b"', 0], ['"a" * 2', 0], ['-"a"', 0], ['+"a"', 0],
  ['"a":"c"', 0], ['1:"c"', 0], ['["a" "bc"]', 0], ['["a", "bc"]', 0], ['["a"; "bc"]', 0], ['["a" \'bc\']', 0],
  ['["a" 1 2.5]', 0], ['["a" [1 2]]', 0], ['["a" []]', 0], ['["a" \'\']', 0], ['["a" [\'xy\'; \'zw\']]', 0],
  ['["a"; [\'xy\'; \'zw\']]', 0], ['["a" "b"; "c"]', 0], ['["a" "b"] + "!"', 0], ['["a" "b"] + ["1"; "2"]', 0],
  ['["a" "b"] + ["1" "2" "3"]', 0], ['["a" "b"]\'', 0], ['"abc"\'', 0], ['ans + "s"', 5], ['"s" + ans', 0.1],
  ['string(5)', 0], ['string(pi)', 0], ['string(\'abc\')', 0], ['string(\'\')', 0], ['string([\'ab\'; \'cd\'])', 0],
  ['string("x")', 0], ['string([])', 0], ['string([1 2])', 0], ['string()', 0], ['strlength("abc")', 0],
  ['strlength(["a" "bcd"; "" "ef"])', 0], ['strlength(\'abc\')', 0], ['strlength(\'\')', 0],
  ['strlength([\'ab\'; \'cd\'])', 0], ['strlength(5)', 0], ['char("abc")', 0], ['char(["a" "bcd"])', 0],
  ['char(["a"; "bcd"])', 0], ['char("")', 0], ['char(["" ""])', 0], ['double("12")', 0], ['sin("a")', 0],
  ['sum("a")', 0], ['num2str("a")', 0], ['num2str(1, "a")', 0], ['size("abc")', 0], ['size(["a" "b" "c"])', 0],
  ['numel("abc")', 0], ['length(["a"; "b"])', 0], ['[r, c] = size(["a" "b"])', 0], ['reshape(["a" "b" "c" "d"], 2, 2)', 0],
  ['repmat("ab", 2, 3)', 0], ['repmat(["a" "b"], 2)', 0], ['reshape("a", 1, 2)', 0], ['plot("a")', 0],
  ['sprintf("%d", 5)', 0], ['sprintf("x")', 0], ['sprintf("")', 0], ['sprintf(\'%s\', "abc")', 0],
  ['sprintf(\'%s|\', ["a" "bc"; "d" "e"])', 0], ['sprintf(\'%s|\', "")', 0], ['sprintf(\'%5s|\', "")', 0],
  ['sprintf(\'%d\', "a")', 0], ['sprintf(\'%c.\', "ab")', 0], ['sprintf(["a" "b"])', 0], ['sprintf("%q")', 0],
  ['fprintf("%d\\n", 3)', 0], ['fprintf(\'%s\\n\', "hi")', 0], ['disp("hello")', 0], ['disp(["a" "b"])', 0],
  ['x = "a"', 0], ['string = 1', 0], ['"abc"(1)', 0], ['[a, b] = "x"', 0],
  // Logic: comparisons and & | ~ give logical arrays, as MATLAB and NumPy's bool.
  ['1 == 1', 0], ['1 ~= 1', 0], ['1 < 2', 0], ['2 <= 2', 0], ['3 > 4', 0], ['4 >= 5', 0], ['nan == nan', 0],
  ['nan ~= nan', 0], ['nan < 1', 0], ['-0 == 0', 0], ['inf > 1e308', 0], ['[1 2 3] == 2', 0], ['[1 2 3] > [3 2 1]', 0],
  ['[1; 2] < [1 2 3]', 0], ['[1 2] == [1 2 3]', 0], ['(1:3)\' >= 2', 0], ['\'abc\' == \'abd\'', 0], ['\'a\' < 98', 0],
  ['\'ab\' == \'abc\'', 0], ['"a" == "a"', 0], ['"a" ~= "b"', 0], ['["a" "b"] == "a"', 0], ['"1" == 1', 0],
  ['"a" == \'a\'', 0], ['"a" < "b"', 0], ['[string(nan) "a"] == string(nan)', 0], ['[string(nan) "a"] ~= "a"', 0],
  ['true', 0], ['false', 0], ['true + true', 0], ['-true', 0], ['true * 3', 0], ['true(2)', 0], ['false(1, 3)', 0],
  ['true(0)', 0], ['true(2, 0)', 0], ['~0', 0], ['~5', 0], ['~[1 0 2]', 0], ['~nan', 0], ['~[]', 0], ['~\'a\'', 0],
  ['~"a"', 0], ['~~3', 0], ["~'ab'", 0], ["[~'a' 1]", 0], ['1 & 0', 0], ['1 | 0', 0], ['[1 0 1] & [1 1 0]', 0], ['[1 0] | [0; 1]', 0], ['nan & 1', 0],
  ['0 & nan', 0], ['[] & 1', 0], ['[1 2] & [1 2 3]', 0], ['"a" & 1', 0], ['1 && 0', 0], ['0 || 1', 0], ['0 && nan', 0],
  ['1 || nan', 0], ['1 && nan', 0], ['[1 1] && 1', 0], ['[] || 1', 0], ['0 || [1 1]', 0], ['1 || [1 1]', 0], ['"a" && 1', 0],
  ['1 && \'a\'', 0], ['1 < 2 < 3', 0], ['3 > 2 > 1', 0], ['1 == 1 == 1', 0], ['1:3 == 1:3', 0], ['1 + 1 == 2', 0],
  ['2 > 1 & 1 > 2 | 1', 0], ['~1 == 0', 0], ['-1 < -0', 0], ['2^~0', 0], ['logical(5)', 0], ['logical([2 0 -1])', 0],
  ['logical(nan)', 0], ['logical(\'a\')', 0], ['logical("a")', 0], ['logical([])', 0], ['not(1)', 0], ['and(1, 0)', 0],
  ['or([0 0], [0 1])', 0], ['xor(1, 1)', 0], ['xor([1 0], [1 1])', 0], ['xor(nan, 1)', 0], ['isnan([1 nan inf])', 0],
  ['isinf([1 nan -inf])', 0], ['isfinite([1 nan inf])', 0], ['isnan(\'a\')', 0], ['isempty([])', 0], ['isempty(0)', 0],
  ['isempty(\'\')', 0], ['isempty("")', 0], ['isempty(zeros(0, 3))', 0], ['islogical(true)', 0], ['islogical(1)', 0],
  ['islogical(1 > 0)', 0], ['any([0 0 1])', 0], ['all([1 1 0])', 0], ['any([])', 0], ['all([])', 0], ['any([0 1; 0 0])', 0],
  ['sum([1 2 3] > 1)', 0], ['mean([true false])', 0], ['max([true false])', 0], ['find([1 2 3] > 1)', 0],
  ['double(true)', 0], ['char(true + 64)', 0], ['string(true)', 0], ['string([true false])', 0], ['num2str(true)', 0],
  ['sprintf(\'%d\', 1 > 0)', 0], ['[true false]', 0], ['[true 2]', 0], ['[true; false]', 0], ['[true []]', 0],
  ['[true \'a\']', 0], ['[true "a"]', 0], ['(1:3 > 1)\'', 0], ['reshape([1 0 1 0] > 0, 2, 2)', 0], ['repmat(true, 1, 3)', 0],
  ['size(true(2, 3))', 0], ['numel(1 > 0)', 0], ['true:3', 0], ['1:true', 0], ['linspace(0, true, 3)', 0], ['true = 1', 0],
  ['x = 5 > 3', 0], ['sin(true)', 0], ['abs(-(1 > 0))', 0], ['diff([1 3 2] > 1)', 0], ['sort([1 0 1] > 0)', 0],
  // Logical indexes pick the places where they are true, as MATLAB's x(find(L)).
  ['ans(ans > 2)', R(1, 3, 5, 2)], ['ans(logical([1 0 1 0]))', R(1, 3, 5, 2)], ['ans([1 0 1 0])', R(1, 3, 5, 2)],
  ['ans(ans > 10)', R(1, 3, 5, 2)], ['ans(true)', 7], ['ans(false)', 7], ['ans(logical([0 0 0 0 1]))', R(1, 3, 5, 2)],
  ['ans(logical([1 0 0 0 0]))', R(1, 3, 5, 2)], ['ans(logical([1 0 1]))', R(1, 3, 5, 2)], ['ans(~isnan(ans))', R(1, NaN, 2)],
  ['ans(ans > 2 & ans < 5)', R(1, 3, 5, 2)], ['ans(end > 1)', R(1, 2)],
  // Figures: what to draw, and changes to the current figure.
  ['plot([1 2 3])', 0], ['plot([1 2], [3 4])', 0], ['plot([1 2], [3 4], \'--o\')', 0], ['plot([3 1 2], \'r:\')', 0],
  ['plot(1:3, [1 4 9], \'k.\', 1:3, [1 2 3], \'-.\')', 0], ['plot(1:2, 1:2, 1:2, 2:3, 1:2, 3:4)', 0],
  ['plot(1:2, 1:2, 1:2, 2:3, 1:2, 3:4, 1:2, 4:5)', 0], ['plot(1:3, \'--x\', 1:3)', 0], ['plot([1 2], \'abc\')', 0],
  ['plot([1 2], [3 4], "r")', 0], ['plot([1 2], [3 4], [\'r\'; \'g\'])', 0], ['plot(\'abc\')', 0], ['plot()', 0],
  ['plot([1 2; 3 4])', 0], ['plot([1 2], [1 2 3])', 0], ['plot(5)', 0], ['plot([1 2], \'ooo\')', 0],
  ['plot(1:3, [1 2 3], \'\')', 0], ['semilogy(1:3, [1 10 100])', 0], ['loglog([1 10], [1 100], \'o-\')', 0],
  ['semilogy([1 2])', 0], ['scatter([1 2 3], [3 1 2])', 0], ['scatter([1 2], [3 1 2])', 0], ['scatter(1)', 0],
  ['bar([3 1 2])', 0], ['bar([1 2 4], [3 1 2])', 0], ['bar([2 1], [3 1])', 0], ['bar([1 1], [3 1])', 0],
  ['bar([1 nan], [3 1])', 0], ['bar(\'ab\')', 0], ['histogram([1 2 2 3 3 3])', 0], ['histogram([1 2 2 3 3 3], 3)', 0],
  ['histogram(5)', 0], ['histogram([])', 0], ['histogram([1 nan 2 inf])', 0], ['histogram([1 2], 0)', 0],
  ['histogram([1 2], 1.5)', 0], ['histogram([1 2], 1001)', 0], ['histogram([-1e308 1e308])', 0],
  ['histogram([5e-324 1e-323], 5)', 0], ['histogram([1 2; 3 4])', 0], ['histogram(\'abc\')', 0],
  ['title(\'Sine\')', 0], ['title("Sine")', 0], ['title(5)', 0], ['title([\'ab\'; \'cd\'])', 0], ['title(["a" "b"])', 0],
  ['xlabel(\'t (s)\')', 0], ['ylabel(\'\')', 0], ['title()', 0], ['legend(\'a\', \'b\')', 0], ['legend(["a" "b"])', 0],
  ['legend(\'off\')', 0], ['legend off', 0], ['legend("off")', 0], ['legend(1)', 0], ['legend(\'a\', ["b"; "c"])', 0],
  ['grid on', 0], ['grid off', 0], ['grid', 0], ['grid(\'on\')', 0], ['grid maybe', 0], ['grid on;', 0],
  ['hold on', 0], ['hold off % done', 0], ['hold', 0], ['hold(1)', 0], ['hold on off', 0], ['axis([0 1 -1 1])', 0],
  ['axis([0 1 1 -1])', 0], ['axis([0 1 -1])', 0], ['axis([0 inf 0 1])', 0], ['axis tight', 0], ['axis auto', 0],
  ['axis equal', 0], ['axis(5)', 0], ['subplot(2, 1, 1)', 0], ['subplot(2, 2, 4)', 0], ['subplot(2, 2, 5)', 0],
  ['subplot(5, 1, 1)', 0], ['subplot(1, 1, 1.5)', 0], ['subplot(2, 1)', 0], ['x = title(\'a\')', 0], ['title', 0],
  ['plot = 1', 0], ['hold = 1', 0], ['y = hold', 0], ['[a, b] = plot(1)', 0],
  // Numerical methods and the solving operators, through the engine.
  ['[2 1; 1 3] \\ [3; 5]', 0], ['[4 -2; 1 1] \\ [2 1; 3 4]', 0], ['2 \\ [4 6]', 0], ['2 \\ 8', 0], ['[1 2 3] / [4 5 6]', 0],
  ['[1 2; 3 4] / [5 6; 7 8]', 0], ['[1 2] / 2', 0], ['3 / [1 2]', 0], ['[1 2; 3 4] \\ [1 2 3]', 0], ['[1 2 3] \\ 4', 0],
  ['[1; 2; 3] \\ [2; 4.1; 5.9]', 0], ['[1 1; 1 2; 1 3] \\ [1; 2; 2]', 0], ['[1 2; 2 4] \\ [1; 2]', 0], ['[] \\ []', 0],
  ["'ab' \\ 2", 0], ['"a" \\ 2', 0], ['ans \\ 2', 4], ['1 \\ 2 \\ 4', 0], ['-[1 0; 0 2] \\ [1; 1]', 0],
  ['polyval([1 2 3], 2)', 0], ['polyval([1 0 -1], [1 2; 3 4])', 0], ['polyval([], 3)', 0], ['polyval(3)', 0],
  ['polyval([1 2; 3 4], 1)', 0], ["polyval('ab', 1)", 0], ['p = polyfit([1 2 3], [2 4 6], 1)', 0],
  ['polyfit(1:5, [1 4 9 16 25], 2)', 0], ['polyfit(1:2, 1:2, 3)', 0], ['polyfit(1:3, 1:3, 1.5)', 0], ['polyfit(1:3, 1:4, 1)', 0],
  ['interp1([1 2 3], [10 20 30], 2.5)', 0], ['interp1([3 1 2], [30 10 20], [0.5 1.5 3])', 0],
  ["interp1([1 2], [1 4], 1.5, 'linear')", 0], ['interp1([1 2], [1 4], 1.5, "linear")', 0],
  ["interp1([1 2], [1 4], 1.5, 'spline')", 0], ['interp1([1 1 2], [1 2 3], 1.5)', 0], ['interp1([1 2], [1 2 3], 1.5)', 0],
  ['interp1([1 2], [1 2], [1.5; nan; 3])', 0], ['interp1(1, 2, 1)', 0], ['interp1([1 2], [1 2], 1, 2)', 0],
  ['conv([1 2], [1 3])', 0], ['conv([1; 2], [1 3])', 0], ['conv([1; 2], [1; 3])', 0], ['conv([], [1 2])', 0],
  ['conv([1 2; 3 4], 1)', 0], ['conv(0.1 * [1 2 3], [3 2 1])', 0],
  ['filter(1, [1 -0.5], [1 1 1 1])', 0], ['filter([1 1] / 2, 1, [2 4 6 8])', 0], ['filter([1 2], [2 1], [1 0 0; 0 1 0])', 0],
  ['filter(1, 0, 1)', 0], ['filter([], 1, 1)', 0], ['filter(1, [1 2], 5)', 0],
  ['det([1 2; 3 4])', 0], ['det(5)', 0], ['det([])', 0], ['det([1 2 3])', 0], ['det(magic)', 0], ['det(eye(3) * 2)', 0],
  ['inv([2 0; 0 4])', 0], ['inv([1 2; 2 4])', 0], ['inv(4)', 0], ['inv([])', 0], ['inv(1:3)', 0], ['inv([4 7; 2 6])', 0],
  ['norm([3 4])', 0], ['norm([3; 4], 1)', 0], ['norm([3 -4], inf)', 0], ["norm([3 -4], 'inf')", 0], ['norm([3 -4], -inf)', 0],
  ["norm([1 2; 3 4], 'fro')", 0], ['norm([1 2; 3 4], 1)', 0], ['norm([1 2; 3 4], inf)', 0], ['norm([1 2; 3 4])', 0],
  ['norm([1e200 1e200])', 0], ['norm([1 2], 3)', 0], ['norm([1 2], 0)', 0], ["norm([1 2], 'x')", 0], ['norm([])', 0],
  ['norm(-5)', 0], ['norm([nan 1])', 0], ['norm("a")', 0],
  ['fzero(@(x) x - 2, 0)', 0], ['fzero(@cos, 1)', 0], ['fzero(@(x, y) x, 1)', 0], ['fzero(@() 1, 1)', 0],
  ['fzero(@(x) "a", 1)', 0], ['fzero(@(x) x)', 0], ['[a, b, c] = fzero(@(x) x, 1)', 0], ['fzero(@(x) nosuch(x), 1)', 0],
  ['[t, y] = ode45(@(t, y) 1, [0 1], 0)', 0], ['[t, y] = ode45(@(t, y) "a", [0 1], 0)', 0], ['[t, y] = ode45(1, [0 1], 0)', 0],
  ['[t, y] = ode45(@(t, y) y, [0 1], [])', 0], ['[t, y] = ode45(@(t, y) y, [0 inf], 1)', 0], ['[t, y] = ode45(@(t, y) y, 1, 1)', 0],
  ['ode45(@(t, y) y, [0 1], 1)', 0], ['[t, y] = ode45(@(t) t, [0 1], 1)', 0], ['norm(@sin)', 0], ['det(@sin)', 0],
  // Complex numbers, as MATLAB's, computed as NumPy's complex128.
  ['2i', 0], ['2j', 0], ['1 + 2i', 0], ['3 - 4j', 0], ['i', 0], ['j', 0], ['-i', 0], ['1.5e3i', 0], ['0i', 0], ['i^2', 0],
  ['(1 + 2i) * (3 - 1i)', 0], ['(1 + 2i) / (3 - 1i)', 0], ['(1 + 2i) \\ 2', 0], ['(1 + 2i) ^ 2', 0], ['(1 + 2i) ^ 0.5', 0],
  ['(1 + 2i) ^ (1 + 1i)', 0], ['2 ^ 1i', 0], ['0 ^ 1i', 0], ['(1i) ^ -3', 0], ['(1 + 1i) - (1 + 1i)', 0], ['1i * 1i', 0],
  ['1 / 0i', 0], ['(1 + 2i) / 0', 0], ['1e308 * (1 + 1i) * 10', 0], ['inf * 1i', 0], ['nan + 1i', 0], ['-0 * 1i', 0],
  ['abs(3 + 4i)', 0], ['abs(-2)', 0], ['angle(1i)', 0], ['angle(-1)', 0], ['angle([1 -1 1i])', 0], ['real(3 + 4i)', 0],
  ['imag(3 + 4i)', 0], ['imag(5)', 0], ['real([1 2])', 0], ['conj(3 + 4i)', 0], ['conj(5)', 0], ['complex(1, 0)', 0],
  ['complex(1, 2)', 0], ['complex([1 2], 3)', 0], ['complex(1)', 0], ['complex(1i, 1)', 0], ['complex([1 2], [1 2 3])', 0],
  ['isreal(1)', 0], ['isreal(1i)', 0], ['isreal(complex(1, 0))', 0], ['isreal([])', 0], ['real(1i) + 0', 0],
  ['sqrt(-1)', 0], ['sqrt(-4)', 0], ['sqrt([4 -4])', 0], ['sqrt(1i)', 0], ['sqrt(-0)', 0], ['log(-1)', 0], ['log(-0)', 0],
  ['log([1 -1])', 0], ['log10(-100)', 0], ['log2(-8)', 0], ['log(1i)', 0], ['exp(1i * pi)', 0], ['exp(1 + 1i)', 0],
  ['sin(1i)', 0], ['cos(1 + 1i)', 0], ['tan(1i)', 0], ['sinh(1 + 2i)', 0], ['cosh(1i)', 0], ['tanh(1 + 1i)', 0],
  ['asin(2)', 0], ['asin(-2)', 0], ['asin([0.5 2 -3])', 0], ['asin(1)', 0], ['asin(1 + 1i)', 0], ['asin(inf)', 0],
  ['acos(2)', 0], ['acos(-2)', 0], ['acos([0.5 2 -1 1])', 0], ['acos(1i)', 0], ['acos(-1.5 - 2i)', 0],
  ['atan(1i)', 0], ['atan(2 + 1i)', 0], ['atan(-1i)', 0], ['asinh(1i)', 0], ['asinh(2 - 3i)', 0], ['acosh(0.5)', 0],
  ['acosh(-2)', 0], ['acosh([1 2 0])', 0], ['acosh(1 + 1i)', 0], ['atanh(2)', 0], ['atanh(-2)', 0], ['atanh([0.5 1 2])', 0],
  ['atanh(1i)', 0], ['atanh(-1)', 0], ['expm1(1i)', 0], ['expm1(1e-10 + 1e-10i)', 0], ['log1p(-2)', 0], ['log1p(-1)', 0],
  ['log1p([1 -3])', 0], ['log1p(1i)', 0], ['max([1 2i -3])', 0], ['min([1 2i -3])', 0], ['max([1i -1 1 -1i])', 0],
  ['min([1i -1 1 -1i])', 0], ['max([1 nan + 1i 2i])', 0], ['max([nan * 1i, nan])', 0], ['max([1 1i; -2 2i])', 0],
  ['max([1 1i; -2 2i], [], 2)', 0], ['min([3i 1; 2 -2i], [], 1)', 0], ['max(1i, 2)', 0], ['max([1i 3], 2)', 0],
  ['min(1 + 1i, [1 -1 1i])', 0], ['max(nan, 1i)', 0], ['max(1i, [], 1i)', 0], ['max(1i, 1, 2)', 0],
  ['sort([3 1i -2 1 -1])', 0], ['sort([1i; -1; 1; -1i])', 0], ['sort([2i nan 1 nan * 1i 0])', 0], ['sort([1 2i; 3i 1], 2)', 0],
  ['sort([1i 1], 1i)', 0], ['sort(complex([2 1], 0))', 0], ['sort([-0 + 0i, 0])', 0],
  ['det([1 1i; 2 3])', 0], ['det([1i 0; 0 1i])', 0], ['det(2i)', 0], ['det([1 2i; 3 4; 5 6])', 0], ['inv([1 1i; 0 2])', 0],
  ['median([3 1i -2])', 0], ['median([3 1i -2 4])', 0], ['median([1 NaN*1i 2])', 0], ['median([1 2i; 3i 4], 2)', 0],
  ['var([1 2i 3])', 0], ['var([1 2i 3], 1)', 0], ['std([1 + 1i, 2 - 1i])', 0], ['var([1 1i], 1i)', 0], ['var(5i)', 0],
  ['std([1i; 2; 3i], 0, 1)', 0], ['any([0 1i])', 0], ['any([0 0*1i])', 0], ['all([1i 0])', 0], ['all([1i 2; 3 4i])', 0],
  ['any(NaN*1i)', 0], ['find([0 1i 0 2])', 0], ['[r, c, v] = find([0 1i; 2 0])', 0], ['[r, c] = find([1i 0])', 0],
  ['find([0 1i 2], 1)', 0], ['find(complex(0, 0))', 0], ['trapz([1 2i 3])', 0], ['trapz([0 1 3], [1 2i 3])', 0],
  ['trapz([1 2i; 3 4], 2)', 0], ['trapz(0.5, [1i 2i])', 0], ['trapz([1 2], [1 2], 1i)', 0], ['trapz(1i, [1 2])', 0],
  ['trapz([1 2i 3], [1 2])', 0], ['hypot(3i, 4)', 0], ['hypot(3 + 4i, [0 5])', 0], ['hypot(1i, 1i)', 0],
  ['atan2(1i, 1)', 0], ['nthroot(1i, 3)', 0], ['hypot(Inf*1i, NaN)', 0],
  ['[V, D] = eig([1 2; 3 4])', 0], ['[V, D] = eig([0 1; -1 0])', 0], ['[V, D] = eig([1 1; 0 1])', 0],
  ['[V, D] = eig([2 0 0; 0 3 4; 0 -4 3])', 0], ['[V, ~] = eig([1 2; 3 4])', 0], ['[U, S, V] = svd([1 2; 3 4; 5 6])', 0],
  ["[U, S, V] = svd([1 2 3; 4 5 6], 'econ')", 0], ['[U, S, V] = svd([1 2; 3 4; 5 6], 0)', 0], ['[U, S] = svd([3 4])', 0],
  ["svd([1 2; 3 4], 'econ')", 0], ['svd([1 2; 3 4], 1)', 0], ["svd([1 2; 3 4], 'full')", 0], ['[U, S, V] = svd(zeros(0, 2))', 0],
  ['[U, S, V] = svd(2)', 0], ['[U, S, V, W] = svd(2)', 0], ['svd(1i)', 0], ['inv(1i)', 0], ['inv([1i 0; 0 0])', 0], ['[1 1i; 2 3] \\ [1; 1i]', 0], ['[2 1; 1i 3] \\ [1 0; 0 1]', 0],
  ['[1 1i; 1 2; 1i 1] \\ [1; 2; 3]', 0], ['[1 2; 3 4; 5 6] \\ [1i; 2; 3]', 0], ['[1 1i] / [2 1; 1i 3]', 0],
  ['[1 1i; 2 3] \\ [1 2 3]', 0], ['[1 1i 2] \\ 1', 0], ['[1i 2; 3 4] / [1 2; 3 4]', 0], ['inv([1 2; 2 4] * 1i)', 0], ['asin([nan 2])', 0], ['acos(zeros(0, 3) - 2)', 0], ['asin(2 * ones(2))', 0],
  ['(-8)^(1/3)', 0], ['(-8).^(1/3)', 0], ['[-1 4] .^ 0.5', 0], ['(-2) ^ 2', 0], ['(-2) ^ inf', 0], ['(-2) ^ nan', 0],
  ['round(1.5 + 2.5i)', 0], ['floor(-1.5 + 1.5i)', 0], ['ceil(1.2 - 1.2i)', 0], ['round(1.234 + 5.678i, 2)', 0],
  ['round(1i, 0.5)', 0], ['[1 2i]', 0], ['[1i; 2]', 0], ["[1i 'a']", 0], ['[1 + 1i, 2]\'', 0], ['[1 + 1i, 2].\'', 0],
  ["(1 + 2i)'", 0], ['(1 + 2i).\'', 0], ['[1 2i] == [1 2]', 0], ['[1 2i] ~= [1 2i]', 0], ['1 + 1i < 2', 0],
  ['2 + 5i > 2 - 5i', 0], ['1i == 1i', 0], ['1i <= 0', 0], ['isnan(nan + 1i)', 0], ['isinf(1 + inf * 1i)', 0],
  ['isfinite([1i inf])', 0], ['isempty(1i)', 0], ['size([1 2i 3])', 0], ['numel([1i 2])', 0], ['length([1i; 2; 3])', 0],
  ['reshape([1 2i 3 4i], 2, 2)', 0], ['repmat(1i, 2, 3)', 0], ['double(1i)', 0], ['[1 2] * 1i', 0], ['1i * [1 2; 3 4]', 0],
  ['[1 2; 3 4] / 1i', 0], ['[1 1i] * [1; 1i]', 0], ['[1 1i; 2 3] * [1i 0; 1 1]', 0], ['[1 1i] * [1 2]', 0],
  ['[1 1i] / [1 2]', 0], ['[1 2] \\ [1 1i]', 0], ['[1 1i] ^ 2', 0], ['1i ^ [1 2]', 0], ['[1 1i] .^ 2', 0], ['1i:3', 0],
  ['1:1i', 0], ['sum([1 2i 3])', 0], ['sum([1i 2; 3 4i])', 0], ['sum([1i 2; 3 4i], 2)', 0], ['prod([1i 1i 1i])', 0],
  ['prod([1 1i; 1i 1])', 0], ['mean([1 2i])', 0], ['mean([1 1i; 2 2i], 2)', 0], ['cumsum([1i 1 1i])', 0],
  ['cumprod([1i 1i 1i 1i])', 0], ['diff([1 1i 3])', 0], ['diff([1 1i 1i], 2)', 0], ['sum(1i, 1i)', 0], ['max(1i)', 0],
  ['sort([1i 2])', 0], ['asin(1i)', 0], ['atan2(1i, 1)', 0], ['hypot(1i, 1)', 0], ['nthroot(1i, 3)', 0], ['norm(1i)', 0],
  ['if 1i, 1, end', 0], ['~1i', 0], ['1i & 1', 0], ['logical(1i)', 0], ['x = [1 2]; x(1i)', 0], ['num2str(1i)', 0],
  ["sprintf('%d', 1i)", 0], ['string(1i)', 0], ['char(1i)', 0], ['i = 3', 0], ['plot([1 1i 2])', 0], ['plot([1i; 2])', 0],
  ['plot([1 1i; 2 3])', 0], ['plot(1:2, [1i 2])', 0], ['bar([1i 2])', 0], ['histogram([1i 2])', 0], ['fzero(@(x) x + 1i, 1)', 0],
  ['1i + "a"', 0], ['-(1 + 2i)', 0], ['+(1 + 2i)', 0], ['abs([3 + 4i, -5])', 0], ['ans * 2', complexOf(1, 2)],
  ['ans(1)', complexOf(1, 2)], ['real(ans)', complexOf(1, 2)], ['2iabc', 0], ['2ix', 0], ['3i2', 0], ['1e2j', 0],
  // fft and ifft, with MATLAB's call forms.
  ['fft([1 2 3 4])', 0], ['fft([1; 2; 3])', 0], ['fft([1 1 1 1])', 0], ['ifft(fft([1 2 3]))', 0], ['fft([1 2; 3 4])', 0],
  ['fft([1 2; 3 4], [], 2)', 0], ['fft([1 2 3], 5)', 0], ['fft([1 2 3], 2)', 0], ['fft(1i)', 0], ['fft([])', 0],
  ['fft([], 3)', 0], ['fft(zeros(0, 3))', 0], ['fft(5)', 0], ['fft([1 2], 0)', 0], ['fft([1 2], 1.5)', 0], ['fft([1 2], 2, 3)', 0],
  ['ifft([4 0 0 0])', 0], ['ifft([1 1i])', 0], ['abs(fft(sin(2*pi*(0:7)/8)))', 0], ['fft(1:37)', 0], ['fft("a")', 0],
  ["fft('ab')", 0], ['fft(@sin)', 0], ['fft()', 0], ['fft(1, 2, 3, 4)', 0], ['[a, b] = fft(1)', 0], ['fft(1:4, 2, 1)', 0],
  // eig, roots, svd and the 2-norm of a matrix.
  ['eig([2 0; 0 3])', 0], ['eig([1 2; 2 1])', 0], ['eig([0 1; -1 0])', 0], ['eig([1 2; 3 4])', 0], ['eig(5)', 0], ['eig([])', 0],
  ['eig([1 2 3])', 0], ['eig([1 nan; 0 1])', 0], ['eig([1 inf; 0 1])', 0], ['[V, D] = eig([2 1; 1 2])', 0], ['[V, D] = eig([1 2; 3 4])', 0],
  ['[V, D, W] = eig(1)', 0], ['eig(1i)', 0], ["eig('a')", 0], ['eig(magic)', 0], ['roots([1 -3 2])', 0], ['roots([1 0 1])', 0],
  ['roots([1 0 0])', 0], ['roots([0 0 1 -1])', 0], ['roots([])', 0], ['roots(0)', 0], ['roots([1 2; 3 4])', 0], ['roots([1 nan])', 0],
  ['roots([1; -2])', 0], ['svd([3 0; 0 4])', 0], ['svd([1 2; 3 4; 5 6])', 0], ['svd([1 2 3])', 0], ['svd([])', 0], ['svd(-2)', 0],
  ['svd([1 inf])', 0], ['norm([1 2; 3 4], 2)', 0], ['norm([3 0; 0 4])', 0], ['norm(zeros(2))', 0], ['norm([1 nan; 1 1])', 0],
  ['norm([1 inf; 1 1])', 0], ['norm(zeros(0, 3))', 0], ['[s, t] = svd(1)', 0], ['roots([2 -4])', 0], ['abs(roots([1 0 0 0 0 -1]))', 0],
  ['eig([1 1i; -1i 1])', 0], ['eig([2 1i; 0 3])', 0], ['eig([1 2i; 3 4])', 0], ['eig([1i 0; 0 -1i])', 0], ['[V, D] = eig([1 1i; -1i 1])', 0],
  ['[V, D] = eig([1 2i; 3 4])', 0], ['[V, D] = eig([0 1i; 1i 0])', 0], ['eig([1 nan*1i; 0 1])', 0], ['eig([1 1i 0])', 0],
  ['roots([1 2i 1])', 0], ['roots([1i 0 1])', 0], ['roots([0 1i -1 0])', 0], ['roots([1 1i*inf])', 0], ['roots([1 1i; 2 3])', 0],
  ['svd([1 1i; 2 3])', 0], ['svd([1i 2 3])', 0], ['svd([1+1i; 2])', 0], ['[U, S, V] = svd([1 1i; 2 3])', 0],
  ["[U, S, V] = svd([1 1i; 2 3; 0 1], 'econ')", 0], ['[U, S, V] = svd([1i 2 3])', 0], ['[U, S, V] = svd([1i 1i; 1 1])', 0],
  ['logical(1i)', 0], ['and(1i, 1)', 0], ['xor(1, [1 1i])', 0], ['not(2i)', 0], ['norm([1 1i; 2 3])', 0], ['norm([3i 0; 0 4])', 0], ['norm([1 1i; nan 1])', 0], ['norm([1i 2; 3 4], 2)', 0],
  // Phase 11: complex linspace, num2str, string and sprintf; real-only fzero and complex; plot(x, z).
  ['linspace(0, 1i, 3)', 0], ['linspace(1 + 2i, 3 - 1i, 5)', 0], ['linspace(1i, 2, 1)', 0], ['linspace(1i, 2, 0)', 0],
  ['linspace(1i, 2)', 0], ['linspace(0, 1i, 2.5)', 0], ['linspace(0, 1, 1i)', 0], ['linspace([1i 2], 3)', 0], ['linspace(1i, 1i, 4)', 0],
  ['linspace(complex(1, 0), 2, 3)', 0], ['linspace(-0, -1i, 3)', 0], ['linspace(1e308i, -1e308i, 5)', 0], ['linspace(0, 5e-324i, 3)', 0],
  ['linspace(inf*1i, 1, 3)', 0], ['linspace(nan, 1i, 3)', 0], ['linspace(0.1 + 0.7i, 0.3 - 0.2i, 7)', 0],
  ['num2str(1 + 2i)', 0], ['num2str(3 - 4i)', 0], ['num2str(pi - 2.5i)', 0], ['num2str(1e10 + 0.5i)', 0], ['num2str(1i, 3)', 0],
  ["num2str(1i, '%g')", 0], ['num2str([1i 2])', 0], ['num2str(complex(1, -0))', 0], ['num2str(complex(inf, nan))', 0],
  ['num2str(1i, 1i)', 0], ['string(3 - 4i)', 0], ['string([1i 2])', 0], ['["a" 1i]', 0], ["sprintf('%g ', [1 + 2i 3])", 0],
  ["sprintf('%d', 2.5i)", 0], ["fprintf('%g\\n', [1 2i])", 0], ["sprintf(1i)", 0], ['complex(1i, 2)', 0], ['complex(1, 2i)', 0],
  ['complex(1i)', 0], ['fzero(@(x) x - 1i, 1)', 0], ['fzero(@(x) x, 1i)', 0], ['plot([1 2], [1i 2])', 0], ['semilogy([1i 2], [1 2])', 0],
  ['loglog(1i)', 0], ['scatter([1 2], [1i 2])', 0], ['bar([1i 2])', 0], ['histogram([1i 2])', 0], ['zeros(1i)', 0], ['1i:3', 0],
];
for (const [text, ans] of HAND) record('evaluate', [text, ans === null ? null : enc(ans)], value(text, ans));

// Complex linspace against numpy.linspace: random ends with every kind of part, counts from 0 to 12.
{
  const part = () => pick([0, -0, 1, -1, 0.1, 0.7, -2.5, 1e-300, 5e-324, 1e300, 1e308, Math.PI, int(-50, 50), random() * 10 - 5]);
  const z = () => (random() < 0.25 ? `${part()}` : `complex(${part()}, ${part()})`);
  for (let k = 0; k < 300; k++) {
    const text = `linspace(${z()}, complex(${part()}, ${part()}), ${int(0, 12)})`;
    record('evaluate', [text, null], value(text, null));
  }
}

// Random lines. Only functions with one right answer (IEEE 754, NumPy's round or rounded correctly), so every value
// is bit for bit.
const EXACT = ['sqrt', 'abs', 'floor', 'ceil', 'round'];
// Data functions: every value bit for bit too. The second and third values cover dim, w, n, [] and wrong ones.
const DATA = ['sum', 'prod', 'mean', 'median', 'cumsum', 'cumprod', 'var', 'std', 'max', 'min', 'sort', 'find', 'any',
  'all', 'diff', 'trapz'];
const dataCall = (depth, names) => {
  const extra = random() < 0.4 ? `, ${pick(['1', '2', '0', '3', '[]', '1.5', expr(depth - 1, names)])}` : '';
  const third = extra && random() < 0.3 ? `, ${pick(['1', '2', '3'])}` : '';
  return `${pick(DATA)}(${random() < 0.7 ? vector(depth - 1, names) : expr(depth - 1, names)}${extra}${third})`;
};
// A vector or a matrix: [a b; c d], with spaces or commas, linspace, a:b, zeros, eye or a transpose.
const vector = (depth, names) => {
  const r = random();
  if (r < 0.15) return `linspace(${expr(depth - 1, names)}, ${expr(depth - 1, names)}, ${int(0, 6)})`;
  if (r < 0.3) return `${int(-5, 5)}:${random() < 0.5 ? `${pick(['0.5', '-1', '2', '0.1', '3'])}:` : ''}${int(-5, 5)}`;
  if (r < 0.38) return `${pick(['zeros', 'ones', 'eye'])}(${int(0, 3)}, ${int(0, 3)})`;
  if (r < 0.45) return `${vector(depth - 1, names)}'`;
  const rows = int(1, 3);
  const cols = int(0, 3);
  const row = () => Array.from({ length: cols }, () => expr(depth - 1, names)).join(pick([' ', ', ', ',']));
  return `[${Array.from({ length: rows }, row).join('; ')}]`;
};
const expr = (depth, names = ['ans']) => {
  if (depth <= 0 || random() < 0.25) return random() < 0.15 ? pick([...names, 'pi']) : decimal();
  switch (int(0, 6)) {
    case 6: return dataCall(depth, names);
    case 5: return vector(depth, names);
    case 0: return `-${expr(depth - 1, names)}`;
    case 1: return `(${expr(depth - 1, names)})`;
    case 2: {
      const r = random();
      if (r < 0.6) return `${pick(EXACT)}(${expr(depth - 1, names)})`;
      if (r < 0.75) return `hypot(${expr(depth - 1, names)}, ${expr(depth - 1, names)})`;
      if (r < 0.9) return `nthroot(${expr(depth - 1, names)}, ${int(-6, 6)})`;
      return `round(${expr(depth - 1, names)}, ${int(-3, 5)})`;
    }
    default: return `${expr(depth - 1, names)} ${pick(['+', '-', '*', '/', '+', '-', '*', '/', '^', '.*', './', '.^'])} ${expr(depth - 1, names)}`;
  }
};
for (let n = 0; n < 2000; n++) {
  const text = expr(int(1, 5));
  const ans = random() < 0.5 ? Number(decimal()) : anyDouble();
  record('evaluate', [text, enc(ans)], value(text, ans));
}

// Random complex lines: complex values through arithmetic, the functions that take them and the data functions.
const CEXACT = ['abs', 'real', 'imag', 'conj', 'round', 'floor', 'ceil', 'sqrt', 'angle'];
const CINVERSE = ['asin', 'acos', 'atan', 'asinh', 'acosh', 'atanh', 'expm1', 'log1p'];
const CORDER = ['max', 'min', 'sort', 'median', 'var', 'std', 'any', 'all', 'trapz'];
const cexpr = (depth) => {
  if (depth <= 0 || random() < 0.2) {
    const r = random();
    if (r < 0.4) return `${decimal()}${pick(['i', 'j'])}`;
    if (r < 0.6) return `complex(${decimal()}, ${decimal()})`;
    if (r < 0.7) return pick(['i', '-1i', 'ans']);
    return decimal();
  }
  switch (int(0, 6)) {
    case 0: return `-${cexpr(depth - 1)}`;
    case 1: return `(${cexpr(depth - 1)})${pick(["'", ".'", ''])}`;
    case 2: return `${pick(random() < 0.7 ? CEXACT : CINVERSE)}(${cexpr(depth - 1)})`;
    case 3: return `${pick(['sum', 'prod', 'mean', 'cumsum', 'cumprod', 'diff', ...CORDER])}([${cexpr(depth - 1)}, ${cexpr(depth - 1)}; ${cexpr(depth - 1)}, ${cexpr(depth - 1)}]${pick(['', ', 1', ', 2'])})`;
    case 4: return `[${cexpr(depth - 1)} ${cexpr(depth - 1)}](${pick(['1', '2', 'end', ':'])})`;
    default: return `${cexpr(depth - 1)} ${pick(['+', '-', '*', '/', '.*', './', '^', '.^', '==', '<'])} ${cexpr(depth - 1)}`;
  }
};
for (let n = 0; n < 1500; n++) {
  const text = cexpr(int(1, 4));
  const ans = random() < 0.5 ? complexOf(Number(decimal()), Number(decimal())) : complexOf(anyDouble(), anyDouble());
  record('evaluate', [text, enc(ans)], value(text, ans));
}

// Sessions: lines one after the other in one workspace. Then the variables it holds.
const session = (lines) => {
  const ws = create();
  const outs = lines.map((text) => line(ws, text));
  record('session', lines, { outs, vars: ws.list().map((v) => [v.name, enc(v.value), v.address]) });
};
session(['a = 2', 'b = 3', 'a * b', 'ans + 1', 'c = ans', 'a = a + 1', 'a']);
session(['x = 1', 'x = x / 3', 'x * 3', 'y', 'y = x', 'pi = 3', 'pi']);
session(['1 + 1', 'ans = ans * 10', 'ans', 'r = 5', 'area = pi * r^2', 'sqrt(area / pi)']);
session(['x = linspace(0, 2*pi);', 'y = sin(x);', 'plot(x, y)', 'y(1)', 'x(100)', 'z = x .* 2', 'x = 3', 'x(1)', 'x(2)']);

session(['v = [1 2 3]', 'v = [v 4]', 'w = v .^ 2', 'v(4)', 'v = []', 'v', 'plot(w)', 'plot(v)', 'v = 5']);
session(['A = [1 2 3; 4 5 6]', 'A(2, 3)', 'A(5)', 'A(end)', 'A(end, 1)', 'A(:, 2)', 'A(2, :)', 'A(:)', 'A(:, end)',
  'A(1, [1 3])', 'A([1 2], [3 1])', 'A([1 2; 3 4])', 'A(7)', 'A(3, 1)', 'A(0, 1)', 'A(1, 2, 3)', 'A(1:end-1)',
  'A(2, 4) = 9', 'A(5) = -1', 'A(:, 1) = []', 'A(1, :) = []', 'A(1, 1) = []', 'A(10) = 3', 'size(A)', 'A * A\'',
  'B = A\' * A', 'B(end, end) = 0', 'B([1 3], :) = [7 7 7 7; 8 8 8 8]', 'B(:, :) = 1', 'numel(B)']);
session(['v = 1:5', 'v(end + 1) = 6', 'v(10) = 10', 'v([1 2]) = []', 'v(:) = 0', 'v(end) = []', 'w = []',
  'w(3) = 1', 'c = zeros(3, 1)', 'c(5) = 2', 'c(2) = []', 'c(:)\'', 'd = []', 'd(:, 1) = [1; 2; 3]', 'e = []',
  'e(2, :) = [4 5]', 'f = 5', 'f(2) = 6', 'g = 7', 'g(:) = []', 'h = 1:3', 'h(1, 2, 3) = 1', 'h([]) = []', 'h']);
session(['rng(1)', 'rand', 'rand(1, 3)', 'r = randn(2, 3);', 'rng(1)', 'rand', 'rng(42)', 'x = rand(3);', 'x(2, 2)',
  'rng(0)', 'randn', 'randn', 'rand(2, 0)', 'rand(-1)']);
session(['x = [4 -1 7 7 0]', '[m, i] = max(x)', '[s, k] = sort(x)', 'x(k)', 'y = cumsum(x)', 'y(end) - sum(x)',
  'A = reshape(1:6, 2, 3)', '[r, c] = size(A)', 'mean(A)', 'mean(A, 2)', 'var(A(:))', 'std(A, 1, 2)',
  '[r, c] = find(A - 3)', 'any(A - 1)', 'all(A - 1, 2)', 'trapz(A)', 'trapz(A, 2)', 'diff(A, 1, 2)', 'median(A(:))',
  '[~, j] = min(A, [], 2)', 'sum = 1', 'm = max(m, 10)']);
session(["s = 'hello'", 's(1)', 's(end:-1:1)', "s(1) = 'J'", 's(6) = 33', 's(2) = 1.5', 's(2) = -1',
  's(10) = 120', "s([1 2]) = []", 's + 0', 's\'', 'double(s)', "t = [s ' world']", 'numel(t)', 'u = 1:3',
  "u(2) = 'b'", "v = 'abc'", 'v(2) = 66', "w = 'ab'", 'w(:) = []', "n = sprintf('%d', 7)", 'n * 2', 'm = s',
  'm(1, 2) = 65', 'k = s(1)', 'k + 1', "fprintf('%s\\n', s)", 'disp(s)', 'sort(s)', 'sum(s)', 'size(s)', 'z = char(s + 1)']);
session(["fprintf('a')", "fprintf('b\\n')", "fprintf('c')", 'x = 1', "fprintf('%d\\n', x)", "q = 'it''s'",
  "r = ['ab'; 'cd']", 'r(2, :)', 'r(:)\'', 'r(:, 1)\'', "r(1, :) = 'xy'", "r(3, :) = 'ef'", 'r\'', "e = ''",
  'e(3) = 65', "p = num2str(pi, 4)", "[a, b] = size(r)", "[~, k] = sort('dcba')"]);
session(['s = "hello"', 's(1)', 's(2)', 's(3) = "c"', 's(2)', 's + "!"', 'strlength(s)', 'char(s)',
  "sprintf('%s', s)", 's(2) = 7', 's(1) = \'x\'', 's(2) = []', 's(:)', 's(end)', 's(1, 3) = "z"', 's\'', 's(5) = 1.5',
  'n = s', 'n(2) = []', 'n(:) = []', 'size(n)', 'w = ["a" "b"; "c" "d"]', 'w(2, 1)', 'w(:, 2)', 'w(end, end) = "D"',
  'w(3)', 'w(1, :) = []', 'v = 1:3', 'v(2) = "x"', "c = 'abc'", 'c(1) = "x"', 'e = "x"', 'e("a") = "y"',
  'e(2) = ["p" "q"]', 'z = strlength(w)', 'm = s', 'm(2) = []', 'disp(m)', "fprintf('%s,', m)", "sprintf('%s', s(2))"]);
session(['x = [3 -1 4 -1 5 -9]', 'x(x < 0) = 0', 'm = x > 2', 'x(m)', 'x(~m) = []', 'y = m', 'y(2) = 5', 'y(8) = 1',
  'z = true(2)', 'z(1, :) = false', 'z(:, 2) = []', 'w = [m; ~m]', 'w(:, end)', 'k = w(1, w(2, :))', 'q = x > 9',
  'q(1) = nan', 'n = numel(m(m))', 'any(m) && ~all(m)', 's = ["a" "b" "a"]', 's(s == "a") = "c"', 'e = s ~= "c"']);
session(['x = linspace(0, 1, 5);', 'subplot(2, 1, 1)', "plot(x, x.^2, '--o')", "title('Square')", 'hold on',
  "plot(x, x, 'r')", "legend('x^2', 'x')", 'hold off', 'subplot(2, 1, 2)', 'histogram(x, 2)', 'grid on',
  "xlabel('x')", 'axis([0 1 0 5])', 'semilogy(x + 1, exp(x))', 'bar(x)', 'scatter(x, -x)']);
session(['z = 3 + 4i', 'w = z * 2', 'z(2) = 1', 'z(3) = 5i', 'z(1) = []', 'z', 'z(:)', 'z(2:3)', 'z(1)', 'z(:) = 7',
  'y = [1 2 3]', 'y(2) = 1i', 'y([1 3])', 'y(2) = 2', 'i = 4', 'i + 1i', 'clear i', 'i', 'for k = [1i 2; 3 4i], k, end',
  "s = 'ab'", 's(1) = 1i', 't = true(1, 2)', 't(1) = 1i', 'q = [1i 2]', 'q(1, 3) = 3', "q'", 'q(:, 1) = []', 'q(:, 1) = []']);
session(['A = eye(3)', 'B = reshape(1:9, 3, 3)', 'A * B', 'B * B', 'B\' * B', '(B * B)(1)', 'C = B * [1; 1; 1]',
  'C\' * C', 'D = repmat(C, 1, 2)', 'D * D\'']);
const NAMES = ['a', 'b', 'c', 'x', 'y', 'v1', 'ans'];
for (let n = 0; n < 200; n++) {
  const lines = Array.from({ length: int(1, 10) }, () => {
    if (random() < 0.08) return `plot(${pick(NAMES)})`;
    if (random() < 0.06) return `${pick(NAMES)} = ${pick(["'abc'", "''", "'x'", "['ab'; 'cd']", `char(${int(32, 126)})`, `num2str(${expr(1, NAMES)})`, `sprintf('${pick(['%d', '%g', '%5.2f', '%s', '%c', '%x', '%e'])}', ${expr(1, NAMES)})`])}`;
    if (random() < 0.04) return `${pick(['double', 'sum', 'sort', 'size', 'numel', 'disp', 'num2str', 'string', 'strlength', 'char'])}(${pick(NAMES)})`;
    if (random() < 0.04) return `${pick(NAMES)} = ${pick(['"ab"', '""', '["x" "yz"]', `${pick(NAMES)} + "s"`, `"n" + ${pick(NAMES)}`, `[${pick(NAMES)} "t"]`, `string(${pick(NAMES)})`])}`;
    if (random() < 0.06) return `[${pick(NAMES)}, ${pick([...NAMES, '~'])}] = ${pick(['max', 'min', 'sort', 'size', 'find'])}(${pick(NAMES)})`;
    if (random() < 0.08) return `${pick(NAMES)}(${pick([int(0, 4), 'end', ':', `${int(1, 3)}, ${pick([int(1, 3), ':', 'end'])}`])})`;
    if (random() < 0.08) return `${pick(NAMES)}(${pick([int(1, 5), 'end+1', ':', `${int(1, 3)}, ${int(1, 3)}`])}) = ${pick([expr(int(0, 2), NAMES), '[]'])}`;
    return (random() < 0.5 ? `${pick(NAMES)} = ` : '') + expr(int(0, 3), NAMES) + (random() < 0.15 ? ';' : '');
  });
  session(lines);
}

// pack and unpack: a value sent to the worker and back is the same, bit for bit. A handle still runs, with the
// variables it kept.
const PACKS = ['3 + 4i', '[1 2i; -0i 3]', 'complex(1, -0)', '3', '-0', 'nan', '-inf', '[]', 'zeros(0, 3)', '[1 2; 3 4] / 3', "'text'", "['ab'; 'cd']", '"s"', '["a" "bc"; string(nan) "d"]',
  'string([])', 'true', '[1 0 2] > 0', 'logical([])', '1:7', "''", '@sin', '@(x) x.^2 + a', '@() 7', '@(x, y) [x, y, a]'];
for (const text of PACKS) {
  const ws = create();
  evaluate('a = [1 2] / 7;', ws);
  const v = evaluate(`v = ${text};`, ws).value;
  const back = Alisti.matrix.unpack(structuredClone(Alisti.matrix.pack(v)));
  let calls = null;
  if (Alisti.matrix.isFn(v)) {
    const args = v.name !== null ? '2' : v.params.map((_, i) => String(i + 2)).join(', ');
    const w1 = create(); w1.set('f', v);
    const w2 = create(); w2.set('f', back);
    calls = [line(w1, `f(${args})`), line(w2, `f(${args})`)];
  }
  record('pack', text, { before: enc(v), after: enc(back), calls });
}

// text.js source: the code save writes gives each value back, bit for bit.
const SOURCES = ['3 + 4i', '[1 2i; nan + -0i 3]', 'complex(1, -0)', 'complex([1 2; 3 4], -[0 1e-320; inf 0])', '3', '-0', 'nan', '-inf', '1e300', '0.1 + 0.2', '[]', 'zeros(0, 3)', 'zeros(2, 0)', '[1 2; 3 4] / 3', 'pi * (1:7)',
  "'text'", "['ab'; 'cd']", "'it''s'", "''", "char(zeros(1, 0))", 'char([72 10 105])', 'char(55296)', '"s"', '"say ""hi"""',
  '["a" "bc"; string(nan) "d"]', 'string([])', '""', 'string(char([97 10]))', 'true', 'false', '[1 0 2] > 0', 'logical([])',
  'logical(zeros(0, 2))', '@(x) x.^2 + 1', '@sin', '-[0 1e-320 5e-324]', 'rand(3, 2)'];
for (const text of SOURCES) {
  const ws = create();
  const v = evaluate(`v = ${text};`, ws).value;
  const src = Alisti.text.source(v);
  const back = attempt(() => evaluate(`w = ${src};`, create()).value);
  record('source', text, { src, before: enc(v), after: Alisti.matrix.isFn(back) || !(back && back.error) ? enc(back) : back });
}
