#!/usr/bin/env python3
"""
  Alisti Interpolation Tests

  Copyright (c) 2026, Augusto Damasceno.
  All rights reserved.

  SPDX-License-Identifier: BSD-2-Clause
"""

__author__ = "Augusto Damasceno"
__version__ = "0.1"
__copyright__ = "Copyright (c) 2026, Augusto Damasceno."
__license__ = "BSD-2-Clause"

# Checks alisti/src/interp.js, and the functions that came with it, from interp.json.
#
# 1. Every line gives what the reference gives, bit for bit, or the same error (oracle.py with interp_ref.py, NumPy's
#    histogram, fmax.accumulate and convolve).
# 2. spline and pchip against the exact curve in fractions, from the same formulas without rounding, and against SciPy's
#    CubicSpline and PchipInterpolator. interp2 against the exact bilinear value.

import unittest
from fractions import Fraction

import numpy as np
from scipy.interpolate import CubicSpline, PchipInterpolator, RegularGridInterpolator

import interp_ref
import oracle
from common import load, report, value
from test_engine import check, expected

CASES = load("interp")


def outputs(js):
    """The value of a line that sets one name."""
    return np.atleast_1d(np.asarray(value(js["value"]), dtype=np.float64)).reshape(-1)


def numbers(text):
    """The numbers of a line such as x = [1 2; 3]."""
    return [float(t) for t in text.split("=")[1].strip(" []").replace(";", " ").split()]


class Interp(unittest.TestCase):
    def test_lines(self):
        bad, lines, errors = [], 0, 0
        for c in CASES:
            names = {}
            for text, js in zip(c["in"], c["out"], strict=True):
                lines += 1
                node = oracle.tree(oracle.command(text))
                want = expected(node, names)
                errors += want[0] != "value"
                why = check(text, js, want, node)
                if why:
                    bad.append(f"{text}: {why[:300]}")
        report(self, "lines", bad, lines, f", bit for bit, {errors} of them errors in both")

    def test_short(self):
        """interp1(v, xq) is interp1(1:n, v, xq): each pair of lines gives the same doubles, or stops with the same
        error. The full form is checked by the other tests."""
        rows, bad, pairs = [c for c in CASES if c["fn"] == "short"], [], 0
        for c in rows:
            for k in range(2, len(c["in"]), 2):
                pairs += 1
                a, b = ({key: v for key, v in js.items() if key != "set"} for js in c["out"][k:k + 2])
                if a != b:
                    bad.append(f"{c['in'][0]}, {c['in'][1]}: {c['in'][k]} gives {str(a)[:200]} and {c['in'][k + 1]} gives {str(b)[:200]}")
        report(self, "short", bad, pairs, f" pairs in {len(rows)} sessions")

    def test_curves(self):
        rows, bad, worst = [c for c in CASES if c["fn"] == "curve"], [], 0.0
        for c in rows:
            xs, ys, q = (numbers(c["in"][k]) for k in range(3))
            ends = None
            if "(x, y," not in c["in"][5]:
                y2 = [float(t) for t in c["in"][5].split("[")[1].split("]")[0].split()]
                ends = (y2[0], y2[-1])
            X, Y = [Fraction(t) for t in xs], [Fraction(t) for t in ys]
            slopes = {"a": interp_ref.spline_slopes(X, Y, None), "b": interp_ref.pchip_slopes(X, Y),
                      "c": interp_ref.spline_slopes(X, Y, ends and tuple(Fraction(t) for t in ends))}
            bc = "not-a-knot"
            theirs = {"a": CubicSpline(xs, ys, bc_type=bc), "b": PchipInterpolator(xs, ys),
                      "c": CubicSpline(xs, ys, bc_type=((1, ends[0]), (1, ends[1])) if ends else bc)}
            for k, name in ((3, "a"), (4, "b"), (5, "c")):
                f, got = interp_ref.cubic(X, Y, slopes[name]), outputs(c["out"][k])
                for t, g in zip(q, got, strict=True):
                    exact = float(f(Fraction(t)))
                    # The error grows with the size of the terms: the values, and the slopes times the distance.
                    far = max(xs[0] - t, t - xs[-1], 0) + max(b - a for a, b in zip(xs, xs[1:]))
                    near = min(b - a for a, b in zip(xs, xs[1:]))
                    size = max(abs(v) for v in ys) + max(abs(float(s)) for s in slopes[name]) * far
                    limit = 1e-13 * size * (1 + (far / near) ** 3)
                    worst = max(worst, abs(g - exact) / size if size else 0)
                    if abs(g - exact) > limit or abs(float(theirs[name](t)) - exact) > 100 * limit:
                        bad.append(f"{name} {c['in'][:3]} at {t}: js {g!r}, exact {exact!r}, scipy {theirs[name](t)!r}")
        report(self, "spline and pchip against the exact curve and SciPy", bad, len(rows), f", worst error {worst:.1e} of the size")

    def test_tables(self):
        rows, bad = [c for c in CASES if c["fn"] == "table"], []
        for c in rows:
            x, y = numbers(c["in"][0]), numbers(c["in"][1])
            V = np.array([[float(t) for t in r.split()] for r in c["in"][2].split("=")[1].strip(" []").split(";")])
            q, p = numbers(c["in"][4]), numbers(c["in"][5])
            f = RegularGridInterpolator((y, x), V, bounds_error=False)
            for (a, b), g in zip(zip(q, p, strict=True), outputs(c["out"][6]), strict=True):
                want = float(f((b, a)))
                if np.isnan(g) != np.isnan(want) or abs(g - want) > 1e-12 * (1 + abs(V).max()):
                    bad.append(f"{c['in']} at {a}, {b}: js {g!r}, scipy {want!r}")
        report(self, "interp2 against SciPy", bad, len(rows))


if __name__ == "__main__":
    unittest.main()
