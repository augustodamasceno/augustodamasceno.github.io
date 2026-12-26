/*
  Alisti Arithmetic

  Copyright (c) 2026, Augusto Damasceno.
  All rights reserved.

  SPDX-License-Identifier: BSD-2-Clause
*/
/* Arithmetic on IEEE 754 doubles, as NumPy float64.
 * Tests: alisti/tests/arithmetic.test.js and test_arithmetic.py. */
(function (A) {
  'use strict';
  const add = (x, y) => x + y;
  const sub = (x, y) => x - y;
  const mul = (x, y) => x * y;
  const div = (x, y) => x / y;
  const neg = (x) => -x;
  const pos = (x) => x;

  // pow as in C (C99/C11 Annex F, pow), which is what x ** y gives on NumPy doubles.
  //
  // Where JavaScript differs: ** gives NaN for 1^NaN, 1^±inf and (-1)^±inf. C and IEEE 754-2019 give 1.
  // The ECMAScript spec keeps NaN on purpose, for compatibility with its first edition (see the NOTE in
  // Number::exponentiate, https://tc39.es/ecma262/#sec-numeric-types-number-exponentiate). So those cases are fixed here.
  //
  // Where numpy.power differs from this, and from NumPy's own x ** y: when the exponent is one number (not an array),
  // numpy.power takes x^0.5 as sqrt(x), x^2 as x*x, x^1 as x, x^0 as 1 and x^-1 as 1/x. For 0.5 the results change:
  //   numpy.power(-inf, 0.5) is nan (sqrt(-inf)); C pow gives +inf. Alisti gives +inf.
  //   numpy.power(-0.0, 0.5) is -0.0 (sqrt(-0)); C pow gives +0. Alisti gives +0.
  // Source: NumPy 2.5.5, DOUBLE_power in numpy/_core/src/umath/loops_umath_fp.dispatch.c.src, the stride_zero branch
  // (https://github.com/numpy/numpy/blob/v2.5.5/numpy/_core/src/umath/loops_umath_fp.dispatch.c.src).
  // C: pow(±0, y) is +0 and pow(-inf, y) is +inf for y > 0 that is not an odd integer (C11 F.10.4.4).
  // test_arithmetic.py checks both cases.
  //
  // Two exponents have an exact rule, written here so that every browser gives the same doubles: x^2 is x * x and
  // x^0.5 is sqrt(x), each rounded once. V8 does both by itself; a C pow does not (glibc 2.41 gives
  // pow(1.9916433181962312, 2) one ULP above x * x). For every other exponent the value is the pow of the browser,
  // which, as sin and log, has no single right answer: test_arithmetic.py compares it with the C pow NumPy calls.
  //
  // One convention is MATLAB's: a NaN on either side gives NaN (NaN^0 and 1^NaN are NaN). C gives 1 for both.
  const pow = (x, y) => {
    if (Number.isNaN(x) || Number.isNaN(y)) return NaN;
    if (x === 1 || y === 0) return 1;
    if (x === -1 && (y === Infinity || y === -Infinity)) return 1;
    if (y === 2) return x * x;
    if (y === 0.5) return x === -Infinity ? Infinity : Math.sqrt(x + 0);
    return x ** y;
  };

  A.arithmetic = { add, sub, mul, div, pow, neg, pos };
})(globalThis.Alisti = globalThis.Alisti || {});
