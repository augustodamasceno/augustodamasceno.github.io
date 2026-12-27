/*
  Alisti Literal

  Copyright (c) 2026, Augusto Damasceno.
  All rights reserved.

  SPDX-License-Identifier: BSD-2-Clause
*/
/* Numbers as text. Reads and writes IEEE 754 doubles, as NumPy float64.
 * Tests: alisti/tests/literal.test.js and test_literal.py. */
(function (A) {
  'use strict';
  // The exponent may be written with d, as in MATLAB: 1d3 is 1e3.
  const NUMBER = /(?:\d+\.?\d*|\.\d+)(?:[eEdD][+-]?\d+)?/y;

  // The number written at text[i], as text, or null. Example: match('2*1.5e3', 2) is '1.5e3'.
  const match = (text, i = 0) => {
    NUMBER.lastIndex = i;
    const m = NUMBER.exec(text);
    return m ? m[0] : null;
  };

  // The double nearest to a number written in decimal. Example: read('0.1') is 0.1.
  const read = (text) => Number(text.replace(/[dD]/, 'e'));

  // The shortest text that reads back as the same double. NaN and infinity use the names of NumPy.
  const format = (x) => {
    if (Number.isNaN(x)) return 'nan';
    if (x === Infinity) return 'inf';
    if (x === -Infinity) return '-inf';
    if (Object.is(x, -0)) return '-0';
    return String(x);
  };

  A.literal = { match, read, format };
})(globalThis.Alisti = globalThis.Alisti || {});
