#!/usr/bin/env python3
"""
  Alisti Page Tests

  Copyright (c) 2026, Augusto Damasceno.
  All rights reserved.

  SPDX-License-Identifier: BSD-2-Clause
"""

__author__ = "Augusto Damasceno"
__version__ = "0.1"
__copyright__ = "Copyright (c) 2026, Augusto Damasceno."
__license__ = "BSD-2-Clause"

# Checks the page of Alisti itself, in headless Chromium: the batteries load alisti/src alone, so nothing else runs
# assets/js/pages/alisti.js, its worker and the commands of the command line (clc, clear, clearvars, format, who, whos,
# help, doc, save), which the worker runs and the engine does not know. It also checks what the page does with the
# statements about plots (figure, close, clf, hold), the Editor, the Share link, the sessions, the page at the width of
# a phone, the calculator, and a worker that breaks.
#
# The site is built by Jekyll into a folder of its own and served from this machine. One page with the page of Alisti
# in a frame types the lines of STORY, one at a time, waits for each answer and writes what the page shows. Chromium
# prints that page when it is done, and the tests read it.
#
# Needs: jekyll, chromium. Usage: python3 -m unittest discover -s alisti/tests -p test_page.py

import html
import http.server
import json
import math
import re
import shutil
import subprocess
import tempfile
import threading
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
COMMANDS = re.findall(r"'([a-z]+)'", re.search(r"const COMMANDS = \[([^\]]*)\];", (ROOT / "assets/js/pages/alisti.js").read_text(encoding="utf-8")).group(1))

# What the page in the frame is asked to do. say(name, value) writes one result.
STORY = r"""
const logText = () => $('alisti-log').innerText;
const last = async (line) => { const before = $('alisti-log').children.length; await run(line); return [...$('alisti-log').children].slice(before).map((e) => e.innerText).join('\n'); };
const memory = () => [...d.querySelectorAll('#alisti-vars > li')].map((li) => li.innerText.replace(/\s+/g, ' ').trim());
const plots = () => d.querySelectorAll('.alisti__plot, .alisti__figure, #alisti-part-plots svg').length;
say('start', { log: $('alisti-log').children.length, input: !!$('alisti-input') });
// clc takes the lines of the start away, so the one of the calculator comes first.
const hint = { text: $('alisti-calc-hint').parentElement.innerText, shut: !$('alisti-calc').open };
$('alisti-calc-hint').click();
hint.open = [$('alisti-calc').open, W.location.hash];
$('alisti-calc-close').click(); await nap(300);
hint.closed = [$('alisti-calc').open, W.location.hash];
say('calcHint', hint);
const links = () => ['.app__back', '.app h1', '.app .lang-switch'].map((q) => { const e = d.querySelector(q); return !!e && e.getClientRects().length > 0; });
const titleLine = { before: links(), menu: $('alisti-focus').getClientRects().length > 0, top: Math.round(d.querySelector('.alisti__dock').getBoundingClientRect().top) };
$('alisti-focus').click();
await nap(80);
titleLine.focus = links();
titleLine.focusTop = Math.round(d.querySelector('.alisti__dock').getBoundingClientRect().top);
d.dispatchEvent(new W.KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
await nap(80);
titleLine.after = links();
say('titleLine', titleLine);
say('matrix', await last('A = [4 -2; 1 1]'));
say('quiet', await last('x = linspace(0, 1, 5);'));
say('memory', memory());
say('scalar', await last('2 * (3 + 4)'));
say('error', await last('1 +'));
say('unknown', await last('nothing_here(1)'));
// Forms of the language: calls that give no value show what each one did, one after the other.
say('forms', [await last('arrayfun(@(k) disp(k), 1:2)'), await last("if 2 > 1 disp('a':'c'), end"), await last('disp(0x1F + 1d0)'), await last("cellfun(@(c) fprintf(1, '%s!\\n', c), {'x', 'y'})")]);
say('words', [await last("disp(sum([1 NaN 3], 'omitnan'))"), await last("disp(max([1 5; 7 2], [], 'all'))"), await last('rng default'), await last('disp(rand == 0.8147236863931789)'), await last("cumsum([1 2], 'nothing')")]);
say('plotsBefore', plots());
say('plot', await last('plot(x, x.^2)'));
say('plotsAfter', plots());
say('who', await last('who'));
say('whos', await last('whos'));
say('long', [await last('format long'), await last('pi')]);
say('short', [await last('format short'), await last('pi')]);
say('clear', [await last('clear A'), await last('who')]);
say('memoryAfterClear', memory());
say('help', await last('help'));
say('helpSin', await last('help sin'));
say('figure', await last('figure'));
say('closeAll', await last('close all'));
say('plotsClosed', plots());
// What depends on the axes on screen is said by the page: the engine does not see them.
say('polar', [await last('polarplot([0 1 2], [8 9 11])'), await last('xlim([0 1])'), await last('view(3)'), await last('yticks([1 2])'), await last('rlim([8 11])'), await last('close all')]);
say('flat', [await last('plot(1:3)'), await last('rlim([8 11])'), await last('thetalim([0 90])'), await last('xlim([1 2])'), await last('close all')]);
say('noAxes', [await last('rlim([8 11])'), await last('close all')]);
const before = $('alisti-log').children.length;
await run('clc');
say('clc', { before, after: $('alisti-log').children.length });
say('clearAll', [await last('clear'), memory()]);
say('save', [await last('z = 3;'), await last('save')]);
// clear, who and whos inside a function act on the variables of that function.
await run('a = 5;');
const start = $('alisti-log').children.length;
$('alisti-code').value = 'f();\nfunction f()\n  a = 2;\n  b = 3;\n  who\n  clear a\n  who\n  clear\n  who\nend\n';
$('alisti-code').dispatchEvent(new W.Event('input', { bubbles: true }));
$('alisti-run').click();
await idle();
say('inside', { log: [...$('alisti-log').children].slice(start).map((e) => e.innerText), memory: memory() });
// ----- Phase 58 of alisti/full-revision-1.md -----
const names = () => [...d.querySelectorAll('#alisti-vars > li > .alisti__name')].map((e) => e.textContent);
const figsOpen = () => [...d.querySelectorAll('.alisti__panel--plot')].map((p) => Number(p.id.replace('alisti-plot-', ''))).sort((a, b) => a - b);
const heads = (n) => d.querySelectorAll('#alisti-plot-' + n + ' table th').length;
const cells = (n) => [...d.querySelectorAll('#alisti-plot-' + n + ' table tbody tr:first-child td')].map((td) => td.textContent);
const fileTabs = () => [...d.querySelectorAll('#alisti-files [role="tab"]')].map((t) => t.innerText.replace(/\s+/g, ' ').trim());
const give = async (id, name, text) => { const dt = new W.DataTransfer(); dt.items.add(new W.File([text], name)); $(id).files = dt.files; $(id).dispatchEvent(new W.Event('change', { bubbles: true })); await nap(250); await idle(); };
await run('clear'); await run('p = 1; q = 2;');
say('clearWord', [await last('clear all'), memory()]);
await run('variables = 1; b = 2;');
say('clearNamed', [await last('clear variables'), names()]);
await run('c = 3;');
say('clearNone', [await last('clear functions'), await last('clear zz'), names()]);
say('clearvars', [await last('clearvars -except c'), names(), await last('clearvars'), memory()]);
await run('b = 2;');
say('clearVariables', [await last('clear variables'), memory()]);
say('helpName', { answer: await last('help sin'), search: $('alisti-doc-search').value, shown: d.querySelectorAll('.alisti__doc-entry:not([hidden])').length, all: d.querySelectorAll('.alisti__doc-entry').length, front: !$('alisti-doc').hidden });
say('docNone', await last('doc nothing_like_this'));
say('docAlone', { answer: await last('doc'), search: $('alisti-doc-search').value, shown: d.querySelectorAll('.alisti__doc-entry:not([hidden])').length });
await run('close all');
say('figureN', [await last('figure(3)'), await last('figure(1)'), await last('plot(1:3)'), figsOpen(), await last('figure(3)'), await last('plot(1:2)'), figsOpen(), await last('figure(1)'), await last('plot(3:-1:1)'), figsOpen(), heads(1)]);
say('closeN', [await last('close(3)'), await last('close(7)'), await last('close'), await last('close'), figsOpen()]);
say('refusedPage', [await last('figure(0)'), await last('close(1.5)'), await last('pause(true)'), await last('drawnow(1)'), await last('save data nothing_there'), figsOpen()]);
say('nothing', [await last('pause(0.1)'), await last('drawnow'), await last('format compact'), await last('format loose'), await last('pause')]);
await run('plot(1:3)'); await run('hold on'); await run('figure'); await run('plot(1:5)'); await run('plot(5:-1:1)');
say('holdFigure', [figsOpen(), heads(1), heads(2), heads(3)]);
await run('close all');
say('holdFirst', [await last('hold on'), await last('plot(1:3)'), await last('plot(3:-1:1)'), figsOpen(), heads(1)]);
say('clf', [await last('clf'), figsOpen(), heads(1), d.querySelectorAll('#alisti-plot-1 .alisti__axes').length, await last('plot(1:2)'), await last('plot(2:-1:1)'), figsOpen()]);
await run('close all');
say('holdSubplot', [await last('subplot(2, 1, 1)'), d.querySelectorAll('#alisti-plot-1 .alisti__axes').length, await last('plot(1:3)'), await last('hold on'), await last('subplot(2, 1, 2)'), await last('plot(1:3)'), await last('plot(3:-1:1)'), figsOpen(), heads(1)]);
await run('close all');
say('holdAll', [await last('plot(1:3)'), await last('hold all'), await last('plot(3:-1:1)'), figsOpen(), heads(1)]);
await run('close all');
say('quiver', [await last('quiver([1 2 3], [10 20 30], [1 1 1], [5 6 7])'), cells(1)]);
await run('clf');
const exportAt = $('alisti-log').children.length;
d.querySelector('#alisti-plot-1 .alisti__plot-tools button:nth-child(3)').click();
await nap(200);
say('exportNone', [...$('alisti-log').children].slice(exportAt).map((e) => e.innerText));
await run('close all');
say('rank', await last('[1 1; 1 1; 1 1] \\ [1; 2; 3]'));
// Texts with more than one line, points with their own size and color, the width of bars and a plot with nothing to draw.
const inPlot = (pick, get) => [...d.querySelectorAll('#alisti-plot-1 ' + pick)].map(get);
const boxOf = (e) => { const b = e.getBBox(); return [b.width, b.height]; };
await run("plot(1:3)"); await run("title({'Heat of the plate', 'at t = 2'})");
say('titleLines', inPlot('.alisti__title', (e) => [e.textContent, Number(e.getAttribute('y'))]));
await run('close all');
await run('scatter([1 2 3], [1 2 3], [36 144 324], [1 2 2])');
say('points', inPlot('path.alisti__mark', (e) => [e.getAttribute('stroke') || e.getAttribute('fill'), (e.getAttribute('d').match(/M/g) || []).length, boxOf(e)]));
await run('close all');
// The bars are one path, with a part M x base V ... H ... Q right for each bar.
const widths = () => inPlot('.alisti__bar', (e) => (e.getAttribute('d').match(/M[^M]+/g) || []).map((part) => { const at = part.match(/-?[\d.]+/g).map(Number); return at[8] - at[0]; })).flat();
await run('bar([1 2 3], 0.4)');
const thin = widths();
const thinRange = await last('diff(xlim)');
await run('close all');
await run('bar([1 2 3])');
say('bars', [thin, widths(), thinRange, await last('diff(xlim)')]);
await run('close all');
// Nine columns: 3 solid, 3 hollow and 3 with stripes, each once in the legend too. A tenth is an error.
await run('bar(ones(2, 9))');
say('nine', [...['.alisti__bar', '.alisti__fill', '.alisti__stripe'].map((q) => inPlot(q, () => 1).length), await last('bar(ones(2, 10))')]);
await run('close all');
// More than 40000 cells are one picture with a pixel for each: row 1 at the top, and NaN left empty.
const picture = async () => {
  const shot = new W.Image();
  shot.src = inPlot('image', (e) => e.getAttribute('href'))[0];
  await shot.decode();
  const canvas = d.createElement('canvas');
  [canvas.width, canvas.height] = [shot.naturalWidth, shot.naturalHeight];
  const ctx = canvas.getContext('2d');
  ctx.drawImage(shot, 0, 0);
  return { size: [canvas.width, canvas.height], count: inPlot('image', () => 1).length, at: [[0, 0], [1, 0], [199, 0], [0, 249], [199, 249]].map(([x, y]) => [...ctx.getImageData(x, y, 1, 1).data]) };
};
await run('C = reshape(1:50000, 250, 200); C(1, 2) = NaN;');
await run('imagesc(C)');
const upright = await picture();
await run('close all');
await run('imagesc([2 1], [1 2], C)');
say('picture', [upright, await picture()]);
await run('close all');
say('emptyPlot', [await last('plot([])'), figsOpen(), d.querySelectorAll('#alisti-plot-1 .alisti__axes').length, await last('close all')]);
// Tab moves on when the word is whole, and completes when it is not.
const tab = (text) => { $('alisti-input').value = text; $('alisti-input').setSelectionRange(text.length, text.length); const e = new W.KeyboardEvent('keydown', { key: 'Tab', bubbles: true, cancelable: true }); $('alisti-input').dispatchEvent(e); return [e.defaultPrevented, $('alisti-input').value]; };
say('tab', [tab('clc'), tab('linsp'), tab('zzzz')]);
$('alisti-input').value = '';
// The Editor: a file with CRLF opens clean and once, Share has a limit, and a link in the address opens once.
await give('alisti-file', 'crlf.alt', 'u = 1\r\nv = 2\r\n');
const afterOne = fileTabs();
await give('alisti-file', 'crlf.alt', 'u = 1\r\nv = 2\r\n');
say('crlf', { first: afterOne, second: fileTabs(), dirty: [...d.querySelectorAll('#alisti-files [role="tab"]')].filter((t) => t.textContent.includes('crlf.alt') && t.querySelector('.alisti__dirty')).length, text: $('alisti-code').value });
$('alisti-share').click(); await nap(300);
say('share', { hash: W.location.hash.slice(0, 6), status: $('alisti-editor-status').innerText, hidden: $('alisti-editor-status').hidden });
$('alisti-code').value = 'x = 1;\n'.repeat(1500);
$('alisti-code').dispatchEvent(new W.Event('input', { bubbles: true }));
const hashBefore = W.location.hash;
$('alisti-share').click(); await nap(300);
say('shareLong', { same: W.location.hash === hashBefore, status: $('alisti-editor-status').innerText });
const tabsBefore = fileTabs().length;
W.location.hash = '#code=' + btoa('fromlink = 1');
await nap(400);
say('hash', { hash: W.location.hash, tabs: fileTabs().length - tabsBefore, text: $('alisti-code').value, status: $('alisti-editor-status').innerText });
W.location.hash = '#code=' + btoa('fromlink = 1');
await nap(400);
say('hashAgain', { hash: W.location.hash, tabs: fileTabs().length - tabsBefore });
// Sessions: the variables are assignments only, and an error in them is told.
W.confirm = () => true;
await run('clear'); await run('keep = 1;');
await give('alisti-session-file', 'bad.json', JSON.stringify({ app: 'alisti-session', v: 1, memory: 'x = 1;\nsave data x\n' }));
say('sessionBad', { status: $('alisti-profile-status').innerText, memory: names() });
const sessionAt = $('alisti-log').children.length;
await give('alisti-session-file', 'stops.json', JSON.stringify({ app: 'alisti-session', v: 1, memory: 'q1 = 1;\nq2 = nothing_here(3);\nq3 = 3;\n' }));
say('sessionStops', { log: [...$('alisti-log').children].slice(sessionAt).map((e) => e.innerText), memory: names() });
const goodAt = $('alisti-log').children.length;
await give('alisti-session-file', 'good.json', JSON.stringify({ app: 'alisti-session', v: 1, memory: 'g1 = 1;\ng2 = feval(@(a) (@(t) a * t), 2);\n', plots: { current: 1, hold: true, list: [{ n: 1, rows: 1, cols: 1, place: 1, chart: false, sgtitle: '', sgtitleStyle: { $: 'undefined' }, cmap: null, map: null, axes: [[1, { series: [] }]] }] } }));
say('sessionGood', { log: [...$('alisti-log').children].slice(goodAt).map((e) => e.innerText), memory: names(), figs: figsOpen(), value: await last('g2(4)'), held: [await last('plot(1:3)'), await last('plot(3:-1:1)'), figsOpen(), heads(1)] });
// ----- Phase 62 of alisti/full-revision-1.md -----
// Stop shows after 300 ms, so the end of a long run is the moment Run is free again.
const free = async () => { await nap(30); for (let i = 0; i < 2000 && $('alisti-run').disabled; i++) await nap(10); await nap(60); };
const type = async (line) => { $('alisti-input').value = line; $('alisti-form').requestSubmit(); await free(); };
const lastOf = async (line) => { const at = $('alisti-log').children.length; await type(line); return log62(at).join('\n'); };
const frameAt = async (px) => { f.style.width = px + 'px'; await nap(600); };
const place = (e) => { const r = e.getBoundingClientRect(); return [r.left, r.top, r.right, r.bottom].map((v) => Math.round(v * 10) / 10); };
const figure = (n) => [...d.querySelectorAll('#alisti-plot-' + n + ' .alisti__axes')].map((a) => ({
  axes: place(a),
  title: (a.querySelector('.alisti__title') || {}).textContent,
  ticks: [...a.querySelectorAll('text.alisti__tick')].map((t) => [t.textContent, t.hasAttribute('transform'), ...place(t)]),
  lines: a.querySelectorAll('.alisti__grid line').length,
  legend: [...a.querySelectorAll('.alisti__legend-text')].map((t) => [t.textContent, ...place(t)]),
}));
const log62 = (from) => [...$('alisti-log').children].slice(from).map((e) => e.innerText);
await type('clear'); await type('close all');
// Four axes in a grid with long tick labels, then one axes with long names in its legend, at both widths.
await type("for k = 1:4, subplot(2, 2, k); plot((0:10) * 1e5, (0:10) * 1e5); title(sprintf('T%d', k)); end");
const gridWide = figure(1);
await frameAt(375);
const gridNarrow = figure(1);
await type('figure(2)');
await type('plot(1:3)'); await type('hold on'); await type('plot(3:-1:1)');
await type("legend('a name of a line that is much longer than the whole width of a phone', 'short')");
say('narrow', { wide: gridWide, one: gridNarrow, legend: figure(2)[0], scroll: [d.documentElement.scrollWidth, d.documentElement.clientWidth] });
await type('close all');
// The Doc: the links to the sections, or the list that takes their place.
const docShown = async (px) => {
  await frameAt(px);
  d.querySelector('[role="tab"][data-key="doc"]').click();
  await nap(300);
  const nav = d.querySelector('.alisti__doc-nav'), pick = $('alisti-doc-pick'), top = d.querySelector('.alisti__doc-top');
  const out = { width: $('alisti-doc').clientWidth, links: nav.offsetHeight, list: pick.offsetHeight, options: pick.options.length, sections: d.querySelectorAll('.alisti__doc-section').length };
  const section = [...d.querySelectorAll('.alisti__doc-section')][5];
  if (pick.offsetHeight) { pick.value = section.id; pick.dispatchEvent(new W.Event('change', { bubbles: true })); }
  else nav.querySelector('a[href="#' + section.id + '"]').click();
  // The panel may scroll smoothly: it has arrived when two looks 150 ms apart agree.
  let was = null, now = place(section)[1];
  for (let i = 0; i < 40 && was !== now; i++) { await nap(150); was = now; now = place(section)[1]; }
  return { ...out, gap: now - place(top)[3], after: pick.value };
};
$('alisti-doc-search').value = ''; $('alisti-doc-search').dispatchEvent(new W.Event('input', { bubbles: true }));
say('docWidths', { narrow: await docShown(375), wide: await docShown(1600) });
await frameAt(1280);
const found = async (q) => { $('alisti-doc-search').value = q; $('alisti-doc-search').dispatchEvent(new W.Event('input', { bubbles: true })); await nap(50); return [...d.querySelectorAll('.alisti__doc-entry:not([hidden])')].map((e) => e.dataset.names); };
const docOrder = () => [...d.querySelectorAll('.alisti__doc-entry')].map((e) => e.dataset.names);
const orderBefore = docOrder();
say('docSearch', { sum: await found('sum'), max: await found('max'), fft: await found('fft'), none: await found('zzzz'), all: (await found('')).length, back: JSON.stringify(docOrder()) === JSON.stringify(orderBefore), sorted: orderBefore.length });
// The command line: the line being typed comes back after the history, and lines that are pasted run in order.
const key = (k) => { $('alisti-input').dispatchEvent(new W.KeyboardEvent('keydown', { key: k, bubbles: true, cancelable: true })); return $('alisti-input').value; };
await type('h1 = 1'); await type('h2 = 2');
$('alisti-input').value = 'half typed';
say('draft', ['ArrowUp', 'ArrowUp', 'ArrowDown', 'ArrowDown', 'ArrowDown'].map(key));
await type('clear');
const pasteAt = $('alisti-log').children.length;
$('alisti-input').value = 'q0 = ';
$('alisti-input').setSelectionRange(5, 5);
const board = new W.DataTransfer();
board.setData('text', '4\r\nq1 = 10;\nfor k = 1:3\n  q1 = q1 + k;\nend\n\nq2 = q1 * 2\nq3 = ');
const pasted = new W.ClipboardEvent('paste', { clipboardData: board, bubbles: true, cancelable: true });
$('alisti-input').dispatchEvent(pasted);
await free();
say('paste', { taken: pasted.defaultPrevented, left: $('alisti-input').value, log: log62(pasteAt), memory: names(), up: key('ArrowUp') });
const plain = new W.DataTransfer(); plain.setData('text', '1 + 1');
const onePaste = new W.ClipboardEvent('paste', { clipboardData: plain, bubbles: true, cancelable: true });
$('alisti-input').dispatchEvent(onePaste);
say('pasteOne', onePaste.defaultPrevented);
$('alisti-input').value = '';
// A figure that many events change is drawn once for each group of events: each drawing sets the viewBox of its SVG.
await type('plot(1:3)');
let draws = 0;
const drawn = new W.MutationObserver((list) => { draws += list.length; });
drawn.observe(d.querySelector('#alisti-plot-1 svg.alisti__svg'), { attributes: true, attributeFilter: ['viewBox'] });
const from62 = performance.now();
await type("for k = 1:300, title(sprintf('step %d', k)); end");
say('draws', { draws, ms: performance.now() - from62, title: d.querySelector('#alisti-plot-1 .alisti__title').textContent });
drawn.disconnect();
await type('close all');
// Only the variables that a statement set travel to the page. The others stay as they were, and go when cleared.
await type('clear'); await type('A = reshape(1:90000, 300, 300); b = 1;'); await type('for k = 1:200000, x = k; end'); await type('b = 7; c = {1, [2 3]};'); await type('clear x');
say('partial', { names: names(), rows: memory(), check: await lastOf("disp(sprintf('%d', sum(A(:)) + b + k))") });
// A worker that breaks: the page says so, is free again and keeps its variables. Stop makes the worker that is broken here.
const RealWorker = W.Worker;
let made = [];
W.Worker = class extends RealWorker { constructor(...a) { super(...a); made.push(this); } };
const stopRun = async (line) => { $('alisti-input').value = line; $('alisti-form').requestSubmit(); await nap(500); $('alisti-stop').click(); await nap(300); };
await stopRun('while true, end');
const breakAt = $('alisti-log').children.length;
$('alisti-input').value = 'while true, end'; $('alisti-form').requestSubmit(); await nap(500);
const busyBefore = $('alisti-run').disabled;
made[made.length - 1].dispatchEvent(new W.ErrorEvent('error', { message: 'broken on purpose' }));
await nap(300);
say('broke', { busyBefore, busyAfter: $('alisti-run').disabled, log: log62(breakAt), memory: names(), after: await lastOf('disp(b + 1)') });
// A worker that never loads: one message, then one more for each line typed, and the page is never left busy.
W.Worker = class extends RealWorker { constructor() { super('/nothing-here.js'); } };
const deadAt = $('alisti-log').children.length;
await stopRun('while true, end');
await nap(700);
const quietAt = $('alisti-log').children.length;
await type('disp(b + 2)'); await nap(500);
const typedAt = $('alisti-log').children.length;
const deadBusy = $('alisti-run').disabled;
W.Worker = RealWorker;
say('dead', { stopped: log62(deadAt).slice(0, quietAt - deadAt), typed: log62(quietAt).slice(0, typedAt - quietAt), busy: deadBusy, memory: names(), after: await lastOf('disp(b + 3)') });
// With every panel hidden, the screen says how to show one.
$('alisti-screen').click(); await nap(200);
for (let i = 0; i < 12; i++) { const on = d.querySelector('#alisti-screen-panels [aria-checked="true"]'); if (!on) break; on.click(); await nap(100); }
const vacant = [...d.querySelectorAll('.alisti__vacant')].map((p) => p.textContent);
for (let i = 0; i < 12; i++) { const off = d.querySelector('#alisti-screen-panels [aria-checked="false"]'); if (!off) break; off.click(); await nap(100); }
say('vacant', { hidden: vacant, shown: [...d.querySelectorAll('.alisti__vacant')].map((p) => p.textContent) });
// The objects of a plot: a change of one shows on the plot, and after Stop they are still the ones of the plot.
for (const line of ['clear', 'close all', 'h = plot([1 2 3]);', "t = title('first');", "h.YData = [10 40 90];", "t.String = 'second';"]) await run(line);
const plotText = () => ({ title: [...d.querySelectorAll('.alisti__title')].map((e) => e.textContent), ticks: [...d.querySelectorAll('.alisti__axes .alisti__tick')].map((e) => e.textContent) });
const objects = { drawn: plotText(), line: await last('h') };
await run('figure');
objects.words = await last("e = errorbar([1 2], [3 4], [1 1])");
await run('close(gcf)');
await run('figure(1)');
await stopRun('k = 0; while true, k = k + 1; h.YData = [k k k]; end');
for (let i = 0; i < 100 && !$('alisti-stop').hidden; i++) await nap(50);
objects.after = await last("isgraphics([h t gca])");
await run("t.String = 'third';");
objects.later = plotText().title;
say('objects', objects);
// The look of plots: the edges and the alpha of bars, the font and the box of an axes, the minor grid, and two axes with the same limits.
await run('close all');
for (const line of ['a = subplot(1, 2, 1);', "p = bar([1 2 3], 'FaceAlpha', 0.4, 'EdgeColor', 'w', 'LineWidth', 3);", 'b = subplot(1, 2, 2);', 'plot(1:9);', 'grid minor', 'box on', 'b.FontSize = 18;', "linkaxes([a b], 'y')", 'ylim(a, [0 40]);']) await run(line);
const parts = [...d.querySelectorAll('.alisti__axes')].map((g) => g.closest('svg') || g);
say('look', {
  bars: [...d.querySelectorAll('.alisti__axes .alisti__bar')].map((e) => [W.getComputedStyle(e).fillOpacity, W.getComputedStyle(e).strokeWidth]),
  fine: d.querySelectorAll('.alisti__axes .alisti__fine').length, frames: d.querySelectorAll('.alisti__axes .alisti__frame').length,
  ticks: parts.map((g) => [...g.querySelectorAll('.alisti__tick')].map((e) => e.textContent)), sizes: parts.map((g) => W.getComputedStyle(g.querySelector('.alisti__tick')).fontSize), read: await last('ylim(b)'),
});
// contour writes the height on each line, contourf paints its bands from the lowest to the highest, and a slice of pie and its text take what the
// script sets.
await run('close all');
for (const line of ["[C, h] = contour([1 2 3 4; 2 3 4 5; 3 4 5 6], [3 5], '--');", 'clabel(C, h)']) await run(line);
const levels = { texts: [...d.querySelectorAll('.alisti__axes .alisti__level')].map((e) => e.textContent), dashes: [...d.querySelectorAll('.alisti__axes .alisti__contour')].map((e) => W.getComputedStyle(e).strokeDasharray), matrix: await last('C(:, 1:2)') };
await run('close all');
await run('contourf([5 5 1; 5 1 5; 1 5 9], [1 2 4 6]);');
levels.bands = [...d.querySelectorAll('.alisti__axes .alisti__band')].map((e) => W.getComputedStyle(e).fill.match(/[0-9.]+/g).slice(0, 3).map(Number).reduce((a, b) => a + b));
await run('close all');
for (const line of ['h = pie([1 1 2]);', "h(2).String = 'first';", "set(h(1), 'EdgeColor', 'w', 'LineWidth', 3);", "h(3).FaceColor = '#102030';"]) await run(line);
levels.slices = [...d.querySelectorAll('.alisti__slice')].map((e) => [W.getComputedStyle(e).fill, W.getComputedStyle(e).strokeWidth]);
levels.words = [...d.querySelectorAll('.alisti__annot')].map((e) => e.textContent);
say('levels', levels);
// A color for each bar, from CData, and for each point.
await run('close all');
for (const line of ["b = bar([3 5 2], 'FaceColor', 'flat');", 'b.CData(2, :) = [1 0 0];']) await run(line);
const tints = { bars: [...d.querySelectorAll('.alisti__axes .alisti__bar')].map((e) => W.getComputedStyle(e).fill) };
await run('b.CData = [1; 2; 3];');
await run('colormap([0 0 1; 0 1 0; 1 0 0])');
tints.map = [...d.querySelectorAll('.alisti__axes .alisti__bar')].map((e) => W.getComputedStyle(e).fill);
for (const line of ["b = bar([3 5 2], 'EdgeColor', 'flat');", 'b.CData = [1 0 0; 0 1 0; 0 0 1];']) await run(line);
tints.edges = [...d.querySelectorAll('.alisti__axes .alisti__bar')].slice(-3).map((e) => [W.getComputedStyle(e).fill, W.getComputedStyle(e).stroke]);
await run('close all');
await run("scatter(1:3, 1:3, 50, eye(3), 'filled');");
tints.points = [...d.querySelectorAll('.alisti__axes .alisti__mark')].map((e) => W.getComputedStyle(e).fill);
say('tints', tints);
// The Colors menu: it opens at the palette in use and stays open. The page, the plots drawn before, one of them behind another tab, and what
// a script reads take the new colors. The choice is there after a reload, and only on the page of Alisti.
await run('close all');
for (const line of ['h = plot(1:3, 1:3, 1:3, 3:-1:1);', "g = xline(2, 'r');", 'figure', 's = surf(magic(4));', 'figure', "k = plot(1:3, 'k');"]) await run(line);
const inksOf = (n) => [...d.querySelectorAll('#alisti-plot-' + n + ' .alisti__line, #alisti-plot-' + n + ' .alisti__face, #alisti-plot-' + n + ' .alisti__cross')].map((e) => W.getComputedStyle(e)[e.matches('.alisti__face') ? 'fill' : 'stroke']);
const looks = () => ({ id: d.documentElement.dataset.colors || '', page: W.getComputedStyle(d.body).backgroundColor, bar: d.querySelector('meta[name="theme-color"]').content, kept: W.localStorage.getItem('alisti-colors'), on: [...d.querySelectorAll('#alisti-colors-list [aria-checked="true"]')].map((e) => e.dataset.colors) });
const press = (k) => d.activeElement.dispatchEvent(new W.KeyboardEvent('keydown', { key: k, bubbles: true, cancelable: true }));
const front = async (n) => { $('alisti-tab-plot-' + n).click(); await nap(150); return inksOf(n); };
const colors = { first: looks(), black: inksOf(3) };
$('alisti-colors').click(); await nap(80);
colors.items = [...d.querySelectorAll('#alisti-colors-list [role="menuitemradio"]')].map((e) => e.dataset.colors);
colors.at = d.activeElement.dataset.colors;
press('ArrowDown');
colors.down = d.activeElement.dataset.colors;
d.activeElement.click(); await nap(80);
colors.open = !$('alisti-colors-list').hidden;
colors.ocean = looks();
press('Escape');
colors.closed = $('alisti-colors-list').hidden && d.activeElement.id === 'alisti-colors';
colors.read = await last("disp(sprintf('%d ', round(255 * [h(1).Color k.Color])))");
colors.lines = await front(1);
colors.faces = (await front(2)).slice(0, 1);
colors.map = await last("m = colormap; disp(sprintf('%d ', round(255 * m([1 256], :)')))");
const visit = async (path) => { const g = document.createElement('iframe'); g.src = path; document.body.append(g); await new Promise((r) => { g.onload = r; }); await nap(300); const e = g.contentDocument; const out = [e.documentElement.dataset.colors || '', g.contentWindow.getComputedStyle(e.body).backgroundColor]; g.remove(); return out; };
colors.again = await visit('/alisti/');
colors.other = await visit('/ieee754/');
d.querySelector('#alisti-colors-list [data-colors="light"]').click(); await nap(80);
colors.light = looks();
colors.dark = await front(3);
W.localStorage.setItem('alisti-colors', 'nothing');
colors.wrong = await visit('/alisti/');
d.querySelector('#alisti-colors-list [data-colors="original"]').click(); await nap(80);
colors.last = looks();
colors.back = await front(1);
say('colors', colors);
// A change of a plot behind another tab shows when that plot comes to the front.
await front(3);
await run("h(1).Color = '#102030';");
say('behind', { was: colors.back, hidden: $('alisti-plot-1').hidden, now: await front(1) });
// The Editor holds 12 files. An example opened after that takes the place of the oldest one with no changes, and Run runs the new one.
await run('close all');
const areaList = JSON.parse($('alisti-example-list').textContent);
const inFront = () => d.querySelector('#alisti-files [aria-selected="true"]').innerText.replace(/\s+/g, ' ').trim();
const openExample = async (dir, file) => {
  $('alisti-area').value = String(areaList.findIndex((g) => g.dir === dir));
  $('alisti-area').dispatchEvent(new W.Event('change'));
  $('alisti-examples').value = dir + '/' + file;
  $('alisti-examples').dispatchEvent(new W.Event('change'));
  for (let i = 0; i < 120 && !inFront().startsWith(file + '.alt'); i++) await nap(25);
};
const titlesNow = () => [...d.querySelectorAll('.alisti__panel--plot')].filter((p) => p.getClientRects().length).flatMap((p) => [...p.querySelectorAll('.alisti__title')].map((e) => e.textContent));
const runExample = async (dir, file) => { await openExample(dir, file); $('alisti-run').click(); await idle(); return { tab: inFront(), titles: titlesNow(), tabs: fileTabs(), status: $('alisti-editor-status').innerText }; };
$('alisti-tab-editor').click();
await openExample('math', 'taylor');
$('alisti-code').value += '\n% mine';
$('alisti-code').dispatchEvent(new W.Event('input', { bubbles: true }));
for (const g of areaList) for (const e of g.list) if (fileTabs().length < 12) await openExample(g.dir, e.file);
say('fullEditor', { before: fileTabs(), first: await runExample('geometry', 'polygons'), second: await runExample('geometry', 'triangle') });
// The calculator: its keys, its messages, Memory, a keyboard, the clipboard, the address and the size of a phone.
await run('clear'); await run('q = 0.1 + 0.2;'); await run('M = [1 2; 3 4];');
const calc = {};
const calcKeys = (text) => { for (const k of text.split(' ')) d.querySelector('#alisti-calc-keys [data-key="' + k + '"]').click(); };
const calcRows = () => [...d.querySelectorAll('#alisti-calc-stack .alisti-calc__row')].map((r) => r.innerText.replace(/\s+/g, ' ').trim());
const calcSaid = () => $('alisti-calc-said').innerText;
const after = (text) => { calcKeys(text); return calcRows(); };
const typeKey = (key, more) => (d.activeElement || d.body).dispatchEvent(new W.KeyboardEvent('keydown', { key, bubbles: true, cancelable: true, ...more }));
const calcAt = () => [$('alisti-calc').open, W.location.hash, (W.history.state || {}).mark || 0];
const calcName = (k) => d.querySelector('#alisti-calc-keys [data-key="' + k + '"]').getAttribute('aria-label');
W.history.pushState({ mark: 1 }, '');
$('alisti-calc-open').click();
calc.open = calcAt();
calc.empty = $('alisti-calc-stack').innerText.trim();
const calcLine = () => [Boolean(d.querySelector('#alisti-calc-stack .alisti-calc__line:last-child')), Boolean(d.querySelector('.alisti-calc__row--rose'))];
calcKeys('3'); calc.line = [calcLine()]; calcKeys('enter'); calc.line.push(calcLine()); calcKeys('4'); calc.line.push(calcLine());
calc.sum = after('add'); calc.line.push(calcLine());
calc.root = after('2 sqrt');
calc.few = [after('second drop'), after('5 add'), calcSaid()];
calc.one = [after('drop'), after('sin'), calcSaid()];
calc.none = [after('undo'), after('drop second swap')];
calc.deg = [after('angle 3 0 sin'), $('alisti-calc-angle').innerText, after('angle'), $('alisti-calc-angle').innerText];
calc.names = [calcName('sin')]; calcKeys('hyp'); calc.names.push(calcName('sin')); calcKeys('second'); calc.names.push(calcName('sin'), calcName('sqrt'));
calc.asinh = after('sin');
calc.namesAfter = [calcName('sin'), d.querySelector('[data-key="second"]').getAttribute('aria-pressed')];
calc.undo = [after('undo'), after('second undo')];
calc.oddroot = [after('second drop'), after('8 neg enter 2 second pow'), calcSaid()];
calc.third = after('drop 3 second pow');
calcKeys('sto');
calc.letters = [...$('alisti-calc-choices').children].map((b) => b.innerText.replace(/\s/g, '')).join('') + $('alisti-calc-sheet-title').innerText;
$('alisti-calc-choices').children[1].click(); await idle();
calc.saved = [calcSaid(), await last('disp(B)')];
calcKeys('rcl');
calc.list = [...$('alisti-calc-choices').children].map((b) => b.innerText.replace(/\s+/g, ' ').trim());
[...$('alisti-calc-choices').children].find((b) => b.innerText.startsWith('q')).click();
calc.brought = calcRows();
const clip = (kind, text) => { const e = new W.ClipboardEvent(kind, { clipboardData: new W.DataTransfer(), bubbles: true, cancelable: true }); if (text) e.clipboardData.setData('text/plain', text); $('alisti-calc-display').dispatchEvent(e); return e.clipboardData.getData('text/plain'); };
calc.copied = clip('copy');
clip('paste', ' -1.5e3 '); calc.pasted = calcRows().at(-1);
clip('paste', 'two'); calc.pastedBad = [calcRows().at(-1), calcSaid()];
calcKeys('second drop');
for (const k of ['1', '2', 'Enter', '4', '/']) typeKey(k);
calc.typed = calcRows();
typeKey('z', { ctrlKey: true }); calc.typedUndo = calcRows();
typeKey('y', { ctrlKey: true }); typeKey('1'); typeKey(','); typeKey('5'); typeKey('Backspace'); calc.typedBack = calcRows();
const fit = async (w, h) => { f.style.width = w + 'px'; f.style.height = h + 'px'; await nap(150); const all = [...d.querySelectorAll('#alisti-calc button, #alisti-calc-stack')].filter((e) => e.getClientRects().length).map((e) => e.getBoundingClientRect()); return { inside: all.every((r) => r.left >= 0 && r.top >= 0 && r.right <= W.innerWidth && r.bottom <= W.innerHeight), small: Math.min(...[...d.querySelectorAll('#alisti-calc-keys button')].map((e) => { const r = e.getBoundingClientRect(); return Math.min(r.width, r.height); })), stack: $('alisti-calc-stack').clientHeight, wide: d.documentElement.scrollWidth }; };
calc.fit = [await fit(375, 667), await fit(360, 560), await fit(667, 375), await fit(1280, 800)];
calcKeys('sto'); calcKeys('7'); calc.outside = [$('alisti-calc-sheet').hidden, calcRows(), $('alisti-calc-result').textContent];
calcKeys('sto'); typeKey('Escape');
calc.sheet = [$('alisti-calc-sheet').hidden, $('alisti-calc').open];
calc.kept = calcRows();
const other = document.createElement('iframe'); other.src = '/alisti/#calculator'; document.body.append(other);
await new Promise((r) => { other.onload = r; }); await nap(400);
const od = other.contentDocument;
calc.again = [od.getElementById('alisti-calc').open, [...od.querySelectorAll('.alisti-calc__row')].map((r) => r.innerText.replace(/\s+/g, ' ').trim())];
od.getElementById('alisti-calc-close').click(); await nap(200);
calc.againShut = [od.getElementById('alisti-calc').open, other.contentWindow.location.hash];
other.remove();
typeKey('Escape'); await nap(300);
calc.closed = calcAt();
$('alisti-calc-open').click(); await nap(50);
calc.menu = calcAt();
W.history.back(); await nap(300);
calc.back = calcAt();
$('alisti-calc-open').click(); await nap(50); $('alisti-calc-close').click(); await nap(300);
calc.button = calcAt();
say('calculator', calc);
"""

WRAPPER = r"""<!doctype html><meta charset="utf-8"><iframe id="f" src="/alisti/" style="width:1280px;height:800px;border:0"></iframe>
<pre id="o" hidden></pre><img src="/__wait" hidden><script>
const f = document.getElementById('f'), o = document.getElementById('o');
const nap = (ms) => new Promise((r) => setTimeout(r, ms));
const say = (name, value) => { o.textContent += JSON.stringify([name, value]) + '\n'; };
let d, W;
const $ = (id) => d.getElementById(id);
// Run is busy from the first moment. Stop shows only after 300 ms, too late for a new worker that still loads its files.
const idle = async () => { await nap(40); for (let i = 0; i < 400 && $('alisti-run').getAttribute('aria-busy') === 'true'; i++) await nap(25); await nap(80); };
const run = async (line) => { $('alisti-input').value = line; $('alisti-form').requestSubmit(); await idle(); };
f.onload = async () => {
  f.onload = null;
  const errors = [];
  try {
    d = f.contentDocument; W = f.contentWindow;
    W.addEventListener('error', (e) => errors.push(e.message + ' ' + e.filename + ':' + e.lineno));
    W.addEventListener('unhandledrejection', (e) => errors.push('rejection ' + String(e.reason)));
    await nap(600);
    STORY
  } catch (e) { errors.push('story: ' + String(e.stack || e)); }
  say('errors', errors);
  await fetch('/__done');
};
</script>"""


class Page(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        for tool in ("jekyll", "chromium"):
            if not shutil.which(tool):
                raise AssertionError(f"test_page.py needs {tool}")
        cls.folder = tempfile.mkdtemp(prefix="alisti-page-")
        site = Path(cls.folder) / "site"
        built = subprocess.run(["jekyll", "build", "-q", "-s", str(ROOT), "-d", str(site)], capture_output=True, text=True)
        if built.returncode:
            raise AssertionError(f"jekyll build failed: {built.stderr[-2000:]}")
        (site / "story.html").write_text(WRAPPER.replace("STORY", STORY), encoding="utf-8")
        done = threading.Event()

        class Handler(http.server.SimpleHTTPRequestHandler):
            def __init__(self, *a, **k):
                super().__init__(*a, directory=str(site), **k)

            def log_message(self, *a):
                pass

            def do_GET(self):
                # /__wait stays open until the story asks for /__done: Chromium prints the page only then.
                if self.path.startswith("/__wait"):
                    done.wait(170)
                elif self.path.startswith("/__done"):
                    done.set()
                else:
                    return super().do_GET()
                self.send_response(200)
                self.send_header("Content-Length", "0")
                self.end_headers()
        cls.server = http.server.ThreadingHTTPServer(("127.0.0.1", 0), Handler)
        threading.Thread(target=cls.server.serve_forever, daemon=True).start()
        port = cls.server.server_address[1]
        browser = subprocess.Popen(["chromium", "--headless=new", "--no-sandbox", "--disable-gpu", "--password-store=basic",
                                    f"--user-data-dir={cls.folder}/profile", "--window-size=1280,800", "--dump-dom",
                                    f"http://127.0.0.1:{port}/story.html"], stdout=subprocess.PIPE, stderr=subprocess.DEVNULL, text=True)
        # save starts a download, which keeps Chromium open after it prints the page: it is stopped here, once the
        # page has come or after 200 seconds.
        watch = threading.Timer(200, browser.kill)
        watch.start()
        printed = []
        for line in browser.stdout:
            printed.append(line)
            if "</html>" in line:
                break
        watch.cancel()
        browser.kill()
        browser.wait()
        browser.stdout.close()
        m = re.search(r'<pre id="o"[^>]*>(.*?)</pre>', "".join(printed), re.S)
        if not m:
            raise AssertionError(f"the page gave nothing: {''.join(printed)[:500]}")
        cls.said = dict(json.loads(line) for line in html.unescape(m.group(1)).splitlines() if line)

    @classmethod
    def tearDownClass(cls):
        cls.server.shutdown()
        cls.server.server_close()
        shutil.rmtree(cls.folder, ignore_errors=True)

    def test_loads(self):
        """The page loads, runs the whole story and no script of it fails."""
        # Chromium gives this notice when the size of a watched box changes again while the page answers a change, as
        # when a grid of plots becomes one column. The page gets the last size in the next frame, so nothing is lost.
        failed = [text for text in self.said.get("errors", ["no errors line"]) if "ResizeObserver loop completed" not in text]
        self.assertEqual(failed, [], "errors of JavaScript on the page")
        self.assertTrue(self.said["start"]["input"])
        # load opens the window where the browser asks for a file, which no one answers here.
        missing = [name for name in COMMANDS if name != "load" and not re.search(rf"(last|run)\('{name}\b", STORY)]
        self.assertEqual(missing, [], "commands of the page that the story does not type")

    def test_lines(self):
        """A line shows its echo and its result, a ; hides the result, and an error shows a message."""
        said = self.said
        self.assertIn("A =", said["matrix"])
        self.assertIn("4\t-2", said["matrix"])
        self.assertEqual(said["quiet"].strip(), "\u203a x = linspace(0, 1, 5);")
        self.assertTrue(said["scalar"].endswith("= 14"), said["scalar"])
        self.assertEqual(len(said["error"].splitlines()), 2, said["error"])
        self.assertNotIn("=", said["error"].splitlines()[1])
        self.assertIn("nothing_here", said["unknown"].splitlines()[1])
        shown = [[row.strip() for row in text.splitlines()[1:] if row.strip()] for text in said["forms"]]
        self.assertEqual(shown, [["1", "2"], ["abc"], ["32"], ["x!", "y!"]], said["forms"])
        # The words of the data functions, rng default, and the message for a word that is cut short.
        words = [[row.strip() for row in text.splitlines()[1:] if row.strip()] for text in said["words"]]
        self.assertEqual(words[:4], [["4"], ["7"], [], ["1"]], said["words"])
        self.assertIn("'omitnan'", " ".join(words[4]), said["words"])

    def test_memory(self):
        """Memory has a row for each variable, and clear takes rows away."""
        said = self.said
        self.assertEqual([row.split()[0] for row in said["memory"]], ["A", "x"])
        self.assertIn("2\u00d72", said["memory"][0])
        self.assertIn("00 00 00 00 00 00 10 40", said["memory"][0], "the bytes of 4.0, the first value of A")
        self.assertEqual([row[:1] for row in said["memoryAfterClear"]], ["x", "a"])
        self.assertEqual(said["clearAll"][1], [])

    def test_plots(self):
        """plot and figure each open a plot, and close all closes them."""
        said = self.said
        self.assertEqual((said["plotsBefore"], said["plotsAfter"], said["plotsClosed"]), (0, 1, 0))
        self.assertIn("Plot 1", said["plot"])
        self.assertIn("Plot 2", said["figure"])
        self.assertIn("Plot 1, Plot 2", said["closeAll"])

    def test_axes(self):
        """MATLAB R2026b stops at xlim, view or ticks on polar axes, and at rlim or thetalim on any other axes. The
        page says each one as an error line. The calls that fit the axes say nothing."""
        said = self.said
        polar, flat = said["polar"], said["flat"]
        for answer in polar[1:4]:
            self.assertIn("Polar axes take rlim", answer)
        for answer in (flat[1], flat[2], said["noAxes"][0]):
            self.assertIn("rlim and thetalim go with polarplot", answer)
        for answer in (polar[4], flat[3]):
            self.assertEqual(len(answer.splitlines()), 1, answer)

    def test_commands(self):
        """The commands that the worker runs, which no battery reaches."""
        said = self.said
        self.assertEqual(said["who"].splitlines()[-1].split(), ["A", "x", "ans"])
        table = [line.split() for line in said["whos"].splitlines()[2:]]
        self.assertEqual(table, [["A", "2x2", "32", "double"], ["x", "1x5", "40", "double"], ["ans", "1x1", "8", "double"]])
        self.assertTrue(said["long"][1].endswith("= 3.141592653589793"), said["long"])
        self.assertTrue(said["short"][1].endswith("= 3.1416"), said["short"])
        self.assertEqual(said["clear"][1].splitlines()[-1].split(), ["x", "ans"])
        self.assertGreater(len(said["help"].splitlines()), 40)
        self.assertEqual(said["clc"]["after"], 0)
        self.assertGreater(said["clc"]["before"], 20)
        self.assertEqual(len(said["save"][1].splitlines()), 2, said["save"])
        self.assertIn("workspace.alt", said["save"][1].splitlines()[1])
        self.assertEqual(len(said["helpSin"].splitlines()), 1, "help with a name shows the Doc tab, and writes nothing")

    def test_commands_in_a_function(self):
        """clear and who inside a function see the variables of the function. The ones of the command line stay."""
        inside = self.said["inside"]
        names = [line.splitlines()[-1].split() for line in inside["log"] if "\n" in line]
        self.assertEqual(names, [["a", "b"], ["b"]], inside["log"])
        self.assertEqual([row[:2] for row in inside["memory"]], ["z3", "a5"], inside)

    def test_clear_words(self):
        """clear all, clear variables and clearvars empty the memory, as MATLAB R2026b. A variable named variables comes
        first: clear variables then deletes only the variable of that name. clear functions and a name that is not
        there delete nothing."""
        said = self.said
        self.assertEqual(said["clearWord"][1], [])
        self.assertEqual(said["clearNamed"][1], ["b"])
        self.assertEqual(sorted(said["clearNone"][2]), ["b", "c"])
        self.assertIn("Not in memory: zz", said["clearNone"][1])
        self.assertEqual((said["clearvars"][1], said["clearvars"][3]), (["c"], []))
        self.assertEqual(said["clearVariables"][1], [])

    def test_help_name(self):
        """help name and doc name show the Doc tab with name in its search. doc alone shows every entry."""
        said = self.said
        name = said["helpName"]
        self.assertEqual(name["search"], "sin")
        self.assertTrue(name["front"])
        self.assertTrue(0 < name["shown"] < name["all"], name)
        self.assertEqual(len(name["answer"].splitlines()), 1, name["answer"])
        self.assertIn("nothing_like_this", said["docNone"])
        self.assertEqual((said["docAlone"]["search"], said["docAlone"]["shown"]), ("", name["all"]))

    def test_figure_numbers(self):
        """figure(n) opens plot n or shows it, and the next plot is drawn there. close(n) closes it, close closes the
        current one, and close(n) of a plot that is not open is said as an error."""
        said = self.said
        fig = said["figureN"]
        self.assertIn("Plot 3", fig[0])
        self.assertIn("Plot 1", fig[1])
        self.assertEqual((fig[3], fig[6], fig[9], fig[10]), ([1, 3], [1, 3], [1, 3], 2), fig)
        closed = said["closeN"]
        self.assertIn("Closed Plot 3", closed[0])
        self.assertIn("Plot 7 is not open", closed[1])
        self.assertIn("Closed Plot 1", closed[2])
        self.assertIn("There is no plot to close", closed[3])
        self.assertEqual(closed[4], [])

    def test_statements_of_the_page(self):
        """What MATLAB refuses is an error line and opens nothing. pause, drawnow and format compact show nothing."""
        said = self.said
        refused = said["refusedPage"]
        for answer, word in zip(refused[:5], ("from 1 to 999", "from 1 to 999", "pause takes one number", "drawnow takes no value", "save wrote no file"), strict=True):
            self.assertIn(word, answer)
        self.assertEqual(refused[5], [])
        for answer in said["nothing"]:
            self.assertEqual(len(answer.splitlines()), 1, answer)

    def test_hold_by_axes(self):
        """hold belongs to its axes, as in MATLAB: a new figure, a new subplot and the axes after clf start with hold
        off. hold on with no plot opens one, and hold all is hold on."""
        said = self.said
        self.assertEqual(said["holdFigure"], [[1, 2, 3], 2, 2, 2])
        first = said["holdFirst"]
        self.assertIn("Plot 1", first[0])
        self.assertEqual((first[3], first[4]), ([1], 4))
        clf = said["clf"]
        self.assertEqual((clf[1], clf[2], clf[3], clf[6]), ([1], 0, 0, [1, 2]), clf)
        sub = said["holdSubplot"]
        self.assertIn("Plot 1", sub[0])
        self.assertEqual(sub[1], 1, "subplot alone shows its empty axes")
        self.assertEqual((sub[7], sub[8]), ([1], 4), "the second subplot holds one line, the first one too")
        self.assertEqual(said["holdAll"][3:], [[1], 4])

    def test_plot_data(self):
        """The data of quiver is x, y and the u and v given. A figure with no axes says that it has nothing to save.
        A \\ b with dependent columns shows a note, where MATLAB warns."""
        said = self.said
        self.assertEqual(said["quiver"][1], ["1", "10", "1", "5"])
        self.assertTrue(any("no axes to save" in line for line in said["exportNone"]), said["exportNone"])
        self.assertIn("rank of the matrix is 1, and it could be 2", said["rank"])
        self.assertEqual(said["rank"].splitlines()[-2:], ["2", "0"])

    def test_drawn_forms(self):
        """A title of two lines has a text element for each. scatter draws one path for each color, and a point of size
        144 is twice as wide as one of 36. bar(y, 0.4) has bars half as wide as bar(y). plot([]) opens empty axes."""
        said = self.said
        (one, y1), (two, y2) = said["titleLines"]
        self.assertEqual((one, two), ("Heat of the plate", "at t = 2"))
        self.assertGreater(y2, y1 + 12)
        points = said["points"]
        self.assertEqual([p[1] for p in points], [1, 2], points)
        self.assertNotEqual(points[0][0], points[1][0])
        self.assertAlmostEqual(points[0][2][0], 9, delta=0.1)
        thin, usual, *shown = said["bars"]
        # The axes of thinner bars is shorter, so a unit of x is wider there.
        short, full = (float(text.split()[-1]) for text in shown)
        self.assertEqual((len(thin), len(usual)), (3, 3))
        for a, b in zip(thin, usual, strict=True):
            self.assertAlmostEqual(a * short / (b * full), 0.5, delta=0.02)
        self.assertNotIn("Error", said["emptyPlot"][0])
        self.assertEqual(said["emptyPlot"][1:3], [[1], 1])

    def test_nine_bars(self):
        """bar takes 9 columns: 3 solid, 3 hollow and 3 with stripes, which are hollow bars with lines. The legend repeats
        each look once."""
        solid, hollow, stripes, refused = self.said["nine"]
        self.assertEqual((solid, hollow, stripes), (6, 12, 6))
        self.assertIn("9", refused)

    def test_picture(self):
        """imagesc of 50000 cells is one picture of 200 by 250 pixels. The lowest value has the first color of the map and the
        highest one the last. A NaN is see-through. When x goes down, the picture turns around."""
        low, high = [0x55, 0x33, 0x96, 255], [0xF1, 0xE8, 0xFF, 255]
        upright, turned = self.said["picture"]
        for p in (upright, turned):
            self.assertEqual((p["size"], p["count"]), ([200, 250], 1))
        first, empty, right, below, last = upright["at"]
        self.assertEqual((first, empty[3], last), (low, 0, high))
        self.assertEqual(turned["at"][2], first)
        self.assertEqual(turned["at"][0], right)
        self.assertEqual(turned["at"][3], last)
        self.assertEqual(turned["at"][4], below)

    def test_tab(self):
        """Tab moves on when the word is whole or unknown, and completes a word that is not."""
        self.assertEqual(self.said["tab"], [[False, "clc"], [True, "linspace"], [False, "zzzz"]])

    def test_editor(self):
        """A file with CRLF opens clean, and once. Share says what it did next to its button, refuses a script too
        long for a link, and a link in the address opens once and leaves the address."""
        said = self.said
        crlf = said["crlf"]
        self.assertEqual(crlf["first"], crlf["second"])
        self.assertEqual(crlf["dirty"], 0)
        self.assertEqual(crlf["text"], "u = 1\nv = 2\n")
        self.assertEqual(said["share"]["hash"], "#code=")
        self.assertFalse(said["share"]["hidden"])
        self.assertIn("link", said["share"]["status"].lower())
        self.assertTrue(said["shareLong"]["same"])
        self.assertIn("too long for a link", said["shareLong"]["status"])
        self.assertEqual((said["hash"]["hash"], said["hash"]["tabs"], said["hash"]["text"]), ("", 1, "fromlink = 1"))
        self.assertIn("script from the link", said["hash"]["status"])
        self.assertEqual((said["hashAgain"]["hash"], said["hashAgain"]["tabs"]), ("", 1))

    def test_sessions(self):
        """The variables of a session are assignments and nothing else. One that stops at an error says its line, and
        the variables before it stay. A handle comes back with the values it kept, and hold with its axes."""
        said = self.said
        self.assertIn("cannot read", said["sessionBad"]["status"])
        self.assertEqual(said["sessionBad"]["memory"], ["keep"])
        stops = said["sessionStops"]
        self.assertTrue(any("stopped at line 2" in line and "nothing_here" in line for line in stops["log"]), stops["log"])
        self.assertEqual(stops["memory"], ["q1"])
        good = said["sessionGood"]
        self.assertFalse(any("stopped" in line for line in good["log"]), good["log"])
        self.assertEqual((good["memory"], good["figs"]), (["g1", "g2"], [1]))
        self.assertTrue(good["value"].endswith("= 8"), good["value"])
        self.assertEqual(good["held"][2:], [[1], 4], "an old session with hold on holds its current axes")

    def test_narrow_plots(self):
        """A subplot grid is a grid at 1280 px and one column at 375 px, in the order of the places. The tick labels
        that show do not touch, the grid lines all stay, and a legend ends inside its axes, with a long name cut."""
        said = self.said["narrow"]
        wide, one = said["wide"], said["one"]
        for boxes in (wide, one):
            self.assertEqual([box["title"] for box in boxes], ["T1", "T2", "T3", "T4"])
        self.assertEqual((len({box["axes"][0] for box in wide}), len({box["axes"][1] for box in wide})), (2, 2))
        self.assertEqual(len({box["axes"][0] for box in one}), 1, "one column")
        tops = [box["axes"][1] for box in one]
        self.assertEqual(tops, sorted(set(tops)), "each axes below the one before")
        for box in one:
            left, top, right, bottom = box["axes"]
            self.assertGreaterEqual(round(right - left, 6), 200)
            self.assertGreaterEqual(round(bottom - top, 6), 200)
        for box in (*wide, *one, said["legend"]):
            self.assertGreaterEqual(len(box["ticks"]), 4)
            self.assertGreaterEqual(box["lines"], max(6, len(box["ticks"])), "a tick with no label keeps its line")
            for i, (text, tilted, *a) in enumerate(box["ticks"]):
                for other, turned, *b in box["ticks"][i + 1:]:
                    if not (tilted or turned):
                        touch = min(a[2], b[2]) - max(a[0], b[0]) > 1 and min(a[3], b[3]) - max(a[1], b[1]) > 1
                        self.assertFalse(touch, f"{text} and {other} touch")
        legend = said["legend"]["legend"]
        self.assertEqual(len(legend), 2)
        self.assertTrue(legend[0][0].endswith("…"), legend)
        self.assertEqual(legend[1][0], "short")
        for _, left, _, right, _ in legend:
            self.assertGreaterEqual(left, said["legend"]["axes"][0])
            self.assertLessEqual(right, said["legend"]["axes"][2])
        self.assertLessEqual(*said["scroll"], "the page does not scroll sideways")

    def test_doc_widths(self):
        """The Doc has a link for each section, and one list in a panel under 600 px. Either one takes the section to
        just below the header that stays on top."""
        said = self.said["docWidths"]
        narrow, wide = said["narrow"], said["wide"]
        self.assertLess(narrow["width"], 600)
        self.assertGreaterEqual(wide["width"], 600)
        self.assertEqual((narrow["links"], wide["list"]), (0, 0))
        self.assertGreater(narrow["list"], 0)
        self.assertGreater(wide["links"], 0)
        self.assertEqual((narrow["options"], narrow["after"]), (narrow["sections"] + 1, ""))
        for shown in (narrow, wide):
            self.assertTrue(0 <= shown["gap"] <= 20, shown)

    def test_doc_search(self):
        """The search puts the function with the name typed first, then the names that start with it, the names that
        hold it and the entries that only mention it. An empty search gives the Doc back in its own order."""
        said = self.said["docSearch"]
        self.assertEqual((said["none"], said["back"], said["all"]), ([], True, said["sorted"]))

        def rank(names, word):
            names = names.lower().split(" ")
            return 0 if word in names else 1 if any(n.startswith(word) for n in names) else 2 if any(word in n for n in names) else 3
        for word in ("sum", "max", "fft"):
            ranks = [rank(names, word) for names in said[word]]
            self.assertEqual(ranks[0], 0, said[word])
            self.assertGreater(len(ranks), 3)
            self.assertIn(3, ranks, "an entry that only mentions the word is found too")

    def test_command_line_text(self):
        """The line being typed comes back after a walk in the history. Lines that are pasted run in order, each one in
        the history, and the text after the last line break stays in the line. A paste of one line is the browser's."""
        said = self.said
        self.assertEqual(said["draft"], ["h2 = 2", "h1 = 1", "h2 = 2", "half typed", "half typed"])
        paste = said["paste"]
        self.assertEqual((paste["taken"], said["pasteOne"]), (True, False))
        self.assertEqual((paste["left"], paste["up"]), ("q3 = ", "q2 = q1 * 2"))
        self.assertEqual(paste["memory"], ["q0", "q1", "k", "q2"])
        self.assertEqual(paste["log"][1:], ["q0 = 4", "q2 = 32"], paste["log"])

    def test_draws_once(self):
        """A figure that a loop of 300 titles changes is drawn once for each group of events, at most every 100 ms."""
        said = self.said["draws"]
        self.assertEqual(said["title"], "step 300")
        self.assertTrue(1 <= said["draws"] <= 2 + said["ms"] / 100, said)

    def test_memory_in_parts(self):
        """The worker sends only the variables that a statement set. The page keeps the others, and drops a cleared one."""
        said = self.said["partial"]
        self.assertEqual(said["names"], ["A", "b", "k", "c", "c{1}", "c{2}"])
        self.assertIn("300×300", said["rows"][0])
        self.assertIn("00 00 00 00 00 00 1c 40", said["rows"][1], "the bytes of 7.0")
        self.assertIn("00 00 00 00 00 6a 08 41", said["rows"][2], "the bytes of 200000.0")
        self.assertEqual(said["check"].splitlines()[-1], str(90000 * 90001 // 2 + 7 + 200000))

    def test_broken_worker(self):
        """A worker that breaks is told once, and the page is free with its variables. One that never loads is told
        once, and again for each line typed, and the page works again when the worker loads."""
        broke, dead = self.said["broke"], self.said["dead"]
        self.assertEqual((broke["busyBefore"], broke["busyAfter"]), (True, False))
        self.assertEqual(len(broke["log"]), 2, broke["log"])
        self.assertIn("broken on purpose", broke["log"][1])
        self.assertEqual(broke["after"].splitlines()[1:], ["8"])
        self.assertEqual(sum("alisti-worker.js" in line for line in dead["stopped"]), 1, dead["stopped"])
        self.assertEqual(sum("alisti-worker.js" in line for line in dead["typed"]), 1, dead["typed"])
        self.assertFalse(dead["busy"])
        self.assertEqual(dead["after"].splitlines()[1:], ["10"])
        for part in (broke, dead):
            self.assertEqual(part["memory"], self.said["partial"]["names"])

    def test_no_panels(self):
        """With every panel hidden, the empty screen says how to show one. The line goes when the panels are back."""
        said = self.said["vacant"]
        self.assertEqual(len(said["hidden"]), 1)
        self.assertIn("Every panel is hidden", said["hidden"][0])
        self.assertEqual(said["shown"], [])

    def test_objects(self):
        """h.YData = y and t.String = 'a' change the plot, h alone on a line shows its properties, and after Stop h and t are
        still the line and the title of the plot."""
        said = self.said["objects"]
        self.assertEqual(said["drawn"]["title"], ["second"])
        self.assertIn("90", said["drawn"]["ticks"])
        self.assertIn("Line with properties:", said["line"])
        self.assertIn("YData: [10 40 90]", said["line"])
        self.assertIn("ErrorBar with properties:", said["words"])
        self.assertIn("XNegativeDelta: [1×0 double]", said["words"])
        self.assertEqual(said["after"].splitlines()[-1].split("= ")[-1], "[1 1 1]")
        self.assertEqual(said["later"], ["third"])

    def test_look(self):
        """The look of plots reaches the page: the width of the edges and the alpha of the bars, the minor grid and the box of the
        second axes, its larger text, and the y limits that linkaxes gives to both axes."""
        said = self.said["look"]
        self.assertEqual(said["bars"], [["0.4", "4px"]])  # one path has the three bars
        self.assertEqual(said["frames"], 1)
        self.assertGreater(said["fine"], 0)
        for ticks in said["ticks"]:
            self.assertIn("40", ticks)
        self.assertEqual(len(said["sizes"]), 2)
        self.assertLess(float(said["sizes"][0][:-2]), float(said["sizes"][1][:-2]))
        self.assertIn("0", said["read"])
        self.assertIn("40", said["read"])

    def test_levels(self):
        """clabel writes the heights on the lines of contour, contourf paints the low bands first, and the slices of pie and their texts
        take what the script sets."""
        said = self.said["levels"]
        self.assertEqual(sorted(set(said["texts"])), ["3", "5"])
        self.assertEqual(len(said["dashes"]), 2)
        self.assertNotIn("none", said["dashes"])
        self.assertIn("3", said["matrix"])
        self.assertEqual(len(said["bands"]), 4)
        self.assertEqual(said["bands"], sorted(said["bands"]))
        self.assertEqual(len(said["slices"]), 3)
        self.assertEqual(said["slices"][0][1], "4px")
        self.assertEqual(said["slices"][1][0], "rgb(16, 32, 48)")
        self.assertEqual(sorted(said["words"]), ["25%", "50%", "first"])

    def test_tints(self):
        """CData gives a color for each bar and for each point: its own, or one from the color map."""
        said, three = self.said["tints"], ["rgb(0, 0, 255)", "rgb(0, 255, 0)", "rgb(255, 0, 0)"]
        self.assertEqual(said["bars"], ["rgb(176, 105, 255)", "rgb(255, 0, 0)"])  # one path for the two bars of the same color
        self.assertEqual(said["map"], three)
        self.assertEqual(said["points"], three[::-1])
        self.assertEqual(said["edges"], [["rgb(176, 105, 255)", c] for c in three[::-1]])

    def test_colors(self):
        """The Colors menu: the palette of the page, of the plots and of what a script reads, kept in the browser for this page alone."""
        said = self.said["colors"]
        palettes = {p["id"]: p for p in json.loads((ROOT / "_data/alisti_colors.json").read_text(encoding="utf-8"))}
        rgb = lambda code: f"rgb({', '.join(str(int(code[k:k + 2], 16)) for k in (1, 3, 5))})"  # noqa: E731
        look = lambda pid, kept: {"id": "" if pid == "original" else pid, "page": rgb(palettes[pid]["colors"]["page"]), "bar": palettes[pid]["colors"]["page"], "kept": kept, "on": [pid]}  # noqa: E731
        self.assertEqual(said["first"], look("original", None))
        self.assertEqual(sorted(said["items"]), sorted(palettes))
        self.assertEqual((said["at"], said["down"], said["open"], said["closed"]), ("original", "ocean", True, True))
        self.assertEqual(said["ocean"], look("ocean", "ocean"))
        self.assertEqual(said["read"].splitlines()[-1].split(), re.findall(r"\d+", rgb(palettes["ocean"]["series"][0])) + ["0"] * 3)
        first, second, third = (rgb(c) for c in palettes["ocean"]["series"])
        # The keys of the legend have the colors of the lines too, and the line under the pointer has the one of what is less strong.
        drawn = lambda key, pid: set(said[key]) - {rgb(palettes[pid]["colors"]["muted"])}  # noqa: E731
        self.assertEqual(drawn("lines", "ocean"), {first, second, third})
        self.assertIn(said["faces"][0], self.ramp(palettes["ocean"]["map"]))
        self.assertEqual(said["map"].splitlines()[-1].split(), re.findall(r"\d+", rgb(palettes["ocean"]["map"][0]) + rgb(palettes["ocean"]["map"][2])))
        self.assertEqual(said["again"], ["ocean", rgb(palettes["ocean"]["colors"]["page"])])
        self.assertEqual(said["other"], ["", rgb(palettes["original"]["colors"]["page"])])
        self.assertEqual(said["light"], look("light", "light"))
        # The letter k: what is less strong on a dark page, and the ink of the text on a light one.
        self.assertEqual(set(said["black"]), {rgb(palettes["original"]["colors"]["muted"])})
        self.assertEqual(drawn("dark", "light"), {rgb(palettes["light"]["colors"]["text"])})
        self.assertEqual(said["wrong"], ["", rgb(palettes["original"]["colors"]["page"])])
        self.assertEqual(said["last"], look("original", None))
        self.assertEqual(drawn("back", "original"), {rgb(c) for c in palettes["original"]["series"]})

    @staticmethod
    def ramp(anchors):
        """The 256 colors of the map of a palette, as CSS writes them."""
        ends = [[int(c[k:k + 2], 16) for k in (1, 3, 5)] for c in anchors]
        out = []
        for k in range(256):
            s = 2 * k / 255
            part = min(1, int(s))
            out.append(f"rgb({', '.join(str(int(a + (b - a) * (s - part) + 0.5)) for a, b in zip(ends[part], ends[part + 1]))})")
        return out

    def test_change_behind(self):
        """A change of a plot behind another tab shows when the plot comes to the front."""
        said = self.said["behind"]
        self.assertNotIn("rgb(16, 32, 48)", said["was"])
        self.assertTrue(said["hidden"])
        self.assertIn("rgb(16, 32, 48)", said["now"])

    def test_full_editor(self):
        """With 12 files in the Editor, an example still opens, in the place of the oldest one with no changes, and Run draws its
        plot. A file that the user changed stays."""
        said = self.said["fullEditor"]
        self.assertEqual(len(said["before"]), 12)
        for part, tab, title in (("first", "polygons.alt", "Circle between two hexagons"), ("second", "triangle.alt", "Centers of a triangle and the Euler line")):
            self.assertTrue(said[part]["tab"].startswith(tab), said[part]["tab"])
            self.assertEqual(said[part]["titles"][0], title)
            self.assertEqual(len(said[part]["tabs"]), 12)
            self.assertTrue(any(t.startswith("taylor.alt") for t in said[part]["tabs"]))
            closed = re.search(r"so (\S+) closed", said[part]["status"])
            self.assertIsNotNone(closed, said[part]["status"])
            self.assertFalse(any(t.startswith(closed[1]) for t in said[part]["tabs"]))

    def test_calculator(self):
        """The calculator opens from the line under help and from the menu, on the whole screen, with every key in sight on a
        phone. Its keys, a keyboard and the clipboard work, STO and RCL use Memory, and the stack is there after a reload. The
        arithmetic is in test_calculator.py."""
        said = self.said["calculator"]
        hint = self.said["calcHint"]
        self.assertIn("RPN", hint["text"])
        self.assertEqual([hint["shut"], hint["open"], hint["closed"]], [True, [True, "#calculator"], [False, ""]])
        self.assertEqual(said["open"], [True, "#calculator", 0])
        self.assertEqual(said["empty"], "3 ENTER 4 + gives 7")
        self.assertEqual(said["sum"], ["x 7"])
        # The line for typing is empty after ENTER, and the number goes up from it. Another key moves nothing.
        self.assertEqual(said["line"], [[False, False], [True, True], [False, False], [True, False]])
        self.assertEqual(said["root"], ["y 7", "x 1.41421356237"])
        self.assertEqual(said["few"], [[], ["x 5"], "This key needs 2 numbers on the stack."])
        self.assertEqual(said["one"], [[], [], "This key needs a number on the stack. Type one first."])
        self.assertEqual(said["deg"][0][-1], "x 0.5")
        self.assertEqual([said["deg"][1], said["deg"][3]], ["DEG", "RAD"])
        self.assertEqual(said["names"], ["Sine", "Hyperbolic sine", "Inverse hyperbolic sine", "x squared"])
        self.assertEqual(said["asinh"][-1], f"x {math.asinh(0.5):.12g}")
        self.assertEqual(said["namesAfter"], ["Sine", "false"])
        self.assertEqual([rows[-1] for rows in said["undo"]], ["x 0.5", said["asinh"][-1]])
        self.assertEqual(said["oddroot"][1], ["y -8", "x 2"])
        self.assertIn("not real", said["oddroot"][2])
        self.assertEqual(said["third"], ["x -2"])
        self.assertEqual(said["letters"], "ABCDEFGHIJKLM•NOPQRSTUVWXYZSave x in Memory as (• has a value now)")
        self.assertEqual(said["saved"][0], "Saved as B in Memory.")
        self.assertEqual(said["saved"][1].split()[-1], "-2")
        self.assertEqual(sorted(said["list"]), ["B -2", "q 0.3"])
        self.assertEqual(said["brought"], ["y -2", "x 0.3"])
        self.assertEqual(said["copied"], "0.30000000000000004")
        self.assertEqual(said["pasted"], "x -1500")
        self.assertEqual(said["pastedBad"][0], "x -1500")
        self.assertIn("one number", said["pastedBad"][1])
        self.assertEqual(said["typed"], ["x 3"])
        self.assertEqual(said["typedUndo"], ["y 12", "x 4"])
        self.assertEqual(said["typedBack"], ["y 3", "x 1."])
        # The stack has room for y, x and the line for typing, on a short phone and on a phone on its side too.
        for part, least, room in zip(said["fit"], (44, 36, 40, 44), (100, 76, 58, 100)):
            self.assertTrue(part["inside"], part)
            self.assertGreaterEqual(part["small"], least)
            self.assertGreaterEqual(part["stack"], room)
        self.assertEqual([part["wide"] for part in said["fit"]], [375, 360, 667, 1280])
        self.assertEqual(said["outside"], [True, said["kept"], "3"])
        self.assertEqual(said["sheet"], [True, True])
        self.assertEqual(said["again"], [True, said["kept"]])
        self.assertEqual(said["againShut"], [False, ""])
        self.assertEqual(said["closed"], [False, "", 1])
        self.assertEqual(said["menu"][:2], [True, "#calculator"])
        self.assertEqual(said["back"], [False, "", 1])
        self.assertEqual(said["button"], [False, "", 1])

    def test_no_header(self):
        """The page of Alisti has no header and no footer of the site, in both languages. The line of the title has the
        links to the apps and to the other language. The other pages keep the header and the footer."""
        site = Path(self.folder) / "site"
        read = lambda path: (site / path / "index.html").read_text(encoding="utf-8")
        for path, apps, other in (("alisti", "/apps/", "/pt/alisti/"), ("pt/alisti", "/pt/apps/", "/alisti/")):
            text = read(path)
            self.assertNotIn("site-header", text)
            self.assertNotIn("site-footer", text)
            self.assertRegex(text, rf'<a class="app__back" href="{apps}"')
            self.assertEqual(re.findall(r'<a class="lang-switch" href="([^"]*)"', text), [other])
        for path in ("", "apps", "ieee754", "pt/ieee754"):
            text = read(path)
            for part in ('<header class="site-header"', '<footer class="site-footer"', '<a class="lang-switch"'):
                self.assertEqual(text.count(part), 1, f"{part} in /{path}")

    def test_focus(self):
        """Focus hides the title and its links and gives their room to the panels. Esc brings them back."""
        said = self.said["titleLine"]
        self.assertEqual((said["before"], said["focus"], said["after"]), ([True] * 3, [False] * 3, [True] * 3))
        self.assertTrue(said["menu"])
        self.assertLessEqual(said["focusTop"], said["top"])


if __name__ == "__main__":
    unittest.main()
