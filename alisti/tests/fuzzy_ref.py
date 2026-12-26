#!/usr/bin/env python3
"""
  Alisti Fuzzy Reference

  Copyright (c) 2026, Augusto Damasceno.
  All rights reserved.

  SPDX-License-Identifier: BSD-2-Clause
"""

__author__ = "Augusto Damasceno"
__version__ = "0.1"
__copyright__ = "Copyright (c) 2026, Augusto Damasceno."
__license__ = "BSD-2-Clause"

# The reference of alisti/src/fuzzy.js, on NumPy arrays: the formulas of the documentation of MATLAB's Fuzzy Logic
# Toolbox on whole vectors of points, where fuzzy.js goes point by point. A system is a dict here.

import re
from functools import reduce

import numpy as np

import oracle as o
from common import Struct, objects

F64 = np.float64
POINTS, GRID = 101, 15


def _bell(x, s, c):
    return np.exp(-((x - c) * (x - c)) / (2 * (s * s)))


def _sig(x, a, c):
    return 1 / (1 + np.exp(-a * (x - c)))


def _smf(x, a, b):
    if a == b:
        return np.where(x >= a, 1.0, 0.0)
    t, u = (x - a) / (b - a), (x - b) / (b - a)
    return np.select([x <= a, x >= b, x <= (a + b) / 2, x > (a + b) / 2], [0.0, 1.0, 2 * (t * t), 1 - 2 * (u * u)], 0.0)


def _zmf(x, a, b):
    if a == b:
        return np.where(x <= a, 1.0, 0.0)
    t, u = (x - a) / (b - a), (x - b) / (b - a)
    return np.select([x <= a, x >= b, x <= (a + b) / 2, x > (a + b) / 2], [1.0, 0.0, 1 - 2 * (t * t), 2 * (u * u)], 0.0)


def _trimf(x, a, b, c):
    return np.select([x == b, (a < x) & (x < b), (b < x) & (x < c)], [1.0, (x - a) / (b - a), (c - x) / (c - b)], 0.0)


def _trapmf(x, a, b, c, d):
    up = np.select([x >= b, x > a], [1.0, (x - a) / (b - a)], 0.0)
    return np.minimum(up, np.select([x <= c, x < d], [1.0, (d - x) / (d - c)], 0.0))


# type: (number of parameters, whether they make sense, the function).
MF = {
    "trimf": (3, lambda p: p[0] <= p[1] <= p[2], _trimf),
    "trapmf": (4, lambda p: p[0] <= p[1] and p[2] <= p[3], _trapmf),
    "gaussmf": (2, lambda p: p[0] != 0, _bell),
    "gauss2mf": (4, lambda p: p[0] != 0 != p[2], lambda x, s, c, t, d: np.where(x >= c, 1.0, _bell(x, s, c)) * np.where(x <= d, 1.0, _bell(x, t, d))),
    "gbellmf": (3, lambda p: p[0] != 0, lambda x, a, b, c: 1 / (1 + o.numeric_ref.powers(np.abs((x - c) / a), 2 * b))),
    "sigmf": (2, lambda p: True, _sig),
    "dsigmf": (4, lambda p: True, lambda x, a, c, b, d: np.abs(_sig(x, a, c) - _sig(x, b, d))),
    "psigmf": (4, lambda p: True, lambda x, a, c, b, d: _sig(x, a, c) * _sig(x, b, d)),
    "smf": (2, lambda p: p[0] <= p[1], _smf),
    "zmf": (2, lambda p: p[0] <= p[1], _zmf),
    "pimf": (4, lambda p: p[0] <= p[1] and p[2] <= p[3], lambda x, a, b, c, d: _smf(x, a, b) * _zmf(x, c, d)),
}
DEFUZZ = ["centroid", "bisector", "mom", "som", "lom"]
OPTIONS = {"AndMethod": ["min", "prod"], "OrMethod": ["max", "probor"], "ImplicationMethod": ["min", "prod"],
           "AggregationMethod": ["max", "probor", "sum"], "DefuzzificationMethod": DEFUZZ}
SUGENO = {**OPTIONS, "ImplicationMethod": ["prod"], "AggregationMethod": ["sum"], "DefuzzificationMethod": ["wtaver", "wtsum"]}
COMBINE = {"min": np.minimum, "max": np.maximum, "prod": np.multiply, "sum": np.add, "probor": lambda a, b: a + b - a * b}


def total(v):
    return float(np.sum(np.asarray(v, dtype=F64))) + 0.0


def degree(kind, x, p):
    with np.errstate(all="ignore"):
        return MF[kind][2](np.asarray(x, dtype=F64), *[F64(q) for q in p])


def suits(kind, p):
    return kind in MF and len(p) == MF[kind][0] and bool(np.all(np.isfinite(p))) and MF[kind][1](p)


def middle(r):
    return (r[0] + r[1]) / 2


def defuzz(x, y, method):
    """The value of the set, or None when every degree is 0."""
    x, y = np.asarray(x, dtype=F64), np.asarray(y, dtype=F64)
    area = total(y)
    if not area > 0:
        return None
    if method == "centroid":
        return total(y * x) / area
    if method == "bisector":
        past = np.flatnonzero(np.cumsum(y) >= area / 2)
        return float(x[past[0] if past.size else -1])
    peak = x[y == y.max()]
    return total(peak) / peak.size if method == "mom" else float(peak.min() if method == "som" else peak.max())


# ---- A system from its struct and back.

class Call:
    """One call: name, and fail(code) with its name."""

    def __init__(self, name):
        self.name = name

    def fail(self, code):
        return o.EngineError(code, self.name)

    def numbers(self, v):
        o.refuse(self.name, v)
        for test, code in ((o.is_str, "strop"), (o.is_char, "text"), (o.is_complex, "complex")):
            if test(v):
                raise self.fail(code)
        return np.array(o.as2d(v), dtype=F64)

    def text(self, v):
        w = o.word_of(v)
        if w is None:
            raise self.fail("onetext")
        return w

    def options(self, args, names):
        if len(args) % 2:
            raise self.fail("fuzzyopt")
        out = {}
        for key, v in zip(args[::2], args[1::2]):
            match = [n for n in names if n.lower() == (o.word_of(key) or "").lower()]
            if not match or match[0] in out:
                raise self.fail("fuzzyopt")
            out[match[0]] = v
        return out

    def fresh(self, v, taken, stem):
        if v is None:
            k = len(taken) + 1
            while f"{stem}{k}" in taken:
                k += 1
            return f"{stem}{k}"
        name = self.text(v)
        if not re.fullmatch(r"\w+", name, re.ASCII):
            raise self.fail("fuzzyword")
        if name in taken:
            raise self.fail("fuzzytwice")
        return name


def sugeno(fis):
    return fis["DefuzzificationMethod"] in ("wtaver", "wtsum")


def mf_ok(fis, kind, p, output):
    if output and sugeno(fis):
        need = {"constant": 1, "linear": len(fis["Inputs"]) + 1}.get(kind)
        return need == len(p) and bool(np.all(np.isfinite(p)))
    return suits(kind, p)


def rule_ok(fis, r):
    for side, index in (("Inputs", r["a"]), ("Outputs", r["c"])):
        if not any(index) or any(k != int(k) or abs(k) > len(v["mfs"]) for k, v in zip(index, fis[side])):
            return False
    return not (sugeno(fis) and min(r["c"]) < 0) and 0 <= r["w"] <= 1 and r["by"] in (1, 2)


def read(call, v):
    """The struct as a dict: the methods, Inputs and Outputs as lists of {name, range, mfs}, Rules as {a, c, w, by}."""
    bad = call.fail("fisarg")

    def records(s, names):
        if o.is_none(s) or (o.is_mat(s) and not o.is_char(s) and s.size == 0):
            return []
        if not o.is_struct(s) or not set(names) <= set(s.fields):
            raise bad
        return [[rec[n] for n in names] for rec in o._items_f(s)]

    def word(x):
        w = o.word_of(x)
        if w is None:
            raise bad
        return w

    def real(x, count=None):
        if o.is_fn(x) or o.is_box(x) or o.is_str(x) or o.is_char(x) or o.is_complex(x):
            raise bad
        d = [float(t) for t in o.as2d(x).reshape(-1)]
        if not np.all(np.isfinite(d)) or (count is not None and len(d) != count):
            raise bad
        return d
    if not o.is_struct(v) or v.v.size != 1:
        raise bad
    keys = ["Name", *OPTIONS]
    row = records(v, [*keys, "Inputs", "Outputs", "Rules"])[0]
    fis = {k: word(x) for k, x in zip(keys, row)}
    allowed = SUGENO if sugeno(fis) else OPTIONS
    if any(fis[k] not in allowed[k] for k in OPTIONS):
        raise bad
    for side, s in zip(("Inputs", "Outputs"), row[len(keys):]):
        fis[side] = []
        for name, r, mfs in records(s, ["Name", "Range", "MembershipFunctions"]):
            r = real(r, 2)
            if not r[0] < r[1]:
                raise bad
            mfs = [{"name": word(n), "type": word(t), "p": real(p)} for n, t, p in records(mfs, ["Name", "Type", "Parameters"])]
            fis[side].append({"name": word(name), "range": r, "mfs": mfs})
    for side in ("Inputs", "Outputs"):
        if not all(mf_ok(fis, m["type"], m["p"], side == "Outputs") for x in fis[side] for m in x["mfs"]):
            raise bad
    fis["Rules"] = [{"a": real(a, len(fis["Inputs"])), "c": real(c, len(fis["Outputs"])), "w": real(w, 1)[0], "by": real(by, 1)[0]}
                    for a, c, w, by in records(row[-1], ["Antecedent", "Consequent", "Weight", "Connection"])]
    if not all(rule_ok(fis, r) for r in fis["Rules"]):
        raise bad
    return fis


def rule_text(fis, r, form):
    words = {"symbolic": ("==", "~=", "=", "~=", " & ", " | ", "{} => {}"), "parens": ("==", "~=", "=", "~=", " & ", " | ", "{} => {}"),
             "verbose": (" is ", " is not ", " is ", " is not ", " and ", " or ", "If {} then {}")}[form]

    def side(index, vars_, yes, no):
        out = [v["name"] + (yes if k > 0 else no) + v["mfs"][abs(int(k)) - 1]["name"] for k, v in zip(index, vars_) if k]
        return out if form == "symbolic" else [f"({t})" for t in out]
    a = words[3 + int(r["by"])].join(side(r["a"], fis["Inputs"], *words[:2]))
    return words[6].format(a, ", ".join(side(r["c"], fis["Outputs"], *words[2:4]))) + f" ({o.printf.num2str(r['w'])})"


def build(fis):
    one = lambda s: o.strings(1, 1, [s])  # noqa: E731
    row = lambda v: o.tidy(np.array([v], dtype=F64)) if len(v) else np.zeros((0, 0))  # noqa: E731

    def records(fields, rows):
        size = (1, len(rows)) if rows else (0, 0)
        return Struct(fields, objects(*size, [dict(zip(fields, r)) for r in rows]))
    sides = [records(["Name", "Range", "MembershipFunctions"], [
        [one(v["name"]), row(v["range"]), records(["Name", "Type", "Parameters"], [[one(m["name"]), one(m["type"]), row(m["p"])] for m in v["mfs"]])]
        for v in fis[side]]) for side in ("Inputs", "Outputs")]
    rules = records(["Description", "Antecedent", "Consequent", "Weight", "Connection"],
                    [[one(rule_text(fis, r, "symbolic")), row(r["a"]), row(r["c"]), F64(r["w"]), F64(r["by"])] for r in fis["Rules"]])
    fields = ["Name", *OPTIONS, "DisableStructuralChecks", "Inputs", "Outputs", "Rules"]
    return Struct(fields, objects(1, 1, [dict(zip(fields, [*[one(fis[k]) for k in ("Name", *OPTIONS)], np.array([[False]]), *sides, rules]))]))


# ---- Rules from text: a list of words and signs, read from left to right.

def parse_rule(call, fis, text):
    bad = call.fail("ruletext")
    words = re.findall(r"=>|==|~=|=|&|\||,|\(|\)|[A-Za-z0-9_.]+|\S", text)
    weight = 1.0
    if len(words) > 2 and words[-3] == "(" and words[-1] == ")" and re.fullmatch(r"\d+\.?\d*|\.\d+", words[-2], re.ASCII):
        weight, words = float(words[-2]), words[:-3]
    if "=>" in words:
        cut = words.index("=>")
        before, after = words[:cut], words[cut + 1:]
        yes, no, end = ["=="], ["~="], ["="]
        ands, ors = "&", "|"
    else:
        low = [w.lower() for w in words]
        if not low or low[0] != "if" or "then" not in low:
            raise bad
        cut = len(low) - 1 - low[::-1].index("then")
        before, after = words[1:cut], words[cut + 1:]
        yes, no, end = ["is"], ["is", "not"], ["is"]
        ands, ors = "and", "or"
    joins = {w.lower() for w in before} & {ands, ors}
    if len(joins) > 1:
        raise bad

    def split(seq, seps):
        out = [[]]
        for w in seq:
            if w.lower() in seps:
                out.append([])
            else:
                out[-1].append(w)
        return out

    def side(clauses, vars_, yes):
        index = [0] * len(vars_)
        for c in clauses:
            if c[:1] == ["("] and c[-1:] == [")"]:
                c = c[1:-1]
            low = [w.lower() for w in c]
            sign = 1 if low[1:-1] == yes else -1 if low[1:-1] == no else 0
            if not sign or not all(re.fullmatch(r"\w+", w, re.ASCII) for w in (c[0], c[-1])):
                raise bad
            j = next((j for j, v in enumerate(vars_) if v["name"] == c[0]), None)
            if j is None:
                raise call.fail("fuzzyname")
            k = next((k for k, m in enumerate(vars_[j]["mfs"]) if m["name"] == c[-1]), None)
            if k is None:
                raise call.fail("fuzzyname")
            if index[j]:
                raise bad
            index[j] = sign * (k + 1)
        return index
    r = {"a": side(split(before, {ands, ors}), fis["Inputs"], yes), "c": side(split(after, {","}), fis["Outputs"], end), "w": weight,
         "by": 2 if ors in joins else 1}
    if not rule_ok(fis, r):
        raise bad
    return r


# ---- Inference.

def infer(fis, x):
    """(out, fuzzified inputs, sets of the rules, aggregated sets, firing) for one row of inputs."""
    rules, outs = fis["Rules"], fis["Outputs"]
    level = lambda m, v, k: 1 - degree(m["type"], v, m["p"]) if k < 0 else degree(m["type"], v, m["p"])  # noqa: E731
    pick = lambda v, k: v["mfs"][abs(int(k)) - 1]  # noqa: E731
    mu = [[float(level(pick(v, k), t, k)) if k else (1.0 if r["by"] == 1 else 0.0) for k, v, t in zip(r["a"], fis["Inputs"], x)] for r in rules]
    fire = [float(r["w"] * reduce(COMBINE[fis["AndMethod" if r["by"] == 1 else "OrMethod"]], [d for d, k in zip(row, r["a"]) if k]))
            for r, row in zip(rules, mu)]
    if sugeno(fis):
        terms = lambda m: m["p"] if m["type"] == "constant" else [*[a * b for a, b in zip(m["p"], x)], m["p"][-1]]  # noqa: E731
        sets = np.array([[f * reduce(lambda a, b: a + b, terms(pick(v, k))) if k else 0.0 for k, v in zip(r["c"], outs)] for r, f in zip(rules, fire)],
                        dtype=F64).reshape(len(rules), len(outs))
        agg = [total(sets[:, q]) for q in range(len(outs))]
        out = []
        for q, v in enumerate(outs):
            w = total([f if r["c"][q] else 0.0 for r, f in zip(rules, fire)])
            out.append(middle(v["range"]) if not w > 0 else agg[q] if fis["DefuzzificationMethod"] == "wtsum" else agg[q] / w)
        return out, mu, sets, agg, fire
    sets, agg, out = [], [], []
    for q, v in enumerate(outs):
        points = np.linspace(*v["range"], POINTS)
        mine = [COMBINE[fis["ImplicationMethod"]](F64(f), level(pick(v, r["c"][q]), points, r["c"][q])) if r["c"][q] else np.zeros(POINTS)
                for r, f in zip(rules, fire)]
        sets += mine
        agg.append(reduce(COMBINE[fis["AggregationMethod"]], mine) if mine else np.zeros(POINTS))
        y = defuzz(points, agg[-1], fis["DefuzzificationMethod"])
        out.append(middle(v["range"]) if y is None else y)
    down = lambda cols: np.array(cols, dtype=F64).reshape(len(cols), POINTS).T.copy()  # noqa: E731
    return out, mu, down(sets), down(agg), fire


def curves(call, args):
    fis = read(call, args[0])
    side = call.text(args[1])
    if side not in ("input", "output"):
        raise call.fail("fuzzyopt")
    vars_ = fis["Inputs" if side == "input" else "Outputs"]
    k = call.numbers(args[2])
    if k.size != 1 or k[0, 0] not in range(1, len(vars_) + 1):
        raise call.fail("fuzzyindex")
    if side == "output" and sugeno(fis):
        raise call.fail("sugenomf")
    n = 181
    if len(args) > 3:
        n = call.numbers(args[3])
        if n.size != 1 or n[0, 0] not in range(2, 10001):
            raise call.fail("fuzzyindex")
        n = int(n[0, 0])
    v = vars_[int(k[0, 0]) - 1]
    if not v["mfs"]:
        raise call.fail("fisempty")
    x = np.linspace(*v["range"], n)
    return x, [degree(m["type"], x, m["p"]) for m in v["mfs"]], v


def surface(call, args):
    fis = read(call, args[0])
    if not fis["Inputs"] or not fis["Outputs"]:
        raise call.fail("fisempty")
    ins = fis["Inputs"]
    x = np.linspace(*ins[0]["range"], GRID)
    y = np.linspace(*ins[1]["range"], GRID) if len(ins) > 1 else np.zeros(1)
    rest = [middle(v["range"]) for v in ins[2:]]
    z = np.array([[infer(fis, [float(p), float(q), *rest][:max(len(ins), 1)])[0][0] for p in x] for q in y], dtype=F64)
    return x, y, z, fis


def draw(name, args):
    call = Call(name)
    spec = o.line_spec("")
    if name == "plotmf":
        x, ys, v = curves(call, args)
        if len(ys) > 9:
            raise call.fail("lines9")
        return "draw", {"kind": "plot", "series": [{"x": x, "y": y, "spec": spec} for y in ys],
                        "figure": {"xlabel": v["name"], "ylabel": "Degree of membership", "legend": [m["name"] for m in v["mfs"]]}}
    x, y, z, fis = surface(call, args)
    ins, out = [v["name"] for v in fis["Inputs"]], fis["Outputs"][0]["name"]
    if len(ins) == 1:
        return "draw", {"kind": "plot", "series": [{"x": x, "y": z[0], "spec": spec}], "figure": {"xlabel": ins[0], "ylabel": out}}
    X, Y = np.meshgrid(x, y)
    return "draw", {"kind": "surf", "series": [{"x": X.reshape(-1), "y": Y.reshape(-1), "z": z.reshape(-1), "rows": GRID, "cols": GRID}],
                    "figure": {"xlabel": ins[0], "ylabel": ins[1], "zlabel": out}}


def run(name, args, n):
    call = Call(name)
    fail = call.fail
    if name in MF:
        x, p = call.numbers(args[0]), call.numbers(args[1]).reshape(-1)
        if not suits(name, p):
            raise fail("mfparams")
        return [o.tidy(degree(name, x, p))]
    if name == "probor":
        x = call.numbers(args[0])
        return [o.tidy(reduce(COMBINE["probor"], x)[None, :] if x.shape[0] > 1 else x)]
    if name == "defuzz":
        x, y = call.numbers(args[0]), call.numbers(args[1])
        method = call.text(args[2])
        if method not in DEFUZZ:
            raise fail("defuzztype")
        if not (o.is_vector(args[0]) and o.is_vector(args[1])) or x.size != y.size:
            raise fail("samesize")
        if not (np.all(np.isfinite(x)) and np.all(np.isfinite(y))):
            raise fail("finite")
        out = defuzz(x.reshape(-1), y.reshape(-1), method)
        if out is None:
            raise fail("zeroarea")
        return [F64(out)]
    if name in ("mamfis", "sugfis"):
        allowed, fis = (OPTIONS, ["min", "max", "min", "max", "centroid"]) if name == "mamfis" else (SUGENO, ["prod", "probor", "prod", "sum", "wtaver"])
        fis = {"Name": "fis", **dict(zip(OPTIONS, fis)), "Inputs": [], "Outputs": [], "Rules": []}
        opts = call.options(args, ["Name", *OPTIONS])
        for k in OPTIONS:
            if k in opts:
                fis[k] = call.text(opts[k])
                if fis[k] not in allowed[k]:
                    raise fail("fuzzyopt")
        if "Name" in opts:
            fis["Name"] = call.text(opts["Name"])
        return [build(fis)]
    if name == "plotmf":
        x, ys, _ = curves(call, args)
        return [o.tidy(np.tile(x[:, None], (1, len(ys)))), o.tidy(np.array(ys).T.copy())]
    if name == "gensurf":
        x, y, z, fis = surface(call, args)
        if len(fis["Inputs"]) == 1:
            return [x[None, :], z, np.zeros((0, 0))]
        return [*np.meshgrid(x, y), z]
    fis, rest = read(call, args[0]), args[1:]
    if name in ("addInput", "addOutput"):
        out = name == "addOutput"
        r = [0.0, 1.0]
        if len(rest) % 2:
            r = [float(t) for t in call.numbers(rest[0]).reshape(-1)]
            if len(r) != 2 or not np.all(np.isfinite(r)) or not r[0] < r[1]:
                raise fail("fuzzyrange")
            rest = rest[1:]
        opts = call.options(rest, ["Name"])
        vars_ = fis["Outputs" if out else "Inputs"]
        vars_.append({"name": call.fresh(opts.get("Name"), [v["name"] for v in vars_], "output" if out else "input"), "range": r, "mfs": []})
        for q in fis["Rules"]:
            q["c" if out else "a"].append(0)
        if not out and sugeno(fis):
            for m in (m for v in fis["Outputs"] for m in v["mfs"] if m["type"] == "linear"):
                m["p"].insert(len(m["p"]) - 1, 0.0)
        return [build(fis)]
    if name == "addMF":
        where, rest = call.text(rest[0]), rest[1:]
        kind, p = "trimf", [0.0, 0.5, 1.0]
        if rest and call.text(rest[0]).lower() not in ("name", "variabletype"):
            if len(rest) < 2:
                raise fail("mfparams")
            kind, p, rest = call.text(rest[0]), [float(t) for t in call.numbers(rest[1]).reshape(-1)], rest[2:]
        opts = call.options(rest, ["Name", "VariableType"])
        only = call.text(opts["VariableType"]) if "VariableType" in opts else None
        if only not in (None, "input", "output"):
            raise fail("fuzzyopt")
        found = [(side, v) for side in ("Inputs", "Outputs") for v in fis[side] if v["name"] == where and (only is None or side.lower() == only + "s")]
        if not found:
            raise fail("fuzzyname")
        if len(found) > 1:
            raise fail("fuzzytwice")
        side, v = found[0]
        if kind not in (("constant", "linear") if side == "Outputs" and sugeno(fis) else MF):
            raise fail("mftype")
        if not mf_ok(fis, kind, p, side == "Outputs"):
            raise fail("mfparams")
        v["mfs"].append({"name": call.fresh(opts.get("Name"), [m["name"] for m in v["mfs"]], "mf"), "type": kind, "p": p})
        return [build(fis)]
    if name == "addRule":
        v = rest[0]
        if o.is_char(v) or o.is_str(v) or o.is_cell(v):
            items = [o.word_of(v)] if o.is_char(v) else list(v.reshape(-1, order="F")) if o.is_str(v) else [o.word_of(t) for t in o._items_f(v)]
            if None in items:
                raise fail("onetext")
            for s in items:
                fis["Rules"].append(parse_rule(call, fis, s))
            return [build(fis)]
        m, ni, no = call.numbers(v), len(fis["Inputs"]), len(fis["Outputs"])
        if m.shape[1] != ni + no + 2:
            raise fail("rulematrix")
        for row in m.tolist():
            r = {"a": row[:ni], "c": row[ni:ni + no], "w": row[-2], "by": row[-1]}
            if not np.all(np.isfinite(row)) or not rule_ok(fis, r):
                raise fail("rulematrix")
            fis["Rules"].append(r)
        return [build(fis)]
    if name == "showrule":
        opts = call.options(rest, ["Format"])
        form = call.text(opts["Format"]) if opts else "verbose"
        if form not in ("verbose", "symbolic"):
            raise fail("fuzzyopt")
        lines = [f"{i}. {rule_text(fis, r, 'parens' if form == 'symbolic' else form)}" for i, r in enumerate(fis["Rules"], 1)]
        width = max(map(len, lines), default=0)
        return [o.text_rows([s.ljust(width) for s in lines], width)]
    if not fis["Inputs"] or not fis["Outputs"]:  # evalfis
        raise fail("fisempty")
    x = call.numbers(rest[0])
    if x.shape[1] != len(fis["Inputs"]) or not x.shape[0]:
        raise fail("fuzzyinput")
    if not np.all(np.isfinite(x)):
        raise fail("finite")
    rows = [infer(fis, row) for row in x.tolist()]
    out = o.tidy(np.array([r[0] for r in rows], dtype=F64))
    _, mu, sets, agg, fire = rows[-1]
    nr = len(fis["Rules"])
    agg = np.array([agg], dtype=F64) if sugeno(fis) else agg
    return [out, o.tidy(np.array(mu, dtype=F64).reshape(nr, x.shape[1])), o.tidy(sets), o.tidy(agg), o.tidy(np.array(fire, dtype=F64).reshape(nr, 1))]
