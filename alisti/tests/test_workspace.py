#!/usr/bin/env python3
"""
  Alisti Workspace Tests

  Copyright (c) 2026, Augusto Damasceno.
  All rights reserved.

  SPDX-License-Identifier: BSD-2-Clause
"""

__author__ = "Augusto Damasceno"
__version__ = "0.1"
__copyright__ = "Copyright (c) 2026, Augusto Damasceno."
__license__ = "BSD-2-Clause"

# Checks alisti/src/workspace.js, case by case, from workspace.json.
#
# Every variable must sit in memory as the 8 bytes of numpy.float64(value).tobytes() in little-endian order,
# read back as the same double. The memory dump, read by NumPy as '<f8', must give every value at its address.
# A small Python model of the workspace replays each step: same names, values, addresses, sizes and results.

import unittest

import numpy as np

from common import dec, load, report, ulps

CASES = load("workspace")
BYTES = 8


class Model:
    """The workspace in Python: a dict of values, the lowest free address first, a buffer that doubles."""

    def __init__(self):
        self.values, self.address, self.free, self.top, self.size = {}, {}, [], 0, 8 * BYTES

    def set(self, name, x):
        if name not in self.address:
            if self.free:
                self.address[name] = self.free.pop(0)
            else:
                if self.top + BYTES > self.size:
                    self.size *= 2
                self.address[name] = self.top
                self.top += BYTES
        self.values[name] = x
        return self.address[name]

    def remove(self, name):
        if name not in self.address:
            return False
        self.free = sorted(self.free + [self.address.pop(name)])
        del self.values[name]
        return True

    def clear(self):
        self.__init__()


def le_bytes(x):
    return list(np.array([x], dtype="<f8").tobytes())


class Workspace(unittest.TestCase):
    def test_bytes_per_variable(self):
        (row,) = [c for c in CASES if c["fn"] == "BYTES"]
        self.assertEqual(row["out"], np.dtype("<f8").itemsize)

    def test_steps(self):
        rows = [c for c in CASES if c["fn"] == "steps"]
        bad, steps = [], 0
        for n, c in enumerate(rows):
            model = Model()
            for (op, name, *x), out in zip(c["in"], c["out"]["steps"]):
                steps += 1
                where = f"case {n}, {op} {name}"
                if op == "set":
                    want = model.set(name, dec(x[0]))
                elif op == "remove":
                    want = model.remove(name)
                elif op == "has":
                    want = name in model.values
                elif op == "clear":
                    model.clear()
                    want = None
                else:
                    want = None
                    if ulps(dec(out["result"]), model.values[name]):
                        bad.append(f"{where}: get gave {out['result']}, model has {model.values[name]!r}")
                if want is not None and out["result"] != want:
                    bad.append(f"{where}: result {out['result']!r}, model {want!r}")
                st = out["state"]
                if [v["name"] for v in st["list"]] != sorted(model.address, key=model.address.get):
                    bad.append(f"{where}: names {[v['name'] for v in st['list']]}, model {sorted(model.address, key=model.address.get)}")
                    break
                for v in st["list"]:
                    x = model.values[v["name"]]
                    if v["address"] != model.address[v["name"]]:
                        bad.append(f"{where}: {v['name']} at {v['address']}, model at {model.address[v['name']]}")
                    if ulps(dec(v["value"]), x):
                        bad.append(f"{where}: {v['name']} = {v['value']}, model {x!r}")
                    # NaN may have other bits; any NaN is fine.
                    if np.isnan(x):
                        if not np.isnan(np.frombuffer(bytes(v["bytes"]), "<f8")[0]):
                            bad.append(f"{where}: {v['name']} bytes {v['bytes']} are not NaN")
                    elif v["bytes"] != le_bytes(x):
                        bad.append(f"{where}: {v['name']} bytes {v['bytes']}, numpy {le_bytes(x)}")
                if st["used"] != BYTES * len(model.values) or st["size"] != model.size:
                    bad.append(f"{where}: used {st['used']} size {st['size']}, model {BYTES * len(model.values)} {model.size}")
            # The whole memory, read by NumPy.
            dump = c["out"]["dump"]
            if len(dump) != model.top:
                bad.append(f"case {n}: dump has {len(dump)} bytes, model {model.top}")
                continue
            memory = np.frombuffer(bytes(dump), dtype="<f8")
            for name, at in model.address.items():
                if ulps(memory[at // BYTES], model.values[name]):
                    bad.append(f"case {n}: memory at {at} is {memory[at // BYTES]!r}, {name} is {model.values[name]!r}")
            for at in model.free:
                if dump[at:at + BYTES] != [0] * BYTES:
                    bad.append(f"case {n}: freed address {at} is not zero")
        report(self, "workspace", bad, steps, f" in {len(rows)} cases, every byte as NumPy float64")


if __name__ == "__main__":
    unittest.main()
