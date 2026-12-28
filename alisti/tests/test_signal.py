#!/usr/bin/env python3
"""
  Alisti Signals Tests

  Copyright (c) 2026, Augusto Damasceno.
  All rights reserved.

  SPDX-License-Identifier: BSD-2-Clause
"""

__author__ = "Augusto Damasceno"
__version__ = "0.1"
__copyright__ = "Copyright (c) 2026, Augusto Damasceno."
__license__ = "BSD-2-Clause"

# Checks alisti/src/signal.js from signal.json.
#
# 1. Every line gives what the reference gives (signal_ref.py), bit for bit, or the same error.
# 2. The values of these lines against NumPy and SciPy: fft2, correlate, hanning, hamming, detrend, residue, butter, freqz and
#    filtfilt, within a small part of the largest value.
# 3. The filters of butter and the windows against the exact value, from mpmath with 300 bits.

import math
import unittest

import mpmath as mp
import numpy as np
from scipy import signal as scipy_signal

import oracle
from common import load, report, value
from test_engine import check, expected

CASES = load("signal")
EPS = 2.0 ** -52
mp.mp.prec = 300


def flat(v):
    return np.atleast_1d(np.asarray(v)).reshape(-1)


def off(got, want):
    """The largest difference, as a part of the largest value."""
    got, want = flat(got), flat(want)
    if got.shape != want.shape:
        return math.inf
    top = np.max(np.abs(want), initial=0)
    return float(np.max(np.abs(got - want), initial=0) / (top or 1))


def runs():
    """The tree, the values before it and the outputs in the reference of each call that gives values."""
    for c in CASES:
        if c["fn"] != "session":
            continue
        names = {}
        for text, js in zip(c["in"], c["out"], strict=True):
            node = oracle.tree(oracle.command(text))
            before = dict(names)
            want = expected(node, names)
            yield text, js, node, want, before


ALL = list(runs())


def calls(name):
    """(values of the call, its outputs) for each line that calls name on its own and gives no error."""
    for _, _, node, want, before in ALL:
        call = node[1] if node[0] == "quiet" else node
        n = 1
        if call[0] == "multi":
            n, call = len(call[1]), call[2]
        elif call[0] == "set":
            call = call[2]
        if want[0] != "value" or call[0] != "call" or call[1] != name or name in before:
            continue
        values = oracle.evaluate_all(call[2:], before)
        yield [oracle.to_double(v) if oracle.is_logical(v) else v for v in values], oracle.results(call, before, n)


# An end of the interval of corrcoef is tanh(z - w). Where z and w nearly cancel, few digits are left, so the distance is
# a part of 1, the scale of r, and not of the end itself. The largest one measured is 2.25 * 2^-53.
END = 2.0 ** -50


def ends(text, js, want, node):
    """Why [R, P, L, U] = corrcoef(X) is wrong, or None. R and P go by check, L and U by END."""
    quiet = "out" in js
    got = (js["out"] if quiet else js).get("outputs", [])
    if [n for n, _ in got] != [n for n, _ in want[2]]:
        return check(text, js, want, node)
    first = {"outputs": got[:2]}
    why = check(text, {**js, "out": first} if quiet else first, oracle.Result((*want[:2], want[2][:2]), want.used), node)
    for (_, g), (_, w) in zip(got[2:], want[2][2:]):
        a, b = flat(value(g)), flat(w)
        if a.shape != b.shape or not np.all((np.isnan(a) & np.isnan(b)) | (np.abs(a - b) <= END)):
            why = why or f"js {js!r}, numpy {want!r}"
    return why


class Signal(unittest.TestCase):
    def test_lines(self):
        bad, errors = [], 0
        for text, js, node, want, _ in ALL:
            errors += want[0] != "value"
            why = check(text, js, want, node)
            call = node[1] if node[0] == "quiet" else node
            if why and want[0] == "value" and call[0] == "multi" and call[2][:2] == ("call", "corrcoef") and isinstance(js, dict) and "error" not in js:
                why = ends(text, js, want, node)
            if why:
                bad.append(f"{text}: {why[:300]}")
        report(self, "lines", bad, len(ALL), f", {errors} of them errors in both")

    def close(self, name, pairs, most):
        bad, count, worst = [], 0, 0.0
        for args, got, want in pairs:
            count += 1
            d = off(got, want)
            worst = max(worst, d if math.isfinite(d) else 0)
            if not d <= most:
                bad.append(f"{str(args)[:200]}: {str(got)[:200]}, wanted {str(want)[:200]} ({d:.1e})")
        self.assertGreater(count, 10, name)
        report(self, name, bad, count, f", within {worst:.0e} of the largest value")

    def test_numpy(self):
        finite = lambda rows: (r for r in rows if all(np.isfinite(flat(v)).all() for v in r[1] if not isinstance(v, float) or v))  # noqa: E731
        size = lambda v: [int(flat(x)[0]) for x in v[1:]] or None  # noqa: E731
        with self.subTest("fft2"):
            self.close("fft2", ((v, r[0], np.fft.fft2(np.atleast_2d(v[0]), size(v))) for v, r in calls("fft2") if np.size(v[0])), 4 * EPS)
        with self.subTest("ifft2"):
            self.close("ifft2", ((v, r[0], np.fft.ifft2(np.atleast_2d(v[0]))) for v, r in calls("ifft2") if len(v) == 1), 4 * EPS)
        with self.subTest("xcorr"):
            def rows():
                for v, r in finite(calls("xcorr")):
                    if len(v) == 2 and np.size(v[1]) > 1 and not oracle.is_char(v[1]) and len(r) == 2:
                        x, y = flat(v[0]), flat(v[1])
                        n = max(len(x), len(y))
                        full = np.correlate(np.pad(x, (0, n - len(x))), np.pad(y, (0, n - len(y))), "full")
                        yield v, np.concatenate([flat(r[0]), flat(r[1])]), np.concatenate([full, np.arange(1 - n, n)])
            self.close("xcorr", rows(), 16 * EPS)
        with self.subTest("xcorr unbiased"):
            # Each lag of numpy.correlate over the count of pairs it has, and 0 for a lag that has none.
            def rows():
                for v, r in finite(calls("xcorr")):
                    if len(v) < 3 or not oracle.is_char(v[-1]) or oracle.text_of(v[-1]) != "unbiased" or np.size(v[-2]) != 1 or len(r) != 2:
                        continue
                    x = flat(v[0])
                    y = flat(v[1]) if len(v) == 4 else x
                    most, n = int(np.real(flat(v[-2])[0])), len(x)
                    if len(y) != n:
                        continue
                    full = np.correlate(x, y, "full")
                    want = np.zeros(2 * most + 1, dtype=full.dtype)
                    for lag in range(-most, most + 1):
                        if abs(lag) < n:
                            want[lag + most] = full[lag + n - 1] / (n - abs(lag))
                    yield v, flat(r[0]), want
            self.close("xcorr unbiased", rows(), 16 * EPS)
        for name, f in (("hann", np.hanning), ("hamming", np.hamming)):
            with self.subTest(name):
                def rows(name=name, f=f):
                    for v, r in calls(name):
                        n = math.floor(flat(v[0])[0] + 0.5)
                        if n > 1:
                            yield v, r[0], f(n + 1)[:-1] if len(v) > 1 and oracle.text_of(v[1]) == "periodic" else f(n)
                self.close(name, rows(), 4 * EPS)

    def test_scipy(self):
        with self.subTest("detrend"):
            def rows():
                for v, r in calls("detrend"):
                    x = np.atleast_2d(v[0])
                    if x.size < 2 or not np.isfinite(x).all() or (len(v) > 1 and oracle.is_char(v[1])):
                        continue
                    degree = int(flat(v[1])[0]) if len(v) > 1 else 1
                    lanes = x if x.shape[0] == 1 else x.T
                    got = np.atleast_2d(r[0]) if x.shape[0] == 1 else np.atleast_2d(r[0]).T
                    for a, b in zip(lanes, got):
                        t = np.linspace(-1, 1, len(a))
                        base = np.polynomial.legendre.legvander(t, min(degree, len(a) - 1))
                        rest = a - base @ np.linalg.lstsq(base, a, rcond=None)[0]
                        top = np.max(np.abs(a)) or 1
                        yield v, np.append(b / top, 1), np.append(rest / top, 1)
            self.close("detrend", rows(), 1e-13)
        with self.subTest("freqz"):
            def rows():
                for v, r in calls("freqz"):
                    b, a, w = flat(v[0]), flat(v[1]), flat(r[1]) if len(r) > 1 else None
                    if w is None or not np.isfinite(flat(r[0])).all():
                        continue
                    rate = float(flat(v[-1])[0]) if len(v) > 3 and not oracle.is_char(v[-1]) else 2 * np.pi
                    h = scipy_signal.freqz(b, a, w * 2 * np.pi / rate)[1]
                    # The part lost where the denominator is near 0.
                    low = np.abs(np.polyval(a[::-1], np.exp(-1j * w * 2 * np.pi / rate))) / np.sum(np.abs(a))
                    keep = low > 1e-3
                    top = np.sum(np.abs(b)) / np.sum(np.abs(a))  # the scale where every h is near 0
                    yield v, np.append(flat(r[0])[keep] / top, 1), np.append(h[keep] / top, 1)
            self.close("freqz", rows(), 1e-11)
        with self.subTest("filtfilt"):
            def rows():
                for v, r in calls("filtfilt"):
                    b, a, x = flat(v[0]), flat(v[1]), np.atleast_2d(v[2])
                    if np.isfinite(x).all():
                        n = max(len(b), len(a))
                        if n > 1:
                            yield v, r[0], scipy_signal.filtfilt(b, a, x, axis=1 if x.shape[0] == 1 else 0, padlen=3 * (n - 1))
            self.close("filtfilt", rows(), 1e-11)
        with self.subTest("butter"):
            def rows():
                for v, r in calls("butter"):
                    w, words = flat(v[1]), [oracle.text_of(x) for x in v[2:]]
                    kind = {"stop": "bandstop", "bandpass": "bandpass", "high": "highpass"}.get(words[0] if words else "", "bandpass" if len(w) == 2 else "lowpass")
                    if len(r) == 3:
                        z, p, k = scipy_signal.butter(int(flat(v[0])[0]), w if len(w) == 2 else w[0], kind, analog="s" in words, output="zpk")
                        order = lambda x: np.array(sorted(flat(x), key=lambda t: (round(t.real / (np.abs(flat(x)).max() or 1), 6), t.imag))) if np.size(x) else np.zeros(0)  # noqa: E731
                        yield v, order(r[1]), order(p)
                        yield v, np.append(order(r[0]), 1), np.append(order(z), 1)
                        yield v, r[2], k
            self.close("butter", rows(), 1e-11)

    def test_residue(self):
        """r, p and k give the fraction back at points of the plane away from the poles: 99 points in 100 within 1e-6. A
        pole that comes three times loses digits in roots, and its copies may be too far apart to be read as one. So do
        the poles of a denominator of degree 6 or more with roots close to each other. Those are the other points: the
        worst of three seeds is 5% off, and the limit is 10%."""
        bad, seen = [], []
        for v, r in calls("residue"):
            if len(v) != 2 or len(r) != 3 or not np.any(v[0]):
                continue
            b, a = flat(v[0]), flat(v[1])
            res, poles, k = flat(r[0]), flat(r[1]), flat(r[2])
            top = max(np.max(np.abs(poles), initial=0), 1)
            for s in top * 2 * np.exp(1j * np.arange(0.3, 6, 0.9)):
                total, power = np.polyval(k, s) if len(k) else 0, 0
                for i, p in enumerate(poles):
                    power = power + 1 if i and p == poles[i - 1] else 1
                    total += res[i] / (s - p) ** power
                want = np.polyval(b, s) / np.polyval(a, s)
                d = abs(total - want) / abs(want)
                seen.append(d)
                if not d < 1e-1:
                    bad.append(f"residue({b}, {a}) at {s}: {total}, wanted {want} ({d:.1e})")
        self.assertGreater(len(seen), 1000)
        most = np.quantile(seen, 0.99)
        self.assertLess(most, 1e-6)
        report(self, "residue", bad, len(seen), f", 99 in 100 within {most:.0e}, the rest within {max(seen):.0e}")

    def test_del2(self):
        """del2 of a x^2 + b y^2 on whole x and y is (a + b) / 2 in every place, with every bit."""
        rows = [c for c in CASES if c["fn"] == "quadric"]
        bad = [f"{c['in']}: {c['out']}" for c in rows if not np.all(value(c["out"]) == sum(c["in"]) / 2)]
        report(self, "del2 of a quadric", bad, len(rows))

    def test_exact(self):
        bad, count, worst = [], 0, 0.0
        for v, r in calls("butter"):
            if len(r) != 2:
                continue
            n, edges, words = int(flat(v[0])[0]), [mp.mpf(float(x)) for x in flat(v[1])], [oracle.text_of(x) for x in v[2:]]
            digital = "s" not in words
            kind = next((x for x in words if x != "s"), "bandpass" if len(edges) == 2 else "low")
            w = [mp.tan(mp.pi * x / 2) for x in edges] if digital else edges
            # H(s) = P(x) over the product of x - p, where x is s / w, w / s, (s^2 + m) / (b s) or its inverse.
            top, low = [mp.mpf(1)], [mp.mpc(1)]

            def by(x, y):
                out = [mp.mpc(0)] * (len(x) + len(y) - 1)
                for i, s in enumerate(x):
                    for j, t in enumerate(y):
                        out[i + j] += s * t
                return out
            for k in range(n):
                p = mp.expjpi(mp.mpf(2 * k + n + 1) / (2 * n))
                if len(w) == 1:
                    one, over = ([1, -p * w[0]], [w[0]]) if kind == "low" else ([-p, w[0]], [1, 0])
                else:
                    wide, m = w[1] - w[0], w[0] * w[1]
                    one, over = ([1, -p * wide, m], [wide, 0]) if kind == "bandpass" else ([-p, wide, -p * m], [1, 0, m])
                low, top = by(low, one), by(top, over)
            if digital:
                # s = (z - 1) / (z + 1), times (z + 1)^d.
                d = n * len(w)

                def bilinear(p):
                    total = [mp.mpc(0)] * (d + 1)
                    for i, c in enumerate(p):
                        e, term = len(p) - 1 - i, [mp.mpc(c)]
                        for _ in range(e):
                            term = by(term, [1, -1])
                        for _ in range(d - e):
                            term = by(term, [1, 1])
                        total = [x + y for x, y in zip(total, term)]
                    return total
                low, top = bilinear(low), bilinear(top)
            top = [mp.mpc(0)] * (len(low) - len(top)) + top
            for got, want in ((r[0], [x / low[0] for x in top]), (r[1], [x / low[0] for x in low])):
                got = flat(got)
                scale = 1 if digital else 0
                biggest = max(abs(x) for x in want)
                for g, x in zip(got, want, strict=True):
                    count += 1
                    d_ = float(abs(mp.mpf(float(g)) - mp.re(x)) / (biggest if scale else (abs(x) or 1)))
                    worst = max(worst, d_)
                    if not d_ < 1e-12:
                        bad.append(f"butter{n, edges, kind}: {g!r}, exact {mp.nstr(mp.re(x), 20)} ({d_:.1e})")
        self.assertGreater(count, 1000)
        report(self, "butter, exact", bad, count, f", within {worst:.0e} of the largest value")
        bad, count, worst = [], 0, 0.0
        for name in ("hann", "hamming"):
            for v, r in calls(name):
                n = math.floor(flat(v[0])[0] + 0.5)  # the length is rounded
                if n < 2:
                    continue
                over = n if len(v) > 1 and oracle.text_of(v[1]) == "periodic" else n - 1
                for k, g in enumerate(flat(r[0])):
                    count += 1
                    x = mp.sinpi(mp.mpf(k) / over) ** 2 if name == "hann" else mp.mpf(54) / 100 - mp.mpf(46) / 100 * mp.cospi(mp.mpf(2 * k) / over)
                    d_ = float(abs(mp.mpf(float(g)) - x) / (x or 1)) / EPS
                    worst = max(worst, d_)
                    if d_ > (3 if name == "hann" else 4):
                        bad.append(f"{name}({n}) at {k}: {g!r}, exact {mp.nstr(x, 20)} ({d_:.1f} ULP)")
        report(self, "windows, exact", bad, count, f", within {worst:.1f} ULP")


if __name__ == "__main__":
    unittest.main()
