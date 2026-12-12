# Alisti roadmap

The plan for the next features. The rules of Alisti hold in every phase. Names and call forms come from MATLAB.
Results come from NumPy, bit for bit. Each function has a JS battery and a Python test, and goes into `AUDIT.md`.
Text on the page is in English and Portuguese. Docs are English only.

The order follows what each phase needs. Matrices come before reductions and linear algebra. Strings come before
plot titles and legends. Code blocks come before loops.

## Phase 1: matrices and indexes (done)

- Syntax: `[1 2; 3 4]`, the transpose `'` and `.'`, `1:n` and `a:step:b`, `end` inside an index, `A(i, j)`,
  `A(:, j)`, `A(2:end)`, `A(i, j) = v` and `A(i, :) = []`.
- Functions: `size`, `numel`, `length`, `zeros`, `ones`, `eye`, `reshape`, `repmat`, `rand`, `randn` and `rng`.
- Operators: `*` is the matrix product. Value-by-value operators broadcast, as MATLAB and NumPy.
- Workspace: the Memory tab shows the size (2×3) of each matrix and its bytes, row by row.
- Tests: `oracle.py` has a reference parser of its own (precedence climbing). It is checked against Python's own
  parser on the lines both can read. New batteries: `matrix` and `random`.

## Phase 2: reductions and statistics (done)

- Functions: `sum`, `prod`, `cumsum`, `cumprod`, `mean`, `median`, `std`, `var`, `min` and `max` (with the index),
  `sort`, `find`, `any`, `all`, `diff`, and `trapz` (`numpy.trapezoid`).
- `numpy.sum` uses pairwise summation, in blocks of 128 with 8 accumulators. Alisti needs the same algorithm to
  match bit for bit. `mean` is that sum divided by n.
- Syntax: `[m, i] = max(x)` fills several names, and `~` skips one, as MATLAB. `sort`, `size` and `find` use it too.
- Tests: the `data` battery. Each input matrix is written once and named by id, to keep `data.json` small.
  `exact.py` checks each exact value against MPFR.

## Phase 3: strings and text output

- Strings `'text'`. The tokenizer tells a transpose from the start of a string by the token before it, as MATLAB.
- `disp`, `num2str`, `sprintf` and `fprintf` with `%d %f %g %e`.
- `format long` and `format short`.
- Python's `%g` and `%e` follow C, so the text can be tested exactly.

## Phase 4: full plots (needs strings)

- Labels: `title`, `xlabel`, `ylabel`, `legend('a', 'b')`, `grid on`, `axis([x0 x1 y0 y1])`.
- Drawing: `hold on` for several calls in one tab, line styles such as `plot(x, y, '--o')`, `subplot`.
- More kinds: `scatter`, `bar`, `histogram`, `semilogy`, `loglog`. Each follows the same chart rules (checked
  palette, tooltip, data table).
- Export: save a plot as SVG or PNG.
- Log axes use the same tick checks as `test_figure.py`.

## Phase 5: logic and control flow

- Logic: `== ~= < > <= >=`, `& | ~`, `true` and `false`, and logical indexes such as `x(x > 0)`.
- Control: `if/elseif/else/end`, `for/end`, `while/end`, `break`, `continue`.
- Functions: anonymous functions `f = @(x) x.^2`, and `function ... end` inside an `.alt` file.
- Scripts: the Editor parses the whole file, since blocks span lines. Errors still point to their line.
- Web Worker: scripts run in a worker, with a Stop button, so an endless `while` cannot freeze the tab. This part
  is required in this phase.

## Phase 6: numerical methods

| Group          | Functions                          | Reference                                           |
|----------------|------------------------------------|-----------------------------------------------------|
| Polynomials    | `polyval`                          | NumPy, bit for bit (Horner)                         |
| Polynomials    | `polyfit`, `roots`                 | Exact value (NumPy uses LAPACK)                     |
| Interpolation  | `interp1`                          | `numpy.interp`, bit for bit                         |
| Signals        | `conv`, `filter`                   | Exact value (`numpy.convolve` uses dot products)    |
| Signals        | `fft`, `ifft`                      | ULP tolerance against pocketfft, listed in AUDIT    |
| Linear algebra | `inv`, `det`, `A\b`, `eig`, `norm` | Exact value with mpmath (NumPy uses LAPACK)         |
| Equations      | `fzero`, `ode45`                   | Exact solution, with a tolerance                    |

`AUDIT.md` gets a section for BLAS and LAPACK, with the error of each side against the exact value.

## Phase 7: environment

- Command line: history kept in the browser, Tab to complete names, `who` and `whos`.
- Editor: syntax colors, several files in tabs, more examples (Fourier series, damped spring, curve fit,
  Monte Carlo).
- Variables: `save` and `load` to keep the workspace in a file.
- Sharing: a link with the script in the address (`#code=`), with no server.

## Decisions

1. Matrix product. BLAS picks the order of sums and the use of FMA for each machine, so its last bit cannot be
   repeated. Alisti uses Dot2 and is tested against the exact dot product, within 1 ULP where the sum does not
   cancel almost completely. `AUDIT.md` lists every value where `numpy.matmul` differs.
2. `std` and `var` divide by N - 1, as MATLAB, and are checked against `numpy.std(x, ddof=1)`.
3. Memory keeps a matrix row by row, as NumPy (C order). That is the order the byte test compares. Indexes count
   down the columns, as MATLAB.
4. `a:b` includes `b`, as MATLAB. The values are computed as `numpy.arange` computes them.
5. `max` and `min` leave NaN out, as MATLAB, and are checked against `numpy.nanmax` and `numpy.nanmin`. The index is
   the first place that holds the value, as MATLAB. `any(NaN)` is 1, as `numpy.any`.
6. `var` and `std` of a single value give NaN, as `numpy.var(x, ddof=1)`.

A later option for decision 1 is a correctly rounded dot product (Dot2, with an exact fallback when the result is
too close to a rounding boundary). Then every value of `A * B` would be the exact value rounded once.
