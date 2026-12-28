/*
  Alisti Numbers

  Copyright (c) 2026, Augusto Damasceno.
  All rights reserved.

  SPDX-License-Identifier: BSD-2-Clause
*/
/* Calls of the special functions (gamma, gammaln, beta, erf, erfc, erfinv, worked out in special.js) and of whole
 * numbers (factorial, nchoosek, primes, isprime, factor, perms). Names and call forms are MATLAB's. Whole numbers are
 * exact, and a result past 2^53 is the exact one rounded once. Needs matrix.js and special.js.
 * Tests: alisti/tests/numbers.test.js and test_numbers.py, against the exact value, Python's math and itertools. */
(function (A) {
  'use strict';
  const M = () => A.matrix;
  // [fewest, most] values of each function.
  const FUNCTIONS = {
    gamma: [1, 1], gammaln: [1, 1], beta: [2, 2], erf: [1, 1], erfc: [1, 1], erfinv: [1, 1], factorial: [1, 1],
    nchoosek: [2, 2], primes: [1, 1], isprime: [1, 1], factor: [1, 1], perms: [1, 1],
  };
  // The largest n of primes(n): there are 1000000 primes up to 15485863, as many as a matrix holds.
  const SIEVE = 15485866;
  const FLINT = 2 ** 53;

  // a^e mod n, on whole numbers of any size.
  const power = (a, e, n) => {
    let r = 1n;
    for (a %= n; e > 0n; e >>= 1n) {
      if (e & 1n) r = (r * a) % n;
      a = (a * a) % n;
    }
    return r;
  };
  // Miller-Rabin with the first 12 primes as bases, which is a proof for every n below 3.1e23 (Sorenson and Webster).
  const BASES = [2, 3, 5, 7, 11, 13, 17, 19, 23, 29, 31, 37];
  const isPrime = (n) => {
    if (n < 2) return false;
    for (const p of BASES) if (n % p === 0) return n === p;
    if (n < 41 * 41) return true;
    const N = BigInt(n);
    let d = N - 1n;
    let twos = 0;
    while (!(d & 1n)) { d >>= 1n; twos++; }
    return BASES.every((b) => {
      let x = power(BigInt(b), d, N);
      if (x === 1n || x === N - 1n) return true;
      for (let k = 1; k < twos; k++) {
        x = (x * x) % N;
        if (x === N - 1n) return true;
      }
      return false;
    });
  };
  // The sieve of Eratosthenes on odd numbers.
  const primes = (n) => {
    if (n < 2) return [];
    const half = Math.floor((n - 1) / 2);              // place k holds 2k + 1
    const out = new Uint8Array(half + 1);
    for (let k = 1; 2 * k * (k + 1) <= half; k++) {
      if (!out[k]) for (let j = 2 * k * (k + 1); j <= half; j += 2 * k + 1) out[j] = 1;
    }
    const list = [2];
    for (let k = 1; k <= half; k++) if (!out[k]) list.push(2 * k + 1);
    return list;
  };
  // By trial division. 0 and 1 have no prime factors and come back as they are.
  const factor = (n) => {
    if (n < 4 || (n > 1e6 && isPrime(n))) return [n];
    const list = [];
    for (const p of [2, 3]) while (n % p === 0) { list.push(p); n /= p; }
    for (let p = 5; p * p <= n; p += p % 6 === 5 ? 2 : 4) {
      if (n % p) continue;
      while (n % p === 0) { list.push(p); n /= p; }
      if (n > 1e9 && isPrime(n)) break;
    }
    if (n > 1) list.push(n);
    return list;
  };
  // How many ways to choose k of n, as an exact whole number.
  const choose = (n, k) => {
    const few = Math.min(k, n - k);
    let r = 1n;
    // Each step gives a whole number. Past 2^1024 the result is Inf whatever comes next, since it only grows.
    for (let i = 1; i <= few; i++) {
      r = (r * BigInt(n - few + i)) / BigInt(i);
      if (i % 64 === 0 && r > 1n << 1024n) return Infinity;
    }
    return Number(r);
  };
  // The places of each choice of k among n, from 0, in order.
  const choices = (n, k) => {
    const rows = [];
    const at = Array.from({ length: k }, (_, i) => i);
    for (;;) {
      for (const p of at) rows.push(p);
      let i = k - 1;
      while (i >= 0 && at[i] === n - k + i) i--;
      if (i < 0) return rows;
      at[i]++;
      for (let j = i + 1; j < k; j++) at[j] = at[j - 1] + 1;
    }
  };
  // The places of each order of n values, the last order first, as MATLAB.
  const orders = (n) => {
    const at = Array.from({ length: n }, (_, i) => n - 1 - i);
    const rows = [];
    for (;;) {
      for (const p of at) rows.push(p);
      let i = n - 2;
      while (i >= 0 && at[i] < at[i + 1]) i--;
      if (i < 0) return rows;
      let j = n - 1;
      while (at[j] > at[i]) j--;
      [at[i], at[j]] = [at[j], at[i]];
      const end = at.splice(i + 1).reverse();
      for (const p of end) at.push(p);
    }
  };

  // The outputs of a call. bad(code, text, count) stops with that error.
  const run = (name, args, bad) => {
    const mm = M();
    const S = A.special;
    for (const v of args) {
      if (mm.isFn(v)) bad('fnop');
      if (mm.isCell(v)) bad('cellop');
      if (mm.isStruct(v)) bad('structop');
      if (mm.isStr(v)) bad('strop');
    }
    // The real numbers of a value. Text is not a number here.
    const real = (v) => {
      if (mm.isChar(v)) bad('text');
      if (mm.isComplex(v)) bad('realonly');
      return mm.values(v);
    };
    const shaped = (v, data) => {
      const [r, c] = mm.shape(v);
      return mm.tidy(new mm.Mat(r, c, Float64Array.from(data)));
    };
    const whole = (x, most = FLINT) => {
      if (!(Number.isInteger(x) && x >= 0)) bad('wholenum');
      if (x > most) bad('wholebig', name, most);
      return x;
    };
    const one = (v, most) => {
      const d = real(v);
      if (mm.numel(v) !== 1) bad('scalar');
      return whole(d[0], most);
    };
    // Rows of places in v, with the type of v.
    const rows = (v, places, count, width) => {
      if (mm.isComplex(v)) return mm.narrow(mm.gather(new mm.Mat(count, width, Float64Array.from(places, (p) => p + 1)), v));
      const d = mm.values(v);
      const out = new mm.Mat(count, width, Float64Array.from(places, (p) => d[p]));
      return mm.isChar(v) || mm.isLogical(v) ? mm.like(v, out) : mm.tidy(out);
    };
    switch (name) {
      case 'gammaln': {
        const d = real(args[0]);
        if (d.some((x) => x < 0)) bad('negative');
        return shaped(args[0], Array.from(d, S.gammaln));
      }
      case 'beta': {
        const [z, w] = args.map(real);
        const [a, b] = args.map(mm.numel);
        if (z.some((x) => x < 0) || w.some((x) => x < 0)) bad('negative');
        if (a !== 1 && b !== 1 && mm.shape(args[0]).join() !== mm.shape(args[1]).join()) {
          // A row and a column, or a vector and a matrix, go value by value, as MATLAB.
          const wide = mm.map2(() => 0, args[0], args[1]);
          if (wide === null) bad('distsize');
          if (wide === 'big') bad('big', name, mm.MAX);
          return run(name, args.map((v) => mm.map2((x, y) => y, wide, v)), bad);
        }
        const long = a === 1 ? w : z;
        return shaped(a === 1 ? args[1] : args[0], Array.from(long, (_, k) => S.beta(z[a === 1 ? 0 : k], w[b === 1 ? 0 : k])));
      }
      case 'factorial': return shaped(args[0], Array.from(real(args[0]), (n) => (n === Infinity ? n : S.factorial(whole(n)))));
      case 'isprime': return mm.toLogical(shaped(args[0], Array.from(real(args[0]), (n) => (isPrime(whole(n)) ? 1 : 0))));
      case 'primes': {
        // primes(2.5) is primes(2), and below 2 there are none.
        const top = mm.numel(args[0]) === 1 ? Math.max(Math.floor(real(args[0])[0]), 0) : NaN;
        const list = primes(Number.isNaN(top) ? one(args[0], SIEVE) : one(top, SIEVE));
        // primes(true) has no primes, and they are logical, as MATLAB.
        if (mm.isLogical(args[0])) return new mm.Mat(1, 0, new Float64Array(0), false, true);
        return list.length ? mm.tidy(mm.row(Float64Array.from(list))) : new mm.Mat(1, 0, new Float64Array(0));
      }
      case 'factor': return mm.tidy(mm.row(Float64Array.from(factor(one(args[0])))));
      case 'nchoosek': {
        const [v, count] = args;
        const k = one(count);
        if (mm.numel(v) === 1) {
          const n = one(v);
          if (k > n) bad('choose');
          return choose(n, k);
        }
        const n = mm.numel(v);
        if (!mm.isVector(v)) bad('vector');
        if (k > n) return rows(v, [], 0, k);
        if (choose(n, k) * Math.max(k, 1) > mm.MAX) bad('big', '', mm.MAX);
        return rows(v, choices(n, k), choose(n, k), k);
      }
      case 'perms': {
        // The values of a matrix, down its columns.
        const v = mm.isMat(args[0]) && !mm.isVector(args[0]) && mm.numel(args[0]) ? mm.reshape(args[0], 1, mm.numel(args[0])) : args[0];
        const n = mm.numel(v);
        if (S.factorial(n) * n > mm.MAX) bad('big', '', mm.MAX);
        return rows(v, n ? orders(n) : [], S.factorial(n), n);
      }
      default: return shaped(args[0], Array.from(real(args[0]), S[name]));
    }
  };

  A.numbers = { FUNCTIONS, run };
})(globalThis.Alisti = globalThis.Alisti || {});
