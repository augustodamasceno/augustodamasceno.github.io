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

# Checks alisti/src/engine.js against NumPy, case by case, from engine.json.
#
# Each line is read by Python's own parser and computed with NumPy doubles (oracle.py).
# The value must be the same double, bit for bit. Lines with sin, log and other functions without one right
# answer may differ by INEXACT_ULPS (see test_functions.py). Lines Python rejects must be syntax errors,
# and engine errors (unknown name, wrong number of values...) must have the same code as oracle.py.
# Sessions run several lines in one workspace and check every line and the variables at the end.

import unittest

import numpy as np

import oracle
from common import dec, load, report, ulps

CASES = load("engine")
INEXACT_ULPS = 2
SYNTAX = {"char", "unexpected", "end", "paren"}


def expected(node, names):
    """What engine.js must give for one line: ('value', name, x), ('error', code) or ('syntax',)."""
    if node is None:
        return ("syntax",)
    try:
        return ("value", *oracle.run(node, names))
    except oracle.EngineError as e:
        return ("error", e.code)


def check(text, js, want, node):
    """None when js is what the reference wants, or the reason."""
    if want[0] == "syntax":
        return None if isinstance(js, dict) and js.get("error") in SYNTAX else f"js {js!r}, Python rejects it"
    if want[0] == "error":
        return None if isinstance(js, dict) and js.get("error") == want[1] else f"js {js!r}, expected error {want[1]}"
    _, name, x = want
    if node[0] == "set":
        if not (isinstance(js, dict) and js.get("set") == name):
            return f"js {js!r}, expected {name} = {x!r}"
        js = js["value"]
    elif isinstance(js, dict):
        return f"js {js!r}, numpy {x!r}"
    limit = 0 if oracle.functions_in(node) <= oracle.EXACT else INEXACT_ULPS
    d = ulps(dec(js), x)
    return None if d <= limit else f"js {js}, numpy {x!r} ({d} ULP)"


class Engine(unittest.TestCase):
    def test_evaluate(self):
        rows = [c for c in CASES if c["fn"] == "evaluate"]
        bad, values = [], 0
        for c in rows:
            (text, ans), js = c["in"], c["out"]
            node = oracle.tree(text)
            want = expected(node, {} if ans is None else {"ans": dec(ans)})
            why = check(text, js, want, node)
            if why:
                bad.append(f"evaluate({text!r}, ans={ans}): {why}")
            values += want[0] == "value"
        report(self, "evaluate", bad, len(rows), f", {values} values as NumPy, the rest errors in both")

    def test_sessions(self):
        rows = [c for c in CASES if c["fn"] == "session"]
        bad, lines = [], 0
        for c in rows:
            names = {}
            for text, js in zip(c["in"], c["out"]["outs"]):
                lines += 1
                node = oracle.tree(text)
                why = check(text, js, expected(node, names), node)
                if why:
                    bad.append(f"session {c['in']}, line {text!r}: {why}")
                    break
            got = {n: dec(v) for n, v, _ in c["out"]["vars"]}
            if set(got) != set(names) or any(ulps(got[n], names[n]) for n in names):
                bad.append(f"session {c['in']}: variables {c['out']['vars']}, numpy {names}")
        report(self, "sessions", bad, lines, f" in {len(rows)} sessions, with the variables at the end")


if __name__ == "__main__":
    unittest.main()
