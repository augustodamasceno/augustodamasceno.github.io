/*
  Alisti Cell

  Copyright (c) 2026, Augusto Damasceno.
  All rights reserved.

  SPDX-License-Identifier: BSD-2-Clause
*/
/* The functions of cell arrays and structs: cell, iscell, cellfun, arrayfun, structfun, num2cell, struct, isstruct,
 * fieldnames, isfield and rmfield, with MATLAB's call forms. Needs matrix.js. engine.js checks the number of values and calls these.
 * NumPy keeps such values in an object array. test_cell.py checks these functions against dicts and object arrays.
 * Tests: alisti/tests/cell.test.js and test_cell.py. */
(function (A) {
  'use strict';
  const M = () => A.matrix;
  // [fewest, most] values of each function.
  const FUNCTIONS = {
    cell: [1, 2], iscell: [1, 1], cellfun: [2, Infinity], arrayfun: [2, Infinity], structfun: [2, 4], num2cell: [1, 2], struct: [0, Infinity], isstruct: [1, 1],
    fieldnames: [1, 1], isfield: [2, 2], rmfield: [2, 2],
  };
  // A field name has letters, digits and _, starts with a letter and is not a keyword, as MATLAB.
  const KEYWORDS = new Set(['if', 'elseif', 'else', 'end', 'for', 'while', 'break', 'continue', 'function', 'return',
    'switch', 'case', 'otherwise', 'try', 'catch', 'global', 'persistent', 'parfor', 'spmd', 'classdef']);
  const isName = (s) => typeof s === 'string' && /^[A-Za-z][A-Za-z0-9_]*$/.test(s) && !KEYWORDS.has(s);
  // The text of one row of char or of one string, or null.
  const wordOf = (v) => {
    const mm = M();
    if (mm.isStr(v)) return v.list.length === 1 ? v.list[0] : null;
    return mm.isChar(v) && v.rows <= 1 ? mm.string(v) : null;
  };
  // The texts of a name, a string array or a cell array of names: null for each that is not text.
  const wordsOf = (v) => (M().isStr(v) ? v.list : M().isCell(v) ? v.list.map(wordOf) : [wordOf(v)]);
  const flag = (yes) => new (M().Mat)(1, 1, Float64Array.of(yes ? 1 : 0), false, true);

  // struct(), struct('a', 1, 'b', 'x'). A value that is a cell array gives one struct for each of its places, and a 1×1
  // cell gives what it holds, as MATLAB. The other values are the same in every struct. bad(code, text) stops.
  const struct = (args, bad) => {
    const mm = M();
    // struct([]) is a 0×0 struct with no fields.
    if (args.length === 1 && mm.isMat(args[0]) && !args[0].rows && !args[0].cols) return new mm.Struct(0, 0, [], []);
    if (args.length % 2) bad('structargs');
    const fields = [];
    const values = [];
    let size = null;
    for (let i = 0; i < args.length; i += 2) {
      const name = wordOf(args[i]);
      if (!isName(name) || fields.includes(name)) bad('fieldname', name === null ? 'struct' : name);
      const v = args[i + 1];
      fields.push(name);
      values.push(v);
      if (mm.isCell(v) && v.list.length !== 1) {
        if (size && (size[0] !== v.rows || size[1] !== v.cols)) bad('structsize');
        size = [v.rows, v.cols];
      }
    }
    const [r, c] = size || [1, 1];
    const at = (v, k) => (!mm.isCell(v) ? v : v.list.length === 1 ? v.list[0] : v.list[k]);
    return new mm.Struct(r, c, fields, Array.from({ length: r * c }, (_, k) => values.map((v) => at(v, k))));
  };

  // The class of a value: 'double', 'char', 'logical', 'string', 'cell' or one of single and the integers.
  const kindOf = (v) => {
    const mm = M();
    return mm.isTyped(v) ? v.kind : mm.isStr(v) ? 'string' : mm.isGraphics(v) ? 'graphics' : mm.isCell(v) ? 'cell' : mm.isChar(v) ? 'char' : mm.isLogical(v) ? 'logical' : 'double';
  };
  // An array from its values, one by one and row by row, all of the class kind.
  const gather = (list, rows, cols, kind) => {
    const mm = M();
    if (list.length && mm.isTyped(list[0])) return mm.boxed(list[0], rows, cols, list.map((v) => v.list[0]));
    if (kind === 'string') return new mm.Str(rows, cols, list.map((v) => v.list[0]));
    if (kind === 'graphics') return mm.graphics(rows, cols, list.map((v) => v.list[0]));
    if (kind === 'cell') return new mm.Cell(rows, cols, list.map((v) => v.list[0]));
    const re = Float64Array.from(list, (v) => mm.values(v)[0]);
    if (list.some(mm.isComplex)) return mm.narrow(mm.cplx(rows, cols, re, Float64Array.from(list, (v) => mm.imagOf(v)[0])));
    return mm.tidy(new mm.Mat(rows, cols, re, kind === 'char', kind === 'logical'));
  };

  // cellfun(f, C1, C2, ...) and cellfun(f, C1, ..., 'UniformOutput', false): f on the values at each place, counting
  // down the columns. Each output is an array of the size of C1, whose values must be single and of one kind (numbers,
  // logical, text or strings), as MATLAB; with false, a cell array. call(f, values, n) gives the first n outputs of f.
  // arrayfun(f, A1, A2, ...) is the same over the values of arrays of any kind, each as a 1×1 array. structfun(f, s) goes over
  // the fields of one struct and gives a column, or with false a struct with the same fields.
  const mapped = (name, args, n, { bad, big, call, one: at }) => {
    const mm = M();
    const [f] = args;
    let cells = args.slice(1);
    if (!mm.isFn(f)) bad('fnarg');
    let uniform = true;
    const option = cells.length > 2 ? wordOf(cells[cells.length - 2]) : null;
    if (option !== null) {
      const v = cells[cells.length - 1];
      const one = !mm.isBox(v) && !mm.isFn(v) && !mm.isChar(v) && !mm.isComplex(v) && mm.numel(v) === 1 ? mm.values(v)[0] : NaN;
      if (option.toLowerCase() !== 'uniformoutput' || (one !== 0 && one !== 1)) bad('cellfunopt');
      uniform = one === 1;
      cells = cells.slice(0, -2);
    }
    if (name === 'structfun' && cells.length !== 1) bad('cellfunopt');
    // cellfun takes a string array as a cell array of char arrays, with '' for <missing>, as MATLAB.
    if (name === 'cellfun') cells = cells.map((c) => (mm.isStr(c) ? new mm.Cell(c.rows, c.cols, c.list.map((s) => mm.text(s || ''))) : c));
    if (name === 'cellfun' && !cells.every(mm.isCell)) bad('cellarg');
    if (name === 'arrayfun' && cells.some(mm.isFn)) bad('fnop');
    if (name === 'structfun' && !(mm.isStruct(cells[0]) && !mm.objectOf(cells[0]) && cells[0].list.length === 1)) bad('structone');
    const fields = name === 'structfun' ? cells[0].fields : null;
    const [rows, cols] = fields ? [fields.length, 1] : mm.shape(cells[0]);
    if (cells.some((c) => !fields && mm.shape(c).join() !== [rows, cols].join())) bad('cellsize');
    const take = (c, k) => (fields ? c.list[0][k] : name === 'cellfun' ? c.list[k] : at(c, k));
    const count = Math.max(n, 1);
    const outs = Array.from({ length: count }, () => new Array(rows * cols));
    const kinds = new Array(count).fill(null);
    // With 'UniformOutput' false each output is a cell array or a struct, which holds as many values as a matrix may
    // have. The count goes on at each call, so arrayfun(@(n) 1:n, 1:1e6, ...) stops at the limit, with the memory it has.
    const weights = new Array(count).fill(1);
    // n is 0 for a call alone on its line: then f may give no value, as disp, and the result is no value at all. A
    // value from some calls and none from others is an error, as MATLAB.
    let silent = 0;
    for (let p = 0; p < rows * cols; p++) {
      const k = (p % rows) * cols + Math.floor(p / rows);
      const got = call(f, cells.map((c) => take(c, k)), n === 0 ? 0 : count);
      // The p calls before this one gave a value, or none of them did.
      if (n === 0 && (got.length === 0 ? silent !== p : silent > 0)) bad('someval');
      if (n === 0 && got.length === 0) { silent++; continue; }
      for (let j = 0; j < count; j++) {
        const v = got[j];
        if (uniform) {
          if ((mm.isBox(v) && !mm.isTyped(v) && !mm.isGraphics(v) && !mm.isStr(v)) || mm.isFn(v) || mm.numel(v) !== 1) bad('uniform');
          if (kinds[j] !== null && kinds[j] !== kindOf(v)) bad('uniform');
          kinds[j] = kindOf(v);
        } else {
          weights[j] += mm.weigh(v).n;
          if (weights[j] > mm.MAX) big();
        }
        outs[j][k] = v;
      }
    }
    if (n === 0 && (silent || !(rows * cols))) return [];
    if (!uniform) return outs.map((list) => (fields ? new mm.Struct(1, 1, fields, [list]) : new mm.Cell(rows, cols, list)));
    return outs.map((list, j) => gather(list, rows, cols, kinds[j]));
  };

  // The outputs of a call. ctx: { bad(code, text), call(f, values, n), one(v, k): the value of v at place k, row by row,
  // of the kind of v, sizes(args): the rows and columns that cell(...) asks for }.
  const run = (name, args, n, ctx) => {
    const mm = M();
    const { bad } = ctx;
    const [a, b] = args;
    switch (name) {
      case 'iscell': return [flag(mm.isCell(a))];
      case 'isstruct': return [flag(mm.isStruct(a) && !mm.objectOf(a))];
      case 'cell': {
        const [r, c] = ctx.sizes(args);
        return [new mm.Cell(r, c, Array.from({ length: r * c }, mm.empty))];
      }
      case 'cellfun': case 'arrayfun': case 'structfun': return mapped(name, args, n, ctx);
      case 'num2cell': {
        if (mm.isFn(a)) bad('fnop');
        const [r, c] = mm.shape(a);
        return [new mm.Cell(r, c, Array.from({ length: r * c }, (_, k) => ctx.one(a, k)))];
      }
      case 'struct': return [struct(args, bad)];
      case 'fieldnames':
        if (!mm.isStruct(a) || (mm.objectOf(a) && !mm.isException(a))) bad('structarg');
        return [new mm.Cell(a.fields.length, 1, a.fields.map(mm.text))];
      case 'isfield': {
        // One logical value, or one for each name of a cell or string array. What is not a struct has no fields.
        if (!mm.isStruct(a) || mm.objectOf(a)) return [flag(false)];
        const found = Float64Array.from(wordsOf(b), (w) => (w !== null && a.fields.includes(w) ? 1 : 0));
        const [r, c] = mm.isCell(b) || mm.isStr(b) ? mm.shape(b) : [1, 1];
        return [new mm.Mat(r, c, found, false, true)];
      }
      default: {
        // rmfield(s, name), or several names in a cell or string array.
        if (!mm.isStruct(a) || mm.objectOf(a)) bad('structarg');
        const gone = wordsOf(b);
        if (gone.includes(null)) bad('needtext');
        for (const w of gone) if (!a.fields.includes(w)) bad('nofield', w);
        const keep = a.fields.map((_, k) => k).filter((k) => !gone.includes(a.fields[k]));
        return [new mm.Struct(a.rows, a.cols, keep.map((k) => a.fields[k]), a.list.map((rec) => keep.map((k) => rec[k])))];
      }
    }
  };

  A.cell = { FUNCTIONS, KEYWORDS, isName, wordOf, kindOf, gather, run };
})(globalThis.Alisti = globalThis.Alisti || {});
