#!/usr/bin/env python3
"""
  Alisti Engine Tests

  Copyright (c) 2026, Augusto Damasceno.
  All rights reserved.

  SPDX-License-Identifier: BSD-2-Clause
"""

__author__ = "Augusto Damasceno"
__version__ = "0.1"
__copyright__ = "Copyright (c) 2026, Augusto Damasceno."
__license__ = "BSD-2-Clause"

# Checks Alisti against MATLAB itself where the rule of a function is MATLAB's own and NumPy has another one, such as
# mod(0.3, 0.1), which is 0 in MATLAB. matlab_values.json holds expressions that were typed in MATLAB R2026b, each
# with its group and the text of mat2str(r, 17), which names every double exactly. values.test.js runs the same
# expressions in Alisti. Every value must be the same double, in the same shape. mat2str prints a zero as 0 whatever
# its sign, so the sign of a zero is checked in the cases that start with 1./, where it shows as Inf or -Inf.
# The groups of NEAR go through an exponential, so they may differ by that many ULPs: they check which rule MATLAB
# took, and the other rule gives values that are far from these. A group whose name ends with ROUNDING holds results of long
# computations, such as the Schur form. Each value there is within APART of the largest value MATLAB gave, in the same places.

import json
import math
import re
import unittest
from pathlib import Path

import numpy as np

from common import Cell, Typed, load, report, value

CASES = load("values")
FILE = json.loads((Path(__file__).parent / "matlab_values.json").read_text(encoding="utf-8"))
MATLAB = FILE["cases"]
WORDS = {"Inf": math.inf, "-Inf": -math.inf, "NaN": math.nan}
NEAR = {"lsim: hold or lines": 16}
ROUNDING = ", within rounding"
APART = {"double": 1e-12, "single": 1e-5}
# Lines where MATLAB does not give the value of the formula and Alisti does. For A = [1 b; 0 1], A^p is [1 p*b; 0 1].
# With a complex p MATLAB goes through eigenvectors, which this A has too few of. The value here is the exact one.
EXACT = {
    "r = [1 2; 0 1] ^ (1 + 2i);": [1, 2 + 4j, 0, 1],
    "r = [1 0; 2 1] ^ (1 + 2i);": [1, 0, 2 + 4j, 1],
}


def printed(text):
    """The rows of doubles of a text of mat2str(r, 17), or of zeros(m,n)."""
    if text.startswith("zeros("):
        m, n = (int(x) for x in text[len("zeros("):-1].split(","))
        return np.zeros((m, n))
    if text == "[]":
        return np.zeros((0, 0))
    rows = [[WORDS[w] if w in WORDS else float(w) for w in row.split()] for row in text.strip("[]").split(";")]
    return np.array(rows, dtype=np.float64)


def as_json(v):
    """An item of a cell as jsonencode writes it: a text, a number, true or false, or a list of the numbers of a row."""
    v = np.asarray(v)
    if v.dtype.kind == "U":
        return "".join(v.reshape(-1).tolist())
    items = [x if isinstance(x, (bool, str)) else float(x) for x in v.reshape(-1).tolist()]
    return items[0] if len(items) == 1 else items


def in_class(kind, size, text):
    """What MATLAB printed for a value of this class and size, as a list, row by row. A cell came through jsonencode."""
    if 0 in size:
        return []
    if kind == "cell":
        return json.loads(text)
    if kind == "string":
        return text.split("|")
    if kind == "char":
        return [c for row in re.findall(r"'((?:[^']|'')*)'", text) for c in row.replace("''", "'")]
    text = re.sub(r"1i\*(Inf|NaN)", r"\1i", text)  # mat2str writes 0+NaNi as 0+1i*NaN
    number = r"[+-]?(?:Inf|NaN|[\d.]+(?:e[+-]?\d+)?)"
    items = [re.fullmatch(rf"({number})(?:([+-](?:Inf|NaN|[\d.]+(?:e[+-]?\d+)?))\*?i)?", w) or w for w in re.split("[ ;]", text.strip("[]"))]
    return [complex(w == "true") if isinstance(w, str) else complex(float(w[1]), float(w[2] or 0)) for w in items]


def with_class(v):
    """The class, the size and the values of a value of Alisti, row by row."""
    if isinstance(v, Cell):
        return "cell", v.v.shape, [as_json(x) for x in v.v.reshape(-1)]
    kind = v.kind if isinstance(v, Typed) else None
    v = np.atleast_2d(np.asarray(v.v if kind else v))
    kind = kind or {"O": "string", "U": "char", "b": "logical"}.get(v.dtype.kind, "double")
    return kind, v.shape, [x if kind in ("string", "char") else complex(x) for x in v.reshape(-1)]


def alike(x, y, room=0.0):
    if isinstance(x, complex) and isinstance(y, complex):
        return all(a == b or (math.isnan(a) and math.isnan(b)) or (math.isfinite(b) and abs(a - b) <= room)
                   for a, b in ((x.real, y.real), (x.imag, y.imag)))
    return x == y


def same(got, want, signs, ulps=0):
    if got.shape != want.shape:
        return False
    for g, w in zip(got.reshape(-1), want.reshape(-1), strict=True):
        if math.isnan(w):
            if not math.isnan(g):
                return False
        elif ulps and math.isfinite(w):
            if not abs(g - w) <= ulps * float(np.spacing(abs(w))):
                return False
        elif g != w or (signs and math.copysign(1, g) != math.copysign(1, w)):
            return False
    return True


class Values(unittest.TestCase):
    def test_values(self):
        cases = [c for c in CASES if c["fn"] == "value"]
        self.assertEqual([c["in"] for c in cases], [m[1] for m in MATLAB], "values.test.js and matlab_values.json must list the same expressions in the same order")
        bad, total = {}, {}
        for c, (group, source, text) in zip(cases, MATLAB, strict=True):
            total[group] = total.get(group, 0) + 1
            bad.setdefault(group, [])
            if c["out"]["error"]:
                bad[group].append(f"{source}: error {c['out']['error']}, MATLAB {text}")
                continue
            got = np.atleast_2d(np.asarray(value(dict(c["out"]["vars"])["r"]), dtype=np.float64))
            if not same(got, printed(text), source.startswith("1./"), NEAR.get(group, 0)):
                bad[group].append(f"{source}: {got.tolist()}, MATLAB {text}")
        for group in total:
            with self.subTest(group):
                report(self, group + " as MATLAB R2026b", bad[group], total[group])

    def test_classes(self):
        """The second list: the class and the size of r too, which mat2str(r, 17) alone does not tell."""
        cases = [c for c in CASES if c["fn"] == "class"]
        self.assertEqual([c["in"] for c in cases], [m[1] for m in FILE["classes"]], "values.test.js and matlab_values.json must list the same sources in the same order")
        bad, total = {}, {}
        for c, (group, source, kind, size, text) in zip(cases, FILE["classes"], strict=True):
            total[group] = total.get(group, 0) + 1
            bad.setdefault(group, [])
            size = tuple(int(x) for x in size.split())
            if c["out"]["error"]:
                bad[group].append(f"{source}: error {c['out']['error']}, MATLAB {kind} {text}")
                continue
            if kind == "matlab.lang.OnOffSwitchState":  # a value that is on or off is a logical one in the output of the battery
                kind, text = "logical", "true" if text.endswith(".on") else "false"
            got, want = with_class(value(dict(c["out"]["vars"])["r"])), in_class(kind, size, text)
            if source in EXACT:
                self.assertFalse(all(map(alike, map(complex, EXACT[source]), want)), f"{source}: MATLAB gives the exact value, so the line has no place in EXACT")
                want = [complex(x) for x in EXACT[source]]
            room = 0.0
            if group.endswith(ROUNDING):
                room = APART[kind] * max((abs(t) for x in want for t in (x.real, x.imag) if math.isfinite(t)), default=0.0)
            if got[:2] != (kind, size) or len(got[2]) != len(want) or not all(alike(x, y, room) for x, y in zip(got[2], want)):
                bad[group].append(f"{source}: {got}, MATLAB {kind} {size} {text}")
        for group in total:
            with self.subTest(group):
                report(self, "class, size and value, " + group + ", as MATLAB R2026b", bad[group], total[group])


if __name__ == "__main__":
    unittest.main()
