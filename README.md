# augustodamasceno.org

Personal website of Augusto Damasceno — https://augustodamasceno.org/

Static site built with Jekyll and served by GitHub Pages. Specs in [AGENTS.md](AGENTS.md).

## Run locally

```sh
jekyll serve --livereload
# http://127.0.0.1:4000/
```

## Auda

Auda is the language of the site, with a simulated computer to see how each line runs. The
[documentation](assets/js/auda/README.md) explains the language, the machine and the code, with exercises.
It is also in [Portuguese](assets/js/auda/README.pt.md).

## Alisti

Alisti is a math, science and engineering lab that runs in the browser. Its code and tests are in
[`alisti/`](alisti/README.md). Its functions and arrays have the same interface as MATLAB's, so code written in
Alisti runs in MATLAB. Every function is tested against NumPy.

[![Alisti in use: a matrix, its eigenvalues and a linear system on the command line, the variables in the Memory tab, an error with its reason, a plot, an example run from the Doc tab, a script typed in the Editor, five example scripts (a fuzzy system that brakes a car, four solids in 3-D, PID control, k-means and a terrain), the six plots in a grid and a profile saved](assets/img/alisti-demo-en.gif)](https://augustodamasceno.org/alisti/)

`tools/make-demo.py` records this GIF on the page itself, in English and in Portuguese.

## Licenses

- Code files (JS, CSS and Python) are under the [BSD-2-Clause](assets/LICENSE). Each one starts with its SPDX header.
- Alisti is under the [BSD-2-Clause](assets/LICENSE): `alisti/src/`, `alisti/tests/` and `_includes/apps/alisti.html`.
  Four files of `alisti/src/` follow other projects and keep their licenses: `complex.js` (LGPL-2.1-or-later),
  `special.js`, `fourier.js` and `schur.js`. See [`alisti/README.md`](alisti/README.md#license).
- Auda, the language of the site, is all under the [BSD-2-Clause](assets/LICENSE): `assets/js/auda/`, `_includes/auda.html`
  and the `auda` texts in `_data/i18n.yml`.
- Fonts in `assets/fonts/` are under the SIL Open Font License (texts in the same folder).
- Icons from [Lucide](https://lucide.dev) (ISC).
- All other files: Copyright © 2020-2026 Augusto Damasceno. All Rights Reserved.
