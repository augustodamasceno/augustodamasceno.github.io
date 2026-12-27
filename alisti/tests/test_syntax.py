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
# parse: every tree must be the tree of the reference parser (oracle.py), and every line it rejects must be an error.
# Where Python's own parser can read the line too, the reference must agree with it. Errors must point to the
# right place.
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
    "*2": ("unexpected", 0), "^2": ("unexpected", 0), "2^^3": ("unexpected", 2), "2***3": ("starstar", 1), "2* *3": ("unexpected", 3),
    "2**": ("starstar", 1), "2 ** 3": ("starstar", 2), "_a = 2": ("namestart", 0), "a_b1 + _c": ("namestart", 7), "6 ÷ 3": ("sign", 2),
    "−3 × 4 ÷ 2": ("sign", 0), "@(x, x) x": ("nametwice", 5), "@(end) 1": ("unexpected", 2), "end": ("endidx", 0), "end + 1": ("endidx", 0), "1 2": ("unexpected", 2), "x y": ("unexpected", 2), "2x": ("unexpected", 1), "2(3)": ("unexpected", 1),
    "(1)(2)": ("unexpected", 3), "()": ("unexpected", 1), "1..2": ("unexpected", 2), "1.2.3": ("unexpected", 3), "2 3 +": ("unexpected", 2),
    "1e": ("unexpected", 1), "sin(1": ("paren", 3), "sin(": ("end", 4), "sin)": ("unexpected", 3), "f(,)": ("unexpected", 2),
    "f(1,)": ("unexpected", 4), "sin x": ("unexpected", 4), "a = ": ("end", 4), "= 2": ("unexpected", 0),
    "a = b = 3": ("unexpected", 6), "a === 2": ("unexpected", 4), "a =< b": ("unexpected", 3), "2 = a": ("unexpected", 2), "(a) = 2": ("unexpected", 4),
    "a b = 2": ("unexpected", 2), "1, 2": ("unexpected", 1), "f(a = 1)": ("unexpected", 4), "$": ("char", 0), "2 $ 3": ("char", 2), "2 € 3": ("char", 2), "2 😀 3": ("char", 2),
    "2,5": ("unexpected", 1), "1_000": ("unexpected", 1), "0x1G": ("unexpected", 1), "0x100u8": ("unexpected", 0),
    "[1 2": ("bracket", 0), "[": ("bracket", 0), "]": ("unexpected", 0), "[1,,]": ("unexpected", 3), "[1;,2]": ("unexpected", 3),
    "1;;": ("unexpected", 2), ";": ("unexpected", 0), "1; 2": ("unexpected", 3), "[1 2]]": ("unexpected", 5),
    "2 .* ": ("end", 5), "% only a comment": ("end", 0), "1 + % comment": ("end", 4), "": ("end", 0),
    "[1 % 2]": ("bracket", 0), "sin(1 %)": ("paren", 3), "x[1]": ("unexpected", 1), "[(1 2)]": ("unexpected", 4), "a = ;": ("unexpected", 4),
    "x '": ("quote", 2), "'a": ("quote", 0), '"a': ("quote", 0), "'a''": ("quote", 0), "x = 'it": ("quote", 4),
    "[a 'b]": ("quote", 3), "'a' 'b'": ("unexpected", 4), "'a'b": ("unexpected", 3), "1:": ("end", 2), ":": ("unexpected", 0), "1:2:3:4": ("unexpected", 5),
    "x(1) = ": ("end", 7), "x(:) = :": ("unexpected", 7), "2(1) = 3": ("unexpected", 1), "(x)(1) = 2": ("unexpected", 3),
    "x.'.": ("char", 3), "[1 2; 3": ("bracket", 0), "f(:": ("unexpected", 2), "x(1)(2)": ("unexpected", 4),
    "{1": ("brace", 0), "{": ("brace", 0), "}": ("unexpected", 0), "{1}}": ("unexpected", 3), "c{}": ("unexpected", 2), "c{1": ("brace", 1),
    "c(1){2}": ("unexpected", 4), "s.": ("char", 1), "s .a": ("char", 2), "s.()": ("unexpected", 3), "{1]": ("unexpected", 2),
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
        report(self, "parse", bad, len(rows), f", {valid} trees same as the reference parser, the rest rejected by both")

    def test_reference_is_python(self):
        """Where Python's own parser can read a line, the reference parser gives the same tree, except that ^ goes
        left to right in MATLAB (2^3^2 is 64) and right to left in Python."""
        def chained(text):
            return sum(t[0] in ("^", ".^") for t in oracle.tokens(text)[:-1]) > 1
        rows = [c for c in CASES if c["fn"] == "parse"]
        bad, same = [], 0
        for c in rows:
            py = oracle.python_tree(c["in"])
            if py is None or chained(c["in"]):
                continue
            ours = oracle.tree(c["in"])
            ours = ours[1] if ours and ours[0] == "quiet" else ours
            # end outside an index is an error in MATLAB, and a name like any other in Python.
            if ours is None and any(t[0] == "name" and t[1] == "end" for t in oracle.tokens(c["in"])[:-1]):
                continue
            if ours != py:
                bad.append(f"{c['in']!r}: reference {ours and oracle.show(ours)}, python {oracle.show(py)}")
            else:
                same += 1
        report(self, "reference vs Python", bad, same)

    def test_comments(self):
        """A % starts a comment up to the end of the line, as in MATLAB. A line of spaces or a comment is blank."""
        bad = []
        rows = [c for c in CASES if c["fn"] in ("uncomment", "blank")]
        for c in rows:
            code = oracle.uncomment(c["in"])
            want = code if c["fn"] == "uncomment" else not code.strip()
            if c["out"] != want:
                bad.append(f"{c['fn']}({c['in']!r}): js {c['out']!r}, expected {want!r}")
        report(self, "comments", bad, len(rows))

    def test_statements(self):
        """A line splits at ; and , outside ( ), [ ], { } and text. The ; stays with its statement, the , goes."""
        def split(line):
            text, out, depth, start = oracle.uncomment(line), [], 0, 0
            inside = {k for a, b in oracle.texts(text) for k in range(a, b)}
            def cut(end, nxt):
                piece = text[start:end]
                if piece.removesuffix(";").strip():
                    out.append({"text": piece, "offset": start})
                return nxt
            for i, c in enumerate(text):
                if i in inside:
                    continue
                if c in "([{":
                    depth += 1
                elif c in ")]}" and depth > 0:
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

    def test_lines(self):
        """The lines of a script, with those that go on joined, and where each line of the script starts in them."""
        rows = [c for c in CASES if c["fn"] == "lines"]
        bad = []
        for c in rows:
            joined, left = oracle.logical_lines(c["in"])
            want = {"list": [[t, [[oracle.utf16(t + "\n" * len(parts), at), line, 0] for at, line in parts], n] for t, parts, n in joined],
                    "open": list(left) if left else None}
            if c["out"] != want:
                bad.append(f"lines({c['in']!r}): js {c['out']}, python {want}")
        report(self, "lines", bad, len(rows))

    def test_errors(self):
        """Every error has a code that fits what is at its column. Hand cases have the exact code and column."""
        rows = [c for c in CASES if c["fn"] == "parse" and isinstance(c["out"], dict)]
        bad = []
        for c in rows:
            text, e = c["in"], c["out"]
            units = text.encode("utf-16-le")
            at = units[2 * e["pos"]:].decode("utf-16-le", errors="ignore")
            code = oracle.uncomment(text).encode("utf-16-le")[2 * e["pos"]:].decode("utf-16-le", errors="ignore")
            fits = {
                "end": not code.strip(),
                "quote": at.startswith(("'", '"')),
                "paren": at.startswith("("),
                "bracket": at.startswith("["),
                "brace": at.startswith("{"),
                "unexpected": bool(e["text"]) and at.startswith(e["text"]),
                "char": bool(e["text"]) and at.startswith(e["text"]),
                # The forms MATLAB does not read: **, the signs of a text editor, _name, end outside an index, @(x, x).
                "starstar": at.startswith("**"),
                "sign": e["text"] in tuple(oracle.SIGNS) and at.startswith(e["text"]),
                "namestart": e["text"].startswith("_") and at.startswith(e["text"]),
                "endidx": at.startswith("end"),
                "nametwice": bool(e["text"]) and at.startswith(e["text"]),
            }.get(e["error"], False)
            if not fits:
                bad.append(f"parse({text!r}): {e} does not fit the text at its column")
            if text in ERRORS and ERRORS[text] != (e["error"], e["pos"]):
                bad.append(f"parse({text!r}): js {e}, expected {ERRORS[text]}")
        missing = [t for t in ERRORS if not any(c["in"] == t for c in rows)]
        self.assertFalse(missing, f"hand cases with no error in syntax.json: {missing}")
        report(self, "parse errors", bad, len(rows))

    def test_command(self):
        rows = [c for c in CASES if c["fn"] == "command"]
        bad = [f"command({c['in']!r}): js {c['out']!r}, python {oracle.command(c['in'])!r}"
               for c in rows if c["out"] != oracle.command(c["in"])]
        report(self, "command", bad, len(rows))


if __name__ == "__main__":
    unittest.main()
