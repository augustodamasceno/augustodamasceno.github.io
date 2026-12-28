/*
  Alisti Numeric Battery

  Copyright (c) 2026, Augusto Damasceno.
  All rights reserved.

  SPDX-License-Identifier: BSD-2-Clause
*/
/* Battery for alisti/src/numeric.js. Output: numeric.json. Checked by test_numeric.py.
 * Each case is { args, out }: the values given, and what came back or { error }. fzero and ode45 take a handle, so
 * their cases are lines run by the engine. */
const N = Alisti.numeric;
const { Mat } = Alisti.matrix;
const fail = (code) => { throw new Alisti.AlistiError(code, 0, ''); };
// f takes the place of the value, row by row from 0. Float64Array.from calls its function with (undefined, place).
const mat = (r, c, f) => Alisti.matrix.tidy(new Mat(r, c, Float64Array.from({ length: r * c }, (_, i) => f(i))));
const small = () => pick([0, 1, -1, 2, 0.5, -0.25, 3, 10]) * (random() < 0.5 ? 1 : int(1, 9) / int(1, 9));
const num = () => {
  const r = random();
  if (r < 0.6) return Number((random() * 20 - 10).toPrecision(int(1, 17)));
  if (r < 0.85) return small();
  if (r < 0.9) return Number(decimal()) * (random() < 0.5 ? -1 : 1);
  return pick([NaN, Infinity, -Infinity, -0, 0, 1e300, -1e-300, 5e-324]);
};
const vec = (n, f = num) => (random() < 0.5 ? mat(1, n, f) : mat(n, 1, f));
const run = (fn, args, f) => record(fn, { args: args.map(enc) }, attempt(() => enc(f())));

for (let i = 0; i < 400; i++) {
  const p = random() < 0.1 ? mat(int(0, 1), 0, num) : vec(int(1, 7), random() < 0.7 ? small : num);
  const x = random() < 0.4 ? num() : mat(int(1, 3), int(1, 4), num);
  run('polyval', [p, x], () => N.polyval(p, x, undefined, undefined, 1, fail)[0]);
}
const P2 = mat(2, 2, small);
run('polyval', [P2, 1], () => N.polyval(P2, 1, undefined, undefined, 1, fail)[0]);

for (let i = 0; i < 400; i++) {
  const n = int(2, 9);
  const xs = Array.from({ length: n }, () => small() + int(-5, 5));
  if (random() < 0.7) for (let k = 1; k < n; k++) xs[k] = xs[k - 1] + Math.abs(small()) + 0.125;
  if (random() < 0.3) xs.reverse();
  if (random() < 0.05) xs[1] = NaN;
  const x = random() < 0.5 ? mat(1, n, (k) => xs[k]) : mat(n, 1, (k) => xs[k]);
  const v = vec(random() < 0.05 ? n + 1 : n, random() < 0.8 ? small : num);
  const lo = Math.min(...xs);
  const hi = Math.max(...xs);
  const q = () => (random() < 0.2 ? pick(xs) : random() < 0.1 ? pick([NaN, Infinity, -Infinity, lo - 1, hi + 1]) : lo + (hi - lo) * random());
  const xq = random() < 0.3 ? q() : mat(int(1, 3), int(1, 5), q);
  const method = pick([undefined, undefined, undefined, 'linear', 'nearest']);
  const args = method === undefined ? [x, v, xq] : [x, v, xq, Alisti.matrix.text(method)];
  run('interp1', args, () => N.interp1(x, v, xq, method, fail));
}
run('interp1', [3, 4, 3], () => N.interp1(3, 4, 3, undefined, fail));

for (let i = 0; i < 400; i++) {
  const u = random() < 0.05 ? mat(1, 0, num) : vec(int(1, 12), random() < 0.8 ? small : num);
  const v = random() < 0.05 ? mat(0, 1, num) : vec(int(1, 12), random() < 0.8 ? () => num() : num);
  run('conv', [u, v], () => N.conv(u, v, fail));
}
const C2 = mat(2, 2, small);
const C1 = mat(1, 2, small);
run('conv', [C2, C1], () => N.conv(C2, C1, fail));

// conv2: full, same and valid, matrices up to 6×6 and kernels up to 4×4, and empty ones.
for (let i = 0; i < 300; i++) {
  const a = random() < 0.05 ? mat(0, int(0, 3), num) : mat(int(1, 6), int(1, 6), random() < 0.8 ? small : num);
  const b = random() < 0.03 ? mat(int(0, 2), 0, num) : mat(int(1, 4), int(1, 4), random() < 0.8 ? small : num);
  const shape = pick(['full', 'full', 'same', 'valid']);
  run('conv2', [a, b, Alisti.matrix.text(shape)], () => N.conv2(a, b, shape, fail));
}
run('conv2', [C2, C1, Alisti.matrix.text('wide')], () => N.conv2(C2, C1, 'wide', fail));

for (let i = 0; i < 400; i++) {
  const b = vec(int(1, 4), small);
  const a = random() < 0.05 ? vec(int(1, 3), () => 0) : vec(int(1, 4), () => small() / 4);
  if (Alisti.matrix.isMat(a)) a.data[0] = pick([1, 1, 1, 2, -0.5, 0.75]);
  const x = random() < 0.3 ? mat(int(2, 6), int(2, 3), small) : random() < 0.1 ? num() : vec(int(1, 20), random() < 0.9 ? small : num);
  run('filter', [b, a, x], () => N.filter(b, a, x, undefined, undefined, fail)[0]);
}

// Square matrices: random, whole numbers, nearly singular, singular, with Inf.
const square = (n) => {
  switch (int(0, 5)) {
    case 0: return mat(n, n, () => int(-9, 9));
    case 1: return mat(n, n, (k) => 1 / (Math.floor(k / n) + (k % n) + 1));
    case 2: return mat(n, n, (k) => (k % (n + 1) === 0 ? 1 : 0) + (random() < 0.3 ? 1e-9 * small() : 0));
    case 3: return n > 1 ? mat(n, n, (k) => (k % n) + 1) : 0;
    case 4: return mat(n, n, () => (random() < 0.05 ? pick([NaN, Infinity]) : random() * 2 - 1));
    default: return mat(n, n, () => Number((random() * 10 - 5).toPrecision(3)));
  }
};
for (let i = 0; i < 300; i++) {
  const n = int(0, 6);
  const A = n ? square(n) : mat(0, 0, num);
  run('det', [A], () => N.det(A, fail));
  run('inv', [A], () => N.inv(A, fail));
  const b = mat(n, int(1, 2), () => int(-9, 9));
  run('mldivide', [A, b], () => N.mldivide(A, b, fail));
  run('mrdivide', [Alisti.matrix.isMat(b) ? Alisti.matrix.transpose(b) : b, A], () => N.mrdivide(Alisti.matrix.isMat(b) ? Alisti.matrix.transpose(b) : b, A, fail));
}
for (let i = 0; i < 200; i++) {
  const m = int(1, 8);
  const n = int(1, 4);
  const A = mat(m, n, () => (random() < 0.5 ? int(-5, 5) : Number((random() * 4 - 2).toPrecision(4))));
  const b = mat(m, int(1, 2), () => Number((random() * 4 - 2).toPrecision(5)));
  run('mldivide', [A, b], () => N.mldivide(A, b, fail));
}
// Complex matrices: LU and least squares on complex values (numeric.js clu, clstsq).
const part3 = () => (random() < 0.2 ? 0 : Number((random() * 10 - 5).toPrecision(3)));
const cmat = (r, c, f = part3) => Alisti.matrix.narrow(Alisti.matrix.cplx(r, c, Float64Array.from({ length: r * c }, (_, i) => f(i)),
  Float64Array.from({ length: r * c }, (_, i) => f(i))));
for (let i = 0; i < 200; i++) {
  const n = int(1, 6);
  const A = random() < 0.05 ? cmat(n, n, () => pick([NaN, Infinity, 0, 1, -2])) : cmat(n, n);
  run('det', [A], () => N.det(A, fail));
  run('inv', [A], () => N.inv(A, fail));
  const b = random() < 0.5 ? cmat(n, int(1, 2)) : mat(n, int(1, 2), () => int(-9, 9));
  run('mldivide', [A, b], () => N.mldivide(A, b, fail));
  const bt = Alisti.matrix.isMat(b) ? Alisti.matrix.transpose(b) : b;
  run('mrdivide', [bt, A], () => N.mrdivide(bt, A, fail));
}
for (let i = 0; i < 150; i++) {
  const m = int(2, 8);
  const n = int(1, Math.min(4, m - 1));
  const A = random() < 0.8 ? cmat(m, n) : mat(m, n, () => int(-5, 5));
  const b = random() < 0.8 ? cmat(m, int(1, 2)) : mat(m, 1, () => int(-5, 5));
  if (!Alisti.matrix.isComplex(A) && !Alisti.matrix.isComplex(b)) continue;
  run('mldivide', [A, b], () => N.mldivide(A, b, fail));
}
const D23 = mat(2, 3, num);
run('det', [D23], () => N.det(D23, fail));
const S22 = mat(2, 2, small);
run('mldivide', [2, S22], () => N.mldivide(2, S22, fail));

for (let i = 0; i < 300; i++) {
  const m = int(1, 10);
  const deg = int(0, 4);
  const xs = Array.from({ length: m }, (_, k) => k + small() / 8);
  const x = random() < 0.5 ? mat(1, m, (k) => xs[k]) : mat(m, 1, (k) => xs[k]);
  const y = vec(m, () => Number((random() * 4 - 2).toPrecision(6)));
  const d = random() < 0.05 ? 1.5 : deg;
  run('polyfit', [x, y, d], () => N.polyfit(x, y, d, 1, fail)[0]);
}

const vectorNorm = () => {
  const scale = pick([1, 1, 1e-200, 1e200, 1e-310, 1e300]);
  return vec(int(1, 20), () => num() * scale);
};
for (let i = 0; i < 400; i++) {
  const v = random() < 0.7 ? vectorNorm() : mat(int(2, 4), int(2, 4), num);
  const p = pick([undefined, 1, 2, Infinity, -Infinity, 'fro', 'inf', 3, 0.5, 0, -1]);
  const args = p === undefined ? [v] : [v, typeof p === 'string' ? Alisti.matrix.text(p) : p];
  run('norm', args, () => N.norm(v, typeof p === 'string' ? Alisti.matrix.text(p) : p, fail));
}

for (let i = 0; i < 300; i++) {
  const t = random() < 0.5 ? Math.abs(Number(decimal())) : Math.abs(anyDouble());
  record('root5', enc(t), enc(N.root5(t)));
  record('epsOf', enc(t), enc(N.epsOf(t)));
}

// Complex values in polyval, interp1, conv, filter, polyfit and norm. cvec: a row or column whose imaginary parts are
// 0 a fifth of the time, so mixed cases come too.
const cplxOf = (r, c, f) => Alisti.matrix.narrow(Alisti.matrix.cplx(r, c, Float64Array.from({ length: r * c }, (_, i) => f(i)),
  Float64Array.from({ length: r * c }, (_, i) => (random() < 0.2 ? pick([0, -0]) : f(i)))));
const cvec = (n, f = num) => (random() < 0.5 ? cplxOf(1, n, f) : cplxOf(n, 1, f));
const maybe = (cplx, real) => (random() < 0.6 ? cplx() : real());
for (let i = 0; i < 400; i++) {
  const n = int(1, 7);
  const p = maybe(() => cvec(n, random() < 0.7 ? small : num), () => vec(n, small));
  const x = random() < 0.4 ? maybe(() => cplxOf(1, 1, num), num) : maybe(() => cplxOf(int(1, 3), int(1, 4), num), () => mat(int(1, 3), int(1, 4), num));
  run('polyval', [p, x], () => N.polyval(p, x, undefined, undefined, 1, fail)[0]);
}
for (let i = 0; i < 300; i++) {
  const n = int(2, 9);
  const xs = Array.from({ length: n }, (_, k) => k + small() / 8);
  if (random() < 0.3) xs.reverse();
  const x = random() < 0.95 ? mat(1, n, (k) => xs[k]) : cplxOf(1, n, (k) => k);
  const v = cvec(n, random() < 0.8 ? small : num);
  const lo = Math.min(...xs);
  const hi = Math.max(...xs);
  const q = () => (random() < 0.2 ? pick(xs) : random() < 0.1 ? pick([NaN, Infinity, -Infinity, lo - 1, hi + 1]) : lo + (hi - lo) * random());
  const xq = random() < 0.03 ? cplxOf(1, 2, q) : random() < 0.3 ? q() : mat(int(1, 3), int(1, 5), q);
  run('interp1', [x, v, xq], () => N.interp1(x, v, xq, undefined, fail));
}
for (let i = 0; i < 400; i++) {
  const u = random() < 0.03 ? mat(1, 0, num) : maybe(() => cvec(int(1, 12), random() < 0.8 ? small : num), () => vec(int(1, 12), small));
  const v = cvec(int(1, 12), random() < 0.8 ? small : num);
  const [a, b] = random() < 0.5 ? [u, v] : [v, u];
  run('conv', [a, b], () => N.conv(a, b, fail));
}
for (let i = 0; i < 300; i++) {
  const b = maybe(() => cvec(int(1, 4), small), () => vec(int(1, 4), small));
  let a = maybe(() => cvec(int(1, 4), () => small() / 4), () => vec(int(1, 4), () => small() / 4));
  if (random() < 0.4) a = Alisti.matrix.isMat(a) ? a : mat(1, 1, () => a);
  if (Alisti.matrix.isMat(a) && random() < 0.6) { a.data[0] = pick([1, 1, 2, -0.5]); if (a.imag) a.imag[0] = pick([0, 0, 0.5]); }
  if (random() < 0.03) a = cplxOf(1, 2, () => 0);
  const x = random() < 0.25 ? cplxOf(int(2, 6), int(2, 3), small) : random() < 0.1 ? cplxOf(1, 1, small) : maybe(() => cvec(int(1, 20), small), () => vec(int(1, 20), small));
  run('filter', [b, a, x], () => N.filter(b, a, x, undefined, undefined, fail)[0]);
}
for (let i = 0; i < 200; i++) {
  const m = int(1, 9);
  const deg = int(0, 3);
  const xs = Array.from({ length: m }, (_, k) => k + small() / 8);
  const x = random() < 0.5 ? mat(1, m, (k) => xs[k]) : cplxOf(1, m, (k) => xs[k] / 2);
  const y = random() < 0.8 ? cvec(m, () => Number((random() * 4 - 2).toPrecision(6))) : vec(m, () => Number((random() * 4 - 2).toPrecision(6)));
  run('polyfit', [x, y, deg], () => N.polyfit(x, y, deg, 1, fail)[0]);
}
for (let i = 0; i < 400; i++) {
  const scale = pick([1, 1, 1e-200, 1e200, 1e-310, 1e300]);
  const v = random() < 0.7 ? cvec(int(1, 20), () => num() * scale) : cplxOf(int(2, 4), int(2, 4), num);
  const p = pick([undefined, 1, 2, Infinity, -Infinity, 'fro', 'inf', 3, 0.5, 0, -1]);
  const args = p === undefined ? [v] : [v, typeof p === 'string' ? Alisti.matrix.text(p) : p];
  run('norm', args, () => N.norm(v, typeof p === 'string' ? Alisti.matrix.text(p) : p, fail));
}
const NZ = cplxOf(1, 2, small);
run('norm', [NZ, NZ], () => N.norm(NZ, NZ, fail));
// Every norm of an empty value is 0, as MATLAB's. norm([], 1) stopped with a JavaScript error and norm([], Inf) gave -Inf.
for (const [r, c] of [[0, 0], [0, 3], [3, 0], [1, 0], [0, 1]]) {
  for (const p of [undefined, 1, 2, Infinity, 'fro', 'inf', 3]) {
    const v = mat(r, c, () => 0);
    const args = p === undefined ? [v] : [v, typeof p === 'string' ? Alisti.matrix.text(p) : p];
    run('norm', args, () => N.norm(v, typeof p === 'string' ? Alisti.matrix.text(p) : p, fail));
  }
}

// fzero and ode45 through the engine: [x, fx] = fzero(f, x0) and [t, y] = ode45(f, tspan, y0).
const LINES = [
  '[x, fx] = fzero(@(x) x.^2 - 2, 1)', '[x, fx] = fzero(@(x) x.^2 - 2, [0 2])', '[x, fx] = fzero(@(x) x.^3 - x - 1, 1.5)',
  '[x, fx] = fzero(@(x) 1 ./ x - 3, 1)', '[x, fx] = fzero(@(x) x - 1e-3, 0)', '[x, fx] = fzero(@(x) x.^2 - 2, -1)',
  '[x, fx] = fzero(@(x) x.^2 + 1, 1)', '[x, fx] = fzero(@(x) x.^2 - 2, [2 3])', 'x = fzero(@(x) x, 0)',
  '[x, fx] = fzero(@(x) (x - 7) .* (x + 2), 5)', '[x, fx] = fzero(@(x) x.^5 - 3*x + 1, [0 1])',
  'x = fzero(@(x) [x x], 1)', 'x = fzero(@(x) x, [1 2 3])', 'x = fzero(@(x) x, nan)', 'x = fzero(5, 1)',
  '[x, fx] = fzero(@(x) sqrt(x) - 1.5, 1)', '[x, fx] = fzero(@(x) x.^2 - 1e10, 1)', '[x, fx] = fzero(@(x) 4*x - 3, -100)',
  '[t, y] = ode45(@(t, y) -y, [0 1], 1)', '[t, y] = ode45(@(t, y) t, [0 2], 0)', '[t, y] = ode45(@(t, y) [y(2); -y(1)], [0 6], [1 0])',
  '[t, y] = ode45(@(t, y) y .* (1 - y), [0 5], 0.1)', '[t, y] = ode45(@(t, y) -2 * t .* y, [0 2], 1)',
  '[t, y] = ode45(@(t, y) -y, [0 0.5 1 2], 1)', '[t, y] = ode45(@(t, y) -y, [1 0], 1)', '[t, y] = ode45(@(t, y) 1 ./ (1 + t.^2), [0 10], 0)',
  '[t, y] = ode45(@(t, y) -y, [0 0], 1)', '[t, y] = ode45(@(t, y) -y, [0 2 1], 1)', 'y = ode45(@(t, y) -y, [0 1], 1)',
  '[t, y] = ode45(@(t, y) [y; y], [0 1], 1)', '[t, y] = ode45(@(t, y) -50 * (y - t), [0 1], 0)',
  '[t, y] = ode45(@(t, y) [y(2), -y(1)], [0 1], [1 0])',
  // Complex y0 and f, as MATLAB. tspan stays real; fzero takes real values only.
  '[t, y] = ode45(@(t, y) 1i*y, [0 1], 1)', '[t, y] = ode45(@(t, y) (-1 + 2i)*y, [0 3], 1 + 1i)',
  '[t, y] = ode45(@(t, y) [y(2); -y(1)], [0 6], [1i 0])', '[t, y] = ode45(@(t, y) 1i*t, [0 2], 0)',
  '[t, y] = ode45(@(t, y) 1i*y, [0 0.5 1 2], 1)', '[t, y] = ode45(@(t, y) -1i*y, [2 0], 1i)',
  '[t, y] = ode45(@(t, y) [1i*y(1); y(1) - y(2)], [0 2], [1; 0])', '[t, y] = ode45(@(t, y) y.^2, [0 0.5], 1i)',
  '[t, y] = ode45(@(t, y) real(y), [0 1], 1 + 1i)', '[t, y] = ode45(@(t, y) 1i*y, [0 2*pi], complex(1, 0))',
  '[t, y] = ode45(@(t, y) 1e3i*y, [0 0.01], 1)', '[t, y] = ode45(@(t, y) y, [0 1i], 1)', '[t, y] = ode45(@(t, y) 1i*y, [0 1], [1 2i 3])',
  '[t, y] = ode45(@(t, y) [1i 2], [0 1], 1)', '[t, y] = ode45(@(t, y) nan*1i*y, [0 1], 1i)',
  'x = fzero(@(x) x - 1i, 1)', 'x = fzero(@(x) x, 1i)', 'x = fzero(@(x) x, [0 1i])',
  // A start so small that x / 50 is 0 or stops growing: the search never ended.
  '[x, fx] = fzero(@(x) x.^2 - 2, 5e-324)', '[x, fx] = fzero(@(x) 4*x - 3, -1e-322)', '[x, fx] = fzero(@(x) x.^2 + 1, 5e-324)',
  '[x, fx] = fzero(@(x) x.^2 - 2, 2e-322)',
];
for (const text of LINES) {
  const ws = Alisti.workspace.create();
  record('line', text, attempt(() => {
    const r = Alisti.engine.evaluate(text, ws);
    return r.outputs ? { outputs: r.outputs.map((o) => [o.name, enc(o.value)]) } : { set: r.name, value: enc(r.value) };
  }));
}

// Least squares with dependent columns, and with values far from 1. A \ b gave NaN or Inf where the columns depend on
// each other: now a basic answer, as MATLAB, from QR with column pivoting. Past 1e154 the square of a column overflowed.
{
  const M2 = (list) => mat(list.length, list[0].length, (i) => list[Math.floor(i / list[0].length)][i % list[0].length]);
  const C2x = (list) => Alisti.matrix.narrow(Alisti.matrix.cplx(list.length, list[0].length,
    Float64Array.from({ length: list.length * list[0].length }, (_, i) => list[Math.floor(i / list[0].length)][i % list[0].length][0]),
    Float64Array.from({ length: list.length * list[0].length }, (_, i) => list[Math.floor(i / list[0].length)][i % list[0].length][1])));
  // Each solve, then what it noted: rankdef where the columns depend on each other, as MATLAB warns.
  const noted = (fn, A, b, f) => {
    N.takeNotes();
    run(fn, [A, b], f);
    record('notes', { fn, args: [A, b].map(enc) }, N.takeNotes());
  };
  const left = (A, b) => noted('mldivide', A, b, () => N.mldivide(A, b, fail));
  const right = (A, b) => noted('mrdivide', A, b, () => N.mrdivide(A, b, fail));
  const b3 = M2([[1], [2], [3]]);
  for (const rows of [[[1, 0], [0, 0], [0, 0]], [[1, 1], [1, 1], [1, 1]], [[0, 0], [0, 0], [0, 0]], [[0, 1], [0, 2], [0, 3]], [[1, 2, 3], [4, 5, 9], [7, 8, 15]].concat([[1, 0, 1]]),
    [[1, 2], [2, 4], [3, 6]], [[2, 1], [4, 2], [6, 3]], [[1, 1, 2], [1, 1, 2], [1, 1, 2]].concat([[1, 1, 2]]), [[1e200, 1e200], [1e200, -1e200], [1e200, 2e200]],
    [[1e-200, 1e-200], [1e-200, -1e-200], [1e-200, 2e-200]], [[1e300, 1e300], [1e300, -1e300], [1e300, 1.5e300]], [[5e-324, 0], [0, 1e-323], [5e-324, 5e-324]],
    [[1e200, 1], [1e200, -1], [1e200, 2]], [[1, 1e-200], [1, -1e-200], [1, 2e-200]], [[NaN, 1], [1, 2], [3, 4]], [[Infinity, 1], [1, 2], [3, 4]], [[1, 1], [1, 1 + 2 ** -52], [1, 1]],
    [[1, 1], [1, 1 + 2 ** -40], [1, 1]]]) {
    const A = M2(rows);
    const b = rows.length === 3 ? b3 : M2([[1], [2], [3], [4]]);
    left(A, b);
    left(A, M2(rows.map((_, i) => [(i + 1) * 1e200])));
    left(A, M2(rows.map((_, i) => [(i + 1) * 1e-200, i - 1])));
    left(A, M2(rows.map((_, i) => [i === 0 ? NaN : i, i === 1 ? Infinity : 1])));
  }
  right(M2([[1, 1, 1], [1, 1, 1]]), M2([[1, 1, 1], [1, 1, 1]]));
  right(M2([[1, 2, 3]]), M2([[1, 1, 1], [1, 1, 1]]));
  for (const rows of [[[[1, 2], [1, 2]], [[1, 2], [1, 2]], [[1, 2], [1, 2]]], [[[0, 1], [0, 0]], [[0, 0], [0, 0]], [[0, 0], [0, 0]]], [[[0, 0], [1, 1]], [[0, 0], [0, 2]], [[0, 0], [3, 0]]],
    [[[1e200, 1e200], [1e200, 0]], [[1e200, 0], [-1e200, 1e200]], [[0, 1e200], [2e200, 0]]], [[[1e-200, 1e-200], [1e-200, 0]], [[1e-200, 0], [-1e-200, 1e-200]], [[0, 1e-200], [2e-200, 0]]],
    [[[1, 1], [2, 2]], [[2, 0], [4, 0]], [[0, 3], [0, 6]]], [[[NaN, 0], [1, 0]], [[1, 0], [2, 0]], [[3, 0], [4, 1]]]]) {
    const A = C2x(rows);
    left(A, b3);
    left(A, C2x([[[1, 1]], [[2, 0]], [[0, 3]]]));
    left(A, C2x([[[1e200, 1]], [[2, 0]], [[0, 3e200]]]));
  }
  for (let i = 0; i < 300; i++) {
    const m = int(2, 8);
    const n = int(1, Math.min(4, m));
    const r = int(0, n);
    const B = Array.from({ length: m }, () => Array.from({ length: r }, () => int(-4, 4)));
    const K = Array.from({ length: r }, () => Array.from({ length: n }, () => int(-3, 3)));
    const scale = pick([1, 1, 1, 2 ** 665, 2 ** -665, 2 ** 515, 2 ** -1000, 2 ** 1000]);
    const A = M2(B.map((row) => Array.from({ length: n }, (_, j) => row.reduce((s, t, k) => s + t * K[k][j], 0) * scale)));
    const bs = pick([1, 1, scale]);
    const b = mat(m, int(1, 2), () => (random() < 0.5 ? int(-9, 9) : Number((random() * 4 - 2).toPrecision(5))) * bs);
    left(A, b);
  }
  for (let i = 0; i < 150; i++) {
    const m = int(2, 7);
    const n = int(1, Math.min(3, m));
    const r = int(0, n);
    const z = () => [int(-3, 3), random() < 0.3 ? 0 : int(-3, 3)];
    const B = Array.from({ length: m }, () => Array.from({ length: r }, z));
    const K = Array.from({ length: r }, () => Array.from({ length: n }, z));
    const scale = pick([1, 1, 1, 2 ** 665, 2 ** -665, 2 ** -1000, 2 ** 1000]);
    const A = C2x(B.map((row) => Array.from({ length: n }, (_, j) => row.reduce((s, t, k) => [s[0] + (t[0] * K[k][j][0] - t[1] * K[k][j][1]) * scale, s[1] + (t[0] * K[k][j][1] + t[1] * K[k][j][0]) * scale], [0, 0]))));
    const b = random() < 0.5 ? mat(m, 1, () => int(-9, 9)) : cmat(m, int(1, 2));
    left(A, b);
  }
  // Phase 73: fewer rows than columns, with a basic answer too. The first ones by hand, then random ones of each rank.
  for (const rows of [[[1, 2, 3]], [[3, 2, 1]], [[1, 1, 1]], [[0, 0, 0]], [[-2, 2]], [[1, 2, 3], [4, 5, 6]], [[1, 2, 3], [2, 4, 6]], [[3, 0, 0], [0, 2, 0]], [[0, 1, 0], [1, 0, 0]], [[1, 2, 3], [1, 2, 3 + 2 ** -40]],
    [[1, 2, 3], [1, 2, 3 + 2 ** -51]], [[1, NaN, 3]], [[1, Infinity, 3]], [[1, NaN, 3], [4, 5, 6]], [[1e300, 1e-300, 1]], [[5e-324, 0, 0], [0, 5e-324, 5e-324]]]) {
    const A = M2(rows);
    left(A, M2(rows.map((_, i) => [i + 1])));
    left(A, M2(rows.map((_, i) => [i === 0 ? Infinity : i, i - 1])));
    right(M2([rows.map((_, i) => 2 * i - 1)]), Alisti.matrix.transpose(A));
  }
  for (let i = 0; i < 250; i++) {
    const m = int(1, 5);
    const n = m + int(1, 4);
    const r = int(0, 3) ? m : int(0, m);
    const B = Array.from({ length: m }, () => Array.from({ length: r }, () => int(-4, 4)));
    const K = Array.from({ length: r }, () => Array.from({ length: n }, () => int(-3, 3)));
    const scale = pick([1, 1, 1, 0.1, 2 ** 665, 2 ** -665, 2 ** -1000, 2 ** 1000]);
    const A = M2(B.map((row) => Array.from({ length: n }, (_, j) => row.reduce((s, t, k) => s + t * K[k][j], 0) * scale)));
    left(A, mat(m, int(1, 2), () => (random() < 0.5 ? int(-9, 9) : Number((random() * 4 - 2).toPrecision(5)))));
    if (i % 3 === 0) left(cmat(m, n), random() < 0.5 ? mat(m, 1, () => int(-9, 9)) : cmat(m, int(1, 2)));
  }
  // A real A that is singular takes the two parts of a complex b apart.
  for (const rows of [[[1, 1], [1, 1]], [[1, 2], [2, 4]], [[0, 1], [0, 2]], [[1, 2, 3], [4, 5, 6], [7, 8, 9]], [[2, 0, 0], [0, 0, 0], [0, 0, 1]]]) left(M2(rows), C2x(rows.map((_, i) => [[i, 1 - i]])));
  const fit = (xs, ys, d) => { const x = M2([xs]); const y = M2([ys]); run('polyfit', [x, y, d], () => N.polyfit(x, y, d, 1, fail)[0]); };
  fit([1e80, 2e80, 3e80, 4e80], [1, 2, 3, 5], 2);
  fit([1, 1, 2], [1, 2, 3], 2);
  fit([1e-120, 2e-120, 3e-120], [1, 2, 4], 2);
  fit([1, 1, 1], [1, 2, 3], 1);
  fit([1e160, 2e160, 3e160], [1, 2, 4], 1);
  fit([0, 0, 0, 0], [1, 2, 3, 4], 3);
}
// fzero needs a finite value at both ends of a range. interp1 needs finite sample points, as its other methods.
for (const text of ['[x, fv, fl] = fzero(@(x) Inf*sign(x-1), [0 2])', 'x = fzero(@(x) x + 0./(x+1), [-1 2])', '[x, fv, fl] = fzero(@(x) 1./x, [0 1])', '[x, fv, fl] = fzero(@(x) x, [0 Inf])',
  '[x, fv, fl] = fzero(@(x) log(x), [0 2])', '[x, fv, fl] = fzero(@(x) x - 1, [1 NaN])', '[x, fv, fl] = fzero(@(x) (x - 1) ./ (x - 1) - 1, [1 2])', '[x, fv, fl] = fzero(@(x) 1./(x - 1), [0 2])',
  'y = interp1([1 2 Inf], [1 2 3], [1.5 5])', "y = interp1([1 2 Inf], [1 2 3], [1.5 5], 'linear')", 'y = interp1([-Inf 1 2], [1 2 3], 1.5)', 'y = interp1([1 2 3], [1 Inf 3], [1.5 2 3])']) {
  const ws = Alisti.workspace.create();
  record('line', text, attempt(() => {
    const r = Alisti.engine.evaluate(text, ws);
    return r.outputs ? { outputs: r.outputs.map((o) => [o.name, enc(o.value)]) } : { set: r.name, value: enc(r.value) };
  }));
}
