#!/usr/bin/env python3
"""
  Alisti Complex Tests

  Copyright (c) 2026, Augusto Damasceno.
  All rights reserved.

  SPDX-License-Identifier: BSD-2-Clause
"""

__author__ = "Augusto Damasceno"
__version__ = "0.1"
__copyright__ = "Copyright (c) 2026, Augusto Damasceno."
__license__ = "BSD-2-Clause"

# Checks alisti/src/complex.js against NumPy's complex128, case by case, from complex.json.
#
# Every result must be NumPy's, bit for bit, in both parts, but for three conventions of MATLAB: the angle of a zero
# is 0, z ^ 0 with a NaN in z is NaN, and var of one value is 0. The reference works on numpy.complex128 scalars, which
# take NumPy's scalar steps: on long arrays NumPy may multiply with fused multiply-adds, which depends on the machine
# (AUDIT.md lists those cases). Any NaN equals any NaN; +0 and -0 differ, with one exception: x ^ y with an infinite
# or NaN part. There glibc's cpow makes a NaN inside (infinity times 0) and copies its sign onto a zero, and the sign
# of such a NaN depends on the CPU (negative on x86-64, positive on ARM64). JavaScript does not show it, so those
# zeros may differ in sign only. The test counts them.

import math
import unittest
import warnings

import mpmath
import numpy as np

import numeric_ref
from common import dec, load, report, ulps, value, vulps

CASES = load("complex")
UNARY = {
    "sqrt": np.sqrt, "exp": np.exp, "log": np.log, "log10": np.log10, "log2": np.log2, "sin": np.sin, "cos": np.cos,
    "tan": np.tan, "sinh": np.sinh, "cosh": np.cosh, "tanh": np.tanh, "abs": np.abs, "angle": np.angle,
    "asin": np.arcsin, "acos": np.arccos, "atan": np.arctan, "asinh": np.arcsinh, "acosh": np.arccosh,
    "atanh": np.arctanh, "expm1": np.expm1, "log1p": numeric_ref.clog1p,
}
BINARY = {"add": np.add, "sub": np.subtract, "mul": np.multiply, "div": np.divide, "pow": np.power}


def _pack(re, im):
    """A complex128 with these exact parts: complex(re, im) would turn NaN and -0 parts into others."""
    a = np.zeros(1, dtype=np.complex128)
    a.real[0] = re
    a.imag[0] = im
    return a[0]


def zero_sign_only(got, want):
    """The two results are the same but for the sign of a zero part."""
    if not isinstance(got, list) or not isinstance(want, np.complexfloating):
        return False
    pairs = [(dec(got[0]), want.real), (dec(got[1]), want.imag)]
    return all(x == y or (np.isnan(x) and np.isnan(y)) for x, y in pairs)


class Complex(unittest.TestCase):
    def test_every_function_has_cases(self):
        self.assertEqual({c["fn"] for c in CASES}, set(UNARY) | set(BINARY) | {"fma", "data", "order", "stats"})

    def test_data(self):
        """sum, prod, mean, cumsum, cumprod and diff of complex matrices, against NumPy on complex128, bit for bit. A
        result whose imaginary parts are all 0 is real, as Alisti makes it. With a part that is not finite, a product
        and a mean follow MATLAB's rule (numeric_ref.lined, checked against MATLAB by test_values.py): the products
        one by one from 1, in NumPy's order, and each part of the sum over the count."""
        rows = [c for c in CASES if c["fn"] == "data"]
        bad = []
        for c in rows:
            name, v, dim = c["in"]
            x = value(v).astype(np.complex128)
            with np.errstate(all="ignore"):
                odd = not np.all(np.isfinite(x.real) & np.isfinite(x.imag))
                if odd and name in ("prod", "cumprod"):
                    lanes = np.moveaxis(x, dim - 1, -1)
                    run = np.empty(lanes.shape, dtype=np.complex128)
                    acc = np.ones(lanes.shape[:-1], dtype=np.complex128) if name == "prod" else None
                    # The loop NumPy runs on the finite values (numeric_ref.times): its vector loop in a prod down the
                    # columns of a matrix with more than one column, and in a cumprod of two values.
                    fused = (dim == 1 and x.shape[1] > 1) if name == "prod" else lanes.shape[-1] == 2
                    for k in range(lanes.shape[-1]):
                        acc = lanes[..., k] if acc is None else numeric_ref.lined("mul", acc, lanes[..., k], numeric_ref.times(acc, lanes[..., k], fused))
                        run[..., k] = acc
                    last = run[..., -1:] if lanes.shape[-1] else np.ones(lanes.shape[:-1] + (1,), dtype=np.complex128)
                    want = np.moveaxis(run if name == "cumprod" else last, -1, dim - 1)
                elif odd and name == "mean":
                    total = np.sum(x, axis=dim - 1, keepdims=True)
                    want = numeric_ref.lined("div", total, complex(x.shape[dim - 1]), total / x.shape[dim - 1])
                elif name in ("cumsum", "cumprod", "diff"):
                    want = getattr(np, name)(x, axis=dim - 1)
                else:
                    want = getattr(np, name)(x, axis=dim - 1, keepdims=True)
            if want.size == 0 or not np.any(want.imag != 0):
                want = np.ascontiguousarray(want.real)
            got = value(c["out"])
            got = np.atleast_2d(got) if isinstance(got, np.ndarray) or want.ndim == 2 else got
            if want.size == 1 and want.dtype.kind != "c":
                want = want.reshape(-1)[0]
                got = got.reshape(-1)[0] if isinstance(got, np.ndarray) else got
            if vulps(got, want):
                bad.append(f"{name}({v['rows']}x{v['cols']}, {dim}): Alisti {c['out']}, NumPy {want!r}")
        report(self, "data", bad, len(rows))

    def test_order(self):
        """sort, sort(..., 'descend'), max and min of complex matrices, against oracle.py's reference: numpy.lexsort
        on numpy.isnan, numpy.abs and numpy.angle. Both outputs, bit for bit."""
        import oracle
        rows = [c for c in CASES if c["fn"] == "order"]
        bad = []
        for c in rows:
            name, v, dim = c["in"]
            x = value(v).astype(np.complex128)
            with np.errstate(all="ignore"):
                want = (oracle._csort(x, dim - 1, name == "csort_down") if name.startswith("csort")
                        else oracle._cextreme(x, dim - 1, 1 if name == "cmax" else -1))
            got = [oracle.tidy(value(o)) for o in c["out"]]
            if any(vulps(g, w) for g, w in zip(got, want)):
                bad.append(f"{name}({v['rows']}x{v['cols']}, {dim}): Alisti {c['out']}, reference {want!r}")
        report(self, "order", bad, len(rows))

    def test_stats(self):
        """var and trapz of complex matrices against numpy.var and numpy.trapezoid on complex128, median against
        oracle.py's reference (MATLAB's order, numpy.mean of the middle values), find against numpy.flatnonzero. All
        bit for bit."""
        import oracle
        rows = [c for c in CASES if c["fn"] == "stats"]
        bad = []
        for c in rows:
            name, v, dim, extra = c["in"]
            x = value(v).astype(np.complex128)
            with np.errstate(all="ignore"), warnings.catch_warnings():
                warnings.simplefilter("ignore", RuntimeWarning)
                if name == "var":
                    # One value has no n - 1: MATLAB divides by 1 there, where numpy.var(ddof=1) gives NaN.
                    ddof = 0 if x.shape[dim - 1] == 1 else 1 - extra
                    want = [oracle.tidy(np.var(x, axis=dim - 1, ddof=ddof, keepdims=True))]
                elif name == "median":
                    want = [oracle._cmedian(x, dim - 1)]
                elif name == "trapz":
                    if isinstance(extra, dict):
                        xs = value(extra)
                        xs = xs.reshape(-1) if 1 in xs.shape else xs
                        t = oracle.trapz_ref(x, dim - 1, x=xs)
                    else:
                        t = oracle.trapz_ref(x, dim - 1, dx=1.0 if extra is None else float(dec(extra)))
                    want = [oracle.narrow(np.expand_dims(t, dim - 1))]
                else:
                    want = oracle._find(x, None)
            got = c["out"] if name == "find" else [c["out"]]
            got = [oracle.tidy(value(o)) if isinstance(value(o), np.ndarray) else value(o) for o in got]
            if len(got) != len(want) or any(vulps(g, w) for g, w in zip(got, want)):
                bad.append(f"{name}({v['rows']}x{v['cols']}, {dim}, {extra}): Alisti {c['out']}, reference {want!r}")
        report(self, "stats", bad, len(rows))

    def test_fma(self):
        rows = [c for c in CASES if c["fn"] == "fma"]
        bad = [f"fma{tuple(c['in'])}: Alisti {c['out']}, C {math.fma(*map(float, map(dec, c['in'])))!r}"
               for c in rows if ulps(dec(c["out"]), math.fma(*map(float, map(dec, c["in"]))))]
        report(self, "fma", bad, len(rows))

    def test_log1p(self):
        """log1p of a complex value, against mpmath at 60 digits. numpy.log1p is not close to it for a small z."""
        bad, count, far = [], 0, 0
        for c in CASES:
            if c["fn"] != "log1p":
                continue
            a, b = (dec(t) for t in c["in"])
            if not (np.isfinite(a) and np.isfinite(b)) or b == 0:
                continue
            with mpmath.workdps(700 if min(abs(a) or 1, abs(b)) < 1e-30 else 80):
                want = mpmath.log(1 + mpmath.mpc(a, b))
                want = complex(float(want.real), float(want.imag))
            count += 1
            with np.errstate(all="ignore"):
                far += max(ulps(float(np.log1p(_pack(a, b)).real), want.real), 0) > 1000
            if max(ulps(dec(c["out"][0]), want.real), ulps(dec(c["out"][1]), want.imag)) > 2:
                bad.append(f"log1p({a!r}, {b!r}): Alisti {c['out']}, exact {want!r}")
        report(self, "log1p, exact", bad, count, f", within 2 ULP; numpy.log1p is past 1000 ULP in {far}")

    def test_cases(self):
        failures, nan_sign, matlab = [], 0, 0
        with np.errstate(all="ignore"):
            for c in CASES:
                if c["fn"] in ("fma", "data", "order", "stats"):
                    continue
                args = [dec(t) for t in c["in"]]
                x = _pack(args[0], args[1])
                if c["fn"] == "angle" and x == 0:
                    # MATLAB's convention: the angle of a zero is 0, whatever the signs of its parts.
                    want, matlab = np.float64(0.0), matlab + 1
                elif c["fn"] == "pow" and args[2] == 0 and args[3] == 0 and np.isnan(x):
                    # MATLAB's convention: z ^ 0 is NaN + NaNi when a part of z is NaN. NumPy gives 1.
                    want, matlab = _pack(np.nan, np.nan), matlab + 1
                elif c["fn"] in UNARY:
                    want = UNARY[c["fn"]](x)
                else:
                    want = BINARY[c["fn"]](x, _pack(args[2], args[3]))
                got = c["out"]
                if isinstance(got, list):
                    bad = not isinstance(want, np.complexfloating) or max(ulps(dec(got[0]), want.real), ulps(dec(got[1]), want.imag))
                else:
                    bad = isinstance(want, np.complexfloating) or ulps(dec(got), want)
                if bad and c["fn"] == "pow" and not all(np.isfinite(args)) and zero_sign_only(got, want):
                    nan_sign += 1
                    continue
                if bad:
                    failures.append(f"{c['fn']}{tuple(c['in'])}: Alisti {got}, NumPy {want!r}")
        report(self, "complex", failures, sum(c["fn"] not in ("fma", "data", "order", "stats") for c in CASES),
               f", bit for bit but {nan_sign} zeros of x ^ y whose sign comes from a NaN (infinite or NaN input), {matlab} by MATLAB's convention")


if __name__ == "__main__":
    unittest.main()
