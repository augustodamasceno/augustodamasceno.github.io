#!/usr/bin/env python3
"""
  Alisti Numeric Tests

  Copyright (c) 2026, Augusto Damasceno.
  All rights reserved.

  SPDX-License-Identifier: BSD-2-Clause
"""

__author__ = "Augusto Damasceno"
__version__ = "0.1"
__copyright__ = "Copyright (c) 2026, Augusto Damasceno."
__license__ = "BSD-2-Clause"

# Checks alisti/src/numeric.js, case by case, from numeric.json, in two ways.
#
# 1. Bit for bit. polyval and interp1 against numpy.polyval and numpy.interp. The others against numeric_ref.py, which
#    runs the same steps with Python doubles (NumPy sends them to BLAS and LAPACK, whose last bits change from one
#    machine to another). fzero and ode45 run through oracle.py, handles and all.
# 2. Against the exact value. conv within 1 ULP of the exact sum (unless it cancels almost completely). det, inv and
#    A\b within a bound set by the condition number of A, against exact fractions. Least squares the same, against
#    the exact solution of the normal equations. The 2-norm and root5 within 1 ULP of mpmath at 100 digits. fzero
#    within 4 eps of the true root. ode45 within 1% of the true solution, as its tolerances of 1e-3 and 1e-6 allow,
#    complex solutions included.
# 3. A \ b with dependent columns, against NumPy and SciPy code: the answer is a basic one, as MATLAB documents, so
#    numpy.linalg.lstsq (the answer of least length) is not its value. The test asks for what makes an answer basic:
#    no more values other than 0 than the rank, the least residual, and on its columns the least squares answer.

import functools
import math
import unittest
from fractions import Fraction

import mpmath
import numpy as np
import scipy.linalg

import numeric_ref as ref
import oracle
from common import load, report, value, vulps

CASES = load("numeric")
EPS = 2.0 ** -52
mpmath.mp.dps = 100


def arg(x):
    v = value(x)
    if isinstance(v, np.ndarray) and v.dtype.kind == "U":
        return oracle.text_of(v)
    return v


def out_of(r):
    if np.iscomplexobj(r):
        return oracle.narrow(oracle.as2d(r))
    if isinstance(r, np.ndarray):
        return oracle.tidy(np.asarray(r, dtype=np.float64))
    return np.float64(r)


def expected(fn, args):
    """What numeric.js must give: ('value', x) or ('error', code)."""
    f = {"polyval": ref.polyval, "interp1": ref.interp1, "conv": ref.conv, "conv2": ref.conv2, "filter": lambda *v: ref.filter_(*v)[0], "det": ref.det,
         "inv": ref.inv, "mldivide": ref.mldivide, "mrdivide": ref.mrdivide, "polyfit": ref.polyfit, "norm": ref.norm}[fn]
    if fn == "norm" and len(args) > 1 and not isinstance(args[1], str) and not np.iscomplexobj(args[1]):
        args = [args[0], float(args[1])]
    try:
        with np.errstate(all="ignore"):
            return ("value", out_of(f(*args)))
    except ref.NumericError as e:
        return ("error", e.code)


def ulps(a, b):
    """The number of doubles between a and b."""
    if a == b:
        return 0
    ia = int(np.float64(a).view(np.int64))
    ib = int(np.float64(b).view(np.int64))
    ia = ia if ia >= 0 else -(ia & 0x7FFFFFFFFFFFFFFF)
    ib = ib if ib >= 0 else -(ib & 0x7FFFFFFFFFFFFFFF)
    return abs(ia - ib)


def exact_solve(rows, b):
    """x with A x = b in fractions, or None if A is singular."""
    n = len(rows)
    a = [[Fraction(x) for x in r] + [Fraction(t) for t in rb] for r, rb in zip(rows, b)]
    m = len(b[0])
    for k in range(n):
        p = next((i for i in range(k, n) if a[i][k] != 0), None)
        if p is None:
            return None
        a[k], a[p] = a[p], a[k]
        for i in range(n):
            if i != k and a[i][k] != 0:
                f = a[i][k] / a[k][k]
                a[i] = [x - f * y for x, y in zip(a[i], a[k])]
    return [[a[i][n + c] / a[i][i] for c in range(m)] for i in range(n)]


def exact_det(rows):
    n = len(rows)
    a = [[Fraction(x) for x in r] for r in rows]
    d = Fraction(1)
    for k in range(n):
        p = next((i for i in range(k, n) if a[i][k] != 0), None)
        if p is None:
            return Fraction(0)
        if p != k:
            a[k], a[p] = a[p], a[k]
            d = -d
        d *= a[k][k]
        for i in range(k + 1, n):
            f = a[i][k] / a[k][k]
            a[i] = [x - f * y for x, y in zip(a[i], a[k])]
    return d


def _cdiv(x, y):
    """x / y for exact complex values, as pairs of fractions."""
    d = y[0] * y[0] + y[1] * y[1]
    return ((x[0] * y[0] + x[1] * y[1]) / d, (x[1] * y[0] - x[0] * y[1]) / d)


def _cmul(x, y):
    return (x[0] * y[0] - x[1] * y[1], x[0] * y[1] + x[1] * y[0])


def exact_pair(z):
    return (Fraction(z.real), Fraction(z.imag))


def exact_csolve(rows, b):
    """x with A x = b, A and b as rows of exact pairs (re, im) of fractions; None if A is singular."""
    n = len(rows)
    a = [list(r) + list(rb) for r, rb in zip(rows, b)]
    m = len(b[0])
    zero = (Fraction(0), Fraction(0))
    for k in range(n):
        p = next((i for i in range(k, n) if a[i][k] != zero), None)
        if p is None:
            return None
        a[k], a[p] = a[p], a[k]
        for i in range(n):
            if i != k and a[i][k] != zero:
                f = _cdiv(a[i][k], a[k][k])
                a[i] = [(x[0] - g[0], x[1] - g[1]) for x, g in zip(a[i], (_cmul(f, y) for y in a[k]))]
    return [[_cdiv(a[i][n + c], a[i][i]) for c in range(m)] for i in range(n)]


def exact_cdet(rows):
    n = len(rows)
    a = [list(r) for r in rows]
    zero = (Fraction(0), Fraction(0))
    d = (Fraction(1), Fraction(0))
    for k in range(n):
        p = next((i for i in range(k, n) if a[i][k] != zero), None)
        if p is None:
            return zero
        if p != k:
            a[k], a[p] = a[p], a[k]
            d = (-d[0], -d[1])
        d = _cmul(d, a[k][k])
        for i in range(k + 1, n):
            f = _cdiv(a[i][k], a[k][k])
            a[i] = [(x[0] - g[0], x[1] - g[1]) for x, g in zip(a[i], (_cmul(f, y) for y in a[k]))]
    return d


def exact_complex(fn, args):
    """The exact value of det, inv or A \\ b with complex values, as a flat list of exact pairs (re, im) of fractions,
    row by row; least squares by the normal equations A' A x = A' b. None if A is singular."""
    A = np.asarray(args[0], dtype=np.complex128)
    n = A.shape[1]
    rows = [[exact_pair(z) for z in r] for r in A]
    if fn == "det":
        return [exact_cdet(rows)]
    b = np.eye(n, dtype=np.complex128) if fn == "inv" else np.asarray(args[1], dtype=np.complex128).reshape(A.shape[0], -1)
    brows = [[exact_pair(z) for z in r] for r in b]
    if A.shape[0] == A.shape[1]:
        sol = exact_csolve(rows, brows)
    else:
        def prod(X, Y):
            out = []
            for i in range(len(X[0])):
                line = []
                for j in range(len(Y[0])):
                    s = (Fraction(0), Fraction(0))
                    for k in range(len(X)):
                        t = _cmul((X[k][i][0], -X[k][i][1]), Y[k][j])
                        s = (s[0] + t[0], s[1] + t[1])
                    line.append(s)
                out.append(line)
            return out
        sol = exact_csolve(prod(rows, rows), prod(rows, brows))
    return None if sol is None else [w for r in sol for w in r]


def crel_error(got, want):
    """max |got - want| / max |want| over complex values, from exact squares."""
    sq = lambda z: z[0] * z[0] + z[1] * z[1]  # noqa: E731
    num = max((sq((Fraction(float(g.real)) - w[0], Fraction(float(g.imag)) - w[1])) for g, w in zip(got, want)),
              default=Fraction(0))
    den = max((sq(w) for w in want), default=Fraction(0))
    return math.sqrt(float(num / den)) if den else math.sqrt(float(num))


def rel_error(got, want):
    """|got - want| / |want| over all values, with fractions."""
    num = max((abs(Fraction(float(g)) - w) for g, w in zip(got, want)), default=Fraction(0))
    den = max((abs(w) for w in want), default=Fraction(0))
    return float(num / den) if den else float(num)


FUNCTIONS = ("conv", "conv2", "det", "filter", "interp1", "inv", "mldivide", "mrdivide", "norm", "polyfit", "polyval")


def by_function(test, title, bad, per):
    """report() once for each function of per, so a function that lost its cases is seen: its group has a floor in
    floors.json. Each failure starts with the name of its function."""
    for fn in sorted(per):
        report(test, f"{title}: {fn}", [b for b in bad if b.split("[", 1)[0] == fn], per[fn])


class Numeric(unittest.TestCase):
    def test_bits(self):
        """Every case gives the bits of NumPy or numeric_ref.py, or the same error. The cases that give a value are
        counted by function: a battery that feeds a function only what it refuses does not pass."""
        bad, count, values = [], 0, dict.fromkeys(FUNCTIONS, 0)
        for c in CASES:
            if c["fn"] in ("root5", "epsOf", "line", "notes"):
                continue
            count += 1
            values[c["fn"]] += not (isinstance(c["out"], dict) and "error" in c["out"])
            args = [arg(x) for x in c["in"]["args"]]
            want = expected(c["fn"], args)
            js = c["out"]
            if want[0] == "error":
                if not (isinstance(js, dict) and js.get("error") == want[1]):
                    bad.append(f"{c['fn']}{c['in']['args']}: js {js}, expected error {want[1]}")
            elif isinstance(js, dict) and "error" in js:
                bad.append(f"{c['fn']}{c['in']['args']}: js {js}, expected {want[1]!r}")
            elif vulps(value(js), want[1]):
                bad.append(f"{c['fn']}{c['in']['args']}: js {js}, expected {want[1]!r}")
        report(self, "numeric bits", bad, count)
        by_function(self, "numeric bits, values", bad, values)

    def test_notes(self):
        """What a solve notes: rankdef, with the rank and the count of columns, where the columns of A depend on each
        other, and nothing in the other cases. The same as numeric_ref.py, case by case. Where the values of A are
        finite, the rank is also compared with numpy.linalg.matrix_rank of A scaled to 1, and the count says how
        many agree: the two rules differ only next to their tolerance."""
        rows = [c for c in CASES if c["fn"] == "notes"]
        bad, noted, same, compared = [], 0, 0, 0
        for c in rows:
            fn = c["in"]["fn"]
            args = [arg(x) for x in c["in"]["args"]]
            ref.take_notes()
            try:
                with np.errstate(all="ignore"):
                    (ref.mldivide if fn == "mldivide" else ref.mrdivide)(*args)
            except ref.NumericError:
                pass
            want = ref.take_notes()
            got = [{"code": n["code"], "n": int(n["n"]), "count": int(n["count"])} for n in c["out"]]
            if got != want:
                bad.append(f"{fn}{c['in']['args']}: js {c['out']}, expected {want}")
                continue
            noted += bool(got)
            A = args[0] if fn == "mldivide" else np.asarray(args[1]).T
            if isinstance(A, np.ndarray) and A.ndim == 2 and A.shape[0] != A.shape[1] and A.size and np.all(np.isfinite(A)):
                top = float(np.abs(np.concatenate([A.real.ravel(), A.imag.ravel()])).max())
                e = math.frexp(top)[1] if top else 0
                As = (np.ldexp(A.real, -e) + 1j * np.ldexp(A.imag, -e)) if np.iscomplexobj(A) else np.ldexp(A, -e)
                rank = int(np.linalg.matrix_rank(As)) if np.any(As) else 0
                compared += 1
                same += (got[0]["n"] if got else min(A.shape)) == rank
        self.assertGreater(noted, 20, "the battery must have solves with dependent columns")
        self.assertGreater(len(rows) - noted, 20, "the battery must have solves with nothing to note")
        self.assertGreater(same, compared * 0.9, "the rank noted must be numpy.linalg.matrix_rank in most cases")
        report(self, "notes of A \\ b", bad, len(rows), f", {noted} with dependent columns; the rank is numpy.linalg.matrix_rank in {same} of {compared}")

    def test_lines(self):
        """fzero and ode45 lines give the bits of oracle.py, or the same error."""
        bad = []
        rows = [c for c in CASES if c["fn"] == "line"]
        for c in rows:
            try:
                got = oracle.run(oracle.tree(c["in"]), {})
            except oracle.EngineError as e:
                if c["out"].get("error") != e.code:
                    bad.append(f"{c['in']}: js {c['out']}, expected error {e.code}")
                continue
            js = c["out"]
            if "error" in js:
                bad.append(f"{c['in']}: js {js}, expected {got}")
            elif got[0] == "multi":
                if [n for n, _ in js["outputs"]] != [n for n, _ in got[1]] or any(
                        vulps(value(v), w) for (_, v), (_, w) in zip(js["outputs"], got[1])):
                    bad.append(f"{c['in']}: js {js}, expected {got}")
            elif vulps(value(js["value"]), got[1]):
                bad.append(f"{c['in']}: js {js}, expected {got}")
        report(self, "fzero and ode45 lines", bad, len(rows))

    def test_root5_eps(self):
        """root5 within 1 ULP of the exact fifth root; epsOf is numpy.spacing."""
        bad = []
        rows = [c for c in CASES if c["fn"] in ("root5", "epsOf")]
        for c in rows:
            t, got = float(c["in"]), float(c["out"])
            if c["fn"] == "epsOf":
                want = float(np.spacing(np.float64(t))) if math.isfinite(t) else math.nan
                ok = got == want or (math.isnan(got) and math.isnan(want))
            elif t == 0 or not math.isfinite(t):
                ok = got == t or (math.isnan(got) and math.isnan(t))
            else:
                ok = ulps(got, float(mpmath.root(mpmath.mpf(t), 5))) <= 1
            if not ok:
                bad.append(f"{c['fn']}({t}) = {got}")
        report(self, "root5 and epsOf", bad, len(rows))

    def test_exact(self):
        """Accuracy against the exact value."""
        bad, checked = [], dict.fromkeys(("conv", "conv2", "det", "inv", "mldivide", "polyfit", "norm"), 0)
        for c in CASES:
            fn, js = c["fn"], c["out"]
            if fn in ("root5", "epsOf", "line", "notes") or (isinstance(js, dict) and "error" in js):
                continue
            args = [arg(x) for x in c["in"]["args"]]
            got = value(js)
            if any(np.iscomplexobj(a) for a in args) or np.iscomplexobj(got):
                continue  # test_exact_complex
            flat = lambda v: list(np.asarray(v, dtype=np.float64).reshape(-1)) if isinstance(v, np.ndarray) else [v]  # noqa: E731
            if not all(math.isfinite(x) for a in args if not isinstance(a, str) for x in flat(a)):
                continue
            if not all(math.isfinite(x) for x in flat(got)):
                continue
            why = None
            if fn == "conv":
                a, b = ref.col_values(args[0]), ref.col_values(args[1])
                for k, g in enumerate(flat(got)):
                    idx = range(max(0, k - len(b) + 1), min(k, len(a) - 1) + 1)
                    terms = [Fraction(a[i]) * Fraction(b[k - i]) for i in idx]
                    e, size = sum(terms), sum(abs(t) for t in terms)
                    if size <= 2 ** 50 * abs(e) and ulps(float(g), float(e)) > 1:
                        why = f"value {k}: {g}, exact {float(e)}"
            elif fn == "conv2":
                A, B = (np.asarray(v, dtype=np.float64).reshape(np.shape(v) or (1, 1)) for v in args[:2])
                ma, na = A.shape
                mb, nb = B.shape
                full = np.asarray(got, dtype=np.float64).reshape(np.shape(got) or (1, 1))
                r0, c0 = {"full": (0, 0), "same": (mb // 2, nb // 2), "valid": (mb - 1, nb - 1)}[args[2]]
                for (i, j), g in np.ndenumerate(full):
                    terms = [Fraction(float(A[p, q])) * Fraction(float(B[i + r0 - p, j + c0 - q]))
                             for p in range(ma) for q in range(na)
                             if 0 <= i + r0 - p < mb and 0 <= j + c0 - q < nb]
                    e, size = sum(terms), sum(abs(t) for t in terms)
                    if size <= 2 ** 50 * abs(e) and ulps(float(g), float(e)) > 1:
                        why = f"value ({i}, {j}): {g}, exact {float(e)}"
            elif fn in ("det", "inv", "mldivide") and isinstance(args[0], np.ndarray) and args[0].size:
                A = args[0]
                if A.shape[0] < A.shape[1]:
                    continue  # a basic answer, in test_dependent
                cond = np.linalg.cond(A)
                if not np.isfinite(cond) or cond > 1e12:
                    continue
                rows = ref.rows_of(A)
                n = A.shape[1]
                bound = 100 * n * EPS * cond
                if fn == "det":
                    e = exact_det(rows)
                    err = abs(Fraction(float(got)) - e) / abs(e) if e else abs(Fraction(float(got)))
                    if float(err) > bound:
                        why = f"det {got}, exact {float(e)}, error {float(err):.3g} > {bound:.3g}"
                else:
                    if fn == "inv":
                        b = [[1.0 if i == j else 0.0 for j in range(n)] for i in range(n)]
                    else:
                        b = ref.rows_of(args[1])
                    if A.shape[0] == A.shape[1]:
                        want = exact_solve(rows, b)
                    else:
                        At = [list(col) for col in zip(*rows)]
                        ata = [[sum(Fraction(x) * Fraction(y) for x, y in zip(r1, r2)) for r2 in At] for r1 in At]
                        atb = [[sum(Fraction(x) * Fraction(r[c]) for x, r in zip(r1, b)) for c in range(len(b[0]))] for r1 in At]
                        want = exact_solve(ata, atb)
                        bound = 100 * n * EPS * cond * cond
                    if want is None:
                        continue
                    err = rel_error(flat(np.asarray(got).reshape(np.shape(got) or (1, 1))),
                                    [w for r in want for w in r])
                    if err > bound:
                        why = f"error {err:.3g} > {bound:.3g}"
            elif fn == "polyfit":
                xs, ys = ref.col_values(args[0]), ref.col_values(args[1])
                deg = int(args[2])
                V = np.array([[x ** k for k in range(deg, -1, -1)] for x in xs])
                cond = np.linalg.cond(V)
                if not np.isfinite(cond) or cond > 1e6:
                    continue
                rows = [[Fraction(x) ** k for k in range(deg, -1, -1)] for x in xs]
                ata = [[sum(r[i] * r[j] for r in rows) for j in range(deg + 1)] for i in range(deg + 1)]
                atb = [[sum(r[i] * Fraction(y) for r, y in zip(rows, ys))] for i in range(deg + 1)]
                want = exact_solve(ata, atb)
                if want is None:
                    continue
                err = rel_error(flat(got), [w[0] for w in want])
                bound = 100 * (deg + 1) * EPS * cond * cond
                if err > bound:
                    why = f"error {err:.3g} > {bound:.3g}"
            elif fn == "norm" and (len(args) == 1 or args[1] in (2.0, "fro")) and oracle.is_mat(args[0]) and (
                    min(args[0].shape) == 1 or args[1:] == ["fro"]):
                xs = [mpmath.mpf(float(x)) for x in flat(args[0])]
                e = mpmath.sqrt(mpmath.fsum(x * x for x in xs))
                if ulps(float(got), float(e)) > 1:
                    why = f"{got}, exact {e}"
            else:
                continue
            if why is not None:
                bad.append(f"{fn}{c['in']['args']}: {why}")
            checked[fn] += 1
        by_function(self, "against the exact value", bad, checked)

    def test_dependent(self):
        """A \\ b with more or fewer rows than columns, real and complex, columns that depend on each other included. The answer
        is a basic one: (1) it has no more values other than 0 than numpy.linalg.matrix_rank gives, (2) its residual
        is the least one, that of numpy.linalg.lstsq, and (3) on the columns where it is not 0 it is the least squares
        answer of those columns alone (numpy.linalg.lstsq on them), within a bound set by their condition number.
        Where scipy.linalg.qr with pivoting picks the same columns the count says so. A and b are compared at the
        scale of 1 (both divided by a power of 2), so the values far from 1 are checked too, and a finite A and b
        must give a finite answer unless the true one is out of range."""
        bad, checked, same, deficient, far = [], 0, 0, 0, 0
        for c in CASES:
            fn, js = c["fn"], c["out"]
            if fn != "mldivide" or (isinstance(js, dict) and "error" in js):
                continue
            A, b = (arg(x) for x in c["in"]["args"])
            if not isinstance(A, np.ndarray) or A.ndim != 2 or A.shape[0] == A.shape[1] or not A.size:
                continue
            b = np.asarray(b).reshape(A.shape[0], -1)
            got = np.asarray(value(js)).reshape(A.shape[1], -1)
            if not np.all(np.isfinite(A)) or not np.all(np.isfinite(b)):
                continue
            m, n = A.shape
            ea = math.frexp(float(np.abs(np.concatenate([A.real, A.imag]) if np.iscomplexobj(A) else A).max()))[1]
            eb = math.frexp(float(np.abs(np.concatenate([b.real, b.imag]) if np.iscomplexobj(b) else b).max()))[1]
            scale = lambda v, e: (np.ldexp(v.real, e) + 1j * np.ldexp(v.imag, e)) if np.iscomplexobj(v) else np.ldexp(v, e)  # noqa: E731
            As, bs = scale(A, -ea), scale(b, -eb)
            checked += 1
            far += ea < -500 or ea > 500
            name = f"mldivide{c['in']['args']}"
            parts = np.abs(np.concatenate([got.real.ravel(), got.imag.ravel()]))
            if not np.all(np.isfinite(got)) or np.any((parts != 0) & (parts < 1e-290)):
                if abs(ea - eb) < 900:
                    bad.append(f"{name}: {got.ravel()} is not finite, or is below the normal range")
                continue
            xs = scale(got, ea - eb)
            rank = int(np.linalg.matrix_rank(As)) if np.any(As) else 0
            deficient += rank < min(m, n)
            least = np.linalg.lstsq(As, bs, rcond=None)[0]
            order = scipy.linalg.qr(As, pivoting=True)[2][:rank]
            for k in range(bs.shape[1]):
                x, y = xs[:, k], bs[:, k]
                where = np.flatnonzero(x)
                if where.size > rank:
                    bad.append(f"{name}: column {k} has {where.size} values other than 0, the rank is {rank}")
                    continue
                size = np.linalg.norm(As, 2) * np.linalg.norm(x) + np.linalg.norm(y)
                mine, best = np.linalg.norm(As @ x - y), np.linalg.norm(As @ least[:, k] - y)
                if not mine <= best + 1e-10 * size:
                    bad.append(f"{name}: column {k} leaves a residual of {mine:.6g}, the least is {best:.6g}")
                    continue
                if where.size:
                    cols = As[:, where]
                    cond = np.linalg.cond(cols)
                    if cond < 1e6:
                        want = np.linalg.lstsq(cols, y, rcond=None)[0]
                        # Against the size an answer can have, |y| / |columns|: where y is almost at a right angle to the
                        # columns the true answer is almost 0, and no digit of it is known.
                        err = np.abs(x[where] - want).max() / max(np.abs(want).max(), np.linalg.norm(y) / np.linalg.norm(cols, 2))
                        bound = 100 * n * EPS * cond * cond
                        if not err <= bound:
                            bad.append(f"{name}: column {k} is {err:.3g} from the least squares answer on its columns, bound {bound:.3g}")
                            continue
                same += set(where.tolist()) <= set(order.tolist())
        self.assertGreater(deficient, 150, "the battery must have systems with dependent columns")
        self.assertGreater(far, 100, "the battery must have systems far from 1")
        report(self, "A \\ b as a basic answer", bad, checked, f", {deficient} with dependent columns, {far} far from 1; {same} columns of answers use columns that SciPy's pivoting picks too")

    def test_exact_complex(self):
        """det, inv and A \\ b of complex matrices against the exact value, with Gaussian rationals: within
        100 n eps cond(A) for a square A, 100 n eps cond(A)² for least squares."""
        bad, checked = [], dict.fromkeys(("det", "inv", "mldivide"), 0)
        for c in CASES:
            fn, js = c["fn"], c["out"]
            if fn not in ("det", "inv", "mldivide") or (isinstance(js, dict) and "error" in js):
                continue
            args = [arg(x) for x in c["in"]["args"]]
            if not any(np.iscomplexobj(a) for a in args) or not isinstance(args[0], np.ndarray) or not args[0].size:
                continue
            A = np.asarray(args[0], dtype=np.complex128)
            got = np.asarray(value(js), dtype=np.complex128).reshape(-1)
            if not np.all(np.isfinite(A)) or not np.all(np.isfinite(got)):
                continue
            cond = np.linalg.cond(A)
            if not np.isfinite(cond) or cond > 1e12 or A.shape[0] < A.shape[1]:
                continue
            n = A.shape[1]
            bound = 100 * n * EPS * cond * (cond if A.shape[0] != A.shape[1] else 1)
            want = exact_complex(fn, args)
            if want is None:
                continue
            err = crel_error(list(got), want)
            checked[fn] += 1
            if not err <= bound:
                bad.append(f"{fn}{c['in']['args']}: error {err:.3g} > {bound:.3g}")
        by_function(self, "complex against the exact value", bad, checked)

    def test_exact_methods(self):
        """conv, polyfit and norm with complex values against the exact value: each part of conv within 1 ULP (where
        the sum does not cancel past 2^50), polyfit by the normal equations in Gaussian rationals within
        100 (n + 1) eps cond(V)², the 2-norm of a vector and 'fro' within 1 ULP of sqrt(sum |z|²), the 2-norm of a
        matrix within 2 n eps of its largest singular value."""
        bad, checked = [], dict.fromkeys(("conv", "polyfit", "norm"), 0)
        for c in CASES:
            fn, js = c["fn"], c["out"]
            if fn not in ("conv", "polyfit", "norm") or (isinstance(js, dict) and "error" in js):
                continue
            args = [arg(x) for x in c["in"]["args"]]
            if not any(np.iscomplexobj(a) for a in args if not isinstance(a, str)):
                continue
            pairs = lambda v: ref.ccol_values(v)  # noqa: E731
            if not all(math.isfinite(t) for a in args[:2] if not isinstance(a, str) for z in pairs(a) for t in z):
                continue
            got = value(js)
            got_pairs = pairs(got)
            if not all(math.isfinite(t) for z in got_pairs for t in z):
                continue
            why = None
            if fn == "conv":
                a, b = [[exact_pair(complex(*z)) for z in pairs(v)] for v in args[:2]]
                for k, g in enumerate(got_pairs):
                    idx = range(max(0, k - len(b) + 1), min(k, len(a) - 1) + 1)
                    re = [a[i][0] * b[k - i][0] for i in idx] + [-(a[i][1] * b[k - i][1]) for i in idx]
                    im = [a[i][0] * b[k - i][1] for i in idx] + [a[i][1] * b[k - i][0] for i in idx]
                    for part, terms in ((0, re), (1, im)):
                        e, size = sum(terms), sum(abs(t) for t in terms)
                        if size <= 2 ** 50 * abs(e) and ulps(g[part], float(e)) > 1:
                            why = f"value {k} part {part}: {g[part]}, exact {float(e)}"
            elif fn == "polyfit":
                xs, ys = pairs(args[0]), pairs(args[1])
                deg = int(args[2])
                V = np.array([[complex(*x) ** k for k in range(deg, -1, -1)] for x in xs])
                cond = np.linalg.cond(V)
                if not np.isfinite(cond) or cond > 1e6:
                    continue
                ex = [exact_pair(complex(*x)) for x in xs]

                def power(z, k):
                    out = (Fraction(1), Fraction(0))
                    for _ in range(k):
                        out = _cmul(out, z)
                    return out
                rows = [[[power(z, k) for k in range(deg, -1, -1)]] for z in ex]
                rows = [r[0] for r in rows]
                yb = [[exact_pair(complex(*y))] for y in ys]
                # Normal equations: V^H V p = V^H y.
                conj = lambda z: (z[0], -z[1])  # noqa: E731
                add = lambda u, w: (u[0] + w[0], u[1] + w[1])  # noqa: E731
                ata = [[functools.reduce(add, (_cmul(conj(r[i]), r[j]) for r in rows), (Fraction(0), Fraction(0)))
                        for j in range(deg + 1)] for i in range(deg + 1)]
                atb = [[functools.reduce(add, (_cmul(conj(r[i]), y[0]) for r, y in zip(rows, yb)), (Fraction(0), Fraction(0)))]
                       for i in range(deg + 1)]
                want = exact_csolve(ata, atb)
                if want is None:
                    continue
                err = crel_error([complex(*z) for z in got_pairs], [w for r in want for w in r])
                bound = 100 * (deg + 1) * EPS * cond * cond
                if err > bound:
                    why = f"error {err:.3g} > {bound:.3g}"
            elif fn == "norm" and (len(args) == 1 or args[1] in (2.0, "fro")) and (
                    min(np.shape(args[0]) or (1,)) == 1 or args[1:] == ["fro"]):
                with mpmath.workdps(60):
                    e = mpmath.sqrt(mpmath.fsum(mpmath.mpf(t) ** 2 for z in pairs(args[0]) for t in z))
                if ulps(float(got), float(e)) > 1:
                    why = f"{got}, exact {e}"
            elif fn == "norm" and (len(args) == 1 or args[1] == 2.0) and np.all(np.isfinite(args[0])):
                # A matrix: the largest singular value, within 2 n eps of it (mpmath at 40 digits).
                a = np.atleast_2d(args[0])
                with mpmath.workdps(40):
                    e = max(mpmath.svd_c(mpmath.matrix([[mpmath.mpc(complex(z)) for z in r] for r in a]),
                                         compute_uv=False))
                    if abs(mpmath.mpf(float(got)) - e) > 2 * max(a.shape) * EPS * e:
                        why = f"{got}, exact {e}"
            else:
                continue
            checked[fn] += 1
            if why is not None:
                bad.append(f"{fn}{c['in']['args']}: {why}")
        by_function(self, "complex methods against the exact value", bad, checked)

    def test_exact_lines(self):
        """fzero finds the true root within 4 eps; ode45 stays within 1% of the true solution."""
        roots = {
            "x.^2 - 2": [mpmath.sqrt(2), -mpmath.sqrt(2)], "x.^3 - x - 1": None, "1 ./ x - 3": [mpmath.mpf(1) / 3],
            "x - 1e-3": [mpmath.mpf("1e-3")], "(x - 7) .* (x + 2)": [7, -2], "x.^5 - 3*x + 1": None,
            "sqrt(x) - 1.5": [mpmath.mpf("2.25")], "x.^2 - 1e10": [mpmath.mpf(10) ** 5, -mpmath.mpf(10) ** 5],
            "4*x - 3": [mpmath.mpf("0.75")], "x": [0],
        }
        polys = {"x.^3 - x - 1": [1, 0, -1, -1], "x.^5 - 3*x + 1": [1, 0, 0, 0, -3, 1]}
        sols = {
            "-y, [0 1], 1": lambda t: [mpmath.exp(-t)], "t, [0 2], 0": lambda t: [t * t / 2],
            "[y(2); -y(1)], [0 6], [1 0]": lambda t: [mpmath.cos(t), -mpmath.sin(t)],
            "y .* (1 - y), [0 5], 0.1": lambda t: [0.1 * mpmath.exp(t) / (0.9 + 0.1 * mpmath.exp(t))],
            "-2 * t .* y, [0 2], 1": lambda t: [mpmath.exp(-t * t)], "-y, [0 0.5 1 2], 1": lambda t: [mpmath.exp(-t)],
            "-y, [1 0], 1": lambda t: [mpmath.exp(1 - t)], "1 ./ (1 + t.^2), [0 10], 0": lambda t: [mpmath.atan(t)],
            "-50 * (y - t), [0 1], 0": lambda t: [t - mpmath.mpf(1) / 50 + mpmath.exp(-50 * t) / 50],
            "1i*y, [0 1], 1": lambda t: [mpmath.expj(t)],
            "(-1 + 2i)*y, [0 3], 1 + 1i": lambda t: [mpmath.mpc(1, 1) * mpmath.exp(mpmath.mpc(-1, 2) * t)],
            "[y(2); -y(1)], [0 6], [1i 0]": lambda t: [1j * mpmath.cos(t), -1j * mpmath.sin(t)],
            "1i*t, [0 2], 0": lambda t: [1j * t * t / 2], "1i*y, [0 0.5 1 2], 1": lambda t: [mpmath.expj(t)],
            "-1i*y, [2 0], 1i": lambda t: [1j * mpmath.expj(2 - t)],
            "[1i*y(1); y(1) - y(2)], [0 2], [1; 0]": lambda t: [mpmath.expj(t), (mpmath.expj(t) - mpmath.exp(-t)) / mpmath.mpc(1, 1)],
            "y.^2, [0 0.5], 1i": lambda t: [1 / (-1j - t)], "real(y), [0 1], 1 + 1i": lambda t: [mpmath.exp(t) + 1j],
            "1i*y, [0 2*pi], complex(1, 0)": lambda t: [mpmath.expj(t)], "1e3i*y, [0 0.01], 1": lambda t: [mpmath.expj(1000 * t)],
        }
        bad, checked = [], 0
        for c in CASES:
            if c["fn"] != "line" or "error" in c["out"]:
                continue
            text, outs = c["in"], dict(c["out"].get("outputs", []))
            if "fzero" in text:
                body = text.split(") ", 1)[1].rsplit(",", 1)[0]
                x = float(value(outs.get("x", c["out"].get("value"))))
                want = roots.get(body)
                if want is None and body in polys:
                    want = [r.real for r in mpmath.polyroots(polys[body][::-1], maxsteps=200, extraprec=200, asc=True) if abs(r.imag) < 1e-30]
                if want is None or math.isnan(x):
                    continue
                checked += 1
                if min(abs(mpmath.mpf(x) - r) for r in want) > 4 * EPS * max(abs(x), 1):
                    bad.append(f"{text}: x = {x!r}, roots {[float(r) for r in want]}")
            elif "ode" in text:
                key = text.split("@(t, y) ", 1)[1].rsplit(")", 1)[0]
                f = sols.get(key)
                if f is None or "t" not in outs:  # sol = ode45(...) is checked in test_solve.py
                    continue
                ts, ys = np.asarray(value(outs["t"])).reshape(-1), np.asarray(value(outs["y"]))
                ys = ys.reshape(len(ts), -1)
                checked += 1
                worst = max(float(abs(mpmath.mpmathify(complex(y)) - e)) / max(1.0, float(abs(e)))
                            for t, row in zip(ts, ys) for y, e in zip(row, f(mpmath.mpf(float(t)))))
                if worst > 1e-2:
                    bad.append(f"{text}: error {worst:.3g}")
        report(self, "fzero and ode45 against the true answer", bad, checked)


if __name__ == "__main__":
    unittest.main()
