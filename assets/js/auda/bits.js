/*
  Auda Bits

  Copyright (c) 2026, Augusto Damasceno.
  All rights reserved.

  SPDX-License-Identifier: BSD-2-Clause
*/
/* Auda bits panel: the 64 bits of one memory cell. In a number, each bit can be changed. */
import { assemble } from './assembler.js';
import { button, el, field } from './dom.js';
import { Fn, Meta, Ref } from './machine.js';

const view = new DataView(new ArrayBuffer(8));
const bitsOf = (cell) => {
  if (typeof cell === 'number') view.setFloat64(0, cell);
  else {
    view.setBigUint64(0, 0n);
    if (typeof cell === 'boolean') view.setUint8(7, cell ? 1 : 0);
    else if (cell instanceof Ref || cell instanceof Fn) view.setUint32(4, cell.addr);
    else if (cell instanceof Uint8Array) cell.forEach((b, i) => view.setUint8(i, b));
  }
  return Array.from({ length: 64 }, (_, i) => (view.getUint8(i >> 3) >> (7 - (i & 7))) & 1);
};
const numberOf = (bits) => {
  bits.forEach((b, i) => { view.setUint8(i >> 3, (view.getUint8(i >> 3) & ~(1 << (7 - (i & 7)))) | (b << (7 - (i & 7)))); });
  return view.getFloat64(0);
};

// `cellAt` reads a cell, `change` writes a number in it.
export const createBits = (root, { s, fill, hex, cellText, cellAt, change, codes }) => {
  const t = s.bits;
  let addr = 0x1000;
  const input = el('input', { type: 'text', class: 'lab__input', value: hex(addr), spellcheck: 'false', autocomplete: 'off', size: 8 });
  const form = el('form', { class: 'lab__row' }, field(t.address, input), button(t.show, null));
  form.querySelector('button').type = 'submit';
  const what = el('p', { class: 'bits__what', role: 'status' });
  const message = el('p', { class: 'lab__note terminal__error' });
  const grid = el('div', { class: 'bits' });
  const parts = el('dl', { class: 'bits__parts' });
  const squares = Array.from({ length: 64 }, (_, i) => {
    const b = button('0', () => flip(i), `bit bit--${i === 0 ? 'sign' : i < 12 ? 'exponent' : 'fraction'}`);
    grid.append(b);
    return b;
  });
  root.append(el('h3', { text: t.title }), el('p', { class: 'lab__note', text: t.text }), form, what, grid, message, parts);

  form.addEventListener('submit', (e) => {
    e.preventDefault();
    const text = input.value.trim();
    const n = /^0x[0-9a-f]+$/i.test(text) || /^\d+$/.test(text) ? Number(text) : NaN;
    if (n % 8 !== 0 || cellAt(n) === null) message.textContent = fill(s.errors.badAddress, { addr: text });
    else show(n);
  });
  function flip(i) {
    const { cell } = cellAt(addr);
    if (typeof cell !== 'number') return;
    const bits = bitsOf(cell);
    bits[i] ^= 1;
    const value = numberOf(bits);
    if (Number.isFinite(value)) change(addr, value);
    message.textContent = Number.isFinite(value) ? '' : t.not_finite;
    draw();
  }
  // The bytes of an instruction in the memory, as the assembler makes them.
  const codeBytes = (cell) => {
    if (!(cell instanceof Meta) || cell.kind !== 'code') return null;
    const code = [...codes().values()].find((c) => c.ins.includes(cell.data));
    return code ? assemble(code.unit).codes[code.unit.indexOf(code)].rows[code.ins.indexOf(cell.data)].bytes : null;
  };
  function draw() {
    const found = cellAt(addr);
    const cell = found?.cell;
    const bytes = codeBytes(cell);
    const bits = bitsOf(bytes ?? cell);
    const isNumber = typeof cell === 'number';
    const kind = cell === undefined ? s.free : isNumber ? t.number : cell === null ? 'nil' : typeof cell === 'boolean' ? t.bool : cell instanceof Ref || cell instanceof Fn ? t.pointer : cell instanceof Uint8Array ? t.bytes : bytes ? t.instruction : t.machine;
    what.textContent = `${hex(addr)} ${kind}${cell === undefined || cell === null ? '' : `, ${cellText(cell) || cell.kind || ''}`}`;
    grid.hidden = (cell instanceof Meta && !bytes) || cell === undefined || cell === null;
    grid.classList.toggle('bits--plain', !isNumber);
    squares.forEach((b, i) => {
      b.textContent = bits[i];
      b.disabled = !isNumber;
      const part = i === 0 ? t.sign : i < 12 ? t.exponent : t.fraction;
      b.setAttribute('aria-label', isNumber ? fill(t.bit, { n: 63 - i, part, value: bits[i] }) : fill(t.plain_bit, { n: 63 - i, value: bits[i] }));
      b.setAttribute('aria-pressed', String(bits[i] === 1));
    });
    parts.hidden = !isNumber;
    if (!isNumber) return;
    const exponent = parseInt(bits.slice(1, 12).join(''), 2);
    const fraction = bits.slice(12).reduce((sum, b, i) => sum + b * 2 ** -(i + 1), 0);
    const pow = exponent === 0 ? -1022 : exponent - 1023;
    const row = (className, name, value) => el('div', { class: className }, el('dt', { text: name }), el('dd', { text: value }));
    parts.replaceChildren(
      row('bits__sign', t.sign, bits[0] ? '-' : '+'),
      row('bits__exponent', t.exponent, `${exponent} - 1023 = ${exponent - 1023}`),
      row('bits__fraction', t.fraction, String((exponent === 0 ? 0 : 1) + fraction)),
      row('', t.value, `${bits[0] ? '-' : ''}${(exponent === 0 ? 0 : 1) + fraction} × 2^${pow} = ${Object.is(cell, -0) ? '-0' : cell}`));
  }
  function show(to) {
    addr = to;
    input.value = hex(addr);
    message.textContent = '';
    draw();
  }
  return { draw, show };
};
