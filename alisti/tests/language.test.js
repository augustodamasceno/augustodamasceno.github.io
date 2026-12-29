/*
  Alisti Language Tests

  Copyright (c) 2026, Augusto Damasceno.
  All rights reserved.

  SPDX-License-Identifier: BSD-2-Clause
*/
/* Battery for alisti/src/language.js, and for try, catch, varargin and varargout of program.js. Output: language.json. Checked by
 * test_language.py. The clock of tic and toc is the one of harness.js. */
const { evaluate } = Alisti.engine;
const session = (lines) => {
  const ws = Alisti.workspace.create();
  record('session', lines, () => lines.map((text) => attempt(() => encodeStatement(text, evaluate(text, ws)))));
};
const program = (source) => record('program', source, () => runScript(source));

// Lines of the command line, each in its own workspace.
const LINES = [
  "error('no way')", "error('100% sure\\n')", "error('%d items', 3)", "error('shop:price', 'costs %.2f', 2.5)", "error('shop:price', 'free\\tnow')", "error('shop:price')", "error('Total: %d', 3)",
  "error('')", "error('a:b', '')", 'error("text")', 'error("a:b", "x%s", "y")', 'error(5)', 'error()', 'error', "error(['a'; 'b'])", "error('%d', {1})", "error('a:b', 5)", "x = error('a')", "error('1a:b', 3)", "error('a b:c %d', 3)", "error('a:', 3)", 'error(["a" "b"])', "error('a:b:c-d_2', '%s', 'x')",
  "warning('look out')", "warning('%d left', 2)", "warning('shop:stock', 'only %d', 1)", 'warning off', 'warning on', "warning('off', 'all')", "warning('off', 'shop:stock')", "warning('off', 'shop')", "warning('error', 'a:b')", "warning('query', 'a:b')", "warning('')", 'warning(1)', 'warning', "warning('off', 'a:b', 1)", "w = warning('a')", 'warning("%d", 5)', "warning('off', 3)",
  "assert(true)", 'assert(1 > 2)', "assert(1 > 2, 'one is less')", "assert(false, 'a:b', 'got %d', 3)", "assert(false, 'got %d', 3)", 'assert([1 1])', 'assert([])', 'assert(NaN)', "assert('a')", 'assert("a")', 'assert({1})', "assert(true, 5)", 'assert(false, 5)', 'assert(0)', 'assert(3)', "assert(false, '')", 'assert(1i)',
  'nargin', 'nargout', 'nargin()', 'nargin(1)', 'narginchk(1, 2)', 'narginchk(1)', 'x = nargin + 1',
  "e = MException('a:b', 'text')", "e = MException('a:b', '%d apples', 3)", "e = MException('a b', 'x')", "e = MException('', 'x')", "e = MException('a:b', '50%')", "e = MException('a:b', 5)", "MException('a:b')", 'e = MException(1, 2)', "throw(MException('a:b', 'x'))", "rethrow(MException('a:b', 'x %s', 'y'))", 'throw(1)', "rethrow(struct('message', 'x', 'identifier', 'a:b'))", "x = throw(MException('a:b', 'x'))",
  "feval(@sin, 0)", "feval('max', [3 9 1])", "[m, k] = feval('max', [3 9 1])", 'feval(@(x) x + 1, 2)', "feval('nothing', 1)", 'feval(5)', "feval('a b')", "feval('eye', 2)", "feval('pi')", "feval('disp', 1)", 'feval()', 'feval("sqrt", 16)', "feval('feval', 'feval', @plus_, 1)", "feval('strrep', 'aab', 'a', 'c')",
  'func2str(@sin)', 'func2str(@(x) x.^2 + 1)', 'func2str(@(x, y) [x y; 1 2])', "func2str(@(s) ['a b ' s])", 'func2str(@() disp(1))', "func2str(@(x) x' * x)", 'func2str(5)', 'func2str(@(x) {x, 1 2})', 'func2str(@(a) a(1, end) - -1)', 'func2str(@(x) x == 1 && ~x)', "func2str(@(s) s.name(2).b{3})", 'func2str(@(x) ["a b" x])', 'func2str(@(x) [x -1])', 'func2str(@(x) [x - 1])', "func2str('sin')", 'func2str(@(t) 2 * sin(3 * t) + 1e-3)',
  "f = str2func('sin')", "f = str2func('@(x) x + 1')", "str2func('sin(1)')", "str2func('@')", 'str2func(3)', "f = str2func('@cos')", "str2func('@(x) x;')", "str2func('')", 'f = str2func("@(a, b) a * b")', "str2func('3')", "str2func('x = @sin')",
  'toc', 'x = toc', 'tic', 't = tic', 'tic(1)', 'toc(1, 2)', 'tic()', 'toc()', "toc('a')", 'toc(1e12)', 'toc(-1)', 'toc(1.5)', 'toc([1 2])', 'toc(5)',
  'error = 3', 'tic = 2', 'assert = [1 2]', 'nargin = 4',
];
for (const text of LINES) session([text]);
session(['tic', 'toc', 'x = toc', 't = tic', 'y = toc(t)', 'toc(t)', 'tic', 'toc;', 'z = toc + 1']);
session(["warning('off', 'a:b')", "warning('a:b', 'x')", "warning('a:c', 'x')", "warning('on', 'a:b')", "warning('a:b', 'x')", 'warning off', "warning('a:b', 'x')", "warning('x')", "warning('on', 'a:c')", "warning('a:c', 'x')", 'warning on', "warning('x')"]);
session(["e = MException('a:b', 'text')", 'e.message', 'e.identifier', 'e.message = 1', 'e.other = 2', 'e.stack', 'class(e)', 'isstruct(e)', "isfield(e, 'message')", 'fieldnames(e)', "rmfield(e, 'message')", 'f = e;', 'class(f)', 'c = {e}', 'c{1}.message', 'numel(e)', 'isequal(e, f)', 'structfun(@numel, e)', 'g = e(1);', 'class(g)', 's.err = e;', 's.err.message', 'throw(e)', 'throw(c)']);
session(['error = 3', 'error + 1', 'error(1)', 'clear_ = 1', "f = @(x) x + 1;", 'feval(f, 2)', "feval('f', 2)", 'g = str2func(func2str(f));', 'g(4)']);
session(["cellfun(@(x) feval(x, 4), {@sqrt, 'double', @(y) y + 1})", 'cellfun(@func2str, {@sin, @(x) x + 1}, \'UniformOutput\', false)', "cellfun(@(varargin) numel(varargin), {1, 2}, {3, 4})"]);

const FUNCTIONS = `
function varargout = many(varargin)
  for k = 1:nargout
    varargout{k} = varargin{k} * 10;
  end
end
function [a, varargout] = first(a, varargin)
  varargout = varargin;
end
function [n, m] = count(varargin)
  n = nargin; m = nargout;
end
function r = safe(a, b)
  if nargin < 2, b = 7; end
  r = a + b;
end
function check(varargin)
  narginchk(1, 2)
  disp(nargin)
end
function varargout = wrong()
  varargout = 5;
end
function varargout = nothing()
end
function varargout = ends()
  varargout = {1, 2};
end
function r = deep(n)
  if n == 0, error('deep:end', 'level %d', n), end
  r = deep(n - 1);
end
function r = forever(n)
  r = forever(n + 1);
end
function r = back(x)
  r = 0;
  try
    r = 1;
    if x, return, end
    error('no')
  catch
    r = 2;
    return
  end
  r = 3;
end
function show(x)
  try
    y = x + z;
  catch err
    disp(err.identifier)
  end
end
`;
const PROGRAMS = [
  "try\n  x = [1 2 3];\n  y = x(5);\ncatch err\n  err.identifier\n  err.message\nend\ny = 1",
  "try\n  error('shop:price', 'costs %d', 5)\ncatch err\n  err\nend",
  'try, x = zz; catch, x = 5; end, x', 'try, x = 1, catch, x = 2, end', 'try x = 1; catch x = 2; end', 'try\n  x = zz;\nend\ny = 2', "try, error('a'), catch e, end, e.message",
  "try\n  try\n    error('a:in', 'inner')\n  catch e\n    error('a:out', '%s, then outer', e.message)\n  end\ncatch f\n  f.message\n  e.message\nend",
  "try\n  error('a:b', 'x')\ncatch e\n  rethrow(e)\nend", "try\n  zeros(2) * ones(3)\ncatch e\n  throw(e)\nend",
  'for k = 1:4\n  try\n    if k == 2, continue, end\n    if k == 4, break, end\n    k\n    error(num2str(k))\n  catch e\n    e.message\n  end\nend',
  "n = 0;\nwhile true\n  try\n    n = n + 1;\n    if n > 3, error('stop'), end\n  catch\n    break\n  end\nend\nn",
  'try\n  x = 1\ncatch\n  y = 2\ncatch\n  z = 3\nend', 'catch', 'catch e', 'try', 'try\n  x = 1', 'try\ncatch 5\nend', 'try\ncatch e f\nend', 'try\ncatch disp(1)\nend', 'if 1\ncatch\nend', 'try\nelse\nend', 'try\ncatch e;\nend', 'try\ncatch pi\nend', 'try\ncatch sin\nend\n', 'x = 1\ntry\n  a = 1\ncatch max\nend', 'try = 3', 'catch = 3',
  'try\n  x = [1 2\n       3];\ncatch e\n  e.identifier\nend\nx = (1', 'try % a comment\n  zz\ncatch e % another\n  1\nend',
  "function r = f(x)\n  try\n    r = x;\n  end\nend", "try\n  switch 3\n    case 3\n      error('in case')\n  end\ncatch e\n  e.message\nend",
  "s = 'ab';\ntry\n  s(7) \ncatch e\n  s(end)\nend\nwarning('w %d', 3)\ntry, warning(5), catch e, e.identifier, end",
  'x = 3;\ntry\n  x = 4;\n  x(0)\n  x = 5;\ncatch\nend\nx',
  '[a, b, c] = many(1, 2, 3)' , 'many(1, 2)', 'x = many(4)', '[a, b] = many(1)', '[p, q, r] = first(1, 2, 3)', '[p, q] = first(1)', 'first(9)', 'p = first(8, 7)', '[n, m] = count(1, 2, 3)', 'count()', 'n = count(1)', 'count(1, 2)', 'c = {1, 2, 3}; count(c{:})', '[~, m] = count()', 'disp(count(5))',
  'safe(1)', 'safe(1, 2)', 'safe(1, 2, 3)', 'safe()', 'check(1)', 'check()', 'check(1, 2, 3)', 'check(1, 2)', 'x = wrong()', 'wrong()', '[a, b] = wrong()', 'nothing()', 'x = nothing()', 'ends()', '[a, b] = ends()', '[a, b, c] = ends()', 'x = ends() + 1',
  'try\n  deep(3);\ncatch e\n  e\nend\ndeep(2)', 'try\n  forever(1);\ncatch e\n  e.identifier\nend', 'back(true)', 'back(false)', 'show(1)', "try, check(), catch e, e.identifier, end", "feval('count', 1, 2)", '[a, b] = feval(@count, 1)', "f = @count; [a, b] = f(1, 2)", 'cellfun(@count, {1, 2})', "f = @(varargin) count(varargin{:}); f(1, 2, 3)", "func2str(@safe)", "g = str2func('safe'); g(5)", "g = str2func('@(x) safe(x) * 2'); g(5)", 'arrayfun(@(k) safe(k), 1:3)',
  "try, x = cellfun(@(v) error('bad:cell', 'cell %d', v), {4}); catch e, e, end", "tic; for k = 1:3, t(k) = toc; end, t", "e = MException('a:b', 'x');\ntry, throw(e), catch f, isequal(e, f), end",
  "errs = {};\nfor x = {1, 'a', [1 2; 3 4], {}}\n  try\n    inv(x{1});\n    errs{end + 1} = 'fine';\n  catch e\n    errs{end + 1} = e.identifier;\n  end\nend\nerrs",
  'f = @(x) nargin; f(1)', "f = @(varargin) numel(varargin); f(1, 2, 3)", 'f = @(varargin) numel(varargin); f()', 'f = @(a, varargin) varargin; f(1)', 'f = @(a, varargin) varargin; f(1, 2, {3})', 'f = @(a, varargin) a; f()', 'f = @(varargin) max(varargin{:}); f([1 5], 3)', 'f = @(varargin, a) a; f(1, 2)',
  'a = 5; h = @(x) x + a; h(1)\nk = str2func(func2str(h));\nk(1)',
  'error(\'line two\')\nx = 1', "x = 1;\nif x\n  error('my:id', 'stops here')\nend", "assert(1 == 2, 'math:broken', 'one is %d', 2)", 'fprintf(\'a\\n\')\ntry\n  fprintf(\'b\\n\')\n  error(\'c\')\n  fprintf(\'d\\n\')\ncatch\n  fprintf(\'e\\n\')\nend',
];
for (const source of PROGRAMS) program(source + '\n' + (/^function/m.test(source) || /\b(many|first|count|safe|check|wrong|nothing|ends|deep|forever|back|show)\b/.test(source) === false ? '' : FUNCTIONS));

// Random blocks inside blocks: what runs, what stops, and what catch sees.
const steps = (depth, inLoop) => {
  const one = () => {
    const kind = int(0, depth > 0 ? 9 : 5);
    if (kind <= 1) return 'n = n + 1;';
    if (kind === 2) return pick(["error('r:one', 'n is %d', n)", "error('plain')", 'zz', 'n(3)', '[1 2] * [3 4];', "if n > 4, error('big'), end"]);
    if (kind === 3) return pick(['seen{end + 1} = n;', 'seen{end + 1} = class(n);']);
    if (kind === 4) return inLoop ? pick(['if n > 6, break, end', 'if mod(n, 2), continue, end']) : 'n = n * 2;';
    if (kind === 5) return "warning('n = %d', n)";
    if (kind <= 8) return `try\n${steps(depth - 1, inLoop)}\n${pick(['catch', 'catch e', 'catch e'])}\n${pick(['seen{end + 1} = 0;', "try, seen{end + 1} = e.message; catch, seen{end + 1} = 'none'; end", steps(depth - 1, inLoop), 'rethrow(e)'])}\nend`;
    return `for k${depth} = 1:3\n${steps(depth - 1, true)}\nend`;
  };
  return Array.from({ length: int(1, 4) }, one).join('\n');
};
for (let k = 0; k < 400; k++) program(`n = 0; seen = {};\n${steps(3, false)}\nn, seen`);

// save: the text of an error in a file, and the value that the text gives back.
for (const code of ["MException('a:b', 'text')", "MException('', 'x')", "MException('a:b', '%d%% of it''s \\\\ %s', 5, 'all')", "{MException('a:b', 'in a cell'), 2}", "struct('e', MException('a:b', 'in a struct'))", 'MException("a:b", "from strings")']) {
  record('saved', code, () => {
    const value = evaluate(`x = ${code}`, Alisti.workspace.create()).value;
    const text = Alisti.text.source(value);
    return { value: enc(value), text, back: enc(evaluate(`x = ${text}`, Alisti.workspace.create()).value) };
  });
}

// Every count of values that a function refuses: name() with no value and with up to 40 of them. test_language.py looks up
// the text of each count in _data/i18n.yml, since a count with no text shows as an internal error. A JavaScript error of
// any of these calls is kept too, and fails the test.
{
  const E = Alisti.engine;
  const names = new Set();
  const take = (table) => {
    if (table instanceof Set || Array.isArray(table)) { for (const n of table) if (typeof n === 'string') names.add(n); }
    else if (table && typeof table === 'object') for (const n of Object.keys(table)) names.add(n);
  };
  for (const table of [E.SPECIAL, E.DATA, E.TEXT, E.FIGURE, E.LOGIC, E.NUMERIC, E.COMPLEX, E.ARRAY, E.BITS, E.CELLS, E.STRINGS, E.FUZZY,
    E.NUMBERS, E.SOLVE, E.INTERP, E.SETS, E.HELPERS, E.LANGUAGE, E.STATS, E.SIGNAL, E.CONTROL, E.OPTIM, E.PATTERN, E.TYPES, Alisti.functions.functions,
    Alisti.plots.FUNCTIONS]) take(table);
  const counts = {};
  const crashes = [];
  for (const name of [...names].filter((n) => /^[A-Za-z]\w*$/.test(n)).sort()) {
    for (const n of [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 20, 40]) {
      const text = name + '(' + new Array(n).fill('1').join(', ') + ')';
      try {
        evaluate(text, Alisti.workspace.create());
      } catch (e) {
        if (!(e instanceof Alisti.AlistiError)) crashes.push(text + ': ' + String(e && e.message));
        else if (e.code === 'arity' && !(counts[e.count] || (counts[e.count] = [])).includes(name)) counts[e.count].push(name);
      }
    }
  }
  record('arity', [names.size], { counts, crashes });
}

// D18 of the first review (alisti/full-revision-1.md, chapter 9.3): the conventions that follow MATLAB. Each list is a
// group of lines typed in MATLAB R2026b; test_matlab.py holds the values it gave for some of them.
for (const lines of [["class(tic + 1)"],
  ["class(tic * 2)"],
  ["class(tic)"],
  ["t = tic","class(toc(t))"],
  ["t = tic","class(t + 1)"],
  ["toc(5) > 0"],
  ["toc(uint64(5)) > 0"],
  ["t = tic","toc(double(t)) < 5"]]) session(lines);
// deal: one value goes to every output, or one value to each. The first lines were typed in MATLAB R2026b.
session(["[a, b] = deal(1, 2);","r = [a b];","[a, b] = deal(7);","r = [a b];","a = deal(5);","r = a;","[a, b] = deal(1, 2, 3);","r = 1;","[a, b, c] = deal(1, 2);","r = 1;","deal();","r = 1;","[a, b] = deal();","r = 1;","r = deal(1, 2);","x = {4, 5};","[a, b] = deal(x{:});","r = [a b];","[a, b] = deal([1 2], 'xy');","r = [a double(b)];","[a, b, c] = deal([]);","r = [size(a) size(b) size(c)];","c = cell(1, 2);","[c{:}] = deal(0);","r = [c{:}];","s = struct('a', {1, 2});","[s.a] = deal(9);","r = [s.a];","[a, b] = deal({1});","r = [iscell(a) iscell(b)];","deal(3);","r = ans;","[a, ~] = deal(1, 2);","r = a;","[~, b] = deal(1, 2);","r = b;","a = deal(1, 2);","r = 1;","f = @deal;","[a, b] = f(1, 2);","r = [a b];","[a, b] = deal(true);","r = [islogical(a) islogical(b)];","r = deal(8);","deal(1, 2);","r = 1;","[a, b] = deal(1+2i, 3);","r = [real(a) imag(a) b];","c = {1, 2};","[c{1:2}] = deal(7, 8);","r = [c{:}];","[a(1), a(2)] = deal(3, 4);","r = a;","[a, b] = deal('xy', \"s\")","[a, b] = deal({1}, struct('k', 2))","[a, b] = deal(@sin)","a(0.5)","f = @deal;","[p, q] = f(1, 2)","[p, q] = feval('deal', 3)","cellfun(@deal, {1, 2})","[u, v] = cellfun(@deal, {1, 2})","[u, v] = cellfun(@(x) deal(x, x + 1), {1, 2})","x = deal(1, 2)","[x, y, z] = deal(1, 2)","deal","deal(1, 2)","deal(4)","ans","[x, y] = deal(int8(5))","class(y)","[x, y] = deal([])","size(y)"]);

// Calls typed in MATLAB R2026b that matlab_values.json does not hold, most of them since their result is a cell array.
for (const source of [
  "r=[]; [c,a,b]=unique([3 1 3 2 1],'stable','last'); r={c,a,b};",
  "r=isreal([1 2;3 4]^0.5);",
  "r=[]; [m,f,c]=mode([NaN NaN]); r={m,f,size(c{1}),class(c)};",
  "r=[]; [m,f,c]=mode([]); r={m,f,size(c),size(c{1})};",
  "r=[]; [m,f,c]=mode(zeros(0,2)); r={m,f,size(c),size(c{1})};",
  "r=[]; [m,f,c]=mode([NaN 1;NaN 2]); r={m,f,size(c{1}),size(c{2})};",
  "r=isequal(\"5\",5);",
  "r=isequal(\"a\",'a');",
  "r=strcat({'a '},'b ');",
  "r=strcat('a ',{'b'},'c ');",
  "r=gamma(-200.5);",
  "r=primes(-1);",
  "plot(1:3); hold on; polarplot(1:3); r=1;",
  "polarplot(1:3); hold on; plot(1:3); r=1;",
  "r=sort({'b','a';'d','c'});",
  "r=[]; [s,i]=sort({'b','a','b'}); r={s,i};",
  "r=sort({});",
  "r=sort({'B','a','A','b'});",
  "r=sort({'','a',''});",
  "r=sort({'ab','a','b';'c','d','e'});",
  "r=string({missing});",
  "r=string({NaN,Inf});",
  "r=integral(@(x)[x, x^2],0,1,'ArrayValued',true);",
  "r=integral(@(x)[sqrt(x); 1/(1+x^2)],0,1,'ArrayValued',true);",
  "r=integral(@(x)[1 2;3 4]*x,0,1,'ArrayValued',true);",
  "r=integral(@(x)[x, 1/sqrt(x)],0,1,'ArrayValued',true);",
  "r=[]; [x,f,e]=fzero(@(x)1/(x-1),[0 3]); r={x,f,e};",
  "r=[]; [x,f,e]=fzero(@(x)tan(x),[1 2]); r={x,f,e};",
  "r=[]; [x,f,e]=fzero(@(x)x^2+1,1); r={x,f,e};",
  "r=[]; [x,f,e]=fzero(@(x)sqrt(x)-2,1); r={x,f,e};",
  "r=[]; [x,f,e]=fzero(@(x)exp(x),1); r={x,f,e};",
  "r=[]; [x,f,e]=fzero(@(x)x-1,1); r={x,f,e};",
  "r=[]; [x,f,e]=fzero(@(x)1/x,[-1 1]); r={x,f,e};",
  "r=[]; [x,f,e]=fzero(@(x)1/x,1); r={x,f,e};",
  "r=[]; [x,f,e]=fzero(@(x)x^3,[-1 2]); r={x,f,e};",
  "r=[]; [x,f,e]=fzero(@(x)sign(x-0.3),[0 1]); r={x,f,e};",
  "r=cov([1+2i 2-1i 3i],[1 2i 3]);",
  "r=cov([1 2;NaN 4;5 6;7 1],'partialrows');",
  "r=cov([1 2;NaN 4;5 6;7 1],'omitrows');",
  "r=cov([1 NaN;2 4;5 6;NaN 1],'partialrows');",
  "plot(1:10); xlim([-Inf 5]); r=xlim;",
  "plot(1:10); xlim([3 Inf]); r=xlim;",
  "plot(1:10); ylim([-Inf Inf]); r=ylim;",
  "plot(1:10); xline(20); r=xlim;",
  "plot(1:10); yline(50); r=ylim;",
  "plot(1:10); xline(-3); r=xlim;",
  "plot(1:10); yline(0.5); r=ylim;",
  "plot(1:10); xline(5); r=[xlim ylim];",
  "r=union({'a'},'b');",
  "r=quantile([5 1 4 2],2);",
  "r=quantile([1 2 3 4 5],5);",
  "r=[]; [a,b,c,d,e,f,g]=regexp('a','b'); r={size(a),size(b),size(c),size(d),size(e),size(f),g};",
  "r=[]; [a,b,c,d,e,f,g]=regexp('a','b'); r={class(a),class(b),class(c),class(d),class(e),class(f),class(g)};",
  "r=[]; [a,b,c,d,e,f,g]=regexp(\"a\",\"b\"); r={size(a),size(b),size(c),size(d),size(e),size(f),g};",
  "r=[]; [a,b,c,d,e,f,g]=regexp(\"a\",\"b\"); r={class(a),class(b),class(c),class(d),class(e),class(f),class(g)};",
  "r=[]; [a,b,c,d,e,f,g]=regexp('a','b','once'); r={size(a),size(b),size(c),size(d),size(e),size(f),g};",
  "r=[]; [a,b,c,d,e,f,g]=regexp('a','b','once'); r={class(a),class(b),class(c),class(d),class(e),class(f),class(g)};",
  "r=[]; [a,b,c,d,e,f,g]=regexp(\"a\",\"b\",'once'); r={size(a),size(b),size(c),size(d),size(e),size(f),g};",
  "r=[]; [a,b,c,d,e,f,g]=regexp(\"a\",\"b\",'once'); r={class(a),class(b),class(c),class(d),class(e),class(f),class(g)};",
  "r=regexp(\"a\",'b','match','once');",
  "r=regexp('a','(b)','tokens','once');",
  "r=regexp('a','(?<x>b)','names');",
  "r=regexp({'a','b'},'b','match');",
  "r=extractBefore(\"abc\",\"z\");",
  "r=extractBefore({'abc'},'z');",
  "r=extractBetween('abc','a','z');",
  "x=1:3; x(2)=int8(2); r={class(x),x};",
  "x=1:3; x(2)=single(0.1); r={class(x),x};",
  "x=int8(1:3); x(2)=int16(300); r={class(x),x};",
  "x=1:3; x(2)='a'; r={class(x),x};",
  "x='abc'; x(2)=100; r={class(x),x};",
  "x=true(1,2); x(1)=5; r={class(x),x};",
  "x=1:3; x(2)=true; r={class(x),x};",
  "x='abc'; x(2)=int8(100); r={class(x),x};",
  "x=int8(1:3); x(2)='a'; r={class(x),x};",
  "x=1:3; x(2)=uint8(200); r={class(x),x};",
  "x=1:3; x(2)=\"5\"; r={class(x),x};",
  "x=\"abc\"; x(2)=5; r={class(x),x};",
  "x=1:3; x(2)=1i; r={class(x),size(x)};",
  "r=[]; [r,p,k]=residue([1 2],[1 -2 1]); r={r,p,k};",
  "r=[]; [a,p,k]=residue(1,[1 -2.0005 1.0005]); r={a,p,k};",
  "r=[]; [a,p,k]=residue([1 0 0],[1 3 2]); r={a,p,k};",
  "s=0; for k=int8(1:3), s=s+double(k); end, r={class(k),s};",
  "r=ismember(single(0.1),0.1);",
  "r=ismember(0.1,single(0.1));",
  "r=[]; [s,i]=sort({'b','a';'a','c'}); r={s,i};",
  "r=[]; [x,f,e]=fzero(@(x)sqrt(x)-2,[1 9]); r={x,f,e};",
  "r=[]; [x,f,e]=fzero(@(x)log(x)+5,1); r={x,f,e};",
  "r=[]; [x,f,e]=fzero(@(x)log(x),2); r={x,f,e};",
  "r=[]; [x,f,e]=fzero(@(x)sqrt(x-1)+1,2); r={x,f,e};",
  "r=[]; [x,f,e,o]=fzero(@(x)sqrt(x)-2,1); r={x,f,e,o.message};",
  "r=[]; [x,f,e]=fzero(@(x)x^0.5-0.1,0.5); r={x,f,e};",
  "r=[]; [c,a,b]=unique([3;1;3;2;1],'stable','last'); r={c,a,b};",
  "r=[]; [c,a,b]=unique([1 2;3 4;1 2],'rows','stable','last'); r={c,a,b};",
  "r=[]; [c,a,b]=unique({'b','a','b'},'stable','last'); r={c,a,b};",
  "r=[]; [c,a,b]=unique([3 1 3 2 1],'last'); r={c,a,b};",
  "r=[]; [c,a,b]=unique([NaN 1 NaN 1],'stable','last'); r={c,a,b};",
  "r=[]; [c,a,b]=unique([3 1 3 2 1],'last','stable'); r={c,a,b};",
  "r=[]; [c,a,b]=unique([\"b\" \"a\" \"b\"],'stable','last'); r={c,a,b};",
  "r=[]; [c,a,b]=unique([3 1 3 2 1],'stable'); r={c,a,b};",
  "r=[]; [c,a,b]=unique([3 1 3 2 1],'stable','first'); r={c,a,b};",
  "r=gamma(-170.5);",
  "r=gamma(-171.5);",
  "r=gamma(-172.5);",
  "r=gamma(-175.5);",
  "r=gamma(-177.5);",
  "r=gamma(-178.5);",
  "r=gamma(-180.5);",
  "r=gamma(-184.5);",
  "r=gamma(-183.5);",
  "r=gamma(-1e10-0.5);",
  "r=gamma(single(-40.5));",
  "r=gamma(-168.5);",
  "r=gamma(-100.5);",
  "c={1,2}; k=1; [k, c{k}] = deal(2, 'a'); r=c;",
  "s.a=1; k=1; [k, s(k).a] = deal(2, 5); r=numel(s);",
  "r=sscanf('abc','%s',[2 2]);",
  "r=sscanf('abcde','%s',[2 2]);",
  "r=sscanf('abc de','%s',[2 Inf]);",
  "r=sscanf('abcdef','%c',[4 4]);",
  "r=sscanf('abcdef','%[a-c]',[2 2]);",
  "r=[]; [a,n,e,x]=sscanf('12 ab','%d %s'); r={a,n,e,x};",
  "r=[]; [a,n,e,x]=sscanf('ab cd','%s'); r={a,n,e,x};",
  "r=[]; [a,n,e,x]=sscanf('ab','%c'); r={a,n,e,x};",
  "r=[]; [a,n,e,x]=sscanf('2.5','%d'); r={a,n,e,x};",
  "r=[]; [a,n,e,x]=sscanf('2.5 3','%d'); r={a,n,e,x};",
  "r=[]; [a,n,e,x]=sscanf('1 2 3','%d',2); r={a,n,e,x};",
  "r=[]; [a,n,e,x]=sscanf('12 abc','%d %s',[1 2]); r={a,n,e,x};",
  "r=[]; [a,n,e,x]=sscanf('99999999999 1','%d'); r={a,n,e,x};",
  "r=[]; [a,n,e,x]=sscanf('abc','%2c'); r={a,n,e,x};",
  "r=[]; [a,n,e,x]=sscanf('a1b2','%c%d'); r={a,n,e,x};",
  "r=[]; [a,n,e,x]=sscanf('5 x','%d %s %d'); r={a,n,e,x};",
  "r=[]; [a,n,e,x]=sscanf('abc','xyz'); r={a,n,e,x};",
  "r=[]; [a,n,e,x]=sscanf('abc','abc'); r={a,n,e,x};",
  "r=[]; [a,n,e,x]=sscanf('abc','ab%d'); r={a,n,e,x};",
  "r=[]; [a,n,e,x]=sscanf('','%d'); r={a,n,e,x};",
  "x=[1 2 3]; x(2)=2.7; r={class(x),size(x)}; if ~iscell(x)&&~isstring(x), r{3}=double(x); end, if isstring(x), r{3}=x(2); end",
  "x=[1 2 3]; x(2)=single(0.1); r={class(x),size(x)}; if ~iscell(x)&&~isstring(x), r{3}=double(x); end, if isstring(x), r{3}=x(2); end",
  "x=[1 2 3]; x(2)=int8(100); r={class(x),size(x)}; if ~iscell(x)&&~isstring(x), r{3}=double(x); end, if isstring(x), r{3}=x(2); end",
  "x=[1 2 3]; x(2)=int16(300); r={class(x),size(x)}; if ~iscell(x)&&~isstring(x), r{3}=double(x); end, if isstring(x), r{3}=x(2); end",
  "x=[1 2 3]; x(2)=uint8(200); r={class(x),size(x)}; if ~iscell(x)&&~isstring(x), r{3}=double(x); end, if isstring(x), r{3}=x(2); end",
  "x=[1 2 3]; x(2)='a'; r={class(x),size(x)}; if ~iscell(x)&&~isstring(x), r{3}=double(x); end, if isstring(x), r{3}=x(2); end",
  "x=[1 2 3]; x(2)=true; r={class(x),size(x)}; if ~iscell(x)&&~isstring(x), r{3}=double(x); end, if isstring(x), r{3}=x(2); end",
  "x=[1 2 3]; x(2)=\"5\"; r={class(x),size(x)}; if ~iscell(x)&&~isstring(x), r{3}=double(x); end, if isstring(x), r{3}=x(2); end",
  "x=[1 2 3]; x(2)=\"x\"; r={class(x),size(x)}; if ~iscell(x)&&~isstring(x), r{3}=double(x); end, if isstring(x), r{3}=x(2); end",
  "x=[1 2 3]; x(2)=1i; r={class(x),size(x)}; if ~iscell(x)&&~isstring(x), r{3}=double(x); end, if isstring(x), r{3}=x(2); end",
  "x=[1 2 3]; x(2)=missing; r={class(x),size(x)}; if ~iscell(x)&&~isstring(x), r{3}=double(x); end, if isstring(x), r{3}=x(2); end",
  "x=[1 2 3]; x(2)=NaN; r={class(x),size(x)}; if ~iscell(x)&&~isstring(x), r{3}=double(x); end, if isstring(x), r{3}=x(2); end",
  "x=[1 2 3]; x(2)=int8(5); r={class(x),size(x)}; if ~iscell(x)&&~isstring(x), r{3}=double(x); end, if isstring(x), r{3}=x(2); end",
  "x=[1 2 3]; x(2)=single(2.5); r={class(x),size(x)}; if ~iscell(x)&&~isstring(x), r{3}=double(x); end, if isstring(x), r{3}=x(2); end",
  "x=single([1 2 3]); x(2)=2.7; r={class(x),size(x)}; if ~iscell(x)&&~isstring(x), r{3}=double(x); end, if isstring(x), r{3}=x(2); end",
  "x=single([1 2 3]); x(2)=single(0.1); r={class(x),size(x)}; if ~iscell(x)&&~isstring(x), r{3}=double(x); end, if isstring(x), r{3}=x(2); end",
  "x=single([1 2 3]); x(2)=int8(100); r={class(x),size(x)}; if ~iscell(x)&&~isstring(x), r{3}=double(x); end, if isstring(x), r{3}=x(2); end",
  "x=single([1 2 3]); x(2)=int16(300); r={class(x),size(x)}; if ~iscell(x)&&~isstring(x), r{3}=double(x); end, if isstring(x), r{3}=x(2); end",
  "x=single([1 2 3]); x(2)=uint8(200); r={class(x),size(x)}; if ~iscell(x)&&~isstring(x), r{3}=double(x); end, if isstring(x), r{3}=x(2); end",
  "x=single([1 2 3]); x(2)='a'; r={class(x),size(x)}; if ~iscell(x)&&~isstring(x), r{3}=double(x); end, if isstring(x), r{3}=x(2); end",
  "x=single([1 2 3]); x(2)=true; r={class(x),size(x)}; if ~iscell(x)&&~isstring(x), r{3}=double(x); end, if isstring(x), r{3}=x(2); end",
  "x=single([1 2 3]); x(2)=1i; r={class(x),size(x)}; if ~iscell(x)&&~isstring(x), r{3}=double(x); end, if isstring(x), r{3}=x(2); end",
  "x=single([1 2 3]); x(2)=missing; r={class(x),size(x)}; if ~iscell(x)&&~isstring(x), r{3}=double(x); end, if isstring(x), r{3}=x(2); end",
  "x=single([1 2 3]); x(2)=NaN; r={class(x),size(x)}; if ~iscell(x)&&~isstring(x), r{3}=double(x); end, if isstring(x), r{3}=x(2); end",
  "x=single([1 2 3]); x(2)=int8(5); r={class(x),size(x)}; if ~iscell(x)&&~isstring(x), r{3}=double(x); end, if isstring(x), r{3}=x(2); end",
  "x=single([1 2 3]); x(2)=single(2.5); r={class(x),size(x)}; if ~iscell(x)&&~isstring(x), r{3}=double(x); end, if isstring(x), r{3}=x(2); end",
  "x=int8([1 2 3]); x(2)=2.7; r={class(x),size(x)}; if ~iscell(x)&&~isstring(x), r{3}=double(x); end, if isstring(x), r{3}=x(2); end",
  "x=int8([1 2 3]); x(2)=single(0.1); r={class(x),size(x)}; if ~iscell(x)&&~isstring(x), r{3}=double(x); end, if isstring(x), r{3}=x(2); end",
  "x=int8([1 2 3]); x(2)=int8(100); r={class(x),size(x)}; if ~iscell(x)&&~isstring(x), r{3}=double(x); end, if isstring(x), r{3}=x(2); end",
  "x=int8([1 2 3]); x(2)=int16(300); r={class(x),size(x)}; if ~iscell(x)&&~isstring(x), r{3}=double(x); end, if isstring(x), r{3}=x(2); end",
  "x=int8([1 2 3]); x(2)=uint8(200); r={class(x),size(x)}; if ~iscell(x)&&~isstring(x), r{3}=double(x); end, if isstring(x), r{3}=x(2); end",
  "x=int8([1 2 3]); x(2)='a'; r={class(x),size(x)}; if ~iscell(x)&&~isstring(x), r{3}=double(x); end, if isstring(x), r{3}=x(2); end",
  "x=int8([1 2 3]); x(2)=true; r={class(x),size(x)}; if ~iscell(x)&&~isstring(x), r{3}=double(x); end, if isstring(x), r{3}=x(2); end",
  "x=int8([1 2 3]); x(2)=1i; r={class(x),size(x)}; if ~iscell(x)&&~isstring(x), r{3}=double(x); end, if isstring(x), r{3}=x(2); end",
  "x=int8([1 2 3]); x(2)=NaN; r={class(x),size(x)}; if ~iscell(x)&&~isstring(x), r{3}=double(x); end, if isstring(x), r{3}=x(2); end",
  "x=int8([1 2 3]); x(2)=int8(5); r={class(x),size(x)}; if ~iscell(x)&&~isstring(x), r{3}=double(x); end, if isstring(x), r{3}=x(2); end",
  "x=int8([1 2 3]); x(2)=single(2.5); r={class(x),size(x)}; if ~iscell(x)&&~isstring(x), r{3}=double(x); end, if isstring(x), r{3}=x(2); end",
  "x=uint8([1 2 3]); x(2)=2.7; r={class(x),size(x)}; if ~iscell(x)&&~isstring(x), r{3}=double(x); end, if isstring(x), r{3}=x(2); end",
  "x=uint8([1 2 3]); x(2)=single(0.1); r={class(x),size(x)}; if ~iscell(x)&&~isstring(x), r{3}=double(x); end, if isstring(x), r{3}=x(2); end",
  "x=uint8([1 2 3]); x(2)=int8(100); r={class(x),size(x)}; if ~iscell(x)&&~isstring(x), r{3}=double(x); end, if isstring(x), r{3}=x(2); end",
  "x=uint8([1 2 3]); x(2)=int16(300); r={class(x),size(x)}; if ~iscell(x)&&~isstring(x), r{3}=double(x); end, if isstring(x), r{3}=x(2); end",
  "x=uint8([1 2 3]); x(2)=uint8(200); r={class(x),size(x)}; if ~iscell(x)&&~isstring(x), r{3}=double(x); end, if isstring(x), r{3}=x(2); end",
  "x=uint8([1 2 3]); x(2)='a'; r={class(x),size(x)}; if ~iscell(x)&&~isstring(x), r{3}=double(x); end, if isstring(x), r{3}=x(2); end",
  "x=uint8([1 2 3]); x(2)=true; r={class(x),size(x)}; if ~iscell(x)&&~isstring(x), r{3}=double(x); end, if isstring(x), r{3}=x(2); end",
  "x=uint8([1 2 3]); x(2)=1i; r={class(x),size(x)}; if ~iscell(x)&&~isstring(x), r{3}=double(x); end, if isstring(x), r{3}=x(2); end",
  "x=uint8([1 2 3]); x(2)=NaN; r={class(x),size(x)}; if ~iscell(x)&&~isstring(x), r{3}=double(x); end, if isstring(x), r{3}=x(2); end",
  "x=uint8([1 2 3]); x(2)=int8(5); r={class(x),size(x)}; if ~iscell(x)&&~isstring(x), r{3}=double(x); end, if isstring(x), r{3}=x(2); end",
  "x=uint8([1 2 3]); x(2)=single(2.5); r={class(x),size(x)}; if ~iscell(x)&&~isstring(x), r{3}=double(x); end, if isstring(x), r{3}=x(2); end",
  "x='abc'; x(2)=2.7; r={class(x),size(x)}; if ~iscell(x)&&~isstring(x), r{3}=double(x); end, if isstring(x), r{3}=x(2); end",
  "x='abc'; x(2)=single(0.1); r={class(x),size(x)}; if ~iscell(x)&&~isstring(x), r{3}=double(x); end, if isstring(x), r{3}=x(2); end",
  "x='abc'; x(2)=int8(100); r={class(x),size(x)}; if ~iscell(x)&&~isstring(x), r{3}=double(x); end, if isstring(x), r{3}=x(2); end",
  "x='abc'; x(2)=int16(300); r={class(x),size(x)}; if ~iscell(x)&&~isstring(x), r{3}=double(x); end, if isstring(x), r{3}=x(2); end",
  "x='abc'; x(2)=uint8(200); r={class(x),size(x)}; if ~iscell(x)&&~isstring(x), r{3}=double(x); end, if isstring(x), r{3}=x(2); end",
  "x='abc'; x(2)='a'; r={class(x),size(x)}; if ~iscell(x)&&~isstring(x), r{3}=double(x); end, if isstring(x), r{3}=x(2); end",
  "x='abc'; x(2)=\"5\"; r={class(x),size(x)}; if ~iscell(x)&&~isstring(x), r{3}=double(x); end, if isstring(x), r{3}=x(2); end",
  "x='abc'; x(2)=\"x\"; r={class(x),size(x)}; if ~iscell(x)&&~isstring(x), r{3}=double(x); end, if isstring(x), r{3}=x(2); end",
  "x='abc'; x(2)=NaN; r={class(x),size(x)}; if ~iscell(x)&&~isstring(x), r{3}=double(x); end, if isstring(x), r{3}=x(2); end",
  "x='abc'; x(2)=int8(5); r={class(x),size(x)}; if ~iscell(x)&&~isstring(x), r{3}=double(x); end, if isstring(x), r{3}=x(2); end",
  "x='abc'; x(2)=single(2.5); r={class(x),size(x)}; if ~iscell(x)&&~isstring(x), r{3}=double(x); end, if isstring(x), r{3}=x(2); end",
  "x=true(1,3); x(2)=2.7; r={class(x),size(x)}; if ~iscell(x)&&~isstring(x), r{3}=double(x); end, if isstring(x), r{3}=x(2); end",
  "x=true(1,3); x(2)=single(0.1); r={class(x),size(x)}; if ~iscell(x)&&~isstring(x), r{3}=double(x); end, if isstring(x), r{3}=x(2); end",
  "x=true(1,3); x(2)=int8(100); r={class(x),size(x)}; if ~iscell(x)&&~isstring(x), r{3}=double(x); end, if isstring(x), r{3}=x(2); end",
  "x=true(1,3); x(2)=int16(300); r={class(x),size(x)}; if ~iscell(x)&&~isstring(x), r{3}=double(x); end, if isstring(x), r{3}=x(2); end",
  "x=true(1,3); x(2)=uint8(200); r={class(x),size(x)}; if ~iscell(x)&&~isstring(x), r{3}=double(x); end, if isstring(x), r{3}=x(2); end",
  "x=true(1,3); x(2)='a'; r={class(x),size(x)}; if ~iscell(x)&&~isstring(x), r{3}=double(x); end, if isstring(x), r{3}=x(2); end",
  "x=true(1,3); x(2)=true; r={class(x),size(x)}; if ~iscell(x)&&~isstring(x), r{3}=double(x); end, if isstring(x), r{3}=x(2); end",
  "x=true(1,3); x(2)=int8(5); r={class(x),size(x)}; if ~iscell(x)&&~isstring(x), r{3}=double(x); end, if isstring(x), r{3}=x(2); end",
  "x=true(1,3); x(2)=single(2.5); r={class(x),size(x)}; if ~iscell(x)&&~isstring(x), r{3}=double(x); end, if isstring(x), r{3}=x(2); end",
  "x=[\"a\" \"b\" \"c\"]; x(2)=2.7; r={class(x),size(x)}; if ~iscell(x)&&~isstring(x), r{3}=double(x); end, if isstring(x), r{3}=x(2); end",
  "x=[\"a\" \"b\" \"c\"]; x(2)=single(0.1); r={class(x),size(x)}; if ~iscell(x)&&~isstring(x), r{3}=double(x); end, if isstring(x), r{3}=x(2); end",
  "x=[\"a\" \"b\" \"c\"]; x(2)=int8(100); r={class(x),size(x)}; if ~iscell(x)&&~isstring(x), r{3}=double(x); end, if isstring(x), r{3}=x(2); end",
  "x=[\"a\" \"b\" \"c\"]; x(2)=int16(300); r={class(x),size(x)}; if ~iscell(x)&&~isstring(x), r{3}=double(x); end, if isstring(x), r{3}=x(2); end",
  "x=[\"a\" \"b\" \"c\"]; x(2)=uint8(200); r={class(x),size(x)}; if ~iscell(x)&&~isstring(x), r{3}=double(x); end, if isstring(x), r{3}=x(2); end",
  "x=[\"a\" \"b\" \"c\"]; x(2)='a'; r={class(x),size(x)}; if ~iscell(x)&&~isstring(x), r{3}=double(x); end, if isstring(x), r{3}=x(2); end",
  "x=[\"a\" \"b\" \"c\"]; x(2)=true; r={class(x),size(x)}; if ~iscell(x)&&~isstring(x), r{3}=double(x); end, if isstring(x), r{3}=x(2); end",
  "x=[\"a\" \"b\" \"c\"]; x(2)=\"5\"; r={class(x),size(x)}; if ~iscell(x)&&~isstring(x), r{3}=double(x); end, if isstring(x), r{3}=x(2); end",
  "x=[\"a\" \"b\" \"c\"]; x(2)=\"x\"; r={class(x),size(x)}; if ~iscell(x)&&~isstring(x), r{3}=double(x); end, if isstring(x), r{3}=x(2); end",
  "x=[\"a\" \"b\" \"c\"]; x(2)=1i; r={class(x),size(x)}; if ~iscell(x)&&~isstring(x), r{3}=double(x); end, if isstring(x), r{3}=x(2); end",
  "x=[\"a\" \"b\" \"c\"]; x(2)={7}; r={class(x),size(x)}; if ~iscell(x)&&~isstring(x), r{3}=double(x); end, if isstring(x), r{3}=x(2); end",
  "x=[\"a\" \"b\" \"c\"]; x(2)=missing; r={class(x),size(x)}; if ~iscell(x)&&~isstring(x), r{3}=double(x); end, if isstring(x), r{3}=x(2); end",
  "x=[\"a\" \"b\" \"c\"]; x(2)=NaN; r={class(x),size(x)}; if ~iscell(x)&&~isstring(x), r{3}=double(x); end, if isstring(x), r{3}=x(2); end",
  "x=[\"a\" \"b\" \"c\"]; x(2)=int8(5); r={class(x),size(x)}; if ~iscell(x)&&~isstring(x), r{3}=double(x); end, if isstring(x), r{3}=x(2); end",
  "x=[\"a\" \"b\" \"c\"]; x(2)=single(2.5); r={class(x),size(x)}; if ~iscell(x)&&~isstring(x), r{3}=double(x); end, if isstring(x), r{3}=x(2); end",
  "x={1,2,3}; x(2)={7}; r={class(x),size(x)}; if ~iscell(x)&&~isstring(x), r{3}=double(x); end, if isstring(x), r{3}=x(2); end",
  "x=[]; x(2)=2.7; r={class(x),size(x)}; if ~iscell(x)&&~isstring(x), r{3}=double(x); end, if isstring(x), r{3}=x(2); end",
  "x=[]; x(2)=single(0.1); r={class(x),size(x)}; if ~iscell(x)&&~isstring(x), r{3}=double(x); end, if isstring(x), r{3}=x(2); end",
  "x=[]; x(2)=int8(100); r={class(x),size(x)}; if ~iscell(x)&&~isstring(x), r{3}=double(x); end, if isstring(x), r{3}=x(2); end",
  "x=[]; x(2)=int16(300); r={class(x),size(x)}; if ~iscell(x)&&~isstring(x), r{3}=double(x); end, if isstring(x), r{3}=x(2); end",
  "x=[]; x(2)=uint8(200); r={class(x),size(x)}; if ~iscell(x)&&~isstring(x), r{3}=double(x); end, if isstring(x), r{3}=x(2); end",
  "x=[]; x(2)='a'; r={class(x),size(x)}; if ~iscell(x)&&~isstring(x), r{3}=double(x); end, if isstring(x), r{3}=x(2); end",
  "x=[]; x(2)=true; r={class(x),size(x)}; if ~iscell(x)&&~isstring(x), r{3}=double(x); end, if isstring(x), r{3}=x(2); end",
  "x=[]; x(2)=\"5\"; r={class(x),size(x)}; if ~iscell(x)&&~isstring(x), r{3}=double(x); end, if isstring(x), r{3}=x(2); end",
  "x=[]; x(2)=\"x\"; r={class(x),size(x)}; if ~iscell(x)&&~isstring(x), r{3}=double(x); end, if isstring(x), r{3}=x(2); end",
  "x=[]; x(2)=1i; r={class(x),size(x)}; if ~iscell(x)&&~isstring(x), r{3}=double(x); end, if isstring(x), r{3}=x(2); end",
  "x=[]; x(2)=missing; r={class(x),size(x)}; if ~iscell(x)&&~isstring(x), r{3}=double(x); end, if isstring(x), r{3}=x(2); end",
  "x=[]; x(2)=NaN; r={class(x),size(x)}; if ~iscell(x)&&~isstring(x), r{3}=double(x); end, if isstring(x), r{3}=x(2); end",
  "x=[]; x(2)=int8(5); r={class(x),size(x)}; if ~iscell(x)&&~isstring(x), r{3}=double(x); end, if isstring(x), r{3}=x(2); end",
  "x=[]; x(2)=single(2.5); r={class(x),size(x)}; if ~iscell(x)&&~isstring(x), r{3}=double(x); end, if isstring(x), r{3}=x(2); end",
  "x=''; x(2)=2.7; r={class(x),size(x)}; if ~iscell(x)&&~isstring(x), r{3}=double(x); end, if isstring(x), r{3}=x(2); end",
  "x=''; x(2)=single(0.1); r={class(x),size(x)}; if ~iscell(x)&&~isstring(x), r{3}=double(x); end, if isstring(x), r{3}=x(2); end",
  "x=''; x(2)=int8(100); r={class(x),size(x)}; if ~iscell(x)&&~isstring(x), r{3}=double(x); end, if isstring(x), r{3}=x(2); end",
  "x=''; x(2)=int16(300); r={class(x),size(x)}; if ~iscell(x)&&~isstring(x), r{3}=double(x); end, if isstring(x), r{3}=x(2); end",
  "x=''; x(2)=uint8(200); r={class(x),size(x)}; if ~iscell(x)&&~isstring(x), r{3}=double(x); end, if isstring(x), r{3}=x(2); end",
  "x=''; x(2)='a'; r={class(x),size(x)}; if ~iscell(x)&&~isstring(x), r{3}=double(x); end, if isstring(x), r{3}=x(2); end",
  "x=''; x(2)=\"5\"; r={class(x),size(x)}; if ~iscell(x)&&~isstring(x), r{3}=double(x); end, if isstring(x), r{3}=x(2); end",
  "x=''; x(2)=\"x\"; r={class(x),size(x)}; if ~iscell(x)&&~isstring(x), r{3}=double(x); end, if isstring(x), r{3}=x(2); end",
  "x=''; x(2)=NaN; r={class(x),size(x)}; if ~iscell(x)&&~isstring(x), r{3}=double(x); end, if isstring(x), r{3}=x(2); end",
  "x=''; x(2)=int8(5); r={class(x),size(x)}; if ~iscell(x)&&~isstring(x), r{3}=double(x); end, if isstring(x), r{3}=x(2); end",
  "x=''; x(2)=single(2.5); r={class(x),size(x)}; if ~iscell(x)&&~isstring(x), r{3}=double(x); end, if isstring(x), r{3}=x(2); end",
  "x=single([]); x(2)=2.7; r={class(x),size(x)}; if ~iscell(x)&&~isstring(x), r{3}=double(x); end, if isstring(x), r{3}=x(2); end",
  "x=single([]); x(2)=single(0.1); r={class(x),size(x)}; if ~iscell(x)&&~isstring(x), r{3}=double(x); end, if isstring(x), r{3}=x(2); end",
  "x=single([]); x(2)=int8(100); r={class(x),size(x)}; if ~iscell(x)&&~isstring(x), r{3}=double(x); end, if isstring(x), r{3}=x(2); end",
  "x=single([]); x(2)=int16(300); r={class(x),size(x)}; if ~iscell(x)&&~isstring(x), r{3}=double(x); end, if isstring(x), r{3}=x(2); end",
  "x=single([]); x(2)=uint8(200); r={class(x),size(x)}; if ~iscell(x)&&~isstring(x), r{3}=double(x); end, if isstring(x), r{3}=x(2); end",
  "x=single([]); x(2)='a'; r={class(x),size(x)}; if ~iscell(x)&&~isstring(x), r{3}=double(x); end, if isstring(x), r{3}=x(2); end",
  "x=single([]); x(2)=true; r={class(x),size(x)}; if ~iscell(x)&&~isstring(x), r{3}=double(x); end, if isstring(x), r{3}=x(2); end",
  "x=single([]); x(2)=1i; r={class(x),size(x)}; if ~iscell(x)&&~isstring(x), r{3}=double(x); end, if isstring(x), r{3}=x(2); end",
  "x=single([]); x(2)=missing; r={class(x),size(x)}; if ~iscell(x)&&~isstring(x), r{3}=double(x); end, if isstring(x), r{3}=x(2); end",
  "x=single([]); x(2)=NaN; r={class(x),size(x)}; if ~iscell(x)&&~isstring(x), r{3}=double(x); end, if isstring(x), r{3}=x(2); end",
  "x=single([]); x(2)=int8(5); r={class(x),size(x)}; if ~iscell(x)&&~isstring(x), r{3}=double(x); end, if isstring(x), r{3}=x(2); end",
  "x=single([]); x(2)=single(2.5); r={class(x),size(x)}; if ~iscell(x)&&~isstring(x), r{3}=double(x); end, if isstring(x), r{3}=x(2); end",
  "x=int8([]); x(2)=2.7; r={class(x),size(x)}; if ~iscell(x)&&~isstring(x), r{3}=double(x); end, if isstring(x), r{3}=x(2); end",
  "x=int8([]); x(2)=single(0.1); r={class(x),size(x)}; if ~iscell(x)&&~isstring(x), r{3}=double(x); end, if isstring(x), r{3}=x(2); end",
  "x=int8([]); x(2)=int8(100); r={class(x),size(x)}; if ~iscell(x)&&~isstring(x), r{3}=double(x); end, if isstring(x), r{3}=x(2); end",
  "x=int8([]); x(2)=int16(300); r={class(x),size(x)}; if ~iscell(x)&&~isstring(x), r{3}=double(x); end, if isstring(x), r{3}=x(2); end",
  "x=int8([]); x(2)=uint8(200); r={class(x),size(x)}; if ~iscell(x)&&~isstring(x), r{3}=double(x); end, if isstring(x), r{3}=x(2); end",
  "x=int8([]); x(2)='a'; r={class(x),size(x)}; if ~iscell(x)&&~isstring(x), r{3}=double(x); end, if isstring(x), r{3}=x(2); end",
  "x=int8([]); x(2)=true; r={class(x),size(x)}; if ~iscell(x)&&~isstring(x), r{3}=double(x); end, if isstring(x), r{3}=x(2); end",
  "x=int8([]); x(2)=1i; r={class(x),size(x)}; if ~iscell(x)&&~isstring(x), r{3}=double(x); end, if isstring(x), r{3}=x(2); end",
  "x=int8([]); x(2)=NaN; r={class(x),size(x)}; if ~iscell(x)&&~isstring(x), r{3}=double(x); end, if isstring(x), r{3}=x(2); end",
  "x=int8([]); x(2)=int8(5); r={class(x),size(x)}; if ~iscell(x)&&~isstring(x), r{3}=double(x); end, if isstring(x), r{3}=x(2); end",
  "x=int8([]); x(2)=single(2.5); r={class(x),size(x)}; if ~iscell(x)&&~isstring(x), r{3}=double(x); end, if isstring(x), r{3}=x(2); end",
  "x=true(1,0); x(2)=2.7; r={class(x),size(x)}; if ~iscell(x)&&~isstring(x), r{3}=double(x); end, if isstring(x), r{3}=x(2); end",
  "x=true(1,0); x(2)=single(0.1); r={class(x),size(x)}; if ~iscell(x)&&~isstring(x), r{3}=double(x); end, if isstring(x), r{3}=x(2); end",
  "x=true(1,0); x(2)=int8(100); r={class(x),size(x)}; if ~iscell(x)&&~isstring(x), r{3}=double(x); end, if isstring(x), r{3}=x(2); end",
  "x=true(1,0); x(2)=int16(300); r={class(x),size(x)}; if ~iscell(x)&&~isstring(x), r{3}=double(x); end, if isstring(x), r{3}=x(2); end",
  "x=true(1,0); x(2)=uint8(200); r={class(x),size(x)}; if ~iscell(x)&&~isstring(x), r{3}=double(x); end, if isstring(x), r{3}=x(2); end",
  "x=true(1,0); x(2)='a'; r={class(x),size(x)}; if ~iscell(x)&&~isstring(x), r{3}=double(x); end, if isstring(x), r{3}=x(2); end",
  "x=true(1,0); x(2)=true; r={class(x),size(x)}; if ~iscell(x)&&~isstring(x), r{3}=double(x); end, if isstring(x), r{3}=x(2); end",
  "x=true(1,0); x(2)=int8(5); r={class(x),size(x)}; if ~iscell(x)&&~isstring(x), r{3}=double(x); end, if isstring(x), r{3}=x(2); end",
  "x=true(1,0); x(2)=single(2.5); r={class(x),size(x)}; if ~iscell(x)&&~isstring(x), r{3}=double(x); end, if isstring(x), r{3}=x(2); end",
  "[a,n,e,x]=sscanf('1e','%f'); r={a,n,e,x};",
  "[a,n,e,x]=sscanf('1e+','%f'); r={a,n,e,x};",
  "[a,n,e,x]=sscanf('1e 5','%f'); r={a,n,e,x};",
  "[a,n,e,x]=sscanf('0x','%i'); r={a,n,e,x};",
  "[a,n,e,x]=sscanf('0xg','%x'); r={a,n,e,x};",
  "[a,n,e,x]=sscanf('08','%i'); r={a,n,e,x};",
  "[a,n,e,x]=sscanf('infinity 5','%f'); r={a,n,e,x};",
  "[a,n,e,x]=sscanf('nan(1) 5','%f'); r={a,n,e,x};",
  "[a,n,e,x]=sscanf('abcabc','abc'); r={a,n,e,x};",
  "[a,n,e,x]=sscanf('ababab','ab'); r={a,n,e,x};",
  "[a,n,e,x]=sscanf('ababax','ab'); r={a,n,e,x};",
  "[a,n,e,x]=sscanf('ab','abc'); r={a,n,e,x};",
  "[a,n,e,x]=sscanf('ab','%*s'); r={a,n,e,x};",
  "[a,n,e,x]=sscanf('ab cd','%*s %s'); r={a,n,e,x};",
  "[a,n,e,x]=sscanf('abc de','%s',1); r={a,n,e,x};",
  "[a,n,e,x]=sscanf('abc 5 x','%s %d'); r={a,n,e,x};",
  "[a,n,e,x]=sscanf('1 2 3 ','%d'); r={a,n,e,x};",
  "[a,n,e,x]=sscanf('1,2,','%d,'); r={a,n,e,x};",
  "[a,n,e,x]=sscanf('1 2 3','%d',3); r={a,n,e,x};",
  "[a,n,e,x]=sscanf('1 2 x','%d'); r={a,n,e,x};",
  "[a,n,e,x]=sscanf('','%s'); r={a,n,e,x};",
  "[a,n,e,x]=sscanf('   ','%d'); r={a,n,e,x};",
  "[a,n,e,x]=sscanf('abc','%[xyz]'); r={a,n,e,x};",
  "r=sprintf('%d\\n%1$d',[1 2 3]);",
  "[x,f,e]=fzero(@(x)sqrt(x-2),[2 3]); r={x,f,e};",
  "[x,f,e,o]=fzero(@(x)log(x)+5,1); r={o.iterations,o.funcCount,o.intervaliterations};",
  "[x,f,e]=fzero(@(x)(x-1.2)*(1+1i*(x>1.1&x<1.9)),[1 3]); r={x,f,e};",
  "k=1; x=1:3; [x(k), k, x(k)] = deal(7,3,9); r={x,k};",
  "s=struct; [s.a, s.b] = deal(1, 2); r={s.a,s.b};",
  "s=struct('a',{1,2}); [s.a] = deal(5,6); r=[s.a];",
  "c=cell(1,2); [c{:}] = deal(1,2); r=c;",
  "r=sscanf('abcde','%s',[4 Inf]);",
  "x=[]; x(1).a=3; r=x;",
  "x=[]; x{2}=3; r=x;",
  "x=zeros(1,0); x{1}=3; r=x;",
  "x=''; x{1}=3; r=x;",
  "x=''; x(1).a=3; r=x;",
  "x=[]; x.a=3; r=x;",
  "x={}; x(1)={5}; r=x;",
]) program(source);

// A value of each class put in an array of each class: the class of the array stays, and an empty array takes the one of the value.
const ARRAYS = ['[1 2 3]', 'single([1 2 3])', 'int8([1 2 3])', 'uint16([1 2 3])', 'int64([1 2 3])', '[true false true]', "'abc'", '["a" "b" "c"]', '{1, 2, 3}', '[1i 2 3]', '[]', "''", 'int8([])', 'zeros(1, 0)', '{}', '""', 'strings(1, 0)', "struct('a', {1, 2, 3})", '@sin', 'missing'];
const ONES = ['5', '2.5', '-1', '300', 'NaN', 'Inf', 'true', "'z'", '"q"', '"7"', 'single(0.1)', 'int8(100)', 'uint8(200)', 'int64(2)^60', '1i', '{4}', "struct('a', 9)", '@cos', 'missing', '[]', "''", '[8 9]'];
for (const a of ARRAYS) for (const v of ONES) {
  program(`x = ${a};\nx(2) = ${v};\nr = x;`);
  program(`x = ${a};\nx${pick(['(5)', '(1, 3)', '(1:2)', '(:)', '{2}', '(2, 2)', '(end + 1)', '(true)'])} = ${v};\nr = x;`);
}
// switch over a value of each class, with a case of each class, alone and in a cell array.
const ON = ['5', '97', 'single(5)', 'int8(5)', 'true', "'a'", "'ab'", "''", '"a"', '"5"', 'NaN', '1i', '[]', '[1 2]', '{1}', '@sin', "struct('a', 1)", 'missing', "['ab'; 'cd']", '["a" "b"]', 'single(0.1)', '0.1'];
for (const a of ON) for (const v of ON) {
  program(`r = 0;\nswitch ${a}\n  case ${v}\n    r = 1;\n  otherwise\n    r = 2;\nend`);
  program(`r = 0;\nswitch ${a}\n  case {${pick(ON)}, ${v}}\n    r = 1;\n  case ${pick(ON)}\n    r = 2;\nend`);
}
// Several outputs into places of variables, which are filled from left to right.
const PLACES = ['k', 'x', 'x(k)', 'x(2)', 'x(end + 1)', 'x(:)', 'c{k}', 'c{2}', 'c{end + 1}', 's.a', 's(k).a', 's(2).b', '~', 'y', 'x(k + 1)'];
for (let n = 0; n < 400; n++) {
  const list = Array.from({ length: int(2, 4) }, () => pick(PLACES));
  program(`k = ${int(1, 3)};\nx = [1 2 3];\nc = {1, 2};\ns.a = 1;\n[${list.join(', ')}] = deal(${list.map(() => pick(['2', '3', '1', 'int8(4)', "'b'", '[]', '{7}', '[5 6]'])).join(', ')});`);
}
// Values put in an array with no value yet, or in an empty one of each shape and class. A lone : is the whole side.
const BLANKS = ['', '', 'zeros(0, 0)', 'zeros(0, 3)', 'zeros(2, 0)', 'zeros(1, 0)', 'zeros(0, 1)', 'cell(0, 3)', 'cell(2, 0)', '{}', 'strings(0, 3)', 'strings(2, 0)', 'single(zeros(0, 3))', 'int8(zeros(2, 0))', 'false(0, 3)',
  'char(zeros(2, 0))', "repmat(struct('a', 1), 0, 3)", "repmat(struct('a', 1), 2, 0)", '[1 2 3; 4 5 6]', '{1, 2; 3, 4}'];
const SPOTS = [':', ':, 1', '1, :', ':, :', ':, 4', '3, :', ':, [1 2]', '[1 2], :', ':, []', '[], :', 'end + 1, :', ':, end + 1', '2, 2', '4', '[]', '[], 5'];
const SHAPES = ['1', '[1 2]', '[1; 2]', '[1 2; 3 4]', '[1 2 3]', 'zeros(0, 0)', 'zeros(0, 2)', 'zeros(2, 0)', 'zeros(1, 0)', 'zeros(0, 1)', 'zeros(0, 3)', '[]'];
const DRESS = [(v) => v, (v) => v, (v) => `(${v}) * 1i`, (v) => `single(${v})`, (v) => `int8(${v})`, (v) => `logical(${v})`, (v) => `char(${v} + 64)`, (v) => `string(${v})`, (v) => `num2cell(${v})`, (v) => `repmat(struct('a', 7), size(${v}))`];
for (let n = 0; n < 1200; n++) {
  const from = pick(BLANKS);
  const alike = /cell|\{/.test(from) ? DRESS[8] : /struct/.test(from) ? DRESS[9] : /strings/.test(from) ? DRESS[7] : pick(DRESS);
  const v = pick(SHAPES);
  program(`${from && `x = ${from};\n`}x(${pick(SPOTS)}) = ${v === '[]' ? v : (int(0, 9) ? alike : pick(DRESS))(v)};\nr = size(x);`);
}

// Phase 74: eval, and err.stack.
{
  const FN = `
function r = inner(x)
  if x > 2
    error('a:b', 'big %d', x);
  end
  r = x;
end
function r = outer(x)
  r = 0;
  for k = 1:x
    r = r + inner(k);
  end
end
function r = safe(x)
  try
    r = outer(x);
  catch e
    rethrow(e)
  end
end
function r = again(x)
  try
    r = outer(x);
  catch e
    throw(e)
  end
end
function varargout = two(varargin)
  for k = 1:nargout, varargout{k} = k * 10; end
end
function r = back(x)
  r = 1;
  eval('if x > 1, r = 2; end');
  eval('r = r + inner(x);', 'r = -1;');
end`;
  for (const source of [
    "try, outer(2), catch e, end\nr = 1;",
    "try, outer(5), catch e, end\nr = e.stack;",
    "try, outer(5), catch e, end\nr = [e.stack.line];",
    "try, outer(5), catch e, end\nr = {e.stack.name};",
    "try\n  safe(4);\ncatch e\n  r = e.stack;\nend",
    "try\n  again(4);\ncatch e\n  r = e.stack;\nend",
    "try\n  eval('outer(4)');\ncatch e\n  r = e.stack;\nend",
    "eval('outer(4)', 'r = 5;');",
    "r = back(3);",
    "r = back(2);",
    "r = back(1);",
    "try, inner(1, 2), catch e, r = e.stack; end",
    "try, cellfun(@(x) inner(x), {5}), catch e, r = e.stack; end",
    "try, cellfun(@inner, {1, 5}), catch e, r = e.stack; end",
    "c = {}; [c{1:3}] = two(); r = c;",
    "[a, b] = two; r = [a b];",
    "s = struct('a', {1, 2}); [s.a] = two(); r = [s.a];",
    "f = @(x) eval('x + 1'); r = f(3);",
    "eval('outer(5)')",
    "x = 1;\neval('x(7)')\nr = 2;",
    "x = 1;\nif x, eval('y = inner(9);'), end",
    "r = 0;\nwhile r < 3\n  eval('r = r + 1;');\nend",
    "for k = 1:3\n  if k == 2, eval('error(''m'')', 'r = k;'); end\nend",
    "r = 1; eval('r = 2; error(''x''); r = 3;', 'r = r + 10;');",
    "try, eval('error(''q:w'', ''z'')'), catch e, r = e.message; end",
    "eval('try, error(''q:w'', ''z''), catch e, r = e.identifier; end')",
    "eval('f = @(x) x * 2; r = f(4);')",
    "r = cellfun(@(t) eval(t), {'1', '2+3'});",
    "cellfun(@(t) eval(t), {'disp(1)', 'x = 3'})",
    "f = @() eval('r = 3'); f()",
    "eval('eval(''x = 1'')')",
    "eval = 3;",
    "for k = 1:3, eval(sprintf('x%d = k;', k)); end\nr = x1 + x2 + x3;",
    "eval('x = 1, y = 2;')",
    "x = eval('1:3')\n[m, k] = eval('max(x)')",
    "eval(5)",
    "eval()",
    "eval('1', '2', '3')",
    "r = eval('x = 3');",
    "r = eval('');",
    "eval('function q, end')",
    "eval('for k = 1:3, k, end')",
    "eval('break')",
    "for k = 1:3, eval('break'), end",
    "c = {1, 2}; [a, b] = eval('c{:}')",
    "c = {1, 2}; [a, b, d] = eval('c{:}')",
    "[a, b] = eval('5')",
    "eval('plot(1:3)')",
    "eval(\"disp('text')\")",
    "r = eval('two');",
    "[a, b] = eval('two')",
    "eval('r = 1', 5)",
    "eval('r = nothing', 5)"]) program(source + FN);
  // eval at random: the same lines, as they are and as the text of eval, must leave the same variables.
  const value = () => pick([`${int(-5, 5)}`, 'x', 'y', '[x y]', "'it''s'", 'numel(x)', 'x(1)', '{x, 1}', 'nothing', 'x + y']);
  for (let k = 0; k < 150; k++) {
    const lines = Array.from({ length: int(1, 4) }, () => `${pick(['x', 'y', 'z'])} = ${value()}${pick([';', ','])}`).join(' ');
    const text = `'${lines.replace(/'/g, "''")}'`;
    const spare = random() < 0.5 ? `, '${pick(['z = 9;', 'z = x;', 'nothing'])}'` : '';
    program(`x = 1; y = 2;\n${pick([`eval(${text}${spare});`, `s = ${text};\neval(s${spare})`, `try\n  eval(${text});\ncatch e\n  z = e.identifier;\nend`, `f = @(x) eval('${pick(['x', 'x + 1', 'y'])}'${spare});\nz = f(4)`])}`);
  }
}
