/*
  Alisti Functions

  Copyright (c) 2026, Augusto Damasceno.
  All rights reserved.

  SPDX-License-Identifier: BSD-2-Clause
*/
/* Math functions and constants, as NumPy float64.
 * Tests: alisti/tests/functions.test.js and test_functions.py.
 * Names and call forms are MATLAB's: round(x, n), nthroot(x, n), atan2(y, x), mod, rem, fix, gcd, lcm, Inf and NaN. Values are NumPy's.
 * Conventions are MATLAB's: round(2.5) is 3 (numpy.round gives 2), atan2(0, -0) is 0 and hypot(Inf, NaN) is NaN.
 * Angles are in radians. NumPy names: test_functions.py.
 *
 * Why results can differ from NumPy in the last bit:
 * IEEE 754 fixes the result of + - * / and sqrt: the exact value, rounded once. It does not fix sin, log, tanh
 * and the other transcendental functions. Each math library rounds them its own way, usually within 1 ULP.
 * - JavaScript: the spec lets each engine choose ("implementation-approximated", https://tc39.es/ecma262/#sec-math.sin).
 *   Chrome's V8 takes them from LLVM's libc (src/base/ieee754.cc, https://github.com/v8/v8/blob/main/src/base/ieee754.cc).
 * - NumPy on Linux x86-64: the C library (glibc), except where it has its own SIMD code, as for tanh.
 * Measured in test_functions.py: every function but tanh gives the same double as NumPy in every case.
 * Where Alisti had to be written by hand (round, nthroot, and hypot in complex.js) and where it differs (tanh), the comment says why.
 * alisti/AUDIT.md lists every case that differs from NumPy, against the exact value. */
(function (A) {
  'use strict';

  // The nearest whole number, and a tie goes away from 0, as MATLAB's round: round(0.5) is 1, round(2.5) is 3 and
  // round(-2.5) is -3. This is a convention, so it is MATLAB's: numpy.round sends a tie to the even neighbour (2, 2
  // and -2). Math.round breaks ties toward +inf: Math.round(2.5) is 3 and Math.round(-2.5) is -2
  // (https://tc39.es/ecma262/#sec-math.round). So it rounds |x|, where both rules agree, and the sign comes back
  // after: a negative x that rounds to 0 gives -0. Every value that is not a tie is the same double as numpy.round.
  const rint = (x) => {
    if (!Number.isFinite(x) || Math.abs(x) >= 2 ** 52) return x;
    const r = Math.round(Math.abs(x));
    return x < 0 || Object.is(x, -0) ? -r : r;
  };

  // 10^n as NumPy builds it: a table up to 1e8, then 1e9 times 10, once per step. Inexact past 1e22, as there.
  const powerOfTen = (n) => {
    if (n < 9) return [1e0, 1e1, 1e2, 1e3, 1e4, 1e5, 1e6, 1e7, 1e8][n];
    let r = 1e9;
    for (let k = 9; k < n && r !== Infinity; k++) r *= 10;
    return r;
  };
  // round(x, n): n digits after the point, or before it when n is negative. round(2.567, 2) is 2.57, round(1234, -2) is
  // 1200. The steps are those of numpy.round(x, decimals): x * 10^n, rounded, / 10^n (x / 10^-n and * 10^-n when
  // n < 0), with the tie rule above in place of NumPy's. Source: PyArray_Round and power_of_ten in
  // numpy/_core/src/multiarray/calculation.c
  // (https://github.com/numpy/numpy/blob/v2.5.5/numpy/_core/src/multiarray/calculation.c). So round(2.675, 2) is 2.68,
  // because 2.675 * 100 is 267.5 in doubles, and round(0.125, 2) is 0.13. n must be a whole number that fits a C int.
  const round = (x, n = 0) => {
    if (n === 0) return rint(x);
    if (n > 0) { const f = powerOfTen(n); return rint(x * f) / f; }
    const f = powerOfTen(-n);
    return rint(x / f) * f;
  };

  // x = m * 2^e with 1 <= m < 2, for x > 0 finite, subnormals too. Exact.
  const bitsView = new DataView(new ArrayBuffer(8));
  const frexp = (x) => {
    let shift = 0;
    if (x < 2 ** -1022) { x *= 2 ** 64; shift = 64; }
    bitsView.setFloat64(0, x);
    const hi = bitsView.getUint32(0);
    bitsView.setUint32(0, (hi & 0x800fffff) | (1023 << 20));
    return [bitsView.getFloat64(0), ((hi >>> 20) & 0x7ff) - 1023 - shift];
  };
  // Double-double numbers [hi, lo] with an exponent: (hi + lo) * 2^e, 1 <= hi < 2.
  const twoSum = (a, b) => {
    const s = a + b;
    const v = s - a;
    return [s, (a - (s - v)) + (b - v)];
  };
  const ddMul = ([ah, al, ae], [bh, bl, be]) => {
    const [p, pe] = twoProduct(ah, bh);
    let [h, l] = twoSum(p, pe + (ah * bl + al * bh));
    let e = ae + be;
    if (h >= 2) { h /= 2; l /= 2; e += 1; }
    return [h, l, e];
  };
  // b^k for a whole k >= 1, with about 100 bits, by squaring. b is [m, 0, e].
  const ddPow = (b, k) => {
    let r = [1, 0, 0];
    for (; k > 0; k = Math.floor(k / 2)) {
      if (k % 2) r = ddMul(r, b);
      if (k > 1) b = ddMul(b, b);
    }
    return r;
  };

  // |x|^(s/k) for x finite and nonzero, k a whole number >= 2, s = 1 or -1. Rounded correctly but for values
  // within about 2^-30 ULP of a tie: test_functions.py checks every case against the exact value.
  //
  // Start from y = |x|^(s/k) by Math.pow, a few ULP off. Then one Newton step on y^k = |x| (or y^k * |x| = 1),
  // with y^k worked out in double-double (about 100 bits) and an exponent of its own, so it never overflows:
  // with r = y^k / |x| - 1 (or y^k * |x| - 1), the exact root is y * (1 + r)^(-1/k), about y - y * r / k.
  // The error left is about r^2 / k, below 2^-70 for k up to 2^30. MATLAB's nthroot takes the same step in plain
  // doubles (nthroot.m), which leaves it up to 1 ULP off. Past k = 2^30, |x|^(1/k) = 1 + expm1(ln|x| / k) is as close.
  const root = (x, k, s) => {
    const a = Math.abs(x);
    if (k > 2 ** 30) return 1 + Math.expm1(s * Math.log(a) / k);
    const y = Math.pow(a, s / k);
    const [m, e] = frexp(y);
    const [ph, pl, pe] = ddPow([m, 0, e], k);
    const [am, ae] = frexp(a);
    let hi, lo, d;
    if (s > 0) {
      // (ph + pl) / am
      hi = ph / am;
      const [p, err] = twoProduct(hi, am);
      lo = (((ph - p) - err) + pl) / am;
      d = pe - ae;
    } else {
      const [p, err] = twoProduct(ph, am);
      hi = p;
      lo = err + pl * am;
      d = pe + ae;
    }
    if (Math.abs(d) > 2) return y;
    const scale = 2 ** d;
    const r = (hi * scale - 1) + lo * scale;
    return y - y * (r / k);
  };

  // nthroot(x, n): the real n-th root, as MATLAB's nthroot. nthroot(-27, 3) is -3, where (-27)^(1/3) is NaN.
  // NumPy has no nthroot, so it is checked against the exact value: test_functions.py takes it from mpmath, with
  // 400 bits. For a whole n it is rounded correctly. numpy.cbrt, its nearest match, is up to 2 ULP off.
  // MATLAB gives an error for x < 0 when n is not an odd whole number. Alisti gives NaN, as NumPy's sqrt(-1).
  // At 0 and inf the result is that of C pow(x, 1/n) (C11 F.10.4.4), and an odd n keeps the sign: nthroot(-0, 3) is -0.
  //
  // For n not whole, MATLAB takes x^(1/n) by pow, then a Newton step. That step divides the error of pow by n, so
  // for |n| < 1 it grows: 5 ULP for nthroot(10, 0.1). Here 1/n is split in two doubles, q + lo, with lo found exactly
  // (twoProduct), and x^(1/n) = x^q * x^lo = pow(x, q) * (1 + lo * ln x). What is left is the error of pow.
  const nthroot = (x, n) => {
    if (Number.isNaN(x) || Number.isNaN(n)) return NaN;
    const whole = Number.isInteger(n);
    const odd = whole && n % 2 !== 0;
    if (x < 0 && !odd) return NaN;
    if (n === 0 || !whole) {
      const q = 1 / n;
      const y = A.arithmetic.pow(x, q);
      if (n === 0 || !Number.isFinite(n) || x === 1 || y === 0 || !Number.isFinite(y)) return y;
      const [p, err] = twoProduct(q, n);
      const lo = ((1 - p) - err) / n;
      return y + y * (lo * Math.log(x));
    }
    const sign = odd && (x < 0 || Object.is(x, -0)) ? -1 : 1;
    const k = Math.abs(n);
    if (x === 0) return n > 0 ? sign * 0 : sign * Infinity;
    if (!Number.isFinite(x)) return n > 0 ? sign * Infinity : sign * 0;
    if (k === 1) return n > 0 ? x : 1 / x;
    if (k === 2 && n > 0) return Math.sqrt(x);
    return sign * root(x, k, Math.sign(n));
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

  // hypot is in complex.js: it follows glibc step by step, so it lives in the file under glibc's license.
  // A NaN on either side gives NaN, as MATLAB: C's hypot gives inf for an infinite value beside a NaN.
  const hypot = (x, y) => (Number.isNaN(x) || Number.isNaN(y) ? NaN : A.complex.hypot(x, y));

  // mod(x, y): the remainder with the sign of y, as numpy.mod (npy_remainder in npy_math_internal.h.src): fmod, which
  // is exact (JavaScript's % is C's fmod), then moved by y when the signs differ, and a zero takes the sign of y.
  // mod(x, 0) is x, as MATLAB defines it; NumPy gives NaN there, with a warning.
  const modNp = (x, y) => {
    if (y === 0) return x;
    let m = x % y;
    if (m !== 0) {
      if ((y < 0) !== (m < 0)) m += y;
    } else {
      m = y < 0 ? -0 : 0;
    }
    return m;
  };
  // MATLAB's rule for mod and rem when y is not whole: a quotient x / y within one unit in the last place of a whole
  // number counts as that number, and the remainder is 0. So mod(0.3, 0.1) is 0, where the exact remainder of the
  // two doubles is 0.09999999999999998. Found by typing 455 pairs in MATLAB R2026b (tests/matlab_values.json).
  // one is the unit: 2^-52 for a double and 2^-23 for a single, whose quotient is rounded to single first.
  const whole = (x, y, one = 2 ** -52, cut = (v) => v) => {
    if (Number.isInteger(y) || !Number.isFinite(x) || !Number.isFinite(y)) return false;
    const q = cut(x / y);
    return Math.abs(q - Math.round(q)) <= one * Math.abs(q);
  };
  const mod = (x, y) => (whole(x, y) ? (y < 0 ? -0 : 0) : modNp(x, y));
  // rem(x, y): C's fmod, with the sign of x. The same rule gives a zero with the sign of x.
  const rem = (x, y) => (whole(x, y) ? (x < 0 || Object.is(x, -0) ? -0 : 0) : x % y);
  // sign as numpy.sign: 1, -1, 0 for both zeros, NaN for NaN.
  const sign = (x) => (x > 0 ? 1 : x < 0 ? -1 : x === 0 ? 0 : x);
  // gcd and lcm of whole numbers, by Euclid on doubles: each % is exact, so the result is exact. lcm is
  // |x| / gcd * |y|, rounded once, as numpy.lcm on integers converted to a double.
  const gcd = (x, y) => {
    let a = Math.abs(x);
    let b = Math.abs(y);
    while (b) [a, b] = [b, a % b];
    return a;
  };
  const lcm = (x, y) => (x === 0 || y === 0 ? 0 : (Math.abs(x) / gcd(x, y)) * Math.abs(y));

  // sin, cos and tan of an angle in degrees, as MATLAB. The angle is first brought to 0 to 45, with no error, so the result is
  // exact at every multiple of 30 or 45 where the value is 0, 0.5, 1 or Inf.
  const RAD = Math.PI / 180;
  // a degrees as radians p + e: the product with pi / 180 in two doubles, so its error does not reach the result.
  const radians = (a) => {
    const [p, e] = twoProduct(a, RAD);
    return [p, e + a * 2.9486522708701687e-19];
  };
  const sinOf = (a) => { const [p, e] = radians(a); return Math.sin(p) + e * Math.cos(p); };
  const cosOf = (a) => { const [p, e] = radians(a); return Math.cos(p) - e * Math.sin(p); };
  const tanOf = (a) => { const [p, e] = radians(a); const t = Math.tan(p); return t + e * (1 + t * t); };
  const small = (a) => (a === 30 ? 0.5 : a <= 45 ? sinOf(a) : cosOf(90 - a)); // the sine, 0 <= a <= 90
  const sind = (x) => {
    if (x === 0) return x;
    let a = Math.abs(x) % 360;
    let s = Math.sign(x);
    if (a >= 180) { a -= 180; s = -s; }
    if (a > 90) a = 180 - a;
    return a === 0 ? 0 : s * small(a);
  };
  const cosd = (x) => {
    let a = Math.abs(x) % 360;
    if (a > 180) a = 360 - a;
    const s = a > 90 ? -1 : 1;
    if (a > 90) a = 180 - a;
    if (a === 90) return 0;
    return s * (a < 45 ? cosOf(a) : small(90 - a));
  };
  const tand = (x) => {
    if (x === 0) return x;
    let a = Math.abs(x) % 180;
    let s = Math.sign(x);
    // tand is sind / cosd, so at 270 it is -Inf and at 90 Inf.
    if (a === 90) return (s * (Math.abs(x) % 360 === 90 ? 1 : -1)) / 0;
    if (a > 90) { a = 180 - a; s = -s; }
    if (a === 0) return 0;
    if (a === 45) return s;
    return s * (a < 45 ? tanOf(a) : 1 / tanOf(90 - a));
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
    // tanh is Alisti's own (special.js). Math.tanh, which gives glibc's doubles, is 2 ULP from the exact value in
    // 1 case in 200. NumPy 2.5.5 has its own SIMD tanh, converted from Intel's SVML, used on x86-64 with AVX2 and FMA
    // (simd_tanh_f64 in numpy/_core/src/umath/loops_hyperbolic.dispatch.cpp.src,
    // https://github.com/numpy/numpy/blob/v2.5.5/numpy/_core/src/umath/loops_hyperbolic.dispatch.cpp.src).
    // Both are within 1 ULP of the exact value, so they may be 2 ULP from each other: test_functions.py checks both.
    tanh: (x) => A.special.tanh(x),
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
    nthroot,
    abs: (x) => Math.abs(x),
    floor: (x) => Math.floor(x),
    ceil: (x) => Math.ceil(x),
    round,
    // Two zeros of any sign give 0, as MATLAB: C's atan2 gives pi or -pi when x is -0, and -0 for a -0 y.
    atan2: (y, x) => (y === 0 && x === 0 ? 0 : Math.atan2(y, x)),
    hypot,
    mod,
    // rem(x, y): the remainder with the sign of x, C's fmod, as numpy.fmod. rem(x, 0) is NaN, as MATLAB.
    rem,
    sign,
    // fix rounds toward 0, as numpy.trunc (numpy.fix gives the same values).
    fix: (x) => Math.trunc(x),
    gcd,
    lcm,
    sind,
    cosd,
    tand,
    // As numpy.deg2rad and numpy.rad2deg.
    deg2rad: (x) => x * RAD,
    rad2deg: (x) => x * (180 / Math.PI),
  };

  // As in MATLAB: no e (it is exp(1)), and Inf and NaN in both spellings.
  const constants = { pi: Math.PI, Inf: Infinity, inf: Infinity, NaN: NaN, nan: NaN };

  // How many values a function takes, as [fewest, most]: sin takes [1, 1], round [1, 2], atan2 [2, 2].
  const ARITY = { round: [1, 2], atan2: [2, 2], hypot: [2, 2], nthroot: [2, 2], mod: [2, 2], rem: [2, 2], gcd: [2, 2],
    lcm: [2, 2] };
  const arity = (name) => ARITY[name] || [1, 1];

  // Values that must be whole numbers: the n of round(x, n), a C int in NumPy. Returns the index of the first bad one, or -1.
  const INT = { round: [1] };
  const checkArgs = (name, args) => (INT[name] || []).find((i) => i < args.length
    && !(Number.isInteger(args[i]) && Math.abs(args[i]) <= 2147483647)) ?? -1;

  A.functions = { functions, constants, arity, checkArgs, dd: { frexp, twoSum, twoProduct, ddMul }, remainders: { whole, modNp } };
})(globalThis.Alisti = globalThis.Alisti || {});
