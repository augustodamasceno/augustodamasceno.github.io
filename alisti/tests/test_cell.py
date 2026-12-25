#!/usr/bin/env python3
"""
  Alisti Cell Tests

  Copyright (c) 2026, Augusto Damasceno.
  All rights reserved.

  SPDX-License-Identifier: BSD-2-Clause
"""

__author__ = "Augusto Damasceno"
__version__ = "0.1"
__copyright__ = "Copyright (c) 2026, Augusto Damasceno."
__license__ = "BSD-2-Clause"

# Checks alisti/src/cell.js, and cell arrays and structs in engine.js, text.js and matrix.js, from cell.json.
#
# The reference (oracle.py) keeps a cell array as a NumPy object array and a struct array as an object array of dicts.
# Each session runs its lines in one workspace: every line must give the same value, bit for bit, or an error with the
# same code, and the variables at the end must be the same. The code that save writes must give each variable back.

import unittest

import numpy as np

import oracle
from common import Cell, Struct, load, report, value, vulps
from test_engine import check, expected

CASES = load("cell")


def has_nan(x):
    """A NaN has no sign in the code save writes, and a NaN of other bits is the same value."""
    if isinstance(x, Cell):
        return any(has_nan(y) for y in x.v.flat)
    if isinstance(x, Struct):
        return any(has_nan(y) for rec in x.v.flat for y in rec.values())
    return isinstance(x, np.ndarray) and x.dtype.kind in "fc" and bool(np.isnan(x).any())


class CellTests(unittest.TestCase):
    def test_sessions(self):
        rows = [c for c in CASES if c["fn"] == "session"]
        bad, lines, errors = [], 0, 0
        for c in rows:
            names = {}
            for k, (text, js) in enumerate(zip(c["in"], c["out"]["outs"])):
                lines += 1
                node = oracle.tree(oracle.command(text))
                want = expected(node, names)
                errors += want[0] != "value"
                why = check(text, js, want, node)
                if why:
                    bad.append(f"session {c['in'][:k]}, line {text!r}: {why}")
                    break
            else:
                got = {n: value(v) for n, v in c["out"]["vars"]}
                names = {n: v for n, v in names.items() if not n.startswith("#")}
                if set(got) != set(names) or any(vulps(got[n], names[n]) for n in names):
                    bad.append(f"session {c['in']}: variables {c['out']['vars']}, numpy {names}")
        report(self, "cell sessions", bad, lines, f" in {len(rows)} sessions, {errors} of them errors in both")

    def test_limits(self):
        """The limits of values and of levels stop the same line in both."""
        rows = [c for c in CASES if c["fn"] == "limit"]
        bad = []
        for c in rows:
            names = {}
            for text, js in zip(c["in"], c["out"]):
                want = expected(oracle.tree(text), names)
                got = js["error"] if isinstance(js, dict) else js
                if got != (want[1] if want[0] == "error" else "ok"):
                    bad.append(f"limit, line {text!r}: js {js}, numpy {want[:2]}")
                    break
        codes = {js["error"] for c in rows for js in c["out"] if isinstance(js, dict)}
        self.assertEqual(codes, {"deep", "big"})
        report(self, "cell limits", bad, sum(len(c["in"]) for c in rows))

    def test_back(self):
        """The code save writes, and a value sent to the worker, give the same value back."""
        for fn in ("source", "pack"):
            rows = [c for c in CASES if c["fn"] == fn]
            bad = []
            for c in rows:
                before, after = c["out"]["before"], c["out"]["after"]
                if before != after and (isinstance(after, dict) and "error" in after or not has_nan(value(before))
                                        or vulps(value(before), value(after))):
                    bad.append(f"{fn}({c['in']!r}): {before} came back as {after}")
            report(self, f"cell {fn}", bad, len(rows))


if __name__ == "__main__":
    unittest.main()
