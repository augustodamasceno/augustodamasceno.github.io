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

import math
import re
import unittest
from fractions import Fraction
from pathlib import Path

import mpmath
import numpy as np

import linalg_ref as ref
from common import load, report, value, vulps

CASES = load("linalg")
EPS = 2.0 ** -52
U = 2.0 ** -53
INEXACT_ULPS = 2
SOURCE = (Path(__file__).resolve().parent.parent / "src" / "linalg.js").read_text(encoding="utf-8")


def args_of(c):
    return [value(a) for a in c["in"]["args"]]


def expected(c):
    try:
        return [getattr(ref, c["fn"])(*args_of(c))]
    except ref.LinalgError as e:
        return e.code


GOOD = lambda c: isinstance(c["out"], list)  # noqa: E731


def matrix(v):
    return np.atleast_2d(np.asarray(v, dtype=np.complex128 if np.iscomplexobj(v) else np.float64))


def mp(x):
    cx = np.iscomplexobj(x)
    return mpmath.matrix([[mpmath.mpc(complex(z)) if cx else mpmath.mpf(float(z)) for z in r] for r in x])


def exact_sv(a):
    f = mpmath.svd_c if np.iscomplexobj(a) else mpmath.svd_r
    return sorted((mpmath.re(x) for x in f(mp(a), compute_uv=False)), reverse=True)


def tol_for(c, a, s1):
    args = args_of(c)
    if len(args) > 1:
        return ref.tol_of(args[1])
    return ref.default_tol(a.shape[0], a.shape[1], s1)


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
            if not GOOD(c) or len(got) != 1 or vulps(value(got[0]), want[0]) > limit:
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
            if any(abs(x - tol) <= 4 * k * EPS * sv[0] for x in sv):
                unclear += 1
                unclear_right += int(got == want)
                continue
            count += 1
            if got != want:
                bad.append(f"rank({a.tolist()}) = {got}, exact {want}")
        report(self, "rank", bad, count, f", {unclear} left out with a singular value within 4 k eps s1 of tol (the exact count in {unclear_right}); NumPy's matrix_rank "
               f"the same in {numpy_same} of {numpy_count}")

    def test_pinv(self):
        """pinv: near the exact pseudo-inverse of A cut to the same number of singular values."""
        bad, count = [], 0
        for c in CASES:
            if c["fn"] != "pinv" or not GOOD(c):
                continue
            a = ref.prepare(args_of(c)[0])[1]
            if not a.size:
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
            if err > bound:
                bad.append(f"pinv({a.tolist()}): error {float(err):.3g}, bound {float(bound):.3g}")
        report(self, "pinv", bad, count)

    def test_expm(self):
        """expm: within 16 n u max(1, ||A||_1) of the exact e^A, or 16 n u kappa for an A far from normal. Every degree
        m = 3, 5, 7, 9, 13 is taken, and s and ell grow."""
        bad, count, by_kappa, seen, most_s, ells = [], 0, 0, set(), 0, 0
        for c in CASES:
            if c["fn"] != "expm" or not GOOD(c):
                continue
            a = ref.prepare(args_of(c)[0])[1]
            if not a.size:
                continue
            ref.expm(args_of(c)[0])
            seen.add(ref.last.get("m"))
            most_s = max(most_s, ref.last.get("s", 0))
            ells += int(ref.last.get("ell", 0) > 0)
            n = a.shape[0]
            got = matrix(value(c["out"][0]))
            E = mpmath.expm(mp(a))
            size = norm1(E, n)
            if not np.all(np.isfinite(got)) or size > 2.0 ** 1023 or size < 2.0 ** -1022:
                continue
            count += 1
            rel = norm1(mp(got) - E, n) / size
            if rel <= 16 * n * U * max(1, float(norm1(mp(a), n))):
                continue
            kappa = condition(a)
            by_kappa += 1
            if rel > 16 * n * U * max(1, kappa):
                bad.append(f"expm({a.tolist()}): relative error {float(rel):.3g}, kappa {float(kappa):.3g}")
        if not {3, 5, 7, 9, 13} <= seen or most_s < 5 or not ells:
            bad.append(f"degrees {sorted(m for m in seen if m)}, largest s {most_s}, ell used {ells} times")
        report(self, "expm", bad, count, f", {by_kappa} within the bound from the condition number")


if __name__ == "__main__":
    unittest.main()
