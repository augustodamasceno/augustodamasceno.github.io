#!/usr/bin/env python3
"""
  Alisti Language Tests

  Copyright (c) 2026, Augusto Damasceno.
  All rights reserved.

  SPDX-License-Identifier: BSD-2-Clause
"""

__author__ = "Augusto Damasceno"
__version__ = "0.1"
__copyright__ = "Copyright (c) 2026, Augusto Damasceno."
__license__ = "BSD-2-Clause"

# Checks alisti/src/language.js, and try, catch, varargin and varargout of program.js, from language.json.
#
# 1. Every line of the command line gives what the reference gives (oracle.py with language_ref.py), or the same error, and an
#    error of the script has the same text and identifier.
# 2. Every script runs the same statements, stops at the same line with the same error, and leaves the same variables. 400 of them
#    are random blocks inside blocks.
# 3. save writes an error as text that gives the same error back.

import unittest

import oracle
from common import load, report, value, vulps
from test_engine import check, expected
from test_program import compare

CASES = load("language")


def oracle_same(a, b):
    return vulps(a, b) == 0


class Language(unittest.TestCase):
    def test_lines(self):
        bad, lines, errors = [], 0, 0
        for c in (c for c in CASES if c["fn"] == "session"):
            names = {}
            for text, js in zip(c["in"], c["out"], strict=True):
                lines += 1
                node = oracle.tree(oracle.command(text))
                want = expected(node, names)
                errors += want[0] != "value"
                why = check(text, js, want, node)
                if why:
                    bad.append(f"{text}: {why[:300]}")
        report(self, "lines", bad, lines, f", {errors} of them errors in both")

    def test_programs(self):
        rows, bad, statements = [c for c in CASES if c["fn"] == "program"], [], 0
        for c in rows:
            why, n = compare(c["in"], c["out"])
            statements += n
            if why:
                bad.append(f"{c['in'][:300]!r}: {why[:500]}")
        report(self, "programs", bad, len(rows), f", {statements} statements")


    def test_saved(self):
        rows, bad = [c for c in CASES if c["fn"] == "saved"], []
        for c in rows:
            want = oracle.run(oracle.tree(f"x = {c['in']}"), {})[1]
            again = oracle.run(oracle.tree(f"x = {c['out']['text']}"), {})[1]
            for got in (value(c["out"]["value"]), value(c["out"]["back"]), again):
                if not oracle_same(got, want):
                    bad.append(f"{c['in']}: {c['out']['text']}")
        report(self, "saved", bad, len(rows))


if __name__ == "__main__":
    unittest.main()
