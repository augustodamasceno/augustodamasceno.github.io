/*
  Alisti Command Line

  Copyright (c) 2026, Augusto Damasceno.
  All rights reserved.

  SPDX-License-Identifier: BSD-2-Clause
*/
/* Alisti command line and workspace memory. Each line goes to alisti/src/engine.js. */
(() => {
  const { $, s, fill } = App;
  const { engine, literal, workspace, AlistiError } = Alisti;
  const consoleBox = document.querySelector('.alisti__console');
  const log = $('alisti-log');
  const form = $('alisti-form');
  const input = $('alisti-input');
  const ws = workspace.create();
  const history = [];
  let back = 0;

  const say = (text, className) => {
    const p = document.createElement('p');
    p.className = className;
    p.textContent = text;
    log.append(p);
  };
  const help = () => {
    const dl = document.createElement('dl');
    for (const item of s.help) {
      const row = document.createElement('div');
      const dt = document.createElement('dt');
      const dd = document.createElement('dd');
      dt.textContent = item.name;
      dd.textContent = item.text;
      row.append(dt, dd);
      dl.append(row);
    }
    log.append(dl);
    say(s.help_note, 'alisti__note');
  };

  // ----- memory tab -----
  const hex = (n, width) => n.toString(16).padStart(width, '0');
  const span = (className, text) => {
    const el = document.createElement('span');
    el.className = className;
    el.textContent = text;
    return el;
  };
  const showMemory = (changed) => {
    const vars = ws.list();
    $('alisti-vars').replaceChildren(...vars.map((v) => {
      const li = document.createElement('li');
      li.className = 'alisti__var' + (v.name === changed ? ' alisti__var--new' : '');
      li.append(
        span('alisti__name', v.name),
        span('alisti__value', literal.format(v.value)),
        span('alisti__addr', `0x${hex(v.address, 4)}`),
        span('alisti__bytes', v.bytes.map((b) => hex(b, 2)).join(' ')),
      );
      return li;
    }));
    $('alisti-empty').hidden = vars.length > 0;
    const size = $('alisti-size');
    size.hidden = !vars.length;
    size.textContent = fill(vars.length === 1 ? s.count_one : s.count_other, { n: vars.length, used: ws.used(), size: ws.size() });
  };

  // MATLAB's clear: clear deletes every variable, clear a b deletes a and b.
  const clear = (names) => {
    if (!names.length) {
      ws.clear();
      say(s.clear_all, 'alisti__note');
    } else {
      const missing = names.filter((name) => !ws.remove(name));
      const done = names.filter((name) => !missing.includes(name));
      if (done.length) say(fill(s.clear_done, { text: done.join(', ') }), 'alisti__note');
      if (missing.length) say(fill(s.clear_missing, { text: missing.join(', ') }), 'alisti__error');
    }
    showMemory();
  };

  // Commands have MATLAB's names: clc clears the screen, clear deletes variables, help lists what Alisti does.
  const CLEAR = /^clear((?:\s+[A-Za-z_][A-Za-z0-9_]*)*)$/;
  const run = (text) => {
    const command = text.trim();
    if (command === 'clc') { log.replaceChildren(); return; }
    say(`› ${text}`, 'alisti__echo');
    if (command === 'help') { help(); return; }
    const c = CLEAR.exec(command);
    if (c) { clear(c[1].trim().split(/\s+/).filter(Boolean)); return; }
    try {
      const { name, value } = engine.evaluate(text, ws);
      const shown = literal.format(value);
      say(name === 'ans' && !/^\s*ans\s*=/.test(text) ? `= ${shown}` : `${name} = ${shown}`, 'alisti__result');
      showMemory(name);
    } catch (e) {
      if (!(e instanceof AlistiError)) throw e;
      const code = e.code === 'arity' ? `arity${e.count}` : e.code;
      say(fill(s.errors[code], { text: e.text, col: e.pos + 1 }), 'alisti__error');
    }
  };

  form.addEventListener('submit', (e) => {
    e.preventDefault();
    const text = input.value;
    if (!text.trim()) return;
    if (history[history.length - 1] !== text) history.push(text);
    back = history.length;
    input.value = '';
    run(text);
    log.scrollTop = log.scrollHeight;
  });
  input.addEventListener('keydown', (e) => {
    const step = { ArrowUp: -1, ArrowDown: 1 }[e.key];
    if (!step || !history.length) return;
    e.preventDefault();
    back = Math.max(0, Math.min(history.length, back + step));
    input.value = history[back] ?? '';
    input.setSelectionRange(input.value.length, input.value.length);
  });
  // A click on the console goes to the input, unless it selects text.
  consoleBox.addEventListener('click', () => { if (!String(window.getSelection())) input.focus({ preventScroll: true }); });
  showMemory();
})();
