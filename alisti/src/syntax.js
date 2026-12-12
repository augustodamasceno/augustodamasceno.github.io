/*
  Alisti Syntax

  Copyright (c) 2026, Augusto Damasceno.
  All rights reserved.

  SPDX-License-Identifier: BSD-2-Clause
*/
/* Syntax of one line. Text to tokens to tree.
 * Tests: alisti/tests/syntax.test.js and test_syntax.py.
 *
 * Grammar, from the lowest to the highest precedence. It is the same as Python with ^ as **.
 *   line    = name "=" expr | expr
 *   expr    = term (("+" | "-") term)*
 *   term    = unary (("*" | "/") unary)*
 *   unary   = ("+" | "-") unary | power
 *   power   = primary (("^" | "**") unary)?      right to left: 2^3^2 = 2^9, -2^2 = -4, 2^-1 = 0.5
 *   primary = number | name "(" [expr ("," expr)*] ")" | name | "(" expr ")"
 */
(function (A) {
  'use strict';

  class AlistiError extends Error {
    // code: char, unexpected, end, paren (syntax), name, fn, notfn, arity, integer, readonly (engine).
    // pos: column, from 0. text: what was found. count: values a function takes, for arity: '1', '2' or '1_2'.
    constructor(code, pos, text = '', count = 0) {
      super(`${code} at ${pos}${text ? `: ${text}` : ''}`);
      this.name = 'AlistiError';
      this.code = code;
      this.pos = pos;
      this.text = text;
      this.count = count;
    }
  }

  const NAME = /[A-Za-z_][A-Za-z0-9_]*/y;
  const SYMBOLS = { '+': '+', '-': '-', '−': '-', '*': '*', '×': '*', '/': '/', '÷': '/', '^': '^', '(': '(', ')': ')', ',': ',', '=': '=' };

  // Tokens: { type, text, pos }. type is num, name, end or the symbol: + - * / ^ ( ) , =.
  const tokenize = (text) => {
    const tokens = [];
    let i = 0;
    while (i < text.length) {
      if (/\s/.test(text[i])) { i++; continue; }
      const n = A.literal.match(text, i);
      if (n) { tokens.push({ type: 'num', text: n, pos: i }); i += n.length; continue; }
      NAME.lastIndex = i;
      const w = NAME.exec(text);
      if (w) { tokens.push({ type: 'name', text: w[0], pos: i }); i += w[0].length; continue; }
      if (text.startsWith('**', i)) { tokens.push({ type: '^', text: '**', pos: i }); i += 2; continue; }
      const c = text[i];
      if (SYMBOLS[c]) { tokens.push({ type: SYMBOLS[c], text: c, pos: i }); i++; continue; }
      throw new AlistiError('char', i, String.fromCodePoint(text.codePointAt(i)));
    }
    tokens.push({ type: 'end', text: '', pos: text.length });
    return tokens;
  };

  // Tree nodes: { type: 'num', text, value } | { type: 'name', name } | { type: 'call', name, args } |
  // { type: 'neg' | 'pos', arg } | { type: op, left, right }. A line with = gives { type: 'set', name, value }.
  const parse = (text) => {
    const tokens = tokenize(text);
    let k = 0;
    const peek = () => tokens[k];
    const fail = (t) => { throw t.type === 'end' ? new AlistiError('end', t.pos) : new AlistiError('unexpected', t.pos, t.text); };

    const primary = () => {
      const t = tokens[k++];
      if (t.type === 'num') return { type: 'num', text: t.text, value: A.literal.read(t.text), pos: t.pos };
      if (t.type === 'name' && peek().type === '(') return call(t);
      if (t.type === 'name') return { type: 'name', name: t.text, pos: t.pos };
      if (t.type === '(') {
        const inside = expr();
        if (peek().type === 'end') throw new AlistiError('paren', t.pos);
        if (peek().type !== ')') fail(peek());
        k++;
        return inside;
      }
      return fail(t);
    };
    // name ( args ), with the name already read.
    const call = (name) => {
      const open = tokens[k++];
      const args = [];
      if (peek().type !== ')') {
        args.push(expr());
        while (peek().type === ',') { k++; args.push(expr()); }
      }
      if (peek().type === 'end') throw new AlistiError('paren', open.pos);
      if (peek().type !== ')') fail(peek());
      k++;
      return { type: 'call', name: name.text, args, pos: name.pos };
    };
    const power = () => {
      const base = primary();
      if (peek().type !== '^') return base;
      k++;
      return { type: '^', left: base, right: unary() };
    };
    const unary = () => {
      const t = peek();
      if (t.type !== '-' && t.type !== '+') return power();
      k++;
      return { type: t.type === '-' ? 'neg' : 'pos', arg: unary() };
    };
    const term = () => {
      let left = unary();
      while (peek().type === '*' || peek().type === '/') left = { type: tokens[k++].type, left, right: unary() };
      return left;
    };
    const expr = () => {
      let left = term();
      while (peek().type === '+' || peek().type === '-') left = { type: tokens[k++].type, left, right: term() };
      return left;
    };

    if (peek().type === 'end') throw new AlistiError('end', 0);
    let tree;
    if (tokens[0].type === 'name' && tokens[1].type === '=') {
      k = 2;
      tree = { type: 'set', name: tokens[0].text, value: expr(), pos: tokens[0].pos };
    } else {
      tree = expr();
    }
    if (peek().type !== 'end') fail(peek());
    return tree;
  };

  // The tree in one line, with the numbers as written. Example: show(parse('a = 1+2*sin(x)')) is '(= a (+ 1 (* 2 (sin x))))'.
  const show = (node) => {
    if (node.type === 'num') return node.text;
    if (node.type === 'name') return node.name;
    if (node.type === 'call') return `(${[node.name, ...node.args.map(show)].join(' ')})`;
    if (node.type === 'set') return `(= ${node.name} ${show(node.value)})`;
    if (node.arg) return `(${node.type} ${show(node.arg)})`;
    return `(${node.type} ${show(node.left)} ${show(node.right)})`;
  };

  A.AlistiError = AlistiError;
  A.syntax = { tokenize, parse, show };
})(globalThis.Alisti = globalThis.Alisti || {});
