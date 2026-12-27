#!/usr/bin/env python3
"""
  Alisti Session Reference

  Copyright (c) 2026, Augusto Damasceno.
  All rights reserved.

  SPDX-License-Identifier: BSD-2-Clause
"""

__author__ = "Augusto Damasceno"
__version__ = "0.1"
__copyright__ = "Copyright (c) 2026, Augusto Damasceno."
__license__ = "BSD-2-Clause"

# A second implementation of alisti/src/session.js, the session of the page as JSON data, written from its rules and
# not from its code. test_session.py checks session.js against it, case by case.
#
# A value of a plot here: a float, a str, a bool, None, UNDEFINED, a list, a dict, or Typed(kind, [floats]) for an
# array of numbers of one type. JSON data: what json.loads gives.

import math
import re
import struct

APP = "alisti-session"
VERSION = 1
MAX_BYTES = 5 * 1024 * 1024
MAX_PLOTS = 40
MAX_FILES = 12
MAX_FILE = 1024 * 1024
MAX_DEPTH = 16
MAX_NODES = 2000000
MAX_TEXT = 10000
MAX_WORD = 200
MAX_KEY = 60
MAX_SIDE = 50
WORDS = ("NaN", "Inf", "-Inf", "-0")
ARRAYS = ("f64", "f32", "i8", "u8", "i16", "u16", "i32", "u32")
BAD_KEYS = ("__proto__", "constructor", "prototype")
TEXT = ("title", "xlabel", "ylabel", "zlabel", "legend", "name", "names", "label", "labels", "text")
CALLS = ("var", "rgb", "rgba", "hsl", "hsla", "color-mix")
SAFE = re.compile(r"[A-Za-z0-9_ #(),.%:+*^<>=|-]*")
CALL = re.compile(r"([A-Za-z0-9_-]*)\(")
NAME = re.compile(r"[^\x00-\x1f\x7f/\\]{1,100}")
DATE = re.compile(r"[0-9]{4}-[0-9]{2}-[0-9]{2}T[0-9]{2}:[0-9]{2}:[0-9]{2}\.[0-9]{3}Z")


class Undefined:
    def __repr__(self):
        return "UNDEFINED"


UNDEFINED = Undefined()


class Typed:
    def __init__(self, kind, values):
        self.kind, self.values = kind, values


def units(s):
    """The length of a text as JavaScript counts it, in UTF-16 units."""
    return len(s.encode("utf-16-le", "surrogatepass")) // 2


def from_hex(h):
    return struct.unpack(">d", bytes.fromhex(h))[0]


def to_hex(x):
    return "7ff8000000000000" if math.isnan(x) else struct.pack(">d", x).hex()


def build(d):
    """The value of a description that session.test.js wrote."""
    if "n" in d:
        return from_hex(d["n"])
    if "s" in d:
        return d["s"]
    if "b" in d:
        return d["b"]
    if "z" in d:
        return None
    if "u" in d:
        return UNDEFINED
    if "a" in d:
        return [build(x) for x in d["a"]]
    if "t" in d:
        return Typed(d["t"], [from_hex(h) for h in d["h"]])
    return {k: build(v) for k, v in d["o"]}


def describe(v):
    if v is UNDEFINED:
        return {"u": 0}
    if v is None:
        return {"z": 0}
    if isinstance(v, bool):
        return {"b": v}
    if isinstance(v, (int, float)):
        return {"n": to_hex(float(v))}
    if isinstance(v, str):
        return {"s": v}
    if isinstance(v, list):
        return {"a": [describe(x) for x in v]}
    if isinstance(v, Typed):
        return {"t": v.kind, "h": [to_hex(float(x)) for x in v.values]}
    return {"o": [[k, describe(x)] for k, x in v.items()]}


def word(x):
    """The text of a number that JSON does not keep, or None."""
    if math.isnan(x):
        return "NaN"
    if math.isinf(x):
        return "Inf" if x > 0 else "-Inf"
    return "-0" if x == 0 and math.copysign(1, x) < 0 else None


def unword(w):
    return {"NaN": math.nan, "Inf": math.inf, "-Inf": -math.inf, "-0": -0.0}[w]


def encode(v):
    if v is UNDEFINED:
        return {"$": "undefined"}
    if v is None or isinstance(v, (bool, str)):
        return v
    if isinstance(v, float):
        w = word(v)
        return {"$": w} if w else v
    if isinstance(v, list):
        return [encode(x) for x in v]
    if isinstance(v, Typed):
        return {"$": v.kind, "v": [word(x) or x for x in v.values]}
    return {k: encode(x) for k, x in v.items()}


def decode(j):
    if isinstance(j, list):
        return [decode(x) for x in j]
    if isinstance(j, bool) or j is None or isinstance(j, str):
        return j
    if isinstance(j, (int, float)):
        return float(j)
    if "$" in j:
        # Only what encode writes, as session.js: any other mark is a TypeError.
        tag = j["$"]
        if isinstance(tag, str) and (tag == "undefined" or tag in WORDS):
            if len(j) != 1:
                raise TypeError("session: a mark that is not one")
            return UNDEFINED if tag == "undefined" else unword(tag)
        if not isinstance(tag, str) or tag not in ARRAYS or len(j) != 2 or not isinstance(j.get("v"), list):
            raise TypeError("session: a mark that is not one")

        def number(x):
            if isinstance(x, str) and x in WORDS:
                return unword(x)
            if isinstance(x, bool) or not isinstance(x, (int, float)) or not math.isfinite(x):
                raise TypeError("session: a mark that is not one")
            return float(x)
        return Typed(tag, [number(x) for x in j["v"]])
    return {k: decode(x) for k, x in j.items() if k not in BAD_KEYS}


def safe(s):
    """A word of a plot: its signs cannot end a CSS value, and the only calls it holds are colors."""
    if not isinstance(s, str) or units(s) > MAX_WORD or not SAFE.fullmatch(s):
        return False
    return all(m.group(1).lower() in CALLS for m in CALL.finditer(s))


def number(x):
    return isinstance(x, (int, float)) and not isinstance(x, bool)


def sound(j, text, depth, budget):
    """Whether JSON data is what encode writes. budget: a list with the values that may still be read."""
    budget[0] -= 1
    if budget[0] < 0 or depth > MAX_DEPTH:
        return False
    if j is None or isinstance(j, bool):
        return True
    if number(j):
        return math.isfinite(j)
    if isinstance(j, str):
        return units(j) <= MAX_TEXT if text else safe(j)
    if isinstance(j, list):
        return all(sound(x, text, depth + 1, budget) for x in j)
    if "$" in j:
        tag = j["$"]
        if isinstance(tag, str) and (tag == "undefined" or tag in WORDS):
            return len(j) == 1
        if not isinstance(tag, str) or tag not in ARRAYS or len(j) != 2 or not isinstance(j.get("v"), list):
            return False
        budget[0] -= len(j["v"])
        return budget[0] >= 0 and all(math.isfinite(x) if number(x) else isinstance(x, str) and x in WORDS for x in j["v"])
    for key, value in j.items():
        if units(key) > MAX_KEY or key.startswith("$") or key in BAD_KEYS or not sound(value, text or key in TEXT, depth + 1, budget):
            return False
    return True


def whole(x, lo, hi):
    return number(x) and math.isfinite(x) and x == int(x) and lo <= x <= hi


LISTS = ("series", "texts", "crosses")
FLAGS = ("logx", "logy", "logz", "off", "reverse", "polar", "pie", "yy", "hold")
WORDS_OF = ("title", "xlabel", "ylabel", "zlabel")
GROUPS = ("limits", "ticks", "names", "right")


def assigns(memory):
    """Whether every statement of the variables of a session is name = value: nothing else may run when it opens."""
    import oracle
    try:
        body, functions = oracle.program(memory)
    except (oracle.ProgramError, oracle.EngineError, RecursionError):
        return False
    if functions:
        return False
    for node in body:
        if node[0] != "stmt":
            return False
        tree = node[1][1] if node[1][0] == "quiet" else node[1]
        if tree[0] != "set":
            return False
    return True


def group(v):
    return isinstance(v, dict) and "$" not in v


def numbers(v):
    """Where a series keeps numbers: a list, an array of one type, or nothing."""
    if v is None or isinstance(v, list):
        return True
    return isinstance(v, dict) and isinstance(v.get("$"), str) and (v["$"] == "undefined" or v["$"] in ARRAYS)


def shaped(a):
    """Whether the axes of a plot have the parts the page reads before it draws, each of its kind."""
    if not isinstance(a.get("series"), list):
        return False
    for key in LISTS:
        if key in a and not (isinstance(a[key], list) and all(group(x) for x in a[key])):
            return False
    for sr in a["series"]:
        if not isinstance(sr.get("kind"), str) or any(key in sr and not numbers(sr[key]) for key in ("x", "y")):
            return False
    if any(key in a and not isinstance(a[key], bool) for key in FLAGS):
        return False
    if any(key in a and not isinstance(a[key], str) for key in WORDS_OF):
        return False
    if any(key in a and not group(a[key]) for key in GROUPS):
        return False
    if "view" in a and a["view"] is not None:
        if not (isinstance(a["view"], list) and len(a["view"]) == 2):
            return False
    return True


def check(raw, nodes=MAX_NODES):
    def fail(error):
        return {"ok": False, "error": error}

    if not isinstance(raw, dict) or raw.get("app") != APP or not whole(raw.get("v"), 1, math.inf):
        return fail("form")
    if raw["v"] > VERSION:
        return fail("newer")
    saved = raw.get("saved")
    session = {"app": APP, "v": VERSION, "saved": saved if isinstance(saved, str) and DATE.fullmatch(saved) else ""}
    if isinstance(raw.get("layout"), dict):
        session["layout"] = raw["layout"]
    if "memory" in raw:
        memory = raw["memory"]
        if not isinstance(memory, str) or units(memory) > MAX_BYTES or "\0" in memory or not assigns(memory):
            return fail("memory")
        session["memory"] = memory
    if "files" in raw:
        files = raw["files"]
        if not isinstance(files, dict) or not isinstance(files.get("list"), list) or not 1 <= len(files["list"]) <= MAX_FILES:
            return fail("files")
        out = []
        for f in files["list"]:
            if not isinstance(f, dict) or not isinstance(f.get("name"), str) or not NAME.fullmatch(f["name"]):
                return fail("files")
            if not isinstance(f.get("text"), str) or units(f["text"]) > MAX_FILE or "\0" in f["text"]:
                return fail("files")
            out.append({"name": f["name"], "text": f["text"]})
        active = files.get("active")
        session["files"] = {"active": active if whole(active, 0, len(out) - 1) else 0, "list": out}
    if "plots" in raw:
        plots = raw["plots"]
        if not isinstance(plots, dict) or not isinstance(plots.get("list"), list) or len(plots["list"]) > MAX_PLOTS:
            return fail("plots")
        budget = [nodes]
        numbers, out = [], []
        for p in plots["list"]:
            if not isinstance(p, dict) or not whole(p.get("n"), 1, 999) or p["n"] in numbers:
                return fail("plots")
            if not whole(p.get("rows"), 1, MAX_SIDE) or not whole(p.get("cols"), 1, MAX_SIDE) or not whole(p.get("place"), 1, p["rows"] * p["cols"]):
                return fail("plots")
            numbers.append(p["n"])
            if not isinstance(p.get("chart"), bool) or not isinstance(p.get("sgtitle"), str) or units(p["sgtitle"]) > MAX_TEXT:
                return fail("plots")
            if not isinstance(p.get("axes"), list) or len(p["axes"]) > p["rows"] * p["cols"]:
                return fail("plots")
            for part in ("sgtitleStyle", "cmap", "map"):
                if part not in p or not sound(p[part], False, 0, budget):
                    return fail("plots")
            places, axes = [], []
            for pair in p["axes"]:
                if not isinstance(pair, list) or len(pair) != 2 or not whole(pair[0], 1, p["rows"] * p["cols"]) or pair[0] in places:
                    return fail("plots")
                if not isinstance(pair[1], dict) or "$" in pair[1] or not sound(pair[1], False, 0, budget) or not shaped(pair[1]):
                    return fail("plots")
                places.append(pair[0])
                axes.append([pair[0], pair[1]])
            out.append({"n": p["n"], "rows": p["rows"], "cols": p["cols"], "place": p["place"], "chart": p["chart"], "sgtitle": p["sgtitle"],
                        "sgtitleStyle": p["sgtitleStyle"], "cmap": p["cmap"], "map": p["map"], "axes": axes})
        current = plots.get("current")
        session["plots"] = {"current": current if whole(current, 1, 999) and current in numbers else None, "hold": plots.get("hold") is True, "list": out}
    return {"ok": True, "session": session}
