/*
  Alisti Matrix

  Copyright (c) 2026, Augusto Damasceno.
  All rights reserved.

  SPDX-License-Identifier: BSD-2-Clause
*/
/* Matrices of float64, as 2-D NumPy arrays. A value in Alisti is a number or a Mat.
 * As in MATLAB, every array has two dimensions: [1 2 3] is 1×3, [1; 2] is 2×1 and [] is 0×0. A 1×1 matrix is a
 * number. Values are kept row by row (C order, as NumPy). Indexing with one subscript counts down the columns, as
 * MATLAB does, so A(2) of [1 2; 3 4] is 3.
 * Text in single quotes is a char array, as in MATLAB: a Mat with char set, whose values are the UTF-16 code units
 * of its letters. 'abc' is 1×3. A char stays a Mat even when it is 1×1, so 'a' is not the number 97.
 * A logical array, as MATLAB's logical and NumPy's bool, is a Mat with logical set and values 0 and 1. It also stays a
 * Mat when it is 1×1. Arithmetic takes it as numbers; index, join, transpose, reshape and repmat keep it logical.
 * Text in double quotes is a string array, as in MATLAB: a Str of rows×cols whole strings, row by row. "abc" is 1×1.
 * A place with no string yet is null, MATLAB's <missing>. Str goes through the same index, join and shape code as
 * numbers: places() numbers its strings 1, 2, 3..., the numbers move, and fromPlaces() puts the strings back.
 * Tests: alisti/tests/matrix.test.js and test_matrix.py. */
(function (A) {
  'use strict';
  // Most values one matrix may hold: 8 MB of memory.
  const MAX = 1000000;
  // Most multiply-adds in one matrix product.
  const WORK = 50000000;

  class Mat {
    constructor(rows, cols, data = new Float64Array(rows * cols), char = false, logical = false) {
      this.rows = rows;
      this.cols = cols;
      this.data = data;
      this.char = char;
      this.logical = logical;
    }
  }
  class Str {
    constructor(rows, cols, list) {
      this.rows = rows;
      this.cols = cols;
      this.list = list;
    }
  }
  // A function handle, as MATLAB's: @(x) body with the variables it uses, kept when it was made, or @name.
  class Fn {
    constructor({ params = [], body = null, captured = new Map(), text, name = null }) {
      this.params = params;
      this.body = body;
      this.captured = captured;
      this.text = text;
      this.name = name;
    }
  }
  const isFn = (v) => v instanceof Fn;
  // A value as plain data, to post to a Web Worker or back: classes do not cross, so unpack builds them again. A
  // number stays a number. The data of a matrix is copied as it is, every bit.
  const pack = (v) => {
    if (v instanceof Mat) return { mat: [v.rows, v.cols, v.data, v.char, v.logical] };
    if (v instanceof Str) return { str: [v.rows, v.cols, v.list] };
    if (v instanceof Fn) return { fn: { ...v, captured: [...v.captured].map(([k, x]) => [k, pack(x)]) } };
    return v;
  };
  const unpack = (o) => {
    if (!o || typeof o !== 'object') return o;
    if (o.mat) return new Mat(...o.mat);
    if (o.str) return new Str(...o.str);
    return new Fn({ ...o.fn, captured: new Map(o.fn.captured.map(([k, x]) => [k, unpack(x)])) });
  };
  const isMat = (v) => v instanceof Mat;
  const isStr = (v) => v instanceof Str;
  // "text" as a 1×1 string array.
  const str = (s) => new Str(1, 1, [s]);
  // The strings of v as numbers from first + 1, in the same shape: a 1×1 one is a number, as any 1×1 matrix.
  const places = (v, first = 0) => tidy(new Mat(v.rows, v.cols, Float64Array.from(v.list, (_, i) => first + i + 1)));
  // Numbers from places() back to strings of list; 0, a place filled in by growing, is <missing> (null).
  const fromPlaces = (v, list) => {
    if (!isMat(v)) return new Str(1, 1, [v ? list[v - 1] : null]);
    return new Str(v.rows, v.cols, Array.from(v.data, (k) => (k ? list[k - 1] : null)));
  };
  const isChar = (v) => v instanceof Mat && v.char;
  // v as a char array: a number becomes 1×1.
  const toChar = (v) => (isMat(v) ? (v.char ? v : new Mat(v.rows, v.cols, v.data, true)) : new Mat(1, 1, Float64Array.of(v), true));
  const isLogical = (v) => v instanceof Mat && v.logical;
  // v as numbers: a char array becomes its codes, as MATLAB's double, and a logical array its 0 and 1.
  const toDouble = (v) => (isChar(v) || isLogical(v) ? tidy(new Mat(v.rows, v.cols, v.data)) : v);
  // v as a logical array: 1 where v is not 0, as numpy.array(v, dtype=bool). 'nan' if v holds NaN, which MATLAB
  // cannot make logical.
  const toLogical = (v) => {
    if (isLogical(v)) return v;
    const d = values(v);
    if (d.some(Number.isNaN)) return 'nan';
    const [r, c] = shape(v);
    return new Mat(r, c, Float64Array.from(d, (x) => (x !== 0 ? 1 : 0)), false, true);
  };
  // out with the kind of v: text stays text, logical stays logical.
  const like = (v, out) => (isChar(v) ? toChar(out) : isLogical(v) ? toLogical(out) : out);
  // 'text' as a 1×n char array.
  // The UTF-16 code units of s. Not Float64Array.from(s), which walks code points: an emoji is two units.
  const codes = (s) => Float64Array.from({ length: s.length }, (_, i) => s.charCodeAt(i));
  const text = (s) => new Mat(s.length ? 1 : 0, s.length, codes(s), true);
  // The text of a char array, row by row.
  const string = (v) => {
    const d = values(v);
    let s = '';
    for (let i = 0; i < d.length; i += 8192) s += String.fromCharCode(...d.subarray(i, i + 8192));
    return s;
  };
  const shape = (v) => (isMat(v) || isStr(v) ? [v.rows, v.cols] : [1, 1]);
  const numel = (v) => (isMat(v) ? v.data.length : isStr(v) ? v.list.length : 1);
  // A row, a column, or a number. [] is not a vector.
  const isVector = (v) => !isMat(v) || v.rows === 1 || v.cols === 1;
  // The values row by row.
  const values = (v) => (isMat(v) ? v.data : Float64Array.of(v));
  // A 1×1 matrix becomes its number. A char or logical array stays as it is.
  const tidy = (v) => (isMat(v) && !v.char && !v.logical && v.rows === 1 && v.cols === 1 ? v.data[0] : v);
  const row = (data) => tidy(new Mat(1, data.length, data));
  const empty = () => new Mat(0, 0);
  // The value at row i, column j, from 0.
  const get = (v, i, j) => (isMat(v) ? v.data[i * v.cols + j] : v);
  // The value p (from 0) counting down the columns, as MATLAB's linear index.
  const getF = (v, p) => (isMat(v) ? v.data[(p % v.rows) * v.cols + Math.floor(p / v.rows)] : v);
  // All values counting down the columns, as numpy.ndarray.flatten('F').
  const valuesF = (v) => {
    const n = numel(v);
    const out = new Float64Array(n);
    for (let p = 0; p < n; p++) out[p] = getF(v, p);
    return out;
  };
  // A rows×cols matrix from values counting down the columns, as numpy.reshape(..., order='F').
  const fromF = (rows, cols, data) => {
    const out = new Mat(rows, cols);
    for (let p = 0; p < data.length; p++) out.data[(p % rows) * cols + Math.floor(p / rows)] = data[p];
    return tidy(out);
  };

  // [a b c]: side by side (horzcat). Empty values are left out, as MATLAB does with []. The rest need the same number
  // of rows. Returns the matrix, or the error code: 'concat' or 'big'.
  const hcat = (items) => {
    const parts = items.filter((v) => numel(v) > 0);
    if (!parts.length) return empty();
    const r = shape(parts[0])[0];
    if (parts.some((v) => shape(v)[0] !== r)) return 'concat';
    const c = parts.reduce((sum, v) => sum + shape(v)[1], 0);
    if (r * c > MAX) return 'big';
    const out = new Mat(r, c);
    let at = 0;
    for (const v of parts) {
      const vc = shape(v)[1];
      for (let i = 0; i < r; i++) for (let j = 0; j < vc; j++) out.data[i * c + at + j] = get(v, i, j);
      at += vc;
    }
    return out;
  };
  // [a; b]: one under the other (vertcat), with the same number of columns.
  const vcat = (items) => {
    const parts = items.filter((v) => numel(v) > 0);
    if (!parts.length) return empty();
    const c = shape(parts[0])[1];
    if (parts.some((v) => shape(v)[1] !== c)) return 'concat';
    const r = parts.reduce((sum, v) => sum + shape(v)[0], 0);
    if (r * c > MAX) return 'big';
    const out = new Mat(r, c);
    let at = 0;
    for (const v of parts) {
      out.data.set(values(v), at);
      at += numel(v);
    }
    return out;
  };
  // [a b; c d]: each row side by side, then the rows one under the other, as numpy.block.
  // If any piece is text, so is the result, as in MATLAB: ['a' 66] is 'aB'. Then each number must be a whole code
  // from 0 to 65535, or the result is the error 'charcode'. A logical piece in text is its code, 0 or 1.
  const concat = (rows) => {
    const pieces = rows.flat();
    if (pieces.some(isChar)) {
      const ok = (x) => Number.isInteger(x) && x >= 0 && x <= 65535;
      if (pieces.some((v) => !isChar(v) && !values(v).every(ok))) return 'charcode';
      const v = concat(rows.map((items) => items.map(toDouble)));
      return typeof v === 'string' ? v : toChar(v);
    }
    // Only logical pieces give a logical array; with numbers, the result is numbers, as MATLAB. [] does not count.
    const full = pieces.filter((v) => numel(v) > 0);
    if (full.length && full.every(isLogical)) {
      const v = concat(rows.map((items) => items.map(toDouble)));
      return typeof v === 'string' ? v : toLogical(v);
    }
    const done = [];
    for (const items of rows) {
      const h = hcat(items);
      if (typeof h === 'string') return h;
      done.push(h);
    }
    const v = vcat(done);
    return typeof v === 'string' ? v : tidy(v);
  };

  // f on each value, as a NumPy ufunc.
  const map1 = (f, v) => (isMat(v) ? new Mat(v.rows, v.cols, v.data.map((x) => f(x))) : f(v));
  // f on each pair of values, with NumPy broadcasting (MATLAB's implicit expansion): each size must be the same, or
  // 1 on one side. A row and a column give a matrix. Returns null if the sizes do not fit, 'big' past MAX.
  const map2 = (f, a, b) => {
    if (!isMat(a) && !isMat(b)) return f(a, b);
    const [ar, ac] = shape(a);
    const [br, bc] = shape(b);
    const dim = (x, y) => (x === y ? x : x === 1 ? y : y === 1 ? x : -1);
    const r = dim(ar, br);
    const c = dim(ac, bc);
    if (r < 0 || c < 0) return null;
    if (r * c > MAX) return 'big';
    const out = new Mat(r, c);
    for (let i = 0; i < r; i++) {
      for (let j = 0; j < c; j++) {
        out.data[i * c + j] = f(get(a, ar === 1 ? 0 : i, ac === 1 ? 0 : j), get(b, br === 1 ? 0 : i, bc === 1 ? 0 : j));
      }
    }
    return tidy(out);
  };

  // A' : rows become columns.
  const transpose = (v) => {
    if (!isMat(v)) return v;
    const out = new Mat(v.cols, v.rows, undefined, v.char, v.logical);
    for (let i = 0; i < v.rows; i++) for (let j = 0; j < v.cols; j++) out.data[j * v.rows + i] = v.data[i * v.cols + j];
    return out;
  };

  // Each value of a matrix product is a dot product. NumPy sends it to BLAS, whose order of sums and use of FMA
  // depend on the machine, so its last bit cannot be repeated. Alisti uses Dot2 (Ogita, Rump and Oishi, "Accurate
  // sum and dot product", SIAM J. Sci. Comput. 26(6), 2005): the sum and each product keep their rounding error
  // (TwoSum, and TwoProduct with Veltkamp's split), and the errors are added at the end. The result is as accurate as
  // if computed in twice the precision, then rounded: within 1 ULP of the exact value unless the sum cancels almost
  // completely. test_matrix.py checks it against the exact value, and AUDIT.md lists where NumPy differs.
  const SPLIT = 134217729; // 2^27 + 1
  const twoProduct = (a, b) => {
    const p = a * b;
    const ca = SPLIT * a;
    const ah = ca - (ca - a);
    const al = a - ah;
    const cb = SPLIT * b;
    const bh = cb - (cb - b);
    const bl = b - bh;
    const e = ((ah * bh - p) + ah * bl + al * bh) + al * bl;
    // Past 2^996 the split overflows: keep the product alone.
    return Number.isFinite(e) ? e : 0;
  };
  const dot = (a, b, i, j, n) => {
    let s = 0;
    let c = 0;
    for (let k = 0; k < n; k++) {
      const x = a.data[i * n + k];
      const y = b.data[k * b.cols + j];
      const p = x * y;
      const t = s + p;
      const z = t - s;
      c += ((s - (t - z)) + (p - z)) + twoProduct(x, y);
      s = t;
    }
    // With infinity or NaN the error terms mean nothing: the plain sum, in order, is the answer.
    return Number.isFinite(s) ? s + c : s;
  };
  // Dot2 of two lists of numbers, as dot does for a row and a column: conv and norm use it.
  const dot2 = (xs, ys) => {
    let s = 0;
    let c = 0;
    for (let k = 0; k < xs.length; k++) {
      const x = xs[k];
      const y = ys[k];
      const p = x * y;
      const t = s + p;
      const z = t - s;
      c += ((s - (t - z)) + (p - z)) + twoProduct(x, y);
      s = t;
    }
    return Number.isFinite(s) ? s + c : s;
  };
  // A * B for two matrices. null if A has not as many columns as B has rows, 'big' if too large.
  const matmul = (a, b) => {
    if (a.cols !== b.rows) return null;
    if (a.rows * b.cols > MAX || a.rows * b.cols * a.cols > WORK) return 'big';
    const out = new Mat(a.rows, b.cols);
    for (let i = 0; i < a.rows; i++) for (let j = 0; j < b.cols; j++) out.data[i * b.cols + j] = dot(a, b, i, j, a.cols);
    return tidy(out);
  };

  // a:s:b, MATLAB's interface with NumPy's values. The count is floor((b - a) / s) + 1, with room for the rounding
  // of the division (q times 1 + 2^-50), so 0:0.1:0.3 has 4 values as in MATLAB. The values are those of
  // numpy.arange (numpy/_core/src/multiarray/ctors.c, v2.5.5): a, then a + s, then a + i * ((a + s) - a).
  // MATLAB computes them from both ends, so its last value may differ in the last bit.
  // The values of a:s:b one at a time, for a for loop that need not hold them all: { n, at(i) }. 'range' if a value
  // is not finite, 'big' if there is no end.
  const steps = (a, s, b) => {
    if (!Number.isFinite(a) || !Number.isFinite(s) || !Number.isFinite(b)) return 'range';
    const q = s === 0 ? -Infinity : (b - a) / s;
    if (q === Infinity) return 'big';
    const n = q === -Infinity ? 0 : Math.max(0, Math.floor(q * (1 + 2 ** -50)) + 1);
    const delta = (a + s) - a;
    return { n, at: (i) => (i === 0 ? a : i === 1 ? a + s : a + i * delta) };
  };
  // Returns a row, 'range' if a value is not finite, or 'big'.
  const colon = (a, s, b) => {
    const seq = steps(a, s, b);
    if (typeof seq === 'string') return seq;
    if (seq.n > MAX) return 'big';
    if (!seq.n) return new Mat(1, 0);
    return row(Float64Array.from({ length: seq.n }, (_, i) => seq.at(i)));
  };

  // linspace(a, b, n): n values from a to b, evenly spaced. MATLAB's default n is 100.
  // Same steps as numpy.linspace (numpy/_core/function_base.py, v2.5.5): step = (b - a) / (n - 1), the value
  // i is i * step + a, and the last one is b itself. When step is 0 (subnormal ranges), it is i / (n - 1) * (b - a).
  // n = 1 gives a, as NumPy. MATLAB gives b there: Alisti follows NumPy.
  const linspace = (a, b, n = 100) => {
    const y = new Float64Array(n);
    const div = n - 1;
    const delta = b - a;
    if (div > 0) {
      const step = delta / div;
      for (let i = 0; i < n; i++) y[i] = step === 0 ? (i / div) * delta : i * step;
    } else {
      for (let i = 0; i < n; i++) y[i] = i * delta;
    }
    for (let i = 0; i < n; i++) y[i] += a;
    if (n > 1) y[n - 1] = b;
    return row(y);
  };

  // zeros, ones and eye: rows×cols.
  const filled = (rows, cols, x) => tidy(new Mat(rows, cols, new Float64Array(rows * cols).fill(x)));
  const eye = (rows, cols) => {
    const out = new Mat(rows, cols);
    for (let i = 0; i < Math.min(rows, cols); i++) out.data[i * cols + i] = 1;
    return tidy(out);
  };
  // reshape(A, m, n): the values counting down the columns, as MATLAB and numpy.reshape(A, (m, n), order='F').
  const reshape = (v, rows, cols) => {
    return like(v, fromF(rows, cols, valuesF(v)));
  };
  // repmat(A, m, n): A m times down and n times across, as numpy.tile.
  const repmat = (v, m, n) => {
    const [r, c] = shape(v);
    const out = new Mat(r * m, c * n, undefined, isChar(v), isLogical(v));
    for (let i = 0; i < r * m; i++) for (let j = 0; j < c * n; j++) out.data[i * c * n + j] = get(v, i % r, j % c);
    return tidy(out);
  };

  A.matrix = {
    MAX, WORK, Mat, Str, Fn, isFn, pack, unpack, dot2, steps, isMat, isStr, str, places, fromPlaces, isChar, toChar, toDouble, isLogical, toLogical, like, codes, text, string, shape, numel, isVector, values, tidy, row, empty, get, getF, valuesF, fromF,
    hcat, vcat, concat, map1, map2, transpose, matmul, colon, linspace, filled, eye, reshape, repmat,
  };
})(globalThis.Alisti = globalThis.Alisti || {});
