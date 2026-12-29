/*
  Alisti Language

  Copyright (c) 2026, Augusto Damasceno.
  All rights reserved.

  SPDX-License-Identifier: BSD-2-Clause
*/
/* The functions about errors, calls and time, with MATLAB's names and call forms: error, warning, MException, throw, rethrow,
 * assert, nargin, nargout, narginchk, feval, func2str, str2func, tic and toc. Needs syntax.js and matrix.js.
 * try, catch, varargin and varargout are in program.js.
 * Tests: alisti/tests/language.test.js and test_language.py.
 *
 * catch err gives a value of the class MException, with the texts err.identifier and err.message. An error of a script has the
 * ones it gave to error. One of Alisti's own has Alisti: and its code, such as Alisti:size, and the text the page shows. MATLAB
 * has other texts for the same errors, so a script should not compare them. */
(function (A) {
  'use strict';
  const M = () => A.matrix;
  const FUNCTIONS = {
    error: [1, Infinity], warning: [1, Infinity], MException: [2, Infinity], throw: [1, 1], rethrow: [1, 1], assert: [1, Infinity],
    nargin: [0, 0], nargout: [0, 0], narginchk: [2, 2], feval: [1, Infinity], eval: [1, 2], deal: [1, Infinity], func2str: [1, 1], str2func: [1, 1], tic: [0, 0], toc: [0, 1],
  };
  // These give no value. tic and toc also do something else when they are alone on a line.
  const ACTIONS = ['error', 'warning', 'throw', 'rethrow', 'assert', 'narginchk'];
  const ALONE = new Set([...ACTIONS, 'tic', 'toc']);
  // These also work with no parentheses.
  const BARE = new Set(['nargin', 'nargout', 'tic', 'toc']);
  // An identifier, such as shop:price: words with : between them and no spaces.
  const ID = /^[A-Za-z][A-Za-z0-9_-]*(:[A-Za-z0-9_-]+)+$/;
  // The time now, in whole microseconds. The tests put their own clock here.
  const clock = { now: () => Math.round(performance.now() * 1000) };
  // The texts of the errors, from the page. Without them a message is the code.
  const texts = { errors: null };

  // The text of an error, as the page shows it. The column counts from the start of the line.
  const message = (e, errors = texts.errors) => {
    if (e.code === 'user') return e.text;
    if (!errors) return e.code;
    let code = e.code === 'arity' || e.code === 'outputs' ? `${e.code}${e.count}` : e.code;
    if (!errors[code]) code = e.code === 'outputs' ? 'outputs_n' : 'internal';
    const values = { text: e.text, col: (e.at || 0) + (e.pos || 0) + 1, count: e.count };
    return errors[code].replace(/\{(text|col|count)\}/g, (_, k) => values[k]);
  };
  // err.stack: the functions of the script that were running, a column of structs with the innermost first. The script itself has no
  // place there, so an error outside of a function gives a column of none, as at the command line of MATLAB.
  const stackOf = (frames) => new (M().Struct)(frames.length, 1, ['file', 'name', 'line'], frames.map((f) => [M().text(''), M().text(f.name), f.line]));
  // The value of catch err. cause and Correction are always empty.
  const exception = (identifier, text, stack = stackOf([])) => new (M().Struct)(1, 1, M().EXCEPTION,
    [[M().text(identifier), M().text(text), new (M().Cell)(0, 0, []), stack, M().empty()]]);
  const caught = (e) => exception(e.code === 'user' ? e.identifier : `Alisti:${e.code}`, message(e), e.stack0 || stackOf(e.frames || []));

  // One row of letters or one string, as text; null for anything else.
  const line = (v) => {
    const mm = M();
    if (mm.isStr(v)) return v.list.length === 1 ? v.list[0] : null;
    return mm.isChar(v) && (v.rows === 1 || !v.data.length) ? mm.string(v) : null;
  };
  // The values that fill the message of error, warning, assert and MException: one number or one text each, as MATLAB,
  // where error('%d', [1 2 3]) stops with another error. strict: MException also refuses a logical value and [].
  const single = (values, bad, strict) => {
    const mm = M();
    for (const v of values) {
      if (mm.isChar(v) || mm.isFn(v) || mm.isCell(v) || mm.isStruct(v)) continue;
      const n = mm.isStr(v) ? v.list.length : mm.numel(v);
      if (mm.isStr(v) ? n !== 1 : n > 1 || (strict && (n === 0 || mm.isLogical(v)))) bad('fmtone');
    }
  };
  // What error, warning and assert say: (text), as it is; (format, values...) or (identifier, format, values...), as sprintf.
  const report = (args, { bad, format }) => {
    const first = line(args[0]);
    if (first === null) bad('errortext');
    if (args.length === 1) return { identifier: '', text: first };
    const named = ID.test(first);
    // After an identifier comes the message, which is text too.
    if (named && line(args[1]) === null) bad('errortext');
    single(args.slice(named ? 2 : 1), bad, false);
    return named ? { identifier: first, text: format(args.slice(1)) } : { identifier: '', text: format(args) };
  };

  // The state of a workspace: the start of tic, and the warnings turned off.
  const states = new WeakMap();
  const stateOf = (root) => {
    if (!states.has(root)) states.set(root, { start: null, all: true, ids: new Map() });
    return states.get(root);
  };
  const elapsed = (args, { bad, root }) => {
    const mm = M();
    const state = stateOf(root);
    const now = clock.now(state);
    if (!args.length) {
      if (state.start === null) bad('toc');
      return (now - state.start) / 1e6;
    }
    // toc(t) takes what t = tic gave: one uint64, as MATLAB.
    const id = args[0];
    if (!mm.isTyped(id) || id.kind !== 'uint64' || id.list.length !== 1) bad('tocid');
    return (now - Number(id.list[0])) / 1e6;
  };

  const warning = (args, ctx) => {
    const { bad, root } = ctx;
    const state = stateOf(root);
    const word = line(args[0]);
    if (['on', 'off', 'error', 'query'].includes(word)) {
      const id = args.length === 1 ? 'all' : line(args[1]);
      if (word === 'error' || word === 'query' || args.length > 2 || id === null || (id !== 'all' && !ID.test(id))) bad('warnopt');
      if (id === 'all') { state.all = word === 'on'; state.ids.clear(); } else state.ids.set(id, word === 'on');
      return { none: true };
    }
    const { identifier, text } = report(args, ctx);
    const on = state.ids.has(identifier) ? state.ids.get(identifier) : state.all;
    return text && on ? { print: `Warning: ${text}\n` } : { none: true };
  };

  // A call alone on its line. ctx: { bad(code), raise(identifier, text), format(args) as sprintf, truth(v), nargin, nargout, root,
  // call(fn, args, n), value(tree) }. Returns what engine.execute gives.
  const act = (name, args, ctx) => {
    const mm = M();
    const { bad, raise } = ctx;
    const stop = ({ identifier, text }) => { if (text) raise(identifier, text); };
    switch (name) {
      case 'error': stop(report(args, ctx)); break;
      case 'warning': return warning(args, ctx);
      case 'throw': case 'rethrow': {
        const [e] = args;
        if (!mm.isStruct(e) || !mm.isException(e) || e.list.length !== 1) bad('exceptionarg');
        // rethrow keeps the stack of the error, and throw starts a new one.
        raise(...e.list[0].slice(0, 2).map(mm.string), name === 'rethrow' ? e.list[0][3] : undefined);
        break;
      }
      case 'assert':
        if (ctx.truth(args[0])) break;
        if (args.length === 1) bad('assert');
        stop(report(args.slice(1), ctx));
        break;
      case 'narginchk': {
        if (ctx.nargin === null) bad('narginout');
        if (!args.every((v) => typeof v === 'number' && (Number.isInteger(v) || v === Infinity))) bad('integer');
        if (ctx.nargin < args[0]) bad('narginfew');
        if (ctx.nargin > args[1]) bad('narginmany');
        break;
      }
      case 'tic': { const state = stateOf(ctx.root); state.start = clock.now(state); break; }
      default: return { print: `Elapsed time is ${elapsed(args, ctx).toFixed(6)} seconds.\n` };
    }
    return { none: true };
  };

  // func2str(@(x) x + 1) is '@(x)x+1', without the spaces, as MATLAB writes it. Between values of [ ] and { } a space is a comma.
  const written = (fn) => {
    if (fn.name !== null) return fn.name;
    return A.syntax.tokenize(fn.text).map((t) => (t.type === ',' ? ',' : t.type === ';' ? ';' : t.text)).join('');
  };
  const named = (name) => new (M().Fn)({ name, text: `@${name}` });
  const NAME = /^[A-Za-z][A-Za-z0-9_]*$/;

  // The outputs of a call that gives a value.
  const run = (name, args, n, ctx) => {
    const mm = M();
    const { bad } = ctx;
    switch (name) {
      case 'nargin': case 'nargout':
        if (ctx[name] === null) bad('narginout');
        return [ctx[name]];
      case 'MException': {
        const id = line(args[0]);
        const text = line(args[1]);
        if (id === null || (id && !ID.test(id))) bad('errorid');
        if (text === null) bad('errortext');
        // MATLAB's documentation does not say if % and \\ count here when no values follow.
        if (args.length === 2 && /[%\\]/.test(text)) bad('exceptiontext');
        single(args.slice(2), bad, true);
        return [exception(id, args.length === 2 ? text : ctx.format(args.slice(1)))];
      }
      case 'feval': {
        const [f] = args;
        const word = line(f);
        if (!mm.isFn(f) && (word === null || !NAME.test(word))) bad('fnarg');
        return ctx.call(mm.isFn(f) ? f : named(word), args.slice(1), n);
      }
      case 'eval': return ctx.evals(args, n);
      case 'deal':
        // [a, b] = deal(x) gives x to each output, and deal(x, y) one value to each. The counts must agree, as in MATLAB.
        if (args.length === 1) return Array.from({ length: Math.max(n, 1) }, () => args[0]);
        if (args.length !== Math.max(n, 1)) bad('deal');
        return args;
      case 'func2str':
        if (!mm.isFn(args[0])) bad('fnarg');
        return [mm.text(written(args[0]))];
      case 'str2func': {
        const word = line(args[0]);
        if (word === null) bad('needtext');
        if (NAME.test(word)) return [named(word)];
        let tree = null;
        try { tree = A.syntax.parse(word); } catch (e) { if (!(e instanceof A.AlistiError)) throw e; }
        if (!tree || (tree.type !== 'lambda' && tree.type !== 'handle') || tree.quiet || tree.paren) bad('str2func');
        return [ctx.value(tree)];
      }
      // t = tic is the time in microseconds as a uint64, as MATLAB.
      case 'tic': return [new (M().Typed)(1, 1, 'uint64', M().LISTS.uint64.from([BigInt(clock.now(stateOf(ctx.root)))]))];
      default: return [elapsed(args, ctx)];
    }
  };

  A.language = { FUNCTIONS, ACTIONS, ALONE, BARE, clock, texts, message, line, caught, act, run };
})(globalThis.Alisti = globalThis.Alisti || {});
