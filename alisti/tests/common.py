#!/usr/bin/env python3
"""
  Alisti Test Common

  Copyright (c) 2026, Augusto Damasceno.
  All rights reserved.

  SPDX-License-Identifier: BSD-2-Clause
"""

__author__ = "Augusto Damasceno"
__version__ = "0.1"
__copyright__ = "Copyright (c) 2026, Augusto Damasceno."
__license__ = "BSD-2-Clause"

# Shared by the test_*.py files: reads the output of the JavaScript batteries and compares doubles.

import json
import struct
import sys
from pathlib import Path

import numpy as np

sys.dont_write_bytecode = True
TESTS = Path(__file__).resolve().parent


def load(name):
    """The cases that <name>.test.js wrote to <name>.json (made by run_js.py)."""
    path = TESTS / f"{name}.json"
    if not path.exists():
        raise SystemExit(f"{path.name} is missing. Run python3 alisti/tests/run_js.py first.")
    return json.loads(path.read_text(encoding="utf-8"))["cases"]


def dec(text):
    """A number written by harness.js (shortest decimal, nan, inf, -inf, -0) as a NumPy double."""
    return np.float64(float(text))


def from_bits(text):
    return np.float64(struct.unpack(">d", int(text, 16).to_bytes(8, "big"))[0])


def key(x):
    """Doubles in order as integers: the distance between two keys is the distance in ULP."""
    (i,) = struct.unpack(">q", struct.pack(">d", float(x)))
    return i if i >= 0 else -(i & 0x7FFFFFFFFFFFFFFF)


def ulps(a, b):
    """0 when a and b are the same double (any NaN is the same as any NaN). Infinity when only one is NaN."""
    a, b = np.float64(a), np.float64(b)
    if np.isnan(a) or np.isnan(b):
        return 0 if np.isnan(a) and np.isnan(b) else float("inf")
    if a == b:
        # -0 and +0 are equal under ==, but they are different doubles. A wrong sign is never a rounding error,
        # so no ULP tolerance lets it through.
        return 0 if np.signbit(a) == np.signbit(b) else float("inf")
    return abs(key(a) - key(b))


def report(test, name, failures, total, extra=""):
    """Fails the test with the first failures, or prints a one-line summary."""
    if failures:
        shown = "\n".join(f"  {f}" for f in failures[:25])
        test.fail(f"{name}: {len(failures)} of {total} cases differ from the reference\n{shown}")
    print(f"\n{name}: {total} cases match{extra}", end="")
