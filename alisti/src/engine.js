/*
  Alisti Engine

  Copyright (c) 2026, Augusto Damasceno.
  All rights reserved.

  SPDX-License-Identifier: BSD-2-Clause
*/
/* Evaluates one line. Needs literal.js, arithmetic.js, functions.js, matrix.js, random.js and syntax.js.
 * Tests: alisti/tests/engine.test.js and test_engine.py.
 *
 * A value is a number or a matrix (matrix.js). Math functions and + - .* ./ .^ work value by value, as NumPy ufuncs,
 * with broadcasting. * of two matrices is the matrix product. / with a matrix on the right and ^ with any matrix are
 * matrix operations Alisti does not have yet, so they give an error that points to ./ and .^.
 * x(k) and x(i, j) are counted from 1, as in MATLAB. One index counts down the columns. end inside an index is the
 * last place, : is every place. x(k) = v and x(i, j) = v change those places and grow x when needed, with zeros.
 * x(k) = [] deletes. */
(function (A) {
  'use strict';
  const ARITH = { '+': 'add', '-': 'sub', '*': 'mul', '/': 'div', '^': 'pow', '.*': 'mul', './': 'div', '.^': 'pow' };
  // Functions of the engine itself, beside the math functions of functions.js: [fewest, most] values.
  const SPECIAL = {
    linspace: [2, 3], plot: [1, 6], size: [1, 2], numel: [1, 1], length: [1, 1], zeros: [0, 2], ones: [0, 2],
    eye: [0, 2], rand: [0, 2], randn: [0, 2], rng: [1, 1], reshape: [2, 3], repmat: [2, 3],
  };
  // Called with no parentheses as well, as in MATLAB: rand is rand().
  const BARE = new Set(['zeros', 'ones', 'eye', 'rand', 'randn']);
  // These give no value: they are written alone on a line.
  const STATEMENTS = new Set(['plot', 'rng']);
  const KEYWORDS = new Set(['end']);
  const own = (object, key) => Object.prototype.hasOwnProperty.call(object, key);
  const fail = (code, node, text = '', count = 0) => new A.AlistiError(code, node.pos || 0, text, count);
  const whole = (x, lo, hi) => Number.isInteger(x) && x >= lo && x <= hi;
  const M = () => A.matrix;
  const dims = (v) => M().shape(v).join('×');

  // Each workspace has its own random generator, made on first use with seed 0.
  const generators = new WeakMap();
  const generator = (ws) => {
    if (!generators.has(ws)) generators.set(ws, A.random.create(0));
    return generators.get(ws);
  };

  const all = (n) => Array.from({ length: n }, (_, i) => i);
  // The places a subscript picks, from 0, in the order of its values row by row. null for a lone :.
  // Every value must be a whole number from 1 to most.
  const places = (k, most, bad) => (k === null ? null : Array.from(M().values(k), (i) => {
    if (!whole(i, 1, most)) throw bad();
    return i - 1;
  }));
  // A subscript: : (null) or a value, with end set to the size it counts.
  const subscript = (arg, ws, end) => (arg.type === 'all' ? null : run(arg, ws, end));

  // x(k) or x(i, j), for a variable x.
  const index = (node, ws) => {
    const mm = M();
    const v = ws.get(node.name);
    const [r, c] = mm.shape(v);
    const n = r * c;
    if (!node.args.length) return v;
    if (node.args.length > 2) throw fail('dims', node, node.name);
    if (node.args.length === 1) {
      const k = subscript(node.args[0], ws, n);
      const list = places(k, n, () => fail('index', node, node.name, n)) || all(n);
      const data = Float64Array.from(list, (p) => mm.getF(v, p));
      if (k === null) return mm.tidy(new mm.Mat(n, 1, data));
      if (!mm.isMat(k)) return data[0];
      // A vector picked from a vector keeps its direction. Otherwise the result has the shape of k.
      if (mm.isMat(v) && (r === 1 || c === 1) && mm.isVector(k)) {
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

  // x(k) = v and x(i, j) = v. Returns the new value of x.
  const assign = (node, ws, rhs) => {
    const mm = M();
    const old = ws.has(node.name) ? ws.get(node.name) : mm.empty();
    const [r, c] = mm.shape(old);
    const n = r * c;
    if (!node.args.length) throw fail('assign', node, '0', mm.numel(rhs));
    if (node.args.length > 2) throw fail('dims', node, node.name);
    const scalar = !mm.isMat(rhs);
    const remove = mm.isMat(rhs) && rhs.rows === 0 && rhs.cols === 0;
    const [rr, rc] = mm.shape(rhs);
    const oldF = mm.valuesF(old);
    const rhsF = mm.valuesF(rhs);

    if (node.args.length === 1) {
      const k = subscript(node.args[0], ws, n);
      if (remove) {
        if (k === null) return mm.empty();
        const gone = new Set(places(k, n, () => fail('index', node, node.name, n)));
        if (!gone.size) return old;
        const kept = oldF.filter((_, p) => !gone.has(p));
        return mm.tidy(c === 1 && r > 1 ? new mm.Mat(kept.length, 1, kept) : new mm.Mat(1, kept.length, kept));
      }
      // The places counting down the columns of k, to pair with the values of v counting down its columns.
      const list = k === null ? all(n) : Array.from(mm.valuesF(k), (i) => {
        if (!whole(i, 1, Infinity)) throw fail('index', node, node.name, n);
        return i - 1;
      });
      const most = list.reduce((m, p) => Math.max(m, p + 1), 0);
      let shape = [r, c];
      if (most > n) {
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
      const full = (list, size) => list === null || new Set(list).size === size;
      let keepRows = all(r);
      let keepCols = all(c);
      if (rows === null && cols === null) keepRows = [];
      else if (full(rows, r)) keepCols = keepCols.filter((j) => !cols.includes(j));
      else if (full(cols, c)) keepRows = keepRows.filter((i) => !rows.includes(i));
      else throw fail('delete', node, node.name);
      const out = new mm.Mat(keepRows.length, keepCols.length);
      keepRows.forEach((i, a) => keepCols.forEach((j, b) => { out.data[a * keepCols.length + b] = mm.get(old, i, j); }));
      return mm.tidy(out);
    }
    // A lone : on a side of size 0 takes its size from the value: 1 for a number.
    const side = (k, size, of) => {
      if (k === null) return all(size > 0 ? size : scalar ? 1 : of);
      return Array.from(mm.values(k), (i) => {
        if (!whole(i, 1, Infinity)) throw bad();
        return i - 1;
      });
    };
    const rows = side(ki, r, rr);
    const cols = side(kj, c, rc);
    const R = rows.reduce((m, i) => Math.max(m, i + 1), r);
    const C = cols.reduce((m, j) => Math.max(m, j + 1), c);
    if (R > mm.MAX || C > mm.MAX || R * C > mm.MAX) throw fail('big', node, '', mm.MAX);
    const count = rows.length * cols.length;
    if (!scalar && mm.numel(rhs) !== count) throw fail('assign', node, `${count}`, mm.numel(rhs));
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
      if (mm.numel(args[0]) !== 2) throw fail('sizes', node, node.name);
      list = Array.from(args[0].data);
    } else if (args.length === 1) {
      if (!square) throw fail('arity', node, node.name, '2_3');
      list = [args[0], args[0]];
    } else {
      if (args.some(mm.isMat)) throw fail('integer', node, node.name);
      list = args;
    }
    if (!list.every(Number.isInteger)) throw fail('integer', node, node.name);
    const [m, n] = list.map((x) => Math.max(0, x));
    if (m > mm.MAX || n > mm.MAX || m * n > mm.MAX) throw fail('big', node, '', mm.MAX);
    return [m, n];
  };

  const special = (node, ws, args) => {
    const mm = M();
    const name = node.name;
    if (name === 'linspace') {
      if (mm.isMat(args[0]) || mm.isMat(args[1])) throw fail('scalar', node, name);
      const n = args.length > 2 ? args[2] : 100;
      if (mm.isMat(n) || !whole(n, 0, mm.MAX)) throw fail('count', node, name, mm.MAX);
      return mm.linspace(args[0], args[1], n);
    }
    if (name === 'size') {
      const [r, c] = mm.shape(args[0]);
      if (args.length === 1) return mm.row(Float64Array.of(r, c));
      const d = args[1];
      if (mm.isMat(d) || !whole(d, 1, Infinity)) throw fail('integer', node, name);
      return d === 1 ? r : d === 2 ? c : 1;
    }
    if (name === 'numel') return mm.numel(args[0]);
    if (name === 'length') return mm.numel(args[0]) ? Math.max(...mm.shape(args[0])) : 0;
    if (name === 'zeros' || name === 'ones') return mm.filled(...sizeArgs(node, args), name === 'ones' ? 1 : 0);
    if (name === 'eye') return mm.eye(...sizeArgs(node, args));
    if (name === 'rand' || name === 'randn') {
      const [m, n] = sizeArgs(node, args);
      const g = generator(ws);
      const data = new Float64Array(m * n);
      for (let i = 0; i < data.length; i++) data[i] = name === 'rand' ? g.rand() : g.randn();
      return mm.tidy(new mm.Mat(m, n, data));
    }
    // reshape(A, m, n) or reshape(A, [m n]); repmat(A, n), repmat(A, m, n) or repmat(A, [m n]).
    const [m, n] = sizeArgs(node, args.slice(1), name === 'repmat');
    const [r, c] = mm.shape(args[0]);
    if (name === 'reshape') {
      if (m * n !== r * c) throw fail('reshape', node, `${r}×${c}`, `${m}×${n}`);
      return mm.reshape(args[0], m, n);
    }
    if (r * m > mm.MAX || c * n > mm.MAX || r * m * c * n > mm.MAX) throw fail('big', node, '', mm.MAX);
    return mm.repmat(args[0], m, n);
  };

  const call = (node, ws) => {
    const mm = M();
    const { functions: F } = A.functions;
    if (ws.has(node.name)) return index(node, ws);
    const known = own(F, node.name) || own(SPECIAL, node.name);
    if (!known) throw fail('notfn', node, node.name);
    const [fewest, most] = own(SPECIAL, node.name) ? SPECIAL[node.name] : A.functions.arity(node.name);
    if (STATEMENTS.has(node.name)) throw fail('noval', node, node.name);
    if (node.args.length < fewest || node.args.length > most) {
      throw fail('arity', node, node.name, fewest === most ? `${fewest}` : `${fewest}_${most}`);
    }
    const args = node.args.map((arg) => run(arg, ws));
    if (own(SPECIAL, node.name)) return special(node, ws, args);
    const f = F[node.name];
    if (node.name === 'round' && args.length === 2) {
      if (mm.isMat(args[1]) || A.functions.checkArgs('round', args) >= 0) throw fail('integer', node, node.name);
      return mm.map1((x) => f(x, args[1]), args[0]);
    }
    if (args.length === 1) return mm.map1(f, args[0]);
    const out = mm.map2(f, args[0], args[1]);
    if (out === null) throw fail('size', node, dims(args[0]), dims(args[1]));
    if (out === 'big') throw fail('big', node, '', mm.MAX);
    return out;
  };

  // The value of a node. end: the value of end here, inside an index; undefined elsewhere.
  const run = (node, ws, end) => {
    const mm = M();
    const { functions: F, constants: C } = A.functions;
    switch (node.type) {
      case 'num': return node.value;
      case 'name':
        if (KEYWORDS.has(node.name)) {
          if (end === undefined) throw fail('endidx', node, node.name);
          return end;
        }
        if (ws.has(node.name)) return ws.get(node.name);
        if (own(C, node.name)) return C[node.name];
        if (BARE.has(node.name)) return special(node, ws, []);
        throw fail(own(F, node.name) || own(SPECIAL, node.name) ? 'fn' : 'name', node, node.name);
      case 'all': throw fail('colon', node, ':');
      case 'matrix': {
        const v = mm.concat(node.rows.map((items) => items.map((item) => run(item, ws, end))));
        if (v === 'concat') throw fail('concat', node);
        if (v === 'big') throw fail('big', node, '', mm.MAX);
        return v;
      }
      case 'range': {
        const parts = [node.start, node.step, node.stop].filter(Boolean).map((n) => run(n, ws, end));
        if (parts.some(mm.isMat)) throw fail('scalar', node, ':');
        const [a, s, b] = parts.length === 3 ? parts : [parts[0], 1, parts[1]];
        const v = mm.colon(a, s, b);
        if (v === 'range') throw fail('range', node, ':');
        if (v === 'big') throw fail('big', node, '', mm.MAX);
        return v;
      }
      case 'call': return call(node, ws);
      case 'neg': return mm.map1(A.arithmetic.neg, run(node.arg, ws, end));
      case 'pos': return mm.map1(A.arithmetic.pos, run(node.arg, ws, end));
      case "'": return mm.transpose(run(node.arg, ws, end));
      default: {
        const a = run(node.left, ws, end);
        const b = run(node.right, ws, end);
        if (node.type === '*' && mm.isMat(a) && mm.isMat(b)) {
          const out = mm.matmul(a, b);
          if (out === null) throw fail('inner', node, dims(a), dims(b));
          if (out === 'big') throw fail('big', node, '', mm.MAX);
          return out;
        }
        if ((node.type === '/' && mm.isMat(b)) || (node.type === '^' && (mm.isMat(a) || mm.isMat(b)))) {
          throw fail('matrix', node, node.type);
        }
        const out = mm.map2(A.arithmetic[ARITH[node.type]], a, b);
        if (out === null) throw fail('size', node, dims(a), dims(b));
        if (out === 'big') throw fail('big', node, '', mm.MAX);
        return out;
      }
    }
  };

  // plot(y) or plot(x1, y1, x2, y2, ...), up to 3 lines, as in MATLAB. plot(y) puts y against 1, 2, 3...
  // Each value is a vector (a row or a column) or a number. Returns the lines as [{ x, y }], two Float64Array.
  const plot = (node, ws) => {
    const mm = M();
    const n = node.args.length;
    if (n !== 1 && !(n % 2 === 0 && n >= 2 && n <= 6)) throw fail('arity', node, 'plot', 'plot');
    const values = node.args.map((arg) => run(arg, ws));
    if (values.some((v) => !mm.isVector(v))) throw fail('plotvec', node, 'plot');
    const vec = (v) => mm.values(v).slice();
    if (n === 1) {
      const y = vec(values[0]);
      return [{ x: y.map((_, i) => i + 1), y }];
    }
    const lines = [];
    for (let i = 0; i < n; i += 2) {
      const x = vec(values[i]);
      const y = vec(values[i + 1]);
      if (x.length !== y.length) throw fail('size', node, `${x.length}`, y.length);
      lines.push({ x, y });
    }
    return lines;
  };

  // rng(s): the seed of the random numbers, a whole number from 0 to 2^32 - 1, as numpy.random.seed.
  const rng = (node, ws) => {
    if (node.args.length !== 1) throw fail('arity', node, 'rng', '1');
    const s = run(node.args[0], ws);
    if (M().isMat(s) || !whole(s, 0, 2 ** 32 - 1)) throw fail('integer', node, 'rng');
    generator(ws).seed(s);
  };

  // Runs one line in a workspace (workspace.js). An expression goes to ans; name = expr goes to name.
  // Returns { name, value, quiet }, { plot: lines, quiet } for plot(...), or { none: true, quiet } for rng(...).
  // quiet: the line ends with ;. Throws AlistiError, and then the workspace does not change.
  const evaluate = (text, ws) => {
    const tree = A.syntax.parse(text);
    const quiet = Boolean(tree.quiet);
    const { functions: F, constants: C } = A.functions;
    const readonly = (name) => own(F, name) || own(C, name) || own(SPECIAL, name) || KEYWORDS.has(name);
    if (tree.type === 'call' && tree.name === 'plot') return { plot: plot(tree, ws), quiet };
    if (tree.type === 'call' && tree.name === 'rng') {
      rng(tree, ws);
      return { none: true, quiet };
    }
    if (tree.type === 'set' || tree.type === 'setindex') {
      if (readonly(tree.name)) throw fail('readonly', tree, tree.name);
      const rhs = run(tree.value, ws);
      const value = tree.type === 'set' ? rhs : assign(tree, ws, rhs);
      ws.set(tree.name, value);
      return { name: tree.name, value, quiet };
    }
    const value = run(tree, ws);
    ws.set('ans', value);
    return { name: 'ans', value, quiet };
  };

  A.engine = { evaluate, SPECIAL, BARE };
})(globalThis.Alisti = globalThis.Alisti || {});
