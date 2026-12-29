/*
  Alisti Text

  Copyright (c) 2026, Augusto Damasceno.
  All rights reserved.

  SPDX-License-Identifier: BSD-2-Clause
*/
/* Numbers as text: sprintf with MATLAB's rules, num2str of a number or a matrix, and text as numbers (str2double).
 * Needs matrix.js and complex.js.
 * Tests: alisti/tests/text.test.js and test_text.py, and values.test.js with test_values.py against MATLAB's answers.
 *
 * %d %i %u %f %e %E %g %G %x %X %o %c %s write each value as C's printf does: the exact decimal value of the double,
 * rounded once, ties to even. JavaScript's toFixed and toExponential round ties up and stop at 1e21, so the digits
 * come from BigInt here.
 * On top of C come the rules of MATLAB's sprintf, each one fitted to what MATLAB R2026b printed for calls typed in
 * it (tests/matlab_values.json). The values of an argument go in a row, counting down the columns. The format
 * starts over while values are left, and stops at the first conversion with no value left. A value that does not
 * fit its conversion takes %e instead: sprintf('%d', 1.5) is 1.500000e+00. Inf and NaN are Inf and NaN. An empty
 * argument takes one conversion and writes nothing. %s takes a whole char array, one string of a string array, or
 * the run of letter codes ahead in a numeric argument. A wrong escape, such as \q, ends the format.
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
  // Text in the width of its conversion, as MATLAB R2026b shows: the flag 0 fills with zeros on either side, so
  // sprintf('%05s', 'a') is 0000a and sprintf('%-05s', 'a') is a0000. An empty value takes its width this way too.
  const padText = (s, spec) => {
    const { flags, width } = spec;
    if (width === null || s.length >= width) return s;
    const fill = flags.includes('0') ? '0' : ' ';
    return flags.includes('-') ? s.padEnd(width, fill) : s.padStart(width, fill);
  };
  const signOf = (negative, flags) => (negative ? '-' : flags.includes('+') ? '+' : flags.includes(' ') ? ' ' : '');
  // A number with a numeric conversion, as C. x fits the conversion here (see fits). As MATLAB R2026b shows: NaN takes
  // no sign; %u %x %X and %o take no sign, since their value is never negative; a precision of 0 writes nothing for
  // 0 (%#.0o still writes 0); %#x of 0 is 0.
  const number = (x, spec) => {
    const { flags, precision, type } = spec;
    const neg = x < 0 || Object.is(x, -0);
    // A BigInt, a value of int64 or uint64 past 2^53, comes only to the whole number conversions.
    const big = typeof x === 'bigint';
    if (!big && !Number.isFinite(x)) {
      if (Number.isNaN(x)) return pad('NaN', '', spec, false);
      return pad('Inf', signOf(x < 0, flags), spec, false);
    }
    const a = big ? (x < 0n ? -x : x) : Math.abs(x);
    const p = precision === null ? 6 : precision;
    const alt = flags.includes('#');
    const zero = big ? a === 0n : a === 0;
    const none = precision === 0 && zero;
    switch (type) {
      case 'd': case 'i': case 'u': {
        let digits = none ? '' : BigInt(a).toString();
        if (precision !== null) digits = digits.padStart(precision, '0');
        return pad(digits, type === 'u' ? '' : signOf(x < 0, flags), spec, precision === null);
      }
      case 'x': case 'X': case 'o': {
        let digits = none ? '' : BigInt(a).toString(type === 'o' ? 8 : 16);
        if (type === 'X') digits = digits.toUpperCase();
        if (precision !== null) digits = digits.padStart(precision, '0');
        if (alt && type === 'o' && !digits.startsWith('0')) digits = `0${digits}`;
        const prefix = alt && type !== 'o' && !zero ? `0${type}` : '';
        return pad(digits, prefix, spec, precision === null);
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

  // The pieces of a format: { text } with its escapes read, and conversions. A width or a precision of * is '*', and a
  // point with no digits after it is a precision of 0. at is the n of %n$d, or 0. l and h before a whole number
  // conversion change nothing, as in MATLAB. An unknown conversion throws an Error whose code is 'format'. So do a
  // flag given twice and a precision on %c, which MATLAB R2026b does not take either.
  // The escapes, as MATLAB R2026b reads them: \a \b \f \n \r \t \v \\ \' \" \?, \x with every hexadecimal digit after
  // it, and \ with every octal digit after it. A code past 65535 and any other letter after \ are not escapes: the
  // format ends right before one, as it does in MATLAB, so sprintf('ab\qcd') is ab.
  const ESCAPES = { n: '\n', t: '\t', r: '\r', a: '\x07', b: '\b', f: '\f', v: '\v', '\\': '\\', "'": "'", '"': '"', '?': '?' };
  const parseFormat = (fmt) => {
    const pieces = [];
    let text = '';
    let i = 0;
    while (i < fmt.length) {
      const c = fmt[i];
      if (c === '\\') {
        const next = fmt[i + 1];
        if (next !== undefined && Object.prototype.hasOwnProperty.call(ESCAPES, next)) {
          text += ESCAPES[next];
          i += 2;
          continue;
        }
        // A letter by its code.
        const code = /^\\(?:x([0-9a-fA-F]+)|([0-7]+))/.exec(fmt.slice(i));
        const value = code ? parseInt(code[1] || code[2], code[1] ? 16 : 8) : NaN;
        if (!(value <= 0xffff)) break;
        text += String.fromCharCode(value);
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
      const m = /^%(?:([1-9]\d*)\$)?([-+ 0#]*)(\d+|\*)?(?:\.(\d*|\*))?(?:[lh](?=[diuxXo]))?([diufeEgGxXocs])/.exec(fmt.slice(i));
      const twice = m && ['-', '+', ' ', '#'].some((f) => m[2].split(f).length > 2);
      // A %n$ that is not right, such as %0$d or %1$q, ends the text there, as MATLAB.
      if ((!m || twice) && /^%\d+\$/.test(fmt.slice(i))) {
        if (text) pieces.push({ text });
        pieces.push({ type: 'd', at: Infinity });
        return pieces;
      }
      if (!m || twice || (m[5] === 'c' && m[4] !== undefined)) throw Object.assign(new Error('format'), { code: 'format', text: fmt.slice(i, i + 2) });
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

  // Does x fit the conversion as it is? Else MATLAB writes it with %e. %d and %i take the whole numbers of int64, and
  // %u %x %X %o those of uint64: sprintf('%d', 2^63) is 9.223372e+18. %c and %s take the code of a letter.
  const fits = (x, type) => {
    if (!Number.isFinite(x)) return type !== 'c' && type !== 's';
    if (type === 'd' || type === 'i') return Number.isInteger(x) && x >= -(2 ** 63) && x < 2 ** 63;
    if ('Xxou'.includes(type)) return Number.isInteger(x) && x >= 0 && x < 2 ** 64;
    if (type === 'c' || type === 's') return Number.isInteger(x) && x >= 0 && x <= 0xffff;
    return true;
  };

  // The largest width and precision that * takes.
  const MAX_WIDTH = 1000;
  // sprintf(fmt, args...): args are values; a char array is text. Returns the text. passes, when given, takes the text
  // of each pass of the format, for num2str. The rules below were measured in MATLAB R2026b.
  // - Each argument keeps its values together, counting down the columns. An empty argument is one value that writes
  //   nothing: it takes a conversion and its width, so sprintf('[%5d]', []) is [     ].
  // - %s takes text whole. On numbers it takes the run of letter codes ahead in the same argument, so
  //   sprintf('%s,', [72 105]) is Hi, and sprintf('%s,', [72 0.5 105]) is H,5.000000e-01,i,. %c takes one value.
  // - A string meets %s whole, %c when it has one letter, and %f %e %g with the number it holds, NaN when it holds
  //   none. A whole number conversion on it is the error strnum.
  // - A negative width from * is its size, and only text goes to the left with it. An empty value for a * ends the text.
  const sprintf = (fmt, args, passes) => {
    const mm = M();
    const pieces = parseFormat(fmt);
    const stop = (code, text = '') => { throw Object.assign(new Error(code), { code, text }); };
    // With %n$d a conversion names its value, and the format runs once. A value is one number, one letter, one string, or
    // for %s one text. As in MATLAB the text ends at the first conversion with no such value, with a * or, after %d and %1$d
    // together, of the other kind.
    const numbered = pieces.some((p) => p.at);
    if (numbered) {
      const all = pieces.filter((p) => !('text' in p));
      const named = all[0].at > 0;
      const good = (p) => {
        if (!named) return !p.at;
        if (!p.at || p.at > args.length || p.width === '*' || p.precision === '*') return false;
        const v = args[p.at - 1];
        if (mm.isStr(v) && v.list.length === 1 && p.type === 'c' && v.list[0] !== null && v.list[0].length !== 1) stop('formatid');
        return p.type === 's' && mm.isChar(v) ? mm.numel(v) > 0 : mm.numel(v) === 1;
      };
      const end = all.find((p) => !good(p));
      if (end) pieces.length = pieces.indexOf(end);
      if (named) args = pieces.filter((p) => !('text' in p)).map((p) => args[p.at - 1]);
    }
    // One item for each argument, and for each string of a string array: { vals } with its numbers or letter codes,
    // text for a char array, str for a string; { vals: [] , empty } for an empty argument.
    const items = [];
    for (const v of args) {
      if (mm.isStr(v)) {
        for (let p = 0; p < v.list.length; p++) {
          const s = v.list[(p % v.rows) * v.cols + Math.floor(p / v.rows)];
          if (s === null) stop('missing');
          items.push({ vals: Array.from(mm.codes(s)), str: true });
        }
        if (!v.list.length) items.push({ vals: [], empty: true });
      } else if (!mm.numel(v)) {
        items.push({ vals: [], empty: true });
      } else if (mm.isChar(v)) {
        items.push({ vals: Array.from(mm.valuesF(v)), text: true });
      } else if (mm.isTyped(v)) {
        // 64 bits past 2^53 stay whole for %d and %x; %f and the like take the nearest double.
        items.push({ vals: Array.from(mm.listF(v), (x) => (typeof x === 'bigint' && BigInt.asIntN(54, x) === x ? Number(x) : x)) });
      } else {
        items.push({ vals: Array.from(mm.valuesF(v)) });
      }
    }
    let k = 0; // the next item
    let sub = 0; // the next value inside it
    const more = () => k < items.length;
    const step = (n = 1) => {
      sub += n;
      if (sub >= items[k].vals.length) { k++; sub = 0; }
    };
    const letter = (x) => (typeof x === 'bigint' ? x >= 0n && x <= 0xffffn : Number.isInteger(x) && x >= 0 && x <= 0xffff);
    const convs = numbered ? 0 : pieces.filter((p) => !('text' in p)).length;
    let out = '';
    const starts = [];
    const done = () => {
      if (passes) starts.forEach((at, n) => { if (at < out.length) passes.push(out.slice(at, starts[n + 1] ?? out.length)); });
      return out;
    };
    // The value of a *: a whole number, or null for an empty value.
    const star = () => {
      const it = items[k];
      if (it.empty) return null;
      const x = Number(it.vals[sub]);
      if (it.text || it.str || !Number.isInteger(x) || Math.abs(x) > MAX_WIDTH) stop('formatstar');
      step();
      return x;
    };
    do {
      starts.push(out.length);
      for (const piece of pieces) {
        if ('text' in piece) { out += piece.text; continue; }
        let p = piece;
        // The same conversion for text: a negative * puts it on the left.
        let forText = p;
        if (p.width === '*') {
          if (!more()) return done();
          const w = star();
          if (w === null) return done();
          p = { ...p, width: Math.abs(w) };
          forText = w < 0 ? { ...p, flags: p.flags + '-' } : p;
        }
        if (p.precision === '*') {
          if (!more()) return done();
          const w = star();
          if (w === null) return done();
          p = { ...p, precision: w < 0 ? null : w };
          forText = { ...forText, precision: p.precision };
        }
        if (!more()) return done();
        const it = items[k];
        const cut = (s) => (p.type === 's' && p.precision !== null ? s.slice(0, p.precision) : s);
        if (it.empty) {
          k++;
          out += padText('', forText);
          continue;
        }
        if (it.str) {
          k++;
          const s = mm.letters(it.vals);
          if (p.type === 's') out += padText(cut(s), forText);
          else if (p.type === 'c' && it.vals.length === 1) out += padText(s, forText);
          else if ('feEgG'.includes(p.type)) out += number(textNumber(s)[0], p);
          else stop('strnum', '%' + p.type);
          continue;
        }
        if (p.type === 's') {
          // Text whole, or the letter codes ahead in this argument.
          let end = sub;
          if (it.text) end = it.vals.length;
          else while (end < it.vals.length && letter(it.vals[end])) end++;
          if (end > sub) {
            const s = mm.letters(it.vals.slice(sub, end).map(Number));
            step(end - sub);
            out += padText(cut(s), forText);
            continue;
          }
        }
        const v = it.vals[sub];
        step();
        const whole = typeof v === 'bigint' && 'diuxXo'.includes(p.type) && ('di'.includes(p.type) ? v < 2n ** 63n : v >= 0n);
        if (whole) { out += number(v, p); continue; }
        const x = Number(v);
        if (!fits(x, p.type)) { out += number(x, { ...p, type: 'e' }); continue; }
        if (p.type === 'c' || p.type === 's') { out += padText(String.fromCharCode(x), forText); continue; }
        out += number(x, p);
      }
    } while (convs && more());
    return done();
  };

  // floor(log10(x)) of a finite x > 0 as a double gives it, which is what MATLAB's widths follow: the log10 of a value
  // right under a power of ten rounds up to the whole number, so floor(log10(999999999999999)) is 15 and not 14.
  // The exact count comes from the decimal digits. It goes up by one when 10^k - x, over 10^k and over ln(10), is
  // under half the gap between k and the double before it.
  const tens = (x) => {
    const { digits, point } = exact(x);
    if (point === 0 || !digits.startsWith('999999999999')) return point - 1;
    const short = Number(10n ** 40n - BigInt(digits.padEnd(40, '0').slice(0, 40))) / 1e40;
    const size = Math.abs(point);
    let two = 1;
    while (two * 2 <= size) two *= 2;
    const gap = two * 2 ** -52 * (point > 0 && two === size ? 0.5 : 1);
    return short / Math.LN10 < gap / 2 ? point : point - 1;
  };
  // num2str's significant digits for a value of size big: floor(log10(big)) + 5, from 5 to 16.
  const digitsFor = (big) => Math.min(Math.max(tens(big) + 5, 5), 16);
  // Past this a double does not hold every whole number, and num2str writes 16 digits in place of all of them.
  const FLINT = 2 ** 53;
  const plain = (precision, type) => ({ flags: '', width: null, precision, type });

  // num2str(x) for a number, as MATLAB R2026b shows: a whole number under 2^53 with all its digits; a larger one with
  // %.16g, so num2str(1e16) is 1e+16; any other with %.{n}g, where n is digitsFor(|x|). Inf, -Inf and NaN as such.
  // -0 is 0.
  const num2str = (x) => {
    if (!Number.isFinite(x)) return Number.isNaN(x) ? 'NaN' : x > 0 ? 'Inf' : '-Inf';
    if (Number.isInteger(x)) return Math.abs(x) < FLINT ? number(x + 0, plain(null, 'd')) : number(x, plain(16, 'g'));
    return number(x, plain(digitsFor(Math.abs(x)), 'g'));
  };
  // A whole number with all its digits, whatever its size: int2str.
  const whole = (x) => (Number.isFinite(x) ? number(x + 0, plain(null, 'd')) : num2str(x));

  // num2str of a complex number, a+bi or a-bi, as MATLAB R2026b shows. Whole parts with all their digits under 2^53
  // and with %.16g when one is larger (with Inf or NaN in a part, the other is what %d writes); else
  // each part with %.{n}g, where n is digitsFor(|z|), from NumPy's abs of z (the largest finite part when |z| is
  // Inf), or the n given. Inf and NaN as words. A zero is 0 whatever its sign. When the imaginary part is zero only
  // the real part is written, unless keep is true: string(z) keeps it, as 1+0i.
  const cnum2str = (re, im, digits, keep = false) => {
    const isWhole = (x) => !Number.isFinite(x) || Number.isInteger(x);
    let fmt;
    if (digits === undefined && isWhole(re) && isWhole(im)) {
      const top = Math.max(0, ...[re, im].filter(Number.isFinite).map(Math.abs));
      // With Inf or NaN in a part, the other part is what sprintf('%d') writes: every digit up to int64, %e past it.
      const open = !Number.isFinite(re) || !Number.isFinite(im);
      fmt = (x) => number(x, open ? plain(null, fits(x, 'd') ? 'd' : 'e') : top < FLINT ? plain(null, 'd') : plain(16, 'g'));
    } else {
      let n = digits;
      if (n === undefined) {
        const size = A.complex.abs(re, im);
        const big = Number.isFinite(size) ? size : Math.max(0, ...[re, im].filter(Number.isFinite).map(Math.abs));
        n = big ? digitsFor(big) : 5;
      }
      fmt = (x) => number(x, plain(n, 'g'));
    }
    const part = (x) => (Number.isFinite(x) ? fmt(x + 0) : Number.isNaN(x) ? 'NaN' : x > 0 ? 'Inf' : '-Inf');
    if (im === 0 && !keep) return part(re);
    return `${part(re)}${im < 0 ? '-' : '+'}${part(Math.abs(im))}i`;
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

  // num2str of a real matrix: its rows as text of one length, in the layout MATLAB R2026b shows. rows × cols values,
  // at(i, j) the value in row i, column j; digits is n of num2str(A, n), or undefined. -0 is 0.
  // - Whole values under 2^53 (Inf and NaN count as whole) and no n: each value '%{w}.0f', where w is
  //   floor(log10(m)) + 3 and m the largest |x|, with 314 for Inf and NaN (w is 3 when m is 0). int is true for
  //   int2str, which takes this layout for whole values of any size.
  // - Else each value '%{d+7}.{d}g', where d is n, or digitsFor(m) with the same m. In a row with a negative value, a
  //   minus right after a letter that is not white space, E or e gets a column of spaces before it, in every row, so
  //   it does not touch the value before.
  // Then the rows lose the blank columns they share at each end (strtrim).
  const num2strRows = (rows, cols, at0, digits, int = false) => {
    const at = (i, j) => at0(i, j) + 0;
    const all = [];
    for (let i = 0; i < rows; i++) for (let j = 0; j < cols; j++) all.push(at(i, j));
    const isWhole = (x) => !Number.isFinite(x) || Number.isInteger(x);
    const m = all.reduce((most, x) => Math.max(most, Number.isFinite(x) ? Math.abs(x) : 314), 0);
    const top = all.reduce((most, x) => (Number.isFinite(x) ? Math.max(most, Math.abs(x)) : most), 0);
    let lines;
    if (digits === undefined && all.every(isWhole) && (int || top < FLINT)) {
      const width = m === 0 ? 3 : tens(m) + 3;
      const spec = { flags: '', width, precision: 0, type: 'f' };
      lines = Array.from({ length: rows }, (_, i) => Array.from({ length: cols }, (_, j) => number(at(i, j), spec)).join(''));
    } else {
      const d = digits === undefined ? (m === 0 ? 1 : digitsFor(m)) : digits;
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
  // num2str(A, format) of a matrix, as MATLAB R2026b shows. write(values, passes) is sprintf with the format, which
  // leaves in passes the text of each pass of the format over the values of a row. Passes of one length go side by
  // side as they are. When the lengths differ, each pass loses the spaces at its end and goes to the right of the
  // longest length: num2str([1 10; 100 1000], '%d ') is '  1   10' over '100 1000'. Then strvcat and strtrim. With
  // a flag - and passes of other lengths MATLAB's layout was not found, so that is the error fmtleft.
  const num2strFormat = (rows, cols, at, write, fmt) => {
    const grid = Array.from({ length: rows }, (_, i) => {
      const passes = [];
      write(Array.from({ length: cols }, (_, j) => at(i, j) + 0), passes);
      return passes;
    });
    const most = grid.flat().reduce((w, s) => Math.max(w, s.length), 0);
    const even = grid.flat().every((s) => s.length === most);
    if (!even && parseFormat(fmt).some((p) => !('text' in p) && p.flags.includes('-'))) throw Object.assign(new Error('fmtleft'), { code: 'fmtleft', text: '' });
    const lines = grid.map((passes) => passes.map((s) => (even ? s : s.replace(/ +$/, '').padStart(most, ' '))).join(''));
    return strtrim(strvcat(lines));
  };

  // The number a text of a string array holds, for double and sprintf: [re, im], or [NaN, 0] when the text is not one
  // number. White space around it is left out. A number is digits with a point, an exponent after e or E, and commas between
  // the digits before the point, which are left out; or Inf or NaN in any case. An exponent after d or D is not read:
  // double("1d3") is NaN. A sign may lead. The imaginary part
  // ends with i or j, and its number may be left out (i is 1i): 2i, -i, 1 - 2.5j. The value of the digits is the
  // nearest double, as JavaScript's Number reads them.
  const NUM = '(?:(\\d[\\d,]*(?:\\.\\d*)?|\\.\\d+)(?:[eE]([+-]?\\d+))?|(inf|nan))';
  const PARSE = new RegExp(`^([+-]?)(?:${NUM}(?:[ \\t\\n\\v\\f\\r]*([+-])[ \\t\\n\\v\\f\\r]*${NUM}?([ij]))?|${NUM}?([ij]))$`, 'i');
  const textNumber = (text) => {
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

  // MATLAB's str2double of one text, by rules found by typing texts in MATLAB R2026b (tests/matlab_values.json): [re, im,
  // two], or [NaN, 0, false] when the text is not one number. two: the text has both parts, so the value stays complex
  // when im is 0. Every comma is left out, and so is the white space around the text. A number is decimal digits with a
  // point and an exponent after e or E, or 0x and hexadecimal digits with a point and an exponent of 2 after p, or Inf or
  // NaN in any case. A hexadecimal number that ends in the digit e is not read before white space or at the end. An imaginary part is a number before i or
  // j, with or without *, or i alone, or i * a number. The two parts come in any order with + or - between them, and the
  // number of the second one can have its own sign: 1--2i is 1+2i. No white space goes between a sign and its number.
  const SPACE = '[ \\t\\n\\v\\f\\r]*';
  const ONE = '(?:0[xX](?=\\.?[\\da-fA-F])[\\da-fA-F]*\\.?[\\da-fA-F]*(?:[pP][+-]?\\d+)?|(?:\\d+\\.?\\d*|\\.\\d+)(?:[eE][+-]?\\d+)?|[iI][nN][fF]|[nN][aA][nN])';
  const UNIT = '[ij]';
  // The groups of a part: the number, the sign and the number of i * number, and i alone.
  const part = (lead) => `(?:([+-]?${ONE})(?:${SPACE}(?:\\*${SPACE})?(${UNIT}))?|${lead}${UNIT}(?:${SPACE}\\*${SPACE}([+-]?${ONE}))?)`;
  const TWO = new RegExp(`^${part(`([+-]?)${SPACE}`)}(?:${SPACE}([+-])${SPACE}${part('()')})?$`);
  // n 2^e as the nearest double, for a whole BigInt n: n is cut to 53 bits, or to fewer near 0, with a tie to even.
  const scaled = (n, e) => {
    const bits = n.toString(2).length;
    if (n === 0n || bits + e < -1100) return 0;
    if (bits + e > 1100) return Infinity;
    const drop = Math.max(bits - 53, -1074 - e, 0);
    let q = n >> BigInt(drop);
    if (drop) {
      const rest = n - (q << BigInt(drop));
      const middle = 1n << BigInt(drop - 1);
      if (rest > middle || (rest === middle && q % 2n === 1n)) q += 1n;
    }
    const by = Math.trunc((e + drop) / 2);
    return Number(q) * 2 ** by * 2 ** (e + drop - by);
  };
  const digitsOf = (s) => {
    const sign = s[0] === '-' ? -1 : 1;
    const t = s.replace(/^[+-]/, '').toLowerCase();
    if (t === 'inf') return sign * Infinity;
    if (t === 'nan') return NaN;
    if (!t.startsWith('0x')) return sign * Number(t);
    const [, whole_, , rest = '', , p = '0'] = /^0x([\da-f]*)(\.([\da-f]*))?(p([+-]?\d+))?$/.exec(t);
    // The nearest double: the digits as one whole number, rounded once by BigInt, then a power of 2.
    return sign * scaled(BigInt(`0x0${whole_}${rest}`), Number(p) - 4 * rest.length);
  };
  const str2double = (text) => {
    const none = [NaN, 0, false];
    const t = text.replace(/,/g, '').replace(/^[ \t\n\v\f\r]+|[ \t\n\v\f\r]+$/g, '');
    const m = /0x[\da-f.]*e([ \t\n\v\f\r]|$)/i.test(t) ? null : TWO.exec(t);
    if (!m) return none;
    // [value, imaginary] of the part whose groups start at k.
    const read = (k) => {
      const [number, unit, sign, times] = m.slice(k, k + 4);
      if (number !== undefined) return [digitsOf(number), unit !== undefined];
      const x = times === undefined ? 1 : digitsOf(times);
      return [sign === '-' ? -x : x, true];
    };
    const [x, imaginary] = read(1);
    if (m[5] === undefined) return imaginary && x !== 0 ? [0, x, false] : [x, 0, false];
    const [y, other] = read(6);
    if (imaginary === other) return none;
    const second = m[5] === '-' ? -y : y;
    return imaginary ? [second, x, true] : [x, second, true];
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
  // complex(re, im), which keeps it complex even where im is 0. A handle as it was written. When it kept values, as
  // f = @(t) a * t made with a = 2, they go as the inputs of a handle that gives f back, feval(@(a) (@(t) a * t), 2),
  // so f still has its a = 2 where a is another value now. A cell array as { }, an empty one by its size. A struct as struct('a', 1, 'b', 'x'), with a value that is a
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
    // Among other values, the ( ) around @(x) body keeps the body from taking what comes after it.
    const one = (x) => (mm.isFn(x) && x.name === null && !x.captured.size ? `(${x.text})` : source(x));
    if (mm.isFn(v)) {
      if (!v.captured.size) return v.text;
      const names = [...v.captured.keys()];
      return `feval(@(${names.join(', ')}) (${v.text}), ${names.map((name) => one(v.captured.get(name))).join(', ')})`;
    }
    const cells = (rows, cols, at) => {
      if (!rows && !cols) return '{}';
      if (!rows || !cols) return `cell(${rows}, ${cols})`;
      return `{${Array.from({ length: rows }, (_, i) => Array.from({ length: cols }, (_, j) => one(at(i, j))).join(', ')).join('; ')}}`;
    };
    if (mm.isCell(v)) return cells(v.rows, v.cols, (i, j) => v.list[i * v.cols + j]);
    // The objects of plots are gone when the code runs. Their places stay.
    if (mm.isGraphics(v)) return `gobjects(${v.rows}, ${v.cols})`;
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
      if (kind === 'single') return all((x) => (Object.is(x, -0) ? '-0' : num(A.types.shortest(x))));
      if (v.list.every((x) => typeof x === 'number' || BigInt.asIntN(54, x) === x)) return all(String);
      return `(${all((x) => String(x >> 32n))} * 4294967296 + ${all((x) => String(x & 0xffffffffn))})`;
    }
    if (mm.isAbsent(v)) return v.list.length === 1 ? 'missing' : `repmat(missing, ${v.rows}, ${v.cols})`;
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
    exact, round, fixed, expo, general, parseFormat, sprintf, num2str, whole, cnum2str, num2strRows, num2strFormat, str2double, textNumber,
    numberIn: digitsOf, number, short, source, complexText,
  };
})(globalThis.Alisti = globalThis.Alisti || {});
