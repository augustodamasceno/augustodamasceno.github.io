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

import numeric_ref
from common import dec, load, report, ulps

CASES = load("arithmetic")
# pow: the C pow, x ** y of two NumPy doubles, with x * x for 2 and sqrt(x) for 0.5 (numeric_ref.power says why).
NUMPY = {"add": np.add, "sub": np.subtract, "mul": np.multiply, "div": np.divide, "pow": numeric_ref.power,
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

    def test_square_and_root(self):
        """x^2 is x * x and x^0.5 is sqrt(x), bit for bit, also where the C pow is one ULP away."""
        rows = [c for c in CASES if c["fn"] == "pow" and c["in"][1] in ("2", "0.5")]
        bad, apart = [], 0
        with np.errstate(all="ignore"):
            for c in rows:
                x, y = (dec(v) for v in c["in"])
                want = x * x if y == 2 else np.float64(np.inf) if x == -np.inf else np.sqrt(x + 0.0)
                apart += ulps(x ** y, want) != 0
                if ulps(dec(c["out"]), want):
                    bad.append(f"pow{tuple(c['in'])}: js {c['out']}, exact {want!r}")
        self.assertGreater(apart, 0, "no case where the C pow differs from x * x or sqrt(x)")
        report(self, "pow, exponents 2 and 0.5", bad, len(rows), f", {apart} where the C pow is another double")


if __name__ == "__main__":
    unittest.main()
