/*
  Alisti Literal Battery

  Copyright (c) 2026, Augusto Damasceno.
  All rights reserved.

  SPDX-License-Identifier: BSD-2-Clause
*/
/* Battery for alisti/src/literal.js. Output: literal.json. Checked by test_literal.py. */
const { match, read, format } = Alisti.literal;

// match(text, i): the number written at i.
for (const [text, i] of [
  ['2*1.5e3', 2], ['abc', 0], ['.5', 0], ['5.', 0], ['1e', 0], ['1e+', 0], ['1e+5x', 0], ['1.2.3', 0], ['..1', 0],
  ['e5', 0], ['12', 1], ['0x10', 0], ['1_000', 0], ['١٢', 0], ['  7', 2], ['  7', 0], ['', 0], ['3E-07', 0],
  ['1.5e3.5', 0], ['00012.500', 0], ['9'.repeat(400), 0], ['1e99999', 0], ['2.e5', 0], ['+5', 0], ['-5', 1],
  // d and D write the exponent too, as in MATLAB: 1d3 is 1e3.
  ['1d3', 0], ['1D3', 0], ['1.5d-2', 0], ['.5d+1', 0], ['1d', 0], ['1d+', 0], ['1d3d4', 0], ['2*1d3', 2], ['d3', 0], ['1e3d4', 0],
]) record('match', [text, i], match(text, i));
for (let n = 0; n < 300; n++) {
  const text = Array.from({ length: int(1, 10) }, () => pick(['1', '2', '0', '9', '.', 'e', 'E', 'd', 'D', '+', '-', 'x', ' '])).join('');
  const i = int(0, text.length);
  record('match', [text, i], match(text, i));
}

// read(text): the nearest double.
for (const text of [
  '0', '0.0', '1', '0.1', '0.2', '0.3', '.5', '5.', '1e308', '1.7976931348623157e308', '1.7976931348623158e308',
  '1.7976931348623159e308', '1e309', '2.2250738585072014e-308', '2.2250738585072011e-308', '4.9e-324', '5e-324',
  '2.4703282292062327e-324', '2.4703282292062328e-324', '2e-324', '1e-400', '9007199254740992', '9007199254740993',
  '9007199254740994', '9007199254740995', '123456789012345678901234567890', '0.30000000000000004',
  '3.141592653589793238462643383279', '2.718281828459045235360287', '1E5', '1e+5', '1e-5', '000123', '0.000001',
  '1e-7', '1e21', '1e22', '1e23', '8.98846567431158e307', '6.02214076e23', '6.62607015e-34', '1.602176634e-19',
  '299792458', '9.80665', '0.1e1', '100e-2', `0.${'0'.repeat(30)}1`, '1'.repeat(25), '4503599627370496.5',
  '4503599627370497.5', '2.2250738585072012e-308', '1.00000000000000011102230246251565404236316680908203125',
  '1.00000000000000011102230246251565404236316680908203124', '1.00000000000000011102230246251565404236316680908203126',
  '1d3', '1D3', '1.5d-2', '.5d+1', '5.d1', '1d308', '1d309', '4.9d-324', '2.4703282292062328D-324', '9007199254740993d0',
]) record('read', text, enc(read(text)));
for (let n = 0; n < 1500; n++) {
  const text = decimal();
  record('read', text, enc(read(text)));
}

// format(x): the shortest text. Input as the 64 bits, so the battery does not use format to write it.
for (const x of [...SPECIAL, 1e21, 1e-7, 1e-6, 1e20, 123456789012345680000, 0.000001234, 1.5, 100, 1234.5678, 2 ** 63, 2 ** -1074, 0.1 + 0.2]) {
  record('format', bits(x), format(x));
}
for (let n = 0; n < 1500; n++) {
  const x = n % 3 ? anyDouble() : read(decimal()) * pick([1, -1]);
  record('format', bits(x), format(x));
}
