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


def integral(f, a, b, abstol, reltol, ways, bad):
    """f(xs) gives a row of values for each x, as a 2-D array. The integral of each column."""
    if a == b and math.isinf(a):
        raise bad("integrallim")
    if math.isnan(a) or math.isnan(b):
        return [math.nan] * f([0.0]).shape[1]  # as MATLAB
    if a == b:
        return [0.0] * f([a]).shape[1]
    if a > b:
        return [-q for q in integral(f, b, a, abstol, reltol, ways, bad)]
    if math.isinf(a) and math.isinf(b):
        lo, hi = -1.0, 1.0

        def change(t):
            u = 1 - t * t
            return div(t, u), div(1 + t * t, u * u)
    elif math.isinf(b):
        lo, hi = 0.0, 1.0

        def change(t):
            u = 1 - t
            s = div(t, u)
            return a + s * s, div(2 * s, u * u)
    elif math.isinf(a):
        lo, hi = -1.0, 0.0

        def change(t):
            u = 1 + t
            s = div(t, u)
            return b - s * s, div(-2 * s, u * u)
    else:
        lo, hi = -1.0, 1.0

        def change(t):
            c = (b - a) / 4
            return c * t * (3 - t * t) + (b + a) / 2, c * 3 * (1 - t * t)
    width = hi - lo

    def place(x):
        p, q = lo, hi
        for _ in range(60):
            mid = (p + q) / 2
            if change(mid)[0] < x:
                p = mid
            else:
                q = mid
        return (p + q) / 2
    stops = [lo, *(place(x) for k, x in enumerate(ways) if a < x < b and not (k and x == ways[k - 1])), hi]
    each = math.ceil(10 / (len(stops) - 1))
    parts = [(p + ((r - p) * k) / each, p + ((r - p) * (k + 1)) / each) for p, r in zip(stops, stops[1:]) for k in range(each)]
    if len(parts) > 650:
        raise bad("integralways")
    sum_ok = err_ok = None
    while True:
        points = [[change(x * ((q - p) / 2) + (q + p) / 2) for x in XK] for p, q in parts]
        for row in points:
            if any(abs(y[0] - x[0]) <= 100 * EPS * max(abs(x[0]), abs(y[0])) for x, y in zip(row, row[1:])):
                raise bad("integraltol")
        ys = f([x for row in points for x, _ in row])
        size = range(ys.shape[1])
        if sum_ok is None:
            sum_ok, err_ok = [0.0 for _ in size], [0.0 for _ in size]
        ys = ys.tolist()
        q, left, err_left, good = sum_ok[:], [], [0.0 for _ in size], []
        for k, (p, r) in enumerate(parts):
            half, ss, es = (r - p) / 2, [], []
            for i in size:
                s = e = 0.0
                for j in range(15):
                    y = ys[15 * k + j][i] * points[k][j][1]
                    s += WK[j] * y
                    e += WE[j] * y
                ss.append(s * half)
                es.append(e * half)
                q[i] += s * half
            good.append((ss, es, half))
        if not all(math.isfinite(x) for x in q):
            raise bad("integralnan")
        tol = max(abstol, reltol * max(abs(x) for x in q))
        for part, (s, e, half) in zip(parts, good):
            if max(abs(x) for x in e) <= 2 / width * half * tol:
                err_ok = [x + y for x, y in zip(err_ok, e)]
                sum_ok = [x + y for x, y in zip(sum_ok, s)]
            else:
                err_left = [x + abs(y) for x, y in zip(err_left, e)]
                left.append(part)
        if not left or all(abs(x) + y <= tol for x, y in zip(err_ok, err_left)):
            return q
        if 2 * len(left) > 650:
            raise bad("integraltol")
        parts = [half for p, r in left for half in ((p, (p + r) / 2), ((p + r) / 2, r))]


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
    if not is_ode and any(o.is_complex(v) for v in main):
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
    if name == "integral":
        a, b = scalar(main[1]), scalar(main[2])
        if len(args) % 2 == 0:
            raise bad("optpairs")
        tol = {"Abs": 1e-10, "Rel": 1e-6}
        ways, arrays = [], False
        for key, v in zip(args[3::2], args[4::2]):
            key = word(key)
            if key is None:
                raise bad("optpairs")
            d = numbers(v)
            if key == "Waypoints":
                if d is None or not all(math.isfinite(x) and min(a, b) <= x <= max(a, b) for x in d):
                    raise bad("integralways")
                ways = sorted(d)
                continue
            if key == "ArrayValued":
                if d is None or len(d) != 1 or d[0] not in (0, 1):
                    raise bad("optvalue")
                arrays = d[0] == 1
                continue
            if key not in ("AbsTol", "RelTol", "AbsoluteTolerance", "RelativeTolerance"):
                raise bad("optname")
            if d is None or len(d) != 1 or not 0 <= d[0] < math.inf:
                raise bad("optvalue")
            tol[key[:3]] = d[0]
        shape = None

        def values(xs):
            nonlocal shape
            if not arrays:
                if a == b:
                    return np.zeros((1, 1))
                ys = f(np.array([xs]))
                if o.is_fn(ys) or o.is_box(ys) or o.is_str(ys) or o.is_char(ys) or o.shape(ys) != (1, len(xs)):
                    raise bad("integralsize")
                return o.as2d(ys).astype(np.float64).reshape(-1, 1)
            rows = []
            for x in xs:
                y = f(np.float64(x))
                if o.is_str(y) or o.is_char(y) or not o.as2d(y).size:
                    raise bad("integralarray")
                y = o.as2d(y)
                shape = shape or y.shape
                if y.shape != shape:
                    raise bad("integralarray")
                rows.append(y.astype(np.float64).reshape(-1))
            return np.array(rows)
        q = integral(values, a, b, tol["Abs"], tol["Rel"], ways, bad)
        return [o.tidy(np.array(q).reshape(shape)) if arrays else np.float64(q[0])]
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
