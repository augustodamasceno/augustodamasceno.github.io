/*
  Alisti Complex Battery

  Copyright (c) 2026, Augusto Damasceno.
  All rights reserved.

  SPDX-License-Identifier: BSD-2-Clause
*/
/* Battery for alisti/src/complex.js. Output: complex.json. Checked by test_complex.py.
 * Each case: { fn, in: [re, im] or [re, im, re2, im2], out: [re, im] or a number }. */
const C = Alisti.complex;
const UNARY = ['sqrt', 'exp', 'log', 'log10', 'log2', 'sin', 'cos', 'tan', 'sinh', 'cosh', 'tanh', 'abs', 'angle',
  'asin', 'acos', 'atan', 'asinh', 'acosh', 'atanh', 'expm1', 'log1p'];
const BINARY = ['add', 'sub', 'mul', 'div', 'pow'];
const out = (z) => (typeof z === 'number' ? enc(z) : z.map(enc));

const uniform = (lo, hi) => lo + random() * (hi - lo);
// Every scale, near 0, near 1, near the overflow of exp and cosh (709, 710), and past it.
const part = () => {
  switch (int(0, 9)) {
    case 0: return uniform(-10, 10);
    case 1: return 10 ** uniform(-300, 300) * pick([1, -1]);
    case 2: return uniform(-1, 1) * 10 ** int(-8, 0);
    case 3: return pick([1, -1]) * (1 + uniform(-1e-6, 1e-6));
    case 4: return pick([1, -1]) * uniform(700, 1500);
    case 5: return pick([1, -1]) * uniform(340, 370);
    case 6: return pick(SPECIAL);
    case 7: return int(-20, 20);
    case 8: return 10 ** uniform(-320, -300) * pick([1, -1]);
    default: return uniform(-1e5, 1e5);
  }
};
// Every pair of these: zeros of both signs, small and large, infinity and NaN.
const GRID = [0, -0, 1, -1, 0.5, -2.5, Math.PI, 1e-310, -1e-310, 1e300, -1e300, 710, -710, 800, -1500, 360,
  Number.MAX_VALUE, 2.2250738585072014e-308, Infinity, -Infinity, NaN];

for (const fn of UNARY) {
  for (const a of GRID) for (const b of GRID) record(fn, [enc(a), enc(b)], out(C[fn](a, b)));
  for (let k = 0; k < 1500; k++) {
    const a = part();
    const b = part();
    record(fn, [enc(a), enc(b)], out(C[fn](a, b)));
  }
}
// The inverse functions: each region of glibc's kernel. Near ±1 and ±i, |z| near 1, a tiny part beside one near 1,
// and parts past 1 / eps and 16 / eps, where the kernel stops squaring.
const near = () => pick([1, -1]) * pick([1 + uniform(-1, 1) * 2 ** -int(1, 60), 1, 0.5 + uniform(0, 1), 1 + uniform(0, 0.5),
  uniform(0, 1.6)]);
const tiny = () => pick([1, -1]) * pick([0, 2 ** -int(50, 1074), uniform(0, 2 ** -int(1, 30)), 2 ** -53 / 8 * uniform(0.5, 2)]);
const huge = () => pick([1, -1]) * 2 ** uniform(51, 60);
const circle = () => {
  const t = uniform(-Math.PI, Math.PI);
  const r = 1 + uniform(-1, 1) * 2 ** -int(1, 52);
  return [r * Math.cos(t), r * Math.sin(t)];
};
for (const fn of ['asin', 'acos', 'atan', 'asinh', 'acosh', 'atanh', 'expm1', 'log1p']) {
  for (let k = 0; k < 3000; k++) {
    const [a, b] = pick([() => [near(), tiny()], () => [tiny(), near()], () => [near(), near()], circle,
      () => [huge(), part()], () => [part(), huge()], () => [tiny(), tiny()]])();
    record(fn, [enc(a), enc(b)], out(C[fn](a, b)));
  }
}
// The exponent of pow: whole numbers up to 120 (the products), halves, and any number.
const exponent = () => pick([int(-120, 120), int(-10, 10) + 0.5, part(), uniform(-3, 3)]);
for (const fn of BINARY) {
  const SMALL = [0, -0, 1, -1, 2, -0.5, 1e300, Infinity, -Infinity, NaN];
  for (const a of SMALL) for (const b of SMALL) for (const c of SMALL) for (const d of SMALL) {
    record(fn, [enc(a), enc(b), enc(c), enc(d)], out(C[fn](a, b, c, d)));
  }
  for (let k = 0; k < 3000; k++) {
    const a = part();
    const b = part();
    const c = fn === 'pow' ? exponent() : part();
    const d = fn === 'pow' ? pick([0, 0, part(), uniform(-2, 2)]) : part();
    record(fn, [enc(a), enc(b), enc(c), enc(d)], out(C[fn](a, b, c, d)));
  }
  // Values near each other, where a - b cancels and a / b is near 1.
  for (let k = 0; k < 500; k++) {
    const a = part();
    const b = part();
    const c = a * (1 + uniform(-1e-12, 1e-12));
    const d = b * (1 + uniform(-1e-12, 1e-12));
    record(fn, [enc(a), enc(b), enc(c), enc(d)], out(C[fn](a, b, c, d)));
  }
}
// fma(a, b, c) in software, against C's fma: q * q + 1 as abs uses it, and products near -c, where it matters most.
for (let k = 0; k < 4000; k++) {
  const q = pick([random(), random() * 2 ** -int(0, 60), 1 - random() * 2 ** -int(20, 52)]);
  const [a, b, c] = pick([[q, q, 1], [uniform(-10, 10), uniform(-10, 10), uniform(-100, 100)]]);
  const c2 = k % 3 === 0 ? -(a * b) : c;
  record('fma', [enc(a), enc(b), enc(c2)], enc(C.fma(a, b, c2)));
}
// Data functions on complex matrices (data.js complexOf), against NumPy's: sum is pairwise as NumPy's, in blocks of 8
// past 8 values; the other functions go value by value. Lengths around NumPy's block sizes, and both dims.
const D = Alisti.data;
const cvalue = () => (random() < 0.9 ? uniform(-10, 10) : pick([0, -0, 1e300, -1e-300, 0.1, Infinity, NaN]));
const cmat = (rows, cols) => Alisti.matrix.cplx(rows, cols, Float64Array.from({ length: rows * cols }, cvalue),
  Float64Array.from({ length: rows * cols }, cvalue));
const SHAPES = [];
for (const n of [1, 2, 3, 4, 5, 7, 8, 9, 15, 16, 17, 31, 32, 33, 63, 64, 65, 100, 127, 128, 129, 200, 257, 513, 1000]) {
  SHAPES.push([1, n], [n, 1]);
}
for (let k = 0; k < 40; k++) SHAPES.push([int(1, 9), int(1, 9)]);
SHAPES.push([70, 3], [3, 70], [130, 2], [2, 130]);
for (const [rows, cols] of SHAPES) {
  for (const name of ['sum', 'prod', 'mean', 'cumsum', 'cumprod', 'diff']) {
    for (const dim of [1, 2]) {
      const v = cmat(rows, cols);
      record('data', [name, enc(v), dim], enc(D.complexOf(name, v, dim, 1)));
    }
  }
}
// sort, max and min of complex matrices: MATLAB's order, by abs, then angle. Parts from a small set, so that many
// values tie in abs (3 + 4i, 5, -4 - 3i...) or in both, and NaN in either part.
const TIES = [0, -0, 1, -1, 3, -3, 4, -4, 5, -5, 0.5, NaN];
const tmat = (rows, cols) => Alisti.matrix.cplx(rows, cols, Float64Array.from({ length: rows * cols }, () => pick(TIES)),
  Float64Array.from({ length: rows * cols }, () => (random() < 0.3 ? 0 : pick(TIES))));
for (const [rows, cols] of SHAPES.slice(0, 60)) {
  for (const name of ['csort', 'csort_down', 'cmax', 'cmin']) {
    for (const dim of [1, 2]) {
      const v = random() < 0.7 ? tmat(rows, cols) : cmat(rows, cols);
      if (!Alisti.matrix.isComplex(v)) continue;
      const out = name === 'csort_down' ? D.csort(v, dim, true) : D[name](v, dim);
      record('order', [name, enc(v), dim], out.map(enc));
    }
  }
}
// var, std, median, trapz and find of complex matrices: var and trapz against numpy.var and numpy.trapezoid on
// complex128, median against oracle.py's reference (MATLAB's order), find against numpy.flatnonzero. Values with ties
// and zeros come from TIES half of the time.
const steps = (n) => Float64Array.from({ length: n }, (_, k) => k + (random() < 0.5 ? random() : 0));
for (const [rows, cols] of SHAPES) {
  for (const dim of [1, 2]) {
    const v = random() < 0.5 ? tmat(rows, cols) : cmat(rows, cols);
    if (!Alisti.matrix.isComplex(v)) continue;
    const len = dim === 1 ? rows : cols;
    for (const w of [0, 1]) record('stats', ['var', enc(v), dim, w], enc(D.cvariance(v, w, dim)));
    record('stats', ['median', enc(v), dim, 0], enc(D.cmedian(v, dim)));
    record('stats', ['trapz', enc(v), dim, null], enc(D.ctrapz(v, dim)));
    const h = pick([0.5, 2, 0.1, -1]);
    record('stats', ['trapz', enc(v), dim, h], enc(D.ctrapz(v, dim, h)));
    const xs = Alisti.matrix.tidy(new Alisti.matrix.Mat(1, len, steps(len)));
    if (len > 1) record('stats', ['trapz', enc(v), dim, enc(xs)], enc(D.ctrapz(v, dim, xs)));
    const xm = Alisti.matrix.tidy(new Alisti.matrix.Mat(rows, cols, Float64Array.from({ length: rows * cols }, () => uniform(-3, 3))));
    if (len > 1 && rows > 1 && cols > 1) record('stats', ['trapz', enc(v), dim, enc(xm)], enc(D.ctrapz(v, dim, xm)));
  }
  const v = tmat(rows, cols);
  if (Alisti.matrix.isComplex(v)) record('stats', ['find', enc(v), 0, null], D.cfind(v).map(enc));
}
