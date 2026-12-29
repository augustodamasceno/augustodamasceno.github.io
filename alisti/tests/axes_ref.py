#!/usr/bin/env python3
"""
  Alisti Tests

  Copyright (c) 2026, Augusto Damasceno.
  All rights reserved.

  SPDX-License-Identifier: BSD-2-Clause
"""

__author__ = "Augusto Damasceno"
__version__ = "0.1"
__copyright__ = "Copyright (c) 2026, Augusto Damasceno."
__license__ = "BSD-2-Clause"

# The reference of alisti/src/axes.js: the figures that a workspace opened, what each axes holds, and the ends and the ticks that
# r = xlim, axis, clim and the others read. The rules for the ends come from calls typed in MATLAB R2026b, kept in
# matlab_values.json, which test_values.py compares one by one. NumPy has no axes, so this is written from those calls too, apart
# from axes.js: the data of a plot becomes arrays of points first, and one function gives the ends of any of them.

import math

import numpy as np

BIG = float(np.finfo(np.float64).max)
CLOSE = 1e-9
MAX_LINES = 9
FLAT = ("contour", "contourf")
TONED = ("imagesc", "surf", "mesh", *FLAT)
SOLID = ("plot3", "scatter3", "surf", "mesh")
BARS = ("bar", "barh", "histogram")
LINES = ("plot", "semilogx", "semilogy", "loglog", "fplot", "area")
LETTER = {"clim": "c", "rlim": "r", "thetalim": "theta"}
WITH_MODE = ("xlim", "ylim", "zlim", "clim", "rlim", "thetalim", "xticks", "yticks")
READS = (*WITH_MODE, "axis", "xscale", "yscale", "zscale", "view", "ishold")


# ---- the ends of an axis -----
def power(k):
    return float(f"1e{k}")


def candidates(wide, most, least):
    """The steps 1, 2 and 5 times a power of ten, from one that is too small on. least: the smallest power."""
    k = max(least, math.floor(math.log10(wide / most)) - 1) if wide > 0 else least
    while True:
        yield from ((1, k), (2, k), (5, k))
        k += 1


def layout(lo, hi, step):
    """The multiples of step around lo and hi: the first, how many steps, and if lo and hi are multiples themselves."""
    q = lo / step
    on = abs(q - round(q)) < CLOSE
    first = round(q) if on else math.floor(q)
    last = first + math.ceil((hi - lo) / step) if on else math.ceil(hi / step - CLOSE)
    return first, last - first, on, abs(last - hi / step) < CLOSE


def choose(lo, hi, most, least=-400):
    """The step with the most steps up to most. A step of 5 takes the place of one of 2 when it leaves less room at the ends."""
    for m, k in candidates(hi - lo, most, least):
        step = m * power(k)
        if not step > 0:
            continue
        first, count, on, end = layout(lo, hi, step)
        if count > most:
            continue
        if m == 2:
            other = 5 * power(k)
            f5, c5, on5, end5 = layout(lo, hi, other)
            if c5 > 1 and c5 * other < count * step * (1 - CLOSE):
                return other, f5, c5, on5, end5
        return step, first, count, on, end
    raise AssertionError("no step")


def spread(lo, hi):
    """A single value gets 1 on each side. Values that differ in their last bits get 1.5e-13 of their size, and stay there."""
    room = max(1.5e-13 * max(abs(lo), abs(hi)), 1.5e-308)
    if lo == hi and room < 1:
        return lo - 1, hi + 1, True
    if lo == hi or hi / 2 - lo / 2 < room:
        mid = lo / 2 + hi / 2
        return max(-BIG, mid - room), min(BIG, mid + room), False
    return lo, hi, True


def linear(low, high, most, tight=False):
    """(lo, hi, ticks) of a linear axis. An end goes out to the next tick when that adds up to a quarter of the range."""
    lo, hi, grows = spread(low, high)
    by = 1.0 if math.isfinite(hi - lo) else 10.0
    step, first, count, on, end = choose(lo / by, hi / by, most)
    start = lo / by if on else first * step
    ticks = [start + i * step for i in range(count + 1)]
    if grows and not tight:
        a, b = lo / by, hi / by
        quarter = (b - a) * 0.25
        if not on and a - start <= quarter:
            lo = max(-BIG, start * by)
        if not end and ticks[-1] - b <= quarter:
            hi = min(BIG, ticks[-1] * by)
    step *= by
    return lo, hi, [t * by for t in ticks if math.isfinite(t * by) and lo - step * CLOSE <= t * by <= hi + step * CLOSE]


def logarithmic(low, high, most, plain, tight=False):
    """(lo, hi, ticks) of a log axis: the ticks are powers of ten."""
    lo, hi = (max(5e-324, low / 10), min(BIG, high * 10)) if low == high else (low, high)
    a, b = math.log10(lo), math.log10(hi)
    whole = lambda t: round(t) if abs(t - round(t)) < 1e-12 else t  # noqa: E731
    step, first, count, on, end = choose(whole(a), whole(b), most, 0)
    powers = [k for k in (round((first + i) * step) for i in range(count + 1)) if -323 <= k <= 308]
    start = math.floor(whole(a))
    decades = math.ceil(whole(b)) - start
    # Inside one decade an axis goes out at one end only, when the other is a power of ten. From 0.1 to 10 it does not go out.
    low_goes, high_goes = (start >= 0 and end, start < 0 and on) if decades == 1 else (False, False) if (decades, start) == (2, -1) else (True, True)
    if not tight:
        quarter = (b - a) * 0.25
        if low_goes and not on and a - powers[0] <= quarter:
            lo = min(lo, power(powers[0]))
        if high_goes and not end and powers[-1] - b <= quarter:
            hi = max(hi, power(powers[-1]))
    ticks = [t for t in map(power, powers) if lo <= t <= hi]
    if len(ticks) < 2 and hi / lo < 10 * (1 - CLOSE):
        return linear(lo, hi, plain, True)
    return lo, hi, ticks


def rounded(lo, hi, log, most, plain, tight=False):
    """The ends and the ticks from lo to hi. Ends that no axis has give those of an empty one."""
    if not (math.isfinite(lo) and math.isfinite(hi) and lo <= hi) or (log and lo <= 0):
        lo, hi = (1.0, 10.0) if log else (0.0, 1.0)
    return logarithmic(lo, hi, most, plain, tight) if log else linear(lo, hi, most, tight)


def most_steps(d, rows, cols, deep):
    """The most steps of an axis in a figure of the usual size: (of a linear axis, of the powers of a log axis)."""
    if deep:
        many = {"x": 5 if rows == cols == 1 else 2 if rows > 1 and cols > 1 else 4, "y": 2 if cols > 1 else 4,
                "z": 2 if rows > 1 else 7 if cols > 1 else 6}[d]
        return many, 2
    if d == "x":
        return {1: 10 if rows > 1 else 9, 2: 4}.get(cols, 2), 6 if cols == 1 else 2
    return (10, 5, 4, 3)[rows - 1], 8 if rows == 1 else 2


# ---- what a plot takes of the axes -----
def flat(v):
    return np.asarray(v, dtype=np.float64).reshape(-1)


def ends_of(values):
    v = np.concatenate([flat(t) for t in values]) if values else np.zeros(0)
    v = v[np.isfinite(v)]
    return (float(v.min()), float(v.max())) if v.size else None


def bar_room(at, s, tight):
    """The places of the bars, with those of a group side by side, and 0.8 of a bar of room."""
    n = s.get("group", (0, 1))[1]
    gap = float(np.diff(at).min()) if at.size > 1 else 1.0
    each = ((min(0.8, n / (n + 1.5)) if n > 1 else 1) / n) * gap
    half = ((n - 1) * each + s.get("wide", 0.8) * each) / 2
    beside = half + (0 if tight else 0.8 * each)
    return [at[0] - beside, at[-1] + beside]


def crossings(p, q, at):
    """The values of q where a line through (p, q) crosses p = at."""
    a, b = p[:-1], p[1:]
    with np.errstate(all="ignore"):
        cut = np.isfinite(a) & np.isfinite(b) & (np.minimum(a, b) < at) & (at < np.maximum(a, b))
        return (q[:-1] + ((at - a) / (b - a)) * (q[1:] - q[:-1]))[cut]


def taken(kind, s, d, logs, view, tight):
    """What a plot takes of the axis d: (values that go out to the ticks, ends that stay). logs: if x and y are log axes. view: the
    limits given for the other axis, or None."""
    x, y = flat(s["x"]), flat(s["y"])
    e = "y" if d == "x" else "x"
    pos = lambda v, w: ~((v <= 0) & logs[w])  # noqa: E731
    if kind == "imagesc":
        mid, count = (x, s["cols"]) if d == "x" else (y, s["rows"])
        cell = abs((mid[1] - mid[0]) / (count - 1)) if count > 1 and mid[1] != mid[0] else 1.0
        return [], [mid.min() - cell / 2, mid.max() + cell / 2]
    if kind == "pie":
        return [], [-1.2, 1.2]
    if kind == "boxplot":
        if d == "x":
            return [], [0.5, x.size + 0.5]
        notch = 1.57 * (flat(s["q3"]) - flat(s["q1"])) / np.sqrt(flat(s["count"]))
        every = np.concatenate([flat(s["low"]), flat(s["high"]), flat(s["outy"]), y - notch, y + notch])
        got = ends_of([every[pos(every, "y")]])
        if got is None:
            return [], []
        more = 0.05 * (got[1] - got[0]) if got[0] < got[1] else 0.5
        return [], [v for v in (got[0] - more, got[1] + more) if not (logs["y"] and v <= 0)]
    if kind in BARS:
        along = "y" if kind == "barh" else "x"
        at, tops = (y, x) if kind == "barh" else (x, y)
        if not at.size:
            return [], []
        if d == along:
            if "edges" in s:
                edges = flat(s["edges"])
                more = 0 if tight else 0.05 * (edges[-1] - edges[0])
                room = [edges[0] - more, edges[-1] + more]
            else:
                room = bar_room(at, s, tight)
            return [], [v for v in room if not (logs[d] and v <= 0)]
        seen = np.isfinite(tops) & ((at >= view[0]) & (at <= view[1]) if view else True)
        foot = flat(s["y0"]) if "y0" in s else np.zeros(at.size)
        v = np.concatenate([tops[seen], foot[seen]])
        return v[pos(v, d)], []
    good = np.isfinite(x) & np.isfinite(y) & pos(x, "x") & pos(y, "y")
    v = {"x": x, "y": y}
    if kind in FLAT:
        return [], v[d][good]
    seen = lambda w: (w >= view[0]) & (w <= view[1]) if view else np.ones(w.shape, dtype=bool)  # noqa: E731
    if kind == "quiver":
        tip = {"x": x + flat(s["u"]), "y": y + flat(s["v"])}
        fits = np.isfinite(tip["x"]) & np.isfinite(tip["y"]) & pos(tip["x"], "x") & pos(tip["y"], "y")
        return np.concatenate([v[d][good & fits & seen(v[e])], tip[d][fits & seen(tip[e])]]), []
    if kind == "fplot" and d == "x":
        fixed = x[np.isfinite(x) & pos(x, "x")]
    else:
        fixed = np.zeros(0)
    if s.get("room") is not None:
        good &= (y >= s["room"][0]) & (y <= s["room"][1])
    out = [v[d][good & seen(v[e])]]
    pairs = [(x, flat(s["y0"]))] if kind == "area" else []
    for part, sign in (("neg", -1), ("pos", 1)):
        for w in "xy":
            size = s.get(w + part)
            if size is not None:
                end = v[w] + sign * flat(size)
                pairs.append((end, y) if w == "x" else (x, end))
    for px, py in pairs:
        p = {"x": px, "y": py}
        fits = good & np.isfinite(px) & np.isfinite(py) & pos(px, "x") & pos(py, "y") & seen(p[e])
        out.append(p[d][fits])
    if kind in LINES and view:
        p, q = np.where(good, v[e], np.nan), v[d]
        out += [crossings(p, q, at) for at in view if math.isfinite(at)]
    if kind == "stem":
        if d == "x" and x.size > 1 and not tight:
            got = ends_of([x[good]])
            # The room counts only when the values of the other axis let some stem show.
            if got and got[0] < got[1] and np.concatenate(out).size:
                more = (0.8 * (got[1] - got[0])) / x.size
                fixed = np.array([t for t in (got[0] - more, got[1] + more) if not (logs["x"] and t <= 0)])
        if d == "y" and not logs["y"] and np.concatenate(out).size:
            out.append(np.zeros(1))
    return np.concatenate(out), fixed


# ---- the axes and the figures -----
class Side:
    """A y axis: that of the axes, or the one that yyaxis adds."""

    def __init__(self):
        self.limits, self.ticks, self.log = {}, {}, False


class Axes(Side):
    def __init__(self):
        super().__init__()
        self.plots, self.lines, self.flags = [], [], {"x": False, "z": False}
        self.view = None
        self.polar = self.pie = self.two = self.hold = False
        self.side, self.right = "left", Side()

    def y_axis(self):
        return self.right if self.two and self.side == "right" else self

    def deep(self):
        return self.view is not None or any("z" in s and k not in FLAT and k != "patch" for k, s, _ in self.plots)

    def is_log(self, d, own):
        return own.log if d == "y" else self.flags[d]

    def ends(self, d, rows, cols):
        """(lo, hi, ticks) of the axis x, y or z."""
        own = self.y_axis() if d == "y" else self
        given = own.limits.get(d)
        log, deep = self.is_log(d, own), self.deep()
        tilted = deep and not (self.view is not None and self.view[1] == 90 and d != "z")
        plain, powers = most_steps(d, rows, cols, tilted)
        most = powers if log else plain
        pair = None if given is None or given == "tight" else given
        if pair and all(map(math.isfinite, pair)) and not (log and pair[0] <= 0):
            return (*pair, rounded(*pair, log, most, plain, True)[2])
        tight = given == "tight"
        free, kept, still = [], [], False
        logs = {"x": self.flags["x"], "y": own.log if d == "y" else self.log}
        if deep:
            for kind, s, _ in self.plots:
                if d != "z" and kind in ("imagesc", *BARS):
                    a, b = taken(kind, s, d, logs, None, False)
                    free += [a, b]
                elif d in s:
                    v = flat(s[d])
                    free.append(v[~(log & (v <= 0))])
                elif d == "z" and not log:
                    free.append([0.0])
        elif d == "z":
            free = [[0.0]] if self.plots else []
        else:
            mine = [p for p in self.plots if d == "x" or (p[2] == "right") == (own is self.right)]
            other = self.limits.get("y" if d == "x" else "x")
            view = other if isinstance(other, tuple) else None
            for kind, s, _ in mine:
                a, b = taken(kind, s, d, logs, view, tight)
                free.append(a)
                kept.append(b)
            still = bool(mine) and all(k == "fplot" or (k == "stem" and flat(s["x"]).size > 1) for k, s, _ in mine)
            if d == "x" and still and ends_of(kept):
                free = []
            for axis, at, side in self.lines:
                if axis == d and (d == "x" or (side == "right") == (own is self.right)):
                    v = flat(at)
                    free.append(v[~(log & (v <= 0))])
        data, fixed = ends_of(free), ends_of(kept)
        if data is None and fixed is None:
            data = (1.0, 10.0) if log else (0.0, 1.0)
        got = rounded(*data, log, most, plain, tight) if data else (math.inf, -math.inf, [])
        if fixed is None and pair is None:
            return got
        lo, hi = got[:2]
        if fixed:
            lo, hi = min(lo, fixed[0]), max(hi, fixed[1])
        if pair:
            lo, hi = (g if math.isfinite(g) else t for g, t in zip(pair, (lo, hi)))
        if not lo < hi:
            hi = lo + 1
        return lo, hi, rounded(lo, hi, log, most, plain, True)[2]

    def colors(self):
        import oracle as O
        if "c" in self.limits:
            return self.limits["c"]
        got = []
        for kind, s, _ in self.plots:
            if kind in FLAT:
                c = ends_of([s["z"]])
                if c is None or (not s.get("auto") and not len(s["levels"])):
                    levels = c
                elif not s.get("auto"):
                    levels = (s["levels"][0], s["levels"][-1])
                else:
                    ticks = [t for t in O.axis_ticks(*c, 10) if c[0] < t <= c[1]]
                    levels = (c[0] if kind == "contourf" else ticks[0], ticks[-1]) if ticks else c
                got.append(levels or [])
            elif kind in ("surf", "mesh"):
                got.append(ends_of([s.get("c", s["z"])]) or [])
            elif s.get("c") is not None and (kind in ("imagesc", "patch") or kind.startswith("scatter")):
                got.append(ends_of([s["c"]]) or [])
        lo, hi = ends_of(got) or (0.0, 1.0)
        return (lo, hi) if lo < hi else (lo - 1, hi + 1)

    def radius(self):
        given = self.limits.get("r")
        if isinstance(given, tuple) and all(map(math.isfinite, given)):
            return given
        low, most = ends_of([np.abs(flat(s["y"])) for _, s, _ in self.plots]) or (0.0, 1.0)
        return (0.0, most + 1) if low == most > 0 else linear(0.0, most or 1.0, 10)[:2]


class Figure:
    def __init__(self, rows, cols):
        self.rows, self.cols, self.place, self.axes = rows, cols, 1, {}
        self.chart = self.again = self.named = False

    def now(self):
        return self.axes.setdefault(self.place, Axes())


class Figures:
    """The figures of a workspace. turn: their numbers, in the order they became the current one."""

    def __init__(self):
        self.open, self.turn = {}, []

    def current(self):
        return self.open[self.turn[-1]] if self.turn else None

    def show(self, n):
        if self.turn and self.turn[-1] != n:
            self.current().again = False
        self.turn = [t for t in self.turn if t != n] + [n]

    def add(self, rows=1, cols=1, n=1):
        while n in self.open:
            n += 1
        self.open[n] = Figure(rows, cols)
        self.show(n)
        return self.open[n]

    def apply(self, kind, what, inner=False):
        """What a statement gave, as oracle.py _run. Gives the code of the error when it does not go with the axes, or None."""
        if kind == "#parts":
            for k, w in what:
                bad = self.apply(k, w, True)
                if bad:
                    return bad
        elif kind == "draw":
            return self.draw(what["kind"], what["series"], inner) or (self.change(what["figure"]) if what.get("figure") else None)
        elif kind == "figure":
            if "open" in what:
                n = what["open"]
                if n in self.open:
                    self.show(n)
                    self.open[n].again = True
                else:
                    self.add(n=1 if n is None else int(n)).now()
            elif "close" in what:
                n = what["close"]
                if n not in (None, "all") and n not in self.open:
                    return "closemissing"
                gone = list(self.open) if n == "all" else self.turn[-1:] if n is None else [n]
                self.open = {k: f for k, f in self.open.items() if k not in gone}
                self.turn = [k for k in self.turn if k not in gone]
            else:
                return self.change(what)
        return None

    def draw(self, kind, series, inner):
        f = self.current()
        if kind in ("xline", "yline", "text"):
            a = (f or self.add()).now()
            if kind != "text":
                if a.polar or a.view is not None or a.pie:
                    return "crossflat"
                a.lines.append((kind[0], series[0]["at"], a.side if a.two else "left"))
            return None
        a = f.axes.get(f.place) if f else None
        round_, pie = kind == "polarplot", kind == "pie"
        sides = a is not None and a.two and not round_ and not pie and kind not in (*SOLID, *TONED, "barh")
        held = a is not None and a.hold
        adds = held or kind == "patch" or sides
        full = f is not None and f.rows * f.cols == 1 and a is not None and bool(a.plots) and not f.again
        if f is None or (not adds and (full or (f.chart and not inner))):
            f, a = self.add(), None
        if a is not None and adds and a.plots and (a.polar != round_ or a.pie or pie or (a.two and not sides)):
            return "polarmix"
        if sides and not held and kind != "patch":
            a.plots = [p for p in a.plots if p[2] != a.side]
            a.lines = [p for p in a.lines if p[2] != a.side]
            y = a.y_axis()
            y.log = False
            for of in (y.limits, y.ticks):
                of.pop("y", None)
            if kind in ("loglog", "semilogx"):
                a.flags["x"] = True
            if kind in ("loglog", "semilogy"):
                y.log = True
        if a is None or not adds:
            a = f.axes[f.place] = Axes()
            a.flags["x"], a.log = kind in ("loglog", "semilogx"), kind in ("loglog", "semilogy")
            if kind in SOLID:
                a.view = (-37.5, 30.0)
        a.polar, a.pie = round_, pie and bool(series)
        toned = kind in TONED or (kind == "patch" and bool(series) and series[0].get("c") is not None)
        if not toned and not pie:
            before = sum(1 for k, s, _ in a.plots if not (k in TONED or (k == "patch" and s.get("c") is not None)))
            series = series[:max(0, MAX_LINES - before)] if before + len(series) > MAX_LINES else series
        for s in series:
            if s.get("clim") is not None:
                a.limits["c"] = tuple(float(t) for t in s["clim"])
            if kind == "barh":
                s = {**s, "x": s["y"], "y": s["x"]}
            a.plots.append((kind, s, a.side if a.two else "left"))
        f.again = False
        return None

    def limit(self, a, d, v):
        of = (a.y_axis() if d == "y" else a).limits
        if v is None or v == "auto":
            of.pop(d, None)
        else:
            of[d] = v if v == "tight" else tuple(v if d == "c" else (-math.inf if v[0] is None else v[0], math.inf if v[1] is None else v[1]))

    def axis(self, f, a, w):
        """One word of axis, or its limits."""
        three = "xy" if a.y_axis() is a.right else "xyz"
        if not isinstance(w, str):
            for i, d in enumerate("xyzc"[:len(w) // 2]):
                self.limit(a, d, w[2 * i:2 * i + 2])
        elif w in ("tight", "image"):
            for d in three:
                self.limit(a, d, "tight")
        elif w.startswith("auto"):
            for d in w[4:].strip() or three:
                self.limit(a, d, None)
        elif w == "manual":
            for d in "xyz" if a.deep() else "xy":
                self.limit(a, d, a.ends(d, f.rows, f.cols)[:2])

    def subplot(self, rows, cols, place, chart):
        f = self.current()
        rows, cols, place = int(rows), int(cols), int(place)
        blank = f is not None and not f.chart and not f.named and not any(a.plots for a in f.axes.values())
        other = f is not None and (f.rows, f.cols) != (rows, cols)
        held = f is not None and any(a.hold for a in f.axes.values())
        crowded = (chart == "new" and not (f and f.chart and held)) if chart else f is not None and f.chart
        if f is None or (not blank and (other or crowded)):
            f = self.add(rows, cols)
        elif other:
            f.axes, f.rows, f.cols = {}, rows, cols
            if chart and held:
                for p in range(1, rows * cols + 1):
                    f.axes[p] = Axes()
                    f.axes[p].hold = True
        f.chart = f.chart or bool(chart)
        f.place, f.again = place, False
        f.now()

    def change(self, c):
        if "clf" in c:
            f = self.current() or self.add()
            f.axes, f.rows, f.cols, f.place = {}, 1, 1, 1
            f.chart = f.named = f.again = False
            return None
        if "subplot" in c:
            self.subplot(*c["subplot"], c.get("chart"))
            return None
        turns = "limits" in c and c["limits"][0] in ("r", "theta")
        if turns and not (self.turn and self.current().now().polar):
            return "limitspolar"
        f = self.current() or self.add()
        a = f.now()
        if "hold" in c:
            on = not a.hold if c["hold"] == "toggle" else c["hold"]
            for one in f.axes.values() if f.chart else (a,):
                one.hold = on
            return None
        words = c.get("axis", [])
        upright = ("limits" in c and c["limits"][0] in "xyz") or {"ticks", "ticklabels", "scale", "view"} & set(c) \
            or any(not isinstance(w, str) or w in ("equal", "image", "ij", "xy") for w in words)
        if a.polar and upright:
            return "polarflat"
        for w in words:
            self.axis(f, a, w)
        if "limits" in c:
            self.limit(a, *c["limits"])
        if "ticks" in c:
            d, v = c["ticks"]
            of = (a.y_axis() if d == "y" else a).ticks
            if isinstance(v, str):
                of.pop(d, None)
            else:
                of[d] = v
        if "scale" in c:
            d, w = c["scale"]
            if d == "y":
                a.y_axis().log = w == "log"
            else:
                a.flags[d] = w == "log"
        if "view" in c:
            a.view = tuple(c["view"])
        if "sgtitle" in c:
            f.named = bool(c["sgtitle"])
        if "yyaxis" in c:
            busy = a.view is not None or any(k in TONED or k == "barh" or "z" in s or (k == "patch" and s.get("c") is not None) for k, s, _ in a.plots)
            if a.polar or a.pie or busy:
                return "yyflat"
            a.two, a.side = True, c["yyaxis"]
        return None

    def read(self, name, mode, bad):
        """What the word name tells of the current axes. bad(code): the error of a word that does not go with them."""
        f = self.current()
        a = (f and f.axes.get(f.place)) or Axes()
        rows, cols = (f.rows, f.cols) if f else (1, 1)
        if name == "ishold":
            return a.hold
        if name == "view":
            return a.view or (0.0, 90.0)
        d = LETTER.get(name, name[0])
        if name != "axis" and d != "c" and (d in ("r", "theta")) != a.polar:
            raise bad("readflat" if a.polar else "readpolar")
        own = a.y_axis() if d == "y" else a
        if name.endswith("scale"):
            return "log" if a.is_log(d, own) else "linear"

        def pair(w):
            given = (a.y_axis() if w == "y" else a).limits.get(w)
            if isinstance(given, tuple):
                return given
            return a.colors() if w == "c" else (0.0, 360.0) if w == "theta" else a.radius() if w == "r" else a.ends(w, rows, cols)[:2]
        if name == "axis":
            every = ("theta", "r") if a.polar else "xyz" if a.view is not None and a.view[1] != 90 else "xy"
            return [t for w in every for t in pair(w)]
        if name.endswith("ticks"):
            given = own.ticks.get(d)
            if mode:
                return "auto" if given is None else "manual"
            return list(flat(given)) if given is not None else a.ends(d, rows, cols)[2]
        if mode:
            return "manual" if isinstance(own.limits.get(d), tuple) else "auto"
        return pair(d)
