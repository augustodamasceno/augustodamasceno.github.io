# Alisti audit: where NumPy and Alisti differ

Every case of the test batteries where Alisti and NumPy give a different double, with the exact value.
Made by `alisti/tests/audit.py` from the `tests/*.json` files. Do not edit by hand.

Alisti's functions and arrays have the same interface as MATLAB's, and NumPy's results. So it is checked against NumPy, and this file
lists where the two differ. Where MATLAB and NumPy differ only by convention, Alisti follows MATLAB: a tie of
`round` goes away from 0 (`round(2.5)` is `3`, `numpy.round` gives `2`), `atan2` of two zeros is `0`, and
`hypot` with a NaN is NaN. Those cases have a section of their own and are left out of the other tables. So do the
values where MATLAB has a rule of its own, such as the last bit of `a:s:b`.

## How the exact value is found

Each function is computed with [mpmath](https://mpmath.org/) at 400 bits, from the same input double.
That value is rounded once to the nearest double, ties to even. This is the correctly rounded result
that IEEE 754-2019 (section 9.2) recommends for these functions. The error of each side is
`|result - exact| / ULP`. An error of 0.5 ULP or less means the result is the correctly rounded one.

A second library checks every exact value: [MPFR](https://www.mpfr.org/), through gmpy2. MPFR rounds each
function correctly to the precision asked, and its authors prove it for every function
([algorithms](https://www.mpfr.org/algorithms.pdf)). Asked for a double, it gives the correctly rounded double.
When mpmath and MPFR give another double, the tests stop.

`+ - * /`, `sqrt`, `abs`, `floor`, `ceil` and `round` have one right answer under IEEE 754.
`round(x, n)` follows `numpy.round(x, n)` step by step. Alisti gives the same double as NumPy for all of them,
in every case but the ties of `round`.

## Summary

The function battery has 15540 cases over the 25 functions with a NumPy twin. Alisti and NumPy differ in 726 of them.

Correctly rounded counts only the cases with finite, nonzero inputs and a real result. For zero, inf and nan
C11 Annex F fixes the result, and Alisti gives the same double as NumPy in all of them but MATLAB's conventions.

| Function | Cases | Differ from NumPy | Alisti correctly rounded | NumPy correctly rounded |
|----------|------:|------------------:|-------------------------:|------------------------:|
| `sin` | 321 | 0 | 316 of 316 | 316 of 316 |
| `cos` | 321 | 0 | 316 of 316 | 316 of 316 |
| `tan` | 321 | 0 | 315 of 316 | 315 of 316 |
| `asin` | 321 | 0 | 309 of 309 | 309 of 309 |
| `acos` | 321 | 0 | 309 of 309 | 309 of 309 |
| `atan` | 321 | 0 | 316 of 316 | 316 of 316 |
| `sinh` | 321 | 0 | 236 of 268 | 236 of 268 |
| `cosh` | 321 | 0 | 277 of 316 | 277 of 316 |
| `tanh` | 3334 | 726 | 2916 of 3295 | 2724 of 3295 |
| `asinh` | 321 | 0 | 277 of 316 | 277 of 316 |
| `acosh` | 321 | 0 | 270 of 306 | 270 of 306 |
| `atanh` | 321 | 0 | 279 of 309 | 279 of 309 |
| `exp` | 321 | 0 | 316 of 316 | 316 of 316 |
| `expm1` | 321 | 0 | 254 of 269 | 254 of 269 |
| `log` | 321 | 0 | 312 of 312 | 312 of 312 |
| `log10` | 321 | 0 | 297 of 312 | 297 of 312 |
| `log2` | 321 | 0 | 312 of 312 | 312 of 312 |
| `log1p` | 321 | 0 | 302 of 314 | 302 of 314 |
| `sqrt` | 321 | 0 | 312 of 312 | 312 of 312 |
| `abs` | 321 | 0 | 316 of 316 | 316 of 316 |
| `floor` | 321 | 0 | 316 of 316 | 316 of 316 |
| `ceil` | 321 | 0 | 316 of 316 | 316 of 316 |
| `round` | 972 | 0 | 328 of 328 | 328 of 328 |
| `atan2` | 745 | 0 | 556 of 556 | 556 of 556 |
| `hypot` | 3748 | 0 | 3547 of 3556 | 3547 of 3556 |

## Values that follow MATLAB's own rule

For these MATLAB has a rule of its own for the value, which NumPy does not share: the last bit of a range, the bins
of a histogram, what a function gives for `Inf`, the size and the class of an empty result. Alisti follows MATLAB. Each rule was found by typing calls in MATLAB
R2026b and fitting a rule to what it printed. `tests/matlab_ranges.json` and `tests/matlab_values.json` hold the calls
and MATLAB's answers, and `test_ranges.py` and `test_values.py` compare Alisti with every one. The references of the
other tests take the same rule, so these cases are left out of the tables below. One example of each, where NumPy
has the function:

| Rule | Calls typed in MATLAB | Example | Alisti, as MATLAB | NumPy |
|------|----------------------:|---------|-------------------|-------|
| `a:s:b` | 583 | `x = 0:0.1:0.3; r = x(3)` | `0.19999999999999998` | `0.2` |
| `linspace` | 223 | `x = linspace(0.0, 1.0, 6); r = x(4)` | `0.6` | `0.6000000000000001` |
| The count of `linspace` and `logspace` | 47 | `r = linspace(1, 2, 2.5)` | `[1.0 2.0]` | error: TypeError |
| `for k = a:s:b` | 38 | `for k = -1:0.1:1, r = k; if k > 0, break, end, end` | `0.10000000000000009` | `0.09999999999999964` |
| `mod` and `rem` | 575 | `r = mod(0.3, 0.1)` | `0.0` | `0.09999999999999998` |
| `gradient` | 32 | `r = gradient([0 1 9], [0 1 3])` | `[1.0 3.0 4.0]` | `[1.0 2.0 4.0]` |
| `polyval` | 18 | `r = polyval([1 2], Inf)` | `inf` | `nan` |
| `histcounts` and `histogram` | 516 | `[n, r] = histcounts([1 2 2 3 5], 3)` | `[1.0 2.4000000000000004 3.8000000000000003 5.2]` | `[1.0 2.333333333333333 3.6666666666666665 5.0]` |
| `inv` and `\` of a singular matrix | 39 | `r = inv([1 2; 2 4])` | `[inf inf; inf inf]` | error: LinAlgError |
| `cond` of a singular matrix | 36 | `r = cond(0, 1)` | `nan` | `inf` |
| Complex functions: `NaN` and the side of the cut | 141 | `r = atanh(-2)` | `-0.5493061443340549 - 1.5707963267948966i` | `-0.5493061443340549 + 1.5707963267948966i` |
| Complex arithmetic with `Inf` and `NaN` | 140 | `r = Inf * 1i` | `0.0 + infi` | `nan + infi` |
| `rng`, `rand` and `randi` | 43 | `rng(0); r = rand(1, 2)` | `[0.8147236863931789 0.9057919370756192]` | `[0.5488135039273248 0.7151893663724195]` |
| `int64` and `uint64` of a typed whole number | 17 | `r = int64(9007199254740993)` | `9007199254740993` | `9007199254740992` |
| `trapz` and `cumtrapz` with `Inf` | 10 | `r = trapz([1 Inf 3i])` | `inf + 1.5i` | `nan + nani` |
| `fft` and `ifft` with `NaN` | 11 | `r = abs(fft([1 NaN]))` | `[nan nan]` | `[nan nan]` |
| `beta`, `poisspdf` and `binopdf` with `Inf` | 44 | `r = beta(Inf, 1)` | `nan` | NumPy has no such function |
| `evalfr` at a pole, `Inf` and `NaN` | 51 | `r = evalfr(tf(1, [1 -1]), 1)` | `inf` | NumPy has no such function |
| `lsim`: hold or lines | 80 | `r = lsim(tf(1, [1 1]), [0 1 1 1], 0:3)` | `[0.0; 0.0; 0.6321205588285577; 0.8646647167633873]` | NumPy has no such function |
| `tf`: nothing in the numerator | 42 |  |  | NumPy has no such function |
| The tokens of `regexp` and `regexprep` | 118 |  |  | NumPy has no such function |
| `residue` with `k` | 10 |  |  | NumPy has no such function |
| `sprintf`: empty values, `%s` with numbers, flags, escapes | 1066 | `r = sprintf('%s,%+x,%.0d', [72 105], 255, 0)` | `'Hi,ff,'` | NumPy has no such function |
| `num2str` of a number and of a matrix | 417 | `r = num2str(1e16)` | `'1e+16'` | `10000000000000000` |
| `num2str(A, format)` | 138 | `r = num2str([1 10 100], '%d,')` | `'1, 10,100,'` | NumPy has no such function |
| `string` of numbers | 232 | `r = char(string(complex(1, 0)))` | `'1+0i'` | `(1+0j)` |
| `mat2str` | 403 | `r = mat2str([1+2i -0])` | `'[1+2i 0]'` | `[ 1.+2.j -0.+0.j]` |
| Empty pieces in `[ ]` | 778 | `r = size([zeros(1,0), zeros(0,3)])` | `[0.0 3.0]` | error: ValueError |
| Cells and strings in `[ ]` | 248 | `r = size([{1}, ''])` | `[1.0 1.0]` | NumPy has no such function |
| `find`: sizes and classes | 81 | `r = size(find(0))` | `[0.0 0.0]` | `[1.0 0.0]` |
| `diff` of one value | 178 | `r = size(diff(5))` | `[0.0 0.0]` | `[1.0 0.0]` |
| `movmean` with `'Endpoints', 'discard'` | 75 | `r = size(movmean(5, 3, 'Endpoints', 'discard'))` | `[1.0 0.0]` | NumPy has no such function |
| `extractBetween` with nothing found | 34 | `r = size(extractBetween('abc', 'x', 'y'))` | `[0.0 1.0]` | NumPy has no such function |
| `conv` and `conv2` with an empty value | 195 | `r = conv(zeros(1,0), [1 2])` | `[0.0 0.0]` | error: ValueError |
| `trapz` and `cumtrapz` with no values | 83 | `r = trapz([])` | `0.0` | `[]` |
| Logical values that stay logical | 141 | `r = median([true false])` | `1.0` | `0.5` |
| `mode` with `NaN` | 49 | `[m, r] = mode([NaN NaN])` | `1.0` | NumPy has no such function |
| `freqz` and `xcorr`: rows and columns | 146 | `r = size(xcorr(5, [1 2 3]))` | `[5.0 1.0]` | NumPy has no such function |
| `strrep` with a string | 155 | `r = isstring(strrep('abc', 'b', "X"))` | `1.0` | NumPy has no such function |
| `'all'` in the place of the dimension | 191 | `r = size(max(zeros(0, 3), [], 'all'))` | `[0.0 1.0]` | error: ValueError |
| `'omitnan'` and `'includenan'` | 327 | `r = var([NaN 5], 'omitnan')` | `0.0` | `nan` |
| `cat` | 35 | `r = size(cat(1, [], [1 2]))` | `[1.0 2.0]` | error: ValueError |
| `deal` | 14 | `[a, r] = deal(7)` | `7.0` | NumPy has no such function |
| `ndims` | 13 | `r = ndims(5)` | `2.0` | `0.0` |
| `find(X, n, 'last')` | 64 | `r = find([0 1 1 1], 2, 'last')` | `[3.0 4.0]` | NumPy has no such function |
| `interp1(v, xq)` | 50 | `r = interp1([10 20 30], 0)` | `nan` | `10.0` |
| `rng default` | 12 | `rng default r = rand` | `0.8147236863931789` | `0.5488135039273248` |
| figure, close, clf, hold, pause and drawnow | 18 |  |  | NumPy has no such function |
| end inside a call in an index | 43 |  |  | NumPy has no such function |
| several outputs of a handle | 20 |  |  | NumPy has no such function |
| calls that give no value | 3 |  |  | NumPy has no such function |
| ~ for an input that is not used | 19 |  |  | NumPy has no such function |
| a comma at the end of a row | 30 |  |  | NumPy has no such function |
| A .\ B | 44 |  |  | NumPy has no such function |
| numbers in base 16 and 2, and 1d3 | 49 |  |  | NumPy has no such function |
| ranges of letters | 19 |  |  | NumPy has no such function |
| order of strings and s{k} | 53 |  |  | NumPy has no such function |
| for (k = 1:3) | 23 |  |  | NumPy has no such function |
| a statement after the condition, on the same line | 35 |  |  | NumPy has no such function |
| more forms of the language | 22 |  |  | NumPy has no such function |

## Calls that MATLAB refuses

Code that runs in Alisti must run in MATLAB, so Alisti stops where MATLAB stops. NumPy takes most of these: it
counts `True` as 1, and has no rule for the text of MATLAB. `tests/matlab_refused.json` holds the calls, each typed
in MATLAB R2026b, where it ended in an error, and `test_refused.py` checks that Alisti stops at every one.

| What MATLAB refuses | Calls typed in MATLAB | Example | Alisti |
|---------------------|----------------------:|---------|--------|
| A logical value where MATLAB wants a number | 236 | `sin(true)` | error `nological` |
| Text where MATLAB wants a number | 67 | `sin('')` | error `text` |
| A value MATLAB does not take: nthroot | 18 | `nthroot(-27, 0)` | error `oddroot` |
| A value MATLAB does not take: trapz | 17 | `trapz([0 1 3], [1 2i 3], 1)` | error `trapz` |
| A value MATLAB does not take: MException | 13 | `MException('shop:price', 'No price for %s', [])` | error `fmtone` |
| A value MATLAB does not take: polyint | 4 | `polyint([1; 2; 3])` | error `rowvec` |
| A value MATLAB does not take: filter | 10 | `r = filter(1, 0, [1 2 3]);` | error `filtera0` |
| A value MATLAB does not take: cond | 8 | `cond(zeros(0,3), 1)` | error `square` |
| A value MATLAB does not take: optimset | 142 | `optimset('TolX', NaN)` | error `optvalue` |
| A value MATLAB does not take: tf | 11 | `G = tf([], 1);` | error `vector` |
| Text with a logical value | 32 | `[true 'a']` | error `logicaltext` |
| A string compared with a number | 69 | `"a" == 1` | error `strcompare` |
| A size vector in a column | 24 | `zeros([2; 3])` | error `sizes` |
| Plots | 244 | `pie(true)` | error `nological` |
| Forms MATLAB does not read | 12 | `_a = 2;` | error `namestart` |
| A value MATLAB does not take: accumarray | 10 | `r = class(accumarray([1; 2], true, [], @max, 5));` | error `accfill` |
| A cell array with a string in [ ] | 6 | `r = [{[]}, "b"];` | error `cellstring` |
| Figure, close, clf, hold, pause and drawnow | 30 | `figure(0); r = 1;` | error `fignum` |
| End inside a call in an index | 3 | `x = 1:10; r = min(end, 3);` | error `endidx` |
| Several outputs of a handle | 8 | `f = @(x) x; [a, b] = f(1); r = 1;` | error `outputs` |
| Calls that give no value | 3 | `f = @(x) disp(x); y = f(3); r = 1;` | error `noval` |
| ~ for an input that is not used | 4 | `f = @(~x) 1; r = 1;` | error `unexpected` |
| A comma at the end of a row | 5 | `r = [1,,2];` | error `unexpected` |
| A .\ B | 6 | `r = 2 . \ 4;` | error `char` |
| Numbers in base 16 and 2, and 1d3 | 14 | `r = 0x;` | error `unexpected` |
| Ranges of letters | 24 | `r = 97:'e';` | error `colontext` |
| Fprintf(1, ...) | 1 | `r = sprintf(1, 'x');` | error `fmtarg` |
| Order of strings and s{k} | 12 | `r = "abc" < {"abd"};` | error `cellop` |
| For (k = 1:3) | 5 | `for (k = 1:3, s = k; end, r = s;` | error `paren` |
| A statement after the condition, on the same line | 2 | `r = 0; switch 2 case 2 r = 1; end` | error `unexpected` |
| More forms of the language | 4 | `r = (1:2):3;` | error `scalar` |
| All in the place of the dimension | 29 | `r = prod('ab', 'all');` | error `text` |
| Omitnan and includenan | 31 | `r = sum([1 NaN 3], 'nan');` | error `outtype` |
| Cat | 14 | `r = cat();` | error `arity` |
| Deal | 6 | `r = deal(1, 2);` | error `deal` |
| Ndims | 3 | `r = ndims();` | error `arity` |
| Find with first and last | 11 | `r = find([0 1 1], 0);` | error `integer` |
| Interp1 with two values | 12 | `r = interp1(10, 1);` | error `interpfew` |
| Rng default | 14 | `rng -1; r = 1;` | error `structop` |
| Single and integer values in each place | 160 | `r = cos(int8(0));` | error `typed` |
| An output that does not exist | 18 | `[r] = log2(int8([1 2 3]));` | error `typed` |
| Complex values in each place | 111 | `r = mod((7)*(1+0.5i), 3);` | error `realonly` |
| Accumarray, sort and others with other classes | 16 | `r = num2str({1});` | error `cellop` |
| Logical values in each place | 1 | `r = residue([-12; 8], true, []);` | error `polecount` |
| Missing | 2 | `r = ismissing();` | error `arity` |
| Values that were taken by mistake | 125 | `randperm('a', 3)` | error `text` |
| The later places | 151 | `r = iqr([1 2; 3 10], []);` | error `dim` |
| Single and integer values in the later places | 146 | `r = cumtrapz(true, int8([1 4 9]));` | error `intmix` |
| Weights of var and std, and corrcoef of two numbers | 71 | `r=corrcoef("a",1);` | error `strop` |
| Symmetric transforms | 11 | `r=ifft([1 2 3],'');` | error `ifftopt` |
| Deleting with a literal [] | 102 | `A=1:4; e=[]; A(1)=e; r=A;` | error `assign` |
| Names of the operators | 111 | `r=plus(5);` | error `arity` |
| Ranges and logic operators with odd values | 9 | `r=1:"";` | error `strop` |
| Helpers of text | 154 | `r=deblank();` | error `arity` |
| Helpers of cells and structs | 89 | `r=cell2mat();` | error `arity` |
| Order, extent and shape of an array | 121 | `r=issymmetric();` | error `arity` |
| Values compared by isequaln | 2 | `r=isequaln();` | error `arity` |
| Missing in a variable | 141 | `r=sum(missing);` | error `strop` |
| Decisions checked in MATLAB | 73 | `r=factor(-6);` | error `wholenum` |
| Switch | 30 | `r=0; switch [], case 0, r=1; end;` | error `switchvalue` |
| Sprintf that names the place of a value | 6 | `r=sprintf('%1$d',"5");` | error `strnum` |
| Several outputs | 1 | `x=1:3; [x(2), x(end)] = deal([], 5); r=x;` | error `assign` |
| Sscanf | 18 | `r=sscanf('5',5);` | error `onetext` |
| A value put in an array of another class | 54 | `x=[1 2 3]; x(2)={7}; r={class(x),size(x)}; if ~iscell(x)&&~isstring(x), r{3}=double(x); end, if isstring(x), r{3}=x(2); end;` | error `cellop` |
| Matrix functions | 144 | `r=logm('a');` | error `text` |
| Lsqnonneg | 21 | `r=lsqnonneg("a",1);` | error `strop` |
| An empty array that takes values | 190 | `x=zeros(0,3); x(:,4)=[]; r=size(x);` | error `index2` |
| Quadgk | 47 | `[q,e]=quadgk(@(x)5,0,1); r=q;` | error `integralsize` |
| Quad, quadl and quadv | 65 | `[q,n]=quad(@(x)5,0,1); r=q;` | error `integralsize` |
| Integral | 10 | `r=integral(@(x)x>0.5,0,1);` | error `integralclass` |
| Del2 | 27 | `r=del2([]);` | error `novalues` |
| Histcounts | 2 | `[n,e,b]=histcounts('abc',2); r=b;` | error `text` |
| Polyfit and polyval | 36 | `r=polyval([1 2],3,[],[]);` | error `polymu` |
| Filter | 29 | `[a,b,c]=filter(1,1,1); r=1;` | error `outputs` |
| Log2 | 25 | `[f,e]=log2(1i); r=f;` | error `realonly` |
| Corrcoef | 45 | `[R,P,RL,RU]=corrcoef([1 2 3 4]*1i,[1 3 2 5]); r=R;` | error `realonly` |
| Integral2 | 1 | `r=integral2(@(x,y)x>y,0,1,0,1);` | error `integralclass` |
| Single matrices | 265 | `r=single([4 2;1 3])\3;` | error `solve` |
| Fewer rows than columns | 20 | `r=true(2)\3;` | error `solve` |
| One letter and an integer | 7 | `r='a'/int8([1 2]);` | error `typed` |
| Reverse | 42 | `r=cumsum({1},'reverse');` | error `cellop` |
| Sort and sortrows | 52 | `r=sort('cab','MissingPlacement','last');` | error `ordertype` |
| Issorted | 54 | `r=issorted('cab','MissingPlacement','last');` | error `ordertype` |
| Rng | 23 | `rng(-1); r=1;` | error `integer` |
| ComparisonMethod | 114 | `r=sort(["b" "a"],'ComparisonMethod','abs');` | error `ordertype` |
| Max and min | 15 | `r=max([1+1i -2;NaN 2],[],2,'C','a');` | error `orderopt` |
| A list of places on the left | 23 | `c=cell(1,3);[c{:}]=5;r=c;` | error `multi` |
| The first of a list | 9 | `r=evalc(5);` | error `notfn` |
| Eval | 19 | `eval();` | error `arity` |
| The stack of an error | 1 | `try,error('m');catch e,r=e.stack(1).name;end;` | error `index` |
| The ends of an axis | 9 | `clf; r=title;` | error `fn` |
| Axis | 11 | `clf; plot(1:3);axis foo;r=1;` | error `axis` |
| The limits of polar axes | 1 | `clf; r=rlim;` | error `readpolar` |
| The properties of a plot | 45 | `clf; h=drawnow;r=1;` | error `fn` |
| The class of an object | 3 | `clf; h=plot(1:3);h(2)=3;r=class(h);` | error `handleassign` |
| The properties of axes | 11 | `clf; c=colorbar;c.Parent=gca;r=1;` | error `noset` |
| Get and set | 13 | `clf; r=get(5.5);` | error `gone` |
| Objects that go and stay | 6 | `clf; delete(3);r=1;` | error `gone` |
| The properties of a figure | 3 | `clf; f=figure('Foo',1);r=1;` | error `noprop` |
| Legend and colorbar as objects | 1 | `clf; h=plot(1:3);legend(3,'a');r=1;` | error `needtext` |
| The look of surfaces | 11 | `clf; h=surf(magic(4),'q',1);r=1;` | error `surfsize` |
| The look of bars, areas and markers | 10 | `clf; h=plot(1:3,'q',1);r=1;` | error `linespec` |
| The look of polygons | 2 | `clf; h=fill([0 1 1],[0 0 1],[2 2 1],[0 0 1],'g');r=1;` | error `arity` |
| The look of the axes | 3 | `clf; a=gca;a.FontSize=0;r=1;` | error `propvalue` |
| Linkaxes | 7 | `clf; linkaxes();r=1;` | error `arity` |
| Strings from arrayfun, cellfun and structfun | 3 | `r=cellfun(@(s) s,{"a",1});` | error `uniform` |
| The lines of contour | 2 | `clf; r=contour([1 2;3 4],[2 NaN]);` | error `levels` |

## Conventions that follow MATLAB

In these cases of the battery Alisti gives MATLAB's value, which is not NumPy's. The reference of the tests
(`numeric_ref.py`) writes each rule with NumPy's functions, and `test_functions.py` checks that every other case
is NumPy's own function bit for bit.

| Function | Cases of the convention | Input | Alisti, as MATLAB | NumPy |
|----------|------------------------:|-------|-------------------|-------|
| `round` | 23 | `0.5` | `1.0` | `0.0` |
|  |  | `362.5` | `363.0` | `362.0` |
|  |  | `32.5` | `33.0` | `32.0` |
|  |  | `210.5` | `211.0` | `210.0` |
| `atan2` | 6 | `0.0, -0.0` | `0.0` | `3.141592653589793` |
|  |  | `-0.0, 0.0` | `0.0` | `-0.0` |
|  |  | `-0.0, -0.0` | `0.0` | `-3.141592653589793` |
| `hypot` | 8 | `inf, nan` | `nan` | `inf` |
|  |  | `-inf, nan` | `nan` | `inf` |
|  |  | `nan, inf` | `nan` | `inf` |
|  |  | `nan, -inf` | `nan` | `inf` |
| `^` | 3 | `1.0, nan` | `nan` | `1.0` |
|  |  | `nan, 0.0` | `nan` | `1.0` |
|  |  | `nan, -0.0` | `nan` | `1.0` |

The same holds for complex values: `z ^ 0` with a NaN in `z` is NaN, and the `angle` of a zero is 0 for any
signs of its parts. The table of `complex.js` counts them in a column of their own.

The next table counts, in the cases that differ, which side gives the correctly rounded value.

| Function | Alisti | NumPy | Neither | Special inputs |
|----------|-------:|------:|--------:|---------------:|
| `tanh` | 459 | 267 | 0 | 0 |

Closer to the exact value: Alisti in 459 cases, NumPy in 267.

## `tanh`

`tanh` in Alisti is its own (`src/special.js`): `expm1`, then a quotient whose rounding errors are put back.
`Math.tanh` from V8 gives the same doubles as glibc's `tanh`, and both are 2 ULP from the exact value in about 1
case in 200. NumPy 2.5.5 does not call glibc here. On x86-64 with AVX2 and FMA it runs its own SIMD `tanh`,
converted from Intel's SVML (`simd_tanh_f64` in
[`loops_hyperbolic.dispatch.cpp.src`](https://github.com/numpy/numpy/blob/v2.5.5/numpy/_core/src/umath/loops_hyperbolic.dispatch.cpp.src)).
Alisti's and NumPy's are each within 1 ULP of the exact value, so they can be 2 ULP from each other. Lines and
scripts that call `tanh` are checked against the same steps in Python (`numeric_ref.tanh1`), bit for bit.

Alisti is not always the correct one. In 267 cases NumPy gives the correctly rounded
value and Alisti does not, and in 0 neither does. Those rows are marked below.
Alisti keeps `Math.tanh` because it is correctly rounded in more cases than NumPy and never more than
1.163 ULP off in this battery.

| Input | Alisti | NumPy (`numpy.tanh`) | Exact, rounded | Alisti error (ULP) | NumPy error (ULP) | Correct |
|-------|--------|-------|----------------|-------------------:|------------------:|---------|
| `-2.9267607582733035` | `-0.9942768733249655` | `-0.9942768733249656` | `-0.9942768733249655` | 0.372 | 0.628 | Alisti |
| `-2.35243575880304` | `-0.9820602202343768` | `-0.9820602202343769` | `-0.9820602202343768` | 0.422 | 0.578 | Alisti |
| `1.5305203362368047` | `0.91051359533982` | `0.9105135953398201` | `0.91051359533982` | 0.266 | 0.734 | Alisti |
| `-2.806261235382408` | `-0.9927228828018225` | `-0.9927228828018226` | `-0.9927228828018225` | 0.387 | 0.613 | Alisti |
| `4.826993118040264` | `0.9998716697094627` | `0.9998716697094626` | `0.9998716697094627` | 0.411 | 0.589 | Alisti |
| `3.1538854190148413` | `0.996362447050136` | `0.9963624470501359` | `0.996362447050136` | 0.452 | 0.548 | Alisti |
| `-5.473216390237212` | `-0.9999647591000866` | `-0.9999647591000865` | `-0.9999647591000866` | 0.398 | 0.602 | Alisti |
| `15.046372641809285` | `0.9999999999998295` | `0.9999999999998294` | `0.9999999999998295` | 0.408 | 0.592 | Alisti |
| `2.4914843030273914` | `0.9863859336755186` | `0.9863859336755187` | `0.9863859336755186` | 0.341 | 0.659 | Alisti |
| `-9.300198974087834` | `-0.999999983289871` | `-0.9999999832898709` | `-0.999999983289871` | 0.245 | 0.755 | Alisti |
| `-2.3749740421772003` | `-0.9828441461778692` | `-0.9828441461778693` | `-0.9828441461778692` | 0.395 | 0.605 | Alisti |
| `4.3487221212126315` | `0.9996660315598527` | `0.9996660315598526` | `0.9996660315598527` | 0.456 | 0.544 | Alisti |
| `1.1114301020279527` | `0.8045673281526666` | `0.8045673281526665` | `0.8045673281526666` | 0.380 | 0.620 | Alisti |
| `0.6832449696958065` | `0.5936249169626785` | `0.5936249169626784` | `0.5936249169626785` | 0.280 | 0.720 | Alisti |
| `-0.0006624910618318971` | `-0.000662490964910707` | `-0.0006624909649107068` | `-0.0006624909649107068` | 0.729 | 0.271 | **NumPy** |
| `-0.28313803020864725` | `-0.27580690451997647` | `-0.2758069045199765` | `-0.2758069045199765` | 0.529 | 0.471 | **NumPy** |
| `2.5163805368356407` | `0.9870429275674261` | `0.9870429275674262` | `0.9870429275674261` | 0.416 | 0.584 | Alisti |
| `1.9583614217117429` | `0.9609645998521933` | `0.9609645998521934` | `0.9609645998521933` | 0.424 | 0.576 | Alisti |
| `3.475351855158806` | `0.9980859120421077` | `0.9980859120421076` | `0.9980859120421077` | 0.497 | 0.503 | Alisti |
| `3.9574610465206206` | `0.9992697620354719` | `0.9992697620354718` | `0.9992697620354719` | 0.366 | 0.634 | Alisti |
| `-3.3398215379565954` | `-0.9974906997090093` | `-0.9974906997090092` | `-0.9974906997090093` | 0.375 | 0.625 | Alisti |
| `4.518401795066893` | `0.9997621274074245` | `0.9997621274074244` | `0.9997621274074245` | 0.279 | 0.721 | Alisti |
| `-3.1163749611005187` | `-0.9960796128171663` | `-0.9960796128171662` | `-0.9960796128171663` | 0.342 | 0.658 | Alisti |
| `1.4392748172394931` | `0.8935516500972838` | `0.8935516500972837` | `0.8935516500972838` | 0.407 | 0.593 | Alisti |
| `4.187857192009687` | `0.9995393157032071` | `0.999539315703207` | `0.9995393157032071` | 0.376 | 0.624 | Alisti |
| `-4.205296174623072` | `-0.9995551029460319` | `-0.9995551029460318` | `-0.9995551029460319` | 0.421 | 0.579 | Alisti |
| `-1.9306630874052644` | `-0.9587869690121944` | `-0.9587869690121945` | `-0.9587869690121944` | 0.434 | 0.566 | Alisti |
| `-4.447027121204883` | `-0.9997256330886153` | `-0.9997256330886152` | `-0.9997256330886153` | 0.456 | 0.544 | Alisti |
| `-2.7467382699251175` | `-0.99180666647713` | `-0.9918066664771301` | `-0.99180666647713` | 0.327 | 0.673 | Alisti |
| `4.632829332258552` | `0.9998107811162409` | `0.9998107811162408` | `0.9998107811162409` | 0.452 | 0.548 | Alisti |
| `-3.1989484978839755` | `-0.9966754251767329` | `-0.9966754251767328` | `-0.9966754251767329` | 0.307 | 0.693 | Alisti |
| `4.536468610167503` | `0.9997705682050178` | `0.9997705682050176` | `0.9997705682050178` | 0.345 | 0.655 | Alisti |
| `-0.013944335673295456` | `-0.0139434319438051` | `-0.013943431943805101` | `-0.0139434319438051` | 0.299 | 0.701 | Alisti |
| `-4.9096103478223085` | `-0.9998912140001384` | `-0.9998912140001383` | `-0.9998912140001384` | 0.455 | 0.545 | Alisti |
| `4.116206169128418` | `0.9994683531030276` | `0.9994683531030275` | `0.9994683531030276` | 0.324 | 0.676 | Alisti |
| `-14.145367546007037` | `-0.999999999998966` | `-0.9999999999989659` | `-0.999999999998966` | 0.429 | 0.571 | Alisti |
| `2.754605133086443` | `0.9919340534831189` | `0.991934053483119` | `0.9919340534831189` | 0.491 | 0.509 | Alisti |
| `-8.707523443736136` | `-0.9999999453272124` | `-0.9999999453272123` | `-0.9999999453272124` | 0.472 | 0.528 | Alisti |
| `0.04856793209910393` | `0.048529780037736836` | `0.04852978003773684` | `0.04852978003773684` | 0.659 | 0.341 | **NumPy** |
| `1.5119289606809616` | `0.9072807690954365` | `0.9072807690954366` | `0.9072807690954365` | 0.324 | 0.676 | Alisti |
| `4.237959610763937` | `0.9995832318336519` | `0.9995832318336518` | `0.9995832318336519` | 0.339 | 0.661 | Alisti |
| `-4.547627968713641` | `-0.9997756315401373` | `-0.9997756315401372` | `-0.9997756315401373` | 0.490 | 0.510 | Alisti |
| `1.2713170307688415` | `0.8541542062926273` | `0.8541542062926272` | `0.8541542062926273` | 0.371 | 0.629 | Alisti |
| `-1.514930441044271` | `-0.9078101126132074` | `-0.9078101126132075` | `-0.9078101126132075` | 0.560 | 0.440 | **NumPy** |
| `12.05999629269354` | `0.9999999999330347` | `0.9999999999330346` | `0.9999999999330347` | 0.486 | 0.514 | Alisti |
| `-0.06447464066072504` | `-0.06438544904957887` | `-0.06438544904957888` | `-0.06438544904957888` | 0.637 | 0.363 | **NumPy** |
| `-0.016809284687042236` | `-0.0168077016999939` | `-0.016807701699993904` | `-0.0168077016999939` | 0.421 | 0.579 | Alisti |
| `5.6343870675877235e-06` | `5.634387067528099e-06` | `5.6343870675281e-06` | `5.6343870675281e-06` | 0.782 | 0.218 | **NumPy** |
| `-0.02003861597201255` | `-0.020035934259845654` | `-0.02003593425984565` | `-0.02003593425984565` | 0.853 | 0.147 | **NumPy** |
| `-8.791218942496926` | `-0.9999999537539938` | `-0.9999999537539936` | `-0.9999999537539938` | 0.243 | 0.757 | Alisti |
| `1.5983719155750097e-05` | `1.5983719154388925e-05` | `1.598371915438893e-05` | `1.598371915438893e-05` | 0.621 | 0.379 | **NumPy** |
| `3.232649404642741e-08` | `3.2326494046427404e-08` | `3.23264940464274e-08` | `3.23264940464274e-08` | 0.702 | 0.298 | **NumPy** |
| `0.5808906739353172` | `0.5233124886784223` | `0.5233124886784222` | `0.5233124886784223` | 0.348 | 0.652 | Alisti |
| `2.4818710977858725e-05` | `2.4818710972762876e-05` | `2.481871097276288e-05` | `2.4818710972762876e-05` | 0.330 | 0.670 | Alisti |
| `-0.9295892826189824` | `-0.7304023488140067` | `-0.7304023488140066` | `-0.7304023488140067` | 0.431 | 0.569 | Alisti |
| `3.086904587689787` | `0.9958420915727547` | `0.9958420915727546` | `0.9958420915727547` | 0.325 | 0.675 | Alisti |
| `-0.14888961365814524` | `-0.14779908185836602` | `-0.14779908185836604` | `-0.14779908185836602` | 0.492 | 0.508 | Alisti |
| `4.335782956331968` | `0.9996572777165261` | `0.999657277716526` | `0.9996572777165261` | 0.345 | 0.655 | Alisti |
| `2.4492903575897478e-08` | `2.4492903575897474e-08` | `2.449290357589747e-08` | `2.4492903575897474e-08` | 0.480 | 0.520 | Alisti |
| `1.504774982817898e-08` | `1.504774982817898e-08` | `1.5047749828178976e-08` | `1.504774982817898e-08` | 0.343 | 0.657 | Alisti |
| `0.5394417159259319` | `0.49256525006404706` | `0.492565250064047` | `0.49256525006404706` | 0.035 | 0.965 | Alisti |
| `-0.2319113229456677` | `-0.22784124259789204` | `-0.227841242597892` | `-0.22784124259789204` | 0.341 | 0.659 | Alisti |
| `9.319194929119423e-07` | `9.319194929116725e-07` | `9.319194929116724e-07` | `9.319194929116725e-07` | 0.025 | 0.975 | Alisti |
| `8.414696922991425` | `0.9999999017987325` | `0.9999999017987324` | `0.9999999017987325` | 0.276 | 0.724 | Alisti |
| `-0.01778420368838549` | `-0.01778232900868287` | `-0.017782329008682873` | `-0.01778232900868287` | 0.463 | 0.537 | Alisti |
| `0.12796856474243296` | `0.127274574530906` | `0.12727457453090596` | `0.12727457453090596` | 0.787 | 0.213 | **NumPy** |
| `-0.40059494011166535` | `-0.3804579009861031` | `-0.38045790098610305` | `-0.3804579009861031` | 0.343 | 0.657 | Alisti |
| `1.3337985006612174e-05` | `1.3337985005821223e-05` | `1.3337985005821224e-05` | `1.3337985005821223e-05` | 0.110 | 0.890 | Alisti |
| `0.8762495117262006` | `0.7045354494191532` | `0.7045354494191531` | `0.7045354494191531` | 0.698 | 0.302 | **NumPy** |
| `-0.06065419889455773` | `-0.06057992730077667` | `-0.06057992730077668` | `-0.06057992730077668` | 1.103 | 0.103 | **NumPy** |
| `-0.2602080615432183` | `-0.2544901293177684` | `-0.2544901293177683` | `-0.2544901293177683` | 0.609 | 0.391 | **NumPy** |
| `0.2682296237908304` | `0.26197672949004186` | `0.2619767294900418` | `0.2619767294900418` | 0.610 | 0.390 | **NumPy** |
| `0.4458617167547345` | `0.4184914013233111` | `0.41849140132331103` | `0.4184914013233111` | 0.462 | 0.538 | Alisti |
| `5.695937731536105` | `0.9999774266278382` | `0.9999774266278381` | `0.9999774266278382` | 0.472 | 0.528 | Alisti |
| `-11.63096942473203` | `-0.9999999998420578` | `-0.9999999998420577` | `-0.9999999998420578` | 0.298 | 0.702 | Alisti |
| `-10.44190494576469` | `-0.9999999982966394` | `-0.9999999982966393` | `-0.9999999982966394` | 0.356 | 0.644 | Alisti |
| `-0.13185510364157102` | `-0.13109624643507414` | `-0.13109624643507417` | `-0.13109624643507417` | 0.531 | 0.469 | **NumPy** |
| `10.467600631527603` | `0.9999999983819662` | `0.9999999983819661` | `0.9999999983819662` | 0.497 | 0.503 | Alisti |
| `0.2898881755605804` | `0.2820318862146093` | `0.28203188621460923` | `0.28203188621460923` | 0.577 | 0.423 | **NumPy** |
| `8.622602951374191e-05` | `8.622602930004713e-05` | `8.622602930004714e-05` | `8.622602930004713e-05` | 0.493 | 0.507 | Alisti |
| `-0.10443747622280794` | `-0.10405941921101772` | `-0.10405941921101773` | `-0.10405941921101773` | 0.683 | 0.317 | **NumPy** |
| `0.10554420296102762` | `0.10515403540191791` | `0.10515403540191792` | `0.10515403540191791` | 0.340 | 0.660 | Alisti |
| `2.549075949906762e-06` | `2.5490759499012407e-06` | `2.549075949901241e-06` | `2.549075949901241e-06` | 0.627 | 0.373 | **NumPy** |
| `0.05375473387539387` | `0.05370301760225917` | `0.05370301760225918` | `0.05370301760225917` | 0.335 | 0.665 | Alisti |
| `-0.10220913851071317` | `-0.10185470316859435` | `-0.10185470316859434` | `-0.10185470316859435` | 0.375 | 0.625 | Alisti |
| `0.13812344721880893` | `0.13725172192279547` | `0.1372517219227955` | `0.13725172192279547` | 0.347 | 0.653 | Alisti |
| `1.9732412404127817e-08` | `1.9732412404127817e-08` | `1.9732412404127813e-08` | `1.9732412404127813e-08` | 0.774 | 0.226 | **NumPy** |
| `-0.5415436731888685` | `-0.49415558045864705` | `-0.494155580458647` | `-0.494155580458647` | 0.648 | 0.352 | **NumPy** |
| `-0.6265731282422236` | `-0.5556880360623906` | `-0.5556880360623905` | `-0.5556880360623906` | 0.487 | 0.513 | Alisti |
| `-0.09922144698268902` | `-0.09889711586489457` | `-0.09889711586489455` | `-0.09889711586489457` | 0.444 | 0.556 | Alisti |
| `10.711444611661136` | `0.9999999990064553` | `0.9999999990064552` | `0.9999999990064553` | 0.254 | 0.746 | Alisti |
| `0.014140821993350983` | `0.01413987952239467` | `0.014139879522394672` | `0.014139879522394672` | 0.839 | 0.161 | **NumPy** |
| `3.4522130146328394e-08` | `3.4522130146328374e-08` | `3.452213014632838e-08` | `3.452213014632838e-08` | 0.928 | 0.072 | **NumPy** |
| `0.6629073177464306` | `0.5802949673607509` | `0.5802949673607508` | `0.5802949673607509` | 0.402 | 0.598 | Alisti |
| `-0.04762884561575994` | `-0.04759286281078077` | `-0.047592862810780776` | `-0.047592862810780776` | 0.799 | 0.201 | **NumPy** |
| `-0.03805907193706643` | `-0.03804070647867462` | `-0.03804070647867463` | `-0.03804070647867463` | 0.822 | 0.178 | **NumPy** |
| `0.654043619055301` | `0.5743858111550825` | `0.5743858111550824` | `0.5743858111550825` | 0.242 | 0.758 | Alisti |
| `11.314248412614688` | `0.9999999997024235` | `0.9999999997024234` | `0.9999999997024235` | 0.194 | 0.806 | Alisti |
| `-0.028566094111236808` | `-0.02855832646211676` | `-0.028558326462116763` | `-0.02855832646211676` | 0.174 | 0.826 | Alisti |
| `-0.5005952825587406` | `-0.4625851870730675` | `-0.46258518707306745` | `-0.4625851870730675` | 0.135 | 0.865 | Alisti |
| `1.126517031544546e-06` | `1.1265170315440694e-06` | `1.1265170315440696e-06` | `1.1265170315440696e-06` | 0.641 | 0.359 | **NumPy** |
| `-0.054763251172987554` | `-0.05470857151960356` | `-0.054708571519603566` | `-0.05470857151960356` | 0.399 | 0.601 | Alisti |
| `0.343416141346097` | `0.3305237643719144` | `0.33052376437191444` | `0.3305237643719144` | 0.438 | 0.562 | Alisti |
| `12.203319680178538` | `0.999999999949724` | `0.9999999999497239` | `0.999999999949724` | 0.452 | 0.548 | Alisti |
| `-0.11263206927105784` | `-0.11215819093116976` | `-0.11215819093116977` | `-0.11215819093116977` | 0.641 | 0.359 | **NumPy** |
| `-0.06853667471307837` | `-0.06842956407245786` | `-0.06842956407245784` | `-0.06842956407245786` | 0.402 | 0.598 | Alisti |
| `-0.3587313764300793` | `-0.3440961069061994` | `-0.34409610690619946` | `-0.34409610690619946` | 0.819 | 0.181 | **NumPy** |
| `-0.21918117068707943` | `-0.21573748074064703` | `-0.215737480740647` | `-0.21573748074064703` | 0.467 | 0.533 | Alisti |
| `4.700061155017465` | `0.9998345857856787` | `0.9998345857856786` | `0.9998345857856787` | 0.341 | 0.659 | Alisti |
| `-0.46279250644147396` | `-0.4323574450522954` | `-0.43235744505229534` | `-0.4323574450522954` | 0.402 | 0.598 | Alisti |
| `3.1012347918003798` | `0.9959593300907131` | `0.995959330090713` | `0.9959593300907131` | 0.303 | 0.697 | Alisti |
| `0.010665278179983` | `0.010664873813129874` | `0.010664873813129873` | `0.010664873813129873` | 0.873 | 0.127 | **NumPy** |
| `3.0550984665751457` | `0.9955696088598518` | `0.9955696088598517` | `0.9955696088598518` | 0.290 | 0.710 | Alisti |
| `0.9077826826833189` | `0.7200663094392242` | `0.7200663094392241` | `0.7200663094392242` | 0.392 | 0.608 | Alisti |
| `-0.6752943429164588` | `-0.5884517089278749` | `-0.5884517089278748` | `-0.5884517089278749` | 0.239 | 0.761 | Alisti |
| `-0.5385288573771675` | `-0.4918735589146187` | `-0.49187355891461865` | `-0.4918735589146187` | 0.347 | 0.653 | Alisti |
| `-0.5792744282993684` | `-0.52213786907175` | `-0.5221378690717499` | `-0.52213786907175` | 0.482 | 0.518 | Alisti |
| `11.006063362583518` | `0.999999999448831` | `0.9999999994488309` | `0.999999999448831` | 0.472 | 0.528 | Alisti |
| `0.3343875934369862` | `0.32245769765214355` | `0.3224576976521435` | `0.3224576976521435` | 0.575 | 0.425 | **NumPy** |
| `0.6514898762106895` | `0.5726720867261307` | `0.5726720867261306` | `0.5726720867261307` | 0.271 | 0.729 | Alisti |
| `0.46449322230121154` | `0.43373922368397744` | `0.4337392236839774` | `0.4337392236839774` | 0.565 | 0.435 | **NumPy** |
| `0.000184568516801421` | `0.00018456851470561247` | `0.00018456851470561244` | `0.00018456851470561244` | 0.594 | 0.406 | **NumPy** |
| `2.082263912410429e-05` | `2.0822639121094845e-05` | `2.082263912109485e-05` | `2.0822639121094845e-05` | 0.324 | 0.676 | Alisti |
| `2.066971740561987e-05` | `2.0669717402676247e-05` | `2.0669717402676244e-05` | `2.0669717402676244e-05` | 0.512 | 0.488 | **NumPy** |
| `1.5419881092384458` | `0.912453838839229` | `0.9124538388392291` | `0.912453838839229` | 0.277 | 0.723 | Alisti |
| `-2.0830953144468367` | `-0.9694513753674895` | `-0.9694513753674896` | `-0.9694513753674895` | 0.308 | 0.692 | Alisti |
| `0.00016738067131378436` | `0.00016738066975065596` | `0.00016738066975065594` | `0.00016738066975065596` | 0.463 | 0.537 | Alisti |
| `12.875570124015212` | `0.9999999999868946` | `0.9999999999868945` | `0.9999999999868946` | 0.385 | 0.615 | Alisti |
| `0.11315758153796196` | `0.11267706190735986` | `0.11267706190735985` | `0.11267706190735986` | 0.294 | 0.706 | Alisti |
| `-0.1719105703023039` | `-0.17023684806975284` | `-0.1702368480697528` | `-0.1702368480697528` | 0.528 | 0.472 | **NumPy** |
| `-0.24966373101720868` | `-0.2446025385431051` | `-0.24460253854310507` | `-0.2446025385431051` | 0.409 | 0.591 | Alisti |
| `10.850291536189616` | `0.9999999992473614` | `0.9999999992473613` | `0.9999999992473614` | 0.230 | 0.770 | Alisti |
| `0.00025193768984045026` | `0.0002519376845100704` | `0.00025193768451007035` | `0.00025193768451007035` | 0.805 | 0.195 | **NumPy** |
| `2.1664675697491707e-05` | `2.1664675694102207e-05` | `2.166467569410221e-05` | `2.166467569410221e-05` | 0.903 | 0.097 | **NumPy** |
| `4.271803512005135` | `0.9996105030841348` | `0.9996105030841347` | `0.9996105030841348` | 0.268 | 0.732 | Alisti |
| `0.6917923588354412` | `0.5991322092061809` | `0.5991322092061808` | `0.5991322092061809` | 0.345 | 0.655 | Alisti |
| `-0.05465002437401771` | `-0.054595682912787095` | `-0.05459568291278709` | `-0.05459568291278709` | 0.723 | 0.277 | **NumPy** |
| `5.3635892471800195e-09` | `5.363589247180019e-09` | `5.3635892471800195e-09` | `5.3635892471800195e-09` | 0.938 | 0.062 | **NumPy** |
| `-0.39559826339141907` | `-0.37617638065324693` | `-0.3761763806532469` | `-0.3761763806532469` | 0.508 | 0.492 | **NumPy** |
| `0.5334194889292121` | `0.4879906243551601` | `0.48799062435516005` | `0.4879906243551601` | 0.437 | 0.563 | Alisti |
| `0.5430871764549309` | `0.4953212860218253` | `0.49532128602182524` | `0.4953212860218253` | 0.380 | 0.620 | Alisti |
| `0.0004125447942612081` | `0.00041254477085710253` | `0.0004125447708571025` | `0.0004125447708571025` | 0.885 | 0.115 | **NumPy** |
| `0.1185545208863914` | `0.11800219109211305` | `0.11800219109211306` | `0.11800219109211306` | 0.683 | 0.317 | **NumPy** |
| `-0.4004139361703069` | `-0.38030308638253885` | `-0.3803030863825388` | `-0.38030308638253885` | 0.382 | 0.618 | Alisti |
| `-0.7961313473060727` | `-0.6618684204709268` | `-0.6618684204709266` | `-0.6618684204709268` | 0.423 | 0.577 | Alisti |
| `-0.0904409499063002` | `-0.0901951648189358` | `-0.09019516481893582` | `-0.09019516481893582` | 0.574 | 0.426 | **NumPy** |
| `-0.8431421591525579` | `-0.6874697727136071` | `-0.687469772713607` | `-0.6874697727136071` | 0.429 | 0.571 | Alisti |
| `0.6665592743083835` | `0.5827120228579651` | `0.582712022857965` | `0.5827120228579651` | 0.268 | 0.732 | Alisti |
| `0.0003869878455852159` | `0.00038698782626683635` | `0.0003869878262668363` | `0.00038698782626683635` | 0.392 | 0.608 | Alisti |
| `-0.24730352835652678` | `-0.24238227009214766` | `-0.24238227009214763` | `-0.24238227009214763` | 1.035 | 0.035 | **NumPy** |
| `-4.581147967837751` | `-0.9997901785593035` | `-0.9997901785593034` | `-0.9997901785593035` | 0.435 | 0.565 | Alisti |
| `1.005945790102178e-07` | `1.0059457901021746e-07` | `1.0059457901021747e-07` | `1.0059457901021746e-07` | 0.362 | 0.638 | Alisti |
| `1.7175683627537054e-08` | `1.7175683627537054e-08` | `1.717568362753705e-08` | `1.717568362753705e-08` | 0.510 | 0.490 | **NumPy** |
| `3.2655608885730245e-05` | `3.2655608874122384e-05` | `3.265560887412239e-05` | `3.2655608874122384e-05` | 0.451 | 0.549 | Alisti |
| `-0.48602648079395294` | `-0.4510570148178049` | `-0.45105701481780486` | `-0.4510570148178049` | 0.497 | 0.503 | Alisti |
| `4.0431007645092905` | `0.999384676281843` | `0.9993846762818429` | `0.999384676281843` | 0.435 | 0.565 | Alisti |
| `4.731189520098269` | `0.9998445691435186` | `0.9998445691435185` | `0.9998445691435186` | 0.411 | 0.589 | Alisti |
| `0.00013438009761736344` | `0.00013438009680848435` | `0.00013438009680848438` | `0.00013438009680848438` | 0.563 | 0.437 | **NumPy** |
| `-4.034683690406382` | `-0.9993742334204393` | `-0.9993742334204392` | `-0.9993742334204393` | 0.436 | 0.564 | Alisti |
| `-0.22018689010292292` | `-0.21669618296489246` | `-0.21669618296489243` | `-0.21669618296489246` | 0.193 | 0.807 | Alisti |
| `-0.04675034899264574` | `-0.04671631963039027` | `-0.04671631963039026` | `-0.04671631963039026` | 0.687 | 0.313 | **NumPy** |
| `-0.015048213303089142` | `-0.015047077523069012` | `-0.015047077523069014` | `-0.015047077523069014` | 0.697 | 0.303 | **NumPy** |
| `1.8642915576337898e-07` | `1.864291557633768e-07` | `1.8642915576337684e-07` | `1.864291557633768e-07` | 0.404 | 0.596 | Alisti |
| `-0.19241912762730756` | `-0.19007899847889315` | `-0.19007899847889312` | `-0.19007899847889315` | 0.261 | 0.739 | Alisti |
| `0.003071837749817349` | `0.003071828087708506` | `0.0030718280877085062` | `0.0030718280877085062` | 0.899 | 0.101 | **NumPy** |
| `0.9785670195706189` | `0.7524449097653181` | `0.752444909765318` | `0.752444909765318` | 0.507 | 0.493 | **NumPy** |
| `1.861366011468052e-06` | `1.8613660114659021e-06` | `1.8613660114659024e-06` | `1.8613660114659021e-06` | 0.417 | 0.583 | Alisti |
| `-0.7025846420424282` | `-0.6060057894029132` | `-0.606005789402913` | `-0.6060057894029132` | 0.388 | 0.612 | Alisti |
| `0.18118581594899297` | `0.17922883557186228` | `0.1792288355718623` | `0.17922883557186228` | 0.255 | 0.745 | Alisti |
| `-5.303201149217784` | `-0.9999504872266681` | `-0.999950487226668` | `-0.9999504872266681` | 0.353 | 0.647 | Alisti |
| `-0.08738829462934226` | `-0.08716651892099009` | `-0.08716651892099007` | `-0.08716651892099007` | 0.504 | 0.496 | **NumPy** |
| `-0.016512885714982228` | `-0.016511384992789715` | `-0.01651138499278972` | `-0.016511384992789715` | 0.496 | 0.504 | Alisti |
| `3.115442063430751e-08` | `3.11544206343075e-08` | `3.1154420634307495e-08` | `3.1154420634307495e-08` | 0.523 | 0.477 | **NumPy** |
| `0.05613752268254757` | `0.05607862592706762` | `0.056078625927067624` | `0.056078625927067624` | 0.644 | 0.356 | **NumPy** |
| `2.139926136221269e-07` | `2.1399261362212363e-07` | `2.1399261362212365e-07` | `2.1399261362212365e-07` | 0.597 | 0.403 | **NumPy** |
| `-0.0728805679205565` | `-0.07275180456774545` | `-0.07275180456774544` | `-0.07275180456774544` | 0.802 | 0.198 | **NumPy** |
| `-0.20188615657389164` | `-0.1991873210431975` | `-0.19918732104319747` | `-0.19918732104319747` | 0.582 | 0.418 | **NumPy** |
| `-0.7245647543367432` | `-0.6197288567425463` | `-0.6197288567425462` | `-0.6197288567425463` | 0.200 | 0.800 | Alisti |
| `-0.2544391139258567` | `-0.24908693619164612` | `-0.24908693619164615` | `-0.24908693619164615` | 0.896 | 0.104 | **NumPy** |
| `18.510727310320362` | `0.9999999999999998` | `0.9999999999999999` | `0.9999999999999998` | 0.495 | 0.505 | Alisti |
| `2.7815078804269433` | `0.992354961655358` | `0.9923549616553581` | `0.992354961655358` | 0.463 | 0.537 | Alisti |
| `-0.08118898305234136` | `-0.0810110623411736` | `-0.08101106234117358` | `-0.08101106234117358` | 0.755 | 0.245 | **NumPy** |
| `0.1343173772166135` | `0.1335154170356821` | `0.13351541703568212` | `0.13351541703568212` | 0.641 | 0.359 | **NumPy** |
| `0.06365315365942362` | `0.06356732442312382` | `0.06356732442312381` | `0.06356732442312382` | 0.327 | 0.673 | Alisti |
| `-0.5405557588674128` | `-0.49340854022662517` | `-0.4934085402266251` | `-0.49340854022662517` | 0.436 | 0.564 | Alisti |
| `-0.6163456351496279` | `-0.5485785247456229` | `-0.5485785247456227` | `-0.5485785247456227` | 0.557 | 0.443 | **NumPy** |
| `11.036081502214074` | `0.9999999994809474` | `0.9999999994809473` | `0.9999999994809474` | 0.496 | 0.504 | Alisti |
| `15.726192840840667` | `0.9999999999999563` | `0.9999999999999561` | `0.9999999999999563` | 0.477 | 0.523 | Alisti |
| `-0.01316464925184846` | `-0.013163888791599318` | `-0.01316388879159932` | `-0.01316388879159932` | 0.755 | 0.245 | **NumPy** |
| `-0.23991093183869916` | `-0.23541161917695352` | `-0.2354116191769535` | `-0.2354116191769535` | 0.655 | 0.345 | **NumPy** |
| `-0.026036048323237387` | `-0.026030166848860618` | `-0.026030166848860614` | `-0.026030166848860618` | 0.397 | 0.603 | Alisti |
| `-4.570849111769348` | `-0.9997858123681034` | `-0.9997858123681033` | `-0.9997858123681034` | 0.326 | 0.674 | Alisti |
| `-0.43840847769752145` | `-0.41232436417032586` | `-0.4123243641703258` | `-0.41232436417032586` | 0.442 | 0.558 | Alisti |
| `11.820702103432268` | `0.9999999998919317` | `0.9999999998919316` | `0.9999999998919317` | 0.349 | 0.651 | Alisti |
| `0.0008100776166031987` | `0.000810077439405316` | `0.0008100774394053161` | `0.000810077439405316` | 0.448 | 0.552 | Alisti |
| `0.0002066340300776048` | `0.0002066340271366776` | `0.00020663402713667756` | `0.0002066340271366776` | 0.259 | 0.741 | Alisti |
| `-0.3021283708512783` | `-0.2932591534499907` | `-0.29325915344999076` | `-0.29325915344999076` | 0.509 | 0.491 | **NumPy** |
| `-0.6322094332426786` | `-0.5595717061021465` | `-0.5595717061021463` | `-0.5595717061021465` | 0.230 | 0.770 | Alisti |
| `10.53651341656223` | `0.999999998590287` | `0.9999999985902869` | `0.999999998590287` | 0.468 | 0.532 | Alisti |
| `-0.9397835284471512` | `-0.7351227796120685` | `-0.7351227796120684` | `-0.7351227796120685` | 0.465 | 0.535 | Alisti |
| `0.0005505953210428708` | `0.0005505952654042645` | `0.0005505952654042646` | `0.0005505952654042645` | 0.440 | 0.560 | Alisti |
| `8.924950554966927` | `0.9999999646070769` | `0.9999999646070767` | `0.9999999646070769` | 0.255 | 0.745 | Alisti |
| `0.0007132345255263635` | `0.0007132344045847578` | `0.0007132344045847577` | `0.0007132344045847577` | 0.894 | 0.106 | **NumPy** |
| `6.100155763917284e-07` | `6.100155763916527e-07` | `6.100155763916528e-07` | `6.100155763916527e-07` | 0.354 | 0.646 | Alisti |
| `13.079372281208634` | `0.9999999999912818` | `0.9999999999912816` | `0.9999999999912818` | 0.424 | 0.576 | Alisti |
| `-0.12285153190781486` | `-0.12223719485754556` | `-0.12223719485754557` | `-0.12223719485754557` | 0.539 | 0.461 | **NumPy** |
| `-0.01634816842594096` | `-0.016346712163563662` | `-0.016346712163563665` | `-0.016346712163563665` | 0.849 | 0.151 | **NumPy** |
| `6.205476990629916e-07` | `6.205476990629118e-07` | `6.205476990629119e-07` | `6.205476990629119e-07` | 0.695 | 0.305 | **NumPy** |
| `3.972334410995245` | `0.9992911567386383` | `0.9992911567386382` | `0.9992911567386383` | 0.371 | 0.629 | Alisti |
| `-9.985950647387654` | `-0.9999999957602186` | `-0.9999999957602185` | `-0.9999999957602186` | 0.222 | 0.778 | Alisti |
| `0.7257168577052653` | `0.6204379722326592` | `0.6204379722326591` | `0.6204379722326592` | 0.351 | 0.649 | Alisti |
| `8.68222990538925` | `0.999999942490326` | `0.9999999424903259` | `0.999999942490326` | 0.230 | 0.770 | Alisti |
| `-0.20425598646860535` | `-0.20146204852045757` | `-0.20146204852045754` | `-0.20146204852045757` | 0.283 | 0.717 | Alisti |
| `4.202716662781313` | `0.9995528022953526` | `0.9995528022953525` | `0.9995528022953526` | 0.287 | 0.713 | Alisti |
| `0.015509017202162271` | `0.015507773862476105` | `0.015507773862476107` | `0.015507773862476105` | 0.419 | 0.581 | Alisti |
| `9.22182610933669` | `0.999999980454193` | `0.9999999804541929` | `0.999999980454193` | 0.479 | 0.521 | Alisti |
| `1.0294730090168607e-06` | `1.029473009016497e-06` | `1.0294730090164971e-06` | `1.0294730090164971e-06` | 0.553 | 0.447 | **NumPy** |
| `0.4179848534986377` | `0.3952314227359728` | `0.3952314227359727` | `0.3952314227359728` | 0.497 | 0.503 | Alisti |
| `0.0007216140465068604` | `0.0007216139212522877` | `0.0007216139212522876` | `0.0007216139212522876` | 0.575 | 0.425 | **NumPy** |
| `2.5283035109416583e-08` | `2.528303510941658e-08` | `2.5283035109416576e-08` | `2.5283035109416576e-08` | 0.628 | 0.372 | **NumPy** |
| `-0.21292271791025996` | `-0.20976232346439402` | `-0.209762323464394` | `-0.20976232346439402` | 0.488 | 0.512 | Alisti |
| `4.810741359670745e-07` | `4.810741359670374e-07` | `4.810741359670373e-07` | `4.810741359670373e-07` | 0.513 | 0.487 | **NumPy** |
| `7.562165718525648` | `0.9999994597233569` | `0.999999459723357` | `0.9999994597233569` | 0.387 | 0.613 | Alisti |
| `19.03962040063925` | `0.9999999999999999` | `1.0` | `0.9999999999999999` | 0.478 | 0.522 | Alisti |
| `1.1589019559323788` | `0.8206817131356829` | `0.8206817131356828` | `0.8206817131356828` | 0.586 | 0.414 | **NumPy** |
| `-0.49870695997471715` | `-0.4610996414282508` | `-0.4610996414282507` | `-0.4610996414282508` | 0.306 | 0.694 | Alisti |
| `-0.022227576830879076` | `-0.022223916930314124` | `-0.02222391693031412` | `-0.022223916930314124` | 0.461 | 0.539 | Alisti |
| `0.005263421370805215` | `0.005263372766095788` | `0.005263372766095787` | `0.005263372766095788` | 0.453 | 0.547 | Alisti |
| `-0.13791878716449446` | `-0.1370509116238357` | `-0.13705091162383573` | `-0.1370509116238357` | 0.435 | 0.565 | Alisti |
| `5.897850499552833e-06` | `5.897850499484448e-06` | `5.897850499484449e-06` | `5.897850499484448e-06` | 0.396 | 0.604 | Alisti |
| `13.500697177369148` | `0.9999999999962462` | `0.9999999999962461` | `0.9999999999962462` | 0.403 | 0.597 | Alisti |
| `1.2581976945511997` | `0.8505664695126152` | `0.850566469512615` | `0.8505664695126152` | 0.440 | 0.560 | Alisti |
| `0.0008838886360745761` | `0.0008838884058926285` | `0.0008838884058926284` | `0.0008838884058926284` | 0.704 | 0.296 | **NumPy** |
| `9.226219166768715` | `0.9999999806251725` | `0.9999999806251724` | `0.9999999806251725` | 0.221 | 0.779 | Alisti |
| `-7.198471133597195` | `-0.9999988818059682` | `-0.9999988818059683` | `-0.9999988818059682` | 0.474 | 0.526 | Alisti |
| `-0.6756535959430039` | `-0.5886865118158658` | `-0.5886865118158657` | `-0.5886865118158658` | 0.381 | 0.619 | Alisti |
| `0.4860503510572016` | `0.45107602841325606` | `0.451076028413256` | `0.45107602841325606` | 0.405 | 0.595 | Alisti |
| `11.885715501150116` | `0.9999999999051082` | `0.9999999999051081` | `0.9999999999051082` | 0.349 | 0.651 | Alisti |
| `0.057230156380683184` | `0.057167756329187656` | `0.05716775632918766` | `0.05716775632918766` | 0.774 | 0.226 | **NumPy** |
| `-0.6760240346193314` | `-0.5889285215120472` | `-0.5889285215120471` | `-0.5889285215120471` | 0.507 | 0.493 | **NumPy** |
| `-1.157662586774677` | `-0.8202766702292064` | `-0.8202766702292063` | `-0.8202766702292063` | 0.544 | 0.456 | **NumPy** |
| `-0.055392872542756044` | `-0.05533628671008319` | `-0.055336286710083185` | `-0.05533628671008319` | 0.325 | 0.675 | Alisti |
| `-0.3051937594630419` | `-0.29605839063582207` | `-0.2960583906358221` | `-0.2960583906358221` | 0.551 | 0.449 | **NumPy** |
| `-0.09065014560009313` | `-0.09040265475262758` | `-0.0904026547526276` | `-0.0904026547526276` | 0.669 | 0.331 | **NumPy** |
| `0.18221726641058922` | `0.18022696790118609` | `0.1802269679011861` | `0.18022696790118609` | 0.492 | 0.508 | Alisti |
| `0.6703560501337051` | `0.5852140433562992` | `0.5852140433562991` | `0.5852140433562992` | 0.261 | 0.739 | Alisti |
| `5.334294520773208e-05` | `5.334294515713684e-05` | `5.334294515713683e-05` | `5.334294515713683e-05` | 0.515 | 0.485 | **NumPy** |
| `-0.13567263264896262` | `-0.1348462715582841` | `-0.13484627155828408` | `-0.1348462715582841` | 0.243 | 0.757 | Alisti |
| `-0.18537250254303217` | `-0.18327797130674736` | `-0.18327797130674733` | `-0.18327797130674736` | 0.238 | 0.762 | Alisti |
| `0.48240740643814206` | `0.4481695490178411` | `0.44816954901784106` | `0.4481695490178411` | 0.500 | 0.500 | Alisti |
| `1.018950724274591e-07` | `1.0189507242745875e-07` | `1.0189507242745876e-07` | `1.0189507242745875e-07` | 0.355 | 0.645 | Alisti |
| `0.00010135087573031358` | `0.00010135087538328819` | `0.00010135087538328818` | `0.00010135087538328818` | 0.776 | 0.224 | **NumPy** |
| `0.07400827904594139` | `0.07387345441639684` | `0.07387345441639685` | `0.07387345441639685` | 0.596 | 0.404 | **NumPy** |
| `0.4690024992451072` | `0.4373930006399014` | `0.43739300063990133` | `0.4373930006399014` | 0.331 | 0.669 | Alisti |
| `-0.02182640108651149` | `-0.021822935774128402` | `-0.0218229357741284` | `-0.0218229357741284` | 0.546 | 0.454 | **NumPy** |
| `5.640123910742732e-05` | `5.640123904762133e-05` | `5.6401239047621335e-05` | `5.6401239047621335e-05` | 0.732 | 0.268 | **NumPy** |
| `-0.06870514946058393` | `-0.06859724798447185` | `-0.06859724798447187` | `-0.06859724798447185` | 0.248 | 0.752 | Alisti |
| `0.38842941680923104` | `0.37000545226844217` | `0.3700054522684421` | `0.37000545226844217` | 0.378 | 0.622 | Alisti |
| `-0.7154509397223592` | `-0.6140836002725467` | `-0.6140836002725466` | `-0.6140836002725467` | 0.355 | 0.645 | Alisti |
| `0.2307447226759425` | `0.22673490889063264` | `0.22673490889063266` | `0.22673490889063266` | 0.841 | 0.159 | **NumPy** |
| `0.0040563803418140814` | `0.004056358093766998` | `0.004056358093766997` | `0.004056358093766997` | 0.606 | 0.394 | **NumPy** |
| `8.43446904537268` | `0.9999999056062485` | `0.9999999056062484` | `0.9999999056062485` | 0.453 | 0.547 | Alisti |
| `-0.08477249478317311` | `-0.08457000781853607` | `-0.08457000781853609` | `-0.08457000781853607` | 0.373 | 0.627 | Alisti |
| `-15.782449406106025` | `-0.9999999999999609` | `-0.9999999999999608` | `-0.9999999999999609` | 0.499 | 0.501 | Alisti |
| `13.64505330985412` | `0.9999999999971876` | `0.9999999999971875` | `0.9999999999971876` | 0.442 | 0.558 | Alisti |
| `-0.0004631080664694309` | `-0.00046310803336197995` | `-0.0004631080333619799` | `-0.0004631080333619799` | 0.560 | 0.440 | **NumPy** |
| `3.072068558498146e-08` | `3.072068558498145e-08` | `3.0720685584981444e-08` | `3.072068558498145e-08` | 0.460 | 0.540 | Alisti |
| `2.8136263072956353` | `0.9928289086344826` | `0.9928289086344827` | `0.9928289086344826` | 0.460 | 0.540 | Alisti |
| `1.0915512382448664e-05` | `1.0915512382015141e-05` | `1.0915512382015143e-05` | `1.0915512382015143e-05` | 0.789 | 0.211 | **NumPy** |
| `1.2621011002920568` | `0.8516423269556399` | `0.8516423269556398` | `0.8516423269556399` | 0.448 | 0.552 | Alisti |
| `-0.19588961076531533` | `-0.19342187436982802` | `-0.193421874369828` | `-0.19342187436982802` | 0.183 | 0.817 | Alisti |
| `0.14611264756675452` | `0.1450816690624052` | `0.14508166906240522` | `0.14508166906240522` | 0.669 | 0.331 | **NumPy** |
| `0.31976016238331795` | `0.3092900426337063` | `0.30929004263370635` | `0.30929004263370635` | 0.503 | 0.497 | **NumPy** |
| `1.543846937782444e-06` | `1.5438469377812173e-06` | `1.5438469377812175e-06` | `1.5438469377812175e-06` | 0.699 | 0.301 | **NumPy** |
| `-0.05673536642048342` | `-0.05667456950791458` | `-0.05667456950791457` | `-0.05667456950791457` | 0.639 | 0.361 | **NumPy** |
| `5.661698254290968` | `0.9999758266897282` | `0.9999758266897281` | `0.9999758266897282` | 0.474 | 0.526 | Alisti |
| `-0.6738375583663583` | `-0.5874985566375746` | `-0.5874985566375744` | `-0.5874985566375746` | 0.229 | 0.771 | Alisti |
| `-0.9506458453834057` | `-0.7400752993932139` | `-0.7400752993932138` | `-0.7400752993932138` | 0.522 | 0.478 | **NumPy** |
| `-0.45966722053109244` | `-0.4298129481456722` | `-0.4298129481456723` | `-0.4298129481456723` | 0.814 | 0.186 | **NumPy** |
| `-0.2020354191504401` | `-0.19933065727650146` | `-0.19933065727650143` | `-0.19933065727650146` | 0.316 | 0.684 | Alisti |
| `1.5385455510113388` | `0.9118756443015651` | `0.9118756443015652` | `0.9118756443015651` | 0.438 | 0.562 | Alisti |
| `2.0268575051998834e-08` | `2.0268575051998834e-08` | `2.026857505199883e-08` | `2.026857505199883e-08` | 0.839 | 0.161 | **NumPy** |
| `-0.02046100132988889` | `-0.020458146457666956` | `-0.02045814645766696` | `-0.02045814645766696` | 0.612 | 0.388 | **NumPy** |
| `0.5275187860243022` | `0.4834821546909108` | `0.48348215469091077` | `0.4834821546909108` | 0.121 | 0.879 | Alisti |
| `1.6189214994665235` | `0.9244676047363011` | `0.9244676047363012` | `0.9244676047363011` | 0.363 | 0.637 | Alisti |
| `0.6494691469706595` | `0.5713124908525118` | `0.5713124908525117` | `0.5713124908525118` | 0.388 | 0.612 | Alisti |
| `-0.14067534962669015` | `-0.13975466940526685` | `-0.13975466940526682` | `-0.13975466940526685` | 0.334 | 0.666 | Alisti |
| `1.9673221940497403e-08` | `1.9673221940497403e-08` | `1.96732219404974e-08` | `1.96732219404974e-08` | 0.767 | 0.233 | **NumPy** |
| `-0.33604152169900336` | `-0.32393886087500934` | `-0.3239388608750093` | `-0.3239388608750093` | 0.558 | 0.442 | **NumPy** |
| `-0.6899672658182681` | `-0.5979609710752302` | `-0.59796097107523` | `-0.5979609710752302` | 0.269 | 0.731 | Alisti |
| `-0.036777166270748514` | `-0.036760594129116905` | `-0.0367605941291169` | `-0.0367605941291169` | 0.666 | 0.334 | **NumPy** |
| `5.559995933435857` | `0.9999703740383834` | `0.9999703740383833` | `0.9999703740383834` | 0.404 | 0.596 | Alisti |
| `-0.6849361038766801` | `-0.5947190120484934` | `-0.5947190120484933` | `-0.5947190120484934` | 0.443 | 0.557 | Alisti |
| `5.6641107501951885e-06` | `5.6641107501346155e-06` | `5.664110750134616e-06` | `5.664110750134616e-06` | 0.868 | 0.132 | **NumPy** |
| `0.27735106606314436` | `0.2704516639088844` | `0.2704516639088845` | `0.2704516639088845` | 0.601 | 0.399 | **NumPy** |
| `0.08738897927105427` | `0.08716719836075243` | `0.08716719836075242` | `0.08716719836075243` | 0.233 | 0.767 | Alisti |
| `-0.3747949215008526` | `-0.3581786429031346` | `-0.35817864290313467` | `-0.35817864290313467` | 0.725 | 0.275 | **NumPy** |
| `-0.5721372356638312` | `-0.5169271448636806` | `-0.5169271448636805` | `-0.5169271448636806` | 0.242 | 0.758 | Alisti |
| `13.427377846557647` | `0.9999999999956534` | `0.9999999999956533` | `0.9999999999956534` | 0.423 | 0.577 | Alisti |
| `3.9407746596522407e-07` | `3.9407746596520363e-07` | `3.940774659652037e-07` | `3.940774659652037e-07` | 0.661 | 0.339 | **NumPy** |
| `3.412696783332047e-06` | `3.412696783318798e-06` | `3.4126967833187985e-06` | `3.412696783318798e-06` | 0.493 | 0.507 | Alisti |
| `-0.054918787862363` | `-0.054863641362574905` | `-0.0548636413625749` | `-0.054863641362574905` | 0.423 | 0.577 | Alisti |
| `-0.1209200550802052` | `-0.12033413108136443` | `-0.12033413108136441` | `-0.12033413108136441` | 0.504 | 0.496 | **NumPy** |
| `8.639752096496522` | `0.9999999373910153` | `0.9999999373910152` | `0.9999999373910153` | 0.241 | 0.759 | Alisti |
| `3.1492694647186882e-06` | `3.1492694647082765e-06` | `3.149269464708277e-06` | `3.149269464708277e-06` | 0.829 | 0.171 | **NumPy** |
| `15.834837537258863` | `0.9999999999999648` | `0.9999999999999647` | `0.9999999999999648` | 0.435 | 0.565 | Alisti |
| `-0.027349356062126663` | `-0.027342539111593317` | `-0.027342539111593313` | `-0.027342539111593317` | 0.292 | 0.708 | Alisti |
| `0.007937228053188208` | `0.007937061376686264` | `0.007937061376686266` | `0.007937061376686266` | 0.730 | 0.270 | **NumPy** |
| `-14.294504630379379` | `-0.9999999999992327` | `-0.9999999999992326` | `-0.9999999999992327` | 0.476 | 0.524 | Alisti |
| `19.008359382860363` | `0.9999999999999999` | `1.0` | `0.9999999999999999` | 0.444 | 0.556 | Alisti |
| `-0.056301712892788965` | `-0.0562422982814246` | `-0.056242298281424595` | `-0.056242298281424595` | 0.513 | 0.487 | **NumPy** |
| `-0.3969971701163342` | `-0.37737669751642894` | `-0.3773766975164289` | `-0.3773766975164289` | 0.646 | 0.354 | **NumPy** |
| `0.843366910237819` | `0.6875882848214899` | `0.6875882848214898` | `0.6875882848214899` | 0.489 | 0.511 | Alisti |
| `2.0106434250148366e-07` | `2.0106434250148094e-07` | `2.0106434250148096e-07` | `2.0106434250148096e-07` | 0.639 | 0.361 | **NumPy** |
| `-0.12745564824679081` | `-0.12676993377656384` | `-0.12676993377656387` | `-0.12676993377656384` | 0.331 | 0.669 | Alisti |
| `0.4370832508429885` | `0.41122384025617775` | `0.4112238402561777` | `0.41122384025617775` | 0.345 | 0.655 | Alisti |
| `-0.6126675209961832` | `-0.5460021094690148` | `-0.5460021094690147` | `-0.5460021094690148` | 0.249 | 0.751 | Alisti |
| `4.400920811960517e-06` | `4.4009208119321046e-06` | `4.400920811932104e-06` | `4.400920811932104e-06` | 0.556 | 0.444 | **NumPy** |
| `-0.11087933727600592` | `-0.11042716884043575` | `-0.11042716884043577` | `-0.11042716884043575` | 0.374 | 0.626 | Alisti |
| `-0.060678337366730714` | `-0.06060397715133167` | `-0.06060397715133168` | `-0.06060397715133168` | 0.767 | 0.233 | **NumPy** |
| `-0.3459443502282397` | `-0.3327738915756862` | `-0.33277389157568626` | `-0.3327738915756862` | 0.477 | 0.523 | Alisti |
| `-0.25257295882329345` | `-0.24733575340148656` | `-0.24733575340148659` | `-0.24733575340148659` | 0.509 | 0.491 | **NumPy** |
| `4.160568576151251e-06` | `4.160568576127245e-06` | `4.160568576127244e-06` | `4.160568576127245e-06` | 0.392 | 0.608 | Alisti |
| `2.1304056430235505` | `0.9721709913035149` | `0.972170991303515` | `0.9721709913035149` | 0.336 | 0.664 | Alisti |
| `11.999477783683687` | `0.9999999999244185` | `0.9999999999244183` | `0.9999999999244185` | 0.437 | 0.563 | Alisti |
| `-0.5191739057190716` | `-0.47706217881331253` | `-0.4770621788133125` | `-0.47706217881331253` | 0.047 | 0.953 | Alisti |
| `9.212561040938802e-06` | `9.212561040678173e-06` | `9.212561040678175e-06` | `9.212561040678175e-06` | 0.805 | 0.195 | **NumPy** |
| `-0.028294585925531884` | `-0.02828703761565917` | `-0.028287037615659167` | `-0.02828703761565917` | 0.372 | 0.628 | Alisti |
| `-9.375010093208402` | `-0.9999999856120245` | `-0.9999999856120244` | `-0.9999999856120245` | 0.314 | 0.686 | Alisti |
| `-0.06140541773424852` | `-0.061328355020899075` | `-0.06132835502089908` | `-0.06132835502089908` | 1.163 | 0.163 | **NumPy** |
| `-0.6243917942047119` | `-0.5541784469620405` | `-0.5541784469620404` | `-0.5541784469620405` | 0.394 | 0.606 | Alisti |
| `0.0030362426699539822` | `0.003036233339847895` | `0.0030362333398478956` | `0.0030362333398478956` | 0.647 | 0.353 | **NumPy** |
| `0.19555411067188086` | `0.19309890506674973` | `0.1930989050667497` | `0.19309890506674973` | 0.379 | 0.621 | Alisti |
| `-0.23895126208662987` | `-0.2345049284493447` | `-0.23450492844934467` | `-0.2345049284493447` | 0.453 | 0.547 | Alisti |
| `-0.18947285251877558` | `-0.1872375893270672` | `-0.18723758932706716` | `-0.1872375893270672` | 0.253 | 0.747 | Alisti |
| `-0.9935769257135689` | `-0.7588834064603125` | `-0.7588834064603124` | `-0.7588834064603125` | 0.431 | 0.569 | Alisti |
| `-0.6089191325008869` | `-0.5433658009972258` | `-0.5433658009972256` | `-0.5433658009972258` | 0.322 | 0.678 | Alisti |
| `10.672970570158213` | `0.9999999989269857` | `0.9999999989269855` | `0.9999999989269857` | 0.434 | 0.566 | Alisti |
| `0.37267394037917256` | `0.35632836370041454` | `0.3563283637004145` | `0.3563283637004145` | 0.613 | 0.387 | **NumPy** |
| `-0.22790320801597416` | `-0.22403774241327407` | `-0.2240377424132741` | `-0.2240377424132741` | 0.917 | 0.083 | **NumPy** |
| `13.723258976824582` | `0.9999999999975948` | `0.9999999999975947` | `0.9999999999975948` | 0.490 | 0.510 | Alisti |
| `1.4937433963545608e-05` | `1.4937433962434626e-05` | `1.4937433962434628e-05` | `1.4937433962434626e-05` | 0.406 | 0.594 | Alisti |
| `1.46579795035719e-07` | `1.4657979503571798e-07` | `1.4657979503571795e-07` | `1.4657979503571795e-07` | 0.660 | 0.340 | **NumPy** |
| `4.273420465807044e-05` | `4.2734204632056527e-05` | `4.273420463205653e-05` | `4.273420463205653e-05` | 0.583 | 0.417 | **NumPy** |
| `8.33108087722212` | `0.9999998839232971` | `0.999999883923297` | `0.9999998839232971` | 0.417 | 0.583 | Alisti |
| `0.0007774441813925853` | `0.0007774440247584937` | `0.0007774440247584936` | `0.0007774440247584936` | 0.924 | 0.076 | **NumPy** |
| `-9.80126092908904` | `-0.9999999938657296` | `-0.9999999938657295` | `-0.9999999938657296` | 0.293 | 0.707 | Alisti |
| `0.07924367440864444` | `0.07907821819217078` | `0.0790782181921708` | `0.0790782181921708` | 0.536 | 0.464 | **NumPy** |
| `9.919754674425349` | `0.9999999951600536` | `0.9999999951600534` | `0.9999999951600536` | 0.477 | 0.523 | Alisti |
| `-0.18997317934841879` | `-0.18772033047784914` | `-0.1877203304778491` | `-0.18772033047784914` | 0.401 | 0.599 | Alisti |
| `0.022366069614463784` | `0.022362340885035574` | `0.022362340885035577` | `0.022362340885035577` | 0.509 | 0.491 | **NumPy** |
| `-0.5462319566388183` | `-0.49769081707210766` | `-0.4976908170721076` | `-0.49769081707210766` | 0.101 | 0.899 | Alisti |
| `-0.018985116464257837` | `-0.01898283582848063` | `-0.018982835828480628` | `-0.018982835828480628` | 0.765 | 0.235 | **NumPy** |
| `-0.07890746197538097` | `-0.07874409934717798` | `-0.07874409934717799` | `-0.07874409934717798` | 0.429 | 0.571 | Alisti |
| `0.5537349306978285` | `0.5033142290979469` | `0.5033142290979468` | `0.5033142290979469` | 0.450 | 0.550 | Alisti |
| `0.7829238148406148` | `0.6543816982152327` | `0.6543816982152326` | `0.6543816982152327` | 0.461 | 0.539 | Alisti |
| `-0.32287436351180077` | `-0.31210361914480056` | `-0.3121036191448006` | `-0.31210361914480056` | 0.434 | 0.566 | Alisti |
| `-0.08468763111159205` | `-0.0844857504947454` | `-0.08448575049474541` | `-0.0844857504947454` | 0.456 | 0.544 | Alisti |
| `9.622746951090223e-07` | `9.622746951087255e-07` | `9.622746951087252e-07` | `9.622746951087252e-07` | 0.606 | 0.394 | **NumPy** |
| `-0.5797320024616319` | `-0.5224706162041042` | `-0.5224706162041041` | `-0.5224706162041042` | 0.405 | 0.595 | Alisti |
| `-0.4383135099531602` | `-0.41224553893699806` | `-0.412245538936998` | `-0.41224553893699806` | 0.446 | 0.554 | Alisti |
| `0.001689357864803045` | `0.0016893562577018518` | `0.001689356257701852` | `0.0016893562577018518` | 0.408 | 0.592 | Alisti |
| `0.23858803510665894` | `0.2341616470262906` | `0.23416164702629058` | `0.23416164702629058` | 0.577 | 0.423 | **NumPy** |
| `11.097734584473073` | `0.9999999995411611` | `0.999999999541161` | `0.9999999995411611` | 0.230 | 0.770 | Alisti |
| `-5.907876417040825` | `-0.9999852255768947` | `-0.9999852255768946` | `-0.9999852255768947` | 0.343 | 0.657 | Alisti |
| `-0.5831302865408361` | `-0.5249368635108232` | `-0.5249368635108231` | `-0.5249368635108232` | 0.290 | 0.710 | Alisti |
| `-0.6160949434706906` | `-0.5484032517183012` | `-0.5484032517183011` | `-0.5484032517183011` | 0.505 | 0.495 | **NumPy** |
| `7.484426558949053` | `0.9999993688398814` | `0.9999993688398815` | `0.9999993688398814` | 0.393 | 0.607 | Alisti |
| `19.040311744902283` | `0.9999999999999999` | `1.0` | `0.9999999999999999` | 0.478 | 0.522 | Alisti |
| `7.867517592618242` | `0.9999997066466997` | `0.9999997066466998` | `0.9999997066466997` | 0.423 | 0.577 | Alisti |
| `4.868154298746958` | `0.9998818104082909` | `0.9998818104082908` | `0.9998818104082909` | 0.447 | 0.553 | Alisti |
| `-0.027698691366670993` | `-0.027691609899593746` | `-0.02769160989959375` | `-0.02769160989959375` | 0.670 | 0.330 | **NumPy** |
| `-0.05954924272373319` | `-0.05947895298996174` | `-0.059478952989961746` | `-0.059478952989961746` | 1.045 | 0.045 | **NumPy** |
| `0.010178098724321584` | `0.010177747276604313` | `0.010177747276604315` | `0.010177747276604315` | 0.841 | 0.159 | **NumPy** |
| `1.669056709157303` | `0.9314268611083267` | `0.9314268611083268` | `0.9314268611083267` | 0.428 | 0.572 | Alisti |
| `3.535524185979739` | `0.9983027571086549` | `0.9983027571086548` | `0.9983027571086549` | 0.306 | 0.694 | Alisti |
| `-0.5714022783505226` | `-0.5163883736009915` | `-0.5163883736009914` | `-0.5163883736009915` | 0.487 | 0.513 | Alisti |
| `-0.2905725850723684` | `-0.28266173476033324` | `-0.2826617347603333` | `-0.2826617347603333` | 0.502 | 0.498 | **NumPy** |
| `11.196398145752028` | `0.9999999996233291` | `0.999999999623329` | `0.9999999996233291` | 0.335 | 0.665 | Alisti |
| `1.5060605606023636e-07` | `1.506060560602352e-07` | `1.5060605606023522e-07` | `1.5060605606023522e-07` | 0.981 | 0.019 | **NumPy** |
| `-0.09503857922981834` | `-0.09475346928292877` | `-0.09475346928292878` | `-0.09475346928292878` | 0.577 | 0.423 | **NumPy** |
| `9.06937259552069` | `0.9999999734861348` | `0.9999999734861347` | `0.9999999734861348` | 0.336 | 0.664 | Alisti |
| `0.004888614639639854` | `0.004888575696406621` | `0.00488857569640662` | `0.004888575696406621` | 0.306 | 0.694 | Alisti |
| `0.5668698460794985` | `0.5130567711198372` | `0.513056771119837` | `0.5130567711198372` | 0.493 | 0.507 | Alisti |
| `0.023401285521686077` | `0.02339701478524127` | `0.023397014785241272` | `0.02339701478524127` | 0.284 | 0.716 | Alisti |
| `-0.5022663434519449` | `-0.4638976501424976` | `-0.46389765014249756` | `-0.4638976501424976` | 0.083 | 0.917 | Alisti |
| `-1.4840241055935621` | `-0.9022191968717675` | `-0.9022191968717674` | `-0.9022191968717675` | 0.369 | 0.631 | Alisti |
| `0.026719596820246976` | `0.02671323993397352` | `0.026713239933973523` | `0.026713239933973523` | 0.503 | 0.497 | **NumPy** |
| `-0.6345402565784752` | `-0.5611706125932615` | `-0.5611706125932614` | `-0.5611706125932615` | 0.376 | 0.624 | Alisti |
| `-0.21932182786986232` | `-0.21587158729355993` | `-0.2158715872935599` | `-0.21587158729355993` | 0.213 | 0.787 | Alisti |
| `-0.18668414230404173` | `-0.18454524664652233` | `-0.1845452466465223` | `-0.18454524664652233` | 0.282 | 0.718 | Alisti |
| `2.312090352643281` | `0.9805672869447497` | `0.9805672869447498` | `0.9805672869447498` | 0.520 | 0.480 | **NumPy** |
| `3.197215839289129` | `0.9966639037363488` | `0.9966639037363487` | `0.9966639037363488` | 0.311 | 0.689 | Alisti |
| `-0.23565658634543074` | `-0.2313890392494151` | `-0.23138903924941506` | `-0.23138903924941506` | 0.740 | 0.260 | **NumPy** |
| `-0.11932081449776888` | `-0.11875774596656495` | `-0.11875774596656494` | `-0.11875774596656494` | 0.727 | 0.273 | **NumPy** |
| `0.5973764224909246` | `0.5351800577515161` | `0.535180057751516` | `0.535180057751516` | 0.627 | 0.373 | **NumPy** |
| `1.1670911405553e-05` | `1.16709114050231e-05` | `1.1670911405023102e-05` | `1.1670911405023102e-05` | 0.868 | 0.132 | **NumPy** |
| `1.2215865976177156` | `0.8401215685426726` | `0.8401215685426725` | `0.8401215685426726` | 0.400 | 0.600 | Alisti |
| `0.00018769199231169592` | `0.0001876919901076737` | `0.00018769199010767367` | `0.0001876919901076737` | 0.294 | 0.706 | Alisti |
| `1.560917874565348` | `0.915569032059993` | `0.9155690320599931` | `0.915569032059993` | 0.383 | 0.617 | Alisti |
| `0.2084494517184794` | `0.20548189415094387` | `0.20548189415094384` | `0.20548189415094384` | 0.773 | 0.227 | **NumPy** |
| `9.704695806605741` | `0.9999999925588798` | `0.9999999925588797` | `0.9999999925588798` | 0.222 | 0.778 | Alisti |
| `-0.22220982863131858` | `-0.21862328249399554` | `-0.2186232824939955` | `-0.21862328249399554` | 0.439 | 0.561 | Alisti |
| `9.491902438458055` | `0.9999999886114538` | `0.9999999886114537` | `0.9999999886114538` | 0.241 | 0.759 | Alisti |
| `-0.277614448685199` | `-0.2706957642519663` | `-0.27069576425196634` | `-0.27069576425196634` | 0.559 | 0.441 | **NumPy** |
| `8.986029295968511e-05` | `8.986029271781498e-05` | `8.986029271781499e-05` | `8.986029271781499e-05` | 0.606 | 0.394 | **NumPy** |
| `13.95832942193374` | `0.999999999998497` | `0.9999999999984969` | `0.999999999998497` | 0.448 | 0.552 | Alisti |
| `4.445368458982557` | `0.9997247215387102` | `0.9997247215387101` | `0.9997247215387102` | 0.426 | 0.574 | Alisti |
| `-0.05033226787932588` | `-0.050289808036156965` | `-0.05028980803615697` | `-0.05028980803615697` | 0.847 | 0.153 | **NumPy** |
| `0.005765457820426125` | `0.00576539393903449` | `0.0057653939390344905` | `0.0057653939390344905` | 0.580 | 0.420 | **NumPy** |
| `-14.767742971889675` | `-0.9999999999997022` | `-0.9999999999997021` | `-0.9999999999997022` | 0.386 | 0.614 | Alisti |
| `0.2432503397576511` | `0.23856347218313462` | `0.2385634721831346` | `0.2385634721831346` | 0.850 | 0.150 | **NumPy** |
| `0.8230962264351547` | `0.6767515706162661` | `0.676751570616266` | `0.676751570616266` | 0.605 | 0.395 | **NumPy** |
| `-0.021675996024087135` | `-0.02167260184838562` | `-0.021672601848385615` | `-0.02167260184838562` | 0.304 | 0.696 | Alisti |
| `-0.09818600591365617` | `-0.09787169743313509` | `-0.09787169743313508` | `-0.09787169743313508` | 0.581 | 0.419 | **NumPy** |
| `-0.12627757992595434` | `-0.12561062514040097` | `-0.12561062514040094` | `-0.12561062514040094` | 0.614 | 0.386 | **NumPy** |
| `9.927444282686338` | `0.9999999952339187` | `0.9999999952339186` | `0.9999999952339187` | 0.487 | 0.513 | Alisti |
| `0.29289583091088495` | `0.2847979520196823` | `0.2847979520196822` | `0.2847979520196822` | 0.687 | 0.313 | **NumPy** |
| `11.374340397072956` | `0.9999999997361219` | `0.9999999997361217` | `0.9999999997361219` | 0.215 | 0.785 | Alisti |
| `-15.556884824763983` | `-0.9999999999999386` | `-0.9999999999999385` | `-0.9999999999999386` | 0.454 | 0.546 | Alisti |
| `11.421568221412599` | `0.9999999997599057` | `0.9999999997599056` | `0.9999999997599057` | 0.396 | 0.604 | Alisti |
| `12.1923046419397` | `0.9999999999486041` | `0.999999999948604` | `0.9999999999486041` | 0.394 | 0.606 | Alisti |
| `-9.264287946280092` | `-0.9999999820455658` | `-0.9999999820455657` | `-0.9999999820455658` | 0.491 | 0.509 | Alisti |
| `-0.034398917606580065` | `-0.034385356111546354` | `-0.03438535611154636` | `-0.034385356111546354` | 0.334 | 0.666 | Alisti |
| `-2.457880391739309` | `-0.9854464016569286` | `-0.9854464016569288` | `-0.9854464016569286` | 0.421 | 0.579 | Alisti |
| `0.615867777261883` | `0.5482443850781983` | `0.5482443850781982` | `0.5482443850781983` | 0.403 | 0.597 | Alisti |
| `-0.3490513567812741` | `-0.33553397038720184` | `-0.3355339703872019` | `-0.3355339703872019` | 0.550 | 0.450 | **NumPy** |
| `9.188487440903773e-06` | `9.188487440645184e-06` | `9.188487440645182e-06` | `9.188487440645184e-06` | 0.276 | 0.724 | Alisti |
| `-0.0888417405076325` | `-0.08860873778166635` | `-0.08860873778166636` | `-0.08860873778166635` | 0.317 | 0.683 | Alisti |
| `-0.4190474785864353` | `-0.3961276806639284` | `-0.39612768066392834` | `-0.3961276806639284` | 0.455 | 0.545 | Alisti |
| `4.6147235278595835e-07` | `4.614723527859256e-07` | `4.6147235278592563e-07` | `4.614723527859256e-07` | 0.221 | 0.779 | Alisti |
| `9.378557838499546` | `0.9999999857137529` | `0.9999999857137528` | `0.9999999857137529` | 0.248 | 0.752 | Alisti |
| `-0.08862707619013423` | `-0.08839575485495717` | `-0.08839575485495715` | `-0.08839575485495715` | 0.633 | 0.367 | **NumPy** |
| `-0.11333978661994139` | `-0.11285694999654972` | `-0.11285694999654973` | `-0.11285694999654973` | 0.572 | 0.428 | **NumPy** |
| `-0.6815776964649558` | `-0.5925441063348187` | `-0.5925441063348186` | `-0.5925441063348187` | 0.464 | 0.536 | Alisti |
| `-0.07441852418449807` | `-0.07428144834173785` | `-0.07428144834173783` | `-0.07428144834173785` | 0.359 | 0.641 | Alisti |
| `-0.07290601447285923` | `-0.07277711638903345` | `-0.07277711638903346` | `-0.07277711638903345` | 0.455 | 0.545 | Alisti |
| `0.3072729897685349` | `0.29795420547297635` | `0.2979542054729764` | `0.2979542054729764` | 0.601 | 0.399 | **NumPy** |
| `0.8099721628241241` | `0.6695749029855229` | `0.6695749029855228` | `0.6695749029855229` | 0.415 | 0.585 | Alisti |
| `-0.10792431998562971` | `-0.10750724118779129` | `-0.1075072411877913` | `-0.10750724118779129` | 0.266 | 0.734 | Alisti |
| `-0.020449850907054916` | `-0.020447000699141564` | `-0.020447000699141567` | `-0.020447000699141564` | 0.412 | 0.588 | Alisti |
| `-4.0665621985681355` | `-0.9994128738311162` | `-0.9994128738311161` | `-0.9994128738311162` | 0.326 | 0.674 | Alisti |
| `-0.6987691991962492` | `-0.6035859579532793` | `-0.6035859579532792` | `-0.6035859579532792` | 0.580 | 0.420 | **NumPy** |
| `10.077097954461351` | `0.9999999964667536` | `0.9999999964667535` | `0.9999999964667536` | 0.291 | 0.709 | Alisti |
| `9.266065183095634` | `0.9999999821092711` | `0.999999982109271` | `0.9999999821092711` | 0.377 | 0.623 | Alisti |
| `0.1440697624348104` | `0.1430811938594358` | `0.14308119385943577` | `0.14308119385943577` | 0.568 | 0.432 | **NumPy** |
| `-0.07180019095540047` | `-0.0716770617929159` | `-0.07167706179291591` | `-0.07167706179291591` | 0.712 | 0.288 | **NumPy** |
| `0.0002911404857960933` | `0.0002911404775701343` | `0.0002911404775701344` | `0.0002911404775701344` | 0.618 | 0.382 | **NumPy** |
| `1.5974663621103764e-08` | `1.5974663621103764e-08` | `1.597466362110376e-08` | `1.5974663621103764e-08` | 0.411 | 0.589 | Alisti |
| `-0.01953391294427549` | `-0.019531428780594693` | `-0.019531428780594697` | `-0.019531428780594693` | 0.424 | 0.576 | Alisti |
| `3.566583720641057e-08` | `3.566583720641055e-08` | `3.5665837206410555e-08` | `3.5665837206410555e-08` | 0.715 | 0.285 | **NumPy** |
| `6.268899170914665` | `0.9999928231841606` | `0.9999928231841607` | `0.9999928231841606` | 0.471 | 0.529 | Alisti |
| `8.820470999460667` | `0.9999999563819526` | `0.9999999563819525` | `0.9999999563819526` | 0.378 | 0.622 | Alisti |
| `0.0006862407618782703` | `0.0006862406541553307` | `0.0006862406541553306` | `0.0006862406541553306` | 0.953 | 0.047 | **NumPy** |
| `0.5160343628376722` | `0.4746335296824278` | `0.4746335296824277` | `0.4746335296824277` | 0.534 | 0.466 | **NumPy** |
| `8.132283389836886e-07` | `8.132283389835093e-07` | `8.132283389835092e-07` | `8.132283389835093e-07` | 0.191 | 0.809 | Alisti |
| `0.028214543848565497` | `0.02820705940396858` | `0.028207059403968577` | `0.028207059403968577` | 0.648 | 0.352 | **NumPy** |
| `-0.08298806400145378` | `-0.08279807391900278` | `-0.08279807391900279` | `-0.08279807391900278` | 0.451 | 0.549 | Alisti |
| `-0.5442300589739414` | `-0.49618328176742477` | `-0.4961832817674247` | `-0.49618328176742477` | 0.307 | 0.693 | Alisti |
| `2.2451288263133696e-08` | `2.2451288263133693e-08` | `2.245128826313369e-08` | `2.2451288263133693e-08` | 0.140 | 0.860 | Alisti |
| `11.62515391712077` | `0.99999999984021` | `0.9999999998402099` | `0.99999999984021` | 0.382 | 0.618 | Alisti |
| `-0.03460754370987284` | `-0.034593734047339064` | `-0.03459373404733907` | `-0.034593734047339064` | 0.487 | 0.513 | Alisti |
| `5.040373555661401e-08` | `5.040373555661397e-08` | `5.040373555661396e-08` | `5.040373555661397e-08` | 0.450 | 0.550 | Alisti |
| `0.7176190433092415` | `0.6154323170938338` | `0.6154323170938337` | `0.6154323170938338` | 0.319 | 0.681 | Alisti |
| `1.3876258484850028e-08` | `1.3876258484850028e-08` | `1.3876258484850026e-08` | `1.3876258484850026e-08` | 0.538 | 0.462 | **NumPy** |
| `3.7392293796874583` | `0.9988703828928779` | `0.9988703828928778` | `0.9988703828928779` | 0.314 | 0.686 | Alisti |
| `8.246614575609024e-05` | `8.246614556914869e-05` | `8.24661455691487e-05` | `8.246614556914869e-05` | 0.386 | 0.614 | Alisti |
| `0.05800457550687444` | `0.057939610210017485` | `0.05793961021001749` | `0.057939610210017485` | 0.163 | 0.837 | Alisti |
| `1.3965727879310914e-05` | `1.396572787840295e-05` | `1.3965727878402948e-05` | `1.396572787840295e-05` | 0.385 | 0.615 | Alisti |
| `9.54987898026593` | `0.999999989858306` | `0.9999999898583058` | `0.999999989858306` | 0.237 | 0.763 | Alisti |
| `-0.09768492983152588` | `-0.09737539679560825` | `-0.09737539679560824` | `-0.09737539679560824` | 0.574 | 0.426 | **NumPy** |
| `-5.648149852640927` | `-0.9999751627233714` | `-0.9999751627233713` | `-0.9999751627233714` | 0.364 | 0.636 | Alisti |
| `0.05448787705972791` | `0.05443401747941389` | `0.0544340174794139` | `0.05443401747941389` | 0.276 | 0.724 | Alisti |
| `0.06209130259230733` | `0.06201163130276531` | `0.06201163130276532` | `0.06201163130276532` | 0.588 | 0.412 | **NumPy** |
| `-0.0413483800247556` | `-0.04132483184494895` | `-0.041324831844948944` | `-0.041324831844948944` | 0.532 | 0.468 | **NumPy** |
| `-0.14412335535632878` | `-0.1431336892118518` | `-0.14313368921185177` | `-0.14313368921185177` | 0.542 | 0.458 | **NumPy** |
| `0.03701985299525208` | `0.037002950734135384` | `0.03700295073413539` | `0.037002950734135384` | 0.264 | 0.736 | Alisti |
| `19.0279391289223` | `0.9999999999999999` | `1.0` | `0.9999999999999999` | 0.465 | 0.535 | Alisti |
| `6.933776375869744e-05` | `6.933776364757847e-05` | `6.933776364757846e-05` | `6.933776364757847e-05` | 0.374 | 0.626 | Alisti |
| `-0.5222753799268816` | `-0.4794542467449102` | `-0.47945424674491016` | `-0.4794542467449102` | 0.009 | 1.009 | Alisti |
| `0.00010368708597840895` | `0.00010368708560682858` | `0.00010368708560682859` | `0.00010368708560682859` | 0.787 | 0.213 | **NumPy** |
| `-0.8124714170916328` | `-0.6709513589314212` | `-0.6709513589314211` | `-0.6709513589314211` | 0.664 | 0.336 | **NumPy** |
| `2.188740036265617e-05` | `2.1887400359161058e-05` | `2.1887400359161055e-05` | `2.1887400359161058e-05` | 0.447 | 0.553 | Alisti |
| `1.9941165778329172e-05` | `1.9941165775685972e-05` | `1.994116577568597e-05` | `1.994116577568597e-05` | 0.574 | 0.426 | **NumPy** |
| `8.150356158148497` | `0.9999998333825247` | `0.9999998333825246` | `0.9999998333825247` | 0.216 | 0.784 | Alisti |
| `-0.10721598652286171` | `-0.10680704130261258` | `-0.1068070413026126` | `-0.1068070413026126` | 0.539 | 0.461 | **NumPy** |
| `6.210402969736606` | `0.9999919324667591` | `0.9999919324667592` | `0.9999919324667591` | 0.426 | 0.574 | Alisti |
| `9.31604808429256` | `0.9999999838112454` | `0.9999999838112453` | `0.9999999838112454` | 0.386 | 0.614 | Alisti |
| `5.365015480900183` | `0.9999562450434479` | `0.9999562450434478` | `0.9999562450434479` | 0.431 | 0.569 | Alisti |
| `7.24218724791915e-06` | `7.242187247792535e-06` | `7.242187247792534e-06` | `7.242187247792534e-06` | 0.584 | 0.416 | **NumPy** |
| `15.8103341399692` | `0.999999999999963` | `0.9999999999999629` | `0.999999999999963` | 0.379 | 0.621 | Alisti |
| `-0.11991372564807534` | `-0.11934225382711013` | `-0.11934225382711011` | `-0.11934225382711011` | 0.793 | 0.207 | **NumPy** |
| `-0.6731345751322806` | `-0.587038021142111` | `-0.5870380211421109` | `-0.587038021142111` | 0.497 | 0.503 | Alisti |
| `2.384416840504855` | `0.9831624023469192` | `0.9831624023469193` | `0.9831624023469192` | 0.380 | 0.620 | Alisti |
| `-0.12941019045319127` | `-0.12869258644769851` | `-0.1286925864476985` | `-0.1286925864476985` | 0.555 | 0.445 | **NumPy** |
| `-0.5979428347200155` | `-0.5355841169692724` | `-0.5355841169692723` | `-0.5355841169692724` | 0.250 | 0.750 | Alisti |
| `-0.11090168682858348` | `-0.11044924580451221` | `-0.11044924580451222` | `-0.11044924580451222` | 0.765 | 0.235 | **NumPy** |
| `7.415026604256331e-08` | `7.415026604256318e-08` | `7.415026604256317e-08` | `7.415026604256318e-08` | 0.268 | 0.732 | Alisti |
| `0.545974503736943` | `0.4974971094468232` | `0.4974971094468231` | `0.4974971094468232` | 0.385 | 0.615 | Alisti |
| `0.010348679343440676` | `0.01034830992809469` | `0.010348309928094688` | `0.010348309928094688` | 0.651 | 0.349 | **NumPy** |
| `3.029864749626256e-08` | `3.029864749626255e-08` | `3.0298647496262544e-08` | `3.029864749626255e-08` | 0.401 | 0.599 | Alisti |
| `-0.1365420349861151` | `-0.13569976482840934` | `-0.1356997648284093` | `-0.1356997648284093` | 0.691 | 0.309 | **NumPy** |
| `-0.21598267391035195` | `-0.2126857551211516` | `-0.21268575512115157` | `-0.21268575512115157` | 0.886 | 0.114 | **NumPy** |
| `-0.046049751551333507` | `-0.04601722841669655` | `-0.046017228416696546` | `-0.046017228416696546` | 0.728 | 0.272 | **NumPy** |
| `-0.022457285410137102` | `-0.022453510879813354` | `-0.022453510879813357` | `-0.022453510879813354` | 0.466 | 0.534 | Alisti |
| `0.501317978836596` | `0.46315304720855593` | `0.4631530472085559` | `0.46315304720855593` | 0.428 | 0.572 | Alisti |
| `10.878375361906365` | `0.99999999928847` | `0.9999999992884699` | `0.99999999928847` | 0.430 | 0.570 | Alisti |
| `-0.08979623997583985` | `-0.08955566261364421` | `-0.08955566261364423` | `-0.08955566261364423` | 0.845 | 0.155 | **NumPy** |
| `-0.9845171933993697` | `-0.7550147179742046` | `-0.7550147179742045` | `-0.7550147179742046` | 0.397 | 0.603 | Alisti |
| `0.6921394355595112` | `0.5993546532111829` | `0.5993546532111828` | `0.5993546532111828` | 0.575 | 0.425 | **NumPy** |
| `-0.5393193236127746` | `-0.49247254704998417` | `-0.4924725470499841` | `-0.49247254704998417` | 0.178 | 0.822 | Alisti |
| `-0.5399606470018625` | `-0.4929581773392049` | `-0.49295817733920483` | `-0.4929581773392049` | 0.196 | 0.804 | Alisti |
| `-0.1498724715784192` | `-0.14876032972570308` | `-0.14876032972570305` | `-0.14876032972570305` | 0.571 | 0.429 | **NumPy** |
| `-0.05517121531982381` | `-0.05511530551789167` | `-0.05511530551789168` | `-0.05511530551789167` | 0.207 | 0.793 | Alisti |
| `-0.023571978346342632` | `-0.023567613486203072` | `-0.023567613486203075` | `-0.023567613486203072` | 0.449 | 0.551 | Alisti |
| `0.021849273161110003` | `0.021845796944703264` | `0.02184579694470326` | `0.021845796944703264` | 0.304 | 0.696 | Alisti |
| `9.926914340350777` | `0.9999999952288645` | `0.9999999952288644` | `0.9999999952288645` | 0.444 | 0.556 | Alisti |
| `-0.017556656468581025` | `-0.017554852825348268` | `-0.017554852825348265` | `-0.017554852825348265` | 0.809 | 0.191 | **NumPy** |
| `5.6369592901319265` | `0.9999746005769686` | `0.9999746005769685` | `0.9999746005769686` | 0.489 | 0.511 | Alisti |
| `6.150713822904791e-08` | `6.150713822904784e-08` | `6.150713822904783e-08` | `6.150713822904783e-08` | 0.861 | 0.139 | **NumPy** |
| `0.5321888723410666` | `0.4870524975638666` | `0.48705249756386654` | `0.4870524975638666` | 0.079 | 0.921 | Alisti |
| `1.99247391242779e-07` | `1.9924739124277634e-07` | `1.9924739124277637e-07` | `1.9924739124277634e-07` | 0.389 | 0.611 | Alisti |
| `0.062427202756537056` | `0.0623462328000169` | `0.06234623280001691` | `0.06234623280001691` | 1.056 | 0.056 | **NumPy** |
| `0.5576722603291273` | `0.5062483042012369` | `0.5062483042012368` | `0.5062483042012368` | 0.557 | 0.443 | **NumPy** |
| `9.220776389818639` | `0.9999999804131147` | `0.9999999804131146` | `0.9999999804131147` | 0.232 | 0.768 | Alisti |
| `-0.029413163208677904` | `-0.02940468403207003` | `-0.029404684032070028` | `-0.02940468403207003` | 0.345 | 0.655 | Alisti |
| `0.009836291370406739` | `0.009835974153670317` | `0.009835974153670319` | `0.009835974153670319` | 0.706 | 0.294 | **NumPy** |
| `-0.08464322329550572` | `-0.08444165948924261` | `-0.08444165948924262` | `-0.08444165948924262` | 0.544 | 0.456 | **NumPy** |
| `-6.561964855063707` | `-0.9999960062684016` | `-0.9999960062684017` | `-0.9999960062684016` | 0.425 | 0.575 | Alisti |
| `-0.054238344021131014` | `-0.054185220448478545` | `-0.05418522044847854` | `-0.05418522044847854` | 0.671 | 0.329 | **NumPy** |
| `-0.136626578221494` | `-0.13578275029637352` | `-0.1357827502963735` | `-0.1357827502963735` | 0.543 | 0.457 | **NumPy** |
| `-0.08223127527162433` | `-0.08204642641501331` | `-0.08204642641501332` | `-0.08204642641501331` | 0.388 | 0.612 | Alisti |
| `0.11786257661879063` | `0.1173198262074689` | `0.11731982620746889` | `0.11731982620746889` | 0.801 | 0.199 | **NumPy** |
| `4.247640297748148` | `0.9995912217908534` | `0.9995912217908532` | `0.9995912217908534` | 0.338 | 0.662 | Alisti |
| `10.880631615873426` | `0.9999999992916736` | `0.9999999992916735` | `0.9999999992916736` | 0.405 | 0.595 | Alisti |
| `0.18931109411641955` | `0.1870814971107653` | `0.18708149711076527` | `0.1870814971107653` | 0.191 | 0.809 | Alisti |
| `0.018923918716609478` | `0.018921660062329742` | `0.01892166006232974` | `0.01892166006232974` | 0.607 | 0.393 | **NumPy** |
| `8.099338964062974e-08` | `8.099338964062957e-08` | `8.099338964062956e-08` | `8.099338964062957e-08` | 0.382 | 0.618 | Alisti |
| `-0.9143579336814582` | `-0.7232173580313278` | `-0.7232173580313279` | `-0.7232173580313279` | 0.624 | 0.376 | **NumPy** |
| `-0.9458537869137112` | `-0.7379002089362592` | `-0.7379002089362591` | `-0.7379002089362592` | 0.494 | 0.506 | Alisti |
| `11.86369242076762` | `0.9999999999008352` | `0.9999999999008351` | `0.9999999999008352` | 0.418 | 0.582 | Alisti |
| `0.7477840110659599` | `0.6338250636540101` | `0.63382506365401` | `0.6338250636540101` | 0.240 | 0.760 | Alisti |
| `0.6901806769892573` | `0.5980980580232781` | `0.598098058023278` | `0.5980980580232781` | 0.404 | 0.596 | Alisti |
| `-0.08427157811905672` | `-0.08407265272597192` | `-0.08407265272597193` | `-0.08407265272597192` | 0.481 | 0.519 | Alisti |
| `0.4730727216228843` | `0.4406786704626014` | `0.44067867046260145` | `0.44067867046260145` | 0.833 | 0.167 | **NumPy** |
| `13.622742969775572` | `0.9999999999970592` | `0.9999999999970591` | `0.9999999999970592` | 0.390 | 0.610 | Alisti |
| `-0.5104025052860379` | `-0.47025875220720065` | `-0.4702587522072006` | `-0.4702587522072006` | 0.557 | 0.443 | **NumPy** |
| `-0.02452059453078815` | `-0.024515681298507928` | `-0.024515681298507924` | `-0.024515681298507928` | 0.440 | 0.560 | Alisti |
| `2.0172433712101057e-05` | `2.0172433709364822e-05` | `2.017243370936482e-05` | `2.0172433709364822e-05` | 0.479 | 0.521 | Alisti |
| `-0.7156937080435455` | `-0.6142347984395512` | `-0.6142347984395511` | `-0.6142347984395511` | 0.525 | 0.475 | **NumPy** |
| `5.137949643351021e-06` | `5.137949643305809e-06` | `5.1379496433058095e-06` | `5.1379496433058095e-06` | 0.761 | 0.239 | **NumPy** |
| `3.031528223342881e-08` | `3.03152822334288e-08` | `3.0315282233428795e-08` | `3.03152822334288e-08` | 0.403 | 0.597 | Alisti |
| `6.56815399415791` | `0.9999960553991206` | `0.9999960553991207` | `0.9999960553991206` | 0.490 | 0.510 | Alisti |
| `-0.6651809397153556` | `-0.5818009751755084` | `-0.5818009751755083` | `-0.5818009751755084` | 0.306 | 0.694 | Alisti |
| `-0.1486804337917297` | `-0.1475944651128237` | `-0.14759446511282373` | `-0.1475944651128237` | 0.385 | 0.615 | Alisti |
| `0.0001560163629972949` | `0.00015601636173142466` | `0.00015601636173142469` | `0.00015601636173142466` | 0.328 | 0.672 | Alisti |
| `0.000402163890565417` | `0.0004021638688839863` | `0.0004021638688839862` | `0.0004021638688839862` | 0.520 | 0.480 | **NumPy** |
| `-0.33569274163659607` | `-0.3236266452691895` | `-0.32362664526918955` | `-0.3236266452691895` | 0.475 | 0.525 | Alisti |
| `1.7817775444370887e-08` | `1.7817775444370887e-08` | `1.7817775444370884e-08` | `1.7817775444370884e-08` | 0.570 | 0.430 | **NumPy** |
| `0.006684701246732728` | `0.006684601679373151` | `0.006684601679373152` | `0.006684601679373152` | 0.516 | 0.484 | **NumPy** |
| `-0.058492614839535106` | `-0.0584259974033101` | `-0.058425997403310094` | `-0.058425997403310094` | 0.775 | 0.225 | **NumPy** |
| `0.028848702553659678` | `0.028840702128786557` | `0.02884070212878656` | `0.028840702128786557` | 0.298 | 0.702 | Alisti |
| `0.6618093741126359` | `0.5795662837614076` | `0.5795662837614075` | `0.5795662837614076` | 0.266 | 0.734 | Alisti |
| `6.1306506977416575` | `0.9999905373581282` | `0.9999905373581283` | `0.9999905373581282` | 0.374 | 0.626 | Alisti |
| `-0.02327438201302589` | `-0.023270180370226753` | `-0.023270180370226757` | `-0.023270180370226753` | 0.339 | 0.661 | Alisti |
| `0.012102107317840186` | `0.012101516523532018` | `0.012101516523532016` | `0.012101516523532016` | 0.500 | 0.500 | **NumPy** |
| `-0.4912199828093323` | `-0.4551841809611148` | `-0.45518418096111474` | `-0.4551841809611148` | 0.333 | 0.667 | Alisti |
| `15.822294121608138` | `0.9999999999999639` | `0.9999999999999638` | `0.9999999999999639` | 0.499 | 0.501 | Alisti |
| `-7.436766452156007` | `-0.9999993057169252` | `-0.9999993057169253` | `-0.9999993057169252` | 0.400 | 0.600 | Alisti |
| `3.505323286401108` | `0.9981971764613713` | `0.9981971764613712` | `0.9981971764613713` | 0.285 | 0.715 | Alisti |
| `-0.3072249306295201` | `-0.29791041223907944` | `-0.2979104122390794` | `-0.2979104122390794` | 0.572 | 0.428 | **NumPy** |
| `-0.07315933797508478` | `-0.07302909351025415` | `-0.07302909351025413` | `-0.07302909351025413` | 0.558 | 0.442 | **NumPy** |
| `11.556346201337874` | `0.9999999998166356` | `0.9999999998166355` | `0.9999999998166356` | 0.453 | 0.547 | Alisti |
| `-0.5661592823453248` | `-0.5125330562865433` | `-0.5125330562865432` | `-0.5125330562865433` | 0.405 | 0.595 | Alisti |
| `-8.651303732767701` | `-0.9999999388209065` | `-0.9999999388209064` | `-0.9999999388209065` | 0.215 | 0.785 | Alisti |
| `-0.48121415730565786` | `-0.44721546129485545` | `-0.4472154612948554` | `-0.4472154612948554` | 0.579 | 0.421 | **NumPy** |
| `-0.4609357134035068` | `-0.4308465366152259` | `-0.4308465366152258` | `-0.4308465366152258` | 0.621 | 0.379 | **NumPy** |
| `0.29269997449591756` | `0.2846179714568265` | `0.28461797145682655` | `0.2846179714568265` | 0.491 | 0.509 | Alisti |
| `0.0023282089493156777` | `0.002328204742595095` | `0.0023282047425950947` | `0.0023282047425950947` | 0.805 | 0.195 | **NumPy** |
| `1.2387385983645537e-08` | `1.2387385983645535e-08` | `1.2387385983645537e-08` | `1.2387385983645537e-08` | 0.617 | 0.383 | **NumPy** |
| `-0.6455885737902414` | `-0.568692733947257` | `-0.5686927339472568` | `-0.5686927339472568` | 0.563 | 0.437 | **NumPy** |
| `-0.0302840125076351` | `-0.030274757863886604` | `-0.030274757863886607` | `-0.030274757863886607` | 0.579 | 0.421 | **NumPy** |
| `-0.06676668499599851` | `-0.06666765095618904` | `-0.06666765095618905` | `-0.06666765095618905` | 0.571 | 0.429 | **NumPy** |
| `0.4941617753356695` | `0.45751333014828294` | `0.4575133301482829` | `0.45751333014828294` | 0.331 | 0.669 | Alisti |
| `0.005028711829095752` | `0.005028669440932386` | `0.0050286694409323865` | `0.0050286694409323865` | 0.897 | 0.103 | **NumPy** |
| `1.9010464681778103` | `0.9563269565972794` | `0.9563269565972795` | `0.9563269565972794` | 0.319 | 0.681 | Alisti |
| `-0.5566048505716026` | `-0.5054540291528055` | `-0.5054540291528054` | `-0.5054540291528055` | 0.204 | 0.796 | Alisti |
| `-0.1292813647560442` | `-0.12856589223388729` | `-0.1285658922338873` | `-0.1285658922338873` | 0.618 | 0.382 | **NumPy** |
| `-0.4128683162853122` | `-0.3909054185749512` | `-0.39090541857495115` | `-0.3909054185749512` | 0.295 | 0.705 | Alisti |
| `9.369606532622129` | `0.9999999854556887` | `0.9999999854556886` | `0.9999999854556887` | 0.396 | 0.604 | Alisti |
| `8.07204326428473` | `0.9999998051312234` | `0.9999998051312233` | `0.9999998051312234` | 0.325 | 0.675 | Alisti |
| `-0.30835415702313185` | `-0.29893907261010877` | `-0.2989390726101088` | `-0.29893907261010877` | 0.489 | 0.511 | Alisti |
| `-0.21440675714984536` | `-0.21118062208141708` | `-0.21118062208141705` | `-0.21118062208141708` | 0.298 | 0.702 | Alisti |
| `-0.7028409191407263` | `-0.6061679253423607` | `-0.6061679253423606` | `-0.6061679253423607` | 0.228 | 0.772 | Alisti |
| `0.003256975273251473` | `0.003256963756757442` | `0.0032569637567574426` | `0.003256963756757442` | 0.361 | 0.639 | Alisti |
| `-0.23475648323073983` | `-0.23053695121665038` | `-0.23053695121665035` | `-0.23053695121665038` | 0.302 | 0.698 | Alisti |
| `-0.15841480345807868` | `-0.15710281869052603` | `-0.15710281869052606` | `-0.15710281869052606` | 0.648 | 0.352 | **NumPy** |
| `-0.0686025790694792` | `-0.06849515952885633` | `-0.06849515952885635` | `-0.06849515952885635` | 0.554 | 0.446 | **NumPy** |
| `0.010994890481991924` | `0.010994447454712395` | `0.010994447454712394` | `0.010994447454712394` | 0.624 | 0.376 | **NumPy** |
| `-0.9523424617416062` | `-0.7408416965059941` | `-0.740841696505994` | `-0.740841696505994` | 0.522 | 0.478 | **NumPy** |
| `9.867706487420946` | `0.9999999946290756` | `0.9999999946290755` | `0.9999999946290756` | 0.483 | 0.517 | Alisti |
| `-0.24448640988098222` | `-0.23972885018661166` | `-0.23972885018661164` | `-0.23972885018661164` | 0.798 | 0.202 | **NumPy** |
| `1.6515017775078314e-06` | `1.65150177750633e-06` | `1.6515017775063298e-06` | `1.65150177750633e-06` | 0.479 | 0.521 | Alisti |
| `-0.06746911525683844` | `-0.06736692635093251` | `-0.0673669263509325` | `-0.0673669263509325` | 0.719 | 0.281 | **NumPy** |
| `2.675225876737386` | `0.9905528233812858` | `0.9905528233812859` | `0.9905528233812858` | 0.480 | 0.520 | Alisti |
| `-0.15136283375650408` | `-0.15021738661355605` | `-0.15021738661355608` | `-0.15021738661355605` | 0.368 | 0.632 | Alisti |
| `-0.034399240405638125` | `-0.0343856785289385` | `-0.03438567852893849` | `-0.03438567852893849` | 0.706 | 0.294 | **NumPy** |
| `-0.05298456002664732` | `-0.052935033333263326` | `-0.05293503333326333` | `-0.05293503333326333` | 0.693 | 0.307 | **NumPy** |
| `-0.42518554860726` | `-0.40128996557824154` | `-0.4012899655782416` | `-0.4012899655782416` | 0.715 | 0.285 | **NumPy** |
| `-0.5241718791673733` | `-0.4809134570284233` | `-0.48091345702842325` | `-0.4809134570284233` | 0.276 | 0.724 | Alisti |
| `-0.05998469784665762` | `-0.059912856317630804` | `-0.05991285631763081` | `-0.05991285631763081` | 0.984 | 0.016 | **NumPy** |
| `-0.14026361610740423` | `-0.13935095439708042` | `-0.13935095439708045` | `-0.13935095439708042` | 0.310 | 0.690 | Alisti |
| `0.2606240273453295` | `0.2548791138007132` | `0.25487911380071315` | `0.25487911380071315` | 0.620 | 0.380 | **NumPy** |
| `9.996971538756043` | `0.9999999958526485` | `0.9999999958526484` | `0.9999999958526485` | 0.347 | 0.653 | Alisti |
| `-0.2111496177091311` | `-0.20806661117550312` | `-0.2080666111755031` | `-0.2080666111755031` | 0.538 | 0.462 | **NumPy** |
| `0.6287233266249072` | `0.5571725004363578` | `0.5571725004363577` | `0.5571725004363578` | 0.418 | 0.582 | Alisti |
| `-0.026945086956695074` | `-0.026938567800196735` | `-0.02693856780019674` | `-0.026938567800196735` | 0.096 | 0.904 | Alisti |
| `-0.0379583487127565` | `-0.03794012862544195` | `-0.037940128625441945` | `-0.037940128625441945` | 0.795 | 0.205 | **NumPy** |
| `-0.029128576363387913` | `-0.029120340878892915` | `-0.02912034087889291` | `-0.02912034087889291` | 0.523 | 0.477 | **NumPy** |
| `9.601051128469408` | `0.9999999908449032` | `0.9999999908449031` | `0.9999999908449032` | 0.442 | 0.558 | Alisti |
| `-0.06691131560649281` | `-0.06681163735564158` | `-0.06681163735564159` | `-0.06681163735564159` | 0.780 | 0.220 | **NumPy** |
| `0.31117822183296084` | `0.3015085900075848` | `0.30150859000758484` | `0.30150859000758484` | 0.754 | 0.246 | **NumPy** |
| `0.0002941197938407079` | `0.00029411978535962154` | `0.0002941197853596215` | `0.0002941197853596215` | 0.778 | 0.222 | **NumPy** |
| `-2.2217928199097514` | `-0.9767656534210627` | `-0.9767656534210628` | `-0.9767656534210627` | 0.467 | 0.533 | Alisti |
| `0.28445621932922505` | `0.2770243763848946` | `0.27702437638489463` | `0.27702437638489463` | 0.699 | 0.301 | **NumPy** |
| `0.036411136471114144` | `0.036395054058470995` | `0.03639505405847099` | `0.03639505405847099` | 0.696 | 0.304 | **NumPy** |
| `-0.4975563334301114` | `-0.4601931723760424` | `-0.46019317237604235` | `-0.46019317237604235` | 0.573 | 0.427 | **NumPy** |
| `-0.15844680834561586` | `-0.15713403349901148` | `-0.15713403349901145` | `-0.15713403349901145` | 0.627 | 0.373 | **NumPy** |
| `-0.5401297667995095` | `-0.4930861890394489` | `-0.49308618903944884` | `-0.4930861890394489` | 0.237 | 0.763 | Alisti |
| `8.42120066517964` | `0.9999999030678123` | `0.9999999030678122` | `0.9999999030678123` | 0.279 | 0.721 | Alisti |
| `8.021085533213018e-06` | `8.021085533040999e-06` | `8.021085533040997e-06` | `8.021085533040997e-06` | 0.509 | 0.491 | **NumPy** |
| `1.569040200242988e-06` | `1.5690402002417005e-06` | `1.5690402002417003e-06` | `1.5690402002417003e-06` | 0.519 | 0.481 | **NumPy** |
| `-0.4666049552154308` | `-0.4354521054432005` | `-0.43545210544320045` | `-0.43545210544320045` | 0.648 | 0.352 | **NumPy** |
| `-0.040980980633528126` | `-0.040958054324815495` | `-0.0409580543248155` | `-0.0409580543248155` | 0.739 | 0.261 | **NumPy** |
| `7.394451268581083e-08` | `7.394451268581069e-08` | `7.39445126858107e-08` | `7.39445126858107e-08` | 0.817 | 0.183 | **NumPy** |
| `-0.19327053305173436` | `-0.1908995096183876` | `-0.19089950961838756` | `-0.1908995096183876` | 0.453 | 0.547 | Alisti |
| `0.691202964168042` | `0.5987542498741283` | `0.5987542498741282` | `0.5987542498741283` | 0.282 | 0.718 | Alisti |
| `1.647212362382561` | `0.928474099945102` | `0.9284740999451021` | `0.928474099945102` | 0.335 | 0.665 | Alisti |
| `0.0005343730372395513` | `0.0005343729863753409` | `0.000534372986375341` | `0.000534372986375341` | 0.818 | 0.182 | **NumPy** |
| `-0.12108307518172619` | `-0.12049478744940326` | `-0.12049478744940324` | `-0.12049478744940324` | 0.663 | 0.337 | **NumPy** |
| `0.009452253947549427` | `0.009451972453403307` | `0.00945197245340331` | `0.00945197245340331` | 0.699 | 0.301 | **NumPy** |
| `-0.7468287567608058` | `-0.6332532216278511` | `-0.633253221627851` | `-0.633253221627851` | 0.566 | 0.434 | **NumPy** |
| `-0.09611755540598842` | `-0.09582264844938075` | `-0.09582264844938074` | `-0.09582264844938074` | 0.632 | 0.368 | **NumPy** |
| `0.6930083832703531` | `0.5999111623369754` | `0.5999111623369753` | `0.5999111623369754` | 0.412 | 0.588 | Alisti |
| `-0.037071239203214645` | `-0.03705426648553934` | `-0.03705426648553935` | `-0.03705426648553935` | 0.542 | 0.458 | **NumPy** |
| `0.6949679320678115` | `0.6011640080570979` | `0.6011640080570978` | `0.6011640080570979` | 0.360 | 0.640 | Alisti |
| `-0.03281500725281511` | `-0.032803233653905486` | `-0.03280323365390549` | `-0.032803233653905486` | 0.482 | 0.518 | Alisti |
| `-0.24620661605149508` | `-0.2413495263054068` | `-0.24134952630540676` | `-0.2413495263054068` | 0.310 | 0.690 | Alisti |
| `0.007636055024535224` | `0.007635906610229892` | `0.007635906610229893` | `0.007635906610229892` | 0.088 | 0.912 | Alisti |
| `5.636790848802775` | `0.9999745920190107` | `0.9999745920190106` | `0.9999745920190107` | 0.326 | 0.674 | Alisti |
| `0.012032740243929736` | `0.012032159550090534` | `0.012032159550090536` | `0.012032159550090536` | 0.569 | 0.431 | **NumPy** |
| `0.00014861657003330066` | `0.00014861656893914166` | `0.00014861656893914164` | `0.00014861656893914164` | 0.662 | 0.338 | **NumPy** |
| `-0.5791879296302795` | `-0.5220749495163097` | `-0.5220749495163096` | `-0.5220749495163097` | 0.482 | 0.518 | Alisti |
| `18.244824131485075` | `0.9999999999999997` | `0.9999999999999998` | `0.9999999999999997` | 0.439 | 0.561 | Alisti |
| `-0.4656273517757654` | `-0.43465953659302886` | `-0.4346595365930288` | `-0.43465953659302886` | 0.431 | 0.569 | Alisti |
| `15.527082237647846` | `0.9999999999999348` | `0.9999999999999347` | `0.9999999999999348` | 0.445 | 0.555 | Alisti |
| `0.5653501953929663` | `0.5119362611428867` | `0.5119362611428866` | `0.5119362611428867` | 0.488 | 0.512 | Alisti |
| `-0.5371309360489249` | `-0.4908131216440344` | `-0.49081312164403434` | `-0.4908131216440344` | 0.328 | 0.672 | Alisti |
| `0.02124996380432172` | `0.02124676583058877` | `0.021246765830588765` | `0.021246765830588765` | 0.779 | 0.221 | **NumPy** |
| `-0.0702344051809587` | `-0.07011914682826446` | `-0.07011914682826448` | `-0.07011914682826446` | 0.463 | 0.537 | Alisti |
| `5.866978853009641` | `0.9999839663118902` | `0.9999839663118901` | `0.9999839663118902` | 0.282 | 0.718 | Alisti |
| `-0.38362263701856136` | `-0.36584938031557396` | `-0.3658493803155739` | `-0.3658493803155739` | 0.583 | 0.417 | **NumPy** |
| `6.593593550709283e-06` | `6.59359355061373e-06` | `6.593593550613729e-06` | `6.59359355061373e-06` | 0.314 | 0.686 | Alisti |
| `1.7215368920005858` | `0.9380478268472225` | `0.9380478268472227` | `0.9380478268472225` | 0.412 | 0.588 | Alisti |
| `7.847148840781301` | `0.9999996944494647` | `0.9999996944494648` | `0.9999996944494647` | 0.418 | 0.582 | Alisti |
| `14.862463006284088` | `0.9999999999997536` | `0.9999999999997535` | `0.9999999999997536` | 0.466 | 0.534 | Alisti |
| `-7.29579710168764` | `-0.9999990795907998` | `-0.9999990795907999` | `-0.9999990795907998` | 0.368 | 0.632 | Alisti |
| `-0.3781197536536256` | `-0.3610734678208387` | `-0.36107346782083866` | `-0.36107346782083866` | 0.844 | 0.156 | **NumPy** |
| `7.76384673778239e-07` | `7.763846737780831e-07` | `7.76384673778083e-07` | `7.763846737780831e-07` | 0.327 | 0.673 | Alisti |
| `5.2123177077212145e-08` | `5.212317707721209e-08` | `5.21231770772121e-08` | `5.21231770772121e-08` | 0.867 | 0.133 | **NumPy** |
| `-0.665635131765157` | `-0.5821013472859979` | `-0.5821013472859978` | `-0.5821013472859979` | 0.329 | 0.671 | Alisti |
| `2.9211588381623192e-08` | `2.9211588381623185e-08` | `2.9211588381623182e-08` | `2.9211588381623182e-08` | 0.511 | 0.489 | **NumPy** |
| `0.21877390583917813` | `0.2153491369830325` | `0.21534913698303249` | `0.21534913698303249` | 0.584 | 0.416 | **NumPy** |
| `-0.8250000076368451` | `-0.6777821049753953` | `-0.6777821049753951` | `-0.6777821049753953` | 0.429 | 0.571 | Alisti |
| `-0.6157826846465468` | `-0.5481848661359134` | `-0.5481848661359133` | `-0.5481848661359134` | 0.232 | 0.768 | Alisti |
| `-0.0620904992700933` | `-0.06201083106964075` | `-0.06201083106964074` | `-0.06201083106964074` | 0.981 | 0.019 | **NumPy** |
| `-0.5406820778734982` | `-0.4935041006631196` | `-0.49350410066311956` | `-0.49350410066311956` | 0.610 | 0.390 | **NumPy** |
| `0.23126285412345293` | `0.22722634608692463` | `0.2272263460869246` | `0.2272263460869246` | 0.653 | 0.347 | **NumPy** |
| `3.608994744019583` | `0.9985345242042142` | `0.9985345242042141` | `0.9985345242042142` | 0.298 | 0.702 | Alisti |
| `3.3620338903274387` | `0.9975996039128986` | `0.9975996039128985` | `0.9975996039128986` | 0.326 | 0.674 | Alisti |
| `0.00680481406182213` | `0.00680470903034103` | `0.006804709030341029` | `0.00680470903034103` | 0.331 | 0.669 | Alisti |
| `-0.06249243081392719` | `-0.0624112070481831` | `-0.06241120704818309` | `-0.06241120704818309` | 0.534 | 0.466 | **NumPy** |
| `-0.02785415308607747` | `-0.02784695173703123` | `-0.027846951737031226` | `-0.027846951737031226` | 0.660 | 0.340 | **NumPy** |
| `2.2551149558395326e-07` | `2.2551149558394945e-07` | `2.2551149558394942e-07` | `2.2551149558394945e-07` | 0.422 | 0.578 | Alisti |
| `1.02764211175189e-05` | `1.0276421117157155e-05` | `1.0276421117157153e-05` | `1.0276421117157155e-05` | 0.486 | 0.514 | Alisti |
| `0.0019772447336826554` | `0.001977242157009407` | `0.0019772421570094065` | `0.0019772421570094065` | 0.576 | 0.424 | **NumPy** |
| `-0.8456687121657841` | `-0.6887999264490773` | `-0.6887999264490774` | `-0.6887999264490774` | 0.618 | 0.382 | **NumPy** |
| `5.076524373609573` | `0.9999220887751992` | `0.9999220887751991` | `0.9999220887751992` | 0.455 | 0.545 | Alisti |
| `1.0311549133309497e-07` | `1.0311549133309461e-07` | `1.031154913330946e-07` | `1.031154913330946e-07` | 0.614 | 0.386 | **NumPy** |
| `-0.13548521349238368` | `-0.13466225569267926` | `-0.13466225569267928` | `-0.13466225569267926` | 0.295 | 0.705 | Alisti |
| `13.908460178412497` | `0.9999999999983393` | `0.9999999999983392` | `0.9999999999983393` | 0.387 | 0.613 | Alisti |
| `2.9068168816296743e-07` | `2.906816881629593e-07` | `2.9068168816295923e-07` | `2.9068168816295923e-07` | 0.651 | 0.349 | **NumPy** |
| `17.588891920866445` | `0.9999999999999989` | `0.999999999999999` | `0.9999999999999989` | 0.492 | 0.508 | Alisti |
| `9.7132391508203` | `0.9999999926849439` | `0.9999999926849438` | `0.9999999926849439` | 0.418 | 0.582 | Alisti |
| `0.00018642223221421644` | `0.00018642223005462376` | `0.00018642223005462373` | `0.00018642223005462373` | 0.712 | 0.288 | **NumPy** |
| `-0.05610137101924842` | `-0.05604258788091785` | `-0.05604258788091786` | `-0.05604258788091786` | 0.704 | 0.296 | **NumPy** |
| `5.814941589254886` | `0.999982207702057` | `0.9999822077020569` | `0.999982207702057` | 0.465 | 0.535 | Alisti |
| `16.773495066910982` | `0.9999999999999946` | `0.9999999999999947` | `0.9999999999999946` | 0.432 | 0.568 | Alisti |
| `0.011121833182322906` | `0.011121374632649948` | `0.011121374632649946` | `0.011121374632649946` | 0.549 | 0.451 | **NumPy** |
| `0.47542715910822153` | `0.44257391171532895` | `0.4425739117153289` | `0.44257391171532895` | 0.289 | 0.711 | Alisti |
| `8.183300995733589` | `0.9999998440070291` | `0.999999844007029` | `0.9999998440070291` | 0.434 | 0.566 | Alisti |
| `14.69130133278668` | `0.999999999999653` | `0.9999999999996529` | `0.999999999999653` | 0.486 | 0.514 | Alisti |
| `1.1506064355377379e-07` | `1.1506064355377328e-07` | `1.1506064355377327e-07` | `1.1506064355377328e-07` | 0.365 | 0.635 | Alisti |
| `-0.37264750665053725` | `-0.35630528604236894` | `-0.356305286042369` | `-0.35630528604236894` | 0.456 | 0.544 | Alisti |
| `6.68486179686658e-07` | `6.684861796865585e-07` | `6.684861796865584e-07` | `6.684861796865585e-07` | 0.472 | 0.528 | Alisti |
| `-0.0008901474066078663` | `-0.000890147171501494` | `-0.0008901471715014941` | `-0.000890147171501494` | 0.368 | 0.632 | Alisti |
| `0.015131229762857658` | `0.015130075082836323` | `0.015130075082836324` | `0.015130075082836323` | 0.408 | 0.592 | Alisti |
| `-0.02118685933439128` | `-0.021183689763110827` | `-0.02118368976311083` | `-0.021183689763110827` | 0.313 | 0.687 | Alisti |
| `-0.7122663478367031` | `-0.6120960335678584` | `-0.6120960335678582` | `-0.6120960335678584` | 0.366 | 0.634 | Alisti |
| `1.8727227041963488` | `0.9538403194789639` | `0.953840319478964` | `0.9538403194789639` | 0.282 | 0.718 | Alisti |
| `5.410644606105532e-07` | `5.410644606105005e-07` | `5.410644606105004e-07` | `5.410644606105004e-07` | 0.673 | 0.327 | **NumPy** |
| `-0.0754820853471756` | `-0.07533905710439022` | `-0.07533905710439023` | `-0.07533905710439023` | 0.518 | 0.482 | **NumPy** |
| `-0.5249924543313682` | `-0.481544002441287` | `-0.4815440024412869` | `-0.481544002441287` | 0.035 | 0.965 | Alisti |
| `-0.2388427062036723` | `-0.23440233972126634` | `-0.2344023397212663` | `-0.2344023397212663` | 0.577 | 0.423 | **NumPy** |
| `-0.2744534795259312` | `-0.2677639199908808` | `-0.26776391999088084` | `-0.26776391999088084` | 0.687 | 0.313 | **NumPy** |
| `7.449037013329763e-08` | `7.44903701332975e-08` | `7.449037013329749e-08` | `7.44903701332975e-08` | 0.410 | 0.590 | Alisti |
| `0.0001983127304893787` | `0.0001983127278896351` | `0.00019831272788963506` | `0.0001983127278896351` | 0.426 | 0.574 | Alisti |
| `0.8445117264054716` | `0.6881913824932221` | `0.6881913824932222` | `0.6881913824932222` | 0.613 | 0.387 | **NumPy** |
| `-0.524597882758826` | `-0.4812408683695615` | `-0.4812408683695614` | `-0.4812408683695615` | 0.133 | 0.867 | Alisti |
| `8.393306248122826` | `0.9999998975063885` | `0.9999998975063884` | `0.9999998975063885` | 0.310 | 0.690 | Alisti |
| `0.24253307795152068` | `0.23788691591005848` | `0.23788691591005845` | `0.23788691591005845` | 0.611 | 0.389 | **NumPy** |
| `-0.052002412786814764` | `-0.0519555875791956` | `-0.05195558757919559` | `-0.05195558757919559` | 0.803 | 0.197 | **NumPy** |
| `-0.7500817135714938` | `-0.635197699014312` | `-0.6351976990143119` | `-0.635197699014312` | 0.470 | 0.530 | Alisti |
| `5.485477673821151` | `0.9999656127726619` | `0.9999656127726618` | `0.9999656127726619` | 0.472 | 0.528 | Alisti |
| `-0.19956044534707518` | `-0.19695285268517068` | `-0.19695285268517065` | `-0.19695285268517068` | 0.293 | 0.707 | Alisti |
| `19.0615` | `0.9999999999999999` | `1.0` | `0.9999999999999999` | 0.500 | 0.500 | Alisti |

## `nthroot` and `numpy.cbrt`

NumPy has no `nthroot`, so the battery checks it against the exact value. Of its 2253 cases, 1774 have finite, nonzero inputs and a real result.
With a whole `n`, 1388 of 1388 are correctly rounded. With other `n`, 338 of 386 are, and the rest are within 1 ULP.

Its nearest match in NumPy is `numpy.cbrt`. The two differ in 114 of the 234 cases with
`n = 3`.

`numpy.cbrt` calls the C `cbrt` (`#define npy_cbrt cbrt` in `numpy/_core/include/numpy/npy_math.h`), which is
glibc's. glibc 2.41 lists the maximum error of its `cbrt` as 4 ULP on x86-64
([`sysdeps/x86_64/fpu/libm-test-ulps`](https://github.com/bminor/glibc/blob/glibc-2.41/sysdeps/x86_64/fpu/libm-test-ulps)).
Alisti works out `nthroot` itself: `pow` for a first value, then one Newton step with the power in double-double
(about 100 bits), so the result is the exact root rounded once. The comment on `nthroot` in `src/functions.js` has the
details. The clearest case is a perfect cube: the cube root of `-421875000` is exactly `-750`. NumPy gives
`-750.0000000000002`.

| x | Alisti `nthroot(x, 3)` | `numpy.cbrt(x)` | Exact, rounded | Alisti error (ULP) | NumPy error (ULP) | Correct |
|---|------------------------|-----------------|----------------|-------------------:|------------------:|---------|
| `-421875000.0` | `-750.0` | `-750.0000000000002` | `-750.0` | 0.000 | 2.000 | Alisti |
| `-27.0` | `-3.0` | `-3.0000000000000004` | `-3.0` | 0.000 | 1.000 | Alisti |
| `2.0` | `1.2599210498948732` | `1.2599210498948734` | `1.2599210498948732` | 0.117 | 1.117 | Alisti |
| `-2.269007733883336e+279` | `-1.3140503070602106e+93` | `-1.3140503070602108e+93` | `-1.3140503070602106e+93` | 0.117 | 1.117 | Alisti |
| `-1.0237898367443938e+103` | `-2.1713855229959313e+34` | `-2.171385522995932e+34` | `-2.1713855229959313e+34` | 0.455 | 0.545 | Alisti |
| `-4.341325682588042e-165` | `-1.6313261169996311e-55` | `-1.631326116999631e-55` | `-1.6313261169996311e-55` | 0.000 | 1.000 | Alisti |
| `1.1186707048560943e-295` | `4.818376755291381e-99` | `4.818376755291379e-99` | `4.818376755291381e-99` | 0.137 | 1.863 | Alisti |
| `-1.2702926122619002e-262` | `-5.026911708464872e-88` | `-5.0269117084648714e-88` | `-5.026911708464872e-88` | 0.000 | 1.000 | Alisti |
| `-92.24209445528686` | `-4.518313753086725` | `-4.5183137530867254` | `-4.518313753086725` | 0.047 | 0.953 | Alisti |
| `19.889268651604652` | `2.7093988241599463` | `2.7093988241599467` | `2.7093988241599463` | 0.478 | 0.522 | Alisti |
| `1.1825333591808877e-181` | `4.908375733482017e-61` | `4.908375733482016e-61` | `4.908375733482017e-61` | 0.436 | 0.564 | Alisti |
| `1.7420618945211345e-34` | `5.5849744895425015e-12` | `5.584974489542502e-12` | `5.5849744895425015e-12` | 0.372 | 0.628 | Alisti |
| `-4.350773992418702e-166` | `-7.577434214207081e-56` | `-7.577434214207082e-56` | `-7.577434214207081e-56` | 0.288 | 0.712 | Alisti |
| `-9.88303014131531e-168` | `-2.146001592746222e-56` | `-2.1460015927462215e-56` | `-2.146001592746222e-56` | 0.298 | 0.702 | Alisti |
| `4.76837158203125e-07` | `0.0078125` | `0.007812499999999999` | `0.0078125` | 0.000 | 1.000 | Alisti |
| `-1.5402750918946817e+144` | `-1.1548691072834503e+48` | `-1.1548691072834505e+48` | `-1.1548691072834503e+48` | 0.110 | 0.890 | Alisti |
| `-1.768967052866658e-150` | `-1.2094091445946843e-50` | `-1.209409144594684e-50` | `-1.2094091445946843e-50` | 0.173 | 1.173 | Alisti |
| `-92.37944190390408` | `-4.52055521385932` | `-4.520555213859321` | `-4.52055521385932` | 0.147 | 0.853 | Alisti |
| `1.495020541582441e+197` | `5.307406923435347e+65` | `5.307406923435348e+65` | `5.307406923435347e+65` | 0.117 | 1.117 | Alisti |
| `77.80861449427903` | `4.269161268611758` | `4.269161268611759` | `4.269161268611758` | 0.046 | 1.046 | Alisti |
| `-1.0165888537516272e+236` | `-4.667114415728925e+78` | `-4.6671144157289245e+78` | `-4.667114415728925e+78` | 0.422 | 0.578 | Alisti |
| `1.1844773043065711e+226` | `2.279513916271879e+75` | `2.2795139162718796e+75` | `2.279513916271879e+75` | 0.117 | 1.117 | Alisti |
| `5.491636414080858` | `1.7642789752167043` | `1.7642789752167047` | `1.7642789752167043` | 0.469 | 1.531 | Alisti |
| `-3375.0` | `-15.0` | `-14.999999999999998` | `-15.0` | 0.000 | 1.000 | Alisti |
| `8.82504362096318e+217` | `4.452175617718514e+72` | `4.452175617718515e+72` | `4.452175617718514e+72` | 0.117 | 1.117 | Alisti |
| `7.010344733824203e+188` | `8.88341173629113e+62` | `8.883411736291127e+62` | `8.88341173629113e+62` | 0.419 | 1.419 | Alisti |
| `6.689206617358318e+165` | `1.8841907623472023e+55` | `1.8841907623472025e+55` | `1.8841907623472023e+55` | 0.221 | 1.221 | Alisti |
| `-2.6511271259270174e+49` | `-2.9817886076242864e+16` | `-2.9817886076242856e+16` | `-2.9817886076242864e+16` | 0.054 | 2.054 | Alisti |
| `5.094442930299578e+77` | `7.98666681682125e+25` | `7.986666816821248e+25` | `7.98666681682125e+25` | 0.211 | 0.789 | Alisti |
| `27000.0` | `30.0` | `29.999999999999996` | `30.0` | 0.000 | 1.000 | Alisti |
| `-1.0544023493129232e-250` | `-4.724278100381995e-84` | `-4.724278100381994e-84` | `-4.724278100381995e-84` | 0.469 | 1.469 | Alisti |
| `-9.444026605549591e+108` | `-2.113744062285971e+36` | `-2.1137440622859708e+36` | `-2.113744062285971e+36` | 0.396 | 1.396 | Alisti |
| `-4.417117661945961e+71` | `-7.615755439469418e+23` | `-7.61575543946942e+23` | `-7.615755439469418e+23` | 0.117 | 1.117 | Alisti |
| `2.1106356288215886e-227` | `2.7635739376302223e-76` | `2.763573937630222e-76` | `2.7635739376302223e-76` | 0.000 | 1.000 | Alisti |
| `-1.2355296488888077e+67` | `-2.3118042467807967e+22` | `-2.311804246780797e+22` | `-2.3118042467807967e+22` | 0.247 | 0.753 | Alisti |
| `-4.274128172251662e-135` | `-1.6228654478835823e-45` | `-1.622865447883582e-45` | `-1.6228654478835823e-45` | 0.196 | 0.804 | Alisti |
| `7.983983432009019e-77` | `4.3059919047640246e-26` | `4.305991904764025e-26` | `4.3059919047640246e-26` | 0.197 | 0.803 | Alisti |
| `5.1911647051995854e+190` | `3.7303959945377106e+63` | `3.73039599453771e+63` | `3.7303959945377106e+63` | 0.460 | 0.540 | Alisti |
| `1.1238780868368906e+107` | `4.825841655586031e+35` | `4.825841655586032e+35` | `4.825841655586031e+35` | 0.231 | 1.231 | Alisti |
| `9.085484053695086e+133` | `4.495548528635321e+44` | `4.4955485286353216e+44` | `4.495548528635321e+44` | 0.117 | 1.117 | Alisti |
| `8796093022208.0` | `20642.546481477602` | `20642.546481477606` | `20642.546481477602` | 0.117 | 1.117 | Alisti |
| `5.5329046628180653e-222` | `1.7686873200833423e-74` | `1.768687320083342e-74` | `1.7686873200833423e-74` | 0.000 | 1.000 | Alisti |
| `-3.541058984203562e-220` | `-7.074749280333369e-74` | `-7.074749280333368e-74` | `-7.074749280333369e-74` | 0.000 | 1.000 | Alisti |
| `27000.0` | `30.0` | `29.999999999999996` | `30.0` | 0.000 | 1.000 | Alisti |
| `1.6288557360701254e-171` | `1.1765964684576484e-57` | `1.1765964684576486e-57` | `1.1765964684576484e-57` | 0.264 | 1.264 | Alisti |
| `1.387923705373331e-08` | `0.0024031923406089345` | `0.0024031923406089336` | `0.0024031923406089345` | 0.170 | 1.830 | Alisti |
| `2.8823037615171174e+17` | `660561.4874072833` | `660561.4874072834` | `660561.4874072833` | 0.117 | 1.117 | Alisti |
| `-6.030025729551097e+198` | `-1.8201466823725113e+66` | `-1.820146682372511e+66` | `-1.8201466823725113e+66` | 0.390 | 0.610 | Alisti |
| `1.9057677823135485e+127` | `2.6710990543826032e+42` | `2.6710990543826035e+42` | `2.6710990543826032e+42` | 0.290 | 0.710 | Alisti |
| `1.1120891496587223e-103` | `4.808908729689459e-35` | `4.808908729689458e-35` | `4.808908729689459e-35` | 0.449 | 0.551 | Alisti |
| `3.091917813772235e-131` | `3.138648252389035e-44` | `3.1386482523890345e-44` | `3.138648252389035e-44` | 0.103 | 0.897 | Alisti |
| `-3.0896388674722852e+215` | `-6.760350917406638e+71` | `-6.7603509174066385e+71` | `-6.760350917406638e+71` | 0.469 | 0.531 | Alisti |
| `-5.408656169661461e+35` | `-814760172306.1143` | `-814760172306.1144` | `-814760172306.1143` | 0.021 | 1.021 | Alisti |
| `6.460537915910184e+145` | `4.012572507426574e+48` | `4.012572507426575e+48` | `4.012572507426574e+48` | 0.311 | 1.311 | Alisti |
| `-6.864162183863024e+149` | `-8.821230669960407e+49` | `-8.821230669960406e+49` | `-8.821230669960407e+49` | 0.275 | 0.725 | Alisti |
| `2.8427843505968373e-205` | `6.575285862724883e-69` | `6.575285862724882e-69` | `6.575285862724883e-69` | 0.206 | 1.206 | Alisti |
| `1.3845099520666249e-86` | `2.4012204163803427e-29` | `2.401220416380343e-29` | `2.4012204163803427e-29` | 0.168 | 0.832 | Alisti |
| `1.664325911680294e-179` | `2.553168385963042e-60` | `2.5531683859630413e-60` | `2.553168385963042e-60` | 0.112 | 0.888 | Alisti |
| `-4.789048565205903e+52` | `-3.631475181326589e+17` | `-3.6314751813265894e+17` | `-3.631475181326589e+17` | 0.117 | 1.117 | Alisti |
| `2.7865505093453927e+278` | `6.531641000202219e+92` | `6.53164100020222e+92` | `6.531641000202219e+92` | 0.488 | 0.512 | Alisti |
| `9.579872018392808e-113` | `4.575654621749682e-38` | `4.5756546217496826e-38` | `4.575654621749682e-38` | 0.188 | 1.188 | Alisti |
| `9.817448346551388e-60` | `2.1412442429879168e-20` | `2.1412442429879165e-20` | `2.1412442429879168e-20` | 0.258 | 0.742 | Alisti |
| `-1.444653753089212e+142` | `-2.4354988194427767e+47` | `-2.435498819442777e+47` | `-2.4354988194427767e+47` | 0.104 | 1.104 | Alisti |
| `4.7323097925132396e+303` | `1.6788982989151325e+101` | `1.678898298915133e+101` | `1.6788982989151325e+101` | 0.443 | 1.557 | Alisti |
| `1.0621807366517969e+36` | `1020311559524.9843` | `1020311559524.9844` | `1020311559524.9843` | 0.278 | 0.722 | Alisti |
| `2.857606244816637e-16` | `6.586693610726831e-06` | `6.586693610726832e-06` | `6.586693610726831e-06` | 0.290 | 1.290 | Alisti |
| `-50653.0` | `-37.0` | `-36.99999999999999` | `-37.0` | 0.000 | 1.000 | Alisti |
| `9.863280413719441e-195` | `2.144571153916365e-65` | `2.1445711539163647e-65` | `2.144571153916365e-65` | 0.111 | 0.889 | Alisti |
| `5.426657103235053e-166` | `8.156630584998156e-56` | `8.156630584998155e-56` | `8.156630584998156e-56` | 0.000 | 1.000 | Alisti |
| `6.1069418670383436e+119` | `8.484141997914075e+39` | `8.484141997914077e+39` | `8.484141997914075e+39` | 0.280 | 0.720 | Alisti |
| `-0.3277513198554516` | `-0.6894691147504299` | `-0.6894691147504298` | `-0.6894691147504299` | 0.265 | 0.735 | Alisti |
| `7.053453494363934e+79` | `4.1317490484821405e+26` | `4.13174904848214e+26` | `4.1317490484821405e+26` | 0.378 | 0.622 | Alisti |
| `-45.92505758628249` | `-3.581100999914462` | `-3.5811009999144625` | `-3.581100999914462` | 0.389 | 0.611 | Alisti |
| `-1.8367099231598242e-40` | `-5.684341886080802e-14` | `-5.684341886080801e-14` | `-5.684341886080802e-14` | 0.000 | 1.000 | Alisti |
| `9.72390764273773e-76` | `9.907109012461889e-26` | `9.90710901246189e-26` | `9.907109012461889e-26` | 0.291 | 1.291 | Alisti |
| `-4.249103942534137e+183` | `-1.619692054271041e+61` | `-1.6196920542710413e+61` | `-1.619692054271041e+61` | 0.117 | 1.117 | Alisti |
| `-1.405910560794749e+160` | `-2.413529238508703e+53` | `-2.4135292385087032e+53` | `-2.413529238508703e+53` | 0.117 | 1.117 | Alisti |
| `1.2386987511251372e+210` | `1.0739611384080976e+70` | `1.0739611384080977e+70` | `1.0739611384080976e+70` | 0.011 | 0.989 | Alisti |
| `1.5311334221690579e-218` | `2.4831579514409402e-73` | `2.48315795144094e-73` | `2.4831579514409402e-73` | 0.364 | 0.636 | Alisti |
| `60.52533988840878` | `3.926260212014027` | `3.9262602120140264` | `3.926260212014027` | 0.249 | 0.751 | Alisti |
| `0.09945724159479141` | `0.46331760570111463` | `0.4633176057011147` | `0.46331760570111463` | 0.388 | 1.388 | Alisti |
| `-2.615987810513348e+297` | `-1.3778816147759674e+99` | `-1.3778816147759676e+99` | `-1.3778816147759674e+99` | 0.117 | 1.117 | Alisti |
| `1.557374211108995e-207` | `1.1591269220898192e-69` | `1.159126922089819e-69` | `1.1591269220898192e-69` | 0.000 | 1.000 | Alisti |
| `-93.40464607812464` | `-4.537216398629686` | `-4.537216398629685` | `-4.537216398629686` | 0.420 | 0.580 | Alisti |
| `4.635154513605553e-175` | `7.739057474810202e-59` | `7.739057474810201e-59` | `7.739057474810202e-59` | 0.274 | 0.726 | Alisti |
| `-2.086571919410362e+65` | `-5.9312257318251e+21` | `-5.931225731825101e+21` | `-5.9312257318251e+21` | 0.341 | 0.659 | Alisti |
| `1.0806454419566534e-224` | `2.210859150104178e-75` | `2.2108591501041776e-75` | `2.210859150104178e-75` | 0.000 | 1.000 | Alisti |
| `-32.29205315001309` | `-3.1844313163433537` | `-3.184431316343354` | `-3.1844313163433537` | 0.434 | 0.566 | Alisti |
| `3.704735160200166e-142` | `7.182115566592762e-48` | `7.182115566592761e-48` | `7.182115566592762e-48` | 0.314 | 0.686 | Alisti |
| `4.0080841270365866e-185` | `3.4222542867763016e-62` | `3.422254286776301e-62` | `3.4222542867763016e-62` | 0.434 | 1.434 | Alisti |
| `-2.61919654979596e+23` | `-63981737.5447893` | `-63981737.544789314` | `-63981737.5447893` | 0.378 | 1.622 | Alisti |
| `-3.308722450212111e-24` | `-1.4901161193847656e-08` | `-1.4901161193847655e-08` | `-1.4901161193847656e-08` | 0.000 | 1.000 | Alisti |
| `-71.74413497559726` | `-4.155233827647493` | `-4.155233827647492` | `-4.155233827647493` | 0.214 | 0.786 | Alisti |
| `-2.48000579023369e-269` | `-2.91620174120494e-90` | `-2.9162017412049397e-90` | `-2.91620174120494e-90` | 0.077 | 1.077 | Alisti |
| `-3.648161380614912e+215` | `-7.145369313596002e+71` | `-7.145369313596001e+71` | `-7.145369313596002e+71` | 0.220 | 0.780 | Alisti |
| `-1.009355808404076e-142` | `-4.6560191961114317e-48` | `-4.656019196111431e-48` | `-4.6560191961114317e-48` | 0.212 | 0.788 | Alisti |
| `1.3512050794799188e+94` | `2.381809865181441e+31` | `2.3818098651814417e+31` | `2.381809865181441e+31` | 0.491 | 0.509 | Alisti |
| `-8.739880105241636e+206` | `-9.560967127157892e+68` | `-9.560967127157894e+68` | `-9.560967127157892e+68` | 0.469 | 0.531 | Alisti |
| `-0.010243700922324003` | `-0.21717956724099363` | `-0.2171795672409936` | `-0.21717956724099363` | 0.071 | 1.071 | Alisti |
| `-3.2720602005633497e-229` | `-6.89086531933813e-77` | `-6.8908653193381295e-77` | `-6.89086531933813e-77` | 0.230 | 0.770 | Alisti |
| `-1.2433080910244666e+86` | `-4.991061484810678e+28` | `-4.991061484810679e+28` | `-4.991061484810678e+28` | 0.117 | 1.117 | Alisti |
| `8.241322716329165e-179` | `4.351767057018064e-60` | `4.3517670570180643e-60` | `4.351767057018064e-60` | 0.171 | 0.829 | Alisti |
| `26.204891270026565` | `2.9702576335222` | `2.9702576335222006` | `2.9702576335222` | 0.380 | 0.620 | Alisti |
| `-2.3292325202868138e-260` | `-2.8558646120956623e-87` | `-2.855864612095662e-87` | `-2.8558646120956623e-87` | 0.442 | 0.558 | Alisti |
| `-216.0` | `-6.0` | `-6.000000000000001` | `-6.0` | 0.000 | 1.000 | Alisti |
| `4.1122400623406966e-125` | `3.451645245487222e-42` | `3.4516452454872215e-42` | `3.451645245487222e-42` | 0.248 | 0.752 | Alisti |
| `-3.5975982150792114e-208` | `-7.112204239861506e-70` | `-7.112204239861505e-70` | `-7.112204239861506e-70` | 0.253 | 1.253 | Alisti |
| `-30.12355170212686` | `-3.111492262015879` | `-3.1114922620158794` | `-3.111492262015879` | 0.336 | 0.664 | Alisti |
| `-19.799057114869356` | `-2.705296285146353` | `-2.7052962851463533` | `-2.705296285146353` | 0.274 | 0.726 | Alisti |
| `1.2744735289059618e-57` | `1.0842021724855044e-19` | `1.0842021724855043e-19` | `1.0842021724855044e-19` | 0.000 | 1.000 | Alisti |
| `-18.41458473354578` | `-2.6407095933429274` | `-2.640709593342928` | `-2.6407095933429274` | 0.122 | 0.878 | Alisti |
| `-2.0287958238783524e-192` | `-1.26593900376351e-64` | `-1.2659390037635102e-64` | `-1.26593900376351e-64` | 0.424 | 0.576 | Alisti |
| `-16.420761914923787` | `-2.5417398703568437` | `-2.541739870356844` | `-2.5417398703568437` | 0.020 | 1.020 | Alisti |
| `48.61598312854767` | `3.6497212054160264` | `3.649721205416027` | `3.6497212054160264` | 0.185 | 0.815 | Alisti |

## `numpy.power` with one exponent

Alisti's `^` is the C `pow` (C11 Annex F), which is also what `x ** y` gives on NumPy doubles. The battery
matches `x ** y` in every case. `numpy.power(x, y)` with a single exponent takes `x ^ 0.5` as `sqrt(x)`
(`DOUBLE_power`, stride-zero branch, in
[`loops_umath_fp.dispatch.c.src`](https://github.com/numpy/numpy/blob/v2.5.5/numpy/_core/src/umath/loops_umath_fp.dispatch.c.src)).
`sqrt` and `pow` disagree at two inputs. C11 F.10.4.4 says `pow(±0, y)` is `+0` and `pow(-inf, y)` is `+inf`
for `y > 0` that is not an odd integer. NumPy's own `x ** y`, and `numpy.power` with an array of exponents,
follow C. So Alisti follows C.

| x ^ y | Alisti | `numpy.power(x, y)` | C `pow` (`x ** y`) |
|-------|--------|---------------------|--------------------|
| `-0.0 ^ 0.5` | `0.0` | `-0.0` | `0.0` |
| `-inf ^ 0.5` | `inf` | `nan` | `inf` |
| `-0.0 ^ 0.5` | `0.0` | `-0.0` | `0.0` |
| `-inf ^ 0.5` | `inf` | `nan` | `inf` |

`-0.0` prints as `-0.0` and `0.0` as `0.0`: the sign of zero is the difference.

## Matrix product `A * B` and `numpy.matmul`

`numpy.matmul` hands the product to BLAS (OpenBLAS in the NumPy wheels). BLAS picks the order of the sums, the
block sizes and the use of FMA for the machine it runs on, so its last bit changes from one CPU to another and is
not a reference anyone can repeat. Alisti uses Dot2 (Ogita, Rump and Oishi, "Accurate sum and dot product",
SIAM J. Sci. Comput. 26(6), 2005): every product and every sum keeps its rounding error, and the errors are added
at the end. That is as accurate as working in twice the precision and rounding once. `test_matrix.py` checks Dot2
step by step and against the exact dot product (fractions), and it is within 1 ULP of it wherever the sum does not
cancel almost completely. The table below lists every value where NumPy, on the machine that made this file, gives
another double, and the exact value rounded once.

Rows marked special have a product past the largest double, or an infinity or NaN in A or B. There is no exact
value. Alisti adds the rounded products in order, as a plain C loop does, so `inf + -inf` gives `nan`. BLAS with
FMA computes `x * y + s` with a single rounding, so a product that overflows on its own can still give `-inf`
there. Neither answer is more right than the other.

The matrix battery has 2507 values of `A * B`. Alisti and `numpy.matmul` differ in 299.
Of the 1910 with finite products, Alisti gives the exact value rounded once in 1851 and
NumPy in 1761.

| Row of A | Column of B | Alisti | `numpy.matmul` | Exact, rounded | Correct |
|----------|-------------|--------|----------------|----------------|---------|
| `[-1e+300 1e+154 1e+154]` | `[1e+308 1e+200 1e+308]` | `nan` | `-inf` | `` | special |
| `[-1e+300 1e+154 1e+154]` | `[1e+308 1e+200 1e+308]` | `nan` | `-inf` | `` | special |
| `[1.9e-10 9.767625440143523e+41 9.0 -8.0]` | `[3.0 685.0 -1.0 2.063112577203567e+31]` | `6.690823426496663e+44` | `6.690823426496664e+44` | `6.690823426496663e+44` | Alisti |
| `[-1e+300 1e+308 1e+154 1e+200 1e+308]` | `[1e+308 1e+200 1e+200 1e+200 1e+308]` | `nan` | `-inf` | `` | special |
| `[-1e+300 1e+308 1e+154 1e+200 1e+308]` | `[1e+200 1e+200 1e+200 1e+154 1e+308]` | `nan` | `-inf` | `` | special |
| `[-1e+300 1e+308 1e+154 1e+200 1e+308]` | `[1e+200 -1e+300 1e+200 1e+154 -1e+300]` | `nan` | `-inf` | `` | special |
| `[-1e+300 2.0 2.0 1e+200 1e+308]` | `[1e+308 1e+200 1e+200 1e+200 1e+308]` | `nan` | `-inf` | `` | special |
| `[-1e+300 2.0 2.0 1e+200 1e+308]` | `[1e+200 1e+200 1e+200 1e+154 1e+308]` | `nan` | `-inf` | `` | special |
| `[-1e+300 2.0 2.0 1e+200 1e+308]` | `[1e+200 -1e+300 1e+200 1e+154 -1e+300]` | `nan` | `-inf` | `` | special |
| `[-1e+300 2.0 2.0 1e+154 -1e+300 1e+200 1e+154 1e+308]` | `[1e+308 1e+154 2.0 1e+200 1e+308 -1e+300 1e+308 1e+200]` | `nan` | `-inf` | `` | special |
| `[-1e+300 2.0 2.0 1e+154 -1e+300 1e+200 1e+154 1e+308]` | `[1e+308 -1e+300 2.0 1e+154 1e+308 1e+154 1e+200 -1e+300]` | `nan` | `-inf` | `` | special |
| `[-1e+300 2.0 2.0 1e+154 -1e+300 1e+200 1e+154 1e+308]` | `[1e+154 1e+200 2.0 1e+200 -1e+300 1e+200 -1e+300 2.0]` | `nan` | `-inf` | `` | special |
| `[1e+308 1e+308 2.0 1e+154 1e+200 1e+200 2.0 -1e+300]` | `[1e+308 1e+154 2.0 1e+200 1e+308 -1e+300 1e+308 1e+200]` | `nan` | `inf` | `` | special |
| `[1e+308 1e+308 2.0 1e+154 1e+200 1e+200 2.0 -1e+300]` | `[-1e+300 2.0 1e+308 1e+200 -1e+300 1e+200 2.0 2.0]` | `nan` | `-inf` | `` | special |
| `[1e+308 1e+308 2.0 1e+154 1e+200 1e+200 2.0 -1e+300]` | `[1e+308 -1e+300 2.0 1e+154 1e+308 1e+154 1e+200 -1e+300]` | `nan` | `inf` | `` | special |
| `[1e+308 1e+308 2.0 1e+154 1e+200 1e+200 2.0 -1e+300]` | `[1e+154 1e+200 2.0 1e+200 -1e+300 1e+200 -1e+300 2.0]` | `nan` | `inf` | `` | special |
| `[1e+308 2.0 1e+154 1e+308 1e+200 1e+154 1e+154 -1e+300]` | `[1e+308 1e+154 2.0 1e+200 1e+308 -1e+300 1e+308 1e+200]` | `nan` | `inf` | `` | special |
| `[1e+308 2.0 1e+154 1e+308 1e+200 1e+154 1e+154 -1e+300]` | `[-1e+300 2.0 1e+308 1e+200 -1e+300 1e+200 2.0 2.0]` | `nan` | `-inf` | `` | special |
| `[1e+308 2.0 1e+154 1e+308 1e+200 1e+154 1e+154 -1e+300]` | `[1e+154 1e+200 2.0 1e+200 -1e+300 1e+200 -1e+300 2.0]` | `nan` | `inf` | `` | special |
| `[-1e+300 1e+154 1e+154 1e+154 1e+308 1e+154 2.0 1e+200]` | `[1e+308 1e+154 2.0 1e+200 1e+308 -1e+300 1e+308 1e+200]` | `nan` | `-inf` | `` | special |
| `[-1e+300 1e+154 1e+154 1e+154 1e+308 1e+154 2.0 1e+200]` | `[-1e+300 2.0 1e+308 1e+200 -1e+300 1e+200 2.0 2.0]` | `nan` | `inf` | `` | special |
| `[-1e+300 1e+154 1e+154 1e+154 1e+308 1e+154 2.0 1e+200]` | `[1e+308 -1e+300 2.0 1e+154 1e+308 1e+154 1e+200 -1e+300]` | `nan` | `-inf` | `` | special |
| `[-1e+300 1e+154 1e+154 1e+154 1e+308 1e+154 2.0 1e+200]` | `[1e+154 1e+200 2.0 1e+200 -1e+300 1e+200 -1e+300 2.0]` | `nan` | `-inf` | `` | special |
| `[-1.1976788131943496e+19 9.212769277063201e+290 6.0 -9.333172875812894e-190 57.969 3.696820385367453e+244 0.94882816 -3.835884268391754e-94]` | `[-1.7976931348623157e+308 2.0 0.5 -1.5166960428060881e+75 -2.1877589337142028e+51 -1.303513996767139e+204 0.9514 2.2250738585072014e-308]` | `nan` | `inf` | `` | special |
| `[-1e+300 2.0 1e+200]` | `[1e+200 1e+308 2.0]` | `nan` | `-inf` | `` | special |
| `[-1e+300 2.0 1e+200]` | `[1e+154 1e+154 1e+200]` | `nan` | `-inf` | `` | special |
| `[-1e+300 1e+308 1e+308]` | `[1e+200 1e+308 2.0]` | `nan` | `-inf` | `` | special |
| `[-1e+300 1e+308 1e+308]` | `[1e+154 1e+154 1e+200]` | `nan` | `-inf` | `` | special |
| `[-1e+300 -1e+300 2.0]` | `[-1e+300 1e+308 2.0]` | `nan` | `inf` | `` | special |
| `[-1e+300 1e+308 1e+154]` | `[1e+200 1e+308 2.0]` | `nan` | `-inf` | `` | special |
| `[-1e+300 1e+308 1e+154]` | `[1e+154 1e+154 1e+200]` | `nan` | `-inf` | `` | special |
| `[5000000000000.0 46.478834 8e+21 133.0]` | `[2.9190815813863844e+25 1.95e-41 0.4881 0.004]` | `1.4595407906931923e+38` | `1.4595407906931921e+38` | `1.4595407906931923e+38` | Alisti |
| `[1e+308 -1e+300 1e+200]` | `[1e+308 1e+154 2.0]` | `nan` | `inf` | `` | special |
| `[1e+308 -1e+300 1e+200]` | `[1e+200 1e+308 2.0]` | `nan` | `inf` | `` | special |
| `[1e+308 -1e+300 1e+200]` | `[2.0 1e+154 -1e+300]` | `nan` | `inf` | `` | special |
| `[1e+200 -1e+300 -1e+300]` | `[1e+308 1e+154 2.0]` | `nan` | `inf` | `` | special |
| `[1e+200 -1e+300 -1e+300]` | `[1e+200 1e+308 2.0]` | `nan` | `inf` | `` | special |
| `[1e+200 -1e+300 -1e+300]` | `[1e+154 2.0 1e+308]` | `nan` | `inf` | `` | special |
| `[1e+200 -1e+300 -1e+300]` | `[2.0 1e+154 -1e+300]` | `nan` | `-inf` | `` | special |
| `[1e+16 -1.0]` | `[1e+16 -1e+16]` | `1e+32` | `1.0000000000000002e+32` | `1e+32` | Alisti |
| `[3.0 1e-160 3.0 5e-324 1e-160 5e-324]` | `[-2.2e-308 -2.2e-308 1e-310 1e-310 1e-310 3.0]` | `-6.569999999999999e-308` | `-6.569999999999998e-308` | `-6.569999999999999e-308` | Alisti |
| `[0.1 1e+16 1e-16 0.1 1e-16 -1e+16 1e-16 0.1]` | `[1e+16 1.0 0.1 -1e+16 1e+16 0.1 -1.0 1.0]` | `9000000000000001.0` | `9000000000000000.0` | `9000000000000001.0` | Alisti |
| `[0.1 1e+16 1e-16 0.1 1e-16 -1e+16 1e-16 0.1]` | `[-1.0 1.0 -1e+16 1.0 1.0 1.0 1e-16 1e+16]` | `999999999999999.0` | `1000000000000000.0` | `999999999999999.0` | Alisti |
| `[1e+16 1e+16 1e-16 1e-16 0.1 -1e+16 3.0 -1e+16]` | `[-1e+16 3.0 0.1 0.1 1.0 0.1 -1.0 -1e+16]` | `2.8999999999999996e+16` | `3.0662634814570496e+16` | `2.8999999999999996e+16` | Alisti |
| `[1e+16 1e+16 1e-16 1e-16 0.1 -1e+16 3.0 -1e+16]` | `[3.0 1.0 3.0 1e+16 1e+16 1e+16 1e+16 1e+16]` | `-1.9999999999999994e+32` | `-1.999999999999999e+32` | `-1.9999999999999994e+32` | Alisti |
| `[0.1 1e-16 1e-16 3.0 1e-16 3.0 1e+16 1e+16]` | `[-1e+16 3.0 0.1 0.1 1.0 0.1 -1.0 -1e+16]` | `-1e+32` | `-1.0000000000000002e+32` | `-1e+32` | Alisti |
| `[0.1 1e-16 1e-16 3.0 1e-16 3.0 1e+16 1e+16]` | `[3.0 1.0 3.0 1e+16 1e+16 1e+16 1e+16 1e+16]` | `2.0000000000000005e+32` | `2.000000000000001e+32` | `2.0000000000000005e+32` | Alisti |
| `[-1e+16 1.0 0.1 3.0 0.1]` | `[-1e+16 1.0 0.1 1e+16 1e-16]` | `1.0000000000000002e+32` | `1.0000000000000004e+32` | `1.0000000000000002e+32` | Alisti |
| `[-1e+16 1.0 0.1 3.0 0.1]` | `[1.0 1e-16 -1e+16 3.0 1.0]` | `-1.099999999999999e+16` | `-1.0999999999999992e+16` | `-1.099999999999999e+16` | Alisti |
| `[-1e+300 2.0]` | `[1e+154 1e+308]` | `nan` | `-inf` | `` | special |
| `[-1e+16 -1e+16 -1.0 0.1 1e+16 -1.0 3.0 -1e+16]` | `[1.0 1e+16 -1.0 -1e+16 -1e+16 -1.0 1e+16 -1e+16]` | `-9.999999999999999e+31` | `-9.999999999999997e+31` | `-9.999999999999999e+31` | Alisti |
| `[3.0 -1.0 1e+16 0.1 1e-16 1e-16 3.0 1e-16]` | `[1.0 1e+16 -1.0 -1e+16 -1e+16 -1.0 1e+16 -1e+16]` | `9000000000000001.0` | `9000000000000003.0` | `9000000000000001.0` | Alisti |
| `[-1.0 1.0 3.0]` | `[3.0 1e+16 3.0]` | `1.0000000000000006e+16` | `1.0000000000000004e+16` | `1.0000000000000006e+16` | Alisti |
| `[-1.0 1e+16 1e+16 -1e+16 -1.0]` | `[3.0 -1e+16 -1.0 -1e+16 1e-16]` | `-1.0000000000000004e+16` | `-2.3380560713875456e+16` | `-1.0000000000000004e+16` | Alisti |
| `[-1.0 1e+16 1e+16 -1e+16 -1.0]` | `[1e-16 -1e+16 -1e+16 -1.0 1.0]` | `-1.9999999999999997e+32` | `-2e+32` | `-1.9999999999999997e+32` | Alisti |
| `[1.0 -1.0 3.0 0.1 3.0]` | `[1.0 1e-16 3.0 3.0 -1.0]` | `7.3` | `7.300000000000001` | `7.3` | Alisti |
| `[1.0 -1.0 3.0 0.1 3.0]` | `[3.0 1.0 1e+16 1e-16 -1e+16]` | `2.0` | `0.0` | `2.0` | Alisti |
| `[0.1 1e-16 3.0 -1.0 3.0]` | `[1.0 1e-16 3.0 3.0 -1.0]` | `3.1` | `3.0999999999999996` | `3.1` | Alisti |
| `[0.1 1e-16 3.0 -1.0 3.0]` | `[3.0 1.0 1e+16 1e-16 -1e+16]` | `0.3` | `0.0` | `0.30000000000000004` | **neither** |
| `[1e+154 1e+308 1e+200 -1e+300 2.0 1e+154 1e+200]` | `[1e+200 1e+308 1e+154 1e+154 -1e+300 2.0 -1e+300]` | `nan` | `inf` | `` | special |
| `[1e+154 1e+308 1e+200 -1e+300 2.0 1e+154 1e+200]` | `[1e+308 1e+200 1e+154 1e+200 1e+200 1e+308 -1e+300]` | `nan` | `inf` | `` | special |
| `[1e+308 -1e+300 1e+308 2.0 1e+308 1e+154 1e+308]` | `[1e+200 1e+308 1e+154 1e+154 -1e+300 2.0 -1e+300]` | `nan` | `inf` | `` | special |
| `[1e+308 -1e+300 1e+308 2.0 1e+308 1e+154 1e+308]` | `[1e+308 1e+200 1e+154 1e+200 1e+200 1e+308 -1e+300]` | `nan` | `inf` | `` | special |
| `[1e+308 1e+154 -1e+300 1e+200 1e+154 1e+154 1e+154]` | `[1e+200 1e+308 1e+154 1e+154 -1e+300 2.0 -1e+300]` | `nan` | `inf` | `` | special |
| `[1e+308 1e+154 -1e+300 1e+200 1e+154 1e+154 1e+154]` | `[1e+308 1e+200 1e+154 1e+200 1e+200 1e+308 -1e+300]` | `nan` | `inf` | `` | special |
| `[2.0 1e+200 1e+308 2.0 2.0 1e+200 1e+200]` | `[1e+200 1e+308 1e+154 1e+154 -1e+300 2.0 -1e+300]` | `nan` | `inf` | `` | special |
| `[2.0 1e+200 1e+308 2.0 2.0 1e+200 1e+200]` | `[1e+308 1e+200 1e+154 1e+200 1e+200 1e+308 -1e+300]` | `nan` | `inf` | `` | special |
| `[1e+16 0.1 -1e+16 3.0 3.0]` | `[-1.0 1e+16 1e-16 1e-16 1e-16]` | `-9000000000000001.0` | `-9000000000000000.0` | `-9000000000000001.0` | Alisti |
| `[1e+16 0.1 -1e+16 3.0 3.0]` | `[-1e+16 1e-16 3.0 1.0 0.1]` | `-1.0000000000000002e+32` | `-1.0000000000000004e+32` | `-1.0000000000000002e+32` | Alisti |
| `[-1e+300 2.0 1e+200 1e+154]` | `[1e+308 1e+308 -1e+300 2.0]` | `nan` | `-inf` | `` | special |
| `[1e+200 2.0 1e+154 1e+308]` | `[1e+308 1e+308 -1e+300 2.0]` | `nan` | `inf` | `` | special |
| `[-1e+300 1e+308 1e+154 -1e+300]` | `[2.0 -1e+300 1e+200 1e+154]` | `nan` | `-inf` | `` | special |
| `[-1e+300 1e+308 1e+154 -1e+300]` | `[1e+308 1e+308 -1e+300 2.0]` | `nan` | `-inf` | `` | special |
| `[1.0 3.0 -1e+16 -1e+16 1.0 1e-16 0.1 -1.0]` | `[3.0 3.0 1e+16 3.0 0.1 -1e+16 1e-16 1e+16]` | `-1.0000000000000004e+32` | `-1.0000000000000006e+32` | `-1.0000000000000004e+32` | Alisti |
| `[-1.0 -1e+16 -1.0 0.1 3.0 0.1 0.1 1.0]` | `[3.0 3.0 1e+16 3.0 0.1 -1e+16 1e-16 1e+16]` | `-3.1000000000000004e+16` | `-3.1e+16` | `-3.1000000000000004e+16` | Alisti |
| `[1e+16 -1e+16 1e+16 1e+16 3.0 1.0 1e-16 1e-16]` | `[0.1 -1e+16 -1.0 -1e+16 -1e+16 3.0 -1.0 1.0]` | `-3.9e+16` | `-4.264823630508851e+16` | `-3.9e+16` | Alisti |
| `[1.0 1e-16 1e-16]` | `[3.0 -1.0 3.0]` | `3.0` | `3.0000000000000004` | `3.0` | Alisti |
| `[1e+200 1e+200 1e+154 2.0 -1e+300 1e+154]` | `[1e+308 -1e+300 1e+308 1e+200 2.0 1e+154]` | `nan` | `inf` | `` | special |
| `[1e+200 1e+200 1e+154 2.0 -1e+300 1e+154]` | `[2.0 1e+154 1e+200 1e+200 1e+154 -1e+300]` | `nan` | `inf` | `` | special |
| `[1e+200 1e+200 1e+154 2.0 -1e+300 1e+154]` | `[-1e+300 1e+154 1e+308 1e+308 2.0 -1e+300]` | `nan` | `-inf` | `` | special |
| `[1e+200 2.0 1e+308 2.0 1e+154 -1e+300]` | `[1e+200 1e+200 1e+308 -1e+300 -1e+300 2.0]` | `nan` | `inf` | `` | special |
| `[1e+200 2.0 1e+308 2.0 1e+154 -1e+300]` | `[1e+308 -1e+300 1e+308 1e+200 2.0 1e+154]` | `nan` | `inf` | `` | special |
| `[1e+200 2.0 1e+308 2.0 1e+154 -1e+300]` | `[-1e+300 1e+154 1e+308 1e+308 2.0 -1e+300]` | `nan` | `-inf` | `` | special |
| `[1e+308 1e+200 1e+308 2.0 2.0 -1e+300]` | `[1e+308 -1e+300 1e+308 1e+200 2.0 1e+154]` | `nan` | `inf` | `` | special |
| `[1e+308 1e+200 1e+308 2.0 2.0 -1e+300]` | `[-1e+300 1e+154 1e+308 1e+308 2.0 -1e+300]` | `nan` | `-inf` | `` | special |
| `[1e+308 -1e+300 2.0 1e+308 1e+308 1e+200]` | `[1e+308 1e+154 2.0 1e+200 1e+200 1e+154]` | `nan` | `inf` | `` | special |
| `[1e+308 -1e+300 2.0 1e+308 1e+308 1e+200]` | `[1e+200 1e+308 -1e+300 1e+154 1e+154 1e+154]` | `nan` | `inf` | `` | special |
| `[1e+154 1e+154 -1e+300 1e+154 1e+154 2.0]` | `[2.0 2.0 1e+200 2.0 2.0 1e+308]` | `nan` | `-inf` | `` | special |
| `[1e+308 1e+200 2.0 -1e+300 1e+154 -1e+300]` | `[1e+308 1e+154 2.0 1e+200 1e+200 1e+154]` | `nan` | `inf` | `` | special |
| `[1e+308 1e+200 2.0 -1e+300 1e+154 -1e+300]` | `[1e+200 1e+308 -1e+300 1e+154 1e+154 1e+154]` | `nan` | `inf` | `` | special |
| `[1e+308 1e+200 2.0 -1e+300 1e+154 -1e+300]` | `[2.0 2.0 1e+200 2.0 2.0 1e+308]` | `nan` | `inf` | `` | special |
| `[-1e+300 2.0 1e+308 1e+308 2.0 1e+154]` | `[1e+308 1e+154 2.0 1e+200 1e+200 1e+154]` | `nan` | `-inf` | `` | special |
| `[-1e+300 2.0 1e+308 1e+308 2.0 1e+154]` | `[1e+200 1e+308 -1e+300 1e+154 1e+154 1e+154]` | `nan` | `-inf` | `` | special |
| `[1e+154 1e+154 1e+200 -1e+300 2.0 2.0 -1e+300]` | `[1e+154 1e+200 1e+200 1e+154 1e+308 -1e+300 1e+154]` | `nan` | `inf` | `` | special |
| `[1e+154 1e+154 1e+200 -1e+300 2.0 2.0 -1e+300]` | `[1e+200 2.0 1e+154 1e+308 -1e+300 1e+308 -1e+300]` | `nan` | `inf` | `` | special |
| `[1e+154 1e+308 2.0 1e+308 1e+308 1e+154 2.0]` | `[1e+154 1e+200 1e+200 1e+154 1e+308 -1e+300 1e+154]` | `nan` | `inf` | `` | special |
| `[1e+154 1e+308 2.0 1e+308 1e+308 1e+154 2.0]` | `[1e+200 2.0 1e+154 1e+308 -1e+300 1e+308 -1e+300]` | `nan` | `inf` | `` | special |
| `[1e+16 1.0 1e+16 -1e+16 -1e+16 0.1 1.0]` | `[1e+16 1e-16 3.0 -1e+16 -1e+16 1e-16 1e-16]` | `3.0000000000000003e+32` | `3.0000000000000007e+32` | `3.0000000000000003e+32` | Alisti |
| `[1e+16 1.0 1e+16 -1e+16 -1e+16 0.1 1.0]` | `[1e+16 1e+16 3.0 -1.0 1e+16 0.1 3.0]` | `5e+16` | `5.404319552844595e+16` | `5e+16` | Alisti |
| `[1e+200 1e+308 1e+200]` | `[-1e+300 1e+308 2.0]` | `nan` | `-inf` | `` | special |
| `[-1e+300 1e+154 1e+154]` | `[1e+154 1e+200 1e+308]` | `nan` | `-inf` | `` | special |
| `[0.1 1e+16 1.0]` | `[0.1 0.1 1e-16]` | `1000000000000000.1` | `1000000000000000.0` | `1000000000000000.1` | Alisti |
| `[-1e+16 -1e+16 -1.0 0.1 1e-16 -1e+16 1.0]` | `[3.0 0.1 1.0 -1.0 0.1 1e-16 1e+16]` | `-2.1000000000000004e+16` | `-2.1e+16` | `-2.1000000000000004e+16` | Alisti |
| `[1.0 -1e+16 1e+16 -1e+16 0.1 1.0 3.0]` | `[0.1 1e+16 0.1 -1e+16 1.0 1e+16 -1.0]` | `1.0999999999999998e+16` | `4633837795606525.0` | `1.0999999999999998e+16` | Alisti |
| `[1e-16 -1e+16 1e-16 -1e+16 1.0 3.0 -1.0]` | `[0.1 1e+16 0.1 -1e+16 1.0 1e+16 -1.0]` | `3e+16` | `2.463383779560653e+16` | `3.0000000000000004e+16` | **neither** |
| `[7.986079325463576e+17 24.0 0.18581 23.805 9.401119154527667e+26 1.1386723726e+25 322.0 515468908799751.0]` | `[3.4e-12 87.0 0.008 5.319515269e-157 60.84395 169.0 8814.0 950.0]` | `5.912447868839606e+28` | `5.912447868839607e+28` | `5.912447868839606e+28` | Alisti |
| `[2.0 -1e+300 1e+308 1e+154]` | `[1e+308 1e+308 1e+308 2.0]` | `nan` | `inf` | `` | special |
| `[2.0 -1e+300 1e+308 1e+154]` | `[2.0 1e+154 1e+308 1e+308]` | `nan` | `-inf` | `` | special |
| `[-1e+300 1e+308 1e+154 1e+154]` | `[1e+308 -1e+300 1e+154 1e+200]` | `nan` | `-inf` | `` | special |
| `[-1e+300 1e+308 1e+154 1e+154]` | `[1e+308 1e+308 1e+308 2.0]` | `nan` | `-inf` | `` | special |
| `[-1e+300 1e+308 1e+154 1e+154]` | `[1e+154 2.0 2.0 1e+200]` | `nan` | `-inf` | `` | special |
| `[9.0 1.6e+17 0.39383694]` | `[0.62 4.4e-17 30.24]` | `24.529629065600002` | `24.5296290656` | `24.529629065600002` | Alisti |
| `[-1.0 0.1 1e-16]` | `[3.0 3.0 1.0]` | `-2.6999999999999997` | `-2.7` | `-2.6999999999999997` | Alisti |
| `[1e+16 1.0 -1.0]` | `[3.0 3.0 1.0]` | `3e+16` | `3.0000000000000004e+16` | `3e+16` | Alisti |
| `[9.262165810882861e+31 4.3e+27 0.01671 75000.0 69.0 720.0 2.2470496447642022e+18]` | `[6.0 0.002 95.57313 0.3417608 0.03 56.19653 6.0]` | `5.557299572529852e+32` | `5.557299572529851e+32` | `5.557299572529852e+32` | Alisti |
| `[9.715721879019586e+31 4.3248258823e+158 9.09913e+133]` | `[8000.0 546.0 7.850275495904698e+19]` | `2.3613550031664773e+161` | `2.361355003166477e+161` | `2.3613550031664773e+161` | Alisti |
| `[8.864966079220506e+28 6e-18 195.0]` | `[20.488854 9.651727039304524e+46 81.39]` | `2.3954335794792854e+30` | `2.395433579479285e+30` | `2.3954335794792854e+30` | Alisti |
| `[1e+16 -1.0]` | `[-1e+16 1e+16]` | `-1e+32` | `-1.0000000000000002e+32` | `-1e+32` | Alisti |
| `[1e+154 1e+308 1e+200 -1e+300 1e+154]` | `[1e+308 -1e+300 1e+154 1e+154 2.0]` | `nan` | `inf` | `` | special |
| `[1e+154 1e+154 2.0 2.0 -1e+300]` | `[1e+308 -1e+300 1e+154 1e+154 2.0]` | `nan` | `inf` | `` | special |
| `[1e+154 -1e+300 1e+154 1e+154 1e+308]` | `[1e+154 2.0 1e+200 -1e+300 1e+308]` | `nan` | `inf` | `` | special |
| `[-1e+300 2.0 2.0 1e+200 -1e+300]` | `[1e+308 -1e+300 1e+154 1e+154 2.0]` | `nan` | `-inf` | `` | special |
| `[2.0 1e+308 1e+200 1e+308 1e+308]` | `[1e+200 1e+200 1e+308 2.0 -1e+300]` | `nan` | `inf` | `` | special |
| `[2.0 1e+308 1e+200 1e+308 1e+308]` | `[-1e+300 1e+200 1e+308 -1e+300 1e+154]` | `nan` | `inf` | `` | special |
| `[2.0 1e+308 1e+200 1e+308 1e+308]` | `[1e+308 1e+308 1e+200 -1e+300 -1e+300]` | `nan` | `inf` | `` | special |
| `[1e+200 1e+154 1e+308 -1e+300 1e+154]` | `[1e+200 1e+200 1e+308 2.0 -1e+300]` | `nan` | `inf` | `` | special |
| `[1e+200 1e+154 1e+308 -1e+300 1e+154]` | `[-1e+300 1e+200 1e+308 -1e+300 1e+154]` | `nan` | `-inf` | `` | special |
| `[1e+200 1e+154 1e+308 -1e+300 1e+154]` | `[1e+308 1e+308 1e+200 -1e+300 -1e+300]` | `nan` | `inf` | `` | special |
| `[1e+154 1e+154 1e+200 1e+154 2.0]` | `[-1e+300 1e+200 1e+308 -1e+300 1e+154]` | `nan` | `-inf` | `` | special |
| `[1e+154 1e+154 1e+200 1e+154 2.0]` | `[1e+308 1e+308 1e+200 -1e+300 -1e+300]` | `nan` | `inf` | `` | special |
| `[2.0 1e+308 1e+154 -1e+300 1e+154]` | `[1e+200 1e+200 1e+308 2.0 -1e+300]` | `nan` | `inf` | `` | special |
| `[2.0 1e+308 1e+154 -1e+300 1e+154]` | `[1e+308 1e+308 1e+200 -1e+300 -1e+300]` | `nan` | `inf` | `` | special |
| `[1e+200 1e+200 1e+200 1e+200 -1e+300 -1e+300]` | `[-1e+300 1e+200 1e+200 1e+200 -1e+300 1e+154]` | `nan` | `-inf` | `` | special |
| `[1e+200 1e+200 1e+200 1e+200 -1e+300 -1e+300]` | `[1e+308 2.0 -1e+300 2.0 1e+154 1e+154]` | `nan` | `inf` | `` | special |
| `[1e+200 1e+200 1e+200 1e+200 -1e+300 -1e+300]` | `[1e+154 1e+308 1e+154 2.0 1e+308 1e+200]` | `nan` | `inf` | `` | special |
| `[1e+200 1e+200 1e+200 1e+200 -1e+300 -1e+300]` | `[1e+200 2.0 1e+154 1e+200 -1e+300 1e+200]` | `nan` | `inf` | `` | special |
| `[2.0 1e+154 2.0 2.0 1e+308 2.0]` | `[-1e+300 1e+200 1e+200 1e+200 -1e+300 1e+154]` | `nan` | `inf` | `` | special |
| `[2.0 -1e+300 2.0 1e+154 1e+200 1e+308]` | `[-1e+300 1e+200 1e+200 1e+200 -1e+300 1e+154]` | `nan` | `-inf` | `` | special |
| `[2.0 -1e+300 2.0 1e+154 1e+200 1e+308]` | `[1e+154 1e+308 1e+154 2.0 1e+308 1e+200]` | `nan` | `-inf` | `` | special |
| `[2.0 -1e+300 2.0 1e+154 1e+200 1e+308]` | `[1e+200 2.0 1e+154 1e+200 -1e+300 1e+200]` | `nan` | `inf` | `` | special |
| `[-1e+300 1e+308 -1e+300 -1e+300 -1e+300 1e+308]` | `[-1e+300 1e+200 1e+200 1e+200 -1e+300 1e+154]` | `nan` | `inf` | `` | special |
| `[-1e+300 1e+308 -1e+300 -1e+300 -1e+300 1e+308]` | `[1e+308 2.0 -1e+300 2.0 1e+154 1e+154]` | `nan` | `-inf` | `` | special |
| `[-1e+300 1e+308 -1e+300 -1e+300 -1e+300 1e+308]` | `[1e+154 1e+308 1e+154 2.0 1e+308 1e+200]` | `nan` | `-inf` | `` | special |
| `[-1e+300 1e+308 -1e+300 -1e+300 -1e+300 1e+308]` | `[1e+200 2.0 1e+154 1e+200 -1e+300 1e+200]` | `nan` | `-inf` | `` | special |
| `[4015.0 893.0 1.308214030073007e+26 767.0 5.557542354220585e+22 863890079265926.0 26.4891]` | `[4.4902657733069727e+18 2.3577556171094928e+17 5e-25 27.6 5.870083903404729e-29 73.243305 937.0]` | `1.8239027930599935e+22` | `1.8239027930599933e+22` | `1.8239027930599935e+22` | Alisti |
| `[9.0 0.76850525]` | `[0.6313691 0.273]` | `5.89212383325` | `5.892123833249999` | `5.89212383325` | Alisti |
| `[1e+16 1.0]` | `[1e+16 1e+16]` | `1e+32` | `1.0000000000000002e+32` | `1e+32` | Alisti |
| `[1e+16 -1.0 0.1 -1.0]` | `[1e-16 1.0 1e-16 0.1]` | `-0.10000000000000002` | `-0.09999999999999999` | `-0.10000000000000002` | Alisti |
| `[1e+16 -1.0 0.1 -1.0]` | `[1e+16 -1e+16 3.0 1e-16]` | `1e+32` | `1.0000000000000002e+32` | `1e+32` | Alisti |
| `[1e+16 -1.0 0.1 -1.0]` | `[1e-16 1e+16 1e+16 1.0]` | `-9000000000000000.0` | `-9000000000000001.0` | `-9000000000000000.0` | Alisti |
| `[1.0 3.0 1.0]` | `[-1e+16 1.0 3.0]` | `-9999999999999994.0` | `-9999999999999992.0` | `-9999999999999994.0` | Alisti |
| `[-1e+300 -1e+300 1e+308 1e+308 -1e+300 2.0]` | `[1e+200 -1e+300 1e+154 1e+154 -1e+300 1e+200]` | `nan` | `-inf` | `` | special |
| `[-1e+300 -1e+300 1e+308 1e+308 -1e+300 2.0]` | `[1e+200 1e+308 1e+200 2.0 -1e+300 -1e+300]` | `nan` | `-inf` | `` | special |
| `[1e+200 2.0 1e+200 1e+200 1e+200 -1e+300]` | `[1e+200 -1e+300 1e+154 1e+154 -1e+300 1e+200]` | `nan` | `inf` | `` | special |
| `[1e+200 2.0 1e+200 1e+200 1e+200 -1e+300]` | `[1e+200 1e+308 1e+200 2.0 -1e+300 -1e+300]` | `nan` | `inf` | `` | special |
| `[1e+154 -1e+300 1e+308 1e+308 2.0 1e+154]` | `[1e+200 1e+308 1e+200 2.0 -1e+300 -1e+300]` | `nan` | `inf` | `` | special |
| `[1e+200 1e+154 1e+308 -1e+300 2.0 1e+154]` | `[1e+200 -1e+300 1e+154 1e+154 -1e+300 1e+200]` | `nan` | `inf` | `` | special |
| `[1e+200 1e+154 1e+308 -1e+300 2.0 1e+154]` | `[1e+200 1e+308 1e+200 2.0 -1e+300 -1e+300]` | `nan` | `inf` | `` | special |
| `[1e+308 1e+154 -1e+300 -1e+300 1e+200 -1e+300 -1e+300]` | `[1e+200 1e+200 1e+308 1e+308 1e+154 -1e+300 1e+154]` | `nan` | `inf` | `` | special |
| `[1e+308 1e+154 -1e+300 -1e+300 1e+200 -1e+300 -1e+300]` | `[2.0 1e+154 1e+200 1e+200 1e+154 1e+200 -1e+300]` | `nan` | `inf` | `` | special |
| `[2.0 -1e+300 1e+200 1e+308 1e+154 2.0 2.0]` | `[1e+200 1e+200 1e+308 1e+308 1e+154 -1e+300 1e+154]` | `nan` | `-inf` | `` | special |
| `[2.0 -1e+300 1e+200 1e+308 1e+154 2.0 2.0]` | `[2.0 1e+154 1e+200 1e+200 1e+154 1e+200 -1e+300]` | `nan` | `-inf` | `` | special |
| `[-1e+300 1e+154 1e+200 1e+154 1e+154 1e+308 -1e+300]` | `[1e+200 1e+200 1e+308 1e+308 1e+154 -1e+300 1e+154]` | `nan` | `-inf` | `` | special |
| `[1e+16 1e-16 1e+16 -1.0 1e-16 3.0 1e-16 1.0]` | `[-1e+16 1.0 0.1 1e+16 -1.0 1.0 1.0 3.0]` | `-1e+32` | `-1.0000000000000002e+32` | `-1e+32` | Alisti |
| `[1.0 -1.0 1e-16 -1e+16 -1e+16 0.1 1e+16 3.0]` | `[-1e+16 1.0 0.1 1e+16 -1.0 1.0 1.0 3.0]` | `-9.999999999999999e+31` | `-9.999999999999997e+31` | `-9.999999999999999e+31` | Alisti |
| `[-1.0 -1.0 1e-16 1e-16 -1.0 3.0 1e+16 3.0]` | `[0.1 3.0 1e+16 1e-16 0.1 -1e+16 0.1 -1.0]` | `-2.9000000000000004e+16` | `-2.900000000000001e+16` | `-2.9000000000000004e+16` | Alisti |
| `[1e+200 1e+200 2.0 1e+308 -1e+300 1e+200 -1e+300]` | `[1e+154 1e+200 1e+154 2.0 -1e+300 2.0 1e+154]` | `nan` | `inf` | `` | special |
| `[1e+200 1e+200 2.0 1e+308 -1e+300 1e+200 -1e+300]` | `[1e+154 2.0 2.0 2.0 1e+200 1e+200 2.0]` | `nan` | `inf` | `` | special |
| `[1e+200 1e+200 2.0 1e+308 -1e+300 1e+200 -1e+300]` | `[-1e+300 1e+154 -1e+300 1e+200 1e+200 1e+200 1e+200]` | `nan` | `-inf` | `` | special |
| `[1e+154 -1e+300 1e+154 -1e+300 -1e+300 -1e+300 1e+308]` | `[1e+154 1e+200 1e+154 2.0 -1e+300 2.0 1e+154]` | `nan` | `-inf` | `` | special |
| `[1e+154 -1e+300 1e+154 -1e+300 -1e+300 -1e+300 1e+308]` | `[1e+154 2.0 2.0 2.0 1e+200 1e+200 2.0]` | `nan` | `-inf` | `` | special |
| `[1e+154 -1e+300 1e+154 -1e+300 -1e+300 -1e+300 1e+308]` | `[-1e+300 1e+154 -1e+300 1e+200 1e+200 1e+200 1e+200]` | `nan` | `-inf` | `` | special |
| `[556.0 8.335529997136882e+31 8e-16 831.0 548.0 5186.0 3.0]` | `[71.0 473.0 0.7999 521.0 2e+24 5e-11 5.4401423e+223]` | `1.6320426899999998e+224` | `1.63204269e+224` | `1.63204269e+224` | **NumPy** |
| `[9848614153038068.0 25.734 32.1 49.0 1586.0 1.8e-26 4e-11]` | `[8.9e+26 8.952611870715381e+29 3.1736189781128e-08 1e-14 634.0 751.0 759.0]` | `8.765266596226919e+42` | `8.765266596226918e+42` | `8.765266596226919e+42` | Alisti |
| `[565.0 8e-23 33.84 278.0 320.0 459.0 271.0]` | `[1.3905716223254369e+29 0.3 6.6e-26 69.712 0.182508 69.81 7.823701243396806e+20]` | `7.856729687340949e+31` | `7.856729687340948e+31` | `7.856729687340949e+31` | Alisti |
| `[-1e+16 0.1 3.0]` | `[0.1 1.0 1.0]` | `-999999999999997.0` | `-999999999999996.9` | `-999999999999997.0` | Alisti |
| `[1e+154 -1e+300 1e+308]` | `[1e+308 1e+200 1e+200]` | `nan` | `-inf` | `` | special |
| `[1e+308 1e+308 1e+308 1e+154 2.0 1e+154]` | `[2.0 -1e+300 1e+200 1e+154 -1e+300 -1e+300]` | `nan` | `inf` | `` | special |
| `[1e+308 1e+308 1e+308 1e+154 2.0 1e+154]` | `[1e+154 1e+154 2.0 2.0 -1e+300 -1e+300]` | `nan` | `inf` | `` | special |
| `[1e+308 1e+308 1e+308 1e+154 2.0 1e+154]` | `[1e+308 2.0 2.0 2.0 1e+154 -1e+300]` | `nan` | `inf` | `` | special |
| `[1e+200 1e+200 -1e+300 1e+200 2.0 1e+154]` | `[1e+308 1e+154 1e+308 1e+200 1e+308 2.0]` | `nan` | `inf` | `` | special |
| `[1e+200 1e+200 -1e+300 1e+200 2.0 1e+154]` | `[2.0 -1e+300 1e+200 1e+154 -1e+300 -1e+300]` | `nan` | `-inf` | `` | special |
| `[1e+200 1e+200 -1e+300 1e+200 2.0 1e+154]` | `[1e+154 1e+154 2.0 2.0 -1e+300 -1e+300]` | `nan` | `inf` | `` | special |
| `[1e+200 1e+200 -1e+300 1e+200 2.0 1e+154]` | `[1e+308 2.0 2.0 2.0 1e+154 -1e+300]` | `nan` | `inf` | `` | special |
| `[3.0 0.1 1e+16 3.0 1e-16 -1e+16 -1.0 1e-16]` | `[0.1 -1e+16 0.1 1e-16 1e-16 1.0 -1e+16 1.0]` | `0.30000000000000043` | `1e-16` | `0.30000000000000043` | Alisti |
| `[-1e+300 1e+154 1e+200 2.0 -1e+300 1e+200 1e+154 1e+308]` | `[1e+308 1e+154 1e+200 2.0 1e+200 2.0 2.0 1e+154]` | `nan` | `-inf` | `` | special |
| `[-1e+300 1e+154 1e+200 2.0 -1e+300 1e+200 1e+154 1e+308]` | `[1e+200 1e+200 1e+154 2.0 1e+154 2.0 1e+308 1e+154]` | `nan` | `-inf` | `` | special |
| `[-1e+300 1e+154 1e+200 2.0 -1e+300 1e+200 1e+154 1e+308]` | `[-1e+300 2.0 1e+308 2.0 1e+200 -1e+300 -1e+300 2.0]` | `nan` | `inf` | `` | special |
| `[2.0 1e+308 1e+154 1e+308 1e+154 1e+308 1e+308 1e+200]` | `[-1e+300 2.0 1e+308 2.0 1e+200 -1e+300 -1e+300 2.0]` | `nan` | `inf` | `` | special |
| `[1e+308 1e+200 2.0 1e+200 -1e+300 -1e+300 1e+308 1e+154]` | `[1e+308 1e+154 1e+200 2.0 1e+200 2.0 2.0 1e+154]` | `nan` | `inf` | `` | special |
| `[1e+308 1e+200 2.0 1e+200 -1e+300 -1e+300 1e+308 1e+154]` | `[1e+200 1e+200 1e+154 2.0 1e+154 2.0 1e+308 1e+154]` | `nan` | `inf` | `` | special |
| `[1e+308 1e+200 2.0 1e+200 -1e+300 -1e+300 1e+308 1e+154]` | `[-1e+300 2.0 1e+308 2.0 1e+200 -1e+300 -1e+300 2.0]` | `nan` | `-inf` | `` | special |
| `[1e+200 1e+154 -1e+300 1e+308 1e+154 2.0 1e+154 -1e+300]` | `[1e+308 1e+154 1e+200 2.0 1e+200 2.0 2.0 1e+154]` | `nan` | `inf` | `` | special |
| `[1e+200 1e+154 -1e+300 1e+308 1e+154 2.0 1e+154 -1e+300]` | `[1e+200 1e+200 1e+154 2.0 1e+154 2.0 1e+308 1e+154]` | `nan` | `inf` | `` | special |
| `[1e+200 1e+154 -1e+300 1e+308 1e+154 2.0 1e+154 -1e+300]` | `[-1e+300 2.0 1e+308 2.0 1e+200 -1e+300 -1e+300 2.0]` | `nan` | `-inf` | `` | special |
| `[3.0 1.0 1e+16 1e+16 1e+16 0.1 -1e+16]` | `[1e+16 1e+16 -1e+16 1e-16 -1e+16 1e-16 0.1]` | `-1.9999999999999997e+32` | `-1.9999999999999994e+32` | `-1.9999999999999997e+32` | Alisti |
| `[inf 5.0 2.2421813283078216e+210 2.7496810382755325e-284]` | `[-6.641700865702389e+237 -5.0 1e+300 0.4782]` | `nan` | `-inf` | `` | special |
| `[-1e+300 1e+154 1e+200 -1e+300]` | `[1e+154 1e+200 2.0 1e+308]` | `nan` | `-inf` | `` | special |
| `[1e+200 1e+308 1e+200 1e+154]` | `[1e+154 2.0 -1e+300 2.0]` | `nan` | `inf` | `` | special |
| `[352.0 5.532672024927202e+29 5473.0 0.7201 0.77]` | `[8.84729804054e-37 87.5 434.0 530.0 2.52318e+25]` | `4.841089964659902e+31` | `4.8410899646599015e+31` | `4.841089964659902e+31` | Alisti |
| `[1e+154 2.0 -1e+300 1e+308 1e+154 -1e+300 2.0]` | `[-1e+300 2.0 2.0 -1e+300 2.0 1e+200 1e+308]` | `nan` | `-inf` | `` | special |
| `[1e+154 2.0 -1e+300 1e+308 1e+154 -1e+300 2.0]` | `[1e+308 2.0 -1e+300 1e+154 -1e+300 1e+200 1e+200]` | `nan` | `inf` | `` | special |
| `[1e+200 2.0 1e+200 1e+200 1e+200 1e+200 1e+200]` | `[-1e+300 2.0 2.0 -1e+300 2.0 1e+200 1e+308]` | `nan` | `-inf` | `` | special |
| `[1e+200 2.0 1e+200 1e+200 1e+200 1e+200 1e+200]` | `[2.0 1e+154 -1e+300 1e+200 2.0 2.0 1e+154]` | `nan` | `-inf` | `` | special |
| `[1e+200 2.0 1e+200 1e+200 1e+200 1e+200 1e+200]` | `[1e+200 1e+308 2.0 1e+308 2.0 -1e+300 1e+154]` | `nan` | `inf` | `` | special |
| `[1e+200 2.0 1e+200 1e+200 1e+200 1e+200 1e+200]` | `[1e+308 2.0 -1e+300 1e+154 -1e+300 1e+200 1e+200]` | `nan` | `inf` | `` | special |
| `[1.3 4.7493256e-206 0.3563]` | `[705.0 5.5e-09 6.0]` | `918.6378000000001` | `918.6378` | `918.6378000000001` | Alisti |
| `[-1e+16 -1e+16 -1.0 1e-16 -1.0]` | `[1e+16 1.0 1e+16 -1.0 0.1]` | `-1.0000000000000002e+32` | `-1.0000000000000004e+32` | `-1.0000000000000002e+32` | Alisti |
| `[-1e+16 -1e+16 -1.0 1e-16 -1.0]` | `[-1e+16 1.0 1e+16 1.0 1e-16]` | `9.999999999999999e+31` | `9.999999999999997e+31` | `9.999999999999999e+31` | Alisti |
| `[-1e+16 -1e+16 -1.0 1e-16 -1.0]` | `[1e+16 1.0 -1.0 1e+16 3.0]` | `-1e+32` | `-1.0000000000000002e+32` | `-1e+32` | Alisti |
| `[1e+16 1e+16 1e+16 1e+16 -1e+16]` | `[-1e+16 1.0 1e+16 1.0 1e-16]` | `2e+16` | `2.264823630508851e+16` | `2e+16` | Alisti |
| `[0.1 -1e+16 -1.0 -1e+16 1.0]` | `[-1.0 -1e+16 3.0 1e+16 0.1]` | `-2.9` | `-3.0` | `-3.0` | **NumPy** |
| `[1.0 1e-16 3.0 -1.0 -1e+16]` | `[-1.0 -1e+16 3.0 1e+16 0.1]` | `-1.0999999999999994e+16` | `-1.0999999999999992e+16` | `-1.0999999999999994e+16` | Alisti |
| `[-1.0 1.0 0.1 1.0 -1.0]` | `[-1e+16 1e-16 0.1 1.0 -1.0]` | `1.0000000000000002e+16` | `1e+16` | `1.0000000000000002e+16` | Alisti |
| `[1.0 -1.0 1e-16 1e+16 1.0]` | `[1.0 -1.0 -1e+16 -1.0 1.0]` | `-9999999999999998.0` | `-1e+16` | `-9999999999999998.0` | Alisti |
| `[1.0 -1e+16 -1.0 1e-16 0.1]` | `[-1e+16 1e-16 0.1 1.0 -1.0]` | `-1.0000000000000002e+16` | `-1e+16` | `-1.0000000000000002e+16` | Alisti |
| `[1e+308 1e+200 1e+308]` | `[-1e+300 2.0 2.0]` | `nan` | `-inf` | `` | special |
| `[1e+308 -1e+300 1e+200]` | `[1e+308 1e+200 1e+308]` | `nan` | `inf` | `` | special |
| `[-1e+300 1e+154 1e+308 1e+200]` | `[1e+154 1e+308 1e+308 -1e+300]` | `nan` | `-inf` | `` | special |
| `[-1e+300 1e+154 1e+308 1e+200]` | `[1e+200 2.0 1e+154 1e+154]` | `nan` | `-inf` | `` | special |
| `[-1e+300 1e+154 1e+308 1e+200]` | `[1e+200 -1e+300 1e+308 1e+154]` | `nan` | `-inf` | `` | special |
| `[1e+154 1e+154 1e+308 1e+200]` | `[1e+154 1e+308 1e+308 -1e+300]` | `nan` | `inf` | `` | special |
| `[1e+154 1e+154 1e+308 1e+200]` | `[1e+200 -1e+300 1e+308 1e+154]` | `nan` | `inf` | `` | special |
| `[1e+154 1e+154 1e+154 2.0]` | `[1e+200 -1e+300 1e+308 1e+154]` | `nan` | `inf` | `` | special |
| `[1e+154 2.0 -1e+300 1e+154]` | `[1e+154 1e+308 1e+308 -1e+300]` | `nan` | `inf` | `` | special |
| `[1e+154 2.0 -1e+300 1e+154]` | `[1e+200 2.0 1e+154 1e+154]` | `nan` | `inf` | `` | special |
| `[1e+154 2.0 -1e+300 1e+154]` | `[1e+200 -1e+300 1e+308 1e+154]` | `nan` | `inf` | `` | special |
| `[3.0 3.0 1.0 -1e+16 0.1 -1e+16 3.0 1e-16]` | `[0.1 0.1 3.0 1e+16 -1e+16 3.0 1e-16 1e-16]` | `-1.0000000000000002e+32` | `-1.0000000000000004e+32` | `-1.0000000000000002e+32` | Alisti |
| `[1e+200 1e+154 1e+154 1e+308 1e+308 1e+308 1e+154]` | `[1e+154 1e+200 1e+154 -1e+300 1e+154 1e+154 1e+308]` | `nan` | `inf` | `` | special |
| `[72.85548 101.0 32.5 2.3e-16 2.0]` | `[0.463385 1170794331852141.0 7363232249488622.0 2398.0 98.3]` | `3.5755527562544666e+17` | `3.575552756254467e+17` | `3.5755527562544666e+17` | Alisti |
| `[-1e+16 -1.0 -1.0 3.0 1.0 0.1 -1.0 1.0]` | `[0.1 0.1 1e+16 3.0 0.1 -1.0 -1e+16 3.0]` | `-999999999999988.1` | `-999999999999988.0` | `-999999999999988.1` | Alisti |
| `[1e+200 1e+154]` | `[-1e+300 1e+200]` | `nan` | `-inf` | `` | special |
| `[0.1 -1.0 -1e+16 0.1 3.0 1e-16 -1e+16 -1.0]` | `[3.0 -1e+16 1e-16 1e+16 3.0 3.0 1e-16 1e+16]` | `1000000000000007.4` | `1000000000000008.0` | `1000000000000007.4` | Alisti |
| `[0.1 -1.0 -1e+16 0.1 3.0 1e-16 -1e+16 -1.0]` | `[-1.0 3.0 1.0 1e+16 -1.0 3.0 1.0 -1e+16]` | `-9000000000000006.0` | `-9000000000000008.0` | `-9000000000000006.0` | Alisti |
| `[-1e+16 0.1 -1e+16 1.0 1e-16 -1.0 1.0 1.0]` | `[-1.0 3.0 1.0 1e+16 -1.0 3.0 1.0 -1e+16]` | `-1.7000000000000002` | `-4.0` | `-1.7000000000000002` | Alisti |
| `[1e+16 1e+16 -1e+16 3.0 1e-16 0.1 0.1]` | `[-1e+16 1e+16 1.0 -1e+16 1.0 3.0 1.0]` | `-4e+16` | `-4.536616220439347e+16` | `-4e+16` | Alisti |
| `[1e+308 1e+200 -1e+300 -1e+300 -1e+300 1e+154]` | `[1e+200 1e+154 1e+308 -1e+300 1e+200 2.0]` | `nan` | `inf` | `` | special |
| `[1e+308 1e+200 -1e+300 -1e+300 -1e+300 1e+154]` | `[1e+154 1e+308 1e+308 1e+200 1e+200 2.0]` | `nan` | `inf` | `` | special |
| `[1e+308 1e+200 -1e+300 -1e+300 -1e+300 1e+154]` | `[2.0 1e+200 2.0 1e+200 1e+154 1e+308]` | `nan` | `inf` | `` | special |
| `[1e+308 1e+200 -1e+300 -1e+300 -1e+300 1e+154]` | `[1e+308 -1e+300 1e+200 1e+308 -1e+300 1e+308]` | `nan` | `inf` | `` | special |
| `[1e+200 -1e+300 1e+308 2.0 -1e+300 1e+200]` | `[1e+200 1e+154 1e+308 -1e+300 1e+200 2.0]` | `nan` | `inf` | `` | special |
| `[1e+200 -1e+300 1e+308 2.0 -1e+300 1e+200]` | `[1e+154 1e+308 1e+308 1e+200 1e+200 2.0]` | `nan` | `inf` | `` | special |
| `[1e+200 -1e+300 1e+308 2.0 -1e+300 1e+200]` | `[2.0 1e+200 2.0 1e+200 1e+154 1e+308]` | `nan` | `-inf` | `` | special |
| `[1e+308 1e+308 -1e+300 -1e+300 -1e+300 1e+200 1e+154]` | `[1e+308 1e+308 1e+308 1e+154 1e+308 2.0 1e+154]` | `nan` | `inf` | `` | special |
| `[1e+308 1e+308 -1e+300 -1e+300 -1e+300 1e+200 1e+154]` | `[1e+308 1e+154 1e+308 1e+200 1e+200 2.0 1e+154]` | `nan` | `inf` | `` | special |
| `[2.0 1e+200 1e+154 -1e+300 2.0 2.0 1e+154]` | `[1e+308 1e+308 1e+308 1e+154 1e+308 2.0 1e+154]` | `nan` | `inf` | `` | special |
| `[2.0 1e+200 1e+154 -1e+300 2.0 2.0 1e+154]` | `[1e+308 1e+154 1e+308 1e+200 1e+200 2.0 1e+154]` | `nan` | `inf` | `` | special |
| `[1e+200 2.0 -1e+300 -1e+300 2.0 2.0 1e+200]` | `[1e+308 1e+308 1e+308 1e+154 1e+308 2.0 1e+154]` | `nan` | `inf` | `` | special |
| `[1e+200 2.0 -1e+300 -1e+300 2.0 2.0 1e+200]` | `[1e+308 1e+154 1e+308 1e+200 1e+200 2.0 1e+154]` | `nan` | `inf` | `` | special |
| `[2.0 1e+308 2.0 -1e+300 2.0 1e+200 -1e+300]` | `[1e+308 1e+308 1e+308 1e+154 1e+308 2.0 1e+154]` | `nan` | `inf` | `` | special |
| `[2.0 1e+308 2.0 -1e+300 2.0 1e+200 -1e+300]` | `[1e+308 1e+154 1e+308 1e+200 1e+200 2.0 1e+154]` | `nan` | `inf` | `` | special |
| `[1e+154 1e+308 1e+308 1e+154 2.0 1e+308 -1e+300]` | `[1e+308 1e+308 1e+154 1e+308 2.0 2.0 1e+308]` | `nan` | `inf` | `` | special |
| `[-1e+300 1e+154 1e+308 1e+200 1e+154 1e+200 2.0]` | `[1e+200 2.0 1e+308 -1e+300 1e+200 1e+154 1e+200]` | `nan` | `-inf` | `` | special |
| `[-1e+300 1e+154 1e+308 1e+200 1e+154 1e+200 2.0]` | `[2.0 -1e+300 1e+154 2.0 1e+200 2.0 -1e+300]` | `nan` | `-inf` | `` | special |
| `[-1e+300 1e+154 1e+308 1e+200 1e+154 1e+200 2.0]` | `[1e+200 2.0 1e+154 2.0 1e+154 1e+308 2.0]` | `nan` | `-inf` | `` | special |
| `[1e+308 2.0 1e+154 -1e+300 1e+154 1e+308 1e+154]` | `[2.0 -1e+300 1e+154 2.0 1e+200 2.0 -1e+300]` | `nan` | `inf` | `` | special |
| `[1e+308 1e+200 1e+200 1e+154 2.0 -1e+300 -1e+300]` | `[1e+200 2.0 1e+308 -1e+300 1e+200 1e+154 1e+200]` | `nan` | `inf` | `` | special |
| `[1e+308 1e+200 1e+200 1e+154 2.0 -1e+300 -1e+300]` | `[2.0 -1e+300 1e+154 2.0 1e+200 2.0 -1e+300]` | `nan` | `inf` | `` | special |
| `[1e+308 1e+200 1e+200 1e+154 2.0 -1e+300 -1e+300]` | `[1e+200 2.0 1e+154 2.0 1e+154 1e+308 2.0]` | `nan` | `inf` | `` | special |
| `[1e+308 -1e+300 1e+308 -1e+300 1e+200 2.0 2.0 2.0]` | `[-1e+300 -1e+300 -1e+300 1e+154 1e+200 1e+308 -1e+300 1e+200]` | `nan` | `-inf` | `` | special |
| `[1e+308 -1e+300 1e+308 -1e+300 1e+200 2.0 2.0 2.0]` | `[-1e+300 1e+154 1e+200 1e+308 1e+308 1e+308 1e+154 2.0]` | `nan` | `-inf` | `` | special |
| `[1e+308 -1e+300 1e+308 -1e+300 1e+200 2.0 2.0 2.0]` | `[-1e+300 1e+154 2.0 1e+154 1e+154 1e+308 -1e+300 2.0]` | `nan` | `-inf` | `` | special |
| `[2.0 -1e+300 1e+154 -1e+300 -1e+300 2.0 2.0 -1e+300]` | `[-1e+300 -1e+300 -1e+300 1e+154 1e+200 1e+308 -1e+300 1e+200]` | `nan` | `inf` | `` | special |
| `[2.0 -1e+300 1e+154 -1e+300 -1e+300 2.0 2.0 -1e+300]` | `[-1e+300 1e+154 1e+200 1e+308 1e+308 1e+308 1e+154 2.0]` | `nan` | `-inf` | `` | special |
| `[2.0 -1e+300 1e+154 -1e+300 -1e+300 2.0 2.0 -1e+300]` | `[-1e+300 1e+154 2.0 1e+154 1e+154 1e+308 -1e+300 2.0]` | `nan` | `-inf` | `` | special |
| `[1e+200 1e+308 -1e+300 2.0 -1e+300 1e+308 1e+308 1e+154]` | `[-1e+300 -1e+300 -1e+300 1e+154 1e+200 1e+308 -1e+300 1e+200]` | `nan` | `-inf` | `` | special |
| `[1e+200 1e+308 -1e+300 2.0 -1e+300 1e+308 1e+308 1e+154]` | `[-1e+300 1e+154 1e+200 1e+308 1e+308 1e+308 1e+154 2.0]` | `nan` | `-inf` | `` | special |
| `[1e+200 1e+308 -1e+300 2.0 -1e+300 1e+308 1e+308 1e+154]` | `[-1e+300 1e+154 2.0 1e+154 1e+154 1e+308 -1e+300 2.0]` | `nan` | `-inf` | `` | special |
| `[1e+154 -1e+300]` | `[1e+308 1e+154]` | `nan` | `-inf` | `` | special |
| `[-1e+300 1e+308]` | `[1e+308 1e+154]` | `nan` | `inf` | `` | special |
| `[0.1 3.0 3.0 1e-16]` | `[1.0 -1.0 1.0 -1.0]` | `0.09999999999999991` | `0.09999999999999999` | `0.09999999999999991` | Alisti |
| `[0.1 3.0 3.0 1e-16]` | `[-1e+16 1.0 1e+16 -1e+16]` | `2.9e+16` | `2.9000000000000004e+16` | `2.9e+16` | Alisti |
| `[-5.1579161285434794e-104 6.836532355096386e+124 499.0 -3.0]` | `[1.0 7.0 -3.0 492.0]` | `4.78557264856747e+125` | `4.7855726485674696e+125` | `4.7855726485674696e+125` | **NumPy** |
| `[1.0 1e-16 1e-16 3.0]` | `[0.1 1e-16 3.0 1.0]` | `3.1` | `3.1000000000000005` | `3.1` | Alisti |
| `[-2.2e-308 3.0 3.0 3.0]` | `[1e-310 -2.2e-308 -2.2e-308 1e-310]` | `-1.3170000000000002e-307` | `-1.317e-307` | `-1.3170000000000002e-307` | Alisti |
| `[1e+154 1e+308]` | `[-1e+300 1e+200]` | `nan` | `-inf` | `` | special |
| `[1.0 3.0 3.0 0.1 -1e+16 -1e+16]` | `[1e-16 1e-16 3.0 1.0 -1e+16 1e+16]` | `9.0` | `-5366162204393463.0` | `9.1` | **neither** |
| `[548.0 92.0 200000000000.0 3.669 7902.0]` | `[2.1e-07 192.0 0.32 0.1187 27.6549]` | `64000236193.45543` | `64000236193.45542` | `64000236193.45543` | Alisti |
| `[1e+154 1e+154 2.0]` | `[1e+308 -1e+300 -1e+300]` | `nan` | `inf` | `` | special |
| `[1e+308 1e+308 -1e+300]` | `[1e+308 -1e+300 -1e+300]` | `nan` | `inf` | `` | special |
| `[1e+308 1e+308 1e+308]` | `[1e+308 -1e+300 -1e+300]` | `nan` | `inf` | `` | special |
| `[1e+16 -1.0 -1e+16 1e-16 0.1 -1.0 -1e+16 3.0 -1.0 1.0 -1e+16 -1.0 1e+16 1e-16 3.0 -1.0 -1e+16 1.0 1.0 3.0 -1.0 3.0 1.0 0.1 1e-16 1e+16 1.0 -1e+16 3.0 0.1 1e-16 0.1 0.1 1e-16 -1.0 1e+16 1.0 -1e+16 -1.0 0.1 0.1 1e-16 1e+16 1e+16 3.0 1e+16 1.0 -1e+16 3.0 -1.0 1e+16 -1.0 1.0 1e+16 3.0 -1e+16 -1e+16 1e-16 1e+16 3.0 1.0 3.0 3.0 1e-16 1.0 1.0 0.1 0.1 3.0 1e+16 0.1 -1e+16 -1e+16 -1.0 1e+16 1e+16 3.0 3.0 3.0 1.0 0.1 -1e+16 -1.0 3.0 1.0 1e+16 -1.0 -1.0 1e-16 -1e+16 1e-16 1e-16 -1.0 1e-16 -1.0 1e+16 -1e+16 -1.0 0.1 -1e+16 1.0 1.0 -1e+16 1e+16 -1e+16 0.1 1e-16 3.0 -1.0 1.0 3.0 -1.0 3.0 1.0 -1.0 0.1 -1e+16 1e-16 0.1 -1e+16 1.0 1e-16 3.0 3.0 -1.0 1.0 -1.0 1e-16 0.1 0.1 -1.0 3.0 -1.0 1e-16 1e+16 0.1 -1.0 0.1 -1.0 1e+16 -1.0 0.1 3.0 -1e+16 -1e+16 1e-16 1.0 -1e+16 3.0 -1e+16 -1.0 3.0 -1.0 -1.0 -1.0 1e+16 -1.0 1e+16 1e+16 3.0 0.1 0.1 -1.0 1e-16 1e-16 1e-16 1.0 1e+16 1e+16 1e-16 -1.0 0.1 1.0 3.0 1e-16 -1.0 0.1 0.1 1e-16 -1e+16 1e-16 1e-16 -1.0 3.0 1e-16 1.0 0.1 1.0 -1.0 0.1 3.0 -1.0 0.1 -1e+16 -1e+16 -1e+16 1e-16 1e-16 -1.0 1e+16 1.0 1.0 1.0 3.0 1e+16 -1.0 -1.0 1e-16 1e+16 -1.0 3.0 3.0 3.0 3.0 -1e+16 -1.0 1e+16 -1.0 -1.0 1.0 1e-16 -1e+16 1e-16 -1e+16 1e-16 -1.0 1.0 3.0 -1.0 -1.0 0.1 1e+16 0.1 -1e+16 -1.0 3.0 -1e+16 1e-16 0.1 -1e+16 -1e+16 1.0 -1.0 1e+16 1.0 3.0 -1e+16 -1e+16 1.0 1e+16 3.0 1.0 -1e+16 1e-16 -1e+16 1.0 -1e+16 1e+16 3.0 1.0 1e+16 -1e+16 0.1 3.0 1e-16 0.1 -1.0 3.0 1.0 1.0 1e+16 1e-16 1.0 1.0 0.1 1e+16 3.0 3.0 1e-16 1e-16 -1.0 -1e+16 1.0 1e-16 1e+16 3.0 1e+16 -1.0 1.0 3.0 0.1 -1e+16 1.0 0.1 -1e+16 -1e+16 1e-16 3.0 1e+16 3.0 3.0 -1e+16 0.1 1.0 1e+16 3.0 1.0 3.0 0.1 -1.0 0.1 0.1 1.0 0.1 3.0 -1e+16 1.0 1e+16 1e-16 3.0 0.1 1.0 1e+16 0.1 1.0 0.1 0.1 3.0 0.1 1.0 -1e+16 1e-16 -1.0 3.0 -1.0 0.1 1e+16 -1e+16 -1.0 3.0 -1.0 1e-16 1e-16 -1.0 1e+16 1e-16 1.0 1e-16 -1.0 -1.0 3.0 1.0 1e-16 1e-16 1e-16 -1.0 0.1 -1e+16 1e-16 1e-16 -1.0 -1.0 -1e+16 -1.0 1.0 1.0 1e-16 1e+16 1e+16 1e-16 1e+16 1e-16 1e-16 0.1 3.0 1e+16 1e+16 0.1 1e-16 0.1 1e+16 1e-16 0.1 -1.0 -1e+16 -1e+16 1e+16 -1.0 3.0 1e+16 0.1 1e+16 1e+16 0.1 -1e+16 -1.0 1e-16 1e-16 3.0 1.0 1.0 3.0 -1.0 1e+16 1e-16 3.0 1.0 3.0 -1e+16 1.0 -1.0 -1e+16 -1.0 1e-16 0.1 1e-16 -1.0 -1e+16 1.0 1e-16 1.0 1e-16 0.1 1e-16 -1.0 3.0 1.0 -1e+16 3.0 0.1 -1.0 1e-16 0.1 1e-16 3.0 3.0 1.0 1e-16 3.0 -1.0 0.1 1e+16 0.1 3.0 -1e+16 1e+16 1e+16 1.0 1e+16 1.0 -1e+16 1e+16 0.1 1e-16 1e+16 3.0 3.0 -1.0 -1e+16 -1e+16 1.0 3.0 -1e+16 -1.0 1e-16 1.0 1e-16 1e-16 -1.0 0.1 1e+16 1.0 -1.0 1e-16 1.0 3.0 1.0 0.1 1e+16 1e-16 1.0 -1e+16 0.1 1e+16 1e-16 0.1 -1.0 3.0 1e-16 1.0 0.1 3.0 3.0 1.0 1e-16 0.1 1.0 1e-16 0.1 -1.0 1e-16 1.0 1e-16 1.0 0.1 1e-16 1e+16 -1.0 1e-16 3.0 1e+16 0.1 -1e+16 0.1 1e+16 1.0 -1e+16 0.1 0.1 0.1 1.0 3.0 1.0 1e-16 1e-16 1.0 1.0 3.0 -1.0 1e+16 -1.0 3.0 1e-16 1.0 1.0 1e+16 3.0 -1e+16 0.1 3.0 1e+16 0.1 0.1 1e+16 1e+16 3.0 -1e+16 0.1 1e-16 1e+16 0.1 1e-16 3.0 -1.0 1e+16 1e-16 -1e+16 1.0 1e+16 -1.0 -1.0 -1e+16 3.0 3.0 0.1 0.1 1e-16 1e+16 1e+16 -1.0 -1.0 -1e+16 0.1 1e-16 3.0 1.0 -1.0 -1e+16 1e+16 1e+16 -1.0 0.1 1e+16 -1e+16 1e-16 3.0 -1e+16 0.1 1e+16 -1e+16 -1.0 3.0 3.0 1.0 1e+16 0.1 1e+16 3.0 -1e+16 1e+16 0.1 3.0 3.0 -1.0 1e+16 1.0 0.1 0.1 1e+16 -1e+16 1e+16 -1e+16 1e-16 3.0 -1e+16 -1.0 1e-16 -1e+16 0.1 -1e+16 1e+16 -1e+16 1.0 1.0 1e-16 3.0 1e+16 3.0 -1.0 1e+16 1e+16 1e+16 1e+16 -1e+16 3.0 0.1 1e+16 0.1 -1.0 1e-16 1.0 3.0 1.0 3.0 -1.0 0.1 -1.0 3.0 3.0 0.1 1.0 -1.0 0.1 1.0 0.1 3.0 3.0 1e-16 1.0 3.0 1e-16 -1e+16 1.0 1e-16 1.0 1e+16 1e+16 0.1 1.0 1e-16 3.0 1e-16 1e+16 3.0 0.1 1e+16 1.0 1e+16 -1.0 3.0 0.1 1e-16 1e-16 1e-16 -1.0 0.1 1.0 1e-16 1e+16 1.0 1.0 1.0 -1.0 1e-16 -1.0 0.1 1e-16 1e+16 1e+16 -1.0 0.1 -1.0 -1e+16 -1e+16 0.1 1.0 3.0 -1e+16 -1e+16 0.1 -1e+16 1.0 3.0 0.1 1e+16 1e-16 1e-16 1e-16 1e-16 -1.0 0.1 1e+16 1e-16 -1.0 -1e+16 -1.0 0.1 3.0 1e+16 -1.0 1.0 1.0 1e-16 -1.0 0.1 3.0 0.1 -1.0 -1e+16 1e-16 1e-16 1.0 1e-16 1e-16 0.1 1e-16 3.0 3.0 0.1 0.1 1.0 3.0 1e+16 1e-16 1e-16 1.0 0.1 1.0 0.1 -1.0 1e+16 3.0 1e+16 1e+16 1e+16 1e-16 1e-16 -1.0 1e+16 -1.0 1e+16 1.0 3.0 -1.0 1e+16 0.1 3.0 -1.0 1.0 1e+16 3.0 1.0 0.1 1.0 -1.0 -1.0 1e+16 1.0 -1.0 3.0 1.0 1e-16 -1.0 3.0 3.0 1.0 1e-16 -1e+16 1e-16 1.0 1e+16 -1e+16 1e-16 -1.0 1.0 -1.0 -1e+16 -1e+16 1e-16 0.1 0.1 1.0 -1e+16 0.1 1.0 3.0 1e-16 1e-16 -1.0 0.1 1e+16 1.0 3.0 3.0 -1e+16 1.0 1e-16 -1.0 1.0 1.0 -1.0 1.0 1.0 3.0 3.0 1.0 0.1 -1e+16 -1.0 1.0 1e+16 1.0 0.1 1.0 0.1 -1.0 3.0 1.0 -1e+16 -1e+16 0.1 0.1 1e-16 -1.0 0.1 0.1 0.1 -1.0 3.0 -1e+16 -1.0 -1e+16 1e-16 -1e+16 1.0 1e+16 -1e+16 1e-16 -1e+16 -1e+16 1e+16 1.0 -1.0 3.0 3.0 1e+16 0.1 0.1 3.0 3.0 -1.0 1.0 -1e+16 -1.0 -1e+16 3.0 1e+16 0.1 1e+16 -1e+16 -1e+16 -1e+16 1e-16 1e+16 1.0 3.0 1.0 1.0 1.0 0.1 1e-16 -1e+16 0.1 0.1 0.1 0.1 -1.0 -1e+16 -1e+16 -1.0 0.1 -1.0 1e+16 1e+16 -1e+16 1e-16 1e+16 1e-16 0.1 -1e+16 -1e+16 1e+16 1e+16 3.0 3.0 1e+16 1e-16 3.0 -1.0 1e-16 0.1 1e+16 0.1 0.1 -1.0 1e+16 -1.0 0.1 1e+16 1.0 1.0 1e+16 1.0 0.1 1.0 1e-16 -1e+16 3.0 0.1 1.0 1.0 3.0 0.1 1e+16 3.0 3.0 1e+16 0.1 1e-16 -1.0 -1.0 1e-16 1e+16 1e-16 3.0 1e-16 1.0 0.1 1.0 -1.0 1e-16 0.1 -1.0 1.0 1e-16 0.1 1e+16 1.0 0.1 1.0 -1e+16 -1.0 -1e+16 1.0 -1.0 3.0 3.0 1e+16 -1e+16 1e+16 1e+16 1.0 1e-16 1.0 -1e+16 1e-16 -1e+16 1.0 -1e+16 0.1]` | `[-1.0 -1.0 0.1 1e+16 0.1 1e-16 0.1 -1.0 1e-16 1e+16 -1.0 1e-16 -1e+16 -1e+16 -1e+16 1e+16 1e-16 -1e+16 -1.0 -1e+16 1e+16 3.0 -1.0 -1e+16 -1.0 3.0 -1e+16 1e+16 0.1 1e-16 1e-16 1.0 3.0 -1e+16 -1e+16 0.1 1e-16 0.1 1e+16 -1.0 1e-16 3.0 -1.0 0.1 3.0 1e+16 -1.0 -1e+16 -1.0 -1e+16 -1e+16 -1e+16 0.1 1.0 1e+16 -1e+16 1e+16 1.0 0.1 1.0 0.1 3.0 0.1 0.1 1.0 -1.0 1e+16 -1.0 -1.0 1.0 -1.0 1e-16 0.1 1.0 1e+16 1.0 1e-16 3.0 1e-16 1.0 1e+16 0.1 1e+16 1e+16 -1.0 1.0 1e-16 1e+16 -1e+16 1e-16 1e+16 -1e+16 1e+16 1e+16 1e+16 1.0 1e+16 -1.0 1e+16 1e+16 0.1 1e+16 -1e+16 1e-16 -1e+16 -1.0 0.1 3.0 1e-16 0.1 1e-16 -1.0 -1e+16 0.1 3.0 -1e+16 -1e+16 -1.0 1e-16 -1.0 -1e+16 1e-16 3.0 0.1 1e-16 0.1 1.0 1e-16 -1e+16 1e-16 1e-16 3.0 1e+16 -1e+16 1e+16 1e-16 1.0 0.1 -1e+16 1.0 1e+16 -1.0 3.0 1.0 1e-16 3.0 0.1 1e-16 -1e+16 1e-16 -1.0 1e+16 1.0 -1.0 1e-16 -1e+16 1.0 -1.0 -1e+16 3.0 1.0 1e-16 3.0 3.0 1e-16 1e-16 1.0 3.0 1.0 1e+16 3.0 1e+16 1e-16 1.0 -1e+16 -1e+16 0.1 1e-16 1e+16 1.0 1.0 1e+16 1e-16 -1e+16 1.0 1.0 -1.0 1.0 3.0 -1.0 0.1 -1.0 3.0 1e+16 3.0 3.0 0.1 -1e+16 1e+16 0.1 1e-16 1e+16 3.0 1e+16 0.1 -1.0 1e+16 -1e+16 -1e+16 -1.0 3.0 3.0 0.1 0.1 1e-16 -1.0 1e-16 3.0 -1.0 -1e+16 1.0 1.0 1.0 1e+16 1e+16 -1.0 -1e+16 1.0 1.0 -1.0 0.1 3.0 1e+16 1.0 1e+16 1e+16 0.1 -1.0 0.1 -1.0 -1e+16 1e-16 1.0 0.1 -1e+16 -1.0 -1e+16 3.0 -1.0 0.1 3.0 -1.0 1.0 1e+16 1.0 3.0 0.1 3.0 1.0 1.0 1.0 3.0 1.0 0.1 1e-16 -1.0 0.1 0.1 3.0 1e+16 1e-16 1.0 1.0 0.1 1e+16 1e-16 0.1 -1e+16 1e-16 -1e+16 -1.0 3.0 0.1 3.0 0.1 -1e+16 -1.0 1.0 1e+16 0.1 3.0 3.0 1.0 -1.0 3.0 1.0 0.1 3.0 -1.0 -1e+16 -1.0 -1e+16 0.1 -1e+16 -1e+16 3.0 -1e+16 0.1 3.0 0.1 1.0 0.1 3.0 -1e+16 -1.0 1e-16 1e-16 1e-16 -1.0 -1e+16 -1.0 1e-16 1e+16 -1.0 3.0 0.1 -1e+16 1e-16 0.1 1.0 -1e+16 1e+16 0.1 1.0 1.0 3.0 0.1 1.0 1e+16 1e-16 1.0 -1.0 0.1 -1.0 0.1 3.0 0.1 1e-16 -1.0 3.0 1e-16 -1e+16 -1e+16 -1e+16 -1e+16 -1.0 1e+16 0.1 1e+16 1e+16 0.1 -1e+16 -1e+16 0.1 3.0 3.0 1.0 3.0 3.0 1.0 1e-16 1e-16 1e+16 1e-16 -1e+16 1.0 -1.0 -1e+16 3.0 1.0 1.0 3.0 1.0 -1.0 -1.0 -1.0 1e-16 1.0 -1e+16 1e-16 -1.0 -1e+16 1e-16 1e-16 1e+16 1.0 1.0 1e+16 3.0 1.0 -1e+16 1e+16 0.1 1e-16 -1e+16 1e-16 1.0 -1.0 -1.0 0.1 3.0 1e+16 -1.0 -1.0 -1.0 1.0 1e-16 1e+16 1.0 -1e+16 1e-16 -1e+16 1e-16 1.0 -1e+16 1.0 1e-16 -1e+16 1e-16 1e+16 3.0 1e-16 1.0 1e+16 1.0 0.1 1.0 1e+16 1e-16 -1e+16 -1.0 -1.0 0.1 3.0 1e+16 1e+16 0.1 1e+16 3.0 1.0 -1e+16 -1.0 1.0 1.0 -1.0 1e+16 1.0 0.1 3.0 1.0 -1e+16 -1e+16 1e-16 1e+16 0.1 3.0 1e+16 3.0 -1.0 1e-16 3.0 0.1 1e-16 1e-16 1.0 0.1 1e-16 1e-16 -1e+16 -1.0 3.0 -1e+16 1.0 1e+16 0.1 3.0 1e-16 -1.0 0.1 0.1 3.0 1.0 3.0 0.1 1e+16 -1e+16 1e-16 -1e+16 -1.0 0.1 3.0 -1.0 -1.0 -1e+16 -1.0 -1e+16 1.0 1e-16 1e+16 1.0 3.0 -1e+16 1.0 1e-16 1e-16 1e+16 -1.0 -1.0 0.1 1e+16 0.1 -1e+16 0.1 -1.0 3.0 1.0 3.0 1e+16 0.1 1.0 -1e+16 -1.0 1e+16 1e-16 -1.0 1e+16 -1e+16 3.0 3.0 1e+16 0.1 0.1 1.0 1e-16 -1.0 1e+16 0.1 -1.0 1e+16 1e+16 -1e+16 1e-16 1e-16 -1e+16 1e+16 0.1 0.1 1e-16 1e+16 1.0 1e+16 0.1 1.0 -1.0 0.1 1e+16 1e-16 3.0 -1.0 1.0 1e-16 -1e+16 1.0 1e+16 -1.0 1.0 1e-16 -1e+16 1.0 1e-16 -1e+16 3.0 1e-16 -1e+16 3.0 -1e+16 3.0 0.1 3.0 0.1 -1e+16 0.1 1e-16 1e-16 3.0 1.0 -1e+16 -1.0 1e-16 1e+16 1.0 -1.0 1e-16 1.0 -1.0 1.0 1.0 1e+16 1.0 -1.0 1.0 -1.0 -1e+16 3.0 3.0 1e-16 0.1 1e+16 -1e+16 0.1 1.0 3.0 1.0 0.1 0.1 1e-16 1e-16 1e+16 1e+16 -1.0 0.1 3.0 0.1 1e+16 0.1 -1e+16 1.0 -1.0 1e-16 1e-16 -1e+16 -1e+16 1e-16 0.1 0.1 1e+16 1.0 -1.0 1e+16 1e-16 1.0 1e+16 1.0 1e-16 0.1 3.0 1.0 0.1 1e+16 -1.0 -1e+16 0.1 1e-16 3.0 3.0 1e-16 3.0 1e-16 1e+16 -1e+16 1e+16 0.1 3.0 1.0 1e-16 3.0 1.0 1e+16 1e-16 0.1 -1.0 1.0 1.0 3.0 1e+16 3.0 1.0 1e-16 1e+16 -1e+16 -1.0 -1.0 1e+16 1e-16 -1e+16 1e-16 -1.0 1.0 -1e+16 -1.0 1e-16 -1.0 3.0 0.1 1e+16 0.1 -1e+16 0.1 3.0 0.1 3.0 0.1 0.1 -1e+16 0.1 3.0 1e-16 -1.0 -1e+16 0.1 -1e+16 3.0 -1e+16 -1.0 3.0 1e-16 1.0 -1e+16 3.0 1e-16 1e-16 1e-16 0.1 1e-16 -1.0 3.0 1e-16 1e-16 3.0 1.0 1e-16 1e+16 1.0 0.1 0.1 3.0 1e+16 1.0 3.0 1.0 1.0 -1.0 -1.0 -1e+16 1e+16 3.0 1.0 3.0 1.0 1e-16 0.1 -1.0 1e-16 -1e+16 1e-16 1e-16 0.1 1.0 1e-16 -1.0 1.0 1.0 0.1 -1e+16 3.0 3.0 1.0 1e-16 1.0 1e-16 0.1 0.1 -1e+16 1e-16 1e-16 3.0 0.1 -1.0 -1.0 -1.0 -1.0 0.1 1.0 1e-16 1e+16 1e+16 3.0 1e-16 1e-16 1e+16 -1.0 -1.0 1e-16 -1.0 1e+16 1.0 0.1 3.0 3.0 0.1 1.0 1e-16 -1e+16 -1.0 1e+16 -1e+16 0.1 1e-16 -1e+16 1e-16 1.0 0.1 1e-16 3.0 3.0 -1e+16 0.1 0.1 0.1 1e-16 3.0 1.0 3.0 1e-16 1e+16 3.0 1e-16 1e+16 -1.0 3.0 1e-16 3.0 -1e+16 1e+16 3.0 1.0 1.0 -1e+16 1e-16 0.1 1.0 -1.0 3.0 0.1 1.0 0.1 1.0 0.1 1e+16 1e+16 3.0 -1.0 1e-16 1e-16 1e-16 1e-16 0.1 -1e+16 0.1 -1e+16 1e+16 -1e+16 -1e+16 1.0 -1.0 -1.0 -1.0 1e+16 1.0 -1.0 1.0 3.0 -1e+16 1e-16 1e+16 3.0 1.0 0.1 1e-16 -1e+16 1e+16 1e+16 -1.0 1e+16 3.0 1e-16 -1.0 1e+16 -1.0 1e+16 3.0 1.0 1.0 1e-16 -1.0 1e+16 0.1 0.1 -1e+16 -1e+16 1e-16 3.0 -1.0 1e+16 -1.0 -1e+16 3.0 0.1 -1e+16 3.0 1e+16 -1e+16 -1.0 -1e+16 1e-16 1e-16 1e-16 3.0 0.1 3.0 0.1 -1.0 -1e+16 3.0 1e+16 -1e+16 1.0 3.0 -1e+16 3.0 1e-16 -1.0 3.0 -1e+16 0.1 3.0 1e+16 -1.0 -1e+16 -1e+16 3.0 1e-16 -1e+16 1.0 1e+16 1e-16 1e-16 1.0 -1.0 3.0 1e-16 -1e+16 1.0 1.0 1e+16 1e+16 0.1 1e+16 0.1 0.1 -1e+16 -1e+16 3.0 3.0 1e-16 1e-16 -1.0 1e+16 3.0 1.0 1e-16 1e-16 1e-16 -1.0 1e+16 1e-16 3.0 0.1 0.1 1e+16 3.0 3.0 3.0 3.0 1e-16 -1.0 1e+16 1.0 0.1 -1.0]` | `3.9999999999999995e+32` | `4e+32` | `3.9999999999999995e+32` | Alisti |
| `[1e+16 -1.0 1e+16 -1.0 -1e+16 -1e+16 1.0 1e+16 -1.0 0.1 -1.0 3.0 0.1 0.1 -1e+16 1e+16 1e-16 -1e+16 0.1 -1e+16 1e-16 3.0 0.1 1.0 1e+16 1.0 1e-16 -1.0 3.0 1.0 3.0 1.0 0.1 3.0 1.0 -1.0 -1e+16 1e-16 1e+16 1e-16 -1.0 0.1 -1.0 0.1 1e+16 1e-16 1e+16 1.0 1e+16 -1e+16 -1.0 -1e+16 -1e+16 1e-16 1e-16 1.0 1.0 -1.0 0.1 1.0 3.0 -1.0 0.1 1e+16 -1.0 1.0 1e+16 3.0 1.0 -1e+16 1e+16 3.0 1e+16 1e-16 0.1 1e-16 0.1 0.1 0.1 1e+16 -1e+16 -1e+16 0.1 0.1 1e-16 3.0 -1e+16 0.1 -1e+16 -1.0 0.1 0.1 3.0 1.0 1e-16 -1.0 1e-16 1e+16 1e-16 -1.0 -1.0 -1.0 -1.0 1e-16 3.0 -1.0 1.0 1e+16 0.1 1e+16 0.1 1e+16 -1.0 -1.0 1e-16 0.1 -1e+16 1e-16 1e-16 3.0 1e+16 1e-16 0.1 -1.0 3.0 1e-16 -1.0 0.1 1e+16 -1e+16 1.0 0.1 3.0 0.1 -1e+16 -1e+16 1.0 -1e+16 1e-16 0.1 -1e+16 1.0 1e+16 0.1 -1.0 -1.0 1e-16 1e+16 1e-16 1e-16 1.0 0.1 -1.0 1.0 1.0 3.0 1e-16 -1.0 -1e+16 1.0 3.0 -1e+16 1e-16 0.1 1e-16 1e-16 3.0 -1e+16 3.0 -1.0 -1.0 1e-16 1e-16 -1e+16 -1.0 -1e+16 3.0 1e-16 0.1 -1.0 0.1 3.0 1e-16 1e-16 1e-16 1e-16 1.0 1e+16 1.0 3.0 1e-16 1e-16 1.0 -1.0 3.0 0.1 1e+16 -1.0 1e-16 1.0 1e-16 1e-16 -1.0 -1e+16 0.1 3.0 3.0 -1.0 -1e+16 1e-16 0.1 -1e+16 1.0 1e-16 1e-16 1.0 -1e+16 3.0 -1e+16 1e+16 -1e+16 -1e+16 3.0 1e+16 1e-16 -1.0 3.0 3.0 3.0 1.0 1.0 1e+16 1e-16 -1.0 1e+16 -1.0 1.0 -1e+16 -1.0 -1.0 1.0 1e-16 -1.0 0.1 1e-16 0.1 0.1 -1e+16 1e-16 0.1 3.0 3.0 3.0 -1e+16 -1e+16 1.0 1e+16 3.0 0.1 1e+16 1e-16 -1.0 0.1 -1e+16 0.1 3.0 -1.0 3.0 1e+16 1e+16 -1e+16 1.0 1.0 1.0 1e+16 -1.0 -1.0 1e+16 0.1 0.1 -1e+16 1e-16 1.0 1e-16 3.0 0.1 -1.0 -1e+16 1.0 0.1 1.0 3.0 1.0 0.1 -1e+16 1e-16 1e+16 1.0 3.0 1.0 0.1 1e-16 0.1 1e+16 -1.0 1.0 -1.0 1.0 -1e+16 -1e+16 -1.0 0.1 -1.0 1.0 3.0 3.0 0.1 0.1 -1.0 1e+16 -1e+16 1e-16 1e+16 1e-16 1e+16 -1e+16 1e+16 1e+16 1e+16 0.1 1.0 1e+16 1e-16 3.0 0.1 3.0 1.0 -1e+16 1e+16 1e+16 -1.0 1e-16 -1e+16 1e-16 1.0 1e+16 -1.0 -1e+16 1e-16 1.0 -1.0 -1.0 0.1 -1.0 1.0 3.0 1e-16 -1e+16 1e+16 -1e+16 3.0 0.1 0.1 1e-16 -1.0 -1e+16 1.0 1.0 1.0 1e-16 1e-16 1e-16 1e-16 1e+16 -1.0 1.0 3.0 3.0 -1.0 1.0 1e-16 1e-16 1.0 1e+16 1.0 -1.0 1.0 3.0 1e-16 1.0 3.0 -1.0 1e+16 0.1 -1e+16 3.0 0.1 0.1 1e-16 1.0 1.0 1.0 3.0 -1.0 -1e+16 3.0 -1e+16 3.0 -1.0 1e+16 -1.0 1.0 1e-16 0.1 1.0 0.1 -1e+16 1e-16 0.1 3.0 0.1 -1.0 0.1 1e+16 3.0 -1e+16 3.0 -1.0 1e-16 1e+16 0.1 1.0 1e+16 1e-16 -1.0 1e-16 1.0 1e-16 1.0 3.0 0.1 1.0 -1e+16 1e+16 1e-16 1.0 1e-16 1e-16 1e-16 3.0 3.0 1e+16 0.1 -1.0 1e+16 1e+16 1.0 3.0 -1e+16 -1.0 1e+16 -1e+16 0.1 1e+16 -1.0 1.0 -1e+16 0.1 0.1 1e+16 3.0 -1.0 3.0 1e+16 -1e+16 1e-16 1.0 1.0 1.0 3.0 1e-16 0.1 0.1 1e+16 0.1 -1e+16 0.1 1e-16 -1e+16 1e-16 -1.0 0.1 -1.0 0.1 1.0 -1e+16 3.0 1e+16 -1.0 0.1 1e-16 1.0 1e+16 1.0 1e-16 -1.0 1.0 -1e+16 1.0 0.1 -1.0 1e+16 -1.0 1.0 1e-16 -1e+16 0.1 1e+16 1e+16 1.0 3.0 0.1 -1.0 1.0 -1e+16 -1.0 0.1 -1e+16 -1.0 -1e+16 1e-16 -1.0 1e-16 -1e+16 1e-16 0.1 1e+16 0.1 1e+16 1.0 1.0 3.0 1.0 -1e+16 3.0 1.0 0.1 1.0 -1e+16 0.1 3.0 -1e+16 -1.0 1e+16 3.0 3.0 1e+16 3.0 3.0 -1e+16 3.0 1e-16 0.1 -1.0 -1.0 0.1 1e-16 1.0 -1.0 -1e+16 3.0 1.0 1.0 3.0 -1.0 3.0 1.0 0.1 3.0 1.0 -1.0 -1.0 3.0 -1.0 1.0 1.0 3.0 -1e+16 1e-16 3.0 1e+16 -1e+16 1.0 0.1 0.1 1.0 3.0 1.0 1e-16 -1.0 1e-16 1e-16 1.0 -1.0 -1.0 0.1 0.1 1.0 1e-16 1e+16 1.0 -1e+16 1e+16 -1e+16 3.0 -1e+16 1.0 0.1 -1e+16 3.0 1e-16 3.0 3.0 1e-16 1e-16 -1e+16 1e+16 1e+16 1e-16 0.1 1.0 0.1 -1e+16 -1.0 -1.0 1e-16 -1.0 1e-16 0.1 -1.0 -1.0 1e+16 -1e+16 1e-16 -1e+16 0.1 1.0 0.1 1.0 1.0 1e+16 0.1 3.0 0.1 1.0 0.1 1e-16 1e-16 1e-16 -1e+16 0.1 -1e+16 1e-16 -1.0 -1e+16 1.0 0.1 -1.0 1.0 1e-16 0.1 -1.0 -1e+16 1.0 -1.0 -1e+16 1e-16 -1.0 -1e+16 1.0 1e-16 -1e+16 -1e+16 1e+16 -1.0 -1.0 -1.0 1e-16 -1.0 0.1 1.0 -1.0 1e+16 -1e+16 3.0 1.0 3.0 3.0 3.0 1.0 1.0 1.0 1e+16 1e+16 -1e+16 1.0 0.1 -1e+16 3.0 3.0 1.0 3.0 -1e+16 1e+16 3.0 3.0 3.0 1e+16 -1.0 3.0 1e+16 -1e+16 -1e+16 1e-16 1e-16 1e-16 1.0 3.0 1.0 1e-16 3.0 3.0 -1e+16 1.0 1.0 0.1 0.1 1.0 1e-16 -1.0 1e+16 1.0 -1.0 1e-16 -1.0 -1.0 3.0 -1.0 -1.0 1.0 1e+16 -1e+16 1e-16 -1e+16 -1e+16 1.0 1.0 1e+16 -1.0 1e+16 1.0 -1e+16 -1.0 0.1 0.1 -1.0 -1.0 1e+16 1e+16 3.0 1e-16 -1.0 -1.0 1.0 1e-16 0.1 1.0 1e-16 1e+16 1.0 0.1 1e+16 1e-16 -1e+16 -1e+16 -1.0 3.0 -1e+16 1e-16 1.0 3.0 -1e+16 1e-16 1e+16 -1e+16 1.0 3.0 1e+16 -1e+16 -1.0 1e+16 -1.0 1e-16 1e+16 -1e+16 1e+16 -1.0 1e+16 1.0 -1.0 3.0 0.1 -1e+16 0.1 1e+16 -1e+16 -1.0 1e-16 3.0 -1e+16 1.0 -1e+16 1.0 1e-16 -1e+16 1e+16 1e+16 1e-16 1e+16 -1e+16 -1e+16 -1e+16 1e+16 3.0 1e-16 1e-16 1e-16 1.0 1.0 -1e+16 -1.0 3.0 0.1 -1.0 1e-16 1e+16 1.0 1e-16 1.0 3.0 3.0 1e-16 1.0 1e+16 1e-16 1.0 1e-16 0.1 -1.0 1e+16 1e-16 3.0 -1.0 1e+16 0.1 -1e+16 0.1 1.0 1.0 0.1 1.0 -1e+16 1.0 0.1 -1.0 3.0 -1.0 -1e+16 1e-16 -1e+16 -1.0 -1.0 1e-16 1e-16 1.0 1.0 1.0 3.0 3.0 -1e+16 -1.0 -1e+16 -1.0 -1.0 1e-16 1e-16 0.1 0.1 1e-16 -1.0 1e-16 0.1 -1e+16 1e-16 1e+16 3.0 -1.0 1e-16 -1e+16 1.0 1.0 -1.0 -1.0 -1e+16 1.0 1e-16 1.0 1e-16 3.0 1e-16 0.1 -1.0 0.1 -1.0 1.0 1.0 -1e+16 3.0 -1.0 1e+16 0.1 3.0 1e-16 1e-16 1.0 1e+16 0.1 1e+16 3.0 -1e+16 0.1 0.1 3.0 0.1 1e-16 1.0 -1e+16 -1.0 1e-16 -1.0 1e+16 0.1 -1e+16 -1e+16 1.0 1.0 1e-16 1e+16 1.0 1e-16 3.0 -1.0 1.0 -1.0 1e+16 -1e+16 1.0 0.1 -1.0 0.1 -1.0 3.0 3.0 1e-16 1e+16 0.1 1e-16 0.1 1e+16 -1e+16 1e+16 1e-16 1e+16 -1e+16 1.0 -1.0 0.1 0.1 -1.0 1.0 -1.0 1e-16 -1.0 1.0 1.0 1.0 3.0 0.1 -1e+16 1.0]` | `[-1.0 1.0 1.0 -1.0 -1e+16 1e+16 1e-16 -1e+16 1.0 3.0 1.0 -1e+16 -1.0 -1e+16 -1.0 0.1 0.1 3.0 1.0 1e-16 -1e+16 1.0 1.0 1e-16 3.0 3.0 1.0 1e+16 1.0 -1e+16 1.0 -1.0 0.1 3.0 -1.0 1e-16 -1.0 0.1 -1e+16 -1e+16 1e-16 0.1 1e+16 -1.0 -1e+16 -1.0 0.1 1.0 -1.0 1e-16 0.1 -1e+16 -1e+16 3.0 1e+16 1e+16 1.0 1.0 1e-16 3.0 3.0 -1e+16 0.1 1e-16 1e-16 0.1 1.0 1.0 0.1 -1.0 1e-16 1e-16 -1e+16 1e-16 3.0 1.0 1e-16 3.0 1e-16 3.0 1.0 1e-16 3.0 1.0 -1.0 1e-16 1e+16 -1.0 1e-16 -1e+16 1e+16 0.1 0.1 1e+16 -1.0 1e+16 3.0 1e+16 1e+16 1e+16 1.0 1e+16 0.1 3.0 -1e+16 0.1 1.0 3.0 -1.0 -1e+16 1e+16 1.0 1.0 1.0 1e+16 1.0 -1.0 0.1 1e+16 -1.0 1e-16 -1.0 -1.0 0.1 1e+16 -1e+16 -1e+16 3.0 0.1 3.0 0.1 -1e+16 1e-16 1e-16 -1e+16 1.0 -1e+16 1e-16 -1.0 1e+16 -1.0 1e-16 3.0 -1.0 1.0 1e+16 -1e+16 3.0 1.0 3.0 1.0 1.0 1e+16 -1.0 3.0 1e+16 1e-16 -1.0 1e-16 1e-16 1.0 -1.0 1e+16 -1.0 0.1 0.1 -1e+16 1e-16 0.1 -1e+16 1.0 1.0 1e+16 1e+16 3.0 1.0 1.0 1.0 1e+16 1e+16 1e+16 1e+16 -1e+16 1e+16 1e-16 1.0 -1.0 3.0 1.0 1e-16 3.0 0.1 -1.0 1e-16 1e+16 1e-16 1.0 0.1 1e-16 1.0 1e+16 3.0 0.1 -1.0 -1e+16 1e+16 1e+16 1.0 3.0 -1e+16 1e+16 3.0 -1e+16 -1e+16 -1e+16 0.1 1e-16 1.0 1.0 3.0 -1e+16 -1.0 3.0 -1.0 1e-16 3.0 1e+16 0.1 1e-16 1.0 3.0 0.1 -1e+16 -1.0 1.0 3.0 -1e+16 0.1 1e-16 1e+16 1e-16 1.0 1e-16 0.1 1e+16 -1e+16 0.1 3.0 -1e+16 1e+16 1.0 0.1 0.1 -1.0 1e+16 3.0 0.1 -1e+16 0.1 -1.0 -1e+16 0.1 -1e+16 1e+16 1e+16 1.0 -1e+16 -1.0 0.1 -1.0 1.0 -1e+16 -1e+16 3.0 -1e+16 -1.0 1.0 0.1 -1e+16 1e-16 3.0 0.1 1e+16 1e-16 1e-16 1.0 1e-16 3.0 -1.0 -1e+16 1e+16 -1.0 3.0 1e+16 1.0 1e-16 1e+16 0.1 -1.0 -1.0 0.1 1e+16 -1.0 1e+16 -1e+16 3.0 1e-16 0.1 1.0 1e-16 1e+16 -1.0 1e-16 -1.0 -1e+16 -1.0 3.0 -1e+16 1.0 3.0 0.1 3.0 0.1 1.0 -1.0 -1e+16 1e-16 -1e+16 1e-16 0.1 1e+16 1e+16 -1.0 1e-16 1e-16 0.1 -1e+16 3.0 1.0 -1.0 1.0 -1.0 -1e+16 3.0 3.0 3.0 1.0 1e-16 -1.0 1e+16 1.0 -1e+16 -1.0 0.1 -1e+16 1e+16 3.0 3.0 3.0 -1.0 -1.0 1.0 1.0 1.0 3.0 3.0 3.0 1e+16 1.0 1e+16 -1e+16 0.1 1e-16 -1.0 1.0 1.0 1e+16 1e+16 1e-16 -1e+16 1.0 1e+16 1e+16 0.1 3.0 -1.0 -1e+16 3.0 -1.0 1.0 1e+16 1e+16 0.1 1e+16 1e-16 1e-16 1.0 1e+16 1.0 -1.0 1e-16 1.0 0.1 -1.0 1e+16 1e-16 1e-16 -1.0 1.0 1.0 1e-16 1e+16 -1.0 0.1 -1.0 0.1 1.0 1.0 -1e+16 -1e+16 1e-16 1e+16 1e+16 1e+16 3.0 1e-16 1.0 3.0 1.0 3.0 1.0 -1e+16 1e+16 1.0 0.1 3.0 -1.0 0.1 1e+16 1e-16 1e+16 -1e+16 0.1 1.0 1e+16 0.1 1e+16 -1.0 1e-16 1.0 -1.0 -1.0 -1.0 -1.0 1e-16 1e+16 1.0 -1.0 -1.0 1.0 3.0 -1e+16 -1.0 1e+16 1e-16 -1.0 1.0 1e-16 1e-16 1.0 -1.0 1.0 1.0 1e-16 -1.0 -1e+16 1e-16 -1.0 1.0 1e+16 -1e+16 3.0 1.0 -1.0 0.1 -1e+16 -1e+16 -1.0 -1e+16 3.0 0.1 1e+16 0.1 1.0 0.1 1e-16 1e-16 0.1 1e-16 1.0 1e+16 1e+16 1e+16 0.1 -1.0 1e+16 0.1 -1e+16 -1.0 0.1 -1e+16 1e+16 1.0 0.1 1e-16 -1.0 1e-16 0.1 -1.0 -1.0 0.1 3.0 -1e+16 0.1 1e+16 3.0 0.1 -1e+16 1e+16 1e+16 1e-16 1.0 3.0 0.1 1e-16 1e-16 1.0 -1e+16 -1.0 -1e+16 -1.0 -1e+16 3.0 -1e+16 3.0 -1.0 1e-16 -1e+16 1e-16 1e-16 3.0 -1.0 -1e+16 0.1 0.1 -1e+16 1e+16 1e+16 1e+16 1.0 -1e+16 3.0 -1.0 0.1 1e+16 3.0 -1.0 1e-16 0.1 1e+16 1e+16 0.1 1e+16 1.0 1.0 1.0 -1e+16 1.0 -1e+16 1e-16 1e-16 1e-16 3.0 1.0 -1.0 0.1 1e+16 1e+16 1.0 1e-16 1e+16 -1e+16 1e+16 3.0 3.0 1e-16 1.0 0.1 0.1 -1.0 3.0 0.1 3.0 1.0 0.1 1.0 1.0 1e+16 1.0 -1e+16 1e+16 3.0 -1e+16 3.0 0.1 3.0 1.0 -1.0 1.0 0.1 -1.0 -1e+16 0.1 1e+16 -1.0 1e+16 0.1 -1e+16 0.1 1e-16 0.1 1e+16 1e+16 0.1 1.0 1.0 -1.0 1e+16 -1e+16 1.0 1.0 1e+16 -1e+16 -1.0 1e+16 0.1 -1.0 3.0 0.1 -1.0 1e-16 1e+16 1e+16 1e+16 3.0 1.0 -1e+16 1e+16 -1.0 -1e+16 1e-16 -1.0 1e+16 1e-16 3.0 -1.0 1.0 3.0 0.1 3.0 0.1 3.0 1.0 -1.0 -1e+16 -1e+16 0.1 1e-16 -1.0 3.0 0.1 0.1 -1.0 1.0 0.1 1.0 1e-16 -1.0 -1e+16 -1.0 -1e+16 -1e+16 1e+16 -1.0 1e-16 3.0 1.0 1e-16 -1.0 0.1 -1.0 -1e+16 3.0 3.0 1.0 3.0 1e+16 1e-16 -1.0 -1e+16 1.0 1.0 -1e+16 1.0 3.0 0.1 1e-16 -1.0 1e+16 -1.0 1e+16 3.0 1e-16 -1.0 -1e+16 1.0 -1e+16 -1e+16 0.1 1e+16 1.0 -1.0 0.1 -1e+16 -1.0 -1.0 -1e+16 1e-16 -1.0 0.1 0.1 -1e+16 1e+16 1e-16 -1e+16 1e+16 1e-16 0.1 0.1 -1e+16 0.1 -1.0 -1e+16 3.0 1.0 1e+16 -1.0 1e+16 -1e+16 3.0 3.0 1.0 3.0 1e-16 -1e+16 1.0 3.0 -1.0 -1e+16 -1e+16 0.1 0.1 -1.0 1e+16 -1e+16 1.0 1.0 0.1 -1e+16 0.1 1e+16 1e+16 1e+16 -1e+16 -1.0 3.0 0.1 0.1 3.0 0.1 1e-16 0.1 1.0 -1.0 1.0 1e+16 1e+16 -1.0 1e-16 1e-16 1e-16 -1e+16 1e+16 1.0 3.0 -1e+16 1e-16 -1e+16 0.1 1e-16 1.0 0.1 3.0 1.0 1e-16 1.0 0.1 0.1 1e-16 1e+16 1e+16 0.1 1e-16 0.1 -1.0 1e-16 3.0 -1.0 3.0 3.0 3.0 1e+16 -1.0 0.1 -1e+16 3.0 1e+16 1e-16 0.1 -1e+16 3.0 3.0 1e+16 1e+16 3.0 1.0 0.1 1e+16 3.0 3.0 3.0 1e+16 1e-16 1.0 0.1 3.0 -1.0 1e-16 3.0 -1e+16 0.1 0.1 0.1 -1.0 1e-16 1e+16 3.0 1.0 1e+16 1e+16 -1e+16 0.1 0.1 -1.0 3.0 3.0 1e-16 0.1 1.0 -1.0 0.1 1e-16 1.0 -1.0 3.0 1.0 1e+16 3.0 1e-16 1e+16 0.1 -1e+16 -1e+16 1e-16 -1.0 1e-16 -1.0 1e-16 1e+16 1e+16 3.0 1e+16 0.1 -1e+16 1.0 1e-16 1e+16 1e-16 1e+16 0.1 3.0 1e+16 1e+16 3.0 1e-16 -1.0 -1.0 1e+16 1e+16 -1.0 0.1 1e-16 1.0 1e+16 1e+16 -1.0 1e+16 1.0 3.0 3.0 -1.0 -1.0 -1e+16 -1e+16 3.0 1e+16 -1e+16 1e+16 0.1 1e-16 0.1 3.0 1e-16 3.0 -1e+16 1.0 1.0 -1e+16 -1.0 0.1 3.0 -1e+16 -1e+16 1.0 1.0 -1.0 1.0 -1e+16 -1e+16 -1e+16 1e-16 0.1 0.1 -1e+16 -1e+16 3.0 1e+16 1e-16 -1.0 1.0 3.0 1e+16 1e-16 -1e+16 3.0 1e-16 1e-16 0.1 3.0 0.1 1.0 1e+16 1e+16 -1e+16 0.1 3.0 1.0 -1.0 -1e+16 -1e+16 -1.0 1e-16 3.0 1.0 1e+16 -1e+16 3.0 1.0 1e-16 1e+16]` | `7.000000000000002e+32` | `6.999999999999999e+32` | `7.000000000000002e+32` | Alisti |
| `[0.1 3.0 3.0 1.0 1e-16 -1e+16 -1.0 -1.0 1e-16 1e-16 0.1 1e+16 1.0 1.0 3.0 1e+16 1e-16 -1e+16 3.0 -1e+16 0.1 -1e+16 -1e+16 1e+16 3.0 1.0 -1.0 -1e+16 0.1 -1e+16 0.1 1e+16 -1e+16 1e+16 1e-16 -1e+16 -1.0 1e+16 3.0 -1.0 1e+16 -1.0 0.1 1.0 -1e+16 1.0 1e+16 3.0 -1e+16 1.0 3.0 1.0 1.0 -1e+16 1.0 -1.0 3.0 0.1 1.0 1e+16 0.1 3.0 1e+16 1.0 1e-16 0.1 -1.0 3.0 1e+16 0.1 -1e+16 3.0 -1.0 3.0 1.0 1e-16 -1e+16 3.0 1e+16 3.0 0.1 0.1 -1.0 0.1 3.0 1e-16 3.0 1e+16 1.0 3.0 -1e+16 0.1 1e-16 1e+16 -1.0 -1.0 0.1 3.0 3.0 3.0]` | `[0.1 1.0 -1.0 3.0 -1e+16 -1e+16 -1e+16 3.0 -1.0 1.0 3.0 0.1 1e+16 3.0 -1e+16 -1e+16 1e-16 1.0 -1e+16 0.1 3.0 1e+16 1.0 0.1 0.1 1e-16 1e+16 1.0 -1.0 -1.0 -1.0 -1e+16 1e-16 0.1 1e-16 -1.0 1e+16 1e-16 -1e+16 -1.0 -1.0 -1.0 1e+16 1e+16 1.0 0.1 1.0 0.1 1.0 -1.0 1.0 1.0 1e+16 1e+16 1e+16 0.1 1.0 1e-16 -1e+16 0.1 1.0 0.1 1e+16 -1e+16 1e-16 -1e+16 1e-16 1.0 3.0 1.0 -1e+16 -1e+16 1.0 1.0 -1e+16 3.0 0.1 -1.0 1.0 1e+16 1e+16 3.0 3.0 -1e+16 -1.0 0.1 1e-16 0.1 1.0 -1e+16 0.1 1e+16 1e+16 0.1 1e-16 1e+16 1e-16 1e-16 1e-16 -1e+16]` | `-1.0000000000000015e+32` | `-1.000000000000001e+32` | `-1.0000000000000015e+32` | Alisti |
| `[-1e+16 -1e+16 1.0 3.0 3.0 1.0 -1e+16 3.0 1.0 3.0 3.0 0.1 0.1 3.0 -1.0 1.0 -1.0 -1e+16 1e-16 1.0 0.1 -1.0 1e+16 0.1 0.1 -1.0 1e-16 -1.0 1e+16 -1.0 -1.0 1e-16 1e+16 3.0 1e+16 0.1 0.1 -1e+16 1e+16 1.0 3.0 3.0 -1.0 1e+16 1.0 -1.0 1e-16 1e+16 1e+16 -1.0 1e+16 1e+16 3.0 1e-16 1e-16 0.1 1.0 1e+16 1e+16 1e-16 1.0 -1.0 3.0 1e-16 -1e+16 1e+16 3.0 3.0 0.1 1.0 0.1 1.0 0.1 0.1 -1.0 -1e+16 1e+16 3.0 1.0 -1.0 3.0 -1.0 1.0 1e+16 1e-16 -1e+16 1.0 -1.0 1e+16 -1.0 -1e+16 3.0 -1.0 0.1 1e+16 3.0 0.1 0.1 -1.0 1e+16 1e-16 1.0 3.0 3.0 -1e+16 -1e+16 -1e+16 1e-16 0.1 -1e+16 0.1 -1.0 0.1 -1.0 1.0 0.1 3.0 0.1 1.0 1.0 0.1 0.1 1e-16 1.0 3.0 3.0 0.1 1e+16 3.0 3.0 1.0 -1.0 0.1 3.0 -1.0 -1.0 1.0 1.0 -1.0 -1.0 1.0 3.0 -1.0 -1.0 -1e+16 1e-16 3.0 1e+16 1e+16 0.1 1e+16 1e-16 -1.0 1.0 1.0 1e-16 1e-16 1e-16 3.0 1e-16 0.1 -1e+16 -1.0 1e-16 0.1 3.0 1e+16 1e-16 1.0 0.1 1.0 0.1 1e+16 3.0 1e-16 0.1 1e-16 1e+16 -1.0 1e+16 1e-16 1e+16 1e-16 1e+16 3.0 0.1 1.0 0.1 1e+16 -1e+16 3.0 3.0 -1.0 3.0 1e-16 -1.0 3.0 3.0 1.0 -1e+16 1e+16 1e+16 1.0 3.0 -1.0 1.0 1.0 1.0 -1.0 1e+16 1e-16 1e+16 1.0 1e-16 1.0 -1e+16 1e+16 -1e+16 1.0 1e-16 0.1 -1e+16 1.0 0.1 1.0 1e+16 -1.0 -1.0 -1e+16 1e-16 1.0 -1.0 1e-16 -1e+16 1e+16 3.0 1.0 3.0 0.1 3.0 -1.0 -1e+16 1.0 3.0 3.0 1.0 0.1 1e-16 1.0 1e-16 1e-16 -1.0 0.1 -1e+16 1e+16 -1.0 3.0 -1e+16 1e-16 1e+16 -1e+16 3.0 0.1 3.0 -1e+16 -1e+16 -1.0 1e+16 3.0 0.1 1.0 1e+16 3.0 1e+16 1.0 -1e+16 3.0 1e+16 3.0 0.1 1e+16 -1.0 1e-16 1.0 1e-16 0.1 -1e+16 -1.0 1e+16 1e-16 1e+16 1e+16 0.1 0.1 0.1 -1.0 1e+16 -1.0 -1e+16 1e-16 -1e+16 -1e+16 0.1 0.1 1e-16 1e-16 1e+16 1.0 1e+16 3.0 -1e+16 1e+16 1e+16 1.0 -1e+16 1.0 -1e+16 1e-16 1e-16 0.1 -1e+16 0.1 -1e+16 -1e+16 3.0 -1e+16 -1.0 -1.0 1.0 1e+16 3.0 -1.0 -1.0 3.0 1e-16 1e+16 1e+16 1.0 -1.0 -1.0 -1.0 1.0 -1.0 3.0 1.0 0.1 -1e+16 3.0 1e+16 -1e+16 -1.0 3.0 3.0 -1e+16 3.0 1e+16 -1.0 -1.0 1e-16 1e+16 -1e+16 0.1 -1e+16 1.0 3.0 0.1 1.0 1.0 1e+16 -1e+16 1e+16 -1.0 -1e+16 3.0 -1.0 3.0 1.0 1e+16 -1.0 -1e+16 1e+16 3.0 1.0 0.1 1.0 1.0 1e-16 3.0 1e+16 1e+16 -1e+16 1e+16 -1e+16 0.1 1e+16 1.0 1e+16 0.1 3.0 0.1 1e+16 1.0 -1e+16 3.0 1.0 0.1 0.1 -1e+16 3.0 1e-16 3.0 0.1 1e+16 1e-16 3.0 3.0 1e-16 1e+16 0.1 -1e+16 3.0 -1e+16 -1.0 1.0 1e-16 1e+16 -1e+16 1e-16 -1e+16 -1e+16 1e+16 0.1 0.1 1e-16 -1.0 -1e+16 1e+16 1.0 1e-16 3.0 -1.0 -1.0 1.0 -1.0 1.0 3.0 1e-16 -1.0 -1.0 -1e+16 -1.0 1e-16 1e+16 0.1 0.1 1e-16 0.1 -1e+16 1.0 -1.0 1.0 1e-16 1e-16 0.1 0.1 -1e+16 3.0 -1e+16 1.0 0.1 0.1 3.0 1e+16 1.0 1e-16 1.0 -1.0 -1.0 1e-16 1e+16 1e+16 1e-16 1.0 -1e+16 -1.0 -1.0 1.0 -1e+16 1e+16 3.0 1e+16 1.0 -1e+16 0.1 3.0 1e+16 -1.0 -1e+16 3.0 3.0 1e+16 -1.0 3.0 -1.0 3.0 1.0 1.0 -1e+16 -1.0 -1.0 1e-16 0.1 -1e+16 0.1 -1.0 3.0 -1.0 1e+16 -1e+16 0.1 1e-16 3.0 1e+16 1e+16 1e+16 -1.0 1e+16 1e+16 0.1 0.1 -1.0 0.1 1e-16 1e-16 1e-16 3.0 3.0 3.0 -1.0 1e-16 0.1 0.1 1e-16 1.0 -1.0 3.0 1e+16 1e-16 -1e+16 -1e+16 -1.0 -1.0 -1.0 3.0 1e-16 -1e+16 -1e+16 -1e+16 0.1 3.0 3.0 1.0 0.1 1e+16 1e+16 -1.0 1e-16 -1.0 -1e+16 0.1 -1.0 -1e+16 -1.0 1e-16 -1e+16 1.0 3.0 3.0 1.0 3.0 1e+16 1e+16 3.0 -1e+16 -1e+16 3.0 1e+16 1e+16 3.0 3.0 3.0 3.0 -1e+16 1e+16 0.1 1e+16 1e-16 1e+16 1e-16 1.0 0.1 0.1 -1e+16 -1.0 3.0 1.0 3.0 1e-16 0.1 -1e+16 1e-16 1e+16 1e+16 1.0 1e-16 0.1 -1.0 -1.0 1e+16 -1e+16 0.1 1e-16 1.0 1e-16 1.0 -1.0 1.0 1e-16 0.1 -1.0 1.0 3.0 1e-16 1e+16 -1.0 -1e+16 -1.0 -1.0 3.0 1e+16 0.1 3.0 0.1 -1e+16 1e+16 3.0 1.0 1e-16 1e-16 0.1 1.0 3.0 3.0 -1.0 3.0 1e+16 0.1 1.0 3.0 0.1 1.0 1.0 -1e+16 3.0 -1e+16 1e-16 -1e+16 1.0 1e-16 1.0 1e+16 1e+16 -1.0 1e-16 3.0 1e+16 1e-16 1e-16 0.1 -1.0 1e+16 -1e+16 1.0 3.0 1e-16 3.0 0.1 1.0 1e-16 3.0 1e-16 0.1 3.0 3.0 1.0 1e+16 3.0 -1e+16 1e-16 -1.0 -1e+16 1e+16 -1.0 1.0 1e-16 -1e+16 -1.0 1e-16 -1e+16 1e-16 1.0 1e-16 -1e+16 -1e+16 1e-16 -1e+16 1.0 1e+16 0.1 1e+16 -1e+16 3.0 -1e+16 1e-16 -1e+16 3.0 -1e+16 1e+16 -1.0 1.0 1.0 -1.0 1e+16 1.0 3.0 1e+16 1.0 1.0 3.0 1e-16 1.0 -1.0 -1.0 -1.0 -1e+16 1.0 1e+16 -1.0 1.0 1e-16 -1.0 1.0 1.0 3.0 1.0 3.0 0.1 1e-16 0.1 -1e+16 1e+16 1.0 -1e+16 1.0 3.0 -1e+16 3.0 1.0 0.1 0.1 1e-16 1e+16 1.0 0.1 -1e+16 1e+16 0.1 -1e+16 1e+16 -1.0 0.1 1e-16 -1.0 1.0 -1e+16 1e-16 -1.0 1.0 0.1 1e+16 -1.0 0.1 1e-16 1e-16 1e-16 3.0 0.1 1e+16 -1e+16 1.0 1e+16 1.0 -1.0 1.0 3.0 -1.0 -1e+16 1e-16 0.1 1e-16 1e+16 1e-16 1e-16 1.0 0.1 -1e+16 1.0 1e+16 -1e+16 -1.0 1e+16 1e-16 3.0 1e+16 -1.0 -1.0 -1.0 1.0 1.0 -1e+16 0.1 1e-16 1.0 1e+16 1.0 1e+16 -1e+16 -1.0 3.0 1e+16 0.1 1e+16 1e-16 0.1 1e+16 1e+16 1e-16 1.0 1e+16 -1.0 1e-16 -1.0 1.0 -1.0 3.0 -1.0 -1.0 1.0 -1.0 1e+16 3.0 -1.0 1.0 1e+16 0.1 1e-16 3.0 1.0 -1e+16 0.1 1.0 3.0 -1e+16 1e-16 -1e+16 1e+16 1.0 1e+16 -1e+16 0.1 1.0 1e+16 -1e+16 1.0 3.0 0.1 -1e+16 -1e+16 1e-16 1e-16 0.1 1e-16 3.0 0.1 -1e+16 1e-16 0.1 -1.0 1e-16 1.0 -1.0 0.1 1.0 3.0 3.0 1.0 1e-16 1.0 1e-16 1.0 1e-16 3.0 1e+16 -1.0 -1e+16 -1.0 1.0 3.0 1e+16 -1.0 1e+16 0.1 3.0 -1.0 1e+16 1.0 3.0 -1e+16 1e+16 3.0 -1.0 -1e+16 3.0 0.1 1e-16 0.1 -1e+16 1.0 3.0 3.0 -1.0 1e-16 -1e+16 0.1 0.1 1e+16 -1e+16 1e+16 1e+16 -1.0 1e-16 1e-16 1.0 -1.0 -1e+16 0.1 1.0 -1e+16 -1e+16 1e-16 1e-16 -1e+16 -1e+16 3.0 -1e+16 3.0 1e-16 1.0 0.1 3.0 1e+16 3.0 -1e+16 1e+16 -1.0 0.1 1.0 1e+16 1.0 -1e+16 3.0 1e-16 3.0 -1e+16 -1.0 1e+16 0.1 1e+16 3.0 -1e+16 -1e+16 1.0 0.1 1e+16 1e+16 -1.0 1.0 1e-16 1.0 1e-16]` | `[1e+16 1e+16 -1e+16 1.0 0.1 3.0 -1e+16 3.0 0.1 1e+16 3.0 1e-16 1e-16 1e+16 1e+16 -1.0 1e-16 1e+16 3.0 3.0 1e-16 1e+16 1.0 1.0 -1.0 0.1 0.1 0.1 -1.0 1.0 -1e+16 -1.0 1e+16 1.0 1.0 1.0 1e+16 0.1 -1.0 0.1 -1e+16 1e-16 1e+16 1e+16 1.0 1.0 1e-16 3.0 0.1 3.0 -1.0 0.1 1e-16 3.0 -1e+16 3.0 1e-16 3.0 1.0 3.0 1.0 3.0 1e-16 1e-16 -1e+16 1e+16 3.0 1e-16 0.1 1e-16 1.0 3.0 3.0 3.0 1.0 0.1 -1e+16 -1.0 -1e+16 1e+16 -1.0 1e+16 0.1 0.1 1e+16 1.0 1.0 -1e+16 1e+16 1.0 0.1 1e-16 1.0 1e-16 0.1 1.0 3.0 0.1 1e-16 3.0 1e+16 -1e+16 -1e+16 1.0 3.0 3.0 1e+16 -1.0 1e-16 -1e+16 1e-16 3.0 1e-16 1e-16 -1.0 1e+16 -1e+16 0.1 -1e+16 1e-16 1.0 1.0 -1e+16 -1.0 -1.0 1e+16 3.0 -1e+16 -1e+16 0.1 1e-16 3.0 3.0 -1.0 0.1 1e+16 1e+16 1e+16 -1.0 1e-16 1.0 -1.0 1e-16 -1e+16 1e-16 3.0 1e+16 1.0 1.0 -1.0 0.1 1.0 3.0 1.0 -1.0 1.0 -1e+16 1e+16 1e+16 3.0 -1e+16 1e+16 1e+16 1e+16 1.0 1e-16 -1e+16 3.0 1.0 1e-16 0.1 1e-16 0.1 3.0 0.1 0.1 1e+16 0.1 1.0 1e+16 1e-16 3.0 3.0 -1e+16 1e+16 -1.0 1e+16 -1e+16 -1.0 -1.0 -1e+16 1e+16 1e+16 1e-16 1e-16 1e+16 1e+16 1e+16 0.1 -1.0 1e+16 3.0 1.0 -1.0 0.1 1e-16 -1.0 3.0 1e-16 -1.0 -1e+16 -1.0 1e-16 3.0 1e+16 -1.0 0.1 3.0 1e-16 1.0 -1e+16 1e-16 -1.0 3.0 -1e+16 3.0 3.0 0.1 1.0 1e+16 1e-16 1.0 3.0 1.0 -1e+16 3.0 1e-16 -1.0 1e+16 1e-16 0.1 1.0 0.1 1e+16 -1e+16 1.0 -1.0 -1.0 -1.0 -1e+16 -1e+16 1e-16 1e+16 1e-16 0.1 -1.0 1e+16 -1.0 0.1 0.1 -1.0 1e+16 -1.0 -1e+16 -1.0 3.0 0.1 3.0 1e+16 1.0 0.1 1e+16 1e-16 3.0 1.0 -1.0 1e-16 1e+16 1e+16 1e-16 1e+16 1e+16 3.0 -1e+16 -1.0 1e-16 0.1 1e+16 -1e+16 -1e+16 1e-16 0.1 1.0 1.0 3.0 1.0 1.0 -1.0 0.1 -1e+16 1e-16 0.1 0.1 1e-16 -1e+16 1.0 -1.0 1e+16 0.1 0.1 -1e+16 1e-16 1.0 -1.0 -1.0 1.0 1e+16 -1e+16 -1e+16 1e+16 3.0 3.0 -1.0 1e-16 3.0 0.1 -1e+16 1e-16 -1.0 1e+16 -1.0 -1.0 3.0 1.0 0.1 0.1 0.1 1e+16 1e+16 -1.0 0.1 3.0 1e+16 1e-16 -1e+16 -1e+16 1e-16 -1e+16 0.1 1e-16 1e-16 1.0 -1e+16 1e-16 1e+16 1e+16 3.0 0.1 0.1 -1.0 1e+16 3.0 1e+16 -1.0 -1e+16 0.1 1e-16 0.1 1e+16 3.0 -1.0 1e+16 1e+16 1e-16 -1.0 1e+16 -1.0 -1e+16 1e-16 1.0 1e+16 -1e+16 1.0 1.0 3.0 1.0 1e-16 3.0 -1e+16 0.1 0.1 -1.0 1e-16 3.0 -1e+16 -1e+16 3.0 1.0 -1e+16 1e+16 -1e+16 -1e+16 3.0 -1e+16 0.1 1e-16 0.1 0.1 -1.0 -1e+16 -1.0 1e+16 -1e+16 3.0 1e-16 -1e+16 0.1 3.0 -1e+16 -1.0 -1e+16 1.0 3.0 3.0 1e+16 1e-16 3.0 1.0 3.0 -1e+16 1.0 0.1 1e-16 1.0 1.0 1e+16 0.1 -1.0 -1.0 1.0 1.0 1.0 1e-16 1e-16 1.0 -1e+16 1.0 1e-16 1.0 1e-16 -1.0 -1e+16 -1.0 -1.0 1e-16 1e-16 1e-16 0.1 1e-16 1e+16 -1.0 1e+16 3.0 -1.0 1e+16 1e-16 -1e+16 3.0 1.0 1.0 1.0 -1.0 1e+16 1e-16 -1.0 -1e+16 -1.0 1e+16 1e+16 -1e+16 3.0 1e+16 3.0 -1e+16 1e-16 3.0 -1.0 0.1 1e+16 -1.0 0.1 -1e+16 3.0 1e+16 1.0 1.0 1e-16 1.0 1e-16 -1e+16 3.0 -1e+16 3.0 -1.0 1.0 1e-16 1e+16 0.1 -1e+16 -1e+16 1e-16 1.0 0.1 1e-16 -1e+16 3.0 -1.0 1e-16 -1e+16 -1.0 -1e+16 3.0 1e-16 1e-16 -1.0 0.1 1e-16 -1.0 3.0 1.0 1e-16 0.1 1e+16 1e+16 1e+16 -1.0 -1.0 1e+16 -1.0 -1.0 -1.0 -1.0 -1e+16 -1e+16 1e+16 1e+16 1.0 1e+16 1.0 3.0 -1e+16 1e-16 1e+16 1.0 -1.0 -1.0 1e+16 1.0 -1.0 0.1 1.0 1.0 -1.0 1e-16 1.0 0.1 1e-16 3.0 -1e+16 1e-16 1e-16 1.0 0.1 1.0 3.0 -1.0 1e-16 1e-16 1e+16 1.0 -1.0 -1.0 0.1 1e+16 1.0 -1.0 0.1 1e-16 3.0 3.0 -1e+16 -1.0 0.1 1e+16 -1.0 1.0 -1e+16 -1e+16 -1e+16 1.0 -1e+16 -1e+16 3.0 1.0 1.0 1e-16 1e+16 1.0 0.1 1e+16 0.1 -1e+16 0.1 1e-16 3.0 3.0 3.0 3.0 1e+16 1.0 1e+16 0.1 0.1 0.1 1.0 1e+16 -1.0 -1e+16 3.0 1.0 1e+16 -1e+16 0.1 -1e+16 -1e+16 1e+16 3.0 1e+16 -1e+16 -1.0 1e-16 1e+16 0.1 3.0 0.1 3.0 0.1 1.0 1e+16 3.0 3.0 0.1 -1e+16 3.0 -1.0 3.0 1e+16 0.1 1e+16 1e-16 1e+16 3.0 3.0 3.0 1e-16 1e-16 1e-16 3.0 1e-16 1e-16 -1.0 -1.0 0.1 3.0 -1e+16 0.1 3.0 -1.0 1e+16 -1.0 -1.0 -1e+16 1.0 1e-16 3.0 1.0 0.1 3.0 -1e+16 3.0 1.0 -1.0 -1e+16 1e-16 -1e+16 -1e+16 1e+16 1.0 1e+16 1.0 -1e+16 1.0 -1e+16 3.0 1.0 -1e+16 1e+16 1.0 -1.0 3.0 1e-16 -1.0 0.1 0.1 1e+16 3.0 0.1 1.0 -1.0 0.1 3.0 1.0 -1.0 3.0 1e+16 -1e+16 -1e+16 0.1 1e-16 0.1 0.1 1e-16 1e-16 -1e+16 1e+16 1.0 1.0 1e+16 -1.0 -1e+16 0.1 1.0 1e-16 1e+16 -1e+16 0.1 -1.0 1e+16 1e-16 1e-16 1.0 1.0 -1.0 3.0 -1.0 1e-16 1.0 3.0 1e-16 0.1 1e+16 0.1 1.0 3.0 -1e+16 1e+16 -1e+16 1.0 1.0 3.0 0.1 0.1 1e-16 3.0 1e-16 3.0 3.0 1.0 3.0 0.1 0.1 1e+16 1e+16 -1.0 -1.0 1e-16 -1e+16 1e-16 -1e+16 -1.0 0.1 -1.0 3.0 -1.0 3.0 -1.0 0.1 1e+16 -1e+16 -1e+16 1e-16 1.0 -1.0 -1e+16 -1e+16 1e-16 1e+16 -1e+16 1e-16 -1e+16 1e+16 -1e+16 0.1 0.1 1e-16 1.0 0.1 1.0 0.1 3.0 1.0 3.0 3.0 -1e+16 -1e+16 -1e+16 -1e+16 1.0 1.0 3.0 -1.0 3.0 3.0 1.0 1e+16 0.1 1e-16 -1.0 1.0 -1e+16 0.1 -1e+16 -1.0 -1.0 1.0 1e-16 1.0 -1e+16 3.0 -1e+16 3.0 1e-16 1e+16 1e-16 0.1 -1e+16 0.1 1e-16 0.1 1e-16 1e+16 -1e+16 -1e+16 -1.0 1e+16 1e+16 1e+16 3.0 0.1 1e-16 1.0 1e-16 -1e+16 1e-16 3.0 -1.0 1e-16 1e-16 1.0 1e-16 1e+16 -1.0 -1.0 -1e+16 -1e+16 1.0 -1.0 -1e+16 1.0 1e+16 1e+16 1.0 1.0 1.0 -1e+16 -1.0 1e-16 -1.0 0.1 1e-16 3.0 1e+16 -1e+16 1e-16 -1.0 -1.0 3.0 -1.0 0.1 0.1 -1e+16 0.1 3.0 -1e+16 -1.0 3.0 1e+16 3.0 3.0 1.0 -1.0 0.1 -1.0 -1e+16 1.0 3.0 -1.0 0.1 0.1 1.0 0.1 1.0 0.1 1e+16 1.0 1e-16 1e+16 -1.0 -1e+16 1e-16 -1.0 1e+16 1.0 0.1 -1e+16 1.0 1.0 3.0 1.0 -1.0 1.0 1e-16 1.0 -1.0 -1.0 3.0 1e-16 -1e+16 1e+16 3.0 -1e+16 1.0 1e-16 1e-16 -1e+16 -1.0 3.0 1e+16 1.0 1e+16 0.1 0.1 1e-16 1.0 1e-16 3.0 1e+16 0.1 1e+16 -1e+16 1.0 0.1 3.0 3.0 -1e+16 0.1 -1.0 3.0 0.1 -1e+16 1.0 3.0 1e-16 1e+16 1.0 1e+16 0.1 3.0 1.0 -1.0]` | `3.999999999999997e+32` | `3.999999999999996e+32` | `3.999999999999997e+32` | Alisti |
| `[0.1 1.0 -1e+16 1e+16 1e+16 1e-16 3.0 -1e+16 1.0 1e+16 1.0 1e+16 3.0 1e+16 3.0 0.1 -1e+16 1.0 -1.0 1.0 1.0 1e-16 1e-16 0.1 1e-16 0.1 3.0 -1.0 1e-16 -1e+16 -1.0 -1.0 1.0 -1.0 1.0 3.0 -1.0 1e-16 1e-16 3.0 0.1 3.0 3.0 1e-16 3.0 1.0 -1.0 1.0 1e+16 0.1 1e-16 -1e+16 0.1 1.0 3.0 1.0 -1e+16 0.1 1e-16 3.0 0.1 1.0 1e-16 0.1 1e+16 1e-16 1e-16 3.0 3.0 1.0 0.1 1e-16 3.0 -1.0 -1e+16 1.0 -1.0 3.0 1e+16 0.1 1e+16 -1.0 1e-16 3.0 1.0 1.0 0.1 -1e+16 0.1 0.1 1.0 1e-16 -1.0 0.1 1e-16 -1.0 1.0 0.1 -1e+16 -1e+16]` | `[1e-16 1.0 1e+16 -1.0 1e+16 -1e+16 -1e+16 1e+16 -1.0 -1e+16 1.0 -1.0 0.1 -1e+16 3.0 1e-16 -1.0 1e-16 0.1 1e+16 0.1 3.0 1.0 -1e+16 1e+16 0.1 3.0 -1.0 3.0 1e-16 1e+16 1e-16 0.1 1.0 -1.0 1.0 0.1 1.0 1e+16 -1e+16 0.1 1e+16 1e-16 -1.0 0.1 3.0 3.0 1.0 1.0 1e+16 3.0 1.0 3.0 3.0 0.1 1e-16 1.0 3.0 3.0 -1.0 0.1 1.0 0.1 -1.0 -1e+16 0.1 3.0 0.1 -1.0 -1.0 -1e+16 1e+16 1.0 1.0 1e+16 1e-16 1.0 -1e+16 3.0 1e+16 0.1 -1.0 1.0 -1.0 3.0 1e+16 1e+16 3.0 1e+16 3.0 1.0 1.0 -1e+16 -1.0 -1.0 -1.0 3.0 1.0 0.1 -1.0]` | `-5.0000000000000004e+32` | `-5.000000000000001e+32` | `-5.0000000000000004e+32` | Alisti |
| `[-1e+16 1e-16 3.0 1e-16 3.0 -1.0 1.0 -1.0 1.0 3.0 -1.0 3.0 1e+16 1.0 1.0 0.1 -1e+16 1e+16 0.1 0.1 1.0 1.0 1.0 3.0 0.1 1.0 -1e+16 -1e+16 1e-16 -1e+16 -1.0 1e+16 1.0 -1.0 1e+16 1e-16 1e+16 1.0 1e-16 1.0 -1.0 1e-16 0.1 -1.0 3.0 -1e+16 1e-16 3.0 -1e+16 3.0]` | `[-1e+16 0.1 0.1 1e-16 1e-16 -1e+16 0.1 -1.0 1.0 1.0 1e+16 0.1 -1e+16 -1e+16 1e-16 -1e+16 -1.0 1.0 1e+16 0.1 1e+16 3.0 3.0 1e+16 1e+16 -1e+16 0.1 0.1 1e-16 3.0 -1e+16 1e-16 3.0 1e+16 1e+16 3.0 0.1 3.0 1e+16 1e+16 1e-16 0.1 1e+16 -1.0 3.0 3.0 1.0 0.1 1.0 -1.0]` | `9.999999999999999e+31` | `1e+32` | `9.999999999999999e+31` | Alisti |
| `[1.0 1.0 0.1 1e+16 3.0 -1e+16 0.1 -1.0 1e+16 1e-16 1e-16 3.0 1.0 1e+16 -1.0 3.0 -1.0 0.1 1e-16 -1e+16 1e+16 1e-16 -1.0 3.0 -1.0 0.1 -1e+16 -1e+16 1.0 -1e+16 1e-16 1e-16 0.1 0.1 -1e+16 1e+16 -1e+16 3.0 1e+16 3.0 1e-16 1e-16 -1.0 3.0 -1.0 -1.0 -1.0 1.0 1.0 3.0]` | `[1e-16 1e-16 1.0 -1e+16 3.0 1.0 1e+16 -1.0 -1.0 3.0 1e+16 1e+16 1e+16 1e-16 3.0 1e-16 0.1 0.1 1e-16 1e+16 1.0 -1e+16 0.1 -1e+16 -1e+16 0.1 -1e+16 1.0 1.0 -1.0 1e+16 0.1 0.1 -1e+16 1e+16 1e+16 1.0 1e-16 3.0 3.0 1e-16 1.0 -1.0 -1e+16 0.1 3.0 -1.0 3.0 -1.0 1e-16]` | `-1e+32` | `-9.999999999999999e+31` | `-1e+32` | Alisti |
| `[0.1 -1e+16 -1.0 1e-16 3.0 3.0 0.1 1.0 -1e+16 1e-16 -1e+16 1.0 1e+16 -1e+16 3.0 1e+16 3.0 1e-16 1e-16 -1e+16 1e-16 1e-16 1e-16 1.0 3.0 1e-16 1e-16 1.0 3.0 3.0 -1e+16 -1e+16 1e-16 0.1 0.1 -1e+16 -1.0 -1e+16 -1e+16 1e+16 1e+16 1.0 1e-16 3.0 0.1 1e-16 1.0 3.0 0.1 1.0 -1e+16 1.0 -1.0 1.0 1.0 1e+16 -1.0 1e+16 1e+16 -1e+16 -1.0 -1e+16 3.0 -1e+16 -1e+16 1e-16 -1e+16 -1.0 -1e+16 0.1 -1e+16 3.0 0.1 1e-16 1.0 1e-16 1.0 1.0 0.1 1e-16 1.0 3.0 1.0 0.1 0.1 1.0 3.0 -1.0 3.0 -1e+16 1e+16 -1.0 -1.0 -1e+16 -1.0 1e+16 1e-16 1e+16 1e-16 0.1]` | `[-1.0 1e+16 1e+16 -1.0 -1e+16 0.1 0.1 1e-16 1e+16 -1e+16 3.0 1e+16 0.1 -1.0 1e-16 1e+16 1.0 3.0 -1.0 0.1 3.0 1e+16 0.1 -1.0 -1e+16 -1e+16 1.0 1e-16 -1.0 0.1 1e-16 0.1 3.0 -1.0 3.0 -1.0 -1e+16 3.0 1e+16 1.0 -1e+16 -1e+16 3.0 3.0 0.1 1.0 1e+16 1e-16 0.1 1e+16 -1.0 -1.0 1e+16 1e-16 -1.0 1e+16 1.0 1e-16 1.0 1.0 -1.0 -1.0 0.1 3.0 -1.0 -1.0 1e+16 1e-16 3.0 0.1 0.1 1e+16 3.0 1e+16 -1.0 1e+16 0.1 3.0 -1.0 1e+16 -1e+16 1.0 1e-16 -1e+16 0.1 3.0 1e-16 -1e+16 3.0 3.0 1e-16 1e-16 0.1 1.0 1e+16 1e-16 1.0 1e-16 -1e+16 1e+16]` | `-3.0000000000000014e+32` | `-3.000000000000001e+32` | `-3.0000000000000014e+32` | Alisti |
| `[1.0 1.0 1e-16 -1.0 -1e+16 -1e+16 -1.0 1.0 1e+16 3.0 1e+16 1.0 3.0 -1e+16 1e+16 3.0 0.1 -1.0 -1e+16 1.0 1e-16 -1.0 1e-16 1e-16 3.0 3.0 1e+16 -1.0 -1.0 1.0 1e+16 1e-16 1.0 0.1 3.0 -1e+16 -1.0 -1.0 -1e+16 1e+16 1e+16 -1.0 -1e+16 3.0 1e-16 3.0 1e-16 1e-16 -1.0 -1e+16 -1.0 0.1 1e+16 0.1 1e-16 -1e+16 1.0 0.1 -1.0 1e+16 1.0 1e-16 1e-16 -1e+16 -1e+16 0.1 1e-16 1e-16 -1.0 -1e+16 1e+16 0.1 0.1 0.1 -1e+16 3.0 1e+16 -1e+16 1e+16 -1e+16 3.0 3.0 1.0 1e-16 3.0 3.0 1e-16 1.0 -1e+16 1.0 3.0 1e+16 1e+16 1.0 1.0 1e+16 3.0 1e-16 0.1 0.1]` | `[1e+16 -1.0 1.0 3.0 1e-16 1.0 3.0 -1.0 1.0 1.0 -1.0 1e-16 3.0 -1e+16 3.0 -1.0 -1e+16 -1.0 -1e+16 1e-16 1e-16 3.0 -1e+16 -1e+16 3.0 -1.0 0.1 1e+16 1e+16 3.0 1e-16 1e+16 1e+16 1e+16 1e+16 0.1 -1.0 1.0 1.0 3.0 0.1 0.1 1.0 0.1 1.0 3.0 -1e+16 0.1 -1.0 0.1 1e+16 0.1 3.0 -1e+16 -1e+16 -1.0 1e+16 -1.0 -1.0 -1.0 -1e+16 1.0 -1e+16 3.0 -1e+16 3.0 1.0 3.0 3.0 1e+16 -1e+16 0.1 1e-16 1e+16 -1e+16 1e-16 -1e+16 1e-16 1e+16 1e-16 -1.0 1.0 -1e+16 1e-16 1e-16 1e-16 0.1 1e+16 1e+16 1e-16 -1e+16 3.0 3.0 1.0 -1e+16 -1.0 -1e+16 -1.0 3.0 1e+16]` | `1.0000000000000002e+32` | `1.0000000000000006e+32` | `1.0000000000000002e+32` | Alisti |
| `[1.0 -1.0 3.0 1e+16 1e-16 -1e+16 -1e+16 -1.0 -1.0 0.1 1.0 1e+16 0.1 1.0 0.1 1.0 1e+16 1.0 -1.0 3.0 1e+16 1e+16 1.0 1.0 3.0 -1e+16 3.0 1.0 3.0 1e+16 -1e+16 -1.0 1e+16 3.0 0.1 1e-16 1e+16 1e-16 -1.0 3.0 1e+16 1.0 1e+16 1.0 1e+16 -1e+16 1e-16 -1.0 3.0 -1e+16 3.0 1e-16 -1.0 0.1 1e-16 3.0 3.0 3.0 1e+16 1e-16 -1e+16 1e+16 3.0 0.1 -1.0 -1e+16 1e+16 0.1 1e-16 0.1 -1e+16 1e-16 1.0 -1e+16 3.0 3.0 -1e+16 0.1 0.1 0.1 3.0 -1e+16 3.0 1.0 3.0 -1e+16 3.0 -1e+16 3.0 -1e+16 -1.0 0.1 1e-16 0.1 0.1 -1.0 -1.0 -1.0 0.1 0.1 -1.0 -1e+16 -1.0 1e+16 1.0 1.0 1.0 1e+16 1e-16 1.0 -1e+16 1e-16 1.0 0.1 1e+16 3.0 1.0 3.0 1e-16 0.1 0.1 -1.0 1e-16 1e-16 1e+16 1e+16 -1e+16 0.1 1.0 -1.0 -1.0 1e-16 1.0 3.0 0.1 -1.0 -1e+16 0.1 3.0 -1e+16 1.0 -1e+16 1e+16 0.1 1e+16 1e-16 -1.0 1.0 -1.0 1e+16 -1.0 -1e+16 1.0 -1.0 1e+16 -1.0 -1e+16 1.0 0.1 3.0 1.0 0.1 -1.0 -1e+16 -1e+16 1.0 3.0 3.0 1e+16 3.0 -1.0 1e+16 1.0 3.0 1.0 1e-16 1e+16 3.0 1e-16 3.0 -1e+16 -1.0 0.1 1e-16 -1.0 1e-16 1.0 1.0 1e-16 0.1 -1e+16 0.1 -1e+16 0.1 1.0 0.1 0.1 3.0 -1.0 -1.0 1.0 3.0 1.0 1.0 -1e+16 1e-16 0.1 1.0 1.0 -1e+16 1e-16 1e+16 0.1 1.0 -1.0 1.0 3.0 -1e+16 1.0 3.0 1e+16 -1.0 1.0 -1.0 -1e+16 0.1 0.1 1e+16 1e-16 1e-16 -1.0 1.0 0.1 -1e+16 3.0 0.1 0.1 1e+16 -1e+16 1e-16 1.0 1e+16 1e-16 -1e+16 -1.0 3.0 -1e+16 -1e+16 0.1 1e+16 1.0 0.1 -1.0 -1e+16 1e-16 3.0 1e-16 1e+16 1e+16 -1e+16 -1e+16 3.0 1e-16 -1e+16 1e-16 -1e+16 3.0 -1.0 -1e+16 1.0 -1.0 -1.0 1.0 -1e+16 1.0 1.0 1e+16 -1.0 -1.0 1e+16 1e+16 3.0 1.0 0.1 3.0 1.0 3.0 -1e+16 -1e+16 1e+16 1e-16 1.0 1.0 3.0 -1.0 -1e+16 -1e+16 3.0 0.1 1.0 1.0 -1.0 0.1 3.0 1.0 0.1 3.0 3.0 3.0 -1e+16 1.0 3.0 3.0 3.0 -1e+16 1e-16 1e+16 1e-16 3.0 1.0 1e+16 -1.0 1e+16 1e+16 1e+16 1.0 1e-16 0.1 -1e+16 0.1 1.0 0.1 1e+16 0.1 1e-16 -1.0 1e+16 -1.0 3.0 1.0 1.0 1.0 0.1 0.1 3.0 -1e+16 0.1 3.0 1e-16 -1e+16 0.1 1e-16 3.0 -1.0 3.0 1e-16 0.1 1e-16 1e+16 -1.0 -1.0 1.0 0.1 -1.0 1e+16 1e-16 3.0 1e-16 1.0 -1e+16 1e+16 1.0 1e-16 1e-16 -1.0 1e-16 0.1 3.0 -1e+16 -1.0 1e-16 0.1 3.0 3.0 3.0 0.1 1e+16 1e-16 1.0 0.1 0.1 -1.0 1e+16 1e+16 1.0 0.1 0.1 1.0 -1.0 0.1 -1e+16 -1e+16 -1e+16 1e+16 1e-16 1e-16 0.1 3.0 1.0 1e-16 1e-16 3.0 3.0 1.0 1e+16 1e-16 1.0 -1.0 3.0 1.0 0.1 0.1 0.1 -1.0 -1.0 1e+16 -1.0 1.0 -1e+16 -1.0 3.0 1e-16 1.0 -1e+16 -1.0 1.0 0.1 3.0 -1.0 -1e+16 0.1 1e-16 -1e+16 1.0 -1e+16 -1.0 1.0 1.0 0.1 -1e+16 3.0 3.0 1e+16 0.1 -1e+16 0.1 0.1 0.1 3.0 -1.0 3.0 1e-16 3.0 0.1 1.0 1e-16 3.0 1e-16 -1e+16 1.0 0.1 -1.0 0.1 1.0 1e-16 -1.0 1.0 3.0 -1.0 1.0 -1.0 0.1 1e+16 1.0 1e-16 1e+16 1e+16 1.0 -1.0 3.0 3.0 1e-16 1.0 -1e+16 1e+16 1e-16 -1e+16 1e-16 1e-16 -1e+16 1e+16 -1.0 1e+16 -1.0 -1.0 1.0 3.0 1.0 3.0 -1e+16 0.1 3.0 -1e+16 1.0 1e+16 1e+16 1.0 3.0 -1e+16 1e-16 1.0 1.0 -1.0 -1.0 -1.0 1.0 -1e+16 0.1 -1e+16 3.0 -1e+16 3.0 3.0 3.0 1e+16 0.1 1.0 1.0 1e-16 -1.0 -1e+16 1e-16 0.1 1e+16 1e+16 -1e+16 0.1 1e-16 1e+16 0.1 1.0 0.1 1e-16 1e-16 -1.0 0.1 1e+16 0.1 1e+16 1e+16 3.0 0.1 3.0 3.0 3.0 1.0 1e+16 1e+16 -1.0 1.0 1e+16 1e+16 1.0 3.0 -1.0 1e+16 -1.0 1e+16 1.0 3.0 -1e+16 3.0 0.1 -1.0 1e+16 -1.0 0.1 -1.0 -1e+16 1e+16 -1.0 1e+16 1e+16 3.0 0.1 1e+16 0.1 -1.0 1.0 1.0 1e+16 -1e+16 3.0 1.0 3.0 1e-16 1e-16 -1e+16 3.0 1e+16 1e+16 -1.0 1.0 1e-16 1.0 -1.0 1.0 3.0 1.0 3.0 1.0 1e+16 0.1 0.1 3.0 -1.0 -1.0 -1e+16 -1.0 1e+16 -1.0 -1.0 -1.0 3.0 -1e+16 -1.0 0.1 0.1 -1.0 1e-16 1e+16 1.0 -1.0 1.0 1e+16 1e-16 0.1 1.0 1.0 3.0 1e-16 1e+16 3.0 0.1 -1.0 3.0 1e+16 1e+16 3.0 1e-16 1e+16 1.0 -1.0 -1.0 3.0 1.0 -1.0 -1e+16 -1.0 1e-16 1.0 -1e+16 3.0 1e+16 1.0 -1.0 -1e+16 -1.0 3.0 -1e+16 0.1 1e+16 -1e+16 -1.0 1e-16 -1e+16 -1e+16 3.0 1.0 3.0 1e+16 3.0 1.0 1e+16 -1.0 1e-16 3.0 1.0 0.1 -1.0 -1e+16 -1.0 1.0 -1e+16 1.0 1e+16 1e+16 1e-16 1e+16 1.0 1e-16 0.1 1e-16 -1e+16 1.0 0.1 1e-16 1e-16 -1e+16 -1.0 1e+16 1e-16 1e+16 -1.0 0.1 1e-16 -1.0 -1e+16 0.1 0.1 -1e+16 1e+16 0.1 -1e+16 1e+16 1e-16 1e-16 1e+16 1e-16 -1e+16 1e+16 1.0 -1e+16 0.1 1.0 -1e+16 -1e+16 1e+16 1e-16 -1e+16 -1e+16 0.1 1e+16 1.0 3.0 1e+16 1e+16 1.0 -1.0 1e+16 0.1 1.0 0.1 1e+16 -1.0 -1e+16 -1.0 0.1 -1.0 1.0 3.0 1e-16 0.1 1e+16 -1e+16 1e-16 1.0 1.0 1e-16 3.0 3.0 1e+16 0.1 3.0 -1.0 -1e+16 1.0 1e-16 1.0 1.0 3.0 0.1 1e+16 3.0 1e-16 -1e+16 1.0 1e+16 1e-16 0.1 3.0 1e-16 1.0 -1.0 -1e+16 0.1 1e+16 0.1 -1.0 1e-16 1e+16 0.1 -1e+16 0.1 -1e+16 0.1 1e-16 -1e+16 3.0 0.1 -1e+16 3.0 -1.0 1.0 1.0 1e-16 1e-16 -1e+16 1e-16 1e-16 -1e+16 1.0 1e+16 -1.0 3.0 1.0 -1.0 1e+16 -1.0 -1e+16 0.1 -1.0 0.1 1e+16 1e+16 1.0 3.0 3.0 0.1 0.1 -1.0 1e+16 0.1 -1.0 -1.0 1e+16 -1e+16 3.0 -1e+16 1e+16 1.0 1e-16 -1.0 0.1 0.1 1e+16 -1e+16 1e+16 -1e+16 -1.0 1.0 1e-16 0.1 1.0 3.0 1e-16 1e+16 0.1 1.0 0.1 -1.0 3.0 0.1 -1e+16 -1.0 0.1 -1.0 3.0 1e-16 0.1 3.0 -1.0 1.0 1e-16 3.0 3.0 1e-16 1e+16 1e-16 1e+16 -1e+16 1e+16 1.0 0.1 1e+16 1e-16 1.0 -1e+16 0.1 -1.0 3.0 -1.0 -1.0 1e+16 1e+16 -1.0 0.1 -1.0 -1e+16 -1e+16 1.0 1.0 1e+16 0.1 0.1 1e-16 0.1 -1e+16 1e-16 1e+16 -1.0 1e+16 -1e+16 1e+16 1e-16 0.1 -1e+16 -1e+16 1e-16 1e+16 -1e+16 1.0 1.0 -1e+16 0.1 -1.0 1.0 0.1 -1e+16 1.0 1e+16 -1.0 1e+16 -1.0 1e+16 -1.0 1e-16 1e+16 0.1 -1e+16 3.0 1e-16 1e-16 1e+16 1e+16 1.0 0.1 3.0 1e+16 -1e+16 3.0 -1.0 1.0 1.0 1.0 1e-16 0.1 -1.0 3.0 -1.0 1.0 0.1 1e+16 -1.0 0.1 1e-16 -1e+16 -1.0 0.1 -1.0 1e-16 1.0 3.0 -1.0 1.0 1e+16 1e+16 1e+16 -1e+16 -1.0]` | `[1.0 1e-16 3.0 1.0 0.1 1e-16 1e-16 0.1 1e-16 1e+16 -1.0 1.0 1e+16 -1.0 1.0 3.0 1.0 1e+16 1.0 1e-16 1e-16 1e-16 1.0 1.0 1e+16 1.0 0.1 1e-16 -1e+16 1e-16 -1e+16 1e-16 3.0 1e+16 3.0 -1e+16 1e-16 1e-16 1.0 -1e+16 0.1 -1.0 1.0 1e+16 0.1 3.0 3.0 -1e+16 1e+16 1.0 1e+16 -1.0 -1e+16 1e+16 1e-16 -1e+16 1.0 3.0 -1e+16 0.1 1e+16 1.0 -1.0 0.1 1e+16 1.0 0.1 -1.0 1.0 0.1 1e-16 1e+16 1e-16 1.0 -1e+16 0.1 0.1 -1.0 1.0 -1e+16 1.0 -1e+16 1e-16 0.1 1e+16 1.0 1.0 1e-16 1.0 1e+16 1e-16 1.0 -1.0 1e-16 0.1 -1e+16 1e-16 1e+16 1.0 1e+16 1e-16 3.0 1e-16 1e-16 1e+16 -1e+16 0.1 1e+16 -1e+16 0.1 0.1 3.0 1e-16 1.0 1e-16 0.1 0.1 -1e+16 0.1 1.0 3.0 1e+16 1e-16 1e+16 1e+16 1.0 1e+16 3.0 1e+16 -1e+16 -1e+16 -1e+16 -1e+16 0.1 0.1 1e-16 1.0 0.1 -1.0 3.0 1.0 -1e+16 1.0 3.0 3.0 1e+16 1e-16 1e-16 1.0 3.0 0.1 3.0 -1.0 1.0 3.0 -1.0 0.1 -1.0 -1.0 1.0 1e+16 1e+16 1e+16 1.0 0.1 1e-16 3.0 -1.0 1e+16 3.0 -1e+16 1e+16 1e+16 0.1 3.0 3.0 -1.0 1e-16 3.0 1.0 -1.0 1.0 0.1 1e+16 1e+16 1.0 1e+16 -1e+16 0.1 -1.0 1e-16 1.0 3.0 1.0 0.1 3.0 0.1 -1.0 3.0 1e+16 1.0 1e+16 1e-16 0.1 1.0 3.0 1.0 0.1 -1e+16 1e-16 1e-16 -1.0 -1.0 1e-16 1.0 0.1 -1e+16 1e+16 1.0 0.1 1.0 1e-16 -1e+16 1e-16 3.0 1e+16 1.0 1e-16 1e+16 0.1 1e-16 1e+16 1e+16 1.0 1e-16 0.1 0.1 -1.0 1e-16 3.0 3.0 1.0 -1e+16 1e+16 1e-16 0.1 0.1 1e-16 -1.0 -1.0 0.1 0.1 1.0 -1e+16 3.0 1e+16 1e+16 -1e+16 -1.0 -1e+16 1e-16 3.0 3.0 1e+16 -1.0 0.1 -1.0 0.1 -1e+16 3.0 1.0 1.0 0.1 -1.0 0.1 -1e+16 -1.0 1e+16 1e-16 1e+16 -1.0 1.0 -1e+16 -1e+16 3.0 3.0 1.0 3.0 1.0 1.0 -1e+16 1e+16 -1e+16 1e-16 -1e+16 1e+16 3.0 1e+16 0.1 1e-16 1.0 1.0 1e-16 3.0 1e-16 -1e+16 3.0 0.1 -1.0 3.0 0.1 1.0 0.1 -1e+16 0.1 3.0 1e-16 3.0 1e-16 -1e+16 -1e+16 -1e+16 -1e+16 1.0 1.0 -1e+16 -1.0 3.0 1.0 1e+16 1e-16 -1.0 0.1 3.0 -1.0 3.0 1e-16 1e-16 1.0 1.0 3.0 -1e+16 1.0 0.1 -1e+16 1e+16 1e-16 -1e+16 1.0 1e-16 1.0 -1e+16 0.1 0.1 -1.0 1e+16 -1e+16 -1.0 1.0 1.0 0.1 0.1 0.1 -1e+16 0.1 -1e+16 -1e+16 1e+16 3.0 0.1 1e-16 1e+16 3.0 3.0 3.0 1.0 1e+16 1e-16 1.0 1e+16 3.0 1e-16 0.1 1e-16 -1e+16 -1.0 0.1 1e+16 -1.0 3.0 1e-16 -1.0 -1e+16 3.0 -1.0 1e+16 0.1 1e-16 -1.0 0.1 -1.0 1e-16 1e-16 3.0 -1e+16 1e+16 1e+16 0.1 1e-16 3.0 -1.0 1.0 1e+16 1.0 -1.0 1e-16 1e+16 1.0 -1e+16 0.1 -1.0 1e-16 3.0 1.0 0.1 -1e+16 3.0 1.0 -1e+16 1.0 1.0 -1.0 -1.0 -1.0 1e+16 -1.0 1e+16 3.0 1.0 0.1 1.0 -1.0 -1.0 1e-16 1e+16 -1e+16 1e-16 3.0 -1e+16 1e+16 3.0 3.0 3.0 0.1 1e+16 -1.0 -1.0 -1.0 -1e+16 1e+16 0.1 3.0 3.0 -1e+16 1.0 1.0 1.0 0.1 1e-16 1.0 -1.0 3.0 -1e+16 1.0 -1e+16 3.0 1.0 1e-16 3.0 3.0 -1.0 0.1 0.1 0.1 -1.0 1e+16 0.1 3.0 -1.0 1e-16 1.0 1e-16 3.0 1.0 1e+16 0.1 -1e+16 -1.0 1e+16 1.0 1e+16 -1e+16 -1e+16 0.1 -1e+16 1e+16 -1.0 1.0 0.1 1e-16 -1e+16 -1.0 1e-16 3.0 1.0 1e+16 3.0 -1e+16 1.0 -1e+16 3.0 -1.0 0.1 1e-16 3.0 1e-16 1e+16 0.1 0.1 1e+16 0.1 -1.0 0.1 1e+16 1.0 0.1 -1.0 0.1 1e+16 -1.0 1.0 3.0 0.1 -1e+16 1e+16 1.0 -1.0 3.0 -1.0 -1.0 0.1 1e+16 1e+16 3.0 1.0 1e-16 1e-16 0.1 1.0 -1.0 1e-16 1e-16 0.1 3.0 0.1 3.0 -1e+16 1.0 1e+16 3.0 0.1 3.0 1.0 0.1 3.0 1e+16 0.1 -1e+16 1.0 0.1 3.0 -1e+16 3.0 3.0 1e-16 1e-16 -1.0 1.0 1.0 -1.0 -1e+16 0.1 3.0 1e+16 1e-16 3.0 -1.0 0.1 3.0 0.1 3.0 1.0 1.0 0.1 1e+16 3.0 1e-16 1e+16 1e-16 1e+16 1e+16 1.0 -1e+16 1.0 1.0 -1e+16 1e+16 0.1 3.0 1e-16 3.0 1e+16 -1e+16 -1.0 0.1 3.0 3.0 -1.0 1e+16 1.0 0.1 1e-16 1.0 1e+16 0.1 -1e+16 1e-16 1e-16 1e+16 1e+16 3.0 0.1 -1.0 1e-16 -1e+16 3.0 -1.0 -1e+16 -1e+16 3.0 1e-16 -1e+16 -1.0 -1e+16 1e-16 0.1 -1.0 -1.0 1e-16 1e+16 0.1 1e+16 1e+16 -1e+16 1e-16 0.1 -1.0 1e-16 -1.0 1e+16 0.1 3.0 1e-16 3.0 1e+16 0.1 1.0 3.0 -1e+16 3.0 -1e+16 3.0 3.0 1e-16 1e+16 1e-16 0.1 -1.0 3.0 0.1 -1e+16 1e-16 -1.0 -1.0 1.0 1e-16 1.0 3.0 1.0 1.0 0.1 1e+16 -1e+16 -1e+16 0.1 1.0 1e-16 1.0 1.0 -1.0 -1.0 3.0 1e-16 1e+16 1e-16 3.0 1e-16 -1e+16 1.0 3.0 1.0 1.0 1e+16 -1.0 -1e+16 1e-16 -1.0 1e+16 3.0 3.0 1.0 1e-16 3.0 3.0 1e+16 1e+16 -1e+16 0.1 -1.0 -1e+16 -1e+16 -1e+16 3.0 1.0 1e+16 -1e+16 1e+16 3.0 -1e+16 -1e+16 -1.0 -1e+16 1.0 0.1 1e+16 3.0 1e-16 1e+16 1e+16 1e-16 1e+16 -1.0 -1e+16 -1e+16 0.1 1.0 -1e+16 0.1 -1e+16 -1.0 1.0 0.1 1.0 -1e+16 3.0 3.0 -1.0 0.1 -1e+16 -1e+16 3.0 1e-16 0.1 0.1 -1e+16 -1e+16 -1e+16 -1e+16 0.1 -1.0 3.0 1e+16 1e+16 3.0 1e-16 -1.0 1e-16 1e+16 1e+16 0.1 -1e+16 0.1 -1.0 -1.0 1.0 1e+16 1e-16 1.0 1e+16 -1e+16 3.0 -1e+16 -1.0 3.0 0.1 1.0 0.1 -1.0 1e-16 -1e+16 1e+16 0.1 -1.0 0.1 3.0 1e-16 0.1 -1e+16 -1.0 0.1 -1e+16 1e-16 -1.0 1e-16 3.0 -1e+16 1.0 -1.0 0.1 1.0 1.0 1e+16 0.1 -1e+16 -1e+16 1e+16 -1.0 1e-16 1.0 0.1 -1.0 1e-16 1e+16 1e+16 1e+16 -1e+16 -1e+16 -1e+16 -1e+16 1.0 -1e+16 1e-16 1e-16 1e-16 1.0 -1e+16 -1e+16 1e-16 -1e+16 1.0 -1e+16 1.0 1e-16 -1.0 1e+16 3.0 1e-16 -1e+16 1.0 3.0 -1e+16 3.0 1e-16 -1.0 0.1 0.1 3.0 1e-16 -1.0 1e-16 -1e+16 1.0 1e+16 -1.0 0.1 1e+16 3.0 1.0 1.0 1e-16 -1.0 -1e+16 1e-16 0.1 -1e+16 1e-16 1e+16 -1e+16 3.0 -1.0 1e-16 -1e+16 1.0 3.0 1e-16 1e-16 0.1 1e-16 0.1 1.0 1.0 0.1 -1e+16 1.0 1e-16 3.0 1e+16 3.0 1.0 -1e+16 -1.0 1e+16 1e+16 1.0 3.0 1e-16 -1.0 -1e+16 0.1 3.0 -1.0 -1.0 1e-16 1.0 -1e+16 1.0 1.0 3.0 -1.0 -1e+16 1.0 -1e+16 1e-16 -1.0 1e+16 0.1 1e-16 -1e+16 3.0 -1e+16 1e-16 1.0 1e+16 3.0 1e-16 -1e+16 -1.0 -1.0 -1.0 1e-16 0.1 3.0 1e+16 1.0 1.0 -1e+16 -1.0 0.1 1.0 3.0 1e+16 0.1 1e-16 1.0 3.0 3.0 1.0 1e+16 3.0 -1.0 1.0 3.0 -1.0 0.1 0.1 1e+16 1e-16 -1.0 1e+16 -1e+16]` | `-1.0000000000000004e+32` | `-9.999999999999999e+31` | `-1.0000000000000004e+32` | Alisti |
| `[1e+16 1e+16 1e-16 1e+16 1.0 3.0 1.0 1e+16 1e+16 1e-16 -1e+16 1.0 -1.0 0.1 1e+16 1e-16 1e-16 1e+16 1e+16 -1.0 1.0 1e+16 -1e+16 -1e+16 1.0 0.1 -1.0 3.0 1e+16 -1e+16 1e-16 3.0 1e-16 1e+16 1e+16 0.1 1e+16 -1e+16 3.0 -1e+16 3.0 1e-16 1e+16 0.1 1e+16 -1.0 1e-16 1e-16 -1e+16 1.0 1e-16 1e-16 -1e+16 1e+16 3.0 1.0 -1e+16 1e+16 1.0 1.0 1e+16 -1.0 0.1 1.0 1e-16 -1.0 0.1 1e-16 -1e+16 -1e+16 -1.0 1e+16 -1.0 3.0 -1.0 1.0 3.0 1e-16 -1e+16 -1.0 0.1 -1.0 0.1 1e+16 -1e+16 -1e+16 -1.0 1e-16 1.0 1.0 0.1 1e+16 -1.0 1e+16 3.0 1e+16 1e+16 -1.0 0.1 -1e+16]` | `[-1e+16 1.0 1e+16 0.1 -1.0 -1.0 1e+16 1e-16 3.0 1.0 -1e+16 1e-16 -1.0 3.0 -1e+16 -1e+16 0.1 -1.0 1.0 0.1 1.0 3.0 1e+16 -1e+16 1e+16 0.1 1e-16 0.1 1e+16 0.1 1e-16 1e+16 0.1 1e+16 3.0 -1e+16 -1.0 0.1 0.1 0.1 1e+16 1e-16 1e+16 1e-16 1e+16 0.1 3.0 1e-16 1e+16 1e+16 1e+16 -1e+16 3.0 -1e+16 1e+16 1.0 -1e+16 1e+16 0.1 0.1 -1.0 -1.0 1e+16 0.1 -1e+16 -1e+16 1.0 1e+16 1e-16 -1.0 -1.0 3.0 1e-16 1e-16 -1e+16 1e-16 0.1 0.1 0.1 1.0 -1e+16 1e-16 1.0 0.1 1e-16 0.1 1e+16 1e+16 1.0 -1e+16 1.0 -1e+16 1.0 1e+16 1.0 -1.0 1e+16 1e+16 -1.0 -1.0]` | `4.000000000000002e+32` | `4.0000000000000024e+32` | `4.000000000000002e+32` | Alisti |
| `[0.1 1e-16 0.1 -1.0 1e+16 0.1 1.0 1e+16 3.0 1e-16 1e+16 1e-16 3.0 0.1 3.0 1e+16 1.0 -1e+16 -1e+16 1e-16 1.0 1e-16 3.0 -1e+16 3.0 -1e+16 -1.0 1e+16 3.0 1.0 1e+16 0.1 1.0 1.0 0.1 0.1 -1.0 1.0 -1e+16 -1.0 3.0 -1.0 1.0 1.0 1e-16 -1.0 -1.0 3.0 1e-16 1.0]` | `[1e-16 0.1 1e+16 -1e+16 3.0 1e-16 1e-16 1e+16 -1e+16 1e-16 -1e+16 1e+16 3.0 -1e+16 3.0 -1e+16 -1.0 1e-16 1e-16 1.0 1e+16 0.1 -1.0 0.1 0.1 -1.0 3.0 1.0 1e-16 -1e+16 1e+16 -1e+16 3.0 1e+16 0.1 0.1 1e-16 1.0 3.0 1e+16 3.0 3.0 1e-16 0.1 -1e+16 -1e+16 1.0 -1e+16 1.0 1e-16]` | `-2.1999999999999976e+16` | `-4.304319552844595e+16` | `-2.199999999999998e+16` | **neither** |
| `[-1e+16 -1.0 1e-16 -1e+16 1.0 3.0 3.0 1.0 3.0 1e-16 -1e+16 3.0 1.0 3.0 -1.0 1.0 3.0 0.1 -1.0 1e-16 0.1 1.0 0.1 1e-16 1.0 3.0 0.1 1.0 1e+16 3.0 1.0 1.0 3.0 1.0 0.1 -1e+16 0.1 3.0 0.1 1e-16 3.0 1e-16 1e-16 -1.0 0.1 -1e+16 1.0 -1.0 3.0 1e-16 0.1 -1e+16 -1e+16 0.1 1e-16 1.0 3.0 -1.0 -1e+16 0.1 1e-16 1e+16 0.1 3.0 -1.0 -1e+16 1.0 0.1 -1e+16 -1e+16 1e-16 0.1 1e+16 -1.0 3.0 0.1 -1.0 3.0 1e-16 -1.0 3.0 0.1 1e+16 1.0 -1.0 3.0 1.0 3.0 1e-16 0.1 1e-16 -1e+16 -1.0 1e+16 3.0 1e-16 1e+16 1.0 -1.0 -1e+16]` | `[-1e+16 0.1 -1.0 1.0 1e+16 1.0 1.0 3.0 0.1 -1e+16 1.0 1e-16 -1.0 -1.0 3.0 1e+16 1e+16 1e+16 0.1 3.0 1e+16 1.0 0.1 -1e+16 1.0 -1e+16 -1e+16 1.0 1e-16 -1e+16 -1.0 1e+16 0.1 0.1 -1.0 3.0 1e-16 3.0 -1e+16 1.0 3.0 1.0 1e-16 1.0 0.1 1e+16 1e-16 -1e+16 1e-16 1e-16 1e+16 1e+16 1.0 0.1 1e+16 1.0 -1.0 1.0 0.1 1e-16 0.1 3.0 -1.0 1.0 1e+16 1e-16 -1.0 1e+16 1e-16 1e-16 1e+16 1e-16 -1e+16 1e+16 1.0 3.0 1.0 -1e+16 1.0 1.0 1.0 -1.0 -1e+16 3.0 1.0 1.0 0.1 3.0 1e+16 0.1 -1.0 3.0 -1.0 1e+16 0.1 3.0 1e+16 1e-16 1.0 1.0]` | `-1.0000000000000011e+32` | `-1.0000000000000013e+32` | `-1.0000000000000011e+32` | Alisti |
| `[-1e+16 0.1 0.1 1e-16 -1.0 3.0 -1e+16 1.0 0.1 0.1 -1e+16 3.0 1.0 1e+16 -1.0 3.0 3.0 3.0 1.0 1e-16 1.0 3.0 -1e+16 1.0 -1.0 -1e+16 1e-16 0.1 1e+16 -1.0 1e-16 -1e+16 1e+16 -1.0 1e+16 -1.0 1e+16 1.0 1e+16 3.0 1e-16 1.0 -1.0 1.0 -1.0 1e+16 1.0 0.1 1e-16 0.1 -1.0 1e+16 -1e+16 -1e+16 3.0 1e-16 3.0 -1.0 1e+16 0.1 -1e+16 3.0 1.0 3.0 1e+16 -1.0 -1e+16 1e+16 0.1 0.1 -1e+16 1.0 -1.0 -1e+16 -1.0 1.0 0.1 1e+16 -1e+16 1e+16 -1.0 1e-16 3.0 3.0 -1.0 1e+16 -1.0 1.0 3.0 1e-16 -1.0 1.0 0.1 1e-16 1e-16 1e-16 -1e+16 -1e+16 1e-16 -1.0]` | `[0.1 0.1 1e-16 3.0 -1e+16 3.0 1e-16 1e-16 -1e+16 1e+16 0.1 3.0 -1e+16 -1.0 -1e+16 -1e+16 1e+16 1e-16 1e-16 -1.0 -1.0 3.0 0.1 3.0 -1e+16 3.0 -1.0 -1e+16 3.0 1e-16 1e+16 -1e+16 -1.0 0.1 -1.0 3.0 1e+16 1e-16 -1.0 -1.0 -1e+16 1e+16 -1e+16 1e+16 -1.0 0.1 1.0 3.0 1e-16 1.0 3.0 -1.0 1e-16 1e-16 3.0 1.0 1e+16 0.1 0.1 -1e+16 1e+16 3.0 -1.0 -1.0 1e+16 0.1 -1e+16 3.0 1e-16 1.0 3.0 0.1 1e+16 1e+16 0.1 1e-16 -1e+16 -1e+16 1e-16 0.1 -1e+16 3.0 1e+16 -1.0 -1.0 1e-16 0.1 1e-16 0.1 3.0 3.0 -1e+16 1.0 3.0 -1.0 -1e+16 1.0 1.0 1e-16 1.0]` | `1.0000000000000002e+32` | `9.999999999999997e+31` | `1.0000000000000002e+32` | Alisti |
| `[0.1 1e-16 1e+16 1e-16 0.1 -1e+16 1.0 1e+16 1e-16 -1e+16 -1.0 1e+16 3.0 -1e+16 1e+16 1.0 1e+16 1e-16 0.1 -1.0 -1e+16 3.0 1e+16 3.0 3.0 -1.0 1e-16 -1e+16 0.1 1.0 -1e+16 -1.0 1e-16 -1.0 -1.0 1e+16 1e-16 -1.0 1e+16 0.1 1.0 1e+16 -1.0 1.0 3.0 3.0 1e+16 0.1 1e+16 1e-16 1e+16 -1e+16 1e-16 -1e+16 1e+16 -1.0 3.0 1e+16 1e+16 -1.0 0.1 1.0 1.0 1.0 1e+16 0.1 -1.0 -1e+16 -1.0 1.0 1.0 1e+16 1e-16 -1.0 1.0 3.0 0.1 -1.0 0.1 -1e+16 1.0 0.1 0.1 1.0 -1e+16 -1e+16 -1e+16 1e-16 1.0 0.1 -1e+16 1e+16 1e-16 1e+16 -1.0 3.0 1.0 1e+16 1e+16 -1e+16 1e-16 1e-16 1e-16 0.1 1e-16 1e+16 3.0 1e+16 3.0 3.0 0.1 1e+16 1e-16 -1.0 3.0 1.0 0.1 1e-16 3.0 1e+16 1e-16 3.0 1.0 0.1 -1e+16 -1.0 -1.0 3.0 0.1 -1.0 1.0 1.0 1.0 0.1 -1.0 3.0 1.0 0.1 0.1 1e-16 1e+16 -1e+16 3.0 1.0 1e+16 1.0 1.0 1e+16 -1.0 -1e+16 3.0 3.0 1e+16 3.0 -1e+16 -1e+16 0.1 -1e+16 0.1 -1e+16 1e+16 0.1 1e-16 -1e+16 -1e+16 -1.0 -1.0 3.0 -1.0 -1e+16 1.0 -1.0 1e+16 1e-16 1e-16 3.0 -1.0 1e-16 0.1 0.1 -1.0 3.0 1e+16 -1.0 -1e+16 -1.0 1e-16 0.1 1.0 0.1 -1.0 -1.0 -1e+16 0.1 1e-16 1e-16 1e-16 -1e+16 0.1 3.0 1e-16 0.1 -1e+16 1e+16 0.1 1e+16 1e+16 -1.0 1.0 1.0 -1.0 1e-16 -1.0 1.0 1e+16 -1.0 -1.0 1.0 -1.0 -1e+16 -1.0 1.0 1e-16 -1e+16 -1e+16 1.0 1e+16 1.0 1.0 -1.0 1e-16 1.0 0.1 1.0 -1e+16 3.0 3.0 3.0 1.0 1.0 3.0 -1.0 -1e+16 1.0 0.1 1e-16 -1.0 3.0 1e-16 -1e+16 0.1 3.0 3.0 1e-16 1.0 3.0 1.0 1e+16 3.0 3.0 1e-16 0.1 1e+16 0.1 0.1 1.0 -1.0 0.1 3.0 0.1 0.1 -1e+16 0.1 1e-16 0.1 0.1 1e+16 1e+16 3.0 0.1 -1e+16 1.0 -1.0 -1.0 1.0 -1.0 0.1 1.0 3.0 3.0 1e-16 1.0 1.0 3.0 1.0 -1.0 -1e+16 1e-16 3.0 -1e+16 0.1 3.0 -1e+16 1e-16 3.0 -1e+16 1e-16 -1.0 0.1 0.1 -1.0 -1.0 1e-16 1.0 1e+16 1e+16 3.0 -1e+16 1e+16 -1.0 1e+16 -1.0 0.1 1e+16 3.0 3.0 0.1 0.1 1.0 0.1 1e+16 1.0 1.0 0.1 3.0 3.0 0.1 1.0 3.0 1e+16 1e-16 -1e+16 1e+16 3.0 -1e+16 1e-16 0.1 1e+16 1.0 0.1 1e+16 1.0 1e-16 1e-16 1e+16 -1e+16 1.0 1e+16 0.1 -1.0 1e+16 1.0 0.1 -1e+16 1.0 -1e+16 -1.0 1e-16 1e+16 1.0 0.1 1.0 -1e+16 1e-16 -1.0 1e+16 -1.0 0.1 -1e+16 -1.0 0.1 1e-16 -1.0 1e-16 1e-16 -1.0 -1e+16 3.0 1e+16 0.1 -1.0 1.0 1e+16 0.1 -1e+16 3.0 3.0 -1.0 -1e+16 -1.0 1e+16 1e-16 1e+16 1e+16 1e+16 1e-16 1e-16 0.1 -1.0 -1.0 -1.0 3.0 -1.0 1.0 1.0 3.0 0.1 1e-16 -1e+16 3.0 0.1 -1e+16 0.1 1e-16 -1e+16 1.0 3.0 -1.0 -1e+16 -1.0 -1e+16 -1.0 0.1 1e-16 3.0 0.1 -1.0 1e+16 1e-16 -1e+16 -1.0 -1e+16 1e-16 0.1 1.0 1.0 3.0 3.0 -1e+16 -1e+16 1.0 -1.0 0.1 1e+16 -1.0 1e+16 -1.0 -1e+16 0.1 -1e+16 3.0 0.1 0.1 1e-16 3.0 1.0 0.1 -1.0 3.0 0.1 -1e+16 -1e+16 3.0 3.0 -1.0 -1.0 0.1 1e-16 0.1 1e-16 -1.0 1e+16 -1.0 1.0 1.0 1e+16 1e-16 -1e+16 0.1 -1.0 -1.0 0.1 3.0 1.0 -1e+16 0.1 1e-16 3.0 1.0 -1e+16 1e+16 1e+16 -1.0 1.0 0.1 1.0 3.0 1e-16 1e+16 1.0 1e-16 1e-16 -1e+16 3.0 -1.0 0.1 3.0 0.1 1e+16 1e+16 1.0 3.0 1e-16 3.0 1e+16 1e-16 1e-16 1e-16 0.1 -1.0 -1e+16 -1.0 1.0 1e+16 0.1 -1e+16 -1.0 -1e+16 0.1 -1e+16 -1e+16 3.0 -1e+16 -1e+16 1.0 3.0 0.1 1e+16 1e+16 -1.0 0.1 1e+16 -1.0 1e-16 1e+16 -1.0 1e-16 -1e+16 -1.0 3.0 3.0 3.0 -1.0 -1.0 -1.0 -1e+16 1e-16 1e+16 -1e+16 0.1 -1e+16 1.0 1e+16 -1e+16 -1e+16 3.0 -1.0 -1e+16 1e-16 1e+16 -1e+16 -1.0 1.0 -1e+16 1e+16 0.1 3.0 1e-16 0.1 1e+16 1e-16 1.0 1e-16 1e+16 1e+16 0.1 3.0 0.1 3.0 1.0 1e-16 1e+16 0.1 1e-16 1e+16 1.0 3.0 -1e+16 0.1 3.0 1e+16 1.0 1.0 1e+16 3.0 3.0 -1e+16 1e-16 -1.0 -1.0 3.0 1e-16 1e+16 1.0 3.0 -1.0 0.1 0.1 -1.0 3.0 1.0 1e-16 1.0 1e+16 1e+16 -1.0 1.0 1.0 0.1 1e-16 1e+16 -1.0 -1e+16 1e+16 1.0 3.0 1.0 3.0 -1.0 -1e+16 -1.0 -1.0 1e+16 -1e+16 3.0 1e+16 1.0 1e+16 0.1 1.0 1e-16 -1e+16 1e-16 0.1 1.0 1e-16 -1.0 1e-16 3.0 1.0 -1.0 1.0 1e-16 1e+16 1.0 -1e+16 1.0 -1e+16 1e+16 1.0 0.1 -1.0 1.0 1e+16 -1e+16 0.1 3.0 0.1 0.1 1e-16 0.1 1e-16 0.1 -1.0 1e+16 1.0 -1.0 0.1 1e+16 -1e+16 -1.0 -1.0 0.1 0.1 -1e+16 1e+16 -1e+16 3.0 1e-16 -1e+16 1e-16 1.0 1.0 3.0 0.1 1e-16 1e+16 1e-16 0.1 3.0 -1.0 1e-16 -1.0 1.0 0.1 -1e+16 1.0 1e+16 1.0 -1.0 1.0 -1e+16 0.1 3.0 -1.0 0.1 1.0 1.0 1.0 1.0 -1e+16 -1e+16 1e-16 -1.0 -1e+16 3.0 3.0 3.0 3.0 1.0 -1.0 3.0 1e+16 1.0 3.0 1.0 1.0 -1e+16 0.1 -1.0 1.0 0.1 1.0 -1.0 -1e+16 0.1 1e+16 1.0 1.0 0.1 3.0 -1e+16 3.0 -1.0 1.0 -1e+16 1.0 1e+16 1e+16 1.0 3.0 1e+16 3.0 -1e+16 3.0 -1.0 -1.0 0.1 -1e+16 1.0 -1.0 1e+16 1e+16 1e+16 1e-16 0.1 0.1 3.0 1e-16 -1.0 1e+16 1e+16 1.0 1e+16 0.1 1.0 1e+16 1.0 -1.0 -1e+16 3.0 3.0 1.0 1e-16 1e-16 -1e+16 1e-16 3.0 1.0 1e+16 -1.0 0.1 -1e+16 -1.0 -1e+16 1e+16 -1e+16 -1e+16 3.0 -1e+16 1e+16 1e+16 0.1 1e-16 -1e+16 1e+16 -1e+16 -1e+16 0.1 1.0 1e+16 3.0 1e-16 -1.0 1e-16 3.0 0.1 1e+16 3.0 -1.0 1e+16 -1e+16 -1e+16 3.0 3.0 -1e+16 -1e+16 0.1 1e+16 1e-16 3.0 3.0 0.1 -1.0 -1.0 -1.0 1.0 1.0 -1e+16 1e+16 1.0 1e-16 1.0 1e-16 1.0 1e-16 1e+16 1e-16 3.0 -1.0 -1e+16 1e+16 -1e+16 1.0 -1.0 3.0 3.0 3.0 1e-16 1e-16 1e-16 -1.0 -1.0 -1.0 1e+16 -1e+16 -1.0 1e-16 0.1 3.0 1.0 -1.0 3.0 -1e+16 -1.0 -1e+16 1.0 1e-16 1e-16 1e-16 1.0 1.0 1e-16 -1e+16 1e+16 -1.0 1.0 0.1 0.1 1.0 0.1 0.1 1e+16 -1.0 1e-16 1.0 3.0 0.1 1e+16 1e-16 -1e+16 -1.0 3.0 1.0 3.0 3.0 -1e+16 3.0 1e-16 1.0 0.1 3.0 1e+16 1e+16 1.0 1e+16 0.1 1.0 -1e+16 1e+16 -1.0 3.0 1e+16 -1.0 3.0 1.0 -1.0 -1.0 0.1 3.0 -1e+16 -1.0 1.0 1.0 1e-16 3.0 -1e+16 3.0 -1e+16 -1.0 1.0 1.0 1e+16 1e-16 1e-16 1e-16 -1.0 1.0 -1.0 1e-16 1e+16 0.1 1.0 1e-16 -1e+16 -1e+16 0.1 3.0 -1e+16 0.1 1e+16 -1.0 -1.0 1e+16 -1e+16 1e+16 3.0 0.1 0.1 3.0]` | `[-1e+16 -1.0 3.0 -1e+16 1.0 -1e+16 3.0 0.1 1e-16 0.1 1e-16 1.0 1.0 0.1 1e-16 1e-16 0.1 1e-16 -1e+16 3.0 1e+16 -1.0 -1e+16 1.0 1e-16 3.0 0.1 -1.0 1e+16 -1.0 -1e+16 1e-16 1.0 3.0 3.0 -1.0 -1e+16 1.0 0.1 -1e+16 0.1 1e+16 1e+16 -1.0 3.0 3.0 -1.0 0.1 -1.0 3.0 -1.0 1e-16 1e-16 3.0 1.0 1e+16 1.0 1.0 0.1 1e-16 -1.0 0.1 3.0 0.1 -1e+16 3.0 1e+16 1.0 -1e+16 0.1 3.0 0.1 1e-16 3.0 1e-16 -1e+16 -1.0 0.1 3.0 -1e+16 -1e+16 1e-16 -1.0 -1.0 3.0 1.0 3.0 1.0 -1.0 1.0 3.0 3.0 1e+16 0.1 1.0 1e+16 0.1 3.0 1.0 0.1 1.0 0.1 -1e+16 0.1 1.0 3.0 0.1 3.0 1.0 0.1 1e+16 -1.0 1e+16 -1e+16 -1e+16 -1.0 -1.0 3.0 0.1 -1e+16 1e-16 -1.0 -1.0 -1.0 -1.0 1e-16 0.1 0.1 1e+16 1.0 0.1 0.1 3.0 3.0 3.0 1e+16 -1.0 0.1 3.0 -1.0 1e-16 1e-16 -1e+16 1e+16 -1e+16 1.0 0.1 1e-16 0.1 -1e+16 1e+16 -1e+16 1.0 1e+16 -1.0 0.1 -1e+16 -1.0 3.0 -1.0 3.0 3.0 1e-16 -1.0 3.0 -1e+16 1e+16 -1e+16 1e-16 1e+16 1e+16 -1.0 1.0 -1e+16 -1e+16 1e+16 0.1 -1.0 1e-16 0.1 1.0 0.1 -1.0 -1e+16 1.0 1e+16 1.0 3.0 3.0 3.0 1e+16 -1e+16 0.1 -1.0 3.0 -1e+16 0.1 1e-16 1.0 1e+16 -1.0 0.1 0.1 -1.0 1e-16 0.1 1.0 0.1 3.0 1.0 1.0 1.0 -1.0 0.1 3.0 1e-16 1e-16 1e+16 1e+16 -1.0 1e+16 -1e+16 -1e+16 0.1 -1e+16 -1e+16 0.1 1e-16 -1e+16 1e-16 1e-16 3.0 -1e+16 1e+16 0.1 1e-16 3.0 1e+16 3.0 -1e+16 0.1 1.0 1e+16 3.0 -1e+16 -1.0 1e+16 -1e+16 -1.0 0.1 0.1 -1.0 1e+16 0.1 1.0 1e+16 1e-16 1.0 0.1 -1e+16 1e+16 3.0 3.0 1e-16 3.0 1e+16 0.1 -1.0 -1e+16 -1.0 1.0 3.0 3.0 -1e+16 1.0 3.0 3.0 1e+16 -1.0 -1e+16 3.0 1e-16 1e-16 3.0 -1.0 -1.0 3.0 3.0 -1e+16 1e-16 -1.0 0.1 1.0 1e-16 1e-16 1e+16 -1.0 0.1 -1.0 1e+16 -1.0 -1.0 0.1 -1.0 3.0 3.0 1.0 1e-16 1e+16 1e-16 3.0 -1e+16 1e-16 1e-16 -1e+16 -1.0 1e-16 1e-16 3.0 0.1 -1e+16 1e-16 0.1 1.0 0.1 0.1 1e-16 1e-16 1e-16 0.1 1e-16 1e-16 0.1 3.0 3.0 -1.0 1.0 -1.0 -1.0 1e-16 1e-16 -1e+16 1.0 0.1 1e+16 -1.0 1e-16 3.0 -1e+16 -1.0 1e+16 -1.0 3.0 -1.0 3.0 1e-16 -1e+16 -1e+16 -1e+16 1e-16 3.0 -1e+16 -1.0 -1e+16 1e+16 3.0 3.0 1e-16 -1e+16 -1e+16 1e-16 -1e+16 3.0 -1e+16 1.0 1e-16 -1.0 -1e+16 1e+16 1.0 1e-16 -1e+16 -1.0 -1.0 1e-16 1e-16 3.0 -1.0 1e-16 1e+16 1.0 -1.0 1.0 -1e+16 1.0 -1.0 1.0 1e+16 1e+16 -1e+16 1e-16 3.0 1e-16 1e+16 -1.0 -1e+16 1.0 1e+16 1e-16 0.1 1e+16 1e+16 1e+16 1e+16 0.1 3.0 1e+16 3.0 0.1 1e-16 1e-16 0.1 3.0 1e+16 -1.0 3.0 1e+16 -1e+16 -1e+16 3.0 -1e+16 1e+16 3.0 0.1 1e-16 -1.0 -1.0 1e+16 1.0 0.1 0.1 1e+16 -1e+16 -1e+16 1e+16 0.1 0.1 0.1 -1e+16 -1e+16 1.0 1e-16 3.0 -1.0 1e-16 1e+16 1.0 3.0 1e-16 -1e+16 3.0 1e+16 -1e+16 -1e+16 1e-16 1e-16 1.0 0.1 -1.0 1.0 -1.0 -1.0 1.0 0.1 1.0 3.0 -1.0 1.0 1.0 1e+16 1e+16 1.0 1.0 1e-16 3.0 1e-16 1e-16 -1.0 0.1 -1e+16 1e-16 0.1 0.1 3.0 0.1 1.0 1e+16 1e-16 -1.0 1e+16 1e+16 -1.0 1.0 1e+16 3.0 -1.0 0.1 1e+16 1e+16 -1e+16 0.1 1.0 -1e+16 1.0 -1e+16 -1.0 -1.0 3.0 3.0 -1.0 -1e+16 0.1 1e+16 -1.0 1e-16 1.0 -1.0 -1e+16 1e-16 -1e+16 0.1 -1.0 1e-16 3.0 1.0 3.0 -1.0 1e-16 -1e+16 1e+16 1e-16 -1.0 0.1 0.1 3.0 3.0 -1.0 1.0 -1.0 1e-16 3.0 1e+16 3.0 1e+16 -1e+16 1e-16 3.0 1e-16 -1e+16 1.0 3.0 3.0 1e-16 1e+16 3.0 0.1 3.0 3.0 1.0 -1e+16 1e+16 1e-16 3.0 -1.0 1e-16 0.1 3.0 -1.0 3.0 3.0 1e-16 1e-16 -1e+16 0.1 -1.0 -1.0 -1.0 -1e+16 -1.0 1e-16 0.1 3.0 1e+16 1e+16 -1.0 1e+16 0.1 0.1 1.0 3.0 -1.0 1e+16 1e+16 3.0 -1e+16 0.1 -1e+16 -1e+16 3.0 0.1 1.0 0.1 1e+16 3.0 1e-16 -1.0 0.1 1e+16 1e-16 3.0 1e+16 -1e+16 0.1 1.0 -1.0 -1.0 -1.0 -1.0 1e+16 1e-16 1e+16 -1.0 -1e+16 -1e+16 0.1 3.0 1.0 1e-16 0.1 3.0 1e+16 -1e+16 1.0 0.1 1e+16 0.1 1e+16 0.1 0.1 1.0 -1.0 1.0 -1e+16 1e-16 1.0 3.0 0.1 1e-16 1e+16 1e-16 -1.0 0.1 -1e+16 3.0 -1e+16 1.0 -1.0 -1e+16 1.0 1e-16 1e-16 -1.0 -1e+16 1e+16 1e+16 -1e+16 -1e+16 3.0 3.0 1e-16 -1e+16 3.0 3.0 1e+16 0.1 1e-16 1e+16 -1.0 1.0 3.0 1e+16 -1.0 1e+16 1e-16 1e+16 1.0 -1.0 0.1 -1.0 -1e+16 1e-16 3.0 0.1 -1.0 -1.0 3.0 1.0 -1e+16 3.0 1e-16 1e-16 -1e+16 1.0 -1.0 1.0 1e-16 1.0 -1.0 1e-16 1e+16 1e-16 -1.0 -1e+16 1.0 3.0 1.0 1e+16 1e+16 0.1 1e+16 -1.0 -1.0 3.0 -1e+16 -1e+16 1e+16 1.0 3.0 0.1 1.0 0.1 1e-16 -1e+16 -1.0 3.0 1.0 -1e+16 1.0 1e-16 1.0 -1.0 3.0 3.0 1.0 -1.0 -1.0 3.0 1.0 -1.0 1.0 1e-16 0.1 -1e+16 1e+16 0.1 3.0 -1.0 1.0 1.0 3.0 0.1 1e-16 -1e+16 1.0 1e-16 -1.0 -1.0 1e-16 1e+16 1.0 3.0 1.0 3.0 1e-16 1.0 -1e+16 -1e+16 -1.0 1.0 3.0 1e+16 -1.0 -1.0 0.1 1e-16 3.0 1.0 1.0 3.0 1e-16 -1.0 1.0 -1e+16 1e-16 -1.0 1e+16 1.0 0.1 1e+16 -1e+16 1.0 1.0 3.0 3.0 3.0 1e-16 1e+16 -1e+16 1e-16 0.1 3.0 1.0 3.0 1e+16 1e+16 1.0 1e+16 3.0 -1e+16 1e-16 -1.0 0.1 -1.0 1e+16 1e+16 1e+16 -1.0 0.1 1e+16 1e+16 1e+16 1e-16 0.1 1e+16 1.0 0.1 1e-16 3.0 -1.0 1e+16 -1.0 -1.0 -1.0 0.1 -1.0 -1.0 -1.0 1.0 1.0 -1e+16 1e+16 0.1 1.0 1e-16 0.1 3.0 -1.0 3.0 0.1 -1e+16 1e+16 -1e+16 -1e+16 -1e+16 -1e+16 1e+16 3.0 -1.0 0.1 -1.0 1.0 -1e+16 1e-16 -1.0 -1.0 -1e+16 1e-16 3.0 -1.0 3.0 -1e+16 0.1 0.1 -1.0 -1e+16 3.0 3.0 -1e+16 -1.0 1e-16 0.1 0.1 3.0 1e-16 -1e+16 -1e+16 -1e+16 1.0 3.0 -1.0 3.0 -1e+16 1.0 1e-16 1e+16 1.0 1e-16 1e+16 1.0 3.0 3.0 0.1 3.0 1e+16 3.0 1e+16 3.0 0.1 1e+16 -1e+16 -1e+16 -1e+16 1e-16 1.0 1e+16 3.0 0.1 0.1 1.0 -1e+16 1e-16 3.0 1e-16 -1.0 1e-16 1e+16 1.0 0.1 3.0 0.1 3.0 1.0 1e-16 -1.0 3.0 0.1 0.1 -1.0 0.1 1.0 3.0 1e+16 0.1 1e-16 1.0 -1e+16 -1e+16 -1e+16 -1.0 1.0 3.0 3.0 -1.0 -1.0 -1.0 -1.0 -1e+16 1e-16 -1.0 1e+16 1e+16 1.0 -1e+16 1e-16 3.0 -1.0 0.1 -1e+16 -1e+16 1e+16 1e-16 3.0 -1.0 0.1 -1.0 1.0 0.1 -1e+16 1e+16 3.0]` | `1.5e+33` | `1.5000000000000002e+33` | `1.5e+33` | Alisti |
| `[1e-16 -1.0 3.0 -1e+16 1e-16 1e+16 1e-16 1.0 1.0 -1e+16 1e-16 1e-16 1e+16 1e-16 -1.0 -1.0 -1e+16 1e-16 -1.0 1.0 1.0 -1e+16 1e+16 -1e+16 -1.0 0.1 3.0 -1.0 0.1 1e+16 1e-16 1.0 1e-16 0.1 -1e+16 1e+16 -1.0 -1e+16 -1e+16 -1e+16 0.1 1e-16 3.0 1e+16 -1.0 3.0 -1.0 -1.0 3.0 1.0 0.1 -1.0 1e+16 -1.0 3.0 1.0 1e-16 1e+16 -1e+16 1e-16 0.1 3.0 1.0 -1.0 1e-16 -1.0 3.0 -1.0 -1.0 1e+16 1.0 0.1 1e-16 -1e+16 0.1 1.0 3.0 -1e+16 -1e+16 0.1 0.1 1.0 1e+16 1.0 1.0 0.1 -1.0 0.1 1e+16 3.0 1.0 1e+16 1e+16 3.0 -1e+16 1e+16 1e-16 0.1 0.1 1e+16]` | `[3.0 3.0 1.0 1.0 1e-16 1e+16 1e+16 1e+16 0.1 1.0 3.0 0.1 -1e+16 -1e+16 0.1 -1e+16 1.0 3.0 -1.0 -1.0 1e-16 -1.0 -1e+16 3.0 3.0 -1e+16 1.0 -1e+16 1.0 1e+16 3.0 -1.0 1e+16 0.1 -1e+16 0.1 1e-16 1e-16 -1.0 -1e+16 -1.0 1e-16 -1e+16 1.0 3.0 0.1 0.1 3.0 1e+16 -1e+16 3.0 3.0 -1e+16 3.0 -1.0 3.0 1e+16 3.0 0.1 -1e+16 0.1 3.0 3.0 1e-16 3.0 1e-16 -1.0 1e-16 -1.0 3.0 1e+16 -1e+16 1e+16 -1.0 -1.0 -1.0 0.1 0.1 3.0 1.0 3.0 1e+16 -1.0 1.0 0.1 1e+16 1e+16 -1.0 1e+16 0.1 -1e+16 -1.0 -1.0 1e-16 -1e+16 1.0 -1e+16 -1.0 -1.0 -1e+16]` | `2e+32` | `2.0000000000000005e+32` | `2e+32` | Alisti |
| `[1e-16 1e+16 -1.0 1e+16 0.1 3.0 1e+16 0.1 1.0 -1e+16 -1e+16 1e-16 1e+16 1.0 -1.0 0.1]` | `[-1e+16 -1e+16 1e+16 -1e+16 -1e+16 1.0 1e-16 -1.0 3.0 -1e+16 1e-16 -1e+16 1e-16 1e+16 1e+16 -1e+16]` | `-1e+32` | `-1.0000000000000002e+32` | `-1e+32` | Alisti |
| `[1e+16 1.0 -1e+16]` | `[1.0 1.0 1.0]` | `1.0` | `0.0` | `1.0` | Alisti |

## `max` and `min`

`max` and `min` leave NaN out, as MATLAB does, so their values are checked against `numpy.nanmax` and
`numpy.nanmin`. The index follows MATLAB: the first place in the lane that holds the value. Two things differ.

- A tie of `0` and `-0`. Alisti keeps the first one, as MATLAB. NumPy may keep either: its loops compare the
  values in an order that depends on the length of the lane and on the layout in memory (SIMD).
- A lane whose only number is `-Inf` (or `Inf` for `min`) next to NaN. `numpy.nanargmax` puts `-Inf` where
  NaN was, so in `[NaN, -Inf]` it points at the NaN, index 1. MATLAB and Alisti give 2.

Each lane is listed once. dim 1 runs down a column, dim 2 along a row.

| Function | dim | Lane | Alisti value | Alisti index | NumPy value | NumPy index |
|----------|----:|------|--------------|-------------:|-------------|------------:|
| `max` | 1 | `[0.0, -0.0, -2.0]` | `0.0` | 1 | `-0.0` | 1 |
| `max` | 1 | `[-0.0, 0.0, -2.0]` | `-0.0` | 1 | `0.0` | 1 |
| `max` | 1 | `[nan, -inf, nan]` | `-inf` | 2 | `-inf` | 1 |
| `max` | 1 | `[-0.0, 0.0, nan]` | `-0.0` | 1 | `0.0` | 1 |
| `max` | 1 | `[-0.0, 0.0, 0.0]` | `-0.0` | 1 | `0.0` | 1 |
| `max` | 1 | `[-0.0, -2.0, 0.0]` | `-0.0` | 1 | `0.0` | 1 |
| `min` | 1 | `[0.0, -0.0, 1.0]` | `0.0` | 1 | `-0.0` | 1 |
| `min` | 1 | `[inf, -0.0, 0.0]` | `-0.0` | 2 | `0.0` | 2 |
| `min` | 1 | `[0.0, inf, -0.0]` | `0.0` | 1 | `-0.0` | 1 |
| `min` | 1 | `[-0.0, 0.0, nan]` | `-0.0` | 1 | `0.0` | 1 |
| `min` | 1 | `[0.5, -0.0, 0.0]` | `-0.0` | 2 | `0.0` | 2 |
| `min` | 1 | `[-0.0, 0.0, 0.0]` | `-0.0` | 1 | `0.0` | 1 |
| `min` | 1 | `[0.0, 1.0, -0.0]` | `0.0` | 1 | `-0.0` | 1 |
| `min` | 1 | `[nan, inf, inf]` | `inf` | 2 | `inf` | 1 |
| `max` | 1 | `[-0.0, 0.0]` | `-0.0` | 1 | `0.0` | 1 |
| `max` | 1 | `[0.0, -0.0]` | `0.0` | 1 | `-0.0` | 1 |
| `min` | 1 | `[-0.0, 0.0]` | `-0.0` | 1 | `0.0` | 1 |
| `min` | 1 | `[nan, inf]` | `inf` | 2 | `inf` | 1 |
| `min` | 1 | `[0.0, -0.0]` | `0.0` | 1 | `-0.0` | 1 |
| `max` | 1 | `[0.0, 0.0, -1.0, nan, -0.0]` | `0.0` | 1 | `-0.0` | 1 |
| `max` | 1 | `[-2.0, -0.0, nan, 0.0, -inf, -inf, 0.0, nan]` | `-0.0` | 2 | `0.0` | 2 |
| `max` | 1 | `[-0.0, -1.0, 0.0, nan]` | `-0.0` | 1 | `0.0` | 1 |
| `min` | 1 | `[-0.0, 1.0, 0.0, 0.0, nan, 1.0, 0.0]` | `-0.0` | 1 | `0.0` | 1 |
| `min` | 1 | `[1.0, 0.0, 1.0, -0.0]` | `0.0` | 2 | `-0.0` | 2 |
| `max` | 1 | `[-0.0, -0.0, 0.0]` | `-0.0` | 1 | `0.0` | 1 |
| `max` | 1 | `[nan, 0.0, -0.0]` | `0.0` | 2 | `-0.0` | 2 |
| `max` | 1 | `[-2.0, 0.0, -0.0]` | `0.0` | 2 | `-0.0` | 2 |
| `max` | 1 | `[-0.0, -inf, 0.0]` | `-0.0` | 1 | `0.0` | 1 |
| `max` | 1 | `[0.0, 0.0, -0.0]` | `0.0` | 1 | `-0.0` | 1 |
| `min` | 1 | `[-0.0, 0.5, 0.0]` | `-0.0` | 1 | `0.0` | 1 |
| `min` | 1 | `[-0.0, -0.0, 0.0]` | `-0.0` | 1 | `0.0` | 1 |
| `min` | 1 | `[nan, 0.0, -0.0]` | `0.0` | 2 | `-0.0` | 2 |
| `min` | 1 | `[inf, 0.0, -0.0]` | `0.0` | 2 | `-0.0` | 2 |
| `min` | 1 | `[0.0, 0.0, -0.0]` | `0.0` | 1 | `-0.0` | 1 |
| `min` | 1 | `[0.0, -0.0, inf]` | `0.0` | 1 | `-0.0` | 1 |
| `min` | 1 | `[0.0, -0.0, 0.5]` | `0.0` | 1 | `-0.0` | 1 |
| `max` | 2 | `[nan, -inf]` | `-inf` | 2 | `-inf` | 1 |
| `max` | 1 | `[0.0, -inf, -inf, -2.0, -inf, 0.0, -0.0, -2.0]` | `0.0` | 1 | `-0.0` | 1 |
| `max` | 1 | `[-0.0, 0.0, -1.0]` | `-0.0` | 1 | `0.0` | 1 |
| `max` | 2 | `[0.0, nan, 0.0, 0.0, 0.0, -0.0, 0.0, 0.0, -0.0]` | `0.0` | 1 | `-0.0` | 1 |
| `min` | 2 | `[0.0, nan, 0.0, 0.0, 0.0, -0.0, 0.0, 0.0, -0.0]` | `0.0` | 1 | `-0.0` | 1 |
| `max` | 1 | `[0.0, -0.0, -1.0, -1.0, -0.0]` | `0.0` | 1 | `-0.0` | 1 |
| `min` | 2 | `[nan, inf, inf]` | `inf` | 2 | `inf` | 1 |
| `min` | 1 | `[-0.0, 1.0, 0.0]` | `-0.0` | 1 | `0.0` | 1 |
| `max` | 2 | `[0.0, 0.0, 0.0, -0.0, -1.0, -1.0, 0.0, -0.0, -0.0]` | `0.0` | 1 | `-0.0` | 1 |
| `max` | 1 | `[0.0, nan, -0.0, 0.0, 0.0, 0.0, -2.0, -0.0]` | `0.0` | 1 | `-0.0` | 1 |
| `min` | 2 | `[nan, inf]` | `inf` | 2 | `inf` | 1 |
| `max` | 1 | `[nan, -inf, -inf]` | `-inf` | 2 | `-inf` | 1 |
| `max` | 1 | `[0.0, -inf, -0.0]` | `0.0` | 1 | `-0.0` | 1 |
| `max` | 1 | `[0.0, -0.0, -inf]` | `0.0` | 1 | `-0.0` | 1 |
| `max` | 1 | `[-2.0, -0.0, 0.0]` | `-0.0` | 2 | `0.0` | 2 |
| `max` | 1 | `[-inf, 0.0, -0.0]` | `0.0` | 2 | `-0.0` | 2 |
| `max` | 1 | `[0.0, -0.0, -0.0]` | `0.0` | 1 | `-0.0` | 1 |
| `min` | 1 | `[-0.0, inf, 0.0]` | `-0.0` | 1 | `0.0` | 1 |
| `min` | 1 | `[1.0, 0.0, -0.0]` | `0.0` | 2 | `-0.0` | 2 |
| `min` | 1 | `[0.0, -0.0, -0.0]` | `0.0` | 1 | `-0.0` | 1 |
| `max` | 1 | `[0.0, -inf, -inf, 0.0, -0.0]` | `0.0` | 1 | `-0.0` | 1 |
| `max` | 2 | `[nan, -inf, nan]` | `-inf` | 2 | `-inf` | 1 |
| `min` | 2 | `[nan, nan, inf]` | `inf` | 3 | `inf` | 1 |

## Linear algebra and convolution (`numeric.js`)

NumPy sends these to BLAS and LAPACK, whose last bits change from one machine to another. Alisti runs one
fixed algorithm (LU with partial pivoting, Dot2 for `conv`). Both are measured here against the exact value
in fractions: the error is the largest gap over the values, over the largest exact value. Only finite cases
of `numeric.json` with a condition number up to 1e12 count. Complex matrices (square only, as
`numpy.linalg.solve` takes them) go against the exact value in Gaussian rationals, with |z| as the size.

| Function | Cases | Bits differ | Alisti closer | NumPy closer | Worst Alisti error | Worst NumPy error |
|----------|-------|-------------|---------------|--------------|--------------------|-------------------|
| `det` and `numpy.linalg.det` | 164 | 113 | 84 | 29 | 2.4e-11 | 5.4e-11 |
| `inv` and `numpy.linalg.inv` | 164 | 115 | 67 | 32 | 2.3e-11 | 5.1e-11 |
| `A \ b` and `numpy.linalg.solve` | 191 | 117 | 66 | 37 | 2.3e-11 | 5.3e-11 |
| `conv` and `numpy.convolve` | 282 | 161 | 85 | 0 | 1e-16 | 2.4e-16 |
| `det`, complex | 177 | 149 | 117 | 32 | 6.8e-15 | 1e-14 |
| `inv`, complex | 177 | 145 | 76 | 64 | 6.7e-15 | 1e-14 |
| `A \ b`, complex | 185 | 158 | 85 | 69 | 6.6e-15 | 1e-14 |
| `conv`, complex | 334 | 223 | 126 | 0 | 1e-16 | 2.1e-16 |

## Complex numbers (`complex.js`)

Every operation and function on complex numbers against NumPy's complex128 ufuncs, on the cases of
`complex.json`. `x ^ y` with an infinite or NaN part can give a zero whose sign comes from a NaN inside
glibc's `cpow`; the sign of that NaN depends on the CPU (negative on x86-64, positive on ARM64), so the
third column counts those zeros, where only the sign differs. The last one counts MATLAB's conventions:
the `angle` of a zero is 0, and `z ^ 0` with a NaN in `z` is NaN, where NumPy gives 1.

| Function | Cases | Bit for bit | Sign of a zero from a NaN | MATLAB's convention |
|----------|------:|------------:|--------------------------:|--------------------:|
| `sqrt` | 1941 | 1941 | 0 | 0 |
| `exp` | 1941 | 1941 | 0 | 0 |
| `log` | 1941 | 1941 | 0 | 0 |
| `log10` | 1941 | 1941 | 0 | 0 |
| `log2` | 1941 | 1941 | 0 | 0 |
| `sin` | 1941 | 1941 | 0 | 0 |
| `cos` | 1941 | 1941 | 0 | 0 |
| `tan` | 1941 | 1941 | 0 | 0 |
| `sinh` | 1941 | 1941 | 0 | 0 |
| `cosh` | 1941 | 1941 | 0 | 0 |
| `tanh` | 1941 | 1941 | 0 | 0 |
| `abs` | 1941 | 1941 | 0 | 0 |
| `angle` | 1941 | 1938 | 0 | 3 |
| `asin` | 4941 | 4941 | 0 | 0 |
| `acos` | 4941 | 4941 | 0 | 0 |
| `atan` | 4941 | 4941 | 0 | 0 |
| `asinh` | 4941 | 4941 | 0 | 0 |
| `acosh` | 4941 | 4941 | 0 | 0 |
| `atanh` | 4941 | 4941 | 0 | 0 |
| `expm1` | 4941 | 4941 | 0 | 0 |
| `log1p` | 4941 | 4941 | 0 | 0 |
| `add` | 13500 | 13500 | 0 | 0 |
| `sub` | 13500 | 13500 | 0 | 0 |
| `mul` | 13500 | 13500 | 0 | 0 |
| `div` | 13500 | 13500 | 0 | 0 |
| `pow` | 13500 | 12903 | 521 | 76 |

## `fft`, `ifft` and `numpy.fft`

NumPy runs pocketfft. Alisti runs its own mixed radix algorithm with Bluestein for large primes, so the
last bits differ. Both against the exact DFT (mpmath, 60 digits), lanes of `fourier.json` up to 257
values. The error is the largest gap over the lane, in units of eps times the 2-norm of the input.

| Cases | Bits differ | Alisti closer | NumPy closer | Worst Alisti error | Worst NumPy error |
|------:|------------:|--------------:|-------------:|-------------------:|------------------:|
| 160 | 154 | 56 | 91 | 4.1 | 5 |

## `eig`, `roots`, `svd` and `norm` against LAPACK

NumPy sends these to LAPACK. Alisti runs Jacobi rotations (symmetric and Hermitian `eig`, `svd`),
EISPACK's Hessenberg QR (other real `eig`, `roots`) and single shift QR as `zlahqr` (other complex
`eig`, `roots`). test_eigen.py checks every value against mpmath, and against NumPy's within 1e-9 of
the scale where the eigenvalues are apart. The bits differ. A symmetric or Hermitian matrix is
compared here with `numpy.linalg.eigvalsh`, in ascending order as MATLAB. For any other
matrix the order of the eigenvalues is the order of the Schur form, which can differ from LAPACK's.
`roots` puts the roots at 0 first, as MATLAB; NumPy puts them last (the table moves them first).
A column of V in `[V, D] = eig(A)` can differ from MATLAB's by a factor of -1, or of a complex number of
size 1.

| Function | Cases | Bits differ | Same order as NumPy |
|----------|------:|------------:|--------------------:|
| `eig` | 397 | 325 | 269 |
| `eig (Hermitian)` | 67 | 61 | 67 |
| `eig (complex)` | 238 | 200 | 216 |
| `eig (symmetric)` | 158 | 91 | 158 |
| `norm` | 572 | 394 | 572 |
| `norm (complex)` | 368 | 262 | 368 |
| `roots` | 284 | 243 | 223 |
| `roots (complex)` | 202 | 187 | 158 |
| `svd` | 722 | 608 | 722 |
| `svd (complex)` | 368 | 328 | 368 |

`[V, D] = eig(A)` of a matrix that is not symmetric or Hermitian: both sides balance A first
(EISPACK's balanc and cbal, LAPACK's dgebal and zgebal) and are backward stable for the balanced
matrix, which test_eigen.py checks. When the balancing scales span many powers of 2, |A v - lambda v|
can be far larger than eps ||A|| on both sides.
Columns within 16 n eps ||A||_F |v|, of 2845 in 635 matrices: Alisti 2797, NumPy 2805.

`[U, S, V] = svd(A)`: LAPACK's signs of the columns differ from machine to machine; Alisti makes the
largest value of each column of V (of U when A is wide) real and positive. test_eigen.py checks
U' U = I, V' V = I and A = U S V' within 8 max(m, n) eps, with ' the conjugate transpose.

## `cov`, `corrcoef` and `unique` against NumPy's own

Alisti's `cov` takes the steps of `numpy.cov`, but each sum of products is Dot2, as `A * B` does
(decision 1). `numpy.cov` sends them to BLAS, whose last bit depends on the machine. `corrcoef` divides as
`numpy.corrcoef`, then puts an exact 1 on the diagonal, as MATLAB's `corrcoef` does, where NumPy can leave
`0.9999999999999998`. The cases are those of the data battery with two rows or more (`numpy.cov` takes a
single row as one variable).

| Function | Values | Same bits | 1 ULP | 2 ULPs | 3 ULPs | 4 or more | Other | Diagonal set to 1 |
|----------|-------:|----------:|------:|-------:|-------:|----------:|------:|------------------:|
| `cov` | 51407 | 34096 | 4644 | 3097 | 1813 | 3533 | 4224 | 0 |
| `corrcoef` | 25706 | 18563 | 2167 | 1580 | 973 | 2255 | 0 | 168 |

"Other" counts values where one side is NaN or infinity and the other is not, or the sign of a zero
differs: the Dot2 sum and BLAS add in another order, which matters once a value overflows or cancels.
Many matrices of the battery mix values far apart in size (1e16 next to 1), where a sum cancels.

Where `cov` differs and both values are finite, the exact value (the exact sum of products of the same
centered columns, times `1 / fact`, rounded once) is nearer Alisti's in 11899 values,
nearer NumPy's in 507, and as near both in 681.

`unique` keeps each NaN apart, as MATLAB. `numpy.unique` merges them unless `equal_nan=False`, which is
Alisti's reference. Of the 958 `unique` cases, 230 hold more than one NaN, so `numpy.unique` with
its default gives fewer values there.

`mode` and `cumtrapz` have no NumPy function. Their references are `numpy.unique` with counts and SciPy's
`cumulative_trapezoid` steps on NumPy, which Alisti matches bit for bit.

## `rank`, `pinv` and `expm`

`rank` and `pinv` count the singular values of Alisti's `svd` (one-sided Jacobi) above tol. MATLAB's
default tol is `max(size(A)) * eps(norm(A))`; NumPy's is `S.max() * max(M, N) * eps`, up to twice as large.

- `rank`: in 648 of 648 cases `numpy.linalg.matrix_rank` with the same tol gives the
  same count. With NumPy's own default tol the count differs in 1 case: there a singular value lies between the two defaults.
- `pinv` (default tol, the same r on both sides, 440 cases): the same bits as `numpy.linalg.pinv`
  in 26. NumPy's `pinv` goes through LAPACK's SVD and BLAS. Against the exact pseudo-inverse
  (mpmath, cut to the same r), Alisti is nearer in 350 cases, NumPy in 64,
  and they tie in 26. The largest gap between the two is 6.65e-13 of the size
  of the result (Frobenius norm).
- `expm` (NumPy has none; 1050 cases with a finite, normal result): against mpmath's `expm`, the
  relative error in the 1-norm, in units of n u max(1, ||A||_1) with u = 2^-53, is at most
  2.31, with half the cases below 0.0868 and 90% below 0.495. The test allows 16.
  Of the 25028 values, 10740 are the exact value rounded once.

## Matrix power, `qr`, `chol` and `cond`

NumPy hands these to BLAS and LAPACK, whose last bits change from one machine to another. Alisti runs one fixed
algorithm for each. The largest gap is relative to the largest value of the result. In `chol` and `cond` it comes
from matrices near singular, which make any rounding grow.

| Alisti | numpy.linalg | Cases | Same bits | Values | Equal values | Largest gap |
|--------|--------------|------:|----------:|-------:|-------------:|------------:|
| `A^p`, p whole from 0 to 25 | `matrix_power` | 450 | 159 | 7179 | 3160 | 1.7e-15 |
| `qr`, cond(A) below 1e8 | `qr` | 263 | 62 | 8215 | 3910 | 1.6e-15 |
| `chol` | `cholesky` | 576 | 144 | 9872 | 7139 | 2.7e-09 |
| `cond`, below 1e8 | `cond` | 816 | 312 | 816 | 312 | 3.1e-10 |

Against the exact power (fractions, p from 2 up), Alisti is nearer in 2981 values, NumPy in 1033,
and they tie in 2064. Alisti gives the exact value rounded once in 3104, NumPy in 2106.

`lu`, `null` and `orth` have no function in NumPy. `test_linalg.py` checks them against the exact values.

## `A \ b` with dependent columns

When `A` has more rows than columns and its columns depend on each other, many answers leave the same least
residual. `numpy.linalg.lstsq` gives the shortest of them. Alisti gives a basic one, as MATLAB: QR with column
pivoting, and 0 for each column past the rank. So the values differ, and the residual does not.

- 560 systems of the battery have more rows than columns. 154 of them have dependent columns
  (`numpy.linalg.matrix_rank`).
- In 129 of the 154 the answer differs from that of `numpy.linalg.lstsq`. In the others the two
  are the same, as when the columns left out are all 0.
- Alisti's answer is up to 1.82 times as long as NumPy's (2-norm).
- The two residuals differ by 1.7e-16 of the size of the problem at most.

## Command line (engine)

Lines of the engine battery whose value differs from the same line computed with NumPy. Each one calls a
function above. The last column computes the line again with every function correctly rounded and the
arithmetic as IEEE 754, and says which side matches it.

None.

## Lines and scripts

The tests compare every line and every script with the reference, value by value. A value may differ only when
it comes from a function without one right answer (`sin`, `exp`, `randn`, `gamma`, the distributions and the
others of `INEXACT` in `tests/oracle.py`), in its own line or in a line that made a variable it reads. Every
other value must be the same double. This table has each value that is not the double of the reference, in
the batteries where one is: `engine.json` (24788 lines), `numbers.json` (1302 lines), `stats.json` (4231 lines), `interp.json` (25833 lines), `program.json` (706 scripts), `doc.json` (1276 examples).
For the distributions and for `gamma`, `erf` and the like the reference is the exact value, rounded once.

| Battery | Script, by its first line | Line | Values | Largest difference | Functions behind the value |
|---------|---------------------------|------|-------:|-------------------:|----------------------------|
| doc | `[R, P, RL, RU] = corrcoef([1 2 3 4 5 6], [2 3 5 4 6 8])` | `P, at the end of the script` | 1 | 4 ULP | erfinv, log, tanh, tcdf |
| doc | `[R, P, RL, RU] = corrcoef([1 2 3 4 5 6], [2 3 5 4 6 8])` | `[R, P, RL, RU] = corrcoef([1 2 3 4 5 6], [2 3 5 4 6 8])` | 1 | 4 ULP | erfinv, log, tanh, tcdf |
| doc | `binopdf(0:4, 4, 0.5)` | `ans, at the end of the script` | 1 | 1 ULP | binopdf |
| doc | `binopdf(0:4, 4, 0.5)` | `binopdf(0:4, 4, 0.5)` | 1 | 1 ULP | binopdf |
| doc | `erfc(10)` | `ans, at the end of the script` | 1 | 1 ULP | erfc |
| doc | `erfc(10)` | `erfc(10)` | 1 | 1 ULP | erfc |
| doc | `gammaln(10)` | `ans, at the end of the script` | 1 | 1 ULP | gammaln |
| doc | `gammaln(10)` | `gammaln(10)` | 1 | 1 ULP | gammaln |
| doc | `normcdf(130, 100, 15, 'upper')` | `ans, at the end of the script` | 1 | 1 ULP | normcdf |
| doc | `normcdf(130, 100, 15, 'upper')` | `normcdf(130, 100, 15, 'upper')` | 1 | 1 ULP | normcdf |
| doc | `normpdf([90 100 110], 100, 15)` | `ans, at the end of the script` | 1 | 1 ULP | normpdf |
| doc | `normpdf([90 100 110], 100, 15)` | `normpdf([90 100 110], 100, 15)` | 1 | 1 ULP | normpdf |
| doc | `p = 2 * tcdf(-abs(2.5), 18)` | `p = 2 * tcdf(-abs(2.5), 18)` | 1 | 2 ULP | tcdf |
| doc | `p = 2 * tcdf(-abs(2.5), 18)` | `p, at the end of the script` | 1 | 2 ULP | tcdf |
| doc | `p = normcdf([-1 1]);` | `ans, at the end of the script` | 1 | 1 ULP | normcdf |
| doc | `p = normcdf([-1 1]);` | `p = normcdf([-1 1]);` | 1 | 1 ULP | normcdf |
| doc | `p = normcdf([-1 1]);` | `p(2) - p(1)` | 1 | 1 ULP | normcdf |
| doc | `p = normcdf([-1 1]);` | `p, at the end of the script` | 1 | 1 ULP | normcdf |
| doc | `poisspdf(0:3, 2)` | `ans, at the end of the script` | 1 | 1 ULP | poisspdf |
| doc | `poisspdf(0:3, 2)` | `poisspdf(0:3, 2)` | 1 | 1 ULP | poisspdf |
| doc | `sum(binopdf(0:2, 50, 0.01))` | `ans, at the end of the script` | 1 | 2 ULP | binopdf |
| doc | `sum(binopdf(0:2, 50, 0.01))` | `sum(binopdf(0:2, 50, 0.01))` | 1 | 2 ULP | binopdf |
| interp |  | `cosd([0 30 45 60 90 180 270 360])` | 1 | 1 ULP | cosd |
| interp |  | `sind([0 30 45 60 90 180 270 360; -30 -45 -60 -90 -180 -270 390 750])` | 1 | 1 ULP | sind |
| numbers |  | `beta(2^53, 2)` | 1 | 1 ULP | beta |
| numbers |  | `beta(5, 2^53)` | 1 | 1 ULP | beta |
| numbers |  | `beta([1 2 3], 2^53)` | 1 | 1 ULP | beta |
| numbers |  | `erfc(-1)` | 1 | 1 ULP | erfc |
| numbers |  | `erfc(10)` | 1 | 1 ULP | erfc |
| numbers |  | `erfc(3)` | 1 | 1 ULP | erfc |
| numbers |  | `erfc([0.29 -0.11; 3.1 -2.9])` | 1 | 1 ULP | erfc |
| numbers |  | `erfc([1 2; 3 4])` | 1 | 1 ULP | erfc |
| numbers |  | `erfc([3 1 2])` | 1 | 1 ULP | erfc |
| numbers |  | `erfc([3; 1])` | 1 | 1 ULP | erfc |
| numbers |  | `erfinv([0 -0.5; 0.9 -0.2])` | 1 | 1 ULP | erfinv |
| numbers |  | `gammaln(1e17)` | 1 | 1 ULP | gammaln |
| program | `% A buyer tests n parts of a lot and takes the lot when at most c of t` | `plot(100 * rate, 100 * taken)` | 3 | 30 ULP | binopdf, plot |
| program | `% A buyer tests n parts of a lot and takes the lot when at most c of t` | `taken, at the end of the script` | 1 | 25 ULP | binopdf |
| program | `% A buyer tests n parts of a lot and takes the lot when at most c of t` | `taken(j) = sum(binopdf(0:c, n, rate(j)));` | 17 | 2 ULP | binopdf |
| program | `% A buyer tests n parts of a lot and takes the lot when at most c of t` | `bad = 100 * sum(binopdf(0:c, n, 0.06));` | 3 | 2 ULP | binopdf |
| program | `% A buyer tests n parts of a lot and takes the lot when at most c of t` | `good = 100 * sum(binopdf(0:c, n, 0.01));` | 2 | 2 ULP | binopdf |
| program | `% A buyer tests n parts of a lot and takes the lot when at most c of t` | `bad, at the end of the script` | 1 | 1 ULP | binopdf |
| program | `% A buyer tests n parts of a lot and takes the lot when at most c of t` | `good, at the end of the script` | 1 | 1 ULP | binopdf |
| program | `% Areas by integral. It picks its own points, and adds more where the` | `plot(fine, erf(fine), z, share, 'o')` | 1 | 1 ULP | erf, exp, plot |
| program | `% The goals of each team in a football match follow a Poisson law. The` | `imagesc(goals, goals, 100 * P)` | 1 | 14 ULP | imagesc, poisspdf |
| program | `% The goals of each team in a football match follow a Poisson law. The` | `P = poisspdf(goals, home)' * poisspdf(goals, away);` | 1 | 10 ULP | poisspdf |
| program | `% The goals of each team in a football match follow a Poisson law. The` | `P, at the end of the script` | 1 | 10 ULP | poisspdf |
| program | `% The goals of each team in a football match follow a Poisson law. The` | `[best, k] = max(P(:));` | 1 | 1 ULP | poisspdf |
| program | `% The goals of each team in a football match follow a Poisson law. The` | `best, at the end of the script` | 1 | 1 ULP | poisspdf |
| program | `% Two groups of plants, one with fertilizer. Is the difference of the` | `plot(x, tcdf(x, nu), x, normcdf(x), '--')` | 2 | 9 ULP | normcdf, plot, tcdf |
| program | `% Two groups of plants, one with fertilizer. Is the difference of the` | `p = 2 * tcdf(-abs(t), nu);` | 1 | 3 ULP | tcdf |
| program | `% Two groups of plants, one with fertilizer. Is the difference of the` | `p, at the end of the script` | 1 | 3 ULP | tcdf |
| stats |  | `tcdf(-1e200, 0.5)` | 1 | 14 ULP | tcdf |
| stats |  | `binopdf(3, 10, 0.5)` | 1 | 2 ULP | binopdf |
| stats |  | `normpdf([1 2 3]')` | 1 | 2 ULP | normpdf |
| stats |  | `binopdf(0:4, 4, 0.5)` | 1 | 1 ULP | binopdf |
| stats |  | `normcdf([-1 1])` | 1 | 1 ULP | normcdf |
| stats |  | `normpdf([-1 0 1])` | 1 | 1 ULP | normpdf |
| stats |  | `normpdf([1 2; 3 4], 2, [1 2; 3 4])` | 1 | 1 ULP | normpdf |
| stats |  | `normpdf([1 2], [1; 2])` | 1 | 1 ULP | normpdf |
| stats |  | `normpdf(true)` | 1 | 1 ULP | normpdf |
| stats |  | `poisspdf(0:3, 2)` | 1 | 1 ULP | poisspdf |
| stats |  | `poisspdf(2, [1 2; 3 4])` | 1 | 1 ULP | poisspdf |
| stats |  | `tcdf(-1e10, 1)` | 1 | 1 ULP | tcdf |
| stats |  | `tcdf(1, Inf)` | 1 | 1 ULP | tcdf |
| stats |  | `tcdf(2.571, 5, 'upper')` | 1 | 1 ULP | tcdf |
| stats |  | `tcdf([-1 0 1], [1 2 3])` | 1 | 1 ULP | tcdf |
