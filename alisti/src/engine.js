/*
  Alisti Engine

  Copyright (c) 2026, Augusto Damasceno.
  All rights reserved.

  SPDX-License-Identifier: BSD-2-Clause
*/
/* Evaluates one line. Needs literal.js, arithmetic.js, functions.js and syntax.js.
 * Tests: alisti/tests/engine.test.js and test_engine.py. */
(function (A) {
  'use strict';
  const OPS = { '+': 'add', '-': 'sub', '*': 'mul', '/': 'div', '^': 'pow', neg: 'neg', pos: 'pos' };
  const own = (object, key) => Object.prototype.hasOwnProperty.call(object, key);

  const run = (node, ws) => {
    const { functions: F, constants: C } = A.functions;
    switch (node.type) {
      case 'num': return node.value;
      case 'name':
        if (ws.has(node.name)) return ws.get(node.name);
        if (own(C, node.name)) return C[node.name];
        throw new A.AlistiError(own(F, node.name) ? 'fn' : 'name', node.pos, node.name);
      case 'call': {
        if (!own(F, node.name)) throw new A.AlistiError('notfn', node.pos, node.name);
        const [fewest, most] = A.functions.arity(node.name);
        if (node.args.length < fewest || node.args.length > most) {
          throw new A.AlistiError('arity', node.pos, node.name, fewest === most ? `${fewest}` : `${fewest}_${most}`);
        }
        const args = node.args.map((arg) => run(arg, ws));
        if (A.functions.checkArgs(node.name, args) >= 0) throw new A.AlistiError('integer', node.pos, node.name);
        return F[node.name](...args);
      }
      default: {
        const op = A.arithmetic[OPS[node.type]];
        return node.arg ? op(run(node.arg, ws)) : op(run(node.left, ws), run(node.right, ws));
      }
    }
  };

  // Runs one line in a workspace (workspace.js). An expression goes to ans; name = expr goes to name.
  // Returns { name, value }. Throws AlistiError, and then the workspace does not change.
  const evaluate = (text, ws) => {
    const tree = A.syntax.parse(text);
    const { functions: F, constants: C } = A.functions;
    if (tree.type === 'set') {
      if (own(F, tree.name) || own(C, tree.name)) throw new A.AlistiError('readonly', tree.pos, tree.name);
      const value = run(tree.value, ws);
      ws.set(tree.name, value);
      return { name: tree.name, value };
    }
    const value = run(tree, ws);
    ws.set('ans', value);
    return { name: 'ans', value };
  };

  A.engine = { evaluate };
})(globalThis.Alisti = globalThis.Alisti || {});
