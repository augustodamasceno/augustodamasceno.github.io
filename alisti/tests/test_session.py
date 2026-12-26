#!/usr/bin/env python3
"""
  Alisti Session Tests

  Copyright (c) 2026, Augusto Damasceno.
  All rights reserved.

  SPDX-License-Identifier: BSD-2-Clause
"""

__author__ = "Augusto Damasceno"
__version__ = "0.1"
__copyright__ = "Copyright (c) 2026, Augusto Damasceno."
__license__ = "BSD-2-Clause"

# Checks alisti/src/session.js, the session of the page as JSON data, from session.json.
#
# 1. encode writes what the reference writes (session_ref.py), and a value that goes through encode, JSON text and
#    decode comes back as it went, bit for bit: NaN, Inf, -0, undefined and arrays of numbers of one type too.
# 2. A value with no JSON form, and data that encode does not write, make a TypeError.
# 3. safe, sound and check give what the reference gives, on sessions as the page writes them, on sessions with
#    parts changed and on data that is no session.
# 4. In every session that check takes, each text of a plot outside its titles, labels and legends is a word that
#    cannot carry CSS or a link, no key reaches the prototype of an object, and check takes its own result as it is.

import json
import math
import unittest

import session_ref as ref
from common import load, report

CASES = load("session")
UNSAFE = (";", "/", "\\", '"', "'", "{", "}", "@", "!", "&", "url(")


def same(a, b):
    """Two values of JSON data, with 1 and 1.0 as one number, and true apart from 1. A number is the double that
    JavaScript reads: JSON text may write a large one with more digits than it has."""
    if isinstance(a, bool) or isinstance(b, bool):
        return a is b
    if ref.number(a) and ref.number(b):
        return float(a) == float(b)
    if isinstance(a, list) and isinstance(b, list):
        return len(a) == len(b) and all(same(x, y) for x, y in zip(a, b))
    if isinstance(a, dict) and isinstance(b, dict):
        return list(a) == list(b) and all(same(a[k], b[k]) for k in a)
    return type(a) is type(b) and a == b


def of(fn):
    return [c for c in CASES if c["fn"] == fn]


def loose_texts(j, text=False):
    """The texts of the data of a plot that are outside its titles, labels and legends."""
    if isinstance(j, str):
        return [] if text else [j]
    if isinstance(j, list):
        return [s for x in j for s in loose_texts(x, text)]
    if isinstance(j, dict) and "$" not in j:
        return [s for k, x in j.items() for s in loose_texts(x, text or k in ref.TEXT)]
    return []


def keys_of(j):
    if isinstance(j, list):
        return [k for x in j for k in keys_of(x)]
    if isinstance(j, dict):
        return list(j) + [k for x in j.values() for k in keys_of(x)]
    return []


class Session(unittest.TestCase):
    def test_encode(self):
        rows, bad, odd = of("encode"), [], 0
        for c in rows:
            want = ref.encode(ref.build(c["in"]))
            got = json.loads(c["out"])
            odd += any(w in c["out"] for w in ('"NaN"', '"Inf"', '"-Inf"', '"-0"', '"undefined"'))
            if not same(got, want):
                bad.append(f"{c['in']}: {c['out']} != {json.dumps(want)}")
        self.assertGreater(odd, 50)
        report(self, "encode", bad, len(rows), f", {odd} with NaN, Inf, -0 or undefined")

    def test_trip(self):
        rows, bad, arrays = of("trip"), [], 0
        for c in rows:
            arrays += '"t"' in json.dumps(c["in"])
            if c["out"] != c["in"]:
                bad.append(f"{c['in']} came back as {c['out']}")
            back = ref.describe(ref.decode(json.loads(json.dumps(ref.encode(ref.build(c["in"]))))))
            if back != c["in"]:
                bad.append(f"the reference: {c['in']} came back as {back}")
        self.assertGreater(arrays, 100)
        report(self, "through JSON and back", bad, len(rows), f", {arrays} with typed arrays")

    def test_throws(self):
        rows = of("throws")
        bad = [f"{c['in']}: {c['out']}" for c in rows if c["out"] != "TypeError"]
        report(self, "values with no JSON form", bad, len(rows))

    def test_safe(self):
        rows, bad = of("safe"), []
        for c in rows:
            v = ref.build(c["in"])
            if c["out"] is not ref.safe(v):
                bad.append(f"{v!r}: {c['out']}")
            if c["out"] and any(u in v.lower() for u in UNSAFE):
                bad.append(f"{v!r} is taken as a word")
        yes = sum(1 for c in rows if c["out"])
        self.assertTrue(20 < yes < len(rows) - 20)
        report(self, "safe", bad, len(rows), f", {yes} words, {len(rows) - yes} not")

    def test_sound(self):
        rows, bad = of("sound"), []
        for c in rows:
            want = ref.sound(json.loads(c["in"]["j"]), c["in"]["text"], 0, [c["in"]["nodes"]])
            if c["out"] is not want:
                bad.append(f"{c['in']}: {c['out']}")
        yes = sum(1 for c in rows if c["out"])
        self.assertTrue(100 < yes < len(rows) - 100)
        report(self, "sound", bad, len(rows), f", {yes} sound, {len(rows) - yes} not")

    def test_check(self):
        rows, bad, kinds = of("check"), [], {}
        for c in rows:
            raw = json.loads(c["in"]["raw"])
            want = ref.check(raw, c["in"]["nodes"]) if "nodes" in c["in"] else ref.check(raw)
            got = json.loads(c["out"])
            kinds[got.get("error", "ok")] = kinds.get(got.get("error", "ok"), 0) + 1
            if not same(got, want):
                bad.append(f"{c['in']['raw'][:300]}: {c['out'][:300]} != {json.dumps(want)[:300]}")
        for kind in ("ok", "form", "newer", "memory", "files", "plots"):
            self.assertGreater(kinds.get(kind, 0), 10, kind)
        report(self, "check", bad, len(rows), ", " + ", ".join(f"{n} {k}" for k, n in sorted(kinds.items())))

    def test_limits(self):
        rows = of("limit")
        bad = [str(c) for c in rows if c["out"] is not (c["in"]["n"] <= (ref.MAX_FILE if c["in"]["part"] == "files" else ref.MAX_BYTES))]
        self.assertEqual(len(rows), 4)
        report(self, "limits of size", bad, len(rows))

    def test_taken(self):
        rows, bad, texts, plots = of("check"), [], 0, 0
        for c in rows:
            got = json.loads(c["out"])
            if not got["ok"]:
                continue
            session = got["session"]
            if not set(session) <= {"app", "v", "saved", "layout", "memory", "plots", "files"}:
                bad.append(f"fields: {list(session)}")
            again = ref.check(session, c["in"].get("nodes", ref.MAX_NODES))
            if not again["ok"] or not same(again["session"], session):
                bad.append(f"check does not take its own result: {c['out'][:300]}")
            for p in session.get("plots", {}).get("list", []):
                plots += 1
                for part in (p["sgtitleStyle"], p["cmap"], p["map"], *(a for _, a in p["axes"])):
                    for s in loose_texts(part):
                        texts += 1
                        if any(u in s.lower() for u in UNSAFE) or len(s) > ref.MAX_WORD:
                            bad.append(f"a text that is not a word: {s!r}")
                    if any(k in ref.BAD_KEYS or k.startswith("$") and k != "$" for k in keys_of(part)):
                        bad.append(f"a key: {c['out'][:300]}")
        self.assertGreater(plots, 100)
        self.assertGreater(texts, 1000)
        report(self, "sessions taken", bad, sum(1 for c in rows if json.loads(c["out"])["ok"]), f", {plots} plots, {texts} words")


if __name__ == "__main__":
    unittest.main()
