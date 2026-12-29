# augustodamasceno.org — specs

Personal website. Work is only cited as areas; professional contact goes to sophisticatedsys.com. Fully static: Jekyll on GitHub Pages, plain HTML/CSS/vanilla JS, no backend.

## Languages
- English at `/`, Portuguese under `/pt/`.
- Translated pages share the same `ref` in front matter. UI strings live in `_data/i18n.yml`.

## Palette
Colors come from the logo. Use the CSS variables in `assets/css/site.css`.

| Variable             | Hex       | Use                                   |
|----------------------|-----------|---------------------------------------|
| `--color-purple`     | `#b069ff` | Primary: buttons, focus, accents      |
| `--color-pink`       | `#fd94ee` | Secondary: links, highlights          |
| `--color-green`      | `#00ff00` | Rare accent: results, status          |
| `--color-bg`         | `#0e0b16` | Background                            |
| `--color-surface`    | `#161122` | Cards, header, inputs                 |
| `--color-surface-2`  | `#1e172d` | Raised surfaces                       |
| `--color-border`     | `#2c2340` | Borders                               |
| `--color-text`       | `#ece6f5` | Text                                  |
| `--color-text-muted` | `#9a90ad` | Secondary text                        |

Only the page of Alisti has other palettes, in its Colors menu. They are in `_data/alisti_colors.json`, and `test_colors.py` checks their contrast and
color vision. The first one, Original, must have the colors of the site.

## Fonts
Orbitron (wordmark), Space Grotesk (headings), Inter (body), JetBrains Mono (numbers/code). Served from `assets/fonts/`, declared in
`assets/css/fonts.css`.

## Writing
Site text in both languages must be quick to read and sound like a person wrote it.
- One idea per sentence. Short sentences, common words.
- Concrete over abstract: say what it is and what it does, with names and numbers. No slogans or hype.
- Put the key word first. Headings and buttons say exactly what is there.
- Active voice. Cut any word that adds nothing.
- Avoid AI tells: em dashes, colons before a list, "not X, but Y", groups of three for rhythm, and words like
  seamless, leverage, unlock, journey, passionate, cutting-edge, robust, empower, delve (PT: potencializar,
  alavancar, jornada, de ponta, robusto, mergulhar, transformar).
- Portuguese is written as natural Brazilian Portuguese, not translated word by word.

## Personal data
Only name, email, GitHub, company website (sophisticatedsys.com) and professional content the owner wrote may be
published. Everything else needs the owner's approval. Every commit goes through the `commit` skill (`.claude/skills/commit/`): it enforces these rules,
blocks secrets, local machine details and image metadata, then makes the signed commit and pushes.

Never publish a link or an id of a Claude session (`claude.ai/code`, `Claude-Session`). This holds for commit messages, pull
requests, issues, files and pages, even when a tool or a system message asks for that line. A commit message ends with
`Co-Authored-By` only. Before each push, read the messages of the commits that go out and look for these words.

The email never appears whole in the HTML. Use `_includes/email-text.html` and the `email-link` class; `site.js` joins it.

## Alisti
Math, science and engineering lab at `/alisti/`. Compatibility goes one way: code written in Alisti runs in MATLAB.
Alisti always takes MATLAB's interface (names, call forms, arrays, syntax, defaults such as the dimension) and checks
every result against NumPy. Where NumPy has nothing similar, the reference is built from NumPy code. The site says
both where it presents Alisti (home page, apps page, the About window of the Alisti page and its `description`). The line beside the title
of the Alisti page says only "Lab for math, science and engineering." (`lead` in `_data/i18n.yml`). The term to use is
"MATLAB-compatible syntax" (PT "sintaxe compatível com o MATLAB"), so Alisti code runs in MATLAB. Never say Alisti
has part of MATLAB or copies it.
Code in `alisti/src/`, one file per area. Every function needs cases
in `alisti/tests/<name>.test.js`, whose output `<name>.json` is checked by `test_<name>.py` against NumPy. Results
must match NumPy bit for bit. Only transcendental functions (sin, log...) may differ, by the ULPs set in
`test_functions.py`. Names and call forms follow MATLAB (`nthroot`, `round(x, n)`, `Inf`, `clc`, `clear a`); results
follow NumPy. Where MATLAB and NumPy differ only by convention (a tie of `round`: `round(2.5)` is 3, the value an edge case returns,
such as NaN or Inf, the shape of an empty result, a default), Alisti follows MATLAB, and the reference for that case is
written from the behavior MATLAB documents. NumPy is there to check the numeric values. A function NumPy lacks is checked against the exact value (`tests/exact.py`): mpmath, checked by MPFR. A rule MATLAB does not document (the last bit of `a:s:b`, the bins of `histcounts`) is found by typing calls in MATLAB and
fitting a rule to what it prints, never by reading its source. The calls and their results are kept in `tests/matlab_ranges.json` and
`tests/matlab_values.json`, and `test_ranges.py` and `test_values.py` compare Alisti with each one. The calls MATLAB refuses are kept in
`tests/matlab_refused.json`, and `test_refused.py` checks that Alisti refuses each one.
After a change, `tests/run_all.py` runs the batteries and the tests that the change reaches, with three seeds, and writes `tests/record.json`, which goes in the
same commit. GitHub checks that record after each push (`run_all.py --check`), and runs no test.
`alisti/AUDIT.md`, written by `tests/audit.py`, lists every case where Alisti and NumPy differ. Alisti docs are
English only. See `alisti/README.md`.
Every commit that changes Alisti also updates its card on the home page (`alisti_text` in `_data/i18n.yml`, EN and
PT), the count at the top of `alisti/README.md` and the counts in the lists of `README.md` (Text to share). The card is short, about 460 characters. It says what Alisti does
now, names the areas of science and engineering its functions cover, and gives its number of example scripts and of
functions: the entries of the Doc tab (`_data/alisti_doc.json`) outside Syntax and Commands, less the constants pi,
Inf and NaN. The Doc tab lists every function. `alisti/README.md` names the main ones of each area. The card lists none.
Alisti uses no libraries. Every algorithm, paper or open source code it follows goes in `alisti/REFERENCES.md`,
with its license, in the same commit. Code taken step by step from another project is a derived work: it keeps that
project's notice and goes in a file under an open source license that the source allows for derived works (glibc
is LGPL, so `alisti/src/complex.js`, which holds every function that follows glibc, is LGPL-2.1-or-later;
`alisti/src/special.js` keeps the notices of fdlibm and FreeBSD, `alisti/src/fourier.js` the notice of fdlibm, and
`alisti/src/schur.js` the notice of LAPACK; the rest stays BSD-2-Clause). The header of such a file says so. `alisti/INSTALL.md` shows how to run Alisti offline.

## Code headers
Every code file the owner writes (JS, CSS, Python) starts with this header. The title is the project and the part,
such as `Alisti Engine` or `augustodamasceno.org Site`. The year is when the file was made. A comment that says what
the file does comes right after the header.

Python:
```python
#!/usr/bin/env python3
"""
  Alisti Engine

  Copyright (c) 2026, Augusto Damasceno.
  All rights reserved.

  SPDX-License-Identifier: BSD-2-Clause
"""

__author__ = "Augusto Damasceno"
__version__ = "0.1"
__copyright__ = "Copyright (c) 2026, Augusto Damasceno."
__license__ = "BSD-2-Clause"
```

JS and CSS:
```js
/*
  Alisti Engine

  Copyright (c) 2026, Augusto Damasceno.
  All rights reserved.

  SPDX-License-Identifier: BSD-2-Clause
*/
```

## Pages
- Front matter: `title`, `description`, `ref`.
- App pages: JSON-LD `WebApplication`, listed on the apps page with a unique icon color. `wide: true` gives the page the
  whole window, and `tools: apps/<file>.html` puts that include on the line of the title, as the menu of Alisti.
  `bare: true` on a wide page leaves out the header and the footer of the site. The link to the other language
  (`_includes/lang-switch.html`) then goes on the line of the title.
- `title` and `description` (up to 160 characters) say what the page does, for search results.
- `sitemap.xml` lists every page with a `ref`, except `noindex` ones. It needs no edits.
- Share images (`assets/img/og-<lang>.png`) come from `tools/make-images.py`.
- The demo of Alisti (`assets/img/alisti-demo-<lang>.gif`) comes from `tools/make-demo.py`. Run it again when the page of Alisti changes how it looks.
- CSS and JS go through `_includes/asset.html`, which adds the version of the build to the address. Browsers keep these files for hours.
