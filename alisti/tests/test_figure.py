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
# A log axis must put its ticks at powers of ten (the double nearest 10^k), evenly in k, cover the data, and read back.
# lineSpec is checked against a second reading of MATLAB's rules, written here with a regular expression.
# histogram must give numpy.histogram's edges and counts, bit for bit, on the finite values.
# The color map, the color index of a value and the color limits must match the same steps done in NumPy, bit for
# bit. sind and cosd must be exact at multiples of 90 degrees and within ULPS of np.sin and np.cos elsewhere (the one
# transcendental step); viewMatrix must be MATLAB's viewmtx made from them, bit for bit.
# contourLines and contourFill (marching squares) must give the segments and polygons of the same steps done here in
# Python doubles, bit for bit.

import re
import unittest

import numpy as np

import oracle
from common import dec, load, report, value, vulps
from test_functions import ULPS

CASES = load("figure")
BIG = np.finfo(np.float64).max


def _corners(cols, i, j):
    return [i * cols + j, i * cols + j + 1, (i + 1) * cols + j + 1, (i + 1) * cols + j]


def _crossings(x, y, z, c, level):
    out = []
    for e in range(4):
        a, b = c[e], c[(e + 1) % 4]
        if (z[a] >= level) != (z[b] >= level):
            t = (level - z[a]) / (z[b] - z[a])
            out.append((e, x[a] + t * (x[b] - x[a]), y[a] + t * (y[b] - y[a])))
    return out


def _joined(z, c, level):
    return (((z[c[0]] + z[c[1]]) + z[c[2]]) + z[c[3]]) / 4 >= level


def contour_lines(x, y, z, rows, cols, level):
    """figure.js contourLines, the same steps."""
    out = []
    for i in range(rows - 1):
        for j in range(cols - 1):
            c = _corners(cols, i, j)
            if not all(np.isfinite(z[k]) for k in c):
                continue
            p = _crossings(x, y, z, c, level)
            if len(p) == 2:
                out += [p[0][1], p[0][2], p[1][1], p[1][2]]
            elif len(p) == 4:
                pairs = [(0, 1), (2, 3)] if _joined(z, c, level) == (z[c[0]] >= level) else [(3, 0), (1, 2)]
                for u, v in pairs:
                    out += [p[u][1], p[u][2], p[v][1], p[v][2]]
    return out


def _inside(x, y, z, c, level):
    p = _crossings(x, y, z, c, level)
    at = {q[0]: q for q in p}
    if len(p) == 4 and not _joined(z, c, level):
        out = []
        for k in range(4):
            if z[c[k]] < level:
                continue
            a, b = at[(k + 3) % 4], at[k]
            out.append([a[1], a[2], x[c[k]], y[c[k]], b[1], b[2]])
        return out
    poly = []
    for k in range(4):
        if z[c[k]] >= level:
            poly += [x[c[k]], y[c[k]]]
        if k in at:
            poly += [at[k][1], at[k][2]]
    return [poly]


def contour_fill(x, y, z, rows, cols, levels):
    """figure.js contourFill, the same steps."""
    out = []
    for i in range(rows - 1):
        for j in range(cols - 1):
            c = _corners(cols, i, j)
            if not all(np.isfinite(z[k]) for k in c):
                continue
            lo, hi = min(z[k] for k in c), max(z[k] for k in c)
            base = -1
            while base + 1 < len(levels) and levels[base + 1] <= lo:
                base += 1
            out.append([base, [v for k in c for v in (x[k], y[k])]])
            k = base + 1
            while k < len(levels) and levels[k] <= hi:
                out += [[k, poly] for poly in _inside(x, y, z, c, levels[k])]
                k += 1
    return out


class Figure(unittest.TestCase):
    def test_contours(self):
        """contourLines and contourFill against the same steps here, bit for bit."""
        bad, count = [], 0
        for c in CASES:
            if c["fn"] not in ("contourLines", "contourFill"):
                continue
            count += 1
            rows, cols = c["in"][0], c["in"][1]
            x, y, z, levels = ([float(dec(v)) for v in part] for part in c["in"][2:])
            if c["fn"] == "contourLines":
                want = [[float(v) for v in contour_lines(x, y, z, rows, cols, L)] for L in levels]
                got = [[float(dec(v)) for v in seg] for seg in c["out"]]
            else:
                want = [[b, [float(v) for v in p]] for b, p in contour_fill(x, y, z, rows, cols, levels)]
                got = [[b, [float(dec(v)) for v in p]] for b, p in c["out"]]
            same = lambda a, b: np.array_equal(np.array(a, dtype=float).view(np.int64), np.array(b, dtype=float).view(np.int64))  # noqa: E731
            if c["fn"] == "contourLines":
                ok = len(got) == len(want) and all(len(g) == len(w) and same(g, w) for g, w in zip(got, want))
            else:
                ok = len(got) == len(want) and all(g[0] == w[0] and len(g[1]) == len(w[1]) and same(g[1], w[1]) for g, w in zip(got, want))
            if not ok:
                bad.append(f"{c['fn']}{c['in'][:2]} levels {c['in'][5]}: js {c['out']!r}, python {want!r}")
        report(self, "contours", bad, count)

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

    def test_log_axis(self):
        rows = [c for c in CASES if c["fn"] == "logAxis"]
        bad = []
        for c in rows:
            lo, hi = (dec(v) for v in c["in"])
            o = c["out"]
            ticks = [dec(t) for t in o["ticks"]]
            where = f"logAxis({c['in'][0]}, {c['in'][1]})"
            ks = []
            for t, text in zip(ticks, o["labels"]):
                k = round(np.log10(t)) if t > 0 else None
                if k is None or t != float(f"1e{k}") or float(text) != t:
                    bad.append(f"{where}: tick {t!r} label {text!r} is not a power of ten")
                    break
                ks.append(k)
            else:
                steps = set(np.diff(ks))
                if len(ks) < 2 or len(ks) > 11 or len(steps) != 1 or min(steps) < 1:
                    bad.append(f"{where}: powers {ks} are not evenly spaced, 2 to 11 of them")
                ends = lo < 1e-323 or hi > 1e308  # no power of ten as a double past these
                if (not ends and (ticks[0] > lo or ticks[-1] < hi)) or dec(o["lo"]) > lo or dec(o["hi"]) < hi:
                    bad.append(f"{where}: ticks {o['ticks']} do not cover the data")
        report(self, "logAxis", bad, len(rows), ", powers of ten that cover the data")

    def test_line_spec(self):
        part = r"(--|-\.|-|:)|([o+*.xsd^v<>ph])|([rgbcmykw])"
        rows = [c for c in CASES if c["fn"] == "lineSpec"]
        bad = []
        for c in rows:
            text, want = c["in"], {"line": None, "marker": None, "color": None}
            pos, ok = 0, True
            while pos < len(text):
                m = re.compile(part).match(text, pos)
                key = m and ("line" if m[1] else "marker" if m[2] else "color")
                if not m or want[key] is not None:
                    ok = False
                    break
                want[key] = m[0]
                pos = m.end()
            if ok:
                want = {"line": want["line"] or ("none" if want["marker"] else "-"),
                        "marker": want["marker"] or "none", "color": want["color"]}
            if c["out"] != (want if ok else None):
                bad.append(f"lineSpec({text!r}): js {c['out']}, python {want if ok else None}")
        report(self, "lineSpec", bad, len(rows))

    def test_histogram(self):
        rows = [c for c in CASES if c["fn"] == "histogram"]
        bad = []
        for c in rows:
            v = np.array([float(x) for x in c["in"][0]], dtype=np.float64)
            v = v[np.isfinite(v)]
            n = c["in"][1]
            lo, hi = (v.min(), v.max()) if v.size else (0.0, 1.0)
            with np.errstate(over="ignore"):
                wide = not np.isfinite(hi - lo)
            want = None
            if not wide:
                try:
                    with np.errstate(all="ignore"):
                        counts, edges = np.histogram(v, bins=n)
                    want = {"edges": edges, "counts": counts.astype(np.float64)}
                except ValueError:  # Too many bins for data range: two edges are the same double.
                    pass
            got = c["out"]
            same = (want is None and got is None) or (
                want is not None and got is not None
                and all(np.array_equal(np.array([float(x) for x in got[k]]), want[k]) for k in ("edges", "counts")))
            if not same:
                bad.append(f"histogram({c['in']}): js {got}, numpy {want}")
        report(self, "histogram", bad, len(rows), ", edges and counts as numpy.histogram")

    def test_colormap(self):
        anchors = np.array([[0x55, 0x33, 0x96], [0xB0, 0x69, 0xFF], [0xF1, 0xE8, 0xFF]], dtype=np.float64)
        rows = [c for c in CASES if c["fn"] == "colormap"]
        bad = []
        for c in rows:
            m = c["in"]
            k = np.arange(m, dtype=np.float64)
            s = (k / (m - 1) if m > 1 else np.zeros(m)) * 2
            part = np.minimum(1, np.floor(s)).astype(int)
            u = (s - part)[:, None]
            want = np.floor(anchors[part] + (anchors[part + 1] - anchors[part]) * u + 0.5)
            got = np.array(c["out"], dtype=np.float64).reshape(-1, 3)
            if not np.array_equal(got, want):
                bad.append(f"colormap({m})")
        report(self, "colormap", bad, len(rows))
        # The map of 256 colors: lightness never falls from one color to the next (CIE L* of the sRGB color, from its
        # luminance Y). Two neighbors may be the same color, where every channel rounds to the same whole number.
        cmap = np.array(next(c["out"] for c in rows if c["in"] == 256), dtype=np.float64) / 255
        lin = np.where(cmap <= 0.04045, cmap / 12.92, ((cmap + 0.055) / 1.055) ** 2.4)
        y = lin @ np.array([0.2126, 0.7152, 0.0722])
        light = np.where(y > (6 / 29) ** 3, 116 * np.cbrt(y) - 16, y * (29 / 3) ** 3)
        self.assertTrue(np.all(np.diff(light) >= 0) and light[-1] > light[0], "the lightness of the map must grow")

    def test_color_index(self):
        rows = [c for c in CASES if c["fn"] == "colorIndex"]
        bad = []
        for c in rows:
            cv, lo, hi = (np.float64(dec(x)) for x in c["in"][:3])
            m = c["in"][3]
            if np.isnan(cv):
                want = -1
            elif not lo < hi:
                want = m // 2
            else:
                with np.errstate(all="ignore"):
                    k = np.floor((cv / 2 - lo / 2) / (hi / 2 - lo / 2) * m)
                want = int(min(max(k, 0), m - 1))
            if c["out"] != want:
                bad.append(f"colorIndex({c['in']}): js {c['out']}, numpy {want}")
        report(self, "colorIndex", bad, len(rows))

    def test_clim(self):
        rows = [c for c in CASES if c["fn"] == "climOf"]
        bad = []
        for c in rows:
            v = np.array([dec(x) for x in c["in"]], dtype=np.float64)
            v = v[np.isfinite(v)]
            got = c["out"]
            if not v.size:
                ok = got is None
            else:
                # The first of equal values is kept: -0 before 0 gives -0, as Math.min would not tell them apart.
                lo = v[np.argmin(v)]
                hi = v[np.argmax(v)]
                ok = got is not None and vulps(value(got[0]), lo) == 0 and vulps(value(got[1]), hi) == 0 \
                    and np.signbit(dec(got[0])) == np.signbit(lo) and np.signbit(dec(got[1])) == np.signbit(hi)
            if not ok:
                bad.append(f"climOf({c['in']}): js {got}, numpy {v.min() if v.size else None} {v.max() if v.size else None}")
        report(self, "climOf", bad, len(rows))

    def test_sind_cosd(self):
        rows = [c for c in CASES if c["fn"] == "sincosd"]
        bad, exact = [], 0
        for c in rows:
            d = np.float64(dec(c["in"]))
            r = np.fmod(np.fmod(d, 360) + 360, 360)
            if np.fmod(r, 90) == 0:
                q = int(r // 90)
                want, limit = (np.float64([0, 1, 0, -1][q]), np.float64([1, 0, -1, 0][q])), 0
            else:
                t = r * np.pi / 180
                want, limit = (np.sin(t), np.cos(t)), ULPS
            got = [np.float64(dec(x)) for x in c["out"]]
            d0 = max(vulps(g, w) for g, w in zip(got, want))
            exact += d0 == 0
            if d0 > limit:
                bad.append(f"sind/cosd({d}): js {got}, numpy {want} ({d0} ULP)")
        report(self, "sind and cosd", bad, len(rows), f", {exact} the same bits as np.sin and np.cos")

    def test_view_matrix(self):
        trig = {c["in"]: [np.float64(dec(x)) for x in c["out"]] for c in CASES if c["fn"] == "sincosd"}
        rows = [c for c in CASES if c["fn"] == "viewMatrix"]
        bad = []
        for c in rows:
            (sa, ca), (se, ce) = trig[c["in"][0]], trig[c["in"][1]]
            want = np.array([[ca, sa, 0], [-se * sa, se * ca, ce], [ce * sa, -ce * ca, se]], dtype=np.float64)
            got = np.array([[dec(x) for x in r] for r in c["out"]], dtype=np.float64)
            if not np.array_equal(got, want) or not np.array_equal(np.signbit(got), np.signbit(want)):
                bad.append(f"viewMatrix({c['in']}): js {got.tolist()}, numpy {want.tolist()}")
        report(self, "viewMatrix", bad, len(rows), ", MATLAB's viewmtx rows from sind and cosd")


    def test_maps(self):
        """gray, hot, jet and cool as the arrays built in oracle.py, and what MATLAB's documentation says of them."""
        rows = [c for c in CASES if c["fn"] == "maps"]
        bad = []
        for c in rows:
            name, m = c["in"]
            got = np.array([[dec(x) for x in r] for r in c["out"]], dtype=np.float64).reshape(-1, 3)
            if not np.array_equal(got, oracle.MAPS[name](m)):
                bad.append(f"{name}({m}): {got.tolist()}")
        self.assertEqual(oracle.MAPS["hot"](8)[0].tolist(), [1 / 3, 0, 0])
        # jet(8): from the middle of the ramp of blue to the middle of the ramp of red.
        self.assertEqual(oracle.MAPS["jet"](8).tolist(), [[0, 0, 1], [0, 0.5, 1], [0, 1, 1], [0.5, 1, 0.5], [1, 1, 0], [1, 0.5, 0], [1, 0, 0], [0.5, 0, 0]])
        whole = [c for c in CASES if c["fn"] == "channel"]
        bad += [f"channel({c['in']}) = {c['out']}" for c in whole if c["out"] != int(np.floor(dec(c["in"]) * 255 + 0.5))]
        report(self, "maps", bad, len(rows) + len(whole))

    def test_shade(self):
        rows = [c for c in CASES if c["fn"] == "shade"]
        bad = []
        for c in rows:
            (a, b, cc, d), n = [np.float64(dec(x)) for x in c["in"][0]], c["in"][1]
            t = (np.arange(n) + 0.5) / n
            u, v = np.meshgrid(t, t)
            want = (a * (1 - u) + b * u) * (1 - v) + (d * (1 - u) + cc * u) * v
            if not np.array_equal(np.atleast_1d(value(c["out"])).reshape(-1), want.reshape(-1)):
                bad.append(f"shade({c['in']})")
        report(self, "shade", bad, len(rows))

    def test_polar(self):
        rows = [c for c in CASES if c["fn"] == "polar"]
        bad = []
        for c in rows:
            t, r = (np.float64(dec(x)) for x in c["in"])
            if max(vulps(np.float64(dec(g)), w) for g, w in zip(c["out"], (r * np.cos(t), r * np.sin(t)))) > ULPS + 1:
                bad.append(f"polar({c['in']}) = {c['out']}")
        report(self, "polar", bad, len(rows))


if __name__ == "__main__":
    unittest.main()
