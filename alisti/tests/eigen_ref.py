#!/usr/bin/env python3
"""
  Alisti Eigen Reference

  Copyright (c) 2026, Augusto Damasceno.
  All rights reserved.

  SPDX-License-Identifier: BSD-2-Clause
"""

__author__ = "Augusto Damasceno"
__version__ = "0.1"
__copyright__ = "Copyright (c) 2026, Augusto Damasceno."
__license__ = "BSD-2-Clause"

# The steps of alisti/src/eigen.js in Python floats (IEEE 754 doubles), one operation at a time, so the results are
# the same bits: Jacobi for symmetric matrices, balance + orthes + hqr for the others, roots, and one-sided Jacobi
# for singular values. test_eigen.py checks eigen.js against these steps, bit for bit, and both against mpmath.

import math

import numpy as np

EPS = 2.0 ** -52
MAX_SWEEPS = 60
SMALL = 2.0 ** -1022 / EPS


class EigenError(Exception):
    def __init__(self, code):
        super().__init__(code)
        self.code = code


def dot2(xs, ys):
    """Dot2 of Ogita, Rump and Oishi, as matrix.js dot2."""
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


def symmetric(a):
    return all(a[i][j] == a[j][i] for i in range(len(a)) for j in range(len(a)))


def tangent(zeta):
    if abs(zeta) > 2.0 ** 500:
        return 1.0 / (2.0 * zeta)
    t = 1.0 / (abs(zeta) + math.sqrt(1.0 + zeta * zeta))
    return -t if zeta < 0 else t


def scale_of(rows):
    big = max((abs(x) for r in rows for x in r), default=0.0)
    if big == 0:
        return 1.0, 1.0
    first = 2.0 ** 600 if big < 2.0 ** -900 else 2.0 ** -600 if big > 2.0 ** 900 else 1.0
    scale = 1.0
    while big * first * scale >= 2:
        scale /= 2.0
    while big * first * scale < 1:
        scale *= 2.0
    return first, scale


SCALE_TOP = 2.0 ** 459


def prescale(rows):
    """Two powers of 2 for a matrix that is not symmetric, as eigen.js prescale: those of scale_of below 2^-300,
    and above 2^459 the ones that take the largest |value| to just under 2^459."""
    big = max((abs(x) for r in rows for x in r), default=0.0)
    if big == 0 or 2.0 ** -300 <= big < SCALE_TOP:
        return 1.0, 1.0
    if big < 2.0 ** -300:
        return scale_of(rows)
    first = 2.0 ** -300 if big >= 2.0 ** 760 else 1.0
    unit = 1.0
    while big * first * unit >= SCALE_TOP:
        unit /= 2.0
    return first, unit


SCALE_MIN = 2.0 ** -970
SCALE_MAX = 2.0 ** 970


def scale_fits(now, f):
    """Whether a step of balance keeps the scale of a row inside SCALE_MIN to SCALE_MAX, as eigen.js scaleFits."""
    return not ((f < 1 and now < 1 and f * now <= SCALE_MIN) or (f > 1 and now > 1 and now >= SCALE_MAX / f))


def jacobi_eig(rows):
    n = len(rows)
    first, scale = scale_of(rows)
    a = [[x * first * scale for x in r] for r in rows]
    v = [[1.0 if i == j else 0.0 for j in range(n)] for i in range(n)]
    for _ in range(MAX_SWEEPS):
        rotated = False
        for p in range(n - 1):
            for q in range(p + 1, n):
                apq = a[p][q]
                if apq == 0 or abs(apq) <= EPS * math.sqrt(abs(a[p][p])) * math.sqrt(abs(a[q][q])):
                    continue
                rotated = True
                t = tangent((a[q][q] - a[p][p]) / (2.0 * apq))
                c = 1.0 / math.sqrt(1.0 + t * t)
                s = t * c
                tau = s / (1.0 + c)
                a[p][p] -= t * apq
                a[q][q] += t * apq
                a[p][q] = a[q][p] = 0.0
                for k in range(n):
                    if k in (p, q):
                        continue
                    g, h = a[k][p], a[k][q]
                    a[k][p] = g - s * (h + g * tau)
                    a[k][q] = h + s * (g - h * tau)
                    a[p][k], a[q][k] = a[k][p], a[k][q]
                for k in range(n):
                    g, h = v[k][p], v[k][q]
                    v[k][p] = g - s * (h + g * tau)
                    v[k][q] = h + s * (g - h * tau)
        if not rotated:
            break
    return [a[i][i] / scale / first for i in range(n)], v


def ascending(d):
    return sorted(range(len(d)), key=lambda i: (d[i], i))


def balance(h):
    n = len(h)
    scale = [1.0] * n
    noconv = True
    while noconv:
        noconv = False
        for i in range(n):
            c = r = 0.0
            for j in range(n):
                if j == i:
                    continue
                c += abs(h[j][i])
                r += abs(h[i][j])
            if c == 0 or r == 0:
                continue
            g = r / 2.0
            f = 1.0
            s = c + r
            while c < g:
                f *= 2.0
                c *= 4.0
            g = r * 2.0
            while c >= g:
                f /= 2.0
                c /= 4.0
            if (c + r) / f < 0.95 * s and scale_fits(scale[i], f):
                noconv = True
                g = 1.0 / f
                scale[i] *= f
                for j in range(n):
                    if j != i:
                        h[i][j] *= g
                for j in range(n):
                    if j != i:
                        h[j][i] *= f
    return scale


def orthes(h, V=None):
    n = len(h)
    ort = [0.0] * n
    for m in range(1, n - 1):
        scale = 0.0
        for i in range(m, n):
            scale += abs(h[i][m - 1])
        if scale == 0:
            continue
        hh = 0.0
        for i in range(n - 1, m - 1, -1):
            ort[i] = h[i][m - 1] / scale
            hh += ort[i] * ort[i]
        g = math.sqrt(hh)
        if ort[m] > 0:
            g = -g
        hh -= ort[m] * g
        ort[m] -= g
        for j in range(m, n):
            f = 0.0
            for i in range(n - 1, m - 1, -1):
                f += ort[i] * h[i][j]
            f /= hh
            for i in range(m, n):
                h[i][j] -= f * ort[i]
        for i in range(n):
            f = 0.0
            for j in range(n - 1, m - 1, -1):
                f += ort[j] * h[i][j]
            f /= hh
            for j in range(m, n):
                h[i][j] -= f * ort[j]
        ort[m] *= scale
        h[m][m - 1] = scale * g
    if V is None:
        return
    for i in range(n):
        for j in range(n):
            V[i][j] = 1.0 if i == j else 0.0
    for m in range(n - 2, 0, -1):
        if h[m][m - 1] == 0:
            continue
        for i in range(m + 1, n):
            ort[i] = h[i][m - 1]
        for j in range(m, n):
            g = 0.0
            for i in range(m, n):
                g += ort[i] * V[i][j]
            g = fdiv(fdiv(g, ort[m]), h[m][m - 1])
            for i in range(m, n):
                V[i][j] += g * ort[i]


def fdiv(a, b):
    """a / b as JavaScript gives it: Inf or NaN for a zero b."""
    with np.errstate(all="ignore"):
        return float(np.float64(a) / np.float64(b))


def hqr(h, V=None):
    nn = len(h)
    d, e = [0.0] * nn, [0.0] * nn
    n = nn - 1
    exshift = p = q = r = s = z = 0.0
    w = x = y = 0.0
    norm = 0.0
    for i in range(nn):
        for j in range(max(i - 1, 0), nn):
            norm += abs(h[i][j])
    it = total = 0
    while n >= 0:
        l = n
        while l > 0:
            sub = abs(h[l][l - 1])
            if sub <= SMALL * nn:
                break
            s = abs(h[l - 1][l - 1]) + abs(h[l][l])
            if s == 0:
                s = norm
            if sub <= EPS * s:
                ab = max(sub, abs(h[l - 1][l]))
                ba = min(sub, abs(h[l - 1][l]))
                aa = max(abs(h[l][l]), abs(h[l - 1][l - 1] - h[l][l]))
                bb = min(abs(h[l][l]), abs(h[l - 1][l - 1] - h[l][l]))
                t = aa + ab
                if ba * fdiv(ab, t) <= max(SMALL * nn, EPS * (bb * fdiv(aa, t))):
                    break
            l -= 1
        if l == n:
            h[n][n] += exshift
            d[n], e[n] = h[n][n], 0.0
            n -= 1
            it = 0
        elif l == n - 1:
            # Below 2^-480 the three values are multiplied by u, a power of 2, and the roots divided by it.
            half = (h[n - 1][n - 1] - h[n][n]) / 2.0
            top = abs(h[n][n - 1])
            for t in (abs(h[n - 1][n]), abs(half)):
                if t > top or t != t:
                    top = t
            u = 2.0 ** 1000 if top < 2.0 ** -980 else 2.0 ** 500 if top < 2.0 ** -480 else 1.0
            low = h[n][n - 1] * u
            w = low * (h[n - 1][n] * u)
            p = half * u
            q = p * p + w
            z = math.sqrt(abs(q))
            h[n][n] += exshift
            h[n - 1][n - 1] += exshift
            x = h[n][n]
            if q >= 0:
                z = p + z if p >= 0 else p - z
                d[n - 1] = x + z / u
                d[n] = d[n - 1]
                if z != 0:
                    d[n] = x - w / z / u
                e[n - 1] = e[n] = 0.0
                x = low
                s = abs(x) + abs(z)
                p = x / s
                q = z / s
                r = math.sqrt(p * p + q * q)
                p /= r
                q /= r
                for j in range(n - 1, nn):
                    z = h[n - 1][j]
                    h[n - 1][j] = q * z + p * h[n][j]
                    h[n][j] = q * h[n][j] - p * z
                for i in range(n + 1):
                    z = h[i][n - 1]
                    h[i][n - 1] = q * z + p * h[i][n]
                    h[i][n] = q * h[i][n] - p * z
                if V is not None:
                    for i in range(nn):
                        z = V[i][n - 1]
                        V[i][n - 1] = q * z + p * V[i][n]
                        V[i][n] = q * V[i][n] - p * z
            else:
                d[n - 1] = d[n] = x + p / u
                e[n - 1], e[n] = z / u, -z / u
            n -= 2
            it = 0
        else:
            x = h[n][n]
            y = w = 0.0
            if l < n:
                y = h[n - 1][n - 1]
                w = h[n][n - 1] * h[n - 1][n]
            if it == 10:
                exshift += x
                for i in range(n + 1):
                    h[i][i] -= x
                s = abs(h[n][n - 1]) + abs(h[n - 1][n - 2])
                x = y = 0.75 * s
                w = -0.4375 * s * s
            if it == 30:
                s = (y - x) / 2.0
                s = s * s + w
                if s > 0:
                    s = math.sqrt(s)
                    if y < x:
                        s = -s
                    s = x - w / ((y - x) / 2.0 + s)
                    for i in range(n + 1):
                        h[i][i] -= s
                    exshift += s
                    x = y = w = 0.964
            it += 1
            total += 1
            if total > 30 * nn:
                return None
            m = n - 2
            while m >= l:
                z = h[m][m]
                r = x - z
                s = y - z
                p = (r * s - w) / h[m + 1][m] + h[m][m + 1]
                q = h[m + 1][m + 1] - z - r - s
                r = h[m + 2][m + 1]
                s = abs(p) + abs(q) + abs(r)
                p /= s
                q /= s
                r /= s
                if m == l:
                    break
                if abs(h[m][m - 1]) * (abs(q) + abs(r)) < EPS * (abs(p) * (abs(h[m - 1][m - 1]) + abs(z)
                                                                         + abs(h[m + 1][m + 1]))):
                    break
                m -= 1
            for i in range(m + 2, n + 1):
                h[i][i - 2] = 0.0
                if i > m + 2:
                    h[i][i - 3] = 0.0
            for k in range(m, n):
                notlast = k != n - 1
                if k != m:
                    p = h[k][k - 1]
                    q = h[k + 1][k - 1]
                    r = h[k + 2][k - 1] if notlast else 0.0
                    x = abs(p) + abs(q) + abs(r)
                    if x == 0:
                        continue
                    p /= x
                    q /= x
                    r /= x
                s = math.sqrt(p * p + q * q + r * r)
                if p < 0:
                    s = -s
                if s != 0:
                    if k != m:
                        h[k][k - 1] = -s * x
                    elif l != m:
                        h[k][k - 1] = -h[k][k - 1]
                    p += s
                    x = p / s
                    y = q / s
                    z = r / s
                    q /= p
                    r /= p
                    for j in range(k, nn):
                        p = h[k][j] + q * h[k + 1][j]
                        if notlast:
                            p += r * h[k + 2][j]
                            h[k + 2][j] -= p * z
                        h[k][j] -= p * x
                        h[k + 1][j] -= p * y
                    for i in range(min(n, k + 3) + 1):
                        p = x * h[i][k] + y * h[i][k + 1]
                        if notlast:
                            p += z * h[i][k + 2]
                            h[i][k + 2] -= p * r
                        h[i][k] -= p
                        h[i][k + 1] -= p * q
                    if V is not None:
                        for i in range(nn):
                            p = x * V[i][k] + y * V[i][k + 1]
                            if notlast:
                                p += z * V[i][k + 2]
                                V[i][k + 2] -= p * r
                            V[i][k] -= p
                            V[i][k + 1] -= p * q
    return d, e, norm


def cdiv(xr, xi, yr, yi):
    """JAMA's complex division in hqr2."""
    if abs(yr) > abs(yi):
        r = fdiv(yi, yr)
        d = yr + r * yi
        return fdiv(xr + r * xi, d), fdiv(xi - r * xr, d)
    r = fdiv(yr, yi)
    d = yi + r * yr
    return fdiv(r * xr + xi, d), fdiv(r * xi - xr, d)


def schur_vectors(h, d, e, norm, V):
    """The end of JAMA's hqr2, as eigen.js schurVectors."""
    nn = len(h)
    if norm == 0:
        return
    r = s = z = 0.0
    for n in range(nn - 1, -1, -1):
        p, q = d[n], e[n]
        if q == 0:
            l = n
            h[n][n] = 1.0
            for i in range(n - 1, -1, -1):
                w = h[i][i] - p
                r = 0.0
                for j in range(l, n + 1):
                    r += h[i][j] * h[j][n]
                if e[i] < 0:
                    z, s = w, r
                else:
                    l = i
                    if e[i] == 0:
                        h[i][n] = fdiv(-r, w) if w != 0 else fdiv(-r, EPS * norm)
                    else:
                        x = h[i][i + 1]
                        y = h[i + 1][i]
                        q = (d[i] - p) * (d[i] - p) + e[i] * e[i]
                        t = fdiv(x * s - z * r, q)
                        h[i][n] = t
                        h[i + 1][n] = fdiv(-r - w * t, x) if abs(x) > abs(z) else fdiv(-s - y * t, z)
                    t = abs(h[i][n])
                    if (EPS * t) * t > 1:
                        for j in range(i, n + 1):
                            h[j][n] = fdiv(h[j][n], t)
        elif q < 0:
            l = n - 1
            if abs(h[n][n - 1]) > abs(h[n - 1][n]):
                h[n - 1][n - 1] = fdiv(q, h[n][n - 1])
                h[n - 1][n] = fdiv(-(h[n][n] - p), h[n][n - 1])
            else:
                h[n - 1][n - 1], h[n - 1][n] = cdiv(0.0, -h[n - 1][n], h[n - 1][n - 1] - p, q)
            h[n][n - 1] = 0.0
            h[n][n] = 1.0
            for i in range(n - 2, -1, -1):
                ra = sa = 0.0
                for j in range(l, n + 1):
                    ra += h[i][j] * h[j][n - 1]
                    sa += h[i][j] * h[j][n]
                w = h[i][i] - p
                if e[i] < 0:
                    z, r, s = w, ra, sa
                else:
                    l = i
                    if e[i] == 0:
                        h[i][n - 1], h[i][n] = cdiv(-ra, -sa, w, q)
                    else:
                        x = h[i][i + 1]
                        y = h[i + 1][i]
                        vr = (d[i] - p) * (d[i] - p) + e[i] * e[i] - q * q
                        vi = (d[i] - p) * 2 * q
                        if vr == 0 and vi == 0:
                            vr = EPS * norm * (abs(w) + abs(q) + abs(x) + abs(y) + abs(z))
                        h[i][n - 1], h[i][n] = cdiv(x * r - z * ra + q * sa, x * s - z * sa - q * ra, vr, vi)
                        if abs(x) > abs(z) + abs(q):
                            h[i + 1][n - 1] = fdiv(-ra - w * h[i][n - 1] + q * h[i][n], x)
                            h[i + 1][n] = fdiv(-sa - w * h[i][n] - q * h[i][n - 1], x)
                        else:
                            h[i + 1][n - 1], h[i + 1][n] = cdiv(-r - y * h[i][n - 1], -s - y * h[i][n], z, q)
                    t = max(abs(h[i][n - 1]), abs(h[i][n]))
                    if (EPS * t) * t > 1:
                        for j in range(i, n + 1):
                            h[j][n - 1] = fdiv(h[j][n - 1], t)
                            h[j][n] = fdiv(h[j][n], t)
    for j in range(nn - 1, -1, -1):
        for i in range(nn):
            z = 0.0
            for k in range(j + 1):
                z += V[i][k] * h[k][j]
            V[i][j] = z


def cabs(re, im):
    """numpy.abs on complex128, as complex.js abs."""
    p, q = abs(re), abs(im)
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


def unit_vector(re, im):
    """As eigen.js unitVector: 2-norm 1, the largest value real and positive."""
    big, at = 0.0, 0
    for k in range(len(re)):
        a = cabs(re[k], im[k])
        if a > big:
            big, at = a, k
    if big == 0:
        return re, im
    xr = [fdiv(t, big) for t in re]
    xi = [fdiv(t, big) for t in im]
    s = 0.0
    for k in range(len(xr)):
        s += xr[k] * xr[k] + xi[k] * xi[k]
    norm = math.sqrt(s)
    size = cabs(xr[at], xi[at])
    ur = fdiv(fdiv(xr[at], size), norm)
    ui = fdiv(fdiv(-xi[at], size), norm)
    out_re = [t * ur - u * ui for t, u in zip(xr, xi)]
    out_im = [t * ui + u * ur for t, u in zip(xr, xi)]
    out_im[at] = 0.0
    return out_re, out_im


def eigenvectors(rows):
    """[V, D] = eig(A) for a square A that is not symmetric, as eigen.js eigenvectors."""
    n = len(rows)
    first, unit = prescale(rows)
    h = [[float(x) * first * unit for x in r] for r in rows]
    scale = balance(h)
    V = [[0.0] * n for _ in range(n)]
    orthes(h, V)
    out = hqr(h, V)
    if out is None:
        return None
    d, e, norm = out
    schur_vectors(h, d, e, norm, V)
    cols = []
    for j in range(n):
        col = lambda c: [V[i][c] * scale[i] for i in range(n)]  # noqa: E731
        if e[j] == 0:
            re, im = col(j), [0.0] * n
        elif e[j] > 0:
            re, im = col(j), col(j + 1)
        else:
            re, im = col(j - 1), [-t for t in col(j)]
        cols.append(unit_vector(re, im))
    return cols, [x / unit / first for x in d], [x / unit / first for x in e]


def eigenvalues(rows):
    """[re, im] of the eigenvalues, as eigen.js eigenvalues, or None when QR does not converge."""
    n = len(rows)
    if not n:
        return [], []
    if symmetric(rows):
        d, _ = jacobi_eig(rows)
        order = ascending(d)
        return [d[i] for i in order], [0.0] * n
    first, unit = prescale(rows)
    h = [[float(x) * first * unit for x in r] for r in rows]
    balance(h)
    orthes(h)
    out = hqr(h)
    return None if out is None else ([x / unit / first for x in out[0]], [x / unit / first for x in out[1]])


def column(re, im):
    """A column, complex128 unless every imaginary part is 0."""
    out = np.zeros((len(re), 1), dtype=np.complex128)
    out[:, 0].real, out[:, 0].imag = re, im
    if not np.any(out.imag != 0):
        return np.ascontiguousarray(out.real)
    return out


def rows_of(v):
    return [[float(x) for x in r] for r in np.atleast_2d(np.asarray(v, dtype=np.float64))]


def finite(rows):
    return all(math.isfinite(x) for r in rows for x in r)


def eig(v, nout=1):
    """eig(A), or [V, D] = eig(A) for a symmetric A, as eigen.js."""
    if np.iscomplexobj(v):
        return ceig(v, nout)
    shape = np.atleast_2d(np.asarray(v)).shape
    if shape[0] != shape[1]:
        raise EigenError("square")
    rows = rows_of(v) if np.size(v) else []
    if not finite(rows):
        # Every eigenvalue is NaN, as MATLAB, where NumPy stops. The vectors are an error in both.
        if nout < 2:
            return [np.full((len(rows), 1), np.nan)]
        raise EigenError("finite")
    n = len(rows)
    if nout < 2:
        out = eigenvalues(rows)
        if out is None:
            raise EigenError("converge")
        return [column(*out)]
    if not symmetric(rows):
        out = eigenvectors(rows)
        if out is None:
            raise EigenError("converge")
        cols, d, e = out
        V = np.zeros((n, n), dtype=np.complex128)
        D = np.zeros((n, n), dtype=np.complex128)
        for j, (re, im) in enumerate(cols):
            V.real[:, j], V.imag[:, j] = re, im
            D.real[j, j], D.imag[j, j] = d[j], e[j]
        real = lambda M: np.ascontiguousarray(M.real) if not np.any(M.imag != 0) else M  # noqa: E731
        return [real(V), real(D)]
    d, vec = jacobi_eig(rows)
    order = ascending(d)
    V, D = np.zeros((n, n)), np.zeros((n, n))
    for j, frm in enumerate(order):
        big = 0
        for i in range(n):
            if abs(vec[i][frm]) > abs(vec[big][frm]):
                big = i
        sign = -1.0 if vec[big][frm] < 0 else 1.0
        for i in range(n):
            V[i, j] = sign * vec[i][frm]
        D[j, j] = d[frm]
    return [V, D]


def roots(v):
    """roots(p) by the eigenvalues of the companion matrix, step by step as eigen.js roots."""
    if np.ndim(v) == 2 and np.shape(v)[0] > 1 and np.shape(v)[1] > 1:
        raise EigenError("vector")
    if np.iscomplexobj(v):
        return croots(v)
    a = np.asarray(v, dtype=np.float64)
    c = [float(x) for x in a.reshape(-1)]
    if isinstance(v, np.ndarray) and v.dtype == bool:
        # A logical p, as MATLAB R2026b: when all its roots are 0, they are logical values. Any other p stops there,
        # since eig takes no logical value.
        ones = [i for i, x in enumerate(c) if x]
        if ones and ones[-1] > ones[0]:
            raise EigenError("nological")
        return np.zeros((len(c) - 1 - ones[-1] if ones else 0, 1), dtype=bool)
    if not all(math.isfinite(x) for x in c):
        raise EigenError("finite")
    nz = [i for i, x in enumerate(c) if x != 0]
    if not nz:
        return np.zeros((0, 1))
    zeros = len(c) - 1 - nz[-1]
    c = c[nz[0]:nz[-1] + 1]
    d = [x / c[0] for x in c[1:]]
    while any(not math.isfinite(x) for x in d):
        c = c[1:]
        d = [x / c[0] for x in c[1:]]
    re, im = [0.0] * zeros, [0.0] * zeros
    n = len(c)
    if n > 1:
        comp = [[1.0 if i == j + 1 else 0.0 for j in range(n - 1)] for i in range(n - 1)]
        for j in range(n - 1):
            comp[0][j] = -d[j]
        out = eigenvalues(comp)
        if out is None:
            raise EigenError("converge")
        re += out[0]
        im += out[1]
    return column(re, im) if re else np.zeros((0, 1))


def one_sided(cols, m, n, vectors):
    """As eigen.js oneSided: (u, V, first, scale)."""
    first, scale = scale_of(cols)
    u = [[x * first * scale for x in col] for col in cols]
    V = [[1.0 if i == j else 0.0 for j in range(n)] for i in range(n)] if vectors else None

    def dot(a, b):
        s = 0.0
        for k in range(m):
            s += a[k] * b[k]
        return s
    for _ in range(MAX_SWEEPS):
        rotated = False
        for p in range(n - 1):
            for q in range(p + 1, n):
                alpha, beta, gamma = dot(u[p], u[p]), dot(u[q], u[q]), dot(u[p], u[q])
                if gamma == 0 or abs(gamma) <= EPS * math.sqrt(alpha) * math.sqrt(beta):
                    continue
                rotated = True
                t = tangent((beta - alpha) / (2.0 * gamma))
                c = 1.0 / math.sqrt(1.0 + t * t)
                s = t * c
                for k in range(m):
                    x, y = u[p][k], u[q][k]
                    u[p][k], u[q][k] = c * x - s * y, s * x + c * y
                if V is not None:
                    for k in range(n):
                        x, y = V[k][p], V[k][q]
                        V[k][p], V[k][q] = c * x - s * y, s * x + c * y
        if not rotated:
            break
    return u, V, first, scale


def tall(rows):
    m = len(rows)
    n = len(rows[0]) if m else 0
    if m >= n:
        return [[r[j] for r in rows] for j in range(n)], m, n, False
    return [list(r) for r in rows], n, m, True


def singular(rows):
    """Singular values, largest first, as eigen.js singular."""
    cols, m, n, _ = tall(rows)
    if not m or not n:
        return []
    if all(x == 0 for col in cols for x in col):
        return [0.0] * n
    u, _, first, scale = one_sided(cols, m, n, False)
    sv = [math.sqrt(dot2(col, col)) / scale / first for col in u]
    return sorted(sv, reverse=True)


def complete(basis, m, count):
    """As eigen.js complete: Gram-Schmidt, twice, on each of e1, e2...; the one with the most left joins."""
    out = [list(col) for col in basis]
    while len(out) < count:
        best, best_size = None, -1.0
        for e in range(m):
            w = [0.0] * m
            w[e] = 1.0
            for _ in range(2):
                for q in out:
                    d = 0.0
                    for k in range(m):
                        d += q[k] * w[k]
                    for k in range(m):
                        w[k] -= d * q[k]
            s = 0.0
            for k in range(m):
                s += w[k] * w[k]
            size = math.sqrt(s)
            if size > best_size:
                best, best_size = w, size
        out.append([x / best_size for x in best])
    return out


def decompose(rows, econ):
    """[U, S, V] as rows, as eigen.js decompose."""
    cols, m, n, wide = tall(rows)
    u, V, first, scale = one_sided(cols, m, n, True)
    norms = [math.sqrt(dot2(col, col)) for col in u]
    order = sorted(range(n), key=lambda i: (-norms[i], i))
    sv = [norms[j] / scale / first for j in order]
    right = [[V[i][j] for j in order] for i in range(n)]
    kept = []
    for c, j in enumerate(order):
        big = 0
        for i in range(n):
            if abs(right[i][c]) > abs(right[big][c]):
                big = i
        sign = -1.0 if right[big][c] < 0 else 1.0
        for i in range(n):
            right[i][c] *= sign
        if norms[j] > 0:
            kept.append([fdiv(sign * x, norms[j]) for x in u[j]])
    left_cols = complete(kept, m, n if econ else m)
    L = [[col[i] for col in left_cols] for i in range(m)]
    s_rows = n if econ else m
    S = [[sv[i] if i == j and i < len(sv) else 0.0 for j in range(n)] for i in range(s_rows)]
    if not wide:
        return L, S, right
    return right, [list(r) for r in zip(*S)], L


def svd(v, nout=1, option=None):
    shape = np.atleast_2d(np.asarray(v)).shape if np.size(v) else np.shape(v)
    cx = np.iscomplexobj(v)
    rows, imag = crows_of(v) if cx else (rows_of(v) if np.size(v) else [], None)
    econ = False
    if option is not None:
        if isinstance(option, str) and option == "econ" or not isinstance(option, (str, np.ndarray)) and option == 0:
            econ = option == "econ" or (shape[0] > shape[1] if len(shape) == 2 else False)
        else:
            raise EigenError("svdopt")
    if not finite(rows) or (cx and not finite(imag)):
        # Every value is NaN, as MATLAB. The vectors are an error there.
        if nout > 1:
            raise EigenError("finite")
        return [np.full((min(shape), 1), np.nan)]
    if nout < 2:
        s = csingular(rows, imag) if cx else singular(rows)
        return [np.array(s).reshape(-1, 1) if s else np.zeros((0, 1))]
    r, c = shape if len(shape) == 2 else (1, 1)
    if not r or not c:
        if econ:
            return [np.zeros((r, 0)), np.zeros((0, 0)), np.zeros((c, 0))]
        return [np.eye(r), np.zeros((r, c)), np.eye(c)]
    if cx:
        (Ur, Ui), S, (Vr, Vi) = cdecompose(rows, imag, econ)
        return [from_crows(Ur, Ui, r, len(Ur[0])), np.array(S, dtype=np.float64), from_crows(Vr, Vi, c, len(Vr[0]))]
    U, S, V = decompose(rows, econ)
    return [np.array(U, dtype=np.float64), np.array(S, dtype=np.float64), np.array(V, dtype=np.float64)]


def norm2(v):
    cx = np.iscomplexobj(v)
    rows, imag = crows_of(v) if cx else (rows_of(v) if np.size(v) else [], [])
    every = rows + imag
    if not finite(every):
        return math.nan if any(math.isnan(x) for r in every for x in r) else math.inf
    s = csingular(rows, imag) if cx else singular(rows)
    return s[0] if s else 0.0


# ----- complex matrices, as eigen.js -----
def cabs1(r, i):
    return abs(r) + abs(i)


def mulplain(a, b, c, d):
    return a * c - b * d, a * d + b * c


def smith(a, b, c, d):
    """complex.js div: Smith's quotient (a + bi) / (c + di)."""
    ac, ad = abs(c), abs(d)
    if ac >= ad:
        if ac == 0 and ad == 0:
            return fdiv(a, ac), fdiv(b, ad)
        rat = fdiv(d, c)
        scl = fdiv(1.0, c + d * rat)
        return (a + b * rat) * scl, (b - a * rat) * scl
    rat = fdiv(c, d)
    scl = fdiv(1.0, d + c * rat)
    return (a * rat + b) * scl, (b * rat - a) * scl


def csqrt(re, im):
    """complex.js sqrt: glibc's csqrt, which numpy.sqrt calls."""
    with np.errstate(all="ignore"):
        z = np.sqrt(np.complex128(complex(re, im)))
    return float(z.real), float(z.imag)


def hyp(a, b):
    """functions.js hypot: glibc's hypot, which numpy.hypot calls."""
    return float(np.hypot(a, b))


def zeros(n, m=None):
    return [[0.0] * (n if m is None else m) for _ in range(n)]


def identity(n):
    return [[1.0 if i == j else 0.0 for j in range(n)] for i in range(n)]


def crows_of(v):
    a = np.atleast_2d(np.asarray(v, dtype=np.complex128))
    return [[float(z.real) for z in r] for r in a], [[float(z.imag) for z in r] for r in a]


def from_crows(re, im, r, c):
    if not r or not c:
        return np.zeros((r, c))
    out = np.zeros((r, c), dtype=np.complex128)
    out.real[:, :], out.imag[:, :] = np.array(re, dtype=np.float64).reshape(r, c), np.array(im, dtype=np.float64).reshape(r, c)
    return np.ascontiguousarray(out.real) if not np.any(out.imag != 0) else out


def hermitian(re, im):
    n = len(re)
    return all(re[i][j] == re[j][i] and im[i][j] == -im[j][i] for i in range(n) for j in range(n))


def cjacobi_eig(re0, im0):
    n = len(re0)
    first, scale = scale_of(re0 + im0)
    ar = [[x * first * scale for x in r] for r in re0]
    ai = [[x * first * scale for x in r] for r in im0]
    for i in range(n):
        ai[i][i] = 0.0
    vr, vi = identity(n), zeros(n)
    for _ in range(MAX_SWEEPS):
        rotated = False
        for p in range(n - 1):
            for q in range(p + 1, n):
                size = cabs(ar[p][q], ai[p][q])
                if size == 0 or size <= EPS * math.sqrt(abs(ar[p][p])) * math.sqrt(abs(ar[q][q])):
                    continue
                rotated = True
                wr, wi = ar[p][q] / size, ai[p][q] / size
                for k in range(n):
                    if k != q:
                        x, y = ar[k][q], ai[k][q]
                        ar[k][q], ai[k][q] = x * wr + y * wi, y * wr - x * wi
                        ar[q][k], ai[q][k] = ar[k][q], -ai[k][q]
                    x, y = vr[k][q], vi[k][q]
                    vr[k][q], vi[k][q] = x * wr + y * wi, y * wr - x * wi
                t = tangent((ar[q][q] - ar[p][p]) / (2 * size))
                c = 1 / math.sqrt(1 + t * t)
                s = t * c
                tau = s / (1 + c)
                ar[p][p] -= t * size
                ar[q][q] += t * size
                ar[p][q] = ai[p][q] = ar[q][p] = ai[q][p] = 0.0

                def turn(xr, xi, k, both):
                    gr, gi, hr, hi = xr[k][p], xi[k][p], xr[k][q], xi[k][q]
                    xr[k][p] = gr - s * (hr + gr * tau)
                    xi[k][p] = gi - s * (hi + gi * tau)
                    xr[k][q] = hr + s * (gr - hr * tau)
                    xi[k][q] = hi + s * (gi - hi * tau)
                    if both:
                        xr[p][k], xi[p][k] = xr[k][p], -xi[k][p]
                        xr[q][k], xi[q][k] = xr[k][q], -xi[k][q]
                for k in range(n):
                    if k != p and k != q:
                        turn(ar, ai, k, True)
                    turn(vr, vi, k, False)
        if not rotated:
            break
    return [fdiv(fdiv(ar[i][i], scale), first) for i in range(n)], vr, vi


def cbalance(hr, hi):
    n = len(hr)
    scale = [1.0] * n
    noconv = True
    while noconv:
        noconv = False
        for i in range(n):
            c = r = 0.0
            for j in range(n):
                if j == i:
                    continue
                c += cabs1(hr[j][i], hi[j][i])
                r += cabs1(hr[i][j], hi[i][j])
            if c == 0 or r == 0:
                continue
            g = r / 2
            f = 1.0
            s = c + r
            while c < g:
                f *= 2
                c *= 4
            g = r * 2
            while c >= g:
                f /= 2
                c /= 4
            if (c + r) / f < 0.95 * s and scale_fits(scale[i], f):
                noconv = True
                g = 1 / f
                scale[i] *= f
                for j in range(n):
                    if j != i:
                        hr[i][j] *= g
                        hi[i][j] *= g
                for j in range(n):
                    if j != i:
                        hr[j][i] *= f
                        hi[j][i] *= f
    return scale


def chessenberg(hr, hi, Qr=None, Qi=None):
    n = len(hr)
    for k in range(n - 2):
        scale = 0.0
        for i in range(k + 1, n):
            scale += cabs1(hr[i][k], hi[i][k])
        if scale == 0:
            continue
        m = n - k - 1
        vr, vi = [], []
        ss = 0.0
        for i in range(k + 1, n):
            x, y = hr[i][k] / scale, hi[i][k] / scale
            vr.append(x)
            vi.append(y)
            ss += x * x + y * y
        norm = math.sqrt(ss)
        size = cabs(vr[0], vi[0])
        alr = norm if size == 0 else -(vr[0] / size) * norm
        ali = 0.0 if size == 0 else -(vi[0] / size) * norm
        vr[0] -= alr
        vi[0] -= ali
        vv = 0.0
        for i in range(m):
            vv += vr[i] * vr[i] + vi[i] * vi[i]
        f = 2 / vv
        for j in range(k, n):
            sr = si = 0.0
            for i in range(m):
                sr += vr[i] * hr[k + 1 + i][j] + vi[i] * hi[k + 1 + i][j]
                si += vr[i] * hi[k + 1 + i][j] - vi[i] * hr[k + 1 + i][j]
            sr *= f
            si *= f
            for i in range(m):
                hr[k + 1 + i][j] -= vr[i] * sr - vi[i] * si
                hi[k + 1 + i][j] -= vr[i] * si + vi[i] * sr

        def right(Mr, Mi):
            for r in range(n):
                sr = si = 0.0
                for i in range(m):
                    sr += Mr[r][k + 1 + i] * vr[i] - Mi[r][k + 1 + i] * vi[i]
                    si += Mr[r][k + 1 + i] * vi[i] + Mi[r][k + 1 + i] * vr[i]
                sr *= f
                si *= f
                for i in range(m):
                    Mr[r][k + 1 + i] -= sr * vr[i] + si * vi[i]
                    Mi[r][k + 1 + i] -= si * vr[i] - sr * vi[i]
        right(hr, hi)
        if Qr is not None:
            right(Qr, Qi)
        hr[k + 1][k], hi[k + 1][k] = alr * scale, ali * scale
        for i in range(k + 2, n):
            hr[i][k] = hi[i][k] = 0.0


def cschur(hr, hi, Zr=None, Zi=None):
    nn = len(hr)
    small = SMALL * nn
    norm = 0.0
    for i in range(nn):
        for j in range(max(i - 1, 0), nn):
            norm += cabs1(hr[i][j], hi[i][j])
    limit = 30 * max(10, nn)
    top, its = nn - 1, 0
    while top >= 0:
        l = top
        while l > 0:
            sub = cabs1(hr[l][l - 1], hi[l][l - 1])
            if sub <= small:
                break
            s = cabs1(hr[l - 1][l - 1], hi[l - 1][l - 1]) + cabs1(hr[l][l], hi[l][l])
            if s == 0:
                s = norm
            if sub <= EPS * s:
                up = cabs1(hr[l - 1][l], hi[l - 1][l])
                ab, ba = max(sub, up), min(sub, up)
                last = cabs1(hr[l][l], hi[l][l])
                gap = cabs1(hr[l - 1][l - 1] - hr[l][l], hi[l - 1][l - 1] - hi[l][l])
                aa, bb = max(last, gap), min(last, gap)
                t = aa + ab
                if ba * (ab / t) <= max(small, EPS * (bb * (aa / t))):
                    break
            l -= 1
        if l > 0:
            hr[l][l - 1] = hi[l][l - 1] = 0.0
        if l == top:
            top -= 1
            its = 0
            continue
        its += 1
        if its > limit:
            return None
        if its == 10:
            mr, mi = 0.75 * cabs1(hr[l + 1][l], hi[l + 1][l]) + hr[l][l], hi[l][l]
        elif its == 20:
            mr, mi = 0.75 * cabs1(hr[top][top - 1], hi[top][top - 1]) + hr[top][top], hi[top][top]
        else:
            pr = (hr[top - 1][top - 1] - hr[top][top]) / 2
            pi = (hi[top - 1][top - 1] - hi[top][top]) / 2
            bcr, bci = mulplain(hr[top - 1][top], hi[top - 1][top], hr[top][top - 1], hi[top][top - 1])
            p2r, p2i = mulplain(pr, pi, pr, pi)
            dr, di = csqrt(p2r + bcr, p2i + bci)
            plus = cabs1(pr + dr, pi + di) >= cabs1(pr - dr, pi - di)
            qr, qi = (pr + dr, pi + di) if plus else (pr - dr, pi - di)
            mr, mi = hr[top][top], hi[top][top]
            if qr != 0 or qi != 0:
                tr, ti = smith(bcr, bci, qr, qi)
                mr -= tr
                mi -= ti
        for k in range(l, top):
            if k == l:
                xr, xi, yr, yi = hr[l][l] - mr, hi[l][l] - mi, hr[l + 1][l], hi[l + 1][l]
            else:
                xr, xi, yr, yi = hr[k][k - 1], hi[k][k - 1], hr[k + 1][k - 1], hi[k + 1][k - 1]
            ay = cabs(yr, yi)
            if ay == 0:
                continue
            ax = cabs(xr, xi)
            if ax == 0:
                c, sr, si = 0.0, yr / ay, -yi / ay
            else:
                nrm = hyp(ax, ay)
                c = ax / nrm
                ur, ui = xr / ax, xi / ax
                sr, si = (ur * yr + ui * yi) / nrm, (ui * yr - ur * yi) / nrm
            for j in range(max(l, k - 1), nn):
                ar, ai, br, bi = hr[k][j], hi[k][j], hr[k + 1][j], hi[k + 1][j]
                hr[k][j] = c * ar + (sr * br - si * bi)
                hi[k][j] = c * ai + (sr * bi + si * br)
                hr[k + 1][j] = c * br - (sr * ar + si * ai)
                hi[k + 1][j] = c * bi - (sr * ai - si * ar)

            def right(Mr, Mi, last):
                for i in range(last + 1):
                    ar, ai, br, bi = Mr[i][k], Mi[i][k], Mr[i][k + 1], Mi[i][k + 1]
                    Mr[i][k] = c * ar + (br * sr + bi * si)
                    Mi[i][k] = c * ai + (bi * sr - br * si)
                    Mr[i][k + 1] = c * br - (ar * sr - ai * si)
                    Mi[i][k + 1] = c * bi - (ar * si + ai * sr)
            right(hr, hi, min(k + 2, top))
            if Zr is not None:
                right(Zr, Zi, nn - 1)
            if k > l:
                hr[k + 1][k - 1] = hi[k + 1][k - 1] = 0.0
    return [hr[i][i] for i in range(nn)], [hi[i][i] for i in range(nn)]


def cvectors(tr, ti, Zr, Zi):
    n = len(tr)
    out = []
    for k in range(n):
        smin = max(EPS * cabs1(tr[k][k], ti[k][k]), SMALL * n)
        xr, xi = [0.0] * (k + 1), [0.0] * (k + 1)
        xr[k] = 1.0
        for i in range(k - 1, -1, -1):
            sr = si = 0.0
            for j in range(i + 1, k + 1):
                sr += tr[i][j] * xr[j] - ti[i][j] * xi[j]
                si += tr[i][j] * xi[j] + ti[i][j] * xr[j]
            dr, di = tr[i][i] - tr[k][k], ti[i][i] - ti[k][k]
            if cabs1(dr, di) < smin:
                dr, di = smin, 0.0
            xr[i], xi[i] = smith(-sr, -si, dr, di)
            if cabs1(xr[i], xi[i]) > 2.0 ** 500:
                for j in range(i, k + 1):
                    xr[j] *= 2.0 ** -500
                    xi[j] *= 2.0 ** -500
        vr, vi = [], []
        for r in range(n):
            a = b = 0.0
            for j in range(k + 1):
                a += Zr[r][j] * xr[j] - Zi[r][j] * xi[j]
                b += Zr[r][j] * xi[j] + Zi[r][j] * xr[j]
            vr.append(a)
            vi.append(b)
        out.append((vr, vi))
    return out


def ceigenvalues(re, im):
    if not re:
        return [], []
    if hermitian(re, im):
        d, _, _ = cjacobi_eig(re, im)
        order = ascending(d)
        return [d[i] for i in order], [0.0 for _ in order]
    first, unit = prescale(re + im)
    hr, hi = [[x * first * unit for x in r] for r in re], [[x * first * unit for x in r] for r in im]
    cbalance(hr, hi)
    chessenberg(hr, hi)
    out = cschur(hr, hi)
    return None if out is None else ([x / unit / first for x in out[0]], [x / unit / first for x in out[1]])


def ceigenvectors(re, im):
    n = len(re)
    if hermitian(re, im):
        d, vr, vi = cjacobi_eig(re, im)
        order = ascending(d)
        cols = [unit_vector([r[j] for r in vr], [r[j] for r in vi]) for j in order]
        return cols, [d[j] for j in order], [0.0 for _ in order]
    first, unit = prescale(re + im)
    hr, hi = [[x * first * unit for x in r] for r in re], [[x * first * unit for x in r] for r in im]
    scale = cbalance(hr, hi)
    Zr, Zi = identity(n), zeros(n)
    chessenberg(hr, hi, Zr, Zi)
    out = cschur(hr, hi, Zr, Zi)
    if out is None:
        return None
    cols = [unit_vector([t * scale[i] for i, t in enumerate(vr)], [t * scale[i] for i, t in enumerate(vi)])
            for vr, vi in cvectors(hr, hi, Zr, Zi)]
    return cols, [x / unit / first for x in out[0]], [x / unit / first for x in out[1]]


def schur_form(a):
    """A = Z T Z' as eigen.js schurForm: [T, Z] as rows of pairs (re, im), or None. A real A by hqr and one rotation for
    the block of each pair."""
    n = a.shape[0]
    if np.iscomplexobj(a):
        re, im = crows_of(a)
        first, unit = prescale(re + im)
        hr, hi = [[x * first * unit for x in r] for r in re], [[x * first * unit for x in r] for r in im]
        Zr, Zi = identity(n), zeros(n)
        chessenberg(hr, hi, Zr, Zi)
        if cschur(hr, hi, Zr, Zi) is None:
            return None
        return ([[(0.0, 0.0) if j < i else (hr[i][j] / unit / first, hi[i][j] / unit / first) for j in range(n)] for i in range(n)],
                [[(Zr[i][j], Zi[i][j]) for j in range(n)] for i in range(n)])
    rows = rows_of(a)
    first, unit = prescale(rows)
    h = [[x * first * unit for x in r] for r in rows]
    V = zeros(n)
    orthes(h, V)
    out = hqr(h, V)
    if out is None:
        return None
    d, e, _ = out
    T = [[(0.0 if j < i else h[i][j], 0.0) for j in range(n)] for i in range(n)]
    Z = [[(x, 0.0) for x in r] for r in V]
    for i in range(n):
        if e[i] == 0:
            T[i][i] = (d[i], 0.0)
    for k in range(n - 1):
        if not e[k] > 0:
            continue
        low = h[k + 1][k]
        mu = d[k] - T[k + 1][k + 1][0]
        size = math.sqrt(mu * mu + e[k] * e[k] + low * low)
        cr, ci, s = mu / size, e[k] / size, low / size

        def near(x, y, t):
            return cr * x[0] - t * x[1] + s * y[0], cr * x[1] + t * x[0] + s * y[1]

        def far(x, y, t):
            return cr * y[0] - t * y[1] - s * x[0], cr * y[1] + t * y[0] - s * x[1]

        T[k + 1][k] = (low, 0.0)
        for j in range(k, n):
            x, y = T[k][j], T[k + 1][j]
            T[k][j], T[k + 1][j] = near(x, y, -ci), far(x, y, ci)
        for part, most in ((T, k + 2), (Z, n)):
            for i in range(most):
                x, y = part[i][k], part[i][k + 1]
                part[i][k], part[i][k + 1] = near(x, y, ci), far(x, y, -ci)
        T[k][k], T[k + 1][k + 1], T[k + 1][k] = (d[k], e[k]), (d[k], -e[k]), (0.0, 0.0)
    return [[(x / unit / first, y / unit / first) for x, y in r] for r in T], Z


def cone_sided(cr, ci, m, n, vectors):
    first, scale = scale_of(cr + ci)
    ur = [[x * first * scale for x in col] for col in cr]
    ui = [[x * first * scale for x in col] for col in ci]
    Vr, Vi = (identity(n), zeros(n)) if vectors else (None, None)
    for _ in range(MAX_SWEEPS):
        rotated = False
        for p in range(n - 1):
            for q in range(p + 1, n):
                alpha = beta = gr = gi = 0.0
                for k in range(m):
                    alpha += ur[p][k] * ur[p][k] + ui[p][k] * ui[p][k]
                    beta += ur[q][k] * ur[q][k] + ui[q][k] * ui[q][k]
                    gr += ur[p][k] * ur[q][k] + ui[p][k] * ui[q][k]
                    gi += ur[p][k] * ui[q][k] - ui[p][k] * ur[q][k]
                g = cabs(gr, gi)
                if g == 0 or alpha < SMALL or beta < SMALL or g <= EPS * math.sqrt(alpha) * math.sqrt(beta):
                    continue
                rotated = True
                wr, wi = gr / g, gi / g
                t = tangent((beta - alpha) / (2 * g))
                c = 1 / math.sqrt(1 + t * t)
                s = t * c

                def turn(get, put, length):
                    for k in range(length):
                        xr, xi = get(p, k)
                        yr0, yi0 = get(q, k)
                        yr, yi = yr0 * wr + yi0 * wi, yi0 * wr - yr0 * wi
                        put(p, k, c * xr - s * yr, c * xi - s * yi)
                        put(q, k, s * xr + c * yr, s * xi + c * yi)

                def put_u(j, k, a, b):
                    ur[j][k], ui[j][k] = a, b

                def put_v(j, k, a, b):
                    Vr[k][j], Vi[k][j] = a, b
                turn(lambda j, k: (ur[j][k], ui[j][k]), put_u, m)
                if Vr is not None:
                    turn(lambda j, k: (Vr[k][j], Vi[k][j]), put_v, n)
        if not rotated:
            break
    return ur, ui, Vr, Vi, first, scale


def ctall(re, im):
    m = len(re)
    n = len(re[0]) if m else 0
    if m >= n:
        return [[r[j] for r in re] for j in range(n)], [[r[j] for r in im] for j in range(n)], m, n, False
    return [list(r) for r in re], [[-x for x in r] for r in im], n, m, True


def cnorms(ur, ui):
    return [math.sqrt(dot2(col + ui[j], col + ui[j])) for j, col in enumerate(ur)]


def csingular(re, im):
    cr, ci, m, n, _ = ctall(re, im)
    if not m or not n:
        return []
    if all(x == 0 and ci[j][k] == 0 for j, col in enumerate(cr) for k, x in enumerate(col)):
        return [0.0] * n
    ur, ui, _, _, first, scale = cone_sided(cr, ci, m, n, False)
    return sorted((x / scale / first for x in cnorms(ur, ui)), reverse=True)


def ccomplete(basis, m, count):
    out = [(list(r), list(i)) for r, i in basis]
    while len(out) < count:
        best, best_size = None, -1.0
        for e in range(m):
            wr, wi = [0.0] * m, [0.0] * m
            wr[e] = 1.0
            for _ in range(2):
                for qr, qi in out:
                    dr = di = 0.0
                    for k in range(m):
                        dr += qr[k] * wr[k] + qi[k] * wi[k]
                        di += qr[k] * wi[k] - qi[k] * wr[k]
                    for k in range(m):
                        wr[k] -= dr * qr[k] - di * qi[k]
                        wi[k] -= dr * qi[k] + di * qr[k]
            s = 0.0
            for k in range(m):
                s += wr[k] * wr[k] + wi[k] * wi[k]
            size = math.sqrt(s)
            if size > best_size:
                best, best_size = (wr, wi), size
        out.append(([x / best_size for x in best[0]], [x / best_size for x in best[1]]))
    return out


def cdecompose(re, im, econ):
    cr, ci, m, n, wide = ctall(re, im)
    k = min(m, n)
    left, Rr, Ri, sv = [], identity(n), zeros(n), []
    if k:
        ur, ui, Vr, Vi, first, scale = cone_sided(cr, ci, m, n, True)
        norms = cnorms(ur, ui)
        order = sorted(range(n), key=lambda i: (-norms[i], i))
        sv = [norms[j] / scale / first for j in order]
        Rr = [[Vr[i][j] for j in order] for i in range(n)]
        Ri = [[Vi[i][j] for j in order] for i in range(n)]
        for c, j in enumerate(order):
            big, at = 0.0, 0
            for i in range(n):
                a = cabs(Rr[i][c], Ri[i][c])
                if a > big:
                    big, at = a, i
            pr, pi = Rr[at][c] / big, -Ri[at][c] / big
            for i in range(n):
                Rr[i][c], Ri[i][c] = mulplain(Rr[i][c], Ri[i][c], pr, pi)
            Ri[at][c] = 0.0
            if norms[j] * norms[j] >= SMALL:
                turned = [mulplain(x, ui[j][t], pr, pi) for t, x in enumerate(ur[j])]
                left.append(([z[0] / norms[j] for z in turned], [z[1] / norms[j] for z in turned]))
    cols = ccomplete(left, m, n if econ else m)
    Lr = [[col[0][i] for col in cols] for i in range(m)]
    Li = [[col[1][i] for col in cols] for i in range(m)]
    s_rows = n if econ else m
    S = [[sv[i] if i == j and i < len(sv) else 0.0 for j in range(n)] for i in range(s_rows)]
    if not wide:
        return (Lr, Li), S, (Rr, Ri)
    return (Rr, Ri), [list(r) for r in zip(*S)], (Lr, Li)


def ceig(v, nout):
    re, im = crows_of(v)
    if len(re) != len(re[0]):
        raise EigenError("square")
    if not finite(re) or not finite(im):
        if nout < 2:
            return [np.full((len(re), 1), np.nan)]
        raise EigenError("finite")
    n = len(re)
    if nout < 2:
        out = ceigenvalues(re, im)
        if out is None:
            raise EigenError("converge")
        return [column(*out)]
    out = ceigenvectors(re, im)
    if out is None:
        raise EigenError("converge")
    cols, dr, di = out
    Vr, Vi, Dr, Di = zeros(n), zeros(n), zeros(n), zeros(n)
    for j, (x, y) in enumerate(cols):
        for i in range(n):
            Vr[i][j], Vi[i][j] = x[i], y[i]
        Dr[j][j], Di[j][j] = dr[j], di[j]
    return [from_crows(Vr, Vi, n, n), from_crows(Dr, Di, n, n)]


def croots(v):
    a = np.asarray(v, dtype=np.complex128).reshape(-1)
    cr, ci = [float(z.real) for z in a], [float(z.imag) for z in a]
    if not all(math.isfinite(x) for x in cr + ci):
        raise EigenError("finite")
    nz = [i for i in range(len(cr)) if cr[i] != 0 or ci[i] != 0]
    if not nz:
        return np.zeros((0, 1))
    zeros_at = len(cr) - 1 - nz[-1]
    cr, ci = cr[nz[0]:nz[-1] + 1], ci[nz[0]:nz[-1] + 1]

    def ratios():
        return [smith(cr[i + 1], ci[i + 1], cr[0], ci[0]) for i in range(len(cr) - 1)]
    d = ratios()
    while any(not math.isfinite(x) or not math.isfinite(y) for x, y in d):
        cr, ci = cr[1:], ci[1:]
        d = ratios()
    re, im = [0.0] * zeros_at, [0.0] * zeros_at
    n = len(cr)
    if n > 1:
        ar = [[1.0 if i == j + 1 else 0.0 for j in range(n - 1)] for i in range(n - 1)]
        ai = zeros(n - 1)
        for j in range(n - 1):
            ar[0][j], ai[0][j] = -d[j][0], -d[j][1]
        out = ceigenvalues(ar, ai)
        if out is None:
            raise EigenError("converge")
        re += out[0]
        im += out[1]
    return column(re, im) if re else np.zeros((0, 1))
