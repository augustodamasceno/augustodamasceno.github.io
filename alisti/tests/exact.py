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
#
# Every exact value is checked by a second library, MPFR (through gmpy2), before it is used. MPFR computes each
# function rounded correctly to the precision asked, and its authors prove it for every function
# (https://www.mpfr.org/algorithms.pdf). In gmpy2's IEEE 754 double context (53 bits, subnormals, overflow to inf),
# its result is the correctly rounded double. When mpmath and MPFR give another double, true_value stops the tests.
# nthroot(x, n) with a whole n > 0 is MPFR's rootn, also proved. For any other n, 1/n has no exact double, so x^(1/n)
# is computed in MPFR with 400 bits and then rounded to a double, as mpmath does.

import gmpy2
import mpmath as mp
import numpy as np

from common import ulps

mp.mp.prec = 400
TINY = mp.mpf(2) ** -1074
TOP = mp.mpf(2) ** 1024 - mp.mpf(2) ** 970  # halfway between the largest double and 2^1024: rounds to inf


def _round_half_away(x):
    """The nearest whole number, a tie away from 0, as MATLAB's round."""
    f = mp.floor(abs(x))
    r = f + 1 if abs(x) - f >= 0.5 else f
    return -r if x < 0 else r


def _nthroot(x, n):
    """Real n-th root. None (NaN) for x < 0 when n is not an odd whole number."""
    if x < 0:
        if n != mp.floor(n) or int(n) % 2 == 0:
            return None
        return -mp.power(-x, 1 / n)
    return mp.power(x, 1 / n)


def _beta(z, w):
    with mp.workprec(1400):
        return mp.exp(mp.loggamma(z) + mp.loggamma(w) - mp.loggamma(z + w))


def _erfinv(y):
    """Newton steps on erf: each one doubles the digits."""
    with mp.workprec(1400):
        a = abs(y)
        x = a * mp.sqrt(mp.pi) / 2 if a < 0.9 else mp.sqrt(-mp.log(1 - a))
        for _ in range(60):
            step = (a - mp.erf(x)) * mp.sqrt(mp.pi) / 2 * mp.exp(x * x)
            x += step
            if abs(step) < abs(x) * mp.mpf(2) ** -450:
                break
        return -x if y < 0 else x


IEEE = gmpy2.ieee(64)
WIDE = gmpy2.context(precision=400)

MPFR = {
    "sin": gmpy2.sin, "cos": gmpy2.cos, "tan": gmpy2.tan, "asin": gmpy2.asin, "acos": gmpy2.acos,
    "atan": gmpy2.atan, "sinh": gmpy2.sinh, "cosh": gmpy2.cosh, "tanh": gmpy2.tanh, "asinh": gmpy2.asinh,
    "acosh": gmpy2.acosh, "atanh": gmpy2.atanh, "exp": gmpy2.exp, "expm1": gmpy2.expm1, "log": gmpy2.log,
    "log10": gmpy2.log10, "log2": gmpy2.log2, "log1p": gmpy2.log1p, "sqrt": gmpy2.sqrt, "abs": abs,
    "floor": gmpy2.floor, "ceil": gmpy2.ceil, "round": gmpy2.round_away, "atan2": gmpy2.atan2, "hypot": gmpy2.hypot,
    "gamma": gmpy2.gamma, "gammaln": gmpy2.lngamma, "erf": gmpy2.erf, "erfc": gmpy2.erfc,
}


def mpfr_double(name, args):
    """The same function computed by MPFR, as a double. Only for the inputs true_value accepts."""
    if name == "nthroot":
        x, n = (float(a) for a in args)
        if n == int(n) and 0 < n < 2**31:
            with gmpy2.context(IEEE):
                return np.float64(float(gmpy2.rootn(gmpy2.mpfr(x), int(n))))
        with gmpy2.context(WIDE):
            r = gmpy2.mpfr(abs(x)) ** (1 / gmpy2.mpfr(n))
            r = -r if x < 0 else r
        with gmpy2.context(IEEE):
            return np.float64(float(gmpy2.mpfr(r)))
    if name == "beta":
        z, w = (float(a) for a in args)
        # The logs of gamma are far larger than their difference, so they take more bits than the result.
        with gmpy2.context(precision=1400):
            z, w = gmpy2.mpfr(z), gmpy2.mpfr(w)
            r = gmpy2.exp(gmpy2.lngamma(z) + gmpy2.lngamma(w) - gmpy2.lngamma(z + w))
        with gmpy2.context(IEEE):
            return np.float64(float(gmpy2.mpfr(r)))
    if name == "erfinv":
        # MPFR has no erfinv. The middle points beside a double must lie on each side of y by MPFR's erf.
        y = mp.mpf(float(args[0]))
        x = to_double(MP[name](y))
        with gmpy2.context(precision=1400):
            t = gmpy2.mpfr(float(args[0]))
            low, high = ((gmpy2.mpfr(float(x)) + gmpy2.mpfr(float(np.nextafter(x, side)))) / 2 for side in (-np.inf, np.inf))
            return x if gmpy2.erf(low) <= t <= gmpy2.erf(high) else np.float64(np.nan)
    with gmpy2.context(IEEE):
        return np.float64(float(MPFR[name](*(gmpy2.mpfr(float(a)) for a in args))))


MP = {
    "sin": mp.sin, "cos": mp.cos, "tan": mp.tan, "asin": mp.asin, "acos": mp.acos, "atan": mp.atan,
    "sinh": mp.sinh, "cosh": mp.cosh, "tanh": mp.tanh, "asinh": mp.asinh, "acosh": mp.acosh, "atanh": mp.atanh,
    "exp": mp.exp, "expm1": mp.expm1, "log": mp.log, "log10": mp.log10, "log2": lambda x: mp.log(x, 2),
    "log1p": mp.log1p, "sqrt": mp.sqrt, "abs": mp.fabs, "floor": mp.floor, "ceil": mp.ceil,
    "round": _round_half_away, "atan2": mp.atan2, "hypot": mp.hypot, "nthroot": _nthroot,
    "gamma": mp.gamma, "gammaln": mp.loggamma, "erf": mp.erf, "erfc": mp.erfc, "beta": _beta, "erfinv": _erfinv,
}


def true_value(name, args):
    """The exact value as an mpf, or None when an input is zero or not finite, or the result is not real.

    mpmath has no -0, inf or nan as IEEE 754 has them. For those inputs C11 Annex F fixes the result, sign of zero
    included, and the batteries check it against NumPy bit for bit. round(x, n) has no exact value here: its result
    is NumPy's algorithm with MATLAB's rule for a tie, checked against numeric_ref.round_away.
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
        if v.imag != 0:
            return None
        v = v.real
    other = mpfr_double(name, args)
    if not (correct(other, v) or (v == 0 and other == 0)):
        raise AssertionError(f"{name}{tuple(float(a) for a in args)}: mpmath gives {to_double(v)!r}, MPFR {other!r}")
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


def degrees(name, x):
    """sind, cosd or tand: the exact value at x degrees, rounded once. The angle is reduced with no error by numpy.fmod.
    mpmath and MPFR work with 400 bits or more and must agree."""
    x = np.float64(x)
    if not np.isfinite(x):
        return np.float64(np.nan)
    if x == 0:
        return np.float64(1) if name == "cosd" else x
    a = float(np.fmod(x, 360.0))
    if name == "tand" and a % 180 == 90:
        return np.float64(np.inf if a in (90, -270) else -np.inf)
    if a % 180 == (90 if name == "cosd" else 0):
        return np.float64(0)
    with mp.workprec(1400):
        v = {"sind": mp.sin, "cosd": mp.cos, "tand": mp.tan}[name](mp.mpf(a) * mp.pi / 180)
    out = to_double(v)
    with gmpy2.context(precision=1400):
        r = {"sind": gmpy2.sin, "cosd": gmpy2.cos, "tand": gmpy2.tan}[name](gmpy2.mpfr(a) * gmpy2.const_pi() / 180)
    with gmpy2.context(IEEE):
        other = np.float64(float(gmpy2.mpfr(r)))
    # At 45 and 30 degrees the exact value is 1 or 1/2, and 1400 bits of pi leave it a hair off, which rounds back.
    if ulps(out, other):
        raise AssertionError(f"{name}({float(x)}): mpmath gives {out!r}, MPFR {other!r}")
    return out
