/*
  Alisti Functions

  Copyright (c) 2026, Augusto Damasceno.
  All rights reserved.

  SPDX-License-Identifier: BSD-2-Clause
*/
/* Math functions and constants, as NumPy float64.
 * Tests: alisti/tests/functions.test.js and test_functions.py.
 * Angles are in radians. Each function has the name used in C and JavaScript. Its NumPy name is in test_functions.py.
 *
 * Why results can differ from NumPy in the last bit:
 * IEEE 754 fixes the result of + - * / and sqrt: the exact value, rounded once. It does not fix sin, log, tanh, cbrt
 * and the other transcendental functions. Each math library rounds them its own way, usually within 1 ULP.
 * - JavaScript: the spec lets each engine choose ("implementation-approximated", https://tc39.es/ecma262/#sec-math.sin).
 *   Chrome's V8 takes them from LLVM's libc (src/base/ieee754.cc, https://github.com/v8/v8/blob/main/src/base/ieee754.cc).
 * - NumPy on Linux x86-64: the C library (glibc), except where it has its own SIMD code, as for tanh.
 * Measured in test_functions.py: 23 of the 26 functions give the same double as NumPy in every case.
 * The three that differ are explained where they are defined: round, hypot (fixed here), tanh and cbrt (left as is). */
(function (A) {
  'use strict';

  // Rounds half to even, as numpy.round: round(0.5) is 0 and round(2.5) is 2.
  // Math.round breaks ties toward +inf: Math.round(2.5) is 3 and Math.round(-2.5) is -2
  // (https://tc39.es/ecma262/#sec-math.round). numpy.round rounds "to the nearest even value"
  // (https://numpy.org/doc/stable/reference/generated/numpy.round.html). So it is written here.
  const round = (x) => {
    if (!Number.isFinite(x) || Math.abs(x) >= 2 ** 52) return x;
    let r = Math.round(x);
    if (r - x === 0.5 && r % 2 !== 0) r -= 1;
    return r === 0 && (x < 0 || Object.is(x, -0)) ? -0 : r;
  };

  // Splits a double in two halves of 26 bits, so their products are exact (Dekker).
  const split = (a) => {
    const c = 134217729 * a;
    const hi = c - (c - a);
    return [hi, a - hi];
  };
  // a * b as p + e, with p the rounded product and e its exact error.
  const twoProduct = (a, b) => {
    const p = a * b;
    const [ah, al] = split(a);
    const [bh, bl] = split(b);
    return [p, ((ah * bh - p) + ah * bl + al * bh) + al * bl];
  };

  // sqrt(x² + y²), rounded correctly in every case of the battery, as NumPy.
  //
  // Math.hypot is 1 ULP off in 39 of 741 cases. V8 scales by the largest value, then sums the squares and takes sqrt,
  // each step rounded on its own (MathHypot in src/builtins/math.tq, https://github.com/v8/v8/blob/main/src/builtins/math.tq).
  // numpy.hypot calls the C hypot. glibc 2.41 lists its maximum error as 1 ULP on x86-64
  // (sysdeps/x86_64/fpu/libm-test-ulps), and it gave the exact value in every case here.
  //
  // This is the "corrected" hypot of C. F. Borges, "An Improved Algorithm for hypot(a,b)", arXiv:1904.09481 (2019),
  // https://arxiv.org/abs/1904.09481. It finds the error of h² against x² + y² and moves h by error / 2h. The paper
  // takes the exact products from a fused multiply-add. JavaScript has none, so twoProduct (Dekker) gives them.
  // test_functions.py checks every value against sqrt(x² + y²) computed with 100 digits.
  const hypot = (x, y) => {
    if (x === Infinity || x === -Infinity || y === Infinity || y === -Infinity) return Infinity;
    if (Number.isNaN(x) || Number.isNaN(y)) return NaN;
    x = Math.abs(x);
    y = Math.abs(y);
    if (x < y) [x, y] = [y, x];
    if (y === 0) return x;
    if (y < x * 2 ** -60) return x;
    // Scales so the squares neither overflow nor fall into subnormals.
    let scale = 1;
    if (x > 2 ** 500) { scale = 2 ** 600; x *= 2 ** -600; y *= 2 ** -600; }
    else if (y < 2 ** -450) { scale = 2 ** -600; x *= 2 ** 600; y *= 2 ** 600; }
    let h = Math.sqrt(x * x + y * y);
    const [hh, he] = twoProduct(h, h);
    const [xx, xe] = twoProduct(x, x);
    const [yy, ye] = twoProduct(y, y);
    const delta = ((xx - hh) + yy) + ((xe - he) + ye);
    h += delta / (2 * h);
    return h * scale;
  };

  const functions = {
    sin: (x) => Math.sin(x),
    cos: (x) => Math.cos(x),
    tan: (x) => Math.tan(x),
    asin: (x) => Math.asin(x),
    acos: (x) => Math.acos(x),
    atan: (x) => Math.atan(x),
    sinh: (x) => Math.sinh(x),
    cosh: (x) => Math.cosh(x),
    // tanh is up to 1 ULP from numpy.tanh in 47 of 321 cases. Here NumPy is the one farther from the exact value.
    // NumPy 2.5.5 has its own SIMD tanh, converted from Intel's SVML, used on x86-64 with AVX2 and FMA
    // (simd_tanh_f64 in numpy/_core/src/umath/loops_hyperbolic.dispatch.cpp.src,
    // https://github.com/numpy/numpy/blob/v2.5.5/numpy/_core/src/umath/loops_hyperbolic.dispatch.cpp.src).
    // Math.tanh gave the same double as glibc's tanh in all 321 cases.
    // Against the exact value: Math.tanh is off in 9 cases, numpy.tanh in 42. So Math.tanh stays.
    tanh: (x) => Math.tanh(x),
    asinh: (x) => Math.asinh(x),
    acosh: (x) => Math.acosh(x),
    atanh: (x) => Math.atanh(x),
    exp: (x) => Math.exp(x),
    expm1: (x) => Math.expm1(x),
    log: (x) => Math.log(x),
    log10: (x) => Math.log10(x),
    log2: (x) => Math.log2(x),
    log1p: (x) => Math.log1p(x),
    sqrt: (x) => Math.sqrt(x),
    // cbrt is up to 2 ULP from numpy.cbrt in 142 of 321 cases, and NumPy is the one that is off.
    // numpy.cbrt calls the C cbrt ("#define npy_cbrt cbrt" in numpy/_core/include/numpy/npy_math.h). glibc 2.41 lists
    // its maximum error as 4 ULP on x86-64 (sysdeps/x86_64/fpu/libm-test-ulps,
    // https://github.com/bminor/glibc/blob/glibc-2.41/sysdeps/x86_64/fpu/libm-test-ulps).
    // Example: cbrt(-421875000) is exactly -750. numpy.cbrt gives -750.0000000000002. Math.cbrt gives -750.
    // Math.cbrt gave the exact value, rounded once, in all 321 cases. So Math.cbrt stays.
    cbrt: (x) => Math.cbrt(x),
    abs: (x) => Math.abs(x),
    floor: (x) => Math.floor(x),
    ceil: (x) => Math.ceil(x),
    round,
    atan2: (y, x) => Math.atan2(y, x),
    hypot,
  };

  const constants = { pi: Math.PI, e: Math.E, inf: Infinity, nan: NaN };

  // How many values a function takes: sin takes 1, atan2 takes 2.
  const arity = (name) => functions[name].length;

  A.functions = { functions, constants, arity };
})(globalThis.Alisti = globalThis.Alisti || {});
