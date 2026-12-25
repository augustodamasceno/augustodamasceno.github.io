#!/usr/bin/env python3
"""
  Alisti Plots Tests

  Copyright (c) 2026, Augusto Damasceno.
  All rights reserved.

  SPDX-License-Identifier: BSD-2-Clause
"""

__author__ = "Augusto Damasceno"
__version__ = "0.1"
__copyright__ = "Copyright (c) 2026, Augusto Damasceno."
__license__ = "BSD-2-Clause"

# Checks alisti/src/plots.js from plots.json. Every line must give what oracle.py and plots_ref.py give, or the same error. Then
# checks that do not follow the steps of the code: slices, quartiles, bars and curves straight from NumPy.

import re
import unittest
from fractions import Fraction

import numpy as np

import oracle
from common import load, report, value
from test_engine import check, expected

CASES = load("plots")
EVERY = [(c["fn"], text, js) for c in CASES for text, js in zip(c["in"], c["out"])]


def drawn(kind):
    """The lines of one session that drew something, with their series."""
    return [(text, js["draw"]["series"]) for fn, text, js in EVERY if fn == kind and "draw" in js]


def data(text):
    """The first matrix written in a line."""
    rows = re.search(r"\[(.*?)\]", text)[1].split(";")
    return np.array([[float(t) for t in r.split()] for r in rows])


def flat(v):
    return np.atleast_1d(np.asarray(value(v), dtype=np.float64)).reshape(-1)


class Plots(unittest.TestCase):
    def test_lines(self):
        """Each line gives what the reference gives, or the same error."""
        bad, lines, errors = [], 0, {}
        for c in CASES:
            names = {}
            for text, js in zip(c["in"], c["out"]):
                lines += 1
                node = oracle.tree(oracle.command(text))
                want = expected(node, names)
                if want[0] != "value":
                    errors[want[-1]] = errors.get(want[-1], 0) + 1
                why = check(text, js, want, node)
                if why:
                    bad.append(f"{text!r}: {why[:500]}")
        report(self, "plots", bad, lines, f", {sum(errors.values())} of them errors in both, of {len(errors)} kinds")

    def test_pies(self):
        """The slices in exact fractions: they follow each other, and with a sum over 1 they close the circle."""
        bad, rows = [], drawn("pies")
        for text, series in rows:
            x = [Fraction(t) for t in data(text)[0]]
            total = max(sum(x), Fraction(1))
            ends = [float(sum(x[:k]) / total) for k in range(len(x) + 1)]
            got = [0.0] + [s["to"] for s in series]
            if np.abs(np.subtract(got, ends)).max() > 1e-14 or [s["from"] for s in series] != got[:-1]:
                bad.append(f"{text}: {got}, exact {ends}")
        report(self, "slices", bad, len(rows))

    def test_boxes(self):
        """Quartiles as MATLAB defines them: sorted values at (k - 0.5) / n, lines between. No value is lost."""
        bad, total, rows = [], 0, drawn("boxes")
        for text, [s] in rows:
            x = data(text)
            if "{" in text or text.count("[") > 1:
                continue
            w = float(m[1]) if (m := re.search(r"'Whisker', ([\d.]+)", text)) else 1.5
            outx, outy = flat(s["outx"]) if s["outx"] else np.zeros(0), flat(s["outy"]) if s["outy"] else np.zeros(0)
            for j, col in enumerate([x[0]] if len(x) == 1 else x.T):
                v = np.sort(col[~np.isnan(col)])
                if not v.size:
                    continue
                total += 1
                at = (np.arange(1, v.size + 1) - 0.5) / v.size
                q = np.interp([0.25, 0.5, 0.75], at, v)
                got = [flat(s[k])[j] for k in ("q1", "y", "q3", "low", "high")]
                room = w * (q[2] - q[0])
                near = np.abs(v).max() * 1e-12
                far = outy[outx == j + 1]
                keep = v[(v >= q[0] - room - near) & (v <= q[2] + room + near)]
                if (np.abs(got[:3] - q).max() > near or far.size + keep.size != v.size or abs(got[3] - min(keep[0], q[0])) > near
                        or abs(got[4] - max(keep[-1], q[2])) > near):
                    bad.append(f"{text} column {j + 1}: {got}, {q}")
        report(self, "boxes", bad, total)

    def test_stacks(self):
        """Stacked bars: the top is the sum of the values above 0 so far, the bottom the sum of those below."""
        bad, total, rows = [], 0, drawn("stacks")
        for text, series in rows:
            x = data(text)
            for j, s in enumerate(series):
                y, y0 = flat(s["y"]), flat(s["y0"])
                for i, v in enumerate(x[:, j]):
                    total += 1
                    want = sum(t for t in x[i, :j + 1] if (t < 0 if v < 0 else t >= 0)) if v == v else np.nan
                    if not np.isclose(y[i], want, rtol=1e-12, atol=1e-9, equal_nan=True) or (v == v and not np.isclose(y[i] - y0[i], v, rtol=1e-9, atol=1e-6)):
                        bad.append(f"{text} ({i + 1}, {j + 1}): {y[i]}, {want}")
        report(self, "stacked bars", bad, total)

    def test_curves(self):
        """Every point of fplot is on the curve, and between its points the curve is near the line."""
        bad, total, breaks = [], 0, 0
        fns = {"sin(x)": np.sin, "x .^ 2": np.square, "exp(x)": np.exp, "exp(-x .^ 2)": lambda x: np.exp(-x * x), "tan(x)": np.tan, "1 ./ x": lambda x: 1 / x,
               "abs(x)": np.abs, "floor(x)": np.floor, "sin(x .* x)": lambda x: np.sin(x * x), "atan(50 * x)": lambda x: np.arctan(50 * x)}
        smooth = {"sin(x)", "x .^ 2", "exp(x)", "exp(-x .^ 2)", "abs(x)", "sin(x .* x)", "atan(50 * x)"}
        for text, [s] in drawn("curves"):
            name = re.match(r"fplot\(@\(x\) (.*?)(?:, \[.*)?\)$", text)[1]
            if name not in fns or "1e3]" in text:
                continue
            total += 1
            x, y = flat(s["x"]), flat(s["y"])
            ok = np.isfinite(x)
            breaks += int((~ok).sum())
            with np.errstate(all="ignore"):
                want = fns[name](x[ok])
            if not np.allclose(y[ok], want, rtol=1e-10, atol=1e-10, equal_nan=True) or np.any(np.diff(x[ok]) <= 0):
                bad.append(f"{text}: off the curve")
            if name in smooth:
                t = np.linspace(x[0], x[-1], 20001)
                gap = np.abs(np.interp(t, x[ok], y[ok]) - fns[name](t)).max() / np.ptp(y[ok])
                if gap > 0.01 or not ok.all():
                    bad.append(f"{text}: {gap} from the curve")
            elif name in ("tan(x)", "1 ./ x") and x[0] < 0 and ok.all():
                bad.append(f"{text}: no break at the pole")
        report(self, "curves", bad, total, f", {breaks} breaks")

    def test_colors(self):
        bad, rows = [], drawn("colors")
        for text, [s] in rows:
            want = "#" + "".join(f"{int(np.floor(t * 255 + 0.5)):02x}" for t in data(text)[0])
            if s["spec"]["color"] != want:
                bad.append(f"{text}: {s['spec']['color']}, {want}")
        report(self, "colors", bad, len(rows))


if __name__ == "__main__":
    unittest.main()
