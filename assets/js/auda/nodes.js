/*
  Auda Nodes

  Copyright (c) 2026, Augusto Damasceno.
  All rights reserved.

  SPDX-License-Identifier: BSD-2-Clause
*/
/* Auda nodes: what every part that walks the syntax tree needs. */
export const SYMBOLS = { ADD: '+', SUB: '-', MUL: '*', DIV: '/', MOD: '%', POW: '^', LT: '<', LE: '<=', GT: '>', GE: '>=', EQ: '==', NE: '!=', AND: 'and', OR: 'or', NEG: '-', NOT: 'not' };

export const children = (e) => {
  switch (e.kind) {
    case 'program': case 'block': return e.body;
    case 'def': return [e.body];
    case 'while': return [e.test, e.body];
    case 'for': return [e.from, e.to, e.body];
    case 'ifs': return e.no ? [e.test, e.yes, e.no] : [e.test, e.yes];
    case 'return': case 'assign': case 'show': case 'unary': return [e.value];
    case 'setIndex': return [e.list, e.index, e.value];
    case 'list': return e.items;
    case 'index': return [e.list, e.index];
    case 'binary': return [e.left, e.right];
    case 'if': return [e.test, e.yes, e.no];
    case 'call': return [e.callee, ...e.args];
    default: return [];
  }
};
export const count = (e) => children(e).reduce((n, c) => n + count(c), 1);
export const lineOf = (src, pos) => src.slice(0, pos).split('\n').length;

// An expression as text again.
export const textOf = (e, inside = false) => {
  const wrap = (text) => (inside ? `(${text})` : text);
  switch (e.kind) {
    case 'num': return Object.is(e.value, -0) ? '-0' : String(e.value);
    case 'value': return e.value === null ? 'nil' : String(e.value);
    case 'str': return JSON.stringify(e.value);
    case 'name': return e.name;
    case 'unary': return wrap(`${SYMBOLS[e.op]}${e.op === 'NOT' ? ' ' : ''}${textOf(e.value, true)}`);
    case 'binary': return wrap(`${textOf(e.left, true)} ${SYMBOLS[e.op]} ${textOf(e.right, true)}`);
    case 'if': return wrap(`if ${textOf(e.test)} then ${textOf(e.yes)} else ${textOf(e.no)}`);
    case 'list': return `[${e.items.map((x) => textOf(x)).join(', ')}]`;
    case 'index': return `${textOf(e.list, true)}[${textOf(e.index)}]`;
    case 'call': return `${textOf(e.callee, true)}(${e.args.map((x) => textOf(x)).join(', ')})`;
    default: return '…';
  }
};
