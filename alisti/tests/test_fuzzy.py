#!/usr/bin/env python3
"""
  Alisti Fuzzy Tests

  Copyright (c) 2026, Augusto Damasceno.
  All rights reserved.

  SPDX-License-Identifier: BSD-2-Clause
"""

__author__ = "Augusto Damasceno"
__version__ = "0.1"
__copyright__ = "Copyright (c) 2026, Augusto Damasceno."
__license__ = "BSD-2-Clause"

# Checks alisti/src/fuzzy.js from fuzzy.json.
#
# The reference is fuzzy_ref.py, on NumPy arrays. Systems of straight and quadratic sets must agree bit for bit. exp and
# powers may differ in the last bit between the browser and NumPy, so a line that follows gaussmf, sigmf and the like
# may differ by CLOSE, relative to the largest value of its array. MATLAB's documentation prints the results of a few
# lines, and those must agree in every digit it prints. defuzz and evalfis are also checked against exact fractions.

import re
import unittest
from fractions import Fraction

import numpy as np

import fuzzy_ref
import oracle
from common import Cell, Struct, load, report, value
from test_engine import check, expected

CASES = load("fuzzy")
CURVED = re.compile("gauss|gbell|sigmf")
CLOSE = 1e-12

# What the pages print: https://www.mathworks.com/help/fuzzy/working-from-the-command-line.html and defuzz.html.
MATLAB = {
    "evalfis(fis, [1 2])": [5.5586], "evalfis(fis, [3 5; 2 7; 3 1])": [12.2184, 7.7885, 8.9547], "defuzz(x, mf, 'centroid')": [-3.2857],
    "fis.Rules(1).Description": "service==poor | food==rancid => tip=cheap (1)", "fis.Rules(2).Description": "service==good => tip=average (1)",
    "fis.Rules(3).Description": "service==excellent | food==delicious => tip=generous (1)",
}


def rows(fn):
    return [c for c in CASES if c["fn"] == fn]


def near(a, b):
    """The same kind, shape and text, and numbers within CLOSE of the largest value of the array."""
    if isinstance(a, Struct) and isinstance(b, Struct):
        return a.fields == b.fields and a.v.shape == b.v.shape and all(near(x[f], y[f]) for x, y in zip(a.v.flat, b.v.flat) for f in a.fields)
    if isinstance(a, Cell) or isinstance(b, Cell) or isinstance(a, Struct) or isinstance(b, Struct):
        return False
    a, b = np.asarray(a), np.asarray(b)
    if a.shape != b.shape or a.dtype.kind != b.dtype.kind:
        return False
    if a.dtype.kind != "f":
        return bool(np.all(a == b))
    return bool(np.allclose(a, b, rtol=0, atol=CLOSE * max(1.0, float(np.max(np.abs(b[np.isfinite(b)]), initial=0))), equal_nan=True))


def agrees(text, js, want, node, curved):
    """None when a line agrees with the reference."""
    if js == "ok":
        return None if want[0] == "value" else f"js ran, expected {want}"
    why = check(text, js, want, node)
    if why is None or not curved or want[0] != "value" or "error" in js:
        return why
    _, name, x = want
    if name == "multi":
        ok = [n for n, _ in js["outputs"]] == [n for n, _ in x] and all(near(value(a), b) for (_, a), (_, b) in zip(js["outputs"], x))
    elif name == "draw":
        ok = js.get("figure") == x["figure"] and all(near(value(g[k]), w[k]) for g, w in zip(js["draw"]["series"], x["series"], strict=True)
                                                    for k in w if isinstance(w[k], np.ndarray))
    else:
        ok = near(value(js["value"] if "set" in js else js), x)
    return None if ok else why


def exact_infer(fis, x):
    """One output of a Mamdani system with straight feet, min and max, by centroid, in fractions."""
    def mu(m, v):
        a, b, c, d = map(Fraction, m["p"] if len(m["p"]) == 4 else [m["p"][0], m["p"][1], m["p"][1], m["p"][2]])
        up = Fraction(1) if v >= b else (v - a) / (b - a) if v > a else Fraction(0)
        return min(up, Fraction(1) if v <= c else (d - v) / (d - c) if v < d else Fraction(0))
    fire = []
    for r in fis["Rules"]:
        ds = [mu(v["mfs"][abs(int(k)) - 1], Fraction(t)) for k, v, t in zip(r["a"], fis["Inputs"], x) if k]
        ds = [1 - d if k < 0 else d for d, k in zip(ds, [k for k in r["a"] if k])]
        fire.append(Fraction(r["w"]) * (min if r["by"] == 1 else max)(ds))
    lo, hi = map(Fraction, fis["Outputs"][0]["range"])
    area = moment = Fraction(0)
    for i in range(101):
        p = lo + (hi - lo) * i / 100
        y = Fraction(0)
        for r, f in zip(fis["Rules"], fire):
            k = r["c"][0]
            if k:
                d = mu(fis["Outputs"][0]["mfs"][abs(int(k)) - 1], p)
                y = max(y, min(f, 1 - d if k < 0 else d))
        area, moment = area + y, moment + y * p
    return moment / area if area else (lo + hi) / 2


class FuzzyTests(unittest.TestCase):
    def test_lines(self):
        bad, lines, errors, curved_lines = [], 0, 0, 0
        for c in rows("session") + rows("system") + rows("matlab"):
            names, curved = {}, False
            for k, (text, js) in enumerate(zip(c["in"], c["out"])):
                lines += 1
                curved = curved or bool(CURVED.search(text))
                curved_lines += curved
                node = oracle.tree(oracle.command(text))
                want = expected(node, names)
                errors += want[0] != "value"
                why = agrees(text, js, want, node, curved)
                if why:
                    bad.append(f"{c['in'][:k] if len(c['in']) < 30 else '...'}, line {text!r}: {why[:600]}")
                    break
        report(self, "fuzzy", bad, lines, f", {errors} of them errors in both, {curved_lines} after gaussmf and the like within {CLOSE}, the rest bit for bit")

    def test_matlab(self):
        """The results MATLAB's documentation prints, in every digit."""
        bad, count = [], 0
        for c in rows("matlab"):
            for text, js in zip(c["in"], c["out"]):
                if text not in MATLAB:
                    continue
                count += 1
                want, got = MATLAB[text], value(js)
                ok = got[0, 0] == want if isinstance(want, str) else np.array_equal(np.round(np.asarray(got).reshape(-1), 4), want)
                if not ok:
                    bad.append(f"{text}: js {got}, MATLAB {want}")
        self.assertEqual(count, len(MATLAB))
        report(self, "fuzzy in MATLAB's documentation", bad, count)

    def test_defuzz(self):
        """The reference bit for bit, and the centroid against the exact sum of fractions."""
        bad, exact = [], 0
        for c in rows("defuzz"):
            (text,), (js,) = c["in"], c["out"]
            node = oracle.tree(text)
            want = expected(node, {})
            why = check(text, js, want, node)
            if why:
                bad.append(f"{text}: {why}")
            elif "centroid" in text and want[0] == "value":
                x, y = (np.asarray(oracle.evaluate(node[k], {})).reshape(-1) for k in (2, 3))
                area = sum(map(Fraction, y.tolist()))
                right = sum(Fraction(a) * Fraction(b) for a, b in zip(x.tolist(), y.tolist())) / area
                exact += 1
                if abs(Fraction(float(want[2])) - right) > Fraction(1, 2 ** 48) * Fraction(float(np.abs(x).max())):
                    bad.append(f"{text}: {want[2]!r}, exact {float(right)!r}")
        report(self, "defuzz", bad, len(rows("defuzz")), f", {exact} centroids also against the exact value")

    def test_exact(self):
        """evalfis of straight sets with min, max and centroid, against exact fractions."""
        bad, count = [], 0
        for c in rows("system"):
            k = c["in"].index("f")
            fis = fuzzy_ref.read(fuzzy_ref.Call("evalfis"), value(c["out"][k]["value"] if "set" in c["out"][k] else c["out"][k]))
            mfs = [m for v in fis["Inputs"] + fis["Outputs"][:1] for m in v["mfs"]]
            straight = all(m["type"] in ("trimf", "trapmf") and len(set(m["p"])) == len(m["p"]) for m in mfs)
            plain = [fis[n] for n in ("AndMethod", "OrMethod", "ImplicationMethod", "AggregationMethod", "DefuzzificationMethod")]
            if not straight or plain != ["min", "max", "min", "max", "centroid"]:
                continue
            points = oracle.as2d(oracle.evaluate(oracle.tree(c["in"][k + 1])[3], {}))
            for x, y in zip(points.tolist(), oracle.as2d(value(c["out"][k + 1])).tolist()):
                count += 1
                right = float(exact_infer(fis, x))
                if abs(right - y[0]) > 1e-12 * 10:
                    bad.append(f"{c['in'][k + 1]}: js {y[0]!r}, exact {right!r}")
        self.assertGreater(count, 0)
        report(self, "evalfis against the exact value", bad, count)


if __name__ == "__main__":
    unittest.main()
