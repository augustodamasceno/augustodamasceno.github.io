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
# Every value must sit in memory as the bytes of numpy.array(value, dtype='<f8').tobytes(): 8 bytes for a number,
# 8n bytes in a row for a matrix of n values, row by row (C order, as NumPy keeps a 2-D array). Text sits as the bytes
# of numpy.array(text, dtype='<U1').tobytes(): 4 bytes a letter, in a block rounded up to 8 bytes. A string array
# sits as numpy.array(strings, dtype='<Uk').tobytes(), k the longest string (at least 1), <missing> as zeros, also
# rounded up to 8 bytes. A cell array sits as a NumPy object array, 8 bytes a place, and a struct array as a NumPy
# structured array with an object in each field: each 8 bytes are the address of the value, which has a block of its
# own, or 2^64 - 1 for a value with no bytes. The memory dump,
# read by NumPy, must give every value at its address. A small Python model of the workspace replays each step: same
# names, values, addresses, sizes, results.

import json
import unittest

import numpy as np

from common import Cell, Handle, Struct, Typed, load, report, value, vulps

CASES = load("workspace")
BYTES = 8
NOWHERE = 2 ** 64 - 1  # the address of a value with no bytes, inside a cell or a struct
PARTS = 40  # most values inside a cell or a struct that list() tells


class Model:
    """The workspace in Python: first fit in the free blocks, joined with free neighbors, then after the last address
    ever used, with a buffer that doubles until the value fits. An empty matrix has no address (None)."""

    def __init__(self):
        self.values, self.address, self.kids, self.free, self.top, self.size = {}, {}, {}, [], 0, 8 * BYTES

    def length(self, name):
        return count(self.values[name])

    def width(self, name):
        return width(self.values[name])

    def alloc(self, n):
        for i, (at, size) in enumerate(self.free):
            if size >= n:
                if size == n:
                    self.free.pop(i)
                else:
                    self.free[i] = (at + n, size - n)
                return at
        while self.top + n > self.size:
            self.size *= 2
        at, self.top = self.top, self.top + n
        return at

    def release(self, name):
        """Frees the block of a variable and those of every value inside it, all at once."""
        gone = [(at, width(x)) for x, at in self.tree(name) if at is not None]
        del self.address[name], self.values[name], self.kids[name]
        joined = []
        for block in sorted(self.free + gone):
            if joined and joined[-1][0] + joined[-1][1] == block[0]:
                joined[-1] = (joined[-1][0], joined[-1][1] + block[1])
            else:
                joined.append(block)
        self.free = joined

    def tree(self, name):
        """(value, address) of a variable, then of every value inside it, each before those inside it."""
        def walk(x, at, kids):
            yield x, at
            for y, (where, more) in zip(inside(x), kids):
                yield from walk(y, where, more)
        yield from walk(self.values[name], self.address[name], self.kids[name])

    def store(self, x):
        """A new block for x, then for the values inside it in turn: (address, [the same for each value inside])."""
        at = self.alloc(width(x)) if width(x) else None
        return at, [self.store(y) for y in inside(x)]

    def set(self, name, x):
        old = self.values.get(name)
        if name in self.values and (isinstance(x, (Cell, Struct, Handle)) or isinstance(old, (Cell, Struct))
                                    or width(old) != width(x)):
            self.release(name)
        if name not in self.address:
            self.address[name], self.kids[name] = self.store(x)
        self.values[name] = x
        return self.address[name]

    def remove(self, name):
        if name not in self.address:
            return False
        self.release(name)
        return True

    def clear(self):
        self.__init__()

    def order(self):
        """Names by address, empty vectors last, by name."""
        return sorted(self.address, key=lambda n: (self.address[n] is None, self.address[n] or 0, n))


def count(x):
    return x.v.size if isinstance(x, (Cell, Struct, Typed)) else x.size if isinstance(x, np.ndarray) else 1


def inside(x):
    """The values inside a cell array, row by row, or inside a struct array, field by field of each struct."""
    if isinstance(x, Cell):
        return list(x.v.flat)
    return [rec[f] for rec in x.v.flat for f in x.fields] if isinstance(x, Struct) else []


def width(x):
    """Bytes of the block: 8 a value, 4 a letter, rounded up to 8."""
    return -(-count(x) * itemsize(x) // BYTES) * BYTES


def nbytes(x):
    """The bytes NumPy keeps for x and for every value inside it."""
    return count(x) * itemsize(x) + sum(nbytes(y) for y in inside(x))


def part_names(name, x):
    """The names list() gives to the values inside x: c{1}, s.a, s(2).a, and so on inside them."""
    r, c = x.v.shape if isinstance(x, (Cell, Struct)) else (0, 0)
    for i in range(r):
        for j in range(c):
            place = str(i * c + j + 1) if 1 in (r, c) else f"{i + 1}, {j + 1}"
            if isinstance(x, Cell):
                here = [(f"{name}{{{place}}}", x.v[i, j])]
            else:
                at = name if r * c == 1 else f"{name}({place})"
                here = [(f"{at}.{f}", x.v[i, j][f]) for f in x.fields]
            for label, y in here:
                yield label
                yield from part_names(label, y)


def is_strings(x):
    return isinstance(x, np.ndarray) and x.dtype == object


def longest(x):
    """k of '<Uk': the longest string in UTF-16 units, at least 1."""
    return max([1] + [len(s.encode("utf-16-le", "surrogatepass")) // 2 for s in x.reshape(-1) if s is not None])


def as_numpy(x):
    """A string array as NumPy keeps text: dtype '<Uk', one UTF-16 unit a letter, <missing> as ''."""
    def units(s):
        b = (s or "").encode("utf-16-le", "surrogatepass")
        return "".join(chr(int.from_bytes(b[i:i + 2], "little")) for i in range(0, len(b), 2))
    return np.array([units(s) for s in x.reshape(-1)], dtype=f"<U{longest(x)}").reshape(x.shape)


def is_text(x):
    return isinstance(x, np.ndarray) and x.dtype.kind == "U"


def is_bool(x):
    return isinstance(x, np.ndarray) and x.dtype == bool


def is_complex(x):
    return isinstance(x, np.ndarray) and x.dtype.kind == "c"


def itemsize(x):
    if isinstance(x, Cell):
        return x.v.itemsize
    if isinstance(x, Struct):
        return np.dtype([(f, object) for f in x.fields]).itemsize
    if isinstance(x, Handle):
        return 0
    if isinstance(x, Typed):
        return x.v.itemsize
    if is_complex(x):
        return np.dtype("<c16").itemsize
    if is_bool(x):
        return np.dtype(bool).itemsize
    if is_strings(x):
        return np.dtype(f"<U{longest(x)}").itemsize
    return np.dtype("<U1").itemsize if is_text(x) else BYTES


def le_bytes(x):
    """The bytes NumPy keeps for x: '<U1' for text, bool for logical, '<f8' for numbers, float32 or the integers
    for a single or integer array, row by row."""
    if isinstance(x, Typed):
        return list(np.ascontiguousarray(x.v, dtype=x.v.dtype.newbyteorder("<")).tobytes())
    if is_complex(x):
        return list(np.ascontiguousarray(x, dtype="<c16").tobytes())
    if is_bool(x):
        return list(np.ascontiguousarray(x, dtype=bool).tobytes())
    if is_strings(x):
        return list(as_numpy(x).tobytes())
    if is_text(x):
        return list(np.ascontiguousarray(x, dtype="<U1").tobytes())
    return list(np.atleast_1d(np.asarray(x, dtype="<f8")).tobytes())


def value_at(block, x):
    """The numbers or complex values in a block, in the shape of x: a NaN may have other bits."""
    if is_strings(x) or is_text(x) or is_bool(x):
        return None
    if isinstance(x, Typed):
        return Typed(np.frombuffer(block, dtype=x.v.dtype)[:x.v.size].reshape(x.v.shape))
    got = np.frombuffer(block, dtype="<c16" if is_complex(x) else "<f8")
    return got.reshape(x.shape) if isinstance(x, np.ndarray) else got[0]


class Workspace(unittest.TestCase):
    def test_bytes_per_variable(self):
        (row,) = [c for c in CASES if c["fn"] == "BYTES"]
        self.assertEqual(row["out"], np.dtype("<f8").itemsize)

    def test_whos(self):
        """whos: the size, MATLAB's class, and the bytes NumPy keeps, numpy.array(v).nbytes."""
        rows = [c for c in CASES if c["fn"] == "whos"]
        bad = []
        for c in rows:
            x = value(c["in"])
            if isinstance(x, (Cell, Struct)):
                want = {"name": "v", "size": f"{x.v.shape[0]}x{x.v.shape[1]}", "bytes": nbytes(x),
                        "kind": "cell" if isinstance(x, Cell) else "struct", "attr": ""}
                if c["out"] != want:
                    bad.append(f"whos({c['in']}) = {c['out']}, NumPy {want}")
                continue
            if isinstance(x, Typed):
                want = {"name": "v", "size": f"{x.v.shape[0]}x{x.v.shape[1]}", "bytes": x.v.nbytes, "kind": x.kind, "attr": ""}
                if c["out"] != want:
                    bad.append(f"whos({c['in']}) = {c['out']}, NumPy {want}")
                continue
            keep = is_text(x) or is_bool(x) or is_complex(x)
            arr = as_numpy(x) if is_strings(x) else np.asarray(x, dtype=None if keep else "<f8")
            arr = np.atleast_2d(arr) if arr.ndim < 2 else arr
            kind = "string" if is_strings(x) else "char" if is_text(x) else "logical" if is_bool(x) else "double"
            want = {"name": "v", "size": f"{arr.shape[0]}x{arr.shape[1]}", "bytes": arr.nbytes, "kind": kind,
                    "attr": "complex" if is_complex(arr) else ""}
            if c["out"] != want:
                bad.append(f"whos({c['in']}) = {c['out']}, NumPy {want}")
        (fn,) = [c for c in CASES if c["fn"] == "whos_fn"]
        if fn["out"] != {"name": "f", "size": "1x1", "bytes": 0, "kind": "function_handle", "attr": ""}:
            bad.append(f"whos of a handle = {fn['out']}")
        report(self, "whos", bad, len(rows) + 1)

    def test_pack(self):
        """A single or integer value sent to the worker and back is the same."""
        rows = [c for c in CASES if c["fn"] == "pack"]
        report(self, "pack", [f"{c['in']} came back as {c['out']}" for c in rows if c["in"] != c["out"]], len(rows))

    def test_steps(self):
        rows = [c for c in CASES if c["fn"] == "steps"]
        bad, steps, vectors = [], 0, 0
        for n, c in enumerate(rows):
            model = Model()
            for (op, name, *x), out in zip(c["in"], c["out"]["steps"]):
                steps += 1
                where = f"case {n}, {op} {name}"
                if op == "set":
                    v = value(x[0])
                    vectors += isinstance(v, np.ndarray)
                    want = model.set(name, v)
                elif op == "remove":
                    want = model.remove(name)
                elif op == "has":
                    want = name in model.values
                elif op == "clear":
                    model.clear()
                    want = None
                else:
                    want = None
                    if vulps(value(out["result"]), model.values[name]):
                        bad.append(f"{where}: get gave {out['result']}, model has {model.values[name]!r}")
                if want is not None and out["result"] != want:
                    bad.append(f"{where}: result {out['result']!r}, model {want!r}")
                st = out["state"]
                if [v["name"] for v in st["list"]] != model.order():
                    bad.append(f"{where}: names {[v['name'] for v in st['list']]}, model {model.order()}")
                    break
                for v in st["list"]:
                    x = model.values[v["name"]]
                    if isinstance(x, (Cell, Struct, Handle)):
                        shape = list(x.v.shape) if isinstance(x, (Cell, Struct)) else [1, 1]
                        rows_ = [v] + v.get("parts", [])
                        tree = list(model.tree(v["name"]))
                        if v.get("more", 0) != max(0, len(tree) - 1 - PARTS):
                            bad.append(f"{where}: {v['name']} leaves {v.get('more')} values out, model holds {len(tree) - 1}")
                        tree = tree[:PARTS + 1]
                        names = [v["name"], *part_names(v["name"], x)][:PARTS + 1]
                        if [v["rows"], v["cols"]] != shape or v["cell"] != isinstance(x, Cell) or v["struct"] != isinstance(x, Struct):
                            bad.append(f"{where}: {v['name']} is {v}, model {x!r}")
                        if [(p["name"], p["address"], p["length"]) for p in rows_] != [(n, at, count(y)) for n, (y, at) in zip(names, tree)]:
                            bad.append(f"{where}: {v['name']} holds {[(p['name'], p['address']) for p in rows_]}, model {names} {tree}")
                        elif any(vulps(value(p["value"]), y) for p, (y, _) in zip(rows_, tree)):
                            bad.append(f"{where}: {v['name']} = {v['value']}, model {x!r}")
                        continue
                    if isinstance(x, Typed):
                        # The class, the place, the value and the bytes of the first value. NaN may have other bits.
                        if [v["rows"], v["cols"], v["length"], v["address"]] != [*x.v.shape, x.v.size, model.address[v["name"]]]:
                            bad.append(f"{where}: {v['name']} is {v}, model {x.v!r}")
                        got = np.frombuffer(bytes(v["bytes"]), dtype=x.v.dtype)
                        if vulps(value(v["value"]), x) or not np.array_equal(got, x.v.reshape(-1)[:1], equal_nan=x.kind == "single"):
                            bad.append(f"{where}: {v['name']} = {v['value']}, bytes {v['bytes']}, model {x.v!r}")
                        continue
                    if [v["rows"], v["cols"]] != list(np.shape(np.atleast_2d(x))):
                        bad.append(f"{where}: {v['name']} is {v['rows']}x{v['cols']}, model {np.shape(x)}")
                    if v["address"] != model.address[v["name"]] or v["length"] != model.length(v["name"]):
                        bad.append(f"{where}: {v['name']} at {v['address']} ({v['length']}), model at "
                                   f"{model.address[v['name']]} ({model.length(v['name'])})")
                    if vulps(value(v["value"]), x):
                        bad.append(f"{where}: {v['name']} = {v['value']}, model {x!r}")
                    first = np.atleast_1d(x).reshape(-1)[:1]
                    if v["string"] != is_strings(x):
                        bad.append(f"{where}: {v['name']} string is {v['string']}, model {x!r}")
                    if is_strings(x):
                        if x.size and v["bytes"] != le_bytes(x)[:4]:
                            bad.append(f"{where}: {v['name']} bytes {v['bytes']}, numpy {le_bytes(x)[:4]}")
                        continue
                    if v["char"] != is_text(x) or v["logical"] != is_bool(x):
                        bad.append(f"{where}: {v['name']} char {v['char']} logical {v['logical']}, model {x!r}")
                    if is_bool(x):
                        if x.size and v["bytes"] != le_bytes(x)[:1]:
                            bad.append(f"{where}: {v['name']} bytes {v['bytes']}, numpy {le_bytes(x)[:1]}")
                        continue
                    # NaN may have other bits; any NaN is fine. A complex value has 16 bytes, each part on its own.
                    if is_complex(x):
                        if x.size and vulps(np.frombuffer(bytes(v["bytes"]), "<c16")[:1], first):
                            bad.append(f"{where}: {v['name']} bytes {v['bytes']}, numpy {le_bytes(first)}")
                    elif first.size and not is_text(x) and np.isnan(first[0]):
                        if not np.isnan(np.frombuffer(bytes(v["bytes"]), "<f8")[0]):
                            bad.append(f"{where}: {v['name']} bytes {v['bytes']} are not NaN")
                    elif v["bytes"] != le_bytes(first):
                        bad.append(f"{where}: {v['name']} bytes {v['bytes']}, numpy {le_bytes(first)}")
                used = sum(width(x) for k in model.values for x, _ in model.tree(k))
                if st["used"] != used or st["size"] != model.size:
                    bad.append(f"{where}: used {st['used']} size {st['size']}, model {used} {model.size}")
            # The whole memory, read by NumPy.
            dump = c["out"]["dump"]
            if len(dump) != model.top:
                bad.append(f"case {n}: dump has {len(dump)} bytes, model {model.top}")
                continue
            memory = np.frombuffer(bytes(dump), dtype="<f8")
            for name, at in model.address.items():
                if at is None:
                    continue
                k = model.length(name)
                x = model.values[name]
                if isinstance(x, (Cell, Struct)):
                    # Follow the addresses from the table to each value, as NumPy follows an object array.
                    def follow(y, where, kids):
                        if where is None:
                            return width(y) == 0
                        block = bytes(dump[where:where + width(y)])
                        if not kids:
                            raw = bytes(le_bytes(y))
                            same = block[:len(raw)] == raw or not vulps(value_at(block, y), y)
                            return same and not any(block[len(raw):])
                        table = np.frombuffer(block, dtype="<u8").tolist()
                        return (table == [NOWHERE if at_ is None else at_ for at_, _ in kids]
                                and all(follow(z, *kid) for z, kid in zip(inside(y), kids)))
                    if not follow(x, at, model.kids[name]):
                        bad.append(f"case {n}: memory of {name} at {at} does not give {x!r}")
                    continue
                if isinstance(x, Typed):
                    # float32 or the integers, row by row, then zeros up to 8 bytes.
                    pad = dump[at + x.v.nbytes: at + model.width(name)]
                    if vulps(value_at(bytes(dump[at: at + x.v.nbytes]), x), x) or any(pad):
                        bad.append(f"case {n}: memory of {name} at {at}, padded with {pad}, is not {x.v!r}")
                    continue
                if is_strings(x):
                    size = model.length(name) * itemsize(x)
                    got = list(dump[at: at + size])
                    pad = dump[at + size: at + model.width(name)]
                    if got != le_bytes(x) or any(pad):
                        bad.append(f"case {n}: memory at {at} is {got} padded with {pad}, {name} is {x!r}")
                    continue
                if is_bool(x):
                    got = np.frombuffer(bytes(dump), dtype=bool, count=k, offset=at).reshape(x.shape)
                    pad = dump[at + k: at + model.width(name)]
                    if vulps(got, x) or any(pad):
                        bad.append(f"case {n}: memory at {at} is {got!r} padded with {pad}, {name} is {x!r}")
                    continue
                if is_text(x):
                    got = np.frombuffer(bytes(dump), dtype="<U1", count=k, offset=at).reshape(x.shape)
                    pad = dump[at + 4 * k: at + model.width(name)]
                    if vulps(got, x) or any(pad):
                        bad.append(f"case {n}: memory at {at} is {got!r} padded with {pad}, {name} is {x!r}")
                    continue
                if is_complex(x):
                    # complex128: each value is its real part then its imaginary part, row by row.
                    got = np.frombuffer(bytes(dump), dtype="<c16", count=k, offset=at).reshape(x.shape)
                    if vulps(got, x):
                        bad.append(f"case {n}: memory at {at} is {got!r}, {name} is {x!r}")
                    continue
                got = memory[at // BYTES: at // BYTES + k]
                want = np.atleast_1d(x).reshape(-1)
                if vulps(got, want):
                    bad.append(f"case {n}: memory at {at} is {got!r}, {name} is {want!r}")
            for at, size in model.free:
                if dump[at:at + size] != [0] * size:
                    bad.append(f"case {n}: freed block at {at} is not zero")
        kind = lambda key: sum(1 for c in rows for op, _, *x in c["in"]  # noqa: E731
                               if op == "set" and isinstance(x[0], dict) and x[0].get(key) is not None)
        report(self, "workspace", bad, steps, f" in {len(rows)} cases, {vectors} matrices ({kind('char')} text, "
                                              f"{kind('strings')} strings, {kind('logical')} logical), every byte as "
                                              "NumPy float64, complex128, bool, <U1 or <Uk")


    def test_fresh(self):
        """touched, list(names), plain, one and put, against a model that keeps each value as the battery wrote it:
        a put changes one number of its list, row by row, and nothing else."""
        rows = [c for c in CASES if c["fn"] == "fresh"]
        names_all = ["a", "b", "c", "x", "y", "z", "ans", "v1", "v2", "long_name_1"]

        def plain(x):
            numbers = isinstance(x, dict) and "data" in x and not any(k in x for k in ("char", "logical", "imag", "typed"))
            return [x["rows"], x["cols"]] if numbers and x["rows"] * x["cols"] else None

        bad, steps, puts, ones, lists, kept = [], 0, 0, 0, 0, 0
        for n, c in enumerate(rows):
            values, touched = {}, set()
            for (op, name, x, y), out in zip(c["in"], c["out"]):
                steps += 1
                where = f"case {n}, {op} {name}"
                if op == "set":
                    values[name] = json.loads(json.dumps(x))
                    touched.add(name)
                elif op == "remove":
                    values.pop(name, None)
                elif op == "clear":
                    values.clear()
                elif op == "put":
                    puts += 1
                    values[name]["data"][x] = y
                    touched.add(name)
                elif op == "one":
                    ones += 1
                    if out["result"] != values[name]["data"][x]:
                        bad.append(f"{where}: place {x} gave {out['result']}, the model has {values[name]['data'][x]}")
                else:
                    lists += 1
                    got = out["result"]
                    if got["names"] != sorted(touched):
                        bad.append(f"{where}: touched gave {got['names']}, the model {sorted(touched)}")
                    if [v[0] for v in got["rows"]] != [v[0] for v in got["all"]] or sorted(v[0] for v in got["all"]) != sorted(values):
                        bad.append(f"{where}: the names of the lists differ from the model")
                        continue
                    for (name_, some), (_, whole) in zip(got["rows"], got["all"]):
                        kept += some is None
                        if (some is None) != (name_ not in touched):
                            bad.append(f"{where}: {name_} came {'with no' if some is None else 'with a'} value, touched is {sorted(touched)}")
                        if some is not None and some != whole:
                            bad.append(f"{where}: {name_} is {some} in the short list and {whole} in the whole one")
                        if whole != values[name_]:
                            bad.append(f"{where}: {name_} is {whole}, the model has {values[name_]}")
                    touched = set()
                want = [plain(values.get(v)) for v in names_all]
                if out["plain"] != want:
                    bad.append(f"{where}: plain gave {out['plain']}, the model {want}")
        report(self, "fresh", bad, steps, f" in {len(rows)} cases: {puts} put, {ones} one, {lists} lists with {kept} values left out")


if __name__ == "__main__":
    unittest.main()
