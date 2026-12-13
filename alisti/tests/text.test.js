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
    if (e.code === 'format') return { error: 'format', text: e.text };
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
];
for (const [fmt, args] of HAND) record('sprintf_many', [fmt, args.map(arg)], run(fmt, args));

// num2str(x): whole numbers as %d, others with floor(log10(|x|)) + 5 digits, at least 5.
for (const x of [...VALUES, 999.9999999999999, 1000, 0.00099999999999999, 9.99995, 99999.5, -0, 1e-5, 123.456,
  3.14159, -2.5, 1e16, 1.5e300, 1e-300]) {
  record('num2str', enc(x), T.num2str(x));
}

// num2str of a complex number: a+bi, whole parts as %d, others with digits from |z|, or n digits.
{
  const PARTS = [...VALUES, 0.5, -2.5, 1e16, 99999.5, 9.99995, 1e-300, 1.5e300, Math.PI, -Math.E, 123.456];
  for (let k = 0; k < 400; k++) {
    const re = k < 40 ? pick([0, -0, 1, -3, 7, 1e15, NaN, Infinity, -Infinity]) : pick(PARTS);
    const im = k < 40 ? pick([0, -0, 2, -4, NaN, Infinity, -Infinity, 0.25]) : pick(PARTS);
    const n = k % 3 === 0 ? int(1, 20) : undefined;
    record('cnum2str', [enc(re), enc(im), n === undefined ? null : n], T.cnum2str(re, im, n));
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
  ['%.1s|', [S('abc', 'de')]], ['%x', [S('')]]]) {
  record('sprintf_str', [fmt, args.map((a) => (a instanceof M.Str ? { rows: a.rows, cols: a.cols, strings: a.list } : arg(a)))], strCase(fmt, args));
}
