/*
  augustodamasceno.org IEEE 754 App

  Copyright (c) 2026, Augusto Damasceno.
  All rights reserved.

  SPDX-License-Identifier: BSD-2-Clause
*/
/* IEEE 754 converter. */
(() => {
  const { $, s, fill, live } = App;
  const parse = (text) => {
    const x = text.trim().replace(',', '.').toLowerCase();
    if (x === '') return null;
    if (x === 'nan') return NaN;
    const inf = x.match(/^([+-]?)inf(inity)?$/);
    if (inf) return inf[1] === '-' ? -Infinity : Infinity;
    if (!/^[+-]?(\d+\.?\d*|\.\d+)(e[+-]?\d+)?$/.test(x)) return null;
    return Number(x);
  };
  const text = (n) => (Object.is(n, -0) ? '-0' : String(n));
  live($('form'), (v) => {
    const n = parse(v.value);
    if (n === null) return s.invalid;
    const single = v.precision === '32';
    const view = new DataView(new ArrayBuffer(8));
    if (single) view.setFloat32(0, n); else view.setFloat64(0, n);
    const bytes = Array.from({ length: single ? 4 : 8 }, (_, i) => view.getUint8(i));
    const bin = bytes.map((b) => b.toString(2).padStart(8, '0')).join('');
    const stored = single ? view.getFloat32(0) : view.getFloat64(0);
    const eBits = single ? 8 : 11;
    const bias = single ? 127 : 1023;
    const sign = bin[0];
    const exp = bin.slice(1, 1 + eBits);
    const frac = bin.slice(1 + eBits);
    const e = parseInt(exp, 2);
    $('b-sign').textContent = sign;
    $('b-exp').textContent = exp;
    $('b-frac').textContent = frac;
    $('hex').textContent = '0x' + bytes.map((b) => b.toString(16).toUpperCase().padStart(2, '0')).join('');
    $('stored').textContent = text(stored);
    const steps = [fill(s.step_sign, { sign, meaning: sign === '1' ? s.negative : s.positive })];
    if (e === 2 ** eBits - 1) {
      steps.push(fill(s.step_ones, { exp }), frac.includes('1') ? s.step_nan : s.step_inf);
    } else if (e === 0) {
      steps.push(fill(s.step_zeros, { exp }));
      if (frac.includes('1')) steps.push(s.step_sub, fill(s.step_frac, { frac, n: frac.length }), fill(s.step_sub_value, { sign, e: 1 - bias, value: text(stored) }));
      else steps.push(s.step_zero);
    } else {
      steps.push(fill(s.step_exp, { exp, e, bias, real: e - bias }), fill(s.step_frac, { frac, n: frac.length }), fill(s.step_value, { sign, e: e - bias, value: text(stored) }));
    }
    $('steps').replaceChildren(...steps.map((line) => {
      const li = document.createElement('li');
      li.className = 'mono-block';
      li.textContent = line;
      return li;
    }));
  });
})();
