#!/usr/bin/env python3
"""
  Alisti Battery Runner

  Copyright (c) 2026, Augusto Damasceno.
  All rights reserved.

  SPDX-License-Identifier: BSD-2-Clause
"""

__author__ = "Augusto Damasceno"
__version__ = "0.1"
__copyright__ = "Copyright (c) 2026, Augusto Damasceno."
__license__ = "BSD-2-Clause"

# Runs each battery (*.test.js) in headless Chromium and writes its cases to <name>.json.
#
#     python3 alisti/tests/run_js.py            # every battery
#     python3 alisti/tests/run_js.py engine     # one battery
#     python3 alisti/tests/run_js.py --seed 777 # every battery with another seed, into alisti/tests/seed-777/
#
# run_all.py runs only the batteries and the tests that a change reaches.
#
# The json says what it was made from: made_from is a hash of the files of the page, and seed is the seed of the random
# cases. common.load() refuses a json whose hash is not the one of the present files, or whose count is not the number
# of its cases. The old json is deleted before the battery runs, so a battery that dies leaves none.
#
# A page has only the files of alisti/src/ that its battery needs (needed): the ones it names, the ones these name, and so
# on. A change in any other file cannot change the json, so made_from leaves it out. Two things keep that true. A
# module that is not on the page stops the battery when something reads it. And each module is frozen as soon as its
# file ran, so a file that changes the module of another one stops the batteries that have both.
#
# Each page also has harness.js, the battery and what the battery reads: the example scripts of alisti/examples/ as
# EXAMPLES (area/name to text), the Doc tab of _data/alisti_doc.json as DOC and the palettes of
# _data/alisti_colors.json as COLORS. Then test_<name>.py checks every case of <name>.json against NumPy.
# Needs chromium.

import hashlib
import html
import json
import re
import subprocess
import sys
import tempfile
from functools import lru_cache
from pathlib import Path

TESTS = Path(__file__).resolve().parent
SRC = TESTS.parent / "src"
# Load order: each file may use the ones before it.
EXAMPLES = TESTS.parent / "examples"
DOC = TESTS.parent.parent / "_data" / "alisti_doc.json"
COLORS = DOC.with_name("alisti_colors.json")
SOURCES = ["literal.js", "arithmetic.js", "functions.js", "special.js", "complex.js", "matrix.js", "data.js", "text.js", "random.js", "syntax.js", "workspace.js", "cell.js", "strings.js", "pattern.js", "fuzzy.js", "numbers.js", "solve.js", "interp.js", "sets.js", "helpers.js", "language.js", "stats.js", "signal.js", "control.js", "optim.js", "schur.js", "types.js", "plots.js", "handles.js", "engine.js", "program.js", "numeric.js", "fourier.js", "eigen.js", "linalg.js", "bits.js", "figure.js", "axes.js", "layout.js", "session.js", "calculator.js"]

# The modules that the functions of harness.js use, for a battery that calls them.
HARNESS = {"attempt": ["AlistiError"], "runScript": ["AlistiError", "program", "workspace"], "runPlain": ["AlistiError", "program", "workspace"]}

# The seed of harness.js. Another one goes in the address of the page, and its json into a folder of its own.
SEED = 20261211

# Size of the parts a battery is run in (see run), so no step holds a whole large battery in memory.
PART_BYTES = 4_000_000
FIRST_CASES = 2000
# Batteries whose cases are few and large take parts of a fixed number of cases.
FIXED_CASES = {"program": 10}

PAGE = """<!doctype html><meta charset="utf-8"><pre id="out"></pre>
<script>
window.__absent = new Set();
globalThis.Alisti = {{}};
for (const name of {absent}) Object.defineProperty(Alisti, name, {{ get() {{ window.__absent.add(name); }} }});
</script>
{scripts}
<script>
if (!window.__crash && window.__absent.size) window.__crash = `it reads ${{[...window.__absent].join(', ')}}, which run_js.py did not load`;
document.getElementById('out').textContent = JSON.stringify(window.__crash ? {{ crash: window.__crash }} : {{ cases, total }});
</script>
"""


def script(code):
    if "</script" in code.lower():
        sys.exit("A file of code has </script, which would end the page early.")
    return f"<script>\n{code}\n</script>"


def folder(seed):
    """Where the json files of a seed are: alisti/tests/ for SEED, alisti/tests/seed-<seed>/ for any other."""
    return TESTS if seed == SEED else TESTS / f"seed-{seed}"


@lru_cache(maxsize=None)
def modules():
    """The file of alisti/src/ that makes each module (A.name = ...), and the files that each file needs: the ones whose
    modules it names. A name in a comment counts too, so at worst a page has a file more."""
    texts = {s: (SRC / s).read_text(encoding="utf-8") for s in SOURCES}
    home = {}
    for s, text in texts.items():
        makes = re.findall(r"^\s*A\.(\w+) = ", text, re.M)
        if not makes or any(m in home for m in makes):
            sys.exit(f"alisti/src/{s} makes no module, or one that another file makes.")
        home.update((m, s) for m in makes)
    return home, {s: {home[m] for m in re.findall(r"\bA\.(\w+)", text) if m in home} - {s} for s, text in texts.items()}


def battery(name):
    return (TESTS / f"{name}.test.js").read_text(encoding="utf-8")


def needs(text):
    """The files of alisti/src/ that a battery with this text needs, in the order of SOURCES."""
    home, uses = modules()
    named = re.findall(r"\b(?:Alisti|A)\.(\w+)", text)
    named += [m for f, names in HARNESS.items() if re.search(rf"\b{f}\b", text) for m in names]
    wait, seen = [home[m] for m in named if m in home], set()
    while wait:
        s = wait.pop()
        if s not in seen:
            seen.add(s)
            wait += uses[s]
    return [s for s in SOURCES if s in seen]


def data_of(text):
    """What a battery with this text reads besides code: which of EXAMPLES, DOC and COLORS it names."""
    return [d for d in ("EXAMPLES", "DOC", "COLORS") if re.search(rf"\b{d}\b", text)]


@lru_cache(maxsize=None)
def made_from(name):
    """SHA-256 of what the page of a battery is made of: the files of alisti/src/ it needs, harness.js and the battery,
    and the example scripts, the Doc tab and the palettes when the battery reads them. Line ends count as \n."""
    text = battery(name)
    data = data_of(text)
    files = [SRC / s for s in needs(text)] + [TESTS / "harness.js", TESTS / f"{name}.test.js"]
    files += sorted(EXAMPLES.rglob("*.alt")) if "EXAMPLES" in data else []
    files += [DOC] if "DOC" in data else []
    files += [COLORS] if "COLORS" in data else []
    h = hashlib.sha256()
    for p in files:
        h.update(p.relative_to(TESTS.parent.parent).as_posix().encode("utf-8") + b"\0")
        h.update(p.read_bytes().replace(b"\r\n", b"\n") + b"\0")
    return h.hexdigest()


def line(case):
    """One case as JSON, letters as they are. A lone surrogate (half of a UTF-16 pair, as text may hold) has no
    UTF-8 form, so such a case keeps its \\u escapes."""
    text = json.dumps(case, ensure_ascii=False)
    try:
        text.encode("utf-8")
    except UnicodeEncodeError:
        text = json.dumps(case)
    return text


def page(text):
    """The page of a battery with this text."""
    home, _ = modules()
    files = needs(text)
    parts = []
    for s in files:
        parts += [script((SRC / s).read_text(encoding="utf-8")), "<script>" + "".join(f"Object.freeze(Alisti.{m});" for m in home if home[m] == s) + "</script>"]
    parts.append(script((TESTS / "harness.js").read_text(encoding="utf-8")))
    data, values = data_of(text), {}
    if "EXAMPLES" in data:
        values["EXAMPLES"] = {p.relative_to(EXAMPLES).with_suffix("").as_posix(): p.read_text(encoding="utf-8")
                              for p in sorted(EXAMPLES.rglob("*.alt"))}
    if "DOC" in data:  # the Doc tab of the page, whose examples doc.test.js runs
        values["DOC"] = json.loads(DOC.read_text(encoding="utf-8"))
    if "COLORS" in data:  # the palettes of the Colors menu, which colors.test.js draws with
        values["COLORS"] = json.loads(COLORS.read_text(encoding="utf-8"))
    # As JSON inside a script: < is written as \u003c, so no text in a script can end the tag.
    parts += [f"<script>\nconst {k} = " + json.dumps(v).replace("<", "\\u003c") + ";\n</script>" for k, v in values.items()]
    # The battery runs inside try, so an error in it is written out instead of a short list of cases.
    body = script(text).replace("<script>\n", "<script>\ntry {\n", 1)
    body = body.replace("\n</script>", "\n} catch (e) { window.__crash = String((e && e.stack) || e); }\n</script>")
    return PAGE.format(absent=json.dumps([m for m in home if home[m] not in files]), scripts="\n".join([*parts, body]))


def run(name, seed=SEED):
    folder(seed).mkdir(exist_ok=True)
    out = folder(seed) / f"{name}.json"
    part = out.with_suffix(".json.part")
    # A battery that dies must not leave the json of an older run, which its test would read.
    out.unlink(missing_ok=True)
    with tempfile.TemporaryDirectory() as tmp, part.open("w", encoding="utf-8") as f:
        file = Path(tmp) / "battery.html"
        file.write_text(page(battery(name)), encoding="utf-8")
        # Parts of about PART_BYTES of JSON each. The first part takes FIRST_CASES; the next ones are sized by the
        # bytes per case seen so far. Every part runs the whole battery again, but keeps only its own cases.
        fixed = FIXED_CASES.get(name)
        start, size, total, written, cases = 0, fixed or FIRST_CASES, None, 0, 0
        while total is None or start < total:
            data = run_part(name, file, start, start + size, seed)
            if total is not None and data["total"] != total:
                sys.exit(f"{name}: {data['total']} cases in the part from {start}, and {total} in the parts before it.")
            total = data["total"]
            if len(data["cases"]) != max(0, min(start + size, total) - start):
                sys.exit(f"{name}: the part from {start} has {len(data['cases'])} cases, not {min(start + size, total) - start}.")
            cases += len(data["cases"])
            if start == 0:
                f.write("{\n"
                        f'  "source": "alisti/src/{name}.js",\n'
                        f'  "battery": "alisti/tests/{name}.test.js",\n'
                        '  "made_by": "python3 alisti/tests/run_js.py",\n'
                        f'  "made_from": "{made_from(name)}",\n'
                        f'  "seed": {seed},\n'
                        f'  "count": {total},\n'
                        '  "cases": [')
            for c in data["cases"]:
                text = "    " + line(c)
                f.write(("\n" if written == 0 else ",\n") + text)
                written += len(text)
            start += size
            size = fixed or max(1, int(PART_BYTES * start / max(written, 1)))
        f.write("\n  ]\n}\n")
    if cases != total:
        sys.exit(f"{name}: {cases} cases written, and the battery has {total}.")
    part.replace(out)
    print(f"{out.relative_to(TESTS.parent.parent)}: {total} cases")


def run_part(name, file, start, end, seed=SEED):
    """Runs the battery page in Chromium, keeping cases start to end - 1. Returns { cases, total }."""
    r = subprocess.run(["timeout", "120", "chromium", "--headless=new", "--no-sandbox", "--disable-gpu",
                        "--dump-dom", f"{file.as_uri()}#{start},{end},{seed}"], capture_output=True, text=True)
    m = re.search(r'<pre id="out">(.*?)</pre>', r.stdout, re.S)
    if not m or not m.group(1):
        sys.exit(f"{name}: Chromium wrote nothing.\n{r.stderr[-2000:]}")
    data = json.loads(html.unescape(m.group(1)))
    if "crash" in data:
        sys.exit(f"{name}: the battery stopped.\n{data['crash']}")
    return data


def main():
    args, seed = sys.argv[1:], SEED
    if "--seed" in args:
        at = args.index("--seed")
        if at + 1 >= len(args) or not args[at + 1].isdigit() or not 0 < int(args[at + 1]) < 2 ** 31:
            sys.exit("--seed takes a whole number from 1 to 2147483647.")
        seed = int(args[at + 1])
        del args[at:at + 2]
    names = args or sorted(p.name[: -len(".test.js")] for p in TESTS.glob("*.test.js"))
    for name in names:
        if not (TESTS / f"{name}.test.js").exists():
            sys.exit(f"There is no battery {name}.test.js.")
    for name in names:
        run(name, seed)


if __name__ == "__main__":
    main()
