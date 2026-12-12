/*
  Auda Tabs

  Copyright (c) 2026, Augusto Damasceno.
  All rights reserved.

  SPDX-License-Identifier: BSD-2-Clause
*/
/* Tabs of the right column. Arrow keys move between them. */
export const createTabs = (root, onChange) => {
  const tabs = [...root.querySelectorAll('[role="tab"]')];
  const panels = new Map(tabs.map((t) => [t.dataset.tab, document.getElementById(t.getAttribute('aria-controls'))]));
  let active = tabs[0].dataset.tab;
  const select = (name, focus = false) => {
    active = name;
    for (const t of tabs) {
      const on = t.dataset.tab === name;
      t.setAttribute('aria-selected', String(on));
      t.tabIndex = on ? 0 : -1;
      if (on && focus) t.focus();
      // Where the tabs scroll sideways, the one chosen comes into view.
      if (on && root.scrollWidth > root.clientWidth) {
        const box = root.getBoundingClientRect();
        const tab = t.getBoundingClientRect();
        root.scrollLeft += tab.left - box.left - (box.width - tab.width) / 2;
      }
      panels.get(t.dataset.tab).hidden = !on;
    }
    onChange(name);
  };
  root.addEventListener('click', (e) => {
    const tab = e.target.closest('[role="tab"]');
    if (tab) select(tab.dataset.tab);
  });
  root.addEventListener('keydown', (e) => {
    const at = tabs.indexOf(e.target);
    if (at < 0) return;
    const to = { ArrowRight: at + 1, ArrowLeft: at - 1, Home: 0, End: tabs.length - 1 }[e.key];
    if (to === undefined) return;
    e.preventDefault();
    select(tabs[(to + tabs.length) % tabs.length].dataset.tab, true);
  });
  return { select, get active() { return active; }, panel: (name) => panels.get(name) };
};
