#!/usr/bin/env python3
"""
  Alisti Matrix Tests

  Copyright (c) 2026, Augusto Damasceno.
  All rights reserved.

  SPDX-License-Identifier: BSD-2-Clause
"""

__author__ = "Augusto Damasceno"
__version__ = "0.1"
__copyright__ = "Copyright (c) 2026, Augusto Damasceno."

# Checks alisti/src/matrix.js, case by case, from matrix.json.
#
# Joins, broadcasting, transpose, zeros, ones, eye, reshape and repmat must give NumPy's values bit for bit, with the
# shape MATLAB gives (2-D, 1×1 is a number). a:s:b has MATLAB's count and numpy.arange's values. linspace is
# numpy.linspace, but for one point, which is the end as in MATLAB. A * B follows Dot2 step by step (oracle.dot2), and Dot2 must be within 1 ULP of the exact value,
# rounded once, wherever the theory says it is (see test_matmul).

import unittest

import numpy as np

import oracle
from common import load, report, tidy, ulps, value, vulps

CASES = load("matrix")


def rows(fn):
    return [c for c in CASES if c["fn"] == fn]


def got(out):
    return ("error", out["error"]) if isinstance(out, dict) and "error" in out else ("value", value(out))


def same(js, want):
    """None when js is want: ('value', x) or ('error', code)."""
    js = got(js)
    if want[0] == "error" or js[0] == "error":
        return None if js == want else f"js {js}, numpy {want}"
    return None if vulps(js[1], want[1]) == 0 else f"js {js[1]!r}, numpy {want[1]!r}"


def as2d(v):
    return np.asarray(v, dtype=np.float64).reshape(1, 1) if np.ndim(v) == 0 else v


def hcat(items):
    parts = [as2d(v) for v in items if np.size(v)]
    if not parts:
        return ("value", np.zeros((0, 0)))
    if len({p.shape[0] for p in parts}) > 1:
        return ("error", "concat")
    return ("value", np.hstack(parts))


def vcat(items):
    parts = [as2d(v) for v in items if np.size(v)]
    if not parts:
        return ("value", np.zeros((0, 0)))
    if len({p.shape[1] for p in parts}) > 1:
        return ("error", "concat")
    return ("value", np.vstack(parts))


class Matrix(unittest.TestCase):
    def check(self, fn, reference):
        cases, bad = rows(fn), []
        for c in cases:
            why = same(c["out"], reference(c["in"]))
            if why:
                bad.append(f"{fn}({c['in']}): {why}")
        report(self, fn, bad, len(cases))

    def test_joins(self):
        self.check("hcat", lambda items: hcat([value(v) for v in items]))
        self.check("vcat", lambda items: vcat([value(v) for v in items]))

        def concat(rows_in):
            done = []
            for items in rows_in:
                h = hcat([value(v) for v in items])
                if h[0] == "error":
                    return h
                done.append(h[1])
            v = vcat(done)
            return v if v[0] == "error" else ("value", tidy(v[1]))
        self.check("concat", concat)

    def test_broadcast(self):
        def add(args):
            a, b = (value(v) for v in args)
            try:
                np.broadcast_shapes(np.shape(as2d(a)), np.shape(as2d(b)))
            except ValueError:
                return ("error", None)
            with np.errstate(all="ignore"):
                return ("value", tidy(np.add(a, b)) if np.ndim(a) or np.ndim(b) else np.add(a, b))
        self.check("add", add)
        self.check("transpose", lambda a: ("value", value(a).T))

    def test_matmul(self):
        """Each value is oracle.dot2 bit for bit. Against the exact dot product, rounded once: within 1 ULP when the
        sum does not cancel too much. Dot2's bound (Ogita, Rump and Oishi 2005, Proposition 5.5) is
        |r - d| <= eps|d| + gamma(n)^2 sum|x y|. With cond = sum|x y| / |d| and n^2 cond <= 2^50, the second term is
        below 2^-56 |d|, so r is within 1 ULP of d."""
        cases, bad, exact, near, far, compared = rows("matmul"), [], 0, 0, 0, 0
        for c in cases:
            kind, a, b = c["in"][0], value(c["in"][1]), value(c["in"][2])
            a, b = as2d(a), as2d(b)
            if a.shape[1] != b.shape[0]:
                want = ("error", None)
            else:
                with np.errstate(all="ignore"):
                    want = ("value", oracle.matmul(a, b))
            why = same(c["out"], want)
            if why:
                bad.append(f"matmul({kind}, {a.tolist()}, {b.tolist()}): {why}")
                continue
            if want[0] == "error":
                continue
            out = as2d(want[1])
            for i in range(a.shape[0]):
                for j in range(b.shape[1]):
                    d = oracle.dot_exact(a[i, :], b[:, j])
                    if d is None:
                        continue
                    compared += 1
                    u = ulps(out[i, j], d)
                    if u == 0:
                        exact += 1
                        continue
                    terms = sum(abs(float(x) * float(y)) for x, y in zip(a[i, :], b[:, j]))
                    n = a.shape[1]
                    if d != 0 and terms <= 2.0 ** 50 / (n * n) * float(abs(d)):
                        if u > 1:
                            bad.append(f"matmul({kind}) row {i} col {j}: {out[i, j]!r}, exact {d!r} ({u} ULP)")
                        near += 1
                    else:
                        far += 1
        report(self, "matmul", bad, len(cases),
               f", {compared} values against the exact sum: {exact} exact, {near} within 1 ULP, "
               f"{far} in sums that cancel (no bound)")

    def test_colon(self):
        def colon(args):
            a, s, b = (value(v) for v in args)
            try:
                y = oracle.colon(a, s, b)
            except oracle.EngineError as e:
                return ("error", e.code)
            n = np.size(y)
            if n > 1:
                # numpy.arange's own values: a stop past the end, then cut at n. Where a + s * (n + 2) rounds back
                # near a, the next doubles after a, as long as arange stays small.
                with np.errstate(all="ignore"):
                    stop = a + s * (n + 2)
                    while not (stop - a) / s >= n:
                        stop = np.nextafter(stop, np.inf if s > 0 else -np.inf)
                    size = np.ceil((stop - a) / s)
                if size <= 10 * n + 1000:
                    ref = np.arange(a, stop, s, dtype=np.float64)[:n]
                    if ref.size != n or vulps(as2d(y).reshape(-1), ref):
                        return ("error", f"oracle.colon is not numpy.arange: {y!r} {ref!r}")
            return ("value", y)
        self.check("colon", colon)

    def test_linspace(self):
        def linspace(args):
            a, b, n = value(args[0]), value(args[1]), args[2]
            with np.errstate(all="ignore"):
                # One point is the end b, as MATLAB: numpy.linspace(a, b, 1) is a.
                return ("value", tidy(np.array([b]) if n == 1 else np.linspace(a, b, n)) if n else np.zeros((1, 0)))
        self.check("linspace", linspace)

    def test_build(self):
        self.check("filled", lambda args: ("value", tidy(np.full((args[0], args[1]), float(args[2])))))
        self.check("eye", lambda args: ("value", tidy(np.eye(args[0], args[1]))))
        self.check("reshape", lambda args: ("value", tidy(np.reshape(as2d(value(args[0])), (args[1], args[2]), order="F"))))
        self.check("repmat", lambda args: ("value", tidy(np.tile(as2d(value(args[0])), (args[1], args[2])))))

    def test_column_order(self):
        self.check("valuesF", lambda a: ("value", value(a).flatten(order="F")))
        self.check("getF", lambda a: ("value", value(a).flatten(order="F")))
        self.check("fromF", lambda args: ("value", tidy(value(args[2]).reshape((args[0], args[1]), order="F"))))


if __name__ == "__main__":
    unittest.main()
