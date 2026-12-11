/* Alisti, evaluates one line. Needs literal.js, arithmetic.js and syntax.js. BSD-2-Clause.
 * Tests: alisti/tests/engine.test.js and test_engine.py. */
(function (A) {
  'use strict';
  const OPS = { '+': 'add', '-': 'sub', '*': 'mul', '/': 'div', '^': 'pow', neg: 'neg', pos: 'pos' };

  const run = (node, names) => {
    if (node.type === 'num') return node.value;
    if (node.type === 'name') {
      if (Object.prototype.hasOwnProperty.call(names, node.name)) return names[node.name];
      throw new A.AlistiError('name', node.pos, node.name);
    }
    const op = A.arithmetic[OPS[node.type]];
    return node.arg ? op(run(node.arg, names)) : op(run(node.left, names), run(node.right, names));
  };

  // The value of one line. names: the values it can read, such as { ans: 0 }. Throws AlistiError.
  const evaluate = (text, names = {}) => run(A.syntax.parse(text), names);

  A.engine = { evaluate };
})(globalThis.Alisti = globalThis.Alisti || {});
