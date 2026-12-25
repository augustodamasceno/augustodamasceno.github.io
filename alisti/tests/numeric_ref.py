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
# test_numeric.py. polyval and interp1 are numpy.polyval and numpy.interp themselves. The others repeat the steps of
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


def jmax(a, b):
    return math.nan if math.isnan(a) or math.isnan(b) else max(a, b)


def jmin(a, b):
    return math.nan if math.isnan(a) or math.isnan(b) else min(a, b)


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


def polyval(p, x):
    if not is_vec(p):
        raise NumericError("vector")
    if is_cx(p) or is_cx(x):
        # NumPy itself: numpy.polyval on complex128, from zeros_like(x).
        with np.errstate(all="ignore"):
            pc = np.array([complex(*t) for t in ccol_values(p)]) if is_cx(p) else np.array(col_values(p))
            return np.polyval(pc, np.asarray(x, dtype=np.complex128 if is_cx(x) else np.float64))
    with np.errstate(all="ignore"):
        out = np.polyval(np.array(col_values(p)), np.asarray(x, dtype=np.float64))
    return out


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
    if any(math.isnan(t) for t in xs0):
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


def conv(u, v):
    if not is_vec(u) or not is_vec(v):
        raise NumericError("vector")
    a, b = ccol_values(u), ccol_values(v)
    both = is_col(u) and is_col(v)
    if not a or not b:
        return np.zeros((0, 0) if both else (1, 0))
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
        return np.zeros((0, 0))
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


def cfilter(b, a, x):
    bs, as_ = ccol_values(b), ccol_values(a)
    if not bs or not as_:
        raise NumericError("filterab")
    if as_[0] == (0.0, 0.0):
        raise NumericError("filtera0")
    n = max(len(bs), len(as_))
    bs += [(0.0, 0.0)] * (n - len(bs))
    as_ += [(0.0, 0.0)] * (n - len(as_))
    if as_[0] != (1.0, 0.0):
        a0 = as_[0]
        bs = [cdiv(t, a0) for t in bs]
        as_ = [cdiv(t, a0) for t in as_]

    def add(x, y):
        return (x[0] + y[0], x[1] + y[1])

    def run(xs):
        z = [(0.0, 0.0)] * n
        out = []
        for xn in xs:
            if n == 1:
                out.append(cmul(xn, bs[0]))
                continue
            yn = add(z[0], cmul(bs[0], xn))
            for k in range(n - 2):
                z[k] = csub(add(z[k + 1], cmul(xn, bs[k + 1])), cmul(yn, as_[k + 1]))
            z[n - 2] = csub(cmul(xn, bs[n - 1]), cmul(yn, as_[n - 1]))
            out.append(yn)
        return out
    shape = np.shape(x) if isinstance(x, np.ndarray) else (1, 1)
    out = np.zeros(shape, dtype=np.complex128)
    if is_vec(x):
        for k, y in enumerate(run(ccol_values(x))):
            out.real.flat[k], out.imag.flat[k] = y
        return out
    for j in range(shape[1]):
        for k, y in enumerate(run(ccol_values(x[:, j]))):
            out.real[k, j], out.imag[k, j] = y
    return out


def filter_(b, a, x):
    if not is_vec(b) or not is_vec(a):
        raise NumericError("vector")
    if is_cx(b) or is_cx(a) or is_cx(x):
        return cfilter(b, a, x)
    bs, as_ = col_values(b), col_values(a)
    if not bs or not as_:
        raise NumericError("filterab")
    if as_[0] == 0:
        raise NumericError("filtera0")
    n = max(len(bs), len(as_))
    bs += [0.0] * (n - len(bs))
    as_ += [0.0] * (n - len(as_))
    if as_[0] != 1:
        a0 = as_[0]
        bs = [div(t, a0) for t in bs]
        as_ = [div(t, a0) for t in as_]

    def run(xs):
        z = [0.0] * n
        out = []
        for xn in xs:
            if n == 1:
                out.append(xn * bs[0])
                continue
            yn = z[0] + bs[0] * xn
            for k in range(n - 2):
                z[k] = z[k + 1] + xn * bs[k + 1] - yn * as_[k + 1]
            z[n - 2] = xn * bs[n - 1] - yn * as_[n - 1]
            out.append(yn)
        return out
    if is_vec(x):
        ys = run(col_values(x))
        return np.array(ys).reshape(np.shape(x)) if isinstance(x, np.ndarray) else ys[0]
    out = np.empty(x.shape)
    for j in range(x.shape[1]):
        out[:, j] = run([float(t) for t in x[:, j]])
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


def inv(v):
    rows = square(v)
    if not isinstance(v, np.ndarray):
        return div(1.0, v)
    if not rows:
        return np.zeros((0, 0))
    n = len(rows)
    if is_cx(v):
        eye = [[(1.0 if i == j else 0.0, 0.0) for j in range(n)] for i in range(n)]
        return cmat(clu_solve(clu(crows_of(v)), eye))
    return mat(lu_solve(lu(rows), [[1.0 if i == j else 0.0 for j in range(n)] for i in range(n)]))


def lstsq(rows, b):
    m, n = len(rows), len(rows[0])
    a = [r[:] for r in rows]
    y = [r[:] for r in b]
    nb = len(y[0])
    diag = []
    for k in range(n):
        s = 0.0
        for i in range(k, m):
            s += a[i][k] * a[i][k]
        norm = math.sqrt(s)
        alpha = -norm if a[k][k] > 0 else norm
        if norm == 0:
            diag.append(0.0)
            continue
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
    x = [[0.0] * nb for _ in range(n)]
    for c in range(nb):
        for i in range(n - 1, -1, -1):
            t = y[i][c]
            for k in range(i + 1, n):
                t -= a[i][k] * x[k][c]
            x[i][c] = div(t, diag[i])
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
    a = [r[:] for r in rows]
    y = [r[:] for r in b]
    nb = len(y[0])
    diag = []
    for k in range(n):
        s = 0.0
        for i in range(k, m):
            s += a[i][k][0] * a[i][k][0] + a[i][k][1] * a[i][k][1]
        norm = math.sqrt(s)
        if norm == 0:
            diag.append((0.0, 0.0))
            continue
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
    x = [[(0.0, 0.0)] * nb for _ in range(n)]
    for c in range(nb):
        for i in range(n - 1, -1, -1):
            t = y[i][c]
            for k in range(i + 1, n):
                t = csub(t, cmul(a[i][k], x[k][c]))
            x[i][c] = cdiv(t, diag[i])
    return x


def is_cx(v):
    return np.iscomplexobj(v)


def mldivide(a, b):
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
        if complex_:
            return cmat(clu_solve(clu(crows_of(a)), crows_of(b)), ca, cb)
        return mat(lu_solve(lu(rows_of(a)), rows_of(b)), ca, cb)
    if ra < ca:
        raise NumericError("underdetermined")
    if complex_:
        return cmat(clstsq(crows_of(a), crows_of(b)), ca, cb)
    return mat(lstsq(rows_of(a), rows_of(b)), ca, cb)


def mrdivide(a, b):
    if not isinstance(b, np.ndarray):
        if is_cx(a):
            return each(a, lambda t: cdiv(t, (float(b), 0.0)))
        return each(a, lambda t: div(t, b))
    t = lambda v: v.T.copy() if isinstance(v, np.ndarray) else v  # noqa: E731
    return t(mldivide(t(b), t(a)))


def polyfit(x, y, n):
    if not is_vec(x) or not is_vec(y):
        raise NumericError("vector")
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
    rows = []
    for t in xs:
        r = [0.0] * (n + 1)
        p = 1.0
        for k in range(n, -1, -1):
            r[k] = p
            p *= t
        rows.append(r)
    return mat([[r[0] for r in lstsq(rows, [[t] for t in ys])]])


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
        if isinstance(kind, float) and kind > 0:
            with np.errstate(all="ignore"):
                return float(np.float64(0.0 + pairwise([float(np.float64(abs(t)) ** kind) for t in xs])) ** (1 / kind))
        raise NumericError("normp")
    rows = [[cabs(z) for z in r] for r in crows_of(v)] if cx else rows_of(v)
    if kind == 1:
        return functools.reduce(jmax, [0.0 + pairwise([abs(r[j]) for r in rows]) for j in range(len(rows[0]))])
    if kind in infs:
        return functools.reduce(jmax, [0.0 + pairwise([abs(t) for t in r]) for r in rows])
    if kind == "fro":
        return norm2(parts if cx else col_values(v))
    if kind == 2:
        # The 2-norm of a matrix: its largest singular value, as eigen.js.
        return eigen_ref.norm2(v)
    raise NumericError("normp")


def fzero(f, x0):
    x0s = col_values(x0)
    if not x0s or len(x0s) > 2 or not all(math.isfinite(t) for t in x0s):
        raise NumericError("fzerox")
    if len(x0s) == 2:
        a, b = x0s
        fa, fb = f(a), f(b)
        if fa == 0:
            return a, fa
        if fb == 0:
            return b, fb
        if (fa > 0) == (fb > 0):
            raise NumericError("fzerosign")
    else:
        x = x0s[0]
        fx = f(x)
        if fx == 0:
            return x, fx
        if not math.isfinite(fx):
            raise NumericError("fzerox")
        dx = div(x, 50) if x != 0 else div(1, 50)
        twosqrt = math.sqrt(2)
        a, fa, b, fb = x, fx, x, fx
        while (fa > 0) == (fb > 0):
            dx *= twosqrt
            a = x - dx
            fa = f(a)
            if not math.isfinite(fa) or not math.isfinite(a):
                return math.nan, math.nan
            if (fa > 0) != (fb > 0):
                break
            b = x + dx
            fb = f(b)
            if not math.isfinite(fb) or not math.isfinite(b):
                return math.nan, math.nan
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
        toler = 2.0 * EPS * max(abs(b), 1.0)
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
    return b, fb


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


DP_A = [1 / 5, 3 / 10, 4 / 5, 8 / 9, 1, 1]
DP_B = [[1 / 5, 3 / 40, 44 / 45, 19372 / 6561, 9017 / 3168, 35 / 384],
        [0, 9 / 40, -56 / 15, -25360 / 2187, -355 / 33, 0],
        [0, 0, 32 / 9, 64448 / 6561, 46732 / 5247, 500 / 1113],
        [0, 0, 0, -212 / 729, 49 / 176, 125 / 192],
        [0, 0, 0, 0, -5103 / 18656, -2187 / 6784],
        [0, 0, 0, 0, 0, 11 / 84],
        [0, 0, 0, 0, 0, 0]]
DP_E = [71 / 57600, 0, -71 / 16695, 71 / 1920, -17253 / 339200, 22 / 525, -1 / 40]
DP_BI = [[1, -183 / 64, 37 / 12, -145 / 128],
         [0, 0, 0, 0],
         [0, 1500 / 371, -1000 / 159, 1000 / 371],
         [0, -125 / 32, 125 / 12, -375 / 64],
         [0, 9477 / 3392, -729 / 106, 25515 / 6784],
         [0, -11 / 7, 11 / 3, -55 / 28],
         [0, 3 / 2, -4, 5 / 2]]


def combine(f, w):
    out = []
    for i in range(len(f[0])):
        s = 0.0
        for j in range(7):
            s += f[j][i] * w[j]
        out.append(s)
    return out


def sign(x):
    return 1.0 if x > 0 else -1.0 if x < 0 else x


def ode45(fun, tspan, y0, max_steps=100000):
    """fun(t, yr, yi) gives the real and imaginary parts of the derivatives. Returns (t list, rows of (re, im)
    lists). Each part goes through the real steps on its own; |y| and the error take NumPy's abs of the pair
    (cabs), which is |re| when im is 0."""
    ts, y = col_values(tspan), col_values(np.real(y0) if isinstance(y0, np.ndarray) else complex(y0).real)
    yim = [z[1] for z in ccol_values(y0)]
    if len(ts) < 2 or not all(math.isfinite(t) for t in ts):
        raise NumericError("tspan")
    if not y:
        raise NumericError("y0")
    t0, tfinal = ts[0], ts[-1]
    if t0 == tfinal:
        raise NumericError("tspan")
    tdir = sign(tfinal - t0)
    if any(tdir * (ts[i] - ts[i - 1]) <= 0 for i in range(1, len(ts))):
        raise NumericError("tspan")
    neq = len(y)
    rtol, atol = 1e-3, 1e-6
    threshold = atol / rtol
    pow5 = root5(rtol)
    hmax = 0.1 * abs(tfinal - t0)
    htspan = abs(ts[1] - ts[0])
    refine = len(ts) == 2
    t, yr, yi = t0, y[:], yim[:]
    fr = [[0.0] * neq for _ in range(7)]
    fi = [[0.0] * neq for _ in range(7)]
    fr[0], fi[0] = fun(t, yr, yi)
    tout, yout = [t], [(yr[:], yi[:])]
    hmin = 16 * eps_of(t)
    absh = min(hmax, htspan)
    rh = 0.0
    for i in range(neq):
        w = jmax(cabs((yr[i], yi[i])), threshold)
        rh = jmax(rh, cabs((div(fr[0][i], w), div(fi[0][i], w))))
    rh = div(rh, 0.8 * pow5)
    if absh * rh > 1:
        absh = div(1, rh)
    absh = jmax(absh, hmin)
    nxt, done, steps = 1, False, 0

    def ntrp(tq, h):
        s = div(tq - t, h)
        hb = [[h * c for c in r] for r in DP_BI]
        ss = [s, s * s, s * s * s, s * s * s * s]

        def part(f, yv):
            g = [combine(f, [r[k] for r in hb]) for k in range(4)]
            out = []
            for i, v in enumerate(yv):
                acc = 0.0
                for k in range(4):
                    acc += g[k][i] * ss[k]
                out.append(v + acc)
            return out
        return (part(fr, yr), part(fi, yi))

    def step(f, yv, w):
        add = combine(f, w)
        return [v + add[i] for i, v in enumerate(yv)]
    while not done:
        steps += 1
        if steps > max_steps:
            raise NumericError("odesteps")
        hmin = 16 * eps_of(t)
        absh = jmin(hmax, jmax(hmin, absh))
        h = tdir * absh
        if 1.1 * absh >= abs(tfinal - t):
            h = tfinal - t
            absh = abs(h)
            done = True
        nofailed = True
        while True:
            hA = [h * c for c in DP_A]
            hB = [[h * c for c in r] for r in DP_B]
            for k in range(5):
                w = [r[k] for r in hB]
                fr[k + 1], fi[k + 1] = fun(t + hA[k], step(fr, yr, w), step(fi, yi, w))
            tnew = t + hA[5]
            if done:
                tnew = tfinal
            h = tnew - t
            w = [r[5] for r in hB]
            nr, ni = step(fr, yr, w), step(fi, yi, w)
            fr[6], fi[6] = fun(tnew, nr, ni)
            er, ei = combine(fr, DP_E), combine(fi, DP_E)
            worst = 0.0
            for i in range(neq):
                den = jmax(jmax(cabs((yr[i], yi[i])), cabs((nr[i], ni[i]))), threshold)
                q = cabs((div(er[i], den), div(ei[i], den)))
                worst = jmax(worst, q)
            err = absh * worst
            if err > rtol:
                if absh <= hmin:
                    raise NumericError("odetol")
                if nofailed:
                    nofailed = False
                    absh = jmax(hmin, absh * jmax(0.1, 0.8 * root5(div(rtol, err))))
                else:
                    absh = jmax(hmin, 0.5 * absh)
                h = tdir * absh
                done = False
            else:
                if math.isnan(err):
                    raise NumericError("odenan")
                break
        if refine:
            for k in range(1, 4):
                tq = t + (tnew - t) * (k / 4)
                tout.append(tq)
                yout.append(ntrp(tq, h))
            tout.append(tnew)
            yout.append((nr, ni))
        else:
            while nxt < len(ts) and tdir * (tnew - ts[nxt]) >= 0:
                tout.append(ts[nxt])
                yout.append((nr, ni) if ts[nxt] == tnew else ntrp(ts[nxt], h))
                nxt += 1
        if done:
            break
        if nofailed:
            temp = 1.25 * root5(div(err, rtol))
            if temp > 0.2:
                absh = div(absh, temp)
            else:
                absh *= 5.0
        t, yr, yi = tnew, nr, ni
        fr[0], fi[0] = fr[6], fi[6]
    return tout, yout
