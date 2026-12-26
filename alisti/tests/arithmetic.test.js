/*
  Alisti Arithmetic Battery

  Copyright (c) 2026, Augusto Damasceno.
  All rights reserved.

  SPDX-License-Identifier: BSD-2-Clause
*/
/* Battery for alisti/src/arithmetic.js. Output: arithmetic.json. Checked by test_arithmetic.py. */
const A = Alisti.arithmetic;
const BINARY = ['add', 'sub', 'mul', 'div', 'pow'];

// Every pair of special values, for each operation.
for (const fn of BINARY) for (const x of SPECIAL) for (const y of SPECIAL) record(fn, [enc(x), enc(y)], enc(A[fn](x, y)));
for (const fn of ['neg', 'pos']) for (const x of SPECIAL) record(fn, [enc(x)], enc(A[fn](x)));

// Random doubles: half from 64 random bits, half written in decimal.
const value = () => (random() < 0.5 ? anyDouble() : Number(decimal()) * pick([1, -1]));
for (const fn of ['add', 'sub', 'mul', 'div']) {
  for (let n = 0; n < 600; n++) {
    const x = value();
    // Near values too, where subtraction cancels.
    const y = n % 4 === 0 ? x * (1 + (random() - 0.5) * 1e-12) : value();
    record(fn, [enc(x), enc(y)], enc(A[fn](x, y)));
  }
}
for (const fn of ['neg', 'pos']) for (let n = 0; n < 200; n++) { const x = value(); record(fn, [enc(x)], enc(A[fn](x))); }

// pow: random doubles, bases near 1, whole exponents, negative bases and results near overflow.
for (let n = 0; n < 600; n++) { const x = value(); const y = value(); record('pow', [enc(x), enc(y)], enc(A.pow(x, y))); }
for (let n = 0; n < 600; n++) { const x = random() * 100; const y = (random() - 0.5) * 300; record('pow', [enc(x), enc(y)], enc(A.pow(x, y))); }
for (let n = 0; n < 300; n++) { const x = 1 + (random() - 0.5) * 1e-6; const y = (random() - 0.5) * 1e9; record('pow', [enc(x), enc(y)], enc(A.pow(x, y))); }
for (let n = 0; n < 300; n++) { const x = (random() - 0.5) * 40; const y = int(-60, 60); record('pow', [enc(x), enc(y)], enc(A.pow(x, y))); }
for (let n = 0; n < 200; n++) { const x = 1 + random() * 9; const y = 1023 / Math.log2(x) + (random() - 0.5) * 2; record('pow', [enc(x), enc(y)], enc(A.pow(x, y))); }

// Exponents 2 and 0.5, which have an exact rule: random bases, and three where glibc's pow is one ULP from x * x.
for (const x of [1.9916433181962312, -1.9916433181962312, 0.5020979765554065]) record('pow', [enc(x), enc(2)], enc(A.pow(x, 2)));
for (let n = 0; n < 2000; n++) { const x = Math.exp((random() - 0.5) * 40) * pick([1, 1, -1]); record('pow', [enc(x), enc(2)], enc(A.pow(x, 2))); }
for (let n = 0; n < 2000; n++) { const x = Math.exp((random() - 0.5) * 40); record('pow', [enc(x), enc(0.5)], enc(A.pow(x, 0.5))); }
for (const x of SPECIAL) for (const y of [2, 0.5]) record('pow', [enc(x), enc(y)], enc(A.pow(x, y)));
