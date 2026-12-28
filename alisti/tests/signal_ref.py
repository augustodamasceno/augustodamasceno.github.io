#!/usr/bin/env python3
"""
  Alisti Signals Reference

  Copyright (c) 2026, Augusto Damasceno.
  All rights reserved.

  SPDX-License-Identifier: BSD-2-Clause
"""

__author__ = "Augusto Damasceno"
__version__ = "0.1"
__copyright__ = "Copyright (c) 2026, Augusto Damasceno."
__license__ = "BSD-2-Clause"

# The functions of alisti/src/signal.js, in the same order of checks. oracle.py calls run(). polyder, polyint, deconv, gradient,
# fftshift, ifftshift and unwrap are NumPy's. The others take the steps of signal.js on Python doubles, so the bits must be equal,
# and test_signal.py checks these steps against NumPy, SciPy and the exact value.

import math

import numpy as np

import eigen_ref
import fourier_ref
import oracle as O
from numeric_ref import cdiv, cmul, csub, div, dot2
from oracle import EngineError
from stats_ref import none, numbers, single, word

NEAR = 1e-3
PI_LO = 1.2246467991473532e-16
MAX, WORK = 1000000, 50000000


def cadd(x, y):
    return (x[0] + y[0], x[1] + y[1])


def times(x, y):
    out = []
    for k in range(len(x) + len(y) - 1):
        at = range(max(0, k - len(y) + 1), min(k, len(x) - 1) + 1)
        out.append(dot2([x[i] for i in at], [y[k - i] for i in at]))
    return out


def strip(x):
    k = next((k for k, v in enumerate(x) if v != 0), None)
    return [0.0] if k is None else x[k:]


def derivative(p):
    return [float(v) for v in np.polyder(np.array(p, dtype=np.float64))]


def divide(u, v):
    """numpy.polydiv, whose remainder loses its first zeros: here it is as long as u."""
    if len(u) < len(v):
        return [0.0], list(u)
    q, r = np.polydiv(np.array(u, dtype=np.float64), np.array(v, dtype=np.float64))
    # NumPy also drops first values up to 1e-8, so the whole remainder comes from its loop.
    w, scale = np.array(u, dtype=np.float64) + 0.0, 1.0 / v[0]
    for k in range(len(u) - len(v) + 1):
        d = scale * w[k]
        w[k:k + len(v)] -= d * np.array(v, dtype=np.float64)
    w[:len(u) - len(v) + 1] = 0
    if len(r) and len(v) > 1:
        assert np.array_equal(w[len(w) - len(r):], r, equal_nan=True) or np.array_equal(r, [0]) or len(r) >= len(v), "polydiv"
    return [float(x) for x in q], [float(x) for x in w]


def size(x):
    return math.sqrt(x[0] * x[0] + x[1] * x[1])


def root(v):
    x, y = v
    a = math.sqrt((size(v) + abs(x)) / 2)
    if a == 0:
        return (0.0, 0.0)
    b = abs(y) / (2 * a)
    return (a, -b if y < 0 else b) if x >= 0 else (b, -a if y < 0 else a)


def close(p, q):
    return size(csub(p, q)) <= NEAR * (size(p) or 1)


def gather(roots):
    left = sorted(roots, key=lambda p: -size(p))
    groups = []
    while left:
        same = [q for q in left if close(left[0], q)]
        left = [q for q in left if not close(left[0], q)]
        total = same[0]
        for q in same[1:]:
            total = cadd(total, q)
        groups.append(((total[0] / len(same), total[1] / len(same)), len(same)))
    return groups


def fractions(b, a, roots):
    den, num = [v / a[0] for v in a], [v / a[0] for v in b]
    k, rest = ([], num) if len(num) < len(den) else divide(num, den)
    groups, r, p = gather(roots), [], []
    for g, (pole, m) in enumerate(groups):
        c, top = [(v, 0.0) for v in rest], []
        for _ in range(m):
            for i in range(1, len(c)):
                c[i] = cadd(c[i], cmul(c[i - 1], pole))
            top.append(c[-1] if c else (0.0, 0.0))
            c = c[:-1]
        low = [(0.0 if j else 1.0, 0.0) for j in range(m)]
        for h, (q, count) in enumerate(groups):
            if h == g:
                continue
            d = csub(pole, q)
            for _ in range(count):
                for j in range(m - 1, -1, -1):
                    low[j] = cadd(cmul(low[j], d), low[j - 1]) if j else cmul(low[j], d)
        s = []
        for j in range(m):
            v = top[j]
            for i in range(j):
                v = csub(v, cmul(s[i], low[j - i]))
            s.append(cdiv(v, low[0]))
        r += s[::-1]
        p += [pole] * m
    return r, p, k


def factors(poles):
    poly = [(1.0, 0.0)]
    for q in poles:
        out = poly + [(0.0, 0.0)]
        for j in range(len(poly), 0, -1):
            out[j] = csub(out[j], cmul(poly[j - 1], q))
        poly = out
    return poly


def together(r, p, k):
    n = len(p)
    power = [sum(close(x, q) for q in p[:i + 1]) for i, x in enumerate(p)]
    a = factors(p)
    b = [(0.0, 0.0)] * max(n, len(k) + n if k else 0)

    def put(values):
        for j, v in enumerate(values):
            at = len(b) - len(values) + j
            b[at] = cadd(b[at], v)
    for i, x in enumerate(p):
        skip, others = power[i], []
        for q in p:
            if skip and close(x, q):
                skip -= 1
            else:
                others.append(q)
        put([cmul(v, r[i]) for v in factors(others)])
    if k:
        whole = [(0.0, 0.0)] * (len(k) + n)
        for i, x in enumerate(k):
            for j, y in enumerate(a):
                whole[i + j] = cadd(whole[i + j], cmul(x, y))
        put(whole)
    real = all(x[1] == 0 for x in k) and all(
        any(power[i] == power[j] and q == (x[0], -x[1]) and r[j] == (r[i][0], -r[i][1]) for j, q in enumerate(p)) for i, x in enumerate(p))
    return [[(v[0], 0.0) for v in x] if real else x for x in (b, a)]


def tangent(x):
    F, h = fourier_ref, x / 2
    if h == 0.25:
        return 1.0
    y = h if h < 0.25 else 0.5 - h
    t = y * math.pi + y * PI_LO
    return F.kernel_sin(t) / F.kernel_cos(t) if h < 0.25 else F.kernel_cos(t) / F.kernel_sin(t)


def circle(x):
    k = math.floor(x * 0.6366197723675814 + 0.5)
    r = x - k * 1.5707963267341256 - k * 6.077100506303966e-11 - k * 2.0222662487959506e-21
    c, s = fourier_ref.kernel_cos(r), fourier_ref.kernel_sin(r)
    return [(c, s), (-s, c), (-c, -s), (s, -c)][k % 4]


def analog(n, w):
    out = []
    wide, middle = (w[1] - w[0], w[0] * w[1]) if len(w) == 2 else (None, None)
    for k in range(1, (n + 1) // 2 + 1):
        real = 2 * k == n + 1
        c, s = (-1.0, 0.0) if real else fourier_ref.turn(2 * k + n - 1, 4 * n)
        if len(w) == 1:
            out.append((w[0] * c, w[0] * s))
            if not real:
                out.append((w[0] * c, -w[0] * s))
        elif real:
            disc = wide * wide - 4 * middle
            if disc < 0:
                out += [(-wide / 2, math.sqrt(-disc) / 2), (-wide / 2, -math.sqrt(-disc) / 2)]
            else:
                t = -(wide + math.sqrt(disc)) / 2
                out += [(t, 0.0), (middle / t, 0.0)]
        else:
            h = (c * wide, s * wide)
            q = root(((c - s) * (c + s) * wide * wide - 4 * middle, 2 * c * s * wide * wide))
            total = cadd(h, q) if h[0] * q[0] + h[1] * q[1] >= 0 else csub(h, q)
            one = (total[0] / 2, total[1] / 2)
            d = one[0] * one[0] + one[1] * one[1]
            for z in (one, (middle * one[0] / d, -middle * one[1] / d)):
                out += [z, (z[0], -z[1])]
    return out


def from_roots(roots):
    poly, k = [1.0], 0
    while k < len(roots):
        x, y = roots[k]
        if y == 0:
            poly = times(poly, [1.0, -x])
        else:
            poly = times(poly, [1.0, -2 * x, x * x + y * y])
            k += 1
        k += 1
    return poly


def butterworth(n, edges, kind, digital):
    w = [tangent(v) for v in edges] if digital else list(edges)
    s = analog(n, w)
    middle = w[0] * w[1] if len(w) == 2 else 0.0
    base = w[0] if kind == "low" else w[1] - w[0] if kind == "bandpass" else 1 + middle if kind == "stop" and digital else 1.0
    k = 1.0
    for _ in range(n):
        k *= base
    p = s
    if digital:
        whole, j = 1.0, 0
        while j < len(s):
            x, y = s[j]
            whole *= 1 - x if y == 0 else (1 - x) * (1 - x) + y * y
            j += 1 if y == 0 else 2
        k /= whole
        p = []
        for x, y in s:
            d = (1 - x) * (1 - x) + y * y
            p.append(((1 + x) / (1 - x), 0.0) if y == 0 else (((1 - x) * (1 + x) - y * y) / d, 2 * y / d))
    if kind == "low":
        top, zeros = ([1.0, 1.0], [(-1.0, 0.0)]) if digital else ([1.0], [])
    elif kind == "high":
        top, zeros = ([1.0, -1.0], [(1.0, 0.0)]) if digital else ([1.0, 0.0], [(0.0, 0.0)])
    elif kind == "bandpass":
        top, zeros = ([1.0, 0.0, -1.0], [(1.0, 0.0), (-1.0, 0.0)]) if digital else ([1.0, 0.0], [(0.0, 0.0)])
    elif digital:
        x, y = (1 - middle) / (1 + middle), 2 * math.sqrt(middle) / (1 + middle)
        top, zeros = [1.0, -2 * x, 1.0], [(x, y), (x, -y)]
    else:
        top, zeros = [1.0, 0.0, middle], [(0.0, math.sqrt(middle)), (0.0, -math.sqrt(middle))]
    b = [1.0]
    for _ in range(n):
        b = times(b, top)
    a = from_roots(p)
    return {"b": [0.0] * (len(a) - len(b)) + [v * k for v in b], "a": a, "z": zeros * n, "p": p, "k": k}


def forward(b, a, x, steady):
    n, out = len(b), []
    z = [v * x[0] for v in steady]
    for v in x:
        if n == 1:
            out.append(v * b[0])
            continue
        y = z[0] + b[0] * v
        for k in range(n - 2):
            z[k] = z[k + 1] + v * b[k + 1] - y * a[k + 1]
        z[n - 2] = v * b[n - 1] - y * a[n - 1]
        out.append(y)
    return out


def both_ways(b, a, x):
    n = len(b)
    pad, last = 3 * (n - 1), len(x) - 1
    level = dot2(b, [1.0] * n) / dot2(a, [1.0] * n)
    steady = [0.0] * (n - 1)
    for k in range(n - 2, -1, -1):
        steady[k] = (0.0 if k == n - 2 else steady[k + 1]) + b[k + 1] - level * a[k + 1]
    long = [2 * x[0] - x[k] for k in range(pad, 0, -1)] + x + [2 * x[last] - x[last - k] for k in range(1, pad + 1)]
    there = forward(b, a, long, steady)[::-1]
    return forward(b, a, there, steady)[::-1][pad:pad + len(x)]


def flatten(x, degree):
    n = len(x)
    before, now, out = [0.0] * n, [1.0] * n, x
    for j in range(min(degree, n - 1) + 1):
        if j:
            i2 = (j - 1) * (j - 1)
            c = 0.0 if j == 1 else i2 * (n * n - i2) / (4 * (4 * i2 - 1))
            before, now = now, [(i - (n - 1) / 2) * v - c * u for i, (v, u) in enumerate(zip(now, before))]
        s = dot2(now, out) / dot2(now, now)
        out = [v - s * q for v, q in zip(out, now)]
    return out


def rises(f, g, axis, kind="double", step="double"):
    """gradient along an axis by MATLAB's rule, found by typing calls in MATLAB R2026b (matlab_values.json): at a point
    inside, the rise between its two neighbours over the distance between them, and at each end the rise to its one
    neighbour over that distance. A distance h stands for the places h * (1:n). numpy.gradient gives the same where
    the places are evenly 1 apart (test_signal.py checks it), and weighs the two sides by their gaps otherwise.
    kind and step are the classes of the values and of the spacing: a difference stays in the class of its values, and
    with single in either the result is a single."""
    f = np.moveaxis(np.asarray(f, dtype=np.float64), axis, -1)
    n = f.shape[-1]
    near = lambda v, on: v.astype(np.float32).astype(np.float64) if on else v  # noqa: E731
    lo = np.maximum(np.arange(n) - 1, 0)
    hi = np.minimum(np.arange(n) + 1, n - 1)
    with np.errstate(all="ignore"):
        x = np.asarray(g, dtype=np.float64) if np.ndim(g) else near(np.float64(g) * np.arange(1.0, n + 1.0), step == "single")
        up = near(f[..., hi] - f[..., lo], kind == "single")
        if kind not in ("double", "single"):
            up = np.clip(up, float(np.iinfo(kind).min), float(np.iinfo(kind).max))
        out = near(up / near(x[hi] - x[lo], step == "single"), "single" in (kind, step))
    return np.moveaxis(out, -1, axis)


def gradient(values, n=2):
    """gradient(f), (f, h) and (f, hx, hy), with the class of each value."""
    def fail(code):
        return EngineError(code, "gradient")
    kinds = [v.kind if O.is_typed(v) else "double" for v in values]
    f = numbers("gradient", values[0])
    if not f.size and len(values) == 1 and n < 2:
        return [values[0] if isinstance(values[0], np.ndarray) and values[0].dtype == np.float64 else O.tidy(f)]
    if not f.size:
        raise fail("novalues")
    flat = 1 in f.shape
    if flat and len(values) > 2:
        raise fail("spacing")
    if flat and n > 1:
        raise fail("gradflat")

    def spacing(k, m):
        x = numbers("gradient", values[k])
        if x.size and 1 not in x.shape:
            raise fail("vector")
        if x.size not in (1, m):
            raise fail("spacing")
        return float(x[0, 0]) if x.size == 1 else x.reshape(-1)

    def slopes(g, axis, step):
        return O.tidy(rises(f, g, axis, kinds[0], step)) if f.shape[axis] > 1 else O.tidy(np.zeros(f.shape))
    across, down = (1, len(values) - 1) if len(values) > 1 else (None, None)
    if flat:
        return [slopes(spacing(1, f.size) if across else 1.0, 1 if f.shape[0] == 1 else 0, kinds[1] if across else "double")]
    if len(values) == 2 and O.numel(values[1]) != 1:
        raise fail("spacing")
    gaps = [(spacing(k, f.shape[axis]), axis, kinds[k]) if k else (1.0, axis, "double") for k, axis in ((across, 1), (down, 0))]
    return [slopes(*g) for g in gaps]


def bends(f, g, axis, kind="double", step="double"):
    """del2 along an axis: half of the second derivative at each point, by MATLAB's rule, found by typing calls in MATLAB
    R2026b (matlab_values.json). At a point inside it is the change of the slope over the distance between its two
    neighbours, and an end lies on the straight line through the two next to it. The rest as in rises."""
    f = np.moveaxis(np.asarray(f, dtype=np.float64), axis, -1)
    n = f.shape[-1]
    if n < 3:
        return np.zeros(np.moveaxis(f, -1, axis).shape)
    near, fit, gap = (lambda v, on=on: v.astype(np.float32).astype(np.float64) if on else v
                      for on in ("single" in (kind, step), kind == "single", step == "single"))
    with np.errstate(all="ignore"):
        x = np.asarray(g, dtype=np.float64) if np.ndim(g) else gap(np.float64(g) * np.arange(1.0, n + 1.0))
        h = gap(np.diff(x))
        slope = near(fit(np.diff(f)) / h)
        out = np.zeros(f.shape)
        out[..., 1:-1] = near(near(np.diff(slope)) / gap(h[1:] + h[:-1]))

        def end(a, b, g, w):
            return near(near(near(a * gap(g + w)) / w) - near(near(b * g) / w))
        if n == 3:
            out[..., 0] = out[..., 2] = out[..., 1]
        else:
            out[..., 0] = end(out[..., 1], out[..., 2], h[0], h[1])
            out[..., -1] = end(out[..., -2], out[..., -3], h[-1], h[-2])
    return np.moveaxis(out, -1, axis)


def del2(values):
    """del2(U), (U, h) and (U, hx, hy): the mean of the bends along the two axes."""
    def fail(code):
        return EngineError(code, "del2")
    kinds = [v.kind if O.is_typed(v) else "double" for v in values]
    f = np.atleast_2d(values[0]) if O.is_complex(values[0]) else numbers("del2", values[0])
    if not f.size:
        raise fail("novalues")
    flat = 1 in f.shape
    if not flat and len(values) == 2 and O.numel(values[1]) != 1:
        raise fail("spacing")

    def spacing(k, m):
        if k >= len(values):
            return 1.0, "double"
        x = numbers("del2", values[k])
        if x.size and 1 not in x.shape:
            raise fail("vector")
        if x.size not in (1, m):
            raise fail("spacing")
        return (float(x[0, 0]) if x.size == 1 else x.reshape(-1)), kinds[k]
    across = spacing(1, f.size if flat else f.shape[1])
    down = across if flat else spacing(2 if len(values) > 2 else 1, f.shape[0])

    def quarter(v):
        if flat:
            axis = 1 if f.shape[0] == 1 else 0
            return bends(v, across[0], axis, kinds[0], across[1]) / 2
        out = bends(v, down[0], 0, kinds[0], down[1]) + bends(v, across[0], 1, kinds[0], across[1])
        single = "single" in (kinds[0], across[1], down[1])
        near = (lambda t: t.astype(np.float32).astype(np.float64)) if single else (lambda t: t)
        with np.errstate(all="ignore"):
            return near(near(out) / 2)
    if not np.iscomplexobj(f):
        return [O.tidy(quarter(f))]
    out = np.zeros(f.shape, dtype=np.complex128)
    out.real, out.imag = quarter(f.real), quarter(f.imag)
    return [O.narrow(out)]


def run(name, values, n):
    def fail(code):
        return EngineError(code, name)

    def real(v):
        return numbers(name, v)

    def any_number(v):
        return np.atleast_2d(v) if O.is_complex(v) else real(v)

    def vector(v):
        x = real(v)
        if x.size and 1 not in x.shape:
            raise fail("vector")
        return [float(t) for t in x.reshape(-1)]

    def finite(v):
        x = vector(v)
        if not x:
            raise fail("novalues")
        if not all(math.isfinite(t) for t in x):
            raise fail("finite")
        return x

    def one(v):
        x = real(v)
        return float(x.reshape(-1)[0]) if x.size == 1 else NAN

    def like(v, x):
        s = np.shape(v)
        return O.tidy(np.array(x, dtype=np.float64).reshape((-1, 1) if len(s) == 2 and s[1] == 1 and s[0] > 1 else (1, -1)))

    def pairs(x, upright=False):
        out = np.zeros(len(x), dtype=np.complex128)
        out.real, out.imag = [v[0] for v in x], [v[1] for v in x]
        return O.narrow(out.reshape((-1, 1) if upright else (1, -1)))

    def dimension(v):
        d = one(v)
        if d not in (1, 2):
            raise fail("dim")
        return int(d)

    def above(v):
        # A dimension above 2 has one place in every array here, so there is nothing to move or to unwrap.
        d = one(v)
        return d > 2 and float(d).is_integer()

    def lanes(v, dim, f):
        out = np.array(v, dtype=np.float64)
        for k in range(v.shape[2 - dim]):
            at = (slice(None), k) if dim == 1 else (k, slice(None))
            got = f([float(t) for t in v[at]])
            if len(got):
                out[at] = got
        return O.tidy(out)

    NAN = math.nan
    def word_in(v, allowed):
        """The one word of a list that starts with these letters, as MATLAB takes them. None for none, or for two."""
        start = (word(v) or "").lower()
        found = [full for full in allowed if start and full.startswith(start)]
        return found[0] if len(found) == 1 or start in found else None
    arg = lambda k: values[k] if len(values) > k else np.zeros((0, 0))  # noqa: E731
    first = lambda v: 1 if v.shape[0] != 1 else 2  # noqa: E731
    lower = lambda v: (word(v) or "").lower()  # noqa: E731
    whole = lambda v: math.isfinite(v) and v == math.floor(v)  # noqa: E731
    with np.errstate(all="ignore"):
        if name == "polyder":
            # A matrix gives its values down the columns, as MATLAB.
            a, *more = ([float(t) for t in real(v).reshape(-1, order="F")] for v in values)
            b = more[0] if more else [1.0]
            if not a or not b:
                if n > 1:
                    raise fail("novalues")
                return [0.0]
            if n < 2:
                if all(map(math.isfinite, a + b)):
                    return [O.tidy(np.array([strip(derivative(times(a, b)))]))]
                # a' b + a b', where the derivative of a constant is 0, and 0 times NaN or Inf is NaN.
                m = max(1, len(a) + len(b) - 2)
                p, q = (([0.0] * m + v)[-m:] for v in (times(derivative(a) or [0.0], b), times(a, derivative(b) or [0.0])))
                return [O.tidy(np.array([strip([x + y for x, y in zip(p, q)])]))]
            x, y = times(derivative(a) or [0.0], b), times(a, derivative(b) or [0.0])
            m, d = max(len(x), len(y)), times(b, b)
            if not any(d):
                raise fail("firstzero")
            q = np.subtract([0.0] * (m - len(x)) + x, [0.0] * (m - len(y)) + y)
            return [O.tidy(np.array([strip(list(q))])), O.tidy(np.array([strip(d)]))]
        if name == "polyint":
            p = vector(values[0])
            # The polynomial is a row, as MATLAB asks.
            if len(p) > 1 and O.as2d(values[0]).shape[0] != 1:
                raise fail("rowvec")
            k = one(values[1]) if len(values) > 1 else 0.0
            if len(values) > 1 and O.numel(values[1]) > 1:
                raise fail("polyconst")
            out = np.polyint(np.array(p, dtype=np.float64), k=k).reshape(1, -1) if p else np.array([[k]])
            # [] as the constant leaves its place out, as MATLAB.
            return [O.tidy(out[:, :-1] if len(values) > 1 and none(values[1]) else out)]
        if name == "deconv":
            y, h = vector(values[0]), vector(values[1])
            if not h:
                raise fail("novalues")
            if h[0] == 0:
                raise fail("firstzero")
            if not math.isfinite(h[0]):
                raise fail("finite")
            return [like(values[0], x) for x in divide(y, h)]
        if name == "residue":
            if len(values) == 3:
                lists = []
                for v in values:
                    x = any_number(v)
                    if x.size and 1 not in x.shape:
                        raise fail("vector")
                    x = x.reshape(-1).astype(np.complex128)
                    if not np.isfinite(x).all():
                        raise fail("finite")
                    lists.append([(float(t.real), float(t.imag)) for t in x])
                r, p, k = lists
                if len(r) != len(p):
                    raise fail("polecount")
                if len(p) > 200:
                    raise fail("polylong")
                # As MATLAB, the zeros at the start of k do not count.
                lead = next((i for i, v in enumerate(k) if v != (0.0, 0.0)), len(k))
                k = k[lead:]
                if not p and not k:
                    return [0.0, 1.0]
                return [pairs(x) for x in together(r, p, k)]
            b, a = strip(finite(values[0])), None
            a = strip(finite(values[1]))
            if a[0] == 0:
                raise fail("firstzero")
            if len(a) > 200:
                raise fail("polylong")
            try:
                found = np.atleast_2d(eigen_ref.roots(np.array([a]))).reshape(-1).astype(np.complex128)
            except eigen_ref.EigenError as e:
                raise fail(e.code) from e
            r, p, k = fractions(b, a, [(float(t.real), float(t.imag)) for t in found])
            empty = np.zeros((0, 0))
            return [pairs(r, True) if r else empty, pairs(p, True) if p else empty, O.tidy(np.array([k])) if k else empty]
        if name == "gradient":
            return gradient(values, n)
        if name == "del2":
            return del2(values)
        if name in ("fftshift", "ifftshift"):
            x = values[0] if O.is_logical(values[0]) or O.is_str(values[0]) else values[0].v if O.is_box(values[0]) else any_number(values[0])
            if len(values) > 1 and above(values[1]):
                return [values[0]]
            axes = (dimension(values[1]) - 1,) if len(values) > 1 else (0, 1)
            if O.is_box(values[0]) or O.is_str(values[0]):
                import sets_ref
                return [sets_ref.moved(values[0], lambda m: getattr(np.fft, name)(m, axes=axes))]
            return [O.tidy(getattr(np.fft, name)(x, axes=axes)) if x.size else values[0]]
        if name in ("fft2", "ifft2"):
            values, how = list(values), "nonsymmetric"
            if name == "ifft2" and len(values) > 1 and (O.is_char(values[-1]) or O.is_str(values[-1])):
                how = word_in(values.pop(), ("symmetric", "nonsymmetric"))
                if how is None:
                    raise fail("ifftopt")
            x = any_number(values[0])
            if len(values) == 2:
                raise fail("fft2size")
            if len(values) > 3:
                raise fail("ifftopt")
            if len(values) == 3:
                values[1:] = [O.tidy(real(v)) for v in values[1:]]
            elif not x.size:
                return [O.tidy(x)]
            m, k = values[1:] if len(values) == 3 else x.shape
            if any(O.is_mat(v) or not float(v).is_integer() or not 1 <= v <= O.MAX for v in (m, k)):
                raise fail("integer")
            if m * k > O.MAX:
                raise fail("big")
            m, k = int(m), int(k)
            z = np.zeros((m, k), dtype=np.complex128)
            r, c = min(m, x.shape[0]), min(k, x.shape[1])
            z[:r, :c] = O.pack_complex(np.real(x), np.imag(x))[:r, :c]

            def twin(a):
                """The conjugate of the value at (-i, -j), counted round the ends, in the place (i, j)."""
                turned = a[(-np.arange(m)) % m][:, (-np.arange(k)) % k]
                return O.pack_complex(turned.real, -turned.imag)

            def halve(a):
                """The second value of each pair, down the columns, from the first one, conjugated."""
                place = np.arange(m)[:, None] + m * np.arange(k)[None, :]
                other = place[(-np.arange(m)) % m][:, (-np.arange(k)) % k]
                out = np.where(place <= other, a, twin(a))
                return O.pack_complex(out.real, np.where(place == other, 0.0, out.imag))
            if how == "symmetric":
                z = halve(z)
            real_input = not np.any(z.imag != 0)
            other = twin(z)
            even = how == "symmetric" or bool(np.all((z.real == other.real) & (z.imag == other.imag)))
            try:
                first = fourier_ref.fourier(name[:-1], [z, m, 1])
                out = np.atleast_2d(np.asarray(fourier_ref.fourier(name[:-1], [first, k, 2]), dtype=np.complex128))
            except fourier_ref.FourierError as e:
                raise fail(e.code) from e
            out = halve(out) if real_input else out
            return [O.tidy(out.real.copy()) if even else O.narrow(out)]
        if name == "xcorr":
            rest, scale = list(values[1:]), "none"
            if rest and word(rest[-1]) is not None:
                scale = word_in(rest.pop(), ("none", "biased", "unbiased", "normalized", "coeff"))
            scale = "normalized" if scale == "coeff" else scale
            if scale is None or len(rest) > 2:
                raise fail("corropt")
            wide = real(values[0])
            if min(wide.shape) > 1:
                # Every column with every column, each pair in a column of the result.
                if len(rest) > 1 or (rest and real(rest[0]).size != 1):
                    raise fail("corropt")
                height, width = wide.shape
                if width * width * (2 * height - 1) > MAX:
                    raise fail("big")
                pairs_ = [run(name, [wide[:, [i]], wide[:, [j]], *rest, O._one_text(scale)], 2) for i in range(width) for j in range(width)]
                return [O.tidy(np.hstack([O.as2d(r) for r, _ in pairs_])), pairs_[0][1]]
            x = vector(values[0])
            y = x
            if rest and (len(rest) == 2 or real(rest[0]).size != 1):
                y = vector(rest.pop(0))
            if not x and len(values) == 1:
                return [values[0], np.zeros((0, 0))]
            if not x and not y:
                raise fail("novalues")
            m = max(len(x), len(y))
            most = abs(one(rest[0])) if rest else m - 1
            if not whole(most):
                raise fail("maxlag")
            most = int(most)
            if scale != "none" and len(x) != len(y):
                raise fail("corrlen")
            if 2 * most + 1 > MAX or (2 * most + 1) * min(len(x), len(y)) > WORK:
                raise fail("big")
            over = math.sqrt(dot2(x, x) * dot2(y, y)) if scale == "normalized" else 1.0
            r = []
            for lag in range(-most, most + 1):
                start = max(0, -lag)
                stop = max(start, min(len(y), len(x) - lag))
                s = dot2(x[start + lag:stop + lag], y[start:stop]) if stop > start else 0.0
                if abs(lag) >= m:
                    r.append(0.0)
                elif scale == "unbiased":
                    r.append(div(s, m - abs(lag)))
                else:
                    r.append(s / m if scale == "biased" else div(s, over) if scale == "normalized" else s)
            # One value with a vector gives a column, as MATLAB.
            first = O.tidy(np.array(r, dtype=np.float64).reshape(-1, 1)) if len(x) == 1 and len(r) > 1 else like(values[0], r)
            return [first, O.tidy(np.arange(-most, most + 1, dtype=np.float64).reshape(1, -1))]
        if name in ("hann", "hamming"):
            # The length is rounded, and [] is 0, as MATLAB.
            m = 0.0 if none(values[0]) else one(values[0])
            if not math.isfinite(m) or m < 0:
                raise fail("winlen")
            m = math.floor(m + 0.5)
            if m > MAX:
                raise fail("big")
            how = "symmetric" if none(arg(1)) or O.is_char(arg(1)) and not O.numel(arg(1)) else word_in(values[1], ("symmetric", "periodic"))
            if how is None:
                raise fail("winopt")
            over = m if how == "periodic" else m - 1
            if m == 1:
                return [1.0]
            c = [fourier_ref.turn(k, over)[0] for k in range(m)]
            w = [0.54 - 0.46 * v for v in c] if name == "hamming" else [0.5 - 0.5 * v if v < 0.5 else fourier_ref.turn(k, 2 * over)[1] ** 2 for k, v in enumerate(c)]
            return [O.tidy(np.array(w, dtype=np.float64).reshape(-1, 1))]
        if name == "butter":
            order = one(values[0])
            if not whole(order) or not 1 <= order <= 100:
                raise fail("butterorder")
            words = [lower(v) for v in values[2:]]
            digital = not words or words[-1] != "s"
            if not digital:
                words.pop()
            w = vector(values[1])
            pair = len(w) == 2
            if len(words) > 1 or (words and words[0] not in (("bandpass", "stop") if pair else ("low", "high"))):
                raise fail("buttertype")
            if len(w) not in (1, 2) or not all(0 < v < (1 if digital else math.inf) for v in w) or (pair and not w[0] < w[1]):
                raise fail("butterfreq" if digital else "butteranalog")
            f = butterworth(int(order), w, words[0] if words else "bandpass" if pair else "low", digital)
            if n < 3:
                return [O.tidy(np.array([f["b"]])), O.tidy(np.array([f["a"]]))]
            return [pairs(f["z"], True) if f["z"] else np.zeros((0, 1)), pairs(f["p"], True), f["k"]]
        if name == "freqz":
            def coefficients(v):
                x = any_number(v)
                if x.size and 1 not in x.shape:
                    raise fail("vector")
                if np.isinf(x.real).any():
                    raise fail("finite")
                return [complex(t) for t in x.reshape(-1)], O.is_complex(v)
            (b, bi), (a, ai), rest = coefficients(values[0]), coefficients(values[1]), list(values[2:])
            grid = rest.pop(0) if rest and word(rest[0]) is None else np.zeros((0, 0))
            circle_ = False
            if rest and word(rest[0]) is not None:
                if word_in(rest.pop(0), ("whole",)) is None:
                    raise fail("freqopt")
                circle_ = True
            rate = one(rest.pop(0)) if rest else None
            if rest or (rate is not None and not 0 < rate < math.inf):
                raise fail("freqopt")
            places = [512.0] if none(grid) else vector(grid)
            if len(places) == 1:
                if not whole(places[0]) or places[0] < 1:
                    raise fail("freqopt")
                if places[0] > MAX:
                    raise fail("big")
                count = int(places[0])
                den = count if circle_ else 2 * count
                w = list(np.linspace(0, (2 * math.pi if circle_ else math.pi) if rate is None else rate if circle_ else rate / 2, count, endpoint=False))
                angle = lambda k, j: fourier_ref.turn(k * j % den, den)  # noqa: E731
            else:
                if circle_ or not places:
                    raise fail("freqopt")
                w = places
                x = w if rate is None else [2 * math.pi * v / rate for v in w]
                if not all(abs(v) * max(len(a) - 1, len(b) - 1, 1) <= 1e6 for v in x):
                    raise fail("freqrange")
                angle = lambda k, j: circle(x[k] * j)  # noqa: E731
            if len(w) * (len(a) + len(b)) > WORK / 10:
                raise fail("big")

            def total(p, k, both):
                at = [angle(k, j) for j in range(len(p))]
                c, s, x, y = [v[0] for v in at], [v[1] for v in at], [v.real for v in p], [v.imag for v in p]
                out = (dot2(x, c), -dot2(x, s))
                return (out[0] + dot2(y, s), out[1] + dot2(y, c)) if both else out
            # Frequencies given in a row give rows, as MATLAB. A count of points gives columns.
            flat = len(places) > 1 and np.shape(grid)[0] == 1
            return [pairs([cdiv(total(b, k, bi), total(a, k, ai)) for k in range(len(w))], not flat),
                    O.tidy(np.array(w, dtype=np.float64).reshape((1, -1) if flat else (-1, 1)))]
        if name == "filtfilt":
            if any(O.is_char(v) for v in values):
                raise fail("text")
            if any(none(v) for v in values):
                return [np.zeros((0, 0))]
            b, a = finite(values[0]), finite(values[1])
            if a[0] == 0:
                raise fail("firstzero")
            m = max(len(b), len(a))
            if a[0] != 1:
                b, a = [v / a[0] for v in b], [v / a[0] for v in a]
            b, a = b + [0.0] * (m - len(b)), a + [0.0] * (m - len(a))
            x = real(values[2])
            dim = first(x)
            if x.shape[dim - 1] <= 3 * (m - 1) or not x.size:
                raise fail("filtlen")
            if dot2(a, [1.0] * m) == 0:
                raise fail("filtsum")
            return [lanes(x, dim, lambda v: both_ways(b, a, v))]
        if name == "detrend":
            x = real(values[0])
            how = word(values[1]) if len(values) > 1 else "linear"
            degree = one(values[1]) if how is None else {"constant": 0, "linear": 1}.get(how.lower(), NAN)
            if not whole(degree) or not 0 <= degree <= 20:
                raise fail("detrendn")
            return [lanes(x, first(x), lambda v: flatten(v, int(degree)) if v else v)]
        x = real(values[0])
        # NaN counts as pi, as MATLAB.
        given = arg(1)
        jump = math.pi if none(given) or (O.is_char(given) and not given.size) else one(given)
        jump = math.pi if math.isnan(jump) and O.numel(given) == 1 else jump
        if math.isnan(jump):
            raise fail("jump")
        if len(values) > 2 and above(values[2]):
            return [O.tidy(x)]
        dim = dimension(values[2]) if len(values) > 2 else first(x)
        # A value that is not finite stays, and numpy.unwrap takes the others of its lane, as MATLAB's unwrap does.
        def lane(v):
            out, ok = v.copy(), np.isfinite(v)
            out[ok] = np.unwrap(v[ok], discont=max(jump, math.pi))
            return out
        return [O.tidy(np.apply_along_axis(lane, dim - 1, x)) if x.size else O.tidy(x)]
