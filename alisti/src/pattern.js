/*
  Alisti Text Patterns

  Copyright (c) 2026, Augusto Damasceno.
  All rights reserved.

  SPDX-License-Identifier: BSD-2-Clause
*/
/* Regular expressions and other functions that find, cut and read text, with MATLAB's call forms. Needs matrix.js, cell.js and
 * strings.js. Tests: alisti/tests/pattern.test.js and test_pattern.py.
 *
 * regexp and regexprep rewrite MATLAB's expression as one of the browser's RegExp. Where they differ, or where MATLAB's documentation does
 * not say what happens, the rewriting stops with an error. */
(function (A) {
  'use strict';
  const M = () => A.matrix;
  // [fewest, most] values, and the most outputs.
  const FUNCTIONS = {
    regexp: [2, Infinity], regexpi: [2, Infinity], regexprep: [3, Infinity], sscanf: [2, 3], split: [1, 3], join: [1, 3], extractBetween: [3, 5],
    extractBefore: [2, 2], extractAfter: [2, 2], pad: [1, 4], strip: [1, 3], erase: [2, 2],
  };
  const OUTPUTS = { regexp: 7, regexpi: 7, sscanf: 4, split: 2 };

  // ----- From MATLAB's expression to RegExp -----
  const WORD = 'A-Za-z0-9_';
  const CLASSES = { w: WORD, d: '0-9', s: ' \\f\\n\\r\\t\\v' };
  const LETTERS = { a: 7, b: 8, f: 12, n: 10, r: 13, t: 9, v: 11 };
  const literal = (code) => '\\u' + code.toString(16).padStart(4, '0');
  // { source, names }: names has the name of each token, or null. More, when given, goes before the expression and holds one group.
  const translate = (text, o, bad, more = '') => {
    let out = '';
    let at = 0;
    const names = [];
    let first = 0; // the first token of this alternative: \1 counts from it, as in MATLAB
    const blank = []; // whether each token may match nothing
    // full: what came so far takes at least one letter. empty: one of the alternatives may match nothing.
    const root = { tokens: [], alt: false, kind: 'root', full: false, empty: false };
    const open = [root];
    let atom = null; // what a quantifier would repeat: null, 'one' or a group
    let before = false; // full, before that item
    let hollow = false; // whether that item may match nothing
    const item = (what, empty) => {
      const g = open[open.length - 1];
      [atom, hollow, before] = [what, empty, g.full];
      g.full = g.full || !empty;
    };
    const wrong = () => bad('regexbad', text.slice(Math.max(0, at - 1), at + 5));
    // A character code after \x or \o, or null when the letter is not one of those.
    const coded = () => {
      const m = /^(?:x(?:\{([0-9A-Fa-f]{1,4})\}|([0-9A-Fa-f]{2}))|o(?:\{([0-7]{1,6})\}|([0-7]{3})))/.exec(text.slice(at));
      if (!m) return wrong();
      at += m[0].length;
      const code = m[1] || m[2] ? parseInt(m[1] || m[2], 16) : parseInt(m[3] || m[4], 8);
      return code > 65535 ? wrong() : code;
    };
    // The code of the character after a backslash, for those that stand for one character.
    const escaped = () => {
      const c = text[at];
      if (c === 'x' || c === 'o') return coded();
      at += 1;
      if (c in LETTERS) return LETTERS[c];
      return c === undefined || /[A-Za-z0-9]/.test(c) ? wrong() : c.charCodeAt(0);
    };
    const set = () => {
      let inside = '';
      if (text[at] === '^') { inside = '^'; at += 1; }
      if (text[at] === ']') wrong();
      let last = null; // the code before, which can start a range
      for (;;) {
        if (at >= text.length) wrong();
        const c = text[at];
        at += 1;
        if (c === ']') break;
        if (c === '[' && /[:.=]/.test(text[at] || '')) wrong();
        if (c === '-' && last !== null && text[at] !== ']') {
          let end = text.charCodeAt(at);
          at += 1;
          if (end === 92) end = /[wdsWDS]/.test(text[at] || '') ? wrong() : escaped();
          if (!(end >= last) || end === 91) wrong();
          inside += '-' + literal(end);
          last = null;
          continue;
        }
        if (c === '\\' && /[wdsWDS]/.test(text[at] || '')) {
          const k = text[at];
          at += 1;
          if (k < 'a') wrong();
          if (text[at] === '-' && text[at + 1] !== ']') wrong();
          inside += CLASSES[k];
          last = null;
          continue;
        }
        last = c === '\\' ? escaped() : c.charCodeAt(0);
        inside += literal(last);
      }
      return '[' + inside + ']';
    };
    const start = () => {
      const kinds = [['?:', 'plain'], ['?=', 'look'], ['?!', 'look'], ['?<=', 'look'], ['?<!', 'look']];
      const hit = kinds.find(([s]) => text.startsWith(s, at));
      const group = { tokens: [], alt: false, kind: 'plain', full: false, empty: false };
      if (hit) {
        group.kind = hit[1];
        out += '(' + hit[0];
        at += hit[0].length;
      } else {
        const name = /^\?<([A-Za-z]\w*)>/.exec(text.slice(at));
        if (text[at] === '?' && !name) bad('regexnew', '(' + text.slice(at, at + 3));
        if (open.some((g) => g.kind === 'look')) bad('regexnew', '(');
        // As MATLAB R2026b shows (tests/matlab_values.json), parentheses give a token only when no other parentheses hold
        // them, (?: ) included. A name on the inner ones is left out.
        const nested = open.length > 1;
        if (name && open.some((g) => g.kind === 'token')) bad('regexnest');
        if (name && !nested && names.includes(name[1])) wrong();
        if (name) at += name[0].length;
        group.at = out.length;
        out += nested ? '(?:' : '(';
        if (!nested) {
          group.kind = 'token';
          group.number = names.length;
          names.push(name ? name[1] : null);
        }
      }
      open.push(group);
      atom = null;
    };
    const close = () => {
      if (open.length === 1) wrong();
      const g = open.pop();
      const parent = open[open.length - 1];
      const empty = g.empty || !g.full;
      if (g.kind === 'token') { g.tokens.push(g.number); blank[g.number] = empty; }
      for (const k of g.tokens) parent.tokens.push(k);
      out += ')';
      if (g.kind === 'look') atom = null; else item(g, empty);
    };
    const repeat = () => {
      const m = /^(?:[*+?]|\{(\d{1,4})(,(\d{0,4}))?\})/.exec(text.slice(at));
      if (!m || !atom) wrong();
      at += m[0].length;
      const [fewest, most] = m[0] === '*' ? [0, Infinity] : m[0] === '+' ? [1, Infinity] : m[0] === '?' ? [0, 1]
        : [Number(m[1]), m[2] ? (m[3] ? Number(m[3]) : Infinity) : Number(m[1])];
      if (fewest > most) wrong();
      // Engines differ on a turn that matches nothing.
      if (most > 1 && hollow) bad('regexrepeat');
      if (fewest === 0) open[open.length - 1].full = before;
      // A token that repeats holds all its turns in MATLAB: (ab)+ on 'abab' gives 'abab', and (a)? gives '' when there is no a.
      const all = atom !== 'one' && atom.kind === 'token';
      if (all) {
        out = out.slice(0, atom.at) + '((?:' + out.slice(atom.at + 1);
        if (fewest === 0) blank[atom.number] = true;
      }
      out += m[0];
      if (text[at] === '?') { out += '?'; at += 1; } else if (text[at] === '+') bad('regexnew', m[0] + '+');
      if (all) out += ')';
      atom = null;
    };
    const shift = more ? 1 : 0;
    while (at < text.length) {
      const c = text[at];
      if (o.free && /\s/.test(c)) { at += 1; continue; }
      if (o.free && c === '#') { while (at < text.length && text[at] !== '\n') at += 1; continue; }
      if (text.startsWith('(?#', at)) {
        const end = text.indexOf(')', at);
        if (end < 0) wrong();
        at = end + 1;
        continue;
      }
      if ('*+?{'.includes(c)) { repeat(); continue; }
      at += 1;
      if (c === '(') { start(); continue; }
      if (c === ')') { close(); continue; }
      if (c === '|') {
        const g = open[open.length - 1];
        g.alt = true;
        g.empty = g.empty || !g.full;
        g.full = false;
        if (g === root) first = names.length;
        out += '|';
        atom = null;
        continue;
      }
      if (c === '^' || c === '$') {
        out += o.lines ? (c === '^' ? '(?<![^\\n])' : '(?![^\\n])') : c;
        atom = null;
        continue;
      }
      if (c === '\\' && '<>'.includes(text[at] || '.')) {
        out += text[at] === '<' ? '(?<![' + WORD + '])(?=[' + WORD + '])' : '(?<=[' + WORD + '])(?![' + WORD + '])';
        at += 1;
        atom = null;
        continue;
      }
      if (c === '\\' && text[at] >= '1' && text[at] <= '9') {
        const token = first + Number(text[at]) - 1;
        if (/\d/.test(text[at + 1] || '') || token >= names.length || open.some((g) => g.number === token)) bad('regexback', '\\' + text[at]);
        out += '(?:\\' + (token + 1 + shift) + ')';
        at += 1;
        item('one', blank[token]);
        continue;
      }
      item('one', false);
      if (c === '.') out += o.dotline ? '[^\\n]' : '[^]';
      else if (c === '[') out += set();
      else if (c === '\\') {
        const k = text[at];
        if (k !== undefined && 'wds'.includes(k.toLowerCase())) {
          out += '[' + (k < 'a' ? '^' : '') + CLASSES[k.toLowerCase()] + ']';
          at += 1;
        } else out += literal(escaped());
      } else out += literal(c.charCodeAt(0));
    }
    if (open.length > 1) wrong();
    return { source: more ? more.replace('@', () => out) : out, names };
  };

  const WORDS = {
    once: ['once', true], ignorecase: ['fold', true], matchcase: ['fold', false], emptymatch: ['empty', true], noemptymatch: ['empty', false],
    dotall: ['dotline', false], dotexceptnewline: ['dotline', true], stringanchors: ['lines', false], lineanchors: ['lines', true],
    literalspacing: ['free', false], freespacing: ['free', true],
  };
  // Every match of the expression in s, each with its place and tokens: a function of s.
  const finder = (text, o, bad) => {
    const { source, names } = translate(text, o, bad);
    const make = (src, flags) => {
      try { return new RegExp(src, flags + (o.fold ? 'i' : '')); } catch (e) { return bad('regexbad', text.slice(0, 20)); }
    };
    const re = make(source, 'gd');
    let longer = null;
    const find = (s) => {
      const list = [];
      re.lastIndex = 0;
      for (let m = re.exec(s); m; m = re.exec(s)) {
        const from = m.index;
        const to = from + m[0].length;
        if (to === from) {
          re.lastIndex = to + 1;
          if (!o.empty) {
            // The same place may have a longer match that the expression likes less. MATLAB does not say whether it counts.
            if (!longer) longer = make(translate(text, o, bad, '(?=([^]*))(?:@)(?!\\1$)').source, 'y');
            longer.lastIndex = from;
            if (longer.test(s)) bad('regexempty');
            continue;
          }
          if (list.length && list[list.length - 1].to === from && list[list.length - 1].from < from) bad('regexempty');
        }
        list.push({ from, to, text: m[0], tokens: names.map((_, k) => m[k + 1]), spans: names.map((_, k) => m.indices[k + 1]) });
        if (o.once) break;
      }
      return list;
    };
    return { find, names };
  };

  const KEYS = ['start', 'end', 'tokenextents', 'match', 'tokens', 'names', 'split'];
  const regexp = (name, args, n, bad) => {
    const mm = M();
    const { single } = A.strings;
    const [v] = args;
    const pattern = single(args[1], bad);
    const o = { fold: name === 'regexpi' };
    const wanted = [];
    for (const w of args.slice(2)) {
      const word = (A.cell.wordOf(w) || '').toLowerCase();
      if (KEYS.includes(word)) wanted.push(word);
      else if (Object.prototype.hasOwnProperty.call(WORDS, word)) { const [key, on] = WORDS[word]; o[key] = on; } else bad('textopt');
    }
    if (wanted.length && n > wanted.length) bad('regexouts');
    const keys = (wanted.length ? wanted : KEYS).slice(0, Math.max(n, 1));
    const { find, names } = finder(pattern, o, bad);
    // The outputs for one text. isString: they hold strings.
    const outputs = (s, isString) => {
      const list = find(s);
      const word = (x) => (isString ? mm.str(x) : mm.text(x));
      const row = (items) => (isString ? new mm.Str(items.length ? 1 : 0, items.length, items) : new mm.Cell(items.length ? 1 : 0, items.length, items.map((x) => mm.text(x))));
      const cell = (items) => new mm.Cell(items.length ? 1 : 0, items.length, items);
      // The tokens of one match, as MATLAB: those of the alternative that matched, 1 by 0 when it has none.
      const tokens = (m) => {
        const items = m.tokens.filter((t) => t !== undefined);
        return isString ? new mm.Str(1, items.length, items) : new mm.Cell(1, items.length, items.map((x) => mm.text(x)));
      };
      const extents = (m) => {
        const spans = m.spans.filter((x) => x !== undefined);
        return spans.length ? mm.tidy(new mm.Mat(spans.length, 2, Float64Array.from(spans.flatMap(([a, b]) => [a + 1, b])))) : mm.empty();
      };
      const fields = names.filter((x) => x !== null);
      const record = (m) => fields.map((f) => word(m.tokens[names.indexOf(f)] || ''));
      const numbers = (f) => (list.length ? mm.tidy(new mm.Mat(1, list.length, Float64Array.from(list, f))) : mm.empty());
      return keys.map((key) => {
        switch (key) {
          case 'start': return numbers((m) => m.from + 1);
          case 'end': return numbers((m) => m.to);
          case 'match': return o.once ? (list.length ? word(list[0].text) : isString ? mm.str(null) : mm.text('')) : row(list.map((m) => m.text));
          // With no match, the tokens of a string are 0×0 strings, and the names a 0×0 struct, as MATLAB.
          case 'tokens': return o.once ? (list.length ? tokens(list[0]) : row([])) : isString && !list.length ? row([]) : cell(list.map(tokens));
          case 'tokenextents': return o.once ? (list.length ? extents(list[0]) : mm.empty()) : cell(list.map(extents));
          case 'names': return fields.length ? new mm.Struct(list.length ? 1 : 0, list.length, fields, list.map(record)) : list.length ? new mm.Struct(1, 1, [], [[]]) : new mm.Struct(0, 0, [], []);
          default: {
            let done = 0;
            const cuts = list.map((m) => { const part = s.slice(done, m.from); done = m.to; return part; });
            return row([...cuts, s.slice(done)]);
          }
        }
      });
    };
    if (!mm.isCell(v)) return outputs(single(v, bad), mm.isStr(v));
    if (!v.list.every(mm.isChar)) bad('celltext');
    const all = v.list.map((x) => outputs(single(x, bad), false));
    return keys.map((_, k) => new mm.Cell(v.rows, v.cols, all.map((out) => out[k])));
  };

  // The new text of a match m of s, as a function, from MATLAB's replacement expression.
  const replacement = (text, names, bad) => {
    const parts = [];
    for (let i = 0; i < text.length; i++) {
      const c = text[i];
      if (c !== '\\' && c !== '$') { parts.push(() => c); continue; }
      i += 1;
      const k = text[i];
      if (c === '\\') {
        if (k === undefined || (/[A-Za-z0-9]/.test(k) && !(k in LETTERS))) bad('regexrep', text.slice(i - 1, i + 1));
        const letter = k in LETTERS ? String.fromCharCode(LETTERS[k]) : k;
        parts.push(() => letter);
        continue;
      }
      const name = /^<([A-Za-z]\w*)>/.exec(text.slice(i));
      if (k === '&' || k === '0') parts.push((m) => m.text);
      else if (k === String.fromCharCode(96)) parts.push((m, s) => s.slice(0, m.from));
      else if (k === "'") parts.push((m, s) => s.slice(m.to));
      else if (name && names.includes(name[1])) {
        // A token that the match does not have stays as it is written, as in MATLAB: $2 and $<name>.
        const at = names.indexOf(name[1]);
        parts.push((m) => (m.tokens[at] === undefined ? '$' + name[0] : m.tokens[at]));
        i += name[0].length - 1;
      } else {
        if (!(k >= '1' && k <= '9')) bad('regexrep', text.slice(i - 1, i + 2));
        parts.push((m) => { const got = m.tokens.filter((t) => t !== undefined); return Number(k) <= got.length ? got[Number(k) - 1] : '$' + k; });
      }
    }
    return (m, s) => parts.map((f) => f(m, s)).join('');
  };
  const regexprep = (args, bad) => {
    const { texts, back } = A.strings;
    const t = texts(args[0], bad);
    const [olds, news] = [texts(args[1], bad).list, texts(args[2], bad).list];
    if (olds.includes(null) || news.includes(null)) bad('missing');
    if (news.length !== 1 && news.length !== olds.length) bad('cmpsize');
    const o = {};
    for (const w of args.slice(3)) {
      const word = (A.cell.wordOf(w) || '').toLowerCase();
      if (!Object.prototype.hasOwnProperty.call(WORDS, word)) bad('textopt');
      const [key, on] = WORDS[word];
      o[key] = on;
    }
    const steps = olds.map((old, k) => {
      const { find, names } = finder(old, o, bad);
      return [find, replacement(news[news.length === 1 ? 0 : k], names, bad)];
    });
    return back(t, t.list.map((s) => (s === null ? null : steps.reduce((now, [find, next]) => {
      let out = '';
      let done = 0;
      for (const m of find(now)) { out += now.slice(done, m.from) + next(m, now); done = m.to; }
      return out + now.slice(done);
    }, s))));
  };

  // ----- sscanf -----
  // The format as a list of { space }, { text } and { type, width, skip, set }.
  const formatOf = (fmt, bad) => {
    const list = [];
    for (let i = 0; i < fmt.length;) {
      const gap = /^\s+/.exec(fmt.slice(i));
      if (gap) { list.push({ space: true }); i += gap[0].length; continue; }
      if (fmt[i] !== '%' || fmt[i + 1] === '%') {
        const c = fmt[i];
        list.push({ text: c });
        i += c === '%' ? 2 : 1;
        continue;
      }
      const m = /^%(\*)?(\d{1,5})?([lh])?([diuoxfegsc]|\[(\^?)(\]?[^\]]*)\])/.exec(fmt.slice(i));
      if (!m || m[2] === '0') return bad('scanformat', fmt.slice(i, i + 4));
      const item = { type: m[4][0], width: m[2] ? Number(m[2]) : 0, skip: Boolean(m[1]), long: m[3] === 'l', short: m[3] === 'h' };
      if (item.type === '[') {
        const letters = new Set();
        const body = m[6];
        if (!body) bad('scanformat', fmt.slice(i, i + 4));
        for (let k = 0; k < body.length; k++) {
          if (body[k + 1] === '-' && k + 2 < body.length) {
            for (let c = body.charCodeAt(k); c <= body.charCodeAt(k + 2); c++) letters.add(String.fromCharCode(c));
            k += 2;
          } else letters.add(body[k]);
        }
        item.has = m[5] ? (c) => !letters.has(c) : (c) => letters.has(c);
      }
      list.push(item);
      i += m[0].length;
    }
    return list;
  };
  const NUMBER = {
    d: /^[+-]?\d+/, u: /^[+-]?\d+/, i: /^[+-]?(?:0[xX][0-9A-Fa-f]+|0[0-7]*|[1-9]\d*)/, o: /^[+-]?[0-7]+/, x: /^[+-]?(?:0[xX](?=[0-9A-Fa-f]))?[0-9A-Fa-f]+/,
    f: /^[+-]?(?:(?:\d+\.?\d*|\.\d+)(?:[eE][+-]?\d+)?|inf|nan)/i,
    // %f reads a hexadecimal number too: 0x1.8p1 is 3.
    hex: /^[+-]?0[xX](?:[0-9A-Fa-f]+\.?[0-9A-Fa-f]*|\.[0-9A-Fa-f]+)(?:[pP][+-]?\d+)?/,
  };
  // The digits that a conversion of numbers takes from the start of a text, or '' when there are none.
  const digitsAt = (type, text) => {
    if (type !== 'f' || !/^[+-]?0[xX]/.test(text)) return (NUMBER[type].exec(text) || [''])[0];
    const [got] = NUMBER.hex.exec(text) || [''];
    return got && !/p/i.test(got) && /^p/i.test(text.slice(got.length)) ? '' : got;
  };
  // A whole number of so many bits, as C reads one: a value past the limits stops at the limit, and with %u, %o and %x a
  // negative one counts down from 2^bits.
  const wholeOf = (type, bits, s) => {
    const digits = s.replace(/^[+-]/, '');
    const hex = /^0x/i.test(digits);
    const base = type === 'x' || hex ? '0x' : type === 'o' || (type === 'i' && digits[0] === '0') ? '0o' : '';
    const size = BigInt(base + (hex ? digits.slice(2) : digits));
    const x = s[0] === '-' ? -size : size;
    const top = 1n << BigInt('di'.includes(type) ? bits - 1 : bits);
    if ('di'.includes(type)) return x < -top ? -top : x >= top ? top - 1n : x;
    return x >= 0n ? (x >= top ? top - 1n : x) : x < -top ? 0n : top + x;
  };
  const blank = (c) => c === ' ' || (c >= '\t' && c <= '\r');
  // [A, n, errmsg, next] = sscanf(s, format, size)
  const sscanf = (args, n, bad) => {
    const mm = M();
    const { single } = A.strings;
    // A char matrix is read down its columns, as MATLAB.
    const [given] = args;
    const s = mm.isChar(given) && given.rows > 1 ? mm.letters(mm.valuesF(given)) : single(given, bad);
    const list = formatOf(A.strings.unescape(single(args[1], bad)), bad);
    const fields = list.filter((x) => x.type);
    const isText = (x) => 'sc['.includes(x.type);
    const words = fields.every(isText);
    // The result is int64 or uint64 when every conversion is %ld or %li, or every one is %lu, %lo or %lx.
    const kinds = new Set(fields.map((x) => (!x.long || !'diuox'.includes(x.type) ? '' : 'di'.includes(x.type) ? 'int64' : 'uint64')));
    const kind = kinds.size === 1 ? [...kinds][0] : '';
    // The size counts what the conversions read, and a text counts once: sscanf('12 ab', '%d %s', 2) reads both.
    let rows = Infinity;
    let cols = 1;
    if (args.length > 2) {
      const size = mm.isTyped(args[2]) ? new mm.Mat(args[2].rows, args[2].cols, Float64Array.from(args[2].list, Number)) : args[2];
      if (mm.isBox(size) || mm.isFn(size) || mm.isChar(size) || mm.isStr(size) || mm.isComplex(size) || mm.isLogical(size)) bad('scansize');
      const d = Array.from(mm.values(size));
      if (mm.shape(size)[0] !== 1 || d.length > 2 || !d.length || !d.every((x) => x >= 0) || (d.length === 2 && d[0] === Infinity)) bad('scansize');
      [rows, cols = 1] = d.map(Math.floor);
      if (d.length === 1 && d[0] === 0) cols = 0;
      if (rows === 0 || cols === 0) return [new mm.Mat(rows, cols), 0, mm.text(''), 1].slice(0, Math.max(n, 1));
    }
    const most = rows * cols;
    const out = [];
    let read = 0;
    let at = 0;
    let failed = false;
    const skipSpace = () => { while (at < s.length && blank(s[at])) at += 1; };
    scan: while (at < s.length && read < most) {
      const before = at;
      for (const item of list) {
        if (read >= most) break scan;
        if (item.space || (item.type && item.type !== 'c' && item.type !== '[')) skipSpace();
        if (item.space) continue;
        if (at >= s.length) break scan;
        if (item.text) {
          if (s[at] !== item.text) { failed = true; break scan; }
          at += 1;
          continue;
        }
        const room = item.width || (item.type === 'c' ? 1 : Infinity);
        let got = '';
        if (isText(item)) {
          const ok = item.type === 's' ? (c) => !blank(c) : item.type === 'c' ? () => true : item.has;
          while (at + got.length < s.length && got.length < room && ok(s[at + got.length])) got += s[at + got.length];
        } else {
          got = digitsAt('eg'.includes(item.type) ? 'f' : item.type, s.slice(at, at + Math.min(room, 400)));
        }
        if (!got) { failed = true; break scan; }
        at += got.length;
        if (item.skip) continue;
        read += 1;
        if (isText(item)) for (const c of got.split('')) out.push(c.charCodeAt(0));
        else if ('feg'.includes(item.type)) out.push(A.text.numberIn(got));
        else {
          const x = wholeOf(item.type, item.long ? 64 : item.short ? 16 : 32, got);
          out.push(kind ? x : Number(x));
        }
      }
      // A format with no conversion is read once.
      if (at === before || !fields.length) break;
    }
    // Fewer values than rows make a shorter column. Otherwise zeros fill the last column.
    const count = out.length;
    const r = Math.min(rows, count);
    const c = r ? Math.ceil(count / r) : 0;
    while (out.length < r * c) out.push(kind ? 0n : 0);
    const across = out.map((_, k) => out[(k % c) * r + Math.floor(k / c)]);
    let value;
    if (words) value = rows === Infinity || args[2] === undefined || mm.numel(args[2]) === 1 ? mm.text(mm.letters(out.slice(0, count))) : new mm.Mat(r, c, Float64Array.from(across), true);
    else if (kind) value = new mm.Typed(r, c, kind, mm.LISTS[kind].from(across));
    else value = count ? mm.tidy(new mm.Mat(r, c, Float64Array.from(across))) : mm.empty();
    return [value, read, mm.text(failed ? 'Matching failure in format.' : ''), at + 1];
  };

  // ----- split, join, extractBetween, pad and the like -----
  const run = (name, args, n, bad) => {
    const mm = M();
    const { texts, back, single, trim, SPACES } = A.strings;
    const dimOf = (v) => { if (v !== 1 && v !== 2) bad('textdim'); return v; };
    const whole = (v) => typeof v === 'number' && Number.isInteger(v);
    const kindOf = (t) => (t.kind === 'string' ? 'string' : 'cell');
    if (name === 'regexp' || name === 'regexpi') {
      // A list of texts, of expressions or of both, which go one with one: a cell for each. With 'once', a list of strings
      // gives strings.
      const [t, p] = args.slice(0, 2).map((v) => (mm.isCell(v) || (mm.isStr(v) && v.list.length !== 1) ? texts(v, bad) : null));
      if (!t && !p) return regexp(name, args, n, bad);
      if (t && p && (t.rows !== p.rows || t.cols !== p.cols)) bad('cmpsize');
      const shape = t || p;
      const pick = (all, v, k) => (all ? (all.kind === 'string' ? mm.str(all.list[k]) : mm.text(all.list[k])) : v);
      const all = Array.from({ length: shape.list.length }, (_, k) => regexp(name, [pick(t, args[0], k), pick(p, args[1], k), ...args.slice(2)], n, bad));
      const count = all.length ? Math.max(...all.map((x) => x.length)) : Math.max(n, 1);
      return Array.from({ length: count }, (_, j) => {
        const list = all.map((x) => x[j]);
        if (list.length && list.every((v) => mm.isStr(v) && v.list.length === 1)) return new mm.Str(shape.rows, shape.cols, list.map((v) => v.list[0]));
        return new mm.Cell(shape.rows, shape.cols, list);
      });
    }
    if (name === 'regexprep') return [regexprep(args, bad)];
    if (name === 'sscanf') return sscanf(args, n, bad);
    const t = texts(args[0], bad);
    // Places in a text, given as numbers: one for all the texts, or one for each. Gives the place of text k, or null
    // when v is not a number.
    const placesOf = (v, least = 1) => {
      if (mm.isFn(v) || mm.isBox(v) || mm.isChar(v) || mm.isStr(v)) return null;
      const list = Array.from(mm.values(v));
      if (mm.isLogical(v) || mm.isComplex(v) || !list.every((x) => whole(x) && x >= least)) bad('extractpos');
      if (list.length !== 1 && mm.shape(v).join() !== [t.rows, t.cols].join()) bad('cmpsize');
      return (k) => list[list.length === 1 ? 0 : k];
    };

    if (name === 'split') {
      if (t.list.includes(null)) bad('missing');
      if (t.rows > 1 && t.cols > 1) bad('splitshape');
      const marks = args.length > 1 ? texts(args[1], bad).list : null;
      if (marks && marks.includes(null)) bad('missing');
      if (marks && (!marks.length || marks.includes(''))) bad('emptytext');
      const one = t.list.length === 1;
      const dim = args.length > 2 ? dimOf(args[2]) : one ? 1 : 2;
      if (!one && t.cols > 1 && dim !== 1) bad('splitshape');
      const cut = (s) => {
        const pieces = [];
        const found = [];
        let from = 0;
        for (let i = 0; i < s.length;) {
          const hit = marks ? marks.find((m) => s.startsWith(m, i)) : i < s.length && s.charCodeAt(i) && SPACES.has(s.charCodeAt(i)) ? s[i] : undefined;
          if (hit === undefined) { i += 1; continue; }
          pieces.push(s.slice(from, i));
          found.push(hit);
          i += hit.length;
          from = i;
        }
        pieces.push(s.slice(from));
        return [pieces, found];
      };
      const all = t.list.map(cut);
      if (all.some(([p]) => p.length !== all[0][0].length)) bad('splitcount');
      return [0, 1].map((k) => {
        const count = all.length ? all[0][k].length : 0;
        const [rows, cols] = dim === 1 ? [count, all.length] : [all.length, count];
        return back({ kind: kindOf(t), rows, cols }, Array.from({ length: rows * cols }, (_, i) => (dim === 1 ? all[i % cols][k][Math.floor(i / cols)] : all[Math.floor(i / cols)][k][i % cols])));
      });
    }

    if (name === 'join') {
      let rest = args.slice(1);
      let dim = t.cols > 1 ? 2 : 1;
      let given = false;
      if (rest.length && typeof rest[rest.length - 1] === 'number') { dim = dimOf(rest[rest.length - 1]); given = true; rest = rest.slice(0, -1); }
      if (rest.length > 1) bad('onetext');
      const mark = rest.length ? single(rest[0], bad) : ' ';
      if (t.kind === 'char') return [args[0]];
      // No texts: the dimension that joins gets size 1, as MATLAB. What it holds is <missing>, or '' in a cell array.
      if (!t.list.length) {
        if (!given) dim = t.cols === 1 ? 1 : 2;
        const [r, c] = dim === 1 ? [1, t.cols] : [t.rows, 1];
        return [back({ kind: t.kind, rows: r, cols: c }, new Array(r * c).fill(t.kind === 'string' ? null : ''))];
      }
      const [rows, cols] = dim === 1 ? [1, t.cols] : [t.rows, 1];
      return [back({ kind: t.kind, rows, cols }, Array.from({ length: rows * cols }, (_, i) => {
        const list = t.list.filter((_x, k) => (dim === 1 ? k % t.cols : Math.floor(k / t.cols)) === i);
        return list.includes(null) ? null : list.join(mark);
      }))];
    }

    if (name === 'extractBetween') {
      let edge = null;
      if (args.length === 4) bad('textopt');
      if (args.length === 5) {
        const [key, word] = [args[3], args[4]].map((v) => (A.cell.wordOf(v) || '').toLowerCase());
        if (key !== 'boundaries' || !['inclusive', 'exclusive'].includes(word)) bad('textopt');
        edge = word === 'inclusive';
      }
      if (t.list.includes(null)) bad('missing');
      const [a, b] = [args[1], args[2]];
      const [first, last] = [placesOf(a), placesOf(b, 0)];
      let cut;
      if (first || last) {
        // A place counts its own letter, and a text does not, unless 'Boundaries' says it for both.
        const [from, to] = [first ? null : single(a, bad), last ? null : single(b, bad)];
        if (from === '' || to === '') bad('emptytext');
        const [inA, inB] = [edge === null ? Boolean(first) : edge, edge === null ? Boolean(last) : edge];
        cut = (s, k) => {
          const [p, q] = [first && first(k), last && last(k)];
          if ((q !== null && q > s.length) || (p !== null && p > s.length + 1)) bad('extractpos');
          if (p !== null && q !== null && p > q + (edge === false ? -1 : 1)) bad('extractpos');
          // The text that starts goes before the place that ends, and the text that ends goes after the place that starts.
          const i = p !== null ? p - 1 : s.indexOf(from);
          const j = i < 0 ? -1 : q !== null ? q : s.indexOf(to, i + (p !== null && !inA ? 1 : 0));
          const start = i + (inA ? 0 : p !== null ? 1 : from.length);
          const end = q !== null ? q - (inB ? 0 : 1) : j + (inB ? to.length : 0);
          return [i < 0 || j < 0 || (from !== null && i + from.length > q) ? (t.kind === 'string' ? null : '') : s.slice(start, Math.max(start, end))];
        };
      } else {
        const [from, to] = [single(a, bad), single(b, bad)];
        if (!from || !to) bad('emptytext');
        cut = (s) => {
          const list = [];
          for (let i = s.indexOf(from); i >= 0;) {
            const end = s.indexOf(to, i + from.length);
            if (end < 0) break;
            list.push(edge ? s.slice(i, end + to.length) : s.slice(i + from.length, end));
            i = s.indexOf(from, end + to.length);
          }
          return list;
        };
      }
      const all = t.list.map(cut);
      const count = all.length ? all[0].length : 0;
      if (all.some((x) => x.length !== count)) bad('splitcount');
      if (all.length !== 1 && t.cols > 1 && count !== 1) bad('splitshape');
      // One text gives a column of what was found, 0×1 when nothing was. Several give a column each, n×0 with nothing.
      const [rows, cols] = all.length === 1 ? [count, 1] : count === 1 ? [t.rows, t.cols] : [t.rows, count];
      return [back({ kind: kindOf(t), rows, cols }, all.flat())];
    }

    const each = (f) => [back(t, t.list.map((s, k) => (s === null ? null : f(s, k))))];
    if (name === 'extractBefore' || name === 'extractAfter') {
      const before = name === 'extractBefore';
      const at = placesOf(args[1], before ? 1 : 0);
      if (at) {
        return each((s, k) => {
          const v = at(k);
          if (v > s.length) bad('extractpos');
          return before ? s.slice(0, v - 1) : s.slice(v);
        });
      }
      // '' stands at the start of the text, as MATLAB.
      const part = single(args[1], bad);
      return each((s) => {
        const i = s.indexOf(part);
        if (i < 0) return t.kind === 'string' ? null : '';
        return before ? s.slice(0, i) : s.slice(i + part.length);
      });
    }

    // pad(s, n, side, letter) and strip(s, side, letter), where any but s may be left out.
    if (name === 'pad' || name === 'strip') {
      let rest = args.slice(1);
      let count = null;
      if (name === 'pad' && rest.length && !mm.isChar(rest[0]) && !mm.isStr(rest[0])) {
        [count] = rest;
        if (!whole(count) || count < 0 || count > 100000) bad('padcount');
        rest = rest.slice(1);
      }
      if (rest.length > 2) bad('textopt');
      const wordsOf = rest.map((v) => single(v, bad));
      let side = name === 'pad' ? 'right' : 'both';
      if (wordsOf.length && ['left', 'right', 'both'].includes(wordsOf[0].toLowerCase())) side = wordsOf.shift().toLowerCase();
      if (wordsOf.length > 1 || (wordsOf.length && wordsOf[0].length !== 1)) bad('padside');
      const letter = wordsOf.length ? wordsOf[0] : null;
      if (name === 'strip') {
        return each((s) => {
          const gone = (c) => (letter === null ? trim(c) === '' : c === letter);
          let [a, b] = [0, s.length];
          if (side !== 'right') while (a < b && gone(s[a])) a += 1;
          if (side !== 'left') while (b > a && gone(s[b - 1])) b -= 1;
          return s.slice(a, b);
        });
      }
      if (count === null) count = t.list.reduce((most, s) => Math.max(most, s === null ? 0 : s.length), 0);
      return each((s) => {
        const more = Math.max(count - s.length, 0);
        const left = side === 'left' ? more : side === 'both' ? Math.floor(more / 2) : 0;
        return (letter || ' ').repeat(left) + s + (letter || ' ').repeat(more - left);
      });
    }

    // erase
    const part = single(args[1], bad);
    if (!part) return [args[0]];
    return each((s) => s.split(part).join(''));
  };

  A.pattern = { FUNCTIONS, OUTPUTS, run };
})(globalThis.Alisti = globalThis.Alisti || {});
