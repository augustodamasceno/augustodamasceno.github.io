/*
  Alisti Bits

  Copyright (c) 2026, Augusto Damasceno.
  All rights reserved.

  SPDX-License-Identifier: BSD-2-Clause
*/
/* Bits and bases of whole numbers, with MATLAB's names: bitand, bitor, bitxor and bitshift, and the text of a number
 * in base 2 or 16 (dec2bin, dec2hex) and back (bin2dec, hex2dec). Values are doubles that hold whole numbers from 0
 * to 2^53 - 1, as MATLAB's flintmax - 1. Each is worked on as a BigInt, so no bit is lost on the way.
 * bitshift takes the value as a 64-bit unsigned integer, as MATLAB does for a double: bits pushed past bit 63 are
 * dropped, and the result goes back to the nearest double. The engine checks the values (engine.js bitsCall).
 * Tests: the engine battery, against NumPy's uint64 operators, numpy.binary_repr and numpy.base_repr (oracle.py). */
(function (A) {
  'use strict';
  const MAX = 2 ** 53 - 1;
  const MASK = (1n << 64n) - 1n;
  // A whole number from 0 to 2^53 - 1. -0 counts as 0.
  const whole53 = (x) => Number.isInteger(x) && x >= 0 && x <= MAX;
  const bitand = (x, y) => Number(BigInt(x) & BigInt(y));
  const bitor = (x, y) => Number(BigInt(x) | BigInt(y));
  const bitxor = (x, y) => Number(BigInt(x) ^ BigInt(y));
  // x times 2^k for k > 0, kept to 64 bits; x / 2^-k rounded down for k < 0. k is a whole number.
  // Number() of a BigInt rounds to the nearest double, ties to even, as Python's float(int).
  const bitshift = (x, k) => {
    if (k >= 64 || k <= -64) return 0;
    return Number(k >= 0 ? (BigInt(x) << BigInt(k)) & MASK : BigInt(x) >> BigInt(-k));
  };
  // The digits of x in base 2 or 16, with no leading zeros (0 is '0'). Hex letters are capitals, as MATLAB.
  // The digits of a negative number are its two's complement in 8, 16, 32 or 64 bits.
  const toBase = (x, base, bits = 0) => (x < 0 ? (1n << BigInt(bits)) + BigInt(x) : BigInt(x)).toString(base).toUpperCase();
  // The value of binary or hex digits, or null when the text is not 1 to 64 bits of digits. Spaces are skipped, so
  // the rows of a char matrix padded with spaces work. 0 and 1 only for base 2; 0-9, A-F and a-f for base 16.
  const fromBase = (text, base) => {
    const t = text.replace(/ /g, '');
    const ok = base === 2 ? /^[01]{1,64}$/ : /^[0-9A-Fa-f]{1,16}$/;
    if (!ok.test(t)) return null;
    return Number(BigInt((base === 2 ? '0b' : '0x') + t));
  };

  A.bits = { MAX, whole53, bitand, bitor, bitxor, bitshift, toBase, fromBase };
})(globalThis.Alisti = globalThis.Alisti || {});
