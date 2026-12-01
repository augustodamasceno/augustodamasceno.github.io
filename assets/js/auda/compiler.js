/* Copyright (c) 2026 Augusto Damasceno
   SPDX-License-Identifier: BSD-2-Clause */
/* Auda language: source text -> tokens -> tree -> instructions for the stack machine. */
export class AudaError extends Error {
  constructor(code, pos, values = {}) {
    super(code);
    this.code = code;
    this.pos = pos;
    this.values = values;
  }
}

const KEYWORDS = new Set(['if', 'then', 'else', 'and', 'or', 'not', 'true', 'false', 'nil']);
// Built-in functions and their number of arguments.
export const BUILTINS = new Map(Object.entries({
  print: 1, len: 1, push: 2, str: 1, type: 1, sqrt: 1, abs: 1, floor: 1, round: 1, ln: 1, exp: 1, sin: 1, cos: 1, min: 2, max: 2, ieee754: 2, memset: 2, gc: 0,
}));
const CONSTANTS = new Map([['pi', Math.PI]]);
// Words the Auda screen uses as commands.
export const COMMANDS = ['help', 'step', 'hardware', 'save', 'load', 'reset', 'clear', 'exit'];
const reserved = (name) => BUILTINS.has(name) || CONSTANTS.has(name) || COMMANDS.includes(name);

const OPERATORS = ['==', '!=', '<=', '>=', '+', '-', '*', '/', '%', '^', '<', '>', '=', '(', ')', '[', ']', ',', ';'];
const ESCAPES = { n: '\n', t: '\t', '"': '"', '\\': '\\' };

export const tokenize = (src) => {
  const out = [];
  let i = 0;
  while (i < src.length) {
    const rest = src.slice(i);
    const ch = src[i];
    let m;
    if ((m = /^[ \t\r]+/.exec(rest))) { i += m[0].length; continue; }
    if (ch === '\n') { out.push({ kind: 'op', value: ';', pos: i }); i++; continue; }
    if (ch === '#') { while (i < src.length && src[i] !== '\n') i++; continue; }
    if ((m = /^(0[xX][0-9a-fA-F]+|0[bB][01]+|(\d+\.?\d*|\.\d+)([eE][+-]?\d+)?)/.exec(rest))) {
      const after = src[i + m[0].length];
      if (after !== undefined && /[\p{L}\p{N}_.]/u.test(after)) throw new AudaError('badNumber', i);
      const value = Number(m[0]);
      if (!Number.isFinite(value)) throw new AudaError('tooBig', i);
      out.push({ kind: 'num', value, pos: i });
      i += m[0].length;
      continue;
    }
    if ((m = /^[\p{L}_][\p{L}\p{N}_]*/u.exec(rest))) {
      out.push({ kind: KEYWORDS.has(m[0]) ? 'key' : 'id', value: m[0], pos: i });
      i += m[0].length;
      continue;
    }
    if (ch === '"') {
      const start = i++;
      let text = '';
      while (src[i] !== '"') {
        if (i >= src.length || src[i] === '\n') throw new AudaError('openString', start);
        if (src[i] === '\\') {
          i++;
          if (!Object.hasOwn(ESCAPES, src[i] ?? '')) throw new AudaError('badEscape', i - 1);
          text += ESCAPES[src[i]];
        } else text += src[i];
        i++;
      }
      i++;
      out.push({ kind: 'str', value: text, pos: start });
      continue;
    }
    const op = OPERATORS.find((x) => rest.startsWith(x));
    if (!op) throw new AudaError('badChar', i, { char: String.fromCodePoint(src.codePointAt(i)) });
    out.push({ kind: 'op', value: op, pos: i });
    i += op.length;
  }
  out.push({ kind: 'end', value: '', pos: src.length });
  return out;
};

// Binary operators: [precedence, instruction].
const BINARY = {
  or: [1, 'OR'], and: [2, 'AND'],
  '==': [4, 'EQ'], '!=': [4, 'NE'], '<': [4, 'LT'], '<=': [4, 'LE'], '>': [4, 'GT'], '>=': [4, 'GE'],
  '+': [5, 'ADD'], '-': [5, 'SUB'], '*': [6, 'MUL'], '/': [6, 'DIV'], '%': [6, 'MOD'], '^': [8, 'POW'],
};

export const parse = (src) => {
  const tokens = tokenize(src);
  let at = 0;
  let depth = 0;
  const peek = (n = 0) => tokens[Math.min(at + n, tokens.length - 1)];
  const is = (value, n = 0) => (peek(n).kind === 'op' || peek(n).kind === 'key') && peek(n).value === value;
  const unexpected = () => (peek().kind === 'end' ? new AudaError('unexpectedEnd', peek().pos) : new AudaError('unexpected', peek().pos, { token: peek().kind === 'str' ? `"${peek().value}"` : peek().value }));
  const take = (value) => {
    if (!is(value)) throw unexpected();
    return tokens[at++];
  };
  const list = (close) => {
    const items = [];
    while (!is(close)) {
      items.push(expr(0));
      if (!is(close)) take(',');
    }
    take(close);
    return items;
  };

  const primary = () => {
    const t = peek();
    if (t.kind === 'num' || t.kind === 'str') { at++; return { kind: t.kind, value: t.value, pos: t.pos }; }
    if (t.kind === 'id') { at++; return { kind: 'name', name: t.value, pos: t.pos }; }
    if (is('true') || is('false')) { at++; return { kind: 'value', value: t.value === 'true', pos: t.pos }; }
    if (is('nil')) { at++; return { kind: 'value', value: null, pos: t.pos }; }
    if (is('(')) {
      at++;
      const inner = expr(0);
      take(')');
      return inner;
    }
    if (is('[')) { at++; return { kind: 'list', items: list(']'), pos: t.pos }; }
    if (is('if')) {
      at++;
      const test = expr(0);
      take('then');
      const yes = expr(0);
      take('else');
      return { kind: 'if', test, yes, no: expr(0), pos: t.pos };
    }
    if (is('-')) { at++; return { kind: 'unary', op: 'NEG', value: expr(7), pos: t.pos }; }
    if (is('not')) { at++; return { kind: 'unary', op: 'NOT', value: expr(3), pos: t.pos }; }
    throw unexpected();
  };

  function expr(min) {
    if (++depth > 200) throw new AudaError('tooNested', peek().pos);
    let left = primary();
    for (;;) {
      const t = peek();
      if (is('(')) { at++; left = { kind: 'call', callee: left, args: list(')'), pos: left.pos }; continue; }
      if (is('[')) {
        at++;
        const index = expr(0);
        take(']');
        left = { kind: 'index', list: left, index, pos: t.pos };
        continue;
      }
      const rule = t.kind === 'op' || t.kind === 'key' ? BINARY[t.value] : undefined;
      if (!rule || rule[0] < min) break;
      at++;
      // ^ groups from the right, the others from the left.
      const right = expr(t.value === '^' ? rule[0] : rule[0] + 1);
      left = { kind: 'binary', op: rule[1], left, right, pos: t.pos };
    }
    depth--;
    return left;
  }

  const checkName = (t) => { if (reserved(t.value)) throw new AudaError('reserved', t.pos, { name: t.value }); };

  // f(a, b) = expression
  const isDefinition = () => {
    if (peek().kind !== 'id' || !is('(', 1)) return false;
    let n = 2;
    while (peek(n).kind === 'id' || is(',', n)) n++;
    return is(')', n) && is('=', n + 1);
  };
  const statement = () => {
    const t = peek();
    if (isDefinition()) {
      checkName(t);
      at += 2;
      const params = [];
      while (!is(')')) {
        const p = peek();
        if (p.kind !== 'id') throw unexpected();
        checkName(p);
        if (params.includes(p.value)) throw new AudaError('repeatedParam', p.pos, { name: p.value });
        params.push(p.value);
        at++;
        if (!is(')')) {
          take(',');
          if (is(')')) throw unexpected();
        }
      }
      take(')');
      take('=');
      return { kind: 'def', name: t.value, params, body: expr(0), pos: t.pos };
    }
    const left = expr(0);
    if (!is('=')) return { kind: 'show', value: left, pos: left.pos };
    const eq = take('=');
    if (left.kind === 'name') {
      checkName({ value: left.name, pos: left.pos });
      return { kind: 'assign', name: left.name, value: expr(0), pos: left.pos };
    }
    if (left.kind === 'index') return { kind: 'setIndex', list: left.list, index: left.index, value: expr(0), pos: left.pos };
    throw new AudaError('badTarget', eq.pos);
  };

  const program = [];
  while (peek().kind !== 'end') {
    if (is(';')) { at++; continue; }
    program.push(statement());
    if (peek().kind !== 'end') take(';');
  }
  return program;
};

// Instructions: { op, arg, n, pos, node }, where node is the part of the tree it came from. A code object has a name,
// its parameters, its tree, its instructions and the list of codes of its line, with the main one first.
export const compile = (src) => {
  const unit = [];
  const build = (name, params, tree, emitBody) => {
    const code = { name, params, src, unit, tree, ins: [] };
    unit.push(code);
    const emit = (op, node, arg, n, pos = node.pos) => code.ins.push({ op, pos, arg, n, node }) - 1;
    const patch = (i) => { code.ins[i].arg = code.ins.length; };
    const gen = (e) => {
      switch (e.kind) {
        case 'num': case 'value': emit('PUSH', e, e.value); break;
        case 'str': emit('TEXT', e, e.value); break;
        case 'name':
          if (params.includes(e.name)) emit('LOCAL', e, e.name, params.indexOf(e.name));
          else if (CONSTANTS.has(e.name)) emit('PUSH', e, CONSTANTS.get(e.name));
          else if (BUILTINS.has(e.name)) throw new AudaError('needsCall', e.pos, { name: e.name });
          else emit('LOAD', e, e.name);
          break;
        case 'list': e.items.forEach(gen); emit('LIST', e, e.items.length); break;
        case 'unary': gen(e.value); emit(e.op, e); break;
        case 'index': gen(e.list); gen(e.index); emit('INDEX', e); break;
        case 'binary':
          gen(e.left);
          if (e.op === 'AND' || e.op === 'OR') {
            const jump = emit(e.op, e);
            gen(e.right);
            emit('BOOL', e);
            patch(jump);
          } else {
            gen(e.right);
            emit(e.op, e);
          }
          break;
        case 'if': {
          gen(e.test);
          const no = emit('JUMPF', e, undefined, undefined, e.test.pos);
          gen(e.yes);
          const end = emit('JUMP', e);
          patch(no);
          gen(e.no);
          patch(end);
          break;
        }
        case 'call':
          if (e.callee.kind === 'name' && BUILTINS.has(e.callee.name) && !params.includes(e.callee.name)) {
            const need = BUILTINS.get(e.callee.name);
            if (need !== e.args.length) throw new AudaError('argCount', e.pos, { name: e.callee.name, need, got: e.args.length });
            e.args.forEach(gen);
            emit('NATIVE', e, e.callee.name, need);
          } else {
            gen(e.callee);
            e.args.forEach(gen);
            emit('CALL', e, e.args.length);
          }
          break;
      }
    };
    emitBody(gen, emit);
    return code;
  };

  const program = { kind: 'program', body: parse(src), pos: src.length };
  return build('main', [], program, (gen, emit) => {
    for (const s of program.body) {
      if (s.kind === 'def') {
        emit('DEF', s, build(s.name, s.params, s, (g, em) => { g(s.body); em('RET', s, undefined, undefined, s.body.pos); }));
      } else if (s.kind === 'assign') {
        gen(s.value);
        emit('STORE', s, s.name);
      } else if (s.kind === 'setIndex') {
        gen(s.list);
        gen(s.index);
        gen(s.value);
        emit('SETIDX', s);
      } else {
        gen(s.value);
        emit('SHOW', s);
      }
    }
    emit('END', program);
  });
};
