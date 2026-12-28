/*
  Alisti Plots Battery

  Copyright (c) 2026, Augusto Damasceno.
  All rights reserved.

  SPDX-License-Identifier: BSD-2-Clause
*/
/* Battery for alisti/src/plots.js, and for the options of text, bars and colors in engine.js. Output: plots.json. Checked by
 * test_plots.py. */
const { evaluate } = Alisti.engine;
const session = (lines, fn = 'session') => {
  const ws = Alisti.workspace.create();
  record(fn, lines, lines.map((text) => attempt(() => encodeStatement(text, evaluate(text, ws)))));
};
const nums = (n, make) => '[' + Array.from({ length: n }, make).join(' ') + ']';

// Every kind of value in each place of each statement.
const KINDS = ['3', '0', '-1', '0.5', 'NaN', 'Inf', '[]', 'zeros(1, 0)', '[1 2 3]', '[3 2 1]', '[1; 2; 3]', '[0 0 1]', '[1 NaN 3]', '[2 Inf]', '[1 2; 3 4]', 'true', '[true false true]', '2i', "''", "'a'", "'r'", "'red'", "'#f80'", "'abc'", "['ab'; 'cd']", '""', '"b"', '["a" "b" "c"]', '["a"; "b"; "c"]', 'string(NaN)', '["a" string(NaN) "c"]',
  '{}', "{'a', 'b', 'c'}", "{'a'; 'b'; 'c'}", '{1, 2, 3}', "{'a', 2, 'c'}", "struct('a', 1)", '@sin', '@(x) x', "'auto'", "'log'", "'LOG'", "'left'", "'stacked'", "'bold'"];
const places = (name, good) => session(KINDS.flatMap((v) => good.map((_, k) => name + '(' + good.map((g, j) => (j === k ? v : g)).join(', ') + ')')));
places('pie', ['[1 2 3]']);
places('pie', ['[1 2 3]', '[0 1 0]']);
places('pie', ['[1 2 3]', "{'a', 'b', 'c'}"]);
places('pie', ['[1 2 3]', '[0 1 0]', "{'a', 'b', 'c'}"]);
places('scatter3', ['[1 2 3]', '[4 5 6]', '[7 8 9]']);
places('scatter3', ['[1 2 3]', '[4 5 6]', '[7 8 9]', "'xr'", "'filled'"]);
places('boxplot', ['[1 2 3]']);
places('boxplot', ['[1 2 3]', '[1 1 2]']);
places('boxplot', ['[1 2 3]', "'Whisker'", '1']);
places('boxplot', ['[1 2 3]', "'Labels'", "'a'"]);
places('boxplot', ['[1 2 3]', '[1 1 2]', "'Whisker'", '1', "'Labels'", "{'a', 'b'}"]);
places('patch', ['[1 2 3]', '[3 1 2]', "'r'"]);
places('patch', ['[1 2 3]', '[3 1 2]', '[1 1 2]', '[0 0.5 1]']);
places('patch', ['[1 2; 3 4; 5 5]', '[1 2; 1 2; 3 3]', '[1 2]']);
for (const name of ['xticks', 'yticks', 'xticklabels', 'yticklabels', 'xscale', 'yscale', 'zscale', 'yyaxis', 'sgtitle', 'title', 'barh', 'bar', 'area', 'histogram']) places(name, ["'auto'"]);
for (const name of ['title', 'sgtitle', 'xlabel', 'zlabel']) for (const key of ["'FontSize'", "'fontweight'", "'Color'", "'HorizontalAlignment'"]) places(name, ["'A b'", key, '12']);
for (const key of ["'FontSize'", "'FontWeight'", "'Color'", "'HorizontalAlignment'", "'Rotation'"]) { places('text', ['1', '2', "'a'", key, "'center'"]); places('text', ['[1 2 3]', '[1 2 3]', '[1 2 3]', "'a'", key, "'center'"]); }
for (const name of ['bar', 'barh']) { places(name, ['[1 2 3]', "'r'"]); places(name, ['[1 2; 3 4]', "'stacked'", "'r'"]); }
for (const name of ['bar', 'barh', 'area', 'histogram']) { places(name, ['[1 2 3]', "'FaceColor'", "'r'"]); places(name, ['[1 2 3]', "'DisplayName'", "'r'"]); }
places('plot', ['1:3', "'Color'", "'r'"]);
places('fill', ['[1 2 3]', '[3 1 2]', "'r'"]);
places('fplot', ['@sin']);
places('fplot', ['@sin', '[0 1]']);
places('fplot', ['@cos', '@sin', '[0 6]', "'r--'"]);
places('fplot', ['@sin', "'LineWidth'", '2']);

session(['pie', 'pie()', 'pie(1, 2, 3, 4)', 'scatter3(1, 2)', 'boxplot(1, 2, 3)', "boxplot([1 2], 'Whisker')", 'patch(1, 2)', 'xticks(1, 2)', 'yyaxis', 'fplot', 'fplot(@sin, @cos, @tan)', 'fplot(@sin, [0 1], [0 1])', "title('a', 'FontSize')", 'title', "bar([1 2], 'stacked', 'grouped')", "bar([1 2; 3 4], 'r', 'stacked')",
  "bar([1 2; 3 4], 'stacked', 'g', 'FaceColor', 'b', 'DisplayName', 'n')", 'x = pie(1)', 'y = 1 + xticks(1)', 'pie = 3', 'pie + 1', 'patch = 2; barh = 4; yyaxis = 5', 'patch * barh', 'pie(1)', 'clear pie', 'pie(1)', 'fplot(@(x) x + k)', 'k = 2;', 'fplot(@(x) x + k)', 'fplot(@(x) [x x])', "fplot(@(x) 'a')", 'fplot(@(x) {x})', 'fplot(@(x) x + 1i)', 'fplot(@(x) x * x)', 'fplot(@(x) max(x, 0))',
  'yyaxis left', 'yyaxis right', 'yyaxis up', 'xscale log', 'yscale linear;', 'zscale log % note', 'xticks auto', 'yticks auto;', 'xticklabels auto', 'yticklabels foo', 'xticks([])', 'xticks(0:0.1:1)', 'xticks(1:101)', 'xticks(1:100)', 'c = {[1 2 3], [0 1 0]};', 'pie(c{:})', "c = {'A', 'FontSize', 20};", 'title(c{:})', "plot(1:3, 'color', [0.1 0.2 0.3], 'linewidth', 2)", "xline(3, 'r', 'a', 'Color', [1 1 1])",
  'pie(zeros(1, 101) + 1)', 'pie(ones(1, 100))', 'boxplot(ones(2, 101))', 'boxplot(zeros(0, 3))', 'boxplot(NaN(3, 2))', 'patch(ones(200, 201), ones(200, 201), 1:201)', 'bar(ones(3, 4), \'stacked\')', "boxplot([5 1 4 2 3], [2 1 2 1 NaN])", "boxplot([5 1 4 2 3], [-0 0 1 1 0])", "boxplot([1 2 3 4], [0.1 0.25 0.1 1e10])"]);

// Curves for fplot. test_plots.py also checks these against NumPy's functions.
const CURVES = ['sin(x)', 'x', '3 + 0 * x', 'x .^ 2', 'exp(x)', 'exp(-x .^ 2)', 'tan(x)', '1 ./ x', 'abs(x)', 'floor(x)', 'sign(x)', 'sqrt(x)', 'log(x)', 'sin(x .* x)', 'sin(1 ./ x)', 'cos(20 * x)', '1 ./ (x - 1) .^ 2', 'max(x, 1)', 'x ./ (x > 0)', 'NaN * x', '1e300 * x', '1e-300 * x', '1e308 * x .^ 3', 'abs(x) < 0.013', 'atan(50 * x)'];
session(CURVES.flatMap((f) => ['', '[0 1]', '[-1 2.5]', '[1e-3 1e3]'].map((s) => 'fplot(@(x) ' + f + (s && ', ' + s) + ')')), 'curves');
session(CURVES.slice(0, 16).map((f, k) => 'fplot(@(x) ' + f + ', @(x) ' + CURVES[(k * 5 + 1) % 16] + (k % 2 ? ')' : ', [0 6.5])')), 'pairs');

// Random data.
const value = () => pick([int(-9, 9), int(0, 99), (random() * 20 - 10).toFixed(3), (random() * 1e6).toExponential(4), 'NaN']);
const some = () => (random() < 0.05 ? value() : (random() * 10).toFixed(2));
session(Array.from({ length: 150 }, () => { const n = int(1, 9); const small = random() < 0.4; return 'pie(' + nums(n, () => (small ? (random() / n).toFixed(4) : (random() * 50).toFixed(2))) + pick(['', ', ' + nums(n, () => int(0, 1))]) + ')'; }), 'pies');
session(Array.from({ length: 200 }, () => {
  const [r, c] = [int(2, 25), int(2, 4)];
  const w = pick(['', ", 'Whisker', " + pick(['0', '1', '0.7', '3'])]);
  if (random() < 0.5) return 'boxplot([' + Array.from({ length: r }, () => Array.from({ length: c }, value).join(' ')).join('; ') + ']' + w + ')';
  return 'boxplot(' + nums(r, some) + pick(['', ', ' + nums(r, () => int(1, 4)), ', {' + Array.from({ length: r }, () => "'" + pick(['b', 'a', 'c']) + "'").join(', ') + '}']) + w + ')';
}), 'boxes');
session(Array.from({ length: 120 }, () => { const [r, c] = [int(2, 6), int(2, 3)]; return pick(['bar', 'barh']) + '([' + Array.from({ length: r }, () => Array.from({ length: c }, value).join(' ')).join('; ') + "], 'stacked')"; }), 'stacks');
session(Array.from({ length: 80 }, () => "plot(1:2, 'Color', " + nums(3, () => random().toFixed(4)) + ')'), 'colors');
// pie of a matrix takes its values down the columns, as x(:) in MATLAB R2026b, which draws 10%, 30%, 20%, 40% here.
session(['pie([1 2; 3 4])', "pie([1 2; 3 4]')", 'pie([1 2; 3 4], [0 1; 0 0])', "pie([1 2; 3 4], {'a', 'b', 'c', 'd'})", 'pie([1 2 3; 4 5 6], [1 0 0; 0 0 1])', 'pie([0.1 0.2; 0.3 0.1])', 'pie([1 2; 3 4], [0 1 0])'], 'pie of a matrix');
