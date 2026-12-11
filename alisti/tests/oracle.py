"""Reference for syntax and engine: the line read by Python's own parser and computed with NumPy. BSD-2-Clause.

Alisti has the grammar of Python for + - * / ** and parentheses, with ^ as ** and − × ÷ as - * /.
So ast.parse gives the reference tree, and NumPy computes it.
"""
import ast
import re

import numpy as np

SPACE = re.compile(r"\s")
# Numbers as Alisti writes them. Python also reads 1_000, 0x10 and 1j, which Alisti does not.
NUMBER = re.compile(r"(?:\d+\.?\d*|\.\d+)(?:[eE][+-]?\d+)?", re.ASCII)
OPS = {ast.Add: "+", ast.Sub: "-", ast.Mult: "*", ast.Div: "/", ast.Pow: "^"}
NUMPY = {"+": np.add, "-": np.subtract, "*": np.multiply, "/": np.divide, "^": lambda x, y: x ** y}


def python_source(text):
    """The line as Python: ^ is **, − × ÷ are - * /, and any space (tab, new line) is one space, as Alisti reads it."""
    return SPACE.sub(" ", text).replace("^", "**").replace("−", "-").replace("×", "*").replace("÷", "/").strip()


def tree(text):
    """The tree as ('num', text) | ('name', name) | ('neg' | 'pos', arg) | (op, left, right), or None if Alisti must reject it."""
    src = python_source(text)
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
        if isinstance(node, ast.UnaryOp) and type(node.op) in (ast.USub, ast.UAdd):
            return ("neg" if isinstance(node.op, ast.USub) else "pos", walk(node.operand))
        if isinstance(node, ast.BinOp) and type(node.op) in OPS:
            return (OPS[type(node.op)], walk(node.left), walk(node.right))
        raise ValueError(type(node).__name__)

    try:
        return walk(root)
    except ValueError:
        return None


def show(node):
    """Same text as show() in syntax.js."""
    if node[0] in ("num", "name"):
        return node[1]
    return "(" + " ".join([node[0], *(show(n) for n in node[1:])]) + ")"


class NameMissing(Exception):
    pass


def evaluate(node, names):
    """The value of a tree, with NumPy doubles."""
    kind = node[0]
    if kind == "num":
        return np.float64(float(node[1]))
    if kind == "name":
        if node[1] not in names:
            raise NameMissing(node[1])
        return np.float64(names[node[1]])
    if kind == "neg":
        return np.negative(evaluate(node[1], names))
    if kind == "pos":
        return np.positive(evaluate(node[1], names))
    return np.float64(NUMPY[kind](evaluate(node[1], names), evaluate(node[2], names)))
