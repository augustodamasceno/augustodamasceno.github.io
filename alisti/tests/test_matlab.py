#!/usr/bin/env python3
"""
  Alisti Engine Tests

  Copyright (c) 2026, Augusto Damasceno.
  All rights reserved.

  SPDX-License-Identifier: BSD-2-Clause
"""

__author__ = "Augusto Damasceno"
__version__ = "0.1"
__copyright__ = "Copyright (c) 2026, Augusto Damasceno."
__license__ = "BSD-2-Clause"

# Checks the scripts of matlab.json against values written by hand, from what MATLAB R2026b Update 2 gave when the same
# lines were typed in its Command Window (alisti/full-revision-1.md, chapter 9). Nothing here is computed by oracle.py
# or by NumPy: these are the rules of the language and the conventions that Alisti takes from MATLAB (the shape an
# index gives, what an empty array gives, which calls are errors), and a reference written to the same rule as the
# engine cannot see them.
#
# Each row is a script, the variables it must leave (or ERROR, when MATLAB refuses it), and, for a row where Alisti
# still differs from MATLAB, the decision or finding of the review that will change it. Such a row must differ: when
# its fix lands the test fails until the mark is taken off, so no mark outlives its fault.

import unittest

import numpy as np

from common import Cell, Typed, load, objects, report, value, vulps

CASES = load("matlab")
ERROR = "error"
INF, NAN = np.inf, np.nan


def N(x):
    """One number."""
    return np.float64(x)


def R(*xs):
    """A row of doubles."""
    return np.array([xs], dtype=np.float64).reshape(1, len(xs))


def C(*xs):
    """A column of doubles."""
    return R(*xs).reshape(len(xs), 1)


def M(*rows):
    """A matrix of doubles, row by row."""
    return np.array(rows, dtype=np.float64)


def E(r, c):
    """An empty array of doubles."""
    return np.zeros((r, c))


def T(*rows):
    """Text, one row for each argument."""
    return np.array([list(r) for r in rows], dtype="<U1").reshape(len(rows) if rows[0] else 0, len(rows[0]))


def L(*xs):
    """A logical row, or a logical matrix from its rows."""
    return np.array(xs if isinstance(xs[0], list) else [xs], dtype=bool)


def S(text):
    """A string."""
    return np.array([[text]], dtype=object)


def I(kind, *xs):  # noqa: E743
    """A row of single or of an integer class."""
    return Typed(np.array([xs], dtype=np.float32 if kind == "single" else kind))


FORMS = [
    ("a = magic(2);", {"a": M([1, 3], [4, 2])}, None),
    ("for k = 1:0\nend\ns = size(k);", {"s": R(0, 0)}, None),
    ("assert('a');\nok = 1;", {"ok": N(1)}, None),
    ("x = [true false];\nx(2) = 5;", {"x": L(True, True)}, None),
    ("x = [];\nx(1) = 'a';\nc = class(x);", {"c": T("double"), "x": N(97)}, None),
    ("y = true && disp(1);", ERROR, None),
    ("a = mat2str('abc');", {"a": T("'abc'")}, None),
    ("s = size(max(zeros(0,0), [], 1));", {"s": R(0, 0)}, None),
    ("s = size(diff([1 2 4; 3 7 15], 2));", {"s": R(0, 3)}, None),
    ("a = sprintf('a%db');", {"a": T("a")}, None),
    ("a = [1 2]:5;", ERROR, None),
    ("a = conv([], [1 2]);", ERROR, None),
    ("a = bitand(uint8(7), 2.5);", ERROR, None),
    ("a = [gamma(-1), gamma(0), beta(0,0)];", {"a": R(INF, INF, NAN)}, None),
    ("a = factor(0);\nb = factor(1);", {"a": N(0), "b": N(1)}, None),
    ("a = nchoosek(3, 5);", ERROR, None),
    ("s = size(regexp('abc', 'x'));\nm = regexp('abc', 'x', 'match', 'once');\nt = size(m);\nc = class(m);", {"s": R(0, 0), "t": R(0, 0), "c": T("char")}, None),
    ("a = replace('abcd', {'ab', 'abc'}, {'X', 'Y'});", {"a": T("Xcd")}, None),
    ("[c, ia] = unique([3 1 3 1], 'stable', 'last');", {"c": R(3, 1), "ia": C(3, 4)}, None),
    ("a = num2str([1.5 2.25; 3 4]);", {"a": T("1.5        2.25", "  3           4")}, None),
    ("a = num2str(pi);\nb = num2str(0.1 + 0.2);\nc = num2str(123456789.123);\nd = num2str(-0);\ne = num2str([1 NaN Inf]);", {"a": T("3.1416"), "b": T("0.3"), "c": T("123456789.123"), "d": T("0"), "e": T("1  NaN  Inf")}, None),
    ("a = num2str(1+2i);\nb = num2str(single(0.1));", {"a": T("1+2i"), "b": T("0.1")}, None),
    ("a = sprintf('%d', 1.5);\nb = sprintf('%d %d|', 1);", {"a": T("1.500000e+00"), "b": T("1 ")}, None),
    ("a = strcmp('', sprintf(''));", {"a": L(False)}, None),
    ("a = 1 ./ cummax([-0 0]);", {"a": R(-INF, -INF)}, None),
    ("a = eps(realmax);", {"a": N(2.0 ** 971)}, None),
    ("a = sort([3 NaN 1], 'descend');", {"a": R(NAN, 3, 1)}, None),
    ("a = [int8(2.5), int8(-2.5), int8(200)];\nb = uint8(3) - uint8(5);\nc = int8(5) / int8(2);", {"a": I("int8", 3, -3, 127), "b": I("uint8", 0), "c": I("int8", 3)}, None),
    ("a = class(sum(int8([100 100])));\nb = class(single(1) + 1);", {"a": T("double"), "b": T("single")}, None),
    ("a = isreal(fft([1 1]));", {"a": L(True)}, None),
    ("a = [mod(5, 0), rem(5, 0), mod(-1, 3), mod(5, Inf), mod(-5, Inf)];", {"a": R(5, NAN, 2, 5, INF)}, None),
    ("a = [0^0, Inf^0, 0*Inf];", {"a": R(1, 1, NAN)}, None),
    ("a = numel(0:0.1:0.3);\nb = 2^3^2;", {"a": N(4), "b": N(64)}, None),
    ("a = sum([]);\nb = prod([]);\nc = mean([]);\nd = max([]);\ne = all([]);\nf = any([]);", {"a": N(0), "b": N(1), "c": N(NAN), "d": E(0, 0), "e": L(True), "f": L(False)}, None),
    ("a = size(sum(zeros(0,3)));\nb = size(max(zeros(0,3)));\nc = size(cumsum(zeros(0,3)));\nd = size(max(zeros(3,0)));", {"a": R(1, 3), "b": R(0, 3), "c": R(0, 3), "d": R(1, 0)}, None),
    ("a = size(zeros(0,3) * zeros(3,2));", {"a": R(0, 2)}, None),
    ("A = [1 2; 3 4; 5 6];\nA(:, :) = [];\ns = size(A);", {"s": R(0, 2)}, None),
    ("a = rank([NaN 1; 0 1]);", ERROR, None),
    ("x = 5;\ns = size(x([1;1]));\nr = [1 2 3];\nt = size(r([1;2]));\nc = [1; 2; 3];\nu = size(c([1 2]));", {"s": R(2, 1), "t": R(1, 2), "u": R(2, 1)}, None),
    ("a = [round(2.5), round(-2.5), round(0.5)];", {"a": R(3, -3, 1)}, "D18"),
    ("a = int2str(2.5);\nb = round(single(2.5));", {"a": T("3"), "b": I("single", 3)}, "D18"),
    ("a = linspace(1, 2, 1);", {"a": N(2)}, "D18"),
    ("a = [var(5), std(5), cov(5)];", {"a": R(0, 0, 0)}, "D18"),
    ("a = [any(NaN), all(NaN)];", {"a": L(False, True)}, "D18"),
    ("a = NaN^0;", {"a": N(NAN)}, "D18"),
    ("a = atan2(0, -0);", {"a": N(0)}, "D18"),
    ("a = hypot(Inf, NaN);", {"a": N(NAN)}, "D18"),
    ("a = str2double('1d3');\nb = str2double(5);", {"a": N(NAN), "b": N(NAN)}, "D18"),
    ("a = strcat('a ', \"b\");\nb = strcat({'a '}, 'b ');", {"a": S("ab"), "b": Cell(objects(1, 1, [T("a b")]))}, "D18"),
    ("a = isequal(@(x) x, @(x) x);\nb = isequal(\"a\", 1);", {"a": L(False), "b": L(False)}, "D18"),
    ("a = size(unique([]));\nb = size(union([], [2 1]));", {"a": R(0, 1), "b": R(2, 1)}, "D18"),
    ("a = mat2str(false(0,0));", {"a": T("[]")}, "D18"),
    ("a = isnan(expm([NaN 1; 0 1]));", {"a": L([True, True], [True, True])}, "D18"),
    ("a = quantile([1 2 Inf], 0.5);", {"a": N(2)}, "D18"),
    ("a = unwrap([0 NaN 7]);\nok = a(1) == 0 && isnan(a(2)) && abs(a(3) - 0.7168) < 5e-5;", {"ok": L(True)}, "D18"),
    ("[x, fv, flag] = fminbnd(@(x) x.^2, 2, 1);", {"x": E(0, 0), "flag": N(-2)}, "D18"),
    ("a = int8(2) .^ -1;", ERROR, "D18"),
    ("A = magic(3);\nA(1:3, 1:2) = [];", ERROR, "D18"),
    ("a = class(tic);", {"a": T("uint64")}, "D18"),
    ("x = 'a';\ns = size(x([1;1]));\nt = true;\nu = size(t([1;1]));", {"s": R(2, 1), "u": R(2, 1)}, "finding 13"),
    ("c = class(sort([true false]));", {"c": T("logical")}, "finding 14"),
    ("a = trapz([]);", {"a": N(0)}, "finding 27"),
]


def differs(js, want):
    """None when a script left what MATLAB leaves, or how it differs."""
    if want is ERROR:
        return None if js["error"] else "ran to the end, MATLAB gives an error"
    if js["error"]:
        return f"error {js['error']}"
    got = dict(js["vars"])
    for name, w in want.items():
        if name not in got:
            return f"no variable {name}"
        if vulps(value(got[name]), w) != 0:
            return f"{name} = {got[name]}, MATLAB {w!r}"
    return None


class Matlab(unittest.TestCase):
    def test_forms(self):
        self.assertEqual([c["in"] for c in CASES], [f[0] for f in FORMS], "matlab.test.js and FORMS must list the same scripts in the same order")
        bad, still = [], 0
        for c, (source, want, open_) in zip(CASES, FORMS, strict=True):
            why = differs(c["out"], want)
            if open_ is None and why:
                bad.append(f"{source!r}: {why}")
            elif open_ is not None and not why:
                bad.append(f"{source!r}: gives what MATLAB gives now, take the mark {open_!r} off")
            still += open_ is not None
        report(self, "MATLAB R2026b", bad, len(FORMS), f", {still} of them still differ and wait for their fix ({', '.join(sorted({f[2] for f in FORMS if f[2]}))})")


if __name__ == "__main__":
    unittest.main()
