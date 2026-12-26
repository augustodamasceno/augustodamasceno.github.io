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

# Checks alisti/src/bits.js, case by case, from bits.json.
#
# bitand, bitor and bitxor: NumPy's operators on uint64. bitshift: NumPy's left_shift and right_shift on uint64 for a
# shift of fewer than 64 bits, where C defines them, and 0 past that, as MATLAB gives. The result goes back to a
# double by NumPy's own conversion (nearest, ties to even). The digits: numpy.binary_repr and numpy.base_repr. The
# value of digits: Python's int(text, base) of a text that is only digits of the base, rounded once to a double.
# Lines of the engine (the values it refuses, shapes, classes): oracle.py, as test_engine.py.

import re
import unittest

import numpy as np

import oracle
from common import dec, load, report, ulps
from test_engine import check, expected

CASES = load("bits")
NUMPY = {"bitand": np.bitwise_and, "bitor": np.bitwise_or, "bitxor": np.bitwise_xor}
DIGITS = {2: re.compile("[01]{1,64}"), 16: re.compile("[0-9A-Fa-f]{1,16}")}


def rows(fn):
    return [c for c in CASES if c["fn"] == fn]


class Bits(unittest.TestCase):
    def test_operators(self):
        for fn, f in NUMPY.items():
            bad = []
            for c in rows(fn):
                x, y = (np.uint64(int(dec(v))) for v in c["in"])
                want = np.float64(f(x, y))
                if ulps(dec(c["out"]), want):
                    bad.append(f"{fn}{tuple(c['in'])}: js {c['out']}, numpy {want!r}")
            report(self, fn, bad, len(rows(fn)))

    def test_bitshift(self):
        bad, wide = [], 0
        for c in rows("bitshift"):
            x, k = np.uint64(int(dec(c["in"][0]))), int(dec(c["in"][1]))
            if abs(k) >= 64:
                want, wide = np.float64(0), wide + 1
            else:
                with np.errstate(all="ignore"):
                    want = np.float64(np.left_shift(x, np.uint64(k)) if k >= 0 else np.right_shift(x, np.uint64(-k)))
            if ulps(dec(c["out"]), want):
                bad.append(f"bitshift{tuple(c['in'])}: js {c['out']}, numpy {want!r}")
        report(self, "bitshift", bad, len(rows("bitshift")), f", {wide} with a shift of 64 bits or more")

    def test_digits(self):
        bad = []
        for c in rows("toBase"):
            x, base = int(dec(c["in"][0])), c["in"][1]
            want = np.binary_repr(x) if base == 2 else np.base_repr(x, 16)
            if c["out"] != want:
                bad.append(f"toBase{tuple(c['in'])}: js {c['out']}, numpy {want}")
        report(self, "digits", bad, len(rows("toBase")))

    def test_value_of_digits(self):
        bad, refused = [], 0
        for c in rows("fromBase"):
            text, base = c["in"]
            t = text.replace(" ", "")
            want = np.float64(int(t, base)) if DIGITS[base].fullmatch(t) else None
            refused += want is None
            if (c["out"] is None) != (want is None) or (want is not None and ulps(dec(c["out"]), want)):
                bad.append(f"fromBase({text!r}, {base}): js {c['out']}, Python {want!r}")
        report(self, "value of digits", bad, len(rows("fromBase")), f", {refused} of them not digits")

    def test_whole53(self):
        bad = []
        for c in rows("whole53"):
            x = float(dec(c["in"]))
            want = bool(np.isfinite(x) and x == np.floor(x) and 0 <= x <= 2 ** 53 - 1)
            if c["out"] is not want:
                bad.append(f"whole53({c['in']}): js {c['out']}, expected {want}")
        report(self, "whole53", bad, len(rows("whole53")))

    def test_lines(self):
        bad, errors = [], 0
        for c in rows("line"):
            node = oracle.tree(oracle.command(c["in"]))
            want = expected(node, {})
            errors += want[0] != "value"
            why = check(c["in"], c["out"], want, node)
            if why:
                bad.append(f"{c['in']}: {why[:300]}")
        report(self, "lines", bad, len(rows("line")), f", {errors} of them errors in both")


if __name__ == "__main__":
    unittest.main()
