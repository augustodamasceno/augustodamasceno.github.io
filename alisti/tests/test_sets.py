#!/usr/bin/env python3
"""
  Alisti Arrays and Sets Tests

  Copyright (c) 2026, Augusto Damasceno.
  All rights reserved.

  SPDX-License-Identifier: BSD-2-Clause
"""

__author__ = "Augusto Damasceno"
__version__ = "0.1"
__copyright__ = "Copyright (c) 2026, Augusto Damasceno."
__license__ = "BSD-2-Clause"

# Checks alisti/src/sets.js from sets.json.
#
# 1. Every line gives what NumPy gives, bit for bit, or the same error (oracle.py with sets_ref.py).
# 2. The sets of numbers against numpy.union1d, intersect1d, setdiff1d and setxor1d, and against Python's own sets.
# 3. The places given with a set give back its values, and sortrows gives rows in the order of Python's sorted.
# 4. Every row, column and diagonal of a magic square has the same sum, and it holds 1 to n^2.

import unittest

import numpy as np

import oracle
from common import load, report, value
from test_engine import check, expected

CASES = load("sets")
NUMPY = {"union": np.union1d, "intersect": np.intersect1d, "setdiff": np.setdiff1d, "setxor": np.setxor1d}


def all_values(js):
    """Every value of a line, as arrays."""
    outs = [v for _, v in js["outputs"]] if "outputs" in js else [js["value"] if "value" in js else js]
    return [np.atleast_2d(np.asarray(value(v), dtype=np.float64)) for v in outs]


class Sets(unittest.TestCase):
    def test_lines(self):
        bad, lines, errors = [], 0, 0
        for c in CASES:
            names = {}
            for text, js in zip(c["in"], c["out"], strict=True):
                lines += 1
                node = oracle.tree(oracle.command(text))
                want = expected(node, names)
                errors += want[0] != "value"
                why = check(text, js, want, node)
                if why:
                    bad.append(f"{text}: {why[:300]}")
        report(self, "lines", bad, lines, f", bit for bit, {errors} of them errors in both")

    def test_numpy_sets(self):
        """Sorted sets of real numbers with no NaN: NumPy's own functions, and Python's sets."""
        rows, bad, n = [c for c in CASES if c["fn"] == "sets"], [], 0
        for c in rows:
            A, B = all_values(c["out"][0])[0], all_values(c["out"][1])[0]
            if np.isnan(A).any() or np.isnan(B).any():
                continue
            a, b = set(A.ravel().tolist()), set(B.ravel().tolist())
            python = {"union": a | b, "intersect": a & b, "setdiff": a - b, "setxor": a ^ b}
            for text, js in zip(c["in"][3:], c["out"][3:], strict=True):
                n += 1
                name = text.split("= ")[1].split("(")[0]
                C = all_values(js)[0].ravel()
                want = NUMPY[name](A.ravel(), B.ravel())
                if not np.array_equal(C, want) or C.tolist() != sorted(python[name]):
                    bad.append(f"{c['in'][:2]} {text}: js {C}, numpy {want}")
            tf = all_values(c["out"][2])[0]
            if not np.array_equal(tf != 0, np.isin(A, B)):
                bad.append(f"{c['in'][:3]}: js {tf}")
        report(self, "sets against NumPy and Python", bad, n)

    def test_places(self):
        """C(k) = A(i(k)), and the rows of sortrows."""
        bad, n = [], 0
        for c in CASES:
            if c["fn"] in ("sets", "stable"):
                A, B = (all_values(c["out"][k])[0].ravel(order="F") for k in (0, 1))
                for text, js in zip(c["in"][3:], c["out"][3:], strict=True):
                    n += 1
                    C, i, *j = (v.ravel() for v in all_values(js))
                    got = A[i.astype(int) - 1]
                    if j and "intersect" not in text:
                        got = np.concatenate([got, B[j[0].astype(int) - 1]])
                    elif j and not np.array_equal(B[j[0].astype(int) - 1], C):
                        bad.append(f"{c['in'][:2]} {text}: j = {j[0]}")
                    if not np.array_equal(np.sort(got), np.sort(C), equal_nan=True):
                        bad.append(f"{c['in'][:2]} {text}: {got} and {C}")
            elif c["fn"] == "rowsort":
                A = all_values(c["out"][0])[0]
                if np.isnan(A).any():
                    continue
                cols = [int(t) for t in c["in"][2].split("[")[2].split("]")[0].split()]
                for line, by in ((1, range(1, A.shape[1] + 1)), (2, cols)):
                    n += 1
                    want = sorted(A.tolist(), key=lambda row, by=by: [row[abs(j) - 1] * (1 if j > 0 else -1) for j in by])
                    if all_values(c["out"][line])[0].tolist() != want:
                        bad.append(f"{c['in'][0]} {c['in'][line]}")
        report(self, "places of sets and rows in order", bad, n)

    def test_magic(self):
        rows, bad = [c for c in CASES if c["fn"] == "magic"], []
        for c in rows:
            M = all_values(c["out"][0])[0]
            n = M.shape[1]
            if n in (0, 2):
                continue
            total = n * (n * n + 1) / 2
            sums = [*M.sum(axis=0), *M.sum(axis=1), np.trace(M), np.trace(M[::-1])]
            if set(sums) != {total} or sorted(M.ravel()) != list(range(1, n * n + 1)):
                bad.append(f"{c['in']}: {sums}")
        report(self, "magic squares", bad, len(rows))


if __name__ == "__main__":
    unittest.main()
