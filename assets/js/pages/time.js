/*
  augustodamasceno.org Time App

  Copyright (c) 2026, Augusto Damasceno.
  All rights reserved.

  SPDX-License-Identifier: BSD-2-Clause
*/
/* World clock, from the device clock and the browser time zones. */
(() => {
  const { lang } = App;
  const clocks = [...document.querySelectorAll('[data-zone]')].map((card) => ({
    time: card.querySelector('.clock__time'),
    date: card.querySelector('.clock__date'),
    fmtTime: new Intl.DateTimeFormat(lang, { timeZone: card.dataset.zone, hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23' }),
    fmtDate: new Intl.DateTimeFormat(lang, { timeZone: card.dataset.zone, weekday: 'long', day: 'numeric', month: 'long' }),
    fmtZone: new Intl.DateTimeFormat('en', { timeZone: card.dataset.zone, timeZoneName: 'shortOffset' }),
  }));
  const tick = () => {
    const now = new Date();
    for (const c of clocks) {
      c.time.textContent = c.fmtTime.format(now);
      const zone = c.fmtZone.formatToParts(now).find((p) => p.type === 'timeZoneName').value.replace('GMT', 'UTC');
      c.date.textContent = `${c.fmtDate.format(now)} · ${zone}`;
    }
    setTimeout(tick, 1000 - (Date.now() % 1000));
  };
  tick();
})();
