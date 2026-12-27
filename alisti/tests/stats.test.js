/*
  Alisti Statistics Tests

  Copyright (c) 2026, Augusto Damasceno.
  All rights reserved.

  SPDX-License-Identifier: BSD-2-Clause
*/
/* Battery for alisti/src/stats.js. Output: stats.json. Checked by test_stats.py. The first cases call the distributions with single
 * numbers. The rest are lines of the command line, each list in its own workspace. */
const { evaluate } = Alisti.engine;
const S = Alisti.stats;
const session = (lines) => {
  const ws = Alisti.workspace.create();
  record('session', lines, () => lines.map((text) => attempt(() => encodeStatement(text, evaluate(text, ws)))));
};
const call = (name, args, ...more) => record(name + (more[0] ? '_upper' : ''), args.map(enc), () => enc(S[name](...args, ...more)));
const between = (lo, hi) => lo + (hi - lo) * random();
const power = (lo, hi) => 10 ** between(lo, hi);
const sign = () => pick([-1, 1]);

// ----- The distributions, one value at a time -----
for (let k = 0; k < 700; k++) {
  const z = k < 60 ? [0, 1, -1, 2, -2, 0.5, 1.96, -1.96, 3, -5, 8, -8, 37, -37, 38.4, -38.4, 1e-300, 1e-17, -1e-9, 45][k % 20] : k < 400 ? between(-38, 38) : sign() * power(-8, 1);
  const [mu, sigma] = k % 2 ? [0, 1] : [sign() * power(-2, 3), power(-2, 2)];
  const x = k % 2 ? z : mu + z * sigma;
  call('normpdf', [x, mu, sigma]);
  call('normcdf', [x, mu, sigma], false);
  call('normcdf', [x, mu, sigma], true);
}
for (let k = 0; k < 700; k++) {
  const p = k < 8 ? [0, 1, 0.5, 0.25, 0.75, 5e-324, 1e-310, 1 - 2 ** -53][k] : [random(), power(-300, 0), 1 - 2 ** -between(1, 52), 0.5 + sign() * power(-15, -0.4), between(0, 0.1)][k % 5];
  call('norminv', [p, 0, 1]);
}
const NUS = [1, 2, 3, 4, 5, 10, 29, 30, 100, 199, 200, 1000, 12345, 1e6, 1e9, 1e12, 0.5, 0.01, 2.5];
for (let k = 0; k < 700; k++) {
  const nu = k % 3 ? pick(NUS) : power(-1, 5);
  const t = sign() * (k % 4 ? between(0, 12) : power(-6, 6));
  call('tcdf', [t, nu], k % 5 === 0);
}
for (let k = 0; k < 700; k++) {
  const n = k % 4 === 0 ? int(1, 20) : k % 4 === 1 ? int(20, 1000) : k % 4 === 2 ? Math.round(power(3, 6)) : Math.round(power(6, 12));
  const p = k % 7 === 0 ? power(-8, 0) : k % 7 === 1 ? 0.5 : random();
  const near = Math.round(n * p + between(-5, 5) * Math.sqrt(n * p * (1 - p)));
  call('binopdf', [k % 9 === 0 ? int(0, Math.min(n, 1e6)) : k % 11 === 0 ? pick([0, n]) : Math.min(Math.max(near, 0), n), n, p]);
  const lambda = k % 3 === 0 ? between(0, 20) : power(-3, 9);
  call('poisspdf', [k % 9 === 0 ? int(0, 200) : Math.max(0, Math.round(lambda + between(-6, 6) * Math.sqrt(lambda))), lambda]);
}

// ----- Lines -----
const LINES = [
  'normpdf(0)', 'normpdf([-1 0 1])', 'normpdf([1 2; 3 4], 2, [1 2; 3 4])', 'normpdf(1, 0, 0)', 'normpdf(1, 0, -1)', 'normpdf([1 2], [1 2 3])', "normpdf('a')", 'normpdf(1i)', 'normpdf({1})', 'normpdf("a")', 'normpdf(@sin)', 'normpdf([])', 'normpdf(NaN)', 'normpdf([Inf -Inf])', 'normpdf(1, 2, 3, 4)', 'normpdf()', 'normpdf(true)', "normpdf([1 2 3]')", 'normpdf([1 2], [1; 2])', 'normpdf(1, NaN)', 'normpdf(Inf, Inf)', 'normpdf(1, Inf)', 'normpdf(1, 0, Inf)',
  'normcdf(0)', 'normcdf([-1 1])', 'normcdf(1.96)', "normcdf(1.96, 'upper')", "normcdf(5, 3, 2, 'upper')", "normcdf(1, 'lower')", 'normcdf(1, 2, 3, 4)', 'normcdf([1 2 3], 2, 0)', "normcdf([1 2 3], 2, 0, 'upper')", 'normcdf(1, 0, -1)', 'normcdf([Inf -Inf NaN])', "normcdf(10, 'upper')", 'normcdf(-40)', "normcdf('upper')", '[p, q] = normcdf(1)', "normcdf([Inf -Inf], 'UPPER')", 'normcdf(1, [-Inf Inf])',
  'norminv(0.975)', 'norminv([0.025 0.5 0.975])', 'norminv([0 1])', 'norminv([-0.1 1.1 NaN])', 'norminv(0.9, 100, 15)', 'norminv(0.9, 0, 0)', 'norminv(0.9, 0, -1)', 'norminv([0.1 0.9], [1 2 3])', 'norminv(1e-300)', "norminv(0.5, 'upper')",
  'tcdf(0, 5)', 'tcdf(2.571, 5)', "tcdf(2.571, 5, 'upper')", 'tcdf([-1 0 1], [1 2 3])', 'tcdf(1, Inf)', 'tcdf(1, 0)', 'tcdf(1, -2)', 'tcdf([Inf -Inf NaN], 3)', 'tcdf(1)', "tcdf(1, 'upper')", "tcdf(1, 2, 'low')", 'tcdf(1, 2, 3)', 'tcdf([1 2], [1 2 3])', 'tcdf(1e200, 2)', 'tcdf(-1e10, 1)', 'tcdf(-1e200, 0.5)',
  'binopdf(3, 10, 0.5)', 'binopdf(0:4, 4, 0.5)', 'binopdf(1.5, 4, 0.5)', 'binopdf(-1, 4, 0.5)', 'binopdf(5, 4, 0.5)', 'binopdf(1, 4.5, 0.5)', 'binopdf(1, 4, 1.5)', 'binopdf([0 4], 4, 0)', 'binopdf([0 4], 4, 1)', 'binopdf(0, 0, 0.5)', 'binopdf(1, 2)', 'binopdf([1 2 3], [1 2], 0.5)', 'binopdf(1, -1, 0.5)', 'binopdf(NaN, 3, 0.5)', 'binopdf(2, 4, NaN)', 'sum(binopdf(0:20, 20, 0.3)) > 0.999', 'binopdf(0:2, 1e308, 0.01)', 'binopdf(5, 1e308, 0.5)', 'binopdf(2^999, 2^1000, 0.5)', 'binopdf(2^1023, 2^1023 * 1.5, 0.75)', 'binopdf(1e308, 1.5e308, 0.5)', 'poisspdf(1e308, 1e308)', 'poisspdf(1.5e308, 1e308)', 'poisspdf(2^1000, 2^1000)',
  'poisspdf(0:3, 2)', 'poisspdf(2, [1 2; 3 4])', 'poisspdf(0, 0)', 'poisspdf(1, 0)', 'poisspdf(1, -1)', 'poisspdf(1.5, 2)', 'poisspdf(-1, 2)', 'poisspdf(NaN, 1)', 'poisspdf(1)', 'poisspdf([1 2], [1 2 3])', 'poisspdf(Inf, 1)', 'poisspdf(1, Inf)',
  'quantile([1 2 3 4 5], 0.5)', 'quantile([1 2 3 4], [0.25 0.5 0.75])', "quantile([1 2 3 4], [0.25 0.5 0.75]')", 'quantile([1 2; 3 4; 5 6], 0.5)', 'quantile([1 2; 3 4; 5 6], [0 0.3 1])', 'quantile([1 2; 3 4; 5 6], [0 0.3 1], 2)', "quantile([1 2; 3 4; 5 6], [0.1 0.9], 'all')", 'quantile([1 2 3 4], [0.25 0.75], 1)', 'quantile([1 2 3 4], [0.25; 0.75], 2)', 'quantile(5, [0.1 0.9])', 'quantile([], 0.5)', 'quantile([1 NaN 3], 0.5)', 'quantile([NaN NaN], 0.5)', 'quantile([1 2], 4)', 'quantile([1 2], -0.1)', 'quantile([1 2], NaN)', 'quantile([1 2], [])', 'quantile([1 2], [0.1 0.2; 0.3 0.4])', 'quantile([1 2])', 'quantile([1 2], 0.5, 3)', "quantile('abc', 0.5)", 'quantile([1 2i], 0.5)', 'quantile({1}, 0.5)', 'quantile([true false], 0.5)', 'quantile([1 2 Inf], 0.5)', "quantile([1 2], '5')", 'quantile([1 2 3], 0.5, [])',
  'prctile([1 2 3 4 5], 50)', 'prctile(1:10, [25 50 75])', 'prctile([1 2; 3 4], 101)', "prctile((1:9)', [10 90])", 'prctile([3 1 2], 0)', 'prctile([3 1 2], 100)', "prctile([1 2; 3 4], 50, 'all')", 'iqr([1 2 3 4])', 'iqr([1 2; 3 4; 9 6])', 'iqr([1 2; 3 4; 9 6], 2)', "iqr([1 2; 3 4; 9 6], 'all')", 'iqr([])', 'iqr(5)', 'iqr([1 NaN 4 8])', 'iqr([1 2], 0)', 'iqr("a")',
  'skewness([1 2 3 10])', 'skewness([1 2 3 10], 0)', 'skewness([1 2])', 'skewness([1 2], 0)', 'skewness([5 5 5])', 'skewness([1 2 3 10], 2)', 'skewness([1 2 3 10], [])', 'skewness([1 2; 3 4; 10 0])', 'skewness([1 2; 3 4; 10 0], 1, 2)', "skewness([1 2; 3 4; 10 0], 0, 'all')", 'skewness([1 NaN 3 10])', 'skewness([])', 'skewness(3)', 'kurtosis([1 2 3 10])', 'kurtosis([1 2 3 10], 0)', 'kurtosis([1 2 3], 0)', 'kurtosis([1 2; 3 4; 10 0], 1, 1)', 'kurtosis([1 2], 1, 5)', 'kurtosis([1 1])', 'kurtosis([1 2 Inf])', 'kurtosis("a")', "skewness([1 2 3], 'a')",
  "movmean(5, 3, 'Endpoints', 'discard')", "movmean(5, 3, 1, 'Endpoints', 'discard')", "movmean(5, 3, 2, 'Endpoints', 'discard')", 'movmean([4 8 6 -1 -2 -3 -1 3 4 5], 3)', 'movmean([4 8 6 -1 -2 -3 -1 3 4 5], [2 0])', 'movmean([4 8 6 -1 -2 -3], 4)', 'movmean([4 8 6; -1 -2 -3; -1 3 4], 3, 2)', 'movmean([4 8 6; -1 -2 -3; -1 3 4], 3)', 'movmean([4 8 NaN -1 -2], 3)', "movmean([4 8 NaN -1 -2], 3, 'omitnan')", "movmean([NaN NaN NaN 1], 3, 'omitnan')", "movmean([4 8 6 -1 -2], 3, 'Endpoints', 'discard')", "movmean([4 8 6 -1 -2], 3, 'Endpoints', 'fill')", "movmean([4 8 6 -1 -2], 3, 'endpoints', 'shrink')", "movmean([4 8 6 -1 -2], 3, 'Endpoints', 0)", "movmean([4 8 6 -1 -2], 3, 'Endpoints')", "movmean([4 8 6], 3, 'Endpoints', 'x')", "movmean([4 8 6], 3, 'other')", "movmean([4 8 6], 9, 'Endpoints', 'discard')", "movmean([4 8 6]', 9, 'Endpoints', 'discard')", 'movmean([4 8 6], 0)', 'movmean([4 8 6], 1.5)', 'movmean([4 8 6], [1 -1])', 'movmean([4 8 6], [1 1 1])', 'movmean([4 8 6], 1)', 'movmean([4 8 6], 100)', 'movmean([4 8 6], 3, 3)', "movmean('abc', 3)", 'movmean([], 3)', "movmean([1 2 3], 'a')", "movmean([1 NaN 3], 3, 'omitnan', 'Endpoints', 'fill')", "movmean([1 NaN 3], 2, 2, 'omitnan', 'Endpoints', 7)", 'movmean(5, 3)', 'movmean([1 2 3], [0 0])',
  'zscore([1 2 3 4])', '[z, m, s] = zscore([1 2 3 4])', '[z, m, s] = zscore([1 2; 3 4; 8 9])', '[z, m, s] = zscore([1 2; 3 4; 8 9], 1)', '[z, m, s] = zscore([1 2; 3 4; 8 9], 0, 2)', "[z, m, s] = zscore([1 2; 3 4; 8 9], 0, 'all')", 'zscore([5 5 5])', 'zscore([])', 'zscore(3)', 'zscore(3, 1)', 'zscore([1 NaN 3])', 'zscore([1 2 3], 2)', 'zscore([1 2 3], [], 2)', 'zscore({1})', '[a, b, c, d] = zscore([1 2])',
];
for (const text of LINES) session([text]);
session(['iqr = 3', 'iqr + 1', 'quantile = [4 5]', 'quantile(2)', 'clear_ = 1']);

// Random arrays with NaN, equal values and large differences of size.
const value = () => pick([() => int(-9, 9), () => between(-1, 1), () => between(-1, 1) * power(-6, 6), () => (random() < 0.1 ? NaN : int(0, 3) / 10)])();
const matrix = (r, c) => {
  const f = pick([value, () => int(-5, 5), () => between(0, 100)]);
  return `[${Array.from({ length: r }, () => Array.from({ length: c }, () => String(f())).join(' ')).join('; ')}]`;
};
for (let k = 0; k < 500; k++) {
  const [r, c] = pick([[1, int(1, 40)], [int(1, 40), 1], [int(1, 12), int(1, 6)], [1, int(130, 300)]]);
  const dim = pick(['', '', ', 1', ', 2', ", 'all'"]);
  const ps = Array.from({ length: int(1, 5) }, () => (random() < 0.3 ? int(0, 10) / 10 : random()));
  const flag = pick(['0', '1', '[]']);
  const w = pick([String(int(1, 9)), `[${int(0, 5)} ${int(0, 5)}]`]);
  const ends = pick(['', '', ", 'Endpoints', 'discard'", ", 'Endpoints', 'fill'", ", 'Endpoints', 2.5", ", 'omitnan'", ", 'omitnan', 'Endpoints', 'discard'"]);
  session([`x = ${matrix(r, c)};`, `quantile(x, [${ps.join(pick([' ', '; ']))}]${dim})`, `prctile(x, [${ps.map((p) => p * 100).join(' ')}]${dim})`, `iqr(x${dim})`,
    `skewness(x${dim && `, ${flag}${dim}`})`, `kurtosis(x, ${flag}${dim})`, `[z, m, s] = zscore(x, ${flag}${dim});`, `movmean(x, ${w}${dim.includes('all') ? '' : dim}${ends})`]);
}
// n, k and lambda near the largest double: a sum or a product of the steps overflows. binopdf(1, 1e308, 0.01) never ended.
for (const [k, n, p] of [[0, 1e308, 0.01], [1, 1e308, 0.01], [2, 1e308, 0.01], [5, 1e308, 0.5], [2 ** 999, 2 ** 1000, 0.5],
  [2 ** 1023, 2 ** 1023 * 1.5, 0.75], [2 ** 1023, 2 ** 1023 * 1.5, 0.5], [1e308, 1.5e308, 0.5], [2 ** 990 * 3, 2 ** 992, 0.75],
  [2 ** 600, 2 ** 601, 0.5], [2 ** 995, 2 ** 996 * 1.5, 1 / 3], [1, 2 ** 1000, 2 ** -1000], [3, 2 ** 1010, 2 ** -1009]]) {
  call('binopdf', [k, n, p]);
}
// n past 2^100: what n p lost to rounding is as large as the standard deviation, or larger.
for (let t = 0; t < 120; t++) {
  const n = int(2 ** 52, 2 ** 53) * 2 ** int(48, t % 3 === 0 ? 900 : 66);
  const p = pick([0.5, 0.25, 0.75, 0.125, random(), random(), random()]);
  call('binopdf', [Math.round(n * p), n, p]);
}
for (const [k, lambda] of [[1e308, 1e308], [1.5e308, 1e308], [2 ** 1000, 2 ** 1000], [2 ** 1023, 2 ** 1023], [2 ** 1023, 2 ** 1023 * 1.5],
  [2 ** 600, 2 ** 600], [1, 1e308], [1e308, 1]]) {
  call('poisspdf', [k, lambda]);
}

// t^2 past the largest double, with a nu above 1e292: t * t overflowed and tcdf gave NaN.
for (const [t, nu] of [[1e155, 1e300], [-1e155, 1e300], [1e155, 1e305], [2e154, 1e308], [-3e154, 1e308], [1e160, 1e308], [1e154, 1e300], [1.4e154, 1e295], [1e200, 1e308],
  [1e300, 1e308], [1e155, 1e292], [1.7e308, 1.7e308], [1.5e154, 1.125e308], [5e153, 1e308], [1.34e154, 1.7e308]]) {
  call('tcdf', [t, nu], false);
  call('tcdf', [t, nu], true);
}

// D18 of the first review (alisti/full-revision-1.md, chapter 9.3): the conventions that follow MATLAB. Each list is a
// group of lines typed in MATLAB R2026b; test_matlab.py holds the values it gave for some of them.
for (const lines of [["[quantile([Inf Inf], 0.5) quantile([1 Inf Inf], 0.7) quantile([-Inf -Inf 1], 0.3) iqr([1 2 3 Inf]) quantile(Inf, 0.5) quantile([Inf -Inf], 0.5) quantile([-Inf -Inf], 0.5) median([-Inf -Inf]) median([Inf Inf]) quantile([1 Inf Inf], 0.5) quantile([1 Inf Inf], 0.4)]"],
  ["quantile([-Inf 1 Inf], [0.3 0.5 0.7])"],
  ["quantile([1 Inf], [0 0.25 0.5 0.75 1])"],
  ["prctile([-Inf 1], [0 25 50 75 100])"],
  ["quantile([-Inf 1 2 3], [0.125 0.2 0.3 0.375])"],
  ["quantile([1 2 3 Inf], [0.625 0.7 0.8 0.875])"],
  ["[quantile([1 2 Inf], 0.5) quantile([1 Inf], 0.5) quantile([1 2 Inf], 0.75) quantile([-Inf 1 2], 0.5) quantile([-Inf Inf], 0.5) median([1 2 Inf]) prctile([1 2 Inf], 50) quantile([1 NaN 3], 0.5) iqr([1 2 Inf]) quantile([-Inf 1 2 Inf], 0.5) quantile([1 2 Inf], 1) quantile([-Inf 1 2], 0)]"],
  ["quantile([1 2 3 Inf], [0.25 0.5 0.625 0.75 0.875])"],
  ["median([1 Inf])"],
  ["median([-Inf Inf])"]]) session(lines);
