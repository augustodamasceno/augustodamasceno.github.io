#!/usr/bin/env python3
"""
  Alisti Language Reference

  Copyright (c) 2026, Augusto Damasceno.
  All rights reserved.

  SPDX-License-Identifier: BSD-2-Clause
"""

__author__ = "Augusto Damasceno"
__version__ = "0.1"
__copyright__ = "Copyright (c) 2026, Augusto Damasceno."
__license__ = "BSD-2-Clause"

# The functions of alisti/src/language.js in Python, in the same order of checks. oracle.py calls act() and run().

import re

import numpy as np

import oracle as O
from common import ExceptionFields
from oracle import EngineError

ID = re.compile(r"[A-Za-z][A-Za-z0-9_-]*(:[A-Za-z0-9_-]+)+")
NAME = re.compile(r"[A-Za-z][A-Za-z0-9_]*")
STEP = 123457  # the clock of harness.js: microseconds each time it is read


class UserError(EngineError):
    """An error with a text and an identifier from the script."""

    def __init__(self, identifier, message, stack=None):
        super().__init__("user", message)
        self.identifier, self.message, self.stack = identifier, message, stack


def stack_of(frames):
    """err.stack: the functions of the script that were running, a column of structs with the innermost first."""
    return O.Struct(["file", "name", "line"], O.objects(len(frames), 1, [
        {"file": O.text_value(""), "name": O.text_value(name), "line": np.float64(line)} for name, line in frames]))


def exception(identifier, message, stack=None):
    rec = {"identifier": O.text_value(identifier), "message": O.text_value(message), "cause": O.Cell(O.objects(0, 0, [])),
           "stack": stack_of([]) if stack is None else stack, "Correction": np.zeros((0, 0))}
    return O.Struct(ExceptionFields(), O.objects(1, 1, [rec]))


def is_exception(v):
    return O.is_struct(v) and isinstance(v.fields, ExceptionFields)


def caught(e):
    """The value of catch err. An error of Alisti has its code as text here, since the page keeps the texts."""
    stack = getattr(e, "stack", None) or stack_of(getattr(e, "frames", []))
    if e.code == "user":
        return exception(e.identifier, e.message, stack)
    return exception(f"Alisti:{e.code}", e.code, stack)


def line(v):
    if O.is_str(v):
        return v.reshape(-1)[0] if v.size == 1 else None
    return O.text_of(v) if O.is_char(v) and (v.shape[0] == 1 or not v.size) else None


def form(values):
    out = O.results(("call", "sprintf", *(("value", v) for v in values)), {}, 1)[0]
    return out[0, 0] if O.is_str(out) else O.text_of(out)


def single(name, values, strict):
    """The values that fill a message are one number or one text each, as MATLAB. strict: MException also refuses a
    logical value and []."""
    for v in values:
        if O.is_char(v) or O.is_fn(v) or O.is_cell(v) or O.is_struct(v):
            continue
        n = v.size if O.is_str(v) else O.numel(v)
        if (n != 1) if O.is_str(v) else (n > 1 or (strict and (n == 0 or O.is_logical(v)))):
            raise EngineError("fmtone", name)


def report(name, values):
    first = line(values[0])
    if first is None:
        raise EngineError("errortext", name)
    if len(values) == 1:
        return "", first
    named = bool(ID.fullmatch(first))
    if named and line(values[1]) is None:
        raise EngineError("errortext", name)
    single(name, values[2 if named else 1:], False)
    return (first, form(values[1:])) if named else ("", form(values))


def state_of(names):
    return names.setdefault(O.STATE, {"ticks": 0, "start": None, "all": True, "ids": {}})


def clock(state):
    state["ticks"] += STEP
    return state["ticks"]


def elapsed(values, names):
    state = state_of(names)
    now = clock(state)
    if not values:
        if state["start"] is None:
            raise EngineError("toc", "toc")
        return np.float64((now - state["start"]) / 1e6)
    # toc(t) takes what t = tic gave: one uint64, as MATLAB.
    t = values[0]
    if not (O.is_typed(t) and t.kind == "uint64" and t.v.size == 1):
        raise EngineError("tocid", "toc")
    return np.float64((now - int(t.v.reshape(-1)[0])) / 1e6)


def warning(values, names):
    state = state_of(names)
    word = line(values[0])
    if word in ("on", "off", "error", "query"):
        ident = "all" if len(values) == 1 else line(values[1])
        if word in ("error", "query") or len(values) > 2 or ident is None or (ident != "all" and not ID.fullmatch(ident)):
            raise EngineError("warnopt", "warning")
        if ident == "all":
            state["all"], state["ids"] = word == "on", {}
        else:
            state["ids"][ident] = word == "on"
        return "rng", None
    ident, message = report("warning", values)
    on = state["ids"].get(ident, state["all"])
    return ("print", f"Warning: {message}\n") if message and on else ("rng", None)


def act(name, values, names):
    """A call alone on its line: what oracle.run gives."""
    def stop(ident, message):
        if message:
            raise UserError(ident, message)
    if name == "error":
        stop(*report(name, values))
    elif name == "warning":
        return warning(values, names)
    elif name in ("throw", "rethrow"):
        if not is_exception(values[0]) or values[0].v.size != 1:
            raise EngineError("exceptionarg", name)
        rec = values[0].v[0, 0]
        # rethrow keeps the stack of the error, and throw starts a new one.
        raise UserError(O.text_of(rec["identifier"]), O.text_of(rec["message"]), rec["stack"] if name == "rethrow" else None)
    elif name == "assert":
        if not O.scalar_truth(O.to_double(values[0]) if O.is_logical(values[0]) else values[0], name):
            if len(values) == 1:
                raise EngineError("assert", name)
            stop(*report(name, values[1:]))
    elif name == "narginchk":
        count = O.scope_of(names).get("nargin")
        if count is None:
            raise EngineError("narginout", name)
        if not all(isinstance(v, (float, np.floating)) and (v == np.inf or O.integer(v)) for v in values):
            raise EngineError("integer", name)
        if count < values[0]:
            raise EngineError("narginfew", name)
        if count > values[1]:
            raise EngineError("narginmany", name)
    elif name == "tic":
        state = state_of(names)
        state["start"] = clock(state)
    else:
        return "print", f"Elapsed time is {elapsed(values, names):.6f} seconds.\n"
    return "rng", None


def written(fn):
    """The text of a handle with no spaces, and a comma for a space between two values of [ ] or { }."""
    if fn.name is not None:
        return fn.name
    return "".join(t[0] if t[0] in (",", ";") else t[1] for t in O.tokens(fn.text) if t[0] != "end")


def run(name, values, n, names):
    if name in ("nargin", "nargout"):
        count = O.scope_of(names).get(name)
        if count is None:
            raise EngineError("narginout", name)
        return [np.float64(count)]
    if name == "MException":
        ident, message = line(values[0]), line(values[1])
        if ident is None or (ident and not ID.fullmatch(ident)):
            raise EngineError("errorid", name)
        if message is None:
            raise EngineError("errortext", name)
        if len(values) == 2 and re.search(r"[%\\]", message):
            raise EngineError("exceptiontext", name)
        single(name, values[2:], True)
        return [exception(ident, message if len(values) == 2 else form(values[1:]))]
    if name == "eval":
        return O.eval_values(values, names, n)
    if name == "deal":
        # [a, b] = deal(x) gives x to each output, and deal(x, y) one value to each. The counts must agree.
        if len(values) == 1:
            return [values[0]] * max(n, 1)
        if len(values) != max(n, 1):
            raise EngineError("deal", name)
        return list(values)
    if name == "feval":
        f = values[0]
        if not O.is_fn(f):
            word = line(f)
            if word is None or not NAME.fullmatch(word):
                raise EngineError("fnarg", name)
            f = O.Fn(text=f"@{word}", name=word)
        # n is 0 for feval alone on its line: the function is called for no output.
        return O.call_fn(f, values[1:], names, n) if n else [O.do_fn(f, values[1:], names)]
    if name == "func2str":
        if not O.is_fn(values[0]):
            raise EngineError("fnarg", name)
        return [O.row_text(written(values[0]))]
    if name == "str2func":
        word = line(values[0])
        if word is None:
            raise EngineError("needtext", name)
        if NAME.fullmatch(word):
            return [O.Fn(text=f"@{word}", name=word)]
        node = O.tree(word)
        if node is None or node[0] not in ("lambda", "handle"):
            raise EngineError("str2func", name)
        return [O.evaluate(node, O.child(names))]
    if name == "tic":
        return [O.Typed(np.array([[clock(state_of(names))]], dtype=np.uint64))]
    return [elapsed(values, names)]
