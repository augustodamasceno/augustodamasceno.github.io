/*
  Alisti Engine Tests

  Copyright (c) 2026, Augusto Damasceno.
  All rights reserved.

  SPDX-License-Identifier: BSD-2-Clause
*/

/* Battery for alisti/src/bits.js, and for the checks engine.js makes before it calls them. Output: bits.json. Checked
 * by test_bits.py against NumPy's uint64 operators, numpy.binary_repr, numpy.base_repr and Python's int(text, base). */
const B = Alisti.bits;
// Whole numbers where a bit is easy to lose: the ends of 32 and of 53 bits, and patterns of ones.
const EDGE = [0, 1, 2, 3, 5, 255, 256, 2 ** 31 - 1, 2 ** 31, 2 ** 32 - 1, 2 ** 32, 2 ** 32 + 1, 2 ** 52 - 1, 2 ** 52, 2 ** 52 + 1, 2 ** 53 - 2, 2 ** 53 - 1,
  0x55555555, 0xaaaaaaaa, 0x5555555555555, 0xaaaaaaaaaaaaa, 0xfffff00000, 123456789012345];
// A whole number below 2^53 with a random count of bits, so small and large values come as often.
const whole = () => Math.floor(random() * 2 ** int(1, 53));
for (const fn of ['bitand', 'bitor', 'bitxor']) {
  for (const x of EDGE) for (const y of EDGE) record(fn, [enc(x), enc(y)], enc(B[fn](x, y)));
  for (let n = 0; n < 600; n++) { const x = whole(); const y = whole(); record(fn, [enc(x), enc(y)], enc(B[fn](x, y))); }
}
// bitshift: every shift from -70 to 70 for each edge value, then random pairs. Past 63 bits either way the result is 0.
for (const x of EDGE) for (let k = -70; k <= 70; k++) record('bitshift', [enc(x), enc(k)], enc(B.bitshift(x, k)));
for (let n = 0; n < 600; n++) { const x = whole(); const k = int(-66, 66); record('bitshift', [enc(x), enc(k)], enc(B.bitshift(x, k))); }
for (const k of [64, -64, 1000, -1000, 2 ** 40, -(2 ** 40)]) record('bitshift', [enc(7), enc(k)], enc(B.bitshift(7, k)));
// The digits in base 2 and 16, and back.
for (const base of [2, 16]) {
  for (const x of EDGE) record('toBase', [enc(x), base], B.toBase(x, base));
  for (let n = 0; n < 500; n++) { const x = whole(); record('toBase', [enc(x), base], B.toBase(x, base)); }
}
const digitsOf = (base, n) => Array.from({ length: n }, () => pick((base === 2 ? '01' : '0123456789ABCDEFabcdef').split(''))).join('');
for (const base of [2, 16]) {
  const most = base === 2 ? 64 : 16;
  const texts = ['', ' ', '0', '1', '00', ' 1 0 ', '10 ', '2', 'G', 'g', '-1', '+1', '1.0', '0x1F', '0b11', '1e3', 'ff', 'FF', 'fF', '１', '1\t0', '1\n',
    digitsOf(base, most), digitsOf(base, most + 1), '1'.repeat(most), '1'.repeat(most + 1), '0'.repeat(most + 5), `${' '.repeat(5)}${digitsOf(base, most)}`];
  for (let n = 0; n < 400; n++) texts.push(digitsOf(base, int(1, most)));
  for (let n = 0; n < 60; n++) texts.push(digitsOf(base, int(1, 8)) + pick([' ', '2', 'x', 'G', '.', '-', 'Z', '_']) + digitsOf(base, int(0, 4)));
  for (const t of texts) record('fromBase', [t, base], (() => { const v = B.fromBase(t, base); return v === null ? null : enc(v); })());
}
// whole53: what the engine lets in.
for (const x of [...SPECIAL, ...EDGE, 2 ** 53, 2 ** 53 + 2, 2 ** 64, 0.5, 1.5, -1, -0, 1e308]) record('whole53', enc(x), B.whole53(x));
// Lines of the engine: the values it refuses, the shapes and the classes, as oracle.py bits_call.
const { evaluate } = Alisti.engine;
const LINES = [
  'bitand(12, 10)', 'bitor(12, 10)', 'bitxor(12, 10)', 'bitshift(1, 3)', 'bitshift(16, -2)', 'bitand([1 2 3], 3)', 'bitor([1; 2], [4 8])', 'bitxor([1 2; 3 4], [1 2; 3 4])',
  'bitand(2.5, 1)', 'bitand(1, 2.5)', 'bitand(-1, 1)', 'bitand(1, -1)', 'bitand(NaN, 1)', 'bitand(Inf, 1)', 'bitand(2^53, 1)', 'bitand(2^53 - 1, 2^53 - 1)', 'bitand(-0, 1)',
  'bitor(1, NaN)', 'bitxor(1, Inf)', 'bitor(2^53, 0)', 'bitand([1 2 3], [1 2])', 'bitand([], 1)', 'bitand([], [])', 'bitand(1)', 'bitand(1, 2, 3)', "bitand('a', 1)", 'bitand(true, 1)', 'bitand(1i, 1)',
  'bitshift(1, 0.5)', 'bitshift(1, NaN)', 'bitshift(1, Inf)', 'bitshift(1, 64)', 'bitshift(1, -64)', 'bitshift(1, 63)', 'bitshift(2^53 - 1, 11)', 'bitshift(2^53 - 1, 12)', 'bitshift(-1, 1)', 'bitshift(1.5, 1)', 'bitshift([1 2 4], [1 2 3])', 'bitshift([1 2 4], [1 2])', 'bitshift(1, 1:70)',
  'dec2bin(0)', 'dec2bin(5)', 'dec2bin(5, 8)', 'dec2bin([1 2; 3 4])', 'dec2bin([])', 'dec2bin(2^53 - 1)', 'dec2bin(2^53)', 'dec2bin(-1)', 'dec2bin(1.5)', 'dec2bin(NaN)', 'dec2bin(5, -1)', 'dec2bin(5, 1.5)', 'dec2bin(5, [1 2])', 'dec2bin(5, 1000)', 'dec2bin(5, 1001)', "dec2bin('a')", 'dec2bin(true)',
  'dec2hex(0)', 'dec2hex(255)', 'dec2hex(255, 4)', 'dec2hex([10 11; 12 13])', 'dec2hex(2^53 - 1)', 'dec2hex(2^53)', 'dec2hex(-1)', 'dec2hex(0.5)', 'dec2hex(Inf)',
  "bin2dec('101')", "bin2dec('1 0 1')", "bin2dec('')", "bin2dec(' ')", "bin2dec('102')", "bin2dec(['10'; '11'])", 'bin2dec("11")', 'bin2dec(["1" "10"; "11" "100"])', 'bin2dec(5)', "bin2dec({'1'})", `bin2dec('${'1'.repeat(64)}')`, `bin2dec('${'1'.repeat(65)}')`, `bin2dec('${'1'.repeat(54)}')`,
  "hex2dec('FF')", "hex2dec('ff')", "hex2dec('fF')", "hex2dec('G')", "hex2dec('')", "hex2dec(['0A'; 'ff'])", 'hex2dec("1F")', "hex2dec('FFFFFFFFFFFFFFFF')", "hex2dec('10000000000000000')", "hex2dec('1FFFFFFFFFFFFF')", "hex2dec('20000000000001')", 'hex2dec(255)',
  'x = bitand(uint8(12), uint8(10))', 'class(bitand(12, 10))', 'class(dec2bin(5))', 'size(dec2bin([1 2 3 300]))', 'size(dec2hex([]))', 'bin2dec(dec2bin(123456789))', 'hex2dec(dec2hex(2^53 - 1)) == 2^53 - 1',
];
for (const text of LINES) record('line', text, () => attempt(() => encodeStatement(text, evaluate(text, Alisti.workspace.create()))));
