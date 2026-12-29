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
 * A complex array, as MATLAB's and NumPy's complex128, is a Mat with imag set: the imaginary parts beside the real
 * ones in data. It stays a Mat when it is 1×1, so 2i is not a number. Its values move through the same code as numbers:
 * numbered() gives each place its number, the numbers move, and gather() takes the values back.
 * As in MATLAB, a result whose imaginary parts are all 0 becomes real (narrow), but an index or a join keeps it
 * complex. complex(a, b) makes a complex value even when b is 0.
 * A cell array, as MATLAB's, is a Cell of rows×cols values of any kind, row by row in list, as a NumPy object array.
 * A struct array is a Struct: fields, the names in order, and list, one array for each struct, row by row, with its
 * value of each field, as a NumPy structured array whose fields are objects. A single struct is 1×1. Both move through
 * index, join and shape code as strings do, by places() and fromPlaces(). A place with no value yet holds [].
 * An array of single or integer values, as MATLAB's single and int8 to uint64 and NumPy's float32 and int8 to uint64, is a
 * Typed: kind, its class, and list, the values row by row in the typed array of that class (LISTS), each in its real
 * width. It stays a Typed when it is 1×1, so int8(5) is not the number 5. It moves by places() and fromPlaces() too.
 * Its arithmetic is in types.js.
 * Tests: alisti/tests/matrix.test.js and test_matrix.py. */
(function (A) {
  'use strict';
  // Most values one matrix may hold: 8 MB of memory.
  const MAX = 1000000;
  // Most levels of cells and structs one inside the other.
  const DEEP = 100;
  // Most multiply-adds in one matrix product.
  const WORK = 50000000;

  class Mat {
    constructor(rows, cols, data = new Float64Array(rows * cols), char = false, logical = false, imag = null) {
      this.rows = rows;
      this.cols = cols;
      this.data = data;
      this.char = char;
      this.logical = logical;
      this.imag = imag;
    }
  }
  class Str {
    constructor(rows, cols, list) {
      this.rows = rows;
      this.cols = cols;
      this.list = list;
    }
  }
  class Cell {
    constructor(rows, cols, list) {
      this.rows = rows;
      this.cols = cols;
      this.list = list;
    }
  }
  class Struct {
    constructor(rows, cols, fields, list) {
      this.rows = rows;
      this.cols = cols;
      this.fields = fields;
      this.list = list;
    }
  }
  // The list of each class of Typed.
  const LISTS = { single: Float32Array, int8: Int8Array, int16: Int16Array, int32: Int32Array, int64: BigInt64Array,
    uint8: Uint8Array, uint16: Uint16Array, uint32: Uint32Array, uint64: BigUint64Array };
  class Typed {
    constructor(rows, cols, kind, list) {
      this.rows = rows;
      this.cols = cols;
      this.kind = kind;
      this.list = list;
    }
  }
  const isTyped = (v) => v instanceof Typed;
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
  const isCell = (v) => v instanceof Cell;
  const isStruct = (v) => v instanceof Struct;
  // The value of catch err is a struct whose fields are this very list. It is of the class MException.
  const EXCEPTION = Object.freeze(['identifier', 'message', 'cause', 'stack', 'Correction']);
  // Control systems (control.js) are structs with one of these lists, of the classes tf and ss.
  const TF = Object.freeze(['Numerator', 'Denominator', 'Ts']);
  const SS = Object.freeze(['A', 'B', 'C', 'D', 'Ts']);
  // Objects of plots, as h = plot(x, y) gives, are structs with this list, of the class graphics. id is the number of the object in the
  // figures (axes.js), 0 for a place that has none, and type is what it is, such as line. Its properties are in handles.js.
  const GRAPHICS = Object.freeze(['id', 'type']);
  const HOLE = Object.freeze([0, 'placeholder']);
  const OBJECTS = new Map([[EXCEPTION, 'MException'], [TF, 'tf'], [SS, 'ss'], [GRAPHICS, 'graphics']]);
  // The class of a struct whose list of fields is one of these, or null for any other value.
  const objectOf = (v) => (v instanceof Struct && OBJECTS.get(v.fields)) || null;
  const isException = (v) => objectOf(v) === 'MException';
  const isSystem = (v) => objectOf(v) === 'tf' || objectOf(v) === 'ss';
  const isGraphics = (v) => v instanceof Struct && v.fields === GRAPHICS;
  const graphics = (rows, cols, list) => new Struct(rows, cols, GRAPHICS, list);
  // The values kept in a list, one for each place: strings, cells, structs, and single and integer values.
  const isBox = (v) => v instanceof Str || v instanceof Cell || v instanceof Struct || v instanceof Typed;
  // A value as plain data, to post to a Web Worker or back: classes do not cross, so unpack builds them again. A
  // number stays a number. The data of a matrix is copied as it is, every bit.
  const pack = (v) => {
    if (v instanceof Mat) return { mat: [v.rows, v.cols, v.data, v.char, v.logical, v.imag], ...(v.onoff && { onoff: true }) };
    if (v instanceof Str) return { str: [v.rows, v.cols, v.list], absent: isAbsent(v) };
    if (v instanceof Typed) return { typed: [v.rows, v.cols, v.kind, v.list] };
    if (v instanceof Cell) return { cell: [v.rows, v.cols, v.list.map(pack)] };
    if (v instanceof Struct) return { struct: [v.rows, v.cols, v.fields, v.list.map((rec) => rec.map(pack))], object: objectOf(v) };
    if (v instanceof Fn) return { fn: { ...v, captured: [...v.captured].map(([k, x]) => [k, pack(x)]) } };
    return v;
  };
  const unpack = (o) => {
    if (!o || typeof o !== 'object') return o;
    if (o.mat) return o.onoff ? onOff(o.mat[2][0]) : new Mat(...o.mat);
    if (o.str) return o.absent ? absent(new Str(...o.str)) : new Str(...o.str);
    if (o.typed) return new Typed(...o.typed);
    if (o.cell) return new Cell(o.cell[0], o.cell[1], o.cell[2].map(unpack));
    if (o.struct) return new Struct(o.struct[0], o.struct[1], [...OBJECTS.keys()].find((f) => OBJECTS.get(f) === o.object) || o.struct[2], o.struct[3].map((rec) => rec.map(unpack)));
    return new Fn({ ...o.fn, captured: new Map(o.fn.captured.map(([k, x]) => [k, unpack(x)])) });
  };
  // The value of a property such as Visible: a logical value with a mark, which text functions read as 'on' or 'off'.
  const onOff = (v) => Object.assign(new Mat(1, 1, Float64Array.of(v ? 1 : 0), false, true), { onoff: true });
  const isOnOff = (v) => v instanceof Mat && v.onoff === true;
  const isMat = (v) => v instanceof Mat;
  const isComplex = (v) => v instanceof Mat && v.imag !== null;
  // A complex rows×cols value from its real and imaginary parts. An empty value is real, as MATLAB's isreal([]).
  const cplx = (rows, cols, re, im) => (rows * cols ? new Mat(rows, cols, re, false, false, im) : new Mat(rows, cols));
  // The imaginary parts of v: zeros for a real value.
  const imagOf = (v) => (isComplex(v) ? v.imag : new Float64Array(numel(v)));
  // The real parts as a real value of the same shape.
  const realOf = (v) => (isComplex(v) ? tidy(new Mat(v.rows, v.cols, v.data)) : v);
  // v as complex: a real value gets imaginary parts +0, as NumPy's astype(complex).
  const toComplex = (v) => {
    if (isComplex(v)) return v;
    const [r, c] = shape(v);
    return cplx(r, c, Float64Array.from(values(v)), new Float64Array(r * c));
  };
  // A complex value whose imaginary parts are all 0 (or -0) becomes real, as MATLAB does after arithmetic.
  const narrow = (v) => (isComplex(v) && v.imag.every((x) => x === 0) ? tidy(new Mat(v.rows, v.cols, v.data)) : v);
  // The numbers 1..n row by row, in the shape of v, for moving complex values through index and shape code.
  const numbered = (v, first = 0) => {
    const [r, c] = shape(v);
    return tidy(new Mat(r, c, Float64Array.from({ length: r * c }, (_, i) => first + i + 1)));
  };
  // The values that numbered() places point to, from v (and from w for places past numel(v)); 0 is a place
  // filled in by growing, 0 + 0i. The result stays complex, unless it is empty.
  const gather = (p, v, w = null) => {
    const [r, c] = shape(p);
    if (!r || !c) return new Mat(r, c);
    const n = numel(v);
    const re = new Float64Array(r * c);
    const im = new Float64Array(r * c);
    const from = (k) => (k <= n ? [v, k - 1] : [w, k - 1 - n]);
    values(p).forEach((k, i) => {
      if (!k) return;
      const [src, at] = from(k);
      re[i] = values(src)[at];
      im[i] = imagOf(src)[at];
    });
    return cplx(r, c, re, im);
  };
  // f on numbered places when v is complex, else on v: transpose, reshape and repmat keep both parts this way.
  const viaPlaces = (v, f) => (isComplex(v) ? gather(f(numbered(v)), v) : f(v));
  const isStr = (v) => v instanceof Str;
  // "text" as a 1×1 string array.
  const str = (s) => new Str(1, 1, [s]);
  // missing, as MATLAB: a value of a class of its own, <missing>. Here it is a string array of <missing> with a mark.
  const absent = (v = str(null)) => {
    const w = new Str(v.rows, v.cols, v.list);
    w.absent = true;
    return w;
  };
  const isAbsent = (v) => v instanceof Str && v.absent === true;
  // The strings of v as numbers from first + 1, in the same shape: a 1×1 one is a number, as any 1×1 matrix.
  const places = (v, first = 0) => tidy(new Mat(v.rows, v.cols, Float64Array.from(v.list, (_, i) => first + i + 1)));
  // A value of the kind of like (strings when there is none), rows×cols, with these items.
  const boxed = (like, rows, cols, items) => {
    if (isTyped(like)) return new Typed(rows, cols, like.kind, LISTS[like.kind].from(items));
    if (isCell(like)) return new Cell(rows, cols, items);
    if (isStruct(like)) return new Struct(rows, cols, like.fields, items);
    const strs = new Str(rows, cols, items);
    return isAbsent(like) ? absent(strs) : strs;
  };
  // Numbers from places() back to the items of list, in a value of the kind of like: strings, cells, structs or a Typed. 0, a
  // place filled in by growing, is <missing> (null) for strings, [] for a cell, [] in every field for a struct and 0 for a Typed.
  const fromPlaces = (v, list, like = null) => {
    const none = () => (isTyped(like) ? new LISTS[like.kind](1)[0] : isCell(like) ? empty() : isGraphics(like) ? HOLE : isStruct(like) ? like.fields.map(empty) : null);
    if (!isMat(v)) return boxed(like, 1, 1, [v ? list[v - 1] : none()]);
    return boxed(like, v.rows, v.cols, Array.from(v.data, (k) => (k ? list[k - 1] : none())));
  };
  // The items of a box counting down the columns, as MATLAB lists them: c{:}.
  const listF = (v) => Array.from({ length: v.list.length }, (_, p) => v.list[(p % v.rows) * v.cols + Math.floor(p / v.rows)]);
  // s with one more field, or with a new value in it, for a 1×1 struct.
  const setField = (s, name, value) => {
    const at = s.fields.indexOf(name);
    if (at < 0) return new Struct(1, 1, [...s.fields, name], [[...s.list[0], value]]);
    return new Struct(1, 1, s.fields, [s.list[0].map((x, k) => (k === at ? value : x))]);
  };
  // s with the fields of names too, after its own, [] in each. With only: the fields in the order of names; null when
  // s has others, as MATLAB's structs of one array all have the same fields.
  const withFields = (s, names, only = false) => {
    if (only && (names.length !== s.fields.length || !names.every((n) => s.fields.includes(n)))) return null;
    const fields = only ? names : [...s.fields, ...names.filter((n) => !s.fields.includes(n))];
    const at = fields.map((n) => s.fields.indexOf(n));
    return new Struct(s.rows, s.cols, fields, s.list.map((rec) => at.map((k) => (k < 0 ? empty() : rec[k]))));
  };
  // How many values v holds, those inside its cells and structs too, and how deep they go: { n, deep }. It stops
  // counting past MAX, since c = {c, c} doubles a cell each time it runs.
  const weigh = (v) => {
    const total = { n: 0, deep: 0 };
    const go = (x, depth) => {
      if (total.n > MAX) return;
      total.n += 1;
      total.deep = Math.max(total.deep, depth);
      if (depth > DEEP) return;
      if (isCell(x)) x.list.forEach((y) => go(y, depth + 1));
      else if (isStruct(x)) x.list.forEach((rec) => rec.forEach((y) => go(y, depth + 1)));
      else total.n += numel(x);
    };
    go(v, 0);
    return total;
  };
  const isChar = (v) => v instanceof Mat && v.char;
  // v as a char array: a number becomes 1×1.
  // A code is a whole number from 0 to 65535. As MATLAB, the fraction goes away, NaN and what is below 0 are 0, and what
  // is above 65535 is 65535.
  const code = (x) => (x >= 0 ? Math.min(Math.floor(x), 65535) : 0);
  const toChar = (v) => (isMat(v) ? (v.char ? v : new Mat(v.rows, v.cols, v.data.map(code), true)) : new Mat(1, 1, Float64Array.of(code(v)), true));
  const isLogical = (v) => v instanceof Mat && v.logical;
  // v as numbers: a char array becomes its codes, as MATLAB's double, and a logical array its 0 and 1. A Typed gives each
  // value as a double: the nearest one for a value of int64 or uint64 past 2^53.
  const toDouble = (v) => (isTyped(v) ? tidy(new Mat(v.rows, v.cols, Float64Array.from(v.list, Number))) : isChar(v) || isLogical(v) ? tidy(new Mat(v.rows, v.cols, v.data)) : v);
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
  // The text of a list of codes, 8192 at a time: a call takes each code as one value, and one with more than about
  // 125,000 values overflows the stack of JavaScript.
  const letters = (d) => {
    let s = '';
    for (let i = 0; i < d.length; i += 8192) s += String.fromCharCode(...(d.subarray ? d.subarray(i, i + 8192) : d.slice(i, i + 8192)));
    return s;
  };
  const string = (v) => letters(values(v));
  const shape = (v) => (isMat(v) || isBox(v) ? [v.rows, v.cols] : [1, 1]);
  const numel = (v) => (isMat(v) ? v.data.length : isBox(v) ? v.list.length : 1);
  // A row, a column, or a number. [] is not a vector.
  const isVector = (v) => !isMat(v) || v.rows === 1 || v.cols === 1;
  // The values row by row.
  const values = (v) => (isMat(v) ? v.data : Float64Array.of(v));
  // A 1×1 matrix becomes its number. A char or logical array stays as it is.
  const tidy = (v) => (isMat(v) && !v.char && !v.logical && v.imag === null && v.rows === 1 && v.cols === 1 ? v.data[0] : v);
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

  // The size of a join of pieces that are all empty, side by side, or one under the other when down. It is the rule
  // that fits what MATLAB R2026b gives (tests/matlab_values.json, "empty pieces in [ ]"), written here for pieces side
  // by side; one under the other is the same rule with rows and columns swapped. The pieces are read in order, and
  // 0×0 never counts. Pieces with the same number of rows add their columns. A 1×0 or 0×1 piece gives way to a piece
  // of any other size, and two of them that differ give 0×0, which the next piece can still replace. Two pieces with
  // no columns keep the larger number of rows. Any other pair that does not fit gives 0×0, and that stays.
  const emptyJoin = (sizes, down) => {
    const slight = (r, c) => (r === 1 && c === 0) || (r === 0 && c === 1);
    let at = null;
    for (const size of sizes) {
      const [r, c] = down ? [size[1], size[0]] : size;
      if (r === 0 && c === 0) continue;
      const weak = slight(r, c);
      if (at === null) at = { r, c, weak, dead: false };
      else if (at.dead) continue;
      else if (r === at.r) {
        at.c += c;
        at.weak = slight(at.r, at.c);
      } else if (weak && !at.weak) continue;
      else if (at.weak && !weak) at = { r, c, weak: false, dead: false };
      else if (at.weak && weak) at = { r: 0, c: 0, weak: true, dead: false };
      else if (at.c === 0 && c === 0) at.r = Math.max(at.r, r);
      else at = { r: 0, c: 0, weak: false, dead: true };
    }
    if (at === null) return [0, 0];
    return down ? [at.c, at.r] : [at.r, at.c];
  };
  // [a b c]: side by side (horzcat). Empty values are left out, whatever their size, as MATLAB does. The rest need the
  // same number of rows. When every value is empty, the result is empty, of the size emptyJoin gives. Returns the
  // matrix, or the error code: 'concat' or 'big'.
  const hcat = (items) => {
    const parts = items.filter((v) => numel(v) > 0);
    if (!parts.length) return new Mat(...emptyJoin(items.map(shape), false));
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
    if (!parts.length) return new Mat(...emptyJoin(items.map(shape), true));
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
  // If any piece is text, so is the result, as in MATLAB: ['a' 66] is 'aB'. A logical piece in text is its code, 0 or 1.
  // With a complex piece the result is complex: the real parts and the imaginary parts are joined the same way.
  // Text and complex numbers do not mix: 'complex'.
  const concat = (rows) => {
    const pieces = rows.flat();
    if (pieces.some(isComplex)) {
      if (pieces.some(isChar)) return 'complex';
      const re = concat(rows.map((items) => items.map((v) => realOf(toDouble(v)))));
      if (typeof re === 'string') return re;
      const im = concat(rows.map((items) => items.map((v) => {
        const [r, c] = shape(v);
        return tidy(new Mat(r, c, Float64Array.from(imagOf(v))));
      })));
      const [r, c] = shape(re);
      return cplx(r, c, Float64Array.from(values(re)), Float64Array.from(values(im)));
    }
    if (pieces.some(isChar)) {
      const v = concat(rows.map((items) => items.map(toDouble)));
      return typeof v === 'string' ? v : toChar(v);
    }
    // Only logical pieces give a logical array; with numbers, the result is numbers, as MATLAB. An empty piece counts
    // too: [[] true] and [zeros(1, 0) true] are numbers there, and [true(1, 0) true] is logical.
    if (pieces.length && pieces.every(isLogical)) {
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

  // f(re, im) on each value of a complex (or real) v; f gives [re, im] or a real number. The result is complex when
  // f gives pairs, real when it gives numbers, and is narrowed as MATLAB does.
  const cmap1 = (f, v) => {
    const [r, c] = shape(v);
    const re = values(v);
    const im = imagOf(v);
    const outRe = new Float64Array(r * c);
    let outIm = null;
    for (let i = 0; i < r * c; i++) {
      const z = f(re[i], im[i]);
      if (typeof z === 'number') outRe[i] = z;
      else {
        if (!outIm) outIm = new Float64Array(r * c);
        [outRe[i], outIm[i]] = z;
      }
    }
    return outIm ? narrow(cplx(r, c, outRe, outIm)) : tidy(new Mat(r, c, outRe));
  };
  // f(a, b, c, d) on each pair of values a + bi and c + di, with broadcasting as map2. f gives [re, im] or a number.
  // null if the sizes do not fit, 'big' past MAX.
  const cmap2 = (f, a, b) => {
    const pr = map2(() => 0, numbered(a), numbered(b));
    if (pr === null || pr === 'big') return pr;
    const [ar, ac] = shape(a);
    const [br, bc] = shape(b);
    const [r, c] = shape(pr);
    const xr = values(a);
    const xi = imagOf(a);
    const yr = values(b);
    const yi = imagOf(b);
    const outRe = new Float64Array(r * c);
    const outIm = new Float64Array(r * c);
    let pairs = false;
    for (let i = 0; i < r; i++) {
      for (let j = 0; j < c; j++) {
        const p = (ar === 1 ? 0 : i) * ac + (ac === 1 ? 0 : j);
        const q = (br === 1 ? 0 : i) * bc + (bc === 1 ? 0 : j);
        const z = f(xr[p], xi[p], yr[q], yi[q]);
        if (typeof z === 'number') outRe[i * c + j] = z;
        else {
          pairs = true;
          [outRe[i * c + j], outIm[i * c + j]] = z;
        }
      }
    }
    return pairs ? narrow(cplx(r, c, outRe, outIm)) : tidy(new Mat(r, c, outRe));
  };

  // A.' : rows become columns. A complex value keeps its parts.
  const transpose = (v) => {
    if (isComplex(v)) return gather(transpose(numbered(v)), v);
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
  // A' : the transpose with each imaginary part negated (the conjugate transpose), as MATLAB. Real values: A.'.
  const ctranspose = (v) => {
    const t = transpose(v);
    return isComplex(t) ? cplx(t.rows, t.cols, t.data, t.imag.map((x) => -x)) : t;
  };
  // Each value of a complex product, by Dot2 too: the real part is the dot product of a_k and b_k with the terms
  // ar*br and -ai*bi for each k in turn; the imaginary part, with ar*bi and ai*br.
  const cmatmul = (a, b) => {
    const n = a.cols;
    const ar = values(a);
    const ai = imagOf(a);
    const br = values(b);
    const bi = imagOf(b);
    const out = cplx(a.rows, b.cols, new Float64Array(a.rows * b.cols), new Float64Array(a.rows * b.cols));
    const x = new Float64Array(2 * n);
    const yr = new Float64Array(2 * n);
    const yi = new Float64Array(2 * n);
    for (let i = 0; i < a.rows; i++) {
      for (let j = 0; j < b.cols; j++) {
        for (let k = 0; k < n; k++) {
          x[2 * k] = ar[i * n + k];
          x[2 * k + 1] = ai[i * n + k];
          yr[2 * k] = br[k * b.cols + j];
          yr[2 * k + 1] = -bi[k * b.cols + j];
          yi[2 * k] = bi[k * b.cols + j];
          yi[2 * k + 1] = br[k * b.cols + j];
        }
        out.data[i * b.cols + j] = dot2(x, yr);
        out.imag[i * b.cols + j] = dot2(x, yi);
      }
    }
    return narrow(out);
  };
  // A * B for two matrices. null if A has not as many columns as B has rows, 'big' if too large.
  const matmul = (a, b) => {
    if (a.cols !== b.rows) return null;
    if (a.rows * b.cols > MAX || a.rows * b.cols * a.cols > WORK) return 'big';
    if (isComplex(a) || isComplex(b)) return cmatmul(toComplex(a), toComplex(b));
    const out = new Mat(a.rows, b.cols);
    for (let i = 0; i < a.rows; i++) for (let j = 0; j < b.cols; j++) out.data[i * b.cols + j] = dot(a, b, i, j, a.cols);
    return tidy(out);
  };

  // a:s:b by MATLAB's rule, found by typing 583 ranges in MATLAB R2026b (tests/matlab_ranges.json has them all).
  // - No value when s is 0 or b is on the wrong side of a.
  // - A whole a with s = 1: the count is floor(b - a) + 1 and the values are a + k.
  // - The count takes b in when a + n * s is within tol = 2 * eps * max(|a|, |b|) of it.
  // - A whole a with a whole s: the values are a + k * s.
  // - Any other range is built from both ends: the first half is a + k * s, the second half is c - k * s, where c is
  //   b itself when the range reaches it (within tol) and a + n * s when it stops before. With an odd number of values
  //   the middle one is (a + c) / 2 when a and c have opposite signs, and a + (c - a) / 2 when they do not.
  // The first value is a itself, so -0 stays -0.
  // Returns the values one at a time, for a for loop that need not hold them all: { n, at(i) }. 'range' if a value
  // is not finite, 'big' if there is no end.
  // plain: every value is a + i * s, which is what MATLAB gives a for loop over a range (found by typing loops in MATLAB
  // R2026b). The count is the same.
  const steps = (a, s, b, plain = false) => {
    // As MATLAB: NaN in any of the three gives one NaN, and so does Inf:Inf. A step of Inf gives a alone.
    if (Number.isNaN(a + s + b) && (Number.isNaN(a) || Number.isNaN(s) || Number.isNaN(b) || a === b)) return { n: 1, at: () => NaN };
    if (s === 0 || (s > 0 ? a > b : a < b)) return { n: 0, at: () => NaN };
    if (a === b && !Number.isFinite(a)) return { n: 1, at: () => NaN };
    if (Number.isFinite(a) && !Number.isFinite(s)) return { n: 1, at: () => a };
    if (!Number.isFinite(a) || !Number.isFinite(s) || !Number.isFinite(b)) return 'range';
    const whole = Number.isInteger(a) && Number.isInteger(s) && Math.abs(a) < 2 ** 53 && Math.abs(s) < 2 ** 53;
    if (whole && s === 1) {
      const m = Math.floor(b - a);
      return m === Infinity ? 'big' : { n: m + 1, at: (i) => (i === 0 ? a : a + i) };
    }
    const tol = 2 * 2 ** -52 * Math.max(Math.abs(a), Math.abs(b));
    const sig = s > 0 ? 1 : -1;
    const d = b - a;
    const q = Number.isFinite(d) ? d / s : b / s - a / s;
    if (q === Infinity) return 'big';
    // a + m * s, in two steps when m * s alone overflows.
    const end = (m) => (Number.isFinite(m * s) ? a + m * s : (a + Math.floor(m / 2) * s) + (m - Math.floor(m / 2)) * s);
    let n = Math.max(0, Math.floor(q));
    if (sig * ((a + (n + 1) * s) - b) <= tol) n += 1;
    let c = end(n);
    if (n > 0 && sig * (c - b) > tol) {
      n -= 1;
      c = end(n);
    }
    if (whole || plain) return { n: n + 1, at: (i) => (i === 0 ? a : a + i * s) };
    if (sig * (c - b) > -tol) c = b;
    const half = Math.floor(n / 2);
    const middle = (a < 0) !== (c < 0) ? (a + c) / 2 : a + (c - a) / 2;
    const at = (i) => {
      if (i === 0) return a;
      if (i === n) return c - 0 * s;
      if (n % 2 === 0 && i === half) return middle;
      return i <= half ? a + i * s : c - (n - i) * s;
    };
    return { n: n + 1, at };
  };
  // Returns a row, 'range' if a value is not finite, or 'big'.
  const colon = (a, s, b) => {
    const seq = steps(a, s, b);
    if (typeof seq === 'string') return seq;
    if (seq.n > MAX) return 'big';
    if (!seq.n) return new Mat(1, 0);
    return row(Float64Array.from({ length: seq.n }, (_, i) => seq.at(i)));
  };

  // linspace(a, b, n): n values from a to b, evenly spaced. MATLAB's default n is 100. The values follow MATLAB's
  // rule, found by typing 223 calls in MATLAB R2026b (tests/matlab_ranges.json):
  // - the value k is a + (k * (b - a)) / (n - 1);
  // - when (b - a) * (n - 1) overflows it is a + k * ((b - a) / (n - 1)), and when b - a itself overflows it is
  //   a + (b / (n - 1)) * k - (a / (n - 1)) * k;
  // - when a is -b it is (2 * k - (n - 1)) * (b / (n - 1)), with 0 in the middle, so the values are symmetric;
  // - when a is b every value is a.
  // The first value is a and the last is b. One point is b.
  const linspace = (a, b, n = 100) => {
    if (n === 1) return row(Float64Array.of(b));
    const y = new Float64Array(n);
    if (n < 1) return row(y);
    const n1 = n - 1;
    const d = b - a;
    const inf = (x) => x === Infinity || x === -Infinity;
    if (a === -b) {
      const step = b / n1;
      for (let k = 0; k < n; k++) y[k] = (2 * k - n1) * step;
      if (n1 % 2 === 0) y[n1 / 2] = 0;
    } else if (a === b) {
      y.fill(a);
    } else if (inf(d)) {
      for (let k = 0; k < n; k++) y[k] = a + (b / n1) * k - (a / n1) * k;
    } else if (inf(d * n1)) {
      const step = d / n1;
      for (let k = 0; k < n; k++) y[k] = a + k * step;
    } else {
      for (let k = 0; k < n; k++) y[k] = a + (k * d) / n1;
    }
    y[0] = a;
    y[n1] = b;
    return row(y);
  };

  // numpy.linspace (numpy/_core/function_base.py, v2.5.5), for the functions whose reference is NumPy's and that
  // space their own points (the edges of a histogram, the levels of contour, the points of fplot and polarplot, the
  // universe of a fuzzy variable): step = (b - a) / (n - 1), the value i is i * step + a, and the last one is b
  // itself. When step is 0 (subnormal ranges), it is i / (n - 1) * (b - a).
  const linspaceNp = (a, b, n) => {
    if (n === 1) return row(Float64Array.of(b));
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

  // linspace with a complex end, as numpy.linspace on complex128: delta = b - a part by part, step = delta / (n - 1)
  // by Smith's method, the value i is (i + 0i) * step with NumPy's fused complex product, plus a, and the last one is
  // b. When step is 0, the value i is (i + 0i) / (n - 1) * delta. One point is b. The result is narrowed to real
  // when every imaginary part is 0, as any other result.
  const clinspace = (a, b, n) => {
    const C = A.complex;
    const [ar, ai] = isComplex(a) ? [a.data[0], a.imag[0]] : [a, 0];
    const [br, bi] = isComplex(b) ? [b.data[0], b.imag[0]] : [b, 0];
    if (n === 1) return narrow(cplx(1, 1, Float64Array.of(br), Float64Array.of(bi)));
    const re = new Float64Array(n);
    const im = new Float64Array(n);
    const div = n - 1;
    const dr = br - ar;
    const di = bi - ai;
    const [sr, si] = div > 0 ? C.div(dr, di, div, 0) : [NaN, NaN];
    for (let i = 0; i < n; i++) {
      let z;
      if (div <= 0) z = C.mul(i, 0, dr, di);
      else if (sr === 0 && si === 0) z = C.mul(...C.div(i, 0, div, 0), dr, di);
      else z = C.mul(i, 0, sr, si);
      re[i] = z[0] + ar;
      im[i] = z[1] + ai;
    }
    if (n > 1) {
      re[n - 1] = br;
      im[n - 1] = bi;
    }
    return n ? narrow(cplx(1, n, re, im)) : new Mat(1, 0);
  };

  // zeros, ones and eye: rows×cols.
  const filled = (rows, cols, x) => tidy(new Mat(rows, cols, new Float64Array(rows * cols).fill(x)));
  const eye = (rows, cols) => {
    const out = new Mat(rows, cols);
    for (let i = 0; i < Math.min(rows, cols); i++) out.data[i * cols + i] = 1;
    return tidy(out);
  };
  // reshape(A, m, n): the values counting down the columns, as MATLAB and numpy.reshape(A, (m, n), order='F').
  const reshape = (v, rows, cols) => viaPlaces(v, (w) => like(w, fromF(rows, cols, valuesF(w))));
  // repmat(A, m, n): A m times down and n times across, as numpy.tile.
  const repmat = (v, m, n) => {
    if (isComplex(v)) return gather(repmat(numbered(v), m, n), v);
    const [r, c] = shape(v);
    const out = new Mat(r * m, c * n, undefined, isChar(v), isLogical(v));
    for (let i = 0; i < r * m; i++) for (let j = 0; j < c * n; j++) out.data[i * c * n + j] = get(v, i % r, j % c);
    return tidy(out);
  };

  // What a literal [] and a literal '' put on the right of x(k) = . Only these two objects delete places: a variable that
  // holds [] does not, as MATLAB.
  const NOTHING = new Mat(0, 0);
  const NOTEXT = new Mat(0, 0, undefined, true);

  A.matrix = {
    NOTHING, NOTEXT, MAX, WORK, DEEP, Mat, Str, Cell, Struct, Typed, LISTS, isTyped, Fn, isFn, isCell, isStruct, EXCEPTION, TF, SS, objectOf, isException, isSystem, isGraphics, graphics, GRAPHICS, HOLE, onOff, isOnOff, isBox, boxed, listF, setField, withFields, weigh, pack, unpack, dot2, steps, isMat, isStr, str, absent, isAbsent, places, fromPlaces, isChar, toChar, toDouble, isLogical, toLogical, like, codes, text, string, letters, shape, numel, isVector, values, tidy, row, empty, get, getF, valuesF, fromF,
    hcat, vcat, concat, map1, map2, transpose, matmul, colon, linspace, linspaceNp, clinspace, filled, eye, reshape, repmat,
    isComplex, cplx, imagOf, realOf, toComplex, narrow, numbered, gather, viaPlaces, ctranspose, cmap1, cmap2,
  };
})(globalThis.Alisti = globalThis.Alisti || {});
