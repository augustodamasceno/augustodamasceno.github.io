/*
  augustodamasceno.org ATmega328P App

  Copyright (c) 2026, Augusto Damasceno.
  All rights reserved.

  SPDX-License-Identifier: BSD-2-Clause
*/
/* ATmega328P register filter. */
(() => {
  const { $, s, fill } = App;
  const list = [...$('regs').rows].map((row) => ({ row, text: row.textContent.toUpperCase(), cells: [...row.cells].map((c) => c.textContent.toUpperCase()) }));
  const run = () => {
    const q = $('filter').value.trim().toUpperCase();
    let n = 0;
    for (const { row, cells } of list) {
      row.hidden = !cells.some((c) => c.includes(q));
      if (!row.hidden) n++;
    }
    $('count').textContent = fill(s.count, { n, total: list.length });
  };
  $('filter').addEventListener('input', run);
  run();
})();
