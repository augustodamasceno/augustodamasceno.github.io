#!/usr/bin/env python3
"""
  Alisti Test Runner Tests

  Copyright (c) 2026, Augusto Damasceno.
  All rights reserved.

  SPDX-License-Identifier: BSD-2-Clause
"""

__author__ = "Augusto Damasceno"
__version__ = "0.1"
__copyright__ = "Copyright (c) 2026, Augusto Damasceno."
__license__ = "BSD-2-Clause"

# Checks the rule that lets run_all.py skip a battery: its page has every file it reads, and no file changes the module of
# another one. Checks too that run_all.py --check finds what was not run. Needs chromium. Usage: python3 -m unittest discover -s alisti/tests -p test_run.py

import json
import subprocess
import sys
import tempfile
import unittest
from pathlib import Path
from unittest import mock

import run_all
import run_js

TESTS = Path(__file__).resolve().parent


class Run(unittest.TestCase):
    def battery(self, text):
        with tempfile.TemporaryDirectory() as tmp:
            file = Path(tmp) / "battery.html"
            file.write_text(run_js.page(text), encoding="utf-8")
            return run_js.run_part("a battery of this test", file, 0, 10)

    def test_needs(self):
        """A battery has the files it names and the ones these need, and no other."""
        self.assertEqual(run_js.needs("Alisti.literal.read('1')"), ["literal.js"])
        self.assertEqual(run_js.needs("const { x } = 1;"), [])
        self.assertIn("complex.js", run_js.needs("Alisti.matrix"))
        self.assertNotIn("engine.js", run_js.needs("Alisti.matrix"))
        self.assertEqual(set(run_js.SOURCES) - set(run_js.needs("runScript('1')")), {"layout.js", "session.js", "calculator.js"})

    def test_missing(self):
        """A battery that reads a module in a way that needs() cannot see stops, even inside a try. It works when it names it."""
        read = "let k = 0; try { k = Alisti['lit' + 'eral'].read('7'); } catch {} record('read', [], k);"
        with self.assertRaisesRegex(SystemExit, "literal, which run_js.py did not load"):
            self.battery(read)
        self.assertEqual(self.battery("// Alisti.literal\n" + read)["cases"], [{"fn": "read", "in": [], "out": 7}])

    def test_frozen(self):
        """No file can change the module of another one: every file is strict, so the write is an error."""
        for s in run_js.SOURCES:
            self.assertIn("\n  'use strict';\n", (run_js.SRC / s).read_text(encoding="utf-8"), s)
        with self.assertRaisesRegex(SystemExit, "read only|not extensible"):
            self.battery("(() => { 'use strict'; Alisti.literal.read = () => 1; })();")

    def test_watch(self):
        """run_all.py sees what a test reads: its json, its own modules, and its lines of floors.json."""
        with tempfile.TemporaryDirectory() as tmp:
            out = Path(tmp) / "read.json"
            r = subprocess.run([sys.executable, str(TESTS / "run_all.py"), "--watch", "test_literal", str(out)], capture_output=True, text=True)
            self.assertEqual(r.returncode, 0, r.stderr)
            read = json.loads(out.read_text(encoding="utf-8"))
        self.assertLessEqual({f"alisti/tests/{f}" for f in ("literal.json", "test_literal.py", "common.py", "run_js.py")}, set(read["files"]))
        self.assertFalse([f for f in read["files"] if f.startswith("alisti/src/") or f.endswith("floors.json")])
        self.assertTrue(read["floors"])
        self.assertTrue(all(k.startswith("test_literal: ") for k in read["floors"]))
        self.assertFalse(read["programs"])


    def test_check(self):
        """run_all.py --check names the battery, the test, the seeds or the audit that did not run with the present files."""
        entry = {"files": ["alisti/tests/literal.json", "alisti/tests/test_literal.py"], "folders": ["alisti/examples"], "of": ["test_literal"]}
        full = {"results": {"literal": run_all.sha("alisti/tests/literal.json")}, "tests": {}}
        for name in ("test_literal", "audit"):
            full["tests"][name] = {**entry, "sha": run_all.digest(name, entry), "seeds": run_all.SEEDS, "made": run_all.sha("alisti/AUDIT.md")}

        def said(change):
            record = json.loads(json.dumps(full))
            change(record["results"], record["tests"])
            with tempfile.TemporaryDirectory() as tmp:
                file = Path(tmp) / "record.json"
                file.write_text(json.dumps(record), encoding="utf-8")
                with mock.patch.object(run_all, "RECORD", file):
                    return run_all.check_record(["literal"], ["test_literal"])

        self.assertEqual(said(lambda results, tests: None), [])
        for change, words in (
            (lambda results, tests: results.clear(), "battery literal: alisti/tests/literal.json is not the one that was tested"),
            (lambda results, tests: tests.pop("test_literal"), "test_literal: it did not pass"),
            (lambda results, tests: tests["test_literal"].update(seeds=[run_js.SEED]), "test_literal: it did not pass with the seeds 777, 31337"),
            (lambda results, tests: tests["test_literal"].update(files=["alisti/src/literal.js"]), "test_literal: something it reads changed after it passed"),
            (lambda results, tests: tests["audit"].update(made="another"), "audit: AUDIT.md is not the file it wrote"),
        ):
            self.assertEqual(said(change), [words])


if __name__ == "__main__":
    unittest.main()
