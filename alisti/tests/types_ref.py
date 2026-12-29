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
PASS = {"iscell", "isstruct", "cellfun", "arrayfun", "structfun", "num2cell", "struct", "fieldnames", "isfield", "rmfield", "class", "isequal", "isequaln",
        "ischar", "isstring", "iscellstr", "isnumeric", "numel", "length", "isempty", "islogical", "disp", "sprintf", "fprintf", "string",
        "horzcat", "vertcat", "cat", "ndims", "isvector", "isrow", "iscolumn", "isscalar", "ismatrix", "ismissing", "strcmp", "strcmpi",
        "upper", "lower"}
MOVES = {"size", "reshape", "repmat", "fliplr", "flipud", "circshift", "flip", "rot90"}
AS_DOUBLE = {"double", "char", "logical", "not", "and", "or", "xor", "isnan", "isinf", "isfinite", "any", "all", "nnz", "find", "isreal", "cell",
             "rand", "randn", "true", "false", "strings", "NaN", "nan", "Inf", "inf"}
OF_SINGLE = {"sqrt", "exp", "expm1", "log", "log1p", "log2", "log10", "sin", "cos", "tan", "asin", "acos", "atan", "sinh", "cosh", "tanh", "asinh",
             "acosh", "atanh", "atan2", "hypot", "mod", "rem"}
ORDERED = {"sort", "unique", "cummax", "cummin"}

# What the other functions do with single and integer values, found by typing calls in MATLAB R2026b (tests/matlab_values.json).
# One letter for each value: k, the result takes its class. f, the result is single with a single, and an integer is an error.
# s, as f, and an integer is read as double. d, it is read as double. g, as d, and an integer is an error. After a space, one
# letter for each output, r when there are none: r, the class of the result. d, double. 1 or 2, the class of that value. h, the
# class of the edges of histcounts.
RULES = {
    "sind": "f", "cosd": "f", "tand": "f", "deg2rad": "f", "rad2deg": "f", "nthroot": "ff", "gcd": "kk", "lcm": "kk",
    "gamma": "f", "gammaln": "f", "beta": "ff", "erf": "f", "erfc": "f", "erfinv": "f", "factorial": "k",
    "nchoosek": "kk", "primes": "k", "isprime": "d d", "factor": "k", "perms": "k", "randperm": "dd d",
    "randi": "dddd d", "linspace": "ffd", "logspace": "ffd", "meshgrid": "dd 12", "diag": "kd", "triu": "kd",
    "tril": "kd", "magic": "d d", "sub2ind": "ddd d", "ind2sub": "dd dd", "round": "fd", "diff": "kdd",
    "trapz": "ssd", "cumtrapz": "kkd", "median": "kd", "mode": "kd rdr", "var": "sdd", "std": "sdd", "cov": "ffd",
    "corrcoef": "ffd", "histcounts": "dd dhd", "accumarray": "dsddd", "quantile": "ksd", "prctile": "ksd", "iqr": "kd",
    "skewness": "fdd", "kurtosis": "fdd", "strfind": "dd d", "strcat": "d d", "strrep": "kdd", "str2double": "d",
    "zscore": "fdd", "movmean": "sdd", "sortrows": "kd rd", "ismember": "dd dd", "union": "kk rdd",
    "intersect": "kk rdd", "setdiff": "kd rd", "setxor": "kk rdd", "normpdf": "fff", "normcdf": "fff",
    "norminv": "fkk", "tcdf": "ff", "binopdf": "sss", "poisspdf": "kf", "polyval": "ff", "polyfit": "ffd rr1",
    "polyder": "ss r2", "polyint": "fk", "deconv": "ss", "residue": "ffd r2d", "roots": "f", "gradient": "kd",
    "interp1": "fffdd", "interp2": "k", "spline": "fff", "pchip": "fff", "conv": "ss", "conv2": "ss", "filter": "sss",
    "dot": "ffd", "cross": "kkd", "kron": "kk", "trace": "s", "det": "f", "inv": "f", "pinv": "fd", "norm": "fd",
    "cond": "fd", "rank": "gd d", "eig": "f", "svd": "f", "lu": "f", "qr": "f", "chol": "f rd", "null": "fd",
    "orth": "fd", "expm": "f", "hess": "f", "schur": "f", "sqrtm": "f", "logm": "f rd", "rref": "fd rd", "fft": "sdd", "ifft": "sdd", "fft2": "sdd", "ifft2": "sdd", "fftshift": "kd",
    "ifftshift": "kd", "filtfilt": "fff", "freqz": "ffdd", "xcorr": "ssd rd", "hann": "d d", "hamming": "d d",
    "butter": "dd d", "detrend": "fd", "unwrap": "fdd", "step": "dd d", "impulse": "dd d", "lsim": "ddd",
    "rlocus": "dg d2", "bode": "dd d", "nyquist": "dd d", "fzero": "df", "optimset": "d d", "odeset": "d d", "integral": "dffg", "quadgk": "dffg", "quad": "dffddf rd", "quadl": "dffddf rd",
    "quadv": "dffddf rd", "del2": "ff", "integral2": "dffffg",
    "split": "ddd d", "join": "ddd d", "strncmp": "ddd d",
    "strncmpi": "ddd d", "cell": "dd", "find": "kd ddr", "cat": "d", "ode45": "dffd", "ode23": "dffd", "pad": "dd",
    "sscanf": "ddd", "extractBefore": "dd", "extractAfter": "dd", "extractBetween": "ddd", "gray": "d d",
    "hot": "d d", "jet": "d d", "cool": "d d", "tf": "ddd d", "ss": "ddddd d", "feedback": "ddd d", "series": "dd d",
    "parallel": "dd d", "c2d": "ddd d", "evalfr": "df d",
}
# Text read as its codes in these functions, one letter for each value: d, as double. c, the result is text. -, it stays text.
LETTERS = {
    "nthroot": "dd", "gcd": "dd", "lcm": "dd", "primes": "d", "factor": "c", "real": "d", "imag": "d", "conj": "d",
    "angle": "d", "complex": "dd", "randperm": "d", "linspace": "ddd", "logspace": "ddd", "diag": "-d", "triu": "-d",
    "tril": "-d", "magic": "d", "sub2ind": "ddd", "ind2sub": "dd", "mean": "d", "median": "c", "var": "d", "std": "d",
    "find": "d", "nnz": "d", "diff": "-d", "trapz": "dd", "cumtrapz": "d", "mode": "c", "cov": "d", "corrcoef": "d",
    "accumarray": "-d", "quantile": "d", "prctile": "d", "iqr": "d", "skewness": "d", "kurtosis": "d",
    "normpdf": "ddd", "normcdf": "ddd", "norminv": "-dd", "tcdf": "dd", "binopdf": "ddd", "poisspdf": "dd",
    "int2str": "d", "cell": "dd", "logical": "d", "not": "d", "and": "dd", "or": "dd", "xor": "dd", "dec2bin": "dd",
    "dec2hex": "dd", "polyint": "d", "deconv": "d", "residue": "dd", "gradient": "dd", "dot": "dd", "cross": "dd",
    "kron": "dd", "trace": "d", "fftshift": "c", "ifftshift": "c", "rot90": "-d", "union": "cc", "intersect": "cc",
    "setdiff": "cd", "setxor": "cc", "gray": "d", "hot": "d", "jet": "d", "cool": "d",
}
TEXT_SETS = {"union", "intersect", "setdiff", "setxor"}
# Of two values of these functions, an integer goes with its own class or with one double, as with an operator.
PAIRED = {"gcd", "lcm", "norminv", "kron"}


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
            return limits(kind)[int(x > 0)]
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


def solved(op, a, b):
    """A \\ b, A / B, A ^ p and p ^ A with matrices of singles: in double, and each value then goes to single once."""
    x, y = (double(convert(v, "single")) for v in (a, b))
    if op == "^":
        import linalg_ref
        try:
            out = linalg_ref.mpower(x, y)
        except linalg_ref.LinalgError as e:
            fail(e.code, op)
    else:
        import numeric_ref
        try:
            with np.errstate(all="ignore"):
                out = numeric_ref.mldivide(O.as2d(x), O.as2d(y), eps=2.0**-23) if op == "\\" else numeric_ref.mrdivide(O.as2d(x), O.as2d(y), eps=2.0**-23)
        except numeric_ref.NumericError as e:
            fail(e.code, op)
    if np.iscomplexobj(out):
        out = O.narrow(out)
        if np.iscomplexobj(out):
            fail("typedcomplex", op)
    return convert(O.tidy(np.asarray(out, dtype=np.float64)), "single")


def operate(kind, a, b):
    """The operators + - * / \\ ^ and those with a dot."""
    # One letter counts as its code, also beside an integer, as MATLAB.
    a, b = (O.to_double(v) if O.is_char(v) and O.numel(v) == 1 else v for v in (a, b))
    k = pair(a, b, kind)
    lone, other = O.numel(a) == 1, O.numel(b) == 1
    if kind == "*" and not lone and not other:
        if k != "single":
            fail("intmatmul", kind)
        return convert(O.matmul(O.as2d(double(convert(a, k))), O.as2d(double(convert(b, k)))), k)
    if kind == "\\":
        return binary("div", b, a, kind) if lone else solved(kind, a, b) if k == "single" else fail("typed", kind)
    if (kind == "/" and not other) or (kind == "^" and not (lone and other)):
        return solved(kind, a, b) if k == "single" else fail("typed", kind)
    return binary({"+": "add", "-": "sub", "*": "mul", "/": "div", "^": "pow"}[kind[-1]], a, b, kind)


def negate(v):
    if v.kind == "single":
        return Typed(np.negative(v.v))
    return make([held(-x, v.kind) for x in exact(v)], v.v.shape, v.kind)


# The comparisons of the exact values. As MATLAB, a single beside a double keeps its own value.
COMPARE = {"==": lambda x, y: x == y, "~=": lambda x, y: x != y, "<": lambda x, y: x < y, "<=": lambda x, y: x <= y,
           ">": lambda x, y: x > y, ">=": lambda x, y: x >= y}


def compare(op, a, b):
    for v in (a, b):
        numbers(v, op)
    out, size = each(COMPARE[op], a, b, op)
    return np.array(out, dtype=bool).reshape(size)


def same(a, b, nan=False):
    if any(O.is_complex(v) and np.any(np.imag(v) != 0) for v in (a, b)):
        return False
    a, b = (np.real(v) if O.is_complex(v) else v for v in (a, b))
    for x, y in zip(exact(a), exact(b)):
        # nan: isequaln, for which NaN is equal to NaN.
        if x != y and not (nan and x != x and y != y):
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
    if kind == "single" and math.isfinite(ends[-1]):
        # In single the end may be a fraction: 1:single(2.5) is [1 2].
        down = len(ends) == 3 and ends[1] < 0
        ends[-1] = float(math.ceil(ends[-1]) if down else math.floor(ends[-1]))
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
    if is_typed(old) and rhs is O.NOTHING:
        return O._box_at(O._place(args, rhs, names, O._numbered(old.v)), O._items(old), old)
    if old is None:
        base = make([], (0, 0), rhs.kind)
    else:
        numbers(rhs, name)
        numbers(old, name)
        if not is_typed(old):
            return O.assign(args, double(rhs), names, old)
        base = old
    value = convert(rhs, base.kind)
    n = base.v.size
    out = O._place(args, O._numbered(value.v, n) if value.v.size else np.zeros(value.v.shape), names, O._numbered(base.v), fresh=old is None)
    return O._box_at(out, O._items(base) + O._items(value), base)


def called(name, values, n, names=None, bare=False, omit=False):
    """The first n outputs of a function on values. names: the workspace of the call, for the functions of a script and the
    random generator."""
    w = {f"#{i}": v for i, v in enumerate(values)}
    if names is not None:
        w |= {O.RNG: O.generator(names), O.SCOPE: O.scope_of(names)}
    return O.results(("call", name, *(("name", f"#{i}") for i in range(len(values)))), w, n, bare, omit)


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
            return x if name == "mod" else 0  # as MATLAB
        return x % y if name == "mod" else int(math.copysign(1, x)) * (abs(x) % abs(y))
    return paired(go, a, b, kind, name)


def bits(name, a, b):
    if name == "bitshift":
        if not is_typed(a):
            # A single is not the count of places of a double, as MATLAB.
            return fail("typed", name) if b.kind == "single" else None
        if a.kind == "single":
            fail("typed", name)
        k = double(numbers(b, name))
        if not all(O.integer(x) for x in O.as2d(k).reshape(-1)):
            fail("integer", name)
        lo, hi = limits(a.kind)

        def shifted(x, s):
            s = int(max(-64, min(64, s)))
            # To the left, the bits past the class are lost: numpy.left_shift on the two's complement of x.
            return ((x * 2 ** s if s > 0 else x // 2 ** -s) - lo) % (hi - lo + 1) + lo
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
    if any(not is_typed(v) and one(v, kind) != v for v in (a, b)):
        # With a double that the class does not hold, the division is that of the doubles: idivide(int32(7), 2.5) is 2.
        cut = {"fix": np.trunc, "round": O.numeric_ref.round_away, "floor": np.floor, "ceil": np.ceil}[how]
        with np.errstate(all="ignore"):
            q = np.asarray(cut(O.as2d(double(a)) / O.as2d(double(b))))
        return make([one(float(x), kind) for x in q.reshape(-1)], q.shape, kind)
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
    if (O.is_char(x) and x.size) or O.is_logical(x):
        fail("typed", name)
    r, c = O.shape(x)
    if not r * c:
        return np.zeros((r, c)) if kind == "double" else make([], (r, c), kind)
    if r != 1 and c != 1:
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
    if name == "single" and O.is_absent(a):
        return Typed(np.full(a.shape, np.nan, dtype=np.float32))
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
        if O.is_objects(a) and w == "handle":
            return flag(True)
        groups = {"integer": INTS, "float": ["double", "single"], "numeric": NUMERIC}
        return flag(O.class_of(a) in groups.get(w, [w]))
    if name == "cast":
        # cast(x, 'char') and cast(x, 'logical'), and with 'like' a value of that class.
        like = values[2] if len(values) == 3 and is_text(values[1]) and str(O.word_of(values[1])).lower() == "like" else None
        to = O.word_of(values[1]) if len(values) == 2 else "char" if O.is_char(like) else "logical" if O.is_logical(like) else None
        if to in ("char", "logical"):
            return called(to, [double(a) if to == "char" and is_typed(a) else a], 1)[0]
        rest, kind = asked(values[1:], name, NUMERIC)
        if kind is None or rest:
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


def as_codes(name, values, i):
    """Is value i of the call text that is read as its codes? 'upper' is a word of normcdf and tcdf. union and the like read
    text as text when both values are text."""
    v = values[i]
    letters = LETTERS.get(name, "")
    if not O.is_char(v) or i >= len(letters) or letters[i] == "-":
        return False
    if name == "cumtrapz":
        # Text is x here, and not y.
        return i == 0 and len(values) > 1 and not is_text(values[1]) and O.numel(values[1]) != 1
    if name in TEXT_SETS:
        if i > 1 or len(values) < 2:
            return False
        other = values[1 - i]
        return is_typed(other) or not (is_text(other) or O.is_box(other) or O.is_fn(other))
    return not (i and name.endswith("cdf") and str(O.word_of(v)).lower() == "upper")


def finer(name, v, kind):
    """The quantiles of integers of 8 and 16 bits go through single before their class, as MATLAB R2026b: a value just below a
    half becomes the half."""
    if name in ("quantile", "prctile", "iqr") and kind in ("int8", "int16", "uint8", "uint16"):
        return Typed(O.as2d(v).astype(np.float32))
    return v


# Integers one operation at a time, as MATLAB R2026b: each sum, product and half goes through binary, which rounds it and holds
# it at the limits of the class. A double beside an array of integers must be one number.
def crossed(a, b, shape, axis, name):
    """cross(a, b) with integers. shape: that of the result, with 3 values along axis."""
    if O.is_logical(a) or O.is_logical(b):
        fail("intmix", name)
    flat = 1 in O.shape(a) and 1 in O.shape(b)

    def line(v, k):
        m = v.v if is_typed(v) else O.as2d(double(v))
        m = np.take(m.reshape(shape) if flat else m, [k % 3], axis=axis)
        return Typed(m) if is_typed(v) else O.tidy(m)
    times = lambda i, j: binary("mul", line(a, i), line(b, j), name)  # noqa: E731
    out = [binary("sub", times(k + 1, k + 2), times(k + 2, k + 1), name) for k in range(3)]
    return Typed(np.concatenate([p.v for p in out], axis=axis))


def neighbors(y, axis, name):
    """The sums of two neighbors of y along axis, moved to the first axis."""
    m = np.moveaxis(y.v if is_typed(y) else O.as2d(double(y)), axis, 0)
    if is_typed(y):
        return binary("add", Typed(m[:-1]), Typed(m[1:]), name)
    if m.size != 2:
        fail("intmix", name)
    return np.float64(m.sum())


def cumulated(x, y, axis, name):
    """cumtrapz with integers. x: a vector, one spacing or None."""
    one_, two = np.float64(1), np.float64(2)
    sums = neighbors(y, axis, name)
    if x is not None and O.numel(x) > 1:
        if is_typed(x):
            line = x.v.reshape(-1, 1)
            half = binary("div", binary("sub", Typed(line[1:]), Typed(line[:-1]), name), two, name)
        else:
            half = O.tidy(np.diff(O.as2d(double(x)).reshape(-1, 1), axis=0) / 2)
        total = running("cumsum", binary("mul", half, sums, name), one_)
    else:
        if x is not None and O.is_logical(x):
            fail("intmix", name)
        total = running("cumsum", sums, one_) if is_typed(sums) else sums
        total = binary("div", total if x is None else binary("mul", x, total, name), two, name)
    out = np.concatenate([np.zeros((1, total.v.shape[1]), dtype=total.v.dtype), total.v])
    return Typed(np.moveaxis(out, 0, axis))


def halved(y, axis, name, half=True):
    """trapz(y) of integers: half of the sum of those sums, as a double. half: False for the sums alone. y can be of doubles."""
    if not O.numel(y):
        totals = np.zeros(O.shape(y)[1 - axis])
    elif is_typed(y):
        sums = neighbors(y, axis, name).v
        totals = np.array([float(sum(int(t) for t in sums[:, j])) for j in range(sums.shape[1])])
    else:
        m = np.moveaxis(O.as2d(double(y)), axis, 0)
        totals = np.cumsum(m[:-1] + m[1:], axis=0)[-1]
    return O.tidy((totals / 2 if half else totals).reshape((1, -1) if axis == 0 else (-1, 1)))


def spanned(x, y, axis, name):
    """trapz(x, y) with integers. One spacing multiplies the sums as doubles. Two points give one step, which multiplies the sums
    in their class. More points are an error of MATLAB, whose product of a row and a matrix takes no integers."""
    two = np.float64(2)
    if O.is_complex(x) or O.is_complex(y):
        fail("typedcomplex", name)
    if O.numel(x) == 1:
        if is_typed(x) and x.kind != "single" and is_typed(y) and y.kind == "single":
            fail("intmix", name)
        sums = halved(y, axis, name, half=False)
        if is_typed(x):
            return binary("div", binary("mul", x, sums, name), two, name)
        with np.errstate(all="ignore"):
            return O.tidy(O.as2d(double(x))[0, 0] * O.as2d(sums) / 2)
    if O.numel(x) != 2:
        fail("intmix", name)
    if is_typed(x):
        first, last = (Typed(x.v.reshape(-1)[k:k + 1].reshape(1, 1)) for k in (0, 1))
        step = binary("sub", last, first, name)
    else:
        step = np.float64(np.diff(O.as2d(double(x)).reshape(-1))[0])
    sums = neighbors(y, axis, name) if is_typed(y) else halved(y, axis, name, half=False)
    out = binary("div", binary("mul", step, sums, name), two, name)
    return Typed(out.v.reshape((1, -1) if axis == 0 else (-1, 1)))


def stepped(name, read, doubles, outs, call):
    """The calls with integers that go one operation at a time: the outputs, or None for the others."""
    if name == "cross":
        size = O.shape(outs[0])
        flat = 1 in O.shape(read[0]) and 1 in O.shape(read[1])
        axis = int(double(read[2])) - 1 if len(read) > 2 and not flat else 0 if size[0] == 3 else 1
        return [crossed(read[0], read[1], size, axis, name)]
    if name in ("trapz", "cumtrapz"):
        x, y, d = read if len(read) == 3 else (*read, None) if len(read) == 2 and O.numel(read[1]) != 1 else (None, *read, None)[:3]
        size = O.shape(y)
        if name == "trapz" and d is None and is_typed(y) and size == (0, 0):
            return [make([0], (1, 1), y.kind)]
        dim = double(d) if d is not None else 2 if size[0] == 1 else 1
        length = size[int(dim) - 1] if dim in (1, 2) else 1
        # With no value in a lane, the spacing times 0 still has the class of the spacing.
        bare_step = name == "trapz" and not length and any(size) and is_typed(x) and O.numel(x) == 1
        if (O.numel(y) > 1 and length > 1) or bare_step:
            axis = int(dim) - 1
            return [cumulated(x, y, axis, name) if name == "cumtrapz" else halved(y, axis, name) if x is None else spanned(x, y, axis, name)]
        return outs if name == "trapz" or (O.numel(y) == 0 and not is_typed(y)) else None
    if name == "iqr":
        quarter = lambda p: call("quantile", [doubles[0], np.float64(p), *doubles[1:]])  # noqa: E731
        low, high = (convert(finer(name, quarter(p), read[0].kind), read[0].kind) for p in (0.25, 0.75))
        return [binary("sub", high, low, name)]
    return None


def ruled(name, values, n, names, bare, omit, draws=False):
    """A call by its letters in RULES and LETTERS: the function works in double, and its outputs go to the class at the end.
    ("args", values) when no output changes its class or when the call draws, else ("outs", outputs)."""
    if name in TEXT_SETS or name == "ismember":
        # The functions of sets take one class, or a double beside it.
        two = values[:2]
        if any(map(O.is_logical, two)) and any(O.is_char(v) or is_typed(v) for v in two):
            fail("setkind", name)
        if any(map(is_typed, two)) and any(map(O.is_char, two)):
            fail("setkind", name)
        if len(two) == 2 and all(map(is_typed, two)) and two[0].kind != two[1].kind:
            fail("intmix", name)
    as_text = [as_codes(name, values, i) for i in range(len(values))]
    text = any(yes and LETTERS[name][i] == "c" for i, yes in enumerate(as_text))
    read = [O.to_double(v) if yes else v for v, yes in zip(values, as_text)]
    places, ends = (RULES[name].split(" ") + ["r"])[:2] if name in RULES else ("", "r")
    kind_of = lambda i: read[i].kind if i < len(read) and is_typed(read[i]) else None  # noqa: E731
    counted = [v for v in values if not is_text(v)]
    surface = 2 if len(counted) > 3 else 0
    if name == "interp2":
        # The two of the grid are of one class, single or double, and so are the two of the points.
        points = [v.kind if is_typed(v) else "double" for i, v in enumerate(values) if i != surface and not is_text(v)]
        if any(k not in ("single", "double") for k in points) or any(p != q for p, q in zip(points[::2], points[1::2])):
            fail("interpclass", name)
    kinds = []
    for i, v in enumerate(read):
        if not is_typed(v):
            continue
        if not places:
            fail("typed", name)
        if v.kind in ("int64", "uint64") and any(abs(x) > 2 ** 53 for x in exact(v)):
            fail("typed", name)
        how = places[min(i, len(places) - 1)]
        if name == "trapz" and i == 1 and len(values) == 2 and O.numel(v) == 1:
            how = "d"  # the dimension of trapz(y, dim)
        elif name in ("integral", "quadgk") and i > 3 and (O.word_of(values[i - 1]) or "").lower() == "waypoints":
            how = "f"
        elif name == "polyder" and len(values) == 1:
            how = "f"
        elif name == "xcorr" and i == 1 and O.numel(v) == 1:
            how = "d"  # a count of lags
        elif name in ("var", "std") and i == 1 and O.numel(v) > 1:
            how = "s"  # weights
        elif name == "residue" and i == 2 and O.numel(v):
            how = "f"
        elif name == "interp2" and i != surface:
            how = "d"
        if v.kind != "single" and how in "fg":
            fail("floatonly", name)
        if name == "nchoosek" and i == 1 and O.numel(read[0]) > 1:
            continue  # nchoosek(v, k) of a list takes the class of the list
        if how == "k" or (v.kind == "single" and how in "fs"):
            kinds.append(v.kind)
    whole_kinds = [k for k in kinds if k != "single"]
    if name in PAIRED and whole_kinds:
        if len(set(whole_kinds)) > 1 or any(not is_typed(v) and O.numel(v) != 1 for v in read):
            fail("intmix", name)
        # A single or a logical value goes with no integer here.
        if name != "norminv" and ("single" in kinds or any(O.is_logical(v) for v in values)):
            fail("intmix", name)
        low, high = limits(whole_kinds[0])
        if name in ("gcd", "lcm"):
            if any(O.is_char(v) for v in values):
                fail("intmix", name)
            if any(isinstance(v, (int, float)) and (v < low or v > high) for v in read):
                fail("intrange", name)
    kind = whole_kinds[0] if whole_kinds else kinds[0] if kinds else None
    doubles = [double(v) if is_typed(v) else v for v in read]

    def edges():
        """histcounts gives its edges in the class of the edges given, or in single when x is single."""
        given = kind_of(1) if len(read) > 1 and O.numel(read[1]) > 1 else None
        return given or ("single" if kind_of(0) == "single" else None)

    def put(v, k):
        if O.is_cell(v):
            return O.Cell(O.objects(*v.v.shape, [put(x, k) for x in v.v.reshape(-1)]))
        if name == "polyfit" and O.is_struct(v):
            # The struct of [p, S] = polyfit has its fields in the class of p, but for df, a count.
            return O.Struct(v.fields, O.objects(*v.v.shape, [{f: x if f == "df" else put(x, k) for f, x in r.items()} for r in v.v.reshape(-1)]))
        if O.is_fn(v) or O.is_box(v) or is_text(v) or O.is_logical(v) or k is None:
            return v
        if O.is_complex(v):
            fail("typedcomplex", name)
        a = O.as2d(v)
        if name == "fzero" and np.isnan(a).all():
            return v
        if k in ("int64", "uint64") and np.any(np.isfinite(a) & (np.abs(a) > 2 ** 53)):
            fail("typed", name)
        return convert(finer(name, v, k), k)

    second = 1 if len(read) > 1 and not is_text(read[1]) else 0
    class_of = {"r": lambda: kind, "d": lambda: None, "h": edges, "1": lambda: kind_of(0), "2": lambda: kind_of(second)}
    to = [class_of[ends[min(k, len(ends) - 1)]]() for k in range(max(n, 1))]
    if name == "del2" and any(is_typed(v) for v in read):
        import signal_ref
        return "outs", [put(v, kind_of(0)) for v in signal_ref.del2(read)]
    if name == "gradient" and any(is_typed(v) for v in read):
        import signal_ref
        f = read[0]
        # MATLAB divides an array of integers by an array of doubles when a row or a column has more than 3: an error. A
        # single beside integers is one too.
        if kind_of(0) not in (None, "single") and (max(f.v.shape) > 3 or (f.v.size > 1 and any(kind_of(i) == "single" for i in range(1, len(read))))):
            fail("intmix", name)
        whole_double = lambda i, v: double(v) if i and kind_of(i) not in (None, "single") else v  # noqa: E731
        return "outs", [put(v, kind_of(0)) for v in signal_ref.gradient([whole_double(i, v) for i, v in enumerate(read)], max(n, 1))]
    if name == "deconv" and n > 1 and kind_of(1) not in (None, "single") and kind_of(0) is None:
        fail("intmix", name)  # the remainder takes b, a double, with the integers of a
    if name == "evalfr" and kind_of(1) == "single":
        rounded = lambda x: np.asarray(x, dtype=np.float64).astype(np.float32).astype(np.float64)  # noqa: E731
        out = called(name, doubles, 1, names, bare, omit)[0]
        a = O.as2d(out)
        return "outs", [O.pack_complex(rounded(a.real), rounded(a.imag)) if O.is_complex(out) else O.tidy(rounded(a))]
    if name == "cumtrapz" and len(read) > 1 and is_typed(read[0]) and not is_typed(read[1]) and not O.numel(read[1]):
        return "args", doubles  # an empty double, whatever the class of x
    if name in ("var", "std"):
        if kind_of(0) in ("int64", "uint64"):
            fail("floatonly", name)
        # Weights are of class double or single, and go with no integers.
        weights = len(read) > 1 and O.numel(read[1]) and not (O.numel(read[1]) == 1 and double(read[1]) in (0, 1))
        if weights and any(kind_of(i) not in (None, "single") for i in (0, 1)):
            fail("weights", name)
    integers = any(is_typed(v) and v.kind != "single" for v in read)
    if draws or not text and all(k is None for k in to) and not (name == "trapz" and any(map(is_typed, read[:2]))):
        return "args", doubles
    outs = called(name, doubles, max(n, 1), names, bare, omit)
    if integers:
        got = stepped(name, read, doubles, outs, lambda f, vals: called(f, vals, 1, names, bare, omit)[0])
        if got is not None:
            return "outs", got
    if name in ("union", "setxor") and kind is not None:
        # Two values that are one in the class of the result count once, in the order of that class.
        every = put(outs[0], kind)
        once = called("unique", [every, *values[2:]], 1, names, bare, omit)[0]
        if once.v.size != every.v.size or not np.array_equal(once.v.reshape(-1), every.v.reshape(-1), equal_nan=kind == "single"):
            if n > 1:
                fail("typed", name)
            return "outs", [once]
    return "outs", [O.to_char(v) if text and not k and kind is None else put(v, to[k]) for k, v in enumerate(outs[:len(to)])]


def asks(name, values):
    if name in O.HELPERS:  # helpers_ref.py takes these values itself
        return False
    return name in FUNCTIONS or any(is_typed(v) for v in values) or any(as_codes(name, values, i) for i in range(len(values))) or (
        name in EXTRA and any(is_text(v) for v in (values[1:] if name in ("sum", "prod") else values)))


def run(name, values, n, arity, names=None, bare=False, omit=False, draws=False):
    """('outs', outputs) or ('args', values) for the function itself, as run of types.js. names: the workspace of the call.
    omit: the call leaves out NaN (oracle.flagged)."""
    if name in FUNCTIONS:
        return "outs", [mine(name, values)]
    if name == "accumarray" and len(values) > 3 and O.is_fn(values[3]):
        # A function gets the values in their own class.
        return "args", [double(v) if is_typed(v) and i in (0, 2) else v for i, v in enumerate(values)]
    if name == "cat":
        return "args", [double(values[0]) if is_typed(values[0]) else values[0], *values[1:]]
    if name in PASS or name in O.LANGUAGE:
        return "args", values
    typed = any(is_typed(v) for v in values)
    if not typed and not (name in EXTRA and any(is_text(v) for v in values)):
        return ruled(name, values, n, names, bare, omit, draws)
    if name in EXTRA:
        for v in values:
            if not is_text(v):
                numbers(v, name)
        return classed(name, values, arity)
    doubles = lambda vals: [double(v) if is_typed(v) else v for v in vals]  # noqa: E731
    if name in MOVES:
        return "args", [values[0], *doubles(values[1:])]
    if name in AS_DOUBLE and not (name == "find" and n > 2):
        return "args", doubles(values)
    if name in RULES and name != "diff" and not (name == "round" and len(values) == 1):
        return ruled(name, values, n, names, bare, omit, draws)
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
            if count == 3 and O.numel(b):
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
        rest = doubles(values[1:])
        steps = rest[0] if rest and O.numel(rest[0]) else 1
        if kind == "single" or O.is_mat(steps) or not steps > 1 or (len(rest) < 2 and a.v.size == 1):
            return ruled(name, values, n, names, bare, omit, draws)
        along = rest[1] if len(rest) > 1 else np.float64(O._first_dim(a.v))
        # An integer is held at the limits of its class after each difference.
        out = a
        for _ in range(int(min(steps, a.v.size + 1))):
            out = convert(called(name, [double(out), np.float64(1), along], 1)[0], kind)
            if not out.v.size:
                break
        return "outs", [out]
    if count == 1 and name in ("abs", "sign", "round", "floor", "ceil", "fix", "real", "conj", "imag"):
        if kind == "single":
            f = {"abs": np.abs, "sign": np.sign, "round": O.numeric_ref.round_away, "floor": np.floor, "ceil": np.ceil, "fix": np.trunc,
                 "real": np.positive, "conj": np.positive, "imag": np.zeros_like}[name]
            return "outs", [Typed(f(a.v))]
        f = {"abs": abs, "sign": lambda x: (x > 0) - (x < 0), "imag": lambda x: 0}.get(name, lambda x: x)
        return "outs", [make([held(f(x), kind) for x in exact(a)], a.v.shape, kind)]
    if name in ("mod", "rem") and pair(a, b, name) != "single":
        k = pair(a, b, name)
        if k not in ("int64", "uint64") and not (is_typed(a) and is_typed(b)):
            # With a double, the remainder is that of the doubles, and it goes to the class at the end.
            return "outs", [convert(called(name, [double(a), double(b)], 1)[0], k)]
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
    return ruled(name, values, n, names, bare, omit, draws) if name in RULES else fail("typed", name)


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
