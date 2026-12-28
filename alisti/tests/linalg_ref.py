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

# The steps of alisti/src/linalg.js (rank, pinv, expm, mpower, lu, qr, chol, cond, null, orth) in Python floats (IEEE 754 doubles), one operation at a time,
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
    t = None if tol is None else tol_of(tol)
    m, n = a.shape
    if m and n and not finite(a):
        return np.full((n, m), np.nan)  # as MATLAB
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


def exp_e(x):
    """e^x from expm1, as linalg.js expE."""
    em = lambda t: float(np.expm1(np.float64(t)))  # noqa: E731
    if x >= 0:
        return em(x) + 1
    if x > -700:
        return 1 / (em(-x) + 1)
    h = 1 / (em(-x / 2) + 1)
    return h * h


def slope_times(t, a, b):
    """t (e^b - e^a) / (b - a), as linalg.js slopeTimes."""
    if t == 0:
        return 0.0
    hi = max(a, b)
    d = min(a, b) - hi
    ratio = 1.0 if d == 0 else float(np.expm1(np.float64(d))) / d
    e = exp_e(hi)
    if 2.0 ** -1000 < e < math.inf:
        return t * (e * ratio)
    h = exp_e(hi / 2)
    return ((t * h) * h) * ratio


def cslope_times(t, a, b):
    """The same for complex values, as linalg.js cslopeTimes."""
    pair = lambda z: (z.real, z.imag)  # noqa: E731
    cexp = lambda z: complex(np.exp(np.complex128(z)))  # noqa: E731
    if t == 0:
        return 0j
    p, q = (a, b) if a.real >= b.real else (b, a)
    d = (q.real - p.real, q.imag - p.imag)
    ep = cexp(p)
    if d == (0.0, 0.0):
        return complex(*numeric_ref.cmul(pair(t), pair(ep)))
    if abs(d[0]) + abs(d[1]) >= 1:
        eq = cexp(q)
        return complex(*numeric_ref.cmul(pair(t), numeric_ref.cdiv((eq.real - ep.real, eq.imag - ep.imag), d)))
    s = math.sin(d[1] / 2)
    em = (float(np.expm1(np.float64(d[0]))) * math.cos(d[1]) - 2 * s * s, float(np.exp(np.float64(d[0]))) * math.sin(d[1]))
    return complex(*numeric_ref.cmul(pair(t), numeric_ref.cmul(pair(ep), numeric_ref.cdiv(em, d))))


def has_nan(x):
    return bool(np.any(np.isnan(np.asarray(x))))


def expm(v):
    last.clear()
    with np.errstate(all="ignore"):
        return _expm(v)


def _expm(v, plain=False):
    v, a0 = prepare(v)
    r, c = a0.shape
    if r != c:
        raise LinalgError("square")
    if not finite(a0):
        return np.full((r, r), np.nan)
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
    if not np.any(np.triu(a, 1)):
        # A lower triangular A goes as its transpose, as linalg.js.
        turned = _expm(np.ascontiguousarray(a.T))
        return np.ascontiguousarray(turned.T) if isinstance(turned, np.ndarray) and turned.ndim == 2 else turned
    upper = not np.any(np.tril(a, -1))

    def band(X, e):
        """X with the diagonal and the first diagonal beside it of e^(A 2^-e), for a triangular A, as linalg.js."""
        if not upper:
            return X
        last.update(band=True)
        out = np.array(X, dtype=np.complex128 if complex_ else np.float64)
        at = lambda i, j: complex(ldexp(float(a[i, j].real), e), ldexp(float(a[i, j].imag), e)) if complex_ else ldexp(float(a[i, j]), e)  # noqa: E731
        for i in range(n):
            out[i, i] = complex(np.exp(np.complex128(at(i, i)))) if complex_ else exp_e(at(i, i))
        for i in range(n - 1):
            r, c = i, i + 1
            out[r, c] = (cslope_times if complex_ else slope_times)(at(r, c), at(i, i), at(i + 1, i + 1))
        for i in range(1, n):
            for j in range(i):
                out[i, j] = 0
        return out

    def finish(X):
        """A NaN where A is finite: e^A from the balanced A, as linalg.js."""
        out = oracle.narrow(X)
        if plain or not has_nan(out):
            return out
        hr = [[float(a[i, j].real) for j in range(n)] for i in range(n)]
        hi = [[float(a[i, j].imag) for j in range(n)] for i in range(n)]
        scale = eigen_ref.cbalance(hr, hi) if complex_ else eigen_ref.balance(hr)
        if all(x == 1 for x in scale):
            return out
        B = oracle.pack_complex(np.array(hr), np.array(hi)) if complex_ else np.array(hr)
        Y = _expm(B, True)
        if not isinstance(Y, np.ndarray) or Y.ndim != 2 or has_nan(Y):
            return out
        last.update(rescue=True)
        steps = [exp_of(x) for x in scale]
        turn = lambda part: np.array([[ldexp(float(part[i, j]), steps[j] - steps[i]) for j in range(n)] for i in range(n)])  # noqa: E731
        if np.iscomplexobj(Y):
            return oracle.narrow(oracle.pack_complex(turn(Y.real), turn(Y.imag)))
        return turn(Y)

    A2 = mul(a, a)
    A4 = mul(A2, A2)
    A6 = mul(A2, A4)
    n4, n6 = norm1(A4), norm1(A6)
    if not (math.isfinite(n4) and math.isfinite(n6) and math.isfinite(norm1(a))):
        # A power of A or the sums of ||A||_1 overflowed: V e^D V' for A = A', else e^A = (e^(A 2^-t))^(2^t), as linalg.js.
        if np.array_equal(a, a.conj().T):
            last.update(eig=True)
            if complex_:
                return via_eig(a, lambda z: complex(float(np.exp(np.float64(z.real))), 0.0))[0]
            try:
                V, D = (as2d(x) for x in eigen_ref.eig(a, 2))
            except eigen_ref.EigenError as err:
                raise LinalgError(err.code) from None
            w = [float(np.exp(np.float64(D[k, k]))) for k in range(n)]
            out = np.zeros((n, n))
            for i in range(n):
                for j in range(n):
                    total = 0.0
                    for k in range(n):
                        total += (float(V[i, k]) * w[k]) * float(V[j, k])
                    out[i, j] = total
            return oracle.tidy(out)
        high = norm1(scaled(a, 64))
        t = 64
        while ldexp(high, t - 64) >= 2:
            t += 1
        X = as2d(_expm(scaled(a, t)))
        for k in range(t):
            X = band(mul(X, X), t - 1 - k)
        last.update(t=t)
        return finish(X)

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
    X = band(as2d(X), s)
    for k in range(s):
        X = band(mul(X, X), s - 1 - k)
    return finish(X)


# ----- the power of a matrix -----
def _numeric(f, *args):
    try:
        with np.errstate(all="ignore"):
            return f(*args)
    except numeric_ref.NumericError as err:
        raise LinalgError(err.code) from None


def whole_power(a, p):
    """A^p of a whole p, in the order of numpy.linalg.matrix_power, each product by Dot2."""
    if p == 0:
        return np.eye(a.shape[0])
    base = as2d(_numeric(numeric_ref.inv, a)) if p < 0 else a
    if np.iscomplexobj(base):
        base = as2d(oracle.narrow(base))
    k = int(abs(p))
    if k <= 3:
        out = base
        for _ in range(k - 1):
            out = mul(out, base)
        return oracle.narrow(out)
    square = out = None
    while k > 0:
        square = base if square is None else mul(square, square)
        k, bit = divmod(k, 2)
        if bit:
            out = square if out is None else mul(out, square)
    return oracle.narrow(out)


def power(x, y):
    """x^y of two complex numbers, as .^ : real when it can be, else numpy.power on complex128."""
    if x.imag == 0 and y.imag == 0 and (not x.real < 0 or float(y.real).is_integer()):
        return complex(float(numeric_ref.power(x.real, y.real)), 0.0)
    return complex(np.power(np.array([[x]], dtype=np.complex128), np.array([[y]], dtype=np.complex128))[0, 0])


# Above this cond(V, 1) the eigenvectors are too near dependent for A^p, which then comes from the Schur form.
VDEPEND = 1000.0
NEAR = 0.25


def times(x, y):
    return eigen_ref.mulplain(x[0], x[1], y[0], y[1])


def over(x, y):
    return eigen_ref.smith(x[0], x[1], y[0], y[1])


def plus(x, y):
    return x[0] + y[0], x[1] + y[1]


def less(x, y):
    return x[0] - y[0], x[1] - y[1]


def upper(n, f):
    return [[(0.0, 0.0) if j < i else f(i, j) for j in range(n)] for i in range(n)]


def as_pairs(a):
    a = as2d(a)
    return [[(float(np.real(z)), float(np.imag(z))) for z in r] for r in a]


def as_matrix(rows):
    return as2d(oracle.narrow(pairs(rows, len(rows), len(rows[0]))))


def rows_product(x, y):
    return as_pairs(mul(as_matrix(x), as_matrix(y)))


def back_solve(U, B):
    """X with U X = B, U upper triangular."""
    X = [[(0.0, 0.0)] * len(r) for r in B]
    for j in range(len(B[0]) if B else 0):
        for i in range(len(U) - 1, -1, -1):
            s = B[i][j]
            for k in range(i + 1, len(U)):
                s = less(s, times(U[i][k], X[k][j]))
            X[i][j] = over(s, U[i][i])
    return X


def root_of(T):
    """The square root of an upper triangular matrix, column by column."""
    n = len(T)
    R = upper(n, lambda i, j: (0.0, 0.0))
    for j in range(n):
        R[j][j] = eigen_ref.csqrt(*T[j][j])
        for i in range(j - 1, -1, -1):
            s = T[i][j]
            for k in range(i + 1, j):
                s = less(s, times(R[i][k], R[k][j]))
            by = plus(R[i][i], R[j][j])
            R[i][j] = tuple(0.0 if x == 0 else eigen_ref.fdiv(x, 0.0) for x in s) if by == (0.0, 0.0) else over(s, by)
    return R


def pade_of(X, p):
    """(I - X)^p by its continued fraction of degree 7, from the bottom up (Higham and Lin 2011)."""
    n, (pr, pi) = len(X), p

    def c(i):
        j = i // 2
        if i == 1:
            return -pr, -pi
        den = 2 * (2 * j + 1) if i % 2 else 2 * (2 * j - 1)
        return ((-j - pr) / den, -pi / den) if i % 2 else ((pr - j) / den, pi / den)

    def with_one(Y):
        return upper(n, lambda i, j: (1 + Y[i][j][0], Y[i][j][1]) if i == j else Y[i][j])

    Y = upper(n, lambda i, j: times(c(14), X[i][j]))
    for i in range(13, 0, -1):
        Y = back_solve(with_one(Y), upper(n, lambda a, b: times(c(i), X[a][b])))
    return with_one(Y)


def power_of(T, p):
    """T^p of an upper triangular T with no 0 on its diagonal: square roots until T is near I, pade_of, squarings."""
    n, (pr, pi) = len(T), p
    if not n:
        return []
    if n == 1:
        z = power(complex(*T[0][0]), complex(pr, pi))
        return [[(z.real, z.imag)]]
    if pr >= 1:
        whole = as_pairs(whole_power(as_matrix(T), float(math.floor(pr))))
        if pr == math.floor(pr) and pi == 0:
            return whole
        return rows_product(whole, power_of(T, (pr - math.floor(pr), pi)))
    up = 0
    while eigen_ref.cabs(pr, pi) / 2.0 ** up >= 1:
        up += 1

    def rest(R):
        return upper(n, lambda i, j: ((1.0 if i == j else 0.0) - R[i][j][0], 0.0 - R[i][j][1]))

    R, roots = T, 0
    while norm1(as_matrix(rest(R))) > NEAR and roots < 1100:
        R, roots = root_of(R), roots + 1
    F = pade_of(rest(R), (pr / 2.0 ** up, pi / 2.0 ** up))
    for step in range(roots, -up - 1, -1):
        if step < roots:
            F = rows_product(F, F)
        by = 2.0 ** -(step + up)

        def diagonal(i):
            z = power(complex(*T[i][i]), complex(pr * by, pi * by))
            return z.real, z.imag

        F = upper(n, lambda i, j: diagonal(i) if i == j else F[i][j])
    return F


def zeros_last(T, Z):
    """Takes the zeros of the diagonal of T to the end, by rotations that go into Z too. Gives how many there are."""
    n, zero = len(T), (0.0, 0.0)

    def conj(x):
        return x[0], -x[1]

    for _ in range(n):
        for k in range(n - 1):
            a, b, c = T[k][k], T[k][k + 1], T[k + 1][k + 1]
            if a != zero or c == zero:
                continue
            size = eigen_ref.hyp(eigen_ref.cabs(*b), eigen_ref.cabs(*c))
            u = [(x[0] / size, x[1] / size) for x in (b, c)]
            w = [(-u[1][0], u[1][1]), (u[0][0], -u[0][1])]
            for rows in (T, Z):
                for row in rows:
                    x, y = row[k], row[k + 1]
                    row[k], row[k + 1] = plus(times(x, u[0]), times(y, u[1])), plus(times(x, w[0]), times(y, w[1]))
            for j in range(n):
                x, y = T[k][j], T[k + 1][j]
                T[k][j] = plus(times(conj(u[0]), x), times(conj(u[1]), y))
                T[k + 1][j] = plus(times(conj(w[0]), x), times(conj(w[1]), y))
            T[k][k], T[k + 1][k], T[k + 1][k + 1] = c, zero, zero
    return sum(T[i][i] == zero for i in range(n))


def via_schur(a, p):
    """A^p of an A whose eigenvectors are nearly dependent, from its Schur form, as linalg.js viaSchur."""
    form = eigen_ref.schur_form(a)
    if form is None:
        raise LinalgError("converge")
    T, Z = form
    n, zero = len(T), (0.0, 0.0)
    small = n * 2.0 ** -52 * norm1(as_matrix(T))
    count = zeros_last(T, Z)
    k = n - count
    d = [complex(*T[i][i]) for i in range(n)]
    if not count:
        F = power_of(T, p)
    else:
        N = [[zero if eigen_ref.cabs(*x) <= small else x for x in r[k:]] for r in T[k:]]
        m, Q = 1, N
        while any(x != zero for r in Q for x in r):
            m, Q = m + 1, rows_product(Q, N)
        if not p[0] > m - 1:
            wide = p[1] != 0 or np.iscomplexobj(a)
            return np.full((n, n), complex(math.nan, math.nan)) if wide else np.full((n, n), math.nan), d
        F = upper(n, lambda i, j: zero)
        P = [r[:k] for r in T[:k]]
        top = power_of(P, p)
        side = rows_product(top, [r[k:] for r in T[:k]]) if k else []
        for i in range(k):
            F[i][:k] = top[i]
        for j in range(count):
            right = []
            for i in range(k):
                s = side[i][j]
                for t in range(j):
                    s = plus(s, times(F[i][k + t], N[t][j]))
                right.append([s])
            for i, r in enumerate(back_solve(P, right)):
                F[i][k + j] = r[0]
    back = [[(r[i][0], -r[i][1]) for r in Z] for i in range(n)]
    return as_matrix(rows_product(rows_product(Z, F), back)), d


def via_eig(a, f, limit=math.inf):
    """V f(D) V^-1 from [V, D] = eig(A), with V' for V^-1 when A = A'. Gives the result and the eigenvalues, or None when
    cond(V, 1) is above the limit."""
    n = a.shape[0]
    try:
        V, D = (as2d(x) for x in eigen_ref.eig(a, 2))
    except eigen_ref.EigenError as err:
        raise LinalgError(err.code) from None
    if limit < math.inf and not np.array_equal(a, a.conj().T) and not cond(V, 1.0) <= limit:
        return None
    d = [complex(D[j, j]) for j in range(n)]
    w = [f(z) for z in d]
    left = np.zeros((n, n), dtype=np.complex128)
    for i in range(n):
        for j in range(n):
            left[i, j] = complex(*numeric_ref.cmul((float(V[i, j].real), float(V[i, j].imag)), (w[j].real, w[j].imag)))
    left = as2d(oracle.narrow(left))
    if np.array_equal(a, a.conj().T):
        X = mul(left, np.ascontiguousarray(V.conj().T))
    else:
        X = as2d(_numeric(numeric_ref.mrdivide, left, V))
    return oracle.narrow(X), d


def mpower(a, b):
    a, b = oracle.to_double(a), oracle.to_double(b)
    up = np.size(b) == 1
    x, s = (a, b) if up else (b, a)
    if np.size(s) != 1 or np.ndim(x) != 2 or x.shape[0] != x.shape[1]:
        raise LinalgError("matrix")
    if not x.size:
        return np.zeros((0, 0))
    s = complex(np.asarray(s).reshape(-1)[0])
    cx = np.iscomplexobj(x)
    if up and s == 0 and np.isnan(x).any():
        return np.full(x.shape, np.nan)
    if up and s.imag == 0 and s.real.is_integer():
        return whole_power(x, s.real)
    # A NaN or an Inf in the matrix, or a NaN as the number, leaves NaN in every place, as MATLAB. Inf is an error.
    if not finite(x) or math.isnan(s.real) or math.isnan(s.imag):
        wide = s.imag != 0 or (cx and finite(x))
        return np.full(x.shape, complex(math.nan, math.nan)) if wide else np.full(x.shape, np.nan)
    if not np.isfinite(s):
        raise LinalgError("finite")
    n = x.shape[0]
    with np.errstate(all="ignore"):
        if up:
            X, d = via_eig(x, lambda z: power(z, s), VDEPEND) or via_schur(x, (s.real, s.imag))
            real = not cx and s.imag == 0 and all(z.imag != 0 or z.real >= 0 for z in d)
            return oracle.tidy(np.array(X.real)) if real else X
        off = x.copy()
        np.fill_diagonal(off, 0)
        if not np.any(off):
            out = np.zeros((n, n), dtype=np.complex128)
            for i in range(n):
                out[i, i] = power(s, complex(x[i, i]))
            return oracle.narrow(out)
        if s == 0:
            X, _ = via_eig(x, lambda z: power(0j, z))
            return X if cx else oracle.tidy(np.array(X.real))
        if s.imag == 0 and s.real > 0 and not cx:
            return expm(np.log(np.float64(s.real)) * x)
        log = np.array([[complex(np.log(np.float64(s.real)), 0.0)]]) if s.imag == 0 and s.real > 0 \
            else np.log(np.array([[s]], dtype=np.complex128))
        return expm(oracle.narrow(np.multiply(log, x.astype(np.complex128))))


# ----- lu, qr and chol -----
def read(v):
    """The rows of v, each value a number or a pair (re, im) when v is complex."""
    _, a = prepare(v)
    cx = np.iscomplexobj(a)
    rows = [[(float(z.real), float(z.imag)) if cx else float(z) for z in r] for r in a]
    return a.shape[0], a.shape[1], cx, rows


def write(rows, r, c, cx):
    if not r or not c:
        return np.zeros((r, c))
    if not cx:
        return np.array(rows, dtype=np.float64).reshape(r, c)
    return oracle.narrow(pairs(rows, r, c))


def pairs(rows, r, c):
    out = np.zeros((r, c), dtype=np.complex128)
    for i in range(r):
        for j in range(c):
            out.real[i, j], out.imag[i, j] = rows[i][j]
    return out


def grid(r, c, f):
    return [[f(i, j) for j in range(c)] for i in range(r)]


def lu(v, n=1, option=None):
    if option not in (None, "matrix", "vector"):
        raise LinalgError("luopt")
    m, c, cx, rows = read(v)
    with np.errstate(all="ignore"):
        f, piv, _ = (numeric_ref.clu if cx else numeric_ref.lu)(rows)
    if n < 2:
        return [write(f, m, c, cx)]
    k = min(m, c)
    zero, one = ((0.0, 0.0), (1.0, 0.0)) if cx else (0.0, 1.0)
    L = grid(m, k, lambda i, j: f[i][j] if i > j else one if i == j else zero)
    U = write(grid(k, c, lambda i, j: f[i][j] if i <= j else zero), k, c, cx)
    if n == 2:
        back = [None] * m
        for i, p in enumerate(piv):
            back[p] = L[i]
        return [write(back, m, k, cx), U]
    if option == "vector":
        P = np.array([[p + 1.0 for p in piv]]).reshape(1, m)
    else:
        P = np.array(grid(m, m, lambda i, j: float(piv[i] == j))).reshape(m, m)
    return [write(L, m, k, cx), U, P]


def _cx(z):
    return z if isinstance(z, tuple) else (z, 0.0)


def _reflect(a, tau, v, j, c, cx):
    """Column c of a, from row j down, minus tau (v' a) v."""
    if not cx:
        w = a[j][c]
        for i in range(1, len(v)):
            w += v[i] * a[j + i][c]
        w *= tau
        for i, x in enumerate(v):
            a[j + i][c] -= x * w
        return
    w = a[j][c]
    for i in range(1, len(v)):
        t = numeric_ref.cmul((v[i][0], -v[i][1]), a[j + i][c])
        w = (w[0] + t[0], w[1] + t[1])
    w = numeric_ref.cmul(tau, w)
    for i, x in enumerate(v):
        a[j + i][c] = numeric_ref.csub(a[j + i][c], numeric_ref.cmul(x, w))


def _reflectors(rows, m, n, cx):
    """R below LAPACK's signs (dgeqr2 and dlarfg, or zgeqr2 and zlarfg), and the reflectors, None where H is I."""
    a = [r[:] for r in rows]
    hs = []
    div = numeric_ref.div
    for j in range(min(m, n)):
        x = [a[i][j] for i in range(j, m)]
        p, q = _cx(x[0])
        if q == 0 and all(_cx(t) == (0.0, 0.0) for t in x[1:]):
            hs.append(None)
            continue
        size = numeric_ref.norm2([t for z in x for t in z] if cx else x)
        beta = size if math.copysign(1.0, p) < 0 and not math.isnan(p) else -size
        if cx:
            tau = (div(beta - p, beta), div(-q, beta))
            v = [(1.0, 0.0)] + [numeric_ref.cdiv(t, (p - beta, q)) for t in x[1:]]
            back = (tau[0], -tau[1])
        else:
            back = tau = div(beta - p, beta)
            v = [1.0] + [div(t, p - beta) for t in x[1:]]
        for c in range(j + 1, n):
            _reflect(a, back, v, j, c, cx)
        for i in range(j, m):
            value = beta if i == j else 0.0
            a[i][j] = (value, 0.0) if cx else value
        hs.append((tau, v))
    return a, hs


def qr(v, n=1, option=None):
    if option is not None and option != "econ" and not (isinstance(option, (float, np.floating)) and option == 0):
        raise LinalgError("qropt")
    m, c, cx, rows = read(v)
    size = m if option is None else min(m, c)
    with np.errstate(all="ignore"):
        a, hs = _reflectors(rows, m, c, cx)
        zero, one = ((0.0, 0.0), (1.0, 0.0)) if cx else (0.0, 1.0)
        R = write(grid(size, c, lambda i, j: a[i][j] if i <= j else zero), size, c, cx)
        if n < 2:
            return [R]
        q = grid(m, size, lambda i, j: one if i == j else zero)
        for j in range(len(hs) - 1, -1, -1):
            if hs[j]:
                for t in range(j, size):
                    _reflect(q, *hs[j], j, t, cx)
    return [write(q, m, size, cx), R]


def chol(v, n=1, option=None):
    if option not in (None, "upper", "lower"):
        raise LinalgError("cholopt")
    lower = option == "lower"
    m, c, cx, rows = read(v)
    if m != c:
        raise LinalgError("square")
    div, dot2 = numeric_ref.div, numeric_ref.dot2
    R = grid(m, m, lambda i, j: (0.0, 0.0))
    p = 0
    with np.errstate(all="ignore"):
        for j in range(m):
            for i in range(j + 1):
                re, im = _cx(rows[j][i] if lower else rows[i][j])
                im = -im if lower else im
                xs, yr, zs, yi = [re], [1.0], [im], [1.0]
                for k in range(i):
                    (a, b), (e, f) = R[k][i], R[k][j]
                    xs.append(-a)
                    yr.append(e)
                    if cx:
                        xs.append(-b)
                        yr.append(f)
                        zs += [-a, b]
                        yi += [f, e]
                s = dot2(xs, yr)
                if i < j:
                    R[i][j] = (div(s, R[i][i][0]), div(dot2(zs, yi), R[i][i][0]) if cx else 0.0)
                elif im != 0 or not s > 0:
                    p = j + 1
                else:
                    R[j][j] = (math.sqrt(s), 0.0)
            if p:
                break
    if p and n < 2:
        raise LinalgError("posdef")
    size = p - 1 if p else m
    out = grid(size, size, lambda i, j: (R[j][i][0], -R[j][i][1]) if lower else R[i][j])
    return [write(out if cx else [[t[0] for t in r] for r in out], size, size, cx), float(p)]


# ----- cond, null and orth -----
def cond(v, p=None):
    kind = 2.0 if p is None else math.inf if isinstance(p, str) and p in ("inf", "Inf") else p
    if not (isinstance(kind, str) and kind == "fro"
            or isinstance(kind, (float, np.floating)) and kind in (1, 2, math.inf)):
        raise LinalgError("condp")
    v, a = prepare(v)
    r, c = a.shape
    # Only the 2-norm takes a matrix that is not square, also an empty one, as MATLAB.
    if kind != 2 and r != c:
        raise LinalgError("square")
    if not a.size:
        return 0.0
    # As MATLAB: NaN for an A with a NaN or an Inf, and for a matrix of zeros when p is not 2 (0 times Inf).
    if not finite(a):
        return math.nan
    kind = kind if isinstance(kind, str) else float(kind)
    with np.errstate(all="ignore"):
        if kind == 2:
            s = eigen_ref.svd(v, 1)[0].reshape(-1)
            out = numeric_ref.div(s[0], s[-1])
            return math.inf if math.isnan(out) else float(out)
        back = numeric_ref.norm(oracle.tidy(np.asarray(numeric_ref.inv(v))), kind)
        return float(numeric_ref.norm(v, kind) * (math.inf if math.isnan(back) else back))


def split(v, tol, option):
    v, a = prepare(v)
    if not finite(a):
        raise LinalgError("finite")
    t = None if tol is None else tol_of(tol)
    m, n = a.shape
    if not a.size:
        return m, n, None, None, 0
    U, S, V = (as2d(x) for x in eigen_ref.svd(v, 3, option))
    s = [float(S[i, i]) for i in range(min(m, n))]
    limit = default_tol(m, n, s[0]) if t is None else t
    return m, n, U, V, sum(1 for x in s if x > limit)


def null(v, tol=None):
    m, n, _, V, r = split(v, tol, 0.0)
    if not n:
        return np.zeros((0, 0))
    return oracle.narrow(np.ascontiguousarray(V[:, r:])) if m else np.eye(n)


def orth(v, tol=None):
    m, n, U, _, r = split(v, tol, "econ")
    return oracle.narrow(np.ascontiguousarray(U[:, :r])) if m and n else np.zeros((m, 0))
