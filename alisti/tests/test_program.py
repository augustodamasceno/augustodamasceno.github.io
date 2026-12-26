#!/usr/bin/env python3
"""
  Alisti Program Tests

  Copyright (c) 2026, Augusto Damasceno.
  All rights reserved.

  SPDX-License-Identifier: BSD-2-Clause
"""

__author__ = "Augusto Damasceno"
__version__ = "0.1"
__copyright__ = "Copyright (c) 2026, Augusto Damasceno."
__license__ = "BSD-2-Clause"

# Checks alisti/src/program.js against NumPy, script by script, from program.json.
#
# Each script runs again in oracle.run_program, with its own parser for blocks and functions and NumPy for every
# value. The same statements must run, in the same order, each with the result test_engine.check wants; the same
# error must stop the script on the same line; and the variables at the end must be the same, bit for bit. A script that
# calls gamma, erf or another function of special.js is checked against the exact value, so its variables may differ from
# it by the ULPs test_engine.py allows.

import sys
import unittest
from pathlib import Path

import numpy as np

try:
    from scipy.signal import find_peaks
except ImportError:
    find_peaks = None

import oracle
from common import load, report, unfold, value, vulps
from test_engine import DISTRIBUTION_ULPS, INEXACT_ULPS, SYNTAX, check

CASES = [{**c, "out": unfold(c["out"])} for c in load("program")]
sys.setrecursionlimit(20000)  # 100 calls of a script, each many calls deep in oracle.py
EXAMPLES = Path(__file__).resolve().parent.parent / "examples"
SPECIAL = {"gamma", "gammaln", "beta", "erf", "erfc", "erfinv"}


def compare(source, js):
    """Runs source in oracle.run_program and compares it with what the JS battery recorded: the same statements,
    each with the result test_engine.check wants, the same error on the same line, and the same variables at the
    end. Returns (why they differ or None, statements compared)."""
    statements = 0
    log, err, names = oracle.run_program(source)
    # After a distribution, whose reference is the exact value, every number may be a little apart.
    slack = DISTRIBUTION_ULPS if any(node and oracle.functions_in(node) & oracle.DISTRIBUTIONS for _, node, _ in log) else 0
    why = None
    if len(js["log"]) != len(log):
        why = f"{len(js['log'])} statements ran, numpy {len(log)}: js {js['log']}, numpy {[t for t, _, _ in log]}"
    else:
        for entry, (ref, node, want) in zip(js["log"], log):
            if isinstance(entry, int):  # a quiet statement past its first runs (harness.js QUIET_RUNS): no value kept
                if js["log"][entry][0].strip() != ref.strip():
                    why = f"statement {js['log'][entry][0]!r} ran, numpy {ref!r}"
                    break
                continue
            text, out = entry
            statements += 1
            w = check(text, out, want, node, slack)
            if w:
                why = f"statement {text!r}: {w}"
                break
    if why is None:
        got = js["error"]
        if err is None and got is not None:
            why = f"js error {got}, numpy ran to the end"
        elif err is not None and got is None:
            why = f"js ran to the end, numpy error {err}"
        elif err is not None and (got["line"] != err[1] or (got["error"] not in SYNTAX if err[0] == "syntax"
                                                      else got["error"] != err[0])):
            why = f"js error {got}, numpy error {err}"
    if why is None:
        want = {n: v for n, v in names.items() if not n.startswith("#")}
        got = dict(js["vars"])
        limit = slack or INEXACT_ULPS if slack or any(node and oracle.functions_in(node) & SPECIAL for _, node, _ in log) else 0
        if set(got) != set(want):
            why = f"variables {sorted(got)}, numpy {sorted(want)}"
        for n, v in want.items():
            if why is None and (got[n] != {"fn": v.text} if isinstance(v, oracle.Fn) else vulps(value(got[n]), v) > limit):
                why = f"{n} = {got[n]}, numpy {v!r}"
    return why, statements


class Program(unittest.TestCase):
    def test_programs(self):
        """Scripts with if, for, while, functions and handles: the same statements run, each gives what the reference
        gives, the same error stops it on the same line, and the variables at the end are the same."""
        rows = [c for c in CASES if c["fn"] == "program"]
        bad, statements = [], 0
        for c in rows:
            source = c["in"]
            why, n = compare(source, c["out"])
            statements += n
            if why:
                bad.append(f"program {source!r}: {why}")
        report(self, "programs", bad, len(rows), f", {statements} statements as NumPy")

    def test_stack(self):
        """Calls that use up the stack of the browser give the error stack or recursion, on a line of the function, and the
        variables from before stay. At 60 levels there may be room, and then the result is right."""
        rows, bad, seen = [c for c in CASES if c["fn"] == "stack"], [], 0
        for c in rows:
            n, source = c["in"]
            error, names = c["out"]["error"], dict(c["out"]["vars"])
            if error is None:
                ok = n < 100 and names == {"z": "5", "x": str(n)}
            else:
                ok = error["error"] in ("stack", "recursion") and 4 <= error["line"] <= source.count("\n") + 1 and names == {"z": "5"}
                seen += error["error"] == "stack"
            if not ok or (n == 300 and error is None):
                bad.append(f"{n}: {c['out']}")
        self.assertTrue(seen, "no case reached the end of the stack")
        report(self, "stack", bad, len(rows), f", {seen} ended the stack")

    def test_nesting(self):
        """A line with ( ), [ ] or { }, calls or handles some hundreds deep gives the error nesting on its line, and nothing
        runs. A hundred levels run."""
        rows, bad = [c for c in CASES if c["fn"] == "nesting"], []
        for c in rows:
            name = c["in"][0]
            error, names = c["out"]["error"], dict(c["out"]["vars"])
            if name == "fine":
                ok = error is None and names == {"z": "5", "x": "1"}
            else:
                ok = error is not None and error["error"] == "nesting" and error["line"] == 2 and not names
            if not ok:
                bad.append(f"{name}: {c['out']}")
        self.assertEqual(len(rows), 6)
        report(self, "nesting", bad, len(rows))

    def test_places(self):
        """An error on a later line of a statement points to its own line and column, from 0."""
        programs = {c["in"]: c["out"]["error"] for c in CASES if c["fn"] == "program"}
        want = {"x = 1;\ny = [1 2\n     3 zz];": [3, 7], "x = 1;\ny = [1 2\n     3 $];": [3, 7], "x = 1\ny = x + ...\n": [3, 0]}
        for source, at in want.items():
            self.assertEqual(programs[source].get("at"), at, source)
        bad = []
        for source, e in programs.items():
            if e and "at" in e:
                lines, (line, col) = source.split("\n"), e["at"]
                if not (e["line"] < line <= len(lines) and 0 <= col <= len(lines[line - 1]) + 1):
                    bad.append(f"{source!r}: {e}")
        report(self, "places", bad, sum("at" in e for e in programs.values() if e))

    def test_examples(self):
        """Each script in alisti/examples/ and its area folders runs to its end with no error and draws a plot. Its values are checked by
        test_programs, as every program."""
        files = sorted(EXAMPLES.rglob("*.alt"))
        self.assertTrue(files, "alisti/examples/ has no .alt script")
        programs = {c["in"]: c["out"] for c in CASES if c["fn"] == "program"}
        for path in files:
            out = programs.get(path.read_text(encoding="utf-8"))
            self.assertIsNotNone(out, f"{path.name} is not in engine.json. Run run_js.py.")
            self.assertIsNone(out["error"], f"{path.name} stops with {out['error']}")
            draws = [e[1] for e in out["log"] if isinstance(e, list) and isinstance(e[1], dict) and {"draw", "parts"} & set(e[1].get("out", e[1]))]
            self.assertTrue(draws, f"{path.name} must draw a plot")

    @unittest.skipIf(find_peaks is None, "SciPy is not installed")
    def test_xrd_peaks(self):
        """The peaks of examples/materials/xrd.alt are those of scipy.signal.find_peaks on the same counts."""
        source = (EXAMPLES / "materials" / "xrd.alt").read_text(encoding="utf-8")
        names = next(dict(c["out"]["vars"]) for c in CASES if c["fn"] == "program" and c["in"] == source)
        y = value(names["y"]).ravel()
        want, _ = find_peaks(y, distance=700, height=int(1.1 * np.mean(y)))
        want = [i + 1 for i in want if 10 + 0.02 * i > 20]
        self.assertEqual([int(i) for i in value(names["peaks"]).ravel()], want)


if __name__ == "__main__":
    unittest.main()
