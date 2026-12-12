/*
  Alisti Random

  Copyright (c) 2026, Augusto Damasceno.
  All rights reserved.

  SPDX-License-Identifier: BSD-2-Clause
*/
/* Random numbers: the Mersenne Twister MT19937 (Matsumoto and Nishimura, 1998), as numpy.random.RandomState.
 * rng(s) is numpy.random.seed(s): init_genrand(s), from numpy/random/src/mt19937/mt19937.c (v2.5.5).
 * rand gives (a / 32 + b / 64) / 2^53 from two 32-bit draws, as numpy's random_sample and MATLAB's twister.
 * For s ≥ 1 MATLAB's rng(s) and rand give the same values. MATLAB's rng(0) is a special case (it means seed 5489);
 * Alisti follows NumPy. A new workspace starts at seed 0.
 * randn is NumPy's legacy normal: the polar method, which keeps the second value for the next call. It uses log,
 * so it may differ from NumPy in the last bit; rand never does.
 * Tests: alisti/tests/random.test.js and test_random.py. */
(function (A) {
  'use strict';
  const N = 624;
  const M = 397;

  const create = (seed = 0) => {
    const mt = new Uint32Array(N);
    let index = N;
    let gauss = null;
    const reseed = (s) => {
      mt[0] = s >>> 0;
      for (let i = 1; i < N; i++) {
        const x = mt[i - 1] ^ (mt[i - 1] >>> 30);
        mt[i] = (Math.imul(1812433253, x) + i) >>> 0;
      }
      index = N;
      gauss = null;
    };
    const twist = () => {
      for (let i = 0; i < N; i++) {
        const y = (mt[i] & 0x80000000) | (mt[(i + 1) % N] & 0x7fffffff);
        mt[i] = mt[(i + M) % N] ^ (y >>> 1) ^ (y & 1 ? 0x9908b0df : 0);
      }
      index = 0;
    };
    const next32 = () => {
      if (index >= N) twist();
      let y = mt[index++];
      y ^= y >>> 11;
      y ^= (y << 7) & 0x9d2c5680;
      y ^= (y << 15) & 0xefc60000;
      y ^= y >>> 18;
      return y >>> 0;
    };
    // A double in [0, 1) with 53 random bits.
    const rand = () => {
      const a = next32() >>> 5;
      const b = next32() >>> 6;
      return (a * 67108864 + b) / 9007199254740992;
    };
    const randn = () => {
      if (gauss !== null) {
        const g = gauss;
        gauss = null;
        return g;
      }
      let x1;
      let x2;
      let r2;
      do {
        x1 = 2 * rand() - 1;
        x2 = 2 * rand() - 1;
        r2 = x1 * x1 + x2 * x2;
      } while (r2 >= 1 || r2 === 0);
      const f = Math.sqrt((-2 * Math.log(r2)) / r2);
      gauss = f * x1;
      return f * x2;
    };
    reseed(seed);
    return { seed: reseed, rand, randn, next32 };
  };

  A.random = { create };
})(globalThis.Alisti = globalThis.Alisti || {});
