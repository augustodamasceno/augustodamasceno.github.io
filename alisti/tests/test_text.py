#!/usr/bin/env python3
"""
  Alisti Text Tests

  Copyright (c) 2026, Augusto Damasceno.
  All rights reserved.

  SPDX-License-Identifier: BSD-2-Clause
"""

__author__ = "Augusto Damasceno"
__version__ = "0.1"
__copyright__ = "Copyright (c) 2026, Augusto Damasceno."
__license__ = "BSD-2-Clause"

# Checks alisti/src/text.js, case by case, from text.json.
#
# The reference is printf.py: Python's % operator with MATLAB's rules on top, and num2str.m for a number.

import unittest

import numpy as np

from common import dec, load, report
from printf import FormatError, Missing, StrNum, cnum2str, num2str, short, sprintf

CASES = load("text")


def decode_arg(a):
    if isinstance(a, dict) and "strings" in a:
        r, c, s = a["rows"], a["cols"], a["strings"]
        return ("strings", [s[i * c + j] for j in range(c) for i in range(r)])
    if isinstance(a, dict) and "char" in a:
        r, c, s = a["rows"], a["cols"], a["char"]
        cols = [s[i * c:(i + 1) * c] for i in range(r)]  # rows of the char array
        return ("text", "".join(cols[i][j] for j in range(c) for i in range(r)))  # down the columns
    if isinstance(a, dict):
        return [float(v) for v in np.array([float(t) for t in a["data"]]).reshape(a["rows"], a["cols"]).ravel(order="F")]
    return [float(dec(a))]


def reference(fmt, args):
    try:
        return sprintf(fmt, [decode_arg(a) for a in args])
    except FormatError as e:
        return {"error": "format", "text": str(e)}
    except StrNum as e:
        return {"error": "strnum", "text": str(e)}
    except Missing:
        return {"error": "missing", "text": ""}


class Text(unittest.TestCase):
    def check(self, fn, ref):
        rows = [c for c in CASES if c["fn"] == fn]
        self.assertTrue(rows)
        bad = [f"{fn}({c['in']!r}): js {c['out']!r}, python {ref(c['in'])!r}" for c in rows if c["out"] != ref(c["in"])]
        report(self, fn, bad, len(rows))

    def test_sprintf(self):
        self.check("sprintf", lambda a: reference(a[0], a[1]))

    def test_matlab_rules(self):
        self.check("sprintf_many", lambda a: reference(a[0], a[1]))

    def test_num2str(self):
        self.check("num2str", num2str)

    def test_cnum2str(self):
        self.check("cnum2str", lambda a: cnum2str(float(a[0]), float(a[1]), a[2]))

    def test_format_short(self):
        self.check("short", short)

    def test_strings(self):
        self.check("sprintf_str", lambda a: reference(a[0], a[1]))


if __name__ == "__main__":
    unittest.main()
