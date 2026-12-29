#!/usr/bin/env python3
"""
  Alisti Plots Reference

  Copyright (c) 2026, Augusto Damasceno.
  All rights reserved.

  SPDX-License-Identifier: BSD-2-Clause
"""

__author__ = "Augusto Damasceno"
__version__ = "0.1"
__copyright__ = "Copyright (c) 2026, Augusto Damasceno."
__license__ = "BSD-2-Clause"

# The reference of alisti/src/plots.js: what each plot statement gives to the page, with NumPy. fplot takes the same steps in Python.

import math

import numpy as np

import oracle as o
import stats_ref

NO_LINE = {"line": "none", "marker": "none", "color": None}
LINE = {"line": "-", "marker": "none", "color": None}


def contour_curves(x, y, z, level):
    """The curves of one level, as lists of points. x, y and z are grids of the same size. The rule comes from what contour gives in
    MATLAB R2026b. The high side is on the left. The pieces of a row of cells join first, then they join the open curves of
    the rows before, where the ends are the same doubles. Open curves come first, then the closed ones."""
    m, n = z.shape
    inside = z >= level

    def cut(p, q):
        t = (level - z[p]) / (z[q] - z[p])
        return float(x[p] + t * (x[q] - x[p])), float(y[p] + t * (y[q] - y[p]))

    def segments(i, j):
        """The pieces of a cell: where each starts and ends, as (point, column of the side of the cell it is on, or None)."""
        a, b, c, d = four = [(i, j), (i, j + 1), (i + 1, j + 1), (i + 1, j)]
        column = {(a, d): j, (d, a): j, (b, c): j + 1}
        holes = [k for k in range(4) if not np.isfinite(z[four[k]])]
        if len(holes) > 1:
            return []
        if holes:
            u, v, w = (four[(holes[0] + k) % 4] for k in (1, 2, 3))
            around = [((u, v), False), ((v, w), False), ((u, w), True)]
        else:
            around = [((a, b), False), ((b, c), False), ((d, c), True), ((a, d), True)]
        starts, ends = [], []
        for (p, q), back in around:
            if inside[p] != inside[q]:
                (starts if inside[q if back else p] else ends).append((cut(p, q), column.get((p, q))))
        if len(starts) < 2:
            return list(zip(starts, ends))
        joined = (((z[a] + z[b]) + z[c]) + z[d]) / 4 >= level
        if inside[a]:  # starts: low, high. ends: right, left
            low, high, right, left = *starts, *ends
            return [(high, left), (low, right)] if joined else [(low, left), (high, right)]
        right, left, low, high = *starts, *ends
        return [(left, low), (right, high)] if joined else [(left, high), (right, low)]

    def strip(i):
        """The segments of a row of cells joined across the sides between them."""
        parts = [s for j in range(n - 1) for s in segments(i, j)]
        takes = {s[0]: k for k, s in enumerate(parts) if s[0][1] is not None}
        ended = {s[1] for s in parts}
        out = []
        for start, end in parts:
            if start in takes and start in ended:
                continue
            piece = [start[0], end[0]]
            while end[1] is not None and end in takes:
                end = parts[takes[end]][1]
                piece.append(end[0])
            out.append(piece)
        return out

    count, open_, closed = 0, [], []  # open: [points, its number, the first number of its pieces and where that one starts]
    for i in range(m - 1):
        for piece in strip(i):
            count += 1
            key, first = count, (count, piece[0])
            before = next((o for o in open_ if o[0][-1] == piece[0]), None)
            if before:
                open_.remove(before)
                piece, key, first = before[0] + piece[1:], before[1], min(before[2], first)
            if not (before and piece[0] == piece[-1]):
                after = next((o for o in open_ if o[0][0] == piece[-1]), None)
                if after:
                    open_.remove(after)
                    piece, first = piece + after[0][1:], min(after[2], first)
            if piece[0] == piece[-1]:
                k = piece.index(first[1])
                closed.append((first[0], piece[k:-1] + piece[:k] + [piece[k]] if k else piece))
            else:
                open_.append([piece, key, first])
    return [o[0] for o in sorted(open_, key=lambda o: o[1])] + [c[1] for c in sorted(closed, key=lambda c: c[0])]


def contour_matrix(x, y, z, levels):
    """The contour matrix: for each curve, a column with the level and the count of its points, then the points."""
    out = [np.zeros((2, 0))]
    for level in levels:
        for curve in contour_curves(x, y, z, level):
            out += [np.array([[level], [float(len(curve))]]), np.array(curve, dtype=np.float64).T]
    return np.hstack(out)


def flat(v):
    return o.as2d(o.to_double(v)).astype(np.float64).reshape(-1)


def down(v):
    """The values of v down its columns, as v(:) in MATLAB."""
    return o.as2d(o.to_double(v)).astype(np.float64).flatten("F")


def text(v):
    return o.is_char(v) or o.is_str(v)


def run(name, args, call, formula):
    def bad(code):
        return o.EngineError(code, name)

    def real(v):
        o.refuse(name, v)
        return o.drawable(name, v)

    def texts(v):
        """The texts of a cell array or string array, down the columns, or of one row of char."""
        if o.is_char(v):
            return [o.word(name, v)]
        if not o.is_cell(v) and not o.is_str(v):
            raise bad("needtext")
        s = o.texts_of(name, v) if o.is_cell(v) else v
        if any(t is None for t in s.reshape(-1)):
            raise bad("missing")
        return list(s.reshape(-1, order="F"))

    def one_of(words, code):
        w = o.lower_of(args[0])
        if w not in words:
            raise bad(code)
        return w

    def draw(series):
        return "draw", {"kind": name, "series": series}

    if name == "pie":
        x = down(real(args[0]))
        if not 1 <= x.size <= 100 or not np.all(np.isfinite(x) & (x >= 0)):
            raise bad("pievalues")
        total = float(np.add.accumulate(x)[-1])
        if not total < math.inf:
            raise bad("pievalues")
        rest, push, labels = list(args[1:]), np.zeros(x.size), None
        if rest and not text(rest[0]) and not o.is_cell(rest[0]):
            out = down(real(rest.pop(0)))
            # NaN is neither out nor in: MATLAB stops there.
            if np.isnan(out).any():
                raise bad("pieparts")
            # [] pulls no slice out.
            if out.size not in (0, x.size):
                raise bad("pieparts")
            push = (out != 0).astype(int) if out.size else push
        if rest:
            labels = texts(rest[0])
            if len(labels) != x.size or len(rest) > 1:
                raise bad("pieparts")
        parts = x / total if total > 1 else x
        ends = np.concatenate([[0.0], np.add.accumulate(parts)])
        percent = [math.floor(p * 100 + 0.5) for p in parts]
        return draw([{"x": np.array([k + 1.0]), "y": x[k:k + 1], "from": float(ends[k]), "to": float(ends[k + 1]), "push": int(push[k]),
                      "label": labels[k] if labels else "< 1%" if percent[k] < 1 and x[k] else f"{percent[k]}%", "spec": NO_LINE} for k in range(x.size)])
    if name == "fplot":
        return draw(fplot(args, bad, name, call, formula))
    if name == "boxplot":
        found = boxes(args, bad, name, real, texts)
        return draw([found] if found else [])
    if name == "patch":
        grids = []
        for v in args[:-1]:
            a = o.as2d(o.to_double(real(v))).astype(np.float64)
            grids.append(a.reshape(-1, 1) if 1 in a.shape else a)
        rows, faces = grids[0].shape
        if any(g.shape != (rows, faces) for g in grids) or rows < 1 or rows * faces > 40000:
            raise bad("patchsize")
        out = {**{k: g.reshape(-1, order="F") for k, g in zip("xyz", grids)}, "rows": rows, "faces": faces}
        color = o.color_of(args[-1])
        out["spec"] = {**LINE, "color": color}
        if color is not None:
            o.color_kept(out, "FaceColor", args[-1])
        if color is None:
            c = args[-1]
            v = np.zeros(0) if text(c) or o.is_box(c) or o.is_fn(c) or o.is_complex(c) else flat(c)
            if v.size not in (1, faces):
                raise bad("patchcolor")
            out["c"] = np.repeat(v, faces) if v.size == 1 else v
        return draw([out])
    if name in ("xticks", "yticks"):
        v = args[0]
        if (o.is_char(v) or o.is_cell(v)) and not o.numel(v):
            return "figure", {"ticks": [name[0], []]}
        if text(v):
            if o.word(name, v) != "auto":
                raise bad("ticks")
            return "figure", {"ticks": [name[0], "auto"]}
        if o.is_box(v) or o.is_fn(v) or o.is_complex(v):
            raise bad("ticks")
        at = flat(v)
        # A row or a column, as MATLAB: a matrix is an error.
        if (o.is_mat(v) and min(v.shape) > 1) or at.size > 100 or (at.size > 1 and not np.all(at[1:] > at[:-1])):
            # The ends may be -Inf and Inf, and one NaN is no tick, as MATLAB.
            raise bad("ticks")
        # JSON writes a tick that is not finite as null.
        return "figure", {"ticks": [name[0], [t if math.isfinite(t) else None for t in at.tolist()]]}
    if name in ("xticklabels", "yticklabels"):
        v = args[0]
        if o.lower_of(v) == "auto":
            names = "auto"
        elif o.is_struct(v) or o.is_fn(v):
            raise bad("ticklabels")
        else:
            # The lines of a label, one for each tick.
            names = [] if o.is_mat(v) and not o.is_char(v) and not v.size else o.lines_in(name, v)
        return "figure", {"ticklabels": [name[0], names]}
    if name.endswith("scale"):
        return "figure", {"scale": [name[0], one_of(("linear", "log"), "scale")]}
    return "figure", {"yyaxis": one_of(("left", "right"), "yyaxis")}


def functions_of(v, bad, name, call, formula, inside=False):
    """The functions of fplot: a handle, a text, read one point at a time, the numbers of a matrix, or a cell array of handles and texts.
    Each is (f, whether it takes one point at a time)."""
    if o.is_fn(v):
        return [(lambda at: call(v, at), False)]
    if o.is_cell(v) and not inside:
        return [f for part in o._items_f(v) for f in functions_of(part, bad, name, call, formula, True)]
    if text(v):
        f = formula(o.word(name, v))
        if f is None:
            raise bad("fplotform")
        return [(lambda at: call(f, at), True)]
    if inside or o.is_box(v) or o.is_str(v) or o.is_logical(v) or o.is_complex(v):
        raise bad("fplotform")
    return [(lambda at, c=c: np.full(o.shape(at), c), False) for c in down(v)]


def fplot(args, bad, name, call, formula):
    args = list(args)
    curves = [[f] for f in functions_of(args.pop(0), bad, name, call, formula)]
    if args and o.is_fn(args[0]):
        fy = functions_of(args.pop(0), bad, name, call, formula)[0]
        curves = [[fx, fy] for fx, in curves]
    if len(curves) > 9:
        raise bad("lines9")
    a, b = -5.0, 5.0
    if args and not text(args[0]):
        v = args.pop(0)
        v = [] if o.is_fn(v) or o.is_box(v) or o.is_complex(v) else flat(v)
        if len(v) != 2 or not np.all(np.isfinite(v)) or not v[0] < v[1]:
            raise bad("fplotform")
        a, b = v
        if args and not (text(args[0]) or o.is_fn(args[0]) or o.is_box(args[0]) or o.is_complex(args[0])) and o.numel(args[0]) == 1:
            args.pop(0)  # the count of points MATLAB starts with
    spec = o.line_spec("")
    if args and text(args[0]):
        spec = o.line_spec(o.word(name, args.pop(0)))
        if spec is None:
            raise bad("linespec")
    if args:
        raise bad("fplotform")
    return [curve(fns, a, b, spec, bad) for fns in curves]


def curve(fns, a, b, spec, bad):
    """One line of fplot: f against x, or fy against fx, from a to b."""
    def value(f, at):
        f, each = f
        if not each:
            got = f(o.tidy(at.reshape(1, -1).copy()))
            if text(got) or o.is_box(got):
                raise bad("fplotvalue")
            if o.as2d(got).shape == (1, at.size):
                return flat(got)
        out = []
        for t in at:
            one = f(np.float64(t))
            if text(one) or o.is_box(one) or o.numel(one) != 1:
                raise bad("fplotvalue")
            out.append(flat(one)[0])
        return np.array(out)

    # Each point is [t, f1(t)] or [t, f1(t), f2(t)], kept by its t.
    def points(at):
        cols = [value(f, at) for f in fns]
        return {float(t): np.array([c[k] for c in cols]) for k, t in enumerate(at)}

    table = points(np.linspace(a, b, 101))
    first = [np.sort(np.array([v[d] for v in table.values() if math.isfinite(v[d])]), kind="stable") for d in range(len(fns))]
    span = np.array([v[-1] - v[0] if v.size else 0.0 for v in first])
    ts = sorted(table)
    parts = [(p, q) for p, q in zip(ts, ts[1:])]
    for _ in range(5):
        if not parts:
            break
        mids = [p / 2 + q / 2 for p, q in parts]
        new = points(np.array(mids))
        after = []
        for (p, q), m in zip(parts, mids):
            u, v, w = table[p], table[q], new[m]
            finite = [np.isfinite(s) for s in (u, v, w)]
            bent = not (np.array_equal(finite[0], finite[2]) and np.array_equal(finite[1], finite[2]))
            bent = bent or bool(np.any(np.abs(w - (u / 2 + v / 2)) > 0.002 * span))
            if bent:
                after += [(p, m), (m, q)]
        table.update(new)
        parts = after
    broken = {p for p, q in parts if np.any(np.abs(table[q] - table[p]) > 0.1 * span)}
    xs, ys = [], []
    for t in sorted(table):
        v = table[t]
        xs.append(v[0] if len(fns) == 2 else t)
        ys.append(v[-1])
        if t in broken:
            xs.append(math.nan)
            ys.append(math.nan)
    out = {"x": np.array(xs), "y": np.array(ys), "spec": spec}
    if broken and len(fns) == 1:
        v = first[0]
        lo, hi = v[math.floor(0.05 * (v.size - 1))], v[math.ceil(0.95 * (v.size - 1))]
        if v[-1] > hi + (hi - lo) or v[0] < lo - (hi - lo):
            out["room"] = [float(lo), float(hi)]
    return out


def boxes(args, bad, name, real, texts):
    k = next((i for i, v in enumerate(args) if i and o.lower_of(v) in ("whisker", "labels")), len(args))
    data, pairs = args[:k], args[k:]
    if len(data) > 2 or len(pairs) % 2:
        raise bad("boxform")
    w, labels = 1.5, None
    for key, v in zip(map(o.lower_of, pairs[::2]), pairs[1::2]):
        if key == "whisker":
            w = math.nan if text(v) or o.is_box(v) or o.is_fn(v) or o.is_complex(v) or o.numel(v) != 1 else float(flat(v)[0])
            if not 0 <= w < math.inf:
                raise bad("boxform")
        elif key == "labels":
            labels = texts(v)
        else:
            raise bad("boxform")
    none = lambda v: (o.is_cell(v) or (o.is_mat(v) and not o.is_str(v) and not o.is_complex(v))) and not o.numel(v)  # noqa: E731
    if none(data[0]) and (len(data) > 1 or o.shape(data[0]) == (0, 0)):
        return None
    X = o.as2d(o.to_double(real(data[0]))).astype(np.float64)
    samples = [X.reshape(-1)] if 1 in X.shape or X.size == 0 and o.is_vector(X) else [X[:, j] for j in range(X.shape[1])]
    names = [str(j + 1) for j in range(len(samples))]
    if len(data) == 2 and not none(data[1]):
        # A group for each value, for each column of X, or one for all.
        g = data[1]
        said = text(g) or o.is_cell(g)
        keys = [s.rstrip() for s in o.lines_in(name, g)] if o.is_char(g) else texts(g) if said else down(real(g)).tolist()
        x = np.concatenate(samples)
        if len(samples) > 1 and len(keys) == 1 and not said:
            return boxes([data[0], *pairs], bad, name, real, texts)  # one number leaves the columns as they are
        if len(keys) != x.size:
            if len(keys) == 1 and len(samples) == 1:
                keys = keys * x.size
            elif len(keys) == len(samples):
                keys = [key for key, s in zip(keys, samples) for _ in range(s.size)]
            else:
                raise bad("boxform")
        samples = [x]
        kinds = list(dict.fromkeys(keys)) if said else sorted({t + 0.0 for t in keys if t == t})
        samples = [samples[0][[t == kind for t in keys]] for kind in kinds]
        names = [kind if said else o.in_label(kind) for kind in kinds]
    if not 1 <= len(samples) <= 100:
        raise bad("boxes")
    if labels is not None and len(labels) != len(samples):
        raise bad("boxform")
    rows, outx, outy, count = [], [], [], []
    for i, s in enumerate(samples):
        v = np.sort(s[~np.isnan(s)], kind="stable")
        count.append(float(v.size))
        if not v.size:
            rows.append([math.nan] * 5)
            continue
        q1, q2, q3 = stats_ref.quantiles(v, [0.25, 0.5, 0.75])
        lo, hi = q1 - w * (q3 - q1), q3 + w * (q3 - q1)
        far = (v < lo) | (v > hi)
        inside = v[~far]
        rows.append([q2, q1, q3, np.minimum(inside[0], q1), np.maximum(inside[-1], q3)])
        outx += [i + 1.0] * int(far.sum())
        outy += v[far].tolist()
    q2, q1, q3, low, high = np.array(rows, dtype=np.float64).T
    return {"x": np.arange(1.0, len(samples) + 1), "y": q2, "count": np.array(count), "q1": q1, "q3": q3, "low": low, "high": high, "outx": np.array(outx, dtype=np.float64),
            "outy": np.array(outy, dtype=np.float64), "labels": labels or names, "spec": LINE}
