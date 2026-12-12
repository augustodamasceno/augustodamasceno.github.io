/*
  Auda Chart

  Copyright (c) 2026, Augusto Damasceno.
  All rights reserved.

  SPDX-License-Identifier: BSD-2-Clause
*/
/* Auda pipeline panel: one row for each instruction and one column for each cycle, and the branch predictor. */
import { codeAddr } from './cpu.js';
import { el, field, option, table } from './dom.js';

const ROWS = 14;
const COLUMN = 27;             // pixels
const NAMES = 150;
const STAGES = { F: 'fetch', D: 'decode', E: 'execute', f: 'fetch', d: 'decode', e: 'execute', x: 'flushed' };

export const createChart = (root, { s, fill, hex, instruction, settings }) => {
  const t = s.chart;
  const view = el('div', { class: 'lab__scroll', tabindex: '0', role: 'group', 'aria-label': t.title });
  const mode = el('select', { onchange: () => settings({ predictor: mode.value }) }, option('bits', t.bits), option('none', t.none));
  const score = el('p', { class: 'lab__note' });
  const counters = el('div');
  root.append(el('h3', { text: t.title }), el('p', { class: 'lab__note', text: t.text }), view,
    el('h3', { text: t.predictor }), el('p', { class: 'lab__note', text: t.predictor_text }), field(t.mode, mode), score, counters);

  const draw = ({ cpu, predictor }, running) => {
    mode.disabled = running;
    mode.value = predictor.mode;
    const total = predictor.right + predictor.wrong;
    score.textContent = total ? fill(t.score, { right: predictor.right, total }) : t.no_branches;
    counters.replaceChildren(...(predictor.counters.size ? [table(t.predictor, [t.branch, t.bet, t.right, t.wrong], [...predictor.counters].slice(-12).map(([addr, c]) => [
      hex(addr), `${c.counter} ${c.counter >= 2 ? t.jumps : t.stays}`, String(c.right), String(c.wrong)]))] : []));
    if (!cpu || !cpu.history.length) {
      view.replaceChildren(el('p', { class: 'lab__note', text: s.hw.idle }));
      return;
    }
    const last = cpu.cycles + (cpu.flushed ? 1 : 0);
    const columns = Math.max(8, Math.floor((view.clientWidth - NAMES) / COLUMN));
    const first = Math.max(1, last - columns + 1);
    const rows = cpu.history.filter((h) => [...h.stages.keys()].some((c) => c >= first)).slice(-ROWS);
    const head = el('tr', {}, el('th', { scope: 'col', text: s.hw.instruction }));
    for (let c = first; c <= last; c++) head.append(el('th', { scope: 'col', text: String(c), class: c === cpu.cycles ? 'chart__now' : '' }));
    const body = rows.map((h) => {
      const name = `${hex(codeAddr(h.code, h.ip))} ${instruction(h.ins)}`;
      const row = el('tr', {}, el('th', { scope: 'row', text: name, title: name }));
      for (let c = first; c <= last; c++) {
        const letter = h.stages.get(c);
        const what = letter ? (letter === 'x' ? s.hw.flushed : s.hw[STAGES[letter]] + (letter === letter.toLowerCase() ? `, ${s.hw.waiting}` : '')) : '';
        row.append(el('td', letter ? { class: `chart__${STAGES[letter]}${letter === letter.toLowerCase() && letter !== 'x' ? ' chart__wait' : ''}`, title: what }: {}, letter ? (letter === 'x' ? '×' : letter) : ''));
      }
      return row;
    });
    view.replaceChildren(el('table', { class: 'chart' }, el('caption', { class: 'visually-hidden', text: t.title }), el('thead', {}, head), el('tbody', {}, ...body)));
    view.scrollLeft = view.scrollWidth;
  };
  return { draw };
};
