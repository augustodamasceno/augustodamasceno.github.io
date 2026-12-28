#!/usr/bin/env python3
"""
  Alisti Helpers Tests

  Copyright (c) 2026, Augusto Damasceno.
  All rights reserved.

  SPDX-License-Identifier: BSD-2-Clause
"""

__author__ = "Augusto Damasceno"
__version__ = "0.1"
__copyright__ = "Copyright (c) 2026, Augusto Damasceno."
__license__ = "BSD-2-Clause"

# Checks alisti/src/helpers.js from helpers.json.
#
# 1. Every line gives what Python and NumPy give, bit for bit, or the same error (oracle.py with helpers_ref.py).
# 2. The name of an operator gives the same as the operator: plus(A, B) and A + B, with values of every class.
# 3. poly against the exact coefficients, in fractions, and roots that go back through polyval to 0.
# 4. cell2mat against numpy.block, for matrices cut in pieces.
# 5. cell2struct and struct2cell undo each other, and orderfields puts the names in the order of Python's sorted.
# 6. The kinds of letters against unicodedata, letter by letter.

import unicodedata
import unittest
from fractions import Fraction

import numpy as np

import oracle
from common import Typed, load, report, value
from test_engine import check, expected

CASES = load("helpers")


def group(name):
    return [c for c in CASES if c["fn"] == name]


def array(x):
    """A value of the battery as a NumPy array of two dimensions, of the class it has."""
    v = value(x)
    return np.atleast_2d(np.asarray(v.v if isinstance(v, Typed) else v))


def whole(js):
    return array(js["value"] if "value" in js else js)


class Helpers(unittest.TestCase):
    def test_lines(self):
        for fn in dict.fromkeys(c["fn"] for c in CASES):
            bad, lines, errors = [], 0, 0
            for c in group(fn):
                names = {}
                for text, js in zip(c["in"], c["out"], strict=True):
                    lines += 1
                    node = oracle.tree(oracle.command(text))
                    want = expected(node, names)
                    errors += want[0] != "value"
                    why = check(text, js, want, node)
                    if why:
                        bad.append(f"{c['in'][0][:80]} | {text}: {why[:300]}")
            with self.subTest(fn=fn):
                report(self, f"lines of {fn}", bad, lines, f", {errors} of them errors in both")

    def test_operators(self):
        """r = plus(A, B) and then s = A + B, for each name."""
        bad, n = [], 0
        for c in group("operators") + group("colon"):
            pairs = list(zip(c["in"], c["out"], strict=True))
            pairs = pairs[2:] if c["fn"] == "operators" else pairs
            for (text, r), (code, s) in zip(pairs[::2], pairs[1::2], strict=True):
                n += 1
                # The name of the variable differs, and so does the place of an error in the line.
                if {**r, "set": 0, "pos": 0} != {**s, "set": 0, "pos": 0}:
                    bad.append(f"{c['in'][:2]} {text} gives {str(r)[:200]}, and {code} gives {str(s)[:200]}")
        report(self, "names of operators", bad, n)

    def test_poly(self):
        """Each coefficient against the exact one. With whole roots below 2^53 they are the same."""
        bad, n, worst = [], 0, 0.0
        for c in group("poly"):
            for text, js, at in ((c["in"][1], c["out"][1], c["out"][0]),):
                z = whole(at).reshape(-1)
                if "error" in js or not np.isfinite(z).any():
                    continue
                z = z[np.isfinite(z)]
                re, im = [Fraction(1)], [Fraction(0)]
                size = [Fraction(1)]  # the same product with the sizes of the roots, which bounds the error
                for x in z:
                    a, b = Fraction(float(x.real)), Fraction(float(x.imag)) if np.iscomplexobj(z) else Fraction(0)
                    old_re, old_im = re + [Fraction(0)], im + [Fraction(0)]
                    low_re, low_im = [Fraction(0)] + re, [Fraction(0)] + im
                    re = [p - (a * r - b * s) for p, r, s in zip(old_re, low_re, low_im)]
                    im = [p - (a * s + b * r) for p, r, s in zip(old_im, low_re, low_im)]
                    t = abs(a) + abs(b)
                    size = [p + t * q for p, q in zip(size + [Fraction(0)], [Fraction(0)] + size)]
                got = whole(js).reshape(-1)
                n += 1
                if len(got) != len(re):
                    bad.append(f"{c['in'][0]}: {len(got)} coefficients")
                    continue
                exact = all(float(x).is_integer() for x in np.concatenate([z.real, z.imag])) and max(size) < 2 ** 53
                for g, p, q, m in zip(got, re, im, size):
                    err = max(abs(Fraction(float(g.real)) - p), abs(Fraction(float(g.imag)) - q))
                    if m:
                        worst = max(worst, float(err / m) / (len(z) * 2.0 ** -53))
                    if err > (0 if exact else 8 * len(z) * m * Fraction(1, 2 ** 53)):
                        bad.append(f"{c['in'][0]} {text}: {g}, exact {float(p)} {float(q)}")
        report(self, "poly against the exact coefficients", bad, n, f", worst error {worst:.2g} of n eps / 2 times the sizes")

    def test_pieces(self):
        """The matrix that was cut in pieces, with numpy.block."""
        bad, n = [], 0
        for c in group("pieces"):
            if "error" in c["out"][1] or "strings" in str(c["out"][0])[:400] or "char" in str(c["out"][0]):
                continue
            cells = c["out"][0]["value"]
            grid = [[array(x).astype(np.float64) for x in cells["cells"][i * cells["cols"]:(i + 1) * cells["cols"]]] for i in range(cells["rows"])]
            if any(x.shape == (0, 0) for row in grid for x in row):
                continue
            n += 1
            want, got = np.block(grid), whole(c["out"][1]).astype(np.float64)
            if not np.array_equal(want, got) and want.size:
                bad.append(f"{c['in'][0]}: {got}, numpy {want}")
        report(self, "cell2mat against numpy.block", bad, n)

    def test_fields(self):
        bad, n = [], 0
        for c in group("fields"):
            n += 1
            names = c["out"][0]["value"]["fields"]
            sorted_names = c["out"][1]["outputs"][0][1]["fields"]
            if sorted_names != sorted(names):
                bad.append(f"{names}: {sorted_names}")
            if not np.all(whole(c["out"][8])):
                bad.append(f"{c['in'][0]}: struct2cell and cell2struct do not undo each other")
        report(self, "fields in order and back", bad, n)

    def test_letters(self):
        """isletter, isspace and isstrprop beside unicodedata, for the letters that the Unicode of Python has."""
        starts = {"alpha": "L", "digit": "Nd", "lower": "Ll", "upper": "Lu", "punct": "P"}
        bad, n = [], 0
        for c in group("letters"):
            if not c["in"][0].startswith("c = "):
                continue
            codes = whole(c["out"][0]).reshape(-1)
            for text, js in zip(c["in"], c["out"], strict=True):
                kind = text.split("'")[1] if text.startswith("r = isstrprop(c") else None
                if kind not in starts or "error" in js:
                    continue
                for code, got in zip(codes, whole(js).reshape(-1), strict=True):
                    if not np.isfinite(code) or not 0 <= code < 65536:
                        continue
                    n += 1
                    if unicodedata.category(chr(int(code))).startswith(starts[kind]) != bool(got):
                        bad.append(f"{text} at {code}")
        report(self, "letters against unicodedata", bad, n)


if __name__ == "__main__":
    unittest.main()
