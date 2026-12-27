#!/usr/bin/env python3
"""
  Alisti Strings Tests

  Copyright (c) 2026, Augusto Damasceno.
  All rights reserved.

  SPDX-License-Identifier: BSD-2-Clause
"""

__author__ = "Augusto Damasceno"
__version__ = "0.1"
__copyright__ = "Copyright (c) 2026, Augusto Damasceno."
__license__ = "BSD-2-Clause"

# Checks alisti/src/strings.js from strings.json.
#
# The reference (oracle.py string_call) uses Python's str methods and re. The examples of MATLAB's documentation are
# checked against the results its pages print. The text of mat2str(A, 17) must give A back, bit for bit, through the
# parser of oracle.py.

import unicodedata
import unittest

import numpy as np

import oracle
from common import load, report, value, vulps
from test_engine import check, expected

CASES = load("strings")

# What the pages of https://www.mathworks.com/help/matlab/ref/ print for the lines of the battery, in their order,
# as code.
MATLAB = [
    "'abc 2 def * ghi ** jkl ***'", "'abc 2 def * ghi *2 jkl **'", "[11 18 19 26 27 28]", "'Goodmorning'", "{'abcdejkl', 'fghimn'}",
    '["John Smith", "Mary Jones"]', "{'bacon', 'lettuce', 'and tomato'}", "{'bacon', 'lettuce', 'tomato'}", "'one + two = three'",
    "'Newton, Gauss, Euclid, Lagrange'", "logical([0 1; 0 0])", "logical([1 0 1; 1 0 0])", "logical([0 0; 1 1])", "logical([1 0; 0 0])",
    "logical([1 0; 0 1])", "true", "logical([0; 1; 1; 1; 0])", "true", "{[10 23]; [6 28]}", "logical([1 0 1])", "logical([1 0 1 0])", "true",
    "logical([1 1 0 0])", "logical([1 0 1 0])", "['  5   10   20'; '100  200  400']", "'3'", "'256'", "'[3.85 2.91;7.74 8.99]'",
    "'[3.14 2.72]'", "true", "true", "false", "true", "{'Trim leading whitespace'; 'Trim trailing whitespace'}", "'function_handle'", "false",
    "true",
]


def rows(fn):
    return [c for c in CASES if c["fn"] == fn]


class StringsTests(unittest.TestCase):
    def test_sessions(self):
        bad, lines, errors = [], 0, 0
        for c in rows("session"):
            names = {}
            for text, js in zip(c["in"], c["out"]):
                lines += 1
                node = oracle.tree(oracle.command(text))
                want = expected(node, names)
                errors += want[0] != "value"
                why = check(text, js, want, node)
                if why:
                    bad.append(f"{text!r}: {why}")
        report(self, "strings", bad, lines, f" in {len(rows('session'))} sessions, {errors} of them errors in both")

    def test_matlab(self):
        """The results that MATLAB's documentation prints."""
        cases = rows("matlab")
        self.assertEqual(len(cases), len(MATLAB))
        bad = []
        for c, code in zip(cases, MATLAB):
            _, _, want = expected(oracle.tree(code), {})
            for who, got in (("js", value(c["out"])), ("python", expected(oracle.tree(c["in"]), {})[2])):
                if vulps(got, want):
                    bad.append(f"{c['in']}: {who} {got!r}, MATLAB {code}")
        report(self, "strings in MATLAB's documentation", bad, len(cases))

    def test_letters(self):
        """upper and lower of each of the 65536 code units, and what strtrim takes away."""
        bad, newer = [], 0
        for c in rows("case"):
            f = oracle._upper if c["in"] == "upper" else oracle._lower
            want = {i: ord(f(chr(i))) for i in range(65536) if f(chr(i)) != chr(i)}
            got = dict(c["out"])
            for k in sorted(set(got) | set(want)):
                if got.get(k) == want.get(k):
                    continue
                # The browser may know a newer Unicode than Python: a pair with a letter Python has no name for yet.
                if k not in want and "Cn" in (unicodedata.category(chr(k)), unicodedata.category(chr(got[k]))):
                    newer += 1
                    continue
                bad.append(f"{c['in']}({k}): js {got.get(k, k)}, python {want.get(k, k)}")
        report(self, "upper and lower", bad, 2 * 65536,
               f", {newer} of them letters newer than Unicode {unicodedata.unidata_version} of Python")
        got = rows("trim")[0]["out"]
        self.assertEqual(got, sorted(map(ord, oracle.TRIM)))

    def test_mat2str(self):
        bad, cases = [], rows("mat2str")
        for c, d in zip(cases, rows("digits")):
            v = value(c["in"])
            for text, digits in zip(c["out"], (15, 17, d["out"])):
                want = oracle.mat2str_ref(v, digits)
                if text != want:
                    bad.append(f"mat2str({v!r}, {digits}): js {text}, python {want}")
            back = expected(oracle.tree(c["out"][1]), {})
            # mat2str writes a zero as 0 whatever its sign, as MATLAB, so a zero comes back positive.
            if not oracle.is_char(v) and not oracle.is_str(v) and not oracle.is_logical(v) and np.size(v):
                v = v + 0.0 if not np.iscomplexobj(v) else (np.real(v) + 0.0) + 1j * (np.imag(v) + 0.0) if np.any(np.imag(v) != 0) else np.real(v) + 0.0
            # An empty logical array is written as zeros(m,n), as MATLAB writes it, so it comes back as doubles.
            same = np.shape(back[2]) == np.shape(v) if back[0] == "value" and np.size(v) == 0 else back[0] == "value" and not vulps(back[2], v)
            if not same:
                bad.append(f"mat2str({v!r}, 17) = {c['out'][1]} came back as {back}")
        report(self, "mat2str", bad, 3 * len(cases), ", and the text with 17 digits gives each value back")


if __name__ == "__main__":
    unittest.main()
