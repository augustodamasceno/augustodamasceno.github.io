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

# Reference for syntax and engine: the line read by Python's own parser and computed with NumPy.
#
# Alisti has the grammar of Python for + - * / **, parentheses, calls, lists and name = value, with ^ as ** and
# − × ÷ as - * /, plus MATLAB's .* ./ .^, spaces between values inside [ ] and a ; at the end. tokens() reads the
# line as syntax.js must, from the rules written at the top of syntax.js. Then the tokens become Python, with .* as @
# and ./ as // (same precedence as * and /) and .^ as ** marked by its place, and ast.parse gives the reference tree.
# NumPy computes it: numbers are numpy.float64, vectors 1-D float64 arrays.

import ast
import re

import numpy as np

import exact
from common import tidy

# Numbers as Alisti writes them. Python also reads 1_000, 0x10 and 1j, which Alisti does not.
NUMBER = re.compile(r"(?:\d+\.?\d*|\.\d+)(?:[eE][+-]?\d+)?", re.ASCII)
NAME = re.compile(r"[A-Za-z_][A-Za-z0-9_]*", re.ASCII)
SYMBOLS = {"+": "+", "-": "-", "−": "-", "*": "*", "×": "*", "/": "/", "÷": "/", "^": "^", "(": "(", ")": ")",
           ",": ",", "=": "=", "[": "[", "]": "]", ";": ";"}
ENDS_VALUE = {"num", "name", ")", "]"}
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
# Functions of the engine itself.
SPECIAL = {"linspace": (2, 3), "plot": (1, 6)}
INT_MAX = 2 ** 31 - 1
MAX = 1000000  # most values in one vector
NAN, INF = np.float64(np.nan), np.float64(np.inf)
CONSTANTS = {"pi": np.float64(np.pi), "Inf": INF, "inf": INF, "NaN": NAN, "nan": NAN}
# Functions whose value has one right answer: IEEE 754, NumPy's round, or rounded correctly in both Alisti and NumPy.
EXACT = {"sqrt", "abs", "floor", "ceil", "round", "hypot", "nthroot", "linspace"}


def utf16(text, i):
    return len(text[:i].encode("utf-16-le")) // 2


def _starts_value(text, i):
    c = text[i]
    if re.match(r"[0-9A-Za-z_(\[]", c):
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
    out, open_, i = [], [], 0
    while i < len(text):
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
            if n.endswith(".") and text[i + len(n):i + len(n) + 1] in ("*", "/", "^") and text[i + len(n):i + len(n) + 1]:
                n = n[:-1]
            out.append(["num", n, utf16(text, i)])
            i += len(n)
            continue
        m = NAME.match(text, i)
        if m:
            out.append(["name", m[0], utf16(text, i)])
            i = m.end()
            continue
        two = text[i:i + 2]
        if two == "**":
            out.append(["^", "**", utf16(text, i)])
            i += 2
        elif two in (".*", "./", ".^"):
            out.append([two, two, utf16(text, i)])
            i += 2
        elif text[i] in SYMBOLS:
            c = text[i]
            if c in "([":
                open_.append(c)
            if c in ")]" and open_:
                open_.pop()
            out.append([SYMBOLS[c], c, utf16(text, i)])
            i += 1
        else:
            return {"error": "char", "pos": utf16(text, i), "text": text[i]}
    return out + [["end", "", utf16(text, len(text))]]


PYTHON = {"^": "**", ".^": "**", ".*": "@", "./": "//"}


def _expr(toks):
    """Tree of a list of tokens with Python's parser, or None."""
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


def tree(text):
    """The tree as tuples, or None if Alisti must reject the line.

    ('num', text) | ('name', name) | ('call', name, *args) | ('vec', *items) | ('neg' | 'pos', arg) |
    (op, left, right), ('set', name, value) for name = value, and ('quiet', line) for a line that ends with ;.
    """
    toks = tokens(text)
    if isinstance(toks, dict):
        return None
    toks = toks[:-1]
    quiet = bool(toks) and toks[-1][0] == ";"
    if quiet:
        toks = toks[:-1]
    kinds = [t[0] for t in toks]
    # Python reads f(1,) and [1,] with the comma. Alisti does not. ; and = only go where the grammar puts them.
    if ";" in kinds or any(a == "," and b in (")", "]") for a, b in zip(kinds, kinds[1:])):
        return None
    if len(toks) >= 2 and kinds[0] == "name" and kinds[1] == "=":
        value = _expr(toks[2:]) if "=" not in kinds[2:] else None
        node = None if value is None else ("set", toks[0][1], value)
    else:
        node = None if "=" in kinds else _expr(toks)
    if node is None:
        return None
    return ("quiet", node) if quiet else node


def show(node):
    """Same text as show() in syntax.js."""
    kind = node[0]
    if kind in ("num", "name"):
        return node[1]
    if kind == "quiet":
        return f"(; {show(node[1])})"
    if kind == "call":
        return "(" + " ".join([node[1], *(show(n) for n in node[2:])]) + ")"
    if kind == "set":
        return f"(= {node[1]} {show(node[2])})"
    return "(" + " ".join([kind, *(show(n) for n in node[1:])]) + ")"


def functions_in(node):
    """Names of the functions a tree calls."""
    if node[0] in ("num", "name"):
        return set()
    out = {node[1]} if node[0] == "call" else set()
    for n in node[1:]:
        if isinstance(n, tuple):
            out |= functions_in(n)
    return out


class EngineError(Exception):
    """Same codes as engine.js: name, fn, notfn, arity, integer, count, big, readonly, size, matrix, index, scalar, noval."""

    def __init__(self, code, name=""):
        super().__init__(f"{code}: {name}")
        self.code = code


def is_vec(v):
    return isinstance(v, np.ndarray)


def size(v):
    return v.size if is_vec(v) else 1


def whole(x, lo, hi):
    return bool(np.isfinite(x) and x == np.floor(x) and lo <= x <= hi)


def pow_c(a, b):
    """x .^ y value by value with the C pow. numpy.power on an array with one exponent takes x .^ 0.5 as sqrt, which
    differs at -0 and -inf (see arithmetic.js), so each value goes through numpy.float64 ** numpy.float64."""
    if not is_vec(a) and not is_vec(b):
        return np.float64(a ** b)
    n = a.size if is_vec(a) else b.size
    av = a if is_vec(a) else np.full(n, a)
    bv = b if is_vec(b) else np.full(n, b)
    return np.array([np.float64(x) ** np.float64(y) for x, y in zip(av, bv)], dtype=np.float64)


ARITHMETIC = {"+": np.add, "-": np.subtract, "*": np.multiply, "/": np.divide, ".*": np.multiply, "./": np.divide,
              "^": pow_c, ".^": pow_c}


def _f64(x):
    x = np.asarray(x, dtype=np.float64)
    return np.float64(x) if x.ndim == 0 else x


def evaluate(node, names):
    """The value of a tree, with NumPy doubles and arrays. names: the workspace, as a dict."""
    kind = node[0]
    if kind == "num":
        return np.float64(float(node[1]))
    if kind == "name":
        if node[1] in names:
            return names[node[1]]
        if node[1] in CONSTANTS:
            return CONSTANTS[node[1]]
        raise EngineError("fn" if node[1] in FUNCTIONS or node[1] in SPECIAL else "name", node[1])
    if kind == "vec":
        parts = [np.atleast_1d(evaluate(a, names)) for a in node[1:]]
        if sum(p.size for p in parts) > MAX:
            raise EngineError("big")
        return tidy(np.concatenate(parts)) if parts else np.zeros(0)
    if kind == "call":
        name, args = node[1], node[2:]
        if name in names:
            v = names[name]
            if len(args) != 1:
                raise EngineError("index", name)
            k = evaluate(args[0], names)
            n = size(v)
            ks = np.atleast_1d(k)
            if not all(whole(i, 1, n) for i in ks):
                raise EngineError("index", name)
            picked = np.atleast_1d(v)[ks.astype(np.int64) - 1]
            return tidy(picked) if is_vec(k) else np.float64(picked[0])
        if name not in FUNCTIONS and name not in SPECIAL:
            raise EngineError("notfn", name)
        if name == "plot":
            raise EngineError("noval", name)
        fewest, most = SPECIAL.get(name) or ARITY[name]
        if not fewest <= len(args) <= most:
            raise EngineError("arity", name)
        values = [evaluate(a, names) for a in args]
        if name == "linspace":
            if is_vec(values[0]) or is_vec(values[1]):
                raise EngineError("scalar", name)
            n = values[2] if len(values) > 2 else np.float64(100)
            if is_vec(n) or not whole(n, 0, MAX):
                raise EngineError("count", name)
            return tidy(np.linspace(values[0], values[1], int(n)))
        # numpy.round takes decimals as a C int: TypeError for 2.5, OverflowError past INT_MAX.
        if name == "round" and len(values) == 2:
            if is_vec(values[1]) or not whole(values[1], -INT_MAX, INT_MAX):
                raise EngineError("integer", name)
        if len(values) == 2 and name != "round" and is_vec(values[0]) and is_vec(values[1]):
            if values[0].size != values[1].size:
                raise EngineError("size", name)
        return _f64(FUNCTIONS[name](*values))
    if kind == "neg":
        return _f64(np.negative(evaluate(node[1], names)))
    if kind == "pos":
        return _f64(np.positive(evaluate(node[1], names)))
    a, b = evaluate(node[1], names), evaluate(node[2], names)
    if (kind == "*" and is_vec(a) and is_vec(b)) or (kind == "/" and is_vec(b)) or (kind == "^" and (is_vec(a) or is_vec(b))):
        raise EngineError("matrix", kind)
    if is_vec(a) and is_vec(b) and a.size != b.size:
        raise EngineError("size", kind)
    return _f64(ARITHMETIC[kind](a, b))


def plot(node, names):
    """The lines of plot(...): [(x, y)], each a float64 array. plot(y) puts y against 1, 2, 3..."""
    args = node[2:]
    n = len(args)
    if not (n == 1 or (n % 2 == 0 and 2 <= n <= 6)):
        raise EngineError("arity", "plot")
    values = [np.atleast_1d(evaluate(a, names)).astype(np.float64) for a in args]
    if n == 1:
        return [(np.arange(1, values[0].size + 1, dtype=np.float64), values[0])]
    lines = []
    for x, y in zip(values[::2], values[1::2]):
        if x.size != y.size:
            raise EngineError("size", "plot")
        lines.append((x, y))
    return lines


def run(node, names):
    """Runs one line in a workspace, as engine.evaluate. Returns (name, value), or ('plot', lines)."""
    if node[0] == "quiet":
        node = node[1]
    with np.errstate(all="ignore"):
        if node[0] == "call" and node[1] == "plot":
            return "plot", plot(node, names)
        if node[0] == "set":
            if node[1] in FUNCTIONS or node[1] in CONSTANTS or node[1] in SPECIAL:
                raise EngineError("readonly", node[1])
            value = evaluate(node[2], names)
            names[node[1]] = value
            return node[1], value
        value = evaluate(node, names)
        names["ans"] = value
        return "ans", value
