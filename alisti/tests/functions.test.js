/*
  Alisti Functions Battery

  Copyright (c) 2026, Augusto Damasceno.
  All rights reserved.

  SPDX-License-Identifier: BSD-2-Clause
*/
/* Battery for alisti/src/functions.js. Output: functions.json. Checked by test_functions.py. */
const { functions: F, constants: C, arity, checkArgs } = Alisti.functions;

for (const [name, value] of Object.entries(C)) record('constant', name, enc(value));
for (const name of Object.keys(F)) record('arity', name, arity(name));

const uniform = (lo, hi) => lo + random() * (hi - lo);
// Spread over every magnitude, from 1e-300 to 1e300.
const wide = () => 10 ** uniform(-300, 300) * pick([1, -1]);
const halves = () => int(-1000, 1000) + pick([0.5, 0.25, 0.75, 0]) * pick([1, -1]);

// For each function, where its values are worth testing.
const DOMAIN = {
  sin: () => pick([uniform(-10, 10), uniform(-1e5, 1e5), wide(), Math.PI * int(-100, 100)]),
  cos: () => pick([uniform(-10, 10), uniform(-1e5, 1e5), wide(), Math.PI / 2 * int(-100, 100)]),
  tan: () => pick([uniform(-10, 10), uniform(-1e5, 1e5), wide(), Math.PI / 2 * (2 * int(-50, 50) + 1)]),
  asin: () => uniform(-1, 1),
  acos: () => uniform(-1, 1),
  atan: () => pick([uniform(-10, 10), wide()]),
  sinh: () => pick([uniform(-10, 10), uniform(-720, 720), wide() * 1e-290]),
  cosh: () => pick([uniform(-10, 10), uniform(-720, 720)]),
  tanh: () => pick([uniform(-5, 5), uniform(-30, 30), wide() * 1e-290]),
  asinh: () => pick([uniform(-10, 10), wide()]),
  acosh: () => pick([uniform(1, 10), 10 ** uniform(0, 300)]),
  atanh: () => pick([uniform(-1, 1), 1 - 10 ** uniform(-16, -1)]),
  exp: () => pick([uniform(-10, 10), uniform(-750, 712)]),
  expm1: () => pick([uniform(-1, 1), uniform(-50, 50), wide() * 1e-290]),
  log: () => pick([uniform(0, 10), 10 ** uniform(-320, 308), 1 + uniform(-1e-6, 1e-6)]),
  log10: () => pick([uniform(0, 10), 10 ** uniform(-320, 308), 10 ** int(-300, 300)]),
  log2: () => pick([uniform(0, 10), 10 ** uniform(-320, 308), 2 ** int(-1074, 1023)]),
  log1p: () => pick([uniform(-1, 1), 10 ** uniform(-300, 300), -(10 ** uniform(-300, 0))]),
  sqrt: () => pick([uniform(0, 100), 10 ** uniform(-320, 308), int(0, 10000) ** 2]),
  abs: () => pick([wide(), anyDouble()]),
  floor: () => pick([halves(), uniform(-1e6, 1e6), wide(), anyDouble()]),
  ceil: () => pick([halves(), uniform(-1e6, 1e6), wide(), anyDouble()]),
  round: () => pick([halves(), uniform(-1e6, 1e6), wide(), anyDouble(), 2 ** 52 + pick([0.5, 1.5, -0.5]) ]),
  sign: () => pick([wide(), anyDouble(), 0, -0]),
  fix: () => pick([halves(), uniform(-1e6, 1e6), wide(), anyDouble(), 2 ** 52 + pick([0.5, 1.5, -0.5]) ]),
};

// round(x, n), nthroot(x, n) and the functions of degrees have batteries of their own, below.
const DEGREES = ['sind', 'cosd', 'tand', 'deg2rad', 'rad2deg'];
for (const [name, f] of Object.entries(F)) {
  if (name === 'nthroot' || name === 'gcd' || name === 'lcm' || DEGREES.includes(name)) continue;
  if (arity(name)[1] === 1 || name === 'round') {
    for (const x of SPECIAL) record(name, [enc(x)], enc(f(x)));
    for (let n = 0; n < 300; n++) { const x = DOMAIN[name](); record(name, [enc(x)], enc(f(x))); }
  } else {
    for (const x of SPECIAL) for (const y of SPECIAL) record(name, [enc(x), enc(y)], enc(f(x, y)));
    for (let n = 0; n < 300; n++) {
      const x = pick([uniform(-10, 10), wide()]);
      const y = pick([uniform(-10, 10), wide()]);
      record(name, [enc(x), enc(y)], enc(f(x, y)));
    }
  }
}

// round(x, n), as numpy.round(x, n). Ties and digits that doubles cannot hold, both signs of n, and n past 10^308.
const HAND_ROUND = [[2.5, 0], [2.675, 2], [0.125, 2], [0.375, 2], [-2.675, 2], [1234.5678, -2], [1250, -2], [1350, -2],
  [-0.4, 0], [0.04, 1], [-0.04, 1], [1e300, 2], [1e300, -300], [1.5, 22], [1.5, 23], [1.5, 308], [1.5, 309],
  [1e-300, 300], [123.456, -400], [0, -400], [Infinity, 2], [NaN, 2], [5e-324, 1000], [-5e-324, 1000]];
for (const [x, n] of HAND_ROUND) record('round', [enc(x), enc(n)], enc(F.round(x, n)));
for (let k = 0; k < 600; k++) {
  const x = pick([halves() / pick([1, 10, 100, 1000]), uniform(-1e6, 1e6), wide(), anyDouble()]);
  const n = pick([int(-3, 6), int(-20, 20), int(-330, 330)]);
  record('round', [enc(x), enc(n)], enc(F.round(x, n)));
}
// Which value must be a whole number: the engine gives an error there. -1 when all are fine.
for (const n of [2, -2, 0, -0, 2.5, NaN, Infinity, 2147483647, -2147483647, 2147483648, -2147483648, 1e300]) {
  record('check', ['round', enc(1.5), enc(n)], checkArgs('round', [1.5, n]));
}
record('check', ['round', enc(1.5)], checkArgs('round', [1.5]));

// nthroot(x, n). Perfect powers, where the root is a whole number, any double, and n from 2 to 2^53 and past it.
const ROOT_N = () => pick([2, 3, 3, 4, 5, 7, int(-10, 10), int(-1000, 1000), int(2, 2 ** 30), 2 ** 30 + int(1, 9),
  pick([2 ** 31 + 1, 1e15 + 1, 2 ** 53, 1e300, -1e300])]);
const HAND_ROOT = [[-421875000, 3], [-27, 3], [64, 3], [2, 3], [1e300, 3], [81, 4], [-16, 4], [32, -5], [3 ** 20, 20],
  [8, 1.5], [2, 0.1], [-8, 1 / 3]];
for (const [x, n] of HAND_ROOT) record('nthroot', [enc(x), enc(n)], enc(F.nthroot(x, n)));
for (const x of SPECIAL) for (const n of SPECIAL) record('nthroot', [enc(x), enc(n)], enc(F.nthroot(x, n)));
for (let k = 0; k < 1500; k++) {
  let x;
  let n = ROOT_N();
  switch (int(0, 4)) {
    case 0: { const m = int(-60, 60); n = int(2, 25); x = m ** n; break; }
    case 1: x = uniform(-100, 100); break;
    case 2: x = wide(); break;
    case 3: x = 2 ** int(-1074, 1023) * pick([1, -1]); break;
    default: x = anyDouble();
  }
  record('nthroot', [enc(x), enc(n)], enc(F.nthroot(x, n)));
}
// n that is not a whole number, as MATLAB allows for x >= 0.
for (let k = 0; k < 300; k++) {
  const x = pick([uniform(0, 100), 10 ** uniform(-300, 300)]);
  const n = pick([uniform(1, 10), uniform(-10, -1), int(1, 9) + 0.5, 1 / int(2, 9) * pick([1, -1])]);
  record('nthroot', [enc(x), enc(n)], enc(F.nthroot(x, n)));
}

// hypot(x, y), as numpy.hypot: glibc's steps, which are not always the nearest double. Pairs of every scale, close
// pairs, and the edges where glibc scales (2^511 and 2^-511) or stops (one value 2^54 times the other).
for (let k = 0; k < 3000; k++) {
  const x = pick([uniform(-10, 10), wide(), 2 ** uniform(500, 520), 2 ** uniform(-530, -500), anyDouble()]);
  const y = pick([uniform(-10, 10), x * uniform(0.1, 3), x * 2 ** int(-60, -50), wide(), anyDouble()]);
  record('hypot', [enc(x), enc(y)], enc(F.hypot(x, y)));
}

// mod(x, y) and rem(x, y): whole numbers of both signs, multiples, values of every scale, and y far larger or smaller
// than x, where fmod keeps every bit.
for (const name of ['mod', 'rem']) {
  for (let k = 0; k < 2000; k++) {
    let x;
    let y;
    switch (int(0, 4)) {
      case 0: x = int(-50, 50); y = pick([int(-12, 12), 0, -0]); break;
      case 1: y = pick([int(1, 9), -int(1, 9), uniform(-5, 5)]); x = y * int(-20, 20) + pick([0, -0, 0.5]); break;
      case 2: x = wide(); y = wide(); break;
      case 3: x = uniform(-1e6, 1e6); y = pick([Math.PI, 2 * Math.PI, 0.1, -0.1, 1e-300]); break;
      default: x = anyDouble(); y = anyDouble();
    }
    record(name, [enc(x), enc(y)], enc(F[name](x, y)));
  }
}
// gcd(x, y) and lcm(x, y) of whole numbers: the engine lets only whole numbers through (lcm from 1 up). Small values,
// products of powers of small primes, and values up to 2^53 and past it, where lcm rounds once.
const smooth = () => 2 ** int(0, 30) * 3 ** int(0, 12) * 5 ** int(0, 8) * 7 ** int(0, 6);
for (let k = 0; k < 3000; k++) {
  let x;
  let y;
  switch (int(0, 3)) {
    case 0: x = int(1, 100); y = int(1, 100); break;
    case 1: x = smooth(); y = smooth(); break;
    case 2: x = int(1, 2 ** 31) * int(1, 2 ** 22); y = int(1, 2 ** 31); break;
    default: x = 2 ** int(0, 1000) * int(1, 99); y = 2 ** int(0, 1000) * int(1, 99);
  }
  record('lcm', [enc(x), enc(y)], enc(F.lcm(x, y)));
  const sx = pick([1, -1]);
  const sy = pick([1, -1]);
  record('gcd', [enc(sx * x), enc(sy * y)], enc(F.gcd(sx * x, sy * y)));
}
for (const [x, y] of [[0, 0], [0, 5], [-5, 0], [-0, 3], [2 ** 53, 6], [2 ** 1023, 3 * 2 ** 1000], [1, 1]]) {
  record('gcd', [enc(x), enc(y)], enc(F.gcd(x, y)));
}

// Degrees: at every multiple of 15, four turns each way, and at random. They come last, so the cases above stay the same.
const ANGLE = {
  deg2rad: () => pick([uniform(-720, 720), wide(), anyDouble()]),
  rad2deg: () => pick([uniform(-10, 10), wide(), anyDouble()]),
  sind: () => pick([uniform(-360, 360), uniform(-1e5, 1e5), 10 ** uniform(-300, 300), 90 * int(-9, 9) + 10 ** uniform(-12, 0)]),
  cosd: () => pick([uniform(-360, 360), uniform(-1e5, 1e5), 10 ** uniform(-300, 300), 90 * int(-9, 9) + 10 ** uniform(-12, 0)]),
  tand: () => pick([uniform(-360, 360), uniform(-1e5, 1e5), 10 ** uniform(-300, 300), 90 * int(-9, 9) + 10 ** uniform(-12, 0)]),
};
for (const name of DEGREES) {
  for (const x of SPECIAL) record(name, [enc(x)], enc(F[name](x)));
  for (let a = -1440; a <= 1440; a += 15) record(name, [enc(a)], enc(F[name](a)));
  for (let n = 0; n < 300; n++) { const x = ANGLE[name](); record(name, [enc(x)], enc(F[name](x))); }
}

// tanh in each of its ranges: below 1, where the quotient is corrected, near 0, up to 22 and past it, and at the ends.
for (let n = 0; n < 3000; n++) {
  const x = pick([uniform(-1, 1), 2 ** uniform(-30, 0), uniform(1, 22), -(2 ** uniform(-6, 0)), uniform(-25, 25)]);
  record('tanh', [enc(x)], enc(F.tanh(x)));
}
for (const x of [1, -1, 22, -22, 2 ** -28, -(2 ** -28), 2 ** -28 * (1 - 2 ** -53), 1 - 2 ** -53, 1 + 2 ** -52, 22 - 2 ** -48, 19.0615, 0.4773148335516453, 0.43659589524116466]) {
  record('tanh', [enc(x)], enc(F.tanh(x)));
}

// D18 of the first review: the conventions that follow MATLAB, by hand. A tie of round goes away from 0, also with
// digits; atan2 of two zeros is 0; hypot with a NaN is NaN.
for (const x of [0.5, -0.5, 1.5, -1.5, 2.5, -2.5, 0.49999999999999994, -0.49999999999999994, 4503599627370495.5, -4503599627370495.5, 2 ** 52 + 1, -0, -0.2]) record('round', [enc(x)], enc(F.round(x)));
for (const [x, n] of [[2.5, 0], [0.25, 1], [-0.25, 1], [0.125, 2], [-0.125, 2], [1.005, 2], [25, -1], [-25, -1], [150, -2], [-150, -2], [5, -1], [-5, -1], [0.375, 2], [2.5, 1]]) record('round', [enc(x), enc(n)], enc(F.round(x, n)));
for (const y of [0, -0]) for (const x of [0, -0]) record('atan2', [enc(y), enc(x)], enc(F.atan2(y, x)));
for (const [x, y] of [[Infinity, NaN], [NaN, Infinity], [-Infinity, NaN], [NaN, -Infinity], [NaN, NaN], [NaN, 0], [1, NaN]]) record('hypot', [enc(x), enc(y)], enc(F.hypot(x, y)));
