/*
  Alisti Text

  Copyright (c) 2026, Augusto Damasceno.
  All rights reserved.

  SPDX-License-Identifier: BSD-2-Clause
*/
/* Numbers as text: sprintf with MATLAB's rules, num2str of a number or a matrix, and text as numbers (str2double).
 * Needs matrix.js and complex.js.
 * Tests: alisti/tests/text.test.js and test_text.py.
 *
 * %d %i %u %f %e %E %g %G %x %X %o %c %s write each value as Python's % operator does, which follows C's printf:
 * the exact decimal value of the double, rounded once, ties to even. Where the two differ, Python's text is kept
 * (%+x and %+u take a sign, %.0d of 0 is 0, %#x of 0 is 0x0), except %#o, which starts with 0 as in C (Python
 * writes 0o). JavaScript's toFixed and toExponential round
 * ties up and stop at 1e21, so the digits come from BigInt here.
 * On top of C, the rules of MATLAB's sprintf: the values of every argument go in a row, counting down the columns;
 * the format starts over while values are left; it stops at the first conversion with no value left. A value that
 * does not fit its conversion takes %e instead: sprintf('%d', 1.5) is 1.500000e+00. Inf and NaN are Inf and NaN.
 * %s takes a whole char array, or one string of a string array; on a number it writes the letter of that code, as
 * %c. A string meets only %s and %c: a number conversion on it is the error strnum.
 * short(x) is MATLAB's format short for one number: whole numbers as they are, else 4 decimals from 0.001 to 1000
 * and 4 decimals with an exponent outside, as 1.2346e+03. */
(function (A) {
  'use strict';
  const M = () => A.matrix;

  // The exact decimal value of a finite double x > 0: digits (no leading or trailing zeros) and point, so that
  // x = 0.digits × 10^point.
  const view = new DataView(new ArrayBuffer(8));
  const exact = (x) => {
    view.setFloat64(0, x);
    const hi = view.getUint32(0);
    const lo = view.getUint32(4);
    const bits = (hi >>> 20) & 0x7ff;
    let m = (BigInt(hi & 0xfffff) << 32n) | BigInt(lo);
    let e = bits - 1075;
    if (bits) m |= 1n << 52n;
    else e = -1074;
    let digits;
    let point;
    if (e >= 0) {
      digits = (m << BigInt(e)).toString();
      point = digits.length;
    } else {
      digits = (m * 5n ** BigInt(-e)).toString();
      point = digits.length + e;
    }
    digits = digits.replace(/0+$/, '');
    return { digits, point };
  };
  // x = 0.digits × 10^point rounded to keep digits, ties to even: { digits, point } with keep digits, or one digit
  // when a carry makes the first digit 1 (999 to 100, point + 1). keep 0 gives '' or the carry '1'.
  const round = ({ digits, point }, keep) => {
    if (keep < 0) return { digits: '', point };
    if (digits.length <= keep) return { digits: digits.padEnd(keep, '0'), point };
    const head = digits.slice(0, keep);
    const next = digits[keep];
    const odd = keep > 0 && Number(head[keep - 1]) % 2 === 1;
    const up = next > '5' || (next === '5' && (/[1-9]/.test(digits.slice(keep + 1)) || odd));
    if (!up) return { digits: head, point };
    const n = (BigInt(head || '0') + 1n).toString().padStart(keep, '0');
    return n.length > keep ? { digits: n.slice(0, Math.max(keep, 1)), point: point + 1 } : { digits: n, point };
  };

  // %f with p decimals, for a finite x >= 0, without sign: the integer x × 10^p rounded, with a point put back.
  const fixed = (x, p) => {
    let n = '0';
    if (x !== 0) {
      const d = exact(x);
      const r = round(d, d.point + p);
      if (r.digits) n = r.digits + '0'.repeat(r.point + p - r.digits.length);
    }
    const s = n.padStart(p + 1, '0');
    return p ? `${s.slice(0, -p)}.${s.slice(-p)}` : s;
  };
  // %e with p decimals, for a finite x >= 0, without sign: d.ddde±XX, at least two digits of exponent.
  const expo = (x, p, E = 'e') => {
    let digits = '0'.repeat(p + 1);
    let exp = 0;
    if (x !== 0) {
      const r = round(exact(x), p + 1);
      digits = r.digits;
      exp = r.point - 1;
    }
    const mant = p ? `${digits[0]}.${digits.slice(1)}` : digits[0];
    return `${mant}${E}${exp < 0 ? '-' : '+'}${String(Math.abs(exp)).padStart(2, '0')}`;
  };
  // %g with p significant digits (0 is 1), as C: %e when the exponent X of x rounded to p digits is below -4 or at
  // least p, else %f with p - 1 - X decimals. Without #, trailing zeros go, and a point with nothing after it.
  const general = (x, p, alt, E = 'e') => {
    const P = p === 0 ? 1 : p;
    const X = x === 0 ? 0 : round(exact(x), P).point - 1;
    const s = X < -4 || X >= P ? expo(x, P - 1, E) : fixed(x, P - 1 - X);
    const at = s.indexOf(E);
    let mant = at < 0 ? s : s.slice(0, at);
    const tail = at < 0 ? '' : s.slice(at);
    if (!alt && mant.includes('.')) mant = mant.replace(/0+$/, '').replace(/\.$/, '');
    if (alt && !mant.includes('.')) mant += '.';
    return mant + tail;
  };

  // One conversion of the format: { flags, width, precision, type }.
  const pad = (body, sign, spec, zeroOk = true) => {
    const { flags, width } = spec;
    const left = flags.includes('-');
    const text = sign + body;
    if (width === null || text.length >= width) return text;
    if (left) return text.padEnd(width, ' ');
    if (flags.includes('0') && zeroOk) return sign + body.padStart(width - sign.length, '0');
    return text.padStart(width, ' ');
  };
  const signOf = (negative, flags) => (negative ? '-' : flags.includes('+') ? '+' : flags.includes(' ') ? ' ' : '');
  // A number with a numeric conversion, as C. x fits the conversion here (see fits).
  const number = (x, spec) => {
    const { flags, precision, type } = spec;
    const neg = x < 0 || Object.is(x, -0);
    // A BigInt, a value of int64 or uint64 past 2^53, comes only to the whole number conversions.
    const big = typeof x === 'bigint';
    if (!big && !Number.isFinite(x)) {
      const word = Number.isNaN(x) ? 'NaN' : 'Inf';
      return pad(word, signOf(x < 0, flags), spec, false);
    }
    const a = big ? (x < 0n ? -x : x) : Math.abs(x);
    const p = precision === null ? 6 : precision;
    const alt = flags.includes('#');
    switch (type) {
      case 'd': case 'i': case 'u': {
        let digits = BigInt(a).toString();
        if (precision !== null) digits = digits.padStart(precision, '0');
        return pad(digits, signOf(x < 0, flags), spec, precision === null);
      }
      case 'x': case 'X': case 'o': {
        let digits = BigInt(a).toString(type === 'o' ? 8 : 16);
        if (type === 'X') digits = digits.toUpperCase();
        if (precision !== null) digits = digits.padStart(precision, '0');
        if (alt && type === 'o' && !digits.startsWith('0')) digits = `0${digits}`;
        const prefix = alt && type !== 'o' ? `0${type}` : '';
        return pad(digits, signOf(false, flags) + prefix, spec, precision === null);
      }
      case 'f': {
        let s = fixed(a, p);
        if (alt && p === 0) s += '.';
        return pad(s, signOf(neg, flags), spec);
      }
      case 'e': case 'E': {
        let s = expo(a, p, type);
        if (alt && p === 0) s = s.replace(/^(\d)/, '$1.');
        return pad(s, signOf(neg, flags), spec);
      }
      default: // g G
        return pad(general(a, p, alt, type === 'G' ? 'E' : 'e'), signOf(neg, flags), spec);
    }
  };

  // The pieces of a format: { text } with its escapes read (\n \t \\ \x41 \101 ...), and conversions. A width or a precision
  // of * is '*'. at is the n of %n$d, or 0. l and h before a whole number conversion change nothing, as in MATLAB. An
  // unknown conversion throws an Error whose code is 'format'.
  const ESCAPES = { n: '\n', t: '\t', r: '\r', a: '\x07', b: '\b', f: '\f', v: '\v', '\\': '\\' };
  const parseFormat = (fmt) => {
    const pieces = [];
    let text = '';
    let i = 0;
    while (i < fmt.length) {
      const c = fmt[i];
      if (c === '\\' && i + 1 < fmt.length && ESCAPES[fmt[i + 1]] !== undefined) {
        text += ESCAPES[fmt[i + 1]];
        i += 2;
        continue;
      }
      // A letter by its code: \x and hexadecimal digits, or \ and up to 3 octal digits.
      const code = c === '\\' ? /^\\(?:x([0-9a-fA-F]{1,4})|([0-7]{1,3}))/.exec(fmt.slice(i, i + 6)) : null;
      if (code) {
        text += String.fromCharCode(code[1] ? parseInt(code[1], 16) : parseInt(code[2], 8));
        i += code[0].length;
        continue;
      }
      if (c !== '%') {
        text += c;
        i++;
        continue;
      }
      if (fmt[i + 1] === '%') {
        text += '%';
        i += 2;
        continue;
      }
      const m = /^%(?:([1-9]\d*)\$)?([-+ 0#]*)(\d+|\*)?(?:\.(\d+|\*))?(?:[lh](?=[diuxXo]))?([diufeEgGxXocs])/.exec(fmt.slice(i));
      if (!m) throw Object.assign(new Error('format'), { code: 'format', text: fmt.slice(i, i + 2) });
      if (text) pieces.push({ text });
      text = '';
      pieces.push({
        flags: m[2], width: m[3] === undefined ? null : m[3] === '*' ? '*' : Number(m[3]),
        precision: m[4] === undefined ? null : m[4] === '*' ? '*' : Number(m[4]), type: m[5], at: Number(m[1] || 0),
      });
      i += m[0].length;
    }
    if (text) pieces.push({ text });
    return pieces;
  };

  // Does x fit the conversion as it is? Else MATLAB writes it with %e.
  const fits = (x, type) => {
    if (!Number.isFinite(x)) return type !== 'c' && type !== 's';
    if ('diXxou'.includes(type)) return Number.isInteger(x) && (!'Xxou'.includes(type) || x >= 0);
    if (type === 'c' || type === 's') return Number.isInteger(x) && x >= 0 && x <= 0xffff;
    return true;
  };

  // The largest width and precision that * takes.
  const MAX_WIDTH = 1000;
  // sprintf(fmt, args...): args are values; a char array is text. Returns the text.
  const sprintf = (fmt, args) => {
    const mm = M();
    const pieces = parseFormat(fmt);
    const stop = (code) => { throw Object.assign(new Error(code), { code, text: '' }); };
    // With %n$d every conversion names its value, and the format runs once. A value is one number or one text.
    const numbered = pieces.some((p) => p.at);
    if (numbered) {
      const all = pieces.filter((p) => !('text' in p));
      if (all.some((p) => !p.at || p.at > args.length || p.width === '*' || p.precision === '*')) stop('formatid');
      if (args.some((v) => (mm.isStr(v) ? v.list.length !== 1 : mm.isChar(v) ? v.rows !== 1 || !v.cols : mm.numel(v) !== 1))) stop('formatid');
      // Only %s takes a text of many letters.
      const letters = (v) => (mm.isStr(v) ? (v.list[0] ?? ' ').length : mm.isChar(v) ? v.cols : 1);
      if (all.some((p) => p.type !== 's' && letters(args[p.at - 1]) !== 1)) stop('formatid');
      args = all.map((p) => args[p.at - 1]);
    }
    // The values in order: { x } for a number, { chars } for a char array (taken whole by %s, one by one otherwise).
    const items = [];
    for (const v of args) {
      if (mm.isStr(v)) {
        for (let p = 0; p < v.list.length; p++) {
          const s = v.list[(p % v.rows) * v.cols + Math.floor(p / v.rows)];
          if (s === null) throw Object.assign(new Error('missing'), { code: 'missing', text: '' });
          items.push({ chars: Array.from(mm.codes(s)), str: true });
        }
      } else if (mm.isChar(v)) {
        if (mm.numel(v)) items.push({ chars: Array.from(mm.valuesF(v)) });
      } else if (mm.isTyped(v)) {
        // 64 bits past 2^53 stay whole for %d and %x; %f and the like take the nearest double.
        for (const x of mm.listF(v)) items.push({ x: typeof x === 'bigint' && BigInt.asIntN(54, x) === x ? Number(x) : x });
      } else {
        for (const x of mm.valuesF(v)) items.push({ x });
      }
    }
    let k = 0; // the next item
    let sub = 0; // the next letter inside a char item
    const more = () => k < items.length;
    const next = (whole) => {
      const it = items[k];
      if (it.chars) {
        if (whole) {
          const s = it.chars.slice(sub);
          k++;
          sub = 0;
          return { text: M().letters(s) };
        }
        const x = it.chars[sub++];
        if (sub >= it.chars.length) { k++; sub = 0; }
        return { x };
      }
      k++;
      return { x: it.x };
    };
    // The value of a *: a whole number.
    const star = () => {
      const it = items[k];
      if (it.chars || !Number.isInteger(it.x) || Math.abs(it.x) > MAX_WIDTH) stop('formatstar');
      k++;
      return it.x;
    };
    const convs = numbered ? 0 : pieces.filter((p) => !('text' in p)).length;
    let out = '';
    do {
      for (const piece of pieces) {
        if ('text' in piece) { out += piece.text; continue; }
        let p = piece;
        if (p.width === '*') {
          if (!more()) return out;
          const w = star();
          p = { ...p, width: Math.abs(w), flags: w < 0 ? `${p.flags}-` : p.flags };
        }
        if (p.precision === '*') {
          if (!more()) return out;
          const w = star();
          p = { ...p, precision: w < 0 ? null : w };
        }
        if (!more()) return out;
        if (items[k].str && p.type !== 's' && p.type !== 'c') {
          throw Object.assign(new Error('strnum'), { code: 'strnum', text: `%${p.type}` });
        }
        // A string meets %s whole; an empty one writes nothing but is used up.
        if (items[k].str && !items[k].chars.length) {
          k++;
          out += pad('', '', p, false);
          continue;
        }
        const v = next(p.type === 's' && items[k].chars);
        if ('text' in v) { out += pad(precisionCut(v.text, p), '', p, false); continue; }
        const whole = typeof v.x === 'bigint' && 'diuxXo'.includes(p.type) && ('di'.includes(p.type) || v.x >= 0n);
        if (whole) { out += number(v.x, p); continue; }
        const x = Number(v.x);
        if (!fits(x, p.type)) { out += number(x, { ...p, type: 'e' }); continue; }
        if (p.type === 'c' || p.type === 's') {
          out += pad(precisionCut(String.fromCharCode(x), p), '', p, false);
          continue;
        }
        out += number(x, p);
      }
    } while (convs && more());
    return out;
  };
  const precisionCut = (s, p) => (p.type === 's' && p.precision !== null ? s.slice(0, p.precision) : s);

  // floor(log10(x)) of a finite x > 0, counted exactly from its decimal digits.
  const tens = (x) => exact(x).point - 1;
  // num2str's significant digits for a value of size big, as MATLAB's num2str.m: floor(log10(big)) + 5, from 5 to 16.
  const digitsFor = (big) => Math.min(Math.max(tens(big) + 5, 5), 16);

  // num2str(x) for a number, as MATLAB's num2str.m: a whole number as %d; any other with %.{n}g, where n is
  // digitsFor(|x|). Inf, -Inf and NaN as such.
  const num2str = (x) => {
    if (!Number.isFinite(x)) return Number.isNaN(x) ? 'NaN' : x > 0 ? 'Inf' : '-Inf';
    if (Number.isInteger(x)) return number(x, { flags: '', width: null, precision: null, type: 'd' });
    return number(x, { flags: '', width: null, precision: digitsFor(Math.abs(x)), type: 'g' });
  };

  // num2str of a complex number, a+bi or a-bi. Whole parts as %d; else each part with %.{n}g, where n is
  // digitsFor(|z|), from NumPy's abs of z (the largest finite part when |z| is Inf), or the n given. Inf and NaN as
  // words. The sign of the imaginary part goes between, -0 as minus.
  const cnum2str = (re, im, digits) => {
    const whole = (x) => !Number.isFinite(x) || Number.isInteger(x);
    let fmt;
    if (digits === undefined && whole(re) && whole(im)) {
      fmt = (x) => number(x, { flags: '', width: null, precision: null, type: 'd' });
    } else {
      let n = digits;
      if (n === undefined) {
        const size = A.complex.abs(re, im);
        const big = Number.isFinite(size) ? size : Math.max(0, ...[re, im].filter(Number.isFinite).map(Math.abs));
        n = big ? digitsFor(big) : 5;
      }
      fmt = (x) => number(x, { flags: '', width: null, precision: n, type: 'g' });
    }
    const part = (x) => (Number.isFinite(x) ? fmt(x) : Number.isNaN(x) ? 'NaN' : x > 0 ? 'Inf' : '-Inf');
    const neg = im < 0 || Object.is(im, -0);
    return `${part(re)}${neg ? '-' : '+'}${part(Math.abs(im))}i`;
  };

  // MATLAB's strtrim of a char matrix: rows of one length lose the columns of white space (and NUL) at the start and
  // at the end that every row shares.
  const WHITE = /[ \t\n\v\f\r\0]/;
  const strtrim = (rows) => {
    if (!rows.length) return rows;
    const len = rows[0].length;
    const blank = (k) => rows.every((r) => WHITE.test(r[k]));
    let a = 0;
    let b = len;
    while (a < b && blank(a)) a++;
    while (b > a && blank(b - 1)) b--;
    return rows.map((r) => r.slice(a, b));
  };
  // Rows padded with spaces to the longest, as MATLAB's strvcat; empty rows go, as strvcat drops them.
  const strvcat = (rows) => {
    const kept = rows.filter((r) => r.length);
    const len = kept.reduce((most, r) => Math.max(most, r.length), 0);
    return kept.map((r) => r.padEnd(len, ' '));
  };

  // num2str of a real matrix: its rows as text of one length, as MATLAB's num2str.m and int2str.m. rows × cols values,
  // at(i, j) the value in row i, column j; digits is n of num2str(A, n), or undefined.
  // - Whole values (Inf and NaN count as whole) and no n: int2str. Each value '%{w}.0f', where w is
  //   floor(log10(m)) + 3 and m the largest |x|, with 314 for Inf and NaN (w is 3 when m is 0). -0 is written 0.
  // - Else each value '%{d+7}.{d}g', where d is n, or digitsFor(m) with m the largest |x| leaving NaN out (16 when m
  //   is Inf). In a row with a negative value, a minus right after a letter that is not white space, E or e gets a
  //   column of spaces before it, in every row, so it does not touch the value before.
  // Then the rows lose the blank columns they share at each end (strtrim).
  const num2strRows = (rows, cols, at, digits) => {
    const all = [];
    for (let i = 0; i < rows; i++) for (let j = 0; j < cols; j++) all.push(at(i, j));
    const whole = (x) => !Number.isFinite(x) || Number.isInteger(x);
    let lines;
    if (digits === undefined && all.every(whole)) {
      const m = all.reduce((most, x) => Math.max(most, Number.isFinite(x) ? Math.abs(x) : 314), 0);
      const width = m === 0 ? 3 : tens(m) + 3;
      const spec = { flags: '', width, precision: 0, type: 'f' };
      lines = Array.from({ length: rows }, (_, i) => Array.from({ length: cols }, (_, j) => number(0 + at(i, j), spec)).join(''));
    } else {
      let d = digits;
      if (d === undefined) {
        const m = all.reduce((most, x) => (Number.isNaN(x) ? most : Math.max(most, Math.abs(x))), 0);
        d = m === Infinity ? 16 : m === 0 ? 1 : digitsFor(m);
      }
      const spec = { flags: '', width: d + 7, precision: d, type: 'g' };
      lines = Array.from({ length: rows }, (_, i) => Array.from({ length: cols }, (_, j) => number(at(i, j), spec)).join(''));
      const pads = new Set();
      for (let i = 0; i < rows; i++) {
        const row = Array.from({ length: cols }, (_, j) => at(i, j)).filter((x) => !Number.isNaN(x));
        if (cols < 2 || !row.some((x) => x < 0)) continue;
        const s = lines[i];
        for (let k = 1; k < s.length; k++) {
          if (s[k] === '-' && !/[\sEe]/.test(s[k - 1])) {
            pads.add(k);
            k++;
          }
        }
      }
      lines = strvcat(lines);
      for (const k of [...pads].sort((p, q) => q - p)) lines = lines.map((r) => `${r.slice(0, k)} ${r.slice(k)}`);
    }
    return strtrim(strvcat(lines));
  };
  // num2str(A, format) of a matrix: each row written by write (sprintf with the format), then strvcat and strtrim.
  const num2strFormat = (rows, cols, at, write) => strtrim(strvcat(Array.from({ length: rows },
    (_, i) => write(Array.from({ length: cols }, (_, j) => at(i, j))))));

  // The number a text holds, as MATLAB's str2double: [re, im], or [NaN, 0] when the text is not one number. White
  // space around it is left out. A number is digits with a point, an exponent after e or E, and commas between
  // the digits before the point, which are left out; or Inf or NaN in any case. An exponent after d or D is not read:
  // str2double('1d3') is NaN. A sign may lead. The imaginary part
  // ends with i or j, and its number may be left out (i is 1i): 2i, -i, 1 - 2.5j. The value of the digits is the
  // nearest double, as JavaScript's Number reads them.
  const NUM = '(?:(\\d[\\d,]*(?:\\.\\d*)?|\\.\\d+)(?:[eE]([+-]?\\d+))?|(inf|nan))';
  const PARSE = new RegExp(`^([+-]?)(?:${NUM}(?:[ \\t\\n\\v\\f\\r]*([+-])[ \\t\\n\\v\\f\\r]*${NUM}?([ij]))?|${NUM}?([ij]))$`, 'i');
  const str2double = (text) => {
    const m = PARSE.exec(text.replace(/^[ \t\n\v\f\r]+|[ \t\n\v\f\r]+$/g, ''));
    if (!m) return [NaN, 0];
    const value = (mant, exp, word) => {
      if (word !== undefined) return word.toLowerCase() === 'inf' ? Infinity : NaN;
      if (mant === undefined) return 1;
      return Number(`${mant.replace(/,/g, '')}e${exp === undefined ? '0' : exp}`);
    };
    const sign = (s, x) => (s === '-' ? -x : x);
    // m: 1 sign; 2-4 the first number; 5 the sign of the imaginary part; 6-8 its number; 9 i or j;
    // 10-12 a lone imaginary number; 13 its i or j.
    if (m[13] !== undefined) return [0, sign(m[1], value(m[10], m[11], m[12]))];
    const re = sign(m[1], value(m[2], m[3], m[4]));
    if (m[5] === undefined) return [re, 0];
    return [re, sign(m[5], value(m[6], m[7], m[8]))];
  };

  // MATLAB's format short, for one number.
  const short = (x) => {
    if (Number.isNaN(x)) return 'NaN';
    if (!Number.isFinite(x)) return x > 0 ? 'Inf' : '-Inf';
    const sign = x < 0 ? '-' : '';
    const a = Math.abs(x);
    if (Number.isInteger(a) && a < 1e9) return a ? sign + BigInt(a).toString() : '0';
    const f = fixed(a, 4);
    if (a >= 0.001 && f.length < 9) return sign + f;
    return sign + expo(a, 4);
  };

  // A complex number as MATLAB shows it, a + bi or a - bi, each part written by f. -0 counts as negative.
  const complexText = (re, im, f = source) => `${f(re)} ${im < 0 || Object.is(im, -0) ? '-' : '+'} ${f(Math.abs(im))}i`;

  // MATLAB code that gives v back, bit for bit: save writes the workspace with it. A number in its shortest exact
  // text, NaN, Inf and -0 as words and signs; text in quotes, or char([codes]) when it holds a line break or a code
  // a file cannot keep; a string array with string(NaN) for <missing>; empty values by their size. A complex value as
  // complex(re, im), which keeps it complex even where im is 0. A handle as it was written: the values it kept are not
  // written. A cell array as { }, an empty one by its size. A struct as struct('a', 1, 'b', 'x'), with a value that is a
  // cell inside { }, since struct makes one struct for each place of a cell; a struct array with a cell for each field;
  // structs with no fields by repmat.
  const source = (v) => {
    const mm = A.matrix;
    const num = (x) => (Number.isNaN(x) ? 'NaN' : x === Infinity ? 'Inf' : x === -Infinity ? '-Inf' : Object.is(x, -0) ? '-0' : String(x));
    const plain = (codes) => codes.every((c) => c >= 32 && c !== 127 && (c < 0xd800 || c > 0xdfff));
    const grid = (rows, cols, at) => {
      const lines = Array.from({ length: rows }, (_, i) => Array.from({ length: cols }, (_, j) => at(i, j)).join(' '));
      return rows * cols === 1 ? lines[0] : `[${lines.join('; ')}]`;
    };
    if (typeof v === 'number') return num(v);
    if (mm.isFn(v)) return v.text;
    // Inside { }, the ( ) around @(x) body keeps the spaces of the body from splitting it.
    const cells = (rows, cols, at) => {
      if (!rows && !cols) return '{}';
      if (!rows || !cols) return `cell(${rows}, ${cols})`;
      const one = (x) => (mm.isFn(x) && x.name === null ? `(${x.text})` : source(x));
      return `{${Array.from({ length: rows }, (_, i) => Array.from({ length: cols }, (_, j) => one(at(i, j))).join(', ')).join('; ')}}`;
    };
    if (mm.isCell(v)) return cells(v.rows, v.cols, (i, j) => v.list[i * v.cols + j]);
    if (mm.isException(v) && v.list.length === 1) return `MException(${source(v.list[0][0])}, '%s', ${source(v.list[0][1])})`;
    if (mm.isSystem(v) && v.list.length === 1) {
      const rec = v.list[0].map((x) => source(mm.isCell(x) ? x.list[0] : x));
      if (rec[rec.length - 1] === '0') rec.pop();
      return `${mm.objectOf(v)}(${rec.join(', ')})`;
    }
    if (mm.isStruct(v)) {
      const single = v.rows === 1 && v.cols === 1;
      if (!v.fields.length) return single ? 'struct()' : `repmat(struct(), ${v.rows}, ${v.cols})`;
      const args = v.fields.map((name, f) => {
        const x = single ? v.list[0][f] : null;
        return `'${name}', ${single && !mm.isCell(x) ? source(x) : cells(v.rows, v.cols, (i, j) => v.list[i * v.cols + j][f])}`;
      });
      return `struct(${args.join(', ')})`;
    }
    // int8([1 2 3]), or single([0.1 0.2]) with the shortest text of each value. 64 bits past 2^53 do not fit in a number of the
    // code: the high and the low 32 bits go apart.
    if (mm.isTyped(v)) {
      const { kind } = v;
      if (!v.list.length) return `${kind}(${v.rows || v.cols ? `zeros(${v.rows}, ${v.cols})` : '[]'})`;
      const all = (f) => `${kind}(${grid(v.rows, v.cols, (i, j) => f(v.list[i * v.cols + j]))})`;
      if (kind === 'single') return all((x) => num(A.types.shortest(x)));
      if (v.list.every((x) => typeof x === 'number' || BigInt.asIntN(54, x) === x)) return all(String);
      return `(${all((x) => String(x >> 32n))} * 4294967296 + ${all((x) => String(x & 0xffffffffn))})`;
    }
    if (mm.isStr(v)) {
      if (!v.list.length) return v.rows || v.cols ? `reshape(string([]), ${v.rows}, ${v.cols})` : 'string([])';
      const one = (s) => {
        if (s === null) return 'string(NaN)';
        const codes = Array.from(s, (ch) => ch.charCodeAt(0));
        const units = Array.from({ length: s.length }, (_, k) => s.charCodeAt(k));
        if (!plain(units) || !codes.length) return codes.length ? `string(char([${units.join(' ')}]))` : '""';
        return `"${s.replace(/"/g, '""')}"`;
      };
      return grid(v.rows, v.cols, (i, j) => one(v.list[i * v.cols + j]));
    }
    if (!v.data.length) {
      const zeros = v.rows || v.cols ? `zeros(${v.rows}, ${v.cols})` : '[]';
      return v.char ? (v.rows || v.cols ? `char(${zeros})` : "''") : v.logical ? `logical(${zeros})` : zeros;
    }
    const at = (i, j) => v.data[i * v.cols + j];
    if (v.imag) return `complex(${grid(v.rows, v.cols, (i, j) => num(at(i, j)))}, ${grid(v.rows, v.cols, (i, j) => num(v.imag[i * v.cols + j]))})`;
    if (v.char) {
      if (!plain(Array.from(v.data))) return `char(${grid(v.rows, v.cols, (i, j) => num(at(i, j)))})`;
      const rows = Array.from({ length: v.rows }, (_, i) => `'${A.matrix.letters(v.data.subarray(i * v.cols, (i + 1) * v.cols)).replace(/'/g, "''")}'`);
      return rows.length === 1 ? rows[0] : `[${rows.join('; ')}]`;
    }
    if (v.logical) return v.data.length === 1 ? (v.data[0] ? 'true' : 'false') : `logical(${grid(v.rows, v.cols, (i, j) => num(at(i, j)))})`;
    return grid(v.rows, v.cols, (i, j) => num(at(i, j)));
  };

  A.text = {
    exact, round, fixed, expo, general, parseFormat, sprintf, num2str, cnum2str, num2strRows, num2strFormat, str2double,
    number, short, source, complexText,
  };
})(globalThis.Alisti = globalThis.Alisti || {});
