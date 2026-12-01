/* Copyright (c) 2026 Augusto Damasceno
   SPDX-License-Identifier: BSD-2-Clause */
/* Auda tree: draws the abstract syntax tree of the code that is running. */
const NS = 'http://www.w3.org/2000/svg';
const NODE_LIMIT = 250;
const CHAR = 7.3;
const ROW = 40;
const HEIGHT = 24;
const GAP = 12;
const SYMBOLS = { ADD: '+', SUB: '-', MUL: '*', DIV: '/', MOD: '%', POW: '^', LT: '<', LE: '<=', GT: '>', GE: '>=', EQ: '==', NE: '!=', AND: 'and', OR: 'or', NEG: '-', NOT: 'not' };

// `s` has the texts of the tree.
export const createTree = (root, s) => {
  const view = root.querySelector('.ast__view');
  const empty = root.querySelector('.ast__empty');
  const name = root.querySelector('.ast__name');
  const save = root.querySelector('.ast__save');
  let drawn;                   // undefined until the first picture
  let groups = new Map();      // node -> group of the picture

  const children = (e) => {
    switch (e.kind) {
      case 'program': case 'block': return e.body;
      case 'def': return [e.body];
      case 'while': return [e.test, e.body];
      case 'for': return [e.from, e.to, e.body];
      case 'ifs': return e.no ? [e.test, e.yes, e.no] : [e.test, e.yes];
      case 'return': case 'assign': case 'show': case 'unary': return [e.value];
      case 'setIndex': return [e.list, e.index, e.value];
      case 'list': return e.items;
      case 'index': return [e.list, e.index];
      case 'binary': return [e.left, e.right];
      case 'if': return [e.test, e.yes, e.no];
      case 'call': return [e.callee, ...e.args];
      default: return [];
    }
  };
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
    const kids = children(e).map(measure);
    const own = text.length * CHAR + 16;
    const inner = kids.reduce((n, k) => n + k.width, 0) + GAP * Math.max(0, kids.length - 1);
    return { node: e, text, kids, own, inner, width: Math.max(own, inner) };
  };
  const place = (box, left, depth, out) => {
    box.x = left + box.width / 2;
    box.y = depth * ROW + HEIGHT / 2 + 2;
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
  const spoken = (box) => (box.kids.length ? `${box.text} (${box.kids.map(spoken).join(', ')})` : box.text);

  const build = (code) => {
    groups = new Map();
    view.replaceChildren();
    name.textContent = code ? code.name : '';
    const tooBig = Boolean(code) && count(code.tree, NODE_LIMIT) > NODE_LIMIT;
    empty.hidden = Boolean(code) && !tooBig;
    empty.textContent = tooBig ? s.too_big : s.empty;
    save.hidden = !code || tooBig;
    if (!code || tooBig) return;
    // One statement alone does not need the program above it.
    const top = measure(code.tree.kind === 'program' && code.tree.body.length === 1 ? code.tree.body[0] : code.tree);
    const boxes = place(top, 2, 0, []);
    const width = top.width + 4;
    const height = Math.max(...boxes.map((b) => b.y)) + HEIGHT / 2 + 2;
    const svg = make('svg', { viewBox: `0 0 ${width} ${height}`, width, height, role: 'img', 'aria-label': spoken(top), class: 'ast__svg' });
    for (const b of boxes) for (const k of b.kids) svg.append(make('path', { class: 'ast__edge', d: `M${b.x} ${b.y + HEIGHT / 2}L${k.x} ${k.y - HEIGHT / 2}` }));
    for (const b of boxes) {
      const g = make('g', { class: 'ast__node' });
      const text = make('text', { x: b.x, y: b.y + 4, 'text-anchor': 'middle' });
      text.textContent = b.text;
      g.append(make('rect', { x: b.x - b.own / 2, y: b.y - HEIGHT / 2, width: b.own, height: HEIGHT, rx: 6 }), text);
      svg.append(g);
      groups.set(b.node, { g, x: b.x, y: b.y });
    }
    view.append(svg);
  };

  // `stages` has the instruction in each stage. The colors are the ones of the pipeline.
  const draw = (code, stages = {}) => {
    if (code !== drawn) {
      build(code);
      drawn = code;
    }
    for (const { g } of groups.values()) g.setAttribute('class', 'ast__node');
    // Execute comes last, so it wins when one node is in two stages.
    for (const stage of ['fetch', 'decode', 'execute']) {
      const at = groups.get(stages[stage]?.node);
      if (at) at.g.setAttribute('class', `ast__node ast__node--on ast__node--${stage}`);
      if (at && stage === 'execute') {
        if (at.x < view.scrollLeft + 30 || at.x > view.scrollLeft + view.clientWidth - 30) view.scrollLeft = at.x - view.clientWidth / 2;
        if (at.y < view.scrollTop + 10 || at.y > view.scrollTop + view.clientHeight - 20) view.scrollTop = at.y - view.clientHeight / 2;
      }
    }
  };
  return { draw, get svg() { return view.firstElementChild; }, get name() { return name.textContent; } };
};
