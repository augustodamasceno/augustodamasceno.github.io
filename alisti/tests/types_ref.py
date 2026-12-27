#!/usr/bin/env python3
"""
  Alisti Types Reference

  Copyright (c) 2026, Augusto Damasceno.
  All rights reserved.

  SPDX-License-Identifier: BSD-2-Clause
"""

__author__ = "Augusto Damasceno"
__version__ = "0.1"
__copyright__ = "Copyright (c) 2026, Augusto Damasceno."
__license__ = "BSD-2-Clause"

# The reference of alisti/src/types.js. A single or integer value is a common.Typed: a 2-D NumPy array of float32 or int8 to
# uint64. NumPy's integers wrap around and MATLAB's stop at the limits, so integers are worked out here in Python's own
# whole numbers and fractions. The results of single are NumPy's, on float32 arrays.

import math
import re
import warnings
from fractions import Fraction

import numpy as np

import oracle as O
from common import Typed

INTS = ["int8", "int16", "int32", "int64", "uint8", "uint16", "uint32", "uint64"]
KINDS = ["single", *INTS]
NUMERIC = ["double", *KINDS]
FUNCTIONS, EXTRA = O.TYPES, O.TYPES_EXTRA
PASS = {"iscell", "isstruct", "cellfun", "arrayfun", "structfun", "num2cell", "struct", "fieldnames", "isfield", "rmfield", "class", "isequal",
        "ischar", "isstring", "iscellstr", "isnumeric", "numel", "length", "isempty", "islogical", "disp", "sprintf", "fprintf", "string",
        "horzcat", "vertcat", "cat", "ndims", "isvector", "isrow", "iscolumn", "isscalar", "ismatrix"}
MOVES = {"size", "reshape", "repmat", "fliplr", "flipud", "circshift", "flip", "rot90"}
AS_DOUBLE = {"double", "char", "logical", "not", "and", "or", "xor", "isnan", "isinf", "isfinite", "any", "all", "nnz", "find", "isreal", "cell",
             "rand", "randn", "true", "false", "NaN", "nan", "Inf", "inf"}
OF_SINGLE = {"sqrt", "exp", "expm1", "log", "log1p", "log2", "log10", "sin", "cos", "tan", "asin", "acos", "atan", "sinh", "cosh", "tanh", "asinh",
             "acosh", "atanh", "atan2", "hypot", "mod", "rem"}
ORDERED = {"sort", "unique", "cummax", "cummin"}


def fail(code, name=""):
    raise O.EngineError(code, name)


def is_typed(v):
    return isinstance(v, Typed)


def is_text(v):
    return O.is_char(v) or O.is_str(v)


def limits(kind):
    info = np.iinfo(kind)
    return int(info.min), int(info.max)


def held(x, kind):
    """A Python int inside the limits of an integer class."""
    lo, hi = limits(kind)
    return min(max(x, lo), hi)


def away(q):
    """A fraction to the nearest whole number, halves away from 0."""
    n = math.floor(abs(q) + Fraction(1, 2))
    return -n if q < 0 else n


def one(x, kind):
    """One value, a Python int, a Fraction or a float, in an integer class."""
    if isinstance(x, (float, np.floating)):
        if math.isnan(x):
            return 0
        if math.isinf(x):
            return limits(kind)[x > 0]
        x = Fraction(float(x))
    return held(away(Fraction(x)), kind)


def typed_whole(kind, node):
    """A whole number typed in int64( ) or uint64( ), alone or after a minus sign, keeps every digit, as in MATLAB.
    node: the argument in the tree of oracle.py. Returns the value, or None for anything else."""
    minus = isinstance(node, tuple) and node[0] == "neg"
    num = node[1] if minus else node
    if not (isinstance(num, tuple) and num[0] == "num" and re.fullmatch("[0-9]+", num[1]) and int(num[1]) >= 2 ** 53):
        return None
    return make([one(-int(num[1]) if minus else int(num[1]), kind)], (1, 1), kind)


LITERAL = re.compile(r"0([xXbB])([0-9A-Fa-f]+)(?:([suSU])(8|16|32|64))?")


def literal(text):
    """A whole number written in base 16 or 2, as types.js literal: 0x1F and 0b101 are of the smallest unsigned class
    that holds the digits written, or of the class after the digits, where s reads them as two's complement. None when
    the class does not hold the digits."""
    base, digits, sign, size = LITERAL.fullmatch(text).groups()
    hexa = base in "xX"
    bits = len(digits) * (4 if hexa else 1)
    width = int(size) if size else next((w for w in (8, 16, 32, 64) if bits <= w), None)
    x = int(digits, 16 if hexa else 2)
    if width is None or x >= 2 ** width:
        return None
    signed = bool(sign) and sign in "sS"
    if signed and x >= 2 ** (width - 1):
        x -= 2 ** width
    kind = f"{'int' if signed else 'uint'}{width}"
    return make([one(x, kind)], (1, 1), kind)


def make(items, shape, kind):
    dtype = "float32" if kind == "single" else kind
    out = np.empty(shape[0] * shape[1], dtype=dtype)
    for k, x in enumerate(items):
        out[k] = x
    return Typed(out.reshape(shape))


def double(v):
    """MATLAB's double: NumPy's astype, which goes to the nearest double."""
    return O.tidy(v.v.astype(np.float64)) if is_typed(v) else O.to_double(v)


def exact(v):
    """The values row by row: Python ints for integer classes, floats for the others."""
    if is_typed(v) and v.kind != "single":
        return [int(x) for x in v.v.reshape(-1)]
    return [float(x) for x in O.as2d(double(v)).reshape(-1)]


def convert(v, kind):
    if is_typed(v) and v.kind == kind:
        return v
    if kind == "single":
        with np.errstate(all="ignore"):
            return Typed((v.v if is_typed(v) else O.as2d(double(v))).astype(np.float32))
    return make([one(x, kind) for x in exact(v)], O.shape(v), kind)


def numbers(v, name):
    if O.is_fn(v):
        fail("fnop", name)
    if O.is_cell(v):
        fail("cellop", name)
    if O.is_struct(v):
        fail("structop", name)
    if O.is_str(v):
        fail("strop", name)
    if O.is_complex(v):
        fail("typedcomplex", name)
    return v


def pair(a, b, name):
    """The class that a and b give."""
    for v in (a, b):
        numbers(v, name)
    if is_typed(a) and is_typed(b):
        if a.kind != b.kind:
            fail("intmix", name)
        return a.kind
    t, other = (a, b) if is_typed(a) else (b, a)
    if t.kind != "single" and O.is_mat(other):
        fail("intmix", name)
    return t.kind


def each(f, a, b, name):
    """f on each pair of exact values, with broadcasting: (list, shape)."""
    size = O.broadcast(a, b)
    x, y = (np.array([*exact(v), None], dtype=object)[:-1].reshape(O.shape(v)) for v in (a, b))
    x, y = np.broadcast_to(x, size), np.broadcast_to(y, size)
    return [f(p, q) for p, q in zip(x.reshape(-1), y.reshape(-1))], size


def int_power(x, y):
    """x ** y for whole x and y >= 0, or an infinity past any limit."""
    if abs(x) <= 1 or y <= 64:
        return x ** (y if abs(x) > 1 else min(y, 2 + y % 2))
    return -math.inf if x < 0 and y % 2 else math.inf


def int_op(op, x, y, kind, name):
    whole = lambda v: isinstance(v, int) or v.is_integer()  # noqa: E731
    wide = kind in ("int64", "uint64")
    finite = math.isfinite(x) and math.isfinite(y)
    if op == "pow":
        if y != math.inf and not (math.isfinite(y) and whole(y) and y >= 0):
            fail("intpower", name)
        if finite and whole(x) and whole(y):
            return int_power(int(x), int(y))
        if wide and finite:
            fail("typed", name)
        return float(np.power(np.float64(x), np.float64(y)))
    if finite and wide and not (op == "div" and y == 0):
        p, q = Fraction(x), Fraction(y)
        return p + q if op == "add" else p - q if op == "sub" else p * q if op == "mul" else p / q
    f = {"add": np.add, "sub": np.subtract, "mul": np.multiply, "div": np.divide}[op]
    return float(f(np.float64(x), np.float64(y)))


def binary(op, a, b, name):
    kind = pair(a, b, name)
    if kind != "single":
        out, size = each(lambda x, y: one(int_op(op, x, y, kind, name), kind), a, b, name)
        return make(out, size, kind)
    O.broadcast(a, b)
    x, y = convert(a, kind).v, convert(b, kind).v
    if op == "pow":
        p, q = np.broadcast_arrays(x.astype(np.float64), y.astype(np.float64))
        if np.any((p < 0) & np.isfinite(q) & (q != np.floor(q))):
            fail("typedcomplex", name)
        # A NaN on either side gives NaN, as MATLAB: C gives 1 for pow(NaN, 0) and pow(1, NaN).
        return Typed(np.where(np.isnan(p) | np.isnan(q), np.nan, np.power(p, q)).astype(np.float32))
    return Typed({"add": np.add, "sub": np.subtract, "mul": np.multiply, "div": np.divide}[op](x, y))


def operate(kind, a, b):
    """The operators + - * / \\ ^ and those with a dot."""
    k = pair(a, b, kind)
    lone, other = O.numel(a) == 1, O.numel(b) == 1
    if kind == "*" and not lone and not other:
        if k != "single":
            fail("intmatmul", kind)
        return convert(O.matmul(O.as2d(double(convert(a, k))), O.as2d(double(convert(b, k)))), k)
    if kind == "\\":
        return binary("div", b, a, kind) if lone else fail("typed", kind)
    if (kind == "/" and not other) or (kind == "^" and not (lone and other)):
        fail("typed", kind)
    return binary({"+": "add", "-": "sub", "*": "mul", "/": "div", "^": "pow"}[kind[-1]], a, b, kind)


def negate(v):
    if v.kind == "single":
        return Typed(np.negative(v.v))
    return make([held(-x, v.kind) for x in exact(v)], v.v.shape, v.kind)


def comparer(a, b, name):
    """f(op, x, y): the comparison of the exact values. With a single on one side only, the other as a single must give the same."""
    f = {"==": lambda x, y: x == y, "~=": lambda x, y: x != y, "<": lambda x, y: x < y, "<=": lambda x, y: x <= y,
         ">": lambda x, y: x > y, ">=": lambda x, y: x >= y}
    single = [is_typed(v) and v.kind == "single" for v in (a, b)]

    def rounded(x):
        return float(np.array([x]).astype(np.float32)[0]) if isinstance(x, float) else float(np.array([x], dtype=np.int64 if x < 2 ** 63 else np.uint64).astype(np.float32)[0])

    def go(op, x, y):
        out = f[op](x, y)
        if single[0] != single[1] and out != (f[op](x, rounded(y)) if single[0] else f[op](rounded(x), y)):
            fail("singlecmp", name)
        return out
    return go


def compare(op, a, b):
    for v in (a, b):
        numbers(v, op)
    go = comparer(a, b, op)
    out, size = each(lambda x, y: go(op, x, y), a, b, op)
    return np.array(out, dtype=bool).reshape(size)


def same(a, b):
    if O.is_complex(a) or O.is_complex(b):
        fail("typedcomplex", "isequal")
    go = comparer(a, b, "isequal")
    for x, y in zip(exact(a), exact(b)):
        if not go("==", x, y):
            return False
    return True


def join(rows):
    """[a b; c d] with a typed value, no text and no cell array: every piece in one class."""
    every = [v for items in rows for v in items]
    kinds = [v.kind for v in every if is_typed(v)]
    kind = next((k for k in kinds if k != "single"), kinds[0])
    dtype = np.float32 if kind == "single" else np.dtype(kind)
    parts = [[convert(numbers(v, "[]"), kind).v for v in items] for items in rows]
    lines, hollow = [], []
    for sides in parts:
        items = [p for p in sides if p.size]
        if len({p.shape[0] for p in items}) > 1:
            fail("concat")
        if items:
            lines.append(np.hstack(items))
        # An empty row keeps the size that its empty pieces give (oracle.empty_join).
        hollow.append(lines[-1].shape if items else O.empty_join([p.shape for p in sides], False))
    if len({p.shape[1] for p in lines}) > 1:
        fail("concat")
    out = np.vstack(lines) if lines else np.zeros(O.empty_join(hollow, True), dtype=dtype)
    if out.size > O.MAX:
        fail("big")
    return Typed(out)


def colon(parts):
    for v in parts:
        numbers(v, ":")
    if any(O.is_char(v) for v in parts):
        fail("text", ":")
    if any(O.numel(v) != 1 for v in parts):
        fail("scalar", ":")
    kinds = {v.kind for v in parts if is_typed(v)}
    if len(kinds) > 1:
        fail("intmix", ":")
    (kind,) = kinds
    ends = [exact(v)[0] for v in parts]
    if any(isinstance(x, float) and not x.is_integer() for x in ends):
        fail("typed" if kind == "single" else "integer", ":")
    a, s, b = (int(x) for x in (ends if len(ends) == 3 else (ends[0], 1, ends[1])))
    lo, hi = (-2 ** 24, 2 ** 24) if kind == "single" else limits(kind)
    if not (lo <= a <= hi and lo <= b <= hi):
        fail("intrange", ":")
    steps = range(a, b + (1 if s > 0 else -1), s) if s else range(0)
    if s and (b - a) // s >= O.MAX:
        fail("big", ":")
    return make(steps, (1, len(steps)), kind)


def assign(args, rhs, names, old, name):
    """x(k) = v with a typed value on one side. x keeps its class. args: the target of oracle._place."""
    if is_typed(old) and O.is_none(rhs):
        numbered = O._numbered(old.v) if old.v.size else np.zeros((0, 0))
        return O._box_at(O._place(args, rhs, names, numbered), O._items(old), old)
    if old is None:
        base = make([], (0, 0), rhs.kind)
    else:
        numbers(rhs, name)
        numbers(old, name)
        if not is_typed(old):
            if O.is_char(old) or O.is_logical(old) or not O.numel(old) or rhs.kind == "single":
                fail("typedassign", name)
            return O._place(args, double(rhs), names, old)
        base = old
    value = convert(rhs, base.kind)
    n = base.v.size
    out = O._place(args, O._numbered(value.v, n) if value.v.size else np.zeros((value.v.shape[0] or 1, value.v.shape[1])), names, O._numbered(base.v) if n else np.zeros((0, 0)))
    return O._box_at(out, O._items(base) + O._items(value), base)


def called(name, values, n):
    """The first n outputs of a function on values."""
    return O.results(("call", name, *(("name", f"#{i}") for i in range(len(values)))), {f"#{i}": v for i, v in enumerate(values)}, n)


def asked(values, name, allowed):
    """(values, class) of a call that may end in the name of a class, or in 'like' and a value."""
    rest, kind = values, None
    if len(values) > 1 and is_text(values[-2]) and str(O.word_of(values[-2])).lower() == "like":
        v = values[-1]
        if O.is_complex(v):
            fail("typedcomplex", name)
        kind = v.kind if is_typed(v) else None if O.is_box(v) or O.is_fn(v) or is_text(v) or O.is_logical(v) else "double"
        rest = values[:-2]
        if kind not in allowed:
            fail("classname", name)
    elif values and is_text(values[-1]):
        kind, rest = O.word_of(values[-1]), values[:-1]
        if kind not in allowed:
            fail("classname", name)
    if any(is_text(v) for v in rest):
        fail("classname", name)
    return rest, kind


def lanes(v, d, name):
    """(array, axis) for a reduction, with axis None for all of a 0×0 array."""
    if d is not None and (O.is_mat(d) or d not in (1, 2)):
        fail("dim", name)
    if d is None and v.v.shape == (0, 0):
        return v.v, None
    return v.v, (O._first_dim(v.v) if d is None else int(d)) - 1


def reduced(name, v, d):
    a, axis = lanes(v, d, name)
    if v.kind == "single":
        with np.errstate(all="ignore"), warnings.catch_warnings():
            warnings.simplefilter("ignore")  # numpy.mean of nothing is NaN, with a warning
            out = np.asarray({"sum": np.sum, "prod": np.prod, "mean": np.mean}[name](a, axis=axis, keepdims=axis is not None))
        assert out.dtype == np.float32
        return Typed(out.reshape(1, 1) if axis is None else out)
    rows = [[]] if axis is None else [[int(x) for x in lane] for lane in (a.T if axis == 0 else a)]
    out = []
    for lane in rows:
        r = 1 if name == "prod" else 0
        for x in lane:
            r = held(r * x if name == "prod" else r + x, v.kind)
        out.append(r)
    return make(out, (1, len(out)) if axis in (0, None) else (len(out), 1), v.kind)


def running(name, v, d):
    a, axis = lanes(v, d, name)
    if not a.size:
        return v
    if v.kind == "single":
        return Typed((np.cumsum if name == "cumsum" else np.cumprod)(a, axis=axis))
    out = np.empty_like(a)
    for k in range(a.shape[axis]):
        for j in range(a.shape[1 - axis]):
            at, before = ((k, j), (k - 1, j)) if axis == 0 else ((j, k), (j, k - 1))
            x = int(a[at])
            out[at] = x if k == 0 else held(int(out[before]) + x if name == "cumsum" else int(out[before]) * x, v.kind)
    return Typed(out)


def classed(name, values, arity):
    if name in ("sum", "prod"):
        how, args = "default", values
        if len(values) > 1 and is_text(values[-1]):
            how, args = O.word_of(values[-1]), values[:-1]
            if how not in ("default", "double", "native"):
                fail("outtype", name)
        if len(args) > 2:
            arity()
        a, rest = args[0], [double(v) for v in args[1:]]
        if not is_typed(a):
            if (O.is_char(a) or O.is_logical(a)) and how == "native":
                fail("typed", name)
            return "args", [a, *rest]
        if how == "double" or (how == "default" and a.kind != "single"):
            return "args", [double(a), *rest]
        return "outs", [reduced(name, a, rest[0] if rest else None)]
    real = name in ("eps", "realmax", "realmin")
    args, kind = asked(values, name, ["double", "single"] if real else NUMERIC)
    if len(args) > {"eps": 1, "realmax": 0, "realmin": 0}.get(name, 2):
        arity()
    f32 = np.finfo(np.float32)
    if name in ("realmax", "realmin"):
        if kind != "single":
            return "args", args
        return "outs", [make([f32.max if name == "realmax" else f32.tiny], (1, 1), "single")]
    if name == "eps":
        if kind is not None and args:
            arity()
        if kind is not None:
            return "outs", [make([f32.eps], (1, 1), "single") if kind == "single" else np.float64(np.finfo(np.float64).eps)]
        if args[0].kind != "single":
            fail("typed", name)
        x = np.abs(args[0].v)
        return "outs", [Typed(np.where(x == f32.max, x - np.nextafter(x, np.float32(0)), np.spacing(x)))]
    out = called(name, [double(v) if is_typed(v) else v for v in args], 1)[0]
    return "outs", [out if kind in (None, "double") else convert(out, kind)]


def fitting(v, kind, name):
    if is_typed(v):
        return v
    if not (float(v).is_integer() and limits(kind)[0] <= int(v) <= limits(kind)[1]):
        fail("intrange", name)
    return make([int(v)], (1, 1), kind)


def paired(f, a, b, kind, name):
    out, size = each(f, a, b, name)
    return make(out, size, kind)


def remainder(name, a, b):
    kind = pair(a, b, name)
    a, b = fitting(a, kind, name), fitting(b, kind, name)

    def go(x, y):
        if y == 0:
            return x if name == "mod" else fail("remzero", name)
        return x % y if name == "mod" else int(math.copysign(1, x)) * (abs(x) % abs(y))
    return paired(go, a, b, kind, name)


def bits(name, a, b):
    if name == "bitshift":
        if not is_typed(a):
            return None
        if a.kind == "single":
            fail("typed", name)
        k = double(numbers(b, name))
        if not all(O.integer(x) for x in O.as2d(k).reshape(-1)):
            fail("integer", name)
        lo, hi = limits(a.kind)

        def shifted(x, s):
            s = int(max(-64, min(64, s)))
            out = x * 2 ** s if s > 0 else x // 2 ** -s
            if lo == 0:
                return out % (hi + 1)
            return out if lo <= out <= hi else fail("intrange", name)
        return paired(shifted, a, k, a.kind, name)
    kind = pair(a, b, name)
    if kind == "single":
        fail("typed", name)
    a, b = fitting(a, kind, name), fitting(b, kind, name)
    O.broadcast(a, b)
    return Typed({"bitand": np.bitwise_and, "bitor": np.bitwise_or, "bitxor": np.bitwise_xor}[name](a.v, b.v))


def idivide(values):
    name = "idivide"
    a, b = values[:2]
    how = O.word_of(values[2]) if len(values) > 2 else "fix"
    if how not in ("fix", "round", "floor", "ceil"):
        fail("idivideopt", name)
    if not any(is_typed(v) and v.kind != "single" for v in (a, b)):
        for v in (a, b):
            numbers(v, name)
        fail("idivide", name)
    kind = pair(a, b, name)
    if kind in ("int64", "uint64") and not (is_typed(a) and is_typed(b)):
        fail("intmix", name)
    a, b = fitting(a, kind, name), fitting(b, kind, name)

    def go(x, y):
        if y == 0:
            return 0 if x == 0 else limits(kind)[x > 0]
        q = Fraction(x, y)
        return held({"fix": math.trunc, "floor": math.floor, "ceil": math.ceil, "round": away}[how](q), kind)
    return paired(go, a, b, kind, name)


def typecast(x, kind):
    name = "typecast"
    numbers(x, name)
    if kind not in NUMERIC:
        fail("classname", name)
    if O.is_char(x) or O.is_logical(x):
        fail("typed", name)
    r, c = O.shape(x)
    if (r != 1 and c != 1) or not r * c:
        fail("vector", name)
    raw = (x.v if is_typed(x) else O.as2d(x)).tobytes()
    dtype = np.dtype({"single": "float32", "double": "float64"}.get(kind, kind))
    if len(raw) % dtype.itemsize:
        fail("typecast", name)
    out = np.frombuffer(raw, dtype=dtype)
    out = out.reshape(-1, 1) if c == 1 and r > 1 else out.reshape(1, -1)
    return O.tidy(out.copy()) if kind == "double" else Typed(out.copy())


def mine(name, values):
    flag = lambda yes: np.array([[bool(yes)]])  # noqa: E731
    a = values[0] if values else None
    if name in KINDS:
        return convert(numbers(a, name), name)
    if name == "isinteger":
        return flag(is_typed(a) and a.kind != "single")
    if name == "isfloat":
        return flag(O.class_of(a) in ("double", "single"))
    if name == "isa":
        w = O.word_of(values[1])
        if w is None:
            fail("classname", name)
        groups = {"integer": INTS, "float": ["double", "single"], "numeric": NUMERIC}
        return flag(O.class_of(a) in groups.get(w, [w]))
    if name == "cast":
        rest, kind = asked(values, name, NUMERIC)
        if kind is None or len(rest) != 1:
            fail("classname", name)
        numbers(a, name)
        return double(a) if kind == "double" else convert(a, kind)
    if name == "typecast":
        return typecast(a, O.word_of(values[1]))
    if name == "idivide":
        return idivide(values)
    rest, kind = asked(values, name, ["double", "single"] if name == "flintmax" else INTS)
    if rest:
        fail("classname", name)
    if name == "flintmax":
        return make([2 ** (np.finfo(np.float32).nmant + 1)], (1, 1), "single") if kind == "single" else np.float64(2 ** 53)
    kind = kind or "int32"
    return make([limits(kind)[name == "intmax"]], (1, 1), kind)


def asks(name, values):
    return name in FUNCTIONS or any(is_typed(v) for v in values) or (
        name in EXTRA and any(is_text(v) for v in (values[1:] if name in ("sum", "prod") else values)))


def run(name, values, n, arity):
    """('outs', outputs) or ('args', values) for the function itself, as run of types.js."""
    if name in FUNCTIONS:
        return "outs", [mine(name, values)]
    if name in PASS or name in O.LANGUAGE:
        return "args", values
    if name in EXTRA:
        for v in values:
            if not is_text(v):
                numbers(v, name)
        return classed(name, values, arity)
    doubles = lambda vals: [double(v) if is_typed(v) else v for v in vals]  # noqa: E731
    if name in MOVES:
        return "args", [values[0], *doubles(values[1:])]
    if name in AS_DOUBLE:
        if name == "find" and n > 2:
            fail("typed", name)
        return "args", doubles(values)
    worded = name in ORDERED or name in ("mat2str", "num2str")
    for i, v in enumerate(values):
        if not (worded and i > 0 and is_text(v)):
            numbers(v, name)
    a, b, count = values[0], values[1] if len(values) > 1 else None, len(values)
    kind = a.kind if is_typed(a) else None
    if name in ("bitand", "bitor", "bitxor", "bitshift"):
        out = bits(name, a, b)
        return ("args", doubles(values)) if out is None else ("outs", [out])
    if name in ("max", "min"):
        up = name == "max"
        if count == 2:
            k = pair(a, b, name)
            if k == "single":
                O.broadcast(a, b)
                x, y = O.as2d(double(convert(a, k))), O.as2d(double(convert(b, k)))
                return "outs", [Typed(np.asarray((np.fmax if up else np.fmin)(x, y), dtype=np.float32))]
            if k in ("int64", "uint64"):
                a, b = fitting(a, k, name), fitting(b, k, name)

            def pick(x, y):
                if isinstance(x, float) and math.isnan(x):
                    return one(y, k)
                if isinstance(y, float) and math.isnan(y):
                    return one(x, k)
                return one((max if up else min)(x, y), k)
            return "outs", [paired(pick, a, b, k, name)]
        if kind is None:
            return "args", doubles(values)
        if kind in ("int64", "uint64"):
            # NumPy's own argmax keeps the first of equal values, on the integers themselves.
            if count == 3 and not (O.is_mat(b) and b.shape == (0, 0)):
                fail("empty2", name)
            v, axis = lanes(a, double(values[2]) if count == 3 else None, name)
            if axis is None or not v.shape[axis]:
                m, i = called(name, [double(a), *doubles(values[1:])], 2)
                return "outs", [make([], O.shape(m), kind), i]
            f = np.argmax if up else np.argmin
            at = f(v, axis=axis, keepdims=True)
            return "outs", [Typed(np.take_along_axis(v, at, axis)), O.tidy(at.astype(np.float64) + 1)]
        m, i = called(name, [double(a), *doubles(values[1:])], 2)
        return "outs", [convert(m, kind), i]
    if name in ORDERED:
        if kind is None:
            return "args", doubles(values)
        if kind in ("int64", "uint64"):
            # The place of each value among all of them, from numpy.unique on the integers.
            seen, places = np.unique(a.v, return_inverse=True)
            first, *rest = called(name, [O.tidy(places.reshape(a.v.shape).astype(np.float64) + 1), *doubles(values[1:])], {"sort": 2, "unique": 3}.get(name, 1))
            back = O.as2d(first).astype(np.int64)
            return "outs", [Typed(seen[back - 1] if back.size else np.zeros(back.shape, dtype=kind)), *rest]
        first, *rest = called(name, [double(a), *doubles(values[1:])], {"sort": 2, "unique": 3}.get(name, 1))
        return "outs", [convert(first, kind), *rest]
    if name == "mean" and kind != "single":
        return "args", doubles(values)
    if name in ("cumsum", "cumprod", "mean"):
        if kind is None:
            return "args", doubles(values)
        d = double(b) if count > 1 else None
        return "outs", [reduced(name, a, d) if name == "mean" else running(name, a, d)]
    if name == "diff" and kind is not None and kind not in ("int64", "uint64"):
        if count > 1 and O.numel(b) and (O.is_mat(double(b)) or double(b) != 1):
            fail("typed", name)
        out = called(name, doubles(values), 1)[0]
        return "outs", [convert(out, kind)]
    if count == 1 and name in ("abs", "sign", "round", "floor", "ceil", "fix", "real", "conj", "imag"):
        if kind == "single":
            f = {"abs": np.abs, "sign": np.sign, "round": O.numeric_ref.round_away, "floor": np.floor, "ceil": np.ceil, "fix": np.trunc,
                 "real": np.positive, "conj": np.positive, "imag": np.zeros_like}[name]
            return "outs", [Typed(f(a.v))]
        f = {"abs": abs, "sign": lambda x: (x > 0) - (x < 0), "imag": lambda x: 0}.get(name, lambda x: x)
        return "outs", [make([held(f(x), kind) for x in exact(a)], a.v.shape, kind)]
    if name in ("mod", "rem") and pair(a, b, name) != "single":
        return "outs", [remainder(name, a, b)]
    if name in OF_SINGLE and all(not is_typed(v) or v.kind == "single" for v in values):
        # mod and rem of a single and a double are computed in double and rounded at the end, as MATLAB R2026b shows.
        mixed = name in ("mod", "rem") and not all(is_typed(v) for v in values)
        doubles = [double(v) if mixed else double(convert(v, "single")) for v in values]
        out = called(name, doubles, 1)[0]
        if O.is_complex(out):
            fail("typedcomplex", name)
        if name in ("mod", "rem") and not mixed:
            # MATLAB's rule of a whole quotient, with the quotient and the unit of a single.
            again = (O.numeric_ref.mod if name == "mod" else O.numeric_ref.rem)(np.asarray(doubles[0], dtype=np.float64), np.asarray(doubles[1], dtype=np.float64), np.float32)
            out = again.reshape(np.shape(out)) if np.ndim(out) else np.float64(again.reshape(-1)[0])
        return "outs", [convert(out, "single")]
    if name in ("num2str", "int2str", "mat2str", "dec2bin", "dec2hex"):
        wide = any(is_typed(v) and v.kind in ("int64", "uint64") and any(abs(x) > 2 ** 53 for x in exact(v)) for v in values)
        if wide and count == 1 and name in ("num2str", "int2str") and a.v.size == 1:
            return "outs", [O.text_value(str(int(a.v[0, 0])))]
        if name == "mat2str" and kind is not None:
            # 'class' puts the name of the class around the code. A value of int64 or uint64 has all its digits when no
            # precision is given, and from 2^53 on, inside a matrix with 'class', it takes the name of its class too.
            texts = [v for v in values[1:] if is_text(v)]
            rest = [v for v in values[1:] if not is_text(v)]
            if any((O.word_of(v) or "").lower() != "class" for v in texts) or len(texts) > 1:
                fail("textopt", name)
            if kind in ("int64", "uint64") and a.v.size:
                digits = None
                if rest:
                    called(name, doubles([a, *rest]), 1)  # the checks of the digits
                    digits = int(doubles(rest)[0])
                if wide and texts and digits is not None and a.v.size > 1:
                    fail("typed", name)

                def shown(x):
                    s = str(int(x)) if digits is None else whole_g(int(x), digits)
                    return f"{kind}({s})" if texts and a.v.size > 1 and abs(int(x)) >= 2 ** 53 else s
                lines = [" ".join(shown(x) for x in row) for row in a.v]
                out = lines[0] if a.v.size == 1 else "[" + ";".join(lines) + "]"
            else:
                out = O.text_of(called(name, doubles([a, *rest]), 1)[0])
            return "outs", [O.text_value(f"{kind}({out})" if texts else out)]
        if wide:
            fail("typed", name)
        return "args", doubles(values)
    return fail("typed", name)


def whole_g(x, n):
    """A whole number as %.{n}g writes it, from its exact digits: all of them when they are n or fewer, else n digits
    and an exponent, a tie to the even digit."""
    sign, size = "-" if x < 0 else "", len(str(abs(x)))
    if size <= n:
        return sign + str(abs(x))
    unit = 10 ** (size - n)
    q, r = divmod(abs(x), unit)
    if 2 * r > unit or (2 * r == unit and q % 2):
        q += 1
    e = size - 1 + (len(str(q)) > n)
    d = str(q)[:n].rstrip("0")
    return f"{sign}{d[0]}{'.' + d[1:] if len(d) > 1 else ''}e+{e:02d}"


def text_one(x):
    """string(x) of one value."""
    if isinstance(x, np.floating):
        return None if np.isnan(x) else O.printf.num2str(np.float64(x))
    return str(int(x))
