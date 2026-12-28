#!/usr/bin/env python3
"""
  Alisti Helpers Reference

  Copyright (c) 2026, Augusto Damasceno.
  All rights reserved.

  SPDX-License-Identifier: BSD-2-Clause
"""

__author__ = "Augusto Damasceno"
__version__ = "0.1"
__copyright__ = "Copyright (c) 2026, Augusto Damasceno."
__license__ = "BSD-2-Clause"

# The functions of alisti/src/helpers.js with Python and NumPy, in the same order of checks: re and str for text,
# unicodedata for the kinds of letters, NumPy for arrays. oracle.py calls run().

import re
import unicodedata

import numpy as np

import oracle as O
from oracle import EngineError

FUNCTIONS = O.HELPERS
TWO = {"plus": "+", "minus": "-", "times": ".*", "rdivide": "./", "ldivide": ".\\", "power": ".^", "mtimes": "*", "mrdivide": "/", "mldivide": "\\",
       "mpower": "^", "eq": "==", "ne": "~=", "lt": "<", "gt": ">", "le": "<=", "ge": ">="}
ONE = {"uminus": "neg", "uplus": "pos", "transpose": ".'", "ctranspose": "'"}
NO_TEXT = np.zeros((0, 0), dtype="<U1")
# White space in MATLAB, by the codes that isspace gives as true there.
WHITE = {*range(9, 14), *range(28, 33), 0x1680, *range(0x2000, 0x2007), 0x2008, 0x2009, 0x200A, 0x2028, 0x2029, 0x205F, 0x3000}
BLANK_END = re.compile("[" + "".join(map(chr, sorted(WHITE | {0}))) + "]*\\Z")


def val(v):
    return ("value", v)


def op(kind, *values):
    return O.evaluate((kind, *map(val, values)), {})


def call(name, f, values, n):
    """The outputs of another function. An error in it names this one."""
    try:
        return O.results(("call", f, *map(val, values)), {}, n)
    except EngineError as e:
        raise EngineError(e.code, name if e.name in ("", f) else e.name) from None


def flags(a):
    return np.array(a, dtype=bool)


def flag(yes):
    return flags([[yes]])


def raw(v):
    """The NumPy array of numbers, letters as codes, or logical values."""
    return v.v if O.is_typed(v) else np.asarray(O.as2d(O.codes(v)))


def array(v):
    return v.v if O.is_box(v) else O.as2d(v)


def like(v, a):
    """a, an array picked from array(v), as a value of the kind of v."""
    if O.is_box(v):
        return O._box(v, *a.shape, list(a.reshape(-1)))
    return O.tidy(np.ascontiguousarray(a))


def starts(v, word):
    s = O.word_of(v)
    return bool(s) and word.lower().startswith(s.lower())


def is_text(v):
    return O.is_char(v) or O.is_str(v) or O.is_cell(v)


# ----- text -----

def deblank(name, v):
    if O.is_str(v):
        return O.strings(*v.shape, [None if s is None else BLANK_END.sub("", s, count=1) for s in v.reshape(-1)])
    if O.is_cell(v):
        return O.Cell(O.objects(*v.v.shape, [deblank(name, x) for x in O._items(v)]))
    if O.is_struct(v) or O.is_fn(v) or O.is_logical(v):
        raise EngineError("needtext", name)
    a = raw(v)
    keep = a != 0
    if O.is_char(v):
        keep = keep & ~np.isin(a, list(WHITE))
    used = np.flatnonzero(keep.any(axis=0)) if a.size else []
    return like(v, array(v)[:, :used[-1] + 1] if len(used) else array(v)[:0, :0])


def cellstr(name, v):
    if O.is_str(v):
        return O.Cell(O.objects(*v.shape, [O._one_text(s or "") for s in v.reshape(-1)]))
    if O.is_cell(v):
        items = O._items(v)
        if not all(O.is_char(x) or (O.is_str(x) and x.size == 1 and x[0, 0] is not None) for x in items):
            raise EngineError("celltext", name)
        return O.Cell(O.objects(*v.v.shape, [x if O.is_char(x) else O._one_text(x[0, 0]) for x in items]))
    if not O.is_char(v):
        raise EngineError("needtext", name)
    rows = [BLANK_END.sub("", O.text_of(row), count=1) for row in v] if v.size else [""]
    return O.Cell(O.objects(len(rows), 1, [O._one_text(s) for s in rows]))


def blanks(name, v):
    if O.is_char(v) or O.is_str(v) or O.is_fn(v) or O.is_cell(v) or O.is_struct(v) or O.is_complex(v) or O.numel(v) > 1:
        raise EngineError("wholenum", name)
    n = raw(v).reshape(-1)[0] if O.numel(v) else 0
    if not np.isfinite(n) or n != np.floor(n):
        raise EngineError("wholenum", name)
    if n > O.MAX:
        raise EngineError("big")
    return np.full((1, max(int(n), 0)), " ", dtype="<U1")


def splitlines(name, v):
    kind, size, items = O._texts(name, v)
    kind = "string" if kind == "string" else "cell"
    parts = [[None] if s is None else re.split("\r\n|\n|\r", s) for s in items]
    if len({len(p) for p in parts}) > 1:
        raise EngineError("splitcount", name)
    count = len(parts[0]) if parts else 1
    if count == 1:
        return O._back(kind, size, [p[0] for p in parts])
    if len(parts) == 1:
        return O._back(kind, (count, 1), parts[0])
    if size[1] > 1:
        raise EngineError("splitshape", name)
    return O._back(kind, (len(parts), count), sum(parts, []))


def count(name, values):
    _, size, items = O._texts(name, values[0])
    parts = O._texts(name, values[1])[2]
    if None in parts:
        raise EngineError("missing", name)
    fold = lambda s: s  # noqa: E731
    if len(values) > 2:
        tf = values[3] if len(values) == 4 else None
        if (tf is None or not starts(values[2], "IgnoreCase") or O.is_cell(tf) or O.is_struct(tf) or O.is_str(tf) or O.is_fn(tf) or O.is_char(tf)
                or O.is_complex(tf) or O.numel(tf) != 1 or np.isnan(raw(tf)[0, 0])):
            raise EngineError("textopt", name)
        if raw(tf)[0, 0]:
            fold = O._lower
    # The first part that fits at a place is the one that a regular expression takes. '' is not taken right after another
    # part, and there the parts that come after it in the list are tried.
    solid = re.compile("|".join(re.escape(fold(p)) for p in parts if p) or "(?!)", re.S)
    every = re.compile("|".join(re.escape(fold(p)) for p in parts) if parts else "(?!)", re.S)

    def one(s):
        s = fold(s)
        if "" not in parts:
            return len(solid.findall(s))
        n = at = 0
        m = None
        while at <= len(s):
            m = (solid if m and m[0] else every).match(s, at)
            n += m is not None
            at += len(m[0]) if m and m[0] else 1
        return n
    out = [0 if s is None else one(s) for s in items]
    return O.tidy(np.array(out, dtype=np.float64).reshape(size))


def spots(name, v, size, least):
    """('text' | 'at', the value for each text) of a place given as text or as whole numbers."""
    def fits(n, own):
        if n != 1 and tuple(own) != tuple(size):
            raise EngineError("cmpsize", name)
    total = size[0] * size[1]
    if is_text(v):
        _, own, items = O._texts(name, v)
        fits(len(items), own)
        return "text", items * total if len(items) == 1 else items
    if O.is_fn(v) or O.is_struct(v) or O.is_logical(v):
        raise EngineError("extractpos", name)
    a = raw(v)
    fits(a.size, a.shape)
    if O.is_complex(v) or not all(np.isfinite(x) and x == np.floor(x) and x >= least for x in a.reshape(-1)):
        raise EngineError("extractpos", name)
    items = [int(x) for x in a.reshape(-1)]
    return "at", items * total if len(items) == 1 else items


def insert(name, values, after):
    kind, size, items = O._texts(name, values[0])
    how, where = spots(name, values[1], size, 0 if after else 1)
    _, own, more = O._texts(name, values[2])
    if len(more) != 1 and own != size:
        raise EngineError("cmpsize", name)
    more = more * len(items) if len(more) == 1 else more
    out = []
    for s, p, new in zip(items, where, more):
        # A <missing> put in a text leaves no text: <missing> among strings, and '' in the other kinds.
        gone = None if kind == "string" else ""
        if s is None:
            out.append(None)
        elif how == "at":
            k = p if after else p - 1
            if k > len(s):
                raise EngineError("extractpos", name)
            out.append(gone if new is None else s[:k] + new + s[k:])
        elif p is None or p not in s:
            out.append(s)
        else:
            out.append(gone if new is None else re.sub(re.escape(p), lambda m: m[0] + new if after else new + m[0], s))
    return O._back(kind, size, out)


def erase_between(name, values):
    kind, size, items = O._texts(name, values[0])
    edge = None
    if len(values) > 3:
        ok = len(values) == 5 and starts(values[3], "Boundaries")
        edge = [w for w in ("inclusive", "exclusive") if ok and starts(values[4], w)]
        if not edge:
            raise EngineError("textopt", name)
        edge = edge[0]
    (a_is, first), (b_is, last) = spots(name, values[1], size, 1), spots(name, values[2], size, 0)
    # Each mark goes away with what is between them, or stays.
    a_goes = a_is == "at" if edge is None else edge == "inclusive"
    b_goes = b_is == "at" if edge is None else edge == "inclusive"
    out = []
    for s, a, b in zip(items, first, last):
        if s is None:
            out.append(None)
            continue
        if ((a_is == "at" and a > len(s) + 1) or (b_is == "at" and b > len(s))
                or (a_is == b_is == "at" and a > b + (-1 if edge == "exclusive" else 1))):
            raise EngineError("extractpos", name)
        if a is None or b is None:
            out.append(s)
        elif a_is == b_is == "text":
            pair = re.compile(re.escape(a) + ".*?" + re.escape(b), re.S)
            out.append(pair.sub(lambda m, a=a, b=b: "" if edge == "inclusive" else a + b, s) if a + b else s)
        else:
            # One mark is a letter's place. The other is a place too, or the first match on its side.
            i = a - 1 if a_is == "at" else s.find(a)
            start = i if a_goes else i + (1 if a_is == "at" else len(a))
            j = b - 1 if b_is == "at" else s.find(b, start)
            end = j + (0 if not b_goes else 1 if b_is == "at" else len(b))
            behind = b_is == "at" and b < (i if a_is == "at" and a_goes else i + (1 if a_is == "at" else len(a)))
            out.append(s if i < 0 or j < 0 or behind else s[:start] + s[max(start, end):])
    return O._back(kind, size, out)


def reverse(name, v):
    kind, size, items = O._texts(name, v)
    return v if O.is_char(v) and not v.size else O._back(kind, size, [None if s is None else s[::-1] for s in items])


KINDS = {"alpha": "L", "alphanum": "L Nd", "cntrl": "Cc Cf Zl Zp", "digit": "Nd", "graphic": "L M N P S", "lower": "Ll", "print": "L M N P S Zs",
         "punct": "P", "upper": "Lu"}
HEX = {*b"0123456789ABCDEFabcdef", *range(0xFF21, 0xFF27), *range(0xFF41, 0xFF47)}


def letter_is(c, kind):
    if kind == "wspace":
        return c in WHITE
    group = unicodedata.category(chr(c))
    return c in HEX or group == "Nd" if kind == "xdigit" else group in KINDS[kind].split() or group[0] in KINDS[kind].split()


def which(a, kind):
    """kind of each code of a. A code past 65535 starts again from 0, and one below 0 is no letter."""
    known = {}

    def one(x):
        if x not in known:
            known[x] = bool(np.isfinite(x)) and int(x) >= 0 and letter_is(int(x) % 65536, kind)
        return known[x]
    return flags([one(x) for x in np.asarray(a, dtype=np.float64).reshape(-1)]).reshape(a.shape)


def letters(name, v, kind):
    if O.is_str(v):
        s = O._single(name, v)
        return which(np.array([[ord(c) for c in s]], dtype=np.float64), kind) if s else flags(np.zeros((0, 0)))
    if O.is_char(v):
        return which(O.codes(v), kind)
    return np.zeros(O.shape(v), dtype=bool)


def isstrprop(name, v, word):
    kind = (O.word_of(word) or "").lower()
    if kind not in {*KINDS, "wspace", "xdigit"}:
        raise EngineError("letterkind", name)

    def one(x):
        if O.is_fn(x) or O.is_logical(x) or O.is_complex(x) or O.is_cell(x) or O.is_struct(x) or O.is_str(x):
            raise EngineError("needtext", name)
        return which(raw(x), kind)
    if O.is_str(v):
        every = [np.zeros((0, 0), dtype=bool) if s is None else which(np.array([ord(c) for c in s], dtype=np.float64).reshape(1, -1), kind) for s in v.reshape(-1)]
        return every[0] if len(every) == 1 else O.Cell(O.objects(*v.shape, every))
    return O.Cell(O.objects(*v.v.shape, [one(x) for x in O._items(v)])) if O.is_cell(v) else one(v)


def strtok(name, v, given):
    def codes_of(x):
        if O.is_str(x):
            if any(s is None for s in x.reshape(-1)):
                raise EngineError("missing", name)
            return [ord(c) for s in x.reshape(-1) for c in s]
        if O.is_cell(x):
            return [c for y in O._items(x) for c in codes_of(y)]
        if O.is_fn(x) or O.is_struct(x):
            raise EngineError("needtext", name)
        return [float(c) for c in np.real(raw(x)).reshape(-1)]
    marks = [9, 10, 11, 12, 13, 32] if given is None else codes_of(given)

    def span(items):
        """(first letter of the piece, first one after it)."""
        solid = [i for i, c in enumerate(items) if c not in marks]
        a = solid[0] if solid else len(items)
        return a, next((i for i in range(a, len(items)) if items[i] in marks), len(items))

    def one(x):
        a = array(x)
        line = a.reshape(-1, order="F")[:max(a.shape) if a.size else 0]
        i, j = span([float(c) for c in np.real(raw(x)).reshape(-1, order="F")[:line.size]])
        return [like(x, a[:0, :0] if not p.size else p.reshape(-1, 1) if a.shape[1] == 1 and a.shape[0] > 1 else p.reshape(1, -1)) for p in (line[i:j], line[j:])]
    if O.is_str(v):
        both = []
        for s in v.reshape(-1):
            i, j = (0, 0) if s is None else span([ord(c) for c in s])
            both.append((None, "") if s is None else (s[i:j], s[j:]))
        return [O.strings(*v.shape, [b[k] for b in both]) for k in (0, 1)]
    if O.is_cell(v):
        both = [one(x) if O.is_char(x) else (x, np.zeros((0, 0))) for x in O._items(v)]
        return [O.Cell(O.objects(*v.v.shape, [b[k] for b in both])) for k in (0, 1)]
    if O.is_fn(v) or O.is_struct(v):
        raise EngineError("needtext", name)
    return one(v)


def str2num(name, v, names):
    if not O.is_char(v) and not (O.is_str(v) and v.size == 1 and v[0, 0] is not None):
        raise EngineError("onetext", name)
    rows = [v[0, 0]] if O.is_str(v) else [O.text_of(row) for row in v]
    out = None
    if "".join(rows).strip():
        node = O.tree("[" + ";".join(O.uncomment(s) for s in rows) + "]")
        try:
            if node is not None and node[0] == "matrix" and not any(O.uncomment(s) != s for s in rows[-1:]):
                w = O.child(names)
                every = O.evaluate_all(node[1], w) if len(node) == 2 and len(node[1]) == 1 else []
                out = every[0] if len(every) == 1 and O.is_fn(every[0]) else O.evaluate(node, w)
        except EngineError:
            out = None
    ok = out is not None and not is_text(out)
    return [out if ok else np.zeros((0, 0)), flag(ok)]


# ----- cell arrays and structs -----

def cell2mat(name, c):
    if not O.is_cell(c):
        raise EngineError("cellfirst", name)
    items = O._items(c)
    if not items:
        return np.zeros((0, 0))
    if any(O.is_cell(x) for x in items):
        raise EngineError("cellmat", name)
    if len(items) == 1:
        return items[0]
    if any(O.is_fn(x) for x in items):
        raise EngineError("cellmat", name)

    def line(pieces, side):
        if len({O.shape(x)[side] for x in pieces if O.shape(x) != (0, 0)}) > 1:
            raise EngineError("cellmat", name)
        return O.join_values([[x] for x in pieces] if side else [pieces])
    try:
        if c.v.shape[0] < c.v.shape[1]:
            return line([line(list(row), 0) for row in c.v], 1)
        return line([line(list(col), 1) for col in c.v.T], 0)
    except EngineError as e:
        raise EngineError("big" if e.code == "big" else "cellmat", name) from None


def steps_of(name, values):
    out = []
    for v in values:
        if O.is_cell(v):
            out.append(("()", *(("all",) if O.is_char(x) and O.text_of(x) == ":" else val(x) for x in O._items_f(v))))
        elif O.word_of(v) is None:
            raise EngineError("fieldsteps", name)
        else:
            out.append((".", O.word_of(v)))
    return out


def getfield(name, values):
    steps = [s for s in steps_of(name, values[1:]) if len(s) > 1]
    if not steps:
        return values[0]
    found = O.reach(("get", name, *steps), {name: values[0]}, 1)
    if not found:
        raise EngineError("list", name)
    return found[0]


def setfield(name, values):
    s, rhs = values[0], values[-1]
    if not O.is_struct(s):
        # An empty value of any kind but a string becomes a struct, as MATLAB.
        if O.is_fn(s) or O.is_str(s) or O.shape(s) != (0, 0):
            raise EngineError("structarg", name)
        s = None
    steps = steps_of(name, values[1:-1])
    if not any(x[0] == "." for x in steps) or any(len(x) == 1 for x in steps):
        raise EngineError("fieldsteps", name)
    if steps[-1][0] == "()" and O.is_mat(rhs) and not O.is_str(rhs) and rhs.shape == (0, 0):
        rhs = O.NOTHING
    return O.put(s, steps, rhs, {})


def is_plain(s):
    return O.is_struct(s) and O.object_of(s) is None


def orderfields(name, values):
    s = values[0]
    how = values[1] if len(values) > 1 else None
    if not is_plain(s):
        raise EngineError("structarg", name)
    if how is None:
        order = sorted(s.fields)
    elif is_plain(how):
        order = how.fields
    elif O.is_str(how):
        order = list(how.reshape(-1))
    elif O.is_cell(how) and all(O.is_char(x) for x in O._items(how)):
        order = [O.word_of(x) for x in O._items(how)]
    elif O.is_cell(how) or O.is_struct(how) or O.is_fn(how) or O.is_char(how) or O.is_logical(how) or O.is_complex(how):
        raise EngineError("fieldorder", name)
    else:
        places = {float(k + 1): f for k, f in enumerate(s.fields)}
        order = [places.get(float(k)) for k in raw(how).reshape(-1)]
    if sorted(map(str, order)) != sorted(s.fields) or None in order:
        raise EngineError("fieldorder", name)
    return [O.with_fields(s, order, only=True), O.tidy(np.array([s.fields.index(f) + 1 for f in order], dtype=np.float64).reshape(-1, 1))]


def struct2cell(name, s):
    if not is_plain(s):
        raise EngineError("structarg", name)
    if s.v.shape[1] != 1:
        raise EngineError("thirddim", name)
    return O.Cell(O.objects(len(s.fields), s.v.size, [rec[f] for f in s.fields for rec in O._items(s)]))


def cell2struct(name, values):
    c, given = values[:2]
    dim = values[2] if len(values) > 2 else 1
    if not O.is_cell(c):
        raise EngineError("cellfirst", name)
    if O.is_mat(dim) or O.is_box(dim) or O.is_fn(dim) or dim not in (1, 2):
        raise EngineError("textdim", name)
    if O.is_str(given):
        fields = list(given.reshape(-1))
    elif O.is_char(given):
        fields = [O.text_of(row) for row in given]
    elif O.is_cell(given) and all(O.is_char(x) for x in O._items(given)):
        fields = [O.word_of(x) for x in O._items_f(given)]
    else:
        raise EngineError("cellfields", name)
    table = c.v.T if dim == 1 else c.v
    if len(fields) != table.shape[1]:
        raise EngineError("cellfields", name)
    for k, f in enumerate(fields):
        if not O.field_name(f) or f in fields[:k]:
            raise EngineError("fieldname", f or name)
    return O.Struct(fields, O.objects(table.shape[0], 1, [dict(zip(fields, row)) for row in table]))


# ----- arrays -----

def floats(name, v):
    if O.is_fn(v) or O.is_char(v) or O.is_str(v) or O.is_cell(v) or O.is_struct(v) or (O.is_typed(v) and v.kind != "single"):
        raise EngineError("floatonly", name)
    return raw(v)


def mirrored(name, values, conj):
    a = floats(name, values[0])
    sign = 1
    if len(values) > 1:
        if not starts(values[1], "skew") and not starts(values[1], "nonskew"):
            raise EngineError("skewopt", name)
        sign = -1 if starts(values[1], "skew") else 1
    b = a.conj().T if conj else a.T
    return a.shape[0] == a.shape[1] and np.array_equal(a, -b if sign < 0 else b)


DIRECTIONS = ("ascend", "descend", "monotonic", "strictascend", "strictdescend", "strictmonotonic")


def sort_keys(v):
    """Each value as (is it NaN or <missing>, its place among the others as a tuple)."""
    if O.is_str(v):
        return O.objects(*v.shape, [(s is None, s or "") for s in v.reshape(-1)])
    a = raw(v)
    if np.iscomplexobj(a):
        return O.objects(*a.shape, [(bool(np.isnan(z)), (np.hypot(z.real, z.imag), np.arctan2(z.imag, z.real))) for z in a.reshape(-1)])
    return O.objects(*a.shape, [(bool(np.isnan(x)), 0 if np.isnan(x) else int(x) if a.dtype.kind in "iu" else float(x)) for x in a.reshape(-1)])


def in_order(lane, way):
    """Is the list lane, of values (missing, key), in this order? NaN goes last upwards and first downwards."""
    strict = way.startswith("strict")
    if strict and any(gone for gone, _ in lane):
        return False
    lane = [(gone, () if gone else (key,)) for gone, key in lane]
    pairs = list(zip(lane, lane[1:]))
    if way.endswith("descend"):
        pairs = [(b, a) for a, b in pairs]
    return all(a < b if strict else a <= b for a, b in pairs)


def issorted(name, values):
    v, rest = values[0], list(values[1:])
    if O.is_fn(v):
        raise EngineError("fnop", name)
    if O.is_struct(v):
        raise EngineError("structop", name)
    if O.is_absent(v):
        raise EngineError("missing", name)
    if O.is_cell(v):
        if rest:
            raise EngineError("sortedopt", name)
        if min(v.v.shape) > 1:
            raise EngineError("vector", name)
        _, size, items = O._texts(name, v)
        v = O.strings(*size, items)
    dim, rows, way = 0, False, "ascend"
    if rest and not O.is_char(rest[0]) and not O.is_str(rest[0]):
        d = rest.pop(0)
        bad = O.is_fn(d) or O.is_cell(d) or O.is_struct(d) or O.is_logical(d) or O.is_complex(d) or O.numel(d) != 1
        if bad or not np.isfinite(raw(d)[0, 0]) or raw(d)[0, 0] % 1 or raw(d)[0, 0] < 1:
            raise EngineError("dim", name)
        dim = int(raw(d)[0, 0])
    elif rest and starts(rest[0], "rows") and not O.is_str(v):
        rows = True
        rest.pop(0)
        if rest:
            raise EngineError("sortedopt", name)
    if rest:
        fits = [w for w in DIRECTIONS if starts(rest[0], w)]
        if len(rest) > 1 or len(fits) != 1:
            raise EngineError("sortedopt", name)
        way = fits[0]
    dim = dim or (2 if O.shape(v)[0] == 1 and not rows else 1)
    if not O.numel(v) or dim > 2:
        return True
    keys = sort_keys(v)
    if rows:
        lines = [[(gone, () if gone else (key,)) for gone, key in row] for row in keys]
        return all(a <= b for a, b in zip(lines, lines[1:]))
    lanes = [list(x) for x in (keys.T if dim == 1 else keys)]
    if way.endswith("monotonic"):
        return any(all(in_order(x, way.replace("monotonic", w)) for x in lanes) for w in ("ascend", "descend"))
    return all(in_order(x, way) for x in lanes)


def ndgrid(name, values, n):
    if any(O.is_fn(v) for v in values):
        raise EngineError("fnop", name)
    x, y = values[0], values[-1]
    rows, cols = O.numel(x), 1 if len(values) == 1 and n < 2 else O.numel(y)
    if rows * cols > O.MAX:
        raise EngineError("big")
    i, j = np.meshgrid(np.arange(rows), np.arange(cols), indexing="ij")
    return [like(x, array(x).reshape(-1, order="F")[i].reshape(rows, cols)), *([like(y, array(y).reshape(-1, order="F")[j].reshape(rows, cols))] if n > 1 else [])]


def poly(name, v):
    if O.is_fn(v) or O.is_char(v) or O.is_str(v) or O.is_cell(v) or O.is_struct(v):
        raise EngineError("polyarg", name)
    r, c = O.shape(v)
    if r != c and 1 not in (r, c):
        raise EngineError("polyarg", name)
    z = v
    if r == c:
        if O.is_logical(v) or (O.is_typed(v) and v.kind != "single"):
            raise EngineError("floatonly", name)
        if r > 1:
            z = call(name, "eig", [v], 1)[0]
    a = array(z).reshape(-1)
    a = a[np.isfinite(a)]
    out = np.float64(1)
    if O.is_typed(z):
        out = O.Typed(np.ones((1, 1), dtype=a.dtype))
    for x in a:
        root = like(z, np.array([[x]], dtype=a.dtype))
        out = op("-", O.join_values([[out, np.float64(0)]]), O.join_values([[np.float64(0), op(".*", root, out)]]))
    # Pairs a + bi and a - bi give real coefficients.
    if O.is_complex(out) and all(np.count_nonzero(a == x) == np.count_nonzero(a == np.conj(x)) for x in a):
        out = O.tidy(out.real.copy())
    return out


TEXT_ONLY = {"deblank", "cellstr", "splitlines", "count", "insertAfter", "insertBefore", "eraseBetween", "reverse", "isspace", "isletter", "strtok", "isStringScalar"}


def run(name, values, n, names):
    """The outputs of a call, as run of helpers.js."""
    a = values[0] if values else None
    if name.startswith("insert") and any(O.is_absent(v) for v in values[1:]):
        raise EngineError("needtext", name)
    if name in TEXT_ONLY and O.is_absent(a):
        if name.startswith("is"):
            return [flag(False) if name == "isStringScalar" else np.zeros(a.shape, dtype=bool)]
        raise EngineError("needtext", name)
    if name in TWO:
        return [op(TWO[name], *values)]
    if name in ONE:
        return [op(ONE[name], a)]
    beside = lambda f: call(name, f, [a, np.zeros((0, 0)), *values[1:]] if len(values) > 1 else [a], 1)[0]  # noqa: E731
    if name == "colon":
        return [op("range", *values)]
    if name == "newline":
        return [np.array([["\n"]], dtype="<U1")]
    if name in ("deblank", "cellstr", "blanks", "splitlines", "reverse"):
        return [{"deblank": deblank, "cellstr": cellstr, "blanks": blanks, "splitlines": splitlines, "reverse": reverse}[name](name, a)]
    if name in ("count", "getfield", "setfield", "cell2struct", "eraseBetween"):
        return [{"count": count, "getfield": getfield, "setfield": setfield, "cell2struct": cell2struct, "eraseBetween": erase_between}[name](name, values)]
    if name in ("insertAfter", "insertBefore"):
        return [insert(name, values, name == "insertAfter")]
    if name in ("isspace", "isletter"):
        return [letters(name, a, "wspace" if name == "isspace" else "alpha")]
    if name == "isstrprop":
        return [isstrprop(name, a, values[1])]
    if name == "strtok":
        return strtok(name, a, values[1] if len(values) > 1 else None)
    if name == "str2num":
        return str2num(name, a, names)
    if name == "isStringScalar":
        return [flag(O.is_str(a) and a.size == 1)]
    if name == "isvarname":
        s = O.word_of(a)
        return [flag(O.field_name(s) and len(s) <= 2048)]
    if name == "iskeyword":
        words = sorted(O.RESERVED)
        return [flag(O.word_of(a) in words) if values else O.Cell(O.objects(len(words), 1, [O._one_text(w) for w in words]))]
    if name in ("cell2mat", "struct2cell", "poly"):
        return [{"cell2mat": cell2mat, "struct2cell": struct2cell, "poly": poly}[name](name, a)]
    if name == "orderfields":
        return orderfields(name, values)
    if name in ("height", "width"):
        return [np.float64(O.shape(a)[name == "width"])]
    if name == "range":
        return [op("-", beside("max"), beside("min"))]
    if name == "bounds":
        return [beside(f) for f in ("min", "max")[:max(n, 1)]]
    if name == "issorted":
        return [flag(issorted(name, values))]
    if name in ("issymmetric", "ishermitian"):
        return [flag(mirrored(name, values, name == "ishermitian"))]
    if name == "ndgrid":
        return ndgrid(name, values, n)
    m = floats(name, a)
    keep = {"isdiag": lambda x: np.diag(np.diag(x)) if min(x.shape) else x, "istril": np.tril, "istriu": np.triu}[name]
    if name == "isdiag":
        i, j = np.indices(m.shape)
        return [flag(not np.any((m != 0) & (i != j)))]
    return [flag(np.array_equal(m != 0, keep(m != 0)))]
