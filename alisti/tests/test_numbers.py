#!/usr/bin/env python3
"""
  Alisti Numbers Tests

  Copyright (c) 2026, Augusto Damasceno.
  All rights reserved.

  SPDX-License-Identifier: BSD-2-Clause
"""

__author__ = "Augusto Damasceno"
__version__ = "0.1"
__copyright__ = "Copyright (c) 2026, Augusto Damasceno."
__license__ = "BSD-2-Clause"

# Checks alisti/src/special.js and numbers.js from numbers.json.
#
# NumPy has none of these functions. gamma, gammaln, beta, erf, erfc and erfinv are checked against the exact value,
# rounded once (exact.py: mpmath with 400 bits or more, checked by MPFR). Each may differ from it by the ULPs in LIMITS.
# beta with z + w above 1000 takes a power and exp, so its error grows with the exponents: see test_beta_large.
# Whole numbers must be exact: Python's math and itertools, and GMP's prime test.

import unittest

import numpy as np

import exact
import numbers_ref
import oracle
from common import dec, load, report, ulps, value
from test_engine import check, expected

CASES = load("numbers")
# erfinv ends with one Newton step on erf or erfc, which are 1 ULP from the exact value themselves: 2 ULP in about 1
# case in 1000 (2 of 1535 with seed 777, none with the seed of the repository).
LIMITS = {"gamma": 1, "gammaln": 2, "beta": 1, "erf": 1, "erfc": 2, "erfinv": 2}
# The results printed in MATLAB's documentation, to the 4 decimals or 5 digits shown there.
MATLAB = {
    "gamma(0.5)": 1.7725, "gamma(-3.5:3.5)": [0.2701, -0.9453, 2.3633, -3.5449, 1.7725, 0.8862, 1.3293, 3.3234], "factorial(10)": 3628800,
    "factorial([0 1 2; 3 4 5])": [[1, 1, 2], [6, 24, 120]], "factorial([5 10 15 20])": [120, 3628800, 1307674368000, 2432902008176640000],
    "erf(0.76)": 0.7175, "erf([-0.5 0 1 0.72])": [-0.5205, 0, 0.8427, 0.6914], "erf([0.29 -0.11; 3.1 -2.9])": [[0.3183, -0.1236], [1, -1]],
    "erfc(0.35)": 0.6206, "erfc([-0.5 0 1 0.72])": [1.5205, 1, 0.1573, 0.3086], "erfc([0.29 -0.11; 3.1 -2.9])": [[0.6817, 1.1236], [0, 2]],
    "erfinv(0.25)": 0.2253, "erfinv([-2 -1 1 2])": [np.nan, -np.inf, np.inf, np.nan], "erfinv([0 -0.5; 0.9 -0.2])": [[0, -0.4769], [1.1631, -0.1791]],
    "nchoosek(5, 4)": 5, "nchoosek(2:2:10, 4)": [[2, 4, 6, 8], [2, 4, 6, 10], [2, 4, 8, 10], [2, 6, 8, 10], [4, 6, 8, 10]],
    "nchoosek([10 20 30], 2)": [[10, 20], [10, 30], [20, 30]], "primes(25)": [2, 3, 5, 7, 11, 13, 17, 19, 23], "primes(12)": [2, 3, 5, 7, 11],
    "isprime([2 3 0 6 10])": [1, 1, 0, 0, 0], "isprime([333 71 99])": [0, 1, 0], "factor(200)": [2, 2, 2, 5, 5], "factor(138)": [2, 3, 23],
    "perms([2 4 6])": [[6, 4, 2], [6, 2, 4], [4, 6, 2], [4, 2, 6], [2, 6, 4], [2, 4, 6]], "gamma(172)": np.inf, "factorial(171)": np.inf,
    "perms([1023 4095 65535])": [[65535, 4095, 1023], [65535, 1023, 4095], [4095, 65535, 1023], [4095, 1023, 65535], [1023, 65535, 4095], [1023, 4095, 65535]],
    "perms([1+1i 2+1i 3+1i])": [[3 + 1j, 2 + 1j, 1 + 1j], [3 + 1j, 1 + 1j, 2 + 1j], [2 + 1j, 3 + 1j, 1 + 1j], [2 + 1j, 1 + 1j, 3 + 1j], [1 + 1j, 3 + 1j, 2 + 1j], [1 + 1j, 2 + 1j, 3 + 1j]],
    "beta((1:10)', 3)": [[1 / n] for n in (3, 12, 30, 60, 105, 168, 252, 360, 495, 660)],
}


class NumbersTests(unittest.TestCase):
    def test_special(self):
        for name, limit in LIMITS.items():
            with self.subTest(name):
                rows = [c for c in CASES if c["fn"] == name]
                bad, rounded, worst = [], 0, 0
                for c in rows:
                    want = np.float64(numbers_ref.special(name, *(float(dec(v)) for v in c["in"])))
                    d = ulps(dec(c["out"]), want)
                    rounded += d == 0
                    worst = max(worst, d)
                    if d > limit:
                        bad.append(f"{name}{tuple(c['in'])}: js {c['out']}, exact {want!r} ({d} ULP)")
                report(self, name, bad, len(rows), f", {rounded} rounded correctly, the rest within {worst} ULP")

    def test_beta_large(self):
        # beta(z, w) for w <= z is s^-w exp(-t) gamma(w), with s = z + w and t about w^2 / 2z. t takes about four roundings,
        # each up to t * eps / 2, and they show in beta as they are. The power counts once for each part it is split into.
        rows, bad, worst = [c for c in CASES if c["fn"] == "beta_large"], [], 0.0
        eps = 2.0 ** -52
        for c in rows:
            js, args = float(dec(c["out"])), [float(dec(v)) for v in c["in"]]
            v = exact.true_value("beta", args)
            if v < 1e-300:  # subnormal or 0, where a relative error says little
                ok = js <= 1.01e-300
            else:
                off = float(abs(exact.mp.mpf(js) - v) / v) / eps
                w, z = sorted(args)
                size = 2 + w * w / z + w * np.log2(z + w) / 1000
                worst = max(worst, off / size)
                ok = off <= size
            if not ok:
                bad.append(f"beta{tuple(args)}: js {js!r}, exact {exact.to_double(v)!r}")
        report(self, "beta with large values", bad, len(rows), f", error at most {worst:.2f} of the bound")

    def test_lines(self):
        bad, lines, errors = [], 0, 0
        for c in CASES:
            if c["fn"] not in ("session", "docs"):
                continue
            names = {}
            for text, js in zip(c["in"], c["out"]):
                lines += 1
                node = oracle.tree(oracle.command(text))
                want = expected(node, names)
                errors += want[0] != "value"
                why = check(text, js, want, node)
                if why:
                    bad.append(f"{text}: {why[:300]}")
        report(self, "lines", bad, lines, f", {errors} of them errors in both")

    def test_matlab(self):
        """The results MATLAB's documentation prints, in every digit."""
        bad, seen = [], set()
        for c in CASES:
            for text, js in zip(c["in"], c["out"]) if c["fn"] == "docs" else ():
                if text in MATLAB:
                    seen.add(text)
                    if not np.allclose(oracle.as2d(value(js)), np.atleast_2d(MATLAB[text]), rtol=1e-12, atol=5.1e-5, equal_nan=True):
                        bad.append(f"{text}: js {value(js)}, MATLAB {MATLAB[text]}")
        self.assertEqual(seen, set(MATLAB))
        report(self, "MATLAB's documentation", bad, len(seen))


if __name__ == "__main__":
    unittest.main()
