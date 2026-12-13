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
# EXAMPLES (name to text), the Doc tab of _data/alisti_doc.json as DOC, harness.js and one battery.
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
SOURCES = ["literal.js", "arithmetic.js", "functions.js", "complex.js", "matrix.js", "data.js", "text.js", "random.js", "syntax.js", "workspace.js", "engine.js", "program.js", "numeric.js", "fourier.js", "eigen.js", "figure.js"]

PAGE = """<!doctype html><meta charset="utf-8"><pre id="out"></pre>
{scripts}
<script>
document.getElementById('out').textContent = JSON.stringify(window.__crash ? {{ crash: window.__crash }} : {{ cases }});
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
    examples = {p.stem: p.read_text(encoding="utf-8") for p in sorted(EXAMPLES.glob("*.alt"))}
    # As JSON inside a script: < is written as \u003c, so no text in a script can end the tag.
    examples = "<script>\nconst EXAMPLES = " + json.dumps(examples).replace("<", "\\u003c") + ";\n</script>"
    # The Doc tab of the page, whose examples doc.test.js runs.
    doc = json.loads(DOC.read_text(encoding="utf-8"))
    examples += "\n<script>\nconst DOC = " + json.dumps(doc).replace("<", "\\u003c") + ";\n</script>"
    # The battery runs inside try, so an error in it is written out instead of a short list of cases.
    body = script(battery).replace("<script>\n", "<script>\ntry {\n", 1)
    body = body.replace("\n</script>", "\n} catch (e) { window.__crash = String((e && e.stack) || e); }\n</script>")
    page = PAGE.format(scripts="\n".join(script(f) for f in files) + "\n" + examples + "\n" + body)
    with tempfile.TemporaryDirectory() as tmp:
        file = Path(tmp) / "battery.html"
        file.write_text(page, encoding="utf-8")
        r = subprocess.run(["timeout", "120", "chromium", "--headless=new", "--no-sandbox", "--disable-gpu",
                            "--dump-dom", file.as_uri()], capture_output=True, text=True)
    m = re.search(r'<pre id="out">(.*?)</pre>', r.stdout, re.S)
    if not m or not m.group(1):
        sys.exit(f"{name}: Chromium wrote nothing.\n{r.stderr[-2000:]}")
    data = json.loads(html.unescape(m.group(1)))
    if "crash" in data:
        sys.exit(f"{name}: the battery stopped.\n{data['crash']}")
    cases = data["cases"]
    out = TESTS / f"{name}.json"
    lines = ",\n".join("    " + line(c) for c in cases)
    out.write_text(
        "{\n"
        f'  "source": "alisti/src/{name}.js",\n'
        f'  "battery": "alisti/tests/{name}.test.js",\n'
        '  "made_by": "python3 alisti/tests/run_js.py",\n'
        f'  "count": {len(cases)},\n'
        '  "cases": [\n' + lines + "\n  ]\n}\n",
        encoding="utf-8",
    )
    print(f"{out.relative_to(TESTS.parent.parent)}: {len(cases)} cases")


def main():
    names = sys.argv[1:] or sorted(p.name[: -len(".test.js")] for p in TESTS.glob("*.test.js"))
    for name in names:
        run(name)


if __name__ == "__main__":
    main()
