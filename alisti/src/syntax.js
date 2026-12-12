/*
  Alisti Syntax

  Copyright (c) 2026, Augusto Damasceno.
  All rights reserved.

  SPDX-License-Identifier: BSD-2-Clause
*/
/* Syntax of one line. Text to tokens to tree.
 * Tests: alisti/tests/syntax.test.js and test_syntax.py.
 *
 * Grammar of MATLAB, from the lowest to the highest precedence:
 *   line    = (target "=" range | outputs "=" range | range) [";"]    target = name | name "(" args ")"
 *   outputs = "[" (name | "~") ("," (name | "~"))* "]"                [m, i] = max(x); ~ skips an output
 *   range   = expr [":" expr [":" expr]]             a:b and a:step:b
 *   expr    = term (("+" | "-") term)*
 *   term    = unary (("*" | "/" | ".*" | "./") unary)*
 *   unary   = ("+" | "-") unary | power
 *   power   = primary ("'" | ".'" | ("^" | "**" | ".^") operand)*    left to right: 2^3^2 = 8^2, a^b' = (a^b)'
 *   operand = ("+" | "-") operand | primary          2^-1 = 0.5; -2^2 = -4
 *   primary = number | name "(" [arg ("," arg)*] ")" | name | "(" range ")" | "[" rows "]"
 *   arg     = ":" | range                            x(:, 1); end inside an index is its last place
 *   rows    = row (";" row)*,  row = [range ("," range)*]           [1 2; 3 4]
 *
 * Inside [ ], a space also separates values, as in MATLAB: [1 2] is [1, 2] and [1 -2] is [1, -2], but [1 - 2] is
 * [-1]. A space becomes a comma when the token before it ends a value (number, name, ")", "]" or "'") and what
 * follows starts one: a digit, a name, "(", "[", "." and a digit, or "+" or "-" with no space after it. Inside ( )
 * within [ ], spaces are only spaces. The comma it makes has the text " ". Empty rows, as in [1; ; 2], are left out.
 * ' right after a value, with no space, is the transpose. .' is the same for real numbers.
 * A number does not take a "." that starts .* ./ .^ .': 2.*3 is 2 .* 3, as in MATLAB.
 * A % starts a comment, up to the end of the line, as in MATLAB. A line with only a comment or spaces is blank.
 * One line may hold several statements, split by ; or , outside ( ) and [ ], as in MATLAB: a = 1; b = 2, c = 3.
 * A line that starts with [ and has = right after the matching ] gives several outputs: [m, i] = max(x), [r c] = size(A).
 */
(function (A) {
  'use strict';

  class AlistiError extends Error {
    // code: char, unexpected, end, paren, bracket (syntax); name, fn, notfn, arity, integer, count, big, readonly,
    // size, matrix, index, index2, scalar, noval, concat, inner, range, colon, endidx, dims, sizes, assign, grow, delete,
    // reshape, plotvec (engine). pos: column, from 0. text: what was found.
    // count: for arity, the values a function takes ('0_2', '1', '2', '1_2', '2_3', 'plot'); for size and index, numbers.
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
    '[': '[', ']': ']', ';': ';', ':': ':', '~': '~',
  };
  // ~ only skips an output, as in [~, i] = max(x), but it ends and starts a value for the space inside [ ].
  const ENDS_VALUE = new Set(['num', 'name', ')', ']', "'", '~']);
  // Does a value start at text[i]? Used for the space inside [ ].
  const startsValue = (text, i) => {
    const c = text[i];
    if (/[0-9A-Za-z_([~]/.test(c)) return true;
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

  // Tokens: { type, text, pos }. type is num, name, end or the symbol: + - * / ^ .* ./ .^ ( ) [ ] , = ; : ~ and '
  // for the transpose (text ' or .').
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
      // A transpose follows a value with no space between.
      const last = tokens[tokens.length - 1];
      const after = last && ENDS_VALUE.has(last.type) && last.pos + last.text.length === i;
      let n = A.literal.match(text, i);
      if (n && n.endsWith('.') && /[*/^']/.test(text[i + n.length] || '')) n = n.slice(0, -1) || null;
      if (n) { tokens.push({ type: 'num', text: n, pos: i }); i += n.length; continue; }
      NAME.lastIndex = i;
      const w = NAME.exec(text);
      if (w) { tokens.push({ type: 'name', text: w[0], pos: i }); i += w[0].length; continue; }
      if (text.startsWith('**', i)) { tokens.push({ type: '^', text: '**', pos: i }); i += 2; continue; }
      const dot = text.startsWith('.*', i) ? '.*' : text.startsWith('./', i) ? './' : text.startsWith('.^', i) ? '.^' : null;
      if (dot) { tokens.push({ type: dot, text: dot, pos: i }); i += 2; continue; }
      if (after && text.startsWith(".'", i)) { tokens.push({ type: "'", text: ".'", pos: i }); i += 2; continue; }
      if (after && text[i] === "'") { tokens.push({ type: "'", text: "'", pos: i }); i += 1; continue; }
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
  // { type: 'all' } (a lone : in an index) | { type: 'matrix', rows } (rows of nodes) | { type: 'range', start, step,
  // stop } (step may be absent) | { type: 'neg' | 'pos' | "'", arg } | { type: op, left, right }, op one of
  // + - * / ^ .* ./ .^. A line with = gives { type: 'set', name, value }, or { type: 'setindex', name, args, value }
  // for x(i) = value, or { type: 'multi', targets, value } for [a, ~] = value, each target { name, pos } or null for ~.
  // Every node has pos, its column. The root has quiet: true when the line ends with ;.
  const parse = (text) => {
    const tokens = tokenize(text);
    let k = 0;
    const peek = () => tokens[k];
    const fail = (t) => { throw t.type === 'end' ? new AlistiError('end', t.pos) : new AlistiError('unexpected', t.pos, t.text); };
    // The closing ) or ] of open. At the end of the line, the error points to open.
    const close = (open) => {
      const want = open.type === '(' ? ')' : ']';
      if (peek().type === 'end') throw new AlistiError(want === ')' ? 'paren' : 'bracket', open.pos);
      if (peek().type !== want) fail(peek());
      k++;
    };

    const primary = () => {
      const t = tokens[k++];
      if (t.type === 'num') return { type: 'num', text: t.text, value: A.literal.read(t.text), pos: t.pos };
      if (t.type === 'name' && peek().type === '(') return call(t);
      if (t.type === 'name') return { type: 'name', name: t.text, pos: t.pos };
      if (t.type === '(') {
        const inside = range();
        close(t);
        return { ...inside, paren: true };
      }
      if (t.type === '[') return matrix(t);
      return fail(t);
    };
    // [ rows ], with the [ already read. A , must be followed by a value. Empty rows are left out.
    const matrix = (open) => {
      const rows = [];
      let items = [];
      for (;;) {
        const t = peek();
        if (t.type === ']' || t.type === 'end') break;
        if (t.type === ';') {
          k++;
          if (items.length) rows.push(items);
          items = [];
          continue;
        }
        items.push(range());
        if (peek().type === ',') {
          k++;
          if ([',', ';', ']', 'end'].includes(peek().type)) fail(peek());
        } else if (peek().type !== ';' && peek().type !== ']') {
          if (peek().type === 'end') break;
          fail(peek());
        }
      }
      if (items.length) rows.push(items);
      close(open);
      return { type: 'matrix', rows, pos: open.pos };
    };
    // name ( args ), with the name already read. An argument may be a lone :.
    const call = (name) => {
      const open = tokens[k++];
      const args = [];
      if (peek().type !== ')') {
        for (;;) {
          const t = peek();
          if (t.type === ':' && (tokens[k + 1].type === ',' || tokens[k + 1].type === ')')) {
            k++;
            args.push({ type: 'all', pos: t.pos });
          } else {
            args.push(range());
          }
          if (peek().type !== ',') break;
          k++;
        }
      }
      close(open);
      return { type: 'call', name: name.text, args, pos: name.pos };
    };
    // The right side of ^: signs, then a primary.
    const operand = () => {
      const t = peek();
      if (t.type !== '-' && t.type !== '+') return primary();
      k++;
      return { type: t.type === '-' ? 'neg' : 'pos', arg: operand(), pos: t.pos };
    };
    const power = () => {
      let left = primary();
      for (;;) {
        const t = peek();
        if (t.type === "'") {
          k++;
          left = { type: "'", arg: left, pos: t.pos };
        } else if (t.type === '^' || t.type === '.^') {
          k++;
          left = { type: t.type, left, right: operand(), pos: t.pos };
        } else {
          return left;
        }
      }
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
    // a:b or a:step:b.
    const range = () => {
      const start = expr();
      if (peek().type !== ':') return start;
      const t = tokens[k++];
      const second = expr();
      if (peek().type !== ':') return { type: 'range', start, stop: second, pos: t.pos };
      k++;
      return { type: 'range', start, step: second, stop: expr(), pos: t.pos };
    };

    // [a, b] = value: the outputs, when = follows the ] that closes the first [. Each is a name, or ~ to skip it.
    const outputs = () => {
      if (tokens[0].type !== '[') return null;
      let depth = 0;
      let j = 0;
      for (; j < tokens.length && tokens[j].type !== 'end'; j++) {
        const type = tokens[j].type;
        if (type === '[' || type === '(') depth++;
        if ((type === ']' || type === ')') && --depth === 0) break;
      }
      if (depth !== 0 || tokens[j + 1].type !== '=') return null;
      k = 1;
      const targets = [];
      for (;;) {
        const t = tokens[k++];
        if (t.type === 'name') targets.push({ name: t.text, pos: t.pos });
        else if (t.type === '~') targets.push(null);
        else fail(t);
        const sep = tokens[k++];
        if (sep.type === ']') break;
        if (sep.type !== ',') fail(sep);
      }
      k++; // the =
      return { type: 'multi', targets, value: range(), pos: tokens[0].pos };
    };

    if (peek().type === 'end') throw new AlistiError('end', 0);
    let tree = outputs() || range();
    if (tree.type !== 'multi' && peek().type === '=') {
      const eq = tokens[k++];
      if (tree.paren || (tree.type !== 'name' && tree.type !== 'call')) fail(eq);
      const value = range();
      tree = tree.type === 'name'
        ? { type: 'set', name: tree.name, value, pos: tree.pos }
        : { type: 'setindex', name: tree.name, args: tree.args, value, pos: tree.pos };
    }
    if (peek().type === ';') {
      k++;
      tree.quiet = true;
    }
    if (peek().type !== 'end') fail(peek());
    return tree;
  };

  // The tree in one line, with the numbers as written. Example: show(parse('a = 1+2*sin(x)')) is '(= a (+ 1 (* 2 (sin x))))'.
  // [1 2] is (vec 1 2), [1 2; 3 4] is (rows (vec 1 2) (vec 3 4)), a:b is (: a b), x' is (' x), a lone : is :.
  // x(1) = 2 is (= (x 1) 2). [m, ~] = max(x) is (= [m ~] (max x)). A line that ends with ; is (; tree).
  const show = (node, root = true) => {
    const sub = (n) => show(n, false);
    if (root && node.quiet) return `(; ${show(node, false)})`;
    if (node.type === 'num') return node.text;
    if (node.type === 'name') return node.name;
    if (node.type === 'all') return ':';
    if (node.type === 'matrix') {
      const vec = (items) => `(${['vec', ...items.map(sub)].join(' ')})`;
      return node.rows.length <= 1 ? vec(node.rows[0] || []) : `(rows ${node.rows.map(vec).join(' ')})`;
    }
    if (node.type === 'call') return `(${[node.name, ...node.args.map(sub)].join(' ')})`;
    if (node.type === 'range') return `(: ${[node.start, node.step, node.stop].filter(Boolean).map(sub).join(' ')})`;
    if (node.type === 'set') return `(= ${node.name} ${sub(node.value)})`;
    if (node.type === 'multi') return `(= [${node.targets.map((t) => (t ? t.name : '~')).join(' ')}] ${sub(node.value)})`;
    if (node.type === 'setindex') return `(= (${[node.name, ...node.args.map(sub)].join(' ')}) ${sub(node.value)})`;
    if (node.arg) return `(${node.type} ${sub(node.arg)})`;
    return `(${node.type} ${sub(node.left)} ${sub(node.right)})`;
  };

  A.AlistiError = AlistiError;
  A.syntax = { tokenize, parse, show, uncomment, blank, statements };
})(globalThis.Alisti = globalThis.Alisti || {});
