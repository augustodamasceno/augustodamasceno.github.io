/*
  Auda Caches

  Copyright (c) 2026, Augusto Damasceno.
  All rights reserved.

  SPDX-License-Identifier: BSD-2-Clause
*/
/* Auda cache panel: the shape of the cache, and what the same accesses would cost in others. */
import { DEFAULT, simulate } from './cache.js';
import { el, field, option, table } from './dom.js';

const SHAPES = [DEFAULT, { lines: 4, cells: 8, ways: 1 }, { lines: 16, cells: 8, ways: 1 }, { lines: 8, cells: 4, ways: 1 }, { lines: 8, cells: 16, ways: 1 }, { lines: 8, cells: 8, ways: 2 }, { lines: 8, cells: 8, ways: 8 }];

export const createCaches = (root, { s, fill, settings }) => {
  const t = s.caches;
  const choose = (values) => el('select', { onchange: () => settings({ cache: { lines: Number(lines.value), cells: Number(cells.value), ways: Number(ways.value) } }) }, ...values.map((n) => option(n, String(n))));
  const lines = choose([4, 8, 16]);
  const cells = choose([4, 8, 16]);
  const ways = choose([1, 2, 4]);
  const result = el('div');
  root.append(el('h3', { text: t.title }), el('p', { class: 'lab__note', text: t.text }), el('div', { class: 'lab__row' }, field(t.lines, lines), field(t.cells, cells), field(t.ways, ways)),
    el('h3', { text: t.compare }), el('p', { class: 'lab__note', text: t.compare_text }), result);
  let drawn = null;

  const draw = ({ cpu, cache }, running) => {
    for (const box of [lines, cells, ways]) box.disabled = running;
    lines.value = cache.count;
    cells.value = cache.cells;
    ways.value = cache.ways;
    // Running every shape on each cycle would be slow, so the table waits for the end.
    const list = running ? null : cpu?.accesses;
    const key = list ? `${cache.count} ${cache.cells} ${cache.ways} ${list.length}` : '';
    if (drawn && drawn.list === list && drawn.key === key) return;
    drawn = { list, key };
    if (!list?.length) {
      result.replaceChildren(el('p', { class: 'lab__note', text: running ? t.wait : t.empty }));
      return;
    }
    const mine = { lines: cache.count, cells: cache.cells, ways: cache.ways };
    const same = (x) => x.lines === mine.lines && x.cells === mine.cells && x.ways === mine.ways;
    const shapes = SHAPES.some(same) ? SHAPES : [mine, ...SHAPES];
    const rows = shapes.map((shape) => ({ shape, ...simulate(shape, list) }));
    const best = Math.min(...rows.map((r) => r.cycles));
    result.replaceChildren(el('p', { class: 'lab__note', text: fill(t.accesses, { n: list.length }) }), table(t.compare, [t.shape, 'hits', 'misses', t.cycles], rows.map((r) => ({
      className: same(r.shape) ? 'lab__mine' : '',
      cells: [fill(t.shape_text, r.shape) + (same(r.shape) ? ` (${t.mine})` : ''), `${r.hits} (${Math.round((100 * r.hits) / list.length)}%)`, String(r.misses), r.cycles === best ? el('strong', { class: 'lab__best', text: `${r.cycles} (${t.best})` }) : String(r.cycles)],
    })), 'lab__table--numbers'));
  };
  return { draw };
};
