/*
  Alisti Complex

  Copyright (c) 2026, Augusto Damasceno.
  All rights reserved.

  Parts follow the GNU C Library step by step:
  Copyright (C) Free Software Foundation, Inc., and the GNU C Library contributors.

  SPDX-License-Identifier: LGPL-2.1-or-later
*/
/* This file is under the GNU Lesser General Public License, version 2.1 or later, as the GNU C Library it follows
 * (alisti/LICENSE.LGPL-2.1). The rest of Alisti is BSD-2-Clause. It holds every function that takes glibc's steps:
 * the complex functions and hypot.
 *
 * Complex numbers, as NumPy complex128: a pair of doubles, the real part and the imaginary part. Needs functions.js.
 * Tests: alisti/tests/complex.test.js and test_complex.py.
 *
 * Each function takes the parts of its values and gives [re, im]. The steps are NumPy's, so the results are its
 * results, bit for bit:
 * - + - * / follow NumPy's array loops (numpy/_core/src/umath/loops_arithm_fp.dispatch.c.src, v2.5.5): x * y is
 *   fma(a, c, -(b*d)) + fma(a, d, b*c)i, with fused multiply-adds, as on x86-64 with AVX2 and on ARM64; x / y is
 *   Smith's method. NumPy's scalar operator (x * y on two numpy.complex128) rounds each product on its own instead.
 *   JavaScript has no fused multiply-add: fma() below gives the same double in software.
 * - x ^ y is npy_cpow (numpy/_core/src/npymath/npy_math_complex.c.src): a whole exponent below 100 by repeated
 *   products, each rounded on its own (mulPlain), any other by exp(y * log(x)).
 * - sqrt, exp, log, sin, cos, tan, sinh, cosh and tanh are the C library's csqrt, cexp... which NumPy calls. These
 *   are glibc's steps (math/s_csqrt_template.c and the others, glibc 2.41), with the same real functions under
 *   them. JavaScript's Math.sin, Math.exp... gave the same doubles as glibc in test_functions.py.
 * - abs is NumPy's own: max * sqrt(1 + (min / max)²), with 1 + q² in one fused multiply-add, as its SIMD loop
 *   (numpy/_core/src/umath/loops_unary_complex.dispatch.c.src) runs on x86-64 with AVX2 and on ARM64. JavaScript has
 *   no fused multiply-add, so fma() below gives the same double in software. angle is atan2, as numpy.angle.
 * - asin, acos, atan, asinh, acosh and atanh are glibc's casin, cacos, catan, casinh, cacosh and catanh
 *   (math/s_casinh_template.c, k_casinh_template.c and the others, glibc 2.41), which NumPy calls.
 * - expm1 is NumPy's own (numpy/_core/src/umath/funcs.inc.src, nc_expm1). log1p takes the real part from
 *   |1 + z|^2 - 1, summed with no rounding, where NumPy's log(|1 + z|) loses the digits of a small z. */
(function (A) {
  'use strict';
  const MAX = Number.MAX_VALUE;
  const MIN = 2.2250738585072014e-308; // the smallest normal double
  const EPS = Number.EPSILON;
  const LN2 = Math.LN2;
  // log10(e) and log2(e) as NumPy's NPY_LOG10E and NPY_LOG2E.
  const LOG10E = 0.434294481903251827651128918916605082;
  const LOG2E = 1.442695040888963407359924681001892137;
  const finite = Number.isFinite;
  const nan = Number.isNaN;
  const isInf = (x) => x === Infinity || x === -Infinity;
  const neg = (x) => x < 0 || Object.is(x, -0);
  const copysign = (x, y) => (neg(y) ? -Math.abs(x) : Math.abs(x));
  // x * 2^n, exact unless it falls into subnormals, as C scalbn.
  const scalbn = (x, n) => {
    while (n > 1000) { x *= 2 ** 1000; n -= 1000; }
    while (n < -1000) { x *= 2 ** -1000; n += 1000; }
    return x * 2 ** n;
  };
  // sqrt(x² + y²), as numpy.hypot, which calls the C library's hypot: glibc's steps, so the double is NumPy's.
  //
  // Math.hypot is 1 ULP off in 39 of 741 cases. V8 scales by the largest value, then sums the squares and takes sqrt,
  // each step rounded on its own (MathHypot in src/builtins/math.tq, https://github.com/v8/v8/blob/main/src/builtins/math.tq).
  // glibc 2.41 (sysdeps/ieee754/dbl-64/e_hypot.c) takes sqrt(x² + y²), then moves it by the correction of
  // C. F. Borges, "An Improved Algorithm for hypot(a,b)", arXiv:1904.09481 (2019), https://arxiv.org/abs/1904.09481.
  // On x86-64 it is built without fused multiply-adds, so this is that branch. glibc lists its error as below 0.8 ULP:
  // it is not always the double nearest the exact value. AUDIT.md counts where it is not.
  const kernel = (ax, ay) => {
    let h = Math.sqrt(ax * ax + ay * ay);
    let t1;
    let t2;
    if (h <= 2 * ay) {
      const delta = h - ay;
      t1 = ax * (2 * delta - ax);
      t2 = (delta - 2 * (ax - ay)) * delta;
    } else {
      const delta = h - ax;
      t1 = 2 * delta * (ax - 2 * ay);
      t2 = (4 * delta - ay) * ay + delta * delta;
    }
    h -= (t1 + t2) / (2 * h);
    return h;
  };
  const SCALE = 2 ** -600;
  const hypot = (x, y) => {
    if (!Number.isFinite(x) || !Number.isFinite(y)) {
      if (x === Infinity || x === -Infinity || y === Infinity || y === -Infinity) return Infinity;
      return NaN;
    }
    x = Math.abs(x);
    y = Math.abs(y);
    const ax = x < y ? y : x;
    const ay = x < y ? x : y;
    // Past 2^511 the squares would overflow, and below 2^-511 they would fall into subnormals: scale first.
    if (ax > 2 ** 511) {
      if (ay <= ax * 2 ** -54) return ax + ay;
      return kernel(ax * SCALE, ay * SCALE) / SCALE;
    }
    if (ay < 2 ** -511) {
      if (ax >= ay / 2 ** -54) return ax + ay;
      return kernel(ax / SCALE, ay / SCALE) * SCALE;
    }
    if (ay <= ax * 2 ** -54) return ax + ay;
    return kernel(ax, ay);
  };
  // sin and cos of x, as glibc's sincos, which gives the same doubles as sin and cos.
  const sincos = (x) => [Math.sin(x), Math.cos(x)];

  const add = (a, b, c, d) => [a + c, b + d];
  const sub = (a, b, c, d) => [a - c, b - d];
  const mul = (a, b, c, d) => [fma(a, c, -(b * d)), fma(a, d, b * c)];
  const mulPlain = (a, b, c, d) => [a * c - b * d, a * d + b * c];
  // Smith's method. A zero divisor divides each part by +0, as NumPy: 1 / 0 is inf + nan i.
  const div = (a, b, c, d) => {
    const ac = Math.abs(c);
    const ad = Math.abs(d);
    if (ac >= ad) {
      if (ac === 0 && ad === 0) return [a / ac, b / ad];
      const rat = d / c;
      const scl = 1 / (c + d * rat);
      return [(a + b * rat) * scl, (b - a * rat) * scl];
    }
    const rat = c / d;
    const scl = 1 / (d + c * rat);
    return [(a * rat + b) * scl, (b * rat - a) * scl];
  };

  // glibc csqrt.
  const sqrt = (re, im) => {
    if (!finite(re) || !finite(im)) {
      if (isInf(im)) return [Infinity, im];
      if (isInf(re)) {
        if (re < 0) return [nan(im) ? NaN : 0, copysign(Infinity, im)];
        return [re, nan(im) ? NaN : copysign(0, im)];
      }
      return [NaN, NaN];
    }
    if (im === 0) {
      if (re < 0) return [0, copysign(Math.sqrt(-re), im)];
      return [Math.abs(Math.sqrt(re)), copysign(0, im)];
    }
    if (re === 0) {
      const r = Math.abs(im) >= 2 * MIN ? Math.sqrt(0.5 * Math.abs(im)) : 0.5 * Math.sqrt(2 * Math.abs(im));
      return [r, copysign(r, im)];
    }
    let scale = 0;
    if (Math.abs(re) > MAX / 4) {
      scale = 1;
      re = scalbn(re, -2);
      im = scalbn(im, -2);
    } else if (Math.abs(im) > MAX / 4) {
      scale = 1;
      re = Math.abs(re) >= 4 * MIN ? scalbn(re, -2) : 0;
      im = scalbn(im, -2);
    } else if (Math.abs(re) < 2 * MIN && Math.abs(im) < 2 * MIN) {
      scale = -27; // -((DBL_MANT_DIG + 1) / 2)
      re = scalbn(re, 54);
      im = scalbn(im, 54);
    }
    const d = hypot(re, im);
    let r;
    let s;
    if (re > 0) {
      r = Math.sqrt(0.5 * (d + re));
      if (scale === 1 && Math.abs(im) < 1) {
        s = im / r;
        r = scalbn(r, scale);
        scale = 0;
      } else s = 0.5 * (im / r);
    } else {
      s = Math.sqrt(0.5 * (d - re));
      if (scale === 1 && Math.abs(im) < 1) {
        r = Math.abs(im / s);
        s = scalbn(s, scale);
        scale = 0;
      } else r = Math.abs(0.5 * (im / s));
    }
    if (scale) {
      r = scalbn(r, scale);
      s = scalbn(s, scale);
    }
    return [r, copysign(s, im)];
  };

  // glibc cexp. Past exp(709) it scales by exp(709) once or twice, so a large real part with a small angle stays
  // finite as long as it can.
  const T = 709; // (int) ((DBL_MAX_EXP - 1) * M_LN2)
  const exp = (re, im) => {
    if (finite(re)) {
      if (!finite(im)) return [NaN, NaN];
      let [sinix, cosix] = Math.abs(im) > MIN ? sincos(im) : [im, 1];
      if (re > T) {
        const expT = Math.exp(T);
        re -= T;
        sinix *= expT;
        cosix *= expT;
        if (re > T) {
          re -= T;
          sinix *= expT;
          cosix *= expT;
        }
      }
      if (re > T) return [MAX * cosix, MAX * sinix];
      const e = Math.exp(re);
      return [e * cosix, e * sinix];
    }
    if (isInf(re)) {
      if (finite(im)) {
        const value = re < 0 ? 0 : Infinity;
        if (im === 0) return [value, im];
        const [sinix, cosix] = Math.abs(im) > MIN ? sincos(im) : [im, 1];
        return [copysign(value, cosix), copysign(value, sinix)];
      }
      if (re > 0) return [Infinity, im - im];
      return [0, copysign(0, im)];
    }
    return [NaN, im === 0 ? im : NaN];
  };

  // log1p(x² + y² - 1) / 2 needs x² + y² - 1 with no cancellation: glibc's __x2y2m1 adds the exact squares (Dekker's
  // product) and -1 in order of size, each sum with its error kept.
  const split = (a) => {
    const c = 134217729 * a;
    const h = c - (c - a);
    return [h, a - h];
  };
  const mulSplit = (a, b) => {
    const hi = a * b;
    const [ah, al] = split(a);
    const [bh, bl] = split(b);
    return [hi, ((ah * bh - hi) + ah * bl + al * bh) + al * bl];
  };
  const x2y2m1 = (x, y) => {
    const [xh, xl] = mulSplit(x, x);
    const [yh, yl] = mulSplit(y, y);
    const vals = [xl, xh, yl, yh, -1];
    // glibc sorts by size, then for each i adds vals[i] into vals[i + 1] (keeping the error in vals[i]) and moves
    // the sum up to its place among the larger ones.
    const bySize = (p, q) => Math.abs(p) - Math.abs(q);
    vals.sort(bySize);
    for (let i = 0; i <= 3; i++) {
      const hi = vals[i + 1] + vals[i];
      vals[i] = (vals[i + 1] - hi) + vals[i];
      vals[i + 1] = hi;
      for (let j = i + 1; j < 4 && Math.abs(vals[j]) > Math.abs(vals[j + 1]); j++) [vals[j], vals[j + 1]] = [vals[j + 1], vals[j]];
    }
    return vals[4] + vals[3] + vals[2] + vals[1] + vals[0];
  };
  // glibc clog: log|z| + i angle(z). Near |z| = 1 it takes log1p, so the real part keeps its digits.
  const log = (re, im) => {
    if (re === 0 && im === 0) {
      const angle = copysign(neg(re) ? Math.PI : 0, im);
      return [-1 / Math.abs(re), angle];
    }
    if (nan(re) || nan(im)) return [isInf(re) || isInf(im) ? Infinity : NaN, NaN];
    let ax = Math.abs(re);
    let ay = Math.abs(im);
    let scale = 0;
    if (ax < ay) [ax, ay] = [ay, ax];
    if (ax > MAX / 2) {
      scale = -1;
      ax = scalbn(ax, scale);
      ay = ay >= MIN * 2 ? scalbn(ay, scale) : 0;
    } else if (ax < MIN && ay < MIN) {
      scale = 53;
      ax = scalbn(ax, scale);
      ay = scalbn(ay, scale);
    }
    let r;
    if (ax === 1 && scale === 0) r = Math.log1p(ay * ay) / 2;
    else if (ax > 1 && ax < 2 && ay < 1 && scale === 0) {
      let d2m1 = (ax - 1) * (ax + 1);
      if (ay >= EPS) d2m1 += ay * ay;
      r = Math.log1p(d2m1) / 2;
    } else if (ax < 1 && ax >= 0.5 && ay < EPS / 2 && scale === 0) {
      r = Math.log1p((ax - 1) * (ax + 1)) / 2;
    } else if (ax < 1 && ax >= 0.5 && scale === 0 && ax * ax + ay * ay >= 0.5) {
      r = Math.log1p(x2y2m1(ax, ay)) / 2;
    } else {
      r = Math.log(hypot(ax, ay)) - scale * LN2;
    }
    return [r, Math.atan2(im, re)];
  };
  // NumPy's log10 and log2 of a complex value: log, then each part times log10(e) or log2(e).
  const log10 = (re, im) => {
    const [a, b] = log(re, im);
    return [a * LOG10E, b * LOG10E];
  };
  const log2 = (re, im) => {
    const [a, b] = log(re, im);
    return [a * LOG2E, b * LOG2E];
  };

  // glibc csinh. Past sinh(709) it scales as cexp does.
  const sinh = (re, im) => {
    const negate = neg(re);
    const rx = Math.abs(re);
    if (finite(rx)) {
      if (finite(im)) {
        let [sinix, cosix] = Math.abs(im) > MIN ? sincos(im) : [im, 1];
        if (negate) cosix = -cosix;
        if (rx > T) {
          const expT = Math.exp(T);
          let x = rx - T;
          sinix *= expT / 2;
          cosix *= expT / 2;
          if (x > T) {
            x -= T;
            sinix *= expT;
            cosix *= expT;
          }
          if (x > T) return [MAX * cosix, MAX * sinix];
          const ev = Math.exp(x);
          return [ev * cosix, ev * sinix];
        }
        return [Math.sinh(rx) * cosix, Math.cosh(rx) * sinix];
      }
      if (rx === 0) return [negate ? -0 : 0, im - im];
      return [NaN, NaN];
    }
    if (isInf(rx)) {
      if (finite(im) && im !== 0) {
        const [sinix, cosix] = Math.abs(im) > MIN ? sincos(im) : [im, 1];
        const r = copysign(Infinity, cosix);
        return [negate ? -r : r, copysign(Infinity, sinix)];
      }
      if (im === 0) return [negate ? -Infinity : Infinity, im];
      return [Infinity, im - im];
    }
    return [NaN, im === 0 ? im : NaN];
  };
  // glibc ccosh.
  const cosh = (re, im) => {
    if (finite(re)) {
      if (finite(im)) {
        let [sinix, cosix] = Math.abs(im) > MIN ? sincos(im) : [im, 1];
        if (Math.abs(re) > T) {
          const expT = Math.exp(T);
          let x = Math.abs(re);
          if (neg(re)) sinix = -sinix;
          x -= T;
          sinix *= expT / 2;
          cosix *= expT / 2;
          if (x > T) {
            x -= T;
            sinix *= expT;
            cosix *= expT;
          }
          if (x > T) return [MAX * cosix, MAX * sinix];
          const ev = Math.exp(x);
          return [ev * cosix, ev * sinix];
        }
        return [Math.cosh(re) * cosix, Math.sinh(re) * sinix];
      }
      return [im - im, re === 0 ? 0 : NaN];
    }
    if (isInf(re)) {
      if (finite(im) && im !== 0) {
        const [sinix, cosix] = Math.abs(im) > MIN ? sincos(im) : [im, 1];
        return [copysign(Infinity, cosix), copysign(Infinity, sinix) * copysign(1, re)];
      }
      if (im === 0) return [Infinity, im * copysign(1, re)];
      return [Infinity, im - im];
    }
    return [NaN, im === 0 ? im : NaN];
  };
  // glibc csin.
  const sin = (re, im) => {
    const negate = neg(re);
    const rx = Math.abs(re);
    if (finite(im)) {
      if (finite(rx)) {
        let [sinix, cosix] = rx > MIN ? sincos(rx) : [rx, 1];
        if (negate) sinix = -sinix;
        if (Math.abs(im) > T) {
          const expT = Math.exp(T);
          let y = Math.abs(im);
          if (neg(im)) cosix = -cosix;
          y -= T;
          sinix *= expT / 2;
          cosix *= expT / 2;
          if (y > T) {
            y -= T;
            sinix *= expT;
            cosix *= expT;
          }
          if (y > T) return [MAX * sinix, MAX * cosix];
          const ev = Math.exp(y);
          return [ev * sinix, ev * cosix];
        }
        return [Math.cosh(im) * sinix, Math.sinh(im) * cosix];
      }
      if (im === 0) return [rx - rx, im];
      return [NaN, NaN];
    }
    if (isInf(im)) {
      if (rx === 0) return [negate ? -0 : 0, im];
      if (finite(rx)) {
        const [sinix, cosix] = rx > MIN ? sincos(rx) : [rx, 1];
        const r = copysign(Infinity, sinix);
        const i = copysign(Infinity, cosix);
        return [negate ? -r : r, neg(im) ? -i : i];
      }
      return [rx - rx, Infinity];
    }
    return [rx === 0 ? (negate ? -0 : 0) : NaN, NaN];
  };
  // glibc ccos: cosh(i z).
  const cos = (re, im) => cosh(-im, re);
  // glibc ctanh. Past |re| = 354 the real part is ±1 and the imaginary part is scaled down.
  const tanh = (re, im) => {
    if (!finite(re) || !finite(im)) {
      if (isInf(re)) {
        if (finite(im) && Math.abs(im) > 1) {
          const [sinix, cosix] = sincos(im);
          return [copysign(1, re), copysign(0, sinix * cosix)];
        }
        return [copysign(1, re), copysign(0, im)];
      }
      if (im === 0) return [re, im];
      return [re === 0 ? re : NaN, NaN];
    }
    const t = 354; // (int) ((DBL_MAX_EXP - 1) * M_LN2 / 2)
    const [sinix, cosix] = Math.abs(im) > MIN ? sincos(im) : [im, 1];
    if (Math.abs(re) > t) {
      const exp2t = Math.exp(2 * t);
      let i = 4 * sinix * cosix;
      const x = Math.abs(re) - t;
      i /= exp2t;
      i = x > t ? i / exp2t : i / Math.exp(2 * x);
      return [copysign(1, re), i];
    }
    const [sh, ch] = Math.abs(re) > MIN ? [Math.sinh(re), Math.cosh(re)] : [re, 1];
    const den = Math.abs(sh) > Math.abs(cosix) * EPS ? sh * sh + cosix * cosix : cosix * cosix;
    return [(sh * ch) / den, (sinix * cosix) / den];
  };
  // glibc ctan, the same steps with the parts swapped.
  const tan = (re, im) => {
    if (!finite(re) || !finite(im)) {
      if (isInf(im)) {
        if (finite(re) && Math.abs(re) > 1) {
          const [sinrx, cosrx] = sincos(re);
          return [copysign(0, sinrx * cosrx), copysign(1, im)];
        }
        return [copysign(0, re), copysign(1, im)];
      }
      if (re === 0) return [re, im];
      return [NaN, im === 0 ? im : NaN];
    }
    const t = 354;
    const [sinrx, cosrx] = Math.abs(re) > MIN ? sincos(re) : [re, 1];
    if (Math.abs(im) > t) {
      const exp2t = Math.exp(2 * t);
      let r = 4 * sinrx * cosrx;
      const y = Math.abs(im) - t;
      r /= exp2t;
      r = y > t ? r / exp2t : r / Math.exp(2 * y);
      return [r, copysign(1, im)];
    }
    const [sh, ch] = Math.abs(im) > MIN ? [Math.sinh(im), Math.cosh(im)] : [im, 1];
    const den = Math.abs(sh) > Math.abs(cosrx) * EPS ? cosrx * cosrx + sh * sh : cosrx * cosrx;
    return [(sinrx * cosrx) / den, (sh * ch) / den];
  };

  // (a + bi) * (c + di) as C compiles it (libgcc's __muldc3, C11 Annex G): the plain products, and when both parts
  // come out NaN, the products again with each infinity taken as ±1 and NaN beside it as 0, times infinity.
  const muldc3 = (a, b, c, d) => {
    const ac = a * c;
    const bd = b * d;
    const ad = a * d;
    const bc = b * c;
    let x = ac - bd;
    let y = ad + bc;
    if (nan(x) && nan(y)) {
      let recalc = false;
      const box = (v) => copysign(isInf(v) ? 1 : 0, v);
      const zeroNan = (v) => (nan(v) ? copysign(0, v) : v);
      if (isInf(a) || isInf(b)) {
        a = box(a);
        b = box(b);
        c = zeroNan(c);
        d = zeroNan(d);
        recalc = true;
      }
      if (isInf(c) || isInf(d)) {
        c = box(c);
        d = box(d);
        a = zeroNan(a);
        b = zeroNan(b);
        recalc = true;
      }
      if (!recalc && (isInf(ac) || isInf(bd) || isInf(ad) || isInf(bc))) {
        a = zeroNan(a);
        b = zeroNan(b);
        c = zeroNan(c);
        d = zeroNan(d);
        recalc = true;
      }
      if (recalc) {
        x = Infinity * (a * c - b * d);
        y = Infinity * (a * d + b * c);
      }
    }
    return [x, y];
  };

  // x ^ y, as npy_cpow: y = 0 gives 1, 0 ^ y gives 0 for y with a real part above 0 and NaN for any other y. A whole
  // real y between -100 and 100 multiplies (squaring for the larger ones), dividing 1 by the product when y < 0. Any
  // other y gives exp(y * log(x)), as glibc's cpow.
  const pow = (a, b, c, d) => {
    // z^0 is 1, but NaN + NaNi when a part of z is NaN, as MATLAB.
    if (c === 0 && d === 0) return Number.isNaN(a) || Number.isNaN(b) ? [NaN, NaN] : [1, 0];
    if (a === 0 && b === 0) return c > 0 ? [0, 0] : [NaN, NaN];
    if (d === 0 && Number.isInteger(c) && Math.abs(c) < 2 ** 63) {
      let n = c;
      if (n === 1) return [a, b];
      if (n === 2) return mulPlain(a, b, a, b);
      if (n === 3) {
        const [r, i] = mulPlain(a, b, a, b);
        return mulPlain(a, b, r, i);
      }
      if (n > -100 && n < 100) {
        let aa = [1, 0];
        let p = [a, b];
        let mask = 1;
        if (n < 0) n = -n;
        for (;;) {
          if (n & mask) aa = mulPlain(aa[0], aa[1], p[0], p[1]);
          mask <<= 1;
          if (n < mask) break;
          p = mulPlain(p[0], p[1], p[0], p[1]);
        }
        return c < 0 ? div(1, 0, aa[0], aa[1]) : aa;
      }
    }
    const [lr, li] = log(a, b);
    return exp(...muldc3(c, d, lr, li));
  };

  // a * b + c rounded once, as C fma: Boldo and Melquiond, "Emulation of FMA and correctly rounded sums: proved
  // algorithms using rounding to odd", IEEE Trans. Computers 57(4), 2008. a * b = uh + ul exactly (Dekker), c + uh =
  // th + tl exactly (TwoSum), v = tl + ul rounded to odd, and th + v rounded to nearest is the answer.
  const bits = new DataView(new ArrayBuffer(8));
  const twoSum = (a, b) => {
    const s = a + b;
    const v = s - a;
    return [s, (a - (s - v)) + (b - v)];
  };
  // x + y rounded to odd: when the sum is not exact and its last bit is 0, the next double toward the exact sum.
  const addOdd = (x, y) => {
    const [s, e] = twoSum(x, y);
    if (e === 0 || !finite(s)) return s;
    bits.setFloat64(0, s);
    const lo = bits.getUint32(4);
    if (lo & 1) return s;
    // One step away from 0 when the error has the sign of s, else toward 0.
    const away = (e > 0) === (s > 0);
    const hi = bits.getUint32(0);
    const n = (BigInt(hi) << 32n) | BigInt(lo);
    const m = away ? n + 1n : n - 1n;
    bits.setUint32(0, Number(m >> 32n));
    bits.setUint32(4, Number(m & 0xffffffffn));
    return bits.getFloat64(0);
  };
  // The exact a * b + c, rounded once, with BigInt: for the rare values where the steps above would not be exact,
  // a factor past 2^995 (Dekker's split overflows), a product below 2^-969 (its error falls into subnormals) or a
  // subnormal result (rounded twice).
  const partsOf = (x) => {
    bits.setFloat64(0, x);
    const hi = bits.getUint32(0);
    const ex = (hi >>> 20) & 0x7ff;
    let m = (BigInt(hi & 0xfffff) << 32n) | BigInt(bits.getUint32(4));
    if (ex) m |= 1n << 52n;
    return [hi >>> 31 ? -m : m, ex ? ex - 1075 : -1074];
  };
  const nearest = (m, e) => {
    if (m === 0n) return 0;
    const negative = m < 0n;
    if (negative) m = -m;
    let shift = m.toString(2).length - 53;
    if (e + shift < -1074) shift = -1074 - e;
    let q = m;
    if (shift > 0) {
      q = m >> BigInt(shift);
      const rest = m - (q << BigInt(shift));
      const half = 1n << BigInt(shift - 1);
      if (rest > half || (rest === half && (q & 1n))) q += 1n;
    } else if (shift < 0) q = m << BigInt(-shift);
    const lsb = e + Math.max(shift, 0) + Math.min(shift, 0);
    const r = lsb > 971 ? (q ? Infinity : 0) : Number(q) * 2 ** lsb;
    return negative ? -r : r;
  };
  const exactFma = (a, b, c) => {
    const [ma, ea] = partsOf(a);
    const [mb, eb] = partsOf(b);
    if (c === 0) return nearest(ma * mb, ea + eb);
    const [mc, ec] = partsOf(c);
    const e = Math.min(ea + eb, ec);
    return nearest(((ma * mb) << BigInt(ea + eb - e)) + (mc << BigInt(ec - e)), e);
  };
  const fma = (a, b, c) => {
    // A zero or infinite factor: the product is exact, and its sign of zero counts, as in -0 + -0.
    if (!finite(a) || !finite(b) || a === 0 || b === 0) return a * b + c;
    if (!finite(c)) return c;
    if (Math.abs(a) > 2 ** 995 || Math.abs(b) > 2 ** 995) return exactFma(a, b, c);
    const [uh, ul] = mulSplit(a, b);
    if (Math.abs(uh) < 2 ** -969 || !finite(uh)) return exactFma(a, b, c);
    const [th, tl] = twoSum(c, uh);
    if (Math.abs(th) < 2 ** -1020) return exactFma(a, b, c);
    return th + addOdd(tl, ul);
  };
  const abs = (re, im) => {
    let x = Math.abs(re);
    let y = Math.abs(im);
    if (x === Infinity || y === Infinity) return Infinity;
    if (nan(x) || nan(y)) return NaN;
    if (x < y) [x, y] = [y, x];
    if (x === 0) return 0;
    const q = y / x;
    return Math.sqrt(fma(q, q, 1)) * x;
  };
  // The angle of a zero is 0 whatever the signs of its parts, as MATLAB's angle and atan2.
  const angle = (re, im) => (re === 0 && im === 0 ? 0 : Math.atan2(im, re));
  // sign(z) is z / |z|, as MATLAB, with NumPy's steps (the complex sign loop of numpy/_core/src/umath/loops.c.src,
  // v2.5.5): |z| by hypot; NaN gives NaN + NaNi, an infinite part gives the unit on its axis (both infinite: NaN), 0
  // gives 0.
  const sign = (re, im) => {
    const h = hypot(re, im);
    if (nan(h)) return [NaN, NaN];
    if (h === Infinity) {
      if (isInf(re)) return isInf(im) ? [NaN, NaN] : [re > 0 ? 1 : -1, 0];
      return [0, im > 0 ? 1 : -1];
    }
    if (h === 0) return [0, 0];
    return [re / h, im / h];
  };

  // glibc __kernel_casinh: asinh of a finite z that is not 0. With adj, the imaginary part is the one cacos and
  // cacosh need, pi/2 less it. Each case keeps the digits that the direct formula log(z + sqrt(1 + z²)) loses.
  const PI = Math.PI;
  const kernelAsinh = (re, im, adj) => {
    const rx = Math.abs(re);
    const ix = Math.abs(im);
    let r;
    let i;
    // atan2 of the imaginary part: (y, x) for asinh, (x, ±y) for the adj case.
    const arg = (y, x) => (adj ? Math.atan2(x, copysign(y, im)) : Math.atan2(y, x));
    if (rx >= 1 / EPS || ix >= 1 / EPS) {
      // z + sqrt(1 + z²) is 2z to the last bit here.
      let yr = rx;
      let yi = ix;
      if (adj) [yr, yi] = [copysign(yi, im), yr];
      [r, i] = log(yr, yi);
      r += LN2;
    } else if (rx >= 0.5 && ix < EPS / 8) {
      const s = hypot(1, rx);
      r = Math.log(rx + s);
      i = adj ? Math.atan2(s, im) : Math.atan2(ix, s);
    } else if (rx < EPS / 8 && ix >= 1.5) {
      const s = Math.sqrt((ix + 1) * (ix - 1));
      r = Math.log(ix + s);
      i = arg(s, rx);
    } else if (ix > 1 && ix < 1.5 && rx < 0.5) {
      const ix2m1 = (ix + 1) * (ix - 1);
      if (rx < EPS * EPS) {
        const s = Math.sqrt(ix2m1);
        r = Math.log1p(2 * (ix2m1 + ix * s)) / 2;
        i = arg(s, rx);
      } else {
        const rx2 = rx * rx;
        const f = rx2 * (2 + rx2 + 2 * ix * ix);
        const d = Math.sqrt(ix2m1 * ix2m1 + f);
        const dp = d + ix2m1;
        const dm = f / dp;
        const r1 = Math.sqrt((dm + rx2) / 2);
        const r2 = rx * ix / r1;
        r = Math.log1p(rx2 + dp + 2 * (rx * r1 + ix * r2)) / 2;
        i = arg(ix + r2, rx + r1);
      }
    } else if (ix === 1 && rx < 0.5) {
      if (rx < EPS / 8) {
        r = Math.log1p(2 * (rx + Math.sqrt(rx))) / 2;
        i = arg(1, Math.sqrt(rx));
      } else {
        const d = rx * Math.sqrt(4 + rx * rx);
        const s1 = Math.sqrt((d + rx * rx) / 2);
        const s2 = Math.sqrt((d - rx * rx) / 2);
        r = Math.log1p(rx * rx + d + 2 * (rx * s1 + s2)) / 2;
        i = arg(1 + s2, rx + s1);
      }
    } else if (ix < 1 && rx < 0.5) {
      if (ix >= EPS) {
        const onemix2 = (1 + ix) * (1 - ix);
        if (rx < EPS * EPS) {
          const s = Math.sqrt(onemix2);
          r = Math.log1p(2 * rx / s) / 2;
          i = adj ? Math.atan2(s, im) : Math.atan2(ix, s);
        } else {
          const rx2 = rx * rx;
          const f = rx2 * (2 + rx2 + 2 * ix * ix);
          const d = Math.sqrt(onemix2 * onemix2 + f);
          const dp = d + onemix2;
          const dm = f / dp;
          const r1 = Math.sqrt((dp + rx2) / 2);
          const r2 = rx * ix / r1;
          r = Math.log1p(rx2 + dm + 2 * (rx * r1 + ix * r2)) / 2;
          i = arg(ix + r2, rx + r1);
        }
      } else {
        const s = hypot(1, rx);
        r = Math.log1p(2 * rx * (rx + s)) / 2;
        i = adj ? Math.atan2(s, im) : Math.atan2(ix, s);
      }
    } else {
      let [yr, yi] = sqrt((rx - ix) * (rx + ix) + 1, 2 * rx * ix);
      yr += rx;
      yi += ix;
      if (adj) [yr, yi] = [copysign(yi, im), yr];
      [r, i] = log(yr, yi);
    }
    return [copysign(r, re), copysign(i, adj ? 1 : im)];
  };
  // glibc casinh, casin, cacos and cacosh: the special values of C11 Annex G, then the kernel.
  const asinh = (re, im) => {
    if (!finite(re) || !finite(im)) {
      if (isInf(im)) return [copysign(Infinity, re), nan(re) ? NaN : copysign(isInf(re) ? PI / 4 : PI / 2, im)];
      if (!finite(re)) return [re, (isInf(re) && !nan(im)) || (nan(re) && im === 0) ? copysign(0, im) : NaN];
      return [NaN, NaN];
    }
    if (re === 0 && im === 0) return [re, im];
    return kernelAsinh(re, im, false);
  };
  const asin = (re, im) => {
    if (nan(re) || nan(im)) {
      if (re === 0) return [re, im];
      if (isInf(re) || isInf(im)) return [NaN, copysign(Infinity, im)];
      return [NaN, NaN];
    }
    const [a, b] = asinh(-im, re);
    return [b, -a];
  };
  const acos = (re, im) => {
    if (!finite(re) || !finite(im) || (re === 0 && im === 0)) {
      const [a, b] = asin(re, im);
      const r = PI / 2 - a;
      return [r === 0 ? 0 : r, -b];
    }
    const [a, b] = kernelAsinh(-im, re, true);
    return [b, a];
  };
  const acosh = (re, im) => {
    if (!finite(re) || !finite(im)) {
      if (isInf(im)) {
        return [Infinity, nan(re) ? NaN : copysign(isInf(re) ? (re < 0 ? PI - PI / 4 : PI / 4) : PI / 2, im)];
      }
      if (isInf(re)) return [Infinity, nan(im) ? NaN : copysign(neg(re) ? PI : 0, im)];
      return [NaN, re === 0 ? PI / 2 : NaN];
    }
    if (re === 0 && im === 0) return [0, copysign(PI / 2, im)];
    const [a, b] = kernelAsinh(-im, re, true);
    return neg(im) ? [a, -b] : [-a, b];
  };
  // 1 - x² - y², the denominator of catan and catanh, with x ≥ y. Near |z| = 1 it takes x2y2m1, which is exact.
  const oneMinus = (x, y) => {
    let ax = Math.abs(x);
    let ay = Math.abs(y);
    if (ax < ay) [ax, ay] = [ay, ax];
    if (ay < EPS / 2) {
      const d = (1 - ax) * (1 + ax);
      return d === 0 ? 0 : d;
    }
    if (ax >= 1) return (1 - ax) * (1 + ax) - ay * ay;
    if (ax >= 0.75 || ay >= 0.5) return -x2y2m1(ax, ay);
    return (1 - ax) * (1 + ax) - ay * ay;
  };
  // The part of catanh that is log|(1 + x) / (1 - x)| / 4, with y the other part (catan swaps them).
  const quarterLog = (x, y) => {
    if (Math.abs(x) === 1 && Math.abs(y) < EPS * EPS) return copysign(0.5, x) * (LN2 - Math.log(Math.abs(y)));
    const y2 = Math.abs(y) >= EPS * EPS ? y * y : 0;
    let num = 1 + x;
    num = y2 + num * num;
    let den = 1 - x;
    den = y2 + den * den;
    const f = num / den;
    return f < 0.5 ? 0.25 * Math.log(f) : 0.25 * Math.log1p(4 * x / den);
  };
  // Far from 0 (past 2^56), atanh(x + yi) is about 1 / z: its real part, with y the other part (catan swaps them).
  const farPart = (x, y) => {
    if (Math.abs(y) <= 1) return 1 / x;
    if (Math.abs(x) <= 1) return x / y / y;
    const h = hypot(x / 2, y / 2);
    return x / h / h / 4;
  };
  const atanh = (re, im) => {
    if (!finite(re) || !finite(im)) {
      if (isInf(im)) return [copysign(0, re), copysign(PI / 2, im)];
      if (isInf(re) || re === 0) return [copysign(0, re), nan(im) ? NaN : copysign(PI / 2, im)];
      return [NaN, NaN];
    }
    if (re === 0 && im === 0) return [re, im];
    if (Math.abs(re) >= 16 / EPS || Math.abs(im) >= 16 / EPS) return [farPart(re, im), copysign(PI / 2, im)];
    return [quarterLog(re, im), 0.5 * Math.atan2(2 * im, oneMinus(re, im))];
  };
  const atan = (re, im) => {
    if (!finite(re) || !finite(im)) {
      if (isInf(re)) return [copysign(PI / 2, re), copysign(0, im)];
      if (isInf(im)) return [nan(re) ? NaN : copysign(PI / 2, re), copysign(0, im)];
      if (im === 0) return [NaN, copysign(0, im)];
      return [NaN, NaN];
    }
    if (re === 0 && im === 0) return [re, im];
    if (Math.abs(re) >= 16 / EPS || Math.abs(im) >= 16 / EPS) return [copysign(PI / 2, re), farPart(im, re)];
    return [0.5 * Math.atan2(2 * re, oneMinus(re, im)), quarterLog(im, re)];
  };
  // NumPy's nc_expm1.
  const expm1 = (re, im) => {
    const a = Math.sin(im / 2);
    return [Math.expm1(re) * Math.cos(im) - 2 * a * a, Math.exp(re) * Math.sin(im)];
  };
  // log(1 + z). With |1 + z| from 1/2 to 2 the real part is log1p(s) / 2 with s = |1 + z|^2 - 1 = 2 re + re^2 + im^2.
  // The five terms (each square is two doubles) can cancel, so they go into a list whose exact sum is theirs, each
  // addition with its error kept, and the list is added up from its smallest value.
  const log1p = (re, im) => {
    const angle = Math.atan2(im, re + 1);
    const l = hypot(re + 1, im);
    if (l === Infinity) return [log(re, im)[0], angle];
    if (!(l >= 0.5 && l <= 2)) return [Math.log(l), angle];
    if (re === 0 && im === 0) return [re, angle];
    let parts = [];
    for (const term of [...mulSplit(re, re), ...mulSplit(im, im), 2 * re]) {
      let sum = term;
      const rest = [];
      for (const p of parts) {
        const next = sum + p;
        const seen = next - sum;
        const error = (sum - (next - seen)) + (p - seen);
        if (error !== 0) rest.push(error);
        sum = next;
      }
      parts = [...rest, sum];
    }
    return [Math.log1p(parts.reduce((s, p) => s + p, 0)) / 2, angle];
  };

  A.complex = { hypot, add, sub, mul, mulPlain, div, pow, sqrt, exp, log, log10, log2, sin, cos, tan, sinh, cosh, tanh, abs, angle, sign,
    asin, acos, atan, asinh, acosh, atanh, expm1, log1p, fma };
})(globalThis.Alisti = globalThis.Alisti || {});
