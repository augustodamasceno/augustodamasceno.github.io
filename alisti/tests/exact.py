#!/usr/bin/env python3
"""
  Alisti Exact Values

  Copyright (c) 2026, Augusto Damasceno.
  All rights reserved.

  SPDX-License-Identifier: BSD-2-Clause
"""

__author__ = "Augusto Damasceno"
__version__ = "0.1"
__copyright__ = "Copyright (c) 2026, Augusto Damasceno."
__license__ = "BSD-2-Clause"

# The exact value of each Alisti function, from mpmath with 400 bits, rounded once to a double (nearest, ties to
# even). That is the correctly rounded result IEEE 754-2019 section 9.2 recommends. Used by test_functions.py,
# oracle.py (nthroot, which NumPy does not have) and audit.py.

import mpmath as mp
import numpy as np

from common import ulps

mp.mp.prec = 400
TINY = mp.mpf(2) ** -1074
TOP = mp.mpf(2) ** 1024 - mp.mpf(2) ** 970  # halfway between the largest double and 2^1024: rounds to inf


def _round_half_even(x):
    f = mp.floor(x)
    d = x - f
    return f + 1 if d > 0.5 or (d == 0.5 and int(f) % 2) else f


def _nthroot(x, n):
    """Real n-th root. None (NaN) for x < 0 when n is not an odd whole number."""
    if x < 0:
        if n != mp.floor(n) or int(n) % 2 == 0:
            return None
        return -mp.power(-x, 1 / n)
    return mp.power(x, 1 / n)


MP = {
    "sin": mp.sin, "cos": mp.cos, "tan": mp.tan, "asin": mp.asin, "acos": mp.acos, "atan": mp.atan,
    "sinh": mp.sinh, "cosh": mp.cosh, "tanh": mp.tanh, "asinh": mp.asinh, "acosh": mp.acosh, "atanh": mp.atanh,
    "exp": mp.exp, "expm1": mp.expm1, "log": mp.log, "log10": mp.log10, "log2": lambda x: mp.log(x, 2),
    "log1p": mp.log1p, "sqrt": mp.sqrt, "abs": mp.fabs, "floor": mp.floor, "ceil": mp.ceil,
    "round": _round_half_even, "atan2": mp.atan2, "hypot": mp.hypot, "nthroot": _nthroot,
}


def true_value(name, args):
    """The exact value as an mpf, or None when an input is zero or not finite, or the result is not real.

    mpmath has no -0, inf or nan as IEEE 754 has them. For those inputs C11 Annex F fixes the result, sign of zero
    included, and the batteries check it against NumPy bit for bit. round(x, n) has no exact value here: its result
    is NumPy's algorithm, checked against numpy.round.
    """
    if name == "round" and len(args) > 1:
        return None
    if not all(np.isfinite(args)) or any(a == 0 for a in args):
        return None
    try:
        v = MP[name](*(mp.mpf(float(a)) for a in args))
    except (ValueError, ZeroDivisionError, mp.libmp.ComplexResult):
        return None
    if v is None:
        return None
    if isinstance(v, mp.mpc):
        return None if v.imag != 0 else v.real
    return v


def to_double(v):
    """v rounded once to the nearest double, ties to even. Handles subnormals and overflow."""
    if mp.isinf(v):
        return np.float64(float(v))
    if abs(v) >= TOP:
        return np.float64(np.copysign(np.inf, float(mp.sign(v))))
    if abs(v) < mp.mpf(2) ** -1022:
        n = mp.nint(v / TINY)  # nint: nearest integer, ties to even
        return np.float64(np.copysign(float(mp.ldexp(n, -1074)), float(mp.sign(v)) or 1.0))
    m, e = mp.frexp(v)  # v = m * 2^e, 0.5 <= |m| < 1
    n = mp.nint(mp.ldexp(m, 53))
    return np.float64(float(mp.ldexp(n, e - 53)))


def error_ulps(x, v):
    """|x - v| in ULPs of v, the exact value. 0.5 or less means x is v rounded correctly."""
    x = np.float64(x)
    if mp.isinf(v):
        return 0.0 if np.isinf(x) and np.sign(x) == mp.sign(v) else float("inf")
    r = to_double(v)
    if not np.isfinite(r):  # the exact value is past the largest double: inf is the right answer
        return 0.0 if x == r else float("inf")
    if not np.isfinite(x):
        return float("inf")
    unit = max(mp.mpf(float(np.spacing(np.float64(abs(r))))), TINY) if r != 0 else TINY
    if abs(r) >= 2 ** -1022 and abs(v) < abs(r):  # below a power of two the spacing is half
        frac, _ = mp.frexp(abs(r))
        if frac == 0.5:
            unit /= 2
    return float(abs(mp.mpf(float(x)) - v) / unit)


def correct(x, v):
    """True when the double x is the exact value v rounded once. An exact zero (log(1)) takes either sign."""
    if v == 0:
        return x == 0
    return ulps(x, to_double(v)) == 0


def nthroot(x, n):
    """The reference for Alisti's nthroot(x, n), as a double.

    Finite, nonzero x and n: the exact real root, rounded once. Otherwise the rules in alisti/src/functions.js:
    NaN for x < 0 unless n is an odd whole number; at 0 and inf, C pow(x, 1/n) with the sign of x kept for odd n.
    """
    x, n = np.float64(x), np.float64(n)
    if np.isnan(x) or np.isnan(n):
        return np.float64(np.nan)
    whole = bool(np.isfinite(n) and n == np.floor(n))
    odd = whole and n % 2 != 0
    if x < 0 and not odd:
        return np.float64(np.nan)
    v = true_value("nthroot", [x, n])
    if v is not None:
        return to_double(v)
    with np.errstate(all="ignore"):
        if n == 0 or not whole:
            return np.float64(x ** (np.float64(1) / n))
        sign = -1.0 if odd and np.signbit(x) else 1.0
        if x == 0:
            return np.float64(sign * 0.0 if n > 0 else sign * np.inf)
        return np.float64(sign * np.inf if n > 0 else sign * 0.0)
