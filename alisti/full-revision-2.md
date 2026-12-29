# Alisti: full revision 2

## 1. What was done

Revision 1 checked Alisti against NumPy. Since then the rule changed: where the choice is a convention, Alisti follows MATLAB, and NumPy checks the numeric values. Revision 2 asks one question of every function: does the same line give the same answer in MATLAB?

Each line ran twice, once in MATLAB R2026b (MATLAB Online) and once in the engine of Alisti at commit `ae7ccb6`. A script compared the class, the size and the values of every answer. Two numbers count as the same when they differ by less than 1e-9 of their size. A smaller difference is counted as "last bits". Nothing was fixed. The findings go on from number 265, after the last one of revision 1.

Six sets of lines were measured, 26,520 lines in all.

| Set | What it holds | Lines |
|---|---|---|
| A | Every example of the Doc tab | 963 |
| B | 299 functions of the Doc tab, each called with 28 kinds of value in each of its first three places | 19,450 |
| C | Lines of the language written by hand: operators, indexing, empties, classes, text, numbers to text, arrays, numerical methods, control flow, errors | 3,258 |
| D | The same 299 functions asked for two and for three outputs | 598 |
| E | Printed text: `disp`, `fprintf`, `format` and the echo of a value | 125 |
| F | 43 plot functions, each called with 23 kinds of value in each place (accepted or refused) | 2,126 |

The 28 kinds of set B are `[]`, `zeros(0,3)`, `zeros(1,0)`, `5`, `-2.5`, `NaN`, `Inf`, a row, a column, a matrix, a row with `NaN`, `true`, `[true false]`, `'a'`, `'abc'`, `"abc"`, two cell arrays, `int8(5)`, `single(2.5)`, `1+2i`, `@sin`, a struct, `''`, a string array, `0`, `-1` and `[0 0 0]`. Each call also ran with no value and with one value too many.

### How MATLAB was run

The lines were typed in the command window of MATLAB Online, in groups of 20 to 40. A short loop, typed once, ran each line inside `try`, and printed the class, the size and `mat2str(v, 17)` or `jsonencode(v)` of the answer, or the identifier and the text of the error. Figures stayed invisible. Nothing was saved in MATLAB Drive and no file was made there. Only what MATLAB printed was read.

This MATLAB has the Control System, Curve Fitting, Optimization, Signal Processing, Statistics and Machine Learning and Symbolic Math toolboxes. It does not have the Fuzzy Logic Toolbox.

### Model and configuration

| Item | Value |
|---|---|
| Model | Claude Fable 5.2 (`claude-fable-5-2`), one session, no subagents |
| Harness | Claude Code 2.1.358, command line, auto permission mode |
| Effort and thinking | Effort level `high`, adaptive thinking |
| Context | The session was summarized more than once during the review, when its context filled up |
| Tools | MATLAB R2026b (MATLAB Online) through a headless Chromium, and `probe.py` for the engine of Alisti |

Tokens, from the start of the review (2026-12-26 17:07 UTC) to the writing of this report (2026-12-26 19:10 UTC). They come from the usage that Claude Code records for each answer of the model, each answer counted once.

| | Answers | Input, not cached | Written to the cache | Read from the cache | Output |
|---|---|---|---|---|---|
| Main session | 100 | 200 | 519,042 | 23,802,815 | 210,592 |

### What could not be measured

- Fuzzy: 29 examples and every fuzzy function need the Fuzzy Logic Toolbox. They are not verified.
- 7 examples of the Doc tab define a function in the script. The command window cannot do that. They did not run.
- 19 examples ran with no error on both sides, and their values are too long for one line of the command window (plots and long arrays). Only "runs or stops" was compared.
- 9 answers of sets B and D were cut by the command window even alone. They are counted as not compared.
- Objects (`tf`, `ss`, `MException`) cannot be printed by the loop. The `tf` results were compared apart, through `tfdata` (section 3).
- MATLAB itself never ended on 6 calls of `fplot` with a range of three values or more, and once on `residue`. Each was stopped with Ctrl+C. One of them froze the page of MATLAB Online, which was opened again.
- The layout of a printed number is Alisti's own. It was not compared. See finding 300.

## 2. The results in numbers

| Set | Lines | Same | Last bits | Error in both | MATLAB answers, Alisti stops | Alisti answers, MATLAB stops | Different answer | Not compared |
|---|---|---|---|---|---|---|---|---|
| A | 963 | 797 | 70 | 0 | 0 | 0 | 41 | 55 |
| B | 19,450 | 6,438 | 214 | 10,312 | 1,845 | 342 | 291 | 8 |
| C | 3,258 | 2,333 | 37 | 321 | 472 | 10 | 85 | 0 |
| D | 598 | 55 | 0 | 505 | 30 | 0 | 7 | 1 |
| F | 2,126 | 360 | | 1,328 | 407 | 25 | | 6 |

How to read the columns:
- "Alisti answers, MATLAB stops" breaks the promise that code written in Alisti runs in MATLAB. These are the forms to remove.
- "Different answer" is a script that runs in both and gives another result. These come first.
- "MATLAB answers, Alisti stops" does not break the promise. It is a form Alisti does not have yet.

Of the 41 different answers of set A, 26 are not differences: 9 are the `MException` object (the class agrees), 9 are `tf` and `ss` objects (compared apart, all agree), 6 are random numbers after `rng` (finding 277) and 2 are `tic` and `toc`. 15 examples differ for real, in `sscanf`, `roots`, `gradient`, `eig` (2), `svd`, `null` (2), `orth`, `fsolve`, `lsqcurvefit`, `optimset`, `freqz`, `lsim` and `margin`. Of the 291 of set B, 88 are objects and 30 are random numbers, so 173 differ for real.

"Last bits" holds 321 lines. In set A, 11 of the 70 pass 1e-13 of the value. They are solvers, ODE solvers and integrals, which stop at their own tolerance, and values next to zero. The other 59 are below that.

## 3. What was checked and found right

- 867 of the 882 examples of the Doc tab that could be compared give MATLAB's answer.
- No line stopped Alisti with an internal error, and none hung it, in 26,520 lines.
- Set C by part. "Agree" counts the same answer, the last bits, and an error in both.

| Part of set C | Lines | Agree | Different answer | Alisti stops | MATLAB stops |
|---|---|---|---|---|---|
| Operators, precedence, colon, joining, classes, empties, reductions, sort, sets | 744 | 631 | 5 | 103 | 5 |
| Numbers to text and back, conversions, `is...` tests | 447 | 385 | 8 | 53 | 1 |
| `sprintf`, text, `regexp`, cells, structs | 650 | 510 | 17 | 123 | 0 |
| Arrays, linear algebra, polynomials, interpolation, integrals, solvers | 594 | 467 | 14 | 110 | 3 |
| Statements: indexing, assignment, deletion, growth, `if`, `while`, `for`, `switch`, `try`, errors | 841 | 698 | 41 | 83 | 1 |

- Precedence agrees in every line tried, among them `-2^2`, `2^-1^2`, `1:3'`, `[1 -1]`, `[1 - 1]`, `~x == 0` and `1 +-+ 1`. Both refuse `[1 2 3](2)`, `2x`, `a += 1`, `!0`, `5 != 5` and `[1,,2]`.
- `sprintf`: 152 of 178 lines agree. `regexp` and `regexprep`: 67 of 77.
- `tf` algebra: 19 of 23 results have MATLAB's numerator, denominator and sample time, among them `feedback`, `series`, `parallel`, `c2d` (zoh and tustin), `tf(ss(...))` and `+`, `*`, `/` of systems. One differs (finding 276) and three forms are missing (finding 296).
- `fprintf` prints the same text in every form both accept.
- `rand` and `randi` give MATLAB's numbers for a row or a column after `rng(s)` with `s` from 1 up.

## 4. Findings

Classes: **V** a different value, **R** Alisti takes what MATLAB refuses, **S** the shape or class of a result, **M** a form or a function MATLAB has and Alisti lacks, **N** a note with no change proposed.

### 4.1 Different values

**265. V. `gradient` with uneven spacing.** MATLAB divides the difference of the two neighbours by the distance between them. Alisti uses NumPy's second order formula. `gradient([0 1 9], [0 1 3])` is `[1 3 4]` in MATLAB and `[1 2 4]` in Alisti. `gradient([1 2 3], [0 1 3])` is 0.6667 against 0.8333 in the middle. With even spacing the two agree. `gradient([1 2 4], Inf)` is `NaN` in MATLAB and `0` in Alisti.

**266. V. `mod` and `rem` with a divisor that is not whole.** MATLAB gives an exact 0 when `x/y` is within rounding of a whole number. `mod(0.3, 0.1)` and `rem(0.3, 0.1)` are `0` in MATLAB and `0.09999999999999998` in Alisti.

**267. V. `histcounts` picks other bins.** `histcounts([1 2 2 3 5], 3)` has the edges `[1 2.4 3.8 5.2]` in MATLAB and `[1 2.33 3.67 5]` in Alisti. With no count MATLAB makes 5 bins of width 1 from 0.5, and Alisti makes 10. The counts differ too. `histogram` draws with the same rule, so the plot differs.

**268. V. `lsim` holds a step.** For an input that jumps, MATLAB holds the value between samples. Alisti joins the samples with a line. `lsim(tf(1, [1 1]), [0 1 1 1], 0:3)` is `[0; 0; 0.632; 0.865]` in MATLAB and `[0; 0.368; 0.767; 0.914]` in Alisti.

**269. V. `sprintf` and `fprintf` use their values by other rules.**
- An empty value keeps its place in MATLAB. `sprintf('[%s]', '')` is `[]` there and `[` in Alisti. `sprintf('%s = %g', [], 0.5)` is ` = 0.5` there and `5.000000e-01 = ` in Alisti. `sprintf('%d %d', [], 5)` is ` 5` against `5 `.
- A row of numbers under `%s` is one text in MATLAB. `sprintf('%s = %g', [1 2 3], 0.5)` has 9 letters there and 12 in Alisti, which takes one number for each mark.
- `%d`, `%i` and `%x` of 2^64 or more, and of `uint64` at its top, switch to `%e` in MATLAB (`1.844674e+19`). Alisti writes every digit.
- `%05s` pads with zeros in MATLAB (`0000a`) and with spaces in Alisti.
- A wrong escape ends the text in MATLAB: `sprintf('\q')`, `'\xZ'` and `'\8'` are empty there. Alisti keeps the letters. `'\1234'` is one letter in MATLAB and two in Alisti.

**270. V. `num2str` and `string` of large numbers.** `num2str(1e16)` is `1e+16` in MATLAB and 17 digits in Alisti. `num2str(1e20)` and `string(1e16)` differ the same way. `num2str(pi, '%10.4f')` is `3.1416` in MATLAB, which cuts the spaces in front, and has 10 letters in Alisti.

**271. V. `mat2str`.** `mat2str([1+2i 3])` is `[1+2i 3]` in MATLAB and `[1+2i 3+0i]` in Alisti. `mat2str(-0)` is `0` against `-0`. `mat2str(5, 'class')` is `double(5)` against `5`. This joins finding 261.

**272. V. `roots` of complex coefficients comes in another order.** `roots([1 2i 1])` is `[0.4142i; -2.4142i]` in MATLAB and the reverse in Alisti.

**273. V. Singular matrices.** `inv([1 2; 2 4])` is all `Inf` in MATLAB and `[-Inf Inf; Inf -Inf]` in Alisti. `inv(zeros(2))` is `[Inf 0; 0 Inf]` against `[NaN NaN; NaN Inf]`. `zeros(2) \ [1; 2]` is `[Inf; NaN]` against `[NaN; Inf]`. `cond(0, 1)` is `NaN` against `Inf`. `cond([1 2; 2 4])` is 4.8e16 against `Inf`, and `rank([1 2; 2 4], 1e-20)` is 2 against 1, since Alisti finds an exact zero where MATLAB keeps the rounding.

**274. V. `Inf` and `NaN` inside a function.** This widens finding 254.
- `polyval([1 0 -1], Inf)` is `Inf` in MATLAB and `NaN` in Alisti.
- `linspace(0, Inf, 3)` is `[0 Inf Inf]` against `[NaN Inf Inf]`. `linspace(-realmax, realmax, 3)` is `[-realmax 0 realmax]` against `[NaN Inf realmax]`. `linspace(Inf, 1, 5)` starts with `Inf` in MATLAB and with `NaN` in Alisti. `logspace` with such ends differs too.
- `beta(Inf, 3)` and `poisspdf(Inf, 2)` are `NaN` in MATLAB and `0` in Alisti. `binopdf(0:4, Inf, 0.5)` starts with 0 in MATLAB and is all `NaN` in Alisti.
- `evalfr(tf(1, [1 1]), Inf)` is `0` in MATLAB and `NaN` in Alisti. `trapz(Inf, [1 2i 3])` is `Inf + Inf i` against `NaN`.
- A `NaN` in a complex result has the imaginary part 0 in MATLAB and `NaN` in Alisti: `asin([1 NaN 3])`, `acos([1 NaN 3])`, `ifft2([1 NaN 3])`, `evalfr(sys, NaN)`.

**275. V. `atanh` below -1 lands on the other side of the cut.** `atanh(-2.5)` is `-0.4236 - 1.5708i` in MATLAB and `-0.4236 + 1.5708i` in Alisti, as NumPy.

**276. V. Small ones.**
- `typecast(NaN, 'uint32')` is `[0 4294443008]` in MATLAB and `[0 2146959360]` in Alisti: the sign bit of `NaN`.
- `int64(9007199254740993)` keeps its value in MATLAB. Alisti reads the number as a double first and gives ...992.
- `tf(1, [1 1]) - tf(1, [1 1])` is `0 / 1` in MATLAB and `[0 0 0] / [1 2 1]` in Alisti.
- `regexp('ab', '(a)|(b)', 'tokens')` is `{ {'a'}, {'b'} }` in MATLAB. Alisti adds an empty text for the group that did not match. The third output of `regexp` with no option differs too.
- `residue([-12; 8], [-4; -2], 0)` returns a polynomial of 2 values in MATLAB and 3 in Alisti.
- `quadprog([1 2; 3 4], [-2 -6], A, b)`, with an `H` that is not symmetric, gives a point in MATLAB and `[]` in Alisti.

**277. V and N. Random numbers.** `rand` and `randi` use the same generator as MATLAB, and two conventions differ.
- `rng(0)` is seed 5489 in MATLAB, so `rng(0); rand` is 0.8147 there and 0.5488 in Alisti. A new session starts the same way. `rng('default')` is missing (finding 104).
- A matrix fills by columns in MATLAB and by rows in Alisti. `rng(1); rand(2, 3)` has the same six numbers in another order.
- `randn` and `randperm` use other methods in MATLAB, which its documents do not give in enough detail to follow. They stay as they are.

**277a. N. Values that differ and should stay.**
- `a:s:b` and `linspace`: the last bit of some values (README). `(0:0.1:0.3) == [0 0.1 0.2 0.3]` is `[1 1 0 1]` in MATLAB and `[1 1 1 0]` in Alisti. See decision R2.
- The sign of the vectors of `eig`, `svd`, `null` and `orth` (9 lines). Both are right.
- `step`, `impulse` and `rlocus` with no time or gain choose another grid. For `tf(10, [1 2 10])`, `step` has 127 points in MATLAB and `impulse` 139. Alisti has 201 in both. `step(sys, 1)` has 101 against 201. `rlocus(tf(1, [1 3 2 0]))` has 56 gains against 226. The values agree where the times meet.
- `margin(tf(4, [1 3 3 1]))` gives a gain margin of 2.0000004 in MATLAB and exactly 2 in Alisti, which is the true value. The other three outputs differ from the sixth digit on, the same way.
- `tan`, `sinh`, `asinh`, `log2` and `log1p` of a `single` differ by one unit of `single`. Alisti gives the rounded exact value.
- `fsolve` and `lsqcurvefit` stop at other points on two examples: `fsolve(@(x) x^2 + 1, 1)`, which has no root, ends at 0 in MATLAB and at 3e-9 in Alisti, and the fit of example 779 agrees to 5 digits.
- `sscanf` returns another text in its third output when the format stops matching.
- The order of the fields of `optimset` and `odeset`.

### 4.2 Alisti takes what MATLAB refuses

These widen finding 32 with measured lists. Decision D2 of revision 1 already says to keep only the forms that run in MATLAB.

**278. R. A logical value where MATLAB wants a double or a single.** 102 functions, 229 calls. `sin(true)` is 0.8415 in Alisti and an error in MATLAB ("Argument must be double or single"). The functions: `sin`, `cos`, `tan`, `sind`, `cosd`, `tand`, `deg2rad`, `rad2deg`, `asin`, `acos`, `atan`, `atan2`, `sinh`, `cosh`, `tanh`, `asinh`, `acosh`, `atanh`, `exp`, `expm1`, `log`, `log10`, `log2`, `log1p`, `sqrt`, `nthroot`, `round`, `hypot`, `eps`, `gamma`, `gammaln`, `beta`, `erf`, `erfc`, `erfinv`, `factorial`, `isprime`, `randperm`, `circshift`, `sort`, `sortrows`, `zscore`, `normpdf`, `norminv`, `char`, `num2str`, `pad`, `join`, `sscanf`, `extractBefore`, `extractAfter`, `cell`, `MException`, `bitshift`, `dec2bin`, `dec2hex`, `polyval`, `residue`, `interp1`, `spline`, `pchip`, `interp2`, `det`, `inv`, `norm`, `eig`, `svd`, `rank`, `pinv`, `expm`, `lu`, `qr`, `chol`, `cond`, `null`, `orth`, `fzero`, `fsolve`, `fminbnd`, `fminsearch`, `quadprog`, `optimset`, `integral`, `ode45`, `ode23`, `butter`, `freqz`, `filtfilt`, `xcorr`, `hann`, `hamming`, `detrend`, `unwrap`, `tf`, `ss`, `feedback`, `series`, `parallel`, `evalfr`, `c2d`, `step`, `impulse`.

**279. R. Text as numbers in the functions of a real number.** 24 functions, 69 calls. `sin('a')` is a number in Alisti and an error in MATLAB. README says today that these functions take a row of char as codes. In MATLAB that is true of `mod`, `any`, `diff` and `sum`, and false for these: `sin`, `cos`, `tan`, `asin`, `acos`, `atan`, `sinh`, `cosh`, `tanh`, `asinh`, `acosh`, `atanh`, `exp`, `expm1`, `log`, `log10`, `log2`, `log1p`, `sqrt`, `round`, `max`, `min`, `num2str`, `optimset`. `max(x, 'abc')` and `min(x, 'abc')` compare with the codes in Alisti, and MATLAB reads the text as an option and stops (finding 263).

**280. R. Lines of the language.**
- `[true 'a']` and `['' true]` join in Alisti. `[1 'a']` joins in both. MATLAB cannot convert a logical to char, and `char(true)` is an error there too.
- `"a" == 1` and `"1" == 1` give a value in Alisti. MATLAB does not compare a string with a number.
- `zeros([2; 3])` works in Alisti. MATLAB wants a row.

**281. R. Other values MATLAB refuses.**
- `nthroot(-27, n)` with an `n` that is not an odd whole number is `NaN` in Alisti and an error in MATLAB (10 calls).
- `filter(b, NaN, x)` and `filter(b, Inf, x)` give `NaN` in Alisti.
- `polyint` of a column, `cond(zeros(0,3), 1)`, `tf` with a column for the numerator or the denominator (4 calls), `trapz(x, y, 1)` with a `y` that has one row.
- `MException(id, '%s', v)` with a `v` that is not one value (11 calls).
- `optimset('TolX', v)` takes any `v`. MATLAB wants a real number that is not negative (16 calls).
- `round(x, n)`, `eps(x)`, `factorial`, `isprime`, `randperm`, `circshift`, `sort(x, true)`, `sortrows(x, true)`, `num2str(pi, true)`, `dec2bin(5, true)` with a logical: inside the list of finding 278.

**282. R. Plots.** 25 calls. `rlim([8 11])` and `thetalim([0 90])` work on plain axes in Alisti. MATLAB wants polar axes. `view(true, 20)`, `pie(true)`, `text(true, 5, 'top')`, `xticks([1 2; 3 4])`, `xticklabels(true)`, `xline(true)`, `patch(x, y, true)`, `boxplot(true)`, `stairs(0:5, '')` and `contour(Z, [1 2; 3 4])` draw in Alisti and stop in MATLAB.

### 4.3 The shape or the class of a result

**283. S. Empty results.**
- `find(0)` and `[r, c] = find(0)` are 0×0 in MATLAB and 1×0 in Alisti.
- `diff` of one value is 0×0 in MATLAB and 0×1 in Alisti (20 calls).
- `movmean(5, 3, 'Endpoints', 'discard')` is 1×0 against 0×1.
- `extractBetween` with no match is 0×1 against 0×0.
- `conv(zeros(1,0), [1 -1])` is `[0 0]` in MATLAB and empty in Alisti. `conv2` with an empty side returns zeros of the size of the other side (10 calls).
- `trapz([])` is `0` (finding 27).

**284. S. Joining empties.** `size([zeros(0,3); zeros(0,3)])` is `[0 3]` in MATLAB and `[0 0]` in Alisti. The same for `[zeros(0,3), zeros(0,2)]` (0×5), `[zeros(3,0); zeros(2,0)]` (5×0) and `[zeros(3,0), zeros(2,0)]`. `class([[] true])` is `double` in MATLAB and `logical` in Alisti.

**285. S. A logical array stays logical.** `median`, `mode`, `roots`, `primes`, `meshgrid` and `accumarray(..., @max)` of logical values give a logical in MATLAB and a double in Alisti. `class(median([true false true]))` is `logical` there.

**286. S. Row or column.** `freqz(b, a, w)` with a row of frequencies returns a row in MATLAB and a column in Alisti. `xcorr(5, [1 2 0 0])` is a column in MATLAB and a row in Alisti (7 calls).

**287. S. A string among the values makes a string.** `strrep('abc', "b", 'X')` is the string `"aXc"` in MATLAB and a row of char in Alisti.

### 4.4 Forms MATLAB has and Alisti lacks

None of these breaks a script written in Alisti. They show how far a script written for MATLAB gets.

**288. M. `single` and integer values.** 128 functions stop with them, 370 calls. `sind(single(2.5))`, `median(int8([1 2]))`, `norm(single([3 4]))` and `linspace(single(0), 1, 3)` have an answer in MATLAB. The functions: `sind`, `cosd`, `tand`, `deg2rad`, `rad2deg`, `nthroot`, `round`, `gcd`, `lcm`, `gamma`, `gammaln`, `beta`, `erf`, `erfc`, `erfinv`, `factorial`, `nchoosek`, `primes`, `isprime`, `factor`, `perms`, `angle`, `complex`, `randperm`, `randi`, `linspace`, `logspace`, `meshgrid`, `diag`, `triu`, `tril`, `magic`, `sub2ind`, `ind2sub`, `median`, `var`, `std`, `sortrows`, `diff`, `trapz`, `cumtrapz`, `mode`, `cov`, `corrcoef`, `histcounts`, `accumarray`, `quantile`, `prctile`, `iqr`, `skewness`, `kurtosis`, `zscore`, `movmean`, `ismember`, `union`, `intersect`, `setdiff`, `setxor`, `normpdf`, `normcdf`, `norminv`, `tcdf`, `binopdf`, `poisspdf`, `str2double`, `upper`, `lower`, `pad`, `strcat`, `strrep`, `strcmp`, `strcmpi`, `strncmp`, `strfind`, `sscanf`, `extractBefore`, `extractAfter`, `arrayfun`, `typecast`, `polyval`, `roots`, `polyfit`, `polyder`, `polyint`, `deconv`, `residue`, `gradient`, `interp1`, `spline`, `pchip`, `conv`, `conv2`, `filter`, `det`, `inv`, `norm`, `kron`, `trace`, `eig`, `svd`, `rank`, `pinv`, `expm`, `lu`, `qr`, `chol`, `cond`, `null`, `orth`, `fft`, `optimset`, `odeset`, `butter`, `freqz`, `filtfilt`, `xcorr`, `hann`, `hamming`, `fft2`, `ifft2`, `fftshift`, `ifftshift`, `detrend`, `unwrap`, `tf`, `step`, `impulse`, `rlocus`.

**289. M. Text as numbers where MATLAB takes it.** 73 functions, 272 calls. `mean('ab')` is 97.5 in MATLAB, and `mode('aab')` and `'a':'e'` work there. The functions: `nthroot`, `gcd`, `lcm`, `nchoosek`, `primes`, `factor`, `real`, `imag`, `conj`, `angle`, `complex`, `isreal`, `randperm`, `linspace`, `logspace`, `meshgrid`, `triu`, `tril`, `sub2ind`, `ind2sub`, `mean`, `median`, `var`, `std`, `max`, `find`, `nnz`, `all`, `diff`, `trapz`, `cumtrapz`, `mode`, `cov`, `corrcoef`, `accumarray`, `quantile`, `prctile`, `iqr`, `skewness`, `kurtosis`, `zscore`, `normpdf`, `normcdf`, `norminv`, `tcdf`, `binopdf`, `poisspdf`, `int2str`, `cell`, `logical`, `not`, `and`, `or`, `xor`, `dec2bin`, `dec2hex`, `polyint`, `deconv`, `residue`, `gradient`, `interp1`, `dot`, `cross`, `kron`, `trace`, `quadprog`, `ode45`, `ode23`, `fftshift`, `ifftshift`, `step`, `impulse`, `rlocus`.

**290. M. Sizes.** 124 calls in 22 functions. A negative size counts as 0 in MATLAB, so `NaN(-2.5, 3)` is 0×3. `zeros(2, [])` is 2×0. `magic(-1)` is `[]`, `randperm(-1)` is 1×0, `linspace(0, 1, 2.5)` has 2 values and `linspace(0, 1, -1)` none (finding 254).

**291. M. Numbers where text is expected.** 166 calls. `upper(5)` is `5`, `strrep(5, 'a', 'b')` is `5`, `strfind([1 2 3 2 3], [2 3])` is `[2 4]`, `strcat(1, 2)` and `strcat('a', 66)` join codes.
**292. M. Dimensions and options of the reductions.**
- A dimension past 2 returns the array: `sum(A, 3)`, `max(A, [], 3)`, `mean(A, 3)`, `cumsum(A, 3)`, `sort(A, 3)`, `flip(A, 5)` (40 calls).
- A list of dimensions: `sum(A, [1 2])`, `mean(A, [1 2])`, `min(A, [], [1 2])`.
- `'all'`, `'omitnan'` and `'includenan'` in `sum`, `mean`, `median`, `var`, `std`, `max`. `'reverse'` in `cumsum` and `cummax`. `'native'` in `mean`. `'linear'` in `max`. `'MissingPlacement'` and `'ComparisonMethod'` in `sort`.
- `var(x, w)` and `std(x, w)` with weights (finding 256).

**293. M. `NaN`, `Inf`, empties and complex numbers.** This widens finding 253. `polyder(NaN)`, `polyint`, `deconv`, `residue`, `eig`, `svd`, `pinv`, `cond`, `freqz`, `tf`, `step`, `impulse` and `rlocus` stop on `NaN` or `Inf` (73 calls). `quantile([], 0.5)`, `prctile`, `iqr`, `skewness`, `kurtosis`, `zscore`, `movmean`, `polyder`, `gradient`, `filtfilt` and `xcorr` stop on an empty (70 calls), where MATLAB gives `NaN` or an empty. 38 functions stop on a complex number (67 calls), among them `sind`, `deg2rad`, `cummax`, `sortrows`, `trapz`, `mode`, `zscore` and `polyder`. `integral(@(x) 1./x, 1, Inf)` gives a number in MATLAB and the error `integraltol` in Alisti.

**294. M. More outputs.** 30 lines. `[f, e] = log2(x)`, `[g, c, d] = gcd(a, b)`, `[v, m] = var(x)`, `[s, m] = std(x)`, `[r, p] = corrcoef(x, y)`, `[n, edges, bin] = histcounts(x, e)`, `[r, q] = iqr(x)`, `[p, S, mu] = polyfit(...)`, `[q, d] = polyder(b, a)`, `[y, zf] = filter(...)`, `[V, D, W] = eig(A)`, `[Q, R, P] = qr(A)`, `[t, y, stats] = ode23(...)`, `[z, k] = zero(sys)`, `[r, c, p] = size(A)` and `[r, c, p] = ind2sub(...)`.

**295. M. Forms of the language.**
- `0x1F` (a `uint8` in MATLAB), `0b101` and `1d3`.
- A comma at the end or at the start of a list: `[1, 2, 3,]`, `{1, 2,}`, `[,1]`.
- `if 1 r = 1; end`, `for k=1:3 r = r + k; end` and `for (k = 1:3)`, with no comma after the head.
- A third index of 1: `x(1, 1, 1)`, `x(:, :, 1)`.
- `clear x`, `clearvars x` and `clear x*` followed by another statement on the same line.
- `pi = 3`, `sin = 5`: MATLAB lets a variable take the name of a function.
- `s{1}` of a string.
- `r = c{:}` and `r = s.a` with more than one value keep the first in MATLAB.
- `switch 'a'` with `case 97`, and `switch 97` with `case 'a'`.
- `x(2) = "a"` in a row of numbers (it becomes `NaN`), `x(2) = "Z"` in a row of char.
- `"a" < "b"` and the other order comparisons of strings.
- `[1 2 3] \ 6` and other systems with fewer equations than unknowns.
- `error(struct('message', ..., 'identifier', ...))`. `error('a:b')` alone is an error about the missing text in MATLAB.
- `fprintf(1, 'a\n')` and `fprintf(2, ...)`.
- `format long` followed by another statement on the same line, `format('long')`, and `format long g`, `short g`, `long e`, `short e`, `bank`, `rat`, `hex`, `compact` and `loose`.
- `disp(@sin)` and `display(x)`.
- Arrays of three dimensions, such as `zeros(2, 2, 2)` (README says values are 2-D).

**296. M. Other call forms.** `find(x, n, 'last')`, `char('a', 'bcd')` with several texts, `numel(x, i)`, `nargin(f)` and `nargout(f)`, `interp1(v, xq)`, `interp1` with `'cubic'` and `'makima'`, `eig(A, 'vector')`, `eig(A, B)`, `c2d` with `'foh'` and `'matched'`, `cellfun('isempty', c)`, `cellfun` with `'ErrorHandler'`, `regexprep` with `${upper($1)}`, `sprintf` with `%bx` and `%tx`, `cast(x, 'logical')`, `ones(2, 'logical')`, `ones(2, 'like', true)`, `sub2ind([2 3], 4)` with one subscript, `minreal`.

**297. M. Functions with no entry in Alisti.** 79 names met in the lines of set C: `plus`, `minus`, `times`, `rdivide`, `ldivide`, `mtimes`, `mrdivide`, `mldivide`, `mpower`, `uminus`, `uplus`, `transpose`, `ctranspose`, `eq`, `ne`, `lt`, `gt`, `le`, `ge`, `colon`, `subsref`, `ndims`, `range`, `bounds`, `issorted`, `str2num`, `isStringScalar`, `ismissing`, `missing`, `ishandle`, `deblank`, `blanks`, `newline`, `splitlines`, `count`, `strncmpi`, `insertAfter`, `insertBefore`, `eraseBetween`, `reverse`, `isspace`, `isletter`, `isstrprop`, `cell2mat`, `cellstr`, `setfield`, `getfield`, `orderfields`, `struct2cell`, `cell2struct`, `cat`, `ndgrid`, `height`, `width`, `squeeze`, `permute`, `issymmetric`, `isdiag`, `istril`, `istriu`, `ishermitian`, `poly`, `del2`, `quad`, `quadgk`, `logm`, `sqrtm`, `rref`, `hess`, `schur`, `lsqnonneg`, `deal`, `strtok`, `exist`, `isvarname`, `iskeyword`, `display`, `minreal`, `lastwarn`. Finding 264 has `strings`, `logm`, `poly` and `power`.

**298. M. Plots.** 407 calls MATLAB draws and Alisti refuses. A number as a title or a label, such as `title(5)` (114 calls in `title`, `xlabel`, `ylabel`, `zlabel`, `sgtitle`, `legend`, `xline`, `yline`). One value against a row in `scatter`, `bar`, `barh` and `scatter3` (74). Forms of `fplot` (57). A cell of text in a label (22). Another count of values (18). Complex data (16). `plot([])` and other empties (12). `boxplot` with groups (16).

### 4.5 Notes

**299. N. Identifiers of errors.** Alisti's own errors have identifiers such as `Alisti:index` (README). MATLAB has `MATLAB:badsubscript`, `MATLAB:UndefinedFunction`, `MATLAB:sizeDimensionsMustMatch`, `MATLAB:minrhs`, `MATLAB:maxrhs`, `MATLAB:nonExistentField`, `MATLAB:cellRefFromNonCell`, `MATLAB:assertion:failed` and so on. Others seen: `MATLAB:innerdim`, `MATLAB:dimagree`, `MATLAB:catenate:dimensionMismatch`, `MATLAB:maxlhs`, `MATLAB:structRefFromNonStruct`, `MATLAB:subsassigndimmismatch`. A script that reads `err.identifier` of a built-in error takes another branch. 30 lines of set C show it. See decision R5.

**300. N. Printed numbers.** The page prints the shortest exact text, and `format short` gives 4 decimals. MATLAB pads each value and shows 5 digits. `disp(pi)` is `    3.1416` there. This is Alisti's own choice. Two points are new: `disp(-0)` prints `0` in MATLAB, and `disp(1e10)` prints `1.0000e+10` in `format short`.

**301. N. Fuzzy.** No fuzzy function could be measured. This MATLAB Online has no Fuzzy Logic Toolbox.

## 5. Decisions for the owner

**R1. Values with a rule of MATLAB's own (265, 266, 267, 268, 272, 273, 274, 275, 276, and `rng(0)` and the order of filling of 277).** These are not rounding. MATLAB documents another rule, and the same script gives another number. Proposal: follow MATLAB in all of them. Each reference is written in NumPy code from the rule MATLAB documents, as was done for `round`.

**R2. The last bit of `a:s:b` and `linspace` (277).** Today Alisti has NumPy's values. A script that tests `x == 0.2` inside `0:0.1:0.3` takes another branch in MATLAB. Proposal: follow MATLAB's rule, which counts from both ends, and write the reference in NumPy code. If the owner prefers to keep NumPy here, nothing changes.

**R3. Text rules of `sprintf`, `num2str` and `mat2str` (269, 270, 271).** Proposal: follow MATLAB in all of them.

**R4. Logical values and text in the functions of numbers (278 to 282).** D2 already decided to keep only what runs in MATLAB. This removes a use README describes today: `sin('a')` and `sin(true)` would become errors. Proposal: refuse them, with a clear text ("sin needs a double or a single"), and keep text and logical values where MATLAB takes them.

**R5. Identifiers of errors (299).** Proposal: leave them as they are and keep the note in README. The other choice is to give MATLAB's identifier to the errors both have. That is about 25 identifiers and touches every text of error.

**R6. Shapes and classes (283 to 287).** These are conventions, so the standing rule already says to follow MATLAB. Proposal: fix them all.

**R7. Forms MATLAB has and Alisti lacks (288 to 298).** Proposal, by need:
- First: dimensions and options of the reductions (292), sizes (290), more outputs (294), forms of the language (295) without the arrays of three dimensions, `fprintf(1, ...)`.
- Next: the 79 functions of 297 that are short to write (the names of the operators, the helpers of cells, structs and text, the `is...` tests). `sqrtm`, `logm`, `schur`, `hess`, `quadgk`, `rref`, `lsqnonneg`, `squeeze`, `permute` and `ndims` wait.
- Later, family by family: `single` and integer values (288), text as numbers (289), complex and non finite values (293), plots (298).
- Not planned: arrays of three dimensions, the other modes of `format`.

**R8. What stays (277a, 300, and `randn` and `randperm` of 277).** Proposal: no change, and one line in README for each one that is not there yet (signs of vectors, grids of `step`, `impulse` and `rlocus`, `margin`, `single` by one unit).

**R9. Fuzzy (301).** It needs a MATLAB with the Fuzzy Logic Toolbox. Until then the fuzzy functions stay checked against the NumPy reference only.

### The owner's answers (2026-12-26)

The owner confirmed R1 to R9 as proposed, and the order of the phases below.

## 6. Plan of fixes

Each fix starts with a failing case in a battery, taken from the lines of this review. The MATLAB answers are in `.preview/review/r2-*.json`, which git ignores.

| Phase | What | Findings |
|---|---|---|
| 63 | Values with MATLAB's rule: `gradient`, `mod`, `rem`, `histcounts`, `lsim`, `roots`, singular matrices, `Inf` and `NaN`, `atanh`, `rng(0)` and the filling of `rand`, the small ones. `a:s:b` and `linspace` if R2 is yes | 265 to 268, 272 to 277, 254 |
| 64 | Text: `sprintf`, `fprintf`, `num2str`, `string`, `mat2str` | 269 to 271, 261 |
| 65 | Refuse what MATLAB refuses: logical values, text, joins, plots | 278 to 282, 263, 32 |
| 66 | Shapes and classes | 283 to 287, 27 |
| 58 to 62 | As planned in revision 1. Phase 60 takes 295 and Phase 61 takes 290, 292, 294, 296 and the short functions of 297 | |
| 67 | Families that wait: `single` and integers, text as numbers, complex and non finite values, plots | 288, 289, 293, 298, 253 |

Proposal for the order: 63 to 66 first, since they change results, then 58 to 62, then 67. Each phase ends with the three seeds, `audit.py`, the README notes and one commit.

## 7. Fixes

### Phase 63: values with MATLAB's rule

Each rule below was found by typing calls in MATLAB R2026b and fitting a rule to what it printed. No source of MATLAB was read. The calls and their answers are in `tests/matlab_ranges.json` (806 ranges) and `tests/matlab_values.json` (2,008 sources). `test_ranges.py` and `test_values.py` compare Alisti with every one, bit for bit. Only `lsim` has slack there, 16 ULP, since it goes through `exp`. Each rule is written a second time in Python (`numeric_ref.py`, `oracle.py` and the other `*_ref.py`), and the batteries compare the engine with it on random cases.

| Finding | What changed |
|---|---|
| R2 | `a:s:b` and `linspace` give MATLAB's doubles. The count takes `b` in when `a + n * s` is within `2 * eps * max(abs(a), abs(b))` of it. A range that is not of whole numbers is built from both ends. `linspace` takes `a + (k * (b - a)) / (n - 1)` and is symmetric when `a` is `-b`. 806 calls, all the same. |
| 254 | `linspace(1, Inf, 3)` is `[1 Inf Inf]` and `linspace(-Inf, Inf, 3)` is `[-Inf 0 Inf]`. The count of `linspace` and `logspace` loses its fraction. A count under 1 gives a 1×0 row, and `NaN` gives one `NaN`. 47 calls. |
| 265 | `gradient` divides the rise between the two neighbours by the distance between them. `gradient([0 1 9], [0 1 3])` is `[1 3 4]`. A distance `h` stands for the points `h * (1:n)`. `gradient([1 2 4], Inf)` is `NaN` and `gradient([])` is `[]`. 32 calls. |
| 266 | `mod` and `rem` give 0, with the sign MATLAB gives it, when the quotient is next to a whole number. `mod(0.3, 0.1)` is 0. The same for `single`. 575 calls. |
| 267 | `histcounts` and `histogram` take MATLAB's bins. With a count, the first edge is a round number at or under the smallest value, and the width is round. With no count, whole numbers at most 50 apart get one bin each, and any other data gets Scott's rule with a round width. 528 calls. 522 give the same edges. |
| 268 | `lsim` with no method holds the input when its largest jump is over 75% of its range, and joins the samples with lines in any other case. 82 inputs, all with the same choice. The values agree within 16 ULP. |
| 273 | `inv` and `\\` of a matrix that is singular to the last bit give MATLAB's `Inf` and `NaN`: `inv([1 2; 2 4])` is all `Inf`, and `zeros(2) \\ [1; 2]` is `[Inf; NaN]`. 39 calls. `cond(0, 1)` is `NaN`, and so is `cond` of a matrix with a `NaN` or an `Inf`, which was an error. 36 calls. |
| 274 | `polyval` takes Horner's steps from the first coefficient, so `polyval([1 2], Inf)` is `Inf`, and `polyval([], x)` is 0. `beta`, `poisspdf` and `binopdf` with an infinite value, `evalfr` at a pole and at `Inf`, and `trapz` of complex values with `Inf` give MATLAB's values. A complex product, quotient or power with `Inf` or `NaN` follows MATLAB where one side is real or imaginary. 415 calls. |
| 275 | `atanh(x)` for `x` under -1 has the imaginary part `-pi/2`, on MATLAB's side of the cut. |
| 276 | A numerator of zeros in a sum, product or series of `tf` becomes `0/1`. The tokens of `regexp` and `regexprep` are MATLAB's: a token is a pair of parentheses that no other pair holds, one that repeats holds all its turns, `\\N` counts from the start of its alternative, and `$N` past the last token stays as text. A whole number typed inside `int64( )` or `uint64( )` keeps every digit. `residue(r, p, k)` drops the zeros at the start of `k`. 187 calls. |
| 277 | `rng(0)` and `rng('default')` are seed 5489, where a new workspace starts. `rand` and `randi` fill a matrix by columns. 43 calls, the same numbers. |

One difference turned up during the phase and was fixed with it. MATLAB's `for k = a:s:b` gives `k` the values `a + k * s` and does not build the row. So the last `k` of `for k = 0:0.1:0.3` is 0.30000000000000004, and the row `0:0.1:0.3` ends at 0.3. Alisti took the steps of `numpy.arange`. It now takes `a + k * s`, also for a range in parentheses or brackets. 38 loops.

Not followed, and said in the README:

- `histcounts`: 6 of the 528 calls. In one MATLAB's `log10` rounds another way next to a power of ten. Three have values near 1e20, where Alisti stops with an error. Two are `int8` and `single`, which Alisti does not take.
- 272: `roots([1 2i 1])` comes in the order of `numpy.roots`. The other 19 polynomials typed in MATLAB come in the same order in both.
- 273: `cond([1 2; 2 4])` is `Inf` and `rank([1 2; 2 4], 1e-20)` is 1. Alisti's `svd` finds the exact zero there, and MATLAB keeps a rounding of 1e-16. A matrix that is only nearly singular gives other last digits in `inv`.
- 274: a product of two complex values that each have a real and an imaginary part stays the plain product. MATLAB's own answer changes there with the function (`*`, `.*`, `prod`). `fft` with `Inf` or `NaN` stays NumPy's.
- 276: `typecast(NaN, 'uint32')` has no sign bit, since JavaScript keeps one `NaN`. `quadprog` of a problem that is not convex gives `[]` with the flag -6, and MATLAB also gives its last point.
- A count of `linspace` that is `single`, an integer class or text is an error in Alisti. MATLAB takes it. This goes to Phase 67.
- R8, as decided: the signs of the vectors of `eig`, `svd`, `null` and `orth`, the grids of `step`, `impulse` and `rlocus`, the last digits of `margin`, `randn`, `randperm`, and `single` by one unit.

The test bench changed with the rules. `test_figure.py`, `test_complex.py`, `test_linalg.py`, `test_pattern.py` and the references of `histcounts` and `lsim` compared with NumPy, SciPy or Python's `re` where MATLAB's rule now applies. Each now takes the rule written in Python, and NumPy still checks the numbers: the counts of a histogram are `numpy.histogram`'s on MATLAB's edges, and a product of finite complex values is NumPy's. `test_pattern.py` leaves out of the comparison with `re` the expressions with a backreference after a token that may repeat no times, or with an alternative, since MATLAB and Python read those in different ways. One fault of the bench was found: `numpy.multiply` on complex arrays fuses a product and a sum in some shapes, so the reference of `prod` and `cumprod` now writes the two loops of NumPy step by step (`numeric_ref.times`).

Model and configuration of this phase: Claude Fable 5.2 (`claude-fable-5-2`), effort level `high`, adaptive thinking, Claude Code 2.1.358, auto permission mode, no subagents. The session was summarized more than once, when its context filled up. MATLAB R2026b ran in MATLAB Online, in headless Chromium, and every line was typed in its command window. Tokens from the commit of this report to the last run of `audit.py` of this phase (2026-12-26, 19:46 to 23:22 UTC): 308 answers, 618 of input not cached, 1,218,022 written to the cache, 71,548,971 read from the cache, 510,440 of output.

Checked: the 39 batteries and the 40 `test_*.py` pass with the seed of the repository and with 777 and 31337. With 777 one reference failed first and was fixed: `test_types.py` took a whole number typed inside `int64( )` through a double. `audit.py` wrote AUDIT.md again, with a new section on the values that follow MATLAB's own rule: one example of each, with Alisti's value and NumPy's. In the three seeds, 613,867 values have no inexact function behind them and none differs. Of 84,462 values after an inexact function, 57 differ, each by 1 ULP. Of 483 after a distribution, 201 differ, by 30 ULP at most. The batteries reach 331 error codes, and 278 of them must name what the reference names. The code `regexext` is gone, since a token that took no part in a match now gives no place, as in MATLAB.

Not changed in this phase: findings 269 to 271 and 278 to 301, which wait for Phases 64 to 67.

### Phase 64: text with MATLAB's rules

The rules of `sprintf`, `fprintf`, `num2str`, `string` and `mat2str` were measured the same way as in Phase 63. 2,553 calls were typed in MATLAB R2026b, and a rule was fitted to what it printed. No source of MATLAB was read. Of these calls, 2,256 are now in `tests/matlab_values.json`, which has 4,264 sources, and `test_values.py` compares Alisti with every one, letter by letter. The other calls are errors in MATLAB or in Alisti, and three are not followed (below). Each rule is written a second time in Python (`printf.py`, `oracle.py`, `types_ref.py`), and the batteries compare the engine with it on random cases.

| Finding | What changed |
|---|---|
| 269 | `sprintf` and `fprintf`. An empty value takes one conversion and writes only its width, so `sprintf('[%5d]', [])` has 5 spaces in the brackets. An empty value for a `*` ends the text. `%s` takes the letter codes ahead in the same argument: `sprintf('%s,', [72 105])` is `Hi,`, and `sprintf('%s,', [72 0.5 105])` is `H,5.000000e-01,i,`. A string meets `%s` whole, `%c` with one letter, and `%f`, `%e` and `%g` with the number it holds. `%d` fits int64 and `%u`, `%x`, `%o` fit uint64, and past them the value takes `%e`. NaN takes no sign. `%u`, `%x` and `%o` take no sign. `%.0d` of 0 writes nothing and `%#x` of 0 is `0`. Text takes zeros with the flag `0`. A negative width from `*` puts only text on the left. The escapes `\'`, `\"` and `\?` are read, `\x` and the octal escape take every digit, and any other escape ends the format, so `sprintf('ab\qcd')` is `ab`. 1,066 calls. |
| 270 | `num2str(x)` of a whole number has all its digits below 2^53 and `%.16g` from there on: `num2str(1e16)` is `1e+16`. `string` follows it. `-0` is `0`. A matrix takes the whole number layout only below 2^53, and the other layout counts Inf and NaN as 314 for its digits. `floor(log10(x))` takes the rounded `log10`, as MATLAB: the width of `num2str([999999999999999 1])` is 18. `num2str(x, 0)` is `%.0g`. `num2str(x, format)` loses its outer spaces: `num2str(pi, '%10.4f')` is `3.1416`. `num2str(A, format)` puts side by side the passes of the format, and to the right of the longest when their lengths differ. `num2str` of a complex number shows the real part alone when the imaginary part is 0, and `string` keeps the `+0i`. `string` of a complex number with a NaN part is `<missing>`. `char("")` is 0×0. 787 calls. |
| 271, 261 | `mat2str`. A zero is `0` whatever its sign. A complex value with a zero imaginary part shows its real part: `mat2str([1+2i 3])` is `[1+2i 3]`. An imaginary Inf or NaN is `1+1i*Inf`. The codes 0, 10, 11, 12 and 13 leave the quotes: `['a' char(10) 'b']`. An empty text that is not 0×0 is `zeros(m,n)`. `'class'` goes in any place and wraps doubles and logical values too: `double(5)`, `logical(zeros(0,3))`. A value of int64 or uint64 has all its digits, takes `%.{n}g` of the exact value with n digits, and from 2^53 on is named again inside a matrix with `'class'`. 403 calls. |

Where Alisti stops with an error and MATLAB gives a result, on purpose, since code that runs in Alisti must give the same in MATLAB:

- A conversion MATLAB does not know (`%q`, `%lf`, a lone `%`), a flag given twice, a precision on `%c`. MATLAB writes the text up to there and says nothing. The error is `format`.
- A `*` whose value is not a whole number from -1000 to 1000. MATLAB drops the fraction.
- `%bx`, `%tx` and the like, which write the bits of a value in MATLAB.
- `num2str(A, format)` with the flag `-` when the passes of the format differ in length. MATLAB's layout there fitted no rule: `num2str([1 22; 333 4], '%-2d')` is `'1   22'` over `'333 4 '`. The new error is `fmtleft`.
- `num2str(A, 'text')` with no conversion is an error in both. The new code is `fmtvalue`.
- `num2str` of a complex matrix, a complex single or integer, and `mat2str` of an int64 matrix with `'class'`, digits and a value from 2^53 on.

Not followed, and said in the README: `char(string([]))` is 0×0×0 in MATLAB, and Alisti has only two dimensions. `ismissing`, `strings` and `missing` do not exist yet (Phase 67).

The error text `strnum` and `format` changed, in English and in Portuguese, since `%f` now takes a string and `format` also covers a flag given twice. The Doc tab has 8 new examples and new texts for `sprintf`, `num2str`, `string` and `mat2str`.

The test bench: `text.test.js` has the new rules by hand and at random (17,350 cases), `engine.test.js` has 668 of the measured calls (every one that is an error on either side, and one in five of the others), and `types.test.js` has 69 lines on int64 and uint64. `test_strings.py` checked that `mat2str(A, 17)` gives every value back bit for bit. It now takes a zero back with the sign +, as MATLAB writes it.

Model and configuration of this phase: Claude Fable 5.2 (`claude-fable-5-2`), effort level `high`, adaptive thinking, Claude Code 2.1.358, auto permission mode, no subagents. The session was summarized once during the phase, when its context filled up. MATLAB R2026b ran in MATLAB Online, in headless Chromium, and every line was typed in its command window. Tokens from the last run of `audit.py` of Phase 63 to the last run of this phase (2026-12-26, 23:22, to 2026-12-27, 01:44 UTC): 145 answers, 290 of input not cached, 657,172 written to the cache, 33,207,779 read from the cache, 267,950 of output.

Checked: the 39 batteries and the 40 `test_*.py` pass with the seed of the repository and with 777 and 31337. `audit.py` wrote AUDIT.md again, and its section on MATLAB's own rules has five new rows for the text functions. In the three seeds, 615,391 values have no inexact function behind them and none differs. Of 84,471 values after an inexact function, 57 differ, each by 1 ULP. Of 483 after a distribution, 201 differ, by 30 ULP at most. The batteries reach 333 error codes, and 280 of them must name what the reference names.

Not changed in this phase: findings 278 to 301, which wait for Phases 65 to 67.

### Phase 65: refuse what MATLAB refuses

Code that runs in Alisti must run in MATLAB, so a call that MATLAB stops at cannot give a result here. The review found 371 such calls (findings 278 to 282 and 263, and finding 32 of the first review). For this phase 621 more lines were typed in MATLAB R2026b, next to each of them, to find where each rule starts and ends. No source of MATLAB was read. `tests/matlab_refused.json` now has 720 sources that ended in an error in MATLAB, each with the identifier of that error, and `test_refused.py` checks that Alisti stops at every one. 67 lines next to them, which MATLAB takes, went to `tests/matlab_values.json` (4,331 sources), so the rule does not refuse too much.

| Finding | What changed |
|---|---|
| 278 | A logical value is an error in 96 functions that work on numbers, in the places where MATLAB stops: `sin(true)`, `atan2(true, 1)`, `round(true, 2)`, `inv(true)`, `eig(true(2))`, `interp1(x, y, true)`, `tf(true, [1 2])`. `round(true)` and `sum(true)` work, as in MATLAB. The new error is `nological`, and its text says to write `double(x)`. 226 calls. |
| 279, 263 | Text is an error in `sin`, `exp`, `log`, `sqrt` and the 15 others of their family, as the `x` of `round(x, n)`, and as the second value of `max` and `min`, which MATLAB reads as an option. `mod`, `any`, `diff` and `sum` still take the codes of the letters. 67 calls. |
| 280 | `[true 'a']` is an error when a logical piece and a char piece are side by side in one `[ ]`, also when one is empty, and so is `x(2) = true` in a char `x` (`logicaltext`). `[[true 1] 'a']`, `[true "a"]` and `[true {1}]` work. A string compared with a number, a logical value, a typed value, `[]` or a char matrix is an error (`strcompare`). A size vector is a row in `zeros`, `ones`, `rand`, `randn`, `eye`, `cell`, `true`, `false`, `NaN`, `Inf`, `randi`, `reshape` and `repmat`. 125 calls. |
| 281 | `nthroot(x, n)` of a negative `x` needs an odd whole `n`, value by value (`oddroot`). `trapz(x, y)` and `cumtrapz` take one step or a vector `x` as long as `y` along the dimension. `polyint` and `tf` take rows (`rowvec`). `filter` stops at a first value of `a` that is 0, NaN or Inf. `cond(A, p)` checks that A is square before it looks at an empty one. `error`, `warning`, `assert` and `MException` take one number or one text for each value of the format, and `MException` also refuses a logical value and `[]` (`fmtone`). `optimset` checks each value when it is set. 218 calls. |
| 282 | Plots: a logical value in `xline`, `yline`, `pie`, `boxplot`, `text`, the ticks, the color of `patch`, `'FontSize'` and `'LineWidth'`. `view` with a logical value, a typed vector or a column. Levels of `contour` in a matrix, ticks in a matrix, `pie` with NaN in `explode`, `stairs` and `stem` with an empty style. 72 calls. |
| 32 (review 1, decision D2) | The forms MATLAB does not read are errors: `**` (`starstar`), the signs `×`, `÷` and `−` (`sign`), a name that starts with `_` (`namestart`), the same name twice among the inputs or the outputs of a function or of `@( )` (`nametwice`), a word of the language as an input, and `end` outside an index. Each text names what to write in MATLAB. 12 calls. |

One part is not as MATLAB. The axes on screen live in the page, and the engine does not see them. So `rlim` and `thetalim` on axes that are not polar, and `xlim`, `ylim`, `zlim`, the ticks, `xlabel`, `xscale`, `yscale`, `view` and `axis equal` on polar axes, write an error line and the script goes on, where MATLAB stops. 19 measured lines are of this kind. `test_page.py` checks the error lines in the page. To stop the script the engine would have to keep the state of the axes, which is a change of design left for the owner to decide.

Where Alisti stops and MATLAB gives a result, on purpose: `optimset('Display', 'iter')`, `'final'` and `'on'`, since Alisti writes no steps, the text values of `MaxIter` and `MaxFunEvals`, a value of single or of an integer class in `optimset`, and the same name twice among the outputs of a function, which was not typed in MATLAB since no file was made there.

The error texts `trapz` and `filtera0` changed, in English and in Portuguese. Ten codes are new: `nological`, `logicaltext`, `strcompare`, `oddroot`, `rowvec`, `fmtone`, `namestart`, `starstar`, `sign` and `nametwice`. The page has one new text, `polar_flat`. The help of the page and the Doc tab no longer show `**`, `×` and `÷`. AGENTS.md names `tests/matlab_refused.json` next to the other two files of calls typed in MATLAB.

The test bench: `refused.test.js` runs the 720 sources and `test_refused.py` checks them, in 15 groups. `engine.test.js` has 99 new sessions with the same lines and the 67 next to them, and `oracle.py` must stop at each one with the same error, so the references in Python refuse the same calls (`oracle.py`, `signal_ref.py`, `numeric_ref.py`, `linalg_ref.py`, `control_ref.py`, `language_ref.py`, `solve_ref.py`, `plots_ref.py`). `syntax.test.js`, `program.test.js` and `test_page.py` have the new forms by hand. AUDIT.md has a new section, "Calls that MATLAB refuses", with one example of each group.

Model and configuration of this phase: Claude Fable 5.2 (`claude-fable-5-2`), effort level `high`, adaptive thinking, Claude Code 2.1.358, auto permission mode, no subagents. The session was summarized during the phase, when its context filled up. MATLAB R2026b ran in MATLAB Online, in headless Chromium, and every line was typed in its command window. Tokens from the last run of Phase 64 to the last run of this phase (2026-12-27, 01:44 to 04:00 UTC): 140 answers, 280 of input not cached, 592,985 written to the cache, 30,008,651 read from the cache, 167,125 of output.

Checked: the 40 batteries and the 41 `test_*.py` pass with the seed of the repository and with 777 and 31337. In the three seeds, 615,033 values have no inexact function behind them and none differs. Of 83,469 values after an inexact function, 57 differ, each by 1 ULP. Of 483 after a distribution, 201 differ, by 30 ULP at most. The batteries reach 338 error codes, and 284 of them must name what the reference names.

Not changed in this phase: findings 283 to 301, which wait for Phases 66 and 67.

### Phase 66: shapes and classes

The size and the class of a result are conventions, so they follow MATLAB (decision R6). The sweep of the review had 99 calls where the two differ (findings 283 to 287, and finding 27 of the first review). For this phase 2,598 more lines were typed in MATLAB R2026b around them, to fit each rule, and 770 of them once more in a form that gives numbers: the values, the size and the class in one row. No source of MATLAB was read. `tests/matlab_values.json` has 2,163 new sources in 12 groups (6,494 in all), and `tests/matlab_refused.json` 31 new ones (751).

| Finding | What changed |
|---|---|
| 283, 27 | `find` of one value that is 0 is 0×0, in every output. `diff` of one value with no dimension is 0×0. `movmean(5, 3, 'Endpoints', 'discard')` is 1×0. `extractBetween` with nothing found is 0×1, and n×0 for a column of n texts. `conv` with an empty vector and `conv2` with an empty side give zeros, of the size MATLAB gives for 'full', 'same' and 'valid'; the error `convempty` is gone. `trapz([])` and `trapz(1, [])` are 0. The `x` of `trapz(x, y)` is a vector, so `trapz([], [])` is now an error, as in MATLAB. 809 lines typed. |
| 284 | A join of pieces that are all empty has the size MATLAB gives. The rule was fitted to the 2-piece table and then held for 90 random joins of 3 to 5 pieces and for joins with `;` inside: pieces with the same number of rows add their columns, a 1×0 or 0×1 piece gives way to any other, two pieces with no columns keep the larger number of rows, and any other pair that does not fit gives 0×0 (`emptyJoin` in `src/matrix.js`). The class counts the empty pieces: `[[] true]` is double. Next to a cell array an empty value becomes an empty cell array of its size, so `[{1} '']` is `{1}`. Next to a string a cell array becomes strings, and a cell that cannot be one string is the new error `cellstring`. 1,179 lines typed. |
| 285 | `median`, `mode` and `meshgrid` of logical values give logical values, and so do the third output of `find`, `primes(true)` and `accumarray` when its function gives logical values. `median([true false])` is `true`. `roots` of a logical `p` gives its roots at 0 as logical values and is an error (`nological`) when `p` has another root, where MATLAB's `eig` stops. The fill value of `accumarray` needs the class of the result (new error `accfill`). 210 lines typed. |
| 286 | `freqz(b, a, w)` with a row `w` gives rows. `xcorr` of one value with a vector gives a column. 184 lines typed. |
| 287 | `strrep` gives a string when `old` or `new` is a string: one string for a char array, a string array for a cell array. 167 lines typed. |

One more difference showed up while typing, and it is fixed too: `mode` left NaN out, and MATLAB counts each NaN as a value of its own that comes once, after the numbers. `[m, f] = mode([NaN NaN])` gives NaN and 1, and the third output holds each NaN when no number comes twice. A lane with no values has a 1×0 list of ties. 49 lines typed.

Where Alisti stops and MATLAB gives a result, on purpose: `find(x, n, 'last')`, typed values in `diff`, `meshgrid` and `primes`, `movmean` of an empty array, a cell array as the `old` or `new` of `strrep`, a cell inside a cell next to a string, `strings(0, 1)`, `xcorr` of one value with one value, `freqz` with `'whole'` after a vector of frequencies, and `trapz(x, y)` with one value in `y`. These are forms Alisti does not have, not results that differ. Not changed, and written in the README: MATLAB computes `xcorr` with an FFT, so its last bits can differ from Alisti's exact sums.

The error `convempty` is gone. Two codes are new: `cellstring` and `accfill`, in English and in Portuguese. The Doc tab changed the text of `mode`, `strrep` and `freqz`.

The test bench: `engine.test.js` has 393 new sessions with every one of these lines, and `oracle.py` must give the same values, sizes and classes and stop at the same lines, so the references in Python follow the same rules (`oracle.py`, `numeric_ref.py`, `signal_ref.py`, `sets_ref.py`, `stats_ref.py`, `pattern_ref.py`, `eigen_ref.py`, `numbers_ref.py`, `types_ref.py`). `test_matrix.py` takes the rule of the empty joins from `oracle.py`. The batteries of sets, strings, signal, pattern, stats and numbers have new cases by hand. AUDIT.md lists the 12 new groups, each with an example and what NumPy gives.

Model and configuration of this phase: Claude Fable 5.2 (`claude-fable-5-2`), effort level `high`, adaptive thinking, Claude Code 2.1.358, auto permission mode, no subagents. The session was summarized during the phase, when its context filled up. MATLAB R2026b ran in MATLAB Online, in headless Chromium, and every line was typed in its command window. Tokens from the last run of Phase 65 to the last run of this phase (2026-12-27, 04:00 to 06:32 UTC): 157 answers, 314 of input not cached, 639,848 written to the cache, 34,269,194 read from the cache, 197,485 of output.

Checked: the 40 batteries and the 41 `test_*.py` pass with the seed of the repository and with 777 and 31337. In the three seeds, 624,747 values have no inexact function behind them and none differs. Of 83,667 values after an inexact function, 57 differ, each by 1 ULP. Of 483 after a distribution, 201 differ, by 30 ULP at most. The batteries reach 340 error codes, and 286 of them must name what the reference names.

Not changed in this phase: findings 288 to 301, which wait for Phase 67.

### Phase 67: `single`, integers, text, complex and not finite values, and plots

These are the calls that MATLAB takes and Alisti stopped at. The sweep of the review had 1,824 of them (findings 288, 289, 291 and 293, and finding 253 of the first review), and the plots had 407 (finding 298). For this phase about 19,500 lines were typed in MATLAB R2026b. 5,306 of them put a value of another class in the first places of each function. 11,372 do the same in the later places, and use integers near the limits of their class. The others are around them, to fit each rule. No source of MATLAB was read. `tests/matlab_values.json` has a second list now, with 4,822 calls and the class, the size and the value of each result. `tests/matlab_refused.json` has 902 new calls (1,894).

| Finding | What changed |
|---|---|
| 288 | `single` and integer values go in where MATLAB takes them, and the result has the class MATLAB gives. `median(int8([1 2 4]))` is `int8`, `conv(int8([1 2]), [1 1])` is double, and `inv(int8(2))` is an error in both. `RULES` in `src/types.js` has one letter for each value and each output of a function. Most functions work in double, and the result goes to the class once, at the end. `trapz`, `cumtrapz`, `cross`, `diff` and `iqr` of integers go one step at a time, and each step stops at the limits of the class. |
| 289 | Text is read as its codes in the functions where MATLAB does that. `mean('ab')` is 97.5 and `mode('aab')` is `'a'`. `LETTERS` in `src/types.js` says which places take text, and where the result is text again. |
| 291 | `upper(5)` is 5, `strrep(5, 'a', 'b')` is 5, `strfind([1 2 3 2 3], [2 3])` is `[2 4]` and `strcat('a', 66)` is `'aB'`. |
| 293, 253 | `eig`, `svd`, `pinv` and `cond` of a matrix with `NaN` or `Inf` give `NaN`. So do `A^p` with a `p` that is not whole, `A^NaN` and `s^A`. In a triangular matrix a `NaN` reaches only the values that depend on it: `inv([1 NaN; 0 1])` is `[1 NaN; 0 1]`. `quantile`, `prctile`, `iqr`, `skewness`, `kurtosis`, `zscore`, `movmean`, `gradient` and `xcorr` take an empty value, and `sind`, `trapz`, `sortrows`, `mode` and others take complex ones. 1,327 lines typed for the matrices alone. |
| 298 | A number, a cell array or a char matrix is a title or a label, with one line for each text. `scatter` takes a size and a color for each point. `bar` takes a width. One value goes with a whole row. `plot([])` opens empty axes. `fplot` takes a text or a cell array of functions, `boxplot` takes groups, and `subplot(211)` works. |

Three functions are new, `missing`, `ismissing` and `strings`, so Alisti has 412.

What the numbers say, against the answers of MATLAB:

| Calls | Same before | Same now | Only Alisti stops, before | Only Alisti stops, now | Only MATLAB stops, before | Only MATLAB stops, now |
|---|---|---|---|---|---|---|
| Sweep of the review, 19,450 | 17,570 | 18,940 | 1,824 | 435 | 3 | 1 |
| Values of other classes, 5,306 | 1,843 | 4,129 | 3,304 | 583 | 8 | 0 |
| Later places and limits of integers, 11,372 | 8,151 | 10,731 | 2,961 | 284 | 70 | 0 |
| Plots, 2,120 | 1,688 | 2,061 | 407 | 57 | 25 | 2 |

"Same" means that both stop, or that both give the same value. In the second and third lines the class, the size and every bit must agree. In the last line it means that both draw or both stop. The calls that are in no column give a value in both, and the values differ or cannot be compared by a program. They are random numbers, objects such as `tf`, vectors with the opposite sign, and last digits. In 20 of the 5,306 the class or the size differs: the time grids of `step` and `impulse`, `rlocus`, `char` of a string array, the class of `missing`, and one `quadprog`. The two plots left are `rlim` and `thetalim`, which want polar axes. The page stops at them.

The calls that only MATLAB stops at were errors of Alisti. Examples are `mode(x, true)`, `pinv(A, true)`, `fft2(A, [], 3)` and `gcd([1 2], [3; 4])`. They are errors now, as MATLAB.

These errors of Alisti turned up on the way and are fixed:

- `xcorr` of complex values with a number of lags gave wrong values.
- `freqz(single(2.5), 1, 4)` alone on a line stopped with an error of JavaScript.
- `normcdf(1, 'UPPER')` read the word as five numbers.
- `sum(x, int8([1 2]))` read only the first dimension.
- `conv` of a column and a number gave a row.
- `ifft(x, 'symmetric')` with a `NaN` gave complex values.
- `beta` and `norminv` refused a row with a column, which give a matrix in MATLAB.

Where Alisti stops and MATLAB gives a result, on purpose: complex or not finite coefficients in `tf` and `ss` and in what takes a system, complex values in `residue`, `filtfilt` and the distributions, arrays of three dimensions, `single` in `A \ b` and `A ^ p` of matrices, `fft` of `single`, a finite matrix to the power `Inf`, and `integral(@(x) 1./x, 1, Inf)`, which has no value. The README has the rules.

Two findings are new. Phase 68 fixed both:

| Finding | What |
|---|---|
| 302. V. | `A^p` with a `p` that is not whole is wrong when `A` has too few eigenvectors. `[1 1; 0 1]^0.5` is `[1 0; 0 1]` in Alisti. The right value is `[1 0.5; 0 1]`, and MATLAB gives it. The README says so. The fix is another algorithm, by the Schur form. |
| 303. V. | `log1p` of a complex number near 0 loses digits in its real part. `log1p(1e-10 + 0.5e-10i)` has 1.00000008e-10 in Alisti, as in NumPy, and 9.99999999962e-11 in MATLAB, which is right. |

The errors `charcode` and `sigmazero` are gone. Eight codes are new, in English and in Portuguese: `arity2_6`, `arity3_7`, `barwidth`, `baseint`, `charrows`, `dims2`, `floatonly` and `interpclass`.

The test bench has a new battery, `sweep.test.js`. It puts 28 odd values in each place of each function, integers near their limits in the functions that add and multiply them, and matrices with `NaN` or `Inf` in `inv`, `^`, `\` and `/`. `test_sweep.py` compares its 37,725 lines with the reference in Python, which follows the same rules on its own. `test_values.py` checks the class and the size of the 4,822 calls of the second list. `test_page.py` draws the new forms of the plots and measures them.

Model and configuration of this phase: Claude Opus 5.6 (`claude-opus-5-6`), effort level `xhigh` at the start and another level later, adaptive thinking, Claude Code 2.1.358, auto permission mode, no subagents. The session was summarized during the phase, when its context filled up. MATLAB R2026b ran in MATLAB Online, in headless Chromium, and every line was typed in its command window. Tokens from 2026-12-28, 02:24 to 07:04 UTC (4 h 40): 483 answers, 986 of input not cached, 3,501,471 written to the cache, 101,853,902 read from the cache, 663,609 of output. The first work on this phase was done in the second part of Phase 62 and is counted there.

Checked: the 41 batteries and the 42 `test_*.py` pass with the seed of the repository and with 777 and 31337, and `audit.py` wrote AUDIT.md again. In the three seeds, 685,062 values have no inexact function behind them and none differs. Of 99,199 values after an inexact function, 105 differ, by 2 ULP at most. Of 1,848 after a distribution, 555 differ, by 242 ULP at most. The largest is `poisspdf('abc', 2)`, with values near 1e-126. They come from `exp` of about -289, and one unit in the last place of the exponent moves the result by hundreds. The batteries reach 357 error codes, and 304 of them must name what the reference names.

### After Phase 67: the page without the header and the footer of the site

The owner asked for it. `bare: true` in the front matter leaves both out, and only the page of Alisti uses it. The line of the title has the link to the apps, the link to the other language and the menu. From 900 px the panels take the rest of the window, and the page does not scroll. Focus hides the title and its links. `test_page.py` has two new tests, 27 in all: one reads the pages of both languages and four other pages, and one uses Focus. The images of the other pages did not change, but for the clock of the page of time. The demo of the README was recorded again.

### After Phase 67: a longer demo

The owner asked for more uses in the two GIFs. `tools/make-demo.py` now records 84 s in place of 34 s, at 1.81 MB in English and 1.83 MB in Portuguese. The demo shows an error with its reason, an example of the Doc tab, a script typed in the Editor, five example scripts, the six plots in a grid and a profile.

### Phase 68: what the reviews left open

These are the findings that no phase had taken, and the two that Phase 67 added. 2,618 calls were typed in MATLAB R2026b to find or to check each rule. No source of MATLAB was read.

| Finding | What changed |
|---|---|
| 302 | `A^p` with a `p` that is not whole goes through the Schur form when the eigenvectors are too few or almost the same. `[1 1; 0 1]^0.5` is `[1 0.5; 0 1]`. The method is the one of Higham and Lin (2011), with the square root of Björck and Hammarling (1983), written in `src/linalg.js`. `test_linalg.py` checks it against the exact power, worked out with 400 digits. |
| 303 | `log1p` of a complex number keeps its digits near 0. `test_complex.py` compares 4,482 values with the exact ones, and the largest difference is 2 ULP. |
| 258 | The sign of a zero does not choose the side of a cut. `log(complex(-1, -0))` is `0 + pi i`, as MATLAB, and `log(complex(-0, 0))` has angle 0. |
| 252 | `fft2` and `ifft2` of conjugate symmetric values are real, and `ifft2` takes `'symmetric'` and `'nonsymmetric'`. |
| 257 | `str2double` reads `'0x10'`, `'i+1'`, `'2*i'` and commas in any place. |
| 256 | `var(x, w)` and `std(x, w)` take a vector of weights, and `[v, m] = var(x)` gives the mean. |
| 255 | `corrcoef(5, 7)` is 1. |
| 260 | `isequal("abc", ['a'; 'b'; 'c'])` is true. |
| 262 | Only `[]` or `''` typed in the line deletes. `e = []; A(1) = e` is an error. |
| 244, 251 | The error of `rlocus` names `rlocus`, and the reference of `tcdf` takes values below the range of MPFR. |

What the numbers say, against the answers of MATLAB:

| Calls | Same before | Same now | Only Alisti stops, now | Only MATLAB stops, before | Only MATLAB stops, now |
|---|---|---|---|---|---|
| Powers of matrices, `var`, `std` and `corrcoef`, 522 | 232 | 427 | 3 | 1 | 1 |
| Logarithms and cuts, 437 | 347 | 430 | 2 | 0 | 0 |
| Symmetric transforms, 155 | 49 | 144 | 1 | 0 | 0 |
| `str2double`, 791 | 528 | 775 | 0 | 0 | 0 |
| `isequal`, 63 | 54 | 59 | 4 | 0 | 0 |
| What deletes, 650 | 448 | 607 | 43 | 131 | 0 |

"Same" means that both stop, or that both give the same value within a part in 1e12, of the same class and size. The other calls give a value in both. The program could not compare 35 of them, and in the others the values differ. Most are powers that do not exist, such as `[0 1; 0 0]^0.5`, or that MATLAB gets wrong.

Where the two differ on purpose:

- A power that does not exist is `NaN` in every place. MATLAB mixes `0`, `Inf` and `NaN`.
- `[1 2; 0 1]^(1 + 2i)` and `2^[1 1; 0 1]` have the right value here. MATLAB leaves out the part off the diagonal.
- `A(1) = [,]` is an error of syntax here. `A(1) = ""` of numbers is an error too, where MATLAB puts `NaN`.
- `A([]) = single([])` and `A([]) = strings(0, 0)` are errors here, and change nothing in MATLAB.
- `corrcoef(true, false)` is 1 here and an error in MATLAB.
- Four of the calls of `isequal` use `isequaln`, which came in Phase 69.

One error code is new, `weights`, in English and in Portuguese. The number of functions is the same, 412. `matlab_values.json` has 1,313 more calls and `matlab_refused.json` 184 more. `engine.test.js` has 2,400 more statements around these rules.

Model and configuration of this phase: Claude Opus 5.6 (`claude-opus-5-6`), adaptive thinking, Claude Code 2.1.358, auto permission mode, no subagents. MATLAB R2026b ran in MATLAB Online, in headless Chromium, and every line was typed in its command window. Tokens from 2026-12-28, 08:01 to 09:02 UTC (1 h 01): 128 answers, 258 of input not cached, 923,081 written to the cache, 27,565,142 read from the cache, 242,057 of output. The first calls of Phase 69 were typed in this time too, while the batteries ran. The last checks and the commit of this phase were done during Phase 69 and are counted there.

Checked: the 41 batteries and the 42 `test_*.py` pass with the seed of the repository and with 777 and 31337, and `audit.py` wrote AUDIT.md again. In the three seeds, 690,514 values have no inexact function behind them and none differs. Of 100,063 values after an inexact function, 105 differ, by 2 ULP at most. Of 1,848 after a distribution, 555 differ, by 242 ULP at most, all as in Phase 67.

### Phase 69: short functions for scripts

Finding 297 listed the functions that scripts of MATLAB use and Alisti did not have, and finding 264 had `poly` and `power`. The short ones are in now, 59 in all, so Alisti has 471 functions. 2,228 calls were typed in MATLAB R2026b to find what each one gives for odd values. No source of MATLAB was read.

| Family | Functions |
|---|---|
| Names of the operators, 21 | `plus`, `minus`, `times`, `rdivide`, `ldivide`, `power`, `mtimes`, `mrdivide`, `mldivide`, `mpower`, `uminus`, `uplus`, `transpose`, `ctranspose`, `eq`, `ne`, `lt`, `le`, `gt`, `ge` and `colon`. They run the code of the operator, so the value and the error are the same. |
| Text, 19 | `count`, `strtok`, `insertAfter`, `insertBefore`, `eraseBetween`, `reverse`, `splitlines`, `deblank`, `blanks`, `newline`, `cellstr`, `str2num`, `strncmpi`, `isspace`, `isletter`, `isstrprop`, `isStringScalar`, `isvarname` and `iskeyword` |
| Cells and structs, 6 | `cell2mat`, `getfield`, `setfield`, `orderfields`, `struct2cell` and `cell2struct` |
| Arrays, 13 | `height`, `width`, `range`, `bounds`, `issorted`, `issymmetric`, `ishermitian`, `isdiag`, `istril`, `istriu`, `ndgrid`, `poly` and `isequaln` |

They are in `src/helpers.js`, but for `strncmpi` and `isequaln`, which are next to `strncmp` and `isequal` in `src/strings.js`. `tests/helpers_ref.py` has the same functions in Python, written on their own.

Three differences that turned up on the way are fixed:

| Finding | What changed |
|---|---|
| 304. V. | `missing` became a string once it was in a variable. It keeps its class now, in a variable, a cell, a struct, the copy the page gets and the file of `save`. A variable that holds it takes only another `missing`. The functions of text and of sets refuse it, and take `string(missing)`, as MATLAB. 337 of the calls are about this. |
| 305. V. | `1:[]` was an error. It is a row of size 1×0, as MATLAB. |
| 306. V. | `zeros(1, 0) / zeros(1, 0)` gave a matrix of size 1×1, which some functions did not take as a number. It is the number 0. |

What the numbers say, against the answers of MATLAB: of the 2,228 calls, 2,101 are the same, 654 of them errors in both. No call works here and stops in MATLAB. 41 stop only here. In 8 the Unicode tables of the browser are newer than those of MATLAB: `isletter` is true for 48,981 codes here and 48,973 there. The other 78 give values that the program cannot compare, such as `<missing>`, and one real difference, `str2num(',1')`, which is 1 in MATLAB and `[]` here.

Where Alisti stops and MATLAB gives a result, on purpose:

- Results of three dimensions: `struct2cell` of a row of structs, `splitlines` of a row of texts, `ndgrid` with three vectors.
- `[1 2 3] \ 2`, with fewer equations than unknowns, as before this phase.
- The options `'MissingPlacement'` and `'ComparisonMethod'` of `issorted`, and `'Evaluation'` of `str2num`.
- `cell2struct` with a word of the language as a name, such as `for`.
- `strrep`, `replace`, `split` and others with `string(missing)` as the text to look for.
- `poly` of complex values in `single`.

`logm`, `sqrtm`, `schur`, `hess`, `quadgk`, `quad`, `rref`, `lsqnonneg`, `del2`, `squeeze`, `permute` and the others of finding 297 wait. The roadmap has them.

Eleven error codes are new, in English and in Portuguese: `cellfields`, `cellfirst`, `cellmat`, `fieldorder`, `fieldsteps`, `letterkind`, `missingset`, `polyarg`, `skewopt`, `sortedopt` and `thirddim`. The Doc tab has a new section, Operators by name, and 96 new examples.

The test bench has a new battery, `helpers.test.js`, with 6,851 sessions. `test_helpers.py` compares them with the reference in Python. It also checks each name of an operator against the operator, `cell2mat` against `numpy.block`, the letters against `unicodedata` of Python, and `poly` against the exact coefficients in fractions. `matlab_values.json` has 1,231 more calls and `matlab_refused.json` 627 more.

Model and configuration of this phase: Claude Opus 5.6 (`claude-opus-5-6`), adaptive thinking, Claude Code 2.1.358, auto permission mode, no subagents. The session was summarized during the phase, when its context filled up. MATLAB R2026b ran in MATLAB Online, in headless Chromium, and every line was typed in its command window. From 09:02 to 10:47 UTC the model gave 144 answers, with 294 input tokens, 836,181 tokens written to the cache, 33,188,150 read from it and 192,775 output tokens. This includes the last checks and the commit of Phase 68.

Checked: the 42 batteries and the 43 `test_*.py` pass with the seed of the repository and with 777 and 31337, and `audit.py` wrote AUDIT.md again. The third seed first failed in `test_helpers.py`: the reference of `count` did not have the case of a text that comes after `''` in the list. The reference has it now, and the engine did not change. In the three seeds, 847,484 values have no inexact function behind them and none differs. Of 100,063 values after an inexact function, 105 differ, by 2 ULP at most. Of 1,848 after a distribution, 555 differ, by 242 ULP at most, all as in Phase 68. The batteries reach 369 error codes, and 316 of them must name what the reference names.

### Phase 70: as in MATLAB

The roadmap had old decisions that said "to be checked in MATLAB". On 2026-12-28 the owner accepted every decision whose reason is that code runs in Alisti as it does in MATLAB, and asked to have the open ones measured. 1,204 calls were typed in MATLAB R2026b, and Alisti changed where it gave another result. No source of MATLAB was read.

| Part | What changed |
|---|---|
| `switch` | Two values are the same when `isequal` says so, so `'a'` is 97. `case` takes a cell array of numbers and texts. A string compared with a number is an error. |
| Several outputs | `[a, b] = f(x)` puts each output in its place from left to right, so an error in the second one leaves the first one set. `end` in a later output sees the array as the earlier one left it. |
| A value put in an array of another class | The array keeps its class, or refuses the value, as MATLAB. A string puts the number it holds. A `single` and a `double` are compared by their exact values. |
| `sscanf` | It takes sizes for text, `%ld` and hexadecimal numbers. A number stops at the ends of 16, 32 or 64 bits. |
| `sprintf` | `%2$s`, which names the place of a value, works with matrices. |
| `fzero`, `gamma`, `sort` | `fzero` gives the flag -4 for a complex value. `gamma` keeps the small numbers near the negative whole numbers. `sort` takes a matrix of cells with text. |
| Plots | `bar` and `barh` take 9 columns in place of 3. `imagesc` draws a matrix of any size, as a picture past 40,000 cells. The PDF of a plot holds pictures. |
| Examples and demo | Each example that draws calls `figure` in its script. The demo types `figure` only before code typed by hand, and takes 81 s, at 1.6 MB for each GIF. |

What the numbers say: of the 1,204 calls, 1,127 are the same as in MATLAB, 185 of them errors in both. 41 stop only here. 3 work only here. In 11 `gamma` gives `Inf` in MATLAB for a number whose value is close to 0, such as `gamma(-200.5)`, and Alisti gives the right one (decision 161). In 14 only the text of a message differs. The program could not compare the other 8, and they were read one by one.

Where Alisti stops and MATLAB gives a result, on purpose:

- `ThetaData` of a polar plot, and code with line breaks given to `eval`.
- `xlim` with `-Inf` or `Inf`, and `xlim` or `ylim` read back from a plot whose limits the page picks.
- An integer or a `single` array that takes a complex value.
- `[k, c{k}] = deal(2, 'a')`, where an index uses a name that the same line sets.

The battery `language.test.js` went from 498 to 3,062 scripts, and `pattern.test.js` has 3,000 more lines with random formats of `sscanf`. `matlab_values.json` has 771 more calls and `matlab_refused.json` 182 more.

Checked: the 42 batteries pass with the seed of the repository and with 777 and 31337, and `audit.py` wrote AUDIT.md again. One script of seed 777 fails: `x = zeros(1, 0); x(:) = 1i` gives an array of size 0×0, and the size is 1×0. The bug is older than this phase, and the next one fixes it. In the three seeds, 685,062 values have no inexact function behind them and none differs. Of 99,199 values after an inexact function, 105 differ, by 2 ULP at most. Of 1,848 after a distribution, 555 differ, by 242 ULP at most, as before. The batteries reach 360 error codes, and 312 of them must name what the reference names.

Model and configuration of this phase: Claude Opus 5.6 (`claude-opus-5-6`), adaptive thinking, Claude Code 2.1.358, auto permission mode, no subagents. The session was summarized during the phase, when its context filled up. MATLAB R2026b ran in MATLAB Online, in headless Chromium, and every line was typed in its command window. Between 15:26 and 16:25 UTC the tests of this phase ran and the model worked on Phase 71, so that hour is not counted here. The rest, to 16:57 UTC, took 167 answers, with 354 input tokens, 1,156,861 tokens written to the cache, 34,618,695 read from the cache and 218,199 output tokens. This includes answers to questions of the owner on other subjects.

### Phase 71: functions of matrices

The roadmap had this phase next, and the owner put it fourth in the order of 2026-12-28. Six functions are new, so Alisti has 477. 875 calls were typed in MATLAB R2026b for them, and 561 more for the empty arrays below. No source of MATLAB was read.

| Function | What it does |
|---|---|
| `schur`, `hess` | The Schur and the Hessenberg form of a matrix, real or complex, with `'real'` and `'complex'`. They take the steps of LAPACK 3.12. |
| `sqrtm` | The square root of a matrix, from its Schur form, with the residue, or with the two numbers of condition and stability. |
| `logm` | The logarithm of a matrix, by the method of Al-Mohy and Higham (2012), with the flag for a matrix that has no logarithm. |
| `rref` | The reduced row echelon form, with a tolerance, and the columns of the pivots. |
| `lsqnonneg` | Least squares with no negative value, by the method of Lawson and Hanson, with the 6 outputs. |

`src/schur.js` has the first five. It follows LAPACK step by step, so it keeps LAPACK's notice. `REFERENCES.md` has the papers.

What the numbers say, against the exact results and in three seeds: `sqrtm` is within 1.2 n eps of the exact matrix, `logm` within 1.3 n eps and `rref` within 34 eps. `U * T * U'` gives the matrix back within 5.1 n eps in `schur`, and within 1.6 n eps in `hess`. SciPy gives the same matrix, but for signs, in 657 of 679 cases of `hess`, 496 of 679 of `schur`, 291 of 299 of `sqrtm` and 564 of 588 of `logm`.

Where MATLAB gives something else:

- A column of `U` can have the other sign, or be turned by a complex number of size 1. The last bits differ, since MATLAB works in blocks.
- `logm(magic(4))`, whose matrix is singular, depends on rounding.
- `sqrtm` and `logm` of a `single` matrix stop when the result is complex, since Alisti has no complex `single`.

The three-seed run of Phase 70 found an old bug: an empty array with a shape, such as 3 columns and no row, lost its shape when a complex value, a `single`, a string, a cell or a struct went in. The calls typed for it showed a second difference, in every class. In MATLAB a lone `:` is the whole side, also when the side has size 0, so `x = zeros(0, 3); x(:, 1) = 5` leaves `x` with no row. Alisti made a row. It follows MATLAB now, and so do `x(:) = v` and `x(:, 1) = v` of a new `x`. 546 of these calls are in the lists of the test bench.

The battery `data` is now two, `data` and `datawords`, of 35 and 19 MB. As one file it had passed 50 MB, the size at which GitHub gives a warning.

Four error codes are new, in English and in Portuguese: `schuropt`, `lsqsizes`, `deletenew` and `cellstrings`.

Checked: the 44 batteries and the 44 `test_*.py` pass with the seed of the repository and with 777 and 31337, and `audit.py` wrote AUDIT.md again. In the three seeds, 923,228 values have no inexact function behind them and none differs. Of 100,762 values after an inexact function, 105 differ, by 2 ULP at most. Of 1,848 after a distribution, 555 differ, by 242 ULP at most, as before. The batteries reach 363 error codes, and 314 of them must name what the reference names.

Model and configuration of this phase: Claude Opus 5.6 (`claude-opus-5-6`), adaptive thinking, Claude Code 2.1.358, auto permission mode, no subagents. The session was summarized during the phase, when its context filled up. MATLAB R2026b ran in MATLAB Online, in headless Chromium, and every line was typed in its command window. To 18:33 UTC it took 146 answers, with 310 input tokens, 900,304 tokens written to the cache, 32,988,488 read from the cache and 238,311 output tokens. More than half of the time went to the three-seed runs.

### Phase 72: integrals and more outputs

This phase opens the section Next of the roadmap, which the owner asked to go on with on 2026-12-28. Five functions are new, so Alisti has 482. 1,345 calls were typed in MATLAB R2026b for them. No source of MATLAB was read.

| Function | What it does |
|---|---|
| `quadgk` | The integral of a function, with the bound of the error as a second output. It takes infinite ends, waypoints and paths in the complex plane. |
| `quad`, `quadl`, `quadv` | The older integrals of MATLAB, with the tolerance as a number and the count of points as a second output. `quadv` takes a function that gives an array. |
| `del2` | The discrete Laplacian of a vector or a matrix, with one spacing or the place of each value. |

Functions that were there have more to give:

- `integral` takes complex values, complex ends and complex waypoints. When it stops before the tolerance it gives the value it has, with a note. It was an error before.
- `histcounts` gives the bin of each value, `polyfit` the structure and the scaling, with `delta` in `polyval`, `filter` its last state, `log2` the exponent, and `corrcoef` the p-values and the interval of each r.

The calls gave the rules that MATLAB does not document: `del2` near the ends, the limit of 65536 intervals of `integral`, and the first points and the limits of `quad`, `quadl` and `quadv`. `integral(@(x) 1 ./ x, 0, 1)` is 73.69 in both.

Where MATLAB gives something else:

- The last digits of `quad`, `quadl` and `quadv`, since MATLAB multiplies and adds with one rounding. The count of points is the same.
- The bound of the error of `quadgk`, when it is near the rounding error. Only its first digits are the same.
- The sign of a row of `S.R` in `[p, S] = polyfit`. `delta` does not change.

An old bug came up in the language: `@(x)'a'` was read as a transpose. The quote starts a text now, as in MATLAB.

Eight error codes are new, in English and in Portuguese: `corralpha`, `filterzi`, `integralclass`, `integralpath`, `polymu`, `polys`, `quadtol` and `quadtrace`. `integrallim` is gone.

The other two seeds found two faults of the test bench. The reference of `integral` stopped on a complex function with the two ends equal. An end of the interval of `corrcoef` is `tanh(z - w)`, which has few digits left near 0, so it now has a limit of its own, 2^-50, as a part of 1. The largest distance measured is 2.25 * 2^-53. Alisti gave MATLAB's value in both.

Checked: the 44 batteries and the 44 `test_*.py` pass with the seed of the repository and with 777 and 31337, and `audit.py` wrote AUDIT.md again. The tests that failed in the first run of the seeds ran again, alone, after the fixes above. In the three seeds, 945,344 values have no inexact function behind them and none differs. Of 102,158 values after an inexact function, 105 differ, by 2 ULP at most. Of 1,848 after a distribution, 555 differ, by 242 ULP at most, as before. Of 3,776 in the lines with the p-values of `corrcoef`, 761 differ. The batteries reach 370 error codes, and 321 of them must name what the reference names.

Model and configuration of this phase: Claude Opus 5.6 (`claude-opus-5-6`), adaptive thinking, Claude Code 2.1.358, auto permission mode, no subagents. The session was summarized during the phase, when its context filled up. MATLAB R2026b ran in MATLAB Online, in headless Chromium, and every line was typed in its command window. The work of this phase ran from 19:18 to 20:02 UTC, and from 21:16 to 21:42 UTC. Phases 73 and 74 began between the two, while the batteries ran. It took 123 answers, with 248 input tokens, 816,583 tokens written to the cache, 26,899,957 read from the cache and 205,790 output tokens.

### Phase 73: forms that were missing

This phase takes forms of functions that Alisti had in part. No function is new, so the count stays at 482. 2,338 calls were typed in MATLAB R2026b for them. No source of MATLAB was read.

- `A \ b`, `A / B` and `A ^ p` take `single` matrices.
- `A \ b` with fewer rows than columns gives the basic answer, as MATLAB, by the same QR with column pivoting. It was an error before.
- `cumsum`, `cumprod`, `cummax` and `cummin` take `'reverse'`.
- `sort`, `sortrows` and `issorted` take `'MissingPlacement'` and `'ComparisonMethod'`. `max` and `min` take `'ComparisonMethod'`.
- `s = rng` keeps the state of the generator and `rng(s)` puts it back. `rng('shuffle')` takes a seed from the clock.

Where MATLAB gives something else:

- The last digits of `A \ b`, `A / B` and `A ^ p` with `single`. MATLAB works in single, and Alisti works in double and rounds once.
- A `single` matrix with no inverse. Both give large numbers, and they are other numbers.
- `NaN` or `Inf` in an `A` with fewer rows than columns. Alisti gives `NaN` in every place, and MATLAB keeps the zeros.
- `State` after `randn` and `randperm`, since Alisti draws them its own way. After `rand` and `randi` it is MATLAB's.

Four error codes are new, in English and in Portuguese: `orderopt`, `ordertype`, `rngstate` and `rngtype`. `underdetermined` is gone.

The seed 31337 found one fault of the test bench: the reference lost the size of an empty string array in `reshape`. `audit.py` found another: its copy of the generator had no seed. Alisti was right in both.

Checked: the 44 batteries and the 44 `test_*.py` pass with the seed of the repository and with 777 and 31337, and `audit.py` wrote AUDIT.md again. The six batteries that use the reference of `reshape` ran again in the three seeds after the fix. In the three seeds, 988,454 values have no inexact function behind them and none differs. Of 102,644 values after an inexact function, 105 differ, by 2 ULP at most. Of 1,848 after a distribution, 555 differ, by 242 ULP at most, as before. Of 3,780 in the lines with the p-values of `corrcoef`, 763 differ. The batteries reach 373 error codes, and 324 of them must name what the reference names.

Model and configuration of this phase: Claude Opus 5.6 (`claude-opus-5-6`), adaptive thinking, Claude Code 2.1.358, auto permission mode, no subagents. The session was summarized during the phase, when its context filled up. MATLAB R2026b ran in MATLAB Online, in headless Chromium, and every line was typed in its command window. The work of this phase ran from 20:02 to 20:46 UTC, from 21:44 to 21:46 and from 22:58 to 23:18. Phases 74 and 75 were written between these times and also while the last tests ran, so the last part holds some work on Phase 75. It took 117 answers, with 236 input tokens, 695,074 tokens written to the cache, 29,005,700 read from the cache and 154,522 output tokens.

### Phase 74: lists on the left, and eval

This phase takes forms of the language that scripts use with cell arrays and structs, and `eval`. One function is new, `eval`, so Alisti has 483. 296 calls were typed in MATLAB R2026b for them. No source of MATLAB was read.

- `[c{:}] = deal(0)`, `[c{1:3}] = f(x)` and `[s.a] = deal(1, 2)` fill one place for each output. `deal` with `c{:}` on the left was an error before.
- `a = c{:}` and `a = s.a` take the first value.
- `eval(code)` runs a text, `eval(code, other)` runs the second one when the first fails, and `x = eval(code)` takes the value.
- `err.stack` has the name and the line of each function that was open, and `err.cause` is there, empty.

Where MATLAB gives something else:

- `err.stack` in MATLAB also has a row for the script and one for each anonymous function. Alisti leaves these out, and `file` is empty.
- `evalc`, `evalin`, `getReport` and `lasterr` are not in Alisti.

Four error codes are new, in English and in Portuguese: `listnew`, `evaltext`, `evalfn` and `evalvalue`. `multiindex` is gone.

Checked: the 44 batteries and the 44 `test_*.py` pass with the seed of the repository and with 777 and 31337, and `audit.py` wrote AUDIT.md again. In the three seeds, 997,207 values have no inexact function behind them and none differs. Of 102,650 values after an inexact function, 105 differ, by 2 ULP at most. Of 1,848 after a distribution, 555 differ, by 242 ULP at most, as before. Of 3,780 in the lines with the p-values of `corrcoef`, 763 differ. The batteries reach 374 error codes, and 324 of them must name what the reference names.

Model and configuration of this phase: Claude Opus 5.6 (`claude-opus-5-6`), adaptive thinking, Claude Code 2.1.358, auto permission mode, no subagents. The session was summarized during the phase, when its context filled up. MATLAB R2026b ran in MATLAB Online, in headless Chromium, and every line was typed in its command window. The last part is the time of the three seeds. The work of this phase ran from 20:46 to 21:16, from 21:46 to 22:05 and from 23:21 to 00:26 on 2026-12-29, in UTC. It took 96 answers, with 198 input tokens, 481,979 tokens written to the cache, 22,793,460 read from the cache and 121,940 output tokens.

### Phase 75: reading the axes

This phase gives a value to the words that set an axes, so a script can read what the plot has: `r = xlim`. One function is new, `ishold`, so Alisti has 484. 1,176 calls were typed in MATLAB R2026b for it. No source of MATLAB was read.

- `r = xlim`, `ylim`, `zlim`, `clim`, `rlim`, `thetalim` and `axis`, `v = xticks` and `yticks`, `w = xscale` and the others, `[az, el] = view`, `xlim('mode')` and `xticks('mode')`.
- `axis ij`, `xy`, `image`, `manual`, `vis3d` and `'auto x'`, and more than one word at once, as `axis equal tight`.
- The ends and the ticks of an axis follow a rule fitted to the calls, in `src/axes.js`. The page and the worker use the same file. Bars, stems, boxes and histograms have the room beside them that they have in MATLAB.
- A statement that does not go with the axes, such as `xlim` on polar axes or `close(7)` of a plot that is not open, now stops the script, as in MATLAB. It was a line of the page before.

Where MATLAB gives something else:

- The number of steps of an axis goes with the size of the window there. Alisti takes that of a figure of the usual size.
- The arrows of `quiver`, `axis equal`, `fplot` over a very short interval, a log axis with no value above 0 and a few ranges in a small `subplot` have other ends.
- With no plot open, `r = xlim` opens a figure in MATLAB and none here.

Eight error codes are new, in English and in Portuguese: `polarflat`, `limitspolar`, `polarmix`, `crossflat`, `yyflat`, `closemissing`, `readpolar` and `readflat`.

Checked: the 45 batteries and the 45 `test_*.py` pass with the seed of the repository and with 777 and 31337, and `audit.py` wrote AUDIT.md again. The new battery, `axes`, has 8,089 sessions. `axes_ref.py` is a second implementation in Python, and every value and every error agrees. `test_values.py` compares 798 of the calls with what MATLAB printed, and `test_refused.py` 21 that MATLAB refuses. In the three seeds, 1,054,549 values have no inexact function behind them and none differs. Of 239,855 values after an inexact function, 105 differ, by 2 ULP at most. Of 1,848 after a distribution, 555 differ, by 242 ULP at most, as before. Of 3,780 in the lines with the p-values of `corrcoef`, 763 differ. The batteries reach 382 error codes, and 332 of them must name what the reference names. The GIF of the demo is from before this phase.

Model and configuration of this phase: Claude Opus 5.6 (`claude-opus-5-6`), adaptive thinking, Claude Code 2.1.358, auto permission mode, no subagents. The session was summarized during the phase, when its context filled up. MATLAB R2026b ran in MATLAB Online, in headless Chromium, and every line was typed in its command window. The three seeds ran beside the work of the next phase. The work of this phase ran from 22:05 to 22:58, from 23:18 to 23:21, from 01:53 to 01:55 on 2026-12-29 and from 02:08 to 02:09 on 2026-12-29, in UTC. It took 105 answers, with 214 input tokens, 739,765 tokens written to the cache, 23,347,880 read from the cache and 201,545 output tokens.

### Phase 76: objects of plots

This phase gives an object for each thing a plot draws, so a script can change a plot after it is drawn: `h = plot(x, y); h.LineWidth = 3`. 14 functions are new, so Alisti has 498: `gca`, `gcf`, `get`, `set`, `axes`, `cla`, `delete`, `findobj`, `isgraphics`, `ishandle`, `ishghandle`, `isvalid`, `isprop` and `gobjects`. 1,224 calls were typed in MATLAB R2026b for it. No source of MATLAB was read.

- `h = plot(x, y)` gives one object for each line, and `bar`, `title`, `text`, `legend`, `colorbar`, `subplot`, `xline`, `figure` and the others give theirs. `h.XData`, `ax.XLim` and `t.String` read and change the plot.
- `get(h)`, `get(h, 'Color')`, `set(h, 'Color', 'r')` and `set` with several objects and a cell array of values.
- The axes come first in `plot(ax, x, y)`, `title(ax, 'a')`, `xlim(ax, [0 5])` and the like. `legend(h, 'a')` names the lines in `h`.
- `findobj` looks for objects by type or by property.
- `src/handles.js` (new) has the properties of each type. The worker sends each change, and the page makes it in its own plot.

Where MATLAB gives something else:

- An object has fewer properties. Any other name is an error.
- A color that no statement chose is the one the page draws, such as `[0.6902 0.4118 1]` for the first line.
- `axes` makes axes only in an empty figure. `Position` of an axes is not there yet.
- `save` and a session keep the plot and not the objects: a variable of objects comes back as places with no object.

15 error codes are new, in English and in Portuguese: `noprop`, `propvalue`, `noset`, `propread`, `gone`, `handleneed`, `proppairs`, `getmix`, `axesneed`, `axesover`, `claarg`, `handleop`, `handleassign`, `figneed` and `legendneed`.

Checked: the 46 batteries and the 46 `test_*.py` pass with the seed of the repository, and `audit.py` wrote AUDIT.md again. The new battery, `handles`, has 9,631 sessions. `handles_ref.py` is a second implementation in Python, and every value, every error and every figure left open agrees. `test_values.py` compares 747 of the calls with what MATLAB printed, and `test_refused.py` 82 that MATLAB refuses. The seed 777 found one error: a new color on an `xline` dropped its line style. After the fix, the seed of the repository ran again in full, and the seeds 777 and 31337 ran again in the ten batteries that draw or run scripts. The other batteries of those two seeds passed before the fix, which changes one line of `src/axes.js`. In the three seeds, 1,212,014 values have no inexact function behind them and none differs. Of 344,862 values after an inexact function, 105 differ, by 2 ULP at most. Of 1,848 after a distribution, 555 differ, by 242 ULP at most, as before. Of 3,780 in the lines with the p-values of `corrcoef`, 763 differ. The batteries reach 397 error codes, and 347 of them must name what the reference names. The GIF of the demo is from before this phase.

Model and configuration of this phase: Claude Opus 5.6 (`claude-opus-5-6`), adaptive thinking, Claude Code 2.1.358, auto permission mode, no subagents. The session was summarized during the phase, when its context filled up. MATLAB R2026b ran in MATLAB Online, in headless Chromium, and every line was typed in its command window. The three seeds ran beside the work of the next phases. The work of this phase ran on 2026-12-29 from 00:26 to 01:53, from 01:55 to 02:08, from 02:09 to 02:28, from 04:04 to 04:06 and from 04:58 to 05:06, in UTC. It took 287 answers, with 578 input tokens, 2,003,074 tokens written to the cache, 67,614,730 read from the cache and 450,681 output tokens.

### Phase 77: the look of plots

This phase lets a script set how a plot looks: edges, transparency, sizes of text and the box of the axes. Two functions are new, `box` and `linkaxes`, so Alisti has 500. 229 calls were typed in MATLAB R2026b for it. No source of MATLAB was read.

- `'EdgeColor'`, `'LineStyle'`, `'LineWidth'`, `'FaceAlpha'` and `'EdgeAlpha'` for bars, areas, histograms, polygons and surfaces, `'FaceColor'` for surfaces, `'MarkerFaceAlpha'` for `scatter` and `'CapSize'` for `errorbar`. The files of the plot keep the transparency.
- `ax.FontSize`, `ax.FontWeight`, `ax.LineWidth`, `box on` and `axes('FontSize', 14)`. The legend has `FontSize`, `Location` and `Orientation`.
- `grid minor` on flat, 3-D and polar axes.
- `linkaxes([a b], 'x')` keeps the same limits in two or more axes.
- `fill` draws more than one polygon.
- A color given in numbers comes back as it was given: `h.Color` is `[0.5 0.2 0.1]`.

Where MATLAB gives something else:

- The edge of a solid bar is `'none'` until a script sets it, where MATLAB gives black.
- `'Location'` of a legend is kept and changes nothing on the page.
- The minor grid cuts a step of 2 in 4 parts and any other in 5. Where MATLAB puts these lines is still to be typed.
- What `ax.Box` says after each kind of plot is not checked. The hours of MATLAB Online of December 2026 are used up, and these lines wait for January.

Two error codes are new, in English and in Portuguese: `linkaxes` and a text for the number of values that `fill` takes.

The test of the page could read an answer too early after Stop, when the machine was busy: the new worker was still loading its files. It now waits until the page says that the run ended.

Checked: the 46 batteries and the 46 `test_*.py` pass with the seed of the repository and with 777 and 31337, and `audit.py` wrote AUDIT.md again. `handles` has 11,015 sessions now, and `handles_ref.py` agrees in every value, every error and every figure left open. `test_values.py` compares 903 of the calls on objects with what MATLAB printed, and `test_refused.py` 115 that MATLAB refuses. In the three seeds, 1,232,084 values have no inexact function behind them and none differs. Of 357,456 values after an inexact function, 105 differ, by 2 ULP at most. Of 1,848 after a distribution, 555 differ, by 242 ULP at most, as before. Of 3,780 in the lines with the p-values of `corrcoef`, 763 differ. The batteries reach 398 error codes, and 348 of them must name what the reference names.

Model and configuration of this phase: Claude Opus 5.6 (`claude-opus-5-6`), adaptive thinking, Claude Code 2.1.358, auto permission mode, no subagents. MATLAB R2026b ran in MATLAB Online, in headless Chromium, and every line was typed in its command window. The three seeds ran beside the work of the next phases, and stopped once at the time limit of a command. They went on from the battery where they had stopped. The work of this phase ran on 2026-12-29 from 02:28 to 03:04, from 03:13 to 03:22, from 05:10 to 05:11, from 06:05 to 06:10, from 07:04 to 07:10 and from 07:17 to 07:20, in UTC. It took 149 answers, with 306 input tokens, 751,987 tokens written to the cache, 31,503,407 read from the cache and 197,503 output tokens.

### Phase 78: the lines of contour and the slices of pie

This phase gives the lines of `contour` as values, and objects for the slices of `pie`. One function is new, `clabel`, so Alisti has 501. 300 calls typed in MATLAB R2026b check it. No source of MATLAB was read.

- `C = contour(Z)` and `[C, h] = contour(Z)`. `C` has the same points in the same order as MATLAB. The rule was fitted to 349 levels in 282 calls typed there, and 348 of them agree bit for bit.
- `contour(Z, '--k')`, `'LineColor'`, `'LineStyle'`, `'LineWidth'`, `'LevelList'` and `'ShowText'`, and `clabel(C, h)`, which writes the height on each line.
- A cell with one `NaN` corner gives the lines of the triangle that is left, as in MATLAB. The automatic levels include the highest value, and `contourf` starts at the lowest one.
- `h = pie(x)` gives each slice and its text in turn, with `FaceColor`, `String`, `FontSize` and `Position`.
- `arrayfun`, `cellfun` and `structfun` take a function that gives strings.
- The bands of `contourf` were painted in the wrong order when the first cells were not the lowest ones, and followed the cells and not the lines. Found in a picture of the page and fixed.

Where MATLAB gives something else:

- When a level passes exactly through several points of the grid, the lines can come in another order. That is the one level of the 349 that differs.
- The lines of `contourf` have the color of the panel, where MATLAB draws them dark gray.
- `LevelListMode`, `LevelStep` and the points around a slice of `pie` are errors. `clabel` takes `C` and `h` only.

One error code is new, in English and in Portuguese: `clabel`.

Checked: the 46 batteries and the 46 `test_*.py` pass with the seed of the repository and with 777 and 31337, and `audit.py` wrote AUDIT.md again. `handles` has 12,048 sessions now, and `handles_ref.py` agrees in every value, every error and every figure left open. `test_values.py` compares 1,188 of the calls on objects and on `contour` with what MATLAB printed, and `test_refused.py` 117 that MATLAB refuses. In the three seeds, 1,249,111 values have no inexact function behind them and none differs. Of 377,014 values after an inexact function, 105 differ, by 2 ULP at most. Of 1,848 after a distribution, 555 differ, by 242 ULP at most, as before. Of 3,780 in the lines with the p-values of `corrcoef`, 763 differ. The batteries reach 398 error codes, and 349 of them must name what the reference names.

Model and configuration of this phase: Claude Opus 5.6 (`claude-opus-5-6`), adaptive thinking, Claude Code 2.1.358, auto permission mode, no subagents. MATLAB R2026b ran in MATLAB Online, in headless Chromium, and every line was typed in its command window. The three seeds ran beside the work of the next phase. The work of this phase ran on 2026-12-29 from 03:04 to 03:13, from 03:22 to 04:04, from 07:24 to 07:50, and for a moment at 08:02 and at 08:29, in UTC. It took 104 answers, with 210 input tokens, 497,088 tokens written to the cache, 21,421,603 read from the cache and 123,997 output tokens.

### Phase 79: a color for each bar and each point

This phase gives a color to each bar and to each point. No function is new, so Alisti has 501. It follows MATLAB's documentation. No call was typed in MATLAB, since its hours of December 2026 are used up. 28 questions on it wait for January. The pages of `bar` and `scatter` in the documentation were read again to check the forms of `CData`.

- `b = bar(y, 'FaceColor', 'flat')` and `b.CData(2, :) = [0.5 0 0.5]`, as in the documentation of `bar`. `CData` takes a row `[r g b]` for each bar, one color for all, or numbers for the color map.
- `scatter(x, y, s, C)` and `scatter3` with a row `[r g b]` for each point.
- `'EdgeColor', 'flat'` takes the colors of `CData` for the edges.
- `clim` and `colorbar` count the numbers of these bars.

Where MATLAB may give something else:

- `b.CData` with one color for all reads as a row for each bar.
- The key of the legend has the color of the first bar.
- Numbers in `CData` for the edges alone do not change the limits of `clim`.

The demo of the page was recorded again, since `contourf` paints its bands in another order since Phase 78 and the demo shows it.

Checked: the 46 batteries and the 46 `test_*.py` pass with the seed of the repository and with 777 and 31337, and `audit.py` wrote AUDIT.md again. `handles` has 12,323 sessions now, and `handles_ref.py` agrees in every value, every error and every figure left open. The test of the page compares the colors of the bars and of the points. In the three seeds, 1,252,996 values have no inexact function behind them and none differs. Of 380,030 values after an inexact function, 105 differ, by 2 ULP at most. Of 1,848 after a distribution, 555 differ, by 242 ULP at most, as before. Of 3,780 in the lines with the p-values of `corrcoef`, 763 differ. The batteries reach 398 error codes, and 349 of them must name what the reference names.

Model and configuration of this phase: Claude Opus 5.6 (`claude-opus-5-6`), adaptive thinking, Claude Code 2.1.358, auto permission mode, one subagent (Claude Haiku 5.5), which read two pages of the documentation. Its tokens are not in the table. The work of this phase ran on 2026-12-29 from 04:05 to 04:13, from 04:27 to 04:28 and from 08:32 to 08:52, in UTC. It took 33 answers, with 72 input tokens, 160,723 tokens written to the cache, 7,778,239 read from the cache and 40,401 output tokens.

### Phase 80: colors of the page

The owner asked for a menu to change the colors of the page, with the present look as Original and other palettes to choose from. No function is new, so Alisti has 501. No call was typed in MATLAB.

- The Colors menu has eight palettes. Original, Ocean, Forest, Amber, Graphite and High contrast are dark. Lilac and Paper are light. The menu stays open, so the palettes can be tried one after another.
- A palette changes the page, the plots already drawn, the color map, the exported files and what a script reads, as `h.Color` and `colormap`. The browser keeps the choice, and the other pages of the site keep their look.
- `_data/alisti_colors.json` has every palette. The page, the engine and the tests read that file.
- `site.css` has the hover colors and the transparent colors as variables now. Every other page was compared with the last commit, pixel by pixel. The background differs by one step of color in 255 at most, and nothing else changed but the clocks of the time page.

One old fault was found and fixed. A plot that changed while another tab was in front could keep its old picture when it came back. The new test of the page fails without the fix.

Where Alisti may surprise someone:

- `h.Color` of a line with no color of its own gives another value in another palette.
- In Lilac and Paper the color map goes from light to dark, so the highest value is still the one farthest from the surface.
- The palette is not in a profile or in a session file.

The demo of the page was recorded again, with three of the palettes.

Checked: the 47 batteries and the 47 `test_*.py` pass with the seed of the repository and with 777 and 31337, and `audit.py` wrote the same AUDIT.md. The new battery `colors` has 153 cases: 54 color maps and 99 readings of what the engine draws, all equal to NumPy bit for bit. `test_colors.py` also checks each palette: 7:1 of contrast for the text, 4.5:1 for every other color that writes text, 3:1 for the lines, and lines that stay apart with each kind of color vision deficiency. The lines of Original are the closest ones for full color vision, 11 in OKLab times 100, and those of the new palettes are 15 or more apart. In the three seeds, 1,252,996 values have no inexact function behind them and none differs, as before.

Model and configuration of this phase: Claude Opus 5.6 (`claude-opus-5-6`), adaptive thinking, Claude Code 2.1.358, auto permission mode, no subagents. The work of this phase ran from 14:25 to 16:01 on 2026-12-29, in UTC. It took 65 answers, with 134 input tokens, 491,461 tokens written to the cache, 13,118,510 read from the cache and 95,481 output tokens.

### Phase 81: an RPN calculator

The owner asked for a scientific RPN calculator on the whole screen, since code is hard to type on a phone, and for a line about it under `help`. No function is new, so Alisti has 501. No call was typed in MATLAB.

- A Calculator button in the menu and the line under `help` open it. It has 44 keys, and 2nd and hyp give most of them another function. Every key is in sight at 375×667, at 360×560 and on a phone on its side.
- `src/calculator.js` has the stack, the number being typed, undo and the three ways to show a number. Each operation runs through the functions of the command line, so a key and a line give the same double.
- STO writes `A = value` on the command line. RCL lists the single numbers of Memory.
- A keyboard, copy and paste work. The stack stays in the browser, and `#calculator` in the address opens it again after a reload. The back button of a phone closes it.

One old fault was found by the owner and fixed in the commit before this one. With 12 files in the Editor, an example did not open, and Run ran the file in front again. An example now takes the place of the oldest one with no changes.

Where Alisti may surprise someone:

- The display shows 12 digits, so `0.1 + 0.2` is 0.3 there. Copy and STO take the whole number.
- The calculator starts in radians.
- `%` keeps y on the stack, so 200 ENTER 10 % + gives 220.
- STO says that the number was saved when the line is sent. If a script is still running, the line waits for it.

The demo of the page was recorded again, with the calculator in it.

Checked: the 48 batteries and the 48 `test_*.py` pass with the seed of the repository and with 777 and 31337. The new battery `calculator` has 9,567 cases, and 4,410 of them are sessions with 28,758 keys in all. `test_calculator.py` runs each key again in Python and compares the whole stack. `test_page.py` uses the calculator on the page, in three sizes of a phone and one of a computer. In the three seeds, 1,263,831 values have no inexact function noted behind them, and one differs, by 1 ULP. It is an `nthroot` with an n that is not whole, on the calculator, which `test_functions.py` lets differ by 1 ULP too.

Model and configuration of this phase: Claude Opus 5.6 (`claude-opus-5-6`), adaptive thinking, Claude Code 2.1.358, auto permission mode, no subagents. The work of this phase ran from 16:08 to 18:32 on 2026-12-29, in UTC. It took 123 answers, with 298 input tokens, 670,534 tokens written to the cache, 25,656,800 read from the cache and 176,928 output tokens.

### Phase 82: only the tests that a change reaches

This phase is not from a finding. The owner asked for it on 2026-12-29, since the long runs repeated tests that a change could not affect. No test was taken out, and the three seeds stay. The result of a battery now counts only for the files of `src/` that it needs, and `run_all.py` skips a test when every file it read is the same. The 48 batteries ran again with their smaller pages. Their results are the same as in the last commit, but for the five cases of `rng('shuffle')`, which come from the clock. `AUDIT.md` did not change.

The owner also asked for a check on GitHub that runs no test. `run_all.py --check` compares `tests/record.json` with the files. It trusts the record, so it finds a test that was forgotten, and it cannot find a record written by hand.

The owner found that ENTER on the calculator did not show the number going up. The line for typing now stays empty under the stack, with a cursor.

Model and configuration of this phase: Claude Opus 5.6 (`claude-opus-5-6`), adaptive thinking, Claude Code 2.1.358, auto permission mode, no subagents. The work of this phase ran from 18:38 to 20:48 on 2026-12-29, in UTC. It took 71 answers, with 156 input tokens, 274,096 tokens written to the cache, 14,234,427 read from the cache and 96,153 output tokens.

### Tokens and times of this work, up to 2026-12-29, 20:48 UTC

Review 2 set the order of the fix phases: 63 to 66 first, then 58 to 62 of review 1, then 67. Phase 68 took what was left open, Phase 69 the short functions of finding 297, Phase 70 the decisions to check in MATLAB, Phase 71 the functions of matrices, Phase 72 the integrals and the outputs that were missing, Phase 73 the forms that were missing, Phase 74 the lists of outputs and eval, Phase 75 the reading of the axes, Phase 76 the objects of plots, Phase 77 the look of plots, Phase 78 the lines of contour and the slices of pie, Phase 79 a color for each bar and each point, Phase 80 a menu of colors, Phase 81 an RPN calculator, and Phase 82 only the tests that a change reaches. This table adds up what each one took so far. The numbers of each line are the ones written in the note of that phase, here or in `full-revision-1.md`. They come from the usage that Claude Code records for each answer of the model, each answer counted once. The time is from the first to the last answer of the phase, with the waits for the batteries inside it.

| Work | When (UTC) | Time | Answers | Input, not cached | Written to the cache | Read from the cache | Output |
|---|---|---|---|---|---|---|---|
| The review itself | 2026-12-26, 17:07 to 19:10 | 2 h 03 | 100 | 200 | 519,042 | 23,802,815 | 210,592 |
| Phase 63 | 2026-12-26, 19:46 to 23:22 | 3 h 36 | 308 | 618 | 1,218,022 | 71,548,971 | 510,440 |
| Phase 64 | 2026-12-26, 23:22, to 2026-12-27, 01:44 | 2 h 22 | 145 | 290 | 657,172 | 33,207,779 | 267,950 |
| Phase 65 | 2026-12-27, 01:44 to 04:00 | 2 h 16 | 140 | 280 | 592,985 | 30,008,651 | 167,125 |
| Phase 66 | 2026-12-27, 04:00 to 06:32 | 2 h 32 | 157 | 314 | 639,848 | 34,269,194 | 197,485 |
| Phase 58 | 2026-12-27, 06:32 to 08:51 | 2 h 19 | 214 | 428 | 769,367 | 46,979,567 | 228,421 |
| Phase 59 | 2026-12-27, 08:52 to 10:24 | 1 h 32 | 54 | 110 | 110,587 | 13,959,832 | 40,296 |
| Phase 60 | 2026-12-27, 10:25 to 12:38 | 2 h 13 | 176 | 352 | 636,400 | 36,540,349 | 195,667 |
| Phase 61 | 2026-12-27, 12:43 to 16:47 | 4 h 04 | 186 | 378 | 699,270 | 41,084,994 | 254,647 |
| Phase 62, first part | 2026-12-27, 16:48 to 18:13 | 1 h 25 | 150 | 308 | 407,031 | 35,826,735 | 152,851 |
| Phase 62, second part | 2026-12-27, 18:24 to 19:50, and 2026-12-28, 02:04 to 02:22 | 1 h 44 | 149 | 310 | 1,193,607 | 28,498,695 | 230,832 |
| Phase 67 | 2026-12-28, 02:24 to 07:04 | 4 h 40 | 483 | 986 | 3,501,471 | 101,853,902 | 663,609 |
| Header and footer | 2026-12-28, 07:04 to 07:20 | 0 h 16 | 21 | 44 | 65,722 | 4,599,336 | 15,479 |
| Longer demo | 2026-12-28, 07:21 to 08:00 | 0 h 40 | 31 | 66 | 202,994 | 8,265,983 | 33,414 |
| Phase 68 | 2026-12-28, 08:01 to 09:02 | 1 h 01 | 128 | 258 | 923,081 | 27,565,142 | 242,057 |
| Phase 69 | 2026-12-28, 09:02 to 10:47 | 1 h 45 | 144 | 294 | 836,181 | 33,188,150 | 192,775 |
| Phase 70 | 2026-12-28, 10:47 to 15:26, and 16:25 to 16:57 | 5 h 11 | 167 | 354 | 1,156,861 | 34,618,695 | 218,199 |
| Phase 71 | 2026-12-28, 15:26 to 16:25, and 16:57 to 18:33 | 2 h 35 | 146 | 310 | 900,304 | 32,988,488 | 238,311 |
| Phase 72 | 2026-12-28, 19:18 to 20:02, and 21:16 to 21:42 | 1 h 10 | 123 | 248 | 816,583 | 26,899,957 | 205,790 |
| Phase 73 | 2026-12-28, 20:02 to 20:46, 21:44 to 21:46, and 22:58 to 23:18 | 1 h 06 | 117 | 236 | 695,074 | 29,005,700 | 154,522 |
| Phase 74 | 2026-12-28, 20:46 to 21:16, 21:46 to 22:05, and 23:21 to 00:26 of 2026-12-29 | 1 h 54 | 96 | 198 | 481,979 | 22,793,460 | 121,940 |
| Phase 75 | 2026-12-28, 22:05 to 22:58, 23:18 to 23:21, and 2026-12-29, 01:53 to 01:55 and 02:08 to 02:09 | 1 h 01 | 105 | 214 | 739,765 | 23,347,880 | 201,545 |
| Phase 76 | 2026-12-29, 00:26 to 01:53, 01:55 to 02:08, 02:09 to 02:28, 04:04 to 04:06, and 04:58 to 05:06 | 2 h 10 | 287 | 578 | 2,003,074 | 67,614,730 | 450,681 |
| Phase 77 | 2026-12-29, 02:28 to 03:04, 03:13 to 03:22, 05:10 to 05:11, 06:05 to 06:10, 07:04 to 07:10, and 07:17 to 07:20 | 1 h 01 | 149 | 306 | 751,987 | 31,503,407 | 197,503 |
| Phase 78 | 2026-12-29, 03:04 to 03:13, 03:22 to 04:04, 07:24 to 07:50, 08:02, and 08:29 | 1 h 18 | 104 | 210 | 497,088 | 21,421,603 | 123,997 |
| Phase 79 | 2026-12-29, 04:05 to 04:13, 04:27 to 04:28, and 08:32 to 08:52 | 0 h 29 | 33 | 72 | 160,723 | 7,778,239 | 40,401 |
| Phase 80 | 2026-12-29, 14:25 to 16:01 | 1 h 36 | 65 | 134 | 491,461 | 13,118,510 | 95,481 |
| Phase 81 | 2026-12-29, 16:08 to 18:32 | 2 h 24 | 123 | 298 | 670,534 | 25,656,800 | 176,928 |
| Phase 82 | 2026-12-29, 18:38 to 20:48 | 2 h 10 | 71 | 156 | 274,096 | 14,234,427 | 96,153 |
| Total | | 58 h 33 | 4,172 | 8,550 | 22,612,309 | 922,181,991 | 5,925,091 |

Every line but the last nineteen before the total ran on Claude Fable 5.2 (`claude-fable-5-2`), effort level `high`, adaptive thinking, in Claude Code, one session that was summarized many times. The second part of Phase 62 ran on Claude Opus 5.6 (`claude-opus-5-6`), effort level `xhigh`, adaptive thinking, in Claude Code, in two sessions, with no subagent. Phase 67, the work on the header and footer, the demo and Phases 68 to 82 ran on Claude Opus 5.6 too, with effort level `xhigh` at the start and another level later. The line of the header and footer also has the commit of Phase 67. Phase 59 also used one subagent (Claude Haiku 5.5), which is not in the table: 2 answers, 4 of input not cached, 11,798 written to the cache, 4,486 read from the cache, 1,575 of output.

Only the first part of Phase 62 ran on Claude Fable 5.2. The owner moved the rest to another model on 2026-12-27, when the usage limit of this one was almost reached. The two notes of Phase 62 in `full-revision-1.md` say what each part did. The line of the second part also holds the first work on Phase 67, which was done while the batteries ran.