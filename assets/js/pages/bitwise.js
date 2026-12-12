/*
  augustodamasceno.org Bitwise App

  Copyright (c) 2026, Augusto Damasceno.
  All rights reserved.

  SPDX-License-Identifier: BSD-2-Clause
*/
/* Bitwise calculator. BigInt, so 32 and 64 bits are exact. */
(() => {
  const { $, s, fill, live } = App;
  const state = { A: 0n, B: 0n, R: 0n };
  let size = 16;
  const mask = () => (1n << BigInt(size)) - 1n;
  const OPS = {
    AND: (a, b) => a & b, OR: (a, b) => a | b, XOR: (a, b) => a ^ b,
    NOT_A: (a) => ~a, NOT_B: (a, b) => ~b,
    NAND: (a, b) => ~(a & b), NOR: (a, b) => ~(a | b), XNOR: (a, b) => ~(a ^ b),
    SHL: (a) => a << 1n, SHR: (a) => a >> 1n,
    ROL: (a) => (a << 1n) | (a >> BigInt(size - 1)),
    ROR: (a) => (a >> 1n) | (a << BigInt(size - 1)),
  };
  // The bit cells are created once per size and only updated after that, so focus stays in place.
  const build = () => {
    for (const name of ['A', 'B', 'R']) {
      $(`bits-${name}`).replaceChildren(...Array.from({ length: size }, (_, i) => {
        const bit = size - 1 - i;
        const el = document.createElement(name === 'R' ? 'div' : 'button');
        el.className = 'bit';
        el.title = `bit ${bit}`;
        if (name !== 'R') {
          el.type = 'button';
          el.setAttribute('aria-label', fill(s.bit, { bit, name }));
          el.addEventListener('click', () => { state[name] ^= 1n << BigInt(bit); run(); });
        } else {
          el.setAttribute('aria-hidden', 'true');
        }
        return el;
      }));
    }
  };
  const paint = (name) => {
    const bin = state[name].toString(2).padStart(size, '0');
    [...$(`bits-${name}`).children].forEach((el, i) => {
      el.textContent = bin[i];
      el.toggleAttribute('data-on', bin[i] === '1');
      if (name !== 'R') el.setAttribute('aria-pressed', String(bin[i] === '1'));
    });
    $(`hex-${name}`).textContent = '0x' + state[name].toString(16).toUpperCase().padStart(size / 4, '0');
    $(`dec-${name}`).textContent = state[name].toString();
    $(`bin-${name}`).textContent = bin.replace(/(.{8})(?=.)/g, '$1 ');
  };
  let built = 0;
  const run = live($('form'), (v) => {
    size = Number(v.size);
    if (built !== size) { build(); built = size; }
    state.A &= mask();
    state.B &= mask();
    state.R = OPS[v.op](state.A, state.B) & mask();
    ['A', 'B', 'R'].forEach(paint);
  });
  document.querySelectorAll('[data-random]').forEach((button) => button.addEventListener('click', () => {
    state[button.dataset.random] = BigInt.asUintN(size, crypto.getRandomValues(new BigUint64Array(1))[0]);
    run();
  }));
})();
