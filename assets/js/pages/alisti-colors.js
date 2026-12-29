/*
  Alisti Colors

  Copyright (c) 2026, Augusto Damasceno.
  All rights reserved.

  SPDX-License-Identifier: BSD-2-Clause
*/
/* The Colors menu of the Alisti page: it picks one of the palettes of _data/alisti_colors.json. The choice stays in this
   browser (localStorage, key alisti-colors). The rules of each palette are in _includes/apps/alisti-colors.html, which also
   sets the one kept before the page shows. Original is the look of the site, and has no data-colors.
   ids: alisti-colors (the button), alisti-colors-list and alisti-color-data (the palettes, as JSON). */
window.AlistiColors = (() => {
  'use strict';
  const KEY = 'alisti-colors';
  const $ = (id) => document.getElementById(id);

  // changed(palette): what the page does once the colors are others. Gives { now(): the palette in use }.
  const create = ({ changed }) => {
    const all = JSON.parse($('alisti-color-data').textContent);
    const html = document.documentElement;
    const list = $('alisti-colors-list');
    const now = () => all.find((c) => c.id === html.dataset.colors) || all[0];
    const mark = () => {
      const { id, colors } = now();
      for (const item of list.querySelectorAll('[data-colors]')) item.setAttribute('aria-checked', String(item.dataset.colors === id));
      // The color of the bar of the browser on a phone.
      document.querySelector('meta[name="theme-color"]').content = colors.page;
    };
    const pick = (id) => {
      if (id === now().id) return;
      if (id === all[0].id) delete html.dataset.colors;
      else html.dataset.colors = id;
      try {
        if (id === all[0].id) localStorage.removeItem(KEY);
        else localStorage.setItem(KEY, id);
      } catch { /* private mode */ }
      mark();
      changed(now());
    };
    // The menu stays open, to try one after another.
    globalThis.AlistiScreen.dropdown($('alisti-colors'), list, { picked: (item) => { pick(item.dataset.colors); return true; } });
    mark();
    return { now };
  };

  return { create };
})();
