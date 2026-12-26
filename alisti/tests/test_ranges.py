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

# Checks a:s:b and linspace(a, b, n) against MATLAB itself. matlab_ranges.json holds expressions that were typed in
# MATLAB R2026b, each with the text of mat2str(r, 17), which names every double exactly. ranges.test.js runs the same
# expressions in Alisti. Every value must be the same double. oracle.colon and oracle.linspace_ref, which the other
# batteries use as their reference, must give those values too. mat2str prints a zero as 0 whatever its sign, so
# the sign of a zero is checked in the cases that start with 1./, where it shows as Inf or -Inf.

import json
import math
import sys
import unittest
from pathlib import Path

import numpy as np

import oracle
from common import load, report, value

CASES = load("ranges")
MATLAB = json.loads((Path(__file__).parent / "matlab_ranges.json").read_text(encoding="utf-8"))["cases"]
NAMES = {"pi": math.pi, "exp": math.exp, "realmax": sys.float_info.max, "Inf": math.inf, "NaN": math.nan}


def printed(text):
    """The doubles of a text of mat2str(r, 17)."""
    if text.startswith("zeros(") or text == "[]":
        return []
    words = {"Inf": math.inf, "-Inf": -math.inf, "NaN": math.nan}
    return [words[w] if w in words else float(w) for w in text.strip("[]").replace(";", " ").split()]


def number(text):
    """One argument of an expression: a literal, or a short formula such as pi/7."""
    try:
        return float(text)
    except ValueError:
        return float(eval(text, {"__builtins__": {}}, NAMES))  # noqa: S307 (the texts are those of matlab_ranges.json)


def same(got, want, signs):
    if len(got) != len(want):
        return False
    for g, w in zip(got, want, strict=True):
        if math.isnan(w):
            if not math.isnan(g):
                return False
        elif g != w or (signs and math.copysign(1, g) != math.copysign(1, w)):
            return False
    return True


def reference(source):
    """What oracle.py gives for an expression of the file."""
    inverse = source.startswith("1./")
    body = source[3:] if inverse else source
    with np.errstate(all="ignore"):
        if body.startswith("linspace("):
            a, b, n = body[len("linspace("):-1].split(",")
            out = oracle.linspace_ref(number(a), number(b), int(n))
        else:
            a, s, b = (number(part) for part in body.strip("()").split(":"))
            out = oracle.colon(a, s, b)
        out = [float(x) for x in np.asarray(out, dtype=np.float64).reshape(-1)]
        return [math.copysign(math.inf, x) if x == 0 else 1 / x for x in out] if inverse else out


class Ranges(unittest.TestCase):
    def test_ranges(self):
        self.assertEqual([c["in"] for c in CASES], [m[0] for m in MATLAB], "ranges.test.js and matlab_ranges.json must list the same expressions in the same order")
        bad = {"colon": [], "linspace": []}
        total = {"colon": 0, "linspace": 0}
        for c, (source, text) in zip(CASES, MATLAB, strict=True):
            kind = "linspace" if "linspace" in source else "colon"
            total[kind] += 1
            want = printed(text)
            signs = source.startswith("1./")
            if c["out"]["error"]:
                bad[kind].append(f"{source}: error {c['out']['error']}, MATLAB {text}")
                continue
            got = [float(x) for x in np.asarray(value(dict(c["out"]["vars"])["r"]), dtype=np.float64).reshape(-1)]
            if not same(got, want, signs):
                bad[kind].append(f"{source}: {got}, MATLAB {text}")
            elif not same(reference(source), want, signs):
                bad[kind].append(f"{source}: oracle.py gives {reference(source)}, MATLAB {text}")
        report(self, "a:s:b as MATLAB R2026b", bad["colon"], total["colon"])
        report(self, "linspace as MATLAB R2026b", bad["linspace"], total["linspace"])


if __name__ == "__main__":
    unittest.main()
