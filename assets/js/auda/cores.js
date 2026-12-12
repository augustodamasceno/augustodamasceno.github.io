/*
  Auda Cores

  Copyright (c) 2026, Augusto Damasceno.
  All rights reserved.

  SPDX-License-Identifier: BSD-2-Clause
*/
/* Auda cores panel: two programs at the same time, each one with its processor and its cache, on the same memory. */
import { button, el, field, option } from './dom.js';
import { areaOf } from './machine.js';

const EXAMPLES = {
  race: { setup: 'n = 0', one: 'for i = 1 to 10 { n = n + 1 }', two: 'for j = 1 to 10 { n = n + 1 }' },
  lock: {
    setup: 'n = [0]\nadd(k) = { for i = 1 to k {\n  while swap(0x3F00, 1) == 1 {}\n  n[0] = n[0] + 1\n  swap(0x3F00, 0)\n} }',
    one: 'add(10)', two: 'add(10)',
  },
  sharing: { setup: 'l = [0, 0]', one: 'for i = 1 to 20 { l[0] = l[0] + 1 }', two: 'for j = 1 to 20 { l[1] = l[1] + 1 }' },
};

export const createCores = (root, { s, fill, hex, instruction, start }) => {
  const t = s.cores;
  const area = (name, rows) => el('textarea', { class: 'lab__input', rows, spellcheck: 'false', autocapitalize: 'off', 'aria-label': name });
  const setup = area(t.setup, 3);
  const programs = [area(fill(t.core, { n: 1 }), 2), area(fill(t.core, { n: 2 }), 2)];
  const pick = el('select', { onchange: () => fillIn() }, option('race', t.race), option('lock', t.lock), option('sharing', t.sharing));
  const about = el('p', { class: 'lab__note' });
  const run = button(t.run, () => start(setup.value, programs[0].value, programs[1].value));
  const boxes = [0, 1].map((i) => {
    const box = { now: el('p', { class: 'cores__now' }), count: el('p', { class: 'lab__note' }), lines: el('ul', { class: 'cores__lines' }) };
    box.root = el('section', { class: 'cores__core', 'aria-label': fill(t.core, { n: i + 1 }) }, el('h4', { text: fill(t.core, { n: i + 1 }) }), programs[i], box.now, box.count, box.lines);
    return box;
  });
  root.append(el('h3', { text: t.title }), el('p', { class: 'lab__note', text: t.text }), el('div', { class: 'lab__row' }, field(t.example, pick), run), about, field(t.setup, setup),
    el('div', { class: 'cores' }, ...boxes.map((b) => b.root)));
  function fillIn() {
    const e = EXAMPLES[pick.value];
    setup.value = e.setup;
    programs[0].value = e.one;
    programs[1].value = e.two;
    about.textContent = t[`${pick.value}_text`];
  }
  fillIn();

  const draw = ({ cpu, cpu2 }, running) => {
    run.disabled = running;
    [cpu, cpu2].forEach((c, i) => {
      const box = boxes[i];
      const active = cpu2 ? c : null;
      box.root.classList.toggle('cores__core--done', Boolean(active?.done));
      box.now.textContent = !active ? t.idle : active.done ? t.done : active.stalled ? t.stalled : active.execute ? instruction(active.execute.ins) : s.hw.filling;
      box.count.textContent = active ? `${fill(s.hw.count, { n: active.cycles, m: active.retired })}, ${fill(s.hw.rate, { hits: active.cache.hits, misses: active.cache.misses })}` : '';
      box.lines.replaceChildren(...(active ? active.cache.lines.filter(Boolean).map((line) => {
        const shared = Boolean(active.peer?.cache.find(line.base));
        const state = line.dirty ? t.modified : shared ? t.shared : t.alone;
        return el('li', { class: line.dirty ? 'cores__modified' : shared ? 'cores__shared' : '', text: `${hex(line.base)} ${s[areaOf(line.base)]}, ${state}` });
      }) : []));
    });
  };
  return { draw };
};
