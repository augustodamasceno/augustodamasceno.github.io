#!/usr/bin/env python3
"""
  Alisti Arrays and Sets Reference

  Copyright (c) 2026, Augusto Damasceno.
  All rights reserved.

  SPDX-License-Identifier: BSD-2-Clause
"""

__author__ = "Augusto Damasceno"
__version__ = "0.1"
__copyright__ = "Copyright (c) 2026, Augusto Damasceno."
__license__ = "BSD-2-Clause"

# The functions of alisti/src/sets.js with NumPy, in the same order of checks. oracle.py calls run().

import math

import numpy as np

import oracle as O
from oracle import EngineError

FUNCTIONS = O.SETS


def is_single(v):
    return not (O.is_box(v) or O.is_fn(v) or O.is_char(v) or O.is_str(v) or O.is_complex(v)) and O.numel(v) == 1


def single(v):
    return np.float64(O.as2d(O.to_double(v)).reshape(-1)[0]) if is_single(v) else np.float64(np.nan)


def numbers(name, v, real=True, text=False):
    for test, code in ((O.is_fn, "fnop"), (O.is_cell, "cellop"), (O.is_struct, "structop"), (O.is_str, "strop")):
        if test(v):
            raise EngineError(code, name)
    if not text and O.is_char(v):
        raise EngineError("text", name)
    if real and O.is_complex(v):
        raise EngineError("complex", name)
    return O.as2d(O.to_double(v))


def moved(v, turn):
    """turn, a NumPy function, on the places of v of any kind."""
    if O.is_box(v):
        out = turn(v.v)
        return O._box(v, *out.shape, list(out.reshape(-1)))
    return O.tidy(np.ascontiguousarray(turn(v))) if O.is_mat(v) else v


def no_value(v):
    return O.is_mat(v) and not O.is_char(v) and not O.is_str(v) and not v.size


def column(items):
    return O.tidy(np.array(list(items), dtype=np.float64).reshape(-1, 1))


def whole(a, lo, hi):
    return bool(np.all(np.isfinite(a) & (a == np.floor(a)) & (a >= lo) & (a <= hi)))


def size_pair(name, v):
    a = numbers(name, v)
    if a.size != 2 or not whole(a, 0, O.MAX):
        raise EngineError("sizes", name)
    return tuple(int(x) for x in a.reshape(-1))


def sizes_for(name, v, count):
    """The sizes of an array of two dimensions or more, seen with count subscripts: the last one runs over all the
    dimensions left, and a dimension past the last has size 1, as MATLAB."""
    a = numbers(name, v, text=True)
    if a.size < 2 or 1 not in a.shape or not whole(a, 0, 2.0 ** 53):
        raise EngineError("sizes", name)
    dims = [int(x) for x in a.reshape(-1)]
    if count < len(dims):
        return [*dims[:count - 1], math.prod(dims[count - 1:])]
    return dims + [1] * (count - len(dims))


def sub2ind(values):
    name = "sub2ind"
    dims = sizes_for(name, values[0], len(values) - 1)
    subs = [numbers(name, v) for v in values[1:]]
    size = next((v.shape for v in subs if v.size != 1), subs[0].shape)
    if any(v.size != 1 and v.shape != size for v in subs):
        raise EngineError("samesize", name)
    if not all(((v >= 1) & (v <= d)).all() for v, d in zip(subs, dims)):
        raise EngineError("subrange", name)
    subs = [np.broadcast_to(v, size) for v in subs]
    if not subs[0].size:
        return O.tidy(np.zeros(size))
    if all((v == np.floor(v)).all() for v in subs) and math.prod(dims) < 2 ** 53:
        return O.tidy(np.ravel_multi_index([v.astype(int) - 1 for v in subs], dims, order="F") + 1.0)
    # A subscript with a fraction goes through the same sum, as MATLAB.
    out, step = np.zeros(size), 1.0
    for d, v in enumerate(subs):
        out, step = out + ((v - 1) * step if d else v), step * dims[d]
    return O.tidy(out)


def ind2sub(values, n):
    dims = sizes_for("ind2sub", values[0], max(n, 1))
    a = numbers("ind2sub", values[1])
    if n < 2:
        return [O.tidy(a)]  # as it is, with no look at the size, as MATLAB
    if not whole(a, 1, math.prod(dims)):
        raise EngineError("subrange", "ind2sub")
    if not a.size:
        return [O.tidy(np.zeros(a.shape)) for _ in dims]
    return [O.tidy(x + 1.0) for x in np.unravel_index(a.astype(int) - 1, dims, order="F")]


def alike(first, items, size, kind):
    """The array of these single values, all of the class kind."""
    if O.is_typed(first):
        return O._box(first, *size, [x.v[0, 0] for x in items])
    if kind == "cell":
        return O.Cell(O.objects(*size, [x.v[0, 0] for x in items]))
    a = np.array([O.as2d(O.to_double(x))[0, 0] for x in items]).reshape(size)
    return O.to_char(a) if kind == "char" else a != 0 if kind == "logical" else O.narrow(a) if np.iscomplexobj(a) else O.tidy(a)


def accumarray(values, call):
    name = "accumarray"
    subs, vals = numbers(name, values[0]), values[1]
    size, fun, fill = (values[k] if len(values) > k else None for k in (2, 3, 4))
    custom = fun is not None and not no_value(fun)
    if custom and not O.is_fn(fun):
        raise EngineError("accfun", name)
    if not custom or O.is_str(vals) or O.is_cell(vals) or O.is_struct(vals) or O.is_fn(vals):
        vals = numbers(name, vals)
    n, d = subs.shape
    if n == 0 or not 1 <= d <= 2 or not whole(subs, 1, O.MAX):
        raise EngineError("accsubs", name)
    count = O.numel(vals)
    if count != 1 and (count != n or 1 not in O.shape(vals)):
        raise EngineError("accvals", name)
    s = subs.astype(int) - 1
    r, c = int(s[:, 0].max()) + 1, int(s[:, 1].max()) + 1 if d == 2 else 1
    if size is not None and not no_value(size):
        m, w = size_pair(name, size)
        if m < r or w < c or (d == 1 and w != 1):
            raise EngineError("accsize", name)
        r, c = m, w
    if r * c > O.MAX:
        raise EngineError("big")
    plain = fill is None or no_value(fill)
    # The place of each value, down the columns.
    place = s[:, 0] + (s[:, 1] * r if d == 2 else 0)
    if not custom:
        if not plain and not is_single(fill):
            raise EngineError("scalar", name)
        rest = 0.0 if plain else single(fill)
        if O.is_logical(fill):
            raise EngineError("accfill", name)
        with np.errstate(all="ignore"):
            out = np.bincount(place, weights=np.broadcast_to(vals.reshape(-1), n), minlength=r * c)
        out[np.bincount(place, minlength=r * c) == 0] = rest
        return O.tidy(out.reshape(r, c, order="F"))
    # fun gets the values in their own class, and the result has the class that fun gives, as MATLAB: max of logical values
    # is logical, and a cell from fun gives a cell array. The groups go in the order of their places in the result.
    out, first = [None] * (r * c), None
    for p in np.unique(place):
        at = np.flatnonzero(place == p) if count != 1 else np.zeros(int((place == p).sum()), dtype=int)
        y = call(fun, [moved(vals if O.is_box(vals) else O.as2d(vals), lambda m: m.reshape(-1, 1)[at])])  # noqa: B023
        if O.is_fn(y) or O.is_str(y) or O.is_struct(y) or O.numel(y) != 1:
            raise EngineError("accfun", name)
        first = y if first is None else first
        if O.class_of(first) != O.class_of(y):
            raise EngineError("accfun", name)
        out[p] = y
    # max and min of letters give the letter here, as MATLAB, where max('abc') alone is its code.
    kind = "char" if O.is_char(vals) and fun.name in ("max", "min") else O.class_of(first)
    if not plain and (O.numel(fill) != 1 or O.class_of(fill) != kind):
        raise EngineError("accfill", name)
    # A place that no row of subs names: fill, or the 0 of the class, or [] in a cell array.
    rest = (fill if not plain else O._box(first, 1, 1, [first.v.dtype.type(0)]) if O.is_typed(first)
            else O.Cell(O.objects(1, 1, [np.zeros((0, 0))])) if kind == "cell" else np.float64(0))
    out = [rest if y is None else y for y in out]
    return alike(first, [out[i + r * j] for i in range(r) for j in range(c)], (r, c), kind)


# ----- Sets -----
def side(name, v):
    """(kind, array): string, cell (an object array of texts), char, logical or double."""
    if O.is_fn(v):
        raise EngineError("fnop", name)
    if O.is_struct(v):
        raise EngineError("structop", name)
    if O.is_str(v):
        return "string", v
    if O.is_cell(v):
        if not all(O.is_char(x) and x.shape[0] <= 1 for x in O._items(v)):
            raise EngineError("celltext", name)
        return "cell", O.strings(*v.v.shape, [O.text_of(x) for x in O._items(v)])
    return "char" if O.is_char(v) else "logical" if O.is_logical(v) else "double", O.as2d(v)


def as_text(name, s):
    kind, a = s
    if kind in ("string", "cell"):
        return s
    if kind != "char":
        raise EngineError("setkind", name)
    if a.shape[0] > 1:
        raise EngineError("textrow", name)
    return "text", O.strings(1, 1, [O.text_of(a)])


def sides(name, a, b, strict, first=False):
    x, y = side(name, a), side(name, b)
    if x[0] in ("string", "cell") or y[0] in ("string", "cell"):
        x, y = as_text(name, x), as_text(name, y)
    elif strict and x[0] != y[0]:
        if "char" in (x[0], y[0]):
            raise EngineError("setkind", name)
        # Logical values beside numbers are numbers, as MATLAB, and setdiff keeps the class of its first value.
        if not first:
            x, y = ("double", x[1]), ("double", y[1])
    return x, y


def options(name, values, allowed):
    got = {}
    for v in values:
        w = O.word_of(v)
        group = {"rows": "rows", "stable": "order", "sorted": "order"}.get(w)
        if group not in allowed or group in got:
            raise EngineError("setopt", name)
        got[group] = w
    return "rows" in got, got.get("order") == "stable"


def fit(name, x, y, rows):
    if rows and (x[1].dtype == object or x[1].shape[1] != y[1].shape[1]):
        raise EngineError("setrows", name)


def coded(a):
    """The values as numbers or texts that NumPy compares."""
    return a if a.dtype == object else O.as2d(O.to_double(a))


def lines(a, rows):
    """The units of a set: its rows, or its values down the columns."""
    return coded(a) if rows else coded(a).reshape(-1, 1, order="F")


def equal(u, table):
    """Which rows of table equal u. NaN and <missing> equal nothing."""
    if table.dtype == object:
        return np.array([all(p is not None and p == q for p, q in zip(u, t)) for t in table], dtype=bool)
    return np.all(table == u, axis=1)


def match(ux, uy):
    """For each unit of x, the first place in y, from 1, or 0."""
    if ux.shape[1] == 1 and ux.dtype != object:
        # numpy.isin, and numpy.unique for the first place of each value.
        a, b = ux[:, 0], uy[:, 0]
        found = np.isin(a, b)
        u, first = np.unique(b, return_index=True)
        return np.where(found, first[np.minimum(np.searchsorted(u, a), max(u.size - 1, 0))] + 1, 0) if b.size else np.zeros(a.size, int)
    out = np.zeros(len(ux), dtype=int)
    for i, u in enumerate(ux):
        hit = equal(u, uy)
        out[i] = np.argmax(hit) + 1 if hit.any() else 0
    return out


def ismember(values):
    name = "ismember"
    rows, _ = options(name, values[2:], ("rows",))
    x, y = sides(name, values[0], values[1], False)
    fit(name, x, y, rows)
    at = match(lines(x[1], rows), lines(y[1], rows)).astype(np.float64)
    at = at.reshape(-1, 1) if rows else at.reshape(x[1].shape, order="F")
    return [at > 0, O.tidy(at)]


def set_call(name, values):
    rows, stable = options(name, values[2:], ("rows", "order"))
    x, y = sides(name, values[0], values[1], True, name == "setdiff")
    fit(name, x, y, rows)
    ux, uy = lines(x[1], rows), lines(y[1], rows)
    # The first of each value; one that equals nothing is always its own first.
    first = lambda u: (lambda m: (m == 0) | (m == np.arange(len(u)) + 1))(match(u, u))  # noqa: E731
    in_y, in_x = match(ux, uy), match(uy, ux)
    keep_x = first(ux) & {"union": True, "intersect": in_y > 0, "setdiff": in_y == 0, "setxor": in_y == 0}[name]
    keep_y = first(uy) & (in_x == 0) if name in ("union", "setxor") else np.zeros(len(uy), dtype=bool)
    px, py = np.flatnonzero(keep_x), np.flatnonzero(keep_y)
    table = np.concatenate([ux[px], uy[py]])
    n, width = table.shape
    order = np.arange(n)
    if not stable and n:
        order = O.as2d(O.unique_ref(table, rows=True)[1]).reshape(-1).astype(int) - 1
    table = table[order]
    # A row when the sides are rows, a column otherwise. A 0x0 side is no row, as MATLAB.
    shaped = [s[1].shape for s in ((x,) if name == "setdiff" else (x, y))]
    if rows:
        size = (n, width)
    else:
        size = (1, n) if all(r == 1 for r, _ in shaped) else (n, 1)
    kinds = {x[0], y[0]}
    if "string" in kinds:
        C = O.strings(*size, list(table.reshape(-1)))
    elif "cell" in kinds:
        # The cells themselves, so a '' keeps its size.
        cells = lambda v: O._items_f(v) if O.is_cell(v) else [v]  # noqa: E731
        both = [cells(values[0])[i] for i in px] + [cells(values[1])[i] for i in py]
        C = O.Cell(O.objects(*size, [both[i] for i in order]))
    else:
        t = table.reshape(size)
        C = O.to_char(t) if x[0] == "char" else t != 0 if x[0] == "logical" else O.narrow(t)
    from_x = order < len(px)
    ia = column(px[order[from_x]] + 1)
    if name == "setdiff":
        return [C, ia]
    if name == "intersect":
        return [C, ia, column(in_y[px[order]])]
    return [C, ia, column(py[order[~from_x] - len(px)] + 1)]


def sortrows(values):
    name = "sortrows"
    a = values[0]
    if O.is_str(a) or O.is_cell(a):
        # Texts by their place among all the texts of the array, <missing> last.
        items = list(a.reshape(-1)) if O.is_str(a) else [O.word_of(x) if O.is_char(x) else None for x in O._items(a)]
        if O.is_cell(a) and None in items:
            raise EngineError("celltext", name)
        place = {s: k for k, s in enumerate(sorted({s for s in items if s is not None}))}
        a = np.array([place.get(s, np.nan) for s in items], dtype=np.float64).reshape(O.shape(a))
    else:
        a = numbers(name, a, text=True)
    r, c = a.shape
    rest, turn = list(values[1:]), None
    if rest and (O.is_char(rest[-1]) or O.is_str(rest[-1])):
        start = (O.word_of(rest.pop()) or "").lower()
        turn = next((w for w in ("ascend", "descend") if start and w.startswith(start)), None)
        if turn is None:
            raise EngineError("sortdir", name)
    if len(rest) > 1:
        raise EngineError("sortdir", name)
    cols = np.arange(1.0, c + 1)
    if rest:
        w = numbers(name, rest[0])
        cols = w.reshape(-1)
        if (cols.size and 1 not in w.shape) or not whole(np.abs(cols), 1, c) or (turn and np.any(cols < 0)):
            raise EngineError("rowcols", name)
    keys = []
    for j in cols:
        x, down = a[:, int(abs(j)) - 1], j < 0 or turn == "descend"
        nan = np.isnan(x)
        value = np.where(nan, 0.0, x)
        keys += [nan == (not down), -value if down else value]
    idx = np.lexsort(keys[::-1]) if keys else np.arange(r)
    return [moved(values[0], lambda m: m[idx]), column(idx + 1)]


def randi(values, names):
    name = "randi"
    ends = list(numbers(name, values[0]).reshape(-1))
    if len(ends) == 1:
        ends = [np.float64(1), *ends]
    if len(ends) != 2 or not whole(np.array(ends), -(2.0 ** 52), 2.0 ** 52) or ends[0] > ends[1]:
        raise EngineError("randrange", name)
    for v in values[1:]:
        numbers(name, v)
    m, n = O.size_args(name, [O.to_double(v) for v in values[1:]])
    u = O.generator(names).random_sample(m * n).reshape(m, n, order="F")  # down the columns, as MATLAB
    return O.tidy(ends[0] + np.floor((ends[1] - ends[0] + 1) * u))


def square(n):
    """A magic square with NumPy's rolls and blocks."""
    k = np.arange(1, n + 1)
    i, j = np.meshgrid(k, k, indexing="ij")
    if n % 2:
        return n * np.mod(i + j - (n + 3) // 2, n) + np.mod(i + 2 * j - 2, n) + 1
    if n % 4 == 0:
        m = np.arange(1, n * n + 1).reshape(n, n)
        half = np.isin(k % 4, (2, 3))
        return np.where(np.equal.outer(half, half), n * n + 1 - m, m)
    p = n // 2
    q = square(p)
    m = np.block([[q, q + 2 * p * p], [q + 3 * p * p, q + p * p]])
    if n == 2:
        return m
    t = (n - 2) // 4
    swap = np.zeros((p, n), dtype=bool)
    swap[:, :t] = True
    swap[:, n - t + 1:] = True
    swap[t, 0], swap[t, t] = False, True
    top, low = m[:p], m[p:]
    return np.concatenate([np.where(swap, low, top), np.where(swap, top, low)])


def run(name, values, n, names, call):
    a = values[0] if values else None
    if name in ("isvector", "isrow", "iscolumn", "isscalar", "ismatrix"):
        r, c = (1, 1) if O.is_fn(a) else O.shape(a)
        out = {"isvector": 1 in (r, c), "isrow": r == 1, "iscolumn": c == 1, "isscalar": (r, c) == (1, 1), "ismatrix": True}
        return [np.array([[out[name]]])]
    if name == "nnz":
        return [np.float64(np.count_nonzero(numbers(name, a, real=False)))]
    if name in ("flip", "rot90"):
        # A dimension past 2 has one place, so the values stay.
        if name == "flip" and len(values) > 1 and is_single(values[1]) and single(values[1]) >= 3 and O.integer(single(values[1])):
            return [a]
        if O.is_fn(a):
            raise EngineError("fnop", name)
        if name == "flip":
            d = single(values[1]) if len(values) > 1 else 2 if O.shape(a)[0] == 1 else 1
            if d not in (1, 2):
                raise EngineError("dim", name)
            return [moved(a, lambda m: np.flip(m, int(d) - 1))]
        k = single(values[1]) if len(values) > 1 else 1.0
        if not np.isfinite(k) or k != np.floor(k):
            raise EngineError("integer", name)
        return [moved(a, lambda m: np.rot90(m, int(k) % 4))]
    if name == "sub2ind":
        return [sub2ind(values)]
    if name == "ind2sub":
        return ind2sub(values, n)
    if name == "accumarray":
        return [accumarray(values, call)]
    if name == "ismember":
        return ismember(values)
    if name == "sortrows":
        return sortrows(values)
    if name == "randi":
        return [randi(values, names)]
    if name == "magic":
        # A side that is not whole loses its fraction, and one below 0 is 0, as MATLAB.
        k, most = np.floor(single(a)), int(np.sqrt(O.MAX))
        k = np.float64(0) if k < 0 else k
        if not whole(k, 0, most):
            raise EngineError("magicside", name)
        return [O.tidy(square(int(k)).astype(np.float64).reshape(int(k), int(k)))]
    if name == "eps":
        if not values:
            return [np.float64(np.finfo(np.float64).eps)]
        # numpy.spacing, but at realmax, where it gives Inf, the distance to the double before it: 2^971.
        x, most = np.abs(numbers(name, a)), np.finfo(np.float64).max
        with np.errstate(invalid="ignore"):
            return [O.tidy(np.where(x == most, most - np.nextafter(most, 0), np.spacing(x)))]
    if name in ("realmax", "realmin"):
        return [np.float64(getattr(np.finfo(np.float64), "max" if name == "realmax" else "tiny"))]
    return set_call(name, values)
