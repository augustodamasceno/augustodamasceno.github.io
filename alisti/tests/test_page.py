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
# assets/js/pages/alisti.js, its worker and the commands of the command line (clc, clear, clearvars, format, who, whos,
# help, doc, save), which the worker runs and the engine does not know. It also checks what the page does with the
# statements about plots (figure, close, clf, hold), the Editor, the Share link and the sessions.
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
// Forms of the language: calls that give no value show what each one did, one after the other.
say('forms', [await last('arrayfun(@(k) disp(k), 1:2)'), await last("if 2 > 1 disp('a':'c'), end"), await last('disp(0x1F + 1d0)'), await last("cellfun(@(c) fprintf(1, '%s!\\n', c), {'x', 'y'})")]);
say('words', [await last("disp(sum([1 NaN 3], 'omitnan'))"), await last("disp(max([1 5; 7 2], [], 'all'))"), await last('rng default'), await last('disp(rand == 0.8147236863931789)'), await last("sum([1 2], 'omit')")]);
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
// ----- Phase 58 of alisti/full-revision-1.md -----
const names = () => [...d.querySelectorAll('#alisti-vars > li > .alisti__name')].map((e) => e.textContent);
const figsOpen = () => [...d.querySelectorAll('.alisti__panel--plot')].map((p) => Number(p.id.replace('alisti-plot-', ''))).sort((a, b) => a - b);
const heads = (n) => d.querySelectorAll('#alisti-plot-' + n + ' table th').length;
const cells = (n) => [...d.querySelectorAll('#alisti-plot-' + n + ' table tbody tr:first-child td')].map((td) => td.textContent);
const fileTabs = () => [...d.querySelectorAll('#alisti-files [role="tab"]')].map((t) => t.innerText.replace(/\s+/g, ' ').trim());
const give = async (id, name, text) => { const dt = new W.DataTransfer(); dt.items.add(new W.File([text], name)); $(id).files = dt.files; $(id).dispatchEvent(new W.Event('change', { bubbles: true })); await nap(250); await idle(); };
await run('clear'); await run('p = 1; q = 2;');
say('clearWord', [await last('clear all'), memory()]);
await run('variables = 1; b = 2;');
say('clearNamed', [await last('clear variables'), names()]);
await run('c = 3;');
say('clearNone', [await last('clear functions'), await last('clear zz'), names()]);
say('clearvars', [await last('clearvars -except c'), names(), await last('clearvars'), memory()]);
await run('b = 2;');
say('clearVariables', [await last('clear variables'), memory()]);
say('helpName', { answer: await last('help sin'), search: $('alisti-doc-search').value, shown: d.querySelectorAll('.alisti__doc-entry:not([hidden])').length, all: d.querySelectorAll('.alisti__doc-entry').length, front: !$('alisti-doc').hidden });
say('docNone', await last('doc nothing_like_this'));
say('docAlone', { answer: await last('doc'), search: $('alisti-doc-search').value, shown: d.querySelectorAll('.alisti__doc-entry:not([hidden])').length });
await run('close all');
say('figureN', [await last('figure(3)'), await last('figure(1)'), await last('plot(1:3)'), figsOpen(), await last('figure(3)'), await last('plot(1:2)'), figsOpen(), await last('figure(1)'), await last('plot(3:-1:1)'), figsOpen(), heads(1)]);
say('closeN', [await last('close(3)'), await last('close(7)'), await last('close'), await last('close'), figsOpen()]);
say('refusedPage', [await last('figure(0)'), await last('close(1.5)'), await last('pause(true)'), await last('drawnow(1)'), await last('save data nothing_there'), figsOpen()]);
say('nothing', [await last('pause(0.1)'), await last('drawnow'), await last('format compact'), await last('format loose'), await last('pause')]);
await run('plot(1:3)'); await run('hold on'); await run('figure'); await run('plot(1:5)'); await run('plot(5:-1:1)');
say('holdFigure', [figsOpen(), heads(1), heads(2), heads(3)]);
await run('close all');
say('holdFirst', [await last('hold on'), await last('plot(1:3)'), await last('plot(3:-1:1)'), figsOpen(), heads(1)]);
say('clf', [await last('clf'), figsOpen(), heads(1), d.querySelectorAll('#alisti-plot-1 .alisti__axes').length, await last('plot(1:2)'), await last('plot(2:-1:1)'), figsOpen()]);
await run('close all');
say('holdSubplot', [await last('subplot(2, 1, 1)'), d.querySelectorAll('#alisti-plot-1 .alisti__axes').length, await last('plot(1:3)'), await last('hold on'), await last('subplot(2, 1, 2)'), await last('plot(1:3)'), await last('plot(3:-1:1)'), figsOpen(), heads(1)]);
await run('close all');
say('holdAll', [await last('plot(1:3)'), await last('hold all'), await last('plot(3:-1:1)'), figsOpen(), heads(1)]);
await run('close all');
say('quiver', [await last('quiver([1 2 3], [10 20 30], [1 1 1], [5 6 7])'), cells(1)]);
await run('clf');
const exportAt = $('alisti-log').children.length;
d.querySelector('#alisti-plot-1 .alisti__plot-tools button:nth-child(3)').click();
await nap(200);
say('exportNone', [...$('alisti-log').children].slice(exportAt).map((e) => e.innerText));
await run('close all');
say('rank', await last('[1 1; 1 1; 1 1] \\ [1; 2; 3]'));
// Tab moves on when the word is whole, and completes when it is not.
const tab = (text) => { $('alisti-input').value = text; $('alisti-input').setSelectionRange(text.length, text.length); const e = new W.KeyboardEvent('keydown', { key: 'Tab', bubbles: true, cancelable: true }); $('alisti-input').dispatchEvent(e); return [e.defaultPrevented, $('alisti-input').value]; };
say('tab', [tab('clc'), tab('linsp'), tab('zzzz')]);
$('alisti-input').value = '';
// The Editor: a file with CRLF opens clean and once, Share has a limit, and a link in the address opens once.
await give('alisti-file', 'crlf.alt', 'u = 1\r\nv = 2\r\n');
const afterOne = fileTabs();
await give('alisti-file', 'crlf.alt', 'u = 1\r\nv = 2\r\n');
say('crlf', { first: afterOne, second: fileTabs(), dirty: [...d.querySelectorAll('#alisti-files [role="tab"]')].filter((t) => t.textContent.includes('crlf.alt') && t.querySelector('.alisti__dirty')).length, text: $('alisti-code').value });
$('alisti-share').click(); await nap(300);
say('share', { hash: W.location.hash.slice(0, 6), status: $('alisti-editor-status').innerText, hidden: $('alisti-editor-status').hidden });
$('alisti-code').value = 'x = 1;\n'.repeat(1500);
$('alisti-code').dispatchEvent(new W.Event('input', { bubbles: true }));
const hashBefore = W.location.hash;
$('alisti-share').click(); await nap(300);
say('shareLong', { same: W.location.hash === hashBefore, status: $('alisti-editor-status').innerText });
const tabsBefore = fileTabs().length;
W.location.hash = '#code=' + btoa('fromlink = 1');
await nap(400);
say('hash', { hash: W.location.hash, tabs: fileTabs().length - tabsBefore, text: $('alisti-code').value, status: $('alisti-editor-status').innerText });
W.location.hash = '#code=' + btoa('fromlink = 1');
await nap(400);
say('hashAgain', { hash: W.location.hash, tabs: fileTabs().length - tabsBefore });
// Sessions: the variables are assignments only, and an error in them is told.
W.confirm = () => true;
await run('clear'); await run('keep = 1;');
await give('alisti-session-file', 'bad.json', JSON.stringify({ app: 'alisti-session', v: 1, memory: 'x = 1;\nsave data x\n' }));
say('sessionBad', { status: $('alisti-profile-status').innerText, memory: names() });
const sessionAt = $('alisti-log').children.length;
await give('alisti-session-file', 'stops.json', JSON.stringify({ app: 'alisti-session', v: 1, memory: 'q1 = 1;\nq2 = nothing_here(3);\nq3 = 3;\n' }));
say('sessionStops', { log: [...$('alisti-log').children].slice(sessionAt).map((e) => e.innerText), memory: names() });
const goodAt = $('alisti-log').children.length;
await give('alisti-session-file', 'good.json', JSON.stringify({ app: 'alisti-session', v: 1, memory: 'g1 = 1;\ng2 = feval(@(a) (@(t) a * t), 2);\n', plots: { current: 1, hold: true, list: [{ n: 1, rows: 1, cols: 1, place: 1, chart: false, sgtitle: '', sgtitleStyle: { $: 'undefined' }, cmap: null, map: null, axes: [[1, { series: [] }]] }] } }));
say('sessionGood', { log: [...$('alisti-log').children].slice(goodAt).map((e) => e.innerText), memory: names(), figs: figsOpen(), value: await last('g2(4)'), held: [await last('plot(1:3)'), await last('plot(3:-1:1)'), figsOpen(), heads(1)] });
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
                    done.wait(170)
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
        # page has come or after 200 seconds.
        watch = threading.Timer(200, browser.kill)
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
        shown = [[row.strip() for row in text.splitlines()[1:] if row.strip()] for text in said["forms"]]
        self.assertEqual(shown, [["1", "2"], ["abc"], ["32"], ["x!", "y!"]], said["forms"])
        # The words of the data functions, rng default, and the message for a word that is cut short.
        words = [[row.strip() for row in text.splitlines()[1:] if row.strip()] for text in said["words"]]
        self.assertEqual(words[:4], [["4"], ["7"], [], ["1"]], said["words"])
        self.assertIn("'omitnan'", " ".join(words[4]), said["words"])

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
        self.assertEqual(len(said["helpSin"].splitlines()), 1, "help with a name shows the Doc tab, and writes nothing")

    def test_commands_in_a_function(self):
        """clear and who inside a function see the variables of the function. The ones of the command line stay."""
        inside = self.said["inside"]
        names = [line.splitlines()[-1].split() for line in inside["log"] if "\n" in line]
        self.assertEqual(names, [["a", "b"], ["b"]], inside["log"])
        self.assertEqual([row[:2] for row in inside["memory"]], ["z3", "a5"], inside)

    def test_clear_words(self):
        """clear all, clear variables and clearvars empty the memory, as MATLAB R2026b. A variable named variables comes
        first: clear variables then deletes only the variable of that name. clear functions and a name that is not
        there delete nothing."""
        said = self.said
        self.assertEqual(said["clearWord"][1], [])
        self.assertEqual(said["clearNamed"][1], ["b"])
        self.assertEqual(sorted(said["clearNone"][2]), ["b", "c"])
        self.assertIn("Not in memory: zz", said["clearNone"][1])
        self.assertEqual((said["clearvars"][1], said["clearvars"][3]), (["c"], []))
        self.assertEqual(said["clearVariables"][1], [])

    def test_help_name(self):
        """help name and doc name show the Doc tab with name in its search. doc alone shows every entry."""
        said = self.said
        name = said["helpName"]
        self.assertEqual(name["search"], "sin")
        self.assertTrue(name["front"])
        self.assertTrue(0 < name["shown"] < name["all"], name)
        self.assertEqual(len(name["answer"].splitlines()), 1, name["answer"])
        self.assertIn("nothing_like_this", said["docNone"])
        self.assertEqual((said["docAlone"]["search"], said["docAlone"]["shown"]), ("", name["all"]))

    def test_figure_numbers(self):
        """figure(n) opens plot n or shows it, and the next plot is drawn there. close(n) closes it, close closes the
        current one, and close(n) of a plot that is not open is said as an error."""
        said = self.said
        fig = said["figureN"]
        self.assertIn("Plot 3", fig[0])
        self.assertIn("Plot 1", fig[1])
        self.assertEqual((fig[3], fig[6], fig[9], fig[10]), ([1, 3], [1, 3], [1, 3], 2), fig)
        closed = said["closeN"]
        self.assertIn("Closed Plot 3", closed[0])
        self.assertIn("Plot 7 is not open", closed[1])
        self.assertIn("Closed Plot 1", closed[2])
        self.assertIn("There is no plot to close", closed[3])
        self.assertEqual(closed[4], [])

    def test_statements_of_the_page(self):
        """What MATLAB refuses is an error line and opens nothing. pause, drawnow and format compact show nothing."""
        said = self.said
        refused = said["refusedPage"]
        for answer, word in zip(refused[:5], ("from 1 to 999", "from 1 to 999", "pause takes one number", "drawnow takes no value", "save wrote no file"), strict=True):
            self.assertIn(word, answer)
        self.assertEqual(refused[5], [])
        for answer in said["nothing"]:
            self.assertEqual(len(answer.splitlines()), 1, answer)

    def test_hold_by_axes(self):
        """hold belongs to its axes, as in MATLAB: a new figure, a new subplot and the axes after clf start with hold
        off. hold on with no plot opens one, and hold all is hold on."""
        said = self.said
        self.assertEqual(said["holdFigure"], [[1, 2, 3], 2, 2, 2])
        first = said["holdFirst"]
        self.assertIn("Plot 1", first[0])
        self.assertEqual((first[3], first[4]), ([1], 4))
        clf = said["clf"]
        self.assertEqual((clf[1], clf[2], clf[3], clf[6]), ([1], 0, 0, [1, 2]), clf)
        sub = said["holdSubplot"]
        self.assertIn("Plot 1", sub[0])
        self.assertEqual(sub[1], 1, "subplot alone shows its empty axes")
        self.assertEqual((sub[7], sub[8]), ([1], 4), "the second subplot holds one line, the first one too")
        self.assertEqual(said["holdAll"][3:], [[1], 4])

    def test_plot_data(self):
        """The data of quiver is x, y and the u and v given. A figure with no axes says that it has nothing to save.
        A \\ b with dependent columns shows a note, where MATLAB warns."""
        said = self.said
        self.assertEqual(said["quiver"][1], ["1", "10", "1", "5"])
        self.assertTrue(any("no axes to save" in line for line in said["exportNone"]), said["exportNone"])
        self.assertIn("rank is 1, with 2 columns", said["rank"])
        self.assertEqual(said["rank"].splitlines()[-2:], ["2", "0"])

    def test_tab(self):
        """Tab moves on when the word is whole or unknown, and completes a word that is not."""
        self.assertEqual(self.said["tab"], [[False, "clc"], [True, "linspace"], [False, "zzzz"]])

    def test_editor(self):
        """A file with CRLF opens clean, and once. Share says what it did next to its button, refuses a script too
        long for a link, and a link in the address opens once and leaves the address."""
        said = self.said
        crlf = said["crlf"]
        self.assertEqual(crlf["first"], crlf["second"])
        self.assertEqual(crlf["dirty"], 0)
        self.assertEqual(crlf["text"], "u = 1\nv = 2\n")
        self.assertEqual(said["share"]["hash"], "#code=")
        self.assertFalse(said["share"]["hidden"])
        self.assertIn("link", said["share"]["status"].lower())
        self.assertTrue(said["shareLong"]["same"])
        self.assertIn("too long for a link", said["shareLong"]["status"])
        self.assertEqual((said["hash"]["hash"], said["hash"]["tabs"], said["hash"]["text"]), ("", 1, "fromlink = 1"))
        self.assertIn("script from the link", said["hash"]["status"])
        self.assertEqual((said["hashAgain"]["hash"], said["hashAgain"]["tabs"]), ("", 1))

    def test_sessions(self):
        """The variables of a session are assignments and nothing else. One that stops at an error says its line, and
        the variables before it stay. A handle comes back with the values it kept, and hold with its axes."""
        said = self.said
        self.assertIn("cannot read", said["sessionBad"]["status"])
        self.assertEqual(said["sessionBad"]["memory"], ["keep"])
        stops = said["sessionStops"]
        self.assertTrue(any("stopped at line 2" in line and "nothing_here" in line for line in stops["log"]), stops["log"])
        self.assertEqual(stops["memory"], ["q1"])
        good = said["sessionGood"]
        self.assertFalse(any("stopped" in line for line in good["log"]), good["log"])
        self.assertEqual((good["memory"], good["figs"]), (["g1", "g2"], [1]))
        self.assertTrue(good["value"].endswith("= 8"), good["value"])
        self.assertEqual(good["held"][2:], [[1], 4], "an old session with hold on holds its current axes")


if __name__ == "__main__":
    unittest.main()
