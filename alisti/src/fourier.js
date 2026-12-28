/*
  Alisti Fourier

  Copyright (c) 2026, Augusto Damasceno.
  All rights reserved.

  SPDX-License-Identifier: BSD-2-Clause AND SunPro
*/
/* fft and ifft, with MATLAB's call forms: fft(X), fft(X, n) and fft(X, n, dim). Needs matrix.js.
 * Tests: alisti/tests/fourier.test.js and test_fourier.py.
 *
 * NumPy sends numpy.fft to pocketfft, whose order of operations Alisti does not copy. Alisti runs one fixed
 * algorithm, written step by step, so a run gives the same bits everywhere; fourier_ref.py runs the same steps in
 * Python and test_fourier.py checks both against the exact sums.
 * - Mixed radix, decimation in time: n splits by its smallest prime p into p transforms of n / p, joined by sums of
 *   p terms. When p is above 32, the whole length goes through Bluestein's chirp, prime or not, with transforms whose
 *   length is a power of 2.
 * - Each twiddle factor exp(-2 pi i k / n) comes from k / n by exact symmetries down to an angle up to pi / 4, then
 *   from fdlibm's sine and cosine polynomials. So the factors do not depend on the browser's Math.sin.
 * - Complex products are plain: (a c - b d) + (a d + b c) i. ifft divides each sum by n. */
(function (A) {
  'use strict';
  const M = () => A.matrix;

  // ----- sine and cosine of 2 pi num / den, for whole 0 <= num < den -----
  // fdlibm's polynomials, for |x| <= pi / 4 (k_sin.c and k_cos.c, with y = 0).
  // kernelSin and kernelCos are k_sin.c and k_cos.c of fdlibm, written in JavaScript. fdlibm's notice:
  /*
   * ====================================================
   * Copyright (C) 1993 by Sun Microsystems, Inc. All rights reserved.
   *
   * Developed at SunPro, a Sun Microsystems, Inc. business.
   * Permission to use, copy, modify, and distribute this
   * software is freely granted, provided that this notice
   * is preserved.
   * ====================================================
   */
  const S1 = -1.66666666666666324348e-01;
  const S2 = 8.33333333332248946124e-03;
  const S3 = -1.98412698298579493134e-04;
  const S4 = 2.75573137070700676789e-06;
  const S5 = -2.50507602534068634195e-08;
  const S6 = 1.58969099521155010221e-10;
  const C1 = 4.16666666666666019037e-02;
  const C2 = -1.38888888888741095749e-03;
  const C3 = 2.48015872894767294178e-05;
  const C4 = -2.75573143513906633035e-07;
  const C5 = 2.08757232129817482790e-09;
  const C6 = -1.13596475577881948265e-11;
  const kernelSin = (x) => {
    const z = x * x;
    const v = z * x;
    const r = S2 + z * (S3 + z * (S4 + z * (S5 + z * S6)));
    return x + v * (S1 + z * r);
  };
  const bits = new DataView(new ArrayBuffer(8));
  const kernelCos = (x) => {
    // fdlibm tests the high 32 bits of |x|.
    bits.setFloat64(0, Math.abs(x));
    const ix = bits.getUint32(0);
    if (ix < 0x3e400000) return 1;
    const z = x * x;
    const r = z * (C1 + z * (C2 + z * (C3 + z * (C4 + z * (C5 + z * C6)))));
    if (ix < 0x3fd33333) return 1 - (0.5 * z - z * r);
    let qx = 0.28125;
    if (ix <= 0x3fe90000) {
      // x / 4 with the low word cleared, as fdlibm's INSERT_WORDS(qx, ix - 0x00200000, 0).
      bits.setUint32(0, ix - 0x00200000);
      bits.setUint32(4, 0);
      qx = bits.getFloat64(0);
    }
    const hz = 0.5 * z - qx;
    const a = 1 - qx;
    return a - (hz - z * r);
  };
  // 2 pi as two doubles: their sum is 2 pi to about 107 bits.
  const TWO_PI_HI = 6.283185307179586;
  const TWO_PI_LO = 2.4492935982947064e-16;
  // [cos, sin] of 2 pi num / den. num / den is cut down to [0, 1/8] by the symmetries of the circle, with whole
  // numbers only, so the angle given to the polynomials is the same everywhere.
  const turn = (num, den) => {
    let n = num % den;
    let d = den;
    let sinSign = 1;
    let cosSign = 1;
    let swap = false;
    // Past half a turn: sin changes sign.
    if (2 * n > d) { n = d - n; sinSign = -1; }
    // Past a quarter: cos(2 pi r) = -cos(2 pi (1/2 - r)).
    if (4 * n > d) { n = d - 2 * n; d *= 2; cosSign = -1; }
    // Past an eighth: cos and sin trade places, about 1/8.
    if (8 * n > d) { n = d - 4 * n; d *= 4; swap = true; }
    const q = n / d;
    const x = q * TWO_PI_HI + q * TWO_PI_LO;
    let c = kernelCos(x);
    let s = kernelSin(x);
    if (swap) [c, s] = [s, c];
    return [cosSign * c, sinSign * s];
  };

  // ----- the transforms, on arrays of real and imaginary parts -----
  const smallestPrime = (n) => {
    if (n % 2 === 0) return 2;
    for (let p = 3; p * p <= n; p += 2) if (n % p === 0) return p;
    return n;
  };
  // The DFT of (re, im), length n, sign -1 (forward) or +1 (backward, not divided by n).
  const transform = (re, im, sign) => {
    const n = re.length;
    if (n <= 1) return [Float64Array.from(re), Float64Array.from(im)];
    const p = smallestPrime(n);
    // No prime factor up to 32: the sums below would take n p steps, most of a minute for the square of a large prime.
    if (p > 32) return bluestein(re, im, sign);
    const m = n / p;
    // The p transforms of x[j p + r], j = 0 .. m - 1.
    const parts = [];
    for (let r = 0; r < p; r++) {
      const sr = new Float64Array(m);
      const si = new Float64Array(m);
      for (let j = 0; j < m; j++) { sr[j] = re[j * p + r]; si[j] = im[j * p + r]; }
      parts.push(transform(sr, si, sign));
    }
    const outRe = new Float64Array(n);
    const outIm = new Float64Array(n);
    const tr = new Float64Array(p);
    const ti = new Float64Array(p);
    for (let k = 0; k < m; k++) {
      // t_r = W_n^(r k) Y_r[k]; W_n^0 = 1 exactly.
      tr[0] = parts[0][0][k];
      ti[0] = parts[0][1][k];
      for (let r = 1; r < p; r++) {
        const [c, s0] = turn(r * k, n);
        const s = sign * s0;
        const a = parts[r][0][k];
        const b = parts[r][1][k];
        tr[r] = a * c - b * s;
        ti[r] = a * s + b * c;
      }
      if (p === 2) {
        outRe[k] = tr[0] + tr[1];
        outIm[k] = ti[0] + ti[1];
        outRe[k + m] = tr[0] - tr[1];
        outIm[k + m] = ti[0] - ti[1];
        continue;
      }
      // X[k + m q] = sum over r of t_r W_p^(r q), in the order r = 0, 1, ...
      for (let q = 0; q < p; q++) {
        let sr = tr[0];
        let si = ti[0];
        for (let r = 1; r < p; r++) {
          const e = (r * q) % p;
          if (e === 0) { sr += tr[r]; si += ti[r]; continue; }
          const [c, s0] = turn(e, p);
          const s = sign * s0;
          sr += tr[r] * c - ti[r] * s;
          si += tr[r] * s + ti[r] * c;
        }
        outRe[k + m * q] = sr;
        outIm[k + m * q] = si;
      }
    }
    return [outRe, outIm];
  };
  // Bluestein: X_k = w_k sum_j (x_j w_j) conj(w_(k - j)), w_j = exp(sign pi i j^2 / n), as a cyclic convolution of
  // length L, the first power of 2 from 2n - 1.
  const bluestein = (re, im, sign) => {
    const n = re.length;
    let L = 1;
    while (L < 2 * n - 1) L *= 2;
    // w_j: the angle pi j^2 / n is 2 pi (j^2 mod 2n) / (2n), with whole numbers.
    const wr = new Float64Array(n);
    const wi = new Float64Array(n);
    for (let j = 0; j < n; j++) {
      const [c, s] = turn((j * j) % (2 * n), 2 * n);
      wr[j] = c;
      wi[j] = sign * s;
    }
    const ar = new Float64Array(L);
    const ai = new Float64Array(L);
    for (let j = 0; j < n; j++) {
      ar[j] = re[j] * wr[j] - im[j] * wi[j];
      ai[j] = re[j] * wi[j] + im[j] * wr[j];
    }
    const br = new Float64Array(L);
    const bi = new Float64Array(L);
    for (let j = 0; j < n; j++) {
      br[j] = wr[j];
      bi[j] = -wi[j];
      if (j) { br[L - j] = wr[j]; bi[L - j] = -wi[j]; }
    }
    const [fa, ga] = transform(ar, ai, -1);
    const [fb, gb] = transform(br, bi, -1);
    const cr = new Float64Array(L);
    const ci = new Float64Array(L);
    for (let k = 0; k < L; k++) {
      cr[k] = fa[k] * fb[k] - ga[k] * gb[k];
      ci[k] = fa[k] * gb[k] + ga[k] * fb[k];
    }
    const [hr, hi] = transform(cr, ci, 1);
    const outRe = new Float64Array(n);
    const outIm = new Float64Array(n);
    for (let k = 0; k < n; k++) {
      const xr = hr[k] / L;
      const xi = hi[k] / L;
      outRe[k] = xr * wr[k] - xi * wi[k];
      outIm[k] = xr * wi[k] + xi * wr[k];
    }
    return [outRe, outIm];
  };

  // ----- fft(X), fft(X, n), fft(X, n, dim) and ifft -----
  // MATLAB's dim: the first one whose size is not 1. n pads with zeros or cuts each lane. The result is complex,
  // made real when every imaginary part is 0, as Alisti does after any function.
  // fft of a real lane is conjugate symmetric value by value: its second half is the first one, conjugated. fft and ifft
  // of a lane that is conjugate symmetric are real, as MATLAB, so ifft(fft(x)) of a real x is real. ifft takes
  // 'symmetric' as its last value: then the second half of each lane is not read, and the result is real
  // (numpy.fft.irfft). 'nonsymmetric' is the default.
  const half = (lr, li, n) => {
    li[0] = 0;
    for (let k = 1; 2 * k < n; k++) { lr[n - k] = lr[k]; li[n - k] = -li[k]; }
    if (n % 2 === 0) li[n / 2] = 0;
  };
  const fourier = (name, given, fail) => {
    const mm = M();
    let args = given;
    let symmetric = false;
    const last = given[given.length - 1];
    if (name === 'ifft' && given.length > 1 && (mm.isChar(last) || mm.isStr(last))) {
      // The first letters of the word are enough, in any case, as MATLAB.
      const start = String(mm.isStr(last) ? last.list[0] : mm.string(last)).toLowerCase();
      const word = start ? ['symmetric', 'nonsymmetric'].find((full) => full.startsWith(start)) : undefined;
      if (!word) fail('ifftopt', name);
      symmetric = word === 'symmetric';
      args = given.slice(0, -1);
    }
    if (args.length > 3) fail('ifftopt', name);
    const [x, nArg, dimArg] = args;
    const empty = (v) => mm.isMat(v) && mm.numel(v) === 0 && !mm.isComplex(v);
    const [r, c] = mm.shape(x);
    let dim;
    if (dimArg === undefined) dim = r !== 1 ? 1 : 2;
    else if (!mm.isMat(dimArg) && (dimArg === 1 || dimArg === 2)) dim = dimArg;
    else fail('dim', name);
    const len = dim === 1 ? r : c;
    let n = len;
    if (nArg !== undefined && !empty(nArg)) {
      if (mm.isMat(nArg) || !Number.isInteger(nArg) || nArg < 1 || nArg > mm.MAX) fail('integer', name);
      n = nArg;
    }
    if (r * c === 0 && nArg === undefined) return new (mm.Mat)(r, c);
    const lanes = dim === 1 ? c : r;
    if (n * lanes > mm.MAX) fail('big', name);
    const re = mm.values(x);
    const im = mm.imagOf(x);
    const rows = dim === 1 ? n : r;
    const cols = dim === 1 ? c : n;
    const outRe = new Float64Array(rows * cols);
    const outIm = new Float64Array(rows * cols);
    const sign = name === 'fft' ? -1 : 1;
    for (let l = 0; l < lanes; l++) {
      const lr = new Float64Array(n);
      const li = new Float64Array(n);
      for (let k = 0; k < Math.min(n, len); k++) {
        const at = dim === 1 ? k * c + l : l * c + k;
        lr[k] = re[at];
        li[k] = im[at];
      }
      const real = li.every((t) => t === 0);
      if (symmetric) half(lr, li, n);
      let even = symmetric || li[0] === 0;
      for (let k = 1; k < n && even && !symmetric; k++) if (lr[k] !== lr[n - k] || li[k] !== -li[n - k]) even = false;
      const [fr, fi] = transform(lr, li, sign);
      if (sign === -1 && real) half(fr, fi, n);
      // ifft of a real lane: the sum of the lane, and the sum with every other sign, are real, as in fft. Their
      // imaginary part is 0 with a NaN or an Inf in the lane too, as MATLAB.
      if (sign === 1 && real) { fi[0] = 0; if (n % 2 === 0) fi[n / 2] = 0; }
      for (let k = 0; k < n; k++) {
        const at = dim === 1 ? k * cols + l : l * cols + k;
        outRe[at] = sign === 1 ? fr[k] / n : fr[k];
        outIm[at] = even ? 0 : sign === 1 ? fi[k] / n : fi[k];
      }
    }
    return mm.narrow(mm.cplx(rows, cols, outRe, outIm));
  };

  A.fourier = { kernelSin, kernelCos, turn, transform, fourier };
})(globalThis.Alisti = globalThis.Alisti || {});
