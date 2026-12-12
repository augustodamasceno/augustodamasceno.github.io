/*
  Auda Pages

  Copyright (c) 2026, Augusto Damasceno.
  All rights reserved.

  SPDX-License-Identifier: BSD-2-Clause
*/
/* Auda virtual memory panel: pages, frames and the table of the last translations. */
import { el, field, table } from './dom.js';
import { FRAMES, PAGE, TLB } from './mmu.js';

export const createPages = (root, { s, fill, hex, settings }) => {
  const t = s.pages;
  const box = el('input', { type: 'checkbox', onchange: () => settings({ mmu: box.checked }) });
  const check = el('label', { class: 'check' }, box, ` ${t.use}`);
  const split = el('p', { class: 'pages__split', role: 'status' });
  const score = el('p', { class: 'lab__note' });
  const view = el('div', { class: 'pages' });
  root.append(el('h3', { text: t.title }), el('p', { class: 'lab__note', text: fill(t.text, { page: PAGE, frames: FRAMES, tlb: TLB }) }), check, split, score, view);
  const draw = ({ mmu }, running) => {
    box.disabled = running;
    box.checked = mmu.on;
    const { last } = mmu;
    split.replaceChildren(...(last ? [hex(last.addr), ' = ', el('span', { class: 'pages__page', text: fill(t.page, { n: last.page }) }), ' + ', fill(t.offset, { n: last.offset }), ' → ',
      el('span', { class: 'pages__frame', text: fill(t.frame, { n: last.frame }) }), ' + ', fill(t.offset, { n: last.offset })] : [t.empty]));
    score.textContent = mmu.on ? fill(t.score, { hits: mmu.tlbHits, misses: mmu.tlbMisses, faults: mmu.faults }) : '';
    view.hidden = !mmu.on;
    view.replaceChildren(
      table(t.tlb, ['TLB', t.frame_head], Array.from({ length: TLB }, (_, i) => {
        const page = mmu.tlb[i];
        return { className: page !== undefined && page === last?.page ? 'lab__mine' : '', cells: page === undefined ? ['·', '·'] : [fill(t.page, { n: page }), String(mmu.frameOf(page))] };
      })),
      table(t.frames, [t.frame_head, t.holds], mmu.frames.map((f, i) => ({ className: f && f.page === last?.page ? 'lab__mine' : '', cells: [String(i), f ? `${fill(t.page, { n: f.page })} (${hex(f.page * PAGE)})` : '·'] }))));
  };
  return { draw };
};
