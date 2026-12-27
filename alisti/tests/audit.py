#!/usr/bin/env python3
"""
  Alisti Audit

  Copyright (c) 2026, Augusto Damasceno.
  All rights reserved.

  SPDX-License-Identifier: BSD-2-Clause
"""

__author__ = "Augusto Damasceno"
__version__ = "0.1"
__copyright__ = "Copyright (c) 2026, Augusto Damasceno."
__license__ = "BSD-2-Clause"

# Writes alisti/AUDIT.md: every case of the batteries where Alisti and NumPy give different doubles, with the
# exact value and which side is right.
#
# The exact value comes from exact.py: mpmath with 400 bits, rounded once to a double, and the same double from MPFR.
# Needs numpy, mpmath and gmpy2. Run after run_js.py:  python3 alisti/tests/audit.py

import copy
import json
import sys

import warnings
from fractions import Fraction

import numpy as np

import oracle
from common import TESTS, dec, load, ulps, value as decode, vulps
from exact import correct, error_ulps, to_double, true_value

OUT = TESTS.parent / "AUDIT.md"

# Alisti name (MATLAB's) -> NumPy name. nthroot has no NumPy twin: it has a section of its own.
NUMPY_NAME = {
    "sin": "sin", "cos": "cos", "tan": "tan", "asin": "arcsin", "acos": "arccos", "atan": "arctan",
    "sinh": "sinh", "cosh": "cosh", "tanh": "tanh", "asinh": "arcsinh", "acosh": "arccosh", "atanh": "arctanh",
    "exp": "exp", "expm1": "expm1", "log": "log", "log10": "log10", "log2": "log2", "log1p": "log1p",
    "sqrt": "sqrt", "abs": "abs", "floor": "floor", "ceil": "ceil", "round": "round",
    "atan2": "arctan2", "hypot": "hypot",
}


def fmt(x):
    """Shortest text that reads back as x, as Python and NumPy write it. A vector as [a b c], a matrix as
    [a b; c d]."""
    if isinstance(x, np.ndarray) and x.ndim == 2:
        return "[" + "; ".join(" ".join(fmt(v) for v in row) for row in x) + "]"
    if isinstance(x, np.ndarray):
        return "[" + " ".join(fmt(v) for v in x) + "]"
    x = float(x)
    return repr(x) if np.isfinite(x) else ("nan" if np.isnan(x) else ("inf" if x > 0 else "-inf"))


def err_text(e):
    return "inf" if e == float("inf") else f"{e:.3f}"


# Functions -------------------------------------------------------------------------------------------------------

# The reference of the lines takes Alisti's own steps for these (numeric_ref.py). Here they are NumPy's functions.
NUMPY_OWN = {"tanh": np.tanh}

# Where MATLAB and NumPy differ only by convention, Alisti follows MATLAB, and so does the reference (numeric_ref.py).
# These are NumPy's own functions, to count the cases of each convention.
CONVENTION = {"round": lambda x, n=0: np.round(x, int(n)), "atan2": np.arctan2, "hypot": np.hypot}


# Values that follow MATLAB's own rule -----------------------------------------------------------------------------

def _shown(v):
    """A value of the reference or of NumPy as text: fmt for real values, each part for complex ones."""
    if isinstance(v, str):
        return v
    a = np.asarray(v)
    if a.dtype.kind == "U":
        return "'" + "".join(a.reshape(-1)) + "'"
    if a.dtype.kind in "iu":
        return str(a.reshape(-1)[0]) if a.size == 1 else "[" + " ".join(str(x) for x in a.reshape(-1)) + "]"
    if a.dtype.kind == "c":
        one = lambda z: fmt(z.real) + (" - " if np.signbit(z.imag) and not np.isnan(z.imag) else " + ") + fmt(abs(z.imag)) + "i"
        return one(a.reshape(-1)[0]) if a.size == 1 else "[" + ", ".join(one(z) for z in a.reshape(-1)) + "]"
    a = a.astype(np.float64)
    return fmt(a.reshape(-1)[0]) if a.size == 1 else fmt(a if a.ndim == 2 and a.shape[0] > 1 else a.reshape(-1))


def _linspace_example():
    """The first small linspace whose values differ from numpy.linspace."""
    for n in range(3, 40):
        for a, b in ((0.0, 1.0), (0.0, 0.3), (1.0, 2.0), (0.1, 0.7), (-1.0, 2.0)):
            ours = oracle.linspace_ref(a, b, n)
            theirs = np.linspace(a, b, n)
            k = np.flatnonzero(ours != theirs)
            if k.size:
                return f"x = linspace({fmt(a)}, {fmt(b)}, {n});\nr = x({k[0] + 1})", lambda: theirs[k[0]]
    return None


def matlab_rules():
    """The lines of the section on the values that follow a rule of MATLAB's own. Each row: the rule, how many calls
    typed in MATLAB R2026b it stands on (matlab_ranges.json and matlab_values.json), one example, its value by the
    reference of the tests (which test_ranges.py and test_values.py hold to MATLAB's answers) and NumPy's value."""
    ranges = json.loads((TESTS / "matlab_ranges.json").read_text(encoding="utf-8"))["cases"]
    groups = {}
    for group, _source, _text in json.loads((TESTS / "matlab_values.json").read_text(encoding="utf-8"))["cases"]:
        groups[group] = groups.get(group, 0) + 1
    line = sum(1 for c in ranges if "linspace" in c[0])
    none = "NumPy has no such function"
    lin = _linspace_example()
    rows = [
        ("`a:s:b`", len(ranges) - line, "x = 0:0.1:0.3;\nr = x(3)", lambda: np.arange(0, 0.35, 0.1)[2]),
        ("`linspace`", line, *(lin or ("r = linspace(0, 1, 3)", lambda: np.linspace(0, 1, 3)))),
        ("The count of `linspace` and `logspace`", groups.pop("linspace and logspace: the count"), "r = linspace(1, 2, 2.5)", lambda: np.linspace(1, 2, 2.5)),
        ("`for k = a:s:b`", groups.pop("for over a range"), "for k = -1:0.1:1, r = k; if k > 0, break, end, end", lambda: np.arange(-1, 1.05, 0.1)[11]),
        ("`mod` and `rem`", groups.pop("mod and rem") + groups.pop("mod and rem of single"), "r = mod(0.3, 0.1)", lambda: np.mod(0.3, 0.1)),
        ("`gradient`", groups.pop("gradient"), "r = gradient([0 1 9], [0 1 3])", lambda: np.gradient(np.array([0.0, 1, 9]), np.array([0.0, 1, 3]))),
        ("`polyval`", groups.pop("polyval"), "r = polyval([1 2], Inf)", lambda: np.polyval([1.0, 2.0], np.inf)),
        ("`histcounts` and `histogram`", groups.pop("histcounts: edges"), "[n, r] = histcounts([1 2 2 3 5], 3)", lambda: np.histogram([1.0, 2, 2, 3, 5], 3)[1]),
        ("`inv` and `\\` of a singular matrix", groups.pop("inv and \\ of a singular matrix"), "r = inv([1 2; 2 4])", lambda: np.linalg.inv(np.array([[1.0, 2], [2, 4]]))),
        ("`cond` of a singular matrix", groups.pop("cond of a singular matrix"), "r = cond(0, 1)", lambda: np.linalg.cond(np.array([[0.0]]), 1)),
        ("Complex functions: `NaN` and the side of the cut", groups.pop("complex functions: NaN and the side of the cut"), "r = atanh(-2)", lambda: np.arctanh(np.complex128(-2))),
        ("Complex arithmetic with `Inf` and `NaN`", groups.pop("complex arithmetic with Inf and NaN"), "r = Inf * 1i", lambda: np.complex128(np.inf) * np.complex128(1j)),
        ("`rng`, `rand` and `randi`", groups.pop("rng, rand and randi"), "rng(0);\nr = rand(1, 2)", lambda: np.random.RandomState(0).random_sample(2)),
        ("`int64` and `uint64` of a typed whole number", groups.pop("int64 and uint64 of a typed whole number"), "r = int64(9007199254740993)", lambda: np.float64(9007199254740993).astype(np.int64)),
        ("`trapz` and `cumtrapz` with `Inf`", groups.pop("trapz and cumtrapz with Inf"), "r = trapz([1 Inf 3i])", lambda: np.trapezoid(np.array([1, np.inf, 3j]))),
        ("`fft` and `ifft` with `NaN`", groups.pop("fft and ifft with NaN"), "r = abs(fft([1 NaN]))", lambda: np.abs(np.fft.fft([1.0, np.nan]))),
        ("`beta`, `poisspdf` and `binopdf` with `Inf`", groups.pop("beta, poisspdf and binopdf with Inf"), "r = beta(Inf, 1)", none),
        ("`evalfr` at a pole, `Inf` and `NaN`", groups.pop("evalfr at a pole, Inf and NaN"), "r = evalfr(tf(1, [1 -1]), 1)", none),
        ("`lsim`: hold or lines", groups.pop("lsim: hold or lines"), "r = lsim(tf(1, [1 1]), [0 1 1 1], 0:3)", none),
        ("`tf`: nothing in the numerator", groups.pop("tf: nothing in the numerator"), None, none),
        ("The tokens of `regexp` and `regexprep`", groups.pop("regexp and regexprep: tokens"), None, none),
        ("`residue` with `k`", groups.pop("residue with k"), None, none),
    ]
    texts = sum(groups.pop(g) for g in list(groups) if g.startswith("sprintf: "))
    rows += [
        ("`sprintf`: empty values, `%s` with numbers, flags, escapes", texts, "r = sprintf('%s,%+x,%.0d', [72 105], 255, 0)", none),
        ("`num2str` of a number and of a matrix", groups.pop("num2str: text of a number and of a matrix"), "r = num2str(1e16)",
         lambda: np.format_float_positional(1e16, trim="-")),
        ("`num2str(A, format)`", groups.pop("num2str(A, format): the passes of the format"), "r = num2str([1 10 100], '%d,')", none),
        ("`string` of numbers", groups.pop("string: the text of each number"), "r = char(string(complex(1, 0)))", lambda: str(np.complex128(1))),
        ("`mat2str`", groups.pop("mat2str: the code of a value"), "r = mat2str([1+2i -0])", lambda: np.array2string(np.array([1 + 2j, -0.0]))),
    ]
    # Sizes and classes: the rule is MATLAB's, and NumPy has another one or none.
    rows += [
        ("Empty pieces in `[ ]`", groups.pop("empty pieces in [ ]"), "r = size([zeros(1,0), zeros(0,3)])",
         lambda: np.array(np.hstack([np.zeros((1, 0)), np.zeros((0, 3))]).shape, dtype=np.float64)),
        ("Cells and strings in `[ ]`", groups.pop("cells and strings in [ ]"), "r = size([{1}, ''])", none),
        ("`find`: sizes and classes", groups.pop("find: sizes and classes"), "r = size(find(0))",
         lambda: np.array(np.flatnonzero(np.array([[0.0]])).reshape(1, -1).shape, dtype=np.float64)),
        ("`diff` of one value", groups.pop("diff of one value"), "r = size(diff(5))", lambda: np.array(np.diff(np.array([[5.0]])).shape, dtype=np.float64)),
        ("`movmean` with `'Endpoints', 'discard'`", groups.pop("movmean with Endpoints discard"), "r = size(movmean(5, 3, 'Endpoints', 'discard'))", none),
        ("`extractBetween` with nothing found", groups.pop("extractBetween with nothing found"), "r = size(extractBetween('abc', 'x', 'y'))", none),
        ("`conv` and `conv2` with an empty value", groups.pop("conv and conv2 with an empty value"), "r = conv(zeros(1,0), [1 2])",
         lambda: np.convolve(np.zeros(0), np.array([1.0, 2.0]))),
        ("`trapz` and `cumtrapz` with no values", groups.pop("trapz and cumtrapz with no values"), "r = trapz([])", lambda: np.trapezoid(np.zeros((0, 0)))),
        ("Logical values that stay logical", groups.pop("logical values stay logical"), "r = median([true false])", lambda: np.median(np.array([True, False]))),
        ("`mode` with `NaN`", groups.pop("mode: NaN and lanes with no value"), "[m, r] = mode([NaN NaN])", none),
        ("`freqz` and `xcorr`: rows and columns", groups.pop("freqz and xcorr: rows and columns"), "r = size(xcorr(5, [1 2 3]))", none),
        ("`strrep` with a string", groups.pop("strrep with a string"), "r = isstring(strrep('abc', 'b', \"X\"))", none),
    ]
    # Words and forms of the data functions: NumPy has the nan functions, with other values where nothing is left.
    rows += [
        ("`'all'` in the place of the dimension", groups.pop("all in the place of the dimension"), "r = size(max(zeros(0, 3), [], 'all'))",
         lambda: np.array(np.max(np.zeros((0, 3))).shape, dtype=np.float64)),
        ("`'omitnan'` and `'includenan'`", groups.pop("omitnan and includenan"), "r = var([NaN 5], 'omitnan')",
         lambda: np.nanvar(np.array([np.nan, 5.0]), ddof=1)),
        ("`cat`", groups.pop("cat"), "r = size(cat(1, [], [1 2]))",
         lambda: np.array(np.concatenate([np.zeros((0, 0)), np.array([[1.0, 2.0]])], axis=0).shape, dtype=np.float64)),
        ("`deal`", groups.pop("deal"), "[a, r] = deal(7)", none),
        ("`ndims`", groups.pop("ndims"), "r = ndims(5)", lambda: np.float64(np.ndim(5.0))),
        ("`find(X, n, 'last')`", groups.pop("find with first and last"), "r = find([0 1 1 1], 2, 'last')", none),
        ("`interp1(v, xq)`", groups.pop("interp1 with two values"), "r = interp1([10 20 30], 0)",
         lambda: np.interp(0.0, np.array([1.0, 2.0, 3.0]), np.array([10.0, 20.0, 30.0]))),
        ("`rng default`", groups.pop("rng default"), "rng default\nr = rand", lambda: np.random.RandomState(0).random_sample()),
    ]
    groups.pop("next to what MATLAB refuses", None)
    rows += [(f"{name}", count, None, none) for name, count in groups.items()]
    out = ["## Values that follow MATLAB's own rule", "",
           "For these MATLAB has a rule of its own for the value, which NumPy does not share: the last bit of a range, the bins",
           "of a histogram, what a function gives for `Inf`, the size and the class of an empty result. Alisti follows MATLAB. Each rule was found by typing calls in MATLAB",
           "R2026b and fitting a rule to what it printed. `tests/matlab_ranges.json` and `tests/matlab_values.json` hold the calls",
           "and MATLAB's answers, and `test_ranges.py` and `test_values.py` compare Alisti with every one. The references of the",
           "other tests take the same rule, so these cases are left out of the tables below. One example of each, where NumPy",
           "has the function:", "",
           "| Rule | Calls typed in MATLAB | Example | Alisti, as MATLAB | NumPy |",
           "|------|----------------------:|---------|-------------------|-------|"]
    for name, count, source, theirs in rows:
        ours = ""
        if source:
            _log, error, names = oracle.run_program(source)
            ours = f"error `{error[0]}`" if error else "`" + _shown(decode_free(names["r"])) + "`"
        if callable(theirs):
            try:
                with np.errstate(all="ignore"), warnings.catch_warnings():
                    warnings.simplefilter("ignore")
                    theirs = "`" + _shown(theirs()) + "`"
            except Exception as e:  # NumPy refuses the call
                theirs = "error: " + type(e).__name__
        shown = "" if not source else "`" + source.replace("\n", " ") + "`"
        out.append(f"| {name} | {count} | {shown} | {ours} | {theirs} |")
    out.append("")
    return out + matlab_refused()


def matlab_refused():
    """The lines of the section on the calls MATLAB stops at: each group of matlab_refused.json, how many calls typed
    in MATLAB R2026b it has, one of them, and the error Alisti stops with (refused.json)."""
    codes = {c["in"]: (c["out"]["error"] or {}).get("error") for c in load("refused")}
    groups = {}
    for group, source, _ident in json.loads((TESTS / "matlab_refused.json").read_text(encoding="utf-8"))["cases"]:
        groups.setdefault(group, []).append(source)
    out = ["## Calls that MATLAB refuses", "",
           "Code that runs in Alisti must run in MATLAB, so Alisti stops where MATLAB stops. NumPy takes most of these: it",
           "counts `True` as 1, and has no rule for the text of MATLAB. `tests/matlab_refused.json` holds the calls, each typed",
           "in MATLAB R2026b, where it ended in an error, and `test_refused.py` checks that Alisti stops at every one.", "",
           "| What MATLAB refuses | Calls typed in MATLAB | Example | Alisti |",
           "|---------------------|----------------------:|---------|--------|"]
    for group, sources in groups.items():
        source = min(sources[:12], key=len)
        ours = f"error `{codes[source]}`" if codes.get(source) else "a result"
        out.append(f"| {group[0].upper() + group[1:]} | {len(sources)} | `{source}` | {ours} |")
    out.append("")
    return out


def decode_free(v):
    """A value of oracle.py as an array: the array of a typed value, the value itself for any other."""
    return v.v if hasattr(v, "v") else v


def audit_functions():
    cases = [c for c in load("functions") if c["fn"] in NUMPY_NAME]
    rows, totals = [], {}
    with np.errstate(all="ignore"):
        for c in cases:
            name = c["fn"]
            args = [dec(a) for a in c["in"]]
            js = dec(c["out"])
            npv = np.float64(NUMPY_OWN.get(name, oracle.FUNCTIONS[name])(*args))
            t = totals.setdefault(name, {"cases": 0, "differ": 0, "js_ok": 0, "np_ok": 0, "checked": 0, "convention": 0, "examples": []})
            t["cases"] += 1
            if name in CONVENTION and ulps(js, npv) == 0:
                pure = np.float64(CONVENTION[name](*args))
                if ulps(js, pure):
                    t["convention"] += 1
                    shown = [", ".join(fmt(a) for a in e[0]) for e in t["examples"]]
                    if len(shown) < 4 and ", ".join(fmt(a) for a in args) not in shown:
                        t["examples"].append((args, js, pure))
            v = true_value(name, args)
            if v is not None:
                t["checked"] += 1
                t["js_ok"] += correct(js, v)
                t["np_ok"] += correct(npv, v)
            if ulps(js, npv) == 0:
                continue
            t["differ"] += 1
            if v is None:
                rows.append((name, args, js, npv, None, None, None, "special"))
                continue
            right = to_double(v)
            ej, en = error_ulps(js, v), error_ulps(npv, v)
            if correct(js, v):
                verdict = "Alisti"
            elif correct(npv, v):
                verdict = "NumPy"
            else:
                verdict = "neither"
            rows.append((name, args, js, npv, right, ej, en, verdict))
    return rows, totals


# numpy.power with one exponent -----------------------------------------------------------------------------------

POWER_CONVENTION = []


def audit_power():
    """Cases of the pow battery where numpy.power(x, y) on two scalars differs from Alisti.

    The batteries compare pow with x ** y on NumPy doubles, the C pow, and match it in every case. numpy.power with a
    scalar exponent takes a shortcut for some exponents (see arithmetic.js), so it is checked here on its own.
    """
    rows = []
    with np.errstate(all="ignore"):
        for c in load("arithmetic"):
            if c["fn"] != "pow":
                continue
            x, y = (dec(a) for a in c["in"])
            js, npv, c_pow = dec(c["out"]), np.power(x, y), x ** y
            if (np.isnan(x) or np.isnan(y)) and not np.isnan(npv):
                # MATLAB's convention: a NaN on either side gives NaN, where C's pow gives 1 for 1 ^ NaN and NaN ^ 0.
                POWER_CONVENTION.append((x, y, js, npv))
                continue
            if ulps(js, npv):
                rows.append((x, y, js, npv, c_pow))
    return rows


# nthroot -----------------------------------------------------------------------------------------------------------

def audit_nthroot():
    """nthroot against the exact value, and nthroot(x, 3) against numpy.cbrt, NumPy's nearest function."""
    stats = {"cases": 0, "whole": 0, "whole_ok": 0, "other": 0, "other_ok": 0, "worst": 0.0, "cube": 0}
    rows = []
    with np.errstate(all="ignore"):
        for c in load("functions"):
            if c["fn"] != "nthroot":
                continue
            x, n = (dec(a) for a in c["in"])
            js = dec(c["out"])
            stats["cases"] += 1
            v = true_value("nthroot", [x, n])
            if v is not None:
                key = "whole" if n == np.floor(n) else "other"
                stats[key] += 1
                stats[key + "_ok"] += correct(js, v)
                stats["worst"] = max(stats["worst"], error_ulps(js, v))
            if n != 3:
                continue
            stats["cube"] += 1
            npv = np.cbrt(x)
            if ulps(js, npv) == 0:
                continue
            if v is None:
                rows.append((x, js, npv, None, None, None, "special"))
                continue
            verdict = "Alisti" if correct(js, v) else "NumPy" if correct(npv, v) else "neither"
            rows.append((x, js, npv, to_double(v), error_ulps(js, v), error_ulps(npv, v), verdict))
    return rows, stats


# Engine ----------------------------------------------------------------------------------------------------------

def _exact_function(name, fallback):
    """name rounded correctly. Inputs that are not finite, or results that are not real, go through NumPy."""
    def run(*args):
        args = [np.float64(a) for a in args]
        v = true_value(name, args)
        return fallback(*args) if v is None else to_double(v)
    return run


def audit_engine():
    """Lines where engine.js and the NumPy oracle differ, and the same line with every function rounded correctly."""
    kept = dict(oracle.FUNCTIONS)
    numpy_functions = {**kept, **NUMPY_OWN}
    exact_functions = {n: _exact_function(n, f) for n, f in numpy_functions.items()}

    def value(node, names, functions):
        oracle.FUNCTIONS.clear()
        oracle.FUNCTIONS.update(functions)
        try:
            # A deep copy: the random generator in names must give the same draws to each run.
            return oracle.run(node, copy.deepcopy(names))[1]
        except oracle.EngineError:
            return None

    rows = []
    try:
        for c in load("engine"):
            if c["fn"] == "evaluate":
                (text, ans), js = c["in"], c["out"]
                lines = [(text, js, {} if ans is None else {"ans": decode(ans)})]
            elif c["fn"] == "session":
                lines, names = [], {}
                for text, js in zip(c["in"], c["out"]["outs"]):
                    lines.append((text, js, copy.deepcopy(names)))
                    node = oracle.tree(oracle.command(text))
                    if node is not None:
                        try:
                            oracle.FUNCTIONS.clear()
                            oracle.FUNCTIONS.update(numpy_functions)
                            oracle.run(node, names)
                        except oracle.EngineError:
                            pass
            else:
                continue
            for text, js, names in lines:
                node = oracle.tree(oracle.command(text))
                if node is None:
                    continue
                if node[0] == "quiet":
                    node = node[1]
                    js = js.get("out") if isinstance(js, dict) else js
                if isinstance(js, dict):
                    if "value" not in js:
                        continue
                    js = js["value"]
                npv = value(node, names, numpy_functions)
                # plot draws lines from values that other lines check; it has no value of its own.
                if npv is None or isinstance(npv, list) or vulps(decode(js), npv) == 0:
                    continue
                exact = value(node, names, exact_functions)
                rows.append((text, decode(js), npv, exact, sorted(oracle.functions_in(node))))
    finally:
        oracle.FUNCTIONS.clear()
        oracle.FUNCTIONS.update(kept)
    return rows


# Matrix product --------------------------------------------------------------------------------------------------

def audit_matmul():
    """Values of A * B in the matrix battery where Alisti (Dot2) and numpy.matmul (BLAS) differ, with the exact dot
    product rounded once. Returns the rows and counts."""
    rows, stats = [], {"values": 0, "differ": 0, "js_ok": 0, "np_ok": 0, "checked": 0}
    for c in load("matrix"):
        if c["fn"] != "matmul" or (isinstance(c["out"], dict) and "error" in c["out"]):
            continue
        a, b = (np.atleast_2d(decode(v)) for v in c["in"][1:])
        js = np.atleast_2d(decode(c["out"]))
        with np.errstate(all="ignore"):
            npv = np.atleast_2d(np.matmul(a, b))
        for i in range(js.shape[0]):
            for j in range(js.shape[1]):
                stats["values"] += 1
                right = oracle.dot_exact(a[i, :], b[:, j])
                if right is not None:
                    stats["checked"] += 1
                    stats["js_ok"] += ulps(js[i, j], right) == 0
                    stats["np_ok"] += ulps(npv[i, j], right) == 0
                if ulps(js[i, j], npv[i, j]) == 0:
                    continue
                stats["differ"] += 1
                if right is None:
                    verdict = "special"
                elif ulps(js[i, j], right) == 0:
                    verdict = "Alisti"
                elif ulps(npv[i, j], right) == 0:
                    verdict = "NumPy"
                else:
                    verdict = "neither"
                rows.append((a[i, :], b[:, j], js[i, j], npv[i, j], right, verdict))
    return rows, stats


# Report ----------------------------------------------------------------------------------------------------------

WHY = {
    "tanh": """\
`tanh` in Alisti is its own (`src/special.js`): `expm1`, then a quotient whose rounding errors are put back.
`Math.tanh` from V8 gives the same doubles as glibc's `tanh`, and both are 2 ULP from the exact value in about 1
case in 200. NumPy 2.5.5 does not call glibc here. On x86-64 with AVX2 and FMA it runs its own SIMD `tanh`,
converted from Intel's SVML (`simd_tanh_f64` in
[`loops_hyperbolic.dispatch.cpp.src`](https://github.com/numpy/numpy/blob/v2.5.5/numpy/_core/src/umath/loops_hyperbolic.dispatch.cpp.src)).
Alisti's and NumPy's are each within 1 ULP of the exact value, so they can be 2 ULP from each other. Lines and
scripts that call `tanh` are checked against the same steps in Python (`numeric_ref.tanh1`), bit for bit.""",
}
CBRT = """\
`numpy.cbrt` calls the C `cbrt` (`#define npy_cbrt cbrt` in `numpy/_core/include/numpy/npy_math.h`), which is
glibc's. glibc 2.41 lists the maximum error of its `cbrt` as 4 ULP on x86-64
([`sysdeps/x86_64/fpu/libm-test-ulps`](https://github.com/bminor/glibc/blob/glibc-2.41/sysdeps/x86_64/fpu/libm-test-ulps)).
Alisti works out `nthroot` itself: `pow` for a first value, then one Newton step with the power in double-double
(about 100 bits), so the result is the exact root rounded once. The comment on `nthroot` in `src/functions.js` has the
details. The clearest case is a perfect cube: the cube root of `-421875000` is exactly `-750`. NumPy gives
`-750.0000000000002`."""


MATMUL = """\
`numpy.matmul` hands the product to BLAS (OpenBLAS in the NumPy wheels). BLAS picks the order of the sums, the
block sizes and the use of FMA for the machine it runs on, so its last bit changes from one CPU to another and is
not a reference anyone can repeat. Alisti uses Dot2 (Ogita, Rump and Oishi, "Accurate sum and dot product",
SIAM J. Sci. Comput. 26(6), 2005): every product and every sum keeps its rounding error, and the errors are added
at the end. That is as accurate as working in twice the precision and rounding once. `test_matrix.py` checks Dot2
step by step and against the exact dot product (fractions), and it is within 1 ULP of it wherever the sum does not
cancel almost completely. The table below lists every value where NumPy, on the machine that made this file, gives
another double, and the exact value rounded once.

Rows marked special have a product past the largest double, or an infinity or NaN in A or B. There is no exact
value. Alisti adds the rounded products in order, as a plain C loop does, so `inf + -inf` gives `nan`. BLAS with
FMA computes `x * y + s` with a single rounding, so a product that overflows on its own can still give `-inf`
there. Neither answer is more right than the other."""


def _lane_text(lane):
    shown = ", ".join(fmt(x) for x in lane[:10])
    return f"[{shown}]" if len(lane) <= 10 else f"[{shown}, ...] ({len(lane)} values)"


def audit_data():
    """max and min in the data battery: the lanes where Alisti's value has another sign of zero than numpy.nanmax
    (nanmin), and the lanes where its index differs from numpy.nanargmax (nanargmin) + 1."""
    cases = load("data")
    inputs = {c["in"][0]: c["out"] for c in cases if c["fn"] == "input"}
    rows = []
    for c in cases:
        if c["fn"] not in ("max", "min"):
            continue
        a = decode(inputs[c["in"][1]])
        a = np.asarray(a, dtype=np.float64).reshape(1, 1) if np.ndim(a) == 0 else a
        axis = c["in"][2] - 1
        if a.shape[axis] == 0:
            continue
        vals, idx = (np.asarray(decode(v), dtype=np.float64).reshape(-1) for v in c["out"])
        nanf, nanargf = (np.nanmax, np.nanargmax) if c["fn"] == "max" else (np.nanmin, np.nanargmin)
        allnan = np.all(np.isnan(a), axis=axis)
        with np.errstate(all="ignore"), warnings.catch_warnings():
            warnings.simplefilter("ignore", RuntimeWarning)
            npv = nanf(a, axis=axis)  # as test_data.py: the whole matrix along axis
        npi = nanargf(np.where(allnan[None, :] if axis == 0 else allnan[:, None], 0.0, a), axis=axis) + 1
        lanes = a.T if axis == 0 else a
        for k, lane in enumerate(lanes):
            if allnan[k]:
                continue
            if ulps(vals[k], npv[k]) or idx[k] != npi[k]:
                rows.append((c["fn"], c["in"][2], _lane_text(lane), vals[k], int(idx[k]), npv[k], int(npi[k])))
    # The same lane often comes back in several cases: list it once.
    seen, once = set(), []
    for r in rows:
        k = (r[0], r[1], r[2], fmt(r[3]), r[4], fmt(r[5]), r[6])
        if k not in seen:
            seen.add(k)
            once.append(r)
    return once


def write(func_rows, totals, power_rows, root_rows, root_stats, engine_rows, mm_rows, mm_stats, data_rows):
    out = []
    w = out.append
    w("# Alisti audit: where NumPy and Alisti differ")
    w("")
    w("Every case of the test batteries where Alisti and NumPy give a different double, with the exact value.")
    w("Made by `alisti/tests/audit.py` from the `tests/*.json` files. Do not edit by hand.")
    w("")
    w("Alisti's functions and arrays have the same interface as MATLAB's, and NumPy's results. So it is checked against NumPy, and this file")
    w("lists where the two differ. Where MATLAB and NumPy differ only by convention, Alisti follows MATLAB: a tie of")
    w("`round` goes away from 0 (`round(2.5)` is `3`, `numpy.round` gives `2`), `atan2` of two zeros is `0`, and")
    w("`hypot` with a NaN is NaN. Those cases have a section of their own and are left out of the other tables. So do the")
    w("values where MATLAB has a rule of its own, such as the last bit of `a:s:b`.")
    w("")
    w("## How the exact value is found")
    w("")
    w("Each function is computed with [mpmath](https://mpmath.org/) at 400 bits, from the same input double.")
    w("That value is rounded once to the nearest double, ties to even. This is the correctly rounded result")
    w("that IEEE 754-2019 (section 9.2) recommends for these functions. The error of each side is")
    w("`|result - exact| / ULP`. An error of 0.5 ULP or less means the result is the correctly rounded one.")
    w("")
    w("A second library checks every exact value: [MPFR](https://www.mpfr.org/), through gmpy2. MPFR rounds each")
    w("function correctly to the precision asked, and its authors prove it for every function")
    w("([algorithms](https://www.mpfr.org/algorithms.pdf)). Asked for a double, it gives the correctly rounded double.")
    w("When mpmath and MPFR give another double, the tests stop.")
    w("")
    w("`+ - * /`, `sqrt`, `abs`, `floor`, `ceil` and `round` have one right answer under IEEE 754.")
    w("`round(x, n)` follows `numpy.round(x, n)` step by step. Alisti gives the same double as NumPy for all of them,")
    w("in every case but the ties of `round`.")
    w("")

    n_cases = sum(t["cases"] for t in totals.values())
    n_diff = len(func_rows)
    w("## Summary")
    w("")
    w(f"The function battery has {n_cases} cases over the {len(totals)} functions with a NumPy twin. "
      f"Alisti and NumPy differ in {n_diff} of them.")
    w("")
    w("Correctly rounded counts only the cases with finite, nonzero inputs and a real result. For zero, inf and nan")
    w("C11 Annex F fixes the result, and Alisti gives the same double as NumPy in all of them but MATLAB's conventions.")
    w("")
    w("| Function | Cases | Differ from NumPy | Alisti correctly rounded | NumPy correctly rounded |")
    w("|----------|------:|------------------:|-------------------------:|------------------------:|")
    for name in NUMPY_NAME:
        t = totals[name]
        w(f"| `{name}` | {t['cases']} | {t['differ']} | {t['js_ok']} of {t['checked']} | {t['np_ok']} of {t['checked']} |")
    w("")

    for text in matlab_rules():
        w(text)
    w("## Conventions that follow MATLAB")
    w("")
    w("In these cases of the battery Alisti gives MATLAB's value, which is not NumPy's. The reference of the tests")
    w("(`numeric_ref.py`) writes each rule with NumPy's functions, and `test_functions.py` checks that every other case")
    w("is NumPy's own function bit for bit.")
    w("")
    w("| Function | Cases of the convention | Input | Alisti, as MATLAB | NumPy |")
    w("|----------|------------------------:|-------|-------------------|-------|")
    for name in CONVENTION:
        t = totals[name]
        for k, (args, js, pure) in enumerate(t["examples"]):
            inp = ", ".join(fmt(a) for a in args)
            w(f"| {('`' + name + '`') if k == 0 else ''} | {t['convention'] if k == 0 else ''} | `{inp}` | `{fmt(js)}` | `{fmt(pure)}` |")
    shown = []
    for x, y, js, npv in POWER_CONVENTION:
        if (fmt(x), fmt(y)) not in shown and len(shown) < 4:
            w(f"| {'`^`' if not shown else ''} | {len(POWER_CONVENTION) if not shown else ''} | `{fmt(x)}, {fmt(y)}` | `{fmt(js)}` | `{fmt(npv)}` |")
            shown.append((fmt(x), fmt(y)))
    w("")
    w("The same holds for complex values: `z ^ 0` with a NaN in `z` is NaN, and the `angle` of a zero is 0 for any")
    w("signs of its parts. The table of `complex.js` counts them in a column of their own.")
    w("")

    verdicts = {}
    for r in func_rows:
        verdicts.setdefault(r[0], {}).setdefault(r[7], 0)
        verdicts[r[0]][r[7]] += 1
    w("The next table counts, in the cases that differ, which side gives the correctly rounded value.")
    w("")
    w("| Function | Alisti | NumPy | Neither | Special inputs |")
    w("|----------|-------:|------:|--------:|---------------:|")
    for name, v in verdicts.items():
        w(f"| `{name}` | {v.get('Alisti', 0)} | {v.get('NumPy', 0)} | {v.get('neither', 0)} | {v.get('special', 0)} |")
    w("")
    js_closer = sum(1 for r in func_rows if r[5] is not None and r[5] < r[6])
    np_closer = sum(1 for r in func_rows if r[5] is not None and r[6] < r[5])
    w(f"Closer to the exact value: Alisti in {js_closer} cases, NumPy in {np_closer}.")
    w("")

    for name in verdicts:
        rows = [r for r in func_rows if r[0] == name]
        w(f"## `{name}`")
        w("")
        if name in WHY:
            w(WHY[name])
            w("")
        v = verdicts[name]
        lost = v.get("NumPy", 0) + v.get("neither", 0)
        if lost:
            w(f"Alisti is not always the correct one. In {v.get('NumPy', 0)} cases NumPy gives the correctly rounded")
            w(f"value and Alisti does not, and in {v.get('neither', 0)} neither does. Those rows are marked below.")
            w(f"Alisti keeps `Math.{name}` because it is correctly rounded in more cases than NumPy and never more than")
            w(f"{err_text(max(r[5] for r in rows if r[5] is not None))} ULP off in this battery.")
        else:
            w(f"In every one of these {len(rows)} cases, Alisti gives the correctly rounded value and NumPy does not.")
        w("")
        w(f"| Input | Alisti | NumPy (`numpy.{NUMPY_NAME[name]}`) | Exact, rounded | Alisti error (ULP) | NumPy error (ULP) | Correct |")
        w("|-------|--------|-------|----------------|-------------------:|------------------:|---------|")
        for _, args, js, npv, right, ej, en, verdict in rows:
            inp = ", ".join(fmt(a) for a in args)
            if verdict == "special":
                w(f"| `{inp}` | `{fmt(js)}` | `{fmt(npv)}` | | | | special |")
                continue
            mark = verdict if verdict == "Alisti" else f"**{verdict}**"
            w(f"| `{inp}` | `{fmt(js)}` | `{fmt(npv)}` | `{fmt(right)}` | {err_text(ej)} | {err_text(en)} | {mark} |")
        w("")

    st = root_stats
    w("## `nthroot` and `numpy.cbrt`")
    w("")
    w("NumPy has no `nthroot`, so the battery checks it against the exact value. Of its "
      f"{st['cases']} cases, {st['whole'] + st['other']} have finite, nonzero inputs and a real result.")
    w(f"With a whole `n`, {st['whole_ok']} of {st['whole']} are correctly rounded. With other `n`, {st['other_ok']} "
      f"of {st['other']} are, and the rest are within 1 ULP.")
    w("")
    w(f"Its nearest match in NumPy is `numpy.cbrt`. The two differ in {len(root_rows)} of the {st['cube']} cases with")
    w("`n = 3`.")
    w("")
    w(CBRT)
    w("")
    w("| x | Alisti `nthroot(x, 3)` | `numpy.cbrt(x)` | Exact, rounded | Alisti error (ULP) | NumPy error (ULP) | Correct |")
    w("|---|------------------------|-----------------|----------------|-------------------:|------------------:|---------|")
    for x, js, npv, right, ej, en, verdict in root_rows:
        if verdict == "special":
            w(f"| `{fmt(x)}` | `{fmt(js)}` | `{fmt(npv)}` | | | | special |")
            continue
        mark = verdict if verdict == "Alisti" else f"**{verdict}**"
        w(f"| `{fmt(x)}` | `{fmt(js)}` | `{fmt(npv)}` | `{fmt(right)}` | {err_text(ej)} | {err_text(en)} | {mark} |")
    w("")

    w("## `numpy.power` with one exponent")
    w("")
    w("Alisti's `^` is the C `pow` (C11 Annex F), which is also what `x ** y` gives on NumPy doubles. The battery")
    w("matches `x ** y` in every case. `numpy.power(x, y)` with a single exponent takes `x ^ 0.5` as `sqrt(x)`")
    w("(`DOUBLE_power`, stride-zero branch, in")
    w("[`loops_umath_fp.dispatch.c.src`](https://github.com/numpy/numpy/blob/v2.5.5/numpy/_core/src/umath/loops_umath_fp.dispatch.c.src)).")
    w("`sqrt` and `pow` disagree at two inputs. C11 F.10.4.4 says `pow(±0, y)` is `+0` and `pow(-inf, y)` is `+inf`")
    w("for `y > 0` that is not an odd integer. NumPy's own `x ** y`, and `numpy.power` with an array of exponents,")
    w("follow C. So Alisti follows C.")
    w("")
    w("| x ^ y | Alisti | `numpy.power(x, y)` | C `pow` (`x ** y`) |")
    w("|-------|--------|---------------------|--------------------|")
    for x, y, js, npv, c_pow in power_rows:
        w(f"| `{fmt(x)} ^ {fmt(y)}` | `{fmt(js)}` | `{fmt(npv)}` | `{fmt(c_pow)}` |")
    w("")
    w("`-0.0` prints as `-0.0` and `0.0` as `0.0`: the sign of zero is the difference.")
    w("")

    st = mm_stats
    w("## Matrix product `A * B` and `numpy.matmul`")
    w("")
    w(MATMUL)
    w("")
    w(f"The matrix battery has {st['values']} values of `A * B`. Alisti and `numpy.matmul` differ in {st['differ']}.")
    w(f"Of the {st['checked']} with finite products, Alisti gives the exact value rounded once in {st['js_ok']} and")
    w(f"NumPy in {st['np_ok']}.")
    w("")
    if mm_rows:
        w("| Row of A | Column of B | Alisti | `numpy.matmul` | Exact, rounded | Correct |")
        w("|----------|-------------|--------|----------------|----------------|---------|")
        for x, y, js, npv, right, verdict in mm_rows:
            mark = verdict if verdict in ("Alisti", "special") else f"**{verdict}**"
            w(f"| `{fmt(x)}` | `{fmt(y)}` | `{fmt(js)}` | `{fmt(npv)}` | `{fmt(right) if right is not None else ''}` | {mark} |")
        w("")

    w("## `max` and `min`")
    w("")
    w("`max` and `min` leave NaN out, as MATLAB does, so their values are checked against `numpy.nanmax` and")
    w("`numpy.nanmin`. The index follows MATLAB: the first place in the lane that holds the value. Two things differ.")
    w("")
    w("- A tie of `0` and `-0`. Alisti keeps the first one, as MATLAB. NumPy may keep either: its loops compare the")
    w("  values in an order that depends on the length of the lane and on the layout in memory (SIMD).")
    w("- A lane whose only number is `-Inf` (or `Inf` for `min`) next to NaN. `numpy.nanargmax` puts `-Inf` where")
    w("  NaN was, so in `[NaN, -Inf]` it points at the NaN, index 1. MATLAB and Alisti give 2.")
    w("")
    w("Each lane is listed once. dim 1 runs down a column, dim 2 along a row.")
    w("")
    if not data_rows:
        w("None.")
    else:
        w("| Function | dim | Lane | Alisti value | Alisti index | NumPy value | NumPy index |")
        w("|----------|----:|------|--------------|-------------:|-------------|------------:|")
        for fn, dim, lane, js, ji, npv, npi in data_rows:
            w(f"| `{fn}` | {dim} | `{lane}` | `{fmt(js)}` | {ji} | `{fmt(npv)}` | {npi} |")
    w("")

    w("## Command line (engine)")
    w("")
    w("Lines of the engine battery whose value differs from the same line computed with NumPy. Each one calls a")
    w("function above. The last column computes the line again with every function correctly rounded and the")
    w("arithmetic as IEEE 754, and says which side matches it.")
    w("")
    if not engine_rows:
        w("None.")
    else:
        w("| Line | Alisti | NumPy | Correctly rounded functions | Matches |")
        w("|------|--------|-------|-----------------------------|---------|")
        for text, js, npv, exact, fns in engine_rows:
            if exact is not None and vulps(js, exact) == 0:
                who = "Alisti"
            elif exact is not None and vulps(npv, exact) == 0:
                who = "**NumPy**"
            else:
                who = "**neither**"
            line = text.replace("|", "\\|")
            w(f"| `{line}` | `{fmt(js)}` | `{fmt(npv)}` | `{fmt(exact) if exact is not None else ''}` | {who} |")
    w("")
    OUT.write_text("\n".join(out), encoding="utf-8")


def audit_lapack():
    """numeric.js against NumPy's BLAS and LAPACK calls, both against the exact value (fractions), for each case of
    numeric.json where A is finite and its condition number is at most 1e12. Rows: (name, cases, bits differ,
    Alisti closer, NumPy closer, worst Alisti error, worst NumPy error)."""
    from fractions import Fraction

    import numeric_ref as ref
    from common import load, value
    from test_numeric import _cmul, arg, crel_error, exact_complex, exact_det, exact_pair, exact_solve, rel_error
    numpy_of = {"det": np.linalg.det, "inv": np.linalg.inv, "mldivide": lambda a, b: np.linalg.solve(a, b),
                "conv": lambda u, v: np.convolve(ref.col_values(u), ref.col_values(v))}
    stats = {k: [0, 0, 0, 0, 0.0, 0.0] for k in [*numpy_of, "det complex", "inv complex", "mldivide complex",
                                                  "conv complex"]}
    for c in load("numeric"):
        fn, js = c["fn"], c["out"]
        if fn not in numpy_of or (isinstance(js, dict) and "error" in js):
            continue
        args = [arg(x) for x in c["in"]["args"]]
        if fn == "conv" and any(np.iscomplexobj(a) for a in args):
            # Complex conv: Alisti against numpy.convolve on complex128, both against the exact Gaussian rationals.
            u, v = (np.asarray(a, dtype=np.complex128).reshape(-1) for a in args)
            if not u.size or not v.size or not np.all(np.isfinite(u)) or not np.all(np.isfinite(v)):
                continue
            got = np.asarray(value(js), dtype=np.complex128).reshape(-1)
            eu, ev = [exact_pair(z) for z in u], [exact_pair(z) for z in v]
            want = []
            for k in range(len(u) + len(v) - 1):
                re = im = Fraction(0)
                for i in range(max(0, k - len(v) + 1), min(k, len(u) - 1) + 1):
                    x = _cmul(eu[i], ev[k - i])
                    re, im = re + x[0], im + x[1]
                want.append((re, im))
            if not any(w[0] or w[1] for w in want) or not np.all(np.isfinite(got)):
                continue
            with np.errstate(all="ignore"):
                theirs = np.convolve(u, v)
            e_js, e_np = crel_error(list(got), want), crel_error(list(theirs), want)
            s = stats["conv complex"]
            s[0] += 1
            s[1] += int(not np.array_equal(got, theirs))
            s[2] += int(e_js < e_np)
            s[3] += int(e_np < e_js)
            s[4], s[5] = max(s[4], e_js), max(s[5], e_np)
            continue
        if any(np.iscomplexobj(a) for a in args):
            # Complex matrices: Alisti against numpy.linalg on complex128, both against the exact Gaussian rationals.
            A = np.asarray(args[0], dtype=np.complex128) if isinstance(args[0], np.ndarray) else None
            if A is None or not A.size or A.shape[0] != A.shape[1] or not np.all(np.isfinite(A)):
                continue
            if not np.isfinite(np.linalg.cond(A)) or np.linalg.cond(A) > 1e12:
                continue
            got = np.asarray(value(js), dtype=np.complex128).reshape(-1)
            want = exact_complex(fn, args)
            if want is None or not np.all(np.isfinite(got)):
                continue
            with np.errstate(all="ignore"):
                b = np.asarray(args[1], dtype=np.complex128).reshape(A.shape[0], -1) if fn == "mldivide" else None
                theirs = np.asarray(numpy_of[fn](A, b) if b is not None else numpy_of[fn](A), dtype=np.complex128).reshape(-1)
            e_js, e_np = crel_error(list(got), want), crel_error(list(theirs), want)
            s = stats[fn + " complex"]
            s[0] += 1
            s[1] += int(not np.array_equal(got, theirs))
            s[2] += int(e_js < e_np)
            s[3] += int(e_np < e_js)
            s[4], s[5] = max(s[4], e_js), max(s[5], e_np)
            continue
        flat = [x for a in args for x in np.asarray(a, dtype=np.float64).reshape(-1)]
        if not all(np.isfinite(flat)):
            continue
        got = np.asarray(value(js), dtype=np.float64).reshape(-1)
        if fn == "conv":
            a, b = ref.col_values(args[0]), ref.col_values(args[1])
            if not a or not b:
                continue
            want = [sum(Fraction(a[i]) * Fraction(b[k - i]) for i in range(max(0, k - len(b) + 1), min(k, len(a) - 1) + 1))
                    for k in range(len(a) + len(b) - 1)]
        else:
            A = args[0]
            if not isinstance(A, np.ndarray) or not A.size or A.shape[0] != A.shape[1]:
                continue
            if not np.isfinite(np.linalg.cond(A)) or np.linalg.cond(A) > 1e12:
                continue
            rows, n = ref.rows_of(A), A.shape[0]
            if fn == "det":
                want = [exact_det(rows)]
            else:
                b = [[1.0 if i == j else 0.0 for j in range(n)] for i in range(n)] if fn == "inv" else ref.rows_of(args[1])
                sol = exact_solve(rows, b)
                if sol is None:
                    continue
                want = [w for r in sol for w in r]
        with np.errstate(all="ignore"):
            theirs = np.asarray(numpy_of[fn](*[np.asarray(a, dtype=np.float64) for a in args]), dtype=np.float64).reshape(-1)
        e_js, e_np = rel_error(list(got), want), rel_error(list(theirs), want)
        s = stats[fn]
        s[0] += 1
        s[1] += int(not np.array_equal(got, theirs))
        s[2] += int(e_js < e_np)
        s[3] += int(e_np < e_js)
        s[4], s[5] = max(s[4], e_js), max(s[5], e_np)
    return [(k, *v) for k, v in stats.items()]


def write_lapack(rows):
    """The section for numeric.js, placed before the command line section."""
    names = {"det": "`det` and `numpy.linalg.det`", "inv": "`inv` and `numpy.linalg.inv`",
             "mldivide": "`A \\ b` and `numpy.linalg.solve`", "conv": "`conv` and `numpy.convolve`",
             "det complex": "`det`, complex", "inv complex": "`inv`, complex", "mldivide complex": "`A \\ b`, complex",
             "conv complex": "`conv`, complex"}
    out = ["## Linear algebra and convolution (`numeric.js`)", "",
           "NumPy sends these to BLAS and LAPACK, whose last bits change from one machine to another. Alisti runs one",
           "fixed algorithm (LU with partial pivoting, Dot2 for `conv`). Both are measured here against the exact value",
           "in fractions: the error is the largest gap over the values, over the largest exact value. Only finite cases",
           "of `numeric.json` with a condition number up to 1e12 count. Complex matrices (square only, as",
           "`numpy.linalg.solve` takes them) go against the exact value in Gaussian rationals, with |z| as the size.", "",
           "| Function | Cases | Bits differ | Alisti closer | NumPy closer | Worst Alisti error | Worst NumPy error |",
           "|----------|-------|-------------|---------------|--------------|--------------------|-------------------|"]
    for name, n, diff, js, npc, ejs, enp in rows:
        out.append(f"| {names[name]} | {n} | {diff} | {js} | {npc} | {ejs:.2g} | {enp:.2g} |")
    out.append("")
    text = OUT.read_text(encoding="utf-8")
    at = text.index("## Command line (engine)")
    OUT.write_text(text[:at] + "\n".join(out) + "\n" + text[at:], encoding="utf-8")


def audit_complex():
    """complex.js against NumPy's complex128: (function, cases, bit for bit, zeros whose sign comes from a NaN)."""
    import test_complex as tc
    from common import dec
    rows = {}
    with np.errstate(all="ignore"):
        for c in tc.CASES:
            if c["fn"] in ("fma", "data", "order", "stats"):
                continue
            a = [dec(t) for t in c["in"]]
            x = tc._pack(a[0], a[1])
            want = tc.UNARY[c["fn"]](x) if c["fn"] in tc.UNARY else tc.BINARY[c["fn"]](x, tc._pack(a[2], a[3]))
            got = c["out"]
            if isinstance(got, list):
                same = all(tc.ulps(dec(g), w) == 0 for g, w in zip(got, (want.real, want.imag)))
            else:
                same = tc.ulps(dec(got), want) == 0
            r = rows.setdefault(c["fn"], [0, 0, 0, 0])
            r[0] += 1
            if same:
                r[1] += 1
            elif c["fn"] == "pow" and tc.zero_sign_only(got, want):
                r[2] += 1
            elif (c["fn"] == "angle" and x == 0) or (c["fn"] == "pow" and a[2] == 0 and a[3] == 0 and np.isnan(x)):
                r[3] += 1  # MATLAB's convention, which test_complex.py checks by value
    return [(k, *v) for k, v in rows.items()]


def audit_fourier():
    """fourier.js and numpy.fft against the exact DFT, lanes up to 257 values: (cases, bits differ, Alisti closer,
    NumPy closer, worst Alisti, worst NumPy), errors in units of eps times the 2-norm of the input."""
    import mpmath
    import test_fourier as tf
    from common import dec
    stats = [0, 0, 0, 0, 0.0, 0.0]
    with mpmath.workdps(60):
        for c, re, im in tf.lanes():
            n = len(re)
            if n > 257 or not all(np.isfinite(re + im)):
                continue
            x = [mpmath.mpc(a, b) for a, b in zip(re, im)]
            exact = [complex(mpmath.fsum(x[j] * mpmath.expjpi(-2 * mpmath.mpf(j * k % n) / n) for j in range(n)))
                     for k in range(n)]
            got_re, got_im = [[dec(t) for t in part] for part in c["out"]["fft"]]
            theirs = np.fft.fft(np.array(re) + 1j * np.array(im))
            e_js = tf.error_units(got_re, got_im, exact, re, im)
            e_np = tf.error_units(list(theirs.real), list(theirs.imag), exact, re, im)
            stats[0] += 1
            stats[1] += int(not (np.array_equal(got_re, theirs.real) and np.array_equal(got_im, theirs.imag)))
            stats[2] += int(e_js < e_np)
            stats[3] += int(e_np < e_js)
            stats[4], stats[5] = max(stats[4], e_js), max(stats[5], e_np)
    return stats


def audit_eigen():
    """eigen.js against NumPy's LAPACK calls: (name, cases, bits differ, same order as NumPy)."""
    import test_eigen as te
    rows = {}
    for c in te.CASES:
        if not te.GOOD(c) or c["in"]["n"] != 1:
            continue
        a = te.matrix(c)
        if not a.size or not np.all(np.isfinite(a)):
            continue
        try:
            with np.errstate(all="ignore"):
                want = te.numpy_values(c["fn"], a)
        except np.linalg.LinAlgError:
            continue
        got = te.outputs(c)[0].reshape(-1)
        if len(got) != len(want) or not len(want) or not np.all(np.isfinite(want)):
            continue
        cx = np.iscomplexobj(a)
        if c["fn"] == "eig" and te.hermitian(a):
            name = "eig (Hermitian)" if cx else "eig (symmetric)"
            want = np.linalg.eigvalsh(a)
        else:
            name = c["fn"] + (" (complex)" if cx else "")
        scale = te.fro(a) if c["fn"] != "roots" else max(1.0, float(np.max(np.abs(want))))
        r = rows.setdefault(name, [0, 0, 0])
        r[0] += 1
        r[1] += int(not np.array_equal(got, want))
        r[2] += int(bool(np.max(np.abs(got - want)) <= 1e-9 * scale))
    return [(k, *v) for k, v in sorted(rows.items())]


def audit_vectors():
    """[V, D] = eig(A) of the matrices of eigen.json that are not symmetric: (matrices, columns, Alisti's columns and
    numpy.linalg.eig's columns with |A v - lambda v| within 16 n eps ||A||_F |v|)."""
    import mpmath
    import test_eigen as te
    stats = [0, 0, 0, 0]
    with mpmath.workdps(40):
        for c in te.CASES:
            if c["fn"] != "eig" or c["in"]["n"] != 2 or not te.GOOD(c):
                continue
            a = te.matrix(c)
            if not a.size or te.hermitian(a):
                continue
            n = a.shape[0]
            A = te.mp(a)
            bound = 16 * n * 2.0 ** -52 * te.fro(a)

            def good(V, lam):
                count = 0
                for j in range(n):
                    col = mpmath.matrix([mpmath.mpc(complex(z)) for z in V[:, j]])
                    res = mpmath.norm(A * col - mpmath.mpc(complex(lam[j])) * col)
                    count += int(res <= bound * mpmath.norm(col))
                return count
            v, d = [x.astype(np.complex128) for x in te.outputs(c)]
            w, V = np.linalg.eig(a)
            stats[0] += 1
            stats[1] += n
            stats[2] += good(v, np.diag(d))
            stats[3] += good(V.astype(np.complex128), w)
    return stats


def write_spectral(complex_rows, fourier_stats, eigen_rows, vector_stats):
    """The sections for complex.js, fourier.js and eigen.js, placed before the command line section."""
    out = ["## Complex numbers (`complex.js`)", "",
           "Every operation and function on complex numbers against NumPy's complex128 ufuncs, on the cases of",
           "`complex.json`. `x ^ y` with an infinite or NaN part can give a zero whose sign comes from a NaN inside",
           "glibc's `cpow`; the sign of that NaN depends on the CPU (negative on x86-64, positive on ARM64), so the",
           "third column counts those zeros, where only the sign differs. The last one counts MATLAB's conventions:",
           "the `angle` of a zero is 0, and `z ^ 0` with a NaN in `z` is NaN, where NumPy gives 1.", "",
           "| Function | Cases | Bit for bit | Sign of a zero from a NaN | MATLAB's convention |",
           "|----------|------:|------------:|--------------------------:|--------------------:|"]
    for name, n, same, zeros, matlab in complex_rows:
        out.append(f"| `{name}` | {n} | {same} | {zeros} | {matlab} |")
    n, diff, js, npc, ejs, enp = fourier_stats
    out += ["", "## `fft`, `ifft` and `numpy.fft`", "",
            "NumPy runs pocketfft. Alisti runs its own mixed radix algorithm with Bluestein for large primes, so the",
            "last bits differ. Both against the exact DFT (mpmath, 60 digits), lanes of `fourier.json` up to 257",
            "values. The error is the largest gap over the lane, in units of eps times the 2-norm of the input.", "",
            "| Cases | Bits differ | Alisti closer | NumPy closer | Worst Alisti error | Worst NumPy error |",
            "|------:|------------:|--------------:|-------------:|-------------------:|------------------:|",
            f"| {n} | {diff} | {js} | {npc} | {ejs:.2g} | {enp:.2g} |", "",
            "## `eig`, `roots`, `svd` and `norm` against LAPACK", "",
            "NumPy sends these to LAPACK. Alisti runs Jacobi rotations (symmetric and Hermitian `eig`, `svd`),",
            "EISPACK's Hessenberg QR (other real `eig`, `roots`) and single shift QR as `zlahqr` (other complex",
            "`eig`, `roots`). test_eigen.py checks every value against mpmath, and against NumPy's within 1e-9 of",
            "the scale where the eigenvalues are apart. The bits differ. A symmetric or Hermitian matrix is",
            "compared here with `numpy.linalg.eigvalsh`, in ascending order as MATLAB. For any other",
            "matrix the order of the eigenvalues is the order of the Schur form, which can differ from LAPACK's.",
            "`roots` puts the roots at 0 first, as MATLAB; NumPy puts them last (the table moves them first).",
            "A column of V in `[V, D] = eig(A)` can differ from MATLAB's by a factor of -1, or of a complex number of",
            "size 1.", "",
            "| Function | Cases | Bits differ | Same order as NumPy |",
            "|----------|------:|------------:|--------------------:|"]
    for name, cases, diff, order in eigen_rows:
        out.append(f"| `{name}` | {cases} | {diff} | {order} |")
    mats, cols, ours, theirs = vector_stats
    out += ["", "`[V, D] = eig(A)` of a matrix that is not symmetric or Hermitian: both sides balance A first",
            "(EISPACK's balanc and cbal, LAPACK's dgebal and zgebal) and are backward stable for the balanced",
            "matrix, which test_eigen.py checks. When the balancing scales span many powers of 2, |A v - lambda v|",
            "can be far larger than eps ||A|| on both sides.",
            f"Columns within 16 n eps ||A||_F |v|, of {cols} in {mats} matrices: Alisti {ours}, NumPy {theirs}.",
            "", "`[U, S, V] = svd(A)`: LAPACK's signs of the columns differ from machine to machine; Alisti makes the",
            "largest value of each column of V (of U when A is wide) real and positive. test_eigen.py checks",
            "U' U = I, V' V = I and A = U S V' within 8 max(m, n) eps, with ' the conjugate transpose."]
    out.append("")
    text = OUT.read_text(encoding="utf-8")
    at = text.index("## Command line (engine)")
    OUT.write_text(text[:at] + "\n".join(out) + "\n" + text[at:], encoding="utf-8")


def audit_stats():
    """cov, corrcoef and unique in the data battery against numpy.cov, numpy.corrcoef and numpy.unique as they are.
    Alisti's own reference is the steps of numpy.cov with Dot2 for the sums of products (test_data.py); numpy.cov
    sends them to BLAS. corrcoef also takes MATLAB's exact 1 on its diagonal. unique keeps each NaN, as MATLAB, where
    numpy.unique merges them by default (equal_nan=True). Returns {name: (values, same, by ULPs, diagonal)}
    for cov and corrcoef, and (cases, with NaN merged) for unique."""
    cases = load("data")
    inputs = {c["in"][0]: c["out"] for c in cases if c["fn"] == "input"}
    out = {}
    # For cov, which side is nearer the exact value: the exact sum of products of the centered columns (the same
    # centered values both sides use), times 1 / fact, rounded once.
    closer = {"alisti": 0, "numpy": 0, "tie": 0}
    for fn in ("cov", "corrcoef"):
        n = same = diag = 0
        spread = {}
        for c in cases:
            if c["fn"] != fn:
                continue
            a = np.asarray(decode(inputs[c["in"][1]]), dtype=np.float64)
            a = a.reshape(1, 1) if a.ndim == 0 else a
            # numpy.cov takes a single row as one variable even with rowvar=False; the battery gives Alisti the
            # columns. Those cases are left out, and so are matrices with no values.
            if a.shape[0] < 2 or a.size == 0:
                continue
            with np.errstate(all="ignore"), warnings.catch_warnings():
                warnings.simplefilter("ignore", RuntimeWarning)
                want = np.cov(a, rowvar=False, ddof=1 - c["in"][2]) if fn == "cov" else np.corrcoef(a, rowvar=False)
            js = np.asarray(decode(c["out"]), dtype=np.float64).reshape(-1)
            want = np.asarray(want, dtype=np.float64).reshape(-1)
            p = int(round(np.sqrt(js.size)))
            if fn == "cov":
                with np.errstate(all="ignore"), warnings.catch_warnings():
                    warnings.simplefilter("ignore", RuntimeWarning)
                    d = a - np.mean(a, axis=0)
                fact = a.shape[0] - (1 - c["in"][2])
                for k, (x, y) in enumerate(zip(js, want)):
                    if ulps(x, y) == 0 or not (np.isfinite(x) and np.isfinite(y)):
                        continue
                    dot = sum((Fraction(float(u)) * Fraction(float(v)) for u, v in zip(d[:, k // p], d[:, k % p])),
                              Fraction(0))
                    exact = float(dot * Fraction(1.0 / fact)) if fact > 0 else None
                    if exact is None:
                        continue
                    ex, ey = abs(Fraction(float(x)) - Fraction(exact)), abs(Fraction(float(y)) - Fraction(exact))
                    closer["alisti" if ex < ey else "numpy" if ey < ex else "tie"] += 1
            for k, (x, y) in enumerate(zip(js, want)):
                n += 1
                u = ulps(x, y)
                if u == 0:
                    same += 1
                elif fn == "corrcoef" and k % (p + 1) == 0 and x == 1:
                    diag += 1
                else:
                    key = int(min(u, 4)) if np.isfinite(u) else "other"
                    spread[key] = spread.get(key, 0) + 1
        out[fn] = (n, same, spread, diag)
    merged = total = 0
    for c in cases:
        if c["fn"] != "unique":
            continue
        total += 1
        a = np.asarray(decode(inputs[c["in"][1]]), dtype=np.float64).reshape(-1)
        if np.isnan(a).sum() > 1:
            merged += 1
    out["unique"] = (total, merged)
    out["closer"] = closer
    return out


def write_stats(stats):
    """The section on cov, corrcoef and unique, before the command line."""
    text = OUT.read_text(encoding="utf-8")
    out = ["## `cov`, `corrcoef` and `unique` against NumPy's own", "",
           "Alisti's `cov` takes the steps of `numpy.cov`, but each sum of products is Dot2, as `A * B` does",
           "(decision 1). `numpy.cov` sends them to BLAS, whose last bit depends on the machine. `corrcoef` divides as",
           "`numpy.corrcoef`, then puts an exact 1 on the diagonal, as MATLAB's `corrcoef` does, where NumPy can leave",
           "`0.9999999999999998`. The cases are those of the data battery with two rows or more (`numpy.cov` takes a",
           "single row as one variable).", "",
           "| Function | Values | Same bits | 1 ULP | 2 ULPs | 3 ULPs | 4 or more | Other | Diagonal set to 1 |",
           "|----------|-------:|----------:|------:|-------:|-------:|----------:|------:|------------------:|"]
    for fn in ("cov", "corrcoef"):
        n, same, spread, diag = stats[fn]
        cells = [str(spread.get(k, 0)) for k in (1, 2, 3, 4, "other")]
        out.append(f"| `{fn}` | {n} | {same} | " + " | ".join(cells) + f" | {diag} |")
    total, merged = stats["unique"]
    closer = stats["closer"]
    out += ["", "\"Other\" counts values where one side is NaN or infinity and the other is not, or the sign of a zero",
            "differs: the Dot2 sum and BLAS add in another order, which matters once a value overflows or cancels.",
            "Many matrices of the battery mix values far apart in size (1e16 next to 1), where a sum cancels.", "",
            f"Where `cov` differs and both values are finite, the exact value (the exact sum of products of the same",
            f"centered columns, times `1 / fact`, rounded once) is nearer Alisti's in {closer['alisti']} values,",
            f"nearer NumPy's in {closer['numpy']}, and as near both in {closer['tie']}.", "",
            f"`unique` keeps each NaN apart, as MATLAB. `numpy.unique` merges them unless `equal_nan=False`, which is",
            f"Alisti's reference. Of the {total} `unique` cases, {merged} hold more than one NaN, so `numpy.unique` with",
            "its default gives fewer values there.", "",
            "`mode` and `cumtrapz` have no NumPy function. Their references are `numpy.unique` with counts and SciPy's",
            "`cumulative_trapezoid` steps on NumPy, which Alisti matches bit for bit.", "", ""]
    at = text.index("## Command line (engine)")
    OUT.write_text(text[:at] + "\n".join(out) + text[at:], encoding="utf-8")


def audit_linalg():
    """rank, pinv and expm of the linalg battery. rank against numpy.linalg.matrix_rank with the same tol and with
    NumPy's default; pinv against numpy.linalg.pinv with the same cutoff, both against the exact pseudo-inverse cut to
    the same r (mpmath); expm against the exact e^A (mpmath), as NumPy has no expm."""
    import mpmath

    import linalg_ref
    import test_linalg as tl
    mpmath.mp.dps = 40
    eps = 2.0 ** -52
    st = {"rank": 0, "rank_same": 0, "rank_default": 0, "pinv": 0, "pinv_bits": 0, "pinv_alisti": 0, "pinv_numpy": 0,
          "pinv_tie": 0, "pinv_worst": 0.0, "expm": 0, "expm_values": 0, "expm_rounded": 0, "expm_errors": []}
    for c in load("linalg"):
        if c["fn"] not in ("rank", "pinv", "expm") or not isinstance(c["out"], list):
            continue
        args = tl.args_of(c)
        a = linalg_ref.prepare(args[0])[1]
        if not a.size:
            continue
        got = np.atleast_2d(decode(c["out"][0]))
        if c["fn"] in ("rank", "pinv"):
            s = [float(x) for x in np.asarray(linalg_ref.eigen_ref.svd(linalg_ref.prepare(args[0])[0], 1)[0]).reshape(-1)]
            tol = tl.tol_for(c, a, s[0])
        if c["fn"] == "rank":
            st["rank"] += 1
            st["rank_same"] += int(np.linalg.matrix_rank(a, tol=tol) == int(got[0, 0]))
            if len(args) == 1:
                st["rank_default"] += int(np.linalg.matrix_rank(a) != int(got[0, 0]))
        elif c["fn"] == "pinv":
            r = sum(1 for x in s if x > tol)
            if not r or tol <= 0 or len(args) > 1:
                continue
            with np.errstate(all="ignore"):
                theirs = np.atleast_2d(np.linalg.pinv(a, rcond=tol / s[0]))
            S = np.linalg.svd(a, compute_uv=False)
            if sum(1 for x in S if x > tol / s[0] * S[0]) != r:
                continue
            Uf, Sv, Vf = (mpmath.svd_c if np.iscomplexobj(a) else mpmath.svd_r)(tl.mp(a))
            sv = [mpmath.re(Sv[i]) for i in range(len(Sv))]
            if sv[r - 1] <= 4 * max(a.shape) * eps * sv[0]:
                continue
            X = mpmath.zeros(a.shape[1], a.shape[0])
            for t in range(r):
                for i in range(a.shape[1]):
                    for j in range(a.shape[0]):
                        X[i, j] += mpmath.conj(Vf[t, i]) * mpmath.conj(Uf[j, t]) / sv[t]
            st["pinv"] += 1
            st["pinv_bits"] += int(np.array_equal(got, theirs))
            ea = mpmath.mnorm(tl.mp(got) - X, "f")
            en = mpmath.mnorm(tl.mp(theirs) - X, "f")
            key = "pinv_alisti" if ea < en else "pinv_numpy" if en < ea else "pinv_tie"
            st[key] += 1
            size = mpmath.mnorm(X, "f")
            st["pinv_worst"] = max(st["pinv_worst"], float(mpmath.mnorm(tl.mp(got) - tl.mp(theirs), "f") / size))
        else:
            n = a.shape[0]
            if not np.all(np.isfinite(a)):
                continue  # a NaN or an Inf in A gives NaN in every place, as MATLAB: there is no exact value
            E = mpmath.expm(tl.mp(a))
            size = tl.norm1(E, n)
            if not np.all(np.isfinite(got)) or size > 2.0 ** 1023 or size < 2.0 ** -1022:
                continue
            st["expm"] += 1
            rel = tl.norm1(tl.mp(got) - E, n) / size
            st["expm_errors"].append(float(rel / (n * 2.0 ** -53 * max(1, float(tl.norm1(tl.mp(a), n))))))
            for i in range(n):
                for j in range(n):
                    z = complex(got[i, j])
                    e = complex(E[i, j])
                    st["expm_values"] += 1
                    st["expm_rounded"] += int(z == e)
    return st


def audit_dependent():
    """A \\ b with more rows than columns whose columns depend on each other: Alisti's basic answer against the answer
    of least length of numpy.linalg.lstsq. A and b go at the scale of 1, as in test_numeric.py."""
    import math

    import test_numeric as tn
    st = {"tall": 0, "deficient": 0, "differ": 0, "longer": 1.0, "gap": 0.0}
    for c in load("numeric"):
        if c["fn"] != "mldivide" or (isinstance(c["out"], dict) and "error" in c["out"]):
            continue
        A, b = (tn.arg(x) for x in c["in"]["args"])
        if not isinstance(A, np.ndarray) or A.ndim != 2 or A.shape[0] <= A.shape[1] or not A.shape[1]:
            continue
        b = np.asarray(b).reshape(A.shape[0], -1)
        got = np.asarray(decode(c["out"])).reshape(A.shape[1], -1)
        if not (np.all(np.isfinite(A)) and np.all(np.isfinite(b)) and np.all(np.isfinite(got)) and np.any(A) and np.any(b)):
            continue
        top = lambda v: math.frexp(float(np.abs(np.concatenate([v.real.ravel(), v.imag.ravel()])).max()))[1]  # noqa: E731
        scale = lambda v, e: (np.ldexp(v.real, e) + 1j * np.ldexp(v.imag, e)) if np.iscomplexobj(v) else np.ldexp(v, e)  # noqa: E731
        ea, eb = top(A), top(b)
        As, bs, xs = scale(A, -ea), scale(b, -eb), scale(got, ea - eb)
        if not np.all(np.isfinite(xs)):
            continue
        st["tall"] += 1
        if int(np.linalg.matrix_rank(As)) == A.shape[1]:
            continue
        st["deficient"] += 1
        least = np.linalg.lstsq(As, bs, rcond=None)[0]
        size = float(np.linalg.norm(As, 2) * np.linalg.norm(xs) + np.linalg.norm(bs))
        st["gap"] = max(st["gap"], abs(float(np.linalg.norm(As @ xs - bs) - np.linalg.norm(As @ least - bs))) / size)
        if np.linalg.norm(xs - least) > 1e-9 * max(float(np.linalg.norm(least)), 1e-300):
            st["differ"] += 1
            if np.linalg.norm(least) > 0:
                st["longer"] = max(st["longer"], float(np.linalg.norm(xs) / np.linalg.norm(least)))
    return st


def write_dependent(st):
    """The section on least squares with dependent columns, before the command line."""
    text = OUT.read_text(encoding="utf-8")
    out = ["## `A \\ b` with dependent columns", "",
           "When `A` has more rows than columns and its columns depend on each other, many answers leave the same least",
           "residual. `numpy.linalg.lstsq` gives the shortest of them. Alisti gives a basic one, as MATLAB: QR with column",
           "pivoting, and 0 for each column past the rank. So the values differ, and the residual does not.",
           "",
           f"- {st['tall']} systems of the battery have more rows than columns. {st['deficient']} of them have dependent columns",
           "  (`numpy.linalg.matrix_rank`).",
           f"- In {st['differ']} of the {st['deficient']} the answer differs from that of `numpy.linalg.lstsq`. In the others the two",
           "  are the same, as when the columns left out are all 0.",
           f"- Alisti's answer is up to {st['longer']:.3g} times as long as NumPy's (2-norm).",
           f"- The two residuals differ by {st['gap']:.3g} of the size of the problem at most.", "", ""]
    at = text.index("## Command line (engine)")
    OUT.write_text(text[:at] + "\n".join(out) + text[at:], encoding="utf-8")


def audit_factors():
    """A^p, qr, chol and cond of the linalg battery against numpy.linalg.matrix_power, qr, cholesky and cond, which go
    to BLAS and LAPACK. For A^p of a whole p >= 0 the exact power, in fractions, says which side is nearer."""
    from fractions import Fraction

    import linalg_ref
    import test_linalg as tl
    st = {k: {"cases": 0, "same": 0, "values": 0, "equal": 0, "worst": 0.0} for k in ("mpower", "qr", "chol", "cond")}
    near = {"alisti": 0, "numpy": 0, "tie": 0, "rounded": 0, "numpy_rounded": 0}

    def add(name, mine, theirs):
        mine, theirs = np.atleast_2d(mine), np.atleast_2d(theirs)
        if mine.shape != theirs.shape or not (np.all(np.isfinite(mine)) and np.all(np.isfinite(theirs))):
            return False
        s, size = st[name], np.max(np.abs(theirs), initial=0)
        s["cases"] += 1
        s["same"] += int(np.array_equal(mine, theirs))
        s["values"] += mine.size
        s["equal"] += int(np.sum(mine == theirs))
        if size:
            s["worst"] = max(s["worst"], float(np.max(np.abs(mine - theirs)) / size))
        return True
    for c in load("linalg"):
        if c["fn"] not in st or not isinstance(c["out"], list):
            continue
        args = tl.args_of(c)
        with np.errstate(all="ignore"):
            if c["fn"] == "mpower":
                a, p = args
                if np.size(p) != 1 or np.size(a) < 2 or np.iscomplexobj(p) or not 0 <= p <= 25 or p != int(p) or not np.all(np.isfinite(a)):
                    continue
                a = np.asarray(a) + 0.0
                mine, theirs = np.atleast_2d(decode(c["out"][0])), np.linalg.matrix_power(a, int(p))
                if np.iscomplexobj(theirs) and np.all(theirs.imag == 0):
                    theirs = theirs.real
                if not add("mpower", mine, theirs) or p < 2:
                    continue
                exact, A = tl.identity(a.shape[0]), tl.fractions(a)
                for _ in range(int(p)):
                    exact = tl.fmul(exact, A)
                for i in range(a.shape[0]):
                    for j in range(a.shape[0]):
                        gaps = []
                        for z in (complex(mine[i, j]), complex(theirs[i, j])):
                            gaps.append(sum(abs(Fraction(x) - e) for x, e in zip((z.real, z.imag), exact[i][j])))
                        near["alisti" if gaps[0] < gaps[1] else "numpy" if gaps[1] < gaps[0] else "tie"] += 1
                        once = complex(*(float(e) for e in exact[i][j]))
                        near["rounded"] += int(complex(mine[i, j]) == once)
                        near["numpy_rounded"] += int(complex(theirs[i, j]) == once)
                continue
            a = linalg_ref.prepare(args[0])[1]
            if not a.size or not np.all(np.isfinite(a)):
                continue
            if c["fn"] == "qr" and len(c["out"]) == 2:
                Q, R = np.linalg.qr(a, "reduced" if len(args) > 1 else "complete")
                # Far from singular only: past a pivot at the level of rounding the columns of Q are free.
                if a.shape[0] >= a.shape[1] and np.linalg.cond(a) < 1e8 and not (len(args) == 1 and a.shape[0] > a.shape[1]):
                    add("qr", np.vstack([np.atleast_2d(decode(x)).reshape(y.shape) for x, y in zip(c["out"], (Q, R))]), np.vstack([Q, R]))
            elif c["fn"] == "chol" and (len(c["out"]) == 1 or not float(decode(c["out"][1]))):
                try:
                    add("chol", decode(c["out"][0]), np.linalg.cholesky(a, upper="lower" not in args[1:]))
                except np.linalg.LinAlgError:
                    pass
            elif c["fn"] == "cond":
                kind = args[1] if len(args) > 1 else None
                kind = np.inf if kind in ("inf", "Inf") else kind
                try:
                    theirs = float(np.linalg.cond(a, kind))
                except np.linalg.LinAlgError:
                    continue
                if theirs < 1e8:
                    add("cond", decode(c["out"][0]), theirs)
    return st, near


def write_factors(st, near):
    """The section on A^p, qr, chol and cond, before the command line."""
    text = OUT.read_text(encoding="utf-8")
    label = {"mpower": "`A^p`, p whole from 0 to 25 | `matrix_power`", "qr": "`qr`, cond(A) below 1e8 | `qr`",
             "chol": "`chol` | `cholesky`", "cond": "`cond`, below 1e8 | `cond`"}
    out = ["## Matrix power, `qr`, `chol` and `cond`", "",
           "NumPy hands these to BLAS and LAPACK, whose last bits change from one machine to another. Alisti runs one fixed",
           "algorithm for each. The largest gap is relative to the largest value of the result. In `chol` and `cond` it comes",
           "from matrices near singular, which make any rounding grow.", "",
           "| Alisti | numpy.linalg | Cases | Same bits | Values | Equal values | Largest gap |",
           "|--------|--------------|------:|----------:|-------:|-------------:|------------:|"]
    for k, s in st.items():
        out.append(f"| {label[k]} | {s['cases']} | {s['same']} | {s['values']} | {s['equal']} | {s['worst']:.2g} |")
    out += ["", f"Against the exact power (fractions, p from 2 up), Alisti is nearer in {near['alisti']} values, NumPy in {near['numpy']},",
            f"and they tie in {near['tie']}. Alisti gives the exact value rounded once in {near['rounded']}, NumPy in {near['numpy_rounded']}.", "",
            "`lu`, `null` and `orth` have no function in NumPy. `test_linalg.py` checks them against the exact values.", "", ""]
    at = text.index("## Command line (engine)")
    OUT.write_text(text[:at] + "\n".join(out) + text[at:], encoding="utf-8")


def write_linalg(st):
    """The section on rank, pinv and expm, before the command line."""
    text = OUT.read_text(encoding="utf-8")
    errs = sorted(st["expm_errors"])
    pct = lambda q: errs[min(len(errs) - 1, int(q * len(errs)))]  # noqa: E731
    out = ["## `rank`, `pinv` and `expm`", "",
           "`rank` and `pinv` count the singular values of Alisti's `svd` (one-sided Jacobi) above tol. MATLAB's",
           "default tol is `max(size(A)) * eps(norm(A))`; NumPy's is `S.max() * max(M, N) * eps`, up to twice as large.",
           "", f"- `rank`: in {st['rank_same']} of {st['rank']} cases `numpy.linalg.matrix_rank` with the same tol gives the",
           f"  same count. With NumPy's own default tol the count differs in {st['rank_default']}"
           f" case{'' if st['rank_default'] == 1 else 's'}: there a singular value lies between the two defaults.",
           f"- `pinv` (default tol, the same r on both sides, {st['pinv']} cases): the same bits as `numpy.linalg.pinv`",
           f"  in {st['pinv_bits']}. NumPy's `pinv` goes through LAPACK's SVD and BLAS. Against the exact pseudo-inverse",
           f"  (mpmath, cut to the same r), Alisti is nearer in {st['pinv_alisti']} cases, NumPy in {st['pinv_numpy']},",
           f"  and they tie in {st['pinv_tie']}. The largest gap between the two is {st['pinv_worst']:.3g} of the size",
           "  of the result (Frobenius norm).",
           f"- `expm` (NumPy has none; {st['expm']} cases with a finite, normal result): against mpmath's `expm`, the",
           "  relative error in the 1-norm, in units of n u max(1, ||A||_1) with u = 2^-53, is at most",
           f"  {errs[-1]:.3g}, with half the cases below {pct(0.5):.3g} and 90% below {pct(0.9):.3g}. The test allows 16.",
           f"  Of the {st['expm_values']} values, {st['expm_rounded']} are the exact value rounded once.", "", ""]
    at = text.index("## Command line (engine)")
    OUT.write_text(text[:at] + "\n".join(out) + text[at:], encoding="utf-8")


def audit_lines():
    """Every value that test_engine.check compares and that is not the double of the reference: the lines of engine.json
    (numbers, matrices, several outputs, what a plot draws), the sessions of numbers.json, stats.json and interp.json,
    and the statements and last variables of the scripts of program.json and doc.json. Returns the rows (battery,
    line, values, largest ULPs, functions behind them) and the lines or scripts read in each battery."""
    import mpmath

    import test_engine as te
    # The exact values of the distributions need the 400 bits of exact.py, which audit_linalg changes.
    mpmath.mp.prec = 400
    found, counts = {}, {}

    def keep(battery, rows, script=""):
        for text, d, used in rows:
            row = found.setdefault((battery, script, text, used), [0, 0])
            row[0] += 1
            row[1] = max(row[1], d)

    def scripts(battery, pairs):
        """Each script on its own, so a row can say which one it is: by its first line."""
        for source, js in pairs:
            te.DIFFER = []
            test_program.compare(source, js)
            keep(battery, te.DIFFER, " ".join(source.strip().splitlines()[0].split())[:70])

    def lines(battery, sessions):
        te.DIFFER, n = [], 0
        for texts, outs, names in sessions:
            for text, js in zip(texts, outs):
                node = oracle.tree(oracle.command(text))
                te.check(text, js, te.expected(node, names), node)
                n += 1
        keep(battery, te.DIFFER)
        counts[battery] = f"{n} lines"
    try:
        engine = load("engine")
        lines("engine", [([c["in"][0]], [c["out"]], {} if c["in"][1] is None else {"ans": oracle.tidy(decode(c["in"][1]))})
                         for c in engine if c["fn"] == "evaluate"] + [(c["in"], c["out"]["outs"], {}) for c in engine if c["fn"] == "session"])
        lines("numbers", [(c["in"], c["out"], {}) for c in load("numbers") if c["fn"] in ("session", "docs")])
        lines("stats", [(c["in"], c["out"], {}) for c in load("stats") if c["fn"] == "session"])
        lines("interp", [(c["in"], c["out"], {}) for c in load("interp")])
        import test_doc
        import test_program
        programs = [c for c in test_program.CASES if c["fn"] == "program"]
        scripts("program", [(c["in"], c["out"]) for c in programs])
        counts["program"] = f"{len(programs)} scripts"
        runs = {c["in"]: c["out"] for c in test_doc.CASES if c["fn"] == "doc"}
        scripts("doc", [(ex["code"], runs[ex["code"]]) for ex in test_doc.EXAMPLES if ex["code"] in runs and not runs[ex["code"]]["error"]])
        counts["doc"] = f"{len(test_doc.EXAMPLES)} examples"
    finally:
        te.DIFFER = None
    return [(b, script, text, n, d, used) for (b, script, text, used), (n, d) in found.items()], counts


def write_lines(rows, counts):
    out = OUT.read_text(encoding="utf-8").rstrip("\n").split("\n")
    w = out.append
    w("")
    w("## Lines and scripts")
    w("")
    w("The tests compare every line and every script with the reference, value by value. A value may differ only when")
    w("it comes from a function without one right answer (`sin`, `exp`, `randn`, `gamma`, the distributions and the")
    w("others of `INEXACT` in `tests/oracle.py`), in its own line or in a line that made a variable it reads. Every")
    w("other value must be the same double. This table has each value that is not the double of the reference, in")
    w("the batteries where one is: " + ", ".join(f"`{b}.json` ({n})" for b, n in counts.items()) + ".")
    w("For the distributions and for `gamma`, `erf` and the like the reference is the exact value, rounded once.")
    w("")
    if not rows:
        w("None.")
    else:
        w("| Battery | Script, by its first line | Line | Values | Largest difference | Functions behind the value |")
        w("|---------|---------------------------|------|-------:|-------------------:|----------------------------|")

        def cell(text, most):
            text = " ".join(text.split()).replace("|", "\\|").replace("`", "'")
            return f"`{text[:most]}`" if text else ""
        for battery, script, text, n, d, used in sorted(rows, key=lambda r: (r[0], r[1], -r[4], r[2])):
            w(f"| {battery} | {cell(script, 70)} | {cell(text, 120)} | {n} | {d} ULP | {', '.join(used)} |")
    w("")
    OUT.write_text("\n".join(out), encoding="utf-8")


def main():
    func_rows, totals = audit_functions()
    power_rows = audit_power()
    root_rows, root_stats = audit_nthroot()
    engine_rows = audit_engine()
    mm_rows, mm_stats = audit_matmul()
    data_rows = audit_data()
    write(func_rows, totals, power_rows, root_rows, root_stats, engine_rows, mm_rows, mm_stats, data_rows)
    lapack_rows = audit_lapack()
    write_lapack(lapack_rows)
    write_spectral(audit_complex(), audit_fourier(), audit_eigen(), audit_vectors())
    write_stats(audit_stats())
    write_linalg(audit_linalg())
    write_factors(*audit_factors())
    write_dependent(audit_dependent())
    write_lines(*audit_lines())
    print(f"{OUT.relative_to(TESTS.parent.parent)}: {len(func_rows)} function cases, {len(root_rows)} nthroot/cbrt "
          f"cases, {len(power_rows)} numpy.power cases, {len(mm_rows)} matrix product values, {len(data_rows)} max/min "
          f"lanes, {len(engine_rows)} command lines, {sum(r[1] for r in lapack_rows)} linear algebra cases")


if __name__ == "__main__":
    sys.dont_write_bytecode = True
    main()
