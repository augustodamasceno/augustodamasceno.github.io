/*
  augustodamasceno.org Print App

  Copyright (c) 2026, Augusto Damasceno.
  All rights reserved.

  SPDX-License-Identifier: BSD-2-Clause
*/
/* Photo print PPI. */
(() => {
  const { $, s, num, live } = App;
  live($('form'), (v) => {
    const ppi = Math.min(v.pxW / (v.cmW / 2.54), v.pxH / (v.cmH / 2.54));
    $('ppi').textContent = num(ppi, 1);
    $('quality').textContent = s.quality[ppi >= 300 ? 0 : ppi >= 200 ? 1 : ppi >= 150 ? 2 : 3];
  });
})();
