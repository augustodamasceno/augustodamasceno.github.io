/*
  Alisti Numbers Battery

  Copyright (c) 2026, Augusto Damasceno.
  All rights reserved.

  SPDX-License-Identifier: BSD-2-Clause
*/
/* Battery for alisti/src/special.js and numbers.js. Output: numbers.json. Checked by test_numbers.py. */
const S = Alisti.special;
const { evaluate } = Alisti.engine;
const uniform = (lo, hi) => lo + random() * (hi - lo);
const power10 = (lo, hi) => 10 ** uniform(lo, hi);
const put = (name, ...x) => record(name, x.map(enc), enc(S[name](...x)));

// One function at a time: the special values, whole and half numbers, then random ones over the whole domain.
const EDGES = [0, -0, 1, -1, 2, -2, 0.5, -0.5, NaN, Infinity, -Infinity, 5e-324, -5e-324, 1e-310, 2.2250738585072014e-308, 1e-20, -1e-20, 1.7976931348623157e308, -1.7976931348623157e308];
for (const name of ['gamma', 'erf', 'erfc', 'erfinv', 'gammaln']) for (const x of EDGES) if (name !== 'gammaln' || !(x < 0)) put(name, x);
for (let k = 1; k < 175; k++) { put('gamma', k); put('gammaln', k); put('gamma', k + 0.5); put('gamma', 0.5 - k); put('gamma', -k - 14); }
// The ends of the ranges of each formula.
for (const x of [1.0661242449683624, 2.0661242449683624, 171.6243769563027, 171.62437695630272, 171.63, -184, -183.99999, -184.5, -185.5, -190.5, -1e6 - 0.5]) put('gamma', x);
for (const x of [0.23164, 0.7316, 0.9, 1.23, 1.4616321449683623, 1.7316, 8, 7.999999, 1e17, 1e306]) for (const d of [1 - 2 ** -52, 1, 1 + 2 ** -52]) put('gammaln', x * d);
for (const x of [0.25, 0.84375, 1.25, 1 / 0.35, 6, 26.5, 27.2, 27.3, 28]) for (const d of [1 - 2 ** -52, 1, 1 + 2 ** -52]) for (const s of [1, -1]) { put('erf', s * x * d); put('erfc', s * x * d); }
for (const x of [0.85, 1 - 2 ** -53, 1 - 2 ** -30, 1 - 2 * Math.exp(-25)]) for (const d of [1 - 2 ** -53, 1]) { put('erfinv', x * d); put('erfinv', -x * d); }
const DOMAIN = {
  gamma: () => pick([uniform(0, 3), uniform(3, 171.6), uniform(-10, 0), uniform(-184, -10), power10(-307, 0), int(-20, -1) + pick([1, -1]) * power10(-14, -2)]),
  gammaln: () => pick([uniform(0, 3), uniform(2, 10), power10(0, 300), power10(-300, 0), 1 + uniform(-1e-3, 1e-3), 2 + uniform(-1e-3, 1e-3)]),
  erf: () => pick([uniform(-1.3, 1.3), uniform(-6.2, 6.2), power10(-307, 0)]),
  erfc: () => pick([uniform(-1.3, 1.3), uniform(-6.2, 1), uniform(1, 27.2), power10(-307, 0)]),
  erfinv: () => pick([uniform(-1, 1), uniform(-0.3, 0.3), 1 - power10(-16, 0), power10(-307, -1)]),
};
for (const [name, draw] of Object.entries(DOMAIN)) for (let n = 0; n < 1500; n++) put(name, draw());
for (const z of [0, 1, 0.5, Infinity, NaN, 3, 1e-300, 700, 1e300]) for (const w of [0, 1, 0.5, Infinity, NaN, 3, 1e-300, 700, 1e300]) record(z * w > 0 && z + w > 1000 && z + w < Infinity ? 'beta_large' : 'beta', [enc(z), enc(w)], enc(S.beta(z, w)));
for (let n = 0; n < 1500; n++) put('beta', ...pick([() => [uniform(0, 5), uniform(0, 5)], () => [uniform(0, 500), uniform(0, 500)], () => [power10(-10, 0), power10(-10, 2)], () => [power10(-300, 0), power10(-5, 0)]])());
for (let n = 0; n < 800; n++) record('beta_large', ...((z, w) => [[enc(z), enc(w)], enc(S.beta(z, w))])(...pick([() => [power10(3, 9), uniform(0, 50)], () => [uniform(100, 300), uniform(800, 1500)], () => [power10(3, 15), power10(-5, 0)]])()));

// Lines through the engine: every kind of value in each place, and the results MATLAB's documentation prints.
const session = (lines, fn = 'session') => {
  const ws = Alisti.workspace.create();
  record(fn, lines, lines.map((text) => attempt(() => encodeStatement(text, evaluate(text, ws)))));
};
const DOCS = ['gamma(0.5)', 'x = -3.5:3.5; ', 'gamma(-3.5:3.5)', 'factorial(10)', 'factorial([0 1 2; 3 4 5])', 'factorial([5 10 15 20])', 'erf(0.76)', 'erf([-0.5 0 1 0.72])', 'erf([0.29 -0.11; 3.1 -2.9])',
  'erfc(0.35)', 'erfc([-0.5 0 1 0.72])', 'erfc([0.29 -0.11; 3.1 -2.9])', 'erfc(10)', 'erfinv(0.25)', 'erfinv([-2 -1 1 2])', 'erfinv([0 -0.5; 0.9 -0.2])', 'nchoosek(5, 4)', 'nchoosek(2:2:10, 4)', 'nchoosek([10 20 30], 2)',
  'primes(25)', 'primes(12)', 'isprime([2 3 0 6 10])', 'isprime([333 71 99])', 'factor(200)', 'factor(138)', 'perms([2 4 6])', 'perms([1023 4095 65535])', 'beta((1:10)\', 3)', 'gamma(172)', 'factorial(171)', 'perms([1+1i 2+1i 3+1i])'];
session(DOCS, 'docs');
const KINDS = ['3', '0', '1', '-1', '2.5', 'NaN', 'Inf', '-Inf', '[]', 'zeros(1, 0)', 'zeros(0, 3)', '[1 2; 3 4]', '[3 1 2]', "[3; 1]", 'true', '[true false]', '2i', '[1+2i 3]', "'a'", "'abc'", "''", '"ab"', '{}', '{1}', 'struct()', '@sin', '1e17', '2^53'];
for (const name of ['gamma', 'gammaln', 'erf', 'erfc', 'erfinv', 'factorial', 'primes', 'isprime', 'factor', 'perms']) session([name + '()', name + '(1, 2)', ...KINDS.map((v) => name + '(' + v + ')')]);
for (const name of ['beta', 'nchoosek']) session([name + '(1)', name + '(1, 2, 3)', ...KINDS.flatMap((v) => [name + '(' + v + ', 2)', name + '([1 2 3], ' + v + ')', name + '(5, ' + v + ')'])]);
session(['nchoosek(3, 5)', 'nchoosek(0, 0)', 'nchoosek(1:3, 5)', 'nchoosek(1:3, 0)', 'nchoosek(1:3, 3)', "nchoosek('abcd', 3)", 'nchoosek([1i 2 3i], 2)', 'nchoosek([true false true], 2)', 'nchoosek(1000, 500)', 'nchoosek(1029, 514)', 'nchoosek(1030, 515)', 'nchoosek(1e9, 4)', 'nchoosek(2^53, 3)', 'nchoosek(2^53, 2^52)', 'nchoosek(60, 30)',
  'nchoosek(1:40, 20)', 'nchoosek((1:4)\', 2)', 'perms(1:4)', 'perms(1:7)', 'perms(1:9)', 'perms(1:10)', "perms('abc')", 'perms((1:3)\')', 'perms([1 1])', 'primes(2)', 'primes(true)', 'primes(false)', 'primes(3)', 'primes(1000)', 'primes(1e9)', 'numel(primes(1e6))', 'sum(primes(2e6))',
  'factor(2^53)', 'factor(9007199254740991)', 'factor(9007199254740881)', 'factor(94906249^2)', 'factor(600851475143)', 'factor(6)', 'factor(25)', 'factor(1e15 + 37)', 'isprime(9007199254740881)', 'isprime(3215031751)', 'isprime(1e15 + 37)', 'isprime(561:570)', 'gamma = 3', 'x = factorial(5) + 1', 'v = perms(1:3); v(1, :)', 'erf(1)^2', 'gamma(5) == factorial(4)']);
for (let n = 0; n < 150; n++) {
  const a = int(0, 70);
  const m = pick([int(0, 2000), int(0, 1e6), int(0, 2 ** 31) * int(1, 4e6), int(3, 3e7) * int(3, 3e8)]);
  session(['nchoosek(' + a + ', ' + int(0, a) + ')', 'factor(' + m + ')', 'isprime([' + [m, m + 1, int(0, 1e5), 2 * int(0, 2 ** 50) + 1, 2 * int(0, 2 ** 52 - 1) + 1].join(' ') + '])', 'primes(' + int(0, 5000) + ')', 'nchoosek([' + Array.from({ length: int(2, 7) }, () => int(-9, 9)).join(' ') + '], ' + int(0, 5) + ')']);
}
