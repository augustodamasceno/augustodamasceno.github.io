#!/usr/bin/env python3
"""
  Alisti Schur Form Tests

  Copyright (c) 2026, Augusto Damasceno.
  All rights reserved.

  SPDX-License-Identifier: BSD-2-Clause
"""

__author__ = "Augusto Damasceno"
__version__ = "0.1"
__copyright__ = "Copyright (c) 2026, Augusto Damasceno."
__license__ = "BSD-2-Clause"

# Checks schur.json, from schur.test.js. schur.js gives the bits of schur_ref.py, which runs the same steps. Then:
# - [P, H] = hess(A) and [U, T] = schur(A): P H P' = A and P' P = I within a few n eps, and H and T have their form.
# - sqrtm and logm: within a few n eps of the exact matrix, times how much that matrix moves when A does. The exact
#   matrix is V f(D) V^-1 with 90 digits (mpmath). A moves by 1e-30 first, so that its eigenvalues are apart.
# - rref: the exact one, by fractions, for matrices of whole numbers.
# - Against SciPy (LAPACK, and its own sqrtm and logm).

import fractions
import unittest
import warnings

import mpmath
import numpy as np
import scipy.linalg

import oracle
import schur_ref as ref
from common import largest, load, report, value, vulps

CASES = load("schur")
EPS = 2.0 ** -52
GOOD = lambda c: not (isinstance(c["out"], dict) and "error" in c["out"])  # noqa: E731


def given(a):
    """An argument: a word as text, or a value."""
    if isinstance(a, dict) and "word" in a:
        return np.array(list(a["word"]), dtype="<U1").reshape(1 if a["word"] else 0, len(a["word"]))
    return value(a)


def tidy(x):
    x = np.asarray(x)
    return x.reshape(-1)[0] if x.size == 1 and x.dtype.kind != "c" else x


def matrix(c):
    v = given(c["in"]["args"][0])
    if isinstance(v, np.ndarray) and v.dtype.kind == "O" or not isinstance(v, (np.ndarray, np.floating)):
        return None
    return np.atleast_2d(np.asarray(v, dtype=np.complex128 if np.iscomplexobj(v) else np.float64))


def outputs(c):
    return [np.atleast_2d(np.asarray(value(o))) for o in c["out"]]


def scaled(a):
    """a over a power of 2 near its largest entry, and that power."""
    top = np.max(np.abs(np.stack([np.real(a), np.imag(a)]))) if a.size else 0.0
    e = int(np.frexp(top)[1]) if top else 0
    return a * 2.0 ** (-e // 2) * 2.0 ** (-e - (-e // 2)), e


def numbers(names, n):
    """The cases of these functions with n outputs, or more, and a square matrix of numbers that are not NaN or Inf."""
    for c in CASES:
        if c["fn"] in names and c["in"]["n"] >= n and GOOD(c):
            a = matrix(c)
            if a is not None and a.size and a.shape[0] == a.shape[1] and np.all(np.isfinite(a)):
                yield c, a


def moved(a):
    """a with each entry moved by up to 1e-30 of the largest one, with 90 digits, in a fixed way."""
    n = a.shape[0]
    top = float(np.max(np.abs(a))) or 1.0
    part = lambda i, j: mpmath.sin(1 + 7 * i + 13 * j * j) * mpmath.mpf(10) ** -30 * top  # noqa: E731
    return mpmath.matrix([[(mpmath.mpc(complex(a[i, j])) if np.iscomplexobj(a) else mpmath.mpf(float(a[i, j]))) + part(i, j)
                           for j in range(n)] for i in range(n)])


def exact(a, f):
    """f(A) by the eigenvectors of A, moved so that they exist, and how much it moves when A does by 1: from the same with A
    moved by 1e-20. None when an eigenvalue is 0 or on the cut of f, where a small change of A is not small in f(A)."""
    n = a.shape[0]
    top = mpmath.mpf(float(np.max(np.abs(a))) or 1.0)
    first = moved(a)
    out = []
    for k in range(4):
        m = first.copy()
        if k:
            for i in range(n):
                for j in range(n):
                    m[i, j] += mpmath.cos(k + 5 * i + 11 * j + k * i * j) * mpmath.mpf(10) ** -20 * top
        values, vectors = mpmath.eig(m)
        if min(abs(x) for x in values) <= 1e-9 * top or any(mpmath.re(x) < 0 and abs(mpmath.im(x)) < 1e-6 * abs(x) for x in values):
            return None
        out.append(vectors * mpmath.diag([f(x) for x in values]) * mpmath.inverse(vectors))
    slope = max(mpmath.mnorm(x - out[0], "f") for x in out[1:]) / mpmath.mpf(10) ** -20
    return np.array([[complex(out[0][i, j]) for j in range(n)] for i in range(n)]), float(slope)


class Schur(unittest.TestCase):
    def setUp(self):
        self.dps = mpmath.mp.dps
        mpmath.mp.dps = 90
        warnings.simplefilter("ignore")

    def tearDown(self):
        mpmath.mp.dps = self.dps
        warnings.resetwarnings()

    def test_bits(self):
        """Every case gives the bits of schur_ref.py, or the same error."""
        bad = []
        for c in CASES:
            got = c["out"]
            try:
                want = ref.run(c["fn"], [given(a) for a in c["in"]["args"]], c["in"]["n"])
            except ref.SchurError as e:
                if not (isinstance(got, dict) and got.get("error") == e.code):
                    bad.append(f"{c['fn']}{c['in']}: {got}, expected error {e.code}")
                continue
            if not isinstance(got, list) or len(got) != len(want) or any(vulps(value(g), tidy(w)) for g, w in zip(got, want)):
                bad.append(f"{c['fn']}{c['in']}: {got}, schur_ref {want!r}")
        report(self, "bits", bad, len(CASES))

    def test_forms(self):
        """U T U' = A and U' U = I, and T has its form."""
        bad, counts, worst = {"hess": [], "schur": []}, {"hess": 0, "schur": 0}, {"hess": 0.0, "schur": 0.0}
        for c, a in numbers(("hess", "schur"), 2):
            name, n = c["fn"], a.shape[0]
            counts[name] += 1
            u, t = outputs(c)
            b, e = scaled(a)
            s = t * 2.0 ** (-e // 2) * 2.0 ** (-e - (-e // 2))
            size = max(np.linalg.norm(b), 1e-300)
            off = largest([np.linalg.norm(u @ s @ u.conj().T - b) / size, np.linalg.norm(u.conj().T @ u - np.eye(n))]) / (n * EPS)
            worst[name] = max(worst[name], off)
            whole = np.array_equal(a, a.conj().T)
            word = str(oracle.word_of(given(c["in"]["args"][1]))).lower() if len(c["in"]["args"]) > 1 else "real"
            low = np.tril(t, -1)
            shape = True
            if name == "hess":
                # The column that stays is the first one, or the last one of a Hermitian matrix.
                k = n - 1 if whole else 0
                shape = not np.any(np.tril(t, -2)) and u[k, k] == 1 and np.count_nonzero(u[k]) == np.count_nonzero(u[:, k]) == 1
                shape = shape and (not whole or (not np.iscomplexobj(t) and np.array_equal(t, t.T)))
            elif whole:
                d = np.diag(t)
                shape = not np.iscomplexobj(t) and not np.any(t - np.diag(d)) and list(d) == sorted(d)
            elif np.iscomplexobj(a) or word.startswith("c"):
                shape = not np.any(low)
            else:
                shape = not np.iscomplexobj(t) and not np.any(np.tril(t, -2))
                for i in range(n - 1):
                    if t[i + 1, i] != 0:
                        shape = shape and t[i, i] == t[i + 1, i + 1] and t[i, i + 1] * np.sign(t[i + 1, i]) < 0
                        shape = shape and (i == 0 or t[i, i - 1] == 0) and (i + 2 >= n or t[i + 2, i + 1] == 0)
            if not off <= LIMIT[name] or not shape:
                bad[name].append(f"{name}({a.tolist()}): {off:.3g} n eps, form {shape}")
        for name in bad:
            report(self, f"[U, T] = {name}(A)", bad[name], counts[name], f", at most {worst[name]:.2g} n eps")

    def test_exact(self):
        """sqrtm and logm against the exact matrix."""
        for name, f in (("sqrtm", mpmath.sqrt), ("logm", mpmath.log)):
            bad, count, worst = [], 0, 0.0
            for c, a in numbers((name,), 1):
                n = a.shape[0]
                if n > 8 or (name == "sqrtm" and c["in"]["n"] == 3) or np.max(np.abs(a)) > 1e60 or np.max(np.abs(a)) < 1e-60:
                    continue
                found = exact(a, f)
                if found is None:
                    continue
                want, slope = found
                got = outputs(c)[0]
                count += 1
                top = float(np.max(np.abs(a)))
                off = float(np.linalg.norm(got - want)) / (n * EPS * (np.linalg.norm(want) + slope))
                worst = max(worst, off)
                if not off <= LIMIT[name]:
                    bad.append(f"{name}({a.tolist()}) = {got.tolist()}, exact {want.tolist()}: {off:.3g} n eps, moves {slope:.3g}, top {top:.3g}")
            report(self, f"{name} against the exact matrix", bad, count, f", at most {worst:.2g} n eps")

    def test_square(self):
        """X = sqrtm(A): X X = A, with the size of X counted, its eigenvalues are on the right, and the numbers beside it."""
        bad, count, worst = [], 0, 0.0
        for c, a in numbers(("sqrtm",), 1):
            x = outputs(c)[0]
            if not np.all(np.isfinite(x)):
                continue
            n = a.shape[0]
            b, e = scaled(a)
            if e % 2:
                b, e = b * 2, e - 1
            y = x * 2.0 ** (-e // 2)
            count += 1
            off = float(np.linalg.norm(y @ y - b) / (n * EPS * max(np.linalg.norm(y) ** 2, 1e-300)))
            worst = max(worst, off)
            ok = off <= LIMIT["square"] and np.all(np.real(np.linalg.eigvals(y)) >= -1e-7 * np.linalg.norm(y))
            if c["in"]["n"] == 3 and n <= 6 and np.any(a) and 1e-100 < np.max(np.abs(a)) < 1e100:
                alpha, cond = (float(np.real(o[0, 0])) for o in outputs(c)[1:])
                one = lambda m: float(np.max(np.sum(np.abs(m), axis=0)))  # noqa: E731
                ok = ok and abs(alpha - one(x) ** 2 / one(a)) <= 1e-10 * alpha
                k = np.kron(np.eye(n), x) + np.kron(x.T, np.eye(n))
                if np.linalg.cond(k) < 1e6:
                    ok = ok and abs(cond - one(np.linalg.inv(k)) * one(a) / one(x)) <= 1e-8 * cond
                elif np.linalg.cond(k) > 1e18:
                    ok = ok and cond > 1e8
            if not ok:
                bad.append(f"sqrtm({a.tolist()}) = {c['out']}: {off:.3g} n eps")
        report(self, "sqrtm(A) times itself", bad, count, f", at most {worst:.2g} n eps")

    def test_rref(self):
        """The exact reduced form, by fractions, for whole numbers and no tol."""
        bad, count, worst = [], 0, 0.0
        for c in CASES:
            if c["fn"] != "rref" or not GOOD(c) or len(c["in"]["args"]) > 1:
                continue
            a = matrix(c)
            if a is None or not a.size or np.iscomplexobj(a) or not np.all(np.isfinite(a)) or np.any(a != np.round(a)) or np.max(np.abs(a)) > 100:
                continue
            count += 1
            rows, used = [[fractions.Fraction(int(x)) for x in r] for r in a], []
            for j in range(a.shape[1]):
                i = len(used)
                k = next((r for r in range(i, a.shape[0]) if rows[r][j] != 0), None)
                if k is None:
                    continue
                rows[i], rows[k] = rows[k], rows[i]
                rows[i] = [x / rows[i][j] for x in rows[i]]
                rows = [r if k == i else [x - r[j] * y for x, y in zip(r, rows[i])] for k, r in enumerate(rows)]
                used.append(j)
            want = np.array([[float(x) for x in r] for r in rows])
            got = outputs(c)
            off = float(np.max(np.abs(got[0] - want))) / (EPS * max(1.0, float(np.max(np.abs(want)))))
            worst = max(worst, off)
            columns = [j + 1 for j in used]
            if not off <= LIMIT["rref"] or (len(got) > 1 and list(got[1].reshape(-1)) != columns):
                bad.append(f"rref({a.tolist()}) = {c['out']}, exact {want.tolist()}, {columns}: {off:.3g} eps")
        report(self, "rref against fractions", bad, count, f", at most {worst:.2g} eps")

    def test_scipy(self):
        """The same values as SciPy: its hessenberg, its schur of a real matrix, sqrtm and logm."""
        bad, count, same = [], 0, {}
        for c, a in numbers(("hess", "schur", "sqrtm", "logm"), 1):
            name, n = c["fn"], a.shape[0]
            if c["in"]["n"] != 2 or len(c["in"]["args"]) > 1 or n < 2 or not 1e-60 < np.max(np.abs(a)) < 1e60:
                continue
            whole = np.array_equal(a, a.conj().T)
            got = outputs(c)
            if name in ("hess", "schur"):
                if whole or np.iscomplexobj(a):
                    continue
                t, u = (scipy.linalg.hessenberg(a, calc_q=True) if name == "hess" else scipy.linalg.schur(a, output="real"))
                near = np.allclose(got[1], t, rtol=0, atol=1e-9 * np.max(np.abs(a))) and np.allclose(got[0], u, rtol=0, atol=1e-9)
            else:
                w = np.linalg.eigvals(a)
                if np.min(np.abs(w)) < 1e-6 * np.max(np.abs(w)) or np.any((np.real(w) < 0) & (np.abs(np.imag(w)) < 1e-6 * np.abs(w))):
                    continue
                want = getattr(scipy.linalg, name)(a)
                near = np.allclose(got[0], want, rtol=0, atol=1e-6 * np.max(np.abs(want)))
            count += 1
            was = same.setdefault(name, [0, 0])
            was[0] += near
            was[1] += 1
        for name, (k, total) in same.items():
            if k < SAME[name] * total:
                bad.append(f"{name}: {k} of {total} as SciPy")
        report(self, "against SciPy", bad, count, "".join(f", {n} {k} of {t}" for n, (k, t) in same.items()))


# The limits, in the unit of each test, about twice the worst case seen.
LIMIT = {"hess": 4, "schur": 10, "sqrtm": 4, "logm": 4, "square": 6, "rref": 500}
# The least part of the cases with SciPy's values. The rest are rotations of a pair of columns, or ill conditioned.
SAME = {"hess": 0.9, "schur": 0.6, "sqrtm": 0.9, "logm": 0.9}


if __name__ == "__main__":
    unittest.main()
