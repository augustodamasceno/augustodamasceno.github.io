/*
  Alisti Signals Tests

  Copyright (c) 2026, Augusto Damasceno.
  All rights reserved.

  SPDX-License-Identifier: BSD-2-Clause
*/
/* Cases for alisti/src/signal.js, checked by test_signal.py. Lines of the command line, each list in its own workspace. */
const { evaluate } = Alisti.engine;
const session = (lines) => {
  const ws = Alisti.workspace.create();
  record('session', lines, () => lines.map((text) => attempt(() => encodeStatement(text, evaluate(text, ws)))));
};
const between = (lo, hi) => lo + (hi - lo) * random();
const power = (lo, hi) => 10 ** between(lo, hi);
const sign = () => pick([-1, 1]);

const LINES = [
  "polyder([3 2 1])",
  "polyder([1 0 0 0])",
  "polyder(5)",
  "polyder([0 0 3 1])",
  "polyder([1 2]')",
  "polyder([])",
  "polyder([1 2; 3 4])",
  "polyder([1 Inf])",
  "polyder([1 2], [3 4])",
  "[q, d] = polyder([1 2], [3 4])",
  "[q, d] = polyder(5, [1 2])",
  "[q, d] = polyder([1 2 3], 4)",
  "[q, d] = polyder([1 2], [0 0])",
  "[q, d] = polyder([1 2])",
  "polyder([1 1i])",
  "polyder('ab')",
  "polyder({1})",
  "polyder([0 0 0])",
  "[q, d] = polyder([1 0 2 5], [0 1 -3])",
  "polyder([true true false])",
  "polyder()",
  "polyder(1, 2, 3)",
  "polyint([6 2])",
  "polyint([6 2], 7)",
  "polyint([1 1 1]')",
  "polyint([])",
  "polyint([], 3)",
  "polyint(4)",
  "polyint([1 2], [1 2])",
  "polyint([1 2], NaN)",
  "polyint([1 NaN])",
  "polyint([1 2], 'a')",
  "polyint([1 2; 3 4])",
  "polyint([0 0 1])",
  "polyint(\"a\")",
  "[x, r] = deconv([2 7 4 9], [1 0 1])",
  "deconv([1 5 6], [1 2])",
  "[x, r] = deconv([1 2], [1 2 3])",
  "[x, r] = deconv([1 -3 -52], [1 -4])",
  "[x, r] = deconv([1 5 6 1]', [2 4])",
  "deconv([1 2 3], 0)",
  "deconv([1 2 3], [0 1])",
  "[x, r] = deconv([1 2 3], 3)",
  "deconv([], 1)",
  "deconv(1, [])",
  "deconv([1 2; 3 4], 1)",
  "[x, r] = deconv([1 2 3], [1e-3 7])",
  "deconv([1 2 NaN], [1 1])",
  "deconv([1 2i], 1)",
  "[x, r] = deconv(5, 2)",
  "[x, r] = deconv([0 0 1 2], [1 1])",
  "deconv(conv([1 2 3], [4 5]), [4 5])",
  "[r, p, k] = residue([-4 8], [1 6 8])",
  "[r, p, k] = residue([2 1 0 0], [1 0 1])",
  "[r, p, k] = residue(1, [1 2 1])",
  "[r, p, k] = residue([1 2 3], [1 3 3 1])",
  "[r, p, k] = residue([1 0 0 0 0], [1 -6 11 -6])",
  "[r, p, k] = residue([1 2], 4)",
  "[r, p, k] = residue(1, [1 0 0])",
  "[r, p, k] = residue([1 1], [1 0 2 0 1])",
  "residue([1 2], [0 0])",
  "[r, p, k] = residue([0 0 1], [0 2 2])",
  "residue(1, [1 0 1])",
  "[b, a] = residue([-12; 8], [-4; -2], [])",
  "[b, a] = residue([0.5-1i 0.5+1i], [1i -1i], [2 1])",
  "[b, a] = residue([1 2], [-1 -1], [])",
  "[b, a] = residue([1 2 3], [-1 -1 -2], 5)",
  "[b, a, c] = residue([1 2], [-1 -1], [])",
  "[b, a] = residue([1 2], -1, [])",
  "[b, a] = residue([], [], [1 2])",
  "[b, a] = residue([], [], [])",
  "[b, a] = residue([1i 2], [1 2], [])",
  "residue([1 2])",
  "residue([1 2i], [1 2])",
  "[b, a] = residue([1 2; 3 4], [1 2], [])",
  "[r, p, k] = residue([0 0], [1 2])",
  "[r, p, k] = residue([1 NaN], [1 2])",
  "gradient([1 4 9 16 25])",
  "gradient([1 4 9 16 25], 2)",
  "gradient([1 4 9 16], [1 2 4 8])",
  "gradient([1 4 9 16], [1 3 5 7])",
  "gradient([1 4 9 16]')",
  "[fx, fy] = gradient([1 2 4; 3 5 9; 0 1 7])",
  "[fx, fy] = gradient([1 2 4; 3 5 9; 0 1 7], 0.5)",
  "[fx, fy] = gradient([1 2 4; 3 5 9; 0 1 7], 0.5, 2)",
  "[fx, fy] = gradient([1 2 4; 3 5 9; 0 1 7], [1 2 4], [0 5 6])",
  "gradient([1 2 4; 3 5 9], [1 2 4])",
  "gradient([1 2 4; 3 5 9], [1 2], 1)",
  "gradient(5)",
  "gradient([])",
  "[a, b] = gradient([1 2 3])",
  "gradient([1 2 3], 1, 1)",
  "gradient([1 2 3], [1 2])",
  "gradient([1 2 3], 0)",
  "gradient([1 NaN 3 4])",
  "gradient('abc')",
  "gradient([1 1i])",
  "gradient([1 2])",
  "gradient([1 2 3], [1 1 2])",
  "gradient([1 2 3], [])",
  "gradient([true false true])",
  "[a, b, c] = gradient([1 2; 3 4])",
  "fftshift(1:5)",
  "fftshift(1:6)",
  "ifftshift(1:5)",
  "ifftshift(fftshift(1:7))",
  "fftshift([1 2 3; 4 5 6; 7 8 9])",
  "fftshift([1 2 3; 4 5 6], 1)",
  "fftshift([1 2 3; 4 5 6], 2)",
  "ifftshift([1 2 3; 4 5 6; 7 8 9], 1)",
  "fftshift([1+2i 3 4i])",
  "fftshift([true false false])",
  "fftshift([])",
  "fftshift(7)",
  "fftshift('abc')",
  "fftshift({1, 2})",
  "fftshift([1 2], 3)",
  "fftshift((1:5)')",
  "fftshift(zeros(0, 3))",
  "fftshift([1 2 3], [])",
  "fft2([1 2; 3 4])",
  "fft2([1 2 3; 4 5 6; 7 8 10])",
  "fft2([1 2; 3 4], 3, 4)",
  "fft2([1 2 3; 4 5 6], 1, 2)",
  "fft2([1 2; 3 4], 2)",
  "ifft2(fft2([1 2; 3 5]))",
  "ifft2([4 0; 0 0])",
  "fft2([])",
  "fft2(3)",
  "fft2(1:5)",
  "fft2((1:5)')",
  "fft2([1i 2; 3 4])",
  "fft2('ab')",
  "fft2([1 2; 3 4], 0, 2)",
  "fft2([1 2; 3 4], 1.5, 2)",
  "ifft2([1 2; 3 4], 2, [])",
  "ifft2([1 2; 3 4], 'symmetric')",
  "fft2([1 2; 3 4], 2e3, 2e3)",
  "xcorr([1 2 3])",
  "[r, lags] = xcorr([1 2 3], [0 1 0.5])",
  "[r, lags] = xcorr([1 2 3 4], [1 1])",
  "[r, lags] = xcorr([1 1], [1 2 3 4])",
  "[r, lags] = xcorr([1 2 3]')",
  "[r, lags] = xcorr([1 2 3], 1)",
  "[r, lags] = xcorr([1 2 3], 5)",
  "[r, lags] = xcorr([1 2 3], [4 5 6], 1)",
  "[r, lags] = xcorr([1 2 3], [4 5 6], 'biased')",
  "xcorr([1 2 3], [4 5 6], 'unbiased')",
  "xcorr([1 2 3], [4 5 6], 'normalized')",
  "xcorr([1 2 3], 'coeff')",
  "xcorr([1 2 3], 1, 'coeff')",
  "xcorr([1 2 3], [4 5 6], 1, 'none')",
  "xcorr([1 2 3], [1 2], 'biased')",
  "xcorr([1 2 3], 'other')",
  "xcorr([1 2; 3 4])",
  "xcorr([])",
  "xcorr([1 2 3], -1)",
  "xcorr([1 2 3], 1.5)",
  "xcorr(2)",
  "xcorr(2, 3)",
  "xcorr([1 2 3], [])",
  "xcorr([1 2i])",
  "xcorr([0 0], 'coeff')",
  "xcorr([1 2 3], [1 2 3], [1 2])",
  "xcorr([1 2 3], [1 2 3], 5, 'unbiased')",
  "xcorr([1 2 3], [1 2 3], 1, 2)",
  "xcorr([1 2 3], [4 5 6]')",
  "xcorr([1 NaN 3])",
  "[r, lags] = xcorr(5, [1 2 3])",
  "[r, lags] = xcorr(5, [1; 2; 3], 1)",
  "[r, lags] = xcorr(5, [1 2 3], 'none')",
  "[h, w] = freqz([1 1] / 2, 1, [1 2 3])",
  "[h, w] = freqz([1 1] / 2, 1, [1; 2; 3])",
  "[h, f] = freqz([1 1] / 2, 1, [0 250 500], 1000)",
  "hann(5)",
  "hann(4, 'periodic')",
  "hann(5, 'symmetric')",
  "hann(1)",
  "hann(0)",
  "hann(-1)",
  "hann(2.5)",
  "hann(4, 'x')",
  "hann(2)",
  "hann(1, 'periodic')",
  "hann([1 2])",
  "hann(4, 2)",
  "hann('a')",
  "hann()",
  "hamming(5)",
  "hamming(4, 'periodic')",
  "hamming(1)",
  "hamming(8)",
  "hamming(0)",
  "hamming(NaN)",
  "sum(hann(100))",
  "hann(true)",
  "[b, a] = butter(1, 0.5)",
  "[b, a] = butter(2, 0.5)",
  "[b, a] = butter(4, 0.2)",
  "[b, a] = butter(3, 0.3, 'high')",
  "[b, a] = butter(2, [0.2 0.5])",
  "[b, a] = butter(2, [0.2 0.5], 'stop')",
  "[b, a] = butter(1, [0.2 0.5], 'bandpass')",
  "[z, p, k] = butter(3, 0.4)",
  "[z, p, k] = butter(3, 0.4, 'high')",
  "[z, p, k] = butter(2, [0.1 0.9])",
  "[z, p, k] = butter(3, [0.3 0.4], 'stop')",
  "[b, a] = butter(3, 100, 's')",
  "[b, a] = butter(3, 100, 'high', 's')",
  "[b, a] = butter(2, [10 20], 's')",
  "[b, a] = butter(2, [10 20], 'stop', 's')",
  "[z, p, k] = butter(3, 5, 's')",
  "[z, p, k] = butter(2, [1 5], 'stop', 's')",
  "butter(0, 0.5)",
  "butter(1.5, 0.5)",
  "butter(2, 1)",
  "butter(2, 0)",
  "butter(2, [0.5 0.2])",
  "butter(2, [0.1 0.2 0.3])",
  "butter(2, 0.5, 'bandpass')",
  "butter(2, [0.2 0.5], 'low')",
  "butter(2, 0.5, 'x')",
  "butter(2, 0.5, 'low', 'z')",
  "butter(2, 0.5, 3)",
  "butter(101, 0.5)",
  "butter(2, -5, 's')",
  "[a, b, c, d] = butter(2, 0.5)",
  "butter(2)",
  "butter(2, {0.5})",
  "b = butter(2, 0.25)",
  "[z, p, k] = butter(1, [0.1 0.95])",
  "[h, w] = freqz([1 1], 1, 4)",
  "[h, w] = freqz([1 2 1], [1 0.5], 8)",
  "[h, w] = freqz([1 1], 1, 4, 'whole')",
  "[h, f] = freqz([1 1], 1, 4, 100)",
  "[h, f] = freqz([1 1], 1, 4, 'whole', 100)",
  "[h, w] = freqz([1 1], 1, [0 1 2 3])",
  "[h, f] = freqz([1 1], [1 -0.5], [0 10 20 50], 100)",
  "size(freqz([1 1], 1))",
  "freqz([1 1], 1, 0)",
  "freqz([1 1], 1, 2.5)",
  "freqz([1 1], 1, 4, 'half')",
  "freqz([1 1], 1, [1 2], 'whole')",
  "freqz([1 1], 1, 4, -1)",
  "freqz([1 1], 1, 4, 100, 3)",
  "freqz([], 1, 4)",
  "freqz([1 1], 0, 2)",
  "freqz([1 1], [1 -1], 2)",
  "freqz([1 1i], 1, 4)",
  "freqz(1, 1, 2)",
  "freqz([1 1], 1, [1 1e7])",
  "freqz([1 1; 1 1], 1, 4)",
  "freqz([1 1])",
  "freqz([1 1], 1, 'whole')",
  "freqz([1 1], 1, [-1 5])",
  "size(freqz([1 1], 1, [], 100))",
  "filtfilt([1 1]/2, 1, [1 2 3 4 9 6 7])",
  "filtfilt([1 1]/2, 1, [1 2 3 4 9 6 7]')",
  "filtfilt(0.1, [1 -0.9], [1 5 2 8 3 9])",
  "filtfilt([1 1]/2, 1, [1 2 3])",
  "filtfilt(2, 1, [1 2 3])",
  "filtfilt([1 1], [2 0.5], [1 2 3 4 5; 6 7 8 9 1; 2 3 4 5 6; 1 1 1 1 1; 0 9 8 7 6])",
  "filtfilt(1, [1 -1], [1 2 3 4 5])",
  "filtfilt(1, [0 1], [1 2 3 4 5])",
  "filtfilt([], 1, [1 2 3])",
  "filtfilt(1, 1, [])",
  "filtfilt([1 1], 1, [1 2 NaN 4 5 6])",
  "filtfilt([1 1], 1, [1 2i 3 4 5 6])",
  "filtfilt(1, 1)",
  "detrend([1 2 4 7 11])",
  "detrend([1 2 4 7 11]')",
  "detrend([1 2 4 7 11], 'constant')",
  "detrend([1 2 4 7 11], 'linear')",
  "detrend([1 2 4 7 11], 0)",
  "detrend([1 2 4 7 11], 2)",
  "detrend([1 2; 4 7; 11 3])",
  "detrend(5)",
  "detrend([])",
  "detrend([1 2], 3)",
  "detrend([1 2 3], -1)",
  "detrend([1 2 3], 1.5)",
  "detrend([1 2 3], 'x')",
  "detrend([1 NaN 3])",
  "detrend([1 2 3], 1, 2)",
  "detrend([1 2i])",
  "detrend([1 2 3], 21)",
  "detrend([1 3 2 5 4 8 9 1], 3)",
  "detrend(\"a\")",
  "unwrap([0 3 6 0.5 3.5])",
  "unwrap([0 3 6 0.5 3.5], 5)",
  "unwrap([0 3 6 0.5 3.5], pi/2)",
  "unwrap([0 4; 4 0; 8 4])",
  "unwrap([0 4; 4 0; 8 4], [], 2)",
  "unwrap([0 4; 4 0; 8 4], [], 1)",
  "unwrap([0 pi 2*pi 3*pi])",
  "unwrap([0 -pi -2*pi])",
  "unwrap([0 pi 0 pi])",
  "unwrap([])",
  "unwrap(3)",
  "unwrap([0 NaN 7])",
  "unwrap([0 Inf 7])",
  "unwrap([0 7], NaN)",
  "unwrap([0 7], [], 3)",
  "unwrap('ab')",
  "unwrap([0 1i])",
  "unwrap([0 100 -100 50])",
  "unwrap([0 7], 'a')",
  "unwrap(angle(exp(1i*(0:0.5:10))))",
];
for (const text of LINES) session([text]);
session(['step = 1', 'gradient = 3', 'gradient + 1', 'hann = [1 2 3]', 'hann(2)', 'butter = 5']);

// ----- Random polynomials and signals -----
const value = pickOf([() => int(-9, 9), () => between(-1, 1), () => sign() * power(-3, 3)]);
function pickOf(list) { return () => pick(list)(); }
const list = (n, f = value) => `[${Array.from({ length: n }, () => String(f())).join(' ')}]`;
const matrix = (r, c, f = value) => `[${Array.from({ length: r }, () => Array.from({ length: c }, () => String(f())).join(' ')).join('; ')}]`;
const nonzero = () => { const v = value(); return v === 0 ? 1 : v; };
const poly = (n) => `[${[nonzero(), ...Array.from({ length: n - 1 }, () => value())].join(' ')}]`;

for (let k = 0; k < 300; k++) {
  session([`a = ${poly(int(1, 9))};`, `b = ${poly(int(1, 6))};`, 'polyder(a)', 'polyder(a, b)', '[q, d] = polyder(a, b);', `polyint(a, ${value()})`,
    '[x, r] = deconv(a, b);', '[x, r] = deconv(b, a);']);
}
// Fractions: poles from real and complex factors, some of them more than once.
for (let k = 0; k < 300; k++) {
  const parts = Array.from({ length: int(1, 4) }, () => {
    const one = random() < 0.6 ? `[1 ${int(-5, 5)}]` : `[1 ${int(-4, 4)} ${int(5, 20)}]`;
    return Array(random() < 0.25 ? int(2, 3) : 1).fill(one);
  }).flat();
  session([`a = ${nonzero()};`, ...parts.map((p) => `a = conv(a, ${p});`), `b = ${poly(int(1, 8))};`, '[r, p, k] = residue(b, a);', '[c, d] = residue(r, p, k);']);
}
for (let k = 0; k < 300; k++) {
  const [r, c] = pick([[1, int(2, 30)], [int(2, 30), 1], [int(2, 8), int(2, 8)]]);
  const grid = (n) => pick([() => String(power(-2, 2)), () => { let x = value(); return `[${Array.from({ length: n }, () => String(x += power(-1, 1))).join(' ')}]`; }])();
  const flat = r === 1 || c === 1;
  session([`x = ${matrix(r, c)};`, 'gradient(x)', flat ? `gradient(x, ${grid(r * c)})` : `[p, q] = gradient(x, ${grid(c)}, ${grid(r)});`, 'fftshift(x)', 'ifftshift(x)',
    `fftshift(x, ${int(1, 2)})`, `ifftshift(x, ${int(1, 2)})`, 'unwrap(x)', `unwrap(x, ${between(0, 9)}, ${int(1, 2)})`, 'detrend(x)', `detrend(x, ${int(0, 5)})`,
    'y = fft2(x);', 'ifft2(y);', `fft2(x, ${int(1, 9)}, ${int(1, 9)});`]);
}
for (let k = 0; k < 200; k++) {
  const [m, n] = [int(2, 40), int(2, 40)];
  const way = pick(['biased', 'unbiased', 'normalized', 'coeff', 'none']);
  session([`x = ${list(m)}${pick(['', "'"])};`, `y = ${list(n)};`, `z = ${list(m)};`, '[r, lags] = xcorr(x, y);', 'xcorr(x)', `xcorr(x, ${int(0, 50)}, '${way}')`,
    `[r, lags] = xcorr(x, z, ${int(0, 50)}, '${way}');`]);
}

// ----- Filters and windows -----
for (let n = 2; n <= 40; n++) for (const w of ['hann', 'hamming']) for (const how of ['symmetric', 'periodic']) session([`${w}(${n}, '${how}')`]);
for (const n of [100, 255, 256, 1000]) session([`hann(${n})`, `hamming(${n})`, `hann(${n}, 'periodic')`]);
for (let k = 0; k < 400; k++) {
  const digital = random() < 0.8;
  const edge = digital ? () => pick([() => int(1, 99) / 100, () => between(0.001, 0.999)])() : () => power(-2, 4);
  let w = [edge(), edge()].sort((x, y) => x - y);
  const pair = random() < 0.5 && w[1] > w[0] * 1.01;
  if (!pair) w = w.slice(0, 1);
  const type = pair ? pick(['bandpass', 'stop']) : pick(['low', 'high']);
  const args = `${int(1, pair ? 5 : 9)}, [${w.join(' ')}], '${type}'${digital ? '' : ", 's'"}`;
  session([`[b, a] = butter(${args});`, `[z, p, k] = butter(${args});`, ...(digital ? [`[h, w] = freqz(b, a, ${int(1, 24)});`] : [])]);
}
for (let k = 0; k < 200; k++) {
  const rate = pick(['', '', ', 1000']);
  const w = Array.from({ length: int(2, 12) }, () => between(-20, 20));
  session([`b = ${list(int(1, 7), nonzero)};`, `a = ${poly(int(1, 5))};`, `[h, w] = freqz(b, a, ${int(1, 40)}${pick(['', ", 'whole'"])}${rate});`, `h = freqz(b, a, [${w.join(' ')}]${rate});`]);
}
for (let k = 0; k < 150; k++) {
  const x = matrix(...pick([[1, int(40, 80)], [int(40, 80), 1], [int(40, 50), 3]]));
  session([`x = ${x};`, `[b, a] = butter(${int(1, 4)}, ${between(0.05, 0.9)}${pick(['', ", 'high'"])});`, 'filtfilt(b, a, x);', `filtfilt(${list(int(1, 6), nonzero)}, ${nonzero()}, x);`]);
}
// xcorr with 'unbiased' and a maxlag from the length on: those lags have no pair of values, and gave 0 / 0.
session(["[r, lags] = xcorr([1 2 3], 4, 'unbiased')", "[r, lags] = xcorr([1 2 3], 3, 'unbiased')", "[r, lags] = xcorr([1 2 3], [4 5 6], 5, 'unbiased')", "[r, lags] = xcorr([1 2 3], 2, 'unbiased')",
  "[r, lags] = xcorr(5, 5, 3, 'unbiased')", "[r, lags] = xcorr([1 -2], 4, 'unbiased')", "[r, lags] = xcorr([1 2 3]', 6, 'unbiased')", "[r, lags] = xcorr([1+2i 3 4i], 5, 'unbiased')",
  "[r, lags] = xcorr([1 2 3], 4, 'biased')", "[r, lags] = xcorr([0 0 0], 4, 'unbiased')", "[r, lags] = xcorr([1.5 -2.25 3 0.5], [2 1 0 -1], 7, 'unbiased')",
  "[r, lags] = xcorr([1 2 3 4 5], 9, 'unbiased')", "[r, lags] = xcorr([2 -1 0.5 4 1 3], [1 0 2 -2 1 1], 8, 'unbiased')", "[r, lags] = xcorr([1 2], 2, 'unbiased')"]);

// D18 of the first review (alisti/full-revision-1.md, chapter 9.3): the conventions that follow MATLAB. Each list is a
// group of lines typed in MATLAB R2026b; test_matlab.py holds the values it gave for some of them.
for (const lines of [["unwrap([0 NaN 7], [], 2)"],
  ["unwrap([0 -Inf 7 14])"],
  ["unwrap([0 7 NaN 14], 4)"],
  ["unwrap([0 NaN 7; 0 7 14], [], 2)"],
  ["unwrap([0 7 14 Inf NaN 21])"],
  ["unwrap([0 NaN 7])"],
  ["unwrap([NaN 0 7])"],
  ["unwrap([0 7 NaN 14])"],
  ["unwrap([0 NaN NaN 7 14])"],
  ["unwrap([7 NaN 0])"],
  ["unwrap([0 Inf 7])"],
  ["unwrap([0 7 Inf 14])"],
  ["unwrap([0 NaN; 7 7])"]]) session(lines);

// Phase 72: del2, the states of filter, the errors of polyfit and polyval, [f, e] = log2(x), and the tests of corrcoef.
const row = (n, f, sep = ' ') => '[' + Array.from({ length: n }, f).join(sep) + ']';
const grid = (r, c, f) => '[' + Array.from({ length: r }, () => Array.from({ length: c }, f).join(' ')).join('; ') + ']';
const whole = () => int(-9, 9);
const part = () => pick([int(-9, 9), int(-40, 40) / 8, Number(between(-5, 5).toPrecision(6))]);
const ANY = ['3', '0', '-1', '2.5', 'NaN', 'Inf', '[]', 'zeros(1, 0)', '[1 2; 3 4]', '[3 1 2]', 'true', '2i', '[1+2i 3]', "'a'", "'abc'", '"ab"', '{1}', 'struct()', '@sin', 'single(2)', 'int8(2)', 'single([1 2 4])', 'missing'];
session(ANY.flatMap((v) => ['del2(' + v + ')', 'del2(magic(4), ' + v + ')', 'del2(magic(4), 1, ' + v + ')', 'del2([1 4 9 17 5], ' + v + ')', '[f, e] = log2(' + v + ')',
  '[y, z] = filter(' + v + ', 1, 1:4)', '[y, z] = filter([1 2], ' + v + ', 1:4)', '[y, z] = filter([1 2], [1 0.5], ' + v + ')', '[y, z] = filter([1 2], [1 0.5], 1:4, ' + v + ')', '[y, z] = filter([1 2], [1 0.5], [1 2; 3 4], [], ' + v + ')',
  '[p, S] = polyfit(' + v + ', [1 2 3], 1)', '[p, S, mu] = polyfit([1 2 3], ' + v + ', 1)', '[p, S] = polyfit([1 2 3], [2 3 9], ' + v + ')', '[y, d] = polyval(' + v + ", 2, struct('R', 1, 'df', 1, 'normr', 1))",
  "[y, d] = polyval([1 2], " + v + ", struct('R', [1 2; 0 1], 'df', 1, 'normr', 1))", '[y, d] = polyval([1 2], 1:3, ' + v + ')', 'polyval([1 2], 1:3, [], ' + v + ')', 'polyval([1 2], 1:3, ' + v + ', [1 2])',
  '[y, d] = polyval([1 2], 1:3, struct(' + "'R', {" + v + "}, 'df', 1, 'normr', 1))", "[R, P] = corrcoef(" + v + ')', '[R, P, L, U] = corrcoef([1 2; 3 1; 2 5; 4 4], ' + v + ')', "[R, P, L, U] = corrcoef([1 2; 3 1; 2 5; 4 4], 'Alpha', " + v + ')', "corrcoef([1 2; 3 1; 2 5; 4 4], 'Rows', " + v + ')', '[R, P, L, U] = corrcoef([1 2; 3 1; 2 5; 4 4], ' + v + ', 0.1)']));
session(['del2', 'del2()', 'del2(1, 2, 3, 4)', '[a, b] = del2(1:4)', 'del2 = 4', 'filter([1 2], 1, 1:3, 1, 2, 3)', '[a, b, c] = filter(1, 1, 1)', '[a, b, c, d] = polyfit(1:3, 1:3, 1)', '[a, b, c] = polyval(1, 1)', 'polyval(1, 2, 3, 4, 5)', '[a, b, c] = log2(1)', '[f, e] = log2(8, 2)', '[a, b, c, d, e] = corrcoef(1:3)',
  "corrcoef([1 2; 3 1; 2 5], 'Rows')", "[R, P] = corrcoef([1 2; 3 1; 2 5; NaN 4], 'Alpha', 0.1, 'Rows', 'complete')", "[R, P, L] = corrcoef([1 2; 3 1; 2 5; NaN 4; 1 1; 7 2], 'rows', 'pairwise', 'alpha', 0.2)", "corrcoef([1 2; 3 1; 2 5; 4 4], 'Al', 0.1)", "corrcoef([1 2; 3 1; 2 5; 4 4], '', 0.1)", "corrcoef([1 2; 3 1; 2 5; 4 4], 'Alpha', 0.1, 'Beta', 1)", '[R, P, L, U] = corrcoef([1 2; 2 4; 3 6; 4 8])', '[R, P, L, U] = corrcoef([1 2; 2 3])', '[R, P, L, U] = corrcoef([1 2; 2 3; 5 1])', '[R, P] = corrcoef([1i 2; 3 4; 5 6])',
  '[f, e] = log2([1 2 4 8 0.5 0.3 -5 0 -0 Inf NaN 1e300 5e-324 realmax realmin])', '[f, e] = log2(single([1 0.1 -7 0 Inf NaN 1e-42]))', 'class(f)', '[p, S] = polyfit(single(1:4), [1 3 2 5], 1)', 'class(S.R)', '[p, S, mu] = polyfit(1:4, single([1 3 2 5]), 1)', 'class(mu)', '[p, S, mu] = polyfit([1 2; 3 4], [1 2; 3 5], 1)', '[p, S] = polyfit(1:3, [2 4 9], 2)', '[y, d] = polyval(p, 4, S)', '[p, S] = polyfit(1:2, 1:3, 1)', '[p, S] = polyfit([1 1 1], 1:3, 1)', '[p, S] = polyfit(1:3, 1i*(1:3), 1)',
  "@(x)'a'", "f = @(x)'a' + x", 'f(1)', "f = @()'abc'", 'f()', "f = @(x, y)'a'", 'f(1, 2)', "g = [1 2]'", "h = g'", "k = (1:3)'", "f = @(x) (x)'", 'f([1 2])', "cellfun(@(x)'z', {1, 2})"]);
for (let n = 0; n < 160; n++) {
  const [r, c] = [int(1, 6), int(1, 6)];
  const cls = pick(['', '', '', 'single']);
  const wrap = (s, k = cls) => (k ? k + '(' + s + ')' : s);
  const steps = (m) => { let x = int(-4, 4); return row(m, () => (x += pick([1, 0.5, 2, 0.1]))); };
  const some = r === 1 || c === 1 ? pick(['', ', 0.5', ', ' + steps(r * c)]) : pick(['', ', 0.1', ', 0.5, 2', ', ' + steps(c) + ', ' + steps(r), ', 1, ' + steps(r), ', single(0.3)']);
  session(['U = ' + wrap(grid(r, c, part)), 'L = del2(U' + some + ')', 'L = del2(U + 1i*fliplr(U)' + some + ')']);
}
for (let n = 0; n < 240; n++) {
  const [k, m] = [int(1, 4), int(1, 4)];
  const states = Math.max(k, m) - 1;
  const cx = n % 6 === 0 ? '1i*' : '';
  const a = '[' + pick([1, 1, 2, -0.5]) + ' ' + row(m - 1, () => int(-8, 8) / 8).slice(1);
  const [r, c] = pick([[1, int(0, 7)], [int(1, 7), 1], [int(1, 5), int(1, 4)]]);
  const d = pick(['', ', 1', ', 2']);
  const count = d === ', 1' ? c : d === ', 2' ? r : r === 1 ? 1 : c;
  const zi = pick(['[]', '[]', row(states, part, pick([' ', '; '])), grid(states, count, part), 'z']);
  session(['b = ' + cx + row(k, part), 'a = ' + a, 'x = ' + pick(['', '', 'single(']) + grid(r, c, part), '[y, z] = filter(b, a, x)', '[y, z] = filter(b, a, x, ' + zi + (d || '') + ')', '[y, z] = filter(b, a, x, z' + (d || '') + ')'].map((s) => (s.startsWith('x = single(') ? s + ')' : s)));
}
for (let n = 0; n < 200; n++) {
  const count = int(2, 9);
  const deg = int(0, Math.min(4, count - 1));
  let at = whole();
  const x = row(count, () => (at += pick([1, 0.5, 2, 0.3])));
  const cls = pick(['', '', '', 'single(']);
  session(['x = ' + (cls ? cls + x + ')' : x), 'y = ' + row(count, part), '[p, S] = polyfit(x, y, ' + deg + ')', '[v, d] = polyval(p, ' + grid(int(1, 3), int(1, 3), part) + ', S)', '[p, S, mu] = polyfit(x, y, ' + deg + ')', '[v, d] = polyval(p, x, S, mu)', 'v = polyval(p, x, [], mu)']);
  session(['X = ' + grid(int(2, 9), int(2, 4), () => (random() < 0.05 ? 'NaN' : part())), '[R, P, L, U] = corrcoef(X' + pick(['', ", 'Alpha', 0.1", ", 'Rows', 'complete'", ", 'Rows', 'pairwise', 'Alpha', 0.01"]) + ')', '[f, e] = log2(X)', '[R, P] = corrcoef(X(:, 1), X(:, 2))']);
}
// del2 of a*x^2 + b*y^2 is (a + b) / 2 in every place, the ends too. test_signal.py checks it.
for (let n = 0; n < 40; n++) {
  const [a, b] = [whole(), whole()];
  record('quadric', [a, b], () => enc(evaluate('del2(' + a + ' * (1:' + int(4, 9) + ').^2 + ' + b + " * ((1:" + int(4, 9) + ")').^2)", Alisti.workspace.create()).value));
}
