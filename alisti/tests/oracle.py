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
# Alisti has the grammar of Python for + - * / **, parentheses, calls and name = value, with ^ as ** and
# − × ÷ as - * /. So ast.parse gives the reference tree, and NumPy computes it.

import ast
import re

import numpy as np

import exact

SPACE = re.compile(r"\s")
# Numbers as Alisti writes them. Python also reads 1_000, 0x10 and 1j, which Alisti does not.
NUMBER = re.compile(r"(?:\d+\.?\d*|\.\d+)(?:[eE][+-]?\d+)?", re.ASCII)
ASSIGN = re.compile(r"([A-Za-z_][A-Za-z0-9_]*) ?=(?!=)", re.ASCII)
OPS = {ast.Add: "+", ast.Sub: "-", ast.Mult: "*", ast.Div: "/", ast.Pow: "^"}
ARITHMETIC = {"+": np.add, "-": np.subtract, "*": np.multiply, "/": np.divide, "^": lambda x, y: x ** y}
FUNCTIONS = {
    "sin": np.sin, "cos": np.cos, "tan": np.tan, "asin": np.arcsin, "acos": np.arccos, "atan": np.arctan,
    "sinh": np.sinh, "cosh": np.cosh, "tanh": np.tanh, "asinh": np.arcsinh, "acosh": np.arccosh, "atanh": np.arctanh,
    "exp": np.exp, "expm1": np.expm1, "log": np.log, "log10": np.log10, "log2": np.log2, "log1p": np.log1p,
    "sqrt": np.sqrt, "abs": np.abs, "floor": np.floor, "ceil": np.ceil,
    "round": lambda x, n=0: np.round(x, int(n)),
    "atan2": np.arctan2, "hypot": np.hypot,
    # NumPy has no nthroot: the reference is the exact value, rounded once.
    "nthroot": exact.nthroot,
}
# Values each function takes, as (fewest, most), as in MATLAB.
ARITY = {name: (1, 1) for name in FUNCTIONS} | {"round": (1, 2), "atan2": (2, 2), "hypot": (2, 2), "nthroot": (2, 2)}
INT_MAX = 2 ** 31 - 1
NAN, INF = np.float64(np.nan), np.float64(np.inf)
CONSTANTS = {"pi": np.float64(np.pi), "Inf": INF, "inf": INF, "NaN": NAN, "nan": NAN}
# Functions whose value has one right answer: IEEE 754, NumPy's round, or rounded correctly in both Alisti and NumPy.
EXACT = {"sqrt", "abs", "floor", "ceil", "round", "hypot", "nthroot"}


def python_source(text):
    """The line as Python: ^ is **, − × ÷ are - * /, and any space (tab, new line) is one space, as Alisti reads it."""
    return SPACE.sub(" ", text).replace("^", "**").replace("−", "-").replace("×", "*").replace("÷", "/").strip()


def _expr(src):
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
        if isinstance(node, ast.Call) and isinstance(node.func, ast.Name) and not node.keywords:
            if any(isinstance(a, ast.Starred) for a in node.args):
                raise ValueError("starred")
            return ("call", node.func.id, *(walk(a) for a in node.args))
        if isinstance(node, ast.UnaryOp) and type(node.op) in (ast.USub, ast.UAdd):
            return ("neg" if isinstance(node.op, ast.USub) else "pos", walk(node.operand))
        if isinstance(node, ast.BinOp) and type(node.op) in OPS:
            return (OPS[type(node.op)], walk(node.left), walk(node.right))
        raise ValueError(type(node).__name__)

    try:
        return walk(root)
    except ValueError:
        return None


def tree(text):
    """The tree as tuples, or None if Alisti must reject the line.

    ('num', text) | ('name', name) | ('call', name, *args) | ('neg' | 'pos', arg) | (op, left, right),
    and ('set', name, value) for name = value.
    """
    src = python_source(text)
    # Python reads f(1,) as f(1). Alisti does not.
    if re.search(r",\s*\)", src):
        return None
    m = ASSIGN.match(src)
    if m:
        value = _expr(src[m.end():].strip())
        return None if value is None else ("set", m[1], value)
    return _expr(src)


def show(node):
    """Same text as show() in syntax.js."""
    kind = node[0]
    if kind in ("num", "name"):
        return node[1]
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
    """Same codes as engine.js: name, fn, notfn, arity, integer, readonly."""

    def __init__(self, code, name):
        super().__init__(f"{code}: {name}")
        self.code = code


def evaluate(node, names):
    """The value of a tree, with NumPy doubles. names: the workspace, as a dict."""
    kind = node[0]
    if kind == "num":
        return np.float64(float(node[1]))
    if kind == "name":
        if node[1] in names:
            return np.float64(names[node[1]])
        if node[1] in CONSTANTS:
            return CONSTANTS[node[1]]
        raise EngineError("fn" if node[1] in FUNCTIONS else "name", node[1])
    if kind == "call":
        if node[1] not in FUNCTIONS:
            raise EngineError("notfn", node[1])
        fewest, most = ARITY[node[1]]
        if not fewest <= len(node) - 2 <= most:
            raise EngineError("arity", node[1])
        args = [evaluate(a, names) for a in node[2:]]
        # numpy.round takes decimals as a C int: TypeError for 2.5, OverflowError past INT_MAX.
        if node[1] == "round" and len(args) == 2:
            n = args[1]
            if not (np.isfinite(n) and n == np.floor(n) and abs(n) <= INT_MAX):
                raise EngineError("integer", node[1])
        return np.float64(FUNCTIONS[node[1]](*args))
    if kind == "neg":
        return np.negative(evaluate(node[1], names))
    if kind == "pos":
        return np.positive(evaluate(node[1], names))
    return np.float64(ARITHMETIC[kind](evaluate(node[1], names), evaluate(node[2], names)))


def run(node, names):
    """Runs one line in a workspace, as engine.evaluate. Returns (name, value)."""
    with np.errstate(all="ignore"):
        if node[0] == "set":
            if node[1] in FUNCTIONS or node[1] in CONSTANTS:
                raise EngineError("readonly", node[1])
            value = evaluate(node[2], names)
            names[node[1]] = value
            return node[1], value
        value = evaluate(node, names)
        names["ans"] = value
        return "ans", value
