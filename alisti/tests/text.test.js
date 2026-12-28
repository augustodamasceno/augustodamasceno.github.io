/*
  Alisti Text Battery

  Copyright (c) 2026, Augusto Damasceno.
  All rights reserved.

  SPDX-License-Identifier: BSD-2-Clause
*/
/* Battery for alisti/src/text.js. Output: text.json. Checked by test_text.py. */
const T = Alisti.text;
const M = Alisti.matrix;
const run = (fmt, args) => {
  try {
    return T.sprintf(fmt, args);
  } catch (e) {
    if (['format', 'formatid', 'formatstar'].includes(e.code)) return { error: e.code, text: e.text };
    throw e;
  }
};
const arg = (v) => (M.isChar(v) ? { char: M.string(v), rows: v.rows, cols: v.cols } : enc(v));

// Doubles whose text is hard to get right: ties at each place, the ends of the range, subnormals, big integers.
const TIES = [0.5, 1.5, 2.5, -2.5, 0.125, 0.375, 1.0625, 2.675, 1e21, 1e22, 123456789012345680000, 2 ** 53, 2 ** 53 + 2,
  2 ** 64, 2 ** 70, 5e-324, 1e-320, 2.2250738585072014e-308, 1.7976931348623157e308, 9.5, 99.5, 999.5, 0.05, 0.15,
  0.25, 0.35, 1e-5, 0.0001, 0.00012345, 123456, 1234567, 0.1, 1 / 3, 2 / 3, 100, 1e15 + 0.5, 4.35, 0.045, 1e100, 255];
const FORMATS = ['%d', '%i', '%u', '%f', '%.0f', '%.1f', '%.2f', '%.3f', '%.17f', '%.30f', '%e', '%.0e', '%.1e', '%.3e',
  '%.16e', '%.20E', '%g', '%.0g', '%.1g', '%.2g', '%.3g', '%.10g', '%.17g', '%G', '%#g', '%#.3g', '%#.0f', '%#.0e',
  '%x', '%X', '%o', '%#x', '%#X', '%#o', '%c', '%s', '%+d', '% d', '%5d', '%-5d|', '%05d', '%08.3f', '%-10.2e|',
  '%+.2g', '%10s|', '%-3c|', '%.2s', '%5.3d', '%.0d', '%+x', '% o', '%+u', '%012.4e', '%-+8.1f|', '%+5f', '% 6g'];
const VALUES = [...TIES, ...SPECIAL];
for (let n = 0; n < 1500; n++) VALUES.push(pick([anyDouble(), Number(decimal()), int(-100000, 100000), random() * 1000]));
for (const x of VALUES) {
  for (const fmt of [pick(FORMATS), pick(FORMATS), pick(FORMATS)]) record('sprintf', [fmt, [enc(x)]], run(fmt, [x]));
}
for (const x of [...TIES, ...SPECIAL]) for (const fmt of FORMATS) record('sprintf', [fmt, [enc(x)]], run(fmt, [x]));

// MATLAB's rules: the values of all arguments in a row, the format again while values are left, a stop at the first
// conversion with no value, %e for a value that does not fit, text taken whole by %s.
const t = M.text;
const mat = (r, c, d) => M.tidy(new M.Mat(r, c, Float64Array.from(d)));
const HAND = [
  ['%d', [mat(1, 3, [1, 2, 3])]], ['%d,', [mat(2, 2, [1, 2, 3, 4])]], ['%d and %d', [1]], ['%d and %d\\n', [1, 2, 3]],
  ['x = %d\\n', [mat(1, 3, [1, 2, 3])]], ['%s', [t('hello')]], ['%s and %s', [t('ab'), t('cd')]], ['%s-', [t('ab'), t('cd')]],
  ['%c', [t('hey')]], ['%c-', [t('hey')]], ['%d', [t('ab')]], ['%s', [65]], ['%s', [mat(1, 3, [72, 105, 33])]],
  ['%s', [Math.PI]], ['%c', [1.5]], ['%d', [1.5]], ['%i', [-0.25]], ['%x', [-1]], ['%u', [-3]], ['%o', [2.5]],
  ['%5d|', [1.5]], ['%-12d|', [Math.PI]], ['%.2d', [1.5]], ['%d', [Infinity]], ['%d', [-Infinity]], ['%d', [NaN]],
  ['%5.1f|', [NaN]], ['%-6d|', [Infinity]], ['%05d', [-Infinity]], ['%+d', [NaN]], ['%s', [Infinity]], ['%c', [NaN]],
  ['hello', []], ['hello', [1, 2]], ['%d', []], ['a%db', []], ['%%', []], ['100%%\\n', [1]], ['\\t%d\\\\', [7]],
  ['%d %s\\n', [1, t('a'), 2, t('b')]], ['%s=%d ', [t('x'), 1, t('y'), 2]], ['%d', [M.empty()]], ['[%d]', [M.empty(), 5]],
  ['%5s|', [t('ab')]], ['%-5s|', [t('ab')]], ['%.1s|', [t('abc')]], ['%3c|', [t('a')]], ['%s', [t('')]], ['%d %d', [t('')]],
  ['%c%c', [t('abc')]], ['%s %d', [t('ab'), t('cd')]], ['%d%s', [1, t('ab'), 2]], ['%q', [1]], ['%', [1]], ['%5', [1]],
  ['%.d', [1]], ['%l', []], ['%e', [mat(2, 1, [1e-310, -0])]], ['%g %g', [mat(1, 3, [0.1, 1e-5, 123456789])]],
  ['%s', [mat(1, 2, [72, 1.5])]], ['%c', [65536]], ['%c', [65535]], ['%c', [-1]], ['%5.3s|', [t('abcdef')]],
  ['\\n', []], ['\\q', []], ['\\', []], ['a\\nb%d\\n', [1, 2]], ["%d''s", [3]], ['%-05d|', [42]], ['%+05d', [42]],
  // An empty value takes one conversion and writes only its width. An empty value for a * ends the text.
  ['[%5d]', [M.empty()]], ['[%05d|%-05d]', [M.empty(), M.empty()]], ['[%+d]', [M.empty()]], ['%d,%d;', [1, M.empty(), 3]],
  ['[%s]', [t('')]], ['[%5s|%d]', [t(''), 7]], ['%d,', [M.empty(), mat(1, 2, [4, 5])]], ['[%*d]', [M.empty(), 5]],
  ['a%.*fb', [M.empty(), 5]], ['%d %s|', [1, t(''), 2, t('x')]], ['[%c]', [M.empty()]], ['%d', [new M.Mat(0, 3)]],
  // %s takes the letter codes ahead in the same argument, and never from the next one.
  ['%s,', [mat(1, 3, [72, 105, 33])]], ['%s,', [mat(1, 4, [72, 0.5, 105, 33])]], ['%s,', [mat(1, 2, [72, 105]), 33]],
  ['%5s|', [mat(1, 2, [72, 105])]], ['%.1s|', [mat(1, 3, [72, 105, 33])]], ['%s|%d|', [mat(1, 3, [65, 66, 67])]],
  ['%d%s|', [mat(1, 4, [1, 66, 67, -1])]], ['%s|', [mat(2, 2, [65, 66, 67, 68])]], ['%s|', [mat(1, 3, [65536, 65, 1e5])]],
  ['%-8s|', [1.5]], ['%+.2s|', [Math.PI]], ['%c%s|', [t('abc')]], ['%s%c|', [t('abc'), t('d')]], ['%s|', [0]],
  // Flags: NaN takes no sign and no zeros; %u %x %o take no sign; a precision of 0 writes nothing for 0; text takes
  // zeros with the flag 0; a negative * puts only text on the left.
  ['%+d|% d|%05d|%+5.1f|', [NaN, NaN, NaN, NaN]], ['%+d|% d|%05d|%-6d|', [Infinity, Infinity, -Infinity, Infinity]],
  ['%+x|% x|%+u|% u|%+o|', [255, 255, 7, 7, 8]], ['%.0d|%.0i|%.0u|%.0x|%.0o|%#.0o|', [0, 0, 0, 0, 0, 0]],
  ['%.d|%.f|%.e|%.g|', [0, 2.5, 2.5, 2.5]], ['%#x|%#X|%#o|%#x|', [0, 0, 0, 255]], ['%5.0d|%-5.0d|%+.0d|', [0, 0, 0]],
  ['%05s|%-05s|%05c|%+5s|%#s|', [t('a'), t('a'), t('b'), t('c'), t('d')]], ['%*d|%*s|%*c|', [-5, 3, -5, t('a'), -5, t('b')]],
  ['%0*s|%-*d|', [-5, t('a'), -5, 3]], ['%.*f|%.*s|', [-1, Math.PI, -1, t('abc')]], ['%ld|%hd|%lx|%hu|', [1, 2, 255, 4]],
  ['%--5d', [5]], ['%++d', [5]], ['%  d', [5]], ['%##x', [5]], ['%.0c', [t('a')]], ['%.3c', [t('a')]], ['%00d', [5]],
  // Whole number conversions: %d and %i up to int64, %u %x %o up to uint64, %e past them.
  ['%d|%i|', [2 ** 62, -(2 ** 63)]], ['%d|%d|', [2 ** 63, -(2 ** 63) - 2048]], ['%u|%x|%o|', [2 ** 63, 2 ** 63, 2 ** 63]],
  ['%u|%x|%X|%o|', [2 ** 64, 2 ** 64, 2 ** 64, 2 ** 64]], ['%u|%x|', [2 ** 64 - 2048, 2 ** 64 - 2048]], ['%5.2d|%+.3i|', [1e20, -1e20]],
  // Escapes: the ones MATLAB reads, codes with every digit, and the format cut at a wrong one.
  ["a\\'b\\\"c\\?d", []], ['\\x41\\x4a\\x004a|\\101\\0101|\\7', []], ['\\xffff|\\177777', []], ['ab\\x10000cd', []], ['ab\\200000cd', []],
  ['ab\\qcd', []], ['%d\\q%d\\n', [1, 2, 3]], ['ab\\', []], ['ab\\xg', []], ['%d\\%d', [1, 2]], ['\\N%d', [1]], ['x\\8y', []],
  ['\\e[0m', []], ['%d \\x %d', [1, 2]],
];
for (const [fmt, args] of HAND) record('sprintf_many', [fmt, args.map(arg)], run(fmt, args));

// num2str(x): whole numbers as %d, others with floor(log10(|x|)) + 5 digits, at least 5.
for (const x of [...VALUES, 999.9999999999999, 1000, 0.00099999999999999, 9.99995, 99999.5, -0, 1e-5, 123.456,
  3.14159, -2.5, 1e16, 1.5e300, 1e-300, 2 ** 53 - 1, 2 ** 53, -(2 ** 53), 2 ** 53 + 2, 1e17, 1e22, 1e23, -1e23, 2 ** 70,
  99999.99999999999, 9999999.999999998, 0.09999999999999999, 0.0009999999999999998, 999999999999999.9]) {
  record('num2str', enc(x), T.num2str(x));
  const w = Number.isFinite(x) ? Math.round(x) : x;
  record('whole', enc(w), T.whole(w));
}

// num2str of a complex number: a+bi, whole parts as %d, others with digits from |z|, or n digits.
{
  const PARTS = [...VALUES, 0.5, -2.5, 1e16, 99999.5, 9.99995, 1e-300, 1.5e300, Math.PI, -Math.E, 123.456];
  for (let k = 0; k < 400; k++) {
    const re = k < 80 ? pick([0, -0, 1, -3, 7, 1e15, 2 ** 53, 1e16, -1e20, 2 ** 53 - 1, 0.5, NaN, Infinity, -Infinity]) : pick(PARTS);
    const im = k < 80 ? pick([0, -0, 2, -4, 2 ** 53, -1e17, NaN, Infinity, -Infinity, 0.25]) : pick(PARTS);
    const n = k % 3 === 0 ? int(1, 20) : undefined;
    const keep = k % 4 === 1;
    record('cnum2str', [enc(re), enc(im), n === undefined ? null : n, keep], T.cnum2str(re, im, n, keep));
  }
}

// format short: whole numbers as they are below 1e9, else 4 decimals from 0.001 to 1000 and an exponent outside.
for (const x of [...VALUES, 999.99995, 999.99994999, 0.001, 0.00099999, 0.00099995, 1e9, 1e9 - 1, -1e9, 123456789.5,
  1000, 999.5, 0.5, -0.5, 1 / 3, -Math.PI, 0.00012345, 12345.678, 2.5e-5, 1.00005, 1.00015]) {
  record('short', enc(x), T.short(x));
}
// Strings as values of sprintf: %s takes each one whole, an empty one is used up, a number conversion is strnum.
const S = (...list) => new M.Str(1, list.length, list);
const strCase = (fmt, args) => {
  try {
    return T.sprintf(fmt, args);
  } catch (e) {
    if (e.code) return { error: e.code, text: e.text };
    throw e;
  }
};
for (const [fmt, args] of [['%s|', [S('ab', '', 'c')]], ['%5s|', [S('')]], ['%-4s|%d', [S('x'), 2]], ['%c-', [S('hey')]],
  ['%d', [S('a')]], ['%s %s', [S('a'), t('bc')]], ['%s', [new M.Str(2, 2, ['a', 'b', 'c', 'd'])]], ['%s', [S('a', null)]],
  ['%.1s|', [S('abc', 'de')]], ['%x', [S('')]], ['%f|', [S('1.5')]], ['%g|%G|', [S('abc', '-inf')]], ['%e', [S('1+2i')]], ['%c|', [S('a', 'b')]],
  ['%c', [S('ab')]], ['%6.1f|', [S(' 2.25 ')]], ['%u', [S('1')]], ['%i', [S('7')]], ['[%s]', [new M.Str(0, 0, [])]], ['%d|', [new M.Str(0, 0, []), 5]],
  ['%05s|%-05s|', [S('a', 'b')]], ['%*s|', [-4, S('a')]], ['%.0f', [S('')]], ['%1$s %2$s', [S('a'), S('b')]], ['%E', [S('1e3')]]]) {
  record('sprintf_str', [fmt, args.map((a) => (a instanceof M.Str ? { rows: a.rows, cols: a.cols, strings: a.list } : arg(a)))], strCase(fmt, args));
}

// num2str of a matrix: rows of one length, in the layouts of MATLAB's num2str and int2str. Whole matrices (with Inf and NaN),
// others with digits from the largest value, or n digits; negative values, and widths that make a minus touch the
// value before it.
{
  const PARTS = [...VALUES.slice(0, 60), 0, -0, 1, -1, 7, -12, 400, NaN, Infinity, -Infinity, 0.5, -2.26, Math.PI,
    -1.2345e-100, 1e-100, 123.456, 1e15 + 0.5, 1234567890123.4567, -999.5, 1e300, 2 ** 53];
  const WHOLE = [0, -0, 1, -1, 5, 10, 20, 100, -200, 400, 99, 1000, -1e15, 2 ** 53, 1e20, NaN, Infinity, -Infinity];
  for (let k = 0; k < 400; k++) {
    const rows = int(1, 4);
    const cols = int(1, 5);
    const from = k % 3 === 0 ? WHOLE : PARTS;
    const data = Array.from({ length: rows * cols }, () => pick(from));
    const n = k % 4 === 1 ? int(0, 18) : undefined;
    const whole = k % 5 === 0;
    record('num2str_rows', [rows, cols, data.map(enc), n === undefined ? null : n, whole],
      T.num2strRows(rows, cols, (i, j) => data[i * cols + j], n, whole));
  }
  // Values right under a power of ten, where log10 rounds up to the whole number, and whole values around 2^53.
  for (const data of [[999999999999999, 1], [99999999999999, 1], [999.9999999999999, 1.5], [99999.99999999999, 0.25],
    [2 ** 53, 1], [2 ** 53 - 1, 1], [-(2 ** 53), 2], [1e16, NaN], [NaN, 1.5], [Infinity, 0.5], [-0, 1.5], [-0, -0], [NaN, NaN]]) {
    for (const whole of [false, true]) {
      record('num2str_rows', [1, data.length, data.map(enc), null, whole], T.num2strRows(1, data.length, (i, j) => data[j], undefined, whole));
    }
  }
  // The examples of MATLAB's documentation.
  const doc = [[2, 3, [5, 10, 20, 100, 200, 400], undefined], [2, 2, [0.538, -2.26, 1.83, 0.862], 3]];
  for (const [rows, cols, data, n] of doc) {
    record('num2str_rows', [rows, cols, data.map(enc), n === undefined ? null : n, false],
      T.num2strRows(rows, cols, (i, j) => data[i * cols + j], n));
  }
  // num2str(A, format): the passes of the format over each row, side by side when they have one length, and to the
  // right of the longest when they do not. The flag - with passes of other lengths is the error fmtleft.
  const byFormat = (rows, cols, data, fmt) => {
    let out;
    try {
      out = T.num2strFormat(rows, cols, (i, j) => data[i * cols + j], (vals, passes) => T.sprintf(fmt, [mat(1, vals.length, vals)], passes), fmt);
    } catch (e) {
      if (!e.code) throw e;
      out = { error: e.code };
    }
    record('num2str_format', [rows, cols, data.map(enc), fmt], out);
  };
  for (const fmt of ['%d', '%5.2f', '%g,', ' %x', '%s', '', '%d\\n', '  %e  ', '%d ', '%d|%5.1f ', '%3d,%s', '%-3d', '%-8.2f|', '%d %d %d\\n',
    '%6.2f', '%s|', 'x', '%d\\t', '%+d', '%-d', '%05d ', '%q']) {
    for (let k = 0; k < 6; k++) {
      const rows = int(1, 3);
      const cols = int(1, 4);
      byFormat(rows, cols, Array.from({ length: rows * cols }, () => pick([1, -2, 65, 3.5, NaN, 0.125, 1000, 22, -0])), fmt);
    }
  }
  byFormat(2, 2, [1, 10, 100, 1000], '%d ');
  byFormat(2, 2, [1, 22, 333, 4], '%-2d');
  byFormat(1, 3, [72, 105, 0.5], '%s,');
}

// str2double and textNumber (double of a string): the number a text holds, or NaN. Texts built from pieces, so many are
// numbers and many are not.
const both = (t) => {
  const [re, im, two] = T.str2double(t);
  record('str2double', t, [enc(re), enc(im), two]);
  record('text_number', t, T.textNumber(t).map(enc));
};
{
  const HAND = ['12', ' -1,200.5 ', '1e3', '2d2', '2D-2', 'inf', '-Inf', 'NaN', 'nan', '1+2i', '1 - 2.5j', '-i', 'i',
    '3i', 'abc', '1+', '.5', '5.', '1,2,3', '0x10', '1_0', '', ' ', '+.5e-3', '1e400', '-1e-400', '1.e5', 'e5', '.',
    '1 2', '1e', '- 1', '+-1', '1i+2', '2+i', 'Inf-Infi', 'NaN+NaNi', '1,000,000', ',1', '1.5,0', '\t7\n',
    '12345678901234567890', '0.1000000000000000055511151231257827', '4.9406564584124654e-324', '2.4703282292062327e-324',
    '1.7976931348623157e308', '1.7976931348623158e308', 'INF', 'iNf', 'J', '-0', '-0i', '1-0i', '3.25', 'ten'];
  for (const t of HAND) both(t);
  const BITS = ['', '-', '+', '1', '23', '0', '.', '5', 'e', 'E', 'd', '-', '7', ',', ' ', 'i', 'j', 'inf', 'nan', 'x'];
  for (let k = 0; k < 1500; k++) {
    const t = Array.from({ length: int(1, 8) }, () => pick(BITS)).join('');
    both(t);
  }
  for (let k = 0; k < 500; k++) {
    const x = pick([anyDouble(), Number(decimal()), int(-1e6, 1e6), random()]);
    const t = pick([String(x), x.toExponential(int(0, 20)), x.toFixed(int(0, 20)), x.toPrecision(int(1, 21))]);
    both(t);
  }
}

// Phase 39: * for the width and the precision, l and h, %n$d and the escapes \x41 and \101.
{
  const go = (fmt, args) => record('sprintf_many', [fmt, args.map(arg)], run(fmt, args));
  for (let k = 0; k < 800; k++) {
    const type = pick([...'diuxXofeEgGcs']);
    const flags = pick(['', '', '-', '+', '0', ' ', '#']);
    const [w, p] = [pick(['', '*', '7']), pick(['', '.*', '.3'])];
    const args = [];
    for (let j = 0; j < int(1, 3); j++) {
      if (w === '*') args.push(int(-12, 12));
      if (p === '.*') args.push(int(-2, 9));
      args.push(pick([int(-300, 300), int(32, 126), Number(decimal()), t('abc'), 1e-310, -2.5e300, 98765.4321, -0, Infinity, NaN]));
    }
    go('%' + flags + w + p + ('diuxXo'.includes(type) ? pick(['', 'l', 'h']) : '') + type + '|', args);
  }
  for (let k = 0; k < 300; k++) {
    const args = Array.from({ length: int(1, 4) }, () => pick([int(-300, 300), Number(decimal()), t('ab'), t('q')]));
    go(Array.from({ length: int(1, 4) }, () => '%' + int(1, args.length) + '$' + pick(['', '-8', '6.2', '+']) + pick([...'dfgsx'])).join(' '), args);
  }
  for (let k = 0; k < 200; k++) go(Array.from({ length: int(1, 6) }, () => pick(['\\x' + int(32, 126).toString(16), '\\' + int(32, 126).toString(8), '\\n', 'a', '8', '\\\\', 'f', '%d'])).join(''), [int(0, 9), int(0, 9)]);
}

// The forms that only str2double reads: hexadecimal digits, i before its number, * between them, a sign on the second
// number, and commas anywhere.
{
  const blank = () => pick(['', '', '', ' ', '  ', '\t']);
  const sign = () => pick(['', '', '', '-', '+', '- ', '--']);
  const hex = (n) => int(0, n).toString(16);
  const number = () => pick([() => String(int(0, 99)), () => (10 * random()).toFixed(2), () => `0x${hex(5000)}`, () => `0X${hex(500).toUpperCase()}.${hex(99)}`,
    () => `0x${hex(50)}p${pick(['3', '-2', '+4', '', '1.5', '-1080', '2000'])}`, () => `1e${pick(['3', '-2', '+4', ''])}`, () => `0x${'fedcba9876543210'.slice(int(0, 8))}8${pick(['', '.8', 'p-1130'])}`,
    () => pick(['Inf', 'nan', '.5', '5.', '1,2', ',3', '0', '.', '0x.8', '0x1.8', '1d3', '0x1P2', '1.2.3', '0xG', '1_0', '0x1.8p1', '0xep1', '0x.e'])])();
  const lone = () => pick([() => sign() + number() + blank() + pick(['', '*', '**', '* ']) + blank() + pick(['i', 'j', 'I']),
    () => sign() + pick(['i', 'j']) + blank() + '*' + blank() + pick(['', '', '-', '- ']) + number(), () => sign() + pick(['i', 'j', 'i2', 'ii'])])();
  for (let k = 0; k < 4000; k++) {
    both(pick([() => sign() + number(), lone, () => sign() + number() + blank() + pick(['+', '-', '+', '-', '', '*']) + blank() + lone(),
      () => lone() + blank() + pick(['+', '-', '']) + blank() + pick(['', '', '-', '+']) + number()])());
  }
}

// D18 of the first review: the exponent of str2double is e or E. A d, which str2double of MATLAB does not read, gives NaN.
for (const t of ['1d3', '1D3', '1D+3', '1.5d-2', '2d2', '2D-2', '1e3', '1E3', '1e+3', '1.5E-2', '1d', 'd1', '1d3i', '1+2d1i', '1e3+2e1i']) both(t);
