#!/usr/bin/env python3
"""
  Alisti Control Tests

  Copyright (c) 2026, Augusto Damasceno.
  All rights reserved.

  SPDX-License-Identifier: BSD-2-Clause
"""

__author__ = "Augusto Damasceno"
__version__ = "0.1"
__copyright__ = "Copyright (c) 2026, Augusto Damasceno."
__license__ = "BSD-2-Clause"

# Checks alisti/src/control.js from control.json.
#
# 1. Every line gives what the reference gives (control_ref.py), bit for bit, or the same error. The angles and sizes in dB of bode,
#    margin and freqz may differ by a tiny part (near in test_engine.py).
# 2. The values of the reference on random systems against the exact value, from mpmath with 300 bits: responses in time, c2d and the
#    changes of form.
# 3. The same values against SciPy (step, impulse, lsim, cont2discrete, ss2tf), and margin against the points where it says that the
#    curve crosses, and against a fine grid that must have no smaller margin.

import math
import unittest

import mpmath as mp
import numpy as np
from scipy import signal as scipy_signal

import control_ref as C
import oracle
from common import load, report, value, vulps
from test_engine import KNOWN_TEXT, SEEN_TEXT, check, expected

CASES = load("control")
mp.mp.prec = 300


def flat(v):
    return np.atleast_1d(np.asarray(v)).reshape(-1)


def off(got, want):
    """The largest difference, as a part of the largest value."""
    got, want = flat(got), flat(want)
    if got.shape != want.shape or not np.isfinite(got).all():
        return math.inf
    top = np.max(np.abs(want), initial=0)
    return float(np.max(np.abs(got - want), initial=0) / (top or 1))


def runs():
    """The tree, the values before it and what the reference gives, for each line."""
    for c in CASES:
        if c["fn"] != "session":
            continue
        names = {}
        for text, js in zip(c["in"], c["out"], strict=True):
            node = oracle.tree(oracle.command(text))
            before = dict(names)
            want = expected(node, names)
            yield text, js, node, want, before


ALL = list(runs())


def systems():
    """The G of each random list, as a control_ref.Sys."""
    for c in CASES:
        if c["fn"] == "session" and c["in"][0].startswith("G = tf(") and "conv" in c["in"][0]:
            names = {}
            oracle.run(oracle.tree(c["in"][0]), names)
            oracle.run(oracle.tree(c["in"][1]), names)
            yield c["in"][0], C.read(names["G"]), C.read(names["H"])


SYSTEMS = list(systems())


def exact_state(s):
    """The companion form of num / den, exact."""
    d = [mp.mpf(v) / mp.mpf(s.den[0]) for v in s.den]
    b = [mp.mpf(0)] * (len(d) - len(s.num)) + [mp.mpf(v) / mp.mpf(s.den[0]) for v in s.num]
    n = len(d) - 1
    a = mp.matrix(n, n)
    for j in range(n):
        a[0, j] = -d[j + 1]
        if j:
            a[j, j - 1] = 1
    return a, mp.matrix([1] + [0] * (n - 1)), mp.matrix([[b[j + 1] - b[0] * d[j + 1] for j in range(n)]]), b[0]


def exact_hold(a, b, h):
    """The exponential of a h, and what an input of 1 adds over h."""
    n = a.rows
    m = mp.matrix(n + 1, n + 1)
    for i in range(n):
        for j in range(n):
            m[i, j] = a[i, j] * h
        m[i, n] = b[i] * h
    e = mp.expm(m, method="taylor")
    return e[:n, :n], e[:n, n]


class Control(unittest.TestCase):
    def test_lines(self):
        bad, errors = [], 0
        for text, js, node, want, _ in ALL:
            errors += want[0] != "value"
            why = check(text, js, want, node)
            if why:
                bad.append(f"{text}: {why[:300]}")
        # The message of this error names another function than the line has. When it is fixed, the entry must go.
        self.assertEqual({k for k in KNOWN_TEXT if k[1] == "rlocus"}, {k for k in SEEN_TEXT if k[1] == "rlocus"})
        report(self, "lines", bad, len(ALL), f", {errors} of them errors in both")

    def test_source(self):
        """The text that save writes gives the same system."""
        bad, rows = [], [c for c in CASES if c["fn"] == "source"]
        for c in rows:
            a, b = (oracle.run(oracle.tree(t), {})[1] for t in (c["in"], c["out"]))
            if vulps(a, b) != 0:
                bad.append(f"{c['in']}: {c['out']}")
        report(self, "source", bad, len(rows))
        shown = {c["in"]: c["out"] for c in CASES if c["fn"] == "write"}
        self.assertEqual(shown["tf([1 3], [1 2 5])"], ["      s + 3", "  -------------", "  s^2 + 2 s + 5"])
        self.assertEqual(shown["tf(3)"], ["  3"])

    def close(self, name, rows, most, usual=None):
        """Every difference is at most most, and 9 in 10 at most usual."""
        bad, all_ = [], []
        for what, got, want in rows:
            d = off(got, want)
            all_.append(d)
            if not d <= most:
                bad.append(f"{what[:200]}: {str(got)[:150]}, wanted {str(want)[:150]} ({d:.1e})")
        self.assertGreater(len(all_), 10, name)
        report(self, name, bad, len(all_), f", within {max(d for d in all_ if d < math.inf):.0e} of the largest value, 9 in 10 within {np.quantile(all_, 0.9):.0e}")
        if usual is not None:
            self.assertLessEqual(np.quantile(all_, 0.9), usual, name)

    def test_time(self):
        """step, impulse and lsim with straight lines, at 12 times, against the exact value."""
        def rows(kind):
            for text, s, _ in SYSTEMS:
                a, b, c, d = exact_state(s)
                n, h = a.rows, mp.mpf(C.settle(s)) / 11
                t = [float(h) * k for k in range(12)]
                h = mp.mpf(t[-1]) / 11
                ad, bd = exact_hold(a, b, h)
                x, out = mp.matrix(n, 1) if kind == "step" else b, []
                for _ in t:
                    out.append(float((c * x)[0] + (d if kind == "step" else 0)))
                    x = ad * x + (bd if kind == "step" else mp.matrix(n, 1))
                yield text, C.response(C.to_state(s), t, kind == "impulse"), out
        self.close("step", rows("step"), 1e-6, 1e-11)
        self.close("impulse", rows("impulse"), 1e-6, 1e-11)

        def driven():
            for text, s, _ in SYSTEMS:
                state = C.to_state(s)
                t = np.linspace(0, 2, 12)
                u = np.cos(3 * t)
                _, want, _ = scipy_signal.lsim((np.array(state.a), np.array(state.b).reshape(-1, 1), np.array([state.c]), state.d), u, t)
                yield text, C.simulate(state, t[-1] / 11, 12, [0.0] * len(state.b), lambda k: float(u[k]), True), want
        self.close("lsim, SciPy", driven(), 1e-6, 1e-10)

    def test_discrete(self):
        """c2d against the exact value: the polynomials for zoh, and the value at points of the unit circle for tustin."""
        def zoh():
            for text, s, _ in SYSTEMS:
                a, b, c, d = exact_state(s)
                ad, bd = exact_hold(a, b, mp.mpf(0.05))
                got = C.discrete(s, 0.05, "zoh")
                for w in (0.1, 1.0, 3.0):
                    z = mp.expjpi(mp.mpf(w) / mp.pi)
                    want = complex((c * mp.lu_solve(z * mp.eye(a.rows) - ad, bd))[0] + d)
                    yield f"{text} {w}", complex(*C.value_at(got, (float(z.real), float(z.imag)))), want
        self.close("c2d zoh", zoh(), 1e-2, 1e-8)

        def tustin():
            for text, s, _ in SYSTEMS:
                for got in (C.discrete(s, 0.05, "tustin"), C.discrete(C.to_state(s), 0.05, "tustin")):
                    for w in (0.1, 1.0, 3.0):
                        z = mp.expjpi(mp.mpf(w) / mp.pi)
                        x = 2 / mp.mpf(0.05) * (z - 1) / (z + 1)
                        want = complex(mp.polyval([mp.mpf(v) for v in s.num], x) / mp.polyval([mp.mpf(v) for v in s.den], x))
                        yield f"{text} {w}", complex(*C.value_at(got, (float(z.real), float(z.imag)))), want
        self.close("c2d tustin", tustin(), 1e-2, 1e-8)

    def test_forms(self):
        """The loop as a fraction and as a state space, and back, against the exact value at points of the axis."""
        def rows():
            for text, g, h in SYSTEMS:
                ways = (C.loop(g, h, -1.0), C.loop(C.to_state(g), h, -1.0), C.to_fraction(C.loop(C.to_state(g), h, -1.0)))
                for w in (0.05, 1.0, 20.0):
                    x = mp.mpc(0, w)
                    at = lambda s: mp.polyval([mp.mpf(v) for v in s.num], x) / mp.polyval([mp.mpf(v) for v in s.den], x)  # noqa: E731
                    want = complex(at(g) / (1 + at(g) * at(h)))
                    for k, s in enumerate(ways):
                        yield f"{text} way {k} at {w}", complex(*C.value_at(s, (0.0, w))), want
        self.close("feedback", rows(), 1e-6, 1e-11)

    def test_margin(self):
        """At its crossings the size is 1 and the angle is 180, and no point of a fine grid crosses with a smaller margin."""
        bad, crossed = [], 0
        for text, g, _ in SYSTEMS:
            for s in (g, C.discrete(g, 0.05, "zoh")):
                gm, pm, wg, wp = C.margins(s)
                if math.isfinite(wp):
                    crossed += 1
                    z = complex(*C.at(s, wp))
                    if abs(abs(z) - 1) > 1e-6 or abs((np.degrees(np.angle(z)) - 180 - pm + 180) % 360 - 180) > 1e-4:
                        bad.append(f"{text} {s.ts}: phase {pm} at {wp}, value {z}")
                if math.isfinite(gm) and wg > 0:
                    z = complex(*C.at(s, wg))
                    if abs(z * gm + 1) > 1e-5:  # slow poles sampled fast are close to z = 1, and the crossing loses digits
                        bad.append(f"{text} {s.ts}: gain {gm} at {wg}, value {z}")
                w = np.geomspace(1e-3, math.pi / s.ts if s.ts else 1e4, 20000)
                v = np.exp(1j * w * s.ts) if s.ts else 1j * w
                z = np.polyval(s.num, v) / np.polyval(s.den, v)
                near = (np.abs(z[1:]) - 1) * (np.abs(z[:-1]) - 1) < 0
                for p in z[1:][near]:
                    m = (np.degrees(np.angle(p)) + 360) % 360 - 180
                    if abs(m) < abs(pm) - 1:
                        bad.append(f"{text} {s.ts}: phase margin {pm}, the grid has {m}")
                near = (z.imag[1:] * z.imag[:-1] < 0) & (z.real[1:] < 0) & (z.real[:-1] < 0)
                for p in z[1:][near]:
                    m = -1 / p.real
                    if max(m, 1 / m) < max(gm, 1 / gm) * 0.98:
                        bad.append(f"{text} {s.ts}: gain margin {gm}, the grid has {m}")
        self.assertGreater(crossed, 50)
        report(self, "margin", bad, 2 * len(SYSTEMS), f", {crossed} with a gain crossing")

    def test_locus(self):
        """Every point of rlocus is a root of den + k num: the polynomial there is near 0 against its terms."""
        bad, points = [], 0
        for text, s, _ in SYSTEMS:
            gains, branches = C.locus(s, None)
            for k, *found in zip(gains, *branches):
                p = np.array(C.plus(s.den, C.scale(s.num, k)))
                for re, im in found:
                    points += 1
                    z = complex(re, im)
                    if abs(np.polyval(p, z)) > 1e-9 * np.polyval(np.abs(p), abs(z)):
                        bad.append(f"{text} gain {k}: {z}")
        report(self, "rlocus", bad, points)

    def test_known(self):
        """Values with a known answer: 1 / (s + 1)^3 has the gain margin 8 at sqrt(3), and 1 / (s (s + 1)) crosses at sqrt((sqrt(5) - 1) / 2)."""
        gm, pm, wg, wp = C.margins(C.Sys(num=[1.0], den=[1.0, 3.0, 3.0, 1.0]))
        self.assertAlmostEqual(gm, 8, delta=1e-12)
        self.assertAlmostEqual(wg, math.sqrt(3), delta=1e-14)
        gm, pm, wg, wp = C.margins(C.Sys(num=[1.0], den=[1.0, 1.0, 0.0]))
        self.assertAlmostEqual(wp, math.sqrt((math.sqrt(5) - 1) / 2), delta=1e-14)
        self.assertAlmostEqual(pm, 90 - math.degrees(math.atan(wp)), delta=1e-12)


if __name__ == "__main__":
    unittest.main()
