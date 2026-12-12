#!/usr/bin/env python3
"""
  Alisti Syntax Tests

  Copyright (c) 2026, Augusto Damasceno.
  All rights reserved.

  SPDX-License-Identifier: BSD-2-Clause
"""

__author__ = "Augusto Damasceno"
__version__ = "0.1"
__copyright__ = "Copyright (c) 2026, Augusto Damasceno."
__license__ = "BSD-2-Clause"

# Checks alisti/src/syntax.js, case by case, from syntax.json.
#
# parse: every tree must be the tree of Python's own parser (oracle.py), and every line Python rejects
# must be an error. Errors must point to the right place.
# tokenize: tokens must cover the line in order, with the longest number or name at each place.

import re
import unittest

import oracle
from common import load, report

CASES = load("syntax")
NUMBER = re.compile(r"(?:\d+\.?\d*|\.\d+)(?:[eE][+-]?\d+)?", re.ASCII)
NAME = re.compile(r"[A-Za-z_][A-Za-z0-9_]*", re.ASCII)
SYMBOLS = {"+": "+", "-": "-", "−": "-", "*": "*", "×": "*", "/": "/", "÷": "/", "^": "^", "(": "(", ")": ")", ",": ",", "=": "="}

# Hand cases: the error and its column.
ERRORS = {
    "": ("end", 0), "   ": ("end", 0), "1+": ("end", 2), "+": ("end", 1), "2 ^": ("end", 3), "(": ("end", 1),
    "(1": ("paren", 0), "(((1+2)": ("paren", 1), ")": ("unexpected", 0), "1)": ("unexpected", 1), "1 + 2 )": ("unexpected", 6),
    "*2": ("unexpected", 0), "^2": ("unexpected", 0), "2^^3": ("unexpected", 2), "2***3": ("unexpected", 3), "2* *3": ("unexpected", 3),
    "2**": ("end", 3), "1 2": ("unexpected", 2), "x y": ("unexpected", 2), "2x": ("unexpected", 1), "2(3)": ("unexpected", 1),
    "(1)(2)": ("unexpected", 3), "()": ("unexpected", 1), "1..2": ("unexpected", 2), "1.2.3": ("unexpected", 3), "2 3 +": ("unexpected", 2),
    "1e": ("unexpected", 1), "sin(1": ("paren", 3), "sin(": ("end", 4), "sin)": ("unexpected", 3), "f(,)": ("unexpected", 2),
    "f(1,)": ("unexpected", 4), "sin x": ("unexpected", 4), "a = ": ("end", 4), "= 2": ("unexpected", 0),
    "a = b = 3": ("unexpected", 6), "a == 2": ("unexpected", 3), "2 = a": ("unexpected", 2), "(a) = 2": ("unexpected", 4),
    "a b = 2": ("unexpected", 2), "1, 2": ("unexpected", 1), "f(a = 1)": ("unexpected", 4), "$": ("char", 0), "2 $ 3": ("char", 2), "2 € 3": ("char", 2), "2 😀 3": ("char", 2),
    "2,5": ("unexpected", 1), "1_000": ("unexpected", 1), "0x10": ("unexpected", 1),
}


def utf16(text, i):
    return len(text[:i].encode("utf-16-le")) // 2


def tokens(text):
    """Reference tokenizer, written from the grammar in syntax.js. Positions in UTF-16 units, as JavaScript."""
    out, i = [], 0
    while i < len(text):
        if re.match(r"\s", text[i]):
            i += 1
            continue
        for kind, rx in (("num", NUMBER), ("name", NAME)):
            m = rx.match(text, i)
            if m:
                out.append([kind, m[0], utf16(text, i)])
                i = m.end()
                break
        else:
            if text.startswith("**", i):
                out.append(["^", "**", utf16(text, i)])
                i += 2
            elif text[i] in SYMBOLS:
                out.append([SYMBOLS[text[i]], text[i], utf16(text, i)])
                i += 1
            else:
                return {"error": "char", "pos": utf16(text, i), "text": text[i]}
    return out + [["end", "", utf16(text, len(text))]]


class Syntax(unittest.TestCase):
    def test_tokenize(self):
        rows = [c for c in CASES if c["fn"] == "tokenize"]
        bad = [f"tokenize({c['in']!r}): js {c['out']}, python {tokens(c['in'])}" for c in rows if c["out"] != tokens(c["in"])]
        report(self, "tokenize", bad, len(rows))

    def test_parse(self):
        rows = [c for c in CASES if c["fn"] == "parse"]
        bad, valid = [], 0
        for c in rows:
            text, js = c["in"], c["out"]
            want = oracle.tree(text)
            if want is None:
                if not isinstance(js, dict):
                    bad.append(f"parse({text!r}): js {js!r}, Python rejects it")
            elif js != oracle.show(want):
                bad.append(f"parse({text!r}): js {js!r}, python {oracle.show(want)!r}")
            else:
                valid += 1
        report(self, "parse", bad, len(rows), f", {valid} trees same as Python's parser, the rest rejected by both")

    def test_errors(self):
        """Every error has a code that fits what is at its column. Hand cases have the exact code and column."""
        rows = [c for c in CASES if c["fn"] == "parse" and isinstance(c["out"], dict)]
        bad = []
        for c in rows:
            text, e = c["in"], c["out"]
            units = text.encode("utf-16-le")
            at = units[2 * e["pos"]:].decode("utf-16-le", errors="ignore")
            fits = {
                "end": not at.strip(),
                "paren": at.startswith("("),
                "unexpected": bool(e["text"]) and at.startswith(e["text"]),
                "char": bool(e["text"]) and at.startswith(e["text"]),
            }.get(e["error"], False)
            if not fits:
                bad.append(f"parse({text!r}): {e} does not fit the text at its column")
            if text in ERRORS and ERRORS[text] != (e["error"], e["pos"]):
                bad.append(f"parse({text!r}): js {e}, expected {ERRORS[text]}")
        missing = [t for t in ERRORS if not any(c["in"] == t for c in rows)]
        self.assertFalse(missing, f"hand cases with no error in syntax.json: {missing}")
        report(self, "parse errors", bad, len(rows))


if __name__ == "__main__":
    unittest.main()
