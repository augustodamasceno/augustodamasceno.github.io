# Alisti

Math, science and engineering lab that runs in the browser. The page is `/alisti/` (`index.html` here and
`pt/alisti/index.html`). It has a command line with arithmetic, matrices, 55 functions and variables. The side
panel has tabs. Memory shows each variable as bytes at its address. Each `plot` opens a new tab, Plot 1, Plot 2
and so on. Editor holds a script: Run (or Ctrl+Enter) runs every line in order and stops at the first error. It
opens and saves `.alt` files, which are plain text, and loads the example scripts in `examples/`. The side panel can
swap sides with the command line, and the split between them can move. The page keeps that layout and the last
script in the browser.

Functions and arrays have the same interface as MATLAB's, so code written in Alisti runs in MATLAB. Names and call
forms are MATLAB's: `nthroot(x, n)`, `round(x, n)`, `atan2(y, x)`, `pi`, `Inf`, `NaN`, `clc`, `clear a`, `close
all`, `[1 2; 3 4]`, `1:0.5:3`, `A(2, :)`, `A(end)`, `A(:)`, `A(2, 3) = 5`, `A(:, 1) = []`, `A'`, `A * B`, `.*`,
`size`, `zeros(2, 3)`, `eye(3)`, `rand`, `rng(1)`, `reshape`, `repmat`, `linspace(a, b, n)`, `sum(A)`, `sum(A, 2)`,
`max(A, [], 2)`, `var(x, 1)`, `trapz(x, y)`, `find(X, n)`, `[m, i] = max(x)`, `[~, i] = sort(x)`, `[r, c] =
size(A)`, `plot(x, y)`, `;` at the end of a statement, `%` for a comment, several statements on a line (`a = 1; b =
2, c = 3`). Results are NumPy's, because NumPy is easy to test and compare. Values are 2-D, as in MATLAB: a number
is 1×1, `[1 2 3]` is 1×3 and `[]` is 0×0.

### Differences from MATLAB

- `round(2.5)` is `2`, as `numpy.round`. MATLAB gives `3`.
- `linspace(a, b, 1)` gives `a`, as `numpy.linspace`. MATLAB gives `b`.
- `a:s:b` has MATLAB's count, so `0:0.1:0.3` has 4 values. The values are `numpy.arange`'s: `a + i * ((a + s) - a)`.
  MATLAB works from both ends, so its last value may differ in the last bit.
- `rng(s)` is `numpy.random.seed(s)`. `rand` and `randn` are `numpy.random.RandomState`'s `random_sample` and
  `standard_normal`. For `s` from 1 up, MATLAB's `rand` gives the same values. MATLAB's `rng(0)` means seed 5489, and
  its `randn` uses another method. A new workspace starts at seed 0.
- `A * B` is Dot2 (see Tests). MATLAB and NumPy hand it to BLAS, whose last bit changes from one machine to another.
- `^` goes left to right, as in MATLAB: `2^3^2` is `64`. `^` and `/` on matrices (matrix power and solving) are not
  there yet: they give an error that points to `.^` and `./`.
- Memory keeps a matrix row by row, as NumPy (C order). Indexes count down the columns, as MATLAB: `A(2)` of
  `[1 2; 3 4]` is `3`, and `reshape` and `A(:)` follow the same order (`order='F'` in NumPy).
- MATLAB has no `e`, so neither does Alisti: type `exp(1)`.
- `var` and `std` of a single value give `NaN`, as `numpy.var(x, ddof=1)`. MATLAB gives `0`.
- `any` takes `NaN` as not 0, as `numpy.any`: `any(NaN)` is `1`. MATLAB's `any` leaves `NaN` out. `max` and `min`
  leave it out in both.
- The data functions (`sum`, `max`, `sort`...) take dim 1 or 2, since every value is 2-D. `sort` has no `'descend'`
  yet: it needs strings.
- With no dim, a reduction of `[]` (0×0) goes over its 0 values, as MATLAB: `sum([])` is `0`, `prod([])` is `1`,
  `mean([])` is `NaN`.

A new function takes its MATLAB name and the result of its NumPy twin. When NumPy has no twin (`nthroot`), the test
uses the exact value. [`ROADMAP.md`](ROADMAP.md) has the plan for what comes next.

## Files

| Path                          | What it has                                                        |
|-------------------------------|--------------------------------------------------------------------|
| `src/literal.js`              | Reads and writes numbers                                           |
| `src/arithmetic.js`           | `+ - * / ^`, as NumPy `float64`                                    |
| `src/functions.js`            | `sin`, `log`, `nthroot` and the other functions, `pi Inf NaN`      |
| `src/matrix.js`               | Matrices: joins, broadcasting, `'`, `*` (Dot2), `:`, `linspace`    |
| `src/data.js`                 | `sum`, `mean`, `var`, `median`, `max`, `sort`, `find`, `diff`, `trapz` |
| `src/random.js`               | Mersenne Twister, as `numpy.random.RandomState`                    |
| `src/syntax.js`               | Text to tokens to tree, with `[ ; ]`, `:`, `'`, `end` and `x(i) =` |
| `src/workspace.js`            | Variables in one `ArrayBuffer`: 8 bytes a number, 8n a matrix      |
| `src/engine.js`               | Runs one line in a workspace: indexes, `size`, `zeros`, `plot`...  |
| `src/figure.js`               | Axis ticks and labels for plots                                    |
| `tests/<name>.test.js`        | Battery of cases for `src/<name>.js`                               |
| `tests/<name>.json`           | Output of the battery, made by `run_js.py`                         |
| `tests/test_<name>.py`        | Computes each case of `<name>.json` with NumPy and compares        |
| `tests/oracle.py`             | Reference parser and evaluator: each line computed with NumPy      |
| `tests/exact.py`              | Exact value of each function, from mpmath and checked by MPFR      |
| `tests/audit.py`              | Writes `AUDIT.md`                                                  |
| `AUDIT.md`                    | Every case where Alisti and NumPy differ, against the exact value  |
| `examples/*.alt`              | Example scripts for the Editor tab                                 |

The page loads `src/*.js` in the order above. The command line itself is `assets/js/pages/alisti.js`.

## Tests

Every function in `src/` has a battery. Results must be the same double as NumPy, bit for bit. The exception is
the transcendental functions (`sin`, `log`, `tanh`...): no standard fixes their last bit, and the browser and NumPy
use different math libraries. They may differ by 1 ULP. Today only `tanh` does.

`linspace` must give the same doubles as `numpy.linspace`. Matrices are checked as 2-D NumPy arrays, value by value
and shape by shape. `oracle.py` reads each line with a parser of its own (precedence climbing, where `syntax.js`
uses recursive descent), and `test_syntax.py` checks it against Python's own parser on the lines both can read.

`A * B` has no repeatable NumPy value: `numpy.matmul` uses BLAS. Alisti uses Dot2 (Ogita, Rump and Oishi, 2005),
which keeps the rounding error of every product and sum. `test_matrix.py` repeats Dot2 step by step in Python and
checks each value against the exact dot product (fractions): it must be within 1 ULP wherever the sum does not
cancel almost completely. `AUDIT.md` lists every value where `numpy.matmul` gives another double.

`rand` must give the same doubles as `numpy.random.RandomState`, and `randn` within 2 ULP (it uses `log`).
`figure.js` has no NumPy twin. `test_figure.py` checks that each step is 1, 2 or 5 times a power of ten, the
ticks cover the data and each label reads back as its tick.

`nthroot` has no NumPy twin. `test_functions.py` checks it against the exact value (`exact.py`): for a whole `n` it
must be that value rounded once, for other `n` within 1 ULP. `hypot` is checked against the exact value too.

`src/data.js` (`sum`, `mean`, `var`, `max`, `sort`, `find`, `trapz`...) is checked by `test_data.py` against the
NumPy function of the same job, bit for bit. Sums add in NumPy's own order (pairwise, in blocks of 8 and 128), because
another order can give another double. Where MATLAB has a rule NumPy lacks, the reference is built from NumPy code:
the index of `max` and `min`, the empty `max` of an empty lane, and `find`, which counts down the columns.

Why each result differs from NumPy, with the source code and the standards behind it, is written as comments
in `src/arithmetic.js` (`pow`) and `src/functions.js` (`round`, `hypot`, `tanh`, `nthroot`).

[`AUDIT.md`](AUDIT.md) lists every case where Alisti and NumPy give different doubles. For each one it shows the
exact value, from mpmath at 400 bits, and which side gives it correctly rounded. Every exact value is checked by a
second library, MPFR (through gmpy2), which proves that it rounds each function correctly. When the two give
another double, the tests stop.

```sh
python3 alisti/tests/run_js.py                  # runs the batteries in headless Chromium, writes tests/*.json
python3 -m unittest discover -s alisti/tests    # compares each case with NumPy
python3 alisti/tests/audit.py                   # writes AUDIT.md
```

Needs `chromium`, Python 3, NumPy, mpmath and gmpy2 (`pip install numpy mpmath gmpy2`). After any change in `src/` or in a
battery, run all three and commit the new JSON files and `AUDIT.md`.

A new example `examples/foo.alt` needs its name in `examples` in `_data/i18n.yml`, in English and Portuguese.
`test_engine.py` runs every example against NumPy and checks that it ends with a plot. Comments in examples are
in English.

A new module `src/foo.js` needs `tests/foo.test.js`, `tests/test_foo.py` and its name in `SOURCES` in `run_js.py` and
in `_includes/apps/alisti.html`.

## License

BSD-2-Clause, as the rest of the site code: [`assets/LICENSE`](../assets/LICENSE).
