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
#
# ALISTI_SEED=777 makes the tests read the json files of that seed (run_js.py --seed 777).
# ALISTI_FLOORS=write makes report() write the number of cases of each group to floors.json and not check it.

import atexit
import base64
import json
import os
import struct
import sys
import weakref
from pathlib import Path

import numpy as np

sys.dont_write_bytecode = True
import run_js  # noqa: E402

TESTS = Path(__file__).resolve().parent
SEED = int(os.environ.get("ALISTI_SEED", run_js.SEED))
# The least number of cases of each group that report() prints, by "test file: group".
FLOORS = TESTS / "floors.json"
WRITE_FLOORS = os.environ.get("ALISTI_FLOORS") == "write"


def load(name):
    """The cases that <name>.test.js wrote to <name>.json (made by run_js.py). Stops when the json is missing, was
    made from other files than the present ones, with another seed, or does not hold the cases it counts."""
    path = run_js.folder(SEED) / f"{name}.json"
    again = f"Run python3 alisti/tests/run_js.py {name}" + ("" if SEED == run_js.SEED else f" --seed {SEED}") + "."
    if not path.exists():
        raise SystemExit(f"{path.name} is missing. {again}")
    data = json.loads(path.read_text(encoding="utf-8"))
    if data.get("made_from") != run_js.made_from(name):
        raise SystemExit(f"{path.name} was not made from the present harness.js, {name}.test.js and files of alisti/src/ that it needs. {again}")
    if data.get("seed") != SEED:
        raise SystemExit(f"{path.name} has the seed {data.get('seed')}, not {SEED}. {again}")
    if data.get("count") != len(data["cases"]):
        raise SystemExit(f"{path.name} says {data.get('count')} cases and holds {len(data['cases'])}. {again}")
    return data["cases"]


def unfold(out):
    """What harness.js packed (packer), with each {packed: text} as its list of numbers."""
    seen = []

    def walk(x):
        if isinstance(x, list):
            return [walk(v) for v in x]
        if not isinstance(x, dict):
            return x
        if x.keys() != {"packed"}:
            return {k: walk(v) for k, v in x.items()}
        text = x["packed"]
        if text.startswith("#"):
            return seen[int(text[1:])]
        if text.startswith("="):
            seen.append(np.frombuffer(base64.b64decode(text[1:], validate=True), dtype="<f8").tolist())
        else:
            seen.append([float(t) for t in text.split()])
        return seen[-1]
    return walk(out)


def dec(text):
    """A number written by harness.js (shortest decimal, nan, inf, -inf, -0) as a NumPy double."""
    return np.float64(float(text))


class Handle:
    """A function handle: text is how it was written."""

    def __init__(self, text):
        self.text = text


class Cell:
    """A cell array: v is a 2-D NumPy object array of values of any kind."""

    def __init__(self, v):
        self.v = v


class Typed:
    """A single or integer array: v is a 2-D NumPy array of float32 or int8 to uint64, and kind its class in MATLAB."""

    def __init__(self, v):
        self.v = v

    @property
    def kind(self):
        return "single" if self.v.dtype == np.float32 else self.v.dtype.name


class ExceptionFields(list):
    """The fields of the value of catch err. A struct with this list is of MATLAB's class MException."""

    def __init__(self):
        super().__init__(["identifier", "message", "cause", "stack", "Correction"])


TF = ["Numerator", "Denominator", "Ts"]
SS = ["A", "B", "C", "D", "Ts"]


class SystemFields(list):
    """TF or SS, the fields of a control system. A struct with this list is of MATLAB's class tf or ss."""


class Ref:
    """An object of a plot. A thing of the figures holds it while it is there (handles_ref.py). id: the number that an array of double keeps."""

    made = weakref.WeakSet()
    count = 0

    def __init__(self, kind):
        Ref.count += 1
        self.kind, self.id = kind, Ref.count + 0.5
        Ref.made.add(self)


HOLE = Ref("placeholder")  # what gobjects(1) has


class ObjectFields(list):
    """["ref"], the field of an array of objects of plots."""


class Struct:
    """A struct array: fields, the names in order, and v, a 2-D NumPy object array of dicts with those keys."""

    def __init__(self, fields, v):
        self.fields, self.v = fields if isinstance(fields, (ExceptionFields, SystemFields, ObjectFields)) else list(fields), v


def objects(rows, cols, items):
    """A rows×cols object array with these items row by row, each kept whole, also when it is an array."""
    out = np.empty(rows * cols, dtype=object)
    for k, x in enumerate(items):
        out[k] = x
    return out.reshape(rows, cols)


def value(out):
    """A value written by harness.js: a number; a list of numbers (a 1-D float64 array); a matrix as
    {rows, cols, data}, a 2-D float64 array; a complex array, {rows, cols, data, imag}, a 2-D complex128 array;
    text, a 2-D <U1 array with one letter in each place; a logical array, a 2-D bool array; or a string array, a 2-D
    object array of str, None for <missing>. A cell array is a Cell, a struct array a Struct and a handle a Handle."""
    if isinstance(out, dict) and "cells" in out:
        return Cell(objects(out["rows"], out["cols"], [value(x) for x in out["cells"]]))
    if isinstance(out, dict) and "objects" in out:
        # An array of objects: the type of each one. Which one it is stays in its workspace.
        return Struct(ObjectFields(["ref"]), objects(out["rows"], out["cols"], [{"ref": Ref(kind)} for kind in out["objects"]]))
    if isinstance(out, dict) and "records" in out:
        recs = [dict(zip(out["fields"], [value(x) for x in rec], strict=True)) for rec in out["records"]]
        return Struct(ExceptionFields() if out.get("exception") else SystemFields(out["fields"]) if "system" in out else out["fields"], objects(out["rows"], out["cols"], recs))
    if isinstance(out, dict) and "typed" in out:
        kind = out["typed"]
        # The digits of an integer as they are: a double would lose those past 2^53.
        items = np.array([float(t) for t in out["data"]], dtype=np.float32) if kind == "single" else np.array([int(t) for t in out["data"]], dtype=kind)
        return Typed(items.reshape(out["rows"], out["cols"]))
    if isinstance(out, dict) and "fn" in out:
        return Handle(out["fn"])
    if isinstance(out, dict) and "strings" in out:
        return np.array(out["strings"], dtype=object).reshape(out["rows"], out["cols"])
    if isinstance(out, dict) and out.get("char"):
        letters = [chr(int(t)) for t in out["data"]]
        return np.array(letters, dtype="<U1").reshape(out["rows"], out["cols"])
    if isinstance(out, dict) and out.get("logical"):
        return np.array([float(t) for t in out["data"]], dtype=np.float64).astype(bool).reshape(out["rows"], out["cols"])
    if isinstance(out, dict) and "imag" in out:
        z = np.empty(len(out["data"]), dtype=np.complex128)
        z.real = [float(t) for t in out["data"]]
        z.imag = [float(t) for t in out["imag"]]
        return z.reshape(out["rows"], out["cols"])
    if isinstance(out, dict) and "data" in out:
        return np.array([float(t) for t in out["data"]], dtype=np.float64).reshape(out["rows"], out["cols"])
    if isinstance(out, list):
        return np.array([float(t) for t in out], dtype=np.float64)
    return dec(out)


def tidy(x):
    """A NumPy result as Alisti keeps it, as in MATLAB: every array has two dimensions (a 1-D array is a row), and a
    1×1 array is its number."""
    x = np.asarray(x, dtype=np.float64)
    if x.ndim == 0:
        return np.float64(x)
    if x.ndim == 1:
        x = x.reshape(1, -1)
    if x.shape == (1, 1):
        return np.float64(x[0, 0])
    return x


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


def ulps32(a, b):
    """ulps for two singles: the distance in ULP of float32."""
    if np.isnan(a) or np.isnan(b):
        return 0 if np.isnan(a) and np.isnan(b) else float("inf")
    if a == b:
        return 0 if np.signbit(a) == np.signbit(b) else float("inf")
    i, j = (int(np.float32(x).view(np.int32)) for x in (a, b))
    return abs((i if i >= 0 else -(i & 0x7FFFFFFF)) - (j if j >= 0 else -(j & 0x7FFFFFFF)))


def vulps(a, b):
    """ulps for numbers or vectors: the largest over the values. Infinity when one is a vector and the other is not,
    or the lengths differ. Text must be the same letters, else infinity. Cells and structs need the same shape and the
    same fields in the same order; then the largest over what they hold. Handles need the same text. Integer arrays need the same
    class and the same values; for single the distance is in ULP of single."""
    if isinstance(a, Typed) or isinstance(b, Typed):
        if not (isinstance(a, Typed) and isinstance(b, Typed)) or a.v.dtype != b.v.dtype or a.v.shape != b.v.shape:
            return float("inf")
        if a.kind != "single":
            return 0 if np.array_equal(a.v, b.v) else float("inf")
        return max((ulps32(x, y) for x, y in zip(a.v.flat, b.v.flat)), default=0)
    if isinstance(a, (Cell, Struct, Handle)) or isinstance(b, (Cell, Struct, Handle)):
        if isinstance(a, Handle) and isinstance(b, Handle):
            return 0 if a.text == b.text else float("inf")
        if isinstance(a, Cell) and isinstance(b, Cell) and a.v.shape == b.v.shape:
            return max((vulps(x, y) for x, y in zip(a.v.flat, b.v.flat)), default=0)
        if isinstance(getattr(a, "fields", None), ObjectFields) and isinstance(getattr(b, "fields", None), ObjectFields):
            return 0 if a.v.shape == b.v.shape and all(x["ref"].kind == y["ref"].kind for x, y in zip(a.v.flat, b.v.flat)) else float("inf")
        if isinstance(a, Struct) and isinstance(b, Struct) and a.v.shape == b.v.shape and a.fields == b.fields and type(a.fields) is type(b.fields):
            return max((vulps(x[f], y[f]) for x, y in zip(a.v.flat, b.v.flat) for f in a.fields), default=0)
        return float("inf")
    av, bv = isinstance(a, np.ndarray), isinstance(b, np.ndarray)
    if av != bv:
        return float("inf")
    if av and "O" in (a.dtype.kind, b.dtype.kind):
        # Strings as UTF-16, as JavaScript keeps them: a pair of surrogates is the same as its letter.
        units = lambda s: s if s is None else s.encode("utf-16-le", "surrogatepass")  # noqa: E731
        same = (a.dtype.kind == b.dtype.kind and a.shape == b.shape
                and all(units(x) == units(y) for x, y in zip(a.flat, b.flat)))
        return 0 if same else float("inf")
    if av and "b" in (a.dtype.kind, b.dtype.kind):
        # Logical arrays: the same shape and the same values, and both logical.
        return 0 if a.dtype.kind == b.dtype.kind and a.shape == b.shape and np.array_equal(a, b) else float("inf")
    if av and "U" in (a.dtype.kind, b.dtype.kind):
        return 0 if a.dtype.kind == b.dtype.kind and a.shape == b.shape and np.array_equal(a, b) else float("inf")
    if av and "c" in (a.dtype.kind, b.dtype.kind):
        # Complex arrays: both complex, the same shape, and each part within the ULPs.
        if a.dtype.kind != b.dtype.kind or a.shape != b.shape:
            return float("inf")
        return max((max(ulps(x.real, y.real), ulps(x.imag, y.imag)) for x, y in zip(a.reshape(-1), b.reshape(-1))), default=0)
    if not av:
        return ulps(a, b)
    if a.shape != b.shape:
        return float("inf")
    return max((ulps(x, y) for x, y in zip(a.reshape(-1), b.reshape(-1))), default=0)


def largest(values):
    """The largest of these numbers, and infinity when one of them is NaN. Python's max keeps or drops a NaN by its
    place in the list, so a NaN in an answer would pass a check written with max."""
    out = 0.0
    for v in values:
        if v != v:
            return float("inf")
        if v > out:
            out = v
    return out


_floors = json.loads(FLOORS.read_text(encoding="utf-8")) if FLOORS.exists() else {}
_seen = {}


def _write_floors():
    """Writes the groups this run reported. A group of the same test files that was not reported is dropped."""
    files = {k.split(": ", 1)[0] for k in _seen}
    kept = {k: v for k, v in (json.loads(FLOORS.read_text(encoding="utf-8")) if FLOORS.exists() else {}).items()
            if k.split(": ", 1)[0] not in files}
    FLOORS.write_text(json.dumps(dict(sorted({**kept, **_seen}.items())), indent=1, ensure_ascii=False) + "\n", encoding="utf-8")


if WRITE_FLOORS:
    atexit.register(_write_floors)


def report(test, name, failures, total, extra=""):
    """Fails the test with the first failures, or when the group has fewer cases than floors.json says, or no line
    there. Else prints a one-line summary. So a group that loses its cases, or a battery that stops early, is seen.
    With another seed the number of cases of a group moves, and half the floor is enough."""
    if failures:
        shown = "\n".join(f"  {f}" for f in failures[:25])
        test.fail(f"{name}: {len(failures)} of {total} cases differ from the reference\n{shown}")
    key = f"{Path(sys.modules[type(test).__module__].__file__).stem}: {name}"
    if WRITE_FLOORS:
        _seen[key] = total
    elif key not in _floors:
        test.fail(f"{name}: no line for this group in floors.json. Run this test with ALISTI_FLOORS=write and read the diff.")
    else:
        least = _floors[key] if SEED == run_js.SEED else _floors[key] // 2
        if total < least:
            test.fail(f"{name}: {total} cases, and floors.json asks for {least}. If the cases were taken out on purpose, "
                      "run this test with ALISTI_FLOORS=write and read the diff.")
    print(f"\n{name}: {total} cases match{extra}", end="")
