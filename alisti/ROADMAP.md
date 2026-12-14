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

## Phase 18: examples of numerical methods (planned)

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
- `test_program.py` runs each script against NumPy, as the 18 examples now. Loops stay short, so the `program`
  battery stays under its memory cap.

## Phase 19: functions for the examples (planned)

What the examples of Phases 20 to 22 need, and Alisti lacks.

- Plots: `axis equal` and `axis square`, `fill` (a polygon), `quiver` (arrows), `semilogx`, `stairs` and `stem`.
  More than 3 series in an axes: the 3 checked colors again, dashed from the 4th, with markers from the 7th, up to 9
  (a new decision on top of decision 9).
- Bits and bases: `bitand`, `bitor`, `bitxor`, `bitshift`, `dec2bin`, `bin2dec`, `dec2hex` and `hex2dec`, on whole
  numbers from 0 to 2^53 - 1, checked against NumPy's `uint64` operators and `numpy.binary_repr`.
- `randperm` (`numpy.random.permutation` on the same generator) and `conv2` (checked against the exact sum, as `conv`).
- The Editor's example menu, with about 90 scripts in 14 areas, stays quick to scan (checked with `preview`).

## Phase 20: examples of computer engineering (planned)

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

## Phase 21: examples of physics (planned)

- `examples/mechanics` (new; `spring.alt` and `pendulum.alt` move here): `projectile.alt` (with and without air drag,
  the range against the angle), `incline.alt` (a block on a slope with friction), `collisions.alt` (elastic and
  inelastic, momentum and energy before and after), `freefall.alt` (kinetic, potential and total energy),
  `rolling.alt` (a ring, a cylinder and a ball down a slope), `orbit.alt` (a planet by `ode45`, its energy and
  Kepler's third law on `loglog`), `coupled.alt` (two masses and three springs, normal modes by `eig`).
- `examples/electromagnetism` (new): `dipole.alt` (the potential of two charges by `imagesc` and `surf`, the field by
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

## Phase 22: examples of geometry and counting (planned)

- `examples/geometry` (new): `polygons.alt` (Archimedes' polygons around a circle, the area against pi),
  `conics.alt` (ellipse, parabola and hyperbola with their foci), `triangle.alt` (centroid, incenter, circumcenter,
  orthocenter and the Euler line), `transforms.alt` (rotation, scale and shear of a shape, the area times `det`),
  `solids.alt` (sphere, cylinder, cone and torus by `surf`, their volume by `trapz` against the formula),
  `platonic.alt` (the five Platonic solids by `plot3`, V - E + F = 2), `revolution.alt` (a solid of revolution and
  its volume by disks).
- `examples/combinatorics` (new): `counting.alt` (permutations, arrangements and combinations), `pascal.alt`
  (Pascal's triangle, and mod 2 as `imagesc`), `birthday.alt` (the exact chance against a simulation),
  `derangements.alt` (D(n) / n! against 1/e, the recursion and random permutations), `catalan.alt` (Catalan numbers
  and lattice paths). They use `prod` until Phase 26 adds `nchoosek` and `factorial`, then switch to them.

## Phase 23: matrix power and factorizations (planned)

- `A^n` for a whole n: repeated squaring, each product by Dot2, as `A * B`. `A^-n` is `inv(A)^n`. `A^p` for p not
  whole and `s^A` go through `[V, D] = eig(A)` and `expm(log(s) * A)`. The error `^` on matrices goes away.
  Checked against the exact value (mpmath), since `numpy.linalg.matrix_power` goes to BLAS.
- `[L, U, P] = lu(A)` and `[L, U] = lu(A)`, from the LU with partial pivoting that `A \ b` already runs.
- `[Q, R] = qr(A)`, `qr(A, 0)` and `qr(A, 'econ')`, real and complex, from the Householder QR of `A \ b`.
- `R = chol(A)` and `[R, p] = chol(A)`. A matrix that is not positive definite gives the error `posdef`, as MATLAB.
- `cond(A)` and `cond(A, p)`, `null(A)` and `orth(A)`, from `svd`.
- Files: `src/linalg.js`, `tests/linalg.test.js`, `tests/linalg_ref.py` (the same steps, bit for bit) and
  `tests/test_linalg.py`, which checks `L * U` against `P * A` and `Q' * Q` against `I` with an ULP bound, as Phase 15.

## Phase 24: cell arrays and structs (planned)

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

## Phase 25: text functions (planned)

- `upper`, `lower`, `strtrim`, `strcat`, `strrep`, `strsplit`, `strjoin`, `strcmp`, `strcmpi`, `strncmp`,
  `strfind`, `contains`, `startsWith`, `endsWith`, `replace`, `int2str` and `mat2str`.
- Types: `ischar`, `isstring`, `isnumeric`, `iscellstr`, `isequal` and `class`.
- Checked against Python's `str` methods and `numpy.strings`, by UTF-16 code unit (decision 8). The text of
  `mat2str` must give its value back, bit for bit, through the parser of `oracle.py`.
- Files: `src/text.js`, `tests/text.test.js`, `tests/test_text.py`.

## Phase 26: special functions and whole numbers (planned)

- `gamma`, `gammaln`, `factorial`, `beta`, `erf`, `erfc`, `erfinv`, `nchoosek(n, k)` (the count, and the
  combinations of a vector), `primes`, `isprime`, `factor` and `perms`.
- NumPy has no `gamma` or `erf`. Alisti follows a published algorithm (glibc or fdlibm) and is checked against the
  exact value (mpmath, then MPFR) within the ULPs set in `test_functions.py`. Code taken step by step from glibc goes
  in an LGPL file, as `complex.js`, and in `REFERENCES.md`.
- `primes`, `isprime`, `factor`, `nchoosek` and `perms` are exact, checked against Python (`math.comb` and a sieve in
  `exact.py`).

## Phase 27: integrals, minimums and ODEs (planned)

- `integral(f, a, b)`: adaptive Gauss-Kronrod 7-15 with MATLAB's `AbsTol` and `RelTol`, and infinite limits by a
  change of variable.
- `fminbnd` (Brent's method), `fminsearch` (Nelder-Mead as Lagarias et al., 1998), `ode23` (Bogacki-Shampine) and
  `odeset` for `RelTol` and `AbsTol`, which needs the structs of Phase 24.
- Checked bit for bit against the same steps in `tests/numeric_ref.py`, and against the exact answer with a
  tolerance, as `fzero` and `ode45`.
- New examples: `math/integral.alt` and `statistics/fit_fminsearch.alt`. `numerical/integration.alt` and
  `numerical/ode_methods.alt` add `integral` and `ode23` at their end.

## Phase 28: plots (planned)

- `contour(Z)`, `contour(X, Y, Z, n)` and `contourf`, by marching squares, with MATLAB's levels.
- `colormap` with maps given by a formula (`gray`, `hot`, `jet`, `cool`). The purple map of decision 42 stays the
  default. `parula` stays out, since its data has a license. `shading flat` and `shading interp`.
- `errorbar`, `area` and `polarplot` (`fill`, `stairs` and `stem` come in Phase 19). `dipole.alt` and
  `pascal.alt` add `contour`.
- Tests: the levels and segments of `contour` against the same steps in NumPy, in the `figure` battery. The page is
  checked live for each kind and each export.

## Phase 29: the rest (planned)

- Complex `cov` and `corrcoef`, the `'Rows'` option of `corrcoef`, `cummax`, `cummin`, `histcounts`, `interp2`, and
  `interp1` with `'spline'` and `'pchip'`.
- A recursion limit near MATLAB's 500, measured against the stack of the Worker.
- The `sprintf` and `plot` details left in Phases 3 and 4.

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
39. `rank` and `pinv` take MATLAB's default tol, `max(size(A)) * eps(norm(A))`, by the rule that defaults come from
    MATLAB. NumPy's `matrix_rank` and `pinv` default to `S.max() * max(M, N) * eps`, up to twice as large.
40. `expm` takes exact 1-norms of A^4, A^6, A^8 and A^10 in place of the paper's estimates, as SciPy does for small
    matrices, and leaves out the paper's checks on `p_m(|A|)`, as SciPy. A diagonal `A` gives `exp` of its diagonal, as
    MATLAB's `expm`. NaN or Inf in `A` is an error (MATLAB gives NaN).
41. `expm` has no NumPy value. Its bound against the exact value is 16 n u max(1, ||A||_1), relative in the 1-norm,
    u = 2^-53: the condition number of e^A is at least ||A||. On the battery the largest error is 2.3 n u max(1,
    ||A||_1). A matrix far from normal can need more: it passes within 16 n u times its exact condition number.
    Chosen without the owner, who asked to go on without questions; it can change.
42. One color map for `imagesc`, `surf`, `mesh` and `colorbar`: the site's purple from dark to light, 256 colors,
    linear in sRGB between #553396, #b069ff and #f1e8ff. One hue that only grows in lightness shows the order of the
    values, and it fits the dark page. MATLAB's default is `parula`; a known map such as viridis would need its data
    and license. The darkest color has 2:1 contrast with the plot surface, so the hover and the Data table give
    every value too. Chosen without the owner; it can change.
43. 3-D is drawn with no library, in SVG: faces sorted from the back to the front by their mean depth (the painter's
    order), each in the color of its first corner, as MATLAB's faceted shading; lines and markers go over the faces.
    MATLAB hides what is behind with a depth buffer, so a line behind a face shows in Alisti. The box is drawn as a
    cube. NaN cells of `imagesc` are left empty, so they do not pass for the lowest value. Chosen without the owner.
44. `imagesc` draws at most 40000 cells and `surf` and `mesh` at most 10000 faces (error `cells`), so that the SVG
    stays quick to draw and to save. MATLAB has no such limit. Chosen without the owner; it can change.
45. `unique(A, 'stable', 'last')` puts c in the order each value first comes, and ia at the last place of each value.
    MATLAB allows the pair since R2025a, and its docs say only that c keeps the order of A. Of complex values,
    `unique` takes `0` and `-0` in either part as equal, as `==`, so their angles do not part them. Chosen without
    the owner; to check against MATLAB.
