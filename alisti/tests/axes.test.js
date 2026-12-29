/*
  Alisti Engine Tests

  Copyright (c) 2026, Augusto Damasceno.
  All rights reserved.

  SPDX-License-Identifier: BSD-2-Clause
*/

/* Battery for alisti/src/axes.js: the ends and the ticks of an axis, and the figures that r = xlim and the others read.
 * Output: axes.json. Checked by test_axes.py. */
const { evaluate, figures } = Alisti.engine;
const { create } = Alisti.workspace;
const AX = Alisti.axes;
// Lines run one after the other in one workspace: what each gives. Then the figures go to a new workspace, as the page sends them to a
// new worker, and the same reads there must give the same.
const READS = ['axis', 'xlim', 'ylim', 'clim', 'xticks', 'yticks', 'ishold', 'xscale', 'yscale', "xlim('mode')", "ylim('mode')", "xticks('mode')", 'rlim', 'thetalim'];
const session = (lines) => record('session', lines, () => {
  const ws = create();
  const outs = lines.map((text) => attempt(() => encodeStatement(text, evaluate(text, ws))));
  const F = figures(ws);
  const other = create();
  figures(other).sync({ order: [...F.order], current: F.current, list: structuredClone([...F.figs.values()].map(({ n, again, ...whole }) => ({ n, again, whole }))) });
  const read = (w) => READS.filter((text) => !ws.has(text.split('(')[0])).map((text) => attempt(() => encodeStatement(text, evaluate(text, w))));
  return { outs, before: read(ws), after: read(other), figs: [...F.figs.values()].map((f) => [f.n, f.rows, f.cols, f.place, [...f.axes.keys()].sort((x, y) => x - y)]), current: F.current };
});
// The numbers of an axis: the ends asked, the most steps, and what axis gives.
const axis = (lo, hi, log, most, tight, plain) => record('axis', [enc(lo), enc(hi), log, most, tight, plain], () => { const a = AX.axis(lo, hi, log, most, tight, plain); return { lo: enc(a.lo), hi: enc(a.hi), step: enc(a.step), ticks: a.ticks.map(enc) }; });

const MAX = Number.MAX_VALUE;
for (const log of [false, true]) {
  for (const [lo, hi] of [[0, 1], [1, 10], [0, 10], [1, 3], [-1, 1], [0.1, 10], [2, 7], [5, 5], [0, 0], [-3, -3], [1, 1 + 2 ** -52], [1e15, 1e15 + 1], [-MAX, MAX], [0, MAX], [MAX, MAX], [5e-324, 1e-323], [0, 5e-324], [1e-300, 1e300],
    [1e-5, 1e-3], [3, 80], [0.02, 0.9], [99.5, 100.5], [NaN, 1], [0, Infinity], [3, 1], [1e-320, 1e-310], [1e300, MAX]]) for (const most of [2, 4, 10]) for (const tight of [false, true]) axis(lo, hi, log, most, tight, 9);
}
for (let i = 0; i < 4000; i++) {
  const log = random() < 0.35;
  const size = 10 ** int(-8, 8);
  const at = log ? 0 : pick([0, 0, 1, -1, 100, -0.5]) * size * pick([1, random()]);
  const [a, b] = [random(), random()].map((v) => (log ? size * 10 ** (v * pick([0.5, 1, 2, 6, 14])) : at + size * pick([v, v, Math.round(v * 10), Math.round(v * 100) / 10])));
  axis(Math.min(a, b), Math.max(a, b), log, pick([2, 3, 4, 5, 6, 7, 8, 9, 10]), random() < 0.3, pick([4, 9]));
}

// Each plot, then every read, with the statements that change the limits.
const PLOTS = ['plot(1:10)', 'plot([1 5 3], [2 8 4])', 'plot([])', 'plot(5, 5)', 'plot([NaN 2 3], [1 NaN 4])', 'semilogx([1 30 200], [1 2 3])', 'semilogy([1 2 3], [0.02 3 50])', 'loglog([0.3 50], [2 7000])', 'loglog([-1 0 5], [1 2 3])',
  'scatter([1 2 4], [3 1 2])', 'scatter([1 2 4], [3 1 2], 36, [5 7 9])', 'bar([3 1 4])', 'bar([1 2; 3 4; 5 6])', "bar([1 2; 3 4], 'stacked')", 'bar([1 2 3], [4 5 6], 0.3)', 'bar(5)', 'barh([3 1 4])', 'barh([1 2; 3 4])', 'histogram([1 2 2 3 3 3 4 8])', 'stem([3 1 4 1 5])', 'stem(2, 3)',
  'stem([1 2], [-1 -2])', 'stairs([3 1 4])', 'area([1 2; 3 4; 2 1])', 'errorbar([1 2 3], [4 5 4], [1 0.5 2])', "errorbar([1 2 3], [4 5 4], [1 0.5 2], 'horizontal')", 'fill([0 1 1], [0 0 1], \'r\')', 'patch([0 2 1], [0 0 3], [1 2 3])', 'quiver([1 2], [1 2], [1 0], [0 1])',
  'imagesc([1 2; 3 4])', 'imagesc([10 20], [5 9], [1 2 3; 4 5 6])', 'imagesc([1 2; 3 4], [0 9])', 'contour([1 2 3; 2 4 6; 3 6 9])', 'contourf([1 2 3; 2 4 6; 3 6 9])', 'contourf([1 2 3; 2 4 6; 3 6 9], [2 5])', 'surf([1 2 3; 2 4 6; 3 6 9])', 'mesh([1 1; 1 1])', 'plot3([1 2 3], [4 5 6], [7 8 12])',
  'scatter3([1 2 3], [4 5 6], [7 8 12])', 'pie([1 2 3])', 'boxplot([1 2 3 4 20; 2 3 4 5 6]\')', 'fplot(@(x) x .^ 2, [0 3])', 'polarplot([0 1 2], [3 4 5])', 'polarplot([0 1 2], [3 3 3])', 'xline(12)', 'yline([-3 40])', "text(100, 100, 'far')"];
const CHANGES = ['hold on', 'hold off', 'hold', 'xlim([2 5])', 'ylim([-1 4])', 'xlim([3 Inf])', 'ylim([-Inf 6])', 'xlim auto', 'ylim tight', 'xlim tight', 'axis tight', 'axis auto', 'axis([0 4 0 9])', 'axis([0 Inf 0 9])', 'axis equal tight', 'axis image', 'axis ij', 'axis xy', 'axis manual', "axis('auto x')", "axis([1 2 3 4], 'ij')", 'axis([0 1 0 1 0 1])', 'axis([0 5 0 5 0 5 2 3])',
  'xscale log', 'yscale log', 'xscale linear', 'yscale linear', 'zscale log', 'view(2)', 'view(3)', 'view(0, 0)', 'xticks([1 2 4])', 'xticks([])', 'xticks auto', 'yticks([0 3])', 'clim([0 5])', 'clim auto', 'rlim([1 6])', 'rlim auto', 'thetalim([0 90])', 'yyaxis left', 'yyaxis right', 'subplot(2, 2, 3)', 'subplot(2, 1, 1)', 'subplot(1, 1, 1)', 'subplot(3, 4, 5)',
  'figure', 'figure(2)', 'figure(1)', 'clf', 'close', 'close all', 'close(2)', "title('a')", "sgtitle('b')", 'colormap(jet)', 'shading flat', 'grid on', 'drawnow'];
for (const p of PLOTS) {
  session([p, 'axis', 'xticks', 'yticks', 'clim']);
  for (const c of CHANGES) session([p, c, 'axis', p, 'axis']);
  for (const q of PLOTS) session([p, 'hold on', q, 'axis', 'clim', 'xticks']);
}
for (const c of CHANGES) session([c, 'axis', 'ishold']);
session(['a = xlim', '[a, b] = xlim', 'xlim', 'ans', "xlim('mode')", "m = ylim('MODE')", 'm = "mode";', 'xlim(m)', 'xlim(3)', "xlim('manual')", '[a, b] = view', 'view(30, 40)', '[a, b] = view', 'a = view', '[a, b, c] = view', 'f = @() xlim;', 'f()', 'g = @xlim;', 'g()', 'g([1 2])', 'xlim',
  'xlim = 3', 'xlim', 'clear xlim', 'xlim', 'ishold', 'ishold(1)', '[a, b] = ishold', 'x = 2 * ylim', 'diff(ylim)', 'max(axis)', 'v = {xlim, ylim}', 'xlim([0 rand(1, 1) + 1]);', 'rand', 'axis(5)', 'axis([])', 'axis([1 2 3])', "axis('x')", 'axis(1, 2)', "axis('auto w')", 'axis off tight', 'axis nothing', 'rlim', 'zlim', 'zscale']);

// Sessions at random: figures, plots with data of every size, and reads.
const many = (n, f) => Array.from({ length: n }, f).join(' ');
const data = () => { const scale = 10 ** int(-4, 5); const n = int(1, 7); const kind = random(); return '[' + many(n, () => (kind < 0.05 && random() < 0.4 ? pick(['NaN', 'Inf', '0']) : enc(Number(((random() - (kind < 0.3 ? 0.5 : 0)) * scale).toPrecision(int(1, 4)))))) + ']'; };
const pairOf = () => { const n = int(1, 7); const list = (up) => { const scale = 10 ** int(-3, 4); let v = 0; return '[' + many(n, () => { v = up ? v + 0.1 + random() : random() * 3 - (random() < 0.3 ? 1 : 0); return enc(Number((v * scale).toPrecision(4))); }) + ']'; }; return list(true) + ', ' + list(false); };
const plot = () => pick([() => 'plot(' + data() + ')', () => 'plot(' + pairOf() + ')', () => pick(['semilogx', 'semilogy', 'loglog', 'scatter', 'stem', 'stairs', 'bar', 'barh', 'area']) + '(' + pairOf() + ')', () => 'bar(' + data() + ')', () => 'histogram(' + data() + ')', () => 'plot3(' + pairOf().split(', ')[0].replace(/(.*)/, '$1, $1, $1') + ')', () => pick(PLOTS)])();
const limit = () => { const a = Number(((random() - 0.3) * 10 ** int(-1, 3)).toPrecision(3)); const b = Number((a + random() * 10 ** int(-1, 3)).toPrecision(4)); return pick(['xlim', 'ylim', 'zlim']) + '([' + (random() < 0.15 ? '-Inf' : a) + ' ' + (random() < 0.15 ? 'Inf' : b) + '])'; };
const read = () => pick(['axis', '[xlim ylim]', 'xticks', 'yticks', 'clim', 'ishold', 'zlim', 'rlim', "xlim('mode')", '[a, b] = view', 'yscale']);
for (let i = 0; i < 3000; i++) session(Array.from({ length: int(4, 14) }, () => pick([plot, plot, read, read, limit, () => pick(CHANGES), () => pick(CHANGES), () => 'hold on'])()));
