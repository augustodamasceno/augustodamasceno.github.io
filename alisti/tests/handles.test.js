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
  patch: ["fill([0 1 1], [0 0 1], 'r')", 'patch([0 2 1], [0 0 3], [1 2 3])', "fill([0 1 1], [0 0 1], [0.5 0.2 0.1], 1:3, [1 3 2], 'b')"], surface: ['surf([1 2 3; 2 4 6])', 'mesh([1 1; 1 2])', "surf([1 2; 3 4], 'FaceAlpha', 0.5, 'EdgeColor', 'none')"], image: ['imagesc([1 2; 3 4])', 'imagesc([10 20], [5 9], [1 2 3; 4 5 6])'], quiver: ['quiver([1 2], [1 2], [1 0], [0 1])'],
  contour: ['contour([1 5 2; 4 1 3; 2 2 9])', "contour(1:3, [2 4 7], [1 5 2; 4 1 3; 2 NaN 9], 3, '--r')", 'contourf([1 5 2; 4 1 3; 2 2 9], 4)'], pie: ['pie([1 2 3])', "pie([3 5 2], [0 1 0], {'a', 'b', 'c'})"],
  constantline: ['xline(3)', "yline([2 5], '--r', 'top')"], text: ["text(1, 2, 'here')", "text([1 2], [3 4], {'a', 'b'})"], label: ["title('T')", "xlabel({'two', 'lines'})", "ylabel('y')", "sgtitle('over')"], parts: ['colorbar', "legend('one')"], axes: ['gca', 'subplot(2, 2, 3)', 'axes', "axes('FontSize', 14, 'Box', 'on')"], figure: ['gcf', 'figure', 'figure(4)', 'clf'],
};
const NAMES = ['Type', 'Tag', 'UserData', 'Parent', 'Children', 'Visible', 'DisplayName', 'SeriesIndex', 'Color', 'LineStyle', 'LineWidth', 'Marker', 'MarkerSize', 'MarkerFaceColor', 'MarkerEdgeColor', 'XData', 'YData', 'ZData', 'XDataMode', 'ThetaData', 'RData', 'FaceColor', 'BaseValue', 'BarWidth', 'BarLayout', 'Horizontal',
  'XEndPoints', 'YEndPoints', 'YNegativeDelta', 'YPositiveDelta', 'XNegativeDelta', 'XPositiveDelta', 'LData', 'UData', 'VData', 'XRange', 'Values', 'BinCounts', 'BinEdges', 'NumBins', 'BinWidth', 'BinLimits', 'DisplayStyle', 'Orientation', 'Normalization', 'SizeData', 'CData', 'Fill', 'CDataMapping', 'InterceptAxis', 'Value', 'Label',
  'String', 'FontSize', 'FontWeight', 'HorizontalAlignment', 'Position', 'Limits', 'XLim', 'YLim', 'ZLim', 'CLim', 'RLim', 'ThetaLim', 'XLimMode', 'YLimMode', 'CLimMode', 'XTick', 'YTick', 'XTickLabel', 'YTickLabel', 'XTickMode', 'XTickLabelMode', 'XScale', 'YScale', 'ZScale', 'XDir', 'YDir', 'XGrid', 'YGrid', 'ZGrid', 'Title', 'XLabel', 'YLabel', 'ZLabel', 'NextPlot',
  'View', 'Colormap', 'Number', 'Name', 'CurrentAxes', 'NumberTitle', 'Units', 'EdgeColor', 'FaceAlpha', 'EdgeAlpha', 'MarkerFaceAlpha', 'MarkerEdgeAlpha', 'CapSize', 'Location', 'Box', 'XMinorGrid', 'YMinorGrid', 'ZMinorGrid', 'RMinorGrid', 'ThetaMinorGrid', 'LevelList', 'LineColor', 'ShowText', 'ContourMatrix'];
// A value for each kind of property, good and bad.
const TEXTS = ["'on'", "'off'", "'none'", "'auto'", "'flat'", "'manual'", "'log'", "'linear'", "'reverse'", "'normal'", "'bold'", "'add'", "'replace'", "'--'", "':'", "'-.'", "'o'", "'square'", "'d'", "'pent'", "'r'", "'green'", "'#80f'", "'#00ff7f'", "'left'", "'right'", "'cen'", "'x'", '"text"', "''", "{'a', 'b'}", "'inches'", "'interp'", "'northwest'", "'horizontal'"];
const NUMBERS = ['1', '0', '2.5', '-1', 'NaN', 'Inf', '[]', '[0 1]', '[1 5]', '[2 1]', '[-Inf 4]', '[1 2 3]', '[0.1 0.5 0.9]', '[1 0 0]', '[1 2 3 4]', '[1; 2; 3]', '0.5', '0.25', '[1 2; 3 4]', '[5 6 7; 8 9 1]', 'true', 'false', 'single(2)', 'int8([1 2 3])', 'uint8([255 0 128])', '1i', '@sin', 'struct', 'gca', 'gcf', '{1, 2}', '1:5', '[30 60]'];

const EVERY = Object.values(PLOTS).flat();
// The object goes to a variable. contour gives it as the second output.
const into = (v, p) => (p.startsWith('contour') ? `[C, ${v}] = ${p};` : `${v} = ${p};`);
for (const p of EVERY) {
  const alone = p === 'colorbar' || p === "legend('one')";
  const first = alone ? ['plot(1:3);', 'h = ' + p + ';'] : [into('h', p)];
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
  EdgeColor: ["'r'", "'none'", "'flat'", '[0.1 0.2 0.3]'], FaceAlpha: ['0.5', '0'], EdgeAlpha: ['0.25'], MarkerFaceAlpha: ['0.5'], CapSize: ['0', '12'], Location: ["'best'", "'southeastoutside'"], Orientation: ["'horizontal'"], Box: ["'on'"], XMinorGrid: ["'on'"], YMinorGrid: ['true'],
  LevelList: ['[2 4]', '3', '[]'], LineColor: ["'k'", "'flat'", "'none'", '[0.2 0.3 0.4]'], ShowText: ["'on'", 'true'],
};
for (const p of EVERY) for (const [name, list] of Object.entries(FIT)) for (const v of list) {
  if (random() < 0.4) continue;
  const first = p === 'colorbar' || p.startsWith('legend') ? ['plot(1:3);'] : [];
  session([...first, into('h', p), 'set(h(1), \'' + name + '\', ' + v + ')', 'h(1).' + name, 'axis', pick(['get(gca, \'YLim\')', 'clim', 'xticks', 'gca().XTickLabel', 'h', 'findobj(h(1))']), 'plot(1:4);', 'isgraphics(h)']);
}

// The outputs of contour, the options of its lines, and clabel.
session(['Z = [1 5 2; 4 1 3; 2 2 9];', 'C = contour(Z)', '[C, h] = contour(Z);', 'C', 'h', 'size(h)', 'class(h)', 'isequal(h.ContourMatrix, C)', '[C, h] = contour(Z, [3 3])', '[a, b, c] = contour(Z)', 'C = contour([])', '[C, h] = contour([])', 'C = contour(ones(3))', '[C, h] = contourf(ones(3));', 'h.LevelList',
  'contour(Z);', 'ans', 'contour(Z)', 'x = {contour(Z, 1)}', 'contour(Z, 1) + 1', 'clabel(C, h)', '[C, h] = contour(Z, 2);', 'h.ShowText', 'clabel(C, h)', 'h.ShowText', "h.ShowText = 'off';", 'h.ShowText', 'r = clabel(C, h)', 'clabel(h)', 'clabel(h, C)', 'clabel(C, gca)', 'clabel', "clabel('a', h)", 'clabel(5, h);', "clabel(C, h, 'FontSize', 8)", 'clabel(C, [h h])', 'delete(h)', 'clabel(C, h)', 'h.LevelList']);
session(['Z = [1 5 2; 4 1 3; 2 2 9];', "[C, h] = contour(Z, 'r');", 'h.LineColor', "[C, h] = contour(Z, '--');", 'h.LineStyle', 'h.LineColor', "[C, h] = contour(Z, 3, ':g');", 'h', "[~, h] = contourf(Z, 'LineStyle', 'none', 'ShowText', 'on');", 'h', "[~, h] = contour(1:3, 1:3, Z, [2 4], '-.k', 'LineWidth', 2);", 'h', "contour(Z, 'o')", "contour(Z, 'foo')", "contour(Z, 3, 'r', 'b')",
  "contour(Z, 'LevelList', [2 3 4])", 'gca().Children.LevelList', 'clim', "contour(Z, 'LevelList', [4 3 2])", 'contour(Z, 1, 2, 3)', "contour(1:3, 1:3, Z, 2, 'r')", "contour(1:3, 1:3, Z, 2, 5)", "contour(1:3, 1:3, Z, 2, 5, 'r')", "h = gca().Children;", 'h.LevelList = [3 5];', 'clim', 'h.ContourMatrix', 'h.LevelList = [];', 'h.ContourMatrix', 'clim', 'h.LevelList = 1:101;', 'h.LevelList = [1 1];', 'h.LevelList = [1 NaN];', 'h.LevelList = [1; 2];', 'h.LevelList',
  'subplot(1, 2, 1);', 'a = gca;', 'subplot(1, 2, 2);', '[C, h] = contour(a, Z);', 'h.Parent == a', "set(h, 'LineColor', [0.2 0.4 0.6])", 'h.LineColor', "h.LineColor = 'flat';", 'h.LineColor', "h.LineColor = 'auto';"]);
// pie gives a slice and its text in turn.
session(['h = pie([1 2 3]);', 'h', "get(h, 'Type')", 'h(2).String', 'h(2).Position', 'h(2).HorizontalAlignment', "h(2).String = 'a sixth';", "set(h(2:2:end), 'FontSize', 14, 'Color', 'r')", 'h(4)', "h(1).FaceColor = 'r';", 'h(1).FaceColor', 'h(3).FaceColor', 'h(1).XData', 'h(1).EdgeColor', "set(h(1:2:end), 'EdgeColor', 'w', 'LineWidth', 2)", 'h(1)', 'h(2).Position = [0 1.5];', 'h(2).Position',
  'numel(gca().Children)', 'delete(h(2))', 'numel(gca().Children)', 'delete(h(1))', 'numel(gca().Children)', "legend('a', 'b')", 'h = pie([1 2 3], [0 1 0]);', 'h(4).Position', 'h(3)', "h = pie([1 2], {'x', 'y'});", 'h(2).String', "h = pie(1);", 'size(h)', 'h = pie([1 0 3]);', 'size(h)', 'h(4).String', "text(0, 0, 'mid')", 'numel(gca().Children)', "findobj(gca, 'Type', 'text')", 'hold on', 'plot(1:3)', 'pie([1 2])', 'a = gca;', 'h = pie(a, [1 1]);', 'h(1).Parent == a']);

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
session(["plot(1:3)", "legend('off', 'Location', 'best')", "legend('a')", "legend('off', 'FontSize', 9)", "l = legend('off', 'Location', 'best')", "colorbar('off', 'Tag', 'c')", 'gca().Children', 'gcf().Children']);
session(['plot(1:3)', 'close(gcf)', 'n = close(figure)', 'c = close(\'all\')', 'h = hold', "h = grid('on')", "h = pie([1 2])", 'h = contour([1 2; 3 4])', 'h = boxplot([1 2 3])', 'h = disp(1)', '[a, b] = plot(1:3)', '[a, b] = gca', 'gca(1)', 'get', 'set(1)', 'get(gca, 5)', "get(gca, 'Nothing')", "get([gca gcf], 'Type')", 'get([gca gcf])', "set(gca, 'XLim')", "set(gca, 'Type', 'x')", "set(gca, 'Children', [])", "set(1.5, 'x', 1)", "set('a', 'x', 1)", 'set({1}, 2, 3)', 'gca = 5', 'gca', 'clear gca', 'class(gca)', 'f = @() gca;', 'class(f())', 'g = @plot;', 'k = g(1:3);', 'class(k)', 'cellfun(@plot, {1:3, 1:4})', 'cellfun(@(x) plot(x), {1:3, 1:4}, \'UniformOutput\', false)', 'arrayfun(@(k) set(gca, \'XLim\', [0 k]), 1:3)', 'xlim', "eval('q = plot(1:3);')", 'class(q)', "eval('set(q, ''Color'', ''r'')')", 'q.Color']);
session(["m = colormap('hot');", 'size(m)', 'm(1, :)', "a = gca;", 'a.Colormap(end, :)', 'gcf().Colormap(1, :)', "colormap(a, 'gray');", 'a.Colormap(2, :)', 'colormap default', 'size(a.Colormap)', 'a.Position', 'gcf().Position', 'gcf().Position = [1 2 3 4];', 'gcf().Color', "set(gcf, 'Color', 'w', 'Units', 'pix')", 'gcf().Color', 'gcf().Units', "figure('Name', 'mine', 'NumberTitle', 'off')", 'gcf().Name', "figure('Nothing', 1)", "figure(1, 'Name', 'x')", 'gcf().CurrentAxes', 'plot(1:3);', 'gcf().CurrentAxes == gca', 'set(gcf, \'CurrentAxes\', gca)', 'set(gcf, \'CurrentAxes\', 1)']);

// The look of the shapes, of the axes and of the legend, and the axes with the same limits.
session(["h = bar([1 2; 3 4], 'FaceColor', 'none', 'EdgeColor', 'g', 'LineWidth', 2);", 'h(1).FaceColor', 'h(2).EdgeColor', "h = bar(1:3, 'FaceColor', [0.5 0.2 0.1]);", 'h.FaceColor', 'h.EdgeColor', "h = area([1 2; 3 4], 1);", 'h(1).BaseValue', 'h(2).BaseValue', 'h(1).EdgeColor', "h = histogram([1 2 2 3], 'FaceAlpha', 1, 'EdgeColor', 'none');", 'h.FaceAlpha', "h = histogram([1 2 2 3], 'FaceColor', 'none');", 'h.EdgeColor', "h = plot(1:3, 'Color', [0.5 0.2 0.1], 'Color', 'r');", 'h.Color', "h = plot(1:3, 'Color', 'r', 'Color', [0.5 0.2 0.1]);", 'h.Color',
  "h = scatter(1:3, 1:3, [], [0.5 0.2 0.1]);", 'h.CData', "t = title('a', 'Color', [0.5 0.2 0.1]);", 't.Color', "title('b', 'Color', 'g');", 't.Color', "t = text(1, 1, 'a', 'Color', [0.5 0.2 0.1]);", 't.Color', "h = patch([0 1 1], [0 0 1], [0.5 0.2 0.1]);", 'h.FaceColor', "h = bar(1:3, 'EdgeColor', 'interp');", "h = errorbar(1:3, 1:3, [1 1 1], 'CapSize', 10);", 'h.CapSize']);
for (const name of ['surf', 'mesh']) session(["h = " + name + "([1 2 3; 2 4 6]);", ...['flat', 'interp', 'faceted', 'flat'].flatMap((how, k) => ['shading ' + how, 'h.FaceColor', 'h.EdgeColor', ...(k ? [] : ["h.EdgeColor = 'r';", "h.FaceColor = [0 0.5 1];", 'h.EdgeColor'])]), "h.FaceColor = 'none';", "h.EdgeColor = 'interp';", 'shading interp', 'h.FaceColor', 'h.EdgeColor', 'h']);
session(["h = fill([0 1 1], [0 0 1], 'r', [2 3 3], [0 0 1], [0 0.5 1], 'FaceAlpha', 0.5);", 'size(h)', 'h(2).FaceColor', 'h(1).FaceAlpha', "fill([0 1 1], [0 0 1], 'r', [2 3 3], [0 0 1])", "fill([0 1 1], [0 0 1], 'r', [2 3 3], [0 0], 'g')", "fill([0 1 1], [0 0 1], 'r', [2 3 3], [0 0 1], 'q')", 'fill([0 1 1], [0 0 1])', "h = fill([0 1 1], [0 0 1], 'k', 'LineStyle', 'none');", 'h.LineStyle', 'h.EdgeColor']);
session(["plot(1:3); t = title('a', 'FontSize', 20); x = xlabel('x');", 'a = gca;', 'a.FontSize', 'a.FontSize = 14;', 't.FontSize', 'x.FontSize', "y = ylabel('y');", 'y.FontSize', "l = legend('one');", 'l.FontSize', 'a.FontSize = 20;', 'l.FontSize', 'l.FontSize = 8;', 'a.FontSize = 10;', 'l.FontSize', "legend('off');", 'l = legend;', 'l.FontSize', "a.FontWeight = 'bold';", 'x.FontWeight', 't.FontWeight', "z = zlabel('z');", 'z.FontWeight', 'yyaxis right', "r = ylabel('r');", 'r.FontSize', 'r.FontWeight', 'plot(1:3);', 'gca().YLabel.FontSize', 'cla reset', 'a.FontSize', 'gca().XLabel.FontSize', "a = subplot(1, 2, 1, 'FontSize', 12);", 'a.FontSize', "a = axes('FontSize', 14)", "clf; a = axes('FontSize', 14, 'Box', 'on')", 'a.Box', 'a.FontSize', "axes('FontSize')", "clf; axes('Nothing', 1)", "axes('FontSize', 'x')", 'axes(1, 2)']);
session(["plot([1 2; 3 4]); l = legend('a', 'b', 'Location', 'northwest', 'Orientation', 'horizontal', 'FontSize', 12)", 'l.Location', 'l.Orientation', 'l.FontSize', "legend('c', 'd');", 'l.String', "legend('Location', 'best');", 'l.String', 'gca().Legend.Location', "legend('a', 'Location')", "legend('a', 'Location', 'here')", "legend('a', 'Orientation', 'up')", "legend('a', 'Tag', 'q')", 'gca().Legend.String', "legend({'a', 'b'}, 'Location', 'southoutside');", 'gca().Legend.Location', "legend('a', 'FontSize', 12, 'Location', 'best')"]);
session(['plot(1:3);', 'a = gca;', 'grid minor', '[a.XMinorGrid a.YMinorGrid a.ZMinorGrid a.XGrid]', 'grid', '[a.XMinorGrid a.XGrid]', 'grid off', '[a.XMinorGrid a.XGrid]', "a.XMinorGrid = 'on';", 'grid minor', '[a.XMinorGrid a.YMinorGrid]', "grid('MINOR')", 'grid on', '[a.XMinorGrid a.YMinorGrid a.XGrid]', "grid(a, 'minor')", '[a.XMinorGrid a.YMinorGrid a.XGrid]', 'plot(1:3);', 'grid major', 'box', 'gca().Box', 'box off', 'gca().Box', 'BOX = 3;', "box('ON')", 'gca().Box', "box(gca, 'off')", 'gca().Box', 'box maybe', 'box = 2;', 'box', 'box + 1', 'clear box', 'polarplot(1:3);', 'grid minor', 'a = gca;', '[a.RMinorGrid a.ThetaMinorGrid]', "a.RMinorGrid = 'off';", '[a.RMinorGrid a.ThetaMinorGrid]', 'a.XMinorGrid']);
session(['a = subplot(1, 3, 1); plot(1:3);', 'b = subplot(1, 3, 2); plot(4:9);', 'c = subplot(1, 3, 3); plot([-1 2]);', "linkaxes([a b], 'x')", 'xlim(a)', 'xlim(b)', "xlim(a, 'mode')", 'ylim(a)', 'xlim(c)', 'xlim(a, [0 20])', 'xlim(b)', "linkaxes([b c], 'X')", 'xlim(a)', 'plot(c, 1:40);', 'xlim(a)', 'xlim(b)', 'h = plot(a, 1:3);', 'h.XData = [1 2 90];', 'xlim(b)', 'xlim(c)', 'axis(b, [1 2 3 4])', 'xlim(c)', 'ylim(c)', "linkaxes([a b c], 'off')", 'xlim(a, [0 1])', 'xlim(b)', 'linkaxes([a b c])', 'ylim(a)', 'ylim(b)', 'ylim(c)', "ylim(c, [-7 7])", 'ylim(a)', "a.YLim = [0 3];", 'ylim(c)', "cla(a, 'reset')", 'ylim(b)', 'delete(c)', 'xlim(a, [3 4])', 'xlim(b)',
  'linkaxes', "linkaxes({a, b})", 'linkaxes(3)', "linkaxes([a b], 'z')", "linkaxes([a b], 1)", 'linkaxes([a gcf])', 'linkaxes([a c])', 'x = linkaxes([a b])', 'linkaxes(a);', 'polarplot(1:3);', 'linkaxes(gca)', 'linkaxes = 3', 'linkaxes', "linkaxes(a, b, 'x')"]);
session(['a = subplot(2, 1, 1); plot(1:3); yyaxis right; plot([10 30]);', 'b = subplot(2, 1, 2); plot(5:9);', "linkaxes([a b], 'y')", 'ylim(a)', 'ylim(b)', 'yyaxis(a, \'left\')', 'ylim(a)', 'ylim(b)', 'ylim(b, [0 50])', 'ylim(a)', 'figure', 'c = gca;', 'plot(1:100);', "linkaxes([a c], 'x')", 'xlim(b)', 'xlim(a)', 'xlim(c)', 'xlim(c, [2 3])', 'xlim(a)', 'close', 'xlim(a, [7 8])', 'loglog(b, [1 10 100]);', 'xlim(b)', 'xlim(a)']);
session(["b = xline(3, '--');", "b.Color = 'r';", 'b.LineStyle', 'b.LineWidth = 2;', 'b.Color', "b.LineStyle = ':';", 'b.Color', 'b', "b = yline(3);", "set(b, 'Color', [0.5 0.2 0.1])", 'b.LineStyle', 'b.Color']);
session(['a = gca; plot(1:3); figure; b = gca; plot(1:9);', 'linkaxes([a b]);', 'plot(1:5);', 'xlim([0 77]);', 'xlim(a)', 'xlim(b)', 'plot(a, 1:200);', 'xlim(b)', 'polarplot(1:3);', 'plot(1:7);', 'xlim(a)', 'xlim(b)']);

// What a figure holds, and the order in which findobj gives it: level by level, each axes after its legend and its color bar.
const TREE = ["get(get(gcf, 'Children'), 'Type')", "get(findobj(gcf), 'Type')", "get(findobj, 'Type')", "get(findobj(gca), 'Type')", 'isempty(gca().Legend)', 'isempty(gca().Colorbar)'];
for (const first of ["plot(1:3); legend('a'); colorbar", "plot(1:3); colorbar; legend('a')", "plot(1:3); legend('a'); colorbar; legend('b')", "plot(1:3); legend('a'); colorbar; legend off; legend('b')", "sgtitle('a'); subplot(1, 2, 1); plot(1:3)",
  "subplot(1, 2, 1); plot(1:3); sgtitle('a'); subplot(1, 2, 2); plot([1 2; 3 4]); legend('b'); colorbar", "plot(1:3); sgtitle('a'); colorbar; sgtitle('b')", "polarplot(1:3); legend('a')", 'figure(1); plot(1:3); figure(2); bar(1:3); figure(1)', "plot(1:3); legend; cla; hold on; plot(1:4)",
  "a = subplot(1, 3, 1); b = subplot(1, 3, 2); c = subplot(1, 3, 3); set([a b c], {'Tag'}, {'A'; 'B'; 'C'}); legend(a, 'x'); colorbar(b); axes(a); get(findobj(gcf), 'Tag'); sgtitle('s'); axes(b); delete(b); gca == a; subplot(c); delete(c); gca == a"]) session([...first.split('; ').map((s) => s + ';'), ...TREE]);
session(["l = legend(plot(1:3), 'a');", 'c = colorbar;', 'a = gca;', 'a.Legend == l', 'a.Colorbar == c', "a.Legend.String = {'z'};", 'l.String', 'a.Legend = 5;', 'legend off', 'a.Legend', "x = findobj([a a]);", "get(x, 'Type')", "get(findobj([a; gcf]), 'Type')", "get(findobj([a gcf], 'flat'), 'Type')", "findobj(gcf, 'Type', 'colorbar') == c", 'delete(c)', 'a.Colorbar', "figure(7, 'Name', 'q')", "figure(gcf, 'Name', 'q')", "figure(7, 'q')", "get(1, 'Legend')", 'a.Color', "isprop(a, 'Legend')"]);

// Sessions at random, with a few objects in variables.
const VARS = ['h', 'g', 'a', 'b', 't'];
const HOLDS = ['linkaxes([h(1) a(1)])', "linkaxes(findobj('Type', 'axes'))", "linkaxes(findobj('Type', 'axes'), 'x')", "linkaxes(gca, 'off')", 'grid minor', 'box on', 'box', 'shading flat', 'shading interp', 'xlim([-1 6])', 'ylim([0 20])', 'hold on', 'hold on', 'hold off', 'subplot(2, 1, 1);', 'subplot(2, 1, 2);', 'figure', 'figure(1)', 'clf', 'cla', "cla('reset')", 'close', 'close all', 'yyaxis right', 'yyaxis left', 'legend show', "legend('p', 'q')", 'legend off', 'colorbar', 'grid', 'grid on', 'axis ij', 'axis off', "title('z')", 'xlim([0 4])', 'xlim auto', 'plot(1:3)', 'bar([3 2 1])', 'imagesc(magic(3))', "sgtitle('over')"];
const target = () => pick([...VARS, ...VARS, ...VARS, 'gca', 'gcf']);
const anything = () => pick([
  () => into(pick(VARS), pick(EVERY)), () => into(pick(VARS), pick(EVERY)), () => pick(HOLDS), () => pick(HOLDS),
  () => { const [name, list] = pick(Object.entries(FIT)); return 'set(' + target() + ", '" + name + "', " + pick(list) + ')'; },
  () => { const [name, list] = pick(Object.entries(FIT)); return pick(VARS) + '(1).' + name + ' = ' + pick(list) + ';'; },
  () => pick(VARS) + '(1).' + pick(NAMES), () => target() + '.' + pick(['Type', 'Parent', 'Children', 'Visible', 'Tag', 'XLim', 'YLim']), () => 'isgraphics(' + pick(VARS) + ')', () => 'delete(' + target() + ')',
  () => 'numel(findobj(' + pick(["'Type', 'line'", "'Type', 'axes'", "'Visible', 'on'", 'gcf', 'gca', "gcf, 'Tag', 'mine'"]) + '))', () => pick(TREE), () => 'numel(gca().Children)', () => 'plot(' + pick(VARS) + ', 1:3);', () => 'axes(' + pick(VARS) + ')', () => 'cla(' + pick(VARS) + ')',
  () => 'legend(' + pick(VARS) + ", 'named')", () => 'l = legend;', () => 'l.String', () => pick(VARS) + ' == ' + target(), () => pick(['axis', 'xlim', 'ylim', 'clim', 'xticks']), () => 'xlim(' + pick(VARS) + ')', () => 'k = [' + pick(VARS) + '(1) ' + pick(VARS) + '(1)];',
])();
for (let i = 0; i < 4000; i++) session(['h = plot(1:3);', 'a = gca;', ...Array.from({ length: int(5, 18) }, anything)]);
