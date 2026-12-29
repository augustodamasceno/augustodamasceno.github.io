/*
  Alisti Calculator

  Copyright (c) 2026, Augusto Damasceno.
  All rights reserved.

  SPDX-License-Identifier: BSD-2-Clause
*/
/* The calculator of the Alisti page: a window on the whole screen, with large keys for a phone. alisti/src/calculator.js has
   the stack and the arithmetic. This file has the keys, the display, the letters that STO and RCL use in Memory, and the
   address: #calculator opens it, so a reload or a link comes back to it, and the back button of a phone closes it. The stack
   stays in this browser (localStorage, key alisti-calculator).
   ids: alisti-calc (the window), alisti-calc-open and alisti-calc-hint (the buttons that open it), and in the window
   alisti-calc-display, -angle, -shown, -count, -stack, -result, -said, -keys, -copy, -close, -sheet, -sheet-title, -choices and
   -cancel. */
window.AlistiCalculator = (() => {
  'use strict';
  const KEY = 'alisti-calculator';
  const HASH = '#calculator';
  const LETTERS = [...'ABCDEFGHIJKLMNOPQRSTUVWXYZ'];
  const NAMES = ['x', 'y', 'z', 't'];
  // The keys of a keyboard. A comma is the point of a number in Portuguese.
  const TYPED = { '.': 'dot', ',': 'dot', e: 'eex', E: 'eex', '+': 'add', '-': 'sub', '*': 'mul', '/': 'div', '^': 'pow', '!': 'fact', '%': 'percent', Enter: 'enter', Backspace: 'back', Delete: 'drop' };
  const $ = (id) => document.getElementById(id);
  const el = (tag, className, text) => {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text !== undefined) node.textContent = text;
    return node;
  };

  // texts: the calc texts of the page. errors: the messages of the command line. fill: puts values in a text. vars(): the
  // variables of Memory. run(line): runs a line on the command line.
  const create = ({ texts: s, errors, fill, vars, run }) => {
    const C = globalThis.Alisti.calculator;
    const box = $('alisti-calc');
    const stack = $('alisti-calc-stack');
    const said = $('alisti-calc-said');
    const sheet = $('alisti-calc-sheet');
    const keys = [...$('alisti-calc-keys').querySelectorAll('[data-key]')];
    const shift = { second: false, hyp: false };
    let leaving = false;
    let state = C.start();
    try { state = C.open(JSON.parse(localStorage.getItem(KEY))); } catch { /* nothing kept */ }

    const tell = (text, bad = false) => {
      said.textContent = text;
      said.classList.toggle('alisti-calc__said--bad', bad);
    };
    const why = (e) => {
      if (e.few) return e.few === 1 ? s.few_one : fill(s.few, { n: e.few });
      if (e.full) return fill(s.full, { n: e.full });
      if (e.none) return s.none;
      return s.errors[e.engine.code] || globalThis.Alisti.language.message(e.engine, errors);
    };
    // The last line of the display is for typing. While it is empty it shows only its cursor, and x is the number above it.
    // rose: ENTER sent a number to the stack, which shows it going up from that line.
    const draw = (rose = false) => {
      const all = C.whole(state);
      $('alisti-calc-angle').textContent = state.angle.toUpperCase();
      $('alisti-calc-shown').textContent = s.shown[state.shown];
      $('alisti-calc-count').textContent = all.length > 1 ? fill(s.count, { n: all.length }) : '';
      stack.replaceChildren(...all.map((v, i) => {
        const level = all.length - 1 - i;
        const text = level === 0 && state.entry ? state.entry : C.text(v, state.shown);
        const row = el('li', `alisti-calc__row${level ? '' : ' alisti-calc__row--x'}${level === 0 && state.entry ? ' alisti-calc__row--typing' : ''}${level === 0 && rose ? ' alisti-calc__row--rose' : ''}`);
        const value = el('span', 'alisti-calc__value', text);
        // A long number gets smaller letters, so it stays on one line as far as it can.
        if (level === 0 && text.length > 13) value.dataset.long = text.length > 19 ? '2' : '1';
        row.append(el('span', 'alisti-calc__name', NAMES[level] || String(level + 1)), value);
        return row;
      }));
      if (!all.length) stack.append(el('li', 'alisti-calc__empty', s.empty));
      if (!state.entry) {
        const line = el('li', 'alisti-calc__line');
        line.setAttribute('aria-hidden', 'true');
        stack.append(line);
      }
      // A screen reader says the result, and not each digit as it is typed.
      if (!state.entry) $('alisti-calc-result').textContent = all.length ? C.text(all.at(-1), state.shown) : '';
      stack.scrollTop = stack.scrollHeight;
    };
    // The keys show what they do now: after 2nd and hyp.
    const shifted = (b) => {
      const name = shift.second && b.dataset.second ? b.dataset.second : b.dataset.key;
      return shift.hyp && /^a?(sin|cos|tan)$/.test(name) ? `${name}h` : name;
    };
    const drawKeys = () => {
      for (const part of ['second', 'hyp']) $('alisti-calc-keys').classList.toggle(`alisti-calc__keys--${part}`, shift[part]);
      for (const b of keys) {
        if (b.dataset.key in shift) { b.setAttribute('aria-pressed', String(shift[b.dataset.key])); continue; }
        b.setAttribute('aria-label', shift.hyp && /h$/.test(shifted(b)) && s.hyp[shifted(b)] ? s.hyp[shifted(b)] : shift.second && b.dataset.second ? b.dataset.secondName : b.dataset.name);
      }
    };
    const unshift = () => {
      if (!shift.second && !shift.hyp) return;
      Object.assign(shift, { second: false, hyp: false });
      drawKeys();
    };
    const take = ({ state: next, error }, rose = false) => {
      state = next;
      try { localStorage.setItem(KEY, JSON.stringify(C.keep(state))); } catch { /* private mode */ }
      tell(error ? why(error) : '', Boolean(error));
      draw(rose && !error);
    };

    // ----- STO and RCL -----
    const closeSheet = () => {
      sheet.hidden = true;
      $('alisti-calc-display').focus({ preventScroll: true });
    };
    const openSheet = (title, choices, wide) => {
      $('alisti-calc-sheet-title').textContent = title;
      $('alisti-calc-choices').className = `alisti-calc__choices${wide ? ' alisti-calc__choices--wide' : ''}`;
      $('alisti-calc-choices').replaceChildren(...choices.map(({ name, text, pick }) => {
        const b = el('button', 'alisti-calc__key', name);
        b.type = 'button';
        if (text !== undefined) b.append(' ', el('span', 'alisti-calc__value', text));
        b.addEventListener('click', () => { closeSheet(); pick(); });
        return b;
      }));
      sheet.hidden = false;
      $('alisti-calc-choices').firstElementChild.focus({ preventScroll: true });
    };
    // The numbers of Memory, by name. One that is an array, a text or anything else has no place on the stack.
    const numbers = () => vars().map((v) => ({ name: v.name, value: C.number(v.live) })).filter((v) => v.value !== null);
    const store = () => {
      const all = C.whole(state);
      if (!all.length) { tell(why({ few: 1 }), true); return; }
      const line = `${globalThis.Alisti.text.source(all.at(-1))};`;
      const used = new Map(vars().map((v) => [v.name, v]));
      // A dot marks a letter that has a value, which STO would replace.
      openSheet(LETTERS.some((name) => used.has(name)) ? `${s.sto} ${s.sto_used}` : s.sto, LETTERS.map((name) => ({
        name,
        text: used.has(name) ? '•' : undefined,
        pick: () => { run(`${name} = ${line}`); tell(fill(s.saved, { name })); },
      })), false);
    };
    const recall = () => {
      const list = numbers();
      if (!list.length) { tell(s.rcl_none, true); return; }
      openSheet(s.rcl, list.map(({ name, value }) => ({ name, text: C.text(value, state.shown), pick: () => take(C.put(state, value)) })), true);
    };

    // One key: a name of calculator.js, or one of the page.
    const act = (name) => {
      if (name in shift) { shift[name] = !shift[name]; tell(''); drawKeys(); return; }
      unshift();
      if (name === 'sto') store();
      else if (name === 'rcl') recall();
      else take(C.press(state, name), name === 'enter');
    };
    $('alisti-calc-keys').addEventListener('click', (e) => {
      // The letters of STO cover some of the keys. A click on one still in sight only closes them.
      if (!sheet.hidden) { closeSheet(); return; }
      const b = e.target.closest('[data-key]');
      if (!b) return;
      act(shifted(b));
      // After a click or a touch, Enter on a keyboard is the ENTER of the calculator, and does not press this key again.
      if (e.detail > 0 && sheet.hidden) $('alisti-calc-display').focus({ preventScroll: true });
    });
    $('alisti-calc-cancel').addEventListener('click', closeSheet);

    // ----- the window and the address -----
    const show = () => {
      if (box.open) return;
      sheet.hidden = true;
      tell('');
      box.showModal();
      draw();
      $('alisti-calc-display').focus({ preventScroll: true });
    };
    const plain = () => { try { window.history.replaceState(null, '', `${location.pathname}${location.search}`); } catch { /* the address stays */ } };
    const open = () => {
      if (location.hash !== HASH) try { window.history.pushState({ calculator: true }, '', HASH); } catch { /* the address stays */ }
      show();
    };
    // The step that open added to the history goes away with the window. The address changes a moment after back(), and the
    // window says close before that, so leaving keeps it at one step.
    const close = () => {
      if (box.open) box.close();
      if (location.hash !== HASH || leaving) return;
      if (window.history.state && window.history.state.calculator) {
        leaving = true;
        window.history.back();
      } else plain();
    };
    window.addEventListener('popstate', () => {
      leaving = false;
      if (location.hash === HASH) show();
      else if (box.open) box.close();
    });
    // The browser may close the window by itself, as with the back button of a phone.
    box.addEventListener('close', () => { if (location.hash === HASH) close(); });
    box.addEventListener('cancel', (e) => {
      e.preventDefault();
      if (sheet.hidden) close(); else closeSheet();
    });
    for (const id of ['alisti-calc-open', 'alisti-calc-hint']) $(id).addEventListener('click', open);
    $('alisti-calc-close').addEventListener('click', close);

    // ----- the keyboard and the clipboard -----
    // The whole page listens, since a click between two keys leaves the focus on no button. While the window is open, no
    // other part of the page gets the keys.
    document.addEventListener('keydown', (e) => {
      if (!box.open) return;
      e.stopPropagation();
      if (e.key === 'Escape') {
        e.preventDefault();
        if (sheet.hidden) close(); else closeSheet();
        return;
      }
      if (!sheet.hidden || e.altKey) return;
      const letter = e.key.toLowerCase();
      if (e.ctrlKey || e.metaKey) {
        if (letter !== 'z' && letter !== 'y') return;
        e.preventDefault();
        act(letter === 'y' || e.shiftKey ? 'redo' : 'undo');
        return;
      }
      const key = /^\d$/.test(e.key) ? e.key : TYPED[e.key];
      // A button that Tab reached works with Enter, as any button.
      if (!key || (e.key === 'Enter' && e.target.closest('button'))) return;
      e.preventDefault();
      act(key);
    }, true);
    // What goes to the clipboard is the whole number, however the display writes it.
    const exact = () => { const all = C.whole(state); return all.length ? C.text(all.at(-1), 'all') : null; };
    $('alisti-calc-copy').addEventListener('click', async () => {
      const text = exact();
      if (text === null) { tell(why({ few: 1 }), true); return; }
      try {
        await navigator.clipboard.writeText(text);
        tell(fill(s.copied, { text }));
      } catch { tell(s.copy_fail, true); }
    });
    document.addEventListener('copy', (e) => {
      if (!box.open) return;
      const text = exact();
      if (text === null || String(window.getSelection())) return;
      e.preventDefault();
      e.clipboardData.setData('text/plain', text);
      tell(fill(s.copied, { text }));
    });
    document.addEventListener('paste', (e) => {
      if (!box.open) return;
      e.preventDefault();
      const text = e.clipboardData.getData('text/plain').trim();
      if (/^[+-]?(\d+\.?\d*|\.\d+)(e[+-]?\d+)?$/i.test(text)) take(C.put(state, Number(text)));
      else tell(s.paste_bad, true);
    });

    drawKeys();
    if (location.hash === HASH) show();
  };

  return { create };
})();
