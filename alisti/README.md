# Alisti

![Alisti in use: a matrix, its eigenvalues and a linear system on the command line, the variables in the Memory tab, an error with its reason, a plot, an example run from the Doc tab, a script typed in the Editor, five example scripts (a fuzzy system that brakes a car, four solids in 3-D, PID control, k-means and a terrain), the six plots in a grid, the area of a circle on the calculator and a profile saved](../assets/img/alisti-demo-en.gif)

Math, science and engineering lab that runs in the browser. The page is `/alisti/` (`index.html` here and
`pt/alisti/index.html`). It has a command line with arithmetic, matrices, complex numbers, text, cell arrays, structs, logic, loops, numerical methods, fuzzy logic, special functions, prime numbers, variables, errors, 501 functions and 12 commands. The command line, Memory, Editor, Doc and each plot are panels: tabs in groups, with a split to drag between two groups. Memory shows each variable as bytes at its address. Each plot opens a new tab, Plot 1, Plot 2
and so on, unless `hold on` or `subplot` puts it in the current one. Plots can be lines, steps, stems, bars, filled polygons, stacked areas, error bars, box plots, pies, arrows, contours, polar plots, 3-D points, lines and
surfaces, and matrices as colored cells. An axes takes up to 9 lines or groups of bars. A plot tab saves its figure as SVG or PDF, which keep it as lines and text, or as PNG or JPG. Doc lists the syntax and every function, with its call forms and examples that run with one click. Editor holds a script: Run (or Ctrl+Enter) reads the whole file, then
runs it and stops at the first error. Lines and scripts run in a Web Worker, so the page stays free. Stop, next to the command line and next to Run in the Editor (or Ctrl+C
in either one), ends a run that takes too long, and the variables keep the values of the last update, at most
100 ms old, or up to 2 s old when they are large. The Editor
opens and saves `.alt` files, which are plain text, and loads the 211 example scripts in `examples/`, one folder per area (math, geometry, combinatorics, numerical methods, computer engineering, machine learning, neural networks, language models, search and games, fuzzy logic, FPGA design,
signals, circuits, mechanics, electromagnetism, waves, quantum physics, materials, statistics, optimization, control), from a sine wave to PID control with anti-windup, an RC filter on log axes,
a resistor network, the heat of a plate in 3-D, Gaussian elimination, Runge-Kutta, the simplex method, a Hamming code, CRC-8, RSA, a cache simulation, the orbit of a planet, the field of two charges, a plucked string, the levels of a finite well, a measured X-ray pattern, the Platonic solids, the birthday problem, k-means, a decision tree, a network that learns XOR, the attention of a language model, Q-learning, a CORDIC and a UART receiver. It holds up to 12
files in tabs (when it is full, a new one takes the place of the oldest example with no changes), colors keywords, text and comments, and marks a file with changes not saved. Share copies a link with
the script in its address, after `#code=`, so no server keeps it; the link opens the script in a new tab. A link holds up to 8,000 characters, and the page reads it once and takes it out of the address. What the Editor has to say shows next to its buttons. The
command line keeps its last 200 lines in the browser (arrow up brings them back), and Tab completes the name of a
variable, a function or a command. `who` and `whos` list the variables. `save` writes them to a `.alt` script that
gives each value back, bit for bit, and runs in MATLAB too; `load` opens such a file and runs it. The Screen menu shows and hides each
panel, has four ready arrangements (the usual one, Editor and plots, plots only, three columns) and swaps the two
sides. A tab dragged to another group joins it, and a tab dropped on an edge of a group, or of the whole layout, opens
a new group there. The ⋮ of each group, or a right click on a tab, lists the same moves for the keyboard and for
touch. The menu also shares the open plots among groups of their own: side by side, stacked or in a grid. The Colors menu changes the colors of the page and of the plots: Original has those of the site, Ocean, Forest, Amber, Graphite and High contrast are dark, and Lilac and Paper are light. Calculator opens a scientific RPN calculator on the whole screen, with large keys for a phone. ENTER sends the number up to the stack and leaves an empty line for the next one. It has a stack of up to 100 numbers, radians and degrees, complex numbers, undo, and three ways to show a number: 12 digits, engineering or all digits. STO and RCL save and bring numbers of Memory. The stack stays in the browser, and `/alisti/#calculator` opens the calculator at once. Profiles saves the layout, the variables, the plots and the Editor files under a name, in this browser, and opens them again. It also writes them to `alisti-session.json` and reads them from it. The page has no header and no footer of the site. The link to the apps and the link to the other language are on the line of the title. Focus hides the title and these links, and Esc brings them back. The page keeps the layout, the
open files and the palette in the browser (`localStorage`).

Alisti has MATLAB-compatible syntax, so code written in Alisti runs in MATLAB. The Doc tab of the page
lists every function, with its call forms. This file names the main ones. Names and call
forms are MATLAB's: `nthroot(x, n)`, `round(x, n)`, `atan2(y, x)`, `pi`, `Inf`, `NaN`, `clc`, `clear a`, `clear all`, `figure(2)`, `close
all`, `[1 2; 3 4]`, `1:0.5:3`, `A(2, :)`, `A(end)`, `A(:)`, `A(2, 3) = 5`, `A(:, 1) = []`, `A'`, `A * B`, `.*`,
`size`, `zeros(2, 3)`, `eye(3)`, `rand`, `rng(1)`, `reshape`, `repmat`, `linspace(a, b, n)`, `sum(A)`, `sum(A, 2)`, `sum(A, 'all')`, `mean(x, 'omitnan')`, `max(x, [], 'includenan')`,
`max(A, [], 2)`, `var(x, 1)`, `trapz(x, y)`, `cumtrapz(x, y)`, `[m, f, c] = mode(x)`,
`[c, ia, ic] = unique(x, 'stable')`, `unique(A, 'rows', 'last')`, `cov(x, y)`, `[R, P, RL, RU] = corrcoef(A)`, `find(X, n)`, `[m, i] = max(x)`, `[~, i] = sort(x)`, `sort(x, 'descend')`, `[r, c] =
size(A)`, `'it''s'`, `"say ""hi"""`, `['ab' 'cd']`, `"a" + 1`, `["a" "bc"]`, `sprintf('%5.2f\n', x)`,
`fprintf`, `disp`, `num2str(pi, 8)`, `num2str(A)`, `double('Hi')`, `str2double('1.5')`, `char(72)`, `string(pi)`, `strlength`,
`{1, 'a'; [1 2], "s"}`, `c{2}`, `c(2)`, `c{:}`, `c{end+1} = 5`, `c(2) = []`, `s.a = 1`, `s.a.b`, `s.(name)`, `s(2).a = 5`,
`[s.a]`, `struct('a', 1, 'b', 'x')`, `cell(2, 3)`, `cellfun(@numel, c)`, `cellfun(f, c, 'UniformOutput', false)`, `arrayfun(f, A)`, `structfun(f, s)`, `num2cell`,
`fieldnames(s)`, `isfield(s, 'a')`, `rmfield(s, 'a')`, `getfield(s, 'a', {2})`, `setfield`, `[t, k] = orderfields(s)`, `struct2cell`, `cell2struct(c, names, 2)`, `cell2mat`, `iscell`, `isstruct`,
`upper(t)`, `lower`, `strtrim`, `strcat(a, b)`, `strrep(t, old, new)`, `replace`, `[c, m] = strsplit(t, ',')`, `strjoin(c, ', ')`,
`[tok, m] = regexp(t, '(\w+)=(\d+)', 'tokens', 'match')`, `regexp(t, '(?<day>\d+)', 'names')`, `regexpi`, `regexprep(t, '(\w+) (\w+)', '$2 $1')`,
`sscanf(t, '%d,', [2 Inf])`, `[p, m] = split(t, ["," ";"])`, `join(s, ', ', 1)`, `extractBetween(t, '<', '>', 'Boundaries', 'inclusive')`, `extractBefore(t, '.')`, `extractAfter`,
`pad(t, 8, 'left', '0')`, `strip(t, 'right', '0')`, `erase(t, ',')`, `mean('ab')`, `max('abc')`, `str2double({'1', '2'})`,
`strcmp(a, b)`, `strcmpi`, `strncmp(a, b, n)`, `strncmpi`, `strfind(t, part)`, `count(t, part)`, `insertAfter(t, mark, new)`, `insertBefore`, `eraseBetween(t, '(', ')')`, `reverse`,
`[first, rest] = strtok(t, ',')`, `splitlines`, `newline`, `blanks(3)`, `deblank`, `cellstr`, `isspace`, `isletter`, `isstrprop(t, 'digit')`, `[x, ok] = str2num('[1 2]')`,
`isStringScalar`, `isvarname`, `iskeyword`, `contains(t, part, 'IgnoreCase', true)`, `startsWith`, `endsWith`,
`strings(2, 3)`, `missing`, `ismissing(x, -1)`, `int2str(x)`, `mat2str(A, 17)`, `class(x)`, `isequal(a, b)`, `isequaln`, `ischar`, `isstring`, `isnumeric`, `iscellstr`,
`format short`, `plot(x, y, '--o')`, `plot(x, Y)` (a line for each column), `bar(Y)` (groups), `semilogy`, `semilogx`, `loglog`, `stairs`, `stem(x, y)`, `fill(x, y, 'g')`,
`quiver(X, Y, U, V)`, `contour(X, Y, Z, n)`, `[C, h] = contour(Z)`, `clabel(C, h)`, `contourf`, `axis equal`, `axis square`, `scatter`, `bar`, `histogram(x, n)`, `title`, `xlabel`, `ylabel`,
`plot(x, y, 'LineWidth', 2, 'DisplayName', 'a')`, `scatter(x, y, sizes, c, 'filled')`, `bar(y, 0.5)`, `title({'line 1', 'line 2'})`, `quiver(X, Y, U, V, 0, 'w')`, `legend('a', 'b')`, `legend show`,
`h = plot(x, y)`, `h.LineWidth = 2`, `set(h, 'Color', 'r')`, `get(h, 'YData')`, `ax = gca`, `ax.XTick = 1:3`, `gcf`, `findobj(gca, 'Type', 'line')`, `delete(h)`, `cla`, `linkaxes([a b], 'x')`, `ax.FontSize = 14`, `box on`, `grid minor`,
`xlim([0 5])`, `r = xlim`, `v = xticks`, `ishold`, `axis ij`, `axis image`, `ylim`, `zlim`, `clim`, `rlim`, `thetalim`, `xline(2, '--', 'limit')`, `yline`, `cmap = colormap`,
`sprintf('%*d', 5, x)`, `sprintf('%2$s %1$s', a, b)`, `hold on`, `grid on`, `axis([0 1 -1 1])`, `axis tight`, `axis off`, `subplot(2, 1, 1)`, `figure`,
`plot3(x, y, z, 'r')`, `surf(X, Y, Z)`, `mesh(Z)`, `view(az, el)`, `view(2)`, `zlabel`, `imagesc(x, y, C)`,
`imagesc(C, [0 1])`, `colorbar`, `colormap hot`, `colormap(map)`, `jet(64)`, `shading interp`, `errorbar(x, y, err, 'o')`,
`area(x, Y)`, `polarplot(theta, rho)`, `text(x, y, 'peak', 'FontSize', 12)`, `barh(x, Y, 'stacked')`, `bar(y, 'FaceColor', [0.2 0.6 1])`, `bar(y, 'EdgeColor', 'w', 'LineWidth', 2)`, `area(y, 'FaceAlpha', 0.5)`, `surf(Z, 'EdgeColor', 'none')`, `pie(x, explode, labels)`,
`boxplot(x, g, 'Whisker', 1)`, `scatter3(x, y, z, 'filled')`, `fplot(@(x) sin(x), [0 5])`, `fplot(fx, fy, [0 1])`, `patch(X, Y, c)`, `xticks(0:5)`, `xticklabels({'a', 'b'})`,
`xscale log`, `yyaxis right`, `sgtitle('text', 'FontSize', 14)`, `==`,
`~=`, `<=`, `&`, `|`, `~`, `&&`, `||`, `true`, `x(x > 0)`, `xor`, `isnan`, `if`/`elseif`/`else`/`end`, `switch`/`case`/`otherwise`, `try`/`catch err`,
`error('shop:price', 'No price for %s', name)`, `warning('Low: %d', x)`, `warning('off', id)`, `assert(cond, msg)`, `rethrow(err)`, `throw(err)`, `MException(id, msg)`,
`nargin`, `nargout`, `narginchk(1, 3)`, `varargin`, `varargout`, `feval(f, x)`, `eval(code, other)`, `plus(a, b)`, `cellfun(@times, a, b)` and a name for each other operator, `[a, b] = deal(x)`, `[c{:}] = deal(0)`, `[s.a] = f(x)`, `func2str(f)`, `str2func('sin')`, `tic`, `toc`, `t = tic`, `toc(t)`,
`for k = 1:10`, `for (k = 1:10)`, `while`, `break`, `continue`, `return`, `f = @(x) x.^2`, `@(~, y) y`, `[m, i] = f(x)` of a handle, `@sin`, `function [s, p] = f(a, b) ... end`,
`x(floor(end / 2))`, `'a':'e'`, `A .\ B`, `[1, 2, ]`, `0x1F`, `0b101`, `1d3`, `"a" < "b"`, `s{1}` of a string, `fprintf(1, '%d\n', x)`
at the end of a script, `A \ b`, `b / A`, `[y, delta] = polyval(p, x, S, mu)`, `[p, S, mu] = polyfit(x, y, n)`, `interp1(x, v, xq, 'spline')`, `interp1(v, xq)`, `find(X, n, 'last')`, `spline(x, y, xq)`, `pchip`, `interp2(X, Y, V, Xq, Yq)`, `conv(u, v, 'same')`, `[n, edges, bin] = histcounts(x, edges)`, `cummax`, `cummin`, `nnz(A)`, `accumarray(places, values, [], @max)`, `sortrows(A, [1 -2])`, `[tf, k] = ismember(A, B)`,
`union(a, b)`, `intersect`, `setdiff`, `setxor(a, b, 'stable')`, `flip(A, 2)`, `rot90(A, k)`, `sub2ind(size(A), r, c)`, `[r, c] = ind2sub(size(A), k)`, `ind2sub([2 3 4], k)`,
`randi([1 6], m, n)`, `magic(n)`, `isvector`, `isrow`, `iscolumn`, `isscalar`, `ismatrix`, `issymmetric(A, 'skew')`, `ishermitian`, `isdiag`, `istril`, `istriu`, `height`, `width`, `issorted(x, 'descend')`, `range(x)`, `[lo, hi] = bounds(x)`, `eps(x)`, `realmax`, `realmin`, `sind`, `cosd`, `tand`, `deg2rad`, `rad2deg`,
`quantile(x, p)`, `quantile(x, 4)`, `prctile(x, [25 75])`, `iqr`, `skewness(x, 0)`, `kurtosis`, `[z, mu, sigma] = zscore(x)`, `movmean(x, 7)`, `movmean(x, [6 0], 'omitnan')`,
`normpdf(x, mu, sigma)`, `normcdf(x, mu, sigma, 'upper')`, `norminv(p)`, `tcdf(t, nu)`, `binopdf(k, n, p)`, `poisspdf(k, lambda)`,
`polyder(a, b)`, `polyint(p, k)`, `[x, r] = deconv(y, h)`, `[r, p, k] = residue(b, a)`, `[FX, FY] = gradient(F, hx, hy)`, `del2(U, h)`, `fft2`, `ifft2`, `fftshift`, `ifftshift`,
`[r, lags] = xcorr(x, y, maxlag, 'normalized')`, `hann(n, 'periodic')`, `hamming(n)`, `[b, a] = butter(n, [w1 w2], 'stop')`, `[z, p, k] = butter(n, w)`,
`[h, f] = freqz(b, a, n, rate)`, `filtfilt(b, a, x)`, `detrend(x, n)`, `unwrap(p)`,
`G = tf(num, den, Ts)`, `s = tf('s')`, `S = ss(A, B, C, D)`, `10 / (s^2 + 2*s + 10)`, `feedback(G, H, 1)`, `series(G, H)`, `parallel(G, H)`, `pole(G)`, `zero(G)`,
`dcgain(G)`, `evalfr(G, 2i)`, `c2d(G, Ts, 'tustin')`, `step(G, H, 5)`, `[y, t] = step(G)`, `impulse(G, t)`, `y = lsim(S, u, t, x0, 'zoh')`, `bode(G, H)`, `nyquist(G, w)`,
`[r, k] = rlocus(G)`, `[Gm, Pm, Wcg, Wcp] = margin(G)`,
`[y, zf] = filter(b, a, x, zi, dim)`, `det`, `inv`, `norm(x, 1)`, `norm(A)`, `[x, fx, flag] = fzero(f, x0)`, `[t, y] = ode45(f, tspan, y0)`, `ode23`, `deval(sol, t)`,
`odeset('RelTol', 1e-6)`, `integral(f, a, b)`, `[q, err] = quadgk(f, a, b)`, `[q, count] = quad(f, a, b, tol)`, `quadl`, `quadv`, `[x, fx] = fminbnd(f, a, b)`, `fminsearch(f, x0)`, `optimset('TolX', 1e-8)`,
`[t, y] = ode15s(f, tspan, y0)`, `integral2(f, x0, x1, y0, @(x) 1 - x)`, `[x, fx, flag, out, J] = fsolve(f, x0)`, `[p, res, r] = lsqcurvefit(f, p0, x, y, lb, ub)`, `x = lsqnonneg(C, d)`,
`[x, fx, flag] = linprog(f, A, b, Aeq, beq, lb, ub)`, `[x, fx, flag] = quadprog(H, f, A, b, Aeq, beq, lb, ub)`, `1 + 2i`, `i`,
`abs(z)`, `angle`, `real`, `imag`, `conj`, `complex(a, b)`, `isreal`, `z'` (conjugate transpose), `z.'`, `fft(x, n)`,
`ifft`, `roots(p)`, `poly(r)`, `poly(A)`, `eig(A)`, `[V, D] = eig(A)`, `svd(A)`, `[U, S, V] = svd(A, 'econ')`, `asin(2)`, `sort(z)`,
`mod(x, y)`, `rem`, `sign`, `fix`, `gcd`, `lcm`, `fliplr`, `flipud`, `circshift(A, k)`, `horzcat`, `vertcat`, `cat(dim, A, B)`, `ndims`,
`[X, Y] = meshgrid(x, y)`, `ndgrid`, `logspace(a, b, n)`, `dot(a, b)`, `cross(a, b)`, `kron(A, B)`, `trace(A)`, `rank(A)`,
`rank(A, tol)`, `pinv(A)`, `pinv(A, tol)`, `expm(A)`, `logm(A)`, `sqrtm(A)`, `[U, T] = schur(A)`, `[P, H] = hess(A)`, `[R, p] = rref(A)`, `A ^ 2`, `2 ^ A`, `[L, U, P] = lu(A)`,
`[Q, R] = qr(A, 'econ')`, `R = chol(A)`, `[R, p] = chol(A)`, `cond(A, p)`, `null(A)`, `orth(A)`, `diag(v, k)`, `diag(A)`, `triu(A, k)`, `tril(A, k)`,
`randperm(n, k)`, `conv2(A, B, 'same')`, `bitand`, `bitor`, `bitxor`, `bitshift(a, k)`, `dec2bin(d, n)`, `bin2dec`,
`dec2hex`, `hex2dec`, `gamma(x)`, `gammaln`, `beta(z, w)`, `erf`, `erfc`, `erfinv`, `factorial(n)`, `nchoosek(n, k)`,
`nchoosek(v, k)`, `primes(n)`, `isprime`, `factor(n)`, `perms(v)`,
`single(x)`, `int8(x)` to `int64(x)`, `uint8(x)` to `uint64(x)`, `cast(x, 'like', y)`, `typecast(x, 'uint32')`, `idivide(a, b, 'floor')`, `intmax('int8')`, `intmin`, `flintmax('single')`,
`isinteger`, `isfloat`, `isa(x, 'numeric')`, `zeros(2, 3, 'int8')`, `ones(2, 3, 'like', x)`, `eps('single')`, `sum(x, 'native')`, `int8(1):int8(5)`,
`;` at the end of a
statement, `%` for a comment, several statements on a line (`a = 1; b =
2, c = 3`). Results are NumPy's, because NumPy is easy to test and compare. Where the two differ only by convention, such as
`round(2.5)` or `var(5)`, Alisti follows MATLAB. Values are 2-D, as in MATLAB: a number
is 1×1, `[1 2 3]` is 1×3 and `[]` is 0×0.

### Differences from MATLAB

- `round(2.5)` is `3`, as MATLAB: a tie goes away from 0. `numpy.round` gives `2`. Every other value is
  `numpy.round`'s. `round(1.005, 2)` is `1`, as `numpy.round`, where MATLAB gives `1.01`.
- `A(rows, cols) = []` takes one list, with a lone `:` on the other side, as MATLAB: `A(1:3, 1) = []` is an error, also
  when the list names every row. `A(k) = []` of a matrix gives a row. Only `[]` or `''` typed in the line deletes, as MATLAB:
  with `e = []`, `A(1) = e` is an error, and `A([]) = e` changes nothing. In a string array `''` puts `""`.
- `linspace(a, b, n)` gives MATLAB's values, to the last bit: value `k` is `a + (k * (b - a)) / (n - 1)`, and when `a` is `-b` the
  values are symmetric, with 0 in the middle. `numpy.linspace` multiplies `k` by the step, so some of its values differ in the last
  bit. `linspace(a, b, 1)` gives `b`, so `logspace(a, b, 1)` gives `10^b`. The rule comes from 223 calls typed in MATLAB R2026b
  (`tests/matlab_ranges.json`), and `test_ranges.py` checks every one. The count of `linspace` and `logspace` loses its
  fraction, as in MATLAB: `linspace(1, 2, 2.5)` is `[1 2]`. A count under 1 gives a 1×0 row, and a count `NaN` gives one `NaN`.
- A power with a `NaN` on either side is `NaN`, as MATLAB: `NaN ^ 0` and `1 ^ NaN`. NumPy gives `1` for both.
- Values with `Inf` and `NaN` follow MATLAB where it has a rule of its own, from cases typed in MATLAB R2026b
  (`tests/matlab_values.json`). `polyval` takes Horner's steps from the first coefficient, so `polyval([1 2], Inf)` is `Inf`, and
  `polyval([], x)` is 0. `beta` with an infinite value is `NaN`, and so is `poisspdf(Inf, lambda)`. `trapz` and `cumtrapz` of complex
  values sum each part on its own. `evalfr` at a pole is `Inf`, and at `Inf` it is the limit of the fraction.
- `atan2` of two zeros is `0` for any signs, and so is `angle` of a zero, as MATLAB. `numpy.arctan2(0, -0)` is `pi`.
- `hypot` and `abs` with a `NaN` give `NaN`, as MATLAB: `hypot(Inf, NaN)`. `numpy.hypot` gives `Inf` there.
- `mod` and `rem` follow MATLAB's rule. `mod(x, 0)` is `x`. When `y` is not whole and `x / y` is within one unit in the last
  place of a whole number, the remainder is 0: `mod(0.3, 0.1)` is 0, where `numpy.mod` gives 0.09999999999999998, the exact
  remainder of the two doubles. Every other value of `mod` is `numpy.mod`'s, and of `rem`, `numpy.fmod`'s. The rule comes from
  455 pairs typed in MATLAB R2026b, and 113 more of `single` (`tests/matlab_values.json`).
- `gcd` takes whole numbers and `lcm` whole numbers from 1 up, as MATLAB. Both are exact (Euclid, where each `%` is
  exact), and `lcm` rounds once past 2^53. They are checked against Python's `math.gcd` and `math.lcm`, since
  `numpy.gcd` takes 64-bit integers only.
- `dot(a, b)` sums `conj(a) .* b` with Dot2, as `A * B` does. `numpy.dot` and `numpy.vdot` hand it to BLAS.
- `sign(z)` of a complex `z` is `z / abs(z)`, as MATLAB and NumPy 2.
- `cross` takes `a` and `b` of the same size, or a row and a column of 3 values, which give a row, as MATLAB.
- `conv` of a column and a number is a column. Of a column and a row it is a row, as MATLAB.
- `a:s:b` gives MATLAB's values, to the last bit. The count takes `b` in when `a + n * s` is within `2 * eps * max(|a|, |b|)`
  of it, so `0:0.1:0.3` has 4 values. Whole numbers are `a + k * s`. Any other range is built from both ends, the first half up
  from `a` and the second half down from the last value. `numpy.arange` builds from `a` alone. The rule comes from 583 ranges
  typed in MATLAB R2026b (`tests/matlab_ranges.json`).
- `for k = a:s:b` gives `k` the values `a + k * s`, as MATLAB, whose loop does not build the row. So the last `k` of
  `for k = 0:0.1:0.3` is 0.30000000000000004, and the row `0:0.1:0.3` ends at 0.3. The count is the same. The range can be in
  parentheses or brackets. A range kept in a variable gives the loop the values of its row.
- `rng(s)` seeds the Mersenne Twister as `numpy.random.seed(s)`, and `rand` is `numpy.random.RandomState`'s
  `random_sample`, so `rand` and `randi` give MATLAB's numbers for the same seed. `rng(0)` and `rng('default')` mean seed
  5489, as in MATLAB, and a new workspace starts there: the first `rand` is 0.8147. A matrix fills by columns. `randn` is
  `standard_normal` and `randperm` is Alisti's own. MATLAB uses other methods for both, so their numbers differ.
- `A * B` is Dot2 (see Tests). MATLAB and NumPy hand it to BLAS, whose last bit changes from one machine to another.
- `^` goes left to right, as in MATLAB: `2^3^2` is `64`. `A^p` needs a square `A` and one number. For a whole `p` it
  multiplies in the order of `numpy.linalg.matrix_power`, each product by Dot2. For any other `p` it takes
  `V * D^p / V` from `[V, D] = eig(A)`. When the eigenvectors are too few or almost the same (`cond(V, 1)` above 1000),
  it goes through the Schur form of `A`, square roots and a Padé formula: `[1 1; 0 1] ^ 0.5` is `[1 0.5; 0 1]`, as MATLAB.
  For a complex `p` and for `2 ^ [1 1; 0 1]` Alisti has the right value and MATLAB does not: it gives `[1 0; 0 1]` for
  `[1 2; 0 1] ^ (1 + 2i)`, which is `[1 2+4i; 0 1]`. A power that does not exist, such as `[0 1; 0 0] ^ 0.5`, is `NaN` in
  every place. MATLAB mixes `0`, `Inf` and `NaN` there. When `A` is real and no eigenvalue is negative, the exact power is real, so Alisti drops the
  imaginary part that rounding leaves. `s^A` is `expm(log(s) * A)`. With `NaN` or `Inf` in `A`, or
  `NaN` as the number, a power other than a whole one is `NaN` in every place, as MATLAB. A finite matrix with `Inf` as the
  number is an error. MATLAB gives there what the last bits of the eigenvectors leave. `A^0` is all `NaN` when `A` holds one, as MATLAB.
- Memory keeps a matrix row by row, as NumPy (C order). Indexes count down the columns, as MATLAB: `A(2)` of
  `[1 2; 3 4]` is `3`, and `reshape` and `A(:)` follow the same order (`order='F'` in NumPy).
- MATLAB has no `e`, so neither does Alisti: type `exp(1)`.
- `var` and `std` of a single value give `0`, as MATLAB. `numpy.var(x, ddof=1)` gives `NaN`. With a vector of weights `w`,
  `var(x, w)` divides by the sum of `w`, and the mean is the one of `numpy.average(x, weights=w)`. `[v, m] = var(x)` gives the mean too.
- `cov` of a single observation gives `0` too, as MATLAB. `numpy.cov` gives `NaN`, since it multiplies by `1 / 0`.
  `cov` sums its products by Dot2, as `A * B`. `cov(A, B)` of two matrices takes them as `A(:)` and `B(:)`.
- `cov` of complex values is `conj(x) .* y`, as MATLAB. `numpy.cov` gives the conjugate of it.
- `corrcoef` puts an exact `1` on its diagonal, as MATLAB. `numpy.corrcoef` can leave `0.9999999999999998` there.
  `corrcoef(2, 5)` takes the two numbers as two values of one variable, as MATLAB, and gives `1`.
- `unique` keeps each `NaN` apart, as MATLAB, and is checked against `numpy.unique(..., equal_nan=False)`. Of `0` and
  `-0` it keeps the one that comes first, and so does `mode`. `mode` leaves `NaN` out and takes the smallest value on
  a tie, as MATLAB. With `'last'`, `ia` points at the last place of each value, and of `0` and `-0` `unique` keeps
  that one. With `'stable'` and `'last'` together, `c` is in the order of those last places, as MATLAB. `unique` of complex values goes by `abs`, then angle, as `sort`, and takes `0` and `-0` in either
  part as equal. Of strings it goes by the UTF-16 codes, and keeps each `<missing>` apart, last. The third output of
  `mode` is a cell array with every value that ties, in a column, for each lane. A lane with no values gives an empty
  column there, as MATLAB.
- A cell array or a struct goes only to the functions of `src/cell.js`, `src/strings.js` and `src/fuzzy.js` and to `size`, `numel`, `length`, `isempty`,
  `islogical`, `reshape`, `repmat`, `flip`, `fliplr`, `flipud`, `rot90`, `circshift`, `fftshift`, `horzcat`, `vertcat` and `disp`. The others give an
  error. `sort`, `unique`, `sortrows`, `string` and `char` take a cell array of text, and `arrayfun` and `structfun` any value.
- A fuzzy system is a struct with the fields of MATLAB's `mamfis` or `sugfis` object, so `fis.Inputs(1).Range` runs in
  both. `class(fis)` is `struct` here, and calls through the object, such as `fis.addRule(...)`, are not taken. Each
  function checks the whole system first, since a script can set any field. Parameters out of order, such as `trimf(x, [3 2 1])`, are an error.
  Not yet: `plotfis`, `genfis`, `anfis`, type 2 sets, `evalfisOptions`, `gensurfOptions`, `'NumInputs'` and
  `'NumMFs'`, and membership functions written by the user.
- `gamma`, `gammaln`, `beta`, `erf`, `erfc` and `erfinv` are not in NumPy, so they are checked against the exact value.
  `gamma` is `Inf` at 0, at `-0`, at the negative whole numbers and at `-Inf`, and `beta(0, 0)` is `NaN`, as MATLAB. Below -171 MATLAB
  gives `Inf` between the whole numbers too, where the value is almost 0, and Alisti gives the right value. `nchoosek` and `factorial` past 2^53 are the exact number rounded once, so `factorial(22)` may differ from
  MATLAB in the last digit. `factor(0)` is 0 and `factor(1)` is 1. `primes(n)` takes n up to 15485866, the most primes a
  matrix holds, and `isprime` and `factor` up to 2^53. A k larger than n in `nchoosek(n, k)` and text in `gamma('a')` are
  errors.
- `cellfun`, `arrayfun` and `structfun` take a function handle, not a name in text such as `'isempty'`, and no `'ErrorHandler'`.
- `sort` of a cell array of text only sorts up, each column of a matrix on its own, and takes no dim, as MATLAB. The cells of `sort`,
  `unique` and `char` must hold text, one row each. `string` takes cells with one number or one logical value too.
- `c{:}` alone on a line shows each value as `ans`, and `ans` keeps the last. A list such as `c{:}` or `s.a` of a struct
  array works in a call, in `[ ]`, in `{ }` and in an index. Anywhere else it must have one value.
- A cell array or a struct holds up to 1000000 values in all, those inside it too, and goes up to 100 levels deep. With
  `'UniformOutput', false`, `cellfun`, `arrayfun` and `structfun` stop at the call that passes this limit.
- `dec2bin` and `dec2hex` give up to 1000000 letters in all. A longer result is an error.
- MATLAB lets a variable hide any function. Alisti lets it hide only the names in the list `FREE` of `src/engine.js`,
  such as `area`, `step`, `zero`, `pole`, `series`, `split`, `join`, `eps`, `tic`, `error` and `int8`. The older
  names, such as `sum`, `max`, `size`, `cell`, `struct`, `class`, `upper`, `lower` and `replace`, cannot name a
  variable: `sum = 0` is an error.
- `strcmp('', sprintf(''))` is `0`: the sizes are 0×0 and 1×0, and MATLAB's documentation asks for the same size. `strcmp` of
  two arrays of different sizes is an error, unless one has a single text.
- `int2str(2.5)` is `'3'`, by the `round` of Alisti and MATLAB.
- `upper` and `lower` change one letter into one letter, so `ß` stays. They follow the Unicode version of the browser.
- `replace` with several old texts takes the first of the list that matches at each place. MATLAB does
  the same. `replace` does not take an empty text to look for.
- `regexp`, `regexpi` and `regexprep` go through the browser's own regular expressions, after a translation. An expression that MATLAB's documentation leaves
  open is an error: a group that repeats and may match nothing, an empty match where a longer one exists, and an empty match that
  touches the one before it. `(?>...)`, `a++`, `(?(...)...)`, `(?@...)`, `(?i)`, `${...}` in the new text and tokens inside a lookaround are errors too.
  A dot is any letter, a new line too.
- The tokens of `regexp` and `regexprep` follow MATLAB R2026b, from 118 calls typed there. Parentheses give a token only when no other
  parentheses hold them, `(?: )` included. A token that repeats holds all its turns: `(ab)+` on `'abab'` gives `'abab'`, and `(a)?` gives `''` when
  there is no `a`. With `|` between tokens, a match has only the tokens of the alternative that matched, and `\1` and `$1` count from the first
  token of that alternative. `$2` stays as text when the match has one token. An expression with no token gives a 1×0 list for each match.
- With no match, `regexp` gives an array of size 0×0, `''` with `'once'` for a row of char and `<missing>` for a string, as MATLAB.
- `sscanf` follows 152 calls typed in MATLAB R2026b. `%d` reads the 2 of `2.5` and stops there. A whole number stops at the ends of 32 bits, and
  `%ld` and `%lu` give an `int64` or a `uint64` when the format has no other conversion. `%f` reads `0x1.8p1` too. A size works with text:
  `sscanf('abcd', '%c', [2 2])` is `['ac'; 'bd']`.
- `split` with no delimiter cuts at each white space, so two in a row give an empty text between them. A result of three dimensions is an error.
- `extractBefore` and `extractAfter` of a text that is not there give `<missing>` for a string and `''` for a row of char. `erase` takes one text to look for.
- Functions of numbers such as `round`, `max`, `min`, `mod`, `any` and `diff` take a row of char as the codes of its letters. `sin`, `exp`, `log`, `sqrt` and
  the 15 others of their family do not, as in MATLAB: `sin('a')` is an error, and so are `round('a', 2)` and text as the second value of `max` and `min`. A string is an error.
- `strcat` of a row of char drops the white space at its end, as MATLAB, also beside a string array or a cell array. A
  string and a text in a cell keep theirs. A number is the letter of its code: `strcat('a', 98)` is `'ab'`.
- `isequal` of two handles made with `@(x)` is true for a handle and its copy only, as MATLAB. A string against a row
  of char, or a string array against a cell array of them, compares the texts. A string against a number is false.
  A string against a char matrix compares it with the letters read down the columns.
- `mat2str(A)` writes 15 digits, as MATLAB. Only `mat2str(A, 17)` gives every number back bit for bit, but for the sign of a
  zero: MATLAB writes `-0` as `0`, and so does Alisti. The text is the one MATLAB R2026b writes, checked with 403 calls typed in it
  (`tests/matlab_values.json`). A complex value whose imaginary part is 0 shows its real part alone, and an imaginary
  `Inf` or `NaN` is written as `1+1i*Inf`. In text, the codes 0, 10, 11, 12 and 13 leave the quotes, as
  `['a' char(10) 'b']`. An array of size 0×0 is `[]` and any other empty one `zeros(m,n)`. `'class'` goes in any place
  after `A` and names every class but char and string: `double([])`, `logical(zeros(0,3))`, `int8([1 2])`. A value of
  int64 or uint64 has all its digits, and with n digits it is `%.{n}g` of the exact value. A complex single or integer is an error.
- `diag(A, k)` of a matrix is always a column, as MATLAB; `numpy.diag` gives a 1-D array. `diag([])` is `[]`.
- `any` leaves `NaN` out, as MATLAB: `any(NaN)` is `0`. `numpy.any` takes `NaN` as not 0. `all(NaN)` is `1` in both.
  `max` and `min` leave `NaN` out in both.
- A dim above 2 has one place in every array here, so `sum(A, 3)` is `A`, as MATLAB. `sort(x, 'descend')` puts
  NaN first and keeps equal values in their order, as MATLAB. `sort`, `max`, `min`, `cummax` and `cummin` of logical values give logical values. A third value
  that is not text, as in `sort(x, 1, 2)`, is an error. A string array goes by the UTF-16 codes of its
  letters, with `<missing>` last (first with `'descend'`), as MATLAB.
- With no dim, a reduction of `[]` (0×0) goes over its 0 values, as MATLAB: `sum([])` is `0`, `prod([])` is `1`,
  `mean([])` is `NaN`.
- Text `'abc'` is a char array of UTF-16 codes, as MATLAB. Arithmetic takes the codes: `'a' + 1` is `98`.
- `sprintf` writes each number as C's `printf` does, with correctly rounded digits. The reference is Python's `%` operator.
  MATLAB's rules sit on top, each one fitted to what MATLAB R2026b printed for 1066 calls typed in it
  (`tests/matlab_values.json`). The format starts over while values are left. `%d` of `1.5` is `1.500000e+00`, and so is
  a `%d` past int64 and a `%u`, `%x` or `%o` past uint64. Inf and NaN are words, and NaN takes no sign. `%u`, `%x` and `%o`
  take no sign. `%.0d` of 0 writes nothing, and `%#x` of 0 is `0`. Text takes zeros with the flag `0` (`%05s`). The flag
  `0` with a precision does nothing (`%05.3d`), and `%#o` starts with 0, as in C.
  An empty value takes one conversion and writes only its width: `sprintf('[%5d]', [])` has 5 spaces in the brackets.
  `%s` takes the letter codes ahead in the same argument, so `sprintf('%s,', [72 105])` is `Hi,`. A string meets `%s` whole,
  `%c` when it has one letter, and `%f`, `%e` and `%g` with the number it holds.
  The escapes are `\a \b \f \n \r \t \v \\ \' \" \?`, `\x` with hexadecimal digits and `\` with octal digits. Any other one
  ends the format, as in MATLAB: `sprintf('ab\qcd')` is `ab`. A `*` takes a whole number from -1000 to 1000 out of the
  values, and a negative width puts only text on the left. With `%2$s` the
  format runs once, and the text ends at the first place that has no value or has many numbers, as MATLAB.
  Alisti stops with an error where MATLAB writes a part of the text and says nothing: an unknown conversion (`%q`, `%lf`,
  a lone `%`), a flag given twice, a precision on `%c`, a `*` that is not a whole number. `%bx`, `%tx` and `%a` are errors.
- `num2str(x)` of a whole number writes all its digits below 2^53, and `%.16g` from there on: `num2str(1e16)` is `1e+16`.
  Any other number takes `%.{n}g` with `n = floor(log10(|x|)) + 5`, from 5 to 16. `-0` is `0`.
  `num2str(A)` of a matrix takes one of two layouts. Whole values below 2^53 (Inf and NaN too) take `'%{w}.0f'` with
  `w = floor(log10(m)) + 3`, `m` the largest `|x|` (Inf and NaN count as 314). Others take `'%{d+7}.{d}g'`, with `d`
  from the same `m`. Each row is written whole, then the blank columns all rows share at each end go. `log10` is the
  rounded one, as in MATLAB: `floor(log10(999999999999999))` is 15.
  `num2str(x, n)` takes n from 0 to 100. `num2str(A, format)` puts side by side the passes of the format over each row.
  When their lengths differ, each pass goes to the right of the longest: `num2str([1 10; 100 1000], '%d ')` is `'  1   10'`
  over `'100 1000'`. These rules are what MATLAB R2026b printed for 555 calls (`tests/matlab_values.json`).
  Alisti stops with an error in three cases: a format with the flag `-` whose passes differ in length (MATLAB's layout there
  fits no rule we found), a format with no conversion (an error in MATLAB too), and a complex matrix.
- `string(A)` writes each value of a matrix on its own, as `num2str` writes one number. Joins such as `["a" [1 2]]` and
  `"x" + [1 2]` do the same. `string(NaN)` is `<missing>`, and so is a complex number with a NaN part. `string(1+0i)`
  keeps the `+0i`. `char("")` is 0×0. Checked with 232 calls typed in MATLAB R2026b.
- `missing` is `<missing>` beside strings and `NaN` beside numbers, as MATLAB. Alone it has a class of its own, `missing`, also in a
  variable. A variable that holds it takes only another `missing`: after `x = missing`, `x(2) = 5` is an error. `char` of a string array with several texts gives rows,
  where MATLAB gives an array of three dimensions.
- `double` of a string array reads the number each text holds, or NaN: digits with a point, an exponent after `e` or `E`, a
  sign, `Inf` and `NaN` in any case, commas between the digits before the point, and `a + bi`. `str2double` reads more, as
  MATLAB: `0x10`, `i+1`, `2*i`, commas in any place, and a char matrix down its columns. Its rules were found with
  650 calls typed in MATLAB. `str2double` of a value that is not text is NaN, and so is a place of a cell array that holds no text.
- `%d`, `%u`, `%x` and `%o` with a string are errors in `sprintf`, as in MATLAB. An assign that would change the kind of a variable is an error
  (`v(2) = "x"` on numbers).
- `format short` writes each value on its own: 4 decimals from 0.001 up to 1000, an exponent outside, and whole
  numbers below 1e9 as they are. MATLAB puts one scale factor over a whole matrix. The default display is the exact
  shortest text, as `format long` (MATLAB's default is `short`).
- `hold` belongs to its axes, as MATLAB: a new figure, a new subplot and the axes after `clf` start with `hold off`,
  and `hold on` with no plot opens one. `hold all` is `hold on`. `figure(n)` takes a whole number from 1 to 999, where
  MATLAB takes up to 2147483646, and after it the next plot is drawn in plot n, in the place of what it shows.
  `f = figure` gives the figure as an object. `close` and `clf` give no value. `close` takes nothing, `all`, one number or one figure:
  `close([1 2])`, `close all force` and `clf reset` are errors. `close(n)` of a plot that is not open is an error, as in MATLAB.
- `pause` and `drawnow` do nothing. Alisti does not wait, and it shows each plot as it is drawn. `pause(s)` takes one
  finite number and `drawnow` only the word `limitrate`. `pause('on')` and `r = pause(0)` are errors.
- A plot with `hold off` opens a new tab, unless the current axes is empty or part of a `subplot` grid. MATLAB draws
  over the current figure. An axes holds up to 9 lines: the 3 colors of the palette, checked for color vision deficiency, then dashed, then dashed with
  markers. With `hold on`, a 10th line is left out with a note, and the script goes on. Color letters such as `'r'` pick from those
  colors. `plot(x, Y)` of a matrix draws a line for each column, or for each row when only its rows match `x`, as
  MATLAB. `bar(Y)` of a matrix draws a group of bars for each row, with up to 9 columns: 3 solid, 3 hollow and 3 with
  stripes.
- `subplot(m, n, p)` takes `m` and `n` from 1 to 4 and one place `p`, and `subplot(211)` is `subplot(2, 1, 1)`. MATLAB takes larger grids, and a `p` with several
  places. The page draws a grid as one column when each axes would be less than 220 pixels wide, as on a phone. It leaves
  out the tick labels that would touch, and keeps their marks.
- The plots made of lines take `'LineWidth'`, `'LineStyle'`, `'Marker'`, `'Color'` and `'DisplayName'` after their data. Other options are errors. A
  color as `[r g b]` or `'#rrggbb'` is drawn as it is, while a letter or a name picks from the colors of the page. A line of width 0.5, MATLAB's default, is 2 pixels wide.
- `bar`, `barh`, `area` and `histogram` take `'FaceColor'`, `'DisplayName'` and the options of the edges below, and `bar` and `barh` also a width, `'stacked'`, `'grouped'` and a color.
  A width is a number above 0. MATLAB also draws with `NaN`, `Inf` or a negative one. An axes has up to 9 groups of bars and lines.
- `title`, `xlabel`, `ylabel`, `zlabel`, `sgtitle` and `text` take `'FontSize'` up to 72, `'FontWeight'` and `'Color'`, and `text` also
  `'HorizontalAlignment'`. Other options are errors, and so is a second text for the subtitle. A cell array, a string array or a char matrix gives one line for each text.
- `contour` and `contourf` take up to 100 levels, a line such as `'--k'` and the options `'LineColor'`, `'LineStyle'`, `'LineWidth'`, `'LevelList'` and `'ShowText'`. `C` has the same points in the same order as MATLAB in 348 of the 349
  levels typed there. In the last one the level passes exactly through several points of the grid, and the lines come in another order. `h.LevelList` must go up. The lines of
  `contourf` have the color of the panel, where MATLAB draws them dark gray. `LevelListMode` and `LevelStep` are errors.
- `clabel` takes `C` and `h`, and nothing else. It turns `h.ShowText` on, so every line shows its height. The page puts the texts at the middle of each line and at each 220 pixels from there.
- `pie` takes the colors of its slices from the color map. A pie has an axes of its own, and `hold on` puts nothing over it. `h = pie(x)` gives each slice and its text in turn. The points
  around a slice (`h(1).XData`) are an error. A text keeps its place by the slice until `Position` is set.
- `boxplot` takes `'Labels'` and `'Whisker'`. Its quartiles are those of `quantile`. Groups that are numbers go up, and texts go in the order they first come.
- `fplot` starts with 101 points and halves the parts where the curve bends, up to 5 times. MATLAB picks its points in another way. A jump of a tenth of the
  height that stays after that is a gap, and near a pole the y axis shows the middle 90% of the values. The function gives one number for each x.
- `patch` takes one color or a number for each polygon. A number for each corner is an error.
- Bars, areas, histograms, polygons and surfaces take `'EdgeColor'`, `'LineStyle'`, `'LineWidth'`, `'FaceAlpha'` and `'EdgeAlpha'`, and surfaces also `'FaceColor'`. Without them the page
  keeps its own look, and the object says so. The edge of a solid bar is `'none'`, where MATLAB gives black, and that of `area` and `fill` has the color of the shape. The face of `mesh` has the
  color of the panel. `area`, `fill` and hollow bars show a lighter mix of their color until `'FaceAlpha'` is set, and `h.FaceAlpha` says 1. An edge with `'interp'` has one
  color for each face. `'texturemap'` and `h.BaseValue = 1` are errors.
- With `'FaceColor', 'flat'` the color of each bar comes from `b.CData`: a matrix with a row `[r g b]` for each bar, one color for all, or a number for each bar or for all, which takes its color
  from the map. `scatter` takes a matrix with a row `[r g b]` for each point. These rules come from MATLAB's documentation. The calls that check them wait for the next hours of MATLAB. `b.CData` with one
  color reads as a row for each bar, and the key of the legend has the color of the first bar. `'EdgeColor', 'flat'` takes the same colors for the edges. Numbers for the edges alone do not change
  the limits of `clim`.
- `ax.FontSize`, `ax.FontWeight`, `ax.LineWidth` and `ax.Box` change the axes. As in MATLAB, the title and the labels take 1.1 times that size and the legend 0.9 times. `box` is off
  until a script turns it on, and the page draws the line at the bottom only. The minor grid cuts a step of 2 in 4 parts and any other in 5, and on a log axis it has 2 to 9 times each power of ten.
- `linkaxes` takes axes with x and y. Polar axes are an error, as MATLAB. A plot with `hold off` in one of them, which opens a new tab, stays linked.
- `r = xlim`, `r = axis`, `v = xticks`, `w = xscale`, `c = clim` and `[az, el] = view` read the current axes, and `xlim('mode')` and `xticks('mode')` say
  who set them. `ishold` says if `hold` is on. With no plot open they give the values of empty axes and open none, where MATLAB opens a figure. `t = xticklabels`
  and `T = view` (the matrix) are errors. There is no `zticks`.
- `h = plot(...)` and the other plots give objects, one for each line or group of bars, and `title`, `text`, `legend`, `colorbar`, `subplot`, `xline`, `sgtitle` and `figure` give theirs.
  `h.LineWidth`, `get` and `set` read and change them, and `plot(ax, x, y)`, `title(ax, 'a')`, `xlim(ax, [0 5])` and the like take the axes first. `get(h)` lists what an object has.
  It has fewer properties than in MATLAB, and any other name is an error. `axes` makes axes only in an empty figure, where MATLAB puts new ones over those there. Not yet: `Position` of an axes, `TitleFontSizeMultiplier`, `GridLineStyle`,
  `copyobj`, `ancestor`, `findall`, `groot`, `line`, `s = set(h)`, and an output of `boxplot`.
- These values of objects differ from MATLAB's. A color that no statement chose is the one the page draws, `[0.6902 0.4118 1]` for the first line in the Original palette. With another palette of the Colors menu it is another color, so a script that prints it prints another value. `XData` and the others are always
  double. `Position`, `Units`, `Color`, `NumberTitle` and `Visible` of a figure keep what `set` gives them and change nothing on the page, and `Visible` of a legend is an error.
  `h.XData = 1:5` on a line with 3 values of y draws the 3 pairs that both have, where MATLAB draws nothing until `YData` has as many.
  `XTickLabel` is always a cell array. `[a.XGrid a.YGrid]` gives logical values, and `h(1) = []` that leaves nothing gives a `GraphicsPlaceholder`.
- `findobj` with no object looks in every figure, without MATLAB's root, so its first object is a figure. A legend names lines and bars, and leaves out `surf`, `mesh` and
  `contour`. `legend('hide')` takes the legend away, where MATLAB keeps it as an object that does not show.
- An object has a class of its own, such as `matlab.graphics.chart.primitive.Line`. `==`, `~=`, `isequal`, `isempty`, `numel`, indexes and joins take objects, and `h + 1` and `h > 1` are
  errors. `h.Visible` shows as `on`, and `double(h.Visible)` is 1. A name of a property goes in any case, and may be cut short when no other starts the same way.
- `save` and a session write a variable of objects as `gobjects(1, 2)`, places with no object. The plot of a session comes back as it was, without its `UserData`, and `gca` or
  `findobj` gives its objects.
- The ends and the ticks of an axis follow a rule found by typing 1,176 calls in MATLAB R2026b. The step is 1, 2 or 5 times a power of ten. An end goes out to the
  next tick when that adds up to a quarter of the range, and stays at the data when it adds more. In MATLAB the number of steps goes with the size of the window.
  Alisti always takes that of a figure of the usual size, for its grid of `subplot`, so `r = xlim` does not depend on the screen. The page shows fewer ticks when there is no room for their texts.
- These cases give other ends in MATLAB: the arrows of `quiver`, whose heads count there, `axis equal`, which widens the limits by the shape of the window where Alisti makes the plot box
  smaller, `fplot` over a very short interval, a log axis with no value above 0, and a few ranges such as `[0 0.3]` in a small `subplot`, one tick more or less.
- `axis` takes `tight`, `auto`, `equal`, `image`, `square`, `normal`, `ij`, `xy`, `manual`, `vis3d`, `on` and `off`, more than one at a time, and `'auto x'` and the like. `padded`, `fill`
  and `'auto xyz'` are errors. `axis vis3d` changes nothing.
- `yyaxis` takes lines and upright bars. A plot with `hold off` clears the side in use only, as MATLAB.
- `legend` takes `'Location'` and `'Orientation'`, and `l.Location` gives the place back, but the names always stay above the plot. `'FontSize'` changes their size.
- `scatter` and `scatter3` take a size and a color for each point, or one for all: `scatter(x, y, 40, c, 'filled')`. A number in `c` goes through the
  color map. A size is the area of the point in points squared, as MATLAB. `Inf` as a size is an error.
- A plot statement with nothing to draw, such as `plot([])` or `plot(NaN, NaN)`, opens empty axes, as MATLAB. One with no value at all, `plot()`, is an error in both.
- `xlim` and `ylim` take no `'manual'` and no `'padded'`. `axis manual` keeps the ends.
- `histogram(x)` and `histcounts(x)` choose the bins as MATLAB does: one bin for each whole number when the values are whole and at
  most 50 apart, and Scott's rule in any other case, with the width moved to 1, 2, 3, 5 or 10 times a power of ten. `histogram(x, n)`
  and `histcounts(x, n)` have MATLAB's edges: the first on a round number at or under the smallest value, then the smallest round
  width that keeps the largest value in the last bin. MATLAB's documentation does not give these rules. They come from 526 calls typed
  in MATLAB R2026b, and Alisti gives the same edges in 522. The other 4: a width a few bits under a power of ten, where MATLAB's
  `log10` rounds the other way (1), and one value of 2^53 or more, an error in Alisti (3). `single` and integer values
  follow the same rules, in 35 more calls. Options such as `'BinWidth'` are errors. `histcounts(x, edges)` counts as MATLAB does.
- `hold`, `grid`, `axis`, `legend`, `colorbar`, `colormap`, `shading`, `xlim` and the other limits take MATLAB's command form (`hold on`) with one word, and `axis` with more. MATLAB takes
  more words in all of them.
- `surf`, `mesh` and `plot3` start in MATLAB's default view, az = -37.5 and el = 30, and `view` turns them, by
  MATLAB's `viewmtx`. Faces are drawn from the back to the front, each in the color of its first corner, as
  MATLAB's faceted shading. Lines and markers go over every face, where MATLAB hides the parts behind one. The box is
  a cube. There is no lighting, so the color of a face always says its height.
- `imagesc`, `surf`, `mesh` and `colorbar` start with the color map of the palette, one hue with 256 colors. In a dark palette it goes from dark (low) to light (high), and in
  Lilac and Paper from light to dark. Original has purple. MATLAB's default is `parula`. `colormap` takes `gray`, `hot`, `jet`, `cool`, `default` or a matrix of up to 1024 colors, for the
  whole figure. `cmap = colormap` gives the map in use, and `cmap = colormap(hot)` is an error. `gray` without a size has 256 rows; MATLAB takes the size of
  the current map. `shading interp` is drawn as up to 64 flat parts in each face, and `shading` leaves `mesh` as it is.
- A polar plot and an x-y plot cannot share an axes. `polarplot(rho)` puts the first value at 0 and the last at 2 pi. `axis` does
  nothing on a polar axes, where `rlim` and `thetalim` set the limits. `xlim`, `ylim`, `zlim`, the ticks, `xlabel`, `xscale`, `yscale`, `view` and `axis equal` on
  polar axes are errors, and so are `rlim` and `thetalim` on any other axes, as in MATLAB.
- `errorbar` takes each length with the size of `y`, or `[]` for no bar on that side. `area` takes one vector `x`.
- The color of a value is MATLAB's scaled index. NaN cells of `imagesc` are left empty. `imagesc` draws a matrix of any size: past
  40000 cells the plot holds a picture with a pixel for each cell. `surf` and `mesh` draw up to 10000 faces. MATLAB has no such limit.
- Comparisons, `&`, `|`, `~`, `logical`, `reshape`, `repmat`, `'`, `sort`, joins and indexes give logical values. So do `max`, `min`,
  `cummax`, `cummin`, `median`, `mode` and `meshgrid` of logical values, the third output of `find`, `primes(true)`, and `accumarray`
  when its function gives logical values, as MATLAB: `median([true false])` is `true`. `roots` of a logical `p` gives its roots at 0 as
  logical values. The other functions give double.
- `[ ]` leaves out every empty piece, whatever its size, as MATLAB: `[zeros(0,3), 5]` is `5`. When every piece is empty, the result is
  empty, with the size MATLAB R2026b gives: `[zeros(1,0), zeros(0,3)]` is 0×3 and `[zeros(0,3), zeros(3,0)]` is 0×0. The rule was fitted
  to 778 joins typed in MATLAB (`tests/matlab_values.json`, `emptyJoin` in `src/matrix.js`). The class counts the empty pieces too:
  `[[] true]` is double and `[true(1,0) true]` is logical. Next to a cell array, an empty value becomes an empty cell array of its
  size, so `[{1} '']` is `{1}`. Next to a string, a cell array becomes strings: `[{'a', 2.5} "b"]` is `["a" "2.5" "b"]`. Each cell
  must then hold one text, one number or one string.
- Some sizes follow MATLAB where NumPy has another one. `find(0)` and `diff(5)` are 0×0. `movmean(5, 3, 'Endpoints', 'discard')` is
  1×0. `extractBetween` with nothing found is 0×1. `conv` and `conv2` with an empty value give zeros: `conv(zeros(1,0), [1 2])` is
  `[0 0]`. `trapz([])` is 0. `xcorr` of one value with a vector is a column. `freqz(b, a, w)` with a row `w` gives rows.
- `mode` counts each NaN as a value of its own that comes once, after the numbers, as MATLAB: `[m, f] = mode([NaN NaN])` gives `NaN`
  and 1. A lane with no values gives `NaN` and 0. `strrep` gives a string when `old` or `new` is a string.
- Alisti stops where MATLAB stops, so code that runs here runs there. `tests/matlab_refused.json` has 4173 calls that ended in an error
  when typed in MATLAB R2026b, and `test_refused.py` checks that Alisti stops at every one:
  - A logical value is an error in 96 functions that work on numbers, such as `sin(true)`, `inv(true)`, `eig(true(2))` and
    `round(true, 2)`, and in `xline`, `pie`, `boxplot`, `text`, `xticks` and `view`. `double(x)` gives 0 and 1. `sum`, `any`, `find`, `+` and the others that take one in MATLAB still do.
  - `[true 'a']` is an error, with the two side by side in one `[ ]`, and so is `x(2) = true` in a char `x`. `[[true 1] 'a']` and `[true "a"]` work.
  - A string compared with a number, a logical value, `[]` or a char matrix is an error: `"a" == 1`. A string with text works.
  - A size vector is a row: `zeros([2; 3])` is an error.
  - `nthroot(x, n)` of a negative `x` needs an odd whole `n`. `trapz(x, y)` takes one step or a vector `x` as long as `y`. `polyint` and `tf` take rows.
    `filter` stops when the first value of `a` is 0, NaN or Inf. `cond(A, p)` of an empty matrix that is not square is an error.
  - `error`, `warning`, `assert` and `MException` take one number or one text for each value of the format. `MException` also refuses a logical value and `[]`.
  - `optimset` checks each value when it is set: `TolX` and `TolFun` are one real number from 0 up, `MaxIter` and `MaxFunEvals` a whole number from 0 up or `Inf`.
  - `roots` of a logical `p` with a root that is not 0 is an error, since MATLAB's `eig` takes no logical value. In `[ ]` with a string, a cell
    that holds a matrix, `[]` or a text of several rows is an error. The fill value of `accumarray` needs the class of the result:
    `accumarray(s, v, [], @max, true)` with numbers in `v` is an error.
  - `**`, the signs `×`, `÷` and `−`, a name that starts with `_`, `@(x, x)`, `end` outside an index and the same name twice in the header of a function are errors.
- `switch` takes one number or one text, as MATLAB. A letter counts as its code: `switch 'a'` takes `case 97`. A `case` with a matrix never
  matches, and a cell array matches when one of its cells does. A string against a number is an error. With no `case` or `otherwise` it is an error too.
- `quantile` and `prctile` have no `'Method'`. With
  an infinite value the result is the one of `numpy.interp` on the same points, as MATLAB gives: `quantile([1 Inf], 0.5)` is `Inf`.
  `numpy.quantile` gives NaN there.
- `movmean` has no `'SamplePoints'`. `skewness`, `kurtosis` and `zscore` take real values.
- The distributions take arrays of one size, or single numbers. `normpdf` and `norminv` also take a row with a column, as MATLAB. `normcdf` has no confidence bounds (`[p, plo, pup]`). With sigma 0 it is
  a step at mu, and `norminv` is `NaN`. `binopdf` and `poisspdf` of a `k` that is not whole are 0. They keep what
  `n p` and `n - k` lose to rounding, so they hold for `n` and `lambda` up to the largest double.
- `gradient` follows MATLAB's rule: the slope at a point inside is the rise between its two neighbours over the distance between
  them. `numpy.gradient` weighs the two sides by their gaps when the distances are uneven, which gives other values. A distance `h`
  stands for the points `h * (1:n)`, so `gradient([1 4 9 16], 0.1)` has 39.99999999999999, as in MATLAB. The rule comes from 32 calls
  typed in MATLAB R2026b.
- `del2` follows MATLAB's rule too, found the same way. A point inside takes the change of the slope over the distance between its two
  neighbours, and an end lies on the straight line through the two values next to it. The spacing is one number, or one place for each value.
- `unwrap` is `numpy.unwrap` on the finite angles. A NaN or an Inf stays where it is, as MATLAB: after a NaN, `numpy.unwrap` gives NaN to the end.
- `polyder` leaves out the zeros at the start of its result, where `numpy.polyder` keeps them.
- `residue` finds the poles with `roots`. A pole that comes 3 times or more loses digits there, and the fractions may be off in the third
  digit. The poles go from the largest to the smallest, and a repeated pole is the mean of its copies. In `residue(r, p, k)` the zeros at
  the start of `k` do not count, as MATLAB: with `k = 0`, `b` has one value for each pole.
- `residue(b, a)`, `filtfilt` and `unwrap` take real values, and so do `tf`, `ss` and the `'normalized'` scale of `xcorr`. `xcorr` of a matrix takes real columns. With `'unbiased'`, `xcorr` gives 0 at the lags from the length on, as MATLAB.
  MATLAB computes `xcorr` with an FFT, so its last bits can differ: `xcorr([1 2 3])` starts with `3.0000000000000004` there and with `3` here.
- `butter` gives `[b, a]` or `[z, p, k]`, and not the four matrices. The order of its zeros and poles is Alisti's own. `b` and `a` lose digits
  for high orders and narrow bands, in MATLAB too.
- `freqz` alone on a line draws, as in MATLAB. In an expression or with an output it gives the values.
- A control system (`tf`, `ss`) has one input and one output, no delay and order 50 at most. Its fields can be read (`G.Numerator{1}`, `G.Ts`) and
  not changed. Systems do not go in an array: use a cell array. There is no `zpk`, `tfdata` or `minreal`.
- Alisti does not cancel a pole with an equal zero: `G - G` has the poles of `G` twice. `minreal` does that in MATLAB.
- `ss(G)` gives the companion form. MATLAB chooses and scales its states in another way, so `A`, `B` and `C` differ and the system is the same.
  This goes for `c2d(S, Ts, 'tustin')` too.
- `step`, `impulse` and `rlocus` choose their own times and gains when none is given, and MATLAB's are others. Give `t` or `k` to have the same values.
  `t` starts at 0 and goes in equal steps. The rows of `r` in `rlocus` follow each branch, in Alisti's own order.
- `lsim` with no method picks one as MATLAB does: it holds each sample (`'zoh'`) when the largest jump between two samples is more than 75% of
  the range of the input, as in a step, and joins the samples with lines (`'foh'`) in any other case. The rule comes from 82 inputs typed in
  MATLAB R2026b.
- A sum, a product or a power of `tf` systems with nothing in the numerator is 0 over 1, as MATLAB: `tf(1, [1 1]) - tf(1, [1 1])`.
- `dcgain` takes out a pole and a zero at `s = 0`, or at `z = 1` in a discrete system, before the ratio: `dcgain(tf([1 0 -1], [1 -1], 1))` is 2, as MATLAB.
- `margin` gives each crossing to the last digits: `margin(tf(4, [1 3 3 1]))` has a gain margin of exactly 2, the true value. MATLAB gives
  2.0000004 there, and its other outputs differ from the sixth digit on in the same way.
- `margin` does not count a gain of exactly 1 at frequency 0 as a crossing: `margin(tf(1, [1 1]))` has the phase margin `Inf`. This was not found in MATLAB's
  documentation, so MATLAB may give another value.
- `bode` and `nyquist` only draw, since their values in MATLAB are 3-D arrays. `evalfr(G, 1i*w)` gives one value. `c2d` has `'zoh'` and `'tustin'`.
- `bode`, `margin` and `freqz` always open a tab of their own, also inside a `subplot` grid. With `hold on`, a second `bode` goes in the same one.
- `detrend` has no break points, and `filtfilt` takes `b` and `a` only.
- `catch err` gives a value of the class `MException` with `identifier`, `message`, `cause`, `stack` and `Correction`. `err.stack` has one row for each function of
  the script that was open, with `file`, `name` and `line`. `file` is empty. MATLAB also adds a row for the script and for each anonymous function. Alisti's own errors have
  identifiers such as `Alisti:size` and the text of the page, in its language. MATLAB has others. `err` cannot change, and `isstruct(err)` is 0.
- The name after `catch` goes on the same line, and a statement goes on the next one. The end of the browser's stack and Stop are not caught.
- `error(msg)` and `warning(msg)` with one value print it as it is, so `\n` stays as two letters. `error` takes no struct. In
  `MException(id, msg)` with no more values, a `%` or a `\` is an error, since MATLAB's rule was not checked.
- `warning` does not take `'error'` or `'query'`, and gives no value.
- A handle has no `nargin` of its own, and `nargin('f')` is an error. `varargin` is `{}` when no value is left.
- A handle gives several outputs when its expression is one call, or a list such as `c{:}` or `s.a`: `f = @(x) max(x); [m, i] = f(x)`.
  MATLAB also takes the call inside brackets, `@(x) [max(x)]`, which is an error here. `f(end)` of a handle `f` is an error too.
- `a = c{:}` and `a = s.a` take the first value, as MATLAB. With no value they are an error.
- A handle, `cellfun`, `arrayfun`, `structfun` and `feval` alone on a line may call what gives no value: `f = @(x) disp(x); f(3)` and
  `arrayfun(@(k) fprintf('%d\n', k), 1:3)`. The function must give a value in every call or in none, as in MATLAB.
- `end` inside a function called in an index is the last place of that index, as MATLAB: `x(max(1, end - 2):end)`. Inside the index of
  another variable it is the end of that variable.
- `[1, 2, ]` and `{1, 2, }` take a comma at the end of a row. A comma at the start, as in `[, 1]`, is an error. MATLAB takes it.
- `if x > 2 r = 1; end` takes the statement right after the condition, and so do `elseif`, `while` and `for k = 1:3 s = s + k; end`.
  The condition is the longest expression that can be read, as in MATLAB: `if x -1 r = 1; end` tests `x - 1`. `try r = 1; catch r = 2; end`
  on one line is an error. MATLAB runs it. `switch 2 case 2 ...` on one line is an error in both.
- `0x1F` and `0b101` are integers, as MATLAB: `uint8`, or the smallest unsigned class that holds the digits written, zeros included.
  `0xFFs8` and `0x1Fu16` name the class. `1d3` is `1e3`.
- `'a':'e'` is text. Both ends are one character, and the step, if any, is a whole double: `'a':2:'k'`. A character with a number,
  as `97:'e'`, is an error, as in MATLAB. An empty end and a step `Inf` are errors here. MATLAB gives an empty text for the first and `'a'` for `'a':Inf:'e'`.
- `fprintf(1, ...)` and `fprintf(2, ...)` write to the screen, both as plain text. In MATLAB 2 is the error output. Alisti has no
  files, so any other first number is an error. `n = fprintf(...)` is an error: it gives no count.
- `<`, `<=`, `>` and `>=` of strings go by the UTF-16 codes, and the shorter of two equal starts comes first, as MATLAB. With
  `<missing>` they are false. `s{k}` of a string array is the text of string `k` as chars. `s{k} = 'xy'` is an error. MATLAB takes it.
- `func2str` leaves out the spaces. MATLAB's own spacing may differ in some releases. `str2func` text sees no variables, as in MATLAB.
- `tic` gives a `uint64`, as MATLAB: the microseconds of the page's clock. `toc(t)` takes such a value only. Browsers round this clock.
- In `x(:, 1) = v` a lone `:` is the whole side of `x`, also when that side has size 0, as MATLAB. So `x = zeros(0, 3); x(:, 1) = 5` leaves `x` 0×3.
  In a 0×0 `x`, or a new one, the `:` takes its size from `v`: `x = []; x(:, 1) = [5 6]` is 2×1. A new `x` with `x(:) = v` is a row.
- `[a, b] = f(x)` fills its outputs from left to right, as MATLAB, so `[k, x(k)] = f(x)` reads the new `k`. With an error in one output, the ones
  before it keep their new values. `[k, c{k}] = f(x)` and `[k, s(k).a] = f(x)` are errors, since MATLAB reads the old `k` there.
- A script that ends after `...` or inside `%{` is an error. In a matrix, a new line starts a new row, also after a `,`.
- `reshape` takes one `[]` in place of a size, never two.
- A function calls itself up to 100 levels deep. A handle is a level too. MATLAB's limit is 500. Calls inside
  many nested blocks and parentheses may use up the browser's stack near 75 levels, with an error of their own. The variables stay.
  A line with `( )`, `[ ]` or `{ }`, calls or handles some hundreds deep ends that stack while it is read: the error is
  `nesting`, and nothing of the script runs.
- The command line takes one line, so a block must fit on it: `for k = 1:3, disp(k), end`. Longer blocks, and statements over several lines, go in the
  Editor. MATLAB's command window waits for the `end`.
- A handle shows as it was written, `f = @(x) x.^2`. MATLAB writes `f = function_handle with value:` and its own
  spacing. `disp` and the other functions do not take a handle.
- The functions of a script are gone when it ends, and so is a handle to one of them, such as `@sq`. In MATLAB that
  handle still works.
- Stop starts the random generator over, as a new workspace. MATLAB's Ctrl+C keeps its state.
- `inv` of a matrix that is singular to the last bit gives what MATLAB gives: `1 / d` on the diagonal of a diagonal matrix, `Inf` in the
  triangle of a triangular one with a 0 on its diagonal, and all `Inf` in any other case, so `inv([1 2; 2 4])` is all `Inf`.
- `NaN` or `Inf` in a triangular matrix reaches only the values that depend on it, as MATLAB: `inv([1 NaN; 0 1])` is `[1 NaN; 0 1]` and
  `[1 NaN; 0 1] \ [1; 2]` is `[NaN; 2]`. NumPy gives `NaN` in every place. In a complex result with `NaN` in one part, the other part may be `Inf` in
  MATLAB and `NaN` in Alisti.
- `A \ b` with a square singular `A` gives Inf or NaN, without MATLAB's warning. An `A` with more rows than columns is
  solved by least squares, by QR with column pivoting. When its columns are dependent the answer is a basic one, with 0
  for each column left out, as MATLAB's: `[1 1; 1 1; 1 1] \ [1; 2; 3]` is `[2; 0]`, where `numpy.linalg.lstsq` gives the
  shortest answer, `[1; 1]`. The rank is the count of values on the diagonal of `R` above `max(size(A)) * eps * abs(R(1, 1))`.
  Where MATLAB warns "Rank deficient", the page shows a note with the rank, also when the line ends with `;`.
  `warning('off', 'all')` does not hide it. When two columns have nearly the same length the pivoting may pick
  another one than MATLAB's, and then the basic answer is another one too. A NaN or Inf in `A` gives NaN, where MATLAB's
  values depend on the place of that value: `[Inf 0; 0 1; 0 0] \ [1; 2; 3]` is `[0; 0]` there. `polyfit` with the same `x`
  more than once gives a basic answer too, `polyfit([1 1 1], [1 2 3], 1)` is `[2 0]`, where MATLAB warns and gives two huge
  values. An `A` with fewer rows than columns has many answers. Alisti gives the basic one, as MATLAB, by the same QR with column
  pivoting: `[1 2 3; 4 5 6] \ [1; 2]` has a 0 in the middle. NumPy's `lstsq` gives the shortest answer. A NaN or Inf in such an `A` gives NaN in every
  place, where MATLAB keeps the zeros. `b / A` follows the same rules.
- `A(rows, cols) = B` takes a `B` of the same shape, once the sizes of 1 are left out, or one number, as MATLAB:
  `A(1:2, 1:3) = [1 2; 3 4; 5 6]` is an error.
- `clear`, `who`, `whos` and `save` inside a function see the variables of that function, as MATLAB.
- `clear all`, `clear variables` and `clearvars` delete every variable, and `clearvars -except a b` keeps `a` and `b`,
  as MATLAB. A variable with one of these names comes first: after `variables = 1`, `clear variables` deletes only it. `clear functions`, `clear global`
  and the like delete nothing. `clear` of a name that is not in memory shows a note, where MATLAB says nothing.
  `save` with such a name stops with an error and writes no file, as MATLAB. `format compact` and `format loose` do
  nothing, since Alisti writes no blank lines. `help name` and `doc name` show `name` in the Doc tab, where MATLAB
  prints its help text.
- `interp1` has the methods `'linear'`, `'nearest'`, `'next'`, `'previous'`, `'pchip'` and `'spline'`. `v` must be a vector, and may be
  complex only with `'linear'` and three or four values. `'cubic'` and `'makima'` are errors.
- `spline(x, y)` and `pchip(x, y)` without `xq`, which give a struct in MATLAB, are errors. NaN in `y` is an error too.
- `interp2` has `'linear'` and `'nearest'`, and gives NaN outside the table. It takes no last value for the outside.
  A point on a line of the grid takes only the values on that line, as MATLAB: a NaN or Inf beside it does not reach the result.
- `interp1` takes finite sample points only, as MATLAB. An Inf or NaN among them is an error.
- In `union`, `intersect`, `setdiff` and `setxor`, letters beside numbers give letters and logical values beside numbers give numbers, as MATLAB. `ia` and `ib` are columns. The result is a row only when both values are rows, as MATLAB: `[]` is 0×0, so
  `union([], [2 1])` is a column. `setdiff` looks at its first value only. The option
  `'legacy'` is an error.
- The size of `accumarray` has two numbers. `accumarray` takes the places as a matrix, not as a cell
  array, and gives the values of a group to its function in the order they come. `sub2ind` and `ind2sub` take a size of any length: `[i, j, k] = ind2sub([2 3 4], 15)`.
- `randi` gives `lo + floor((hi - lo + 1) * rand)`, one draw of the generator for each value. A matrix fills row by row, as `rand`.
- `eps(realmax)` is 2^971, the distance to the number before it. `numpy.spacing` gives Inf there.
- `cummax` and `cummin` take real values. Of 0 and -0, which are equal, the first one stays. NumPy keeps either.
- `fzero` takes `TolX` and `Display` from `optimset`. When it finds no sign change it gives NaN, without MATLAB's message. Its flag
  is 1, -3, -4, -5 or -6. An interval whose function is NaN or Inf at one end is an error, as MATLAB.
- `ode45` and `ode23` use MATLAB's default tolerances (RelTol 1e-3, AbsTol 1e-6) and give `[t, y]`, or a struct for
  `deval` to one output. MATLAB plots with none, and Alisti asks for an output. Their roots come from Newton steps, so a step size can
  differ from MATLAB's in the last bit.
- `ode45`, `ode23` and `ode15s` stop with an error after 100000 steps. MATLAB goes on.
- The struct of `sol = ode45(...)` has MATLAB's fields. Alisti has no arrays of three dimensions, so `sol.idata.f3d` holds the stages
  of each step side by side. `deval` reads this struct only, and gives an error for a point outside the interval, as MATLAB.
- `ode15s` finds the derivatives of the function by differences, so the option `Jacobian` is an error, and so are `Mass` and `Events`. It takes real
  values and gives `[t, y]` only, with no struct for `deval`. The tolerances are MATLAB's defaults. The steps are Alisti's own, so the times in `t` differ.
- `integral2` integrates over y inside an integral over x, with MATLAB's default tolerances. `'Method'` takes MATLAB's three names, and all do the same.
- `fsolve` and `lsqcurvefit` use Levenberg-Marquardt, so they can stop at another root or minimum than MATLAB, whose default is another method.
  The flag of `fsolve` is 1, 0 or -2, and that of `lsqcurvefit` is 1, 2 or 0. `lsqcurvefit` gives 5 outputs, without the multipliers and the Jacobian.
- `linprog` and `quadprog` take at most 200 rows of constraints, and give 4 outputs, without the multipliers. The flag is 1, 0, -2 or -3, and
  -6 when `H` is not convex: `x` is then `[]`, where MATLAB gives the point where it stopped. When more than one point has the least value,
  the one given may differ from MATLAB's. `quadprog` does not use `x0`.
  For `quadprog` a direction is flat when its eigenvalue of `H` is at most `4 n eps` times the largest one. A smaller rule took
  `quadprog([1 0; 0 1e-14], [0; -1])` as having no least value. Its answer is `[0; 1e14]`.
- `odeset` and `optimset` give a struct with every field in MATLAB's documentation. Working options are `RelTol`, `AbsTol`,
  `MaxStep`, `InitialStep` and `Refine`, and `TolX`, `TolFun`, `MaxIter`, `MaxFunEvals` and `Display` (`'off'`, `'none'` or
  `'notify'`, which all write nothing). Any other option is an error. The `message` of the fourth output of `fminbnd` and
  `fminsearch` has Alisti's own words.
- `integral` and `quadgk` take complex values, complex ends and complex waypoints. When they stop before the tolerance they give the value they
  have, with a note, where MATLAB warns. `integral` goes on for up to 65536 intervals at once, a limit found by typing calls in MATLAB, so
  `integral(@(x) 1 ./ x, 0, 1)` is 73.69 in both. With `'ArrayValued'` it stops when the worst value is within the tolerance. `integral2` still gives an error there.
- `quad`, `quadl` and `quadv` ask f for the same points as MATLAB, so the second output, how many points f got, is the same. The last digits of the value can
  differ, since MATLAB multiplies and adds with one rounding (FMA). They have no trace: `[]` or 0 goes in its place. As text, f may use one name of its own: `quad('exp(t)', 0, 1)`.
- The second output of `quadgk`, the bound of the error, has only a few digits in common with MATLAB's when it is near the rounding error.
- `[p, S] = polyfit(x, y, n)` takes real values. A row of `S.R` can have the other sign in MATLAB, and `delta` of `polyval` is the same.
- `corrcoef` with `P`, `RL` and `RU` takes real values.
- `fminbnd` with the lower end above the upper one gives `[]` and the flag -2, as
  MATLAB.
- Complex numbers are NumPy's complex128. A result whose imaginary parts are all 0 becomes real after arithmetic and
  after any function, as MATLAB does after arithmetic. MATLAB keeps the result of `fft` complex; Alisti makes
  `fft([1 1])` real. `complex(a, b)` stays complex, as MATLAB. Indexes, joins and `reshape` keep a value complex.
- A complex number shows as `1 + 2i`, with the shortest exact digits of each part. MATLAB shows `1.0000 + 2.0000i`.
- `sqrt`, `log`, `log10` and `log2` of a negative number, and a negative number to a power that is not whole, are
  complex, as MATLAB (`numpy.emath`). So are `asin`, `acos` and `atanh` outside -1 to 1, `acosh` below 1 and `log1p`
  below -1. NumPy's `numpy.emath.arcsin(2)` is `pi/2 + 1.317i`; MATLAB's `asin(2)` is `pi/2 - 1.317i`, the other
  side of the cut. Alisti gives MATLAB's: it computes `numpy.arcsin(2 - 0i)`, and `acos` the same way.
  The sign of a zero does not choose the side, as MATLAB: `log(complex(-1, -0))` is `0 + pi i`, where NumPy gives `0 - pi i`.
- A complex product, quotient or power with `Inf` or `NaN` in it follows MATLAB where MATLAB's results fit one rule: a part that is 0
  stays out, so `Inf * 1i` is `0 + Inf i` and `[1i NaN] * 2` has `NaN + 0i`. A product of two values that each have a real and an
  imaginary part is the plain complex product, as NumPy's. There MATLAB's own result changes with the function (`*`, `.*`, `prod`),
  so some of those values differ. `fft` of values with `Inf` or `NaN` is NumPy's too.
- `max`, `min` and `sort` of complex values go by `abs`, then by `angle`, as MATLAB. NumPy orders them by the real
  part, then the imaginary part. Alisti's reference is built from NumPy code (`numpy.lexsort` on `numpy.abs` and
  `numpy.angle`).
- `median` of complex values sorts them by `abs`, then `angle`, as MATLAB, and takes the mean of the two middle
  ones. `var` and `std` add `abs(x - mean).^2`, so they are real. `hypot` takes the `abs` of complex values, as
  MATLAB. `find`, `any` and `all` count a complex value as not 0 when either part is not 0.
- `nthroot`, `atan2`, `fzero` and `complex(a, b)` take real numbers only, as MATLAB. `logical`, `not`, `and`, `or`
  and `xor` of a complex number are an error, as MATLAB, and so is a complex number in `if`, `&` or `~`. `<`, `>`,
  `<=` and `>=` compare the real parts, as MATLAB.
- `linspace` takes complex ends, as `numpy.linspace`. `ode45` takes a complex `y0` and a complex `f`, as MATLAB;
  `tspan` stays real. `plot(z)` draws `imag(z)` against `real(z)`, as MATLAB. `plot(x, y)` with a complex value is an
  error: MATLAB drops the imaginary parts with a warning. `scatter`, `bar`, `histogram`, sizes, counts and `a:b`
  need real values.
- `num2str(z)` and `string(z)` write a complex number as `a+bi`, each part by `num2str`'s rule, with the digits from
  `abs(z)`, as MATLAB R2026b prints it. `num2str(z)` shows the real part alone when the imaginary part is 0. With Inf
  or NaN in a part, a whole number in the other part is what `%d` writes. `num2str(z, n)` gives each part `n` digits.
  `num2str(z, format)` and a complex matrix are errors. `sprintf` and `fprintf` take the real part of a complex value,
  as MATLAB.
- `fft` and `ifft` add in another order than NumPy's pocketfft, so the last bits differ (see AUDIT). `ifft` divides
  each sum by n. `fft` of real values is conjugate symmetric value by value: its second half is the first one, conjugated.
  `fft` and `ifft` of conjugate symmetric values are real, as MATLAB, so `ifft(fft(x))` of a real `x` is real. `ifft(X, 'symmetric')`
  reads only the first half of each column or row and gives real values, as `numpy.fft.irfft`. `'nonsymmetric'` is the
  default. `fft2` and `ifft2` do the same with a whole matrix, and `ifft2(X, 'symmetric')` reads the first half of its columns.
- `eig` of a symmetric matrix gives the eigenvalues in ascending order, as MATLAB. For any other matrix the order
  can differ from MATLAB's and NumPy's (LAPACK). In `[V, D] = eig(A)` each column of `V` has length 1, as MATLAB. A
  column can differ from MATLAB's by a factor of -1, or of a complex number of size 1: Alisti makes the largest value
  of each column real and positive. In `[U, S, V] = svd(A)` the columns of `U` and `V` can differ from MATLAB's by -1
  in pairs, or by a complex number of size 1 when `A` is complex: Alisti makes the largest value of each column of
  `V` real and positive (of `U` when `A` has more columns than rows). `eig` of a Hermitian matrix gives real
  eigenvalues in ascending order, as MATLAB. `eig(A)` and `svd(A)` of a matrix with NaN or Inf are `NaN`, as MATLAB. `roots` of one is an error, and so are the vectors of `eig` and `svd`.
- `roots` gives the roots in the order of its eigenvalue steps. That is MATLAB's order in 19 of 20 polynomials typed there. The other is
  `roots([1 2i 1])`: `[-2.4142i; 0.4142i]`, as `numpy.roots`, and the reverse in MATLAB.
- `rank` and `pinv` take MATLAB's default tol, `max(size(A)) * eps(norm(A))`. `numpy.linalg.matrix_rank` takes
  `S.max() * max(M, N) * eps`, which can be up to twice as large. The singular values come from Alisti's `svd`, so one
  right at tol can fall on the other side from NumPy's. `rank` of a matrix with NaN or Inf is an
  error. `pinv` and `expm` give NaN in every place there, as MATLAB.
- `expm` follows Algorithm 5.1 of Al-Mohy and Higham (2009), as MATLAB's and SciPy's. As SciPy, it takes exact
  1-norms in place of estimates and leaves out the paper's checks on the size of `p_m(|A|)`. A triangular `A` takes the paper's Code
  Fragment 2.1, as MATLAB: after each squaring the diagonal and the line above it are written again from their
  exact formulas, so `expm([1 1e200; 0 1])` keeps `e` on its diagonal. A lower triangular `A` goes as its transpose.
  When the result has a NaN, `A` is balanced with the powers of 2 that `eig` uses, and the result is scaled back:
  `expm([0 1e300; -1e-300 0])` is right this way, as in MATLAB. When `A^6` or the sums of the
  1-norm are past the largest double, a symmetric or Hermitian `A` goes through `eig`, as `V e^D V'`. Any other `A`
  is divided by the power of 2 that brings its 1-norm below 2, and the result is squared that many times: that answer
  is right where `e^A` vanishes or overflows, and may be 0, Inf or NaN where it does not.
- `lu`, `qr` and `chol` run one fixed algorithm, so their last bits can differ from MATLAB's and NumPy's (LAPACK).
  `lu` takes the first row with the largest value as the pivot (`|re| + |im|` for complex). `qr` has LAPACK's signs,
  so the diagonal of `R` can be negative. `chol` reads one triangle of `A` and does not check the other. Not yet:
  `[Q, R, P] = qr(A)` with column pivoting, and the sparse forms of the three.
- `cond` of a matrix with NaN or Inf is `NaN`, as MATLAB. `cond(A, p)` of a singular matrix is `Inf`, as MATLAB and
  `numpy.linalg.cond`. A matrix of zeros is the exception when `p` is not 2: `cond(0, 1)` is `NaN`, as MATLAB, since the
  norm 0 multiplies the norm `Inf` of the inverse. `cond([1 2; 2 4])` is `Inf`, and MATLAB gives 4.8e16 there, where
  rounding leaves a small singular value.
- `null` and `orth` take the default tol of `rank`. Their columns come from Alisti's `svd`, so one can differ from
  MATLAB's by -1, and several by a rotation. Not yet: `null(A, 'rational')`.
- `schur` and `hess` take the steps of LAPACK, with one reflection at a time, so their last bits can differ from MATLAB's and SciPy's.
  Of a real `A`, `T` has the same blocks in the same order in almost every case, and a column of `U` can differ by -1. Of a complex `A`, each column of
  `U` can also differ by a complex number of size 1, since rounding chooses it. `schur(A, 'complex')` is MATLAB's `rsf2csf` of the real form.
- `sqrtm` and `logm` of a singular `A` depend on rounding when the eigenvalue 0 does not come out as 0: `logm(magic(4))` has other values in
  MATLAB. `logm` gives the flag 1 where no logarithm exists, as MATLAB. `[X, resnorm] = sqrtm(A)` has rounding only, so it is never the same number.
- `lsqnonneg` gives MATLAB's 6 outputs. The text of `output.message` is Alisti's. Of the options it reads `TolX`, and any other value there changes nothing.
- `save` writes a `.alt` script, not a `.mat` file, and `load` runs one. MATLAB's `load` reads `.mat` and text
  tables. A handle that kept values, as `f = @(t) a * t` made with `a = 2`, is saved as
  `feval(@(a) (@(t) a * t), 2)`, which gives a handle with the same values, in MATLAB too. `load` works on the
  command line only, since it opens a file.
- `whos` shows the bytes NumPy keeps (4 a letter for text, 1 for logical, 0 for a handle). MATLAB counts 2 bytes a
  letter for char and more for a string. A cell array counts 8 bytes a place and a struct 8 bytes a field, plus the
  bytes of every value inside. MATLAB counts about 104 bytes more for each place.
- Integers are rounded with halves away from 0 (`int8(2.5)` is `3`) and stop at the ends of their class, as MATLAB. NumPy cuts the fraction and wraps
  around. `round(single(2.5))` is `3`, as `round(2.5)`.
- An integer takes whole powers from 0 up, as MATLAB: `int8(2) ^ -1`, `int8(2) ^ 0.5` and `int8(2) ^ NaN` are errors.
  `int8(2) ^ Inf` is `127`, the end of the class.
- An integer goes with integers of its own class, or with one double number. Any other pair is an error, also logical values, letters and arrays of doubles.
  MATLAB may take some of them.
- `int64` and `uint64` are exact: the exact result is rounded once. MATLAB says it uses 80 bits, so a division may differ in rare cases.
- A single and a double give a single: the double is rounded to single first, as NumPy does with a Python number. A comparison uses the
  exact values, as MATLAB: `single(0.1) == 0.1` is `0`.
- A single or integer value cannot be complex, so `fft` of a single is an error unless its result is real. The product of matrices takes single and not integers.
- `A \ B`, `A / B` and `A ^ p` take single matrices. Alisti works in double and rounds the result once, so the last digits can differ from MATLAB's, which works
  in single. A single matrix with no inverse can give other values too: `single(magic(4)) ^ -1` has large numbers in both, but other ones. A complex result of
  singles is an error, and so is `A ^ Inf`.
- `sum` and `prod` of integers give a double, and `'native'` keeps the class. `cumsum` and `cumprod` keep it. A total that passes the end of the class stops
  there at each step. `sum` and `mean` of single are `numpy.sum` and `numpy.mean` of float32, so the last bits can differ from MATLAB's.
- `x(k) = v` keeps the class of `x`, as MATLAB: `x = 1:3; x(2) = int8(7)` stays double, and `x(2) = "5"` puts the number 5. An empty `[]` takes the
  class of `v`. The rules come from 195 calls typed in MATLAB R2026b. A complex value in an array of singles or integers is an error, and MATLAB takes it.
- A function takes single and integers where MATLAB does, and the result has the class MATLAB gives: `conv(int8([1 2]), [1 1])` is double, and
  `median(int8([1 2 4]))` is `int8`. The rules come from 16,678 calls typed in MATLAB R2026b, with `single`, `int8`, complex, logical, text and empty values in
  each place of each function, and with integers near the limits of their class (`RULES` and `LETTERS` in `src/types.js`). The class is the same in every call that Alisti takes. A single result is the
  double result rounded once, so its last digit can differ from MATLAB's in `pinv`, `polyfit`, `xcorr`, `detrend` and `rlocus`.
- `trapz`, `cumtrapz`, `cross`, `diff` and `iqr` of integers work one step at a time, as MATLAB. Each step is rounded and stops at the limits of the
  class: `cumtrapz(int8([100 120 100]))` is `[0 64 64]`. `quantile` of a class of 8 or 16 bits goes through single first.
- `gcd`, `lcm`, `kron` and the functions of sets take an integer with its own class or with doubles, and not with single, logical values or, in the sets, text.
- `gcd`, `lcm`, `bitshift` and `complex` take two values of the same size, or a number and an array. `bitand([1 2], [3; 5])` gives a matrix.
- The functions that MATLAB gives an error for an integer, such as `sqrt(int8(4))` and `inv(int8(2))`, give one here too.
- `rem(x, int8(0))` of integers is 0, as MATLAB, and a signed `bitshift` drops the bits past the class: `bitshift(int8(100), 1)` is `-56`.
- `tan`, `sinh`, `asinh`, `log2` and `log1p` of a single give the exact value rounded to single. MATLAB's value is one unit of single away in
  some cases.
- A whole number typed inside `int64( )` or `uint64( )`, alone or after a minus sign, keeps every digit, as in MATLAB:
  `int64(9007199254740993)`. Anywhere else a number is a double first, so `int64(9007199254740993 + 0)` ends in 992 in both.
- `typecast(NaN, 'uint32')` is `[0 2146959360]`. MATLAB gives `[0 4294443008]`: its `NaN` has the sign bit set, and JavaScript keeps
  one `NaN` only.
- `num2str` and `string` write a single by the rule of a double, on the double of the same value, as MATLAB R2026b prints it:
  `string(single(1e20))` is `1.000000020040877e+20`. On the page, a single shows the shortest text that gives it back.
- `'omitnan'` gives the values of NumPy's nan functions (`numpy.nansum`,
  `numpy.nanmean`, `numpy.nanvar`). Where MATLAB has its own rule, Alisti follows it: one value left gives a variance of 0, and a mean with
  nothing left is `NaN` with no imaginary part. `cumsum`, `cumprod`, `cummax` and `cummin` take `'forward'` and `'reverse'`.
- `strings`, `meshgrid` and the others give arrays of two dimensions only: `zeros(2, 3, 4)` is an error. Sizes of 1 after the second do nothing, as in `zeros(2, 3, 1)`.
- `cat(dim, A, B, ...)` takes `dim` 1 or 2, since a value here has rows and columns, and `ndims` is always 2. `find(X, n, 'last')` takes a finite count. `interp1(v, xq)` takes
  a vector `v`, and the methods of the full form.
- `s = rng` gives the settings of the generator, `Type`, `Seed` and the 625 numbers of `State`, and `rng(s)` puts them back. `rng('shuffle')` takes a seed
  from the clock. The only generator is `'twister'`, and MATLAB has others. `State` is MATLAB's after `rand` and `randi`. After `randn` and `randperm` it is
  another one, since Alisti draws them its own way. A seed that is not whole, such as `rng(1.5)`, is an error.
- The names of the operators, such as `plus` and `mtimes`, run the code of the operator, so the result and the errors are the same.
- The functions of `src/helpers.js` follow 2,228 calls typed in MATLAB R2026b. `isletter`, `isstrprop` and `isspace` go by the Unicode
  tables of the browser, so a letter that is new in Unicode can give another answer than MATLAB. A letter that takes two UTF-16 codes is none.
- `deblank`, `cellstr` and `strtok` take off or skip the white space of MATLAB, which has the codes 28 to 31 and leaves out the spaces that
  do not break a line, 160, 8199 and 8239. `deblank` and `cellstr` take off `char(0)` too.
- `eval(code)` runs the text in the variables where it stands. `return` in it ends the text only, as MATLAB. The text cannot define a function, and the
  functions `evalc` and `evalin` are not here.
- On the left, `c{1:3}`, `s.a` and `s(1:2).a` take one output for each place. The places are worked out before the call. `[c{:}] = f(x)` of a name that is not
  in memory is an error.
- `str2num(t)` runs `t` as code, as MATLAB, and gives `[]` when `t` stops with an error. `str2double` reads a number and runs nothing.
  `str2num(t, 'Evaluation', 'restricted')` is an error.
- `poly(A)` takes the eigenvalues of `A`, so its last digits are theirs. The roots go in one at a time, as MATLAB's documentation shows.
- `ndgrid` takes one or two vectors, and `cell2struct` a dim of 1 or 2. `struct2cell` of a struct array takes a column. `issorted` takes a
  dim, `'rows'` and a direction. MATLAB takes these forms with arrays of three dimensions too.
- `sort`, `sortrows` and `issorted` take `'MissingPlacement'` (`'auto'`, `'first'` or `'last'`) and `'ComparisonMethod'` (`'auto'`, `'real'` or `'abs'`).
  `max` and `min` take `'ComparisonMethod'`. The rules come from calls typed in MATLAB R2026b.

A new function takes its MATLAB name and the result of its NumPy twin. When NumPy has no twin (`nthroot`), the test
uses the exact value. [`ROADMAP.md`](ROADMAP.md) has the plan for what comes next.

## Files

All of Alisti's JavaScript is written here, with no libraries. Some functions follow published algorithms or open
source code: fdlibm, glibc, NumPy, LAPACK and EISPACK. [`REFERENCES.md`](REFERENCES.md) lists every source, its
license and where Alisti uses it. [`INSTALL.md`](INSTALL.md) shows how to run Alisti offline.

| Path                          | What it has                                                        |
|-------------------------------|--------------------------------------------------------------------|
| `src/literal.js`              | Reads and writes numbers                                           |
| `src/arithmetic.js`           | `+ - * / ^`, as NumPy `float64`                                    |
| `src/functions.js`            | `sin`, `log`, `nthroot`, `mod`, `gcd` and the others, `pi Inf NaN` |
| `src/matrix.js`               | Matrices: joins, broadcasting, `'`, `*` (Dot2), `:`, `linspace`    |
| `src/data.js`                 | `sum`, `var`, `max`, `sort`, `trapz`, `mode`, `unique`, `cov`...       |
| `src/text.js`                 | `sprintf` with MATLAB's rules, `num2str`, `str2double`, `short`    |
| `src/random.js`               | Mersenne Twister, as `numpy.random.RandomState`, and `randperm`    |
| `src/syntax.js`               | Text to tokens to tree, with `[ ; ]`, `{ }`, `s.a`, `:`, `end`, `x(i) =` |
| `src/workspace.js`            | Variables in one `ArrayBuffer`: 8 bytes a number, 4 a letter       |
| `src/cell.js`                | `cell`, `cellfun`, `num2cell`, `struct`, `fieldnames`, `rmfield`...   |
| `src/strings.js`              | `strsplit`, `strrep`, `strcmp`, `contains`, `mat2str`, `isequal`, `class`... |
| `src/fuzzy.js`                | `trimf`, `gaussmf`, `defuzz`, `mamfis`, `addRule`, `evalfis`, `gensurf`... |
| `src/special.js`              | `gamma`, `gammaln`, `beta`, `erf`, `erfc`, `erfinv` of one number   |
| `src/numbers.js`              | Their calls, and `factorial`, `nchoosek`, `primes`, `factor`, `perms` |
| `src/engine.js`               | Runs one statement: indexes, handles, `plot`, `dot`, `kron`...     |
| `src/program.js`              | Runs a script: `if`, `for`, `while`, `try`, and functions at its end |
| `src/complex.js`              | Complex arithmetic and functions, as NumPy's `complex128`          |
| `src/numeric.js`              | `polyfit`, `interp1`, `conv`, `conv2`, `filter`, LU, QR, `fzero`   |
| `src/solve.js`                | `integral`, `quadgk`, `quad`, `quadl`, `quadv`, `fminbnd`, `fminsearch`, `ode45`, `ode23`, `deval`, `odeset`, `optimset`, the options of `fzero` |
| `src/interp.js`               | `spline`, `pchip`, `interp2`, `histcounts`, the methods of `interp1` |
| `src/sets.js`                 | `union`, `ismember`, `accumarray`, `sortrows`, `flip`, `randi`, `magic`, `eps`... |
| `src/helpers.js`              | `plus`, `colon`, `count`, `strtok`, `cell2mat`, `getfield`, `issorted`, `ndgrid`, `poly`... |
| `src/stats.js`                | `quantile`, `skewness`, `movmean`, `zscore`, `normcdf`, `norminv`, `tcdf`, `binopdf`... |
| `src/signal.js`               | `polyder`, `deconv`, `residue`, `gradient`, `del2`, `fft2`, `xcorr`, `butter`, `freqz`, `filtfilt`... |
| `src/control.js`              | `tf`, `ss`, `feedback`, `step`, `lsim`, `bode`, `nyquist`, `rlocus`, `margin`, `c2d`... |
| `src/pattern.js`              | `regexp`, `regexprep`, `sscanf`, `split`, `join`, `extractBetween`, `pad`... |
| `src/types.js`                | `single`, `int8` to `uint64`, `cast`, `typecast`, `idivide`, `intmax`, and their arithmetic |
| `src/plots.js`                | `pie`, `fplot`, `boxplot`, `patch`, `xticks`, `yyaxis`...             |
| `src/optim.js`                | `integral2`, `ode15s`, `fsolve`, `lsqcurvefit`, `lsqnonneg`, `linprog`, `quadprog` |
| `src/schur.js`                | `schur`, `hess`, `sqrtm`, `logm`, `rref`                           |
| `src/language.js`             | `error`, `warning`, `assert`, `nargin`, `feval`, `func2str`, `tic`, `toc`... |
| `src/fourier.js`              | `fft` and `ifft`: mixed radix and Bluestein                        |
| `src/eigen.js`                | `eig`, `roots`, `svd`, `norm(A)`: Jacobi, Francis QR, `hqr2`       |
| `src/linalg.js`               | `rank`, `pinv`, `expm`, `A^p`, `lu`, `qr`, `chol`, `cond`, `null`, `orth` |
| `src/bits.js`                 | `bitand`, `bitshift`, `dec2bin`, `hex2dec`: whole numbers as 64 bits |
| `src/figure.js`               | Ticks, line styles, histogram bins, colors, 3-D view, contours |
| `src/axes.js`                 | The open figures, what each axes holds, and the ends and the ticks of an axis |
| `src/handles.js`              | The objects of plots, as `h = plot(y)`: their properties, `get`, `set`, `findobj`, `delete` |
| `src/layout.js`               | Where each panel of the page is: groups of tabs, splits, hidden panels |
| `src/session.js`              | A session as JSON: layout, variables, plots and Editor files, and the check of a file that is opened |
| `src/calculator.js`           | The RPN calculator: its stack, the keys, undo and how a number shows |
| `../_data/alisti_calculator.yml` | The keys of the calculator, in the order of the screen         |
| `tests/<name>.test.js`        | Battery of cases for `src/<name>.js`                               |
| `tests/<name>.json`           | Output of the battery, made by `run_js.py`                         |
| `tests/run_all.py`            | Runs what a change reaches: batteries, tests and the audit         |
| `tests/record.json`           | Which tests passed, with which files and seeds, made by `run_all.py` |
| `tests/test_<name>.py`        | Computes each case of `<name>.json` with NumPy and compares        |
| `tests/oracle.py`             | Reference parser and evaluator: each line computed with NumPy      |
| `tests/exact.py`              | Exact value of each function, from mpmath and checked by MPFR      |
| `tests/printf.py`             | MATLAB's `sprintf` and `num2str` over Python's `%` operator        |
| `tests/numeric_ref.py`        | The steps of `numeric.js` again, in Python doubles                 |
| `tests/layout_ref.py`         | `layout.js` again in Python, with exact fractions for the sizes     |
| `tests/session_ref.py`        | `session.js` again in Python, written from its rules               |
| `tests/fourier_ref.py`        | The steps of `fourier.js` again, in Python doubles                 |
| `tests/eigen_ref.py`          | The steps of `eigen.js` again, in Python doubles                   |
| `tests/linalg_ref.py`         | The steps of `linalg.js` again, in Python doubles                  |
| `tests/fuzzy_ref.py`          | Fuzzy logic on NumPy arrays, a whole vector at a time              |
| `tests/numbers_ref.py`        | Exact special functions, and whole numbers by Python and GMP       |
| `tests/solve_ref.py`          | The steps of `solve.js` again, in Python doubles                   |
| `tests/interp_ref.py`         | The steps of `interp.js` again, in Python doubles or in fractions  |
| `tests/sets_ref.py`           | The functions of `sets.js` with NumPy                              |
| `tests/helpers_ref.py`        | The functions of `helpers.js` in Python, with NumPy and `re`       |
| `tests/stats_ref.py`          | Quantiles and moments with NumPy, and exact distributions          |
| `tests/signal_ref.py`         | Polynomials, filters and spectra, with NumPy or step by step       |
| `tests/control_ref.py`        | The steps of `control.js` again, in Python doubles                 |
| `tests/pattern_ref.py`        | Regular expressions through a parser of its own and Python's `re`  |
| `tests/plots_ref.py`          | What each statement of `plots.js` gives to the page, with NumPy    |
| `tests/optim_ref.py`          | The steps of `optim.js` again, in Python doubles                   |
| `tests/schur_ref.py`          | The steps of `schur.js` again, in Python doubles                   |
| `tests/types_ref.py`          | Integers with Python's whole numbers and fractions, single with NumPy's float32 |
| `tests/language_ref.py`       | The functions of `language.js` in Python                           |
| `tests/audit.py`              | Writes `AUDIT.md`                                                  |
| `AUDIT.md`                    | Every case where Alisti and NumPy differ, against the exact value  |
| `examples/<area>/*.alt`       | Example scripts for the Editor tab, one folder per area            |
| `../_data/alisti_colors.json` | The palettes of the Colors menu: the page, the lines and the color map |
| `tests/colors.test.js`        | Battery for these palettes, with what the engine reads and draws in each |
| `../_data/alisti_doc.json`    | The Doc tab: syntax, every function, examples and their results    |
| `tests/doc.py`                | Writes the result of each Doc example into `alisti_doc.json`       |

The page loads `src/*.js` in the order above. The command line itself is `assets/js/pages/alisti.js`. It sends
each line and script to a Web Worker, `assets/js/pages/alisti-worker.js`, which loads the same files and holds the
workspace. Values cross between them through `pack` and `unpack` in `matrix.js`.

## Tests

Every function in `src/` has a battery. Results must be the same double as NumPy, bit for bit. The exception is
the transcendental functions (`sin`, `log`, `tanh`...): no standard fixes their last bit, and the browser and NumPy
use different math libraries. They may differ by 1 ULP, and `tanh` by 2. Today only `tanh` differs. Alisti has its own
`tanh` (`src/special.js`), since `Math.tanh` is 2 ULP from the exact value in 1 case in 200. Alisti's and NumPy's are
each within 1 ULP of the exact value. `test_functions.py` checks Alisti's against NumPy, against the exact value and
against the same steps in Python (`numeric_ref.tanh1`), bit for bit.

`linspace` and `a:s:b` must give MATLAB's doubles: `ranges.test.js` runs the 806 calls of `matlab_ranges.json`, which were typed in
MATLAB R2026b, and `test_ranges.py` compares every value. `test_matrix.py` checks the same rule, written again in `oracle.py`, in random
lines: each value of a range must be within 1 ULP of the exact `a + k * s` (fractions), and `linspace` within 1 ULP of `numpy.linspace`.
`values.test.js` and `test_values.py` do the same for the other functions whose rule is MATLAB's own: 7578 sources of
`matlab_values.json`, for `mod`, `rem`, `gradient`, `polyval`, `inv`, `cond`, `histcounts`, `lsim`, `regexp`, `rand`, the count of `linspace`, a `for` over a range, the values with `Inf` and
`NaN`, and the sizes and classes of `[ ]` with empty pieces, `find`, `diff`, `conv`, `mode`, `median`, `freqz`, `xcorr` and `strrep`, and 360 lines with the forms of the language, such as `x(floor(end / 2))`, `'a':'e'` and `0x1F`. The second list of that file has 11538 calls with `single`, integer, complex, logical, text and empty values in each place of a function, with `switch`, `sscanf`, a value put in an array of another class or in an empty one, `schur`, `sqrtm`, `logm`, `lsqnonneg`, `quadgk`, `quad`, `del2`, `filter`, the errors of `polyfit`, `sort` and `issorted` with their options, `rng` and `eval`, and there the class and the size of the result must be MATLAB's too. `refused.test.js` and `test_refused.py` check the other side: the 4173 sources of `matlab_refused.json` ended in an error in MATLAB R2026b, and each must end in an error in Alisti.
`sweep.test.js` and `test_sweep.py` put odd values in each place of each function: an empty matrix, `NaN`, text, a cell array, a handle, a `single`, a complex number. It also has matrices with `NaN` and `Inf` in `inv`, `^`, `\` and `/`. It has integers near the limits of their class too. The 37,725 lines must give the value or the error of the Python reference.
Matrices are checked as 2-D NumPy arrays, value by value
and shape by shape. `oracle.py` reads each line with a parser of its own (precedence climbing, where `syntax.js`
uses recursive descent), and `test_syntax.py` checks it against Python's own parser on the lines both can read.

`A * B` has no repeatable NumPy value: `numpy.matmul` uses BLAS. Alisti uses Dot2 (Ogita, Rump and Oishi, 2005),
which keeps the rounding error of every product and sum. `test_matrix.py` repeats Dot2 step by step in Python and
checks each value against the exact dot product (fractions): it must be within 1 ULP wherever the sum does not
cancel almost completely. `AUDIT.md` lists every value where `numpy.matmul` gives another double.

`rand` must give the same doubles as `numpy.random.RandomState`, filled by columns, and `randn` within 2 ULP (it uses `log`).
`figure.js` has no NumPy twin for its axes. `test_figure.py` checks that each step is 1, 2 or 5 times a power of
ten, the ticks cover the data and each label reads back as its tick. Line styles such as `'--o'` are checked against a second parser written in
Python. `histogram` must give the edges of MATLAB's rule, written again in `numeric_ref.py`, and the counts of `numpy.histogram` on
those edges, bit for bit. The color map, the color
index of a value and the color limits must match the same steps in NumPy, bit for bit. `sind` and `cosd` must be
exact at multiples of 90 degrees and within the ULPs of `test_functions.py` of `np.sin` and `np.cos` elsewhere, and
`viewmtx` must be made from them bit for bit. The lines and filled regions of `contour` and `contourf` come from
marching squares. `test_figure.py` runs the same steps in Python and checks every point, bit for bit, and `test_values.py` compares `C` with what MATLAB printed for 259 calls. Their levels
are checked by `test_engine.py`, against the ticks of the axis. The maps `gray`, `hot`, `jet` and `cool` and the colors of
`shading interp` must match the same maps built with NumPy, bit for bit. `test_colors.py` checks each palette of the Colors menu.
The text must have a contrast of 7:1 with the page, the panels and the menus, every other color that writes text 4.5:1, and the lines of a plot 3:1. The 3 colors of the lines must stay apart for people who see no
red, no green or no blue. The lightness of the color map must go one way only. The color map and the colors that a script reads must match NumPy, bit for bit, in each palette. `test_engine.py` checks what `errorbar`, `area` (against
`numpy.cumsum`) and `polarplot` draw.

`axes.js` keeps the open figures twice: in the worker, for `r = xlim` and the others, and in the page, which draws. `axes_ref.py` is a second
implementation in Python, written from the calls typed in MATLAB. `axes.test.js` runs 8,089 sessions of plots, changes and reads, and `test_axes.py` compares every value,
every error and the figures that stay open. It checks that the ends of 4,324 ranges hold the data, that the ticks go up inside them, and that no end goes out
by more than a quarter. Then the figures go to a new workspace, as the page sends them to a new worker, and every read must give the same there.
`test_values.py` compares 798 of the calls with what MATLAB printed, and `test_refused.py` 21 that MATLAB refuses.

The objects of plots (`handles.js`) have no NumPy twin either. `handles_ref.py` is a second implementation in Python, written from 1,740 calls typed in MATLAB. `handles.test.js` runs
12,323 sessions that make, read, change and delete objects, and `test_handles.py` compares every value, every error and the figures that stay open. Every fifth session also compares the text that each object shows on the command line. In each session a second set of figures takes
only what the lines send, as the page does, and must end equal to the first. `test_values.py` compares 1,188 of the calls with what MATLAB printed, and `test_refused.py` 117 that MATLAB refuses.

The bit functions (`bitand`, `bitor`, `bitxor`, `bitshift`) must give NumPy's `uint64` operators, and `dec2bin`,
`dec2hex`, `bin2dec` and `hex2dec` must give `numpy.binary_repr`, `numpy.base_repr` and Python's `int(text, base)`.
`bits.test.js` has 9,409 cases for `test_bits.py`: every pair of edge values (0, 1, 2^32, 2^53 - 1, 2^53, a fraction,
a negative number, NaN, Inf), shifts from -70 to 70, and texts that are not digits.
`randperm` must give `numpy.random.permutation` on the same generator, plus 1.

`nthroot` has no NumPy twin. `test_functions.py` checks it against the exact value (`exact.py`): for a whole `n` it
must be that value rounded once, for other `n` within 1 ULP. `hypot` follows glibc's steps, as `numpy.hypot` does,
bit for bit; in a few cases that is 1 ULP from the exact value (`AUDIT.md` counts them).
`mod` and `rem` must give `numpy.mod` and `numpy.fmod` with MATLAB's two rules on top (`numeric_ref.mod`), and `sign` and `fix`
`numpy.sign` and `numpy.trunc`, bit for bit. `gcd` and `lcm` must give the exact value, rounded once.

`fliplr`, `flipud`, `circshift`, `horzcat`, `vertcat`, `meshgrid`, `logspace`, `cross`, `kron`, `trace`, `diag`,
`triu` and `tril` are checked by `test_engine.py` against `numpy.fliplr`, `flipud`, `roll`, `concatenate`,
`meshgrid`, `logspace`, `cross`, `kron`, `trace`, `diag`, `triu` and `tril`, bit for bit, by hand and in random lines. `dot` is checked against the same Dot2 steps in Python.

`src/complex.js` is checked by `test_complex.py` against NumPy's complex128, bit for bit: `+ - * /`, `^`, `sqrt`,
`exp`, `log`, `sin` and the others on every pair of special values (0, -0, Inf, NaN, huge, tiny) and at random.
NumPy multiplies with a fused multiply-add (FMA) in its vector loops, so Alisti does too, with an FMA written in
software and checked against C's `fma`. `abs` is NumPy's own formula, and the others are glibc's `csqrt`, `cexp`,
`clog`, `ccosh`, `casin`, `catanh`... step by step. `expm1` is NumPy's own formula. NumPy's `log1p` of a complex value loses
every digit of the real part when `abs(1 + z)` is near 1. Alisti adds the parts exactly there, and 4,482 values are within 2 ULP of
the exact ones. `sum`, `prod`,
`mean`, `cumsum`, `cumprod` and `diff` of complex matrices follow NumPy's order of operations, including where NumPy
multiplies with FMA and where it does not. `max`, `min` and `sort` are checked against `oracle.py`, which orders the
values with `numpy.lexsort`.

`det`, `inv`, `A \ b` and `b / A` of complex matrices run LU and Householder QR on complex values, mirrored in
`numeric_ref.py` bit for bit, and `test_numeric.py` checks them against the exact value in Gaussian rationals. So
do `polyfit` (by the normal equations) and `conv` of complex values. `polyval`, `interp1` and `filter` of complex
values follow NumPy's steps (`numpy.polyval`, `numpy.interp`), bit for bit.

`linspace` of complex ends runs `numpy.linspace`'s steps on complex128 (Smith's division, NumPy's fused complex
product), and `test_engine.py` checks it against `numpy.linspace` bit for bit. `ode45` with complex values carries
the real and imaginary parts apart through the same steps, and takes NumPy's `abs` of each pair for the error, so a
real problem keeps its bits. `numeric_ref.py` mirrors it, and `test_numeric.py` checks it against the true solution.

`eig`, `svd` and `roots` of complex matrices run their own algorithms, mirrored in `eigen_ref.py`. A Hermitian
matrix goes through complex Jacobi rotations. Any other goes through balancing, Householder reduction to Hessenberg
form and single shift QR, as LAPACK's `zlahqr`, with the eigenvectors from the triangular Schur form, as `ztrevc`.
`svd` is one-sided Jacobi on complex columns. `test_eigen.py` checks them as the real ones, with mpmath's `eighe`
and `svd_c` as the exact values and `U' U = I` taken as the conjugate transpose.

`src/fourier.js` and `src/eigen.js` have no repeatable NumPy value (pocketfft and LAPACK). As with `numeric.js`,
`fourier_ref.py` and `eigen_ref.py` run the same steps in Python, which must give the same bits. Then
`test_fourier.py` checks each transform against the exact DFT (mpmath), within a few eps times the size of the input
per level of the split. `ifft` of conjugate symmetric values and `ifft(X, 'symmetric')` are checked against
`numpy.fft.irfft`, and must be real. `test_eigen.py` checks the eigenvalues of symmetric matrices and the singular values against
the exact ones, the eigenvalues of other matrices and `roots` by their backward error (each one exact for a matrix
within a few eps of `A`), and `[V, D]` by `A V = V D` and `V' V = I` for a symmetric `A`. For any other `A` each
column must be an eigenvector of the balanced matrix within a few eps, as LAPACK's are. A matrix whose largest value is
below 2^-300 is first scaled up by two powers of 2. One whose largest value is 2^459 or more is scaled down until that
value is just under 2^459 and no further, as LAPACK's `dgeev` does, so the smaller values of the same matrix stay:
`eig([1 1e250; 1e-100 1])` is `[1e75; -1e75]`. A value that this scale takes below the smallest double is lost, in
LAPACK too: `eig([1 1e308; 1e-320 1])` is `[1; 1]`, where the exact values are 1.000001 and 0.999999. The last two
eigenvalues of a block take a scale of their own when the block is below 2^-480, so `eig([1e300 1 0; 0 2 3; 0 4 5])`
gives -0.2749 and 7.2749 beside 1e300. `test_eigen.py` checks 13 matrices of this kind against the exact eigenvalues
(mpmath), each within 64 eps of its own size. The scale of a row in the balancing stays inside 2^-970 to 2^970, as
LAPACK's `dgebal` keeps it. `[U, S, V]` must give
`U' U = I`, `V' V = I` and `U S V' = A`. Both also compare with NumPy.

`src/data.js` (`sum`, `mean`, `var`, `max`, `sort`, `find`, `trapz`...) is checked by `test_data.py` against the
NumPy function of the same job, bit for bit. Sums add in NumPy's own order (pairwise, in blocks of 8 and 128), because
another order can give another double. Where MATLAB has a rule NumPy lacks, the reference is built from NumPy code:
the index of `max` and `min`, the empty `max` of an empty lane, and `find`, which counts down the columns.
`cumtrapz` takes the steps of SciPy's `cumulative_trapezoid` on NumPy. `mode` is checked against `numpy.unique` with
counts, and `unique` against `numpy.unique(A(:), return_index=True, return_inverse=True, equal_nan=False)`. `unique`
of complex values and strings, and with `'rows'` or `'last'`, is checked against a stable `numpy.lexsort` on the same
order; rows of numbers without `NaN` also against `numpy.unique(A, axis=0)`. `cov` and
`corrcoef` take the steps of `numpy.cov` and `numpy.corrcoef`, with each sum of products by Dot2 in place of BLAS, as
`A * B`. `AUDIT.md` compares them with `numpy.cov` and `numpy.corrcoef` themselves. Its lines are in two batteries, `data.test.js` and
`datawords.test.js`, so that no file of results passes 50 MB.

`src/linalg.js` gives the bits of `linalg_ref.py`, which runs the same steps in Python. `test_linalg.py` then checks
`rank` against the count of exact singular values (mpmath) above tol, and `pinv` against the exact pseudo-inverse,
within 16 k eps (s1 / sr). NumPy has no `expm`, so `expm` is checked against mpmath's: the relative error in the
1-norm must be at most 16 n u max(1, ||A||_1), u = 2^-53. A matrix far from normal can have a larger condition
number than `||A||`: such a case passes if it is within 16 n u times its exact condition number. `test_linalg.py`
also checks that each Padé degree (3, 5, 7, 9 and 13) is taken, and the constants of the paper against their
exact values. 497 triangular matrices, 134 of them with values past 1e60, have their diagonal within 2 ULP of `e^a`
(4 for complex), the line above it within 8 ULP of the exact value (16 for complex), and zeros on the other side. One
matrix is known to give NaN: the complex symmetric `[-1e200+1e200i 1e200; 1e200 -1e200+1e200i]`, where SciPy and MATLAB give NaN too.

The rest of `linalg.js` is checked against exact values too, in fractions or with mpmath. `A^p` of a whole p must be
within (p - 1) u |A|^p, value by value (twice that for complex). `A^p` of other p and `s^A` have a bound from the
condition of the eigenvectors and the slope of the function. When the eigenvectors are too few, `A^p` is checked against
the exact power, worked out with 400 digits, within what one rounding of `A` can change. Other cases with a zero or repeated
eigenvalue have only the check of the bits. `L * U` must give `P * A`, `Q * R` must give `A`, `Q' * Q` the identity and `R' * R` the matrix
of `chol`, each within a few eps. The diagonal of `R` must have the signs of `numpy.linalg.qr`. When `chol` stops at
column p, the exact smallest eigenvalue of that block must not be clearly above 0. `cond` is checked against the exact
singular values or the exact inverse. `null` and `orth` must have orthonormal columns, as many as `rank` says.

`src/schur.js` gives the bits of `schur_ref.py`, which runs the same steps in Python, in 5492 cases. `test_schur.py` then checks each
result by what it must be. `U` and `P` must be orthonormal, `U * T * U'` must give `A`, and `T` must have the form of a Schur matrix. `sqrtm` and
`logm` must be near the exact matrix, worked out with mpmath in 90 digits, and `rref` near the one worked out in fractions. SciPy gives the same
matrices in most cases. The others differ by signs or by the order of close eigenvalues.

`src/text.js` is checked by `test_text.py` against `printf.py`: Python's `%` operator, with MATLAB's rules for
`sprintf` written on top, the layouts of `num2str` and `int2str` for a matrix, and a regular expression
with `float()` for `double` of a text. For `str2double`, `printf.py` reads the text piece by piece. The rules come from MATLAB R2026b: `test_values.py` compares Alisti with what MATLAB printed for
2,256 calls of `sprintf`, `num2str`, `string` and `mat2str`. JavaScript's `toFixed` rounds ties up and stops at 1e21, so
`text.js` takes the exact decimal value of each double from `BigInt` and rounds it once, ties to even, as C does.
Text and strings sit in Memory as NumPy keeps them: a char array as `numpy.array(text, dtype='<U1')`, 4 bytes a
letter, and a string array as `dtype='<Uk'`, k the longest string. A logical value takes 1 byte, as `numpy.bool_`.
`test_workspace.py` compares every byte. A cell array sits as a NumPy `object` array, 8 bytes a place, and a struct as a
NumPy structured array with an `object` in each field. Each 8 bytes are the address of the value, which has a block of
its own. The test follows each address and compares the bytes it finds.

`cell.test.js` runs sessions with cell arrays and structs, by hand and at random. `oracle.py` runs them again with
`object` arrays and Python dicts. `test_cell.py` checks that each line gives the same value or the same error, and
that the code `save` writes gives each variable back.

`strings.test.js` calls each text function with every kind of value in each place, and 6000 times with random text.
`test_strings.py` checks each result, or error, against Python's `str` methods and `re`. It also checks 37 results printed in
MATLAB's documentation, all 65536 letters of `upper` and `lower`, and that the text of `mat2str(A, 17)` gives A back, a zero with the sign +.

`fuzzy.test.js` builds 500 random fuzzy systems, line by line, and calls every function with every kind of value.
`fuzzy_ref.py` works them out again on NumPy arrays. Every system must agree bit for bit, with curved sets
too. A direct call of `gaussmf`, `sigmf` and the like goes through `exp` and may differ by 2 ULP. Systems with
straight sets are also checked against exact fractions, and the tipper of MATLAB's documentation against the results
printed there.

`numbers.test.js` runs the special functions on 10000 numbers over their whole range, and every function with every kind of
value. `test_numbers.py` compares them with the exact value: `gamma`, `beta` and `erf` within 1 ULP, or 2 for
`gammaln`, `erfc` and `erfinv`. `erfinv` ends with a Newton step on `erf`, which is up to 1 ULP off itself. `beta` with z + w above 1000 has a wider bound, which grows with the exponent. Whole numbers must be
exact. It also checks 29 results printed in MATLAB's documentation.

`program.test.js` runs whole scripts with `if`, `for`, `while`, `break`, handles and functions, by hand and at
random. `oracle.py` runs each one again with a program runner of its own. `test_program.py` checks that the same
statements ran, each gave the same value as NumPy, the same error stopped the script on the same line, and the
variables at the end are the same. A statement that ends with `;` keeps its value in the log for its first 20 runs.
After that only its text is compared, so the log stays small. A value sent to the worker and back must be the same, bit for bit.

`src/numeric.js` has two checks in `test_numeric.py`. `polyval` and `interp1` must give the doubles of
`numpy.polyval` and `numpy.interp`, with MATLAB's value where a step has `Inf` or `NaN`. The others have no repeatable NumPy value (BLAS and LAPACK), or no NumPy
function at all (`filter`, `fzero`). Alisti runs one fixed algorithm for each, and `numeric_ref.py` runs
the same steps in Python, which must give the same bits. Then each result is checked against the exact value:
`conv` and `conv2` within 1 ULP, `det`, `inv` and `A \ b` within a bound set by the condition number of `A`, least squares
against the exact solution in fractions, the 2-norm within 1 ULP, and `fzero` within 4 eps of the true root. `AUDIT.md` compares the error of each side for `det`, `inv`, `A \ b` and `conv`.
A least squares answer with dependent columns has three checks more, on 715 systems: it uses no more columns than `numpy.linalg.matrix_rank`, its
residual is the one of `numpy.linalg.lstsq`, and its values are those of `numpy.linalg.lstsq` on the columns it picked. 289 of the systems have
dependent columns and 156 have values far from 1, up to 2^±1000. `scipy.linalg.qr` with pivoting picks the same columns in 967 answers.

`solve.test.js` runs `integral`, `quadgk`, `quad`, `quadl`, `quadv`, `fzero`, `fminbnd`, `fminsearch`, `ode45`, `ode23` and `deval` line by line. `solve_ref.py` takes the same steps
in Python and must give the same bits. `test_solve.py` also checks each
result against the exact answer, and against the numbers printed in MATLAB's documentation: the values, the steps of
`ode45` and `ode23`, and the iterations of `fminbnd` and `fminsearch`.

`sets.test.js` runs 24865 lines with sets of numbers, texts, complex values and rows, groups, indexes, turns and random whole
numbers. `sets_ref.py` takes them to NumPy (`isin`, `unique`, `lexsort`, `bincount`, `ravel_multi_index`, `rot90`, `spacing`) and the results must
be the same, bit for bit. `test_sets.py` also compares the sets with `numpy.union1d` and the like and with Python's own sets, takes each
result back from its places, and checks the sums of 29 magic squares.

`helpers.test.js` runs 6851 sessions: odd values in each place of the 59 functions, and random numbers, texts, cells and structs in all of them.
`helpers_ref.py` gives the same values in Python. `test_helpers.py` also checks each name of an operator against the operator, `cell2mat` against
`numpy.block`, the letters of `isstrprop` against Python's `unicodedata`, and `poly` against the exact coefficients, worked out with fractions.

`stats.test.js` runs 5795 cases. Quantiles (`numpy.quantile` with `method='hazen'`), moments, moving means and z-scores must be NumPy's, bit for
bit. The distributions are checked against the exact value, from mpmath at 400 bits and checked by MPFR or SciPy: `normpdf` and `normcdf` within
4 ULP and `norminv` within 3, over the whole range. `tcdf`, `binopdf` and `poisspdf` go through `exp`, so their error grows with the size
of the exponent: up to 8 ULP and 3 more for each unit of `log(p)`, or 16 and 4 for `tcdf`. SciPy's own functions must agree as well.

`signal.test.js` runs 18065 lines. `polyder`, `polyint`, `deconv`, `fftshift` and `unwrap` must be NumPy's, bit for bit. `gradient` must give MATLAB's rule, written in `signal_ref.py` and checked against MATLAB by `test_values.py`. It is
`numpy.gradient` where the points are 1 apart. `del2` of `a x^2 + b y^2` must be `(a + b) / 2` in every place, bit for bit. The others take
the same steps in `signal_ref.py`, with the same bits, and these values are checked again: `fft2`, `xcorr` and the windows against NumPy, `butter`,
`freqz`, `filtfilt` and `detrend` against SciPy, within 1e-11 of the largest value or less. The coefficients of `butter` must be within 1e-12 of the
exact ones, from mpmath. The fractions of `residue` must give `b / a` back: 99 points in 100 within 1e-6 and the others within 10%. The others
are poles that come three times or sit close together, which lose digits in `roots`.

`control.test.js` runs 5403 lines, most of them on 160 random systems. `control_ref.py` takes the same steps, with the same bits. The angles
and the dB of `bode`, `margin` and `freqz` go through the browser's `atan2` and `log10`. They are the same doubles too, in three seeds. The same values are
checked again: `step`, `impulse`, `c2d` and `feedback` against the exact value, from mpmath with 300 bits, and `lsim` against SciPy. 9 in 10 of them are
within 1e-10 of the largest value, and 1e-8 for `c2d`. At the crossings of `margin` the gain must be 1 or the angle 180, and a grid of 20000 frequencies must
show no smaller margin. Every point of `rlocus` must be a root of its polynomial.

`optim.test.js` runs 16449 lines. `optim_ref.py` takes the same steps, with the same bits. SciPy, which uses other methods, checks the results again.
500 answers of `lsqnonneg` must be those of SciPy's `nnls`. 500 random linear programs must have the outcome and the least value of its HiGHS solver. At the answers of 500 quadratic programs, the constraints must hold and
the active ones must balance the slope, which only happens at the minimum. `integral2` must be within its tolerance of the exact value. `ode15s` must be within 40 times
its tolerance of the true solution, and is 8 times at most. Two stiff problems are compared with `Radau`. 750 fits are compared with `numpy.linalg.lstsq`, `lsq_linear` and `least_squares`.

`plots.test.js` runs 10322 lines, and `plots_ref.py` gives what each one draws. The slices of a pie are checked again with exact fractions, the quartiles of a
box with `numpy.interp`, stacked bars with sums, and the points of `fplot` against NumPy's functions. How the page draws them is checked by eye.

`types.test.js` runs 39017 lines and 17 scripts: each kind of value in each place of each function and operator, and random values close to the ends of each class.
`types_ref.py` works out integers with Python's whole numbers and fractions, and single with NumPy's float32. The results and the errors must be the same. Conversions
and arithmetic are checked again with NumPy's own integers, and the functions of single must be within 4 ULP of single from NumPy's. The largest distance is 1.
12 results are those that MATLAB's documentation prints.

`pattern.test.js` runs 22823 lines, 7500 of them with random expressions and 3000 with random formats of `sscanf`. `pattern_ref.py` reads each expression with its own parser and gives it to Python's
`re`, which is another engine than the browser's. The random ones that mean the same in both languages also go to `re` as they are written. `sscanf` is
checked with `int` and `float`, and the other functions with Python's text methods. 22 results are those that MATLAB's documentation prints.

`language.test.js` runs lines and 4465 scripts with `try`, `error`, `varargin` and the rest, 400 of them random blocks inside blocks, 400 with random lists of outputs and 1200 that put values in empty arrays. `language_ref.py`
and `oracle.py` run them with Python's own exceptions: the same statements, the same errors with the same texts, and the same variables at
the end. A clock with fixed steps takes the place of the real one for `tic` and `toc`.

`interp.test.js` runs 2560 sessions with `spline`, `pchip`, `interp1`, `interp2`, `histcounts`, `conv` with a shape, `cummax`, `arrayfun`,
`structfun` and cell arrays of text. `interp_ref.py` takes the same steps in Python and must give the same bits. It then runs with
`Fraction` in place of doubles, so `test_interp.py` has the exact curve, and SciPy's `CubicSpline`, `PchipInterpolator` and
`RegularGridInterpolator` must agree as well. `histcounts` must give the counts of `numpy.histogram` on the edges of MATLAB's rule. `sind`, `cosd` and `tand` are checked
against the exact value in `test_functions.py`, within 1 ULP, or 2 for `tand`.

Every battery of lines compares each value with `oracle.py`. The reference follows each value: it knows which
functions made it, in its own line or in an earlier line that made a variable it reads. A value may differ only when
one of them has no single right answer: the transcendental functions, `randn`, the special functions and the
distributions (`INEXACT` in `oracle.py`). Such a value may differ by 2 ULP, or by 32 after a distribution. `binopdf` and `poisspdf` of
values near 1e-124 come from `exp` of about -285, so `sweep.test.js` lets these two differ by up to 1,000. Every other
value must be the same double. In three seeds that is 1,252,996 values, and none differs. Of the 380,030 values after an
inexact function, 105 differ, by 2 ULP at most. Of the 1,848 after a distribution, 555 differ, by 242 ULP at most.

An error must have the same code as the reference. For 349 of the 398 codes that the batteries reach, the message
must also name the same function or operator. The other 49 show a size or a piece of the line, which `oracle.py`
does not build. `test_engine.py` has 34 lines with the column where the mark of the error goes.

`x ^ 2` is `x * x` and `x ^ 0.5` is `sqrt(x)`, both exact. Every other power is C's `pow`. Chromium does this, and
`arithmetic.js` and `numeric_ref.power` write the rule down, so both sides take the same steps. glibc's `pow(x, 2)`
is 1 ULP from `x * x` for some `x`, and `numpy.power` changes its rule with the shape of the exponent.

`matlab.test.js` has 113 lines that were run in MATLAB R2026b. Each has the result MATLAB showed, typed by hand in
`test_matlab.py`. Alisti must give the same in 111. The other 2 are known differences, each with its finding in
`full-revision-1.md`. They must still differ: when a fix makes one agree, the test fails until the row is moved, so
the list cannot go stale.

`test_page.py` checks the page itself. It builds the site with Jekyll, serves it from this machine and opens the
page of Alisti in headless Chromium. It types lines and reads what the page shows: results, errors, the rows of
Memory, the plots, and the commands that the worker runs (`clc`, `clear`, `clearvars`, `doc`, `format`, `help`, `save`,
`who`, `whos`), also inside a function of a script run from the Editor. It also checks what the page does with
`figure(n)`, `close(n)`, `clf` and `hold`, the data of a plot, Tab, a file with CRLF, the Share link and three session
files. The page has no header and no footer of the site, and Focus hides the title and its links. The Colors menu must change the page, the plots already drawn, those behind another tab and what a script reads, and the choice must be there after a reload. The calculator must open from the line under `help` and from the menu, fit a phone with every key in sight, take a keyboard, copy and paste, use Memory through STO and RCL, and keep its stack after a reload. No script of the page may fail. `load` opens the file window of the browser, so it is not typed.

Each JSON file says what it was made from. `made_from` is the SHA-256 of the page of its battery: `harness.js`, the battery, and the files
of `src/` that it needs (for `colors`, `doc` and `program`, also the palettes, the Doc tab or the examples). `seed` is the seed of
its random cases. A test refuses a file made from other code, from another seed or with cases missing, so a battery that
died cannot pass. A battery needs the files it names, the ones these name, and so on. The page has only those, so a change in any
other file cannot change its result, and the result stays valid. 16 of the 48 batteries do without the engine, and `layout.js`,
`session.js` and `calculator.js` reach only their own battery. A battery that reads a file that is not on its page stops, and so does one
where a file changes the module of another. `test_run.py` checks both.

`run_all.py` runs the batteries and the tests that a change reaches, then the audit. It keeps, in `tests/.passed.json`, the SHA-256 of
every file that each test read when it passed. A test whose files are the same is skipped. That file belongs to one
computer and is not committed, and without it everything runs.

`tests/record.json` is the part that is committed. For each test it has the files it read, one SHA-256 of them all and the seeds it passed
with. `run_all.py --check` compares it with the files, in seconds, and GitHub runs that after each push
(`.github/workflows/alisti-tests.yml`). It runs no test. It says if one was forgotten.

`floors.json` has the number of cases each check saw. A check that
sees fewer fails. `ALISTI_FLOORS=write` writes the file again after a battery changes, and the diff shows what
changed. `run_js.py --seed 777` writes the batteries of another seed to `tests/seed-777/`, which is not committed,
and `ALISTI_SEED=777` makes the tests read them, with half of each floor. Every limit of the tests was set from
three seeds: the one of the repository, 777 and 31337. All 49 tests pass with the first one, and the 47 that read a battery of their own name
pass with each. The largest batteries, `matrix` and
`complex`, need more than 1.1 GB of memory and ran here under a cap of 3 GB. Each test ran under 1.5 GB.

Why each result differs from NumPy, with the source code and the standards behind it, is written as comments
in `src/arithmetic.js` (`pow`), `src/functions.js` (`round`, `nthroot`), `src/special.js` (`tanh`) and `src/complex.js` (`hypot`).

[`AUDIT.md`](AUDIT.md) lists every case where Alisti and NumPy give different doubles. For each one it shows the
exact value, from mpmath at 400 bits, and which side gives it correctly rounded. Every exact value is checked by a
second library, MPFR (through gmpy2), which proves that it rounds each function correctly. When the two give
another double, the tests stop. Its last section, Lines and scripts, has every value of a line or a script that is
not the double of the reference.

```sh
python3 alisti/tests/run_all.py                 # what a change reaches, with the three seeds
python3 alisti/tests/run_all.py --seeds 20261211    # with the seed of the repository only
python3 alisti/tests/run_all.py --list          # only says what would run
python3 alisti/tests/run_all.py --all           # everything
python3 alisti/tests/run_all.py --check         # runs nothing, says if everything ran with the present files

python3 alisti/tests/run_js.py fuzzy            # one battery in headless Chromium, writes tests/fuzzy.json
                                                # (in parts of about 4 MB, to keep memory low)
python3 -m unittest discover -s alisti/tests -p test_fuzzy.py    # compares its cases with NumPy
python3 alisti/tests/audit.py                   # writes AUDIT.md

python3 alisti/tests/run_js.py --seed 777 fuzzy # the same battery with other random cases, into tests/seed-777/
ALISTI_SEED=777 python3 -m unittest discover -s alisti/tests -p test_fuzzy.py
```

Needs `chromium`, Python 3, NumPy, SciPy, mpmath and gmpy2 (`pip install numpy scipy mpmath gmpy2`), and `jekyll` for
`test_page.py`. After any change in `src/`, in `harness.js` or in a battery, run `run_all.py` and commit the
files it writes: the JSON files, `record.json` and `AUDIT.md`.

A new example `examples/<area>/foo.alt` needs its name under its area in `examples` in `_data/i18n.yml`, in English
and Portuguese.
`test_program.py` runs every example as a whole script against NumPy and checks that it draws a plot. Comments in examples are
in English. The peaks that `materials/xrd.alt` finds are checked against `scipy.signal.find_peaks` when SciPy is installed.

The Doc tab comes from `_data/alisti_doc.json`, in English. `doc.test.js` runs each of its examples as a script, and
`test_doc.py` checks it against NumPy as it checks a program. It also checks that every function, constant, keyword
and command has an entry, and that the result shown under each example is the one its run gives. After changing an
example or the engine, run `run_js.py doc` and then `doc.py`, which writes the new results into the JSON.

The layout of the page is plain data: a tree of splits with a group of tabs in each leaf, and the list of hidden
panels (`src/layout.js`). Its sizes are whole numbers, so every result is exact. NumPy has nothing like it, so
`layout_ref.py` is a second implementation in Python, with exact fractions for the sizes. `layout.test.js` runs 1,100
random runs of moves, hides, shows, new sizes, shared plots and ready arrangements, and cleans 909 trees that hold
anything, as a file could. `test_layout.py` checks every state against the reference, and that no state breaks the
rules of a layout: a panel is in one place only, no group is empty but the one for plots, and no step loses a panel.
Plots shared one way and then another must end as if shared the second way at once, so they keep their room.
`assets/js/pages/alisti-screen.js` draws the layout and has the Screen menu. It has no battery: the preview board
shows it.

A session of the page is JSON (`src/session.js`): the layout, the variables as the code that `save` writes, the
plots and the Editor files. `encode` writes each value of a plot so that it comes back bit for bit, NaN, Inf, -0
and arrays of one type too. `check` reads a session that came from a file, which may hold anything. Outside titles,
labels and legends, every text of a plot must be a word with no quote, slash or semicolon, so a file cannot carry CSS
or a link into the page. The variables are code, and `check` takes it only when every statement is `name = value`, so
a session from someone else cannot draw, print, loop or start a download when it opens. When one of them stops at
an error, the page says its line. `check` also looks at the shape of each axes: its series, each with a kind, and
the parts the page reads before it draws. `session_ref.py` is a second
implementation in Python. `session.test.js` has 3,142 cases: values through JSON and back, sessions as the page
writes them, sessions with parts changed and data that is no session. `test_session.py` also checks that every
session `check` takes holds only such words, and that `check` takes its own result as it is.
The calculator (`src/calculator.js`) uses the functions of the command line, so a key gives the same double as the line. NumPy has
no stack, so `test_calculator.py` has the calculator again in Python, with the values from the references of the other
tests. `calculator.test.js` has 9,567 cases: 4,410 sessions with 28,758 keys in all, 4,641 numbers as the display writes
them, and stacks kept in the browser and opened again, some of them damaged. After each key, the stack, the number being
typed, the angle and the message must match.

`assets/js/pages/alisti-profiles.js` has the Profiles window, which keeps up to 20 sessions by name in the
browser. `tools/make-demo.py` records the GIF at the top of this file: it types a session on the page in headless
Chromium (command line, Memory, an error, a plot, the Doc, a script and five examples in the Editor, the Screen menu,
the Colors menu, Focus, a profile), takes each frame, and ffmpeg makes the GIF and an MP4, in English and in Portuguese. On the page, each of the 211 example scripts was run, saved in a profile, cleared and opened again. 210 gave
the same variables, the same SVG of every plot and the same layout, and saved again as the same JSON.
`numerical/single_sum` passes the limit of 5 MB: Alisti says so and does not save it. Two things do not come back.
The addresses in the Memory tab are new, since the variables are made again. The sign bit of a NaN is not kept, since
`save` writes NaN.

The PDF of a plot comes from `assets/js/pages/alisti-pdf.js`. It reads the plot's SVG in the page and writes PDF
paths and text in the standard PDF fonts, Helvetica and Courier, so the letters differ a little from the page's.
These fonts have the letters of Windows-1252 only: any other letter, as Greek or Cyrillic, comes out as `?`. The
clip of each axes is kept, the circle of polar axes too. A coordinate past ±32767 is cut there, and a point that
is not a number breaks its line.

A new function needs an entry in `_data/alisti_doc.json`, with at least one example.

A new module `src/foo.js` needs `tests/foo.test.js`, `tests/test_foo.py` and its name in `SOURCES` in `run_js.py` and
in `_includes/apps/alisti.html`.

## License

BSD-2-Clause, as the rest of the site code: [`assets/LICENSE`](../assets/LICENSE), except four files.
`src/complex.js` follows the GNU C Library step by step, so it is LGPL-2.1-or-later, as glibc: [`LICENSE.LGPL-2.1`](LICENSE.LGPL-2.1).
`src/special.js` follows fdlibm and FreeBSD's `b_tgamma.c`, so it is under Sun's notice and BSD-3-Clause. Both notices are in
the file. `src/fourier.js` has two functions of fdlibm, the sine and cosine polynomials, and keeps Sun's notice next to them.
`src/schur.js` and `tests/schur_ref.py` follow LAPACK, so they are under its notice (BSD-3-Clause) too. It is in both files.

The example scripts in `examples/` are BSD-2-Clause too, so you can change them and use them in your own work.

The sine and cosine kernels in `src/fourier.js` come from fdlibm and keep its notice there. See
[`REFERENCES.md`](REFERENCES.md) for the license of each source.
