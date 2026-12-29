/*
  Alisti Strings

  Copyright (c) 2026, Augusto Damasceno.
  All rights reserved.

  SPDX-License-Identifier: BSD-2-Clause
*/
/* Functions on text: upper, strtrim, strcat, strrep, strsplit, strjoin, strcmp, strfind, contains, replace, int2str,
 * mat2str... and the kind of a value: ischar, isstring, isnumeric, iscellstr, class, isequal and isequaln. Call forms are
 * MATLAB's. Needs matrix.js, text.js and cell.js. engine.js checks the number of values and calls these.
 * Text is one row of char, a string array, or a cell array of rows of char. The result has the kind and the shape of
 * the first text. Every position counts UTF-16 code units, as MATLAB.
 * Tests: alisti/tests/strings.test.js and test_strings.py, against Python's str and re. */
(function (A) {
  'use strict';
  const M = () => A.matrix;
  // [fewest, most] values of each function.
  const FUNCTIONS = {
    upper: [1, 1], lower: [1, 1], strtrim: [1, 1], strcat: [1, Infinity], strrep: [3, 3], strsplit: [1, 4], strjoin: [1, 2],
    strcmp: [2, 2], strcmpi: [2, 2], strncmp: [3, 3], strncmpi: [3, 3], strfind: [2, 2], contains: [2, 4], startsWith: [2, 4],
    endsWith: [2, 4], replace: [3, 3], int2str: [1, 1], mat2str: [1, 3], ischar: [1, 1], isstring: [1, 1],
    isnumeric: [1, 1], iscellstr: [1, 1], isequal: [2, Infinity], isequaln: [2, Infinity], class: [1, 1], ndims: [1, 1], ismissing: [1, 2],
  };
  const flag = (yes) => new (M().Mat)(1, 1, Float64Array.of(yes ? 1 : 0), false, true);
  const flags = (rows, cols, list) => new (M().Mat)(rows, cols, Float64Array.from(list, (x) => (x ? 1 : 0)), false, true);

  // The texts of v: { kind, rows, cols, list }, null for <missing>. bad(code) stops when v is not text.
  const texts = (v, bad) => {
    const mm = M();
    const one = (x) => {
      if (x.rows > 1) bad('textrow');
      return mm.string(x);
    };
    if (mm.isStr(v)) return { kind: 'string', rows: v.rows, cols: v.cols, list: v.list };
    if (mm.isChar(v)) return { kind: 'char', rows: 1, cols: 1, list: [one(v)] };
    if (!mm.isCell(v)) bad('needtext');
    if (!v.list.every(mm.isChar)) bad('celltext');
    return { kind: 'cell', rows: v.rows, cols: v.cols, list: v.list.map(one) };
  };
  // A list of texts in the kind and shape of t.
  const back = (t, list) => {
    const mm = M();
    if (t.kind === 'char') return mm.text(list[0]);
    return t.kind === 'string' ? new mm.Str(t.rows, t.cols, list) : new mm.Cell(t.rows, t.cols, list.map(mm.text));
  };
  // The text of one row of char or of one string.
  const single = (v, bad) => {
    const mm = M();
    if (!mm.isChar(v) && !mm.isStr(v)) bad('onetext');
    if (mm.isChar(v) ? v.rows > 1 : v.list.length !== 1) bad('onetext');
    if (mm.isStr(v) && v.list[0] === null) bad('missing');
    return mm.isStr(v) ? v.list[0] : mm.string(v);
  };
  // The value 0 or 1 of an option.
  const onOff = (v, bad) => {
    const mm = M();
    const plain = !mm.isBox(v) && !mm.isFn(v) && !mm.isChar(v) && !mm.isComplex(v) && mm.numel(v) === 1;
    const x = plain ? mm.values(v)[0] : NaN;
    if (x !== 0 && x !== 1) bad('textopt');
    return x === 1;
  };

  // One letter in the other case. A letter whose other case takes two letters, as ß, stays.
  const cased = (s, up) => {
    let out = '';
    for (let i = 0; i < s.length; i++) {
      const c = up ? s[i].toUpperCase() : s[i].toLowerCase();
      out += c.length === 1 ? c : s[i];
    }
    return out;
  };
  // A char array of any shape, a string array or a cell array of text in the other case. What has no letters comes back
  // as it is, as MATLAB: upper(5) is 5.
  const recase = (v, up, bad) => {
    const mm = M();
    if (!mm.isChar(v) && !mm.isStr(v) && !mm.isCell(v)) return v;
    const letters = (x) => new mm.Mat(x.rows, x.cols, mm.codes(cased(mm.string(x), up)), true);
    if (mm.isChar(v)) return letters(v);
    if (mm.isAbsent(v)) return v;
    if (mm.isStr(v)) return new mm.Str(v.rows, v.cols, v.list.map((s) => (s === null ? null : cased(s, up))));
    if (!v.list.every(mm.isChar)) bad('celltext');
    return new mm.Cell(v.rows, v.cols, v.list.map(letters));
  };

  // White space for strtrim: NUL and Unicode's White_Space less char(133), char(160), char(8199) and char(8239), which
  // MATLAB keeps (https://www.mathworks.com/help/matlab/ref/strtrim.html).
  const SPACES = new Set([0, 9, 10, 11, 12, 13, 32, 5760, 8192, 8193, 8194, 8195, 8196, 8197, 8198, 8200, 8201, 8202, 8232, 8233,
    8287, 12288]);
  const trim = (s) => {
    let a = 0;
    let b = s.length;
    while (a < b && SPACES.has(s.charCodeAt(a))) a++;
    while (b > a && SPACES.has(s.charCodeAt(b - 1))) b--;
    return s.slice(a, b);
  };
  const strtrim = (v, bad) => {
    const mm = M();
    if (mm.isChar(v) && v.rows > 1) {
      // The rows keep one length: they lose the columns of white space that every row shares.
      const blank = (j) => Array.from({ length: v.rows }, (_, i) => v.data[i * v.cols + j]).every((x) => SPACES.has(x));
      let a = 0;
      let b = v.cols;
      while (a < b && blank(a)) a++;
      while (b > a && blank(b - 1)) b--;
      if (a === b) return mm.text('');
      const data = Float64Array.from({ length: v.rows * (b - a) }, (_, k) => v.data[Math.floor(k / (b - a)) * v.cols + a + (k % (b - a))]);
      return new mm.Mat(v.rows, b - a, data, true);
    }
    const t = texts(v, bad);
    return back(t, t.list.map((s) => (s === null ? null : trim(s))));
  };

  // strcat(a, b, ...): a row of char loses the ASCII white space at its end, also beside a string array or a cell
  // array, whose own texts lose nothing, as MATLAB: strcat({'a '}, 'b ') is {'a b'}. The result is a string array when
  // one is in the call, or else a cell array, or else char. When nothing is left of rows of char it is 1 × 0, and
  // 0 × 0 when every one was 0 × 0.
  const strcat = (values, bad) => {
    const mm = M();
    // Beside char arrays alone, a number is the letter of that code: strcat('a', 66) is 'aB', and its spaces stay.
    const codes = values.map(isCodes);
    if (codes.includes(true) && !values.every((v, k) => codes[k] || mm.isChar(v))) bad('needtext');
    const args = values.map((v, k) => (codes[k] ? mm.toChar(v) : v));
    // Char arrays with the same count of rows go side by side. One row goes beside every row of the others.
    if (args.every(mm.isChar) && (codes.includes(true) || args.some((v) => v.rows > 1))) {
      const full = args.map((v, k) => ({ v, own: values[k], cut: !codes[k] })).filter(({ v }) => mm.numel(v));
      const rows = full.reduce((most, { v }) => Math.max(most, v.rows), 0);
      if (full.some(({ v }) => v.rows !== 1 && v.rows !== rows)) bad('cmpsize');
      const line = ({ v, cut }, i) => {
        const at = v.rows === 1 ? 0 : i;
        const s = mm.letters(Array.from(v.data.subarray(at * v.cols, (at + 1) * v.cols)));
        return cut ? s.padEnd(v.cols) : s;
      };
      // The columns of white space and of char(0) that every row of a char array ends in go away. Numbers lose only the
      // columns of 0 at the end: strcat('a', [66 0]) is 'aB'.
      const kept = full.map((one) => {
        const lines = Array.from({ length: one.v.rows }, (_, i) => line(one, i));
        const at = one.cut ? null : mm.values(one.own);
        let width = one.v.cols;
        if (one.cut) width = Math.max(...lines.map((s) => s.replace(/[ \t\n\v\f\r\0]+$/, '').length));
        else while (width && lines.every((_, i) => at[i * one.v.cols + width - 1] === 0)) width -= 1;
        return lines.map((s) => s.slice(0, width));
      });
      const made = Array.from({ length: rows }, (_, i) => kept.map((lines) => lines[lines.length === 1 ? 0 : i]).join(''));
      if (!rows) return mm.text('');
      return new mm.Mat(rows, made[0].length, mm.codes(made.join('')), true);
    }
    const all = args.map((v) => texts(v, bad)).map((t) => (t.kind === 'char' ? { ...t, list: [t.list[0].replace(/[ \t\n\v\f\r\0]+$/, '')] } : t));
    if (all.every((t) => t.kind === 'char')) {
      const s = all.map((t) => t.list[0]).join('');
      return s || !args.some((v) => v.rows > 0) ? mm.text(s) : new mm.Mat(1, 0, undefined, true);
    }
    const kind = all.some((t) => t.kind === 'string') ? 'string' : 'cell';
    const big = all.find((t) => t.list.length !== 1) || all[0];
    if (all.some((t) => t.list.length !== 1 && (t.rows !== big.rows || t.cols !== big.cols))) bad('cmpsize');
    return back({ kind, rows: big.rows, cols: big.cols }, Array.from({ length: big.rows * big.cols }, (_, k) => {
      const parts = all.map((t) => t.list[t.list.length === 1 ? 0 : k]);
      return parts.includes(null) ? null : parts.join('');
    }));
  };

  // Whether v is numbers that can stand for the codes of letters.
  const isCodes = (v) => typeof v === 'number' || (M().isMat(v) && !v.char && !v.logical && !v.imag);
  // strfind and strrep on numbers, as MATLAB: a row of values in place of the letters. NaN is equal to nothing.
  const isRow = (v) => typeof v === 'number' || (M().isMat(v) && !v.imag);
  const listOf = (v) => Array.from(M().values(v));
  const hits = (s, part) => {
    const at = [];
    if (part.length) for (let i = 0; i + part.length <= s.length; i++) if (part.every((x, k) => x === s[i + k])) at.push(i);
    return at;
  };
  // Every place where part starts in s, also inside another match, from 0. None for an empty part.
  const places = (s, part) => {
    const at = [];
    if (part) for (let i = s.indexOf(part); i >= 0; i = s.indexOf(part, i + 1)) at.push(i);
    return at;
  };
  // strrep: each match gives the new text once, also when matches share letters, as MATLAB:
  // strrep('222', '22', '*') is '**'.
  const strrep = (s, old, next) => {
    let out = '';
    let done = 0;
    for (const i of places(s, old)) {
      out += s.slice(Math.min(done, i), i) + next;
      done = i + old.length;
    }
    return out + s.slice(done);
  };
  // replace: matches share no letters. From left to right, the first old text of the list that matches goes.
  const replace = (s, olds, news) => {
    let out = '';
    for (let i = 0; i < s.length;) {
      const k = olds.findIndex((old) => s.startsWith(old, i));
      out += k < 0 ? s[i] : news[news.length === 1 ? 0 : k];
      i += k < 0 ? 1 : olds[k].length;
    }
    return out;
  };

  // The escapes of a delimiter. An unknown one stays as it is written.
  const ESCAPES = { '\\': '\\', 0: '\0', a: '\x07', b: '\b', f: '\f', n: '\n', r: '\r', t: '\t', v: '\v' };
  const unescape = (s) => s.replace(/\\([\\0abfnrtv])/g, (_, c) => ESCAPES[c]);
  // strsplit(s), strsplit(s, delimiter), strsplit(..., 'CollapseDelimiters', tf): [pieces, delimiters found].
  const strsplit = (args, bad) => {
    const mm = M();
    const s = single(args[0], bad);
    let rest = args.slice(1);
    let collapse = true;
    if (rest.length > 1) {
      const word = A.cell.wordOf(rest[rest.length - 2]);
      if (word === null || word.toLowerCase() !== 'collapsedelimiters') bad('textopt');
      collapse = onOff(rest[rest.length - 1], bad);
      rest = rest.slice(0, -2);
    }
    let marks = [' ', '\f', '\n', '\r', '\t', '\v'];
    if (rest.length) {
      marks = texts(rest[0], bad).list;
      if (marks.includes(null)) bad('missing');
      // An empty delimiter splits nothing, as MATLAB.
      marks = marks.map(unescape).filter((m) => m);
    }
    // At each place the first delimiter of the list that matches is taken. With collapse, those in a row are one.
    const pieces = [];
    const found = [];
    let from = 0;
    for (let i = 0; i < s.length;) {
      let end = i;
      for (let hit = marks.find((m) => s.startsWith(m, end)); hit; hit = collapse ? marks.find((m) => s.startsWith(m, end)) : null) end += hit.length;
      if (end > i) {
        pieces.push(s.slice(from, i));
        found.push(s.slice(i, end));
        from = end;
      }
      i = Math.max(end, i + 1);
    }
    pieces.push(s.slice(from));
    const kind = mm.isStr(args[0]) ? 'string' : 'cell';
    return [pieces, found].map((list) => back({ kind, rows: 1, cols: list.length }, list));
  };
  // strjoin(c), strjoin(c, delimiter) and strjoin(c, delimiters), with one delimiter for each gap.
  const strjoin = (args, bad) => {
    const mm = M();
    const [c, d] = args;
    if (mm.isChar(c)) bad('celltext');
    const t = texts(c, bad);
    if (t.kind === 'string' && t.rows !== 1 && t.list.length) bad('joinrow');
    const list = t.kind === 'cell' ? mm.listF({ rows: t.rows, cols: t.cols, list: t.list }) : t.list;
    let gaps = new Array(Math.max(list.length - 1, 0)).fill(' ');
    if (args.length > 1) {
      if (mm.isCell(d) || (mm.isStr(d) && d.list.length !== 1)) {
        const g = texts(d, bad);
        if (g.list.includes(null)) bad('missing');
        if (g.list.length !== gaps.length) bad('joincount');
        gaps = mm.listF(g);
      } else gaps.fill(unescape(single(d, bad)));
    }
    const out = list.includes(null) ? null : list.map((s, k) => (k ? gaps[k - 1] : '') + s).join('');
    return t.kind === 'string' ? mm.str(out) : mm.text(out);
  };

  // strcmp, strcmpi, strncmp and strncmpi. What is not text is equal to nothing, as MATLAB. n: the first n letters only.
  const compare = (args, bad, fold, n = null) => {
    const mm = M();
    const read = (v) => {
      if (mm.isChar(v)) return { rows: 1, cols: 1, single: true, list: [v] };
      return mm.isStr(v) || mm.isCell(v) ? { rows: v.rows, cols: v.cols, single: false, list: v.list } : null;
    };
    const [a, b] = args.map(read);
    if (!a || !b) return flag(false);
    if (a.single !== b.single && [a, b].some((t) => t.single && t.list[0].rows > 1)) bad('textrow');
    const alone = (t) => t.list.length === 1;
    if (!alone(a) && !alone(b) && (a.rows !== b.rows || a.cols !== b.cols)) bad('cmpsize');
    const same = (x, y) => {
      if (x === null || y === null) return false;
      const letters = (v) => (typeof v === 'string' ? v : mm.isChar(v) ? mm.string(v) : null);
      const [s, t] = [letters(x), letters(y)];
      if (s === null || t === null) return false;
      const tall = [x, y].some((v) => typeof v !== 'string' && v.rows > 1);
      if (n !== null) {
        if (tall) bad('textrow');
        return fold ? cased(s.slice(0, n), false) === cased(t.slice(0, n), false) : s.slice(0, n) === t.slice(0, n);
      }
      // Two char arrays must have the same size too; one string and one row of char, the same letters.
      if (typeof x !== 'string' && typeof y !== 'string' ? x.rows !== y.rows || x.cols !== y.cols : tall) return false;
      return fold ? cased(s, false) === cased(t, false) : s === t;
    };
    const big = alone(a) ? b : a;
    return flags(big.rows, big.cols, Array.from({ length: big.list.length }, (_, k) => same(a.list[alone(a) ? 0 : k], b.list[alone(b) ? 0 : k])));
  };

  // contains, startsWith and endsWith: whether each text has any of the parts. 'IgnoreCase', tf at the end.
  const search = (name, args, bad) => {
    const t = texts(args[0], bad);
    let parts = texts(args[1], bad).list.filter((p) => p !== null);
    let fold = false;
    if (args.length > 2) {
      const word = A.cell.wordOf(args[2]);
      if (args.length !== 4 || word === null || word.toLowerCase() !== 'ignorecase') bad('textopt');
      fold = onOff(args[3], bad);
    }
    if (fold) parts = parts.map((p) => cased(p, false));
    const has = { contains: (s, p) => s.includes(p), startsWith: (s, p) => s.startsWith(p), endsWith: (s, p) => s.endsWith(p) }[name];
    return flags(t.rows, t.cols, t.list.map((s) => s !== null && parts.some((p) => has(fold ? cased(s, false) : s, p))));
  };

  // Stops at what is not a real number or logical value, with the code of the engine for that kind.
  const refuse = (v, bad, complexToo) => {
    const mm = M();
    if (mm.isFn(v)) bad('fnop');
    if (mm.isCell(v)) bad('cellop');
    if (mm.isStruct(v)) bad('structop');
    if (!complexToo && mm.isComplex(v)) bad('complex');
  };
  // int2str(x): num2str of x rounded with the round of functions.js, ties away from 0.
  const int2str = (v, bad) => {
    const mm = M();
    // Of a complex value, the real part alone, as MATLAB.
    refuse(v, bad, true);
    if (mm.isStr(v)) bad('strop');
    const [rows, cols] = mm.shape(v);
    const x = Array.from(mm.values(v), (y) => A.functions.functions.round(y));
    if (!x.length) return mm.text('');
    if (x.length === 1) return mm.text(A.text.whole(x[0]));
    const lines = A.text.num2strRows(rows, cols, (i, j) => x[i * cols + j], undefined, true);
    return new mm.Mat(rows, lines[0].length, mm.codes(lines.join('')), true);
  };
  // mat2str(A), mat2str(A, n) and 'class', in any order: A as the code that makes it, with n digits, 15 when not
  // given. 17 digits give every value back bit for bit. The text is the one MATLAB R2026b writes:
  // - A zero is 0 whatever its sign. A complex value whose imaginary part is zero shows its real part alone, and an
  //   imaginary part that is not finite is +1i*Inf, -1i*Inf or +1i*NaN.
  // - In text, the codes 0, 10, 11, 12 and 13 go out of the quotes, as ['a' char(10) 'b'].
  // - An empty value is [] when 0 × 0, zeros(m,n) for the others, text too. '' is ''.
  // - 'class' puts double( ) or logical( ) around the code. Text and strings say their class already.
  const BREAKS = new Set([0, 10, 11, 12, 13]);
  const mat2str = (args, bad) => {
    const mm = M();
    const [v] = args;
    refuse(v, bad, true);
    let digits = 15;
    let named = false;
    const seen = { digits: false };
    for (const opt of args.slice(1)) {
      if (mm.isChar(opt) || mm.isStr(opt)) {
        const word = A.cell.wordOf(opt);
        if (word === null || word.toLowerCase() !== 'class' || named) bad('textopt');
        named = true;
      } else {
        if (seen.digits || typeof opt !== 'number' || !Number.isInteger(opt) || opt < 1 || opt > 100) bad('integer');
        seen.digits = true;
        digits = opt;
      }
    }
    const [rows, cols] = mm.shape(v);
    const grid = (at) => {
      if (rows * cols === 1) return at(0);
      return `[${Array.from({ length: rows }, (_, i) => Array.from({ length: cols }, (__, j) => at(i * cols + j)).join(' ')).join(';')}]`;
    };
    if (mm.isStr(v)) {
      if (v.list.includes(null)) bad('missing');
      return mm.text(grid((k) => `"${v.list[k].replace(/"/g, '""')}"`));
    }
    const sized = rows || cols ? `zeros(${rows},${cols})` : '[]';
    if (mm.isChar(v)) {
      if (!(rows * cols)) return mm.text(rows || cols ? sized : "''");
      const quote = (s) => `'${s.replace(/'/g, "''")}'`;
      const codes = Array.from(v.data);
      const broken = codes.some((c) => BREAKS.has(c));
      const lines = Array.from({ length: rows }, (_, i) => {
        const parts = [];
        let from = i * cols;
        for (let k = i * cols; k < (i + 1) * cols; k++) {
          if (!BREAKS.has(codes[k])) continue;
          parts.push(quote(mm.letters(codes.slice(from, k))), `char(${codes[k]})`);
          from = k + 1;
        }
        parts.push(quote(mm.letters(codes.slice(from, (i + 1) * cols))));
        return parts.join(' ');
      });
      return mm.text(rows > 1 || broken ? `[${lines.join(';')}]` : lines[0]);
    }
    const wrap = (text) => mm.text(named ? `${mm.isLogical(v) ? 'logical' : 'double'}(${text})` : text);
    if (!(rows * cols)) return wrap(sized);
    const d = mm.values(v);
    if (mm.isLogical(v)) return wrap(grid((k) => (d[k] ? 'true' : 'false')));
    const num = (x) => A.text.number(x + 0, { flags: '', width: null, precision: digits, type: 'g' });
    if (!mm.isComplex(v)) return wrap(grid((k) => num(d[k])));
    return wrap(grid((k) => {
      const im = v.imag[k];
      if (im === 0) return num(d[k]);
      const sign = im < 0 ? '-' : '+';
      if (!Number.isFinite(im)) return `${num(d[k])}${sign}1i*${Number.isNaN(im) ? 'NaN' : 'Inf'}`;
      return `${num(d[k])}${sign}${num(Math.abs(im))}i`;
    }));
  };

  // A value as a string array, for isequal beside one: a string array, one row of char as one string, or a cell array
  // of rows of char. null for any other value. down: a char array of more rows is one string too, its letters read down
  // the columns, as MATLAB does in a call with two values: isequal("acbd", ['ab'; 'cd']) is true.
  const asStrings = (v, down = false) => {
    const mm = M();
    if (mm.isStr(v)) return v;
    if (mm.isChar(v)) {
      if (v.rows > 1 && !down) return null;
      const s = mm.string(v);
      return { rows: 1, cols: 1, list: [v.rows < 2 ? s : Array.from({ length: s.length }, (_, k) => s[(k % v.rows) * v.cols + Math.floor(k / v.rows)]).join('')] };
    }
    if (mm.isCell(v) && v.list.every((x) => mm.isChar(x) && x.rows <= 1)) return { rows: v.rows, cols: v.cols, list: v.list.map((x) => mm.string(x)) };
    return null;
  };
  const sameStrings = (p, q, nan = false) => p !== null && q !== null && p.rows === q.rows && p.cols === q.cols
    && p.list.every((s, k) => (nan || s !== null) && s === q.list[k]);
  // isequal of two values: the same size and the same values. Numbers, logical values and letters compare as numbers;
  // NaN and <missing> are equal to nothing; the fields of a struct may be in any order. As measured in MATLAB: a handle
  // made with @(x) is equal to itself and to its copies, and to no other handle, though the text be the same; a
  // string array is equal to the same texts as a row of char or as a cell array of rows of char, and to no other kind.
  // nan: isequaln, for which NaN is equal to NaN and <missing> to <missing>. missing alone is a NaN beside numbers.
  const isequal = (a, b, bad, nan = false) => {
    const mm = M();
    if (nan) {
      const number = (v) => (mm.isMat(v) && !mm.isChar(v) && !mm.isLogical(v)) || typeof v === 'number' || (mm.isTyped(v) && v.kind === 'single');
      if (mm.isAbsent(a) && number(b)) return isequal(mm.filled(...mm.shape(a), NaN), b, bad, nan);
      if (mm.isAbsent(b) && number(a)) return isequal(a, mm.filled(...mm.shape(b), NaN), bad, nan);
    }
    const either = (is) => is(a) || is(b);
    const both = (is) => is(a) && is(b);
    const size = () => {
      const [p, q] = [mm.shape(a), mm.shape(b)];
      return p[0] === q[0] && p[1] === q[1];
    };
    if (either(mm.isFn)) return both(mm.isFn) && (a === b || (a.name !== null && a.name === b.name));
    if (either(mm.isStr)) return sameStrings(asStrings(a, true), asStrings(b, true), nan);
    if (either(mm.isGraphics)) return both(mm.isGraphics) && size() && a.list.every(([id], k) => id === b.list[k][0]);
    if (either(mm.isStruct)) {
      if (!both(mm.isStruct) || !size() || a.fields.length !== b.fields.length || !a.fields.every((f) => b.fields.includes(f))) return false;
      return a.list.every((rec, k) => a.fields.every((f, j) => isequal(rec[j], b.list[k][b.fields.indexOf(f)], bad, nan)));
    }
    if (either(mm.isCell)) return both(mm.isCell) && size() && a.list.every((x, k) => isequal(x, b.list[k], bad, nan));
    if (!size()) return false;
    if (either(mm.isTyped)) return A.types.same(a, b, bad, nan);
    const [x, y] = [mm.values(a), mm.values(b)];
    const [p, q] = [mm.imagOf(a), mm.imagOf(b)];
    const equal = (s, t) => s === t || (nan && s !== s && t !== t);
    return x.every((_, k) => equal(x[k], y[k]) && equal(p[k], q[k]));
  };

  const classOf = (v) => {
    const mm = M();
    if (mm.isFn(v)) return 'function_handle';
    if (mm.isCell(v)) return 'cell';
    if (mm.isGraphics(v) || mm.isOnOff(v)) return A.handles.classOf(v);
    if (mm.isStruct(v)) return mm.objectOf(v) || 'struct';
    if (mm.isStr(v)) return mm.isAbsent(v) ? 'missing' : 'string';
    if (mm.isTyped(v)) return v.kind;
    return mm.isChar(v) ? 'char' : mm.isLogical(v) ? 'logical' : 'double';
  };

  // ismissing(A): NaN, <missing> and an empty text in a cell array. ismissing(A, marks) looks for the values of marks instead.
  const missing = (v, marks, bad) => {
    const mm = M();
    if (mm.isFn(v)) return flag(false);
    // missing as a mark is NaN for numbers.
    if (mm.isAbsent(marks) && (typeof v === 'number' || (mm.isMat(v) && !mm.isChar(v) && !mm.isLogical(v)) || (mm.isTyped(v) && v.kind === 'single'))) return missing(v, NaN, bad);
    const [rows, cols] = mm.shape(v);
    const words = marks === undefined || !(mm.isStr(marks) || mm.isChar(marks) || mm.isCell(marks)) ? null : texts(marks, bad).list;
    if (mm.isStr(v)) {
      if (marks !== undefined && !words) bad('needtext');
      return flags(rows, cols, v.list.map((s) => (words ? words.includes(s) : s === null)));
    }
    if (mm.isCell(v)) {
      if (marks !== undefined && !words) bad('needtext');
      return flags(rows, cols, v.list.map((x) => mm.isChar(x) && (words ? words.includes(mm.string(x)) : !mm.numel(x))));
    }
    if (mm.isStruct(v)) return flags(rows, cols, v.list.map(() => false));
    if (marks !== undefined && (mm.isBox(marks) || mm.isFn(marks) || mm.isChar(marks) !== mm.isChar(v))) bad('markkind');
    const list = marks === undefined ? null : Array.from(mm.values(mm.toDouble(marks)));
    const im = mm.isComplex(v) ? v.imag : null;
    return flags(rows, cols, Array.from(mm.values(mm.toDouble(v)), (x, k) => {
      const nan = x !== x || (im !== null && im[k] !== im[k]);
      return list ? list.some((m) => (nan ? m !== m : m === x)) : nan;
    }));
  };

  // The outputs of a call. bad(code) stops with that error.
  const run = (name, args, bad) => {
    const mm = M();
    const [a, b, c] = args;
    switch (name) {
      case 'upper': case 'lower': return [recase(a, name === 'upper', bad)];
      case 'strtrim': return [strtrim(a, bad)];
      case 'strcat': return [strcat(args, bad)];
      case 'strrep': {
        const plain = [a, b, c].map((v) => isRow(v) && !mm.isChar(v));
        if (plain[0] || ((plain[1] || plain[2]) && mm.isChar(a) && isRow(b) && isRow(c))) {
          const word = (v) => (mm.isStr(v) ? mm.text(single(v, bad)) : v);
          const all = [a, b, c].map(word);
          if (!all.every(isRow)) bad('needtext');
          if (all.slice(1).some((v) => mm.shape(v)[0] > 1)) bad('textrow');
          const [s, old, next] = [mm.isMat(a) ? Array.from(mm.valuesF(a)) : [a], listOf(all[1]), listOf(all[2])];
          const at = hits(s, old);
          // No match gives the first value back as it came. A letter among the three makes the result text.
          if (!at.length) return [a];
          const out = [];
          let done = 0;
          for (const i of at) {
            out.push(...s.slice(Math.min(done, i), i), ...next);
            done = i + old.length;
          }
          out.push(...s.slice(done));
          const row = new mm.Mat(1, out.length, Float64Array.from(out));
          return [all.some(mm.isChar) ? mm.toChar(row) : mm.tidy(row)];
        }
        if (mm.isStr(a) && [b, c].some(isCodes)) return run(name, [a, ...[b, c].map((v) => (isCodes(v) ? mm.toChar(v) : v))], bad);
        const t = texts(a, bad);
        const [old, next] = [single(b, bad), single(c, bad)];
        // A string among the three values makes the result strings, as MATLAB: a char array gives one string.
        const kind = mm.isStr(b) || mm.isStr(c) ? 'string' : t.kind;
        return [back({ ...t, kind }, t.list.map((s) => (s === null ? null : strrep(s, old, next))))];
      }
      case 'replace': {
        const [t, old, next] = [a, b, c].map((v) => texts(v, bad));
        if (old.list.includes(null) || next.list.includes(null)) bad('missing');
        if (old.list.includes('')) bad('emptytext');
        if (next.list.length !== 1 && (old.rows !== next.rows || old.cols !== next.cols)) bad('cmpsize');
        return [back(t, t.list.map((s) => (s === null ? null : replace(s, old.list, next.list))))];
      }
      case 'strsplit': return strsplit(args, bad);
      case 'strjoin': return [strjoin(args, bad)];
      case 'strcmp': case 'strcmpi': return [compare(args, bad, name === 'strcmpi')];
      case 'strncmp': case 'strncmpi':
        if (typeof c !== 'number' || Number.isNaN(c)) bad('integer');
        // Two texts are the same up to n letters when both have them. A fraction goes away.
        return [compare([a, b], bad, name === 'strncmpi', Math.max(Math.floor(c), 0))];
      case 'strfind': {
        if (isRow(a) && isRow(b) && !(mm.isChar(a) && mm.isChar(b))) {
          if ([a, b].some((v) => mm.shape(v)[0] > 1)) bad('textrow');
          const at = hits(listOf(a), listOf(b));
          return [at.length ? mm.row(Float64Array.from(at, (i) => i + 1)) : mm.empty()];
        }
        const t = texts(a, bad);
        const part = single(isCodes(b) ? mm.toChar(b) : b, bad);
        const found = t.list.map((s) => {
          const at = s === null ? [] : places(s, part);
          return at.length ? mm.row(Float64Array.from(at, (i) => i + 1)) : mm.empty();
        });
        return [t.kind === 'char' || (t.kind === 'string' && found.length === 1) ? found[0] : new mm.Cell(t.rows, t.cols, found)];
      }
      case 'contains': case 'startsWith': case 'endsWith': return [search(name, args, bad)];
      case 'int2str': return [int2str(a, bad)];
      case 'mat2str': return [mat2str(args, bad)];
      case 'ismissing': return [missing(a, b, bad)];
      case 'ischar': case 'isstring': return [flag(classOf(a) === (name === 'ischar' ? 'char' : 'string'))];
      case 'isnumeric': return [flag(classOf(a) === 'double' || mm.isTyped(a))];
      case 'iscellstr': return [flag(mm.isCell(a) && a.list.every(mm.isChar))];
      // With a string array in the call, every value is read as one: isequal('a', "a", 97) is false.
      case 'isequal': case 'isequaln': {
        const nan = name === 'isequaln';
        const asText = args.length > 2 && args.some(mm.isStr) && !(nan && args.some(mm.isAbsent));
        return [flag(args.slice(1).every((v) => (asText ? sameStrings(asStrings(a), asStrings(v), nan) : isequal(a, v, bad, nan))))];
      }
      // Every value of Alisti has two dimensions.
      case 'ndims': return [2];
      default: return [mm.text(classOf(a))];
    }
  };

  A.strings = { FUNCTIONS, run, texts, back, single, trim, unescape, isequal, classOf, SPACES };
})(globalThis.Alisti = globalThis.Alisti || {});
