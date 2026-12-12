#!/usr/bin/env python3
"""
  Alisti Functions Tests

  Copyright (c) 2026, Augusto Damasceno.
  All rights reserved.

  SPDX-License-Identifier: BSD-2-Clause
"""

__author__ = "Augusto Damasceno"
__version__ = "0.1"
__copyright__ = "Copyright (c) 2026, Augusto Damasceno."
__license__ = "BSD-2-Clause"

# Checks alisti/src/functions.js against NumPy, case by case, from functions.json.
#
# EXACT functions must give the same double as NumPy, bit for bit: IEEE 754 defines their result.
# The others (sin, log...) are transcendental: no standard fixes their last bit, and the browser and NumPy use
# different libraries. They may differ by at most ULPS, the last bit of the double. Each test prints how many
# cases match bit for bit.
#
# cbrt in NumPy is glibc's cbrt, which glibc 2.41 lists as up to 4 ULP off on x86-64 (libm-test-ulps). Here it is
# up to 2 ULP off: cbrt(-421875000) is -750.0000000000002 there. Alisti gives -750. So cbrt may differ from NumPy by
# 2 ULP, and must match the exact value, rounded once (EXACT_VALUE, from decimal). hypot must match the exact value too.
# Why each function differs, with the sources: the comments in alisti/src/functions.js.

import unittest
from decimal import Decimal, localcontext

import numpy as np

from common import dec, load, report, ulps

CASES = load("functions")
ULPS = 1
TOLERANCE = {"cbrt": 2}
EXACT = {"sqrt", "abs", "floor", "ceil", "round"}
NUMPY = {
    "sin": np.sin, "cos": np.cos, "tan": np.tan, "asin": np.arcsin, "acos": np.arccos, "atan": np.arctan,
    "sinh": np.sinh, "cosh": np.cosh, "tanh": np.tanh, "asinh": np.arcsinh, "acosh": np.arccosh, "atanh": np.arctanh,
    "exp": np.exp, "expm1": np.expm1, "log": np.log, "log10": np.log10, "log2": np.log2, "log1p": np.log1p,
    "sqrt": np.sqrt, "cbrt": np.cbrt, "abs": np.abs, "floor": np.floor, "ceil": np.ceil, "round": np.round,
    "atan2": np.arctan2, "hypot": np.hypot,
}


def exact(f):
    """f with 100 digits, rounded once to a double. NaN and infinity go through NumPy."""
    def run(*args):
        xs = [float(a) for a in args]
        if not all(np.isfinite(xs)):
            return None
        with localcontext() as ctx:
            ctx.prec = 100
            return np.float64(float(f(*(Decimal(x) for x in xs))))
    return run


def _cbrt(d):
    if d == 0:
        return d
    y = Decimal(float(abs(d)) ** (1 / 3))
    for _ in range(12):
        y = (2 * y + abs(d) / (y * y)) / 3
    return y.copy_sign(d)


EXACT_VALUE = {"cbrt": exact(_cbrt), "hypot": exact(lambda x, y: (x * x + y * y).sqrt())}
CONSTANTS = {"pi": np.pi, "e": np.e, "inf": np.inf, "nan": np.nan}


class Functions(unittest.TestCase):
    def test_every_function_has_cases(self):
        names = {c["fn"] for c in CASES} - {"constant", "arity"}
        self.assertEqual(names, set(NUMPY))

    def test_constants(self):
        rows = [c for c in CASES if c["fn"] == "constant"]
        self.assertEqual({c["in"] for c in rows}, set(CONSTANTS))
        bad = [f"{c['in']}: js {c['out']}, numpy {CONSTANTS[c['in']]!r}" for c in rows if ulps(dec(c["out"]), CONSTANTS[c["in"]])]
        report(self, "constants", bad, len(rows), ", all bit for bit")

    def test_arity(self):
        rows = [c for c in CASES if c["fn"] == "arity"]
        bad = [f"{c['in']}: js {c['out']}, numpy {getattr(NUMPY[c['in']], 'nin', 1)}" for c in rows if c["out"] != getattr(NUMPY[c["in"]], "nin", 1)]
        report(self, "arity", bad, len(rows))

    def test_values(self):
        for name, f in NUMPY.items():
            with self.subTest(name):
                rows = [c for c in CASES if c["fn"] == name]
                limit = 0 if name in EXACT else TOLERANCE.get(name, ULPS)
                bad, exact = [], 0
                with np.errstate(all="ignore"):
                    for c in rows:
                        want = np.float64(f(*(dec(v) for v in c["in"])))
                        d = ulps(dec(c["out"]), want)
                        exact += d == 0
                        if d > limit:
                            bad.append(f"{name}{tuple(c['in'])}: js {c['out']}, numpy {want!r} ({d} ULP)")
                        true = EXACT_VALUE[name](*(dec(v) for v in c["in"])) if name in EXACT_VALUE else None
                        if true is not None and ulps(dec(c["out"]), true):
                            bad.append(f"{name}{tuple(c['in'])}: js {c['out']}, exact {true!r}")
                extra = ", all bit for bit" if exact == len(rows) else f", {exact} bit for bit, the rest within {limit} ULP"
                if name in EXACT_VALUE:
                    extra += ", every value rounded correctly"
                report(self, name, bad, len(rows), extra)


if __name__ == "__main__":
    unittest.main()
