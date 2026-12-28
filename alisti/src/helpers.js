/*
  Alisti Engine

  Copyright (c) 2026, Augusto Damasceno.
  All rights reserved.

  SPDX-License-Identifier: BSD-2-Clause
*/

/* Short functions that scripts use around the main ones: the names of the operators (plus, mtimes, colon...), small steps
 * on text (count, strtok, insertAfter, isstrprop...), on cells and structs (cell2mat, getfield, orderfields...) and on
 * arrays (range, bounds, issorted, issymmetric, ndgrid, poly...). Needs matrix.js, cell.js and strings.js. engine.js
 * checks the number of values and calls run(). What a function shares with the rest of the engine comes in ctx: op()
 * works out an operator, call() a function, get() and put() the steps of s.a(2) = v.
 * What MATLAB does with each odd value was found by typing calls in it (alisti/tests/matlab_values.json).
 * Tests: alisti/tests/helpers.test.js and test_helpers.py, against helpers_ref.py. */
(function (A) {
  'use strict';
  const M = () => A.matrix;
  // The operator of each name, with two values and with one.
  const TWO = { plus: '+', minus: '-', times: '.*', rdivide: './', ldivide: '.\\', power: '.^', mtimes: '*', mrdivide: '/', mldivide: '\\',
    mpower: '^', eq: '==', ne: '~=', lt: '<', gt: '>', le: '<=', ge: '>=' };
  const ONE = { uminus: 'neg', uplus: 'pos', transpose: ".'", ctranspose: "'" };
  // [fewest, most] values of each function.
  const FUNCTIONS = {
    ...Object.fromEntries(Object.keys(TWO).map((name) => [name, [2, 2]])),
    ...Object.fromEntries(Object.keys(ONE).map((name) => [name, [1, 1]])),
    colon: [2, 3],
    deblank: [1, 1], blanks: [1, 1], newline: [0, 0], splitlines: [1, 1], count: [2, 4], insertAfter: [3, 3], insertBefore: [3, 3],
    eraseBetween: [3, 5], reverse: [1, 1], isspace: [1, 1], isletter: [1, 1], isstrprop: [2, 2], strtok: [1, 2], str2num: [1, 1],
    isStringScalar: [1, 1], cellstr: [1, 1], isvarname: [1, 1], iskeyword: [0, 1],
    cell2mat: [1, 1], getfield: [2, Infinity], setfield: [3, Infinity], orderfields: [1, 2], struct2cell: [1, 1], cell2struct: [2, 3],
    height: [1, 1], width: [1, 1], range: [1, 2], bounds: [1, 3], issorted: [1, 3], issymmetric: [1, 2], ishermitian: [1, 2],
    isdiag: [1, 1], istril: [1, 1], istriu: [1, 1], ndgrid: [1, 2], poly: [1, 1],
  };
  const OUTPUTS = { strtok: 2, str2num: 2, orderfields: 2, bounds: 2, ndgrid: 2 };
  // Functions of text, for which missing is no text.
  const ABSENT = new Set(['deblank', 'cellstr', 'splitlines', 'count', 'insertAfter', 'insertBefore', 'eraseBetween', 'reverse', 'isspace',
    'isletter', 'strtok', 'isStringScalar']);
  // Called with no parentheses as well.
  const BARE = new Set(['newline', 'iskeyword']);
  // The values of an array of numbers, letters or logical values, and their imaginary parts, row by row.
  const vals = (v) => (M().isTyped(v) ? v.list : M().values(v));
  const flag = (yes) => new (M().Mat)(1, 1, Float64Array.of(yes ? 1 : 0), false, true);
  const flags = (rows, cols, list) => new (M().Mat)(rows, cols, Float64Array.from(list, (x) => (x ? 1 : 0)), false, true);

  // ----- text -----
  // White space in MATLAB, which counts 28 to 31 and leaves out char(133), char(160), char(8199) and char(8239).
  const WHITE = new Set([9, 10, 11, 12, 13, 28, 29, 30, 31, 32, 5760, 8192, 8193, 8194, 8195, 8196, 8197, 8198, 8200, 8201, 8202, 8232, 8233,
    8287, 12288]);
  // deblank and cellstr also take NUL off the end.
  const blankAt = (s, k) => s.charCodeAt(k) === 0 || WHITE.has(s.charCodeAt(k));
  const cutEnd = (s) => {
    let n = s.length;
    while (n && blankAt(s, n - 1)) n--;
    return s.slice(0, n);
  };
  // The rows of a char array, one text each.
  const rowsOf = (v) => {
    const s = M().string(v);
    return Array.from({ length: v.rows }, (_, i) => s.slice(i * v.cols, (i + 1) * v.cols));
  };
  // The first cols columns of an array. With none left the result is 0×0.
  const left = (v, cols, ctx) => {
    const mm = M();
    const [r, c] = mm.shape(v);
    return cols && r ? ctx.moved(v, r, cols, (i, j) => i * c + j) : ctx.moved(v, 0, 0);
  };
  const deblank = (v, ctx) => {
    const mm = M();
    if (mm.isStr(v)) return new mm.Str(v.rows, v.cols, v.list.map((s) => (s === null ? null : cutEnd(s))));
    if (mm.isCell(v)) return new mm.Cell(v.rows, v.cols, v.list.map((x) => deblank(x, ctx)));
    if (mm.isChar(v)) return left(v, Math.max(0, ...rowsOf(v).map((s) => cutEnd(s).length)), ctx);
    if (mm.isBox(v) && !mm.isTyped(v)) ctx.bad('needtext');
    if (mm.isFn(v) || mm.isLogical(v)) ctx.bad('needtext');
    // Of numbers it takes off the columns of 0 at the end, as MATLAB.
    const [r, c] = mm.shape(v);
    const [x, y] = [vals(v), mm.imagOf(v)];
    let n = c;
    const zero = (j) => { for (let i = 0; i < r; i++) if (Number(x[i * c + j]) !== 0 || y[i * c + j] !== 0) return false; return true; };
    while (n && zero(n - 1)) n--;
    return left(v, n, ctx);
  };
  const cellstr = (v, bad) => {
    const mm = M();
    const cells = (rows, cols, list) => new mm.Cell(rows, cols, list.map(mm.text));
    if (mm.isStr(v)) return cells(v.rows, v.cols, v.list.map((s) => s || ''));
    if (mm.isCell(v)) {
      return new mm.Cell(v.rows, v.cols, v.list.map((x) => {
        if (mm.isChar(x)) return x;
        if (!mm.isStr(x) || x.list.length !== 1 || x.list[0] === null) bad('celltext');
        return mm.text(x.list[0]);
      }));
    }
    if (!mm.isChar(v)) bad('needtext');
    return mm.numel(v) ? cells(v.rows, 1, rowsOf(v).map(cutEnd)) : cells(1, 1, ['']);
  };
  const blanks = (v, bad) => {
    const mm = M();
    if (mm.isChar(v) || mm.isFn(v) || (mm.isBox(v) && !mm.isTyped(v)) || mm.isComplex(v) || mm.numel(v) > 1) bad('wholenum');
    const n = mm.numel(v) ? Number(vals(v)[0]) : 0;
    if (!Number.isInteger(n)) bad('wholenum');
    if (n > mm.MAX) bad('big', '', mm.MAX);
    return new mm.Mat(1, Math.max(n, 0), new Float64Array(Math.max(n, 0)).fill(32), true);
  };
  // Lines end at \n, at \r\n and at \r. One text gives a column. Each text of a column gives a row, and all need the same
  // number of lines.
  const splitlines = (v, bad) => {
    const mm = M();
    const t = A.strings.texts(v, bad);
    const all = t.list.map((s) => (s === null ? [null] : s.split(/\r\n|\n|\r/)));
    const count = all.length ? all[0].length : 1;
    if (all.some((x) => x.length !== count)) bad('splitcount');
    const kind = t.kind === 'string' ? 'string' : 'cell';
    if (count === 1) return A.strings.back({ kind, rows: t.rows, cols: t.cols }, all.map((x) => x[0]));
    if (all.length === 1) return A.strings.back({ kind, rows: count, cols: 1 }, all[0]);
    if (t.cols > 1) bad('splitshape');
    return A.strings.back({ kind, rows: t.rows, cols: count }, all.flat());
  };
  // The value of an option after its name, which may be cut short, as MATLAB: 'Ignore' is 'IgnoreCase'.
  const starts = (v, full) => {
    const word = A.cell.wordOf(v);
    return Boolean(word) && full.toLowerCase().startsWith(word.toLowerCase());
  };
  // count(t, parts): how many times any of the parts is in each text. At each place the first part that fits counts,
  // and the search goes on after it.
  const count = (args, bad) => {
    const mm = M();
    const t = A.strings.texts(args[0], bad);
    let parts = A.strings.texts(args[1], bad).list;
    if (parts.includes(null)) bad('missing');
    let fold = (s) => s;
    if (args.length > 2) {
      const tf = args[3];
      if (args.length < 4 || !starts(args[2], 'IgnoreCase') || mm.isBox(tf) || mm.isFn(tf) || mm.isChar(tf) || mm.isComplex(tf) || mm.numel(tf) !== 1
        || Number.isNaN(Number(vals(tf)[0]))) bad('textopt');
      if (Number(vals(tf)[0])) fold = (s) => mm.string(A.strings.run('lower', [mm.text(s)], bad)[0]);
    }
    parts = parts.map(fold);
    return mm.tidy(new mm.Mat(t.rows, t.cols, Float64Array.from(t.list, (raw) => {
      if (raw === null) return 0;
      const s = fold(raw);
      let n = 0;
      // '' fits at every place, the end too, but not right after a part that was found.
      let end = -1;
      for (let i = 0; i <= s.length;) {
        const hit = parts.find((p) => (p ? s.startsWith(p, i) : i !== end));
        if (hit !== undefined) n += 1;
        i += hit ? hit.length : 1;
        if (hit) end = i;
      }
      return n;
    })));
  };
  // Places in the texts t: a text to look for, or whole numbers, one for all the texts or one for each. Gives { text(k) }
  // or { at(k) }.
  const placesIn = (v, t, least, bad) => {
    const mm = M();
    const fits = (n, [r, c]) => { if (n !== 1 && (r !== t.rows || c !== t.cols)) bad('cmpsize'); };
    const pick = (list) => (k) => list[list.length === 1 ? 0 : k];
    if (mm.isStr(v) || mm.isCell(v) || mm.isChar(v)) {
      const p = A.strings.texts(v, bad);
      fits(p.list.length, [p.rows, p.cols]);
      return { text: pick(p.list) };
    }
    if (mm.isFn(v) || mm.isStruct(v) || mm.isLogical(v)) bad('extractpos');
    const list = Array.from(vals(v), Number);
    fits(list.length, mm.shape(v));
    if (mm.isComplex(v) || !list.every((x) => Number.isInteger(x) && x >= least)) bad('extractpos');
    return { at: pick(list) };
  };
  // insertAfter and insertBefore: the new text goes beside every match, or beside the letter of that number.
  const insert = ([text, where, added], after, bad) => {
    const t = A.strings.texts(text, bad);
    const p = placesIn(where, t, after ? 0 : 1, bad);
    const add = A.strings.texts(added, bad);
    if (add.list.length !== 1 && (add.rows !== t.rows || add.cols !== t.cols)) bad('cmpsize');
    return A.strings.back(t, t.list.map((s, k) => {
      const more = add.list[add.list.length === 1 ? 0 : k];
      if (s === null) return null;
      // A <missing> put in a text leaves no text: <missing> among strings, and '' in the other kinds.
      const gone = t.kind === 'string' ? null : '';
      if (p.at) {
        const n = p.at(k) - (after ? 0 : 1);
        if (n > s.length) bad('extractpos');
        return more === null ? gone : s.slice(0, n) + more + s.slice(n);
      }
      const mark = p.text(k);
      if (mark === null || !s.includes(mark)) return s;
      if (more === null) return gone;
      if (mark === '') return more + Array.from({ length: s.length }, (_, i) => s[i] + more).join('');
      return s.split(mark).join(after ? mark + more : more + mark);
    }));
  };
  // eraseBetween(t, first, last): with two texts, what is between each pair of them goes away, and the pair stays. A
  // place given as a number goes away too. 'Boundaries' changes both.
  const eraseBetween = (args, bad) => {
    let edge = null;
    const t = A.strings.texts(args[0], bad);
    if (args.length > 3) {
      edge = args.length === 5 && starts(args[3], 'Boundaries') ? ['inclusive', 'exclusive'].findIndex((w) => starts(args[4], w)) : -1;
      if (edge < 0) bad('textopt');
      edge = edge === 0;
    }
    const [first, last] = [placesIn(args[1], t, 1, bad), placesIn(args[2], t, 0, bad)];
    const [inA, inB] = [edge === null ? Boolean(first.at) : edge, edge === null ? Boolean(last.at) : edge];
    return A.strings.back(t, t.list.map((s, k) => {
      if (s === null) return null;
      const [p, q] = [first.at ? first.at(k) : 0, last.at ? last.at(k) : 0];
      const [from, to] = [first.text ? first.text(k) : '', last.text ? last.text(k) : ''];
      if (p > s.length + 1 || q > s.length || (first.at && last.at && p > q + (edge === false ? -1 : 1))) bad('extractpos');
      if (from === null || to === null) return s;
      let out = '';
      let done = 0;
      do {
        // [i, a) is the first mark and [b, j) is the last one.
        const i = first.at ? p - 1 : s.indexOf(from, done);
        const a = first.at ? p : i + from.length;
        if (i < 0) break;
        const b = last.at ? q - 1 : s.indexOf(to, first.at && inA ? i : a);
        const j = last.at ? q : b + to.length;
        // The numbers 2, 1 name nothing, and neither do marks in the other order.
        if (b < 0 || (last.at ? j < (first.at && inA ? i : a) : false)) break;
        const [cut, end] = [inA ? i : a, inB ? j : b];
        out += s.slice(done, cut);
        done = Math.max(cut, end);
        if (!inB) {
          out += s.slice(done, Math.max(done, j));
          done = Math.max(done, j);
        }
      } while (first.text && last.text && from.length + to.length && done < s.length);
      return out + s.slice(done);
    }));
  };
  const reverse = (v, bad) => {
    const mm = M();
    const t = A.strings.texts(v, bad);
    if (mm.isChar(v) && !t.list[0].length) return v;
    return A.strings.back(t, t.list.map((s) => (s === null ? null : s.split('').reverse().join(''))));
  };
  // The kinds of letters of isstrprop, by the general category of Unicode, which is what MATLAB's answers follow.
  const isHex = (c) => [[48, 57], [65, 70], [97, 102], [0xff21, 0xff26], [0xff41, 0xff46]].some(([a, b]) => c >= a && c <= b);
  const KINDS = {
    alpha: /\p{L}/u, alphanum: /[\p{L}\p{Nd}]/u, cntrl: /[\p{Cc}\p{Cf}\p{Zl}\p{Zp}]/u, digit: /\p{Nd}/u, graphic: /[\p{L}\p{M}\p{N}\p{P}\p{S}]/u,
    lower: /\p{Ll}/u, print: /[\p{L}\p{M}\p{N}\p{P}\p{S}\p{Zs}]/u, punct: /\p{P}/u, upper: /\p{Lu}/u,
    wspace: { test: (s) => WHITE.has(s.charCodeAt(0)) }, xdigit: { test: (s) => isHex(s.charCodeAt(0)) || /\p{Nd}/u.test(s) },
  };
  // Which letters of a text are of a kind, for each code. Half a pair of UTF-16 is no letter.
  const which = (codes, kind) => {
    const known = new Map();
    return Array.from(codes, (x) => {
      const c = Number(x);
      if (!known.has(c)) known.set(c, c >= 0 && c < 65536 && KINDS[kind].test(String.fromCharCode(c)));
      return known.get(c);
    });
  };
  // isspace and isletter: false for each value that is not text.
  const letters = (v, kind, bad) => {
    const mm = M();
    if (mm.isStr(v)) {
      const s = A.strings.single(v, bad);
      return flags(s ? 1 : 0, s.length, which(Array.from({ length: s.length }, (_, k) => s.charCodeAt(k)), kind));
    }
    if (mm.isFn(v)) return flag(false);
    const [r, c] = mm.shape(v);
    return flags(r, c, mm.isChar(v) ? which(v.data, kind) : new Array(r * c).fill(false));
  };
  const isstrprop = (v, word, bad) => {
    const mm = M();
    const kind = (A.cell.wordOf(word) || '').toLowerCase();
    if (!Object.prototype.hasOwnProperty.call(KINDS, kind)) bad('letterkind');
    const one = (x) => {
      if (mm.isFn(x) || mm.isLogical(x) || mm.isComplex(x) || (mm.isBox(x) && !mm.isTyped(x))) bad('needtext');
      const [r, c] = mm.shape(x);
      // Codes past 65535 start again from 0, as MATLAB.
      return flags(r, c, which(Array.from(vals(x), (d) => Math.trunc(Number(d)) % 65536), kind));
    };
    if (mm.isStr(v)) {
      const all = v.list.map((s) => (s === null ? flags(0, 0, []) : flags(1, s.length, which(Array.from({ length: s.length }, (_, k) => s.charCodeAt(k)), kind))));
      return all.length === 1 ? all[0] : new mm.Cell(v.rows, v.cols, all);
    }
    return mm.isCell(v) ? new mm.Cell(v.rows, v.cols, v.list.map(one)) : one(v);
  };
  // strtok: the first piece between marks, and what comes after it, with its mark. Without marks, white space of ASCII.
  const strtok = (v, given, ctx) => {
    const mm = M();
    let marks = [9, 10, 11, 12, 13, 32];
    if (given !== undefined) {
      const codesOf = (x) => {
        if (mm.isStr(x)) {
          if (x.list.includes(null)) ctx.bad('missing');
          return x.list.flatMap((s) => Array.from({ length: s.length }, (_, k) => s.charCodeAt(k)));
        }
        if (mm.isCell(x)) return x.list.flatMap(codesOf);
        if (mm.isFn(x) || mm.isStruct(x)) ctx.bad('needtext');
        return Array.from(vals(x), Number);
      };
      marks = codesOf(given);
    }
    const at = new Set(marks);
    const span = (n, code) => {
      let a = 0;
      while (a < n && at.has(code(a))) a++;
      let b = a;
      while (b < n && !at.has(code(b))) b++;
      return [a, b];
    };
    const one = (x) => {
      const [r, c] = mm.shape(x);
      // Of a matrix MATLAB reads as many values as its longer side has, down the columns.
      const n = r && c ? Math.max(r, c) : 0;
      const place = (k) => (k % r) * c + Math.floor(k / r);
      const list = vals(x);
      const [a, b] = span(n, (k) => Number(list[place(k)]));
      const piece = (from, to) => (to === from ? ctx.moved(x, 0, 0)
        : c === 1 && r > 1 ? ctx.moved(x, to - from, 1, (i) => place(from + i)) : ctx.moved(x, 1, to - from, (i, j) => place(from + j)));
      return [piece(a, b), piece(b, n)];
    };
    if (mm.isStr(v)) {
      const all = v.list.map((s) => {
        if (s === null) return [null, ''];
        const [a, b] = span(s.length, (k) => s.charCodeAt(k));
        return [s.slice(a, b), s.slice(b)];
      });
      return [0, 1].map((k) => new mm.Str(v.rows, v.cols, all.map((x) => x[k])));
    }
    if (mm.isCell(v)) {
      const all = v.list.map((x) => (mm.isChar(x) ? one(x) : [x, mm.empty()]));
      return [0, 1].map((k) => new mm.Cell(v.rows, v.cols, all.map((x) => x[k])));
    }
    if (mm.isFn(v) || mm.isStruct(v)) ctx.bad('needtext');
    return one(v);
  };
  // str2num works the text out as [text], with no variables. Text, a cell array and an error give [] and false.
  const str2num = (v, ctx) => {
    const mm = M();
    if (!mm.isChar(v) && !(mm.isStr(v) && v.list.length === 1 && v.list[0] !== null)) ctx.bad('onetext');
    const lines = mm.isStr(v) ? [v.list[0]] : rowsOf(v);
    const got = lines.join('').trim() ? ctx.value('[' + lines.join(';\n') + ']') : null;
    const ok = got !== null && !mm.isChar(got) && !mm.isStr(got) && !mm.isCell(got);
    return [ok ? got : mm.empty(), flag(ok)];
  };

  // ----- cell arrays and structs -----
  // cell2mat joins along the shorter side of the cell array first, as MATLAB: with fewer rows than columns each row is
  // joined, and else each column.
  const cell2mat = (c, ctx) => {
    const mm = M();
    if (!mm.isCell(c)) ctx.bad('cellfirst');
    if (!c.list.length) return mm.empty();
    if (c.list.some(mm.isCell)) ctx.bad('cellmat');
    if (c.list.length === 1) return c.list[0];
    if (c.list.some(mm.isFn)) ctx.bad('cellmat');
    // Sizes must agree, also those of empty pieces. Only [] fits everywhere.
    const line = (list, side) => {
      const sizes = list.map(mm.shape).filter(([r, k]) => r || k).map((s) => s[side]);
      if (sizes.some((s) => s !== sizes[0])) ctx.bad('cellmat');
      return ctx.join(side ? list.map((v) => [v]) : [list]);
    };
    const at = (i, j) => c.list[i * c.cols + j];
    const row = (i) => Array.from({ length: c.cols }, (_, j) => at(i, j));
    const col = (j) => Array.from({ length: c.rows }, (_, i) => at(i, j));
    try {
      if (c.rows < c.cols) return line(Array.from({ length: c.rows }, (_, i) => line(row(i), 0)), 1);
      return line(Array.from({ length: c.cols }, (_, j) => line(col(j), 1)), 0);
    } catch (e) {
      if (e instanceof A.AlistiError && e.code !== 'big') ctx.bad('cellmat');
      throw e;
    }
  };
  // The steps of getfield and setfield: 'a' is .a, and {2} is (2).
  const stepsOf = (list, bad) => list.map((v) => {
    const mm = M();
    if (mm.isCell(v)) return { kind: '()', list: mm.listF(v) };
    const field = A.cell.wordOf(v);
    if (field === null) bad('fieldsteps');
    return { kind: '.', field };
  });
  const getfield = (args, ctx) => {
    const steps = stepsOf(args.slice(1), ctx.bad).filter((s) => s.kind === '.' || s.list.length);
    if (!steps.length) return args[0];
    const list = ctx.get(args[0], steps);
    if (!list.length) ctx.bad('list', ctx.name, 0);
    return list[0];
  };
  const setfield = (args, ctx) => {
    const mm = M();
    const [s] = args;
    // An empty value of any kind but a string becomes a struct, as MATLAB.
    const none = (mm.isMat(s) || mm.isCell(s) || mm.isTyped(s)) && s.rows === 0 && s.cols === 0;
    if (!mm.isStruct(s) && !none) ctx.bad('structarg');
    const steps = stepsOf(args.slice(1, -1), ctx.bad);
    if (!steps.some((x) => x.kind === '.') || steps.some((x) => x.list && !x.list.length)) ctx.bad('fieldsteps');
    // [] at places of a value takes them out, as s.a(2) = [].
    const v = args[args.length - 1];
    const gone = steps[steps.length - 1].kind === '()' && mm.isMat(v) && v.rows === 0 && v.cols === 0;
    return ctx.put(none ? null : s, steps, gone ? mm.NOTHING : v);
  };
  const plainStruct = (s) => M().isStruct(s) && !M().objectOf(s);
  // orderfields: the names in the order of their codes, or in the order of another struct, of a list of names or of numbers.
  const orderfields = (args, bad) => {
    const mm = M();
    const [s, how] = args;
    if (!plainStruct(s)) bad('structarg');
    const n = s.fields.length;
    let order;
    if (how === undefined) order = [...s.fields].sort((a, b) => (a < b ? -1 : 1));
    else if (plainStruct(how)) order = how.fields;
    else if (mm.isStr(how)) order = how.list;
    else if (mm.isCell(how) && how.list.every(mm.isChar)) order = how.list.map(A.cell.wordOf);
    else if (mm.isBox(how) ? !mm.isTyped(how) : (mm.isFn(how) || mm.isChar(how) || mm.isLogical(how) || mm.isComplex(how))) bad('fieldorder');
    else order = Array.from(vals(how), (k) => s.fields[Number(k) - 1]);
    const at = order.map((name) => s.fields.indexOf(name));
    if (at.length !== n || at.includes(-1) || new Set(at).size !== n) bad('fieldorder');
    return [new mm.Struct(s.rows, s.cols, at.map((k) => s.fields[k]), s.list.map((rec) => at.map((k) => rec[k]))),
      mm.tidy(new mm.Mat(n, 1, Float64Array.from(at, (k) => k + 1)))];
  };
  // The values of a struct in a column of cells, with a column for each struct of a column.
  const struct2cell = (s, bad) => {
    if (!plainStruct(s)) bad('structarg');
    if (s.cols !== 1) bad('thirddim');
    const n = s.fields.length;
    return new (M().Cell)(n, s.rows, Array.from({ length: n * s.rows }, (_, k) => s.list[k % s.rows][Math.floor(k / s.rows)]));
  };
  const cell2struct = (args, bad) => {
    const mm = M();
    const [c, given] = args;
    const dim = args.length > 2 ? args[2] : 1;
    if (!mm.isCell(c)) bad('cellfirst');
    if (dim !== 1 && dim !== 2) bad('textdim');
    let names;
    if (mm.isStr(given)) names = given.list;
    else if (mm.isChar(given)) names = rowsOf(given);
    else if (mm.isCell(given) && given.list.every(mm.isChar)) names = mm.listF(given).map(A.cell.wordOf);
    else bad('cellfields');
    const [n, count] = dim === 1 ? [c.rows, c.cols] : [c.cols, c.rows];
    if (names.length !== n) bad('cellfields');
    names.forEach((name, k) => { if (!A.cell.isName(name) || names.indexOf(name) !== k) bad('fieldname', name || 'cell2struct'); });
    return new mm.Struct(count, 1, names, Array.from({ length: count }, (_, i) => names.map((_x, k) => c.list[dim === 1 ? k * c.cols + i : i * c.cols + k])));
  };

  // ----- arrays -----
  // The two parts of a matrix of double, single or logical values, for the tests of its shape.
  const parts = (v, bad) => {
    const mm = M();
    if (mm.isFn(v) || mm.isChar(v) || (mm.isBox(v) && !(mm.isTyped(v) && v.kind === 'single'))) bad('floatonly');
    const [r, c] = mm.shape(v);
    return [r, c, vals(v), mm.imagOf(v)];
  };
  // issymmetric and ishermitian: A equal to its transpose, or to minus it with 'skew'.
  const mirrored = (args, conj, bad) => {
    const [r, c, x, y] = parts(args[0], bad);
    let sign = 1;
    if (args.length > 1) {
      const k = ['skew', 'nonskew'].findIndex((w) => starts(args[1], w));
      if (k < 0) bad('skewopt');
      sign = k ? 1 : -1;
    }
    if (r !== c) return false;
    for (let i = 0; i < r; i++) {
      for (let j = i; j < c; j++) {
        const [p, q] = [i * c + j, j * c + i];
        if (!(x[p] === sign * x[q] && y[p] === (conj ? -sign : sign) * y[q])) return false;
      }
    }
    return true;
  };
  // Every value where out(i, j) is 0.
  const clear = (v, out, bad) => {
    const [r, c, x, y] = parts(v, bad);
    for (let i = 0; i < r; i++) for (let j = 0; j < c; j++) if (out(i, j) && !(x[i * c + j] === 0 && y[i * c + j] === 0)) return false;
    return true;
  };
  const DIRECTIONS = ['ascend', 'descend', 'monotonic', 'strictascend', 'strictdescend', 'strictmonotonic'];
  // issorted: sort would leave every value in its place. The strict directions also want no two equal neighbors and no NaN.
  const issorted = (args, ctx) => {
    const mm = M();
    const { bad } = ctx;
    const [v, ...rest] = args;
    if (mm.isFn(v)) bad('fnop');
    if (mm.isStruct(v)) bad('structop');
    if (mm.isAbsent(v)) bad('missing');
    if (mm.isCell(v)) {
      if (rest.length) bad('sortedopt');
      if (v.rows > 1 && v.cols > 1) bad('vector');
      A.strings.texts(v, bad);
    }
    const text = (w) => mm.isChar(w) || mm.isStr(w);
    let dim = 0;
    let rows = false;
    let way = 'ascend';
    if (rest.length && !text(rest[0])) {
      const d = mm.isFn(rest[0]) || (mm.isBox(rest[0]) && !mm.isTyped(rest[0])) || mm.isLogical(rest[0]) || mm.isComplex(rest[0]) || mm.numel(rest[0]) !== 1 ? NaN : Number(vals(rest[0])[0]);
      if (!Number.isInteger(d) || d < 1) bad('dim');
      dim = d;
      rest.shift();
    } else if (rest.length && starts(rest[0], 'rows') && !mm.isStr(v)) {
      rows = true;
      if (rest.length > 1) bad('sortedopt');
      rest.shift();
    }
    if (rest.length) {
      const fits = DIRECTIONS.filter((w) => starts(rest[0], w));
      if (rest.length > 1 || fits.length !== 1) bad('sortedopt');
      [way] = fits;
    }
    const [r, c] = mm.shape(v);
    if (!dim) dim = r === 1 && !rows ? 2 : 1;
    if (!mm.numel(v) || dim > 2) return true;
    if (rows) return mm.values(ctx.call('sortrows', [v], 2)[1]).every((k, i) => k === i + 1);
    const strict = way.startsWith('strict');
    const kept = (word) => {
      const at = mm.values(ctx.call('sort', mm.isCell(v) ? [v] : [v, dim, mm.text(word)], 2)[1]);
      return at.every((k, p) => k === (dim === 1 ? Math.floor(p / c) : p % c) + 1);
    };
    if (strict) {
      const list = mm.isStr(v) ? v.list : vals(v);
      const imag = mm.isStr(v) || mm.isTyped(v) ? null : mm.imagOf(v);
      const step = dim === 1 ? c : 1;
      for (let p = 0; p < r * c; p++) {
        if (list[p] === null || list[p] !== list[p] || (imag && imag[p] !== imag[p])) return false;
        const last = dim === 1 ? p + c >= r * c : p % c === c - 1;
        if (!last && list[p] === list[p + step] && (!imag || imag[p] === imag[p + step])) return false;
      }
    }
    if (way.endsWith('monotonic')) return kept('ascend') || kept('descend');
    return kept(way.replace('strict', ''));
  };
  // ndgrid(x, y): x down the rows and y along the columns, as numpy.meshgrid with indexing='ij'.
  const ndgrid = (args, n, ctx) => {
    const mm = M();
    if (args.some(mm.isFn)) ctx.bad('fnop');
    const [x, y] = [args[0], args.length > 1 ? args[1] : args[0]];
    const at = (v) => { const [r, c] = mm.shape(v); return (k) => (k % r) * c + Math.floor(k / r); };
    const rows = mm.numel(x);
    const cols = args.length === 1 && n < 2 ? 1 : mm.numel(y);
    if (rows * cols > mm.MAX) ctx.bad('big', '', mm.MAX);
    const [px, py] = [at(x), at(y)];
    return [ctx.moved(x, rows, cols, (i) => px(i)), ...(n > 1 ? [ctx.moved(y, rows, cols, (_, j) => py(j))] : [])];
  };
  // poly: the coefficients of the polynomial with these roots, one factor (x - r) at a time. The roots of a matrix are
  // its eigenvalues. Roots that are NaN or Inf are left out, as MATLAB, and pairs a ± bi give real coefficients.
  const poly = (v, ctx) => {
    const mm = M();
    const { bad, op } = ctx;
    if (mm.isFn(v) || mm.isChar(v) || (mm.isBox(v) && !mm.isTyped(v))) bad('polyarg');
    const [r, c] = mm.shape(v);
    if (r !== c && r !== 1 && c !== 1) bad('polyarg');
    let z = v;
    if (r === c) {
      if (mm.isLogical(v) || (mm.isTyped(v) && v.kind !== 'single')) bad('floatonly');
      if (r > 1) [z] = ctx.call('eig', [v], 1);
    }
    const like = mm.isTyped(z) ? ctx.call(z.kind, [1], 1)[0] : 1;
    const count = mm.numel(z);
    const [x, y] = [vals(z), mm.imagOf(z)];
    const keep = Array.from({ length: count }, (_, k) => k).filter((k) => Number.isFinite(Number(x[k])) && Number.isFinite(y[k]));
    let out = like;
    for (const k of keep) {
      const root = ctx.moved(z, 1, 1, () => k);
      out = op('-', ctx.join([[out, 0]]), ctx.join([[0, op('.*', root, out)]]));
    }
    const pairs = new Map();
    for (const k of keep) {
      const key = Number(x[k]) + ' ' + Math.abs(y[k]);
      pairs.set(key, (pairs.get(key) || 0) + Math.sign(y[k]));
    }
    return mm.isComplex(out) && [...pairs.values()].every((t) => t === 0) ? mm.realOf(out) : out;
  };

  // The outputs of a call, as a list.
  const run = (name, args, n, ctx) => {
    const mm = M();
    const { bad } = ctx;
    const [a, b] = args;
    // missing alone is no text: isspace(missing) is false.
    if (name.startsWith('insert') && args.slice(1).some(mm.isAbsent)) bad('needtext');
    if (ABSENT.has(name) && mm.isAbsent(a)) {
      if (!name.startsWith('is')) bad('needtext');
      return [name === 'isStringScalar' ? flag(false) : flags(a.rows, a.cols, a.list.map(() => false))];
    }
    if (TWO[name]) return [ctx.op(TWO[name], a, b)];
    if (ONE[name]) return [ctx.op(ONE[name], a)];
    // Outputs of another function, whose errors name this one.
    const beside = (f, rest) => ctx.call(f, rest.length ? [a, mm.empty(), ...rest] : [a], 1)[0];
    switch (name) {
      case 'colon': return [ctx.range(args)];
      case 'deblank': return [deblank(a, ctx)];
      case 'cellstr': return [cellstr(a, bad)];
      case 'blanks': return [blanks(a, bad)];
      case 'newline': return [mm.text('\n')];
      case 'splitlines': return [splitlines(a, bad)];
      case 'count': return [count(args, bad)];
      case 'insertAfter': case 'insertBefore': return [insert(args, name === 'insertAfter', bad)];
      case 'eraseBetween': return [eraseBetween(args, bad)];
      case 'reverse': return [reverse(a, bad)];
      case 'isspace': return [letters(a, 'wspace', bad)];
      case 'isletter': return [letters(a, 'alpha', bad)];
      case 'isstrprop': return [isstrprop(a, b, bad)];
      case 'strtok': return strtok(a, b, ctx);
      case 'str2num': return str2num(a, ctx);
      case 'isStringScalar': return [flag(mm.isStr(a) && a.list.length === 1)];
      case 'isvarname': { const s = A.cell.wordOf(a); return [flag(A.cell.isName(s) && s.length <= 2048)]; }
      case 'iskeyword': {
        const words = [...A.cell.KEYWORDS].sort();
        return [args.length ? flag(words.includes(A.cell.wordOf(a))) : new mm.Cell(words.length, 1, words.map(mm.text))];
      }
      case 'cell2mat': return [cell2mat(a, ctx)];
      case 'getfield': return [getfield(args, ctx)];
      case 'setfield': return [setfield(args, ctx)];
      case 'orderfields': return orderfields(args, bad);
      case 'struct2cell': return [struct2cell(a, bad)];
      case 'cell2struct': return [cell2struct(args, bad)];
      case 'height': case 'width': return [mm.isFn(a) ? 1 : mm.shape(a)[name === 'height' ? 0 : 1]];
      case 'range': return [ctx.op('-', beside('max', args.slice(1)), beside('min', args.slice(1)))];
      case 'bounds':
        if (args.slice(1).some((w) => starts(w, 'comparisonmethod'))) bad('flag');
        return ['min', 'max'].slice(0, Math.max(n, 1)).map((f) => beside(f, args.slice(1)));
      case 'issorted': return [flag(issorted(args, ctx))];
      case 'issymmetric': case 'ishermitian': return [flag(mirrored(args, name === 'ishermitian', bad))];
      case 'isdiag': return [flag(clear(a, (i, j) => i !== j, bad))];
      case 'istril': return [flag(clear(a, (i, j) => i < j, bad))];
      case 'istriu': return [flag(clear(a, (i, j) => i > j, bad))];
      case 'ndgrid': return ndgrid(args, n, ctx);
      default: return [poly(a, ctx)];
    }
  };

  A.helpers = { FUNCTIONS, OUTPUTS, BARE, run };
})(globalThis.Alisti = globalThis.Alisti || {});
