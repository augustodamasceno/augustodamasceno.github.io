#!/usr/bin/env python3
"""
  Alisti Solvers Reference

  Copyright (c) 2026, Augusto Damasceno.
  All rights reserved.

  SPDX-License-Identifier: BSD-2-Clause
"""

__author__ = "Augusto Damasceno"
__version__ = "0.1"
__copyright__ = "Copyright (c) 2026, Augusto Damasceno."
__license__ = "BSD-2-Clause"

# The reference of alisti/src/solve.js: the same steps in Python doubles, with the handles run by oracle.py on NumPy.
# NumPy has no integral, minimum or ODE solver. test_solve.py also checks the results against the exact answer.

import math
from fractions import Fraction

import numpy as np

import numeric_ref as nr
import oracle as o
import types_ref
from common import Cell, Struct, objects
from numeric_ref import cabs, div, eps_of, jmax, jmin, sign

EPS = 2.0 ** -52
FIELDS = {
    "odeset": ("AbsTol BDF Events InitialStep Jacobian JConstant JPattern Mass MassSingular MaxOrder MaxStep MinStep NonNegative "
               "NormControl OutputFcn OutputSel Refine RelTol Stats Vectorized MStateDependence MvPattern InitialSlope").split(),
    "optimset": "Display FunValCheck MaxFunEvals MaxIter OutputFcn PlotFcns TolFun TolX".split(),
}
USED = {"odeset": {"AbsTol", "InitialStep", "MaxStep", "Refine", "RelTol"},
        "optimset": {"Display", "MaxFunEvals", "MaxIter", "TolFun", "TolX"}}


def empty(v):
    return not o.is_fn(v) and (v.v.size if isinstance(v, (Cell, Struct)) else np.asarray(v).size) == 0


def word(v):
    """The text of a char row or a 1×1 string, else None."""
    if o.is_char(v) and v.shape[0] == 1:
        return o.text_of(v)
    if o.is_str(v) and v.size == 1:
        return v.reshape(-1)[0]
    return None


def numbers(v):
    """The real values of v down the columns, or None when v is not real numbers."""
    if o.is_fn(v) or isinstance(v, (Cell, Struct)) or o.is_char(v) or o.is_str(v) or o.is_complex(v):
        return None
    return [float(x) for x in np.asarray(o.as2d(v), dtype=np.float64).reshape(-1, order="F")]


class Options:
    def __init__(self, kind, v, bad):
        self.bad = bad
        self.got = {} if v is None or (o.is_mat(v) and v.size == 0) else filled(kind, v, bad)

    def get(self, name, usual, ok):
        if name not in self.got:
            return usual
        d = numbers(self.got[name])
        if d is None or len(d) != 1 or not ok(d[0]):
            raise self.bad("optvalue")
        return d[0]


def filled(kind, s, bad):
    if not isinstance(s, Struct) or s.v.size != 1:
        raise bad("optstruct")
    out = {k: s.v.reshape(-1)[0][k] for k in s.fields if not empty(s.v.reshape(-1)[0][k])}
    if set(out) - USED[kind]:
        raise bad("optname")
    return out


def checked(field, v, bad):
    """The value of an option of optimset, checked when it is set, as MATLAB: a tolerance is one real number from 0 up,
    a count one whole number from 0 up or Inf, and Display one of the words the solvers take, in lower case."""
    if field == "Display":
        w = word(v)
        if w is None or w.lower() not in ("off", "none", "notify"):
            raise bad("optdisplay")
        return o.text_value(w.lower())
    d = numbers(v)
    if d is None or len(d) != 1 or not d[0] >= 0 or (field in ("MaxIter", "MaxFunEvals") and d[0] != math.inf and d[0] != math.floor(d[0])):
        raise bad("optvalue")
    return v


def option_set(kind, args, bad):
    args, got = list(args), {}
    keep = (lambda f, v: checked(f, v, bad)) if kind == "optimset" else (lambda f, v: v)
    heads = 0
    while args and heads < 2 and isinstance(args[0], Struct):
        got.update({f: keep(f, v) for f, v in filled(kind, args.pop(0), bad).items()})
        heads += 1
    if len(args) % 2 or (heads == 2 and args):
        raise bad("optpairs")
    names = {f.lower(): f for f in FIELDS[kind]}
    for key, v in zip(args[::2], args[1::2]):
        key = word(key)
        if key is None:
            raise bad("optpairs")
        low = key.lower()
        found = [names[low]] if low in names else [f for k, f in names.items() if low and kind == "optimset" and k.startswith(low)]
        if len(found) != 1 or (not empty(v) and found[0] not in USED[kind]):
            raise bad("optname")
        got.pop(found[0], None)
        if not empty(v):
            got[found[0]] = keep(found[0], v)
    return Struct(FIELDS[kind], objects(1, 1, [{f: got.get(f, np.zeros((0, 0))) for f in FIELDS[kind]}]))


def positive(x):
    return 0 < x < math.inf


def count(x):
    return positive(x) and x == math.floor(x)


# ----- integral -----
XK = [0.991455371120812639206854697526329, 0.949107912342758524526189684047851, 0.864864423359769072789712788640926,
      0.741531185599394439863864773280788, 0.586087235467691130294144398259, 0.405845151377397166906606412076961,
      0.207784955007898467600689403773245]
WK = [0.02293532201052922496373200805897, 0.063092092629978553290700663189204, 0.104790010322250183839876322541518,
      0.140653259715525918745189590510238, 0.16900472663926790282658342659855, 0.190350578064785409913256402421014,
      0.204432940075298892414161999234649]
WG = [0.129484966168869693270611432679082, 0.27970539148927666790146777142378, 0.38183005050511894495036977548897]
XK = [-x for x in XK] + [0.0] + XK[::-1]
WK = WK + [0.209482141084727828012999174891714] + WK[::-1]
WG = [0, WG[0], 0, WG[1], 0, WG[2], 0]
WG = WG + [0.417959183673469387755102040816327] + WG[::-1]
WE = [k - g for k, g in zip(WK, WG)]


def largest(xs):
    m = 0.0
    for x in xs:
        m = jmax(m, abs(x))
    return m


def sizes(xs, pair):
    """The size of each value: |x|, or |x + yi| of its two parts side by side."""
    return [float(np.hypot(x, y)) for x, y in zip(xs[::2], xs[1::2])] if pair else [abs(x) for x in xs]


def adaptive(f, change, stops, tols, most, exact):
    """The adaptive Gauss-Kronrod rule of solve.js on t. f(xs) gives (data, pair): a row of values for each x, with the two
    parts of each side by side when pair. Returns (q, e, pair, why)."""
    width = stops[-1] - stops[0]
    each = math.ceil(10 / (len(stops) - 1))
    parts = np.array([(p + ((r - p) * k) / each, p + ((r - p) * (k + 1)) / each) for p, r in zip(stops, stops[1:]) for k in range(each)])
    nodes = np.array(XK)
    pair, sum_ok, err_ok, last = False, None, None, None

    def wide(xs):
        return np.stack([xs, np.zeros_like(xs)], axis=-1).reshape(*xs.shape[:-1], -1)
    while True:
        half = (parts[:, 1] - parts[:, 0]) / 2
        x, w = change(nodes * half[:, None] + ((parts[:, 1] + parts[:, 0]) / 2)[:, None])
        if (np.abs(np.diff(x, axis=1)) <= 100 * EPS * np.maximum(np.abs(x[:, 1:]), np.abs(x[:, :-1]))).any():
            return *(last or ([math.nan], math.nan, pair)), "integraltol"
        ys, cx = f([float(v) for v in x.reshape(-1)])
        if sum_ok is None:
            sum_ok, err_ok, pair = np.zeros(ys.shape[1]), np.zeros(ys.shape[1]), cx
        if cx and not pair:
            pair, sum_ok, err_ok = True, wide(sum_ok), wide(err_ok)
        if pair and not cx:
            ys = wide(ys)
        ys = ys.reshape(len(parts), 15, -1) * w[:, :, None]
        s = e = np.zeros((len(parts), ys.shape[2]))
        for j in range(15):
            s = s + WK[j] * ys[:, j, :]
            e = e + WE[j] * ys[:, j, :]
        s, e = s * half[:, None], e * half[:, None]
        # One sum after the other, as the loop of solve.js.
        q = [float(v) for v in np.cumsum(np.vstack([sum_ok, s]), axis=0)[-1]]
        abstol, reltol = tols()
        tol = jmax(abstol, reltol * largest(sizes(q, pair)))
        top = np.array([largest(sizes(row, pair)) for row in e.tolist()])
        good = top <= 2 / width * half * tol
        sum_ok = np.cumsum(np.vstack([sum_ok, s[good]]), axis=0)[-1]
        err_ok = np.cumsum(np.vstack([err_ok, e[good]]), axis=0)[-1]
        rest = [0.0] * (len(q) // 2 if pair else len(q))
        for row in e[~good].tolist():
            rest = [a + b for a, b in zip(rest, sizes(row, pair))]
        bounds = [a + b for a, b in zip(sizes(err_ok.tolist(), pair), rest)]
        before, last = last, (q, bounds[0] if bounds else math.nan, pair)
        if not all(map(math.isfinite, q)):
            return *(before if exact and before else last), "integralnan"
        if good.all() or all(b <= tol for b in bounds):
            return *last, None
        if 2 * int((~good).sum()) > most:
            return *last, "integraltol"
        parts = np.array([h for p, r in parts[~good].tolist() for h in ((p, (p + r) / 2), ((p + r) / 2, r))])


def area(f, a, b, ways, tols, most, exact):
    """The integral from a to b, two real numbers, with the change of variable of solve.js."""
    blank = math.isnan(a) or math.isnan(b) or (a == b and math.isinf(a))
    if blank or a == b:
        ys, cx = f([0.0 if blank else a])
        v = math.nan if blank else 0.0  # as MATLAB
        return [v] * (ys.shape[1] // (2 if cx else 1)), v, False, None
    if a > b:
        q, e, pair, why = area(f, b, a, ways, tols, most, exact)
        return [-x for x in q], e, pair, why
    lo, hi = -1.0, 1.0
    if math.isinf(a) and math.isinf(b):
        def change(t):
            u = 1 - t * t
            return t / u, (1 + t * t) / (u * u)
    elif math.isinf(b):
        lo = 0.0

        def change(t):
            u = 1 - t
            s = t / u
            return a + s * s, (2 * s) / (u * u)
    elif math.isinf(a):
        hi = 0.0

        def change(t):
            u = 1 + t
            s = t / u
            return b - s * s, (-2 * s) / (u * u)
    elif exact:
        def change(t):
            c = (b - a) / 4
            return np.where(t < 0, c * (t + 1) * (t + 1) * (2 - t) + a, b - c * (1 - t) * (1 - t) * (2 + t)), c * 3 * (1 - t) * (1 + t)
    else:
        def change(t):
            c = (b - a) / 4
            return c * t * (3 - t * t) + (b + a) / 2, c * 3 * (1 - t * t)

    def place(x):
        p, q = lo, hi
        for _ in range(60):
            mid = (p + q) / 2
            if change(np.float64(mid))[0] < x:
                p = mid
            else:
                q = mid
        return (p + q) / 2
    with np.errstate(all="ignore"):
        return adaptive(f, change, [lo, *(place(x) for x in sorted({x for x in ways if a < x < b})), hi], tols, most, exact)


def along(f, points, tols, most, exact):
    """The integral along straight lines between complex points. f(xs, ys) gives the values at x + yi."""
    lines, t = [], 0.0
    for (x, y), (u, v) in zip(points, points[1:]):
        size = float(np.hypot(u - x, v - y))
        if size:
            lines.append((t, x, y, (u - x) / size, (v - y) / size))
            t += size
    if not lines:
        ys, cx = f([points[0][0]], [points[0][1]])
        return [0.0] * (ys.shape[1] // (2 if cx else 1)), 0.0, False, None

    def at(ts):
        on = [next(line for line in reversed(lines) if line[0] <= s or line is lines[0]) for s in ts]
        ys, cx = f([x + (s - t0) * dx for s, (t0, x, _, dx, _) in zip(ts, on)], [y + (s - t0) * dy for s, (t0, _, y, _, dy) in zip(ts, on)])
        re, im = (ys[:, ::2], ys[:, 1::2]) if cx else (ys, np.zeros_like(ys))
        dx, dy = (np.array([line[k] for line in on])[:, None] for k in (3, 4))
        return np.stack([re * dx - im * dy, re * dy + im * dx], axis=-1).reshape(len(ts), -1), True
    with np.errstate(all="ignore"):
        return adaptive(at, lambda s: (s, np.ones_like(s)), [*(line[0] for line in lines), t], tols, most, exact)


def integral(f, a, b, abstol, reltol, ways, bad):
    """f(xs) gives a row of values for each x, as a 2-D array. The integral of each column, for integral2."""
    q, _, _, why = area(lambda xs: (f(xs), False), a, b, ways, lambda: (abstol, reltol), 650, True)
    if why:
        raise bad(why)
    return q


# ----- quad, quadl and quadv -----
class Quadrature:
    """What the rules share. f(xs) gives a flat list of the parts re, im of the values for each x."""

    def __init__(self, f, xs, cx):
        self.f, self.cx, self.calls, self.fine = f, cx, len(xs), True
        a, b = xs[0], xs[-1]
        self.least = EPS / 1024 * abs(b - a)
        ys = f(xs)
        if not self.finite(ys[0]):
            ys[0] = f([a + EPS * (b - a)])[0]
            self.calls += 1
        if not self.finite(ys[-1]):
            ys[-1] = f([b - EPS * (b - a)])[0]
            self.calls += 1
        self.ys = ys

    def finite(self, y):
        return all((k % 2 and not self.cx()) or math.isfinite(v) for k, v in enumerate(y))

    def top(self, y):
        return largest(float(np.hypot(*z)) if self.cx() else z[0] for z in zip(y[::2], y[1::2]))

    def stop(self, q):
        self.fine = False
        return q


def simpson(f, a, b, tol, cx):
    s = 0.13579 * (b - a)
    xs = [a, a + s, a + 2 * s, (a + b) / 2, b - 2 * s, b - s, b]
    run = Quadrature(f, xs, cx)

    def step(lo, hi, y0, ym, y1):
        h, c = hi - lo, (lo + hi) / 2
        yd, ye = f([(lo + c) / 2, (c + hi) / 2])
        run.calls += 2
        two = [(h / 12) * (v + 4 * d + 2 * m + 4 * e + w) for v, d, m, e, w in zip(y0, yd, ym, ye, y1)]
        q = [t + (t - (h / 6) * (v + 4 * m + w)) / 15 for t, v, m, w in zip(two, y0, ym, y1)]
        if not run.finite(q) or run.calls > 10000 or abs(h) < run.least or c in (lo, hi):
            return q if lo == hi and run.finite(q) else run.stop(q)
        if run.top([t - v for t, v in zip(two, q)]) <= tol:
            return q
        left = step(lo, c, y0, yd, ym)
        return [v + w for v, w in zip(left, step(c, hi, ym, ye, y1))]
    p, q, r = (step(xs[k], xs[k + 2], *run.ys[k:k + 3]) for k in (0, 2, 4))
    return run, [u + v + w for u, v, w in zip(p, q, r)]


NEAR = [0.942882415695480, math.sqrt(2 / 3), 0.641853342345781, 1 / math.sqrt(5), 0.236383199662150]
LOBATTO = [0.0158271919734802, 0.0942738402188500, 0.155071987336585, 0.188821573960182, 0.199773405226859, 0.224926465333340, 0.242611071901408]


def lobatto(f, a, b, abstol, cx):
    mid, half = (a + b) / 2, (b - a) / 2
    xs = [a, *(mid - half * t for t in NEAR), mid, *(mid + half * t for t in reversed(NEAR)), b]
    run = Quadrature(f, xs, cx)
    ys = run.ys

    def four(h, y0, y, y1):
        return [(h / 6) * (v + 5 * (p + r) + w) for v, p, r, w in zip(y0, y[1], y[3], y1)]

    def seven(h, y0, y, y1):
        return [(h / 1470) * (77 * v + 432 * t[0] + 625 * t[1] + 672 * t[2] + 625 * t[3] + 432 * t[4] + 77 * w) for v, t, w in zip(y0, zip(*y), y1)]
    five = ys[2:11:2]
    whole = []
    for k in range(len(ys[0])):
        s = 0.0
        for i, w in enumerate(LOBATTO[:6]):
            s += w * (ys[i][k] + ys[12 - i][k])
        whole.append(half * (s + LOBATTO[6] * ys[6][k]))

    def off(q):
        return run.top([v - w for v, w in zip(q, whole)])
    gain = div(off(seven(half, ys[0], five, ys[12])), off(four(half, ys[0], five, ys[12])))
    tol = abstol / gain if 0 < gain < 1 else abstol

    def step(lo, hi, y0, y1):
        h, c = (hi - lo) / 2, (lo + hi) / 2

        def ends():
            return [h * (v + w) for v, w in zip(y0, y1)]
        if abs(h) < run.least or c in (lo, hi):
            return ends() if lo == hi else run.stop(ends())
        at = [c - NEAR[1] * h, c - NEAR[3] * h, c, c + NEAR[3] * h, c + NEAR[1] * h]
        y = f(at)
        run.calls += 5
        if run.calls > 10000:
            return run.stop(ends())
        q = seven(h, y0, y, y1)
        if not run.finite(q):
            return run.stop(q)
        if run.top([v - w for v, w in zip(four(h, y0, y, y1), q)]) <= tol:
            return q
        x, v = [lo, *at, hi], [y0, *y, y1]
        total = None
        for k in range(6):
            part = step(x[k], x[k + 1], v[k], v[k + 1])
            total = part if total is None else [s + t for s, t in zip(total, part)]
        return total
    return run, step(a, b, ys[0], ys[12])


# ----- fminbnd and fminsearch -----
def fminbnd(f, a, b, tolx, maxcalls, maxiter):
    gold = 0.5 * (3 - math.sqrt(5))
    x = w = v = a + gold * (b - a)
    fx = fw = fv = f(x)
    d = e = 0.0
    calls, turns = 1, 0
    while True:
        middle = 0.5 * (a + b)
        tol = math.sqrt(EPS) * abs(x) + tolx / 3
        if not abs(x - middle) > 2 * tol - 0.5 * (b - a):
            return x, fx, 1, turns, calls
        if calls >= maxcalls or turns >= maxiter:
            return x, fx, 0, turns, calls
        parabola = False
        if abs(e) > tol:
            r = (x - w) * (fx - fv)
            q = (x - v) * (fx - fw)
            p = (x - v) * q - (x - w) * r
            q = 2 * (q - r)
            p, q = (-p if q > 0 else p), abs(q)
            e, before = d, e
            if abs(p) < abs(0.5 * q * before) and q * (a - x) < p < q * (b - x):
                parabola, d = True, p / q
                if x + d - a < 2 * tol or b - (x + d) < 2 * tol:
                    d = tol if middle >= x else -tol
        if not parabola:
            e = (a if x >= middle else b) - x
            d = gold * e
        move = jmax(abs(d), tol)
        u = x + (move if d >= 0 else -1 * move)
        fu = f(u)
        calls, turns = calls + 1, turns + 1
        if fu <= fx:
            if u >= x:
                a = x
            else:
                b = x
            v, fv, w, fw, x, fx = w, fw, x, fx, u, fu
        else:
            if u < x:
                a = u
            else:
                b = u
            if fu <= fw or w == x:
                v, fv, w, fw = w, fw, u, fu
            elif fu <= fv or v in (x, w):
                v, fv = u, fu


def fminsearch(f, x0, tolx, tolf, maxcalls, maxiter):
    n = len(x0)
    order = lambda s: sorted(s, key=lambda p: (math.isnan(p[1]), 0 if math.isnan(p[1]) else p[1]))  # noqa: E731
    calls = 0

    def at(y):
        nonlocal calls
        calls += 1
        return y, f(y)
    s = [at(list(x0))]
    for j in range(n):
        s.append(at([x if i != j else 1.05 * x if x != 0 else 0.00025 for i, x in enumerate(x0)]))
    s, turns = order(s), 1
    while calls < maxcalls and turns < maxiter:
        best, fbest = s[0]
        gap = size = 0.0
        for y, fy in s[1:]:
            gap = jmax(gap, abs(fbest - fy))
            for u, v in zip(y, best):
                size = jmax(size, abs(u - v))
        if gap <= jmax(tolf, 10 * eps_of(fbest)) and size <= jmax(tolx, 10 * eps_of(max(best))):
            return best, fbest, 1, turns, calls
        worst, fworst = s[-1]
        mid = []
        for i in range(n):
            t = 0.0
            for y, _ in s[:-1]:
                t += y[i]
            mid.append(t / n)
        point = lambda p, q: at([p * m + q * t for m, t in zip(mid, worst)])  # noqa: E731
        back = point(2, -1)
        new = None
        if back[1] < fbest:
            far = point(3, -2)
            new = far if far[1] < back[1] else back
        elif back[1] < s[-2][1]:
            new = back
        elif back[1] < fworst:
            near = point(1.5, -0.5)
            new = near if near[1] < back[1] else None
        else:
            near = point(0.5, 0.5)
            new = near if near[1] < fworst else None
        if new:
            s[-1] = new
        else:
            s = [s[0]] + [at([t + 0.5 * (u - t) for u, t in zip(y, best)]) for y, _ in s[1:]]
        s, turns = order(s), turns + 1
    return s[0][0], s[0][1], 0, turns, calls


# ----- ode45 and ode23 -----
def root3(t):
    if t == 0 or not math.isfinite(t):
        return t
    s, u = 1.0, t
    while u >= 8:
        u /= 8
        s *= 2
    while u < 1:
        u *= 8
        s /= 2
    r = 1.5
    for _ in range(8):
        r -= (r - u / (r * r)) / 3
    return r * s


DP_A = [1 / 5, 3 / 10, 4 / 5, 8 / 9, 1, 1]
DP_B = [[1 / 5, 3 / 40, 44 / 45, 19372 / 6561, 9017 / 3168, 35 / 384],
        [0, 9 / 40, -56 / 15, -25360 / 2187, -355 / 33, 0],
        [0, 0, 32 / 9, 64448 / 6561, 46732 / 5247, 500 / 1113],
        [0, 0, 0, -212 / 729, 49 / 176, 125 / 192],
        [0, 0, 0, 0, -5103 / 18656, -2187 / 6784],
        [0, 0, 0, 0, 0, 11 / 84],
        [0, 0, 0, 0, 0, 0]]
DP_E = [71 / 57600, 0, -71 / 16695, 71 / 1920, -17253 / 339200, 22 / 525, -1 / 40]
DP_BI = [[1, -183 / 64, 37 / 12, -145 / 128],
         [0, 0, 0, 0],
         [0, 1500 / 371, -1000 / 159, 1000 / 371],
         [0, -125 / 32, 125 / 12, -375 / 64],
         [0, 9477 / 3392, -729 / 106, 25515 / 6784],
         [0, -11 / 7, 11 / 3, -55 / 28],
         [0, 3 / 2, -4, 5 / 2]]


def hermite():
    """The weights of the points inside a step of ode23, from the cubic with the values and slopes at both ends:
    y + s h k1 + s^2 (3 dy - 2 h k1 - h k4) + s^3 (h k1 + h k4 - 2 dy), with dy = h (2 k1 + 3 k2 + 4 k3) / 9."""
    dy, k1, k4 = [Fraction(2, 9), Fraction(1, 3), Fraction(4, 9), Fraction(0)], [1, 0, 0, 0], [0, 0, 0, 1]
    return [[float(a), float(3 * d - 2 * a - b), float(a + b - 2 * d)] for d, a, b in zip(dy, k1, k4)]


# times, weights of each stage by column, error weights, weights inside a step, root of the order, Refine, first failure.
PAIRS = {
    "ode45": (DP_A, DP_B, DP_E, DP_BI, nr.root5, 4, 0.1),
    "ode23": ([1 / 2, 3 / 4, 1], [[1 / 2, 0, 2 / 9], [0, 3 / 4, 1 / 3], [0, 0, 4 / 9], [0, 0, 0]], [-5 / 72, 1 / 12, 1 / 9, -1 / 8],
              hermite(), root3, 1, 0.5),
}


def combine(f, w):
    out = []
    for i in range(len(f[0])):
        s = 0.0
        for column, x in zip(f, w):
            s += column[i] * x
        out.append(s)
    return out


def ode(name, fun, tspan, y0, opts, bad, max_steps=100000, mesh=None):
    """fun(t, yr, yi) gives the real and imaginary parts of the derivatives. Returns (t list, rows of (re, im)
    lists). mesh, when given, gets the steps, their stages and the counts of the solver. Each part goes through the real steps on its own; |y| and the error take NumPy's abs of the pair
    (cabs), which is |re| when im is 0."""
    times, weights, errors, dense, root, refine, shrink = PAIRS[name]
    stages = len(weights)
    ts, start = nr.col_values(tspan), nr.ccol_values(y0)
    if len(ts) < 2 or not all(math.isfinite(t) for t in ts):
        raise bad("tspan")
    if not start:
        raise bad("y0")
    t0, tfinal = ts[0], ts[-1]
    tdir = sign(tfinal - t0)
    if t0 == tfinal or any(tdir * (ts[i] - ts[i - 1]) <= 0 for i in range(1, len(ts))):
        raise bad("tspan")
    neq = len(start)
    rtol = opts.get("RelTol", 1e-3, lambda x: positive(x) and x >= 100 * EPS)
    atol = numbers(opts.got["AbsTol"]) if "AbsTol" in opts.got else [1e-6]
    if atol is None or len(atol) not in (1, neq) or not all(positive(x) for x in atol):
        raise bad("optvalue")
    threshold = [x / rtol for x in (atol * neq if len(atol) == 1 else atol)]
    hmax = min(abs(tfinal - t0), opts.get("MaxStep", 0.1 * abs(tfinal - t0), positive))
    first = opts.get("InitialStep", None, positive)
    refine = int(opts.get("Refine", refine, lambda x: count(x) and x <= 1000))
    t, yr, yi = t0, [z[0] for z in start], [z[1] for z in start]
    calls = failed = 0
    plain_fun = fun

    def fun(*vals):
        nonlocal calls
        calls += 1
        return plain_fun(*vals)
    if mesh is not None:
        mesh.update(t=[t0], y=[(yr[:], yi[:])], f=[])
    fr = [[0.0] * neq for _ in range(stages)]
    fi = [[0.0] * neq for _ in range(stages)]
    fr[0], fi[0] = fun(t, yr, yi)
    tout, yout = [t], [(yr[:], yi[:])]
    hmin = 16 * eps_of(t)
    absh = min(hmax, abs(ts[1] - ts[0]))
    if first is not None:
        absh = min(hmax, max(hmin, first))
    else:
        rh = 0.0
        for i in range(neq):
            w = jmax(cabs((yr[i], yi[i])), threshold[i])
            rh = jmax(rh, cabs((div(fr[0][i], w), div(fi[0][i], w))))
        rh = div(rh, 0.8 * root(rtol))
        if absh * rh > 1:
            absh = div(1, rh)
        absh = jmax(absh, hmin)
    nxt, done, steps = 1, False, 0

    def inside(tq, h):
        s = div(tq - t, h)
        hb = [[h * c for c in r] for r in dense]
        ss = [s]
        for _ in hb[0][1:]:
            ss.append(ss[-1] * s)

        def part(f, yv):
            g = [combine(f, [r[k] for r in hb]) for k in range(len(ss))]
            out = []
            for i, v in enumerate(yv):
                acc = 0.0
                for k, p in enumerate(ss):
                    acc += g[k][i] * p
                out.append(v + acc)
            return out
        return part(fr, yr), part(fi, yi)

    def step(f, yv, w):
        return [v + x for v, x in zip(yv, combine(f, w))]
    while not done:
        steps += 1
        if steps > max_steps:
            raise bad("odesteps")
        hmin = 16 * eps_of(t)
        absh = jmin(hmax, jmax(hmin, absh))
        h = tdir * absh
        if 1.1 * absh >= abs(tfinal - t):
            h = tfinal - t
            absh = abs(h)
            done = True
        nofailed = True
        while True:
            hb = [[h * c for c in r] for r in weights]
            for k in range(stages - 2):
                w = [r[k] for r in hb]
                fr[k + 1], fi[k + 1] = fun(t + h * times[k], step(fr, yr, w), step(fi, yi, w))
            tnew = tfinal if done else t + h * times[-1]
            h = tnew - t
            w = [r[-1] for r in hb]
            new_r, new_i = step(fr, yr, w), step(fi, yi, w)
            fr[-1], fi[-1] = fun(tnew, new_r, new_i)
            er, ei = combine(fr, errors), combine(fi, errors)
            worst = 0.0
            for i in range(neq):
                den = jmax(jmax(cabs((yr[i], yi[i])), cabs((new_r[i], new_i[i]))), threshold[i])
                worst = jmax(worst, cabs((div(er[i], den), div(ei[i], den))))
            err = absh * worst
            if not err > rtol:
                if math.isnan(err):
                    raise bad("odenan")
                break
            failed += 1
            if absh <= hmin:
                raise bad("odetol")
            absh = jmax(hmin, absh * jmax(shrink, 0.8 * root(div(rtol, err))) if nofailed else 0.5 * absh)
            h, nofailed, done = tdir * absh, False, False
        if len(ts) == 2:
            for k in range(1, refine):
                tq = t + (tnew - t) * (k / refine)
                tout.append(tq)
                yout.append(inside(tq, h))
            tout.append(tnew)
            yout.append((new_r, new_i))
        else:
            while nxt < len(ts) and tdir * (tnew - ts[nxt]) >= 0:
                tout.append(ts[nxt])
                yout.append((new_r, new_i) if ts[nxt] == tnew else inside(ts[nxt], h))
                nxt += 1
        if len(yout) * neq > o.MAX:
            raise bad("big")
        if mesh is not None:
            mesh["t"].append(tnew)
            mesh["y"].append((new_r, new_i))
            mesh["f"] += [(fr[k][:], fi[k][:]) for k in range(stages)]
            if len(mesh["f"]) * neq > o.MAX:
                raise bad("big")
        if nofailed:
            shorter = 1.25 * root(div(err, rtol))
            absh = div(absh, shorter) if shorter > 0.2 else absh * 5.0
        t, yr, yi = tnew, new_r, new_i
        fr[0], fi[0] = fr[-1], fi[-1]
    if mesh is not None:
        mesh.update(failed=failed, calls=calls)
    return tout, yout


def matrix(columns, rows):
    """A rows×n matrix from its columns, each a pair of lists, real and imaginary."""
    z = np.empty((rows, len(columns)), dtype=np.complex128)
    for k, (re, im) in enumerate(columns):
        z.real[:, k], z.imag[:, k] = re, im
    return o.narrow(z) if np.any(z.imag != 0) else o.tidy(z.real.copy())


def one(**fields):
    return Struct(list(fields), objects(1, 1, [fields]))


def text(s):
    return np.array([list(s)])


def solution(name, f, opts, mesh):
    """The struct of sol = ode45(...)."""
    neq = len(mesh["y"][0][0])
    empty_ = np.zeros((0, 0))
    return one(solver=text(name), extdata=one(odefun=f, options=empty_ if opts is None else opts, varargin=o.Cell(objects(0, 0, []))),
               x=o.tidy(np.array([mesh["t"]])), y=matrix(mesh["y"], neq),
               stats=one(nsteps=np.float64(len(mesh["t"]) - 1), nfailed=np.float64(mesh["failed"]), nfevals=np.float64(mesh["calls"])),
               idata=one(f3d=matrix(mesh["f"], neq)))


def deval(args, bad):
    """deval(sol, x, idx): the polynomial of each step, one value at a time."""
    s, xs = args[:2] if o.is_struct(args[0]) else (args[1], args[0])
    numeric = lambda v: v is not None and not o.is_fn(v) and not o.is_box(v) and not o.is_char(v) and not o.is_str(v)  # noqa: E731
    real = lambda v: numeric(v) and not o.is_complex(v)  # noqa: E731

    def get(v, field):
        return v.v[0, 0].get(field) if o.is_struct(v) and v.v.size == 1 and field in v.fields else None
    if not o.is_struct(s) or s.v.size != 1:
        raise bad("devalsol")
    solver, x, y, f3d = get(s, "solver"), get(s, "x"), get(s, "y"), get(get(s, "idata"), "f3d")
    if solver is None or word(solver) not in PAIRS or not real(x) or not numeric(y) or not numeric(f3d):
        raise bad("devalsol")
    dense = PAIRS[word(solver)][3]
    mesh, (neq, cols), shape = nr.col_values(x), o.as2d(y).shape, o.as2d(f3d).shape
    m, stages = len(mesh), len(dense)
    way = sign(mesh[-1] - mesh[0]) if m else 0
    if m < 2 or cols != m or shape != (neq, stages * (m - 1)) or not all(way * (q - p) > 0 for p, q in zip(mesh, mesh[1:])):
        raise bad("devalsol")
    want = nr.col_values(np.asarray(o.plain(xs), dtype=np.float64)) if real(xs) else None
    if want is None or not all(way * (t - mesh[0]) >= 0 and way * (mesh[-1] - t) >= 0 for t in want):
        raise bad("devalx")
    rows = list(range(neq))
    if len(args) > 2:
        if not real(args[2]):
            raise bad("devalidx")
        rows = [i - 1 for i in nr.col_values(np.asarray(o.plain(args[2]), dtype=np.float64))]
        if not all(math.isfinite(i) and i == math.floor(i) and 0 <= i < neq for i in rows):
            raise bad("devalidx")
        rows = [int(i) for i in rows]
    Y, F = (np.asarray(o.as2d(v), dtype=np.complex128) for v in (y, f3d))
    values, slopes = [], []
    for t in want:
        k = 0
        while k < m - 2 and way * (t - mesh[k + 1]) >= 0:
            k += 1
        h = mesh[k + 1] - mesh[k]
        u = (t - mesh[k]) / h
        val, der = ([], []), ([], [])
        for i in rows:
            for q, part in enumerate((np.real, np.imag)):
                acc, slope, p = 0.0, 0.0, 1.0
                for j in range(len(dense[0])):
                    g = 0.0
                    for r in range(stages):
                        g += float(part(F[i, k * stages + r])) * dense[r][j]
                    slope += (j + 1) * g * p
                    p *= u
                    acc += h * g * p
                val[q].append(float(part(Y[i, k + 1])) if t == mesh[k + 1] else float(part(Y[i, k])) + acc)
                der[q].append(slope)
        values.append(val)
        slopes.append(der)
    return [matrix(values, len(rows)), matrix(slopes, len(rows))]


AREAS = {"integral", "quadgk", "quad", "quadl", "quadv"}


def parts_of(v):
    """The values of v down the columns, each as (re, im)."""
    return [(z.real, z.imag) for z in np.asarray(o.as2d(v)).astype(np.complex128).reshape(-1, order="F").tolist()]


def areas(name, args, n, call, scalar, bad):
    """integral, quadgk, quad, quadl and quadv."""
    single = seen = cx = arrays = False
    shape = (1, 1)

    def run_f(*values):
        out = call(args[0], list(values))
        o.refuse(name, out)
        return out

    def taken(y):
        """(the values as pairs, is it complex, the shape). One of class single makes the result single."""
        nonlocal single
        if o.is_typed(y) and y.v.dtype == np.float32:
            single, y = True, o.plain_typed(y)
        if o.is_box(y) or o.is_char(y) or o.is_str(y) or o.is_logical(y):
            raise bad("integralclass")
        return parts_of(y), o.is_complex(y), o.shape(y)

    def line(xs, im=None):
        z = np.array([xs]) if im is None or not any(im) else np.array([[complex(*p) for p in zip(xs, im)]])
        return o.tidy(z)

    def made(flat, pair, size):
        z = [complex(*p) for p in zip(flat[::2], flat[1::2])] if pair else flat
        v = np.array(z, dtype=np.complex128 if pair else np.float64).reshape(size, order="F")
        v = o.narrow(v) if pair else o.tidy(np.ascontiguousarray(v))
        if single and o.is_complex(v):
            raise bad("typedcomplex")
        return types_ref.convert(v, "single") if single else v

    def same(size):
        nonlocal shape, seen
        if not seen:
            shape, seen = size, True
        if size != shape:
            raise bad("integralarray")

    def warn():
        if len(nr.NOTES) < 20:
            nr.NOTES.append({"code": "quadtol", "n": 0, "count": 0})
    if name in ("integral", "quadgk"):
        def one_of(v):
            if o.numel(v) != 1:
                raise bad("scalar")
            return parts_of(v)[0]
        a, b = one_of(args[1]), one_of(args[2])
        known = ["AbsTol", "RelTol", "Waypoints", "ArrayValued" if name == "integral" else "MaxIntervalCount"]
        full = {"AbsoluteTolerance": "AbsTol", "RelativeTolerance": "RelTol"} if name == "integral" else {}
        if len(args) % 2 == 0:
            raise bad("optpairs")
        given, ways = {}, []
        for key, v in zip(args[3::2], args[4::2]):
            key = word(key)
            if key is None:
                raise bad("optpairs")
            close = [full[key]] if key in full else [k for k in known if key and k.lower().startswith(key.lower())]
            if len(close) != 1:
                raise bad("optname")
            what = close[0]
            if what == "Waypoints":
                if o.is_fn(v) or o.is_box(v) or o.is_char(v) or o.is_str(v):
                    raise bad("integralways")
                ways = parts_of(v)
                if not all(math.isfinite(x) for z in ways for x in z):
                    raise bad("integralways")
                continue
            d = numbers(v) if not o.is_box(v) else None
            x = d[0] if d is not None and len(d) == 1 else math.nan
            fine = x in (0, 1) if what == "ArrayValued" else count(x) or x == math.inf if what == "MaxIntervalCount" else 0 <= x < math.inf
            if not fine:
                raise bad("optvalue")
            if what == "ArrayValued":
                arrays = x == 1
            else:
                given[what] = x

        def values(xs, im=None):
            if not arrays:
                y = run_f(line(xs, im))
                if o.shape(y) != (1, len(xs)):
                    raise bad("integralsize")
                got, pair, _ = taken(y)
                return np.array(got) if pair else np.array([[p[0]] for p in got]), pair
            rows, pair = [], False
            for k, x in enumerate(xs):
                y = run_f(line([x], None if im is None else [im[k]]))
                if o.is_str(y) or o.is_char(y) or not o.numel(y):
                    raise bad("integralarray")
                got, own, size = taken(y)
                same(size)
                pair = pair or own
                rows.append(got)
            return np.array([[v for p in r for v in (p if pair else p[:1])] for r in rows]), pair

        def tols():
            return given.get("AbsTol", 1e-5 if single else 1e-10), given.get("RelTol", 1e-4 if single else 1e-6)
        most = 65536 if name == "integral" and not arrays else given.get("MaxIntervalCount", 650)
        if len(ways) > 600:
            raise bad("integralways")
        points = [a, *ways, b]
        if any(z[1] for z in points):
            if not all(math.isfinite(x) for z in points for x in z):
                raise bad("integralpath")
            q, e, pair, why = along(values, points, tols, most, name == "integral")
        else:
            q, e, pair, why = area(values, a[0], b[0], [z[0] for z in ways], tols, most, name == "integral")
        if why:
            warn()
        return [made(q, pair, shape), made([e], False, (1, 1))][:n]
    a, b = scalar(args[1]), scalar(args[2])

    def none(k):
        return len(args) <= k or (not o.is_fn(args[k]) and not o.is_box(args[k]) and not o.numel(args[k]))

    def plain(k):
        d = None if o.is_box(args[k]) else numbers(args[k])
        if d is None or len(d) != 1:
            raise bad("scalar")
        return d[0]
    tol = 1e-6 if none(3) else plain(3)
    if not none(4) and plain(4) != 0:
        raise bad("quadtrace")

    def point(y):
        nonlocal cx
        got, pair, size = taken(o.to_double(y) if o.is_logical(y) else y)
        cx = cx or pair
        return got, size

    def f(xs):
        if name == "quadv":
            out = []
            for x in xs:
                got, size = point(run_f(np.float64(x), *args[5:]))
                same(size)
                out.append([v for p in got for v in p])
            return out
        got, size = point(run_f(line(xs), *args[5:]))
        if len(got) != len(xs) or 1 not in size:
            raise bad("integralsize")
        return [list(p) for p in got]
    with np.errstate(all="ignore"):
        run_, q = (lobatto if name == "quadl" else simpson)(f, a, b, tol, lambda: cx)
    if not run_.fine:
        warn()
    return [made(q if cx else q[::2], cx, shape), np.float64(run_.calls)][:n]


def run(name, args, n, call):
    """The outputs of a call. call(f, args) runs a handle."""
    def bad(code):
        return o.EngineError(code, name)
    if name in FIELDS:
        return [option_set(name, args, bad)]
    if name == "deval":
        return deval(args, bad)
    is_ode = name.startswith("ode")
    main = args[:2 if name in ("fminsearch", "fzero") else 3]
    if any(o.is_fn(v) for v in main[1:]):
        raise bad("fnop")
    o.refuse(name, *(v for v in main if not o.is_fn(v)))
    if not is_ode and name not in ("integral", "quadgk") and any(o.is_complex(v) for v in main):
        raise bad("realonly")
    if any(o.is_str(v) for v in main):
        raise bad("strop")
    if any(o.is_char(v) for v in main):
        raise bad("text")
    if is_ode and o.is_complex(main[1]):
        raise bad("complex")
    if not o.is_fn(main[0]):
        raise bad("fnarg")

    def f(*vals):
        out = call(main[0], list(vals))
        o.refuse(name, out)
        if not is_ode and o.is_complex(out) and name != "fzero":
            raise bad("realonly")
        return out
    if is_ode:
        opts = args[3] if len(args) > 3 else None
        mesh = {} if n < 2 else None
        out = run_ode(name, f, main[1], main[2], Options("odeset", opts, bad), bad, mesh)
        return out if mesh is None else [solution(name, main[0], opts, mesh)]

    def scalar(v):
        d = numbers(v)
        if len(d) != 1:
            raise bad("scalar")
        return d[0]

    def number(x):
        y = f(x)
        if o.is_complex(y):
            # Only fzero gets here, whose search stops at one complex value.
            if np.asarray(y).size != 1:
                raise bad("realonly")
            return complex(np.asarray(y).reshape(-1)[0])
        if o.is_str(y) or np.asarray(y).size != 1:
            raise bad("fzeroval")
        return float(np.asarray(o.codes(y), dtype=np.float64).reshape(-1)[0])
    if name in AREAS:
        return areas(name, args, n, call, scalar, bad)
    opts = Options("optimset", args[len(main)] if len(args) > len(main) else None, bad)
    if "Display" in opts.got and word(opts.got["Display"]) not in ("off", "none", "notify"):
        raise bad("optdisplay")
    if name == "fzero":
        tol = opts.get("TolX", EPS, positive)
        try:
            x, fx, flag, passes, steps, calls = nr.fzero(number, main[1], tol)
        except nr.NumericError as e:
            raise bad(e.code) from None
        message = {1: "Found a root within the tolerance.", -3: "The search met a value of the function that is not finite.",
                   -4: "The search met a complex value of the function.",
                   -5: "The point may be a pole, not a root.", -6: "The search found no change of sign."}[flag]
        out = one(intervaliterations=np.float64(passes), iterations=np.float64(steps), funcCount=np.float64(calls),
                  algorithm=text("bisection, interpolation"), message=text(message))
        return [np.float64(x), np.float64(fx), np.float64(flag), out][:n]
    if name == "fminbnd":
        a, b = scalar(main[1]), scalar(main[2])
        if not (math.isfinite(a) and math.isfinite(b)):
            raise bad("fminrange")
        if a > b:
            # Nowhere to search: x and fval are [] and the flag is -2, as MATLAB.
            method, message = "golden section search, parabolic interpolation", "The lower bound is above the upper bound."
            fields = {"iterations": np.float64(0), "funcCount": np.float64(0), "algorithm": np.array([list(method)]), "message": np.array([list(message)])}
            return [np.zeros((0, 0)), np.zeros((0, 0)), np.float64(-2), Struct(list(fields), objects(1, 1, [fields]))][:n]
        tolx, calls, turns = opts.get("TolX", 1e-4, positive), opts.get("MaxFunEvals", 500, count), opts.get("MaxIter", 500, count)
        out = fminbnd(lambda x: number(np.float64(x)), a, b, tolx, calls, turns)
        x, method = np.float64(out[0]), "golden section search, parabolic interpolation"
    else:
        x0, shape = numbers(main[1]), o.as2d(main[1]).shape
        if not x0 or not all(math.isfinite(t) for t in x0):
            raise bad("fminstart")
        shaped = lambda y: o.tidy(np.array(y, dtype=np.float64).reshape(shape, order="F"))  # noqa: E731
        most = 200 * len(x0)
        tolx, tolf = opts.get("TolX", 1e-4, positive), opts.get("TolFun", 1e-4, positive)
        calls, turns = opts.get("MaxFunEvals", most, count), opts.get("MaxIter", most, count)
        out = fminsearch(lambda y: number(shaped(y)), x0, tolx, tolf, calls, turns)
        x, method = shaped(out[0]), "Nelder-Mead simplex direct search"
    message = "Found a minimum within the tolerance." if out[2] else "Stopped at MaxIter or MaxFunEvals, before the tolerance was met."
    fields = {"iterations": np.float64(out[3]), "funcCount": np.float64(out[4]), "algorithm": np.array([list(method)]), "message": np.array([list(message)])}
    return [x, np.float64(out[1]), np.float64(out[2]), Struct(list(fields), objects(1, 1, [fields]))][:n]


def run_ode(name, f, tspan, y0, opts, bad, mesh=None):
    neq = len(nr.ccol_values(y0))

    def fun(t, yr, yi):
        if any(x != 0 for x in yi):
            col = np.empty((neq, 1), dtype=np.complex128)
            col.real[:, 0], col.imag[:, 0] = yr, yi
            col = o.narrow(col)
        else:
            col = o.tidy(np.array([[x] for x in yr], dtype=np.float64))
        out = f(np.float64(t), col)
        if o.is_str(out):
            raise bad("odeout")
        vals = [(x, 0.0) for x in nr.col_values(o.codes(out))] if o.is_char(out) else nr.ccol_values(out)
        if len(vals) != neq or (o.is_mat(out) and out.shape[1] != 1):
            raise bad("odeout")
        return [z[0] for z in vals], [z[1] for z in vals]
    ts, ys = ode(name, fun, tspan, y0, opts, bad, mesh=mesh)
    re, im = (np.array([row[k] for row in ys]).reshape(len(ys), neq) for k in (0, 1))
    if np.any(im != 0):
        z = np.empty(re.shape, dtype=np.complex128)
        z.real, z.imag = re, im
        return [o.tidy(np.array([[x] for x in ts])), o.narrow(z)]
    return [o.tidy(np.array([[x] for x in ts])), o.tidy(re)]
