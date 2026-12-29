#!/usr/bin/env python3
"""
  Alisti Engine Tests

  Copyright (c) 2026, Augusto Damasceno.
  All rights reserved.

  SPDX-License-Identifier: BSD-2-Clause
"""

__author__ = "Augusto Damasceno"
__version__ = "0.1"
__copyright__ = "Copyright (c) 2026, Augusto Damasceno."
__license__ = "BSD-2-Clause"

# The objects of plots, a second time, for oracle.py: what h = plot(x), gca and gcf give, their properties, and get, set, delete,
# findobj and the others. An object is a Ref, which a line, an axes or a figure of axes_ref.py holds. It is there while something in
# the open figures still holds it. The page uses numbers for this (src/handles.js).

import math

import axes_ref as X
import numpy as np
import oracle as O
import plots_ref
from common import HOLE, ObjectFields, Ref, objects

BARE = {"gca", "gcf", "axes", "cla", "gobjects", "findobj"}
SILENT = {"set", "delete", "axes", "cla", "linkaxes", "clabel"}  # these show no value alone on a line
CHART, PLAIN = "matlab.graphics.chart.primitive.", "matlab.graphics.primitive."
CLASSES = {**{w.lower(): CHART + w for w in ("Line", "Stair", "Stem", "Bar", "Area", "Histogram", "Scatter", "Surface", "Contour", "Quiver")},
           **{w.lower(): PLAIN + w for w in ("Patch", "Image", "Text")}, "errorbar": CHART + "ErrorBar", "hggroup": PLAIN + "Group",
           "functionline": "matlab.graphics.function.FunctionLine", "constantline": "matlab.graphics.chart.decoration.ConstantLine",
           "subplottext": "matlab.graphics.illustration.subplot.Text", "legend": "matlab.graphics.illustration.Legend",
           "colorbar": "matlab.graphics.illustration.ColorBar", "axes": "matlab.graphics.axis.Axes", "polaraxes": "matlab.graphics.axis.PolarAxes",
           "figure": "matlab.ui.Figure", "placeholder": "matlab.graphics.GraphicsPlaceholder"}
ONOFF = "matlab.lang.OnOffSwitchState"
KINDS = {**dict.fromkeys(("plot", "semilogx", "semilogy", "loglog", "polarplot", "plot3"), "line"), "stairs": "stair", "barh": "bar", "scatter3": "scatter",
         "fill": "patch", "pie": "patch", "surf": "surface", "mesh": "surface", "contourf": "contour", "imagesc": "image", "fplot": "functionline",
         "boxplot": "hggroup", "xline": "constantline", "yline": "constantline",
         **{w: w for w in ("stem", "bar", "area", "histogram", "scatter", "errorbar", "patch", "contour", "quiver", "text", "legend")}, "subplot": "axes"}
TITLES = ("title", "xlabel", "ylabel", "zlabel")
# The words that give an object, as h = plot(x). boxplot only draws.
LEGEND = ("Location", "Orientation", "FontSize")  # the options of legend: any other word is a name
GIVES = (set(KINDS) - {"boxplot"}) | {*TITLES, "sgtitle", "legend", "colorbar", "subplot", "figure", "clf", "close"}
ALONE = {"figure", "clf", "close", "legend", "colorbar"}  # with no parentheses too
NO_AXES = {"polarplot", "sgtitle", "figure", "close", "clf", "drawnow", "pause"}


# ---- values -----
def box(rows, cols, refs):
    return O.Struct(ObjectFields(["ref"]), objects(rows, cols, [{"ref": r} for r in refs]))


def is_objects(v):
    return O.is_struct(v) and isinstance(v.fields, ObjectFields)


def refs_of(v):
    """The objects of a value, row by row."""
    return [rec["ref"] for rec in v.v.reshape(-1)]


def ref(thing):
    """The object of a thing of the figures, made the first time something asks for it."""
    if thing.ref is None:
        thing.ref = Ref(kind_of(thing))
    return thing.ref


def kind_of(thing):
    if isinstance(thing, X.Item):
        return KINDS[thing.word]
    if isinstance(thing, X.Axes):
        return "polaraxes" if thing.polar else "axes"
    return "figure" if isinstance(thing, X.Figure) else thing.kind


def one(thing):
    return box(1, 1, [ref(thing)])


class OnOff(np.ndarray):
    """The value of Visible, XGrid and the like: logical, and 'on' or 'off' as text."""


def on_off(yes):
    return np.array([[bool(yes)]]).view(OnOff)


def is_onoff(v):
    return isinstance(v, OnOff) and v.dtype == bool and v.shape == (1, 1)


def word_on(v):
    return O.text_value("on" if v[0, 0] else "off") if is_onoff(v) else v


def class_of(v):
    if is_onoff(v):
        return ONOFF
    kinds = {r.kind for r in refs_of(v)}
    if len(kinds) < 2:
        return CLASSES[kinds.pop() if kinds else "placeholder"]
    return "matlab.graphics.Graphics" if kinds & {"axes", "polaraxes", "figure", "legend", "colorbar", "placeholder"} else PLAIN + "Data"


def word_of(v):
    """A text of one row, or None."""
    if O.is_str(v):
        return v.reshape(-1)[0] if v.size == 1 else None
    return O.text_of(v) if O.is_char(v) and v.shape[0] <= 1 else None


def pick(w, words):
    """The word of a list that a text stands for: in any case, and cut short when no other starts the same way."""
    if not w:
        return None
    low = w.lower()
    same = [x for x in words if x.lower() == low] or [x for x in words if x.lower().startswith(low)]
    return same[0] if len(same) == 1 or (same and same[0].lower() == low) else None


def numbers(v, logical=False):
    """Real numbers as a list, or None."""
    if O.is_typed(v):
        return [float(x) for x in v.v.reshape(-1)]
    if O.is_box(v) or O.is_fn(v) or O.is_char(v) or O.is_str(v) or O.is_complex(v) or (O.is_logical(v) and not logical):
        return None
    return [float(x) for x in O.as2d(v).reshape(-1)]


def positive(v):
    got = numbers(v)
    return got[0] if got and len(got) == 1 and 0 < got[0] < math.inf else None


def flag_of(v):
    w = word_of(v)
    if w is not None:
        on = pick(w, ["on", "off"])
        return None if on is None else on == "on"
    got = numbers(v, True)
    return got[0] != 0 if got and len(got) == 1 and not math.isnan(got[0]) else None


LETTERS = {"r": (1, 0, 0), "g": (0, 1, 0), "b": (0, 0, 1), "c": (0, 1, 1), "m": (1, 0, 1), "y": (1, 1, 0), "k": (0, 0, 0), "w": (1, 1, 1)}
NAMES = {"red": "r", "green": "g", "blue": "b", "cyan": "c", "magenta": "m", "yellow": "y", "black": "k", "white": "w"}
PALETTE = [(176, 105, 255), (2, 185, 2), (210, 109, 197)]
INK, MUTED = (236, 230, 245), (154, 144, 173)


def shade(c):
    return [x / 255 for x in c]


def rgb_of(css):
    return [float(x) for x in LETTERS[css]] if css in LETTERS else [int(css[k:k + 2], 16) / 255 for k in (1, 3, 5)]


def css_of(rgb):
    code = "#" + "".join(f"{math.floor(x * 255 + 0.5):02x}" for x in rgb)
    return {"#000000": "k", "#ffffff": "w"}.get(code, code)


def color_of(v, words=("none",)):
    """(css, rgb) of a color, (word, None) for one of words, or None."""
    w = word_of(v)
    if w is not None:
        low = w.lower()
        if low in LETTERS:
            return low, rgb_of(low)
        if low[:1] == "#" and len(low) in (4, 7) and all(c in "0123456789abcdef" for c in low[1:]):
            rgb = rgb_of(low if len(low) == 7 else "#" + "".join(c + c for c in low[1:]))
            return css_of(rgb), rgb
        name = pick(low, [*NAMES, *words])
        return None if name is None else (NAMES[name], rgb_of(NAMES[name])) if name in NAMES else (name, None)
    if O.is_typed(v) and v.kind not in ("single", "uint8"):
        return None
    got = numbers(v)
    if not got or len(got) not in (3, 4) or 1 not in O.shape(v):
        return None
    if O.is_typed(v) and v.kind == "uint8":
        got = [x / 255 for x in got]
    return (css_of(got[:3]), got[:3]) if all(0 <= x <= 1 for x in got) else None


def lines_of(v):
    """The text of a String, with a line for each part."""
    w = word_of(v)
    if w is not None:
        return w
    if O.is_str(v):
        parts = list(v.reshape(-1, order="F"))
        return None if None in parts else "\n".join(parts)
    if O.is_char(v):
        return "\n".join("".join(r) for r in v)
    if O.is_cell(v):
        parts = [lines_of(x) for x in v.v.reshape(-1, order="F")]
        return None if None in parts else "\n".join(parts)
    got = numbers(v)
    return short(got[0]) if got and len(got) == 1 else None


def short(x):
    return "NaN" if math.isnan(x) else ("-Inf" if x < 0 else "Inf") if math.isinf(x) else "%g" % x if x else "-0" if math.copysign(1, x) < 0 else "0"


def word(s):
    return O.text_value(s or "")


def row(values):
    values = np.array(values, dtype=np.float64).reshape(1, -1)
    return O.tidy(values)


def column(values):
    return O.tidy(np.array(values, dtype=np.float64).reshape(-1, 1))


def flags(rows, cols, items):
    return np.array([bool(x) for x in items], dtype=bool).reshape(rows, cols)


def cell(rows, cols, items):
    return O.Cell(objects(rows, cols, items))


# ---- where an object is -----
def find(figs, r):
    """The thing that holds an object, as (thing, axes, place, figure), or None when it is gone."""
    for f in figs.open.values():
        if f.ref is r:
            return f, None, None, f
        if f.top.ref is r:
            return (f.top, None, None, f) if f.top.text else None
        for p, a in f.axes.items():
            if a.ref is r:
                return a, a, p, f
            for thing in (*a.plots, *a.texts, *a.lines):
                if thing.ref is r:
                    return thing, a, p, f
            for thing in (*a.words.values(), a.right.word, a.legend, a.colorbar):
                if thing is not None and thing.ref is r:
                    return None if thing is a.right.word and not a.two else (thing, a, p, f)
    return None


def value_of(things, wide=False):
    n = len(things)
    return box(1 if wide else n, n if wide else 1, [ref(t) for t in things])


def number_of(figs, r):
    """The number that MATLAB kept for an object: that of a figure, and one with a fraction for the others."""
    at = find(figs, r)
    return float(at[3].number) if at and at[0] is at[3] else r.id


def object_of(figs, x):
    """The object of a number, or None."""
    if x in figs.open:
        return ref(figs.open[int(x)])
    return next((r for r in Ref.made if r.id == x and find(figs, r)), None)


def ids_of(figs, v):
    """The objects of a value, or of the numbers in it, row by row. None when it has something else."""
    if is_objects(v):
        return refs_of(v)
    if O.is_box(v) or O.is_fn(v) or O.is_char(v) or O.is_str(v) or O.is_logical(v) or O.is_complex(v):
        return None
    return [object_of(figs, float(x)) for x in O.as2d(v).reshape(-1)]


def children(thing, every=False):
    """What a figure or an axes holds, the newest first."""
    if isinstance(thing, X.Figure):
        out = []
        for a in sorted([a for a in thing.axes.values() if not a.ghost] + ([thing.top] if thing.top.text else []), key=lambda a: -a.order):
            out += [*sorted((x for x in (a.legend, a.colorbar) if x), key=lambda x: -x.order), a] if isinstance(a, X.Axes) else [a]
        return out
    if not isinstance(thing, X.Axes):
        return []
    right = thing.side == "right"
    return sorted((o for o in (*thing.plots, *thing.texts, *thing.lines) if every or not thing.two or (o.side == "right") == right), key=lambda o: -o.order)


# ---- properties -----
class Spot:
    """One object, for its properties."""

    def __init__(self, names, thing, axes, place, figure, name):
        self.names, self.thing, self.axes, self.place, self.figure, self.name = names, thing, axes, place, figure, name
        self.s = getattr(thing, "s", None)
        self.figs, self.sent = O.figures(names), False

    def bad(self, code="propvalue"):
        raise O.EngineError(code, self.name)

    def need(self, v, code="propvalue"):
        return self.bad(code) if v is None else v

    def change(self, **c):
        """A change of the axes, as the statement for it makes."""
        code = self.figs.at(self.axes, lambda: self.figs.change(c))
        if code:
            raise O.EngineError(code, self.name)
        self.sent = True
        emit(self.names, "figure", shown_of(c), True)

    def read(self, name, mode=False):
        def bad(code):
            return O.EngineError(code, name)
        return self.figs.at(self.axes, lambda: self.figs.read(name, mode, bad))


def spec(t):
    return t.s.get("spec") or {}


def respec(t, **more):
    t.s["spec"] = {**spec(t), **more}


def turn_color(t):
    k = (1 if t.thing.side == "right" else 0) if t.axes.two else max(0, t.thing.k)
    return shade(PALETTE[k % 3])


def tint(t, name, css, usual):
    if name in t.thing.tones:
        return row(t.thing.tones[name])
    return word("none") if css == "none" else row(rgb_of(css)) if css else word(usual) if isinstance(usual, str) else row(usual)


def painted(name, usual, words=("none",)):
    def read(t):
        return tint(t, name, spec(t).get("color"), usual(t) if callable(usual) else usual)

    def write(t, v):
        css, rgb = t.need(color_of(v, words))
        respec(t, color=None if css == "auto" else css)
        t.thing.tones.pop(name, None)
        if rgb:
            t.thing.tones[name] = rgb
    return read, write


def marker_color(name, key, usual, words):
    def read(t):
        c = t.s.get(key)
        first = usual(t)
        return (word(first) if isinstance(first, str) else row(first)) if c is None else word(c) if c in words else tint(t, name, c, None)

    def write(t, v):
        css, rgb = t.need(color_of(v, words))
        t.s[key] = css
        t.thing.tones.pop(name, None)
        if rgb:
            t.thing.tones[name] = rgb
    return read, write


LONG = {"s": "square", "d": "diamond", "p": "pentagram", "h": "hexagram"}


def write_marker(t, v):
    w = word_of(v)
    low = w.lower() if w else ""
    if len(low) == 1:
        got = low if low in "o+*.xsd^v<>ph" else None
    else:
        name = pick(low, [*LONG.values(), "none"])
        got = next((k for k, x in LONG.items() if x == name), name)
    respec(t, marker=t.need(got))


def data(t, v, logical=True):
    if O.is_mat(v) and v.size and 1 not in v.shape:
        t.bad()
    return np.array(t.need(numbers(v, logical)), dtype=np.float64)


def counted(x):
    return all(v == k + 1 for k, v in enumerate(X.flat(x)))


def shown(key):
    return lambda t: row(X.flat(t.s[key]) if t.s.get(key) is not None else [])


def given(key):
    def write(t, v):
        new = data(t, v)
        if key == "y" and new.size != X.flat(t.s["x"]).size and counted(t.s["x"]):
            t.s["x"] = np.arange(1, new.size + 1, dtype=np.float64)
        t.s[key] = new
    return write


def put(key, get):
    def write(t, v):
        t.s[key] = t.need(get(t, v))
    return write


def display(t):
    """DisplayName: the name of a line, or the one that the legend gives it."""
    name = t.s.get("name")
    if name is None and t.axes.legend:
        name = next((n for o, n in t.axes.legend.names(t.axes) if o is t.thing), None)
    return word(name)


def write_visible(t, v):
    t.thing.hidden = not t.need(flag_of(v))


def write_parent(t, v):
    got = refs_of(v) if is_objects(v) else t.bad()
    if len(got) != 1 or got[0] is not ref(holder(t)):
        t.bad("noset")


def holder(t):
    """What holds an object: a figure holds axes, legends and color bars."""
    return t.figure if t.axes is None or t.thing in (t.axes, t.axes.legend, t.axes.colorbar) else t.axes


def held(t):
    """Where Tag and UserData are kept."""
    return t.thing.extra


TAGS = {"legend": "legend", "colorbar": "Colorbar"}  # the ones that have a Tag of their own
BASE = {
    "Type": (lambda t: word(kind_of(t.thing)), None),
    "Tag": (lambda t: word(held(t).get("tag") or ("" if "tag" in held(t) else TAGS.get(t.thing.kind if hasattr(t.thing, "kind") else "", ""))), lambda t, v: held(t).update(tag=t.need(word_of(v)))),
    "UserData": (lambda t: held(t).get("user", np.zeros((0, 0))), lambda t, v: held(t).update(user=v)),
    "Parent": (lambda t: one(holder(t)), write_parent),
    "Children": (lambda t: value_of(children(t.thing)) if children(t.thing) else box(0, 0, []), None),
}
ALL = {**BASE, "Visible": (lambda t: on_off(not t.thing.hidden), write_visible)}
NAMED = {"DisplayName": (display, put("name", lambda t, v: word_of(v)))}
INDEX = {"SeriesIndex": (lambda t: np.float64(t.thing.k + 1), None)}
COLOR = {"Color": painted("Color", turn_color)}
LINE = {
    "LineStyle": (lambda t: word(spec(t)["line"]), lambda t, v: respec(t, line=t.need(pick(word_of(v), ["-", "--", ":", "-.", "none"])))),
    "LineWidth": (lambda t: np.float64(t.s.get("width") or 0.5), put("width", lambda t, v: positive(v))),
}
MARKER = {"Marker": (lambda t: word(LONG.get(spec(t)["marker"], spec(t)["marker"])), write_marker)}
MARKS = {
    **MARKER,
    "MarkerSize": (lambda t: np.float64(t.s.get("msize") or 6), put("msize", lambda t, v: positive(v))),
    "MarkerFaceColor": marker_color("MarkerFaceColor", "mface", lambda t: "auto" if t.s.get("filled") else "none", ("none", "auto")),
    "MarkerEdgeColor": marker_color("MarkerEdgeColor", "medge", lambda t: "auto", ("none", "auto")),
}
XY = {"XData": (shown("x"), given("x")), "YData": (shown("y"), given("y"))}
Z = {"ZData": (shown("z"), lambda t, v: given("z")(t, v) if t.s.get("z") is not None else t.bad("noset"))}
MODE = {"XDataMode": (lambda t: word("auto" if counted(t.s["x"]) else "manual"), None)}
FACE = {"FaceColor": painted("FaceColor", turn_color)}
ZERO = {"BaseValue": (lambda t: np.float64(t.s.get("base", 0)), None)}


def share(key, usual=1.0):
    """How much of a color shows: from 0, clear, to 1."""
    def write(t, v):
        got = numbers(v)
        t.s[key] = got[0] if got and len(got) == 1 and 0 <= got[0] <= 1 else t.bad()
    return lambda t: np.float64(t.s.get(key, usual)), write


def edged(usual, words, alpha=1.0):
    """The edge of a filled shape, and how much of its face shows."""
    return {"EdgeColor": marker_color("EdgeColor", "edge", usual, words), "LineWidth": LINE["LineWidth"],
            "LineStyle": (lambda t: word(t.s.get("rim") or "-"), put("rim", lambda t, v: pick(word_of(v), ["-", "--", ":", "-.", "none"]))),
            "FaceAlpha": share("alpha", alpha), "EdgeAlpha": share("ealpha")}


BACK, SURFACE = ([x / 255 for x in c] for c in ((14, 11, 22), (22, 17, 34)))


def outline(t):
    """The edge with no EdgeColor: the color of the shape. A solid bar has none."""
    c = spec(t).get("color")
    return shade(MUTED) if c == "none" else rgb_of(c) if c else turn_color(t)


def bar_edge(t):
    c = spec(t).get("color")
    return outline(t) if c == "none" or (t.thing.k > 2 and not c) else "none"


def surface_face(t):
    return SURFACE if t.thing.word == "mesh" else "interp" if t.s.get("shading") == "interp" else "flat"


def surface_edge(t):
    how = t.s.get("shading")
    if t.thing.word == "mesh":
        return "interp" if how == "interp" else "flat"
    return "none" if how in ("flat", "interp") else BACK


def write_cap(t, v):
    got = numbers(v)
    t.s["cap"] = got[0] if got and len(got) == 1 and 0 <= got[0] < math.inf else t.bad()


def across(t):
    """The two directions of the bars: where they stand, and how high they are."""
    return ("y", "x") if t.thing.word == "barh" else ("x", "y")


def heights(t, v):
    at, up = across(t)
    new = data(t, v)
    size = X.flat(t.s["x"]).size
    if t.s.get("y0") is not None or (t.s.get("group") is not None and new.size != size):
        t.bad("noset")
    if new.size != size and counted(t.s[at]):
        t.s[at] = np.arange(1, new.size + 1, dtype=np.float64)
    t.s[up] = new


def widths(t, v):
    w = t.need(positive(v))
    group = t.s.get("group")
    for o in t.axes.plots if group else [t.thing]:
        if o is t.thing or (o.word == t.thing.word and o.s.get("group") and o.s["group"][1] == group[1]):
            o.s["wide"] = w


def middle(t):
    lo, hi = X.bar_place(t.s, across(t)[0])
    return (lo + hi) / 2


def sheet(key):
    def write(t, v):
        got = t.need(numbers(v, True))
        if O.shape(v) != (t.s["rows"], t.s["cols"]):
            t.bad("noset")
        t.s[key] = np.array(got, dtype=np.float64)
    return write


def grid(*keys):
    return lambda t: O.tidy(np.array(X.flat(next(t.s[k] for k in keys if t.s.get(k) is not None)), dtype=np.float64).reshape(t.s["rows"], t.s["cols"]))


def places(key):
    """x or y of a grid: one row or one column when they are the same all over, and a matrix otherwise."""
    def read(t):
        v, m, n = X.flat(t.s[key]), t.s["rows"], t.s["cols"]
        if v.size == m * n:
            v = v.reshape(m, n)
            line = v[:1, :] if key == "x" else v[:, :1]
            if not (v == line).all():
                return O.tidy(v.copy())
            v = line
        return row(v) if key == "x" else column(v)
    return read


def tints_of(t):
    """The color of each bar or point, a row for each. One with none has the color of its plot."""
    n = X.flat(t.s["x"]).size
    out = np.tile(np.array(turn_color(t), dtype=np.float64), (n, 1))
    own = t.s.get("tints")
    if own is not None:
        own = X.flat(own).reshape(-1, 3)[:n]
        out[:len(own)] = own
    return out


def tints_in(v, n):
    got = numbers(v)
    return np.array(got, dtype=np.float64) if got and O.shape(v) == (n, 3) and all(0 <= x <= 1 for x in got) else None


def read_face(t):
    return word("flat") if t.s.get("flat") else painted("FaceColor", turn_color)[0](t)


def write_face(t, v):
    got = color_of(v, ("none", "flat"))
    if got and got[0] == "flat":
        t.s["flat"] = True
        respec(t, color=None)
        t.thing.tones.pop("FaceColor", None)
    else:
        painted("FaceColor", turn_color)[1](t, v)
        t.s["flat"] = False


def read_bar_cdata(t):
    c = t.s.get("c")
    return O.tidy(tints_of(t)) if c is None else O.tidy(X.flat(c).reshape(-1, 1))


def write_bar_cdata(t, v):
    got, n = t.need(numbers(v)), X.flat(t.s["x"]).size
    size = O.shape(v)
    one, each = tints_in(v, 1), tints_in(v, n)
    if one is not None or each is not None:
        t.s["tints"] = each if each is not None else np.tile(one, n)
        t.s.pop("c", None)
    elif size in ((1, 1), (n, 1)):
        t.s["c"] = np.array(got * n if size == (1, 1) else got, dtype=np.float64)
        t.s.pop("tints", None)
    else:
        t.bad()


def write_cdata(t, v):
    got = numbers(v)
    n = X.flat(t.s["x"]).size
    if n > 1 and tints_in(v, n) is not None:
        t.s["tints"] = tints_in(v, n)
        t.s.pop("c", None)
    elif got and len(got) == 3 and O.shape(v)[0] == 1 or word_of(v) is not None:
        css, rgb = t.need(color_of(v, ()))
        t.s.pop("c", None)
        t.s.pop("tints", None)
        respec(t, color=css)
        t.thing.tones["CData"] = rgb
    elif got is not None and len(got) == n:
        t.s["c"] = np.array(got)
        t.s.pop("tints", None)
    else:
        t.bad()


def write_sizes(t, v):
    got = data(t, v)
    if not got.size or not all(0 < x < math.inf for x in got) or (got.size > 1 and got.size != X.flat(t.s["x"]).size):
        t.bad()
    t.s["size"] = got


# The texts: text(x, y, s), the title and the labels.
def look(t):
    return t.thing.style if isinstance(t.thing, X.Word) else t.s.setdefault("style", {})


def restyle(t, **more):
    if isinstance(t.thing, X.Word):
        t.thing.style = {**t.thing.style, **more}
    else:
        t.s["style"] = {**(t.s.get("style") or {}), **more}


def read_string(t):
    s = t.thing.text if isinstance(t.thing, X.Word) else t.s["label"]
    parts = s.split("\n")
    return cell(len(parts), 1, [word(p) for p in parts]) if len(parts) > 1 else word(s)


def write_string(t, v):
    s = t.need(lines_of(v))
    if isinstance(t.thing, X.Word):
        t.thing.text = s
    else:
        t.s["label"] = s


def is_text(t):
    return isinstance(t.thing, X.Item)


def write_align(t, v):
    w = t.need(pick(word_of(v), ["left", "center", "right"]))
    if is_text(t):
        restyle(t, align=w)
    elif w != "center":
        t.bad("noset")


def ink(t):
    st = look(t) or {}
    return row(st["rgb"] if st.get("rgb") else rgb_of(st["color"]) if st.get("color") else shade(INK))


def write_ink(t, v):
    css, rgb = t.need(color_of(v, ()))
    restyle(t, color=css, rgb=rgb)


TEXT = {
    "String": (read_string, write_string),
    "FontSize": (lambda t: np.float64((look(t) or {}).get("size") or (10 if is_text(t) else 13 if t.thing is t.figure.top else 11)),
                 lambda t, v: restyle(t, size=min(72.0, t.need(positive(v))))),
    "FontWeight": (lambda t: word((look(t) or {}).get("weight") or ("bold" if not is_text(t) and t.thing.kind == "text" and t.thing.name == "title" else "normal")),
                   lambda t, v: restyle(t, weight=t.need(pick(word_of(v), ["normal", "bold"])))),
    "Color": (ink, write_ink),
    "HorizontalAlignment": (lambda t: word((look(t) or {}).get("align") or ("left" if is_text(t) else "center")), write_align),
}


def write_position(t, v):
    got = numbers(v)
    if not got or len(got) not in (2, 3):
        t.bad()
    t.s["x"], t.s["y"] = np.array(got[:1]), np.array(got[1:2])
    if len(got) == 3 and got[2] or t.s.get("z") is not None:
        t.s["z"] = np.array([got[2] if len(got) == 3 and not math.isnan(got[2]) else 0.0])


def limits(d, prop, name):
    def write(t, v):
        got = numbers(v)
        if not got or len(got) != 2 or not got[0] < got[1] or (d == "c" and not all(map(math.isfinite, got))):
            t.bad()
        t.change(limits=[d, [x if math.isfinite(x) else None for x in got]])
    return {prop: (lambda t: row(t.read(name)), write)}


def mode(prop, read, write):
    return {prop: (lambda t: word(read(t)), lambda t, v: write(t, t.need(pick(word_of(v), ["auto", "manual"]))))}


def side(t, d):
    return t.axes.y_axis() if d == "y" else t.axes


def minor(d):
    return lambda t: on_off(bool(t.axes.minor.get(d))), lambda t, v: t.change(minor={d: t.need(flag_of(v))})


def of_axis(d):
    up = d.upper()

    def set_grid(t, v):
        t.change(grid={d: t.need(flag_of(v))})

    def set_dir(t, v):
        w = t.need(pick(word_of(v), ["normal", "reverse"]))
        if d == "y":
            t.change(axis=["ij" if w == "reverse" else "xy"])
        elif w == "reverse":
            t.bad("noset")

    def set_ticks(t, v):
        got = numbers(v)
        if got is None or not all(math.isfinite(x) and (not k or x > got[k - 1]) for k, x in enumerate(got)):
            t.bad()
        t.change(ticks=[d, got])

    def labels(t):
        names = side(t, d).names.get(d)
        names = [short(x) for x in t.read(d + "ticks")] if names is None else names
        return cell(len(names), 1 if names else 0, [word(s) for s in names])

    def set_labels(t, v):
        got = None if O.is_char(v) or O.is_str(v) or O.is_cell(v) else numbers(v)
        s = "\n".join(map(short, got)) if got is not None else t.need(lines_of(v))
        t.change(ticklabels=[d, s.split("\n") if O.numel(v) else []], bare=True)

    out = {**limits(d, up + "Lim", d + "lim"),
           **mode(up + "LimMode", lambda t: t.read(d + "lim", True), lambda t, w: t.change(limits=[d, "auto" if w == "auto" else list(t.read(d + "lim"))])),
           up + "Scale": (lambda t: word(t.read(d + "scale")), lambda t, v: t.change(scale=[d, t.need(pick(word_of(v), ["linear", "log"]))])),
           up + "Dir": (lambda t: word("reverse" if d == "y" and t.axes.down else "normal"), set_dir),
           up + "Grid": (lambda t: on_off(t.axes.grid[d]), set_grid), up + "MinorGrid": minor(d),
           up + "Label": (lambda t: one(t.axes.right.word if d == "y" and side(t, d) is t.axes.right else t.axes.words[d + "label"]), None)}
    if d != "z":
        def ticks(t):
            got = t.read(d + "ticks")
            return row(got) if len(got) else np.zeros((0, 0))
        out.update({up + "Tick": (ticks, set_ticks), up + "TickLabel": (labels, set_labels),
                    **mode(up + "TickMode", lambda t: t.read(d + "ticks", True), lambda t, w: t.change(ticks=[d, "auto" if w == "auto" else [float(x) for x in t.read(d + "ticks")]])),
                    **mode(up + "TickLabelMode", lambda t: "auto" if side(t, d).names.get(d) is None else "manual",
                           lambda t, w: t.change(ticklabels=[d, "auto" if w == "auto" else [short(x) for x in t.read(d + "ticks")]], bare=True))})
    return out


def map_of(t):
    exact = (t.axes or t.figure).map
    return O.map_now({}) if exact is None else exact


OF_AXES = {
    **BASE,
    "Visible": (lambda t: on_off(not t.axes.off), lambda t, v: t.change(axis=["on" if t.need(flag_of(v)) else "off"])),
    "Title": (lambda t: one(t.axes.words["title"]), None),
    "Legend": (lambda t: one(t.axes.legend) if t.axes.legend else box(0, 0, []), None),
    "Colorbar": (lambda t: one(t.axes.colorbar) if t.axes.colorbar else box(0, 0, []), None),
    "NextPlot": (lambda t: word("add" if t.axes.hold else "replace"), lambda t, v: t.change(hold=t.need(pick(word_of(v), ["add", "replace"])) == "add")),
    "Colormap": (map_of, None),
    "FontSize": (lambda t: np.float64(t.axes.font or 10), lambda t, v: t.change(font=min(72.0, t.need(positive(v))))),
    "FontWeight": (lambda t: word(t.axes.weight or "normal"), lambda t, v: t.change(weight=t.need(pick(word_of(v), ["normal", "bold"])))),
    "LineWidth": (lambda t: np.float64(t.axes.thick or 0.5), lambda t, v: t.change(thick=t.need(positive(v)))),
    "Box": (lambda t: on_off(t.axes.box), lambda t, v: t.change(box=t.need(flag_of(v)))),
}
PLACES = [a + b for a in ("", "north", "south") for b in ("", "east", "west") if a or b] + ["best"]
OF_LEGEND = {
    "FontSize": (lambda t: np.float64(t.axes.legend.size or 0.9 * (t.axes.font or 10)), lambda t, v: t.change(legendSize=min(72.0, t.need(positive(v))))),
    "Location": (lambda t: word(t.axes.legend.spot or "northeast"), lambda t, v: t.change(spot=t.need(pick(word_of(v), [*PLACES, *(p + "outside" for p in PLACES), "layout", "none"])))),
    "Orientation": (lambda t: word(t.axes.legend.flow or "vertical"), lambda t, v: t.change(flow=t.need(pick(word_of(v), ["vertical", "horizontal"])))),
}


def write_view(t, v):
    got = numbers(v)
    if not got or len(got) != 2 or not all(map(math.isfinite, got)):
        t.bad()
    t.change(view=got)


def write_names(t, v):
    s = t.need(lines_of(v))
    t.change(legend=s.split("\n"), picked=[o for o, _ in t.axes.legend.names(t.axes)])


def read_names(t):
    names = [n for _, n in t.axes.legend.names(t.axes)]
    return cell(1 if names else 0, len(names), [word(n) for n in names])


def write_axes(t, v):
    got = refs_of(v) if is_objects(v) else t.bad()
    at = find(t.figs, got[0]) if len(got) == 1 else None
    if not at or not isinstance(at[0], X.Axes) or at[3] is not t.figure:
        t.bad()
    t.figure.place = at[2]


def kept(name, read, usual):
    """A property of a figure that is kept and changes nothing."""
    return {name: (lambda t: t.figure.props.get(name, usual), lambda t, v: t.figure.props.update({name: t.need(read(v))}))}


def figure_color(v):
    c = color_of(v)
    return None if c is None else word(c[0]) if c[1] is None else row(c[1])


def four(v):
    got = numbers(v)
    return row(got) if got and len(got) == 4 else None


def yes(v):
    on = flag_of(v)
    return None if on is None else on_off(on)


def units(v):
    w = pick(word_of(v), ["pixels", "normalized", "inches", "centimeters", "points", "characters"])
    return None if w is None else word(w)


def current_axes(t):
    a = t.figure.axes.get(t.figure.place)
    return box(0, 0, []) if a is None or a.ghost else one(a)


def spans(t):
    e = X.flat(t.s["edges"])
    return e[0], e[-1]


def contour_color(t):
    c = spec(t).get("color")
    return word("flat") if c == "flat" else tint(t, "LineColor", c, BACK if t.thing.word == "contourf" else "flat")


def write_levels(t, v):
    got = numbers(v)
    if got is None or len(got) > 100 or (got and not O.is_vector(v)) or not all(map(math.isfinite, got)) or any(a >= b for a, b in zip(got, got[1:])):
        t.bad()
    t.s["levels"] = np.array(got, dtype=np.float64)


def contour_matrix(t):
    grids = (X.flat(t.s[k]).reshape(t.s["rows"], t.s["cols"]) for k in "xyz")
    return plots_ref.contour_matrix(*grids, X.flat(t.s["levels"]))


SHOWN = {**ALL, **NAMED}
DRAWN = {**SHOWN, **INDEX}
TABLE = {
    "line": {**DRAWN, **COLOR, **LINE, **MARKS, **XY, **Z, **MODE, "ThetaData": XY["XData"], "RData": XY["YData"]},
    "stair": {**DRAWN, **COLOR, **LINE, **MARKS, **XY, **MODE},
    "stem": {**DRAWN, **COLOR, **LINE, **MARKS, **XY, **MODE, **ZERO},
    "errorbar": {**DRAWN, **COLOR, **LINE, **MARKS, **XY,
                 **{name: (shown(key), lambda t, v, key=key: t.s.update({key: data(t, v)})) for name, key in
                    (("YNegativeDelta", "yneg"), ("YPositiveDelta", "ypos"), ("XNegativeDelta", "xneg"), ("XPositiveDelta", "xpos"), ("LData", "yneg"), ("UData", "ypos"))},
                 "CapSize": (lambda t: np.float64(t.s.get("cap", 6)), write_cap)},
    "functionline": {**DRAWN, **COLOR, **LINE, **MARKS, "XData": (shown("x"), None), "YData": (shown("y"), None),
                     "XRange": (lambda t: row([X.flat(t.s["x"])[0], X.flat(t.s["x"])[-1]]), None)},
    "bar": {**DRAWN, "FaceColor": (read_face, write_face), "CData": (read_bar_cdata, write_bar_cdata), **edged(bar_edge, ("none", "flat")), **ZERO, "XData": (lambda t: shown(across(t)[0])(t), lambda t, v: t.s.update({across(t)[0]: data(t, v)})),
            "YData": (lambda t: shown("v" if t.s.get("v") is not None else across(t)[1])(t), heights),
            "BarWidth": (lambda t: np.float64(t.s.get("wide", 0.8)), widths), "BarLayout": (lambda t: word("grouped" if t.s.get("y0") is None else "stacked"), None),
            "Horizontal": (lambda t: on_off(t.thing.word == "barh"), None), "XEndPoints": (lambda t: row(X.flat(t.s[across(t)[0]]) + middle(t)), None),
            "YEndPoints": (lambda t: shown(across(t)[1])(t), None)},
    "area": {**DRAWN, **FACE, **edged(outline, ("none", "flat")), **ZERO, "XData": XY["XData"], "YData": (lambda t: shown("v" if t.s.get("v") is not None else "y")(t), None)},
    "histogram": {**DRAWN, "FaceColor": painted("FaceColor", "auto", ("none", "auto")), **edged(bar_edge, ("none", "auto"), 0.6), "Values": (shown("y"), None), "BinCounts": (shown("y"), None),
                  "BinEdges": (shown("edges"), None), "NumBins": (lambda t: np.float64(X.flat(t.s["y"]).size), None),
                  "BinWidth": (lambda t: np.float64((spans(t)[1] - spans(t)[0]) / X.flat(t.s["y"]).size), None), "BinLimits": (lambda t: row(spans(t)), None),
                  "DisplayStyle": (lambda t: word("bar"), None), "Orientation": (lambda t: word("vertical"), None), "Normalization": (lambda t: word("count"), None)},
    "scatter": {**DRAWN, **MARKER, "LineWidth": LINE["LineWidth"], **XY, **Z, "SizeData": (lambda t: row(t.s["size"]) if t.s.get("size") is not None else np.float64(36), write_sizes),
                "MarkerFaceColor": marker_color("MarkerFaceColor", "mface", lambda t: "flat" if t.s.get("filled") else "none", ("none", "auto", "flat")),
                "MarkerEdgeColor": marker_color("MarkerEdgeColor", "medge", lambda t: "none" if t.s.get("filled") else "flat", ("none", "flat")),
                "MarkerFaceAlpha": share("alpha"), "MarkerEdgeAlpha": share("ealpha"),
                "CData": (lambda t: O.tidy(tints_of(t)) if t.s.get("tints") is not None else row(t.s["c"]) if t.s.get("c") is not None else tint(t, "CData", spec(t).get("color"), turn_color(t)), write_cdata)},
    "patch": {**SHOWN, "FaceColor": (lambda t: word("flat") if t.s.get("c") is not None else painted("FaceColor", "flat" if t.thing.word == "pie" else turn_color)[0](t), painted("FaceColor", turn_color)[1]),
              **edged(lambda t: BACK if t.s.get("c") is not None else outline(t), ("none", "flat", "interp")),
              "XData": (lambda t: column(X.flat(t.s["x"])), None), "YData": (lambda t: column(X.flat(t.s["y"])), None)},
    "surface": {**SHOWN, "FaceColor": marker_color("FaceColor", "skin", surface_face, ("none", "flat", "interp")), **edged(surface_edge, ("none", "flat", "interp")),
                "XData": (places("x"), None), "YData": (places("y"), None), "ZData": (grid("z"), sheet("z")), "CData": (grid("c", "z"), sheet("c"))},
    "contour": {**SHOWN, "XData": (places("x"), None), "YData": (places("y"), None), "ZData": (grid("z"), None), "Fill": (lambda t: on_off(t.thing.word == "contourf"), None),
                **LINE, "LineColor": (contour_color, painted("LineColor", None, ("none", "flat"))[1]), "LevelList": (lambda t: row(X.flat(t.s["levels"])), write_levels),
                "ShowText": (lambda t: on_off(t.s.get("written")), put("written", lambda t, v: flag_of(v))), "ContourMatrix": (contour_matrix, None)},
    "image": {**ALL, "CData": (grid("c"), sheet("c")), "XData": (shown("x"), None), "YData": (shown("y"), None), "CDataMapping": (lambda t: word("scaled"), None)},
    "quiver": {**DRAWN, **COLOR, **LINE, "XData": (shown("x"), None), "YData": (shown("y"), None),
               "UData": (lambda t: shown("ug" if t.s.get("ug") is not None else "u")(t), None), "VData": (lambda t: shown("vg" if t.s.get("vg") is not None else "v")(t), None)},
    "constantline": {**SHOWN, "Color": painted("Color", shade(MUTED)), **LINE, "InterceptAxis": (lambda t: word(t.thing.word[0]), None),
                     "Value": (lambda t: np.float64(X.flat(t.s["at"])[0]), put("at", lambda t, v: np.array(numbers(v)) if numbers(v) and len(numbers(v)) == 1 else None)),
                     "Label": (lambda t: word(t.s.get("label")), write_string)},
    "text": {**ALL, **TEXT, "Position": (lambda t: row([X.flat(t.s[k])[0] if t.s.get(k) is not None else 0.0 for k in "xyz"]), write_position)},
    "subplottext": {**BASE, **TEXT},
    "hggroup": ALL,
    "legend": {**BASE, **OF_LEGEND, "String": (read_names, write_names)},
    "colorbar": {**BASE, "Limits": (lambda t: row(t.axes.colors()), None)},
    "axes": {**OF_AXES, **of_axis("x"), **of_axis("y"), **of_axis("z"), **limits("c", "CLim", "clim"),
             **mode("CLimMode", lambda t: t.read("clim", True), lambda t, w: t.change(limits=["c", "auto" if w == "auto" else list(t.read("clim"))])),
             "View": (lambda t: row(t.read("view")), write_view)},
    "polaraxes": {**OF_AXES, "RMinorGrid": minor("y"), "ThetaMinorGrid": minor("x"), **limits("r", "RLim", "rlim"), **limits("theta", "ThetaLim", "thetalim")},
    "figure": {**{k: BASE[k] for k in ("Type", "Tag", "UserData", "Children")}, "Colormap": (map_of, None), "Number": (lambda t: np.float64(t.figure.number), None),
               "Name": (lambda t: word(t.figure.label), lambda t, v: setattr(t.figure, "label", t.need(word_of(v)))), "CurrentAxes": (current_axes, write_axes),
               **kept("Position", four, row([100, 100, 560, 420])), **kept("Color", figure_color, row([1, 1, 1])), **kept("NumberTitle", yes, on_off(True)), **kept("Visible", yes, on_off(True)),
               **kept("Units", units, word("pixels"))},
}
CUT = {"LineWidth": 5, "LineStyle": 5, "MarkerSize": 7, "DisplayName": 7, "FontSize": 5, "FontWeight": 5}


def name_in(kind, w):
    low = w.lower()
    exact = next((n for n in TABLE[kind] if n.lower() == low), None)
    return exact or next((n for n, k in CUT.items() if n in TABLE[kind] and len(low) >= k and n.lower().startswith(low)), None)


def there(at, name):
    """Does this object have the property? Some belong to a part of the objects of their type only."""
    thing, axes = at[0], at[1]
    if name == "Position":
        return isinstance(thing, (X.Item, X.Figure))
    if name in ("ThetaData", "RData"):
        return axes is not None and axes.polar
    return not (name in ("XData", "YData") and isinstance(thing, X.Item) and thing in axes.plots and (axes.polar or thing.word == "pie"))


def spot(names, r, name, what):
    at = find(O.figures(names), r)
    if not at:
        raise O.EngineError("gone", what)
    row_ = TABLE[kind_of(at[0])].get(name) if there(at, name) else None
    t = Spot(names, *at, name)
    return t, row_ or t.bad("noprop")


def get(names, r, name, what):
    t, (read, _) = spot(names, r, name, what)
    return read(t)


def put_in(names, r, name, v, what):
    t, (_, write) = spot(names, r, name, what)
    if write is None:
        t.bad("propread" if name in ("Type", "Children") else "noset")
    write(t, v)
    if not t.sent:
        touch(names)
    t.figs.follow()


def known(names, r, v, what):
    """The property that a text names, for an object."""
    w = word_of(v)
    if w is None:
        raise O.EngineError("needtext", what)
    at = find(O.figures(names), r)
    if not at:
        raise O.EngineError("gone", what)
    name = name_in(kind_of(at[0]), w)
    if not name:
        raise O.EngineError("noprop", w)
    return name


# ---- functions -----
def fail(code, what):
    raise O.EngineError(code, what)


def live(names, v, what):
    """The objects in a value, down the columns, all of them there."""
    figs = O.figures(names)
    got = ids_of(figs, v)
    if got is None:
        fail("handleneed", what)
    if not all(r is not None and find(figs, r) for r in got):
        fail("gone", what)
    return list(objects(*O.shape(v), got).reshape(-1, order="F"))


def set_all(names, args):
    every, k = live(names, args[0], "set"), 1
    while k < len(args):
        v = args[k]
        if O.is_struct(v) and not is_objects(v) and not O.object_of(v):
            if v.v.size != 1:
                fail("proppairs", "set")
            for name, x in v.v[0, 0].items():
                for r in every:
                    put_in(names, r, known(names, r, word(name), "set"), x, "set")
            k += 1
            continue
        if k + 1 >= len(args):
            fail("proppairs", "set")
        x = args[k + 1]
        if O.is_cell(v):
            keys = list(v.v.reshape(-1, order="F"))
            if not O.is_cell(x) or x.v.shape[1] != len(keys) or x.v.shape[0] not in (1, len(every)):
                fail("proppairs", "set")
            for i, r in enumerate(every):
                for j, key in enumerate(keys):
                    put_in(names, r, known(names, r, key, "set"), x.v[0 if x.v.shape[0] == 1 else i, j], "set")
        else:
            for r in every:
                put_in(names, r, known(names, r, v, "set"), x, "set")
        k += 2


def get_all(names, args):
    every = live(names, args[0], "get")
    if not every:
        return np.zeros((0, 0))
    if len(args) == 1:
        at = [find(O.figures(names), r) for r in every]
        kinds = {kind_of(a[0]) for a in at}
        if len(kinds) > 1:
            fail("getmix", "get")
        keys = sorted((n for n in TABLE[kinds.pop()] if there(at[0], n)), key=str.lower)
        return O.Struct(keys, objects(len(every), 1, [{n: get(names, r, n, "get") for n in keys} for r in every]))
    if O.is_cell(args[1]):
        keys = list(args[1].v.reshape(-1, order="F"))
        return cell(len(every), len(keys), [get(names, r, known(names, r, key, "get"), "get") for r in every for key in keys])
    got = [get(names, r, known(names, r, args[1], "get"), "get") for r in every]
    return got[0] if len(got) == 1 else cell(len(got), 1, got)


def find_objects(names, args):
    figs, args, first = O.figures(names), list(args), None
    if args and word_of(args[0]) is None:
        first = [find(figs, r)[0] for r in live(names, args.pop(0), "findobj")]
    alone = bool(args) and (word_of(args[0]) or "").lower() == "flat"
    args = args[alone:]
    if len(args) % 2:
        fail("proppairs", "findobj")
    if first is None:
        first = [figs.open[n] for n in reversed(figs.turn)]
    # Level by level.
    seen, level = [], first
    while level:
        seen += level
        level = [] if alone else [x for thing in level for x in children(thing, True)]

    def fits(thing):
        at, kind = find(figs, ref(thing)), kind_of(thing)
        for key, x in zip(args[::2], args[1::2]):
            w = word_of(key)
            if w is None:
                fail("needtext", "findobj")
            if w.lower() == "-property":
                if not name_in(kind, word_of(x) or ""):
                    return False
                continue
            if w.startswith("-"):
                fail("proppairs", "findobj")
            name = name_in(kind, w)
            if not name or not there(at, name):
                return False
            value = get(names, ref(thing), name, "findobj")
            if not ((word_of(x) or "").lower() == kind if name == "Type" else O.same_value(word_on(value) if word_of(x) is not None else value, x)):
                return False
        return True
    found = [t for t in seen if fits(t)]
    return value_of(found) if found else box(0, 0, [])


def current(names):
    """The current axes, made when there is none."""
    figs = O.figures(names)
    f = figs.current()
    if f is None or f.axes.get(f.place) is None or f.axes[f.place].ghost:
        touch(names)
        f = f or figs.add()
        f.now().ghost = False
    return f.axes[f.place]


def axes_in(names, v, what):
    got = ids_of(O.figures(names), v)
    at = find(O.figures(names), got[0]) if got and len(got) == 1 and got[0] else None
    if got is not None and len(got) == 1 and not at:
        fail("gone", what)
    return at[0] if at and isinstance(at[0], X.Axes) else fail("axesneed", what)


def call(node, names, n=1):
    """The outputs of gca, get, set and the others."""
    name, figs = node[1], O.figures(names)
    args = O.evaluate_all(node[2:], names)
    fewest, most = O.HANDLES[name]
    if not fewest <= len(args) <= most:
        fail("arity", name)
    if name == "gca":
        return [one(current(names))]
    if name == "gcf":
        if figs.current() is None:
            emit(names, "figure", {"open": None}, True)
            figs.apply("figure", {"open": None})
        return [one(figs.current())]
    if name == "axes":
        # axes('FontSize', 14): the names and the values of the new axes.
        pairs = args if args and word_of(args[0]) is not None else []
        if len(pairs) % 2:
            fail("proppairs", name)
        if args and not pairs:
            if len(args) > 1:
                fail("axesneed", name)
            a = axes_in(names, args[0], name)
            touch(names)
            figs.turn_to(a, True)
            return [one(a)]
        f = figs.current()
        if f and f.axes.get(f.place) and not f.axes[f.place].ghost:
            fail("axesover", name)
        a = one(current(names))
        for key, v in zip(pairs[::2], pairs[1::2]):
            put_in(names, ref(current(names)), known(names, ref(current(names)), key, name), v, name)
        return [a]
    if name == "linkaxes":
        got = [r and find(figs, r) for r in refs_of(args[0])] if is_objects(args[0]) else []
        by = "xy" if len(args) < 2 else (word_of(args[1]) or "").lower()
        if not got or not all(at and isinstance(at[0], X.Axes) and not at[0].polar for at in got) or by not in ("x", "y", "xy", "off"):
            fail("linkaxes", name)
        touch(names)
        figs.link([at[0] for at in got], by)
        return []
    if name == "cla":
        words = [v for v in args if word_of(v) is not None]
        a = axes_in(names, args[0], name) if len(args) > len(words) else current(names)
        if len(args) - len(words) > 1 or len(words) > 1 or (words and word_of(words[0]).lower() != "reset"):
            fail("claarg", name)
        touch(names)
        a.clear(bool(words))
        figs.follow()
        return [one(a)]
    if name == "clabel":
        at = find(figs, refs_of(args[1])[0]) if is_objects(args[1]) and args[1].v.size == 1 else None
        if not at or kind_of(at[0]) != "contour" or numbers(args[0]) is None:
            fail("clabel", name)
        put_in(names, refs_of(args[1])[0], "ShowText", word("on"), name)
        return []
    if name == "get":
        return [get_all(names, args)]
    if name == "set":
        set_all(names, args)
        return []
    if name == "delete":
        got = ids_of(figs, args[0])
        if got is None:
            fail("handleneed", name)
        if not is_objects(args[0]) and None in got:
            fail("gone", name)
        for r in got:
            at = r and find(figs, r)
            if at:
                touch(names)
                figs.drop(*at)
                figs.follow()
        return []
    if name == "findobj":
        return [find_objects(names, args)]
    if name == "gobjects":
        r, c = O.size_args(name, args) if args else (0, 0)
        return [box(r, c, [HOLE] * (r * c))]
    rows, cols = O.shape(args[0])
    if name == "isvalid":
        if not is_objects(args[0]):
            fail("handleneed", name)
        return [flags(rows, cols, [r is HOLE or find(figs, r) for r in refs_of(args[0])])]
    if name == "isprop":
        live(names, args[0], name)
        w = word_of(args[1])
        if w is None:
            fail("needtext", name)
        return [flags(rows, cols, [name_in(kind_of(find(figs, r)[0]), w) for r in ids_of(figs, args[0])])]
    kind = None
    if len(args) > 1:
        kind = word_of(args[1])
        if kind is None:
            fail("needtext", name)
    got = ids_of(figs, args[0]) or [None] * (rows * cols)
    return [flags(rows, cols, [bool(r) and (at := find(figs, r)) is not None and (kind is None or kind_of(at[0]) == kind.lower()) for r in got])]


# ---- the statements that draw -----
def emit(names, kind, what, quiet):
    """What an expression drew or changed goes out at once, before the value of its line."""
    O.emit(names, ("quiet", (kind, what)) if quiet else (kind, what))


def touch(names):
    """An object changed. The page does that change too, and the batteries leave it out."""
    O.emit(names, ("object", None))


OWN_OPTIONS = {**dict.fromkeys(O.LINED, O.LINE_NAMES), **dict.fromkeys(O.FILLED, {"facecolor", "displayname"}), **dict.fromkeys(O.WRITTEN, {"fontsize", "fontweight", "color"}),
               "text": {"fontsize", "fontweight", "color", "horizontalalignment"}}


def statement(node, names, values=None):
    """A plot word as (axes, kind, what, sets): the axes it names or None, what oracle.figure_call gives, and the properties to set
    after it, as pairs."""
    name, figs = node[1], O.figures(names)
    values = list(O.evaluate_all(node[2:], names) if values is None else values)
    at = picked = None

    def lines_first():
        nonlocal at, picked, values
        if name != "legend" or not values or not is_objects(values[0]):
            return
        found = [find(figs, r) for r in values[0].v.reshape(-1, order="F") for r in [r["ref"]]]
        if None in found:
            fail("gone", name)
        if len(found) == 1 and isinstance(found[0][0], X.Axes) and at is None:
            return
        if not found or not all(isinstance(t, X.Item) and t in X.entries(a) and a is found[0][1] for t, a, _, _ in found):
            fail("legendneed", name)
        picked, at, values = [t for t, *_ in found], at or found[0][1], values[1:]
    lines_first()
    if values and is_objects(values[0]):
        found = [find(figs, r) for r in refs_of(values[0])]
        if len(found) != 1 and name != "close":
            fail("axesneed", name)
        if None in found:
            fail("gone", name)
        if name in ("figure", "close", "clf"):
            if len(values) > 1 or any(not isinstance(t, X.Figure) for t, *_ in found):
                fail("figneed", name)
            if name == "clf":
                return found[0][0], "figure", {"clf": True}, []
            values = [np.float64(found[0][0].number)]
        else:
            if not isinstance(found[0][0], X.Axes) or name in NO_AXES:
                fail("axesneed", name)
            if name == "subplot":
                if len(values) > 1:
                    fail("axesneed", name)
                return found[0][0], "turn", None, []
            at, values = found[0][0], values[1:]
            lines_first()
    sets = []
    if name == "stem":
        k = next((i for i, v in enumerate(values) if O.lower_of(v) == "filled"), 0)
        if k:
            values.pop(k)
            sets.append(("MarkerFaceColor", word("auto")))
    kind = name if name == "figure" else "text" if name in TITLES else "subplottext" if name == "sgtitle" else KINDS.get(name)
    if kind:
        k = len(values)
        while k > 1 and word_of(values[k - 2]) is not None and (key := name_in(kind, word_of(values[k - 2]))) and (name != "legend" or key in LEGEND):
            k -= 2
        rest = []
        for key, v in zip(values[k::2], values[k + 1::2]):
            if word_of(key).lower() in OWN_OPTIONS.get(name, ()):
                rest += [key, v]
            else:
                sets.append((name_in(kind, word_of(key)), v))
        values = values[:k] + rest
        if name == "figure" and k > 1:
            fail("noprop", word_of(values[k - 2]) or name)
        if name == "figure" and k == 1 and sets:
            fail("arity", name)
    kind, what = O.figure_call(("call", name, *(("value", v) for v in values)), names)
    # legend('off', 'Location', 'best'): no legend stays to take the option.
    if sets and name in ("legend", "colorbar") and not what[name]:
        fail("legendopt" if name == "legend" else "onoff", name)
    if picked is not None:
        what = {**what, "picked": picked}
    return at, kind, what, sets


def shown_of(what):
    """What goes out: without the lines that a legend names, which only the figures need."""
    return {k: v for k, v in what.items() if k != "picked"} if isinstance(what, dict) else what


def act(names, name, at, kind, what):
    """Does a statement in the figures."""
    figs = O.figures(names)
    if kind == "turn":
        figs.turn_to(at)
        return
    if isinstance(at, X.Figure):
        figs.clear(at)
        return
    bad = figs.at(at, lambda: figs.apply(kind, what)) if kind in ("draw", "figure", "#parts") else None
    if bad:
        fail(bad, name)


def made_by(names, name, at, kind, what):
    """What a statement drew or changed, as things of the figures."""
    figs = O.figures(names)
    if kind == "draw":
        return list(figs.last)
    if isinstance(at, X.Figure):
        return [at]
    f = figs.current()
    if name in ("figure", "clf"):
        return [f]
    if name == "sgtitle":
        return [f.top]
    a = at or f.axes[f.place]
    if name in ("legend", "colorbar"):
        return [getattr(a, name)]
    if name in TITLES:
        return [a.right.word if name == "ylabel" and a.y_axis() is a.right else a.words[name]]
    return [a]


def set_made(names, name, made, sets):
    for thing in made:
        for key, v in sets:
            put_in(names, ref(thing), key, v, name)


def plotted(node, names, quiet):
    """A plot word alone on its line, as oracle._line gives it."""
    name = node[1]
    at, kind, what, sets = statement(node, names)
    act(names, name, at, kind, what)
    if kind == "turn":
        touch(names)
        return "rng", None
    if not sets:
        return kind, shown_of(what)
    emit(names, kind, shown_of(what), quiet)
    set_made(names, name, made_by(names, name, at, kind, what), sets)
    return "rng", None


def given_by(node, names):
    """h = plot(x): the objects of what it drew, down a column, or in a row for bar, area and pie. contour gives its matrix first."""
    name = node[1]
    at, kind, what, sets = statement(node, names)
    if kind == "rng" or (name in ("legend", "colorbar") and not what[name]):
        fail("noval", name)
    act(names, name, at, kind, what)
    touch(names) if kind == "turn" else emit(names, kind, shown_of(what), True)
    if name == "close":
        return [np.float64(1)]
    if name in ("contour", "contourf") and not what["series"]:
        return [np.zeros((2, 0))]
    made = made_by(names, name, at, kind, what)
    set_made(names, name, made, sets)
    objects_ = value_of(made, name in ("bar", "barh", "area", "pie"))
    return [get(names, ref(made[0]), "ContourMatrix", name), objects_] if name in ("contour", "contourf") else [objects_]


def map_given(node, names):
    """map = colormap('hot') and map = colormap(ax)."""
    values = O.evaluate_all(node[2:], names)
    if len(values) == 1 and is_objects(values[0]) and values[0].v.size == 1:
        at = find(O.figures(names), refs_of(values[0])[0])
        if at and isinstance(at[0], X.Axes):
            return get(names, ref(at[0]), "Colormap", "colormap")
    at, kind, what, _ = statement(node, names, values)
    act(names, "colormap", at, kind, what)
    emit(names, kind, what, True)
    f = O.figures(names).current()
    return map_of(Spot(names, None, at or f.axes[f.place], None, f, "colormap"))


# ---- operations -----
def numbers_of(names, v):
    figs = O.figures(names)
    return O.tidy(np.array([number_of(figs, r) for r in refs_of(v)], dtype=np.float64).reshape(v.v.shape))


def objects_of(names, v, what):
    """The objects of numbers put in an array of objects."""
    got = None if O.is_char(v) or O.is_str(v) else ids_of(O.figures(names), v)
    if got is None or None in got:
        fail("handleassign", what)
    return box(*O.shape(v), got)


def same(names, kind, left, right):
    """h == g, for objects or one side of numbers."""
    for v in (left, right):
        if O.is_fn(v) or O.is_cell(v) or (O.is_struct(v) and not is_objects(v)):
            fail("handleop", kind)

    def plain(v):
        if is_objects(v):
            return numbers_of(names, v)
        return O.tidy(np.full(O.shape(v), np.nan)) if O.is_char(v) or O.is_str(v) else O.to_double(v)
    return plain(left), plain(right)


# ---- what an object shows on the command line -----
LINES = "Color LineStyle LineWidth Marker MarkerSize MarkerFaceColor BaseValue ThetaData RData XData YData ZData"
SHOWS = {**dict.fromkeys(("line", "stair", "stem"), LINES), "functionline": "XRange Color LineStyle LineWidth", "bar": "BarLayout BarWidth FaceColor EdgeColor BaseValue XData YData",
         "area": "FaceColor EdgeColor LineStyle LineWidth BaseValue XData YData",
         "histogram": "Values NumBins BinEdges BinWidth BinLimits Normalization FaceColor EdgeColor",
         "scatter": "Marker MarkerEdgeColor MarkerFaceColor LineWidth XData YData ZData SizeData CData",
         "errorbar": "Color LineStyle LineWidth Marker XData YData XNegativeDelta XPositiveDelta YNegativeDelta YPositiveDelta", "patch": "FaceColor FaceAlpha EdgeColor LineStyle XData YData",
         "surface": "EdgeColor LineStyle FaceColor FaceAlpha XData YData ZData CData", "contour": "LineColor LineStyle LineWidth Fill LevelList XData YData ZData", "image": "CData CDataMapping", "quiver": "Color LineStyle LineWidth XData YData UData VData",
         "constantline": "InterceptAxis Value Color LineStyle LineWidth Label DisplayName", "text": "String FontSize FontWeight Color HorizontalAlignment Position",
         "subplottext": "String FontSize FontWeight Color HorizontalAlignment", "legend": "String Location Orientation FontSize", "colorbar": "Limits", "axes": "XLim YLim XScale YScale", "polaraxes": "ThetaLim RLim",
         "hggroup": "Children Visible Tag", "figure": "Number Name Color Position Units"}


def shown_as(v):
    """The value of a property: numbers in a row, or the size and the class of a larger one."""
    if is_onoff(v):
        return "on" if v[0, 0] else "off"
    if O.is_char(v):
        return f"'{O.text_of(v)}'"
    rows, cols = O.shape(v)
    if rows + cols == 0:
        return "[]"
    if O.is_box(v) or O.is_struct(v) or rows != 1 or not 0 < cols <= 10:
        return f"[{rows}×{cols} {O.class_of(v)}]"
    items = [short(x) if not math.isfinite(x) else "%.15g" % x for x in O.as2d(v).reshape(-1).astype(np.float64).tolist()]
    return items[0] if cols == 1 else "[" + " ".join(items) + "]"


def described(names, v):
    """What the command line shows for objects: the class and the main properties of one, and the classes of some."""
    figs, items = O.figures(names), refs_of(v)
    last = lambda r: CLASSES[r.kind].split(".")[-1]  # noqa: E731
    title = lambda r: last(r) if r.kind == "placeholder" or find(figs, r) else "handle to deleted " + last(r)  # noqa: E731
    if len(items) != 1:
        rows, cols = v.v.shape
        kinds = {last(r) for r in items}
        name = kinds.pop() if len(kinds) == 1 else "graphics" if items else "empty GraphicsPlaceholder"
        lines = ["  " + "    ".join(map(title, items[i * cols:(i + 1) * cols])) for i in range(rows if items else 0)]
        return "\n".join([f"{rows}×{cols} {name} array" + (":" if items else ""), *lines])
    r = items[0]
    at = find(figs, r)
    if not at:
        return title(r)
    got = []
    for name in SHOWS[r.kind].split():
        if name in TABLE[r.kind] and there(at, name) and not (name == "ZData" and at[0].s.get("z") is None):
            got.append((name, shown_as(get(names, r, name, "get"))))
    name = f" ({at[3].number})" if r.kind == "figure" else f" ({got[0][1][1:-1] if got[0][1][0] == chr(39) else ''})" if r.kind == "text" else ""
    wide = max(len(key) for key, _ in got)
    return "\n".join([f"{last(r)}{name} with properties:", *(f"  {key.rjust(wide)}: {text}" for key, text in got)])
