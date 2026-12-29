/*
  Alisti Program

  Copyright (c) 2026, Augusto Damasceno.
  All rights reserved.

  SPDX-License-Identifier: BSD-2-Clause
*/
/* Runs a script or a line of the command line: statements, if/elseif/else/end, switch/case/otherwise/end, try/catch/end, for/end,
 * while/end, break, continue, return, and functions at the end of a script, as MATLAB. Needs syntax.js, matrix.js,
 * workspace.js and engine.js.
 * Tests: alisti/tests/engine.test.js (programs) and test_engine.py.
 *
 * The whole text is parsed before anything runs, as MATLAB does with a script: a syntax error on any line stops it
 * all. Statements are split by line, ; and , as on the command line, so if x > 0, y = 1; end fits on one line.
 * A for loop takes the columns of its value one at a time; a:b gives its values one at a time and need not fit in
 * memory. A statement can go on over several lines (syntax.lines). switch runs the first case whose value is the same
 * number or the same text as its own; a case with a cell array takes any value in it. if and while take a value as true
 * when all of it is not 0 and it is not empty, as MATLAB.
 * try runs its lines, and at the first error goes on after catch. catch err keeps the error in err (language.js). With no catch
 * the error is left behind.
 * function y = f(x) ... end, function [a, b] = g(x, y) ... end and function h(x) ... end go after the other lines of a
 * script, as MATLAB requires. Each call runs in a new workspace with its own variables. A last
 * input varargin takes any more values in a cell array, and a last output varargout gives more outputs from one. */
(function (A) {
  'use strict';
  const KEYWORD = /^(\s*)(if|elseif|else|end|for|while|break|continue|function|return|switch|case|otherwise|try|catch)(?![A-Za-z0-9_])/;
  const NAME = /^[A-Za-z][A-Za-z0-9_]*$/;
  // function, function name(a, b), function y = name(...), function [a, b] = name(...).
  const HEADER = /^\s*(?:(?:\[([^\]]*)\]|([A-Za-z][A-Za-z0-9_]*))\s*=\s*)?([A-Za-z][A-Za-z0-9_]*)\s*(?:\(([^)]*)\))?\s*;?\s*$/;
  const fail = (code, pos, text = '', count = 0) => new A.AlistiError(code, pos, text, count);
  // Calls inside calls may use up the stack of the browser before 100 levels: Chromium tells it with a RangeError, or with a
  // SyntaxError from a regular expression, and Firefox with an InternalError. run gives the error stack for them.
  const overflow = (e) => e instanceof Error && (e.name === 'InternalError' || e.message.includes('call stack') || e.message.includes('Stack overflow'));
  // An error with its line, set by the innermost statement, and at, which added to pos gives the column. from is the line
  // where the statement starts: the error may be on a later one. spot: { line, offset, parts } of the statement, with
  // parts from syntax.lines when it was written over several lines.
  // An error of JavaScript only keeps its spot, since the stack may have no room left for more.
  const where = (e, spot) => {
    if (e instanceof Error && !(e instanceof A.AlistiError) && !e.spot) e.spot = spot;
    const { line, offset, parts } = spot;
    if (e instanceof A.AlistiError && e.line === undefined) {
      const p = parts && A.syntax.place(parts, offset + (e.pos || 0));
      e.from = line;
      e.line = p ? p.line : line;
      e.at = p ? p.col - (e.pos || 0) : offset;
    }
    return e;
  };

  // The program of a text: { body, functions }. isCommand(text) marks the commands of the page (clc, clear...), which
  // run as they are. Throws AlistiError with line and at.
  const parseAll = (source, isCommand = () => false) => {
    const root = { kind: 'root', body: [], line: 0 };
    const stack = [root];
    const top = () => stack[stack.length - 1];
    const functions = new Map();
    let ended = false; // a function has started: only functions may follow
    // The loop around a break or continue, inside the same function.
    const inLoop = () => {
      for (let i = stack.length - 1; i > 0; i--) {
        if (stack[i].kind === 'for' || stack[i].kind === 'while') return true;
        if (stack[i].kind === 'function') return false;
      }
      return false;
    };
    const { list, open: left } = A.syntax.lines(source);
    for (const joined of list) {
      const { parts } = joined;
      for (const { text, offset } of A.syntax.statements(joined.text)) {
        const spot = parts.length > 1
          ? { line: A.syntax.place(parts, offset + text.search(/\S/)).line, offset, parts } : { line: parts[0].line, offset };
        try {
          statement(text, spot);
        } catch (e) {
          throw where(e, spot);
        }
      }
    }
    if (left) throw where(fail(left.code, 0), { line: left.line, offset: 0 });
    // The value after a keyword. partial: a statement may follow it with no comma, as in if x > 2 r = 1; end, which
    // MATLAB takes. Then it gives { tree, stop }, with the column where that statement starts, or null.
    function expression(text, start, partial = false) {
      // The keyword becomes spaces, so columns stay those of the statement.
      const rest = ' '.repeat(start) + text.slice(start);
      if (!rest.replace(/;\s*$/, '').trim()) throw fail('end', text.length);
      const { tree, stop } = A.syntax.parse(rest, true);
      if (tree.type === 'set' || tree.type === 'setindex' || tree.type === 'setget' || tree.type === 'multi') throw fail('unexpected', rest.indexOf('='), '=');
      if (!partial && stop !== null) throw fail('unexpected', stop, A.syntax.tokenize(rest.slice(stop))[0].text);
      return partial ? { tree, stop } : tree;
    }
    // The ) that closes the ( at a place of a text, or -1.
    function closing(text, at) {
      const inside = A.syntax.quoted(text);
      let depth = 0;
      for (let i = at; i < text.length; i++) {
        if (inside[i]) continue;
        if ('([{'.includes(text[i])) depth++;
        else if (')]}'.includes(text[i]) && --depth === 0) return i;
      }
      return -1;
    }
    function statement(text, spot) {
      const m = KEYWORD.exec(text);
      const frame = top();
      // Between switch and its first case nothing can run.
      if (frame.kind === 'switch' && !frame.body && !(m && ['case', 'otherwise'].includes(m[2]))) throw fail('switchbody', 0);
      if (!m) {
        if (ended && stack.length === 1) throw fail('fnend', 0);
        const node = isCommand(text) ? { type: 'command', text, ...spot }
          : { type: 'stmt', tree: A.engine.parseLine(text), text, ...spot };
        frame.body.push(node);
        return;
      }
      const word = m[2];
      const start = m[0].length;
      const rest = text.slice(start);
      const blank = !rest.replace(/;\s*$/, '').trim();
      if (ended && stack.length === 1 && word !== 'function') throw fail('fnend', 0);
      if (word === 'if' || word === 'while') {
        const { tree, stop } = expression(text, start, true);
        const node = word === 'if'
          ? { type: 'if', clauses: [{ cond: tree, body: [], ...spot }], otherwise: null, ...spot }
          : { type: 'while', cond: tree, body: [], ...spot };
        frame.body.push(node);
        stack.push({ kind: word, node, body: word === 'if' ? node.clauses[0].body : node.body, spot });
        // if x > 2 r = 1: the statement after the condition, on the same line.
        if (stop !== null) statement(' '.repeat(stop) + text.slice(stop), spot);
      } else if (word === 'switch') {
        const node = { type: 'switch', value: expression(text, start), cases: [], otherwise: null, ...spot };
        frame.body.push(node);
        stack.push({ kind: 'switch', node, body: null, spot });
      } else if (word === 'case') {
        if (frame.kind !== 'switch' || frame.node.otherwise) throw fail('block', m[1].length, word);
        const one = { value: expression(text, start), body: [], ...spot };
        frame.node.cases.push(one);
        frame.body = one.body;
      } else if (word === 'otherwise') {
        if (frame.kind !== 'switch' || frame.node.otherwise) throw fail('block', m[1].length, word);
        if (!blank) throw fail('unexpected', start + rest.search(/\S/), rest.trim()[0]);
        frame.node.otherwise = [];
        frame.body = frame.node.otherwise;
      } else if (word === 'try') {
        const node = { type: 'try', body: [], name: null, handler: null, ...spot };
        frame.body.push(node);
        stack.push({ kind: 'try', node, body: node.body, spot });
        // try x = 1: the statement after try, on the same line.
        if (!blank) statement(' '.repeat(start) + rest, spot);
      } else if (word === 'catch') {
        if (frame.kind !== 'try' || frame.node.handler) throw fail('block', m[1].length, word);
        if (!blank) {
          const name = rest.replace(/;\s*$/, '').trim();
          if (!NAME.test(name)) throw fail('catchname', start + rest.search(/\S/));
          frame.node.name = name;
          frame.node.pos = start + rest.search(/\S/);
        }
        frame.node.handler = [];
        frame.body = frame.node.handler;
      } else if (word === 'elseif' || word === 'else') {
        if (frame.kind !== 'if' || frame.node.otherwise) throw fail('block', m[1].length, word);
        if (word === 'elseif') {
          const { tree, stop } = expression(text, start, true);
          const clause = { cond: tree, body: [], ...spot };
          frame.node.clauses.push(clause);
          frame.body = clause.body;
          if (stop !== null) statement(' '.repeat(stop) + text.slice(stop), spot);
        } else {
          frame.node.otherwise = [];
          frame.body = frame.node.otherwise;
          // else x = 1: the statement after else, on the same line.
          if (!blank) statement(' '.repeat(start) + rest, spot);
        }
      } else if (word === 'for') {
        // for (k = 1:3) is for k = 1:3, as in MATLAB. A statement may follow on the same line with no comma: after
        // the ), or after the values, as in for k = 1:3 s = s + k; end.
        let tree;
        let stop;
        if (/^\s*\(/.test(rest)) {
          const open = text.indexOf('(', start);
          const close = closing(text, open);
          if (close < 0) throw fail('paren', open);
          tree = A.syntax.parse(' '.repeat(open + 1) + text.slice(open + 1, close));
          stop = text.slice(close + 1).replace(/;\s*$/, '').trim() ? close + 1 : null;
        } else ({ tree, stop } = A.syntax.parse(' '.repeat(start) + rest, true));
        if (tree.type !== 'set') throw fail('forvar', start);
        const node = { type: 'for', name: tree.name, value: tree.value, body: [], ...spot, pos: tree.pos };
        frame.body.push(node);
        stack.push({ kind: 'for', node, body: node.body, spot });
        if (stop !== null) statement(' '.repeat(stop) + text.slice(stop), spot);
      } else if (word === 'end') {
        if (!blank) throw fail('unexpected', start + rest.search(/\S/), rest.trim()[0]);
        if (stack.length === 1) throw fail('block', m[1].length, 'end');
        stack.pop();
      } else if (word === 'function') {
        if (stack.length !== 1) throw fail('fnnest', m[1].length);
        const h = HEADER.exec(rest);
        if (!h) throw fail('header', start);
        const outs = h[1] !== undefined ? h[1].split(/[\s,]+/).filter(Boolean) : h[2] ? [h[2]] : [];
        const params = h[4] !== undefined ? h[4].split(',').map((s) => s.trim()).filter(Boolean) : [];
        // ~ is an input that is not used, as in MATLAB: function f(~, x).
        if (!outs.every((s) => NAME.test(s)) || !params.every((s) => s === '~' || NAME.test(s))) throw fail('header', start);
        // A name once among the inputs and once among the outputs, as in MATLAB. y = f(y) is fine.
        for (const list of [params, outs]) {
          const twice = list.find((s, i) => s !== '~' && list.indexOf(s) !== i);
          if (twice) throw fail('nametwice', start, twice);
        }
        if (functions.has(h[3])) throw fail('fndup', start, h[3]);
        const def = { name: h[3], params, outs, body: [], line: spot.line };
        functions.set(def.name, def);
        ended = true;
        stack.push({ kind: 'function', node: def, body: def.body, spot });
      } else {
        // break, continue, return.
        if (!blank) throw fail('unexpected', start + rest.search(/\S/), rest.trim()[0]);
        if (word !== 'return' && !inLoop()) throw fail('loop', m[1].length, word);
        frame.body.push({ type: word, ...spot });
      }
    }
    if (stack.length > 1) {
      const open = top();
      throw where(fail('noend', 0, open.kind), open.spot);
    }
    return { body: root.body, functions };
  };
  // A line with ( ), [ ] or { }, calls or handles some hundreds deep uses up the stack of the browser while it is read:
  // error nesting, on that line. Nothing has run yet.
  const parse = (source, isCommand) => {
    try {
      return parseAll(source, isCommand);
    } catch (s) {
      if (overflow(s)) throw s.spot ? where(fail('nesting', 0), s.spot) : fail('nesting', 0);
      throw s;
    }
  };

  // Signals for break, continue and return: they leave the blocks around them.
  const BREAK = { signal: 'break' };
  const CONTINUE = { signal: 'continue' };
  const RETURN = { signal: 'return' };

  // What runs the statements of a program. hooks: statement(node, result, ws) after each statement, with what
  // engine.execute gave; command(node, ws) for a command of the page, and isCommand(text), which tells one; tick() before each
  // statement, which may throw to stop.
  const runner = (program, hooks) => {
    const E = A.engine;
    // An error gets the line of its statement, and now, the line where the function around it stands, for err.stack.
    // In the text of eval it is marked at the call instead.
    const mark = (e, spot, text) => {
      if (text) {
        if (e instanceof A.AlistiError && e.line === undefined) e.pos = text.pos;
        return e;
      }
      where(e, spot);
      if (e instanceof A.AlistiError && e.now === undefined) e.now = spot.line;
      return e;
    };
    // What an expression draws, as h = plot(x), goes out as it is drawn, with the statement it is in.
    let now = null;
    const out = ({ node, w, text }) => (r) => { if (text) text.show(r); else hooks.statement(node, r, w); };
    const emit = (r) => out(now)(r);
    // text: for the lines that eval runs, { pos, show(result) }.
    const exec = (body, w, text) => {
      const outer = now;
      for (const node of body) {
        if (hooks.tick) hooks.tick();
        now = { node, w, text };
        try {
          step(node, w, text);
        } catch (e) {
          throw mark(e, node, text);
        } finally {
          now = outer;
        }
      }
    };
    // eval(text) runs its lines in w, the workspace of the call, and eval(text, other) runs other when an error stops them.
    // show gets what each line did. With none, it goes out by the statement around the call.
    const evals = (tree, w, show = out(now)) => {
      const texts = E.evalTexts(tree, w);
      const go = (k) => {
        const inner = E.evalParse(tree, texts(k), hooks.isCommand);
        try {
          exec(inner.body, w, { pos: tree.pos, show });
        } catch (s) {
          // return ends the text and nothing else, as MATLAB.
          if (s !== RETURN) throw s;
        }
      };
      try {
        go(0);
      } catch (e) {
        if (!(e instanceof A.AlistiError) || texts(1) === undefined) throw e;
        go(1);
      }
    };
    const step = (node, w, text) => {
      switch (node.type) {
        case 'stmt': {
          const show = text ? text.show : (r) => hooks.statement(node, r, w);
          if (E.isEval(node.tree, w)) {
            evals(node.tree, w, show);
            return;
          }
          show(E.execute(node.tree, w));
          return;
        }
        case 'command': hooks.command(node, w); return;
        case 'if': {
          for (const c of node.clauses) {
            let yes;
            try {
              yes = E.condition(c.cond, w);
            } catch (e) {
              throw mark(e, c, text);
            }
            if (yes) { exec(c.body, w, text); return; }
          }
          if (node.otherwise) exec(node.otherwise, w, text);
          return;
        }
        case 'switch': {
          const value = E.chosen(node.value, w);
          for (const c of node.cases) {
            let yes;
            try {
              yes = E.matches(value, c.value, w);
            } catch (e) {
              throw mark(e, c, text);
            }
            if (yes) { exec(c.body, w, text); return; }
          }
          if (node.otherwise) exec(node.otherwise, w, text);
          return;
        }
        case 'try': {
          if (node.name && E.readonly(node.name)) throw fail('readonly', node.pos, node.name);
          try {
            exec(node.body, w, text);
          } catch (e) {
            // break, return, Stop and the end of the stack go on up.
            if (!(e instanceof A.AlistiError)) throw e;
            if (node.name) w.set(node.name, A.language.caught(e));
            if (node.handler) exec(node.handler, w, text);
          }
          return;
        }
        case 'for': {
          if (E.readonly(node.name)) throw fail('readonly', node.pos, node.name);
          const seq = E.loop(node.value, w);
          // A loop that never runs leaves its variable empty, as MATLAB.
          if (!seq.n) w.set(node.name, new A.matrix.Mat(0, 0));
          for (let i = 0; i < seq.n; i++) {
            w.set(node.name, seq.at(i));
            try {
              exec(node.body, w, text);
            } catch (s) {
              if (s === BREAK) break;
              if (s !== CONTINUE) throw s;
            }
          }
          return;
        }
        case 'while':
          while (E.condition(node.cond, w)) {
            try {
              exec(node.body, w, text);
            } catch (s) {
              if (s === BREAK) break;
              if (s !== CONTINUE) throw s;
            }
          }
          return;
        case 'break': throw BREAK;
        case 'continue': throw CONTINUE;
        default: throw RETURN;
      }
    };
    // A function of the script, called from w: its own workspace, its values, and the outputs asked for. n = 0, a call
    // alone on its line, gives the first output when the function sets it.
    const invoke = (name, args, n, node, w) => {
      const def = program.functions.get(name);
      const more = E.variadic(def.outs, 'varargout');
      if (args.length > def.params.length && !E.variadic(def.params, 'varargin')) throw fail('fnargs', node.pos || 0, name, def.params.length);
      if (n > Math.max(1, def.outs.length) && !more) throw fail('outputs', node.pos || 0, name, def.outs.length);
      const inner = E.child(w, node);
      E.enter(inner, def.params, args, { name, pos: node.pos || 0 });
      E.counted(inner, args.length, n);
      try {
        exec(def.body, inner);
      } catch (s) {
        // The function and its line, for err.stack.
        if (s instanceof A.AlistiError) {
          s.frames = [...(s.frames || []), { name, line: s.now || def.line }];
          s.now = undefined;
        }
        if (s !== RETURN) throw s;
      }
      // The outputs with a name, then the values of varargout.
      const outs = more ? def.outs.slice(0, -1) : def.outs;
      const rest = () => {
        if (!inner.has('varargout')) return [];
        const v = inner.get('varargout');
        if (!A.matrix.isCell(v)) throw fail('varargout', node.pos || 0, name, 0);
        return A.matrix.listF(v);
      };
      if (n === 0) {
        if (!outs.length) return more ? rest().slice(0, 1) : [];
        return inner.has(outs[0]) ? [inner.get(outs[0])] : [];
      }
      const given = outs.slice(0, n).map((o) => {
        if (!inner.has(o)) throw fail('unset', node.pos || 0, o);
        return inner.get(o);
      });
      if (n <= outs.length || !more) return given;
      const list = rest();
      if (list.length < n - outs.length) throw fail('varargout', node.pos || 0, name, n - outs.length);
      return [...given, ...list.slice(0, n - outs.length)];
    };
    return { exec, invoke, evals, emit };
  };
  // Runs a program in a workspace. Throws AlistiError with line and at.
  const run = (program, ws, hooks) => {
    const E = A.engine;
    const { exec, invoke, evals, emit } = runner(program, hooks);
    E.bind(ws, { functions: program.functions, invoke, evals, emit });
    try {
      exec(program.body, ws);
    } catch (s) {
      if (overflow(s)) throw s.spot ? where(fail('stack', 0), s.spot) : fail('stack', 0);
      // return ends a script, as MATLAB.
      if (s !== RETURN) throw s;
    } finally {
      // The functions of a script are its own: the command line does not see them, as in MATLAB.
      E.bind(ws, {});
    }
  };

  // eval in a statement that no program runs.
  const evals = (tree, ws, show) => runner({ functions: new Map() }, { statement: () => {}, command: () => {} }).evals(tree, ws, show);

  A.program = { parse, run, evals };
})(globalThis.Alisti = globalThis.Alisti || {});
