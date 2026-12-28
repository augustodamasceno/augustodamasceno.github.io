#!/usr/bin/env python3
"""
  Alisti Linear Algebra Tests

  Copyright (c) 2026, Augusto Damasceno.
  All rights reserved.

  SPDX-License-Identifier: BSD-2-Clause
"""

__author__ = "Augusto Damasceno"
__version__ = "0.1"
__copyright__ = "Copyright (c) 2026, Augusto Damasceno."
__license__ = "BSD-2-Clause"

# Checks linalg.json, from linalg.test.js. linalg.js gives the bits of linalg_ref.py, which runs the same steps
# (exp of a diagonal A may differ by INEXACT_ULPS, as exp in test_engine.py). Then, against the exact values
# (mpmath, 40 digits):
# - rank: the count of exact singular values above tol, unless one lies within 4 k eps s1 of tol (k the larger size),
#   where the last bits of the SVD decide (those are counted). NumPy's matrix_rank with the same tol: counted for AUDIT.md.
# - pinv: within 16 k eps (s1 / sr) of the exact pseudo-inverse of A cut to the r values Alisti kept, in the Frobenius
#   norm, unless the exact s_r is at the level of rounding (4 k eps s1).
# - expm: within 16 n u max(1, ||A||_1) of the exact e^A in the 1-norm, relative (u = 2^-53). The condition number of
#   e^A is at least ||A|| (equal for a normal A, in the 2-norm). For an A far from normal it can be much larger: a case
#   over the bound passes if it is within 16 n u kappa, kappa the exact relative condition number in the Frobenius
#   norm (from the Kronecker form of the Frechet derivative). A result that underflows or overflows is left out.
# - A^p of a whole p: within (p - 1) u |A|^p of the exact power, value by value. A^p of other p and s^A: a bound from
#   the condition of the eigenvectors and the slope of the function.
# - lu, qr, chol: the product of the factors gives A back, within a few eps; qr has LAPACK's signs. cond: the exact
#   singular values, or the exact inverse. null and orth: orthonormal columns, as many as the rank says.

import json
import math
import re
import unittest
from fractions import Fraction
from pathlib import Path

import mpmath
import numpy as np

import linalg_ref as ref
import oracle
from common import load, report, value, vulps

CASES = load("linalg")
EPS = 2.0 ** -52
U = 2.0 ** -53
INEXACT_ULPS = 2
SOURCE = (Path(__file__).resolve().parent.parent / "src" / "linalg.js").read_text(encoding="utf-8")


FACTORS = ("lu", "qr", "chol")


def args_of(c):
    """The values given: words as str, the rest as test values."""
    return [a["word"] if isinstance(a, dict) and "word" in a else value(a) for a in c["in"]["args"]]


def expected(c):
    args = args_of(c)
    try:
        if c["fn"] in FACTORS:
            out = getattr(ref, c["fn"])(args[0], c["in"]["n"], *args[1:])
        else:
            out = [getattr(ref, c["fn"])(*args)]
        return [oracle.tidy(np.asarray(x)) for x in out]
    except ref.LinalgError as e:
        return e.code


GOOD = lambda c: isinstance(c["out"], list)  # noqa: E731


def matrix(v):
    return np.atleast_2d(np.asarray(v, dtype=np.complex128 if np.iscomplexobj(v) else np.float64))


def mp(x):
    cx = np.iscomplexobj(x)
    return mpmath.matrix([[mpmath.mpc(complex(z)) if cx else mpmath.mpf(float(z)) for z in r] for r in x])


def same_bits(x, y, both=None):
    """Two matrices of the same shape with the same doubles, the sign of each zero too. A result whose imaginary parts
    are all 0 is kept as real, so when one of the two is real (both is False) the imaginary parts of the other must be
    0 of any sign."""
    both = np.iscomplexobj(x) and np.iscomplexobj(y) if both is None else both
    x, y = np.asarray(x, dtype=np.complex128), np.asarray(y, dtype=np.complex128)
    if x.shape != y.shape or not np.array_equal(x.real, y.real) or not np.array_equal(np.signbit(x.real), np.signbit(y.real)):
        return False
    return np.array_equal(x.imag, y.imag) and (not both or np.array_equal(np.signbit(x.imag), np.signbit(y.imag)))


# expm gives NaN for this one, and the exact e^A is finite. scipy.linalg.expm and MATLAB R2026b give NaN too: the products of the method
# overflow, and balancing changes nothing in this matrix. No answer could have a right digit here: an eigenvalue is
# 1e200i, so the last bit of A turns e^A by 1e184 radians. The test fails when the matrix is not in the battery or
# stops giving NaN, so this list cannot outlive the fault.
KNOWN_EXPM = [[[-1e200 + 1e200j, 1e200 + 0j], [1e200 + 0j, -1e200 + 1e200j]]]


def exact_sv(a):
    f = mpmath.svd_c if np.iscomplexobj(a) else mpmath.svd_r
    return sorted((mpmath.re(x) for x in f(mp(a), compute_uv=False)), reverse=True)


def tol_for(c, a, s1):
    args = args_of(c)
    if len(args) > 1:
        return ref.tol_of(args[1])
    return ref.default_tol(a.shape[0], a.shape[1], s1)


def fractions(a):
    """A matrix as rows of exact pairs (re, im)."""
    return [[(Fraction(float(np.real(z))), Fraction(float(np.imag(z)))) for z in r] for r in a]


def identity(n):
    return [[(Fraction(int(i == j)), Fraction(0)) for j in range(n)] for i in range(n)]


def fmul(x, y):
    """The exact product of two matrices of pairs."""
    def dot(r, j):
        re = im = Fraction(0)
        for (a, b), row in zip(r, y):
            c, d = row[j]
            re += a * c - b * d
            im += a * d + b * c
        return re, im
    return [[dot(r, j) for j in range(len(y[0]))] for r in x]


def norm1(m, n):
    return max(sum(abs(m[i, j]) for i in range(m.rows)) for j in range(n))


def condition(a):
    """The relative condition number of e^A in the Frobenius norm: ||K||_2 ||A||_F / ||e^A||_F, K the Kronecker form
    of the Frechet derivative, each column L(A, E_ij) from the exponential of [[A, E_ij], [0, A]]."""
    n = a.shape[0]
    A = mp(a)
    cols = []
    for j in range(n):
        for i in range(n):
            big = mpmath.zeros(2 * n, 2 * n)
            for p in range(n):
                for q in range(n):
                    big[p, q] = big[n + p, n + q] = A[p, q]
            big[i, n + j] = 1
            e = mpmath.expm(big)
            cols.append([e[p, n + q] for q in range(n) for p in range(n)])
    K = mpmath.matrix(n * n, n * n)
    for k, col in enumerate(cols):
        for t, x in enumerate(col):
            K[t, k] = x
    top = max(mpmath.svd_c(K, compute_uv=False) if any(mpmath.im(x) for x in K) else mpmath.svd_r(K, compute_uv=False))
    return top * mpmath.mnorm(A, "f") / mpmath.mnorm(mpmath.expm(A), "f")


class Linalg(unittest.TestCase):
    def setUp(self):
        self.dps = mpmath.mp.dps
        mpmath.mp.dps = 40

    def tearDown(self):
        mpmath.mp.dps = self.dps

    def test_bits(self):
        """Every case gives the bits of linalg_ref.py, or the same error."""
        bad = []
        for c in CASES:
            want = expected(c)
            got = c["out"]
            if isinstance(want, str):
                if not (isinstance(got, dict) and got.get("error") == want):
                    bad.append(f"{c['fn']}{c['in']}: {got}, expected error {want}")
                continue
            # exp of a diagonal A comes from the browser's exp.
            limit = INEXACT_ULPS if c["fn"] == "expm" and ref.last.get("m") is None else 0
            if not GOOD(c) or len(got) != len(want) or any(vulps(value(g), w) > limit for g, w in zip(got, want)):
                bad.append(f"{c['fn']}{c['in']}: {got}, linalg_ref {want!r}")
        report(self, "bits", bad, len(CASES))

    def test_constants(self):
        """theta_m^k, b_j and 1 / |c_{2m+1}| in linalg.js: the exact values, rounded once, and |c_{2m+1}| the first
        coefficient of e^x - p_m(x) / q_m(x)."""
        mpmath.mp.dps = 60
        for m in ref.THETA:
            block = re.search(r"\n\s+" + str(m) + r": \{([^}]*)\}", SOURCE[SOURCE.index("const POW"):]).group(1)
            for k, x in re.findall(r"(\d+): ([0-9.e+-]+)", block):
                self.assertEqual(float(x), float(Fraction(ref.THETA[m]) ** int(k)), f"theta_{m}^{k}")
            b = re.search(r"\n\s+" + str(m) + r": \[([^\]]*)\]", SOURCE[SOURCE.index("const B = "):]).group(1)
            self.assertEqual([int(t) for t in re.findall(r"\d+", b)], ref.B[m], f"b for m = {m}")
            cinv = re.search(r"\b" + str(m) + r": ([0-9.e+]+)", SOURCE[SOURCE.index("const CINV"):]).group(1)
            self.assertEqual(float(cinv), ref.CINV[m], f"1 / c for m = {m}")
            # The Taylor series of e^x q(x) - p(x) starts at x^(2m+1), with coefficient (-1)^(m+1) (m!)^2 / (2m)! /
            # (2m+1)! times b_0 / ... for the scaled b: check the ratio of the first term to q(0) = b_0.
            p = [mpmath.mpf(x) for x in ref.B[m]]
            q = [x * (-1) ** j for j, x in enumerate(p)]
            series = [mpmath.mpf(0)] * (2 * m + 2)
            for j, x in enumerate(q):
                for k in range(2 * m + 2 - j):
                    series[j + k] += x / mpmath.factorial(k)
            for j, x in enumerate(p):
                series[j] -= x
            self.assertTrue(all(abs(t) < mpmath.mpf(10) ** -40 for t in series[:2 * m + 1]))
            self.assertAlmostEqual(float(abs(series[2 * m + 1] / p[0])), 1 / ref.CINV[m], delta=1e-15 / ref.CINV[m])

    def test_rank(self):
        """rank: the count of exact singular values above tol."""
        bad, count, unclear, unclear_right, numpy_same, numpy_count = [], 0, 0, 0, 0, 0
        for c in CASES:
            if c["fn"] != "rank" or not GOOD(c):
                continue
            a = ref.prepare(args_of(c)[0])[1]
            if not a.size:
                continue
            sv = exact_sv(a)
            s_alisti = [float(x) for x in np.asarray(ref.eigen_ref.svd(ref.prepare(args_of(c)[0])[0], 1)[0]).reshape(-1)]
            tol = tol_for(c, a, s_alisti[0])
            got = int(value(c["out"][0]))
            numpy_count += 1
            numpy_same += int(np.linalg.matrix_rank(a, tol=tol) == got)
            k = max(a.shape)
            want = sum(1 for x in sv if x > tol)
            # Left out: an exact singular value within a factor of 4 of tol, where rounding decides the side. One that
            # is 0, or far below tol, is not unclear: the default tol is there for those.
            if any(tol / 4 < x < 4 * tol for x in sv):
                unclear += 1
                unclear_right += int(got == want)
                continue
            count += 1
            if got != want:
                bad.append(f"rank({a.tolist()}) = {got}, exact {want}")
        if numpy_same != numpy_count:
            bad.append(f"numpy.linalg.matrix_rank gives the same rank in {numpy_same} of {numpy_count} cases")
        report(self, "rank", bad, count, f", {unclear} left out with a singular value within a factor of 4 of tol (the exact count in {unclear_right}); NumPy's matrix_rank "
               f"the same in {numpy_same} of {numpy_count}")

    def test_pinv(self):
        """pinv: near the exact pseudo-inverse of A cut to the same number of singular values."""
        bad, count = [], 0
        for c in CASES:
            if c["fn"] != "pinv" or not GOOD(c):
                continue
            a = ref.prepare(args_of(c)[0])[1]
            if not a.size or not np.isfinite(a).all():  # every value is NaN when A holds a NaN or an Inf
                continue
            got = matrix(value(c["out"][0]))
            s_alisti = [float(x) for x in np.asarray(ref.eigen_ref.svd(ref.prepare(args_of(c)[0])[0], 1)[0]).reshape(-1)]
            tol = tol_for(c, a, s_alisti[0])
            k = max(a.shape)
            A = mp(a)
            Uf, S, Vf = (mpmath.svd_c if np.iscomplexobj(a) else mpmath.svd_r)(A)
            sv = [mpmath.re(S[i]) for i in range(len(S))]
            # The r that Alisti kept. An exact s_r at the level of rounding (a zero singular value kept, from tol at or
            # below 0) has no stable inverse.
            r = sum(1 for x in s_alisti if x > tol)
            if r and sv[r - 1] <= 4 * k * EPS * sv[0]:
                continue
            if got.shape != (a.shape[1], a.shape[0]):
                bad.append(f"pinv({a.tolist()}): shape {got.shape}")
                continue
            count += 1
            X = mpmath.zeros(a.shape[1], a.shape[0])
            for t in range(r):
                for i in range(a.shape[1]):
                    for j in range(a.shape[0]):
                        X[i, j] += mpmath.conj(Vf[t, i]) * mpmath.conj(Uf[j, t]) / sv[t]
            size = mpmath.mnorm(X, "f")
            err = mpmath.mnorm(mp(got) - X, "f")
            bound = 16 * k * EPS * (sv[0] / sv[r - 1] if r else 1) * (size if r else 1)
            if not err <= bound:
                bad.append(f"pinv({a.tolist()}): error {float(err):.3g}, bound {float(bound):.3g}")
        report(self, "pinv", bad, count)

    def test_expm(self):
        """expm: within 16 n u max(1, ||A||_1) of the exact e^A, or 16 n u kappa for an A far from normal. Every degree
        m = 3, 5, 7, 9, 13 is taken, and s and ell grow."""
        bad, count, by_kappa, seen, most_s, ells, known, nonfinite = [], 0, 0, set(), 0, 0, 0, 0
        for c in CASES:
            if c["fn"] != "expm" or not GOOD(c):
                continue
            a = ref.prepare(args_of(c)[0])[1]
            if not a.size:
                continue
            if not np.all(np.isfinite(a)):
                # MATLAB's convention: a NaN or an Inf in A gives NaN in every place.
                got = matrix(value(c["out"][0]))
                nonfinite += 1
                if got.shape != a.shape or not np.all(np.isnan(got)):
                    bad.append(f"expm({a.tolist()}) = {got.tolist()}, and MATLAB gives NaN in every place")
                continue
            ref.expm(args_of(c)[0])
            seen.add(ref.last.get("m"))
            most_s = max(most_s, ref.last.get("s", 0))
            ells += int(ref.last.get("ell", 0) > 0)
            n = a.shape[0]
            got = matrix(value(c["out"][0]))
            E = mpmath.expm(mp(a))
            size = norm1(E, n)
            if size > 2.0 ** 1023 or size < 2.0 ** -1022:
                continue
            count += 1
            if not np.all(np.isfinite(got)):
                if a.tolist() in KNOWN_EXPM:
                    known += 1
                    count -= 1
                else:
                    bad.append(f"expm({a.tolist()}) = {got.tolist()}, and the exact e^A is finite")
                continue
            rel = norm1(mp(got) - E, n) / size
            if rel <= 16 * n * U * max(1, float(norm1(mp(a), n))):
                continue
            kappa = condition(a)
            by_kappa += 1
            if not rel <= 16 * n * U * max(1, kappa):
                bad.append(f"expm({a.tolist()}): relative error {float(rel):.3g}, kappa {float(kappa):.3g}")
        if not {3, 5, 7, 9, 13} <= seen or most_s < 5 or not ells:
            bad.append(f"degrees {sorted(m for m in seen if m)}, largest s {most_s}, ell used {ells} times")
        if known != len(KNOWN_EXPM):
            bad.append(f"{known} of the {len(KNOWN_EXPM)} matrices of KNOWN_EXPM are in the battery and still give NaN: take the others off the list")
        report(self, "expm", bad, count, f", {by_kappa} within the bound from the condition number, {known} known to give NaN where e^A is finite, {nonfinite} with a NaN or an Inf in A all NaN")

    def test_expm_triangular(self):
        """expm of a triangular A. Its diagonal is e^a within 2 ULP, and the first diagonal beside it is
        t (e^b - e^a) / (b - a), or t e^a when a = b, within 8 ULP (4 and 16 for complex values, against the size of
        the value). The squarings lost both when a value off the diagonal was huge, and the bound of test_expm, which
        grows with ||A||, could not see it. Nothing appears on the side of the diagonal that holds zeros. Then the two
        matrices that gave NaN where e^A is finite, against their exact e^A."""
        mpmath.mp.dps = 80
        eps = mpmath.mpf(2) ** -52
        number = lambda z: mpmath.mpmathify(complex(z)) if np.iscomplexobj(z) else mpmath.mpf(float(z))  # noqa: E731

        def off(g, e, ulps, room=0):
            size = max(abs(e), room)
            if size > mpmath.mpf(2) ** 1023:
                return None if not np.isfinite(g) else f"{g}, and the exact value is past the largest double"
            if size < mpmath.mpf(2) ** -1022:
                return None
            return None if abs(number(g) - e) <= ulps * eps * size else f"{g}, exact {complex(e) if np.iscomplexobj(g) else float(e)}"

        bad, count, huge, seen = [], 0, 0, {}
        for c in CASES:
            if c["fn"] != "expm" or not GOOD(c):
                continue
            a = ref.prepare(args_of(c)[0])[1]
            n = a.shape[0]
            if not np.all(np.isfinite(a)):
                continue
            if a.size:
                seen[repr(a.tolist())] = matrix(value(c["out"][0]))
            up, lo = not np.any(np.tril(a, -1)), not np.any(np.triu(a, 1))
            if n < 2 or up == lo:
                continue
            got = matrix(value(c["out"][0]))
            t, g = (a, got) if up else (a.T, got.T)
            count += 1
            huge += bool(np.abs(a).max() > 1e60)
            cx = np.iscomplexobj(a)
            why = "values on the side of the zeros" if np.any(np.tril(g, -1)) else None
            for i in range(n):
                why = why or off(g[i, i], mpmath.exp(number(t[i, i])), 4 if cx else 2)
            for i in range(n - 1):
                p, q, x = number(t[i, i]), number(t[i + 1, i + 1]), number(t[i, i + 1])
                e = x * (mpmath.exp(p) if p == q else (mpmath.exp(q) - mpmath.exp(p)) / (q - p))
                # Two complex exponentials can cancel in the difference (b - a near a multiple of 2 pi i): then the
                # size that counts is that of one of them over |b - a|.
                room = abs(x) * max(abs(mpmath.exp(p)), abs(mpmath.exp(q))) / abs(q - p) if cx and p != q else 0
                why = why or off(g[i, i + 1], e, 16 if cx else 8, room)
            if why:
                bad.append(f"expm({a.tolist()}): {why}")
        self.assertGreater(huge, 50, "the battery must have triangular matrices with huge values")
        # A rotation whose values are 1e600 apart: the products overflowed and gave NaN. Balanced, it is a plain one.
        c1, s1 = math.cos(1.0), math.sin(1.0)
        a, want = [[0.0, 1e300], [-1e-300, 0.0]], [[c1, 1e300 * s1], [-1e-300 * s1, c1]]
        got = seen.get(repr(a))
        count += 1
        if got is None or not np.allclose(got, np.array(want), rtol=1e-13, atol=0):
            bad.append(f"expm({a}) = {None if got is None else got.tolist()}, exact {want}")
        report(self, "expm of triangular matrices", bad, count, f", {huge} with a value past 1e60")

    def test_expm_overflow(self):
        """expm of an A whose powers, or the sums of its 1-norm, overflow. e^A is known for each one: the eigenvalues are 0
        or far below -745 (e^A is a projector or 0), or far above 709 (Inf)."""
        inf, half = math.inf, 0.5
        known = [
            ([[-1e308, -1e308], [-1e308, -1e308]], [[half, -half], [-half, half]]),
            ([[-1e308, 1e308], [1e308, -1e308]], [[half, half], [half, half]]),
            ([[-1e308, 1e308, 0], [1e308, -1e308, 0], [0, 0, -5]], [[half, half, 0], [half, half, 0], [0, 0, math.exp(-5)]]),
            ([[1e308, 1e308], [1e308, 1e308]], [[inf, inf], [inf, inf]]),
            ([[1e300, 1e300], [1e300, -3e300]], [[inf, inf], [inf, inf]]),
            ([[-1e200, 1], [0, -1e200]], [[0, 0], [0, 0]]),
            ([[-1e60, 1e60], [0, -2e60]], [[0, 0], [0, 0]]),
            ([[-3e307, 1e307], [2e307, -4e307]], [[0, 0], [0, 0]]),
            ([[-2e200, 1e200, 0], [1e200, -2e200, 1e200], [0, 1e200, -2e200]], [[0, 0, 0], [0, 0, 0], [0, 0, 0]]),
        ]
        cases = {}
        for c in CASES:
            if c["fn"] == "expm" and GOOD(c):
                a = ref.prepare(args_of(c)[0])[1]
                if a.size and not np.iscomplexobj(a):
                    cases[repr(a.tolist())] = matrix(value(c["out"][0]))
        bad = []
        for a, want in known:
            got = cases.get(repr(np.array(a, dtype=float).tolist()))
            if got is None:
                bad.append(f"expm({a}) is not in the battery")
                continue
            want = np.array(want, dtype=float)
            fine = got.shape == want.shape and not np.iscomplexobj(got) and all(
                (g == w) if w == 0 or math.isinf(w) else abs(g - w) <= 4 * 2.0 ** -52 * abs(w)
                for g, w in zip(got.reshape(-1), want.reshape(-1)))
            if not fine:
                bad.append(f"expm({a}) = {got.tolist()}, known {want.tolist()}")
        report(self, "expm past the largest double", bad, len(known))

    def power_cases(self):
        """The mpower cases with a finite result: (A or s, p or A, the result), matrices as 2-D arrays."""
        for c in CASES:
            if c["fn"] == "mpower" and GOOD(c):
                a, b = args_of(c)
                got = matrix(value(c["out"][0]))
                if got.size and np.all(np.isfinite(got)):
                    yield a, b, got

    def test_mpower_whole(self):
        """A^p of a whole p: each value within (p - 1) u |A|^p of the exact power, in fractions. Each product by Dot2
        adds one rounding, and |A|^p bounds what it grows to. A^-p: A^p times it is I, within the same kind of bound."""
        bad, count, inverses = [], 0, 0
        for a, b, got in self.power_cases():
            if np.size(b) != 1 or np.size(a) == 1 or not np.all(np.isfinite(a)):
                continue
            p = complex(np.asarray(b).reshape(-1)[0])
            if p.imag or not p.real.is_integer() or abs(p.real) > 100 or not np.any(got):
                continue
            k, n = abs(int(p.real)), a.shape[0]
            A = fractions(a)
            exact, size = identity(n), [[Fraction(int(i == j)) for j in range(n)] for i in range(n)]
            absolute = [[abs(x) + abs(y) for x, y in r] for r in A]
            for _ in range(k):
                exact = fmul(exact, A)
                size = [[sum(size[i][t] * absolute[t][j] for t in range(n)) for j in range(n)] for i in range(n)]
            G = fractions(got)
            if p.real >= 0:
                count += 1
                grow = Fraction(max(k - 1, 0)) * Fraction(U) * (1 + Fraction(1, 2 ** 20)) * (2 if np.iscomplexobj(a) else 1)
                if any(max(abs(x - y) for x, y in zip(G[i][j], exact[i][j])) > grow * size[i][j] + Fraction(5, 10 ** 324)
                       for i in range(n) for j in range(n)):
                    bad.append(f"{a.tolist()}^{k}: {got.tolist()}")
                continue
            kappa = np.linalg.cond(a)
            if kappa * k > 1e6:
                continue
            inverses += 1
            exact_inv = mpmath.inverse(mp(a) ** k)
            err = mpmath.mnorm(mp(got) - exact_inv, "f") / mpmath.mnorm(exact_inv, "f")
            # The relative error of inv(A) is at most c n eps kappa, and its power multiplies it by k ||A^-1||^k / ||A^-k||.
            spread = mpmath.mnorm(mpmath.inverse(mp(a)), "f") ** k / mpmath.mnorm(exact_inv, "f")
            if not err <= 16 * n * EPS * k * kappa * spread:
                bad.append(f"{a.tolist()}^-{k}: relative error {float(err):.3g}, kappa {kappa:.3g}")
        report(self, "A^p, p whole", bad, count + inverses, f", {inverses} with p < 0")

    def test_mpower_functions(self):
        """A^p of other p and s^A: near the exact value, from mpmath's eigenvalues at 60 digits. The bound comes from
        the condition of the eigenvectors and the slope of the function between eigenvalues."""
        mpmath.mp.dps = 60
        bad, count, left = [], 0, 0
        for a, b, got in self.power_cases():
            up = np.size(b) == 1
            x, s = (a, b) if up else (b, a)
            s = complex(np.asarray(s).reshape(-1)[0])
            if up and s.imag == 0 and s.real.is_integer() or not s:
                continue
            n = x.shape[0]
            z = mpmath.mpc(s)
            E, V = mpmath.eig(mp(x))
            norm = mpmath.mnorm(mp(x), "f")
            if any(abs(E[i] - E[j]) <= 1e-9 * norm for i in range(n) for j in range(i)) or any(abs(e) <= 1e-9 * norm for e in E):
                left += 1          # a repeated or zero eigenvalue: no bound of this kind
                continue
            # An eigenvalue on the negative axis is on the cut of the power: rounding decides the side unless it is real.
            if up and any(mpmath.re(e) < 0 and 0 < abs(mpmath.im(e)) < 1e-9 * norm for e in E):
                left += 1
                continue
            E = [mpmath.mpc(mpmath.re(e), 0) if abs(mpmath.im(e)) < 1e-40 * norm else e for e in E]
            f = (lambda t: mpmath.exp(z * mpmath.log(t))) if up else (lambda t: mpmath.exp(t * mpmath.log(z)))
            slope = (lambda t: abs(z * f(t) / t)) if up else (lambda t: abs(mpmath.log(z) * f(t)))
            W = mpmath.inverse(V)
            kv = mpmath.mnorm(V, "f") * mpmath.mnorm(W, "f")
            F = [f(e) for e in E]
            steep = max([slope(e) for e in E] + [abs((F[i] - F[j]) / (E[i] - E[j])) for i in range(n) for j in range(i)])
            exact = V * mpmath.diag(F) * W
            err = mpmath.mnorm(mp(got) - exact, "f")
            bound = 16 * n * EPS * kv * kv * (steep * norm + max(abs(t) for t in F))
            count += 1
            if not err <= bound:
                bad.append(f"{np.asarray(a).tolist()}^{np.asarray(b).tolist()}: error {float(err):.3g}, bound {float(bound):.3g}")
        report(self, "A^p and s^A", bad, count, f", {left} left out with a zero or repeated eigenvalue, or one next to the cut")

    def test_mpower_defective(self):
        """A^p with p not whole and eigenvectors that are nearly dependent (cond(V, 1) above 1000), or with too few of
        them. Near the exact value: A at 400 digits with its diagonal moved by 1e-50, which gives it n eigenvectors.
        The bound is the change of the exact power when A changes by a few roundings. With a 0 among the eigenvalues
        there is no such value: for p = j / k the power to the k is A^j."""
        bad, count, roots, none, left = [], 0, 0, 0, 0
        rng = np.random.default_rng(68)

        def exact(x, z, dirt=None):
            n = x.shape[0]
            M = mp(x)
            size = min(abs(M[i, i]) for i in range(n)) if triangular else mpmath.mnorm(M, "f")
            for i in range(n):
                M[i, i] += size * mpmath.mpf(10) ** -50 * (i + 1)
                for j in range(n):
                    M[i, j] += 0 if dirt is None else size * mpmath.mpf(10) ** -30 * dirt[i, j]
            E, V = mpmath.eig(M)
            E = [mpmath.mpc(mpmath.re(e), 0) if abs(mpmath.im(e)) < size * mpmath.mpf(10) ** -200 else e for e in E]
            return V * mpmath.diag([mpmath.exp(z * mpmath.log(e)) for e in E]) * mpmath.inverse(V), E, size

        for c in CASES:
            if c["fn"] != "mpower" or not GOOD(c):
                continue
            x, s = args_of(c)
            s = complex(np.asarray(s).reshape(-1)[0]) if np.size(s) == 1 else None
            if s is None or s.imag == 0 and s.real.is_integer() or np.size(x) == 1 or not np.all(np.isfinite(x)) or np.array_equal(x, x.conj().T):
                continue
            with np.errstate(all="ignore"):
                if not ref.via_eig(ref.as2d(x), lambda z: z, ref.VDEPEND) is None:
                    continue
            got, n = matrix(value(c["out"][0])), x.shape[0]
            triangular = not np.any(np.tril(x, -1))
            zero = triangular and not np.all(np.diag(x))
            if zero and not np.all(np.isfinite(got)):
                # The slopes that a power needs at the eigenvalue 0 are not finite: no value at all.
                none += 1
                if s.real > n or not np.all(np.isnan(got.real)):
                    bad.append(f"{x.tolist()}^{s}: {got.tolist()}")
                continue
            if zero:
                q = Fraction(s.real).limit_denominator(3)
                if s.imag or abs(float(q) - s.real) > 1e-15 or q.numerator < 0:
                    left += 1
                    continue
                roots += 1
                mpmath.mp.dps = 60
                G, want = mp(got) ** q.denominator, mp(x) ** q.numerator
                top = mpmath.mnorm(mp(got), "f") ** q.denominator
                if not mpmath.mnorm(G - want, "f") <= 64 * n * EPS * top:
                    bad.append(f"{x.tolist()}^{s}: its power {q.denominator} is off by {float(mpmath.mnorm(G - want, 'f') / top):.3g}")
                continue
            spread = np.max(np.abs(x)) / np.min(np.abs(np.diag(x))) if triangular else 1
            mpmath.mp.dps = 400 + int(n * np.log10(spread))
            z = mpmath.mpc(s)
            want, E, _ = exact(x, z)
            size = max(abs(e) for e in E)
            if not triangular and any(mpmath.re(e) < 0 and abs(mpmath.im(e)) < 1e-6 * size for e in E):
                left += 1          # on the cut of the power: rounding decides the side
                continue
            norm = mpmath.mnorm(want, "f")
            if norm > 1e300:
                left += 1          # past the largest double
                continue
            shift = 0
            for _ in range(2):
                dirt = rng.normal(size=(n, n))
                dirt = (np.triu(dirt) if triangular else dirt) / np.linalg.norm(dirt)
                near, _, unit = exact(x, z, dirt)
                shift = max(shift, mpmath.mnorm(near - want, "f") * mpmath.mpf(10) ** 30 * mpmath.mnorm(mp(x), "f") / unit)
            count += 1
            err = mpmath.mnorm(mp(got) - want, "f")
            if not err <= 64 * n * EPS * (shift + norm) + mpmath.mpf(2) ** -1000:
                bad.append(f"{x.tolist()}^{s}: relative error {float(err / norm):.3g}, change by a rounding {float(shift * EPS / norm):.3g}")
        self.assertGreater(min(count, roots, none), 0)
        report(self, "A^p with dependent eigenvectors", bad, count + roots, f", {roots} by the root with a zero eigenvalue, {none} with no power, {left} left out")

    def factor_cases(self, name):
        for c in CASES:
            if c["fn"] == name and GOOD(c):
                a = ref.prepare(args_of(c)[0])[1]
                if a.size and np.all(np.isfinite(a)):
                    yield c, a, [matrix(value(x)) if np.ndim(value(x)) == 2 or i < 2 else value(x) for i, x in enumerate(c["out"])]

    def siblings(self, name, outputs):
        """The cases of name with this many outputs, by the matrix they were given."""
        found = {}
        for c in CASES:
            if c["fn"] == name and GOOD(c) and len(c["out"]) == outputs:
                found.setdefault(json.dumps(c["in"]["args"][0], sort_keys=True), c)
        return found

    def test_lu(self):
        """L * U = P * A: each value within k eps |L| |U|, in fractions. L is unit lower, with no value above 1 (above
        sqrt(2) in a complex one, whose pivot has the largest |re| + |im|), and P is a permutation. Y = lu(A) and
        [L, U] = lu(A) must be the bits of the three outputs for the same A: Y is U with L below the diagonal, and the
        L of two outputs is P' L."""
        bad, count, tied = [], 0, 0
        three = self.siblings("lu", 3)
        for c, a, out in self.factor_cases("lu"):
            top = np.max(np.abs(a))
            if not (top == 0 or 1e-140 < top < 1e140):
                continue
            count += 1
            m, n = a.shape
            if len(out) < 3:
                s = three.get(json.dumps(c["in"]["args"][0], sort_keys=True))
                if s is None:
                    bad.append(f"lu({a.tolist()}) with {len(out)} outputs: no case with three outputs for this matrix")
                    continue
                L3, U3, P3 = (matrix(value(x)) for x in s["out"])
                order = P3.reshape(-1).astype(int) - 1 if "vector" in args_of(s)[1:] else np.argmax(P3, axis=1)
                tied += 1
                if len(out) == 1:
                    want = np.array([[U3[i, j] if i <= j else L3[i, j] for j in range(n)] for i in range(m)]).reshape(m, n)
                    if not same_bits(out[0], want, np.iscomplexobj(L3) and np.iscomplexobj(U3)):
                        bad.append(f"Y = lu({a.tolist()}) = {out[0].tolist()}, and U with L below the diagonal is {want.tolist()}")
                    continue
                back = np.empty_like(L3)
                back[order] = L3
                if not same_bits(out[0], back) or not same_bits(out[1], U3):
                    bad.append(f"[L, U] = lu({a.tolist()}): not the P' L and the U of three outputs")
            L, W = out[0], out[1]
            k = min(a.shape)
            pa = a
            if len(out) == 3:
                P = matrix(out[2])
                if "vector" in args_of(c)[1:]:
                    if sorted(P.reshape(-1).tolist()) != list(range(1, m + 1)):
                        bad.append(f"lu({a.tolist()}): p = {P.tolist()} is not a permutation of 1 to {m}")
                        continue
                    pa = a[P.reshape(-1).astype(int) - 1]
                else:
                    if P.shape != (m, m) or np.any((P != 0) & (P != 1)) or np.any(P.sum(axis=0) != 1) or np.any(P.sum(axis=1) != 1):
                        bad.append(f"lu({a.tolist()}): P = {P.tolist()} is not a permutation matrix")
                        continue
                    pa = P @ a
                if np.any(np.triu(L, 1)) or np.any(np.diag(L) != 1):
                    bad.append(f"lu({a.tolist()}): L is not unit lower")
            if np.any(np.tril(W, -1)) or np.max(np.abs(L)) > (1.4142136 if np.iscomplexobj(a) else 1):
                bad.append(f"lu({a.tolist()}): shape of L or U")
            LU, size, X = fmul(fractions(L), fractions(W)), np.abs(L) @ np.abs(W), fractions(pa)
            err = np.array([[max(float(abs(p - q)) for p, q in zip(LU[i][j], X[i][j])) for j in range(a.shape[1])] for i in range(a.shape[0])])
            if not np.all(err <= 4 * k * EPS * size + 1e-300):
                bad.append(f"lu({a.tolist()}): error {err.max():.3g}")
        report(self, "lu", bad, count, f", {tied} with one or two outputs tied to the three of the same matrix")

    def test_qr(self):
        """Q * R = A and Q' * Q = I within 8 m n eps, and R has the signs of numpy.linalg.qr (LAPACK)."""
        bad, count, signs, tied = [], 0, 0, 0
        two = self.siblings("qr", 2)
        for c, a, out in self.factor_cases("qr"):
            m, n = a.shape
            top = np.max(np.abs(a))
            if not (top == 0 or 1e-140 < top < 1e140):
                continue
            count += 1
            if len(out) < 2:
                # R = qr(A): the bits of the R of [Q, R] = qr(A) for the same A, whose first rows are the same with econ.
                s = two.get(json.dumps(c["in"]["args"][0], sort_keys=True))
                if s is None:
                    bad.append(f"R = qr({a.tolist()}): no case with two outputs for this matrix")
                    continue
                R2, R1, rows = matrix(value(s["out"][1])), out[0], min(m, n)
                tied += 1
                if R1.shape != (m, n) or not same_bits(R1[:rows], R2[:rows]) or np.any(R1[rows:]):
                    bad.append(f"R = qr({a.tolist()}) = {R1.tolist()}, and the R of two outputs is {R2.tolist()}")
                continue
            Q, R = out
            econ = len(args_of(c)) > 1
            if np.any(np.tril(R, -1)) or Q.shape != (m, min(m, n) if econ else m) or R.shape != (Q.shape[1], n):
                bad.append(f"qr({a.tolist()}): shapes {Q.shape} and {R.shape}")
                continue
            bound = 8 * m * n * EPS
            size = mpmath.mnorm(mp(a), "f")
            if not mpmath.mnorm(mp(Q) * mp(R) - mp(a), "f") <= bound * size:
                bad.append(f"qr({a.tolist()}): Q R is not A")
            if not mpmath.mnorm(mp(Q).H * mp(Q) - mpmath.eye(Q.shape[1]), "f") <= bound:
                bad.append(f"qr({a.tolist()}): Q' Q is not I")
            theirs = np.diag(np.linalg.qr(a)[1])
            mine = np.diag(R)[:len(theirs)]
            # The sign comes from the value that was on the diagonal, x: tau is 1 - x / R(k, k). When R(k, k) or x is at
            # the level of rounding, the sign says nothing, nor does any after it.
            m_, n_, cx, rows = ref.read(args_of(c)[0])
            hs = ref._reflectors(rows, m_, n_, cx)[1]
            sure = [h is None or abs((h[0][0] if cx else h[0]) - 1) > 1e-9 for h in hs]
            clear = np.minimum.accumulate((np.abs(theirs) > 1e-9 * float(size)) & np.array(sure))
            signs += int(np.sum(clear))
            if not np.all(np.abs(mine - theirs)[clear] <= 1e-5 * float(size)):
                bad.append(f"qr({a.tolist()}): diagonal {mine}, LAPACK {theirs}")
        report(self, "qr", bad, count, f", {signs} diagonal values with LAPACK's sign, {tied} with one output tied to the two of the same matrix")

    def test_chol(self):
        """R' * R = A within (n + 1) eps |R'| |R|, and p where the first leading block is not positive definite."""
        bad, count, failed = [], 0, 0
        for c, a, out in self.factor_cases("chol"):
            if not (np.max(np.abs(a)) == 0 or 1e-140 < np.max(np.abs(a)) < 1e140):
                continue
            count += 1
            lower = "lower" in args_of(c)[1:]
            n = a.shape[0]
            half = np.tril(a) if lower else np.triu(a)
            full = half + (half.conj().T - np.diag(np.diag(half).conj()))
            R = out[0].conj().T if lower and out[0].size else out[0]
            p = int(np.asarray(value(c["out"][1])).reshape(-1)[0]) if len(out) > 1 else 0
            q = p - 1 if p else n
            # MATLAB: R is upper triangular with a real, positive diagonal, of order q = p - 1 when A is not positive
            # definite. Two rows of R changed give the same R' R, so the product alone does not say it.
            if R.shape != (q, q) and not (q == 0 and not R.size):
                bad.append(f"chol({a.tolist()}): R is {R.shape[0]} x {R.shape[1]}, and q is {q}")
                continue
            if np.any(np.tril(R, -1)) or np.any(np.diag(R).imag != 0) or not np.all(np.diag(R).real > 0):
                bad.append(f"chol({a.tolist()}): R is not upper triangular with a positive diagonal")
            if R.size:
                X, F, size = fmul(fractions(R.conj().T), fractions(R)), fractions(full), np.abs(R).T @ np.abs(R)
                if any(max(float(abs(s - t)) for s, t in zip(X[i][j], F[i][j])) > 2 * (n + 1) * EPS * size[i, j] for i in range(q) for j in range(q)):
                    bad.append(f"chol({a.tolist()}): R' R is not A")
            if p:
                # Not positive definite: the smallest exact eigenvalue of the block of size p is not clearly above 0.
                failed += 1
                block = full[:p, :p]
                if np.all(np.diag(block).imag == 0):
                    low = min(mpmath.re(t) for t in mpmath.eighe(mp(block), eigvals_only=True))
                    if low > 8 * n * EPS * mpmath.mnorm(mp(block), "f"):
                        bad.append(f"chol({a.tolist()}): p = {p}, but the smallest eigenvalue is {float(low):.3g}")
        report(self, "chol", bad, count, f", {failed} not positive definite")

    def test_cond(self):
        """cond: within 16 k eps cond of the exact value, relative, up to cond 1e12. Infinity for an exactly singular one.
        As MATLAB, NaN for a matrix with a NaN or an Inf, and for a matrix of zeros when p is not 2."""
        bad, count = [], 0
        for c in CASES:
            if c["fn"] != "cond" or not GOOD(c):
                continue
            args = args_of(c)
            a = ref.prepare(args[0])[1]
            if not a.size:
                continue
            if 0 < np.max(np.abs(a)) < 1e-300:
                continue          # the inverse overflows, in NumPy too
            got = float(value(c["out"][0]))
            kind = args[1] if len(args) > 1 else 2
            if not np.all(np.isfinite(a)) or (kind != 2 and not np.any(a)):
                count += 1
                if not math.isnan(got):
                    bad.append(f"cond({a.tolist()}, {kind}) = {got}, and MATLAB gives NaN")
                continue
            A = mp(a)
            if kind == 2:
                sv = exact_sv(a)
                exact = sv[0] / sv[-1] if sv[-1] > sv[0] * mpmath.mpf(10) ** -35 else mpmath.inf
            else:
                if mpmath.det(A) == 0:
                    exact = mpmath.inf
                else:
                    how = {"inf": mpmath.inf, "fro": "f"}.get(kind, None) if isinstance(kind, str) else mpmath.inf if kind == math.inf else 1
                    exact = mpmath.mnorm(A, how) * mpmath.mnorm(mpmath.inverse(A), how)
            count += 1
            k = max(a.shape)
            if exact * 16 * k * EPS >= 1:
                # Past the point where the bound below says anything. The smallest singular value comes out within
                # 16 k eps of the largest, so cond is at least 1 / (1 / exact + 16 k eps): 1 / (16 k eps) for an A
                # that is exactly singular. Infinity is right for any of these, NaN for none.
                low = 1 / (1 / exact + 16 * k * EPS)
                if not got >= low:
                    bad.append(f"cond({a.tolist()}, {kind}) = {got}, exact {float(exact):.3g}, at least {float(low):.3g}")
            elif not abs(got - exact) <= 16 * k * EPS * exact * exact:
                bad.append(f"cond({a.tolist()}, {kind}) = {got}, exact {float(exact):.17g}")
        report(self, "cond", bad, count)

    def test_null_orth(self):
        """null: orthonormal columns that A takes to 0, n - rank of them. orth: orthonormal columns, rank of them, that
        hold every column of A."""
        bad, count = [], 0
        for c in CASES:
            if c["fn"] not in ("null", "orth") or not GOOD(c):
                continue
            args = args_of(c)
            a = ref.prepare(args[0])[1]
            if not a.size:
                continue
            Z = matrix(value(c["out"][0]))
            if Z.shape[0] != (a.shape[1] if c["fn"] == "null" else a.shape[0]):
                Z = Z.reshape(-1, 1) if np.size(Z) else Z
            r = ref.rank(*args)
            count += 1
            want = a.shape[1] - r if c["fn"] == "null" else r
            if Z.shape[1] != want:
                bad.append(f"{c['fn']}({a.tolist()}): {Z.shape[1]} columns, expected {want}")
                continue
            if not want:
                continue
            k = max(a.shape)
            sv = exact_sv(a)
            Zm, A = mp(Z), mp(a)
            if not mpmath.mnorm(Zm.H * Zm - mpmath.eye(want), "f") <= 16 * k * k * EPS:
                bad.append(f"{c['fn']}({a.tolist()}): the columns are not orthonormal")
            # What the singular values left out allow, at most tol each, and rounding.
            rest = A * Zm if c["fn"] == "null" else A - Zm * (Zm.H * A)
            cut = mpmath.sqrt(sum(x * x for x in sv[r:]))
            if not mpmath.mnorm(rest, "f") <= cut + 16 * k * k * EPS * sv[0]:
                bad.append(f"{c['fn']}({a.tolist()}): {float(mpmath.mnorm(rest, 'f')):.3g} left")
        report(self, "null and orth", bad, count)


if __name__ == "__main__":
    unittest.main()
