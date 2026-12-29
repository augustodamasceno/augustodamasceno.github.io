/*
  Alisti Engine Tests

  Copyright (c) 2026, Augusto Damasceno.
  All rights reserved.

  SPDX-License-Identifier: BSD-2-Clause
*/

/* Battery for alisti/src/handles.js: the objects of plots, as h = plot(x) gives, and get, set, delete, findobj and the others.
 * Output: handles.json. Checked by test_handles.py. */
const { evaluate, figures } = Alisti.engine;
const { create } = Alisti.workspace;
const plain = (F) => JSON.stringify({ order: F.order, current: F.current, figs: [...F.figs.values()].map((f) => ({ ...f, axes: [...f.axes] })) }, (key, v) => (v instanceof Float64Array ? Array.from(v, enc) : typeof v === 'number' ? enc(v) : v));
// Lines run one after the other in one workspace: what each gives. The page keeps figures of its own, which it draws, and changes them by
// what the lines send: they must end the same as those of the engine.
// An array of double keeps the number of an object, which is any number: what these lines show is left out.
const KEPT = /% a number$/;
// Each fifth session also has the text that the command line shows for the objects in its variables.
let made = 0;
const session = (lines) => record('session', lines, () => {
  const ws = create();
  const page = Alisti.axes.create();
  const send = (r) => {
    if (r.acts) r.acts.forEach(send);
    else if (r.parts) r.parts.forEach(send);
    if (r.draw || r.figure) page.apply(r);
  };
  const outs = lines.map((text) => attempt(() => { const r = evaluate(text, ws); send(r); return KEPT.test(text) ? null : encodeStatement(text, r); }));
  const F = figures(ws);
  // An error in the middle of a line leaves what the line did before it in the engine only: a program sends it, one line does not.
  const halfway = outs.some((out) => out && out.error);
  const kept = made++ % 5 ? [] : [...ws.list()].map((v) => v.name).filter((name) => Alisti.matrix.isGraphics(ws.get(name)));
  const shown = Object.fromEntries(kept.map((name) => [name, Alisti.handles.describe(F, ws.get(name))]));
  return { outs, shown, page: halfway || plain(page) === plain(F), figs: [...F.figs.values()].map((f) => [f.n, f.rows, f.cols, f.place, [...f.axes.keys()].sort((x, y) => x - y)]), current: F.current };
});

const PLOTS = {
  line: ['plot(1:5)', 'plot([1 3 7], [2 1 4], \'r--o\')', "plot([1 2 3], 'LineWidth', 3, 'Color', [0.2 0.4 0.6])", 'semilogy([1 10 100])', 'loglog([1 10], [2 200])', 'plot3([1 2 3], [4 5 6], [7 8 9])', 'polarplot([0 1 2], [3 4 5])'],
  stair: ['stairs([3 1 4])'], stem: ['stem([3 1 4])', "stem([3 1 4], 'filled')"], errorbar: ['errorbar([1 2 3], [4 5 4], [1 0.5 2])', "errorbar([1 2 3], [4 5 4], [1 0.5 2], 'horizontal')"],
  functionline: ['fplot(@(x) x .^ 2, [0 3])'], bar: ['bar([3 1 4])', 'bar([1 2; 3 4; 5 6])', "bar([1 2; 3 4], 'stacked')", 'barh([3 1 4])', 'bar([1 2 4], [4 5 6], 0.3)'], area: ['area([1 2; 3 4; 2 1])', 'area([3 1 2])'],
  histogram: ['histogram([1 2 2 3 3 3 4 8])', 'histogram([1 5 9], 3)'], scatter: ['scatter([1 2 4], [3 1 2])', 'scatter([1 2 4], [3 1 2], 50, [5 7 9])', "scatter([1 2 4], [3 1 2], 50, 'filled')", 'scatter3([1 2 3], [4 5 6], [7 8 9])'],
  patch: ["fill([0 1 1], [0 0 1], 'r')", 'patch([0 2 1], [0 0 3], [1 2 3])'], surface: ['surf([1 2 3; 2 4 6])', 'mesh([1 1; 1 2])'], image: ['imagesc([1 2; 3 4])', 'imagesc([10 20], [5 9], [1 2 3; 4 5 6])'], quiver: ['quiver([1 2], [1 2], [1 0], [0 1])'],
  constantline: ['xline(3)', "yline([2 5], '--r', 'top')"], text: ["text(1, 2, 'here')", "text([1 2], [3 4], {'a', 'b'})"], label: ["title('T')", "xlabel({'two', 'lines'})", "ylabel('y')", "sgtitle('over')"], parts: ['colorbar', "legend('one')"], axes: ['gca', 'subplot(2, 2, 3)', 'axes'], figure: ['gcf', 'figure', 'figure(4)', 'clf'],
};
const NAMES = ['Type', 'Tag', 'UserData', 'Parent', 'Children', 'Visible', 'DisplayName', 'SeriesIndex', 'Color', 'LineStyle', 'LineWidth', 'Marker', 'MarkerSize', 'MarkerFaceColor', 'MarkerEdgeColor', 'XData', 'YData', 'ZData', 'XDataMode', 'ThetaData', 'RData', 'FaceColor', 'BaseValue', 'BarWidth', 'BarLayout', 'Horizontal',
  'XEndPoints', 'YEndPoints', 'YNegativeDelta', 'YPositiveDelta', 'XNegativeDelta', 'XPositiveDelta', 'LData', 'UData', 'VData', 'XRange', 'Values', 'BinCounts', 'BinEdges', 'NumBins', 'BinWidth', 'BinLimits', 'DisplayStyle', 'Orientation', 'Normalization', 'SizeData', 'CData', 'Fill', 'CDataMapping', 'InterceptAxis', 'Value', 'Label',
  'String', 'FontSize', 'FontWeight', 'HorizontalAlignment', 'Position', 'Limits', 'XLim', 'YLim', 'ZLim', 'CLim', 'RLim', 'ThetaLim', 'XLimMode', 'YLimMode', 'CLimMode', 'XTick', 'YTick', 'XTickLabel', 'YTickLabel', 'XTickMode', 'XTickLabelMode', 'XScale', 'YScale', 'ZScale', 'XDir', 'YDir', 'XGrid', 'YGrid', 'ZGrid', 'Title', 'XLabel', 'YLabel', 'ZLabel', 'NextPlot',
  'View', 'Colormap', 'Number', 'Name', 'CurrentAxes', 'NumberTitle', 'Units'];
// A value for each kind of property, good and bad.
const TEXTS = ["'on'", "'off'", "'none'", "'auto'", "'flat'", "'manual'", "'log'", "'linear'", "'reverse'", "'normal'", "'bold'", "'add'", "'replace'", "'--'", "':'", "'-.'", "'o'", "'square'", "'d'", "'pent'", "'r'", "'green'", "'#80f'", "'#00ff7f'", "'left'", "'right'", "'cen'", "'x'", '"text"', "''", "{'a', 'b'}", "'inches'"];
const NUMBERS = ['1', '0', '2.5', '-1', 'NaN', 'Inf', '[]', '[0 1]', '[1 5]', '[2 1]', '[-Inf 4]', '[1 2 3]', '[0.1 0.5 0.9]', '[1 0 0]', '[1 2 3 4]', '[1; 2; 3]', '[1 2; 3 4]', '[5 6 7; 8 9 1]', 'true', 'false', 'single(2)', 'int8([1 2 3])', 'uint8([255 0 128])', '1i', '@sin', 'struct', 'gca', 'gcf', '{1, 2}', '1:5', '[30 60]'];

const EVERY = Object.values(PLOTS).flat();
for (const p of EVERY) {
  const alone = p === 'colorbar' || p === "legend('one')";
  const first = alone ? ['plot(1:3);', 'h = ' + p + ';'] : ['h = ' + p + ';'];
  session([...first, 'size(h)', 'class(h)', 'isgraphics(h)', "isa(h, 'handle')", ...NAMES.map((name) => 'h(1).' + name), "f = get(h(1));", 'f = fieldnames(f)']);
  // Each property with values that fit and values that do not. What was set reads back, and the axes follow.
  for (const name of NAMES) {
    if (!pick([true, true, false])) continue;
    const lines = [];
    for (let k = 0; k < 4; k++) lines.push(pick(['h(1).' + name + ' = ' + pick([...TEXTS, ...NUMBERS]) + ';', "set(h, '" + name + "', " + pick([...TEXTS, ...NUMBERS]) + ')', "set(h(end), '" + name.toLowerCase() + "', " + pick([...TEXTS, ...NUMBERS]) + ')']), 'h(1).' + name);
    session([...first, ...lines, 'gca().XLim', 'gca().YLim', 'axis']);
  }
}
// Values that fit, one by one.
const FIT = {
  Color: ["'r'", "'blue'", '[0.1 0.2 0.3]', "'#123456'", "'none'"], LineStyle: ["'--'", "':'", "'none'"], LineWidth: ['2', '0.1'], Marker: ["'s'", "'pentagram'", "'none'", "'^'"], MarkerSize: ['12'], MarkerFaceColor: ["'r'", "'auto'", "'none'", '[0 1 0]'], MarkerEdgeColor: ["'k'", "'auto'"],
  XData: ['[4 5 6]', '[1 2 3 4 5]', '[3 1 2]', '[NaN 2 -Inf]'], YData: ['[4 5 6]', '[9 8 7 6 5]', '[1 2]'], ZData: ['[4 5 6]'], FaceColor: ["'g'", "'none'", '[0.5 0.5 0.5]'], BarWidth: ['0.4'], Visible: ["'off'", "'on'", 'false', '1'], DisplayName: ["'curve'", '""'], Tag: ["'mine'"], UserData: ['magic(3)', "{'a', 1}", 'struct(\'a\', 1)'],
  SizeData: ['100', '[10 20 30]'], CData: ["'r'", '[1 2 3]', '[1 2; 3 5]'], Value: ['7'], Label: ["'limit'"], String: ["'new'", "{'a', 'b'}", '5', '["p" "q"]'], FontSize: ['20', '100'], FontWeight: ["'bold'"], HorizontalAlignment: ["'right'"], Position: ['[3 4]', '[3 4 5]'],
  XLim: ['[0 9]', '[-Inf 3]'], YLim: ['[2 3]'], CLim: ['[0 1]'], XLimMode: ["'manual'", "'auto'"], XTick: ['[1 2 3]', '[]'], XTickLabel: ["{'a', 'b'}", '[7 8 9]', "'x'"], XTickMode: ["'manual'", "'auto'"], XScale: ["'log'"], YScale: ["'log'"], YDir: ["'reverse'"], XGrid: ["'on'"], NextPlot: ["'add'"], View: ['[30 40]'], Name: ["'Window'"], Units: ["'normalized'"],
};
for (const p of EVERY) for (const [name, list] of Object.entries(FIT)) for (const v of list) {
  if (random() < 0.4) continue;
  const first = p === 'colorbar' || p.startsWith('legend') ? ['plot(1:3);'] : [];
  session([...first, 'h = ' + p + ';', 'set(h(1), \'' + name + '\', ' + v + ')', 'h(1).' + name, 'axis', pick(['get(gca, \'YLim\')', 'clim', 'xticks', 'gca().XTickLabel', 'h', 'findobj(h(1))']), 'plot(1:4);', 'isgraphics(h)']);
}

// What the calls give, and what they refuse.
session(['h = plot(1:3);', 'g = h;', 'g.LineWidth = 4;', 'h.LineWidth', 'h == g', 'isequal(h, g)', 'h ~= gca', 'k = zeros(1, 2);', 'k(1) = h; % a number', 'isequal(k, [double(h) 0])', 'k == h', 'k(1) == h', 'ishandle(k)', 'ishandle(1)', 'isgraphics(1)', "isgraphics(1, 'figure')", "isgraphics(h, 'line')", "isgraphics(h, 'axes')", 'isvalid(h)', 'isvalid(5)',
  "isprop(h, 'Color')", "isprop(h, 'color')", "isprop(h, 'nothing')", 'double(gcf)', 'gcf == 1', '1 == gcf', "h == 'a'", 'h < 3', 'h + 1', '-h', '~h', 'if h, end', 'h(2)', 'h(0)', 'h(1)', 'h.color', 'h.Nothing', 'h.Color(1)', 'h.Color(2) = 0.5;', 'h.Color', 'h.YData(2) = 9;', 'h.YData', 'h{1}', 'h.Parent == gca', 'h.Parent.Parent == gcf']);
session(['h = plot([1 2; 3 4; 5 6]);', 'size(h)', 'h(1).Color', 'h(2).Color', "h(2).Color = 'k';", 'h.Color', 'c = {h.LineWidth}', '[h.LineWidth] = deal(3, 4);', 'h.LineWidth = 2;', "set(h, {'LineWidth'}, {3; 5})", 'get(h, \'LineWidth\')', "get(h, {'LineWidth', 'Marker'})", "set(h, {'LineWidth', 'Marker'}, {1, 'o'; 2, 's'})", "set(h, 'LineWidth', 1, 'Marker', 'x')", 's.LineWidth = 7;', 'set(h, s)', 'h(1).LineWidth', 'set(h)', "set(h, 'LineWidth')", 'set(1, \'Name\', \'one\')', 'gcf().Name',
  'h(3) = plot(1:3);', 'numel(h)', 'isgraphics(h)', 'h(5) = gca;', 'class(h)', 'class(h(4))', 'isgraphics(h)', 'h(2) = [];', 'numel(h)', 'v = [h(1) gca gcf]', 'class(v)', "h(1) = 'a';", 'h(1) = 0.123;', 'h(1) = 1;', '[h {1}]', '[h 1]', '[h []]', 'cellfun(@isgraphics, {h(1), 1, gca})', 'arrayfun(@(x) isgraphics(x), h)', "arrayfun(@(x) x.Parent, gca)", "s = struct('line', gca);", 's.line.XLim', 's.line.XLim = [0 5];', 'xlim', 'm = {gca};', "m{1}.Title.String = 'in a cell';", 'gca().Title.String']);
session(['delete(5)', 'h = plot(1:3);', 'delete(h)', 'h', 'isgraphics(h)', 'h.Color', "set(h, 'Color', 'r')", "get(h, 'Color')", 'delete(h)', 'delete(gca)', 'gca().XLim', 'delete(gcf)', 'isempty(findobj)', 'f = figure(3);', 'close(f)', 'isgraphics(f)', 'close(f)', 'figure(f)', "delete('x')", 'delete(1, 2)', 'g = gobjects(2, 3)', 'size(g)', 'isgraphics(g)', 'g(1) = figure;', 'isgraphics(g)', 'g(1).Number', 'gobjects', 'gobjects(2)', 'gobjects(-1)', 'gobjects(1, 2, 3)']);
session(['a = subplot(1, 2, 1);', 'b = subplot(1, 2, 2);', 'plot(a, 1:3);', 'b == gca', 'title(a, \'left\')', 'a.Title.String', 'b.Title.String', 'xlim(a, [0 9])', 'xlim(a)', 'xlim(b)', "xlim(a, 'mode')", 'hold(a, \'on\')', 'ishold(a)', 'ishold(b)', 'grid(a, \'on\')', 'a.XGrid', 'axis(a, \'ij\')', 'a.YDir', 'axes(a)', 'a == gca', 'subplot(b)', 'b == gca', 'cla(a)', 'a.Children', 'cla(a, \'reset\')', 'a.XLim', 'colorbar(a)', 'view(a, 3)',
  'legend(a)', 'plot(b, 1:3, \'k\')', 'colormap(a, hot)', 'size(colormap(a))', 'yline(a, 3)', 'text(a, 1, 2, \'x\')', 'scatter(a, 1:3, 1:3)', 'plot(5, a)', 'plot(gcf, 1:3)', 'polarplot(a, 1, 2)', 'plot([a b], 1:3)', 'delete(a)', 'plot(a, 1:3)', 'xlim(a)', 'axes(a)', 'cla(b)', 'figure(gcf)', 'clf(gcf)', 'isgraphics(b)', 'axes(gcf)', 'axes(1, 2)', 'cla(1)', 'cla nothing', 'ishold(3)', 'xlim(gcf)', "xlim(a, 'x')"]);
session(['plot(1:3, \'DisplayName\', \'one\'); hold on', "plot(1:3, 'DisplayName', 'one');", 'hold on', 'b = plot(3:-1:1);', "c = plot([2 2 2], 'Tag', 'flat');", "legend([b c], 'second', 'third')", 'l = legend;', 'l.String', "l.String = {'x', 'y'};", 'l.String', 'b.DisplayName', "legend(b, 'only')", 'l.String', 'plot(1:2);', 'l.String', "legend('off')", 'isgraphics(l)', 'legend show', "legend(gca, 'first')", "legend(gca, b, 'q')", 'legend(gcf, \'a\')', "legend(title('x'), 'a')",
  "findobj('Tag', 'flat') == c", "findobj(gcf, 'Type', 'line')", "findobj(gca, 'LineWidth', 0.5)", "findobj('Type', 'axes')", "findobj('Nothing', 1)", "findobj(gca, 'flat')", "findobj('-property', 'YData')", "findobj('Type')", 'findobj(3, 4)', "findobj([b c], 'Tag', '')", "findobj(gcf, 'Visible', 'on')", "b.Visible = 'off';", "findobj(gcf, 'Visible', 'off') == b", 'b.Visible', "b.Visible == 'off'", "b.Visible == 'x'", 'if b.Visible, disp(1), else, disp(2), end', 'v = b.Visible;', 'class(v)', '~v', 'char(v)', 'string(v)', "strcmp(v, 'off')", "isequal(v, 'off')", 'isequal(v, false)', 'v + 1', "[v 'x']", '[v v]', '{v}']);
session(['t = title(\'one\');', 'title(\'two\');', 't.String', 't.FontSize = 20;', "title('three', 'Color', 'r')", 't.FontSize', 't.Color', 't.Parent == gca', "x = xlabel('x', 'FontWeight', 'bold');", 'x.FontWeight', 'delete(x)', 'gca().XLabel.String', 'isgraphics(x)', 's = sgtitle(\'top\');', 's.String', 'sgtitle(\'again\');', 'isgraphics(s)', "set([title('q') xlabel('w')], 'String', 'both')", 'gca().Title.String', 'gca().XLabel.String', 'plot(1:3)', 'isgraphics(t)', 'yyaxis right', "r = ylabel('right');", 'yyaxis left', "ylabel('left');", 'r.String', 'gca().YLabel.String', 'yyaxis right', 'gca().YLabel == r', 'plot(1:4)', 'numel(gca().Children)', 'yyaxis left', 'numel(gca().Children)']);
session(['plot(1:3)', 'close(gcf)', 'n = close(figure)', 'c = close(\'all\')', 'h = hold', "h = grid('on')", "h = pie([1 2])", 'h = contour([1 2; 3 4])', 'h = boxplot([1 2 3])', 'h = disp(1)', '[a, b] = plot(1:3)', '[a, b] = gca', 'gca(1)', 'get', 'set(1)', 'get(gca, 5)', "get(gca, 'Nothing')", "get([gca gcf], 'Type')", 'get([gca gcf])', "set(gca, 'XLim')", "set(gca, 'Type', 'x')", "set(gca, 'Children', [])", "set(1.5, 'x', 1)", "set('a', 'x', 1)", 'set({1}, 2, 3)', 'gca = 5', 'gca', 'clear gca', 'class(gca)', 'f = @() gca;', 'class(f())', 'g = @plot;', 'k = g(1:3);', 'class(k)', 'cellfun(@plot, {1:3, 1:4})', 'cellfun(@(x) plot(x), {1:3, 1:4}, \'UniformOutput\', false)', 'arrayfun(@(k) set(gca, \'XLim\', [0 k]), 1:3)', 'xlim', "eval('q = plot(1:3);')", 'class(q)', "eval('set(q, ''Color'', ''r'')')", 'q.Color']);
session(["m = colormap('hot');", 'size(m)', 'm(1, :)', "a = gca;", 'a.Colormap(end, :)', 'gcf().Colormap(1, :)', "colormap(a, 'gray');", 'a.Colormap(2, :)', 'colormap default', 'size(a.Colormap)', 'a.Position', 'gcf().Position', 'gcf().Position = [1 2 3 4];', 'gcf().Color', "set(gcf, 'Color', 'w', 'Units', 'pix')", 'gcf().Color', 'gcf().Units', "figure('Name', 'mine', 'NumberTitle', 'off')", 'gcf().Name', "figure('Nothing', 1)", "figure(1, 'Name', 'x')", 'gcf().CurrentAxes', 'plot(1:3);', 'gcf().CurrentAxes == gca', 'set(gcf, \'CurrentAxes\', gca)', 'set(gcf, \'CurrentAxes\', 1)']);

// What a figure holds, and the order in which findobj gives it: level by level, each axes after its legend and its color bar.
const TREE = ["get(get(gcf, 'Children'), 'Type')", "get(findobj(gcf), 'Type')", "get(findobj, 'Type')", "get(findobj(gca), 'Type')", 'isempty(gca().Legend)', 'isempty(gca().Colorbar)'];
for (const first of ["plot(1:3); legend('a'); colorbar", "plot(1:3); colorbar; legend('a')", "plot(1:3); legend('a'); colorbar; legend('b')", "plot(1:3); legend('a'); colorbar; legend off; legend('b')", "sgtitle('a'); subplot(1, 2, 1); plot(1:3)",
  "subplot(1, 2, 1); plot(1:3); sgtitle('a'); subplot(1, 2, 2); plot([1 2; 3 4]); legend('b'); colorbar", "plot(1:3); sgtitle('a'); colorbar; sgtitle('b')", "polarplot(1:3); legend('a')", 'figure(1); plot(1:3); figure(2); bar(1:3); figure(1)', "plot(1:3); legend; cla; hold on; plot(1:4)",
  "a = subplot(1, 3, 1); b = subplot(1, 3, 2); c = subplot(1, 3, 3); set([a b c], {'Tag'}, {'A'; 'B'; 'C'}); legend(a, 'x'); colorbar(b); axes(a); get(findobj(gcf), 'Tag'); sgtitle('s'); axes(b); delete(b); gca == a; subplot(c); delete(c); gca == a"]) session([...first.split('; ').map((s) => s + ';'), ...TREE]);
session(["l = legend(plot(1:3), 'a');", 'c = colorbar;', 'a = gca;', 'a.Legend == l', 'a.Colorbar == c', "a.Legend.String = {'z'};", 'l.String', 'a.Legend = 5;', 'legend off', 'a.Legend', "x = findobj([a a]);", "get(x, 'Type')", "get(findobj([a; gcf]), 'Type')", "get(findobj([a gcf], 'flat'), 'Type')", "findobj(gcf, 'Type', 'colorbar') == c", 'delete(c)', 'a.Colorbar', "figure(7, 'Name', 'q')", "figure(gcf, 'Name', 'q')", "figure(7, 'q')", "get(1, 'Legend')", 'a.Color', "isprop(a, 'Legend')"]);

// Sessions at random, with a few objects in variables.
const VARS = ['h', 'g', 'a', 'b', 't'];
const HOLDS = ['hold on', 'hold on', 'hold off', 'subplot(2, 1, 1);', 'subplot(2, 1, 2);', 'figure', 'figure(1)', 'clf', 'cla', "cla('reset')", 'close', 'close all', 'yyaxis right', 'yyaxis left', 'legend show', "legend('p', 'q')", 'legend off', 'colorbar', 'grid', 'grid on', 'axis ij', 'axis off', "title('z')", 'xlim([0 4])', 'xlim auto', 'plot(1:3)', 'bar([3 2 1])', 'imagesc(magic(3))', "sgtitle('over')"];
const target = () => pick([...VARS, ...VARS, ...VARS, 'gca', 'gcf']);
const anything = () => pick([
  () => pick(VARS) + ' = ' + pick(EVERY) + ';', () => pick(VARS) + ' = ' + pick(EVERY) + ';', () => pick(HOLDS), () => pick(HOLDS),
  () => { const [name, list] = pick(Object.entries(FIT)); return 'set(' + target() + ", '" + name + "', " + pick(list) + ')'; },
  () => { const [name, list] = pick(Object.entries(FIT)); return pick(VARS) + '(1).' + name + ' = ' + pick(list) + ';'; },
  () => pick(VARS) + '(1).' + pick(NAMES), () => target() + '.' + pick(['Type', 'Parent', 'Children', 'Visible', 'Tag', 'XLim', 'YLim']), () => 'isgraphics(' + pick(VARS) + ')', () => 'delete(' + target() + ')',
  () => 'numel(findobj(' + pick(["'Type', 'line'", "'Type', 'axes'", "'Visible', 'on'", 'gcf', 'gca', "gcf, 'Tag', 'mine'"]) + '))', () => pick(TREE), () => 'numel(gca().Children)', () => 'plot(' + pick(VARS) + ', 1:3);', () => 'axes(' + pick(VARS) + ')', () => 'cla(' + pick(VARS) + ')',
  () => 'legend(' + pick(VARS) + ", 'named')", () => 'l = legend;', () => 'l.String', () => pick(VARS) + ' == ' + target(), () => pick(['axis', 'xlim', 'ylim', 'clim', 'xticks']), () => 'xlim(' + pick(VARS) + ')', () => 'k = [' + pick(VARS) + '(1) ' + pick(VARS) + '(1)];',
])();
for (let i = 0; i < 4000; i++) session(['h = plot(1:3);', 'a = gca;', ...Array.from({ length: int(5, 18) }, anything)]);
