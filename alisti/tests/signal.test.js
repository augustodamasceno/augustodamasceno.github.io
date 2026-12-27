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
