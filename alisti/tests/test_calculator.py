#!/usr/bin/env python3
"""
  Alisti Calculator Tests

  Copyright (c) 2026, Augusto Damasceno.
  All rights reserved.

  SPDX-License-Identifier: BSD-2-Clause
"""

__author__ = "Augusto Damasceno"
__version__ = "0.1"
__copyright__ = "Copyright (c) 2026, Augusto Damasceno."
__license__ = "BSD-2-Clause"

# Checks alisti/src/calculator.js, the RPN calculator of the page, from calculator.json.
#
# 1. A calculator written here in Python takes each key from the state that the page had before it. What moves on the
#    stack must be the same, bit for bit. What an operation computes is checked as any line of the command line is
#    (test_engine.py): against the reference, with the limits of the functions that the line calls.
# 2. HAND has sessions with their results worked out by hand, so a wrong line in LINES does not pass unseen.
# 3. The text of a number is made again from its exact decimal value.
# 4. What the browser keeps gives the same state back, and data that is not right leaves that part as at the start.

import json
import math
import re
import unittest
from decimal import ROUND_HALF_UP, Context, Decimal

import numpy as np

import oracle
import test_engine as te
from common import dec, load, report, ulps, value

CASES = load("calculator")
MOST, STEPS, LONG = 100, 100, 32
DEGREES = " * (180 / pi)"

# The line of each key, for radians and for degrees.
LINES = {k: (v, v) for k, v in {
    "add": "y + x", "sub": "y - x", "mul": "y * x", "div": "y / x", "sqrt": "sqrt(x)", "sq": "x ^ 2", "pow": "y ^ x",
    "root": "nthroot(y, x)", "inv": "1 / x", "abs": "abs(x)", "ln": "log(x)", "exp": "exp(x)", "log": "log10(x)",
    "alog": "10 ^ x", "log2": "log2(x)", "alog2": "2 ^ x", "fact": "factorial(x)", "gamma": "gamma(x)",
    "ncr": "nchoosek(y, x)", "npr": "nchoosek(y, x) * factorial(x)", "mod": "mod(y, x)", "gcd": "gcd(y, x)",
    "hypot": "hypot(y, x)", "percent": "y * x / 100", "round": "round(x)", "floor": "floor(x)", "pi": "pi",
    "e": "exp(1)", "i": "complex(0, 1)", **{f: f"{f}(x)" for f in ("sinh", "cosh", "tanh", "asinh", "acosh", "atanh")},
}.items()}
LINES |= {f: (f"{f}(x)", f"{f}d(x)") for f in ("sin", "cos", "tan")}
LINES |= {f: (f"{f}(x)", f"{f}(x){DEGREES}") for f in ("asin", "acos", "atan")}
LINES["atan2"] = ("atan2(y, x)", f"atan2(y, x){DEGREES}")
MOVES = ["dot", "eex", "neg", "back", "enter", "drop", "clear", "swap", "down", "up", "last", "undo", "redo", "angle", "shown"]

# Keys, and what is on the stack after them, or the error of the last key.
HAND = {
    "3 enter 4 add": [7], "2 enter 3 enter 4 mul add": [14], "10 enter 4 sub": [6], "2 enter 10 pow": [1024], "27 enter 3 root": [3],
    "5 fact": [120], "5 enter 2 ncr": [10], "5 enter 2 npr": [20], "angle 3 0 sin": [0.5], "angle 9 0 cos": [0], "200 enter 10 percent": [200, 20],
    "200 enter 10 percent add": [220], "7 enter 3 mod": [1], "12 enter 18 gcd": [6], "3 enter 4 hypot": [5], "1 enter 2 enter 3 down": [3, 1, 2],
    "1 enter 2 enter 3 up": [2, 3, 1], "1 enter 2 swap": [2, 1], "1 swap": {"few": 2}, "add": {"few": 2}, "1 add": {"few": 2}, "last": {"none": True},
    "3 enter 4 add last": [7, 4], "3 enter 4 add undo undo": [3], "0 inv": [math.inf], "1 0 0 0 log": [3], "8 log2": [3], "1 0 alog2": [1024],
    "angle 1 enter 1 atan2": [45], "2 dot 5 round": [3], "2 dot 5 neg floor": [-3], "1 enter 2 drop": [1], "1 2 back": [1], "3 gamma": [2],
}


def said(text):
    """The keys of a line of HAND: a number of several digits is one key for each."""
    return [k for w in text.split() for k in (w if w.isdigit() else [w])]


def js_text(x):
    """A double as JavaScript writes it: the shortest digits, with an exponent from 1e21 up and from 1e-7 down."""
    if math.isnan(x):
        return "nan"
    if math.isinf(x):
        return "inf" if x > 0 else "-inf"
    if x == 0:
        return "-0" if math.copysign(1, x) < 0 else "0"
    digits, e = np.format_float_scientific(abs(x), unique=True, trim="-").split("e")
    d, n = digits.replace(".", ""), int(e) + 1
    if len(d) <= n <= 21:
        body = d.ljust(n, "0")
    elif 0 < n <= 21:
        body = f"{d[:n]}.{d[n:]}"
    elif -6 < n <= 0:
        body = f"0.{'0' * -n}{d}"
    else:
        body = d[0] + (f".{d[1:]}" if len(d) > 1 else "") + f"e{n - 1:+d}"
    return ("-" if x < 0 else "") + body


def twelve(x):
    """The 12 digits nearest to |x| and the power of ten of the first one. A tie goes up, as in JavaScript."""
    _, digits, e = Context(prec=12, rounding=ROUND_HALF_UP, Emin=-9999, Emax=9999).create_decimal(abs(Decimal(float(x)))).as_tuple()
    return "".join(map(str, digits)).ljust(12, "0"), e + len(digits) - 1


def shown_text(x, shown):
    """std and eng show -0 as 0. all shows it as it is, as the command line does."""
    if x == 0 and shown != "all":
        return "0"
    if shown == "all" or x == 0 or not math.isfinite(x):
        return js_text(x)
    d, e = twelve(x)
    sign = "-" if x < 0 else ""
    if shown == "std":
        return js_text(float(f"{sign}{d[0]}.{d[1:]}e{e}"))
    three = e // 3 * 3
    at = e - three + 1
    body = f"{d[:at]}.{d[at:]}".rstrip("0").rstrip(".")
    return f"{sign}{body}" + (f"e{three:+d}" if three else "")


def typed(entry, key):
    """The number being typed after one more key."""
    front, e, power = entry.partition("e")
    if key == "neg":
        if e:
            return f"{front}e{power[1:] if power.startswith('-') else '-' + power}"
        return front[1:] if front.startswith("-") else "-" + front
    if len(entry) >= LONG or (key == "dot" and (e or "." in front)) or (key == "eex" and e):
        return entry
    if key in ("dot", "eex"):
        return {"dot": (entry or "0") + ".", "eex": (entry or "1") + "e"}[key]
    return entry[:-1] + key if entry in ("0", "-0") else entry + key


class Calc:
    """The state the page has, with the steps of undo. A number is what harness.js wrote: text, or a dict for a complex."""

    def __init__(self):
        self.now = {"stack": [], "entry": "", "last": None, "angle": "rad", "shown": "std"}
        self.past, self.next = [], []

    def want(self, key):
        """(state, error, done): the state after the key, done: how it moves the steps of undo. A place of the stack is
        a number as the page wrote it, a float that was typed, or (line, names) for what the page has to compute."""
        now = self.now
        stack, entry = now["stack"], now["entry"]
        put = isinstance(key, dict)
        step = lambda **new: ({**now, "entry": "", **new}, None, "step")  # noqa: E731
        stay = lambda error=None: (now, error, None)  # noqa: E731
        full = {"full": MOST}
        if not put and (key.isdigit() or key in ("dot", "eex") or (key == "neg" and entry)):
            return stay(full) if not entry and len(stack) >= MOST else ({**now, "entry": typed(entry, key)}, None, None)
        if key == "back" and entry:
            return {**now, "entry": "" if entry[:-1] == "-" else entry[:-1]}, None, None
        if key == "angle":
            return {**now, "angle": "deg" if now["angle"] == "rad" else "rad"}, None, None
        if key == "shown":
            return {**now, "shown": {"std": "eng", "eng": "all", "all": "std"}[now["shown"]]}, None, None
        if key == "undo" and entry:
            return {**now, "entry": ""}, None, None
        if key in ("undo", "redo"):
            steps = self.past if key == "undo" else self.next
            return ({**now, **steps[-1]}, None, key) if steps else stay()
        all_ = stack + ([float(re.sub("e-?$", "", entry))] if entry else [])
        n = len(all_)
        if put:
            v = key["put"]
            return stay(full) if n >= MOST else step(stack=all_ + [v if isinstance(v, str) else {"rows": 1, "cols": 1, "data": v[:1], "imag": v[1:]}])
        if key == "clear":
            return step(stack=[]) if n else stay()
        if key == "enter" and entry:
            return step(stack=all_)
        if key == "last":
            return stay({"none": True}) if now["last"] is None else stay(full) if n >= MOST else step(stack=all_ + [now["last"]])
        needs = {"enter": 1, "back": 1, "drop": 1, "swap": 2, "down": 1, "up": 1, "neg": 1}.get(key)
        if needs:
            if n < needs:
                return stay({"few": needs})
            if key == "enter" and n >= MOST:
                return stay(full)
            return step(stack={"enter": all_ + all_[-1:], "back": all_[:-1], "drop": all_[:-1], "swap": all_[:-2] + all_[:-3:-1],
                               "down": all_[-1:] + all_[:-1], "up": all_[1:] + all_[:1], "neg": all_[:-1] + [("-x", all_[-1:])]}[key])
        line = LINES[key][now["angle"] == "deg"]
        needs = 2 if re.search(r"\by\b", line) else 1 if re.search(r"\bx\b", line) else 0
        if n < needs:
            return stay({"few": needs})
        if not needs and n >= MOST:
            return stay(full)
        rest = all_[:n - needs + (key == "percent")]
        return step(stack=rest + [(line, all_[n - needs:])], last=all_[-1] if needs else now["last"])

    def take(self, state, done):
        """The page's state after the key becomes the one the next key starts from."""
        before = {k: self.now[k] for k in ("stack", "entry", "last")}
        if done == "step":
            self.past, self.next = (self.past + [before])[-STEPS:], []
        elif done == "undo":
            self.past, self.next = self.past[:-1], self.next + [before]
        elif done == "redo":
            self.past, self.next = self.past + [before], self.next[:-1]
        self.now = {k: state[k] for k in self.now}


def plain(v):
    """A number of the page or a typed one, as a value for oracle.py."""
    return np.float64(v) if isinstance(v, float) else value(v)


def differs(got, want):
    """Why a place of the stack is not what it must be, or None."""
    if isinstance(want, tuple):
        line, args = want
        names = dict(zip(("x",) if len(args) == 1 else ("y", "x"), map(plain, args))) if args else {}
        node = oracle.tree(line)
        with np.errstate(all="ignore"):
            # nthroot with an n that is not whole may be 1 ULP off, as in test_functions.py.
            loose = line.startswith("nthroot") and not oracle.is_complex(names["x"]) and names["x"] % 1 != 0
            return te.check(f"{line} {names}", got, te.expected(node, names), node, int(loose))
    if isinstance(want, float):
        return None if isinstance(got, str) and ulps(dec(got), want) == 0 else f"js {got!r}, typed {want!r}"
    return None if got == want else f"js {got!r}, expected {want!r}"


def failure(got, want, error):
    """Why the state after a key is not what it must be, or None. The page may stop at an operation with an error."""
    stop = got["error"] and got["error"].get("engine")
    new = [w for w in want["stack"] if isinstance(w, tuple)]
    if stop:
        return differs(stop, new[0]) if new else f"error {stop!r}, expected {error!r}"
    if got["error"] != error:
        return f"error {got['error']!r}, expected {error!r}"
    if got.get("changed"):
        return "the state before the key changed"
    for part in ("entry", "angle", "shown"):
        if got[part] != want[part]:
            return f"{part} {got[part]!r}, expected {want[part]!r}"
    if len(got["stack"]) != len(want["stack"]):
        return f"{len(got['stack'])} numbers on the stack, expected {len(want['stack'])}"
    return next((why for g, w in zip([*got["stack"], got["last"]], [*want["stack"], want["last"]]) if (why := differs(g, w))), None)


def of(fn):
    return [c for c in CASES if c["fn"] == fn]


def opened(text):
    """What open gives for data that the browser kept."""
    state = {"stack": [], "entry": "", "last": None, "angle": "rad", "shown": "std"}
    data = None if text is None else json.loads(text)
    if not isinstance(data, (dict, list)):
        return state
    data = data if isinstance(data, dict) else {}

    def real(t):
        if t in ("nan", "inf", "-inf"):
            return t
        return js_text(float(t)) if isinstance(t, str) and re.fullmatch(r"-?[0-9]+(\.[0-9]+)?(e[+-][0-9]+)?", t) else None

    def one(t):
        if not isinstance(t, list):
            return real(t) if isinstance(t, str) else None
        parts = [real(x) if isinstance(x, str) else None for x in t]
        return {"rows": 1, "cols": 1, "data": parts[:1], "imag": parts[1:]} if len(parts) == 2 and None not in parts else None

    stack = data.get("stack")
    if isinstance(stack, list) and len(stack) <= MOST and None not in (kept := [one(t) for t in stack]):
        state["stack"] = kept
    entry = data.get("entry")
    if isinstance(entry, str) and len(entry) <= LONG + 2 and re.fullmatch(r"-?[0-9]+(\.[0-9]*)?(e-?[0-9]*)?", entry) and len(state["stack"]) < MOST:
        state["entry"] = entry
    state["last"] = one(data.get("last"))
    state["angle"] = "deg" if data.get("angle") == "deg" else "rad"
    state["shown"] = data["shown"] if data.get("shown") in ("std", "eng", "all") else "std"
    return state


class Calculator(unittest.TestCase):
    def test_keys(self):
        (keys,), (first,) = ([c["out"] for c in of(fn)] for fn in ("keys", "start"))
        self.assertEqual(sorted(keys), sorted([*"0123456789", *MOVES, *LINES]))
        self.assertEqual(first, Calc().now)
        pressed = {k for c in of("session") for k in c["in"] if isinstance(k, str)}
        self.assertEqual(pressed, set(keys))

    def test_sessions(self):
        rows, bad, steps, errors = of("session"), [], 0, set()
        for c in rows:
            calc = Calc()
            for i, (key, got) in enumerate(zip(c["in"], c["out"], strict=True)):
                want, error, done = calc.want(key)
                why = failure(got, want, error)
                if why:
                    bad.append(f"{c['in'][:i + 1][-6:]}: {why}")
                    break
                steps += 1
                if got["error"]:
                    errors.add((got["error"].get("engine") or {"error": next(iter(got["error"]))})["error"])
                calc.take(got, None if got["error"] else done)
        report(self, "sessions", bad, len(rows), f", {steps} keys")
        self.assertGreaterEqual(errors, {"few", "full", "none"})

    def test_by_hand(self):
        seen = {tuple(k if isinstance(k, str) else "" for k in c["in"]): c["out"] for c in of("session")}
        bad = []
        for text, want in HAND.items():
            out = seen.get(tuple(said(text)))
            if out is None:
                bad.append(f"{text}: not in the battery")
                continue
            last = out[-1]
            all_ = [float(t) for t in last["stack"]] + ([float(last["entry"])] if last["entry"] else [])
            if last["error"] != want if isinstance(want, dict) else (last["error"] or all_ != want):
                bad.append(f"{text}: {last}, by hand {want}")
        report(self, "by hand", bad, len(HAND))

    def test_text(self):
        rows, bad = of("text"), []
        for c in rows:
            v, shown = c["in"]
            if isinstance(v, list):
                re_, im = (float(t) for t in v)
                want = f"{shown_text(re_, shown)} {'-' if math.copysign(1, im) < 0 else '+'} {shown_text(abs(im), shown)}i"
            else:
                want = shown_text(float(v), shown)
            if c["out"] != want:
                bad.append(f"{v} {shown}: js {c['out']!r}, expected {want!r}")
        report(self, "text", bad, len(rows))

    def test_kept(self):
        rows = of("trip")
        bad = [f"{c['in']}: {c['out']}" for c in rows if c["out"] != {**c["in"], "steps": 0}]
        report(self, "kept", bad, len(rows))
        rows = of("open")
        bad = [f"{c['in']}: js {c['out']}, expected {opened(c['in'])}" for c in rows if c["out"] != opened(c["in"])]
        report(self, "opened", bad, len(rows))

    def test_variables(self):
        want = {"5": "5", "-0": "-0", "NaN": "nan", "true": "1", "int8(7)": "7", "uint64(18446744073709551615)": "18446744073709552000",
                "single(0.1)": js_text(float(np.float32(0.1))), "2 + 3i": {"rows": 1, "cols": 1, "data": ["2"], "imag": ["3"]},
                "complex(2, 0)": {"rows": 1, "cols": 1, "data": ["2"], "imag": ["0"]}}
        rows = of("number")
        bad = [f"{c['in']}: js {c['out']}, expected {want.get(c['in'])}" for c in rows if c["out"] != want.get(c["in"])]
        report(self, "variables", bad, len(rows))


if __name__ == "__main__":
    unittest.main()
