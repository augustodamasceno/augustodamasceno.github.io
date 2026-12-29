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
[`alisti/`](alisti/README.md). It has MATLAB-compatible syntax, so code written in
Alisti runs in MATLAB. Every function is tested against NumPy.

[![Alisti in use: a matrix, its eigenvalues and a linear system on the command line, the variables in the Memory tab, an error with its reason, a plot, an example run from the Doc tab, a script typed in the Editor, five example scripts (a fuzzy system that brakes a car, four solids in 3-D, PID control, k-means and a terrain), the six plots in a grid and a profile saved](assets/img/alisti-demo-en.gif)](https://augustodamasceno.org/alisti/)

`tools/make-demo.py` records this GIF on the page itself, in English and in Portuguese.

### Text to share

A short text to present Alisti, ready to copy.

```text
Alisti is an open source lab for math, science and engineering that runs in the browser. It has MATLAB-compatible syntax, so code written in it runs in MATLAB too.

It is checked against NumPy. Where the two differ, or where NumPy has no such function, a high-precision calculation with 400 bits, done by mpmath and MPFR, decides. Matrices, control and signals are also checked in high precision, from 40 to 800 digits.

Use it: https://augustodamasceno.org/alisti/
Code on GitHub: https://github.com/augustodamasceno/augustodamasceno.github.io/tree/main/alisti
```

In Portuguese:

```text
O Alisti é um laboratório open source de matemática, ciência e engenharia que roda no navegador. A sintaxe é compatível com o MATLAB, então o código escrito nele também roda no MATLAB.

Ele é conferido contra o NumPy. Onde os dois divergem, ou onde o NumPy não tem a função, um cálculo de alta precisão, com 400 bits, feito por mpmath e MPFR decide. Matrizes, controle e sinais também são checados em alta precisão, de 40 a 800 dígitos.

Use aqui: https://augustodamasceno.org/pt/alisti/
Código no GitHub: https://github.com/augustodamasceno/augustodamasceno.github.io/tree/main/alisti
```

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
