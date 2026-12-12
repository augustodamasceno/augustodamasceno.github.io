/*
  Auda Optimizer

  Copyright (c) 2026, Augusto Damasceno.
  All rights reserved.

  SPDX-License-Identifier: BSD-2-Clause
*/
/* Auda optimizer: makes the tree smaller without changing what the program does.
   It does the sums between constants, picks the branch of a condition that never changes and
   removes what never runs. What would fail when it runs is left as it is, so the error is the same.
   The old tree stays whole. Each new node has the one it replaces in `old`. */
import { textOf } from './nodes.js';

// The same rules as the machine. Undefined when the machine would stop with an error.
const finite = (n) => (Number.isFinite(n) ? n : undefined);
const ARITHMETIC = {
  ADD: (a, b) => finite(a + b),
  SUB: (a, b) => finite(a - b),
  MUL: (a, b) => finite(a * b),
  POW: (a, b) => finite(a ** b),
  DIV: (a, b) => (b === 0 ? undefined : finite(a / b)),
  MOD: (a, b) => (b === 0 ? undefined : finite(((a % b) + b) % b)),
  LT: (a, b) => a < b,
  LE: (a, b) => a <= b,
  GT: (a, b) => a > b,
  GE: (a, b) => a >= b,
};
const ENDS = new Set(['return', 'break', 'continue']);

// Returns the new tree and the list of what changed: { kind, pos, before, after }.
export const optimize = (program, constants) => {
  const changes = [];
  // The value of a constant, or undefined.
  const fixed = (e) => {
    if (e.kind === 'num' || e.kind === 'value') return e.value;
    return e.kind === 'name' ? constants.get(e.name) : undefined;
  };
  const compute = (e, values) => {
    const [a, b] = values;
    if (values.includes(undefined)) return undefined;
    if (e.op === 'EQ' || e.op === 'NE') return (a === b) === (e.op === 'EQ');
    if (e.op === 'NOT') return typeof a === 'boolean' ? !a : undefined;
    if (e.op === 'NEG') return typeof a === 'number' ? -a : undefined;
    if (e.op === 'AND' || e.op === 'OR') return typeof a === 'boolean' && typeof b === 'boolean' ? (e.op === 'AND' ? a && b : a || b) : undefined;
    return typeof a === 'number' && typeof b === 'number' ? ARITHMETIC[e.op](a, b) : undefined;
  };
  // A copy of the node with other parts, or the same node when no part changed.
  const renew = (e, parts) => (Object.entries(parts).every(([k, v]) => e[k] === v || (Array.isArray(v) && v.length === e[k].length && v.every((x, i) => x === e[k][i]))) ? e : { ...e, ...parts, old: e });
  const constant = (e, value, mark) => {
    // What changed inside is part of this change.
    changes.length = mark;
    const node = { kind: typeof value === 'number' ? 'num' : 'value', value, pos: e.pos, old: e };
    const [before, after] = [textOf(e), textOf(node)];
    if (before !== after) changes.push({ kind: 'fold', pos: e.pos, before, after });
    return node;
  };
  const decided = (e, test, mark) => {
    const value = fixed(test);
    if (typeof value !== 'boolean') return undefined;
    changes.length = mark;
    changes.push({ kind: 'branch', pos: e.pos, before: textOf(e.test), after: String(value) });
    return value;
  };

  const expr = (e) => {
    const mark = changes.length;
    switch (e.kind) {
      case 'unary': {
        const value = expr(e.value);
        const result = compute(e, [fixed(value)]);
        return result === undefined ? renew(e, { value }) : constant(e, result, mark);
      }
      case 'binary': {
        const left = expr(e.left);
        // The right side of this one never runs.
        if ((e.op === 'AND' && fixed(left) === false) || (e.op === 'OR' && fixed(left) === true)) return constant(e, fixed(left), mark);
        const right = expr(e.right);
        const result = compute(e, [fixed(left), fixed(right)]);
        return result === undefined ? renew(e, { left, right }) : constant(e, result, mark);
      }
      case 'if': {
        const test = expr(e.test);
        const value = decided(e, test, mark);
        if (value !== undefined) return expr(value ? e.yes : e.no);
        return renew(e, { test, yes: expr(e.yes), no: expr(e.no) });
      }
      case 'list': return renew(e, { items: e.items.map(expr) });
      case 'index': return renew(e, { list: expr(e.list), index: expr(e.index) });
      case 'call': return renew(e, { callee: expr(e.callee), args: e.args.map(expr) });
      default: return e;
    }
  };
  const block = (e) => renew(e, { body: statements(e.body) });
  const nothing = (e) => ({ kind: 'block', body: [], pos: e.pos, old: e });
  const statement = (st) => {
    const mark = changes.length;
    switch (st.kind) {
      case 'block': return block(st);
      case 'def': return renew(st, { body: st.body.kind === 'block' ? block(st.body) : expr(st.body) });
      case 'assign': case 'show': case 'return': return renew(st, { value: expr(st.value) });
      case 'setIndex': return renew(st, { list: expr(st.list), index: expr(st.index), value: expr(st.value) });
      case 'for': return renew(st, { from: expr(st.from), to: expr(st.to), body: block(st.body) });
      case 'while': {
        const test = expr(st.test);
        const value = decided(st, test, mark);
        if (value === false) return nothing(st);
        return renew(st, { test, body: block(st.body), ...(value ? { forever: true } : {}) });
      }
      case 'ifs': {
        const test = expr(st.test);
        const value = decided(st, test, mark);
        if (value !== undefined) return value ? block(st.yes) : st.no ? block(st.no) : nothing(st);
        return renew(st, { test, yes: block(st.yes), no: st.no && block(st.no) });
      }
      default: return st;
    }
  };
  const statements = (list) => {
    const out = [];
    for (const [i, st] of list.entries()) {
      const next = statement(st);
      if (next.kind !== 'block' || next.body.length) out.push(next);
      if (!ENDS.has(next.kind) || i === list.length - 1) continue;
      changes.push({ kind: 'dead', pos: list[i + 1].pos, before: next.kind, after: '' });
      break;
    }
    return out;
  };
  return { tree: renew(program, { body: statements(program.body) }), changes };
};
