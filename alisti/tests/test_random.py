#!/usr/bin/env python3
"""
  Alisti Random Tests

  Copyright (c) 2026, Augusto Damasceno.
  All rights reserved.

  SPDX-License-Identifier: BSD-2-Clause
"""

__author__ = "Augusto Damasceno"
__version__ = "0.1"
__copyright__ = "Copyright (c) 2026, Augusto Damasceno."
__license__ = "BSD-2-Clause"

# Checks alisti/src/random.js against numpy.random.RandomState, case by case, from random.json.
#
# The 32-bit draws and rand must be NumPy's, bit for bit. randn uses log and sqrt, so it may differ by
# INEXACT_ULPS. Each draw of randn uses the same uniform values as NumPy, so any larger gap is a real error.

import unittest

import numpy as np

from common import dec, load, report, ulps

CASES = load("random")
INEXACT_ULPS = 2


def rows(fn):
    return [c for c in CASES if c["fn"] == fn]


class Random(unittest.TestCase):
    def test_next32(self):
        bad = []
        for c in rows("next32"):
            want = np.random.RandomState(c["in"]).randint(0, 2 ** 32, size=len(c["out"]), dtype=np.uint32).tolist()
            if c["out"] != want:
                k = next(i for i, (x, y) in enumerate(zip(c["out"], want)) if x != y)
                bad.append(f"seed {c['in']}: draw {k} is {c['out'][k]}, numpy {want[k]}")
        report(self, "next32", bad, len(rows("next32")))

    def test_rand(self):
        bad = []
        for c in rows("rand"):
            seed = 0 if c["in"] == "new" else c["in"]
            want = np.random.RandomState(seed).random_sample(len(c["out"]))
            for k, (x, y) in enumerate(zip(c["out"], want)):
                if ulps(dec(x), y):
                    bad.append(f"seed {c['in']}: rand {k} is {x}, numpy {y!r}")
                    break
        report(self, "rand", bad, len(rows("rand")), ", bit for bit")

    def test_randn(self):
        bad, worst = [], 0
        for c in rows("randn"):
            want = np.random.RandomState(c["in"]).standard_normal(len(c["out"]))
            for k, (x, y) in enumerate(zip(c["out"], want)):
                u = ulps(dec(x), y)
                worst = max(worst, u)
                if u > INEXACT_ULPS:
                    bad.append(f"seed {c['in']}: randn {k} is {x}, numpy {y!r} ({u} ULP)")
                    break
        report(self, "randn", bad, len(rows("randn")), f", largest gap {worst} ULP")

    def test_mixed(self):
        bad = []
        for c in rows("mixed"):
            seed, steps = c["in"]
            g = np.random.RandomState(seed)
            for (op, *s), x in zip(steps, c["out"]):
                if op == "seed":
                    g.seed(s[0])
                    continue
                y = g.random_sample() if op == "rand" else g.standard_normal()
                if ulps(dec(x), y) > (0 if op == "rand" else INEXACT_ULPS):
                    bad.append(f"{c['in']}: {op} gave {x}, numpy {y!r}")
                    break
        report(self, "mixed", bad, len(rows("mixed")))


if __name__ == "__main__":
    unittest.main()
