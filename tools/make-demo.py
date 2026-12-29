#!/usr/bin/env python3
"""
  Alisti Demo

  Copyright (c) 2026, Augusto Damasceno.
  All rights reserved.

  SPDX-License-Identifier: BSD-2-Clause
"""

__author__ = "Augusto Damasceno"
__version__ = "0.1"
__copyright__ = "Copyright (c) 2026, Augusto Damasceno."
__license__ = "BSD-2-Clause"

# Records the demo of Alisti: a session on the page, typed and clicked by this script in headless
# Chromium, frame by frame. ffmpeg makes a GIF and an MP4 of the frames, in English and in Portuguese, in two sizes:
# 1200x675 and 1080x1080. The 1200x675 GIF of each language also goes to assets/img/alisti-demo-<lang>.gif, which
# the READMEs show. The other files go to .preview/demo/, which git does not keep: they are to post elsewhere.
#
# Usage: python3 tools/make-demo.py [--lang en pt] [--only-web]
# Needs: jekyll, chromium, ffmpeg.
# Run it again when the page of Alisti changes how it looks.
#
# Chromium is driven by its DevTools protocol over a pipe (--remote-debugging-pipe): JSON messages that end in a
# zero byte, written to its file 3 and read from its file 4. No library is needed.

import argparse
import base64
import fcntl
import functools
import http.server
import json
import os
import shutil
import subprocess
import sys
import tempfile
import threading
import time
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
WEB = ROOT / "assets" / "img"
OUT = ROOT / ".preview" / "demo"
PAGES = {"en": "/alisti/", "pt": "/pt/alisti/"}
SIZES = {"wide": (1200, 675), "square": (1080, 1080)}
# The most that the GIF of the READMEs may weigh.
WEB_BYTES = 3 * 1024 * 1024
BACKGROUND = "0x0e0b16"

# What is typed on the command line, with the seconds each result stays on the screen: a matrix, its eigenvalues, a
# linear system, integers that stop at the limit of their class, and a text.
LINES = [
    ("A = [4 -2; 1 1]", 0.7),
    ("[V, D] = eig(A)", 1.1),
    ("x = A \\ [2; 3]", 1.0),
    ("n = int8([100 120]) + 20", 1.1),
    ("s = sprintf('x is %.2f', x(1))", 1.0),
]
# An error says what is wrong and where. Then a plot of its own.
WRONG = ("A * [1 2 3]", 1.9)
CURVES = [
    ("t = linspace(0, 4*pi, 300);", 0.3),
    ("figure", 0.3),
    ("plot(t, sin(t), t, exp(-t/4) .* cos(3*t))", 0.8),
]
TITLE = {"en": "title('Two waves')", "pt": "title('Duas ondas')"}
# What is searched in the Doc, whose first example is then run.
SEARCH = "fft"
# The script typed in the Editor.
SCRIPT = {
    "en": "% Roots of cos(x) = x / 4\nf = @(x) cos(x) - x / 4;\nfor a = [1 -2 -4]\n  r = fzero(f, a);\n  fprintf('root near %2d: %.6f\\n', a, r)\nend",
    "pt": "% Raízes de cos(x) = x / 4\nf = @(x) cos(x) - x / 4;\nfor a = [1 -2 -4]\n  r = fzero(f, a);\n  fprintf('raiz perto de %2d: %.6f\\n', a, r)\nend",
}
# The example scripts that the Editor loads and runs: the folder in alisti/examples/, the file, and the seconds that
# the code and then its plot stay on the screen.
EXAMPLES = [
    ("ai/fuzzy", "braking", 1.5, 2.0),
    ("geometry", "solids", 1.1, 2.2),
    ("control", "pi_pd_pid", 1.1, 2.0),
    ("ai/learning", "kmeans", 1.1, 2.0),
    ("numerical", "terrain", 1.1, 2.2),
]
# The palettes picked in the Colors menu, with the seconds each stays, over the six plots. The last one is the site's own.
PALETTES = [("ocean", 1.1), ("forest", 1.1), ("paper", 1.5), ("original", 0.6)]
# The area of a circle of radius 3 + 4 on the calculator: each key and the time after it.
KEYS = [("3", 0.3), ("enter", 0.3), ("4", 0.3), ("add", 0.9), ("second", 0.4), ("sqrt", 0.8), ("pi", 0.5), ("mul", 1.6)]
PROFILE = {"en": "Demo with six plots", "pt": "Demo com seis gráficos"}

# Helpers that run in the page: typing, the wait for a run to end, and a dot that stands for the mouse.
HELPERS = r"""
window.__demo = (() => {
  const $ = (id) => document.getElementById(id);
  const nap = (ms) => new Promise((r) => setTimeout(r, ms));
  const dot = document.createElement('div');
  dot.style.cssText = 'position:fixed;z-index:99999;left:-50px;top:-50px;width:22px;height:22px;margin:-11px 0 0 -11px;'
    + 'border-radius:50%;border:2px solid #ece6f5;background:rgb(176 105 255/.55);box-shadow:0 0 12px rgb(176 105 255/.8);pointer-events:none';
  return {
    type: (id, text) => {
      const el = $(id);
      el.focus();
      el.value = text;
      el.setSelectionRange(text.length, text.length);
      el.scrollLeft = el.scrollWidth;
      el.dispatchEvent(new Event('input', { bubbles: true }));
    },
    submit: (id) => $(id).requestSubmit(),
    idle: async () => {
      await nap(60);
      while ($('alisti-run').disabled) await nap(30);
      await nap(300);
    },
    settle: () => nap(350),
    // An item of a menu that is cut by its list comes into view first.
    at: (selector) => {
      const el = document.querySelector(selector);
      el.scrollIntoView({ block: 'nearest' });
      const r = el.getBoundingClientRect();
      return [Math.round(r.left + r.width / 2), Math.round(r.top + r.height / 2)];
    },
    // A window that is open is above the page, so the dot goes inside it.
    dot: (x, y, down) => {
      (document.querySelector('dialog[open]') || document.documentElement).append(dot);
      dot.style.left = x + 'px';
      dot.style.top = y + 'px';
      dot.style.transform = down ? 'scale(.7)' : '';
    },
    click: (selector) => document.querySelector(selector).click(),
    // The list of a select is drawn by the system, outside the page, so no frame can show it. Only the choice shows.
    choose: (selector, value) => {
      const el = document.querySelector(selector);
      el.value = value;
      if (el.value !== value) throw new Error('no option ' + value + ' in ' + selector);
      el.dispatchEvent(new Event('change', { bubbles: true }));
    },
    // The place of a folder of examples in the list of areas.
    area: (dir) => String(JSON.parse($('alisti-example-list').textContent).findIndex((g) => g.dir === dir)),
    code: () => $('alisti-code').value,
    // An example comes by fetch. Gives its number of lines, or 0 when the Editor keeps the text it had.
    loaded: async (before) => {
      const lines = () => $('alisti-code').value.split('\n').length;
      const came = () => $('alisti-code').value !== before && lines() >= 5;
      for (let n = 0; n < 150 && !came(); n++) await nap(40);
      await nap(250);
      return came() ? lines() : 0;
    },
    ready: async () => {
      await document.fonts.ready;
      while (!$('alisti-run') || $('alisti-run').disabled) await nap(50);
      await nap(400);
      return true;
    },
  };
})();
"""


def sh(cmd):
    r = subprocess.run(cmd, capture_output=True, text=True)
    if r.returncode:
        sys.exit(f"{cmd[0]} failed:\n{r.stdout[-2000:]}{r.stderr[-2000:]}")
    return r


def serve(directory):
    """Serves a folder on a free port of this machine. Returns the server."""
    class Quiet(http.server.SimpleHTTPRequestHandler):
        def log_message(self, *a):
            pass

    srv = http.server.ThreadingHTTPServer(("127.0.0.1", 0), functools.partial(Quiet, directory=str(directory)))
    threading.Thread(target=srv.serve_forever, daemon=True).start()
    return srv


class Browser:
    """Headless Chromium with one page, driven over the DevTools pipe."""

    def __init__(self, width, height):
        self.profile = tempfile.mkdtemp(prefix="alisti-demo-")
        down_r, self.down = os.pipe()
        self.up, up_w = os.pipe()
        # Kept away from 3 and 4, which the child sets.
        down_r, up_w = (fcntl.fcntl(fd, fcntl.F_DUPFD, 10) for fd in (down_r, up_w))

        def wire():
            os.dup2(down_r, 3)
            os.dup2(up_w, 4)

        self.proc = subprocess.Popen(
            ["chromium", "--headless=new", "--no-sandbox", "--disable-gpu", "--password-store=basic", "--hide-scrollbars",
             f"--user-data-dir={self.profile}", f"--window-size={width},{height}", "--remote-debugging-pipe", "about:blank"],
            preexec_fn=wire, pass_fds=(3, 4), stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
        os.close(down_r)
        os.close(up_w)
        self.count, self.buffer, self.session = 0, b"", None
        page = next(t for t in self.call("Target.getTargets")["targetInfos"] if t["type"] == "page")
        self.session = self.call("Target.attachToTarget", targetId=page["targetId"], flatten=True)["sessionId"]
        self.call("Page.enable")
        self.call("Emulation.setDeviceMetricsOverride", width=width, height=height, deviceScaleFactor=1, mobile=False)
        self.frames = []
        self.mouse = (width // 2, height - 40)

    def call(self, method, **params):
        self.count += 1
        message = {"id": self.count, "method": method, "params": params}
        if self.session:
            message["sessionId"] = self.session
        os.write(self.down, json.dumps(message).encode() + b"\0")
        while True:
            while b"\0" not in self.buffer:
                chunk = os.read(self.up, 1 << 20)
                if not chunk:
                    sys.exit("chromium closed")
                self.buffer += chunk
            text, self.buffer = self.buffer.split(b"\0", 1)
            answer = json.loads(text)
            if answer.get("id") == self.count:
                if "error" in answer:
                    sys.exit(f"{method}: {answer['error']}")
                return answer["result"]

    def run(self, code):
        """Runs JavaScript in the page and returns its value. A promise is awaited."""
        r = self.call("Runtime.evaluate", expression=code, awaitPromise=True, returnByValue=True)
        if "exceptionDetails" in r:
            sys.exit(f"{code}: {r['exceptionDetails'].get('exception', {}).get('description', r['exceptionDetails'])}")
        return r["result"].get("value")

    def open(self, url):
        self.call("Page.navigate", url=url)
        for _ in range(200):
            time.sleep(0.1)
            if self.run("document.readyState === 'complete' && !!document.getElementById('alisti-run')"):
                break
        else:
            sys.exit(f"{url} did not load")
        self.run(HELPERS)
        self.run("__demo.ready()")

    def hold(self, seconds):
        """One frame of the page as it is, shown for these seconds."""
        png = base64.b64decode(self.call("Page.captureScreenshot", format="png")["data"])
        self.frames.append((png, seconds))

    def type(self, field, text):
        for n in range(1, len(text) + 1):
            if n % 2 == 0 or n == len(text):
                self.run(f"__demo.type({json.dumps(field)}, {json.dumps(text[:n])})")
                self.hold(0.06)

    def click(self, selector, after=0.5):
        """Moves the dot to an element, presses it and clicks."""
        self.move(selector, 0.04)
        x1, y1 = self.mouse
        self.run(f"__demo.dot({x1}, {y1}, true)")
        self.hold(0.12)
        self.run(f"__demo.click({json.dumps(selector)})")
        self.run(f"__demo.dot({x1}, {y1}, false)")
        self.run("__demo.settle()")
        self.hold(after)

    def choose(self, selector, value, after=0.5):
        """Moves the dot to a select, presses it and picks an option."""
        self.move(selector, 0.04)
        x1, y1 = self.mouse
        self.run(f"__demo.dot({x1}, {y1}, true)")
        self.hold(0.12)
        self.run(f"__demo.dot({x1}, {y1}, false)")
        self.hold(0.3)
        self.run(f"__demo.choose({json.dumps(selector)}, {json.dumps(value)})")
        self.run("__demo.settle()")
        self.hold(after)

    def enter(self, text, stay):
        """Types a line on the command line and runs it."""
        self.type("alisti-input", text)
        self.hold(0.3)
        self.run("__demo.submit('alisti-form')")
        self.run("__demo.idle()")
        self.hold(stay)

    def move(self, selector, after=0.5):
        """Moves the dot to an element, with no click."""
        x0, y0 = self.mouse
        x1, y1 = self.run(f"__demo.at({json.dumps(selector)})")
        for k in range(1, 7):
            t = k / 6
            t = t * t * (3 - 2 * t)
            self.run(f"__demo.dot({x0 + (x1 - x0) * t}, {y0 + (y1 - y0) * t}, false)")
            self.hold(0.04)
        self.mouse = (x1, y1)
        self.hold(after)

    def close(self):
        self.proc.terminate()
        try:
            self.proc.wait(10)
        except subprocess.TimeoutExpired:
            self.proc.kill()
        os.close(self.down)
        os.close(self.up)
        shutil.rmtree(self.profile, ignore_errors=True)


def story(b, lang, tile):
    """The session of the demo: a matrix, its eigenvalues and a linear system, integers and text, the Memory tab, an
    error, a plot, a search in the Doc and one of its examples, a script typed in the Editor, five example scripts
    loaded and run, each in its figure, the plots shared by the Screen menu, other palettes, Focus, the calculator, and a profile saved."""
    b.hold(0.8)
    for text, stay in LINES:
        b.enter(text, stay)
    b.move("#alisti-vars > li:nth-last-child(2)", 1.4)
    b.enter(*WRONG)
    for text, stay in CURVES:
        b.enter(text, stay)
    b.enter(TITLE[lang], 1.6)
    b.click("#alisti-tab-doc", 0.6)
    b.type("alisti-doc-search", SEARCH)
    b.run("__demo.settle()")
    b.hold(1.4)
    b.click(".alisti__doc-entry:not([hidden]) .alisti__doc-run", 0)
    b.run("__demo.idle()")
    b.hold(1.6)
    b.click("#alisti-tab-editor", 0.4)
    b.type("alisti-code", SCRIPT[lang])
    b.hold(0.5)
    b.click("#alisti-run", 0)
    b.run("__demo.idle()")
    b.hold(1.8)
    for folder, name, read, look in EXAMPLES:
        b.click("#alisti-tab-editor", 0.4)
        before = b.run("__demo.code()")
        b.choose("#alisti-area", b.run(f"__demo.area({json.dumps(folder)})"), 0.6)
        b.choose("#alisti-examples", f"{folder}/{name}", 0)
        if not b.run(f"__demo.loaded({json.dumps(before)})"):
            sys.exit(f"the example {folder}/{name} did not load")
        b.hold(read)
        b.click("#alisti-run", 0)
        b.run("__demo.idle()")
        b.hold(look)
    b.click("#alisti-screen", 0.6)
    b.click('#alisti-screen-list [data-preset="plots"]', 0.8)
    b.click("#alisti-screen", 0.5)
    b.click(f'#alisti-screen-list [data-tile="{tile}"]', 2.6)
    b.click("#alisti-colors", 0.6)
    for palette, stay in PALETTES:
        b.click(f'#alisti-colors-list [data-colors="{palette}"]', stay)
    b.click("#alisti-colors", 0.4)
    b.click("#alisti-focus", 2.0)
    b.click("#alisti-focus", 0.5)
    b.click("#alisti-calc-open", 0.9)
    for key, stay in KEYS:
        b.click(f'#alisti-calc-keys [data-key="{key}"]', stay)
    b.click("#alisti-calc-close", 0.5)
    b.click("#alisti-profiles-open", 0.7)
    b.type("alisti-profile-name", PROFILE[lang])
    b.hold(0.3)
    b.click("#alisti-profile-form button", 0.9)
    b.move("#alisti-profile-status", 1.0)


def encode(frames, folder, name, width, height):
    """Writes the frames, then the GIF and the MP4 of them."""
    work = folder / f"{name}-frames"
    work.mkdir(parents=True, exist_ok=True)
    lines = []
    for k, (png, seconds) in enumerate(frames):
        (work / f"{k:04d}.png").write_bytes(png)
        lines += [f"file '{k:04d}.png'", f"duration {seconds:.3f}"]
    # The concat reader of ffmpeg needs the last file twice to keep its duration.
    lines.append(f"file '{len(frames) - 1:04d}.png'")
    listing = work / "frames.txt"
    listing.write_text("\n".join(lines) + "\n", encoding="utf-8")
    plain = ["-map_metadata", "-1", "-fflags", "+bitexact"]
    gif(listing, folder / f"{name}.gif", 15)
    # H.264 needs even sides: a row of the background goes below 675.
    even = f"pad={width + width % 2}:{height + height % 2}:0:0:{BACKGROUND}"
    sh(["ffmpeg", "-y", "-loglevel", "error", "-f", "concat", "-safe", "0", "-i", str(listing), "-vf", f"fps=30,{even},format=yuv420p",
        "-c:v", "libx264", "-preset", "slow", "-crf", "20", "-movflags", "+faststart", *plain, str(folder / f"{name}.mp4")])


def gif(listing, path, fps):
    """A GIF with a palette of its own. Only the part of each frame that changed is written. The palette is made first
    and apart: in one graph with split, ffmpeg would keep every frame in memory, more than 3 GB of them."""
    frames = ["ffmpeg", "-y", "-loglevel", "error", "-f", "concat", "-safe", "0", "-i", str(listing)]
    palette = listing.parent / "palette.png"
    sh([*frames, "-vf", f"fps={fps},palettegen=max_colors=128:stats_mode=diff", "-frames:v", "1", "-update", "1", str(palette)])
    sh([*frames, "-i", str(palette), "-filter_complex", f"[0:v]fps={fps}[v];[v][1:v]paletteuse=dither=bayer:bayer_scale=5:diff_mode=rectangle",
        "-map_metadata", "-1", "-fflags", "+bitexact", str(path)])


def main():
    ap = argparse.ArgumentParser(description="Records the demo of Alisti as GIF and MP4.")
    ap.add_argument("--lang", nargs="+", choices=list(PAGES), default=list(PAGES))
    ap.add_argument("--only-web", action="store_true", help="only the GIF of the READMEs")
    args = ap.parse_args()
    for tool in ("jekyll", "chromium", "ffmpeg"):
        if not shutil.which(tool):
            sys.exit(f"{tool} is not installed")
    site = Path(tempfile.mkdtemp(prefix="alisti-demo-site-"))
    sh(["jekyll", "build", "-q", "-s", str(ROOT), "-d", str(site)])
    srv = serve(site)
    base = f"http://127.0.0.1:{srv.server_address[1]}"
    OUT.mkdir(parents=True, exist_ok=True)
    made = []
    try:
        for lang in args.lang:
            for size, (width, height) in SIZES.items():
                if args.only_web and size != "wide":
                    continue
                b = Browser(width, height)
                try:
                    b.open(base + PAGES[lang])
                    story(b, lang, "grid")
                finally:
                    b.close()
                name = f"alisti-demo-{lang}-{width}x{height}"
                encode(b.frames, OUT, name, width, height)
                # ffmpeg shows the last frame once more, for as long.
                seconds = sum(s for _, s in b.frames) + b.frames[-1][1]
                made += [(OUT / f"{name}.gif", seconds), (OUT / f"{name}.mp4", seconds)]
                if size == "wide":
                    web = WEB / f"alisti-demo-{lang}.gif"
                    shutil.copyfile(OUT / f"{name}.gif", web)
                    made.append((web, seconds))
    finally:
        srv.shutdown()
        shutil.rmtree(site, ignore_errors=True)
    late = False
    for path, seconds in made:
        size = path.stat().st_size
        over = path.parent == WEB and size > WEB_BYTES
        late = late or over
        print(f"{path.relative_to(ROOT)}  {size / 1024 / 1024:.2f} MB  {seconds:.1f} s{'  over 3 MB' if over else ''}")
    if late:
        sys.exit("A GIF of the READMEs passes 3 MB.")


if __name__ == "__main__":
    main()
