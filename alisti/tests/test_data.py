#!/usr/bin/env python3
"""
  Alisti Data Tests

  Copyright (c) 2026, Augusto Damasceno.
  All rights reserved.

  SPDX-License-Identifier: BSD-2-Clause
"""

__author__ = "Augusto Damasceno"
__version__ = "0.1"
__copyright__ = "Copyright (c) 2026, Augusto Damasceno."
__license__ = "BSD-2-Clause"

# Checks alisti/src/data.js, case by case, from data.json, and from datawords.json for the words 'omitnan', 'includenan',
# 'all' and 'last'.
#
# Each function must give NumPy's doubles bit for bit, with MATLAB's shape: dim 1 is axis 0, dim 2 is axis 1, and
# a reduction keeps its dimension (keepdims). sum, prod, mean, var, std, median, cumsum, cumprod, sort, any, all,
# diff and trapz are numpy.sum, numpy.prod, numpy.mean, numpy.var (ddof = 1 - w, and 0 for a single value, as MATLAB), numpy.std, numpy.median,
# numpy.cumsum, numpy.cumprod, numpy.sort(kind='stable') with numpy.argsort, numpy.any (a NaN counts as 0, as MATLAB), numpy.all, numpy.diff and
# numpy.trapezoid. max and min are numpy.nanmax and numpy.nanmin.
# Where MATLAB has a rule NumPy lacks, the reference is built from NumPy code: the index of max and min (the first
# place that holds the value; numpy.nanargmax points at a NaN in [NaN, -Inf]), the index 1 of an all-NaN lane, the
# empty result of max on an empty lane, and find, which counts down the columns (numpy.flatnonzero in order 'F').
#
# max and min may differ from NumPy only in the sign of a zero, where 0 and -0 tie: NumPy's SIMD code may keep
# either one. Then the value must still be the one at MATLAB's index, the first of the tie. AUDIT.md lists these.

import unittest
import warnings

import numpy as np

from common import Cell, load, report, tidy, value
from oracle import _cmedian, ccorrcoef_ref, ccov_ref, corrcoef_ref, cov_ref, cumtrapz_ref, mode_ref, narrow, unique_ref

CASES = load("data") + load("datawords")
INPUTS = {c["in"][0]: c["out"] for c in CASES if c["fn"] == "input"}
MULTI = {"sort", "sort_down", "max", "min", "find", "find_n", "fmax", "mode", "unique", "unique_opts", "max_nan", "min_nan",
         "max_all", "min_all", "find_last"}  # outputs that are lists


def rows(fn):
    return [c for c in CASES if c["fn"] == fn]


def as2d(v):
    return np.asarray(v, dtype=np.float64).reshape(1, 1) if np.ndim(v) == 0 else v


def matrix(ref):
    """The input matrix a case names by id, as a 2-D array."""
    return as2d(value(INPUTS[ref]))


def same(a, b):
    """True when a and b have the same shape and the same doubles, bit for bit (any NaN is the same as any NaN). Two
    cell arrays, as the third output of mode, need the same shape and the same doubles in each place."""
    if isinstance(a, Cell) or isinstance(b, Cell):
        return (isinstance(a, Cell) and isinstance(b, Cell) and a.v.shape == b.v.shape
                and all(same(x, y) for x, y in zip(a.v.flat, b.v.flat)))
    a, b = (np.asarray(x, dtype=np.float64) for x in (a, b))
    if a.shape != b.shape:
        return False
    bits = a.view(np.int64) == b.view(np.int64)
    return bool(np.all(bits | (np.isnan(a) & np.isnan(b))))


def equal_any(a, b):
    """same() for doubles, and for complex values (each part bit for bit) and string arrays (the same strings and
    <missing>, in the same shape)."""
    a, b = np.asarray(a), np.asarray(b)
    if a.dtype == object or b.dtype == object:
        return a.shape == b.shape and a.dtype == b.dtype and a.tolist() == b.tolist()
    if np.iscomplexobj(a) or np.iscomplexobj(b):
        return np.iscomplexobj(a) == np.iscomplexobj(b) and same(a.real, b.real) and same(a.imag, b.imag)
    return same(a, b)


def zero_sign_only(a, b):
    """True when a and b differ only in the sign of zeros."""
    a, b = (np.asarray(x, dtype=np.float64) for x in (a, b))
    return a.shape == b.shape and same(np.where(a == 0, 0.0, a), np.where(b == 0, 0.0, b))


def show(x):
    x = np.asarray(x)
    return repr(x.tolist() if x.size <= 12 else f"{x.shape} array")


def keep(x, axis):
    """A NumPy reduction without keepdims, as MATLAB's shape: 1×c along axis 0, r×1 along axis 1."""
    return tidy(np.expand_dims(x, axis))


def quiet(f):
    """f with NumPy's warnings off: the empty mean and the all-NaN nanmax warn, and their NaN is the answer."""
    with warnings.catch_warnings(), np.errstate(all="ignore"):
        warnings.simplefilter("ignore", RuntimeWarning)
        return f()


def extreme(a, axis, nanf):
    """[M, I] = max(A, [], dim) (min): nanmax (nanmin) of each lane, I the first place of that value, from 1. An
    all-NaN lane gives NaN with I = 1, as MATLAB. An empty lane gives two empty matrices the size of A."""
    if a.shape[axis] == 0:
        return tidy(a), tidy(a)
    vals = quiet(lambda: nanf(a, axis=axis, keepdims=True))
    allnan = np.all(np.isnan(a), axis=axis, keepdims=True)
    # numpy.nanargmax puts -inf where NaN was, so in [NaN, -Inf] it points at the NaN. MATLAB's index is the first
    # place that holds the value. An all-NaN lane matches nowhere, and argmax gives 0, so I = 1.
    idx = np.argmax(a == vals, axis=axis, keepdims=True)
    return tidy(vals), tidy(idx + 1.0)


def stable_pick(a, axis, idx):
    """The values of a at idx (from 1) along axis: what MATLAB's rule gives for max and min."""
    return tidy(np.take_along_axis(as2d(a), np.asarray(as2d(idx), dtype=np.int64) - 1, axis=axis))


def find(a, limit=None):
    """[k, rows, cols, values] = find(A, n): numpy.flatnonzero down the columns, from 1. A row gives rows, anything
    else columns, and a 0×0 matrix gives 0×0. One value that is 0 gives 0×0 too, as MATLAB."""
    r, c = a.shape
    k = np.flatnonzero(a.ravel(order="F"))[:limit]
    vals = [k + 1.0, k % r + 1.0, k // r + 1.0, a.ravel(order="F")[k]] if r else [k + 1.0] * 4

    def shape(v):
        if (r == 0 and c == 0) or (r == 1 and c == 1 and k.size == 0):
            return np.zeros((0, 0))
        return tidy(v.reshape(1, -1) if r == 1 else v.reshape(-1, 1))
    return [shape(np.asarray(v, dtype=np.float64)) for v in vals]


def trapz(a, axis, dx=None, x=None):
    """numpy.trapezoid along axis, in MATLAB's shape."""
    t = quiet(lambda: np.trapezoid(a, x=x, dx=1.0 if dx is None else dx, axis=axis))
    return keep(t, axis)

def nanvar(a, w, axis):
    """var(A, w, dim, 'omitnan'): numpy.nanvar with ddof = 1 - w, and 0 where one value is not NaN, as MATLAB."""
    kept = np.sum(~np.isnan(a), axis=axis, keepdims=True)
    many = quiet(lambda: np.nanvar(a, axis=axis, ddof=1 - w, keepdims=True))
    one = quiet(lambda: np.nanvar(a, axis=axis, ddof=0, keepdims=True))
    return tidy(np.where(kept == 1, one, many))


def nanmedian(a, axis):
    """numpy.median of the values of each lane that are not NaN. A lane with no other value gives NaN."""
    lanes = a if axis == 1 else a.T
    out = np.array([[np.median(x[~np.isnan(x)]) if np.any(~np.isnan(x)) else np.nan] for x in lanes], dtype=np.float64).reshape(-1, 1)
    return tidy(out if axis == 1 else out.T)


class Data(unittest.TestCase):
    def check(self, fn, reference, allow=None):
        """Each case of fn against reference(case): the same doubles and shape. allow(case, js, want) may accept a
        case NumPy itself leaves open, and is counted."""
        cases, bad, allowed = rows(fn), [], 0
        self.assertTrue(cases, f"no {fn} cases")
        for c in cases:
            js = [value(v) for v in c["out"]] if fn in MULTI else value(c["out"])
            want = quiet(lambda: reference(c))
            pairs = list(zip(js, want)) if isinstance(want, list) else [(js, want)]
            if all(same(a, b) for a, b in pairs):
                continue
            if allow and allow(c, js, want):
                allowed += 1
                continue
            where = (f"{c['in'][:1] + c['in'][2:]} on {show(matrix(c['in'][1]))}"
                     if isinstance(c["in"], list) and len(c["in"]) > 1 and c["in"][1] in INPUTS else show(c["in"]))
            bad.append(f"{fn}{where}: js {[show(a) for a, _ in pairs]}, numpy {[show(b) for _, b in pairs]}")
        report(self, fn, bad, len(cases), f", {allowed} only in the sign of a zero NumPy leaves open" if allowed else "")

    def test_sums(self):
        axis = lambda c: c["in"][-1] - 1  # noqa: E731
        self.check("sum", lambda c: tidy(np.sum(matrix(c["in"][1]), axis=axis(c), keepdims=True)))
        self.check("prod", lambda c: tidy(quiet(lambda: np.prod(matrix(c["in"][1]), axis=axis(c), keepdims=True))))
        self.check("mean", lambda c: tidy(quiet(lambda: np.mean(matrix(c["in"][1]), axis=axis(c), keepdims=True))))
        self.check("cumsum", lambda c: tidy(np.cumsum(matrix(c["in"][1]), axis=axis(c))))
        self.check("cumprod", lambda c: tidy(quiet(lambda: np.cumprod(matrix(c["in"][1]), axis=axis(c)))))

    def test_pairwise(self):
        self.check("pairwise", lambda c: np.sum(value(c["in"])))

    def test_statistics(self):
        def var(c, f):
            a, w, dim = matrix(c["in"][1]), c["in"][2], c["in"][3]
            # One value has no n - 1: MATLAB divides by 1 there, so var(5) is 0, where numpy.var(ddof=1) is NaN.
            ddof = 0 if a.shape[dim - 1] == 1 else 1 - w
            return tidy(quiet(lambda: f(a, axis=dim - 1, ddof=ddof, keepdims=True)))
        self.check("var", lambda c: var(c, np.var))
        self.check("std", lambda c: var(c, np.std))

        self.check("median", lambda c: tidy(quiet(lambda: np.median(matrix(c["in"][1]), axis=c["in"][2] - 1,
                                                                     keepdims=True))))

    def test_sort(self):
        def ref(c):
            a, axis = matrix(c["in"][1]), c["in"][2] - 1
            return [tidy(np.sort(a, axis=axis, kind="stable")), tidy(np.argsort(a, axis=axis, kind="stable") + 1.0)]
        self.check("sort", ref)

    def test_sort_down(self):
        """sort(A, dim, 'descend'): numpy.lexsort on (place, -x, not NaN), so NaN comes first, then the largest, and
        equal values keep their order, as MATLAB."""
        def ref(c):
            a, axis = matrix(c["in"][1]), c["in"][2] - 1
            m = a if axis == 1 else a.T
            order = np.array([np.lexsort((np.arange(m.shape[1]), -np.where(np.isnan(r), 0.0, r), ~np.isnan(r)))
                              for r in m], dtype=np.int64).reshape(m.shape)
            b, i = np.take_along_axis(m, order, axis=1), order + 1.0
            return [tidy(b if axis == 1 else b.T), tidy(i if axis == 1 else i.T)]
        self.check("sort_down", ref)

    def test_string_sort(self):
        """sort of string arrays: Python's order of str, stable, <missing> last going up and first going down."""
        cases, bad = rows("ssort"), []
        self.assertTrue(cases)
        for c in cases:
            v, dim, down = value(c["in"][0]), c["in"][1], c["in"][2]
            m = v if dim == 2 else v.T
            out, idx = np.empty(m.shape, dtype=object), np.zeros(m.shape)
            for l, lane in enumerate(m):
                present = sorted((k for k in range(len(lane)) if lane[k] is not None), key=lambda k: lane[k],
                                 reverse=down)
                # sorted(reverse=True) keeps equal items in their order, as MATLAB does.
                missing = [k for k in range(len(lane)) if lane[k] is None]
                order = missing + present if down else present + missing
                out[l] = [lane[k] for k in order]
                idx[l] = np.array(order) + 1.0
            want_s, want_i = (out, idx) if dim == 2 else (out.T, idx.T)
            got_s, got_i = value(c["out"][0]), value(c["out"][1])
            if got_s.shape != want_s.shape or list(got_s.reshape(-1)) != list(want_s.reshape(-1)) \
                    or not np.array_equal(np.asarray(got_i, dtype=float).reshape(want_i.shape), want_i):
                bad.append(f"ssort({c['in']}): js {c['out']}, python {want_s.tolist()} {want_i.tolist()}")
        report(self, "ssort", bad, len(cases))

    def test_max_min(self):
        for fn, nanf in (("max", np.nanmax), ("min", np.nanmin)):
            def ref(c, nanf=nanf):
                return list(extreme(matrix(c["in"][1]), c["in"][2] - 1, nanf))

            def tie(c, js, want):
                """A tie of 0 and -0: nanmax may keep either sign. The index must match, and the value must be the
                one at that index, the first of the tie, as MATLAB."""
                a, axis = matrix(c["in"][1]), c["in"][2] - 1
                return (same(js[1], want[1]) and zero_sign_only(js[0], want[0])
                        and same(js[0], stable_pick(a, axis, js[1])))
            self.check(fn, ref, tie)

    def test_nan_words(self):
        """'omitnan' is numpy.nansum, numpy.nanprod, numpy.nanmean, numpy.nancumsum, numpy.nancumprod and numpy.nanvar.
        One value that is not NaN is divided by 1, as MATLAB: var([NaN 5], 'omitnan') is 0. The median is numpy.median
        of the values of each lane that are not NaN, which is what numpy.nanmedian does with one lane (_nanmedian1d);
        its other path, numpy.ma.median, gives -0 for a lane of -0."""
        m = lambda c: matrix(c["in"][1])  # noqa: E731
        axis = lambda c: c["in"][-1] - 1  # noqa: E731
        for fn, f in (("nansum", np.nansum), ("nanprod", np.nanprod), ("nanmean", np.nanmean)):
            self.check(fn, lambda c, f=f: tidy(quiet(lambda: f(m(c), axis=axis(c), keepdims=True))))
        self.check("nancumsum", lambda c: tidy(np.nancumsum(m(c), axis=axis(c))))
        self.check("nancumprod", lambda c: tidy(quiet(lambda: np.nancumprod(m(c), axis=axis(c)))))
        self.check("nanvar", lambda c: nanvar(m(c), c["in"][2], axis(c)))
        self.check("nanstd", lambda c: tidy(np.sqrt(as2d(nanvar(m(c), c["in"][2], axis(c))))))
        self.check("nanmedian", lambda c: nanmedian(m(c), axis(c)))

    def test_include_nan(self):
        """'includenan' in max and min is numpy.max and numpy.min, which give NaN for a lane with NaN, and numpy.argmax
        and numpy.argmin, which give the place of its first NaN. The value is the one at that place, so a tie of 0
        and -0 keeps the first. cummax and cummin are numpy.maximum.accumulate and numpy.minimum.accumulate, where
        only the sign of a zero is open. max(A, b, 'includenan') is numpy.maximum."""
        for fn, f, arg in (("max_nan", np.max, np.argmax), ("min_nan", np.min, np.argmin)):
            def ref(c, f=f, arg=arg):
                a, axis = matrix(c["in"][1]), c["in"][2] - 1
                if a.shape[axis] == 0:
                    return [tidy(a), tidy(a)]
                vals, idx = f(a, axis=axis, keepdims=True), arg(a, axis=axis, keepdims=True)
                return [tidy(np.where(np.isnan(vals), vals, np.take_along_axis(a, idx, axis=axis))), tidy(idx + 1.0)]
            self.check(fn, ref)
        for fn, f in (("cummax_nan", np.maximum), ("cummin_nan", np.minimum)):
            self.check(fn, lambda c, f=f: tidy(f.accumulate(matrix(c["in"][1]), axis=c["in"][2] - 1)),
                       lambda c, js, want: zero_sign_only(js, want))
        self.check("max_pair_nan", lambda c: tidy(np.maximum(matrix(c["in"][1]), 0.5)))

    def test_all(self):
        """f(A, 'all') is f along the column A(:): the values in the order of the columns, as one lane. max and min of
        an empty A give the shapes that MATLAB R2026b shows: 0×0 for [], 0×1 for 0×n and 1×0 for n×0."""
        col = lambda c: matrix(c["in"][1]).reshape(-1, 1, order="F")  # noqa: E731
        col = lambda c, col=col: np.ascontiguousarray(col(c))  # noqa: E731
        for fn, f in (("sum_all", np.sum), ("prod_all", np.prod), ("mean_all", np.mean), ("median_all", np.median),
                      ("nansum_all", np.nansum), ("nanprod_all", np.nanprod), ("nanmean_all", np.nanmean)):
            self.check(fn, lambda c, f=f: tidy(quiet(lambda: f(col(c), axis=0, keepdims=True))))
        self.check("nanmedian_all", lambda c: nanmedian(col(c), 0))
        # any and all give a logical value, 1×1.
        self.check("any_all", lambda c: np.any(np.where(np.isnan(col(c)), 0.0, col(c)), axis=0, keepdims=True))
        self.check("all_all", lambda c: np.all(col(c), axis=0, keepdims=True))

        def var(c):
            a, w = col(c), c["in"][2]
            return tidy(quiet(lambda: np.var(a, axis=0, ddof=0 if a.shape[0] == 1 else 1 - w, keepdims=True)))
        self.check("var_all", var)
        self.check("nanvar_all", lambda c: nanvar(col(c), c["in"][2], 0))
        for fn, nanf in (("max_all", np.nanmax), ("min_all", np.nanmin)):
            def ref(c, nanf=nanf):
                a = matrix(c["in"][1])
                if a.size == 0:
                    shape = (0, 0) if a.shape == (0, 0) else (0, 1) if a.shape[0] == 0 else (1, 0)
                    return [np.zeros(shape), np.zeros(shape)]
                return list(extreme(col(c), 0, nanf))

            def tie(c, js, want):
                return (same(js[1], want[1]) and zero_sign_only(js[0], want[0])
                        and same(js[0], stable_pick(col(c), 0, js[1])))
            self.check(fn, ref, tie)

    def test_find_last(self):
        def ref(c):
            a, limit = matrix(c["in"][1]), c["in"][2]
            r, cols = a.shape
            flat = a.ravel(order="F")
            k = np.flatnonzero(flat)
            k = k[max(k.size - limit, 0):]
            vals = [k + 1.0, k % r + 1.0, k // r + 1.0, flat[k]] if r else [k + 1.0] * 4

            def shape(v):
                if (r == 0 and cols == 0) or (r == 1 and cols == 1 and k.size == 0):
                    return np.zeros((0, 0))
                return tidy(v.reshape(1, -1) if r == 1 else v.reshape(-1, 1))
            return [shape(np.asarray(v, dtype=np.float64)) for v in vals]
        self.check("find_last", ref)

    def test_complex_nan(self):
        """numpy.nansum, numpy.nanmean and numpy.nanvar on complex128, where a value with a NaN part is left out. The
        median is the one of MATLAB's order (oracle._cmedian) on what is left. The mean of a lane with nothing left is
        NaN with no imaginary part, as MATLAB R2026b gives (matlab_values.json). max and min with 'includenan' give the
        first value of the lane with a NaN part, itself, and its place, also as MATLAB R2026b."""
        refs = {
            "cnansum": lambda z, c: narrow(np.nansum(z, axis=c["in"][-1] - 1, keepdims=True)),
            # A lane with no value left is 0 / 0: NaN + NaNi in NumPy, and NaN, with no imaginary part, in MATLAB.
            "cnanmean": lambda z, c: narrow(np.where(np.all(np.isnan(z), axis=c["in"][-1] - 1, keepdims=True), complex(np.nan, 0.0),
                                                     np.nanmean(z, axis=c["in"][-1] - 1, keepdims=True))),
            "cnanmedian": lambda z, c: _cmedian(z, c["in"][-1] - 1, True),
            "cnanvar": lambda z, c: nanvar(z, c["in"][1], c["in"][2] - 1),
        }
        for fn in ("cmax_nan", "cmin_nan"):
            cases, bad = rows(fn), []
            self.assertTrue(cases, f"no {fn} cases")
            for c in cases:
                z, axis = np.asarray(as2d(value(c["in"][0])), dtype=np.complex128), c["in"][1] - 1
                (m, i), (plain_m, plain_i) = ([as2d(value(v)) for v in pair] for pair in c["out"])
                if z.shape[axis] == 0:
                    want_m, want_i = plain_m, plain_i
                else:
                    mask = np.isnan(z)
                    on, first = mask.any(axis=axis, keepdims=True), np.argmax(mask, axis=axis, keepdims=True)
                    want_m = np.where(on, np.take_along_axis(z, first, axis=axis), plain_m)
                    want_i = np.where(on, first + 1.0, plain_i)
                if not (equal_any(np.asarray(m, dtype=np.complex128), np.asarray(want_m, dtype=np.complex128)) and same(i, want_i)):
                    bad.append(f"{fn}{c['in'][1:]} on {show(z)}: js {show(m)} at {show(i)}, want {show(want_m)} at {show(want_i)}")
            report(self, fn, bad, len(cases))
        for fn, ref in refs.items():
            cases, bad = rows(fn), []
            self.assertTrue(cases, f"no {fn} cases")
            for c in cases:
                z = np.asarray(as2d(value(c["in"][0])), dtype=np.complex128)
                js, want = value(c["out"]), quiet(lambda: ref(z, c))
                if not equal_any(as2d(js), as2d(want)):
                    bad.append(f"{fn}{c['in'][1:]} on {show(z)}: js {show(js)}, numpy {show(want)}")
            report(self, fn, bad, len(cases))

    def test_any_all(self):
        # any skips a NaN, as MATLAB (any(NaN) is false): numpy.any of the values with each NaN made 0. all is numpy.all.
        for fn, f in (("any", lambda a, **k: np.any(np.where(np.isnan(a), 0.0, a), **k)), ("all", np.all)):
            self.check(fn, lambda c, f=f: tidy(f(matrix(c["in"][1]), axis=c["in"][2] - 1, keepdims=True)
                                               .astype(np.float64)))

    def test_diff(self):
        self.check("diff", lambda c: tidy(quiet(lambda: np.diff(matrix(c["in"][1]), n=c["in"][2],
                                                                axis=c["in"][3] - 1))))

    def test_trapz(self):
        self.check("trapz", lambda c: trapz(matrix(c["in"][1]), c["in"][2] - 1))
        self.check("trapz_h", lambda c: trapz(matrix(c["in"][1]), c["in"][3] - 1, dx=np.float64(c["in"][2])))
        self.check("trapz_x", lambda c: trapz(matrix(c["in"][1]), c["in"][3] - 1,
                                              x=np.ravel(as2d(value(c["in"][2])))))
        self.check("trapz_X", lambda c: trapz(matrix(c["in"][1]), c["in"][3] - 1, x=as2d(value(c["in"][2]))))

    def test_cumtrapz(self):
        """cumtrapz: the steps of SciPy's cumulative_trapezoid with initial=0, on NumPy (oracle.cumtrapz_ref)."""
        ref = lambda c, **k: tidy(cumtrapz_ref(matrix(c["in"][1]), c["in"][-1] - 1, **k))  # noqa: E731
        self.check("cumtrapz", ref)
        self.check("cumtrapz_h", lambda c: ref(c, dx=np.float64(c["in"][2])))
        self.check("cumtrapz_x", lambda c: ref(c, x=np.ravel(as2d(value(c["in"][2])))))
        self.check("cumtrapz_X", lambda c: ref(c, x=as2d(value(c["in"][2]))))

    def test_complex_cumtrapz(self):
        """cumtrapz of complex matrices: both parts bit for bit, on complex128."""
        for fn in ("ccumtrapz", "ccumtrapz_h"):
            cases, bad = rows(fn), []
            self.assertTrue(cases)
            for c in cases:
                z, dim = as2d(value(c["in"][0])), c["in"][-1]
                dx = np.float64(c["in"][1]) if fn == "ccumtrapz_h" else 1.0
                want = np.asarray(quiet(lambda: cumtrapz_ref(z, dim - 1, dx=dx)), dtype=np.complex128)
                got = np.asarray(value(c["out"]), dtype=np.complex128).reshape(want.shape) \
                    if np.size(value(c["out"])) == want.size else None
                # A result with no imaginary part comes back real, as MATLAB: then want must have none.
                real = not np.iscomplexobj(value(c["out"]))
                if got is None or not (same(got.real, want.real) and same(got.imag, want.imag)) \
                        or (real and np.any(want.imag != 0)):
                    bad.append(f"{fn}({show(z)}, {dim}): js {show(value(c['out']))}, numpy {show(want)}")
            report(self, fn, bad, len(cases))

    def test_mode_unique(self):
        """mode: numpy.unique with return_counts on each lane without NaN, and each NaN as a value that comes once; unique: numpy.unique(A(:), return_index,
        return_inverse, equal_nan=False), and in the order of ia with 'stable' (oracle.mode_ref, unique_ref)."""
        self.check("mode", lambda c: mode_ref(matrix(c["in"][1]), c["in"][2] - 1))
        self.check("unique", lambda c: unique_ref(matrix(c["in"][1]), c["in"][2]))

    def test_unique_options(self):
        """unique with 'stable', 'last' and 'rows', of numbers, complex values and string arrays: a stable
        numpy.lexsort on MATLAB's order of each value (oracle.unique_ref). For rows of numbers without NaN, the rows
        must also be those of numpy.unique(A, axis=0), and ic the same as its inverse."""
        cases, bad, rows_np = rows("unique_opts"), [], 0
        self.assertTrue(cases)
        for c in cases:
            v, stable, last, by_rows = value(c["in"][0]), *c["in"][1:]
            v = v if np.ndim(v) == 2 else as2d(v)
            want = quiet(lambda: unique_ref(v, stable=stable, last=last, rows=by_rows))
            js = [value(x) for x in c["out"]]
            ok = all(equal_any(a, b) for a, b in zip(js, want))
            if ok and by_rows and not stable and v.dtype == np.float64 and v.size and not np.isnan(v).any():
                u, inv = np.unique(v, axis=0, return_inverse=True)
                rows_np += 1
                # -0 and 0 are equal in a row, so only the values are compared, not the sign of a zero.
                ok = zero_sign_only(as2d(js[0]), u) and same(as2d(js[2]).ravel(), np.ravel(inv) + 1.0)
            if not ok:
                bad.append(f"unique({show(v)}, stable={stable}, last={last}, rows={by_rows}): js {[show(a) for a in js]}, "
                           f"python {[show(b) for b in want]}")
        report(self, "unique_opts", bad, len(cases), f", {rows_np} rows also as numpy.unique(axis=0)")

    def test_complex_cov(self):
        """The reference for complex cov and corrcoef is the conjugate of numpy.cov and numpy.corrcoef, but for rounding."""
        rng, bad = np.random.default_rng(1), []
        for n in range(200):
            X = rng.normal(size=(int(rng.integers(3, 9)), int(rng.integers(2, 5))), scale=3) + 1j * rng.normal(size=1)
            X = X + 1j * rng.normal(size=X.shape)
            for got, want in ((ccov_ref(X, 0), np.cov(X, rowvar=False)), (ccov_ref(X, 1), np.cov(X, rowvar=False, ddof=0)), (ccorrcoef_ref(X), np.corrcoef(X, rowvar=False))):
                if not np.allclose(got, np.conj(want), rtol=1e-12, atol=1e-12):
                    bad.append(f"case {n}: {got}, numpy {want}")
        report(self, "complex cov and corrcoef against numpy", bad, 600)

    def test_cov_corrcoef(self):
        """cov and corrcoef: the steps of numpy.cov and numpy.corrcoef with rowvar=False, each sum of products by
        Dot2 instead of BLAS (oracle.cov_ref, corrcoef_ref). AUDIT.md lists where numpy.cov itself differs."""
        self.check("cov", lambda c: cov_ref(matrix(c["in"][1]), c["in"][2]))
        self.check("corrcoef", lambda c: corrcoef_ref(matrix(c["in"][1])))

    def test_find(self):
        self.check("find", lambda c: find(matrix(c["in"][1])))
        self.check("find_n", lambda c: find(matrix(c["in"][1]), c["in"][2]))

    def test_first_dim(self):
        def ref(c):
            r, cols = matrix(c["in"]).shape
            return np.float64(1 if r != 1 else 2 if cols != 1 else 1)
        self.check("firstDim", ref)

    def test_fmax(self):
        self.check("fmax", lambda c: [np.fmax(value(c["in"][0]), value(c["in"][1])),
                                      np.fmin(value(c["in"][0]), value(c["in"][1]))])


if __name__ == "__main__":
    unittest.main()
