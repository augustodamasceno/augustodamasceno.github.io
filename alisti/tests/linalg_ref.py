#!/usr/bin/env python3
"""
  Alisti Linear Algebra Reference

  Copyright (c) 2026, Augusto Damasceno.
  All rights reserved.

  SPDX-License-Identifier: BSD-2-Clause
"""

__author__ = "Augusto Damasceno"
__version__ = "0.1"
__copyright__ = "Copyright (c) 2026, Augusto Damasceno."
__license__ = "BSD-2-Clause"

# The steps of alisti/src/linalg.js (rank, pinv, expm) in Python floats (IEEE 754 doubles), one operation at a time,
# so the results are the same bits. Products go through oracle.matmul (Dot2, as matrix.js), solves through
# numeric_ref.mldivide and singular values through eigen_ref. test_linalg.py checks linalg.js against these steps,
# and both against NumPy and the exact values (mpmath).

import math
from fractions import Fraction

import numpy as np

import eigen_ref
import numeric_ref
import oracle


class LinalgError(Exception):
    def __init__(self, code):
        super().__init__(code)
        self.code = code


def ldexp(x, e):
    """x times 2^-e, in steps of 2^-1000 or 2^1000, as linalg.js."""
    y, k = x, e
    while k > 1000:
        y *= 2.0 ** -1000
        k -= 1000
    while k < -1000:
        y *= 2.0 ** 1000
        k += 1000
    return y * 2.0 ** -k


def exp_of(x):
    """e with 2^e <= x < 2^(e + 1), for x > 0 and finite."""
    e, p = 0, 1.0
    while p * 2 <= x:
        p *= 2
        e += 1
    while p > x:
        p /= 2
        e -= 1
    return e


def as2d(v):
    return np.atleast_2d(np.asarray(v, dtype=np.complex128 if np.iscomplexobj(v) else np.float64))


def finite(a):
    return bool(np.all(np.isfinite(a.real)) and np.all(np.isfinite(a.imag))) if np.iscomplexobj(a) \
        else bool(np.all(np.isfinite(a)))


def tol_of(t):
    """tol: one real number. Logical and char values count as numbers."""
    if oracle.is_str(t) or oracle.is_fn(t) or np.iscomplexobj(t) or np.size(t) != 1:
        raise LinalgError("tol")
    return float(np.asarray(oracle.codes(t) if oracle.is_char(t) or oracle.is_logical(t) else t).reshape(-1)[0])


def default_tol(r, c, top):
    """MATLAB's default tol: max(size(A)) * eps(largest singular value)."""
    return max(r, c) * numeric_ref.eps_of(top)


def prepare(v):
    v = oracle.to_double(v)
    a = as2d(v) if np.size(v) else np.zeros(np.shape(v) if np.ndim(v) == 2 else (0, 0))
    return v, a


def rank(v, tol=None):
    v, a = prepare(v)
    if not finite(a):
        raise LinalgError("finite")
    t = None if tol is None else tol_of(tol)
    r, c = a.shape
    if not r or not c:
        return 0
    s = eigen_ref.svd(v, 1)[0].reshape(-1)
    limit = default_tol(r, c, float(s[0])) if t is None else t
    return sum(1 for x in s if x > limit)


def parts(v):
    a = as2d(v)
    return [[float(x) for x in row] for row in a.real], [[float(x) for x in row] for row in a.imag]


def build(re, im, r, c, complex_):
    if complex_:
        return oracle.pack_complex(np.array(re, dtype=np.float64).reshape(r, c), np.array(im, dtype=np.float64).reshape(r, c))
    return np.array(re, dtype=np.float64).reshape(r, c)


def pinv(v, tol=None):
    v, a = prepare(v)
    if not finite(a):
        raise LinalgError("finite")
    t = None if tol is None else tol_of(tol)
    m, n = a.shape
    if not m or not n:
        return np.zeros((n, m))
    U, S, V = eigen_ref.svd(v, 3, "econ")
    k = min(m, n)
    S = as2d(S)
    s = [float(S[i, i]) for i in range(k)]
    limit = default_tol(m, n, s[0]) if t is None else t
    r = 0
    while r < k and s[r] > limit:
        r += 1
    if not r:
        return oracle.tidy(np.zeros((n, m)))
    complex_ = np.iscomplexobj(a)
    ur, ui = parts(U)
    vr, vi = parts(V)
    inv = [eigen_ref.fdiv(1.0, x) for x in s[:r]]
    wr = [[f * row[i] for row in ur] for i, f in enumerate(inv)]
    wi = [[-(f * row[i]) for row in ui] for i, f in enumerate(inv)]
    left = build([row[:r] for row in vr], [row[:r] for row in vi], n, r, complex_)
    right = build(wr, wi, r, m, complex_)
    out = oracle.matmul(left, right)
    return oracle.narrow(out) if isinstance(out, np.ndarray) else out


# ----- expm -----
# theta_m of Al-Mohy and Higham (2009), Table 3.1, as printed.
THETA = {3: "1.495585217958292e-2", 5: "2.539398330063230e-1", 7: "9.504178996162932e-1", 9: "2.097847961257068e0",
         13: "4.25"}
THETA13 = 4.25
# The powers linalg.js tests, each the exact power of the decimal value rounded once.
POW = {m: {k: float(Fraction(THETA[m]) ** k) for k in ((4, 6) if m in (3, 5) else (6, 8) if m in (7, 9) else (6, 8, 10))}
       for m in THETA}
# b_j = (2m - j)! / (j! (m - j)!), and 1 / |c_{2m+1}| = (2m)! (2m + 1)! / (m!)^2.
B = {m: [math.factorial(2 * m - j) // (math.factorial(j) * math.factorial(m - j)) for j in range(m + 1)] for m in THETA}
CINV = {m: float(math.factorial(2 * m) * math.factorial(2 * m + 1) // math.factorial(m) ** 2) for m in THETA}


def abs_at(a, i, j):
    z = a[i, j]
    return eigen_ref.cabs(float(z.real), float(z.imag)) if np.iscomplexobj(a) else abs(float(z))


def norm1(a):
    best = 0.0
    r, c = a.shape
    for j in range(c):
        s = 0.0
        for i in range(r):
            s += abs_at(a, i, j)
        if s > best or math.isnan(s):
            best = s
    return best


def ell(a, m):
    n = a.shape[0]
    p = 2 * m + 1
    n1 = norm1(a)
    if not n1 > 0:
        return 0
    e = exp_of(n1)
    ab = [[ldexp(abs_at(a, i, j), e) for j in range(n)] for i in range(n)]
    w = [1.0] * n
    E = 0
    for _ in range(p):
        nxt = []
        for j in range(n):
            s = 0.0
            for i in range(n):
                s += w[i] * ab[i][j]
            nxt.append(s)
        w = nxt
        top = 0.0
        for x in w:
            if x > top:
                top = x
        if top > 2.0 ** 500:
            w = [x * 2.0 ** -500 for x in w]
            E += 500
    top = 0.0
    for x in w:
        if x > top or math.isnan(x):
            top = x
    if not top > 0:
        return 0
    q = top / (ldexp(n1, e) * CINV[m])
    F = E + (p - 1) * e
    k = 0
    while not ldexp(q, 2 * m * k - F - 53) <= 1:
        k += 1
    return k


def comb(terms, d=0.0):
    """c0 X0 + c1 X1 + ..., value by value in that order, plus d on the diagonal. Complex when any X is."""
    first = terms[0][1]
    complex_ = any(np.iscomplexobj(x) for _, x in terms)
    re = im = None
    for k, (c, x) in enumerate(terms):
        c = float(c)
        xr = np.real(x).astype(np.float64)
        re = c * xr if k == 0 else re + c * xr
        if complex_:
            xi = np.imag(x).astype(np.float64) if np.iscomplexobj(x) else np.zeros(x.shape)
            im = c * xi if k == 0 else im + c * xi
    re = re.copy()
    if d:
        for i in range(first.shape[0]):
            re[i, i] = re[i, i] + float(d)
    return oracle.pack_complex(re, im) if complex_ else re


def zip_(a, b, f):
    complex_ = np.iscomplexobj(a) or np.iscomplexobj(b)
    re = f(np.real(a).astype(np.float64), np.real(b).astype(np.float64))
    if not complex_:
        return re
    ai = np.imag(a).astype(np.float64) if np.iscomplexobj(a) else np.zeros(a.shape)
    bi = np.imag(b).astype(np.float64) if np.iscomplexobj(b) else np.zeros(b.shape)
    return oracle.pack_complex(re, f(ai, bi))


def scaled(x, e):
    f = np.vectorize(lambda t: ldexp(float(t), e), otypes=[np.float64])
    if np.iscomplexobj(x):
        return oracle.pack_complex(f(x.real), f(x.imag))
    return f(x)


def mul(x, y):
    try:
        out = oracle.matmul(x, y)
    except oracle.EngineError as err:
        raise LinalgError(err.code) from None
    return as2d(out)


# The degree m and the scaling s the last call of expm took (None for a diagonal A), for the tests.
last = {}


def expm(v):
    last.clear()
    with np.errstate(all="ignore"):
        return _expm(v)


def _expm(v):
    v, a0 = prepare(v)
    r, c = a0.shape
    if r != c:
        raise LinalgError("square")
    if not finite(a0):
        raise LinalgError("finite")
    if not r:
        return np.zeros((0, 0))
    n = r
    complex_ = np.iscomplexobj(a0)
    off = a0.copy()
    np.fill_diagonal(off, 0)
    if not np.any(off):
        if complex_:
            out = np.zeros((n, n), dtype=np.complex128)
            for i in range(n):
                out[i, i] = np.exp(a0[i, i])
            return oracle.narrow(out)
        out = np.zeros((n, n))
        for i in range(n):
            out[i, i] = float(np.exp(np.float64(a0[i, i])))
        return oracle.tidy(out)
    a = a0
    A2 = mul(a, a)
    A4 = mul(A2, A2)
    A6 = mul(A2, A4)
    n4, n6 = norm1(A4), norm1(A6)

    def small(m, powers):
        b = B[m]
        odd, even = [], []
        for k in range(len(powers) - 1, -1, -1):
            odd.append((b[2 * k + 3], powers[k]))
            even.append((b[2 * k + 2], powers[k]))
        return mul(a, comb(odd, b[1])), comb(even, b[0])

    uv, s = None, 0
    if n4 <= POW[3][4] and n6 <= POW[3][6] and ell(a, 3) == 0:
        uv = small(3, [A2])
        last['m'] = 3
    elif n4 <= POW[5][4] and n6 <= POW[5][6] and ell(a, 5) == 0:
        uv = small(5, [A2, A4])
        last['m'] = 5
    if uv is None:
        A8 = mul(A4, A4)
        n8 = norm1(A8)
        if n6 <= POW[7][6] and n8 <= POW[7][8] and ell(a, 7) == 0:
            uv = small(7, [A2, A4, A6])
            last['m'] = 7
        elif n6 <= POW[9][6] and n8 <= POW[9][8] and ell(a, 9) == 0:
            uv = small(9, [A2, A4, A6, A8])
            last['m'] = 9
    if uv is None:
        n10 = norm1(mul(A4, A6))
        n1 = norm1(a)

        def fits(x, k, e):
            return ldexp(x, k * e) <= POW[13][k]
        while not ((fits(n6, 6, s) and fits(n8, 8, s)) or (fits(n8, 8, s) and fits(n10, 10, s)) or ldexp(n1, s) <= THETA13):
            s += 1
        last['ell'] = ell(scaled(a, s), 13)
        s += last['ell']
        b = B[13]
        S1, S2, S4, S6 = scaled(a, s), scaled(A2, 2 * s), scaled(A4, 4 * s), scaled(A6, 6 * s)
        inner = comb([(1, mul(S6, comb([(b[13], S6), (b[11], S4), (b[9], S2)]))), (b[7], S6), (b[5], S4), (b[3], S2)], b[1])
        U = mul(S1, inner)
        V = comb([(1, mul(S6, comb([(b[12], S6), (b[10], S4), (b[8], S2)]))), (b[6], S6), (b[4], S4), (b[2], S2)], b[0])
        uv = (U, V)
        last['m'] = 13
    U, V = uv
    try:
        X = oracle.narrow(numeric_ref.mldivide(zip_(V, U, lambda x, y: x - y), zip_(U, V, lambda x, y: x + y)))
    except numeric_ref.NumericError as err:
        raise LinalgError(err.code) from None
    last.update(s=s)
    for _ in range(s):
        X = mul(X, X)
    return oracle.narrow(X)
