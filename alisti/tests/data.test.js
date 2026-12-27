/*
  Alisti Data Battery

  Copyright (c) 2026, Augusto Damasceno.
  All rights reserved.

  SPDX-License-Identifier: BSD-2-Clause
*/
/* Battery for alisti/src/data.js. Output: data.json. Checked by test_data.py.
 * Each matrix is written once, as an 'input' case: in is [id, kind], out the matrix. The other cases name it by id,
 * so a big matrix does not repeat in every case. */
const D = Alisti.data;
const M = Alisti.matrix;
const mat = (rows, cols, data) => new M.Mat(rows, cols, Float64Array.from(data));
// Small shapes, and long rows and columns, where the order of a sum matters: blocks of 8, of 128, and halves.
const SHAPES = [[0, 0], [1, 0], [0, 3], [3, 0], [1, 1], [1, 2], [2, 1], [1, 5], [5, 1], [2, 2], [2, 3], [3, 2], [4, 4],
  [7, 3], [3, 9], [8, 8], [9, 2], [16, 3], [1, 17], [17, 1], [130, 2], [2, 130], [1, 129], [129, 1], [200, 3],
  [3, 200], [1, 300], [300, 1], [40, 40]];
const KINDS = {
  any: () => pick([anyDouble(), Number(decimal()), pick(SPECIAL), int(-9, 9)]),
  decimal: () => Number(decimal()) * pick([1, -1]),
  // Values far apart in size, so any other order of the sums gives another double.
  mixed: () => pick([1e16, -1e16, 1, -1, 0.1, 3.3e-5, 7e10, -2.5]) * (1 + random()),
  small: () => int(-3, 3),
  zeros: () => pick([0, -0, 0, -0, 1, -1, NaN]),
  nan: () => pick([NaN, 1, -2, 0.5, Infinity, -Infinity, 0, -0]),
};
const randomMat = ([rows, cols], kind) => mat(rows, cols, Array.from({ length: rows * cols }, KINDS[kind]));
const kinds = Object.keys(KINDS);

for (let n = 0; n < 400; n++) {
  const shape = pick(SHAPES);
  const kind = pick(kinds);
  const a = M.tidy(randomMat(shape, kind));
  const A = n;
  record('input', [A, kind], enc(a));
  for (const dim of [1, 2]) {
    record('sum', [kind, A, dim], enc(D.sum(a, dim)));
    record('prod', [kind, A, dim], enc(D.prod(a, dim)));
    record('mean', [kind, A, dim], enc(D.mean(a, dim)));
    record('var', [kind, A, 0, dim], enc(D.variance(a, 0, dim)));
    record('var', [kind, A, 1, dim], enc(D.variance(a, 1, dim)));
    record('std', [kind, A, 0, dim], enc(D.std(a, 0, dim)));
    record('median', [kind, A, dim], enc(D.median(a, dim)));
    record('cumsum', [kind, A, dim], enc(D.cumsum(a, dim)));
    record('cumprod', [kind, A, dim], enc(D.cumprod(a, dim)));
    record('sort', [kind, A, dim], D.sort(a, dim).map(enc));
    record('sort_down', [kind, A, dim], D.sort(a, dim, true).map(enc));
    record('max', [kind, A, dim], D.max(a, dim).map(enc));
    record('min', [kind, A, dim], D.min(a, dim).map(enc));
    record('any', [kind, A, dim], enc(D.any(a, dim)));
    record('all', [kind, A, dim], enc(D.all(a, dim)));
    const k = int(0, 3);
    record('diff', [kind, A, k, dim], enc(D.diff(a, k, dim)));
    record('trapz', [kind, A, dim], enc(D.trapz(a, dim)));
    const h = pick([0.5, 0.1, 2, -1, 1e-3]);
    record('trapz_h', [kind, A, h, dim], enc(D.trapz(a, dim, h)));
    const len = M.shape(a)[dim - 1];
    const x = mat(1, len, Array.from({ length: len }, (_, i) => i * 0.1 + random()));
    record('trapz_x', [kind, A, enc(x), dim], enc(D.trapz(a, dim, M.tidy(x))));
    const X = randomMat(M.shape(a), 'decimal');
    if (M.numel(a) > 1 && M.shape(a).every((s) => s > 1)) record('trapz_X', [kind, A, enc(X), dim], enc(D.trapz(a, dim, X)));
    // cumtrapz gives as many values as it takes: a third of the matrices keep data.json small.
    if (n % 3 === 0) {
      record('cumtrapz', [kind, A, dim], enc(D.cumtrapz(a, dim)));
      record('cumtrapz_h', [kind, A, h, dim], enc(D.cumtrapz(a, dim, h)));
      record('cumtrapz_x', [kind, A, enc(x), dim], enc(D.cumtrapz(a, dim, M.tidy(x))));
      if (M.numel(a) > 1 && M.shape(a).every((s) => s > 1)) record('cumtrapz_X', [kind, A, enc(X), dim], enc(D.cumtrapz(a, dim, X)));
    }
    record('mode', [kind, A, dim], D.mode(a, dim).map(enc));
  }
  record('unique', [kind, A, false], D.unique(a).map(enc));
  if (n % 3 === 0) record('unique', [kind, A, true], D.unique(a, true).map(enc));
  // cov and corrcoef take the columns as variables: a p×p result, so only up to 40 columns.
  if (M.shape(a)[1] <= 40) {
    record('cov', [kind, A, 0], enc(D.cov(a, 0)));
    record('cov', [kind, A, 1], enc(D.cov(a, 1)));
    record('corrcoef', [kind, A], enc(D.corrcoef(a)));
  }
  record('find', [kind, A], D.find(a).map(enc));
  const limit = int(1, 5);
  record('find_n', [kind, A, limit], D.find(a, limit).map(enc));
  record('firstDim', A, D.firstDim(a));
}
// Hand cases: signed zeros, NaN and infinity.
const HAND = [[1, 2, [-0, -0]], [1, 1, [-0]], [1, 3, [0, -0, 0]], [1, 2, [NaN, NaN]], [1, 3, [NaN, 1, NaN]],
  [1, 2, [Infinity, -Infinity]], [1, 4, [1e308, 1e308, -1e308, 1]], [2, 2, [1, NaN, NaN, 2]], [1, 3, [-0, 0, -0]],
  [3, 1, [5, 5, 5]], [1, 4, [2, 1, 2, 1]], [1, 2, [5e-324, 5e-324]]];
for (const [i, [r, c, data]] of HAND.entries()) {
  const a = M.tidy(mat(r, c, data));
  const A = `h${i}`;
  record('input', [A, 'hand'], enc(a));
  for (const dim of [1, 2]) {
    for (const fn of ['sum', 'prod', 'mean', 'median', 'cumsum', 'cumprod', 'any', 'all', 'trapz', 'cumtrapz']) {
      record(fn, ['hand', A, dim], enc(D[fn](a, dim)));
    }
    record('var', ['hand', A, 0, dim], enc(D.variance(a, 0, dim)));
    record('sort', ['hand', A, dim], D.sort(a, dim).map(enc));
    record('sort_down', ['hand', A, dim], D.sort(a, dim, true).map(enc));
    record('max', ['hand', A, dim], D.max(a, dim).map(enc));
    record('min', ['hand', A, dim], D.min(a, dim).map(enc));
    record('diff', ['hand', A, 1, dim], enc(D.diff(a, 1, dim)));
    record('mode', ['hand', A, dim], D.mode(a, dim).map(enc));
  }
  record('unique', ['hand', A, false], D.unique(a).map(enc));
  record('unique', ['hand', A, true], D.unique(a, true).map(enc));
  record('cov', ['hand', A, 0], enc(D.cov(a, 0)));
  record('corrcoef', ['hand', A], enc(D.corrcoef(a)));
}
// sort of string arrays: words from a few letters, so that many tie or start one another, and <missing>.
{
  const WORDS = ['', 'a', 'b', 'ab', 'abc', 'B', 'ba', 'aa', 'é', 'z', 'Z', '10', '9', ' a', 'a ', null];
  for (let n = 0; n < 300; n++) {
    const [rows, cols] = pick(SHAPES);
    const v = new M.Str(rows, cols, Array.from({ length: rows * cols }, () => pick(WORDS)));
    for (const dim of [1, 2]) for (const down of [false, true]) record('ssort', [enc(v), dim, down], D.ssort(v, dim, down).map(enc));
  }
}
// cumtrapz of complex matrices, with and without X: NaN, infinity and zeros of both signs in either part.
for (let n = 0; n < 100; n++) {
  const shape = pick(SHAPES.filter(([r, c]) => r * c <= 400));
  const re = randomMat(shape, pick(kinds));
  const im = randomMat(shape, pick(kinds));
  const z = M.cplx(shape[0], shape[1], re.data, im.data);
  for (const dim of [1, 2]) {
    record('ccumtrapz', [enc(z), dim], enc(D.ccumtrapz(z, dim)));
    const h = pick([0.5, -1, 2]);
    record('ccumtrapz_h', [enc(z), h, dim], enc(D.ccumtrapz(z, dim, h)));
  }
}
// mode and unique where ties and repeats are many: small whole numbers, zeros of both signs and NaN.
for (let n = 0; n < 200; n++) {
  const shape = pick(SHAPES);
  const a = M.tidy(randomMat(shape, pick(['small', 'zeros'])));
  const A = `t${n}`;
  record('input', [A, 'ties'], enc(a));
  for (const dim of [1, 2]) record('mode', ['ties', A, dim], D.mode(a, dim).map(enc));
  record('unique', ['ties', A, false], D.unique(a).map(enc));
  record('unique', ['ties', A, true], D.unique(a, true).map(enc));
}
// unique with 'last' and 'rows', and of complex values and string arrays, with every mix of options. Values from a
// few, so that many repeat: zeros of both signs, NaN, <missing>, and complex values of the same abs.
{
  const PARTS = [0, -0, 1, -1, 2, NaN, Infinity];
  const WORDS = ['', 'a', 'b', 'ab', 'B', 'é', null];
  const OPTS = [];
  for (const stable of [false, true]) for (const last of [false, true]) for (const rows of [false, true]) OPTS.push([stable, last, rows]);
  for (let n = 0; n < 300; n++) {
    const [r, c] = pick(SHAPES.filter(([p, q]) => p * q <= 64));
    const few = (list) => Array.from({ length: r * c }, () => pick(list));
    const narrowCols = (data) => (random() < 0.5 ? data : data.map((x, k) => (k % c === 0 ? x : 0)));
    const kinds3 = [
      () => M.tidy(mat(r, c, narrowCols(few(PARTS)))),
      () => M.cplx(r, c, Float64Array.from(few(PARTS)), Float64Array.from(few(PARTS))),
      () => new M.Str(r, c, few(WORDS)),
    ];
    const v = kinds3[n % 3]();
    for (const [stable, last, rows] of OPTS) record('unique_opts', [enc(v), stable, last, rows], D.unique(v, stable, { last, rows }).map(enc));
  }
}
// pairwise alone, for every length up to 600: the blocks of 8 and the halves past 128.
for (let n = 0; n <= 600; n++) {
  const data = Float64Array.from({ length: n }, KINDS.mixed);
  record('pairwise', enc(data), enc(0 + D.pairwise(data, 0, n, 1)));
}
// fmax and fmin value by value, with every special value.
for (const a of SPECIAL) for (const b of SPECIAL) record('fmax', [enc(a), enc(b)], [enc(D.fmax(a, b)), enc(D.fmin(a, b))]);
// 'omitnan', 'includenan', 'all' and find(X, n, 'last'). The words go through the engine, which reads them, and
// test_data.py has NumPy's nan functions for each one. Matrices with holes of NaN, also long ones, where the order
// of a sum shows.
{
  const HOLES = {
    holes: () => (random() < 0.3 ? NaN : KINDS.mixed()),
    few: () => pick([NaN, NaN, 1, -2, 0.5, 3, 0, -0, Infinity, -Infinity]),
    decimal: () => (random() < 0.15 ? NaN : KINDS.decimal()),
    none: KINDS.decimal,
    only: () => NaN,
  };
  const ws = Alisti.workspace.create();
  const run = (text) => {
    const r = Alisti.engine.evaluate(text, ws);
    return r.outputs ? r.outputs.map((o) => enc(o.value)) : enc(r.value);
  };
  for (let n = 0; n < 260; n++) {
    const [rows, cols] = pick(SHAPES);
    const kind = pick(Object.keys(HOLES));
    const a = M.tidy(mat(rows, cols, Array.from({ length: rows * cols }, HOLES[kind])));
    const A = `n${n}`;
    record('input', [A, kind], enc(a));
    ws.set('a', a);
    for (const dim of [1, 2]) {
      for (const f of ['sum', 'prod', 'mean', 'median', 'cumsum', 'cumprod']) record(`nan${f}`, [kind, A, dim], run(`${f}(a, ${dim}, 'omitnan')`));
      for (const w of [0, 1]) {
        record('nanvar', [kind, A, w, dim], run(`var(a, ${w}, ${dim}, 'omitnan')`));
        record('nanstd', [kind, A, w, dim], run(`std(a, ${w}, ${dim}, 'omitnan')`));
      }
      record('max_nan', [kind, A, dim], run(`[m, i] = max(a, [], ${dim}, 'includenan')`));
      record('min_nan', [kind, A, dim], run(`[m, i] = min(a, [], ${dim}, 'includenan')`));
      record('cummax_nan', [kind, A, dim], run(`cummax(a, ${dim}, 'includenan')`));
      record('cummin_nan', [kind, A, dim], run(`cummin(a, ${dim}, 'includenan')`));
    }
    for (const f of ['sum', 'prod', 'mean', 'median', 'any', 'all']) record(`${f}_all`, [kind, A], run(`${f}(a, 'all')`));
    for (const f of ['sum', 'prod', 'mean', 'median']) record(`nan${f}_all`, [kind, A], run(`${f}(a, 'all', 'omitnan')`));
    for (const w of [0, 1]) {
      record('var_all', [kind, A, w], run(`var(a, ${w}, 'all')`));
      record('nanvar_all', [kind, A, w], run(`var(a, ${w}, 'all', 'omitnan')`));
    }
    record('max_all', [kind, A], run("[m, i] = max(a, [], 'all')"));
    record('min_all', [kind, A], run("[m, i] = min(a, [], 'all')"));
    record('max_pair_nan', [kind, A], run("max(a, 0.5, 'includenan')"));
    const limit = int(1, 5);
    record('find_last', [kind, A, limit], D.find(a, limit, true).map(enc));
  }
  // Complex values with holes: numpy.nansum, numpy.nanmean and numpy.nanvar on complex128. The parts are finite.
  for (let n = 0; n < 120; n++) {
    const [rows, cols] = pick(SHAPES);
    const part = () => Array.from({ length: rows * cols }, () => (random() < 0.25 ? NaN : KINDS.mixed()));
    const z = M.cplx(rows, cols, Float64Array.from(part()), Float64Array.from(part()));
    ws.set('z', z);
    for (const dim of [1, 2]) {
      record('cnansum', [enc(z), dim], run(`sum(z, ${dim}, 'omitnan')`));
      record('cnanmean', [enc(z), dim], run(`mean(z, ${dim}, 'omitnan')`));
      record('cnanmedian', [enc(z), dim], run(`median(z, ${dim}, 'omitnan')`));
      for (const w of [0, 1]) record('cnanvar', [enc(z), w, dim], run(`var(z, ${w}, ${dim}, 'omitnan')`));
      // max and min with 'includenan' give the first value with a NaN part. A lane with none gives what max gives alone.
      for (const f of ['max', 'min']) record(`c${f}_nan`, [enc(z), dim], [run(`[m, i] = ${f}(z, [], ${dim}, 'includenan')`), run(`[m, i] = ${f}(z, [], ${dim})`)]);
    }
  }
}
