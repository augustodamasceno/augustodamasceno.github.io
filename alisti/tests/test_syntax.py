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
# tokenize: tokens must cover the line in order, with the longest number or name at each place, and a comma
# for each space that separates values inside [ ].

import unittest

import oracle
from common import load, report

CASES = load("syntax")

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
    "[1 2": ("bracket", 0), "[": ("end", 1), "]": ("unexpected", 0), "[1,]": ("unexpected", 3), "[1;2]": ("unexpected", 2),
    "1;;": ("unexpected", 2), ";": ("unexpected", 0), "1; 2": ("unexpected", 3), "[1 2]]": ("unexpected", 5),
    "2 .* ": ("end", 5), "% only a comment": ("end", 0), "1 + % comment": ("end", 4), "": ("end", 0),
    "[1 % 2]": ("bracket", 0), "sin(1 %)": ("paren", 3), "x[1]": ("unexpected", 1), "[(1 2)]": ("unexpected", 4), "a = ;": ("unexpected", 4),
}


def tokens(text):
    """Reference tokenizer, written from the rules in syntax.js (oracle.py). Positions in UTF-16 units."""
    return oracle.tokens(text)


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

    def test_comments(self):
        """A % starts a comment up to the end of the line, as in MATLAB. A line of spaces or a comment is blank."""
        bad = []
        rows = [c for c in CASES if c["fn"] in ("uncomment", "blank")]
        for c in rows:
            code = c["in"].split("%", 1)[0]
            want = code if c["fn"] == "uncomment" else not code.strip()
            if c["out"] != want:
                bad.append(f"{c['fn']}({c['in']!r}): js {c['out']!r}, expected {want!r}")
        report(self, "comments", bad, len(rows))

    def test_statements(self):
        """A line splits at ; and , outside ( ) and [ ]. The ; stays with its statement, the , goes."""
        def split(line):
            text, out, depth, start = line.split("%", 1)[0], [], 0, 0
            def cut(end, nxt):
                piece = text[start:end]
                if piece.removesuffix(";").strip():
                    out.append({"text": piece, "offset": start})
                return nxt
            for i, c in enumerate(text):
                if c in "([":
                    depth += 1
                elif c in ")]" and depth > 0:
                    depth -= 1
                elif depth == 0 and c == ";":
                    start = cut(i + 1, i + 1)
                elif depth == 0 and c == ",":
                    start = cut(i, i + 1)
            cut(len(text), len(text))
            return out
        rows = [c for c in CASES if c["fn"] == "statements"]
        bad = [f"statements({c['in']!r}): js {c['out']}, expected {split(c['in'])}" for c in rows if c["out"] != split(c["in"])]
        report(self, "statements", bad, len(rows))

    def test_errors(self):
        """Every error has a code that fits what is at its column. Hand cases have the exact code and column."""
        rows = [c for c in CASES if c["fn"] == "parse" and isinstance(c["out"], dict)]
        bad = []
        for c in rows:
            text, e = c["in"], c["out"]
            units = text.encode("utf-16-le")
            at = units[2 * e["pos"]:].decode("utf-16-le", errors="ignore")
            fits = {
                "end": not at.split("%", 1)[0].strip(),
                "paren": at.startswith("("),
                "bracket": at.startswith("["),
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
