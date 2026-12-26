#!/usr/bin/env python3
"""
  Alisti Types Tests

  Copyright (c) 2026, Augusto Damasceno.
  All rights reserved.

  SPDX-License-Identifier: BSD-2-Clause
"""

__author__ = "Augusto Damasceno"
__version__ = "0.1"
__copyright__ = "Copyright (c) 2026, Augusto Damasceno."
__license__ = "BSD-2-Clause"

# Checks alisti/src/types.js from types.json. Every line must give what oracle.py and types_ref.py give, or the same error. Then
# checks that do not follow the steps of the code: NumPy's integers and float32 on the values of each line.

import re
import unittest

import numpy as np

import oracle
from common import Typed, load, report, ulps32, value
from test_engine import check, expected

CASES = load("types")


def rows(fn):
    """(text, value) of each line of a kind that gave a value."""
    return [(t, js) for c in CASES if c["fn"] == fn for t, js in zip(c["in"], c["out"]) if not (isinstance(js, dict) and ("error" in js or "set" in js or "quiet" in js))]


def numbers(text):
    return np.array([float(t) for t in text.strip("[]").split()], dtype=np.float64)


class Types(unittest.TestCase):
    def test_lines(self):
        """Each line gives what the reference gives, or the same error."""
        bad, lines, errors = [], 0, {}
        for c in CASES:
            if c["fn"] == "script":
                continue
            names = {}
            for text, js in zip(c["in"], c["out"]):
                lines += 1
                node = oracle.tree(oracle.command(text))
                want = expected(node, names)
                if want[0] != "value":
                    errors[want[-1]] = errors.get(want[-1], 0) + 1
                why = check(text, js, want, node)
                if why:
                    bad.append(f"{text!r}: {why[:500]}")
        report(self, "types", bad, lines, f", {sum(errors.values())} of them errors in both, of {len(errors)} kinds")

    def test_scripts(self):
        """for, while, if and switch with single and integer values."""
        bad, total = [], 0
        for c in CASES:
            if c["fn"] != "script":
                continue
            total += 1
            log, error, names = oracle.run_program(c["out"]["source"])
            js = c["out"]["error"]
            if (error and error[0]) != (js and js["error"]):
                bad.append(f"{c['in']!r}: error {js}, reference {error}")
            elif not error and check("x", dict(c["out"]["vars"])["x"], ("value", "ans", names["x"]), ("name", "x")):
                bad.append(f"{c['in']!r}: {dict(c['out']['vars'])['x']}")
        report(self, "scripts", bad, total)

    def test_convert(self):
        """double to a class: NumPy's rint of |x| + 0.5 cut, clipped, and astype; float32 by astype. A whole number
        typed inside int64( ) or uint64( ) keeps every digit, as in MATLAB (test_values.py): Python's int, clipped."""
        bad, total = [], 0
        for text, js in rows("convert"):
            kind, inside = re.fullmatch(r"(\w+)\((.*)\)", text).groups()
            x, got = numbers(inside), value(js)
            total += x.size
            if kind == "single":
                with np.errstate(all="ignore"):
                    want = x.astype(np.float32)
            elif kind in ("int64", "uint64") and re.fullmatch(r"-?[0-9]+", inside) and abs(int(inside)) >= 2 ** 53:
                info = np.iinfo(kind)
                want = np.array([min(max(int(inside), int(info.min)), int(info.max))], dtype=kind)
            else:
                info = np.iinfo(kind)
                with np.errstate(invalid="ignore"):
                    whole = np.trunc(x) + np.sign(x) * (np.abs(x - np.trunc(x)) >= 0.5)
                want = [0 if np.isnan(v) else info.max if v >= float(info.max) else info.min if v <= float(info.min) else int(v)
                        for v in np.where(np.isfinite(x), whole, x)]
                want = np.array(want, dtype=kind)
            if not np.array_equal(got.v.reshape(-1), want, equal_nan=kind == "single") or got.kind != kind:
                bad.append(f"{text}: {got.v}, NumPy {want}")
        report(self, "conversions", bad, total)

    def test_arithmetic(self):
        """+ - * of integers up to 32 bits, in NumPy's int64, or uint64 for the products of uint32: no result there leaves 64 bits."""
        bad, total = [], 0
        for text, js in rows("arithmetic"):
            m = re.fullmatch(r"(u?int(?:8|16|32))\((\S+|\[.*?\])\) (\+|-|\.\*) \1\((\S+|\[.*?\])\)", text)
            if not m:
                continue
            kind, a, op, b = m.groups()
            info = np.iinfo(kind)
            # oracle.py reads each side; the arithmetic is NumPy's.
            x, y = (oracle.run(oracle.tree(f"{kind}({t})"), {})[1].v.astype(np.uint64 if (kind, op) == ("uint32", ".*") else np.int64) for t in (a, b))
            want = np.clip({"+": np.add, "-": np.subtract, ".*": np.multiply}[op](x, y), info.min, info.max)
            total += want.size
            got = value(js)
            if got.kind != kind or not np.array_equal(got.v, want):
                bad.append(f"{text}: {got.v}, NumPy {want}")
        self.assertGreater(total, 100)
        report(self, "arithmetic", bad, total)

    def test_functions(self):
        """The functions of single against NumPy's own float32 versions, within 4 ULP of single, as NumPy's are."""
        bad, total, worst = [], 0, 0
        names = {"asin": "arcsin", "acos": "arccos", "atan": "arctan", "asinh": "arcsinh", "acosh": "arccosh", "atanh": "arctanh"}
        for text, js in rows("functions"):
            m = re.fullmatch(r"(\w+)\(single\((\S+)\)\)", text)
            if not m:
                continue
            total += 1
            x = np.array([float(m[2])]).astype(np.float32)
            with np.errstate(over="ignore"):
                want = getattr(np, names.get(m[1], m[1]))(x)
            off = ulps32(value(js).v[0, 0], want[0])
            worst = max(worst, off)
            if off > 4:
                bad.append(f"{text}: {value(js).v}, NumPy {want}")
        report(self, "single functions", bad, total, f", at most {worst} ULP of single from NumPy")

    def test_documented(self):
        """Results that MATLAB's documentation prints."""
        known = {
            "int8(-100) * 3": Typed(np.array([[-128]], dtype=np.int8)),
            "int8(100) * 3": Typed(np.array([[127]], dtype=np.int8)),
            "int8(127) + 1": Typed(np.array([[127]], dtype=np.int8)),
            "idivide(int32([-2 2]), int32(3))": Typed(np.array([[0, 0]], dtype=np.int32)),
            "idivide(int32([-2 2]), int32(3), 'floor')": Typed(np.array([[-1, 0]], dtype=np.int32)),
            "idivide(int32([-2 2]), int32(3), 'ceil')": Typed(np.array([[0, 1]], dtype=np.int32)),
            "idivide(int32([-2 2]), int32(3), 'round')": Typed(np.array([[-1, 1]], dtype=np.int32)),
            "[int8(50); int16(5000)]": Typed(np.array([[50], [127]], dtype=np.int8)),
            "sum([intmax('int8') intmax('int8') intmin('int8')])": np.float64(126),
            "eps(single(5))": Typed(np.array([[2.0 ** -21]], dtype=np.float32)),
            "flintmax('single')": Typed(np.array([[2 ** 24]], dtype=np.float32)),
            "bitshift(uint8(255), 1)": Typed(np.array([[254]], dtype=np.uint8)),
        }
        seen = {t: js for c in CASES if c["fn"] == "documented" for t, js in zip(c["in"], c["out"])}
        self.assertEqual(set(seen), set(known))
        bad = [f"{t}: {seen[t]}" for t, want in known.items() if check(t, seen[t], ("value", "ans", want), oracle.tree(t))]
        report(self, "documented", bad, len(known))


if __name__ == "__main__":
    unittest.main()
