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
# The value must be the same double, or the same matrix, bit for bit. plot(...) must give the same lines. Only a
# value that comes from sin, log, randn or another function without one right answer (oracle.INEXACT) may differ, by
# INEXACT_ULPS (see test_functions.py). oracle.run says which functions each value came from, in the line itself or
# in the lines that made the variables it reads, so a line next to a sin, or after one, gets no slack by itself.
# A matrix product follows Dot2 in both (test_matrix.py checks it against the exact value). Lines the reference
# rejects must be syntax errors,
# and engine errors (unknown name, wrong number of values...) must have the same code as oracle.py, and for most
# codes the same name in the message (OWN_TEXT). MARKS has the column of the mark for a list of lines.
# Sessions run several lines in one workspace and check every line and the variables at the end.

import atexit
import json
import os
import sys
import unittest

import numpy as np

import oracle
from common import load, report, value, vulps

CASES = load("engine")
# In three seeds the largest difference is 1 ULP, in 57 of the 84,371 values that came from such a function, all of
# them after erfc, gammaln, beta, erf, erfinv, sind or cosd, whose reference is the exact value. erfinv may be 2 ULP
# from it (test_numbers.py), so the limit is 2. The 609,285 values with no such function behind them have no slack.
INEXACT_ULPS = 2
# normpdf, tcdf and the like, against the exact value, and what is computed from them. The largest difference in the
# batteries, with three seeds, is 21 ULP (a sum of binopdf values). test_stats.py has the tight bounds of each function.
DISTRIBUTION_ULPS = 32
SYNTAX = {"char", "unexpected", "end", "paren", "bracket", "brace", "quote", "namestart", "starstar", "sign", "endidx", "nametwice"}
# Errors whose message shows a size, a piece of the line or a part of a variable (c{}, s.a), which oracle.py does not
# build, or not in every case. They are 49 of the 363 codes the batteries reach, measured with ALISTI_TEXTS (below). For
# every other code the name in the message must be the one of the reference.
OWN_TEXT = {
    "accsize", "assign", "big", "cellassign", "cellone", "converge", "delete", "deletenew", "dims", "exceptionset",
    "fieldname", "fields", "fnargs", "format", "formatid", "formatstar", "fuzzyinput", "fuzzyname", "fuzzytwice",
    "grow", "index", "index2", "inner", "interp2method", "linespec", "list", "listnew", "method", "mfparams", "mftype",
    "nofield", "notcell", "notstruct", "optname", "optvalue", "outputs", "range", "regexback", "regexbad",
    "regexnew", "regexrep", "reshape", "ruletext", "scanformat", "size", "strnum",
    "structarray", "structassign", "subrange", "systemset", "trapz",
}
# (code, name of the reference, name of the page) that differ and wait for a fix. One that agrees again fails the test.
KNOWN_TEXT = set()
# Where the mark of an error goes: the line, the column from 0, and what starts there. Checked by eye, one by one.
MARKS = [
    ("1+y", 2, "y"), ("sin(x)^2 + cos(x)^2", 4, "x"), ("1+", 2, ""), ("a = 2 +", 7, ""), ("2 $ 3", 2, "$"), ("[1 2] * [3 4]", 6, "*"),
    ("[1 2; 3 4] * [5 6]", 11, "*"), ("2 / [1 2]", 2, "/"), ("[1 2] ^ 2", 6, "^"), ("[1 2 3] + [1 2]", 8, "+"),
    ("[1 2; 3 4] + [1 2 3]", 11, "+"), ("1:inf", 1, ":"), ("[1 2]:3", 5, ":"), ("1 + hold(1)", 4, "hold"),    ("[1, 2,,]", 6, ","), ("1;;", 2, ";"), ("sin(foo(1))", 4, "foo"), ("[a, b] = foo(1)", 9, "foo"), ("[m, i] = max(1, 2)", 9, "max"),
    ("[a, b] = 5", 9, "5"), ("[pi, i] = max([1 2])", 1, "pi"), ("[m, sum] = max([1 2])", 4, "sum"), ("[m, i] = max([1 2]", 12, "("),
    ("'a':'ef'", 3, ":"), ('"a" - "b"', 4, "-"), ("nan & 1", 4, "&"), ("0 & nan", 2, "&"), ("[1 1] && 1", 6, "&&"), ("y = hold", 4, "hold"),
    ("det(magic)", 4, "magic"), ("[1 2; 3 4] \\ 4", 11, "\\"), ("[t, y] = ode45(1, [0 1], 0)", 9, "ode45"), ("1i:3", 2, ":"),
    ("1i ^ [1 2]", 3, "^"),
]


def expected(node, names):
    """What engine.js must give for one line: ('value', name, x), ('error', code) or ('syntax',). A value comes with
    .used, the functions of oracle.INEXACT that it came from, in this line or in the ones that made its variables."""
    if node is None:
        return ("syntax",)
    try:
        out = oracle.run(node, names)
        return oracle.Result(("value", *out), out.used)
    except oracle.EngineError as e:
        return ("error", e.code, e.name)


def limit_of(used):
    """ULPs that a value may differ by, from the functions it came from. None of oracle.INEXACT: the same bits."""
    return 0 if not used & oracle.INEXACT else DISTRIBUTION_ULPS if used & oracle.DISTRIBUTIONS else INEXACT_ULPS


# ALISTI_NEED=file: at the end, one line of JSON for each set of functions behind the values compared: lines, lines
# that differ, and the largest difference in ULP. It shows which limits are needed, and how large.
NEED = {}
# ALISTI_TEXTS=file: the same for the name in the message of each error: by code, how many times the reference gave
# the name of the page, how many it did not, and one example. A name that differs then fails no test. It shows which
# codes belong in OWN_TEXT.
TEXTS = {}
SEEN_TEXT = set()
# audit.py puts a list here, and gets (line, ULPs, functions) for every value that is not the double of the reference.
DIFFER = None
_line = [""]


def on_line(text):
    """Says which line the next values belong to."""
    _line[0] = text


def gap(got, want, used):
    """vulps, counted in NEED."""
    d = vulps(got, want)
    row = NEED.setdefault(tuple(sorted(used)), [0, 0, 0])
    row[0] += 1
    if 0 < d < float("inf"):
        row[1] += 1
        row[2] = max(row[2], int(d))
        if DIFFER is not None:
            DIFFER.append((_line[0], int(d), tuple(sorted(used))))
    return d


@atexit.register
def _write_texts():
    if os.environ.get("ALISTI_TEXTS") and TEXTS:
        with open(os.environ["ALISTI_TEXTS"], "a", encoding="utf-8") as f:
            for code, (same, other, example) in sorted(TEXTS.items()):
                f.write(json.dumps({"test": os.path.basename(sys.argv[-1]), "code": code, "same": same, "differ": other, "example": example}) + "\n")


@atexit.register
def _write_need():
    if os.environ.get("ALISTI_NEED") and NEED:
        with open(os.environ["ALISTI_NEED"], "a", encoding="utf-8") as f:
            for used, row in sorted(NEED.items()):
                f.write(json.dumps({"test": os.path.basename(sys.argv[-1]), "used": list(used), "lines": row[0], "differ": row[1], "worst": row[2]}) + "\n")


def check(text, js, want, node, slack=0):
    """None when js is what the reference wants, or the reason. slack: ULPs that a value may differ by, whatever the line has."""
    on_line(text)
    if want[0] == "syntax":
        return None if isinstance(js, dict) and js.get("error") in SYNTAX else f"js {js!r}, Python rejects it"
    if want[0] == "error":
        if not (isinstance(js, dict) and js.get("error") == want[1]):
            return f"js {js!r}, expected error {want[1]}"
        # What the message names, a function or an operator, must be the same too.
        if len(want) > 2:
            same = str(js.get("text")) == str(want[2])
            row = TEXTS.setdefault(want[1], [0, 0, None])
            row[0 if same else 1] += 1
            if not same and row[2] is None:
                row[2] = [text[:80], str(want[2]), str(js.get("text"))]
            known = (want[1], str(want[2]), str(js.get("text"))) in KNOWN_TEXT
            SEEN_TEXT.update({(want[1], str(want[2]), str(js.get("text")))} if known else ())
            if not same and not known and want[1] not in OWN_TEXT and not os.environ.get("ALISTI_TEXTS"):
                return f"js {js!r}, expected the error {want[1]} to name {want[2]!r}"
        return None
    if isinstance(js, dict) and "error" in js:
        return f"js {js!r}, numpy {want!r}"
    _, name, x = want
    if name == "quiet":
        # What a line did before its value goes out with the ; of its own.
        if not (isinstance(js, dict) and js.get("quiet") is True):
            return f"js {js!r}, what goes out here is quiet"
        return check(text, js["out"], oracle.Result(("value", *x), getattr(want, "used", ())), node[1] if node[0] == "quiet" else node, slack)
    if node[0] == "quiet":
        if not (isinstance(js, dict) and js.get("quiet") is True):
            return f"js {js!r}, the line ends with ; so the result must be quiet"
        js, node = js["out"], node[1]
    elif isinstance(js, dict) and "quiet" in js:
        return f"js {js!r} is quiet, but the line has no ;"
    used = getattr(want, "used", None)
    if used is None:  # a reference made by hand, not by oracle.run: by the names in the line
        used = oracle.functions_in(node) & oracle.INEXACT
    limit = max(slack, limit_of(used))
    if name in ("#parts", "#acts"):  # names that no variable has
        got = js.get(name[1:]) if isinstance(js, dict) else None
        if got is None or len(got) != len(x):
            return f"js {js!r}, numpy {x!r}"
        return next((why for g, w in zip(got, x) if (why := check(text, g, oracle.Result(("value", *w), used), node, slack))), None)
    if name == "rng":
        return None if js == {"none": True} else f"js {js!r}, rng gives no value"
    if name == "print":
        units = lambda s: s.encode("utf-16-le", "surrogatepass")  # noqa: E731
        ok = isinstance(js, dict) and isinstance(js.get("print"), str) and units(js["print"]) == units(x)
        return None if ok else f"js {js!r}, numpy prints {x!r}"
    if name == "disp":
        ok = isinstance(js, dict) and "disp" in js and gap(value(js["disp"]), x, used) <= limit
        return None if ok else f"js {js!r}, numpy shows {x!r}"
    if name == "multi":
        got = js.get("outputs") if isinstance(js, dict) else None
        if got is None or [n for n, _ in got] != [n for n, _ in x]:
            return f"js {js!r}, numpy {x!r}"
        for (_, v), (_, want) in zip(got, x):
            if gap(value(v), want, used) > limit:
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
                    if g[k] is None or gap(value(g[k]), want, used | {x["kind"]}) > (INEXACT_ULPS if x["kind"] in ("polarplot", "fplot") and k in "xy" else limit if k in ("y", "z", "c") else 0):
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
    elif isinstance(js, dict) and not {"data", "strings", "cells", "records", "objects"} & set(js):
        return f"js {js!r}, numpy {x!r}"
    d = gap(value(js), x, used)
    return None if d <= limit else f"js {js}, numpy {x!r} ({d} ULP)"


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

    def test_marks(self):
        """The mark of an error is under the name or the operator that caused it."""
        got = {c["in"][0]: c["out"] for c in CASES if c["fn"] == "evaluate"}
        bad = []
        for text, pos, token in MARKS:
            js = got.get(text)
            self.assertTrue(text[pos:].startswith(token), text)
            if not isinstance(js, dict) or "error" not in js:
                bad.append(f"{text!r}: {js!r}, expected an error")
            elif js["pos"] != pos:
                bad.append(f"{text!r}: the mark is at {js['pos']}, expected {pos}, under {token!r}")
        report(self, "marks of errors", bad, len(MARKS))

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
