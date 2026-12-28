/*
  Alisti Optimization Battery

  Copyright (c) 2026, Augusto Damasceno.
  All rights reserved.

  SPDX-License-Identifier: BSD-2-Clause
*/
/* Battery for alisti/src/optim.js: integral2, ode15s, fsolve, lsqcurvefit, lsqnonneg, linprog and quadprog, line by line.
 * Output: optim.json. Checked by test_optim.py. */
const { evaluate } = Alisti.engine;
const session = (lines, fn = 'session') => {
  const ws = Alisti.workspace.create();
  record(fn, lines, lines.map((text) => attempt(() => encodeStatement(text, evaluate(text, ws)))));
};

// The results MATLAB's documentation prints.
session(['q1 = integral2(@(x, y) 1./(sqrt(x + y).*(1 + x + y).^2), 0, 1, 0, @(x) 1 - x)', "q2 = integral2(@(t, r) r./(sqrt(r.*cos(t) + r.*sin(t)).*(1 + r.*cos(t) + r.*sin(t)).^2), 0, pi/2, 0, @(t) 1./(sin(t) + cos(t)))",
  'A = [1 1; 1 1/4; 1 -1; -1/4 -1; -1 -1; -1 1];', 'b = [2 1 2 1 -1 2];', 'f = [-1 -1/3];', 'x1 = linprog(f, A, b)', 'x2 = linprog(f, A, b, [1 1/4], 1/2)', 'x3 = linprog(f, A, b, [1 1/4], 1/2, [-1 -0.5], [1.5 1.25])',
  'H = [1 -1; -1 2];', '[x4, f4, e4] = quadprog(H, [-2; -6], [1 1; -1 2; 2 1], [2; 2; 3])', 'x5 = quadprog(H, [-2; -6], [], [], [1 1], 0)', 'x6 = quadprog([1 -1 1; -1 2 -2; 1 -2 4], [2; -3; 1], [], [], [1 1 1], 1/2, zeros(3, 1), ones(3, 1))',
  '[x7, f7, e7, o7, J7] = fsolve(@(x) [2*x(1) - x(2) - exp(-x(1)); -x(1) + 2*x(2) - exp(-x(2))], [-5; -5])', 'x8 = fsolve(@(x) [exp(-exp(-(x(1) + x(2)))) - x(2)*(1 + x(1)^2), x(1)*cos(x(2)) + x(2)*sin(x(1)) - 0.5], [0, 0])',
  'x9 = fsolve(@(x) x*x*x - [1 2; 3 4], ones(2))', 'xdata = [0.9 1.5 13.8 19.8 24.1 28.2 35.2 60.3 74.6 81.3];', 'ydata = [455.2 428.6 124.1 67.3 43.2 28.1 13.1 -0.4 -1.3 -1.5];',
  '[x10, n10, r10, e10, o10] = lsqcurvefit(@(x, xdata) x(1)*exp(x(2)*xdata), [100, -1], xdata, ydata)'], 'docs');

session(['integral2(@(x, y) x.*y, 0, 1, 0, 2)', 'integral2(@(x, y) exp(-x.^2 - y.^2), -Inf, Inf, -Inf, Inf)', 'integral2(@(x, y) ones(size(x)), -1, 1, @(x) -sqrt(1 - x.^2), @(x) sqrt(1 - x.^2))', 'integral2(@(x, y) log(x + y), 0, 1, 0, 1)',
  "integral2(@(x, y) 1./(1 - x.*y), 0, 1, 0, 1, 'AbsTol', 1e-6)", 'integral2(@(x, y) y.*sin(x) + x.*cos(y), pi, 2*pi, 0, pi)', 'integral2(@(x, y) x.^2 + y, 1, 0, 0, 2)', 'integral2(@(x, y) x + y, 0, 1, @(x) x, 0)', 'integral2(@(x, y) exp(-x - y), 0, Inf, @(x) x, Inf)',
  "integral2(@(x, y) cos(x.*y), 0, 2, 0, 3, 'RelTol', 1e-10, 'AbsTol', 1e-12)", "integral2(@(x, y) x.*y, 0, 1, 0, 2, 'Method', 'iterated')", 'integral2(@(x, y) x.*y, 1, 1, 0, 2)', 'integral2(@(x, y) x.*y, 0, 1, 2, 2)'], 'exact_integral2');

// Problems with a known solution: the slope, the times and the start.
const ODES = [['-y', '[0 1]', '1'], ['[y(2); -y(1)]', '[0 6]', '[1 0]'], ['y.*(1 - y)', '[0 5]', '0.1'], ['-2*t.*y', '[0 2]', '1'], ['-y', '[0 0.5 1 2]', '1'], ['-y', '[1 0]', '1'], ['1./(1 + t.^2)', '[0 10]', '0'],
  ['-50*(y - t)', '[0 1]', '0'], ['-1000*y', '[0 2]', '1'], ['-1e6*(y - cos(t)) - sin(t)', '[0 5]', '1'], ['[-500.5*y(1) + 499.5*y(2); 499.5*y(1) - 500.5*y(2)]', '[0 4]', '[2; 0]']];
const OPTS = ['', ", odeset('RelTol', 1e-6, 'AbsTol', 1e-9)", ", odeset('MaxStep', 0.01)", ", odeset('InitialStep', 0.3)", ", odeset('Refine', 3)", ', []'];
for (const [f, span, y0] of ODES) for (const opts of OPTS) session(['[t, y] = ode15s(@(t, y) ' + f + ', ' + span + ', ' + y0 + opts + ')'], 'exact_ode');
// Robertson's reaction, where one speed is a billion times another, and the van der Pol oscillator.
session(["[t, y] = ode15s(@(t, y) [-0.04*y(1) + 1e4*y(2)*y(3); 0.04*y(1) - 1e4*y(2)*y(3) - 3e7*y(2)*y(2); 3e7*y(2)*y(2)], [0 0.4 40 4e3 4e5], [1 0 0], odeset('RelTol', 1e-6, 'AbsTol', 1e-10))",
  "[t, y] = ode15s(@(t, y) [y(2); 1000*(1 - y(1)*y(1))*y(2) - y(1)], [0 500 700 1500 3000], [2; 0], odeset('RelTol', 1e-7, 'AbsTol', 1e-9))", '[t, y] = ode15s(@(t, y) [y(2); 1000*(1 - y(1)*y(1))*y(2) - y(1)], [0 3000], [2; 0]);', 'n = numel(t)'], 'stiff');

// Every kind of value in each place, and every option.
const KINDS = ['3', '0', '-1', '2.5', 'NaN', 'Inf', '-Inf', '[]', 'zeros(1, 0)', '[1 2; 3 4]', '[3 1 2]', '[1 2]', '[1; 2]', 'true', '2i', '[1+2i 3]', "'a'", "'abc'", '"ab"', '{}', '{1}', "struct('a', 1)", "struct('TolX', 1)", '@sin', '@(x) x', 'eye(2)'];
const body = (v) => (v.startsWith('@') ? '{' + v + '}' : v);
const places = (name, good) => KINDS.flatMap((v) => good.map((_, k) => '[a, b] = ' + name + '(' + good.map((g, j) => (j === k ? v : g)).join(', ') + ')'));
session(KINDS.flatMap((v) => ['@(x, y) x', '0', '1', '0', '1', "'RelTol'", '1e-3'].map((_, k, good) => 'integral2(' + good.map((g, j) => (j === k ? v : g)).join(', ') + ')')));
session(KINDS.flatMap((v) => ['integral2(@(x, y) ' + body(v) + ', 0, 1, 0, 1)', 'integral2(@(x, y) x, 0, 1, @(x) ' + body(v) + ', 1)', "integral2(@(x, y) x, 0, 1, 0, 1, 'Method', " + v + ')', "integral2(@(x, y) x, 0, 1, 0, 1, 'AbsTol', " + v + ')', 'integral2(@(x, y) x, 0, 1, 0, 1, ' + v + ')']));
session(places('ode15s', ['@(t, y) -y', '[0 1]', '1', '[]']));
session(KINDS.flatMap((v) => ['[t, y] = ode15s(@(t, y) ' + body(v) + ', [0 1], 1)', ...['RelTol', 'AbsTol', 'MaxStep', 'InitialStep', 'Refine'].map((name) => "[t, y] = ode15s(@(t, y) -y, [0 1], 1, odeset('" + name + "', " + v + '))')]));
session(places('fsolve', ['@(x) x*x - 2', '1', '[]']));
session(KINDS.flatMap((v) => ['[x, f, e] = fsolve(@(x) ' + body(v) + ', 1)', ...['TolX', 'TolFun', 'MaxIter', 'MaxFunEvals', 'Display'].map((name) => "[x, f, e, o] = fsolve(@(x) x*x - 2, 1, optimset('" + name + "', " + v + '))')]));
session(places('lsqcurvefit', ['@(p, x) p(1) + p(2)*x', '[0 0]', '[1 2 3]', '[2 4 7]', '[-9 -9]', '[9 9]', '[]']));
session(KINDS.map((v) => '[p, n] = lsqcurvefit(@(p, x) ' + body(v) + ', 1, 1, 2)'));
session(places('linprog', ['[-1 -2]', '[1 1; 1 0]', '[4 2]', '[1 -1]', '0', '[0 0]', '[3 3]', '[]']));
session(places('linprog', ['-1', '1', '2']));
session(places('quadprog', ['[2 0; 0 2]', '[-1 -2]', '[1 1; 1 0]', '[4 2]', '[1 -1]', '0', '[0 0]', '[3 3]', '[1 1]', '[]']));
session(KINDS.flatMap((v) => ["[x, v, e] = linprog([-1 -2], [1 1], 3, [], [], [0 0], [], optimset('MaxIter', " + v + '))', "[x, v, e] = quadprog(eye(2), [-1 -2], [1 1], 1, [], [], [], [], [], optimset('MaxIter', " + v + '))']));
session(['y = ode15s(@(t, y) -y, [0 1], 1)', '[t, y, z] = ode15s(@(t, y) -y, [0 1], 1)', '[t, y] = ode15s(@(t, y) -y, [0 0], 1)', '[t, y] = ode15s(@(t, y) -y, [0 2 1], 1)', '[t, y] = ode15s(@(t, y) y*y, [0 2], 1)', '[t, y] = ode15s(@(t, y) nan*y, [0 1], 1)',
  '[t, y] = ode15s(@(t, y) [y; y], [0 1], 1)', '[t, y] = ode15s(@(t) t, [0 1], 1)', "[t, y] = ode15s(@(t, y) -y, [0 1], [1 2], odeset('AbsTol', [1e-3 1e-9]))", "[t, y] = ode15s(@(t, y) -y, [0 1], [1 2], odeset('AbsTol', [1 2 3]))",
  "[t, y] = ode15s(@(t, y) -y, linspace(0, 1, 7), 1, odeset('Refine', 5))", '[t, y] = ode15s(@(t, y) 0*y, [0 1], [1; 2])', '[t, y] = ode15s(@(t, y) t, [3 -1], 0)', "[t, y] = ode15s(@(t, y) -y, [0 1], 1, odeset('Jacobian', 1))",
  'integral2(@(x, y) x*y, 0, 1, 0, 1)', 'integral2(@(x, y) 1, 0, 1, 0, 1)', 'integral2(@(x, y) 1./x, 0, 1, 0, 1)', 'integral2(@(x, y) x, 0, 1, @(x) 1, 2)', 'integral2(@(x) x, 0, 1, 0, 1)', 'integral2(@(x, y) x, 0, 1, 0)', '[a, b] = integral2(@(x, y) x, 0, 1, 0, 1)',
  '[x, f, e, o, J] = fsolve(@(x) x*x + 1, 1)', '[x, f, e] = fsolve(@(x) 1/x, 0)', '[x, f, e, o] = fsolve(@(x) x*x - 2, 100, optimset(\'MaxIter\', 2))', '[x, f, e, o] = fsolve(@(x) x*x - 2, 100, optimset(\'MaxFunEvals\', 3))', '[x, f, e] = fsolve(@(x) 5, 1)', '[x, f, e] = fsolve(@(x) 0*x, [1 2])',
  '[x, f, e] = fsolve(@(x) [x(1) + x(2) - 3; x(1) - x(2) - 1; x(1) - 2], [0 0])', '[x, f, e] = fsolve(@(x) x(1)*x(2) - 6, [1 1])', '[x, f, e] = fsolve(@(x) ones(1, 1 + (x > 1.5)), 1)', '[a, b, c, d, e, f] = fsolve(@(x) x, 1)', '[x, f, e] = fsolve(@(x) (x - 1)*(x - 1)*(x - 1), 3)',
  '[p, n, r, e, o] = lsqcurvefit(@(p, x) p*x, 1, [1 2 3], [2 4 6])', '[p, n, r, e, o] = lsqcurvefit(@(p, x) p*x, 1, [1 2 3], [2 4 6], 3, 5)', '[p, n] = lsqcurvefit(@(p, x) p*x, 1, [1 2 3], [2 4 6], 5, 3)', "[p, n] = lsqcurvefit(@(p, x) p*x', 1, [1 2 3], [2 4 6])",
  '[p, n] = lsqcurvefit(@(p, x) p*x, 1, [1 2 3], [2 4 6], 1, 1)', '[p, n] = lsqcurvefit(@(p, x) p(1) + p(2)*x(:, 1) + p(3)*x(:, 2), [0 0 0], [1 2; 2 1; 3 5; 4 4], [1; 2; 3; 5])', '[a, b, c, d, e, f] = lsqcurvefit(@(p, x) p*x, 1, 1, 1)',
  '[x, v, e, o] = linprog([-0.75 150 -0.02 6], [0.25 -60 -0.04 9; 0.5 -90 -0.02 3; 0 0 1 0], [0 0 1], [], [], zeros(1, 4), [])', '[x, v, e, o] = linprog([-10 57 9 24], [0.5 -5.5 -2.5 9; 0.5 -1.5 -0.5 1; 1 0 0 0], [0 0 1], [], [], zeros(4, 1))', '[x, v, e] = linprog([1 1], [], [], [1 1; 2 2], [1; 2], [0 0], [])',
  '[x, v, e] = linprog([1 1], [], [], [1 1; 2 2], [1; 3], [0 0], [])', '[x, v, e] = linprog([0 0], [1 1], 1)', '[x, v, e] = linprog([1 -1], [], [], [], [], [0 0], [1 1])', '[x, v, e] = linprog([1 1], [], [], [], [], [2 0], [1 1])', 'linprog(ones(1, 3), ones(201, 3), ones(1, 201))', '[a, b, c, d, e] = linprog(1, 1, 1)',
  '[x, v, e] = quadprog([1 0; 0 -1], [0; 0])', '[x, v, e] = quadprog(eye(2), [-1 -2])', '[x, v, e] = quadprog([1 0; 0 0], [0 -1])', '[x, v, e] = quadprog([1 0; 0 0], [0 -1], [0 1], 5)', '[x, v, e] = quadprog(eye(2), [0 0], [1 1; -1 -1], [1; -3])', '[x, v, e] = quadprog([2 1; 0 2], [-1 -1])', '[x, v, e] = quadprog(eye(2), [])',
  '[x, v, e] = quadprog(zeros(2), [1 1], [], [], [], [], [0 0])', '[x, v, e] = quadprog(zeros(2), [0 0])', '[x, v, e] = quadprog(eye(2), [1 1], [1 1; 1 1; 2 2], [-3 -3 -6])', 'quadprog(eye(201), zeros(1, 201))', '[a, b, c, d, e] = quadprog(1, 1)',
  '[x, f, e, o] = fsolve(@(x) x*x - 2, 1, optimset(\'TolFun\', 1e-300))', '[x, f, e, o] = fsolve(@(x) [x(1)*x(2) - 1; x(1) - 3*x(2)], [1; 1], optimset(\'TolFun\', 1e-14))', '[x, f, e] = fsolve(@(x) x*x + 1e-8, 1, optimset(\'TolFun\', 1e-12))', 'linprog = 3', 'fsolve = 2; quadprog = 1; integral2 = 5; ode15s = 6; lsqcurvefit = 7', 'linprog + fsolve']);

// Random problems with sums and products only, so every bit must agree.
const mat = (r, c, size = 5) => '[' + Array.from({ length: r }, () => Array.from({ length: c }, () => String(int(-size, size))).join(' ')).join('; ') + ']';
for (let n = 0; n < 500; n++) {
  const k = int(1, 5);
  const m = int(1, 7);
  const lo = pick(['[]', 'zeros(1, ' + k + ')', mat(1, k, 3) + ' - 3', '-' + int(1, 9) + '*ones(' + k + ', 1)']);
  const hi = pick(['[]', int(1, 9) + '*ones(1, ' + k + ')', mat(1, k, 3) + ' + 3']);
  const eq = k > 1 && int(0, 2) === 0 ? mat(int(1, k - 1), k, 3) : '[]';
  const beq = eq === '[]' ? '[]' : 'Aeq*' + mat(k, 1, 2);
  session(['f = ' + mat(1, k), 'A = ' + mat(m, k), 'b = ' + mat(1, m, 9) + ' + ' + int(0, 12), 'Aeq = ' + eq, 'beq = ' + beq, 'lb = ' + lo, 'ub = ' + hi, '[x, v, e, o] = linprog(f, A, b, Aeq, beq, lb, ub)'], 'lp');
  const root = mat(int(1, k), k, 3);
  session(['f = ' + mat(1, k), 'A = ' + mat(m, k), 'b = ' + mat(1, m, 9) + ' + ' + int(0, 12), 'Aeq = ' + eq, 'beq = ' + beq, 'lb = ' + lo, 'ub = ' + hi, 'R = ' + root, 'H = R\'*R', '[x, v, e, o] = quadprog(H, f, A, b, Aeq, beq, lb, ub)'], 'qp');
}
for (let n = 0; n < 250; n++) {
  const k = int(1, 3);
  session(['A = ' + mat(k, k, 4) + ' + 6*eye(' + k + ')', 'c = ' + mat(k, 1, 4) + '/2', 'g = @(x) A*x + x.*x.*x', '[x, f, e, o, J] = fsolve(@(x) g(x) - g(c), ' + mat(k, 1, 4) + ')'], 'system');
  const x = '[' + Array.from({ length: int(4, 9) }, (_, i) => i + int(0, 3) / 4).join(' ') + ']';
  const count = x.split(' ').length;
  session(['x = ' + x, 'y = ' + mat(1, count, 9), '[p, n, r, e, o] = lsqcurvefit(@(p, x) p(1) + p(2)*x + p(3)*x.*x, ' + mat(1, 3, 3) + ', x, y)'], 'line');
  session(['x = ' + x, 'y = ' + mat(1, count, 9), '[p, n, r, e, o] = lsqcurvefit(@(p, x) p(1) + p(2)*x, ' + mat(1, 2, 2) + ', x, y, ' + mat(1, 2, 2) + ' - 2, ' + mat(1, 2, 2) + ' + 2)'], 'bounded');
  session(['x = ' + x, 'y = ' + int(2, 9) + './(1 + x/' + int(1, 5) + ') + ' + mat(1, count, 3) + '/50', '[p, n, r, e, o] = lsqcurvefit(@(p, x) p(1)./(1 + p(2)*x), [1 1], x, y, [0 0])'], 'curve');
}
for (let n = 0; n < 150; n++) {
  session(['A = ' + mat(2, 2, 4) + ' - ' + pick([5, 20, 400]) + '*eye(2)', "[t, y] = ode15s(@(t, y) A*y + [t; 1], [0 " + int(1, 12) / 4 + '], ' + mat(1, 2) + pick([')', ", odeset('RelTol', 1e-5))", ", odeset('AbsTol', [1e-8 1e-4], 'Refine', 2))"]), '[size(t, 1) y(end, :)]'], 'linear');
  session(['c = ' + mat(1, 4, 4), 'q = integral2(@(x, y) c(1) + c(2)*x + c(3)*x.*y + c(4)*y.*y, ' + int(-3, 0) + ', ' + int(1, 3) + ', ' + pick([int(-3, 0), '@(x) -x']) + ', ' + pick([int(1, 3), '@(x) 2*x + 1']) + ')'], 'plane');
}

// quadprog with a small curvature that is real: the lowest point is far away, and it said that there was none.
session(['[x, v, e] = quadprog([1 0; 0 1e-14], [0; -1])', '[x, v, e] = quadprog([1 0; 0 1e-12], [0; -1])', '[x, v, e] = quadprog([1 0; 0 1e-10], [0; -1])',
  '[x, v, e] = quadprog([2 0 0; 0 1e-13 0; 0 0 3], [1; -2; 1])', '[x, v, e] = quadprog([1 0; 0 1e-14], [0; -1], [0 1], 5)', '[x, v, e] = quadprog([1 0; 0 0], [0; -1])',
  '[x, v, e] = quadprog([1 0; 0 1e-17], [0; -1])', '[x, v, e] = quadprog([1e14 0; 0 1], [0; -1])', 'R = [1 2; 2 4.0000001]', '[x, v, e] = quadprog(R*R, [1; -1])',
  '[x, v, e] = quadprog([1 1; 1 1], [1; -1])', '[x, v, e] = quadprog([1 1; 1 1], [1; 1])', '[x, v, e] = quadprog([1 1; 1 1+1e-13], [1; -1])'], 'small');

// lsqnonneg: sizes, each kind of value in each place, the options, and random problems, some with dependent columns.
session(places('lsqnonneg', ['[1 2; 3 4; 5 6]', '[7; 8; 9]', '[]']));
session(KINDS.flatMap((v) => ["x = lsqnonneg([1 2; 3 4], [5; 6], struct('TolX', " + v + '))', "x = lsqnonneg([1 2; 3 4], [5; 6], optimset('TolX', " + v + '))']));
session(['[x, n, r, e, o, l] = lsqnonneg([], [])', '[x, n, r, e, o, l] = lsqnonneg(zeros(0, 2), zeros(0, 1))', '[x, n, r, e, o, l] = lsqnonneg(zeros(0, 2), [])', '[x, n, r, e, o, l] = lsqnonneg(zeros(2, 0), [1; 2])',
  'x = lsqnonneg([1 2; 3 4], [5 6])', 'x = lsqnonneg([1 2; 3 4], [5 6; 7 8])', 'x = lsqnonneg([1 2; 3 4], 5)', 'x = lsqnonneg([1 2; 3 4], zeros(2, 0))', 'x = lsqnonneg([1 2; 3 4])', 'x = lsqnonneg(1, 1, [], 1)',
  '[x, n, r, e, o, l, p] = lsqnonneg(1, 1)', '[x, n, r, e, o, l] = lsqnonneg(5, 10)', '[x, n, r, e, o, l] = lsqnonneg(5, -10)', '[x, n, r, e, o, l] = lsqnonneg(0, 1)', '[x, n, r, e, o, l] = lsqnonneg([1 1; 1 1], [1; 2])',
  '[x, n, r, e, o, l] = lsqnonneg([1 2; 3 4], [NaN; 1])', '[x, n, r, e, o, l] = lsqnonneg([NaN 2; 3 4], [1; 1])', '[x, n, r, e, o, l] = lsqnonneg([1 2; 3 4], [Inf; 1])', '[x, n, r, e, o, l] = lsqnonneg([Inf 2; 3 4], [1; 1])',
  "x = lsqnonneg([1 2; 3 4], [5; 6], struct('a', 1))", "x = lsqnonneg([1 2; 3 4], [5; 6], struct('TolX', {1, 2}))", "x = lsqnonneg([1 2; 3 4], [5; 6], optimset('TolX', 100))", "x = lsqnonneg([1 1; 1 1], [1; 2], optimset('TolX', 1e-300))",
  '[x, n, r, e, o, l] = lsqnonneg([1e200 1; 1 1], [1; 2])', '[x, n, r, e, o, l] = lsqnonneg([1e-20 1; 1 1], [1; 2])', '[x, n, r, e, o, l] = lsqnonneg(magic(4), [34; 34; 34; 34])', '[x, n, r, e, o, l] = lsqnonneg(magic(4), [1; 2; 3; 4])']);
for (let n = 0; n < 500; n++) {
  const [m, k] = [int(1, 8), int(1, 8)];
  const rank = int(1, Math.min(m, k));
  const C = n % 4 === 0 ? mat(m, rank, 3) + '*' + mat(rank, k, 3) : n % 4 === 1 ? mat(m, k, 99) + '/7' : n % 4 === 2 ? 'abs(' + mat(m, k) + ')' : mat(m, k);
  const d = n % 5 === 0 ? 'C*abs(' + mat(k, 1) + ')' : mat(m, 1, 9) + pick(['', '/3']);
  session(['C = ' + C, 'd = ' + d, '[x, n, r, e, o, l] = lsqnonneg(C, d' + pick(['', '', ', []', ", optimset('TolX', 1e-9)", ", optimset('TolX', 1e-300)"]) + ')'], 'nonneg');
}
