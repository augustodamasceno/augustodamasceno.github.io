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
# Each number is written by Python's % operator, which follows C's printf with correctly rounded digits. MATLAB's
# rules sit on top. Those its documentation gives: the values of an argument in a row, counting down the columns; the
# format again while values are left; a stop at the first conversion with no value; %e for a value that does not fit
# its conversion (a fraction for %d, a negative for %x); Inf and NaN as words. The others were fitted to what MATLAB
# R2026b printed for calls typed in it, which tests/matlab_values.json keeps: an empty argument takes one conversion;
# %s takes the run of letter codes ahead in a numeric argument; a wrong escape ends the format; a string meets %f
# with the number it holds; NaN, %u, %x and %o take no sign; text takes zeros with the flag 0.
# num2str of a number is %d for a whole one under 2^53 and %.16g past it, else %.{n}g with n = floor(log10(|x|)) + 5,
# from 5 to 16, where log10 is rounded to a double as MATLAB's is (tens). A complex number is a+bi, each part written
# that way with n from |z| (cnum2str). A matrix takes the two layouts of num2str_rows, also fitted to MATLAB's
# output, which tests/matlab_values.json keeps. text_number reads a number with a regular expression and float(), and
# str2double one token at a time, with float() and float.fromhex.

import math
import re
from decimal import Decimal, localcontext

import numpy as np

SPEC = re.compile(r"%(?:([1-9][0-9]*)\$)?([-+ 0#]*)([0-9]+|\*)?(?:\.([0-9]*|\*))?(?:[lh](?=[diuxXo]))?([diuxXofeEgGcs])")
CODE = re.compile(r"\\(?:x([0-9a-fA-F]+)|([0-7]+))")
MAX_WIDTH = 1000  # the largest width and precision that * takes
ESCAPES = {"n": "\n", "t": "\t", "r": "\r", "a": "\a", "b": "\b", "f": "\f", "v": "\v", "\\": "\\", "'": "'", '"': '"', "?": "?"}
FLINT = 2.0 ** 53  # past this a double does not hold every whole number


class FormatError(Exception):
    pass


class StarError(Exception):
    """The value of a * is not a whole number."""


class IdError(Exception):
    """%n$c with a string of many letters."""


class StrNum(Exception):
    """A string met a conversion that does not take it: a whole number conversion, or %c with more than one letter."""


class LeftError(Exception):
    """num2str(A, format) with the flag - and values of other widths: MATLAB's layout there was not found."""


class Missing(Exception):
    """A <missing> string has no text to write."""


def units(s):
    """The UTF-16 code units of a text, as numbers: the letters MATLAB and JavaScript count."""
    b = s.encode("utf-16-le", "surrogatepass")
    return [int.from_bytes(b[i:i + 2], "little") for i in range(0, len(b), 2)]


def letters(codes):
    """The text of UTF-16 code units."""
    return b"".join(int(c).to_bytes(2, "little") for c in codes).decode("utf-16-le", "surrogatepass")


def pieces(fmt):
    """Text and conversions, as (text,) and (flags, width, precision, type, n of %n$d or None). A point with no
    digits is a precision of 0. A wrong escape ends the format, as in MATLAB R2026b: any letter after a backslash that
    is not one of ESCAPES, x with hexadecimal digits or octal digits, and a code past 65535."""
    out, text, i = [], "", 0
    while i < len(fmt):
        if fmt[i] == "\\":
            if i + 1 < len(fmt) and fmt[i + 1] in ESCAPES:
                text += ESCAPES[fmt[i + 1]]
                i += 2
                continue
            m = CODE.match(fmt, i)
            value = (int(m[1], 16) if m[1] else int(m[2], 8)) if m else 0x10000
            if value > 0xFFFF:
                break
            text += letters([value])
            i = m.end()
        elif fmt.startswith("%%", i):
            text += "%"
            i += 2
        elif fmt[i] == "%":
            m = SPEC.match(fmt, i)
            if re.match(r"%[0-9]+\$", fmt[i:]) and (not m or any(m[2].count(f) > 1 for f in "-+ #")):
                # A %n$ that is not right ends the text there: a conversion that names no value.
                return out + ([(text,)] if text else []) + [("", None, None, "d", "0")]
            # MATLAB takes each of the flags - + space and # once, and no precision on %c.
            if not m or any(m[2].count(f) > 1 for f in "-+ #") or (m[5] == "c" and m[4] is not None):
                raise FormatError(fmt[i:i + 2])
            if text:
                out.append((text,))
            text = ""
            out.append((m[2], m[3], "0" if m[4] == "" else m[4], m[5], m[1]))
            i = m.end()
        else:
            text += fmt[i]
            i += 1
    if text:
        out.append((text,))
    return out


def fits(x, kind):
    """Does x go with the conversion as it is? %d and %i take the whole numbers of int64, %u %x %X %o those of
    uint64, %c and %s the code of a letter. Any other value goes with %e."""
    if not np.isfinite(x):
        return kind not in "cs"
    whole = float(x).is_integer()
    if kind in "di":
        return whole and -2.0 ** 63 <= x < 2.0 ** 63
    if kind in "uxXo":
        return whole and 0 <= x < 2.0 ** 64
    if kind in "cs":
        return whole and 0 <= x <= 0xFFFF
    return True


def pad_text(s, flags, width):
    """Text in its width: the flag 0 fills with zeros on either side, as MATLAB R2026b shows."""
    w, fill = int(width or 0), "0" if "0" in flags else " "
    return s + fill * (w - len(units(s))) if "-" in flags else fill * (w - len(units(s))) + s


def convert(x, flags, width, precision, kind):
    """One number with Python's %, MATLAB's words for Inf and NaN, and what MATLAB R2026b shows on top of C: NaN
    takes no sign; %u %x %X and %o take no sign; a precision of 0 writes nothing for 0 (%#.0o still writes 0); %#x of
    0 is 0."""
    # A Python int is a value of an integer class, whole even past 2^53.
    x = x if isinstance(x, int) else float(x)
    if not isinstance(x, int) and not math.isfinite(x):
        keep = "".join(f for f in flags if f == "-" or (f in "+ " and not math.isnan(x)))
        text = ("%" + keep + (width or "") + "f") % x
        return text.replace("inf", "Inf").replace("nan", "NaN")
    w = int(width or 0)
    if kind in "diuxXo":
        n = int(x)
        nothing = precision is not None and int(precision) == 0 and n == 0
        body = "" if nothing else ("%" + ("d" if kind in "diu" else kind)) % abs(n)
        if precision is not None:
            body = body.zfill(int(precision))
        if kind == "o" and "#" in flags and not body.startswith("0"):
            body = "0" + body
        if kind in "di":
            sign = "-" if n < 0 else "+" if "+" in flags else " " if " " in flags else ""
        else:
            sign = "0" + kind if "#" in flags and kind in "xX" and n else ""
        if "-" in flags:
            return (sign + body).ljust(w)
        # C leaves the flag 0 out when there is a precision.
        if "0" in flags and precision is None:
            return sign + body.zfill(w - len(sign))
        return (sign + body).rjust(w)
    if kind in "cs":
        return pad_text(letters([int(x)]), flags, width)
    return (f"%{flags}{width or ''}{'.' + precision if precision is not None else ''}" + kind) % x


def sprintf(fmt, args, passes=None):
    """MATLAB's sprintf over Python's %. args: lists of numbers, in column order, where a Python int is a value of an
    integer class; ('text', s) for text, its letters in column order; ('strings', [s or None]) for a string array, in
    column order. An empty list or text is an empty argument. passes, when a list, takes the text of each pass of the
    format. Raises FormatError for an unknown conversion, StarError, IdError, StrNum and Missing."""
    parts = pieces(fmt)
    convs = [p for p in parts if len(p) > 1]
    numbered = any(p[4] for p in convs)
    if numbered:
        # Each conversion takes the value it names, once. The text ends at the first conversion with no such value.
        named = bool(convs[0][4])

        def good(p):
            if not named or not p[4]:
                return bool(p[4]) == named
            at = int(p[4])
            if not 0 < at <= len(args) or "*" in p[1:3]:
                return False
            a = args[at - 1]
            if not isinstance(a, tuple):
                return len(a) == 1
            if a[0] == "text":
                return len(a[1]) == 1 or (p[3] == "s" and len(a[1]) > 0)
            if len(a[1]) == 1 and p[3] == "c" and a[1][0] is not None and len(units(a[1][0])) != 1:
                raise IdError()
            return len(a[1]) == 1
        end = next((k for k, p in enumerate(parts) if len(p) > 1 and not good(p)), len(parts))
        parts = parts[:end]
        if named:
            args = [args[int(p[4]) - 1] for p in parts if len(p) > 1]
    # One item for each argument, and for each string of a string array: (kind, values), where kind is "empty", "str",
    # "text" or "num", and the values are numbers or the codes of the letters.
    items = []
    for a in args:
        if isinstance(a, tuple) and a[0] == "strings":
            if None in a[1]:
                raise Missing()
            items.extend(("str", units(s)) for s in a[1])
            if not a[1]:
                items.append(("empty", []))
        elif isinstance(a, tuple):
            items.append(("text", units(a[1])) if a[1] else ("empty", []))
        else:
            items.append(("num", list(a)) if len(a) else ("empty", []))
    convs = 0 if numbered else len(convs)
    out, starts = "", []
    k, sub = 0, 0  # the next item, and the next value inside it

    def step(n=1):
        nonlocal k, sub
        sub += n
        if sub >= len(items[k][1]):
            k, sub = k + 1, 0

    def done():
        if passes is not None:
            for n, at in enumerate(starts):
                if at < len(out):
                    passes.append(out[at:starts[n + 1] if n + 1 < len(starts) else len(out)])
        return out

    def star():
        """The value of a *: a whole number, or None for an empty value."""
        what, vals = items[k]
        if what == "empty":
            return None
        if what != "num" or not float(vals[sub]).is_integer() or abs(vals[sub]) > MAX_WIDTH:
            raise StarError()
        x = int(vals[sub])
        step()
        return x

    def letter(x):
        return float(x).is_integer() and 0 <= x <= 0xFFFF
    while True:
        starts.append(len(out))
        for p in parts:
            if len(p) == 1:
                out += p[0]
                continue
            flags, width, precision, kind, _ = p
            tflags = flags  # the flags for text: a negative * puts text on the left, and only text
            if width == "*":
                if k >= len(items):
                    return done()
                w = star()
                if w is None:
                    return done()
                width, tflags = str(abs(w)), flags + "-" * (w < 0)
            if precision == "*":
                if k >= len(items):
                    return done()
                w = star()
                if w is None:
                    return done()
                precision = str(w) if w >= 0 else None
            if k >= len(items):
                return done()
            what, vals = items[k]
            cut = (lambda s: s[:int(precision)]) if kind == "s" and precision is not None else (lambda s: s)
            if what == "empty":
                k += 1
                out += pad_text("", tflags, width)
                continue
            if what == "str":
                k += 1
                if kind == "s":
                    out += pad_text(letters(cut(vals)), tflags, width)
                elif kind == "c" and len(vals) == 1:
                    out += pad_text(letters(vals), tflags, width)
                elif kind in "feEgG":
                    out += convert(text_number(letters(vals))[0], flags, width, precision, kind)
                else:
                    raise StrNum("%" + kind)
                continue
            if kind == "s":
                # Text whole, or the letter codes ahead in this argument.
                end = sub
                if what == "text":
                    end = len(vals)
                else:
                    while end < len(vals) and letter(vals[end]):
                        end += 1
                if end > sub:
                    run = [int(c) for c in vals[sub:end]]
                    step(end - sub)
                    out += pad_text(letters(cut(run)), tflags, width)
                    continue
            v = vals[sub]
            step()
            if isinstance(v, int) and kind in "diuxXo" and (v < 2 ** 63 if kind in "di" else v >= 0):
                out += convert(v, flags, width, precision, kind)
            elif not fits(float(v), kind):
                out += convert(float(v), flags, width, precision, "e")
            elif kind in "cs":
                out += pad_text(letters([int(v)]), tflags, width)
            else:
                out += convert(float(v), flags, width, precision, kind)
        if not convs or k >= len(items):
            return done()


def tens(x):
    """floor(log10(x)) of a finite x > 0, with log10 rounded to the nearest double as MATLAB's is: the log10 of
    999999999999999 rounds to 15, so its floor is 15 and not 14."""
    with localcontext() as ctx:
        ctx.prec = 60
        return math.floor(float(Decimal(x).log10()))


def digits_for(big):
    """num2str's significant digits for a value of size big: floor(log10(big)) + 5, from 5 to 16."""
    return min(max(tens(big) + 5, 5), 16)


def num2str(x):
    """num2str(x) of a number: a whole one under 2^53 with all its digits, a larger one with %.16g, any other with
    %.{n}g. -0 is 0."""
    x = float(x) + 0.0
    if not np.isfinite(x):
        return "NaN" if np.isnan(x) else "Inf" if x > 0 else "-Inf"
    if x.is_integer():
        return "%d" % int(x) if abs(x) < FLINT else "%.16g" % x
    return "%.*g" % (digits_for(abs(x)), x)


def whole(x):
    """A whole number with all its digits, whatever its size: int2str."""
    x = float(x)
    return "%d" % int(x) if math.isfinite(x) else num2str(x)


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


def num2str_rows(a, digits=None, int2str=False):
    """num2str of a real 2-D array a: the rows of a char matrix, in the layout MATLAB R2026b shows. With no digits and
    only whole values under 2^53 (or Inf, NaN): '%{w}.0f' with w = floor(log10(m)) + 3, m the largest |x| with 314 for
    Inf and NaN. int2str takes this layout for whole values of any size. Else '%{d+7}.{d}g', d from the same m, with
    a space column before a minus that touches the value before it, in a row with a negative value. Then strvcat and
    strtrim. -0 is 0."""
    a = np.asarray(a, dtype=np.float64) + 0.0
    rows, cols = a.shape
    flat = [float(x) for x in a.reshape(-1)]
    m = max([abs(x) if math.isfinite(x) else 314.0 for x in flat], default=0.0)
    top = max([abs(x) for x in flat if math.isfinite(x)], default=0.0)
    if digits is None and all(not math.isfinite(x) or x.is_integer() for x in flat) and (int2str or top < FLINT):
        width = 3 if m == 0 else tens(m) + 3
        lines = ["".join(convert(x, "", str(width), "0", "f") for x in row) for row in a.tolist()]
        return strtrim(strvcat(lines))
    d = digits
    if d is None:
        d = 1 if m == 0 else digits_for(m)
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
    """num2str(A, format) of a 2-D array, as MATLAB R2026b shows. Each row goes through sprintf (or write, given the
    row's values and a list for the passes), which gives the text of each pass of the format. Passes of one length go
    side by side as they are. When the lengths differ, each pass loses the spaces at its end and goes to the right of
    the longest length. Then strvcat and strtrim. LeftError with the flag - and passes of other lengths."""
    write = write or (lambda vals, passes: sprintf(fmt, [vals], passes))
    grid = []
    for row in np.asarray(a, dtype=np.float64).tolist():
        passes = []
        write([float(x) + 0.0 for x in row], passes)
        grid.append(passes)
    sizes = [len(units(s)) for passes in grid for s in passes]
    most = max(sizes, default=0)
    even = all(n == most for n in sizes)
    if not even and any(len(p) > 1 and "-" in p[0] for p in pieces(fmt)):
        raise LeftError()
    lines = ["".join(s if even else " " * (most - len(units(s.rstrip(" ")))) + s.rstrip(" ") for s in passes) for passes in grid]
    return strtrim(strvcat(lines))


_NUM = r"(?:(\d[\d,]*(?:\.\d*)?|\.\d+)(?:[eE]([+-]?\d+))?|(inf|nan))"
_WS = r"[ \t\n\v\f\r]*"
_PARSE = re.compile(rf"([+-]?)(?:{_NUM}(?:{_WS}([+-]){_WS}{_NUM}?([ij]))?|{_NUM}?([ij]))", re.IGNORECASE)


def text_number(text):
    """The number a text of a string array holds, for double and sprintf: (re, im), or (nan, 0) when it is not one number.
    White space around it is left out; commas between the digits before the point are left out; e or E starts an exponent (d and D do not:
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


_BLANK = " \t\n\v\f\r"
_REAL = re.compile(r"0x(?=\.?[0-9a-f])[0-9a-f]*\.?[0-9a-f]*(?:p[+-]?[0-9]+)?|(?:[0-9]+\.?[0-9]*|\.[0-9]+)(?:e[+-]?[0-9]+)?|inf|nan", re.IGNORECASE)


def str2double(text):
    """MATLAB's str2double of one text: (re, im, two), or (nan, 0, False) when it is not one number. two: it has both
    parts. The rules of text.js str2double, read here one token at a time."""
    s = text.replace(",", "").strip(_BLANK)
    at, none = 0, (math.nan, 0.0, False)

    def blanks():
        nonlocal at
        while at < len(s) and s[at] in _BLANK:
            at += 1

    def number():
        """The number that starts here, with its own sign, or None."""
        nonlocal at
        start = at + (s[at:at + 1] in ("+", "-") and at < len(s))
        m = _REAL.match(s, start)
        if not m:
            return None
        t, sign = m.group().lower(), -1.0 if s[at] == "-" else 1.0
        at = m.end()
        if not t.startswith("0x"):
            return sign * float(t)
        if t.endswith("e") and "p" not in t and (at == len(s) or s[at] in _BLANK):
            return None
        try:
            return sign * float.fromhex(t)
        except OverflowError:
            return sign * math.inf

    def times():
        """Goes past * with white space around it."""
        nonlocal at
        keep = at
        blanks()
        if s[at:at + 1] != "*":
            at = keep
            return False
        at += 1
        blanks()
        return True

    def part(first):
        """(value, imaginary) of the part that starts here, or None. i alone or i * a number has a sign only when first."""
        nonlocal at
        keep = at
        sign = 1.0
        if first and s[at:at + 1] in ("+", "-") and at < len(s):
            sign = -1.0 if s[at] == "-" else 1.0
            at += 1
            blanks()
        if s[at:at + 1] in ("i", "j") and at < len(s) and s[at:at + 3].lower() != "inf":
            at += 1
            if not times():
                return sign, True
            x = number()
            return None if x is None else (sign * x, True)
        at = keep
        x = number()
        if x is None:
            return None
        keep = at
        if not times():
            blanks()
        if s[at:at + 1] in ("i", "j") and at < len(s):
            at += 1
            return x, True
        at = keep
        return x, False
    one = part(True)
    if one is None:
        return none
    blanks()
    if at == len(s):
        x, imaginary = one
        return (0.0, x, False) if imaginary and x != 0 else (x, 0.0, False)
    if s[at] not in "+-":
        return none
    sign = -1.0 if s[at] == "-" else 1.0
    at += 1
    blanks()
    two = part(False)
    if two is None or at != len(s) or one[1] == two[1]:
        return none
    second = sign * two[0]
    return (second, one[0], True) if one[1] else (one[0], second, True)


def cnum2str(re, im, digits=None, keep=False):
    """num2str of a complex number, a+bi or a-bi, as MATLAB R2026b shows. Whole parts as num2str writes each (%d, or
    %.16g when a part is 2^53 or more); else each part with %.{n}g, where n is floor(log10(|z|)) + 5, from 5 to 16,
    from NumPy's abs of z (the largest finite part when |z| is Inf), or the n given. Inf and NaN as words. A zero is
    0 whatever its sign. When the imaginary part is zero only the real part is written, unless keep is true:
    string(z) keeps it, as 1+0i."""
    re, im = float(re), float(im)

    def is_whole(x):
        return not math.isfinite(x) or x.is_integer()
    if digits is None and is_whole(re) and is_whole(im):
        top = max([abs(x) for x in (re, im) if math.isfinite(x)], default=0.0)

        # With Inf or NaN in a part, the other part is what sprintf('%d') writes: every digit up to int64, %e past it.
        both = math.isfinite(re) and math.isfinite(im)

        def fmt(x):
            if not both:
                return "%d" % int(x) if -2.0 ** 63 <= x < 2.0 ** 63 else "%e" % x
            return "%d" % int(x) if top < FLINT else "%.16g" % x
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
        return fmt(x + 0.0) if math.isfinite(x) else "NaN" if math.isnan(x) else "Inf" if x > 0 else "-Inf"
    if im == 0 and not keep:
        return part(re)
    return f"{part(re)}{'-' if im < 0 else '+'}{part(abs(im))}i"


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
