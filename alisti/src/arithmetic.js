/* Alisti, arithmetic on IEEE 754 doubles, as NumPy float64. BSD-2-Clause.
 * Tests: alisti/tests/arithmetic.test.js and test_arithmetic.py. */
(function (A) {
  'use strict';
  const add = (x, y) => x + y;
  const sub = (x, y) => x - y;
  const mul = (x, y) => x * y;
  const div = (x, y) => x / y;
  const neg = (x) => -x;
  const pos = (x) => x;

  // C99 pow, as numpy.power. JavaScript gives NaN for 1^y with y NaN or infinite and for (-1)^±inf. C99 gives 1.
  const pow = (x, y) => {
    if (x === 1 || y === 0) return 1;
    if (x === -1 && (y === Infinity || y === -Infinity)) return 1;
    return x ** y;
  };

  A.arithmetic = { add, sub, mul, div, pow, neg, pos };
})(globalThis.Alisti = globalThis.Alisti || {});
