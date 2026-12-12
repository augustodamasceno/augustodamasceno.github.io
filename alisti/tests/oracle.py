#!/usr/bin/env python3
"""
  Alisti Test Oracle

  Copyright (c) 2026, Augusto Damasceno.
  All rights reserved.

  SPDX-License-Identifier: BSD-2-Clause
"""

__author__ = "Augusto Damasceno"
__version__ = "0.1"
__copyright__ = "Copyright (c) 2026, Augusto Damasceno."
__license__ = "BSD-2-Clause"

# Reference for syntax and engine. Each line is read by a parser written here, from the grammar at the top of
# syntax.js, with another method (precedence climbing) than the recursive descent of syntax.js. For the lines Python
# can read (no matrices of rows, no :, no ', no end, no chained ^), Python's own parser gives a second reference:
# python_tree() turns the tokens into Python, with ^ as **, .* as @ and ./ as // (same precedence as * and /).
# NumPy computes the tree: numbers are numpy.float64, arrays are 2-D float64 arrays, as MATLAB keeps them.

import ast
import re
import warnings
from fractions import Fraction

import numpy as np

import exact
from common import tidy

# Numbers as Alisti writes them. Python also reads 1_000, 0x10 and 1j, which Alisti does not.
NUMBER = re.compile(r"(?:\d+\.?\d*|\.\d+)(?:[eE][+-]?\d+)?", re.ASCII)
NAME = re.compile(r"[A-Za-z_][A-Za-z0-9_]*", re.ASCII)
SYMBOLS = {"+": "+", "-": "-", "−": "-", "*": "*", "×": "*", "/": "/", "÷": "/", "^": "^", "(": "(", ")": ")",
           ",": ",", "=": "=", "[": "[", "]": "]", ";": ";", ":": ":", "~": "~"}
ENDS_VALUE = {"num", "name", ")", "]", "'", "~"}
OPS = {ast.Add: "+", ast.Sub: "-", ast.Mult: "*", ast.Div: "/", ast.MatMult: ".*", ast.FloorDiv: "./"}
FUNCTIONS = {
    "sin": np.sin, "cos": np.cos, "tan": np.tan, "asin": np.arcsin, "acos": np.arccos, "atan": np.arctan,
    "sinh": np.sinh, "cosh": np.cosh, "tanh": np.tanh, "asinh": np.arcsinh, "acosh": np.arccosh, "atanh": np.arctanh,
    "exp": np.exp, "expm1": np.expm1, "log": np.log, "log10": np.log10, "log2": np.log2, "log1p": np.log1p,
    "sqrt": np.sqrt, "abs": np.abs, "floor": np.floor, "ceil": np.ceil,
    "round": lambda x, n=0: np.round(x, int(n)),
    "atan2": np.arctan2, "hypot": np.hypot,
    # NumPy has no nthroot: the reference is the exact value, rounded once.
    "nthroot": np.vectorize(exact.nthroot, otypes=[np.float64]),
}
# Values each function takes, as (fewest, most), as in MATLAB.
ARITY = {name: (1, 1) for name in FUNCTIONS} | {"round": (1, 2), "atan2": (2, 2), "hypot": (2, 2), "nthroot": (2, 2)}
# Data functions (data.js), as (fewest, most) values.
DATA = {"sum": (1, 2), "prod": (1, 2), "mean": (1, 2), "median": (1, 2), "cumsum": (1, 2), "cumprod": (1, 2),
        "var": (1, 3), "std": (1, 3), "max": (1, 3), "min": (1, 3), "sort": (1, 2), "find": (1, 2), "any": (1, 2),
        "all": (1, 2), "diff": (1, 3), "trapz": (1, 3)}
# MATLAB takes these over all the values of [] when no dim is given: numpy with axis=None.
REDUCE = {"sum", "prod", "mean", "median", "var", "std", "any", "all"}
# Functions of the engine itself.
SPECIAL = {"linspace": (2, 3), "plot": (1, 6), "size": (1, 2), "numel": (1, 1), "length": (1, 1), "zeros": (0, 2),
           "ones": (0, 2), "eye": (0, 2), "rand": (0, 2), "randn": (0, 2), "rng": (1, 1), "reshape": (2, 3),
           "repmat": (2, 3)}
BARE = {"zeros", "ones", "eye", "rand", "randn"}
STATEMENTS = {"plot", "rng"}
KEYWORDS = {"end"}
INT_MAX = 2 ** 31 - 1
MAX = 1000000  # most values in one matrix
WORK = 50000000  # most multiply-adds in one matrix product
NAN, INF = np.float64(np.nan), np.float64(np.inf)
CONSTANTS = {"pi": np.float64(np.pi), "Inf": INF, "inf": INF, "NaN": NAN, "nan": NAN}
# Functions whose value has one right answer: IEEE 754, NumPy's round, or rounded correctly in both Alisti and NumPy.
EXACT = {"sqrt", "abs", "floor", "ceil", "round", "hypot", "nthroot", "linspace"} | (set(SPECIAL) - {"randn"}) | set(DATA)
# Workspace keys that are not variables: the random generator.
RNG = "#rng"


def utf16(text, i):
    return len(text[:i].encode("utf-16-le")) // 2


def _starts_value(text, i):
    c = text[i]
    if re.match(r"[0-9A-Za-z_(\[~]", c):
        return True
    if c == ".":
        return bool(re.match(r"[0-9]", text[i + 1:i + 2]))
    if c in "+-−":
        return i + 1 < len(text) and not text[i + 1].isspace()
    return False


def tokens(text):
    """Reference tokenizer, written from the rules in syntax.js. [type, text, pos], pos in UTF-16 units as JavaScript,
    or {'error': 'char', 'pos', 'text'}."""
    text = text.split("%", 1)[0]  # a % starts a comment, up to the end of the line
    out, open_, i, last_end = [], [], 0, -1
    while i < len(text):
        # A transpose follows a value with no space between.
        after = bool(out) and out[-1][0] in ENDS_VALUE and last_end == i
        if re.match(r"\s", text[i]):
            at = i
            while i < len(text) and re.match(r"\s", text[i]):
                i += 1
            if open_ and open_[-1] == "[" and out and out[-1][0] in ENDS_VALUE and i < len(text) and _starts_value(text, i):
                out.append([",", " ", utf16(text, at)])
            continue
        m = NUMBER.match(text, i)
        if m:
            n = m[0]
            if n.endswith(".") and text[i + len(n):i + len(n) + 1] in ("*", "/", "^", "'") and text[i + len(n):i + len(n) + 1]:
                n = n[:-1]
            out.append(["num", n, utf16(text, i)])
            i += len(n)
            last_end = i
            continue
        m = NAME.match(text, i)
        if m:
            out.append(["name", m[0], utf16(text, i)])
            i = m.end()
            last_end = i
            continue
        two = text[i:i + 2]
        if two == "**":
            out.append(["^", "**", utf16(text, i)])
            i += 2
        elif two in (".*", "./", ".^"):
            out.append([two, two, utf16(text, i)])
            i += 2
        elif after and two == ".'":
            out.append(["'", two, utf16(text, i)])
            i += 2
            last_end = i
        elif after and text[i] == "'":
            out.append(["'", "'", utf16(text, i)])
            i += 1
            last_end = i
        elif text[i] in SYMBOLS:
            c = text[i]
            if c in "([":
                open_.append(c)
            if c in ")]" and open_:
                open_.pop()
            out.append([SYMBOLS[c], c, utf16(text, i)])
            i += 1
            last_end = i
        else:
            return {"error": "char", "pos": utf16(text, i), "text": text[i]}
    return out + [["end", "", utf16(text, len(text))]]



class _Fail(Exception):
    pass


# Binding power of the binary operators: + - 10, * / .* ./ 20. Unary + - parse their operand at 30, above * and
# below ^. ^ .^ and ' are 40, left to right. The right side of ^ is signs and one primary.
BINARY = {"+": 10, "-": 10, "*": 20, "/": 20, ".*": 20, "./": 20}


class _Parser:
    """Precedence climbing over the tokens of one line. Raises _Fail on any error."""

    def __init__(self, toks):
        self.toks, self.k = toks, 0

    def peek(self, ahead=0):
        return self.toks[min(self.k + ahead, len(self.toks) - 1)][0]

    def take(self, kind=None):
        t = self.toks[self.k]
        if kind is not None and t[0] != kind:
            raise _Fail(t)
        self.k += 1
        return t

    def range(self):
        start = self.climb(0)
        if self.peek() != ":":
            return start
        self.take()
        second = self.climb(0)
        if self.peek() != ":":
            return ("range", start, second)
        self.take()
        return ("range", start, second, self.climb(0))

    def climb(self, least):
        kind = self.peek()
        if kind in ("+", "-"):
            self.take()
            left = ("neg" if kind == "-" else "pos", self.climb(30))
        else:
            left = self.primary()
        while True:
            kind = self.peek()
            if kind == "'" and 40 >= least:
                self.take()
                left = ("'", left)
            elif kind in ("^", ".^") and 40 >= least:
                self.take()
                left = (kind, left, self.operand())
            elif kind in BINARY and BINARY[kind] >= least:
                self.take()
                left = (kind, left, self.climb(BINARY[kind] + 1))
            else:
                return left

    def operand(self):
        kind = self.peek()
        if kind in ("+", "-"):
            self.take()
            return ("neg" if kind == "-" else "pos", self.operand())
        return self.primary()

    def primary(self):
        kind, text, _ = self.take()
        if kind == "num":
            return ("num", text)
        if kind == "name" and self.peek() == "(":
            self.take()
            args = []
            if self.peek() != ")":
                while True:
                    if self.peek() == ":" and self.peek(1) in (",", ")"):
                        self.take()
                        args.append(("all",))
                    else:
                        args.append(self.range())
                    if self.peek() != ",":
                        break
                    self.take()
            self.take(")")
            return ("call", text, *args)
        if kind == "name":
            return ("name", text)
        if kind == "(":
            inside = self.range()
            self.take(")")
            return ("paren", inside)
        if kind == "[":
            rows, items = [], []
            while self.peek() not in ("]", "end"):
                if self.peek() == ";":
                    self.take()
                    if items:
                        rows.append(tuple(items))
                    items = []
                    continue
                items.append(self.range())
                if self.peek() == ",":
                    self.take()
                    if self.peek() in (",", ";", "]", "end"):
                        raise _Fail()
                elif self.peek() not in (";", "]"):
                    raise _Fail()
            if items:
                rows.append(tuple(items))
            self.take("]")
            return ("matrix", *rows)
        raise _Fail()


def _unparen(node):
    """The tree without the marks of parentheses."""
    if not isinstance(node, tuple):
        return node
    if node[0] == "paren":
        return _unparen(node[1])
    return tuple(_unparen(n) for n in node)


def _outputs(p, toks):
    """('multi', names, value, paren) for [a, ~, b] = value, None (~) for a skipped output, paren True when value is in
    ( ). None when the line does not start with a [ whose matching ] is followed by =."""
    if toks[0][0] != "[":
        return None
    depth, close = 0, None
    for j, (kind, _, _) in enumerate(toks):
        if kind in ("[", "("):
            depth += 1
        elif kind in ("]", ")"):
            depth -= 1
            if depth == 0:
                close = j
                break
    if close is None or toks[close + 1][0] != "=":
        return None
    p.take("[")
    names = []
    while True:
        kind, text, _ = p.take()
        if kind not in ("name", "~"):
            raise _Fail()
        names.append(text if kind == "name" else None)
        kind = p.take()[0]
        if kind == "]":
            break
        if kind != ",":
            raise _Fail()
    p.take("=")
    value = p.range()
    return ("multi", tuple(names), value, value[0] == "paren")


def tree(text):
    """The tree as tuples, or None if Alisti must reject the line.

    ('num', text) | ('name', name) | ('call', name, *args) | ('all',) for a lone : | ('matrix', *rows), each row a
    tuple of nodes | ('range', start, stop) | ('range', start, step, stop) | ('neg' | 'pos' | "'", arg) |
    (op, left, right) | ('set', name, value) for name = value | ('setindex', ('call', name, *args), value) for
    x(i) = value | ('quiet', line) for a line that ends with ;.
    """
    toks = tokens(text)
    if isinstance(toks, dict):
        return None
    p = _Parser(toks)
    try:
        if p.peek() == "end":
            return None
        node = _outputs(p, toks) or p.range()
        if node[0] != "multi" and p.peek() == "=":
            p.take()
            if node[0] not in ("name", "call"):
                return None
            value = p.range()
            node = ("set", node[1], value) if node[0] == "name" else ("setindex", node, value)
        quiet = p.peek() == ";"
        if quiet:
            p.take()
        if p.peek() != "end":
            return None
    except _Fail:
        return None
    node = _unparen(node)
    return ("quiet", node) if quiet else node


PYTHON = {"^": "**", ".^": "**", ".*": "@", "./": "//"}


def _expr(toks):
    """Tree of a list of tokens with Python's parser, or None. Kept as a second, independent reference for the
    lines Python can read (see python_tree)."""
    parts, marked, at = [], set(), 0
    for kind, text, _ in toks:
        piece = PYTHON.get(kind, text if kind in ("num", "name") else kind)
        if kind == ".^":
            marked.add(at)
        parts.append(piece)
        at += len(piece) + 1
    src = " ".join(parts)
    try:
        root = ast.parse(src, mode="eval").body
    except SyntaxError:
        return None

    def walk(node):
        if isinstance(node, ast.Constant) and type(node.value) in (int, float):
            text = ast.get_source_segment(src, node)
            if not NUMBER.fullmatch(text):
                raise ValueError(text)
            return ("num", text)
        if isinstance(node, ast.Name):
            return ("name", node.id)
        if isinstance(node, ast.List):
            if any(isinstance(a, ast.Starred) for a in node.elts):
                raise ValueError("starred")
            return ("vec", *(walk(a) for a in node.elts))
        if isinstance(node, ast.Call) and isinstance(node.func, ast.Name) and not node.keywords:
            if any(isinstance(a, ast.Starred) for a in node.args):
                raise ValueError("starred")
            return ("call", node.func.id, *(walk(a) for a in node.args))
        if isinstance(node, ast.UnaryOp) and type(node.op) in (ast.USub, ast.UAdd):
            return ("neg" if isinstance(node.op, ast.USub) else "pos", walk(node.operand))
        if isinstance(node, ast.BinOp) and isinstance(node.op, ast.Pow):
            op_at = src.index("**", node.left.end_col_offset)
            return (".^" if op_at in marked else "^", walk(node.left), walk(node.right))
        if isinstance(node, ast.BinOp) and type(node.op) in OPS:
            return (OPS[type(node.op)], walk(node.left), walk(node.right))
        raise ValueError(type(node).__name__)

    try:
        return walk(root)
    except ValueError:
        return None



def python_tree(text):
    """The tree from Python's own parser, for lines without : ' ; (inside [ ]) and =, or None."""
    toks = tokens(text)
    if isinstance(toks, dict):
        return None
    toks = toks[:-1]
    if any(t[0] in (":", "'", ";", "=") for t in toks):
        return None
    if any(a == "," and b in (")", "]") for a, b in zip([t[0] for t in toks], [t[0] for t in toks][1:])):
        return None
    node = _expr(toks)
    return None if node is None else _vec_to_matrix(node)


def _vec_to_matrix(node):
    """Python's lists as Alisti's one-row matrices."""
    if not isinstance(node, tuple):
        return node
    if node[0] == "vec":
        items = tuple(_vec_to_matrix(n) for n in node[1:])
        return ("matrix", items) if items else ("matrix",)
    return tuple(_vec_to_matrix(n) for n in node)


def show(node):
    """Same text as show() in syntax.js."""
    kind = node[0]
    if kind in ("num", "name"):
        return node[1]
    if kind == "all":
        return ":"
    if kind == "quiet":
        return f"(; {show(node[1])})"
    if kind == "matrix":
        rows = node[1:]
        vec = lambda items: "(" + " ".join(["vec", *(show(n) for n in items)]) + ")"
        return vec(rows[0] if rows else ()) if len(rows) <= 1 else "(rows " + " ".join(vec(r) for r in rows) + ")"
    if kind == "range":
        return "(: " + " ".join(show(n) for n in node[1:]) + ")"
    if kind == "call":
        return "(" + " ".join([node[1], *(show(n) for n in node[2:])]) + ")"
    if kind == "set":
        return f"(= {node[1]} {show(node[2])})"
    if kind == "setindex":
        return f"(= {show(node[1])} {show(node[2])})"
    if kind == "multi":
        return "(= [" + " ".join(n or "~" for n in node[1]) + f"] {show(node[2])})"
    return "(" + " ".join([kind, *(show(n) for n in node[1:])]) + ")"


def functions_in(node):
    """Names of the functions a tree calls, and '*' when it may multiply two matrices."""
    if not isinstance(node, tuple) or node[0] in ("num", "name", "all"):
        return set()
    out = {node[1]} if node[0] == "call" else set()
    if node[0] == "*":
        out.add("*")
    for n in node[1:]:
        if isinstance(n, tuple):
            out |= functions_in(n)
    return out


class EngineError(Exception):
    """Same codes as engine.js."""

    def __init__(self, code, name=""):
        super().__init__(f"{code}: {name}")
        self.code = code


def is_mat(v):
    return isinstance(v, np.ndarray)


def as2d(v):
    return v if is_mat(v) else np.array([[v]], dtype=np.float64)


def shape(v):
    return v.shape if is_mat(v) else (1, 1)


def numel(v):
    return v.size if is_mat(v) else 1


def is_vector(v):
    return not is_mat(v) or v.shape[0] == 1 or v.shape[1] == 1


def whole(x, lo, hi):
    return bool(np.isfinite(x) and x == np.floor(x) and lo <= x <= hi)


def integer(x):
    return bool(np.isfinite(x) and x == np.floor(x))


def broadcast(a, b):
    """The shape of a op b with NumPy broadcasting, or EngineError('size'), or 'big'."""
    (ar, ac), (br, bc) = shape(a), shape(b)
    dim = lambda x, y: x if x == y else (y if x == 1 else (x if y == 1 else -1))
    r, c = dim(ar, br), dim(ac, bc)
    if r < 0 or c < 0:
        raise EngineError("size")
    if r * c > MAX:
        raise EngineError("big")
    return r, c


def pow_c(a, b):
    """x .^ y value by value with the C pow. numpy.power on an array with one exponent takes x .^ 0.5 as sqrt, which
    differs at -0 and -inf (see arithmetic.js), so each value goes through numpy.float64 ** numpy.float64."""
    if not is_mat(a) and not is_mat(b):
        return np.float64(a ** b)
    f = np.frompyfunc(lambda x, y: np.float64(x) ** np.float64(y), 2, 1)
    return f(a, b).astype(np.float64)


ARITHMETIC = {"+": np.add, "-": np.subtract, "*": np.multiply, "/": np.divide, ".*": np.multiply, "./": np.divide,
              "^": pow_c, ".^": pow_c}


def dot_exact(xs, ys):
    """The dot product rounded once from its exact value (fractions), or None with infinity, NaN or a product past
    the largest double. The reference of test_matrix.py and audit.py for Dot2."""
    xs, ys = [float(x) for x in xs], [float(y) for y in ys]
    if not all(np.isfinite(x * y) for x, y in zip(xs, ys)):
        return None
    total = sum((Fraction(x) * Fraction(y) for x, y in zip(xs, ys)), Fraction(0))
    try:
        return np.float64(float(total))
    except OverflowError:
        return INF if total > 0 else -INF


def dot2(xs, ys):
    """Dot2 of Ogita, Rump and Oishi (2005), step by step as matrix.js, in Python floats (IEEE 754 doubles).
    numpy.matmul sends the product to BLAS, whose last bit depends on the machine. Alisti follows this algorithm
    instead; test_matrix.py checks it against the exact value (dot_exact), within 1 ULP."""
    split = 134217729.0
    s = c = 0.0
    for x, y in zip(xs, ys):
        x, y = float(x), float(y)
        p = x * y
        t = s + p
        z = t - s
        ca = split * x
        ah = ca - (ca - x)
        al = x - ah
        cb = split * y
        bh = cb - (cb - y)
        bl = y - bh
        e = ((ah * bh - p) + ah * bl + al * bh) + al * bl
        c += ((s - (t - z)) + (p - z)) + (e if np.isfinite(e) else 0.0)
        s = t
    return np.float64(s + c if np.isfinite(s) else s)


def matmul(a, b):
    """A * B, each value by dot2."""
    if a.shape[1] != b.shape[0]:
        raise EngineError("inner")
    if a.shape[0] * b.shape[1] > MAX or a.shape[0] * b.shape[1] * a.shape[1] > WORK:
        raise EngineError("big")
    out = np.zeros((a.shape[0], b.shape[1]))
    for i in range(a.shape[0]):
        for j in range(b.shape[1]):
            out[i, j] = dot2(a[i, :], b[:, j])
    return tidy(out)


def colon(a, s, b):
    """a:s:b, as matrix.js: MATLAB's count, numpy.arange's values."""
    if not (np.isfinite(a) and np.isfinite(s) and np.isfinite(b)):
        raise EngineError("range")
    if s == 0:
        return np.zeros((1, 0))
    with np.errstate(all="ignore"):
        q = (np.float64(b) - np.float64(a)) / np.float64(s)
    if q == -INF:
        return np.zeros((1, 0))
    if q == INF:
        raise EngineError("big")
    n = int(np.floor(q * (1 + 2.0 ** -50))) + 1
    if n <= 0:
        return np.zeros((1, 0))
    if n > MAX:
        raise EngineError("big")
    y = np.empty(n)
    y[0] = a
    if n > 1:
        y[1] = np.float64(a) + np.float64(s)
        delta = (np.float64(a) + np.float64(s)) - np.float64(a)
        y[2:] = np.float64(a) + np.arange(2, n, dtype=np.float64) * delta
    return tidy(y)


def generator(names):
    if RNG not in names:
        names[RNG] = np.random.RandomState(0)
    return names[RNG]


def size_args(name, values, square=True):
    """Sizes for zeros, ones, eye, rand, randn, reshape and repmat, as engine.js."""
    if not values:
        dims = [1, 1]
    elif len(values) == 1 and is_mat(values[0]):
        if values[0].size != 2:
            raise EngineError("sizes", name)
        dims = list(values[0].reshape(-1))
    elif len(values) == 1:
        if not square:
            raise EngineError("arity", name)
        dims = [values[0], values[0]]
    else:
        if any(is_mat(v) for v in values):
            raise EngineError("integer", name)
        dims = list(values)
    if not all(integer(d) for d in dims):
        raise EngineError("integer", name)
    m, n = (max(0, int(d)) for d in dims)
    if m > MAX or n > MAX or m * n > MAX:
        raise EngineError("big", name)
    return m, n


def subscript(arg, names, end):
    """None for a lone :, else the value of the subscript with end set."""
    return None if arg[0] == "all" else evaluate(arg, names, end)


def picks(k, most, code, name):
    """Places from 0, row by row through k. Each must be a whole number from 1 to most."""
    values = as2d(k).reshape(-1)
    if not all(whole(i, 1, most) for i in values):
        raise EngineError(code, name)
    return values.astype(np.int64) - 1


def index(name, v, args, names):
    V = as2d(v)
    r, c = V.shape
    if not args:
        return v
    if len(args) > 2:
        raise EngineError("dims", name)
    if len(args) == 1:
        n = r * c
        k = subscript(args[0], names, np.float64(n))
        flat = V.flatten(order="F")
        if k is None:
            return tidy(flat.reshape(n, 1))
        got = flat[picks(k, n, "index", name)]
        if not is_mat(k):
            return np.float64(got[0])
        if is_mat(v) and (r == 1 or c == 1) and is_vector(k):
            return tidy(got.reshape(1, -1) if r == 1 else got.reshape(-1, 1))
        return tidy(got.reshape(k.shape))
    ki = subscript(args[0], names, np.float64(r))
    rows = np.arange(r) if ki is None else picks(ki, r, "index2", name)
    kj = subscript(args[1], names, np.float64(c))
    cols = np.arange(c) if kj is None else picks(kj, c, "index2", name)
    return tidy(V[np.ix_(rows, cols)])


def assign(target, rhs, names):
    """x(k) = v and x(i, j) = v, as engine.js. Returns the new value of x."""
    name, args = target[1], target[2:]
    old = names.get(name, np.zeros((0, 0)))
    O = as2d(old)
    r, c = O.shape
    n = r * c
    if not args:
        raise EngineError("assign", name)
    if len(args) > 2:
        raise EngineError("dims", name)
    scalar = not is_mat(rhs)
    remove = is_mat(rhs) and rhs.shape == (0, 0)
    R = as2d(rhs)
    if len(args) == 1:
        k = subscript(args[0], names, np.float64(n))
        flat = O.flatten(order="F")
        if remove:
            if k is None:
                return np.zeros((0, 0))
            gone = set(picks(k, n, "index", name).tolist())
            if not gone:
                return old
            kept = np.array([x for p, x in enumerate(flat) if p not in gone], dtype=np.float64)
            return tidy(kept.reshape(-1, 1) if c == 1 and r > 1 else kept.reshape(1, -1))
        if k is None:
            where = np.arange(n)
        else:
            values = as2d(k).flatten(order="F")
            if not all(whole(i, 1, np.inf) for i in values):
                raise EngineError("index", name)
            where = values.astype(np.int64) - 1
        most = int(where.max()) + 1 if where.size else 0
        size = (r, c)
        if most > n:
            if r > 1 and c > 1:
                raise EngineError("grow", name)
            if most > MAX:
                raise EngineError("big", name)
            size = (most, 1) if c == 1 and r > 1 else (1, most)
        if not scalar and R.size != where.size:
            raise EngineError("assign", name)
        data = np.zeros(size[0] * size[1])
        data[:n] = flat
        src = R.flatten(order="F")
        for q, p in enumerate(where):
            data[p] = rhs if scalar else src[q]
        return tidy(data.reshape(size, order="F"))
    ki = subscript(args[0], names, np.float64(r))
    kj = subscript(args[1], names, np.float64(c))
    if remove:
        rows = None if ki is None else picks(ki, r, "index2", name)
        cols = None if kj is None else picks(kj, c, "index2", name)
        full = lambda picked, size: picked is None or len(set(picked.tolist())) == size
        keep_rows, keep_cols = np.arange(r), np.arange(c)
        if rows is None and cols is None:
            keep_rows = np.arange(0)
        elif full(rows, r):
            keep_cols = np.array([j for j in range(c) if j not in set(cols.tolist())], dtype=np.int64)
        elif full(cols, c):
            keep_rows = np.array([i for i in range(r) if i not in set(rows.tolist())], dtype=np.int64)
        else:
            raise EngineError("delete", name)
        return tidy(O[np.ix_(keep_rows, keep_cols)])

    def side(k, size, of):
        if k is None:
            return np.arange(size if size > 0 else (1 if scalar else of))
        values = as2d(k).reshape(-1)
        if not all(whole(i, 1, np.inf) for i in values):
            raise EngineError("index2", name)
        return values.astype(np.int64) - 1

    rows = side(ki, r, R.shape[0])
    cols = side(kj, c, R.shape[1])
    R2 = max([r, *(int(i) + 1 for i in rows)])
    C2 = max([c, *(int(j) + 1 for j in cols)])
    if R2 > MAX or C2 > MAX or R2 * C2 > MAX:
        raise EngineError("big", name)
    if not scalar and R.size != rows.size * cols.size:
        raise EngineError("assign", name)
    out = np.zeros((R2, C2))
    out[:r, :c] = O
    if scalar:
        out[np.ix_(rows, cols)] = rhs
    else:
        out[np.ix_(rows, cols)] = R.flatten(order="F").reshape((rows.size, cols.size), order="F")
    return tidy(out)


def special(name, values, names):
    if name == "linspace":
        if is_mat(values[0]) or is_mat(values[1]):
            raise EngineError("scalar", name)
        n = values[2] if len(values) > 2 else np.float64(100)
        if is_mat(n) or not whole(n, 0, MAX):
            raise EngineError("count", name)
        return tidy(np.linspace(values[0], values[1], int(n)))
    if name == "size":
        r, c = shape(values[0])
        if len(values) == 1:
            return tidy(np.array([[r, c]], dtype=np.float64))
        d = values[1]
        if is_mat(d) or not whole(d, 1, np.inf):
            raise EngineError("integer", name)
        return np.float64(r if d == 1 else c if d == 2 else 1)
    if name == "numel":
        return np.float64(numel(values[0]))
    if name == "length":
        return np.float64(max(shape(values[0])) if numel(values[0]) else 0)
    if name in ("zeros", "ones"):
        return tidy(np.full(size_args(name, values), 1.0 if name == "ones" else 0.0))
    if name == "eye":
        return tidy(np.eye(*size_args(name, values)))
    if name in ("rand", "randn"):
        m, n = size_args(name, values)
        g = generator(names)
        draws = g.random_sample(m * n) if name == "rand" else g.standard_normal(m * n)
        return tidy(np.asarray(draws, dtype=np.float64).reshape(m, n))
    m, n = size_args(name, values[1:], square=name == "repmat")
    A = as2d(values[0])
    r, c = A.shape
    if name == "reshape":
        if m * n != r * c:
            raise EngineError("reshape", name)
        return tidy(np.reshape(A, (m, n), order="F"))
    if r * m > MAX or c * n > MAX or r * m * c * n > MAX:
        raise EngineError("big", name)
    return tidy(np.tile(A, (m, n)))


def _dim(name, d):
    if is_mat(d) or d not in (1, 2):
        raise EngineError("dim", name)
    return int(d)


def _first_dim(a):
    """MATLAB's default dim: the first size that is not 1."""
    r, c = shape(a)
    return 1 if r != 1 else 2 if c != 1 else 1


def _extreme(a, axis, nanf):
    """[M, I] = max(A, [], dim): numpy.nanmax along axis; I the first place that holds that value (numpy.nanargmax
    points at the NaN in [NaN, -Inf]), 1 in an all-NaN lane, and M the value at I, the first of a tie of 0 and -0.
    An empty lane gives A as it is, twice."""
    if a.shape[axis] == 0:
        return [tidy(a), tidy(a)]
    with warnings.catch_warnings():
        warnings.simplefilter("ignore", RuntimeWarning)
        m = nanf(a, axis=axis, keepdims=True)
    i = np.argmax(a == m, axis=axis, keepdims=True)
    v = np.where(np.isnan(m), m, np.take_along_axis(a, i, axis=axis))
    return [tidy(v), tidy(i + 1.0)]


def _find(a, limit):
    """[k, rows, cols, values]: numpy.flatnonzero down the columns, from 1. A row gives rows, 0×0 gives 0×0, anything
    else columns."""
    r, c = a.shape
    k = np.flatnonzero(a.ravel(order="F"))[:limit]
    flat = a.ravel(order="F")
    parts = [k + 1.0, k % r + 1.0, k // r + 1.0, flat[k]] if r else [k + 1.0] * 4

    def form(v):
        if r == 0 and c == 0:
            return np.zeros((0, 0))
        return tidy(np.asarray(v, dtype=np.float64).reshape((1, -1) if r == 1 else (-1, 1)))
    return [form(v) for v in parts]


def data(name, values):
    """Every output of a data function, with NumPy, in the same order of checks as engine.js."""
    a = values[0]
    A = as2d(a)

    def along(v, d):
        """(array, axis) or (array, None) for numpy's axis=None, as MATLAB takes [] with no dim."""
        if d is not None:
            return as2d(v), _dim(name, d) - 1
        if name in REDUCE and is_mat(v) and v.shape == (0, 0):
            return as2d(v), None
        return as2d(v), _first_dim(v) - 1

    def keep(x, axis):
        return tidy(np.reshape(x, (1, 1)) if axis is None else x)
    arg = lambda i: values[i] if len(values) > i else None  # noqa: E731
    empty = lambda v: is_mat(v) and v.shape == (0, 0)  # noqa: E731
    with warnings.catch_warnings():
        warnings.simplefilter("ignore", RuntimeWarning)
        if name in ("var", "std"):
            w = arg(1)
            w = 0 if w is None or empty(w) else w
            if is_mat(w) or w not in (0, 1):
                raise EngineError("weight", name)
            v, axis = along(a, arg(2))
            f = np.var if name == "var" else np.std
            return [keep(f(v, axis=axis, ddof=1 - int(w), keepdims=axis is not None), axis)]
        if name in ("max", "min"):
            if len(values) == 2:
                broadcast(a, values[1])
                return [tidy((np.fmax if name == "max" else np.fmin)(a, values[1]))]
            if len(values) == 3 and not empty(values[1]):
                raise EngineError("empty2", name)
            v, axis = along(a, arg(2))
            return _extreme(v, axis, np.nanmax if name == "max" else np.nanmin)
        if name == "find":
            limit = arg(1)
            if limit is not None and (is_mat(limit) or not whole(limit, 1, 2 ** 53)):
                raise EngineError("integer", name)
            return _find(A, None if limit is None else int(limit))
        if name == "diff":
            n = arg(1)
            n = 1 if n is None or empty(n) else n
            if is_mat(n) or not whole(n, 1, 2 ** 53):
                raise EngineError("integer", name)
            v, axis = along(a, arg(2))
            return [tidy(np.diff(v, n=int(min(n, v.shape[axis] + 1)), axis=axis))]
        if name == "trapz":
            xy = len(values) == 3 or (len(values) == 2 and is_mat(values[1]))
            x, y, d = (values + [None])[:3] if xy else (None, a, arg(1))
            v, axis = along(y, d)
            if is_mat(x):
                fits = (is_vector(x) and x.size == v.shape[axis]) or x.shape == v.shape
                if not fits:
                    raise EngineError("trapz", name)
                x = x.reshape(-1) if is_vector(x) else x
            t = np.trapezoid(v, x=x if is_mat(x) else None, dx=1.0 if x is None or is_mat(x) else x, axis=axis)
            return [tidy(np.expand_dims(t, axis))]
        v, axis = along(a, arg(1))
        if name == "sort":
            return [tidy(np.sort(v, axis=axis, kind="stable")), tidy(np.argsort(v, axis=axis, kind="stable") + 1.0)]
        if name in ("cumsum", "cumprod"):
            return [tidy((np.cumsum if name == "cumsum" else np.cumprod)(v, axis=axis))]
        f = {"sum": np.sum, "prod": np.prod, "mean": np.mean, "median": np.median, "any": np.any, "all": np.all}[name]
        out = f(v, axis=axis, keepdims=axis is not None)
        return [keep(np.asarray(out, dtype=np.float64), axis)]


def outputs_of(name, count):
    """How many outputs a call can give, as in MATLAB."""
    if name in ("max", "min"):
        return 1 if count == 2 else 2
    if name == "size":
        return 2 if count == 1 else 1
    return {"sort": 2, "find": 3}.get(name, 1)


def results(node, names, n):
    """The first n outputs of a call node."""
    name, args = node[1], node[2:]
    if name in names:
        if n > 1:
            raise EngineError("outputs", name)
        return [index(name, names[name], args, names)]
    if name not in FUNCTIONS and name not in SPECIAL and name not in DATA:
        raise EngineError("notfn", name)
    if name in STATEMENTS:
        raise EngineError("noval", name)
    fewest, most = SPECIAL.get(name) or DATA.get(name) or ARITY[name]
    if not fewest <= len(args) <= most:
        raise EngineError("arity", name)
    values = [evaluate(a, names) for a in args]
    if n > outputs_of(name, len(values)):
        raise EngineError("outputs", name)
    if name in DATA:
        out = data(name, values)
        return out[1:1 + n] if name == "find" and n > 1 else out[:n]
    if name == "size" and n > 1:
        return [np.float64(s) for s in shape(values[0])][:n]
    return [call(name, values, names)]


def call(name, values, names):
    """The value of a function of functions.js or of the engine, from its values."""
    if name in SPECIAL:
        return special(name, values, names)
    # numpy.round takes decimals as a C int: TypeError for 2.5, OverflowError past INT_MAX.
    if name == "round" and len(values) == 2:
        if is_mat(values[1]) or not whole(values[1], -INT_MAX, INT_MAX):
            raise EngineError("integer", name)
        return tidy(FUNCTIONS[name](values[0], values[1]))
    if len(values) == 2:
        broadcast(values[0], values[1])
    return tidy(FUNCTIONS[name](*values))


def evaluate(node, names, end=None):
    """The value of a tree, with NumPy doubles and 2-D arrays. names: the workspace, as a dict. end: the value of end
    inside an index."""
    kind = node[0]
    if kind == "num":
        return np.float64(float(node[1]))
    if kind == "name":
        name = node[1]
        if name in KEYWORDS:
            if end is None:
                raise EngineError("endidx", name)
            return end
        if name in names:
            return names[name]
        if name in CONSTANTS:
            return CONSTANTS[name]
        if name in BARE:
            return special(name, [], names)
        raise EngineError("fn" if name in FUNCTIONS or name in SPECIAL or name in DATA else "name", name)
    if kind == "all":
        raise EngineError("colon")
    if kind == "matrix":
        # Every value first, then the joins, as matrix.js.
        rows = []
        for parts in [[as2d(evaluate(a, names, end)) for a in items] for items in node[1:]]:
            parts = [p for p in parts if p.size]
            if parts and len({p.shape[0] for p in parts}) > 1:
                raise EngineError("concat")
            if parts and parts[0].shape[0] * sum(p.shape[1] for p in parts) > MAX:
                raise EngineError("big")
            rows.append(np.hstack(parts) if parts else np.zeros((0, 0)))
        rows = [x for x in rows if x.size]
        if rows and len({x.shape[1] for x in rows}) > 1:
            raise EngineError("concat")
        if rows and sum(x.shape[0] for x in rows) * rows[0].shape[1] > MAX:
            raise EngineError("big")
        return tidy(np.vstack(rows)) if rows else np.zeros((0, 0))
    if kind == "range":
        parts = [evaluate(n, names, end) for n in node[1:]]
        if any(is_mat(p) for p in parts):
            raise EngineError("scalar", ":")
        a, s, b = parts if len(parts) == 3 else (parts[0], np.float64(1), parts[1])
        return colon(a, s, b)
    if kind == "call":
        return results(node, names, 1)[0]
    if kind == "neg":
        return tidy(np.negative(evaluate(node[1], names, end)))
    if kind == "pos":
        return tidy(np.positive(evaluate(node[1], names, end)))
    if kind == "'":
        v = evaluate(node[1], names, end)
        return tidy(v.T) if is_mat(v) else v
    a, b = evaluate(node[1], names, end), evaluate(node[2], names, end)
    if kind == "*" and is_mat(a) and is_mat(b):
        return matmul(a, b)
    if (kind == "/" and is_mat(b)) or (kind == "^" and (is_mat(a) or is_mat(b))):
        raise EngineError("matrix", kind)
    broadcast(a, b)
    return tidy(ARITHMETIC[kind](a, b))


def plot(node, names):
    """The lines of plot(...): [(x, y)], each a 1-D float64 array. plot(y) puts y against 1, 2, 3..."""
    args = node[2:]
    n = len(args)
    if not (n == 1 or (n % 2 == 0 and 2 <= n <= 6)):
        raise EngineError("arity", "plot")
    values = [evaluate(a, names) for a in args]
    if not all(is_vector(v) for v in values):
        raise EngineError("plotvec", "plot")
    values = [as2d(v).reshape(-1) for v in values]
    if n == 1:
        return [(np.arange(1, values[0].size + 1, dtype=np.float64), values[0])]
    lines = []
    for x, y in zip(values[::2], values[1::2]):
        if x.size != y.size:
            raise EngineError("size", "plot")
        lines.append((x, y))
    return lines


def run(node, names):
    """Runs one line in a workspace, as engine.evaluate. Returns (name, value), ('plot', lines), ('rng', None) or
    ('multi', [(name, value)]) for [a, b] = f(x), without the outputs skipped with ~."""
    if node[0] == "quiet":
        node = node[1]
    readonly = lambda name: (name in FUNCTIONS or name in CONSTANTS or name in SPECIAL or name in DATA
                             or name in KEYWORDS)
    with np.errstate(all="ignore"):
        if node[0] == "call" and node[1] == "plot":
            return "plot", plot(node, names)
        if node[0] == "call" and node[1] == "rng":
            if len(node) != 3:
                raise EngineError("arity", "rng")
            s = evaluate(node[2], names)
            if is_mat(s) or not whole(s, 0, 2 ** 32 - 1):
                raise EngineError("integer", "rng")
            generator(names).seed(int(s))
            return "rng", None
        if node[0] == "multi":
            _, targets, value, paren = node
            for name in targets:
                if name is not None and readonly(name):
                    raise EngineError("readonly", name)
            if value[0] != "call" or paren:
                raise EngineError("multi")
            outs = results(value, names, len(targets))
            done = []
            for name, v in zip(targets, outs):
                if name is not None:
                    names[name] = v
                    done.append((name, v))
            return "multi", done
        if node[0] in ("set", "setindex"):
            name = node[1] if node[0] == "set" else node[1][1]
            if readonly(name):
                raise EngineError("readonly", name)
            rhs = evaluate(node[2], names)
            value = rhs if node[0] == "set" else assign(node[1], rhs, names)
            names[name] = value
            return name, value
        value = evaluate(node, names)
        names["ans"] = value
        return "ans", value
