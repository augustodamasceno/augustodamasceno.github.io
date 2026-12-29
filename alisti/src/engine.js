/*
  Alisti Engine

  Copyright (c) 2026, Augusto Damasceno.
  All rights reserved.

  SPDX-License-Identifier: BSD-2-Clause
*/
/*Evaluates one line. Needs literal.js, arithmetic.js, functions.js, matrix.js, data.js, text.js, random.js,
 * syntax.js, cell.js and figure.js.
 * Tests: alisti/tests/engine.test.js and test_engine.py.
 *
 * A value is a number or a matrix (matrix.js). Math functions and + - .* ./ .^ work value by value, as NumPy ufuncs,
 * with broadcasting. * of two matrices is the matrix product, / and \ solve (numeric.js), and ^ with a square matrix is
 * the matrix power (linalg.js).
 * x(k) and x(i, j) are counted from 1, as in MATLAB. One index counts down the columns. end inside an index is the
 * last place, : is every place. x(k) = v and x(i, j) = v change those places and grow x when needed, with zeros.
 * x(k) = [] deletes.
 * The data functions of data.js take MATLAB's call forms: sum(A) works along the first size that is not 1, sum(A, dim)
 * along dim. [m, i] = max(x) fills several names with the outputs of one call, as in MATLAB; ~ skips one.
 * 'text' is a char array. Arithmetic takes its codes, as MATLAB: 'a' + 1 is 98. Joins, indexes, transpose, reshape,
 * repmat, size and sort keep it text. A function that MATLAB may not take text in gives the error text instead.
 * "text" is a string array: + joins strings, and a number or a char array put with strings becomes a string, as
 * num2str writes it. Joins, indexes, transpose, reshape, repmat and size work on strings. Other uses give strop.
 * plot, semilogy, loglog, scatter, bar, histogram, plot3, surf, mesh, imagesc and text give what to draw; title,
 * labels, legend, grid, hold, axis, subplot, colorbar and view change the figure. The page draws and keeps the
 * figures. hold on is hold('on'), as MATLAB.
 * Complex numbers, as MATLAB's: 2i and the constants i and j, which a variable may hide. Arithmetic on them is
 * NumPy's complex128 (complex.js). sqrt, log, log10 and log2 of a negative number, and a negative number to a power
 * that is not whole, give complex results, as MATLAB (NumPy's numpy.emath). A result whose imaginary parts are all 0
 * becomes real, as MATLAB; indexes, joins and shapes keep the value complex. < > <= >= compare the real parts, as
 * MATLAB; == and ~= compare both. A function that does not take a complex value there gives the error complex, or
 * realonly where MATLAB takes real numbers only.
 * Cell arrays and structs, as MATLAB's (matrix.js, cell.js): {1, 'a'}, c{k} for what a place holds, c(k) for a cell array
 * of some places, s.a for a field, s(k) for a struct of a struct array, and steps in a row, as s.list{2}(3). c{:} and
 * s.a of a struct array give a list of values: each is a value of its own in a call, in [ ], in { } and in an index,
 * and [a, b] = c{:} takes them in order. Anywhere else a list must have one value. s.a.b{3} = v makes what is not there
 * yet. A function that does not take a cell array or a struct gives the error cellop or structop. */
(function (A) {
  'use strict';
  const ARITH = { '+': 'add', '-': 'sub', '*': 'mul', '/': 'div', '^': 'pow', '.*': 'mul', './': 'div', '.^': 'pow' };
  // Functions of the engine itself, beside the math functions of functions.js: [fewest, most] values.
  const SPECIAL = {
    linspace: [2, 3], size: [1, Infinity], numel: [1, Infinity], length: [1, 1], zeros: [0, 2], ones: [0, 2],
    NaN: [0, 2], nan: [0, 2], Inf: [0, 2], inf: [0, 2],
    eye: [0, 2], rand: [0, 2], randn: [0, 2], rng: [1, 1], reshape: [2, 3], repmat: [2, 3], true: [0, 2], false: [0, 2],
    randperm: [1, 2], strings: [0, 2], missing: [0, 0], ishold: [0, 1],
  };
  // Functions that end in sizes, with how many values they take before a third size. Sizes of 1 after the second change
  // nothing, as MATLAB: zeros(2, 3, 1) is zeros(2, 3).
  const SIZED = { zeros: 2, ones: 2, NaN: 2, nan: 2, Inf: 2, inf: 2, eye: 2, rand: 2, randn: 2, true: 2, false: 2, strings: 2, cell: 2, randi: 3,
    reshape: 3, repmat: 3 };
  // Functions that are the same on the real and on the imaginary part, and the places of the values that may be complex.
  const LINEAR = { deg2rad: [0], rad2deg: [0], detrend: [0], gradient: [0], polyint: [0, 1], polyder: [0], conv2: [0, 1], movmean: [0], accumarray: [1],
    spline: [1], xcorr: [0, 1] };
  // Logic functions: [fewest, most] values. They give logical arrays, as MATLAB.
  const LOGIC = {
    logical: [1, 1], not: [1, 1], and: [2, 2], or: [2, 2], xor: [2, 2], isnan: [1, 1], isinf: [1, 1], isfinite: [1, 1],
    isempty: [1, 1], islogical: [1, 1],
  };
  // Functions that take a logical array as it is. Every other one takes its 0 and 1 as numbers, as double(x).
  const LOGICAL_FIRST = new Set(['sort', 'max', 'min', 'cummax', 'cummin', 'find', 'median', 'mode', 'roots']);
  const KEEP_LOGICAL = new Set(['size', 'numel', 'length', 'reshape', 'repmat', 'logical', 'not', 'and', 'or', 'xor',
    'isempty', 'islogical', 'string', 'any', 'all', 'fliplr', 'flipud', 'circshift', 'horzcat', 'vertcat', 'cat', 'unique', 'diag',
    'triu', 'tril', 'meshgrid']);
  // Comparisons value by value, as NumPy's: NaN is not equal to anything, -0 equals 0.
  const COMPARE = {
    '==': (x, y) => (x === y ? 1 : 0), '~=': (x, y) => (x !== y ? 1 : 0), '<': (x, y) => (x < y ? 1 : 0),
    '<=': (x, y) => (x <= y ? 1 : 0), '>': (x, y) => (x > y ? 1 : 0), '>=': (x, y) => (x >= y ? 1 : 0),
  };
  // The data functions of data.js: [fewest, most] values.
  const DATA = {
    sum: [1, 2], prod: [1, 2], mean: [1, 2], median: [1, 2], cumsum: [1, 2], cumprod: [1, 2], cummax: [1, 2], cummin: [1, 2],
    var: [1, 3], std: [1, 3],
    max: [1, 3], min: [1, 3], sort: [1, 3], find: [1, 3], any: [1, 2], all: [1, 2], diff: [1, 3], trapz: [1, 3],
    cumtrapz: [1, 3], mode: [1, 2], unique: [1, 4], cov: [1, 4], corrcoef: [1, 6],
  };
  // Reductions that MATLAB takes over all values of [] when no dim is given: sum([]) is 0, mean([]) is NaN.
  const REDUCE = new Set(['sum', 'prod', 'mean', 'median', 'var', 'std', 'any', 'all', 'mode']);
  // How many outputs a call can give, as in MATLAB: [m, i] = max(x), [B, I] = sort(x), [r, c] = size(A),
  // [r, c, v] = find(X). max(A, B) and size(A, dim) give one.
  const outputsOf = (name, count) => {
    if (name === 'max' || name === 'min') return count === 2 ? 1 : 2;
    if (name === 'size') return count === 1 ? 2 : 1;
    if (own(A.fuzzy.OUTPUTS, name)) return A.fuzzy.OUTPUTS[name];
    if (own(A.solve.OUTPUTS, name)) return A.solve.OUTPUTS[name];
    if (own(A.interp.OUTPUTS, name)) return A.interp.OUTPUTS[name];
    if (own(A.sets.OUTPUTS, name)) return A.sets.OUTPUTS[name];
    if (own(A.helpers.OUTPUTS, name)) return A.helpers.OUTPUTS[name];
    if (own(A.stats.OUTPUTS, name)) return A.stats.OUTPUTS[name];
    if (own(A.signal.FUNCTIONS, name)) return A.signal.outputs(name, count);
    if (own(A.control.OUTPUTS, name)) return A.control.OUTPUTS[name];
    if (own(A.optim.OUTPUTS, name)) return A.optim.OUTPUTS[name];
    if (own(A.schur.OUTPUTS, name)) return A.schur.OUTPUTS[name];
    if (own(A.pattern.OUTPUTS, name)) return A.pattern.OUTPUTS[name];
    if (name === 'feval' || name === 'deal' || name === 'eval') return Infinity;
    return { sort: 2, var: 2, std: 2, find: 3, eig: 2, svd: 3, meshgrid: 2, mode: 3, unique: 3, cellfun: Infinity, arrayfun: Infinity,
      structfun: Infinity, strsplit: 2,
      lu: 3, qr: 2, chol: 2, polyval: 2, polyfit: 3, filter: 2, log2: 2, corrcoef: 4 }[name] || 1;
  };
  // Numerical methods of numeric.js: [fewest, most] values. interp1
  // and norm take a word such as 'linear' or 'fro' at the place given here.
  const NUMERIC = {
    polyval: [2, 4], polyfit: [3, 3], interp1: [2, 5], conv: [2, 3], filter: [3, 5], det: [1, 1], inv: [1, 1],
    norm: [1, 2], fft: [1, 3], ifft: [1, 4], eig: [1, 1], roots: [1, 1], svd: [1, 2],
    rank: [1, 2], pinv: [1, 2], expm: [1, 1], conv2: [2, 3],
    lu: [1, 2], qr: [1, 2], chol: [1, 2], cond: [1, 2], null: [1, 2], orth: [1, 2],
  };
  // Functions that build or move arrays, and the products of vectors and matrices: [fewest, most] values.
  const ARRAY = { fliplr: [1, 1], flipud: [1, 1], circshift: [2, 3], horzcat: [0, Infinity], vertcat: [0, Infinity], cat: [1, Infinity],
    meshgrid: [1, 2], logspace: [2, 3], dot: [2, 3], cross: [2, 3], kron: [2, 2], trace: [1, 1], diag: [1, 2], triu: [1, 2],
    tril: [1, 2], gray: [0, 1], hot: [0, 1], jet: [0, 1], cool: [0, 1] };
  // Names that a script may use for its own variables and functions, as MATLAB: these came after scripts that use them.
  const FREE = new Set(['area', 'colormap', 'cool', 'errorbar', 'gray', 'hot', 'jet', 'polarplot', 'shading', 'box', 'cummax', 'cummin',
    'histcounts', 'interp2', 'spline', 'pchip', 'arrayfun', 'structfun', 'sind', 'cosd', 'tand', 'deg2rad', 'rad2deg',
    'deval', 'ishold', 'xlim', 'ylim', 'zlim', 'clim', 'rlim', 'thetalim', 'xline', 'yline',
    ...Object.keys(A.handles.FUNCTIONS), 'strings', 'missing', 'ismissing', 'nnz', 'flip', 'rot90', 'sub2ind', 'ind2sub', 'accumarray', 'ismember', 'union', 'intersect', 'setdiff', 'setxor',
    'sortrows', 'randi', 'magic', 'isvector', 'isrow', 'iscolumn', 'isscalar', 'ismatrix', 'eps', 'realmax', 'realmin',
    'error', 'warning', 'MException', 'throw', 'rethrow', 'assert', 'nargin', 'nargout', 'narginchk', 'feval', 'eval', 'func2str', 'str2func', 'tic', 'toc',
    'quantile', 'prctile', 'iqr', 'skewness', 'kurtosis', 'movmean', 'zscore', 'normpdf', 'normcdf', 'norminv', 'tcdf', 'binopdf', 'poisspdf',
    'polyder', 'polyint', 'deconv', 'residue', 'gradient', 'fftshift', 'ifftshift', 'fft2', 'ifft2', 'xcorr', 'hann', 'hamming', 'butter', 'freqz', 'filtfilt', 'detrend', 'unwrap',
    'tf', 'ss', 'feedback', 'series', 'parallel', 'pole', 'zero', 'dcgain', 'evalfr', 'c2d', 'step', 'impulse', 'lsim', 'bode', 'nyquist', 'rlocus', 'margin',
    'integral2', 'quadgk', 'quad', 'quadl', 'quadv', 'del2', 'ode15s', 'fsolve', 'lsqcurvefit', 'lsqnonneg', 'linprog', 'quadprog',
    'regexp', 'regexpi', 'regexprep', 'sscanf', 'split', 'join', 'extractBetween', 'extractBefore', 'extractAfter', 'pad', 'strip', 'erase',
    'barh', 'pie', 'scatter3', 'fplot', 'boxplot', 'patch', 'xticks', 'yticks', 'xticklabels', 'yticklabels', 'xscale', 'yscale', 'zscale', 'sgtitle', 'yyaxis',
    ...Object.keys(A.types.FUNCTIONS), ...Object.keys(A.helpers.FUNCTIONS), 'strncmpi', 'isequaln']);
  const WORD_AT = { interp1: 3, norm: 1, svd: 1, conv: 2, conv2: 2, lu: 1, qr: 1, chol: 1, cond: 1 };
  // Bits and bases of whole numbers (bits.js): [fewest, most] values.
  const BITS = { bitand: [2, 2], bitor: [2, 2], bitxor: [2, 2], bitshift: [2, 2], dec2bin: [1, 2], dec2hex: [1, 2],
    bin2dec: [1, 1], hex2dec: [1, 1] };
  // Functions on text: [fewest, most] values. disp and fprintf write text and give no value.
  const TEXT = {
    double: [1, 1], char: [0, Infinity], num2str: [1, 2], sprintf: [1, Infinity], fprintf: [1, Infinity], disp: [1, 1],
    string: [0, 1], strlength: [1, 1], str2double: [1, 1],
  };
  // Functions whose first value may be text, and those where any value may be.
  const TEXT_FIRST = new Set(['size', 'numel', 'length', 'reshape', 'repmat', 'sum', 'sort', 'double', 'char', 'num2str', 'disp',
    'string', 'strlength', 'str2double', 'isnan', 'isinf', 'isfinite', 'isempty', 'islogical', 'fliplr', 'flipud', 'circshift',
    'unique', 'diag', 'triu', 'tril', 'bin2dec', 'hex2dec']);
  // Functions whose first value may be a string array.
  const STR_FIRST = new Set(['size', 'numel', 'length', 'reshape', 'repmat', 'char', 'disp', 'string', 'strlength', 'isempty',
    'islogical', 'sort', 'double', 'str2double', 'fliplr', 'flipud', 'circshift', 'unique', 'bin2dec', 'hex2dec']);
  // Functions for which missing alone is no text, in any place, as MATLAB. string(missing) is a string, and they take it.
  const NO_ABSENT = new Set(('sort unique sortrows union intersect setdiff setxor ismember strtrim strip pad contains startsWith endsWith strcat join '
    + 'strjoin split strsplit replace erase extractBefore extractAfter extractBetween eraseBetween regexp regexpi regexprep').split(' '));
  // A word such as 'descend' may stand at this place of the call: WORD_AT, or after the first value of sort and unique, or
  // last in interp1(x, v, xq, method, 'extrap') and interp2.
  const wordAt = (name, i) => WORD_AT[name] === i || ((name === 'sort' || name === 'unique') && i > 0)
    || ((name === 'cov' || name === 'corrcoef') && i > 0) || (name === 'interp1' && i === 4) || (name === 'interp2' && i > 2)
    || (name === 'ifft' && i > 0) || (name === 'find' && i === 2);
  // Functions of numbers that take text as the codes of its letters, as MATLAB: sin('a') is sin(97). In those of the second set
  // the second value may be text too.
  const TEXT_CODES = new Set(['sin', 'cos', 'tan', 'asin', 'acos', 'atan', 'sinh', 'cosh', 'tanh', 'asinh', 'acosh', 'atanh', 'exp', 'expm1',
    'log', 'log1p', 'log2', 'log10', 'sqrt', 'abs', 'floor', 'ceil', 'round', 'fix', 'sign', 'max', 'min', 'mod', 'rem', 'any', 'all', 'diff']);
  const TEXT_PAIR = new Set(['max', 'min', 'mod', 'rem']);
  const TEXT_ANY = new Set(['sprintf', 'fprintf', 'horzcat', 'vertcat', 'cat', 'meshgrid', 'numel']);
  // Called with no parentheses as well, as in MATLAB: rand is rand().
  const BARE = new Set(['zeros', 'ones', 'eye', 'rand', 'randn', 'true', 'false', 'strings', 'missing']);
  // Functions whose first value may be a cell array or a struct, and those where any value may be, beside cell.js.
  const BOX_FIRST = new Set(['size', 'numel', 'length', 'isempty', 'islogical', 'reshape', 'repmat', 'fliplr', 'flipud', 'circshift',
    'disp', 'horzcat', 'vertcat', 'cat']);
  const BOX_ANY = new Set(['horzcat', 'vertcat', 'cat', 'polyval']);
  // These take a function by its name or as text.
  const QUADS = new Set(['quad', 'quadl', 'quadv']);
  // These take a cell array of text as their first value.
  const CELL_TEXT = new Set(['sort', 'unique', 'string', 'char', 'str2double', 'strlength', 'bin2dec', 'hex2dec']);
  // These give no value: they are written alone on a line.
  const STATEMENTS = new Set(['rng', 'disp', 'fprintf', 'plot', 'semilogy', 'loglog', 'scatter', 'bar', 'histogram',
    'title', 'xlabel', 'ylabel', 'legend', 'grid', 'hold', 'box', 'axis', 'subplot', 'plot3', 'surf', 'mesh', 'imagesc', 'text',
    'colorbar', 'view', 'zlabel', 'semilogx', 'stairs', 'stem', 'fill', 'quiver', 'contour', 'contourf',
    'errorbar', 'area', 'polarplot', 'colormap', 'shading',
    'xlim', 'ylim', 'zlim', 'clim', 'rlim', 'thetalim', 'xline', 'yline', 'barh', 'figure', 'close', 'clf', 'drawnow', 'pause',
    ...Object.keys(A.plots.FUNCTIONS), ...A.language.ACTIONS]);
  const KEYWORDS = new Set(['end']);
  // i and j are the imaginary unit, as in MATLAB. Unlike pi, a variable may take their name: for i = 1:3 works.
  const UNITS = new Set(['i', 'j']);
  // Functions on complex numbers: [fewest, most] values.
  const COMPLEX = { real: [1, 1], imag: [1, 1], conj: [1, 1], angle: [1, 1], complex: [1, 2], isreal: [1, 1] };
  // Functions that take complex values. Any other gives the error complex.
  const COMPLEX_OK = new Set(['size', 'numel', 'length', 'reshape', 'repmat', 'isempty', 'islogical', 'isnan', 'isinf',
    'isfinite', 'double', 'disp', 'sum', 'prod', 'mean', 'cumsum', 'cumprod', 'diff', 'real', 'imag', 'conj', 'angle',
    'isreal', 'abs', 'sqrt', 'exp', 'log', 'log10', 'log2', 'sin', 'cos', 'tan', 'sinh', 'cosh', 'tanh', 'round',
    'floor', 'ceil', 'fft', 'ifft', 'asin', 'acos', 'atan', 'asinh', 'acosh', 'atanh', 'expm1', 'log1p', 'max', 'min',
    'sort', 'det', 'inv', 'median', 'var', 'std', 'find', 'any', 'all', 'trapz', 'hypot', 'polyval', 'polyfit',
    'interp1', 'conv', 'filter', 'norm', 'eig', 'roots', 'svd', 'linspace', 'num2str', 'string', 'sprintf',
    'fprintf', 'sign', 'fix', 'fliplr', 'flipud', 'circshift', 'horzcat', 'vertcat', 'cat', 'meshgrid', 'dot', 'cross', 'kron',
    'trace', 'cumtrapz', 'rank', 'pinv', 'expm', 'unique', 'diag', 'triu', 'tril', 'lu', 'qr', 'chol', 'cond', 'null',
    'orth', 'cov', 'corrcoef']);
  // Functions that take real numbers only, in MATLAB too.
  const REAL_ONLY = new Set(['atan2', 'nthroot', 'complex', 'mod', 'rem', 'gcd', 'lcm']);
  // The math functions with a complex version, and those that MATLAB makes complex for a negative real value.
  const CFN = { sqrt: 'sqrt', exp: 'exp', log: 'log', log10: 'log10', log2: 'log2', sin: 'sin', cos: 'cos', tan: 'tan',
    sinh: 'sinh', cosh: 'cosh', tanh: 'tanh', asin: 'asin', acos: 'acos', atan: 'atan', asinh: 'asinh', acosh: 'acosh',
    atanh: 'atanh', expm1: 'expm1', log1p: 'log1p', sign: 'sign' };
  // A real value out of these domains makes the result complex, as MATLAB: sqrt(-1), asin(2), acosh(0.5).
  const OUTSIDE = { sqrt: (x) => x < 0, log: (x) => x < 0, log10: (x) => x < 0, log2: (x) => x < 0, log1p: (x) => x < -1,
    asin: (x) => Math.abs(x) > 1, acos: (x) => Math.abs(x) > 1, atanh: (x) => Math.abs(x) > 1, acosh: (x) => x < 1 };
  // The sign of the zero imaginary part each real value takes then. +0, as numpy.emath, puts a value on the upper side
  // of a branch cut. MATLAB takes the lower side for asin and acos past 1, as -0 does: asin(2) is pi/2 - 1.317i. -0 also
  // gives acos of a value in [-1, 1] the imaginary part +0.
  // atanh below -1 takes the lower side too: atanh(-2.5) is -0.4236 - 1.5708i in MATLAB.
  const ZERO_SIDE = { asin: (x) => (x > 1 ? -0 : 0), acos: (x) => (x >= -1 ? -0 : 0), atanh: (x) => (x < -1 ? -0 : 0) };
  // A NaN with no imaginary part gives NaN + 0i in every complex function, as MATLAB: asin([2 NaN]) has NaN + 0i.
  const plainNaN = (f) => (x, y) => (Number.isNaN(x) && y === 0 ? [NaN, 0] : f(x, y));
  const own = (object, key) => Object.prototype.hasOwnProperty.call(object, key);
  // On a branch cut the sign of a zero part does not choose the side in MATLAB, as it does in C and NumPy: log of -3 - 0i
  // is that of -3. On the imaginary axis atan(2i) has the real part -pi/2 and asinh(2i) the real part 1.317, and at -2i
  // both change sign. The log of any zero is -Inf + 0i.
  const LOGS = new Set(['log', 'log2', 'log10']);
  const oneSide = (name, f) => (x, y) => {
    if (y === 0) {
      if (x === 0 && LOGS.has(name)) return [-Infinity, 0];
      if (own(OUTSIDE, name) && OUTSIDE[name](x)) return f(x, own(ZERO_SIDE, name) ? ZERO_SIDE[name](x) : 0);
    }
    if (x === 0 && y !== 0 && (name === 'atan' || name === 'asinh')) return f((name === 'atan' ? y > 1 : y < -1) ? -0 : 0, y);
    return f(x, y);
  };
  // A complex product, quotient or power with a part that is not finite follows MATLAB's rule (arithmetic.js, lined). A
  // negative real base takes the upper side of the cut, unless the power is whole and so has no cut.
  const complexOp = (op) => {
    if (op !== 'mul' && op !== 'div' && op !== 'pow') return A.complex[op];
    const f = A.arithmetic.lined(op, A.complex[op]);
    if (op !== 'pow') return f;
    return (x, y, p, q) => f(x, y === 0 && x < 0 && !(q === 0 && Number.isInteger(p)) ? 0 : y, p, q);
  };
  const fail = (code, node, text = '', count = 0) => new A.AlistiError(code, node.pos || 0, text, count);
  const whole = (x, lo, hi) => Number.isInteger(x) && x >= lo && x <= hi;
  const M = () => A.matrix;
  const dims = (v) => M().shape(v).join('×');
  // Stops when a value is a handle, a cell array or a struct, which what does not take.
  const refuse = (node, what, ...vals) => {
    if (vals.some(M().isFn)) throw fail('fnop', node, what);
    if (vals.some(M().isCell)) throw fail('cellop', node, what);
    if (vals.some(M().isGraphics)) throw fail('handleop', node, what);
    if (vals.some(M().isStruct)) throw fail('structop', node, what);
  };

  // The scope of a workspace: { root, functions, invoke, depth }. A function call or a handle runs in a new workspace
  // that shares the scope of the one that called it. root: the workspace of the command line or script.
  // functions: the functions of a script by name; invoke(name, args, n, node) runs one and gives its outputs.
  const scopes = new WeakMap();
  const scopeOf = (ws) => scopes.get(ws) || { root: ws, functions: new Map(), depth: 0 };
  const bind = (ws, scope) => { scopes.set(ws, { root: ws, functions: new Map(), depth: 0, ...scope }); };
  // A new workspace for a call, one level deeper. MATLAB stops at its recursion limit; Alisti at 100 levels.
  const child = (ws, node) => {
    const scope = scopeOf(ws);
    if (scope.depth >= 100) throw fail('recursion', node, '', 100);
    const w = A.workspace.create();
    scopes.set(w, { ...scope, depth: scope.depth + 1, missing: null, nargin: null, nargout: null });
    return w;
  };
  const userFn = (ws, name) => scopeOf(ws).functions.has(name);
  // The inputs a call left out: using one gives fewargs, as MATLAB's "Not enough input arguments".
  const leftOut = (ws, params, given) => {
    const missing = new Set(params.slice(given));
    if (missing.size) scopes.set(ws, { ...scopeOf(ws), missing });
  };
  // A last input with the name varargin takes the values past the others, in a cell array of one row, or {}.
  const variadic = (list, name) => list[list.length - 1] === name;
  // Puts the values of a call in the variables of its inputs. More values than inputs is the error fnargs.
  const enter = (ws, params, args, node) => {
    const rest = variadic(params, 'varargin');
    const names = rest ? params.slice(0, -1) : params;
    if (args.length > names.length && !rest) throw fail('fnargs', node, node.name, params.length);
    // ~ is an input that is not used: its value is left out.
    names.forEach((name, i) => { if (i < args.length && name !== '~') ws.set(name, args[i]); });
    if (rest) {
      const more = args.slice(names.length);
      keep(node, ws, 'varargin', new (M().Cell)(more.length ? 1 : 0, more.length, more));
    }
    leftOut(ws, names, args.length);
  };
  // What nargin and nargout give in a function of a script.
  const counted = (ws, nargin, nargout) => { scopes.set(ws, { ...scopeOf(ws), nargin, nargout }); };
  const missing = (ws, name) => Boolean(scopeOf(ws).missing && scopeOf(ws).missing.has(name));
  // One random generator for the command line and every call made from it, as MATLAB's, made on first use. It starts
  // as MATLAB's does, and as rng(0) and rng('default') leave it: the Mersenne Twister with seed 5489.
  const generators = new WeakMap();
  // The seed that rng took, for s.Seed.
  const seeds = new WeakMap();
  // The second number of a pair of randn, for each state that s = rng gave while it waited.
  const waiting = new Map();
  const waitKey = (words) => [0, 1, 311, 622, 623, 624].map((k) => words[k]).join();
  const generator = (ws) => {
    const root = scopeOf(ws).root;
    if (!generators.has(root)) generators.set(root, A.random.create(5489));
    return generators.get(root);
  };

  const all = (n) => Array.from({ length: n }, (_, i) => i);
  // A single or integer value as double, for the places where only the number counts.
  const plainTyped = (v) => (M().isTyped(v) ? M().toDouble(v) : v);
  // The places a subscript picks, from 0, in the order of its values row by row. null for a lone :.
  // Every value must be a whole number from 1 to most.
  const places = (k, most, bad) => (k === null ? null : Array.from(M().values(k), (i) => {
    if (!whole(i, 1, most)) throw bad();
    return i - 1;
  }));
  // A subscript: : (null) or a value, with end set to the size it counts.
  const subscript = (arg, ws, end) => {
    if (arg.type === 'all') return null;
    const k = plainTyped(run(arg, ws, end));
    refuse(arg, '()', k);
    if (M().isStr(k)) throw fail('strop', arg, '()');
    if (M().isComplex(k)) throw fail('complexindex', arg);
    // A logical index picks the places where it is 1, as MATLAB's x(find(L)).
    return M().isLogical(k) ? A.data.find(M().toDouble(k), Infinity)[0] : k;
  };

  // The values of the nodes, one after the other. c{:} and s.a of a struct array give a list, each a value of its own.
  const listAll = (args, ws, end) => args.flatMap((arg) => (arg.type === 'get' ? reach(arg, ws, 1) : [run(arg, ws, end)]));
  // An index node with c{:} in it written out: one value for each it gives.
  const spread = (node, ws) => {
    if (!node.args.some((arg) => arg.type === 'get')) return node;
    return { ...node, args: node.args.flatMap((arg) => (arg.type === 'get' ? reach(arg, ws, 1).map((value) => ({ type: 'value', value, pos: arg.pos })) : [arg])) };
  };
  // A subscript made of numbers, variables, end and operators alone. Running it changes nothing, so it may run twice.
  const calm = (node, ws) => {
    if (node.type === 'num') return true;
    if (node.type === 'name') return KEYWORDS.has(node.name) || ws.has(node.name);
    if (node.type === 'neg' || node.type === 'pos') return calm(node.arg, ws);
    return Boolean(node.left && node.right) && calm(node.left, ws) && calm(node.right, ws);
  };
  // The place of x(k) or x(i, j) in a variable that is a matrix of plain numbers, when each subscript is one whole
  // number inside it: the place counted along the rows, from 0, for one and put of the workspace. undefined for
  // anything else, which goes the long way and gives its values and its errors there. This is the line of most loops,
  // and the long way copies the whole matrix at each step.
  const onePlace = (node, ws, name) => {
    const size = ws.plain(name);
    const count = node.args.length;
    if (!size || count < 1 || count > 2 || !node.args.every((arg) => calm(arg, ws))) return undefined;
    const [r, c] = size;
    try {
      if (count === 1) {
        const k = run(node.args[0], ws, r * c);
        return typeof k === 'number' && whole(k, 1, r * c) ? ((k - 1) % r) * c + Math.floor((k - 1) / r) : undefined;
      }
      const i = run(node.args[0], ws, r);
      const j = run(node.args[1], ws, c);
      return typeof i === 'number' && typeof j === 'number' && whole(i, 1, r) && whole(j, 1, c) ? (i - 1) * c + (j - 1) : undefined;
    } catch (e) {
      if (e instanceof A.AlistiError) return undefined;
      throw e;
    }
  };
  // x(k) or x(i, j) of a value v. Text stays text, and a cell array or a struct array stays one.
  const index = (at, ws, v) => {
    const mm = M();
    const node = spread(at, ws);
    if (mm.isBox(v)) return mm.fromPlaces(pick(node, ws, mm.places(v)), v.list, v);
    if (mm.isComplex(v)) return mm.gather(pick(node, ws, mm.numbered(v)), v);
    return mm.like(v, pick(node, ws, v));
  };
  const pick = (node, ws, v) => {
    const mm = M();
    const [r, c] = mm.shape(v);
    const n = r * c;
    if (!node.args.length) return v;
    if (node.args.length > 2) throw fail('dims', node, node.name);
    if (node.args.length === 1) {
      const k = subscript(node.args[0], ws, n);
      const list = places(k, n, () => fail('index', node, node.name, n));
      const data = list ? Float64Array.from(list, (p) => mm.getF(v, p)) : mm.valuesF(v);
      if (k === null) return mm.tidy(new mm.Mat(n, 1, data));
      if (!mm.isMat(k)) return data[0];
      // A vector picked from a vector keeps its direction. Otherwise the result has the shape of k: so does one value,
      // be it a number, a char or a logical value.
      if (mm.isMat(v) && n !== 1 && (r === 1 || c === 1) && mm.isVector(k)) {
        return mm.tidy(r === 1 ? new mm.Mat(1, data.length, data) : new mm.Mat(data.length, 1, data));
      }
      return mm.tidy(new mm.Mat(k.rows, k.cols, data));
    }
    const bad = () => fail('index2', node, node.name, dims(v));
    const rows = places(subscript(node.args[0], ws, r), r, bad) || all(r);
    const cols = places(subscript(node.args[1], ws, c), c, bad) || all(c);
    const out = new mm.Mat(rows.length, cols.length);
    rows.forEach((i, a) => cols.forEach((j, b) => { out.data[a * cols.length + b] = mm.get(v, i, j); }));
    return mm.tidy(out);
  };

  // NOTHING for a literal [] or [[]], NOTEXT for '' or [''], else null.
  const emptyLiteral = (node) => {
    if (node.type === 'char') return node.value === '' ? M().NOTEXT : null;
    if (node.type !== 'matrix') return null;
    if (!node.rows.length) return M().NOTHING;
    return node.rows.length === 1 && node.rows[0].length === 1 ? emptyLiteral(node.rows[0][0]) : null;
  };
  // x(k) = v and x(i, j) = v. Returns the new value of x. Text stays text, and numbers put in it must be codes, as
  // MATLAB: s(1) = 66 makes the letter B. A new x takes the kind of v. NOTHING and NOTEXT, from a literal [] or '', delete
  // the places. In a string array '' puts "".
  const assign = (at, ws, given, old) => {
    const mm = M();
    const node = spread(at, ws);
    const rhs = given === mm.NOTEXT && !mm.isStr(old) ? mm.NOTHING : given;
    if (mm.isFn(rhs) || mm.isFn(old)) throw fail('fnop', node, '()');
    // A string array takes the texts and numbers of a cell array: x(1) = {5} puts "5".
    if (mm.isCell(rhs) && mm.isStr(old) && !mm.isAbsent(old)) return assign(at, ws, textsOf(node, 'string', rhs), old);
    // An array of double keeps the number of an object, as MATLAB: h = zeros(1, 3); h(1) = plot(x). An array of objects takes the
    // number of one.
    if (old !== null && mm.isGraphics(rhs) && !mm.isBox(old) && !mm.isFn(old) && !mm.isChar(old) && !mm.isLogical(old)) return assign(at, ws, numbersOf(ws, rhs), old);
    if (mm.isGraphics(old) && rhs !== mm.NOTHING && !mm.isGraphics(rhs)) return assign(at, ws, objectsOf(node, ws, rhs), old);
    if ([rhs, old].some((v) => mm.isCell(v) || mm.isStruct(v))) return assignBox(node, ws, rhs, old);
    // Strings: x(k) = "b", 'b' or 5 puts one string; [] deletes. A new place left between is <missing>.
    if (old === null ? mm.isStr(rhs) : mm.isStr(old)) {
      const base = old === null ? mm.boxed(rhs, 0, 0, []) : old;
      const remove = rhs === mm.NOTHING;
      // A variable that holds missing takes nothing else, as MATLAB.
      if (mm.isAbsent(base) && !remove && !mm.isAbsent(rhs)) throw fail('missingset', node, node.name);
      const s = remove ? null : toStr(rhs, node);
      const n = base.list.length;
      const out = place(node, ws, mm.places(base), remove ? rhs : s.list.length ? mm.places(s, n) : new mm.Mat(s.rows, s.cols, new Float64Array(0)), old === null);
      return mm.fromPlaces(out, remove ? base.list : [...base.list, ...s.list], base);
    }
    // x(k) = missing puts NaN in an array of numbers.
    if (mm.isAbsent(rhs) && !mm.isChar(old) && !mm.isLogical(old) && !(mm.isTyped(old) && old.kind !== 'single')) return assign(at, ws, mm.filled(...mm.shape(rhs), NaN), old);
    // A string in an array of double puts the number it holds, NaN when it holds none, and in text its letters.
    if (mm.isStr(rhs)) {
      if (mm.isLogical(old) || mm.isTyped(old)) throw fail('strop', node, '()');
      return assign(at, ws, textCall({ ...node, name: mm.isChar(old) ? 'char' : 'double' }, [rhs]), old);
    }
    // Single and integer values: x keeps its class, and the new values are put in it (types.js). [] deletes.
    if (mm.isTyped(rhs) || mm.isTyped(old)) {
      const remove = mm.isTyped(old) && rhs === mm.NOTHING;
      const [base, value] = remove ? [old, rhs] : A.types.forAssign(old, rhs, badOf({ ...node, name: node.name }));
      if (!mm.isTyped(base)) return assign(at, ws, value, base);
      const n = base.list.length;
      const out = place(node, ws, mm.places(base), remove ? rhs : value.list.length ? mm.places(value, n) : new mm.Mat(value.rows, value.cols), old === null);
      const from = mm.LISTS[base.kind].from({ length: n + (remove ? 0 : value.list.length) }, (_, i) => (i < n ? base.list[i] : value.list[i - n]));
      return mm.fromPlaces(out, from, base);
    }
    // Complex values move as numbered places, as strings do; the result stays complex.
    if (mm.isComplex(rhs) || (old !== null && mm.isComplex(old))) {
      if (old !== null && (mm.isChar(old) || mm.isLogical(old))) throw fail('complex', node, mm.isChar(old) ? 'char' : 'logical');
      const base = old === null ? mm.empty() : old;
      const remove = rhs === mm.NOTHING;
      const n = mm.numel(base);
      const out = place(node, ws, mm.numbered(base), remove ? rhs : mm.numel(rhs) ? mm.numbered(rhs, n) : new mm.Mat(rhs.rows, rhs.cols, new Float64Array(0)), old === null);
      return mm.gather(out, base, mm.toDouble(rhs));
    }
    const char = old === null ? mm.isChar(rhs) : mm.isChar(old);
    // Text takes no logical value, as MATLAB: x = 'abc'; x(2) = true is an error there.
    if (char && mm.isLogical(rhs)) throw fail('logicaltext', node);
    // A logical array takes values as logical, 1 where they are not 0, as MATLAB and NumPy's bool.
    const logical = !char && (old === null ? mm.isLogical(rhs) : mm.isLogical(old));
    const out = place(node, ws, old === null ? mm.empty() : mm.toDouble(old), mm.toDouble(rhs), old === null);
    if (char) return mm.toChar(out);
    return logical ? truth(node, out) : out;
  };
  // [], which any kind of value may grow from.
  const isNone = (v) => M().isMat(v) && !v.char && !v.logical && v.rows === 0 && v.cols === 0;
  // An empty text or array with no column, which x{1} = v and x(1).a = v make a cell array or a struct, as MATLAB.
  const isBlank = (v) => M().isMat(v) && !v.logical && v.rows < 2 && v.cols === 0;
  // x(k) = v of a cell array, with a cell array v, or of a struct array, with a struct v of the same fields. [] deletes.
  // A new x takes the kind of v. x = [] is an array of double, which takes neither, as MATLAB. A place made by growing
  // holds [].
  const assignBox = (node, ws, rhs, old) => {
    const mm = M();
    const base = old === null ? mm.boxed(rhs, 0, 0, []) : old;
    const remove = rhs === mm.NOTHING;
    if (!mm.isCell(base) && !mm.isStruct(base)) refuse(node, '()', rhs);
    let value = rhs;
    if (!remove && mm.isCell(base) && !mm.isCell(rhs)) throw fail('cellassign', node, node.name);
    if (!remove && mm.isStruct(base)) {
      if (mm.isSystem(base) || mm.isSystem(rhs)) throw fail('systemjoin', node);
      if (!mm.isStruct(rhs)) throw fail('structassign', node, node.name);
      value = mm.withFields(rhs, base.fields, true);
      if (!value) throw fail('fields', node, node.name);
    }
    const n = base.list.length;
    const out = place(node, ws, mm.places(base), remove ? rhs : mm.places(value, n), old === null);
    return mm.fromPlaces(out, remove ? base.list : [...base.list, ...value.list], base);
  };
  // The field a step names: .name, or .(expr) with an expression that gives its name.
  const fieldOf = (step, ws) => {
    if (step.kind === '.') {
      if (!A.cell.isName(step.field)) throw fail('fieldname', step, step.field);
      return step.field;
    }
    const name = A.cell.wordOf(run(step.expr, ws));
    if (!A.cell.isName(name)) throw fail('fieldname', step, name === null ? '.( )' : name);
    return name;
  };
  // The values of name step step..., as c{2}, s.a and s.list{end}(1): a list, which has more than one value for c{:} or
  // for a field of a struct array. A handle in a field or a cell is called by the ( ) after it. n: how many outputs a
  // call at the last step gives.
  const reach = (node, ws, n) => {
    const mm = M();
    let { steps } = node;
    let list;
    let label = node.name;
    if (ws.has(node.name)) list = [ws.get(node.name)];
    else if (steps[0].kind === '()') {
      list = [results({ type: 'call', name: node.name, args: steps[0].args, pos: node.pos }, ws, 1)[0]];
      steps = steps.slice(1);
    } else list = [run({ type: 'name', name: node.name, pos: node.pos }, ws)];
    steps.forEach((step, i) => {
      if (list.length !== 1) throw fail('list', node, label, list.length);
      const [v] = list;
      const at = { name: label, args: step.args, pos: node.pos };
      if (step.kind === '()') {
        list = mm.isFn(v) ? callFn(v, at, ws, i === steps.length - 1 ? n : 1) : [index(at, ws, v)];
        label += '()';
      } else if (step.kind === '{}') {
        // s{k} of a string array is the text of its string k as a row of chars, as MATLAB: s = "abc"; s{1}(2) is 'b'.
        if (mm.isStr(v)) {
          const picked = index(at, ws, v);
          if (picked.list.includes(null)) throw fail('missing', node, label);
          list = mm.listF(picked).map((s) => mm.text(s));
        } else {
          if (!mm.isCell(v)) throw fail('notcell', node, label);
          list = mm.listF(index(at, ws, v));
        }
        label += '{}';
      } else {
        const field = fieldOf(step, ws);
        if (!mm.isStruct(v)) throw fail('notstruct', node, label);
        // h.LineWidth: a property of each object (handles.js).
        if (mm.isGraphics(v)) {
          list = mm.listF(v).map(([id]) => A.handles.get(handleCtx(node, ws), id, field));
          label += `.${field}`;
          return;
        }
        const k = v.fields.indexOf(field);
        if (k < 0) throw fail('nofield', node, field);
        list = mm.listF(v).map((rec) => rec[k]);
        label += `.${field}`;
      }
    });
    return list;
  };
  // The new value of old after old step step... = rhs, as s.a.b{3} = rhs. old is null when there is none yet: then, and
  // for [] or '', the first step makes it, a struct for a field and a cell array for { }. Each index is worked out once.
  const put = (node, old, steps, ws, rhs, label) => {
    const mm = M();
    const [step, ...rest] = steps;
    const fresh = old === null || isBlank(old);
    if (step.kind[0] === '.') {
      const field = fieldOf(step, ws);
      const s = fresh ? new mm.Struct(1, 1, [], [[]]) : old;
      if (!mm.isStruct(s)) throw fail('notstruct', node, label);
      // h.LineWidth = 2 changes the object, and h stays the same. In a.Title.String = 'x' the title is the object that changes.
      if (mm.isGraphics(s)) {
        if (s.list.length !== 1) throw fail('structarray', node, label, s.list.length);
        const [[id]] = s.list;
        const now = rest.length ? A.handles.get(handleCtx(node, ws), id, field) : null;
        const next = rest.length ? put(node, now, rest, ws, rhs, `${label}.${field}`) : rhs;
        if (now === null || !mm.isGraphics(now)) A.handles.set(handleCtx(node, ws), id, field, next === mm.NOTHING ? mm.empty() : next);
        return s;
      }
      if (mm.objectOf(s)) throw fail(mm.isException(s) ? 'exceptionset' : 'systemset', node, label);
      if (s.list.length !== 1) throw fail('structarray', node, label, s.list.length);
      const k = s.fields.indexOf(field);
      return mm.setField(s, field, rest.length ? put(node, k < 0 ? null : s.list[0][k], rest, ws, rhs, `${label}.${field}`) : rhs);
    }
    const at = spread({ name: label, args: step.args, pos: node.pos }, ws);
    if (step.kind === '()' && !rest.length) return assign(at, ws, rhs, old);
    const cell = step.kind === '{}';
    if (!fresh && !(cell ? mm.isCell(old) : mm.isStruct(old))) throw fail(cell ? 'notcell' : 'notstruct', node, label);
    // h(2).LineWidth = 3: the object at that place changes.
    if (!cell && !fresh && mm.isGraphics(old)) {
      put(node, index(at, ws, old), rest, ws, rhs, `${label}()`);
      return old;
    }
    const base = !fresh ? old : cell ? new mm.Cell(0, 0, []) : new mm.Struct(0, 0, [], []);
    if (at.args.length > 2) throw fail('dims', node, label);
    const [r, c] = mm.shape(base);
    const sizes = at.args.length === 1 ? [r * c] : [r, c];
    const ks = at.args.map((arg, i) => subscript(arg, ws, sizes[i]));
    const fixed = { ...at, args: ks.map((k, i) => (k === null ? { type: 'all' } : { type: 'value', value: k, pos: at.args[i].pos })) };
    // One place at a time, as MATLAB: c{:} = 5 and s(1:2).a = 5 are errors.
    const count = ks.reduce((all, k, i) => all * (k === null ? sizes[i] : mm.numel(k)), 1);
    if (count !== 1) throw fail(cell ? 'cellone' : 'structarray', node, label, count);
    let value = rhs;
    if (rest.length || !cell) {
      const past = ks.some((k, i) => k !== null && mm.values(k)[0] > sizes[i] && whole(mm.values(k)[0], 1, Infinity));
      const now = past ? null : index(fixed, ws, base);
      if (cell) value = put(node, now && now.list[0], rest, ws, rhs, `${label}{}`);
      else {
        value = put(node, now || new mm.Struct(1, 1, base.fields, [base.fields.map(mm.empty)]), rest, ws, rhs, `${label}()`);
        return assignBox(fixed, ws, value, mm.withFields(base, value.fields));
      }
    }
    return assignBox(fixed, ws, new mm.Cell(1, 1, [value]), base);
  };
  // The places that one target of [a, b] = f(x) stands for, each as a target of its own: c{1:3} is three of them, s.a of a struct
  // array is one for each struct, and c{1:0} is none. The indexes are worked out here, before the right side runs, as MATLAB.
  const unfold = (t, ws) => {
    const mm = M();
    if (!t || t.type !== 'get') return [t];
    const number = (v) => ({ type: 'value', value: v, pos: t.pos });
    let now = ws.has(t.name) ? ws.get(t.name) : null;
    let label = t.name;
    const steps = [];
    for (let i = 0; i < t.steps.length; i++) {
      const step = t.steps[i];
      const rest = t.steps.length - i - 1;
      if (step.kind[0] === '.') {
        const field = fieldOf(step, ws);
        const fixed = { ...step, kind: '.', field };
        if (now && mm.isStruct(now) && now.list.length !== 1 && !rest) return Array.from(now.list, (_, k) => ({ ...t, steps: [...steps, { kind: '()', args: [number(k + 1)] }, fixed] }));
        steps.push(fixed);
        const k = now && mm.isStruct(now) && now.list.length === 1 ? now.fields.indexOf(field) : -1;
        now = k < 0 ? null : now.list[0][k];
        label += `.${field}`;
        continue;
      }
      const cell = step.kind === '{}';
      const at = spread({ name: label, args: step.args, pos: t.pos }, ws);
      const [r, c] = now === null ? [0, 0] : mm.shape(now);
      const sizes = at.args.length === 1 ? [r * c] : [r, c];
      const ks = at.args.map((arg, p) => subscript(arg, ws, p < sizes.length ? sizes[p] : 1));
      if (cell && now === null && ks.includes(null)) throw fail('listnew', t, label);
      const args = ks.map((k) => (k === null ? { type: 'all' } : number(k)));
      const lists = ks.map((k, p) => (k === null ? Array.from({ length: sizes[p] ?? 1 }, (_, q) => q + 1) : Array.from(mm.valuesF(k))));
      const count = lists.reduce((n, list) => n * list.length, 1);
      // Several places, or none: in the last { }, or in a ( ) before the last field.
      if (count !== 1 && args.length && args.length < 3 && (cell ? !rest : rest === 1 && t.steps[i + 1].kind[0] === '.')) {
        const spots = lists.length === 1 ? lists[0].map((p) => [p]) : lists[1].flatMap((q) => lists[0].map((p) => [p, q]));
        const after = t.steps.slice(i + 1).map((s) => ({ ...s, kind: '.', field: fieldOf(s, ws) }));
        return spots.map((spot) => ({ ...t, steps: [...steps, { ...step, args: spot.map(number) }, ...after] }));
      }
      steps.push({ ...step, args });
      const p = lists.length === 1 ? lists[0][0] - 1 : lists[0]?.[0] - 1 + (lists[1]?.[0] - 1) * r;
      now = now !== null && count === 1 && (cell ? mm.isCell(now) : mm.isStruct(now)) && p < r * c && (lists.length === 1 || lists[0][0] <= r) ? (cell ? mm.listF(now)[p] : new mm.Struct(1, 1, now.fields, [mm.listF(now)[p]])) : null;
      label += step.kind;
    }
    return [{ ...t, steps }];
  };
  // Puts a value in a variable. Cells and structs have a limit: as many values as a matrix may have, and 100 levels.
  const keep = (node, ws, name, value) => {
    const mm = M();
    if (mm.isCell(value) || mm.isStruct(value)) {
      const { n, deep } = mm.weigh(value);
      if (deep > mm.DEEP) throw fail('deep', node, '', mm.DEEP);
      if (n > mm.MAX) throw fail('big', node, '', mm.MAX);
    }
    ws.set(name, value);
  };
  // fresh: x has no value yet. x(:) = v is then a row with the values of v, as MATLAB, and there is nothing to delete.
  const place = (node, ws, old, rhs, fresh = false) => {
    const mm = M();
    const [r, c] = mm.shape(old);
    const n = r * c;
    if (!node.args.length) throw fail('assign', node, '0', mm.numel(rhs));
    if (node.args.length > 2) throw fail('dims', node, node.name);
    const scalar = !mm.isMat(rhs);
    const remove = rhs === mm.NOTHING;
    if (remove && fresh) throw fail('deletenew', node, node.name);
    const [rr, rc] = mm.shape(rhs);
    const oldF = mm.valuesF(old);
    const rhsF = mm.valuesF(rhs);

    if (node.args.length === 1) {
      const k = subscript(node.args[0], ws, n);
      if (remove) {
        if (k === null) return mm.empty();
        const gone = new Set(places(k, n, () => fail('index', node, node.name, n)));
        // Nothing to delete leaves a vector as it is. A matrix becomes a row all the same, as MATLAB:
        // A = magic(3); A([]) = [] is 1 × 9.
        if (!gone.size && !(r > 1 && c > 1)) return old;
        const kept = oldF.filter((_, p) => !gone.has(p));
        return mm.tidy(c === 1 && r > 1 ? new mm.Mat(kept.length, 1, kept) : new mm.Mat(1, kept.length, kept));
      }
      // The places counting down the columns of k, to pair with the values of v counting down its columns.
      const open = k === null && fresh;
      if (open && rr > 1 && rc > 1) throw fail('assign', node, '0', rr * rc);
      const list = k === null ? all(open ? rr * rc : n) : Array.from(mm.valuesF(k), (i) => {
        if (!whole(i, 1, Infinity)) throw fail('index', node, node.name, n);
        return i - 1;
      });
      const most = list.reduce((m, p) => Math.max(m, p + 1), 0);
      let shape = open ? [1, rr * rc] : [r, c];
      if (most > n && !open) {
        if (r > 1 && c > 1) throw fail('grow', node, node.name);
        if (most > mm.MAX) throw fail('big', node, '', mm.MAX);
        shape = c === 1 && r > 1 ? [most, 1] : [1, most];
      }
      if (!scalar && mm.numel(rhs) !== list.length) throw fail('assign', node, `${list.length}`, mm.numel(rhs));
      const data = new Float64Array(shape[0] * shape[1]);
      data.set(oldF);
      list.forEach((p, q) => { data[p] = scalar ? rhs : rhsF[q]; });
      return mm.fromF(shape[0], shape[1], data);
    }

    const bad = () => fail('index2', node, node.name, dims(old));
    const ki = subscript(node.args[0], ws, r);
    const kj = subscript(node.args[1], ws, c);
    if (remove) {
      const rows = places(ki, r, bad);
      const cols = places(kj, c, bad);
      let keepRows = all(r);
      let keepCols = all(c);
      // A lone : on one side: the other side says what goes, be it every row or every column (A([1 2 3], :) = [] of a
      // 3 × 2 A gives 0 × 2). A list on both sides is an error, as MATLAB, also when one of them names the whole
      // side: A(1:3, 1) = [] of a 3 × 3 A.
      if (cols === null) keepRows = rows === null ? [] : keepRows.filter((i) => !rows.includes(i));
      else if (rows === null) keepCols = keepCols.filter((j) => !cols.includes(j));
      else throw fail('delete', node, node.name);
      const out = new mm.Mat(keepRows.length, keepCols.length);
      keepRows.forEach((i, a) => keepCols.forEach((j, b) => { out.data[a * keepCols.length + b] = mm.get(old, i, j); }));
      return mm.tidy(out);
    }
    const listed = (k) => k === null ? null : Array.from(mm.values(k), (i) => {
      if (!whole(i, 1, Infinity)) throw bad();
      return i - 1;
    });
    // A lone : is the whole side, also when the side has size 0. In a 0×0 array it takes its size from the value, as
    // MATLAB: 1 for a number, the length of a vector when the other side is one place, and else the same side of the value.
    const side = (size, other, mine, theirs) => {
      if (r || c) return all(size);
      if (scalar) return all(other && !other.length ? 0 : 1);
      if (!other || !other.length) return all(mine);
      const off = other.length > 1 ? theirs !== other.length : mine !== 1 && theirs !== 1;
      if (off) throw fail('assign', node, `${other.length}`, rr * rc);
      return all(other.length === 1 && mine === 1 ? theirs : mine);
    };
    const [ri, cj] = [listed(ki), listed(kj)];
    const rows = ri || side(r, cj, rr, rc);
    const cols = cj || side(c, ri, rc, rr);
    const R = rows.reduce((m, i) => Math.max(m, i + 1), r);
    const C = cols.reduce((m, j) => Math.max(m, j + 1), c);
    if (R > mm.MAX || C > mm.MAX || R * C > mm.MAX) throw fail('big', node, '', mm.MAX);
    const count = rows.length * cols.length;
    if (!scalar && mm.numel(rhs) !== count) throw fail('assign', node, `${count}`, mm.numel(rhs));
    // The value must have the shape of the places, as MATLAB asks. Sizes of 1 do not count, so a row fills a column.
    const sizes = (a, b) => [a, b].filter((x) => x !== 1).join(' ');
    if (!scalar && count > 0 && sizes(rows.length, cols.length) !== sizes(rr, rc)) {
      throw fail('assignshape', node, `${rows.length}×${cols.length}`, `${rr}×${rc}`);
    }
    const out = new mm.Mat(R, C);
    for (let i = 0; i < r; i++) for (let j = 0; j < c; j++) out.data[i * C + j] = mm.get(old, i, j);
    // Row by row, then column by column: a place picked twice keeps the last value, as NumPy.
    rows.forEach((i, a) => cols.forEach((j, b) => { out.data[i * C + j] = scalar ? rhs : rhsF[a + b * rows.length]; }));
    return mm.tidy(out);
  };

  // The size of zeros(...), ones(...), eye(...), rand(...): none is 1×1, n is n×n, [m n] or m, n is m×n.
  // Each must be a whole number. A negative size is 0, as in MATLAB.
  const sizeArgs = (node, args, square = true) => {
    const mm = M();
    let list;
    if (!args.length) list = [1, 1];
    else if (args.length === 1 && mm.isMat(args[0])) {
      // The size vector is a row, as MATLAB asks: zeros([2; 3]) is an error. zeros([]) is 0×0.
      if (mm.numel(args[0]) && (mm.numel(args[0]) < 2 || args[0].rows !== 1)) throw fail('sizes', node, node.name);
      list = mm.numel(args[0]) ? Array.from(args[0].data) : [0, 0];
    } else if (args.length === 1) {
      if (!square) throw fail('arity', node, node.name, '2_3');
      list = [args[0], args[0]];
    } else {
      // A size with no value is 0, as MATLAB: zeros([], 3) is 0×3.
      list = args.map((v) => (mm.isMat(v) && !mm.numel(v) ? 0 : v));
      if (list.some(mm.isMat)) throw fail('integer', node, node.name);
    }
    // A size under 0 is 0, whole or not, as MATLAB: zeros(-2.5) is 0×0. Sizes of 1 after the second change nothing.
    list = list.map((x) => (x < 0 ? 0 : x));
    if (!list.every(Number.isInteger)) throw fail('integer', node, node.name);
    while (list.length > 2 && list[list.length - 1] === 1) list = list.slice(0, -1);
    if (list.length > 2) throw fail('dims2', node, node.name);
    const [m, n] = list;
    if (m > mm.MAX || n > mm.MAX || m * n > mm.MAX) throw fail('big', node, '', mm.MAX);
    return [m, n];
  };

  // The count of linspace and logspace, as MATLAB takes it: its whole part, and no values for a count under 1. NaN
  // stays, for the caller: MATLAB gives one NaN. Found by typing calls in MATLAB R2026b.
  const pointCount = (node, n) => {
    const mm = M();
    if (mm.isMat(n) || typeof n !== 'number' && typeof n !== 'boolean') throw fail('count', node, node.name, mm.MAX);
    const k = Math.floor(Number(n));
    if (Number.isNaN(k)) return NaN;
    if (k > mm.MAX) throw fail('count', node, node.name, mm.MAX);
    return Math.max(k, 0);
  };
  const special = (node, ws, args) => {
    const mm = M();
    const name = node.name;
    if (name === 'linspace') {
      // The ends can be complex, as MATLAB; the count cannot.
      const one = (v) => !mm.isMat(v) || (mm.isComplex(v) && mm.numel(v) === 1);
      if (!one(args[0]) || !one(args[1])) throw fail('scalar', node, name);
      if (args.length > 2 && mm.isComplex(args[2])) throw fail('complex', node, name);
      const n = pointCount(node, args.length > 2 ? args[2] : 100);
      const complex = mm.isComplex(args[0]) || mm.isComplex(args[1]);
      if (Number.isNaN(n)) {
        // No count: one value, a + NaN * (b - a). A part of b - a that is 0 stays out of the product, as in any
        // product of MATLAB, so linspace(1 + 1i, 1 + 3i, NaN) is 1 + NaN i.
        if (!complex) return NaN;
        const [ar, ai] = mm.isComplex(args[0]) ? [args[0].data[0], args[0].imag[0]] : [args[0], 0];
        const [br, bi] = mm.isComplex(args[1]) ? [args[1].data[0], args[1].imag[0]] : [args[1], 0];
        const [dr, di] = [br - ar, bi - ai];
        const [re, im] = di === 0 ? [NaN, ai] : dr === 0 ? [ar, NaN] : [NaN, NaN];
        return im === 0 ? re : mm.cplx(1, 1, Float64Array.of(re), Float64Array.of(im));
      }
      if (complex) return mm.clinspace(args[0], args[1], n);
      return mm.linspace(args[0], args[1], n);
    }
    if (name === 'size') {
      const [r, c] = mm.shape(args[0]);
      if (args.length === 1) return mm.row(Float64Array.of(r, c));
      // size(A, d), size(A, [d e ...]) and size(A, d, e, ...): the size along each dimension, 1 from the third on.
      const list = args.length === 2 ? Array.from(mm.values(args[1])) : args.slice(1);
      if (args.some((v, i) => i && mm.isComplex(v))) throw fail('integer', node, name);
      if (!list.every((d) => typeof d === 'number' && whole(d, 1, Infinity))) throw fail('integer', node, name);
      const at = list.map((d) => (d === 1 ? r : d === 2 ? c : 1));
      return at.length === 1 ? at[0] : mm.tidy(new mm.Mat(1, at.length, Float64Array.from(at)));
    }
    if (name === 'missing') return mm.absent();
    if (name === 'strings') {
      const [r, c] = sizeArgs(node, args);
      if (r * c > mm.MAX) throw fail('big', node, '', mm.MAX);
      return new mm.Str(r, c, new Array(r * c).fill(''));
    }
    if (name === 'numel') {
      // numel(A, i, j): how many values A(i, j) has, where ':' is all of them along that dimension.
      if (args.length === 1) return mm.numel(args[0]);
      if (mm.isStr(args[0])) throw fail('arity', node, name, 1);
      const [r, c] = mm.shape(args[0]);
      const at = args.slice(1);
      if (at.some((v) => mm.isFn(v) || (mm.isBox(v) && !mm.isTyped(v)))) throw fail('integer', node, name);
      const along = (k) => (at.length === 1 ? r * c : k === 0 ? r : k === 1 ? c : 1);
      return at.reduce((n, v, k) => n * (mm.isChar(v) && mm.string(v) === ':' ? along(k) : mm.numel(v)), 1);
    }
    if (name === 'length') return mm.numel(args[0]) ? Math.max(...mm.shape(args[0])) : 0;
    if (name === 'zeros' || name === 'ones') return mm.filled(...sizeArgs(node, args), name === 'ones' ? 1 : 0);
    // NaN(m, n) and Inf(m, n): a matrix filled with it.
    if (own(A.functions.constants, name)) return mm.filled(...sizeArgs(node, args), A.functions.constants[name]);
    if (name === 'eye') return mm.eye(...sizeArgs(node, args));
    if (name === 'true' || name === 'false') return mm.toLogical(mm.filled(...sizeArgs(node, args), name === 'true' ? 1 : 0));
    if (name === 'randperm') {
      // randperm(n): 1 to n in random order, from numpy.random.permutation(n) + 1 on the same generator.
      // randperm(n, k): the first k of those, as permutation(n)[:k] + 1. MATLAB picks k values another way, so its
      // values differ for the same seed (decision 46).
      // No count, or one under 0, is 0, as MATLAB.
      const [n, k] = args.map((v) => (mm.isMat(v) && !mm.numel(v) || v < 0 ? 0 : v));
      if (mm.isMat(n) || !whole(n, 0, mm.MAX)) throw fail('count', node, name, mm.MAX);
      if (args.length > 1 && (mm.isMat(k) || !whole(k, 0, n))) throw fail('count', node, name, n);
      const p = generator(ws).permutation(n);
      const m = args.length > 1 ? k : n;
      return mm.tidy(new mm.Mat(1, m, Float64Array.from(p.slice(0, m), (v) => v + 1)));
    }
    if (name === 'rand' || name === 'randn') {
      const [m, n] = sizeArgs(node, args);
      const g = generator(ws);
      // The draws fill the matrix down its columns, as MATLAB.
      const data = new Float64Array(m * n);
      for (let j = 0; j < n; j++) for (let i = 0; i < m; i++) data[i * n + j] = name === 'rand' ? g.rand() : g.randn();
      return mm.tidy(new mm.Mat(m, n, data));
    }
    // reshape(A, m, n) or reshape(A, [m n]); repmat(A, n), repmat(A, m, n) or repmat(A, [m n]).
    const [r, c] = mm.shape(args[0]);
    // reshape(A, [], n) and reshape(A, m, []): the size left out is the one that takes every value.
    if (name === 'reshape' && args.length === 3) {
      const none = args.slice(1).map((v) => mm.isMat(v) && !mm.isChar(v) && !mm.isStr(v) && !mm.numel(v));
      if (none[0] !== none[1]) {
        const known_ = args[none[0] ? 2 : 1];
        if (mm.isMat(known_) || !whole(known_, 1, mm.MAX)) throw fail('integer', node, name);
        const other = (r * c) / known_;
        if (!Number.isInteger(other)) throw fail('reshape', node, `${r}×${c}`, none[0] ? `[]×${known_}` : `${known_}×[]`);
        return mm.reshape(args[0], none[0] ? other : known_, none[0] ? known_ : other);
      }
    }
    const [m, n] = sizeArgs(node, args.slice(1).map(plain), name === 'repmat');
    if (name === 'reshape') {
      if (m * n !== r * c) throw fail('reshape', node, `${r}×${c}`, `${m}×${n}`);
      return mm.reshape(args[0], m, n);
    }
    if (r * m > mm.MAX || c * n > mm.MAX || r * m * c * n > mm.MAX) throw fail('big', node, '', mm.MAX);
    return mm.repmat(args[0], m, n);
  };

  const isEmpty = (v) => M().isMat(v) && v.rows === 0 && v.cols === 0;
  // dim: 1 down the columns, 2 along the rows.
  const dimOf = (node, d) => {
    if (M().isMat(d) || (d !== 1 && d !== 2)) throw fail('dim', node, node.name);
    return d;
  };

  // The letters of a char array read down its columns, as MATLAB's x(:)'.
  const downText = (v) => {
    const s = M().string(v);
    return v.rows < 2 ? s : Array.from({ length: s.length }, (_, k) => s[(k % v.rows) * v.cols + Math.floor(k / v.rows)]).join('');
  };
  // The texts of a cell array for sort, unique, string and char: each cell holds one row of text, or for string one number
  // too, also inside cells of one place, as MATLAB: string({{5}}) is "5".
  const textsOf = (node, name, c) => {
    const mm = M();
    return new mm.Str(c.rows, c.cols, c.list.map((v) => {
      // str2double of a cell that does not hold char is NaN, as MATLAB: str2double({'1', 2}) is [1 NaN].
      if (name === 'str2double') return mm.isChar(v) ? downText(v) : null;
      while (name === 'string' && mm.isCell(v) && v.list.length === 1) [v] = v.list;
      const one = mm.isCell(v) || mm.isStruct(v) || mm.isFn(v) ? null : mm.isChar(v) || mm.isStr(v) ? v : name === 'string' && mm.numel(v) === 1 ? v : null;
      if (one === null || (mm.isChar(one) && one.rows > 1) || (mm.isStr(one) && (name !== 'string' || one.list.length !== 1))) throw fail(name === 'string' ? 'cellstrings' : 'celltext', node, name);
      return toStr(one, node).list[0];
    }));
  };
  // sort(C), each column of a matrix, and unique(C) with its words, but no 'rows'. MATLAB sorts text up only, and takes no
  // dimension.
  const cellText = (node, name, args) => {
    const mm = M();
    const D = A.data;
    const c = args[0];
    const s = textsOf(node, name, c);
    if (name === 'sort') {
      if (args.length > 1) throw fail('cellsort', node, name);
      const dim = D.firstDim(s);
      const [, k] = D.ssort(s, dim, false);
      // The places along dim: down column p % cols, or along row 1.
      return [new mm.Cell(c.rows, c.cols, Array.from(mm.values(k), (i, p) => c.list[dim === 1 ? (i - 1) * c.cols + (p % c.cols) : i - 1])), k];
    }
    const rest = data(node, [s, ...args.slice(1)]);
    if (args.slice(1).some((v) => wordOf(node, name, v) === 'rows')) throw fail('uniqueopt', node, name);
    const [r, cols] = mm.shape(rest[0]);
    const from = Array.from(mm.values(rest[1]), (i) => c.list[((i - 1) % c.rows) * c.cols + Math.floor((i - 1) / c.rows)]);
    return [new mm.Cell(r, cols, from), rest[1], rest[2]];
  };

  // Every output of a data function, in MATLAB's call forms. Each check runs in this order in oracle.py too.
  const data = (node, args, n = 1) => {
    const mm = M();
    const D = A.data;
    const name = node.name;
    const a = args[0];
    // The value and the dim to work along. With no dim, MATLAB's default; [] in a reduction is 0×1, so sum([]) is 0.
    const along = (v, d) => {
      if (d !== undefined) return [v, dimOf(node, d)];
      if (REDUCE.has(name) && isEmpty(v)) return [new mm.Mat(0, 1), 1];
      return [v, D.firstDim(v)];
    };
    if (name === 'var' || name === 'std') {
      if (args.slice(1).some(mm.isComplex)) throw fail('complex', node, name);
      const w = args.length < 2 || !mm.numel(args[1]) ? 0 : args[1];
      const [v, dim] = along(a, args[2]);
      const len = mm.shape(v)[dim - 1];
      const spread = (t) => (name === 'var' ? t : mm.map1(Math.sqrt, t));
      // Any other number than 0 and 1 is the weight of the one value of each lane.
      if (mm.isMat(w) || (w !== 0 && w !== 1)) {
        const list = Array.from(mm.values(w));
        if (!mm.isMat(w) && len !== 1) throw fail('weight', node, name);
        const good = (mm.numel(w) === 1 || mm.isVector(w)) && !mm.isBox(w) && !mm.isLogical(w) && !mm.isChar(w) && list.every((x) => x >= 0);
        if (!good || list.length !== len) throw fail('weights', node, name);
        const [t, m] = D.weighted(v, list, dim, node.omit === true);
        return [spread(t), m];
      }
      // With 'omitnan' the values that are NaN are left out of each lane (flagged).
      const t = mm.isComplex(v) ? (node.omit ? D.cnanvariance(v, w, dim) : D.cvariance(v, w, dim))
        : node.omit ? D.nanvariance(v, w, dim) : D.variance(v, w, dim);
      return n > 1 ? [spread(t), D.laneMean(v, dim, node.omit === true)] : [spread(t)];
    }
    // Complex values go by abs, then angle, as MATLAB (data.js ckeys).
    if (name === 'max' || name === 'min') {
      // Logical values stay logical, as MATLAB: max of a logical array, and of two values when both are logical.
      // The places, the second output, are numbers.
      const logical = mm.isLogical(a) && (args.length !== 2 || mm.isLogical(args[1]));
      const [x, y] = [plain(a), args.length > 1 ? plain(args[1]) : undefined];
      if (args.length === 2) {
        const out = args.some(mm.isComplex) ? mm.cmap2(name === 'max' ? D.cfmax : D.cfmin, x, y)
          : mm.map2(name === 'max' ? D.fmax : D.fmin, x, y);
        if (out === null) throw fail('size', node, dims(x), dims(y));
        if (out === 'big') throw fail('big', node, '', mm.MAX);
        return [logical ? mm.toLogical(out) : out];
      }
      if (args.length === 3 && mm.numel(y)) throw fail('empty2', node, name);
      if (args.length === 3 && mm.isComplex(args[2])) throw fail('complex', node, name);
      if (mm.isComplex(x)) return D[name === 'max' ? 'cmax' : 'cmin'](...along(x, args[2]));
      const [best, where] = D[name](...along(x, args[2]));
      return [logical ? mm.toLogical(best) : best, where];
    }
    if (name === 'find') {
      const limit = args.length > 1 ? args[1] : Infinity;
      if (args.length > 1 && limit !== Infinity && (mm.isMat(limit) || !whole(limit, 1, 2 ** 53))) throw fail('integer', node, name);
      // find(X, n, 'last') gives the last n places, in order. 'first' is what find(X, n) does.
      let last = false;
      if (args.length > 2) {
        const w = mm.isStr(args[2]) ? (args[2].list.length === 1 ? args[2].list[0] : null) : mm.isChar(args[2]) && args[2].rows === 1 ? mm.string(args[2]) : null;
        const side = typeof w === 'string' ? w.toLowerCase() : null;
        if (side !== 'first' && side !== 'last') throw fail('findside', node, name);
        last = side === 'last';
      }
      // The values of a logical array are logical, as MATLAB's third output.
      const [k, r, c, v] = mm.isComplex(a) ? D.cfind(a, limit, last) : D.find(a, limit, last);
      return [k, r, c, mm.isLogical(a) ? mm.toLogical(v) : v];
    }
    if (name === 'diff') {
      const n = args.length < 2 || !mm.numel(args[1]) ? 1 : args[1];
      if (mm.isMat(n) || !whole(n, 1, 2 ** 53)) throw fail('integer', node, name);
      // One value and no dimension: 0×0, as MATLAB. With a dimension it is 0×1 or 1×0.
      if (args.length < 3 && mm.numel(a) === 1) return [mm.empty()];
      const [v, dim] = along(a, args[2]);
      return [mm.isComplex(v) ? D.complexOf('diff', v, dim, n) : D.diff(v, n, dim)];
    }
    if (name === 'trapz' || name === 'cumtrapz') {
      // trapz(Y), trapz(Y, dim) when the second value is a number, trapz(X, Y), trapz(X, Y, dim), as in MATLAB, and
      // cumtrapz the same way. Y can be complex; X and dim cannot.
      const xy = args.length === 3 || (args.length === 2 && mm.isMat(args[1]));
      const [x, y, d] = xy ? args : [undefined, a, args[1]];
      if ((x !== undefined && mm.isComplex(x)) || (d !== undefined && mm.isComplex(d))) throw fail('complex', node, name);
      // trapz([]) is 0, as MATLAB: with no dim, [] is 0×1 there. cumtrapz([]) stays [].
      const none = name === 'trapz' && d === undefined && mm.isMat(y) && y.rows === 0 && y.cols === 0;
      const [v, dim] = none ? [new mm.Mat(0, 1), 1] : along(y, d);
      if (mm.isMat(x)) {
        // x is one spacing, or a vector as long as y along dim: 1×n or n×1, so zeros(1, 0) for no values, and not [].
        // MATLAB takes no matrix here, also one the size of y, and trapz([0 1 3], [1 2 3], 1) is an error: along dim 1
        // that y has one value.
        const len = mm.shape(v)[dim - 1];
        const fits = mm.isVector(x) && mm.numel(x) === len;
        if (!fits) throw fail('trapz', node, dims(x), dims(v));
      }
      if (name === 'cumtrapz') return [mm.isComplex(v) ? D.ccumtrapz(v, dim, x) : D.cumtrapz(v, dim, x)];
      // With no value in a lane the sum is 0, and MATLAB multiplies it by the spacing: NaN and Inf give NaN.
      if (typeof x === 'number' && !Number.isFinite(x) && !none && !mm.shape(v)[dim - 1]) return [mm.map1(() => NaN, D.trapz(v, dim))];
      return [mm.isComplex(v) ? D.ctrapz(v, dim, x) : D.trapz(v, dim, x)];
    }
    if (name === 'cov' || name === 'corrcoef') {
      // cov(A), cov(A, w), cov(x, y), cov(x, y, w); corrcoef(A), corrcoef(x, y). A second value that is the single
      // number 0 or 1 is w. A vector is one variable; x and y are two, with as many values. [] is one variable with
      // no values, so cov([]) is NaN, as MATLAB.
      // The words come last: cov(..., 'omitrows') or 'partialrows', and corrcoef(..., 'Rows', 'complete') or 'pairwise', and
      // corrcoef(..., 'Alpha', 0.01).
      const isWord = (v) => mm.isChar(v) || mm.isStr(v);
      let how = 'all';
      let alpha = 0.05;
      if (name === 'cov' && args.length > 1 && isWord(args[args.length - 1])) {
        how = { includenan: 'all', omitrows: 'complete', partialrows: 'pairwise' }[wordOf(node, name, args[args.length - 1])];
        if (!how) throw fail('covrows', node, name);
        args = args.slice(0, -1);
      } else if (name === 'corrcoef') {
        const from = args.findIndex((v, i) => i > 0 && isWord(v));
        const pairs = from < 0 ? [] : args.slice(from);
        if (pairs.length % 2) throw fail('corrrows', node, name);
        for (let k = 0; k < pairs.length; k += 2) {
          // The first letters of a name will do, as MATLAB.
          const [key, v] = [isWord(pairs[k]) && wordOf(node, name, pairs[k]) ? ['rows', 'alpha'].find((w) => w.startsWith(wordOf(node, name, pairs[k]).toLowerCase())) : '', pairs[k + 1]];
          if (key === 'rows' && isWord(v)) {
            how = wordOf(node, name, v);
            if (!['all', 'complete', 'pairwise'].includes(how)) throw fail('corrrows', node, name);
          } else if (key === 'alpha' && !isWord(v)) {
            if (typeof v !== 'number' || !(v > 0 && v < 1)) throw fail('corralpha', node, name);
            alpha = v;
          } else throw fail('corrrows', node, name);
        }
        if (from > 0) args = args.slice(0, from);
      }
      if (args.slice(1).some(isWord)) throw fail(name === 'cov' ? 'covrows' : 'corrrows', node, name);
      if (args.length > (name === 'cov' ? 3 : 2)) throw fail('arity', node, name, name === 'cov' ? '1_4' : '1_6');
      const lone = (v) => !mm.isMat(v) && (v === 0 || v === 1);
      const two = name === 'cov' ? args.length === 3 || (args.length === 2 && !lone(args[1])) : args.length === 2;
      const w = name === 'cov' && args.length === (two ? 3 : 2) ? args[args.length - 1] : 0;
      if (mm.isMat(w) || (w !== 0 && w !== 1)) throw fail('weight', node, name);
      const made = (r, c, re, im) => (im.some((x) => x !== 0) ? mm.cplx(r, c, Float64Array.from(re), Float64Array.from(im)) : new mm.Mat(r, c, Float64Array.from(re)));
      const flat = (v) => {
        const [r, c] = mm.shape(v);
        const [re, im] = [mm.values(v), mm.imagOf(v)];
        const at = Array.from({ length: r * c }, (_, k) => (k % r) * c + Math.floor(k / r));
        return [at.map((k) => re[k]), at.map((k) => im[k])];
      };
      const column = (v) => made(mm.numel(v), 1, ...flat(v));
      let X;
      if (two) {
        const [x, y] = args.map(mm.toDouble);
        if (mm.numel(x) !== mm.numel(y)) throw fail('samesize', node, name);
        const [fx, fy] = [flat(x), flat(y)];
        const both = (q) => fx[q].flatMap((v, k) => [v, fy[q][k]]);
        // Two single numbers are the two values of one variable in corrcoef, as MATLAB: corrcoef(5, 7) is 1.
        X = name === 'corrcoef' && fx[0].length === 1 ? made(2, 1, both(0), both(1)) : made(fx[0].length, 2, both(0), both(1));
      } else {
        const a0 = mm.toDouble(a);
        X = mm.isVector(a0) || !mm.isMat(a0) || isEmpty(a0) ? column(a0) : a0;
      }
      const R = D.related(name, X, w, how);
      if (name === 'cov' || n < 2) return [R];
      if (mm.isComplex(X)) throw fail('realonly', node, name);
      return [R, ...D.tested(R, X, how, alpha)];
    }
    // A cell array of text is sorted as the strings it holds. Its cells keep their values.
    if (mm.isCell(a)) return cellText(node, name, args);
    if (name === 'unique') {
      // unique(A, ...) with up to three words in any order, as MATLAB: 'sorted' or 'stable', 'first' or 'last', and
      // 'rows'. Each kind of word once. Text stays text, strings stay strings and logical values stay logical.
      const seen = {};
      const GROUP = { sorted: 'order', stable: 'order', first: 'place', last: 'place', rows: 'rows' };
      for (const v of args.slice(1)) {
        const w = wordOf(node, name, v);
        if (!GROUP[w] || seen[GROUP[w]]) throw fail('uniqueopt', node, name);
        seen[GROUP[w]] = w;
      }
      const opts = { last: seen.place === 'last', rows: seen.rows === 'rows' };
      const stable = seen.order === 'stable';
      if (mm.isStr(a) || mm.isComplex(a)) return D.unique(a, stable, opts);
      const [c, ia, ic] = D.unique(mm.toDouble(a), stable, opts);
      return [mm.isChar(a) ? mm.toChar(c) : mm.isLogical(a) ? mm.toLogical(c) : c, ia, ic];
    }
    if (args.slice(1).some(mm.isComplex)) throw fail('complex', node, name);
    if (name === 'sort') {
      // sort(A), sort(A, dim), sort(A, 'descend'), sort(A, dim, 'descend'), as MATLAB; 'ascend' is the default.
      let rest = args.slice(1);
      let down = false;
      const last = rest[rest.length - 1];
      if (rest.length && (mm.isChar(last) || mm.isStr(last))) {
        // The first letters are enough, in any case, as MATLAB: sort(x, 'd').
        const start = wordOf(node, name, last).toLowerCase();
        const w = start && ['ascend', 'descend'].find((full) => full.startsWith(start));
        if (!w) throw fail('sortdir', node, name);
        down = w === 'descend';
        rest = rest.slice(0, -1);
      }
      if (rest.length && (mm.isChar(rest[0]) || mm.isStr(rest[0]))) throw fail('dim', node, name);
      // After the dimension only a direction may come: sort(x, 1, 2) is no form of MATLAB.
      if (rest.length > 1) throw fail('sortdir', node, name);
      if (mm.isStr(a)) return D.ssort(...along(a, rest[0]), down);
      if (mm.isComplex(a)) return D.csort(...along(a, rest[0]), down);
      const [v, dim] = along(mm.toDouble(a), rest[0]);
      const [b, k] = D.sort(v, dim, down);
      // Text stays text and logical values stay logical, as MATLAB.
      return [mm.like(a, b), k];
    }
    // Logical values give logical values, as MATLAB: 0.5, the median of true and false, is true, and a lane with no
    // value gives false.
    const flags = (x) => mm.toLogical(mm.map1((t) => (Number.isNaN(t) ? 0 : t), x));
    if (name === 'mode') {
      const [m, f, c] = D.mode(...along(mm.toDouble(a), args[1]));
      // The values that tie in a lane with no value are 1×0 (data.js), and 0×1 for [], as MATLAB.
      const none = mm.isMat(a) && a.rows === 0 && a.cols === 0;
      const ties = c.list.map((t) => (none && !mm.numel(t) ? new mm.Mat(0, 1) : t));
      if (!mm.isLogical(a)) return [m, f, new mm.Cell(c.rows, c.cols, ties)];
      return [flags(m), f, new mm.Cell(c.rows, c.cols, ties.map(flags))];
    }
    if (mm.isComplex(a) && name === 'median') return [D.cmedian(...along(a, args[1]), node.omit === true)];
    if (mm.isComplex(a) && (name === 'any' || name === 'all')) {
      // any leaves out a value with a NaN part, as it leaves NaN out.
      const flags = D.nonzero(a);
      if (name === 'any') flags.data.forEach((_, q) => { if (Number.isNaN(a.data[q]) || Number.isNaN(a.imag[q])) flags.data[q] = 0; });
      const [v, dim] = along(flags, args[1]);
      return [mm.toLogical(D[name](v, dim))];
    }
    if (mm.isComplex(a)) return [D.complexOf(name, ...along(a, args[1]))];
    const [v, dim] = along(mm.toDouble(a), args[1]);
    const out = name === 'median' ? D.median(v, dim, node.omit === true) : D[name](v, dim);
    if (name === 'median' && mm.isLogical(a)) return [flags(out)];
    // cummax and cummin of logical values are logical, as MATLAB.
    return [name === 'any' || name === 'all' || ((name === 'cummax' || name === 'cummin') && mm.isLogical(a)) ? mm.toLogical(out) : out];
  };

  // The first n outputs of a call. A variable can be indexed, but gives one output.
  const CELLS = A.cell.FUNCTIONS;
  // The functions on text, and those that tell the kind of a value, are in strings.js. Errors point to the call.
  const STRINGS = A.strings.FUNCTIONS;
  const stringCall = (node, args) => A.strings.run(node.name, args, (code) => { throw fail(code, node, node.name); });
  // gamma, erf, primes and the like are in numbers.js.
  const NUMBERS = A.numbers.FUNCTIONS;
  // Fuzzy logic is in fuzzy.js.
  const FUZZY = A.fuzzy.FUNCTIONS;
  // integral, fminbnd, ode45 and the like are in solve.js.
  const SOLVE = A.solve.FUNCTIONS;
  // spline, pchip, interp2 and histcounts are in interp.js.
  const INTERP = A.interp.FUNCTIONS;
  const SETS = A.sets.FUNCTIONS;
  // plus, colon, count, cell2mat, range and the like are in helpers.js.
  const HELPERS = A.helpers.FUNCTIONS;
  // gca, get, set, delete and the others that take the objects of plots are in handles.js.
  const HANDLES = A.handles.FUNCTIONS;
  const LANGUAGE = A.language.FUNCTIONS;
  const STATS = A.stats.FUNCTIONS;
  const SIGNAL = A.signal.FUNCTIONS;
  const CONTROL = A.control.FUNCTIONS;
  const OPTIM = A.optim.FUNCTIONS;
  const SCHUR = A.schur.FUNCTIONS;
  // regexp, sscanf, split and the like are in pattern.js.
  const PATTERN = A.pattern.FUNCTIONS;
  // single, int8, idivide and the like are in types.js, with what the other functions do with such values.
  const TYPES = A.types.FUNCTIONS;
  // What helpers.js needs from a call. op, range, get and put work on values as the same code typed in a line would.
  const helperCall = (node, ws) => {
    const { name, pos } = node;
    const value = (v) => ({ type: 'value', value: v, pos });
    const none = () => A.workspace.create();
    const step = (s) => (s.kind === '.' ? { kind: '.', field: s.field } : { kind: s.kind, args: s.list.map((v) => (M().isChar(v) && M().string(v) === ':' ? { type: 'all', pos } : value(v))) });
    return {
      name, moved,
      bad: badOf(node),
      op: (type, ...vals) => run(vals.length > 1 ? { type, left: value(vals[0]), right: value(vals[1]), pos } : { type, arg: value(vals[0]), pos }, none()),
      range: (vals) => {
        const [start, stop, last] = vals.map(value);
        return run(last ? { type: 'range', start, step: stop, stop: last, pos } : { type: 'range', start, stop, pos }, none());
      },
      join: (rows) => joined({ ...node, name: '[]' }, rows),
      // Another function of Alisti. An error in it names this call.
      call: (f, vals, count) => {
        try {
          return results({ type: 'call', name: f, args: vals.map(value), pos }, none(), count);
        } catch (e) {
          if (e instanceof A.AlistiError && e.text === f) e.text = name;
          throw e;
        }
      },
      get: (v, steps) => {
        const w = none();
        w.set(name, v);
        return reach({ type: 'get', name, steps: steps.map(step), pos }, w, 1);
      },
      put: (v, steps, rhs) => put(node, v, steps.map(step), none(), rhs, name),
      // The value of a line of code, with no variables of the caller. null when it stops, or when it is no value.
      value: (text) => {
        try {
          const tree = A.syntax.parse(text);
          const w = child(ws, node);
          if (tree.type !== 'matrix') return null;
          // A handle alone goes through [ ] as it is.
          const [first] = tree.rows;
          const one = tree.rows.length === 1 && first.length === 1 ? listAll(first, w) : [];
          return one.length === 1 && M().isFn(one[0]) ? one[0] : one.length ? joined(tree, [one]) : run(tree, w);
        } catch (e) {
          if (e instanceof A.AlistiError) return null;
          throw e;
        }
      },
    };
  };
  // What language.js needs from a call.
  const languageCall = (node, ws) => ({
    bad: badOf(node),
    raise: (identifier, text, stack0) => { throw Object.assign(fail('user', node, text), { identifier, stack0 }); },
    evals: (args, n) => evalValues(node, args, ws, n),
    format: (args) => {
      const list = args.map((value) => ({ type: 'value', value, pos: node.pos }));
      const out = results({ type: 'call', name: 'sprintf', args: list, pos: node.pos }, A.workspace.create(), 1)[0];
      return M().isStr(out) ? out.list[0] : M().string(out);
    },
    truth: (v) => scalarTruth({ ...node, type: node.name }, v),
    nargin: scopeOf(ws).nargin === undefined ? null : scopeOf(ws).nargin,
    nargout: scopeOf(ws).nargout === undefined ? null : scopeOf(ws).nargout,
    root: scopeOf(ws).root,
    call: (fn, args, n) => callFn(fn, { name: node.name, pos: node.pos, args: args.map((value) => ({ type: 'value', value, pos: node.pos })) }, ws, n),
    value: (tree) => run(tree, child(ws, node)),
  });
  const badOf = (node) => (code, text = node.name, count = 0) => { throw fail(code, node, text, count); };
  // A call of cell.js. Its errors point to the call.
  const cellCtx = (node, ws) => ({
    bad: (code, text = node.name) => { throw fail(code, node, text); },
    big: () => { throw fail('big', node, '', M().MAX); },
    call: (f, vals, count) => {
      const at = { name: node.name, pos: node.pos, args: vals.map((value) => ({ type: 'value', value, pos: node.pos })) };
      return callFn(f, at, ws, count);
    },
    one: (v, k) => moved(v, 1, 1, () => k),
    sizes: (list) => sizeArgs(node, list),
  });
  const cellCall = (node, ws, args, n) => A.cell.run(node.name, args, n, cellCtx(node, ws));
  // ----- 'all', 'omitnan' and 'includenan' in the data functions -----
  // The place of the dimension in the calls that take these words: sum(A, dim), var(A, w, dim) and max(A, [], dim).
  const FLAG_AT = { sum: 1, prod: 1, mean: 1, median: 1, mode: 1, any: 1, all: 1, cumsum: 1, cumprod: 1, cummax: 1, cummin: 1,
    var: 2, std: 2, max: 2, min: 2 };
  // MATLAB's words for NaN, written in full and in any case. The 'missing' ones mean the same for numbers.
  const NAN_WORDS = { omitnan: 'omit', omitmissing: 'omit', includenan: 'include', includemissing: 'include' };
  const NO_ALL = new Set(['cumsum', 'cumprod', 'cummax', 'cummin']);
  // The two directions of these four functions.
  const TURNS = ['forward', 'reverse'];
  const NO_NAN = new Set(['mode', 'any', 'all']);
  // 1 where v holds NaN, in either part of a complex value, in the shape of v. null for a value of a class that has no
  // NaN: integers, text and logical values.
  const nanPlaces = (v) => {
    const mm = M();
    if (mm.isTyped(v)) return v.kind === 'single' ? mm.tidy(new mm.Mat(v.rows, v.cols, Float64Array.from(v.list, (x) => (Number.isNaN(x) ? 1 : 0)))) : null;
    if (typeof v !== 'number' && !(mm.isMat(v) && !v.char && !v.logical)) return null;
    const [r, c] = mm.shape(v);
    const im = mm.imagOf(v);
    return mm.tidy(new mm.Mat(r, c, Float64Array.from(mm.values(v), (x, k) => (Number.isNaN(x) || Number.isNaN(im[k]) ? 1 : 0))));
  };
  // v with x in the place of each NaN, as NumPy's _replace_nan. A complex value stays complex, so that its sum goes
  // in the same order as NumPy's.
  const nanFilled = (v, x) => {
    const mm = M();
    if (mm.isTyped(v)) return new mm.Typed(v.rows, v.cols, v.kind, v.list.map((y) => (Number.isNaN(y) ? x : y)));
    const [r, c] = mm.shape(v);
    if (mm.isComplex(v)) {
      const [re, im] = [mm.values(v), mm.imagOf(v)];
      const out = (k) => Number.isNaN(re[k]) || Number.isNaN(im[k]);
      return mm.cplx(r, c, Float64Array.from(re, (y, k) => (out(k) ? x : y)), Float64Array.from(im, (y, k) => (out(k) ? 0 : y)));
    }
    return mm.tidy(new mm.Mat(r, c, Float64Array.from(mm.values(v), (y) => (Number.isNaN(y) ? x : y))));
  };
  // v with NaN where on, a list in the order of its values, is not 0.
  const nanPut = (v, on) => {
    const mm = M();
    if (mm.isTyped(v)) return new mm.Typed(v.rows, v.cols, v.kind, v.list.map((x, k) => (on[k] ? NaN : x)));
    const [r, c] = mm.shape(v);
    if (mm.isComplex(v)) {
      return mm.narrow(mm.cplx(r, c, Float64Array.from(v.data, (x, k) => (on[k] ? NaN : x)), Float64Array.from(v.imag, (x, k) => (on[k] ? 0 : x))));
    }
    return mm.tidy(new mm.Mat(r, c, Float64Array.from(mm.values(v), (x, k) => (on[k] ? NaN : x))));
  };
  // out with the value pick(k) gives, [re, im], in each place k where it gives one. For max and min with 'includenan':
  // MATLAB gives the value that holds the NaN, so max([NaN + 1i, 3], [], 'includenan') is NaN + 1i.
  const nanSet = (out, pick) => {
    const mm = M();
    if (mm.isTyped(out)) return new mm.Typed(out.rows, out.cols, out.kind, out.list.map((x, k) => (pick(k) ? NaN : x)));
    const [r, c] = mm.shape(out);
    const re = Float64Array.from(mm.values(out));
    const im = Float64Array.from(mm.imagOf(out));
    for (let k = 0; k < re.length; k++) {
      const p = pick(k);
      if (p) [re[k], im[k]] = p;
    }
    return im.some((x) => x !== 0) ? mm.narrow(mm.cplx(r, c, re, im)) : mm.tidy(new mm.Mat(r, c, re));
  };
  // The parts of a value, for nanSet: its size, its real parts and its imaginary parts, or null when it has none.
  const partsOf = (v) => {
    const mm = M();
    if (mm.isTyped(v)) return { rows: v.rows, cols: v.cols, re: v.list, im: null };
    const [rows, cols] = mm.shape(v);
    return { rows, cols, re: mm.values(v), im: mm.imagOf(v) };
  };
  // A call of a data function with more than one value. It reads MATLAB's words and then calls the function without
  // them, in the same steps as flagged in oracle.py.
  // - 'all' stands in the place of the dimension, as the vector [1 2] does: the function runs along the column A(:).
  //   max and min of an empty A then give the shapes that MATLAB R2026b shows.
  // - 'omitnan' and 'includenan' come after the dimension, once. sum, prod and mean follow numpy.nansum, numpy.nanprod
  //   and numpy.nanmean: NaN counts as 0 in a sum and as 1 in a product, and the mean is that sum over the count of
  //   the other values. median, var and std leave NaN out of each lane (data.js). max, min, cummax and cummin leave
  //   NaN out already; with 'includenan' a lane with NaN gives NaN, and max and min give its first NaN, with its place.
  //   A value of a class with no NaN goes as it is.
  // A call along a dimension past the second, where an array has size 1. It gives what the call gives down the columns
  // of the same values in one row, back in the size of the array. The array is the first value, or the one before the
  // last in trapz(x, y, dim).
  const far = (given, place, again, node) => {
    const mm = M();
    const q = node.name.endsWith('trapz') && given.length > 2 ? 1 : 0;
    const [r, c] = mm.shape(given[q]);
    const sized = (v, rows, cols) => {
      if (mm.numel(v) !== rows * cols) throw fail('dims2', node, node.name);
      return results({ type: 'call', name: 'reshape', args: [v, rows, cols].map((x) => ({ type: 'value', value: x, pos: node.pos })), pos: node.pos }, A.workspace.create(), 1)[0];
    };
    return again(given.map((v, i) => (i === q ? sized(v, 1, r * c) : i === place ? 1 : v))).map((v) => sized(v, r, c));
  };
  // The place of the dimension in the other functions that take one. trapz has it at the end.
  const DIM_AT = { sort: 1, quantile: 2, prctile: 2, iqr: 1, skewness: 2, kurtosis: 2, zscore: 2, movmean: 2, fft: 2, ifft: 2, trapz: -1, cumtrapz: -1 };
  const beyond = (node, ws, n) => {
    const given = listAll(node.args, ws);
    const again = (vals) => results({ type: 'call', name: node.name, args: vals.map((value) => ({ type: 'value', value, pos: node.pos })), pos: node.pos, plain: true }, ws, n);
    const place = DIM_AT[node.name] < 0 ? given.length - 1 : DIM_AT[node.name];
    const d = place && place < given.length && M().isTyped(given[place]) ? M().toDouble(given[place]) : given[place];
    return place && typeof d === 'number' && whole(d, 3, Infinity) ? far(given, place, again, node) : again(given);
  };
  // ----- 'MissingPlacement' and 'ComparisonMethod' -----
  // sort, sortrows and issorted take these two pairs after the dimension and the direction, and max and min take
  // 'ComparisonMethod' at the end. Each value gives way to its place in that order (ranks of data.js), NaN and <missing> to a
  // place before or after all of them, and the function itself then runs on these numbers.
  const ORDERS = { missingplacement: ['first', 'last', 'auto'], comparisonmethod: ['abs', 'real', 'auto'] };
  const ordered = (node, ws, n) => {
    const mm = M();
    const name = node.name;
    const extreme = name === 'max' || name === 'min';
    const given = listAll(node.args, ws);
    const value = (v) => ({ type: 'value', value: v, pos: node.pos });
    const blank = A.workspace.create();
    const call = (f, vals, count = 1) => results({ type: 'call', name: f, args: vals.map(value), pos: node.pos, listed: true }, blank, count);
    const bad = (code = 'orderopt') => { throw fail(code, node, name); };
    const lower = (v) => { const s = A.cell.wordOf(v); return s === null ? null : s.toLowerCase(); };
    const isText = (v) => mm.isChar(v) || mm.isStr(v);
    // The option whose name starts with the text v, or undefined.
    const option = (v) => { const s = isText(v) ? lower(v) : null; return s ? Object.keys(ORDERS).find((w) => w.startsWith(s) && (!extreme || w[0] === 'c')) : undefined; };
    let at = given.findIndex((v, i) => i > 0 && isText(v));
    if (at > 0 && !extreme) {
      const s = lower(given[at]);
      const ways = name === 'issorted' ? ['ascend', 'descend', 'monotonic', 'strictascend', 'strictdescend', 'strictmonotonic', 'rows'] : ['ascend', 'descend'];
      const fits = s ? ways.filter((w) => w.startsWith(s)) : [];
      if (fits.length) {
        at += 1;
        if (at < given.length && fits.length > 1) bad('sortedopt');
        if (at < given.length && 'rows'.startsWith(s)) bad('sortedopt');
      }
    } else if (extreme) at = given.findIndex((v, i) => i > 0 && option(v) !== undefined);
    const plain = () => results({ ...node, args: given.map(value), listed: true }, ws, n);
    if (at < 1 || at >= given.length || option(given[at]) === undefined || (at === given.length - 1 && !extreme)) return plain();
    if (extreme && at < 2) bad('flag');
    const v = given[0];
    if (mm.isCell(v)) bad(name === 'sort' ? 'cellsort' : name === 'issorted' ? 'sortedopt' : 'ordertype');
    let place = 'auto';
    let method = 'auto';
    for (let k = at; k < given.length; k += 2) {
      const word = option(given[k]);
      if (word === undefined || k + 1 === given.length) bad();
      const s = isText(given[k + 1]) ? lower(given[k + 1]) : null;
      const fits = s ? ORDERS[word].filter((w) => w.startsWith(s)) : [];
      if (fits.length !== 1) bad();
      if (mm.isChar(v) && word[0] === 'm') bad('ordertype');
      if (mm.isStr(v) && word[0] === 'c') bad('ordertype');
      if (word[0] === 'm') [place] = fits;
      else [method] = fits;
    }
    const head = given.slice(0, at);
    const matters = (x) => method !== 'auto' && (method === 'real') === mm.isComplex(x);
    if (place === 'auto' && !given.slice(0, extreme ? 2 : 1).some(matters)) {
      if (extreme && head.length === 2 && !mm.numel(head[1])) head.pop();
      return results({ ...node, args: head.map(value), listed: true }, ws, n);
    }
    if (mm.isFn(v) || mm.isStruct(v) || mm.isAbsent(v)) return call(name, head, n);
    const D = A.data;
    const count = mm.numel(v);
    // The numbers that stand for the values: NaN goes first or last in a column that goes down or up.
    const keys = (down) => {
      const k = D.ranks(v, method);
      const [, c] = mm.shape(v);
      return mm.tidy(place === 'auto' ? k : new mm.Mat(k.rows, k.cols, k.data.map((x, p) => (Number.isNaN(x) ? ((place === 'first') === down(p % c) ? count : -1) : x))));
    };
    const [r, c] = mm.shape(v);
    if (extreme && mm.numel(head[1])) {
      // max(x, y): the places of the values of both in one order.
      const out = call(name, head)[0];
      // Both in the class of the result.
      const [a, b] = head.slice(0, 2).map((x) => (mm.isTyped(out) ? call(out.kind, [x])[0] : x));
      // A NaN beside integers is left out too.
      const lost = head.slice(0, 2).flatMap((x) => (mm.isTyped(x) ? new Array(mm.numel(x)).fill(false) : Array.from(mm.values(x), Number.isNaN)));
      const [na, nb] = [mm.numel(a), mm.numel(b)];
      const parts = [a, b].map((x) => ({ re: Array.from(mm.isTyped(x) ? x.list : mm.values(x)), im: mm.isTyped(x) ? new Array(mm.numel(x)).fill(0) : Array.from(mm.imagOf(x)) }));
      const [re, im] = ['re', 'im'].map((p) => [...parts[0][p], ...parts[1][p]]);
      const both = mm.isTyped(out) ? new mm.Typed(1, na + nb, out.kind, re) : mm.cplx(1, na + nb, Float64Array.from(re), Float64Array.from(im));
      const k = mm.values(D.ranks(both, [a, b].some(mm.isComplex) && method !== 'real' ? 'abs' : method));
      const include = head.slice(2).some((w) => isText(w) && lower(w).startsWith('i'));
      const way = name === 'max' ? 1 : -1;
      const picks = [];
      mm.map2((i, j) => {
        const [p, q] = [i - 1, na + j - 1];
        const [gp, gq] = [p, q].map((s) => Number.isNaN(k[s]) || lost[s]);
        picks.push(gp || gq ? (gp === include || (gp && gq) ? (gp && !gq && !include ? q : p) : q) : way * (k[p] - k[q]) >= 0 ? p : q);
        return 0;
      }, mm.numbered(a), mm.numbered(b));
      const size = mm.shape(out);
      if (mm.isTyped(out)) return [new mm.Typed(...size, out.kind, mm.LISTS[out.kind].from(picks, (p) => re[p]))];
      const best = mm.narrow(mm.cplx(...size, Float64Array.from(picks, (p) => re[p]), Float64Array.from(picks, (p) => im[p])));
      return [mm.isLogical(out) ? mm.toLogical(best) : best];
    }
    if (extreme) {
      // max(x, [], 'ComparisonMethod', 'abs') runs as max(x).
      if (head.length === 2) head.pop();
      const dims = head.slice(2).filter((w) => !isText(w));
      if (dims.length && mm.numel(dims[0]) !== 1) {
        // The dimensions in a vector: both, one or none of the two that an array has here.
        if (n > 1) throw fail('outputs', node, name, 1);
        const near = Array.from(mm.values(mm.toDouble(dims[0]))).filter((d) => d < 3);
        call(name, [v, ...head.slice(1)]);
        const given2 = near.length === 2 ? mm.text('all') : near.length ? near[0] : 3;
        return ordered({ ...node, args: [v, head[1], given2, ...head.slice(3), mm.text('ComparisonMethod'), mm.text(method)].map(value) }, ws, 1);
      }
      const out = call(name, [keys(() => false), ...head.slice(1)], Math.max(n, 2));
      const [rows, cols] = mm.shape(out[1]);
      const spot = mm.values(out[1]);
      const whole2 = head.slice(2).some((w) => isText(w) && lower(w).startsWith('a'));
      const dim = dims.length ? mm.values(mm.toDouble(dims[0]))[0] : D.firstDim(v);
      const from = (i, j) => { const q = spot[i * cols + j] - 1; return whole2 ? (q % r) * c + Math.floor(q / r) : dim === 1 ? q * c + j : dim === 2 ? i * c + q : i * c + j; };
      const best = moved(mm.isChar(v) ? mm.toDouble(v) : v, rows, cols, from);
      return [mm.isComplex(best) ? mm.narrow(best) : best, out[1]];
    }
    const words = head.filter((w, i) => i > 0 && isText(w));
    const way = words.length ? lower(words[0]) : 'ascend';
    if (name === 'issorted') {
      const strict = way.startsWith('strict') || way.startsWith('s');
      const base = way.replace(/^strict/, '');
      const rest = head.slice(1).filter((w) => !isText(w));
      const tries = 'monotonic'.startsWith(base) ? ['ascend', 'descend'] : ['descend'.startsWith(base) ? 'descend' : 'ascend'];
      const isDown = (w) => w === 'descend';
      return [mm.toLogical(tries.some((w) => mm.values(call(name, [strict ? D.ranks(v, method) : keys(() => isDown(w)), ...rest, mm.text(strict ? `strict${w}` : w)])[0])[0] === 1) ? 1 : 0)];
    }
    const down = Boolean(way) && 'descend'.startsWith(way);
    if (name === 'sort') {
      const dim = head.length > 1 && !isText(head[1]) ? head[1] : null;
      const at2 = call(name, [keys(() => down), ...head.slice(1)], 2)[1];
      const d = dim === null ? D.firstDim(v) : mm.values(mm.toDouble(dim))[0];
      const spot = mm.values(at2);
      return [moved(v, r, c, (i, j) => (d === 1 ? (spot[i * c + j] - 1) * c + j : d === 2 ? i * c + spot[i * c + j] - 1 : i * c + j)), at2];
    }
    const cols = head.length > 1 && !isText(head[1]) ? mm.values(mm.toDouble(head[1])) : [];
    // Where a column comes twice, only its first place counts.
    const once = Array.from(cols).filter((j, k, all) => all.findIndex((q) => Math.abs(q) === Math.abs(j)) === k);
    const turned = new Set(once.filter((j) => j < 0).map((j) => -j - 1));
    const at2 = call(name, [keys((j) => down || turned.has(j)), ...head.slice(1)], 2)[1];
    const rows = mm.values(at2);
    return [moved(v, r, c, (i, j) => (rows[i] - 1) * c + j), at2];
  };
  const ORDERING = new Set(['sort', 'sortrows', 'issorted', 'max', 'min']);
  const flagged = (node, ws, n) => {
    const mm = M();
    const name = node.name;
    const place = FLAG_AT[name];
    const extreme = name === 'max' || name === 'min';
    const given = listAll(node.args, ws);
    const blank = A.workspace.create();
    const value = (v) => ({ type: 'value', value: v, pos: node.pos });
    const call = (f, vals, count = 1, omit = false) => results({ type: 'call', name: f, args: vals.map(value), pos: node.pos, plain: true, omit }, blank, count);
    const bad = () => { throw fail('flag', node, name); };
    const isText = (v) => mm.isChar(v) || mm.isStr(v);
    const reduces = name === 'sum' || name === 'prod';
    // The first letters of a word are enough, as MATLAB, when they fit one meaning: 'a' is 'all' and 'o' is 'omitnan'.
    const wordIn = (v) => {
      const s = mm.isStr(v) ? (v.list.length === 1 ? v.list[0] : null) : v.rows === 1 ? mm.string(v) : null;
      if (!s) return null;
      const w = s.toLowerCase();
      const fits = ['all', ...Object.keys(NAN_WORDS), ...(reduces ? ['default', 'double', 'native'] : []), ...(NO_ALL.has(name) ? TURNS : [])].filter((x) => x.startsWith(w));
      return new Set(fits.map((x) => NAN_WORDS[x] || x)).size === 1 ? fits[0] : w;
    };
    // The dimensions in a vector, as MATLAB's vecdim: whole numbers from 1 up, each one once, or none in a 1×0. null
    // for any other value.
    const dimList = (v) => {
      if (!mm.isMat(v) || v.char || v.logical || mm.isComplex(v) || !(mm.isVector(v) || (v.rows === 1 && !v.cols))) return null;
      const list = Array.from(v.data);
      return list.every((d) => whole(d, 1, Infinity)) && new Set(list).size === list.length ? list : null;
    };
    let t = given.findIndex((v, i) => i > 0 && isText(v));
    if (t < 0) t = given.length;
    let head = given.slice(0, t);
    let all = false;
    if (head.length === place + 1) {
      if (name === 'mode' && mm.isLogical(head[place])) throw fail('dim', node, name);
      const d = mm.isTyped(head[place]) || (mm.isLogical(head[place]) && mm.numel(head[place]) === 1) ? mm.toDouble(head[place]) : head[place];
      const list = NO_ALL.has(name) ? null : dimList(d);
      head = [...head.slice(0, place), d];
      // MATLAB gives the place of the largest value of several dimensions only with 'linear'.
      if (extreme && n > 1 && list && list.length !== 1) throw fail('outputs', node, name, 1);
      if (list) {
        // An array has two dimensions here. The others have size 1, and nothing changes along them.
        const near = list.filter((x) => x < 3);
        all = near.length === 2;
        head = all ? head.slice(0, place) : [...head.slice(0, place), near.length ? near[0] : 3];
      } else if (reduces && mm.isMat(d) && !mm.numel(d)) head = head.slice(0, place);
      if (whole(head[place], 3, Infinity)) return far([...head, ...given.slice(t)], place, (vals) => results({ type: 'call', name, args: vals.map(value), pos: node.pos, omit: node.omit }, blank, n), node);
    }
    // Weights are no logical values.
    if ((name === 'var' || name === 'std') && head.length > 1 && mm.isLogical(head[1]) && mm.numel(head[1]) > 1) throw fail('weights', node, name);
    if (t === given.length && !all) return call(name, head, n);
    // 'double', 'native' and 'default' of sum and prod stay for types.js.
    const kept = [];
    let nan = null;
    let turn = null;
    given.slice(t).forEach((v, k) => {
      if (!isText(v)) bad();
      const w = wordIn(v);
      if (w === 'all') {
        if (k > 0 || all || NO_ALL.has(name) || t !== place) bad();
        all = true;
      } else if (own(NAN_WORDS, w)) {
        if (nan !== null || NO_NAN.has(name) || (extreme && head.length < 2)) bad();
        nan = NAN_WORDS[w];
      } else if (TURNS.includes(w) && NO_ALL.has(name)) {
        if (turn !== null) bad();
        turn = w;
      } else if (reduces) kept.push(w ? mm.text(w) : v);
      else bad();
    });
    if (turn !== null) {
      // From the last value to the first: the call on the values turned around, turned back.
      const words = nan === null ? [] : [mm.text(nan === 'omit' ? 'omitnan' : 'includenan')];
      const again = (vals) => results({ type: 'call', name, args: [...vals, ...words].map(value), pos: node.pos }, blank, n);
      if (turn === 'forward' || mm.isStr(head[0]) || mm.isChar(head[0]) || mm.isCell(head[0]) || mm.isFn(head[0]) || mm.isStruct(head[0]) || mm.isAbsent(head[0])) return again(head);
      const dim = head.length > 1 ? head[1] : A.data.firstDim(head[0]);
      if (dim !== 1 && dim !== 2) return again(head);
      const flip = (x) => call(dim === 1 ? 'flipud' : 'fliplr', [x])[0];
      return again([flip(head[0]), dim]).map(flip);
    }
    if (all && extreme && !(head.length > 1 && mm.numel(head[1]) === 0)) bad();
    // Weights go along one dimension.
    if (all && (name === 'var' || name === 'std') && head.length > 1 && mm.numel(head[1]) && !(mm.numel(head[1]) === 1 && [0, 1].includes(mm.toDouble(head[1])))) throw fail('weights', node, name);
    let vals = head;
    if (all) {
      const a = head[0];
      const whole = typeof a === 'number' || mm.isMat(a) || mm.isTyped(a);
      vals = [whole ? call('reshape', [a, mm.numel(a), 1])[0] : a, ...head.slice(1), 1];
      if (whole && extreme && mm.numel(a) === 0) {
        if (n > 2) throw fail('outputs', node, name, 2);
        const [r, c] = mm.shape(a);
        const size = r === 0 && c === 0 ? [0, 0] : r === 0 ? [0, 1] : [1, 0];
        return [call('reshape', [call(name, vals)[0], ...size])[0], new mm.Mat(...size)];
      }
    } else if (nan !== null && extreme && vals.length === 2 && mm.numel(vals[1]) === 0) {
      // max(A, [], 'omitnan') runs along the first dimension that is not 1, as max(A).
      vals = [...vals, A.data.firstDim(vals[0])];
    }
    const full = [...vals, ...kept];
    if (nan === null) return call(name, full, n);
    const a = vals[0];
    const places = nanPlaces(a);
    const dimOr = (d) => dimOf(node, mm.isTyped(d) ? mm.toDouble(d) : d);
    if (nan === 'omit') {
      if (places === null || extreme || name === 'cummax' || name === 'cummin') return call(name, full, n);
      if (name === 'sum' || name === 'cumsum' || name === 'prod' || name === 'cumprod') {
        return call(name, [nanFilled(a, name.endsWith('sum') ? 0 : 1), ...full.slice(1)], n);
      }
      if (name === 'mean' && vals.length < 3 && n < 2) {
        if (vals.length > 1) dimOr(vals[1]);
        const total = call('sum', [nanFilled(a, 0), ...vals.slice(1)])[0];
        const count = call('sum', [mm.map1((x) => 1 - x, places), ...vals.slice(1)])[0];
        return [run({ type: './', left: value(total), right: value(count), pos: node.pos }, blank)];
      }
      return call(name, full, n, name === 'median' || name === 'var' || name === 'std');
    }
    const some = (v) => v !== null && mm.values(v).some((x) => x !== 0);
    if (name === 'cummax' || name === 'cummin') {
      const out = call(name, full, n);
      if (!some(places)) return out;
      return [nanPut(out[0], mm.values(call('cumsum', [places, ...vals.slice(1)])[0]))];
    }
    if (extreme && vals.length === 2) {
      // max(A, B, 'includenan'): where either value is NaN, that value, and the one of A when both are.
      const out = call(name, full, n);
      const other = nanPlaces(vals[1]);
      if (!some(places) && !some(other)) return out;
      if (nanPlaces(out[0]) === null) throw fail('typed', node, name);
const from = [[vals[0], places], [vals[1], other]].filter(([, p]) => some(p)).map(([v, p]) => ({ ...partsOf(v), on: mm.values(p) }));
      const wide = mm.isTyped(out[0]) ? out[0].cols : mm.shape(out[0])[1];
      return [nanSet(out[0], (k) => {
        const [i, j] = [Math.floor(k / wide), k % wide];
        for (const s of from) {
          const q = (s.rows === 1 ? 0 : i) * s.cols + (s.cols === 1 ? 0 : j);
          if (s.on[q]) return [s.re[q], s.im ? s.im[q] : 0];
        }
        return null;
      })];
    }
    if (extreme) {
      const out = call(name, full, Math.max(n, 2));
      if (!some(places)) return out;
      const [r, c] = mm.shape(a);
      const flat = mm.values(places);
      const [count, len, at] = dimOr(vals[2]) === 1 ? [c, r, (l, k) => k * c + l] : [r, c, (l, k) => l * c + k];
      const first = Array.from({ length: count }, (_, l) => {
        for (let k = 0; k < len; k++) if (flat[at(l, k)]) return k + 1;
        return 0;
      });
      const [m, i] = out;
const src = partsOf(a);
      const held = (l) => (first[l] ? [src.re[at(l, first[l] - 1)], src.im ? src.im[at(l, first[l] - 1)] : 0] : null);
      return [nanSet(m, held), mm.tidy(new mm.Mat(...mm.shape(i), Float64Array.from(mm.values(i), (x, l) => first[l] || x)))];
    }
    return call(name, full, n);
  };
  const results = (node, ws, n) => {
    const mm = M();
    const { functions: F } = A.functions;
    const name = node.name;
    if (ws.has(name)) {
      const at = n > 1 ? undefined : onePlace(node, ws, name);
      if (at !== undefined) return [ws.one(name, at)];
      const v = ws.get(name);
      if (mm.isFn(v)) return callFn(v, node, ws, n);
      if (n > 1) throw fail('outputs', node, name, 1);
      return [index(node, ws, v)];
    }
    if (userFn(ws, name)) {
      const outs = scopeOf(ws).invoke(name, listAll(node.args, ws), n, node, ws);
      if (!outs.length) throw fail('noval', node, name);
      return outs;
    }
    if (missing(ws, name)) throw fail('fewargs', node, name);
    if (!known(name)) throw fail('notfn', node, name);
    if (name === 'colormap' && !node.args.length && n < 2) return [mapNow(ws)];
    const told = reads(node, ws, n);
    if (told) return told;
    if (name === 'rng') {
      if (n > 1) throw fail('outputs', node, name, 1);
      return [rng(node, ws, true)];
    }
    if (own(HANDLES, name)) {
      const outs = handleCall(node, ws, listAll(node.args, ws));
      if (!outs.length) throw fail('noval', node, name);
      if (n > 1) throw fail('outputs', node, name, 1);
      return outs;
    }
    // map = colormap('hot') gives the map it sets.
    if (name === 'colormap') {
      if (n > 1) throw fail('outputs', node, name, 1);
      const vals = listAll(node.args, ws);
      // colormap(ax) alone reads the map of these axes.
      if (vals.length === 1 && isAxes(ws, vals[0])) return [A.handles.get(handleCtx(node, ws), vals[0].list[0][0], 'Colormap')];
      const { r } = statement(node, ws, vals);
      act(node, ws, r);
      return [A.handles.get(handleCtx(node, ws), r.figure.at ?? madeBy(ws, name, r)[0], 'Colormap')];
    }
    if (GIVES.has(name)) {
      const most = FLAT.has(name) ? 2 : 1;
      if (n > most) throw fail('outputs', node, name, most);
      const outs = given(node, ws);
      if (outs.length < n) throw fail('surfsize', node, name);
      return outs.slice(0, Math.max(n, 1));
    }
    if (STATEMENTS.has(name)) throw fail('noval', node, name);
    if (ORDERING.has(name) && !node.plain && !node.listed && node.args.length > 1) return ordered(node, ws, n).slice(0, n);
    if (own(FLAG_AT, name) && !node.plain && node.args.length > 1) return flagged(node, ws, n);
    if (own(DIM_AT, name) && !node.plain && node.args.length > 1) return beyond(node, ws, n);
    const { args, outs } = valuesOf(node, ws, n);
    if (outs) return outs.slice(0, n);
    const most2 = outputsOf(name, args.length);
    if (n > most2) throw fail('outputs', node, name, most2);
    if (own(TEXT, name)) return [textCall(node, args)];
    if (own(COMPLEX, name)) return [complexCall(node, args)];
    if (own(LOGIC, name)) return [logicCall(node, args)];
    if (own(NUMERIC, name)) return numericCall(node, ws, args, n);
    if (own(ARRAY, name)) return arrayCall(node, args).slice(0, n);
    if (own(BITS, name)) return [bitsCall(node, args)];
    if (own(CELLS, name)) return cellCall(node, ws, args, n);
    if (own(STRINGS, name)) return stringCall(node, args).slice(0, n);
    if (own(FUZZY, name)) return A.fuzzy.run(name, args, n, badOf(node)).slice(0, n);
    if (own(NUMBERS, name)) return [A.numbers.run(name, args, badOf(node))];
    if (own(SOLVE, name)) return A.solve.run(name, args.map(plain), n, badOf(node), caller(node, ws)).slice(0, n);
    if (own(PATTERN, name)) return A.pattern.run(name, args.map(plain), n, badOf(node)).slice(0, n);
    if (own(INTERP, name)) return A.interp.run(name, args, n, badOf(node)).slice(0, n);
    if (own(STATS, name)) return A.stats.run(name, args, badOf(node)).slice(0, n);
    if (own(SIGNAL, name)) return A.signal.run(name, args, n, badOf(node), moved).slice(0, n);
    if (own(CONTROL, name)) return A.control.run(name, args, n, badOf(node)).slice(0, n);
    if (own(OPTIM, name)) return A.optim.run(name, args.map(plain), n, badOf(node), caller(node, ws)).slice(0, n);
    if (own(SCHUR, name)) return A.schur.run(name, args, n, badOf(node)).slice(0, n);
    if (own(LANGUAGE, name)) return A.language.run(name, args, n, languageCall(node, ws)).slice(0, n);
    if (own(HELPERS, name)) return A.helpers.run(name, args, n, helperCall(node, ws)).slice(0, n);
    if (own(SETS, name)) {
      return A.sets.run(name, args, n, badOf(node), { moved, sizes: (list) => sizeArgs(node, list), rand: () => generator(ws).rand(),
        call: (fn) => (...vals) => callFn(fn, { name: node.name, pos: node.pos, args: vals.map((value) => ({ type: 'value', value, pos: node.pos })) }, ws, 1)[0] }).slice(0, n);
    }
    if (own(DATA, name)) {
      const out = data(node, args, n);
      // find gives k alone, or rows, columns and values.
      return name === 'find' && n > 1 ? out.slice(1, 1 + n) : out.slice(0, n);
    }
    if (name === 'size' && n > 1) return mm.shape(args[0]).slice(0, n);
    return [apply(node, ws, args)];
  };

  // v as a string array, as MATLAB's string(v): a char array gives one string a row ('' gives ""); each number of a
  // matrix its own num2str text, NaN <missing>, a complex one a+bi; logical values "true" and "false".
  const toStr = (v, node) => {
    const mm = M();
    if (mm.isStr(v)) return mm.isAbsent(v) ? new mm.Str(v.rows, v.cols, v.list) : v;
    if (mm.isTyped(v)) return new mm.Str(v.rows, v.cols, Array.from(v.list, (x) => A.types.textOf(x, v.kind)));
    // A complex number with a NaN part is <missing>, as a NaN is.
    if (mm.isComplex(v)) return new mm.Str(v.rows, v.cols, Array.from(v.data, (re, k) => (Number.isNaN(re) || Number.isNaN(v.imag[k]) ? null : A.text.cnum2str(re, v.imag[k], undefined, true))));
    // A logical array gives "true" and "false", as MATLAB.
    if (mm.isLogical(v)) return new mm.Str(v.rows, v.cols, Array.from(v.data, (x) => (x ? 'true' : 'false')));
    if (mm.isChar(v)) {
      if (!v.rows) return mm.str('');
      const s = mm.string(v);
      return new mm.Str(v.rows, 1, Array.from({ length: v.rows }, (_, i) => s.slice(i * v.cols, (i + 1) * v.cols)));
    }
    const one = (x) => (Number.isNaN(x) ? null : A.text.num2str(x));
    if (!mm.isMat(v)) return mm.str(one(v));
    return new mm.Str(v.rows, v.cols, Array.from(v.data, one));
  };
  // [a b; c d] with a string in it: every piece becomes strings, joined as numbers would be.
  const joinStr = (node, parts) => joinBox(node, parts.map((items) => items.map((v) => toStr(v, node))));
  // [a b; c d] of strings, of cells or of structs with the same fields.
  const joinBox = (node, parts) => {
    const mm = M();
    const list = [];
    const where = parts.map((items) => items.map((s) => {
      // An empty piece keeps its size: the size of a join of empty pieces comes from them (emptyJoin in matrix.js).
      const at = s.list.length ? mm.places(s, list.length) : new mm.Mat(s.rows, s.cols);
      for (const x of s.list) list.push(x);
      return at;
    }));
    const v = mm.concat(where);
    if (v === 'concat') throw fail('concat', node);
    if (v === 'big') throw fail('big', node, '', mm.MAX);
    return mm.fromPlaces(v, list, parts.flat()[0]);
  };
  // a + b with a string: each pair joined, with NumPy broadcasting. <missing> with anything is <missing>.
  const plusStr = (node, a, b) => {
    const mm = M();
    if (mm.isAbsent(a) || mm.isAbsent(b)) throw fail('missing', node, '+');
    const sa = toStr(a, node);
    const sb = toStr(b, node);
    const list = [];
    const join = (i, j) => {
      const x = sa.list[i - 1];
      const y = sb.list[j - 1];
      list.push(x === null || y === null ? null : x + y);
      return list.length;
    };
    const pa = mm.places(sa);
    const pb = mm.places(sb);
    const out = mm.map2(join, pa, pb);
    if (out === null) throw fail('size', node, dims(a), dims(b));
    if (out === 'big') throw fail('big', node, '', mm.MAX);
    return mm.fromPlaces(out, list);
  };

  const known = (name) => own(A.functions.functions, name) || own(SPECIAL, name) || own(DATA, name) || own(TEXT, name)
    || own(FIGURE, name) || own(LOGIC, name) || own(NUMERIC, name) || own(COMPLEX, name) || own(ARRAY, name) || own(BITS, name)
    || own(CELLS, name) || own(STRINGS, name) || own(FUZZY, name) || own(NUMBERS, name) || own(SOLVE, name) || own(INTERP, name)
    || own(SETS, name) || own(LANGUAGE, name) || own(STATS, name) || own(SIGNAL, name) || own(CONTROL, name) || own(OPTIM, name) || own(SCHUR, name)
    || own(PATTERN, name) || own(TYPES, name) || own(HELPERS, name) || own(HANDLES, name);
  const reserved = (name) => (known(name) && !FREE.has(name)) || KEYWORDS.has(name);
  // The values of a call, after its count is checked, as { args }, or { outs }, the outputs, when types.js has them: for single
  // and integer values. Text only goes where the function takes it.
  const values = (node, ws) => valuesOf(node, ws, 1).args;
  // Where MATLAB R2026b stops with a logical value, and with text: the calls of tests/matlab_refused.json, typed in it.
  // Each name has its places, from 0. 'k' is place k in any call, 'n:k' is place k of a call with n values, and a
  // letter at the end keeps it to one value (s) or to an array (a). sin(true) and sin('a') are errors in MATLAB,
  // and round(true) is not, but round(true, 2) is.
  const NO_LOGICAL = {
    fprintf: ['0'], sin: ['0'], cos: ['0'], tan: ['0'], sind: ['0'], cosd: ['0'], tand: ['0'], deg2rad: ['0'], rad2deg: ['0'],
    asin: ['0'], acos: ['0'], atan: ['0'], atan2: ['0', '1'], sinh: ['0'], cosh: ['0'], tanh: ['0'], asinh: ['0'],
    acosh: ['0'], atanh: ['0'], exp: ['0'], expm1: ['0'], log: ['0'], log10: ['0'], log2: ['0'], log1p: ['0'],
    sqrt: ['0'], round: ['1', '2:0'], hypot: ['0', '1'], eps: ['0'], gamma: ['0'], gammaln: ['0'], beta: ['0', '1'],
    erf: ['0'], erfc: ['0'], erfinv: ['0'], factorial: ['0'], isprime: ['0'], randperm: ['1'], circshift: ['2:1'],
    sort: ['1'], sortrows: ['1'], zscore: ['0'], normpdf: ['2'], norminv: ['0', '2'], char: ['0'], pad: ['1'],
    join: ['1', '2'], sscanf: ['2'], extractBefore: ['1'], extractAfter: ['1'], extractBetween: ['1', '2'], cell: ['1:0'],
    bitshift: ['0', '1'], dec2bin: ['1'], dec2hex: ['1'], polyval: ['0', '1', '3'], residue: ['3:1a'], interp1: ['2'], quantile: ['2'], prctile: ['2'],
    iqr: ['1'], dot: ['2'], split: ['2'], lsim: ['3'], linprog: ['5', '6'], lsqcurvefit: ['1', '4', '5'], lsqnonneg: ['0', '1'],
    spline: ['2'], pchip: ['2'], interp2: ['3:1', '3:2', '4:1', '4:2', '5:0', '5:1', '5:3', '5:4', '6:0', '6:1', '6:3', '6:4'], det: ['0'], inv: ['0'], norm: ['0', '1'], eig: ['0'],
    svd: ['0'], rank: ['0', '1'], pinv: ['0', '1'], expm: ['0'], lu: ['0'], qr: ['0'], chol: ['0'], cond: ['0', '1'],
    hess: ['0'], schur: ['0'], sqrtm: ['0'], logm: ['0'], rref: ['0'],
    null: ['0', '1'], orth: ['0', '1'], fzero: ['1'], fsolve: ['1'], fminbnd: ['1', '2'], fminsearch: ['1'], quadprog: ['1', '6', '7', '8'],
    integral: ['1', '2'], quadgk: ['1', '2'], del2: ['0'], polyfit: ['0', '1'], ode45: ['1'], ode23: ['1'], butter: ['0', '3:1'], freqz: ['0', '1', '2'], filtfilt: ['0', '1'],
    xcorr: ['2', '2:1s', '3:1'], hann: ['0'], hamming: ['0'], detrend: ['0'], unwrap: ['0', '2'], tf: ['0', '1', '2'],
    ss: ['2'], feedback: ['0', '1'], series: ['0', '1'], parallel: ['0', '1'], evalfr: ['1'], c2d: ['1'], step: ['1'],
    impulse: ['1'],
  };
  const NO_TEXT = {
    sin: ['0'], cos: ['0'], tan: ['0'], asin: ['0'], acos: ['0'], atan: ['0'], sinh: ['0'], cosh: ['0'], tanh: ['0'],
    asinh: ['0'], acosh: ['0'], atanh: ['0'], exp: ['0'], expm1: ['0'], log: ['0'], log10: ['0'], log2: ['0'],
    log1p: ['0'], sqrt: ['0'], round: ['2:0'], max: ['1'], min: ['1'],
  };
  const refusedAt = (table, name, values, is) => own(table, name) && table[name].some((entry) => {
    const [, count, place, only] = /^(?:(\d+):)?(\d+)([sa]?)$/.exec(entry);
    const v = values[Number(place)];
    return (!count || Number(count) === values.length) && v !== undefined && is(v) && (!only || (only === 's') === (M().numel(v) === 1));
  });

  // The n of randperm(n, k), for the text of its error.
  const countOf = (v) => { const n = M().toDouble(v); return typeof n === 'number' && n >= 0 ? n : M().MAX; };
  // Where MATLAB R2026b stops for the size of a value or for a text that others take: the error, or null. The calls are
  // in tests/matlab_refused.json too. MATLAB takes [] in many places where it stops at zeros(0, 3).
  const refusedFor = (name, given) => {
    const mm = M();
    const [a, b] = given;
    const wide = (v) => mm.isMat(v) && v.rows === 0 && v.cols > 0;
    const flat = (v) => mm.isMat(v) && v.rows !== 1 && v.cols !== 1;
    const odd = (v) => flat(v) && !mm.numel(v) && v.rows + v.cols > 0;
    const blank = (v) => mm.isChar(v) && v.rows + v.cols === 0;
    const written = (v) => mm.isChar(v) && mm.numel(v) > 0;
    const whole = (v) => { const x = mm.toDouble(v); return typeof x !== 'number' || Number.isInteger(x); };
    const integers = (v) => mm.isTyped(v) && v.kind !== 'single';
    switch (name) {
      case 'median': case 'mode': return mm.isChar(a) && !mm.numel(a) ? 'text' : null;
      case 'cov': case 'corrcoef': return blank(a) ? 'text' : null;
      case 'var': case 'std': case 'skewness': case 'kurtosis': return given.length < 3 && blank(a) ? 'text' : null;
      case 'trapz': return given.length < 3 && given.some(blank) ? 'text' : null;
      case 'meshgrid': return given.some(blank) ? 'text' : null;
      case 'randperm': return given.length < 2 ? null : mm.isChar(a) ? 'text' : !mm.numel(b) || mm.toDouble(b) < 0 ? 'count' : null;
      case 'repmat': return given.length > 1 && given.slice(1).some((v) => !mm.numel(v) || !whole(v)) ? 'integer' : null;
      case 'size': return given.length === 2 && flat(b) && b.rows + b.cols > 0 ? 'vector' : null;
      case 'diff': return written(b) ? 'integer' : null;
      case 'cell': return given.length === 1 && written(a) ? 'text' : null;
      case 'normcdf': {
        const last = given[given.length - 1];
        return given.length > 1 && mm.isChar(last) && mm.string(last).toLowerCase() !== 'upper' ? 'upperopt' : null;
      }
      case 'strfind': return mm.isLogical(b) ? 'nological' : odd(b) ? 'textrow' : null;
      case 'dec2hex': return given.length > 1 && !whole(b) ? 'integer' : null;
      case 'quantile': case 'prctile': case 'zscore': return given.length > 2 && !mm.numel(given[2]) ? 'dim' : null;
      case 'iqr': return given.length > 1 && !mm.numel(b) ? 'dim' : null;
      case 'integral': case 'integral2': case 'quadgk': return given.some((v, i) => i > 3 && mm.isLogical(v) && mm.isChar(given[i - 1]) && /^(abs|rel)tol$/i.test(mm.string(given[i - 1]))) ? 'nological' : null;
      case 'accumarray': return given.length > 4 && [mm.isStr, mm.isFn, mm.isStruct].some((is) => is(given[4])) ? 'accfill' : null;
      case 'fft2': case 'ifft2': return given.length > 2 && given.slice(1).some((v) => !mm.numel(v)) ? 'fft2size' : null;
      case 'ismember': return [a, b].some(mm.isLogical) && [a, b].some(mm.isChar) ? 'setkind' : null;
      case 'gcd': case 'lcm': case 'bitshift': case 'complex': {
        // No row with a column here: the two are of one size, or one of them is a number.
        const apart = given.length === 2 && mm.numel(a) !== 1 && mm.numel(b) !== 1 && mm.shape(a).join() !== mm.shape(b).join();
        return apart ? 'distsize' : null;
      }
      case 'polyint': return wide(a) ? 'rowvec' : null;
      case 'deconv': {
        if (odd(a)) return 'vector';
        const longer = mm.numel(a) >= mm.numel(b);
        return mm.isChar(a) && longer && mm.numel(a) ? 'text' : integers(a) && !longer ? 'floatonly' : null;
      }
      case 'gradient': return given.slice(1).some((v) => integers(v) && mm.numel(v) === 1) ? 'intmix' : null;
      case 'freqz': return odd(b) ? 'vector' : null;
      case 'xcorr': {
        const pair = given.length > 1 && mm.numel(b) !== 1 && !mm.isChar(b) && !mm.isStr(b);
        return pair && [a, b].some((v) => flat(v) && !mm.numel(v)) ? 'vector' : null;
      }
      default: return null;
    }
  };

  // The values of a function that ends in sizes, without the sizes of 1 after the second.
  const shorter = (node, given) => {
    const mm = M();
    const word = given.findIndex((v, i) => i > 0 && (mm.isChar(v) || mm.isStr(v)));
    const end = word < 0 ? given.length : word;
    const sizes = given.slice(0, end);
    const most = SIZED[node.name];
    while (sizes.length > most && sizes[sizes.length - 1] === 1) sizes.pop();
    if (sizes.length > most && sizes.slice(most).every((v) => typeof v === 'number')) throw fail('dims2', node, node.name);
    return [...sizes, ...given.slice(end)];
  };
  // char(a, b, ...): each value a row, or its rows, with spaces after the short ones. '' is a row of spaces. A number is the
  // letter of that code. Strings and cell arrays go alone, as MATLAB.
  const charRows = (node, given) => {
    const mm = M();
    const rows = given.map((v) => (mm.isTyped(v) ? mm.toDouble(v) : v)).flatMap((v) => {
      if (!mm.isChar(v) && (typeof v !== 'number') && !(mm.isMat(v) && !v.logical && !v.imag)) throw fail('charrows', node);
      const w = mm.toChar(v);
      return mm.numel(w) ? Array.from({ length: w.rows }, (_, i) => mm.letters(Array.from(w.data.subarray(i * w.cols, (i + 1) * w.cols)))) : [''];
    });
    const cols = Math.max(...rows.map((s) => s.length));
    return new mm.Mat(rows.length, cols, mm.codes(rows.map((s) => s.padEnd(cols, ' ')).join('')), true);
  };
  // sin, cos and tan of a complex angle in degrees: sind(a + bi) = sind(a) cosh(b) + i cosd(a) sinh(b), with b in radians.
  const degrees = (name, v) => {
    const { sind, cosd } = A.functions.functions;
    const { sinh, cosh } = A.functions.functions;
    const parts = (re, im) => {
      const b = (im * Math.PI) / 180;
      return [[sind(re) * cosh(b), cosd(re) * sinh(b)], [cosd(re) * cosh(b), -(sind(re) * sinh(b))]];
    };
    return M().cmap1((re, im) => {
      const [s, c] = parts(re, im);
      return name === 'sind' ? s : name === 'cosd' ? c : A.complex.div(s[0], s[1], c[0], c[1]);
    }, v);
  };
  // The outputs of another call on these values, from the place of node.
  const again_ = (node, ws, vals, name = node.name, count = 1) => results({ type: 'call', name, args: vals.map((value) => ({ type: 'value', value, pos: node.pos })), pos: node.pos, plain: node.plain, omit: node.omit }, ws, count);
  // x as [f, e], with x = f * 2^e and |f| from 0.5 to 1.
  const halves = (x) => {
    if (x === 0 || !Number.isFinite(x)) return [x, 0];
    let [f, e] = [x, 0];
    while (Math.abs(f) >= 2 ** 60) { f *= 2 ** -60; e += 60; }
    while (Math.abs(f) < 2 ** -60) { f *= 2 ** 60; e -= 60; }
    while (Math.abs(f) >= 1) { f /= 2; e += 1; }
    while (Math.abs(f) < 0.5) { f *= 2; e -= 1; }
    return [f, e];
  };
  // Calls that need no more than a look at their values: { outputs } or null for the others.
  const simple = (node, given, ws, n) => {
    const mm = M();
    const { name } = node;
    const [a] = given;
    if (!given.length) {
      if (name === 'horzcat' || name === 'vertcat') return [mm.empty()];
      if (name === 'char') return [new mm.Mat(0, 0, undefined, true)];
      if (name === 'string') return [mm.str('')];
      return null;
    }
    if (name === 'isreal' && given.length === 1) return [mm.toLogical(!mm.isFn(a) && (mm.isTyped(a) || !mm.isBox(a)) && !mm.isComplex(a) ? 1 : 0)];
    // [f, e] = log2(x): x is f .* 2.^e, with the size of f from 0.5 to 1, as numpy.frexp. e is 0 for 0, NaN and Inf.
    if (name === 'log2' && n === 2 && given.length === 1) {
      const single = mm.isTyped(a) && a.kind === 'single';
      if (mm.isTyped(a) && !single) throw fail('floatonly', node, name);
      if (mm.isLogical(a)) throw fail('nological', node, name);
      if (mm.isChar(a)) throw fail('text', node, name);
      if (mm.isStr(a)) throw fail('strop', node, name);
      refuse(node, name, a);
      if (mm.isComplex(a)) throw fail('realonly', node, name);
      const x = single ? mm.toDouble(a) : a;
      return [0, 1].map((k) => { const v = mm.map1((t) => halves(t)[k], x); return single ? A.types.convert(v, 'single') : v; });
    }
    // A function handle is one value.
    if (mm.isFn(a)) {
      if (['fliplr', 'flipud', 'flip'].includes(name)) return [a];
      if (['size', 'numel', 'length', 'isempty', 'islogical'].includes(name)) return results({ ...node, args: given.map((value, i) => ({ type: 'value', value: i ? value : 0, pos: node.pos })) }, ws, n);
      if (name === 'char') return again_(node, ws, [a], 'func2str');
      if (name === 'num2cell' && given.length === 1) return [new mm.Cell(1, 1, [a])];
    }
    if (name === 'char' && given.length > 1) return [charRows(node, given)];
    // A cell array with no texts, as MATLAB, and num2str of one string: its text.
    if (mm.isCell(a) && !mm.numel(a)) {
      if (name === 'num2str') return [mm.text('')];
      if (name === 'strlength' && given.length === 1) return [new mm.Mat(...mm.shape(a))];
      if ((name === 'bin2dec' || name === 'hex2dec') && given.length === 1) return [mm.empty()];
    }
    if (name === 'num2str' && mm.isStr(a) && !mm.isAbsent(a) && mm.numel(a) < 2) return [mm.text(a.list[0] || '')];
    // num2cell(A, 1) gives a cell for each column, num2cell(A, 2) one for each row, and num2cell(A, [1 2]) one in all.
    if (name === 'num2cell' && given.length > 1 && !mm.isFn(a)) {
      const dims = Array.from(mm.values(plainTyped(given[1])));
      if (!dims.length || !mm.shape(given[1]).includes(1) || mm.isChar(given[1]) || mm.isComplex(given[1]) || new Set(dims).size < dims.length || !dims.every((d) => whole(d, 1, Infinity))) throw fail('dim', node, name);
      const [r, c] = mm.shape(a);
      const [h, w] = [dims.includes(1) ? r : 1, dims.includes(2) ? c : 1];
      const [down, across] = [dims.includes(1) ? 1 : r, dims.includes(2) ? 1 : c];
      return [new mm.Cell(down, across, Array.from({ length: down * across }, (_, k) => {
        const [i0, j0] = [Math.floor(k / across), k % across];
        const v = moved(a, h, w, (i, j) => (i0 + i) * c + j0 + j);
        return mm.isMat(v) && mm.numel(v) === 1 && !v.char && !v.logical && !v.imag ? mm.values(v)[0] : v;
      }))];
    }
    if (!given.some(mm.isComplex)) return null;
    const again = (vals, name2 = name, count = 1) => again_(node, ws, vals, name2, count);
    // Complex values in their order, by absolute value and then by angle: the function runs on their places in it.
    if ((name === 'cummax' || name === 'cummin' || name === 'mode') && n < 3 && mm.isComplex(a)) {
      const [size, angle] = ['abs', 'angle'].map((f) => mm.values(again([a], f)[0]));
      const order = Array.from(size, (_, k) => k).filter((k) => !Number.isNaN(size[k])).sort((p, q) => size[p] - size[q] || angle[p] - angle[q]);
      const rank = new Float64Array(size.length).fill(NaN);
      const firsts = [];
      order.forEach((k, i) => {
        const last = i ? order[i - 1] : -1;
        if (last < 0 || size[k] !== size[last] || angle[k] !== angle[last]) firsts.push(k);
        rank[k] = firsts.length;
      });
      const [out, ...more] = again([mm.tidy(new mm.Mat(a.rows, a.cols, rank)), ...given.slice(1)], name, n);
      const [r, c] = mm.shape(out);
      const from = (data) => Float64Array.from(mm.values(out), (x) => (Number.isNaN(x) ? NaN : data[firsts[x - 1]]));
      return [mm.narrow(mm.cplx(r, c, from(a.data), from(a.imag))), ...more];
    }
    if (name === 'deconv' && given.length === 2) {
      const [y, h] = given;
      const [ny, nh] = [mm.numel(y), mm.numel(h)];
      if (!mm.isVector(y) || !mm.isVector(h) || !nh || (mm.realOf(h).data ? mm.realOf(h).data[0] : mm.realOf(h)) === 0 && mm.imagOf(h)[0] === 0) return null;
      if (ny < nh) return [0, y];
      const one = mm.row(Float64Array.from({ length: ny - nh + 1 }, (_, k) => (k ? 0 : 1)));
      const [q] = again([y, h, one], 'filter');
      const [back] = again([h, q], 'conv');
      return [q, mm.cmap2((p, s, t, u) => [p - t, s - u], y, back)];
    }
    if (['sind', 'cosd', 'tand'].includes(name) && given.length === 1) return [degrees(name, a)];
    if (name === 'eps' && given.length === 1) return again([again([a], 'abs')[0]]);
    if (name === 'logspace') return [mm.cmap1((re, im) => A.complex.pow(10, 0, re, im), again(given, 'linspace')[0])];
    // (a b)' of complex polynomials, from their product.
    if (name === 'polyder' && given.length === 2 && n < 2) return again(again(given, 'conv'));
    if (name === 'sortrows' && mm.isComplex(a)) {
      // By absolute value and then by angle, as sort: each column gives these two.
      const [r, c] = mm.shape(a);
      const [size, angle] = ['abs', 'angle'].map((f) => mm.values(again([a], f)[0]));
      const keys = mm.tidy(new mm.Mat(r, 2 * c, Float64Array.from({ length: 2 * r * c }, (_, k) => (k % 2 ? angle : size)[(k - (k % 2)) / 2])));
      const rest = given.slice(1).map((v) => (mm.isChar(v) || mm.isStr(v) ? v
        : mm.row(Float64Array.from(Array.from(mm.values(v)).flatMap((j) => [Math.sign(j) * (2 * Math.abs(j) - 1), 2 * j])))));
      const [, at] = again([keys, ...rest], 'sortrows', 2);
      const rows = mm.values(at);
      return [moved(a, r, c, (i, j) => (rows[i] - 1) * c + j), at];
    }
    if (!own(LINEAR, name) || (name === 'accumarray' && given.length > 3 && !isNone(given[3]))) return null;
    // A constant in polyint is a value of its own, 0 beside the other part when it is not given.
    if (name === 'xcorr') {
      // Always as x, y and the most lags: one number after x is the lags, and never a second array.
      const word = given.length > 1 ? A.cell.wordOf(given[given.length - 1]) : null;
      const nums = word === null ? given : given.slice(0, -1);
      if (nums.length > 3 || !given.some(mm.isComplex) || /^(nor|c)/i.test(word || '')) return null;
      const pair = nums.length === 3 || (nums.length === 2 && mm.numel(nums[1]) !== 1);
      const [x, y, lags] = pair ? nums : [a, a, nums[1]];
      if (Math.min(...mm.shape(x)) > 1 || (lags !== undefined && mm.isComplex(lags))) return null;
      if (nums.length < 3) return again([x, y, lags === undefined ? Math.max(mm.numel(x), mm.numel(y)) - 1 : lags, ...given.slice(nums.length)], name, n);
    }
    const at = LINEAR[name].find((i) => i < given.length && mm.isComplex(given[i]));
    if (at === undefined) return null;
    const v = given[at];
    const imag = mm.tidy(new mm.Mat(v.rows, v.cols, Float64Array.from(mm.imagOf(v))));
    const zero = (w) => (mm.isMat(w) ? mm.tidy(new mm.Mat(w.rows, w.cols)) : 0);
    const [re, im] = [mm.realOf(v), imag].map((part, k) => again(given.map((w, i) => (i === at ? part : k && name === 'polyint' ? zero(w) : w)), name, n));
    // xcorr takes the conjugate of its second value.
    const turn = name === 'xcorr' && at === 1 ? [0, -1] : [0, 1];
    const sum = (x, y) => {
      const [r, c] = mm.shape(x);
      const [xr, xi, yr, yi] = [mm.values(mm.realOf(x)), mm.imagOf(x), mm.values(mm.realOf(y)), mm.imagOf(y)];
      return mm.narrow(mm.cplx(r, c, Float64Array.from(xr, (t, k) => (yi[k] ? t - turn[1] * yi[k] : t)), Float64Array.from(xi, (t, k) => t + turn[1] * yr[k])));
    };
    // The lags of xcorr are the same for both parts.
    return re.map((x, k) => (name === 'xcorr' && k ? x : sum(x, im[k])));
  };

  const ONOFF_TEXT = new Set(['char', 'string', 'strcmp', 'strcmpi', 'strncmp', 'strncmpi']);
  const onOffText = (v) => (M().isOnOff(v) ? M().text(v.data[0] ? 'on' : 'off') : v);
  const valuesOf = (node, ws, n, draws = false) => {
    const name = node.name;
    const table = own(SPECIAL, name) ? SPECIAL : own(DATA, name) ? DATA : own(TEXT, name) ? TEXT : own(LOGIC, name) ? LOGIC
      : own(NUMERIC, name) ? NUMERIC : own(COMPLEX, name) ? COMPLEX : own(ARRAY, name) ? ARRAY : own(BITS, name) ? BITS
        : own(CELLS, name) ? CELLS : own(STRINGS, name) ? STRINGS : own(FUZZY, name) ? FUZZY : own(NUMBERS, name) ? NUMBERS
          : own(SOLVE, name) ? SOLVE : own(INTERP, name) ? INTERP : own(SETS, name) ? SETS : own(LANGUAGE, name) ? LANGUAGE : own(STATS, name) ? STATS
            : own(SIGNAL, name) ? SIGNAL : own(CONTROL, name) ? CONTROL : own(OPTIM, name) ? OPTIM : own(SCHUR, name) ? SCHUR : own(PATTERN, name) ? PATTERN : own(TYPES, name) ? TYPES
              : own(HELPERS, name) ? HELPERS : null;
    const [fewest, most] = table ? table[name] : A.functions.arity(name);
    // zeros, sum and the like take the name of a class too.
    const extra = own(A.types.EXTRA, name) ? A.types.EXTRA[name] : 0;
    const check = (count, end = most + extra) => {
      if (count < fewest || count > end) {
        throw fail('arity', node, name, most === Infinity ? `${fewest}+` : fewest === most ? `${fewest}` : `${fewest}_${most}`);
      }
    };
    // A whole number typed in int64( ) or uint64( ) keeps every digit, as in MATLAB: int64(9007199254740993).
    const exact = (name === 'int64' || name === 'uint64') && node.args.length === 1 && n < 2 ? A.types.typedWhole(name, node.args[0]) : null;
    if (exact) return { outs: [exact] };
    // c{:} may give any number of values, so with a list the count is known only after them.
    const lists = node.args.some((arg) => arg.type === 'get');
    const long = own(SIZED, name) && node.args.length > SIZED[name];
    if (!lists && !long) check(node.args.length);
    let given = listAll(node.args, ws);
    if (long) given = shorter(node, given);
    if (lists || long) check(given.length);
    // Visible and the like are 'on' or 'off' for the functions of text.
    if (given.some(M().isOnOff) && (ONOFF_TEXT.has(name) || (name.startsWith('isequal') && given.some((v) => M().isChar(v) || M().isStr(v))))) given = given.map(onOffText);
    if (name === 'double' && M().isGraphics(given[0])) return { outs: [numbersOf(ws, given[0])] };
    const quick = simple(node, given, ws, n);
    if (quick) return { outs: quick };
    // quad('sin', a, b) and quad('x.^2', a, b), as MATLAB: the name of a function, or an expression in x, or in the
    // one name that it has.
    if (QUADS.has(name) && (M().isChar(given[0]) || (M().isStr(given[0]) && M().numel(given[0]) === 1))) {
      const text = wordOf(node, name, given[0]).trim();
      const names = (text.match(/(?<![\w.])[A-Za-z]\w*(?!\w|\s*\()/g) || []).filter((w) => !known(w) && !UNITS.has(w) && !own(A.functions.constants, w));
      const isName = /^[A-Za-z]\w*$/.test(text);
      given = [again_(node, ws, [M().text(isName ? text : `@(${names.includes('x') || !names.length ? 'x' : names[0]}) ${text}`)], 'str2func')[0], ...given.slice(1)];
    }
    // interp1(v, xq) and interp1(v, xq, method, ...), as MATLAB: the points are 1, 2 and so on, one for each value of v.
    if (name === 'interp1' && given.length < 5 && (given.length === 2 || M().isChar(given[2]) || M().isStr(given[2]))) {
      // MATLAB takes no logical values without their points.
      if (M().isLogical(given[0])) throw fail('nological', node, name);
      const count = M().isVector(given[0]) ? M().numel(given[0]) : M().shape(given[0])[0];
      given = [M().tidy(new (M().Mat)(1, count, Float64Array.from({ length: count }, (_, k) => k + 1))), ...given];
    }
    // What MATLAB refuses for its class: a logical value, or text, where the function wants numbers.
    if (refusedAt(NO_LOGICAL, name, given, M().isLogical)) throw fail('nological', node, name);
    if (refusedAt(NO_TEXT, name, given, M().isChar)) throw fail('text', node, name);
    const stop = refusedFor(name, given);
    if (stop) throw fail(stop, node, name, stop === 'count' ? countOf(given[0]) : undefined);
    // An option of optimset takes no logical value here: MATLAB keeps it logical, and solve.js gets it as a number.
    if (name === 'optimset') {
      const at = given.findIndex((v, i) => i > 0 && M().isLogical(v));
      if (at > 0) throw fail('optvalue', node, M().isChar(given[at - 1]) ? M().string(given[at - 1]) : name);
    }
    if (A.types.asks(name, given)) {
      const most2 = outputsOf(name, given.length);
      if (n > most2) throw fail('outputs', node, name, most2);
      const got = A.types.run(name, given, n, {
        draws,
        bad: badOf(node),
        arity: () => { throw fail('arity', node, name, fewest === most ? `${fewest}` : `${fewest}_${most}`); },
        call: (f, vals, count) => results({ type: 'call', name: f, args: vals.map((value) => ({ type: 'value', value, pos: node.pos })), pos: node.pos }, A.workspace.create(), count),
        // The same call in the workspace of the caller, for functions that call a function of the user.
        here: (f, vals, count) => results({ type: 'call', name: f, args: vals.map((value) => ({ type: 'value', value, pos: node.pos })), pos: node.pos, plain: node.plain, omit: node.omit }, ws, count),
      });
      if (got.outs) return got;
      given = got.args;
    } else if (extra) check(given.length, most);
    if (NO_ABSENT.has(name) && given.some(M().isAbsent) && !(name === 'ismember' && given.every(M().isAbsent))) throw fail('needtext', node, name);
    // cell.js, strings.js, fuzzy.js, numbers.js, solve.js, sets.js, language.js, stats.js, signal.js, control.js, optim.js,
    // schur.js, pattern.js and helpers.js take any kind of value, and check their own.
    if ((own(CELLS, name) && name !== 'cell') || own(STRINGS, name) || own(FUZZY, name) || own(NUMBERS, name) || own(SOLVE, name) || own(SETS, name)
      || own(LANGUAGE, name) || own(STATS, name) || own(SIGNAL, name) || own(CONTROL, name) || own(OPTIM, name) || own(SCHUR, name) || own(PATTERN, name) || own(HELPERS, name)) return { args: given };
    const codes = (v, i) => (M().isChar(v) && TEXT_CODES.has(name) && (i === 0 || (i === 1 && TEXT_PAIR.has(name))) ? M().toDouble(v) : v);
    // sort, max, min, cummax and cummin keep their first value logical, to give logical values back; max and min of
    // two values keep the second too.
    const args = given.map((v, i) => (KEEP_LOGICAL.has(name) || (i === 0 && LOGICAL_FIRST.has(name)) || (i === 1 && (name === 'max' || name === 'min')) ? v : plain(v))).map(codes);
    // The n of num2str(x, n) is a number: MATLAB refuses a logical value there.
    if (name === 'num2str' && given.length > 1 && M().isLogical(given[1])) throw fail('integer', node, name);
    if (args.some(M().isFn)) throw fail('fnop', node, name);
    refuse(node, name, ...args.filter((v, i) => !M().isFn(v) && !(i === 0 ? BOX_FIRST : BOX_ANY).has(name)
      && !(i === 0 && M().isCell(v) && CELL_TEXT.has(name))));
    if (!COMPLEX_OK.has(name) && args.some(M().isComplex)) {
      throw fail(REAL_ONLY.has(name) ? 'realonly' : own(LOGIC, name) ? 'complexlogic' : 'complex', node, name);
    }
    args.forEach((v, i) => {
      if (M().isStr(v) && !TEXT_ANY.has(name) && !(i === 0 && STR_FIRST.has(name)) && !wordAt(name, i)) throw fail('strop', node, name);
    });
    const ok = (v, i) => !M().isChar(v) || TEXT_ANY.has(name) || (i === 0 && TEXT_FIRST.has(name)) || (name === 'num2str' && i === 1)
      || wordAt(name, i);
    if (!args.every(ok)) throw fail('text', node, name);
    return { args };
  };

  // real, imag, conj, angle, complex and isreal. real(x) and conj(x) of a real x give x; imag(x) gives zeros; angle
  // is numpy.angle, atan2(imag, real), and 0 for a zero of any sign, as MATLAB. complex(a, b) is a + bi with broadcasting, and stays complex even when b is 0,
  // as MATLAB; a and b must be real.
  const complexCall = (node, args) => {
    const mm = M();
    const C = A.complex;
    const [a, b] = args;
    switch (node.name) {
      case 'real': return mm.realOf(a);
      case 'imag': return mm.cmap1((re, im) => im, a);
      case 'conj': return mm.isComplex(a) ? mm.cplx(a.rows, a.cols, a.data, a.imag.map((x) => -x)) : a;
      case 'angle': return mm.cmap1(C.angle, a);
      case 'isreal': return mm.toLogical(mm.isComplex(a) ? 0 : 1);
      default: {
        const im = args.length > 1 ? b : 0;
        const re = mm.map2((x) => x, a, im);
        if (re === null) throw fail('size', node, dims(a), dims(im));
        if (re === 'big') throw fail('big', node, '', mm.MAX);
        const [r, c] = mm.shape(re);
        return mm.cplx(r, c, Float64Array.from(mm.values(re)), Float64Array.from(mm.values(mm.map2((x, y) => y, a, im))));
      }
    }
  };

  // double, str2double, char, num2str, sprintf and the text of fprintf. A format must be one row of text.
  const textCall = (node, args) => {
    const mm = M();
    const T = A.text;
    const name = node.name;
    const [a] = args;
    // What a function writes is 1×n text, and 1×0 when empty, as MATLAB's sprintf('').
    const row = (s) => (s ? mm.text(s) : new mm.Mat(1, 0, undefined, true));
    // double of a string array and str2double read the number each text holds, NaN when there is none, as MATLAB.
    if (name === 'double' || name === 'str2double') {
      // A text with both parts, such as '1+0i', makes the result of a char array or a cell array complex, as MATLAB.
      const read = (texts, rows, cols, keep) => {
        const pairs = texts.map((t) => (t === null ? [NaN, 0] : name === 'double' ? T.textNumber(t) : T.str2double(t)));
        const out = mm.cplx(rows, cols, Float64Array.from(pairs, (p) => p[0]), Float64Array.from(pairs, (p) => p[1]));
        return keep && pairs.some((p) => p[2]) ? out : mm.narrow(out);
      };
      if (mm.isCell(a)) {
        const s = textsOf(node, name, a);
        return read(s.list, s.rows, s.cols, true);
      }
      if (mm.isStr(a)) return read(a.list, a.rows, a.cols, false);
      if (name === 'double') return mm.toDouble(a);
      // str2double of a value that is not text is NaN, as MATLAB: str2double(5) is NaN.
      if (!mm.isChar(a)) return NaN;
      return read([downText(a)], 1, 1, true);
    }
    if (mm.isCell(a)) return name === 'string' ? textsOf(node, name, a) : textCall(node, [textsOf(node, name, a)]);
    // string(missing) is a string with no text. missing alone has a class of its own.
    if (name === 'string') return toStr(a, node);
    if (name === 'strlength') {
      if (mm.isStr(a) && !mm.isAbsent(a)) return mm.tidy(new mm.Mat(a.rows, a.cols, Float64Array.from(a.list, (s) => (s === null ? NaN : s.length))));
      if (!mm.isChar(a)) throw fail('needtext', node, name);
      if (a.rows > 1) throw fail('textrow', node, name);
      return a.cols * a.rows;
    }
    if (name === 'char') {
      if (mm.isChar(a)) return a;
      // Each string a row, counting down the columns, with spaces after the short ones, as MATLAB.
      if (mm.isStr(a)) {
        const list = Array.from({ length: a.list.length }, (_, p) => a.list[(p % a.rows) * a.cols + Math.floor(p / a.rows)]);
        if (list.includes(null)) throw fail('missing', node, name);
        const cols = list.reduce((most, s) => Math.max(most, s.length), 0);
        // char("") is 0 × 0, as MATLAB.
        if (list.length === 1 && !cols) return new mm.Mat(0, 0, undefined, true);
        const flat = list.map((s) => s.padEnd(cols, ' ')).join('');
        return new mm.Mat(list.length, cols, mm.codes(flat), true);
      }
      return mm.toChar(a);
    }
    const format = (fmt, list, passes) => {
      const one = mm.isStr(fmt) && fmt.list.length === 1 && fmt.list[0] !== null;
      if (!one && (!mm.isChar(fmt) || (mm.numel(fmt) && fmt.rows !== 1))) throw fail('fmtarg', node, name);
      try {
        return T.sprintf(one ? fmt.list[0] : mm.string(fmt), list, passes);
      } catch (e) {
        if (['format', 'strnum', 'formatid', 'formatstar'].includes(e.code)) throw fail(e.code, node, e.text);
        if (e.code === 'missing') throw fail('missing', node, name);
        throw e;
      }
    };
    // A string format gives a string, as MATLAB.
    if (name === 'sprintf' || name === 'fprintf') return mm.isStr(a) ? mm.str(format(a, args.slice(1))) : row(format(a, args.slice(1)));
    // num2str(x), num2str(x, n) with n digits, num2str(x, format). A complex number gives a+bi; a format would need
    // MATLAB's own rules for the two parts, so it is an error.
    if (mm.isChar(a)) return a;
    // n of num2str(x, n): a number up to 100. As MATLAB, [] is 0 and a number below 0 is the 6 digits of %g. A logical
    // value is not a number of digits there.
    const digits = (n) => {
      if (mm.isMat(n) && !n.logical && !n.char && !mm.numel(n) && mm.numel(a) === 1) return 0;
      if (mm.isMat(n) || mm.isLogical(n) || !(Math.round(n) <= 100)) throw fail('integer', node, name);
      return n < 0 ? 6 : Math.round(n);
    };
    if (args.length > 1 && (Number.isNaN(args[1]) || args[1] === Infinity)) return new mm.Mat(0, 0, undefined, true);
    if (mm.isComplex(a) && mm.numel(a) === 1) {
      if (args.length === 1) return row(T.cnum2str(a.data[0], a.imag[0]));
      const n = args[1];
      if (mm.isChar(n) || mm.isStr(n)) throw fail('complex', node, name);
      return row(T.cnum2str(a.data[0], a.imag[0], digits(n)));
    }
    if (mm.isComplex(a)) throw fail('scalar', node, name);
    const [rows, cols] = mm.shape(a);
    if (!(rows * cols)) return new mm.Mat(0, 0, undefined, true);
    const d = mm.isMat(a) ? a.data : [a];
    const at = (i, j) => d[i * cols + j];
    let lines;
    if (args.length === 1) {
      if (rows * cols === 1) return row(T.num2str(d[0]));
      lines = T.num2strRows(rows, cols, at);
    } else if (mm.isChar(args[1])) {
      // A format with no % writes no value: MATLAB refuses it.
      const text = mm.string(args[1]);
      if (mm.numel(args[1]) && args[1].rows !== 1) throw fail('fmtarg', node, name);
      if (!text.includes('%')) throw fail('fmtvalue', node, name);
      try {
        lines = T.num2strFormat(rows, cols, at, (vals, passes) => format(args[1], [mm.tidy(new mm.Mat(1, vals.length, Float64Array.from(vals)))], passes), text);
      } catch (e) {
        if (e.code === 'fmtleft') throw fail('fmtleft', node, name);
        throw e;
      }
    } else {
      lines = T.num2strRows(rows, cols, at, digits(args[1]));
    }
    if (!lines.length || !lines[0].length) return new mm.Mat(0, 0, undefined, true);
    return new mm.Mat(lines.length, lines[0].length, mm.codes(lines.join('')), true);
  };

  // A logical array has its 0 and 1 as numbers here. Other values stay as they are.
  const plain = (v) => (M().isLogical(v) ? M().toDouble(v) : v);
  // v as a logical array; NaN gives the error nanlogic, as MATLAB.
  const truth = (node, v) => {
    if (M().isComplex(v)) throw fail('complexlogic', node);
    const L = M().toLogical(v);
    if (L === 'nan') throw fail('nanlogic', node);
    return L;
  };
  // One value as true or false, for && || if and while: it must be a single value, as MATLAB.
  const scalarTruth = (node, v) => {
    const mm = M();
    if (mm.isStr(v)) throw fail('strop', node, node.type);
    refuse(node, node.type, v);
    if (mm.numel(v) !== 1) throw fail('scalarlogic', node, node.type);
    return truth(node, mm.toDouble(v)).data[0] === 1;
  };
  // a == b and the other comparisons. Strings take == and ~= only, string by string; <missing> equals nothing.
  const compare = (node, a, b) => {
    const mm = M();
    let out;
    if (mm.isStr(a) || mm.isStr(b)) {
      // A string compares with text only, as MATLAB: "1" == 1 is an error there, and so is a char matrix.
      const other = mm.isStr(a) ? b : a;
      // missing == 1 is false, as MATLAB.
      if ((mm.isAbsent(a) || mm.isAbsent(b)) && !mm.isBox(other) && !mm.isFn(other) && !mm.isChar(other) && (node.type === '==' || node.type === '~=')) {
        return mm.toLogical(mm.filled(...mm.shape(other), node.type === '~=' ? 1 : 0));
      }
      if ((mm.isAbsent(a) || mm.isAbsent(b)) && mm.isChar(other)) throw fail('strcompare', node, node.type);
      if (!mm.isStr(other) && !(mm.isChar(other) && mm.shape(other)[0] <= 1)) throw fail('strcompare', node, node.type);
      const sa = toStr(a, node);
      const sb = toStr(b, node);
      // < <= > >= go by the codes of the characters, one by one, and a shorter text comes first, as MATLAB R2026b:
      // "B" < "a", "ab" < "abc". <missing> is not below, above or equal to anything, so only ~= is true with it.
      const ORDER = { '==': (x, y) => x === y, '~=': (x, y) => x !== y, '<': (x, y) => x < y, '<=': (x, y) => x <= y, '>': (x, y) => x > y, '>=': (x, y) => x >= y };
      const same = (i, j) => {
        const x = sa.list[i - 1];
        const y = sb.list[j - 1];
        if (x === null || y === null) return node.type === '~=' ? 1 : 0;
        return ORDER[node.type](x, y) ? 1 : 0;
      };
      out = mm.map2(same, mm.places(sa), mm.places(sb));
    } else if (mm.isTyped(a) || mm.isTyped(b)) {
      return A.types.compare(node.type, a, b, badOf({ ...node, name: node.type }));
    } else if (mm.isComplex(a) || mm.isComplex(b)) {
      // == and ~= compare both parts, as numpy.equal; the order compares the real parts, as MATLAB.
      const f = COMPARE[node.type];
      const both = node.type === '==' || node.type === '~=';
      out = mm.cmap2((x, y, u, w) => (both ? (node.type === '==' ? (x === u && y === w ? 1 : 0) : (x !== u || y !== w ? 1 : 0)) : f(x, u)),
        mm.toDouble(a), mm.toDouble(b));
    } else {
      out = mm.map2(COMPARE[node.type], mm.toDouble(a), mm.toDouble(b));
    }
    if (out === null) throw fail('size', node, dims(a), dims(b));
    if (out === 'big') throw fail('big', node, '', mm.MAX);
    return mm.toLogical(out);
  };
  // a & b, a | b, and xor(a, b): value by value, with NumPy broadcasting. NaN gives nanlogic, as MATLAB.
  const LOGIC_OP = { '&': (x, y) => (x && y ? 1 : 0), '|': (x, y) => (x || y ? 1 : 0), xor: (x, y) => (x !== y ? 1 : 0) };
  const both = (node, op, a, b) => {
    const mm = M();
    if (mm.isStr(a) || mm.isStr(b)) throw fail('strop', node, op);
    const out = mm.map2(LOGIC_OP[op], truth(node, mm.toDouble(a)), truth(node, mm.toDouble(b)));
    if (out === null) throw fail('size', node, dims(a), dims(b));
    if (out === 'big') throw fail('big', node, '', mm.MAX);
    return mm.toLogical(out);
  };
  // logical, not, and, or, xor, isnan, isinf, isfinite, isempty and islogical.
  const logicCall = (node, args) => {
    const mm = M();
    const name = node.name;
    const [a, b] = args;
    // On a complex value, isnan and isinf look at both parts, and isfinite needs both finite, as NumPy.
    const each = (f, any = true) => mm.toLogical(mm.cmap1((x, y) => ((any ? f(x) || f(y) : f(x) && f(y)) ? 1 : 0), mm.toDouble(a)));
    if (name === 'logical') return truth(node, mm.toDouble(a));
    if (name === 'not') return run({ type: 'not', arg: { type: 'value', value: a }, pos: node.pos });
    if (name === 'and' || name === 'or' || name === 'xor') return both(node, { and: '&', or: '|', xor: 'xor' }[name], a, b);
    if (name === 'isnan') return each(Number.isNaN);
    if (name === 'isinf') return each((x) => x === Infinity || x === -Infinity);
    if (name === 'isfinite') return each(Number.isFinite, false);
    if (name === 'isempty') return mm.toLogical(mm.numel(a) === 0 ? 1 : 0);
    return mm.toLogical(mm.isLogical(a) ? 1 : 0);
  };

  // f(x) for a handle f. @name calls that function; @(a, b) body runs the body in a new workspace with the variables
  // the handle kept and the values given, as MATLAB. A handle gives one output.
  const callFn = (fn, node, ws, n) => {
    const args = listAll(node.args, ws);
    const w = child(ws, node);
    if (fn.name !== null) {
      args.forEach((v, i) => w.set(`#${i}`, v));
      const call = { type: 'call', name: fn.name, args: args.map((_, i) => ({ type: 'name', name: `#${i}`, pos: node.pos })), pos: node.pos };
      return results(call, w, n);
    }
    if (args.length > fn.params.length && !variadic(fn.params, 'varargin')) throw fail('fnargs', node, node.name, fn.params.length);
    fn.captured.forEach((v, name) => w.set(name, v));
    enter(w, fn.params, args, node);
    try {
      // Several outputs come from the call that the body is, or from its list, as MATLAB: with f = @(x) max(x),
      // [m, i] = f(x) gives both outputs of max. Any other body gives one value.
      if (n > 1) {
        if (fn.body.type === 'call') return results(fn.body, w, n);
        if (fn.body.type !== 'get') throw fail('outputs', node, node.name, 1);
        const list = reach(fn.body, w, n);
        if (list.length < n) throw fail('listfew', node, fn.body.name, list.length);
        return list.slice(0, n);
      }
      return [run(fn.body, w)];
    } catch (e) {
      // The body was written on another line: the column points to the call, f(x), in this one.
      if (e instanceof A.AlistiError && e.line === undefined) e.pos = node.pos || 0;
      throw e;
    }
  };
  // A handle called for no output, as it is alone on its line: what its body does as a statement, as execute gives
  // it, or { value } when the body has a value. So a body that gives none works, as MATLAB: f = @(x) disp(x); f(3).
  const doFn = (fn, node, ws, args) => {
    const w = child(ws, node);
    let body = fn.body;
    if (fn.name !== null) {
      args.forEach((v, i) => w.set(`#${i}`, v));
      body = { type: 'call', name: fn.name, args: args.map((_, i) => ({ type: 'name', name: `#${i}`, pos: node.pos })), pos: node.pos };
    } else {
      if (args.length > fn.params.length && !variadic(fn.params, 'varargin')) throw fail('fnargs', node, node.name, fn.params.length);
      fn.captured.forEach((v, name) => w.set(name, v));
      enter(w, fn.params, args, node);
    }
    try {
      const r = execute(body, w);
      if (r.outputs) return { value: r.outputs[r.outputs.length - 1].value };
      return 'value' in r ? { value: r.value } : r;
    } catch (e) {
      if (e instanceof A.AlistiError && e.line === undefined) e.pos = node.pos || 0;
      throw e;
    }
  };
  // cellfun, arrayfun, structfun and feval alone on a line call their function for no output too. With one that gives
  // no value, what each call does goes out by the emit of the scope: arrayfun(@(k) fprintf('%d\n', k), 1:3). With no place
  // to call it at, nothing is given, as MATLAB.
  const CALLERS = new Set(['cellfun', 'arrayfun', 'structfun', 'feval']);
  const doCaller = (node, ws) => {
    const args = values(node, ws);
    if (node.name === 'feval') return A.language.run('feval', args, 0, { ...languageCall(node, ws), call: (fn, vals) => [doFn(fn, node, ws, vals)] })[0];
    const outs = A.cell.run(node.name, args, 0, { ...cellCtx(node, ws), call: (fn, vals) => {
      const r = doFn(fn, node, ws, vals);
      if ('value' in r) return [r.value];
      // Each goes out now, in the order of the calls.
      scopeOf(ws).emit({ ...r, quiet: Boolean(node.quiet) });
      return [];
    } });
    return outs.length ? { value: outs[0] } : { none: true };
  };
  // eval, which runs a text in the workspace of the call. The texts of a call: the first one, and the second one, which is
  // read only when an error stops the first, as MATLAB.
  const isEval = (node, ws) => node.type === 'call' && node.name === 'eval' && !ws.has('eval') && !userFn(ws, 'eval');
  const evalText = (node, args) => (k) => {
    if (k >= args.length) return undefined;
    const text = A.language.line(args[k]);
    if (text === null) throw fail('evaltext', node);
    return text;
  };
  const evalTexts = (node, ws) => evalText(node, values(node, ws));
  // The program of a text. An error in it is marked at the call.
  const evalParse = (node, text, isCommand) => {
    let program;
    try {
      program = A.program.parse(text, isCommand);
    } catch (e) {
      if (e instanceof A.AlistiError) throw fail(e.code, node, e.text, e.count);
      throw e;
    }
    if (program.functions.size) throw fail('evalfn', node);
    return program;
  };
  // r = eval('max(x)') and [m, i] = eval('max(x)'): the text is one expression.
  const evalValues = (node, args, ws, n) => {
    const text = evalText(node, args);
    const go = (k) => {
      const { body } = evalParse(node, text(k));
      const tree = body.length === 1 && body[0].type === 'stmt' ? body[0].tree : null;
      if (!tree || ['set', 'setindex', 'setget', 'multi'].includes(tree.type)) throw fail('evalvalue', node);
      try {
        const call = tree.type === 'name' && n > 1 && !ws.has(tree.name) ? { ...tree, type: 'call', args: [] } : tree;
        if (call.type === 'call' && n > 1) return results(call, ws, n);
        if (call.type === 'get') {
          const list = reach(call, ws, n);
          if (list.length < n) throw fail('listfew', node, call.name, list.length);
          return list.slice(0, Math.max(n, 1));
        }
        if (n > 1) throw fail('outputs', node, 'eval', 1);
        return [run(call, ws)];
      } catch (e) {
        if (e instanceof A.AlistiError && e.line === undefined) e.pos = node.pos || 0;
        throw e;
      }
    };
    try {
      return go(0);
    } catch (e) {
      if (!(e instanceof A.AlistiError) || args.length < 2) throw e;
      return go(1);
    }
  };
  // The right side of x = value. Of the values of c{:}, or of a field of a struct array, x gets the first one, as MATLAB.
  const firstOf = (node, ws) => {
    if (node.type !== 'get') return run(node, ws);
    const list = reach(node, ws, 1);
    if (!list.length) throw fail('list', node, node.name, 0);
    return list[0];
  };
  // The names a tree reads, for the variables a handle keeps.
  const namesIn = (node, out = new Set()) => {
    if (!node || typeof node !== 'object') return out;
    if (['name', 'call', 'get', 'setindex', 'setget'].includes(node.type)) out.add(node.name);
    for (const v of Object.values(node)) {
      // A row of a matrix is a list of nodes, and a step of c{k}.a has its nodes in args or expr.
      if (Array.isArray(v)) v.forEach((x) => (Array.isArray(x) ? x.forEach((y) => namesIn(y, out)) : namesIn(x, out)));
      else if (v && typeof v === 'object' && v.type) namesIn(v, out);
    }
    return out;
  };
  // if and while, as MATLAB: true when every value is not 0 and there is at least one. NaN gives nanlogic.
  const condition = (tree, ws) => {
    const mm = M();
    const v = plainTyped(run(tree, ws));
    if (mm.isBox(v) || mm.isFn(v)) throw fail('condition', tree);
    if (mm.isComplex(v)) throw fail('complexlogic', tree);
    const d = mm.values(mm.toDouble(v));
    if (d.some(Number.isNaN)) throw fail('nanlogic', tree);
    return d.length > 0 && d.every((x) => x !== 0);
  };
  // The value of switch: one number, or text of any size.
  const chosen = (tree, ws) => {
    const mm = M();
    const v = run(tree, ws);
    if (mm.isFn(v) || mm.isCell(v) || mm.isStruct(v) || (!mm.isStr(v) && !mm.isChar(v) && mm.numel(v) !== 1)) throw fail('switchvalue', tree);
    return v;
  };
  // Is the value of a case the one of switch, or any value of a cell array, from its first? As MATLAB, two values are the same
  // when isequal says so: 'a' is 97, NaN is nothing, and an array is no single number. A string goes with text only, and
  // missing with anything but char.
  const matches = (a, tree, ws) => {
    const mm = M();
    const v = run(tree, ws);
    const same = (b) => {
      if (mm.isFn(b) || mm.isStruct(b)) throw fail('casevalue', tree);
      if (mm.isCell(b)) return false;
      if (mm.isStr(a) || mm.isStr(b)) {
        const gone = [a, b].find(mm.isAbsent);
        if (gone ? mm.isChar(a) || mm.isChar(b) : ![a, b].every((x) => mm.isStr(x) || mm.isChar(x))) throw fail('casemix', tree);
        if (gone) return false;
      }
      return A.strings.isequal(a, b, badOf({ ...tree, name: 'case' }));
    };
    if (!mm.isCell(v)) return same(v);
    // In the order of its places, down the columns.
    for (let j = 0; j < v.cols; j++) for (let i = 0; i < v.rows; i++) if (same(v.list[i * v.cols + j])) return true;
    return false;
  };
  // The values of a for loop: { n, at(i) }, one for each column, as MATLAB. a:s:b gives its values one at a time,
  // so a long loop does not hold them all. Each is a + k * s, as in MATLAB, whose loop does not build the row: in
  // for k = 0:0.1:0.3 the last k is 0.30000000000000004, and the row 0:0.1:0.3 ends at 0.3. The same inside
  // parentheses or brackets. A range kept in a variable gives the values of the row.
  const loop = (whole, ws) => {
    const mm = M();
    let tree = whole;
    while (tree.type === 'matrix' && tree.rows.length === 1 && tree.rows[0].length === 1) tree = tree.rows[0][0];
    if (tree.type === 'range') {
      const parts = [tree.start, tree.step, tree.stop].filter(Boolean).map((n) => plain(run(n, ws)));
      if (parts.every((v) => typeof v === 'number')) {
        const [a, s, b] = parts.length === 3 ? parts : [parts[0], 1, parts[1]];
        const seq = mm.steps(a, s, b, true);
        if (seq === 'range') throw fail('range', tree, ':');
        if (seq === 'big') throw fail('big', tree, '', mm.MAX);
        return seq;
      }
    }
    tree = whole;
    const v = run(tree, ws);
    if (mm.isFn(v)) throw fail('fnop', tree, 'for');
    if (!mm.isMat(v) && !mm.isBox(v)) return { n: 1, at: () => v };
    return { n: v.cols, at: (j) => index({ args: [{ type: 'all' }, { type: 'value', value: j + 1 }], name: '' }, ws, v) };
  };

  // A handle as a function of values, for the functions that call one. Its result must be numbers, real ones when real
  // is true.
  const caller = (node, ws) => (fn, real) => (...vals) => {
    const out = callFn(fn, { name: node.name, pos: node.pos, args: vals.map((value) => ({ type: 'value', value, pos: node.pos })) }, ws, 1)[0];
    refuse(node, node.name, out);
    if (real && M().isComplex(out)) throw fail('realonly', node, node.name);
    return out;
  };
  // A call of numeric.js. Its errors point to the call.
  const numericCall = (node, ws, args, n) => {
    const mm = M();
    const N = A.numeric;
    const bad = (code, text = node.name, count = 0) => { throw fail(code, node, text, count); };
    const word = (v) => (mm.isStr(v) ? v.list[0] : mm.isChar(v) ? mm.string(v) : v);
    const [a, b, c, d] = args;
    switch (node.name) {
      case 'polyval':
        refuse(node, node.name, b, ...(args.length > 3 ? [d] : []));
        if (args.length > 3 && !mm.numel(d)) bad('polymu');
        return N.polyval(a, b, c, d, n, bad);
      case 'polyfit': return N.polyfit(a, b, c, n, bad, (name, vals, count = 1) => again_(node, ws, vals, name, count));
      case 'interp1': return [A.interp.interp1(a, b, c, args.length > 3 ? word(d) : 'linear', args.length > 4 ? word(args[4]) : undefined, bad)];
      case 'conv': return [N.conv(a, b, bad, args.length > 2 ? word(c) : 'full')];
      case 'conv2': return [N.conv2(a, b, args.length > 2 ? word(c) : 'full', bad)];
      case 'filter': return N.filter(a, b, c, d, args[4], bad).slice(0, n);
      case 'fft': case 'ifft': return [A.fourier.fourier(node.name, args, bad)];
      case 'eig': return A.eigen.eig(a, n, bad);
      case 'roots': return [A.eigen.roots(a, bad)];
      case 'svd': return A.eigen.svd(a, n, args.length > 1 ? word(b) : undefined, bad);
      case 'rank': return [A.linalg.rank(a, b, bad)];
      case 'pinv': return [A.linalg.pinv(a, b, bad)];
      case 'expm': return [A.linalg.expm(a, bad)];
      case 'lu': case 'qr': case 'chol': return A.linalg[node.name](a, n, args.length > 1 ? word(b) : undefined, bad);
      case 'cond': return [A.linalg.cond(a, args.length > 1 ? word(b) : undefined, bad)];
      case 'null': case 'orth': return [A.linalg[node.name](a, b, bad)];
      case 'det': return [N.det(a, bad)];
      case 'inv': return [N.inv(a, bad)];
      default: return [N.norm(a, args.length > 1 ? word(b) : undefined, bad)];
    }
  };

  // A cell array as strings, for [ ] with a string in it, as MATLAB: each cell must hold one text, one number, one
  // logical value or one string. A text of several rows, a matrix, [] or a cell inside stops here.
  const cellStr = (node, c) => {
    const mm = M();
    return new mm.Str(c.rows, c.cols, c.list.map((x) => {
      const s = typeof x === 'number' || mm.isMat(x) || mm.isTyped(x) || mm.isStr(x) ? toStr(x, node) : null;
      if (s === null || s.list.length !== 1 || (mm.isChar(x) && x.rows > 1)) throw fail('cellstring', node);
      return s.list[0];
    }));
  };
  // [a b; c d] of values: side by side, then one under the other, as numpy.block. With a string, all are strings,
  // a cell array too. With a cell array and no string, every other value goes in a cell of its own, and an empty one
  // becomes an empty cell array of its size, as MATLAB: [{1} 5] is {1, 5}, [{1} ''] is {1} and [zeros(0, 3) {}] is 0×3.
  // Structs join into a struct array when they have the same fields, in the order of the first.
  const joined = (node, parts) => {
    const mm = M();
    const all = parts.flat();
    if (all.some(mm.isGraphics)) {
      if (all.some((v) => mm.isCell(v) || mm.isFn(v))) throw fail('handleop', node, '[]');
      return joinBox(node, parts.map((items) => items.filter((v) => !isNone(v)).map((v) => (mm.isGraphics(v) ? v : objectsOf(node, node.ws, v)))));
    }
    if (all.some(mm.isOnOff) && all.some((v) => mm.isChar(v) || mm.isStr(v))) return joined(node, parts.map((items) => items.map(onOffText)));
    if (all.some(mm.isCell) && all.some(mm.isAbsent)) throw fail('missing', node, '[]');
    if (all.some(mm.isCell) && all.some(mm.isStr)) return joined(node, parts.map((items) => items.map((v) => (mm.isCell(v) ? cellStr(node, v) : v))));
    const hollow = (v) => (mm.isMat(v) || mm.isTyped(v)) && mm.numel(v) === 0;
    if (all.some(mm.isCell)) return joinBox(node, parts.map((items) => items.map((v) => (mm.isCell(v) ? v : hollow(v) ? new mm.Cell(v.rows, v.cols, []) : new mm.Cell(1, 1, [v])))));
    if (all.some(mm.isStruct)) {
      const structs = all.filter((v) => !isNone(v));
      if (structs.length > 1 && structs.some(mm.isSystem)) throw fail('systemjoin', node);
      if (!structs.every(mm.isStruct)) throw fail('structop', node, '[]');
      const same = (v) => {
        const w = mm.withFields(v, structs[0].fields, true);
        if (!w) throw fail('fields', node, '[]');
        return w;
      };
      return joinBox(node, parts.map((items) => items.filter((v) => !isNone(v)).map(same)));
    }
    // missing is <missing> beside strings and NaN beside numbers. It goes with no letters, logical values or integers.
    if (all.some(mm.isAbsent) && !all.some((v) => mm.isStr(v) && !mm.isAbsent(v))) {
      const rest = all.filter((v) => !mm.isAbsent(v) && mm.numel(v));
      if (!rest.length) return mm.absent(joinStr(node, parts.map((items) => items.filter(mm.isAbsent))));
      if (rest.some((v) => mm.isChar(v) || mm.isLogical(v) || (mm.isTyped(v) && v.kind !== 'single'))) throw fail('missing', node, '[]');
      return joined(node, parts.map((items) => items.map((v) => (mm.isAbsent(v) ? mm.filled(...mm.shape(v), NaN) : v))));
    }
    if (parts.some((items) => items.some(mm.isStr))) return joinStr(node, parts);
    // Text and logical values do not go in one [ ], as MATLAB: [true 'a'] is an error there, also with an empty piece.
    if (all.some(mm.isChar) && all.some(mm.isLogical)) throw fail('logicaltext', node);
    // Single and integer values: the first integer class, or single (types.js). With letters, text.
    if (all.some(mm.isTyped)) {
      if (all.some(mm.isChar)) return joined(node, parts.map((items) => items.map(plainTyped)));
      const kind = A.types.joinKind(all);
      const bad = badOf({ ...node, name: '[]' });
      return joinBox(node, parts.map((items) => items.map((v) => A.types.convert(A.types.numbers(v, bad), kind))));
    }
    const v = mm.concat(parts);
    if (v === 'concat') throw fail('concat', node);
    if (v === 'complex') throw fail('complextext', node);
    if (v === 'big') throw fail('big', node, '', mm.MAX);
    return v;
  };

  // v rows × cols, the value at (i, j) taken from place from(i, j) of v, counted row by row. It keeps text, logical,
  // complex, strings, cells and structs.
  const moved = (v, rows, cols, from) => {
    const mm = M();
    const n = rows * cols;
    if (mm.isBox(v)) return mm.boxed(v, rows, cols, Array.from({ length: n }, (_, k) => v.list[from(Math.floor(k / cols), k % cols)]));
    const w = mm.isMat(v) ? v : new mm.Mat(1, 1, Float64Array.of(v));
    const data = new Float64Array(n);
    const imag = w.imag && n ? new Float64Array(n) : null;
    for (let k = 0; k < n; k++) {
      const s = from(Math.floor(k / cols), k % cols);
      data[k] = w.data[s];
      if (imag) imag[k] = w.imag[s];
    }
    return mm.tidy(new mm.Mat(rows, cols, data, w.char, w.logical, imag));
  };

  // A rows×cols matrix of the values of v at the places from(i, j) gives, and +0 where it gives -1. The kind of v
  // stays: text, logical or complex (narrowed when its imaginary parts left are all 0).
  const placed = (v, rows, cols, from) => {
    const mm = M();
    const n = rows * cols;
    const data = new Float64Array(n);
    const imag = v.imag && n ? new Float64Array(n) : null;
    for (let k = 0; k < n; k++) {
      const s = from(Math.floor(k / cols), k % cols);
      if (s < 0) continue;
      data[k] = v.data[s];
      if (imag) imag[k] = v.imag[s];
    }
    return mm.narrow(mm.tidy(new mm.Mat(rows, cols, data, v.char, v.logical, imag)));
  };

  // The products of vectors and matrices, and the functions that build or move arrays, as MATLAB's. Results are
  // NumPy's: numpy.fliplr, flipud, roll, concatenate, meshgrid, logspace, cross, kron, trace, diag, triu and tril. dot is
  // sum(conj(a) .* b) by Dot2, as the matrix product (decision 1).
  const arrayCall = (node, args) => {
    const mm = M();
    const D = A.data;
    const C = A.complex;
    const name = node.name;
    const [a, b] = args;
    // gray(m), hot(m), jet(m) and cool(m): a color map of m rows, 256 without m.
    if (own(A.figure.maps, name)) {
      // A letter counts as its code, as MATLAB.
      const m = args.length ? (mm.isBox(a) && !mm.isTyped(a) ? NaN : mm.toDouble(a)) : A.figure.MAP_SIZE;
      if (mm.isMat(m) || !whole(m, 0, 100000)) throw fail('integer', node, name);
      return [mm.tidy(new mm.Mat(m, 3, Float64Array.from(A.figure.maps[name](m).flat())))];
    }
    const [r, c] = mm.shape(a);
    const same = () => {
      if (mm.shape(a).join() !== mm.shape(b).join()) throw fail('samesize', node, name);
    };
    switch (name) {
      case 'fliplr': return [moved(a, r, c, (i, j) => i * c + (c - 1 - j))];
      case 'flipud': return [moved(a, r, c, (i, j) => (r - 1 - i) * c + j)];
      case 'circshift': {
        // circshift(A, k) shifts along the first size that is not 1, circshift(A, [p q]) both ways, circshift(A, k,
        // dim) along dim, as MATLAB. Each shift is a whole number, taken modulo the size, as numpy.roll.
        const int = (x) => Number.isInteger(x);
        if (mm.isComplex(b)) throw fail('shift', node, name);
        let shifts;
        if (args.length === 3) {
          if (mm.isMat(b) || !int(b)) throw fail('shift', node, name);
          if (whole(args[2], 3, Infinity)) return [a];
          const dim = dimOf(node, args[2]);
          shifts = dim === 1 ? [b, 0] : [0, b];
        } else if (mm.isMat(b)) {
          // Shifts after the second move nothing.
          if (mm.numel(b) < 2 || !mm.isVector(b) || !Array.from(b.data).every(int)) throw fail('shift', node, name);
          shifts = Array.from(b.data).slice(0, 2);
        } else {
          if (!int(b)) throw fail('shift', node, name);
          shifts = r !== 1 ? [b, 0] : [0, b];
        }
        const [sr, sc] = shifts.map((k, d) => {
          const size = d ? c : r;
          return size ? ((k % size) + size) % size : 0;
        });
        return [moved(a, r, c, (i, j) => ((i - sr + r) % r) * c + ((j - sc + c) % c))];
      }
      case 'cat': {
        // cat(dim, A, B, ...): dim 1 is [A; B] and dim 2 is [A, B]. An array of Alisti has two dimensions.
        if (a !== 1 && a !== 2) throw fail('catdim', node, name);
        const rest = args.slice(1);
        if (!rest.length) return [mm.empty()];
        // Brackets leave out every empty value. cat leaves out only [], and the other size of the rest must agree, as
        // MATLAB R2026b shows: cat(1, zeros(1, 0), [1 2]) is an error there.
        if (rest.every((v) => typeof v === 'number' || mm.isMat(v) || mm.isTyped(v))) {
          const sizes = rest.map((v) => mm.shape(v)).filter(([r, c]) => r !== 0 || c !== 0).map((s) => s[a === 1 ? 1 : 0]);
          if (sizes.some((s) => s !== sizes[0])) throw fail('concat', node);
        }
        return [joined(node, a === 1 ? rest.map((v) => [v]) : [rest])];
      }
      case 'horzcat': return [joined(node, [args])];
      case 'vertcat': return [joined(node, args.map((v) => [v]))];
      case 'meshgrid': {
        // [X, Y] = meshgrid(x, y): X repeats x in each of numel(y) rows, Y repeats y in each of numel(x) columns, as
        // numpy.meshgrid. meshgrid(x) is meshgrid(x, x).
        // A matrix gives its values down the columns, as MATLAB.
        const y = args.length > 1 ? b : a;
        const nx = mm.numel(a);
        const ny = mm.numel(y);
        if (nx * ny > mm.MAX) throw fail('big', node, '', mm.MAX);
        const at = (v) => { const [p, q] = mm.shape(v); return (k) => (k % p) * q + Math.floor(k / p); };
        return [moved(a, ny, nx, (i, j) => at(a)(j)), moved(y, ny, nx, (i) => at(y)(i))];
      }
      case 'logspace': {
        // 10 .^ linspace(a, b, n), as numpy.logspace; n is 50 when not given. logspace(a, pi) ends at pi, as MATLAB.
        if (mm.isMat(a) || mm.isMat(b)) throw fail('scalar', node, name);
        const n = pointCount(node, args.length > 2 ? args[2] : 50);
        if (Number.isNaN(n)) return [NaN];
        const top = b === Math.PI ? Math.log10(Math.PI) : b;
        return [mm.map1((e) => A.arithmetic.pow(10, e), mm.linspace(a, top, n))];
      }
      case 'diag': {
        // diag(v, k) of a vector: a square matrix of size n + |k| with v on diagonal k, 0 elsewhere. diag(A, k) of a
        // matrix: a column of its diagonal k, empty when k is past its corner. As numpy.diag, with MATLAB's column.
        // k > 0 is above the main diagonal. diag([]) is [], as MATLAB. Text stays text and logical values stay logical.
        const k = args.length > 1 ? plain(b) : 0;
        if (mm.isMat(k) || mm.isComplex(k) || !Number.isInteger(k)) throw fail('integer', node, name);
        const w = mm.isMat(a) ? a : new mm.Mat(1, 1, Float64Array.of(a));
        if (r === 0 && c === 0) return [placed(w, 0, 0, () => -1)];
        if (r === 1 || c === 1) {
          const len = r * c;
          const size = len + Math.abs(k);
          if (size * size > mm.MAX) throw fail('big', node, '', mm.MAX);
          const [i0, j0] = k >= 0 ? [0, k] : [-k, 0];
          return [placed(w, size, size, (i, j) => (i - i0 === j - j0 && i >= i0 && i - i0 < len ? i - i0 : -1))];
        }
        const [i0, j0] = k >= 0 ? [0, k] : [-k, 0];
        const len = Math.max(0, Math.min(r - i0, c - j0));
        return [placed(w, len, 1, (i) => (i0 + i) * c + j0 + i)];
      }
      case 'triu':
      case 'tril': {
        // The values on and above diagonal k (triu), or on and below it (tril), 0 elsewhere, as numpy.triu and
        // numpy.tril. A NaN outside becomes 0.
        const k = args.length > 1 ? plain(b) : 0;
        if (mm.isMat(k) || mm.isComplex(k) || !(Number.isInteger(k) || Math.abs(k) === Infinity)) throw fail('integer', node, name);
        const w = mm.isMat(a) ? a : new mm.Mat(1, 1, Float64Array.of(a));
        const keep = name === 'triu' ? (i, j) => j - i >= k : (i, j) => j - i <= k;
        return [placed(w, r, c, (i, j) => (keep(i, j) ? i * c + j : -1))];
      }
      case 'trace': {
        // The sum of the diagonal, pairwise as numpy.trace.
        if (r !== c) throw fail('square', node, name);
        const w = mm.isMat(a) ? a : new mm.Mat(1, 1, Float64Array.of(a));
        const diag = Float64Array.from({ length: r }, (_, i) => w.data[i * c + i]);
        if (!mm.isComplex(a)) return [D.sum(new mm.Mat(r, 1, diag), 1)];
        const im = Float64Array.from({ length: r }, (_, i) => a.imag[i * c + i]);
        return [mm.narrow(D.complexOf('sum', mm.cplx(r, 1, diag, im), 1))];
      }
      case 'kron': {
        // Every product a(i, j) * B, one rounding each, as numpy.kron; complex products are NumPy's.
        const [p, q] = mm.shape(b);
        const rows = r * p;
        const cols = c * q;
        if (rows * cols > mm.MAX) throw fail('big', node, '', mm.MAX);
        const complex = mm.isComplex(a) || mm.isComplex(b);
        const x = complex ? mm.toComplex(a) : mm.isMat(a) ? a : new mm.Mat(1, 1, Float64Array.of(a));
        const y = complex ? mm.toComplex(b) : mm.isMat(b) ? b : new mm.Mat(1, 1, Float64Array.of(b));
        const re = new Float64Array(rows * cols);
        const im = complex ? new Float64Array(rows * cols) : null;
        for (let i = 0; i < r; i++) for (let j = 0; j < c; j++) for (let k = 0; k < p; k++) for (let l = 0; l < q; l++) {
          const at = (i * p + k) * cols + j * q + l;
          const s = i * c + j;
          const t = k * q + l;
          if (complex) [re[at], im[at]] = A.arithmetic.lined('mul', C.mul)(x.data[s], x.imag[s], y.data[t], y.imag[t]);
          else re[at] = x.data[s] * y.data[t];
        }
        return [complex ? mm.narrow(mm.cplx(rows, cols, re, im)) : mm.tidy(new mm.Mat(rows, cols, re))];
      }
      default: break;
    }
    // dot and cross work on lanes: the values of a and b along dim, as pairs of vectors.
    let dim;
    if (name === 'dot' && args.length < 3 && mm.isVector(a) && mm.isVector(b) && (mm.isMat(a) || mm.isMat(b))) {
      // Two vectors: one value, whatever their orientation, as MATLAB.
      if (mm.numel(a) !== mm.numel(b)) throw fail('samesize', node, name);
    } else {
      // A row and a column of 3 values each: a row, as MATLAB.
      if (name === 'cross' && args.length < 3 && [a, b].every((v) => mm.isVector(v) && mm.numel(v) === 3) && r !== mm.shape(b)[0]) return arrayCall(node, [a, b].map((v) => mm.reshape(v, 1, 3)));
      same();
      // A dim above 2 has one place in every array here, so each value of dot is a product.
      if (args.length > 2) dim = name === 'dot' && args[2] > 2 && Number.isInteger(args[2]) ? 3 : dimOf(node, args[2]);
    }
    const complex = mm.isComplex(a) || mm.isComplex(b);
    const x = complex ? mm.toComplex(a) : mm.isMat(a) ? a : new mm.Mat(1, 1, Float64Array.of(a));
    const y = complex ? mm.toComplex(b) : mm.isMat(b) ? b : new mm.Mat(1, 1, Float64Array.of(b));
    const xi = (k) => (complex ? x.imag[k] : 0);
    const yi = (k) => (complex ? y.imag[k] : 0);
    if (name === 'cross') {
      if (dim === undefined) {
        if (mm.isVector(a) && mm.numel(a) === 3) dim = r === 3 ? 1 : 2;
        else dim = r === 3 ? 1 : c === 3 ? 2 : 0;
      }
      if ((dim === 1 ? r : c) !== 3) throw fail('cross3', node, name);
      // c0 = a1 b2 - a2 b1, c1 = a2 b0 - a0 b2, c2 = a0 b1 - a1 b0, each product rounded, then the difference, as
      // numpy.cross.
      const out = new Float64Array(r * c);
      const outIm = complex ? new Float64Array(r * c) : null;
      const lanes = dim === 1 ? c : r;
      for (let l = 0; l < lanes; l++) {
        const at = (k) => (dim === 1 ? k * c + l : l * c + k);
        for (const [o, u, v] of [[0, 1, 2], [1, 2, 0], [2, 0, 1]]) {
          if (complex) {
            const p1 = C.mul(x.data[at(u)], xi(at(u)), y.data[at(v)], yi(at(v)));
            const p2 = C.mul(x.data[at(v)], xi(at(v)), y.data[at(u)], yi(at(u)));
            [out[at(o)], outIm[at(o)]] = C.sub(...p1, ...p2);
          } else {
            out[at(o)] = x.data[at(u)] * y.data[at(v)] - x.data[at(v)] * y.data[at(u)];
          }
        }
      }
      return [complex ? mm.narrow(mm.cplx(r, c, out, outIm)) : mm.tidy(new mm.Mat(r, c, out))];
    }
    // dot: each lane by Dot2. Complex: conj(a) .* b, so re = sum(ar br + ai bi) and im = sum(ar bi - ai br).
    const lanesOf = () => {
      if (dim === undefined && mm.isVector(a)) return [[Array.from({ length: mm.numel(a) }, (_, k) => k)], 1, 1];
      // dot([], []) is 0, as sum([]).
      if (dim === undefined && !r && !c) return [[[]], 1, 1];
      const d = dim === undefined ? D.firstDim(a) : dim;
      if (d === 3) return [Array.from({ length: r * c }, (_, k) => [k]), r, c];
      if (d === 1) return [Array.from({ length: c }, (_, j) => Array.from({ length: r }, (_, i) => i * c + j)), 1, c];
      return [Array.from({ length: r }, (_, i) => Array.from({ length: c }, (_, j) => i * c + j)), r, 1];
    };
    const [lanes, rows, cols] = lanesOf();
    const re = new Float64Array(lanes.length);
    const im = complex ? new Float64Array(lanes.length) : null;
    lanes.forEach((ks, n) => {
      if (!complex) {
        re[n] = mm.dot2(ks.map((k) => x.data[k]), ks.map((k) => y.data[k]));
        return;
      }
      const xs = ks.flatMap((k) => [x.data[k], x.imag[k]]);
      re[n] = mm.dot2(xs, ks.flatMap((k) => [y.data[k], y.imag[k]]));
      im[n] = mm.dot2(xs, ks.flatMap((k) => [y.imag[k], -y.data[k]]));
    });
    return [complex ? mm.narrow(mm.cplx(rows, cols, re, im)) : mm.tidy(new mm.Mat(rows, cols, re))];
  };

  // bitand, bitor, bitxor and bitshift value by value, with broadcasting; dec2bin and dec2hex give a char matrix, one
  // row for each value of d in column order, all as wide as the widest, padded with 0 on the left, as MATLAB; bin2dec
  // and hex2dec take a char matrix (one value a row, a column out) or a string array (one value a string, same size).
  const bitsCall = (node, args) => {
    const mm = M();
    const B = A.bits;
    const name = node.name;
    const ok = (v) => Array.from(mm.values(v)).every(B.whole53);
    if (name === 'bin2dec' || name === 'hex2dec') {
      const base = name === 'bin2dec' ? 2 : 16;
      const a = args[0];
      // An array with no values gives [], as MATLAB: hex2dec([]).
      if (base === 16 && mm.isMat(a) && !mm.isComplex(a) && !mm.numel(a)) return mm.empty();
      // A cell array of texts gives a column.
      if (mm.isCell(a)) {
        const s = textsOf(node, name, a);
        const column = Array.from({ length: s.list.length }, (_, k) => s.list[(k % s.rows) * s.cols + Math.floor(k / s.rows)]);
        return bitsCall(node, [new mm.Str(column.length, 1, column)]);
      }
      if (!mm.isChar(a) && !mm.isStr(a)) throw fail('needtext', node, name);
      let texts;
      let shape;
      if (mm.isStr(a)) {
        if (a.list.includes(null)) throw fail('missing', node, name);
        if (a.list.length === 1 && !a.list[0]) return mm.empty();
        texts = a.list;
        shape = [a.rows, a.cols];
      } else {
        const s = mm.string(a);
        texts = Array.from({ length: a.rows }, (_, i) => s.slice(i * a.cols, (i + 1) * a.cols));
        shape = a.rows ? [a.rows, 1] : [0, 0];
      }
      const out = texts.map((t) => B.fromBase(t, base));
      if (out.includes(null)) throw fail(base === 2 ? 'bindigits' : 'hexdigits', node, name);
      return mm.tidy(new mm.Mat(shape[0], shape[1], Float64Array.from(out)));
    }
    if (name === 'dec2bin' || name === 'dec2hex') {
      const [d, count] = args;
      // dec2bin rounds down, and dec2hex asks for whole numbers. A count that is not whole is rounded down too.
      const n = typeof count === 'number' ? Math.floor(count) : count;
      if (args.length > 1 && (mm.isMat(n) || !whole(n, 0, 1000))) throw fail('integer', node, name);
      const w = mm.isMat(d) ? d : new mm.Mat(1, 1, Float64Array.of(d));
      const vals = Array.from(mm.valuesF(w), name === 'dec2bin' ? Math.floor : (x) => x);
      if (mm.isComplex(d) || !vals.every((x) => Number.isInteger(x) && x >= -(2 ** 63))) throw fail('baseint', node, name);
      if (!vals.length) return new mm.Mat(0, 0, undefined, true);
      // With a negative number, every one takes the bits of the smallest signed integer class that holds it.
      const low = vals.reduce((a, b) => Math.min(a, b), 0);
      const bits = low < 0 ? [8, 16, 32, 64].find((k) => low >= -(2 ** (k - 1))) : 0;
      const texts = vals.map((x) => B.toBase(x, name === 'dec2bin' ? 2 : 16, bits));
      const width = texts.reduce((most, t) => Math.max(most, t.length), args.length > 1 ? n : 0);
      if (vals.length * width > mm.MAX) throw fail('big', node, '', mm.MAX);
      const s = texts.map((t, k) => t.padStart(width, vals[k] < 0 ? (name === 'dec2bin' ? '1' : 'F') : '0')).join('');
      return new mm.Mat(vals.length, width, Float64Array.from(s, (ch) => ch.charCodeAt(0)), true);
    }
    const [a, b] = args;
    if (!ok(a)) throw fail('bitint', node, name);
    if (name === 'bitshift') {
      if (!Array.from(mm.values(b)).every(Number.isInteger)) throw fail('integer', node, name);
    } else if (!ok(b)) throw fail('bitint', node, name);
    const out = mm.map2(B[name], a, b);
    if (out === null) throw fail('size', node, dims(a), dims(b));
    if (out === 'big') throw fail('big', node, '', mm.MAX);
    return out;
  };

  // The value of a call: its first output.
  const call = (node, ws) => results(node, ws, 1)[0];

  // A function of functions.js or of the engine, on its values.
  const apply = (node, ws, args) => {
    const mm = M();
    const { functions: F } = A.functions;
    if ((node.name === 'reshape' || node.name === 'repmat') && mm.isBox(args[0])) {
      return mm.fromPlaces(special(node, ws, [mm.places(args[0]), ...args.slice(1)]), args[0].list, args[0]);
    }
    if (own(SPECIAL, node.name)) return special(node, ws, args);
    const f = F[node.name];
    const name = node.name;
    // gcd takes whole numbers and lcm whole numbers from 1 up, as MATLAB.
    if (name === 'gcd' || name === 'lcm') {
      const ok = name === 'gcd' ? Number.isInteger : (x) => Number.isInteger(x) && x >= 1;
      if (!args.every((v) => Array.from(mm.values(v)).every(ok))) throw fail(name === 'gcd' ? 'integer' : 'posint', node, name);
    }
    // hypot of complex values is the hypot of their sizes, as MATLAB: sqrt(abs(a).^2 + abs(b).^2).
    if (name === 'hypot' && args.some(mm.isComplex)) {
      return apply(node, ws, args.map((v) => (mm.isComplex(v) ? mm.cmap1((x, y) => (Number.isNaN(x) || Number.isNaN(y) ? NaN : A.complex.abs(x, y)), v) : v)));
    }
    // Complex values: the complex version, or each part on its own for round, floor and ceil, as MATLAB.
    // A real value out of the domain of sqrt, log, asin... makes them complex, as MATLAB and numpy.emath.
    const outside = own(OUTSIDE, name) && !mm.isComplex(args[0]) && Array.from(mm.values(args[0])).some(OUTSIDE[name]);
    if (mm.isComplex(args[0]) || outside) {
      // abs of a value with a NaN part is NaN, as MATLAB: C's hypot gives inf when the other part is infinite.
      if (name === 'abs') return mm.cmap1((x, y) => (Number.isNaN(x) || Number.isNaN(y) ? NaN : A.complex.abs(x, y)), args[0]);
      if (outside) {
        const [r, c] = mm.shape(args[0]);
        const re = Float64Array.from(mm.values(args[0]));
        const side = ZERO_SIDE[name] || (() => 0);
        return mm.cmap1(plainNaN(oneSide(name, A.complex[CFN[name]])), mm.cplx(r, c, re, re.map(side)));
      }
      if (own(CFN, name)) return mm.cmap1(plainNaN(oneSide(name, A.complex[CFN[name]])), args[0]);
      if (name === 'round' && args.length === 2 && (mm.isMat(args[1]) || A.functions.checkArgs('round', args) >= 0)) {
        throw fail('integer', node, name);
      }
      const n = args.length === 2 ? args[1] : 0;
      return mm.cmap1((x, y) => [f(x, n), f(y, n)], args[0]);
    }
    if (node.name === 'round' && args.length === 2) {
      if (mm.isMat(args[1]) || A.functions.checkArgs('round', args) >= 0) throw fail('integer', node, node.name);
      return mm.map1((x) => f(x, args[1]), args[0]);
    }
    if (args.length === 1) return mm.map1(f, args[0]);
    // nthroot of a negative number has a real value only for an odd whole n: with any other n MATLAB stops.
    const check = name === 'nthroot' ? (x, n) => { if (x < 0 && !(Number.isInteger(n) && n % 2 !== 0)) throw fail('oddroot', node, name); return f(x, n); } : f;
    const out = mm.map2(check, args[0], args[1]);
    if (out === null) throw fail('size', node, dims(args[0]), dims(args[1]));
    if (out === 'big') throw fail('big', node, '', mm.MAX);
    return out;
  };

  // end inside the inputs of a function, when the call is inside an index, is the end of that index, as MATLAB:
  // x(min(end, 3)), x(floor(end / 2)). The call gets the value in the place of each end. An index of a variable keeps
  // its own end, as y in x(y(end)), and the body of a handle is outside the index.
  const withEnd = (node, ws, end) => {
    const swap = (n) => {
      if (Array.isArray(n)) return n.map(swap);
      if (n.type === 'name') return n.name === 'end' ? { type: 'value', value: end, pos: n.pos } : n;
      if (n.type === 'lambda' || n.type === 'get' || n.type === 'value' || (n.type === 'call' && ws.has(n.name))) return n;
      const out = { ...n };
      for (const key of ['args', 'rows', 'arg', 'left', 'right', 'start', 'step', 'stop']) if (n[key]) out[key] = swap(n[key]);
      return out;
    };
    return { ...node, args: swap(node.args) };
  };

  // The value of a node. end: the value of end here, inside an index; undefined elsewhere.
  const run = (node, ws, end) => {
    const mm = M();
    const { functions: F, constants: C } = A.functions;
    switch (node.type) {
      case 'num':
        if (node.based) return A.types.literal(node.text);
        return node.imag ? M().cplx(1, 1, Float64Array.of(0), Float64Array.of(node.value)) : node.value;
      case 'value': return node.value;
      case 'handle': return new mm.Fn({ name: node.name, text: node.text });
      case 'lambda': {
        // The variables the body reads, as they are now, as MATLAB keeps them.
        const captured = new Map();
        for (const name of namesIn(node.body)) if (!node.params.includes(name) && ws.has(name)) captured.set(name, ws.get(name));
        return new mm.Fn({ params: node.params, body: node.body, captured, text: node.text });
      }
      case 'char': return mm.text(node.value);
      case 'string': return mm.str(node.value);
      case 'name':
        if (KEYWORDS.has(node.name)) {
          if (end === undefined) throw fail('endidx', node, node.name);
          return end;
        }
        if (ws.has(node.name)) return ws.get(node.name);
        if (userFn(ws, node.name)) return results({ ...node, type: 'call', args: [] }, ws, 1)[0];
        if (own(C, node.name)) return C[node.name];
        if (UNITS.has(node.name)) return mm.cplx(1, 1, Float64Array.of(0), Float64Array.of(1));
        if (BARE.has(node.name)) return special(node, ws, []);
        if (A.handles.BARE.has(node.name) || ALONE.has(node.name)) return results({ ...node, type: 'call', args: [] }, ws, 1)[0];
        if (own(A.figure.maps, node.name)) return arrayCall(node, [])[0];
        if (node.name === 'colormap') return mapNow(ws);
        if (READS.has(node.name) && node.name !== 'view') return reads(node, ws)[0];
        if (node.name === 'rng') return rng({ ...node, args: [] }, ws, true);
        if (A.sets.BARE.has(node.name) || A.helpers.BARE.has(node.name) || A.language.BARE.has(node.name) || A.types.BARE.has(node.name)) return results({ ...node, type: 'call', args: [] }, ws, 1)[0];
        if (node.name === 'struct') return cellCall({ ...node, args: [] }, ws, [], 1)[0];
        if (node.name === 'mamfis' || node.name === 'sugfis') return A.fuzzy.run(node.name, [], 1, badOf(node))[0];
        if (missing(ws, node.name)) throw fail('fewargs', node, node.name);
        throw fail(known(node.name) ? 'fn' : 'name', node, node.name);
      case 'all': throw fail('colon', node, ':');
      case 'matrix': {
        const parts = node.rows.map((items) => listAll(items, ws, end));
        if (parts.some((items) => items.some(mm.isFn))) throw fail('fnop', node, '[]');
        return joined(parts.flat().some(mm.isGraphics) ? { ...node, ws } : node, parts);
      }
      // { }: each value in a place of its own, a cell array or [] too. Rows need the same number of values; one that
      // gives none, as {c{:}} of an empty c, is left out.
      case 'cell': {
        const rows = node.rows.map((items) => listAll(items, ws, end)).filter((items) => items.length);
        const cols = rows.length ? rows[0].length : 0;
        if (rows.some((items) => items.length !== cols)) throw fail('concat', node);
        return new mm.Cell(rows.length, cols, rows.flat());
      }
      case 'get': {
        const list = reach(node, ws, 1);
        if (list.length !== 1) throw fail('list', node, node.name, list.length);
        return list[0];
      }
      case 'range': {
        const parts = [node.start, node.step, node.stop].filter(Boolean).map((n) => run(n, ws, end));
        refuse(node, ':', ...parts);
        if (parts.some(mm.isStr)) throw fail('strop', node, ':');
        // With an empty value in it, a range has no values, and the class it would have: 1:[] is 1 × 0.
        if (parts.some((v) => !mm.numel(v)) && !parts.some(mm.isComplex) && parts.some(mm.isChar) === (mm.isChar(parts[0]) && mm.isChar(parts[parts.length - 1]))) {
          const like = parts.map((v) => (mm.numel(v) ? v : mm.isTyped(v) ? A.types.convert(1, v.kind) : mm.isChar(v) ? mm.text('a') : 1));
          return moved(run({ ...node, ...Object.fromEntries((like.length === 3 ? ['start', 'step', 'stop'] : ['start', 'stop']).map((key, i) => [key, { type: 'value', value: like[i], pos: node.pos }])) }, ws), 1, 0);
        }
        if (parts.some(mm.isTyped)) return A.types.colon(parts, badOf({ ...node, name: ':' }));
        // 'a':'e' and 'a':2:'k' are text, as MATLAB R2026b (tests/matlab_values.json): both ends one char each, and
        // the step, if any, a whole double. A char with a number at the other end is an error there too.
        if (parts.some(mm.isChar)) {
          const [first, step, last] = parts.length === 3 ? parts : [parts[0], 1, parts[1]];
          if (!mm.isChar(first) || !mm.isChar(last) || mm.isChar(step) || mm.isLogical(step)) throw fail('colontext', node, ':');
          if (mm.isComplex(step)) throw fail('complex', node, ':');
          if (mm.numel(first) !== 1 || mm.numel(last) !== 1 || mm.isMat(step)) throw fail('scalar', node, ':');
          if (Number.isNaN(step) || (Number.isFinite(step) && !Number.isInteger(step))) throw fail('integer', node, ':');
          const codes = mm.colon(mm.values(first)[0], step, mm.values(last)[0]);
          if (codes === 'range') throw fail('range', node, ':');
          if (codes === 'big') throw fail('big', node, '', mm.MAX);
          return mm.toChar(codes);
        }
        if (parts.some(mm.isComplex)) throw fail('complex', node, ':');
        const nums = parts.map(plain);
        if (nums.some(mm.isMat)) throw fail('scalar', node, ':');
        const [a, s, b] = nums.length === 3 ? nums : [nums[0], 1, nums[1]];
        const v = mm.colon(a, s, b);
        if (v === 'range') throw fail('range', node, ':');
        if (v === 'big') throw fail('big', node, '', mm.MAX);
        return v;
      }
      case 'call': return call(end === undefined || ws.has(node.name) ? node : withEnd(node, ws, end), ws);
      case 'neg': case 'pos': {
        const v = run(node.arg, ws, end);
        if (mm.isSystem(v)) return A.control.operate(node.type, v, null, badOf({ ...node, name: node.type === 'neg' ? '-' : '+' }));
        refuse(node, node.type === 'neg' ? '-' : '+', v);
        if (mm.isStr(v)) throw fail('strop', node, node.type === 'neg' ? '-' : '+');
        if (mm.isTyped(v)) return node.type === 'neg' ? A.types.negate(v) : v;
        if (mm.isComplex(v)) return node.type === 'neg' ? mm.cplx(v.rows, v.cols, v.data.map((x) => -x), v.imag.map((x) => -x)) : v;
        return mm.map1(A.arithmetic[node.type], mm.toDouble(v));
      }
      case 'not': {
        const v = run(node.arg, ws, end);
        if (mm.isStr(v)) throw fail('strop', node, '~');
        refuse(node, '~', v);
        const L = truth(node, mm.toDouble(v));
        if (mm.isOnOff(v)) return mm.onOff(1 - L.data[0]);
        return new mm.Mat(L.rows, L.cols, L.data.map((x) => 1 - x), false, true);
      }
      // && and || look at the right side only when the left does not decide, as MATLAB.
      case '&&': case '||': {
        const left = scalarTruth(node, run(node.left, ws, end));
        if (left === (node.type === '||')) return mm.toLogical(left ? 1 : 0);
        return mm.toLogical(scalarTruth(node, run(node.right, ws, end)) ? 1 : 0);
      }
      case "'": case ".'": {
        const v = run(node.arg, ws, end);
        if (mm.isFn(v)) throw fail('fnop', node, node.type);
        if (mm.isSystem(v)) throw fail('systemop', node, node.type);
        if (mm.isBox(v)) return mm.fromPlaces(mm.transpose(mm.places(v)), v.list, v);
        return node.type === "'" ? mm.ctranspose(v) : mm.transpose(v);
      }
      default: {
        const left = run(node.left, ws, end);
        const right = run(node.right, ws, end);
        // A .\ B is B ./ A, value by value, as MATLAB's ldivide. An error names .\ and keeps the sizes in their order.
        if (node.type === '.\\') {
          const value = (v) => ({ type: 'value', value: v, pos: node.pos });
          try {
            return run({ type: './', left: value(right), right: value(left), pos: node.pos }, ws);
          } catch (e) {
            if (e instanceof A.AlistiError && e.text === './') e.text = '.\\';
            if (e instanceof A.AlistiError && e.code === 'size') [e.text, e.count] = [e.count, e.text];
            throw e;
          }
        }
        if ((mm.isSystem(left) || mm.isSystem(right)) && !own(COMPARE, node.type)) return A.control.operate(node.type, left, right, badOf({ ...node, name: node.type }));
        if ((node.type === '==' || node.type === '~=') && (mm.isGraphics(left) || mm.isGraphics(right))) return sameObjects(node, ws, left, right);
        refuse(node, node.type, left, right);
        if (own(COMPARE, node.type)) return compare(node, ...((mm.isOnOff(left) && isWord(right)) || (mm.isOnOff(right) && isWord(left)) ? onOffPair(node, left, right) : [left, right]));
        if (node.type === '&' || node.type === '|') return both(node, node.type, left, right);
        if (mm.isStr(left) || mm.isStr(right)) {
          if (node.type !== '+') throw fail('strop', node, node.type);
          return plusStr(node, left, right);
        }
        if (mm.isTyped(left) || mm.isTyped(right)) return A.types.operate(node.type, left, right, badOf({ ...node, name: node.type }));
        const a = mm.toDouble(left);
        const b = mm.toDouble(right);
        // A complex number is a 1×1 matrix: with it, * / and \\ go value by value, as with any single number.
        const one = (v) => mm.numel(v) === 1;
        if (node.type === '*' && mm.isMat(a) && mm.isMat(b) && !one(a) && !one(b)) {
          const out = mm.matmul(a, b);
          if (out === null) throw fail('inner', node, dims(a), dims(b));
          if (out === 'big') throw fail('big', node, '', mm.MAX);
          return out;
        }
        // A / B and A \ B solve, as MATLAB: LU, or least squares when A has more rows (numeric.js).
        const bad = (code, text = node.type, count = 0) => { throw fail(code, node, text, count); };
        const complex = mm.isComplex(a) || mm.isComplex(b);
        if (complex && node.type === '\\' && one(a)) return mm.cmap2(complexOp('div'), b, a);
        if (node.type === '/' && mm.isMat(b) && !one(b)) return A.numeric.mrdivide(a, b, bad);
        if (node.type === '\\') return A.numeric.mldivide(a, b, bad);
        if (node.type === '^' && ((mm.isMat(a) && !(complex && mm.numel(a) === 1)) || (mm.isMat(b) && !(complex && mm.numel(b) === 1)))) {
          return A.linalg.mpower(a, b, bad);
        }
        const op = ARITH[node.type];
        // A negative number to a power that is not whole is complex, as MATLAB: then every value goes through the
        // complex power, as numpy.power on complex128.
        const rootOfNegative = op === 'pow' && !complex && mm.cmap2((x, y, u) => (x < 0 && Number.isFinite(u) && !Number.isInteger(u) ? 1 : 0), a, b);
        if (complex || (rootOfNegative !== null && rootOfNegative !== 'big' && mm.values(rootOfNegative).some((x) => x))) {
          const out = mm.cmap2(complexOp(op), a, b);
          if (out === null) throw fail('size', node, dims(a), dims(b));
          if (out === 'big') throw fail('big', node, '', mm.MAX);
          return out;
        }
        const out = mm.map2(A.arithmetic[ARITH[node.type]], a, b);
        if (out === null) throw fail('size', node, dims(a), dims(b));
        if (out === 'big') throw fail('big', node, '', mm.MAX);
        return out;
      }
    }
  };

  // Figure statements: [fewest, most] values. { draw } adds lines or bars to a plot, { figure } changes the current one
  // (title, labels, legend, grid, hold, axis, subplot). With a name on the left, as h = plot(y), they give objects
  // (handles.js). The figures are in axes.js, and the page keeps its own.
  const FIGURE = {
    plot: [1, 27], semilogy: [1, 27], loglog: [1, 27], scatter: [2, 6], bar: [1, 3], histogram: [1, 2], title: [1, 1],
    xlabel: [1, 1], ylabel: [1, 1], legend: [0, Infinity], grid: [0, 1], hold: [0, 1], box: [0, 1], axis: [1, 5], subplot: [1, 3],
    plot3: [3, 36], surf: [1, 4], mesh: [1, 4], imagesc: [1, 4], text: [3, 4], colorbar: [0, 1], view: [1, 2], zlabel: [1, 1],
    semilogx: [1, 27], stairs: [1, 3], stem: [1, 3], fill: [3, 27], quiver: [2, 6], contour: [1, 5], contourf: [1, 5],
    errorbar: [2, 6], area: [1, 3], polarplot: [1, 27], colormap: [1, 1], shading: [1, 1],
    xlim: [1, 1], ylim: [1, 1], zlim: [1, 1], clim: [1, 1], rlim: [1, 1], thetalim: [1, 1], xline: [1, 3], yline: [1, 3],
    barh: [1, 3], figure: [0, 1], close: [0, 1], clf: [0, 0], drawnow: [0, 1], pause: [0, 1], ...A.plots.FUNCTIONS,
  };
  // Where MATLAB R2026b stops with a logical value in a plot (tests/matlab_refused.json): the place of a line or of a
  // text, the data of pie and boxplot, ticks and their labels. patch stops at a logical color, its last value.
  const PLOT_NO_LOGICAL = { xline: [0], yline: [0], pie: [0], boxplot: [0], text: [0, 1], xticks: [0], yticks: [0], xticklabels: [0], yticklabels: [0] };
  // Text that takes a size, a weight and a color after it, and the plots that take a face color: up to 5 pairs and a style.
  const WRITTEN = new Set(['title', 'xlabel', 'ylabel', 'zlabel', 'text', 'sgtitle']);
  const FILLED = new Set(['bar', 'barh', 'area', 'histogram']);
  const MAX_FONT = 72;
  // The plots that take options after their values, such as 'LineWidth', 2: up to 5 pairs over the counts above.
  const LINED = new Set(['plot', 'semilogy', 'loglog', 'semilogx', 'polarplot', 'plot3', 'stairs', 'stem', 'errorbar', 'quiver', 'xline', 'yline', 'fplot']);
  const LINE_NAMES = new Set(['linewidth', 'color', 'linestyle', 'marker', 'displayname']);
  const COLOR_WORDS = { red: 'r', green: 'g', blue: 'b', cyan: 'c', magenta: 'm', yellow: 'y', black: 'k', white: 'w' };
  const MARKER_WORDS = { square: 's', diamond: 'd', pentagram: 'p', hexagram: 'h' };
  const MAX_WIDTH = 50;
  const PLOTS = new Set(['plot', 'semilogy', 'loglog', 'semilogx', 'polarplot']);
  // An axes holds up to 9 lines: the 3 checked colors, then dashed, then dashed with markers (decision 47). Bars keep 3.
  const MAX_LINES = 9;
  // The most cells of contour and contourf, and the most levels.
  const MAX_LEVELS = 100;
  // The arity message of the figure statements whose call forms are not a plain range.
  const FORMS = { plot: 'plot', semilogy: 'plot', loglog: 'plot', semilogx: 'plot', plot3: 'plot3', surf: 'surf', mesh: 'surf',
    imagesc: 'imagesc', text: 'text', quiver: 'quiver', contour: 'contour', contourf: 'contour',
    errorbar: 'errorbar', polarplot: 'plot' };
  // A color as MATLAB takes it: a letter of rgbcmykw, a name such as 'red', a code such as '#ff8800', or [r g b] from 0 to 1.
  // Gives the letter or the code, or null for anything else. Black and white are k and w, which follow the page.
  const colorOf = (v) => {
    const mm = M();
    let code = null;
    if (mm.isStr(v) || mm.isChar(v)) {
      const w = mm.isStr(v) ? (v.list.length === 1 ? v.list[0] : null) : v.rows === 1 ? mm.string(v) : null;
      if (w === null) return null;
      if (own(COLOR_WORDS, w.toLowerCase())) return COLOR_WORDS[w.toLowerCase()];
      if (w.length === 1 && 'rgbcmykw'.includes(w)) return w;
      if (!/^#(?:[0-9a-f]{3}|[0-9a-f]{6})$/i.test(w)) return null;
      code = (w.length === 4 ? w.replace(/[0-9a-f]/gi, (c) => c + c) : w).toLowerCase();
    } else {
      if (!mm.isMat(v) || mm.isComplex(v) || v.rows !== 1 || v.cols !== 3) return null;
      const rgb = Array.from(mm.values(mm.toDouble(v)));
      if (!rgb.every((t) => t >= 0 && t <= 1)) return null;
      code = '#' + rgb.map((t) => A.figure.channel(t).toString(16).padStart(2, '0')).join('');
    }
    return code === '#000000' ? 'k' : code === '#ffffff' ? 'w' : code;
  };
  // The numbers of a color [r g b], which h.Color gives back as they were, and the same by the name of the property. undefined for a
  // color with a name.
  const rgbIn = (v) => (isWord(v) ? undefined : Array.from(M().values(M().toDouble(v))));
  const tonesOf = (key, v) => (isWord(v) ? undefined : { [key]: rgbIn(v) });
  // The most colors of a map given to colormap.
  const MAX_COLORS = 1024;
  // The most faces of surf and mesh. imagesc draws any matrix.
  const MAX_FACES = 10000;
  // The text of one row of char or one string, for titles, labels and specs.
  const wordOf = (node, name, v) => {
    const mm = M();
    if (mm.isStr(v)) {
      if (v.list.length !== 1) throw fail('textrow', node, name);
      if (v.list[0] === null) throw fail('missing', node, name);
      return v.list[0];
    }
    if (!mm.isChar(v)) throw fail('needtext', node, name);
    if (v.rows > 1) throw fail('textrow', node, name);
    return mm.string(v);
  };
  // A number as %g writes it, with 6 digits, as MATLAB writes the numbers of a label.
  const inLabel = (x) => (Number.isNaN(x) ? 'NaN' : Math.abs(x) === Infinity ? (x < 0 ? '-Inf' : 'Inf') : (x < 0 ? '-' : '') + A.text.general(Math.abs(x), 6, false));
  // The lines of a label, as MATLAB: the rows of a char array, the strings of an array, the numbers of a row or column (a
  // matrix of them has no text), or those of each part of a cell array.
  const linesIn = (node, name, v, inside = false) => {
    const mm = M();
    if (mm.isTyped(v)) v = mm.toDouble(v);
    const down = (list, rows, cols) => Array.from({ length: list.length }, (_, p) => list[(p % rows) * cols + Math.floor(p / rows)]);
    if (mm.isStr(v)) return down(v.list, v.rows, v.cols).map((s) => s ?? '');
    if (mm.isChar(v)) return mm.numel(v) ? Array.from({ length: v.rows }, (_, i) => mm.letters(v.data.subarray(i * v.cols, (i + 1) * v.cols))) : [''];
    if (mm.isCell(v) && !inside) return down(v.list, v.rows, v.cols).flatMap((c) => linesIn(node, name, c, true));
    if (mm.isBox(v) || mm.isFn(v) || mm.isLogical(v)) throw fail('needtext', node, name);
    return mm.numel(v) && mm.isVector(v) ? Array.from(mm.values(v), inLabel) : [''];
  };
  const labelOf = (node, name, v) => linesIn(node, name, v).join('\n');
  // The labels of n places: one for all, as a text, or a list with one for each. A row of a char array, a string or a part of a
  // cell array is a label when there are as many as places.
  const labelsOf = (node, name, v, n) => {
    const mm = M();
    const parts = mm.isCell(v) || mm.isStr(v) ? v.list.length : mm.isChar(v) ? v.rows : 1;
    if (n === 1 || parts <= 1 || (mm.isChar(v) && name !== 'text')) return { label: labelOf(node, name, v) };
    if (parts !== n) throw fail('size', node, `${n}`, parts);
    const labels = mm.isCell(v) ? Array.from({ length: n }, (_, p) => linesIn(node, name, v.list[(p % v.rows) * v.cols + Math.floor(p / v.rows)], true).join('\n')) : linesIn(node, name, v);
    return { label: '', labels };
  };
  // The values of a vector, for x and y. [] has none.
  const vectorOf = (node, name, v) => {
    const mm = M();
    if (mm.isChar(v) || mm.isStr(v)) throw fail('text', node, name);
    // plot(x, y) of complex values: MATLAB drops the imaginary parts with a warning. Alisti asks for real values,
    // or plot(z) alone.
    if (mm.isComplex(v)) throw fail(PLOTS.has(name) ? 'complexplot' : 'complex', node, name);
    if (!mm.isVector(v) && mm.numel(v)) throw fail('plotvec', node, name);
    return mm.values(v).slice();
  };
  // The coordinates of points, as vectors of one length: a single value goes with every point, as MATLAB.
  const pointsOf = (node, name, vals) => {
    const all = vals.map((v) => vectorOf(node, name, v));
    const n = (all.find((v) => v.length !== 1) || all[0]).length;
    const odd = all.find((v) => v.length !== 1 && v.length !== n);
    if (odd) throw fail('size', node, `${n}`, odd.length);
    return all.map((v) => (v.length === n ? v : new Float64Array(n).fill(v[0])));
  };
  // A real value to draw: text and complex values give an error, as in vectorOf.
  const drawable = (node, name, v) => {
    const mm = M();
    if (mm.isChar(v) || mm.isStr(v)) throw fail('text', node, name);
    if (mm.isComplex(v)) throw fail(PLOTS.has(name) ? 'complexplot' : 'complex', node, name);
    return v;
  };
  const isVec = (v) => !M().isMat(v) || M().isVector(v);
  // The columns and the rows of a matrix, each as its values.
  const columns = (v) => Array.from({ length: v.cols }, (_, j) => Float64Array.from({ length: v.rows }, (_, i) => v.data[i * v.cols + j]));
  const rowsOf = (v) => Array.from({ length: v.rows }, (_, i) => v.data.slice(i * v.cols, (i + 1) * v.cols));
  // The lines of plot(x, y), as MATLAB: two vectors give one line; a vector and a matrix give a line for each column
  // of the matrix when the vector's length is its number of rows, else for each row when it is its number of
  // columns; two matrices of one size give a line for each pair of columns.
  const pairsOf = (node, name, xv, yv) => {
    const mm = M();
    const fail2 = () => fail('size', node, dims(xv), dims(yv));
    if (isVec(xv) && isVec(yv)) {
      const x = mm.values(xv).slice();
      const y = mm.values(yv).slice();
      if (x.length !== y.length) throw fail('size', node, `${x.length}`, y.length);
      return [[x, y]];
    }
    if (isVec(xv) || isVec(yv)) {
      const [v, m] = isVec(xv) ? [xv, yv] : [yv, xv];
      const n = mm.numel(v);
      const lines = n === m.rows ? columns(m) : n === m.cols ? rowsOf(m) : null;
      if (!lines) throw fail2();
      const t = mm.values(v).slice();
      return lines.map((w) => (isVec(xv) ? [t, w] : [w, t]));
    }
    if (xv.rows !== yv.rows || xv.cols !== yv.cols) throw fail2();
    const xs = columns(xv);
    return columns(yv).map((y, k) => [xs[k], y]);
  };
  // plot(y), plot(y, spec), plot(x, y), plot(x, y, spec), up to 3 pairs each with its own spec, as MATLAB. A matrix
  // gives a line for each column (pairsOf). An axes holds 3 lines at most.
  const linesOf = (node, name, args) => {
    const mm = M();
    const isText = (v) => mm.isChar(v) || mm.isStr(v);
    const out = [];
    let i = 0;
    while (i < args.length) {
      let lines;
      if (i + 1 < args.length && !isText(args[i + 1])) {
        lines = pairsOf(node, name, drawable(node, name, args[i]), drawable(node, name, args[i + 1]));
        i += 2;
      } else {
        if (i > 0) throw fail('arity', node, name, 'plot');
        const v = args[i];
        // polarplot(rho) spreads the values from 0 to 2 pi, both ends included.
        const at = (n) => (name === 'polarplot' ? Float64Array.from(mm.values(mm.linspace(0, 2 * Math.PI, n)))
          : Float64Array.from({ length: n }, (_, k) => k + 1));
        if (mm.isComplex(v) && name === 'polarplot') {
          // polarplot(z) draws each value of z at its angle and size.
          const [t, r] = [A.complex.angle, A.complex.abs].map((f) => new mm.Mat(v.rows, v.cols, Float64Array.from(v.data, (re, k) => f(re, v.imag[k]))));
          lines = mm.isVector(v) ? [[t.data, r.data]] : columns(t).map((x, k) => [x, columns(r)[k]]);
        } else if (mm.isComplex(v)) {
          // plot(z) of complex z draws its imaginary parts against its real parts, as MATLAB; a matrix, column by column.
          const re = new mm.Mat(v.rows, v.cols, v.data);
          const im = new mm.Mat(v.rows, v.cols, v.imag);
          lines = mm.isVector(v) ? [[v.data.slice(), v.imag.slice()]] : columns(re).map((x, k) => [x, columns(im)[k]]);
        } else {
          drawable(node, name, v);
          lines = isVec(v) ? [[at(mm.numel(v)), mm.values(v).slice()]] : columns(v).map((y) => [at(v.rows), y]);
        }
        i += 1;
      }
      let spec = A.figure.lineSpec('');
      if (i < args.length && isText(args[i])) {
        const text = wordOf(node, name, args[i]);
        spec = A.figure.lineSpec(text);
        // stairs and stem take no empty style, as MATLAB, where plot does.
        if (!spec || (!text && (name === 'stairs' || name === 'stem'))) throw fail('linespec', node, text || "''");
        i += 1;
      }
      for (const [x, y] of lines) out.push({ x, y, spec });
    }
    if (out.length > MAX_LINES) throw fail('lines9', node, name, out.length);
    return out;
  };
  // plot3(x, y, z), with an optional spec after each triple, up to 3 lines, as MATLAB. x, y and z are vectors of one
  // length.
  const lines3Of = (node, name, args) => {
    const mm = M();
    const isText = (v) => mm.isChar(v) || mm.isStr(v);
    const out = [];
    let i = 0;
    while (i < args.length) {
      if (i + 2 >= args.length || args.slice(i, i + 3).some(isText)) throw fail('arity', node, name, 'plot3');
      const [x, y, z] = args.slice(i, i + 3).map((v) => vectorOf(node, name, v));
      if (x.length !== y.length || x.length !== z.length) {
        const bad = x.length !== y.length ? y.length : z.length;
        throw fail('size', node, `${x.length}`, bad);
      }
      i += 3;
      let spec = A.figure.lineSpec('');
      if (i < args.length && isText(args[i])) {
        const text = wordOf(node, name, args[i]);
        spec = A.figure.lineSpec(text);
        if (!spec) throw fail('linespec', node, text);
        i += 1;
      }
      out.push({ x, y, z, spec });
    }
    if (out.length > MAX_LINES) throw fail('lines9', node, name, out.length);
    return out;
  };
  // The values of a real matrix, row by row, for surf, mesh and imagesc.
  const gridOf = (node, name, v) => {
    const mm = M();
    drawable(node, name, v);
    const a = mm.toDouble(v);
    const [r, c] = mm.shape(a);
    return { rows: r, cols: c, data: Float64Array.from(mm.values(a)) };
  };
  // surf(Z), surf(X, Y, Z), and the same for mesh: { x, y, z, rows, cols }, each a full grid row by row. Without X and
  // Y, x is the column and y the row, from 1. As MATLAB, X and Y may be vectors: X as long as Z has columns, Y as
  // long as Z has rows. surf(Z, C) and surf(X, Y, Z, C) take the values that give the colors, c, as many as Z has. null for a Z
  // with no values, which draws nothing.
  const surfaceOf = (node, name, given) => {
    const mm = M();
    const toned = given.length % 2 === 0;
    const args = toned ? given.slice(0, -1) : given;
    const Z = gridOf(node, name, args[args.length - 1]);
    const { rows, cols } = Z;
    if (!rows && !cols) return null;
    let c = null;
    if (toned) {
      const C = gridOf(node, name, given[given.length - 1]);
      if (C.rows !== rows || C.cols !== cols) throw fail('size', node, `${C.rows}×${C.cols}`, `${rows}×${cols}`);
      c = C.data;
    }
    if (rows < 2 || cols < 2) throw fail('surfsize', node, name);
    if ((rows - 1) * (cols - 1) > MAX_FACES) throw fail('cells', node, name, MAX_FACES);
    const axisGrid = (v, along) => {
      if (mm.isMat(v) && !mm.isVector(v)) {
        const g = gridOf(node, name, v);
        if (g.rows !== rows || g.cols !== cols) throw fail('size', node, dims(v), dims(args[2]));
        return g.data;
      }
      const t = vectorOf(node, name, v);
      if (t.length !== (along === 'x' ? cols : rows)) throw fail('size', node, dims(v), dims(args[2]));
      return Float64Array.from({ length: rows * cols }, (_, k) => (along === 'x' ? t[k % cols] : t[Math.floor(k / cols)]));
    };
    const x = args.length === 3 ? axisGrid(args[0], 'x') : Float64Array.from({ length: rows * cols }, (_, k) => (k % cols) + 1);
    const y = args.length === 3 ? axisGrid(args[1], 'y') : Float64Array.from({ length: rows * cols }, (_, k) => Math.floor(k / cols) + 1);
    return { x, y, z: Z.data, ...(c && { c }), rows, cols };
  };
  // imagesc(C), imagesc(C, [cmin cmax]), imagesc(x, y, C) and imagesc(x, y, C, [cmin cmax]): { c, rows, cols, x, y,
  // clim }. x and y are the centers of the first and last columns and rows: MATLAB takes the first and last values of
  // vectors x and y. clim is the color limits, or null for those of C. [] draws nothing.
  const imageOf = (node, name, args) => {
    const n = args.length;
    const at = n >= 3 ? 2 : 0;
    const C = gridOf(node, name, args[at]);
    if (!C.rows && !C.cols) return null;
    const ends = (v, count) => {
      if (v === undefined) return Float64Array.of(1, Math.max(count, 1));
      const t = vectorOf(node, name, v);
      if (!t.length || !Number.isFinite(t[0]) || !Number.isFinite(t[t.length - 1])) throw fail('imagexy', node, name);
      return Float64Array.of(t[0], t.length > 1 ? t[t.length - 1] : t[0]);
    };
    const x = ends(n >= 3 ? args[0] : undefined, C.cols);
    const y = ends(n >= 3 ? args[1] : undefined, C.rows);
    let clim = null;
    if (n === 2 || n === 4) {
      const v = args[n - 1];
      const t = M().isChar(v) || M().isStr(v) || M().isComplex(v) || M().isFn(v) ? null : M().values(M().toDouble(v));
      if (!t || t.length !== 2 || !t.every(Number.isFinite) || !(t[0] < t[1])) throw fail('clim', node, name);
      clim = Float64Array.from(t);
    }
    return { c: C.data, rows: C.rows, cols: C.cols, x, y, clim };
  };
  // The levels of contour and contourf from Z (finite values lo to hi) and the optional value after Z, as MATLAB's
  // call forms: a number n gives floor(n) levels evenly spaced between lo and hi, numpy.linspace(lo, hi, n + 2)
  // without its ends; a vector gives its own levels, sorted, each once (contour(Z, [v v]) draws the one level v);
  // [] gives none; no value gives round levels, the ticks of an axis from lo to hi with about 10 steps, above lo and up to hi.
  // contourf puts lo before the first two kinds. A Z with no finite value, or with lo = hi, has no levels unless a vector names them.
  const levelsOf = (node, name, z, v) => {
    const mm = M();
    const fin = Array.from(z).filter(Number.isFinite);
    const lo = fin.length ? fin.reduce((a, b) => Math.min(a, b)) : NaN;
    const hi = fin.length ? fin.reduce((a, b) => Math.max(a, b)) : NaN;
    const filled = (list) => Float64Array.from(name === 'contourf' ? [lo, ...list] : list);
    if (v === undefined) return lo < hi ? filled(A.figure.axis(lo, hi, 10).ticks.filter((t) => t > lo && t <= hi)) : new Float64Array(0);
    const t = mm.isChar(v) || mm.isStr(v) || mm.isComplex(v) || mm.isFn(v) ? null : Array.from(mm.values(mm.toDouble(v)));
    // The levels are one number or a vector, as MATLAB: a matrix is an error.
    const grid = mm.isMat(v) && mm.shape(v)[0] > 1 && mm.shape(v)[1] > 1;
    if (!t || grid || !t.every(Number.isFinite)) throw fail('levels', node, name, MAX_LEVELS);
    if (t.length === 1) {
      const count = Math.floor(t[0]);
      if (!(count >= 0 && count <= MAX_LEVELS)) throw fail('levels', node, name, MAX_LEVELS);
      if (!(lo < hi) || !count) return new Float64Array(0);
      return filled(mm.values(mm.linspaceNp(lo, hi, count + 2)).slice(1, count + 1));
    }
    const sorted = Float64Array.from(t).sort();
    const out = sorted.filter((x, k) => k === 0 || x !== sorted[k - 1]);
    if (out.length > MAX_LEVELS) throw fail('levels', node, name, MAX_LEVELS);
    return out.map((x) => x + 0);
  };
  // quiver(U, V), quiver(U, V, s), quiver(X, Y, U, V) and quiver(X, Y, U, V, s): an arrow from each (x, y) along
  // (u, v), as MATLAB. X and Y have the size of U and V, or are vectors as long as U has columns and rows. Without X
  // and Y, x is the column and y the row, from 1. Arrows are scaled so the longest one is 0.9 of the step between
  // points, times s (default 1); s = 0 draws them as they are, as MATLAB's AutoScale off. The step is
  // sqrt(dx^2 + dy^2), with dx the span of x over the points per row (sqrt(N) for vectors) and dy the same for y.
  const quiverOf = (node, name, args) => {
    const mm = M();
    // The style comes last: a line and a color, such as '--r', or 'off' for no scale.
    let spec = A.figure.lineSpec('');
    let off = false;
    const last = args[args.length - 1];
    if (mm.isChar(last) || mm.isStr(last)) {
      const text = wordOf(node, name, last);
      args = args.slice(0, -1);
      off = text === 'off' && args.length % 2 === 0;
      if (!off) spec = A.figure.lineSpec(text);
      if (!spec || spec.marker !== 'none') throw fail('linespec2', node, name);
    }
    if (args.length < 2 || args.length > 5) throw fail('arity', node, name, 'quiver');
    const n = args.length;
    const scaled = n === 3 || n === 5;
    const [U, V] = (n >= 4 ? args.slice(2, 4) : args.slice(0, 2)).map((v) => gridOf(node, name, v));
    if (U.rows !== V.rows || U.cols !== V.cols) throw fail('size', node, `${U.rows}×${U.cols}`, `${V.rows}×${V.cols}`);
    const { rows, cols } = U;
    const N = rows * cols;
    let s = off ? 0 : 1;
    if (scaled) {
      const t = args[n - 1];
      if (mm.isMat(t) || !Number.isFinite(t) || t < 0) throw fail('quiverscale', node, name);
      s = t;
    }
    const axisOf = (v, along) => {
      const g = gridOf(node, name, v);
      if (g.rows === rows && g.cols === cols) return g.data;
      const vec = g.rows === 1 || g.cols === 1;
      if (vec && g.data.length === (along === 'x' ? cols : rows) && rows > 1 && cols > 1) {
        return Float64Array.from({ length: N }, (_, k) => (along === 'x' ? g.data[k % cols] : g.data[Math.floor(k / cols)]));
      }
      throw fail('size', node, `${g.rows}×${g.cols}`, `${rows}×${cols}`);
    };
    const x = n >= 4 ? axisOf(args[0], 'x') : Float64Array.from({ length: N }, (_, k) => (k % cols) + 1);
    const y = n >= 4 ? axisOf(args[1], 'y') : Float64Array.from({ length: N }, (_, k) => Math.floor(k / cols) + 1);
    let factor = 1;
    if (s > 0) {
      const [m, k] = rows === 1 || cols === 1 ? [Math.sqrt(N), Math.sqrt(N)] : [rows, cols];
      const span = (t) => {
        const f = Array.from(t).filter(Number.isFinite);
        return f.length ? f.reduce((a, b) => Math.max(a, b)) - f.reduce((a, b) => Math.min(a, b)) : 0;
      };
      const dx = span(x) / k;
      const dy = span(y) / m;
      const step = dx * dx + dy * dy;
      let longest = 0;
      if (step > 0) {
        for (let i = 0; i < N; i++) {
          const len = Math.sqrt((U.data[i] * U.data[i] + V.data[i] * V.data[i]) / step);
          if (len > longest) longest = len;
        }
      }
      factor = longest > 0 && Number.isFinite(longest) ? (s * 0.9) / longest : s * 0.9;
    }
    const u = factor === 1 ? U.data : U.data.map((t) => t * factor);
    const v = factor === 1 ? V.data : V.data.map((t) => t * factor);
    // u and v are the arrows as drawn. ug and vg are the values given, which the page shows in the data of the plot.
    return { x, y, u, v, ug: U.data, vg: V.data, spec };
  };
  // errorbar(y, err), errorbar(x, y, err), errorbar(x, y, neg, pos) and errorbar(x, y, yneg, ypos, xneg, xpos), then the
  // direction of the bars ('vertical', 'horizontal' or 'both') and a line spec, as MATLAB. A matrix y gives a line for
  // each column. The bar goes from y - neg to y + pos. An empty length leaves that side out.
  const errorbarsOf = (node, name, args) => {
    const mm = M();
    const isText = (v) => mm.isChar(v) || mm.isStr(v);
    let n = args.length;
    while (n > 0 && isText(args[n - 1])) n -= 1;
    const words = args.slice(n);
    if (![2, 3, 4, 6].includes(n) || words.length > 2) throw fail('arity', node, name, 'errorbar');
    let way = 'vertical';
    let spec = A.figure.lineSpec('');
    let at = 0;
    if (words.length && ['vertical', 'horizontal', 'both'].includes(wordOf(node, name, words[0]))) {
      if (n === 6) throw fail('arity', node, name, 'errorbar');
      way = wordOf(node, name, words[0]);
      at = 1;
    }
    if (at < words.length) {
      const text = wordOf(node, name, words[at]);
      spec = words.length - at > 1 ? null : A.figure.lineSpec(text);
      if (!spec) throw fail('linespec', node, text);
    }
    const nums = args.slice(0, n).map((v, k) => {
      // A length may be [].
      if (k >= (n === 2 ? 1 : 2) && mm.isMat(v) && !isText(v) && !mm.isComplex(v) && !mm.numel(v)) return null;
      return drawable(node, name, v);
    });
    const y = n === 2 ? nums[0] : nums[1];
    const x = n === 2 ? null : nums[0];
    const one = isVec(y);
    const [rows, cols] = one ? [mm.numel(y), 1] : [y.rows, y.cols];
    // The columns of a value that goes with y: a vector as long as y, or a matrix of its size.
    const split = (v) => {
      if (one ? !isVec(v) || mm.numel(v) !== rows : isVec(v) || v.rows !== rows || v.cols !== cols) throw fail('size', node, dims(v), dims(y));
      return one ? [mm.values(v).slice()] : columns(v);
    };
    let xs;
    if (x === null) xs = Array.from({ length: cols }, () => Float64Array.from({ length: rows }, (_, k) => k + 1));
    else if (!one && isVec(x)) {
      if (mm.numel(x) !== rows) throw fail('size', node, dims(x), dims(y));
      xs = Array.from({ length: cols }, () => mm.values(x).slice());
    } else xs = split(x);
    const ys = split(y);
    const lens = nums.slice(n === 2 ? 1 : 2).map((v) => (v === null ? null : split(v)));
    const pair = lens.length === 1 ? [lens[0], lens[0]] : lens.slice(0, 2);
    const up = way === 'horizontal' ? [null, null] : pair;
    const side = lens.length === 4 ? lens.slice(2) : way === 'vertical' ? [null, null] : pair;
    if (cols > MAX_LINES) throw fail('lines9', node, name, cols);
    const col = (v, k) => (v ? v[k] : null);
    return ys.map((v, k) => ({ x: xs[k], y: v, yneg: col(up[0], k), ypos: col(up[1], k), xneg: col(side[0], k), xpos: col(side[1], k), spec }));
  };
  // area(y), area(x, y) and either with a base value at the end, as MATLAB. The columns of a matrix are stacked: series k
  // fills from y0 to y, where y adds the first k columns and y0 is the y of the series before, or the base for the first.
  // v has the values of the column. x that does not go up is sorted, and its rows with it.
  const areasOf = (node, name, args) => {
    const mm = M();
    const nums = args.map((v) => drawable(node, name, v));
    const single = (v) => !mm.isMat(v) || mm.numel(v) === 1;
    const based = nums.length === 3 || (nums.length === 2 && single(nums[1]) && !single(nums[0]));
    let base = 0;
    if (based) {
      base = nums.pop();
      if (!single(base)) throw fail('scalar', node, name);
      base = mm.values(base)[0];
      if (!Number.isFinite(base)) throw fail('areax', node, name);
    }
    const y = nums[nums.length - 1];
    let cols = isVec(y) ? [mm.values(y).slice()] : columns(y);
    const rows = isVec(y) ? mm.numel(y) : y.rows;
    if (cols.length > MAX_LINES) throw fail('lines9', node, name, cols.length);
    let x = Float64Array.from({ length: rows }, (_, k) => k + 1);
    if (nums.length === 2) {
      x = vectorOf(node, name, nums[0]);
      if (x.length !== rows) throw fail('size', node, dims(nums[0]), dims(y));
      if (!x.every(Number.isFinite)) throw fail('areax', node, name);
      if (x.some((v, k) => k > 0 && v < x[k - 1])) {
        const order = Array.from(x.keys()).sort((p, q) => x[p] - x[q] || p - q);
        const sorted = (v) => Float64Array.from(order, (p) => v[p]);
        cols = cols.map(sorted);
        x = sorted(x);
      }
    }
    let low = new Float64Array(rows).fill(base);
    const spec = A.figure.lineSpec('');
    return cols.map((v, k) => {
      const y0 = low;
      low = k ? v.map((t, i) => y0[i] + t) : v.slice();
      return { x, y: low, y0, v, spec, base };
    });
  };
  // The map of the current plot, by the workspace of the command line: none for the map the page starts with. The page and
  // colormap set it, and cmap = colormap reads it.
  // The figures a workspace opened (axes.js), for the words that read them, such as r = xlim. The page has figures of its own.
  const figsNow = new WeakMap();
  const figures = (ws) => {
    const { root } = scopeOf(ws);
    if (!figsNow.has(root)) figsNow.set(root, A.axes.create());
    return figsNow.get(root);
  };
  // A plot or a change that does not go with the current axes is an error, as xlim on polar axes.
  const drew = (node, ws, r) => {
    const bad = figures(ws).apply(r);
    if (bad) throw fail(bad, node, node.name, bad === 'closemissing' ? r.figure.close : 0);
    return r;
  };
  // The words of the axes that give a value: the limits, axis, the ticks and the scales, with no value, and 'mode' for the limits
  // and the ticks. ishold says if hold is on.
  const READS = new Set(['xlim', 'ylim', 'zlim', 'clim', 'rlim', 'thetalim', 'axis', 'xticks', 'yticks', 'xscale', 'yscale', 'zscale', 'view', 'ishold']);
  // The variable that an expression reads from, as a in a, a(2) and s.a, or null.
  const rootOf = (node) => (node.type === 'name' || node.type === 'call' ? node.name : node.type === 'get' ? node.name || (node.base && rootOf(node.base)) || null : null);
  const reads = (node, ws, n = 1) => {
    const { name } = node;
    if (!READS.has(name)) return null;
    const mm = M();
    let args = node.args || [];
    // The axes first, as xlim(ax): a variable or gca, which a second look does not change.
    let at;
    if (args.length && args[0].type !== 'value' && (ws.has(rootOf(args[0])) || (args[0].type === 'name' && args[0].name === 'gca'))) {
      const v = run(args[0], ws);
      if (mm.isGraphics(v)) {
        const found = v.list.length === 1 ? figures(ws).find(v.list[0][0]) : null;
        if (v.list.length === 1 && !found) throw fail('gone', node, name);
        if (!found || found.kind !== 'axes') throw fail('axesneed', node, name);
        at = found.a.id;
        args = args.slice(1);
      }
    }
    if (args.length > 1) return null;
    const mode = args.length > 0;
    if (mode) {
      if (['axis', 'xscale', 'yscale', 'zscale', 'view'].includes(name) || args[0].type === 'get') return null;
      if (name === 'ishold') throw fail('axesneed', node, name);
      // Only a word is read here: a call would run twice, as rand in xlim([0 rand]).
      const { type, name: from } = args[0];
      if (!(type === 'char' || type === 'str' || type === 'value' || (type === 'name' && ws.has(from)))) return null;
      if (lowerOf(run(args[0], ws)) !== 'mode') return null;
    }
    if (n > (name === 'view' ? 2 : 1)) throw fail('outputs', node, name, 1);
    if (name === 'view' && n < 2) return null;
    const got = figures(ws).read(name, mode, at);
    if (typeof got === 'string' && got.startsWith('!')) throw fail(got.slice(1), node, name);
    if (name === 'view') return got;
    return [typeof got === 'string' ? mm.text(got) : typeof got === 'boolean' ? new mm.Mat(1, 1, Float64Array.of(got ? 1 : 0), false, true) : got === null ? new mm.Mat(0, 0) : mm.row(got)];
  };
  const mapsNow = new WeakMap();
  const setMap = (ws, map) => { if (map) mapsNow.set(scopeOf(ws).root, map); else mapsNow.delete(scopeOf(ws).root); };
  // The map the page starts with.
  const firstMap = () => new (M().Mat)(A.figure.MAP_SIZE, 3, Float64Array.from(A.figure.colormap().flat(), (v) => v / 255));
  const mapNow = (ws) => mapsNow.get(scopeOf(ws).root) || firstMap();
  // colormap(name) and colormap(map), as MATLAB: { rows, map }, rows of whole numbers [r, g, b] from 0 to 255 and the map as
  // a matrix. Both are null for the map the page starts with.
  const mapOf = (node, name, v) => {
    const mm = M();
    let rows = null;
    if (mm.isChar(v) || mm.isStr(v)) {
      const word = wordOf(node, name, v);
      if (word === 'default') return { rows: null, map: null };
      if (own(A.figure.maps, word)) rows = A.figure.maps[word](A.figure.MAP_SIZE);
    } else if (mm.isMat(v) && !mm.isComplex(v) && v.cols === 3 && v.rows >= 1 && v.rows <= MAX_COLORS) {
      const all = Array.from(mm.values(mm.toDouble(v)));
      if (all.every((t) => t >= 0 && t <= 1)) rows = Array.from({ length: v.rows }, (_, i) => all.slice(3 * i, 3 * i + 3));
    }
    if (!rows) throw fail('colormap', node, name, MAX_COLORS);
    return { rows: rows.map((r) => r.map(A.figure.channel)), map: new mm.Mat(rows.length, 3, Float64Array.from(rows.flat())) };
  };
  // One row of text in lower case, or null for any other value.
  const lowerOf = (v) => {
    const mm = M();
    if (mm.isStr(v)) return v.list.length === 1 && v.list[0] !== null ? v.list[0].toLowerCase() : null;
    return mm.isChar(v) && v.rows === 1 ? mm.string(v).toLowerCase() : null;
  };
  // The options after the lines of a plot, as pairs of a name and a value: { args, options }, args without them.
  // 'LineWidth', 'LineStyle', 'Marker', 'Color' and 'DisplayName', as MATLAB, in any case.
  const lineOptions = (node, name, args) => {
    const mm = M();
    const k = args.findIndex((v) => LINE_NAMES.has(lowerOf(v)));
    if (k < 0) return { args, options: null };
    const bad = () => fail('lineopt', node, name);
    if ((args.length - k) % 2) throw bad();
    const options = { spec: {}, more: {} };
    for (let i = k; i < args.length; i += 2) {
      const key = lowerOf(args[i]);
      const v = args[i + 1];
      if (!LINE_NAMES.has(key)) throw bad();
      if (key === 'linewidth') {
        const w = mm.isChar(v) || mm.isStr(v) || mm.isLogical(v) || mm.isComplex(v) || mm.numel(v) !== 1 ? NaN : mm.values(v)[0];
        if (!(w > 0 && w <= MAX_WIDTH)) throw bad();
        options.more.width = Number(w);
        continue;
      }
      if (key === 'color') {
        options.spec.color = colorOf(v);
        options.more.tones = tonesOf('Color', v);
        if (!options.spec.color) throw bad();
        continue;
      }
      if (!(mm.isChar(v) || mm.isStr(v))) throw bad();
      const word = wordOf(node, name, v);
      if (key === 'displayname') { options.more.name = word; continue; }
      if (key === 'linestyle') {
        if (!['-', '--', ':', '-.', 'none'].includes(word)) throw bad();
        options.spec.line = word;
      } else {
        const m = own(MARKER_WORDS, word) ? MARKER_WORDS[word] : word;
        if (m !== 'none' && (m.length !== 1 || !'o+*.xsd^v<>ph'.includes(m))) throw bad();
        options.spec.marker = m;
      }
    }
    return { args: args.slice(0, k), options };
  };
  // The options after a text: 'FontSize' in points, 'FontWeight', 'Color', and 'HorizontalAlignment' for text. Gives { args, style },
  // style with only what was given.
  const textOptions = (node, name, args) => {
    const mm = M();
    const at = name === 'text' ? 3 : 1;
    let k = args.length;
    if (name === 'text') { k = args.findIndex((v, i) => i >= 2 && (mm.isChar(v) || mm.isStr(v) || mm.isCell(v))) + 1; if (!k) return { args, style: null }; } else if (args.length > 1) k = 1;
    const pairs = args.slice(k);
    if (!pairs.length) return { args, style: null };
    const bad = () => fail('fontopt', node, name, MAX_FONT);
    if (pairs.length % 2 || k < at) throw bad();
    const style = {};
    for (let i = 0; i < pairs.length; i += 2) {
      const key = lowerOf(pairs[i]);
      const v = pairs[i + 1];
      if (key === 'fontsize') {
        const w = mm.isChar(v) || mm.isStr(v) || mm.isBox(v) || mm.isFn(v) || mm.isLogical(v) || mm.isComplex(v) || mm.numel(v) !== 1 ? NaN : mm.values(v)[0];
        if (!(w > 0 && w <= MAX_FONT)) throw bad();
        style.size = Number(w);
      } else if (key === 'fontweight') {
        style.weight = lowerOf(v);
        if (!['normal', 'bold'].includes(style.weight)) throw bad();
      } else if (key === 'color') {
        style.color = colorOf(v);
        style.rgb = rgbIn(v);
        if (!style.color) throw bad();
      } else if (key === 'horizontalalignment' && name === 'text') {
        style.align = lowerOf(v);
        if (!['left', 'center', 'right'].includes(style.align)) throw bad();
      } else throw bad();
    }
    return { args: args.slice(0, k), style };
  };
  // The options of bar, barh, area and histogram: 'stacked' or 'grouped' and a color for bars, then the pairs 'FaceColor' and
  // 'DisplayName'. 'FaceColor', 'flat' takes the color of each bar from its CData.
  const fillOptions = (node, name, args) => {
    const mm = M();
    const isText = (v) => mm.isChar(v) || mm.isStr(v);
    const k = args.findIndex(isText);
    if (k < 0) return { args, options: null };
    // histogram('a') and the like keep the error for text.
    if (k === 0) throw fail('text', node, name);
    const bad = () => fail('baropt', node, name);
    const options = { color: null, more: {}, stacked: null };
    let i = k;
    while (i < args.length && name.startsWith('bar') && isText(args[i])) {
      const w = lowerOf(args[i]);
      const c = colorOf(args[i]);
      if (['stacked', 'grouped'].includes(w) && options.stacked === null) options.stacked = w === 'stacked';
      else if (c && !options.color) options.color = c;
      else break;
      i += 1;
    }
    if ((args.length - i) % 2) throw bad();
    for (; i < args.length; i += 2) {
      const key = lowerOf(args[i]);
      if (key === 'facecolor' && name.startsWith('bar') && lowerOf(args[i + 1]) === 'flat') {
        options.more.flat = true;
        options.color = null;
        delete options.more.tones;
      } else if (key === 'facecolor') {
        delete options.more.flat;
        options.color = lowerOf(args[i + 1]) === 'none' ? 'none' : colorOf(args[i + 1]);
        if (!options.color) throw bad();
        options.more.tones = tonesOf('FaceColor', args[i + 1]);
      } else if (key === 'displayname') {
        if (!isText(args[i + 1])) throw bad();
        options.more.name = wordOf(node, name, args[i + 1]);
      } else throw bad();
    }
    return { args: args.slice(0, k), options };
  };
  // xlim([a b]), ylim, zlim, clim, rlim and thetalim (in degrees): the limits of one axis, or auto. For x, y and z, -Inf
  // and Inf leave that end to the data, as MATLAB, and tight ends the axis at the data.
  // vis3d, which keeps the shape of the axes as it turns, changes nothing here.
  const AXIS_WORDS = new Set(['tight', 'auto', 'equal', 'image', 'square', 'normal', 'on', 'off', 'ij', 'xy', 'manual', 'vis3d']);
  const LIMITS = { xlim: 'x', ylim: 'y', zlim: 'z', clim: 'c', rlim: 'r', thetalim: 'theta' };
  const limitsOf = (node, name, v) => {
    const mm = M();
    const room = ['xlim', 'ylim', 'zlim'].includes(name);
    if (mm.isChar(v) || mm.isStr(v)) {
      const w = wordOf(node, name, v);
      if (w !== 'auto' && !(room && w === 'tight')) throw fail('limits', node, name);
      return w;
    }
    const [lo, hi] = mm.isComplex(v) || mm.numel(v) !== 2 ? [NaN, NaN] : Array.from(mm.values(mm.toDouble(v)));
    if (!(lo < hi) || (!room && !(Number.isFinite(lo) && Number.isFinite(hi))) || (name === 'thetalim' && hi - lo > 360)) throw fail('limits', node, name);
    return [lo === -Infinity ? null : lo, hi === Infinity ? null : hi];
  };
  // legend('a', 'b'), legend({'a', 'b'}), legend, legend show and legend off. 'Location', 'Orientation' and 'FontSize' at the end are
  // properties (statement).
  const legendOf = (node, name, args) => {
    const mm = M();
    if (args.some((v) => ['location', 'orientation', 'fontsize'].includes(lowerOf(v)))) throw fail('legendopt', node, name);
    if (!args.length) return 'show';
    if (args.length === 1 && mm.isCell(args[0])) {
      const { list } = textsOf(node, name, args[0]);
      if (list.includes(null)) throw fail('missing', node, name);
      return list;
    }
    refuse(node, name, ...args);
    const names = [];
    for (const v of args) {
      if (mm.isStr(v)) {
        if (v.list.includes(null)) throw fail('missing', node, name);
        for (let p = 0; p < v.list.length; p++) names.push(v.list[(p % v.rows) * v.cols + Math.floor(p / v.rows)]);
      } else names.push(wordOf(node, name, v));
    }
    if (names.length === 1) {
      if (names[0] === 'off' || names[0] === 'hide') return null;
      if (names[0] === 'show') return 'show';
      if (['toggle', 'boxon', 'boxoff'].includes(names[0])) throw fail('legendopt', node, name);
    }
    return names;
  };
  // xline(x), xline(x, spec) and xline(x, spec, label), and the same for yline: a line across the axes at each value. NaN and Inf
  // draw none.
  const crossOf = (node, name, args) => {
    refuse(node, name, ...args.slice(0, 2));
    const at = vectorOf(node, name, args[0]);
    if (!at.length) throw fail('crossat', node, name);
    const text = args.length > 1 ? wordOf(node, name, args[1]) : '';
    const spec = A.figure.lineSpec(text);
    if (!spec || spec.marker !== 'none') throw fail('linespec2', node, name);
    return { at, spec, ...(args.length > 2 ? labelsOf(node, name, args[2], at.length) : { label: '' }) };
  };
  // bar(y), bar(x, y), and bar(Y) of a matrix: a group of bars for each row, one bar for each column, as MATLAB. Stacked, the
  // bars of a group stand on each other from y0 to y, those below 0 going down, and v has their values. barh is the same.
  // One more number at the end is the width of the bars, 0.8 of the place of each when it is left out. bar(x, y) with one x
  // and a row y is one group.
  const barsOf = (node, name, given, stacked) => {
    const mm = M();
    const single = (v) => mm.numel(v) === 1;
    let args = given;
    let more = {};
    if (args.length === 3 || (args.length === 2 && single(args[1]) && !single(args[0]))) {
      const w = mm.values(mm.toDouble(drawable(node, name, args[args.length - 1])));
      if (w.length !== 1 || !(w[0] >= 0 && w[0] < Infinity)) throw fail('barwidth', node, name);
      more = { wide: w[0] };
      args = args.slice(0, -1);
    }
    const n = args.length;
    const m = drawable(node, name, args[n - 1]);
    if (n === 1 && mm.isMat(m) && !m.rows && !m.cols) return [];
    const group = n === 2 && single(args[0]) && mm.isMat(m) && m.rows === 1 && m.cols > 1;
    const one = isVec(m) && !group;
    let cols = one ? [vectorOf(node, name, m)] : columns(m);
    let x = n === 2 ? vectorOf(node, name, args[0]) : Float64Array.from(cols[0], (_, k) => k + 1);
    if (!cols.length || x.length !== cols[0].length) throw one ? fail('size', node, `${x.length}`, cols[0].length) : fail('size', node, dims(args[0]), dims(m));
    // The bars go from the left to the right, each at its own x. One with an x that is NaN or Inf is not drawn.
    const places = Array.from(x.keys()).filter((k) => Number.isFinite(x[k])).sort((p, q) => x[p] - x[q]);
    if (places.some((k, i) => i > 0 && x[k] === x[places[i - 1]])) throw fail('barx', node, name);
    if (places.length < x.length || places.some((k, i) => k !== i)) [x, ...cols] = [x, ...cols].map((v) => Float64Array.from(places, (k) => v[k]));
    if (cols.length > MAX_LINES) throw fail('lines9', node, name, cols.length);
    const spec = { line: 'none', marker: 'none', color: null };
    if (one) return [{ x, y: cols[0], spec, ...more }];
    if (!stacked) return cols.map((y, k) => ({ x, y, spec, group: [k, cols.length], ...more }));
    const [up, down] = [new Float64Array(x.length), new Float64Array(x.length)];
    return cols.map((v) => {
      const y0 = v.map((t, i) => (t < 0 ? down[i] : up[i]));
      const y = v.map((t, i) => y0[i] + t);
      v.forEach((t, i) => { if (Number.isFinite(t)) (t < 0 ? down : up)[i] = y[i]; });
      return { x, y, y0, v, spec, ...more };
    });
  };
  // histogram(x), histogram(x, n) with n bins, and histogram(x, edges) with bins from each edge to the next, as MATLAB.
  const histogramOf = (node, name, args) => {
    const mm = M();
    if (mm.isComplex(args[0])) throw fail('complex', node, name);
    let bins = args.length > 1 ? args[1] : null;
    if (bins !== null) {
      const v = mm.isComplex(bins) || !mm.isVector(bins) ? [] : mm.values(mm.toDouble(bins));
      const rising = v.length > 1 && v.length <= 1001 && v.every((t, k) => Number.isFinite(t) && (k === 0 || t >= v[k - 1]));
      if (!rising && !(v.length === 1 && whole(v[0], 1, 1000))) throw fail('bins', node, name);
      bins = rising ? Float64Array.from(v) : v[0];
    }
    const h = A.figure.histogram(mm.values(args[0]), bins);
    if (!h) throw fail('histrange', node, name);
    const x = Float64Array.from(h.counts, (_, k) => h.edges[k] / 2 + h.edges[k + 1] / 2);
    return { x, y: h.counts, edges: h.edges, spec: { line: 'none', marker: 'none', color: null } };
  };
  // text(x, y, 'label') and text(x, y, z, 'label'): the label at each point, as MATLAB. It does not change the
  // limits of the axes, and a plot with hold off clears it.
  const textAt = (node, name, args, style) => {
    const mm = M();
    const n = args.length;
    const last = args[n - 1];
    // The text of text is text or a cell array, as MATLAB: a number alone is an error there.
    if (!mm.isChar(last) && !mm.isStr(last) && !mm.isCell(last)) throw fail('needtext', node, name);
    refuse(node, name, ...args.slice(0, n - 1));
    const at = args.slice(0, n - 1).map((v) => vectorOf(node, name, v));
    if (at.some((v) => v.length !== at[0].length)) throw fail('size', node, `${at[0].length}`, at.find((v) => v.length !== at[0].length).length);
    const [x, y, z] = at;
    return { draw: { kind: name, series: [{ x, y, ...(z && { z }), ...labelsOf(node, name, last, x.length), ...(style && { style }) }] } };
  };
  // figure, close, clf, drawnow and pause, with MATLAB's forms. The page keeps the plots, so it is the page that opens
  // and closes them: { figure: { open: n } }, with null for the first free number, { figure: { close: n } }, with null
  // for the current plot and 'all' for every plot, and { figure: { clf: true } }. The number of a plot is one double,
  // a whole number from 1 on: MATLAB R2026b takes no logical value, single or integer there (tests/matlab_refused.json).
  // Alisti stops at MAX_FIGURE, where MATLAB goes on to 2147483646. drawnow and pause(s) do nothing here: each plot is
  // drawn as it comes, and nothing waits. pause alone, which waits for a key in MATLAB, goes on too.
  const MAX_FIGURE = 999;
  const PAGE_WORDS = new Set(['figure', 'close', 'clf', 'drawnow', 'pause']);
  const pageCall = (node, ws, name, args) => {
    const mm = M();
    const v = args[0];
    if (name === 'drawnow') {
      if (args.length && !(mm.isChar(v) && wordOf(node, name, v) === 'limitrate')) throw fail('drawnow', node, name);
      return { none: true };
    }
    if (name === 'pause') {
      // One number of seconds, also below 0, a single or an integer. A logical value or a text is an error, as MATLAB.
      const s = !args.length ? 0 : mm.isTyped(v) && mm.numel(v) === 1 ? Number(v.list[0]) : typeof v === 'number' ? v : NaN;
      if (!Number.isFinite(s)) throw fail('pause', node, name);
      return { none: true };
    }
    // A new plot, and a plot that closes, leave the color map of the page.
    setMap(ws, null);
    if (name === 'clf') return { figure: { clf: true } };
    if (!args.length) return { figure: name === 'figure' ? { open: null } : { close: null } };
    if (name === 'close' && mm.isChar(v) && v.rows === 1 && mm.string(v) === 'all') return { figure: { close: 'all' } };
    if (!(typeof v === 'number' && Number.isInteger(v) && v >= 1 && v <= MAX_FIGURE)) throw fail('fignum', node, name, MAX_FIGURE);
    return { figure: name === 'figure' ? { open: v } : { close: v } };
  };
  const figureCall = (node, ws, aimed = false) => {
    const mm = M();
    const name = node.name;
    const [fewest, most] = FIGURE[name];
    // c{:} may give any number of values, so with a list the count is known only after them.
    const given = node.args.some((arg) => arg.type === 'get') ? listAll(node.args, ws) : null;
    const n = given ? given.length : node.args.length;
    const forms = name !== 'subplot' || n !== 2;
    if (n < fewest || n > most + (LINED.has(name) || WRITTEN.has(name) ? 10 : FILLED.has(name) ? 6 : name === 'boxplot' ? 4 : 0) || !forms) {
      const count = FORMS[name] || (most === Infinity ? `${fewest}+` : fewest === most ? `${fewest}` : `${fewest}_${most}`);
      throw fail('arity', node, name, count);
    }
    const raw = given || node.args.map((arg) => run(arg, ws));
    const places = own(PLOT_NO_LOGICAL, name) ? PLOT_NO_LOGICAL[name] : name === 'patch' ? [raw.length - 1] : [];
    if (places.some((k) => k < raw.length && mm.isLogical(raw[k]))) throw fail('nological', node, name);
    if (PAGE_WORDS.has(name)) return pageCall(node, ws, name, raw);
    // view takes doubles, as MATLAB: no logical value, and a single or an integer only as the one number of view(3).
    if (name === 'view' && (raw.some(mm.isLogical) || (raw.some(mm.isTyped) && !(raw.length === 1 && mm.numel(raw[0]) === 1)))) throw fail('view', node, name);
    // Plots take the numbers of single and integer values.
    const every = raw.map(plainTyped);
    if (name === 'legend') return { figure: { legend: legendOf(node, name, every) } };
    const isText = (v) => mm.isChar(v) || mm.isStr(v);
    // plots.js takes handles, cell arrays and options, and checks them.
    const plots = own(A.plots.FUNCTIONS, name) && name !== 'scatter3' && name !== 'sgtitle';
    // A label may be a cell array: labelOf reads it.
    const labelled = WRITTEN.has(name) || name === 'xline' || name === 'yline';
    if (!plots && !labelled) refuse(node, name, ...every);
    if (name === 'subplot' && n === 3 && raw.slice(0, 2).some(mm.isLogical)) throw fail('nological', node, name);
    const { args, options } = LINED.has(name) ? lineOptions(node, name, every) : { args: every, options: null };
    if (WRITTEN.has(name)) {
      const { args: said, style } = textOptions(node, name, args);
      if (said.length < fewest || said.length > most) throw fail('arity', node, name, FORMS[name] || `${fewest}`);
      if (name === 'text') return textAt(node, name, said, style);
      return { figure: { [name]: labelOf(node, name, said[0]), ...(style && { [`${name}Style`]: style }) } };
    }
    if (FILLED.has(name)) {
      const { args: data, options: look } = fillOptions(node, name, args);
      if (data.length < fewest || data.length > most) throw fail('arity', node, name, `${fewest}_${most}`);
      const series = name === 'area' ? areasOf(node, name, data) : name === 'histogram' ? [histogramOf(node, name, data)] : barsOf(node, name, data, Boolean(look && look.stacked));
      return { draw: { kind: name, series: look ? series.map((sr) => ({ ...sr, spec: { ...sr.spec, color: look.color }, ...look.more })) : series } };
    }
    if (LINED.has(name) && (args.length < fewest || args.length > most)) throw fail('arity', node, name, FORMS[name] || `${fewest}_${most}`);
    // The options go to every line of the call.
    const drawn = (series) => ({ draw: { kind: name, series: options ? series.map((sr) => ({ ...sr, spec: { ...sr.spec, ...options.spec }, ...options.more })) : series } });
    if (plots) {
      const { draw, figure } = A.plots.run(name, args, {
        bad: badOf(node), call: caller(node, ws), lower: lowerOf, color: colorOf, tones: tonesOf, columns, isVec,
        word: (v) => wordOf(node, name, v),
        drawable: (v) => { refuse(node, name, v); return drawable(node, name, v); },
        spec: (v) => { const text = wordOf(node, name, v); const spec = A.figure.lineSpec(text); if (!spec) throw fail('linespec', node, text); return spec; },
        label: (v) => linesIn(node, name, v),
        written: inLabel,
        // The function of a text such as 'x^2', in the one variable it has, or one with that name, such as 'sin'. null for a
        // text that is not one.
        formula: (word) => {
          if (/^[A-Za-z]\w*$/.test(word) && reserved(word)) return new mm.Fn({ name: word, text: `@${word}` });
          const found = new Set((word.match(/(?<![\w.])[A-Za-z]\w*(?![\w(])/g) || []).filter((w) => !['pi', 'i', 'j', 'Inf', 'inf', 'NaN', 'nan', 'eps'].includes(w)));
          if (found.size > 1 || !word.trim()) return null;
          let tree;
          try { tree = parseLine(`@(${[...found][0] || 'x'}) ${word}`); } catch { return null; }
          return tree.type === 'lambda' && !tree.quiet ? run(tree, ws) : null;
        },
        // A cell array of texts, a string array or one text, as a list down the columns.
        texts: (v) => {
          if (mm.isChar(v)) return [wordOf(node, name, v)];
          if (!mm.isCell(v) && !mm.isStr(v)) throw fail('needtext', node, name);
          const s = mm.isCell(v) ? textsOf(node, name, v) : v;
          if (s.list.includes(null)) throw fail('missing', node, name);
          return Array.from({ length: s.list.length }, (_, p) => s.list[(p % s.rows) * s.cols + Math.floor(p / s.rows)]);
        },
      });
      return draw ? drawn(draw.series) : { figure };
    }
    if (own(LIMITS, name)) return { figure: { limits: [LIMITS[name], limitsOf(node, name, args[0])] } };
    if (name === 'xline' || name === 'yline') return drawn([crossOf(node, name, args)]);
    if (PLOTS.has(name)) return drawn(linesOf(node, name, args));
    if (name === 'scatter' || name === 'scatter3') {
      // scatter(x, y) or scatter3(x, y, z), then the size of the markers, in points squared, one for all or one for each, or []
      // for the usual 36. Then their color, as [r g b] or a letter, or a value for each, which takes its color from the map. Then
      // a marker with a color and 'filled', in any order.
      const [x, y, z] = pointsOf(node, name, args.slice(0, fewest));
      const rest = args.slice(fewest);
      const bad = () => fail('scatteropt', node, name);
      const list = (v) => (mm.isComplex(v) ? null : mm.values(mm.toDouble(v)));
      const more = {};
      let color = null;
      if (rest.length && !isText(rest[0])) {
        const v = rest.shift();
        const size = list(v);
        if (!size || ![0, 1, x.length].includes(size.length) || !size.every((t) => Number.isNaN(t) || (t > 0 && t < Infinity))) throw bad();
        if (size.length) more.size = Float64Array.from(size);
        if (rest.length && !isText(rest[0])) {
          const tone = rest.shift();
          const c = list(tone);
          color = colorOf(tone);
          // One color for each point, as a matrix with three columns.
          const tints = !color && c && mm.shape(tone)[0] === x.length && mm.shape(tone)[1] === 3 && c.every((t) => t >= 0 && t <= 1);
          if (!color && !tints && (!c || !c.length || c.length !== x.length)) throw bad();
          if (!color) more[tints ? 'tints' : 'c'] = Float64Array.from(c);
          else more.tones = tonesOf('CData', tone);
        }
      }
      let mark = null;
      let filled = false;
      for (const v of rest) {
        if (!isText(v)) throw bad();
        const w = wordOf(node, name, v);
        if (w === 'filled' && !filled) { filled = true; continue; }
        if (own(COLOR_WORDS, w) && !color && !more.c && !more.tints) { color = COLOR_WORDS[w]; continue; }
        const spec = /[-:]/.test(w) || !w ? null : A.figure.lineSpec(w);
        if (!spec || mark || (spec.color && (color || more.c || more.tints))) throw bad();
        mark = spec;
      }
      const spec = { line: 'none', marker: mark && mark.marker !== 'none' ? mark.marker : 'o', color: color || (mark ? mark.color : null) };
      return { draw: { kind: name, series: [{ x, y, ...(z && { z }), spec, ...(filled && { filled }), ...more }] } };
    }
    if (name === 'plot3') return drawn(lines3Of(node, name, args));
    // stairs and stem take one pair at most, as MATLAB: (y), (x, y), and a spec after them. A matrix gives a series
    // for each column. stem draws a circle at each value unless the spec names a marker.
    if (name === 'stairs' || name === 'stem') {
      const series = linesOf(node, name, args);
      if (name === 'stem') for (const sr of series) if (sr.spec.marker === 'none') sr.spec = { ...sr.spec, marker: 'o' };
      return drawn(series);
    }
    // fill(x, y, c): the polygon through the points, closed, in color c, as MATLAB. fill(x1, y1, c1, x2, y2, c2, ...) draws one for
    // each three values.
    if (name === 'fill') {
      if (args.length % 3) throw fail('arity', node, name, '3');
      const series = [];
      for (let k = 0; k < args.length; k += 3) {
        const x = vectorOf(node, name, args[k]);
        const y = vectorOf(node, name, args[k + 1]);
        if (x.length !== y.length) throw fail('size', node, `${x.length}`, y.length);
        const c = colorOf(args[k + 2]);
        if (!c) throw fail('fillcolor', node, name);
        series.push({ x, y, spec: { line: '-', marker: 'none', color: c }, tones: tonesOf('FaceColor', args[k + 2]) });
      }
      return { draw: { kind: name, series } };
    }
    if (name === 'quiver') return drawn([quiverOf(node, name, args)]);
    if (name === 'errorbar') return drawn(errorbarsOf(node, name, args));
    if (name === 'colormap') {
      const { rows, map } = mapOf(node, name, args[0]);
      if (!aimed) setMap(ws, map);
      return { figure: { colormap: rows, exact: map && map.data }, ...(!aimed && { map }) };
    }
    // shading flat, interp or faceted: how the surfaces of the axes are colored.
    if (name === 'shading') {
      const w = wordOf(node, name, args[0]);
      if (!['flat', 'interp', 'faceted'].includes(w)) throw fail('shading', node, name);
      return { figure: { shading: w } };
    }
    if (name === 'contour' || name === 'contourf') {
      // contour(Z), contour(Z, levels), contour(X, Y, Z) and contour(X, Y, Z, levels), each with a line and a color at the end, such as
      // '--r'. With no color the lines take the one of their level.
      const lined = n > 1 && isText(args[n - 1]);
      const list = lined ? args.slice(0, -1) : args;
      if (list.length > 4) throw fail('arity', node, name, '1_5');
      const spec = A.figure.lineSpec(lined ? wordOf(node, name, args[n - 1]) : '');
      if (!spec || spec.marker !== 'none') throw fail('linespec2', node, name);
      const grid = list.length < 3 && !isText(list[0]) && !mm.numel(list[0]) ? null : surfaceOf(node, name, list.slice(0, list.length >= 3 ? 3 : 1));
      if (!grid) return { draw: { kind: name, series: [] } };
      const levels = levelsOf(node, name, grid.z, list.length % 2 ? undefined : list[list.length - 1]);
      return { draw: { kind: name, series: [{ ...grid, levels, spec }] } };
    }
    if (name === 'surf' || name === 'mesh' || name === 'imagesc') {
      const sr = name === 'imagesc' ? imageOf(node, name, args) : surfaceOf(node, name, args);
      return { draw: { kind: name, series: sr ? [sr] : [] } };
    }
    if (name === 'colorbar') {
      if (!n) return { figure: { colorbar: true } };
      const w = wordOf(node, name, args[0]);
      if (w !== 'on' && w !== 'off') throw fail('onoff', node, name);
      return { figure: { colorbar: w === 'on' } };
    }
    if (name === 'view') {
      // view(az, el), view([az el]), view(2) from above and view(3), MATLAB's default 3-D view. view([x y z]) looks from that
      // point to the center.
      const nums = args.map((v) => (isText(v) || mm.isComplex(v) || mm.isFn(v) ? null : Array.from(mm.values(mm.toDouble(v)))));
      let ae = null;
      if (n === 2 && nums.every((v) => v && v.length === 1)) ae = [nums[0][0], nums[1][0]];
      else if (n === 1 && nums[0] && nums[0].length === 2 && mm.shape(args[0])[0] === 1) ae = nums[0]; // [az el] is a row
      else if (n === 1 && nums[0] && nums[0].length === 1 && (nums[0][0] === 2 || nums[0][0] === 3)) ae = nums[0][0] === 2 ? A.figure.VIEW2 : A.figure.VIEW3;
      else if (n === 1 && nums[0] && nums[0].length === 3 && nums[0].some((t) => t !== 0)) {
        const [x, y, z] = nums[0];
        const turn = (Math.atan2(y, x) * 180) / Math.PI + 90;
        ae = [x || y ? (turn > 180 ? turn - 360 : turn) : 0, (Math.atan2(z, Math.sqrt(x * x + y * y)) * 180) / Math.PI];
      }
      if (!ae || !ae.every(Number.isFinite)) throw fail('view', node, name);
      return { figure: { view: [ae[0], ae[1]] } };
    }
    if (name === 'grid' || name === 'hold' || name === 'box') {
      if (!n) return { figure: { [name]: 'toggle' } };
      const word = wordOf(node, name, args[0]);
      const w = name === 'hold' ? word : word.toLowerCase();
      // grid minor: the lines between the ticks.
      if (name === 'grid' && w === 'minor') return { figure: { grid: 'minor' } };
      // hold all is hold on, as MATLAB.
      if (name === 'hold' && w === 'all') return { figure: { hold: true } };
      if (w !== 'on' && w !== 'off') throw fail('onoff', node, name);
      return { figure: { [name]: w === 'on' } };
    }
    if (name === 'axis') {
      // Limits, words or both, as axis([0 1 0 1], 'ij') and axis ij equal. auto may name its axes, as 'auto x'. Each is a word or a
      // list of limits, in the order given.
      const parts = args.map((v) => {
        if (isText(v)) {
          const w = wordOf(node, name, v).toLowerCase();
          if (!AXIS_WORDS.has(w) && !/^auto (?:x|y|z|xy|xz|yz)$/.test(w)) throw fail('axis', node, name);
          return w;
        }
        // [] and one number leave the axes as they are, as MATLAB.
        if (!mm.isComplex(v) && mm.numel(v) < 2 && !Array.from(mm.values(v)).some(Number.isNaN)) return null;
        // 8 values have the limits of the colors too. -Inf and Inf leave that end to the data.
        const lim = mm.isMat(v) && !mm.isComplex(v) && [4, 6, 8].includes(mm.numel(v)) ? Array.from(mm.values(v)) : null;
        if (!lim || !lim.slice(6).every(Number.isFinite) || !lim.every((t, k) => (k % 2 ? lim[k - 1] < t : !Number.isNaN(t)))) throw fail('axis', node, name);
        return lim.map((t) => (Number.isFinite(t) ? t : null));
      }).filter((v) => v !== null);
      return parts.length ? { figure: { axis: parts } } : { none: true };
    }
    // subplot(m, n, p): an m×n grid, up to 4×4, and place p counting along the rows, as MATLAB. subplot(mnp) takes them as one
    // number, such as 211, or as that text.
    const digits = n === 1 ? (isText(args[0]) ? wordOf(node, name, args[0]) : mm.numel(args[0]) === 1 && !mm.isComplex(args[0]) ? String(mm.values(args[0])[0]) : '') : '';
    const at = n === 1 ? (/^\d{3}$/.test(digits) ? Array.from(digits, Number) : [0, 0, 0])
      : args.map((v) => (isText(v) || mm.isComplex(v) || mm.numel(v) !== 1 ? 0 : mm.values(mm.toDouble(v))[0]));
    const [m, k, place] = at;
    if (!whole(m, 1, 4) || !whole(k, 1, 4) || !whole(place, 1, m * k)) throw fail('subplot', node, name);
    return { figure: { subplot: [m, k, place] } };
  };

  // rng(s): the seed of the random numbers, a whole number from 0 to 2^32 - 1, as numpy.random.seed. rng(0) and
  // rng('default') are seed 5489, as MATLAB: its rand then starts 0.8147, 0.9058, 0.1270. rng('shuffle') takes a seed from the
  // clock. s = rng gives the settings as MATLAB's struct, and rng(s) puts them back. s = rng(2) gives the ones from before.
  const rng = (node, ws, wanted = false) => {
    const mm = M();
    const g = generator(ws);
    const root = scopeOf(ws).root;
    const before = wanted ? (() => {
      const { words, gauss } = g.state();
      const state = new mm.Typed(625, 1, 'uint32', words);
      // randn makes its numbers in pairs. When the second one still waits, the last value of the state is 625 more, and
      // the number stays here, since MATLAB's state has no place for it.
      if (gauss !== null) {
        words[624] += 625;
        if (waiting.size > 1000) waiting.clear();
        waiting.set(waitKey(words), gauss);
      }
      return new mm.Struct(1, 1, ['Type', 'Seed', 'State'], [[mm.text('twister'), new mm.Typed(1, 1, 'uint32', Uint32Array.of(seeds.get(root) || 0)), state]]);
    })() : null;
    const args = listAll(node.args, ws);
    if (!args.length) return before;
    if (args.length > 2) throw fail('arity', node, 'rng', '0_2');
    const bad = (code) => { throw fail(code, node, 'rng'); };
    const word = (v) => { const w = mm.isChar(v) || mm.isStr(v) ? A.cell.wordOf(v) : null; return w === null ? null : w.toLowerCase(); };
    const start = (s) => { seeds.set(root, s); g.seed(s === 0 ? 5489 : s); return before; };
    const [s, type] = args;
    if (mm.isStruct(s) && args.length === 1) {
      const at = ['Type', 'Seed', 'State'].map((f) => s.fields.indexOf(f));
      const [kind, seed, state] = s.list.length === 1 && s.fields.length === 3 && !at.includes(-1) ? at.map((k) => s.list[0][k]) : bad('rngstate');
      const from = mm.isTyped(seed) && mm.numel(seed) === 1 ? mm.toDouble(seed) : seed;
      if (word(kind) !== 'twister' || !whole(from, 0, 2 ** 32 - 1) || !mm.isTyped(state) || state.kind !== 'uint32' || state.list.length !== 625 || !mm.isVector(state)) bad('rngstate');
      const words = Uint32Array.from(state.list);
      const paired = words[624] > 625;
      const gauss = paired ? waiting.get(waitKey(words)) : null;
      if (paired) words[624] -= 625;
      if (!(words[624] >= 1 && words[624] <= 624)) bad('rngstate');
      seeds.set(root, from);
      g.restore(words, gauss === undefined ? null : gauss);
      return before;
    }
    const w = word(s);
    if (args.length > 1 && (word(type) !== 'twister' || w === 'default' || w === 'twister')) bad('rngtype');
    if (w !== null) {
      if (w === 'default' || w === 'twister') return start(0);
      // Hundredths of a second.
      return w === 'shuffle' ? start(Math.floor(Date.now() / 10) % (2 ** 31 - 1)) : bad('rngtype');
    }
    refuse(node, 'rng', ...args.filter((v) => !mm.isTyped(v)));
    const n = mm.isTyped(s) && mm.numel(s) === 1 ? mm.toDouble(s) : s;
    if (mm.isMat(n) || !whole(n, 0, 2 ** 32 - 1)) throw fail('integer', node, 'rng');
    return start(n);
  };

  // ----- the objects of plots (handles.js) -----
  // What a statement drew or changed inside an expression, as h = plot(x) does, goes out at once, by the emit of its scope.
  const send = (ws, r) => { const { emit } = scopeOf(ws); if (emit) emit(r); };
  const act = (node, ws, r) => { drew(node, ws, r); send(ws, { ...r, quiet: true }); };
  const handleCtx = (node, ws) => ({
    F: figures(ws),
    bad: (code, text = node.name) => { throw fail(code, node, text); },
    change: (c) => act(node, ws, { figure: c }),
    open: () => act(node, ws, { figure: { open: null } }),
    colormap: () => firstMap(),
    sizes: (args) => sizeArgs(node, args).slice(0, 2),
  });
  const handleCall = (node, ws, args) => {
    const [fewest, most] = HANDLES[node.name];
    if (args.length < fewest || args.length > most) throw fail('arity', node, node.name, most === Infinity ? `${fewest}+` : fewest === most ? `${fewest}` : `${fewest}_${most}`);
    return A.handles.run(node.name, args, handleCtx(node, ws));
  };
  const isWord = (v) => M().isChar(v) || M().isStr(v);
  // The numbers MATLAB keeps for objects in an array of double, and the objects of numbers.
  const numbersOf = (ws, v) => M().tidy(new (M().Mat)(v.rows, v.cols, Float64Array.from(v.list, (ref) => A.handles.numberOf(figures(ws), ref))));
  const objectsOf = (node, ws, v) => {
    const F = figures(ws);
    const ids = isWord(v) ? null : A.handles.idsOf(F, v);
    if (!ids || ids.includes(null)) throw fail('handleassign', node, node.name);
    return M().graphics(...M().shape(v), ids.map((id) => A.handles.refOf(F, id)));
  };
  // h == g, for two arrays of objects, or one with numbers: a figure is equal to its number.
  const sameObjects = (node, ws, left, right) => {
    const F = figures(ws);
    const mm = M();
    if (mm.isFn(left) || mm.isFn(right) || mm.isCell(left) || mm.isCell(right) || [left, right].some((v) => mm.isStruct(v) && !mm.isGraphics(v))) throw fail('handleop', node, node.type);
    const plain = (v) => {
      if (mm.isGraphics(v)) return numbersOf(ws, v);
      if (!isWord(v)) return mm.toDouble(v);
      const [r, c] = mm.shape(v);
      return mm.tidy(new mm.Mat(r, c, new Float64Array(r * c).fill(NaN)));
    };
    return compare(node, plain(left), plain(right));
  };
  // h.Visible == 'on'.
  const onOffPair = (node, left, right) => {
    const [mark, text] = M().isOnOff(left) ? [left, right] : [right, left];
    const w = lowerOf(text);
    if (w !== 'on' && w !== 'off') throw fail('onoff', node, node.type);
    return [mark.data[0], w === 'on' ? 1 : 0];
  };
  // The words that give an object, as h = plot(x), and those that may take the axes first, as plot(ax, x).
  const PARTS = ['title', 'xlabel', 'ylabel', 'zlabel', 'legend', 'colorbar'];
  const LINKS = new Set(Object.keys(A.handles.WORDS).filter((name) => own(FIGURE, name) && name !== 'boxplot'));
  const FLAT = new Set(['contour', 'contourf']);
  const GIVES = new Set([...LINKS, 'xline', 'yline', 'text', ...PARTS, 'sgtitle', 'subplot', 'figure', 'clf', 'close']);
  const ALONE = new Set(['figure', 'clf', 'close', 'legend', 'colorbar']);
  const NO_AXES = new Set(['polarplot', 'sgtitle', 'figure', 'close', 'clf', 'drawnow', 'pause']);
  // The options of a plot word that its own code reads, in lower case. The others are properties of what it draws, set after it.
  const READ_HERE = (name) => (LINED.has(name) ? LINE_NAMES : WRITTEN.has(name) ? new Set(['fontsize', 'fontweight', 'color', ...(name === 'text' ? ['horizontalalignment'] : [])]) : FILLED.has(name) ? new Set(['facecolor', 'displayname']) : new Set());
  // A statement of a plot word: { r, sets }, where r is what figureCall gives and sets are the properties still to change, as
  // [name, value].
  const isAxes = (ws, v) => { const at = M().isGraphics(v) && v.list.length === 1 && figures(ws).find(v.list[0][0]); return Boolean(at) && at.kind === 'axes'; };
  const statement = (node, ws, asked = null) => {
    const mm = M();
    const { name } = node;
    let vals = asked || listAll(node.args || [], ws);
    const F = figures(ws);
    let at;
    // legend(h, names) names the lines of h.
    let picked = null;
    const pick = () => {
      if (name !== 'legend' || !vals.length || !mm.isGraphics(vals[0])) return;
      const found = mm.listF(vals[0]).map(([id]) => F.find(id));
      if (found.includes(null)) throw fail('gone', node, name);
      if (found.length === 1 && found[0].kind === 'axes' && at === undefined) return;
      if (!found.length || !found.every((v) => (v.kind === 'cross' || (v.kind === 'series' && v.o.k >= 0)) && v.a === found[0].a)) throw fail('legendneed', node, name);
      picked = found.map((v) => v.o.id);
      if (at === undefined) at = found[0].a.id;
      vals = vals.slice(1);
    };
    pick();
    if (vals.length && mm.isGraphics(vals[0])) {
      const [first] = vals;
      if (first.list.length !== 1 && name !== 'close') throw fail('axesneed', node, name);
      const found = first.list.map(([id]) => F.find(id));
      if (found.includes(null)) throw fail('gone', node, name);
      if (['figure', 'close', 'clf'].includes(name)) {
        if (vals.length > 1 || found.some(({ kind }) => kind !== 'figure')) throw fail('figneed', node, name);
        if (name === 'clf') return { r: { figure: { clf: true, of: first.list[0][0] } }, sets: [] };
        vals = [found[0].f.n];
      } else {
        if (found[0].kind !== 'axes' || NO_AXES.has(name)) throw fail('axesneed', node, name);
        if (name === 'subplot' && vals.length === 1) return { r: { figure: { turn: first.list[0][0] } }, sets: [] };
        if (name === 'subplot') throw fail('axesneed', node, name);
        [at] = first.list[0];
        vals = vals.slice(1);
        pick();
      }
    }
    const sets = [];
    // stem(x, 'filled') fills the marks with the color of the line.
    if (name === 'stem') {
      const k = vals.findIndex((v) => lowerOf(v) === 'filled');
      if (k > 0) { vals = [...vals.slice(0, k), ...vals.slice(k + 1)]; sets.push(['MarkerFaceColor', mm.text('auto')]); }
    }
    const kind = name === 'figure' ? 'figure' : A.handles.WORDS[name];
    if (kind) {
      // The pairs at the end whose names are properties.
      let k = vals.length;
      // A name in a legend may be any word, such as Tag, so only these are options there.
      const takes = (w) => { const key = A.handles.nameIn(kind, w || ''); return Boolean(key) && (name !== 'legend' || ['Location', 'Orientation', 'FontSize'].includes(key)); };
      while (k > 1 && isWord(vals[k - 2]) && takes(A.handles.wordOf(vals[k - 2]))) k -= 2;
      const here = READ_HERE(name);
      const rest = [];
      for (let i = k; i < vals.length; i += 2) {
        const w = A.handles.wordOf(vals[i]);
        if (here.has(w.toLowerCase())) rest.push(vals[i], vals[i + 1]);
        else sets.push([A.handles.nameIn(kind, w), vals[i + 1]]);
      }
      vals = [...vals.slice(0, k), ...rest];
      if (name === 'figure' && k > 1) throw fail('noprop', node, A.handles.wordOf(vals[k - 2]) || name);
      // A number and pairs together are an error in MATLAB too.
      if (name === 'figure' && k === 1 && sets.length) throw fail('arity', node, name, '0_1');
    }
    const r = figureCall({ ...node, args: vals.map((value) => ({ type: 'value', value, pos: node.pos })) }, ws, at !== undefined);
    // legend('off', 'Location', 'best'): no legend stays to take the option.
    if (sets.length && r.figure && (r.figure.legend === null || r.figure.colorbar === false)) throw fail(name === 'legend' ? 'legendopt' : 'onoff', node, name);
    if (picked) r.figure = { ...r.figure, picked };
    if (at !== undefined) for (const part of ['draw', 'figure']) if (r[part]) r[part] = { at, ...r[part] };
    return { r, sets };
  };
  // The ids of what a statement of name drew or made.
  const madeBy = (ws, name, r) => {
    const F = figures(ws);
    if (r.draw) return [...F.last];
    const f = F.figs.get(F.current);
    if (name === 'figure' || name === 'clf') return [f.id];
    if (name === 'sgtitle') return [f.sub];
    const at = r.figure && r.figure.at;
    const a = at === undefined ? f.axes.get(f.place) : F.find(at).a;
    return [PARTS.includes(name) ? a.heads[name === 'ylabel' && a.yy && a.side === 'right' ? 'yright' : name] : a.id];
  };
  const setMade = (node, ws, r, sets) => {
    const ids = madeBy(ws, node.name, r);
    for (const id of ids) for (const [key, v] of sets) A.handles.set(handleCtx(node, ws), id, key, v);
    return ids;
  };
  // A plot word alone on its line.
  const plotted = (node, ws, quiet) => {
    const { r, sets } = statement(node, ws);
    drew(node, ws, r);
    if (!sets.length) return { ...r, quiet };
    send(ws, { ...r, quiet });
    setMade(node, ws, r, sets);
    return { none: true, quiet };
  };
  // The values of a plot word: the object of each line, bar, text and so on, as a column, or as a row for bar, area and pie. contour
  // and contourf give the contour matrix before their object.
  const given = (node, ws) => {
    const { name } = node;
    const { r, sets } = statement(node, ws);
    if (r.none || (name === 'legend' && !r.figure.legend) || (name === 'colorbar' && !r.figure.colorbar)) throw fail('noval', node, name);
    act(node, ws, r);
    if (name === 'close') return [1];
    // contour([]) draws nothing, and its matrix is empty.
    if (FLAT.has(name) && !r.draw.series.length) return [new (M().Mat)(2, 0, new Float64Array(0))];
    const ids = setMade(node, ws, r, sets);
    const object = A.handles.valueOf(figures(ws), ids, ['bar', 'barh', 'area', 'pie'].includes(name));
    return FLAT.has(name) ? [A.handles.get(handleCtx(node, ws), ids[0], 'ContourMatrix'), object] : [object];
  };

  // Runs one line in a workspace (workspace.js). An expression goes to ans; name = expr goes to name.
  // Returns { name, value, quiet }, { draw, quiet } for plot(...) and the other plots, { parts, quiet } for bode, a list of them, { figure, quiet } for title,
  // legend, hold and the other figure statements, { none: true, quiet } for rng(...),
  // { disp: value, quiet } for disp(x), { print: text, quiet } for fprintf(...), { acts: [...], quiet } for what the
  // calls of arrayfun(@(k) disp(k), 1:3) did, each as execute gives it, { none: true, quiet } for delete(h), or
  // { outputs: [{ name, value }], quiet } for [a, b] = f(...), without the outputs skipped with ~.
  // quiet: the line ends with ;. Throws AlistiError, and then the workspace does not change.
  const parseLine = (text) => A.syntax.parse(A.syntax.command(text));
  const evaluate = (text, ws) => execute(parseLine(text), ws);
  // Runs the tree of one statement, as evaluate does with its text.
  const execute = (tree, ws) => {
    const scope = scopeOf(ws);
    if (scope.emit) return perform(tree, ws);
    // No program runs, so what goes out comes in acts, before the result.
    const acts = [];
    scopes.set(ws, { ...scope, emit: (r) => acts.push(r) });
    try {
      const r = perform(tree, ws);
      return acts.length ? { acts: [...acts, ...(r.none ? [] : [r])], quiet: r.quiet } : r;
    } finally {
      scopes.set(ws, scope);
    }
  };
  const perform = (tree, ws) => {
    // Alone on a line, or with no output, ode45 plots in MATLAB. Alisti asks for an output.
    if (tree.type === 'call' && (tree.name === 'ode45' || tree.name === 'ode23') && !ws.has(tree.name) && !userFn(ws, tree.name)) throw fail('ode45out', tree, tree.name);
    const quiet = Boolean(tree.quiet);
    const { functions: F, constants: C } = A.functions;
    const readonly = (name) => reserved(name) || own(C, name);
    // hold and grid alone switch, as MATLAB. colormap() alone gives the map.
    const alone = tree.type === 'name' && ['hold', 'grid', 'box', 'colorbar', 'legend', 'figure', 'close', 'clf', 'drawnow', 'pause'].includes(tree.name);
    // So do xlim, axis and the others that read, with no value, and xlim('mode').
    const asks = tree.name === 'colormap' && tree.type === 'call' && !tree.args.length;
    if ((tree.type === 'call' || tree.type === 'name') && READS.has(tree.name) && !ws.has(tree.name) && !userFn(ws, tree.name)) {
      const told = reads(tree, ws);
      if (told) {
        keep(tree, ws, 'ans', told[0]);
        return { name: 'ans', value: told[0], quiet };
      }
    }
    if ((tree.type === 'call' || alone) && !asks && own(FIGURE, tree.name) && !ws.has(tree.name) && !userFn(ws, tree.name)) return plotted(alone ? { ...tree, args: [] } : tree, ws, quiet);
    // set and delete give no value. axes(a) and cla alone show none.
    if ((tree.type === 'call' || tree.type === 'name') && ['set', 'delete', 'axes', 'cla', 'linkaxes', 'clabel'].includes(tree.name) && !ws.has(tree.name) && !userFn(ws, tree.name)) {
      handleCall(tree, ws, listAll(tree.args || [], ws));
      return { none: true, quiet };
    }
    // plotmf and gensurf alone on a line draw. With outputs they give the points.
    if (tree.type === 'call' && A.fuzzy.PLOTS.has(tree.name) && !ws.has(tree.name) && !userFn(ws, tree.name)) return drew(tree, ws, { ...A.fuzzy.plot(tree.name, valuesOf(tree, ws, 1, true).args, badOf(tree)), quiet });
    // step, bode and the like draw too. With outputs, step(G) gives the values.
    if (tree.type === 'call' && A.control.PLOTS.has(tree.name) && !ws.has(tree.name) && !userFn(ws, tree.name)) return drew(tree, ws, { ...A.control.plot(tree.name, valuesOf(tree, ws, 1, true).args, badOf(tree)), quiet });
    // disp(x) shows x without its name; fprintf(fmt, ...) writes text. Neither gives a value.
    if (tree.type === 'call' && (tree.name === 'disp' || tree.name === 'fprintf') && !ws.has(tree.name) && !userFn(ws, tree.name)) {
      let args = values(tree, ws);
      if (tree.name === 'disp') return { disp: args[0], quiet };
      // fprintf(1, fmt, ...) writes to the screen, as MATLAB, and so does fprintf(2, ...), which MATLAB shows in the
      // color of an error. Alisti has no files, so any other number is an error.
      if (args.length > 1 && typeof args[0] === 'number') {
        if (args[0] !== 1 && args[0] !== 2) throw fail('fid', tree, tree.name);
        args = args.slice(1);
      }
      const out = textCall(tree, args);
      return { print: M().isStr(out) ? out.list[0] : M().string(out), quiet };
    }
    // error, warning, toc and the like alone on a line.
    if ((tree.type === 'call' || tree.type === 'name') && A.language.ALONE.has(tree.name) && !ws.has(tree.name) && !userFn(ws, tree.name)) {
      const call = { ...tree, type: 'call', args: tree.args || [] };
      return { ...A.language.act(tree.name, values(call, ws), languageCall(call, ws)), quiet };
    }
    // A function of the script, alone on its line: its first output goes to ans; with none, nothing is shown.
    if ((tree.type === 'call' || tree.type === 'name') && userFn(ws, tree.name) && !ws.has(tree.name)) {
      const outs = scopeOf(ws).invoke(tree.name, listAll(tree.args || [], ws), 0, tree, ws);
      if (!outs.length) return { none: true, quiet };
      keep(tree, ws, 'ans', outs[0]);
      return { name: 'ans', value: outs[0], quiet };
    }
    // eval alone on its line, in a handle or in a statement that no program runs: what its lines do goes out one by one.
    if (isEval(tree, ws)) {
      const { evals, emit } = scopeOf(ws);
      if (evals) evals(tree, ws);
      else A.program.evals(tree, ws, emit);
      return { none: true, quiet };
    }
    // A handle alone on its line, and cellfun, arrayfun, structfun or feval: a call for no output. What it does is
    // given as it is, { acts, quiet } for a list of them, and a value goes to ans.
    const handled = tree.type === 'call' && ws.has(tree.name) && M().isFn(ws.get(tree.name));
    if (handled || (tree.type === 'call' && CALLERS.has(tree.name) && !ws.has(tree.name) && !userFn(ws, tree.name))) {
      const r = handled ? doFn(ws.get(tree.name), tree, ws, listAll(tree.args, ws)) : doCaller(tree, ws);
      if (!('value' in r)) return { ...r, quiet };
      keep(tree, ws, 'ans', r.value);
      return { name: 'ans', value: r.value, quiet };
    }
    if (tree.type === 'call' && tree.name === 'rng' && tree.args.length) {
      rng(tree, ws);
      return { none: true, quiet };
    }
    if (tree.type === 'multi') {
      for (const t of tree.targets) if (t && readonly(t.name)) throw fail('readonly', t, t.name);
      // In [k, c{k}] = f(a) MATLAB takes the old k for a cell or a field, and in [k, x(k)] = f(a) the new one.
      const targets = tree.targets.flatMap((t, item) => unfold(t, ws).map((q) => q && { ...q, item }));
      const count = targets.length;
      const from = tree.value.type === 'name' && count > 1 && !ws.has(tree.value.name) ? { ...tree.value, type: 'call', args: [] } : tree.value;
      const lone = from.type !== 'call' && from.type !== 'get';
      if (lone && count !== 1) throw fail('multi', from);
      const values = lone ? [run(from, ws)] : from.type === 'call' ? results(from, ws, Math.max(count, 1)) : reach(from, ws, count);
      if (from.type === 'get' && values.length < count) throw fail('listfew', from, from.name, values.length);
      // From left to right, as MATLAB: in [k, x(k)] = f(a) the index is the new k, and an error leaves the ones before it set.
      const shown = new Map();
      targets.forEach((t, i) => {
        if (!t) return;
        const old = ws.has(t.name) ? ws.get(t.name) : null;
        const value = t.type === 'name' ? values[i] : t.type === 'call' ? assign(t, ws, values[i], old) : put(t, old, t.steps, ws, values[i], t.name);
        keep(t, ws, t.name, value);
        shown.set(t.item, t.name);
      });
      // Each item on the left shows its variable once, as it is at the end, as MATLAB: c{1:2} once, and [m, m(2)] twice.
      return { outputs: Array.from(shown.values(), (name) => ({ name, value: ws.get(name) })), quiet };
    }
    // c{:} and s.a of a struct array, alone on a line: each value goes to ans in turn, as MATLAB.
    if (tree.type === 'get') {
      const list = reach(tree, ws, 1);
      if (!list.length) return { none: true, quiet };
      keep(tree, ws, 'ans', list[list.length - 1]);
      if (list.length === 1) return { name: 'ans', value: list[0], quiet };
      return { outputs: list.map((value) => ({ name: 'ans', value })), quiet };
    }
    if (tree.type === 'set' || tree.type === 'setindex' || tree.type === 'setget') {
      if (readonly(tree.name)) throw fail('readonly', tree, tree.name);
      const rhs = (tree.type === 'setindex' || (tree.type === 'setget' && tree.steps[tree.steps.length - 1].kind === '()')) && emptyLiteral(tree.value)
        || firstOf(tree.value, ws);
      // x(k) = v with one number at one place that x has: the number goes to its place in memory. With ; the value of
      // x is read only if something asks for it.
      const at = tree.type === 'setindex' && typeof rhs === 'number' && ws.has(tree.name) ? onePlace(tree, ws, tree.name) : undefined;
      if (at !== undefined) {
        ws.put(tree.name, at, rhs);
        return quiet ? { name: tree.name, get value() { return ws.get(tree.name); }, quiet } : { name: tree.name, value: ws.get(tree.name), quiet };
      }
      const old = tree.type !== 'set' && ws.has(tree.name) ? ws.get(tree.name) : null;
      const value = tree.type === 'set' ? rhs : tree.type === 'setindex' ? assign(tree, ws, rhs, old)
        : put(tree, old, tree.steps, ws, rhs, tree.name);
      keep(tree, ws, tree.name, value);
      return { name: tree.name, value, quiet };
    }
    // A variable alone shows with its name and leaves ans as it is, as in MATLAB.
    if (tree.type === 'name' && ws.has(tree.name)) return { name: tree.name, value: ws.get(tree.name), quiet };
    const value = run(tree, ws);
    keep(tree, ws, 'ans', value);
    return { name: 'ans', value, quiet };
  };

  A.engine = {
    evaluate, parseLine, execute, isEval, evalTexts, evalParse, setMap, figures, condition, chosen, matches, loop, bind, child, value: (tree, ws) => run(tree, ws), SPECIAL, DATA, TEXT,
    readonly: (name) => reserved(name) || own(A.functions.constants, name),
    FIGURE, LOGIC, NUMERIC, COMPLEX, ARRAY, BITS, CELLS, STRINGS, FUZZY, NUMBERS, SOLVE, INTERP, SETS, LANGUAGE, STATS, SIGNAL, CONTROL, OPTIM, SCHUR, PATTERN, TYPES, HELPERS, UNITS: [...UNITS], BARE, enter, counted, variadic, KEYWORDS: ['try', 'catch', 'if', 'elseif', 'else', 'end', 'for', 'while', 'break', 'continue', 'function', 'return', 'switch', 'case', 'otherwise'],
  };
})(globalThis.Alisti = globalThis.Alisti || {});
