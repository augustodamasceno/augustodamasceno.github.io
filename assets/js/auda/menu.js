/*
  Auda Menu

  Copyright (c) 2026, Augusto Damasceno.
  All rights reserved.

  SPDX-License-Identifier: BSD-2-Clause
*/
/* A menu that opens under a button. Arrow keys move in it, and Escape closes it. */
import { el } from './dom.js';

// `items` are { name, text }, and `choose` gets the name of the one picked.
export const createMenu = (opener, list, items, choose) => {
  const rows = items.map(({ name, text }) => {
    const row = el('button', { type: 'button', role: 'menuitem', tabindex: '-1', class: 'menu__item' }, el('span', { class: 'menu__name', text: name }), ' ', el('span', { class: 'menu__text', text }));
    row.addEventListener('click', () => {
      close();
      choose(name);
    });
    return row;
  });
  list.append(...rows);
  const open = (at = 0) => {
    list.hidden = false;
    opener.setAttribute('aria-expanded', 'true');
    rows.at(at).focus();
  };
  const close = (focus = true) => {
    if (list.hidden) return false;
    list.hidden = true;
    opener.setAttribute('aria-expanded', 'false');
    if (focus) opener.focus({ preventScroll: true });
    return true;
  };
  opener.addEventListener('click', () => { if (!close()) open(); });
  opener.addEventListener('keydown', (e) => {
    if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp') return;
    e.preventDefault();
    open(e.key === 'ArrowDown' ? 0 : -1);
  });
  list.addEventListener('keydown', (e) => {
    const at = rows.indexOf(document.activeElement);
    const to = { ArrowDown: at + 1, ArrowUp: at - 1, Home: 0, End: rows.length - 1 }[e.key];
    if (to !== undefined) rows[(to + rows.length) % rows.length].focus();
    else if (e.key === 'Escape') close();
    else return;
    e.preventDefault();
    e.stopPropagation();
  });
  // A click or the focus somewhere else closes it.
  document.addEventListener('pointerdown', (e) => { if (!list.contains(e.target) && !opener.contains(e.target)) close(false); });
  list.addEventListener('focusout', (e) => { if (e.relatedTarget && !list.contains(e.relatedTarget) && e.relatedTarget !== opener) close(false); });
  return { close };
};
