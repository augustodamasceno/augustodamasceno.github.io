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
            if (c + r) / f < 0.95 * s:
                noconv = True
                g = 1.0 / f
                scale[i] *= f
                for j in range(n):
                    h[i][j] *= g
                for j in range(n):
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
            w = h[n][n - 1] * h[n - 1][n]
            p = (h[n - 1][n - 1] - h[n][n]) / 2.0
            q = p * p + w
            z = math.sqrt(abs(q))
            h[n][n] += exshift
            h[n - 1][n - 1] += exshift
            x = h[n][n]
            if q >= 0:
                z = p + z if p >= 0 else p - z
                d[n - 1] = x + z
                d[n] = d[n - 1]
                if z != 0:
                    d[n] = x - w / z
                e[n - 1] = e[n] = 0.0
                x = h[n][n - 1]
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
                d[n - 1] = d[n] = x + p
                e[n - 1], e[n] = z, -z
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
    h = [[float(x) for x in r] for r in rows]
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
    return cols, d, e


def eigenvalues(rows):
    """[re, im] of the eigenvalues, as eigen.js eigenvalues, or None when QR does not converge."""
    n = len(rows)
    if not n:
        return [], []
    if symmetric(rows):
        d, _ = jacobi_eig(rows)
        order = ascending(d)
        return [d[i] for i in order], [0.0] * n
    h = [[float(x) for x in r] for r in rows]
    balance(h)
    orthes(h)
    out = hqr(h)
    return None if out is None else out[:2]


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
    shape = np.atleast_2d(np.asarray(v)).shape
    if shape[0] != shape[1]:
        raise EigenError("square")
    rows = rows_of(v) if np.size(v) else []
    if not finite(rows):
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
    """MATLAB's roots.m, as eigen.js roots."""
    a = np.asarray(v, dtype=np.float64)
    if a.ndim == 2 and a.shape[0] > 1 and a.shape[1] > 1:
        raise EigenError("vector")
    c = [float(x) for x in a.reshape(-1)]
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
    """As eigen.js complete: Gram-Schmidt, twice, on e1, e2..."""
    out = [list(col) for col in basis]
    for e in range(m):
        if len(out) >= count:
            break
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
        if size > 0.5:
            out.append([x / size for x in w])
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
    rows = rows_of(v) if np.size(v) else []
    if not finite(rows):
        raise EigenError("finite")
    econ = False
    if option is not None:
        if isinstance(option, str) and option == "econ" or not isinstance(option, (str, np.ndarray)) and option == 0:
            econ = option == "econ" or (shape[0] > shape[1] if len(shape) == 2 else False)
        else:
            raise EigenError("svdopt")
    if nout < 2:
        s = singular(rows)
        return [np.array(s).reshape(-1, 1) if s else np.zeros((0, 1))]
    r, c = shape if len(shape) == 2 else (1, 1)
    if not r or not c:
        if econ:
            return [np.zeros((r, 0)), np.zeros((0, 0)), np.zeros((c, 0))]
        return [np.eye(r), np.zeros((r, c)), np.eye(c)]
    U, S, V = decompose(rows, econ)
    return [np.array(U, dtype=np.float64), np.array(S, dtype=np.float64), np.array(V, dtype=np.float64)]


def norm2(v):
    rows = rows_of(v) if np.size(v) else []
    if not finite(rows):
        return math.nan if any(math.isnan(x) for r in rows for x in r) else math.inf
    s = singular(rows)
    return s[0] if s else 0.0
