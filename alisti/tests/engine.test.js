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
// { set, value }; plot(...) gives { plot: [{ x, y }] }. A line that ends with ; gives { quiet: true, out }.
const line = (ws, text) => attempt(() => {
  const r = evaluate(text, ws);
  let out;
  if (r.plot) out = { plot: r.plot.map(({ x, y }) => ({ x: enc(x), y: enc(y) })) };
  else out = r.name === 'ans' && !/^\s*ans\s*=/.test(text) ? enc(r.value) : { set: r.name, value: enc(r.value) };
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
  ['linspace(0, 1, 1e7)', 0], ['linspace(0)', 0], ['linspace(0, 5e-324, 3)', 0], ['linspace(-1e308, 1e308, 5)', 0],
  ['2.*3', 0], ['2./4', 0], ['2.^3', 0], ['2. * 3', 0], ['1 + 2;', 0], ['[1 2];', 0], ['ans(1)', 4],
  ['ans(2)', 4], ['ans(0)', 4], ['ans(1.5)', 4], ['ans([1 1])', 4], ['ans(1, 1)', 4],
  ['plot([1 2 3])', 0], ['plot([1 2], [3 4])', 0], ['plot(1, 2)', 0], ['plot([1 2], [3 4 5])', 0], ['plot()', 0],
  ['plot(1, 2, 3)', 0], ['plot(1, 2, 3, 4, 5, 6, 7, 8)', 0], ['plot([1 2], [3 4], [1 2], [5 6]);', 0],
  ['p = plot(1)', 0], ['1 + plot(1)', 0], ['plot = 2', 0], ['linspace = 2', 0], ['plot', 0], ['plot([])', 0],
  ['1 + 2 % three', 0], ['a = 2; % two', 0], ['[1 2] % [3 4]', 0], ['% only a comment', 0],
  ['[1 2', 0], ['[1, 2,]', 0], ['[1; 2]', 0], ['1;;', 0], ['a = [1 2];', 0], ['a = b', 0], ['a = 2 +', 0],
  ['a = 2', 0], ['ans = 7', 0], ['x1 = sqrt(2)', 0], ['sin(foo(1))', 0], ['sqrt(1) + x', 0],
];
for (const [text, ans] of HAND) record('evaluate', [text, ans === null ? null : enc(ans)], value(text, ans));

// Random lines. Only functions with one right answer (IEEE 754, NumPy's round or rounded correctly), so every value
// is bit for bit.
const EXACT = ['sqrt', 'abs', 'floor', 'ceil', 'round'];
// A vector: [a b c], with spaces or commas, or linspace.
const vector = (depth, names) => {
  if (random() < 0.3) return `linspace(${expr(depth - 1, names)}, ${expr(depth - 1, names)}, ${int(0, 6)})`;
  const items = Array.from({ length: int(0, 5) }, () => expr(depth - 1, names));
  return `[${items.join(pick([' ', ', ', ',']))}]`;
};
const expr = (depth, names = ['ans']) => {
  if (depth <= 0 || random() < 0.25) return random() < 0.15 ? pick([...names, 'pi']) : decimal();
  switch (int(0, 5)) {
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
const NAMES = ['a', 'b', 'c', 'x', 'y', 'v1', 'ans'];
for (let n = 0; n < 200; n++) {
  const lines = Array.from({ length: int(1, 10) }, () => {
    if (random() < 0.08) return `plot(${pick(NAMES)})`;
    if (random() < 0.08) return `${pick(NAMES)}(${int(0, 4)})`;
    return (random() < 0.5 ? `${pick(NAMES)} = ` : '') + expr(int(0, 3), NAMES) + (random() < 0.15 ? ';' : '');
  });
  session(lines);
}
