/*
  Alisti Syntax

  Copyright (c) 2026, Augusto Damasceno.
  All rights reserved.

  SPDX-License-Identifier: BSD-2-Clause
*/
/* Syntax of one line. Text to tokens to tree.
 * Tests: alisti/tests/syntax.test.js and test_syntax.py.
 *
 * Grammar, from the lowest to the highest precedence. It is the same as Python with ^ as **, plus MATLAB's
 * vectors [1 2 3], element-wise operators .* ./ .^ and a ; at the end of a line, which hides the result.
 *   line    = (name "=" expr | expr) [";"]
 *   expr    = term (("+" | "-") term)*
 *   term    = unary (("*" | "/" | ".*" | "./") unary)*
 *   unary   = ("+" | "-") unary | power
 *   power   = primary (("^" | "**" | ".^") unary)?      right to left: 2^3^2 = 2^9, -2^2 = -4, 2^-1 = 0.5
 *   primary = number | name "(" [expr ("," expr)*] ")" | name | "(" expr ")" | "[" [expr ("," expr)*] "]"
 *
 * Inside [ ], a space also separates values, as in MATLAB: [1 2] is [1, 2] and [1 -2] is [1, -2], but [1 - 2] is
 * [-1]. A space becomes a comma when the token before it ends a value (number, name, ")" or "]") and what follows
 * starts one: a digit, a name, "(", "[", "." and a digit, or "+" or "-" with no space after it. Inside ( ) within
 * [ ], spaces are only spaces. The comma it makes has the text " ".
 * A number does not take a "." that starts .* ./ .^: 2.*3 is 2 .* 3, as in MATLAB.
 * A % starts a comment, up to the end of the line, as in MATLAB. A line with only a comment or spaces is blank.
 * One line may hold several statements, split by ; or , outside ( ) and [ ], as in MATLAB: a = 1; b = 2, c = 3.
 */
(function (A) {
  'use strict';

  class AlistiError extends Error {
    // code: char, unexpected, end, paren, bracket (syntax), name, fn, notfn, arity, integer, count, big, readonly, size,
    // matrix, index, scalar, noval (engine). pos: column, from 0. text: what was found.
    // count: for arity, the values a function takes ('1', '2', '1_2', '2_3', 'plot'); for size and index, numbers.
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
  const SYMBOLS = {
    '+': '+', '-': '-', '−': '-', '*': '*', '×': '*', '/': '/', '÷': '/', '^': '^', '(': '(', ')': ')', ',': ',', '=': '=',
    '[': '[', ']': ']', ';': ';',
  };
  const ENDS_VALUE = new Set(['num', 'name', ')', ']']);
  // Does a value start at text[i]? Used for the space inside [ ].
  const startsValue = (text, i) => {
    const c = text[i];
    if (/[0-9A-Za-z_([]/.test(c)) return true;
    if (c === '.') return /[0-9]/.test(text[i + 1] || '');
    if (c === '+' || c === '-' || c === '−') return i + 1 < text.length && !/\s/.test(text[i + 1]);
    return false;
  };

  // The line without its comment. % has no other use in Alisti, so the first % starts the comment.
  const uncomment = (text) => {
    const at = text.indexOf('%');
    return at < 0 ? text : text.slice(0, at);
  };
  // A line with nothing to run: only spaces, or a comment.
  const blank = (text) => !uncomment(text).trim();
  // The statements of a line: [{ text, offset }], offset is where the text starts in the line. A ; stays at the end
  // of its statement, so it still hides the result. A , is dropped. Blank statements are left out.
  const statements = (line) => {
    const text = uncomment(line);
    const out = [];
    let depth = 0;
    let start = 0;
    const cut = (end, next) => {
      if (text.slice(start, end).replace(/;$/, '').trim()) out.push({ text: text.slice(start, end), offset: start });
      start = next;
    };
    for (let i = 0; i < text.length; i++) {
      const c = text[i];
      if (c === '(' || c === '[') depth++;
      else if ((c === ')' || c === ']') && depth > 0) depth--;
      else if (depth === 0 && c === ';') cut(i + 1, i + 1);
      else if (depth === 0 && c === ',') cut(i, i + 1);
    }
    cut(text.length, text.length);
    return out;
  };

  // Tokens: { type, text, pos }. type is num, name, end or the symbol: + - * / ^ .* ./ ( ) [ ] , = ;.
  const tokenize = (line) => {
    const text = uncomment(line);
    const tokens = [];
    const open = []; // the brackets and parentheses open at this point
    let i = 0;
    while (i < text.length) {
      if (/\s/.test(text[i])) {
        const at = i;
        while (i < text.length && /\s/.test(text[i])) i++;
        const last = tokens[tokens.length - 1];
        if (open[open.length - 1] === '[' && last && ENDS_VALUE.has(last.type) && i < text.length && startsValue(text, i)) {
          tokens.push({ type: ',', text: ' ', pos: at });
        }
        continue;
      }
      let n = A.literal.match(text, i);
      if (n && n.endsWith('.') && /[*/^]/.test(text[i + n.length] || '')) n = n.slice(0, -1) || null;
      if (n) { tokens.push({ type: 'num', text: n, pos: i }); i += n.length; continue; }
      NAME.lastIndex = i;
      const w = NAME.exec(text);
      if (w) { tokens.push({ type: 'name', text: w[0], pos: i }); i += w[0].length; continue; }
      if (text.startsWith('**', i)) { tokens.push({ type: '^', text: '**', pos: i }); i += 2; continue; }
      const dot = text.startsWith('.*', i) ? '.*' : text.startsWith('./', i) ? './' : text.startsWith('.^', i) ? '.^' : null;
      if (dot) { tokens.push({ type: dot, text: dot, pos: i }); i += 2; continue; }
      const c = text[i];
      if (SYMBOLS[c]) {
        if (c === '(' || c === '[') open.push(c);
        if ((c === ')' || c === ']') && open.length) open.pop();
        tokens.push({ type: SYMBOLS[c], text: c, pos: i });
        i++;
        continue;
      }
      throw new AlistiError('char', i, String.fromCodePoint(text.codePointAt(i)));
    }
    tokens.push({ type: 'end', text: '', pos: text.length });
    return tokens;
  };

  // Tree nodes: { type: 'num', text, value } | { type: 'name', name } | { type: 'call', name, args } |
  // { type: 'vec', items } | { type: 'neg' | 'pos', arg } | { type: op, left, right }, op one of + - * / ^ .* ./ .^.
  // A line with = gives { type: 'set', name, value }. Every node has pos, its column. The root has quiet: true
  // when the line ends with ;.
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
      if (t.type === '[') {
        const items = [];
        if (peek().type !== ']') {
          items.push(expr());
          while (peek().type === ',') { k++; items.push(expr()); }
        }
        if (peek().type === 'end') throw new AlistiError('bracket', t.pos);
        if (peek().type !== ']') fail(peek());
        k++;
        return { type: 'vec', items, pos: t.pos };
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
      const t = peek();
      if (t.type !== '^' && t.type !== '.^') return base;
      k++;
      return { type: t.type, left: base, right: unary(), pos: t.pos };
    };
    const unary = () => {
      const t = peek();
      if (t.type !== '-' && t.type !== '+') return power();
      k++;
      return { type: t.type === '-' ? 'neg' : 'pos', arg: unary(), pos: t.pos };
    };
    const term = () => {
      let left = unary();
      while (['*', '/', '.*', './'].includes(peek().type)) {
        const t = tokens[k++];
        left = { type: t.type, left, right: unary(), pos: t.pos };
      }
      return left;
    };
    const expr = () => {
      let left = term();
      while (peek().type === '+' || peek().type === '-') {
        const t = tokens[k++];
        left = { type: t.type, left, right: term(), pos: t.pos };
      }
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
    if (peek().type === ';') {
      k++;
      tree.quiet = true;
    }
    if (peek().type !== 'end') fail(peek());
    return tree;
  };

  // The tree in one line, with the numbers as written. Example: show(parse('a = 1+2*sin(x)')) is '(= a (+ 1 (* 2 (sin x))))'.
  // [1 2] is (vec 1 2). A line that ends with ; is (; tree).
  const show = (node, root = true) => {
    if (root && node.quiet) return `(; ${show(node, false)})`;
    if (node.type === 'num') return node.text;
    if (node.type === 'vec') return `(${['vec', ...node.items.map((n) => show(n, false))].join(' ')})`;
    if (node.type === 'name') return node.name;
    if (node.type === 'call') return `(${[node.name, ...node.args.map((n) => show(n, false))].join(' ')})`;
    if (node.type === 'set') return `(= ${node.name} ${show(node.value, false)})`;
    if (node.arg) return `(${node.type} ${show(node.arg, false)})`;
    return `(${node.type} ${show(node.left, false)} ${show(node.right, false)})`;
  };

  A.AlistiError = AlistiError;
  A.syntax = { tokenize, parse, show, uncomment, blank, statements };
})(globalThis.Alisti = globalThis.Alisti || {});
