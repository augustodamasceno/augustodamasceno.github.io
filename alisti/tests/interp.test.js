/*
  Alisti Interpolation Tests

  Copyright (c) 2026, Augusto Damasceno.
  All rights reserved.

  SPDX-License-Identifier: BSD-2-Clause
*/
/* Battery for alisti/src/interp.js, and for the functions that came with it: spline, pchip, interp2, histcounts, the methods
 * of interp1, conv with 'same' and 'valid', cummax, cummin, arrayfun, structfun, and sort, unique, string and char of a cell
 * array of text. Output: interp.json. Checked by test_interp.py. */
const { evaluate } = Alisti.engine;
const uniform = (lo, hi) => lo + random() * (hi - lo);
const session = (lines, fn = 'session') => {
  const ws = Alisti.workspace.create();
  record(fn, lines, () => lines.map((text) => attempt(() => encodeStatement(text, evaluate(text, ws)))));
};
const num = (x) => (Number.isNaN(x) ? 'NaN' : x === Infinity ? 'Inf' : x === -Infinity ? '-Inf' : String(x));
const vec = (list, sep = ' ') => '[' + list.map(num).join(sep) + ']';
const many = (n, f) => Array.from({ length: n }, (_, k) => f(k));
const value = () => pick([int(-5, 5), int(-50, 50) / 8, uniform(-3, 3), uniform(-1e3, 1e3)]);
// n points going up, and queries on them, between them and outside.
const grid = (n) => { let x = pick([0, int(-9, 9), uniform(-5, 5)]); const kind = int(0, 2); return many(n, () => { x += kind ? pick([1, 0.5, 2]) : uniform(0.05, 3); return x; }); };
const ask = (xs, m) => many(m, () => pick([pick(xs), uniform(xs[0], xs[xs.length - 1]), uniform(xs[0], xs[xs.length - 1]), xs[0] - uniform(0, 3), xs[xs.length - 1] + uniform(0, 3), (xs[0] + xs[1]) / 2]));
const shuffle = (list) => { const out = list.slice(); for (let i = out.length - 1; i > 0; i--) { const j = int(0, i); [out[i], out[j]] = [out[j], out[i]]; } return out; };

// Curves: the lines, then the points, for the exact curve and SciPy.
for (let k = 0; k < 700; k++) {
  const n = pick([2, 3, 4, 5, 6, 9, 15]);
  const xs = grid(n);
  const ys = k % 5 === 0 ? many(n, () => int(0, 2)) : many(n, value);
  const xq = ask(xs, 7);
  const ends = k % 3 === 0 ? [value(), value()] : null;
  session(['x = ' + vec(xs), 'y = ' + vec(ys), 'q = ' + vec(xq), 'a = spline(x, y, q)', 'b = pchip(x, y, q)',
    'c = spline(x, ' + (ends ? vec([ends[0], ...ys, ends[1]]) : 'y') + ', q)'], 'curve');
}
for (let k = 0; k < 250; k++) {
  const n = pick([2, 3, 4, 7]);
  const xs = grid(n);
  const order = shuffle(many(n, (i) => i));
  const col = pick([true, false]);
  session(['x = ' + vec(order.map((i) => xs[i]), col ? '; ' : ' '), 'y = ' + vec(many(n, value), pick(['; ', ' '])), 'q = ' + vec(ask(xs, 6), pick(['; ', ' '])),
    ...['linear', 'nearest', 'next', 'previous', 'pchip', 'spline', 'cubic'].flatMap((m) => ["interp1(x, y, q, '" + m + "')", "interp1(x, y, q, '" + m + "', 'extrap')", "interp1(x, y, q, '" + m + "', " + pick(['0', '-1.5', 'NaN', 'true']) + ')']),
    "interp1(x, y, [q(1) NaN; Inf -Inf], 'spline')", "interp1(x, y, [q(1) NaN; Inf -Inf], 'nearest', 'extrap')"]);
}
session(["interp1([1 2 3], [4 NaN 6], [1 1.5 2.5 3], 'nearest')", "interp1([1 2 3], [4 NaN 6], 1.5, 'spline')", "interp1([1 2 3], [4 Inf 6], [1 1.5 2], 'linear', 0)", "interp1([1 2 3], [4 5i 6], 1.5, 'pchip')", "interp1([1 2 3], [4 5i 6], 1.5)",
  "interp1([1 2 3], [4 5 6], 5, 'linear', [])", "interp1([1 2 3], [4 5 6], 5, 'linear', [1 2])", "interp1([1 2 3], [4 5 6], 5, 'linear', 2i)", "interp1([1 2 3], [4 5 6], 5, 'linear', 'other')", "interp1([1 2 3], [4 5 6], 5, 'linear', \"extrap\")",
  "interp1([1 2 3], [4 5 6], 5, 3)", "interp1([1 1 3], [4 5 6], 2, 'spline')", "interp1([1 NaN 3], [4 5 6], 2, 'spline')", "interp1([1 Inf 3], [4 5 6], 2, 'spline')", "interp1(1, 2, 2, 'spline')", "interp1([1 2; 3 4], [1 2; 3 4], 2, 'spline')", "interp1([1 2], [1 2 3], 2, 'spline')",
  'spline([1 2 3], [1 2 3 4], 2)', 'spline([1 2 3], [1 2 3])', 'spline([1 2], [0 1 2 0], 1.5)', 'pchip([1 2], [0 1 2 0], 1.5)', "spline('abc', [1 2 3], 2)", 'spline([1 2 3], [1 2i 3], 2)', 'spline([1 2 3], [1 2 3], {2})', 'spline(@sin, [1 2 3], 2)', 'spline([1 2 3], [1 2 3], [])', 'spline([], [], 1)', 'pchip([1 2 3], [1 Inf 3], 2)',
  'spline = 3', 'spline + 1', 'cummax = 2;', 'cummax', 'sind = [4 5];', 'sind(2)']);

// Tables of values.
for (let k = 0; k < 350; k++) {
  const [r, c] = [int(2, 5), int(2, 5)];
  const [xs, ys] = [grid(c), grid(r)];
  const rows = many(r, () => many(c, value));
  const m = int(1, 6);
  const own = k % 4 === 0;
  const [ax, ay] = own ? [many(c, (i) => i + 1), many(r, (i) => i + 1)] : [xs, ys];
  const extra = pick(['', '', ", 'nearest'", ", 'linear'"]);
  const lines = ['x = ' + vec(ax), 'y = ' + vec(ay, pick([' ', '; '])), 'V = [' + rows.map((t) => t.map(num).join(' ')).join('; ') + ']', '[X, Y] = meshgrid(x, y);',
    'q = ' + vec(ask(ax, m)), 'p = ' + vec(ask(ay, m)), 't = interp2(' + (own ? '' : 'x, y, ') + 'V, q, p' + extra + ')', 'g = interp2(' + (own ? '' : 'X, Y, ') + 'V, q, p\'' + extra + ')', "h = interp2(X, Y, V, q', p" + extra + ')', 's = interp2(V, 1.5, 1.25)'];
  session(lines, extra.includes('nearest') ? 'session' : 'table');
}
session(['V = magic3 = 3', 'V = [1 2; 3 4]', 'interp2(V)', 'interp2(V, 1)', 'interp2(V, 1, 2)', 'interp2(V, 1, 2, 3)', "interp2(V, 1, 2, 'cubic')", "interp2(V, 1, 2, 'spline')", "interp2(V, 1, 'nearest')", "interp2(V, 'a', 2)", 'interp2(5, 1, 1)', 'interp2([1 2 3], 1, 1)', 'interp2([], 1, 1)',
  'interp2(V, [1 2 3], [1 2])', 'interp2(V, [1 2; 1 2], [1 2])', 'interp2(V, [], [])', 'interp2(V, 1, [1 2])', 'interp2(V, [1 2], 1)', 'interp2(V, NaN, 1)', 'interp2([1 2; 3 4], [1 3; 2 4], V, 1, 1)', 'interp2([1 2], [1 2 3], V, 1, 1)', 'interp2([2 1], [1 2], V, 1, 1)', 'interp2([1 1], [1 2], V, 1, 1)',
  'interp2([1 2], [1 NaN], V, 1, 1)', 'interp2([1 2; 1 2], [1 1; 2 2], V, 1.5, 1.5)', 'interp2([1 2], [1 2], [1 NaN; 3 4], [1 1.5 2], [2 2 2])', 'interp2(V * 1i, 1, 1)', 'interp2({1}, 1, 1)', "interp2([1 2], [1 2], V, 1.5, 1.5, \"nearest\")", "interp2([1 2], [1 2], V, 1.5, 1.5, 4)", '[a, b] = interp2(V, 1, 1)']);

// Counts by bins.
for (let k = 0; k < 400; k++) {
  const x = many(int(0, 30), () => pick([int(0, 9), uniform(0, 10), int(0, 20) / 4, pick([NaN, Infinity, -Infinity, 3, 3])]));
  const edges = grid(int(2, 7));
  session(['x = ' + vec(x, pick([' ', '; '])), 'histcounts(x)', 'n = histcounts(x, ' + int(1, 12) + ')', '[n, e] = histcounts(x, ' + int(1, 9) + ')', '[n, e] = histcounts(x, ' + vec(edges) + ')', 'n = histcounts(x, [-Inf 2 5 Inf])', '[n, e, b] = histcounts(x, 0:2:10)', '[n, e, b] = histcounts(x)']);
}
session(['histcounts([1 2 3], 0)', 'histcounts([1 2 3], 2.5)', 'histcounts([1 2 3], 1001)', 'histcounts([1 2 3], NaN)', 'histcounts([1 2 3], [])', 'histcounts([1 2 3], [2 1])', 'histcounts([1 2 3], [1 1 2])', 'histcounts([1 2 3], [1 NaN])', 'histcounts([1 2 3], [1 2; 3 4])', 'histcounts([1e308 -1e308], 3)', 'histcounts([1 1+1e-16], 10)', 'histcounts([1 2i])',
  "histcounts('abc')", "histcounts([1 2], 'BinWidth')", "histcounts([1 2], 'BinWidth', 1)", 'histcounts({1})', 'histcounts(true)', 'histcounts([], 3)', '[a, b, c] = histcounts([1 2])', '[a, b, c, d] = histcounts([1 2])',
  '[n, e, b] = histcounts([1 2 3; 4 5 6], 3)', '[n, e, b] = histcounts([1 5 2 9 NaN Inf 3], [1 2 3])', '[n, e, b] = histcounts([1 2 2 3], [1 2 2 3])', '[n, e, b] = histcounts([1 2 2 3], [1 2 2])', '[n, e, b] = histcounts([], 3)', '[n, e, b] = histcounts(single([1 2 2.5]), 2)', 'histcounts([1 2 3; 4 5 6], 3)']);

// conv with a shape.
for (let k = 0; k < 300; k++) {
  const make = () => vec(many(int(1, 7), value), pick([' ', '; '])) + (k % 6 === 0 ? ' * (1 + 2i)' : '');
  session(['u = ' + make(), 'v = ' + make(), "conv(u, v, 'same')", "conv(u, v, 'valid')", "conv(u, v, 'full')", 'conv(u, v)', "conv2(u(:), v(:), 'same')", "conv2(u(:), v(:), 'valid')"]);
}
session(["conv([1 2 3], [], 'same')", "conv([], [1 2], 'valid')", "conv([], [1 2], 'full')", "conv([1 2], [1 2], 'wide')", 'conv([1 2], [1 2], 3)', "conv([1 2; 3 4], [1 2], 'same')", "conv([1 2 3], [1 2 3], \"same\")", "conv({1}, 2, 'same')"]);

// Running maximum and minimum.
for (let k = 0; k < 300; k++) {
  const [r, c] = [int(1, 5), int(1, 5)];
  const rows = many(r, () => many(c, () => pick([value(), int(-2, 2), NaN, 0, -0, Infinity, -Infinity])).map((x) => (Object.is(x, -0) ? '-0' : num(x))).join(' '));
  session(['A = [' + rows.join('; ') + ']', 'cummax(A)', 'cummin(A)', 'cummax(A, 1)', 'cummax(A, 2)', 'cummin(A, 2)']);
}
session(['cummax([])', 'cummin(zeros(0, 3))', 'cummax(5)', 'cummax([1 2i])', "cummax('abc')", 'cummax([true false true])', 'cummax([1 2], 3)', "cummax([1 2], 'reverse')", 'cummax({1})', '[a, b] = cummax([1 2])']);

// Angles in degrees.
session(['sind([0 30 45 60 90 180 270 360; -30 -45 -60 -90 -180 -270 390 750])', 'cosd([0 30 45 60 90 180 270 360])', 'tand([0 45 90 135 180 225 270 -45 -90])', 'deg2rad([0 90 180; 1 2 3])', 'rad2deg([pi 1; -2 0])', 'sind(NaN)', 'cosd(Inf)', 'sind(1i)', "sind('a')", 'sind({1})', 'sind(true)', 'sind()', 'sind(1, 2)', 'arrayfun(@sind, [30 90])', 'x = sind([])']);

// arrayfun and structfun.
session(['arrayfun(@(x) x^2, [1 2; 3 4])', 'arrayfun(@(x, y) x + 10*y, [1 2 3], [4 5 6])', '[a, b] = arrayfun(@(x) deal2(x), 1:3)', '[m, i] = arrayfun(@(x) max([x 2 5]), [1 7 3])', "c = arrayfun(@(x) 1:x, 1:3, 'UniformOutput', false)", "arrayfun(@(x) 1:x, 1:3)",
  "arrayfun(@(c) upper(c), 'abc')", "arrayfun(@(s) strlength(s), [\"a\" \"bcd\"])", "arrayfun(@(s) s, [\"a\" \"bcd\"])", "arrayfun(@(s) s, [\"a\" \"bcd\"], 'UniformOutput', false)", 'arrayfun(@(t) islogical(t), [true false])', 'arrayfun(@(t) iscell(t), {1, 2})', 'arrayfun(@(z) z * 1i, [1 2])', 'arrayfun(@(z) imag(z), [1+2i 3])',
  's = struct(\'a\', {1, 2, 3})', 'arrayfun(@(t) t.a * 2, s)', "arrayfun(@(t) t, s, 'UniformOutput', false)", 'arrayfun(@(x) x, 5)', 'arrayfun(@(x) x, [])', "arrayfun(@(x) x, [], 'UniformOutput', false)", 'arrayfun(@(x, y) x, [1 2], [1 2 3])', 'arrayfun(3, [1 2])', "arrayfun('sin', [1 2])", 'arrayfun(@sin, @cos)', 'arrayfun(@(x) x)', 'arrayfun(@(x) x > 1, [1 2])',
  "arrayfun(@(x) x, [1 2], 'Uniform', false)", "arrayfun(@(x) x, [1 2], 'UniformOutput', 3)", "arrayfun(@(x) x, [1 2], 'ErrorHandler', @sin)", 'arrayfun(@(x) {x}, [1 2])', 'arrayfun(@(x) x + 1, true)']);
session(["s = struct('a', 1, 'b', [1 2 3], 'c', 4)", 'structfun(@numel, s)', 'structfun(@(v) v(1) > 1, s)', "structfun(@(v) v * 2, s, 'UniformOutput', false)", 'structfun(@(v) v, s)', '[m, i] = structfun(@max, s)', "[m, i] = structfun(@max, s, 'UniformOutput', false)", 'structfun(@numel, struct())', "structfun(@numel, struct('a', {1, 2}))", 'structfun(@numel, 5)', 'structfun(@numel, {1})', 'structfun(3, s)', 'structfun(@numel, s, 1)', "structfun(@numel, s, 'Uniform', true)",
  "structfun(@numel, s, 'UniformOutput', 2)", "structfun(@numel, s, 'UniformOutput', true, 1)", "structfun(@(v) 'a', s)", "structfun(@numel, struct('a', 'text', 'b', {{1, 2}}))", 'arrayfun = 3', 'arrayfun + 1']);

// Cell arrays of text.
const words = ['b', 'a', 'pear', 'Apple', 'fig', '', 'kiwi', 'fig', 'a b', '10', '9'];
for (let k = 0; k < 250; k++) {
  const list = many(int(1, 7), () => "'" + pick(words) + "'");
  const c = '{' + list.join(pick([', ', '; '])) + '}';
  session(['c = ' + c, 'sort(c)', '[b, i] = sort(c)', 'unique(c)', '[u, ia, ic] = unique(c)', "[u, ia, ic] = unique(c, 'stable')", "[u, ia, ic] = unique(c, 'last')", 'string(c)', 'char(c)', 'strlength(string(c))']);
}
session(["sort({})", 'unique({})', 'string({})', 'char({})', "sort({'b', 'a'; 'd', 'c'})", "[u, ia, ic] = unique({'b', 'a'; 'd', 'a'})", "string({'b', 'a'; 'd', 'a'})", "char({'b', 'a'; 'd', 'abc'})", "sort({'b', 'a'}, 'descend')", "sort({'b', 'a'}, 2)", "unique({'b', 'a'}, 'rows')", "unique({'b', 'a'}, 'other')", "sort({1, 'a'})", 'sort({1, 2})', "unique({'a', 2})", 'unique({"a", "b"})', "sort({['ab'; 'cd'], 'a'})",
  "string({1, 'a', 2.5, true, NaN, 1+2i})", 'string({"x", \'y\'})', 'string({["x" "y"]})', 'string({[1 2]})', 'string({{1}})', 'string({@sin})', "string({'a', []})", "char({'a', 5})", 'char({"a", "b"})', "string({['ab'; 'cd']})", "sort(struct('a', 1))", "unique(struct('a', 1))", "string(struct('a', 1))", "char(struct('a', 1))", "sort({zeros(0, 0), 'a'})", "median({'a'})", "sort({'b'; 'a'; 'c'})"]);
// interp2 on a grid point, or on a line of the grid, beside a NaN or an Inf: the value with weight 0 does not count. It gave NaN.
session(['interp2([1 2; 3 NaN], 1, 1)', 'interp2([1 2; 3 Inf], 1, 1)', 'interp2([1 2; 3 NaN], 2, 1)', 'interp2([1 2; 3 NaN], 1, 2)', 'interp2([1 2; 3 NaN], 2, 2)',
  'interp2([1 2; 3 NaN], 1.5, 1)', 'interp2([1 2; 3 NaN], 1, 1.5)', 'interp2([1 2; 3 NaN], 1.5, 1.5)', 'interp2([1 2; 3 NaN], 2, 1.5)', 'interp2([1 2; 3 Inf], 2, 1)',
  'interp2([1 2; 3 Inf], 1.5, 2)', 'interp2([1 2; 3 -Inf], 1.25, 1.5)', 'interp2([NaN 2; 3 4], 2, 2)', 'interp2([NaN 2; 3 4], [1 2], [1; 2])', 'interp2([1 2 3; 4 NaN 6; 7 8 9], [1 2 3], [1; 2; 3])',
  'interp2([1 2 3; 4 NaN 6; 7 8 9], 1:0.5:3, 1)', 'interp2([1 2 3; 4 NaN 6; 7 8 9], 1:0.5:3, 3)', 'interp2([1 2 3; 4 NaN 6; 7 8 9], 3, (1:0.5:3)\')',
  'interp2([Inf Inf; Inf Inf], 1.5, 1.5)', 'interp2([Inf -Inf; 1 1], 1.5, 1)', 'interp2([Inf 2; 3 4], 1, 1)', "interp2([1 2; 3 NaN], 2, 2, 'nearest')", 'interp2([-0 2; 3 NaN], 1, 1)']);
// interp1(v, xq): the points are 1, 2 and so on. Each short form comes before the full one, which must give the same.
for (let k = 0; k < 150; k++) {
  const n = pick([2, 3, 4, 7, 12]);
  const q = many(6, () => pick([int(1, n), uniform(1, n), uniform(1, n), 1 - uniform(0, 2), n + uniform(0, 2), 1.5]));
  const m = pick(['linear', 'nearest', 'next', 'previous', 'pchip', 'spline']);
  const full = '1:' + n + ', y, q';
  session(['y = ' + vec(many(n, value), pick(['; ', ' '])), 'q = ' + vec(q, pick(['; ', ' '])), 'a = interp1(y, q)', 'b = interp1(' + full + ')',
    "a = interp1(y, q, '" + m + "')", 'b = interp1(' + full + ", '" + m + "')", "a = interp1(y, q, '" + m + "', 'extrap')", 'b = interp1(' + full + ", '" + m + "', 'extrap')",
    "a = interp1(y, q, 'linear', 0.5)", 'b = interp1(' + full + ", 'linear', 0.5)"], 'short');
}
