/* Copyright (c) 2026 Augusto Damasceno
   SPDX-License-Identifier: BSD-2-Clause */
/* Auda code panel: the text of the line, its tokens and its instructions. The tree is below. */
import { tokenize } from './compiler.js';
import { codeAddr } from './cpu.js';
import { el } from './dom.js';

const LIMIT = 400;

export const createSource = (root, { s, fill, hex, instruction }) => {
  const t = s.source;
  const text = el('pre', { class: 'code__text' });
  const tokens = el('div', { class: 'code__tokens' });
  const list = el('ol', { class: 'code__list' });
  const empty = el('p', { class: 'lab__note', text: s.ast.empty });
  const body = el('div', {}, el('h4', { text: t.text }), text, el('h4', { text: t.tokens }), tokens, el('h4', { text: t.instructions }), list);
  const note = el('p', { class: 'lab__note', text: t.text_note });
  root.append(el('h3', { text: t.title }), note, empty, body);
  let drawn;
  let chips = [];
  let rows = [];
  const build = (code) => {
    chips = [];
    rows = [];
    empty.hidden = Boolean(code);
    body.hidden = !code;
    if (!code) return;
    text.textContent = code.src;
    const all = tokenize(code.src).filter((x) => x.kind !== 'end');
    chips = all.slice(0, LIMIT).map((x) => {
      const value = x.kind === 'str' ? JSON.stringify(x.value) : x.kind === 'num' ? x.text : code.src[x.pos] === '\n' ? '↵' : String(x.value);
      return { pos: x.pos, node: el('span', { class: `token token--${x.kind}`, title: t.kinds[x.kind], text: value }) };
    });
    tokens.replaceChildren(...chips.map((c) => c.node), ...(all.length > LIMIT ? [fill(s.more_items, { n: all.length - LIMIT })] : []));
    rows = code.ins.slice(0, LIMIT).map(() => el('li'));
    list.replaceChildren(...rows);
  };
  // `stages` has the instruction in each stage.
  const draw = (code, stages = {}) => {
    if (code !== drawn) {
      build(code);
      drawn = code;
    }
    if (!code) return;
    const now = stages.execute && code.ins.includes(stages.execute) ? stages.execute : null;
    chips.forEach((c) => c.node.classList.toggle('token--on', Boolean(now) && c.pos === now.pos));
    rows.forEach((li, i) => {
      const ins = code.ins[i];
      const at = ['execute', 'decode', 'fetch'].find((k) => stages[k] === ins);
      const line = `${hex(codeAddr(code, i))} ${instruction(ins)}`;
      if (li.textContent !== line) li.textContent = line;
      li.className = at ? `hw__row--${at}` : '';
      if (at === 'execute' && (li.offsetTop < list.scrollTop || li.offsetTop > list.scrollTop + list.clientHeight - 24)) list.scrollTop = li.offsetTop - list.clientHeight / 2;
    });
  };
  return { draw };
};
