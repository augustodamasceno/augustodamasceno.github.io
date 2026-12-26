#!/usr/bin/env python3
"""
  Alisti Doc Tests

  Copyright (c) 2026, Augusto Damasceno.
  All rights reserved.

  SPDX-License-Identifier: BSD-2-Clause
"""

__author__ = "Augusto Damasceno"
__version__ = "0.1"
__copyright__ = "Copyright (c) 2026, Augusto Damasceno."
__license__ = "BSD-2-Clause"

# Checks the Doc tab of the page (_data/alisti_doc.json) with doc.json, the run of each of its examples.
#
# Every function, constant, keyword and command has an entry. Every example runs to its end with no error, and gives
# what NumPy gives, statement by statement, as test_program.py checks a script. The lines the Doc shows under each
# example are the lines its run gives (doc.py writes them).

import json
import re
import unittest
from pathlib import Path

from common import load, report
from test_program import compare

CASES = load("doc")
DOC = json.loads((Path(__file__).resolve().parent.parent.parent / "_data" / "alisti_doc.json").read_text(encoding="utf-8"))
ENTRIES = [e for s in DOC["sections"] for e in s["entries"]]
EXAMPLES = [ex for e in ENTRIES for ex in e.get("examples", [])]


class Doc(unittest.TestCase):
    def test_every_name(self):
        """Each function, constant, keyword and command of Alisti has an entry, by its name or in its names."""
        (names,) = [c["out"] for c in CASES if c["fn"] == "names"]
        covered = {n for e in ENTRIES for n in e.get("names", [e["name"]])}
        # The commands run on the page, not in the engine: the list of the battery must be the one the page has, and
        # the worker must know each of them.
        pages = Path(__file__).resolve().parent.parent.parent / "assets" / "js" / "pages"
        listed = re.search(r"const COMMANDS = \[([^\]]*)\];", (pages / "alisti.js").read_text(encoding="utf-8"))
        self.assertIsNotNone(listed, "alisti.js has no COMMANDS list")
        on_page = re.findall(r"'([a-z]+)'", listed.group(1))
        self.assertEqual(sorted(on_page), sorted(names["commands"]), "COMMANDS of alisti.js and the commands of doc.test.js differ")
        worker = re.search(r"const COMMAND = /(.*)/;", (pages / "alisti-worker.js").read_text(encoding="utf-8")).group(1)
        self.assertEqual([c for c in on_page if not re.search(rf"[(|]{c}\b", worker)], [], "the worker does not run these commands")
        every = names["functions"] + names["keywords"] + names["commands"]
        missing = [n for n in every if n not in covered]
        report(self, "names", [f"{n} has no entry in the Doc" for n in missing], len(every))

    def test_entries(self):
        """Each entry has call forms, a text, and an example or a command to run."""
        bad = [e["name"] for e in ENTRIES if not e["forms"] or not e["text"] or not (e.get("examples") or e.get("commands"))]
        report(self, "entries", [f"{n} lacks forms, text or examples" for n in bad], len(ENTRIES))

    def test_examples(self):
        """Each example runs to its end and gives what NumPy gives."""
        runs = {c["in"]: c["out"] for c in CASES if c["fn"] == "doc"}
        bad, statements = [], 0
        for ex in EXAMPLES:
            js = runs.get(ex["code"])
            if js is None:
                bad.append(f"{ex['code']!r} is not in doc.json. Run run_js.py doc.")
                continue
            if js["error"]:
                bad.append(f"{ex['code']!r} stops with {js['error']}")
                continue
            why, n = compare(ex["code"], js)
            statements += n
            if why:
                bad.append(f"{ex['code']!r}: {why}")
        report(self, "examples", bad, len(EXAMPLES), f", {statements} statements as NumPy")

    def test_shown(self):
        """The lines under each example are the ones its run gives."""
        runs = {c["in"]: c["out"] for c in CASES if c["fn"] == "doc"}
        bad = [f"{ex['code']!r} shows {ex.get('out')}, its run gives {runs[ex['code']]['shown']}. Run doc.py."
               for ex in EXAMPLES if ex["code"] in runs and ex.get("out") != runs[ex["code"]]["shown"]]
        report(self, "shown", bad, len(EXAMPLES))


if __name__ == "__main__":
    unittest.main()
