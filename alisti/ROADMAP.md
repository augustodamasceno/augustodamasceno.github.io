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

- `num2str(A)`, `num2str(A, n)` and `num2str(A, format)` of a matrix give a char matrix, laid out as MATLAB's `num2str` and
  `int2str` do. `string(A)` gives a string for each value.
- `str2double`, and `double` of a string array, read the number a text holds.
- `sort(x, 'descend')` and `sort(A, dim, 'descend')`, for numbers, complex values, text and strings. `sort` of a
  string array.
- `plot(Y)` and `plot(x, Y)` draw a line for each column of a matrix. `bar(Y)` draws a group of bars for each row.
- `num2str` of one number uses at most 16 digits, as MATLAB's `num2str`.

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

## Phase 15: linear algebra (done)

- `rank(A)` and `rank(A, tol)`: the singular values of Alisti's `svd` above tol, with MATLAB's default tol
  (decision 39). Checked against the count of exact singular values (mpmath); NumPy's `matrix_rank` with the same tol
  gives the same count in every case of the battery.
- `pinv(A)` and `pinv(A, tol)`, real and complex: `V(:, 1:r) * diag(1 ./ s) * U(:, 1:r)'` from `svd(A, 'econ')`, in
  the order of `numpy.linalg.pinv`, by Dot2. Checked against the exact pseudo-inverse of A cut to the same r, within
  16 k eps (s1 / sr). AUDIT.md compares it with `numpy.linalg.pinv`.
- `expm(A)`, real and complex: Algorithm 5.1 of Al-Mohy and Higham (2009), with exact 1-norms (decision 40). No log2
  or power is taken, so `linalg_ref.py` gives the same bits. Checked against mpmath's `expm` (decision 41).
- New error: `tol`. `expm` of a non-square matrix gives `square`, and NaN or Inf gives `finite`, as `svd`.
- Files: `src/linalg.js`, `tests/linalg.test.js`, `tests/linalg_ref.py`, `tests/test_linalg.py`.
- Not yet: the squaring of a triangular `A` in Code Fragment 2.1 of the paper; `diag`, which would make diagonal
  matrices easier to type.

## Phase 16: plots (done)

- `text(x, y, 'label')` and `text(x, y, z, 'label')`: the label at each point, in the text color. It does not change
  the limits, and a plot with `hold off` clears it, as MATLAB.
- `imagesc(C)`, `imagesc(x, y, C)` and `imagesc(..., [cmin cmax])`: a matrix as colored cells, row 1 at the top and
  the limits tight around the cells, as MATLAB. `colorbar` and `colorbar off`. One color map for every colored plot
  (decision 42), with MATLAB's scaled color index.
- 3-D: `plot3(x, y, z, spec)` up to 3 lines, `surf(Z)`, `surf(X, Y, Z)`, `mesh`, `view(az, el)`, `view([az el])`,
  `view(2)`, `view(3)` and `zlabel`. MATLAB's `viewmtx` with its default view (az -37.5, el 30), from `sind` and
  `cosd` exact at multiples of 90 degrees. A plot turned by `view` draws its 2-D lines at z = 0 (decision 43).
- The hover layer shows the cell of an image under the pointer, or the 3-D point nearest the viewer within 16 px.
  The Data table lists x, y and z, or each cell with its center. Every new kind saves as SVG, PDF, PNG and JPG.
- New example: `examples/physics/heat.alt`, the steady heat of a plate by Jacobi steps, drawn with `imagesc` and
  `surf`.
- New errors: `surfsize`, `cells` (decision 44), `imagexy`, `clim` and `view`, and the call forms of `plot3`, `surf`,
  `imagesc` and `text`.
- Tests: the `figure` battery checks the color map, the color index, the color limits, `sind`, `cosd` and `viewmtx`
  against the same steps in NumPy (np.sin and np.cos for the angles). The `engine` battery checks what each new
  statement draws against `oracle.py`. The page was checked live for each kind and each export.
- Not yet: `contour`, `colormap`, `shading interp`, lighting, log axes in 3-D, `text` options such as `'FontSize'`,
  and hiding the parts of a line behind a face.

## Phase 17: matrix parts and unique (done)

Chosen without the owner, from the "Not yet" lists above.

- `diag(v)`, `diag(v, k)`, `diag(A)` and `diag(A, k)`, `triu(A, k)` and `tril(A, k)`, as `numpy.diag`, `numpy.triu`
  and `numpy.tril`. They keep text, logical and complex values. `diag(A, k)` of a matrix is a column, as MATLAB.
  k must be a whole number (error `integer`), and `diag` of a long vector stops at the size limit (error `big`).
- `unique` of complex values (by `abs`, then angle, as `sort`), of string arrays (by UTF-16 codes, each `<missing>`
  apart and last), and the options `'rows'`, `'first'` and `'last'`, with `'sorted'` or `'stable'`, in any order and
  each once (error `uniqueopt`). Decision 45.
- Tests: the `data` battery runs each mix of options on numbers, complex values and strings with many repeats, against
  a stable `numpy.lexsort` in `oracle.unique_ref`; rows of numbers also against `numpy.unique(A, axis=0)`. The
  `engine` battery has hand lines and random lines for the three new functions and the new options.

## Phase 18: examples of numerical methods (done)

Example scripts in a new folder `examples/numerical`, written with the functions Alisti has now. Each one does the
method by hand, step by step, and checks it against Alisti's own function where there is one.

- Linear systems: `gauss.alt` (elimination with partial pivoting and back substitution, against `A \ b`),
  `jacobi.alt` (Jacobi and Gauss-Seidel, the residual of each step on `semilogy`), `convergence.alt` (the row
  criterion, Sassenfeld's criterion and the spectral radius of each iteration matrix by `eig`, with a system where
  Jacobi diverges).
- Least squares: `lsq_line.alt` (the normal equations of a line, against `polyfit`), `lsq_poly.alt` (degrees 1 to 3
  from the Vandermonde matrix, the residual of each), `lsq_general.alt` (any basis, such as 1, sin x and cos x),
  `linearization.alt` (y = a e^(bx) through `log`, y = a x^b through `log` on both sides).
- Interpolation: `newton_interp.alt` (the table of divided differences and Newton's form), `lagrange.alt` (the basis
  polynomials, and Runge's function on even and Chebyshev nodes).
- Integration: `integration.alt` (composite trapezoid, Simpson 1/3 and Simpson 3/8, the error against n on `loglog`,
  slopes 2 and 4).
- ODEs: `ode_methods.alt` (Euler, Heun, midpoint and fourth-order Runge-Kutta, each error against h on `loglog`),
  `ode_system.alt` (Runge-Kutta for predator and prey, against `ode45`, with the phase plane).
- New folder `examples/optimization`: `lp_graphical.alt` (two variables, the constraint lines, the corners found by
  `A \ b` and the best one) and `simplex.alt` (the simplex tableau, printed at each step).
- `examples/statistics/ols.alt`: ordinary least squares with several variables, `X \ y` against the normal
  equations, R², the standard error and t of each coefficient, and the residuals.
- Every example phase adds each script's name in English and Portuguese to the list in `_data/i18n.yml`, and the
  count of examples to `alisti/README.md`. Script comments are in English, as the other examples.
- `test_program.py` runs each script against NumPy, as every example. Loops stay short, so the `program`
  battery stays under its memory cap.
- Done with 15 scripts, 33 examples in all. Two of them work around limits of now. `ode_methods.alt` draws its
  four methods in two axes, since an axes holds 3 lines until Phase 19. `simplex.alt` fills its tableau one row at
  a time, since a matrix in brackets cannot span lines yet (Phase 36). `lp_graphical.alt` draws its three
  constraint lines as one line with NaN between them.

## Phase 19: functions for the examples (done)

What the examples of Phases 20 to 27 need, and Alisti lacks.

- Plots: `contour(Z)`, `contour(X, Y, Z, n)` and `contourf`, by marching squares with MATLAB's levels, checked
  against the same steps in NumPy in the `figure` battery. `axis equal` and `axis square`, `fill` (a polygon),
  `quiver` (arrows), `semilogx`, `stairs` and `stem`. More than 3 series in an axes: the 3 checked colors again,
  dashed from the 4th, with markers from the 7th, up to 9 (a new decision on top of decision 9).
- Bits and bases: `bitand`, `bitor`, `bitxor`, `bitshift`, `dec2bin`, `bin2dec`, `dec2hex` and `hex2dec`, on whole
  numbers from 0 to 2^53 - 1, checked against NumPy's `uint64` operators and `numpy.binary_repr`.
- `randperm` (`numpy.random.permutation` on the same generator) and `conv2` (checked against the exact sum, as `conv`).
- The Editor's example menu, with about 155 scripts in about 20 areas (AI in 5 groups), stays quick to scan: a list
  of areas, then the scripts of one area (checked with `preview`).

Done with 17 new functions (162 in all). The page draws the new plots, and `figure.js` finds the lines and bands of
`contour` by marching squares. Notes, not checked against MATLAB itself:
- `bin2dec` and `hex2dec` skip spaces; other letters give an error. `dec2bin` and `dec2hex` of a value that is not a
  whole number from 0 to 2^53 - 1 give an error.
- `conv2` of an empty matrix gives a 0×0 matrix.
- `quiver` scales the arrows so the longest fills 0.9 of the space between points, which is close to MATLAB's
  automatic scale but may not match it.

## Phase 20: examples of computer engineering (done)

New folder `examples/computing`.

- Numbers: `bases.alt` (binary, hex and two's complement), `float.alt` (IEEE 754 doubles, the spacing of numbers,
  `0.1 + 0.2`, and the cancellation in `(1 - cos x) / x^2`).
- Logic and codes: `adder.alt` (gates, a full adder, a 4-bit ripple carry adder), `hamming.alt` (Hamming (7,4), one
  bit flipped and found by the syndrome), `crc.alt` (CRC-8 of a message by division mod 2), `lfsr.alt` (an 8-bit
  LFSR, its period of 255 and its autocorrelation), `fsm.alt` (a Mealy machine that finds `1011` in a bit stream,
  drawn with `stairs`).
- Hardware: `adc.alt` (an N-bit ADC on a sine, the SNR against 6.02 N + 1.76 dB), `cache.alt` (the hit rate of a
  direct-mapped and a 2-way cache on an address trace), `amdahl.alt` (Amdahl's and Gustafson's laws against the
  number of cores), `cmos.alt` (dynamic power α C V² f as voltage and clock change).
- Algorithms: `sorting.alt` (the comparisons of bubble sort and merge sort against n² and n log n), `dijkstra.alt`
  (shortest paths in a weighted graph, drawn with `text`), `pagerank.alt` (power iteration against `eig`),
  `queue.alt` (an M/M/1 queue simulated, its mean wait against 1 / (μ - λ)).
- Data: `rsa.alt` (small RSA keys, modular power by squaring, the inverse by extended Euclid), `entropy.alt` (the
  Shannon entropy of a text from its letter counts), `sobel.alt` (edges of an image by `conv2`, drawn with
  `imagesc`).

Done with the 18 scripts. `plot`, `semilogx`, `semilogy` and `loglog` now take up to 27 arguments (9 lines with
their styles), and `plot3` up to 36. Limits met: `reshape(A, 1, [])` is not there yet (Phase 36), and
`[a, b(k)] = f(x)` cannot put an output into an index (Phase 36). `trace` cannot be a variable name, since it is a
function.

## Phase 21: examples of physics (done)

- `examples/mechanics` (new; `spring.alt` and `pendulum.alt` move here): `projectile.alt` (with and without air drag,
  the range against the angle), `incline.alt` (a block on a slope with friction), `collisions.alt` (elastic and
  inelastic, momentum and energy before and after), `freefall.alt` (kinetic, potential and total energy),
  `rolling.alt` (a ring, a cylinder and a ball down a slope), `orbit.alt` (a planet by `ode45`, its energy and
  Kepler's third law on `loglog`), `coupled.alt` (two masses and three springs, normal modes by `eig`).
- `examples/electromagnetism` (new): `dipole.alt` (the potential of two charges by `contour`, `imagesc` and `surf`, the field by
  `quiver`), `fieldlines.alt` (field lines traced step by step, one series with NaN between lines), `wire.alt` (the
  field of a straight wire and of a loop on its axis, Biot-Savart summed against the formula), `cyclotron.alt` (a
  charge in a magnetic field, a helix by `plot3`), `induction.alt` (the flux and the EMF of a turning coil).
  `examples/circuits/rlc.alt`: the step response of a series RLC, underdamped, critical and overdamped.
- `examples/waves` (new): `beats.alt`, `standing.alt` (harmonics of a string, `surf` of y(x, t)), `string.alt` (the
  wave equation by finite differences, a plucked string), `doppler.alt`, `slits.alt` (two slits and a grating of N
  slits, the intensity against the angle), `packet.alt` (group and phase velocity of deep water waves).
- `examples/quantum` (new): `box.alt` (infinite well, ψ and |ψ|² of the first states), `finite_well.alt` (the bound
  states of a finite well from `eig` of the finite difference Hamiltonian), `oscillator.alt` (Hermite functions by
  their recursion, quantum against classical probability), `hydrogen.alt` (levels -13.6 / n² eV and the Balmer
  lines), `tunneling.alt` (transmission through a barrier against the energy), `blackbody.alt` (Planck against
  Rayleigh-Jeans, Wien's peak), `photoelectric.alt` (Planck's constant from a line fit of the stopping voltage).
- `examples/materials` (new; `heat.alt` moves here): `xrd.alt`, from the owner's notebook `drx.ipynb` in
  knowledge-journal (BSD-2-Clause). It holds the measured pattern of the Fe-C sample (4001 points, 2θ from 10° to
  90°), finds the peaks as `scipy.signal.find_peaks(y, distance=700, height=1.1 mean)` does (checked against SciPy
  in the test), takes d = n λ / (2 sin θ) for each with the cobalt wavelength 1.79 Å, prints the table and marks
  the peaks on the plot. It adds the peaks that bcc iron (a = 2.866 Å) gives for the same λ.

Done with 27 new scripts, 78 in all, and the folder `examples/physics` gone: its three scripts moved. Notes:
- `xrd.alt` kept the cobalt wavelength of the notebook until Phase 41, and also showed copper (1.5406 Å). With copper the three
  peaks give a cell of 2.864, 2.870 and 2.866 Å, the side of bcc iron. With cobalt they give 3.33 Å. So the pattern
  looks like one taken with a copper tube. The owner confirmed it later (Phase 41).
- `photoelectric.alt` uses simulated data, and says so.
- `orbit.alt` and `cyclotron.alt` show how much `ode45` drifts at its default tolerance, since it takes no options.
- The `program` battery now runs each script only in the part that keeps it, 10 scripts a part. It fits in 1.1 GB,
  where it needed 2.5 GB.
- `x.^2` can be 1 ULP off in the browser, and `exp` of it 3 ULP. `packet.alt` uses `d .* d`, which rounds
  only once.

## Phase 22: examples of geometry and counting (done)

- `examples/geometry` (new): `polygons.alt` (Archimedes' polygons around a circle, the area against pi),
  `conics.alt` (ellipse, parabola and hyperbola with their foci), `triangle.alt` (centroid, incenter, circumcenter,
  orthocenter and the Euler line), `transforms.alt` (rotation, scale and shear of a shape, the area times `det`),
  `solids.alt` (sphere, cylinder, cone and torus by `surf`, their volume by `trapz` against the formula),
  `platonic.alt` (the five Platonic solids by `plot3`, V - E + F = 2), `revolution.alt` (a solid of revolution and
  its volume by disks).
- `examples/combinatorics` (new): `counting.alt` (permutations, arrangements and combinations), `pascal.alt`
  (Pascal's triangle, and mod 2 as `imagesc`), `birthday.alt` (the exact chance against a simulation),
  `derangements.alt` (D(n) / n! against 1/e, the recursion and random permutations), `catalan.alt` (Catalan numbers
  and lattice paths). Since Phase 33 they use `nchoosek` and `factorial`.

Done with the 12 scripts, 90 in all. Each one checks its result against a formula or a second way to count.
`NaN(1, n)`, as MATLAB allows, is not there yet, so
`platonic.alt` writes `NaN * ones(1, n)` (Phase 36).

## Phase 23: examples of AI, part 1: machine learning (done)

AI comes in five parts (Phases 23 to 26, and 32), each with its own folder under `examples/ai`. Every script draws
at least one plot, so the method can be seen, and not only its numbers. The data is made in the script by `rand`
and `randn` after `rng`, so each run gives the same plot.

New folder `examples/ai/learning`.

- `linear_gd.alt`: linear regression by gradient descent, the path of the weights over the `contour` of the loss,
  against `X \ y`.
- `logistic.alt`: logistic regression of two classes, the decision line over the `scatter` of the points.
- `knn.alt`: k nearest neighbors, the class of each pixel of the plane as `imagesc`, for k = 1, 5 and 15.
- `kmeans.alt`: k-means, the centers moving at each step, and the elbow curve of the error against k.
- `pca.alt`: principal components by `svd`, the data turned onto them, and the variance each one explains on `bar`.
- `naive_bayes.alt`: Gaussian naive Bayes, the two densities and the boundary between them.
- `tree.alt`: a decision tree of depth 3 by Gini impurity, its regions on the plane.
- `svm.alt`: a linear support vector machine by subgradient steps (Pegasos), the margin and the support vectors.
- `overfitting.alt`: polynomials of growing degree, the training and test error, and k-fold cross-validation.
- `metrics.alt`: the confusion matrix as `imagesc`, precision, recall, and the ROC curve with its area by `trapz`.

Done with the 10 scripts, 100 in all. The training loops match NumPy bit for bit, `exp` and `log` included, so they
need no tolerance of their own. A loop with many more steps may meet an `exp` that differs by 1 ULP. The next steps
would carry that difference on.

## Phase 24: examples of AI, part 2: neural networks (done)

New folder `examples/ai/neural`.

- `perceptron.alt`: the perceptron rule on two classes, the line after each pass.
- `activations.alt`: sigmoid, tanh, ReLU and GELU (its `tanh` form), with their derivatives.
- `mlp.alt`: a small network learns XOR by backpropagation, the loss on `semilogy` and the output on the plane.
- `regression_net.alt`: a network fits a sine, the fit after 10, 100 and 1000 steps.
- `optimizers.alt`: gradient descent, momentum and Adam on the same loss, their paths over its `contour`, with
  warmup and a cosine learning rate.
- `regularization.alt`: weight decay and early stopping, the training and test loss of each.
- `vanishing.alt`: the size of the gradient at each layer of a deep network, sigmoid against ReLU.
- `cnn.alt`: a convolution layer by `conv2`, its feature maps and max pooling as `imagesc`.
- `rnn.alt`: a recurrent network learns the next value of a sine wave, unrolled in time.

Done with the 9 scripts, 109 in all. NumPy has a `tanh` of its own, up to 1 ULP from Alisti's (see `AUDIT.md`), and
training makes that difference grow. So the networks write `tanh` with `exp`, which is the same in both, and their
weights match NumPy bit for bit after up to 1500 steps.

`program.json` got smaller with the same checks. A statement of a loop past its first 20 runs is now a number, the
place where it ran first, and no longer its text again.

## Phase 25: examples of AI, part 3: language models (done)

New folder `examples/ai/language`. Each script builds one part of a language model with matrices, small enough to
run in the browser in a few seconds. The text they learn from is written in the script. No library and no trained
weights are loaded.

- Text to numbers: `tokens.alt` (characters to ids with `unique` and back, the count of each on `bar`, its
  entropy), `bigram.alt` (the table of next-character counts as `imagesc`, text sampled from it, the perplexity).
- Model parts: `softmax.alt` (a stable softmax, temperature, top-k and top-p, on `bar`), `embedding.alt` (word
  vectors, cosine similarity as `imagesc`, the words placed on their first two principal components),
  `positions.alt` (the sine positional encoding as `imagesc`, and RoPE, which turns pairs of values by an angle),
  `attention.alt` (scaled dot product attention, the causal mask from `triu`, the weights as `imagesc`),
  `multihead.alt` (several heads, each on its slice of the vector, the weights of each), `layernorm.alt` (the
  values before and after layer norm, on `histogram`).
- Training: `char_model.alt` (a one-layer next-character model trained by cross-entropy, the loss curve, text
  sampled before and after).
- Size and cost: `quantize.alt` (weights rounded to int8 and int4 with a scale per row, the error of a product on
  `histogram`), `lora.alt` (a low-rank update by `svd`, the parameters it saves against the error), `scaling.alt`
  (parameters, memory of the weights and of the KV cache, and the compute of training, against model size on
  `loglog`), `beam.alt` (greedy decoding against beam search, the probability of each sequence on `bar`).
- Later: `bpe.alt` (byte pair encoding) needs the text functions of Phase 30.
- Loops stay short: the oracle in `test_program.py` runs every step in Python, and the `program` battery has a
  memory cap.

Done with the 13 scripts, 122 in all. `bpe.alt` still waits for Phase 30. `scaling.alt` gives the sizes of the four
GPT-2 models from their shapes.

These scripts showed a flaw in the test reference. After `'`, `reshape` or `A(mask) = x`, `oracle.py` could keep a
matrix in column order. NumPy then adds its rows in another order, and the last bit of a sum may change. The reference
now keeps every matrix row by row, as Alisti does.

## Phase 26: examples of AI, part 4: search, games and learning by reward (done)

New folder `examples/ai/search`.

- `maze.alt`: breadth-first search, depth-first search and A* on a grid maze, the cells each one visits as
  `imagesc` and the path found.
- `minimax.alt`: tic-tac-toe by minimax with alpha-beta pruning, the nodes it saves on `bar`.
- `bandit.alt`: epsilon-greedy and UCB on a multi-armed bandit, the regret of each over time.
- `qlearning.alt`: Q-learning on a grid world, the value of each cell as `imagesc`, the best action of each cell by
  `quiver`, and the reward per episode.
- `genetic.alt`: a genetic algorithm (selection, crossover, mutation), the best and mean fitness per generation.
- `annealing.alt`: simulated annealing on a traveling salesman tour, the tour before and after, and its length
  against the temperature.
- `swarm.alt`: particle swarm on the Rastrigin function, the particles over its `contour` at several steps.

Done with the 7 scripts, 129 in all. `genetic.alt` compares its knapsack with the exact answer, by dynamic
programming. `minimax.alt` starts from a board with three moves played: the whole game has too many positions for the
step limit.

## Phase 27: examples of FPGA design (done)

New folder `examples/fpga`. MATLAB's Fixed-Point Designer and HDL Coder are toolboxes, so the scripts model the
hardware with whole numbers, `round`, `floor`, `mod` and the bit functions of Phase 19. Each `for` step is one clock
cycle, where the design is a circuit.

- Numbers in hardware: `fixed_point.alt` (Q formats, rounding modes, wrap and saturate, the error of each),
  `multiplier.alt` (shift-and-add and radix-4 Booth, the partial products of each), `divide_sqrt.alt` (reciprocal by
  Newton-Raphson and a non-restoring square root, bit by bit), `cordic.alt` (sine, cosine and atan by shifts and
  adds, the error against the number of steps), `gray.alt` (binary to Gray code and back, why a counter that
  crosses clock domains uses it).
- Signal processing: `fir_fixed.alt` (FIR coefficients quantized to 8, 12 and 16 bits, the frequency response of
  each), `cic.alt` (a CIC decimator, its bit growth and its droop), `dds.alt` (an NCO with a phase accumulator and a
  sine table, its spurs by `fft`), `fft_butterfly.alt` (a radix-2 FFT in fixed point, a scale per stage, against
  `fft`).
- Logic and timing: `lut.alt` (any function of 6 inputs as a 64-bit LUT), `timing.alt` (the highest clock from the
  delays of a path, and what pipelining does to clock and latency), `metastability.alt` (the MTBF of one and two
  flip-flop synchronizers), `fifo_depth.alt` (the depth a FIFO between two clocks needs for a burst), `pll.alt`
  (multiplier and divider values that give a clock within the VCO range, and their error).
- Interfaces: `uart.alt` (the bits of a UART frame and the receiver's sampling at 16 times the baud rate, drawn with
  `stairs`), `pwm.alt` (a PWM counter and the RC filter after it), `debounce.alt` (a button's bounces and a counter
  that filters them), `vga.alt` (the timing of 640×480 at 60 Hz, sync pulses and porches from the pixel clock).
- Each script states the bit widths and the cycle count it models, so the numbers match a real design.

Done with the 18 scripts, 147 in all. `cic.alt` shows that its integrators may overflow: the output equals the same
filter as one FIR, value by value. `fifo_depth.alt` counts the 2 clocks of each synchronizer, so it needs 74 words
where the usual rule gives 72. The delays in `timing.alt` and `metastability.alt` are example values, and the scripts
say so. `fft_butterfly.alt` does the 32 butterflies of a stage at once, and counts 192 clocks for the 6 stages.

## Phase 28: matrix power and factorizations (done)

- `A^n` for a whole n: repeated squaring, each product by Dot2, as `A * B`. `A^-n` is `inv(A)^n`. `A^p` for p not
  whole and `s^A` go through `[V, D] = eig(A)` and `expm(log(s) * A)`. The error `^` on matrices goes away.
  Checked against the exact value (mpmath), since `numpy.linalg.matrix_power` goes to BLAS.
- `[L, U, P] = lu(A)` and `[L, U] = lu(A)`, from the LU with partial pivoting that `A \ b` already runs.
- `[Q, R] = qr(A)`, `qr(A, 0)` and `qr(A, 'econ')`, real and complex, from the Householder QR of `A \ b`.
- `R = chol(A)` and `[R, p] = chol(A)`. A matrix that is not positive definite gives the error `posdef`, as MATLAB.
- `cond(A)` and `cond(A, p)`, `null(A)` and `orth(A)`, from `svd`.
- Files: `src/linalg.js`, `tests/linalg.test.js`, `tests/linalg_ref.py` (the same steps, bit for bit) and
  `tests/test_linalg.py`, which checks `L * U` against `P * A` and `Q' * Q` against `I` with an ULP bound, as Phase 15.

Done with 6 new functions (168 in all) and `^` on matrices. Also there: `lu(A, 'vector')`, `chol(A, 'lower')`, the
tol of `null` and `orth`, and complex values in all of them. Left out: `qr` with column pivoting. `AUDIT.md` compares
`A^p`, `qr`, `chol` and `cond` with NumPy. Decisions 49 and 50 are new.

## Phase 29: cell arrays and structs (done)

- Syntax: `{1, 'a'; [1 2], "s"}`, `{}`, `c{k}`, `c(k)`, `c{k} = v`, `c(k) = []`, `s.a = 1`, `s.a.b` and
  `struct('a', 1, 'b', 'x')`.
- Functions: `cell`, `iscell`, `cellfun` (with `'UniformOutput', false`), `num2cell`, `fieldnames`, `isfield`,
  `rmfield` and `isstruct`.
- Memory shows a cell array as a NumPy `object` array (8-byte pointers, each value in a block of its own) and a struct
  as a `dict`, its fields in order. A new decision says how.
- `save` writes cell arrays and structs as a script that runs in MATLAB. `whos` gives the class `cell` or `struct`.
- The third output of `[m, f, c] = mode(A)`.
- Files: `src/cell.js` (new), `syntax.js`, `program.js`, `workspace.js` and the reference parser in `oracle.py`. New
  `cell` battery, and lines in the `engine` battery.

Done with 9 new functions (177 in all). Also there: struct arrays (`s(2).a = 1`, `[s.a]`, `s(3) = []`), `s.(name)`,
`c{:}` as a list in calls, joins, cells and indexes, `[a, b] = c{:}`, a handle called from a field (`s.f(3)`), `for` over
the columns of a cell array, and `reshape`, `repmat`, `fliplr`, `flipud`, `circshift` and joins of both kinds. `x(@sin)`
and `x(1) = @sin` now give the error `fnop`. Left for Phase 36: `switch`, `arrayfun`, `structfun` and `[a, b(2)] = f(x)`.
Decisions 51 to 54 are new.

## Phase 30: text functions (done)

- `upper`, `lower`, `strtrim`, `strcat`, `strrep`, `strsplit`, `strjoin`, `strcmp`, `strcmpi`, `strncmp`,
  `strfind`, `contains`, `startsWith`, `endsWith`, `replace`, `int2str` and `mat2str`.
- Types: `ischar`, `isstring`, `isnumeric`, `iscellstr`, `isequal` and `class`.
- Checked against Python's `str` methods and `re`, by UTF-16 code unit (decision 8). The text of
  `mat2str` must give its value back, bit for bit, through the parser of `oracle.py`.
- Files: `src/strings.js` (new), with a `strings` battery. `src/text.js` keeps numbers as text.

Done with 23 new functions (200 in all). They take a row of char, a string array or a cell array of text, and the result keeps
that kind. The battery runs 14439 lines and checks 37 results printed in MATLAB's documentation. The example
`quantum/hydrogen` had variables named `lower` and `upper`, now functions, so they are `low` and `high`. Left out:
`'ForceCellOutput'` of `strfind` and regular expressions in `strsplit`. Decisions 55 to 57 are new.

## Phase 31: fuzzy logic (done)

The functions of MATLAB's Fuzzy Logic Toolbox for a Mamdani system, with their names and call forms. Sugeno comes
after Mamdani works.

- Membership functions: `trimf`, `trapmf`, `gaussmf`, `gauss2mf`, `gbellmf`, `sigmf`, `dsigmf`, `psigmf`, `smf`,
  `zmf` and `pimf`, as `trimf(x, [a b c])`. `probor`, the probabilistic OR.
- `defuzz(x, mf, type)` with `'centroid'`, `'bisector'`, `'mom'`, `'som'` and `'lom'`.
- A Mamdani system: `fis = mamfis('Name', 'tipper')`, `addInput`, `addOutput`, `addMF`, `addRule` (with rule text
  such as `"service==poor | food==rancid => tip=cheap"`, or a rule matrix), `evalfis(fis, x)` and `showrule`. The
  defaults are MATLAB's: AND by `min`, OR by `max`, implication by `min`, aggregation by `max`, centroid
  defuzzification, and the output range sampled at 101 points.
- `fis` is a struct with the field names of MATLAB's `mamfis` object (`fis.Inputs(1).MembershipFunctions(2)`), so a
  script that reads or sets them runs in both. `class(fis)` is `struct` here and `mamfis` in MATLAB (a new decision).
- Plots: `plotmf(fis, 'input', 1)` draws each membership function of a variable, `gensurf(fis)` draws the output
  against two inputs by `surf`.
- Then `sugfis` (Sugeno of order 0 and 1, output by weighted average), so the examples can compare the two.
- Tests: a `fuzzy` battery. The reference is built from NumPy code (`tests/fuzzy_ref.py`), the formulas of each
  membership function as MATLAB's documentation writes them, bit for bit. `defuzz` and `evalfis` are also checked
  against the exact value (fractions), and against the results MATLAB's documentation prints.
- Needs the structs of Phase 29 and the text functions of Phase 30.
- Files: `src/fuzzy.js`, `tests/fuzzy.test.js`, `tests/fuzzy_ref.py`, `tests/test_fuzzy.py`.

Done with 23 new functions (223 in all), Mamdani and Sugeno. The battery runs 13081 lines. The tipper of MATLAB's
documentation gives the results printed there. Left out: `plotfis`, which needs boxes the figure does not draw yet.
Decisions 58 to 61 are new.

## Phase 32: examples of AI, part 5: fuzzy logic (done)

New folder `examples/ai/fuzzy`. Each script draws its membership functions with `plotmf` and its output with
`gensurf` or a time plot.

- `membership.alt`: every membership function of Phase 31 on one axis, and fuzzy AND, OR and NOT of two of them.
- `defuzz.alt`: one aggregated set and the five defuzzification methods marked on it.
- `tipper.alt`: the tip from service and food quality, step by step: fuzzify, apply the rules, aggregate,
  defuzzify, then the whole surface by `gensurf`.
- `fan.alt`: a fan speed controller from temperature and humidity.
- `tank.alt`: the water level of a tank held by a fuzzy valve controller, against a PI controller.
- `fuzzy_pid.alt`: a fuzzy PD controller against the PID of `examples/control`, on the same plant, with their step
  responses.
- `braking.alt`: brake force from speed and distance to an obstacle, the stop simulated for several speeds.
- `mamdani_sugeno.alt`: the same rules in a Mamdani and a Sugeno system, their surfaces side by side.

Done with the 8 scripts, 155 in all. `membership.alt` has its functions on three axes, since one takes up to 9 lines.
`fuzzy_pid.alt` also draws the plain PD, which is the fair match for a fuzzy PD. The rules of `tank.alt` stop opening
the valve once the level rises: without that the level went 0.16 m past the goal. These scripts showed that a legend
with four names could run past the edge of its plot, now fixed.

## Phase 33: special functions and whole numbers (done)

- `gamma`, `gammaln`, `beta`, `erf`, `erfc` and `erfinv`, in `src/special.js`. NumPy has none of them, so they are checked
  against the exact value (mpmath, then MPFR). `erf`, `erfc` and `gammaln` take fdlibm's steps. `gamma` is a product in two
  doubles times the rational function of FreeBSD's `b_tgamma.c`, and `beta` is made of three of them. The file keeps the
  notices of both sources.
- `factorial`, `nchoosek(n, k)`, `nchoosek(v, k)`, `primes`, `isprime`, `factor` and `perms`, in `src/numbers.js`. They are
  exact, checked against Python's `math` and `itertools`, a sieve and GMP.
- `gamma`, `beta`, `erf` and `erfinv` stay within 1 ULP, `gammaln` and `erfc` within 2.
- `counting.alt`, `derangements.alt` and `taylor.alt` use `factorial` and `nchoosek` now. `beta` is a function, so
  `minimax.alt` and `convergence.alt` have another name for that variable.

## Phase 34: integrals, minimums and ODEs (done)

- `integral(f, a, b)`: adaptive Gauss-Kronrod 7-15 with `AbsTol` and `RelTol`, and infinite limits by a change of
  variable. Its results match the 16 digits that MATLAB's documentation prints for `log(x)`.
- `fminbnd` (Brent's method), `fminsearch` (Nelder-Mead), `ode23` (Bogacki-Shampine), and their options by `odeset` and
  `optimset`. `ode45` takes options now. The number of steps and iterations is the one MATLAB's documentation prints.
- All in `src/solve.js`, with `ode45` moved there from `numeric.js`. Checked bit for bit against the same steps in
  `tests/solve_ref.py`, and against the exact answer.
- New examples: `math/integral.alt` and `statistics/fit_fminsearch.alt`, 157 in all. `numerical/integration.alt` and
  `numerical/ode_methods.alt` compare their rules with `integral`, `ode23` and `ode45`.

## Phase 35: plots (done)

- `colormap` with `gray`, `hot`, `jet`, `cool`, `default` or a matrix of colors, for the whole figure, and the functions
  `gray(m)`, `hot(m)`, `jet(m)` and `cool(m)`. The purple map of decision 42 stays the default. `parula` stays out, since its
  data has a license.
- `shading flat`, `shading interp` and `shading faceted` for `surf`.
- `errorbar`, `area` (stacked columns, with a base) and `polarplot`.
- A title or an axis label longer than its cell moves to fit, and then is cut with an ellipsis, so a long `ylabel` on a phone
  no longer touches the legend.
- The new names can be variables of a script (decision 66).
- New examples: `electromagnetism/antenna.alt`, `statistics/errorbars.alt`, `math/epidemic.alt` and `math/colormaps.alt`, 161 in
  all.

## Phase 36: statements over several lines, and switch (done)

- A matrix or a cell array in brackets over several lines, each line a row, and `...` to go on with a statement on the next line.
- Comments over several lines, from `%{` to `%}`. Before this phase the lines between them ran.
- `switch`, `case` and `otherwise`.
- Outputs that go to a place: `[a, b(k)] = f(x)`, `[s.a, c{2}] = f(x)`.
- `[]` for one size in `reshape(A, 1, [])`, and `NaN(m, n)` and `Inf(m, n)`.
- An error on a later line of a statement tells that line and its column.
- New example: `geometry/turtle.alt`, 162 in all.

`syntax.lines` joins the lines before a script is parsed, and `oracle.logical_lines` does it again in Python. The `syntax` battery
compares them on 1500 random scripts of brackets, quotes, line breaks, `...` and `%{`. Decisions 69 to 71 are new.

## Phase 37: functions of data and of cell arrays (done)

- `cummax`, `cummin`, `histcounts`, `interp2`, `interp1` with `'spline'` and `'pchip'`, and `conv(u, v, 'same')` and `'valid'`.
- `arrayfun` and `structfun`, and `sort`, `unique`, `string` and `char` of a cell array of text.
- `sind`, `cosd`, `tand`, `deg2rad` and `rad2deg`.
- New examples: `numerical/splines.alt` and `numerical/terrain.alt`, 164 in all.

`interp.js` holds the curves. `interp_ref.py` runs its steps in doubles, for the bits, and in fractions, for the exact curve, and
SciPy must agree too. Decisions 72 to 75 are new.

## Phase 38: options of the solvers (done)

- `integral` with `'ArrayValued'` and `'Waypoints'`.
- `fzero` with `optimset`, and its flag and info. It takes TolX and Display.
- `sol = ode45(...)` and `sol = ode23(...)`, with `deval` for the solution and its derivative at any point.
- Complex `cov` and `corrcoef`, `cov(A, 'omitrows')` and `'partialrows'`, and `corrcoef(A, 'Rows', 'complete')` and `'pairwise'`.
- Calls inside calls that use up the stack of the browser give a clear error. Before, the page called it a fault of
  Alisti and asked people to report it.
- New example: `mechanics/skydive.alt`, 165 in all.

The Worker's stack ends at about 160 levels for a plain function, and at about 75 with many nested blocks. So 500 levels, MATLAB's limit,
would need an engine that keeps its own stack, and the limit stays at 100. `deval` is checked against the exact
solution of 12 equations and its derivative, with both solvers and two tolerances. Decisions 76 to 79 are new.

## Phase 39: details of plots and text (done)

- `xlim`, `ylim`, `zlim`, `clim`, `rlim` and `thetalim`, and `axis` with 6 values, `on` and `off`.
- `xline` and `yline`, with a style and a label.
- `cmap = colormap`.
- `'LineWidth'`, `'LineStyle'`, `'Marker'`, `'Color'` and `'DisplayName'` in the plots made of lines. The style of `quiver`, and
  the marker and `'filled'` of `scatter`.
- `legend` with `'Location'`, `'Orientation'`, a cell array and `show`. Before, it took these words as names of lines.
- `sprintf` with `*`, `%2$s`, `%ld`, `\x41` and `\101`.
- New example: `statistics/control_chart.alt`, 166 in all.

Decisions 80 to 84 are new.

## Phase 40: smaller test files (done)

- `program.json` went from 43.8 MB to 17.2 MB with every value kept. Each list of numbers is written once per script, as
  text or as the base64 of its 64 bits, whichever is shorter (`packer` in `harness.js`, `unfold` in `common.py`).
- The 3031253 values were compared with the file from before, bit for bit.
- The preview passes `--password-store=basic` to Chromium.

The owner approved Phases 40 to 49 and their order on 2026-12-25.

## Phase 41: everyday arrays (done)

- `src/sets.js` (new), 22 functions: `nnz`, `flip`, `rot90`, `sub2ind`, `ind2sub`, `accumarray`, `ismember`, `union`, `intersect`,
  `setdiff`, `setxor`, `sortrows`, `randi`, `magic`, `isvector`, `isrow`, `iscolumn`, `isscalar`, `ismatrix`, `eps`, `realmax`,
  `realmin`. The Doc tab has a new section, Sets.
- The sets take numbers, text, strings, cell arrays of text and complex values, with `'rows'`, `'stable'` and `'sorted'`.
- `sets_ref.py` is their reference in NumPy. `test_sets.py` also checks them against `numpy.union1d` and the like, Python's sets, and
  the sums of the magic squares.
- `xrd.alt` takes the copper wavelength: the owner says the sample was measured with a copper tube. The three peaks give a cell of
  2.864, 2.870 and 2.866 Å, and pure iron has 2.866 Å.
- New examples, 172 in all: `statistics/dice.alt`, `statistics/league.alt`, `math/magic_squares.alt`, `computing/life.alt`,
  `combinatorics/stickers.alt` and `numerical/best_step.alt`.
- Decisions 85 to 87.

## Phase 42: language (done)

- `try`/`catch`, `varargin` and `varargout` in `src/program.js` and `src/engine.js`.
- `src/language.js` (new), 14 functions: `error`, `warning`, `MException`, `throw`, `rethrow`, `assert`, `nargin`, `nargout`,
  `narginchk`, `feval`, `func2str`, `str2func`, `tic`, `toc`. The Doc tab has a new section, Errors, calls and time.
- `language_ref.py` is their reference in Python. 400 of the test scripts are random blocks inside blocks.
- New examples, 176 in all: `numerical/bracket.alt`, `numerical/root_race.alt`, `computing/retry.alt` and `computing/speed.alt`.
- Decisions 88 to 91.

## Phase 43: statistics (done)

- `src/stats.js` (new), 13 functions: `quantile`, `prctile`, `iqr`, `skewness`, `kurtosis`, `movmean`, `zscore`, `normpdf`, `normcdf`,
  `norminv`, `tcdf`, `binopdf`, `poisspdf`. The Doc tab has a new section, Probability.
- The distributions are checked against the exact value, from `normcdf(-38)` to `binopdf` with 10^12 tries.
- New examples, 181 in all: `statistics/percentiles.alt`, `statistics/ttest.alt`, `statistics/goals.alt`, `statistics/acceptance.alt` and
  `signals/moving_average.alt`.
- Decisions 92 to 94.

## Phase 44: polynomials and signals (done)

- `src/signal.js` (new), 17 functions: `polyder`, `polyint`, `deconv`, `residue`, `gradient`, `fftshift`, `ifftshift`, `fft2`, `ifft2`,
  `xcorr`, `hann`, `hamming`, `butter`, `freqz`, `filtfilt`, `detrend`, `unwrap`. The Doc tab has a new section, Signals and filters.
- They use `+`, `-`, `*`, `/` and `sqrt` only, so the bits are the same in every browser.
- New examples, 186 in all: `signals/lowpass.alt`, `signals/echo.alt`, `signals/leakage.alt`, `signals/image_filter.alt` and
  `circuits/fractions.alt`.
- Decisions 95 to 98.

## Phase 45: control (done)

- `src/control.js` (new), 17 functions: `tf`, `ss`, `feedback`, `series`, `parallel`, `pole`, `zero`, `dcgain`, `evalfr`, `c2d`, `step`, `impulse`,
  `lsim`, `bode`, `nyquist`, `rlocus`, `margin`. The Doc tab has a new section, Control systems.
- `+ - * / \ ^` work on systems. `step`, `bode` and the others draw when alone on a line, and so does `freqz` now. A statement can draw more than one plot.
- New examples, 191 in all: `control/speed.alt`, `control/margins.alt`, `control/nyquist_plot.alt`, `control/state_feedback.alt` and
  `control/sampling.alt`.
- Decisions 99 to 103.

## Phase 46: solvers (done)

- `src/optim.js` (new), 6 functions: `integral2`, `ode15s` for stiff equations, `fsolve`, `lsqcurvefit`, `linprog`, `quadprog`.
- Each has its own check against SciPy or the exact value (`tests/test_optim.py`).
- 6 examples: shipping, portfolios, a stiff reaction, the volume of a solid, a robot arm and the fit of an oscillation.

## Phase 47: text (done)

- `src/pattern.js` (new), 12 functions: `regexp`, `regexpi`, `regexprep`, `sscanf`, `split`, `join`, `extractBetween`, `extractBefore`,
  `extractAfter`, `pad`, `strip` and `erase`.
- Functions of numbers take text: `max('abc')`, and `sin('a')` until Phase 65. `str2double` takes a cell array.
- 4 examples: the log of a web server, molar masses, GPS sentences and Zipf's law.
- Decisions 108 to 111.

## Phase 48: plots (done)

- `src/plots.js` (new), 15 functions: `pie`, `barh`, `scatter3`, `fplot`, `boxplot`, `patch`, `xticks`, `yticks`, `xticklabels`, `yticklabels`,
  `xscale`, `yscale`, `zscale`, `sgtitle` and `yyaxis`.
- `'FontSize'`, `'FontWeight'` and `'Color'` in texts, `'FaceColor'` and `'stacked'` in bars, colors as `[r g b]` and log axes in 3-D.
- 6 examples: Michelson's speed of light, the elements of the body and of the crust, the power of a load, curves from functions, the planets and the
  Sierpinski triangle.
- Decisions 112 to 116.

## Phase 49: number types (done)

- `src/types.js` (new), 18 functions: `single`, `int8` to `int64`, `uint8` to `uint64`, `cast`, `typecast`, `idivide`, `intmax`, `intmin`, `flintmax`, `isinteger`,
  `isfloat` and `isa`. The Doc tab has a new section, Number types.
- Operators, indexes, joins, `for`, `sum`, `max`, `sort`, `sprintf` and most functions of values keep the class. Memory shows 1, 2, 4 or 8 bytes a value.
- `zeros`, `ones`, `eye`, `eps`, `realmax` and `realmin` take the name of a class, and `sum` and `prod` take `'native'`.
- 4 examples: the bits of a single, sums in single, the brightness of an image and the year 2038.
- Decisions 117 to 123.

Each of Phases 40 to 49 also brought 3 to 6 examples that use its functions.

## Phase 50: short card (done)

- The card of Alisti on the home page went from 2,229 to 436 characters in English, and from 2,295 to 469 in Portuguese.
- It names the areas and no longer lists functions. The Doc tab and `README.md` list them.
- Decision 124.

## Phase 51: hide panels and ready arrangements (done)

- `src/layout.js` (new) keeps the layout as data: a tree of splits with a group of tabs in each leaf, and the hidden panels. `assets/js/pages/alisti-screen.js` (new) draws it.
- The command line is a panel as the others. Every split can be dragged, or moved with the arrow keys.
- A Screen menu shows and hides the command line, Memory, Editor, Doc and each plot. A panel shown again goes back beside the tabs it had.
- Focus mode hides the title and its links. Esc brings them back. It also hid the header of the site, which left the page after Phase 67.
- Four ready arrangements: the usual one, Editor and plots, plots only, and three columns. Swap sides is in the menu too.
- The menu is on the line of the title. The note below the lab became the About window.
- Tests: the `layout` battery, 2,032 cases against `layout_ref.py`.
- Decisions 127 to 131.

## Phase 52: move panels and tile plots (done)

- A tab dragged to another group joins it, at the place among its tabs where it is dropped. A tab dropped on an edge of a group opens a new group there, with half of the room. The edges of the whole layout take a tab too.
- The ⋮ of each group, and a right click on a tab, list every place the tab can go, and Hide. This is the way for the keyboard and for touch.
- The Screen menu shares the open plots among groups of their own: side by side, stacked, in a grid, or back in tabs.
- `figure`, `close` and `subplot` stay as they are. The language gets no new command, since MATLAB has none for this.
- Tests: the `layout` battery has 2,912 cases now.
- Decisions 132 to 134.

## Phase 53: profiles and sessions in JSON (done)

- The layout is saved by itself, as before. The page opens with it, with no variables and no plots.
- Profiles, in the menu, saves the layout, the variables, the plots and the files of the Editor under a name, in this browser, and opens them again. A profile can be renamed and deleted. Boxes choose which parts go in.
- Save to a file writes `alisti-session.json`, and Open a file reads it. The variables go as the Alisti code that gives each value back, as `save` writes it. A plot goes as its data, not as a picture, so it is drawn again and still answers to `hold on`.
- A file that is opened is checked: its version, its form, its size, up to 5 MB, and every text of its plots.
- `src/session.js`, with `tests/session_ref.py` as its reference. Tests: 3,013 cases, and the 211 example scripts saved and opened again on the page.
- Decisions 135 to 140.

## Phase 54: demo GIF (done)

- `tools/make-demo.py` records a session on the page, 34 seconds then and 81 since Phase 70, in headless Chromium, and ffmpeg makes a GIF and an MP4 of it, in English and Portuguese, at 1200×675 and 1080×1080.
- The session: a matrix and its eigenvalues, the variables in the Memory tab, two examples loaded and run in the Editor (a fuzzy system that brakes a car, and four solids in 3-D), the two plots side by side from the Screen menu, and a profile saved.
- The 1200×675 GIFs are `assets/img/alisti-demo-en.gif` and `alisti-demo-pt.gif`, about 0.65 MB each then and 1.6 MB now. The two READMEs show the English one. The other files go to `.preview/demo/`, which git does not keep.
- `figure` followed by `subplot` now draws on the plot that `figure` opened.
- Decisions 141 to 145.

## Phase 55: hangs and crashes (done)

Phases 55 to 62 fix what the first full review found: 239 findings in [`full-revision-1.md`](full-revision-1.md). Phases 63 to 67 fix the second one,
[`full-revision-2.md`](full-revision-2.md), which compared Alisti with MATLAB R2026b call by call. They were done in this order: 55, 56, 57, 63, 64, 65, 66, 58, 59, 60, 61, 62, 67.

- `eig`, `roots`, `rlocus`, `expm`, `fzero` and `binopdf` end for values near the largest and the smallest double.
- A line with hundreds of nested brackets gives an error, and long lists no longer break `sprintf`, `regexp` and `save`.
- The Editor has a Stop button of its own, and Ctrl+C stops a run from there.

## Phase 56: a strict test bench (done)

- Each JSON of a battery says which code it was made from, and a test refuses an old one. `floors.json` has the number of cases each check must see.
- The slack follows the value. Only a value that comes from an inexact function, such as `sin` or `randn`, may differ, by 2 ULP. After a distribution, such as `binopdf`, the limit is larger.
- Every battery runs with three seeds. The name in an error message must be the one of the reference.
- New tests: the page in headless Chromium (`test_page.py`), bits of words, and lines run in MATLAB.

## Phase 57: wrong results (done)

- `A \ b` by least squares and `polyfit` use Householder QR with column pivoting, so dependent columns give a basic answer, as MATLAB.
- Fixes in `expm`, `quadprog`, `interp2`, `xcorr`, `tcdf`, `dcgain`, `fzero`, `fft` and `A(rows, cols) = B`.
- Conventions follow MATLAB from here on (decision 146): `round(2.5)` is 3, `var(5)` is 0, `any(NaN)` is 0.

## Phase 58: the page (done)

- `hold` belongs to its axes. `figure(n)`, `close(n)`, `clf`, `clear all`, `clearvars`, `pause`, `drawnow`, `help name` and `doc name` work.
- A session takes only statements such as `a = 1` as variables, and keeps the values that a handle kept.
- A Share link holds up to 8,000 characters. Keyboard, focus and screen reader fixes in the panels.

## Phase 59: documents and wording (done)

- The Doc tab is the full list of functions. The README names the main ones.
- The files that follow code of other projects say their license in the header.

## Phase 60: forms of the language (done)

- `x(floor(end / 2))`, `[m, i] = f(x)` of a handle, `@(~, y) y`, `'a':'e'`, `fprintf(1, ...)`, `A .\ B`, `0x1F`, `0b101`, `1d3`, `"a" < "b"` and `s{1}` of a string.
- 582 lines typed in MATLAB first.

## Phase 61: words and flags (done)

- `'all'`, `'omitnan'` and `'includenan'` in the data functions, `cat`, `deal`, `ndims`, `find(X, n, 'last')`, `interp1(v, xq)` and `rng default`. 409 functions.

## Phase 62: small screens and speed (done)

- A grid of subplots becomes one column on a narrow plot. Tick labels do not touch, and legends stay inside the frame. The Doc has a list of sections in a narrow panel.
- The page sends only the variables that changed, and draws a figure once for each group of events. `gamma` and `fft` of lengths with large prime factors are faster.

## Phase 63: values with MATLAB's own rule (done)

- `a:s:b`, `linspace`, `for`, `mod`, `rem`, `gradient`, `histcounts`, `lsim`, `polyval`, `inv` of a singular matrix, the tokens of `regexp`, `rng(0)` and the filling of `rand`.
- Each rule comes from calls typed in MATLAB R2026b. `tests/matlab_ranges.json` and `tests/matlab_values.json` keep the calls and the answers.

## Phase 64: text rules (done)

- `sprintf`, `fprintf`, `num2str`, `string` and `mat2str` write what MATLAB writes. 2,553 calls typed.

## Phase 65: refuse what MATLAB refuses (done)

- `sin(true)`, `sin('a')`, `[true 'a']`, `"1" == 1`, `**` and the others are errors, so code that runs here runs in MATLAB. `tests/matlab_refused.json` keeps the calls.

## Phase 66: shapes and classes (done)

- The size and the class of a result follow MATLAB: `find(0)` is 0×0, `[[] true]` is double, `median` of logical values is logical. 2,598 lines typed.

## Phase 67: other classes of values, and plots (done)

- Functions take `single`, integers, text, complex values, `NaN` and `Inf` where MATLAB does, and give the class MATLAB gives. 16,678 calls typed.
- Plots take cell arrays as titles, sizes and colors for each point in `scatter`, and groups in `boxplot`.
- New functions: `missing`, `ismissing` and `strings`. 412 functions. The `sweep` battery puts odd values in each place of each function.

After it, the page of Alisti lost the header and the footer of the site, so the panels take the whole window (decision 159). The demo GIFs grew to 84
seconds, with more uses of the program (decision 160).

## Phase 68: what the reviews left open (done)

- `A ^ p` with a `p` that is not whole is right for a matrix with too few eigenvectors, by the Schur form.
- `log1p` of a complex number keeps its digits near 0. The sign of a zero does not choose the side of a cut.
- `fft2` and `ifft2` of symmetric values are real. `var` and `std` take weights. `str2double` reads `0x10` and `i+1`. Only a literal `[]` deletes.
- 2,618 calls typed in MATLAB.

## Phase 69: short functions for scripts (done)

- The names of the operators as functions: `plus`, `mtimes`, `eq`, `uminus`, `transpose`, `colon` and the others, 21 in all.
- Text: `count`, `strtok`, `insertAfter`, `insertBefore`, `eraseBetween`, `reverse`, `splitlines`, `deblank`, `blanks`, `newline`, `cellstr`, `str2num`, `strncmpi`, `isspace`, `isletter`,
  `isstrprop`, `isStringScalar`, `isvarname` and `iskeyword`.
- Cells and structs: `cell2mat`, `getfield`, `setfield`, `orderfields`, `struct2cell` and `cell2struct`.
- Arrays: `height`, `width`, `range`, `bounds`, `issorted`, `issymmetric`, `ishermitian`, `isdiag`, `istril`, `istriu`, `ndgrid`, `poly` and `isequaln`.
- `missing` keeps its class in a variable, a cell, a struct and a saved session.
- 471 functions. 2,228 calls typed in MATLAB.

## Phase 70: as in MATLAB (done)

- The decisions below that say to check something against MATLAB were checked: 1,204 calls typed. Most of them are now accepted by the owner.
- `switch` takes the values MATLAB takes. `[a, b] = f(x)` fills its outputs from left to right.
- A value put in an array takes the class of the array. A single and a double are compared by their exact values.
- `sscanf` takes sizes for text, `%ld` and hexadecimal numbers, and stops at the ends of 32 bits. `sprintf` takes `%2$s` with matrices.
- `fzero` gives the flag -4 when it meets a complex value. `sort` of a cell array of text takes a matrix.
- `bar` and `barh` take 9 columns, and `imagesc` draws a matrix of any size. The PDF of a plot holds pictures.
- Each example that draws starts its plot with `figure` (decision 165).

## Phase 71: functions of matrices (done)

- New functions: `schur`, `hess`, `sqrtm`, `logm` and `rref`, in `src/schur.js`, and `lsqnonneg`, in `src/optim.js`. 477 functions.
- 875 calls typed in MATLAB. `sqrtm` and `logm` are checked against the exact matrix, worked out with 90 digits.
- An empty array with a shape keeps it when values go in, and a lone `:` is the whole side also when the side has size 0, as in 561 calls typed in MATLAB.
- The battery `data` is now two, `data` and `datawords`. Its file had passed 50 MB, the size at which GitHub gives a warning.

## Phase 72: integrals and more outputs (done)

- New functions: `quadgk`, `quad`, `quadl` and `quadv`, in `src/solve.js`, and `del2`, in `src/signal.js`. 482 functions.
- `integral` and `quadgk` take complex values and paths. They give the value they have, with a note, when they stop before the tolerance.
- More outputs: the bins of `histcounts`, `[p, S, mu] = polyfit` with `[y, delta] = polyval`, the state of `filter`, `[f, e] = log2(x)`, and `P`, `RL` and `RU` of `corrcoef`.
- `@(x)'a'` is read as text: the `)` of the inputs of a handle does not make the quote a transpose.
- 1,345 calls typed in MATLAB. The rule of `del2` and the limits of `integral` and `quad` come from them.

## Phase 73: forms that were missing (done)

- `single` matrices in `A \ b`, `A / B` and `A ^ p`.
- `A \ b` with fewer rows than columns gives a basic answer, as MATLAB.
- `'reverse'` in `cumsum`, `cumprod`, `cummax` and `cummin`. `'MissingPlacement'` and `'ComparisonMethod'` in `sort`, `sortrows` and `issorted`. `'ComparisonMethod'` in `max` and `min`.
- `s = rng`, `rng(s)`, `rng('shuffle')` and `rng(s, 'twister')`.
- 2,338 calls typed in MATLAB. No new function, so the count stays at 482.

## Phase 74: lists on the left, and eval (done)

- `[c{:}] = deal(0)`, `[c{1:3}] = f(x)` and `[s.a] = deal(1, 2)`: each place on the left takes one output.
- `a = c{:}` and `a = s.a` take the first value.
- `eval(code)`, `eval(code, other)` and `x = eval(code)`. 483 functions.
- `err.stack`, with the name and the line of each function that was open, and `err.cause`.
- 296 calls typed in MATLAB.

## Phase 75: reading the axes (done)

- `r = xlim`, `ylim`, `zlim`, `clim`, `rlim`, `thetalim` and `axis`, `v = xticks` and `yticks`, `w = xscale` and the others, `[az, el] = view` and `xlim('mode')`.
- `ishold`. 484 functions.
- `axis ij`, `xy`, `image`, `manual`, `vis3d` and `'auto x'`, and more than one word, as `axis equal tight`.
- The ends and the ticks of an axis follow the rule that MATLAB's calls show, in `src/axes.js`. Bars, stems, boxes and histograms have the room they have there.
- `xlim` on polar axes, `rlim` on any other axes, `close(7)` of a plot that is not open and a plot that cannot share the axes stop the script, as in MATLAB. They were lines of the page before.
- 1,176 calls typed in MATLAB.

## Phase 76: objects of plots (done)

- `h = plot(x, y)`, `ax = subplot(2, 1, 1)`, `t = title('a')`, `l = legend` and the others give objects, one for each line. `h.LineWidth = 3`, `ax.XLim` and `t.String` change and read the plot.
- `gca`, `gcf`, `get`, `set`, `axes`, `cla`, `delete`, `findobj`, `isgraphics`, `ishandle`, `ishghandle`, `isvalid`, `isprop` and `gobjects`. 498 functions.
- The axes come first in `plot(ax, x, y)`, `title(ax, 'a')`, `xlim(ax, [0 5])`, `legend(ax, 'a')` and the like, and `legend(h, 'a')` names the lines in `h`.
- `src/handles.js` has the properties, by type. The page makes in its plot the changes that the worker sends.
- `sgtitle` before the first `subplot` stays in the same figure.
- 1,224 calls typed in MATLAB.

## Phase 77: the look of plots (done)

- `'EdgeColor'`, `'LineStyle'`, `'LineWidth'`, `'FaceAlpha'` and `'EdgeAlpha'` for bars, areas, histograms, polygons and surfaces, `'FaceColor'` for surfaces, `'MarkerFaceAlpha'` for `scatter` and `'CapSize'` for `errorbar`. SVG, PDF, PNG and JPG keep the transparency.
- `ax.FontSize`, `ax.FontWeight`, `ax.LineWidth`, `box on` and `axes('FontSize', 14)`. The legend has `FontSize`, `Location` and `Orientation`.
- `grid minor`, on flat, 3-D and polar axes.
- `linkaxes` and `box`. 500 functions.
- `fill` draws more than one polygon.
- A color given in numbers comes back as it was: `h.Color` is `[0.5 0.2 0.1]`.
- 229 calls typed in MATLAB. Still to be typed: what `ax.Box` says after each kind of plot, and where MATLAB puts the lines of the minor grid.

## Phase 78: the lines of contour and the slices of pie (done)

- `C = contour(Z)` and `[C, h] = contour(Z)`, with the points in MATLAB's order. The rule comes from 349 levels typed in MATLAB.
- `contour(Z, '--k')`, `'LineColor'`, `'LineStyle'`, `'LineWidth'`, `'LevelList'` and `'ShowText'`, and the same as properties of `h`.
- `clabel(C, h)` writes the heights on the lines. 501 functions.
- A cell with one `NaN` corner gives the lines of the triangle that is left. The automatic levels include the highest value, and `contourf` starts at the lowest one, as in MATLAB.
- `h = pie(x)` gives each slice and its text, with `FaceColor`, `String`, `FontSize` and `Position`.
- `arrayfun`, `cellfun` and `structfun` take a function that gives strings.
- The bands of `contourf` were painted in the wrong order when the plot had low bands, and followed the cells and not the lines. Fixed.
- 300 calls typed in MATLAB.

## Phase 79: a color for each bar and each point (done)

- `b = bar(y, 'FaceColor', 'flat')` and `b.CData(2, :) = [0.5 0 0.5]`. `CData` takes a color for each bar, one color for all, or numbers for the color map. `'EdgeColor', 'flat'` takes the same colors for the edges.
- `scatter(x, y, s, C)` and `scatter3` with a color for each point, a row `[r g b]` for each.
- `clim` and `colorbar` count the numbers of these bars.
- Written from MATLAB's documentation. No call typed in MATLAB: its hours of December are used up. The questions are ready for January. No new function, so the count stays at 501.

## Phase 80: colors of the page (done)

- A Colors menu with eight palettes. Original is the look of the site, and it stays the first choice. Ocean, Forest, Amber, Graphite and High contrast are dark. Lilac and Paper are light.
- A palette changes the page, the plots already drawn, the color map, the exported files and what a script reads, as `h.Color` and `colormap`. The browser keeps the choice for the page of Alisti alone.
- `_data/alisti_colors.json` has every palette. The `colors` battery and `test_colors.py` check the contrast of the text, the 3 colors of the lines for each kind of color vision deficiency, the lightness of the color map, and the values of the engine against NumPy.
- A plot changed while another tab is in front now shows the change when it comes back. Before, it could stay as it was.
- No new function, so the count stays at 501.

## Phase 81: an RPN calculator (done)

- A Calculator button in the menu, and a line under `help`, open a scientific calculator on the whole screen. The owner asked for it on 2026-12-29, since code is hard to type on a phone.
- 44 keys, and 2nd and hyp give most of them another function. Every key is in sight on a phone, upright or on its side, with no scroll. The smallest is 39 px high at 360×560.
- The stack holds up to 100 numbers, real or complex. Undo goes back 100 steps. STO and RCL use the variables of Memory.
- A keyboard works too, with copy and paste. The stack and the angle are there after a reload, and the back button of a phone closes the calculator.
- `src/calculator.js` has the stack and calls the functions of the command line. `test_calculator.py` has it again in Python. `test_page.py` uses the screen.
- ENTER shows the number going up, and the line for typing stays empty under it, with a cursor. Before, the number stayed in the same place. The owner found it.
- An example opens when the Editor has 12 files. It takes the place of the oldest example with no changes. Before, Run kept running the file that was in front. The owner found it.
- The demo shows the calculator too. Each GIF now has 99 seconds and about 2 MB.
- No new function, so the count stays at 501.

## Phase 82: only the tests that a change reaches (done)

- The result of a battery counts for the files of `src/` that the battery needs. Before, any change in `src/` made every result old. A new file such as `calculator.js` ran the 48 batteries again.
- The page of a battery has only these files. It stops when it reads another one, so the rule cannot miss a file.
- `tests/run_all.py` runs the batteries, the tests and the audit that a change reaches. It sees which files each test reads while it runs.
- A full run has 288 steps with the three seeds and took 95 minutes here. After a change in `calculator.js` alone, 8 steps run. After a change in `eigen.js`, nearly all of them run, since the engine uses it.
- After each push, GitHub checks that the tests ran with the code that was pushed (`run_all.py --check`). It reads `tests/record.json` and runs no test.
- No test was taken out, and each battery still runs with three seeds. The owner asked for the rule on 2026-12-29.

## Next

Nothing here is started. The review comes first. The owner sets the order of the rest.

- A third full review of Alisti, as the two before.
- Lean, to generate the formal verification of a script written in Alisti. How it works is still to be decided.
- A simulation part. What it simulates and how it looks are still to be decided.
- Assignments: complex values in arrays of singles.
- Plots: objects for the parts of `boxplot`.
- Surfaces ready to draw: `peaks`, `sphere`, `cylinder` and `ellipsoid`.
- Two findings of the first review stay as they are, and the README says so: least squares with `NaN` or `Inf` in `A` (248) and `polyfit` with the same `x` twice (250).

Not planned: arrays of three dimensions, and with them `squeeze` and `permute` (decision 164).

Not planned: lighting. A light changes the color of a face, and here the color says the height (decision 84).

Not planned: LAPACK's order of eigenvalues. It comes from its multishift QR with aggressive early deflation, whose
steps depend on block sizes set for each machine, so Alisti keeps its own order (decision 22).

## Decisions

1. Matrix product. BLAS picks the order of sums and the use of FMA for each machine, so its last bit cannot be
   repeated. Alisti uses Dot2 and is tested against the exact dot product, within 1 ULP where the sum does not
   cancel almost completely. `AUDIT.md` lists every value where `numpy.matmul` differs.
2. `std` and `var` divide by N - 1, as MATLAB, and are checked against `numpy.std(x, ddof=1)`.
3. Memory keeps a matrix row by row, as NumPy (C order). That is the order the byte test compares. Indexes count
   down the columns, as MATLAB.
4. `a:b` includes `b`, as MATLAB. The values are computed as `numpy.arange` computes them. Phase 63 changed the values to MATLAB's
   (decision 148).
5. `max` and `min` leave NaN out, as MATLAB, and are checked against `numpy.nanmax` and `numpy.nanmin`. The index is
   the first place that holds the value, as MATLAB. `any(NaN)` is 1, as `numpy.any`. Since decision 146 it is 0, as MATLAB.
6. `var` and `std` of a single value give NaN, as `numpy.var(x, ddof=1)`. Since decision 146 they give 0, as MATLAB.
7. Text is checked against Python's `%` operator, which follows C. MATLAB's own rules for `sprintf` (format again,
   `%e` for a value that does not fit) are written on top from its documentation.
8. A char array holds UTF-16 code units, as JavaScript and MATLAB. Memory stores each in 4 bytes, as NumPy's `<U`.
9. An axes holds up to 3 series, the number of colors checked for color vision deficiency on the dark surface.
   MATLAB's color letters pick from those colors. A plot with `hold off` opens a new tab, unless the current axes is
   empty or part of a `subplot` grid. MATLAB draws over the current figure instead.
10. `histogram(x)` uses 10 bins of the same width, as `numpy.histogram`. MATLAB picks the bin count from the data.
    NaN and Inf are left out, as MATLAB. Phase 63 took MATLAB's bins (decision 148).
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
31. `str2double` reads a number with a grammar written from MATLAB's documentation, checked against Python's `float()` on the same text. `str2double` of a
    number is an error (MATLAB gives NaN). Since decision 146 it is NaN, and since Phase 68 it reads the other texts MATLAB reads. Accepted by the owner,
    2026-12-28.
32. `sort(..., 'descend')` keeps equal values in their order and puts NaN and `<missing>` first, as MATLAB. Strings
    go by their UTF-16 codes, as MATLAB's char codes.
33. `mod(x, 0)` is `x`, as MATLAB defines it, where `numpy.mod` gives NaN with a warning. Every other value of `mod`
    is `numpy.mod`'s. `gcd` takes whole numbers and `lcm` whole numbers from 1 up, as MATLAB, and both are checked
    against the exact value, since `numpy.gcd` takes 64-bit integers only.
34. `dot(a, b)` is `sum(conj(a) .* b)` by Dot2, as `A * B` (decision 1), not `numpy.dot`, which goes to BLAS.
35. `circshift` with a dim, `meshgrid`, `cross` and `horzcat` follow the calls typed in MATLAB: `circshift(A, k, 3)` changes nothing, `horzcat()` is 0×0,
    and `cross` goes along the first side of length 3. `meshgrid` has two outputs, since values have two dimensions. Accepted by the owner, 2026-12-28.

A later option for decision 1 is a correctly rounded dot product (Dot2, with an exact fallback when the result is
too close to a rounding boundary). Then every value of `A * B` would be the exact value rounded once.
36. `unique` keeps each NaN apart and `mode` leaves NaN out, as MATLAB. Of `0` and `-0`, both keep the one that comes first. `unique([])` is 0×1, a row
    stays a row, and anything else gives a column. Measured in MATLAB. Accepted by the owner, 2026-12-28.
37. `cov` of a single observation is 0, as MATLAB (decision 146), where `numpy.cov` gives NaN. A second value that is the single number 0 or 1 is `w`, so
    `cov(x, 1)` divides by n. Accepted by the owner, 2026-12-28.
38. `corrcoef` takes MATLAB's exact 1 on the diagonal on top of NumPy's steps, where NumPy can leave
    `0.9999999999999998`. Off the diagonal it keeps NumPy's value, clipped to [-1, 1] as both do.
39. `rank` and `pinv` take MATLAB's default tol, `max(size(A)) * eps(norm(A))`, by the rule that defaults come from
    MATLAB. NumPy's `matrix_rank` and `pinv` default to `S.max() * max(M, N) * eps`, up to twice as large.
40. `expm` takes exact 1-norms of A^4, A^6, A^8 and A^10 in place of the paper's estimates, as SciPy does for small
    matrices, and leaves out the paper's checks on `p_m(|A|)`, as SciPy. A diagonal `A` gives `exp` of its diagonal, as
    MATLAB's `expm`. NaN or Inf in `A` is an error (MATLAB gives NaN).
41. `expm` has no NumPy value. Its bound against the exact value is 16 n u max(1, ||A||_1), relative in the 1-norm,
    u = 2^-53: the condition number of e^A is at least ||A||. On the battery the largest error is 2.3 n u max(1,
    ||A||_1). A matrix far from normal can need more: it passes within 16 n u times its exact condition number.
    Chosen without the owner, who asked to go on without questions; it can change.
42. One color map for `imagesc`, `surf`, `mesh` and `colorbar`: the site's purple from dark to light, 256 colors, linear in sRGB between #553396, #b069ff
    and #f1e8ff. One hue that only grows in lightness shows the order of the values, and it fits the dark page. MATLAB's default is `parula`; a known map
    such as viridis would need its data and license. The darkest color has 2:1 contrast with the plot surface, so the hover and the Data table give every
    value too. Accepted by the owner, 2026-12-28.
43. 3-D is drawn with no library, in SVG: faces sorted from the back to the front by their mean depth (the painter's
    order), each in the color of its first corner, as MATLAB's faceted shading; lines and markers go over the faces.
    MATLAB hides what is behind with a depth buffer, so a line behind a face shows in Alisti. The box is drawn as a
    cube. NaN cells of `imagesc` are left empty, so they do not pass for the lowest value. Chosen without the owner.
44. `surf` and `mesh` draw at most 10000 faces (error `cells`), so that the SVG stays quick to draw and to save. `imagesc` draws any matrix, as MATLAB,
    since Phase 70: past 40000 cells the page makes a picture with one pixel for each cell. In a 3-D view it draws one of every few cells. Accepted by the
    owner, 2026-12-28.
45. `unique(A, 'stable', 'last')` puts c in the order of the last places, and `ia` grows, as measured in MATLAB. Of complex values, `unique` takes `0` and
    `-0` in either part as equal, as `==`, so their angles do not part them. Accepted by the owner, 2026-12-28.

46. `randperm(n)` is `numpy.random.permutation(n) + 1` on the generator of `rand`, and `randperm(n, k)` its first k
    values. MATLAB draws `randperm(n, k)` in another way, so the numbers differ from MATLAB's for the same seed, as
    `rand` does. Chosen without the owner.

47. An axes takes 9 lines or 9 bars in a group. Only 3 colors pass the color vision checks (decision 9), so lines 4 to 6 take the same colors, dashed, and
    lines 7 to 9 add circles when they have no marker. A line with its own style keeps it. Bars 4 to 6 are hollow and bars 7 to 9 have stripes. Accepted by
    the owner, 2026-12-28.

48. The levels of `contour` with no count are the ticks of an axis over the range of Z, above its lowest value and up to its highest. `contourf` also has the
    lowest value. `contour(Z, n)` gives n levels evenly spaced, the ends left out. A vector gives those levels, sorted, each once. At most 100 levels. A saddle
    cell is decided by the mean of its four corners. Checked with calls typed in MATLAB in Phase 78.

49. `A^p` of a real `A` and a real p that is not whole is real when no eigenvalue is a negative real number, since the exact power is real then. Alisti
    drops the imaginary part that rounding leaves. The calls typed in MATLAB agree. Accepted by the owner, 2026-12-28.

50. `qr` has LAPACK's signs, so `R` can have negative values on its diagonal, as in MATLAB and `numpy.linalg.qr`. Making the diagonal positive would be
    neater, but code that reads the signs would then change between Alisti and MATLAB. `s^A` is `expm(log(s) * A)`, which also holds for a matrix without
    enough eigenvectors. Accepted by the owner, 2026-12-28.

51. Memory keeps a cell array as NumPy keeps an `object` array: 8 bytes a place, row by row, each the address of its
    value, and every value in a block of its own. A struct is 8 bytes a field, in the order of the fields, as a NumPy
    structured array with an `object` in each field; a struct array has one such row for each struct. A value with no
    bytes (`[]` or a handle) has the address 2^64 - 1, since 0 is a real address here. The Memory tab lists the first
    40 values inside, each under its name, such as `c{2}` or `s.a`. Setting a place writes the whole variable again.

52. `c{:}` alone on a line shows each value as `ans` and keeps the last, as MATLAB. Where one value fits,
    any other count is the error `list`.

53. `[c, 5]` with a cell array puts the other value in a place of its own and leaves `[]` out, as MATLAB. A field name that is a keyword, such as `s.end`,
    is an error, since the code `save` writes must run. Accepted by the owner, 2026-12-28.

54. The third output of `mode` holds what MATLAB prints: a 0×1 column for `[]`, a 1×0 row for each column of a 0×n matrix, and the `NaN` values for a lane
    that has nothing else. Accepted by the owner, 2026-12-28.

55. The functions of Phase 30 follow MATLAB's documentation and the calls typed there, and Python's `str` and `re` check them. `isequal` compares any two
    values: two handles made apart are not equal, nor are a string and a number. `"a"` and `{'a'}` are equal. Accepted by the owner, 2026-12-28.

56. `int2str` rounds as `round`, with a tie away from 0, so `int2str(2.5)` is `'3'`, as MATLAB (decision 146). Accepted by the owner, 2026-12-28.

57. `replace` with several old texts takes the first of the list that matches at each place. `strcat` keeps the white space at the end of a row of char
    when a string or a cell array is in the call. Measured in MATLAB. Accepted by the owner, 2026-12-28.

58. A fuzzy system is a struct, so `class(fis)` is `struct` where MATLAB gives `mamfis`. It shows its fields as any struct.
    A system with `DefuzzificationMethod` `wtaver` or `wtsum` is a Sugeno system.

59. Parameters of a membership function that make no sense are an error: out of order, a width of 0, or not finite. So are `&`
    and `|` in one rule, which has one connection only. Chosen without the owner.

60. When no rule holds, `evalfis` gives the middle of the output range, as MATLAB. MATLAB also warns, and Alisti has no warnings, so it says nothing.
    `defuzz` of a set that is 0 everywhere is an error. Accepted by the owner, 2026-12-28.

61. The documentation read does not say how `linear` orders its numbers: Alisti takes one for each input, then the constant. Also
    chosen without it: `bisector` gives the first point where the area reaches half, and a new input of a Sugeno system
    adds a 0 to each `linear`. To check against MATLAB.

62. `gamma` of 0, of `-0`, of a negative whole number and of `-Inf` is `Inf`, and `beta(0, 0)` is `NaN`, as MATLAB. Below -171 MATLAB also gives `Inf`
    between the whole numbers, where the value is nearly 0. Alisti keeps the right value there (decision 161). Accepted by the owner, 2026-12-28.

63. `factor(0)` is 0 and `factor(1)` is 1. `primes` of a number below 2 is empty. `isprime` and `factor` of a negative number are errors, and so is
    `nchoosek(n, k)` with k above n. `nchoosek(v, k)` with k above the length gives a 0×k matrix. `perms([])` is 1×0. Measured in MATLAB. Accepted by the
    owner, 2026-12-28.

64. `integral` stops with an error when it cannot meet its tolerance or `f` gives NaN or Inf, since Alisti has no warnings.
    With the ends swapped it gives the negative of the integral. An option that Alisti does not have is an error in `odeset`
    and `optimset`. The order of the fields of `optimset` is the one of the documentation page. Chosen without the owner.

65. In `fminsearch` a point outside is taken when it is lower than the reflected one, as MATLAB's documentation says. The
    paper of Lagarias also takes an equal one. Chosen without the owner.

66. `area`, `colormap`, `cool`, `errorbar`, `gray`, `hot`, `jet`, `polarplot` and `shading` may name a variable or a function of a script, which then hides
    the function, as in MATLAB. Six examples used such names, and so may scripts that people saved. The names of earlier phases stay reserved. Accepted by
    the owner, 2026-12-28.

67. `polarplot(rho)` spreads the values from 0 to 2 pi with both ends included, as measured in MATLAB. A polar plot and an x-y plot do not share an axes:
    with `hold on` the second one is left out, with a message, where MATLAB stops with an error. Accepted by the owner, 2026-12-28.

68. A gap (NaN) in one column of `area` is a gap in every column stacked on it. A plot that opens a new tab keeps the color map of the tab before, since
    MATLAB would draw on the same figure. Accepted by the owner, 2026-12-28.

69. `switch` follows the calls typed in MATLAB. Text is compared as `strcmp`, numbers as `==`, and a letter counts as its code, so `switch 'a'` takes `case
    97`. A `case` with a matrix never matches. A string against a number is an error, and so is a matrix or a cell array after `switch`. Accepted by the
    owner, 2026-12-28.

70. `[a, b] = f(x)` fills its outputs from left to right, as MATLAB, so `[k, x(k)] = f(a)` reads the new `k`. An error in one output leaves the ones before
    it filled. MATLAB reads the old `k` in `[k, c{k}] = f(a)`, so Alisti stops at a brace or a field whose index reads an output of the same line. Accepted
    by the owner, 2026-12-28.

71. A `,` may end a line inside brackets, and the next line is still a new row. A line of comments after `...` ends the statement outside brackets and is
    skipped inside them. Measured in MATLAB. Accepted by the owner, 2026-12-28.

72. `histcounts(x)` and `histcounts(x, n)` have the edges of `numpy.histogram`, as `histogram` does (decision 10). MATLAB rounds the
    edges, so its counts can differ. With `edges` the counts are the same. Chosen without the owner. Phase 63 took MATLAB's edges (decision 148).

73. On a tie of 0 and -0 `cummax` and `cummin` keep the first one, as `max`. `numpy.fmax.accumulate` keeps either, by the length of
    the lane. Chosen without the owner.

74. `sort` of a cell array of text takes no direction and no dim, as MATLAB, and sorts each column of a matrix. `string` of a cell array takes text and
    single values, and refuses a matrix or a struct inside. Accepted by the owner, 2026-12-28.

75. The middle parts of `conv(u, v, 'same')` and `'valid'` are a column when `u` is a column, and a row otherwise. `interp1` with `'nearest'` takes the
    point after when `xq` is halfway. Measured in MATLAB. Accepted by the owner, 2026-12-28.

76. `integral` with `'ArrayValued'` stops when its worst value is within the tolerance, with the same nodes as the plain form. On the calls typed in MATLAB
    the values agree, up to the last digits. Accepted by the owner, 2026-12-28.

77. `fzero` gives the flags 1, -3, -4, -5 and -6 of MATLAB. -4 means that the search met a complex value, as `sqrt(x) - 2` from 1. -5 means that `|f|` at
    the end is larger than at both ends of the range where the sign changed. Measured in MATLAB. Accepted by the owner, 2026-12-28.

78. `cov` of complex values is `conj(x_i) .* x_j` over n - 1, as MATLAB. `numpy.cov` gives the conjugate of it. With `'partialrows'` and `'pairwise'` each
    value of the diagonal uses every row of its own column. Accepted by the owner, 2026-12-28.

79. A stack that ends before 100 levels gives the error `stack`, on the line where it ended. Chosen without the owner.

80. `cmap = colormap` gives the map of the current plot. After `figure` or `close` inside a script it gives the default map,
    also when `close` leaves an older plot with a map of its own. Chosen without the owner.

81. A limit of `-Inf` or `Inf` leaves that end to the data. The lines of `xline` and `yline` count for the limits, so each one shows. Measured in MATLAB.
    Accepted by the owner, 2026-12-28.

82. A line of `'LineWidth'` 0.5 is 2 pixels wide, the usual line of the site, and each point more adds 4/3 of a pixel. Chosen
    without the owner.

83. `legend` takes MATLAB's places and keeps the names above the plot, where they hide no data. In `sprintf`, `%2$s` takes the second value after the
    format, and the text ends at the first place whose value is missing or has many numbers. Measured in MATLAB. Accepted by the owner, 2026-12-28.

84. No lighting. The color of a surface says its height, and a light would change it. Chosen without the owner.

85. `setxor`, `iscolumn`, `isscalar`, `ismatrix` and `realmin` came with the functions of the plan, since they share their code.
    A script may use the names of all 22 for its own variables, as in decision 66. Chosen without the owner.

86. The sets mix numbers and letters, and the class of the result is the one MATLAB gives: `union([1 2], 'a')` is `char` and `setdiff([97 98], 'a')` is
    `double`. An empty `[]` does not count for the shape of the result. Accepted by the owner, 2026-12-28.

87. `eps(realmax)` is 2^971, the distance to the number before it, as in MATLAB. `numpy.spacing` gives Inf there. Accepted by the owner, 2026-12-28.

88. `MException`, `throw`, `rethrow`, `assert`, `narginchk` and `str2func` came with the functions of the plan, since they share their
    code. A script may use the names of all 14 for its own variables, as in decision 66. Chosen without the owner.

89. An error of Alisti has the identifier `Alisti:` and its code, and the text that the page shows. MATLAB's own identifiers were not
    copied, so a script that compares them finds no match in Alisti. Chosen without the owner.

90. `err` has `identifier` and `message` only. `stack` is an error, since its values would differ from MATLAB's. Chosen without the
    owner.

91. `tic` with an output gives a `uint64`, as MATLAB. The time comes from `performance.now`. Accepted by the owner, 2026-12-28.

92. The quantiles are MATLAB's: the sorted values stand at (k - 0.5) / n. NumPy has them as `method='hazen'`, while its default is another rule. Accepted
    by the owner, 2026-12-28.

93. The tests of the distributions compare with the exact value, since NumPy has none of them. A script that uses one is compared
    with a limit of 256 ULP in every line, and `test_stats.py` has the tight limits. Chosen without the owner.

94. `quantile(x, n)` gives n values at equal steps, and `norminv` with sigma 0 is `NaN`, as measured in MATLAB. A form that neither the documentation nor a
    call typed in MATLAB confirms is an error and not a guess. Accepted by the owner, 2026-12-28.

95. `gradient` with uneven distances follows MATLAB: the rise between the two neighbours over the distance between them. `numpy.gradient` weighs the two
    sides by their gaps. The rule came from calls typed in MATLAB (decision 148). Accepted by the owner, 2026-12-28.

96. `residue` reads poles closer than 0.001 as one, the limit in MATLAB's documentation of `mpoles`, and gives their mean. Accepted by the owner,
    2026-12-28.

97. `freqz` with no output gives the values, while MATLAB draws. Drawing from a function comes with the control phase. Chosen without the
    owner.

98. `ifftshift` came too, since `fftshift` cannot undo itself for an odd size. Chosen without the owner.

99. A system is a struct with a fixed list of fields and the class `tf` or `ss`, with one input and one output. Its fields cannot change, and
    systems do not go in an array. Both work in MATLAB, so an error here is safe. Chosen without the owner.

100. `series`, `parallel`, `pole`, `zero`, `dcgain` and `evalfr` came too, since a loop cannot be read without them. Chosen without the owner.

101. `bode` and `nyquist` with outputs are errors: MATLAB gives 3-D arrays, which Alisti does not have. `c2d` has `'zoh'` and `'tustin'`, and
    other methods are errors. Chosen without the owner.

102. Where MATLAB chooses by rules its documentation does not give (the times of `step`, the gains of `rlocus`, the hold of `lsim`, a gain of 1 at
    frequency 0 in `margin`), Alisti has its own rule and the README says so. Chosen without the owner. Phase 63 found MATLAB's rule for `lsim`.

103. `bode`, `margin` and `freqz` open a tab of their own, and the next plot does not draw over them. Chosen without the owner.

104. `linprog` uses the simplex method with bounds and `quadprog` an active set method, both dense, with at most 200 rows of constraints. MATLAB's
    defaults are other methods, so the answer can differ when there is more than one. Chosen without the owner.

105. `fsolve` and `lsqcurvefit` share one Levenberg-Marquardt. `fsolve` says it found a root only when every value of the function is within `TolFun`, or
    as near 0 as rounding allows. Chosen without the owner.

106. `ode15s` gives `[t, y]` for real values. `sol = ode15s(...)`, complex values and the options `Jacobian`, `Mass` and `Events` are errors. Its default
    `Refine` is 1. Chosen without the owner.

107. The multipliers (`lambda`) of `linprog`, `quadprog` and `lsqcurvefit` are not given yet, so asking for them is an error. Chosen without the owner.

108. Regular expressions are translated to the browser's. Where MATLAB's documentation does not say what an expression gives, and engines differ, Alisti gives
    an error. Chosen without the owner.

109. `regexp` with no match gives 0×0 arrays, and with `'once'` it gives `''` or `<missing>`. `extractBefore` and `extractAfter` do the same when the text
     is not there. Measured in MATLAB. Accepted by the owner, 2026-12-28.

110. `sscanf` follows 152 calls typed in MATLAB. `%d` on `2.5` reads the 2 and stops. A whole number stops at the ends of 32 bits, and `%ld` gives an
     `int64`. A size cuts the values read and shapes text too. Accepted by the owner, 2026-12-28.

111. Text counts as its codes in the functions where MATLAB takes it, and is an error where MATLAB refuses it. The calls are in `tests/matlab_values.json`
     and `tests/matlab_refused.json`. Accepted by the owner, 2026-12-28.

112. A color as `[r g b]` or `'#rrggbb'` is drawn as given. Letters and names such as `'r'` and `'red'` still pick from the colors of the page, which are checked for
    color vision deficiency. Chosen without the owner.

113. `boxplot` uses the quartiles of `quantile` and whiskers of 1.5 times the box. The order of the groups follows MATLAB's grouping functions; the page of `boxplot` was not
    found to say it. Chosen without the owner.

114. `fplot` picks its own points, so they differ from MATLAB's. It gives one line, with gaps at the jumps. Chosen without the owner.

115. `pie` colors its slices from the color map, and a slice below 1% shows `< 1%`, as measured in MATLAB. Accepted by the owner, 2026-12-28.

116. `bar` takes 9 columns since Phase 70, also when stacked. The page has 3 colors, so the bars after the third are hollow and then have stripes (decision
     47). `yyaxis` is only for lines and upright bars. Accepted by the owner, 2026-12-28.

117. A value has its class for good, and a 1×1 single or integer is not turned into a double. Functions that do not know the classes yet give an error that
     asks for `double(x)`, instead of a double that MATLAB would not give. Accepted by the owner, 2026-12-28.

118. Integers are rounded with halves away from 0 and stop at the ends, as MATLAB's documentation says, though `round(2.5)` was 2 as in NumPy until
     decision 146. NumPy has no such integers, so the reference uses Python's whole numbers and fractions. Accepted by the owner, 2026-12-28.

119. `int64` and `uint64` with one double: the exact result is rounded once. MATLAB says it uses 80 bits. Accepted by the owner, 2026-12-28.

120. A single with a double: the double becomes a single first. A comparison uses the exact values, so `single(0.1) == 0.1` is false, as measured in
     MATLAB. Accepted by the owner, 2026-12-28.

121. A value put in an array takes the class of the array, as MATLAB: `x = 1:3; x(2) = int8(7)` stays `double`. `rem(a, 0)` of integers is 0, and a signed
     `bitshift` drops the bits past the class. Measured in MATLAB. A complex value in an array of singles or integers is still an error. Accepted by the
     owner, 2026-12-28.

122. `sum` and `mean` of single follow the order of `numpy.sum` on float32. Chosen without the owner.

123. Doubles that are written in the code past 2^53 keep a double's digits, also inside `int64(...)`, as in MATLAB before the number is converted. `save`
     writes a large `int64` as a sum of two parts, so it comes back exact. Accepted by the owner, 2026-12-28.

124. The card on the home page names the areas only. The owner found it too long, and it grew with every phase. Owner's decision, 2026-12-25.

125. The layout and the profiles stay in `localStorage`, not in a cookie: a cookie holds 4 KB and goes to the server with every request. Owner's decision, 2026-12-25.

126. Variables and plots do not come back by themselves when the page opens. The user loads a saved profile or a session file. Owner's decision, 2026-12-25.

127. The layout is data with sizes in whole numbers, so two implementations give the same result bit for bit. NumPy has nothing like a layout, so the reference
    is a second implementation in Python (`layout_ref.py`). Chosen without the owner.

128. Every group shows its tabs, also a group with the command line alone: the tab is what the user will drag in Phase 52. Chosen without the owner.

129. A run from the Editor or from the Doc tab brings the command line to the front, unless it shares its group with the panel the run came from. A command line
    that the user hid stays hidden, until a run ends in an error, which brings it back. Chosen without the owner.

130. Focus mode is not kept: the page always opens with the line of the title. Chosen without the owner. The header of the site left the page later (decision 159).

131. Plots only hides the other four panels. With no plot open, the group says that plots open there. A layout has up to 9 groups. Chosen without the owner.

132. A tab is dragged with a mouse or a pen, on a wide screen. A touch scrolls the tabs, so touch and the keyboard use the menu of the group. Chosen without the
    owner.

133. Shared plots take the room the plots had: the group of the first plot and the groups beside it that hold only plots. When the first plot shares its group with
    other tabs, the plots go below them, with two thirds of the room. A grid has rows of the same length, as close to a square as it can. Chosen without the owner.

134. A plot in a small group goes down to 96 px of height, where 200 was the least, and the buttons that save a plot are smaller. Chosen without the owner.

135. A profile is opened from the Profiles window, by its name, as the owner asked. It is a window and not a command, since MATLAB's `profile` is its profiler.

136. The variables of a session come back through the interpreter: `clear`, then the code of `save`. A file never puts a value in the memory by itself. So the
    addresses are new, the sign bit of a NaN is not kept, and a function handle comes back as its text, without the values it had kept, as with `save`. Chosen
    without the owner.

137. A session that is opened replaces only the parts it has. Alisti asks first when variables, plots or files of the Editor with text would go. Chosen without the
    owner.

138. Limits: 20 profiles, names of up to 40 characters, a session of up to 5 MB, 40 plots, 12 files of 1 MB. A session that `check` would not take is not saved,
    so what is saved opens again. Chosen without the owner.

139. In a session, a text of a plot outside its titles, labels and legends must be a word: letters, digits and the signs of a color, a line or a marker. Titles,
    labels and legends may be any text, since the page shows them as text. Chosen without the owner.

140. The card on the home page stays as it was. Its numbers did not change, and a sentence on the screen and the profiles would make it long again. Chosen without
    the owner.

141. The demo is the real page, typed and clicked by a script, and not a drawing of it. Chromium is driven by its DevTools protocol over a pipe, so the tool needs no
    library. A dot stands for the mouse, since a headless browser shows none. Chosen without the owner.

142. Each frame is a PNG of the page with the time it stays, so the GIF does not depend on how fast the machine is. The GIF has a palette of its own and writes only
    the part of a frame that changed, which kept 34 seconds at 1200×675 near 0.65 MB. The 81 seconds of decision 160 take 1.6 MB. Chosen without the owner.

143. Only the 1200×675 GIFs go in the repository. The square GIF and the MP4 files are for posts elsewhere. Guides give 5 MB as the most for a GIF in a LinkedIn
    post, more than twice what these weigh. Chosen without the owner.

144. The owner saw the first demo and asked for the Memory tab, the Editor and the examples in it, then chose the example `ai/fuzzy/braking` and asked for a
    second one with 3-D plots. That one is `geometry/solids`, four surfaces in the colors of the site, chosen without the owner. The surface typed on the
    command line left the demo, since three plots do not fit side by side. The list of a select is drawn by the system, outside the page, so no frame can
    show it: the demo shows the dot on the select and then the choice. The plots go side by side in the wide frame and stacked in the square one, where they
    get the whole width.

145. `subplot` with another grid used to open a new plot even when nothing was drawn on the current one, so `figure` followed by a script that starts with
     `subplot(2, 2, 1)` left an empty plot behind. Now a plot with nothing drawn takes the grid asked, as in MATLAB. A plot with something drawn is still
     kept, and the new grid goes to a new plot. `bode` and the other plots of several parts follow the same rule. Found while recording the demo. Accepted
     by the owner, 2026-12-28.

146. Where MATLAB and NumPy differ only by convention, Alisti follows MATLAB: the tie of `round`, the variance of one value, what `NaN` and `Inf` give, the size of
    an empty result. NumPy checks the numeric values. Owner's decision, 2026-12-25, and applied to every convention on 2026-12-26.

147. A form that MATLAB refuses is an error in Alisti, so code that runs here runs there. `**`, the signs × ÷ −, a name that starts with `_`, `sin(true)` and
    `sin('a')` stopped working for this reason. Owner's decision, 2026-12-25 and 2026-12-26.

148. A rule that MATLAB does not document is found by typing calls in MATLAB and fitting a rule to what it prints. Its source is never read. The calls and the
    answers stay in the repository, and a test compares Alisti with each one. Owner's decision, 2026-12-26.

149. `A \ b` with dependent columns gives a basic answer, as MATLAB, and shows a note with the rank. NumPy's `lstsq` gives the shortest answer. Owner's decision,
    2026-12-26.

150. The order of `eig`, the points of `fplot` and the numbers of `randn` and `randperm` stay Alisti's own. MATLAB picks its own algorithm there, and the README says
    so. Owner's decision, 2026-12-26.

151. Errors keep the identifiers of Alisti. A script that tests `err.identifier` of an error of MATLAB takes another branch here. Owner's decision, 2026-12-26.

152. The fuzzy functions are checked against NumPy only, until a MATLAB with the Fuzzy Logic Toolbox is at hand. Owner's decision, 2026-12-26.

153. `hold` belongs to its axes. `pause` and `drawnow` are taken and do nothing. Owner's decision, 2026-12-25.

154. A session takes only statements `name = value` as variables, so a file from someone else cannot draw or print when it opens. A Share link holds up to 8,000
    characters. Owner's decision, 2026-12-26.

155. The Doc tab is the full list of functions, and shows results as the code that gives them back. `help` stays short. Owner's decision, 2026-12-26.

156. On a narrow plot a grid of subplots becomes one column, and the sections of the Doc become a list to choose from. Owner's decision, 2026-12-26.

157. Each limit of the tests comes from what was measured, and every battery runs with three seeds. Owner's decision, 2026-12-26.

158. Most functions of `single` and integers work in double and round the result once. The last digit of a single can differ from MATLAB's in five functions, which
    the README names. Chosen without the owner.

159. The page of Alisti has no header and no footer of the site. The link to the apps and the link to the other language are on the line of the title. Owner's
    decision, 2026-12-27.

160. The demo shows more uses of the program, in 81 seconds then and 99 since Phase 81. Each GIF has about 2 MB. The owner asked for more content on 2026-12-28. What it shows was chosen
    without the owner.

161. A power of a matrix that does not exist, such as `[0 1; 0 0] ^ 0.5`, is `NaN` in every place. Where MATLAB gives a wrong value, as in `2 ^ [1 1; 0
     1]`, Alisti keeps the right one. Accepted by the owner, 2026-12-28.

162. `missing` alone has a class of its own, and the functions of text and of sets refuse it, as MATLAB. `string(missing)` is a string, and they take it.
     Accepted by the owner, 2026-12-28.

163. `isletter`, `isstrprop` and `isspace` go by the Unicode tables of the browser. A table of Alisti's own would be large, and would get old. Chosen without the
    owner.

164. Values have two dimensions only. Arrays of three dimensions and the other modes of `format` are not planned. Owner's decision, 2026-12-26.

165. Each example that draws calls `figure` in its script, so it runs the same way from the Editor and from the command line, and does not draw over another
     plot. The demo types `figure` only before code typed by hand. Owner's decision, 2026-12-28.
166. The Colors menu has whole palettes and no free choice of each color. Each palette passes the checks of contrast and of color vision, which a color picked
     by hand could fail. A palette belongs to the browser. A profile and a session file do not keep it, so opening the session of someone else does not
     change the colors of the page. `h.Color` says the color on the screen, so its value goes with the palette. The owner asked for the menu and for more palettes on 2026-12-29.
     The palettes and the rest were chosen without the owner.
167. The calculator starts in radians, as `sin` on the command line. It shows 12 digits, so `0.1 + 0.2` is 0.3 on the display. The copy button and Memory get
     the whole number. The stack has no fixed height of four, so no number falls off the end. `%` keeps y, so 200 ENTER 10 % + gives 220. A root of a negative
     number that is not real is an error, as `nthroot`. STO runs `A = value` on the command line, so the line is there to read. Chosen without the owner.
168. A result counts for the files of `src/` that its battery needs, and a test is skipped when every file it read is the same. What each battery needs is found
     from the modules its code names, so nobody keeps a list by hand. A change in `engine.js` still runs the 32 batteries that use it. Owner's decision, 2026-12-29.
     How it is done was chosen without the owner.
