#!/usr/bin/env python3
"""
  Alisti Schur Form Reference

  Copyright (c) 2026, Augusto Damasceno.
  All rights reserved.

  The steps of hessenberg, tridiagonal, steqr, real_qr and complex_qr are those of LAPACK, whose notice is below.

  Copyright (c) 1992-2025 The University of Tennessee and The University of Tennessee Research Foundation.
  All rights reserved.
  Copyright (c) 2000-2025 The University of California Berkeley. All rights reserved.
  Copyright (c) 2006-2025 The University of Colorado Denver. All rights reserved.

  Redistribution and use in source and binary forms, with or without modification, are permitted provided that the
  following conditions are met:
  - Redistributions of source code must retain the above copyright notice, this list of conditions and the following
    disclaimer.
  - Redistributions in binary form must reproduce the above copyright notice, this list of conditions and the following
    disclaimer listed in this license in the documentation and/or other materials provided with the distribution.
  - Neither the name of the copyright holders nor the names of its contributors may be used to endorse or promote
    products derived from this software without specific prior written permission.
  The copyright holders provide no reassurances that the source code provided does not infringe any patent, copyright,
  or any other intellectual property rights of third parties. The copyright holders disclaim any liability to any
  recipient for claims brought against recipient by any third party for infringement of that parties intellectual
  property rights.
  THIS SOFTWARE IS PROVIDED BY THE COPYRIGHT HOLDERS AND CONTRIBUTORS "AS IS" AND ANY EXPRESS OR IMPLIED WARRANTIES,
  INCLUDING, BUT NOT LIMITED TO, THE IMPLIED WARRANTIES OF MERCHANTABILITY AND FITNESS FOR A PARTICULAR PURPOSE ARE
  DISCLAIMED. IN NO EVENT SHALL THE COPYRIGHT OWNER OR CONTRIBUTORS BE LIABLE FOR ANY DIRECT, INDIRECT, INCIDENTAL,
  SPECIAL, EXEMPLARY, OR CONSEQUENTIAL DAMAGES (INCLUDING, BUT NOT LIMITED TO, PROCUREMENT OF SUBSTITUTE GOODS OR
  SERVICES; LOSS OF USE, DATA, OR PROFITS; OR BUSINESS INTERRUPTION) HOWEVER CAUSED AND ON ANY THEORY OF LIABILITY,
  WHETHER IN CONTRACT, STRICT LIABILITY, OR TORT (INCLUDING NEGLIGENCE OR OTHERWISE) ARISING IN ANY WAY OUT OF THE USE
  OF THIS SOFTWARE, EVEN IF ADVISED OF THE POSSIBILITY OF SUCH DAMAGE.
  SPDX-License-Identifier: BSD-2-Clause AND BSD-3-Clause
"""

__author__ = "Augusto Damasceno"
__version__ = "0.1"
__copyright__ = "Copyright (c) 2026, Augusto Damasceno."
__license__ = "BSD-2-Clause AND BSD-3-Clause"

# The steps of alisti/src/schur.js (hess, schur, sqrtm, logm, rref) in Python floats (IEEE 754 doubles), one operation at a
# time, so the results are the same bits. The logarithms, exponentials and the like are NumPy's. test_schur.py checks schur.js
# against these steps, and both against the exact values (mpmath) and SciPy.

import math

import numpy as np

import eigen_ref
import linalg_ref as lr
import numeric_ref
import oracle
from eigen_ref import cabs, cabs1, csqrt, fdiv, hyp, mulplain, smith

EPS = 2.0 ** -52
TINY = 2.0 ** -1022
FUNCTIONS = {"hess": (1, 1), "schur": (1, 2), "sqrtm": (1, 1), "logm": (1, 1), "rref": (1, 2)}
OUTPUTS = {"hess": 2, "schur": 2, "sqrtm": 3, "logm": 2, "rref": 2}


class SchurError(Exception):
    def __init__(self, code):
        super().__init__(code)
        self.code = code


def fail(code):
    raise SchurError(code)


def signed(x, y):
    return math.copysign(abs(x), -1.0 if math.copysign(1.0, y) < 0 and not math.isnan(y) else 1.0)


zeros, eye = eigen_ref.zeros, eigen_ref.identity


# ----- Reflectors -----
def reflector(x, y):
    """(beta, tr, ti, v, w): H = I - tau v v', v[0] = 1, with H' x = [beta; 0; ...], or None when x is that already."""
    if not any(t != 0 for t in x[1:]) and not any(t != 0 for t in y):
        return None
    beta = -signed(numeric_ref.norm2([*x, *y]), x[0])
    v = [smith(t, y[k], x[0] - beta, y[0]) if k else (1.0, 0.0) for k, t in enumerate(x)]
    return beta, fdiv(beta - x[0], beta), fdiv(-y[0], beta), [t[0] for t in v], [t[1] for t in v]


def from_left(X, h, at, start, stop):
    (a, b), (_, tr, ti, v, w) = X, h
    for j in range(start, stop):
        s = t = 0.0
        for k, r in enumerate(at):
            x, y = a[r][j], b[r][j]
            s += v[k] * x + w[k] * y
            t += v[k] * y - w[k] * x
        s, t = tr * s + ti * t, tr * t - ti * s
        for k, r in enumerate(at):
            a[r][j] -= v[k] * s - w[k] * t
            b[r][j] -= v[k] * t + w[k] * s


def from_right(X, h, at, rows):
    (a, b), (_, tr, ti, v, w) = X, h
    for i in range(rows):
        s = t = 0.0
        for k, c in enumerate(at):
            x, y = a[i][c], b[i][c]
            s += x * v[k] - y * w[k]
            t += x * w[k] + y * v[k]
        s, t = tr * s - ti * t, tr * t + ti * s
        for k, c in enumerate(at):
            a[i][c] -= s * v[k] + t * w[k]
            b[i][c] -= t * v[k] - s * w[k]


# ----- hess -----
def hessenberg(X):
    a, b = X
    n = len(a)
    P = [eye(n), zeros(n)]
    for k in range(n - 1):
        at = list(range(k + 1, n))
        h = reflector([a[i][k] for i in at], [b[i][k] for i in at])
        if h is None:
            continue
        from_right(X, h, at, n)
        from_left(X, h, at, k + 1, n)
        from_right(P, h, at, n)
        for m, i in enumerate(at):
            a[i][k], b[i][k] = 0.0 if m else h[0], 0.0
    return P


def tridiagonal(X):
    a, b = X
    n = len(a)
    P, d, e = [eye(n), zeros(n)], [0.0] * n, [0.0] * max(0, n - 1)
    for i in range(n - 1, 0, -1):
        at = [i - 1, *range(i - 1)]
        h = reflector([a[k][i] for k in at], [b[k][i] for k in at])
        e[i - 1] = h[0] if h else a[i - 1][i]
        d[i] = a[i][i]
        if h is None:
            continue
        from_right(X, h, at, i)
        from_left(X, h, at, 0, i)
        from_right(P, h, at, n)
    if n:
        d[0] = a[0][0]
    return P, d, e


# ----- The Schur form of a Hermitian matrix -----
def pair_of(a, b, c):
    """The eigenvalues of [a b; b c], the larger first, and its unit eigenvector (dlaev2)."""
    total, gap, twice = a + c, a - c, b + b
    adf, ab = abs(gap), abs(twice)
    most, least = (a, c) if abs(a) > abs(c) else (c, a)
    if adf > ab:
        rt = adf * math.sqrt(1 + (ab / adf) * (ab / adf))
    elif adf < ab:
        rt = ab * math.sqrt(1 + (adf / ab) * (adf / ab))
    else:
        rt = ab * math.sqrt(2.0)
    first = 1
    if total == 0:
        r1, r2 = 0.5 * rt, -0.5 * rt
    else:
        if total < 0:
            first = -1
        r1 = 0.5 * (total + first * rt)
        r2 = (most / r1) * least - (b / r1) * b
    second = 1 if gap >= 0 else -1
    cs = gap + second * rt
    if abs(cs) > ab:
        ct = -twice / cs
        si = 1 / math.sqrt(1 + ct * ct)
        co = ct * si
    elif ab == 0:
        co, si = 1.0, 0.0
    else:
        tn = -cs / twice
        co = 1 / math.sqrt(1 + tn * tn)
        si = tn * co
    return (r1, r2, -si, co) if first == second else (r1, r2, co, si)


def rotation(f, g):
    if g == 0:
        return 1.0, 0.0, f
    if f == 0:
        return 0.0, signed(1.0, g), abs(g)
    d = math.sqrt(f * f + g * g)
    r = -d if f < 0 and abs(f) > abs(g) else d
    return fdiv(f, r), fdiv(g, r), r


def steqr(d, e, P):
    n = len(d)
    half, least = 2.0 ** -53, 2.0 ** -106

    def turn(j, c, s):
        for part in P:
            for row in part:
                t = row[j + 1]
                row[j + 1] = c * t - s * row[j]
                row[j] = s * t + c * row[j]

    left, following = 30 * n, 0
    while following < n:
        if following > 0:
            e[following - 1] = 0.0
        m = following
        while m < n - 1:
            t = abs(e[m])
            if t == 0:
                break
            if t <= math.sqrt(abs(d[m])) * math.sqrt(abs(d[m + 1])) * half:
                e[m] = 0.0
                break
            m += 1
        l, end = following, m
        start, stop = l, end
        following = m + 1
        if end == l:
            continue
        if abs(d[end]) < abs(d[l]):
            l, end = stop, start
        down = end > l
        side = 1 if down else -1

        def at(i):
            return i if down else i - 1

        while l <= end if down else l >= end:
            m = l
            while m != end and e[at(m)] * e[at(m)] > (least * abs(d[m])) * abs(d[m + side]) + TINY:
                m += side
            if m != end:
                e[at(m)] = 0.0
            p = d[l]
            if m == l:
                l += side
                continue
            if m == l + side:
                low = min(l, m)
                r1, r2, c, s = pair_of(d[low], e[low], d[low + 1])
                turn(low, c, s)
                d[low], d[low + 1], e[low] = r1, r2, 0.0
                l += 2 * side
                continue
            if left == 0:
                return False
            left -= 1
            g = (d[l + side] - p) / (2 * e[at(l)])
            g = d[m] - p + e[at(l)] / (g + signed(hyp(g, 1.0), g))
            s = c = 1.0
            p = 0.0
            i = m - side
            while i >= l if down else i <= l:
                x = e[at(i)]
                f, b = s * x, c * x
                c, s, r = rotation(g, f)
                if i != m - side:
                    e[at(i + side)] = r
                g = d[i + side] - p
                r = (d[i] - g) * s + 2 * c * b
                p = s * r
                d[i + side] = g + p
                g = c * r - b
                turn(min(i, i + side), c, -s if down else s)
                i -= side
            d[l] -= p
            e[at(l)] = g
        if any(t != 0 for t in e[start:stop]):
            following = start
    for i in range(n - 1):
        k = i
        for j in range(i + 1, n):
            if d[j] < d[k]:
                k = j
        if k == i:
            continue
        d[i], d[k] = d[k], d[i]
        for part in P:
            for row in part:
                row[i], row[k] = row[k], row[i]
    return True


# ----- The Schur form of any other matrix -----
def standard(a, b, c, d):
    """The 2 x 2 block [a b; c d] turned to one with c = 0, or with a = d and b c < 0, and the rotation (dlanv2)."""
    if c == 0:
        return a, b, c, d, 1.0, 0.0
    if b == 0:
        return d, -c, 0.0, a, 0.0, 1.0
    if a - d == 0 and (b < 0) != (c < 0):
        return a, b, c, d, 1.0, 0.0
    gap = a - d
    p = 0.5 * gap
    most = max(abs(b), abs(c))
    least = min(abs(b), abs(c)) * signed(1.0, b) * signed(1.0, c)
    scale = max(abs(p), most)
    z = (p / scale) * p + (most / scale) * least
    if z >= 4 * EPS:
        z = p + signed(math.sqrt(scale) * math.sqrt(z), p)
        tau = hyp(c, z)
        return d + z, b - c, 0.0, d - (most / z) * least, z / tau, c / tau
    sigma = b + c
    tau = hyp(sigma, gap)
    cs = math.sqrt(0.5 * (1 + abs(sigma) / tau))
    sn = -(p / (tau * cs)) * signed(1.0, sigma)
    aa, bb, cc, dd = a * cs + b * sn, -a * sn + b * cs, c * cs + d * sn, -c * sn + d * cs
    w, x, y, v = aa * cs + cc * sn, bb * cs + dd * sn, -aa * sn + cc * cs, -bb * sn + dd * cs
    w = 0.5 * (w + v)
    v = w
    if y != 0 and x == 0:
        return w, -y, 0.0, v, -sn, cs
    if y != 0 and (x < 0) == (y < 0):
        sab, sac = math.sqrt(abs(x)), math.sqrt(abs(y))
        p = signed(sab * sac, y)
        over = 1 / math.sqrt(abs(x + y))
        c1, s1 = sab * over, sac * over
        cs, sn = cs * c1 - sn * s1, cs * s1 + sn * c1
        return w + p, x - y, 0.0, w - p, cs, sn
    return w, x, y, v, cs, sn


def negligible(low, high, here, gap, small):
    ab, ba, aa, bb = max(low, high), min(low, high), max(here, gap), min(here, gap)
    s = aa + ab
    return ba * (ab / s) <= max(small, EPS * (bb * (aa / s)))


def real_qr(h, z):
    n = len(h)
    small, most = TINY * (n / EPS), 30 * max(10, n)
    count, i = 0, n - 1
    while i >= 0:
        l = 0
        for _ in range(most + 1):
            k = i
            while k > l:
                low = abs(h[k][k - 1])
                if low <= small:
                    break
                near = abs(h[k - 1][k - 1]) + abs(h[k][k])
                if near == 0:
                    if k - 2 >= 0:
                        near += abs(h[k - 1][k - 2])
                    if k + 1 <= n - 1:
                        near += abs(h[k + 1][k])
                if low <= EPS * near and negligible(low, abs(h[k - 1][k]), abs(h[k][k]), abs(h[k - 1][k - 1] - h[k][k]), small):
                    break
                k -= 1
            l = k
            if l > 0:
                h[l][l - 1] = 0.0
            if l >= i - 1:
                break
            count += 1
            a, b, c, d = h[i - 1][i - 1], h[i - 1][i], h[i][i - 1], h[i][i]
            if count % 10 == 0:
                end = count % 20 == 0
                c = abs(h[i][i - 1]) + abs(h[i - 1][i - 2]) if end else abs(h[l + 1][l]) + abs(h[l + 2][l + 1])
                a = 0.75 * c + (h[i][i] if end else h[l][l])
                b = -0.4375 * c
                d = a
            size = abs(a) + abs(b) + abs(c) + abs(d)
            r1 = i1 = r2 = i2 = 0.0
            if size != 0:
                a, b, c, d = a / size, b / size, c / size, d / size
                mid = (a + d) / 2
                det = (a - mid) * (d - mid) - b * c
                root = math.sqrt(abs(det))
                if det >= 0:
                    r1, r2, i1, i2 = mid * size, mid * size, root * size, -root * size
                else:
                    r1 = r2 = (mid + root if abs(mid + root - d) <= abs(mid - root - d) else mid - root) * size
            m = i - 2
            while True:
                s = abs(h[m][m] - r2) + abs(i2) + abs(h[m + 1][m])
                low = h[m + 1][m] / s
                v = [low * h[m][m + 1] + (h[m][m] - r1) * ((h[m][m] - r2) / s) - i1 * (i2 / s),
                     low * (h[m][m] + h[m + 1][m + 1] - r1 - r2), low * h[m + 2][m + 1]]
                t = abs(v[0]) + abs(v[1]) + abs(v[2])
                v = [fdiv(x, t) for x in v]
                if m == l:
                    break
                if abs(h[m][m - 1]) * (abs(v[1]) + abs(v[2])) <= \
                        EPS * abs(v[0]) * (abs(h[m - 1][m - 1]) + abs(h[m][m]) + abs(h[m + 1][m + 1])):
                    break
                m -= 1
            for j in range(m, i):
                nr = min(3, i - j + 1)
                v = [h[r][j - 1] for r in range(j, j + nr)] if j > m else v[:nr]
                f = reflector(v, [0.0] * nr)
                beta, t1, w = (f[0], f[1], f[3]) if f else (v[0], 0.0, [1.0] + [0.0] * (nr - 1))
                if j > m:
                    h[j][j - 1], h[j + 1][j - 1] = beta, 0.0
                    if j < i - 1:
                        h[j + 2][j - 1] = 0.0
                elif m > l:
                    h[j][j - 1] *= 1 - t1
                v2, v3 = w[1], w[2] if nr == 3 else 0.0
                t2, t3 = t1 * v2, t1 * v3
                for q in range(j, n):
                    s = h[j][q] + v2 * h[j + 1][q] + (v3 * h[j + 2][q] if nr == 3 else 0.0)
                    h[j][q] -= s * t1
                    h[j + 1][q] -= s * t2
                    if nr == 3:
                        h[j + 2][q] -= s * t3
                for part, rows in ((h, min(j + 3, i) + 1), (z, n)):
                    for r in range(rows):
                        row = part[r]
                        s = row[j] + v2 * row[j + 1] + (v3 * row[j + 2] if nr == 3 else 0.0)
                        row[j] -= s * t1
                        row[j + 1] -= s * t2
                        if nr == 3:
                            row[j + 2] -= s * t3
        else:
            return False
        if l == i - 1:
            a, b, c, d, cs, sn = standard(h[l][l], h[l][i], h[i][l], h[i][i])
            for j in range(i + 1, n):
                h[l][j], h[i][j] = cs * h[l][j] + sn * h[i][j], cs * h[i][j] - sn * h[l][j]
            for part, rows in ((h, l), (z, n)):
                for r in range(rows):
                    part[r][l], part[r][i] = cs * part[r][l] + sn * part[r][i], cs * part[r][i] - sn * part[r][l]
            h[l][l], h[l][i], h[i][l], h[i][i] = a, b, c, d
        count, i = 0, l - 1
    return True


def complex_qr(H, Z):
    a, b = H
    n = len(a)
    small, most = TINY * (n / EPS), 30 * max(10, n)

    def row_by(r, start, x, y):
        for j in range(start, n):
            a[r][j], b[r][j] = mulplain(x, y, a[r][j], b[r][j])

    def column_by(X, r, rows, x, y):
        p, q = X
        for k in range(rows):
            p[k][r], q[k][r] = mulplain(x, y, p[k][r], q[k][r])

    count, i = 0, n - 1
    while i >= 0:
        l = 0
        for _ in range(most + 1):
            k = i
            while k > l:
                low = cabs1(a[k][k - 1], b[k][k - 1])
                if low <= small:
                    break
                near = cabs1(a[k - 1][k - 1], b[k - 1][k - 1]) + cabs1(a[k][k], b[k][k])
                if near == 0:
                    if k - 2 >= 0:
                        near += abs(a[k - 1][k - 2])
                    if k + 1 <= n - 1:
                        near += abs(a[k + 1][k])
                if abs(a[k][k - 1]) <= EPS * near and negligible(low, cabs1(a[k - 1][k], b[k - 1][k]), cabs1(a[k][k], b[k][k]),
                                                                 cabs1(a[k - 1][k - 1] - a[k][k], b[k - 1][k - 1] - b[k][k]), small):
                    break
                k -= 1
            l = k
            if l > 0:
                a[l][l - 1] = b[l][l - 1] = 0.0
            if l >= i:
                break
            count += 1
            if count % 20 == 0:
                tr, ti = 0.75 * abs(a[i][i - 1]) + a[i][i], b[i][i]
            elif count % 10 == 0:
                tr, ti = 0.75 * abs(a[l + 1][l]) + a[l][l], b[l][l]
            else:
                tr, ti = a[i][i], b[i][i]
                ur, ui = mulplain(*csqrt(a[i - 1][i], b[i - 1][i]), *csqrt(a[i][i - 1], b[i][i - 1]))
                s = cabs1(ur, ui)
                if s != 0:
                    xr, xi = 0.5 * (a[i - 1][i - 1] - tr), 0.5 * (b[i - 1][i - 1] - ti)
                    sx = cabs1(xr, xi)
                    s = max(s, sx)
                    pr, pi = mulplain(xr / s, xi / s, xr / s, xi / s)
                    qr, qi = mulplain(ur / s, ui / s, ur / s, ui / s)
                    yr, yi = csqrt(pr + qr, pi + qi)
                    yr, yi = s * yr, s * yi
                    if sx > 0 and (xr / sx) * yr + (xi / sx) * yi < 0:
                        yr, yi = -yr, -yi
                    gr, gi = mulplain(ur, ui, *smith(ur, ui, xr + yr, xi + yi))
                    tr, ti = tr - gr, ti - gi
            m = i - 1
            while True:
                xr, xi, low = a[m][m] - tr, b[m][m] - ti, a[m + 1][m]
                s = cabs1(xr, xi) + abs(low)
                v = xr / s, xi / s, low / s
                if m == l:
                    break
                if abs(a[m][m - 1]) * abs(v[2]) <= EPS * (cabs1(v[0], v[1]) * (cabs1(a[m][m], b[m][m]) + cabs1(a[m + 1][m + 1], b[m + 1][m + 1]))):
                    break
                m -= 1
            x, y = [v[0], v[2]], [v[1], 0.0]
            for j in range(m, i):
                if j > m:
                    x, y = [a[j][j - 1], a[j + 1][j - 1]], [b[j][j - 1], b[j + 1][j - 1]]
                f = reflector(x, y) or (x[0], 0.0, 0.0, [1.0, 0.0], [0.0, 0.0])
                if j > m:
                    a[j][j - 1], b[j][j - 1] = f[0], 0.0
                    a[j + 1][j - 1] = b[j + 1][j - 1] = 0.0
                from_left(H, f, [j, j + 1], j, n)
                from_right(H, f, [j, j + 1], min(j + 2, i) + 1)
                from_right(Z, f, [j, j + 1], n)
                if j == m and m > l:
                    size = cabs(1 - f[1], -f[2])
                    gr, gi = (1 - f[1]) / size, -f[2] / size
                    a[m + 1][m], b[m + 1][m] = mulplain(a[m + 1][m], b[m + 1][m], gr, -gi)
                    if m + 2 <= i:
                        a[m + 2][m + 1], b[m + 2][m + 1] = mulplain(a[m + 2][m + 1], b[m + 2][m + 1], gr, gi)
                    for r in range(m, i + 1):
                        if r == m + 1:
                            continue
                        row_by(r, r + 1, gr, gi)
                        column_by(H, r, r, gr, -gi)
                        column_by(Z, r, n, gr, -gi)
            if b[i][i - 1] != 0:
                size = cabs(a[i][i - 1], b[i][i - 1])
                gr, gi = a[i][i - 1] / size, b[i][i - 1] / size
                a[i][i - 1], b[i][i - 1] = size, 0.0
                row_by(i, i + 1, gr, -gi)
                column_by(H, i, i, gr, gi)
                column_by(Z, i, n, gr, gi)
        else:
            return False
        count, i = 0, l - 1
    return True


def unblock(U, T):
    a, b = T
    n = len(a)
    for m in range(n - 1, 0, -1):
        low = a[m][m - 1]
        if low == 0:
            continue
        k = m - 1
        gap = math.sqrt(abs(a[k][m])) * math.sqrt(abs(low))
        size = hyp(gap, low)
        c, s = gap / size, low / size
        for j in range(k, n):
            x, y = (a[k][j], b[k][j]), (a[m][j], b[m][j])
            p, q = mulplain(0.0, -c, *x), mulplain(0.0, c, *y)
            a[k][j], b[k][j] = p[0] + s * y[0], p[1] + s * y[1]
            a[m][j], b[m][j] = q[0] - s * x[0], q[1] - s * x[1]
        for (p, q), rows in ((T, m + 1), (U, n)):
            for i in range(rows):
                x, y = (p[i][k], q[i][k]), (p[i][m], q[i][m])
                f, g = mulplain(*x, 0.0, c), mulplain(*y, 0.0, -c)
                p[i][k], q[i][k] = f[0] + s * y[0], f[1] + s * y[1]
                p[i][m], q[i][m] = g[0] - s * x[0], g[1] - s * x[1]
        a[m][k] = b[m][k] = 0.0


# ----- The calls -----
def read(v):
    """The value as a matrix, whether it is complex, and its parts as lists of rows."""
    v = oracle.to_double(v)
    a = lr.as2d(v) if np.size(v) else np.zeros(np.shape(v) if np.ndim(v) == 2 else (0, 0))
    return a, np.iscomplexobj(a), [[[float(x) for x in r] for r in part] for part in (np.real(a), np.imag(a))]


def write(X, r=None, c=None):
    a, b = X
    r = len(a) if r is None else r
    c = r if c is None else c
    out = np.zeros((r, c), dtype=np.complex128)
    out.real, out.imag = np.array(a, dtype=np.float64).reshape(r, c), np.array(b, dtype=np.float64).reshape(r, c)
    return oracle.tidy(oracle.narrow(out))


def hermitian(X):
    a, b = X
    n = len(a)
    return all(a[i][j] == a[j][i] and b[i][j] == -b[j][i] for i in range(n) for j in range(n))


def all_finite(X):
    return all(math.isfinite(x) for part in X for r in part for x in r)


def form_of(X, cx, blocks):
    n = len(X[0])
    first, unit = eigen_ref.prescale([*X[0], *X[1]])
    T = [[[x * first * unit for x in r] for r in part] for part in X]
    if hermitian(X):
        P, d, e = tridiagonal(T)
        if not steqr(d, e, P):
            fail("converge")
        return P, [[[d[i] / unit / first if i == j else 0.0 for j in range(n)] for i in range(n)], zeros(n)], True
    U = hessenberg(T)
    if not (complex_qr(T, U) if cx else real_qr(T[0], U[0])):
        fail("converge")
    for part in T:
        for i, r in enumerate(part):
            for j in range(i - (0 if cx else 1)):
                r[j] = 0.0
    if not blocks and not cx:
        unblock(U, T)
    return U, [[[x / unit / first for x in r] for r in part] for part in T], False


def hess(v, n=1):
    a, _, X = read(v)
    if a.shape[0] != a.shape[1]:
        fail("square")
    m = a.shape[0]
    if hermitian(X):
        P, d, e = tridiagonal(X)
        H = [[[d[i] if i == j else e[min(i, j)] if abs(i - j) == 1 else 0.0 for j in range(m)] for i in range(m)], zeros(m)]
    else:
        P, H = hessenberg(X), X
    return [write(H)] if n < 2 else [write(P), write(H)]


def schur(v, option=None, n=1):
    """option is the word, or False for any value that is not a text of one row."""
    blocks = True
    if option is not None:
        word = next((w for w in ("real", "complex") if option and w.startswith(option.lower())), None)
        if word is None:
            fail("schuropt")
        blocks = word == "real"
    a, cx, X = read(v)
    if a.shape[0] != a.shape[1]:
        fail("square")
    if not all_finite(X):
        fail("finite")
    U, T, _ = form_of(X, cx, blocks)
    return [write(T)] if n < 2 else [write(U), write(T)]


def is_eye(U):
    u, w = U
    return all(x == (1 if i == j else 0) and w[i][j] == 0 for i, r in enumerate(u) for j, x in enumerate(r))


def rows_product(x, y):
    """The product of two matrices of pairs, by Dot2."""
    return lr.rows_product(x, y)


def turned(X):
    return [[(r[i][0], -r[i][1]) for r in X] for i in range(len(X))]


def pairs(X):
    a, b = X
    return [[(x, b[i][j]) for j, x in enumerate(r)] for i, r in enumerate(a)]


def parts(rows):
    return [[[x[k] for x in r] for r in rows] for k in (0, 1)]


def go_back(U, F, plain, real):
    n = len(F)
    u, w = U
    if is_eye(U):
        X = parts(F)
    elif plain:
        X = [zeros(n), zeros(n)]

        def entry(i, j, side):
            s = t = 0.0
            for k in range(n):
                if (u[i][k] == 0 and w[i][k] == 0) or (u[j][k] == 0 and w[j][k] == 0):
                    continue
                p, q = mulplain(u[i][k], w[i][k], u[j][k], -w[j][k])
                fr, fi = F[k][k]
                if q == 0:
                    x, y = p * fr, 0.0 if fi == 0 else p * fi
                elif fi == 0:
                    x, y = 0.0 if p == 0 else p * fr, side * (q * fr)
                else:
                    x, y = mulplain(p, side * q, fr, fi)
                s += x
                t += y
            return s, t

        for i in range(n):
            for j in range(i, n):
                X[0][i][j], X[1][i][j] = entry(i, j, 1)
                if j > i:
                    X[0][j][i], X[1][j][i] = entry(i, j, -1)
    else:
        rows = pairs(U)
        X = parts(rows_product(rows_product(rows, F), turned(rows)))
    return [X[0], zeros(n)] if real else X


def upper_form(X, cx):
    """The complex Schur form, whether the answer is real, and for a real T with nothing past its blocks a function that gives
    the answer from f of each block."""
    U, T, plain = form_of(X, cx, True)
    a = T[0]
    n = len(a)
    real = not cx and all(a[i][i] >= 0 or (i > 0 and a[i][i - 1] != 0) or (i + 1 < n and a[i + 1][i] != 0) for i in range(n))
    if cx or plain:
        return U, T, plain, real, None

    def inside(i, j):
        return i == j or (abs(i - j) == 1 and a[max(i, j)][min(i, j)] != 0)

    blocks = None
    if real and any(a[i][i - 1] != 0 for i in range(1, n)) and all(a[i][j] == 0 or inside(i, j) for i in range(n) for j in range(n)):
        kept, V = [r[:] for r in a], [[r[:] for r in U[0]], zeros(n)]

        def blocks(f, g):
            F, i = zeros(n), 0
            while i < n:
                if i + 1 < n and kept[i + 1][i] != 0:
                    b, c = kept[i][i + 1], kept[i + 1][i]
                    p, q, r = f(kept[i][i], b, c, math.sqrt(abs(b)) * math.sqrt(abs(c)))
                    F[i][i], F[i][i + 1], F[i + 1][i], F[i + 1][i + 1] = p, q, r, p
                    i += 2
                else:
                    F[i][i] = g(kept[i][i])
                    i += 1
            return go_back(V, pairs([F, zeros(n)]), False, True)

    unblock(U, T)
    return U, T, plain, real, blocks


def sylvester(R, E):
    n = len(R)
    X = [r[:] for r in E]
    for j in range(n):
        for i in range(n - 1, -1, -1):
            s = X[i][j]
            for k in range(j):
                s = lr.less(s, lr.times(X[i][k], R[k][j]))
            for k in range(i + 1, n):
                s = lr.less(s, lr.times(R[i][k], X[k][j]))
            X[i][j] = lr.over(s, lr.plus(R[i][i], R[j][j]))
    return X


def inverse_norm(U, R):
    n = len(R)
    u = pairs(U)
    back = turned(u)

    def solve(E):
        return rows_product(rows_product(u, sylvester(R, rows_product(rows_product(back, E), u))), back)

    def across(E):
        return turned(solve(turned(E)))

    def size(X):
        total = 0.0
        for r in X:
            t = 0.0
            for x in r:
                t += cabs(*x)
            total += t
        return total

    def signs(X):
        return [[(x[0] / t, x[1] / t) if (t := cabs(*x)) > TINY else (1.0, 0.0) for x in r] for r in X]

    def value_at(X, k):
        return cabs(*X[k % n][k // n])

    def top(X):
        at, best = 0, -1.0
        for k in range(n * n):
            t = value_at(X, k)
            if t > best:
                at, best = k, t
        return at

    def fill(f):
        return [[(float(f(j * n + i)), 0.0) for j in range(n)] for i in range(n)]

    def unit_at(k):
        return solve(fill(lambda t: t == k))

    def larger(s, t):
        return s if t <= s else math.inf if math.isnan(t) else t

    if n <= 16:
        best = 0.0
        for k in range(n * n):
            best = larger(best, size(unit_at(k)))
        return best
    Y = solve(fill(lambda k: 1 / (n * n)))
    best = size(Y)
    Z = across(signs(Y))
    at = top(Z)
    for _ in range(2, 6):
        Y = unit_at(at)
        now = size(Y)
        if now <= best:
            break
        best = now
        Z = across(signs(Y))
        last, at = at, top(Z)
        if value_at(Z, last) == value_at(Z, at):
            break
    other = (2 * size(solve(fill(lambda k: (-1 if k % 2 else 1) * (1 + k / (n * n - 1)))))) / (3 * n * n)
    return larger(best, other)


def norm1(X):
    a, b = X
    best = 0.0
    for j in range(len(a)):
        t = 0.0
        for i in range(len(a)):
            t += cabs(a[i][j], b[i][j])
        best = math.nan if math.isnan(t) or math.isnan(best) else max(best, t)
    return best


def sqrtm(v, n=1):
    A, cx, X0 = read(v)
    if A.shape[0] != A.shape[1]:
        fail("square")
    if not all_finite(X0):
        fail("finite")
    U, T, plain, real, blocks = upper_form(X0, cx)

    def block(a, b, c, w):
        p = math.sqrt((abs(a) + hyp(a, w)) / 2)
        re = w / (2 * p) if a < 0 else p
        return re, b / (2 * re), c / (2 * re)

    X = blocks(block, math.sqrt) if blocks else go_back(U, lr.root_of(pairs(T)), plain, real)
    out = [write(X)]
    if n < 2:
        return out
    if not A.shape[0]:
        return [*out, math.nan, math.nan][:n]
    whole = norm1(X0)
    if n < 3:
        square = rows_product(pairs(X), pairs(X))
        return [*out, fdiv(norm1([[[x[k] - X0[k][i][j] for j, x in enumerate(r)] for i, r in enumerate(square)] for k in (0, 1)]), whole)]
    size = norm1(X)
    singular = any(T[0][i][i] == 0 and T[1][i][i] == 0 for i in range(len(T[0])))
    return [*out, fdiv(size * size, whole), math.inf if singular else (inverse_norm(U, lr.root_of(pairs(T))) * whole) / size]


# ----- logm -----
POINTS = [0.025446043828620736, 0.12923440720030277, 0.2970774243113014, 0.5, 0.7029225756886985, 0.8707655927996972, 0.9745539561713793]
WEIGHTS = [0.06474248308443485, 0.13985269574463832, 0.1909150252525595, 0.2089795918367347, 0.1909150252525595, 0.13985269574463832,
           0.06474248308443485]
NEAR = 0.25
ROOTS = 1000


def numpy_of(f):
    """A NumPy function of one complex number, on pairs."""
    def on(re, im):
        with np.errstate(all="ignore"):
            z = f(np.array([[complex(re, im)]], dtype=np.complex128))[0, 0]
        return float(z.real), float(z.imag)
    return on


clog, cexp, csinh, catanh = (numpy_of(f) for f in (np.log, np.exp, np.sinh, np.arctanh))


def rlog(x):
    with np.errstate(all="ignore"):
        return float(np.log(np.float64(x)))


def root_less_1(a, s):
    z, left = a, s
    if left and a[0] <= 0:
        z, left = csqrt(*z), left - 1
    top = z[0] - 1, z[1]
    if not left:
        return top
    z = csqrt(*z)
    r = 1 + z[0], z[1]
    for _ in range(1, left):
        z = csqrt(*z)
        r = mulplain(r[0], r[1], 1 + z[0], z[1])
    return smith(top[0], top[1], r[0], r[1])


def half_gap(a, b):
    p, q = clog(*a), clog(*b)
    gap = q[0] - p[0], q[1] - p[1]
    x, y = cabs(*a), cabs(*b)
    z = smith(b[0] - a[0], b[1] - a[1], b[0] + a[0], b[1] + a[1])
    if x < y / 2 or y < x / 2 or not cabs(*z) < 1:
        return gap[0] / 2, gap[1] / 2
    w = catanh(*z)
    return w[0], w[1] + math.pi * math.ceil((gap[1] - math.pi) / (2 * math.pi))


def log_of(T):
    n = len(T)

    def less_1(R):
        return lr.upper(n, lambda i, j: (R[i][i][0] - 1, R[i][i][1]) if i == j else R[i][j])

    R, s = T, 0
    while s < ROOTS and lr.norm1(lr.as_matrix(less_1(R))) > NEAR:
        R, s = lr.root_of(R), s + 1
    part = 2.0 ** -s

    def beside(i, j):
        if i == j:
            return root_less_1(T[i][i], s)
        if j != i + 1 or not s:
            return R[i][j]
        a, b = T[i][i], T[j][j]
        p, q = clog(*a), clog(*b)
        if a == b:
            up = cexp(p[0] * part, p[1] * part)
            return lr.times(T[i][j], lr.over((up[0] * part, up[1] * part), a))
        w = half_gap(a, b)
        up = lr.times(cexp(((p[0] + q[0]) * part) / 2, ((p[1] + q[1]) * part) / 2), csinh(w[0] * part, w[1] * part))
        return lr.times(T[i][j], lr.over((2 * up[0], 2 * up[1]), (b[0] - a[0], b[1] - a[1])))

    X = lr.upper(n, beside)
    F = lr.upper(n, lambda i, j: (0.0, 0.0))
    for x, weight in zip(POINTS, WEIGHTS):
        Y = lr.back_solve(lr.upper(n, lambda i, j: ((1 if i == j else 0) + x * X[i][j][0], x * X[i][j][1])),
                          lr.upper(n, lambda i, j: (weight * X[i][j][0], weight * X[i][j][1])))
        F = lr.upper(n, lambda i, j: lr.plus(F[i][j], Y[i][j]))

    def final(i, j):
        if i == j:
            return clog(*T[i][i])
        if j != i + 1:
            return F[i][j][0] / part, F[i][j][1] / part
        a, b = T[i][i], T[j][j]
        if a == b:
            return lr.over(T[i][j], a)
        w = half_gap(a, b)
        return lr.times(T[i][j], lr.over((2 * w[0], 2 * w[1]), (b[0] - a[0], b[1] - a[1])))

    return lr.upper(n, final)


def logm(v, n=1):
    A, cx, X0 = read(v)
    size = A.shape[1]
    if A.shape[0] != size:
        fail("square")
    nothing = oracle.tidy(np.full((size, size), math.nan))
    if not all_finite(X0):
        return [nothing, 0.0][:n]
    U, T0, plain, real, blocks = upper_form(X0, cx)
    T, zero = pairs(T0), (0.0, 0.0)

    def log(x):
        return (-math.inf, 0.0) if x == zero else clog(*x)

    straight = all(i == j or x == zero for i, r in enumerate(T) for j, x in enumerate(r))
    if not straight and any(T[i][i] == zero for i in range(size)):
        if not is_eye(U):
            return [nothing, 1.0][:n]

        def beside(i, j):
            x = T[i][j]
            if i == j:
                return log(x)
            if j != i + 1:
                return math.nan, 0.0
            a, b = T[i][i], T[j][j]
            if a == zero and b == zero:
                return fdiv(x[0], 0.0), 0.0
            slope = b if a == zero else (-a[0], -a[1])
            return smith(x[0] * math.inf, x[1] * math.inf if x[1] else x[1], *slope)

        return [write(parts([[beside(i, j) for j in range(size)] for i in range(size)])), 1.0][:n]

    def block(a, b, c, w):
        t = math.atan2(w, a) / w
        return rlog(hyp(a, w)), b * t, c * t

    if blocks:
        return [write(blocks(block, rlog)), 0.0][:n]
    F = [[log(x) if i == j else zero for j, x in enumerate(r)] for i, r in enumerate(T)] if straight else log_of(T)
    return [write(go_back(U, F, straight, real)), 0.0][:n]


# ----- rref -----
def rref(v, tol=None, n=1):
    A, cx, X = read(v)
    m, c = A.shape
    rows = pairs(X) if cx else X[0]
    if cx:
        def size(x):
            return cabs(*x)

        over, zero = lr.over, (0.0, 0.0)

        def less(x, f, y):
            return lr.less(x, lr.times(f, y))
    else:
        size, over, zero = abs, fdiv, 0.0

        def less(x, f, y):
            return x - f * y
    if tol is None:
        top = 0.0
        for r in rows:
            s = 0.0
            for x in r:
                s += size(x)
            if not s <= top:
                top = s
            if math.isnan(s):
                break
        limits = [max(m, c) * EPS * top]
    else:
        if oracle.is_fn(tol) or oracle.is_cell(tol) or oracle.is_struct(tol) or oracle.is_str(tol):
            fail("tol")
        t = oracle.to_double(tol)
        limits = [float(x) for x in np.real(np.asarray(t)).reshape(-1)]
    used, i = [], 0
    for j in range(c):
        if i >= m:
            break
        k = i
        for r in range(i + 1, m):
            x, y = size(rows[r][j]), size(rows[k][j])
            if x > y or (math.isnan(y) and not math.isnan(x)):
                k = r
        p = size(rows[k][j])
        if limits and all(p <= t for t in limits):
            for r in range(i, m):
                rows[r][j] = zero
            continue
        used.append(j + 1.0)
        rows[i], rows[k] = rows[k], rows[i]
        pivot = rows[i][j]
        rows[i][j:] = [over(x, pivot) for x in rows[i][j:]]
        for r in range(m):
            if r != i:
                f = rows[r][j]
                rows[r][j:] = [less(x, f, y) for x, y in zip(rows[r][j:], rows[i][j:])]
        i += 1
    out = write(parts(rows) if cx else [rows, [[0.0] * c for _ in range(m)]], m, c)
    return [out] if n < 2 else [out, oracle.tidy(np.array([used])) if used else np.zeros((0, 0))]


KINDS = ((oracle.is_fn, "fnop"), (oracle.is_cell, "cellop"), (oracle.is_struct, "structop"), (oracle.is_str, "strop"), (oracle.is_char, "text"))


def run(name, args, n):
    """A call with the values the engine gives. The errors are SchurError, with the code."""
    v, *rest = args
    text = None
    if name == "schur" and rest:
        # The word is looked at first.
        text = oracle.word_of(rest[0]) if oracle.is_char(rest[0]) or oracle.is_str(rest[0]) else None
        if not text or not any(w.startswith(text.lower()) for w in ("real", "complex")):
            fail("schuropt")
    for test, code in KINDS:
        if test(v):
            fail(code)
    if name == "schur":
        return schur(v, text, n)
    if name == "rref":
        return rref(v, rest[0] if rest else None, n)
    return {"hess": hess, "sqrtm": sqrtm, "logm": logm}[name](v, n)
