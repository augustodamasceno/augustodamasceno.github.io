#!/usr/bin/env python3
"""
  Alisti Text Patterns Reference

  Copyright (c) 2026, Augusto Damasceno.
  All rights reserved.

  SPDX-License-Identifier: BSD-2-Clause
"""

__author__ = "Augusto Damasceno"
__version__ = "0.1"
__copyright__ = "Copyright (c) 2026, Augusto Damasceno."
__license__ = "BSD-2-Clause"

# The reference of alisti/src/pattern.js. Regular expressions go through a parser of their own to Python's re, another engine
# than the browser's RegExp. The other functions use Python's str methods, int and float.

import math
import re

import numpy as np

import oracle as o
from common import Cell, Struct, objects

WORD = "A-Za-z0-9_"
SETS = {"w": WORD, "d": "0-9", "s": r" \f\n\r\t\v"}
LETTERS = {"a": 7, "b": 8, "f": 12, "n": 10, "r": 13, "t": 9, "v": 11}
SPACE = " \t\n\v\f\r"


class Parser:
    """MATLAB's expression as one of re, by recursive descent. Every method reads from self.at on and returns text for re."""

    def __init__(self, text, options, bad, shift=0):
        self.text, self.o, self.bad, self.shift, self.at = text, options, bad, shift, 0
        self.names, self.blank, self.first = [], [], 0

    def peek(self, n=1):
        return self.text[self.at:self.at + n]

    def whole(self):
        out, _, _ = self.either(())
        if self.at < len(self.text):
            raise self.bad("regexbad")
        return out

    def either(self, within):
        """a|b|c, up to a parenthesis or the end. Returns the text, the tokens inside and whether it may match
        nothing."""
        parts, tokens, empty = [], [], False
        while True:
            text, more, nothing = self.sequence(within)
            empty = empty or nothing
            parts.append(text)
            tokens += more
            if self.peek() != "|":
                break
            self.at += 1
            if not within:
                self.first = len(self.names)  # \1 counts from the first token of each alternative, as in MATLAB
        return "|".join(parts), tokens, empty

    def sequence(self, within):
        out, tokens, empty = [], [], True
        while self.at < len(self.text) and self.peek() not in ("|", ")"):
            if self.o.get("free") and self.peek().isspace():
                self.at += 1
                continue
            if self.o.get("free") and self.peek() == "#":
                end = self.text.find("\n", self.at)
                self.at = len(self.text) if end < 0 else end
                continue
            if self.peek(3) == "(?#":
                end = self.text.find(")", self.at)
                if end < 0:
                    raise self.bad("regexbad")
                self.at = end + 1
                continue
            item, inner, own, can, nothing = self.atom(within)
            count = self.count(can, inner, nothing)
            empty = empty and (nothing or bool(count) and count[1] == 0)
            if count and own:
                # A token that repeats holds all its turns, as in MATLAB: (ab)+ gives 'abab', (a)? gives '' with no a.
                item, count = "((?:" + item[1:] + count[0] + ")", ("", count[1])
                if count[1] == 0:
                    self.blank[own[0]] = True
            out.append(item + (count[0] if count else ""))
            tokens += inner + own
        return "".join(out), tokens, empty

    def count(self, can, inner, nothing):
        """A quantifier after an item, as (its text, the fewest turns), or None."""
        while True:
            if self.o.get("free") and self.peek().isspace():
                self.at += 1
            elif self.o.get("free") and self.peek() == "#":
                end = self.text.find("\n", self.at)
                self.at = len(self.text) if end < 0 else end
            elif self.peek(3) == "(?#" and self.text.find(")", self.at) >= 0:
                self.at = self.text.find(")", self.at) + 1
            else:
                break
        if self.peek() not in ("*", "+", "?", "{"):
            return None
        m = re.compile(r"[*+?]|\{([0-9]{1,4})(?:(,)([0-9]{0,4}))?\}").match(self.text, self.at)
        if not m or not can:
            raise self.bad("regexbad")
        self.at = m.end()
        low, high = {"*": (0, math.inf), "+": (1, math.inf), "?": (0, 1)}.get(m.group(), (None, None))
        if low is None:
            low = int(m.group(1))
            high = low if not m.group(2) else int(m.group(3)) if m.group(3) else math.inf
        if low > high:
            raise self.bad("regexbad")
        if high > 1 and nothing:
            raise self.bad("regexrepeat")
        lazy = ""
        if self.peek() == "?":
            self.at, lazy = self.at + 1, "?"
        elif self.peek() == "+":
            raise self.bad("regexnew")
        if self.peek() in ("*", "+", "?", "{") and self.peek():
            raise self.bad("regexbad")
        return m.group() + lazy, low

    def atom(self, within):
        """One item: (its text, the tokens inside it, [its own token], whether it can repeat, whether it may match nothing)."""
        c = self.peek()
        self.at += 1
        if c in ("*", "+", "?", "{"):
            raise self.bad("regexbad")
        if c == "(":
            return self.group(within)
        if c == ".":
            return ("[^\\n]" if self.o.get("dotline") else "[\\s\\S]"), [], [], True, False
        if c == "^":
            return ("(?<![^\\n])" if self.o.get("lines") else "\\A"), [], [], False, True
        if c == "$":
            return ("(?![^\\n])" if self.o.get("lines") else "\\Z"), [], [], False, True
        if c == "[":
            return self.letters(), [], [], True, False
        if c != "\\":
            return re.escape(c), [], [], True, False
        k = self.peek()
        if k and k.lower() in SETS:
            self.at += 1
            return f"[{'^' if k.isupper() else ''}{SETS[k.lower()]}]", [], [], True, False
        if k and k in "<>":
            self.at += 1
            return (rf"(?<![{WORD}])(?=[{WORD}])" if k == "<" else rf"(?<=[{WORD}])(?![{WORD}])"), [], [], False, True
        if k and k in "123456789":
            token = self.first + int(k) - 1
            if self.text[self.at + 1:self.at + 2].isdigit() or token >= len(self.names) or token in within:
                raise self.bad("regexback")
            self.at += 1
            return f"(?:\\{token + 1 + self.shift})", [], [], True, self.blank[token]
        return re.escape(chr(self.code())), [], [], True, False

    def code(self):
        """The character after a backslash."""
        m = re.compile(r"x\{([0-9A-Fa-f]{1,4})\}|x([0-9A-Fa-f]{2})|o\{([0-7]{1,6})\}|o([0-7]{3})").match(self.text, self.at)
        if m:
            self.at = m.end()
            code = int(m.group(1) or m.group(2), 16) if m.group(1) or m.group(2) else int(m.group(3) or m.group(4), 8)
        else:
            c = self.peek()
            self.at += 1
            if not c or (re.fullmatch("[A-Za-z0-9]", c) and c not in LETTERS):
                raise self.bad("regexbad")
            code = LETTERS.get(c, ord(c))
        if code > 65535:
            raise self.bad("regexbad")
        return code

    def letters(self):
        """A set in brackets, as the ranges of its codes."""
        no = self.peek() == "^"
        self.at += no
        if self.peek() == "]":
            raise self.bad("regexbad")
        out, last = "", None
        wide = lambda: self.peek() == "\\" and self.text[self.at + 1:self.at + 2] in tuple("wdsWDS")  # noqa: E731
        while True:
            c = self.peek()
            if not c or (c == "[" and self.text[self.at + 1:self.at + 2] in (":", ".", "=")):
                raise self.bad("regexbad")
            if c == "]":
                self.at += 1
                return "[" + ("^" if no else "") + out + "]"
            if c == "-" and last is not None and self.text[self.at + 1:self.at + 2] != "]":
                self.at += 1
                if not self.peek() or wide():
                    raise self.bad("regexbad")
                slash = self.peek() == "\\"
                self.at += 1
                end = self.code() if slash else ord(self.text[self.at - 1])
                if end < last or end == 91:
                    raise self.bad("regexbad")
                out += "-" + re.escape(chr(end))
                last = None
                continue
            if wide():
                k = self.text[self.at + 1]
                self.at += 2
                if k.isupper() or (self.peek() == "-" and self.text[self.at + 1:self.at + 2] != "]"):
                    raise self.bad("regexbad")
                out += SETS[k]
                last = None
                continue
            self.at += 1
            last = self.code() if c == "\\" else ord(c)
            out += re.escape(chr(last))

    def group(self, within):
        kind = next((k for k in ("?:", "?=", "?!", "?<=", "?<!") if self.text.startswith(k, self.at)), None)
        number = None
        look = kind is not None and kind != "?:"
        if kind:
            self.at += len(kind)
            head = "(" + kind
        else:
            name = re.compile(r"\?<([A-Za-z][A-Za-z0-9_]*)>").match(self.text, self.at)
            if (self.peek() == "?" and not name) or "look" in within:
                raise self.bad("regexnew")
            # Parentheses give a token only when no other parentheses hold them, (?: ) included, as MATLAB R2026b shows.
            nested = bool(within)
            if name and any(isinstance(k, int) for k in within):
                raise self.bad("regexnest")
            if name and not nested and name.group(1) in self.names:
                raise self.bad("regexbad")
            self.at = name.end() if name else self.at
            head = "(?:" if nested else "("
            if not nested:
                number = len(self.names)
                self.names.append(name.group(1) if name else None)
                self.blank.append(True)
        inner, tokens, empty = self.either((*within, "look" if look else number if number is not None else "plain"))
        if self.peek() != ")":
            raise self.bad("regexbad")
        self.at += 1
        if number is not None:
            self.blank[number] = empty
        return head + inner + ")", tokens, [] if number is None else [number], not look, look or empty


WORDS = {"once": ("once", True), "ignorecase": ("fold", True), "matchcase": ("fold", False), "emptymatch": ("empty", True), "noemptymatch": ("empty", False),
         "dotall": ("dotline", False), "dotexceptnewline": ("dotline", True), "stringanchors": ("lines", False), "lineanchors": ("lines", True),
         "literalspacing": ("free", False), "freespacing": ("free", True)}


class Finder:
    def __init__(self, text, options, bad):
        self.o, self.bad = options, bad
        parser = Parser(text, options, bad)
        flags = re.IGNORECASE if options.get("fold") else 0
        self.rule, self.names = re.compile(parser.whole(), flags), parser.names
        # The same expression, held to matches with at least one letter.
        self.longer = re.compile(r"(?=([\s\S]*))(?:" + Parser(text, options, bad, 1).whole() + r")(?!\1\Z)", flags)

    def find(self, s):
        out, at = [], 0
        while at <= len(s):
            m = self.rule.search(s, at)
            if not m:
                break
            at = m.end()
            if m.end() == m.start():
                at += 1
                if not self.o.get("empty"):
                    if self.longer.match(s, m.start()):
                        raise self.bad("regexempty")
                    continue
                if out and out[-1].end() == m.start() > out[-1].start():
                    raise self.bad("regexempty")
            out.append(m)
            if self.o.get("once"):
                break
        return out


def regexp_all(name, args, n, bad):
    """regexp of a list of texts, of expressions or of both, which go one with one: a cell for each, as MATLAB. With 'once',
    a list of strings gives strings."""
    many = [o._texts(name, v) if o.is_cell(v) or (o.is_str(v) and v.size != 1) else None for v in args[:2]]
    if many == [None, None]:
        return regexp(name, args, n, bad)
    if None not in many and many[0][1] != many[1][1]:
        raise bad("cmpsize")
    size, count = next((m[1], len(m[2])) for m in many if m)
    pick = lambda m, v, k: v if m is None else o.strings(1, 1, [m[2][k]]) if m[0] == "string" else o._one_text(m[2][k])  # noqa: E731
    each = [regexp(name, [*(pick(m, v, k) for m, v in zip(many, args)), *args[2:]], n, bad) for k in range(count)]
    out = []
    for items in list(zip(*each)) if each else [()] * max(n, 1):
        if items and all(o.is_str(v) and v.size == 1 for v in items):
            out.append(o.strings(*size, [v[0, 0] for v in items]))
        else:
            out.append(Cell(objects(*size, list(items))))
    return out


def regexp(name, args, n, bad):
    v, pattern = args[0], o._single(name, args[1])
    options, wanted = {"fold": name == "regexpi"}, []
    keys = ["start", "end", "tokenextents", "match", "tokens", "names", "split"]
    for w in args[2:]:
        w = (o.word_of(w) or "").lower()
        if w in keys:
            wanted.append(w)
        elif w in WORDS:
            options[WORDS[w][0]] = WORDS[w][1]
        else:
            raise bad("textopt")
    if wanted and n > len(wanted):
        raise bad("regexouts")
    keys = (wanted or keys)[:max(n, 1)]
    finder = Finder(pattern, options, bad)
    names, once = finder.names, options.get("once")
    empty = np.zeros((0, 0))

    def outputs(s, is_string):
        found = finder.find(s)
        size = lambda items: (1, len(items)) if items else (0, 0)  # noqa: E731
        texts = lambda items: o._back("string" if is_string else "cell", size(items), items)  # noqa: E731
        cell = lambda items: Cell(objects(*size(items), items))  # noqa: E731
        word = lambda x: o.strings(1, 1, [x]) if is_string else o._one_text(x)  # noqa: E731

        def tokens(m):
            # Those of the alternative that matched, 1 by 0 when it has none, as MATLAB R2026b shows.
            items = [g for g in m.groups() if g is not None]
            return o._back("string" if is_string else "cell", (1, len(items)), items)

        def extents(m):
            spans = [m.span(k + 1) for k in range(len(names)) if m.span(k + 1) != (-1, -1)]
            return np.array([[a + 1, b] for a, b in spans], dtype=np.float64) if spans else empty

        def get(key):
            if key in ("start", "end"):
                return o.tidy(np.array([[m.start() + 1 if key == "start" else m.end() for m in found]], dtype=np.float64)) if found else empty
            if key == "match":
                if once:
                    return word(found[0].group()) if found else word(None if is_string else "")
                return texts([m.group() for m in found])
            if key == "tokens":
                # With no match, the tokens of a string are 0 by 0 strings.
                return (tokens(found[0]) if found else texts([])) if once else cell([tokens(m) for m in found]) if found or not is_string else texts([])
            if key == "tokenextents":
                return (extents(found[0]) if found else empty) if once else cell([extents(m) for m in found])
            if key == "names":
                fields = [x for x in names if x]
                if not fields:
                    return Struct([], objects(1, 1, [{}]) if found else objects(0, 0, []))
                return Struct(fields, objects(*size(found), [{f: word(m.group(names.index(f) + 1) or "") for f in fields} for m in found]))
            edges = [0, *(k for m in found for k in m.span()), len(s)]
            return texts([s[a:b] for a, b in zip(edges[::2], edges[1::2])])
        return [get(key) for key in keys]
    return outputs(o._single(name, v), o.is_str(v))


def replacement(text, names, bad):
    """What replaces a match, as a function of the match."""
    parts, at = [], 0
    rule = re.compile(r"(?P<plain>[^\\$]+)|\\(?P<letter>[abfnrtv])|\\(?P<sign>[^A-Za-z0-9])|\$(?P<all>[&0])|\$(?P<before>`)|\$(?P<after>')"
                      r"|\$(?P<token>[1-9])|\$<(?P<name>[A-Za-z][A-Za-z0-9_]*)>", re.DOTALL)
    while at < len(text):
        m = rule.match(text, at)
        if not m:
            raise bad("regexrep")
        at, kind, got = m.end(), m.lastgroup, m.group(m.lastgroup)
        if kind == "name" and got not in names:
            raise bad("regexrep")
        parts.append({"plain": lambda m, g=got: g, "letter": lambda m, g=got: chr(LETTERS.get(g, 0)), "sign": lambda m, g=got: g, "all": lambda m: m.group(),
                      "before": lambda m: m.string[:m.start()], "after": lambda m: m.string[m.end():], "token": lambda m, g=got: ([x for x in m.groups() if x is not None] + ["$" + g] * 9)[int(g) - 1],
                      "name": lambda m, g=got: "$<" + g + ">" if m.group(names.index(g) + 1) is None else m.group(names.index(g) + 1)}[kind])
    return lambda m: "".join(f(m) for f in parts)


def regexprep(name, args, bad):
    kind, size, items = o._texts(name, args[0])
    olds, news = o._texts(name, args[1])[2], o._texts(name, args[2])[2]
    if None in olds or None in news:
        raise bad("missing")
    if len(news) not in (1, len(olds)):
        raise bad("cmpsize")
    options = {}
    for w in args[3:]:
        w = (o.word_of(w) or "").lower()
        if w not in WORDS:
            raise bad("textopt")
        options[WORDS[w][0]] = WORDS[w][1]
    steps = []
    for k, old in enumerate(olds):
        finder = Finder(old, options, bad)
        steps.append((finder, replacement(news[0 if len(news) == 1 else k], finder.names, bad)))

    def change(s):
        for finder, new in steps:
            found = finder.find(s)
            edges = [0, *(k for m in found for k in m.span()), len(s)]
            keep = [s[a:b] for a, b in zip(edges[::2], edges[1::2])]
            s = keep[0] + "".join(new(m) + rest for m, rest in zip(found, keep[1:]))
        return s
    return [o._back(kind, size, [None if s is None else change(s) for s in items])]


# ----- sscanf -----
FIELD = re.compile(r"%(?P<skip>\*)?(?P<width>[0-9]{1,5})?(?P<size>[lh])?(?:(?P<type>[diuoxfegsc])|\[(?P<no>\^)?(?P<set>\]?[^\]]*)\])")
INTEGER = {"d": r"[+-]?[0-9]+", "u": r"[+-]?[0-9]+", "i": r"[+-]?(?:0[xX][0-9A-Fa-f]+|0[0-7]*|[1-9][0-9]*)", "o": r"[+-]?[0-7]+",
           "x": r"[+-]?(?:0[xX](?=[0-9A-Fa-f]))?[0-9A-Fa-f]+"}
REAL = re.compile(r"[+-]?(?:(?:[0-9]+\.?[0-9]*|\.[0-9]+)(?:[eE][+-]?[0-9]+)?|[iI][nN][fF]|[nN][aA][nN])")
HEX = re.compile(r"[+-]?0[xX](?:[0-9A-Fa-f]+\.?[0-9A-Fa-f]*|\.[0-9A-Fa-f]+)")
POWER = re.compile(r"[pP](?:[+-]?[0-9]+)?")
BITS = {"l": 64, "h": 16, None: 32}


def real_at(text):
    """The text of the number that %f reads at the start of text, and its value. '' when there is none."""
    if re.match(r"[+-]?0[xX]", text):
        m = HEX.match(text)
        p = m and POWER.match(text, m.end())
        # A p with no digits after it makes it no number.
        if not m or (p and len(p[0]) == 1):
            return "", None
        got = text[:p.end() if p else m.end()]
        return got, float.fromhex(got)
    m = REAL.match(text)
    return (m[0], float(m[0])) if m else ("", None)


def integer_at(kind, bits, text):
    """The text of the whole number at the start of text, and its value as C's strtol and strtoul give it for so many bits."""
    m = re.match(INTEGER[kind], text)
    if not m:
        return "", None
    digits = m[0].lstrip("+-").lower()
    base = 16 if kind == "x" or digits.startswith("0x") else 8 if kind == "o" or (kind == "i" and digits[0] == "0") else 10
    x = int(digits, base) * (-1 if m[0][0] == "-" else 1)
    if kind in "di":
        return m[0], min(max(x, -2 ** (bits - 1)), 2 ** (bits - 1) - 1)
    return m[0], min(x, 2 ** bits - 1) if x >= 0 else max(2 ** bits + x, 0)


def fields_of(fmt, bad):
    out, at = [], 0
    while at < len(fmt):
        if fmt[at].isspace():
            while at < len(fmt) and fmt[at].isspace():
                at += 1
            out.append(("space",))
        elif fmt.startswith("%%", at) or fmt[at] != "%":
            out.append(("text", fmt[at]))
            at += 2 if fmt[at] == "%" else 1
        else:
            m = FIELD.match(fmt, at)
            if not m or m["width"] == "0" or (m["type"] is None and not m["set"]):
                raise bad("scanformat")
            at = m.end()
            has = None
            if m["type"] is None:
                body = re.sub(r"(.)-(.)", lambda r: "".join(map(chr, range(ord(r[1]), ord(r[2]) + 1))), m["set"], flags=re.DOTALL)
                has = (lambda c, b=body: c not in b) if m["no"] else (lambda c, b=body: c in b)
            kind = m["type"] or "["
            out.append(("field", "f" if kind in "eg" else kind, int(m["width"] or 0), bool(m["skip"]), has, m["size"]))
    return out


def sscanf(name, args, n, bad):
    # A char matrix is read down its columns.
    s = o.down_text(args[0]) if o.is_char(args[0]) and args[0].shape[0] > 1 else o._single(name, args[0])
    fields = fields_of(o._unescape(o._single(name, args[1])), bad)
    kinds = [(f[1], f[5]) for f in fields if f[0] == "field"]
    words = all(k in "sc[" for k, _ in kinds)
    # int64 or uint64 when every conversion is %ld or %li, or every one is %lu, %lo or %lx.
    dtype = None
    if kinds and all(size == "l" for _, size in kinds):
        dtype = np.int64 if all(k in "di" for k, _ in kinds) else np.uint64 if all(k in "uox" for k, _ in kinds) else None
    size = [math.inf]
    if len(args) > 2:
        v = o.types_ref().double(args[2]) if o.is_typed(args[2]) else args[2]
        if o.is_box(v) or o.is_fn(v) or o.is_char(v) or o.is_str(v) or o.is_complex(v) or o.is_logical(v):
            raise bad("scansize")
        v = o.as2d(v)
        size = [float(x) for x in v.reshape(-1)]
        if v.shape not in ((1, 1), (1, 2)) or not all(x >= 0 for x in size) or (len(size) == 2 and math.isinf(size[0])):
            raise bad("scansize")
        size = [x if math.isinf(x) else math.floor(x) for x in size]
        if 0 in size:
            shape = (0, int(v[0, 0] > 0)) if len(size) == 1 else tuple(int(x) for x in size)
            return [np.zeros(shape), np.float64(0), o._one_text(""), np.float64(1)][:max(n, 1)]
    most = math.prod(size)
    got, read, at, state = [], 0, 0, "go"

    def step(part):
        """Reads one part of the format. Returns 'go', 'end' or 'fail'."""
        nonlocal at, read
        if part[0] == "space" or (part[0] == "field" and part[1] not in "c["):
            at = len(s) - len(s[at:].lstrip(SPACE))
        if part[0] == "space":
            return "go"
        if at >= len(s):
            return "end"
        if part[0] == "text":
            if s[at] != part[1]:
                return "fail"
            at += 1
            return "go"
        _, kind, width, skip, has, bits = part
        rest = s[at:at + (width or (1 if kind == "c" else len(s)))]
        if kind in "sc[":
            stop = next((i for i, c in enumerate(rest) if (c in SPACE if kind == "s" else kind == "[" and not has(c))), len(rest))
            text, values = rest[:stop], [ord(c) for c in rest[:stop]]
        else:
            text, x = real_at(rest) if kind == "f" else integer_at(kind, BITS[bits], rest)
            values = [x]
        if not text:
            return "fail"
        at += len(text)
        if not skip:
            got.extend(values)
            read += 1
        return "go"
    # A format with no conversion is read once.
    while state == "go" and at < len(s) and read < most:
        before = at
        for part in fields:
            if read < most:
                state = step(part)
            if state != "go" or read >= most:
                break
        if at == before or not kinds:
            break
    rows = int(min(size[0], len(got)))
    cols = math.ceil(len(got) / rows) if rows else 0
    if words:
        codes = got + [0] * (rows * cols - len(got))
        value = o._one_text("".join(map(chr, got))) if len(size) == 1 else o.to_char(np.array(codes, dtype=np.float64).reshape(cols, rows).T.copy())
    else:
        # numpy keeps a value past 2^63 exact only in its own class.
        table = np.array(got + [0] * (rows * cols - len(got)), dtype=dtype or np.float64).reshape(cols, rows).T.copy()
        value = o.types_ref().Typed(table) if dtype else o.tidy(table)
    return [value, np.float64(read), o._one_text("Matching failure in format." if state == "fail" else ""), np.float64(at + 1)]


# ----- split, join, extractBetween, pad and the like -----
def number(v):
    """The value of one real number, or None."""
    if o.is_fn(v) or o.is_box(v) or o.is_char(v) or o.is_str(v) or o.is_complex(v) or np.size(v) != 1 or np.ndim(v) == 2:
        return None
    return float(v)


def whole(x):
    return x is not None and math.isfinite(x) and x == math.floor(x)


def grid(kind, lists, dim):
    """The lists as rows (dim 2) or as columns (dim 1)."""
    rows = lists if dim == 2 else [list(r) for r in zip(*lists)]
    size = (len(lists), len(lists[0]) if lists else 0)
    return o._back("string" if kind == "string" else "cell", size if dim == 2 else size[::-1], [x for r in rows for x in r])


def run(name, args, n):
    def bad(code):
        return o.EngineError(code, name)
    if name in ("regexp", "regexpi"):
        return regexp_all(name, args, n, bad)
    if name == "regexprep":
        return regexprep(name, args, bad)
    if name == "sscanf":
        return sscanf(name, args, n, bad)
    kind, size, items = o._texts(name, args[0])
    rest = args[1:]

    def each(f):
        return [o._back(kind, size, [None if s is None else f(s) for s in items])]

    def dim_of(v):
        if number(v) not in (1.0, 2.0):
            raise bad("textdim")
        return int(number(v))

    def places_of(v, least=1):
        """Places in a text, given as numbers: one for all the texts, or one for each. A function of the place of the text,
        or None when v is not a number."""
        if o.is_fn(v) or o.is_box(v) or o.is_char(v) or o.is_str(v):
            return None
        table = np.atleast_2d(np.asarray(v))
        if o.is_logical(v) or o.is_complex(v) or not all(whole(float(x)) and x >= least for x in table.reshape(-1)):
            raise bad("extractpos")
        if table.size != 1 and table.shape != tuple(size):
            raise bad("cmpsize")
        return lambda k: int(table.reshape(-1)[0 if table.size == 1 else k])
    if name == "split":
        if None in items:
            raise bad("missing")
        if min(size) > 1:
            raise bad("splitshape")
        marks = o._texts(name, rest[0])[2] if rest else [c for c in o.TRIM if c != "\0"]
        if None in marks:
            raise bad("missing")
        if not marks or "" in marks:
            raise bad("emptytext")
        dim = dim_of(rest[1]) if len(rest) > 1 else 1 if len(items) == 1 else 2
        if len(items) != 1 and size[1] > 1 and dim == 2:
            raise bad("splitshape")
        cuts = [re.split("(" + "|".join(map(re.escape, marks)) + ")", s) for s in items]
        if len({len(c) for c in cuts}) > 1:
            raise bad("splitcount")
        if not cuts:
            size0 = (0, 0)
            return [o._back("string" if kind == "string" else "cell", size0, [])] * 2
        return [grid(kind, [c[k::2] for c in cuts], dim) if len(cuts[0][k::2]) else
                o._back("string" if kind == "string" else "cell", (0, len(cuts)) if dim == 1 else (len(cuts), 0), []) for k in (0, 1)]
    if name == "join":
        dim, given = 2 if size[1] > 1 else 1, bool(rest) and number(rest[-1]) is not None
        if given:
            dim, rest = dim_of(rest[-1]), rest[:-1]
        if len(rest) > 1:
            raise bad("onetext")
        mark = o._single(name, rest[0]) if rest else " "
        if kind == "char":
            return [args[0]]
        if not items:
            # The dimension that joins gets size 1, as MATLAB. What it holds is <missing>, or '' in a cell array.
            dim = dim if given else 1 if size[1] == 1 else 2
            r, c = (1, size[1]) if dim == 1 else (size[0], 1)
            return [o._back(kind, (r, c), [None if kind == "string" else ""] * (r * c))]
        table = [items[i * size[1]:(i + 1) * size[1]] for i in range(size[0])]
        lines = table if dim == 2 else [list(c) for c in zip(*table)]
        return [o._back(kind, (len(lines), 1) if dim == 2 else (1, len(lines)), [None if None in x else mark.join(x) for x in lines])]
    if name == "extractBetween":
        edge = None
        if len(args) == 4:
            raise bad("textopt")
        if len(args) == 5:
            key, edge = ((o.word_of(v) or "").lower() for v in args[3:])
            if key != "boundaries" or edge not in ("inclusive", "exclusive"):
                raise bad("textopt")
        if None in items:
            raise bad("missing")
        first, last = places_of(args[1]), places_of(args[2], 0)
        if first or last:
            # A place counts its own letter, and a text does not, unless 'Boundaries' says it for both.
            a, b = None if first else o._single(name, args[1]), None if last else o._single(name, args[2])
            if "" in (a, b):
                raise bad("emptytext")
            in_a, in_b = (bool(first), bool(last)) if edge is None else (edge == "inclusive",) * 2

            def cut(s, k):
                p, q = first(k) if first else None, last(k) if last else None
                if (q is not None and q > len(s)) or (p is not None and p > len(s) + 1):
                    raise bad("extractpos")
                if first and last:
                    if p > q + (-1 if edge == "exclusive" else 1):
                        raise bad("extractpos")
                    return s[p - in_a:max(q - (not in_b), p - in_a)]
                if first:  # to the first b after the place, or at it when the place itself is out
                    end = s.find(b, p - in_a)
                    return None if end < 0 else s[p - in_a:end + len(b) * in_b]
                start = s.find(a)
                if start < 0 or start + len(a) > q:
                    return None
                return s[start + len(a) * (not in_a):max(q - (not in_b), start + len(a) * (not in_a))]
            found = [[cut(s, k)] for k, s in enumerate(items)]
            found = [["" if x is None and kind != "string" else x for x in f] for f in found]
        else:
            first, last = o._single(name, args[1]), o._single(name, args[2])
            if not first or not last:
                raise bad("emptytext")
            rule = re.compile(re.escape(first) + r"([\s\S]*?)" + re.escape(last))
            found = [[m.group(0 if edge == "inclusive" else 1) for m in rule.finditer(s)] for s in items]
        counts = {len(f) for f in found}
        if len(counts) > 1:
            raise bad("splitcount")
        if len(items) != 1 and size[1] > 1 and counts != {1}:
            raise bad("splitshape")
        count = counts.pop() if counts else 0
        # One text gives a column of what was found, 0×1 when nothing was. Several give a column each, n×0 with nothing.
        shape = (count, 1) if len(items) == 1 else size if count == 1 else (size[0], count)
        return [o._back("string" if kind == "string" else "cell", shape, [x for f in found for x in f])]
    if name in ("extractBefore", "extractAfter"):
        at = places_of(args[1], 1 if name == "extractBefore" else 0)
        if at:
            if any(s is not None and at(k) > len(s) for k, s in enumerate(items)):
                raise bad("extractpos")
            return [o._back(kind, size, [None if s is None else s[:at(k) - 1] if name == "extractBefore" else s[at(k):] for k, s in enumerate(items)])]
        part = o._single(name, args[1])
        if not part:  # '' stands at the start of the text, as MATLAB
            return each(lambda s: "" if name == "extractBefore" else s)
        side = 0 if name == "extractBefore" else 2
        return each(lambda s: s.partition(part)[side] if part in s else None if kind == "string" else "")
    if name in ("pad", "strip"):
        width = None
        if name == "pad" and rest and not o.is_char(rest[0]) and not o.is_str(rest[0]):
            width = number(rest[0])
            if not whole(width) or not 0 <= width <= 100000:
                raise bad("padcount")
            rest = rest[1:]
        if len(rest) > 2:
            raise bad("textopt")
        words = [o._single(name, v) for v in rest]
        side = "right" if name == "pad" else "both"
        if words and words[0].lower() in ("left", "right", "both"):
            side = words.pop(0).lower()
        if len(words) > 1 or (words and len(words[0]) != 1):
            raise bad("padside")
        if name == "strip":
            gone = words[0] if words else o.TRIM
            return each({"left": lambda s: s.lstrip(gone), "right": lambda s: s.rstrip(gone), "both": lambda s: s.strip(gone)}[side])
        fill = words[0] if words else " "
        width = max((len(s) for s in items if s is not None), default=0) if width is None else int(width)
        return each({"left": lambda s: s.rjust(width, fill), "right": lambda s: s.ljust(width, fill),
                     "both": lambda s: s.rjust(len(s) + max(width - len(s), 0) // 2, fill).ljust(width, fill)}[side])
    part = o._single(name, args[1])  # erase
    return each(lambda s: s.replace(part, "")) if part else [args[0]]
