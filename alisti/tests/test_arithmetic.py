"""Checks alisti/src/arithmetic.js against NumPy, case by case, from arithmetic.json. BSD-2-Clause.

Every operation must give the same double as NumPy, bit for bit.
pow is checked against x ** y on NumPy doubles, which is C99 pow. numpy.power on arrays differs in one case:
it takes x ^ 0.5 as sqrt(x), so (-inf) ^ 0.5 is nan there and inf in C99, in x ** y and in Alisti.
"""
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
        """The one case where numpy.power and x ** y differ, as the docstring says."""
        with np.errstate(all="ignore"):
            self.assertTrue(np.isnan(np.power(np.float64("-inf"), 0.5)))
        self.assertEqual(np.float64("-inf") ** np.float64(0.5), np.inf)
        js = [c["out"] for c in CASES if c["fn"] == "pow" and c["in"] == ["-inf", "0.5"]]
        self.assertEqual(js, ["inf"])


if __name__ == "__main__":
    unittest.main()
