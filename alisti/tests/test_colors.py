#!/usr/bin/env python3
"""
  Alisti Color Tests

  Copyright (c) 2026, Augusto Damasceno.
  All rights reserved.

  SPDX-License-Identifier: BSD-2-Clause
"""

__author__ = "Augusto Damasceno"
__version__ = "0.1"
__copyright__ = "Copyright (c) 2026, Augusto Damasceno."
__license__ = "BSD-2-Clause"

# Checks the palettes of the Colors menu, in _data/alisti_colors.json, and what the engine does with each one, from
# colors.json.
#
# The color map and the colors that a script reads must match the same steps done in NumPy, bit for bit.
# The palettes are checked by what they must be, with NumPy alone:
# - WCAG 2 contrast: 7:1 for the text, 4.5:1 for every other color that writes text, on the page, on a panel and on a
#   menu, and 3:1 for the lines of a plot on its surface.
# - Color vision: the 3 lines of a plot are 8 or more apart, in OKLab times 100, for protanopia, deuteranopia and
#   tritanopia, simulated with the matrices of Machado, Oliveira and Fernandes (2009). A palette made for the menu also
#   keeps them 15 apart with no simulation. The site's own has 10.98 there: its first and third lines are purple and pink.
# - The color map: no channel turns back, so its lightness goes one way, and its first color has 2:1 contrast.
# - The first palette is the one of the site: site.css, app.css and figure.js have its colors.

import itertools
import json
import re
import unittest
from pathlib import Path

import numpy as np

from common import load, report, value

ROOT = Path(__file__).resolve().parents[2]
PALETTES = json.loads((ROOT / "_data" / "alisti_colors.json").read_text(encoding="utf-8"))
BY_ID = {p["id"]: p for p in PALETTES} | {"": PALETTES[0]}
CASES = load("colors")

# Linear RGB to linear RGB as seen with no L, M or S cones (Machado et al., severity 1).
VISION = {
    "protanopia": [[0.152286, 1.052583, -0.204868], [0.114503, 0.786281, 0.099216], [-0.003882, -0.048116, 1.051998]],
    "deuteranopia": [[0.367322, 0.860646, -0.227968], [0.280085, 0.672501, 0.047413], [-0.011820, 0.042940, 0.968881]],
    "tritanopia": [[1.255528, -0.076749, -0.178779], [-0.078411, 0.930809, 0.147602], [0.004733, 0.691367, 0.303900]],
}


def rgb(code):
    return np.array([int(code[k:k + 2], 16) for k in (1, 3, 5)], dtype=np.float64)


def linear(code):
    c = rgb(code) / 255
    return np.where(c <= 0.04045, c / 12.92, ((c + 0.055) / 1.055) ** 2.4)


def luminance(code):
    return np.array([0.2126, 0.7152, 0.0722]) @ linear(code)


def contrast(a, b):
    lo, hi = np.sort([luminance(a), luminance(b)])
    return (hi + 0.05) / (lo + 0.05)


def oklab(lin):
    """Ottosson's OKLab of a linear RGB color."""
    lms = np.cbrt(np.array([[0.4122214708, 0.5363325363, 0.0514459929], [0.2119034982, 0.6806995451, 0.1073969566], [0.0883024619, 0.2817188376, 0.6299787005]]) @ lin)
    return np.array([[0.2104542553, 0.7936177850, -0.0040720468], [1.9779984951, -2.4285922050, 0.4505937099], [0.0259040371, 0.7827717662, -0.8086757660]]) @ lms


def apart(a, b, sight=None):
    see = (lambda c: np.clip(np.array(VISION[sight]) @ linear(c), 0, 1)) if sight else linear
    return 100 * np.linalg.norm(oklab(see(a)) - oklab(see(b)))


def hue(code):
    _, a, b = oklab(linear(code))
    return np.degrees(np.arctan2(b, a)) % 360


def color_map(palette, m):
    """figure.colormap: linear in sRGB between the three anchors, each channel rounded, half up."""
    s = np.arange(m) / (m - 1) * 2 if m > 1 else np.zeros(1)
    part = np.minimum(1, np.floor(s)).astype(int)
    ends = np.array([rgb(c) for c in palette["map"]])
    a, b = ends[part], ends[part + 1]
    return np.floor(a + (b - a) * (s - part)[:, None] + 0.5)


def read(palette, name):
    """What the script name of colors.test.js reads."""
    series = np.array([rgb(c) for c in palette["series"]]) / 255
    of = {k: (rgb(c) / 255)[None, :] for k, c in palette["colors"].items()}
    return {
        "lines": lambda: series,
        "dashed": lambda: series[:1],
        "letters": lambda: np.eye(3)[::-1],  # MATLAB's own [r g b] of b, g and r, whatever the page draws
        "sides": lambda: series[:2],
        "title": lambda: of["text"],
        "cross": lambda: of["muted"],
        "mesh": lambda: of["surface"],
        "surf": lambda: of["page"],
        "contourf": lambda: of["page"],
        "colormap": lambda: color_map(palette, 256) / 255,
        "own": lambda: np.array([[k / 4, 1 - k / 4, 1] for k in range(5)]),
    }[name]()


class Colors(unittest.TestCase):
    def each(self, name, check):
        bad = [line for p in PALETTES for line in check(p)]
        report(self, name, bad, len(PALETTES))

    def test_map(self):
        rows, bad = [c for c in CASES if c["fn"] == "colormap"], []
        for c in rows:
            pid, m = c["in"]
            if not np.array_equal(np.array(c["out"], dtype=np.float64), color_map(BY_ID[pid], m)):
                bad.append(f"colormap({m}) of {pid or 'paint()'}: js {c['out'][:3]}")
        report(self, "colormap", bad, len(rows), ", bit for bit")

    def test_reads(self):
        rows, bad = [c for c in CASES if c["fn"] == "read"], []
        for c in rows:
            pid, name = c["in"]
            got, want = value(c["out"]), read(BY_ID[pid], name)
            if got.shape != want.shape or not np.array_equal(np.ascontiguousarray(got).view(np.int64), np.ascontiguousarray(want).view(np.int64)):
                bad.append(f"{name} with {pid or 'paint()'}: js {got[:3]!r}, want {want[:3]!r}")
        report(self, "read", bad, len(rows), ", bit for bit")

    def test_text(self):
        def check(p):
            c = p["colors"]
            grounds = ("page", "surface", "raised")
            pairs = [("text", g, 7) for g in grounds] + [(k, g, 4.5) for k in ("muted", "primary", "secondary", "accent", "warning") for g in grounds]
            pairs += [("primary_hover", "surface", 4.5), ("secondary_hover", "surface", 4.5), ("on_primary", "primary", 4.5), ("on_primary", "primary_hover", 4.5)]
            return [f"{p['id']}: {a} on {b} has {contrast(c[a], c[b]):.2f}:1, not {least}:1" for a, b, least in pairs if contrast(c[a], c[b]) < least]
        self.each("text contrast", check)

    def test_lines(self):
        def check(p):
            out = [f"{p['id']}: line {s} has {contrast(s, p['colors']['surface']):.2f}:1" for s in p["series"] if contrast(s, p["colors"]["surface"]) < 3]
            for a, b in itertools.combinations(p["series"], 2):
                out += [f"{p['id']}: {a} and {b} are {apart(a, b, v):.1f} apart with {v}" for v in VISION if apart(a, b, v) < 8]
                if apart(a, b) < (10 if p is PALETTES[0] else 15):
                    out.append(f"{p['id']}: {a} and {b} are {apart(a, b):.1f} apart")
            return out
        self.each("lines", check)

    def test_letters(self):
        """The letters b, g and r pick the blue or purple line, the green one, and the one left, each a line of its own."""
        def check(p):
            of = {k: p["series"][n - 1] for k, n in p["letters"].items()}
            ok = sorted(p["letters"].values()) == [1, 2, 3] and 220 <= hue(of["b"]) <= 310 and 120 <= hue(of["g"]) <= 175
            return [] if ok else [f"{p['id']}: letters {p['letters']}"]
        self.each("letters", check)

    def test_map_lightness(self):
        def check(p):
            ends = np.array([rgb(c) for c in p["map"]])
            step = np.diff(ends, axis=0) * (1 if p["mode"] == "dark" else -1)
            light = np.array([oklab(linear("#" + "".join(f"{int(v):02x}" for v in row)))[0] for row in color_map(p, 256)])
            go = np.diff(light) * (1 if p["mode"] == "dark" else -1)
            out = [] if np.all(step >= 0) and np.all(go >= -1e-6) else [f"{p['id']}: the map turns back"]
            near = contrast(p["map"][0], p["colors"]["surface"])
            return out + ([] if near >= 2 else [f"{p['id']}: the map starts at {near:.2f}:1"])
        self.each("map lightness", check)

    def test_modes(self):
        def check(p):
            dark = luminance(p["colors"]["page"]) < luminance(p["colors"]["text"])
            return [] if (p["mode"] == "dark") == dark and p["mode"] in ("dark", "light") else [f"{p['id']}: mode {p['mode']}"]
        self.each("modes", check)
        self.assertEqual(len({p["id"] for p in PALETTES}), len(PALETTES))

    def test_site(self):
        """The first palette is the look of the site, so its colors are the ones that site.css, app.css and figure.js have."""
        first = PALETTES[0]
        css = (ROOT / "assets/css/site.css").read_text(encoding="utf-8")
        app = (ROOT / "assets/css/pages/app.css").read_text(encoding="utf-8")
        names = {"page": "bg", "raised": "surface-2", "border_strong": "border-strong", "border_hover": "border-hover", "muted": "text-muted", "primary": "purple",
                 "primary_hover": "purple-hover", "on_primary": "on-accent", "secondary": "pink", "secondary_hover": "pink-hover", "accent": "green"}
        for key, code in first["colors"].items():
            self.assertEqual(re.search(rf"--color-{names.get(key, key)}: (#[0-9a-f]+);", css).group(1), code, key)
        mine = app[app.index(".alisti {"):]
        self.assertEqual([re.search(rf"--chart-{k}: (#[0-9a-f]+);", mine).group(1) for k in (1, 2, 3)], first["series"])
        self.assertEqual({k: int(re.search(rf"--ink-{k}: var\(--chart-(\d)\);", mine).group(1)) for k in "bgr"}, first["letters"])
        site = re.search(r"const SITE = (.*);", (ROOT / "alisti/src/figure.js").read_text(encoding="utf-8")).group(1)
        want = [first["colors"][k] for k in ("text", "muted", "page", "surface")] + first["series"] + first["map"]
        self.assertEqual(re.findall(r"#[0-9a-f]{6}", site), want)

    def test_names(self):
        """Each palette has a name in both languages."""
        text = (ROOT / "_data/i18n.yml").read_text(encoding="utf-8")
        lists = re.findall(r"color_names: \{ (.*) \}", text)
        self.assertEqual(len(lists), 2)
        for one in lists:
            self.assertEqual([part.split(":")[0] for part in one.split(", ")], [p["id"] for p in PALETTES])


if __name__ == "__main__":
    unittest.main()
