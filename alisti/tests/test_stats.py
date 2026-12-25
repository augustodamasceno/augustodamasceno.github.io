#!/usr/bin/env python3
"""
  Alisti Statistics Tests

  Copyright (c) 2026, Augusto Damasceno.
  All rights reserved.

  SPDX-License-Identifier: BSD-2-Clause
"""

__author__ = "Augusto Damasceno"
__version__ = "0.1"
__copyright__ = "Copyright (c) 2026, Augusto Damasceno."
__license__ = "BSD-2-Clause"

# Checks alisti/src/stats.js from stats.json.
#
# 1. The distributions, one value at a time, against the exact value (stats_ref.py: mpmath, checked by MPFR and SciPy). The bounds
#    are in LIMITS, in ULPs. Those of tcdf, binopdf and poisspdf grow with the logarithm of the result, which goes through exp.
# 2. Every line gives what the reference gives, bit for bit, or the same error. Quantiles, moments, moving means and z-scores are
#    NumPy's. Lines with a distribution may differ by the ULPs of test_engine.py.
# 3. SciPy's own iqr, skew, kurtosis, zscore and distributions agree with the reference too.

import math
import unittest

import numpy as np
from scipy import stats as scipy_stats

import oracle
import stats_ref
from common import dec, load, report, ulps
from test_engine import check, expected

CASES = load("stats")
LIMITS = {"normpdf": 4, "normcdf": 4, "norminv": 3, "tcdf": 16, "binopdf": 8, "poisspdf": 8}
GROWS = {"tcdf": 4, "binopdf": 3, "poisspdf": 3}  # more ULPs for each unit of |log(p)|
SMALLEST = 2.0 ** -1022


class Stats(unittest.TestCase):
    def test_distributions(self):
        for name, limit in LIMITS.items():
            with self.subTest(name):
                rows = [c for c in CASES if c["fn"] in (name, f"{name}_upper")]
                bad, rounded, worst = [], 0, 0.0
                for c in rows:
                    args = [float(dec(v)) for v in c["in"]]
                    js, want = np.float64(dec(c["out"])), np.float64(stats_ref.distribution(name, args, c["fn"] != name))
                    d = ulps(js, want)
                    rounded += d == 0
                    if 0 < abs(want) < SMALLEST * 2 ** 53:  # few bits are left near the smallest double
                        ok = abs(js - want) <= abs(want) * 1e-13 + 1e-320
                    else:
                        most = limit + (GROWS[name] * abs(math.log(want)) if name in GROWS and 0 < want < 1 else 0)
                        worst = max(worst, d / most)
                        ok = d <= most
                    if not ok:
                        bad.append(f"{c['fn']}{tuple(args)}: js {js!r}, exact {want!r} ({d} ULP)")
                report(self, name, bad, len(rows), f", {rounded} rounded correctly, the rest within {worst:.2f} of the bound")

    def test_lines(self):
        bad, lines, errors = [], 0, 0
        for c in (c for c in CASES if c["fn"] == "session"):
            names = {}
            for text, js in zip(c["in"], c["out"], strict=True):
                lines += 1
                node = oracle.tree(oracle.command(text))
                want = expected(node, names)
                errors += want[0] != "value"
                why = check(text, js, want, node)
                if why:
                    bad.append(f"{text}: {why[:300]}")
        report(self, "lines", bad, lines, f", {errors} of them errors in both")

    def test_scipy(self):
        """SciPy's functions on random samples and on a grid of the distributions."""
        rng, bad, count = np.random.default_rng(1), [], 0
        near = lambda a, b: np.allclose(a, b, rtol=1e-9, atol=1e-13, equal_nan=True)  # noqa: E731
        go = lambda name, *values: stats_ref.run(name, [oracle.tidy(np.atleast_2d(np.asarray(v, dtype=float))) for v in values], 1)[0]  # noqa: E731
        for _ in range(200):
            x = rng.normal(size=int(rng.integers(5, 60))) * 10 ** rng.uniform(-3, 3)
            pairs = [(go("iqr", x), scipy_stats.iqr(x, interpolation="hazen")), (go("zscore", x), scipy_stats.zscore(x, ddof=1)),
                     (go("skewness", x, 1), scipy_stats.skew(x)), (go("skewness", x, 0), scipy_stats.skew(x, bias=False)),
                     (go("kurtosis", x, 1), scipy_stats.kurtosis(x, fisher=False)), (go("kurtosis", x, 0), scipy_stats.kurtosis(x, fisher=False, bias=False))]
            for k, (a, b) in enumerate(pairs):
                count += 1
                if not near(a, b):
                    bad.append(f"{k}: {a!r}, SciPy {b!r}")
        for _ in range(200):
            z, nu, n, p = rng.normal() * 3, 10 ** rng.uniform(0, 3), int(rng.integers(1, 200)), rng.uniform()
            k = int(rng.integers(0, n + 1))
            for a, b in ((stats_ref.distribution("normpdf", [z, 1, 2]), scipy_stats.norm.pdf(z, 1, 2)), (stats_ref.distribution("normcdf", [z, 1, 2]), scipy_stats.norm.cdf(z, 1, 2)),
                         (stats_ref.distribution("norminv", [p, 1, 2]), scipy_stats.norm.ppf(p, 1, 2)), (stats_ref.distribution("tcdf", [z, nu]), scipy_stats.t.cdf(z, nu)),
                         (stats_ref.distribution("binopdf", [k, n, p]), scipy_stats.binom.pmf(k, n, p)), (stats_ref.distribution("poisspdf", [k, n * p]), scipy_stats.poisson.pmf(k, n * p))):
                count += 1
                if not near(a, b):
                    bad.append(f"{z, nu, n, p, k}: {a!r}, SciPy {b!r}")
        report(self, "SciPy", bad, count)


if __name__ == "__main__":
    unittest.main()
