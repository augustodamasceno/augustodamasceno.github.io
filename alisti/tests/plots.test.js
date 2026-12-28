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

// Calls that MATLAB R2026b takes: words and numbers of other classes, nothing to draw, sizes and colors of points.
session([
  "freqz(single(2.5), 1, 4);",
  "freqz(single([1 1] / 2), 1, 4);",
  "freqz([1 1] / 2, 1, int8([0 250 500]), 1000);",
  "bode(tf(1, [1 1]), single([1 2]));",
  "bode(tf(1, [1 1]), int8([1 2]));",
  "nyquist(tf(1, [1 1]), single([1 2]));",
  "nyquist(tf(1, [1 1]), int8([1 2]));",
  "step(tf(1, [1 1]), single(0:0.5:2));",
  "step(tf(1, [1 1]), int8(5));",
  "impulse(tf(1, [1 1]), single(2.5));",
  "lsim(tf(1, [1 1]), int8([0 1 1 1]), single(0:3));",
  "rlocus(tf(1, [1 2 0]), single([0 1 5]));",
  "plot([]);",
  "fplot([]);",
  "fplot(Inf);",
  "fplot([1 NaN 3]);",
  "fplot(int8(5));",
  "fplot([], [-20 20]);",
  "fplot([1 2 3], [-20 20]);",
  "fplot('a', [-20 20]);",
  "fplot(int8(5), [-20 20]);",
  "fplot([], @(t) sin(2*t), [0 2*pi]);",
  "fplot(Inf, @(t) sin(2*t), [0 2*pi]);",
  "fplot('a', @(t) sin(2*t), [0 2*pi]);",
  "fplot(int8(5), @(t) sin(2*t), [0 2*pi]);",
  "scatter(5, rand(1, 20));",
  "scatter(true, rand(1, 20));",
  "scatter(-1, rand(1, 20));",
  "scatter(rand(1, 20), Inf);",
  "scatter(rand(1, 20), single(2.5));",
  "scatter(rand(1, 20), rand(1, 20), 1);",
  "scatter(true, [2 4 3 6 5], 'sg', 'filled');",
  "scatter(-1, [2 4 3 6 5], 'sg', 'filled');",
  "scatter(1:5, NaN, 'sg', 'filled');",
  "scatter(1:5, single(2.5), 'sg', 'filled');",
  "scatter(1:5, [2 4 3 6 5], [], 'filled');",
  "scatter(1:5, [2 4 3 6 5], NaN, 'filled');",
  "bar([]);",
  "bar([3 5 2], 1);",
  "bar(NaN, [7 9 4]);",
  "bar(Inf, [7 9 4]);",
  "bar(true, [7 9 4]);",
  "bar(int8(5), [7 9 4]);",
  "bar(-1, [7 9 4]);",
  "bar(0, [7 9 4]);",
  "bar([2020 2021 2022], true);",
  "bar([2020 2021 2022], int8(5));",
  "bar([2020 2021 2022], 0);",
  "bar([2020 2021 2022], [7 9 4], 1);",
  "barh([]);",
  "barh([4 7 5], 1);",
  "area([]);",
  "histogram([1 2 2 3 3 3], [1 2 3]);",
  "histogram([1 2 2 3 3 3], [1; 2; 3]);",
  "histogram([1 2 2 3 3 3], true);",
  "boxplot([]);",
  "boxplot({});",
  "boxplot(randn(50, 3), 1);",
  "boxplot(zeros(1,0), {'a', 'a', 'a', 'a', 'b', 'b', 'b', 'b'});",
  "boxplot('', {'a', 'a', 'a', 'a', 'b', 'b', 'b', 'b'});",
  "boxplot([5 6 7 9 1 2 2 9], zeros(1,0));",
  "boxplot([5 6 7 9 1 2 2 9], Inf);",
  "boxplot([5 6 7 9 1 2 2 9], true);",
  "boxplot([5 6 7 9 1 2 2 9], 'abc');",
  "boxplot([5 6 7 9 1 2 2 9], {});",
  "boxplot([5 6 7 9 1 2 2 9], single(2.5));",
  "boxplot([5 6 7 9 1 2 2 9], -1);",
  "pie(0);",
  "pie([3 5 2], [], {'rent', 'food', 'other'});",
  "pie([3 5 2], zeros(1,0), {'rent', 'food', 'other'});",
  "scatter3(5, rand(1, 50), rand(1, 50), 'filled');",
  "scatter3(Inf, rand(1, 50), rand(1, 50), 'filled');",
  "scatter3(int8(5), rand(1, 50), rand(1, 50), 'filled');",
  "scatter3(-1, rand(1, 50), rand(1, 50), 'filled');",
  "scatter3(rand(1, 50), 5, rand(1, 50), 'filled');",
  "scatter3(rand(1, 50), Inf, rand(1, 50), 'filled');",
  "scatter3(rand(1, 50), int8(5), rand(1, 50), 'filled');",
  "scatter3(rand(1, 50), -1, rand(1, 50), 'filled');",
  "scatter3(rand(1, 50), rand(1, 50), 5, 'filled');",
  "scatter3(rand(1, 50), rand(1, 50), Inf, 'filled');",
  "scatter3(rand(1, 50), rand(1, 50), int8(5), 'filled');",
  "scatter3(rand(1, 50), rand(1, 50), -1, 'filled');",
  "surf([]);",
  "imagesc([]);",
  "contour([], [2 5]);",
  "contour(zeros(1,0), [2 5]);",
  "contour([1 2 3; 4 5 6; 7 8 10], []);",
  "contour([1 2 3; 4 5 6; 7 8 10], zeros(1,0));",
  "contour([1 2 3; 4 5 6; 7 8 10], single(2.5));",
  "contour([1 2 3; 4 5 6; 7 8 10], '');",
  "contour([1 2 3; 4 5 6; 7 8 10], 0);",
  "gray('a');",
  "gray(int8(5));",
  "hot('a');",
  "hot(int8(5));",
  "jet('a');",
  "jet(int8(5));",
  "cool('a');",
  "cool(int8(5));",
  "text(4, 5, {1, 'a'});",
  "text(4, 5, {});",
  "title([]);",
  "title(5);",
  "title([1 2 3]);",
  "title([1 NaN 3]);",
  "title({});",
  "title(1+2i);",
  "title([], 'FontSize', 16, 'Color', [1 0.6 0]);",
  "title(5, 'FontSize', 16, 'Color', [1 0.6 0]);",
  "title([1 2 3], 'FontSize', 16, 'Color', [1 0.6 0]);",
  "title([1 NaN 3], 'FontSize', 16, 'Color', [1 0.6 0]);",
  "title({}, 'FontSize', 16, 'Color', [1 0.6 0]);",
  "title(1+2i, 'FontSize', 16, 'Color', [1 0.6 0]);",
  "xlabel([]);",
  "xlabel(zeros(1,0));",
  "xlabel(5);",
  "xlabel(Inf);",
  "xlabel([1 2 3]);",
  "xlabel([1; 2; 3]);",
  "xlabel([1 NaN 3]);",
  "xlabel({1, 'a'});",
  "xlabel({});",
  "xlabel(single(2.5));",
  "xlabel(1+2i);",
  "xlabel(-1);",
  "ylabel([]);",
  "ylabel(zeros(1,0));",
  "ylabel(5);",
  "ylabel(Inf);",
  "ylabel([1 2 3]);",
  "ylabel([1; 2; 3]);",
  "ylabel([1 NaN 3]);",
  "ylabel({1, 'a'});",
  "ylabel({});",
  "ylabel(single(2.5));",
  "ylabel(1+2i);",
  "ylabel(-1);",
  "zlabel([]);",
  "zlabel(zeros(1,0));",
  "zlabel(5);",
  "zlabel(Inf);",
  "zlabel([1 2 3]);",
  "zlabel([1; 2; 3]);",
  "zlabel([1 NaN 3]);",
  "zlabel({1, 'a'});",
  "zlabel({});",
  "zlabel(single(2.5));",
  "zlabel(1+2i);",
  "zlabel(-1);",
  "sgtitle([]);",
  "sgtitle(zeros(1,0));",
  "sgtitle(5);",
  "sgtitle(Inf);",
  "sgtitle([1 2 3]);",
  "sgtitle([1; 2; 3]);",
  "sgtitle([1 NaN 3]);",
  "sgtitle({1, 'a'});",
  "sgtitle({});",
  "sgtitle(single(2.5));",
  "sgtitle(1+2i);",
  "sgtitle(-1);",
  "axis([]);",
  "axis(zeros(1,0));",
  "axis(5);",
  "axis(Inf);",
  "axis(true);",
  "axis(int8(5));",
  "axis(single(2.5));",
  "axis(-1);",
  "axis(0);",
  "xticks(NaN);",
  "xticks(Inf);",
  "xticks({});",
  "xticks('');",
  "yticks(NaN);",
  "yticks(Inf);",
  "yticks({});",
  "yticks('');",
  "xticklabels('a');",
  "xticklabels('abc');",
  "xticklabels({1, 'a'});",
  "xticklabels(1+2i);",
  "xticklabels('');",
  "yticklabels('a');",
  "yticklabels('abc');",
  "yticklabels({1, 'a'});",
  "yticklabels(1+2i);",
  "yticklabels('');",
  "xline(NaN, '--', 'time constant');",
  "xline(Inf, '--', 'time constant');",
  "xline(3, '--', []);",
  "xline(3, '--', zeros(1,0));",
  "xline(3, '--', NaN);",
  "xline(3, '--', Inf);",
  "xline(3, '--', [1; 2; 3]);",
  "xline(3, '--', [1 NaN 3]);",
  "xline(3, '--', {1, 'a'});",
  "xline(3, '--', int8(5));",
  "xline(3, '--', single(2.5));",
  "xline(3, '--', -1);",
  "yline(NaN, ':', 'mean');",
  "yline(Inf, ':', 'mean');",
  "yline(mean([4 7 5 9 6]), ':', []);",
  "yline(mean([4 7 5 9 6]), ':', zeros(1,0));",
  "yline(mean([4 7 5 9 6]), ':', NaN);",
  "yline(mean([4 7 5 9 6]), ':', Inf);",
  "yline(mean([4 7 5 9 6]), ':', [1; 2; 3]);",
  "yline(mean([4 7 5 9 6]), ':', [1 NaN 3]);",
  "yline(mean([4 7 5 9 6]), ':', {1, 'a'});",
  "yline(mean([4 7 5 9 6]), ':', int8(5));",
  "yline(mean([4 7 5 9 6]), ':', single(2.5));",
  "yline(mean([4 7 5 9 6]), ':', -1);",
  "view([1 2 3]);",
  "view([1; 2; 3]);",
  "subplot(2, 1, true);",
]);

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
// Nine columns at most, and imagesc of more than 40000 cells.
session(['bar(magic(9))', 'barh(magic(9))', "bar(magic(6), 'stacked')", 'bar(ones(2, 10))', "barh(ones(2, 10), 'stacked')", 'bar(1:2, ones(2, 7), 1)', 'histogram(1:9)', 'imagesc(1:40001)', 'imagesc([0 1], [2 5], (1:40001)\' / 7, [0 50])'], 'limits');
