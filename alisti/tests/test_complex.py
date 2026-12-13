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
# Every result must be NumPy's, bit for bit, in both parts. The reference works on numpy.complex128 scalars, which
# take NumPy's scalar steps: on long arrays NumPy may multiply with fused multiply-adds, which depends on the machine
# (AUDIT.md lists those cases). Any NaN equals any NaN; +0 and -0 differ, with one exception: x ^ y with an infinite
# or NaN part. There glibc's cpow makes a NaN inside (infinity times 0) and copies its sign onto a zero, and the sign
# of such a NaN depends on the CPU (negative on x86-64, positive on ARM64). JavaScript does not show it, so those
# zeros may differ in sign only. The test counts them.

import math
import unittest

import numpy as np

from common import dec, load, report, ulps, value, vulps

CASES = load("complex")
UNARY = {
    "sqrt": np.sqrt, "exp": np.exp, "log": np.log, "log10": np.log10, "log2": np.log2, "sin": np.sin, "cos": np.cos,
    "tan": np.tan, "sinh": np.sinh, "cosh": np.cosh, "tanh": np.tanh, "abs": np.abs, "angle": np.angle,
    "asin": np.arcsin, "acos": np.arccos, "atan": np.arctan, "asinh": np.arcsinh, "acosh": np.arccosh,
    "atanh": np.arctanh, "expm1": np.expm1, "log1p": np.log1p,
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
        self.assertEqual({c["fn"] for c in CASES}, set(UNARY) | set(BINARY) | {"fma", "data", "order"})

    def test_data(self):
        """sum, prod, mean, cumsum, cumprod and diff of complex matrices, against NumPy on complex128, bit for bit. A
        result whose imaginary parts are all 0 is real, as Alisti makes it."""
        rows = [c for c in CASES if c["fn"] == "data"]
        bad = []
        for c in rows:
            name, v, dim = c["in"]
            x = value(v).astype(np.complex128)
            with np.errstate(all="ignore"):
                if name in ("cumsum", "cumprod", "diff"):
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
        """sort, max and min of complex matrices, against oracle.py's reference: numpy.lexsort on numpy.isnan,
        numpy.abs and numpy.angle. Both outputs, bit for bit."""
        import oracle
        rows = [c for c in CASES if c["fn"] == "order"]
        bad = []
        for c in rows:
            name, v, dim = c["in"]
            x = value(v).astype(np.complex128)
            with np.errstate(all="ignore"):
                want = oracle._csort(x, dim - 1) if name == "csort" else oracle._cextreme(x, dim - 1, 1 if name == "cmax" else -1)
            got = [oracle.tidy(value(o)) for o in c["out"]]
            if any(vulps(g, w) for g, w in zip(got, want)):
                bad.append(f"{name}({v['rows']}x{v['cols']}, {dim}): Alisti {c['out']}, reference {want!r}")
        report(self, "order", bad, len(rows))

    def test_fma(self):
        rows = [c for c in CASES if c["fn"] == "fma"]
        bad = [f"fma{tuple(c['in'])}: Alisti {c['out']}, C {math.fma(*map(float, map(dec, c['in'])))!r}"
               for c in rows if ulps(dec(c["out"]), math.fma(*map(float, map(dec, c["in"]))))]
        report(self, "fma", bad, len(rows))

    def test_cases(self):
        failures, nan_sign = [], 0
        with np.errstate(all="ignore"):
            for c in CASES:
                if c["fn"] in ("fma", "data", "order"):
                    continue
                args = [dec(t) for t in c["in"]]
                x = _pack(args[0], args[1])
                if c["fn"] in UNARY:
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
        report(self, "complex", failures, sum(c["fn"] not in ("fma", "data", "order") for c in CASES),
               f", bit for bit but {nan_sign} zeros of x ^ y whose sign comes from a NaN (infinite or NaN input)")


if __name__ == "__main__":
    unittest.main()
