#!/usr/bin/env python3
"""
  Alisti Interpolation Reference

  Copyright (c) 2026, Augusto Damasceno.
  All rights reserved.

  SPDX-License-Identifier: BSD-2-Clause
"""

__author__ = "Augusto Damasceno"
__version__ = "0.1"
__copyright__ = "Copyright (c) 2026, Augusto Damasceno."
__license__ = "BSD-2-Clause"

# The reference of alisti/src/interp.js. NumPy has no spline, pchip or interp2, so the same steps run here in Python doubles,
# and must give the same bits. test_interp.py checks them against the exact curve and SciPy. histcounts counts with numpy.histogram, on the edges of MATLAB's rule (numeric_ref.bin_edges).
# The slopes work on doubles or on fractions.Fraction, so the exact curve comes from the same code.

import bisect
import math

import numpy as np

import numeric_ref as nr
import oracle as o

METHODS = ("linear", "nearest", "next", "previous", "pchip", "spline")


def rising(xs):
    return all(math.isfinite(x) and (not i or x > xs[i - 1]) for i, x in enumerate(xs))


def points(x, y, bad, more=False, finite=True):
    """(xs, ys, ends) in the order of x."""
    if not nr.is_vec(x) or not nr.is_vec(y):
        raise bad("vector")
    xs, ys = nr.col_values(x), nr.col_values(y)
    n = len(xs)
    if len(ys) != n and not (more and len(ys) == n + 2):
        raise bad("interplen")
    if n < 2:
        raise bad("interpfew")
    if finite and not all(math.isfinite(t) for t in ys):
        raise bad("interpnan")
    ends = (ys[0], ys[-1]) if len(ys) == n + 2 else None
    ys = ys[1:-1] if ends else ys
    pairs = sorted(zip(xs, ys), key=lambda p: p[0]) if not any(math.isnan(t) for t in xs) else list(zip(xs, ys))
    xs, ys = [p[0] for p in pairs], [p[1] for p in pairs]
    if not rising(xs):
        raise bad("interpx")
    return xs, ys, ends


def place(xs, q):
    """The interval of q: the last i with xs[i] <= q, from 0 to n - 2."""
    return min(max(bisect.bisect_right(xs, q) - 1, 0), len(xs) - 2)


def div(a, b):
    """a / b as IEEE 754 for doubles, or as fractions."""
    if isinstance(a, float) and isinstance(b, float):
        with np.errstate(all="ignore"):
            return float(np.float64(a) / np.float64(b))
    return a / b


def spline_slopes(xs, ys, ends):
    n = len(xs)
    h = [xs[i + 1] - xs[i] for i in range(n - 1)]
    d = [div(ys[i + 1] - ys[i], h[i]) for i in range(n - 1)]
    if n == 2:
        return list(ends) if ends else [d[0], d[0]]
    if n == 3 and not ends:
        c = div(d[1] - d[0], xs[2] - xs[0])
        return [d[0] - c * h[0], d[0] + c * h[0], d[1] + c * h[1]]
    zero = xs[0] * 0
    a, b, c, r = ([zero] * n for _ in range(4))
    if ends:
        b[0], r[0], b[-1], r[-1] = zero + 1, ends[0], zero + 1, ends[1]
    else:
        first, last = xs[2] - xs[0], xs[-1] - xs[-3]
        b[0], c[0] = h[1], first
        r[0] = div((h[0] + 2 * first) * h[1] * d[0] + h[0] * h[0] * d[1], first)
        b[-1], a[-1] = h[-2], last
        r[-1] = div(h[-1] * h[-1] * d[-2] + (2 * last + h[-1]) * h[-2] * d[-1], last)
    for i in range(1, n - 1):
        a[i], b[i], c[i] = h[i], 2 * (h[i - 1] + h[i]), h[i - 1]
        r[i] = 3 * (h[i] * d[i - 1] + h[i - 1] * d[i])
    for i in range(1, n):
        w = div(a[i], b[i - 1])
        b[i] -= w * c[i - 1]
        r[i] -= w * r[i - 1]
    s = [zero] * n
    s[-1] = div(r[-1], b[-1])
    for i in range(n - 2, -1, -1):
        s[i] = div(r[i] - c[i] * s[i + 1], b[i])
    return s


def sign(x):
    return (x > 0) - (x < 0)


def pchip_slopes(xs, ys):
    n = len(xs)
    h = [xs[i + 1] - xs[i] for i in range(n - 1)]
    d = [div(ys[i + 1] - ys[i], h[i]) for i in range(n - 1)]
    if n == 2:
        return [d[0], d[0]]

    def end(h0, h1, d0, d1):
        s = div((2 * h0 + h1) * d0 - h0 * d1, h0 + h1)
        if sign(s) != sign(d0):
            return xs[0] * 0 if not isinstance(s, float) else 0.0
        if sign(d0) != sign(d1) and abs(s) > 3 * abs(d0):
            return 3 * d0
        return s
    s = [d[0] * 0] * n
    for k in range(1, n - 1):
        if sign(d[k - 1]) * sign(d[k]) <= 0:
            s[k] = 0.0 if isinstance(d[k], float) else d[k] * 0
            continue
        w1, w2 = 2 * h[k] + h[k - 1], h[k] + 2 * h[k - 1]
        s[k] = div(w1 + w2, div(w1, d[k - 1]) + div(w2, d[k]))
    s[0] = end(h[0], h[1], d[0], d[1])
    s[-1] = end(h[-1], h[-2], d[-1], d[-2])
    return s


def cubic(xs, ys, s):
    def at(q):
        if q == xs[-1]:
            return ys[-1]
        i = place(xs, q)
        h = xs[i + 1] - xs[i]
        d = div(ys[i + 1] - ys[i], h)
        c = div(3 * d - 2 * s[i] - s[i + 1], h)
        e = div(div(s[i] - 2 * d + s[i + 1], h), h)
        t = q - xs[i]
        return ys[i] + t * (s[i] + t * (c + t * e))
    return at


def each(xq, f):
    q = o.as2d(xq)
    out = np.array([f(float(t), k) for k, t in enumerate(q.reshape(-1))], dtype=np.float64).reshape(q.shape)
    return o.tidy(out) if o.is_mat(xq) else np.float64(out[0, 0])


def interp1(x, v, xq, method, extra, bad):
    if not isinstance(method, str) or method not in METHODS:
        raise bad("method")
    if nr.is_cx(x) or nr.is_cx(xq):
        raise bad("complex")
    if method == "linear" and extra is None:
        return nr.interp1(x, v, xq, method)
    if nr.is_cx(v) or nr.is_cx(extra):
        raise bad("complex")
    number = extra is not None and not isinstance(extra, str) and not o.is_mat(extra)
    if extra is not None and not number and not (isinstance(extra, str) and extra == "extrap"):
        raise bad("extrap")
    if isinstance(extra, str) and method in ("next", "previous"):
        raise bad("extrap")
    xs, ys, _ = points(x, v, bad, False, method in ("spline", "pchip"))
    linear = o.as2d(nr.interp1(x, v, xq, method)).reshape(-1) if method == "linear" else None
    curve = cubic(xs, ys, (spline_slopes(xs, ys, None) if method == "spline" else pchip_slopes(xs, ys))) \
        if method in ("spline", "pchip") else None

    def at(q):
        i = place(xs, q)
        if curve:
            return curve(q)
        if method == "linear":
            return div(ys[i + 1] - ys[i], xs[i + 1] - xs[i]) * (q - xs[i]) + ys[i]
        if method == "nearest":
            return ys[i] if q - xs[i] < xs[i + 1] - q else ys[i + 1]
        if method == "previous":
            return ys[-1] if q == xs[-1] else ys[i]
        return ys[i] if q == xs[i] else ys[i + 1]
    goes_on = isinstance(extra, str) or (extra is None and curve is not None)

    def one(q, k):
        if math.isnan(q):
            return math.nan
        if xs[0] <= q <= xs[-1]:
            return linear[k] if linear is not None else at(q)
        return at(q) if goes_on else float(extra) if number else math.nan
    with np.errstate(all="ignore"):
        return each(xq, one)


def interp2(args, bad):
    text = lambda v: o.is_char(v) or o.is_str(v)  # noqa: E731
    method, rest = "linear", list(args)
    if text(rest[-1]):
        last = rest.pop()
        method = last.reshape(-1)[0] if o.is_str(last) else o.text_of(last)
        if method not in ("linear", "nearest"):
            raise bad("interp2method")
    if len(rest) not in (3, 5) or any(text(v) for v in rest):
        raise bad("interp2args")
    V, Xq, Yq = (o.as2d(v) for v in rest[-3:])
    r, c = V.shape
    if r < 2 or c < 2:
        raise bad("interp2size")

    def axis(v, n, along):
        v = o.as2d(v)
        if v.size == n and 1 in v.shape:
            return [float(t) for t in v.reshape(-1)]
        if v.shape != (r, c):
            raise bad("interp2size")
        lane = v[0] if along else v[:, 0]
        if not np.array_equal(v, np.broadcast_to(lane if along else lane.reshape(-1, 1), v.shape)):
            raise bad("interp2size")
        return [float(t) for t in lane]
    xs = axis(rest[0], c, True) if len(rest) == 5 else [k + 1.0 for k in range(c)]
    ys = axis(rest[1], r, False) if len(rest) == 5 else [k + 1.0 for k in range(r)]
    if not rising(xs) or not rising(ys):
        raise bad("interpx")

    def at(x, y):
        if not (xs[0] <= x <= xs[-1] and ys[0] <= y <= ys[-1]):
            return math.nan
        j, i = place(xs, x), place(ys, y)
        if method == "nearest":
            return V[i if y - ys[i] < ys[i + 1] - y else i + 1, j if x - xs[j] < xs[j + 1] - x else j + 1]
        t, u = div(x - xs[j], xs[j + 1] - xs[j]), div(y - ys[i], ys[i + 1] - ys[i])
        def mix(w, a, b):
            v = (1 - w) * a + w * b
            return (a if w == 0 else b) if math.isnan(v) and w in (0, 1) else v
        return mix(u, mix(t, V[i, j], V[i, j + 1]), mix(t, V[i + 1, j], V[i + 1, j + 1]))
    if Xq.shape != Yq.shape:
        if not (Xq.shape[0] == 1 and Yq.shape[1] == 1) and not (Xq.shape[1] == 1 and Yq.shape[0] == 1):
            raise bad("interp2query")
        if Xq.size * Yq.size > o.MAX:
            raise bad("big")
        Xq, Yq = np.meshgrid(Xq.reshape(-1), Yq.reshape(-1))
    with np.errstate(all="ignore"):
        out = [at(float(x), float(y)) for x, y in zip(Xq.reshape(-1), Yq.reshape(-1))]
    return o.tidy(np.array(out, dtype=np.float64).reshape(Xq.shape))


def histcounts(args, bad):
    v = o.as2d(args[0]).reshape(-1)
    b = args[1] if len(args) > 1 else None
    row = lambda t: o.tidy(np.asarray(t, dtype=np.float64).reshape(1, -1))  # noqa: E731

    def bins(edges):
        """The number of the bin of each value, by numpy.searchsorted, and 0 for a value in none."""
        e = np.asarray(edges, dtype=np.float64).reshape(-1)
        at = np.searchsorted(e, v, side="right")
        # The last bin takes its right edge too: the last bin that starts at or before it.
        at = np.where(v == e[-1], e.size - 1, at)
        return o.tidy(np.where((v >= e[0]) & (v <= e[-1]), at, 0).astype(np.float64).reshape(o.as2d(args[0]).shape))
    if b is None or not o.is_mat(b):
        if b is not None and not o.whole(b, 1, 1000):
            raise bad("bins")
        got = nr.histogram(v, None if b is None else int(b))  # the edges by MATLAB's rule
        if got is None:
            raise bad("histrange")
        return [row(got[0]), row(got[1]), bins(got[1])]
    edges = np.array(nr.col_values(b))
    if not nr.is_vec(b) or edges.size < 2 or np.isnan(edges).any() or not (edges[1:] >= edges[:-1]).all():
        raise bad("edges")
    return [row(np.histogram(v[~np.isnan(v)], bins=edges)[0]), row(edges), bins(edges)]


def run(name, args):
    bad = lambda code: o.EngineError(code, name)  # noqa: E731
    if name == "interp2":
        return [interp2(args, bad)]
    if name == "histcounts":
        return histcounts(args, bad)
    xs, ys, ends = points(args[0], args[1], bad, name == "spline")
    with np.errstate(all="ignore"):
        f = cubic(xs, ys, spline_slopes(xs, ys, ends) if name == "spline" else pchip_slopes(xs, ys))
        return [each(args[2], lambda q, k: f(q))]
