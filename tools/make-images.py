#!/usr/bin/env python3
"""
  augustodamasceno.org Share Images

  Copyright (c) 2026, Augusto Damasceno.
  All rights reserved.

  SPDX-License-Identifier: BSD-2-Clause
"""

__author__ = "Augusto Damasceno"
__version__ = "0.1"
__copyright__ = "Copyright (c) 2026, Augusto Damasceno."
__license__ = "BSD-2-Clause"

# Makes the share images (1200x630, one per language), the favicon and the Apple touch icon with headless Chromium.
# The icons are scaled down from assets/img/icon.png (512x512).
#
# Usage: python3 tools/make-images.py
# Run it again when the name, the areas or the palette change.

import html
import json
import subprocess
import tempfile
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / "assets" / "img"
FONTS = (ROOT / "assets" / "css" / "fonts.css").as_uri()

CARD = """<!doctype html><html lang="{lang}"><head><meta charset="utf-8"><link rel="stylesheet" href="{fonts}"><style>
*{{box-sizing:border-box;margin:0}}
body{{width:1200px;height:630px;overflow:hidden;position:relative;background:radial-gradient(60% 90% at 0 0,rgb(176 105 255/.2),transparent 60%),radial-gradient(50% 80% at 100% 0,rgb(253 148 238/.12),transparent 60%),#0e0b16;color:#ece6f5;font-family:Inter,sans-serif}}
main{{position:absolute;left:80px;right:80px;top:78px;z-index:1}}
.eyebrow{{font:24px "JetBrains Mono",monospace;letter-spacing:.12em;text-transform:uppercase;color:#b069ff}}
.eyebrow::before{{content:"// ";color:#fd94ee}}
h1{{margin:26px 0 34px;font:700 104px/1.12 Orbitron,sans-serif;letter-spacing:.04em;text-transform:uppercase}}
h1 span{{display:block;color:#fd94ee;text-shadow:0 0 26px rgb(253 148 238/.55)}}
h1 span+span{{color:#b069ff;text-shadow:0 0 26px rgb(176 105 255/.6)}}
p{{max-width:1000px;font-size:28px;line-height:1.5;color:#b9b0c9}}
.url{{position:absolute;left:80px;bottom:44px;z-index:1;font:24px "JetBrains Mono",monospace;color:#fd94ee}}
.grid{{position:absolute;left:-50%;right:-50%;bottom:0;height:60%;opacity:.45;background-image:linear-gradient(rgb(176 105 255/.55) 1px,transparent 1px),linear-gradient(90deg,rgb(253 148 238/.4) 1px,transparent 1px);background-size:64px 64px;background-position:center bottom;transform:perspective(600px) rotateX(58deg);transform-origin:center bottom;-webkit-mask-image:linear-gradient(transparent 20%,#000 90%);mask-image:linear-gradient(transparent 20%,#000 90%)}}
</style></head><body><div class="grid"></div><main><div class="eyebrow">{eyebrow}</div><h1><span>Augusto</span><span>Damasceno</span></h1><p>{areas}</p></main><div class="url">augustodamasceno.org</div></body></html>"""

ICON = """<!doctype html><style>*{{margin:0}}body{{width:{px}px;height:{px}px;overflow:hidden;background:#0e0b16 url({src}) 0 0/100% 100%}}</style>"""


def shot(page, out, width, height):
    with tempfile.TemporaryDirectory() as tmp:
        src = Path(tmp) / "page.html"
        src.write_text(page, encoding="utf-8")
        subprocess.run(["chromium", "--headless=new", "--no-sandbox", "--disable-gpu", "--allow-file-access-from-files", "--hide-scrollbars",
                        f"--window-size={width},{height}", "--virtual-time-budget=8000", f"--screenshot={out}",
                        src.as_uri()], check=True, capture_output=True)
    print(out.relative_to(ROOT), out.stat().st_size, "bytes")


def main():
    OUT.mkdir(parents=True, exist_ok=True)
    i18n = json.loads(subprocess.check_output(
        ["ruby", "-ryaml", "-rjson", "-e", "puts JSON.generate(YAML.load_file(ARGV[0]))", str(ROOT / "_data/i18n.yml")]))
    for lang, t in i18n.items():
        areas = " · ".join(html.escape(a).replace(" ", "&nbsp;") for a in t["home"]["areas"][1:])
        shot(CARD.format(lang=lang, fonts=html.escape(FONTS), eyebrow=html.escape(t["home_title"]), areas=areas),
             OUT / f"og-{lang}.png", 1200, 630)
    src = html.escape((OUT / "icon.png").as_uri())
    shot(ICON.format(px=48, src=src), ROOT / "favicon.png", 48, 48)
    shot(ICON.format(px=180, src=src), OUT / "apple-touch-icon.png", 180, 180)


if __name__ == "__main__":
    main()
