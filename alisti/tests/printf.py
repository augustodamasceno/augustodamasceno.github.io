#!/usr/bin/env python3
"""
  Alisti Text Tests

  Copyright (c) 2026, Augusto Damasceno.
  All rights reserved.

  SPDX-License-Identifier: BSD-2-Clause
"""

__author__ = "Augusto Damasceno"
__version__ = "0.1"
__copyright__ = "Copyright (c) 2026, Augusto Damasceno."
__license__ = "BSD-2-Clause"

# MATLAB's sprintf and num2str in Python, the reference for text.js (test_text.py) and for the engine (oracle.py).
#
# Each conversion is Python's % operator, which follows C's printf with correctly rounded digits. MATLAB's rules sit on
# top and are written here from its documentation: the values of every argument in one row, counting down the
# columns; the format again while values are left; a stop at the first conversion with no value; %e for a value that
# does not fit its conversion (a fraction for %d, a negative for %x); Inf and NaN as words; %#o starts with 0, as C.
# num2str is MATLAB's num2str.m for a number: %d for a whole one, else %.{n}g with n = floor(log10(|x|)) + 5, from 5
# to 16, where floor(log10(|x|)) is exact (decimal.Decimal.adjusted). A complex number is a+bi, each part written
# that way with n from |z| (cnum2str). A matrix takes the layout of MATLAB's num2str and int2str (num2str_rows),
# checked against the examples of its documentation. str2double reads a number with a regular expression and float().

import math
import re
from decimal import Decimal

import numpy as np

SPEC = re.compile(r"%(?:([1-9][0-9]*)\$)?([-+ 0#]*)([0-9]+|\*)?(?:\.([0-9]+|\*))?(?:[lh](?=[diuxXo]))?([diuxXofeEgGcs])")
CODE = re.compile(r"\\(?:x([0-9a-fA-F]{1,4})|([0-7]{1,3}))")
MAX_WIDTH = 1000  # the largest width and precision that * takes
ESCAPES = {"n": "\n", "t": "\t", "r": "\r", "a": "\a", "b": "\b", "f": "\f", "v": "\v", "\\": "\\"}


class FormatError(Exception):
    pass


class StarError(Exception):
    """The value of a * is not a whole number."""


class IdError(Exception):
    """%n$d with a conversion that has no number, or with a value that is not one number or one text."""


class StrNum(Exception):
    """A number conversion, such as %d, met a string: MATLAB's strings go with %s and %c only."""


class Missing(Exception):
    """A <missing> string has no text to write."""


class String(str):
    """One string of a string array, as an argument: unlike char text, %s takes it whole even when empty."""


def pieces(fmt):
    """Text and conversions, as (text,) and (flags, width, precision, type, n of %n$d or None)."""
    out, text, i = [], "", 0
    while i < len(fmt):
        if fmt[i] == "\\" and i + 1 < len(fmt) and fmt[i + 1] in ESCAPES:
            text += ESCAPES[fmt[i + 1]]
            i += 2
        elif fmt[i] == "\\" and CODE.match(fmt, i):
            m = CODE.match(fmt, i)
            text += chr(int(m[1], 16) if m[1] else int(m[2], 8))
            i = m.end()
        elif fmt.startswith("%%", i):
            text += "%"
            i += 2
        elif fmt[i] == "%":
            m = SPEC.match(fmt, i)
            if not m:
                raise FormatError(fmt[i:i + 2])
            if text:
                out.append((text,))
            text = ""
            out.append((m[2], m[3], m[4], m[5], m[1]))
            i = m.end()
        else:
            text += fmt[i]
            i += 1
    if text:
        out.append((text,))
    return out


def fits(x, kind):
    if not np.isfinite(x):
        return kind not in "cs"
    whole = float(x).is_integer()
    if kind in "di":
        return whole
    if kind in "uxXo":
        return whole and x >= 0
    if kind in "cs":
        return whole and 0 <= x <= 0xFFFF
    return True


def convert(x, flags, width, precision, kind):
    """One value with Python's %, MATLAB's words for Inf and NaN, and C's %#o."""
    spec = f"%{flags}{width or ''}{'.' + precision if precision is not None else ''}"
    # A Python int is a value of an integer class, whole even past 2^53.
    x = x if isinstance(x, int) else float(x)
    if not np.isfinite(x):
        text = ("%" + flags.replace("0", "").replace("#", "") + (width or "") + "f") % x
        return text.replace("inf", "Inf").replace("nan", "NaN")
    if kind in "diuxXo":
        if kind == "o" and "#" in flags:
            body = "%o" % int(x)
            body = body if body.startswith("0") else "0" + body
            if precision is not None:
                body = body.zfill(int(precision))
            sign = "+" if "+" in flags else " " if " " in flags else ""
            w = int(width or 0)
            if "-" in flags:
                return (sign + body).ljust(w)
            if "0" in flags and precision is None:
                return sign + body.zfill(w - len(sign))
            return (sign + body).rjust(w)
        # C leaves the flag 0 out when there is a precision. Python does not.
        if precision is not None:
            spec = "%" + flags.replace("0", "") + spec[1 + len(flags):]
        return (spec + kind) % int(x)
    if kind in "cs":
        return (spec + "s") % chr(int(x)) if kind == "s" else (spec + "c") % chr(int(x))
    return (spec + kind) % x


def sprintf(fmt, args):
    """MATLAB's sprintf over Python's %. args: lists of numbers, in column order; ('text', s) for text, its letters
    in column order; ('strings', [s or None]) for a string array, in column order. Raises FormatError for an unknown
    conversion, StarError, IdError, StrNum and Missing."""
    parts = pieces(fmt)
    convs = [p for p in parts if len(p) > 1]
    numbered = any(p[4] for p in convs)
    if numbered:
        # Each conversion takes the value it names, once.
        if any(not p[4] or int(p[4]) > len(args) or "*" in p[1:3] for p in convs):
            raise IdError()
        if any(len(a[1]) != 1 if isinstance(a, tuple) and a[0] == "strings" else (len(a) > 2 or not a[1]) if isinstance(a, tuple) else len(a) != 1 for a in args):
            raise IdError()
        # Only %s takes a text of many letters.
        letters = lambda a: (1 if a[1][0] is None else len(a[1][0])) if a[0] == "strings" else len(a[1])  # noqa: E731
        if any(p[3] != "s" and isinstance(args[int(p[4]) - 1], tuple) and letters(args[int(p[4]) - 1]) != 1 for p in convs):
            raise IdError()
        args = [args[int(p[4]) - 1] for p in convs]
    items = []
    for a in args:
        if isinstance(a, tuple) and a[0] == "strings":
            if None in a[1]:
                raise Missing()
            items.extend(String(s) for s in a[1])
        elif isinstance(a, tuple):
            if a[1]:
                items.append(a[1])
        else:
            items.extend(a)
    convs = 0 if numbered else len(convs)
    out, k, sub = "", 0, 0
    while True:
        for p in parts:
            if len(p) == 1:
                out += p[0]
                continue
            flags, width, precision, kind, _ = p
            stars = []
            for _ in range((width == "*") + (precision == "*")):
                if k >= len(items):
                    return out
                if isinstance(items[k], str) or not float(items[k]).is_integer() or abs(items[k]) > MAX_WIDTH:
                    raise StarError()
                stars.append(int(items[k]))
                k += 1
            if precision == "*":
                t = stars.pop()
                precision = str(t) if t >= 0 else None
            if width == "*":
                flags, width = flags + "-" * (stars[0] < 0), str(abs(stars[0]))
            if k >= len(items):
                return out
            it = items[k]
            if isinstance(it, String) and kind not in "sc":
                raise StrNum("%" + kind)
            if isinstance(it, String) and not it:
                k += 1
                out += "".ljust(int(width or 0))
                continue
            if isinstance(it, str):
                if kind == "s":
                    text, k, sub = it[sub:], k + 1, 0
                    if precision is not None:
                        text = text[:int(precision)]
                    w = int(width or 0)
                    out += text.ljust(w) if "-" in flags else text.rjust(w)
                    continue
                x = float(ord(it[sub]))
                sub += 1
                if sub >= len(it):
                    k, sub = k + 1, 0
            else:
                x, k = it, k + 1
            if not fits(x, kind):
                out += convert(x, flags, width, precision, "e")
            elif kind in "cs":
                text = chr(int(x))
                if kind == "s" and precision is not None:
                    text = text[:int(precision)]
                w = int(width or 0)
                out += text.ljust(w) if "-" in flags else text.rjust(w)
            else:
                out += convert(x, flags, width, precision, kind)
        if not convs or k >= len(items):
            return out


def digits_for(big):
    """num2str's significant digits for a value of size big: floor(log10(big)) + 5, from 5 to 16."""
    return min(max(Decimal(big).adjusted() + 5, 5), 16)


def num2str(x):
    x = float(x)
    if not np.isfinite(x):
        return "NaN" if np.isnan(x) else "Inf" if x > 0 else "-Inf"
    if x.is_integer():
        return "%d" % int(x)
    return "%.*g" % (digits_for(abs(x)), x)


def strtrim(rows):
    """MATLAB's strtrim of a char matrix: the columns of white space or NUL shared by every row go from both ends."""
    if not rows:
        return rows
    cols = list(zip(*rows))
    blank = [all(ch in " \t\n\v\f\r\0" for ch in col) for col in cols]
    keep = [k for k, b in enumerate(blank) if not b]
    if not keep:
        return ["" for _ in rows]
    return [r[keep[0]:keep[-1] + 1] for r in rows]


def strvcat(rows):
    """MATLAB's strvcat: rows padded with spaces to the longest; empty rows dropped."""
    rows = [r for r in rows if r]
    width = max((len(r) for r in rows), default=0)
    return [r.ljust(width) for r in rows]


def num2str_rows(a, digits=None):
    """num2str of a real 2-D array a: the rows of a char matrix. With no digits and only whole values (or Inf, NaN),
    int2str.m: '%{w}.0f' with w = floor(log10(m)) + 3, m the largest |x| with 314 for Inf and NaN. Else num2str.m:
    '%{d+7}.{d}g', d from the largest |x| leaving NaN out, with a space column before a minus that touches the value
    before it, in a row with a negative value. Then strvcat and strtrim."""
    a = np.asarray(a, dtype=np.float64)
    rows, cols = a.shape
    flat = [float(x) for x in a.reshape(-1)]
    if digits is None and all(not math.isfinite(x) or x.is_integer() for x in flat):
        m = max([abs(x) if math.isfinite(x) else 314.0 for x in flat], default=0.0)
        width = 3 if m == 0 else Decimal(m).adjusted() + 3
        lines = ["".join(convert(0.0 + x, "", str(width), "0", "f") for x in row) for row in a.tolist()]
        return strtrim(strvcat(lines))
    d = digits
    if d is None:
        m = max([abs(x) for x in flat if not math.isnan(x)], default=0.0)
        d = 16 if math.isinf(m) else 1 if m == 0 else digits_for(m)
    lines = ["".join(convert(x, "", str(d + 7), str(d), "g") for x in row) for row in a.tolist()]
    pads = set()
    for line, row in zip(lines, a.tolist()):
        real = [x for x in row if not math.isnan(x)]
        if cols > 1 and real and min(real) < 0:
            pads.update(m.start() + 1 for m in re.finditer(r"[^\sEe]-", line))
    lines = strvcat(lines)
    for k in sorted(pads, reverse=True):
        lines = [r[:k] + " " + r[k:] for r in lines]
    return strtrim(strvcat(lines))


def num2str_format(a, fmt, write=None):
    """num2str(A, format) of a 2-D array: each row through sprintf (or write, given the row's values), then strvcat and
    strtrim."""
    write = write or (lambda vals: sprintf(fmt, [vals]))
    return strtrim(strvcat([write([float(x) for x in row]) for row in np.asarray(a).tolist()]))


_NUM = r"(?:(\d[\d,]*(?:\.\d*)?|\.\d+)(?:[eE]([+-]?\d+))?|(inf|nan))"
_WS = r"[ \t\n\v\f\r]*"
_PARSE = re.compile(rf"([+-]?)(?:{_NUM}(?:{_WS}([+-]){_WS}{_NUM}?([ij]))?|{_NUM}?([ij]))", re.IGNORECASE)


def str2double(text):
    """MATLAB's str2double of one text: (re, im), or (nan, 0) when it is not one number. White space around it is
    left out; commas between the digits before the point are left out; e or E starts an exponent (d and D do not:
    '1d3' is NaN); Inf and NaN in any case; i or j ends an imaginary part, whose number may be left out."""
    m = _PARSE.fullmatch(text.strip(" \t\n\v\f\r"))
    if not m:
        return math.nan, 0.0

    def value(mant, exp, word):
        if word is not None:
            return math.inf if word.lower() == "inf" else math.nan
        if mant is None:
            return 1.0
        return float(mant.replace(",", "") + "e" + (exp or "0"))

    def signed(s, x):
        return -x if s == "-" else x
    g = m.groups()
    if g[12] is not None:
        return 0.0, signed(g[0], value(g[9], g[10], g[11]))
    re_ = signed(g[0], value(g[1], g[2], g[3]))
    if g[4] is None:
        return re_, 0.0
    return re_, signed(g[4], value(g[5], g[6], g[7]))


def cnum2str(re, im, digits=None):
    """num2str of a complex number, a+bi or a-bi. Whole parts as %d; else each part with %.{n}g, where n is
    floor(log10(|z|)) + 5, from 5 to 16, from NumPy's abs of z (the largest finite part when |z| is Inf), or the n
    given. Inf and NaN as words. The sign of the imaginary part goes between, -0 as minus."""
    re, im = float(re), float(im)

    def whole(x):
        return not math.isfinite(x) or x.is_integer()
    if digits is None and whole(re) and whole(im):
        def fmt(x):
            return "%d" % int(x)
    else:
        n = digits
        if n is None:
            p, q = max(abs(re), abs(im)), min(abs(re), abs(im))
            size = math.inf if math.isinf(re) or math.isinf(im) else math.nan if math.isnan(re) or math.isnan(im) \
                else 0.0 if p == 0 else math.sqrt(math.fma(q / p, q / p, 1.0)) * p
            big = size if math.isfinite(size) else max([abs(x) for x in (re, im) if math.isfinite(x)], default=0.0)
            n = digits_for(big) if big else 5

        def fmt(x):
            return "%.*g" % (n, x)

    def part(x):
        return fmt(x) if math.isfinite(x) else "NaN" if math.isnan(x) else "Inf" if x > 0 else "-Inf"
    neg = im < 0 or (im == 0 and math.copysign(1, im) < 0)
    return f"{part(re)}{'-' if neg else '+'}{part(abs(im))}i"


def short(x):
    """MATLAB's format short for one number: a whole number below 1e9 as it is, else '%.4f' from 0.001 up to the
    numbers that round below 1000, else '%.4e'."""
    x = float(x)
    if np.isnan(x):
        return "NaN"
    if np.isinf(x):
        return "Inf" if x > 0 else "-Inf"
    sign, a = ("-" if x < 0 else ""), abs(x)
    if a.is_integer() and a < 1e9:
        return sign + "%d" % a if a else "0"
    f = "%.4f" % a
    return sign + (f if a >= 0.001 and len(f) < 9 else "%.4e" % a)
