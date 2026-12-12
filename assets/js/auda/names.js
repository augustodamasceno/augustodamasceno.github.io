/*
  Auda Names

  Copyright (c) 2026, Augusto Damasceno.
  All rights reserved.

  SPDX-License-Identifier: BSD-2-Clause
*/
/* Auda names: what each name of a line is and where its value stays, and the types that are known before the line runs.
   Auda checks types only when it runs, so here they are only shown. */
import { assigned, BUILTINS, CONSTANTS } from './compiler.js';
import { lineOf } from './nodes.js';

const RESULTS = {
  number: ['len', 'sqrt', 'abs', 'floor', 'round', 'ln', 'exp', 'sin', 'cos', 'min', 'max', 'key', 'gc'],
  text: ['str', 'type', 'ieee754'],
  nil: ['print', 'push', 'memset', 'pixel', 'wait', 'every', 'onkey'],
};
const RESULT = new Map(Object.entries(RESULTS).flatMap(([type, names]) => names.map((n) => [n, type])));
const COMPARE = new Set(['EQ', 'NE', 'LT', 'LE', 'GT', 'GE']);

// Returns { scopes, notes, warnings }. A scope is { name, names }, and a name is { name, kind, slot, lines }.
// `notes` gives the kind of a name or the type of any other expression, by node.
export const analyze = (program, src) => {
  const scopes = [];
  const notes = new Map();
  const warnings = [];      // { pos, need, got }
  const walk = (title, params, locals, body) => {
    const scope = { name: title, names: new Map() };
    scopes.push(scope);
    const kindOf = (n) => (params.includes(n) ? 'param' : locals.includes(n) ? 'local' : CONSTANTS.has(n) ? 'constant' : BUILTINS.has(n) ? 'native' : 'global');
    const use = (n, pos, kind = kindOf(n)) => {
      if (!scope.names.has(n)) scope.names.set(n, { name: n, kind, slot: params.includes(n) ? params.indexOf(n) : locals.includes(n) ? params.length + 2 + locals.indexOf(n) : null, lines: new Set() });
      const found = scope.names.get(n);
      if (kind === 'function') found.kind = kind;
      if (pos !== undefined) found.lines.add(lineOf(src, pos));
      return found.kind;
    };
    // The names of the frame come first, in their order.
    for (const n of [...params, ...locals]) use(n);
    const want = (type, e, got) => {
      if (got && got !== type) warnings.push({ pos: e.pos, need: type, got });
    };
    const expr = (e) => {
      const type = typeOf(e);
      if (e.kind !== 'name') notes.set(e, type);
      return type;
    };
    const typeOf = (e) => {
      switch (e.kind) {
        case 'num': return 'number';
        case 'str': return 'text';
        case 'value': return e.value === null ? 'nil' : 'bool';
        case 'name': {
          const kind = use(e.name, e.pos);
          notes.set(e, kind);
          return kind === 'constant' ? 'number' : kind === 'function' ? 'function' : null;
        }
        case 'list': e.items.forEach(expr); return 'list';
        case 'index': {
          const list = expr(e.list);
          want('number', e.index, expr(e.index));
          if (list && list !== 'text') want('list', e.list, list);
          return list === 'text' ? 'text' : null;
        }
        case 'unary':
          want(e.op === 'NOT' ? 'bool' : 'number', e.value, expr(e.value));
          return e.op === 'NOT' ? 'bool' : 'number';
        case 'binary': {
          const [a, b] = [expr(e.left), expr(e.right)];
          if (e.op === 'EQ' || e.op === 'NE') return 'bool';
          if (e.op === 'ADD' && (a === 'text' || b === 'text')) {
            want('text', e.left, a);
            want('text', e.right, b);
            return 'text';
          }
          const need = e.op === 'AND' || e.op === 'OR' ? 'bool' : 'number';
          want(need, e.left, a);
          want(need, e.right, b);
          if (need === 'bool' || COMPARE.has(e.op)) return 'bool';
          // Two values of an unknown type may be two texts.
          return e.op === 'ADD' && !a && !b ? null : 'number';
        }
        case 'if': {
          want('bool', e.test, expr(e.test));
          const [a, b] = [expr(e.yes), expr(e.no)];
          return a === b ? a : null;
        }
        default: {
          expr(e.callee);
          e.args.forEach(expr);
          return e.callee.kind === 'name' && kindOf(e.callee.name) === 'native' ? RESULT.get(e.callee.name) ?? null : null;
        }
      }
    };
    const statement = (st) => {
      switch (st.kind) {
        case 'program': case 'block': st.body.forEach(statement); break;
        case 'def': {
          use(st.name, st.pos, 'function');
          const block = st.body.kind === 'block';
          walk(st.name, st.params, block ? assigned(st.body).filter((n) => !st.params.includes(n)) : [], st.body);
          break;
        }
        case 'for':
          notes.set(st, use(st.name, st.pos));
          want('number', st.from, expr(st.from));
          want('number', st.to, expr(st.to));
          statement(st.body);
          break;
        case 'while': case 'ifs':
          want('bool', st.test, expr(st.test));
          [st.body, st.yes, st.no].filter(Boolean).forEach(statement);
          break;
        case 'assign':
          expr(st.value);
          notes.set(st, use(st.name, st.pos));
          break;
        case 'setIndex': {
          want('list', st.list, expr(st.list));
          want('number', st.index, expr(st.index));
          expr(st.value);
          break;
        }
        case 'return': case 'show': expr(st.value); break;
        case 'break': case 'continue': break;
        default: expr(st);
      }
    };
    statement(body);
  };
  walk('main', [], [], program);
  return { scopes: scopes.map((x) => ({ name: x.name, names: [...x.names.values()] })), notes, warnings };
};
