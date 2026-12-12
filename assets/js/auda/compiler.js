/*
  Auda Compiler

  Copyright (c) 2026, Augusto Damasceno.
  All rights reserved.

  SPDX-License-Identifier: BSD-2-Clause
*/
/* Auda language: source text -> tokens -> tree -> instructions for the stack machine. */
import { optimize } from './optimizer.js';

export class AudaError extends Error {
  constructor(code, pos, values = {}) {
    super(code);
    this.code = code;
    this.pos = pos;
    this.values = values;
  }
}

const KEYWORDS = new Set(['if', 'then', 'else', 'and', 'or', 'not', 'true', 'false', 'nil', 'while', 'for', 'to', 'return', 'break', 'continue']);
// Built-in functions and their number of arguments.
export const BUILTINS = new Map(Object.entries({
  print: 1, len: 1, push: 2, str: 1, type: 1, sqrt: 1, abs: 1, floor: 1, round: 1, ln: 1, exp: 1, sin: 1, cos: 1, min: 2, max: 2, ieee754: 2, memset: 2, memget: 1, swap: 2,
  pixel: 3, key: 0, wait: 1, every: 2, onkey: 1, gc: 0,
}));
export const CONSTANTS = new Map([['pi', Math.PI]]);
// Words the Auda screen uses as commands.
export const COMMANDS = ['help', 'step', 'hardware', 'save', 'load', 'reset', 'clear', 'exit'];
const reserved = (name) => BUILTINS.has(name) || CONSTANTS.has(name) || COMMANDS.includes(name);

const OPERATORS = ['==', '!=', '<=', '>=', '+', '-', '*', '/', '%', '^', '<', '>', '=', '(', ')', '[', ']', '{', '}', ',', ';'];
const ESCAPES = { n: '\n', t: '\t', '"': '"', '\\': '\\' };

export const tokenize = (src) => {
  const out = [];
  const open = [];             // brackets not closed yet
  let i = 0;
  while (i < src.length) {
    const rest = src.slice(i);
    const ch = src[i];
    let m;
    if ((m = /^[ \t\r]+/.exec(rest))) { i += m[0].length; continue; }
    if (ch === '\n') {
      // A new line ends a statement, except inside ( ) and [ ].
      if (open.at(-1) !== '(' && open.at(-1) !== '[') out.push({ kind: 'op', value: ';', pos: i });
      i++;
      continue;
    }
    if (ch === '#') { while (i < src.length && src[i] !== '\n') i++; continue; }
    if ((m = /^(0[xX][0-9a-fA-F]+|0[bB][01]+|(\d+\.?\d*|\.\d+)([eE][+-]?\d+)?)/.exec(rest))) {
      const after = src[i + m[0].length];
      if (after !== undefined && /[\p{L}\p{N}_.]/u.test(after)) throw new AudaError('badNumber', i);
      const value = Number(m[0]);
      if (!Number.isFinite(value)) throw new AudaError('tooBig', i);
      out.push({ kind: 'num', value, pos: i, text: m[0] });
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
    if ('([{'.includes(op)) open.push(op);
    else if (')]}'.includes(op)) open.pop();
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
  const unexpected = () => (peek().kind === 'end' || src[peek().pos] === '\n' ? new AudaError('unexpectedEnd', peek().pos) : new AudaError('unexpected', peek().pos, { token: peek().kind === 'str' ? `"${peek().value}"` : peek().value }));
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
  let inFunction = false;
  let loops = 0;
  let blocks = 0;
  // { statement; statement }
  const block = () => {
    const { pos } = take('{');
    if (++depth > 200) throw new AudaError('tooNested', pos);
    blocks++;
    const body = [];
    while (!is('}')) {
      if (is(';')) { at++; continue; }
      const st = statement();
      body.push(st);
      if (!is('}') && !endsInBlock(st)) take(';');
    }
    at++;
    blocks--;
    depth--;
    return { kind: 'block', body, pos };
  };
  const loop = () => {
    loops++;
    const body = block();
    loops--;
    return body;
  };
  const endsInBlock = (st) => ['while', 'for', 'ifs'].includes(st.kind) || (st.kind === 'def' && st.body.kind === 'block');
  // An if with { } is a statement. The one with then and else is an expression.
  const ifStatement = () => {
    const start = at;
    const { pos } = take('if');
    const test = expr(0);
    if (!is('{')) {
      at = start;
      return null;
    }
    const yes = block();
    let n = 0;
    while (is(';', n)) n++;
    if (!is('else', n)) return { kind: 'ifs', test, yes, no: null, pos };
    at += n + 1;
    if (!is('if')) return { kind: 'ifs', test, yes, no: block(), pos };
    const next = ifStatement();
    if (!next) throw unexpected();
    return { kind: 'ifs', test, yes, no: { kind: 'block', body: [next], pos: next.pos }, pos };
  };
  const statement = () => {
    const t = peek();
    if (is('while')) {
      at++;
      const test = expr(0);
      return { kind: 'while', test, body: loop(), pos: t.pos };
    }
    if (is('for')) {
      at++;
      const name = peek();
      if (name.kind !== 'id') throw unexpected();
      checkName(name);
      at++;
      take('=');
      const from = expr(0);
      take('to');
      const to = expr(0);
      return { kind: 'for', name: name.value, from, to, body: loop(), pos: t.pos };
    }
    if (is('if')) {
      const st = ifStatement();
      if (st) return st;
    }
    if (is('break') || is('continue')) {
      if (!loops) throw new AudaError('notInLoop', t.pos, { word: t.value });
      at++;
      return { kind: t.value, pos: t.pos };
    }
    if (is('return')) {
      if (!inFunction) throw new AudaError('notInFunction', t.pos);
      at++;
      const value = is(';') || is('}') ? { kind: 'value', value: null, pos: t.pos } : expr(0);
      return { kind: 'return', value, pos: t.pos };
    }
    if (isDefinition()) {
      if (blocks) throw new AudaError('defInBlock', t.pos);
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
      if (!is('{')) return { kind: 'def', name: t.value, params, body: expr(0), pos: t.pos };
      inFunction = true;
      const body = block();
      inFunction = false;
      return { kind: 'def', name: t.value, params, body, pos: t.pos };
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
    const st = statement();
    program.push(st);
    if (peek().kind !== 'end' && !endsInBlock(st)) take(';');
  }
  return program;
};

// The names a block gives a value to. In a function they are its local variables.
export const assigned = (st, out = []) => {
  if (st === null) return out;
  if ((st.kind === 'assign' || st.kind === 'for') && !out.includes(st.name)) out.push(st.name);
  if (st.kind === 'block') st.body.forEach((x) => assigned(x, out));
  if (st.kind === 'while' || st.kind === 'for') assigned(st.body, out);
  if (st.kind === 'ifs') { assigned(st.yes, out); assigned(st.no, out); }
  return out;
};

// True when the text is the beginning of something that goes on in the next line.
export const isOpen = (src) => {
  try {
    const depth = tokenize(src).reduce((n, t) => (t.kind !== 'op' ? n : '([{'.includes(t.value) ? n + 1 : ')]}'.includes(t.value) ? n - 1 : n), 0);
    return depth > 0;
  } catch (e) {
    return false;
  }
};

// A code object also has the names of its local variables.
// Instructions: { op, arg, n, pos, node }, where node is the part of the tree it came from. A code object has a name,
// its parameters, its tree, its instructions and the list of codes of its line, with the main one first.
export const compile = (src, optimized = false) => {
  try {
    // The whole program is checked, even the parts that are removed later.
    const code = generate(src, { kind: 'program', body: parse(src), pos: src.length }, false);
    if (!optimized) return code;
    try {
      return generate(src, optimize(code.tree, CONSTANTS).tree, true);
    } catch (e) {
      // Too deep for the optimizer, so it stays as it is.
      if (e instanceof RangeError) return code;
      throw e;
    }
  } catch (e) {
    // The stack of the browser has a limit, and very long expressions pass it.
    throw e instanceof RangeError ? new AudaError('tooLong', 0) : e;
  }
};
// The code of a line as it is, the one after the optimizer, and what changed between them.
export const compare = (src) => {
  const before = compile(src);
  return { before, after: compile(src, true), changes: optimize(before.tree, CONSTANTS).changes };
};
const generate = (src, program, optimized) => {
  const unit = [];
  const build = (name, params, locals, tree, emitBody) => {
    const code = { name, params, locals, src, unit, tree, optimized, ins: [] };
    unit.push(code);
    const emit = (op, node, arg, n, pos = node.pos) => code.ins.push({ op, pos, arg, n, node }) - 1;
    // Where a name is in the frame: the arguments, then two cells of the call, then the local variables.
    const slot = (n) => (params.includes(n) ? params.indexOf(n) : locals.includes(n) ? params.length + 2 + locals.indexOf(n) : -1);
    const patch = (i) => { code.ins[i].arg = code.ins.length; };
    const gen = (e) => {
      switch (e.kind) {
        case 'num': case 'value': emit('PUSH', e, e.value); break;
        case 'str': emit('TEXT', e, e.value); break;
        case 'name':
          if (slot(e.name) >= 0) emit('LOCAL', e, e.name, slot(e.name));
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
          if (e.callee.kind === 'name' && BUILTINS.has(e.callee.name) && slot(e.callee.name) < 0) {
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
    const assign = (n, node) => (slot(n) >= 0 ? emit('SETLOCAL', node, n, slot(n)) : emit('STORE', node, n));
    const read = (n, node) => (slot(n) >= 0 ? emit('LOCAL', node, n, slot(n)) : emit('LOAD', node, n));
    const inMain = name === 'main' && tree.kind === 'program';
    const loops = [];            // jumps of break and continue that wait for their target
    const statement = (st) => {
      switch (st.kind) {
        case 'block': st.body.forEach(statement); break;
        case 'def': {
          // A name is local even when the optimizer removed what gives it a value.
          const whole = (st.old ?? st).body;
          const own = whole.kind === 'block' ? assigned(whole).filter((n) => !st.params.includes(n)) : [];
          emit('DEF', st, build(st.name, st.params, own, st, (g, em, body) => {
            if (own.length) em('ENTER', st, own.length);
            if (st.body.kind === 'block') {
              body(st.body);
              em('PUSH', st, null);
              em('RET', st);
            } else {
              g(st.body);
              em('RET', st, undefined, undefined, st.body.pos);
            }
          }));
          break;
        }
        case 'assign': gen(st.value); assign(st.name, st); break;
        case 'setIndex': gen(st.list); gen(st.index); gen(st.value); emit('SETIDX', st); break;
        case 'return': gen(st.value); emit('RET', st); break;
        case 'break': case 'continue': loops.at(-1)[st.kind].push(emit('JUMP', st)); break;
        case 'ifs': {
          gen(st.test);
          const no = emit('JUMPF', st, undefined, undefined, st.test.pos);
          statement(st.yes);
          if (st.no) {
            const end = emit('JUMP', st);
            patch(no);
            statement(st.no);
            patch(end);
          } else patch(no);
          break;
        }
        case 'while': {
          const top = code.ins.length;
          loops.push({ break: [], continue: [] });
          const outs = [];
          if (!st.forever) {
            gen(st.test);
            outs.push(emit('JUMPF', st, undefined, undefined, st.test.pos));
          }
          statement(st.body);
          const { break: breaks, continue: continues } = loops.pop();
          continues.forEach((i) => { code.ins[i].arg = top; });
          emit('JUMP', st, top);
          [...outs, ...breaks].forEach(patch);
          break;
        }
        case 'for': {
          // The limit stays on the stack while the loop runs.
          gen(st.from);
          assign(st.name, st);
          gen(st.to);
          const top = code.ins.length;
          loops.push({ break: [], continue: [] });
          emit('DUP', st);
          read(st.name, st);
          emit('GE', st);
          const out = emit('JUMPF', st);
          statement(st.body);
          const { break: breaks, continue: continues } = loops.pop();
          continues.forEach(patch);
          read(st.name, st);
          emit('PUSH', st, 1);
          emit('ADD', st);
          assign(st.name, st);
          emit('JUMP', st, top);
          [out, ...breaks].forEach(patch);
          emit('POP', st);
          break;
        }
        default:
          gen(st.value);
          emit(inMain ? 'SHOW' : 'POP', st);
      }
    };
    emitBody(gen, emit, statement);
    return code;
  };

  return build('main', [], [], program, (gen, emit, statement) => {
    program.body.forEach(statement);
    emit('END', program);
  });
};
