#!/usr/bin/env python3
"""
  Alisti Control Reference

  Copyright (c) 2026, Augusto Damasceno.
  All rights reserved.

  SPDX-License-Identifier: BSD-2-Clause
"""

__author__ = "Augusto Damasceno"
__version__ = "0.1"
__copyright__ = "Copyright (c) 2026, Augusto Damasceno."
__license__ = "BSD-2-Clause"

# The functions of alisti/src/control.js, in the same order of checks. oracle.py calls run(), plot() and operate(). They take the
# steps of control.js on Python doubles, so the bits must be equal. test_control.py checks these steps against SciPy, NumPy and the
# exact value.

import functools
import math
from decimal import ROUND_HALF_UP, Decimal

import numpy as np

import eigen_ref
import numeric_ref as N
import oracle as O
import signal_ref as S
from common import SS, TF, SystemFields
from numeric_ref import cdiv, cmul, div
from oracle import EngineError
from signal_ref import circle, size, strip, times
from stats_ref import none, single, word

OUTPUTS = {"step": 2, "impulse": 2, "lsim": 2, "rlocus": 2, "margin": 4}
PLOTS = {"step", "impulse", "lsim", "bode", "nyquist", "rlocus", "margin", "freqz"}
ORDER, MOST, TURN = 50, 100000, 2 * math.pi
INF, NAN = math.inf, math.nan


class Sys:
    """num, den and ts, or a (rows), b, c (lists), d and ts. ts None: a number, which goes with any sample time."""

    def __init__(self, num=None, den=None, a=None, b=None, c=None, d=0.0, ts=0.0):
        self.num, self.den, self.a, self.b, self.c, self.d, self.ts = num, den, a, b, c, d, ts


def stop(code):
    raise EngineError(code)


def plus(x, y):
    n = max(len(x), len(y))
    at = lambda v, k: 0.0 if k < n - len(v) else v[k - n + len(v)]  # noqa: E731
    return [at(x, k) + at(y, k) for k in range(n)]


def less(x, y):
    n = max(len(x), len(y))
    at = lambda v, k: 0.0 if k < n - len(v) else v[k - n + len(v)]  # noqa: E731
    return [clean(at(x, k) - at(y, k), abs(at(x, k)) + abs(at(y, k))) for k in range(n)]


def scale(x, k):
    return [v * k for v in x]


def clean(v, total):
    return 0.0 if abs(v) <= 1e-14 * total else v


def total(xs, start=0.0):
    for v in xs:
        start = start + v
    return start


def product(X, Y):
    cols = len(Y[0]) if Y else 0
    return [[total(v * Y[k][j] for k, v in enumerate(row)) for j in range(cols)] for row in X]


def ten(k):
    p = 1.0
    for _ in range(abs(k)):
        p *= 10
    return div(1.0, p) if k < 0 else p


def _fine():
    r, out = 10.0, [1.0]
    for _ in range(5):
        r = math.sqrt(r)
    for _ in range(31):
        out.append(out[-1] * r)
    return out


FINE = _fine()


def decade(x):
    k = 0
    while k > -300 and ten(k) > x:
        k -= 1
    while k < 300 and ten(k + 1) <= x:
        k += 1
    return k


def horner(p, z):
    y = (0.0, 0.0)
    for v in p:
        t = cmul(y, z)
        y = (t[0] + v, t[1])
    return y


# ----- The two forms -----
def is_system(v):
    return O.is_struct(v) and isinstance(v.fields, SystemFields)


def to_struct(s):
    row = lambda x: O.tidy(np.array([x], dtype=np.float64))  # noqa: E731
    if s.num is not None:
        n, d = strip(s.num), strip(s.den)
        m = max(len(n), len(d))
        cell = lambda x: O.Cell(O.objects(1, 1, [row([0.0] * (m - len(x)) + list(x))]))  # noqa: E731
        rec = [cell(n), cell(d), np.float64(s.ts or 0)]
        fields = SystemFields(TF)
    else:
        n = len(s.a)
        rec = [O.tidy(np.array(s.a, dtype=np.float64).reshape(n, n)), O.tidy(np.array(s.b, dtype=np.float64).reshape(n, 1)),
               O.tidy(np.array(s.c, dtype=np.float64).reshape(1, n)), np.float64(s.d), np.float64(s.ts or 0)]
        fields = SystemFields(SS)
    return O.Struct(fields, O.objects(1, 1, [dict(zip(fields, rec, strict=True))]))


def listed(v):
    return [float(x) for x in O.as2d(v).reshape(-1)]


def read(v):
    if is_system(v):
        if v.v.size != 1:
            stop("notsystem")
        rec = v.v[0, 0]
        if v.fields == TF:
            return Sys(num=strip(listed(rec["Numerator"].v[0, 0])), den=strip(listed(rec["Denominator"].v[0, 0])), ts=float(rec["Ts"]))
        return Sys(a=[[float(x) for x in r] for r in O.as2d(rec["A"])], b=listed(rec["B"]), c=listed(rec["C"]), d=float(rec["D"]), ts=float(rec["Ts"]))
    if O.is_fn(v) or O.is_box(v) or O.is_str(v) or O.is_char(v) or O.is_complex(v) or O.numel(v) != 1:
        stop("notsystem")
    k = listed(O.to_double(v))[0]
    if not math.isfinite(k):
        stop("notsystem")
    return Sys(num=[k], den=[1.0], ts=None)


def to_state(s):
    if s.num is None:
        return s
    if len(strip(s.num)) > len(strip(s.den)):
        stop("improper")
    d = strip(s.den)
    a = [div(v, d[0]) for v in d[1:]]
    n = len(a)
    num = [div(v, d[0]) for v in [0.0] * (n + 1 - len(s.num)) + list(s.num)]
    return Sys(a=[[-a[j] if i == 0 else 1.0 if i == j + 1 else 0.0 for j in range(n)] for i in range(n)],
               b=[0.0 if i else 1.0 for i in range(n)], c=[num[j + 1] - num[0] * v for j, v in enumerate(a)], d=num[0], ts=s.ts)


# ----- Numbers with twice the digits, as a sum of two doubles -----
def fast(s, e):
    h = s + e
    return h, e - (h - s)


def halves(x):
    t = 134217729 * x
    h = t - (t - x)
    return h, x - h


def dadd(x, y):
    s = x[0] + y[0]
    v = s - x[0]
    return fast(s, (x[0] - (s - v)) + (y[0] - v) + (x[1] + y[1]))


def dmul(x, y):
    p = x[0] * y[0]
    (a, b), (c, d) = halves(x[0]), halves(y[0])
    return fast(p, (((a * c - p) + a * d) + b * c) + b * d + (x[0] * y[1] + x[1] * y[0]))


def dneg(x):
    return -x[0], -x[1]


def ddiv(x, y):
    q = div(x[0], y[0])
    return fast(q, div(dadd(x, dneg(dmul((q, 0.0), y)))[0], y[0]))


def dsum(xs, start=(0.0, 0.0)):
    for v in xs:
        start = dadd(start, v)
    return start


def characteristic(rows):
    n, h = len(rows), [[(v, 0.0) for v in r] for r in rows]
    take = lambda x, k, y: dadd(x, dneg(dmul(k, y)))  # noqa: E731
    for m in range(1, n - 1):
        p = m
        for i in range(m + 1, n):
            if abs(h[i][m - 1][0]) > abs(h[p][m - 1][0]):
                p = i
        if h[p][m - 1][0] == 0:
            continue
        if p != m:
            h[p], h[m] = h[m], h[p]
            for r in h:
                r[p], r[m] = r[m], r[p]
        for i in range(m + 1, n):
            if h[i][m - 1][0] == 0:
                continue
            y = ddiv(h[i][m - 1], h[m][m - 1])
            h[i][m - 1] = (0.0, 0.0)
            for j in range(m, n):
                h[i][j] = take(h[i][j], y, h[m][j])
            for r in h:
                r[m] = dadd(r[m], dmul(y, r[i]))
    polys = [[(1.0, 0.0)]]
    for i in range(n):
        p = polys[i] + [(0.0, 0.0)]
        for k, v in enumerate(polys[i]):
            p[k + 1] = take(p[k + 1], h[i][i], v)
        w = (1.0, 0.0)
        for j in range(i - 1, -1, -1):
            w = dmul(w, h[j + 1][j])
            f, start = dmul(w, h[j][i]), len(p) - len(polys[j])
            for k, v in enumerate(polys[j]):
                p[start + k] = take(p[start + k], f, v)
        polys.append(p)
    return polys[n]


def to_fraction(s):
    if s.num is not None:
        return s
    den, a, x, marks = characteristic(s.a), [[(v, 0.0) for v in r] for r in s.a], [(v, 0.0) for v in s.b], []
    for _ in a:
        parts = [dmul((v, 0.0), w) for v, w in zip(s.c, x)]
        m = dsum(parts)
        marks.append((0.0, 0.0) if abs(m[0]) <= 1e-15 * total(abs(v[0]) for v in parts) else m)
        x = [dsum(dmul(v, w) for v, w in zip(r, x)) for r in a]
    num = []
    for k, v in enumerate(den):
        parts, start = [dmul(den[k - 1 - j], m) for j, m in enumerate(marks[:k])], dmul((s.d, 0.0), v)
        out = dsum(parts, start)[0]
        num.append(0.0 if abs(out) <= 1e-28 * total((abs(p[0]) for p in parts), abs(start[0])) else out)
    return Sys(num=strip(num), den=[v[0] for v in den], ts=s.ts)


def as_pairs(v):
    z = O.as2d(v).reshape(-1)
    return [(float(x.real), float(x.imag)) for x in z]


def roots(p):
    x = strip(p)
    if len(x) < 2:
        return []
    try:
        return as_pairs(eigen_ref.roots(np.array([x], dtype=np.float64)))
    except eigen_ref.EigenError as e:
        raise EngineError(e.code) from None


def poles(s):
    if s.num is not None:
        return roots(s.den)
    if not s.a:
        return []
    try:
        return as_pairs(eigen_ref.eig(np.array(s.a, dtype=np.float64), 1)[0])
    except eigen_ref.EigenError as e:
        raise EngineError(e.code) from None


def zeros(s):
    return roots(to_fraction(s).num)


# ----- Connections -----
def sample(x, y):
    if x.ts is not None and y.ts is not None and x.ts != y.ts:
        stop("sampletime")
    return y.ts if x.ts is None else x.ts


def both(f):
    def g(x, y, *more):
        ts = sample(x, y)
        state = x.num is None or y.num is None
        if state:
            x, y = to_state(x), to_state(y)
        out = f(x, y, state, *more)
        order = len(out.a) if out.num is None else max(len(strip(out.num)), len(strip(out.den))) - 1
        if order > ORDER:
            stop("systemorder")
        out.ts = ts
        return out
    return g


def join(p, q, r, s):
    return [list(a) + list(b) for a, b in zip(p, q)] + [list(a) + list(b) for a, b in zip(r, s)]


def nil(r, c):
    return [[0.0] * c for _ in range(r)]


def outer(b, c, k=1.0):
    return [[x * y * k for y in c] for x in b]


@both
def add(x, y, state):
    if state:
        return Sys(a=join(x.a, nil(len(x.a), len(y.a)), nil(len(y.a), len(x.a)), y.a), b=x.b + y.b, c=x.c + y.c, d=x.d + y.d)
    return Sys(num=plus(times(x.num, y.den), times(y.num, x.den)), den=times(x.den, y.den))


@both
def chain(x, y, state):
    if state:
        return Sys(a=join(x.a, outer(x.b, y.c), nil(len(y.a), len(x.a)), y.a), b=[v * y.d for v in x.b] + y.b,
                   c=x.c + [v * x.d for v in y.c], d=x.d * y.d)
    return Sys(num=times(x.num, y.num), den=times(x.den, y.den))


@both
def loop(x, y, state, sign):
    if not state:
        den = plus(times(x.den, y.den), scale(times(x.num, y.num), -sign))
        if all(v == 0 for v in den):
            stop("algebraic")
        return Sys(num=times(x.num, y.den), den=den)
    e = div(1.0, 1 - sign * x.d * y.d)
    if not math.isfinite(e):
        stop("algebraic")
    more = lambda P, Q: [[v + w for v, w in zip(r, q)] for r, q in zip(P, Q)]  # noqa: E731
    return Sys(a=join(more(x.a, outer(x.b, x.c, sign * y.d * e)), outer(x.b, y.c, sign * e), outer(y.b, x.c, e),
                      more(y.a, outer(y.b, y.c, sign * e * x.d))),
               b=[v * e for v in x.b] + [v * (e * x.d) for v in y.b], c=[v * e for v in x.c] + [v * (sign * e * x.d) for v in y.c], d=e * x.d)


def negative(s):
    if s.num is not None:
        return Sys(num=scale(s.num, -1.0), den=s.den, ts=s.ts)
    return Sys(a=s.a, b=s.b, c=scale(s.c, -1.0), d=-s.d, ts=s.ts)


def inverse(s):
    if s.num is not None:
        if all(v == 0 for v in s.num):
            stop("zerosystem")
        return Sys(num=s.den, den=s.num, ts=s.ts)
    if s.d == 0:
        stop("noinverse")
    return Sys(a=[[v - div(s.b[i] * s.c[j], s.d) for j, v in enumerate(r)] for i, r in enumerate(s.a)], b=[div(v, s.d) for v in s.b],
               c=[div(-v, s.d) for v in s.c], d=div(1.0, s.d), ts=s.ts)


def nothing(s):
    """A sum, a product or a power with nothing in the numerator is 0 over 1, as MATLAB R2026b shows."""
    return Sys(num=[0.0], den=[1.0], ts=s.ts) if s.num is not None and all(v == 0 for v in s.num) else s


def operate(op, left, right=None):
    if op == "^":
        base = read(left)
        if (O.is_mat(right) or O.is_fn(right) or O.is_box(right) or not float(right).is_integer() or abs(right) > ORDER or base.ts is None):
            stop("systempower")
        out = Sys(a=[], b=[], c=[], d=1.0, ts=base.ts) if base.num is None else Sys(num=[1.0], den=[1.0], ts=base.ts)
        one = inverse(base) if right < 0 else base
        for _ in range(abs(int(right))):
            out = chain(out, one)
        return to_struct(nothing(out))
    x = read(left)
    if op == "neg":
        return to_struct(negative(x))
    if op == "pos":
        return left
    y = read(right)
    if op == "+":
        return to_struct(nothing(add(x, y)))
    if op == "-":
        return to_struct(nothing(add(x, negative(y))))
    if op == "*":
        return to_struct(nothing(chain(x, y)))
    if op == "/":
        return to_struct(nothing(chain(x, inverse(y))))
    if op == "\\":
        return to_struct(nothing(chain(inverse(x), y)))
    return stop("systemop")


# ----- Time -----
def exponential(X):
    n, norm = len(X), 0.0
    for j in range(n):
        norm = N.jmax(norm, total(abs(r[j]) for r in X))
    halves = 0
    while norm > 0.5 and halves < 1100:
        norm /= 2
        halves += 1
    f = 1.0
    for _ in range(halves):
        f /= 2
    Y = [[v * f for v in r] for r in X]
    E = [[1.0 if i == j else 0.0 for j in range(n)] for i in range(n)]
    for k in range(18, 0, -1):
        E = [[v / k + (1.0 if i == j else 0.0) for j, v in enumerate(r)] for i, r in enumerate(product(Y, E))]
    for _ in range(halves):
        E = product(E, E)
    return E


def advance(s, dt):
    n = len(s.a)
    X = [[v * dt for v in s.a[i]] + [s.b[i] * dt, 0.0] for i in range(n)] + [[0.0] * (n + 1) + [1.0], [0.0] * (n + 2)]
    E = exponential(X)
    return [r[:n] for r in E[:n]], [r[n] for r in E[:n]], [r[n + 1] for r in E[:n]]


def simulate(s, dt, n, x, u, smooth):
    ad, hold, ramp = (s.a, s.b, [0.0] * len(s.b)) if s.ts else advance(s, dt)
    y = []
    for k in range(n):
        y.append(total((v * w for v, w in zip(s.c, x)), s.d * u(k)))
        if k == n - 1:
            break
        p, q = u(k), u(k + 1) - u(k) if smooth and not s.ts else 0.0
        x = [total(v * w for v, w in zip(r, x)) + hold[i] * p + ramp[i] * q for i, r in enumerate(ad)]
    return y


def settle(s):
    found = poles(s)
    if s.ts:
        most = 10
        for p in found:
            r, n, left = size(p), 0, 1.0
            while n < 1000 and 1e-3 < left < 1e3:
                left *= r
                n += 1
            most = max(most, 100 if abs(r - 1) < 1e-9 else n)
        return min(most, 1000)
    longest, grows = 0.0, INF
    for p in found:
        w = size(p)
        if w < 1e-12:
            continue
        if abs(p[0]) < 1e-9 * w:
            longest = max(longest, 10 * TURN / w)
        elif p[0] < 0:
            longest = max(longest, 7 / -p[0])
        else:
            grows = min(grows, 5 / p[0])
    t = grows if grows < INF else longest or (10.0 if found else 1.0)
    k = ten(decade(t))
    return next(v for v in (1, 1.5, 2, 3, 4, 5, 6, 8, 10) if v * k >= t * 0.999) * k


def samples(s, end):
    if s.ts:
        n = math.floor(div(end, s.ts) + 1e-9) + 1
        if n > MOST:
            stop("big")
        return [k * s.ts for k in range(n)]
    fast = 0.0
    for p in poles(s):
        fast = max(fast, size(p))
    n = min(5000, max(200, math.ceil(min(end * fast * 20 / TURN, 1e9))))
    return [k * end / n for k in range(n + 1)]


def response(s, t, impulse):
    dt = t[-1] / (len(t) - 1) if len(t) > 1 else 1.0
    zero = [0.0] * len(s.b)
    if not impulse:
        return simulate(s, dt, len(t), zero, lambda k: 1.0, False)
    if s.ts:
        return simulate(s, dt, len(t), zero, lambda k: 0.0 if k else div(1.0, s.ts), False)
    return simulate(s, dt, len(t), s.b, lambda k: 0.0, False)


# ----- Frequency -----
def point_value(s, z):
    """evalfr(sys, z) where the plain value has a part that is not a number, as MATLAB R2026b gives it
    (matlab_values.json), as control.js pointValue. A NaN in z: NaN. An infinite z: the limit, by the degrees. A pole:
    Inf. A real z goes through real arithmetic. The imaginary part of each of these is 0."""
    if math.isnan(z[0]) or math.isnan(z[1]):
        return (NAN, 0.0)
    far = math.isinf(z[0]) or math.isinf(z[1])
    if s.num is None:
        h = value_at(s, z)
        return h if far or (math.isfinite(h[0]) and math.isfinite(h[1])) else (INF, 0.0)
    if far:
        lead = lambda p: p[next((i for i, t in enumerate(p) if t != 0), len(p)):]  # noqa: E731
        n, d = lead(list(s.num)), lead(list(s.den))
        if not n or len(n) < len(d):
            return (0.0, 0.0)
        return (INF, 0.0) if len(n) > len(d) else (float(div(n[0], d[0])), 0.0)
    den = horner(s.den, z)
    if den[0] == 0 and den[1] == 0:
        return (INF, 0.0)
    if z[1] != 0:
        return value_at(s, z)
    with np.errstate(all="ignore"):
        real = lambda p: functools.reduce(lambda y, t: y * np.float64(z[0]) + np.float64(t), p, np.float64(0.0))  # noqa: E731
        h = float(real(s.num) / real(s.den))
    return (INF if h == -INF else h, 0.0)


def value_at(s, z):
    if s.num is not None:
        return cdiv(horner(s.num, z), horner(s.den, z))
    if not s.a:
        return (s.d, 0.0)
    rows = [[(z[0] - v if i == j else -v, z[1] if i == j else 0.0) for j, v in enumerate(r)] for i, r in enumerate(s.a)]
    x = N.clu_solve(N.clu(rows), [[(v, 0.0)] for v in s.b])
    re, im = s.d, 0.0
    for v, w in zip(s.c, x):
        re, im = re + v * w[0][0], im + v * w[0][1]
    return (re, im)


def at(s, w):
    return value_at(s, circle(w * s.ts) if s.ts else (0.0, w))


def corners(s):
    out = []
    for p in poles(s) + zeros(s):
        if not s.ts:
            out.append(size(p))
        else:
            d = size((p[0] + 1, p[1]))
            out.append(0.0 if d == 0 else min(2 * size((p[0] - 1, p[1])) / d, math.pi) / s.ts)
    return [w for w in out if 1e-12 < w < 1e15]


def frequencies(systems):
    ws = [w for s in systems for w in corners(s)]
    top = min(math.pi / s.ts if s.ts else INF for s in systems)
    low = min(ws) if ws else top / 10 if top < INF else 1.0
    high = max(ws) if ws else 1.0
    start = decade(low) - 1
    end = decade(top) + 1 if top < INF else decade(high) + 2
    out = [ten(k) * f for k in range(start, min(end, start + 24)) for f in FINE]
    out.append(ten(min(end, start + 24)))
    out += [w * f for w in ws for f in (0.9, 0.95, 0.98, 0.99, 1, 1.01, 1.02, 1.05, 1.1)]
    kept = [w for w in out if w < top]
    if top < INF:
        kept.append(top)
    kept.sort()
    return [w for k, w in enumerate(kept) if not k or w > kept[k - 1]]


def degrees(g):
    return math.atan2(g[1], g[0]) * 180 / math.pi


def decibels(v):
    return 20 * float(np.log10(np.float64(v)))


def curves(s, w):
    points = [(v, at(s, v)) for v in w]
    points = [(v, g) for v, g in points if math.isfinite(g[0]) and math.isfinite(g[1]) and (g[0] != 0 or g[1] != 0)]
    if not points:
        return [], [], []
    f = to_fraction(s)
    z = circle(points[0][0] * s.ts) if s.ts else (0.0, points[0][0])
    turn = lambda found: total(degrees((z[0] - p[0], z[1] - p[1])) for p in found)  # noqa: E731
    last = (180 if div(strip(f.num)[0], strip(f.den)[0]) < 0 else 0) + turn(zeros(s)) - turn(poles(s))
    angle = []
    for _, g in points:
        a = degrees(g)
        last = a + 360 * math.ceil((last - a) / 360 - 0.5)
        angle.append(last)
    return [p[0] for p in points], [decibels(size(p[1])) for p in points], angle


# ----- margin -----
def on_axis(p):
    re, im = [0.0] * len(p), [0.0] * len(p)
    for k, v in enumerate(p):
        e = len(p) - 1 - k
        (im if e % 2 else re)[k] = v if e % 4 < 2 else -v
    return re, im


def crossings(p, odd):
    q = strip([v for k, v in enumerate(p) if (len(p) - 1 - k) % 2 == (1 if odd else 0)])
    slope = [v * (len(q) - 1 - k) for k, v in enumerate(q[:-1])]

    def value(found, x):
        y = 0.0
        for v in found:
            y = y * x + v
        return y

    out = []
    for x, y in roots(q):
        if not (x > 0 and abs(y) <= 1e-7 * x):
            continue
        for _ in range(3):
            step = div(value(q, x), value(slope, x))
            if math.isfinite(step) and abs(step) < x / 1000:
                x -= step
        out.append(math.sqrt(x))
    return out


def unroll(p, n):
    out = [0.0]
    for k, v in enumerate(p):
        e, term = len(p) - 1 - k, [v]
        for _ in range(e):
            term = times(term, [1.0, 1.0])
        for _ in range(n - e):
            term = times(term, [-1.0, 1.0])
        out = plus(out, term)
    return out


def margins(s):
    f = to_fraction(s)
    num, den = strip(f.num), strip(f.den)
    far = cdiv(horner(num, (-1.0, 0.0)), horner(den, (-1.0, 0.0)))[0] if s.ts else 0.0
    back = lambda v: 2 * math.atan(v) / s.ts if s.ts else v  # noqa: E731
    if s.ts:
        n = max(len(num), len(den)) - 1
        num, den = unroll(num, n), unroll(den, n)
    g = lambda v: cdiv(horner(num, (0.0, v)), horner(den, (0.0, v)))  # noqa: E731
    (nr, ni), (dr, di) = on_axis(num), on_axis(den)
    best = [INF, NAN]

    def see(value, w):
        if not value < 0 or value == -INF:
            return
        m = div(-1.0, value)
        if N.jmax(m, div(1.0, m)) < N.jmax(best[0], div(1.0, best[0])):
            best[:] = [m, w]

    see(cdiv((num[-1], 0.0), (den[-1], 0.0))[0], 0.0)
    for v in crossings(less(times(ni, dr), times(nr, di)), True):
        see(g(v)[0], back(v))
    see(far, math.pi / s.ts if s.ts else INF)
    angle, wp = INF, NAN
    square = lambda x, y: plus(times(x, x), times(y, y))  # noqa: E731
    for v in crossings(less(square(nr, ni), square(dr, di)), False):
        a = degrees(g(v))
        m = a - 180 if a > 0 else a + 180
        if abs(m) < abs(angle):
            angle, wp = m, back(v)
    return [best[0], angle, best[1], wp]


# ----- rlocus -----
def locus(s, gains):
    f = to_fraction(s)
    num, den = strip(f.num), strip(f.den)
    if len(num) > len(den):
        stop("improper")
    n = len(den) - 1
    if n < 1:
        stop("nopoles")
    if gains is None:
        far = 0.0
        for p in poles(s) + zeros(s):
            far = max(far, size(p))
        far = far or 1.0

        def amount(p):
            y = 0.0
            for v in p:
                y = y * far + abs(v)
            return y

        middle = div(amount(den), amount(num))
        if not math.isfinite(middle):
            stop("zerosystem")
        gains = [0.0] + [middle * ten(k) * v for k in range(-4, 3) for v in FINE]
        slope = lambda p: [v * (len(p) - 1 - k) for k, v in enumerate(p[:-1])] if len(p) > 1 else [0.0]  # noqa: E731
        for x, y in roots(plus(times(slope(den), num), scale(times(den, slope(num)), -1.0))):
            k = div(-horner(den, (x, 0.0))[0], horner(num, (x, 0.0))[0])
            if abs(y) <= 1e-9 * abs(x) and 0 < k < middle * 1000:
                gains.append(k)
        gains.sort()
        gains = [v for k, v in enumerate(gains) if not k or v > gains[k - 1]]
    branches = [[] for _ in range(n)]
    for m, k in enumerate(gains):
        left = roots(plus(den, scale(num, k)))
        left += [(INF, 0.0)] * (n - len(left))
        for b in branches:
            best = 0
            if m:
                away = lambda p: size((p[0] - b[m - 1][0], p[1] - b[m - 1][1]))  # noqa: B023, E731
                for i, p in enumerate(left):
                    if away(p) < away(left[best]):
                        best = i
            b.append(left.pop(best))
    return gains, branches


# ----- c2d -----
def discrete(s, ts, way):
    if way == "tustin" and s.num is not None:
        num, den = strip(s.num), strip(s.den)
        n = max(len(num), len(den)) - 1

        def swap(p):
            out = [0.0]
            for k, v in enumerate(p):
                e, term = len(p) - 1 - k, [v]
                for _ in range(e):
                    term = scale(times(term, [1.0, -1.0]), 2 / ts)
                for _ in range(n - e):
                    term = times(term, [1.0, 1.0])
                out = plus(out, term)
            return out

        num, den = swap(num), swap(den)
        if den[0] == 0:
            stop("tustinpole")
        return Sys(num=[div(v, den[0]) for v in num], den=[div(v, den[0]) for v in den], ts=ts)
    x = to_state(s)
    if way == "tustin":
        n = len(x.a)
        lu = N.clu([[((1.0 if i == j else 0.0) - x.a[i][j] * ts / 2, 0.0) for j in range(n)] for i in range(n)]) if n else None
        if n and any(r[i][0] == 0 for i, r in enumerate(lu[0])):
            stop("tustinpole")
        solve = lambda B: [[v[0] for v in r] for r in N.clu_solve(lu, [[(v, 0.0) for v in r] for r in B])] if n else []  # noqa: E731
        ad = solve([[(1.0 if i == j else 0.0) + x.a[i][j] * ts / 2 for j in range(n)] for i in range(n)])
        full = solve([[1.0 if i == j else 0.0 for j in range(n)] for i in range(n)])
        b = [r[0] for r in solve([[v * ts] for v in x.b])]
        out = Sys(a=ad, b=b, c=[total(v * full[i][j] for i, v in enumerate(x.c)) for j in range(n)],
                  d=x.d + total(v * b[i] / 2 for i, v in enumerate(x.c)), ts=ts)
    else:
        ad, hold, _ = advance(x, ts)
        out = Sys(a=ad, b=hold, c=x.c, d=x.d, ts=ts)
    return out if s.num is None else to_fraction(out)


# ----- The calls -----
def numbers(v):
    for test, code in ((O.is_fn, "fnop"), (O.is_cell, "cellop"), (O.is_struct, "structop"), (O.is_str, "strop"),
                       (O.is_char, "text"), (O.is_complex, "realonly")):
        if test(v):
            stop(code)
    x = O.as2d(O.to_double(v))
    if not np.isfinite(x).all():
        stop("finite")
    return x


def vector(v):
    x = numbers(v)
    if 1 not in x.shape:
        stop("vector")
    return [float(t) for t in x.reshape(-1)]


def one_number(v):
    x = numbers(v)
    return float(x[0, 0]) if x.size == 1 else NAN


def absent(args, k):
    return len(args) <= k or none(args[k])


def column(x):
    return O.tidy(np.array(x, dtype=np.float64).reshape(-1, 1))


def complexes(x, rows, cols):
    z = np.empty(len(x), dtype=np.complex128)
    z.real, z.imag = [p[0] for p in x], [p[1] for p in x]
    return O.narrow(z.reshape(rows, cols))


def clock(v, ts):
    t = vector(v)
    dt = t[-1] / (len(t) - 1) if len(t) > 1 else ts
    if not t or t[0] != 0 or (len(t) > 1 and not dt > 0) or not all(abs(x - k * dt) <= 1e-6 * dt for k, x in enumerate(t)):
        stop("timegrid")
    if ts and len(t) > 1 and abs(dt - ts) > 1e-6 * ts:
        stop("timestep")
    return t


def split(args):
    count = sum(k == 0 or is_system(v) for k, v in enumerate(args))
    rest = args[count:]
    if any(not is_system(v) for v in args[1:count]) or len(rest) > 1:
        stop("responseargs")
    return args[:count], rest


def timed(name, args):
    systems, rest = split(args)
    found = [to_state(read(v)) for v in systems]
    end = one_number(rest[0]) if rest and numbers(rest[0]).size == 1 else None
    if end is not None and not end > 0:
        stop("timegrid")
    own = max(settle(s) * s.ts if s.ts else settle(s) for s in found) if not rest else end
    out = []
    for s in found:
        t = clock(rest[0], s.ts) if rest and end is None else samples(s, own)
        if len(t) > MOST:
            stop("big")
        out.append((t, response(s, t, name == "impulse"), s.ts))
    return out


def driven(args):
    if not is_system(args[0]):
        stop("notsystem")
    raw = read(args[0])
    s, u = to_state(raw), vector(args[1])
    if absent(args, 2) and not s.ts:
        stop("timegrid")
    t = [k * s.ts for k in range(len(u))] if absent(args, 2) else clock(args[2], s.ts)
    if not u or len(u) != len(t):
        stop("inputsize")
    x0 = [0.0] * len(s.b) if absent(args, 3) else vector(args[3])
    if not absent(args, 3) and (raw.num is not None or len(x0) != len(s.b)):
        stop("startstate")
    # With no method, MATLAB's rule, found by typing inputs in MATLAB R2026b (matlab_values.json): hold each sample
    # when the largest jump between two samples is more than 75% of the range of the input, lines otherwise.
    with np.errstate(all="ignore"):
        jump = float(np.max(np.abs(np.diff(u)))) if len(u) > 1 else 0.0
        steps = jump > 0.75 * float(np.max(u) - np.min(u))
    way = (word(args[4]) or "").lower() if len(args) > 4 else "zoh" if steps else "foh"
    if way not in ("zoh", "foh"):
        stop("holdway")
    dt = t[-1] / (len(t) - 1) if len(t) > 1 else 1.0
    return t, simulate(s, dt, len(t), x0, lambda k: u[k], way == "foh"), s.ts, u


def one(v):
    if not is_system(v):
        stop("notsystem")
    return read(v)


def run(name, args, n):
    if name == "tf":
        w = word(args[0])
        if w is not None:
            if w == "s" and len(args) == 1:
                return [to_struct(Sys(num=[1.0, 0.0], den=[1.0]))]
            ts = one_number(args[1]) if w == "z" and len(args) == 2 else NAN
            if not ts > 0:
                stop("tfargs")
            return [to_struct(Sys(num=[1.0, 0.0], den=[1.0], ts=ts))]
        if len(args) == 1:
            return [to_struct(to_fraction(read(args[0])))]
        num, den = vector(args[0]), vector(args[1])
        # The two polynomials are rows, as MATLAB asks.
        if any(O.as2d(v).size > 1 and O.as2d(v).shape[0] != 1 for v in args[:2]):
            stop("rowvec")
        ts = one_number(args[2]) if len(args) > 2 else 0.0
        if not ts >= 0:
            stop("sampletime")
        if not num or not den:
            stop("novalues")
        if all(v == 0 for v in den):
            stop("zeroden")
        if max(len(strip(num)), len(strip(den))) - 1 > ORDER:
            stop("systemorder")
        return [to_struct(Sys(num=num, den=den, ts=ts))]
    if name == "ss":
        if len(args) == 1:
            return [to_struct(to_state(read(args[0])))]
        if len(args) < 4:
            stop("ssargs")
        a, b, c, d = (numbers(v) for v in args[:4])
        m = a.shape[0]
        ts = one_number(args[4]) if len(args) > 4 else 0.0
        if not ts >= 0:
            stop("sampletime")
        if a.shape[1] != m or b.shape != (m, 1) or c.shape != (1, m) or d.size != 1:
            stop("sssizes")
        if m > ORDER:
            stop("systemorder")
        return [to_struct(Sys(a=[[float(x) for x in r] for r in a], b=listed(b), c=listed(c), d=float(d[0, 0]), ts=ts))]
    if name in ("series", "parallel", "feedback"):
        if not is_system(args[0]) and not is_system(args[1]):
            stop("notsystem")
        x, y = read(args[0]), read(args[1])
        if name == "series":
            return [to_struct(nothing(chain(y, x)))]
        if name == "parallel":
            return [to_struct(nothing(add(x, y)))]
        sign = one_number(args[2]) if len(args) > 2 else -1.0
        if sign not in (1, -1):
            stop("loopsign")
        return [to_struct(loop(x, y, sign))]
    if name in ("pole", "zero"):
        x = (poles if name == "pole" else zeros)(one(args[0]))
        return [complexes(x, len(x), 1) if x else np.zeros((0, 1))]
    if name == "dcgain":
        s = one(args[0])
        f = to_fraction(s)
        num, den = f.num, f.den
        if s.ts:
            def lower(p):
                out, t = [], 0.0
                for v in p[:-1]:
                    t = t + v
                    out.append(t)
                return out
            while len(num) > 1 and len(den) > 1 and total(num) == 0 and total(den) == 0:
                num, den = lower(num), lower(den)
            return [np.float64(div(total(num), total(den)))]
        while len(num) > 1 and len(den) > 1 and num[-1] == 0 and den[-1] == 0:
            num, den = num[:-1], den[:-1]
        return [np.float64(div(num[-1], den[-1]))]
    if name == "evalfr":
        s, v = one(args[0]), args[1]
        if O.is_fn(v) or O.is_box(v) or O.is_str(v) or O.is_char(v) or O.numel(v) != 1:
            stop("onepoint")
        z = O.as2d(O.to_double(v))[0, 0]
        return [complexes([point_value(s, (float(z.real), float(z.imag)))], 1, 1)]
    if name == "c2d":
        s, ts = one(args[0]), one_number(args[1])
        way = (word(args[2]) or "").lower() if len(args) > 2 and not ((O.is_mat(args[2]) or O.is_cell(args[2])) and not O.numel(args[2])) else "zoh"
        if s.ts:
            stop("alreadydiscrete")
        if not ts > 0:
            stop("sampletime")
        if way not in ("zoh", "tustin"):
            stop("c2dway")
        return [to_struct(discrete(s, ts, way))]
    if name in ("step", "impulse"):
        one(args[0])
        found = timed(name, args)
        if len(found) > 1:
            stop("responseargs")
        return [column(found[0][1]), column(found[0][0])]
    if name == "lsim":
        t, y, _, _ = driven(args)
        return [column(y), column(t)]
    if name == "rlocus":
        gains, branches = locus(one(args[0]), vector(args[1]) if len(args) > 1 and O.numel(args[1]) else None)
        return [complexes([p for b in branches for p in b], len(branches), len(gains)), O.tidy(np.array([gains], dtype=np.float64).reshape(1, -1))]
    if name == "margin":
        return [np.float64(v) for v in margins(one(args[0]))]
    return stop("plotonly")


# ----- The plots -----
def line(x, y, spec=""):
    return {"x": np.array(x, dtype=np.float64), "y": np.array(y, dtype=np.float64), "spec": O.line_spec(spec)}


def held(t, y, ts):
    if not ts:
        return t, y
    return [v for k, w in enumerate(t) for v in ([w, w] if k else [w])], [v for k, w in enumerate(y) for v in ([w, w] if k < len(y) - 1 else [w])]


def pair(kind, top, low):
    (ts, tf), (ls, lf) = top, low
    return "#parts", [("figure", {"subplot": [2, 1, 1], "chart": "new"}), ("draw", {"kind": kind, "series": ts, "figure": {**tf, "grid": True}}),
                     ("figure", {"subplot": [2, 1, 2], "chart": "same"}), ("draw", {"kind": kind, "series": ls, "figure": {**lf, "grid": True}}),
                     ("figure", {"subplot": [2, 1, 1], "chart": "same"})]


def near(v):
    """String(Number(v.toPrecision(3))) of JavaScript, with Inf for Infinity."""
    if math.isnan(v) or math.isinf(v):
        return "NaN" if math.isnan(v) else "Inf" if v > 0 else "-Infinity"
    if v == 0:
        return "0"
    d = Decimal(v)
    x = float(d.quantize(Decimal(1).scaleb(d.adjusted() - 2), rounding=ROUND_HALF_UP))
    if 1e-6 <= abs(x) < 1e21:
        return format(Decimal(repr(x)).normalize(), "f")
    m, e = f"{Decimal(repr(x)).normalize():e}".split("e")
    return f"{m}e{int(e):+d}"


TITLES = {"step": "Step Response", "impulse": "Impulse Response", "lsim": "Linear Simulation Results"}


def plot(name, args):
    """What a call alone on a line draws: (kind, what), as oracle.run."""
    if name == "freqz":
        h, w = S.run("freqz", args, 2)
        h, w = O.as2d(h).reshape(-1), listed(w)
        rate = len(args) > 3 and not (O.is_char(args[-1]) or O.is_str(args[-1]))
        db, angle, last = [], [], 0.0
        for z in h:
            g = (float(z.real), float(z.imag))
            a, d = degrees(g), decibels(size(g))
            if math.isfinite(a):
                last = a + 360 * math.floor((last - a) / 360 + 0.5)
            angle.append(last if math.isfinite(a) else NAN)
            db.append(d if math.isfinite(d) else NAN)
        x = w if rate else [v / math.pi for v in w]
        label = "Frequency (Hz)" if rate else "Normalized Frequency (x pi rad/sample)"
        return pair("plot", ([line(x, db)], {"ylabel": "Magnitude (dB)"}), ([line(x, angle)], {"xlabel": label, "ylabel": "Phase (degrees)"}))
    if not is_system(args[0]):
        stop("notsystem")
    if name in ("step", "impulse"):
        found = timed(name, args)
        if len(found) > 9:
            stop("lines9")
        return "draw", {"kind": "plot", "series": [line(*held(*r)) for r in found],
                        "figure": {"title": TITLES[name], "xlabel": "Time (seconds)", "ylabel": "Amplitude"}}
    if name == "lsim":
        t, y, ts, u = driven(args)
        return "draw", {"kind": "plot", "series": [line(*held(t, y, ts)), line(*held(t, u, ts), "--")],
                        "figure": {"title": TITLES[name], "xlabel": "Time (seconds)", "ylabel": "Amplitude", "legend": ["output", "input"]}}
    if name == "rlocus":
        s = read(args[0])
        _, branches = locus(s, vector(args[1]) if len(args) > 1 and O.numel(args[1]) else None)
        p, z = poles(s), zeros(s)
        far = 0.0
        for v in p + z:
            far = max(far, size(v))
        far, path = 4 * (far or 1.0), []
        for k, b in enumerate(branches):
            path += [(NAN, NAN)] * (k > 0) + [v if size(v) <= far else (NAN, NAN) for v in b]
        series = [line([v[0] for v in path], [v[1] for v in path]), line([v[0] for v in p], [v[1] for v in p], "x")]
        if z:
            series.append(line([v[0] for v in z], [v[1] for v in z], "o"))
        return "draw", {"kind": "plot", "series": series, "figure": {"title": "Root Locus", "xlabel": "Real Axis", "ylabel": "Imaginary Axis"}}
    if name == "margin":
        s = read(args[0])
        gm, pm, wg, wp = margins(s)
        w, db, angle = curves(s, frequencies([s]))
        title = f"Gm = {near(decibels(gm))} dB (at {near(wg)} rad/s), Pm = {near(pm)} deg (at {near(wp)} rad/s)"
        base = -180.0
        if math.isfinite(wp):
            a = next((a for v, a in zip(w, angle) if v >= wp), angle[-1])
            base = -180 + 360 * math.floor((a - pm + 180) / 360 + 0.5)
        top, low = [line(w, db)], [line(w, angle)]
        if math.isfinite(wg) and wg > 0:
            top.append(line([wg, wg], [0, -decibels(gm)], "o-"))
        if math.isfinite(wp):
            low.append(line([wp, wp], [base, base + pm], "o-"))
        return pair("semilogx", (top, {"title": title, "ylabel": "Magnitude (dB)", "legend": ["system", "gain margin"][:len(top)]}),
                    (low, {"xlabel": "Frequency (rad/s)", "ylabel": "Phase (deg)", "legend": ["system", "phase margin"][:len(low)]}))
    systems, rest = split(args)
    found = [read(v) for v in systems]
    if len(found) > (9 if name == "bode" else 8):
        stop("lines9")
    w = vector(rest[0]) if rest else frequencies(found)
    if not w or not all(v > 0 and (not k or v > w[k - 1]) for k, v in enumerate(w)):
        stop("freqlist")
    if any(s.ts and w[-1] * s.ts > 1e6 for s in found):
        stop("freqrange")
    if name == "bode":
        every = [curves(s, [v for v in w if v <= math.pi / s.ts * (1 + 1e-12)] if s.ts else w) for s in found]
        return pair("semilogx", ([line(c[0], c[1]) for c in every], {"title": "Bode Diagram", "ylabel": "Magnitude (dB)"}),
                    ([line(c[0], c[2]) for c in every], {"xlabel": "Frequency (rad/s)", "ylabel": "Phase (deg)"}))
    series = []
    for s in found:
        opened = any(abs(size(p) - 1 if s.ts else p[0]) <= 1e-9 * (1 if s.ts else max(size(p), 1e-300)) or (size(p) == 0 and not s.ts) for p in poles(s))
        shown = [at(s, v) for v in (w if rest or opened else [0.0, *w])]
        shown = [g if math.isfinite(g[0]) and math.isfinite(g[1]) and (not opened or size(g) <= 10) else (NAN, NAN) for g in shown]
        way = shown + [(NAN, NAN)] + [(g[0], -g[1]) for g in reversed(shown)]
        series.append(line([g[0] for g in way], [g[1] for g in way]))
    return "draw", {"kind": "plot", "series": series + [line([-1], [0], "+")],
                    "figure": {"title": "Nyquist Diagram", "xlabel": "Real Axis", "ylabel": "Imaginary Axis"}}
