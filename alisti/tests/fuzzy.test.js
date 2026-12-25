/*
  Alisti Fuzzy Battery

  Copyright (c) 2026, Augusto Damasceno.
  All rights reserved.

  SPDX-License-Identifier: BSD-2-Clause
*/
/* Battery for alisti/src/fuzzy.js. Output: fuzzy.json. Checked by test_fuzzy.py. */
const { evaluate } = Alisti.engine;
const { create } = Alisti.workspace;
// Lines run one after the other in one workspace, and what each gives. A quiet line that works is only 'ok', since a
// system grows line by line: a later line shows it whole.
const session = (lines, fn = 'session') => {
  const ws = create();
  record(fn, lines, lines.map((text) => attempt(() => {
    const r = evaluate(text, ws);
    return r.quiet ? 'ok' : encodeStatement(text, r);
  })));
};

// The tipper of MATLAB's documentation (working-from-the-command-line). test_fuzzy.py holds the results its page prints.
const TIPPER = ["fis = mamfis('Name', 'tipper');", "fis = addInput(fis, [0 10], 'Name', 'service');", "fis = addInput(fis, [0 10], 'Name', 'food');",
  "fis = addMF(fis, 'service', 'gaussmf', [1.5 0], 'Name', 'poor');", "fis = addMF(fis, 'service', 'gaussmf', [1.5 5], 'Name', 'good');", "fis = addMF(fis, 'service', 'gaussmf', [1.5 10], 'Name', 'excellent');",
  "fis = addMF(fis, 'food', 'trapmf', [-2 0 1 3], 'Name', 'rancid');", "fis = addMF(fis, 'food', 'trapmf', [7 9 10 12], 'Name', 'delicious');", "fis = addOutput(fis, [0 30], 'Name', 'tip');",
  "fis = addMF(fis, 'tip', 'trimf', [0 5 10], 'Name', 'cheap');", "fis = addMF(fis, 'tip', 'trimf', [10 15 20], 'Name', 'average');", "fis = addMF(fis, 'tip', 'trimf', [20 25 30], 'Name', 'generous');"];
session([...TIPPER, 'fis = addRule(fis, [1 1 1 1 2; 2 0 2 1 1; 3 2 3 1 2]);', 'evalfis(fis, [1 2])', 'evalfis(fis, [3 5; 2 7; 3 1])', 'fis.Rules(1).Description', 'fis.Rules(2).Description', 'fis.Rules(3).Description'], 'matlab');
session(['x = -10:0.1:10;', 'mf = trapmf(x, [-10 -8 -4 7]);', "defuzz(x, mf, 'centroid')"], 'matlab');

session([...TIPPER, 'fis = addRule(fis, ["service==poor | food==rancid => tip=cheap"; "service==good => tip=average (0.5)"]);', "fis = addRule(fis, 'If service is excellent or food is delicious then tip is generous');", 'showrule(fis)', "showrule(fis, 'Format', 'symbolic')", 'fis.Rules(2)', 'fis',
  '[y, mu, sets, total, w] = evalfis(fis, [2 1])', '[y, mu] = evalfis(fis, [1 2; 7 8])', 'gensurf(fis)', '[X, Y, Z] = gensurf(fis)', "plotmf(fis, 'input', 1)", "plotmf(fis, 'output', 1, 11)", "[x, y] = plotmf(fis, 'input', 2, 5)", "x = plotmf(fis, 'input', 2, 3)", 'evalfis(fis, [12 -3])',
  "fis.DefuzzificationMethod = 'bisector';", 'evalfis(fis, [1 2])', "fis.DefuzzificationMethod = 'mom';", 'evalfis(fis, [1 2])', "fis.DefuzzificationMethod = \"som\";", 'evalfis(fis, [1 2])', "fis.DefuzzificationMethod = 'lom';", 'evalfis(fis, [1 2])', "fis.DefuzzificationMethod = 'x';", 'evalfis(fis, [1 2])', "fis.DefuzzificationMethod = 'wtaver';", 'evalfis(fis, [1 2])',
  "fis.DefuzzificationMethod = 'centroid';", "fis.AndMethod = 'prod';", "fis.OrMethod = 'probor';", "fis.ImplicationMethod = 'prod';", "fis.AggregationMethod = 'sum';", 'evalfis(fis, [1 2])', "fis.AggregationMethod = 'probor';", 'evalfis(fis, [1 2])', 'fis.Rules(1).Weight = 0;', 'evalfis(fis, [1 2])', 'fis.Rules(1).Weight = 2;', 'evalfis(fis, [1 2])',
  'fis.Rules(1).Weight = 1;', 'fis.Inputs(1).Range = [10 0];', 'evalfis(fis, [1 2])', 'fis.Inputs(1).Range = [0 10];', "fis.Inputs(1).MembershipFunctions(1).Type = 'trimf';", 'evalfis(fis, [1 2])', 'fis.Inputs(1).MembershipFunctions(1).Parameters = [0 0 4];', 'evalfis(fis, [1 2])', 'fis.Rules = [];', 'evalfis(fis, [1 2])', 'showrule(fis)', 'fis.Inputs = 5;', 'evalfis(fis, [1 2])', 'evalfis(5, [1 2])', "evalfis(struct('Name', 'a'), 1)"]);
session([...TIPPER, "addRule(fis, 'service==poor')", "addRule(fis, 'service==poor => tip=cheap, tip=average')", "addRule(fis, 'service==poor & food==rancid | food==delicious => tip=cheap')", "addRule(fis, 'service==bad => tip=cheap')", "addRule(fis, 'wine==poor => tip=cheap')", "addRule(fis, 'service==poor => tip=cheap (2)')", "addRule(fis, 'service==poor & service==good => tip=cheap')", "addRule(fis, 'service=poor => tip=cheap')", "addRule(fis, 'service==poor => tip==cheap')", "addRule(fis, '')", "addRule(fis, 'if service is poor')", "addRule(fis, {'service==poor => tip=cheap', 5})", 'addRule(fis, 5)', 'addRule(fis, [1 1 1 1 3])', 'addRule(fis, [0 0 1 1 1])', 'addRule(fis, [1 1 0 1 1])', 'addRule(fis, [4 1 1 1 1])', 'addRule(fis, [1.5 1 1 1 1])', 'addRule(fis, [1 1 1 2 1])', 'addRule(fis, @sin)', 'addRule(fis, struct())', 'addRule(fis, {})',
  "g = addRule(fis, 'IF (service IS NOT poor) AND (food IS rancid) THEN (tip IS NOT cheap) (.25)');", 'g.Rules', 'showrule(g)', 'evalfis(g, [4 1])', "g = addRule(fis, 'service~=poor&food~=rancid=>tip~=generous');", 'g.Rules.Description', 'evalfis(g, [4 1])', "g = addRule(fis, {'service==poor=>tip=cheap', 'service==good=>tip=average'});", 'numel(g.Rules)', 'evalfis(g, [4 1])', 'evalfis(g, [4 1 2])', 'evalfis(g, [4; 1])', 'evalfis(g, [NaN 1])', "evalfis(g, 'ab')", 'evalfis(g, {1, 2})', 'evalfis(g, [])', 'evalfis(g)', '[a, b, c, d, e, f] = evalfis(g, [4 1])',
  "addMF(fis, 'service', 'trimf', [0 1], 'Name', 'x')", "addMF(fis, 'service', 'trimf', [3 2 1])", "addMF(fis, 'service', 'nomf', [3 2 1])", "addMF(fis, 'service', 'constant', 1)", "addMF(fis, 'wine')", "h = addMF(fis, 'service');", 'h.Inputs(1).MembershipFunctions(4)', "addMF(fis, 'service', 'trimf', [0 1 2], 'Name', 'poor')", "addMF(fis, 'service', 'trimf', [0 1 2], 'Name', 'a b')", "addMF(fis, 'service', 'trimf')", "addMF(fis, 'service', 'Name')", "addMF(fis, 'service', 'Name', 'q', 'VariableType', 'output')", "h = addMF(fis, 'tip', 'Name', 'q', 'VariableType', 'output');", 'h.Outputs(1).MembershipFunctions(4)',
  "addInput(fis, [1 0])", 'addInput(fis, 5)', "addInput(fis, 'Name')", "addInput(fis, [0 1], 'Name', 'food')", "addInput(fis, [0 1], 'Title', 'q')", "h = addInput(g, 'Name', 'wine');", 'h.Rules(1)', 'evalfis(h, [4 1 0.5])', 'h = addInput(fis);', 'h.Inputs(3)', "h = addInput(fis, [0 1], 'Name', 'tip');", "addMF(h, 'tip')", "h = addMF(h, 'tip', 'VariableType', 'input');", 'h.Inputs(3).MembershipFunctions', 'addOutput(5)', 'h = addOutput(g, [2 4]);', 'h.Outputs(2)', 'evalfis(h, [4 1])', 'gensurf(h)', "plotmf(h, 'output', 2)", "plotmf(h, 'x', 2)", "plotmf(h, 'input', 9)", "plotmf(h, 'input', 1, 1)", "plotmf(h, 'input', [1 2])", 'gensurf(mamfis)', 'gensurf(5)', 'x = gensurf(mamfis)', 'showrule(5)', "showrule(g, 'Format', 'x')", "showrule(g, 'Format')"]);
session(['mamfis', 'mamfis()', 'sugfis', "mamfis('Name', \"a\", 'andmethod', 'prod')", "mamfis('AndMethod', 'x')", "mamfis('NumInputs', 2)", "mamfis('Name')", "mamfis('Name', 5)", "sugfis('AggregationMethod', 'max')", "sugfis('DefuzzificationMethod', 'wtsum')", 'evalfis(mamfis, 1)', 'mamfis = 5', 'x = mamfis;', 'class(x)', 'x.Name', "mamfis('Name', 'a', 'Name', 'b')", 'addInput()', 'addMF(mamfis)', 'whos']);
// Sugeno.
session(["s = sugfis('Name', 'line');", "s = addInput(s, [0 10], 'Name', 'a');", "s = addMF(s, 'a', 'trimf', [-10 0 10], 'Name', 'low');", "s = addMF(s, 'a', 'trimf', [0 10 20], 'Name', 'high');", "s = addOutput(s, [0 100], 'Name', 'z');", "s = addMF(s, 'z', 'constant', 5, 'Name', 'c');", "s = addMF(s, 'z', 'linear', [2 1], 'Name', 'l');", "addMF(s, 'z', 'linear', [2 1 3])", "addMF(s, 'z', 'trimf', [0 1 2])", "addMF(s, 'z')",
  "s = addRule(s, [\"a==low => z=c\"; \"a==high => z=l\"]);", 'evalfis(s, [0; 2.5; 5; 7; 10; 30])', '[y, mu, r, t, w] = evalfis(s, 7)', "addRule(s, 'a==low => z~=c')", 'gensurf(s)', '[x, y, z] = gensurf(s)', "plotmf(s, 'output', 1)", "plotmf(s, 'input', 1, 4)", "s.DefuzzificationMethod = 'wtsum';", 'evalfis(s, [0; 2.5; 5])', "s = addInput(s, [0 1], 'Name', 'b');", 's.Outputs(1).MembershipFunctions(2).Parameters', 'evalfis(s, [7 1])', 'gensurf(s)', "s = addOutput(s, 'Name', 'q');", 'evalfis(s, [7 1])', '[y, mu, r, t, w] = evalfis(s, [7 1])']);
// The functions of one set.
const KINDS = ["'ab'", '"ab"', '{}', 'struct()', '@sin', '2i', '[]', 'true', 'NaN', 'Inf', '-Inf', '[1 2; 3 4]', '[]', '[1 NaN 3]'];
const GOOD = { trimf: '[1 2 4]', trapmf: '[1 2 3 5]', gaussmf: '[1.5 2]', gauss2mf: '[1 2 2 3]', gbellmf: '[2 4 3]', sigmf: '[2 3]', dsigmf: '[5 1 5 3]', psigmf: '[2 1 -3 3]', smf: '[1 4]', zmf: '[1 4]', pimf: '[1 2 3 5]' };
for (const [name, p] of Object.entries(GOOD)) {
  const lines = KINDS.flatMap((v) => [name + '(' + v + ', ' + p + ')', name + '(1:3, ' + v + ')']);
  session([name + '()', name + '(1)', name + '(1, 2, 3)', name + '(0:0.5:6, ' + p + ')', name + '(0:0.5:6, ' + p + "')", name + '((0:2)\', ' + p + ')', name + '(2, ' + p + ')', name + '(1:3, [3 2 1])', name + '(1:3, [3 2 1 0])', name + '(1:3, [2 1])', name + '(1:3, [0 0])', name + '(1:3, [2 2])', name + '(1:3, [2 2 2])', name + '(1:3, [2 2 2 2])', name + '(1:3, [0 0 0 0])', name + '(1:3, [0 1 2])', ...lines]);
}
session(['trimf(0:4, [2 2 4])', 'trimf(0:4, [0 2 2])', 'trapmf(0:4, [2 2 2 2])', 'trapmf(0:8, [0 6 2 8])', 'gauss2mf(0:8, [2 6 1 3])', 'pimf(0:8, [0 6 2 8])', 'smf(0:4, [2 2])', 'zmf(0:4, [2 2])', 'gbellmf(3, [2 0 3])', 'gbellmf(0:3, [-2 1 3])',
  'probor([0.2 0.5; 0.4 0.5])', 'probor([0.2 0.5])', 'probor([0.2; 0.5; 1])', 'probor(0.3)', 'probor([])', "probor('a')", 'probor({1})', 'probor(zeros(3, 0))', 'probor(zeros(0, 3))', 'probor([true; false])',
  ...['centroid', 'bisector', 'mom', 'som', 'lom', 'x'].flatMap((m) => ["defuzz(0:4, [0 1 1 0.5 0], '" + m + "')", "defuzz(0:4, zeros(1, 5), '" + m + "')", 'defuzz((0:4)\', [0 1 1 0.5 0], "' + m + '")']), "defuzz(0:4, [1 2], 'mom')", "defuzz([1 2; 3 4], [1 2; 3 4], 'mom')", "defuzz([1 Inf], [1 2], 'mom')", "defuzz(1, 2, 3)", "defuzz('a', 1, 'mom')", "defuzz(5, 1, 'centroid')", "defuzz([], [], 'mom')"]);

// Random sets, one MF at a time and whole systems.
const near = (lo, hi) => (random() < 0.4 ? int(lo, hi) : Math.round((lo + random() * (hi - lo)) * 1e4) / 1e4);
const up = (n) => Array.from({ length: n }, () => near(-2, 12)).sort((a, b) => a - b);
const width = () => near(1, 4) * pick([1, 1, 1, 0.5]);
const SETS = { trimf: () => up(3), trapmf: () => up(4), smf: () => up(2), zmf: () => up(2), pimf: () => up(4), gaussmf: () => [width(), near(0, 10)], gbellmf: () => [width(), near(1, 4), near(0, 10)],
  sigmf: () => [near(-4, 4), near(0, 10)], gauss2mf: () => [width(), near(0, 5), width(), near(5, 10)], dsigmf: () => [near(1, 4), near(0, 5), near(1, 4), near(5, 10)], psigmf: () => [near(1, 4), near(0, 5), -near(1, 4), near(5, 10)] };
const STRAIGHT = ['trimf', 'trapmf', 'smf', 'zmf', 'pimf'];
const vec = (v) => '[' + v.join(' ') + ']';
for (let n = 0; n < 1500; n++) {
  const type = pick(Object.keys(SETS));
  session([type + '(' + vec(Array.from({ length: int(1, 12) }, () => near(-3, 13))) + ', ' + vec(SETS[type]()) + ')']);
}
for (let n = 0; n < 600; n++) {
  const count = pick([1, 5, 9, 40, 101, 150]);
  session(["defuzz(linspace(" + near(-10, 0) + ', ' + near(1, 10) + ', ' + count + '), ' + vec(Array.from({ length: count }, () => pick([0, 1, near(0, 1), Math.round(random() * 1e4) / 1e4]))) + ", '" + pick(['centroid', 'bisector', 'mom', 'som', 'lom']) + "')"], 'defuzz');
}
for (let n = 0; n < 500; n++) {
  const sugeno = n % 3 === 2;
  // One in four has straight sets and the default methods, which test_fuzzy.py checks against exact fractions.
  const plain = n % 4 === 0 && !sugeno;
  const types = plain ? ['trimf', 'trapmf'] : n % 2 ? STRAIGHT : Object.keys(SETS);
  const [ni, no] = [int(1, 3), int(1, 2)];
  const options = sugeno ? [['AndMethod', ['min', 'prod']], ['OrMethod', ['max', 'probor']], ['DefuzzificationMethod', ['wtaver', 'wtsum']]]
    : [['AndMethod', ['min', 'prod']], ['OrMethod', ['max', 'probor']], ['ImplicationMethod', ['min', 'prod']], ['AggregationMethod', ['max', 'probor', 'sum']], ['DefuzzificationMethod', ['centroid', 'centroid', 'bisector', 'mom', 'som', 'lom']]];
  const lines = ['f = ' + (sugeno ? 'sugfis' : 'mamfis') + '(' + options.filter(() => !plain && random() < 0.5).map(([k, v]) => "'" + k + "', '" + pick(v) + "'").join(', ') + ');'];
  const counts = [];
  for (let i = 1; i <= ni + no; i++) {
    const out = i > ni;
    const name = out ? 'y' + (i - ni) : 'x' + i;
    lines.push('f = ' + (out ? 'addOutput' : 'addInput') + "(f, [0 10], 'Name', '" + name + "');");
    counts.push(int(1, 3));
    for (let k = 1; k <= counts[i - 1]; k++) {
      const type = out && sugeno ? pick(['constant', 'linear']) : pick(types);
      const params = type === 'constant' ? [near(-5, 5)] : type === 'linear' ? Array.from({ length: ni + 1 }, () => near(-5, 5)) : SETS[type]();
      lines.push("f = addMF(f, '" + name + "', '" + type + "', " + vec(params) + ", 'Name', 'm" + k + "');");
    }
  }
  const index = (from, to, not) => {
    const row = Array.from({ length: to - from }, (_, j) => (random() < 0.25 ? 0 : int(1, counts[from + j]) * (not && random() < 0.2 ? -1 : 1)));
    if (row.every((k) => k === 0)) row[0] = 1;
    return row;
  };
  const rules = Array.from({ length: int(1, 10) }, () => [...index(0, ni, true), ...index(ni, ni + no, !sugeno), pick([1, 1, 0.5, near(0, 1)]), int(1, 2)]);
  lines.push('f = addRule(f, [' + rules.map((r) => r.join(' ')).join('; ') + ']);');
  const points = Array.from({ length: 4 }, () => Array.from({ length: ni }, () => near(0, 10)).join(' '));
  lines.push('f', 'evalfis(f, [' + points.join('; ') + '])', (n % 8 ? '[y, mu]' : '[y, mu, s, t, w]') + ' = evalfis(f, [' + points[0] + '])', 'showrule(f)');
  // The first rule once more, from its own text.
  lines.push('g = f;', 'g.Rules = [];', "r = showrule(f, 'Format', '" + pick(['symbolic', 'verbose']) + "');", 'g = addRule(g, r(1, 4:end));', 'isequal(g.Rules(1), f.Rules(1))');
  session(lines, 'system');
}
