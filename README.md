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

[![Alisti in use: a matrix, its eigenvalues and a linear system on the command line, the variables in the Memory tab, an error with its reason, a plot, an example run from the Doc tab, a script typed in the Editor, five example scripts (a fuzzy system that brakes a car, four solids in 3-D, PID control, k-means and a terrain), the six plots in a grid, the area of a circle on the calculator and a profile saved](assets/img/alisti-demo-en.gif)](https://augustodamasceno.org/alisti/)

`tools/make-demo.py` records this GIF on the page itself, in English and in Portuguese.

### Text to share

Texts to present Alisti, ready to copy. The first one lists what it has.

```text
- Alisti is an open-source math, science, and engineering lab that runs in the browser;
- It has 501 functions with MATLAB-compatible syntax;
- The numerical results are checked against NumPy and in high precision with mpmath and
  MPFR;
- Command line, script editor, and 2-D and 3-D plots;
- 211 example scripts, from control, signals, and circuits to FPGA design, fuzzy logic,
  and neural networks;
- Profiles save the layout, variables, plots, and open files in the browser's local
  storage, and export them as JSON;
- Scripts can be shared by link, with the code in the link itself, and plots exported as
  SVG, PDF, PNG, or JPG;
- Memory view that shows each variable as bytes at its address, and built-in
  documentation with examples that run in one click;
- Static page with no server code and no libraries, which can also run offline on your
  own computer
  (https://github.com/augustodamasceno/augustodamasceno.github.io/blob/main/alisti/INSTALL.md).

Use it: https://augustodamasceno.org/alisti/
```

In Portuguese:

```text
- O Alisti é um laboratório open source de matemática, ciência e engenharia que roda no
  navegador;
- Tem 501 funções com sintaxe compatível com o MATLAB;
- Os resultados numéricos são conferidos contra o NumPy e em alta precisão com mpmath e
  MPFR;
- Linha de comando, editor de scripts e gráficos 2-D e 3-D;
- 211 scripts de exemplo, de controle, sinais e circuitos a projeto de FPGA, lógica
  fuzzy e redes neurais;
- Perfis salvam o layout, as variáveis, os gráficos e os arquivos abertos no
  armazenamento local do navegador e exportam tudo em JSON;
- Scripts podem ser compartilhados por link, com o código no próprio link, e gráficos
  exportados em SVG, PDF, PNG ou JPG;
- A Memória mostra cada variável em bytes, no seu endereço, e a documentação embutida
  tem exemplos que rodam com um clique;
- Página estática, sem código de servidor e sem bibliotecas, que também roda offline no
  seu computador
  (https://github.com/augustodamasceno/augustodamasceno.github.io/blob/main/alisti/INSTALL.md).

Use aqui: https://augustodamasceno.org/pt/alisti/
```

The second one says how Alisti is checked.

```text
Alisti is an open source lab for math, science and engineering that runs in the browser.
It has MATLAB-compatible syntax, so code written in it runs in MATLAB too.

It is checked against NumPy. Where the two differ, or where NumPy has no such function,
a high-precision calculation with 400 bits, done by mpmath and MPFR, decides. Matrices,
control and signals are also checked in high precision, from 40 to 800 digits.

Use it: https://augustodamasceno.org/alisti/
Code on GitHub:
https://github.com/augustodamasceno/augustodamasceno.github.io/tree/main/alisti
```

In Portuguese:

```text
O Alisti é um laboratório open source de matemática, ciência e engenharia que roda no
navegador. A sintaxe é compatível com o MATLAB, então o código escrito nele também roda
no MATLAB.

Ele é conferido contra o NumPy. Onde os dois divergem, ou onde o NumPy não tem a função,
um cálculo de alta precisão, com 400 bits, feito por mpmath e MPFR decide. Matrizes,
controle e sinais também são checados em alta precisão, de 40 a 800 dígitos.

Use aqui: https://augustodamasceno.org/pt/alisti/
Código no GitHub:
https://github.com/augustodamasceno/augustodamasceno.github.io/tree/main/alisti
```

## Licenses

- Code files (JS, CSS and Python) are under the [BSD-2-Clause](assets/LICENSE). Each one starts with its SPDX header.
- Alisti is under the [BSD-2-Clause](assets/LICENSE): `alisti/src/`, `alisti/tests/`, `_includes/apps/alisti.html` and the example
  scripts in `alisti/examples/`.
  Four files of `alisti/src/` follow other projects and keep their licenses: `complex.js` (LGPL-2.1-or-later),
  `special.js`, `fourier.js` and `schur.js`. See [`alisti/README.md`](alisti/README.md#license).
- Auda, the language of the site, is all under the [BSD-2-Clause](assets/LICENSE): `assets/js/auda/`, `_includes/auda.html`
  and the `auda` texts in `_data/i18n.yml`.
- Fonts in `assets/fonts/` are under the SIL Open Font License (texts in the same folder).
- Icons from [Lucide](https://lucide.dev) (ISC).
- All other files: Copyright © 2020-2026 Augusto Damasceno. All Rights Reserved.
