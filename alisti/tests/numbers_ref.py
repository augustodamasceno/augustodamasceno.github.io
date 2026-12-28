#!/usr/bin/env python3
"""
  Alisti Numbers Reference

  Copyright (c) 2026, Augusto Damasceno.
  All rights reserved.

  SPDX-License-Identifier: BSD-2-Clause
"""

__author__ = "Augusto Damasceno"
__version__ = "0.1"
__copyright__ = "Copyright (c) 2026, Augusto Damasceno."
__license__ = "BSD-2-Clause"

# The reference of alisti/src/numbers.js and special.js. NumPy has none of these functions. gamma, erf and the like are
# the exact value (exact.py: mpmath checked by MPFR), rounded once. Whole numbers come from Python's math, itertools and
# GMP's proved primes.

import itertools
import math

import gmpy2
import numpy as np

import exact
import oracle as o

SIEVE, FLINT = 15485866, 2 ** 53
NAN, INF = np.nan, np.inf


def special(name, *args):
    """The correctly rounded value, with MATLAB's rules where the exact value has none."""
    x = float(args[0])
    if any(math.isnan(a) for a in args):
        return NAN
    if name == "gamma":
        if x == 0:
            return math.copysign(INF, x)
        if x == -INF:
            return NAN
        if x == INF or (x < 0 and x == math.floor(x)):
            return INF
        if x < -200:  # below the smallest double
            return 0.0 if math.ceil(x) % 2 else -0.0
    elif name == "gammaln":
        if x in (0, INF):
            return INF
        if x in (1, 2):
            return 0.0
    elif name == "beta":
        y = float(args[1])
        if 0 in (x, y):
            return NAN if x == y or INF in (x, y) else INF
        if INF in (x, y):
            return NAN  # as MATLAB: the limit is 0
    elif name == "erfinv":
        if abs(x) >= 1:
            return math.copysign(INF, x) if abs(x) == 1 else NAN
        if x == 0:
            return x
    elif x == 0 or math.isinf(x):  # erf, erfc
        return (x if x == 0 else math.copysign(1.0, x)) if name == "erf" else 1.0 - (0 if x == 0 else math.copysign(1.0, x))
    return float(exact.to_double(exact.true_value(name, args)))


def primes(n):
    mark = np.ones(n + 1, dtype=bool)
    mark[:2] = False
    for p in range(2, math.isqrt(n) + 1):
        if mark[p]:
            mark[p * p::p] = False
    return np.flatnonzero(mark).astype(np.float64)


def factor(n):
    out, p = [], 2
    while n > 1 and p * p <= n:
        if gmpy2.is_prime(n):
            break
        while n % p == 0:
            out.append(p)
            n //= p
        p += 1 if p == 2 else 2
    return out + [n] if n > 1 or not out else out


def as_double(n):
    try:
        return float(n)
    except OverflowError:
        return INF


def run(name, args):
    def bad(code):
        return o.EngineError(code, name)
    for v in args:
        o.refuse(name, v)
        if o.is_str(v):
            raise bad("strop")

    def real(v):
        if o.is_char(v):
            raise bad("text")
        if o.is_complex(v):
            raise bad("realonly")
        return np.array(o.as2d(v), dtype=np.float64)

    def whole(x, most=FLINT):
        if not (math.isfinite(x) and x == math.floor(x) and x >= 0):
            raise bad("wholenum")
        if x > most:
            raise bad("wholebig")
        return int(x)

    def one(v, most=FLINT):
        d = real(v)
        if d.size != 1:
            raise bad("scalar")
        return whole(float(d[0, 0]), most)

    def each(f, *vs):
        vs = np.broadcast_arrays(*vs)
        out = [f(*(float(v[k]) for v in vs)) for k in np.ndindex(vs[0].shape)]
        return o.tidy(np.array(out, dtype=np.float64).reshape(vs[0].shape))

    def pick(v, rows, count, width):
        flat = np.asarray(o.as2d(v)).reshape(-1)
        out = flat[np.array(rows, dtype=int).reshape(count, width)]
        if o.is_complex(v):
            return o.narrow(out)
        return out if o.is_char(v) or o.is_logical(v) else o.tidy(out)
    if name == "beta":
        z, w = real(args[0]), real(args[1])
        if np.any(z < 0) or np.any(w < 0):
            raise bad("negative")
        try:
            shape = np.broadcast_shapes(z.shape, w.shape)
        except ValueError:
            raise bad("distsize") from None
        if shape[0] * shape[1] > o.MAX:
            raise bad("big")
        z, w = np.broadcast_to(z, shape), np.broadcast_to(w, shape)
        return each(lambda a, b: special("beta", a, b), z, w)
    if name == "primes":
        # primes(2.5) is primes(2), and below 2 there are none.
        top = args[0]
        if not o.is_char(top) and not o.is_complex(top) and o.numel(top) == 1 and not np.isnan(o.as2d(top)).any():
            top = np.float64(max(np.floor(np.float64(o.as2d(top)[0, 0])), 0))
        found = primes(one(top, SIEVE)).reshape(1, -1)
        # primes(true) has no primes, and they are logical, as MATLAB.
        return np.zeros((1, 0), dtype=bool) if o.is_logical(args[0]) else o.tidy(found)
    if name == "factor":
        return o.tidy(np.array([factor(one(args[0]))], dtype=np.float64))
    if name == "nchoosek":
        k, v = one(args[1]), np.asarray(o.as2d(args[0]))
        if v.size == 1:
            n = one(args[0])
            if k > n:
                raise bad("choose")
            return np.float64(as_double(math.comb(n, k)) if min(k, n - k) < 1100 else INF)
        if not o.is_vector(args[0]):
            raise bad("vector")
        count = math.comb(v.size, k)
        if count * max(k, 1) > o.MAX:
            raise bad("big")
        return pick(args[0], list(itertools.combinations(range(v.size), k)) if count else [], count, k)
    if name == "perms":
        # The values of a matrix, down its columns.
        v = np.asarray(o.as2d(args[0])).reshape(1, -1, order="F")
        n = v.size
        if math.factorial(n) * n > o.MAX:
            raise bad("big")
        return pick(v, list(itertools.permutations(range(n)))[::-1], math.factorial(n), n)
    x = real(args[0])
    if name == "factorial":
        return each(lambda n: INF if n == INF else as_double(math.factorial(min(whole(n), 200))), x)
    if name == "isprime":
        return np.array([gmpy2.is_prime(whole(float(t))) for t in x.reshape(-1)], dtype=bool).reshape(x.shape)
    if name == "gammaln" and np.any(x < 0):
        raise bad("negative")
    return each(lambda t: special(name, t), x)
