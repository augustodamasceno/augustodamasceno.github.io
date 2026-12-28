#!/usr/bin/env python3
"""
  Alisti Engine Tests

  Copyright (c) 2026, Augusto Damasceno.
  All rights reserved.

  SPDX-License-Identifier: BSD-2-Clause
"""

__author__ = "Augusto Damasceno"
__version__ = "0.1"
__copyright__ = "Copyright (c) 2026, Augusto Damasceno."
__license__ = "BSD-2-Clause"

# Checks sweep.json: odd values in each place of each function, such as an empty matrix, NaN, text, a cell array, a handle
# and a single. Each line must give what oracle.py gives, a value or an error, by the rules of test_engine.py.
# What MATLAB does with these calls is in matlab_values.json and matlab_refused.json.

import re
import unittest

import oracle
from common import load, report
from test_engine import check, expected

# A value near 1e-124 comes from exp of -285, so one unit in the last place of the exponent is 285 of them in the result.
# test_stats.py has the bound of these functions.
STEEP = {"binopdf", "poisspdf"}


class Sweep(unittest.TestCase):
    def test_calls(self):
        """Every function with odd values in each place: the value or the error of the reference."""
        bad, count = [], 0
        for c in load("sweep"):
            names = {}
            for text, js in zip(c["in"], c["out"], strict=True):
                count += 1
                node = oracle.tree(oracle.command(text))
                why = check(text, js, expected(node, names), node)
                far = re.search(r"\((\d+) ULP\)$", why or "")
                if why and not (far and text.split("(")[0] in STEEP and int(far[1]) <= 1000):
                    bad.append(f"{text}: {why}")
        report(self, "odd values in each place", bad, count)


if __name__ == "__main__":
    unittest.main()
