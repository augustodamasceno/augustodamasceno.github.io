/*
  Alisti Test Harness

  Copyright (c) 2026, Augusto Damasceno.
  All rights reserved.

  SPDX-License-Identifier: BSD-2-Clause
*/
/* Helpers for the test batteries.
 * run_js.py loads the files of alisti/src/ that a battery needs, this file and the battery (*.test.js) in headless Chromium,
 * then writes its cases to <name>.json.
 * Numbers go out as the shortest decimal text, so Python reads back the same double. NaN and infinity: nan, inf, -inf.
 * A Float64Array goes out as a list of those texts, a matrix as { rows, cols, data } with the values row by row, and
 * char: true when it is text (data then holds the codes of its letters), logical: true for a logical array (data
 * then holds 0 and 1), imag: [...] for a complex array (the imaginary parts, row by row). A string array goes out as
 * { rows, cols, strings }, row by row, null for <missing>. A function handle goes out as { fn: its text }. A cell array
 * goes out as { rows, cols, cells }, its values row by row, a single or integer array as { rows, cols, typed: its class, data }, and a struct array as { rows, cols, fields, records }, for
 * each struct the values of its fields, with exception: true for the value of catch err and system for the class of a system. An array of
 * objects of plots goes out as { rows, cols, objects }, the type of each one. program.json packs its lists (packer). */
const cases = [];
// A module of alisti/src/, or undefined when its file is not on this page. To read any other module that is not there stops
// the battery (run_js.py).
const loaded = (name) => (Object.getOwnPropertyDescriptor(Alisti, name) || {}).value;
const MATRIX = loaded('matrix');
// Lists of numbers, packed, for scripts with large arrays: { packed: text }. The text is the shorter of the decimal texts
// with a space between them, and = with the 64 bits of each value in base64 (little endian). A list that came before in
// the same script is # and its place among the lists that are not #, from 0. common.py unfold reads them back.
const packer = () => {
  const seen = new Map();
  return (list) => {
    const words = Array.from(list, enc).join(' ');
    let text = words;
    if (words.length > (list.length * 32) / 3) {
      const bytes = new Uint8Array(Float64Array.from(list).buffer);
      let raw = '';
      for (let i = 0; i < bytes.length; i += 8192) raw += String.fromCharCode(...bytes.subarray(i, i + 8192));
      const b64 = `=${btoa(raw)}`;
      if (b64.length < words.length) text = b64;
    }
    if (seen.has(text)) return { packed: `#${seen.get(text)}` };
    seen.set(text, seen.size);
    return { packed: text };
  };
};
let pack = null;
const listOf = (x) => (pack ? pack(x) : Array.from(x, enc));
const enc = (x) => {
  if (x instanceof Float64Array) return listOf(x);
  if (MATRIX && x instanceof MATRIX.Str) return { rows: x.rows, cols: x.cols, strings: x.list };
  if (MATRIX && x instanceof MATRIX.Typed) return { rows: x.rows, cols: x.cols, typed: x.kind, data: Array.from(x.list, (v) => (typeof v === 'bigint' ? String(v) : enc(v))) };
  if (MATRIX && x instanceof MATRIX.Fn) return { fn: x.text };
  if (MATRIX && x instanceof MATRIX.Cell) return { rows: x.rows, cols: x.cols, cells: x.list.map(enc) };
  if (MATRIX && MATRIX.isGraphics && MATRIX.isGraphics(x)) return { rows: x.rows, cols: x.cols, objects: x.list.map(([, kind]) => kind) };
  if (MATRIX && x instanceof MATRIX.Struct) return { rows: x.rows, cols: x.cols, fields: x.fields, records: x.list.map((rec) => rec.map(enc)), ...(MATRIX.isException(x) && { exception: true }), ...(MATRIX.isSystem(x) && { system: MATRIX.objectOf(x) }) };
  if (MATRIX && x instanceof MATRIX.Mat) {
    const out = { rows: x.rows, cols: x.cols, data: listOf(x.data) };
    if (x.imag) return { ...out, imag: listOf(x.imag) };
    return x.char ? { ...out, char: true } : x.logical ? { ...out, logical: true } : out;
  }
  return Number.isNaN(x) ? 'nan' : x === Infinity ? 'inf' : x === -Infinity ? '-inf' : Object.is(x, -0) ? '-0' : String(x);
};
// run_js.py runs a battery in parts: the address ends in #from,to,seed and the page keeps only cases from to to - 1, so
// a large battery never holds all its results at once. total counts every case, kept or not. seed is the one of the
// random cases: run_js.py --seed gives another.
const [PART_FROM, PART_TO, PART_SEED] = (location.hash.slice(1) || '0,Infinity').split(',').map(Number);
// output may be a function that gives it: then a case outside the part is not run at all.
let total = 0;
const record = (fn, input, output) => {
  const i = total++;
  if (i >= PART_FROM && i < PART_TO) cases.push({ fn, in: input, out: typeof output === 'function' ? output() : output });
};
// Runs f. An AlistiError becomes { error, pos, text }; any other error stops the battery.
const attempt = (f) => {
  try { return f(); } catch (e) {
    if (e instanceof Alisti.AlistiError) return { error: e.code, pos: e.pos, text: e.text };
    throw e;
  }
};

// Seeded generator (mulberry32): every run with the same seed writes the same cases.
let seed = PART_SEED || 20261211;
const random = () => {
  seed = (seed + 0x6d2b79f5) | 0;
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};
const int = (lo, hi) => lo + Math.floor(random() * (hi - lo + 1));
const pick = (list) => list[int(0, list.length - 1)];
const digits = (n, first = '123456789') => pick(first.split('')) + Array.from({ length: n - 1 }, () => int(0, 9)).join('');

// A number written in decimal: 7, 0.25, 3.14159, .5, 6., 1e300, 2.5E-12, 123456789012345678901234567890.
const decimal = () => {
  switch (int(0, 6)) {
    case 0: return String(int(0, 1000));
    case 1: return `${int(0, 99)}.${digits(int(1, 6), '0123456789')}`;
    case 2: return `${digits(int(1, 3))}.${digits(int(1, 17), '0123456789')}e${pick(['', '+', '-'])}${int(0, 330)}`;
    case 3: return `.${digits(int(1, 8), '0123456789')}`;
    case 4: return `${digits(int(1, 4))}.`;
    case 5: return `${digits(int(1, 2))}${pick(['e', 'E'])}${pick(['', '-'])}${int(0, 30)}`;
    default: return digits(int(15, 40));
  }
};

// Any double from 64 random bits: every exponent, subnormals, NaN and infinity.
const view = new DataView(new ArrayBuffer(8));
const anyDouble = () => {
  view.setUint32(0, Math.floor(random() * 2 ** 32));
  view.setUint32(4, Math.floor(random() * 2 ** 32));
  return view.getFloat64(0);
};
// The 64 bits of a double, as 0x and 16 hex digits.
const bits = (x) => {
  view.setFloat64(0, x);
  return `0x${view.getUint32(0).toString(16).padStart(8, '0')}${view.getUint32(4).toString(16).padStart(8, '0')}`;
};

// A clock for tic and toc that goes on 0.123457 s each time it is read, for each workspace. oracle.py has the same one.
if (loaded('language')) Alisti.language.clock.now = (state) => { state.ticks = (state.ticks || 0) + 123457; return state.ticks; };

// Values where floating point goes wrong most often.
const SPECIAL = [0, -0, 1, -1, 0.5, 2, -3, 0.1, 1 / 3, 10, 2 ** 53, 1e300, 1e-300, 5e-324, -5e-324,
  2.2250738585072014e-308, Number.MAX_VALUE, -Number.MAX_VALUE, Infinity, -Infinity, NaN];

// What a statement gave, as engine.test.js records a line: a value, { set, value }, { draw }, { figure },
// { outputs }, { disp }, { print }, { none }, { acts } for a list of them; { quiet: true, out } for a statement that
// ends with ;.
// A change of an object of a plot, as p.Color = 'r' and delete(p) make, is left out: the page needs it, and the battery handles reads the
// objects themselves. One thing that is left after that stands alone.
const isChange = (r) => Boolean(r.figure) && ['set', 'remove', 'cla', 'turn', 'link'].some((key) => key in r.figure);
// What the page alone needs in a figure statement: the axes and the lines it names, and the map with every digit.
const figureOf = ({ at, of, picked, exact, ...rest }) => rest;
const encodeStatement = (text, r) => {
  if (r.acts) {
    const left = r.acts.filter((p) => !isChange(p));
    if (left.length < r.acts.length && left.length < 2) return left.length ? encodeStatement(text, { ...left[0], ...(left[0].quiet && !r.quiet ? {} : { quiet: r.quiet }) }) : encodeStatement(text, { none: true, quiet: r.quiet });
  }
  let out;
  if (r.none || isChange(r)) out = { none: true };
  else if (r.parts) out = { parts: r.parts.map((p) => encodeStatement(text, p)) };
  else if (r.acts) out = { acts: r.acts.filter((p) => !isChange(p)).map((p) => encodeStatement(text, p)) };
  else if (r.disp !== undefined) out = { disp: enc(r.disp) };
  else if (r.print !== undefined) out = { print: r.print };
  else if (r.outputs) out = { outputs: r.outputs.map((o) => [o.name, enc(o.value)]) };
  else if (r.draw) {
    // Each field of a series: arrays of numbers as enc writes them, the rest (spec, group, rows, label) as they are.
    const series = r.draw.series.map((s) => Object.fromEntries(Object.entries(s).map(([k, v]) => [k, v instanceof Float64Array ? enc(v) : v])));
    out = { draw: { kind: r.draw.kind, series }, ...(r.figure && { figure: figureOf(r.figure) }) };
  } else if (r.figure) out = { figure: figureOf(r.figure) };
  else out = r.name === 'ans' && !/^\s*ans\s*([({.][^=]*[)}\w])?\s*=(?!=)/.test(text) ? enc(r.value) : { set: r.name, value: enc(r.value) };
  return r.quiet ? { quiet: true, out } : out;
};

// A statement that ends with ; keeps its value only the first QUIET_RUNS times it runs; after that its line is
// only a number, the place in the log (from 0) where that statement ran first. Without this a loop of 1500 steps that
// sets y(k) stores all of y at every step, and the examples fill gigabytes. Later steps are still checked by the order
// of the statements, the variables at the end and the plots.
const QUIET_RUNS = 20;

// Runs a script, for program.test.js (packed) and doc.test.js. It records the statements that ran, with what each gave, the
// error that stopped it (code and line), and the variables at the end. seen(node, r) gets each statement as it runs.
const runScript = (source, seen = () => {}, packed = false) => {
  pack = packed ? packer() : null;
  try { return runPlain(source, seen); } finally { pack = null; }
};
const runPlain = (source, seen) => {
  const ws = Alisti.workspace.create();
  const log = [];
  let error = null;
  let steps = 0;
  const runs = new Map(); // statement: [times it ran, place of the first]
  try {
    const prog = Alisti.program.parse(source);
    Alisti.program.run(prog, ws, {
      statement: (node, r) => {
        if (isChange(r)) return;
        const run = runs.get(node) || [0, log.length];
        run[0]++;
        runs.set(node, run);
        log.push(r.quiet && run[0] > QUIET_RUNS ? run[1] : [node.text, encodeStatement(node.text, r)]);
        seen(node, r);
      },
      command: () => {},
      tick: () => { if (++steps > 100000) throw new Error('too many steps'); },
    });
  } catch (e) {
    if (!(e instanceof Alisti.AlistiError)) throw e;
    // line: where the statement starts. at: the line and column of the error, when the statement has several lines.
    error = { error: e.code, line: e.from, ...(e.from !== e.line && { at: [e.line, e.at + e.pos] }) };
  }
  return { log, error, vars: ws.list().map((v) => [v.name, enc(v.value)]) };
};
