/*
  Alisti Data Battery

  Copyright (c) 2026, Augusto Damasceno.
  All rights reserved.

  SPDX-License-Identifier: BSD-2-Clause
*/
/* Battery for the words 'omitnan', 'includenan', 'all' and 'last' of alisti/src/data.js. Output: datawords.json. Checked by
 * test_data.py, with the cases of data.test.js. Each matrix is written once, as there. */
const D = Alisti.data;
const M = Alisti.matrix;
const mat = (rows, cols, data) => new M.Mat(rows, cols, Float64Array.from(data));
// Small shapes, and long rows and columns, where the order of a sum matters: blocks of 8, of 128, and halves.
const SHAPES = [[0, 0], [1, 0], [0, 3], [3, 0], [1, 1], [1, 2], [2, 1], [1, 5], [5, 1], [2, 2], [2, 3], [3, 2], [4, 4],
  [7, 3], [3, 9], [8, 8], [9, 2], [16, 3], [1, 17], [17, 1], [130, 2], [2, 130], [1, 129], [129, 1], [200, 3],
  [3, 200], [1, 300], [300, 1], [40, 40]];
const KINDS = {
  decimal: () => Number(decimal()) * pick([1, -1]),
  // Values far apart in size, so any other order of the sums gives another double.
  mixed: () => pick([1e16, -1e16, 1, -1, 0.1, 3.3e-5, 7e10, -2.5]) * (1 + random()),
};

// The words go through the engine, which reads them, and test_data.py has NumPy's nan functions for each one. The matrices
// have holes of NaN. Some are long, where the order of a sum shows.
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
