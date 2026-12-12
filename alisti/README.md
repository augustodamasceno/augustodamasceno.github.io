# Alisti

Math, science and engineering lab that runs in the browser. The page is `/alisti/` (`index.html` here and
`pt/alisti/index.html`). It has a command line with arithmetic, vectors, 28 functions and variables. The side
panel has tabs. Memory shows each variable as bytes at its address. Each `plot` opens a new tab, Plot 1, Plot 2
and so on. Editor holds a script: Run (or Ctrl+Enter) runs every line in order and stops at the first error. It
opens and saves `.alt` files, which are plain text, and loads the example scripts in `examples/`. The side panel can
swap sides with the command line, and the split between them can move. The page keeps that layout and the last
script in the browser.

Names and call forms are MATLAB's: `nthroot(x, n)`, `round(x, n)`, `atan2(y, x)`, `pi`, `Inf`, `NaN`, `clc`,
`clear a`, `close all`, `[1 2 3]`, `x(2)`, `.*`, `linspace(a, b, n)`, `plot(x, y)`, `;` at the end of a statement, `%` for a comment, several statements on a line (`a = 1; b = 2, c = 3`). Results
are NumPy's, because NumPy is easy to test and compare: `round(2.5)` is `2`, as `numpy.round`,
where MATLAB gives `3`. `linspace(a, b, 1)` gives `a`, as `numpy.linspace`, where MATLAB gives `b`. Vectors are rows
of `float64`. Matrices are not there yet, so `*` and `/` on two vectors, and `^` on any vector, give an error that
points to `.*`, `./` and `.^`. MATLAB has no `e`, so neither does Alisti: type `exp(1)`. A new function takes its MATLAB
name and the result of its NumPy twin. When NumPy has no twin (`nthroot`), the test uses the exact value.

## Files

| Path                          | What it has                                                        |
|-------------------------------|--------------------------------------------------------------------|
| `src/literal.js`              | Reads and writes numbers                                           |
| `src/arithmetic.js`           | `+ - * / ^`, as NumPy `float64`                                    |
| `src/functions.js`            | `sin`, `log`, `nthroot` and the other functions, `pi Inf NaN`      |
| `src/vectors.js`              | Vectors: `[a b]`, value by value, `linspace` as NumPy              |
| `src/syntax.js`               | Text to tokens to tree, with `[ ]`, `.* ./ .^` and `;`             |
| `src/workspace.js`            | Variables in one `ArrayBuffer`: 8 bytes a number, 8n a vector      |
| `src/engine.js`               | Runs one line in a workspace, and `plot`                           |
| `src/figure.js`               | Axis ticks and labels for plots                                    |
| `tests/<name>.test.js`        | Battery of cases for `src/<name>.js`                               |
| `tests/<name>.json`           | Output of the battery, made by `run_js.py`                         |
| `tests/test_<name>.py`        | Computes each case of `<name>.json` with NumPy and compares        |
| `tests/oracle.py`             | Reads a line with Python's own parser and computes it with NumPy   |
| `tests/exact.py`              | Exact value of each function, from mpmath with 400 bits            |
| `tests/audit.py`              | Writes `AUDIT.md`                                                  |
| `AUDIT.md`                    | Every case where Alisti and NumPy differ, against the exact value  |
| `examples/*.alt`              | Example scripts for the Editor tab                                 |

The page loads `src/*.js` in the order above. The command line itself is `assets/js/pages/alisti.js`.

## Tests

Every function in `src/` has a battery. Results must be the same double as NumPy, bit for bit. The exception is
the transcendental functions (`sin`, `log`, `tanh`...): no standard fixes their last bit, and the browser and NumPy
use different math libraries. They may differ by 1 ULP. Today only `tanh` does.

`linspace` must give the same doubles as `numpy.linspace`. Vectors are checked as NumPy arrays, value by value.
`figure.js` has no NumPy twin. `test_figure.py` checks that each step is 1, 2 or 5 times a power of ten, the
ticks cover the data and each label reads back as its tick.

`nthroot` has no NumPy twin. `test_functions.py` checks it against the exact value (`exact.py`): for a whole `n` it
must be that value rounded once, for other `n` within 1 ULP. `hypot` is checked against the exact value too.

Why each result differs from NumPy, with the source code and the standards behind it, is written as comments
in `src/arithmetic.js` (`pow`) and `src/functions.js` (`round`, `hypot`, `tanh`, `nthroot`).

[`AUDIT.md`](AUDIT.md) lists every case where Alisti and NumPy give different doubles. For each one it shows the
exact value, from mpmath at 400 bits, and which side gives it correctly rounded.

```sh
python3 alisti/tests/run_js.py                  # runs the batteries in headless Chromium, writes tests/*.json
python3 -m unittest discover -s alisti/tests    # compares each case with NumPy
python3 alisti/tests/audit.py                   # writes AUDIT.md
```

Needs `chromium`, Python 3, NumPy and mpmath (`pip install numpy mpmath`). After any change in `src/` or in a
battery, run all three and commit the new JSON files and `AUDIT.md`.

A new example `examples/foo.alt` needs its name in `examples` in `_data/i18n.yml`, in English and Portuguese.
`test_engine.py` runs every example against NumPy and checks that it ends with a plot. Comments in examples are
in English.

A new module `src/foo.js` needs `tests/foo.test.js`, `tests/test_foo.py` and its name in `SOURCES` in `run_js.py` and
in `_includes/apps/alisti.html`.

## License

BSD-2-Clause, as the rest of the site code: [`assets/LICENSE`](../assets/LICENSE).
