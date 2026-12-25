#!/usr/bin/env python3
"""
  Alisti Solvers Tests

  Copyright (c) 2026, Augusto Damasceno.
  All rights reserved.

  SPDX-License-Identifier: BSD-2-Clause
"""

__author__ = "Augusto Damasceno"
__version__ = "0.1"
__copyright__ = "Copyright (c) 2026, Augusto Damasceno."
__license__ = "BSD-2-Clause"

# Checks alisti/src/solve.js from solve.json, in three ways.
#
# 1. Every line against solve_ref.py, which takes the same steps in Python: the same bits or the same error. Lines with
#    exp, sin, cos, log or a power may differ by LOOSE, since the browser and NumPy use different math libraries.
# 2. Against the exact answer: integrals within their tolerance, minimums within the distance the documentation gives,
#    ode45 and ode23 within a small multiple of their tolerance.
# 3. Against the numbers printed in MATLAB's documentation, step counts included.

import math
import re
import unittest

import mpmath as mp
import numpy as np

import oracle
from common import Cell, Handle, Struct, load, report, ulps, value
from test_engine import check, expected

CASES = load("solve")
LOOSE = 1e-7
ROUGH = re.compile(r"exp|sin|cos|log|\^|norm")
mp.mp.dps = 40


def outputs(js):
    """The values of a line by name."""
    if isinstance(js, dict) and "quiet" in js:
        js = js["out"]
    if isinstance(js, dict) and "outputs" in js:
        return {n: value(v) for n, v in js["outputs"]}
    if isinstance(js, dict) and "set" in js:
        return {js["set"]: value(js["value"])}
    return {"ans": value(js)}


def near(a, b):
    if isinstance(a, (Handle, Cell)):
        return isinstance(b, Handle if isinstance(a, Handle) else Cell)
    if isinstance(a, Struct):
        return isinstance(b, Struct) and a.fields == b.fields and all(near(a.v.reshape(-1)[0][k], b.v.reshape(-1)[0][k]) for k in a.fields)
    a, b = np.asarray(a), np.asarray(b)
    if a.shape != b.shape and a.size != 1:
        return False
    if a.dtype.kind in "UO":
        return a.tolist() == b.tolist()
    return bool(np.allclose(a, b, rtol=LOOSE, atol=LOOSE, equal_nan=True))


class Solve(unittest.TestCase):
    def test_lines(self):
        """Each line gives what solve_ref.py gives, or the same error."""
        bad, lines, errors, rough = [], 0, 0, 0
        for c in CASES:
            if c["fn"] == "root3":
                continue
            names, loose = {}, False
            for text, js in zip(c["in"], c["out"]):
                lines += 1
                loose = loose or bool(ROUGH.search(text))
                node = oracle.tree(oracle.command(text))
                want = expected(node, names)
                errors += want[0] != "value"
                why = check(text, js, want, node)
                if why and loose and want[0] == "value" and not (isinstance(js, dict) and "error" in js):
                    got = list(outputs(js).values())
                    ref = [v for _, v in want[2]] if want[1] == "multi" else [want[2]]
                    if len(got) == len(ref) and all(near(a, b) for a, b in zip(got, ref)):
                        why, rough = None, rough + 1
                if why:
                    bad.append(f"{text}: {why[:300]}")
        report(self, "lines", bad, lines, f", {errors} of them errors in both, {rough} within {LOOSE} after exp, sin or a power")

    def test_root3(self):
        rows = [c for c in CASES if c["fn"] == "root3"]
        bad = [f"root3({c['in']}) = {c['out']}" for c in rows
               if ulps(np.float64(float(c["out"])), np.float64(float(mp.cbrt(mp.mpf(float(c["in"])))))) > 1]
        report(self, "root3", bad, len(rows), " within 1 ULP")

    def lines_of(self, fn):
        return [(t, js) for c in CASES if c["fn"] == fn for t, js in zip(c["in"], c["out"])]

    def test_integrals(self):
        """Each integral is within max(AbsTol, RelTol * |q|) of the exact one."""
        want = [9, mp.mpf(255) / 8 - 9, mp.mpf(2) / 3, 2, 2, mp.sqrt(mp.pi), mp.e, mp.pi / 2, mp.pi / 2, -mp.pi, -4, 0, 0.29, 200 * mp.atan(100), mp.sin(50) / 50, 0.5]
        rows = self.lines_of("exact_integral")
        self.assertEqual(len(rows), len(want))
        bad = []
        for (text, js), q in zip(rows, want):
            got = outputs(js)["ans"]
            if abs(float(got) - q) > max(1e-10, 1e-6 * abs(q)):
                bad.append(f"{text}: {got}, exact {float(q)}")
        polys = [c for c in CASES if c["fn"] == "poly"]
        for c in polys:
            p = np.atleast_1d(outputs(c["out"][0])["p"]).reshape(-1)
            a, b = (mp.mpf(x) for x in re.search(r"x\), (\S+), (\S+)\)$", c["in"][1]).groups())
            whole = [mp.mpf(float(x)) / (len(p) - k) for k, x in enumerate(p)]
            exact = sum(x * (b ** (len(p) - k) - a ** (len(p) - k)) for k, x in enumerate(whole))
            got = float(outputs(c["out"][1])["q"])
            if abs(got - exact) > 1e-11 * (1 + sum(abs(x) for x in whole) * max(abs(a), abs(b), 1) ** len(p)):
                bad.append(f"{c['in']}: {got}, exact {float(exact)}")
        report(self, "integrals against the exact value", bad, len(rows) + len(polys))

    def test_options(self):
        """integral with 'ArrayValued' and 'Waypoints', and the roots of fzero, against the exact values."""
        e = mp.e
        want = [[(1 - mp.cos(k)) / k for k in range(1, 6)], [2, mp.mpf(8) / 3, 2, e ** 2 - 1], [2, mp.mpf(2) / 3], [1, 0.5], [-4, -2],
                [0.29], [1.1], [2 * mp.sqrt(2)], [2], [-2.5]]
        rows, bad = self.lines_of("exact_options"), []
        self.assertEqual(len(rows), len(want))
        for (text, js), q in zip(rows, want):
            got = np.asarray(outputs(js)["ans"]).reshape(-1)
            top = max(abs(x) for x in q)
            if len(got) != len(q) or any(abs(float(g) - x) > max(1e-10, 1e-6 * top) for g, x in zip(got, q)):
                bad.append(f"{text}: {got}, exact {[float(x) for x in q]}")
        zeros = [c for c in CASES if c["fn"] == "zeros"]
        for c in zeros:
            out = {} if "error" in c["out"][1] else outputs(c["out"][1])
            if out.get("e") != 1:
                continue
            p = np.atleast_1d(outputs(c["out"][0])["p"]).reshape(-1)
            x = mp.mpf(float(out["x"]))
            tol = 2 * (1e-6 if "TolX" in c["in"][1] else 2.0 ** -52) * max(abs(float(x)), 1) * 2
            sides = [mp.sign(mp.fsum(mp.mpf(float(t)) * (x + d) ** (len(p) - 1 - k) for k, t in enumerate(p))) for d in (-tol, 0, tol)]
            if 0 not in sides and sides[0] == sides[2] and abs(float(out["f"])) > 1e-13:
                bad.append(f"{c['in']}: {out}")
        report(self, "options of integral, and fzero", bad, len(rows) + len(zeros))

    def test_minimums(self):
        """fminbnd stops within 2 (TolX + 3 |x| sqrt(eps)) of a minimum. fminsearch, with no such promise, within 0.001."""
        bad, stray = [], []
        want = [2, 2.25, mp.pi, 1, 1, 2, 2, mp.log(2)]
        rows = self.lines_of("exact_fminbnd")
        self.assertEqual(len(rows), len(want))
        for (text, js), x in zip(rows, want):
            out, tol = outputs(js), 1e-8 if "TolX" in text else 1e-4
            if abs(float(out["x"]) - x) > 2 * (tol + 3 * abs(x) * math.sqrt(2.0 ** -52)) or out["e"] != 1:
                bad.append(f"{text}: {out}")
        points = [2, [[1], [-2]], [[1, 2], [3, 4]], [1, 1, 1], [0, 1]]
        more = self.lines_of("exact_fminsearch")
        self.assertEqual(len(more), len(points))
        for (text, js), x in zip(more, points):
            out = outputs(js)
            if np.max(np.abs(out["x"] - np.array(x))) > 1e-3 or out["e"] != 1:
                bad.append(f"{text}: {out}")
        bowls = [c for c in CASES if c["fn"] == "bowl"]
        for c in bowls:
            out = outputs(c["out"][2])
            if out["e"] == 1 and np.max(np.abs(out["x"] - outputs(c["out"][0])["c"])) > 1e-2:
                stray.append(f"{c['in']}: {out['x']}")
        # Nelder-Mead may stop early, when its simplex gets flat. Lagarias and others (1998) prove no more than that.
        if len(stray) > len(bowls) / 100:
            bad += stray
        report(self, "minimums against the exact point", bad, len(rows) + len(more) + len(bowls), f", {len(stray)} of fminsearch stopped early")

    def test_odes(self):
        """ode45 and ode23 stay near the true solution, and nearer with a smaller tolerance."""
        sols = {
            "-y, [0 1], 1": lambda t: [mp.exp(-t)], "t, [0 2], 0": lambda t: [t * t / 2], "[y(2); -y(1)], [0 6], [1 0]": lambda t: [mp.cos(t), -mp.sin(t)],
            "y .* (1 - y), [0 5], 0.1": lambda t: [0.1 * mp.exp(t) / (0.9 + 0.1 * mp.exp(t))], "-2 * t .* y, [0 2], 1": lambda t: [mp.exp(-t * t)],
            "-y, [0 0.5 1 2], 1": lambda t: [mp.exp(-t)], "-y, [1 0], 1": lambda t: [mp.exp(1 - t)], "1 ./ (1 + t.^2), [0 10], 0": lambda t: [mp.atan(t)],
            "-50 * (y - t), [0 1], 0": lambda t: [t - mp.mpf(1) / 50 + mp.exp(-50 * t) / 50], "1i*y, [0 1], 1": lambda t: [mp.expj(t)],
            "1i*t, [0 2], 0": lambda t: [1j * t * t / 2], "y.^2, [0 0.5], 1i": lambda t: [1 / (-1j - t)],
        }
        bad, checked, worst = [], 0, {}
        for text, js in self.lines_of("exact_ode"):
            key = next(k for k in sols if f"(@(t, y) {k}" in text)
            out = outputs(js)
            t, y = np.asarray(out["t"]).reshape(-1), out["y"]
            tol = 1e-8 if "1e-8" in text else 1e-6 if "1e-6" in text else 1e-3
            err = max(float(abs(mp.mpmathify(complex(y[i, j])) - x)) for i, u in enumerate(t) for j, x in enumerate(sols[key](mp.mpf(float(u)))))
            worst[tol] = max(worst.get(tol, 0), err / tol)
            checked += 1
            if err > 40 * tol:
                bad.append(f"{text}: error {err:.3g}")
        report(self, "ode45 and ode23 against the true solution", bad, checked, "".join(f", at most {v:.3g} * {k}" for k, v in sorted(worst.items())))
        bad, rows = [], [c for c in CASES if c["fn"] == "exact_deval"]
        for c in rows:
            key = next(k for k in sols if f"(@(t, y) {k}" in c["in"][0])
            x, out = np.asarray(outputs(c["out"][1])["x"]).reshape(-1), outputs(c["out"][2])
            tol = 1e-8 if "1e-8" in c["in"][0] else 1e-3
            for name, order, room in (("y", 0, 40), ("yp", 1, 2000)):
                got = np.atleast_2d(out[name])
                for i, u in enumerate(x):
                    for j in range(got.shape[0]):
                        f = lambda s: sols[key](s)[j]  # noqa: E731, B023
                        want = mp.diff(f, mp.mpf(float(u)), order) if order else f(mp.mpf(float(u)))
                        if abs(mp.mpmathify(complex(got[j, i])) - want) > room * tol * (50 if "-50" in key and order else 1):
                            bad.append(f"{c['in'][0]} {name} at {u}: {got[j, i]}, exact {complex(want)}")
        report(self, "deval against the true solution and its derivative", bad, len(rows))

    def test_matlab(self):
        """The numbers MATLAB's documentation prints, to their last digit."""
        rows = [x for text, js in self.lines_of("docs") for x in outputs(js).items()]
        got = {}
        for name, v in rows:
            got.setdefault(name, []).append(v)
        want = {
            "q1": (1.9475, 5e-5), "q2": (-0.4605, 5e-5), "q3": (-1.000000010959678, 1e-15), "q4": (-1.000000000000010, 1e-15), "q5": (-14.999999999998360, 1e-14),
            "x1": (4.7124, 5e-5), "f1": (-1, 5e-5), "e1": (1, 0), "x2": (5.9981, 5e-5), "x3": ([[1, 1]], 5e-5), "x4": ([[3, 9]], 5e-5), "x5": ([[1.5359, 2.5645, 3.5932]], 5e-5),
            "f5": (-5.9565e4, 0.5), "x6": ([[-0.1696, -0.5086]], 5e-5), "f6": (-13.1310, 5e-5), "e6": (1, 0), "x7": ([[1, 1]], 5e-5), "f7": (4.7305e-16, 5e-21),
            "n45": (615, 0), "n23": (822, 0), "points": (60, 0),
        }
        bad = [f"{k}: {got[k][-1]}, MATLAB {v}" for k, (v, tol) in want.items() if not np.all(np.abs(np.asarray(got[k][-1]) - v) <= tol * 1.01)]
        shown = ("0 1.0048e-04 6.0285e-04 0.0031 0.0157 0.0785 0.2844 0.5407 0.8788 1.4032 1.8905 2.3778 2.7795 3.1285 3.4093 3.6657 3.9275 4.2944 "
                 "4.9013 5.3506 5.7998 6.2075 6.5387 6.7519 6.9652 7.2247 7.5719 8.1226 8.6122 9.1017 9.5054").split()
        for a, text in zip(np.asarray(got["steps"][0]).reshape(-1), shown, strict=True):
            if abs(a - float(text)) > (5.01e-9 if "e" in text else 5.01e-5):
                bad.append(f"ode45 stops at {a}, MATLAB {text}")
        for name, counts in (("o1", (8, 9)), ("o6", (35, 69))):
            rec = got[name][0].v[0, 0]
            if (rec["iterations"], rec["funcCount"]) != counts:
                bad.append(f"{name}: {rec['iterations']} iterations and {rec['funcCount']} calls, MATLAB {counts}")
        report(self, "MATLAB's documentation", bad, len(want) + len(shown) + 2)


if __name__ == "__main__":
    unittest.main()
