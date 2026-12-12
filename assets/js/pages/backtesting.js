/*
  augustodamasceno.org Backtesting App

  Copyright (c) 2026, Augusto Damasceno.
  All rights reserved.

  SPDX-License-Identifier: BSD-2-Clause
*/
/* Backtesting time. */
(() => {
  const { $, s, num, unit, live, options } = App;
  const SECONDS = { years: 365.25 * 86400, months: 30.44 * 86400, weeks: 604800, days: 86400, hours: 3600, minutes: 60, seconds: 1 };
  // One value in its largest unit: 0.01 -> "10 milliseconds", 300 -> "5 minutes".
  const single = (sec) => {
    for (const [name, size] of [['day', 86400], ['hour', 3600], ['minute', 60], ['second', 1]]) if (sec >= size) return unit(sec / size, name, 3);
    if (sec >= 0.001) return unit(sec * 1000, 'millisecond', 2);
    return `${num(sec * 1e6, 2)} µs`;
  };
  // The first two or three non-zero parts: "2 hours, 5 minutes".
  const split = (sec, max) => {
    if (sec < 60) return single(sec);
    const parts = [];
    let rest = Math.round(sec);
    for (const [name, size] of [['year', SECONDS.years], ['day', 86400], ['hour', 3600], ['minute', 60], ['second', 1]]) {
      const n = Math.floor(rest / size);
      rest -= n * size;
      if (n) parts.push(unit(n, name));
      if (parts.length === max) break;
    }
    return parts.join(', ');
  };
  const steps = [0.001, 0.01, 0.1, 1, 5, 60, 300, 900, 3600, 86400];
  for (const id of ['granularity', 'reference']) options($(id), steps.map((x) => [x, single(x)]), 0.001);
  options($('dataDuration'), steps.filter((x) => x !== 5).map((x) => [x, single(x)]), 3600);
  options($('execUnit'), s.exec_units.map((u) => [u.v, u.l]), 1);

  live($('form'), (v) => {
    const total = Object.entries(SECONDS).reduce((sum, [k, size]) => sum + v[k] * size, 0);
    if (!(total > 0)) return s.no_period;
    const granularity = Number(v.granularity);
    // The speed was measured at the reference granularity. Finer data means more points and more time.
    const seconds = (v.execTime * Number(v.execUnit) / Number(v.dataDuration)) * total * (Number(v.reference) / granularity);
    $('time').textContent = split(seconds, 2);
    $('total').textContent = split(total, 3);
    $('points').textContent = num(Math.floor(total / granularity + 1e-6), 0);
  });
})();
