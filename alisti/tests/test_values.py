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

# Checks Alisti against MATLAB itself where the rule of a function is MATLAB's own and NumPy has another one, such as
# mod(0.3, 0.1), which is 0 in MATLAB. matlab_values.json holds expressions that were typed in MATLAB R2026b, each
# with its group and the text of mat2str(r, 17), which names every double exactly. values.test.js runs the same
# expressions in Alisti. Every value must be the same double, in the same shape. mat2str prints a zero as 0 whatever
# its sign, so the sign of a zero is checked in the cases that start with 1./, where it shows as Inf or -Inf.
# The groups of NEAR go through an exponential, so they may differ by that many ULPs: they check which rule MATLAB
# took, and the other rule gives values that are far from these.

import json
import math
import unittest
from pathlib import Path

import numpy as np

from common import load, report, value

CASES = load("values")
MATLAB = json.loads((Path(__file__).parent / "matlab_values.json").read_text(encoding="utf-8"))["cases"]
WORDS = {"Inf": math.inf, "-Inf": -math.inf, "NaN": math.nan}
NEAR = {"lsim: hold or lines": 16}


def printed(text):
    """The rows of doubles of a text of mat2str(r, 17), or of zeros(m,n)."""
    if text.startswith("zeros("):
        m, n = (int(x) for x in text[len("zeros("):-1].split(","))
        return np.zeros((m, n))
    if text == "[]":
        return np.zeros((0, 0))
    rows = [[WORDS[w] if w in WORDS else float(w) for w in row.split()] for row in text.strip("[]").split(";")]
    return np.array(rows, dtype=np.float64)


def same(got, want, signs, ulps=0):
    if got.shape != want.shape:
        return False
    for g, w in zip(got.reshape(-1), want.reshape(-1), strict=True):
        if math.isnan(w):
            if not math.isnan(g):
                return False
        elif ulps and math.isfinite(w):
            if not abs(g - w) <= ulps * float(np.spacing(abs(w))):
                return False
        elif g != w or (signs and math.copysign(1, g) != math.copysign(1, w)):
            return False
    return True


class Values(unittest.TestCase):
    def test_values(self):
        self.assertEqual([c["in"] for c in CASES], [m[1] for m in MATLAB], "values.test.js and matlab_values.json must list the same expressions in the same order")
        bad, total = {}, {}
        for c, (group, source, text) in zip(CASES, MATLAB, strict=True):
            total[group] = total.get(group, 0) + 1
            bad.setdefault(group, [])
            if c["out"]["error"]:
                bad[group].append(f"{source}: error {c['out']['error']}, MATLAB {text}")
                continue
            got = np.atleast_2d(np.asarray(value(dict(c["out"]["vars"])["r"]), dtype=np.float64))
            if not same(got, printed(text), source.startswith("1./"), NEAR.get(group, 0)):
                bad[group].append(f"{source}: {got.tolist()}, MATLAB {text}")
        for group in total:
            with self.subTest(group):
                report(self, group + " as MATLAB R2026b", bad[group], total[group])


if __name__ == "__main__":
    unittest.main()
