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
#
# Each page has the files of alisti/src/ (in the order of SOURCES), the example scripts of alisti/examples/ as
# EXAMPLES (area/name to text), the Doc tab of _data/alisti_doc.json as DOC, harness.js and one battery.
# Then test_<name>.py checks every case of <name>.json against NumPy.
# Needs chromium.

import html
import json
import re
import subprocess
import sys
import tempfile
from pathlib import Path

TESTS = Path(__file__).resolve().parent
SRC = TESTS.parent / "src"
# Load order: each file may use the ones before it.
EXAMPLES = TESTS.parent / "examples"
DOC = TESTS.parent.parent / "_data" / "alisti_doc.json"
SOURCES = ["literal.js", "arithmetic.js", "functions.js", "special.js", "complex.js", "matrix.js", "data.js", "text.js", "random.js", "syntax.js", "workspace.js", "cell.js", "strings.js", "pattern.js", "fuzzy.js", "numbers.js", "solve.js", "interp.js", "sets.js", "language.js", "stats.js", "signal.js", "control.js", "optim.js", "types.js", "plots.js", "engine.js", "program.js", "numeric.js", "fourier.js", "eigen.js", "linalg.js", "bits.js", "figure.js", "layout.js", "session.js"]

# Size of the parts a battery is run in (see run), so no step holds a whole large battery in memory.
PART_BYTES = 4_000_000
FIRST_CASES = 2000
# Batteries whose cases are few and large take parts of a fixed number of cases.
FIXED_CASES = {"program": 10}

PAGE = """<!doctype html><meta charset="utf-8"><pre id="out"></pre>
{scripts}
<script>
document.getElementById('out').textContent = JSON.stringify(window.__crash ? {{ crash: window.__crash }} : {{ cases, total }});
</script>
"""


def script(path):
    code = path.read_text(encoding="utf-8")
    if "</script" in code.lower():
        sys.exit(f"{path} has </script, which would end the page early.")
    return f"<script>\n{code}\n</script>"


def line(case):
    """One case as JSON, letters as they are. A lone surrogate (half of a UTF-16 pair, as text may hold) has no
    UTF-8 form, so such a case keeps its \\u escapes."""
    text = json.dumps(case, ensure_ascii=False)
    try:
        text.encode("utf-8")
    except UnicodeEncodeError:
        text = json.dumps(case)
    return text


def run(name):
    battery = TESTS / f"{name}.test.js"
    files = [SRC / s for s in SOURCES] + [TESTS / "harness.js"]
    examples = {p.relative_to(EXAMPLES).with_suffix("").as_posix(): p.read_text(encoding="utf-8")
                for p in sorted(EXAMPLES.rglob("*.alt"))}
    # As JSON inside a script: < is written as \u003c, so no text in a script can end the tag.
    examples = "<script>\nconst EXAMPLES = " + json.dumps(examples).replace("<", "\\u003c") + ";\n</script>"
    # The Doc tab of the page, whose examples doc.test.js runs.
    doc = json.loads(DOC.read_text(encoding="utf-8"))
    examples += "\n<script>\nconst DOC = " + json.dumps(doc).replace("<", "\\u003c") + ";\n</script>"
    # The battery runs inside try, so an error in it is written out instead of a short list of cases.
    body = script(battery).replace("<script>\n", "<script>\ntry {\n", 1)
    body = body.replace("\n</script>", "\n} catch (e) { window.__crash = String((e && e.stack) || e); }\n</script>")
    page = PAGE.format(scripts="\n".join(script(f) for f in files) + "\n" + examples + "\n" + body)
    out = TESTS / f"{name}.json"
    part = out.with_suffix(".json.part")
    with tempfile.TemporaryDirectory() as tmp, part.open("w", encoding="utf-8") as f:
        file = Path(tmp) / "battery.html"
        file.write_text(page, encoding="utf-8")
        # Parts of about PART_BYTES of JSON each. The first part takes FIRST_CASES; the next ones are sized by the
        # bytes per case seen so far. Every part runs the whole battery again, but keeps only its own cases.
        fixed = FIXED_CASES.get(name)
        start, size, total, written = 0, fixed or FIRST_CASES, None, 0
        while total is None or start < total:
            data = run_part(name, file, start, start + size)
            total = data["total"]
            if start == 0:
                f.write("{\n"
                        f'  "source": "alisti/src/{name}.js",\n'
                        f'  "battery": "alisti/tests/{name}.test.js",\n'
                        '  "made_by": "python3 alisti/tests/run_js.py",\n'
                        f'  "count": {total},\n'
                        '  "cases": [')
            for c in data["cases"]:
                text = "    " + line(c)
                f.write(("\n" if written == 0 else ",\n") + text)
                written += len(text)
            start += size
            size = fixed or max(1, int(PART_BYTES * start / max(written, 1)))
        f.write("\n  ]\n}\n")
    part.replace(out)
    print(f"{out.relative_to(TESTS.parent.parent)}: {total} cases")


def run_part(name, file, start, end):
    """Runs the battery page in Chromium, keeping cases start to end - 1. Returns { cases, total }."""
    r = subprocess.run(["timeout", "120", "chromium", "--headless=new", "--no-sandbox", "--disable-gpu",
                        "--dump-dom", f"{file.as_uri()}#{start},{end}"], capture_output=True, text=True)
    m = re.search(r'<pre id="out">(.*?)</pre>', r.stdout, re.S)
    if not m or not m.group(1):
        sys.exit(f"{name}: Chromium wrote nothing.\n{r.stderr[-2000:]}")
    data = json.loads(html.unescape(m.group(1)))
    if "crash" in data:
        sys.exit(f"{name}: the battery stopped.\n{data['crash']}")
    return data


def main():
    names = sys.argv[1:] or sorted(p.name[: -len(".test.js")] for p in TESTS.glob("*.test.js"))
    for name in names:
        run(name)


if __name__ == "__main__":
    main()
