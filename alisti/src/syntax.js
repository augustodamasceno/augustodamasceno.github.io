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
 *   line    = (target "=" logic | outputs "=" logic | logic) [";"]    target = name | name "(" args ")" | reach
 *   outputs = "[" (target | "~") ("," (target | "~"))* "]"            [m, i(k)] = max(x); ~ skips an output
 *   logic   = and ("||" and)*                        || and && look at one value each, and stop early
 *   and     = or ("&&" or)*
 *   or      = elem ("|" elem)*                       | and & work value by value
 *   elem    = compare ("&" compare)*
 *   compare = range (("==" | "~=" | "<" | "<=" | ">" | ">=") range)*     left to right: 1 < 2 < 3 is (1 < 2) < 3
 *   range   = expr [":" expr [":" expr]]             a:b and a:step:b
 *   expr    = term (("+" | "-") term)*
 *   term    = unary (("*" | "/" | "\\" | ".*" | "./") unary)*
 *   unary   = ("+" | "-" | "~") unary | power         ~ is not: ~x is 1 where x is 0
 *   power   = primary ("'" | ".'" | ("^" | ".^") operand)*           left to right: 2^3^2 = 8^2, a^b' = (a^b)'
 *   operand = ("+" | "-" | "~") operand | primary    2^-1 = 0.5; -2^2 = -4
 *   primary = number | text | name "(" [arg ("," arg)*] ")" | name | reach | "(" logic ")" | "[" rows "]" | "{" rows "}" | handle
 *   reach   = name step step*                        c{2}, s.a, s.b{3}(1), s(2).name, s.(expr)
 *   step    = "(" args ")" | "{" args "}" | "." name | ".(" logic ")"       only a . may follow a ( ), as MATLAB
 *   number  = digits with a point and an exponent, as 2, .5, 1e-3; with i or j right after, imaginary: 2i, 1.5e3j
 *   handle  = "@" "(" [name ("," name)*] ")" logic | "@" name           f = @(x) x.^2 + 1; g = @sin
 *   arg     = ":" | logic                            x(:, 1); end inside an index is its last place
 *   rows    = row (";" row)*,  row = [logic ("," logic)*]           [1 2; 3 4] and {1, 'a'; [1 2], "s"}
 *
 * A { after a name, ), } or a field is an index, as c{2}; any other { starts a cell array, where spaces separate
 * values as inside [ ]. A . right after one of those, with a letter or ( next, is a field.
 * Inside [ ], a space also separates values, as in MATLAB: [1 2] is [1, 2] and [1 -2] is [1, -2], but [1 - 2] is
 * [-1]. A space becomes a comma when the token before it ends a value (number, name, ")", "]" or "'") and what
 * follows starts one: a digit, a name, "(", "[", "{", "@", "." and a digit, "~" not followed by "=", or "+" or "-" with no
 * space after it. The ) that closes the inputs of a handle does not end a value: {@(x) x + 1, 2} has two. Inside ( )
 * within [ ], spaces are only spaces. The comma it makes has the text " ". Empty rows, as in [1; ; 2], are left out.
 * ' right after a value, with no space, is the transpose; on complex numbers it also negates the imaginary parts, as
 * MATLAB's ctranspose. .' is the transpose alone.
 * A number does not take a "." that starts .* ./ .\ .^ .': 2.*3 is 2 .* 3, as in MATLAB. A .\ B is B ./ A.
 * 0x1F and 0b101 are whole numbers in base 16 and 2, of an integer class (types.js); 1d3 is 1e3.
 * Text, as in MATLAB: 'it''s' is a char array and "say ""hi""" a string; two quotes in a row are one. A ' right after
 * a value with no space (a name, a number, ), ], a text or a transpose) is the transpose; any other ' starts a text.
 * A " always starts one. Inside [ ], a text starts a value, so [a 'b'] is [a, 'b'].
 * A % starts a comment, up to the end of the line, as in MATLAB, unless it is inside a text: sprintf('%d', 2).
 * A line with only a comment or spaces is blank.
 * ... outside a text goes on with the statement on the next line, and what follows it on its line is a comment. Inside
 * [ ] and { }, a new line starts a new row, as ; does, and a , may end the line before it. Lines from one with only %{
 * to one with only %} are comments; they can hold other such blocks. lines() joins the lines of a script by these rules.
 * One line may hold several statements, split by ; or , outside ( ), [ ] and { }, as in MATLAB: a = 1; b = 2, c = 3.
 * A line that starts with [ and has = right after the matching ] gives several outputs: [m, i] = max(x), [r c] = size(A).
 */
(function (A) {
  'use strict';

  class AlistiError extends Error {
    // code: char, unexpected, end, paren, bracket, brace, quote (syntax); name, fn, notfn, arity, integer, count, big, readonly,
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

  // A name starts with a letter, as in MATLAB.
  const NAME = /[A-Za-z][A-Za-z0-9_]*/y;
  // A whole number in base 16 or 2, with a class or none: s or u and the bits.
  const BASED = /0(?:[xX][0-9A-Fa-f]+|[bB][01]+)(?:[suSU](?:8|16|32|64))?(?![A-Za-z0-9_]|\.[0-9])/y;
  const SYMBOLS = {
    '+': '+', '-': '-', '*': '*', '/': '/', '\\': '\\', '^': '^', '(': '(', ')': ')', ',': ',', '=': '=',
    '[': '[', ']': ']', ';': ';', ':': ':', '~': '~', '<': '<', '>': '>', '&': '&', '|': '|', '@': '@', '{': '{', '}': '}',
  };
  // Symbols of two characters, read before the one-character ones.
  const TWO = ['==', '~=', '<=', '>=', '&&', '||'];
  // Signs that MATLAB does not read as operators. Alisti stops at them and names the one to write.
  const SIGNS = new Set(['−', '×', '÷']);
  // The logic operators, from the lowest precedence to the highest, as in MATLAB. Comparisons share one level.
  const LEVELS = [['||'], ['&&'], ['|'], ['&'], ['==', '~=', '<', '<=', '>', '>=']];
  // ~ only skips an output, as in [~, i] = max(x), but it ends and starts a value for the space inside [ ].
  const ENDS_VALUE = new Set(['num', 'name', ')', ']', '}', "'", '~', 'str', 'field']);
  // What a { for an index, or a . for a field, may follow.
  const REACHES = new Set(['name', ')', '}', 'field']);
  // Does a value start at text[i]? Used for the space inside [ ].
  const startsValue = (text, i) => {
    const c = text[i];
    if (c === '~') return text[i + 1] !== '=';
    if (/[0-9A-Za-z_([{@'"]/.test(c)) return true;
    if (c === '.') return /[0-9]/.test(text[i + 1] || '');
    if (c === '+' || c === '-') return i + 1 < text.length && !/\s/.test(text[i + 1]);
    return false;
  };

  // Which characters of a line are inside a text, quotes included: 1 inside, 0 outside. A ' is the transpose when the
  // character just before it ends a value: a letter, a digit, _, ), ], }, ., a quote that closed a text, or a transpose.
  // A text with no closing quote runs to the end of the line, and then open is true.
  const quoted = (text) => {
    const inside = new Uint8Array(text.length);
    let before = '';
    let i = 0;
    while (i < text.length) {
      const c = text[i];
      if (c === '"' || (c === "'" && !/[A-Za-z0-9_)\]}."']/.test(before))) {
        let j = i + 1;
        while (j < text.length && (text[j] !== c || text[j + 1] === c)) j += text[j] === c ? 2 : 1;
        inside.fill(1, i, Math.min(j + 1, text.length));
        inside.open = j >= text.length;
        before = c;
        i = j + 1;
        continue;
      }
      // The ) of the inputs of a handle ends no value: @(x)'a' has a text.
      before = /\s/.test(c) || (c === ')' && /@\s*\([\w\s,~]*$/.test(text.slice(0, i))) ? '' : c;
      i++;
    }
    return inside;
  };
  // The line without its comment: from the first % outside a text.
  const uncomment = (text) => {
    const inside = quoted(text);
    for (let i = 0; i < text.length; i++) if (text[i] === '%' && !inside[i]) return text.slice(0, i);
    return text;
  };
  // A line with nothing to run: only spaces, or a comment.
  const blank = (text) => !uncomment(text).trim();
  // Where the code of a line ends: at the first % or ... outside a text. more: it ended at ..., so the statement goes on.
  const code = (text) => {
    const inside = quoted(text);
    for (let i = 0; i < text.length; i++) {
      if (inside[i]) continue;
      if (text[i] === '%') return { end: i, more: false };
      if (text.startsWith('...', i)) return { end: i, more: true };
    }
    return { end: text.length, more: false };
  };
  const WORD = /^\s*(if|elseif|else|end|for|while|break|continue|function|return|switch|case|otherwise)(?![A-Za-z0-9_])/;
  // The lines of a script, with those that go on joined: { list, open }. Each of list is { text, parts, code }: text is
  // the line without its comments, with a line break where a new row of a matrix starts; parts says where each line of
  // the script starts in it, as { at, line, col }; code counts the lines with something to run. Blank lines are left
  // out. open is null, or { code, line } when the script ends inside a %{ block ('blockcomment') or after ... ('more').
  const lines = (source) => {
    const list = [];
    let open = null; // the first %{ not closed yet
    let depth = 0;
    let now = null; // the line being joined: { text, parts, code }
    let more = 0; // the line of the ... it ended at, or 0
    let stack = []; // the ( [ { open, as tokenize keeps them
    let value = false; // the last token can take a { as an index
    let start = true; // at the start of a statement, where a keyword may come
    const flush = () => {
      if (now.text.trim()) list.push(now);
      now = null;
      more = 0;
    };
    // Reads the code of one line, to know what is open at its end.
    const scan = (text) => {
      const inside = quoted(text);
      let i = 0;
      while (i < text.length) {
        const c = text[i];
        if (inside[i]) { value = false; start = false; i++; continue; }
        if (/\s/.test(c)) {
          const list_ = stack[stack.length - 1] === '[' || stack[stack.length - 1] === '{';
          if (list_) value = false;
          i++;
          continue;
        }
        const key = start && WORD.exec(text.slice(i));
        if (key) { i += key[0].length; start = false; value = false; continue; }
        const at = i;
        const n = A.literal.match(text, i);
        NAME.lastIndex = i;
        const w = n ? null : NAME.exec(text);
        start = false;
        if (n) {
          value = false;
          i += n.length;
          if (/[ij]/.test(text[i] || '') && !/[A-Za-z0-9_]/.test(text[i + 1] || '')) i++; // 2i
          continue;
        }
        if (w) { value = true; i += w[0].length; continue; }
        i++;
        if (c === '(' || c === '[' || c === '{') {
          stack.push(c === '{' ? (value ? '{(' : '{') : c === '(' && text[at - 1] === '@' ? '@(' : c);
          value = false;
        } else if (c === ')' || c === ']' || c === '}') {
          const was = stack.pop();
          value = c !== ']' && was !== '@(';
        } else {
          value = false;
          if ((c === ';' || c === ',') && !stack.length) start = true;
        }
      }
    };
    source.split(/\r\n|\n|\r/).forEach((line, k) => {
      const mark = line.trim();
      let text = line;
      if (mark === '%{') { if (!depth) open = { code: 'blockcomment', line: k + 1 }; depth++; text = ''; }
      else if (depth) { if (mark === '%}' && --depth === 0) open = null; text = ''; }
      const cut = code(text);
      const part = text.slice(0, cut.end);
      if (!now) {
        now = { text: '', parts: [], code: 0 };
        stack = [];
        value = false;
        start = true;
      }
      now.parts.push({ at: now.text.length, line: k + 1, col: 0 });
      now.text += part;
      if (part.trim() || cut.more) now.code++;
      scan(part);
      more = cut.more ? k + 1 : 0;
      const top = stack[stack.length - 1];
      // A text that is still open ends the statement, for the error to point to it.
      if (quoted(part).open) flush();
      else if (cut.more) now.text += ' ';
      else if (top === '[' || top === '{') { now.text += '\n'; value = false; }
      else flush();
    });
    if (!open && more) open = { code: 'more', line: more };
    if (now) {
      now.text = now.text.replace(/\n+$/, '');
      flush();
    }
    return { list, open };
  };
  // The place in the script of the character at of a joined line: { line, col }.
  const place = (parts, at) => {
    let k = parts.length - 1;
    while (k > 0 && parts[k].at > at) k--;
    return { line: parts[k].line, col: parts[k].col + at - parts[k].at };
  };
  // A handle as one line: a new row inside [ ] or { } is written with ;.
  const oneLine = (text) => text.replace(/[\s,]*\n\s*/g, (m, at) => {
    const before = text[at - 1];
    const after = text[at + m.length];
    return '[{;'.includes(before) || ']};'.includes(after) ? '' : '; ';
  });
  // The statements of a line: [{ text, offset }], offset is where the text starts in the line. A ; stays at the end
  // of its statement, so it still hides the result. A , is dropped. Blank statements are left out.
  const statements = (line) => {
    const text = uncomment(line);
    const inside = quoted(text);
    const out = [];
    let depth = 0;
    let start = 0;
    const cut = (end, next) => {
      if (text.slice(start, end).replace(/;$/, '').trim()) out.push({ text: text.slice(start, end), offset: start });
      start = next;
    };
    for (let i = 0; i < text.length; i++) {
      const c = text[i];
      if (inside[i]) continue;
      if (c === '(' || c === '[' || c === '{') depth++;
      else if ((c === ')' || c === ']' || c === '}') && depth > 0) depth--;
      else if (depth === 0 && c === ';') cut(i + 1, i + 1);
      else if (depth === 0 && c === ',') cut(i, i + 1);
    }
    cut(text.length, text.length);
    return out;
  };

  // Tokens: { type, text, pos }. type is num, name, end, str or the symbol: + - * / ^ .* ./ .^ ( ) [ ] , = ; : ~
  // { } == ~= < <= > >= & | && || and ' for the transpose (text ' or .'), field for .name, and . before the ( of .(name).
  // A str also has value, the text without its
  // quotes, and quote: ' or ".
  const tokenize = (line) => {
    const text = uncomment(line);
    const tokens = [];
    // The ( [ { open at this point. An index { is '{(', since spaces inside it are only spaces, and the ( of the
    // inputs of a handle is '@('.
    const open = [];
    let i = 0;
    while (i < text.length) {
      if (/\s/.test(text[i])) {
        const at = i;
        while (i < text.length && /\s/.test(text[i])) i++;
        const last = tokens[tokens.length - 1];
        const row = text.slice(at, i).indexOf('\n');
        if ((open[open.length - 1] === '[' || open[open.length - 1] === '{') && row >= 0) {
          tokens.push({ type: ';', text: '\n', pos: at + row });
          continue;
        }
        if ((open[open.length - 1] === '[' || open[open.length - 1] === '{') && last && ENDS_VALUE.has(last.type) && !last.inputs && i < text.length && startsValue(text, i)) {
          tokens.push({ type: ',', text: ' ', pos: at });
        }
        continue;
      }
      // A transpose follows a value with no space between.
      const last = tokens[tokens.length - 1];
      // ~ ends a value only for the space inside [ ]: ~'a' is not of 'a'.
      const after = last && ENDS_VALUE.has(last.type) && last.type !== '~' && last.pos + last.text.length === i;
      if (after && !last.inputs && REACHES.has(last.type) && text[i] === '.' && /[A-Za-z(]/.test(text[i + 1] || '')) {
        NAME.lastIndex = i + 1;
        const f = text[i + 1] === '(' ? null : NAME.exec(text)[0];
        tokens.push(f ? { type: 'field', text: `.${f}`, pos: i } : { type: '.', text: '.', pos: i });
        i += f ? f.length + 1 : 1;
        continue;
      }
      // 0x1F, 0b101, and a class after the digits: 0xFFs8, 0b101u16. Digits that the class does not hold are an error.
      BASED.lastIndex = i;
      const based = BASED.exec(text);
      if (based) {
        if (!A.types.literal(based[0])) throw new AlistiError('unexpected', i, based[0]);
        tokens.push({ type: 'num', text: based[0], pos: i, based: true });
        i += based[0].length;
        continue;
      }
      let n = A.literal.match(text, i);
      if (n && n.endsWith('.') && /[*/^'\\]/.test(text[i + n.length] || '')) n = n.slice(0, -1) || null;
      // 2i and 2j are imaginary, as in MATLAB, unless a name goes on: 2if is 2 then if.
      if (n && /[ij]/.test(text[i + n.length] || '') && !/[A-Za-z0-9_]/.test(text[i + n.length + 1] || '')) {
        tokens.push({ type: 'num', text: n + text[i + n.length], pos: i, imag: true });
        i += n.length + 1;
        continue;
      }
      if (n) { tokens.push({ type: 'num', text: n, pos: i }); i += n.length; continue; }
      NAME.lastIndex = i;
      const w = NAME.exec(text);
      if (w) { tokens.push({ type: 'name', text: w[0], pos: i }); i += w[0].length; continue; }
      // A name starts with a letter. Right after a number, as in 1_000, the _ is only a character out of place.
      if (text[i] === '_') throw new AlistiError(/[0-9.]/.test(text[i - 1] || '') ? 'unexpected' : 'namestart', i, /^_[A-Za-z0-9_]*/.exec(text.slice(i))[0]);
      if (text.startsWith('**', i)) throw new AlistiError('starstar', i);
      if (SIGNS.has(text[i])) throw new AlistiError('sign', i, text[i]);
      const two = TWO.find((s) => text.startsWith(s, i));
      if (two) { tokens.push({ type: two, text: two, pos: i }); i += 2; continue; }
      const dot = ['.*', './', '.^', '.\\'].find((d) => text.startsWith(d, i));
      if (dot) { tokens.push({ type: dot, text: dot, pos: i }); i += 2; continue; }
      if (after && text.startsWith(".'", i)) { tokens.push({ type: "'", text: ".'", pos: i }); i += 2; continue; }
      if (after && !last.inputs && text[i] === "'") { tokens.push({ type: "'", text: "'", pos: i }); i += 1; continue; }
      // A text: up to the closing quote, where two quotes in a row are one.
      if (text[i] === '"' || text[i] === "'") {
        const q = text[i];
        let j = i + 1;
        let value = '';
        for (;;) {
          if (j >= text.length) throw new AlistiError('quote', i);
          if (text[j] === q && text[j + 1] === q) { value += q; j += 2; continue; }
          if (text[j] === q) break;
          value += text[j++];
        }
        tokens.push({ type: 'str', text: text.slice(i, j + 1), value, quote: q, pos: i });
        i = j + 1;
        continue;
      }
      const c = text[i];
      if (SYMBOLS[c]) {
        const token = { type: SYMBOLS[c], text: c, pos: i };
        if (c === '(' || c === '[') open.push(c === '(' && last && last.type === '@' ? '@(' : c);
        if (c === '{') open.push(last && REACHES.has(last.type) && !last.inputs ? '{(' : '{');
        if ((c === ')' || c === ']' || c === '}') && open.length && open.pop() === '@(') token.inputs = true;
        tokens.push(token);
        i++;
        continue;
      }
      throw new AlistiError('char', i, String.fromCodePoint(text.codePointAt(i)));
    }
    tokens.push({ type: 'end', text: '', pos: text.length });
    return tokens;
  };

  // Tree nodes: { type: 'num', text, value, imag } (imag: true for 2i) | { type: 'char' | 'string', text, value } | { type: 'name', name } | {
  // type: 'call', name, args } | { type: 'all' } (a lone : in an index) | { type: 'matrix', rows } (rows of nodes) |
  // { type: 'range', start, step, stop } (step may be absent) | { type: 'neg' | 'pos' | 'not' | "'" | ".'", arg } | {
  // type: op, left, right }, op one of + - * / ^ .* ./ .^ == ~= < <= > >= & | && || | { type: 'lambda', params,
  // body, text } for @(x) body | { type: 'handle', name, text } for @name | { type: 'cell', rows } for { } | { type:
  // 'get', name, steps } for c{k}, s.a and longer, each step { kind: '()' | '{}', args }, { kind: '.', field } or { kind:
  // '.()', expr }. A line with = gives { type: 'set', name,
  // value }, or { type: 'setindex', name, args, value } for x(i) = value, or { type: 'setget', name, steps, value } for s.a = value, or { type: 'multi', targets, value } for
  // [a, ~] = value, each target a name, call or get node, or null for ~. Every node has pos, its column. The root has quiet: true
  // when the line ends with ;.
  // partial: the line may go on after the tree, as the condition of if x > 2 r = 1, or k = 1:3 in for k = 1:3 r = r + k.
  // Then parse gives { tree, stop }, with the column where the rest starts, or null when nothing follows.
  const parse = (text, partial = false) => {
    const tokens = tokenize(text);
    let k = 0;
    const peek = () => tokens[k];
    // How many ( ) or { } of an index or a call are open where the parser is: end has a value only inside one.
    let indexed = 0;
    const fail = (t) => { throw t.type === 'end' ? new AlistiError('end', t.pos) : new AlistiError('unexpected', t.pos, t.text); };
    // The closing ) or ] of open. At the end of the line, the error points to open.
    const close = (open) => {
      const [want, code] = { '(': [')', 'paren'], '[': [']', 'bracket'], '{': ['}', 'brace'] }[open.type];
      if (peek().type === 'end') throw new AlistiError(code, open.pos);
      if (peek().type !== want) fail(peek());
      k++;
    };

    const primary = () => {
      const t = tokens[k++];
      if (t.type === 'num' && t.imag) return { type: 'num', text: t.text, value: A.literal.read(t.text.slice(0, -1)), imag: true, pos: t.pos };
      if (t.type === 'num' && t.based) return { type: 'num', text: t.text, value: NaN, based: true, pos: t.pos };
      if (t.type === 'num') return { type: 'num', text: t.text, value: A.literal.read(t.text), pos: t.pos };
      if (t.type === 'str') return { type: t.quote === "'" ? 'char' : 'string', text: t.text, value: t.value, pos: t.pos };
      // end is the last place of an index: outside one it is an error when the line is read, as in MATLAB.
      if (t.type === 'name' && t.text === 'end' && !indexed) throw new AlistiError('endidx', t.pos);
      if (t.type === 'name') return reach(peek().type === '(' ? call(t) : { type: 'name', name: t.text, pos: t.pos });
      if (t.type === '(') {
        const inside = logic();
        close(t);
        return { ...inside, paren: true };
      }
      if (t.type === '[' || t.type === '{') return matrix(t);
      if (t.type === '@') return handle(t);
      return fail(t);
    };
    // The steps after a name or a call: {args}, .field, .(expr) and (args). A ( ) must be the last step or have a .
    // after it, as MATLAB: x(1)(2) and x(1){2} are errors.
    const reach = (base) => {
      const steps = base.type === 'call' ? [{ kind: '()', args: base.args, pos: base.pos }] : [];
      for (;;) {
        const t = peek();
        const round = steps.length > 0 && steps[steps.length - 1].kind === '()';
        if (t.type === 'field') {
          k++;
          steps.push({ kind: '.', field: t.text.slice(1), pos: t.pos });
        } else if (t.type === '.') {
          k++;
          const open = tokens[k++];
          const expr = logic();
          close(open);
          steps.push({ kind: '.()', expr, pos: t.pos });
        } else if ((t.type === '(' || t.type === '{') && !round) {
          k++;
          steps.push({ kind: t.type === '(' ? '()' : '{}', args: args(t), pos: t.pos });
        } else break;
      }
      if (!steps.length || (steps.length === 1 && base.type === 'call')) return base;
      return { type: 'get', name: base.name, steps, pos: base.pos };
    };
    // @name, or @(a, b) body: the body runs when the handle is called. text: the source, to show it as written.
    const handle = (at) => {
      if (peek().type === 'name') {
        const n = tokens[k++];
        return { type: 'handle', name: n.text, text: `@${n.text}`, pos: at.pos };
      }
      if (peek().type !== '(') fail(peek());
      const open = tokens[k++];
      const params = [];
      if (peek().type !== ')') {
        for (;;) {
          const p = tokens[k++];
          // An input is a name, and not a word of the language such as end. ~ is an input that is not used, as in
          // MATLAB: @(~, y) y.
          if (p.type !== '~' && (p.type !== 'name' || WORD.test(p.text))) fail(p);
          if (p.type === 'name' && params.includes(p.text)) throw new AlistiError('nametwice', p.pos, p.text);
          params.push(p.text);
          if (peek().type !== ',') break;
          k++;
        }
      }
      close(open);
      // The body is outside the index where the handle is written.
      const outer = indexed;
      indexed = 0;
      const body = logic();
      indexed = outer;
      const last = tokens[k - 1];
      return { type: 'lambda', params, body, text: oneLine(text.slice(at.pos, last.pos + last.text.length)), pos: at.pos };
    };
    // [ rows ] or { rows }, with the [ or { already read. A , may end a row, as in [1, 2, ] and [1, 2,; 3, 4], but two
    // in a row are an error, as MATLAB. Empty rows are left out.
    const matrix = (open) => {
      const shut = open.type === '[' ? ']' : '}';
      const rows = [];
      let items = [];
      for (;;) {
        const t = peek();
        if (t.type === shut || t.type === 'end') break;
        if (t.type === ';') {
          k++;
          if (items.length) rows.push(items);
          items = [];
          continue;
        }
        items.push(logic());
        if (peek().type === ',') {
          k++;
          if (peek().type === ',' || peek().type === 'end') fail(peek());
        } else if (peek().type !== ';' && peek().type !== shut) {
          if (peek().type === 'end') break;
          // An = on a line after the [ : the ] was forgotten.
          if (peek().type === '=' && text.slice(open.pos, peek().pos).includes('\n')) throw new AlistiError(open.type === '[' ? 'bracket' : 'brace', open.pos);
          fail(peek());
        }
      }
      if (items.length) rows.push(items);
      close(open);
      return { type: shut === ']' ? 'matrix' : 'cell', rows, pos: open.pos };
    };
    // name ( args ), with the name already read.
    const call = (name) => ({ type: 'call', name: name.text, args: args(tokens[k++]), pos: name.pos });
    // The values up to the ) or } that closes open, already read. A value may be a lone :. An index { } has one value
    // at least.
    const args = (open) => {
      const shut = open.type === '(' ? ')' : '}';
      const list = [];
      indexed++;
      if (peek().type !== shut || shut === '}') {
        for (;;) {
          const t = peek();
          if (t.type === ':' && (tokens[k + 1].type === ',' || tokens[k + 1].type === shut)) {
            k++;
            list.push({ type: 'all', pos: t.pos });
          } else {
            list.push(logic());
          }
          if (peek().type !== ',') break;
          k++;
        }
      }
      indexed--;
      close(open);
      return list;
    };
    // The right side of ^: signs, then a primary.
    const UNARY = { '-': 'neg', '+': 'pos', '~': 'not' };
    const operand = () => {
      const t = peek();
      if (!UNARY[t.type]) return primary();
      k++;
      return { type: UNARY[t.type], arg: operand(), pos: t.pos };
    };
    const power = () => {
      let left = primary();
      for (;;) {
        const t = peek();
        if (t.type === "'") {
          k++;
          left = { type: t.text === ".'" ? ".'" : "'", arg: left, pos: t.pos };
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
      if (!UNARY[t.type]) return power();
      k++;
      return { type: UNARY[t.type], arg: unary(), pos: t.pos };
    };
    const term = () => {
      let left = unary();
      while (['*', '/', '\\', '.*', './', '.\\'].includes(peek().type)) {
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
    // The logic levels, each left to right over the one above it.
    const logic = (level = 0) => {
      if (level === LEVELS.length) return range();
      let left = logic(level + 1);
      while (LEVELS[level].includes(peek().type)) {
        const t = tokens[k++];
        left = { type: t.type, left, right: logic(level + 1), pos: t.pos };
      }
      return left;
    };

    // [a, b] = value: the outputs, when = follows the ] that closes the first [. Each is a name, or ~ to skip it.
    const outputs = () => {
      if (tokens[0].type !== '[') return null;
      let depth = 0;
      let j = 0;
      for (; j < tokens.length && tokens[j].type !== 'end'; j++) {
        const type = tokens[j].type;
        if (type === '[' || type === '(' || type === '{') depth++;
        if ((type === ']' || type === ')' || type === '}') && --depth === 0) break;
      }
      if (depth !== 0 || tokens[j + 1].type !== '=') return null;
      k = 1;
      const targets = [];
      for (;;) {
        const t = tokens[k++];
        if (t.type === 'name') targets.push(reach(peek().type === '(' ? call(t) : { type: 'name', name: t.text, pos: t.pos }));
        else if (t.type === '~') targets.push(null);
        else fail(t);
        const sep = tokens[k++];
        if (sep.type === ']') break;
        if (sep.type !== ',') fail(sep);
      }
      k++; // the =
      return { type: 'multi', targets, value: logic(), pos: tokens[0].pos };
    };

    if (peek().type === 'end') throw new AlistiError('end', 0);
    let tree = outputs() || logic();
    if (tree.type !== 'multi' && peek().type === '=') {
      const eq = tokens[k++];
      if (tree.paren || !['name', 'call', 'get'].includes(tree.type)) fail(eq);
      const value = logic();
      tree = tree.type === 'name'
        ? { type: 'set', name: tree.name, value, pos: tree.pos }
        : tree.type === 'get' ? { type: 'setget', name: tree.name, steps: tree.steps, value, pos: tree.pos }
          : { type: 'setindex', name: tree.name, args: tree.args, value, pos: tree.pos };
    }
    if (peek().type === ';') {
      k++;
      tree.quiet = true;
    }
    if (partial) return { tree, stop: peek().type === 'end' ? null : peek().pos };
    if (peek().type !== 'end') fail(peek());
    return tree;
  };

  // The tree in one line, with the numbers as written. Example: show(parse('a = 1+2*sin(x)')) is '(= a (+ 1 (* 2 (sin x))))'.
  // [1 2] is (vec 1 2), [1 2; 3 4] is (rows (vec 1 2) (vec 3 4)), a:b is (: a b), x' is (' x), x.' is (.' x), a lone : is :.
  // {1 2; 3} is (cell (vec 1 2) (vec 3)), s.a{2} is (get s .a {2}), s.(n) is (get s .(n)).
  // x(1) = 2 is (= (x 1) 2). [m, ~] = max(x) is (= [m ~] (max x)). A line that ends with ; is (; tree).
  const show = (node, root = true) => {
    const sub = (n) => show(n, false);
    if (root && node.quiet) return `(; ${show(node, false)})`;
    if (node.type === 'num' || node.type === 'char' || node.type === 'string') return node.text;
    if (node.type === 'name') return node.name;
    if (node.type === 'all') return ':';
    if (node.type === 'handle') return node.text;
    if (node.type === 'lambda') return `(@ (${node.params.join(' ')}) ${sub(node.body)})`;
    if (node.type === 'matrix') {
      const vec = (items) => `(${['vec', ...items.map(sub)].join(' ')})`;
      return node.rows.length <= 1 ? vec(node.rows[0] || []) : `(rows ${node.rows.map(vec).join(' ')})`;
    }
    if (node.type === 'cell') return `(${['cell', ...node.rows.map((items) => `(${['vec', ...items.map(sub)].join(' ')})`)].join(' ')})`;
    if (node.type === 'get') {
      const step = (t) => (t.kind === '.' ? `.${t.field}` : t.kind === '.()' ? `.(${sub(t.expr)})` : `${t.kind[0]}${t.args.map(sub).join(' ')}${t.kind[1]}`);
      return `(get ${[node.name, ...node.steps.map(step)].join(' ')})`;
    }
    if (node.type === 'setget') return `(= ${show({ type: 'get', name: node.name, steps: node.steps }, false)} ${sub(node.value)})`;
    if (node.type === 'call') return `(${[node.name, ...node.args.map(sub)].join(' ')})`;
    if (node.type === 'range') return `(: ${[node.start, node.step, node.stop].filter(Boolean).map(sub).join(' ')})`;
    if (node.type === 'set') return `(= ${node.name} ${sub(node.value)})`;
    if (node.type === 'multi') return `(= [${node.targets.map((t) => (t ? sub(t) : '~')).join(' ')}] ${sub(node.value)})`;
    if (node.type === 'setindex') return `(= (${[node.name, ...node.args.map(sub)].join(' ')}) ${sub(node.value)})`;
    if (node.arg) return `(${node.type} ${sub(node.arg)})`;
    return `(${node.type} ${sub(node.left)} ${sub(node.right)})`;
  };

  A.AlistiError = AlistiError;
  // MATLAB's command syntax, for rng and the figure words that take one: hold on is hold('on') and rng default is
  // rng('default'). A name of these, a word of letters, then maybe ; and a comment. Other lines stay as they are.
  const COMMAND = /^(\s*)(rng|hold|grid|box|axis|legend|colorbar|colormap|shading|xlim|ylim|zlim|clim|rlim|thetalim|warning|yyaxis|xscale|yscale|zscale|xticks|yticks|xticklabels|yticklabels|close|cla|drawnow)(\s+)([A-Za-z]+)(\s*;?\s*(?:%.*)?)$/;
  // axis takes some words, as axis equal tight.
  const WORDS = /^(\s*)axis((?:\s+[A-Za-z][A-Za-z0-9]*)+)(\s*;?\s*(?:%.*)?)$/;
  const command = (text) => {
    const w = WORDS.exec(text);
    if (w) return `${w[1]}axis(${w[2].trim().split(/\s+/).map((v) => `'${v}'`).join(', ')})${w[3]}`;
    const m = COMMAND.exec(text);
    return m ? `${m[1]}${m[2]}('${m[4]}')${m[5]}` : text;
  };

  A.syntax = { command, tokenize, parse, show, quoted, uncomment, blank, statements, code, lines, place };
})(globalThis.Alisti = globalThis.Alisti || {});
