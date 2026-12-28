/*
  Alisti Solvers Battery

  Copyright (c) 2026, Augusto Damasceno.
  All rights reserved.

  SPDX-License-Identifier: BSD-2-Clause
*/
/* Battery for alisti/src/solve.js: integral, quadgk, quad, quadl, quadv, fminbnd, fminsearch, ode45, ode23, odeset and optimset, line by line.
 * Output: solve.json. Checked by test_solve.py. */
const { evaluate } = Alisti.engine;
const uniform = (lo, hi) => lo + random() * (hi - lo);
const session = (lines, fn = 'session') => {
  const ws = Alisti.workspace.create();
  record(fn, lines, lines.map((text) => attempt(() => encodeStatement(text, evaluate(text, ws)))));
};
for (let n = 0; n < 400; n++) { const t = pick([10 ** uniform(-300, 300), uniform(0, 10), int(0, 50) ** 3, 0]); record('root3', enc(t), enc(Alisti.solve.root3(t))); }

// The results MATLAB's documentation prints.
const VDP = '@(t, y) [y(2); (1 - y(1)^2)*y(2) - y(1)]';
session(['q1 = integral(@(x) exp(-x.^2).*log(x).^2, 0, Inf)', 'q2 = integral(@(x) 1./(x.^3-2*x-5), 0, 2)', 'q3 = integral(@(x) log(x), 0, 1)',
  "q4 = integral(@(x) log(x), 0, 1, 'AbsoluteTolerance', 1e-12, 'RelativeTolerance', 0)", "q5 = integral(@(x) x.^5.*exp(-x).*sin(x), 0, Inf, 'AbsTol', 1e-13, 'RelTol', 1e-8)",
  '[x1, f1, e1, o1] = fminbnd(@sin, 0, 2*pi)', 'x2 = fminbnd(@(x) sin(x - 9/7), 1, 2*pi)',
  'x3 = fminsearch(@(x) 100*(x(2) - x(1)^2)^2 + (1 - x(1))^2, [-1.2, 1])', 'x4 = fminsearch(@(x) 100*(x(2) - x(1)^2)^2 + (3 - x(1))^2, [-1, 1.9])',
  'x0 = [1, 2, 3]', '[x5, f5] = fminsearch(@(x) -norm(x + x0)^2*exp(-norm(x - x0)^2 + sum(x)), x0)',
  '[x6, f6, e6, o6] = fminsearch(@(x) 21*exp(-(x(1) - x(2))^2 - 2*x(1)^2)*cos(x(2))*sin(2*x(2)), [0.25, -0.25])',
  "[x7, f7] = fminsearch(@(x) 100*((x(2) - x(1)^2)^2) + (1 - x(1))^2, [-1, 2], optimset('TolX', 1e-7))",
  '[t, y] = ode45(@(t, y) -1000*y, [0 2], 1);', 'n45 = (numel(t) - 1) / 4', '[t, y] = ode23(@(t, y) -1000*y, [0 2], 1);', 'n23 = numel(t) - 1',
  "[t, y] = ode45(" + VDP + ", [0 20], [2 0], odeset('Refine', 1));", 'steps = t(1:31)', 'points = numel(t)',
  "options = odeset('RelTol', 1e-8, 'AbsTol', 1e-10)", "options = odeset(options, 'AbsTol', 1e-9)", "oldopts = optimset('TolFun', 1e-6)", "options = optimset(oldopts, 'TolX', 1e-6)",
  "o = optimset(optimset('Display', 'off', 'TolX', 1e-6), optimset('Display', 'none'))", 'o.Display', 'o.TolX'], 'docs');

// Integrals, minimums and equations with a known answer: test_solve.py has the answers in the same order.
session(['integral(@(x) x.^2, 0, 3)', 'integral(@(x) x.^7 - 3*x.^2, -1, 2)', 'integral(@(x) sqrt(x), 0, 1)', 'integral(@(x) 1./sqrt(x), 0, 1)', 'integral(@(x) sin(x), 0, pi)', 'integral(@(x) exp(-x.^2), -Inf, Inf)',
  'integral(@(x) exp(x), -Inf, 1)', 'integral(@(x) 1./(1 + x.^2), 0, Inf)', 'integral(@(x) 1./(1 + x.^2), -Inf, 0)', 'integral(@(x) 1./(1 + x.^2), Inf, -Inf)', 'integral(@(x) x, 3, 1)', 'integral(@(x) x, 2, 2)',
  'integral(@(x) abs(x - 0.3), 0, 1)', 'integral(@(x) 1./(1e-4 + x.^2), -1, 1)', 'integral(@(x) cos(50*x), 0, 1)', 'integral(@(x) double(x > 0.5), 0, 1)'], 'exact_integral');
session(['[x, f, e] = fminbnd(@(x) (x - 2).^2, 0, 5)', '[x, f, e] = fminbnd(@(x) x.^4 - 3*x.^3 + 2, 0, 4)', '[x, f, e] = fminbnd(@(x) cos(x), 0, 6)', '[x, f, e] = fminbnd(@(x) abs(x - 1), -3, 4)',
  '[x, f, e] = fminbnd(@(x) x, 1, 2)', '[x, f, e] = fminbnd(@(x) -x, 1, 2)', "[x, f, e] = fminbnd(@(x) (x - 2).^2, 0, 5, optimset('TolX', 1e-8))", '[x, f, e] = fminbnd(@(x) exp(x) - 2*x, -1, 3)'], 'exact_fminbnd');
session(['[x, f, e] = fminsearch(@(x) (x - 2)^2, 0)', '[x, f, e] = fminsearch(@(x) (x(1) - 1)^2 + 4*(x(2) + 2)^2, [0; 0])', '[x, f, e] = fminsearch(@(x) sum((x - [1 2; 3 4]).^2, 1) * [1; 1], zeros(2))',
  '[x, f, e] = fminsearch(@(x) (x(1) - x(2))^2 + (x(2) - x(3))^2 + (x(3) - 1)^2, [3 -1 2])', '[x, f, e] = fminsearch(@(x) abs(x(1)) + abs(x(2) - 1), [1 1])'], 'exact_fminsearch');
const ODES = [['-y', '[0 1]', '1'], ['t', '[0 2]', '0'], ['[y(2); -y(1)]', '[0 6]', '[1 0]'], ['y .* (1 - y)', '[0 5]', '0.1'], ['-2 * t .* y', '[0 2]', '1'], ['-y', '[0 0.5 1 2]', '1'], ['-y', '[1 0]', '1'],
  ['1 ./ (1 + t.^2)', '[0 10]', '0'], ['-50 * (y - t)', '[0 1]', '0'], ['1i*y', '[0 1]', '1'], ['1i*t', '[0 2]', '0'], ['y.^2', '[0 0.5]', '1i']];
const OPTS = ['', ", odeset('RelTol', 1e-6)", ", odeset('RelTol', 1e-8, 'AbsTol', 1e-10)", ", odeset('MaxStep', 0.01)", ", odeset('InitialStep', 0.3)", ", odeset('Refine', 3)", ', []'];
for (const solver of ['ode45', 'ode23']) for (const [f, span, y0] of ODES) for (const opts of OPTS) session(['[t, y] = ' + solver + '(@(t, y) ' + f + ', ' + span + ', ' + y0 + opts + ')'], 'exact_ode');

// Every kind of value in each place, and every option.
const KINDS = ['3', '0', '-1', '2.5', 'NaN', 'Inf', '[]', 'zeros(1, 0)', '[1 2; 3 4]', '[3 1 2]', 'true', '2i', '[1+2i 3]', "'a'", "'abc'", '"ab"', '{}', '{1}', "struct('a', 1)", "struct('TolX', 1)", '@sin', '@(x) x'];
session(KINDS.flatMap((v) => ['integral(@(x) x, 0, ' + v + ')', 'integral(@(x) x, ' + v + ', 1)', 'integral(' + v + ', 0, 1)', "integral(@(x) x, 0, 1, 'RelTol', " + v + ')', 'integral(@(x) x, 0, 1, ' + v + ', 1)', 'integral(@(x) x, 0, 1, ' + v + ')',
  'q = integral(@(x) ' + (v.startsWith('@') ? '{' + v + '}' : v) + ', 0, 1)']));
session(KINDS.flatMap((v) => ['fminbnd(@(x) x^2, -1, ' + v + ')', 'fminbnd(@(x) x^2, ' + v + ', 5)', 'fminbnd(' + v + ', 0, 1)', 'fminbnd(@(x) x^2, -1, 2, ' + v + ')', "fminbnd(@(x) x^2, -1, 2, optimset('TolX', " + v + '))',
  "fminbnd(@(x) x^2, -1, 2, optimset('MaxIter', " + v + '))', "fminbnd(@(x) x^2, -1, 2, optimset('Display', " + v + '))', 'fminbnd(@(x) ' + (v.startsWith('@') ? '{' + v + '}' : v) + ', 0, 1)']));
session(KINDS.flatMap((v) => ['fminsearch(@(x) sum(x(:).^2), ' + v + ')', 'fminsearch(' + v + ', 1)', 'fminsearch(@(x) x^2, 1, ' + v + ')', "fminsearch(@(x) x^2, 1, optimset('TolFun', " + v + '))', "fminsearch(@(x) x^2, 1, optimset('MaxFunEvals', " + v + '))',
  'optimset(' + v + ')', 'optimset(' + v + ', 1)', "optimset('TolX', " + v + ')', "optimset('OutputFcn', " + v + ')', 'odeset(' + v + ')', 'odeset(' + v + ', 1)', "odeset('RelTol', " + v + ')', "odeset('Events', " + v + ')']));
for (const solver of ['ode45', 'ode23']) {
  session(KINDS.flatMap((v) => ['[t, y] = ' + solver + '(@(t, y) -y, [0 1], ' + v + ')', '[t, y] = ' + solver + '(@(t, y) -y, ' + v + ', 1)', '[t, y] = ' + solver + '(' + v + ', [0 1], 1)', '[t, y] = ' + solver + '(@(t, y) -y, [0 1], 1, ' + v + ')',
    '[t, y] = ' + solver + '(@(t, y) ' + (v.startsWith('@') ? '{' + v + '}' : v) + ', [0 1], 1)', ...['RelTol', 'AbsTol', 'MaxStep', 'InitialStep', 'Refine'].map((name) => '[t, y] = ' + solver + "(@(t, y) -y, [0 1], 1, odeset('" + name + "', " + v + '))')]));
  session(['y = ' + solver + '(@(t, y) -y, [0 1], 1)', solver + '(@(t, y) -y, [0 1], 1)', '[t, y, z] = ' + solver + '(@(t, y) -y, [0 1], 1)', '[t, y] = ' + solver + '(@(t, y) -y, [0 0], 1)', '[t, y] = ' + solver + '(@(t, y) -y, [0 2 1], 1)',
    '[t, y] = ' + solver + '(@(t, y) y.^2, [0 2], 1)', '[t, y] = ' + solver + '(@(t, y) nan*y, [0 1], 1)', '[t, y] = ' + solver + '(@(t, y) [y; y], [0 1], 1)', '[t, y] = ' + solver + '(@(t) t, [0 1], 1)', '[t, y] = ' + solver + '(@(t, y) y)',
    '[t, y] = ' + solver + "(@(t, y) -y, [0 1], [1 2], odeset('AbsTol', [1e-3 1e-9]))", '[t, y] = ' + solver + "(@(t, y) -y, [0 1], [1 2], odeset('AbsTol', [1 2 3]))", '[t, y] = ' + solver + "(@(t, y) -y, [0 1], 1, odeset('RelTol', 1e-15))",
    '[t, y] = ' + solver + "(@(t, y) -y, linspace(0, 1, 7), 1, odeset('Refine', 5))", '[t, y] = ' + solver + '(' + VDP + ', [0 10], [2 0])', '[t, y] = ' + solver + '(@(t, y) [1i*y(1); y(1) - y(2)], [0 2], [1; 0])']);
}
session(["odeset('reltol', 1)", "odeset('RELTOL', 1, 'RelTol', 2)", "odeset('Rel', 1)", "odeset('NoSuch', 1)", "odeset('RelTol')", 'odeset()', 'odeset(1, 2)', "odeset('Stats', 'on')", "odeset('Stats', [])", "odeset('RelTol', [])",
  "odeset(odeset('RelTol', 1), odeset('AbsTol', 2))", "odeset(odeset('RelTol', 1), odeset('RelTol', 2), 'AbsTol', 1)", "odeset(odeset('RelTol', 1), 'RelTol', [])", "odeset(optimset('TolX', 1))", 'odeset(struct())', "optimset('tolx', 1)", "optimset('T', 1)",
  "optimset('TolF', 1)", "optimset('Max', 1)", "optimset('MaxI', 1)", "optimset('', 1)", "optimset('Display', 'iter')", "fminbnd(@(x) x^2, -1, 1, optimset('Display', 'iter'))", 'optimset()', "optimset('fzero')", "optimset(\"TolX\", 1)", "optimset('TolX', 1, 'TolX', 2)",
  'odeset = 3', 's = odeset()', "s.RelTol = 1e-4", '[t, y] = ode23(@(t, y) -y, [0 1], 1, s)', "[t, y] = ode23(@(t, y) -y, [0 1], 1, struct('RelTol', 1e-5))", "[t, y] = ode23(@(t, y) -y, [0 1], 1, struct('Other', 1))",
  'integral(@(x) x, 0, 1, 2)', "integral(@(x) x, 0, 1, 'reltol', 1)", "integral(@(x) x, 0, 1, 'Waypoints', 0.5)", 'integral(@(x) 1./x, 0, 1)', 'integral(@(x) 1./x, -1, 1)', 'integral(@(x) x, 0)', '[a, b] = integral(@(x) x, 0, 1)',
  'integral(@(x) x * x, 0, 1)', "integral(@(x) x', 0, 1)", 'integral(@(x) 1i*x, 0, 1)', 'integral(@(x) x.^2, 0, Inf)', 'integral(@(x) sin(1./x)./x, 0, 1)', 'fminbnd(@(x) x^2, 1, 1)', 'fminbnd(@(x) x^2, 2, 1)',
  "[x, f, e, o] = fminbnd(@(x) x^2 - x, -1, 2, optimset('MaxIter', 3))", "[x, f, e, o] = fminsearch(@(x) x^2 - x, 5, optimset('MaxFunEvals', 9))", "[x, f, e, o] = fminsearch(@(x) x^2 - x, 5, optimset('MaxIter', 4))", 'fminsearch(@(x) 5, [1 2])', 'fminsearch(@(x) nan*x, 1)',
  'fminbnd(@(x) nan*x, 0, 1)', '[a, b, c, d, e] = fminbnd(@(x) x, 0, 1)', 'fminsearch(@(x) x > 2, 1)']);

// Random polynomials, minimums and linear systems: sums and products only, so every bit must agree.
const coefs = (n, size = 5) => '[' + Array.from({ length: n }, () => String(int(-size * 4, size * 4) / 4)).join(' ') + ']';
for (let n = 0; n < 250; n++) {
  const a = int(-20, 20) / 4;
  session(['p = ' + coefs(int(1, 7)), 'q = integral(@(x) polyval(p, x), ' + a + ', ' + (a + int(-12, 12) / 4) + ')'], 'poly');
  session(['p = [' + (1 + int(0, 8)) + ' ' + coefs(int(2, 4)).slice(1), '[x, f, e, o] = fminbnd(@(x) polyval(p, x), ' + a + ', ' + (a + int(1, 40) / 4) + pick([')', ", optimset('TolX', 1e-10))", ", optimset('MaxFunEvals', 6))"])]);
  const k = int(1, 4);
  session(['c = ' + coefs(k), 'w = [' + Array.from({ length: k }, () => int(1, 9)).join(' ') + ']', '[x, f, e, o] = fminsearch(@(x) sum(w .* (x - c).^2), ' + coefs(k) + pick([')', ", optimset('TolX', 1e-8, 'TolFun', 1e-8))", ", optimset('MaxIter', 30))"])], 'bowl');
  session(['A = [' + Array.from({ length: 2 }, () => coefs(2, 3).slice(1, -1)).join('; ') + ']', '[t, y] = ' + pick(['ode45', 'ode23']) + '(@(t, y) A * y + [t; 1], [0 ' + int(1, 12) / 4 + '], ' + coefs(2) + pick([')', ", odeset('RelTol', 1e-5))", ", odeset('AbsTol', [1e-3 1e-5], 'MaxStep', 0.1))"])]);
}

// quadgk, quad, quadl and quadv, and integral with complex values. exact_quad: test_solve.py has the exact value of each.
session(['quadgk(@(x) x.^2, 0, 3)', 'quadgk(@(x) 1./sqrt(x), 0, 1)', 'quadgk(@(x) exp(-x.^2), -Inf, Inf)', 'quadgk(@(x) log(x), 0, 1)', "quadgk(@(x) abs(x - 0.3), 0, 1, 'Waypoints', 0.3)",
  "quadgk(@(z) 1./z, 1, 1, 'Waypoints', [1i -1 -1i])", "integral(@(z) 1./(2*z - 1), 0, 0, 'Waypoints', [1+1i 1-1i])", 'integral(@(x) exp(1i*x), 0, 1)', "integral(@(x) [x 1i*x^2], 0, 3, 'ArrayValued', true)", 'integral(@(z) z.^2, 0, 1+1i)',
  'quad(@(x) 1./(x.^3 - 2*x - 5), 0, 2)', 'quadl(@(x) 1./(x.^3 - 2*x - 5), 0, 2)', 'quadv(@(x) [1 x x^2], 0, 3)', "quad('sin', 0, pi)", "quadl('exp(t)', 0, 1)", 'quadv(@(x) exp(1i*x), 0, pi)', 'quad(@(x) log(x), 0, 1, 1e-8)', 'quadl(@(x) x.^0.5, 0, 1)'], 'exact_quad');
const QUADS = ['quadgk', 'quad', 'quadl', 'quadv'];
for (const name of QUADS) {
  session(KINDS.flatMap((v) => [name + '(@(x) x, 0, ' + v + ')', '[q, e] = ' + name + '(@(x) x, ' + v + ', 1)', name + '(' + v + ', 0, 1)', '[q, e] = ' + name + '(@(x) ' + (v.startsWith('@') ? '{' + v + '}' : v) + ', 0, 1)',
    ...(name === 'quadgk' ? ["AbsTol", "RelTol", "Waypoints", "MaxIntervalCount"].map((o) => "quadgk(@(x) x.^2, 0, 1, '" + o + "', " + v + ')') : [name + '(@(x) x.^2, 0, 1, ' + v + ')', name + '(@(x) x.^2, 0, 1, [], ' + v + ')', name + '(@(x, k) x.^2 + k, 0, 1, [], [], ' + v + ')'])]));
  session([name + '(@(x) x)', name + '(@(x) x, 0)', '[a, b, c] = ' + name + '(@(x) x, 0, 1)', name + '(@(x) x, 2, 2)', '[q, e] = ' + name + '(@(x) single(x), 0, 1)', '[q, e] = ' + name + '(@(x) x, single(0), 1)', 'class(ans)', name + "(@(x) int8(x), 0, 1)", name + '(@(x) x > 0.5, 0, 1)',
    '[q, e] = ' + name + '(@(x) 1./x, 0, 1)', '[q, e] = ' + name + '(@(x) 1./x, -1, 1)', '[q, e] = ' + name + '(@(x) nan*x, 0, 1)', '[q, e] = ' + name + '(@(x) 1./(x - 0.3).^2, 0, 1)', '[q, e] = ' + name + '(@(x) sin(50*x), 0, 3)', name + '(@(x) (x.*x)*1i, 0, 1)', name + '(@(x) x, NaN, 1)', name + '(@(x) x, Inf, Inf)', name + ' = 3', name]);
}
session(["quad('x.^2', 0, 1)", "quad('t.^2 + 1', 0, 1)", "quad('cos', 0, 1)", "quad('x', 0, 1)", "quad('', 0, 1)", "quad('pi*r.^2', 0, 1)", "quadv('[y 2*y]', 0, 1)", "quadl(\"u.^3\", 0, 1)", "quad('x.^', 0, 1)", "quad('a*b', 0, 1)", "quad('nosuch', 0, 1)", "quad('2', 0, 1)",
  'quad(@(x, a, b) a*x.^2 + b, 0, 1, [], [], 3, 4)', 'quadl(@(x, a) a*x, 0, 1, 1e-3, 0, 5)', 'quadv(@(x) ones(1, 1 + (x > 0.5)), 0, 1)', 'quadv(@(x) zeros(0, 2), 0, 1)', 'quadv(@(x) [x 1/x], 0, 1)', "quad(@(x) x', 0, 1)", "quad(@(x) x.^2', 0, 1)", 'quad(@(x) 3, 0, 1)', 'quadgk(@(x) 3, 0, 1)', 'quad(@(x) x.^2, 0, 1, 1e-9, 1)',
  "quadgk(@(x) x, 0, 1, 'MaxI', 5)", "[q, e] = quadgk(@(x) sin(1./x), 0, 1, 'MaxIntervalCount', 20)", "quadgk(@(x) x, 0, 1, 'M')", "quadgk(@(x) x, 0, 1, 'ArrayValued', true)", "quadgk(@(x) x, 0, 1, 'abstol', 1e-3, 'RELTOL', 0)", "integral(@(x) x, 0, 1, 'Rel', 1)", "integral(@(x) x, 0, 1, 'A', 1)", "integral(@(x) x, 0, 1, '', 1)", "integral(@(x) x, 0, 1, 'absolutetolerance', 1)",
  "integral(@(z) z, 0, 1, 'Waypoints', [1i Inf])", "integral(@(z) z, 0, Inf, 'Waypoints', 1i)", 'integral(@(z) z, 1i, 1i)', "quadgk(@(z) z.^2, 0, 0, 'Waypoints', [1 1i])", "[q, e] = quadgk(@(z) exp(z), 0, 1+2i)", "integral(@(z) [z; 1], 0, 1i, 'ArrayValued', true)", "integral(@(x) x, 0, 1, 'Waypoints', 5)", "integral(@(x) single(x.^2), 0, 1)", "integral(@(x) {x}, 0, 1)", "integral(@(x) 'a' + 0*x, 0, 1)", 'integral(@(x) x.^2, single(0), 1)',
  'integral(@(x) x.*0 + Inf, 0, 1)', "[q, e] = quadgk(@(x) x.*0 + Inf, 0, 1)", 'integral(@(x) x.^-0.9, 0, 1)', 'integral(@(x) (1 - x).^-0.9, 0, 1)', 'quadgk(@(x) x.^-0.9, 0, 1)', 'quadgk(@(x) (1 - x).^-0.9, 0, 1)', 'integral(@(x) (x - 2).^-0.9, 2, 5)', 'integral(@(x) 1./x.^2, 0, 1)', 'integral(@(x) 1./sqrt(5 - x), 2, 5)']);
for (let n = 0; n < 300; n++) {
  const a = int(-20, 20) / 4;
  const name = QUADS[n % 4];
  const last = name === 'quadgk' ? pick([')', ", 'RelTol', 1e-10)", ", 'AbsTol', 1e-3, 'Waypoints', " + (a + 0.3) + ')', ", 'MaxIntervalCount', 15)"]) : pick([')', ', 1e-9)', ', 1e-2)']);
  const body = name === 'quadv' ? pick(['p * [x*x*x; x*x; x; 1]', 'p .* x', 'p * abs(x - 1)']) : pick(['polyval(p, x)', 'p(1)*abs(x - p(2)) + p(3)', 'p(1)./(1 + x.*x) + p(4)*x', '(p(1) + 1i*p(2)) * x.*x + p(3)']);
  session(['p = ' + coefs(4), '[q, e] = ' + name + '(@(x) ' + body + ', ' + a + ', ' + (a + int(-12, 12) / 4) + last], 'quad');
}

// The options of integral, fzero with its flag and record, and the struct of ode45 and ode23 with deval.
session(["integral(@(x) sin((1:5)*x), 0, 1, 'ArrayValued', true)", "integral(@(x) [x x^2; 1 exp(x)], 0, 2, 'ArrayValued', true)", "integral(@(x) [1; x]./sqrt(x), 0, 1, 'ArrayValued', 1)", "integral(@(x) exp(-[1 2]*x), 0, Inf, 'ArrayValued', true)",
  "integral(@(x) [x 1], 3, 1, 'ArrayValued', true)", "integral(@(x) abs(x - 0.3), 0, 1, 'Waypoints', 0.3)", "integral(@(x) (x > 0.2) + (x > 0.7), 0, 1, 'Waypoints', [0.7 0.2])", "integral(@(x) 1./sqrt(abs(x - 0.5)), 0, 1, 'Waypoints', 0.5)",
  "integral(@(x) exp(-abs(x)), -Inf, Inf, 'Waypoints', [0 1])", "integral(@(x) abs(x - 1), 3, 0, 'Waypoints', 1)"], 'exact_options');
session(KINDS.flatMap((v) => ["integral(@(x) x, 0, 1, 'ArrayValued', " + v + ')', "integral(@(x) x, 0, 1, 'Waypoints', " + v + ')', "integral(@(x) " + (v.startsWith('@') ? '{' + v + '}' : v) + ", 0, 1, 'ArrayValued', true)",
  '[x, f, e, o] = fzero(@(x) x^2 - 2, ' + v + ')', 'fzero(' + v + ', 1)', 'fzero(@(x) x - 1, 0, ' + v + ')', "fzero(@(x) x - 1, 0, optimset('TolX', " + v + '))', 'fzero(@(x) ' + (v.startsWith('@') ? '{' + v + '}' : v) + ', 1)',
  'deval(' + v + ', 1)', 'deval(ode45(@(t, y) -y, [0 1], 1), ' + v + ')', 'deval(ode23(@(t, y) [y(2); -y(1)], [0 1], [1 0]), 0.5, ' + v + ')']));
session(["integral(@(x) x, 0, 1, 'ArrayValued', false)", "integral(@(x) x.^2, 0, 1, 'ArrayValued', true, 'RelTol', 1e-10, 'Waypoints', 0.5)", "integral(@(x) ones(1, 1 + (x > 0.5)), 0, 1, 'ArrayValued', true)", "integral(@(x) x, 2, 2, 'ArrayValued', true)",
  "integral(@(x) [x x], 2, 2, 'ArrayValued', true)", "integral(@(x) x, 0, 1, 'Waypoints', 2)", "integral(@(x) x, 0, 1, 'Waypoints', [0 1])", "integral(@(x) x, 0, 1, 'Waypoints', linspace(0, 1, 700))", "integral(@(x) x, 0, 1, 'Waypoints', linspace(0, 1, 100))",
  "integral(@(x) x, 0, 1, 'Waypoints', [0.5 0.5])", "integral(@(x) [x 1/x], 0, 1, 'ArrayValued', true)", "integral(@(x) [x nan], 0, 1, 'ArrayValued', true)", "integral(@(x) x, 0, 1, 'arrayvalued', true)",
  '[x, f, e, o] = fzero(@(x) x^3 - 2, 1)', '[x, f, e, o] = fzero(@(x) x^2 - 2, [0 2])', "[x, f, e, o] = fzero(@(x) x^2 - 2, [0 2], optimset('TolX', 1e-3))", "[x, f, e, o] = fzero(@(x) x^2 - 2, 1, optimset('Display', 'off'))", "fzero(@(x) x, 1, optimset('Display', 'iter'))",
  '[x, f, e, o] = fzero(@(x) x^2 + 1, 1)', '[x, f, e, o] = fzero(@(x) 1/(x - 1), [0 3])', '[x, f, e, o] = fzero(@(x) x, 0)', '[x, f, e, o] = fzero(@(x) x - 1, [1 3])', '[x, f, e, o] = fzero(@(x) x - 1, [0 1])', '[x, f, e, o] = fzero(@(x) sqrt(x) + 1, 1)',
  '[x, f, e, o] = fzero(@(x) 1/x, 1)', '[a, b, c, d, e] = fzero(@(x) x, 1)', 'fzero(@(x) x)', 'fzero(@(x) x, 1, [], 2)', 'fzero(@(x) x - 2, 1, [])', 'fzero = 3',
  'sol = ode45(@(t, y) -y, [0 1], 1)', 'sol.x', 'sol.stats.nsteps', 'sol.idata.f3d', 'deval(sol, 0.3)', 'deval(0.3, sol)', '[y, yp] = deval(sol, [0 0.25 1; 0.5 0.75 0.1])', 'deval(sol, sol.x) - sol.y', 'deval(sol, 1.1)', 'deval(sol, -1)', 'deval(sol, [])', 'deval(sol, 0.5, 2)', 'deval(sol, true)',
  'sol.y = 1', 'deval(sol, 0.5)', 'sol = ode23(@(t, y) [y(2); -y(1)], [3 0], [1 1i])', 'deval(sol, linspace(3, 0, 5), 2)', '[y, d] = deval(sol, 1:3, [2 1 2])', "sol = ode45(@(t, y) -y, [0 0.5 1 2], [1 2], odeset('RelTol', 1e-6));", 'sol.x', 'sol.extdata.options', 'deval(sol, [0 2])',
  '[y, d, z] = deval(sol, 1)', 'deval(sol)', 'deval(1, 2)', "deval(struct('solver', 'ode99'), 1)", "deval(struct('solver', 'ode45'), 1)", 'deval([sol sol], 1)', 'deval(sol, sol)', 'sol.x(2) = 0', 'deval(sol, 1)', 'deval = 2', 'numel(fieldnames(ode45(@(t, y) -y, [0 1], 1)))', 'ode23(@(t, y) -y, [0 1], 1);']);
for (const solver of ['ode45', 'ode23']) for (const [f, span, y0] of ODES) for (const opts of ['', ", odeset('RelTol', 1e-8, 'AbsTol', 1e-10)"]) {
  const [a, b] = [span.slice(1, -1).split(' ')[0], span.slice(1, -1).split(' ').pop()];
  session(['sol = ' + solver + '(@(t, y) ' + f + ', ' + span + ', ' + y0 + opts + ');', 'x = linspace(' + a + ', ' + b + ', 23);', '[y, yp] = deval(sol, x)'], 'exact_deval');
}
for (let n = 0; n < 200; n++) {
  const a = int(-20, 20) / 4;
  const b = a + int(1, 16) / 4;
  session(['P = [' + Array.from({ length: 3 }, () => coefs(4, 3).slice(1, -1)).join('; ') + ']', 'q = integral(@(x) P * [x*x*x; x*x; x; 1], ' + a + ', ' + b + ", 'ArrayValued', true" + pick([')', ", 'Waypoints', " + (a + b) / 2 + ')', ", 'RelTol', 1e-12)"])], 'array');
  session(['p = ' + coefs(int(2, 5)), '[x, f, e, o] = fzero(@(x) polyval(p, x), ' + pick([String(a), '[' + a + ' ' + b + ']']) + pick([')', ", optimset('TolX', 1e-6))"])], 'zeros');
  session(['A = [' + Array.from({ length: 2 }, () => coefs(2, 3).slice(1, -1)).join('; ') + ']', 'sol = ' + pick(['ode45', 'ode23']) + '(@(t, y) A * y + [t; 1], [0 ' + int(1, 12) / 4 + '], ' + coefs(2) + ')', '[y, d] = deval(sol, sol.x(end) * [0 0.1 0.37 0.5 0.99 1])'], 'dense');
}

// D18 of the first review (alisti/full-revision-1.md, chapter 9.3): the conventions that follow MATLAB. Each list is a
// group of lines typed in MATLAB R2026b; test_matlab.py holds the values it gave for some of them.
for (const lines of [["[x, fv, fl, out] = fminbnd(@(x) x.^2, 2, 1)","[num2str(out.iterations) ' ' num2str(out.funcCount) ' <' out.algorithm '> <' out.message '>']"],
  ["[x, fv, a] = fminbnd(@(x) x.^2, 2, 1)"],
  ["[x, fv, a] = fminbnd(@(x) x.^2, 1, 1)"],
  ["[x, fv, a] = fminbnd(@(x) x.^2, NaN, 1)"],
  ["[x, fv, a] = fminbnd(@(x) x.^2, -Inf, 1)"]]) session(lines);
