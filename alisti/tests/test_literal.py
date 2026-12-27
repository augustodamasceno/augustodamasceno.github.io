#!/usr/bin/env python3
"""
  Alisti Literal Tests

  Copyright (c) 2026, Augusto Damasceno.
  All rights reserved.

  SPDX-License-Identifier: BSD-2-Clause
"""

__author__ = "Augusto Damasceno"
__version__ = "0.1"
__copyright__ = "Copyright (c) 2026, Augusto Damasceno."
__license__ = "BSD-2-Clause"

# Checks alisti/src/literal.js against Python and NumPy, case by case, from literal.json.

import re
import unittest

import numpy as np

from common import dec, from_bits, load, report, ulps

CASES = load("literal")
NUMBER = re.compile(r"(?:\d+\.?\d*|\.\d+)(?:[eEdD][+-]?\d+)?", re.ASCII)


def shortest(x):
    """Digits and exponent of the shortest text that reads back as x, from NumPy: 1.5e3 is ('15', 3)."""
    s = np.format_float_scientific(x, unique=True, trim="-")
    mantissa, exponent = s.split("e")
    return mantissa.lstrip("-").replace(".", ""), int(exponent)


def js_text(x):
    """ECMAScript Number::toString, from the NumPy digits. Same names as harness.js for the special values."""
    if np.isnan(x):
        return "nan"
    if np.isinf(x):
        return "inf" if x > 0 else "-inf"
    if x == 0:
        return "-0" if np.signbit(x) else "0"
    sign = "-" if x < 0 else ""
    d, e = shortest(x)
    k, n = len(d), e + 1  # value = 0.d × 10^n
    if k <= n <= 21:
        body = d + "0" * (n - k)
    elif 0 < n <= 21:
        body = d[:n] + "." + d[n:]
    elif -6 < n <= 0:
        body = "0." + "0" * -n + d
    else:
        body = d[0] + ("." + d[1:] if k > 1 else "") + "e" + ("+" if n - 1 >= 0 else "-") + str(abs(n - 1))
    return sign + body


class Literal(unittest.TestCase):
    def test_match(self):
        rows = [c for c in CASES if c["fn"] == "match"]
        bad = []
        for c in rows:
            text, i = c["in"]
            m = NUMBER.match(text, i)
            want = m[0] if m else None
            if c["out"] != want:
                bad.append(f"match{c['in']}: js {c['out']!r}, python {want!r}")
        report(self, "match", bad, len(rows))

    def test_read(self):
        rows = [c for c in CASES if c["fn"] == "read"]
        # d and D write the exponent as e does: NumPy reads the text with e in their place.
        def numpy(text):
            return np.float64(text.replace("d", "e").replace("D", "e"))

        bad = [f"read({c['in']!r}): js {c['out']}, numpy {numpy(c['in'])!r}"
               for c in rows if ulps(dec(c["out"]), numpy(c["in"])) != 0]
        report(self, "read", bad, len(rows), ", all bit for bit")

    def test_format(self):
        rows = [c for c in CASES if c["fn"] == "format"]
        bad = []
        for c in rows:
            x = from_bits(c["in"])
            want = js_text(x)
            if c["out"] != want or ulps(dec(c["out"]), x) != 0:
                bad.append(f"format({c['in']} = {x!r}): js {c['out']!r}, numpy {want!r}")
        report(self, "format", bad, len(rows), ", same shortest digits as NumPy")


if __name__ == "__main__":
    unittest.main()
