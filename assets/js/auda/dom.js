/*
  Auda Dom

  Copyright (c) 2026, Augusto Damasceno.
  All rights reserved.

  SPDX-License-Identifier: BSD-2-Clause
*/
/* Helpers to make elements. */
const NS = 'http://www.w3.org/2000/svg';
const setAll = (el, attributes) => {
  for (const [k, v] of Object.entries(attributes)) {
    if (k === 'text') el.textContent = v;
    else if (k === 'onclick' || k === 'onchange' || k === 'oninput') el.addEventListener(k.slice(2), v);
    else if (k in el && typeof v === 'boolean') el[k] = v;
    else if (v !== undefined && v !== null) el.setAttribute(k, v);
  }
};
export const el = (tag, attributes = {}, ...children) => {
  const node = document.createElement(tag);
  setAll(node, attributes);
  node.append(...children.filter((c) => c !== null && c !== undefined));
  return node;
};
export const svg = (tag, attributes = {}, ...children) => {
  const node = document.createElementNS(NS, tag);
  for (const [k, v] of Object.entries(attributes)) {
    if (k === 'text') node.textContent = v; else node.setAttribute(k, v);
  }
  node.append(...children);
  return node;
};
export const option = (value, text, selected = false) => el('option', { value, text, selected });
// A label with a control inside.
export const field = (text, control) => el('label', { class: 'lab__field' }, text, control);
// A table with a head. Each row is a list of texts or elements.
export const table = (caption, head, rows, className = '') => el('table', { class: `lab__table ${className}` },
  el('caption', { class: 'visually-hidden', text: caption }),
  el('thead', {}, el('tr', {}, ...head.map((h) => el('th', { scope: 'col', text: h })))),
  el('tbody', {}, ...rows.map((r) => el('tr', { class: r.className || '' }, ...(r.cells || r).map((c) => el('td', {}, c))))));
export const button = (text, onclick, className = 'auda__tool') => el('button', { type: 'button', class: className, text, onclick });
