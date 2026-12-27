#!/usr/bin/env python3
"""
  Alisti Page Tests

  Copyright (c) 2026, Augusto Damasceno.
  All rights reserved.

  SPDX-License-Identifier: BSD-2-Clause
"""

__author__ = "Augusto Damasceno"
__version__ = "0.1"
__copyright__ = "Copyright (c) 2026, Augusto Damasceno."
__license__ = "BSD-2-Clause"

# Checks the page of Alisti itself, in headless Chromium: the batteries load alisti/src alone, so nothing else runs
# assets/js/pages/alisti.js, its worker and the commands of the command line (clc, clear, format, who, whos, help,
# figure, close), which the worker runs and the engine does not know.
#
# The site is built by Jekyll into a folder of its own and served from this machine. One page with the page of Alisti
# in a frame types the lines of STORY, one at a time, waits for each answer and writes what the page shows. Chromium
# prints that page when it is done, and the tests read it.
#
# Needs: jekyll, chromium. Usage: python3 -m unittest discover -s alisti/tests -p test_page.py

import html
import http.server
import json
import re
import shutil
import subprocess
import tempfile
import threading
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
COMMANDS = re.findall(r"'([a-z]+)'", re.search(r"const COMMANDS = \[([^\]]*)\];", (ROOT / "assets/js/pages/alisti.js").read_text(encoding="utf-8")).group(1))

# What the page in the frame is asked to do. say(name, value) writes one result.
STORY = r"""
const logText = () => $('alisti-log').innerText;
const last = async (line) => { const before = $('alisti-log').children.length; await run(line); return [...$('alisti-log').children].slice(before).map((e) => e.innerText).join('\n'); };
const memory = () => [...d.querySelectorAll('#alisti-vars > li')].map((li) => li.innerText.replace(/\s+/g, ' ').trim());
const plots = () => d.querySelectorAll('.alisti__plot, .alisti__figure, #alisti-part-plots svg').length;
say('start', { log: $('alisti-log').children.length, input: !!$('alisti-input') });
say('matrix', await last('A = [4 -2; 1 1]'));
say('quiet', await last('x = linspace(0, 1, 5);'));
say('memory', memory());
say('scalar', await last('2 * (3 + 4)'));
say('error', await last('1 +'));
say('unknown', await last('nothing_here(1)'));
say('plotsBefore', plots());
say('plot', await last('plot(x, x.^2)'));
say('plotsAfter', plots());
say('who', await last('who'));
say('whos', await last('whos'));
say('long', [await last('format long'), await last('pi')]);
say('short', [await last('format short'), await last('pi')]);
say('clear', [await last('clear A'), await last('who')]);
say('memoryAfterClear', memory());
say('help', await last('help'));
say('helpSin', await last('help sin'));
say('figure', await last('figure'));
say('closeAll', await last('close all'));
say('plotsClosed', plots());
// What depends on the axes on screen is said by the page: the engine does not see them.
say('polar', [await last('polarplot([0 1 2], [8 9 11])'), await last('xlim([0 1])'), await last('view(3)'), await last('yticks([1 2])'), await last('rlim([8 11])'), await last('close all')]);
say('flat', [await last('plot(1:3)'), await last('rlim([8 11])'), await last('thetalim([0 90])'), await last('xlim([1 2])'), await last('close all')]);
say('noAxes', [await last('rlim([8 11])'), await last('close all')]);
const before = $('alisti-log').children.length;
await run('clc');
say('clc', { before, after: $('alisti-log').children.length });
say('clearAll', [await last('clear'), memory()]);
say('save', [await last('z = 3;'), await last('save')]);
// clear, who and whos inside a function act on the variables of that function.
await run('a = 5;');
const start = $('alisti-log').children.length;
$('alisti-code').value = 'f();\nfunction f()\n  a = 2;\n  b = 3;\n  who\n  clear a\n  who\n  clear\n  who\nend\n';
$('alisti-code').dispatchEvent(new W.Event('input', { bubbles: true }));
$('alisti-run').click();
await idle();
say('inside', { log: [...$('alisti-log').children].slice(start).map((e) => e.innerText), memory: memory() });
"""

WRAPPER = r"""<!doctype html><meta charset="utf-8"><iframe id="f" src="/alisti/" style="width:1280px;height:800px;border:0"></iframe>
<pre id="o" hidden></pre><img src="/__wait" hidden><script>
const f = document.getElementById('f'), o = document.getElementById('o');
const nap = (ms) => new Promise((r) => setTimeout(r, ms));
const say = (name, value) => { o.textContent += JSON.stringify([name, value]) + '\n'; };
let d, W;
const $ = (id) => d.getElementById(id);
const idle = async () => { await nap(40); for (let i = 0; i < 400 && !$('alisti-stop').hidden; i++) await nap(25); await nap(80); };
const run = async (line) => { $('alisti-input').value = line; $('alisti-form').requestSubmit(); await idle(); };
f.onload = async () => {
  f.onload = null;
  const errors = [];
  try {
    d = f.contentDocument; W = f.contentWindow;
    W.addEventListener('error', (e) => errors.push(e.message + ' ' + e.filename + ':' + e.lineno));
    W.addEventListener('unhandledrejection', (e) => errors.push('rejection ' + String(e.reason)));
    await nap(600);
    STORY
  } catch (e) { errors.push('story: ' + String(e.stack || e)); }
  say('errors', errors);
  await fetch('/__done');
};
</script>"""


class Page(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        for tool in ("jekyll", "chromium"):
            if not shutil.which(tool):
                raise AssertionError(f"test_page.py needs {tool}")
        cls.folder = tempfile.mkdtemp(prefix="alisti-page-")
        site = Path(cls.folder) / "site"
        built = subprocess.run(["jekyll", "build", "-q", "-s", str(ROOT), "-d", str(site)], capture_output=True, text=True)
        if built.returncode:
            raise AssertionError(f"jekyll build failed: {built.stderr[-2000:]}")
        (site / "story.html").write_text(WRAPPER.replace("STORY", STORY), encoding="utf-8")
        done = threading.Event()

        class Handler(http.server.SimpleHTTPRequestHandler):
            def __init__(self, *a, **k):
                super().__init__(*a, directory=str(site), **k)

            def log_message(self, *a):
                pass

            def do_GET(self):
                # /__wait stays open until the story asks for /__done: Chromium prints the page only then.
                if self.path.startswith("/__wait"):
                    done.wait(90)
                elif self.path.startswith("/__done"):
                    done.set()
                else:
                    return super().do_GET()
                self.send_response(200)
                self.send_header("Content-Length", "0")
                self.end_headers()
        cls.server = http.server.ThreadingHTTPServer(("127.0.0.1", 0), Handler)
        threading.Thread(target=cls.server.serve_forever, daemon=True).start()
        port = cls.server.server_address[1]
        browser = subprocess.Popen(["chromium", "--headless=new", "--no-sandbox", "--disable-gpu", "--password-store=basic",
                                    f"--user-data-dir={cls.folder}/profile", "--window-size=1280,800", "--dump-dom",
                                    f"http://127.0.0.1:{port}/story.html"], stdout=subprocess.PIPE, stderr=subprocess.DEVNULL, text=True)
        # save starts a download, which keeps Chromium open after it prints the page: it is stopped here, once the
        # page has come or after 150 seconds.
        watch = threading.Timer(150, browser.kill)
        watch.start()
        printed = []
        for line in browser.stdout:
            printed.append(line)
            if "</html>" in line:
                break
        watch.cancel()
        browser.kill()
        browser.wait()
        browser.stdout.close()
        m = re.search(r'<pre id="o"[^>]*>(.*?)</pre>', "".join(printed), re.S)
        if not m:
            raise AssertionError(f"the page gave nothing: {''.join(printed)[:500]}")
        cls.said = dict(json.loads(line) for line in html.unescape(m.group(1)).splitlines() if line)

    @classmethod
    def tearDownClass(cls):
        cls.server.shutdown()
        cls.server.server_close()
        shutil.rmtree(cls.folder, ignore_errors=True)

    def test_loads(self):
        """The page loads, runs the whole story and no script of it fails."""
        self.assertEqual(self.said.get("errors"), [], "errors of JavaScript on the page")
        self.assertTrue(self.said["start"]["input"])
        # load opens the window where the browser asks for a file, which no one answers here.
        missing = [name for name in COMMANDS if name != "load" and not re.search(rf"(last|run)\('{name}\b", STORY)]
        self.assertEqual(missing, [], "commands of the page that the story does not type")

    def test_lines(self):
        """A line shows its echo and its result, a ; hides the result, and an error shows a message."""
        said = self.said
        self.assertIn("A =", said["matrix"])
        self.assertIn("4\t-2", said["matrix"])
        self.assertEqual(said["quiet"].strip(), "\u203a x = linspace(0, 1, 5);")
        self.assertTrue(said["scalar"].endswith("= 14"), said["scalar"])
        self.assertEqual(len(said["error"].splitlines()), 2, said["error"])
        self.assertNotIn("=", said["error"].splitlines()[1])
        self.assertIn("nothing_here", said["unknown"].splitlines()[1])

    def test_memory(self):
        """Memory has a row for each variable, and clear takes rows away."""
        said = self.said
        self.assertEqual([row.split()[0] for row in said["memory"]], ["A", "x"])
        self.assertIn("2\u00d72", said["memory"][0])
        self.assertIn("00 00 00 00 00 00 10 40", said["memory"][0], "the bytes of 4.0, the first value of A")
        self.assertEqual([row[:1] for row in said["memoryAfterClear"]], ["x", "a"])
        self.assertEqual(said["clearAll"][1], [])

    def test_plots(self):
        """plot and figure each open a plot, and close all closes them."""
        said = self.said
        self.assertEqual((said["plotsBefore"], said["plotsAfter"], said["plotsClosed"]), (0, 1, 0))
        self.assertIn("Plot 1", said["plot"])
        self.assertIn("Plot 2", said["figure"])
        self.assertIn("Plot 1, Plot 2", said["closeAll"])

    def test_axes(self):
        """MATLAB R2026b stops at xlim, view or ticks on polar axes, and at rlim or thetalim on any other axes. The
        page says each one as an error line. The calls that fit the axes say nothing."""
        said = self.said
        polar, flat = said["polar"], said["flat"]
        for answer in polar[1:4]:
            self.assertIn("Polar axes take rlim", answer)
        for answer in (flat[1], flat[2], said["noAxes"][0]):
            self.assertIn("rlim and thetalim go with polarplot", answer)
        for answer in (polar[4], flat[3]):
            self.assertEqual(len(answer.splitlines()), 1, answer)

    def test_commands(self):
        """The commands that the worker runs, which no battery reaches."""
        said = self.said
        self.assertEqual(said["who"].splitlines()[-1].split(), ["A", "x", "ans"])
        table = [line.split() for line in said["whos"].splitlines()[2:]]
        self.assertEqual(table, [["A", "2x2", "32", "double"], ["x", "1x5", "40", "double"], ["ans", "1x1", "8", "double"]])
        self.assertTrue(said["long"][1].endswith("= 3.141592653589793"), said["long"])
        self.assertTrue(said["short"][1].endswith("= 3.1416"), said["short"])
        self.assertEqual(said["clear"][1].splitlines()[-1].split(), ["x", "ans"])
        self.assertGreater(len(said["help"].splitlines()), 40)
        self.assertEqual(said["clc"]["after"], 0)
        self.assertGreater(said["clc"]["before"], 20)
        self.assertEqual(len(said["save"][1].splitlines()), 2, said["save"])
        self.assertIn("workspace.alt", said["save"][1].splitlines()[1])
        # Finding 61 of full-revision-1.md: help with a name is an error today. This line changes with its fix.
        self.assertIn("cannot go at column", said["helpSin"])

    def test_commands_in_a_function(self):
        """clear and who inside a function see the variables of the function. The ones of the command line stay."""
        inside = self.said["inside"]
        names = [line.splitlines()[-1].split() for line in inside["log"] if "\n" in line]
        self.assertEqual(names, [["a", "b"], ["b"]], inside["log"])
        self.assertEqual([row[:2] for row in inside["memory"]], ["z3", "a5"], inside)


if __name__ == "__main__":
    unittest.main()
