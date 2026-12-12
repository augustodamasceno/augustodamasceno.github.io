/*
  Alisti Random Battery

  Copyright (c) 2026, Augusto Damasceno.
  All rights reserved.

  SPDX-License-Identifier: BSD-2-Clause
*/
/* Battery for alisti/src/random.js. Output: random.json. Checked by test_random.py. */
const { create } = Alisti.random;
const SEEDS = [0, 1, 2, 42, 5489, 12345, 2 ** 31 - 1, 2 ** 31, 2 ** 32 - 1];

// The first 32-bit draws, past the first twist (624 words).
for (const seed of SEEDS) {
  const g = create(seed);
  record('next32', seed, Array.from({ length: 1300 }, () => g.next32()));
}
// rand and randn after rng(seed).
for (const seed of SEEDS) {
  const g = create(seed);
  record('rand', seed, Array.from({ length: 700 }, () => enc(g.rand())));
  const h = create(seed);
  record('randn', seed, Array.from({ length: 701 }, () => enc(h.randn())));
}
// A new generator is rng(0).
record('rand', 'new', Array.from({ length: 5 }, ((g) => () => enc(g.rand()))(create())));
// Mixed calls: randn keeps its second value across rand calls, and seed drops it, as NumPy's legacy generator.
for (let n = 0; n < 60; n++) {
  const seed = pick(SEEDS);
  const g = create(seed);
  const steps = Array.from({ length: int(1, 40) }, () => {
    const r = random();
    if (r < 0.45) return ['rand'];
    if (r < 0.9) return ['randn'];
    return ['seed', pick(SEEDS)];
  });
  const out = steps.map(([op, s]) => (op === 'seed' ? (g.seed(s), null) : enc(g[op]())));
  record('mixed', [seed, steps], out);
}
