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

import numpy as np

import oracle
from common import dec, load, report, value, vulps

CASES = load("engine")
INEXACT_ULPS = 2
DISTRIBUTION_ULPS = 256  # normpdf, tcdf and the like, against the exact value. test_stats.py has the tight bounds.
SYNTAX = {"char", "unexpected", "end", "paren", "bracket", "brace", "quote"}


def expected(node, names):
    """What engine.js must give for one line: ('value', name, x), ('error', code) or ('syntax',)."""
    if node is None:
        return ("syntax",)
    try:
        return ("value", *oracle.run(node, names))
    except oracle.EngineError as e:
        return ("error", e.code)


def near(got, want):
    """True when two arrays of numbers are the same but for a tiny part of the largest value, with NaN and Inf in the same places."""
    a, b = (np.atleast_1d(np.asarray(v)) for v in (got, want))
    if a.shape != b.shape or "O" in (a.dtype.kind, b.dtype.kind) or not (np.isnan(a) == np.isnan(b)).all() or not (np.isinf(a) == np.isinf(b)).all():
        return False
    fine = np.isfinite(b)
    return bool((a[np.isinf(b)] == b[np.isinf(b)]).all()) and bool(np.max(np.abs(a[fine] - b[fine]), initial=0) <= 1e-12 * np.max(np.abs(b[fine]), initial=1))


def check(text, js, want, node, slack=0):
    """None when js is what the reference wants, or the reason. slack: ULPs that a value may differ by, whatever the line has."""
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
    used = oracle.functions_in(node)
    limit = max(slack, 0 if used <= oracle.EXACT else DISTRIBUTION_ULPS if used & oracle.DISTRIBUTIONS else INEXACT_ULPS)
    loose = used & oracle.ANGLES and all(isinstance(v, (float, np.ndarray)) for _, v in x) if name == "multi" else used & oracle.ANGLES
    if name == "#parts":  # a name that no variable has
        got = js.get("parts") if isinstance(js, dict) else None
        if got is None or len(got) != len(x):
            return f"js {js!r}, numpy {x!r}"
        return next((why for g, w in zip(got, x) if (why := check(text, g, ("value", *w), node, slack))), None)
    if name == "rng":
        return None if js == {"none": True} else f"js {js!r}, rng gives no value"
    if name == "print":
        units = lambda s: s.encode("utf-16-le", "surrogatepass")  # noqa: E731
        ok = isinstance(js, dict) and isinstance(js.get("print"), str) and units(js["print"]) == units(x)
        return None if ok else f"js {js!r}, numpy prints {x!r}"
    if name == "disp":
        ok = isinstance(js, dict) and "disp" in js and vulps(value(js["disp"]), x) <= limit
        return None if ok else f"js {js!r}, numpy shows {x!r}"
    if name == "multi":
        got = js.get("outputs") if isinstance(js, dict) else None
        if got is None or [n for n, _ in got] != [n for n, _ in x]:
            return f"js {js!r}, numpy {x!r}"
        for (_, v), (_, want) in zip(got, x):
            if vulps(value(v), want) > limit and not (loose and near(value(v), want)):
                return f"js {js!r}, numpy {x!r}"
        return None
    if name == "draw":
        got = js.get("draw") if isinstance(js, dict) else None
        if got is None or got["kind"] != x["kind"] or len(got["series"]) != len(x["series"]):
            return f"js {js!r}, numpy {x!r}"
        # Every field of each series: arrays by ULPs (the values drawn, y, z and c, within the limit; the others
        # exact), the rest (spec, group, rows, cols, label) equal.
        for g, w in zip(got["series"], x["series"]):
            if set(g) != set(w):
                return f"js {js!r}, numpy {x!r}"
            for k, want in w.items():
                if isinstance(want, np.ndarray):
                    if loose and g[k] is not None and near(value(g[k]), want):
                        continue
                    if g[k] is None or vulps(value(g[k]), want) > (INEXACT_ULPS if x["kind"] in ("polarplot", "fplot") and k in "xy" else limit if k in ("y", "z", "c") else 0):
                        return f"js {js!r}, numpy {x!r}"
                elif g[k] != want:
                    return f"js {js!r}, numpy {x!r}"
        # plotmf and gensurf set the labels too.
        return None if js.get("figure") == x.get("figure") else f"js {js.get('figure')!r}, numpy {x.get('figure')!r}"
    if name == "figure":
        got = js.get("figure") if isinstance(js, dict) else None
        return None if got == x else f"js {js!r}, numpy {x!r}"
    if node[0] in ("set", "setindex", "setget") or name != "ans":
        if not (isinstance(js, dict) and js.get("set") == name):
            return f"js {js!r}, expected {name} = {x!r}"
        js = js["value"]
    if isinstance(x, oracle.Fn):
        return None if js == {"fn": x.text} else f"js {js!r}, numpy handle {x.text}"
    elif isinstance(js, dict) and not {"data", "strings", "cells", "records"} & set(js):
        return f"js {js!r}, numpy {x!r}"
    d = vulps(value(js), x)
    return None if d <= limit or (loose and isinstance(x, (float, np.ndarray)) and near(value(js), x)) else f"js {js}, numpy {x!r} ({d} ULP)"


class Engine(unittest.TestCase):
    def test_evaluate(self):
        rows = [c for c in CASES if c["fn"] == "evaluate"]
        bad, values = [], 0
        for c in rows:
            (text, ans), js = c["in"], c["out"]
            node = oracle.tree(oracle.command(text))
            want = expected(node, {} if ans is None else {"ans": oracle.tidy(value(ans))})
            why = check(text, js, want, node)
            if why:
                bad.append(f"evaluate({text!r}, ans={ans}): {why}")
            values += want[0] == "value"
        report(self, "evaluate", bad, len(rows), f", {values} values as NumPy, the rest errors in both")

    def test_source(self):
        """The code save writes (text.js source) gives the value back, bit for bit."""
        rows = [c for c in CASES if c["fn"] == "source"]
        bad = [f"source({c['in']}) = {c['out']['src']}: {c['out']['before']} came back as {c['out']['after']}"
               for c in rows if c["out"]["before"] != c["out"]["after"]]
        report(self, "source", bad, len(rows))

    def test_sessions(self):
        rows = [c for c in CASES if c["fn"] == "session"]
        bad, lines = [], 0
        for c in rows:
            names = {}
            for text, js in zip(c["in"], c["out"]["outs"]):
                lines += 1
                node = oracle.tree(oracle.command(text))
                why = check(text, js, expected(node, names), node)
                if why:
                    bad.append(f"session {c['in']}, line {text!r}: {why}")
                    break
            got = {n: value(v) for n, v, _ in c["out"]["vars"]}
            names = {n: v for n, v in names.items() if not n.startswith("#")}
            if set(got) != set(names) or any(vulps(got[n], names[n]) for n in names):
                bad.append(f"session {c['in']}: variables {c['out']['vars']}, numpy {names}")
        report(self, "sessions", bad, lines, f" in {len(rows)} sessions, with the variables at the end")

    def test_pack(self):
        """A value sent to the worker and back is the same, bit for bit; a handle gives the same result when called."""
        rows = [c for c in CASES if c["fn"] == "pack"]
        bad = []
        for c in rows:
            o = c["out"]
            if o["before"] != o["after"]:
                bad.append(f"pack({c['in']}): {o['before']} came back as {o['after']}")
            elif o["calls"] is not None and (o["calls"][0] != o["calls"][1] or "error" in o["calls"][0]):
                bad.append(f"pack({c['in']}): called before {o['calls'][0]}, after {o['calls'][1]}")
        report(self, "pack", bad, len(rows))


if __name__ == "__main__":
    unittest.main()
