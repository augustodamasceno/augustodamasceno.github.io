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

# Checks alisti/src/axes.js, from axes.json. axes_ref.py runs the same lines and must give the same ends, ticks and errors, bit for
# bit. An axis must also keep the rules that the README gives, whatever the reference says: its ticks go up by the same step and lie
# inside it, its data stays inside it, and no end goes out by more than a quarter of the range. The figures of a session must read the
# same after they go to a new worker.

import math
import unittest

import axes_ref
import oracle
from common import load, report
from test_engine import check, expected

CASES = load("axes")


def number(text):
    return float(text)


class AxesTests(unittest.TestCase):
    def test_axis(self):
        rows = [c for c in CASES if c["fn"] == "axis"]
        bad = []
        for c in rows:
            lo, hi, log, most, tight, plain = number(c["in"][0]), number(c["in"][1]), *c["in"][2:]
            out = c["out"]
            got = (number(out["lo"]), number(out["hi"]), [number(t) for t in out["ticks"]])
            usable = math.isfinite(lo) and math.isfinite(hi) and lo <= hi and not (log and lo <= 0)
            lo, hi = (lo, hi) if usable else (1.0, 10.0) if log else (0.0, 1.0)
            want = axes_ref.rounded(lo, hi, log, most, plain, tight)
            if (got[0], got[1], got[2]) != (want[0], want[1], list(want[2])):
                bad.append(f"axis{tuple(c['in'])}: js {got}, python {want}")
                continue
            low, high, ticks = got
            why = None
            if not low <= lo <= hi <= high or not low < high:
                why = "the data is outside"
            elif not all(low <= t <= high or min(abs(t - low), abs(t - high)) <= 1e-8 * (high - low) for t in ticks) or any(a >= b for a, b in zip(ticks, ticks[1:])):
                why = "the ticks do not go up inside the ends"
            elif len(ticks) - 1 > max(most, plain if log else 0):
                why = "too many ticks"
            elif not log and lo < hi and math.isfinite(hi - lo) and max(lo - low, high - hi) > 0.2500001 * (hi - lo) and hi - lo > max(1e-12 * max(abs(lo), abs(hi)), 1e-307):
                why = "an end went out too far"
            if why:
                bad.append(f"axis{tuple(c['in'])}: {why}: {got}")
        report(self, "axis ends", bad, len(rows))

    def test_sessions(self):
        rows = [c for c in CASES if c["fn"] == "session"]
        bad, lines, errors = [], 0, 0
        for c in rows:
            names = {}
            for k, (text, js) in enumerate(zip(c["in"], c["out"]["outs"])):
                lines += 1
                node = oracle.tree(oracle.command(text))
                want = expected(node, names)
                errors += want[0] == "error"
                why = check(text, js, want, node)
                if why:
                    bad.append(f"session {c['in'][:k]}, line {text!r}: {why}")
                    break
            else:
                figs = oracle.figures(names)
                shown = [[n, f.rows, f.cols, f.place, sorted(f.axes)] for n, f in figs.open.items()]
                now = figs.turn[-1] if figs.turn else None
                if (c["out"]["figs"], c["out"]["current"]) != (shown, now):
                    bad.append(f"session {c['in']}: figures {c['out']['figs']}, current {c['out']['current']}, python {shown}, {now}")
        report(self, "axes sessions", bad, lines, f" in {len(rows)} sessions, {errors} of them errors in both")

    def test_new_worker(self):
        """The figures that go to a new worker read the same there."""
        rows = [c for c in CASES if c["fn"] == "session"]
        bad = [f"session {c['in']}: {c['out']['before']}, in a new worker {c['out']['after']}" for c in rows if c["out"]["before"] != c["out"]["after"]]
        report(self, "axes in a new worker", bad, len(rows))


if __name__ == "__main__":
    unittest.main()
