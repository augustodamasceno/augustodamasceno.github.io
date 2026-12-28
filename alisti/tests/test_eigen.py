#!/usr/bin/env python3
"""
  Alisti Eigen Tests

  Copyright (c) 2026, Augusto Damasceno.
  All rights reserved.

  SPDX-License-Identifier: BSD-2-Clause
"""

__author__ = "Augusto Damasceno"
__version__ = "0.1"
__copyright__ = "Copyright (c) 2026, Augusto Damasceno."
__license__ = "BSD-2-Clause"

# Checks eigen.json, from eigen.test.js. eigen.js gives the bits of eigen_ref.py, which runs the same steps. Then:
# - eigenvalues of a symmetric matrix and singular values: within a few n eps ||A|| of the exact values (mpmath).
# - eigenvalues of any other matrix and roots: each one is an exact eigenvalue of a matrix within a few n eps ||A||
#   of A (the smallest singular value of A - lambda I, by mpmath). A value near a repeated eigenvalue can be far
#   from it, as with LAPACK, but not this backward error.
# - [V, D] = eig(A): A V = V D and V' V = I, within a few n eps.
# - Against NumPy (LAPACK): the same values within the same bounds, in any order. AUDIT.md lists the order.

import json
import math
import unittest

import mpmath
import numpy as np

import eigen_ref as ref
import oracle
from common import largest, load, report, value, vulps

CASES = load("eigen")
EPS = 2.0 ** -52


def expected(c):
    name, args, n = c["fn"], [value(a) for a in c["in"]["args"]], c["in"]["n"]
    try:
        if name == "eig":
            return ref.eig(args[0], n)
        if name == "roots":
            return [ref.roots(args[0])]
        if name == "svd":
            word = lambda v: oracle.text_of(v) if oracle.is_char(v) else v  # noqa: E731
            return ref.svd(args[0], n, *[word(a) for a in args[1:]])
        return [ref.norm2(args[0])]
    except ref.EigenError as e:
        return e.code


def tidy(x):
    x = np.asarray(x)
    return x.reshape(-1)[0] if x.size == 1 and x.dtype.kind != "c" else x


def matrix(c):
    v = value(c["in"]["args"][0])
    return np.atleast_2d(np.asarray(v, dtype=np.complex128 if np.iscomplexobj(v) else np.float64))


def mp(x):
    """A NumPy matrix as an mpmath matrix, complex values kept."""
    return mpmath.matrix([[mpmath.mpc(complex(z)) if np.iscomplexobj(x) else mpmath.mpf(float(z)) for z in r] for r in x])


def adjoint(m):
    """The conjugate transpose of an mpmath matrix."""
    return m.transpose_conj()


def outputs(c):
    return [np.atleast_2d(np.asarray(value(o))) for o in c["out"]]


def fro(a):
    """The Frobenius norm, without overflow."""
    parts = [t for z in a.reshape(-1) for t in ((z.real, z.imag) if np.iscomplexobj(a) else (z,))]
    return math.hypot(*(float(x) for x in parts)) if a.size else 0.0


def hermitian(a):
    return np.array_equal(a, a.conj().T)


def backward(a, lam):
    """The smallest singular value of A - lambda I, by mpmath: how far A is from a matrix with lambda exact."""
    n = a.shape[0]
    m = mpmath.matrix([[mpmath.mpc(complex(a[i, j])) - (lam if i == j else 0) for j in range(n)] for i in range(n)])
    return float(min(mpmath.svd_c(m, compute_uv=False)))


GOOD = lambda c: not (isinstance(c["out"], dict) and "error" in c["out"])  # noqa: E731


def numpy_values(name, a):
    """What NumPy gives for eig, svd, norm or roots of a."""
    if name == "eig":
        return np.linalg.eigvals(a)
    if name == "svd":
        return np.linalg.svd(a, compute_uv=False)
    if name == "norm":
        return np.array([np.linalg.norm(a, 2)])
    p = a.reshape(-1)
    want = np.roots(p)
    if not np.any(p):
        return want
    # NumPy puts the zero roots last; MATLAB and Alisti put them first.
    zeros = len(p) - 1 - max((i for i, x in enumerate(p) if x != 0), default=-1)
    zeros = max(zeros, 0)
    return np.concatenate([np.zeros(zeros), want[:len(want) - zeros]])


# The matrices of test_wide, as eigen.test.js has them.
WIDE = [
    [[1, 1e250], [1e-100, 1]],
    [[9.7e269, 3, 9e-22], [4, 2, 5], [1.6e20, -759, -6]],
    [[9.7e269, 3, 9e-22], [4, 2, 5], [1.6e20, -759j, -6]],
    [[1e300, 1, 0], [0, 2, 3], [0, 4, 5]],
    [[1e300, 1, 0], [0, 2, 3], [0, -4, 5]],
    [[2, 3, 0], [4, 5, 1], [0, 1, 1e300]],
    [[1, 2, 1e200], [3, 4, 1e-5], [1e-200, 7, 8]],
    [[1e-300, 1, 0], [0, 2, 3], [0, 4, 5]],
    [[1e-305, 2e-310], [3e-320, 4e-308]],
    [[1e300, 1, 0, 0], [1, 2, 3, 0], [0, 4, 5, 6], [0, 0, 7, 8j]],
    [[1, 1, 0], [0, 2e-200, 3e-200], [0, 4e-200, 5e-200]],
    [[1, 1, 0], [0, 2e-200, 3e-200], [0, -4e-200, 5e-200]],
    [[5, 1, 2, 0], [0, 1e300, 1, 0], [0, 0, 2, 3], [0, 0, -4, 5]],
]


def far(values, exact):
    """The largest distance from an exact eigenvalue to the nearest value not yet taken, over the size of that
    eigenvalue."""
    left, worst = list(values), mpmath.mpf(0)
    for t in exact:
        k = min(range(len(left)), key=lambda i: abs(left[i] - t))
        worst = max(worst, abs(left[k] - t) / abs(t) if t != 0 else abs(left[k]))
        left.pop(k)
    return worst


class Eigen(unittest.TestCase):
    # Other tests set their own precision when they load; these run at 40 digits.
    def setUp(self):
        self.dps = mpmath.mp.dps
        mpmath.mp.dps = 40

    def tearDown(self):
        mpmath.mp.dps = self.dps

    def test_bits(self):
        """Every case gives the bits of eigen_ref.py, or the same error."""
        bad = []
        for c in CASES:
            want = expected(c)
            got = c["out"]
            if isinstance(want, str):
                if not (isinstance(got, dict) and got.get("error") == want):
                    bad.append(f"{c['fn']}{c['in']}: {got}, expected error {want}")
                continue
            if not isinstance(got, list) or len(got) != len(want) or any(
                    vulps(value(g), tidy(w)) for g, w in zip(got, want)):
                bad.append(f"{c['fn']}{c['in']}: {got}, eigen_ref {want!r}")
        report(self, "bits", bad, len(CASES))

    def test_symmetric(self):
        """eig of a symmetric (or Hermitian) A: within 4 n eps ||A||_F of the exact eigenvalues, in ascending
        order."""
        bad, count = [], 0
        for c in CASES:
            if c["fn"] != "eig" or c["in"]["n"] != 1 or not GOOD(c):
                continue
            a = matrix(c)
            if not a.size or not np.all(np.isfinite(a)) or not hermitian(a):
                continue
            count += 1
            got = outputs(c)[0].reshape(-1)
            if np.iscomplexobj(a):
                exact = sorted(float(mpmath.re(x)) for x in mpmath.eighe(mp(a), eigvals_only=True))
            else:
                exact = sorted(float(x) for x in mpmath.eigsy(mpmath.matrix(a.tolist()), eigvals_only=True))
            err = largest(abs(g - e) for g, e in zip(got, exact))
            if not err <= 4 * a.shape[0] * EPS * fro(a) or len(got) != len(exact) or list(got) != sorted(got):
                bad.append(f"eig({a.tolist()}) = {got}, exact {exact}")
        report(self, "symmetric eig", bad, count)

    def test_not_finite(self):
        """eig and svd of an A with NaN or Inf: NaN for every value, as MATLAB."""
        bad, count = [], 0
        for c in CASES:
            if c["fn"] not in ("eig", "svd") or c["in"]["n"] != 1 or not GOOD(c):
                continue
            a = matrix(c)
            if np.all(np.isfinite(a)):
                continue
            count += 1
            got = outputs(c)[0]
            if got.shape != (min(a.shape), 1) or not np.all(np.isnan(got)):
                bad.append(f"{c['fn']}({a.tolist()}) = {got}")
        report(self, "eig and svd of NaN and Inf", bad, count)

    def test_general(self):
        """eig of any other A, and roots: each value is exact for a matrix within 8 n eps ||A||_F of A."""
        bad, count = [], 0
        for c in CASES:
            if c["fn"] not in ("eig", "roots") or c["in"]["n"] != 1 or not GOOD(c):
                continue
            if c["fn"] == "eig":
                a = matrix(c)
                if not a.size or not np.all(np.isfinite(a)) or hermitian(a):
                    continue
            else:
                p = [complex(x) for x in np.asarray(value(c["in"]["args"][0])).reshape(-1)]
                nz = [i for i, x in enumerate(p) if x != 0]
                if len(nz) < 2 or nz[-1] - nz[0] < 2:
                    continue
                p = p[nz[0]:nz[-1] + 1]
                k = len(p) - 1
                a = np.zeros((k, k), dtype=np.complex128)
                with np.errstate(all="ignore"):
                    a[0, :] = [-x / p[0] for x in p[1:]]
                for i in range(1, k):
                    a[i, i - 1] = 1.0
                if not np.all(np.isfinite(a)):
                    continue
            count += 1
            got = outputs(c)[0].reshape(-1)
            got = got[-a.shape[0]:] if c["fn"] == "roots" else got
            bound = 8 * a.shape[0] * EPS * fro(a)
            worst = largest(backward(a, mpmath.mpc(complex(x))) if np.isfinite(x) else math.nan for x in got)
            if not worst <= bound or len(got) != a.shape[0]:
                bad.append(f"{c['fn']}({a.tolist()}) = {got}: backward error {worst:.3g}, bound {bound:.3g}")
        report(self, "eig and roots, backward error", bad, count)

    columns = plain = 0

    def test_vectors(self):
        """[V, D] = eig(A) of a symmetric A: A V = V D and V' V = I within 4 n eps, D ascending. Of any other A: each
        column of V an eigenvector of unit length."""
        bad, count = [], 0
        # eig(A) with one output for the same A, which test_general and test_numpy check: the diagonal of D must be
        # those values. Without it, one right eigenpair written n times would pass.
        alone = {json.dumps(c["in"]["args"][0], sort_keys=True): c for c in CASES if c["fn"] == "eig" and c["in"]["n"] == 1 and GOOD(c)}
        for c in CASES:
            if c["fn"] != "eig" or c["in"]["n"] != 2 or not GOOD(c):
                continue
            a = matrix(c)
            if not a.size:
                continue
            count += 1
            v, d = outputs(c)
            n = a.shape[0]
            one = alone.get(json.dumps(c["in"]["args"][0], sort_keys=True))
            if one is None:
                bad.append(f"[V, D] = eig({a.tolist()}): no case with one output for this matrix")
                continue
            values = [complex(z) for z in outputs(one)[0].reshape(-1)]
            order = lambda zs: sorted(zs, key=lambda z: (z.real, z.imag))  # noqa: E731
            if order(values) != order([complex(z) for z in np.diag(d)]):
                bad.append(f"[V, D] = eig({a.tolist()}): the diagonal of D is {np.diag(d).tolist()}, and eig gives {values}")
                continue
            if not hermitian(a):
                # Any other A: each column a unit vector with its largest value real and positive. QR runs on the
                # balanced B = D^-1 A D (D from balance, powers of 2), and is backward stable there: y = D^-1 v has
                # |B y - lambda y| within 16 n eps ||B||_F |y|. When D spans many powers of 2, |A v - lambda v| can
                # be far larger than eps ||A||, as with LAPACK's dgeev: self.plain counts the columns within it.
                v, d = v.astype(np.complex128), d.astype(np.complex128)
                # A matrix far from 1 is first scaled by two powers of 2 (prescale), which is exact: B is of that one.
                if np.iscomplexobj(a):
                    hr, hi = [[float(z.real) for z in r] for r in a], [[float(z.imag) for z in r] for r in a]
                    first, unit = ref.prescale(hr + hi)
                    hr, hi = [[x * first * unit for x in r] for r in hr], [[x * first * unit for x in r] for r in hi]
                    scale = ref.cbalance(hr, hi)
                    h = np.array(hr) + 1j * np.array(hi)
                else:
                    first, unit = ref.prescale([[float(x) for x in r] for r in a])
                    hl = [[float(x) * first * unit for x in r] for r in a]
                    scale = ref.balance(hl)
                    h = np.array(hl)
                # B is D^-1 A D with no rounding (powers of 2). Only a value that the first scale, or B itself, takes
                # below the smallest normal double may lose bits: half of 2^-1074 then, times what D makes of it.
                for i in range(n):
                    for j in range(n):
                        before = mpmath.mpmathify(complex(a[i, j])) * first * unit
                        exact = before * scale[j] / scale[i]
                        slack = 0 if min(abs(before), abs(exact)) >= 2.0 ** -1022 or before == 0 else 2.0 ** -1074 * max(1.0, scale[j] / scale[i])
                        if not abs(mpmath.mpmathify(complex(h[i, j])) - exact) <= slack:
                            bad.append(f"[V, D] = eig({a.tolist()}): the balanced matrix is not D^-1 A D at ({i}, {j})")
                B = mp(h)
                why = []
                for j in range(n):
                    col = mpmath.matrix([mpmath.mpc(complex(z)) for z in v[:, j]])
                    y = mpmath.matrix([col[i] / scale[i] for i in range(n)])
                    lam = mpmath.mpc(complex(d[j, j]))
                    res = mpmath.norm(B * y - lam * first * unit * y)
                    size = mpmath.norm(col)
                    big = int(np.argmax(np.abs(v[:, j])))
                    self.columns += 1
                    self.plain += int(mpmath.norm(mp(a) * col - lam * col) <= 16 * n * EPS * fro(a))
                    if not res <= 16 * n * EPS * fro(h) * mpmath.norm(y) or not abs(size - 1) <= 4 * n * EPS:
                        why.append(f"column {j}: balanced residual {float(res):.3g}, norm {float(size)!r}")
                    # Two values of the same size but for rounding: either may be the one made real.
                    tops = [z for z in v[:, j] if abs(z) >= abs(v[big, j]) * (1 - 4 * EPS)]
                    if not any(z.imag == 0 and z.real > 0 for z in tops):
                        why.append(f"column {j}: largest value {v[big, j]}")
                if np.any(d - np.diag(np.diag(d))):
                    why.append("D is not diagonal")
                if why:
                    bad.append(f"[V, D] = eig({a.tolist()}): {'; '.join(why)}")
                continue
            res = mpmath.mnorm(mp(a) * mp(v) - mp(v) * mp(d), "f")
            orth = mpmath.mnorm(adjoint(mp(v)) * mp(v) - mpmath.eye(n), "f")
            if not res <= 4 * n * EPS * fro(a) or not orth <= 4 * n * EPS or np.iscomplexobj(d) or list(np.diag(d)) != sorted(np.diag(d)):
                bad.append(f"[V, D] = eig({a.tolist()}): residual {float(res):.3g}, orthogonality {float(orth):.3g}")
        report(self, "eig vectors", bad, count, f", {self.plain} of {self.columns} columns of a matrix that is not "
               "symmetric within 16 n eps ||A||_F without balancing")

    def test_singular(self):
        """svd and norm: within 2 n eps ||A||_2 of the exact singular values, largest first."""
        bad, count = [], 0
        for c in CASES:
            if c["fn"] not in ("svd", "norm") or c["in"]["n"] != 1 or not GOOD(c):
                continue
            a = matrix(c)
            if not a.size or not np.all(np.isfinite(a)):
                continue
            count += 1
            f = mpmath.svd_c if np.iscomplexobj(a) else mpmath.svd_r
            exact = sorted((float(mpmath.re(x)) for x in f(mp(a), compute_uv=False)), reverse=True)
            got = outputs(c)[0].reshape(-1)
            if c["fn"] == "norm":
                exact = exact[:1]
            err = largest(abs(g - e) for g, e in zip(got, exact))
            if not err <= 2 * max(a.shape) * EPS * exact[0] or len(got) != len(exact):
                bad.append(f"{c['fn']}({a.tolist()}) = {got}, exact {exact}")
        report(self, "svd and norm", bad, count)

    def test_svd_vectors(self):
        """[U, S, V] = svd(A): U' U = I and V' V = I within 8 k eps, A = U S V' within 8 k (eps ||A||_F + 2^-1074) (k the
        larger size), S's diagonal the bits of svd(A), and MATLAB's shapes: m × m, m × n, n × n; with econ, k = min(m, n)
        columns. Each column of V (of U when A is wide) has its largest value positive."""
        bad, count = [], 0
        for c in CASES:
            if c["fn"] != "svd" or c["in"]["n"] != 3 or not GOOD(c):
                continue
            a = matrix(c)
            if not np.size(value(c["in"]["args"][0])):
                continue
            m, n = a.shape
            opt = [oracle.text_of(x) if oracle.is_char(x) else x for x in map(value, c["in"]["args"][1:])]
            econ = bool(opt) and (opt[0] == "econ" or m > n)
            u, s_, v = outputs(c)
            k = min(m, n)
            shapes = ((m, k), (k, k), (n, k)) if econ else ((m, m), (m, n), (n, n))
            why = []
            if (u.shape, s_.shape, v.shape) != shapes:
                why.append(f"shapes {u.shape} {s_.shape} {v.shape}, MATLAB {shapes}")
            else:
                big = max(m, n)
                eu = mpmath.mnorm(adjoint(mp(u)) * mp(u) - mpmath.eye(u.shape[1]), "f")
                ev = mpmath.mnorm(adjoint(mp(v)) * mp(v) - mpmath.eye(v.shape[1]), "f")
                ea = mpmath.mnorm(mp(u) * mp(s_) * adjoint(mp(v)) - mp(a), "f")
                # Subnormal values round to multiples of 2^-1074, whatever eps ||A|| is.
                if not eu <= 8 * big * EPS or not ev <= 8 * big * EPS or not ea <= 8 * big * (EPS * fro(a) + 2.0 ** -1074):
                    why.append(f"U'U - I {float(eu):.3g}, V'V - I {float(ev):.3g}, A - USV' {float(ea):.3g}")
                sv = ref.csingular(*ref.crows_of(a)) if np.iscomplexobj(a) else ref.singular([[float(x) for x in r] for r in a])
                if list(np.diag(s_)) != sv:
                    why.append(f"diagonal {np.diag(s_)}")
                off = s_.copy()
                off[np.diag_indices(min(s_.shape))] = 0
                if np.any(off):
                    why.append("S is not diagonal")
                signed = u if m < n else v
                for j in range(signed.shape[1]):
                    col = signed[:, j]
                    top = col[int(np.argmax(np.abs(col)))]
                    if np.imag(top) != 0 or np.real(top) <= 0:
                        why.append(f"column {j} of {'U' if m < n else 'V'}")
            count += 1
            if why:
                bad.append(f"svd({a.tolist()}, {opt}): {'; '.join(why)}")
        report(self, "svd vectors", bad, count)

    def test_numpy(self):
        """The same values as NumPy (LAPACK) within the bounds above, in any order, for matrices whose eigenvalues are
        apart (NumPy's own values move by more where they are not). Counts the cases in NumPy's order."""
        bad, count, same_order = [], 0, 0
        for c in CASES:
            if not GOOD(c) or c["in"]["n"] != 1:
                continue
            a = matrix(c)
            if not a.size or not np.all(np.isfinite(a)):
                continue
            got = outputs(c)[0].reshape(-1)
            try:
                with np.errstate(all="ignore"):
                    want = numpy_values(c["fn"], a)
            except np.linalg.LinAlgError:
                # NumPy's companion matrix overflowed (a tiny leading coefficient); MATLAB's roots drops it.
                continue
            if not np.all(np.isfinite(want)):
                continue
            if len(got) != len(want):
                bad.append(f"{c['fn']}({a.tolist()}): {len(got)} values, NumPy {len(want)}")
                continue
            if not len(want):
                continue
            with np.errstate(all="ignore"):
                gap = min((abs(x - y) for i, x in enumerate(want) for y in want[i + 1:]), default=math.inf)
            scale = fro(a) if c["fn"] != "roots" else max(1.0, float(np.max(np.abs(want))))
            if not math.isfinite(scale) or gap < 1e-6 * scale:
                continue
            count += 1
            unit = scale or 1.0
            key = lambda z: (round(z.real / unit, 6), round(z.imag / unit, 6))  # noqa: E731
            diff = largest(abs(x - y) for x, y in zip(sorted(got.astype(complex), key=key), sorted(want.astype(complex), key=key)))
            if not diff <= 1e-9 * scale:
                bad.append(f"{c['fn']}({a.tolist()}) = {got}, NumPy {want}")
            same_order += bool(np.max(np.abs(got - want)) <= 1e-9 * scale)
        report(self, "against NumPy", bad, count, f", {same_order} in NumPy's order")

    def test_wide(self):
        """Matrices whose values differ much in size: each eigenvalue within 64 eps of the exact one, measured against
        its own size and not against ||A||, where the other tests would accept anything. The exact values are
        mpmath's at 800 digits, which must agree with the ones at 400. NumPy's own distance goes in the report."""
        bad, count, worst, numpy_worst = [], 0, 0.0, 0.0
        for c in CASES:
            if c["fn"] != "eig" or c["in"]["n"] != 1 or not GOOD(c):
                continue
            a = matrix(c)
            if not any(np.array_equal(a, np.array(w)) for w in WIDE):
                continue
            count += 1
            exact = []
            for digits in (400, 800):
                mpmath.mp.dps = digits
                exact.append(list(mpmath.eig(mp(a), left=False, right=False)))
            if far(exact[0], exact[1]) > mpmath.mpf(10) ** -100:
                bad.append(f"eig({a.tolist()}): the exact values at 400 and at 800 digits differ")
                continue
            got = far([mpmath.mpc(complex(z)) for z in outputs(c)[0].reshape(-1)], exact[1])
            with np.errstate(all="ignore"):
                numpy_worst = max(numpy_worst, float(far([mpmath.mpc(complex(z)) for z in np.linalg.eigvals(a)], exact[1])))
            worst = max(worst, float(got))
            if not got <= 64 * EPS:
                bad.append(f"eig({a.tolist()}) = {outputs(c)[0].reshape(-1)}: {float(got) / EPS:.3g} eps from the exact values")
        if count != len(WIDE):
            bad.append(f"{count} cases for the {len(WIDE)} matrices of WIDE")
        report(self, "wide values against the exact eigenvalues", bad, count,
               f", at most {worst / EPS:.2f} eps, NumPy at most {numpy_worst / EPS:.3g} eps")


if __name__ == "__main__":
    unittest.main()
