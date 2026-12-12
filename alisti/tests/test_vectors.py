#!/usr/bin/env python3
"""
  Alisti Vectors Tests

  Copyright (c) 2026, Augusto Damasceno.
  All rights reserved.

  SPDX-License-Identifier: BSD-2-Clause
"""

__author__ = "Augusto Damasceno"
__version__ = "0.1"
__copyright__ = "Copyright (c) 2026, Augusto Damasceno."
__license__ = "BSD-2-Clause"

# Checks alisti/src/vectors.js against NumPy, case by case, from vectors.json.
#
# linspace must give the same doubles as numpy.linspace, bit for bit, with MATLAB's default of 100 values.
# concat must give numpy.concatenate. A vector of one value is that number, as in MATLAB.

import unittest

import numpy as np

from common import dec, load, report, tidy, value, vulps

CASES = load("vectors")


class Vectors(unittest.TestCase):
    def test_max(self):
        (row,) = [c for c in CASES if c["fn"] == "MAX"]
        self.assertEqual(row["out"], 1000000)
        (row,) = [c for c in CASES if c["fn"] == "concat_max"]
        self.assertTrue(row["out"], "concat past MAX values must give null")

    def test_linspace(self):
        rows = [c for c in CASES if c["fn"] == "linspace"]
        bad, values = [], 0
        with np.errstate(all="ignore"):
            for c in rows:
                a, b, n = c["in"]
                want = tidy(np.linspace(dec(a), dec(b), 100 if n is None else n))
                got = value(c["out"])
                values += np.atleast_1d(want).size
                if vulps(got, want):
                    bad.append(f"linspace({a}, {b}, {n}): js {c['out']}, numpy {want!r}")
        report(self, "linspace", bad, len(rows), f", {values} values, all bit for bit")

    def test_concat(self):
        rows = [c for c in CASES if c["fn"] == "concat"]
        bad = []
        for c in rows:
            parts = [np.atleast_1d(value(p)) for p in c["in"]]
            want = tidy(np.concatenate(parts)) if parts else np.zeros(0)
            if vulps(value(c["out"]), want):
                bad.append(f"concat({c['in']}): js {c['out']}, numpy {want!r}")
        report(self, "concat", bad, len(rows))

    def test_map2(self):
        rows = [c for c in CASES if c["fn"] == "map2"]
        bad = []
        for c in rows:
            a, b = (value(x) for x in c["in"])
            if isinstance(a, np.ndarray) and isinstance(b, np.ndarray) and a.size != b.size:
                if c["out"] is not None:
                    bad.append(f"map2({c['in']}): js {c['out']}, lengths differ so it must be null")
            elif vulps(value(c["out"]), np.add(a, b)):
                bad.append(f"map2({c['in']}): js {c['out']}, numpy {np.add(a, b)!r}")
        report(self, "map2", bad, len(rows))


if __name__ == "__main__":
    unittest.main()
