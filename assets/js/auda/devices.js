/*
  Auda Devices

  Copyright (c) 2026, Augusto Damasceno.
  All rights reserved.

  SPDX-License-Identifier: BSD-2-Clause
*/
/* Auda screen panel: pixels and keyboard in memory, and the interrupts. */
import { button, el } from './dom.js';
import { Fn, IO, ioAddr, SCREEN } from './machine.js';

// The palette of the site, so the colors of the pixels are the same ones.
const COLORS = ['bg', 'text', 'purple', 'pink', 'green', 'warning', 'text-muted', 'border-strong'];
const KEYS = { ArrowLeft: 37, ArrowUp: 38, ArrowRight: 39, ArrowDown: 40, ' ': 32, Enter: 13 };
export const keyCode = (key) => KEYS[key] ?? (key.length === 1 ? key.toUpperCase().charCodeAt(0) : 0);

export const createDevices = (root, { s, fill, hex, cellText, press }) => {
  const t = s.screen;
  const canvas = el('canvas', { width: SCREEN.width, height: SCREEN.height, class: 'screen__pixels', tabindex: '0', role: 'application', 'aria-label': t.label });
  const ctx = canvas.getContext('2d');
  const style = getComputedStyle(document.documentElement);
  const colors = COLORS.map((name) => style.getPropertyValue(`--color-${name}`).trim());
  const pad = el('div', { class: 'screen__pad' });
  for (const [key, text, name] of [['ArrowUp', '↑', t.up], ['ArrowDown', '↓', t.down], ['ArrowLeft', '←', t.left], ['ArrowRight', '→', t.right], [' ', '␣', t.space]]) {
    const b = button(text, null);
    b.setAttribute('aria-label', name);
    b.addEventListener('pointerdown', () => press(keyCode(key)));
    // The screen keeps the focus, so the keyboard goes on working.
    b.addEventListener('mousedown', (e) => e.preventDefault());
    for (const ev of ['pointerup', 'pointerleave', 'pointercancel']) b.addEventListener(ev, () => press(0));
    // Keyboard and screen readers send only a click.
    b.addEventListener('click', (e) => {
      if (e.detail !== 0) return;
      press(keyCode(key));
      setTimeout(() => press(0), 120);
    });
    pad.append(b);
  }
  const list = el('dl', { class: 'screen__devices' });
  root.append(el('h3', { text: t.title }), el('p', { class: 'lab__note', text: t.text }), el('div', { class: 'screen' }, canvas, pad), el('p', { class: 'lab__note', text: t.keys }), list);
  canvas.addEventListener('keydown', (e) => {
    const code = keyCode(e.key);
    if (!code || e.ctrlKey || e.metaKey || e.altKey) return;
    e.preventDefault();
    if (!e.repeat) press(code);
  });
  canvas.addEventListener('keyup', (e) => { if (keyCode(e.key)) press(0); });
  canvas.addEventListener('blur', () => press(0));

  const draw = ({ machine }) => {
    for (let i = 0; i < SCREEN.width * SCREEN.height; i++) {
      // memset may leave any number in a pixel.
      const v = machine.io[i];
      ctx.fillStyle = colors[Number.isInteger(v) && v >= 0 ? v % colors.length : 0];
      ctx.fillRect(i % SCREEN.width, Math.floor(i / SCREEN.width), 1, 1);
    }
    const row = (i, name, value) => el('div', {}, el('dt', { text: `${hex(ioAddr(i))} ${name}` }), el('dd', { text: value }));
    const vector = (v) => (v instanceof Fn ? cellText(v) : t.nobody);
    const period = machine.io[IO.period];
    list.replaceChildren(
      row(IO.key, t.key, String(machine.io[IO.key])),
      row(IO.period, t.period, period >= 1 ? fill(t.count, { n: Math.min(machine.ticks, period), total: period }) : t.stopped),
      row(IO.timer, t.timer, vector(machine.io[IO.timer])),
      row(IO.onkey, t.onkey, vector(machine.io[IO.onkey])),
      el('div', {}, el('dt', { text: t.now }), el('dd', { class: machine.inInterrupt ? 'lab__best' : '', text: machine.inInterrupt ? t.inside : t.outside })));
  };
  const reveal = () => canvas.parentElement.scrollIntoView({ block: 'nearest' });
  const focus = () => canvas.focus({ preventScroll: true });
  return { draw, reveal, focus };
};
