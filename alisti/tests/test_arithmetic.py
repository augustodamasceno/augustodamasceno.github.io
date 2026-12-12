#!/usr/bin/env python3
"""
  Alisti Arithmetic Tests

  Copyright (c) 2026, Augusto Damasceno.
  All rights reserved.

  SPDX-License-Identifier: BSD-2-Clause
"""

__author__ = "Augusto Damasceno"
__version__ = "0.1"
__copyright__ = "Copyright (c) 2026, Augusto Damasceno."
__license__ = "BSD-2-Clause"

# Checks alisti/src/arithmetic.js against NumPy, case by case, from arithmetic.json.
#
# Every operation must give the same double as NumPy, bit for bit.
# pow is checked against x ** y on NumPy doubles, which is the C pow. numpy.power differs when the exponent is one
# number: it takes x ^ 0.5 as sqrt(x). So numpy.power(-inf, 0.5) is nan and numpy.power(-0.0, 0.5) is -0.0, where
# C pow, x ** y and Alisti give +inf and +0. Source and the C rule: the comment on pow in alisti/src/arithmetic.js.

import unittest

import numpy as np

from common import dec, load, report, ulps

CASES = load("arithmetic")
NUMPY = {"add": np.add, "sub": np.subtract, "mul": np.multiply, "div": np.divide, "pow": lambda x, y: x ** y,
         "neg": np.negative, "pos": np.positive}


class Arithmetic(unittest.TestCase):
    def check(self, fn, limit=0):
        rows = [c for c in CASES if c["fn"] == fn]
        self.assertTrue(rows, f"no cases for {fn}")
        bad, worst, exact = [], 0, 0
        with np.errstate(all="ignore"):
            for c in rows:
                want = NUMPY[fn](*(dec(v) for v in c["in"]))
                d = ulps(dec(c["out"]), want)
                worst = max(worst, d)
                exact += d == 0
                if d > limit:
                    bad.append(f"{fn}{tuple(c['in'])}: js {c['out']}, numpy {want!r} ({d} ULP)")
        extra = ", all bit for bit" if exact == len(rows) else f", {exact} bit for bit, the rest within {worst} ULP"
        report(self, fn, bad, len(rows), extra)

    def test_add(self):
        self.check("add")

    def test_sub(self):
        self.check("sub")

    def test_mul(self):
        self.check("mul")

    def test_div(self):
        self.check("div")

    def test_neg(self):
        self.check("neg")

    def test_pos(self):
        self.check("pos")

    def test_pow(self):
        self.check("pow")

    def test_numpy_power_sqrt(self):
        """The two cases where numpy.power and x ** y differ, as the comment at the top says."""
        with np.errstate(all="ignore"):
            self.assertTrue(np.isnan(np.power(np.float64("-inf"), 0.5)))
            self.assertTrue(np.signbit(np.power(np.float64("-0.0"), 0.5)))
        self.assertEqual(np.float64("-inf") ** np.float64(0.5), np.inf)
        self.assertFalse(np.signbit(np.float64("-0.0") ** np.float64(0.5)))
        # With an array of exponents numpy.power takes the C pow too.
        self.assertEqual(np.power(np.array([-np.inf]), np.array([0.5]))[0], np.inf)
        js = {c["in"][0]: c["out"] for c in CASES if c["fn"] == "pow" and c["in"] in (["-inf", "0.5"], ["-0", "0.5"])}
        self.assertEqual(js, {"-inf": "inf", "-0": "0"})


if __name__ == "__main__":
    unittest.main()
