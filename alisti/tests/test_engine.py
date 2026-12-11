"""Checks alisti/src/engine.js against NumPy, case by case, from engine.json. BSD-2-Clause.

Each line is read by Python's own parser and computed with NumPy doubles (oracle.py).
The value must be the same double, bit for bit. Lines Python rejects, or with an unknown name, must be errors.
"""
import unittest

import numpy as np

import oracle
from common import dec, load, report, ulps

CASES = load("engine")


class Engine(unittest.TestCase):
    def test_evaluate(self):
        rows = [c for c in CASES if c["fn"] == "evaluate"]
        bad, values = [], 0
        with np.errstate(all="ignore"):
            for c in rows:
                (text, ans), js = c["in"], c["out"]
                node = oracle.tree(text)
                try:
                    want = None if node is None else oracle.evaluate(node, {"ans": dec(ans)})
                except oracle.NameMissing:
                    if not (isinstance(js, dict) and js["error"] == "name"):
                        bad.append(f"evaluate({text!r}): js {js!r}, expected a name error")
                    continue
                if want is None:
                    if not isinstance(js, dict):
                        bad.append(f"evaluate({text!r}): js {js!r}, Python rejects it")
                elif isinstance(js, dict) or ulps(dec(js), want) != 0:
                    bad.append(f"evaluate({text!r}, ans={ans}): js {js!r}, numpy {want!r}")
                else:
                    values += 1
        report(self, "evaluate", bad, len(rows), f", {values} values bit for bit, the rest errors in both")


if __name__ == "__main__":
    unittest.main()
