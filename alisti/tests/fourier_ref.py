#!/usr/bin/env python3
"""
  Alisti Fourier Reference

  Copyright (c) 2026, Augusto Damasceno.
  All rights reserved.

  SPDX-License-Identifier: BSD-2-Clause
"""

__author__ = "Augusto Damasceno"
__version__ = "0.1"
__copyright__ = "Copyright (c) 2026, Augusto Damasceno."
__license__ = "BSD-2-Clause"

# The steps of alisti/src/fourier.js in Python floats (IEEE 754 doubles), one operation at a time, so the results
# are the same bits. Complex values are kept as pairs of floats: Python's complex type may multiply another way.
# test_fourier.py checks fourier.js against these steps, bit for bit, and both against the exact sums.

import math
import struct

import numpy as np

S1 = -1.66666666666666324348e-01
S2 = 8.33333333332248946124e-03
S3 = -1.98412698298579493134e-04
S4 = 2.75573137070700676789e-06
S5 = -2.50507602534068634195e-08
S6 = 1.58969099521155010221e-10
C1 = 4.16666666666666019037e-02
C2 = -1.38888888888741095749e-03
C3 = 2.48015872894767294178e-05
C4 = -2.75573143513906633035e-07
C5 = 2.08757232129817482790e-09
C6 = -1.13596475577881948265e-11
TWO_PI_HI = 6.283185307179586
TWO_PI_LO = 2.4492935982947064e-16


def kernel_sin(x):
    z = x * x
    v = z * x
    r = S2 + z * (S3 + z * (S4 + z * (S5 + z * S6)))
    return x + v * (S1 + z * r)


def high_word(x):
    return struct.unpack(">II", struct.pack(">d", x))[0]


def kernel_cos(x):
    ix = high_word(abs(x))
    if ix < 0x3e400000:
        return 1.0
    z = x * x
    r = z * (C1 + z * (C2 + z * (C3 + z * (C4 + z * (C5 + z * C6)))))
    if ix < 0x3fd33333:
        return 1.0 - (0.5 * z - z * r)
    qx = 0.28125
    if ix <= 0x3fe90000:
        qx = struct.unpack(">d", struct.pack(">II", ix - 0x00200000, 0))[0]
    hz = 0.5 * z - qx
    a = 1.0 - qx
    return a - (hz - z * r)


def turn(num, den):
    """(cos, sin) of 2 pi num / den, as fourier.js turn."""
    n, d = num % den, den
    sin_sign = cos_sign = 1.0
    swap = False
    if 2 * n > d:
        n, sin_sign = d - n, -1.0
    if 4 * n > d:
        n, d, cos_sign = d - 2 * n, d * 2, -1.0
    if 8 * n > d:
        n, d, swap = d - 4 * n, d * 4, True
    q = n / d
    x = q * TWO_PI_HI + q * TWO_PI_LO
    c, s = kernel_cos(x), kernel_sin(x)
    if swap:
        c, s = s, c
    return cos_sign * c, sin_sign * s


def smallest_prime(n):
    if n % 2 == 0:
        return 2
    p = 3
    while p * p <= n:
        if n % p == 0:
            return p
        p += 2
    return n


def transform(re, im, sign):
    """The DFT of the lists re, im: sign -1 forward, +1 backward (not divided by n)."""
    n = len(re)
    if n <= 1:
        return list(re), list(im)
    p = smallest_prime(n)
    if p > 32:
        return bluestein(re, im, sign)
    m = n // p
    parts = [transform([re[j * p + r] for j in range(m)], [im[j * p + r] for j in range(m)], sign) for r in range(p)]
    out_re, out_im = [0.0] * n, [0.0] * n
    for k in range(m):
        tr, ti = [parts[0][0][k]], [parts[0][1][k]]
        for r in range(1, p):
            c, s0 = turn(r * k, n)
            s = sign * s0
            a, b = parts[r][0][k], parts[r][1][k]
            tr.append(a * c - b * s)
            ti.append(a * s + b * c)
        if p == 2:
            out_re[k], out_im[k] = tr[0] + tr[1], ti[0] + ti[1]
            out_re[k + m], out_im[k + m] = tr[0] - tr[1], ti[0] - ti[1]
            continue
        for q in range(p):
            sr, si = tr[0], ti[0]
            for r in range(1, p):
                e = (r * q) % p
                if e == 0:
                    sr += tr[r]
                    si += ti[r]
                    continue
                c, s0 = turn(e, p)
                s = sign * s0
                sr += tr[r] * c - ti[r] * s
                si += tr[r] * s + ti[r] * c
            out_re[k + m * q], out_im[k + m * q] = sr, si
    return out_re, out_im


def bluestein(re, im, sign):
    n = len(re)
    L = 1
    while L < 2 * n - 1:
        L *= 2
    w = [turn((j * j) % (2 * n), 2 * n) for j in range(n)]
    wr = [c for c, _ in w]
    wi = [sign * s for _, s in w]
    ar, ai = [0.0] * L, [0.0] * L
    for j in range(n):
        ar[j] = re[j] * wr[j] - im[j] * wi[j]
        ai[j] = re[j] * wi[j] + im[j] * wr[j]
    br, bi = [0.0] * L, [0.0] * L
    for j in range(n):
        br[j], bi[j] = wr[j], -wi[j]
        if j:
            br[L - j], bi[L - j] = wr[j], -wi[j]
    fa, ga = transform(ar, ai, -1)
    fb, gb = transform(br, bi, -1)
    cr = [fa[k] * fb[k] - ga[k] * gb[k] for k in range(L)]
    ci = [fa[k] * gb[k] + ga[k] * fb[k] for k in range(L)]
    hr, hi = transform(cr, ci, 1)
    out_re, out_im = [0.0] * n, [0.0] * n
    for k in range(n):
        xr, xi = hr[k] / L, hi[k] / L
        out_re[k] = xr * wr[k] - xi * wi[k]
        out_im[k] = xr * wi[k] + xi * wr[k]
    return out_re, out_im


def half(lr, li):
    """The second half of a lane from the first one, conjugated, as fourier.js half."""
    n = len(lr)
    if not n:
        return
    li[0] = 0.0
    k = 1
    while 2 * k < n:
        lr[n - k], li[n - k] = lr[k], -li[k]
        k += 1
    if n % 2 == 0:
        li[n // 2] = 0.0


def lane(re, im, inverse, symmetric=False):
    """fft or ifft of one lane, as fourier.js: ifft divides each sum by n. fft of a real lane is made conjugate
    symmetric, and fft and ifft of a conjugate symmetric lane are real."""
    re, im = [float(x) for x in re], [float(x) for x in im]
    n = len(re)
    real = all(t == 0 for t in im)
    if symmetric:
        half(re, im)
    even = symmetric or (n > 0 and im[0] == 0 and all(re[k] == re[n - k] and im[k] == -im[n - k] for k in range(1, n)))
    fr, fi = (list(part) for part in transform(re, im, 1 if inverse else -1))
    if not inverse and real:
        half(fr, fi)
    # ifft of a real lane: the two sums that are real have no imaginary part, with a NaN or an Inf too, as MATLAB.
    if inverse and real and n:
        fi[0] = 0.0
        if n % 2 == 0:
            fi[n // 2] = 0.0
    if inverse:
        return [x / n for x in fr], [0.0 if even else x / n for x in fi]
    return fr, [0.0] * n if even else fi


class FourierError(Exception):
    def __init__(self, code):
        super().__init__(code)
        self.code = code


def fourier(name, args):
    """fft or ifft as fourier.js: MATLAB's dim, zeros or cuts to n, a 2-D array (or a number for 1x1), made real
    when every imaginary part is 0. Raises FourierError with the code of the error."""
    args, symmetric = list(args), False
    last = args[-1]
    if name == "ifft" and len(args) > 1 and isinstance(last, np.ndarray) and last.dtype.kind in "UO":
        word = "".join(last.reshape(-1)) if last.dtype.kind == "U" else last.reshape(-1)[0]
        found = [full for full in ("symmetric", "nonsymmetric") if word and full.startswith(str(word).lower())]
        if not found:
            raise FourierError("ifftopt")
        symmetric = found[0] == "symmetric"
        args = args[:-1]
    if len(args) > 3:
        raise FourierError("ifftopt")
    x = np.atleast_2d(np.asarray(args[0]))
    r, c = x.shape
    empty = lambda v: isinstance(v, np.ndarray) and v.size == 0  # noqa: E731
    if len(args) > 2:
        d = args[2]
        if isinstance(d, np.ndarray) or d not in (1, 2):
            raise FourierError("dim")
        dim = int(d)
    else:
        dim = 1 if r != 1 else 2
    length = r if dim == 1 else c
    n = length
    if len(args) > 1 and not empty(args[1]):
        k = args[1]
        if isinstance(k, np.ndarray) or not (math.isfinite(k) and k == math.floor(k) and k >= 1):
            raise FourierError("integer")
        if k > 1000000:
            raise FourierError("integer")
        n = int(k)
    if r * c == 0 and len(args) == 1:
        return np.zeros((r, c))
    lanes_ = c if dim == 1 else r
    if n * lanes_ > 1000000:
        raise FourierError("big")
    rows, cols = (n, c) if dim == 1 else (r, n)
    out = np.zeros((rows, cols), dtype=np.complex128)
    for i in range(lanes_):
        values = x[:, i] if dim == 1 else x[i, :]
        values = list(values[:n]) + [0.0] * max(0, n - length)
        re = [float(np.real(v)) for v in values]
        im = [float(np.imag(v)) for v in values]
        fr, fi = lane(re, im, name == "ifft", symmetric)
        part = np.zeros(n, dtype=np.complex128)
        part.real, part.imag = fr, fi
        if dim == 1:
            out[:, i] = part
        else:
            out[i, :] = part
    if out.size == 0 or not np.any(out.imag != 0):
        out = np.ascontiguousarray(out.real)
        return out.reshape(-1)[0] if out.size == 1 else out
    return out
