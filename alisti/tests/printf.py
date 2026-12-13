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
# num2str is MATLAB's num2str.m for a number: %d for a whole one, else %.{n}g with n = floor(log10(|x|)) + 5, at
# least 5, where floor(log10(|x|)) is exact (decimal.Decimal.adjusted). A complex number is a+bi, each part written
# that way with n from |z| (cnum2str).

import math
import re
from decimal import Decimal

import numpy as np

SPEC = re.compile(r"%([-+ 0#]*)(\d+)?(?:\.(\d+))?([diuxXofeEgGcs])")
ESCAPES = {"n": "\n", "t": "\t", "r": "\r", "a": "\a", "b": "\b", "f": "\f", "v": "\v", "\\": "\\"}


class FormatError(Exception):
    pass


class StrNum(Exception):
    """A number conversion, such as %d, met a string: MATLAB's strings go with %s and %c only."""


class Missing(Exception):
    """A <missing> string has no text to write."""


class String(str):
    """One string of a string array, as an argument: unlike char text, %s takes it whole even when empty."""


def pieces(fmt):
    """Text and conversions, as (text,) and (flags, width, precision, type)."""
    out, text, i = [], "", 0
    while i < len(fmt):
        if fmt[i] == "\\" and i + 1 < len(fmt) and fmt[i + 1] in ESCAPES:
            text += ESCAPES[fmt[i + 1]]
            i += 2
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
            out.append((m[1], m[2], m[3], m[4]))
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
    x = float(x)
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
        return (spec + kind) % int(x)
    if kind in "cs":
        return (spec + "s") % chr(int(x)) if kind == "s" else (spec + "c") % chr(int(x))
    return (spec + kind) % x


def sprintf(fmt, args):
    """MATLAB's sprintf over Python's %. args: lists of numbers, in column order; ('text', s) for text, its letters
    in column order; ('strings', [s or None]) for a string array, in column order. Raises FormatError for an unknown
    conversion, StrNum and Missing."""
    parts = pieces(fmt)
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
    convs = sum(len(p) == 4 for p in parts)
    out, k, sub = "", 0, 0
    while True:
        for p in parts:
            if len(p) == 1:
                out += p[0]
                continue
            if k >= len(items):
                return out
            flags, width, precision, kind = p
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


def num2str(x):
    x = float(x)
    if not np.isfinite(x):
        return "NaN" if np.isnan(x) else "Inf" if x > 0 else "-Inf"
    if x.is_integer():
        return "%d" % int(x)
    n = max(Decimal(x).adjusted() + 5, 5)
    return "%.*g" % (n, x)


def cnum2str(re, im, digits=None):
    """num2str of a complex number, a+bi or a-bi. Whole parts as %d; else each part with %.{n}g, where n is
    floor(log10(|z|)) + 5, at least 5, from NumPy's abs of z (the largest finite part when |z| is Inf), or the n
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
            n = max(Decimal(big).adjusted() + 5, 5) if big else 5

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
