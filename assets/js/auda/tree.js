/*
  Auda Tree

  Copyright (c) 2026, Augusto Damasceno.
  All rights reserved.

  SPDX-License-Identifier: BSD-2-Clause
*/
/* Auda tree: draws the abstract syntax tree of the code that is running. */
import { children, SYMBOLS } from './nodes.js';

const NS = 'http://www.w3.org/2000/svg';
const NODE_LIMIT = 250;
const CHAR = 7.3;
const ROW = 40;
const HEIGHT = 24;
const GAP = 12;
const NOTE = 13;               // more height for the notes
const NOTE_CHAR = 5.8;

// `s` has the texts of the tree.
export const createTree = (root, s) => {
  const view = root.querySelector('.ast__view');
  const empty = root.querySelector('.ast__empty');
  const name = root.querySelector('.ast__name');
  const save = root.querySelector('.ast__save');
  let drawn;                   // undefined until the first picture
  let shown;                   // the tree in it
  let noted;                   // its notes, or null
  let groups = new Map();      // node -> group of the picture

  const label = (e) => {
    let text;
    switch (e.kind) {
      case 'program': text = s.program; break;
      case 'def': text = `${e.name}(${e.params.join(', ')}) =`; break;
      case 'assign': text = `${e.name} =`; break;
      case 'setIndex': text = '[ ] ='; break;
      case 'show': text = s.show; break;
      case 'str': text = JSON.stringify(e.value); break;
      case 'num': case 'value': text = e.value === null ? 'nil' : String(e.value); break;
      case 'name': text = e.name; break;
      case 'list': text = '[ ]'; break;
      case 'index': text = '[i]'; break;
      case 'if': text = 'if then else'; break;
      case 'ifs': text = e.no ? 'if else' : 'if'; break;
      case 'for': text = `for ${e.name} =`; break;
      case 'block': text = '{ }'; break;
      case 'while': case 'return': case 'break': case 'continue': text = e.kind; break;
      case 'call': text = s.call; break;
      default: text = SYMBOLS[e.op];
    }
    return text.length > 18 ? `${text.slice(0, 17)}…` : text;
  };
  const count = (e, left) => {
    let n = 1;
    for (const c of children(e)) {
      if (n > left) return n;
      n += count(c, left - n);
    }
    return n;
  };
  // Width of each branch from the leaves up, then the position of each node from the root down.
  const measure = (e) => {
    const text = label(e);
    const note = noted?.has(e) ? s.notes[noted.get(e)] ?? '?' : '';
    const kids = children(e).map(measure);
    const own = Math.max(text.length * CHAR, note.length * NOTE_CHAR) + 16;
    const inner = kids.reduce((n, k) => n + k.width, 0) + GAP * Math.max(0, kids.length - 1);
    return { node: e, text, note, kids, own, inner, width: Math.max(own, inner) };
  };
  const place = (box, left, depth, out) => {
    box.x = left + box.width / 2;
    box.y = depth * (ROW + (noted ? NOTE : 0)) + HEIGHT / 2 + 2;
    out.push(box);
    let from = left + (box.width - box.inner) / 2;
    for (const k of box.kids) {
      place(k, from, depth + 1, out);
      from += k.width + GAP;
    }
    return out;
  };
  const make = (tag, attributes) => {
    const el = document.createElementNS(NS, tag);
    for (const [k, v] of Object.entries(attributes)) el.setAttribute(k, v);
    return el;
  };
  // The tree as text, for screen readers.
  const spoken = (box) => {
    const own = box.note ? `${box.text} ${box.note}` : box.text;
    return box.kids.length ? `${own} (${box.kids.map(spoken).join(', ')})` : own;
  };

  const build = (code, root) => {
    groups = new Map();
    view.replaceChildren();
    name.textContent = code ? code.name : '';
    const tooBig = Boolean(code) && count(root, NODE_LIMIT) > NODE_LIMIT;
    empty.hidden = Boolean(code) && !tooBig;
    empty.textContent = tooBig ? s.too_big : s.empty;
    save.hidden = !code || tooBig;
    if (!code || tooBig) return;
    // One statement alone does not need the program above it.
    const top = measure(root.kind === 'program' && root.body.length === 1 ? root.body[0] : root);
    const boxes = place(top, 2, 0, []);
    const width = top.width + 4;
    const down = HEIGHT / 2 + (noted ? NOTE : 0);
    const height = Math.max(...boxes.map((b) => b.y)) + down + 2;
    const svg = make('svg', { viewBox: `0 0 ${width} ${height}`, width, height, role: 'img', 'aria-label': spoken(top), class: 'ast__svg' });
    for (const b of boxes) for (const k of b.kids) svg.append(make('path', { class: 'ast__edge', d: `M${b.x} ${b.y + (b.note ? down : HEIGHT / 2)}L${k.x} ${k.y - HEIGHT / 2}` }));
    for (const b of boxes) {
      const g = make('g', { class: 'ast__node' });
      const text = make('text', { x: b.x, y: b.y + 4, 'text-anchor': 'middle' });
      text.textContent = b.text;
      g.append(make('rect', { x: b.x - b.own / 2, y: b.y - HEIGHT / 2, width: b.own, height: HEIGHT + (b.note ? NOTE : 0), rx: 6 }), text);
      if (b.note) {
        const note = make('text', { x: b.x, y: b.y + HEIGHT / 2 + 5, 'text-anchor': 'middle', class: `ast__note ast__note--${noted.get(b.node) ?? 'unknown'}` });
        note.textContent = b.note;
        g.append(note);
      }
      svg.append(g);
      groups.set(b.node, { g, x: b.x, y: b.y });
    }
    view.append(svg);
    // A wide tree starts at its root.
    view.scrollLeft = top.x - view.clientWidth / 2;
    view.scrollTop = 0;
  };

  // `stages` has the instruction in each stage. The colors are the ones of the pipeline.
  // `notes` gives a word for each node. With `whole`, the tree is the one before the optimizer.
  const draw = (code, stages = {}, { whole = false, notes = null } = {}) => {
    const root = code && (whole ? code.tree.old ?? code.tree : code.tree);
    if (code !== drawn || root !== shown || notes !== noted) {
      drawn = code;
      shown = root;
      noted = notes;
      build(code, root);
    }
    const find = (node) => {
      for (let n = node; n; n = n.old) if (groups.has(n)) return groups.get(n);
      return undefined;
    };
    for (const { g } of groups.values()) g.setAttribute('class', 'ast__node');
    // Execute comes last, so it wins when one node is in two stages.
    for (const stage of ['fetch', 'decode', 'execute']) {
      const at = find(stages[stage]?.node);
      if (at) at.g.setAttribute('class', `ast__node ast__node--on ast__node--${stage}`);
      if (at && stage === 'execute') {
        if (at.x < view.scrollLeft + 30 || at.x > view.scrollLeft + view.clientWidth - 30) view.scrollLeft = at.x - view.clientWidth / 2;
        if (at.y < view.scrollTop + 10 || at.y > view.scrollTop + view.clientHeight - 20) view.scrollTop = at.y - view.clientHeight / 2;
      }
    }
  };
  return { draw, get svg() { return view.firstElementChild; }, get name() { return name.textContent; } };
};
