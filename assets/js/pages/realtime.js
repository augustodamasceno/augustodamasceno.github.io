/*
  augustodamasceno.org Real-Time App

  Copyright (c) 2026, Augusto Damasceno.
  All rights reserved.

  SPDX-License-Identifier: BSD-2-Clause
*/
/* Peripheral timing. */
(() => {
  const { $, num, live } = App;
  const time = (sec) => {
    for (const [name, size] of [['s', 1], ['ms', 1e-3], ['µs', 1e-6]]) if (sec >= size * 0.9999999) return `${num(sec / size, 3)} ${name}`;
    return `${num(sec * 1e9, 3)} ns`;
  };
  const freq = (hz) => (hz >= 1e6 ? `${num(hz / 1e6)} MHz` : hz >= 1e3 ? `${num(hz / 1e3)} kHz` : `${num(hz)} Hz`);
  const set = (values) => { for (const [id, text] of Object.entries(values)) $(id).textContent = text; };
  // TOP is limited by the timer size. Runs before the form check.
  $('pwmBits').addEventListener('input', () => {
    const max = 2 ** Number($('pwmBits').value) - 1;
    $('pwmTop').max = max;
    if ($('pwmTop').valueAsNumber > max) $('pwmTop').value = max;
  });
  const ids = [...document.querySelectorAll('output')].map((o) => o.id);
  const run = live($('form'), (v) => {
    const bit = 1 / Number(v.baud);
    const frame = bit * (1 + Number(v.dataBits) + Number(v.stopBits));
    const tick = Number(v.pwmPrescaler) / v.pwmClock;
    const adc = v.adcClock / Number(v.adcPrescaler);
    const scl = 1 / Number(v.scl);
    set({
      usartBit: time(bit), usartByte: time(frame), usartTotal: time(frame * v.usartBytes),
      pwmFreq: freq(1 / (tick * (v.pwmTop + 1))), pwmPeriod: time(tick * (v.pwmTop + 1)), pwmTick: time(tick),
      adcFreq: freq(adc), adcOne: time(13 / adc), adcTotal: time((13 / adc) * v.adcSamples),
      i2cBit: time(scl), i2cByte: time(scl * 9), i2cTotal: time(scl * (2 + 9 + 9 * v.i2cBytes)),
    });
  });
  $('form').addEventListener('input', () => { if (!$('form').checkValidity()) ids.forEach((id) => { $(id).textContent = '—'; }); });
  run();
})();
