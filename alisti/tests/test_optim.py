#!/usr/bin/env python3
"""
  Alisti Optimization Tests

  Copyright (c) 2026, Augusto Damasceno.
  All rights reserved.

  SPDX-License-Identifier: BSD-2-Clause
"""

__author__ = "Augusto Damasceno"
__version__ = "0.1"
__copyright__ = "Copyright (c) 2026, Augusto Damasceno."
__license__ = "BSD-2-Clause"

# Checks alisti/src/optim.js from optim.json, in three ways.
#
# 1. Every line against optim_ref.py, which takes the same steps in Python: the same bits or the same error. A value
#    that came from exp, sin and the like may differ by the ULPs of test_engine.py.
# 2. Against the exact answer or SciPy, which uses other methods: integrals within their tolerance, ode15s within a small
#    multiple of its tolerance, linprog by the least value of HiGHS, quadprog by the conditions of a minimum, lsqnonneg by nnls, fits by least_squares.
# 3. Against the numbers printed in MATLAB's documentation.

import math
import re
import unittest

import mpmath as mp
import numpy as np
from scipy.integrate import solve_ivp
from scipy.linalg import expm
from scipy.optimize import least_squares, linprog, lsq_linear, nnls

import oracle
from common import load, report
from test_engine import check, expected
from test_solve import outputs

CASES = load("optim")
mp.mp.dps = 30


def rows(fn):
    """The values of each session of this name: every variable it made."""
    out = []
    for c in CASES:
        if c["fn"] != fn:
            continue
        names = {}
        for js in c["out"]:
            if not (isinstance(js, dict) and "error" in js):
                names.update(outputs(js))
        out.append((c["in"], names, c["out"][-1]))
    return out


def flat(v):
    return np.atleast_1d(np.asarray(v, dtype=float)).reshape(-1)


def problem(s):
    """The constraints of a session, as SciPy takes them."""
    n = flat(s["f"]).size
    side = lambda v, usual: flat(v) if np.size(v) else np.full(n, usual)  # noqa: E731
    lo, hi = side(s["lb"], -np.inf), side(s["ub"], np.inf)
    E, e = (np.atleast_2d(s["Aeq"]), flat(s["beq"])) if np.size(s["Aeq"]) else (np.zeros((0, n)), np.zeros(0))
    return n, flat(s["f"]), np.asarray(s["A"], dtype=float).reshape(-1, n), flat(s["b"]), np.asarray(E, dtype=float).reshape(-1, n), e, lo, hi


class Optim(unittest.TestCase):
    def test_lines(self):
        """Each line gives what optim_ref.py gives, or the same error."""
        bad, lines, errors, rough = [], 0, 0, 0
        for c in CASES:
            names = {}
            for text, js in zip(c["in"], c["out"]):
                lines += 1
                node = oracle.tree(oracle.command(text))
                want = expected(node, names)
                errors += want[0] != "value"
                why = check(text, js, want, node)
                if why:
                    bad.append(f"{text}: {why[:300]}")
        report(self, "lines", bad, lines, f", {errors} of them errors in both")

    def test_integral2(self):
        """Each integral is within max(AbsTol, RelTol * |q|) of the exact one."""
        want = [1, mp.pi, mp.pi, 2 * mp.log(2) - mp.mpf(3) / 2, mp.pi ** 2 / 6, -mp.pi ** 2, -mp.mpf(8) / 3, -mp.mpf(1) / 2, mp.mpf(1) / 2,
                mp.quad(lambda x: mp.sin(3 * x) / x if x else 3, [0, 1, 2]), 1, 0, 0]
        got, bad = [(t, outputs(js)["ans"]) for c in CASES if c["fn"] == "exact_integral2" for t, js in zip(c["in"], c["out"])], []
        self.assertEqual(len(got), len(want))
        for (text, v), q in zip(got, want):
            tol = max(1e-12, 1e-10 * abs(q)) if "1e-10" in text else max(1e-10, 1e-6 * abs(q))
            if abs(float(v) - q) > tol:
                bad.append(f"{text}: {v}, exact {float(q)}")
        planes = rows("plane")
        for text, s, _ in planes:
            a, b, lo, hi = re.search(r"y\.\*y, (.+?), (.+?), (.+), (.+?)\)$", text[1]).groups()
            line = lambda v: (0, float(v)) if "@" not in v else (-1, 0) if v.endswith("-x") else (2, 1)  # noqa: E731
            (m0, k0), (m1, k1) = line(lo), line(hi)
            c = [mp.mpf(float(v)) for v in flat(s["c"])]
            inner = lambda x, y: c[0] * y + c[1] * x * y + c[2] * x * y * y / 2 + c[3] * y ** 3 / 3  # noqa: E731, B023
            exact = mp.quad(lambda x: inner(x, m1 * x + k1) - inner(x, m0 * x + k0), [int(a), int(b)])  # noqa: B023
            if abs(float(s["q"]) - exact) > 1e-9 * (1 + abs(exact)):
                bad.append(f"{text}: {s['q']}, exact {float(exact)}")
        report(self, "integral2 against the exact value", bad, len(want) + len(planes))

    def test_odes(self):
        """ode15s stays near the true solution, and nearer with a smaller tolerance."""
        e = np.exp
        sols = {
            "-y, [0 1], 1": lambda t: [e(-t)], "[y(2); -y(1)], [0 6], [1 0]": lambda t: [np.cos(t), -np.sin(t)], "y.*(1 - y), [0 5], 0.1": lambda t: [0.1 * e(t) / (0.9 + 0.1 * e(t))],
            "-2*t.*y, [0 2], 1": lambda t: [e(-t * t)], "-y, [0 0.5 1 2], 1": lambda t: [e(-t)], "-y, [1 0], 1": lambda t: [e(1 - t)], "1./(1 + t.^2), [0 10], 0": lambda t: [np.arctan(t)],
            "-50*(y - t), [0 1], 0": lambda t: [t - 1 / 50 + e(-50 * t) / 50], "-1000*y, [0 2], 1": lambda t: [e(-1000 * t)], "-1e6*(y - cos(t)) - sin(t), [0 5], 1": lambda t: [np.cos(t)],
            "[-500.5*y(1) + 499.5*y(2); 499.5*y(1) - 500.5*y(2)], [0 4], [2; 0]": lambda t: [e(-t) + e(-1000 * t), e(-t) - e(-1000 * t)],
        }
        bad, worst, most = [], {}, 0
        cases = rows("exact_ode")
        for text, s, _ in cases:
            key = next(k for k in sols if f"(@(t, y) {k}" in text[0])
            t, y = flat(s["t"]), np.asarray(s["y"], dtype=float).reshape(flat(s["t"]).size, -1)
            tol = 1e-6 if "1e-6" in text[0] else 1e-3
            err = max(np.max(np.abs(y[:, j] - x)) for j, x in enumerate(sols[key](t)))
            worst[tol] = max(worst.get(tol, 0), err / tol)
            most = max(most, t.size if "0.01" not in text[0] else 0)
            if err > 40 * tol:
                bad.append(f"{text}: error {err:.3g}")
        # Few steps are the point of a stiff solver: ode45 needs 615 for -1000 y.
        if most > 400:
            bad.append(f"{most} times")
        for text, s, _ in rows("linear"):
            A, y0 = np.asarray(s["A"], dtype=float), re.search(r"\], \[(.+?)\]", text[1][text[1].index("[0 "):]).group(1)
            end = flat(s["t"])[-1]
            # The slopes [t; 1] become two more variables, so that a matrix exponential gives the answer.
            big = np.zeros((4, 4))
            big[:2, :2], big[0, 2], big[1, 3], big[2, 3] = A, 1, 1, 1
            exact = (expm(big * end) @ np.array([*map(float, y0.split()), 0, 1]))[:2]
            err = np.max(np.abs(np.asarray(s["y"])[-1] - exact) / np.maximum(1, np.max(np.abs(s["y"]))))
            if err > (1e-3 if "1e-5" in text[1] else 2e-2):
                bad.append(f"{text}: error {err:.3g}")
        report(self, "ode15s against the true solution", bad, len(cases) + len(rows("linear")), "".join(f", at most {v:.3g} * {k}" for k, v in sorted(worst.items())))

    def test_stiff(self):
        """Robertson's reaction and the van der Pol oscillator against Radau of SciPy, with a smaller tolerance."""
        c = next(c for c in CASES if c["fn"] == "stiff")
        a, b, _, d = (outputs(js) for js in c["out"])
        rob = lambda t, y: [-0.04 * y[0] + 1e4 * y[1] * y[2], 0.04 * y[0] - 1e4 * y[1] * y[2] - 3e7 * y[1] ** 2, 3e7 * y[1] ** 2]  # noqa: E731
        vdp = lambda t, y: [y[1], 1000 * (1 - y[0] ** 2) * y[1] - y[0]]  # noqa: E731
        bad = []
        for s, f, y0, tol in ((a, rob, [1, 0, 0], 1e-4), (b, vdp, [2, 0], 1e-3)):
            t = flat(s["t"])
            ref = solve_ivp(f, (0, t[-1]), y0, method="Radau", t_eval=t, rtol=1e-10, atol=1e-13)
            err = np.max(np.abs(np.asarray(s["y"]) - ref.y.T))
            if err > tol:
                bad.append(f"{c['in'][0]}: error {err:.3g}")
        if d["n"] > 900:
            bad.append(f"{d['n']} times for the oscillator")
        report(self, "stiff problems against SciPy", bad, 3)

    def test_linprog(self):
        """The same outcome and the same least value as HiGHS, with every constraint met."""
        bad, flags = [], {}
        cases = rows("lp")
        for text, s, _ in cases:
            n, f, A, b, E, e, lo, hi = problem(s)
            flag = int(s["e"])
            flags[flag] = flags.get(flag, 0) + 1
            ref = linprog(f, A, b, E if len(E) else None, e if len(E) else None, np.column_stack([lo, hi]), method="highs", options={"presolve": False})
            if flag != {0: 1, 2: -2, 3: -3}.get(ref.status):
                bad.append(f"{text}: flag {flag}, SciPy {ref.status} {ref.message}")
                continue
            if flag != 1:
                continue
            x = flat(s["x"])
            room = 1e-8 * (1 + np.max(np.abs(x)))
            if abs(s["v"] - ref.fun) > room * 10 or abs(f @ x - s["v"]) > room or np.any(A @ x > b + room) or np.any(abs(E @ x - e) > room) or np.any(x < lo) or np.any(x > hi):
                bad.append(f"{text}: {x} {s['v']}, SciPy {ref.x} {ref.fun}")
        report(self, "linprog against SciPy", bad, len(cases), f", flags {dict(sorted(flags.items()))}")

    def test_quadprog(self):
        """x meets the constraints, and the slope there is a push of the active ones: that makes it the minimum of a convex problem."""
        bad, flags = [], {}
        cases = rows("qp")
        for text, s, _ in cases:
            n, f, A, b, E, e, lo, hi = problem(s)
            H, flag = np.asarray(s["H"], dtype=float).reshape(n, n), int(s["e"])
            flags[flag] = flags.get(flag, 0) + 1
            low, high = np.isfinite(lo), np.isfinite(hi)
            G, g = np.vstack([A, -np.eye(n)[low], np.eye(n)[high]]), np.concatenate([b, -lo[low], hi[high]])
            if flag == 1:
                x = flat(s["x"])
                size = 1 + np.max(np.abs(x))
                active = g - G @ x < 1e-7 * size
                push = np.hstack([G[active].T, E.T, -E.T])
                left = nnls(push, -(H @ x + f))[1] if push.shape[1] else np.linalg.norm(H @ x + f)
                if np.any(G @ x > g + 1e-8 * size) or np.any(abs(E @ x - e) > 1e-8 * size) or left > 1e-6 * size or abs(0.5 * x @ H @ x + f @ x - s["v"]) > 1e-8 * size ** 2:
                    bad.append(f"{text}: {x}, slope left {left:.3g}")
            elif flag == -2:
                if linprog(np.zeros(n), A, b, E if len(E) else None, e if len(E) else None, np.column_stack([lo, hi]), method="highs").status != 2:
                    bad.append(f"{text}: SciPy finds a point")
            elif flag == -3:
                # A direction inside the constraints along which H does nothing and f goes down.
                ray = linprog(f, G, np.zeros(len(g)), np.vstack([E, H]), np.zeros(len(E) + n), (-1, 1), method="highs")
                if ray.status != 0 or ray.fun > -1e-9:
                    bad.append(f"{text}: no way down, {ray.fun}")
            else:
                bad.append(f"{text}: flag {flag}")
        report(self, "quadprog by the conditions of a minimum", bad, len(cases), f", flags {dict(sorted(flags.items()))}")

    def test_lsqnonneg(self):
        """The least sum of squares of SciPy's nnls, x >= 0, the slopes of a minimum, and the same x when C has independent columns."""
        bad, same = [], 0
        cases = rows("nonneg")
        for text, s, _ in cases:
            C, d, x = np.atleast_2d(np.asarray(s["C"], dtype=float)), flat(s["d"]), flat(s["x"])
            if np.ndim(s["C"]) == 0 or C.shape[0] != d.size:
                C = np.asarray(s["C"], dtype=float).reshape(d.size, -1)
            want, off = nnls(C, d)
            size = 1 + np.abs(C).sum() * (1 + np.abs(d).max())
            r, l = flat(s["r"]), flat(s["l"])
            ok = int(s["e"]) == 1 and np.all(x >= 0) and abs(np.sqrt(s["n"]) - off) <= 1e-9 * size and np.allclose(r, d - C @ x, rtol=0, atol=1e-11 * size)
            ok = ok and np.allclose(l, C.T @ r, rtol=0, atol=1e-10 * size) and np.all(l <= 1e-7 * size) and np.all(np.abs(l[x > 0]) <= 1e-9 * size)
            if ok and np.linalg.matrix_rank(C) == C.shape[1]:
                same += 1
                ok = np.allclose(x, want, rtol=0, atol=1e-8 * size * np.linalg.cond(C))
            if not ok:
                bad.append(f"{text}: {x} {s['n']}, SciPy {want} {off * off}")
        report(self, "lsqnonneg against SciPy", bad, len(cases), f", {same} with one answer")

    def test_fsolve(self):
        """Roots by the function itself, and the matrix of slopes against the true one."""
        bad, missed = [], 0
        cases = rows("system")
        for text, s, _ in cases:
            A, c, x = np.atleast_2d(np.asarray(s["A"], dtype=float)), flat(s["c"]), flat(s["x"])
            left = A @ x + x ** 3 - A @ c - c ** 3
            if s["e"] != 1:
                missed += 1
                continue
            slopes = A + np.diag(3 * x ** 2)
            if np.max(np.abs(left)) > 1.1e-6 or np.max(np.abs(np.atleast_2d(s["J"]) - slopes)) > 1e-5 * np.max(np.abs(slopes)):
                bad.append(f"{text}: {x} leaves {left}")
        # A minimum of the squares that is not a root stops the search, and the flag says so.
        if missed > len(cases) / 5:
            bad.append(f"{missed} without a root")
        report(self, "fsolve by its residuals", bad, len(cases), f", {missed} stopped at a point that is not a root")

    def test_fits(self):
        """Parabolas and lines against the linear least squares of NumPy and SciPy, curves against least_squares."""
        bad = []
        for text, s, _ in rows("line"):
            x, y = flat(s["x"]), flat(s["y"])
            p = np.linalg.lstsq(np.column_stack([x ** 0, x, x * x]), y, rcond=None)[0]
            if np.max(np.abs(flat(s["p"]) - p)) > 1e-5 * (1 + np.max(np.abs(p))):
                bad.append(f"{text}: {s['p']}, NumPy {p}")
        for text, s, js in rows("bounded"):
            x, y = flat(s["x"]), flat(s["y"])
            lo, hi = (np.array([float(v) for v in t.split()]) + k for t, k in zip(re.findall(r"\[([^\[\]@]+)\] [-+] 2", text[2]), (-2, 2)))
            if np.any(lo >= hi):
                continue
            ref = lsq_linear(np.column_stack([x ** 0, x]), y, (lo, hi), method="bvls", tol=1e-14)
            if abs(s["n"] - 2 * ref.cost) > 1e-6 * (1 + 2 * ref.cost) or np.any(flat(s["p"]) < lo) or np.any(flat(s["p"]) > hi):
                bad.append(f"{text}: {s['p']} {s['n']}, SciPy {ref.x} {2 * ref.cost}")
        for text, s, _ in rows("curve"):
            x, y = flat(s["x"]), flat(s["y"])
            ref = least_squares(lambda p: p[0] / (1 + p[1] * x) - y, flat(s["p"]), bounds=([0, 0], [np.inf, np.inf]), xtol=1e-15, ftol=1e-15, gtol=1e-12)  # noqa: B023
            far = least_squares(lambda p: p[0] / (1 + p[1] * x) - y, [1, 1], bounds=([0, 0], [np.inf, np.inf]), xtol=1e-15, ftol=1e-15, gtol=1e-12)  # noqa: B023
            if s["n"] > 2 * min(ref.cost, far.cost) * (1 + 1e-6) + 1e-12:
                bad.append(f"{text}: {s['p']} {s['n']}, SciPy {ref.x} {2 * ref.cost}")
        report(self, "lsqcurvefit against NumPy and SciPy", bad, sum(len(rows(k)) for k in ("line", "bounded", "curve")))

    def test_matlab(self):
        """The numbers MATLAB's documentation prints, to their last digit."""
        got = rows("docs")[0][1]
        want = {
            "q1": (0.2854, 5e-5), "q2": (0.2854, 5e-5), "x1": ([[0.6667], [1.3333]], 5e-5), "x2": ([[0], [2]], 5e-5), "x3": ([[0.1875], [1.25]], 5e-5),
            "x4": ([[0.6667], [1.3333]], 5e-5), "f4": (-8.2222, 5e-5), "e4": (1, 0), "x5": ([[-0.8], [0.8]], 5e-5), "x6": ([[0], [0.5], [0]], 5e-5), "x7": ([[0.5671], [0.5671]], 5e-5),
            "x8": ([[0.3532, 0.6061]], 5e-5), "x9": ([[-0.1291, 0.8602], [1.2903, 1.1612]], 5e-5), "x10": ([[498.8309, -0.1013]], 5e-5),
        }
        bad = [f"{k}: {got[k]}, MATLAB {v}" for k, (v, tol) in want.items() if not np.all(np.abs(np.asarray(got[k]) - v) <= tol * 1.01)]
        report(self, "MATLAB's documentation", bad, len(want))


if __name__ == "__main__":
    unittest.main()
