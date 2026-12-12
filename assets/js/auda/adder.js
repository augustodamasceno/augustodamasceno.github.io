/*
  Auda Adder

  Copyright (c) 2026, Augusto Damasceno.
  All rights reserved.

  SPDX-License-Identifier: BSD-2-Clause
*/
/* Auda ALU panel: an adder of 8 bits made of logic gates. The carry goes from one bit to the next. */
import { button, el, field, option, svg } from './dom.js';

const BITS = 8;

// Full adder of one bit: every wire of the circuit.
export const fullAdder = (a, b, carry) => {
  const x = a ^ b;
  const g = a & b;
  const p = x & carry;
  return { a, b, carry, x, sum: x ^ carry, g, p, out: g | p };
};
export const addBits = (a, b, subtract) => {
  const out = [];
  let carry = subtract ? 1 : 0;
  for (let i = 0; i < BITS; i++) {
    const wires = fullAdder((a >> i) & 1, ((b >> i) & 1) ^ (subtract ? 1 : 0), carry);
    out.push(wires);
    carry = wires.out;
  }
  return out;
};

export const createAdder = (root, { s, fill }) => {
  const t = s.adder;
  let done = 0;                // bits already added
  let alu = null;
  const number = (value) => el('input', { type: 'number', class: 'lab__input', min: 0, max: 255, value, oninput: () => restart() });
  const a = number(83);
  const b = number(59);
  const op = el('select', { onchange: () => restart() }, option('+', '+'), option('-', '-'));
  const next = button(t.next, () => { done = Math.min(BITS, done + 1); draw(); });
  const all = button(t.all, () => { done = BITS; draw(); });
  const again = button(t.again, () => restart());
  const live = button(t.use_alu, () => {
    a.value = alu.a;
    b.value = alu.b;
    op.value = alu.op === 'SUB' ? '-' : '+';
    restart();
  });
  const view = el('div', { class: 'lab__scroll', tabindex: '0', role: 'group', 'aria-label': t.title });
  const circuit = el('div', { class: 'gates' });
  const result = el('p', { class: 'bits__what', role: 'status' });
  root.append(el('h3', { text: t.title }), el('p', { class: 'lab__note', text: t.text }),
    el('div', { class: 'lab__row' }, field('A', a), field(t.op, op), field('B', b)), el('div', { class: 'lab__row' }, next, all, again, live),
    view, result, el('h4', { text: t.circuit }), circuit);
  const valueOf = (input) => Math.max(0, Math.min(255, Math.floor(Number(input.value)) || 0));
  function restart() {
    done = 0;
    draw();
  }
  const drawCircuit = (w, i) => {
    const on = (bit) => (bit ? ' gate--on' : '');
    const wire = (bit, d) => svg('path', { class: `wire${bit ? ' wire--on' : ''}`, d });
    const gate = (x, y, name, bit) => svg('g', { class: `gate${on(bit)}` }, svg('rect', { x, y, width: 54, height: 30, rx: 6 }), svg('text', { x: x + 27, y: y + 20, 'text-anchor': 'middle', text: name }));
    const label = (x, y, text, bit) => svg('text', { class: `gates__label${bit ? ' gates__label--on' : ''}`, x, y, text });
    const label2 = fill(t.circuit_text, { n: i, a: w.a, b: w.b, carry: w.carry, sum: w.sum, out: w.out });
    circuit.replaceChildren(svg('svg', { viewBox: '0 0 400 190', role: 'img', 'aria-label': label2 },
      wire(w.a, 'M40 30H90M60 30V128H150'), wire(w.b, 'M40 48H90M75 48V142H150'),
      wire(w.x, 'M144 39H230M180 39V84H230'), wire(w.carry, 'M40 98H230M200 98V54H230'),
      wire(w.sum, 'M284 46H350'), wire(w.p, 'M284 91H300V128H306'), wire(w.g, 'M204 135H306V142'), wire(w.out, 'M360 135H372'),
      gate(90, 24, 'XOR', w.x), gate(230, 32, 'XOR', w.sum), gate(230, 76, 'AND', w.p), gate(150, 120, 'AND', w.g), gate(306, 120, 'OR', w.out),
      label(8, 34, `A ${w.a}`, w.a), label(8, 53, `B ${w.b}`, w.b), label(8, 103, `C ${w.carry}`, w.carry), label(354, 51, `S ${w.sum}`, w.sum), label(372, 140, w.out, w.out), svg('text', { class: `gates__label${w.out ? ' gates__label--on' : ''}`, x: 384, y: 174, 'text-anchor': 'end', text: t.carry_out })));
  };
  function draw(world) {
    if (world) {
      const last = world.cpu?.sum;
      const small = (n) => Number.isInteger(n) && n >= 0 && n <= 255;
      if (last && small(last.a) && small(last.b)) alu = last;
    }
    live.disabled = !alu;
    const subtract = op.value === '-';
    const wires = addBits(valueOf(a), valueOf(b), subtract);
    const order = [...wires.keys()].reverse();
    const row = (name, text, className = '') => el('tr', { class: className }, el('th', { scope: 'row', text: name }), ...order.map((i) => el('td', { class: i === done ? 'adder__now' : '', text: text(i) })));
    view.replaceChildren(el('table', { class: 'adder' }, el('caption', { class: 'visually-hidden', text: t.title }),
      el('thead', {}, el('tr', {}, el('th', { scope: 'col', text: t.bit }), ...order.map((i) => el('th', { scope: 'col', text: String(i) })))),
      el('tbody', {}, row(t.carry_in, (i) => (i <= done ? String(wires[i].carry) : '·'), 'adder__carry'), row('A', (i) => String(wires[i].a)), row(subtract ? t.not_b : 'B', (i) => String(wires[i].b)),
        row(t.sum, (i) => (i < done ? String(wires[i].sum) : '·'), 'adder__sum'))));
    next.disabled = done === BITS;
    const sum = wires.reduce((n, w, i) => n + w.sum * 2 ** i, 0);
    const over = subtract ? !wires[BITS - 1].out : Boolean(wires[BITS - 1].out);
    result.textContent = done < BITS ? fill(t.progress, { n: done }) : fill(over ? t.overflow : t.result, { value: sum });
    drawCircuit(wires[Math.min(done, BITS - 1)], Math.min(done, BITS - 1));
  }
  return { draw };
};
