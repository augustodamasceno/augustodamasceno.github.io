/*
  Alisti Doc Battery

  Copyright (c) 2026, Augusto Damasceno.
  All rights reserved.

  SPDX-License-Identifier: BSD-2-Clause
*/
/* Battery for the Doc tab (_data/alisti_doc.json). Output: doc.json. Checked by test_doc.py.
   Each example runs as a script, as the Run button runs it. Its statements are recorded as program.test.js records
   them, and with them the lines the Doc shows under the example: shown. */

const typedOne = (v, k) => (v.kind === 'single' ? Alisti.literal.format(Alisti.types.shortest(v.list[k])) : String(v.list[k]));
const typedDigits = (v) => (v.list.length === 1 ? typedOne(v, 0)
  : `[${Array.from({ length: v.rows }, (_, i) => Array.from({ length: v.cols }, (_, j) => typedOne(v, i * v.cols + j)).join(' ')).join('; ')}]`);
// A value as the Doc writes it: MATLAB code for it (text.js source), with a logical array written as its 0 and 1.
const docValue = (v) => {
  // A single or integer value: its digits, then its class, as the command line shows it.
  if (Alisti.matrix.isTyped(v)) return `${typedDigits(v)} (${v.kind})`;
  // A complex number as MATLAB shows it, 1 + 2i; a complex matrix as [a + bi, c + di; ...].
  if (Alisti.matrix.isComplex(v)) {
    const one = (k) => Alisti.text.complexText(v.data[k], v.imag[k]);
    if (v.data.length === 1) return one(0);
    return `[${Array.from({ length: v.rows }, (_, i) => Array.from({ length: v.cols }, (_, j) => one(i * v.cols + j)).join(', ')).join('; ')}]`;
  }
  if (v && v.logical && !Alisti.matrix.isFn(v)) {
    const d = new Alisti.matrix.Mat(v.rows, v.cols, Float64Array.from(v.data));
    return Alisti.text.source(d);
  }
  return Alisti.text.source(v);
};
// What a statement shows, as the command line shows it: name = value, printed text, or a note for a plot.
const shownOf = (node, r) => {
  if (r.draw || r.parts) return ['% draws a plot'];
  if (r.quiet || r.none || (r.figure && !r.draw)) return [];
  if (r.print !== undefined) return [r.print.replace(/\n$/, '')];
  if (r.disp !== undefined) {
    const v = r.disp;
    if (Alisti.matrix.isStr(v) && v.list.length === 1) return [v.list[0] ?? '<missing>'];
    if (v && v.char) return Array.from({ length: v.rows }, (_, i) => String.fromCharCode(...v.data.subarray(i * v.cols, (i + 1) * v.cols)));
    // A matrix shows row by row, its values apart by two spaces.
    return Array.from({ length: v.rows }, (_, i) => Array.from({ length: v.cols }, (_, j) => (Alisti.matrix.isTyped(v) ? typedOne(v, i * v.cols + j) : docValue(v.data[i * v.cols + j]))).join('  '));
  }
  if (r.outputs) return r.outputs.map((o) => `${o.name} = ${docValue(o.value)}`);
  const bare = r.name === 'ans' && !/^\s*ans\s*([({.][^=]*[)}\w])?\s*=(?!=)/.test(node.text);
  return [`${bare ? 'ans' : r.name} = ${docValue(r.value)}`];
};

for (const section of DOC.sections) {
  for (const entry of section.entries) {
    for (const ex of entry.examples || []) {
      const shown = [];
      const out = runScript(ex.code, (node, r) => {
        for (const line of shownOf(node, r)) if (shown[shown.length - 1] !== '% draws a plot' || line !== '% draws a plot') shown.push(line);
      });
      record('doc', ex.code, { ...out, shown, entry: entry.name });
    }
  }
}

// The names the Doc must cover: every function and constant, the keywords and the commands of the command line.
const E = Alisti.engine;
const F = Alisti.functions;
record('names', null, {
  functions: [...[F.functions, F.constants, E.SPECIAL, E.DATA, E.TEXT, E.FIGURE, E.LOGIC, E.NUMERIC, E.COMPLEX, E.ARRAY, E.BITS, E.CELLS, E.STRINGS, E.FUZZY, E.NUMBERS, E.SOLVE, E.INTERP, E.SETS, E.HELPERS, E.LANGUAGE, E.STATS, E.SIGNAL, E.CONTROL, E.OPTIM, E.PATTERN, E.TYPES].flatMap(Object.keys), ...E.UNITS],
  keywords: [...E.KEYWORDS],
  commands: ['clc', 'clear', 'clearvars', 'format', 'who', 'whos', 'save', 'load', 'help', 'doc'],
});
