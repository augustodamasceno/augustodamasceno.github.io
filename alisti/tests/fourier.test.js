/*
  Alisti Fourier Battery

  Copyright (c) 2026, Augusto Damasceno.
  All rights reserved.

  SPDX-License-Identifier: BSD-2-Clause
*/
/* Battery for alisti/src/fourier.js. Output: fourier.json. Checked by test_fourier.py.
 * turn: cos and sin of 2 pi num / den. lane: the transform of one lane, forward and back. call: fft and ifft with
 * MATLAB's call forms, on matrices, with n and dim, and their errors. */
const F = Alisti.fourier;
const fail = (code) => { throw new Alisti.AlistiError(code, 0, ''); };
const uniform = (lo, hi) => lo + random() * (hi - lo);

for (const den of [1, 2, 3, 4, 5, 6, 7, 8, 12, 16, 24, 360, 1000]) {
  for (let num = 0; num < den; num++) record('turn', [num, den], F.turn(num, den).map(enc));
}
for (let k = 0; k < 3000; k++) {
  const den = pick([int(1, 100), int(1, 100000), int(1, 4000000)]);
  const num = int(0, den - 1);
  record('turn', [num, den], F.turn(num, den).map(enc));
}

// Lanes: every length up to 70, lengths around powers of 2, primes that go through Bluestein, and products of two
// primes above 32 (1369 = 37 × 37, 1517 = 37 × 41), which go through it too, alone or after a split in two (2738).
const LENGTHS = [...Array.from({ length: 70 }, (_, i) => i + 1), 96, 100, 121, 127, 128, 129, 243, 255, 256, 257, 343, 500,
  512, 1000, 1009, 1024, 1369, 1517, 2048, 2187, 2738, 4096];
for (const n of LENGTHS) {
  for (const real of [true, false]) {
    const value = () => (random() < 0.8 ? uniform(-1, 1) : pick([0, -0, 1, -1, 0.5, 1e10, 1e-10]));
    const re = Float64Array.from({ length: n }, value);
    const im = real ? new Float64Array(n) : Float64Array.from({ length: n }, value);
    const [fr, fi] = F.transform(re, im, -1);
    const [br, bi] = F.transform(re, im, 1);
    record('lane', { re: Array.from(re, enc), im: Array.from(im, enc) },
      { fft: [Array.from(fr, enc), Array.from(fi, enc)], back: [Array.from(br, enc), Array.from(bi, enc)] });
  }
}

// fft and ifft as the engine calls them.
const { Mat } = Alisti.matrix;
const mat = (r, c, f) => Alisti.matrix.tidy(new Mat(r, c, Float64Array.from({ length: r * c }, f)));
const cmat = (r, c) => Alisti.matrix.cplx(r, c, Float64Array.from({ length: r * c }, () => uniform(-5, 5)),
  Float64Array.from({ length: r * c }, () => uniform(-5, 5)));
const call = (name, args) => record('call', { name, args: args.map(enc) }, attempt(() => enc(F.fourier(name, args, fail))));
for (let k = 0; k < 300; k++) {
  const r = pick([0, 1, 1, 2, 3, 4, 5, 8]);
  const c = pick([0, 1, 1, 2, 3, 4, 6, 7]);
  const x = random() < 0.2 ? uniform(-5, 5) : random() < 0.5 ? mat(r, c, () => uniform(-5, 5)) : r * c ? cmat(r, c) : mat(r, c, () => 0);
  const name = pick(['fft', 'ifft']);
  const n = pick([undefined, undefined, 1, 2, 3, 5, 8, mat(0, 0, () => 0)]);
  const dim = pick([undefined, undefined, 1, 2]);
  const args = dim !== undefined ? [x, n === undefined ? mat(0, 0, () => 0) : n, dim] : n !== undefined ? [x, n] : [x];
  call(name, args);
}
for (const args of [[mat(1, 3, () => 1), 0], [mat(1, 3, () => 1), 2.5], [mat(1, 3, () => 1), -1], [mat(1, 3, () => 1), 2, 3],
  [mat(1, 3, () => 1), 2, 0], [mat(1, 3, () => 1), mat(1, 2, () => 1)], [mat(1, 3, () => 1), Infinity], [mat(1, 3, () => 1), NaN]]) {
  call('fft', args);
}

// ifft of a conjugate symmetric lane is real, so ifft(fft(x)) of a real x is real: it came back complex, with imaginary
// parts at the size of the rounding. ifft takes 'symmetric' or 'nonsymmetric' as its last value.
{
  const word = (s) => Alisti.matrix.text(s);
  for (const n of [1, 2, 3, 4, 5, 6, 7, 8, 12, 16, 17, 31, 32, 33, 37, 64, 74, 100, 127, 128, 255, 257, 1000]) {
    const x = mat(1, n, () => uniform(-5, 5));
    const X = F.fourier('fft', [x], fail);
    call('fft', [x]);
    call('ifft', [X]);
    call('ifft', [X, word('symmetric')]);
    call('ifft', [X, word('nonsymmetric')]);
    call('ifft', [F.fourier('fft', [mat(n, 1, () => uniform(-5, 5))], fail)]);
    call('ifft', [F.fourier('fft', [mat(3, n, () => uniform(-5, 5)), mat(0, 0, () => 0), 2], fail), mat(0, 0, () => 0), 2]);
  }
  for (let k = 0; k < 250; k++) {
    const r = pick([1, 1, 2, 3, 4, 5, 8]);
    const c = pick([1, 2, 3, 4, 6, 7, 9]);
    const x = random() < 0.5 ? mat(r, c, () => uniform(-5, 5)) : cmat(r, c);
    const n = pick([undefined, 1, 2, 3, 5, 8, 11]);
    const dim = pick([undefined, 1, 2]);
    const args = dim !== undefined ? [x, n === undefined ? mat(0, 0, () => 0) : n, dim] : n !== undefined ? [x, n] : [x];
    call('ifft', [...args, word(pick(['symmetric', 'symmetric', 'nonsymmetric']))]);
  }
  const x4 = mat(1, 4, (_, i) => i + 1);
  for (const args of [[x4, word('symmetric')], [x4, word('other')], [x4, word('symmetric'), 2], [x4, 2, 1, 5], [x4, Alisti.matrix.str('symmetric')], [x4, 4, word('symmetric')],
    [x4, 4, 2, word('symmetric')], [x4, 4, 2, word('nonsymmetric')], [x4, 4, 2, word('Symmetric')], [mat(1, 4, (_, i) => [1, 2, 3, 2][i])], [mat(1, 4, (_, i) => [1, 2, 3, 2.5][i])],
    [mat(1, 5, (_, i) => [1, 2, 3, 3, 2][i])], [mat(1, 1, () => 3)], [3], [3, word('symmetric')], [mat(0, 0, () => 0), word('symmetric')], [mat(1, 3, () => NaN), word('symmetric')],
    [mat(1, 3, (_, i) => [NaN, 1, 1][i])], [mat(1, 3, (_, i) => [1, Infinity, Infinity][i])]]) call('ifft', args);
  call('fft', [x4, word('symmetric')]);
  call('fft', [mat(1, 6, (_, i) => [0, 1, 0, -1, 0, 1][i])]);
}
