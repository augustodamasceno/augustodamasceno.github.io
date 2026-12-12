/*
  Alisti Vectors

  Copyright (c) 2026, Augusto Damasceno.
  All rights reserved.

  SPDX-License-Identifier: BSD-2-Clause
*/
/* Vectors: rows of float64 values, as 1-D NumPy arrays. A value in Alisti is a number or a Float64Array.
 * A vector of one value is that number, as in MATLAB, where [5] is 5. The empty vector [] has no values.
 * Tests: alisti/tests/vectors.test.js and test_vectors.py. */
(function (A) {
  'use strict';
  // Most values one vector may hold: 8 MB of memory.
  const MAX = 1000000;

  const isVec = (v) => v instanceof Float64Array;
  const len = (v) => (isVec(v) ? v.length : 1);
  // A vector of one value becomes that number.
  const tidy = (v) => (isVec(v) && v.length === 1 ? v[0] : v);

  // [a b c]: the values one after the other, as numpy.concatenate. null if there would be more than MAX.
  const concat = (values) => {
    let n = 0;
    for (const v of values) n += len(v);
    if (n > MAX) return null;
    const out = new Float64Array(n);
    let i = 0;
    for (const v of values) {
      if (isVec(v)) out.set(v, i);
      else out[i] = v;
      i += len(v);
    }
    return tidy(out);
  };

  // f on each value, as a NumPy ufunc on an array.
  const map1 = (f, v) => (isVec(v) ? v.map((x) => f(x)) : f(v));
  // f on each pair of values. A number goes with every value of a vector (NumPy broadcasting).
  // Two vectors must have the same length: null if they do not.
  const map2 = (f, a, b) => {
    if (!isVec(a) && !isVec(b)) return f(a, b);
    if (isVec(a) && isVec(b) && a.length !== b.length) return null;
    const n = isVec(a) ? a.length : b.length;
    const out = new Float64Array(n);
    for (let i = 0; i < n; i++) out[i] = f(isVec(a) ? a[i] : a, isVec(b) ? b[i] : b);
    return out;
  };

  // linspace(a, b, n): n values from a to b, evenly spaced. MATLAB's default n is 100.
  // Same steps as numpy.linspace (numpy/_core/function_base.py, v2.5.5): step = (b - a) / (n - 1), the value
  // i is i * step + a, and the last one is b itself. When step is 0 (subnormal ranges), it is i / (n - 1) * (b - a).
  // n = 1 gives a, as NumPy. MATLAB gives b there: Alisti follows NumPy.
  const linspace = (a, b, n = 100) => {
    const y = new Float64Array(n);
    const div = n - 1;
    const delta = b - a;
    if (div > 0) {
      const step = delta / div;
      for (let i = 0; i < n; i++) y[i] = step === 0 ? (i / div) * delta : i * step;
    } else {
      for (let i = 0; i < n; i++) y[i] = i * delta;
    }
    for (let i = 0; i < n; i++) y[i] += a;
    if (n > 1) y[n - 1] = b;
    return tidy(y);
  };

  A.vectors = { MAX, isVec, len, tidy, concat, map1, map2, linspace };
})(globalThis.Alisti = globalThis.Alisti || {});
