/*
  Alisti Calculator

  Copyright (c) 2026, Augusto Damasceno.
  All rights reserved.

  SPDX-License-Identifier: BSD-2-Clause
*/
/* The RPN calculator of the page: a stack of numbers and the keys that change it. The numbers come first and then the
 * operation, so 3 ENTER 4 + gives 7. Each operation is a line of Alisti, run by engine.js, so it gives what the command
 * line gives. Tests: alisti/tests/calculator.test.js and test_calculator.py.
 *
 * A state is plain data that no function here changes: press(state, key) gives a new one.
 *   stack: the numbers, the last one is x and the one before it is y. A number, or a complex 1x1 value of matrix.js.
 *   entry: the number being typed, as text, or ''. While there is one, it is x, and the stack begins at y.
 *   last: the x that the last operation used, or null.
 *   angle: 'rad' or 'deg'. shown: 'std', 'eng' or 'all', how text writes a number.
 *   past, next: what undo and redo go back to, { stack, entry, last } each.
 * The stack has no fixed height: it grows as numbers come, up to MOST, and an operation takes only what it needs. */
(function (A) {
  'use strict';
  const MOST = 100; // numbers on the stack
  const STEPS = 100; // steps that undo can take back
  const LONG = 32; // letters of the number being typed

  // What each key runs, with x and y. A pair is the line for radians and the one for degrees.
  const OPS = {
    add: 'y + x', sub: 'y - x', mul: 'y * x', div: 'y / x',
    sqrt: 'sqrt(x)', sq: 'x ^ 2', pow: 'y ^ x', root: 'nthroot(y, x)', inv: '1 / x', abs: 'abs(x)',
    ln: 'log(x)', exp: 'exp(x)', log: 'log10(x)', alog: '10 ^ x', log2: 'log2(x)', alog2: '2 ^ x',
    sin: ['sin(x)', 'sind(x)'], cos: ['cos(x)', 'cosd(x)'], tan: ['tan(x)', 'tand(x)'],
    asin: ['asin(x)', 'asin(x) * (180 / pi)'], acos: ['acos(x)', 'acos(x) * (180 / pi)'], atan: ['atan(x)', 'atan(x) * (180 / pi)'],
    atan2: ['atan2(y, x)', 'atan2(y, x) * (180 / pi)'],
    sinh: 'sinh(x)', cosh: 'cosh(x)', tanh: 'tanh(x)', asinh: 'asinh(x)', acosh: 'acosh(x)', atanh: 'atanh(x)',
    fact: 'factorial(x)', gamma: 'gamma(x)', ncr: 'nchoosek(y, x)', npr: 'nchoosek(y, x) * factorial(x)',
    mod: 'mod(y, x)', gcd: 'gcd(y, x)', hypot: 'hypot(y, x)', percent: 'y * x / 100', round: 'round(x)', floor: 'floor(x)',
    pi: 'pi', e: 'exp(1)', i: 'complex(0, 1)',
  };
  // 200 ENTER 10 percent leaves 200 under its 20, so that + gives 220.
  const KEEPS = new Set(['percent']);
  const SHOWN = ['std', 'eng', 'all'];
  const KEYS = [...'0123456789', 'dot', 'eex', 'neg', 'back', 'enter', 'drop', 'clear', 'swap', 'down', 'up', 'last', 'undo', 'redo', 'angle', 'shown', ...Object.keys(OPS)];

  const start = () => ({ stack: [], entry: '', last: null, angle: 'rad', shown: 'std', past: [], next: [] });

  // The value of a line with these variables.
  const compute = (line, vars) => {
    const ws = A.workspace.create();
    for (const [name, v] of Object.entries(vars)) ws.set(name, v);
    return A.engine.evaluate(line, ws).value;
  };
  // The number that was typed. An exponent with no digits yet counts as none.
  const read = (entry) => A.literal.read(entry.replace(/e-?$/, ''));
  // The numbers with the one being typed.
  const whole = ({ stack, entry }) => (entry ? [...stack, read(entry)] : stack);

  // The text of the number being typed, after one more key.
  const typed = (entry, key) => {
    const [front, power] = entry.split('e');
    if (key === 'neg') {
      const flip = (t) => (t.startsWith('-') ? t.slice(1) : `-${t}`);
      return power === undefined ? flip(front) : `${front}e${flip(power)}`;
    }
    if (entry.length >= LONG) return entry;
    if (key === 'dot') return power !== undefined || front.includes('.') ? entry : `${entry || '0'}.`;
    if (key === 'eex') return power !== undefined ? entry : `${entry || '1'}e`;
    // A zero in front goes: 0 and 5 make 5.
    return /^-?0$/.test(entry) ? entry.replace('0', key) : entry + key;
  };

  // The state after a key, as { state }, with error when the key could not do its work, and then the state is the same:
  // { few: n } when the key needs n numbers, { full: MOST }, { none: true } for LAST before any operation, or
  // { engine: the AlistiError }.
  const press = (state, key) => {
    const { stack, entry, last } = state;
    // A step that undo takes back.
    const step = (change) => ({ state: { ...state, entry: '', ...change, past: [...state.past.slice(1 - STEPS), { stack, entry, last }], next: [] } });
    const refuse = (error) => ({ state, error });
    const types = /^\d$/.test(key) || key === 'dot' || key === 'eex' || (key === 'neg' && entry);
    if (types) {
      if (!entry && stack.length >= MOST) return refuse({ full: MOST });
      return { state: { ...state, entry: typed(entry, key) } };
    }
    if (key === 'back' && entry) return { state: { ...state, entry: entry.slice(0, -1).replace(/^-$/, '') } };
    if (key === 'angle') return { state: { ...state, angle: state.angle === 'rad' ? 'deg' : 'rad' } };
    if (key === 'shown') return { state: { ...state, shown: SHOWN[(SHOWN.indexOf(state.shown) + 1) % SHOWN.length] } };
    if (key === 'undo' || key === 'redo') {
      // Undo while a number is typed takes that number away.
      if (key === 'undo' && entry) return { state: { ...state, entry: '' } };
      const from = key === 'undo' ? 'past' : 'next';
      const to = key === 'undo' ? 'next' : 'past';
      if (!state[from].length) return { state };
      return { state: { ...state, ...state[from].at(-1), [from]: state[from].slice(0, -1), [to]: [...state[to], { stack, entry, last }] } };
    }
    const all = whole(state);
    const x = all.at(-1);
    if (key === 'clear') return all.length ? step({ stack: [] }) : { state };
    // ENTER puts the number typed on the stack, or x once more.
    if (key === 'enter' && entry) return step({ stack: all });
    if (key === 'last') {
      if (last === null) return refuse({ none: true });
      return all.length >= MOST ? refuse({ full: MOST }) : step({ stack: [...all, last] });
    }
    const moves = {
      enter: [1, () => [...all, x]],
      back: [1, () => all.slice(0, -1)],
      drop: [1, () => all.slice(0, -1)],
      swap: [2, () => [...all.slice(0, -2), x, all.at(-2)]],
      down: [1, () => [x, ...all.slice(0, -1)]],
      up: [1, () => [...all.slice(1), all[0]]],
      neg: [1, () => [...all.slice(0, -1), compute('-x', { x })]],
    };
    if (Object.hasOwn(moves, key)) {
      const [needs, make] = moves[key];
      if (all.length < needs) return refuse({ few: needs });
      if (key === 'enter' && all.length >= MOST) return refuse({ full: MOST });
      return step({ stack: make() });
    }
    const line = [OPS[key]].flat()[state.angle === 'deg' && Array.isArray(OPS[key]) ? 1 : 0];
    const needs = /\by\b/.test(line) ? 2 : /\bx\b/.test(line) ? 1 : 0;
    if (all.length < needs) return refuse({ few: needs });
    if (!needs && all.length >= MOST) return refuse({ full: MOST });
    let v;
    try {
      v = compute(line, needs === 2 ? { x, y: all.at(-2) } : needs ? { x } : {});
    } catch (e) {
      if (e instanceof A.AlistiError) return refuse({ engine: e });
      throw e;
    }
    return step({ stack: [...all.slice(0, all.length - (KEEPS.has(key) ? 1 : needs)), v], last: needs ? x : last });
  };

  // A variable of the workspace as a number for the stack, or null when it is not one number.
  const number = (v) => {
    const mm = A.matrix;
    if (typeof v === 'number') return v;
    if (!(mm.isMat(v) || mm.isTyped(v)) || v.char || v.onoff || mm.numel(v) !== 1) return null;
    return mm.isComplex(v) ? v : compute('double(x)', { x: v });
  };
  // The state with v on the stack, as the keys of RCL do, or the error { full }.
  const put = (state, v) => {
    const all = whole(state);
    if (all.length >= MOST) return { state, error: { full: MOST } };
    return { state: { ...state, stack: [...all, v], entry: '', past: [...state.past.slice(1 - STEPS), { stack: state.stack, entry: state.entry, last: state.last }], next: [] } };
  };

  // ----- numbers as text -----
  // std: 12 significant digits, so 0.1 + 0.2 shows 0.3. eng: 12 digits with an exponent that is a multiple of 3. all: the
  // shortest text that gives the number back, as the command line writes it. The number itself never changes.
  const std = (x) => (Number.isFinite(x) ? A.literal.format(Number(x.toPrecision(12))) : A.literal.format(x));
  const eng = (x) => {
    if (!Number.isFinite(x) || x === 0) return std(x);
    const [front, power] = Math.abs(x).toExponential(11).split('e');
    const three = 3 * Math.floor(Number(power) / 3);
    const at = 1 + Number(power) - three;
    const all = front.replace('.', '');
    const text = `${all.slice(0, at)}.${all.slice(at)}`.replace(/\.?0+$/, '');
    return `${x < 0 ? '-' : ''}${text}${three ? `e${three < 0 ? '-' : '+'}${Math.abs(three)}` : ''}`;
  };
  const WRITE = { std, eng, all: A.literal.format };
  const text = (v, shown = 'std') => (typeof v === 'number' ? WRITE[shown](v) : A.text.complexText(v.data[0], v.imag[0], WRITE[shown]));

  // ----- what the browser keeps -----
  // The state as JSON takes it, without the steps of undo: each number as its shortest exact text, a complex one as two.
  const keep = ({ stack, entry, last, angle, shown }) => {
    const one = (v) => (typeof v === 'number' ? A.literal.format(v) : [A.literal.format(v.data[0]), A.literal.format(v.imag[0])]);
    return { stack: stack.map(one), entry, last: last === null ? null : one(last), angle, shown };
  };
  // The state that keep wrote. The data may hold anything: a part that is not right stays as at the start.
  const open = (data) => {
    const from = start();
    if (data === null || typeof data !== 'object') return from;
    const real = (t) => {
      if (typeof t !== 'string') return null;
      if (Object.hasOwn(WORDS, t)) return WORDS[t];
      return /^-?\d+(\.\d+)?(e[+-]\d+)?$/.test(t) ? Number(t) : null;
    };
    const one = (t) => {
      if (!Array.isArray(t)) return real(t);
      const parts = t.map(real);
      return parts.length === 2 && !parts.includes(null) ? A.matrix.cplx(1, 1, Float64Array.of(parts[0]), Float64Array.of(parts[1])) : null;
    };
    if (Array.isArray(data.stack) && data.stack.length <= MOST) {
      const stack = data.stack.map(one);
      if (!stack.includes(null)) from.stack = stack;
    }
    if (typeof data.entry === 'string' && data.entry.length <= LONG + 2 && /^-?\d+(\.\d*)?(e-?\d*)?$/.test(data.entry) && from.stack.length < MOST) from.entry = data.entry;
    if (data.last !== undefined) from.last = one(data.last);
    if (data.angle === 'deg') from.angle = 'deg';
    if (SHOWN.includes(data.shown)) from.shown = data.shown;
    return from;
  };
  const WORDS = { nan: NaN, inf: Infinity, '-inf': -Infinity };

  A.calculator = { KEYS, MOST, start, press, put, number, whole, text, keep, open };
})(globalThis.Alisti = globalThis.Alisti || {});
