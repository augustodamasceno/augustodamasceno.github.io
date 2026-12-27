#!/usr/bin/env python3
"""
  Alisti Engine Tests

  Copyright (c) 2026, Augusto Damasceno.
  All rights reserved.

  SPDX-License-Identifier: BSD-2-Clause
"""

__author__ = "Augusto Damasceno"
__version__ = "0.1"
__copyright__ = "Copyright (c) 2026, Augusto Damasceno."
__license__ = "BSD-2-Clause"

# Checks that Alisti stops where MATLAB stops. Code that runs in Alisti must run in MATLAB, so a call that MATLAB
# refuses cannot give a result here. matlab_refused.json holds sources that were typed in MATLAB R2026b and ended in an
# error, each with its group and the identifier of that error. refused.test.js runs the same sources in Alisti. Every
# one must end in an error of Alisti, and never in an internal one. The text and the identifier are Alisti's own.

import json
import unittest
from pathlib import Path

from common import load, report

CASES = load("refused")
MATLAB = json.loads((Path(__file__).parent / "matlab_refused.json").read_text(encoding="utf-8"))["cases"]


class Refused(unittest.TestCase):
    def test_refused(self):
        self.assertEqual([c["in"] for c in CASES], [m[1] for m in MATLAB], "refused.test.js and matlab_refused.json must list the same sources in the same order")
        bad, total = {}, {}
        for c, (group, source, ident) in zip(CASES, MATLAB, strict=True):
            total[group] = total.get(group, 0) + 1
            bad.setdefault(group, [])
            error = c["out"]["error"]
            if not error:
                bad[group].append(f"{source}: Alisti gives a result, MATLAB stops with {ident}")
            elif error["error"] == "internal":
                bad[group].append(f"{source}: an internal error of Alisti")
        for group in total:
            with self.subTest(group):
                report(self, group + ": stops as MATLAB R2026b", bad[group], total[group])


if __name__ == "__main__":
    unittest.main()
