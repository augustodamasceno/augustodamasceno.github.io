/*
  Alisti Special Functions

  Copyright (c) 2026, Augusto Damasceno.
  All rights reserved.

  SPDX-License-Identifier: BSD-3-Clause AND SunPro
*/
/* gamma, gammaln, beta, erf, erfc and erfinv of real doubles. numbers.js makes them calls.
 * Tests: alisti/tests/numbers.test.js and test_numbers.py, against the exact value, since NumPy has none of them.
 * tanh is here too, for functions.js: it takes the ranges of fdlibm's s_tanh.c. Tests: functions.test.js and
 * test_functions.py, against numpy.tanh and the exact value.
 *
 * erf, erfc and gammaln take the steps of fdlibm (s_erf.c and e_lgamma_r.c, as FreeBSD keeps them in lib/msun). gamma
 * and beta use the rational function of FreeBSD's b_tgamma.c, by P. McIlroy. The rest of gamma is Alisti's own: it
 * carries the product x (x - 1) (x - 2)... in two doubles, where b_tgamma.c takes a logarithm. This file is under the
 * licenses of those two sources, whose notices are:
 *
 * ====================================================
 * Copyright (C) 1993 by Sun Microsystems, Inc. All rights reserved.
 *
 * Developed at SunPro, a Sun Microsystems, Inc. business.
 * Permission to use, copy, modify, and distribute this
 * software is freely granted, provided that this notice
 * is preserved.
 * ====================================================
 *
 * Copyright (c) 1992, 1993
 *	The Regents of the University of California.  All rights reserved.
 *
 * Redistribution and use in source and binary forms, with or without
 * modification, are permitted provided that the following conditions
 * are met:
 * 1. Redistributions of source code must retain the above copyright
 *    notice, this list of conditions and the following disclaimer.
 * 2. Redistributions in binary form must reproduce the above copyright
 *    notice, this list of conditions and the following disclaimer in the
 *    documentation and/or other materials provided with the distribution.
 * 3. Neither the name of the University nor the names of its contributors
 *    may be used to endorse or promote products derived from this software
 *    without specific prior written permission.
 *
 * THIS SOFTWARE IS PROVIDED BY THE REGENTS AND CONTRIBUTORS "AS IS" AND
 * ANY EXPRESS OR IMPLIED WARRANTIES, INCLUDING, BUT NOT LIMITED TO, THE
 * IMPLIED WARRANTIES OF MERCHANTABILITY AND FITNESS FOR A PARTICULAR PURPOSE
 * ARE DISCLAIMED.  IN NO EVENT SHALL THE REGENTS OR CONTRIBUTORS BE LIABLE
 * FOR ANY DIRECT, INDIRECT, INCIDENTAL, SPECIAL, EXEMPLARY, OR CONSEQUENTIAL
 * DAMAGES (INCLUDING, BUT NOT LIMITED TO, PROCUREMENT OF SUBSTITUTE GOODS
 * OR SERVICES; LOSS OF USE, DATA, OR PROFITS; OR BUSINESS INTERRUPTION)
 * HOWEVER CAUSED AND ON ANY THEORY OF LIABILITY, WHETHER IN CONTRACT, STRICT
 * LIABILITY, OR TORT (INCLUDING NEGLIGENCE OR OTHERWISE) ARISING IN ANY WAY
 * OUT OF THE USE OF THIS SOFTWARE, EVEN IF ADVISED OF THE POSSIBILITY OF
 * SUCH DAMAGE. */
(function (A) {
  'use strict';
  const { frexp, twoSum, twoProduct, ddMul } = A.functions.dd;
  // c[0] + x (c[1] + x (c[2] + ...)).
  const poly = (x, c) => {
    let y = c[c.length - 1];
    for (let k = c.length - 2; k >= 0; k--) y = c[k] + x * y;
    return y;
  };
  const view = new DataView(new ArrayBuffer(8));
  // x with the low 32 bits of its fraction at 0, so its square is exact.
  const short = (x) => {
    view.setFloat64(0, x);
    view.setUint32(4, 0);
    return view.getFloat64(0);
  };

  // ----- erf and erfc: s_erf.c -----
  const PP = [1.28379167095512558561e-01, -3.25042107247001499370e-01, -2.84817495755985104766e-02,
    -5.77027029648944159157e-03, -2.37630166566501626084e-05];
  const QQ = [1, 3.97917223959155352819e-01, 6.50222499887672944485e-02, 5.08130628187576562776e-03,
    1.32494738004321644526e-04, -3.96022827877536812320e-06];
  const PA = [-2.36211856075265944077e-03, 4.14856118683748331666e-01, -3.72207876035701323847e-01,
    3.18346619901161753674e-01, -1.10894694282396677476e-01, 3.54783043256182359371e-02,
    -2.16637559486879084300e-03];
  const QA = [1, 1.06420880400844228286e-01, 5.40397917702171048937e-01, 7.18286544141962662868e-02,
    1.26171219808761642112e-01, 1.36370839120290507362e-02, 1.19844998467991074170e-02];
  const RA = [-9.86494403484714822705e-03, -6.93858572707181764372e-01, -1.05586262253232909814e+01,
    -6.23753324503260060396e+01, -1.62396669462573470355e+02, -1.84605092906711035994e+02,
    -8.12874355063065934246e+01, -9.81432934416914548592e+00];
  const SA = [1, 1.96512716674392571292e+01, 1.37657754143519042600e+02, 4.34565877475229228821e+02,
    6.45387271733267880336e+02, 4.29008140027567833386e+02, 1.08635005541779435134e+02,
    6.57024977031928170135e+00, -6.04244152148580987438e-02];
  const RB = [-9.86494292470009928597e-03, -7.99283237680523006574e-01, -1.77579549177547519889e+01,
    -1.60636384855821916062e+02, -6.37566443368389627722e+02, -1.02509513161107724954e+03,
    -4.83519191608651397019e+02];
  const SB = [1, 3.03380607434824582924e+01, 3.25792512996573918826e+02, 1.53672958608443695994e+03,
    3.19985821950859553908e+03, 2.55305040643316442583e+03, 4.74528541206955367215e+02,
    -2.24409524465858183362e+01];
  const ERX = 8.45062911510467529297e-01;
  const EFX = 1.28379167095512586316e-01;
  // erfc(x) for x >= 1.25, as exp(-x^2) R / x.
  const tail = (x) => {
    const s = 1 / (x * x);
    const q = x < 1 / 0.35 ? poly(s, RA) / poly(s, SA) : poly(s, RB) / poly(s, SB);
    const z = short(x);
    return (Math.exp(-z * z - 0.5625) * Math.exp((z - x) * (z + x) + q)) / x;
  };
  const erf = (x) => {
    if (Number.isNaN(x)) return NaN;
    const a = Math.abs(x);
    if (a < 2 ** -28) return a < 2 ** -1000 ? (8 * x + 8 * EFX * x) / 8 : x + EFX * x;
    if (a < 0.84375) return x + x * (poly(x * x, PP) / poly(x * x, QQ));
    const y = a < 1.25 ? ERX + poly(a - 1, PA) / poly(a - 1, QA) : a >= 6 ? 1 : 1 - tail(a);
    return x < 0 ? -y : y;
  };
  const erfc = (x) => {
    if (Number.isNaN(x)) return NaN;
    const a = Math.abs(x);
    if (a < 0.84375) {
      if (a < 2 ** -56) return 1 - x;
      const y = poly(x * x, PP) / poly(x * x, QQ);
      return x < 0.25 ? 1 - (x + x * y) : 0.5 - (x * y + (x - 0.5));
    }
    if (a < 1.25) {
      const q = poly(a - 1, PA) / poly(a - 1, QA);
      return x > 0 ? 1 - ERX - q : 1 + (ERX + q);
    }
    if (x > 0) return a < 28 ? tail(a) : 0;
    return a < 6 ? 2 - tail(a) : 2;
  };

  // ----- erfinv: algorithm AS 241 of Wichura (1988) for the normal distribution, then a Newton step -----
  // [numerator, denominator] for |y| up to 0.85, then by r = sqrt(-log((1 - |y|) / 2)): up to 5, and past it.
  const AS = [
    [[3.3871328727963666080e+0, 1.3314166789178437745e+2, 1.9715909503065514427e+3, 1.3731693765509461125e+4,
      4.5921953931549871457e+4, 6.7265770927008700853e+4, 3.3430575583588128105e+4, 2.5090809287301226727e+3],
      [1, 4.2313330701600911252e+1, 6.8718700749205790830e+2, 5.3941960214247511077e+3, 2.1213794301586595867e+4,
      3.9307895800092710610e+4, 2.8729085735721942674e+4, 5.2264952788528545610e+3]],
    [[1.42343711074968357734e+0, 4.63033784615654529590e+0, 5.76949722146069140550e+0, 3.64784832476320460504e+0,
      1.27045825245236838258e+0, 2.41780725177450611770e-1, 2.27238449892691845833e-2, 7.74545014278341407640e-4],
      [1, 2.05319162663775882187e+0, 1.67638483018380384940e+0, 6.89767334985100004550e-1,
      1.48103976427480074590e-1, 1.51986665636164571966e-2, 5.47593808499534494600e-4, 1.05075007164441684324e-9]],
    [[6.65790464350110377720e+0, 5.46378491116411436990e+0, 1.78482653991729133580e+0, 2.96560571828504891230e-1,
      2.65321895265761230930e-2, 1.24266094738807843860e-3, 2.71155556874348757815e-5, 2.01033439929228813265e-7],
      [1, 5.99832206555887937690e-1, 1.36929880922735805310e-1, 1.48753612908506148525e-2,
      7.86869131145613259100e-4, 1.84631831751005468180e-5, 1.42151175831644588870e-7,
      2.04426310338993978564e-15]],
  ];
  const erfinv = (y) => {
    const a = Math.abs(y);
    if (!(a <= 1)) return NaN;
    if (a === 1) return y * Infinity;
    if (a === 0) return y;
    if (a <= 0.85) {
      const q = y / 2;
      const r = 0.180625 - q * q;
      const x = (q * (poly(r, AS[0][0]) / poly(r, AS[0][1]))) / Math.SQRT2;
      return x + (y - erf(x)) * (Math.sqrt(Math.PI) / 2) * Math.exp(x * x);
    }
    // 1 - a is exact. In the tail the step on erfc keeps every digit.
    const r = Math.sqrt(-Math.log((1 - a) / 2));
    const [s, c] = r <= 5 ? [r - 1.6, AS[1]] : [r - 5, AS[2]];
    const x = poly(s, c[0]) / poly(s, c[1]) / Math.SQRT2;
    const z = x + (erfc(x) - (1 - a)) * (Math.sqrt(Math.PI) / 2) * Math.exp(x * x);
    return y < 0 ? -z : z;
  };

  // The normal value with probability p below it, for p up to 0.5: AS 241 with no step after it.
  const wichura = (p) => {
    const q = p - 0.5;
    if (Math.abs(q) <= 0.425) return (q * poly(0.180625 - q * q, AS[0][0])) / poly(0.180625 - q * q, AS[0][1]);
    const r = Math.sqrt(-Math.log(p));
    const [s, c] = r <= 5 ? [r - 1.6, AS[1]] : [r - 5, AS[2]];
    return -poly(s, c[0]) / poly(s, c[1]);
  };

  // ----- gammaln for x >= 0: e_lgamma_r.c -----
  const LA = [[7.72156649015328655494e-02, 6.73523010531292681824e-02, 7.38555086081402883957e-03,
    1.19270763183362067845e-03, 2.20862790713908385557e-04, 2.52144565451257326939e-05], [3.22467033424113591611e-01, 2.05808084325167332806e-02, 2.89051383673415629091e-03,
    5.10069792153511336608e-04, 1.08011567247583939954e-04, 4.48640949618915160150e-05]];
  const LT = [[4.83836122723810047042e-01, -3.27885410759859649565e-02, 6.10053870246291332635e-03,
    -1.40346469989232843813e-03, 3.15632070903625950361e-04], [-1.47587722994593911752e-01, 1.79706750811820387126e-02, -3.68452016781138256760e-03,
    8.81081882437654011382e-04, -3.12754168375120860518e-04],
    [6.46249402391333854778e-02, -1.03142241298341437450e-02, 2.25964780900612472250e-03,
    -5.38595305356740546715e-04, 3.35529192635519073543e-04]];
  const LU = [-7.72156649015328655494e-02, 6.32827064025093366517e-01, 1.45492250137234768737e+00,
    9.77717527963372745603e-01, 2.28963728064692451092e-01, 1.33810918536787660377e-02];
  const LV = [1, 2.45597793713041134822e+00, 2.12848976379893395361e+00, 7.69285150456672783825e-01,
    1.04222645593369134254e-01, 3.21709242282423911810e-03];
  const LS = [-7.72156649015328655494e-02, 2.14982415960608852501e-01, 3.25778796408930981787e-01,
    1.46350472652464452805e-01, 2.66422703033638609560e-02, 1.84028451407337715652e-03,
    3.19475326584100867617e-05];
  const LR = [1, 1.39200533467621045958e+00, 7.21935547567138069525e-01, 1.71933865632803078993e-01,
    1.86459191715652901344e-02, 7.77942496381893596434e-04, 7.32668430744625636189e-06];
  const LW = [4.18938533204672725052e-01, 8.33333333333329678849e-02, -2.77777777728775536470e-03,
    7.93650558643019558500e-04, -5.95187557450339963135e-04, 8.36339918996282139126e-04,
    -1.63092934096575273989e-03];
  const [TC, TF, TT] = [1.46163214496836224576e+00, -1.21486290535849611461e-01, -3.63867699703950536541e-18];
  const gammaln = (x) => {
    if (Number.isNaN(x)) return NaN;
    if (x === 0 || x === Infinity) return Infinity;
    if (x < 2 ** -56) return -Math.log(x);
    if (x === 1 || x === 2) return 0;
    if (x < 2) {
      let r = 0;
      let y;
      let part;
      // Three ranges of x, or of x + 1 for a small x: near 2, near the minimum of gamma, near 1.
      if (x < 0.9) {
        r = -Math.log(x);
        [y, part] = x >= 0.7316 ? [1 - x, 0] : x >= 0.23164 ? [x - (TC - 1), 1] : [x, 2];
      } else [y, part] = x >= 1.7316 ? [2 - x, 0] : x >= 1.23 ? [x - TC, 1] : [x - 1, 2];
      if (part === 0) {
        const z = y * y;
        return r + (y * poly(z, LA[0]) + z * poly(z, LA[1]) - y / 2);
      }
      if (part === 1) {
        const z = y * y;
        const w = z * y;
        const p = z * poly(w, LT[0]) - (TT - w * (poly(w, LT[1]) + y * poly(w, LT[2])));
        return r + (TF + p);
      }
      return r + ((y * poly(y, LU)) / poly(y, LV) - y / 2);
    }
    if (x < 8) {
      const i = Math.floor(x);
      const y = x - i;
      const r = y / 2 + (y * poly(y, LS)) / poly(y, LR);
      let z = 1;
      for (let k = i - 1; k >= 2; k--) z *= y + k;
      return i > 2 ? r + Math.log(z) : r;
    }
    if (x < 2 ** 56) {
      const z = 1 / x;
      return (x - 0.5) * (Math.log(x) - 1) + (LW[0] + z * poly(z * z, LW.slice(1)));
    }
    return x * (Math.log(x) - 1);
  };

  // ----- gamma and beta -----
  // n! for n up to 170, each rounded once from the exact whole number.
  const FACT = [1];
  for (let n = 1, f = 1n; n <= 170; n++) {
    f *= BigInt(n);
    FACT.push(Number(f));
  }
  const factorial = (n) => (n > 170 ? Infinity : FACT[n]);

  // b_tgamma.c: gamma on [1.066, 2.066] is A0 + z^2 P(z) / Q(z), with z the distance from the minimum. Gives two doubles.
  const X0 = 4.6163214496836236e-1;
  const LEFT = 1.0661242449683624;
  const A0 = [8.8560319441088875e-1, -4.9642368725563397e-17];
  const GP = [6.2138957182182086e-1, 2.6575719865153347e-1, 5.5385944642991746e-3, 1.3845669830409657e-3, 2.4065995003271137e-3];
  const GQ = [1.4501953125, 1.0625852194801617, -2.0747456194385994e-1, -1.4673413178200542e-1, 3.0787817615617552e-2,
    5.1244934798066622e-3, -1.7601274143166700e-3, 9.3502102357378894e-5, 6.1327550747244396e-6];
  const middle = (z, c) => {
    const p = poly(z, GP) / poly(z, GQ);
    const [s, se] = twoProduct(z, z);
    const [t, te] = twoProduct(s, p);
    const [h, l] = twoSum(A0[0], t);
    return twoSum(h, l + (te + (se + 2 * z * c) * p + A0[1]));
  };
  // Positive numbers here are [h, l, e] = (h + l) 2^e with 1 <= h < 2, so no product overflows.
  const scaled = (h, l = 0) => {
    const [m, e] = frexp(h);
    return [m, e < -1000 ? 0 : l / 2 ** e, e];
  };
  const divide = ([ah, al, ae], [bh, bl, be]) => {
    const q = ah / bh;
    const [p, pe] = twoProduct(q, bh);
    const [h, l] = twoSum(q, ((ah - p) - pe + al - q * bl) / bh);
    return h < 1 ? [2 * h, 2 * l, ae - be - 1] : [h, l, ae - be];
  };
  const value = ([h, l, e]) => {
    const y = h + l;
    if (e > 1023) return Infinity;
    return e >= -1022 ? y * 2 ** e : e < -1080 ? 0 : (y * 2 ** (e + 100)) * 2 ** -100;
  };
  // The product of the factors of gamma's recurrence, up to 186 of them, as [h, l, e, sign]. Going up the factors are
  // x - 1, x - 2 ... x - n, each exact. Going down they are |x|, |x + 1| ... |x + n - 1|, each with the error of its
  // sum, and sign is -1 when an odd number of them is negative. Each step is ddMul(product, scaled(factor)), written
  // out in plain numbers and in the same order, so the bits are the same and no array is made at each factor: with
  // them gamma of a million values took 12 s.
  const TINY = 2 ** -1022;
  const HALVES = [1, 0.5, 0.25, 0.125, 0.0625, 0.03125, 0.015625, 0.0078125];
  const chain = (x, n, up) => {
    let ph = 1;
    let pl = 0;
    let pe = 0;
    let sign = 1;
    for (let k = up ? 1 : 0; up ? k <= n : k < n; k++) {
      let h = x - k;
      let l = 0;
      if (!up) {
        // twoSum(x, k).
        const s = x + k;
        const v = s - x;
        h = s;
        l = (x - (s - v)) + (k - v);
        if (h < 0) {
          sign = -sign;
          h = -h;
          l = -l;
        }
      }
      // scaled: h = bh 2^be with 1 <= bh < 2, as frexp gives it. Most factors are from 1 to 256, where the power of 2
      // comes from a few comparisons, and a product by a power of 2 is exact.
      let bh;
      let be;
      if (h >= 1 && h < 256) {
        be = h < 16 ? (h < 4 ? (h < 2 ? 0 : 1) : (h < 8 ? 2 : 3)) : (h < 64 ? (h < 32 ? 4 : 5) : (h < 128 ? 6 : 7));
        bh = h * HALVES[be];
      } else {
        let y = h;
        let shift = 0;
        if (y < TINY) { y *= 2 ** 64; shift = 64; }
        view.setFloat64(0, y);
        const hi = view.getUint32(0);
        view.setUint32(0, (hi & 0x800fffff) | (1023 << 20));
        bh = view.getFloat64(0);
        be = ((hi >>> 20) & 0x7ff) - 1023 - shift;
      }
      const bl = be < -1000 ? 0 : l === 0 ? l : l / 2 ** be;
      // twoProduct(ph, bh), with Dekker's split of each side.
      const p = ph * bh;
      const ca = 134217729 * ph;
      const ah = ca - (ca - ph);
      const al = ph - ah;
      const cb = 134217729 * bh;
      const bhh = cb - (cb - bh);
      const bhl = bh - bhh;
      const err = ((ah * bhh - p) + ah * bhl + al * bhh) + al * bhl;
      // twoSum(p, err + (ph bl + pl bh)).
      const b = err + (ph * bl + pl * bh);
      const s = p + b;
      const v = s - p;
      ph = s;
      pl = (p - (s - v)) + (b - v);
      pe += be;
      if (ph >= 2) { ph /= 2; pl /= 2; pe += 1; }
    }
    return [ph, pl, pe, sign];
  };
  // |gamma(x)| in that form and its sign, for a finite x that is not 0 or a negative whole number.
  const wide = (x) => {
    let [t, c] = [x, 0];
    let sign = 1;
    let up = [1, 0, 0];
    let down = [1, 0, 0];
    if (x >= LEFT + 1) {
      // gamma(x) = (x - 1) (x - 2)... gamma(t).
      const n = Math.floor(x - LEFT);
      up = chain(x, n, true);
      t = x - n;
    } else if (x < LEFT) {
      // gamma(x) = gamma(t) / (x (x + 1)...).
      const n = Math.ceil(LEFT - x);
      down = chain(x, n, false);
      sign = down[3];
      [t, c] = twoSum(x, n);
    }
    let g = [1, 0, 0];
    if (t !== 1 && t !== 2 || c) {
      const [z, ze] = twoSum(t - 1, -X0);
      g = scaled(...middle(z, ze + c));
    }
    return [divide(ddMul(up, g), down), sign];
  };
  const gamma = (x) => {
    if (Number.isNaN(x)) return NaN;
    // gamma is Inf at 0, at -0 and at -Inf, as MATLAB.
    if (x === 0 || x === -Infinity) return Infinity;
    if (x > 171.7) return Infinity;
    if (Number.isInteger(x)) return x < 0 ? Infinity : FACT[x - 1];
    if (x < -185) return Math.ceil(x) % 2 === 0 ? -0 : 0;
    const [g, sign] = wide(x);
    return sign * value(g);
  };

  // The derivative of gammaln, for x > 0. A few digits are enough.
  const slope = (x) => {
    let s = 0;
    for (; x < 6; x++) s -= 1 / x;
    return s + Math.log(x) - 1 / (2 * x) - 1 / (12 * x * x);
  };
  // log(1 + x) - x for 0 <= x <= 1, by the series of 2 atanh(r) with r = x / (2 + x).
  const logLess = (x) => {
    const r = x / (2 + x);
    let s = 0;
    for (let k = 39; k >= 3; k -= 2) s = s * r * r + 2 / k;
    return s * r * r * r - r * x;
  };
  const beta = (z, y) => {
    if (Number.isNaN(z) || Number.isNaN(y)) return NaN;
    const [a, b] = z > y ? [z, y] : [y, z];
    if (b === 0) return a === 0 || a === Infinity ? NaN : Infinity;
    // An infinite value gives NaN, as MATLAB: the limit is 0.
    if (a === Infinity) return NaN;
    // s + err is a + b.
    const [s, err] = twoSum(a, b);
    if (s <= 1000) {
      const q = divide(ddMul(wide(a)[0], wide(b)[0]), wide(s)[0]);
      return value([q[0], q[1] - q[0] * (err * slope(s)), q[2]]);
    }
    // Past 1000 for both, beta is below the smallest double.
    if (b > 1000) return 0;
    // gamma(a) / gamma(s) by Stirling's formula, as s^-b exp(-t), without the large terms that cancel.
    const w = (x) => 1 / (12 * x) - 1 / (360 * x * x * x);
    const t = a * logLess(b / a) - Math.log1p(b / a) / 2 + (w(s) - w(a)) + (b * err) / s;
    // s^-b in equal parts, none of them too small for a double.
    let parts = 1;
    while ((b * Math.log2(s)) / parts > 1000) parts *= 2;
    const root = scaled(s ** (-b / parts));
    let g = ddMul(wide(b)[0], scaled(Math.exp(-t)));
    for (let k = 0; k < parts; k++) g = ddMul(g, root);
    return value(g);
  };

  // ----- tanh -----
  // tanh(x) from t = expm1(2 |x|), in the ranges of fdlibm's s_tanh.c: x itself below 2^-28, t / (t + 2) below 1,
  // 1 - 2 / (t + 2) below 22, and 1 from there on. Below 1, fdlibm rounds the sum and the quotient. With the error of
  // expm1 that is 2 ULP from the exact value in 1 case in 200, and Math.tanh gives the same. Here t + 2 is kept in two
  // doubles and the quotient is corrected by its exact remainder, so only the error of expm1 is left: 1 ULP at most
  // in 60,000 random values, with 85 in 100 rounded correctly, where Math.tanh has 72.
  const tanh = (x) => {
    const a = Math.abs(x);
    if (!(a < 22)) return Number.isNaN(x) ? x : Math.sign(x);
    if (a < 2 ** -28) return x;
    const t = Math.expm1(2 * a);
    let z;
    if (a < 1) {
      const [s, e] = twoSum(t, 2);
      const q = t / s;
      const [p, pe] = twoProduct(q, s);
      z = q + ((t - p) - pe - q * e) / s;
    } else z = 1 - 2 / (t + 2);
    return x < 0 ? -z : z;
  };

  A.special = { gamma, gammaln, beta, erf, erfc, erfinv, wichura, factorial, tanh };
})(globalThis.Alisti = globalThis.Alisti || {});
