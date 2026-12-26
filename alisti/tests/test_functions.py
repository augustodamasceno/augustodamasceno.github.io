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
# Names and call forms are MATLAB's. Results are NumPy's, so each function is compared with its NumPy twin (NUMPY).
# EXACT functions must give the same double as NumPy, bit for bit: IEEE 754 defines their result, and round(x, n)
# follows numpy.round step by step, but for a tie, which goes away from 0 as MATLAB's. The others (sin, log...) are transcendental: no standard fixes their last bit,
# and the browser and NumPy use different libraries. They may differ by at most ULPS, the last bit of the double.
#
# nthroot has no NumPy twin. Its reference is the exact value from mpmath, rounded once and checked by MPFR (exact.py). For a whole n it
# must be that double. For other n it may be off by NTHROOT_ULPS (the error of pow, see functions.js). hypot takes
# glibc's steps, so it is NumPy's double bit for bit, nearest to the exact value or not (AUDIT.md counts both). Why each function differs, with the sources: the comments in alisti/src/functions.js and AUDIT.md.

import math
import unittest

import numpy as np

import exact
import numeric_ref
from common import dec, load, report, ulps

CASES = load("functions")


def same_double(a, b):
    """The same bits, or both NaN."""
    a, b = np.float64(a), np.float64(b)
    return bool(a.tobytes() == b.tobytes() or (np.isnan(a) and np.isnan(b)))


ULPS = 1
# tanh is Alisti's own (special.js), since Math.tanh is 2 ULP from the exact value in 1 case in 200. It and
# numpy.tanh (NumPy's own SIMD code) are each within 1 ULP of the exact value, so they may be 2 ULP apart. test_values
# also checks the 1 ULP from the exact value, and the same bits as its steps in Python (numeric_ref.tanh1), which is
# the reference of every line and script that calls tanh.
NUMPY_ULPS = {"tanh": 2}
STEPS = {"tanh": numeric_ref.tanh1}
NTHROOT_ULPS = 1
EXACT = {"deg2rad", "rad2deg", "sqrt", "abs", "floor", "ceil", "round", "hypot", "mod", "rem", "sign", "fix"}
NUMPY = {
    "sin": np.sin, "cos": np.cos, "tan": np.tan, "asin": np.arcsin, "acos": np.arccos, "atan": np.arctan,
    "sinh": np.sinh, "cosh": np.cosh, "tanh": np.tanh, "asinh": np.arcsinh, "acosh": np.arccosh, "atanh": np.arctanh,
    "exp": np.exp, "expm1": np.expm1, "log": np.log, "log10": np.log10, "log2": np.log2, "log1p": np.log1p,
    "sqrt": np.sqrt, "abs": np.abs, "floor": np.floor, "ceil": np.ceil,
    # Three conventions are MATLAB's, written with NumPy's functions in numeric_ref.py: a tie of round goes away from
    # 0, atan2 of two zeros is 0, and hypot with a NaN is NaN. test_conventions checks every other case against
    # numpy.round, numpy.arctan2 and numpy.hypot themselves.
    "round": numeric_ref.round_away,
    "atan2": numeric_ref.atan2, "hypot": numeric_ref.hypot,
    # mod(x, 0) is x, as MATLAB defines it; NumPy gives NaN there. mod and rem are 0 where the quotient is next to
    # a whole number, as MATLAB (numeric_ref.near_whole). test_conventions checks every other value against
    # numpy.mod and numpy.fmod themselves.
    "mod": numeric_ref.mod, "rem": numeric_ref.rem, "sign": np.sign, "fix": np.trunc,
    "deg2rad": np.deg2rad, "rad2deg": np.rad2deg,
}
# How many values each function takes in MATLAB, as (fewest, most). Every other function takes one.
ARITY = {"round": (1, 2), "atan2": (2, 2), "hypot": (2, 2), "nthroot": (2, 2), "mod": (2, 2), "rem": (2, 2),
         "gcd": (2, 2), "lcm": (2, 2)}
# MATLAB's constants. No e: MATLAB has exp(1).
CONSTANTS = {"pi": np.pi, "Inf": np.inf, "inf": np.inf, "NaN": np.nan, "nan": np.nan}
INT_MAX = 2 ** 31 - 1  # numpy.round takes decimals as a C int
# NumPy's own function for the three whose convention is MATLAB's.
TWIN = {"round": lambda x, n=0: np.round(x, int(n)), "atan2": np.arctan2, "hypot": np.hypot,
        "mod": lambda x, y: x if y == 0 else np.mod(x, y), "rem": np.fmod}


class Functions(unittest.TestCase):
    def test_every_function_has_cases(self):
        names = {c["fn"] for c in CASES} - {"constant", "arity", "check"}
        self.assertEqual(names, set(NUMPY) | {"nthroot", "gcd", "lcm", "sind", "cosd", "tand"})

    def test_constants(self):
        rows = [c for c in CASES if c["fn"] == "constant"]
        self.assertEqual({c["in"] for c in rows}, set(CONSTANTS))
        bad = [f"{c['in']}: js {c['out']}, numpy {CONSTANTS[c['in']]!r}" for c in rows if ulps(dec(c["out"]), CONSTANTS[c["in"]])]
        report(self, "constants", bad, len(rows), ", all bit for bit")

    def test_arity(self):
        rows = [c for c in CASES if c["fn"] == "arity"]
        bad = [f"{c['in']}: js {c['out']}, MATLAB {ARITY.get(c['in'], (1, 1))}" for c in rows
               if tuple(c["out"]) != ARITY.get(c["in"], (1, 1))]
        # NumPy's twin takes the same values: nin, plus decimals for round.
        for name, f in NUMPY.items():
            fewest, most = ARITY.get(name, (1, 1))
            f = TWIN.get(name, f)
            if name not in ("round", "mod", "rem") and getattr(f, "nin", 1) != most:
                bad.append(f"{name}: numpy takes {f.nin}, MATLAB {most}")
        report(self, "arity", bad, len(rows))

    def test_whole_numbers(self):
        """round(x, n) needs n whole and in a C int, as numpy.round: it raises TypeError or OverflowError otherwise."""
        rows = [c for c in CASES if c["fn"] == "check"]
        bad = []
        for c in rows:
            name, args = c["in"][0], [dec(a) for a in c["in"][1:]]
            n = args[1] if len(args) > 1 else np.float64(0)
            want = -1 if np.isfinite(n) and n == np.floor(n) and abs(n) <= INT_MAX else 1
            if c["out"] != want:
                bad.append(f"check {name}{tuple(c['in'][1:])}: js {c['out']}, expected {want}")
        with self.assertRaises(OverflowError):
            np.round(np.float64(1.5), INT_MAX + 1)
        with self.assertRaises(TypeError):
            np.round(np.float64(1.5), 2.5)
        report(self, "whole numbers", bad, len(rows))

    def test_gcd_lcm(self):
        """gcd and lcm of whole numbers against Python's exact math.gcd and math.lcm, rounded once to a double. numpy.gcd
        and numpy.lcm take int64 only, so they cannot hold values past 2^63."""
        for name, f in (("gcd", math.gcd), ("lcm", math.lcm)):
            rows = [c for c in CASES if c["fn"] == name]
            bad = []
            for c in rows:
                x, y = (int(dec(v)) for v in c["in"])
                want = np.float64(float(f(x, y)))
                if ulps(dec(c["out"]), want):
                    bad.append(f"{name}{tuple(c['in'])}: js {c['out']}, exact {want!r}")
            small = [c for c in rows if all(abs(dec(v)) < 2 ** 62 for v in c["in"])]
            for c in small:
                x, y = (np.int64(int(dec(v))) for v in c["in"])
                want = (np.gcd if name == "gcd" else np.lcm)(x, y)
                if name == "gcd" and dec(c["out"]) != float(want):
                    bad.append(f"{name}{tuple(c['in'])}: js {c['out']}, numpy {want!r}")
            report(self, name, bad, len(rows), ", all bit for bit")

    def test_values(self):
        for name, f in NUMPY.items():
            with self.subTest(name):
                rows = [c for c in CASES if c["fn"] == name]
                limit = 0 if name in EXACT else NUMPY_ULPS.get(name, ULPS)
                bad, same = [], 0
                with np.errstate(all="ignore"):
                    for c in rows:
                        args = [dec(v) for v in c["in"]]
                        want = np.float64(f(*args))
                        d = ulps(dec(c["out"]), want)
                        same += d == 0
                        if d > limit:
                            bad.append(f"{name}{tuple(c['in'])}: js {c['out']}, numpy {want!r} ({d} ULP)")
                        # A function with a wider limit against NumPy must still be within ULPS of the exact value.
                        true = exact.true_value(name, args) if name in NUMPY_ULPS else None
                        if true is not None and ulps(dec(c["out"]), exact.to_double(true)) > ULPS:
                            bad.append(f"{name}{tuple(c['in'])}: js {c['out']}, exact {exact.to_double(true)!r}")
                        if name in STEPS and not same_double(dec(c["out"]), STEPS[name](*args)):
                            bad.append(f"{name}{tuple(c['in'])}: js {c['out']}, the same steps in Python {STEPS[name](*args)!r}")
                extra = ", all bit for bit" if same == len(rows) else f", {same} bit for bit, the rest within {limit} ULP"
                if name in STEPS:
                    extra += ", all within 1 ULP of the exact value and bit for bit with the same steps in Python"
                report(self, name, bad, len(rows), extra)

    def test_conventions(self):
        """round, atan2, hypot, mod and rem against NumPy's own function, bit for bit, in every case outside MATLAB's
        convention. The convention itself is checked value by value: a tie of round is the whole number away from 0,
        atan2 of two zeros is +0, hypot with a NaN is NaN, and mod and rem are 0 where the quotient is next to a whole
        number and the divisor is not whole."""
        def tie(x, n=0.0):
            f = np.float64(numeric_ref._power_of_ten(abs(int(n))))
            s = x * f if n >= 0 else x / f
            return np.isfinite(s) and abs(s - np.trunc(s)) == 0.5

        special = {"round": tie, "atan2": lambda y, x: y == 0 and x == 0,
                   "hypot": lambda x, y: np.isnan(x) or np.isnan(y),
                   "mod": lambda x, y: bool(numeric_ref.near_whole(x, y)), "rem": lambda x, y: bool(numeric_ref.near_whole(x, y))}
        for name, twin in TWIN.items():
            with self.subTest(name):
                rows = [c for c in CASES if c["fn"] == name]
                bad, own = [], 0
                with np.errstate(all="ignore"):
                    for c in rows:
                        args = [dec(v) for v in c["in"]]
                        js = dec(c["out"])
                        if not special[name](*args):
                            if not same_double(js, np.float64(twin(*args))):
                                bad.append(f"{name}{tuple(c['in'])}: js {c['out']}, numpy {twin(*args)!r}")
                            continue
                        own += 1
                        if name == "round":
                            n = args[1] if len(args) > 1 else np.float64(0)
                            f = np.float64(numeric_ref._power_of_ten(abs(int(n))))
                            s = args[0] * f if n >= 0 else args[0] / f
                            whole = np.trunc(s) + np.copysign(1.0, s)
                            want = whole / f if n >= 0 else whole * f
                        elif name in ("mod", "rem"):
                            want = np.copysign(np.float64(0.0), args[1] if name == "mod" else args[0])
                        else:
                            want = np.float64(0.0) if name == "atan2" else np.float64(np.nan)
                        if not same_double(js, want):
                            bad.append(f"{name}{tuple(c['in'])}: js {c['out']}, MATLAB's convention {want!r}")
                self.assertGreater(own, 5, f"{name}: too few cases of the convention")
                report(self, name + " conventions", bad, len(rows), f", {own} by MATLAB's convention, the rest numpy's bit for bit")

    def test_degrees(self):
        """sind, cosd and tand against the exact value, rounded once (exact.py), within 1 ULP, and 2 for tand. Where the
        exact value is a double, such as 0.5 at 30 degrees, it must be that double."""
        for name, limit in (("sind", 1), ("cosd", 1), ("tand", 2)):
            with self.subTest(name):
                rows = [c for c in CASES if c["fn"] == name]
                bad, same = [], 0
                for c in rows:
                    x, js = dec(c["in"][0]), dec(c["out"])
                    want = exact.degrees(name, x)
                    d = ulps(js, want)
                    same += d == 0
                    if d > (0 if want in (0, 0.5, -0.5, 1, -1) or not np.isfinite(want) else limit):
                        bad.append(f"{name}({x!r}): js {c['out']}, exact {want!r} ({d} ULP)")
                report(self, name, bad, len(rows), f", {same} rounded correctly, the rest within {limit} ULP")

    def test_nthroot(self):
        rows = [c for c in CASES if c["fn"] == "nthroot"]
        bad, whole, other, worst, rounded = [], 0, 0, 0, 0
        with np.errstate(all="ignore"):
            for c in rows:
                x, n = (dec(v) for v in c["in"])
                js, want = dec(c["out"]), exact.nthroot(x, n)
                is_whole = np.isfinite(n) and n == np.floor(n)
                d = ulps(js, want)
                if is_whole or not (np.isfinite(want) and np.isfinite(js)) or want == 0:
                    whole += 1
                    if d:
                        bad.append(f"nthroot({c['in'][0]}, {c['in'][1]}): js {c['out']}, exact {want!r} ({d} ULP)")
                else:
                    other += 1
                    worst = max(worst, d)
                    rounded += d == 0
                    if d > NTHROOT_ULPS:
                        bad.append(f"nthroot({c['in'][0]}, {c['in'][1]}): js {c['out']}, exact {want!r} ({d} ULP)")
        report(self, "nthroot", bad, len(rows),
               f", {whole} with a whole n rounded correctly, {other} with other n: {rounded} rounded correctly, "
               f"the rest within {worst} ULP")


if __name__ == "__main__":
    unittest.main()
