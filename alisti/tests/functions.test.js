/*
  Alisti Functions Battery

  Copyright (c) 2026, Augusto Damasceno.
  All rights reserved.

  SPDX-License-Identifier: BSD-2-Clause
*/
/* Battery for alisti/src/functions.js. Output: functions.json. Checked by test_functions.py. */
const { functions: F, constants: C, arity } = Alisti.functions;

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
  cbrt: () => pick([uniform(-100, 100), wide(), int(-1000, 1000) ** 3]),
  abs: () => pick([wide(), anyDouble()]),
  floor: () => pick([halves(), uniform(-1e6, 1e6), wide(), anyDouble()]),
  ceil: () => pick([halves(), uniform(-1e6, 1e6), wide(), anyDouble()]),
  round: () => pick([halves(), uniform(-1e6, 1e6), wide(), anyDouble(), 2 ** 52 + pick([0.5, 1.5, -0.5]) ]),
};

for (const [name, f] of Object.entries(F)) {
  if (f.length === 1) {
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
