/*
  Alisti Engine

  Copyright (c) 2026, Augusto Damasceno.
  All rights reserved.

  SPDX-License-Identifier: BSD-2-Clause
*/
/* Evaluates one line. Needs literal.js, arithmetic.js, functions.js, vectors.js and syntax.js.
 * Tests: alisti/tests/engine.test.js and test_engine.py.
 *
 * A value is a number or a vector (vectors.js). Math functions and + - .* ./ .^ work value by value, as NumPy ufuncs.
 * As in MATLAB, * needs a number on one side, / a number on the right and ^ numbers on both: for two vectors
 * they are matrix operations, which Alisti does not have yet, so they give an error that points to .* ./ .^.
 * x(k) is the value k of x, counted from 1 as in MATLAB. k may be a vector: x([1 3]). */
(function (A) {
  'use strict';
  const ARITH = { '+': 'add', '-': 'sub', '*': 'mul', '/': 'div', '^': 'pow', '.*': 'mul', './': 'div', '.^': 'pow' };
  // Functions of the engine itself, beside the math functions of functions.js: [fewest, most] values.
  const SPECIAL = { linspace: [2, 3], plot: [1, 6] };
  const own = (object, key) => Object.prototype.hasOwnProperty.call(object, key);
  const fail = (code, node, text = '', count = 0) => new A.AlistiError(code, node.pos || 0, text, count);
  const whole = (x, lo, hi) => Number.isInteger(x) && x >= lo && x <= hi;

  const index = (node, ws) => {
    const V = A.vectors;
    const v = ws.get(node.name);
    const n = V.len(v);
    if (node.args.length !== 1) throw fail('index', node, node.name, n);
    const k = run(node.args[0], ws);
    const at = (i) => {
      if (!whole(i, 1, n)) throw fail('index', node, node.name, n);
      return V.isVec(v) ? v[i - 1] : v;
    };
    return V.isVec(k) ? V.tidy(k.map(at)) : at(k);
  };

  const linspace = (node, ws) => {
    const V = A.vectors;
    const args = node.args.map((arg) => run(arg, ws));
    if (V.isVec(args[0]) || V.isVec(args[1])) throw fail('scalar', node, node.name);
    const n = args.length > 2 ? args[2] : 100;
    if (V.isVec(n) || !whole(n, 0, V.MAX)) throw fail('count', node, node.name, V.MAX);
    return V.linspace(args[0], args[1], n);
  };

  const call = (node, ws) => {
    const V = A.vectors;
    const { functions: F } = A.functions;
    if (ws.has(node.name)) return index(node, ws);
    const known = own(F, node.name) || own(SPECIAL, node.name);
    if (!known) throw fail('notfn', node, node.name);
    const [fewest, most] = own(SPECIAL, node.name) ? SPECIAL[node.name] : A.functions.arity(node.name);
    if (node.name === 'plot') throw fail('noval', node, node.name);
    if (node.args.length < fewest || node.args.length > most) {
      throw fail('arity', node, node.name, fewest === most ? `${fewest}` : `${fewest}_${most}`);
    }
    if (node.name === 'linspace') return linspace(node, ws);
    const args = node.args.map((arg) => run(arg, ws));
    const f = F[node.name];
    if (node.name === 'round' && args.length === 2) {
      if (V.isVec(args[1]) || A.functions.checkArgs('round', args) >= 0) throw fail('integer', node, node.name);
      return V.map1((x) => f(x, args[1]), args[0]);
    }
    if (args.length === 1) return V.map1(f, args[0]);
    const out = V.map2(f, args[0], args[1]);
    if (out === null) throw fail('size', node, `${V.len(args[0])}`, V.len(args[1]));
    return out;
  };

  const run = (node, ws) => {
    const V = A.vectors;
    const { functions: F, constants: C } = A.functions;
    switch (node.type) {
      case 'num': return node.value;
      case 'name':
        if (ws.has(node.name)) return ws.get(node.name);
        if (own(C, node.name)) return C[node.name];
        throw fail(own(F, node.name) || own(SPECIAL, node.name) ? 'fn' : 'name', node, node.name);
      case 'vec': {
        const v = V.concat(node.items.map((item) => run(item, ws)));
        if (v === null) throw fail('big', node, '', V.MAX);
        return v;
      }
      case 'call': return call(node, ws);
      case 'neg': return V.map1(A.arithmetic.neg, run(node.arg, ws));
      case 'pos': return V.map1(A.arithmetic.pos, run(node.arg, ws));
      default: {
        const a = run(node.left, ws);
        const b = run(node.right, ws);
        const vecs = V.isVec(a) && V.isVec(b);
        if ((node.type === '*' && vecs) || (node.type === '/' && V.isVec(b))
          || (node.type === '^' && (V.isVec(a) || V.isVec(b)))) throw fail('matrix', node, node.type);
        const out = V.map2(A.arithmetic[ARITH[node.type]], a, b);
        if (out === null) throw fail('size', node, `${V.len(a)}`, V.len(b));
        return out;
      }
    }
  };

  // plot(y) or plot(x1, y1, x2, y2, ...), up to 3 lines, as in MATLAB. plot(y) puts y against 1, 2, 3...
  // Returns the lines as [{ x, y }], two Float64Array of the same length.
  const plot = (node, ws) => {
    const V = A.vectors;
    const n = node.args.length;
    if (n !== 1 && !(n % 2 === 0 && n >= 2 && n <= 6)) throw fail('arity', node, 'plot', 'plot');
    const values = node.args.map((arg) => run(arg, ws));
    const vec = (v) => (V.isVec(v) ? v.slice() : Float64Array.of(v));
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

  // Runs one line in a workspace (workspace.js). An expression goes to ans; name = expr goes to name.
  // Returns { name, value, quiet }, or { plot: lines, quiet } for plot(...). quiet: the line ends with ;.
  // Throws AlistiError, and then the workspace does not change.
  const evaluate = (text, ws) => {
    const tree = A.syntax.parse(text);
    const quiet = Boolean(tree.quiet);
    const { functions: F, constants: C } = A.functions;
    if (tree.type === 'call' && tree.name === 'plot') return { plot: plot(tree, ws), quiet };
    if (tree.type === 'set') {
      if (own(F, tree.name) || own(C, tree.name) || own(SPECIAL, tree.name)) throw fail('readonly', tree, tree.name);
      const value = run(tree.value, ws);
      ws.set(tree.name, value);
      return { name: tree.name, value, quiet };
    }
    const value = run(tree, ws);
    ws.set('ans', value);
    return { name: 'ans', value, quiet };
  };

  A.engine = { evaluate, SPECIAL };
})(globalThis.Alisti = globalThis.Alisti || {});
