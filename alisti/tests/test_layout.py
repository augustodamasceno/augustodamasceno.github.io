#!/usr/bin/env python3
"""
  Alisti Layout Tests

  Copyright (c) 2026, Augusto Damasceno.
  All rights reserved.

  SPDX-License-Identifier: BSD-2-Clause
"""

__author__ = "Augusto Damasceno"
__version__ = "0.1"
__copyright__ = "Copyright (c) 2026, Augusto Damasceno."
__license__ = "BSD-2-Clause"

# Checks alisti/src/layout.js, the layout of the page as data, from layout.json.
#
# 1. tidy, preset and clean give what the reference gives (layout_ref.py), value by value.
# 2. Every step of every run gives the state the reference gives.
# 3. Every state that came out holds the rules of a layout: a key is in one place only, no group is empty but the one
#    for plots, no split has one kid or a kid split of its own direction, and the sizes are whole numbers.
# 4. No step loses a panel it was not asked to drop, and a state goes through clean as it is.
# 5. tile leaves each plot in a group of its own, up to the limit of groups, and 'tabs' brings them back to one group.

import unittest

import layout_ref as ref
from common import load, report

CASES = load("layout")


def broken(state):
    """Why a state is not a layout, or None."""
    if set(state) != {"v", "tree", "hidden"} or state["v"] != 2:
        return "fields"
    groups = ref.leaves(state["tree"])
    everywhere = ref.keys(state["tree"]) + [h["key"] for h in state["hidden"]]
    if len(everywhere) != len(set(everywhere)):
        return "a key twice"
    if not all(ref.is_key(k) for k in everywhere):
        return "a key that is not one"
    if len(groups) > ref.MAX_GROUPS:
        return "too many groups"
    if sum(1 for g in groups if g.get("plots")) > 1:
        return "two groups for plots"
    for g in groups:
        if not g["tabs"] and not g.get("plots"):
            return "an empty group"
        if (g["on"] not in g["tabs"]) if g["tabs"] else g["on"] is not None:
            return "the tab in front"

    def walk(node):
        if node is None or ref.is_group(node):
            return None
        if len(node["kids"]) < 2 or len(node["kids"]) != len(node["sizes"]):
            return "a split with one kid"
        if not all(ref.whole(s) and 1 <= s <= ref.SIZE_MAX for s in node["sizes"]):
            return "a size"
        for k in node["kids"]:
            if not ref.is_group(k) and k["dir"] == node["dir"]:
                return "a split inside one of its direction"
            why = walk(k)
            if why:
                return why
        return None

    return walk(state["tree"])


def places(state):
    return set(ref.keys(state["tree"])), {h["key"] for h in state["hidden"]}


class Layout(unittest.TestCase):
    def test_values(self):
        for fn, want in (("tidy", lambda c: ref.tidy(c["in"])), ("preset", lambda c: ref.preset(*c["in"])),
                         ("clean", lambda c: ref.clean(c["in"]["raw"], c["in"]["known"])),
                         ("tile", lambda c: ref.tile(c["in"]["start"], c["in"]["mode"]))):
            rows, bad = [c for c in CASES if c["fn"] == fn], []
            for c in rows:
                if c["out"] != want(c):
                    bad.append(f"{c['in']}: {c['out']} != {want(c)}")
                elif fn != "tidy" and broken(c["out"]):
                    bad.append(f"{c['in']}: {broken(c['out'])}")
            report(self, fn, bad, len(rows))

    def test_runs(self):
        rows, bad, steps, same = [c for c in CASES if c["fn"] == "run"], [], 0, 0
        for c in rows:
            state = c["in"]["start"]
            for op, got in zip(c["in"]["ops"], c["out"]["states"], strict=True):
                steps += 1
                want = ref.run(op, state)
                same += want == state
                why = None if got == want else f"{got} != {want}"
                why = why or broken(got)
                if not why:
                    why = self.kept(op, state, got)
                if why:
                    bad.append(f"{op} on {state}: {why}")
                    break
                state = got
            else:
                if c["out"]["again"] != state:
                    bad.append(f"clean changed {state}: {c['out']['again']}")
        report(self, "runs", bad, len(rows), f", {steps} steps, {same} of them leave the state as it was")

    def test_again(self):
        rows, bad = [c for c in CASES if c["fn"] == "retile"], []
        for c in rows:
            start, a, b = c["in"]["start"], c["in"]["a"], c["in"]["b"]
            if c["out"]["twice"] != ref.tile(ref.tile(start, a), b):
                bad.append(f"{a} then {b} on {start}: {c['out']['twice']}")
            # From a ready arrangement, 'tabs' first may leave the plots in a group of their own, below the other tabs.
            elif a != "tabs" and b != "tabs" and c["out"]["twice"] != c["out"]["once"]:
                bad.append(f"{a} then {b} is not {b} on {start}: {c['out']['twice']} != {c['out']['once']}")
        report(self, "plots shared twice", bad, len(rows))

    def test_tiles(self):
        rows, bad = [c for c in CASES if c["fn"] == "tile" and c["in"]["mode"] in ("row", "col", "grid", "tabs")], []
        for c in rows:
            start, out = c["in"]["start"], c["out"]
            plots = [k for k in ref.keys(start["tree"]) if ref.is_plot(k)]
            with_plots = [g for g in ref.leaves(out["tree"]) if any(ref.is_plot(k) for k in g["tabs"])]
            if not plots:
                why = None if out == start else "changed a layout with no plot"
            elif c["in"]["mode"] == "tabs":
                why = None if len(with_plots) == 1 else "plots in more than one group"
            else:
                others = sum(1 for g in ref.leaves(start["tree"]) if any(not ref.is_plot(k) for k in g["tabs"]))
                want = min(len(plots), ref.MAX_GROUPS - others)
                alone = all(all(ref.is_plot(k) for k in g["tabs"]) for g in with_plots)
                why = None if len(with_plots) == want and alone else f"{len(with_plots)} groups of plots, not {want}"
            if why:
                bad.append(f"{c['in']['mode']} on {start}: {why}")
        report(self, "tiles", bad, len(rows))

    @staticmethod
    def kept(op, before, after):
        """What a step must not do: lose a panel, or leave its own panel in the wrong place."""
        name = op[0]
        if name == "preset":
            return None
        key = op[1] if len(op) > 1 and name in ("place", "show", "hide", "drop") else None
        tree0, hidden0 = places(before)
        tree1, hidden1 = places(after)
        lost = (tree0 | hidden0) - (tree1 | hidden1) - ({key} if name == "drop" and isinstance(key, str) else set())
        if lost:
            return f"lost {sorted(lost)}"
        if name in ("swap", "resize", "tile") and (tree0, hidden0) != (tree1, hidden1):
            return "moved a panel"
        if name == "show" and ref.is_key(key) and key not in tree1:
            return "did not show"
        if name == "hide" and isinstance(key, str) and (key in tree1 or (key in tree0 and key not in hidden1)):
            return "did not hide"
        if name == "drop" and isinstance(key, str) and key in tree1 | hidden1:
            return "did not drop"
        if name == "place" and after is not before and after != before and key not in tree1:
            return "did not place"
        return None


if __name__ == "__main__":
    unittest.main()
