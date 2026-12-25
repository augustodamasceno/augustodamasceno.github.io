#!/usr/bin/env python3
"""
  Alisti Layout Reference

  Copyright (c) 2026, Augusto Damasceno.
  All rights reserved.

  SPDX-License-Identifier: BSD-2-Clause
"""

__author__ = "Augusto Damasceno"
__version__ = "0.1"
__copyright__ = "Copyright (c) 2026, Augusto Damasceno."
__license__ = "BSD-2-Clause"

# A second implementation of alisti/src/layout.js, for test_layout.py. NumPy has nothing like it, so this file is the
# reference. Sizes go through exact fractions here, and through products of whole numbers in layout.js.
# A state is { v, tree, hidden }, as in layout.js: the tree is None, a group { tabs, on, plots } or a split
# { dir, sizes, kids }.

import copy
import re
from fractions import Fraction
from math import gcd, lcm

FIXED = ["cmd", "memory", "editor", "doc"]
MAX_GROUPS = 9
MAX_DEPTH = 6
MAX_TABS = 64
SIZE_MAX = 100000
EDGES = {"left": ("row", False), "right": ("row", True), "top": ("col", False), "bottom": ("col", True)}
PLOT = re.compile(r"plot:[1-9][0-9]{0,3}")


def is_plot(key):
    return isinstance(key, str) and PLOT.fullmatch(key) is not None


def is_key(key):
    return is_plot(key) or (isinstance(key, str) and key in FIXED)


def whole(x):
    """A whole number, as Number.isInteger: True and 1.5 are not."""
    return isinstance(x, int) and not isinstance(x, bool)


def plot_n(key):
    return int(key[5:])


def rank(key):
    return len(FIXED) + plot_n(key) if is_plot(key) else FIXED.index(key)


def is_group(node):
    return "tabs" in node


def group(tabs, on, plots=False):
    out = {"tabs": list(tabs), "on": on}
    if plots:
        out["plots"] = True
    return out


def leaves(node):
    if node is None:
        return []
    if is_group(node):
        return [node]
    return [l for k in node["kids"] for l in leaves(k)]


def keys(node):
    return [k for l in leaves(node) for k in l["tabs"]]


def shares(parts):
    """Whole numbers in the ratio of the fractions, with no common factor. Past SIZE_MAX, shares of 10000."""
    den = lcm(*[p.denominator for p in parts])
    ints = [int(p * den) for p in parts]
    g = gcd(*ints)
    ints = [i // g for i in ints]
    if max(ints) <= SIZE_MAX:
        return ints
    total = sum(ints)
    return [max(1, (2 * s * 10000 + total) // (2 * total)) for s in ints]


def tidy(sizes):
    return shares([Fraction(s) for s in sizes])


def norm(node):
    if node is None:
        return None
    if is_group(node):
        tabs = node["tabs"]
        if not tabs and not node.get("plots"):
            return None
        return group(tabs, node["on"] if node["on"] in tabs else (tabs[0] if tabs else None), node.get("plots"))
    pairs = [(norm(k), s) for k, s in zip(node["kids"], node["sizes"], strict=True)]
    pairs = [(k, s) for k, s in pairs if k is not None]
    if not pairs:
        return None
    if len(pairs) == 1:
        return pairs[0][0]
    kids = [k for k, _ in pairs]
    sizes = tidy([s for _, s in pairs])
    i = 0
    while i < len(kids):
        c = kids[i]
        if is_group(c) or c["dir"] != node["dir"]:
            i += 1
            continue
        total = sum(c["sizes"])
        inner = [Fraction(sizes[i] * s, total) for s in c["sizes"]]
        sizes = shares([Fraction(s) for s in sizes[:i]] + inner + [Fraction(s) for s in sizes[i + 1:]])
        kids[i:i + 1] = c["kids"]
        i += len(c["kids"])
    return {"dir": node["dir"], "sizes": sizes, "kids": kids}


def settle(tree, hidden):
    marked = [l for l in leaves(tree) if l.get("plots")]
    for l in marked[1:]:
        del l["plots"]
    return {"v": 2, "tree": norm(tree), "hidden": hidden}


def holder(tree, key):
    for l in leaves(tree):
        if key in l["tabs"]:
            return l
    return None


def pull(l, key):
    i = l["tabs"].index(key)
    del l["tabs"][i]
    if l["on"] == key:
        l["on"] = l["tabs"][max(0, i - 1)] if l["tabs"] else None


def parent_of(tree, node):
    if tree is None or is_group(tree):
        return None
    for i, k in enumerate(tree["kids"]):
        if k is node:
            return tree, i
    for k in tree["kids"]:
        found = parent_of(k, node)
        if found:
            return found
    return None


def at_root(tree, fresh, edge):
    direction, after = EDGES[edge]
    if tree is None:
        return fresh
    if not is_group(tree) and tree["dir"] == direction:
        size = max(1, sum(tree["sizes"]) // len(tree["sizes"]))
        if after:
            tree["kids"].append(fresh)
            tree["sizes"].append(size)
        else:
            tree["kids"].insert(0, fresh)
            tree["sizes"].insert(0, size)
        return tree
    return {"dir": direction, "sizes": [1, 1], "kids": [tree, fresh] if after else [fresh, tree]}


def at_group(tree, target, fresh, edge):
    direction, after = EDGES[edge]
    up = parent_of(tree, target)
    if up and up[0]["dir"] == direction:
        parent, i = up
        # The group gives half of its room: the same sizes as doubling all and splitting its own in two.
        parent["sizes"] = [2 * s for s in parent["sizes"][:i]] + [parent["sizes"][i]] * 2 + [2 * s for s in parent["sizes"][i + 1:]]
        parent["kids"].insert(i + 1 if after else i, fresh)
        return tree
    box = {"dir": direction, "sizes": [1, 1], "kids": [target, fresh] if after else [fresh, target]}
    if not up:
        return box
    up[0]["kids"][up[1]] = box
    return tree


def slot(tabs, key):
    for i, k in enumerate(tabs):
        if rank(k) > rank(key):
            return i
    return len(tabs)


def home(tree, hidden, key):
    groups = leaves(tree)
    fresh = group([key], key, is_plot(key))

    def join(l):
        l["tabs"].insert(slot(l["tabs"], key), key)
        l["on"] = key
        return settle(tree, hidden)

    if not groups:
        return settle(fresh, hidden)
    if is_plot(key):
        l = next((g for g in groups if g.get("plots")), None) or next((g for g in groups if "memory" in g["tabs"]), None) or groups[-1]
        l["plots"] = True
        return join(l)
    full = len(groups) >= MAX_GROUPS
    if key == "cmd":
        return join(groups[0]) if full else settle(at_root(tree, fresh, "left"), hidden)
    l = next((g for g in groups if any(k != "cmd" and k in FIXED for k in g["tabs"])), None) or next((g for g in groups if g.get("plots")), None)
    if l:
        return join(l)
    return join(groups[-1]) if full else settle(at_root(tree, fresh, "right"), hidden)


def place(state, key, where):
    if not is_key(key) or not isinstance(where, dict):
        return state
    tree = copy.deepcopy(state["tree"])
    groups = leaves(tree)
    target = None
    if "group" in where:
        g = where["group"]
        if not whole(g) or not 0 <= g < len(groups):
            return state
        target = groups[g]
    source = holder(tree, key)
    hidden = [h for h in state["hidden"] if h["key"] != key]
    if "edge" not in where:
        if target is None:
            return state
        at = max(0, min(len(target["tabs"]), where["at"])) if whole(where.get("at")) else len(target["tabs"])
        if source is target:
            i = target["tabs"].index(key)
            del target["tabs"][i]
            if i < at:
                at -= 1
        elif source:
            pull(source, key)
        target["tabs"].insert(at, key)
        target["on"] = key
        return settle(tree, hidden)
    if not isinstance(where["edge"], str) or where["edge"] not in EDGES:
        return state
    if source is not None and source is target and len(source["tabs"]) == 1:
        return state
    if source:
        pull(source, key)
    fresh = group([key], key)
    out = settle(at_group(tree, target, fresh, where["edge"]) if target is not None else at_root(tree, fresh, where["edge"]), hidden)
    return state if len(leaves(out["tree"])) > MAX_GROUPS else out


def hide(state, key):
    tree = copy.deepcopy(state["tree"])
    source = holder(tree, key)
    if not source:
        return state
    at = source["tabs"].index(key)
    pull(source, key)
    return settle(tree, [h for h in state["hidden"] if h["key"] != key] + [{"key": key, "mates": list(source["tabs"]), "at": at}])


def show(state, key):
    if not is_key(key):
        return state
    tree = copy.deepcopy(state["tree"])
    now = holder(tree, key)
    if now:
        now["on"] = key
        return settle(tree, state["hidden"])
    was = next((h for h in state["hidden"] if h["key"] == key), None)
    hidden = [h for h in state["hidden"] if h["key"] != key]
    for mate in was["mates"] if was else []:
        l = holder(tree, mate)
        if l:
            l["tabs"].insert(min(was["at"], len(l["tabs"])), key)
            l["on"] = key
            return settle(tree, hidden)
    return home(tree, hidden, key)


def drop(state, key):
    tree = copy.deepcopy(state["tree"])
    source = holder(tree, key)
    if source:
        pull(source, key)
    return settle(tree, [h for h in state["hidden"] if h["key"] != key])


def swap(state):
    tree = copy.deepcopy(state["tree"])
    if tree is None or is_group(tree):
        return state
    tree["kids"].reverse()
    tree["sizes"].reverse()
    return settle(tree, state["hidden"])


def resize(state, path, sizes):
    tree = copy.deepcopy(state["tree"])
    node = tree
    for i in path:
        if node is None or is_group(node) or not whole(i) or not 0 <= i < len(node["kids"]):
            return state
        node = node["kids"][i]
    if node is None or is_group(node) or not isinstance(sizes, list) or len(sizes) != len(node["kids"]):
        return state
    if not all(whole(s) and 1 <= s <= SIZE_MAX for s in sizes):
        return state
    node["sizes"] = list(sizes)
    return settle(tree, state["hidden"])


def preset(name, plots):
    seen = []
    for p in plots:
        if is_plot(p) and p not in seen:
            seen.append(p)
    seen.sort(key=plot_n)

    def side(tabs):
        return group(tabs + seen, seen[-1] if seen else tabs[0], True)

    def one(key):
        return group([key], key)

    if name == "editor":
        left = {"dir": "col", "sizes": [13, 7], "kids": [one("editor"), one("cmd")]}
        return settle({"dir": "row", "sizes": [1, 1], "kids": [left, side(["memory", "doc"])]}, [])
    if name == "plots":
        return settle(group(seen, seen[-1] if seen else None, True), [{"key": k, "mates": [], "at": 0} for k in FIXED])
    if name == "three":
        return settle({"dir": "row", "sizes": [1, 1, 1], "kids": [group(["editor", "doc"], "editor"), one("cmd"), side(["memory"])]}, [])
    return settle({"dir": "row", "sizes": [11, 9], "kids": [one("cmd"), side(["memory", "editor", "doc"])]}, [])


def only_plots(node):
    """Every group under the node is for plots alone."""
    return all(all(is_plot(k) for k in g["tabs"]) and (g["tabs"] or g.get("plots") is True) for g in leaves(node))


def tile(state, mode):
    if mode not in ("row", "col", "grid", "tabs"):
        return state
    tree = copy.deepcopy(state["tree"])
    groups = leaves(tree)
    plots = sorted((k for g in groups for k in g["tabs"] if is_plot(k)), key=plot_n)
    if not plots:
        return state
    first = next(g for g in groups if plots[0] in g["tabs"])
    front = first["on"] if first["on"] in plots else plots[-1]
    # The room of the plots: None when the first plot shares its group, else (parent, from, to), parent None for
    # the whole tree.
    room = None
    if only_plots(first):
        node, up = first, parent_of(tree, first)
        while up and only_plots(up[0]):
            node, up = up[0], parent_of(tree, up[0])
        room = (None, 0, 0)
        if up:
            kids, lo, hi = up[0]["kids"], up[1], up[1]
            while lo > 0 and only_plots(kids[lo - 1]):
                lo -= 1
            while hi < len(kids) - 1 and only_plots(kids[hi + 1]):
                hi += 1
            room = (up[0], lo, hi)
    for g in groups:
        g["tabs"] = [k for k in g["tabs"] if not is_plot(k)]
        g.pop("plots", None)
    if mode == "tabs":
        if room is None:
            first["tabs"] += plots
            first["on"] = front
            first["plots"] = True
            return settle(tree, state["hidden"])
        box = group(plots, front, True)
    else:
        free = MAX_GROUPS - sum(1 for g in groups if g["tabs"])
        if free < 1:
            return state
        count = min(len(plots), free)
        tiles = [group([k], k) for k in plots[:count]]
        tiles[-1]["tabs"] += plots[count:]
        tiles[-1]["plots"] = True

        def line(direction, kids):
            return kids[0] if len(kids) == 1 else {"dir": direction, "sizes": [1] * len(kids), "kids": kids}

        if mode == "grid":
            cols = next(c for c in range(1, count + 1) if c * c >= count)
            box = line("col", [line("row", tiles[i:i + cols]) for i in range(0, count, cols)])
        else:
            box = line(mode, tiles)
    if room is None:
        fresh = {"dir": "col", "sizes": [1, 2], "kids": [first, box]}
        up = parent_of(tree, first)
        if up:
            up[0]["kids"][up[1]] = fresh
        return settle(tree if up else fresh, state["hidden"])
    parent, lo, hi = room
    if parent is None:
        return settle(box, state["hidden"])
    size = sum(parent["sizes"][lo:hi + 1])
    parent["kids"][lo:hi + 1] = [box]
    parent["sizes"][lo:hi + 1] = [size]
    return settle(tree, state["hidden"])


def clean(raw, known):
    ok = []
    for k in known:
        if is_key(k) and k not in ok:
            ok.append(k)
    seen = set()

    def walk(n, depth):
        if not isinstance(n, dict) or depth > MAX_DEPTH:
            return None
        if isinstance(n.get("tabs"), list):
            tabs = []
            for k in n["tabs"][:MAX_TABS]:
                if isinstance(k, str) and k in ok and k not in seen:
                    seen.add(k)
                    tabs.append(k)
            return group(tabs, n["on"] if isinstance(n.get("on"), str) else None, n.get("plots") is True)
        if n.get("dir") not in ("row", "col") or not isinstance(n.get("kids"), list):
            return None
        kids, sizes = [], []
        given = n.get("sizes")
        for i, k in enumerate(n["kids"][:MAX_TABS]):
            c = walk(k, depth + 1)
            if c is None:
                continue
            s = given[i] if isinstance(given, list) and i < len(given) else (None if isinstance(given, list) else 1)
            kids.append(c)
            sizes.append(s if whole(s) and 1 <= s <= SIZE_MAX else 1)
        return {"dir": n["dir"], "sizes": sizes, "kids": kids} if kids else None

    obj = raw if isinstance(raw, dict) else {}
    tree = walk(obj.get("tree"), 0)
    hidden = []
    for h in obj["hidden"][:MAX_TABS] if isinstance(obj.get("hidden"), list) else []:
        if not isinstance(h, dict) or not isinstance(h.get("key"), str) or h["key"] not in ok or h["key"] in seen:
            continue
        seen.add(h["key"])
        mates = [m for m in (h["mates"][:MAX_TABS] if isinstance(h.get("mates"), list) else []) if is_key(m)]
        at = h.get("at")
        hidden.append({"key": h["key"], "mates": mates, "at": at if whole(at) and 0 <= at <= MAX_TABS else 0})
    plots = [k for k in ok if is_plot(k)]
    state = settle(tree, hidden)
    if len(leaves(state["tree"])) > MAX_GROUPS:
        state = preset("default", plots)
        seen = set(keys(state["tree"]))
    rest = [k for k in FIXED if k in ok] + sorted(plots, key=plot_n)
    for k in rest:
        if k not in seen:
            state = show(state, k)
    return state


def run(op, state):
    """One step of a run of the battery: [name, arguments...]."""
    name, args = op[0], op[1:]
    if name == "preset":
        return preset(*args)
    if name == "clean":
        return clean(state, *args)
    return {"place": place, "hide": hide, "show": show, "drop": drop, "swap": swap, "resize": resize, "tile": tile}[name](state, *args)
