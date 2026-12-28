#!/usr/bin/env python3
"""
  Alisti Fourier Tests

  Copyright (c) 2026, Augusto Damasceno.
  All rights reserved.

  SPDX-License-Identifier: BSD-2-Clause
"""

__author__ = "Augusto Damasceno"
__version__ = "0.1"
__copyright__ = "Copyright (c) 2026, Augusto Damasceno."
__license__ = "BSD-2-Clause"

# Checks fourier.json, from fourier.test.js. fourier.js gives the bits of fourier_ref.py, which runs the same steps.
# Then both are checked against the exact sums (mpmath, 60 digits), and against numpy.fft (pocketfft, which adds in
# another order): the largest error over the lane, in units of eps times the 2-norm of the input, must stay below a
# small multiple of log2(n). AUDIT.md lists how far Alisti and NumPy are apart.

import math
import unittest

import mpmath
import numpy as np

import fourier_ref as ref
from common import largest, dec, load, report, value, vulps

CASES = load("fourier")
EPS = 2.0 ** -52


def same(a, b):
    """The same double, with the sign of 0 and any NaN."""
    return (a == b and math.copysign(1, a) == math.copysign(1, b)) or (a != a and b != b)


def lanes():
    for c in CASES:
        if c["fn"] == "lane":
            re = [dec(t) for t in c["in"]["re"]]
            im = [dec(t) for t in c["in"]["im"]]
            yield c, re, im


def error_units(got_re, got_im, want, re, im):
    """The largest |got - want| over the lane, in units of eps times the 2-norm of the input."""
    size = math.sqrt(sum(x * x + y * y for x, y in zip(re, im))) or 1.0
    worst = largest(abs(complex(a, b) - complex(w)) for a, b, w in zip(got_re, got_im, want))
    return float(worst) / (EPS * size)


def bound(n):
    """Rounding errors grow with the depth of the splits: a few units of eps per level, for n up to 4096."""
    return 2.0 * math.log2(n) + 4.0 if n > 1 else 0.0


class Fourier(unittest.TestCase):
    # Other tests set their own precision when they load; these run at 60 digits.
    def setUp(self):
        self.dps = mpmath.mp.dps
        mpmath.mp.dps = 60

    def tearDown(self):
        mpmath.mp.dps = self.dps

    def test_turn(self):
        """cos and sin of 2 pi num / den: the bits of fourier_ref.py, and within 2.5 ULP of the exact values."""
        rows = [c for c in CASES if c["fn"] == "turn"]
        bad, worst = [], 0.0
        for c in rows:
            num, den = c["in"]
            got = [dec(t) for t in c["out"]]
            want = ref.turn(num, den)
            if not (same(got[0], want[0]) and same(got[1], want[1])):
                bad.append(f"turn({num}, {den}) = {got}, fourier_ref {want}")
                continue
            angle = 2 * mpmath.pi * num / den
            # An exact 0 (sin of pi) is right when Alisti gives 0.
            err = largest([abs(mpmath.mpf(g) - w) / math.ulp(float(w))
                       for g, w in zip(got, (mpmath.cos(angle), mpmath.sin(angle))) if not (g == 0 and abs(w) < 1e-50)]
                      + [0 if all(g == 0 or abs(w) > 1e-50 for g, w in zip(got, (mpmath.cos(angle), mpmath.sin(angle))))
                         else math.inf])
            worst = max(worst, float(err))
            if not err <= 2.5:
                bad.append(f"turn({num}, {den}) = {got}, off by {float(err):.3g} ULP")
        report(self, "turn", bad, len(rows), f", within {worst:.2f} ULP of the exact values")

    def test_bits(self):
        """Each lane, forward and back, is the bits of fourier_ref.py."""
        bad, n = [], 0
        for c, re, im in lanes():
            for key, sign in (("fft", -1), ("back", 1)):
                n += 1
                want = ref.transform(re, im, sign)
                got = [[dec(t) for t in part] for part in c["out"][key]]
                if not all(same(a, b) for g, w in zip(got, want) for a, b in zip(g, w)):
                    bad.append(f"{key} of length {len(re)} differs from fourier_ref.py")
        report(self, "lanes bit for bit", bad, n)

    def test_exact(self):
        """Up to 257 values: within bound(n) of the exact DFT, sum of x_j exp(-2 pi i j k / n)."""
        bad, n, worst = [], 0, 0.0
        for c, re, im in lanes():
            size = len(re)
            if size > 257 or not all(math.isfinite(x) for x in re + im):
                continue
            n += 1
            x = [mpmath.mpc(a, b) for a, b in zip(re, im)]
            want = [mpmath.fsum(x[j] * mpmath.expjpi(-2 * mpmath.mpf(j * k % size) / size) for j in range(size))
                    for k in range(size)]
            got_re, got_im = [[dec(t) for t in part] for part in c["out"]["fft"]]
            e = error_units(got_re, got_im, [complex(w) for w in want], re, im)
            worst = max(worst, e / max(bound(size), 1))
            if not e <= bound(size):
                bad.append(f"fft of length {size}: {e:.3g} units, bound {bound(size):.3g}")
        report(self, "against the exact DFT", bad, n, f", worst {worst:.2f} of the bound")

    def test_numpy(self):
        """Every lane: within bound(n) of numpy.fft.fft and numpy.fft.ifft."""
        bad, n = [], 0
        for c, re, im in lanes():
            if not all(math.isfinite(x) for x in re + im):
                continue
            size = len(re)
            x = np.array(re) + 1j * np.array(im)
            got_re, got_im = [[dec(t) for t in part] for part in c["out"]["fft"]]
            e = error_units(got_re, got_im, np.fft.fft(x), re, im)
            back_re, back_im = [[dec(t) / size for t in part] for part in c["out"]["back"]]
            e2 = error_units(back_re, back_im, np.fft.ifft(x), re, im) * size
            n += 1
            if not max(e, e2) <= 2 * bound(size):
                bad.append(f"length {size}: {e:.3g} and {e2:.3g} units from NumPy, bound {2 * bound(size):.3g}")
        report(self, "against numpy.fft", bad, n)

    def test_symmetric(self):
        """fft of a real lane is conjugate symmetric, value by value. ifft of a lane that is conjugate symmetric, and
        ifft with 'symmetric', are real and within bound(n) of numpy.fft.irfft on the first half of the lane. Any other
        lane of ifft is within bound(n) of numpy.fft.ifft."""
        bad, real, forced, others, forward = [], 0, 0, 0, 0
        for c in CASES:
            if c["fn"] != "call" or (isinstance(c["out"], dict) and "error" in c["out"]):
                continue
            name, args = c["in"]["name"], [value(a) for a in c["in"]["args"]]
            word = None
            if isinstance(args[-1], np.ndarray) and args[-1].dtype.kind in "UO" and len(args) > 1:
                last = args.pop()
                word = "".join(last.reshape(-1)) if last.dtype.kind == "U" else last.reshape(-1)[0]
                word = "symmetric" if word and "symmetric".startswith(word.lower()) else word  # as MATLAB: the start of the word, in any case
            x = np.atleast_2d(np.asarray(args[0], dtype=np.complex128))
            got = np.atleast_2d(np.asarray(value(c["out"]), dtype=np.complex128))
            if not x.size or not np.all(np.isfinite(x)):
                continue
            dim = int(args[2]) if len(args) > 2 else (1 if x.shape[0] != 1 else 2)
            n = int(args[1]) if len(args) > 1 and np.size(args[1]) else x.shape[dim - 1]
            if dim == 1:
                x, got = x.T, got.T
            for lane, out in zip(x, got):
                lane = np.concatenate([lane[:n], np.zeros(max(0, n - len(lane)))])
                unit = bound(n) * EPS * (float(np.linalg.norm(lane)) or 1.0)
                where = f"{name}{c['in']['args']}"
                if name == "fft":
                    if not np.any(lane.imag):
                        forward += 1
                        if out[0].imag != 0 or any(out[k] != np.conj(out[n - k]) for k in range(1, n)):
                            bad.append(f"{where}: the transform of a real lane is not conjugate symmetric")
                    continue
                even = bool(lane[0].imag == 0 and all(lane[k] == np.conj(lane[n - k]) for k in range(1, n)))
                if word == "symmetric" or even:
                    real += int(even)
                    forced += int(not even)
                    want = np.fft.irfft(lane[:n // 2 + 1], n)
                    if np.any(out.imag) or not np.abs(out.real - want).max() <= unit / n + 1e-300:
                        bad.append(f"{where}: {out.tolist()}, numpy.fft.irfft {want.tolist()}")
                else:
                    others += 1
                    want = np.fft.ifft(lane, n)
                    if not np.abs(out - want).max() <= unit / n + 1e-300:
                        bad.append(f"{where}: {out.tolist()}, numpy.fft.ifft {want.tolist()}")
        self.assertGreater(min(real, forced, others, forward), 100, f"{real} symmetric lanes, {forced} read as symmetric, {others} others, {forward} real lanes of fft")
        report(self, "ifft of symmetric lanes", bad, real + forced + others + forward, f", {real} conjugate symmetric, {forced} read as symmetric, {others} not symmetric, {forward} real lanes of fft")

    def test_calls(self):
        """fft(X), fft(X, n), fft(X, n, dim) and ifft: MATLAB's dim, zeros or cuts to n, and each lane as
        fourier_ref.py, bit for bit. A result whose imaginary parts are all 0 is real."""
        rows = [c for c in CASES if c["fn"] == "call"]
        bad = []
        for c in rows:
            name, args = c["in"]["name"], [value(a) for a in c["in"]["args"]]
            want = expected(name, args)
            got = c["out"]
            if isinstance(want, str):
                if not (isinstance(got, dict) and got.get("error") == want):
                    bad.append(f"{name}{c['in']['args']}: {got}, expected error {want}")
                continue
            if isinstance(got, dict) and "error" in got:
                bad.append(f"{name}{c['in']['args']}: {got}, expected {want!r}")
                continue
            if vulps(value(got), want):
                bad.append(f"{name}{c['in']['args']}: {got}, expected {want!r}")
        report(self, "calls", bad, len(rows))


def expected(name, args):
    """What fourier.js gives for fft or ifft: an array, or the code of its error."""
    try:
        return ref.fourier(name, args)
    except ref.FourierError as e:
        return e.code


if __name__ == "__main__":
    unittest.main()
