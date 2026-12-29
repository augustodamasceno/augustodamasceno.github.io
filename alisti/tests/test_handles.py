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

# Checks alisti/src/handles.js, from handles.json. handles_ref.py runs the same lines and must give the same values and errors. The
# figures that the page keeps, changed by what each line sends, must end the same as those of the engine.

import unittest

import handles_ref
import oracle
from common import load, report
from test_engine import check, expected

CASES = load("handles")


class HandlesTests(unittest.TestCase):
    def test_sessions(self):
        bad, lines, errors, texts = [], 0, 0, 0
        for c in CASES:
            names = {}
            for k, (text, js) in enumerate(zip(c["in"], c["out"]["outs"])):
                lines += 1
                node = oracle.tree(oracle.command(text))
                want = expected(node, names)
                errors += want[0] == "error"
                why = check(text, js, want, node) if js is not None else None
                if why:
                    bad.append(f"session {c['in'][:k]}, line {text!r}: {why}")
                    break
            else:
                figs = oracle.figures(names)
                shown = [[n, f.rows, f.cols, f.place, sorted(f.axes)] for n, f in figs.open.items()]
                now = figs.turn[-1] if figs.turn else None
                if (c["out"]["figs"], c["out"]["current"]) != (shown, now):
                    bad.append(f"session {c['in']}: figures {c['out']['figs']}, current {c['out']['current']}, python {shown}, {now}")
                for name, text in c["out"]["shown"].items():
                    texts += 1
                    if text != (want := handles_ref.described(names, names[name])):
                        bad.append(f"session {c['in']}: {name} shows\n{text}\npython\n{want}")
        report(self, "objects of plots", bad, lines, f" in {len(CASES)} sessions, {errors} of them errors in both, and {texts} texts of objects")

    def test_page(self):
        bad = [f"session {c['in']}" for c in CASES if not c["out"]["page"]]
        report(self, "the figures of the page", bad, len(CASES))


if __name__ == "__main__":
    unittest.main()
