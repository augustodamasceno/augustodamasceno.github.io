#!/usr/bin/env python3
"""
  Alisti Optimization Reference

  Copyright (c) 2026, Augusto Damasceno.
  All rights reserved.

  SPDX-License-Identifier: BSD-2-Clause
"""

__author__ = "Augusto Damasceno"
__version__ = "0.1"
__copyright__ = "Copyright (c) 2026, Augusto Damasceno."
__license__ = "BSD-2-Clause"

# The reference of alisti/src/optim.js: the same steps in Python doubles, with the handles run by oracle.py on NumPy.
# It would repeat a mistake of the steps, so test_optim.py also checks the results against SciPy, mpmath and the exact answer.

import math

import numpy as np

import eigen_ref as er
import numeric_ref as nr
import oracle as o
import solve_ref as sr
import types_ref
from common import Struct
from numeric_ref import div, eps_of, jmax, jmin, sign

EPS = 2.0 ** -52
ROOT_EPS = 2.0 ** -26
MOST = 200
INF = math.inf
finite = math.isfinite


def dot(x, y):
    s = 0.0
    for a, b in zip(x, y):
        s += a * b
    return s


def largest(xs):
    m = 0.0
    for v in xs:
        m = jmax(m, abs(v))
    return m


def turned(rows):
    return [list(r) for r in zip(*rows)]


def root(t, n):
    """t^(1/n) by Newton's method."""
    if t == 0 or not finite(t):
        return t
    s, u, big = 1.0, t, 2.0 ** n
    while u >= big:
        u, s = u / big, s * 2
    while u < 1:
        u, s = u * big, s / 2
    r = 2.0
    for _ in range(20):
        p = 1.0
        for _ in range(n - 1):
            p *= r
        r -= (r - u / p) / n
    return r * s


# ----- ode15s -----
KAPPA = [0, -0.185, -1 / 9, -0.0823, -0.0415, 0]
GAMMA = [0.0]
for _k in range(1, 7):
    GAMMA.append(GAMMA[-1] + 1 / _k)
ALPHA = [(1 - v) * g for v, g in zip(KAPPA, GAMMA)]
ERROR = [v * g + 1 / (k + 1) for k, (v, g) in enumerate(zip(KAPPA, GAMMA))]


class Stiff:
    """The state of ode15s: the time t, the step absh, the order k and the backward differences D."""

    def __init__(self, fun, ts, y0, rtol, threshold, hmax, first):
        self.fun, self.threshold, self.n = fun, threshold, len(y0)
        self.t, self.dir = ts[0], sign(ts[-1] - ts[0])
        f = fun(self.t, y0)
        hmin = 16 * eps_of(self.t)
        self.absh = jmin(hmax, abs(ts[1] - ts[0]))
        if first:
            self.absh = jmin(hmax, jmax(hmin, first))
        else:
            rh = 1.25 * self.norm(f, self.weigh(y0)) / math.sqrt(rtol)
            if self.absh * rh > 1:
                self.absh = div(1, rh)
            self.absh = jmax(self.absh, hmin)
        self.D = [y0[:], [v * self.dir * self.absh for v in f]] + [[0.0] * self.n for _ in range(6)]
        self.k, self.same, self.factors = 1, 0, None
        self.J, self.fresh = self.jacobian(self.t, y0, f), True

    def weigh(self, *ys):
        out = self.threshold[:]
        for y in ys:
            out = [jmax(m, abs(v)) for m, v in zip(out, y)]
        return out

    @staticmethod
    def norm(v, w):
        return largest(div(a, b) for a, b in zip(v, w))

    def jacobian(self, t, y, f):
        cols = []
        for j, v in enumerate(y):
            moved = y[:]
            moved[j] = v + ROOT_EPS * jmax(abs(v), self.threshold[j]) * (-1 if f[j] < 0 else 1)
            d = moved[j] - v
            cols.append([div(a - b, d) for a, b in zip(self.fun(t, moved), f)])
        return turned(cols)

    def change(self, q):
        """The same polynomial on steps q times as long."""
        k = self.k

        def table(r):
            rows = [[1.0] * (k + 1)]
            for i in range(1, k + 1):
                rows.append([v * ((i - 1 - r * j) / i) for j, v in enumerate(rows[-1])])
            return rows
        R, U = table(q), turned(table(1))
        W = [[dot(r, u) for r in R] for u in U]
        old = turned(self.D[:k + 1])
        self.D[:k + 1] = [[dot(w, d) for d in old] for w in W]
        self.absh *= q
        self.same, self.factors = 0, None

    def newton(self, tnew, h, goal):
        """Newton's method for the next y. Returns (it worked, y, the correction d)."""
        k, D = self.k, self.D
        c = h / ALPHA[k]
        ones = turned(D[:k + 1])
        guess = [dot([1.0] * (k + 1), d) for d in ones]
        psi = [dot(GAMMA[1:k + 1], d[1:]) / ALPHA[k] for d in ones]
        if self.factors is None:
            self.factors = nr.lu([[(1 if i == j else 0) - c * v for j, v in enumerate(r)] for i, r in enumerate(self.J)])
        w, d, y, last = self.weigh(guess, D[0]), [0.0] * self.n, guess, None
        for _ in range(4):
            g = self.fun(tnew, y)
            move = [r[0] for r in nr.lu_solve(self.factors, [[c * v - p - x] for v, p, x in zip(g, psi, d)])]
            size = self.norm(move, w)
            if not finite(size):
                break
            rate = None if last is None else size / last
            if rate is not None and rate >= 1:
                break
            d = [a + b for a, b in zip(d, move)]
            y = [a + b for a, b in zip(guess, d)]
            if size == 0 or (rate is not None and rate / (1 - rate) * size < goal):
                return True, y, d
            last = size
        return False, y, d

    def inside(self, tq, h):
        s, p, y = (tq - self.t) / h, 1.0, self.D[0]
        for j in range(1, self.k + 1):
            p *= (s + j - 1) / j
            y = [a + b * p for a, b in zip(y, self.D[j])]
        return y


def ode15s(fun, ts, y0, rtol, threshold, hmax, first, parts, bad):
    st = Stiff(fun, ts, y0, rtol, threshold, hmax, first)
    n, tfinal = len(y0), ts[-1]
    tout, yout = [st.t], [y0[:]]
    goal = rtol * jmax(10 * EPS / rtol, jmin(0.03, math.sqrt(rtol)))
    nxt, done, steps = 1, False, 0
    while not done:
        steps += 1
        if steps > 100000:
            raise bad("odesteps")
        hmin = 16 * eps_of(st.t)
        if st.absh > hmax:
            st.change(hmax / st.absh)
        if st.absh < hmin:
            st.change(hmin / st.absh)
        if 1.1 * st.absh >= abs(tfinal - st.t):
            st.change(abs(tfinal - st.t) / st.absh)
            done = True
        tried = False
        while True:
            tnew = tfinal if done else st.t + st.dir * st.absh
            h = tnew - st.t
            ok, y, d = st.newton(tnew, h, goal)
            if not ok:
                if not st.fresh:
                    st.J = st.jacobian(st.t, st.D[0], fun(st.t, st.D[0]))
                    st.fresh, st.factors = True, None
                    continue
                if st.absh <= hmin:
                    raise bad("odetol" if all(map(finite, y)) else "odenan")
                st.change(jmax(0.3, hmin / st.absh))
                done = False
                continue
            w = st.weigh(y, st.D[0])
            err = st.norm([v * ERROR[st.k] for v in d], w)
            if err <= rtol:
                break
            if st.absh <= hmin:
                raise bad("odetol")
            q = 0.5 if tried else jmax(0.1, 0.8 * root(div(rtol, err), st.k + 1))
            st.change(jmax(q, hmin / st.absh))
            tried, done = True, False
        D, k = st.D, st.k
        D[k + 2] = [a - b for a, b in zip(d, D[k + 1])]
        D[k + 1] = d
        for j in range(k, -1, -1):
            D[j] = [a + b for a, b in zip(D[j], D[j + 1])]
        before, st.t, st.fresh = st.t, tnew, False
        if len(ts) == 2:
            for j in range(1, parts):
                tq = before + (st.t - before) * (j / parts)
                tout.append(tq)
                yout.append(st.inside(tq, h))
            tout.append(st.t)
            yout.append(D[0])
        else:
            while nxt < len(ts) and st.dir * (st.t - ts[nxt]) >= 0:
                tout.append(ts[nxt])
                yout.append(D[0] if ts[nxt] == st.t else st.inside(ts[nxt], h))
                nxt += 1
        if len(yout) * n > o.MAX:
            raise bad("big")
        st.same += 1
        if done or st.same < k + 1:
            continue
        lower = root(div(rtol, st.norm([v * ERROR[k - 1] for v in D[k]], w)), k) if k > 1 else 0
        equal = root(div(rtol, err), k + 1)
        higher = root(div(rtol, st.norm([v * ERROR[k + 1] for v in D[k + 2]], w)), k + 2) if k < 5 else 0
        best = jmax(jmax(lower, equal), higher)
        order = k if best == equal else k - 1 if best == lower else k + 1
        q = jmin(10, 0.8 * best)
        if order == k and 0.9 < q < 1.2:
            continue
        st.k = order
        st.change(q)
    return tout, yout


# ----- fsolve and lsqcurvefit -----
def least(fun, x0, lo, hi, goal, tolx, turns, most, bad):
    """Levenberg-Marquardt inside bounds. Returns x, r, J, flag, iterations, calls."""
    calls = 0

    def inside(x):
        return [jmin(jmax(v, a), b) for v, a, b in zip(x, lo, hi)]

    def F(x):
        nonlocal calls
        calls += 1
        return fun(x)
    x = inside(x0)
    r = F(x)
    if not all(map(finite, r)):
        raise bad("fitstart")
    n, scale, damping, flag, turn = len(x), [0.0] * len(x), 0.01, None, 0
    while True:
        cols = []
        for j, v in enumerate(x):
            h = ROOT_EPS * jmax(1, abs(v)) * (-1 if v < 0 else 1)
            if v + h > hi[j] or v + h < lo[j]:
                h = -h
            moved = x[:]
            moved[j] = v + h
            h = moved[j] - v
            cols.append([div(a - b, h) for a, b in zip(F(moved), r)])
        if not all(finite(v) for c in cols for v in c):
            raise bad("fitnan")
        J = turned(cols)
        if flag is not None:
            return x, r, J, flag, turn, calls
        total = dot(r, r)
        g = [dot(c, r) for c in cols]
        sizes = [math.sqrt(dot(c, c)) for c in cols]
        free = [j for j in range(n) if not ((x[j] <= lo[j] and g[j] >= 0) or (x[j] >= hi[j] and g[j] <= 0))]
        if all(abs(g[j]) <= 1e-9 * sizes[j] * math.sqrt(total) for j in free):
            return x, r, J, 1, turn, calls
        if turn >= turns or calls >= most:
            return x, r, J, 0, turn, calls
        scale = [jmax(a, b) for a, b in zip(scale, sizes)]
        while True:
            damp = math.sqrt(damping)
            rows = [[row[j] for j in free] for row in J]
            rows += [[damp * (scale[j] or 1) if a == b else 0.0 for b in range(len(free))] for a, j in enumerate(free)]
            p = nr.lstsq(rows, [[-v] for v in r] + [[0.0]] * len(free))
            to = x[:]
            for j, v in zip(free, p):
                to[j] = x[j] + v[0]
            xn = inside(to)
            step = [a - b for a, b in zip(xn, x)]
            small = largest(step) <= tolx * jmax(tolx, largest(x))
            rn = F(xn)
            now = dot(rn, rn)
            if now < total:
                model = [v + dot(row, step) for v, row in zip(r, J)]
                wanted, got = total - dot(model, model), total - now
                if got > 0.75 * wanted:
                    damping = jmax(damping / 10, 1e-20)
                elif got < 0.25 * wanted:
                    damping *= 4
                x, r = xn, rn
                flag = 2 if small and largest(r) <= goal else None
                break
            if small or damping > 1e30:
                return x, r, J, 2, turn, calls
            if calls >= most:
                return x, r, J, 0, turn, calls
            damping *= 10
        turn += 1


# ----- linprog -----
class Tableau:
    """The simplex method with bounds. Each variable outside the basis sits at a bound, or at 0 when it has none."""

    def __init__(self, c, P, p, E, e, lo, hi, turns):
        rows, self.b, self.n, self.turns = P + E, p + e, len(c), turns
        m = len(rows)
        self.cols = [[r[j] for r in rows] for j in range(self.n)] + [self.unit(i, 1.0, m) for i in range(len(P))]
        self.low, self.high = lo + [0.0] * len(P), hi + [INF] * len(P)
        self.at = [a if a > -INF else b if b < INF else 0.0 for a, b in zip(self.low, self.high)]
        self.first, self.basis, self.iter, self.stuck = len(self.cols), [], 0, 0
        for i, r in enumerate(rows):
            left = self.b[i] - dot(r, self.at[:self.n])
            if i < len(P) and left >= 0:
                self.basis.append(self.n + i)
                continue
            self.basis.append(len(self.cols))
            self.cols.append(self.unit(i, -1.0 if left < 0 else 1.0, m))
            self.low.append(0.0)
            self.high.append(INF)
            self.at.append(0.0)

    @staticmethod
    def unit(i, v, m):
        return [v if k == i else 0.0 for k in range(m)]

    def solve(self):
        out = [j for j in range(len(self.cols)) if j not in self.basis and self.at[j] != 0]
        left = []
        for i, v in enumerate(self.b):
            for j in out:
                v -= self.cols[j][i] * self.at[j]
            left.append([v])
        B = [self.cols[j] for j in self.basis]
        f = nr.lu(turned(B))
        return B, f, [r[0] for r in nr.lu_solve(f, left)]

    def entering(self, cost, top, y):
        enter, best, way = -1, 0.0, 0
        for j, col in enumerate(self.cols):
            if j in self.basis or self.low[j] == self.high[j]:
                continue
            d = cost[j] - dot(y, col)
            near = 1e-10 * (top + dot(map(abs, y), map(abs, col)))
            up, down = d < -near and self.at[j] < self.high[j], d > near and self.at[j] > self.low[j]
            if not up and not down:
                continue
            if abs(d) > best:
                enter, best, way = j, abs(d), 1 if up else -1
            if self.stuck > 30:
                break
        return enter, way

    def go(self, cost):
        top = largest(cost)
        while True:
            B, f, xb = self.solve()
            y = [r[0] for r in nr.lu_solve(nr.lu(B), [[cost[j]] for j in self.basis])]
            enter, way = self.entering(cost, top, y)
            if enter < 0:
                return 1
            if self.iter >= self.turns:
                return 0
            self.iter += 1
            w = [r[0] for r in nr.lu_solve(f, [[v] for v in self.cols[enter]])]
            tiny, t, leave = 1e-10 * largest(w), self.high[enter] - self.low[enter], -1
            for i, v in enumerate(w):
                if abs(v) <= tiny:
                    continue
                goes = -way * v
                end = (self.low if goes < 0 else self.high)[self.basis[i]]
                if not finite(end):
                    continue
                s = jmax(0.0, (end - xb[i]) / goes)
                tie = leave >= 0 and abs(s - t) <= 1e-12 * (1 + t)
                if tie:
                    if self.basis[i] < self.basis[leave] if self.stuck > 30 else abs(v) > abs(w[leave]):
                        t, leave = jmin(s, t), i
                elif s < t:
                    t, leave = s, i
            if t == INF:
                return -3
            self.stuck = 0 if t > 0 else self.stuck + 1
            if leave < 0:
                self.at[enter] = self.high[enter] if way > 0 else self.low[enter]
                continue
            gone = self.basis[leave]
            self.at[gone] = self.low[gone] if -way * w[leave] < 0 else self.high[gone]
            self.basis[leave] = enter


def simplex(c, P, p, E, e, lo, hi, turns):
    """Returns (flag, x or None, iterations)."""
    if any(a > b for a, b in zip(lo, hi)):
        return -2, None, 0
    T = Tableau(c, P, p, E, e, lo, hi, turns)
    count = len(T.cols)
    if count > T.first:
        if T.go([0.0] * T.first + [1.0] * (count - T.first)) != 1:
            return 0, None, T.iter
        over = 0.0
        for j, v in zip(T.basis, T.solve()[2]):
            over += abs(v) if j >= T.first else 0.0
        if over > 1e-9 * (1 + largest(T.b)):
            return -2, None, T.iter
        T.high[T.first:] = [0.0] * (count - T.first)
    flag = T.go(c + [0.0] * (count - T.n))
    if flag == -3:
        return -3, None, T.iter
    x = T.at[:T.n]
    for j, v in zip(T.basis, T.solve()[2]):
        if j < T.n:
            x[j] = jmin(jmax(v, lo[j]), hi[j])
    return flag, x, T.iter


# ----- quadprog -----
def clear(v, Q):
    for _ in range(2):
        for q in Q:
            s = dot(v, q)
            v = [a - s * b for a, b in zip(v, q)]
    return v


def orthonormal(rows):
    Q = []
    for row in rows:
        v = clear(row, Q)
        s = math.sqrt(dot(v, v))
        if s > 1e-10 * math.sqrt(dot(row, row)):
            Q.append([x / s for x in v])
    return Q


def across(Q, n):
    """Orthonormal directions that complete Q."""
    every = Q[:]
    left = [1 - dot([1.0] * len(Q), [q[i] * q[i] for q in Q]) for i in range(n)]
    while len(every) < n:
        j = left.index(max(left))
        v = clear([1.0 if i == j else 0.0 for i in range(n)], every)
        s = math.sqrt(dot(v, v))
        every.append([x / s for x in v])
        left = [a - x * x for a, x in zip(left, every[-1])]
    return every[len(Q):]


def nonnegative(C, d, tol):
    """The x >= 0 with the least |C x - d|, by C. L. Lawson and R. J. Hanson: x, d - C x, its product with each column of C, the
    steps and the flag."""
    m, n = C.shape
    free, x, out = [False] * n, [0.0] * n, set()

    def residual():
        return [t - p for t, p in zip(d, col_of(o.matmul(C, np.array(x).reshape(n, 1))))]

    def slopes(r):
        return col_of(o.matmul(C.T, np.array(r).reshape(m, 1)))

    def solve():
        at = [j for j in range(n) if free[j]]
        rows = [[float(C[i, j]) for j in at] for i in range(m)]
        b = [[t] for t in d]
        z = nr.lstsq(rows, b)
        if nr.LAST_RANK[0] < len(at):
            return None
        if len(at) == m and all(finite(t) for r in rows for t in r):
            z = nr.lu_solve(nr.lu(rows), b)
        full = [0.0] * n
        for j, r in zip(at, z):
            full[j] = float(r[0])
        return full

    r = residual()
    w = slopes(r)
    steps, left = 0, 3 * n
    while sum(free) < m:
        t = -1
        for j in range(n):
            if not free[j] and j not in out and w[j] > tol and (t < 0 or w[j] > w[t]):
                t = j
        if t < 0:
            break
        free[t] = True
        z = solve()
        if z is None or z[t] <= 0:
            free[t] = False
            out.add(t)
            continue
        out = set()
        steps += 1
        while any(free[j] and z[j] <= 0 for j in range(n)):
            if not left:
                r = residual()
                return x, r, slopes(r), steps, 0
            left -= 1
            part, stop = INF, -1
            for j in range(n):
                if free[j] and z[j] <= 0 and div(x[j], x[j] - z[j]) < part:
                    part, stop = div(x[j], x[j] - z[j]), j
            x = [0.0 if j == stop or not free[j] else v + part * (z[j] - v) for j, v in enumerate(x)]
            for j in range(n):
                if x[j] <= 0:
                    free[j], x[j] = False, 0.0
            z = solve()
        x = z
        r = residual()
        w = slopes(r)
    return x, r, w, steps, 1


def col_of(v):
    return [float(t) for t in np.asarray(v).reshape(-1)]


def quadratic(H, f, P, p, E, e, lo, hi, turns):
    """The active set method. Returns (flag, x or None, iterations)."""
    n = len(f)
    values, _ = er.jacobi_eig(H)
    top = largest(values)
    if any(v < -1e-10 * top for v in values):
        return -6, None, 0
    flag, x, turn = simplex([0.0] * n, P, p, E, e, lo, hi, turns)
    if flag != 1:
        return flag, None, turn
    rows, ends = [], []

    def add(a, b):
        s = math.sqrt(dot(a, a))
        if s > 0:
            rows.append([v / s for v in a])
            ends.append(b / s)
    for a, b in zip(P, p):
        add(a, b)
    for bounds, way in ((lo, -1.0), (hi, 1.0)):
        for j, v in enumerate(bounds):
            if finite(v):
                add([way if i == j else 0.0 for i in range(n)], way * v)
    fixed, active, turn = orthonormal(E), [], 0
    while turn < turns:
        g = [dot(r, x) + b for r, b in zip(H, f)]
        heavy = jmax(largest(f), top * largest(x))
        normals = fixed + [rows[i] for i in active]
        Z = across(orthonormal(normals), n)
        HZ = [[dot(r, z) for r in H] for z in Z]
        k = len(Z)
        d, V = er.jacobi_eig([[dot(Z[min(a, b)], HZ[max(a, b)]) for b in range(k)] for a in range(k)]) if Z else ([], [])
        gz = [dot(z, g) for z in Z]
        u = [dot(gz, [r[j] for r in V]) for j in range(k)]
        flat = [v <= 4 * n * EPS * top for v in d]
        falls = [w and abs(v) > 1e-9 * heavy for v, w in zip(u, flat)]
        ray = any(falls)
        if ray:
            along = [-v if w else 0.0 for v, w in zip(u, falls)]
        else:
            along = [0.0 if w else -v / a for v, a, w in zip(u, d, flat)]
        parts = [dot(r, along) for r in V]
        step = [dot([z[i] for z in Z], parts) for i in range(n)]
        if not ray and largest(step) <= 1e-11 * jmax(largest(x), heavy / top if top > 0 else 0):
            if not active:
                return 1, x, turn
            force = [r[0] for r in nr.lstsq(turned(normals), [[-v] for v in g])][len(fixed):]
            pulls = [i for i, v in enumerate(force) if v < -1e-9 * heavy]
            if not pulls:
                return 1, x, turn
            del active[min(pulls, key=lambda i: force[i]) if turn < 20 * (n + len(rows)) else pulls[0]]
            turn += 1
            continue
        t, hit = INF if ray else 1.0, -1
        length = math.sqrt(dot(step, step))
        for i, a in enumerate(rows):
            s = dot(a, step)
            if i in active or s <= 1e-11 * length:
                continue
            q = jmax(0.0, (ends[i] - dot(a, x)) / s)
            if q < t:
                t, hit = q, i
        if t == INF:
            return -3, None, turn
        x = [jmin(jmax(v + t * s, a), b) for v, s, a, b in zip(x, step, lo, hi)]
        if hit >= 0:
            active.append(hit)
        turn += 1
    return 0, x, turn


# ----- The calls -----
def run(name, args, n, call):
    def bad(code):
        return o.EngineError(code, name)

    def arg(k):
        return args[k] if k < len(args) else None

    def none(v):
        return v is None or (o.is_mat(v) and not o.is_char(v) and v.size == 0)

    def real(v):
        """The value, which must be an array of real numbers."""
        if o.is_fn(v):
            raise bad("fnop")
        o.refuse(name, v)
        for kind, code in ((o.is_str, "strop"), (o.is_char, "text"), (o.is_complex, "realonly")):
            if kind(v):
                raise bad(code)
        return v

    def down(v):
        return nr.col_values(o.as2d(real(v)))

    def single(v):
        d = down(v)
        if len(d) != 1:
            raise bad("scalar")
        return d[0]

    def handle(v):
        if not o.is_fn(v):
            raise bad("fnarg")

        def f(*vals):
            out = call(v, list(vals))
            o.refuse(name, out)
            if o.is_complex(out):
                raise bad("realonly")
            return out
        return f

    def is_text(v):
        return o.is_str(v) or o.is_char(v)

    def options(v):
        opts = sr.Options("optimset", v, bad)
        if "Display" in opts.got and sr.word(opts.got["Display"]) not in ("off", "none", "notify"):
            raise bad("optdisplay")
        return opts

    def report(**fields):
        return sr.one(**{k: sr.text(v) if isinstance(v, str) else np.float64(v) for k, v in fields.items()})

    def col(xs):
        return o.tidy(np.array(xs, dtype=np.float64).reshape(-1, 1))

    if name == "integral2":
        f = handle(args[0])
        a, b = single(args[1]), single(args[2])
        sides = [handle(v) if o.is_fn(v) else single(v) for v in args[3:5]]
        tol = {"AbsTol": 1e-10, "RelTol": 1e-6}
        if len(args) % 2 == 0:
            raise bad("optpairs")
        for key, v in zip(args[5::2], args[6::2]):
            key = sr.word(key)
            if key is None:
                raise bad("optpairs")
            if key == "Method":
                if sr.word(v) not in ("auto", "tiled", "iterated"):
                    raise bad("optvalue")
                continue
            if key not in tol:
                raise bad("optname")
            d = sr.numbers(v)
            if d is None or len(d) != 1 or not 0 <= d[0] < INF:
                raise bad("optvalue")
            tol[key] = d[0]

        def row(xs):
            return o.tidy(np.array([xs], dtype=np.float64))

        single_out = False

        def same(v, size, code):
            nonlocal single_out
            if code == "integral2size" and (o.is_logical(v) or (o.is_typed(v) and v.kind != "single")):
                raise bad("integralclass")
            if code == "integral2size" and o.is_typed(v):
                single_out, v = True, o.plain_typed(v)
            if is_text(v) or o.as2d(v).shape != (1, size):
                raise bad(code)
            return down(v)

        def lines(xs):
            lows, highs = ([v] * len(xs) if isinstance(v, float) else same(v(row(xs)), len(xs), "integral2side") for v in sides)
            out = []
            for x, lo, hi in zip(xs, lows, highs):
                inner = lambda ys: np.array(same(f(row([x] * len(ys)), row(ys)), len(ys), "integral2size")).reshape(-1, 1)  # noqa: E731, B023
                out.append(sr.integral(inner, lo, hi, tol["AbsTol"] / 10, tol["RelTol"] / 10, [], bad)[0])
            return np.array(out).reshape(-1, 1)
        q = np.float64(sr.integral(lines, a, b, tol["AbsTol"], tol["RelTol"], [], bad)[0])
        return [types_ref.convert(q, "single") if single_out else q]

    if name == "ode15s":
        if n < 2:
            raise bad("stiffout")
        f, ts, y0 = handle(args[0]), down(args[1]), down(args[2])
        opts = sr.Options("odeset", arg(3), bad)
        way = sign(ts[-1] - ts[0]) if ts else 0
        if len(ts) < 2 or not all(map(finite, ts)) or not all(way * (q - p) > 0 for p, q in zip(ts, ts[1:])):
            raise bad("tspan")
        if not y0:
            raise bad("y0")
        rtol = opts.get("RelTol", 1e-3, lambda x: sr.positive(x) and x >= 100 * EPS)
        atol = sr.numbers(opts.got["AbsTol"]) if "AbsTol" in opts.got else [1e-6]
        if atol is None or len(atol) not in (1, len(y0)) or not all(map(sr.positive, atol)):
            raise bad("optvalue")
        threshold = [x / rtol for x in (atol * len(y0) if len(atol) == 1 else atol)]
        span = abs(ts[-1] - ts[0])
        hmax, first = jmin(span, opts.get("MaxStep", 0.1 * span, sr.positive)), opts.get("InitialStep", 0, sr.positive)
        parts = int(opts.get("Refine", 1, lambda x: sr.count(x) and x <= 1000))

        def slope(t, y):
            v = f(np.float64(t), col(y))
            if is_text(v) or o.as2d(v).shape != (len(y0), 1):
                raise bad("odeout")
            return down(v)
        tout, yout = ode15s(slope, ts, y0, rtol, threshold, hmax, first, parts, bad)
        return [col(tout), o.tidy(np.array(yout, dtype=np.float64))]

    if name == "lsqnonneg":
        C, d = (o.as2d(real(v)) for v in args[:2])
        if C.shape[0] != d.shape[0] or (d.shape[1] != 1 and d.shape != (0, 0)):
            raise bad("lsqsizes")
        total = 0.0
        for j in range(C.shape[1]):
            s = 0.0
            for i in range(C.shape[0]):
                s += abs(float(C[i, j]))
            total = total if s <= total else s
        tol, v = 10 * EPS * total * max(C.shape), arg(2)
        if isinstance(v, Struct) and v.v.size == 1 and "TolX" in v.fields:
            one = Struct(["TolX"], np.array([[{"TolX": v.v.reshape(-1)[0]["TolX"]}]], dtype=object))
            tol = sr.Options("optimset", one, bad).get("TolX", tol, lambda t: 0 < t < INF)
        done, count = "Found the minimum.", C.shape[1]
        if not d.size:
            r = np.zeros(d.shape)
            square = o.tidy(np.zeros((d.shape[1], d.shape[1])))
            return [col([0.0] * count), square, r, np.float64(1), report(iterations=0, algorithm="active-set", message=done),
                    o.tidy(np.zeros((count, d.shape[1])))][:n]
        x, r, w, steps, flag = nonnegative(C, col_of(d), tol)
        side = np.array(r).reshape(1, -1)
        return [col(x), o.tidy(o.matmul(side, side.T)), col(r), np.float64(flag),
                report(iterations=steps, algorithm="active-set", message=done if flag else "Stopped before the tolerance was met."), col(w)][:n]

    if name in ("fsolve", "lsqcurvefit"):
        fit = name == "lsqcurvefit"
        f, x0 = handle(args[0]), down(args[1])
        if not x0 or not all(map(finite, x0)):
            raise bad("fminstart")
        size = o.as2d(args[1]).shape

        def limit(v, usual):
            d = [usual] * len(x0) if none(v) else down(v)
            if len(d) != len(x0) or any(map(math.isnan, d)):
                raise bad("lpbounds")
            return d
        lo, hi = limit(arg(4) if fit else None, -INF), limit(arg(5) if fit else None, INF)
        if any(a > b for a, b in zip(lo, hi)):
            raise bad("lpbounds")
        if fit:
            goal, _ = down(args[3]), real(args[2])
        code, shape = "fitsize" if fit else "fsolveout", o.as2d(args[3]).shape if fit else None
        shaped = lambda x, s: o.tidy(np.array(x, dtype=np.float64).reshape(s, order="F"))  # noqa: E731

        def fun(x):
            nonlocal shape
            v = f(shaped(x, size), args[2]) if fit else f(shaped(x, size))
            if is_text(v) or not o.as2d(v).size:
                raise bad(code)
            shape = shape or o.as2d(v).shape
            if o.as2d(v).shape != shape:
                raise bad(code)
            return [a - b for a, b in zip(down(v), goal)] if fit else down(v)
        opts = options(arg(6 if fit else 2))
        tolf, tolx = (opts.get(k, 1e-6, sr.positive) for k in ("TolFun", "TolX"))
        turns, most = opts.get("MaxIter", 400, sr.count), opts.get("MaxFunEvals", 1000 * len(x0), sr.count)
        x, r, J, flag, turn, calls = least(fun, x0, lo, hi, INF if fit else tolf, tolx, turns, most, bad)
        if not fit:
            floor = largest(dot(map(abs, row), map(abs, x)) for row in J)
            flag = 1 if largest(r) <= jmax(tolf, 16 * EPS * floor) else 0 if flag == 0 else -2
        message = ("Stopped at MaxIter or MaxFunEvals, before the tolerance was met." if flag == 0 else "Found a minimum within the tolerance." if fit
                   else "Found a root within the tolerance." if flag > 0 else "Stopped at a point that is not a root.")
        out = report(iterations=turn, funcCount=calls, algorithm="levenberg-marquardt", message=message)
        if fit:
            return [shaped(x, size), np.float64(dot(r, r)), shaped(r, shape), np.float64(flag), out][:n]
        return [shaped(x, size), shaped(r, shape), np.float64(flag), out, o.tidy(np.array(J, dtype=np.float64))][:n]

    quad = name == "quadprog"

    def bounded(v):
        if not all(map(finite, down(v))):
            raise bad("finite")
        return np.asarray(o.as2d(v), dtype=np.float64)
    H = bounded(args[0]).tolist() if quad else None
    if quad and (not H or len(H[0]) != len(H)):
        raise bad("quadsquare")
    head = args[1] if quad else args[0]
    c = [0.0] * len(H) if quad and none(head) else nr.col_values(bounded(head))
    if not c or (quad and len(c) != len(H)):
        raise bad("lpsizes")
    k, size = 2 if quad else 1, len(c)

    def pair(v, b):
        if none(v) and none(b):
            # MATLAB counts the rows of an empty A, and quadprog its columns too: zeros(1, 0) has one row, and b has no value.
            rows, cols = (0, 0) if v is None else o.shape(v)
            if rows or (quad and cols not in (0, size)):
                raise bad("lpsizes")
            return [], []
        if v is None or b is None:
            raise bad("lpsizes")
        rows, ends = bounded(v), nr.col_values(bounded(b))
        if not len(rows) or rows.shape[1] != size or len(ends) != len(rows):
            raise bad("lpsizes")
        return rows.tolist(), ends
    P, p = pair(arg(k), arg(k + 1))
    E, e = pair(arg(k + 2), arg(k + 3))
    if len(P) + len(E) > MOST or (quad and size > MOST):
        raise bad("lpbig")

    def limit(v, usual):
        d = [usual] * size if none(v) else down(v)
        if len(d) != size or any(math.isnan(x) or x == -usual for x in d):
            raise bad("lpbounds")
        return d
    lo, hi = limit(arg(k + 4), -INF), limit(arg(k + 5), INF)
    if quad and not none(arg(k + 6)) and len(down(arg(k + 6))) != size:
        raise bad("lpsizes")
    opts = options(arg(k + 7 if quad else k + 6))
    turns = opts.get("MaxIter", 100 * (size + len(P) + len(E)) + 1000, sr.count)
    if quad:
        H = [[(H[i][j] + H[j][i]) / 2 for j in range(size)] for i in range(size)]
        flag, x, turn = quadratic(H, c, P, p, E, e, lo, hi, turns)
        value = None if x is None else 0.5 * dot(x, [dot(r, x) for r in H]) + dot(c, x)
    else:
        flag, x, turn = simplex(c, P, p, E, e, lo, hi, turns)
        value = None if x is None else dot(c, x)
    message = {1: "Found the minimum.", 0: "Stopped at MaxIter.", -2: "No point meets all the constraints.",
               -3: "The value goes down with no end.", -6: "The problem is not convex."}[flag]
    out = report(iterations=turn, algorithm="active-set" if quad else "simplex", message=message)
    nothing = np.zeros((0, 0))
    return [nothing if x is None else col(x), nothing if x is None else np.float64(value), np.float64(flag), out][:n]
