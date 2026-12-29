/*
  Alisti Engine

  Copyright (c) 2026, Augusto Damasceno.
  All rights reserved.

  SPDX-License-Identifier: BSD-2-Clause
*/
/* A session of the page as data that JSON keeps: the layout of the panels, the variables as Alisti code, the plots
   and the files of the Editor. encode and decode take any value of a plot to JSON and back, bit for bit. check reads
   a session that came from a file or from the browser, which may hold anything.

   A session: { app: 'alisti-session', v: 1, saved, layout, memory, plots: { current, hold, list }, files: { active,
   list } }. Each of layout, memory, plots and files may be left out. A plot: { n, rows, cols, place, chart, sgtitle,
   sgtitleStyle, cmap, map, axes: [[place, axes]] }, with sgtitleStyle, cmap, map and each axes as encode writes them.

   What encode writes: a number, true, false, null and text as they are; NaN, Inf, -Inf, -0 and undefined as
   { $: 'NaN' } and so on; an array of numbers of one type as { $: 'f64', v: [...] }, with 'NaN', 'Inf', '-Inf' and
   '-0' as text among its values; an array and an object part by part. No key of an object starts with $. */
(function (A) {
  'use strict';
  const APP = 'alisti-session';
  const VERSION = 1;
  // The largest session, as text, and the limits of its parts.
  const MAX_BYTES = 5 * 1024 * 1024;
  const MAX_PLOTS = 40;
  const MAX_FILES = 12;
  const MAX_FILE = 1024 * 1024;
  const MAX_DEPTH = 16;
  const MAX_NODES = 2000000;
  const MAX_TEXT = 10000;
  const MAX_WORD = 200;
  const MAX_KEY = 60;
  // The most rows, or columns, of subplot.
  const MAX_SIDE = 50;
  const WORDS = ['NaN', 'Inf', '-Inf', '-0'];
  const ARRAYS = { f64: Float64Array, f32: Float32Array, i8: Int8Array, u8: Uint8Array, i16: Int16Array, u16: Uint16Array, i32: Int32Array, u32: Uint32Array };
  // Keys that would reach the prototype of an object.
  const BAD_KEYS = ['__proto__', 'constructor', 'prototype'];
  // The keys of a plot whose text is shown as text, and so may be any text: titles, labels, legends and notes. Any
  // other text of a plot is a word of Alisti, such as a color or the name of a kind of plot (safe).
  const TEXT = ['title', 'xlabel', 'ylabel', 'zlabel', 'legend', 'name', 'names', 'label', 'labels', 'text', 'tag'];
  // A word: letters, digits and the signs of a color, of a line style and of a marker. It has no quote, slash,
  // backslash or semicolon, so it cannot end a CSS value and start another. The only calls it may hold are colors.
  const SAFE = /^[A-Za-z0-9_ #(),.%:+*^<>=|-]*$/;
  const CALLS = ['var', 'rgb', 'rgba', 'hsl', 'hsla', 'color-mix'];
  const safe = (s) => {
    if (typeof s !== 'string' || s.length > MAX_WORD || !SAFE.test(s)) return false;
    for (const m of s.matchAll(/([A-Za-z0-9_-]*)\(/g)) if (!CALLS.includes(m[1].toLowerCase())) return false;
    return true;
  };

  const word = (x) => (Number.isNaN(x) ? 'NaN' : x === Infinity ? 'Inf' : x === -Infinity ? '-Inf' : Object.is(x, -0) ? '-0' : null);
  const unword = (w) => (w === 'NaN' ? NaN : w === 'Inf' ? Infinity : w === '-Inf' ? -Infinity : -0);
  // A value of a plot as JSON data. Throws a TypeError for a value with no such form, as a function.
  const encode = (v) => {
    if (v === undefined) return { $: 'undefined' };
    if (v === null || typeof v === 'boolean' || typeof v === 'string') return v;
    if (typeof v === 'number') {
      const w = word(v);
      return w ? { $: w } : v;
    }
    if (Array.isArray(v)) return Array.from(v, encode);
    if (ArrayBuffer.isView(v)) {
      const kind = Object.keys(ARRAYS).find((k) => v instanceof ARRAYS[k]);
      if (!kind) throw new TypeError('session: an array of a type with no JSON form');
      return { $: kind, v: Array.from(v, (x) => word(x) ?? x) };
    }
    const proto = typeof v === 'object' ? Object.getPrototypeOf(v) : undefined;
    if (proto !== Object.prototype && proto !== null) throw new TypeError('session: ' + (typeof v === 'object' ? Object.prototype.toString.call(v) : typeof v) + ' has no JSON form');
    const out = {};
    for (const key of Object.keys(v)) {
      if (key.startsWith('$') || BAD_KEYS.includes(key)) throw new TypeError('session: the key ' + key);
      out[key] = encode(v[key]);
    }
    return out;
  };
  // The value that encode wrote. Throws a TypeError for data that encode does not write.
  const decode = (j) => {
    if (j === null || typeof j !== 'object') return j;
    if (Array.isArray(j)) return j.map(decode);
    if (Object.hasOwn(j, '$')) {
      // Only what encode writes: the mark alone, or the mark of an array and v, a list of numbers and of WORDS.
      const keys = Object.keys(j).length;
      const no = () => { throw new TypeError('session: a mark that is not one'); };
      if (j.$ === 'undefined') return keys === 1 ? undefined : no();
      if (WORDS.includes(j.$)) return keys === 1 ? unword(j.$) : no();
      if (typeof j.$ !== 'string' || !Object.hasOwn(ARRAYS, j.$) || !Array.isArray(j.v) || keys !== 2) no();
      return ARRAYS[j.$].from(j.v, (x) => (typeof x === 'number' && Number.isFinite(x) ? x : WORDS.includes(x) ? unword(x) : no()));
    }
    const out = {};
    for (const key of Object.keys(j)) if (!BAD_KEYS.includes(key)) out[key] = decode(j[key]);
    return out;
  };

  // Whether data is what encode writes, within the limits, with every text outside TEXT a word. budget: { left },
  // the values that may still be read.
  const sound = (j, text, depth, budget) => {
    budget.left -= 1;
    if (budget.left < 0 || depth > MAX_DEPTH) return false;
    if (j === null || typeof j === 'boolean') return true;
    if (typeof j === 'number') return Number.isFinite(j);
    if (typeof j === 'string') return text ? j.length <= MAX_TEXT : safe(j);
    if (typeof j !== 'object') return false;
    if (Array.isArray(j)) return j.every((x) => sound(x, text, depth + 1, budget));
    if (Object.hasOwn(j, '$')) {
      const keys = Object.keys(j);
      if (j.$ === 'undefined' || WORDS.includes(j.$)) return keys.length === 1;
      if (typeof j.$ !== 'string' || !Object.hasOwn(ARRAYS, j.$) || keys.length !== 2 || !Array.isArray(j.v)) return false;
      budget.left -= j.v.length;
      return budget.left >= 0 && j.v.every((x) => (typeof x === 'number' ? Number.isFinite(x) : WORDS.includes(x)));
    }
    return Object.keys(j).every((key) => key.length <= MAX_KEY && !key.startsWith('$') && !BAD_KEYS.includes(key)
      && sound(j[key], text || TEXT.includes(key), depth + 1, budget));
  };

  const whole = (x, lo, hi) => Number.isInteger(x) && x >= lo && x <= hi;
  const plain = (x) => x !== null && typeof x === 'object' && !Array.isArray(x);
  // The name of a file of the Editor: up to 100 characters, none of them a control character or a slash.
  const NAME = /^[^\x00-\x1f\x7f/\\]{1,100}$/u;
  const DATE = /^[0-9]{4}-[0-9]{2}-[0-9]{2}T[0-9]{2}:[0-9]{2}:[0-9]{2}\.[0-9]{3}Z$/;
  const fail = (error) => ({ ok: false, error });
  // A session from data that may hold anything: { ok: true, session }, with only what a session has, or { ok: false,
  // error }, where error is 'form' (not a session), 'newer' (from a later version), 'memory', 'files' or 'plots' (the
  // part that is not as it should be). The layout goes as it came: layout.clean reads it. nodes: the values that the
  // plots may hold in all.
  // The variables are code, each statement name = value and nothing else, as the page writes them. So a session from
  // someone else cannot draw, print, loop or start a download when it opens. Needs syntax.js, engine.js and program.js.
  const assigns = (memory) => {
    try {
      const { body, functions } = A.program.parse(memory);
      return !functions.size && body.every((node) => node.type === 'stmt' && node.tree.type === 'set');
    } catch {
      return false;
    }
  };
  // The axes of a plot, as the page keeps them: series is a list of series, each with its kind and, when it has x or y,
  // lists of numbers there. The parts the page reads before it draws are what they should be: lists, yes or no,
  // texts and groups. The rest is any data that sound takes.
  const LISTS = ['series', 'texts', 'crosses'];
  const FLAGS = ['logx', 'logy', 'logz', 'off', 'reverse', 'polar', 'pie', 'yy', 'hold'];
  const WORDS_OF = ['title', 'xlabel', 'ylabel', 'zlabel'];
  const GROUPS = ['limits', 'ticks', 'names', 'right'];
  const group = (v) => plain(v) && !Object.hasOwn(v, '$');
  const numbers = (v) => v === null || Array.isArray(v) || (plain(v) && typeof v.$ === 'string' && (v.$ === 'undefined' || Object.hasOwn(ARRAYS, v.$)));
  const shaped = (a) => {
    if (!Array.isArray(a.series)) return false;
    for (const key of LISTS) if (a[key] !== undefined && !(Array.isArray(a[key]) && a[key].every(group))) return false;
    for (const sr of a.series) {
      if (typeof sr.kind !== 'string') return false;
      for (const key of ['x', 'y']) if (sr[key] !== undefined && !numbers(sr[key])) return false;
    }
    for (const key of FLAGS) if (a[key] !== undefined && typeof a[key] !== 'boolean') return false;
    for (const key of WORDS_OF) if (a[key] !== undefined && typeof a[key] !== 'string') return false;
    for (const key of GROUPS) if (a[key] !== undefined && !group(a[key])) return false;
    if (a.view !== undefined && a.view !== null && !(Array.isArray(a.view) && a.view.length === 2)) return false;
    return true;
  };
  const check = (raw, nodes = MAX_NODES) => {
    if (!plain(raw) || raw.app !== APP || !Number.isInteger(raw.v) || raw.v < 1) return fail('form');
    if (raw.v > VERSION) return fail('newer');
    const session = { app: APP, v: VERSION, saved: typeof raw.saved === 'string' && DATE.test(raw.saved) ? raw.saved : '' };
    if (plain(raw.layout)) session.layout = raw.layout;
    if (raw.memory !== undefined) {
      if (typeof raw.memory !== 'string' || raw.memory.length > MAX_BYTES || raw.memory.includes('\0') || !assigns(raw.memory)) return fail('memory');
      session.memory = raw.memory;
    }
    if (raw.files !== undefined) {
      const f = raw.files;
      if (!plain(f) || !Array.isArray(f.list) || f.list.length < 1 || f.list.length > MAX_FILES) return fail('files');
      const list = [];
      for (const x of f.list) {
        if (!plain(x) || typeof x.name !== 'string' || !NAME.test(x.name) || typeof x.text !== 'string' || x.text.length > MAX_FILE || x.text.includes('\0')) return fail('files');
        list.push({ name: x.name, text: x.text });
      }
      session.files = { active: whole(f.active, 0, list.length - 1) ? f.active : 0, list };
    }
    if (raw.plots !== undefined) {
      const p = raw.plots;
      if (!plain(p) || !Array.isArray(p.list) || p.list.length > MAX_PLOTS) return fail('plots');
      const budget = { left: nodes };
      const seen = new Set();
      const list = [];
      for (const x of p.list) {
        if (!plain(x) || !whole(x.n, 1, 999) || seen.has(x.n) || !whole(x.rows, 1, MAX_SIDE) || !whole(x.cols, 1, MAX_SIDE) || !whole(x.place, 1, x.rows * x.cols)) return fail('plots');
        seen.add(x.n);
        if (typeof x.chart !== 'boolean' || typeof x.sgtitle !== 'string' || x.sgtitle.length > MAX_TEXT || !Array.isArray(x.axes) || x.axes.length > x.rows * x.cols) return fail('plots');
        if (x.label !== undefined && (typeof x.label !== 'string' || x.label.length > MAX_TEXT)) return fail('plots');
        for (const part of [x.sgtitleStyle, x.cmap, x.map]) if (part === undefined || !sound(part, false, 0, budget)) return fail('plots');
        const places = new Set();
        const axes = [];
        for (const pair of x.axes) {
          if (!Array.isArray(pair) || pair.length !== 2 || !whole(pair[0], 1, x.rows * x.cols) || places.has(pair[0])) return fail('plots');
          if (!plain(pair[1]) || Object.hasOwn(pair[1], '$') || !sound(pair[1], false, 0, budget) || !shaped(pair[1])) return fail('plots');
          places.add(pair[0]);
          axes.push([pair[0], pair[1]]);
        }
        list.push({ n: x.n, rows: x.rows, cols: x.cols, place: x.place, chart: x.chart, sgtitle: x.sgtitle, sgtitleStyle: x.sgtitleStyle, cmap: x.cmap, map: x.map, ...(x.label && { label: x.label }), axes });
      }
      session.plots = { current: whole(p.current, 1, 999) && seen.has(p.current) ? p.current : null, hold: p.hold === true, list };
    }
    return { ok: true, session };
  };

  A.session = { APP, VERSION, MAX_BYTES, MAX_PLOTS, MAX_FILES, MAX_FILE, TEXT, encode, decode, safe, sound, check };
})(globalThis.Alisti = globalThis.Alisti || {});
