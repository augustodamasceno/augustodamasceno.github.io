# Alisti

Math, science and engineering lab that runs in the browser. The page is `/alisti/` (`index.html` here and
`pt/alisti/index.html`). It has a command line with arithmetic, 26 functions and variables, and a Memory tab
that shows each variable as 8 bytes at its address.

Names and call forms are MATLAB's: `nthroot(x, n)`, `round(x, n)`, `atan2(y, x)`, `pi`, `Inf`, `NaN`, `clc`,
`clear a`. Results are NumPy's, because NumPy is easy to test and compare: `round(2.5)` is `2`, as `numpy.round`,
where MATLAB gives `3`. MATLAB has no `e`, so neither does Alisti: type `exp(1)`. A new function takes its MATLAB
name and the result of its NumPy twin. When NumPy has no twin (`nthroot`), the test uses the exact value.

## Files

| Path                          | What it has                                                        |
|-------------------------------|--------------------------------------------------------------------|
| `src/literal.js`              | Reads and writes numbers                                           |
| `src/arithmetic.js`           | `+ - * / ^`, as NumPy `float64`                                    |
| `src/functions.js`            | `sin`, `log`, `nthroot` and the other functions, `pi Inf NaN`      |
| `src/syntax.js`               | Text to tokens to tree                                             |
| `src/workspace.js`            | Variables, as 8 bytes each in one `ArrayBuffer`                    |
| `src/engine.js`               | Runs one line in a workspace                                       |
| `tests/<name>.test.js`        | Battery of cases for `src/<name>.js`                               |
| `tests/<name>.json`           | Output of the battery, made by `run_js.py`                         |
| `tests/test_<name>.py`        | Computes each case of `<name>.json` with NumPy and compares        |
| `tests/oracle.py`             | Reads a line with Python's own parser and computes it with NumPy   |
| `tests/exact.py`              | Exact value of each function, from mpmath with 400 bits            |
| `tests/audit.py`              | Writes `AUDIT.md`                                                  |
| `AUDIT.md`                    | Every case where Alisti and NumPy differ, against the exact value  |

The page loads `src/*.js` in the order above. The command line itself is `assets/js/pages/alisti.js`.

## Tests

Every function in `src/` has a battery. Results must be the same double as NumPy, bit for bit. The exception is
the transcendental functions (`sin`, `log`, `tanh`...): no standard fixes their last bit, and the browser and NumPy
use different math libraries. They may differ by 1 ULP. Today only `tanh` does.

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

A new module `src/foo.js` needs `tests/foo.test.js`, `tests/test_foo.py` and its name in `SOURCES` in `run_js.py` and
in `_includes/apps/alisti.html`.

## License

BSD-2-Clause, as the rest of the site code: [`assets/LICENSE`](../assets/LICENSE).
