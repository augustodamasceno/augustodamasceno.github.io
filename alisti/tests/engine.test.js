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
// { set, value }; plot(...) gives { plot: [{ x, y }] }; [a, b] = f(x) gives { outputs: [[name, value]] }. A line that
// ends with ; gives { quiet: true, out }.
const line = (ws, text) => attempt(() => {
  const r = evaluate(text, ws);
  let out;
  if (r.none) out = { none: true };
  else if (r.outputs) out = { outputs: r.outputs.map((o) => [o.name, enc(o.value)]) };
  else if (r.plot) out = { plot: r.plot.map(({ x, y }) => ({ x: enc(x), y: enc(y) })) };
  else out = r.name === 'ans' && !/^\s*ans\s*(\([^=]*\))?\s*=/.test(text) ? enc(r.value) : { set: r.name, value: enc(r.value) };
  return r.quiet ? { quiet: true, out } : out;
});
const value = (text, ans) => {
  const ws = create();
  if (ans !== null) ws.set('ans', ans);
  return line(ws, text);
};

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
];
for (const [text, ans] of HAND) record('evaluate', [text, ans === null ? null : enc(ans)], value(text, ans));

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
// The example scripts of alisti/examples/, line by line, as the Editor tab runs them.
for (const text of Object.values(EXAMPLES)) session(text.split(/\r?\n/).filter((l) => !Alisti.syntax.blank(l)));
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
session(['A = eye(3)', 'B = reshape(1:9, 3, 3)', 'A * B', 'B * B', 'B\' * B', '(B * B)(1)', 'C = B * [1; 1; 1]',
  'C\' * C', 'D = repmat(C, 1, 2)', 'D * D\'']);
const NAMES = ['a', 'b', 'c', 'x', 'y', 'v1', 'ans'];
for (let n = 0; n < 200; n++) {
  const lines = Array.from({ length: int(1, 10) }, () => {
    if (random() < 0.08) return `plot(${pick(NAMES)})`;
    if (random() < 0.06) return `[${pick(NAMES)}, ${pick([...NAMES, '~'])}] = ${pick(['max', 'min', 'sort', 'size', 'find'])}(${pick(NAMES)})`;
    if (random() < 0.08) return `${pick(NAMES)}(${pick([int(0, 4), 'end', ':', `${int(1, 3)}, ${pick([int(1, 3), ':', 'end'])}`])})`;
    if (random() < 0.08) return `${pick(NAMES)}(${pick([int(1, 5), 'end+1', ':', `${int(1, 3)}, ${int(1, 3)}`])}) = ${pick([expr(int(0, 2), NAMES), '[]'])}`;
    return (random() < 0.5 ? `${pick(NAMES)} = ` : '') + expr(int(0, 3), NAMES) + (random() < 0.15 ? ';' : '');
  });
  session(lines);
}
