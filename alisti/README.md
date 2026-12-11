# Alisti

Math, science and engineering lab that runs in the browser. The page is `/alisti/` (`index.html` here and
`pt/alisti/index.html`). It starts with a command line that does arithmetic.

## Files

| Path                          | What it has                                                        |
|-------------------------------|--------------------------------------------------------------------|
| `src/literal.js`              | Reads and writes numbers                                           |
| `src/arithmetic.js`           | `+ - * / ^`, as NumPy `float64`                                    |
| `src/syntax.js`               | Text to tokens to tree                                             |
| `src/engine.js`               | Value of one line                                                  |
| `tests/<name>.test.js`        | Battery of cases for `src/<name>.js`                               |
| `tests/<name>.json`           | Output of the battery, made by `run_js.py`                         |
| `tests/test_<name>.py`        | Computes each case of `<name>.json` with NumPy and compares        |
| `tests/oracle.py`             | Reads a line with Python's own parser and computes it with NumPy   |

The page loads `src/*.js` in the order above. The command line itself is `assets/js/pages/alisti.js`.

## Tests

Every function in `src/` has a battery. Results must be the same double as NumPy, bit for bit.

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
