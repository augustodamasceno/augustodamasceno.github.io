#!/usr/bin/env python3
"""
  Alisti Statistics Reference

  Copyright (c) 2026, Augusto Damasceno.
  All rights reserved.

  SPDX-License-Identifier: BSD-2-Clause
"""

__author__ = "Augusto Damasceno"
__version__ = "0.1"
__copyright__ = "Copyright (c) 2026, Augusto Damasceno."
__license__ = "BSD-2-Clause"

# The functions of alisti/src/stats.js, in the same order of checks. oracle.py calls run(). Quantiles, moments, moving means and
# z-scores come from NumPy: quantile(method='hazen'), mean and std. The distributions, which NumPy lacks, are the exact value from
# mpmath with 400 bits, rounded once. Each is checked by MPFR (gmpy2), or by SciPy for Student's t, which MPFR has not.

import functools
import math
import warnings

import gmpy2
import mpmath as mp
import numpy as np
from scipy import special as scipy_special

import oracle as O
from exact import to_double
from oracle import EngineError

FUNCTIONS = O.STATS
DISTRIBUTIONS = {"normpdf", "normcdf", "norminv", "tcdf", "binopdf", "poisspdf"}
NAN, INF = np.nan, np.inf


def agree(a, b, name, args, bits=300):
    """a, from mpmath, once b, from another library, is the same to that many bits."""
    b = mp.mpf(str(b)) if not isinstance(b, (int, float)) else mp.mpf(b)
    if abs(a - b) > abs(a) * mp.mpf(2) ** -bits:
        raise AssertionError(f"{name}{args}: {mp.nstr(a, 30)} and {mp.nstr(b, 30)}")
    return a


def mpfr(f, *args):
    with gmpy2.context(precision=mp.mp.prec + 20, emin=-10 ** 9, emax=10 ** 9):
        return f(*(gmpy2.mpfr(a) for a in args)).__str__()


def phi(z):
    return mp.exp(-z * z / 2) / mp.sqrt(2 * mp.pi)


def cdf(z):
    v = mp.erfc(-z / mp.sqrt(2)) / 2
    text = mp.nstr(z, 125, strip_zeros=False)
    second = mpfr(lambda x: gmpy2.erfc(-x / gmpy2.sqrt(gmpy2.mpfr(2))) / 2, text)
    if mp.mpf(second) == 0 and v < mp.mpf(2) ** (1 - 10 ** 9):
        return v  # below the exponents of MPFR, and far below the smallest double
    return agree(v, second, "cdf", (text[:30],))


def normal_exact(name, x, mu, sigma):
    z = (mp.mpf(x) - mp.mpf(mu)) / mp.mpf(sigma)
    if name == "normpdf":
        return phi(z) / mp.mpf(sigma)
    if name == "upper":
        return cdf(-z)
    return cdf(z)


@functools.lru_cache(None)
def norminv_exact(p):
    """Newton steps on the exact cdf. The bracket of MPFR's cdf is in cdf itself."""
    z = mp.mpf(float(scipy_special.ndtri(p)))
    for _ in range(12):
        step = (cdf(z) - mp.mpf(p)) / phi(z)
        z -= step
        if abs(step) < mp.mpf(2) ** -200:
            break
    if p != 0.5 and not cdf(z - abs(z) * mp.mpf(2) ** -150) < p < cdf(z + abs(z) * mp.mpf(2) ** -150):
        raise AssertionError(f"norminv({p})")
    return z


@functools.lru_cache(None)
def t_exact(t, nu):
    """The probability below t."""
    t, nu = mp.mpf(t), mp.mpf(nu)
    a, half = nu / 2, mp.mpf(1) / 2
    front = mp.exp(mp.loggamma(a + half) - mp.loggamma(a) - a * mp.log1p(t * t / nu)) / mp.sqrt(mp.pi) * abs(t) / mp.sqrt(nu + t * t)
    if t * t < 3:
        # From 0 to |t|: the series of positive terms.
        y, term, total, k = t * t / (nu + t * t), mp.mpf(1), mp.mpf(1), 0
        while term > total * mp.mpf(2) ** -400:
            term *= (a + half + k) / (1 + half + k) * y
            total, k = total + term, k + 1
        p = half - front * total
    else:
        # Past |t|: the continued fraction of DLMF 8.17.22 from its end, with enough terms.
        x = nu / (nu + t * t)
        f = mp.mpf(1)
        for m in range(1500, 0, -1):
            even = m * (half - m) * x / ((a + 2 * m - 1) * (a + 2 * m))
            odd = -(a + m) * (a + half + m) * x / ((a + 2 * m) * (a + 2 * m + 1))
            f = 1 + even / (1 + odd / f)
        p = front / (1 - (a + half) * x / (a + 1) / f) / (2 * a)
    if p > mp.mpf(10) ** -290 and nu < 1e8 and t * t < 1e200:
        agree(p, float(scipy_special.stdtr(float(nu), -abs(float(t)))), "tcdf", (float(t), float(nu)), 36)
    return p if t < 0 else 1 - p


def gammaln(x):
    digits = int(mp.mp.prec * 0.30103) + 5  # 125 digits and 250 bits at the 400 bits of every day
    return agree(mp.loggamma(x), mpfr(gmpy2.lngamma, mp.nstr(x, digits, strip_zeros=False)), "gammaln", (mp.nstr(x, 20),), mp.mp.prec - 150) if x not in (1, 2) else mp.mpf(0)


def wide(*args):
    """The bits for a count or a mean this large: the terms of the logarithm are near its size times its logarithm, and what
    is left of them must keep the bits of a double. 400 bits up to 2^100."""
    e = max(math.frexp(a)[1] for a in args)
    return 400 if e <= 100 else 464 + 2 * e


def choose(n, k):
    if n < 5000:
        return mp.mpf(int(gmpy2.comb(int(n), int(k))))
    n, k = mp.mpf(n), mp.mpf(k)
    return mp.exp(gammaln(n + 1) - gammaln(k + 1) - gammaln(n - k + 1))


def distribution(name, args, upper=False):
    """The exact value rounded once, with MATLAB's rules outside the domain."""
    args = [float(a) for a in args]
    if any(math.isnan(a) for a in args):
        return NAN
    if name in ("normpdf", "normcdf"):
        x, mu, sigma = args
        if name == "normpdf":
            if sigma <= 0 or math.isinf(mu):
                return NAN if sigma <= 0 or x == mu else 0.0
            return 0.0 if math.isinf(x) or math.isinf(sigma) else float(to_double(normal_exact(name, *args)))
        if sigma < 0:
            return NAN
        if sigma == 0:
            return float((x < mu) == upper)
        if x == mu:
            return NAN if math.isinf(x) else 0.5
        if math.isinf(x) or math.isinf(mu):
            return float((x > mu) != upper)
        return float(to_double(normal_exact("upper" if upper else name, *args)))
    if name == "norminv":
        p, mu, sigma = args
        if not sigma > 0 or not 0 <= p <= 1:
            return NAN
        if p in (0, 1):
            return INF if p else -INF
        return float(to_double(mp.mpf(mu) + mp.mpf(sigma) * norminv_exact(p)))
    if name == "tcdf":
        t, nu = args
        if nu <= 0:
            return NAN
        if math.isinf(nu):
            return distribution("normcdf", [t, 0, 1], upper)
        if t == 0:
            return 0.5
        if math.isinf(t):
            return float((t > 0) != upper)
        return float(to_double(t_exact(-t if upper else t, nu)))
    if name == "poisspdf":
        k, lam = args
        if lam < 0:
            return NAN
        if k == INF:  # as MATLAB R2026b: NaN, but for a mean of 0 or Inf
            return 0.0 if lam in (0, INF) else NAN
        if math.isinf(k) or k != math.floor(k) or k < 0:
            return 0.0
        if lam in (0, INF):
            return float(k == 0 and lam == 0)
        with mp.workprec(wide(k, lam)):
            return float(to_double(mp.exp(mp.mpf(k) * mp.log(mp.mpf(lam)) - mp.mpf(lam) - gammaln(mp.mpf(k) + 1))))
    k, n, p = args
    if not 0 <= p <= 1:
        return NAN
    if n == INF:
        # As MATLAB R2026b gives it (matlab_values.json): p = 0 and p = 1 as for any n, 0 at k = Inf, exp(Inf * log(1 - p))
        # at k = 0, which is 0, or NaN when 1 - p rounds to 1, and NaN at any other k.
        if k != INF and (math.isinf(k) or k != math.floor(k) or k < 0):
            return 0.0
        if p in (0, 1):
            return float(k == (0 if p == 0 else INF))
        if k == INF:
            return 0.0
        return 0.0 if k == 0 and 1 - p != 1 else NAN
    if math.isinf(n) or n != math.floor(n) or n < 0:
        return NAN
    if math.isinf(k) or k != math.floor(k) or not 0 <= k <= n:
        return 0.0
    if p in (0, 1):
        return float(k == n * p)
    with mp.workprec(wide(n)):
        # n - k in mpmath: in doubles it is not exact past 2^53.
        p, rest = mp.mpf(p), mp.mpf(n) - mp.mpf(k)
        return float(to_double(choose(n, k) * mp.exp(mp.mpf(k) * mp.log(p) + rest * mp.log1p(-p))))


def word(v):
    if O.is_str(v):
        return v.reshape(-1)[0] if v.size == 1 else None
    return O.text_of(v) if O.is_char(v) and v.shape[0] <= 1 else None


def numbers(name, v):
    for test, code in ((O.is_fn, "fnop"), (O.is_cell, "cellop"), (O.is_struct, "structop"), (O.is_str, "strop"),
                       (O.is_char, "text"), (O.is_complex, "realonly")):
        if test(v):
            raise EngineError(code, name)
    return O.as2d(O.to_double(v))


def single(v):
    if O.is_fn(v) or O.is_box(v) or O.is_str(v) or O.is_char(v) or O.is_complex(v) or O.numel(v) != 1:
        return NAN
    return float(O.as2d(O.to_double(v))[0, 0])


def none(v):
    """An array of numbers with no value."""
    return O.is_mat(v) and not O.is_char(v) and not O.is_str(v) and not v.size


def nothing(v):
    """What a function of stats.js takes as a value that is not given: [], '' and {}."""
    return none(v) or ((O.is_char(v) or O.is_cell(v)) and not O.numel(v))


def quantiles(x, q):
    """x is one sample. NaN goes out, and the sort is stable with -0 before 0, as in JavaScript. A NaN in q gives NaN."""
    x, q = x[~np.isnan(x)], np.asarray(q, dtype=np.float64)
    if not x.size:
        return np.full(len(q), NAN)
    if np.isnan(q).any():
        return np.where(np.isnan(q), NAN, quantiles(x, np.where(np.isnan(q), 0, q)))
    s = x[np.lexsort((~np.signbit(x), x))]
    if np.isinf(s).any():
        # With an infinite value numpy.quantile gives NaN (inf - inf, inf * 0). MATLAB documents the quantile as the
        # straight line between the sorted values, which stand at (k - 0.5) / n: numpy.interp draws that line, gives
        # the value itself at each place, and the first or last value outside.
        with np.errstate(all="ignore"):
            return np.interp(q, (np.arange(s.size) + 0.5) / s.size, s)
    return np.quantile(s, q, method="hazen")


def moment(x, four, corrected):
    x = x[~np.isnan(x)]
    n = np.float64(x.size)
    if not n:
        return NAN
    d = x - np.mean(x)
    sq = d * d
    two, high = np.mean(sq), np.mean(sq * sq if four else sq * d)
    if two == 0:
        return NAN
    r = high / (two * two) if four else high / (two * np.sqrt(two))
    if not corrected:
        return r
    if n < (4 if four else 3):
        return NAN
    if four:
        return (n - 1) / ((n - 2) * (n - 3)) * ((n + 1) * r - 3 * (n - 1)) + 3
    return r * np.sqrt(n * (n - 1)) / (n - 2)


def run(name, values, n):
    fail = lambda code: EngineError(code, name)  # noqa: E731
    if name in DISTRIBUTIONS:
        upper, given = False, list(values)
        if name in ("normcdf", "tcdf") and len(given) > 1 and word(given[-1]) is not None:
            if word(given.pop()).lower() != "upper":
                raise fail("upperopt")
            upper = True
        if (name == "normcdf" and len(given) > 3) or (name == "tcdf" and len(given) != 2):
            raise fail("upperopt")
        vs = [numbers(name, v) for v in given]
        shape = next((v.shape for v in vs if v.size != 1), (1, 1))
        if any(v.size != 1 and v.shape != shape for v in vs):
            # Of these six, normpdf and norminv alone take sizes that broadcast, as MATLAB.
            if name not in ("normpdf", "norminv"):
                raise fail("distsize")
            try:
                shape = np.broadcast_shapes(*(v.shape for v in vs))
            except ValueError:
                raise fail("distsize") from None
            if shape[0] * shape[1] > O.MAX:
                raise fail("big")
        if name.startswith("norm"):
            vs += [np.array([[x]]) for x in (0.0, 1.0)][len(vs) - 1:]
        rows = zip(*(np.broadcast_to(v, shape).reshape(-1) for v in vs))
        return [O.tidy(np.array([distribution(name, r, upper) for r in rows], dtype=np.float64).reshape(shape))]

    a = numbers(name, values[0])
    arg = lambda k: values[k] if len(values) > k else np.zeros((0, 0))  # noqa: E731

    def along(d):
        if nothing(d):
            # [] is one column with no value, except where the result has the size of the array.
            if a.shape == (0, 0) and name not in ("zscore", "movmean"):
                return np.zeros((0, 1)), 0
            return a, 0 if a.shape[0] != 1 or a.shape[1] == 1 else 1
        if word(d) == "all":
            return a.reshape(-1, 1, order="F"), 0
        if single(d) not in (1, 2):
            raise fail("dim")
        return a, int(single(d)) - 1

    def lanes(v, axis, f):
        rows = [f(x) for x in (v.T if axis == 0 else v)]
        wide = len(rows[0] if rows else f(np.zeros(v.shape[axis])))
        out = np.array(rows, dtype=np.float64).reshape(v.shape[1 - axis], wide)
        return out.T.copy() if axis == 0 else out
    if name in ("quantile", "prctile"):
        most = 1 if name == "quantile" else 100
        p = numbers(name, values[1])
        # quantile(x, n) with a whole n from 2 up is at n points between the ends: (1:n) / (n + 1), as MATLAB.
        if most == 1 and p.size == 1 and p[0, 0] > 1 and O.integer(p[0, 0]) and p[0, 0] <= O.MAX:
            p = np.arange(1.0, p[0, 0] + 1).reshape(1, -1) / (p[0, 0] + 1)
        if 1 not in p.shape or not p.size or not (np.isnan(p) | ((p >= 0) & (p <= most))).all():
            raise fail("probs")
        v, axis = along(arg(2))
        out = lanes(v, axis, lambda x: quantiles(x, np.true_divide(p.reshape(-1), most)))
        if (len(values) > 2 and word(values[2]) == "all") or (len(values) < 3 and (1 in a.shape or a.shape == (0, 0))):
            out = out.reshape(p.shape)
        return [O.tidy(out)]
    if name == "iqr":
        v, axis = along(arg(1))
        return [O.tidy(lanes(v, axis, lambda x: [np.subtract(*quantiles(x, np.array([0.25, 0.75]))[::-1])]))]
    if name in ("skewness", "kurtosis"):
        flag = 1 if nothing(arg(1)) else single(arg(1))
        if flag not in (0, 1):
            raise fail("biasflag")
        v, axis = along(arg(2))
        return [O.tidy(lanes(v, axis, lambda x: [moment(x, name == "kurtosis", flag == 0)]))]
    if name == "zscore":
        flag = 0 if nothing(arg(1)) else single(arg(1))
        if flag not in (0, 1):
            raise fail("weight")
        v, axis = along(arg(2))
        with warnings.catch_warnings():
            warnings.simplefilter("ignore", RuntimeWarning)  # NumPy warns that the mean of no values is NaN
            mu = np.mean(v, axis=axis, keepdims=True)
            # One value has no n - 1: its deviation is 0, as MATLAB's std gives.
            sigma = np.sqrt(np.var(v, axis=axis, ddof=0 if v.shape[axis] == 1 else 1 - int(flag), keepdims=True))
        return [O.tidy((a - mu) / np.where(sigma == 0, 1, sigma)), O.tidy(mu), O.tidy(sigma)]
    w = numbers(name, values[1]).reshape(-1)
    if not ((w.size == 1 and 0 < w[0] < INF) or (w.size == 2 and all(0 <= x < INF for x in w))):
        raise fail("window")
    # A window that is not a whole number takes the values within half of it on each side, as MATLAB.
    half = math.floor(w[0] / 2)
    before, after = (math.floor(w[0]), math.floor(w[1])) if w.size == 2 else (half, math.ceil(w[0] / 2) - 1 if O.integer(w[0]) else half)
    rest = list(values[2:])
    # One value counts as a row: movmean(5, 3, 'Endpoints', 'discard') is 1×0, as MATLAB.
    axis = 1 if a.size == 1 else along(np.zeros((0, 0)))[1]
    if rest and word(rest[0]) is None:
        if single(rest[0]) not in (1, 2):
            raise fail("dim")
        axis = int(single(rest.pop(0))) - 1
    omit, ends = False, "shrink"
    while rest:
        o = (word(rest.pop(0)) or "").lower()
        if o in ("omitnan", "includenan", "omitmissing", "includemissing"):
            omit = o.startswith("omit")
        elif o == "endpoints" and rest:
            e = rest.pop(0)
            ends = single(e) if word(e) is None else word(e).lower()
            if ends not in ("shrink", "discard", "fill") if isinstance(ends, str) else math.isnan(ends):
                raise fail("movopt")
        else:
            raise fail("movopt")
    if omit and ends == "fill":
        raise fail("movopt")

    def moving(x):
        size = len(x)
        # Places past the ends hold a mark, to take out or to change for the value of the option.
        wide = np.concatenate([np.zeros(before), x, np.zeros(after)])
        real = np.concatenate([np.zeros(before, bool), np.ones(size, bool), np.zeros(after, bool)])
        if ends == "fill" or not isinstance(ends, str):
            wide, real = np.where(real, wide, NAN if ends == "fill" else ends), np.ones(len(wide), bool)
        out = []
        for k in range(size):
            part, inside = wide[k:k + before + after + 1], real[k:k + before + after + 1]
            if ends == "discard" and not inside.all():
                continue
            part = part[inside]
            part = part[~np.isnan(part)] if omit else part
            out.append(np.mean(part) if part.size else NAN)
        return out
    if ends == "discard" and a.shape[axis] < before + after + 1:
        return [O.tidy(np.zeros((0, a.shape[1]) if axis == 0 else (a.shape[0], 0)))]
    return [O.tidy(lanes(a, axis, moving))]
