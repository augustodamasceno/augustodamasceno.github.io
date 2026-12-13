#!/usr/bin/env python3
"""
  Alisti Doc Writer

  Copyright (c) 2026, Augusto Damasceno.
  All rights reserved.

  SPDX-License-Identifier: BSD-2-Clause
"""

__author__ = "Augusto Damasceno"
__version__ = "0.1"
__copyright__ = "Copyright (c) 2026, Augusto Damasceno."
__license__ = "BSD-2-Clause"

# Writes under each example of the Doc tab (_data/alisti_doc.json) the lines it shows when it runs, from doc.json.
#
#     python3 alisti/tests/run_js.py doc && python3 alisti/tests/doc.py
#
# test_doc.py fails while an example's lines are not the ones its run gives, so run this after changing an example
# or the engine.

import json
from pathlib import Path

TESTS = Path(__file__).resolve().parent
DOC = TESTS.parent.parent / "_data" / "alisti_doc.json"


def main():
    runs = {c["in"]: c["out"] for c in json.loads((TESTS / "doc.json").read_text(encoding="utf-8"))["cases"]
            if c["fn"] == "doc"}
    doc = json.loads(DOC.read_text(encoding="utf-8"))
    count = 0
    for section in doc["sections"]:
        for entry in section["entries"]:
            for ex in entry.get("examples", []):
                if ex["code"] not in runs:
                    raise SystemExit(f"{ex['code']!r} is not in doc.json. Run run_js.py doc first.")
                ex["out"] = runs[ex["code"]]["shown"]
                count += 1
    DOC.write_text(json.dumps(doc, indent=1, ensure_ascii=False) + "\n", encoding="utf-8")
    print(f"{DOC.relative_to(TESTS.parent.parent)}: {count} examples")


if __name__ == "__main__":
    main()
