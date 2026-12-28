/*
  Alisti Text Patterns Battery

  Copyright (c) 2026, Augusto Damasceno.
  All rights reserved.

  SPDX-License-Identifier: BSD-2-Clause
*/
/* Battery for alisti/src/pattern.js, and for the functions of numbers that take text. Output: pattern.json. Checked by
 * test_pattern.py. */
const { evaluate } = Alisti.engine;
const session = (lines, fn = 'session') => {
  const ws = Alisti.workspace.create();
  record(fn, lines, lines.map((text) => attempt(() => encodeStatement(text, evaluate(text, ws)))));
};

// The examples of MATLAB's documentation. test_pattern.py holds the results the pages print.
session(["regexp('bat cat can car coat court CUT ct CAT-scan', 'c[aeiou]+t')", "regexp({'Madrid, Spain', 'Romeo and Juliet', 'MATLAB is great'}, '[A-Z]')", "regexp('EXTRA! The regexp function helps you relax.', '\\w*x\\w*', 'match')",
  "regexp('she sells sea shells by the seashore', '[Ss]h.', 'split')", "regexp('andrew', 'and(y|rew)', 'tokens', 'once')", "regexp('andrew', '(and(y|rew))', 'tokens', 'once')",
  "regexp('01/11/2000  20-02-2020  03/30/2000  16-04-2020', '(?<month>\\d+)/(?<day>\\d+)/(?<year>\\d+)|(?<day2>\\d+)-(?<month2>\\d+)-(?<year2>\\d+)', 'tokens', 'once')",
  "regexprep('I walk up, they walked up, we are walking up.', 'walk(\\w*) up', 'ascend$1')", "regexprep('Norma Jean Baker', '(\\w+\\s\\w+)\\s(\\w+)', '$2, $1')", "regexprep('Put your 2 cents in.', '2 cents', '\\$0\\.02')", "regexprep('abc', '^', '__', 'emptymatch')",
  "[val, count, errmsg, next] = sscanf('3.14159 are the first 6 digits of pi', '%f')", "sscanf('78 F 72 F 64 F 66 F 49 F', '%d %*s')", "sscanf('5.5 4 1', '%f')", 'split("10 apples", " ")', 'split(["Mary Butler"; "Santiago Marquez"; "Diana Lee"], " ")', 'split(["Mary Butler"; "Santiago Marquez"; "Diana Lee"], " ", 1)',
  'join(["Carlos" "Sada"; "Ella" "Olsen"; "Diana" "Lee"])', 'extractBetween("The quick brown fox jumps", " brown", "jumps", \'Boundaries\', \'inclusive\')', "extractBetween('mushrooms, peppers, and onions', 12, 18)", 'extractBetween("small|medium|large", 6, 13, \'Boundaries\', \'exclusive\')',
  'pad(["129.02"; "4.45"], 7, \'left\', \'0\')', "sin('a')", "max('abc')"], 'docs');
// Nothing found: 0×1 for one text and n×0 for a column of n, as MATLAB R2026b (matlab_values.json).
session(["extractBetween('abc', 'x', 'y')", 'extractBetween("abc", "x", "y")', 'extractBetween(["abc"; "xyz"], "q", "r")', "extractBetween({'abc'}, 'x', 'y')"], 'none');

// What the rewriting takes and what it stops at.
const EXPRS = ['a', 'a|b', '(a)|(b)', '(a|b)+', '(ab)*', '(a)(b)?', '(?:a(b))?', 'a{2}', 'a{1,}', 'a{1,2}', 'a{2,1}', 'a{', 'a{x}', 'a{,2}', '{', 'a**', 'a*?', 'a+?', 'a??', 'a++', 'a?+', '*a', '(*)', '(a', 'a)', '()', '(|a)', '[ab]', '[^ab]', '[a-c]', '[c-a]', '[]a]', '[^]a]', '[a', '[a\\]b]', '[\\w-]',
  '[\\d-x]', '[a-\\d]', '[-a]', '[a-]', '[\\W]', '[[:alpha:]]', '[a[b]', '[$^.]', '[\\n\\t]', '[\\x41-\\x43]', '\\w+', '\\W', '\\d', '\\D+', '\\s', '\\S+', '\\n', '\\t', '\\a', '\\b', '\\x61', '\\x{62}', '\\x6', '\\o141', '\\o{142}', '\\o9', '\\x{10000}', '\\.', '\\\\', '\\', '\\e', '\\B', '\\Z', '\\0', '\\1', '(a)\\1', '(a)\\2', '(a\\1)', '(a)?\\1',
  '(a)|\\1', '(?:(a)|b)\\1', '(a)\\12', '(a)(b)\\2\\1', '(?=a)', '(?!a)b', '(?<=a)b', '(?<!a)b', '(?=(a))', '(?=a)*', '(?>a)', '(?i)a', '(?@disp)', '(?<n>a)', '(?<n>a)(?<n>b)', '(?<n>a)(b)', '((?<n>a))', '(?<n>a(b))', '(?<1>a)', '(a(b(c)))', '((a)|(b))+', '(?:(a)|b)+', '(?:(a)b)+', '(?:(a)?b)+', '(?:(a)|b)?', '(?#note)a', '(?#note', '^a', 'a$', '^', '$', '^*', '\\<a', 'a\\>', '\\<',
  '\\<+', '.', '.*', '.+?b', 'a.b', '\\$', 'a b', 'a #b', '#', '-', '\\-', '/', ' ', '"', 'é', 'A', '(A)|a', '[A-Z]+', '[^A-Z]', '(a*)', '(a*)b', '(a*)*b', '(a|)b', 'x*', 'x*|a', '|a', 'a||b', '(?:)', '(?:a|b|c)+', '\\w+\\s*=\\s*\\d+'];
const quoted = (s) => (/[\n\t]/.test(s) ? "sprintf('" + s.replace(/\\/g, '\\\\').replace(/%/g, '%%').replace(/'/g, "''").replace(/\n/g, '\\n').replace(/\t/g, '\\t') + "')" : "'" + s.replace(/'/g, "''") + "'");
const SUBJECTS = ['aab ba b1_', 'A b\na\tAB', 'x = 12', ''];
for (const e of EXPRS) {
  session(SUBJECTS.flatMap((s) => ['[a, b, c, d, e, f, g] = regexp(' + quoted(s) + ', ' + quoted(e) + ')', 'd = regexp(' + quoted(s) + ', ' + quoted(e) + ", 'match', 'once')"])
    .concat([['ignorecase'], ['emptymatch'], ['lineanchors', 'dotexceptnewline'], ['freespacing']].map((o) => '[m, t, s] = regexp(' + quoted(SUBJECTS[1]) + ', ' + quoted(e) + ", 'match', 'tokens', 'split', " + o.map((x) => "'" + x + "'").join(', ') + ')'),
      ['r = regexprep(' + quoted(SUBJECTS[0]) + ', ' + quoted(e) + ", '<$0>')", 'r = regexprep(' + quoted(SUBJECTS[0]) + ', ' + quoted(e) + ", '[$1]', 'once')"]));
}
session(['$0', '$1', '$2', '$3', '$10', '$', 'a$', '$a', '\\$1', '\\\\', '\\', '\\n', '\\q', '\\1', '$&', '$' + String.fromCharCode(96), "$'", '$<n>', '$<m>', '$<n', '\${upper($0)}', '', '-', '.', '%d', 'é'].flatMap((r) => ["regexprep('xaby', '(a)(?<n>b)', " + quoted(r) + ')', "regexprep('xaby', '(a)|(b)', " + quoted(r) + ')']));

// Every kind of value in each place.
const KINDS = ['3', '0', '-1', '2.5', 'NaN', 'Inf', '[]', '[1 2]', '[2 Inf]', '[0 2]', 'true', '2i', "''", "'a'", "'abc'", "['ab'; 'cd']", '""', '"ab"', '["ab" "cd"]', '["ab"; "bb"]', 'string(NaN)', '["ab" string(NaN)]', '{}', '{1}', "{'ab', 'cb'}", "{'ab'; 'cb'}", "{['ab'; 'cd']}", "struct('a', 1)", '@sin', "'left'", "'once'", 'strings(0, 1)'];
const places = (outs, name, good) => session(KINDS.flatMap((v) => good.map((_, k) => outs + name + '(' + good.map((g, j) => (j === k ? v : g)).join(', ') + ')')));
places('', 'regexp', ["'abcab'", "'b'", "'match'", "'once'"]);
places('[p, q] = ', 'regexp', ['"abcab"', '"b"', "'start'", "'split'"]);
places('', 'regexpi', ["'aBc'", "'b'"]);
places('', 'regexprep', ["'abcab'", "'b'", "'x'", "'once'"]);
places('', 'regexprep', ['["ab" "b"]', "{'a', 'b'}", "{'b', 'c'}"]);
places('', 'sscanf', ["'1 2 3'", "'%d'", '2']);
places('[p, q, r, s] = ', 'sscanf', ["'1 2 x'", "'%f'"]);
places('[p, q] = ', 'split', ["'cab'", "'a'", '1']);
places('', 'split', ['["ab"; "cab"]', "'a'"]);
places('', 'join', ['["ab" "b"; "c" "d"]', "'-'", '1']);
places('', 'join', ["{'ab', 'b'}"]);
places('', 'extractBetween', ["'abcab'", "'a'", "'b'", "'Boundaries'", "'inclusive'"]);
places('', 'extractBetween', ['["abc" "acb"]', '1', '2']);
for (const name of ['extractBefore', 'extractAfter', 'erase', 'strip', 'pad']) { places('', name, ["'abcab'", "'b'"]); places('', name, ['["ab"; "cb"]', '1']); places('', name, ["{'ab', 'bb'}", "'b'"]); }
places('', 'pad', ["'ab'", '5', "'both'", "'*'"]);
places('', 'strip', ["'xabx'", "'left'", "'x'"]);

const SCANS = [['10 20 30', '%d'], ['1,2,3', '%f,'], ['1, 2, 3', '%d,'], ['2.7.1', '%d.%d.%d'], ['2.5 3', '%d'], ['2.5 3', '%d%f'], ['2.5', '%3d'], ['12345', '%2d'], ['12345', '%1d%*2d'], ['1.5e3 2e-1', '%f'], ['1e', '%f'], ['1e+', '%f'], ['1ex', '%f'], ['1e5x', '%f'], ['.5 5. -.5', '%f'], ['.', '%f'], ['inf -Inf nan NaN', '%f'], ['infinity', '%f'], ['ff 0x1F', '%x'],
  ['17 08', '%o'], ['0x10 010 10', '%i'], ['09', '%i'], ['-5 +5', '%u'], ['3000000000', '%d'], ['3000000000', '%f'], ['hello world', '%s'], ['hello world', '%c'], ['hello world', '%5c'], ['hello world', '%3s'], ['age: 42', 'age: %d'], ['age:42', 'age: %d'], ['age: 42', '%s %d'], ['age: 42', '%*s %d'], ['x=1 y=2', 'x=%d y=%d'], ['x=1 z=2', 'x=%d y=%d'], ['12:34:56', '%d:%d:%d'],
  ['2026-12-25', '%d-%d-%d'], ['2026-12-25', '%4d-%2d-%2d'], ['50% 60%', '%d%%'], ['50 60', '%d%%'], ['abc123', '%[a-z]%d'], ['abc123', '%[^0-9]'], ['abc123', '%[]'], ['a]b', '%[]a]'], ['abc', '%d'], ['', '%d'], ['   ', '%d'], ['1 2 ', '%d'], ['1  2', '%d %d'], ['12abc', '%d%c'], ['12 abc', '%d%c'], ['12 abc', '%d %s'], ['1 2', 'abc'], ['1 2', ''], ['1', '%'], ['1', '%q'], ['1', '%0d'], ['1', '%.2f'], ['7 8', '%ld'], ['7 8', '%hd'], ['1\n2\t3', '%d'], ['1', '\\%d'], ['1;2', '%d;'], ['0x', '%x'], ['0x', '%i'], ['- 5', '%d'], ['--5', '%d'], ['+5', '%d'], ['1 2 3 4', '%*d %d'], ['1 2 3 4', '%*d'], ['é1', 'é%d']];
session(SCANS.flatMap(([s, f]) => ['a = sscanf(' + quoted(s) + ', ' + quoted(f) + ')', '[a, n, e, k] = sscanf(' + quoted(s) + ', ' + quoted(f) + ')', ...['2', '[2 2]', '[2 Inf]', '[3 1]'].map((z) => 'a = sscanf(' + quoted(s) + ', ' + quoted(f) + ', ' + z + ')')]));

// Functions of numbers that take text.
session(['sin', 'cos', 'tan', 'asin', 'acos', 'atan', 'sinh', 'cosh', 'tanh', 'asinh', 'acosh', 'atanh', 'exp', 'expm1', 'log', 'log1p', 'log2', 'log10', 'sqrt', 'abs', 'floor', 'ceil', 'round', 'fix', 'sign', 'any', 'all', 'diff', 'max', 'min'].flatMap((f) => [f + "('a')", f + "('abc')", f + "(['ab'; 'cd'])", f + "('')", f + '("a")', f + "({'a'})"]));
session(["[m, i] = max('hello')", "[m, i] = min('hello')", "max('abc', 98)", "max(98, 'abc')", "min('abc', 'bbb')", "max('abc', 'ab')", "max(['ab'; 'cd'], [], 2)", "max('abc', [], 'all')", "max([1 2], [], 'a')", "mod('abc', 5)", "mod(1000, 'a')", "rem('abc', 'b')", "round('a', 'b')", "round(2.5, 'a')", "any('a', 'b')", "diff('abc', 'a')", "diff('abc', 2)", "gcd('a', 2)", "mean('abc')", "sum('abc')"]);
session(['m = 1; split = 2; join = 3; pad = 4; strip = 5', 'split + join', 'regexp = 6', 'extractBefore = 7', 's = regexp(\'a1b2\', \'(\\w)(\\d)\', \'tokens\');', 's{2}{1}', "n = regexp('k=5', '(?<key>\\w+)=(?<val>\\d+)', 'names');", 'n.key', 'str2double(n.val)', "[a, b, c] = regexp('ab', 'a', 'match', 'start')", "[a, b] = regexp('ab', 'a', 'start', 'MATCH')", "regexp('ab')", "regexp('ab', 'a', 'match', 'match')", "[a, b, c] = split('a b')", "[a, b, c, d, e] = sscanf('1', '%d')"]);

// Random expressions, from a grammar, on random text.
const letters = (n, from = 'aabb1_ -\n') => Array.from({ length: n }, () => pick(from.split(''))).join('');
const expression = (depth, tokens) => {
  const atom = () => {
    const k = int(0, depth > 0 ? 13 : 8);
    if (k < 4) return pick(['a', 'b', '1', '_', ' ', '-', 'ab']);
    if (k < 7) return pick(['.', '[ab]', '[^a]', '[a-b1]', '\\w', '\\d', '\\s', '\\W', '\\S', '[\\w-]']);
    if (k === 7) return pick(['\\<', '\\>', '^', '$', '(?=a)', '(?!b)', '(?<=a)', '(?<!a)', '(?=[ab]1)']);
    if (k === 8) return tokens.count && int(0, 1) ? '\\' + int(1, Math.min(tokens.count, 9)) : 'b';
    if (k < 11) { const inner = expression(depth - 1, tokens); tokens.count += 1; return '(' + inner + ')'; }
    if (k === 11) { const inner = expression(depth - 1, tokens); tokens.count += 1; return '(?<n' + tokens.count + '>' + inner + ')'; }
    return '(?:' + expression(depth - 1, tokens) + ')';
  };
  const piece = () => { const x = atom(); return int(0, 2) || /^(?:\\[<>]|[\^$]|\(\?[=!<][^n])/.test(x) || x === 'ab' ? x : x + pick(['*', '+', '?', '{2}', '{1,2}', '*?', '+?', '??']); };
  return Array.from({ length: int(0, 4) ? 1 : 2 }, () => Array.from({ length: int(1, 4) }, piece).join('')).join('|');
};
for (let n = 0; n < 2500; n++) {
  const e = quoted(expression(int(0, 2), { count: 0 }));
  const s = quoted(letters(int(3, 14)));
  const o = pick(['', '', ", 'ignorecase'", ", 'once'", ", 'emptymatch'", ", 'lineanchors'", ", 'dotexceptnewline'"]);
  session(['[m, t, s, i, j, v] = regexp(' + s + ', ' + e + ", 'match', 'tokens', 'split', 'start', 'end', 'names'" + o + ')', 'x = regexp(' + s + ', ' + e + ", 'tokenExtents'" + o + ')', 'r = regexprep(' + s + ', ' + e + ', ' + pick(["'<$0>'", "'[$1]'", "''", "'\\\\$0$0'"]) + o + ')'], 'random');
}
for (let n = 0; n < 600; n++) {
  const s = letters(int(0, 12), 'ab,;  ');
  const words = '["' + letters(int(0, 6), 'ab, ') + '"; "' + letters(int(0, 6), 'ab, ') + '"]';
  const mark = pick(['","', '";"', '" "', '["," ";"]', '[", " ","]', '"ab"']);
  session(['[p, m] = split("' + s + '", ' + mark + ')', 'q = join(p' + pick(['', ', "-"', ', ""']) + ')', 'w = split(' + words + ', ","' + pick(['', ', 1', ', 2']) + ')', 'e = extractBetween("' + s + '", "' + pick(['a', ',', 'ab']) + '", "' + pick(['b', ',', 'a']) + '"' + pick(['', ", 'Boundaries', 'inclusive'"]) + ')',
    'l = pad(' + words + ', ' + int(0, 9) + ', \'' + pick(['left', 'right', 'both']) + "', '" + pick(['*', ' ', '0']) + "')", 't = strip(l, \'' + pick(['left', 'right', 'both']) + "')", 'u = strip(l, "*")', "b = extractBefore(" + words + ', "' + pick(['a', ',', 'b,']) + '")', "c = extractAfter('" + s + "', '" + pick(['a', ',', 'b,']) + "')", "d = erase('" + s + "', '" + pick(['a', ',', 'ab', 'aa']) + "')", "split('" + s + "')"], 'words');
  const nums = Array.from({ length: int(0, 7) }, () => pick([String(int(-99, 99)), (int(-999, 999) / 8).toString(), int(1, 9) + 'e' + int(-5, 5)]));
  const gap = pick([' ', ',', ', ', ';', '  ']);
  session(['[a, n, e, k] = sscanf(' + quoted(nums.join(gap)) + ', ' + quoted(pick(['%f', '%d', '%g']) + pick(['', gap, gap.trim()])) + pick(['', ', ' + int(1, 5), ', [2 Inf]', ', [' + int(1, 3) + ' ' + int(1, 3) + ']']) + ')'], 'scan');
}

// str2double of a cell array.
session(["str2double({'1', 'x'; '2.5', '3e2'})", 'str2double({})', 'str2double({1})', "str2double({\"5\"})", "double({'1'})", "str2double({['1'; '2']})", "str2double({'2 - 3i', ''})", "str2double({'7'})", "s = regexp('a=1, b=22', '(?<k>\\w)=(?<v>\\d+)', 'names');", 'str2double({s.v})']);

// sscanf with random formats, texts and sizes: limits of 16, 32 and 64 bits, hexadecimal, text that stops in the middle, and sizes with 0.
const FIELDS = ['%d', '%i', '%u', '%x', '%o', '%f', '%g', '%s', '%c', '%ld', '%lu', '%lx', '%hd', '%hu', '%lf', '%3d', '%2f', '%4s', '%2c', '%*d', '%*s', '%[ab]', '%[^,]', '%*c', '%%'];
const GAPS = ['', '', ' ', ',', ':', ' , ', 'x', '\\n'];
const PIECES_OF = ['12', '-7', '+3', '2.5', '1e3', '1e', '0x1F', '0x', '0x1.8p1', '017', '9999999999999999', '-9999999999999999', '40000', '99999999999999999999', 'Inf', '-inf', 'NaN', 'nano', 'abc', 'ab,', 'x', '.', '-', '.5', '5.', '1i', 'é'];
const SIZES = ['', '', '', ', 2', ', 0', ', Inf', ', 1.5', ', [2 2]', ', [2 Inf]', ', [Inf 2]', ', [1 3]', ', [0 5]', ', [3 0]', ', [2.7 2]', ', -1', ', [2 3 4]', ', NaN'];
for (let n = 0; n < 1500; n++) {
  const f = Array.from({ length: int(1, 3) }, () => pick(FIELDS) + pick(GAPS)).join('');
  const s = Array.from({ length: int(0, 5) }, () => pick(PIECES_OF)).join(pick([' ', ' ', ',', ':', '', '  ']));
  session([`[a, n, e, k] = sscanf(${quoted(s)}, ${quoted(f)}${pick(SIZES)})`, 'c = class(a)'], 'scan');
}
