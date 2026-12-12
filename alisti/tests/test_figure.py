#!/usr/bin/env python3
"""
  Alisti Figure Tests

  Copyright (c) 2026, Augusto Damasceno.
  All rights reserved.

  SPDX-License-Identifier: BSD-2-Clause
"""

__author__ = "Augusto Damasceno"
__version__ = "0.1"
__copyright__ = "Copyright (c) 2026, Augusto Damasceno."
__license__ = "BSD-2-Clause"

# Checks alisti/src/figure.js, case by case, from figure.json.
#
# NumPy has no axis ticks, so each axis is checked by what it must be: the step is 1, 2 or 5 times a power of ten,
# the ticks are k * step for whole k one after the other, they cover the data, there are 2 to 12 of them, and each
# label reads back as its tick. bounds must match the NumPy min and max of the finite points.

import unittest

import numpy as np

from common import dec, load, report, value

CASES = load("figure")
BIG = np.finfo(np.float64).max


class Figure(unittest.TestCase):
    def test_axis(self):
        rows = [c for c in CASES if c["fn"] == "axis"]
        bad = []
        for c in rows:
            lo, hi = (dec(v) for v in c["in"])
            o = c["out"]
            step, ticks = dec(o["step"]), np.array([float(t) for t in o["ticks"]])
            where = f"axis({c['in'][0]}, {c['in'][1]})"
            if not (np.isfinite(step) and step > 0 and np.all(np.isfinite(ticks))):
                bad.append(f"{where}: step {o['step']} or ticks {o['ticks']} not finite")
                continue
            m = step / 10.0 ** np.floor(np.log10(step))
            if not any(np.isclose(m, r, rtol=1e-9) for r in (1, 2, 5, 10)):
                bad.append(f"{where}: step {step!r} is not 1, 2 or 5 times a power of ten")
            k = ticks / step
            if not (np.allclose(k, np.round(k), rtol=0, atol=1e-6) and np.all(np.diff(np.round(k)) == 1)):
                bad.append(f"{where}: ticks {o['ticks']} are not k * step one after the other")
            if not 2 <= ticks.size <= 12:
                bad.append(f"{where}: {ticks.size} ticks")
            near_end = max(abs(lo), abs(hi)) > BIG / 4
            if not near_end and (ticks[0] > lo or ticks[-1] < hi):
                bad.append(f"{where}: ticks {o['ticks']} do not cover the data")
            if dec(o["lo"]) > lo or dec(o["hi"]) < hi:
                bad.append(f"{where}: axis {o['lo']} to {o['hi']} does not cover the data")
            labels = o["labels"]
            if len(set(labels)) != len(labels):
                bad.append(f"{where}: labels repeat {labels}")
            for t, text in zip(ticks, labels):
                if not np.isclose(float(text), t, rtol=1e-9, atol=step * 1e-6):
                    bad.append(f"{where}: label {text!r} for tick {t!r}")
        report(self, "axis", bad, len(rows), ", round steps, ticks cover the data, labels read back")

    def test_bounds(self):
        rows = [c for c in CASES if c["fn"] == "bounds"]
        bad = []
        for c in rows:
            xs = np.concatenate([np.atleast_1d(value(x)) for x, _ in c["in"]])
            ys = np.concatenate([np.atleast_1d(value(y)) for _, y in c["in"]])
            ok = np.isfinite(xs) & np.isfinite(ys)
            want = None if not ok.any() else {"x": [xs[ok].min(), xs[ok].max()], "y": [ys[ok].min(), ys[ok].max()]}
            got = c["out"]
            same = (want is None and got is None) or (
                want is not None and got is not None
                and all(np.float64(float(g)) == w for k in "xy" for g, w in zip(got[k], want[k])))
            if not same:
                bad.append(f"bounds({c['in']}): js {got}, numpy {want}")
        report(self, "bounds", bad, len(rows))


if __name__ == "__main__":
    unittest.main()
