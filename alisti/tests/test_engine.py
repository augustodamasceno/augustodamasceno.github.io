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
# Each line is read by the reference parser and computed with NumPy doubles and 2-D arrays (oracle.py).
# The value must be the same double, or the same matrix, bit for bit. plot(...) must give the same lines. Lines with
# sin, log, randn and other functions without one right answer may differ by INEXACT_ULPS (see test_functions.py).
# A matrix product follows Dot2 in both (test_matrix.py checks it against the exact value). Lines the reference
# rejects must be syntax errors,
# and engine errors (unknown name, wrong number of values...) must have the same code as oracle.py.
# Sessions run several lines in one workspace and check every line and the variables at the end.

import unittest
from pathlib import Path

import numpy as np

import oracle
from common import dec, load, report, value, vulps

CASES = load("engine")
EXAMPLES = Path(__file__).resolve().parent.parent / "examples"
INEXACT_ULPS = 2
SYNTAX = {"char", "unexpected", "end", "paren", "bracket"}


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
    if isinstance(js, dict) and "error" in js:
        return f"js {js!r}, numpy {want!r}"
    _, name, x = want
    if node[0] == "quiet":
        if not (isinstance(js, dict) and js.get("quiet") is True):
            return f"js {js!r}, the line ends with ; so the result must be quiet"
        js, node = js["out"], node[1]
    elif isinstance(js, dict) and "quiet" in js:
        return f"js {js!r} is quiet, but the line has no ;"
    limit = 0 if oracle.functions_in(node) <= oracle.EXACT else INEXACT_ULPS
    if name == "rng":
        return None if js == {"none": True} else f"js {js!r}, rng gives no value"
    if name == "multi":
        got = js.get("outputs") if isinstance(js, dict) else None
        if got is None or [n for n, _ in got] != [n for n, _ in x]:
            return f"js {js!r}, numpy {x!r}"
        for (_, v), (_, want) in zip(got, x):
            if vulps(value(v), want) > limit:
                return f"js {js!r}, numpy {x!r}"
        return None
    if name == "plot":
        lines = js.get("plot") if isinstance(js, dict) else None
        if lines is None or len(lines) != len(x):
            return f"js {js!r}, numpy {len(x)} lines"
        for got, (px, py) in zip(lines, x):
            if vulps(value(got["x"]), px) or vulps(value(got["y"]), py) > limit:
                return f"js {js!r}, numpy {x!r}"
        return None
    if node[0] in ("set", "setindex"):
        if not (isinstance(js, dict) and js.get("set") == name):
            return f"js {js!r}, expected {name} = {x!r}"
        js = js["value"]
    elif isinstance(js, dict) and "data" not in js:
        return f"js {js!r}, numpy {x!r}"
    d = vulps(value(js), x)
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

    def test_examples(self):
        """Each script in alisti/examples/ runs with no error and ends with a plot. Its values are checked by
        test_sessions, as every session."""
        files = sorted(EXAMPLES.glob("*.alt"))
        self.assertTrue(files, "alisti/examples/ has no .alt script")
        sessions = {tuple(c["in"]): c["out"]["outs"] for c in CASES if c["fn"] == "session"}
        for path in files:
            lines = tuple(l for l in path.read_text(encoding="utf-8").splitlines() if l.split("%", 1)[0].strip())
            outs = sessions.get(lines)
            self.assertIsNotNone(outs, f"{path.name} is not in engine.json. Run run_js.py.")
            errors = [(l, o) for l, o in zip(lines, outs) if isinstance(o, dict) and "error" in o]
            self.assertFalse(errors, f"{path.name} has errors: {errors}")
            last = outs[-1].get("out", outs[-1]) if isinstance(outs[-1], dict) else None
            self.assertTrue(isinstance(last, dict) and "plot" in last, f"{path.name} must end with a plot")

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
            got = {n: value(v) for n, v, _ in c["out"]["vars"]}
            names = {n: v for n, v in names.items() if n != oracle.RNG}
            if set(got) != set(names) or any(vulps(got[n], names[n]) for n in names):
                bad.append(f"session {c['in']}: variables {c['out']['vars']}, numpy {names}")
        report(self, "sessions", bad, lines, f" in {len(rows)} sessions, with the variables at the end")


if __name__ == "__main__":
    unittest.main()
