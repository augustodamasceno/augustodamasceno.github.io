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

## Phase 3: strings and text output (done)

- Char arrays `'text'` and string arrays `"text"`. The tokenizer tells a transpose from the start of a text by the
  character before the quote, as MATLAB.
- Functions: `disp`, `num2str`, `sprintf` and `fprintf` with every C conversion and MATLAB's rules, `double`,
  `char`, `string`, `strlength`. `+` joins strings.
- `format short` and `format long`. The default stays the exact shortest text.
- Memory keeps text as NumPy does: 4 bytes a letter (`<U1`), and `<Uk` for a string array.
- Tests: the `text` battery against Python's `%` operator (`printf.py`). Engine and workspace batteries cover text.
- `double("12")`, `num2str` and `string` of a matrix and `sort` of strings came later, in Phase 12.

## Phase 4: full plots (done)

- Labels: `title`, `xlabel`, `ylabel`, `legend('a', 'b')` and `legend off`, `grid on/off`, `axis([x0 x1 y0 y1])`,
  `axis tight` and `axis auto`. `hold on`, `grid on` and the others also work in MATLAB's command form.
- Drawing: `hold on` adds to the current axes, up to 3 lines. Line styles such as `plot(x, y, '--o')`, with
  MATLAB's line, marker and color letters. `subplot(m, n, p)` up to 4×4. `figure` opens an empty tab.
- More kinds: `scatter`, `bar`, `histogram`, `semilogy`, `loglog`. They follow the same chart rules (checked
  palette, tooltip, data table). Color letters pick from the 3 checked colors.
- Export: each plot tab saves its axes as one SVG, or a PNG at twice the size.
- Tests: `histogram` is checked against `numpy.histogram`, bit for bit, edges and counts. Log axes must put their
  ticks at powers of ten that cover the data. Line styles are checked against a second parser in `test_figure.py`.
  The engine battery covers every figure statement and its errors.
- `plot` and `bar` of a matrix came in Phase 12. Not yet: `text`, `colorbar`, 3-D plots.

## Phase 5: logic and control flow (done)

- Logic: `== ~= < > <= >=`, `& | ~`, `true` and `false`, and logical indexes such as `x(x > 0)`.
- Control: `if/elseif/else/end`, `for/end`, `while/end`, `break`, `continue`.
- Functions: anonymous functions `f = @(x) x.^2`, and `function ... end` inside an `.alt` file.
- Scripts: the Editor parses the whole file, since blocks span lines. Errors still point to their line.
- Web Worker: scripts run in a worker, with a Stop button, so an endless `while` cannot freeze the tab. This part
  is required in this phase.

## Phase 6: numerical methods (done)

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

Done: `polyval`, `polyfit`, `interp1`, `conv`, `filter`, `det`, `inv`, `A\b`, `A/B`, vector and 1, inf and
Frobenius norms, `fzero`, `ode45`. `fft`, `ifft`, `roots`, `eig` and the matrix 2-norm gave complex values or needed
them on the way, so they moved to Phase 8. `filter`, `fzero` and `ode45` are checked bit for bit against the same
steps in Python, and against the exact answer with a tolerance.

## Phase 7: environment (done)

- Command line: history kept in the browser, Tab to complete names, `who` and `whos`.
- Editor: syntax colors, several files in tabs, more examples (Fourier series, damped spring, curve fit,
  Monte Carlo).
- Variables: `save` and `load` to keep the workspace in a file.
- Sharing: a link with the script in the address (`#code=`), with no server.

## Phase 8: complex numbers (done)

- Complex values: `1 + 2i`, `i`, `j`, `abs`, `angle`, `real`, `imag`, `conj`, `complex`, `isreal`, `'` as the
  conjugate transpose and `.'`, complex128 in Memory (16 bytes), `whos` with the attribute `complex`.
- `sqrt(-1)` and the other roots and logs of negative numbers are complex, as MATLAB (`numpy.emath`).
- `fft`, `ifft` (against the exact DFT and pocketfft, listed in AUDIT), `roots`, `eig`, `svd` and `norm(A)`.

## Phase 9: complex numbers everywhere (done)

- `asin`, `acos`, `atan`, `asinh`, `acosh`, `atanh` (glibc's `casin`... as NumPy calls them), `expm1` and `log1p`
  (NumPy's formulas) on complex values, bit for bit.
- Complex results for real values out of the domain, as MATLAB: `asin(2)`, `acos(2)`, `acosh(0.5)`, `atanh(2)`,
  `log1p(-2)`, on MATLAB's side of each cut.
- `max`, `min` and `sort` of complex values, by `abs`, then `angle`, as MATLAB.
- `det`, `inv`, `A \ b` and `b / A` with complex matrices: complex LU and Householder QR, checked against the exact
  value in Gaussian rationals.
- `[V, D] = eig(A)` for any square `A` (EISPACK's `hqr2`, as JAMA writes it, with LAPACK's deflation test), and
  `[U, S, V] = svd(A)`, `svd(A, 'econ')`, `svd(A, 0)`.

## Phase 10: complex numbers in data and numerical methods (done)

- `median`, `var`, `std`, `find`, `any`, `all`, `trapz` and `hypot` with complex values, as MATLAB.
- `polyval`, `polyfit`, `interp1`, `conv`, `filter` and `norm` with complex values.
- `eig`, `[V, D] = eig(A)`, `roots`, `svd`, `[U, S, V] = svd(A)` and `norm(A)` of complex matrices.
- `atan2` and `nthroot` take real numbers only, as MATLAB, with their own message. So do the logic functions.

## Phase 11: complex numbers in the last functions (done)

- `linspace` with complex ends, bit for bit with `numpy.linspace`.
- `num2str(z)`, `num2str(z, n)` and `string(z)` write `a+bi`. `sprintf` and `fprintf` take the real part, as MATLAB.
- `ode45` with a complex `y0` or a complex `f`, as MATLAB.
- `fzero` and `complex(a, b)` take real numbers only, as MATLAB. `plot(x, y)` with a complex value has its own
  message, which points to `plot(z)`. The other errors no longer say "yet".

## Phase 12: matrices in text, sort and plots (done)

- `num2str(A)`, `num2str(A, n)` and `num2str(A, format)` of a matrix give a char matrix, as MATLAB's `num2str.m` and
  `int2str.m`. `string(A)` gives a string for each value.
- `str2double`, and `double` of a string array, read the number a text holds.
- `sort(x, 'descend')` and `sort(A, dim, 'descend')`, for numbers, complex values, text and strings. `sort` of a
  string array.
- `plot(Y)` and `plot(x, Y)` draw a line for each column of a matrix. `bar(Y)` draws a group of bars for each row.
- `num2str` of one number uses at most 16 digits, as `num2str.m`.

## Phase 13: everyday functions (done)

- Value by value: `mod`, `rem`, `sign` (complex too), `fix` (complex too), `gcd` and `lcm`.
- Arrays: `fliplr`, `flipud`, `circshift`, `horzcat`, `vertcat`, `[X, Y] = meshgrid(x, y)` and `logspace`. They keep
  text, logical values, complex values and strings where MATLAB does.
- Products: `dot`, `cross`, `kron` and `trace`, with complex values too.
- Tests: `mod`, `rem`, `sign` and `fix` against NumPy and `gcd` and `lcm` against the exact value, in the `functions`
  battery. The others against NumPy in the `engine` battery, by hand and in random lines.
- Examples: 8 new scripts in the Editor (spectrum, moving average, RC filter, root locus, Newton's method, resistor
  network, pendulum, statistics) and 3 on control (PI, PD and PID, and anti-windup for PI and PID), 17 in all, one
  folder per area. `test_program.py` runs each one and checks it against NumPy.
- Moved on: `unique`, `cumtrapz`, `mode`, `cov` and `corrcoef` to Phase 14; `rank`, `pinv` and `expm` to Phase 15;
  `text`, `colorbar` and 3-D plots to Phase 16.

## Phase 14: data functions (done)

- `cumtrapz(x, y, dim)`, real and complex: the steps of SciPy's `cumulative_trapezoid` on NumPy, bit for bit.
- `[m, f] = mode(A, dim)`: NaN left out, the smallest value on a tie, checked against `numpy.unique` with counts.
- `[c, ia, ic] = unique(A)` and `unique(A, 'stable')`, for numbers, text and logical values, checked against
  `numpy.unique(A(:), return_index=True, return_inverse=True, equal_nan=False)`.
- `cov(A)`, `cov(x, y)`, `cov(..., w)`, `corrcoef(A)` and `corrcoef(x, y)`: the steps of `numpy.cov` and
  `numpy.corrcoef`, each sum of products by Dot2. AUDIT.md compares them with NumPy's own.
- Tests: the `data` battery (random matrices, ties, signed zeros, complex `cumtrapz`) and the `engine` battery, by
  hand and in random lines.
- Not yet: `unique` of complex values and strings, `'rows'` and `'last'`; the third output of `mode`; complex `cov`
  and `corrcoef`; the options `'Rows'` of `corrcoef`.

## Phase 15: linear algebra (planned)

- `rank(A)` and `rank(A, tol)`: the count of singular values of `svd` above tol. MATLAB's default tol is
  `max(size(A)) * eps(norm(A))`; `numpy.linalg.matrix_rank` takes `S.max() * max(M, N) * eps`. Pick one and write it
  as a decision. Reference: `numpy.linalg.matrix_rank` with the same tol. Alisti's `svd` (one-sided Jacobi) and LAPACK
  differ in the last bits, so a singular value right at tol can fall on either side: AUDIT.md lists those cases.
- `pinv(A)` and `pinv(A, tol)`, real and complex: `V * diag(1 ./ s) * U'` from Alisti's `[U, S, V] = svd(A)`, the
  values under tol left out. NumPy's `pinv` goes through LAPACK, so it cannot be bit for bit. Check the four
  Moore-Penrose conditions within a few eps, as `svd` is checked, and compare with `numpy.linalg.pinv` in AUDIT.md.
- `expm(A)`: scaling and squaring with Padé approximants (Al-Mohy and Higham, SIAM J. Matrix Anal. Appl. 31(3),
  2009), the method of `scipy.linalg.expm` and of MATLAB's `expm`. NumPy has none. Reference: the exact value from
  mpmath (`mpmath.expm` at high precision, rounded once), within a bound to choose and write down, since the result
  cannot be bit for bit. Ask the owner about that bound before the tests are final.
- Errors to add: square matrix for `expm`; tol must be a real number.
- Files: `src/eigen.js` (it holds `svd`) or a new `src/linalg.js`, `tests/eigen_ref.py` or a new reference, the
  `eigen` or a new battery, Doc entries, help lines, card count, README, REFERENCES (Al-Mohy and Higham), AUDIT.

## Phase 16: plots (planned)

- `text(x, y, 'label')`: text at a point of the axes, drawn in the SVG and in the PDF, PNG and JPG exports.
- `imagesc(C)` and `colorbar`: a matrix as colored cells, with a color scale. A color map is needed first; build
  it from the site palette (purple to pink to green) or a known one (viridis, with its license in REFERENCES).
- 3-D: `plot3(x, y, z)`, `[X, Y] = meshgrid` with `surf(X, Y, Z)` and `mesh`, `view(az, el)`, `zlabel`. Project to
  2-D in `src/figure.js` with MATLAB's default view (az -37.5, el 30) and draw back to front.
- Maybe `contour(X, Y, Z)`: marching squares, checked against the levels NumPy gives.
- Tests: the `figure` battery checks what each statement draws (points after the projection, colors of cells)
  against the same math in NumPy. The page needs a live check of each plot and of each export.
- Files: `src/figure.js`, `assets/js/pages/alisti.js` (drawing and export), engine STATEMENTS, i18n help and errors.

## After Phase 16

The "Not yet" lists above: `unique` of complex values and strings, `'rows'`, the third output of `mode` (cell
arrays), complex `cov` and `corrcoef`, `sprintf` and `plot` details from Phases 3 and 4, and a recursion limit near
MATLAB's 500.

Not planned: LAPACK's order of eigenvalues. It comes from its multishift QR with aggressive early deflation, whose
steps depend on block sizes set for each machine, so Alisti keeps its own order (decision 22).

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
7. Text is checked against Python's `%` operator, which follows C. MATLAB's own rules for `sprintf` (format again,
   `%e` for a value that does not fit) are written on top from its documentation.
8. A char array holds UTF-16 code units, as JavaScript and MATLAB. Memory stores each in 4 bytes, as NumPy's `<U`.
9. An axes holds up to 3 series, the number of colors checked for color vision deficiency on the dark surface.
   MATLAB's color letters pick from those colors. A plot with `hold off` opens a new tab, unless the current axes is
   empty or part of a `subplot` grid. MATLAB draws over the current figure instead.
10. `histogram(x)` uses 10 bins of the same width, as `numpy.histogram`. MATLAB picks the bin count from the data.
    NaN and Inf are left out, as MATLAB.
11. A logical value is NumPy's `bool`, 1 byte in Memory. NaN where a logical value is needed is an error, as MATLAB.
12. A script is parsed whole before it runs, as MATLAB, and its functions go at its end. A function or a handle runs
    in a workspace of its own. A handle keeps the variables its body uses, with the values they had when it was made.
13. Lines and scripts run in a Web Worker. Stop ends the worker and starts a new one with the variables of its last
    update. The page shows at most 2000 lines of output, so a loop that prints does not slow it down.
14. Where NumPy has no repeatable result (BLAS, LAPACK) or no function, Alisti runs one fixed algorithm, mirrored
    step by step in `tests/numeric_ref.py`, and checks it against the exact value. `A \ b` uses LU with partial
    pivoting for a square `A` and Householder QR for more rows than columns, as MATLAB.
15. `conv` gives a row unless both inputs are columns, as MATLAB since R2026a. `interp1` sorts its points and gives
    NaN outside them, as MATLAB (numpy.interp with left and right set to NaN).
16. `save` writes a script of assignments that gives each value back bit for bit (`text.js` `source`, tested in
    `test_engine.py`), instead of MATLAB's binary `.mat`. The file runs in MATLAB as it is.
17. The Editor keeps up to 12 files. A shared link holds the script itself in its address, and the page says so
    when it copies one.
18. The Doc tab is in English, as the rest of Alisti's docs, on the Portuguese page too, which says so. Its examples
    are tested against NumPy, and their results are written by the tests, never by hand.
19. A plot saves as SVG, PDF, PNG and JPG. The PDF is drawn as vectors in the browser, with no library, and uses the
    standard PDF fonts instead of embedding the page's.

20. Complex numbers are NumPy's complex128, bit for bit. NumPy's vector loops multiply with FMA, so Alisti does too,
    with an FMA in software. `abs` is NumPy's own formula; `sqrt`, `exp`, `log`, `sin` and the others are glibc's,
    step by step. `hypot` follows glibc's steps too, as `numpy.hypot`, though they miss the exact value by 1 ULP in
    a few cases (it used to be correctly rounded).
21. A complex result whose imaginary parts are all 0 becomes real, after arithmetic and after functions. Indexes,
    joins, shapes and `complex(a, b)` keep a value complex. `i` and `j` are the imaginary unit, and a variable may
    take those names. Text and complex numbers do not mix, and a complex number is neither true nor false.
22. `fft`, `ifft`, `eig`, `roots` and `svd` run fixed algorithms (mixed radix with Bluestein; Jacobi; balance,
    Hessenberg and Francis QR; one-sided Jacobi), mirrored in `tests/fourier_ref.py` and `tests/eigen_ref.py`.
    Their twiddle factors come from fdlibm's polynomials, so they do not depend on the browser's `Math.sin`.

23. A complex number on a branch cut takes MATLAB's side. `numpy.emath.arcsin(2)` gives `pi/2 + 1.317i` and MATLAB
    `pi/2 - 1.317i`; Alisti computes `numpy.arcsin(2 - 0i)`, which is MATLAB's value with NumPy's bits.
24. `max`, `min` and `sort` order complex values by `abs`, then `angle`, as MATLAB. NumPy orders them by the real
    part first. The reference is built from NumPy code (`numpy.lexsort`).
25. `hqr` takes LAPACK's deflation test (`dlahqr`, Ahues and Tisseur) in place of EISPACK's, which dropped small
    eigenvalues of badly scaled matrices: they were right relative to the matrix, but not in their own digits.

26. `median` of complex values sorts by `abs`, then `angle` (decision 24) and takes the mean of the two middle
    values, as MATLAB. `hypot` of complex values takes their `abs`, as MATLAB. NumPy has no complex `median`, so
    the reference is built from NumPy code (`numpy.lexsort` and `numpy.mean`).
27. `eig` of a complex matrix runs complex Jacobi when the matrix is Hermitian (exactly `A == A'`) and single shift
    QR (as LAPACK's `zlahqr`) otherwise. `svd` of a complex matrix is one-sided Jacobi: each rotation first turns the
    product of the two columns real. A column whose squared norm falls below 2^-1022 / eps (after scaling) is left
    alone, as in LAPACK's `zgesvj`: it is far below eps ||A||, and the phase of its product with another column has
    no digits left.
28. `num2str` of a complex number writes `a+bi`, each part with `num2str`'s digits taken from `abs(z)`, as a real
    `num2str` takes them from `abs(x)`. MATLAB's own spacing and digits for complex values are not checked.
    `sprintf` and `fprintf` print the real part of a complex value, as MATLAB's documentation says.
29. `ode45` carries the real and imaginary parts of `y` apart and measures the error with NumPy's `abs` of each
    pair, as MATLAB's `abs`. A real problem gives the same bits as before.
30. `num2str` of a matrix lays out its text as MATLAB's `num2str` and `int2str`. The two matrix examples of MATLAB's
    documentation come out the same, space for space. The rule for values that are not whole is not checked against
    a recent MATLAB. Its count of digits,
    `floor(log10(x))`, is exact here, where MATLAB takes `log10` in doubles: they differ only for numbers a hair below
    a power of ten.
31. `str2double` reads a number with a grammar written from MATLAB's documentation, checked against Python's
    `float()` on the same text. `str2double` of a number is an error (MATLAB gives NaN).
32. `sort(..., 'descend')` keeps equal values in their order and puts NaN and `<missing>` first, as MATLAB. Strings
    go by their UTF-16 codes, as MATLAB's char codes.
33. `mod(x, 0)` is `x`, as MATLAB defines it, where `numpy.mod` gives NaN with a warning. Every other value of `mod`
    is `numpy.mod`'s. `gcd` takes whole numbers and `lcm` whole numbers from 1 up, as MATLAB, and both are checked
    against the exact value, since `numpy.gcd` takes 64-bit integers only.
34. `dot(a, b)` is `sum(conj(a) .* b)` by Dot2, as `A * B` (decision 1), not `numpy.dot`, which goes to BLAS.
35. `circshift` with a dim, `meshgrid`, `cross` and `horzcat` take a little less than MATLAB: dim 1 or 2, vectors,
    two values of the same size, and at least one value. Code that runs here still runs in MATLAB.

A later option for decision 1 is a correctly rounded dot product (Dot2, with an exact fallback when the result is
too close to a rounding boundary). Then every value of `A * B` would be the exact value rounded once.
36. `unique` keeps each NaN apart and `mode` leaves NaN out, as MATLAB. Of `0` and `-0`, both keep the one that comes
    first. `unique` of `[]` is `[]` (0×0), a row stays a row, and anything else gives a column (unverified against
    MATLAB for `[]`).
37. `cov` of a single observation is NaN, as `numpy.cov` (decision 6 gives `var` the same). A second value that is
    the single number 0 or 1 is `w`, so `cov(x, 1)` divides by n.
38. `corrcoef` takes MATLAB's exact 1 on the diagonal on top of NumPy's steps, where NumPy can leave
    `0.9999999999999998`. Off the diagonal it keeps NumPy's value, clipped to [-1, 1] as both do.
