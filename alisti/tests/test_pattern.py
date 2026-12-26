#!/usr/bin/env python3
"""
  Alisti Text Patterns Tests

  Copyright (c) 2026, Augusto Damasceno.
  All rights reserved.

  SPDX-License-Identifier: BSD-2-Clause
"""

__author__ = "Augusto Damasceno"
__version__ = "0.1"
__copyright__ = "Copyright (c) 2026, Augusto Damasceno."
__license__ = "BSD-2-Clause"

# Checks alisti/src/pattern.js from pattern.json. Every line must give what pattern_ref.py gives with Python's re and str, or the
# same error. Then the numbers and texts that MATLAB's documentation prints.

import re
import unittest

import oracle
from common import Cell, load, report, vulps
from test_engine import check, expected
from test_solve import outputs

CASES = load("pattern")

# What MATLAB's documentation prints for the lines of the battery, in their order, as code. None: only what is said about them.
MATLAB = [
    "[5 17]", "{[1 9], [1 11], [1 2 3 4 5 6]}", "{'regexp', 'relax'}", "{'', ' sells sea ', 'lls by the sea', 're'}", "{'rew'}", "{'andrew'}", None,
    "'I ascend, they ascended, we are ascending.'", "'Baker, Norma Jean'", "'Put your $0.02 in.'", "'__abc'", None, "[78; 72; 64; 66; 49]", "[5.5; 4; 1]", '["10"; "apples"]',
    '["Mary" "Butler"; "Santiago" "Marquez"; "Diana" "Lee"]', '["Mary" "Santiago" "Diana"; "Butler" "Marquez" "Lee"]', '["Carlos Sada"; "Ella Olsen"; "Diana Lee"]', '" brown fox jumps"', "{'peppers'}", '"medium"',
    '["0129.02"; "0004.45"]', None, "99",
]


class Pattern(unittest.TestCase):
    def test_lines(self):
        """Each line gives what pattern_ref.py gives, or the same error."""
        bad, lines, errors = [], 0, {}
        for c in CASES:
            names = {}
            for text, js in zip(c["in"], c["out"]):
                lines += 1
                node = oracle.tree(oracle.command(text))
                want = expected(node, names)
                if want[0] != "value":
                    errors[want[-1]] = errors.get(want[-1], 0) + 1
                why = check(text, js, want, node)
                if why:
                    bad.append(f"{text!r}: {why[:400]}")
        report(self, "text patterns", bad, lines, f", {sum(errors.values())} of them errors in both, of {len(errors)} kinds")

    def test_direct(self):
        """The random expressions that mean the same in Python go to re as they are written, with no translation. As in MATLAB, a dot
        is any letter, a new line too. A backreference does not mean the same after a token that may repeat no times, or
        with an alternative: MATLAB gives such a token the empty text and counts the tokens from the start of each
        alternative (pattern_ref.py, checked against MATLAB by test_values.py). Those expressions are left out here."""
        bad, total, found = [], 0, 0
        for c in CASES:
            line, js = c["in"][0], c["out"][0]
            if c["fn"] != "random" or "error" in js or not line.endswith("'names')") or "\\<" in line or "\\>" in line or "$" in line:
                continue
            s, e = (expected(oracle.tree(oracle.command(t)), {})[-1] for t in re.match(r".*?regexp\((sprintf\('.*?'\)|'.*?'), (.*), 'match', 'tokens'", line).groups())
            s, e = oracle.text_of(s), oracle.text_of(e)
            if re.search(r"\\[1-9]", e) and re.search(r"\)(\?|\*|\{0)|\|", e):
                continue
            total += 1
            want = [m.group() for m in re.compile(e.replace("(?<n", "(?P<n"), re.DOTALL).finditer(s) if m.group()]
            got = outputs(js)["m"]
            got = [oracle.text_of(x) for x in got.v.reshape(-1)] if isinstance(got, Cell) else got
            found += len(want)
            if got != want:
                bad.append(f"{line}: {got}, re {want}")
        report(self, "matches from re itself", bad, total, f", {found} matches")

    def test_matlab(self):
        """The results that MATLAB's documentation prints."""
        case = next(c for c in CASES if c["fn"] == "docs")
        self.assertEqual(len(case["in"]), len(MATLAB))
        bad = []
        for text, js, want in zip(case["in"], case["out"], MATLAB):
            if want is None:
                continue
            got = list(outputs(js).values())[0]
            ref = expected(oracle.tree(oracle.command(want)), {})[-1]
            if vulps(got, ref) != 0:
                bad.append(f"{text}: {js}, MATLAB {want}")
        scan = outputs(case["out"][11])
        if (float(scan["val"]), float(scan["count"]), float(scan["next"])) != (3.14159, 1, 9) or not scan["errmsg"].size:
            bad.append(f"sscanf: {scan}")
        report(self, "MATLAB's documentation", bad, len(MATLAB) - MATLAB.count(None) + 1)


if __name__ == "__main__":
    unittest.main()
