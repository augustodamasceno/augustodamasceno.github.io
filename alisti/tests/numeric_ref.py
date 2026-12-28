#!/usr/bin/env python3
"""
  Alisti Numeric Reference

  Copyright (c) 2026, Augusto Damasceno.
  All rights reserved.

  SPDX-License-Identifier: BSD-2-Clause
"""

__author__ = "Augusto Damasceno"
__version__ = "0.1"
__copyright__ = "Copyright (c) 2026, Augusto Damasceno."
__license__ = "BSD-2-Clause"

# The numerical methods of alisti/src/numeric.js, step by step with Python doubles, for oracle.py and
# test_numeric.py. polyval is Horner's rule from p(1), as MATLAB and as numpy.polyval on finite values, and interp1 is numpy.interp itself. The others repeat the steps of
# numeric.js, in the same order: Python floats are IEEE 754 doubles with no FMA, as JavaScript numbers, so each
# step rounds the same way. Python's / raises on 0 and its max treats NaN by place, so div, jmax and jmin follow
# JavaScript instead. test_numeric.py checks these steps against the exact values.

import functools
import math

import numpy as np

import eigen_ref

EPS = 2.0 ** -52


class NumericError(Exception):
    def __init__(self, code):
        super().__init__(code)
        self.code = code


def div(a, b):
    with np.errstate(all="ignore"):
        return float(np.float64(a) / np.float64(b))


def _power_of_ten(n):
    """10^n as numpy.round builds it (power_of_ten in numpy/_core/src/multiarray/calculation.c): exact up to 1e8, then
    1e9 times 10, once per step."""
    if n < 9:
        return float(10 ** n)
    r = 1e9
    for _ in range(9, n):
        r *= 10.0
        if r == math.inf:
            break
    return r


def round_away(x, n=0):
    """round(x, n) as MATLAB documents it: the nearest whole number, and a tie goes away from 0 (round(2.5) is 3).
    numpy.round sends a tie to the even neighbour, so the rule is written with NumPy's functions: the whole part by
    numpy.trunc, and one more, with the sign of x, when what is left is 0.5 or more. What is left is exact. With n
    digits the scaling is numpy.round's: x * 10^n, rounded, / 10^n, or x / 10^-n and * 10^-n when n is negative.
    Takes a double, a single or an array of them. test_functions.py checks that it is numpy.round where there is no
    tie."""
    x = np.asarray(x)
    kind = x.dtype if x.dtype == np.float32 else np.float64
    x = x.astype(kind)
    n = int(n)

    def near(v):
        whole = np.trunc(v)
        return whole + np.copysign((np.abs(v - whole) >= 0.5).astype(kind), v)

    with np.errstate(all="ignore"):
        if n == 0:
            out = near(x)
        elif n > 0:
            f = kind(_power_of_ten(n))
            out = near(x * f) / f
        else:
            f = kind(_power_of_ten(-n))
            out = near(x / f) * f
    return out if out.ndim else out[()]


def atan2(y, x):
    """atan2 as MATLAB: numpy.arctan2, but 0 when both values are zeros of any sign (C gives pi or -pi for a -0 x,
    and -0 for a -0 y)."""
    with np.errstate(all="ignore"):
        out = np.where((np.asarray(y) == 0) & (np.asarray(x) == 0), 0.0, np.arctan2(y, x))
    return out if out.ndim else np.float64(out)


def hypot(x, y):
    """hypot as MATLAB: numpy.hypot, but NaN when a value is NaN (C gives inf for an infinite value beside a NaN)."""
    with np.errstate(all="ignore"):
        out = np.where(np.isnan(x) | np.isnan(y), np.nan, np.hypot(x, y))
    return out if out.ndim else np.float64(out)


def near_whole(x, y, kind=np.float64):
    """MATLAB's rule for mod and rem: True where y is not whole and the quotient x / y, rounded to kind, is within
    one unit in the last place of a whole number. There the remainder is 0. Found by typing pairs in MATLAB R2026b
    (matlab_values.json)."""
    x = np.asarray(x, dtype=np.float64)
    y = np.asarray(y, dtype=np.float64)
    with np.errstate(all="ignore"):
        q = (x / y).astype(kind).astype(np.float64)
        return (y != np.floor(y)) & np.isfinite(x) & np.isfinite(y) & (np.abs(q - np.round(q)) <= np.finfo(kind).eps * np.abs(q))


def mod(x, y, kind=np.float64):
    """mod as MATLAB: numpy.mod, but mod(x, 0) is x, and 0 with the sign of y where near_whole says so."""
    with np.errstate(all="ignore"):
        xs, ys = np.broadcast_arrays(np.asarray(x, dtype=np.float64), np.asarray(y, dtype=np.float64))
        out = np.where(near_whole(xs, ys, kind), np.copysign(0.0, ys), np.where(ys == 0, xs, np.mod(xs, ys)))
    return out if out.ndim else np.float64(out)


def rem(x, y, kind=np.float64):
    """rem as MATLAB: numpy.fmod, but 0 with the sign of x where near_whole says so."""
    with np.errstate(all="ignore"):
        xs, ys = np.broadcast_arrays(np.asarray(x, dtype=np.float64), np.asarray(y, dtype=np.float64))
        out = np.where(near_whole(xs, ys, kind), np.copysign(0.0, xs), np.fmod(xs, ys))
    return out if out.ndim else np.float64(out)


def jmax(a, b):
    """JavaScript's Math.max: NaN when one is NaN, and 0 for 0 and -0."""
    return math.nan if math.isnan(a) or math.isnan(b) else a + b if a == b == 0 else max(a, b)


def jmin(a, b):
    return math.nan if math.isnan(a) or math.isnan(b) else -(-a - b) if a == b == 0 else min(a, b)


def col_values(v):
    """The values of v down the columns, as MATLAB orders them."""
    return [float(x) for x in np.asarray(v, dtype=np.float64).reshape(np.shape(v) or (1, 1)).flatten(order="F")] \
        if isinstance(v, np.ndarray) else [float(v)]


def is_vec(v):
    return not isinstance(v, np.ndarray) or v.shape[0] == 1 or v.shape[1] == 1


def is_col(v):
    return isinstance(v, np.ndarray) and v.shape[1] == 1 and v.shape[0] > 1


def rows_of(v):
    return [[float(x) for x in r] for r in v] if isinstance(v, np.ndarray) else [[float(v)]]


def mat(rows, r=None, c=None):
    r = len(rows) if r is None else r
    c = (len(rows[0]) if rows else 0) if c is None else c
    return np.array(rows, dtype=np.float64).reshape(r, c)


def dot2(xs, ys):
    split = 134217729.0
    s = c = 0.0
    for x, y in zip(xs, ys):
        p = x * y
        t = s + p
        z = t - s
        ca = split * x
        ah = ca - (ca - x)
        al = x - ah
        cb = split * y
        bh = cb - (cb - y)
        bl = y - bh
        e = ((ah * bh - p) + ah * bl + al * bh) + al * bl
        c += ((s - (t - z)) + (p - z)) + (e if math.isfinite(e) else 0.0)
        s = t
    return s + c if math.isfinite(s) else s


def pairwise(d):
    """NumPy's pairwise sum, as data.js pairwise."""
    n = len(d)
    if n < 8:
        res = 0.0
        for x in d:
            res += x
        return res
    if n <= 128:
        r = list(d[:8])
        i = 8
        while i < n - n % 8:
            for j in range(8):
                r[j] += d[i + j]
            i += 8
        res = ((r[0] + r[1]) + (r[2] + r[3])) + ((r[4] + r[5]) + (r[6] + r[7]))
        while i < n:
            res += d[i]
            i += 1
        return res
    half = n // 2
    half -= half % 8
    return pairwise(d[:half]) + pairwise(d[half:])


def ccol_values(v):
    """The values of v down the columns, as pairs (re, im)."""
    if isinstance(v, np.ndarray):
        return [(float(z.real), float(z.imag)) for z in np.asarray(v, dtype=np.complex128).flatten(order="F")]
    z = complex(v)
    return [(z.real, z.imag)]


def _fma(x, y, z):
    """x * y + z rounded once. math.fma raises where the result is NaN or infinite: there the plain steps give it."""
    try:
        return math.fma(x, y, z)
    except (ValueError, OverflowError):
        with np.errstate(all="ignore"):
            return float(np.float64(x) * np.float64(y) + np.float64(z))


def times(a, b, fused=False):
    """a * b of complex128 arrays, as complex.js: each part from two products of doubles and one sum (mulPlain), or
    with the second product and the sum fused when fused is true (mul). NumPy has both loops: the fused one is its
    vector loop, which runs in prod down the columns of a matrix with more than one column and in cumprod of two
    values. numpy.multiply picks one by the shape, so the steps are written here."""
    a, b = np.broadcast_arrays(np.asarray(a, dtype=np.complex128), np.asarray(b, dtype=np.complex128))
    out = np.empty(a.shape, dtype=np.complex128)
    with np.errstate(all="ignore"):
        if fused:
            flat = [(_fma(p.real, q.real, -(p.imag * q.imag)), _fma(p.real, q.imag, p.imag * q.real))
                    for p, q in zip(a.reshape(-1).tolist(), b.reshape(-1).tolist())]
            out.real = np.array([f[0] for f in flat], dtype=np.float64).reshape(a.shape)
            out.imag = np.array([f[1] for f in flat], dtype=np.float64).reshape(a.shape)
        else:
            out.real = a.real * b.real - a.imag * b.imag
            out.imag = a.real * b.imag + a.imag * b.real
    return out


def lined(op, x, y, out, power=None):
    """MATLAB's rule for a complex product ("mul"), quotient ("div") or power ("pow") with a part that is not finite, or
    a quotient by 0, as arithmetic.js lined. A value is real when its imaginary part is 0 and imaginary when its real
    part is 0; the parts that are 0 stay out of the result, so Inf * 1i is 0 + Inf i. Found by typing cases in MATLAB
    R2026b (matlab_values.json). out is NumPy's result of x op y: it comes back with those cases replaced, and it is
    NumPy's own wherever every part is finite. power(a, u): the real power, for "pow"."""
    x, y = np.broadcast_arrays(np.asarray(x, dtype=np.complex128), np.asarray(y, dtype=np.complex128))
    out = np.array(np.broadcast_to(np.asarray(out, dtype=np.complex128), x.shape))
    a, b, u, v = x.real, x.imag, y.real, y.imag
    odd = ~(np.isfinite(a) & np.isfinite(b) & np.isfinite(u) & np.isfinite(v))
    if op == "div":
        odd = odd | ((u == 0) & (v == 0))
    if not odd.any():
        return out
    zero = np.zeros(x.shape)
    with np.errstate(all="ignore"):
        if op == "pow":
            whole = np.isfinite(u) & (u == np.floor(np.where(np.isfinite(u), u, 0.0)))
            on = odd & (b == 0) & (v == 0) & (np.isnan(a) | np.isnan(u) | (a >= 0) | whole)
            cases = [(on, np.asarray(power(np.where(on, a, 1.0), np.where(on, u, 1.0)), dtype=np.float64).reshape(x.shape), zero)]
        else:
            ra, ia, ga = b == 0, (b != 0) & (a == 0), (b != 0) & (a != 0)
            ru, iu, gu = v == 0, (v != 0) & (u == 0), (v != 0) & (u != 0)
            nx, ny = np.isnan(a) | np.isnan(b), np.isnan(u) | np.isnan(v)
            if op == "div":
                cases = [(ra & ru, a / u, zero), (ia & ru, zero, b / u), (ga & ru, a / u, b / u),
                         (ra & iu, zero, -(a / v)), (ia & iu, b / v, zero), (ga & iu, b / v, -(a / v))]
            else:
                cases = [(ra & ru, a * u, zero), (ra & iu, zero, a * v), (ia & ru, zero, b * u), (ia & iu, -(b * v), zero),
                         (ra & gu & (a != 0) & ~ny, a * u, a * v), (ia & gu & ~ny, -(b * v), b * u),
                         (ga & ru & (u != 0) & ~nx, a * u, b * u), (ga & iu & ~nx, -(b * v), a * v)]
    for on, re, im in cases:
        on = on & odd
        out.real[on] = re[on]
        out.imag[on] = im[on]
    return out


def polyval(p, x):
    """Horner's rule from y = p(1), as MATLAB: polyval([1 0 -1], Inf) is Inf. numpy.polyval starts at y = 0, and
    0 * Inf is NaN; at a finite x the two give the same double (test_numeric.py checks it). No coefficients: 0.
    With complex values each step is NumPy's complex product, but for a part that is not finite (lined)."""
    none = isinstance(p, np.ndarray) and p.size == 0 and p.dtype.kind in "fc"
    if not none and not is_vec(p):
        raise NumericError("vector")
    with np.errstate(all="ignore"):
        if not none and (is_cx(p) or is_cx(x)):
            pc = [complex(*t) for t in ccol_values(p)]
            xs = np.asarray(x, dtype=np.complex128)
            y = np.full(xs.shape, pc[0], dtype=np.complex128)
            for c in pc[1:]:
                y = lined("mul", y, xs, y * xs) + c
            return y
        ps = [0.0] if none else col_values(p)
        xs = np.asarray(x, dtype=np.float64)
        y = np.full(xs.shape, ps[0], dtype=np.float64)
        for c in ps[1:]:
            y = y * xs + c
    return y


def interp1(x, v, xq, method=None):
    if method is not None and method != "linear":
        raise NumericError("method")
    if is_cx(x) or is_cx(xq):
        raise NumericError("complex")
    if not is_vec(x) or not is_vec(v):
        raise NumericError("vector")
    xs0, vs0 = col_values(x), [t[0] for t in ccol_values(v)]
    if len(xs0) != len(vs0):
        raise NumericError("interplen")
    if len(xs0) < 2:
        raise NumericError("interpfew")
    if not all(math.isfinite(t) for t in xs0):
        raise NumericError("interpx")
    order = sorted(range(len(xs0)), key=lambda i: (xs0[i], i))
    xs, fs = [xs0[i] for i in order], [vs0[i] for i in order]
    if any(not xs[i] > xs[i - 1] for i in range(1, len(xs))):
        raise NumericError("interpx")
    if is_cx(v):
        # NumPy itself: numpy.interp with complex fp, NaN outside.
        gs = [complex(*ccol_values(v)[i]) for i in order]
        with np.errstate(all="ignore"):
            return np.interp(np.asarray(xq, dtype=np.float64), np.array(xs), np.array(gs, dtype=np.complex128),
                             left=np.nan, right=np.nan)
    with np.errstate(all="ignore"):
        return np.interp(np.asarray(xq, dtype=np.float64), np.array(xs), np.array(fs), left=np.nan, right=np.nan)


def conv(u, v, shape="full"):
    if shape not in ("full", "same", "valid"):
        raise NumericError("convshape")
    if not is_vec(u) or not is_vec(v):
        raise NumericError("vector")
    a, b = ccol_values(u), ccol_values(v)
    if not a or not b:
        # With an empty vector the result is zeros, of the length MATLAB R2026b gives (matlab_values.json): 'full' the
        # largest of nu + nv - 1, nu and nv; 'same' nu; 'valid' max(nu - max(nv - 1, 0), 0). 0×1 is a column here.
        nu, nv = len(a), len(b)
        n = max(nu + nv - 1, nu, nv) if shape == "full" else nu if shape == "same" else max(nu - max(nv - 1, 0), 0)
        column = lambda x: np.ndim(x) == 2 and np.shape(x)[1] == 1 and np.shape(x)[0] != 1  # noqa: E731
        down = column(u) and column(v) if shape == "full" else column(u)
        return np.zeros((n, 1) if down else (1, n))
    if shape != "full":
        # The part of the whole convolution that numpy.convolve gives for 'valid', and conv2 for 'same', along u.
        full = np.asarray(conv(u, v)).reshape(-1)
        start = len(b) // 2 if shape == "same" else len(b) - 1
        part = full[start:start + (len(a) if shape == "same" else max(len(a) - len(b) + 1, 0))]
        return part.reshape(-1, 1) if is_col(u) else part.reshape(1, -1)
    both = is_col(u) and (is_col(v) or len(b) == 1) or is_col(v) and len(a) == 1
    if is_cx(u) or is_cx(v):
        out = []
        for k in range(len(a) + len(b) - 1):
            xs, yr, yi = [], [], []
            for i in range(max(0, k - len(b) + 1), min(k, len(a) - 1) + 1):
                br, bi = b[k - i]
                xs += [a[i][0], a[i][1]]
                yr += [br, -bi]
                yi += [bi, br]
            out.append((dot2(xs, yr), dot2(xs, yi)))
        return cmat([[t] for t in out]) if both else cmat([out])
    a, b = [t[0] for t in a], [t[0] for t in b]
    out = []
    for k in range(len(a) + len(b) - 1):
        idx = range(max(0, k - len(b) + 1), min(k, len(a) - 1) + 1)
        out.append(dot2([a[i] for i in idx], [b[k - i] for i in idx]))
    return mat([[t] for t in out]) if both else mat([out])


def conv2(a, b, shape="full"):
    """conv2(A, B, shape) as numeric.js: each value one Dot2 over A(p, q) B(i - p, j - q), p then q in order."""
    if shape not in ("full", "same", "valid"):
        raise NumericError("convshape")
    x, y = (np.asarray(v, dtype=np.float64).reshape(np.shape(v) or (1, 1)) if isinstance(v, np.ndarray)
            else np.array([[float(v)]]) for v in (a, b))
    (ma, na), (mb, nb) = x.shape, y.shape
    if not ma or not na or not mb or not nb:
        # An empty A or B gives zeros, of the size MATLAB R2026b gives (matlab_values.json).
        size = ((max(ma + mb - 1, ma, mb), max(na + nb - 1, na, nb)) if shape == "full" else (ma, na) if shape == "same"
                else (max(ma - max(mb - 1, 0), 0), max(na - max(nb - 1, 0), 0)))
        if size[0] * size[1] > 1000000:
            raise NumericError("big")
        return np.zeros(size)
    r0, c0, rows, cols = 0, 0, ma + mb - 1, na + nb - 1
    if shape == "same":
        r0, c0, rows, cols = mb // 2, nb // 2, ma, na
    if shape == "valid":
        r0, c0, rows, cols = mb - 1, nb - 1, max(ma - mb + 1, 0), max(na - nb + 1, 0)
    if rows * cols > 1000000 or ma * na * mb * nb > 50000000:
        raise NumericError("big")
    out = np.zeros((rows, cols))
    for i in range(rows):
        for j in range(cols):
            I, J = i + r0, j + c0
            xs, ys = [], []
            for p in range(max(0, I - mb + 1), min(I, ma - 1) + 1):
                for q in range(max(0, J - nb + 1), min(J, na - 1) + 1):
                    xs.append(float(x[p, q]))
                    ys.append(float(y[I - p, J - q]))
            out[i, j] = dot2(xs, ys)
    return out


def filter_(b, a, x, zi=None, dim=None):
    """[y, zf] of MATLAB's filter: zi and zf are what the filter keeps between two values, one value less than the longer of b
    and a for each lane."""
    if not is_vec(b) or not is_vec(a):
        raise NumericError("vector")
    cx = any(v is not None and is_cx(v) for v in (b, a, x, zi))

    def pairs(v):
        return ccol_values(v) if cx else [(t, 0.0) for t in col_values(v)]
    bs, as_ = pairs(b), pairs(a)
    if not bs or not as_:
        raise NumericError("filterab")
    # The first value of a divides the others: MATLAB stops at 0, NaN and Inf.
    if as_[0] == (0.0, 0.0) or not all(math.isfinite(t) for t in as_[0]):
        raise NumericError("filtera0")
    n = max(len(bs), len(as_))
    back = len(as_) > 1
    bs += [(0.0, 0.0)] * (n - len(bs))
    as_ += [(0.0, 0.0)] * (n - len(as_))
    if as_[0] != (1.0, 0.0):
        a0 = as_[0]
        bs = [cdiv(t, a0) if cx else (div(t[0], a0[0]), 0.0) for t in bs]
        as_ = [cdiv(t, a0) if cx else (div(t[0], a0[0]), 0.0) for t in as_]
    X = np.atleast_2d(np.asarray(x))
    r, c = X.shape
    side = (2 if r == 1 else 1) if dim is None else dim
    if isinstance(side, np.ndarray) or side not in (1, 2):
        raise NumericError("dim")
    lanes = X.T if side == 1 else X
    count = lanes.shape[0]
    start = None if zi is None or not np.size(zi) else np.atleast_2d(np.asarray(zi))
    if start is not None:
        if 1 in start.shape and start.size == n - 1:
            start = np.tile(start.reshape(-1, 1), (1, count))
        elif start.shape != (n - 1, count):
            raise NumericError("filterzi")
    out, end = np.zeros((count, lanes.shape[1]), dtype=np.complex128), np.zeros((n - 1, count), dtype=np.complex128)
    for j, lane in enumerate(lanes):
        z = [0.0 if cx is False else (0.0, 0.0)] * n
        if start is not None:
            z[:n - 1] = [(float(np.real(t)), float(np.imag(t))) if cx else float(t) for t in start[:, j]]
        xs = [(float(np.real(t)), float(np.imag(t))) if cx else float(t) for t in lane]
        ys = cfilter(bs, as_, xs, z, back) if cx else rfilter([t[0] for t in bs], [t[0] for t in as_], xs, z, back)
        for into, vals in ((out[j], ys), (end[:, j], z[:n - 1])):
            for k, y in enumerate(vals):
                into.real[k], into.imag[k] = y if cx else (y, 0.0)
    out = out.T if side == 1 else out
    return [v.copy() if cx else v.real.copy() for v in (out, end)]


def rfilter(bs, as_, xs, z, back):
    """The filter along one lane. z, the states, keeps the last ones. With one value in a nothing goes back into the filter."""
    n, out = len(bs), []
    for xn in xs:
        if n == 1:
            out.append(xn * bs[0])
            continue
        yn = z[0] + bs[0] * xn
        for k in range(n - 2):
            z[k] = z[k + 1] + xn * bs[k + 1]
            if back:
                z[k] -= yn * as_[k + 1]
        z[n - 2] = xn * bs[n - 1] - yn * as_[n - 1] if back else xn * bs[n - 1]
        out.append(yn)
    return out


def cfilter(bs, as_, xs, z, back):
    n, out = len(bs), []

    def add(x, y):
        return (x[0] + y[0], x[1] + y[1])

    def less(v, yn, k):
        return csub(v, cmul(yn, as_[k])) if back else v
    for xn in xs:
        if n == 1:
            out.append(cmul(xn, bs[0]))
            continue
        yn = add(z[0], cmul(bs[0], xn))
        for k in range(n - 2):
            z[k] = less(add(z[k + 1], cmul(xn, bs[k + 1])), yn, k + 1)
        z[n - 2] = less(cmul(xn, bs[n - 1]), yn, n - 1)
        out.append(yn)
    return out


def lu(rows):
    """LU with partial pivoting of an m × n matrix."""
    m = len(rows)
    n = len(rows[0]) if m else 0
    a = [r[:] for r in rows]
    piv = list(range(m))
    sign = 1.0
    for k in range(min(m, n)):
        p = k
        for i in range(k + 1, m):
            if abs(a[i][k]) > abs(a[p][k]):
                p = i
        if p != k:
            a[p], a[k] = a[k], a[p]
            piv[p], piv[k] = piv[k], piv[p]
            sign = -sign
        d = a[k][k]
        if d == 0:
            continue
        for i in range(k + 1, m):
            l = div(a[i][k], d)
            a[i][k] = l
            for j in range(k + 1, n):
                a[i][j] -= l * a[k][j]
    return a, piv, sign


def lu_solve(f, b):
    a, piv, _ = f
    n = len(a)
    m = len(b[0]) if b else 0
    x = [b[p][:] for p in piv]
    for c in range(m):
        for i in range(n):
            for k in range(i):
                x[i][c] -= a[i][k] * x[k][c]
        for i in range(n - 1, -1, -1):
            for k in range(i + 1, n):
                x[i][c] -= a[i][k] * x[k][c]
            x[i][c] = div(x[i][c], a[i][i])
    return x


def square(v):
    r, c = np.shape(v) if isinstance(v, np.ndarray) else (1, 1)
    if r != c:
        raise NumericError("square")
    return crows_of(v) if is_cx(v) else rows_of(v)


def det(v):
    rows = square(v)
    if not isinstance(v, np.ndarray):
        return float(v)
    if not rows:
        return 1.0
    if is_cx(v):
        a, _, sign = clu(crows_of(v))
        d = (sign, 0.0)
        for i in range(len(rows)):
            d = cmul(d, a[i][i])
        return complex(*d)
    a, _, sign = lu(rows)
    d = sign
    for i in range(len(rows)):
        d *= a[i][i]
    return d


def triangle(a):
    """'lower' (a diagonal matrix too) or 'upper' for a triangular NumPy matrix, else None. With a NaN or an Inf, MATLAB
    R2026b goes through the triangle alone (matlab_values.json)."""
    if a.shape[0] < 2:
        return None
    if not np.any(a[np.triu_indices_from(a, 1)] != 0):
        return "lower"
    return None if np.any(a[np.tril_indices_from(a, -1)] != 0) else "upper"


def steps(cx):
    """(add, mul, div, minus, zero, one) for numbers, or for pairs."""
    if cx:
        return (lambda x, y: (x[0] + y[0], x[1] + y[1])), cmul, cdiv, (lambda x: (-x[0], -x[1])), (0.0, 0.0), (1.0, 0.0)
    return (lambda x, y: x + y), (lambda x, y: x * y), div, (lambda x: -x), 0.0, 1.0


def triangle_inv(rows, side, cx):
    """The inverse of a triangular matrix by columns, as LAPACK's dtrtri: column j is -inv(before) a(:, j) / a(j, j)."""
    add, mul, over, minus, zero, one = steps(cx)
    n = len(rows)
    order = range(n) if side == "upper" else range(n - 1, -1, -1)
    x = [[zero] * n for _ in range(n)]
    diagonal = all((rows[i][j] == (0, 0) if cx else rows[i][j] == 0) for i in range(n) for j in range(n) if i != j)
    done = []
    for j in order:
        x[j][j] = over(one, rows[j][j])
        if diagonal:
            continue
        c = {i: rows[i][j] for i in done}
        for at, k in enumerate(done):
            t = c[k]
            for i in done[:at]:
                c[i] = add(c[i], mul(t, x[i][k]))
            c[k] = mul(t, x[k][k])
        for i in done:
            x[i][j] = mul(c[i], minus(x[j][j]))
        done.append(j)
    return x


def triangle_solve(rows, side, b, cx):
    """rows \\ b for a triangular matrix, one value of x after the other, as BLAS's dtrsm."""
    add, mul, over, minus, _, _ = steps(cx)
    n = len(rows)
    x = [r[:] for r in b]
    for q in range(len(b[0])):
        for j in (range(n) if side == "lower" else range(n - 1, -1, -1)):
            x[j][q] = over(x[j][q], rows[j][j])
            for i in (range(j + 1, n) if side == "lower" else range(j)):
                x[i][q] = add(x[i][q], minus(mul(rows[i][j], x[j][q])))
    return x


def inv(v):
    rows = square(v)
    if not isinstance(v, np.ndarray):
        return div(1.0, v)
    if not rows:
        return np.zeros((0, 0))
    n = len(rows)
    side = None if np.any(np.diagonal(v) == 0) or np.isfinite(v).all() else triangle(v)
    if side:
        return (cmat if is_cx(v) else mat)(triangle_inv(rows, side, is_cx(v)))
    if is_cx(v):
        f = clu(crows_of(v))
        eye = [[(1.0 if i == j else 0.0, 0.0) for j in range(n)] for i in range(n)]
        odd = singular(crows_of(v), [f[0][i][i] for i in range(n)])
        return cmat(odd if odd else clu_solve(f, eye))
    f = lu(rows)
    odd = singular(rows, [f[0][i][i] for i in range(n)])
    return mat(odd if odd else lu_solve(f, [[1.0 if i == j else 0.0 for j in range(n)] for i in range(n)]))


LN10 = 2.302585092994046
MOST_BINS = 65536


def pow10(k):
    return float("1e%d" % k)


def off_by(j):
    """How far the double next to 10^j is from 10^j, as a fraction of it. 10^0 to 10^22 are exact."""
    if 0 <= j <= 22:
        return 0.0
    m, e = math.frexp(pow10(j))
    m, e = int(m * 2 ** 53), e - 53
    tn, td = (m << e, 1) if e >= 0 else (m, 1 << -e)
    pn, pd = (10 ** j, 1) if j >= 0 else (1, 10 ** -j)
    d = tn * pd - pn * td
    q = float((abs(d) << 80) // (pn * td)) / 2.0 ** 80
    return -q if d < 0 else q


def decade(r):
    """floor(log10(r)) with log10 rounded to the nearest double, as MATLAB has it: a value a few bits under 10^j counts
    as 10^j, because its log10 rounds to j. Exact arithmetic, so that every machine agrees."""
    if not 0 < r < math.inf:
        raise ValueError("no power of ten")
    k = math.floor(math.log10(r))
    while pow10(k) > r:
        k -= 1
    while pow10(k + 1) <= r:
        k += 1
    j = k + 1
    size, top = abs(j), pow10(j)
    if j == 0 or size > 300 or top - r > top * 1e-12:
        return k
    step = 2.0 ** (size.bit_length() - 1 - 52)  # from |j| to the next double away from 0
    half = (step / 2 if j > 0 and size & (size - 1) == 0 else step) / 2
    return j if (top - r) / top - off_by(j) < half * LN10 else k


def bin_edges(v, n):
    """The edges of histcounts and histogram for the finite values v: n bins, or with n None the bins MATLAB chooses.
    MATLAB does not say how it chooses them: this is the rule found by typing calls in MATLAB R2026b
    (matlab_values.json). None when the values are too far apart, where a step of Alisti gives Inf or NaN."""
    try:
        return _bin_edges(v, n)
    except (ValueError, OverflowError, ZeroDivisionError):
        return None


def _bin_edges(v, n):
    count = 1 if n is None else n
    if not v.size:
        return np.arange(count + 1, dtype=np.float64)
    lo, hi = float(v.min()), float(v.max())
    if not math.isfinite(hi - lo):
        return None

    def ramp(left, w, bins):
        out = [left + k * w for k in range(bins + 1)]
        out[-1] = max(out[-1], hi)  # the last edge is never under the largest value
        return np.array(out, dtype=np.float64)
    if lo == hi:
        # One value: a range of 1 around it that starts and ends on a half. Past 2^52 it grows with the gap between doubles.
        width = max(1.0, float(math.ceil(count * float(np.spacing(abs(lo))))))
        left = math.floor(2 * (lo - width / 4)) / 2
        right = math.ceil(2 * (lo + width / 4)) / 2
        return ramp(left, (right - left) / count, count)
    if n is None:
        if hi - lo <= 50 and bool((v == np.floor(v)).all()):
            return ramp(lo - 0.5, 1.0, int(hi - lo) + 1)  # whole numbers at most 50 apart: one bin each
        # Scott's rule, with the width moved to 1, 2, 3, 5 or 10 times a power of ten.
        raw = 3.5 * float(np.std(v.reshape(1, -1), axis=1, ddof=1)[0]) / float(np.cbrt(np.float64(v.size)))
        if not raw > 0 or not math.isfinite(raw):
            return None
        p = pow10(decade(raw))
        rel = raw / p
        w = (1 if rel < 1.5 else 2 if rel < 2.5 else 3 if rel < 4 else 5 if rel < 7.5 else 10) * p
        left = min(w * math.floor(lo / w), lo)
        bins = max(1, math.ceil((hi - left) / w))
        return None if bins > MOST_BINS else ramp(left, w, bins)
    # n bins: the left edge on a round number at or under the smallest value, then the smallest round width that keeps
    # the largest value in the last bin.
    r = (hi - lo) / n
    p = pow10(decade(r))
    unit = p * math.floor(r / p)
    at = unit * math.floor(lo / unit) if unit else math.nan  # a width just under a power of ten gives a unit of 0
    left = at if at <= lo else lo
    if n == 1:
        return np.array([left, hi], dtype=np.float64)
    least, most = (hi - left) / n, (hi - left) / (n - 1)
    q = pow10(decade(most - least))
    return ramp(left, q * math.ceil(least / q), n)


def histogram(v, n):
    """The counts and the edges of bin_edges for the values v, NaN and inf left out. None where Alisti stops."""
    v = v[np.isfinite(v)]
    with np.errstate(all="ignore"):
        edges = bin_edges(v, n)
    if edges is None or not (np.diff(edges) > 0).all():
        return None
    return np.histogram(v, bins=edges)[0], edges


def singular(rows, pivots):
    """The inverse of a matrix that is singular to the last bit, as MATLAB R2026b gives it (matlab_values.json), as
    numeric.js singular: a diagonal one has 1 / d on the diagonal, so Inf where d is 0; a triangular one with a 0 on
    the diagonal has Inf in its triangle and 0 in the other; any other one with a pivot 0 is all Inf. None otherwise."""
    pair = isinstance(rows[0][0], tuple)
    zero = (lambda t: t[0] == 0 and t[1] == 0) if pair else (lambda t: t == 0)
    big, none = ((math.inf, 0.0), (0.0, 0.0)) if pair else (math.inf, 0.0)
    n = len(rows)
    # With a NaN in the matrix, each Inf of the last two is a NaN.
    spoiled = np.isnan(np.array(rows, dtype=np.float64)).any()
    inf = ((math.nan, 0.0) if pair else math.nan) if spoiled else big
    upper = all(zero(rows[i][j]) for i in range(n) for j in range(i))
    lower = all(zero(rows[i][j]) for i in range(n) for j in range(i + 1, n))
    flat = any(zero(rows[i][i]) for i in range(n))
    if upper and lower and flat:
        one = (lambda d: cdiv((1.0, 0.0), d)) if pair else (lambda d: div(1.0, d))
        return [[none if i != j else big if zero(rows[i][i]) else one(rows[i][i]) for j in range(n)] for i in range(n)]
    if (upper or lower) and flat:
        return [[inf if (j >= i if upper else j <= i) else none for j in range(n)] for i in range(n)]
    return [[inf] * n for _ in range(n)] if any(zero(t) for t in pivots) else None


STEP = 2.0 ** 500


def steps_of(big):
    """k that takes big times 2^(500 k) into 2^-500 to 2^500, as numeric.js stepsOf."""
    k, s = 0, big
    if s == 0:
        return 0
    while s > STEP:
        s /= STEP
        k -= 1
    while s < 1 / STEP:
        s *= STEP
        k += 1
    return k


def stepped(t, k):
    """t times 2^(500 k), one step at a time."""
    for _ in range(k):
        t *= STEP
    for _ in range(-k):
        t /= STEP
    return t


# What a solve notes besides its answer, as numeric.js: mldivide adds {"code": "rankdef", "n": rank, "count": columns}
# when the columns depend on each other. take_notes gives the list and empties it.
NOTES = []
LAST_RANK = [0]


def take_notes():
    out = list(NOTES)
    NOTES.clear()
    return out


def lstsq(rows, b, eps=EPS):
    """Least squares by Householder QR with column pivoting, step by step as numeric.js lstsq: the scale, the column
    with the largest norm first, the rank from the diagonal of R, a basic answer. eps: the one of the class of A."""
    m, n = len(rows), len(rows[0])
    nb = len(b[0])
    big, finite = 0.0, True
    for r in rows:
        for t in r:
            if not math.isfinite(t):
                finite = False
            elif abs(t) > big:
                big = abs(t)
    LAST_RANK[0] = n
    if not finite:
        return [[math.nan] * nb for _ in range(n)]
    big_b = 0.0
    for r in b:
        for t in r:
            if math.isfinite(t) and abs(t) > big_b:
                big_b = abs(t)
    ka, kb = steps_of(big), steps_of(big_b)
    a = [[stepped(t, ka) for t in r] for r in rows]
    y = [[stepped(t, kb) for t in r] for r in b]
    perm = list(range(n))
    diag = []
    tol = 0.0
    for k in range(n):
        best, p = -1.0, k
        for j in range(k, n):
            s = 0.0
            for i in range(k, m):
                s += a[i][j] * a[i][j]
            if s > best:
                best, p = s, j
        if p != k:
            for r in a:
                r[k], r[p] = r[p], r[k]
            perm[k], perm[p] = perm[p], perm[k]
        # The last row has one value left in its column, and needs no reflector.
        norm = abs(a[k][k]) if k == m - 1 else math.sqrt(best)
        if k == 0:
            tol = max(m, n) * eps * norm
        if not norm > tol:
            break
        if k == m - 1:
            diag.append(a[k][k])
            continue
        alpha = -norm if a[k][k] > 0 else norm
        v = [a[i][k] for i in range(k, m)]
        v[0] -= alpha
        vv = 0.0
        for t in v:
            vv += t * t

        def reflect(get, put):
            d = 0.0
            for i in range(k, m):
                d += v[i - k] * get(i)
            f = div(2 * d, vv)
            for i in range(k, m):
                put(i, get(i) - f * v[i - k])
        for j in range(k + 1, n):
            reflect(lambda i: a[i][j], lambda i, t: a[i].__setitem__(j, t))
        for c in range(nb):
            reflect(lambda i: y[i][c], lambda i, t: y[i].__setitem__(c, t))
        diag.append(alpha)
    rank = len(diag)
    LAST_RANK[0] = rank
    x = [[0.0] * nb for _ in range(n)]
    for c in range(nb):
        z = [0.0] * rank
        for i in range(rank - 1, -1, -1):
            t = y[i][c]
            for k in range(i + 1, rank):
                t -= a[i][k] * z[k]
            z[i] = div(t, diag[i])
        for i in range(rank):
            x[perm[i]][c] = stepped(z[i], ka - kb)
    return x


def each(v, f):
    if is_cx(v):
        out = np.asarray(v, dtype=np.complex128).copy()
        for p in np.ndindex(out.shape):
            out[p] = complex(*f((float(out[p].real), float(out[p].imag))))
        return out
    if isinstance(v, np.ndarray):
        return np.array([f(float(t)) for t in v.flatten()]).reshape(v.shape)
    return f(float(v))


# The same on complex matrices, each value a pair (re, im): plain products (complex.js mulPlain), Smith's quotients
# (complex.js div), the pivot by |re| + |im|, and reflectors I - 2 v v' / (v' v).
def csub(x, y):
    return (x[0] - y[0], x[1] - y[1])


def cmul(x, y):
    return (x[0] * y[0] - x[1] * y[1], x[0] * y[1] + x[1] * y[0])


def cdiv(x, y):
    a, b = x
    c, d = y
    ac, ad = abs(c), abs(d)
    if ac >= ad:
        if ac == 0 and ad == 0:
            return (div(a, ac), div(b, ad))
        rat = div(d, c)
        scl = div(1.0, c + d * rat)
        return ((a + b * rat) * scl, (b - a * rat) * scl)
    rat = div(c, d)
    scl = div(1.0, d + c * rat)
    return ((a * rat + b) * scl, (b * rat - a) * scl)


def cabs(x):
    """numpy.abs on complex128, as complex.js abs: max * sqrt(fma(q, q, 1))."""
    p, q = abs(x[0]), abs(x[1])
    if math.isinf(p) or math.isinf(q):
        return math.inf
    if math.isnan(p) or math.isnan(q):
        return math.nan
    if p < q:
        p, q = q, p
    if p == 0:
        return 0.0
    t = q / p
    return math.sqrt(math.fma(t, t, 1.0)) * p


def crows_of(v):
    if isinstance(v, np.ndarray):
        return [[(float(z.real), float(z.imag)) for z in r] for r in np.asarray(v, dtype=np.complex128)]
    z = complex(v)
    return [[(z.real, z.imag)]]


def cmat(rows, r=None, c=None):
    r = len(rows) if r is None else r
    c = (len(rows[0]) if rows else 0) if c is None else c
    out = np.zeros((r, c), dtype=np.complex128)
    for i in range(r):
        for j in range(c):
            out.real[i, j], out.imag[i, j] = rows[i][j]
    return out


def clu(rows):
    m = len(rows)
    n = len(rows[0]) if m else 0
    a = [r[:] for r in rows]
    piv = list(range(m))
    sign = 1.0
    cabs1 = lambda x: abs(x[0]) + abs(x[1])  # noqa: E731
    for k in range(min(m, n)):
        p = k
        for i in range(k + 1, m):
            if cabs1(a[i][k]) > cabs1(a[p][k]):
                p = i
        if p != k:
            a[p], a[k] = a[k], a[p]
            piv[p], piv[k] = piv[k], piv[p]
            sign = -sign
        d = a[k][k]
        if d[0] == 0 and d[1] == 0:
            continue
        for i in range(k + 1, m):
            l = cdiv(a[i][k], d)
            a[i][k] = l
            for j in range(k + 1, n):
                a[i][j] = csub(a[i][j], cmul(l, a[k][j]))
    return a, piv, sign


def clu_solve(f, b):
    a, piv, _ = f
    n = len(a)
    m = len(b[0]) if b else 0
    x = [b[p][:] for p in piv]
    for c in range(m):
        for i in range(n):
            for k in range(i):
                x[i][c] = csub(x[i][c], cmul(a[i][k], x[k][c]))
        for i in range(n - 1, -1, -1):
            for k in range(i + 1, n):
                x[i][c] = csub(x[i][c], cmul(a[i][k], x[k][c]))
            x[i][c] = cdiv(x[i][c], a[i][i])
    return x


def clstsq(rows, b):
    m, n = len(rows), len(rows[0])
    nb = len(b[0])
    big, finite = 0.0, True
    for r in rows:
        for t in r:
            for part in t:
                if not math.isfinite(part):
                    finite = False
                elif abs(part) > big:
                    big = abs(part)
    LAST_RANK[0] = n
    if not finite:
        return [[(math.nan, math.nan)] * nb for _ in range(n)]
    big_b = 0.0
    for r in b:
        for t in r:
            for part in t:
                if math.isfinite(part) and abs(part) > big_b:
                    big_b = abs(part)
    ka, kb = steps_of(big), steps_of(big_b)
    a = [[(stepped(t[0], ka), stepped(t[1], ka)) for t in r] for r in rows]
    y = [[(stepped(t[0], kb), stepped(t[1], kb)) for t in r] for r in b]
    perm = list(range(n))
    diag = []
    tol = 0.0
    for k in range(n):
        best, p = -1.0, k
        for j in range(k, n):
            s = 0.0
            for i in range(k, m):
                s += a[i][j][0] * a[i][j][0] + a[i][j][1] * a[i][j][1]
            if s > best:
                best, p = s, j
        if p != k:
            for r in a:
                r[k], r[p] = r[p], r[k]
            perm[k], perm[p] = perm[p], perm[k]
        norm = math.sqrt(best)
        if k == 0:
            tol = max(m, n) * EPS * norm
        if not norm > tol:
            break
        top = a[k][k]
        size = cabs(top)
        alpha = (norm, 0.0) if size == 0 else (-(top[0] / size) * norm, -(top[1] / size) * norm)
        v = [a[i][k] for i in range(k, m)]
        v[0] = csub(v[0], alpha)
        vv = 0.0
        for t in v:
            vv += t[0] * t[0] + t[1] * t[1]

        def reflect(get, put):
            d = (0.0, 0.0)
            for i in range(k, m):
                w = cmul((v[i - k][0], -v[i - k][1]), get(i))
                d = (d[0] + w[0], d[1] + w[1])
            f = (div(2 * d[0], vv), div(2 * d[1], vv))
            for i in range(k, m):
                put(i, csub(get(i), cmul(f, v[i - k])))
        for j in range(k + 1, n):
            reflect(lambda i: a[i][j], lambda i, t: a[i].__setitem__(j, t))
        for c in range(nb):
            reflect(lambda i: y[i][c], lambda i, t: y[i].__setitem__(c, t))
        diag.append(alpha)
    rank = len(diag)
    LAST_RANK[0] = rank
    x = [[(0.0, 0.0)] * nb for _ in range(n)]
    for c in range(nb):
        z = [(0.0, 0.0)] * rank
        for i in range(rank - 1, -1, -1):
            t = y[i][c]
            for k in range(i + 1, rank):
                t = csub(t, cmul(a[i][k], z[k]))
            z[i] = cdiv(t, diag[i])
        for i in range(rank):
            x[perm[i]][c] = (stepped(z[i][0], ka - kb), stepped(z[i][1], ka - kb))
    return x


def is_cx(v):
    return np.iscomplexobj(v)


def mldivide(a, b, turn=False, eps=EPS):
    if not isinstance(a, np.ndarray):
        if is_cx(b):
            return each(b, lambda t: cdiv(t, (float(a), 0.0)))
        return each(b, lambda t: div(t, a))
    ra, ca = a.shape
    rb, cb = b.shape if isinstance(b, np.ndarray) else (1, 1)
    if ra != rb:
        raise NumericError("solve")
    if not ra or not ca or not cb:
        return np.zeros((ca, cb))
    complex_ = is_cx(a) or is_cx(b)
    if ra == ca:
        spoiled = not np.isfinite(a).all() or not np.isfinite(b).all()
        if complex_ and not is_cx(a) and (spoiled or any(r[i] == 0 for i, r in enumerate(lu(rows_of(a))[0]))):
            # A real A that is singular, or a value that is not finite, takes the real and the imaginary parts of b apart.
            out = np.zeros((ca, cb), dtype=np.complex128)
            out.real, out.imag = (mldivide(a, np.array(part), turn) for part in (b.real, b.imag))
            return out
        side = triangle(a) if spoiled else None
        if side:
            # b / A of a diagonal A takes its values from the last to the first.
            side = "upper" if turn and not np.any(a[~np.eye(ra, dtype=bool)]) else side
            rows = crows_of if complex_ else rows_of
            return (cmat if complex_ else mat)(triangle_solve(rows(a), side, rows(b), complex_), ca, cb)
        rows = None if complex_ else rows_of(a)
        # A lower triangular matrix with a 0 on its diagonal: down the rows, as MATLAB R2026b (numeric.js mldivide).
        if rows and all(rows[i][j] == 0 for i in range(ra) for j in range(i + 1, ra)) and any(rows[i][i] == 0 for i in range(ra)):
            cols = rows_of(b)
            x = [[0.0] * cb for _ in range(ra)]
            for q in range(cb):
                for i in range(ra):
                    t = np.float64(cols[i][q])
                    with np.errstate(all="ignore"):
                        for j in range(i):
                            t = t - np.float64(rows[i][j]) * x[j][q]
                    x[i][q] = div(t, rows[i][i])
            return mat(x, ca, cb)
        if complex_:
            return cmat(clu_solve(clu(crows_of(a)), crows_of(b)), ca, cb)
        return mat(lu_solve(lu(rows_of(a)), rows_of(b)), ca, cb)
    x = cmat(clstsq(crows_of(a), crows_of(b)), ca, cb) if complex_ else mat(lstsq(rows_of(a), rows_of(b), eps), ca, cb)
    if LAST_RANK[0] < min(ra, ca) and len(NOTES) < 20:
        NOTES.append({"code": "rankdef", "n": LAST_RANK[0], "count": min(ra, ca)})
    return x


def mrdivide(a, b, eps=EPS):
    if not isinstance(b, np.ndarray):
        if is_cx(a):
            return each(a, lambda t: cdiv(t, (float(b), 0.0)))
        return each(a, lambda t: div(t, b))
    t = lambda v: v.T.copy() if isinstance(v, np.ndarray) else v  # noqa: E731
    return t(mldivide(t(b), t(a), True, eps))


def vandermonde(xs, n):
    rows = []
    for t in xs:
        r, p = [0.0] * (n + 1), 1.0
        for k in range(n, -1, -1):
            r[k] = p
            p *= t
        rows.append(r)
    return rows


def polyfit_all(x, y, n, outs, mean, std, qr):
    """[p, S, mu] of MATLAB's polyfit. S is a dict of its fields. mean, std and qr are those of the oracle."""
    if outs < 2:
        return [polyfit(x, y, n)]
    if is_cx(x) or is_cx(y):
        raise NumericError("realonly")
    xs, ys = col_values(x), col_values(y)
    if len(xs) != len(ys):
        raise NumericError("interplen")
    column = lambda v: np.array(v, dtype=np.float64).reshape(-1, 1)  # noqa: E731
    mu = None
    if outs > 2:
        mu = [mean(column(xs)), std(column(xs))]
        xs = [div(t - mu[0], mu[1]) for t in xs]
    p = polyfit(column(xs), y, n)
    n = int(n)
    V, ps = vandermonde(xs, n), col_values(p)
    normr = norm2([v - dot2(r, ps) for v, r in zip(ys, V)])
    middle = mean(column(ys))
    share = div(normr, norm2([v - middle for v in ys]))
    S = {"R": qr(np.array(V).reshape(len(xs), n + 1)), "df": float(len(ys) - (n + 1)), "normr": normr, "rsquared": 1 - share * share}
    return [p, S] + ([column(mu)] if mu else [])


def polyval_all(p, x, S, mu, n):
    """[y, delta] of MATLAB's polyval. S is a dict, or None when it is not what polyfit gives."""
    none = isinstance(p, np.ndarray) and p.size == 0
    if mu is not None:
        if is_cx(x) or is_cx(mu):
            raise NumericError("realonly")
        m = col_values(mu)
        if len(m) < 2:
            raise NumericError("polymu")
        x = each(x, lambda t: div(t - m[0], m[1]))
    y = polyval(p, x)
    if n < 2:
        return [y]
    count = 0 if none else int(np.size(p))
    fields = [S.get(k) for k in ("R", "df", "normr")] if S else [None]
    if any(v is None or not (isinstance(v, (int, float)) or (isinstance(v, np.ndarray) and v.dtype.kind in "fb")) for v in fields):
        raise NumericError("polys")
    R, df, normr = fields
    if np.shape(np.atleast_2d(R)) != (count, count) or np.size(df) != 1 or np.size(normr) != 1:
        raise NumericError("polys")
    if is_cx(x) or is_cx(p):
        raise NumericError("realonly")
    size = np.shape(np.atleast_2d(np.asarray(x)))
    if not np.size(x) or not count:
        return [y, np.zeros(size)]
    if df == 0:
        return [y, np.full(size, math.inf)]
    e = np.atleast_2d(mrdivide(np.array(vandermonde(col_values(x), count - 1)), R)).tolist()
    out = []
    for row in e:
        s = 0.0
        for v in row:
            s += v * v
        out.append(div(normr, math.sqrt(df)) * math.sqrt(1 + s))
    return [y, np.array(out).reshape(size, order="F").copy()]


def polyfit(x, y, n):
    xs, ys = ([t[0] for t in ccol_values(w)] for w in (x, y))
    if len(xs) != len(ys):
        raise NumericError("interplen")
    if isinstance(n, np.ndarray) or not float(n).is_integer() or n < 0:
        raise NumericError("integer")
    n = int(n)
    if len(xs) < n + 1:
        raise NumericError("polyfew")
    if is_cx(x) or is_cx(y):
        crows = []
        for t in ccol_values(x):
            r = [None] * (n + 1)
            p = (1.0, 0.0)
            for k in range(n, -1, -1):
                r[k] = p
                p = cmul(p, t)
            crows.append(r)
        return cmat([[r[0] for r in clstsq(crows, [[t] for t in ccol_values(y)])]])
    return mat([[r[0] for r in lstsq(vandermonde(xs, n), [[t] for t in ys])]])


def norm2(xs):
    big = 0.0
    for t in xs:
        if math.isnan(t):
            return math.nan
        big = max(big, abs(t))
    if big == math.inf:
        return math.inf
    if big == 0:
        return 0.0
    scale = 1.0
    while big * scale > 2.0 ** 500:
        scale /= 2.0 ** 500
    while big * scale < 2.0 ** -500:
        scale *= 2.0 ** 500
    s = [t * scale for t in xs]
    return div(math.sqrt(dot2(s, s)), scale)


def norm(v, p=None):
    if is_cx(p):
        raise NumericError("complex")
    kind = 2.0 if p is None else p
    infs = (math.inf, "inf", "Inf")
    # A complex value: the 2-norm and 'fro' square both parts; the others take abs(z).
    cx = is_cx(v)
    parts = [t for z in ccol_values(v) for t in z] if cx else None
    if is_vec(v):
        xs = [cabs(z) for z in ccol_values(v)] if cx else col_values(v)
        if kind == 2 or kind == "fro":
            return norm2(parts if cx else xs)
        if kind in infs:
            m = 0.0
            for t in xs:
                m = jmax(m, abs(t))
            return m
        if kind == -math.inf:
            m = math.inf
            for t in xs:
                m = jmin(m, abs(t))
            return m
        if kind == 1:
            return 0.0 + pairwise([abs(t) for t in xs])
        if kind == 0:
            # p = 0 counts nothing, as MATLAB: n^(1/0) is Inf, or 1 for one value. numpy.linalg.norm(x, 0) counts the values that are not 0.
            return math.nan if any(math.isnan(t) for t in xs) else 1.0 if len(xs) == 1 else math.inf
        if isinstance(kind, float):
            with np.errstate(all="ignore"):
                return float(power(0.0 + pairwise([float(power(abs(t), kind)) for t in xs]), 1 / kind))
        raise NumericError("normp")
    rows = [[cabs(z) for z in r] for r in crows_of(v)] if cx else rows_of(v)
    if kind == 1:
        return functools.reduce(jmax, [0.0 + pairwise([abs(r[j]) for r in rows]) for j in range(len(rows[0]) if rows else 0)], 0.0)
    if kind in infs:
        return functools.reduce(jmax, [0.0 + pairwise([abs(t) for t in r]) for r in rows], 0.0)
    if kind == "fro":
        return norm2(parts if cx else col_values(v))
    if kind == 2:
        # The 2-norm of a matrix: its largest singular value, as eigen.js.
        return eigen_ref.norm2(v)
    raise NumericError("normp")


def fzero(func, x0, tol=EPS):
    """[x, fx, flag, passes of the search, steps, calls of f], as numeric.js. func gives a complex value as it is, which ends
    the search with the flag -4 and is an error anywhere else."""
    calls = passes = steps = 0

    def f(t):
        nonlocal calls
        calls += 1
        y = func(t)
        if isinstance(y, complex):
            raise NumericError("realonly")
        return y

    def seek(t):
        nonlocal calls
        calls += 1
        y = func(t)
        flag = -4 if isinstance(y, complex) else -3 if not math.isfinite(y) else -6 if not math.isfinite(t) else 0
        return y, flag
    x0s = col_values(x0)
    if not x0s or len(x0s) > 2 or not all(math.isfinite(t) for t in x0s):
        raise NumericError("fzerox")
    if len(x0s) == 2:
        a, b = x0s
        fa, fb = f(a), f(b)
        if not math.isfinite(fa) or not math.isfinite(fb):
            raise NumericError("fzerox")
        if fa == 0:
            return a, fa, 1, 0, 0, calls
        if fb == 0:
            return b, fb, 1, 0, 0, calls
        if (fa > 0) == (fb > 0):
            raise NumericError("fzerosign")
    else:
        x = x0s[0]
        fx = f(x)
        if fx == 0:
            return x, fx, 1, 0, 0, calls
        if not math.isfinite(fx):
            raise NumericError("fzerox")
        dx = div(x, 50) if x != 0 else div(1, 50)
        if abs(dx) < 2.0 ** -1022:
            dx = -(2.0 ** -1022) if x < 0 else 2.0 ** -1022
        twosqrt = math.sqrt(2)
        a, fa, b, fb = x, fx, x, fx
        while (fa > 0) == (fb > 0):
            passes += 1
            dx *= twosqrt
            a = x - dx
            fa, flag = seek(a)
            if flag:
                return math.nan, math.nan, flag, passes, 0, calls
            if (fa > 0) != (fb > 0):
                break
            b = x + dx
            fb, flag = seek(b)
            if flag:
                return math.nan, math.nan, flag, passes, 0, calls
    most = max(abs(fa), abs(fb))
    fc = fb
    c = d = e = 0.0
    while fb != 0 and a != b:
        if (fb > 0) == (fc > 0):
            c, fc = a, fa
            d = b - a
            e = d
        if abs(fc) < abs(fb):
            a, b, c = b, c, b
            fa, fb, fc = fb, fc, fb
        m = 0.5 * (c - b)
        toler = 2.0 * tol * max(abs(b), 1.0)
        if abs(m) <= toler or fb == 0.0:
            break
        if abs(e) < toler or abs(fa) <= abs(fb):
            d = e = m
        else:
            s = div(fb, fa)
            if a == c:
                p = 2.0 * m * s
                q = 1.0 - s
            else:
                q = div(fa, fc)
                r = div(fb, fc)
                p = s * (2.0 * m * q * (q - r) - (b - a) * (r - 1.0))
                q = (q - 1.0) * (r - 1.0) * (s - 1.0)
            if p > 0:
                q = -q
            else:
                p = -p
            if 2.0 * p < 3.0 * m * q - abs(toler * q) and p < abs(0.5 * e * q):
                e = d
                d = div(p, q)
            else:
                d = e = m
        a, fa = b, fb
        if abs(d) > toler:
            b += d
        elif b > c:
            b -= toler
        else:
            b += toler
        fb = f(b)
        steps += 1
    return b, fb, 1 if abs(fb) <= most else -5, passes, steps, calls


def power(x, y):
    """x^y of two real doubles, as arithmetic.js pow: the C pow, which numpy.float64 ** numpy.float64 calls, but for
    NaN and for the two exponents with an exact rule. x^2 is x * x and x^0.5 is sqrt(x), +inf for -inf and +0 for -0, each rounded
    once. The C pow is not always: glibc gives pow(1.9916433181962312, 2) one ULP above x * x. numpy.power does the same
    when the exponent is one number, and calls the C pow for each value when it gets an array of exponents."""
    x, y = np.float64(x), np.float64(y)
    # A NaN on either side gives NaN, as MATLAB: C gives 1 for pow(1, NaN) and pow(NaN, 0).
    if np.isnan(x) or np.isnan(y):
        return np.float64(np.nan)
    with np.errstate(all="ignore"):
        if y == 2:
            return x * x
        if y == 0.5:
            return np.float64(np.inf) if x == -np.inf else np.sqrt(x + 0.0)
        return np.float64(x ** y)


def powers(x, y):
    """power value by value, for arrays of the same shape or one number against an array."""
    return np.frompyfunc(power, 2, 1)(x, y).astype(np.float64)


def _halves(a):
    c = 134217729.0 * a
    hi = c - (c - a)
    return hi, a - hi


def weighted(v, w, axis, omit=False):
    """var(A, w, dim) with a vector w: (variance, mean) as data.js weighted. numpy.average of each lane with the weights w,
    then of |x - m|^2, on w scaled by a power of 2 to have its largest weight near 1. The parts of a complex value go one
    by one. omit: a NaN has the weight 0."""
    v = np.asarray(v)
    parts = [v.real, v.imag] if np.iscomplexobj(v) else [np.asarray(v, dtype=np.float64)]
    out = np.isnan(v) if omit else np.zeros(v.shape, dtype=bool)
    top = float(np.max(w, initial=0.0))
    e = -math.floor(float(np.log2(top))) if 0 < top < math.inf else 0
    near = w * 2.0 ** math.floor(e / 2) * 2.0 ** (e - math.floor(e / 2))
    W = np.where(out, 0.0, np.broadcast_to(near.reshape(-1, 1) if axis == 0 else near.reshape(1, -1), v.shape))
    total = np.sum(W, axis=axis, keepdims=True)
    X = [np.where(out, 0.0, d) for d in parts]
    means = [np.sum(d * W, axis=axis, keepdims=True) / total for d in X]
    square = np.zeros(v.shape)
    for d, m in zip(X, means):
        square = square + (d - m) * (d - m)
    m = means[0]
    if len(means) > 1:
        m = np.empty(means[0].shape, dtype=np.complex128)
        m.real, m.imag = means
    return np.sum(square * W, axis=axis, keepdims=True) / total, m


def _clog1p1(z):
    re, im = float(z.real), float(z.imag)
    x = re + 1.0
    angle = float(np.arctan2(np.float64(im), np.float64(x)))
    size = float(np.hypot(np.float64(x), np.float64(im)))
    if size == math.inf:
        return float(np.log(z).real), angle
    if not 0.5 <= size <= 2.0:
        return float(np.log(np.float64(size))), angle
    if re == 0 and im == 0:
        return re, angle
    parts = []
    squares = []
    for t in (re, im):
        hi = t * t
        th, tl = _halves(t)
        squares += [hi, ((th * th - hi) + th * tl + tl * th) + tl * tl]
    for term in [*squares, 2 * re]:
        total, rest = term, []
        for p in parts:
            after = total + p
            seen = after - total
            error = (total - (after - seen)) + (p - seen)
            if error != 0:
                rest.append(error)
            total = after
        parts = [*rest, total]
    return float(np.log1p(np.float64(sum(parts, 0.0)))) / 2, angle


def clog1p(z):
    """log(1 + z) of complex values, by the steps of complex.js: near |1 + z| = 1 the real part is log1p(s) / 2, with
    s = 2 re + re^2 + im^2 from an exact sum. numpy.log1p takes log(|1 + z|), which loses the digits of a small z."""
    z = np.asarray(z, dtype=np.complex128)
    out = np.empty(z.shape, dtype=np.complex128)
    with np.errstate(all="ignore"):
        for k in np.ndindex(z.shape):
            out.real[k], out.imag[k] = _clog1p1(z[k])
    return out if z.shape else out[()]


def tanh1(x):
    """tanh of one real double, by the steps of special.js: t = expm1(2 |x|) from the C library, as Math.expm1 gives,
    then t / (t + 2) with the sum in two doubles and the quotient corrected by its exact remainder."""
    x = float(x)
    a = abs(x)
    if not a < 22:
        return x if x != x else math.copysign(1.0, x)
    if a < 2.0 ** -28:
        return x
    t = float(np.expm1(np.float64(2 * a)))
    if a < 1:
        s = t + 2.0
        v = s - t
        e = (t - (s - v)) + (2.0 - v)
        q = t / s
        p = q * s
        (qh, ql), (sh, sl) = _halves(q), _halves(s)
        pe = ((qh * sh - p) + qh * sl + ql * sh) + ql * sl
        z = q + ((t - p) - pe - q * e) / s
    else:
        z = 1 - 2 / (t + 2)
    return -z if x < 0 else z


def tanh(x):
    """tanh1 on every value of a real array. numpy.tanh for complex values: complex.js has its own tanh for them."""
    if np.iscomplexobj(x):
        return np.tanh(x)
    out = np.vectorize(tanh1, otypes=[np.float64])(x)
    return out if isinstance(x, np.ndarray) and x.ndim else np.float64(out)


def root5(t):
    if t == 0 or not math.isfinite(t):
        return t
    s, u = 1.0, t
    while u >= 32:
        u /= 32
        s *= 2
    while u < 1:
        u *= 32
        s /= 2
    r = 1.5
    for _ in range(8):
        r -= (r - u / (r * r * r * r)) / 5
    return r * s


def eps_of(t):
    x = abs(t)
    if not math.isfinite(x):
        return math.nan
    if x < 2.0 ** -1022:
        return 2.0 ** -1074
    e, p = 0, 1.0
    while p * 2 <= x:
        p *= 2
        e += 1
    while p > x:
        p /= 2
        e -= 1
    return 2.0 ** (e - 52)


def sign(x):
    return 1.0 if x > 0 else -1.0 if x < 0 else x
