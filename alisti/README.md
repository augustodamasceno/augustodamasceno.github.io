# Alisti

Math, science and engineering lab that runs in the browser. The page is `/alisti/` (`index.html` here and
`pt/alisti/index.html`). It has a command line with arithmetic, 26 functions and variables, and a Memory tab
that shows each variable as 8 bytes at its address.

## Files

| Path                          | What it has                                                        |
|-------------------------------|--------------------------------------------------------------------|
| `src/literal.js`              | Reads and writes numbers                                           |
| `src/arithmetic.js`           | `+ - * / ^`, as NumPy `float64`                                    |
| `src/functions.js`            | `sin`, `log`, `sqrt` and the other functions, and `pi e inf nan`   |
| `src/syntax.js`               | Text to tokens to tree                                             |
| `src/workspace.js`            | Variables, as 8 bytes each in one `ArrayBuffer`                    |
| `src/engine.js`               | Runs one line in a workspace                                       |
| `tests/<name>.test.js`        | Battery of cases for `src/<name>.js`                               |
| `tests/<name>.json`           | Output of the battery, made by `run_js.py`                         |
| `tests/test_<name>.py`        | Computes each case of `<name>.json` with NumPy and compares        |
| `tests/oracle.py`             | Reads a line with Python's own parser and computes it with NumPy   |

The page loads `src/*.js` in the order above. The command line itself is `assets/js/pages/alisti.js`.

## Tests

Every function in `src/` has a battery. Results must be the same double as NumPy, bit for bit. The exception is
the transcendental functions (`sin`, `log`, `tanh`...): no standard fixes their last bit, and the browser and NumPy
use different math libraries. They may differ by 1 ULP. `cbrt` may differ by 2 ULP, because NumPy's `cbrt` is the one
that is off: `cbrt(-421875000)` is `-750.0000000000002` in NumPy and `-750` in Alisti. `test_functions.py` checks
`cbrt` and `hypot` against the exact value too, computed with `decimal`.

Why each result differs from NumPy, with the source code and the standards behind it, is written as comments
in `src/arithmetic.js` (`pow`) and `src/functions.js` (`round`, `hypot`, `tanh`, `cbrt`).

```sh
python3 alisti/tests/run_js.py                  # runs the batteries in headless Chromium, writes tests/*.json
python3 -m unittest discover -s alisti/tests    # compares each case with NumPy
```

Needs `chromium`, Python 3 and NumPy (`pip install numpy`). After any change in `src/` or in a battery, run both and
commit the new JSON files.

A new module `src/foo.js` needs `tests/foo.test.js`, `tests/test_foo.py` and its name in `SOURCES` in `run_js.py` and
in `_includes/apps/alisti.html`.

## License

BSD-2-Clause, as the rest of the site code: [`assets/LICENSE`](../assets/LICENSE).
