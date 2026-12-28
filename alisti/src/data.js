/*
  Alisti Data

  Copyright (c) 2026, Augusto Damasceno.
  All rights reserved.

  SPDX-License-Identifier: BSD-2-Clause
*/
/* Data analysis on matrices: sums, statistics, max and min, sort (of strings too), find, any, all, diff, trapz,
 * cumtrapz, mode, unique, cov and corrcoef.
 * Needs matrix.js.
 * Tests: alisti/tests/data.test.js and test_data.py.
 *
 * Each function works along one dimension, as in MATLAB: dim 1 goes down each column, dim 2 along each row. The
 * values along it form a lane. firstDim gives MATLAB's default, the first size that is not 1.
 * Results are NumPy's, bit for bit. The order of the sums is NumPy's own (see sums), because a sum in another order
 * can give another double. */
(function (A) {
  'use strict';
  const M = () => A.matrix;

  // MATLAB's default dimension: the first whose size is not 1. A number goes along dim 1.
  const firstDim = (v) => {
    const [r, c] = M().shape(v);
    return r !== 1 ? 1 : c !== 1 ? 2 : 1;
  };

  // The lanes of v along dim. count lanes of len values; at(l, k) is the place of value k of lane l in the data,
  // which is kept row by row.
  const lanes = (v, dim) => {
    const [r, c] = M().shape(v);
    return dim === 1
      ? { count: c, len: r, at: (l, k) => k * c + l }
      : { count: r, len: c, at: (l, k) => l * c + k };
  };
  // A matrix with lanes of n values along dim, from f(l, k).
  const build = (v, dim, n, f) => {
    const mm = M();
    const [r, c] = mm.shape(v);
    const out = dim === 1 ? new mm.Mat(n, c) : new mm.Mat(r, n);
    const cols = out.cols;
    const count = dim === 1 ? c : r;
    for (let l = 0; l < count; l++) {
      for (let k = 0; k < n; k++) out.data[dim === 1 ? k * cols + l : l * cols + k] = f(l, k);
    }
    return mm.tidy(out);
  };
  // One value per lane: 1×c along dim 1, r×1 along dim 2.
  const reduce = (v, dim, f) => build(v, dim, 1, (l) => f(l));

  // Pairwise summation, as NumPy's DOUBLE_pairwise_sum (numpy/_core/src/umath/loops_utils.h.src, v2.5.5): under 8
  // values one by one; up to 128 values in 8 running sums, joined as ((r0 + r1) + (r2 + r3)) + ((r4 + r5) + (r6 + r7)),
  // then the rest one by one; past 128 the two halves, cut at a multiple of 8, each summed the same way.
  const pairwise = (d, s, n, step) => {
    if (n < 8) {
      let res = 0;
      for (let i = 0; i < n; i++) res += d[s + i * step];
      return res;
    }
    if (n <= 128) {
      const r = [];
      for (let j = 0; j < 8; j++) r[j] = d[s + j * step];
      let i = 8;
      for (; i < n - (n % 8); i += 8) for (let j = 0; j < 8; j++) r[j] += d[s + (i + j) * step];
      let res = ((r[0] + r[1]) + (r[2] + r[3])) + ((r[4] + r[5]) + (r[6] + r[7]));
      for (; i < n; i++) res += d[s + i * step];
      return res;
    }
    let half = Math.floor(n / 2);
    half -= half % 8;
    return pairwise(d, s, half, step) + pairwise(d, s + half * step, n - half, step);
  };
  // The sum of each lane of an r×c matrix (data row by row), in the order numpy.sum(a, axis) adds them.
  // NumPy starts every sum from +0. Along a row (axis 1), the values are next to each other in memory and NumPy
  // sums them pairwise. Down the columns (axis 0), it adds one whole row at a time to the running sums, so each
  // column is summed in order, except a single column, which is one run in memory and goes pairwise.
  // Measured against NumPy 2.5.5 for every shape from 1×1 to 300×300 (test_data.py checks each case).
  const sums = (data, r, c, dim) => {
    if (dim === 2) return Float64Array.from({ length: r }, (_, i) => 0 + pairwise(data, i * c, c, 1));
    if (c === 1) return Float64Array.of(0 + pairwise(data, 0, r, 1));
    const out = new Float64Array(c);
    for (let i = 0; i < r; i++) for (let j = 0; j < c; j++) out[j] += data[i * c + j];
    return out;
  };
  const sumsOf = (v, dim) => {
    const mm = M();
    const [r, c] = mm.shape(v);
    return sums(mm.values(v), r, c, dim);
  };

  // sum(A, dim), as numpy.sum(A, axis).
  const sum = (v, dim) => {
    const s = sumsOf(v, dim);
    return reduce(v, dim, (l) => s[l]);
  };
  // prod(A, dim), as numpy.prod: each lane multiplied in order, from 1.
  const prod = (v, dim) => {
    const d = M().values(v);
    const { len, at } = lanes(v, dim);
    return reduce(v, dim, (l) => {
      let p = 1;
      for (let k = 0; k < len; k++) p *= d[at(l, k)];
      return p;
    });
  };
  // mean(A, dim), as numpy.mean: the sum divided by the count. An empty lane gives 0 / 0, NaN.
  const mean = (v, dim) => {
    const s = sumsOf(v, dim);
    const { len } = lanes(v, dim);
    return reduce(v, dim, (l) => s[l] / len);
  };
  // var(A, w, dim), as numpy.var(A, axis, ddof=1 - w): w = 0 divides by N - 1 (MATLAB's default), w = 1 by N.
  // NumPy's steps (numpy/_core/_methods.py, _var): the mean of each lane, then d = x - mean and d * d in a new
  // array of the same shape, then its sums in the same order as sum, divided by max(N - ddof, 0). One value is
  // divided by N, as MATLAB: var(5) is 0, where numpy.var(5, ddof=1) is 0 / 0, NaN.
  const variance = (v, w, dim) => {
    const mm = M();
    const [r, c] = mm.shape(v);
    const d = mm.values(v);
    const { len, at, count } = lanes(v, dim);
    const s = sums(d, r, c, dim);
    const sq = new Float64Array(d.length);
    for (let l = 0; l < count; l++) {
      const m = s[l] / len;
      for (let k = 0; k < len; k++) {
        const x = d[at(l, k)] - m;
        sq[at(l, k)] = x * x;
      }
    }
    const t = sums(sq, r, c, dim);
    const n = len === 1 ? 1 : Math.max(len - (1 - w), 0);
    return reduce(v, dim, (l) => t[l] / n);
  };
  const std = (v, w, dim) => M().map1(Math.sqrt, variance(v, w, dim));
  // var(A, w, dim, 'omitnan'), as numpy.nanvar (numpy/lib/_nanfunctions_impl.py): NaN counts as 0 in the sum of each
  // lane, the mean is that sum over the count of the other values, d = x - mean is 0 at each NaN, and the sum of
  // d * d is divided by that count less 1 - w. A lane with no other value gives NaN. One value is divided by 1, as
  // MATLAB: var([NaN 5], 'omitnan') is 0.
  const nanvariance = (v, w, dim) => {
    const mm = M();
    const [r, c] = mm.shape(v);
    const d = mm.values(v);
    const { len, at, count } = lanes(v, dim);
    const z = Float64Array.from(d, (x) => (Number.isNaN(x) ? 0 : x));
    const s = sums(z, r, c, dim);
    const kept = new Float64Array(count);
    const sq = new Float64Array(d.length);
    for (let l = 0; l < count; l++) {
      for (let k = 0; k < len; k++) if (!Number.isNaN(d[at(l, k)])) kept[l] += 1;
      const m = s[l] / kept[l];
      for (let k = 0; k < len; k++) {
        const p = at(l, k);
        const x = z[p] - m;
        sq[p] = Number.isNaN(d[p]) ? 0 : x * x;
      }
    }
    const t = sums(sq, r, c, dim);
    return reduce(v, dim, (l) => {
      const n = kept[l] === 1 ? 1 : kept[l] - (1 - w);
      return n <= 0 ? NaN : t[l] / n;
    });
  };

  // A lane in order: NaN last, and equal values (0 and -0 too) in the order they came, as
  // numpy.sort(kind='stable') and MATLAB's sort. With down, from the largest: NaN first, equal values still in the
  // order they came, as MATLAB's sort(A, 'descend'). Returns the places in the lane, from 0.
  const order = (d, len, at, l, down = false) => {
    const idx = Array.from({ length: len }, (_, k) => k);
    const way = down ? -1 : 1;
    return idx.sort((i, j) => {
      const x = d[at(l, i)];
      const y = d[at(l, j)];
      const nx = Number.isNaN(x);
      const ny = Number.isNaN(y);
      if (nx || ny) return way * (nx - ny);
      return way * (x < y ? -1 : x > y ? 1 : 0);
    });
  };
  // [B, I] = sort(A, dim), or sort(A, dim, 'descend') with down: B in order, I the places they came from, from 1.
  const sort = (v, dim, down = false) => {
    const d = M().values(v);
    const { len, at, count } = lanes(v, dim);
    const orders = Array.from({ length: count }, (_, l) => order(d, len, at, l, down));
    return [build(v, dim, len, (l, k) => d[at(l, orders[l][k])]), build(v, dim, len, (l, k) => orders[l][k] + 1)];
  };
  // [B, I] = sort(S, dim) of a string array, by the UTF-16 codes of each string, as MATLAB (a string that starts
  // another comes first). <missing> goes last, or first with down, as MATLAB's MissingPlacement 'auto'. Equal strings
  // keep their order.
  const ssort = (v, dim, down = false) => {
    const mm = M();
    const { len, at, count } = lanes(v, dim);
    const way = down ? -1 : 1;
    const cmp = (x, y) => {
      if (x === null || y === null) return way * ((x === null) - (y === null));
      return way * (x < y ? -1 : x > y ? 1 : 0);
    };
    const orders = Array.from({ length: count }, (_, l) => Array.from({ length: len }, (_, k) => k)
      .sort((i, j) => cmp(v.list[at(l, i)], v.list[at(l, j)])));
    const list = new Array(v.list.length);
    for (let l = 0; l < count; l++) for (let k = 0; k < len; k++) list[at(l, k)] = v.list[at(l, orders[l][k])];
    return [new mm.Str(v.rows, v.cols, list), build(new mm.Mat(v.rows, v.cols), dim, len, (l, k) => orders[l][k] + 1)];
  };

  // median(A, dim), as numpy.median (numpy/lib/_function_base_impl.py, _median): the mean of the middle value of
  // each lane in order, or of the two middle values. That mean is a sum from +0, so it is 0 + a, or (0 + a + b) / 2.
  // A zero median is therefore always +0, whatever the signs of the middle values. Any NaN gives NaN. An empty lane
  // gives NaN.
  // omit, for 'omitnan': numpy.median of the values of the lane that are not NaN, which is what numpy.nanmedian does with
  // one lane (_nanmedian1d). A lane with no other value gives NaN.
  const median = (v, dim, omit = false) => {
    const d = M().values(v);
    const { len, at } = lanes(v, dim);
    return reduce(v, dim, (l) => {
      if (omit) {
        const xs = [];
        for (let k = 0; k < len; k++) if (!Number.isNaN(d[at(l, k)])) xs.push(d[at(l, k)]);
        if (!xs.length) return NaN;
        xs.sort((x, y) => (x < y ? -1 : x > y ? 1 : 0));
        const h = Math.floor(xs.length / 2);
        return xs.length % 2 ? 0 + xs[h] : (0 + xs[h - 1] + xs[h]) / 2;
      }
      if (len === 0) return NaN;
      for (let k = 0; k < len; k++) if (Number.isNaN(d[at(l, k)])) return NaN;
      const o = order(d, len, at, l);
      const h = Math.floor(len / 2);
      if (len % 2) return 0 + d[at(l, o[h])];
      return (0 + d[at(l, o[h - 1])] + d[at(l, o[h])]) / 2;
    });
  };

  // cumsum(A, dim) and cumprod(A, dim), as numpy.cumsum and numpy.cumprod: the first value as it is, then each next
  // one added (or multiplied) in order.
  const cumulative = (f) => (v, dim) => {
    const d = M().values(v);
    const { len, at, count } = lanes(v, dim);
    const runs = Array.from({ length: count }, (_, l) => {
      const out = new Float64Array(len);
      for (let k = 0; k < len; k++) out[k] = k ? f(out[k - 1], d[at(l, k)]) : d[at(l, k)];
      return out;
    });
    return build(v, dim, len, (l, k) => runs[l][k]);
  };
  const cumsum = cumulative((a, b) => a + b);
  const cumprod = cumulative((a, b) => a * b);
  // cummax and cummin, as numpy.fmax.accumulate and numpy.fmin.accumulate: a NaN gives way to a number, as in max. Of 0 and
  // -0, which are equal, the first one stays, as in max. NumPy keeps either: the sign depends on the length of the lane.
  const cummax = cumulative((a, b) => fmax(a, b));
  const cummin = cumulative((a, b) => fmin(a, b));

  // numpy.fmax and numpy.fmin (numpy/_core/src/umath/loops_minmax.dispatch.c.src, scalar_maxp/scalar_minp): a NaN
  // gives way to a number, and on a tie the first value stays. MATLAB's max and min leave NaN out the same way.
  const keepsMax = (a, b) => a >= b || Number.isNaN(b);
  const keepsMin = (a, b) => a <= b || Number.isNaN(b);
  const fmax = (a, b) => (keepsMax(a, b) ? a : b);
  const fmin = (a, b) => (keepsMin(a, b) ? a : b);
  // [M, I] = max(A, [], dim) and min: fmax (fmin) over each lane in order, so a tie keeps the first value, as
  // MATLAB's index does. I is the place of M in the lane, from 1. A lane of NaN gives NaN, with I = 1, as MATLAB.
  // numpy.nanmax gives the same values, but on a tie of 0 and -0 its SIMD code may keep either sign. numpy.nanargmax
  // puts -Inf where NaN was, so in [NaN, -Inf] it gives the NaN's place. AUDIT.md lists both. An empty lane gives an empty result: A keeps its size, as MATLAB.
  const extreme = (keeps) => (v, dim) => {
    const mm = M();
    const d = mm.values(v);
    const { len, at, count } = lanes(v, dim);
    if (len === 0) return [mm.tidy(new mm.Mat(...mm.shape(v))), mm.tidy(new mm.Mat(...mm.shape(v)))];
    const best = new Float64Array(count);
    const where = new Float64Array(count);
    for (let l = 0; l < count; l++) {
      let m = d[at(l, 0)];
      let p = 0;
      for (let k = 1; k < len; k++) {
        const x = d[at(l, k)];
        if (!keeps(m, x)) { m = x; p = k; }
      }
      best[l] = m;
      where[l] = p + 1;
    }
    return [reduce(v, dim, (l) => best[l]), reduce(v, dim, (l) => where[l])];
  };
  const max = extreme(keepsMax);
  const min = extreme(keepsMin);

  // any(A, dim) and all(A, dim): 1 if any (every) value of the lane is not 0, else 0. any leaves NaN out, as MATLAB:
  // any(NaN) is 0, where numpy.any(nan) is True. For all, NaN is not 0. An empty lane: any is 0, all is 1.
  const any = (v, dim) => {
    const d = M().values(v);
    const { len, at } = lanes(v, dim);
    return reduce(v, dim, (l) => {
      for (let k = 0; k < len; k++) if (d[at(l, k)] !== 0 && d[at(l, k)] === d[at(l, k)]) return 1;
      return 0;
    });
  };
  const all = (v, dim) => {
    const d = M().values(v);
    const { len, at } = lanes(v, dim);
    return reduce(v, dim, (l) => {
      for (let k = 0; k < len; k++) if (d[at(l, k)] === 0) return 0;
      return 1;
    });
  };

  // diff(A, n, dim): n times, each value minus the one before it, as numpy.diff(A, n, axis). Each pass makes the lanes
  // one value shorter, down to none.
  const diff = (v, n, dim) => {
    let out = v;
    for (let p = 0; p < n; p++) {
      const d = M().values(out);
      const { len, at } = lanes(out, dim);
      if (len === 0) break;
      out = build(out, dim, len - 1, (l, k) => d[at(l, k + 1)] - d[at(l, k)]);
    }
    return out;
  };

  // trapz(Y, dim), trapz(X, Y, dim): the trapezoid rule along each lane, as numpy.trapezoid(Y, x, axis)
  // (numpy/lib/_function_base_impl.py): d * (y[k + 1] + y[k]) / 2.0 in a new array, then its sum along dim, in the
  // order of sum. d is 1 (no X), the number X, or each step of X: a vector as long as the lanes, or a matrix of the
  // size of Y, whose steps are taken along dim.
  const trapz = (y, dim, x) => {
    const { t, tr, tc } = pieces(y, dim, x);
    const s = sums(t, tr, tc, dim);
    return reduce(y, dim, (l) => s[l]);
  };
  // The step of X between values k and k + 1 of lane l: 1 with no X, the number X, or a difference of X.
  const stepOf = (x, at) => (l, k) => {
    const mm = M();
    if (x === undefined) return 1;
    if (!mm.isMat(x)) return x;
    if (mm.isVector(x)) return x.data[k + 1] - x.data[k];
    return x.data[at(l, k + 1)] - x.data[at(l, k)];
  };
  // The trapezoids of each lane of a real Y, as numpy.trapezoid makes them: d * (y[k + 1] + y[k]) / 2.0, in a tr×tc
  // array whose lanes along dim are one value shorter than Y's. trapz sums them, cumtrapz adds them up in order.
  const pieces = (y, dim, x) => {
    const mm = M();
    const [r, c] = mm.shape(y);
    const d = mm.values(y);
    const { len, at, count } = lanes(y, dim);
    const n = Math.max(len - 1, 0);
    const step = stepOf(x, at);
    const tr = dim === 1 ? n : r;
    const tc = dim === 1 ? c : n;
    const t = new Float64Array(tr * tc);
    for (let l = 0; l < count; l++) {
      for (let k = 0; k < n; k++) {
        t[dim === 1 ? k * tc + l : l * tc + k] = (step(l, k) * (d[at(l, k + 1)] + d[at(l, k)])) / 2;
      }
    }
    return { t, tr, tc };
  };
  // cumtrapz(Y, dim), cumtrapz(X, Y, dim): the running trapezoid rule, the same size as Y, from 0. These are the steps
  // of SciPy's cumulative_trapezoid with initial=0 (scipy/integrate/_quadrature.py), on NumPy: the trapezoids of
  // trapz, then numpy.cumsum along dim (each one added in order to the last), after a +0.
  const cumtrapz = (y, dim, x) => {
    const { t, tr, tc } = pieces(y, dim, x);
    const { at } = lanes(new (M().Mat)(tr, tc), dim);
    const { len } = lanes(y, dim);
    // build goes through each lane in order, so run is the sum so far of the lane.
    let run = 0;
    return build(y, dim, len, (l, k) => {
      if (k === 0) return 0;
      run = k === 1 ? t[at(l, 0)] : run + t[at(l, k - 1)];
      return run;
    });
  };

  // find(X): the places of the values that are not 0, counting down the columns from 1, as MATLAB. NaN is not 0.
  // A row gives a row; any other value a column. One value that is 0 gives 0×0, as MATLAB. limit: at most that many,
  // the first ones. Returns [k, rows, cols, values], each of the same shape.
  // last: the last ones instead, still in order, as find(X, n, 'last').
  const find = (v, limit = Infinity, last = false) => {
    const mm = M();
    const [r, c] = mm.shape(v);
    const f = mm.valuesF(v);
    let at = [];
    for (let p = 0; p < f.length && (last || at.length < limit); p++) if (f[p] !== 0) at.push(p);
    if (last && at.length > limit) at = at.slice(at.length - limit);
    const make = (g) => {
      const data = Float64Array.from(at, g);
      if ((r === 0 && c === 0) || (r === 1 && c === 1 && !at.length)) return mm.empty();
      return mm.tidy(r === 1 ? new mm.Mat(1, data.length, data) : new mm.Mat(data.length, 1, data));
    };
    return [make((p) => p + 1), make((p) => (p % r) + 1), make((p) => Math.floor(p / r) + 1), make((p) => f[p])];
  };

  // ----- complex values: sum, prod, mean, cumsum, cumprod and diff -----
  // Complex pairwise summation, as NumPy's CDOUBLE_pairwise_sum (loops_utils.h.src): the same steps as pairwise, with
  // the real and imaginary parts summed side by side. Counted in values: under 4 one by one; up to 64 in 4 running
  // sums of each part, joined as (r0 + r1) + (r2 + r3); past 64 the two halves, the first a multiple of 4 values.
  const cpairwise = (re, im, s, n, step) => {
    if (n < 4) {
      let rr = -0;
      let ri = -0;
      for (let k = 0; k < n; k++) {
        rr += re[s + k * step];
        ri += im[s + k * step];
      }
      return [rr, ri];
    }
    if (n <= 64) {
      const r = [];
      const q = [];
      for (let j = 0; j < 4; j++) {
        r[j] = re[s + j * step];
        q[j] = im[s + j * step];
      }
      let k = 4;
      for (; k < n - (n % 4); k += 4) {
        for (let j = 0; j < 4; j++) {
          r[j] += re[s + (k + j) * step];
          q[j] += im[s + (k + j) * step];
        }
      }
      let rr = (r[0] + r[1]) + (r[2] + r[3]);
      let ri = (q[0] + q[1]) + (q[2] + q[3]);
      for (; k < n; k++) {
        rr += re[s + k * step];
        ri += im[s + k * step];
      }
      return [rr, ri];
    }
    // NumPy halves the count of doubles, 2n, and cuts at a multiple of 8 doubles.
    let half = n;
    half -= half % 8;
    half /= 2;
    const [a, b] = cpairwise(re, im, s, half, step);
    const [c, d] = cpairwise(re, im, s + half * step, n - half, step);
    return [a + c, b + d];
  };
  // The sums of each lane of a complex r×c matrix, as numpy.sum(a, axis): the order of sums, as for real values.
  const csums = (re, im, r, c, dim) => {
    const outRe = new Float64Array(dim === 2 ? r : c);
    const outIm = new Float64Array(dim === 2 ? r : c);
    if (dim === 2 || c === 1) {
      const lanesN = dim === 2 ? r : 1;
      for (let i = 0; i < lanesN; i++) {
        const [a, b] = cpairwise(re, im, dim === 2 ? i * c : 0, dim === 2 ? c : r, 1);
        outRe[i] = 0 + a;
        outIm[i] = 0 + b;
      }
      return [outRe, outIm];
    }
    for (let i = 0; i < r; i++) {
      for (let j = 0; j < c; j++) {
        outRe[j] += re[i * c + j];
        outIm[j] += im[i * c + j];
      }
    }
    return [outRe, outIm];
  };
  // A complex matrix with lanes of n values along dim, from f(l, k), which gives [re, im].
  const cbuild = (v, dim, n, f) => {
    const mm = M();
    const [r, c] = mm.shape(v);
    const rows = dim === 1 ? n : r;
    const cols = dim === 1 ? c : n;
    const out = mm.cplx(rows, cols, new Float64Array(rows * cols), new Float64Array(rows * cols));
    const count = dim === 1 ? c : r;
    for (let l = 0; l < count; l++) {
      for (let k = 0; k < n; k++) {
        const at = dim === 1 ? k * cols + l : l * cols + k;
        [out.data[at], out.imag[at]] = f(l, k);
      }
    }
    return mm.narrow(out);
  };
  // sum, prod, mean, cumsum, cumprod and diff of a complex value, as NumPy on complex128. prod starts from 1 + 0i and
  // cumprod from the first value of each lane. They multiply as NumPy's loops do: with fma (complex.js mul) where NumPy's vector loop
  // runs, which is prod down the columns of a matrix with more than one column, and cumprod of two values. Anywhere
  // else NumPy's scalar loop runs, with plain products (mulPlain).
  const complexOf = (name, v, dim, n = 1) => {
    const mm = M();
    const C = A.complex;
    const [r, c] = mm.shape(v);
    const re = mm.values(v);
    const im = mm.imagOf(v);
    const { len, at } = lanes(v, dim);
    if (name === 'sum' || name === 'mean') {
      const [sr, si] = csums(re, im, r, c, dim);
      // The mean of a sum with a part that is not finite: each part over the count, as MATLAB (arithmetic.js, lined).
      const over = A.arithmetic.lined('div', C.div);
      return cbuild(v, dim, 1, (l) => (name === 'sum' ? [sr[l], si[l]] : over(sr[l], si[l], len, 0)));
    }
    if (name === 'prod') {
      return cbuild(v, dim, 1, (l) => {
        // From 1 + 0i, as NumPy: so NaN in one part spreads to both, and -0 can become +0.
        let p = [1, 0];
        // A product with a part that is not finite follows MATLAB's rule (arithmetic.js, lined): prod([1i Inf]) is Inf i.
        const mul = A.arithmetic.lined('mul', dim === 1 && c > 1 ? C.mul : C.mulPlain);
        for (let k = 0; k < len; k++) p = mul(p[0], p[1], re[at(l, k)], im[at(l, k)]);
        return p;
      });
    }
    if (name === 'cumsum' || name === 'cumprod') {
      const step = name === 'cumsum' ? C.add : A.arithmetic.lined('mul', len === 2 ? C.mul : C.mulPlain);
      const runs = [];
      return cbuild(v, dim, len, (l, k) => {
        const x = [re[at(l, k)], im[at(l, k)]];
        runs[l] = k === 0 ? x : step(runs[l][0], runs[l][1], x[0], x[1]);
        return runs[l];
      });
    }
    // diff, n times: each step subtracts both parts.
    let out = mm.toComplex(v);
    for (let p = 0; p < n; p++) {
      const { len: m, at: pos } = lanes(out, dim);
      if (m === 0) break;
      const xr = out.data;
      const xi = out.imag;
      const next = cbuild(out, dim, m - 1, (l, k) => [xr[pos(l, k + 1)] - xr[pos(l, k)], xi[pos(l, k + 1)] - xi[pos(l, k)]]);
      out = mm.toComplex(next);
    }
    return mm.narrow(out);
  };

  // Complex values in MATLAB's order: by abs, then by angle in (-pi, pi]. A value with NaN in either part is NaN, as
  // isnan says: max and min leave it out, and sort puts it last. cmp gives -1, 0 or 1 for two places of v.
  const ckeys = (v) => {
    const mm = M();
    const re = mm.values(v);
    const im = mm.imagOf(v);
    const n = re.length;
    const size = new Float64Array(n);
    const turn = new Float64Array(n);
    const bad = new Uint8Array(n);
    for (let k = 0; k < n; k++) {
      bad[k] = Number.isNaN(re[k]) || Number.isNaN(im[k]) ? 1 : 0;
      size[k] = A.complex.abs(re[k], im[k]);
      turn[k] = A.complex.angle(re[k], im[k]);
    }
    const cmp = (p, q) => {
      if (bad[p] || bad[q]) return bad[p] - bad[q];
      if (size[p] !== size[q]) return size[p] < size[q] ? -1 : 1;
      return turn[p] < turn[q] ? -1 : turn[p] > turn[q] ? 1 : 0;
    };
    return { re, im, bad, cmp };
  };
  // [B, I] = sort(Z, dim) of a complex Z: a stable sort in that order. With down, the order turned around: NaN
  // first, then from the largest; equal values keep their order.
  const csort = (v, dim, down = false) => {
    const { re, im, cmp } = ckeys(v);
    const { len, at, count } = lanes(v, dim);
    const way = down ? -1 : 1;
    const orders = Array.from({ length: count }, (_, l) => Array.from({ length: len }, (_, k) => k)
      .sort((i, j) => way * cmp(at(l, i), at(l, j))));
    return [cbuild(v, dim, len, (l, k) => [re[at(l, orders[l][k])], im[at(l, orders[l][k])]]),
      build(v, dim, len, (l, k) => orders[l][k] + 1)];
  };
  // [M, I] = max(Z, [], dim) and min of a complex Z: the first place that holds the largest (smallest) value. A lane
  // of NaN gives its first value, with I = 1.
  const cextreme = (sign) => (v, dim) => {
    const { re, im, bad, cmp } = ckeys(v);
    const { len, at, count } = lanes(v, dim);
    const best = new Float64Array(count);
    const where = new Float64Array(count);
    for (let l = 0; l < count; l++) {
      let p = at(l, 0);
      let place = 0;
      for (let k = 1; k < len; k++) {
        const q = at(l, k);
        if (bad[p] ? !bad[q] : !bad[q] && sign * cmp(q, p) > 0) {
          p = q;
          place = k;
        }
      }
      best[l] = p;
      where[l] = place + 1;
    }
    return [cbuild(v, dim, 1, (l) => [re[best[l]], im[best[l]]]), reduce(v, dim, (l) => where[l])];
  };
  // max(X, Y) and min(X, Y) on a pair a + bi and c + di, in the same order: NaN gives way, a tie keeps X.
  const cpick = (sign) => (a, b, c, d) => {
    const badX = Number.isNaN(a) || Number.isNaN(b);
    const badY = Number.isNaN(c) || Number.isNaN(d);
    if (badX || badY) return badX && !badY ? [c, d] : [a, b];
    const sx = A.complex.abs(a, b);
    const sy = A.complex.abs(c, d);
    const tx = A.complex.angle(a, b);
    const ty = A.complex.angle(c, d);
    const t = sx !== sy ? (sx < sy ? -1 : 1) : tx < ty ? -1 : tx > ty ? 1 : 0;
    return sign * t >= 0 ? [a, b] : [c, d];
  };

  // var(Z, w, dim) of a complex Z, as numpy.var (_var): the complex mean of each lane (its sum over N + 0i), then
  // d = z - mean, then re(d)² + im(d)², each square rounded and then added, as NumPy squares both parts in place and
  // adds them. Those real values are summed in the order of sum and divided by max(N - (1 - w), 0), or by N when N
  // is 1, as MATLAB. The result is real.
  const cvariance = (v, w, dim) => {
    const mm = M();
    const [r, c] = mm.shape(v);
    const re = mm.values(v);
    const im = mm.imagOf(v);
    const { len, at, count } = lanes(v, dim);
    const [sr, si] = csums(re, im, r, c, dim);
    const sq = new Float64Array(re.length);
    for (let l = 0; l < count; l++) {
      const [mr, mi] = A.complex.div(sr[l], si[l], len, 0);
      for (let k = 0; k < len; k++) {
        const p = at(l, k);
        const x = re[p] - mr;
        const y = im[p] - mi;
        sq[p] = x * x + y * y;
      }
    }
    const t = sums(sq, r, c, dim);
    const n = len === 1 ? 1 : Math.max(len - (1 - w), 0);
    return reduce(v, dim, (l) => t[l] / n);
  };
  // var(Z, w, dim, 'omitnan') of a complex Z, as numpy.nanvar: a value with a NaN part counts as 0 in the complex sum
  // of its lane and is left out of the count, and its square is 0. NumPy takes the square as the real part of
  // d * conj(d), a complex product, where numpy.var squares each part: so it is fma(x, x, y * y), as in complex.js mul.
  const cnanvariance = (v, w, dim) => {
    const mm = M();
    const [r, c] = mm.shape(v);
    const [re0, im0] = [mm.values(v), mm.imagOf(v)];
    const out = (p) => Number.isNaN(re0[p]) || Number.isNaN(im0[p]);
    const re = Float64Array.from(re0, (x, p) => (out(p) ? 0 : x));
    const im = Float64Array.from(im0, (x, p) => (out(p) ? 0 : x));
    const { len, at, count } = lanes(v, dim);
    const [sr, si] = csums(re, im, r, c, dim);
    const kept = new Float64Array(count);
    const sq = new Float64Array(re.length);
    for (let l = 0; l < count; l++) {
      for (let k = 0; k < len; k++) if (!out(at(l, k))) kept[l] += 1;
      const [mr, mi] = A.complex.div(sr[l], si[l], kept[l], 0);
      for (let k = 0; k < len; k++) {
        const p = at(l, k);
        if (out(p)) continue;
        const x = re[p] - mr;
        const y = im[p] - mi;
        sq[p] = A.complex.fma(x, x, y * y);
      }
    }
    const t = sums(sq, r, c, dim);
    return reduce(v, dim, (l) => {
      const n = kept[l] === 1 ? 1 : kept[l] - (1 - w);
      return n <= 0 ? NaN : t[l] / n;
    });
  };
  // The mean that var and std take, [~, m] = var(A): numpy.mean, or numpy.nanmean with 'omitnan'.
  const laneMean = (v, dim, omit) => {
    const mm = M();
    const [r, c] = mm.shape(v);
    const [re0, im0] = [mm.values(v), mm.imagOf(v)];
    const out = (p) => omit && (Number.isNaN(re0[p]) || Number.isNaN(im0[p]));
    const re = Float64Array.from(re0, (x, p) => (out(p) ? 0 : x));
    const im = Float64Array.from(im0, (x, p) => (out(p) ? 0 : x));
    const { len, at, count } = lanes(v, dim);
    const kept = Array.from({ length: count }, (_, l) => { let n = 0; for (let k = 0; k < len; k++) if (!out(at(l, k))) n += 1; return n; });
    const size = dim === 1 ? [1, c] : [r, 1];
    if (!mm.isComplex(v)) return mm.tidy(new mm.Mat(...size, sums(re, r, c, dim).map((x, l) => x / kept[l])));
    const [sr, si] = csums(re, im, r, c, dim);
    for (let l = 0; l < count; l++) [sr[l], si[l]] = A.complex.div(sr[l], si[l], kept[l], 0);
    return mm.narrow(mm.cplx(...size, sr, si));
  };
  // var(A, w, dim) with a vector w, one weight for each value of a lane: [variance, mean]. m = sum(w x) / sum(w), as
  // numpy.average, then sum(w |x - m|^2) / sum(w), each sum in the order of sum. The parts of a complex value go one by
  // one. w is first scaled by a power of 2 to have its largest weight near 1, so no sum of weights overflows. With omit, a
  // NaN has the weight 0.
  const weighted = (v, w, dim, omit) => {
    const mm = M();
    const [r, c] = mm.shape(v);
    const parts = mm.isComplex(v) ? [mm.values(v), mm.imagOf(v)] : [mm.values(v)];
    const out = (p) => omit && parts.some((d) => Number.isNaN(d[p]));
    const { len, at, count } = lanes(v, dim);
    const top = w.reduce((x, y) => Math.max(x, y), 0);
    const e = top > 0 && top < Infinity ? -Math.floor(Math.log2(top)) : 0;
    const near = w.map((x) => x * 2 ** Math.floor(e / 2) * 2 ** (e - Math.floor(e / 2)));
    const W = new Float64Array(r * c);
    for (let l = 0; l < count; l++) for (let k = 0; k < len; k++) W[at(l, k)] = out(at(l, k)) ? 0 : near[k];
    const total = sums(W, r, c, dim);
    const X = parts.map((d) => Float64Array.from(d, (x, p) => (out(p) ? 0 : x)));
    const means = X.map((d) => sums(d.map((x, p) => x * W[p]), r, c, dim).map((s, l) => s / total[l]));
    const sq = new Float64Array(r * c);
    for (let l = 0; l < count; l++) {
      for (let k = 0; k < len; k++) {
        const p = at(l, k);
        const d = X.map((x, q) => x[p] - means[q][l]);
        sq[p] = d.reduce((s, x) => s + x * x, 0) * W[p];
      }
    }
    const size = dim === 1 ? [1, c] : [r, 1];
    const matrix = (d) => mm.tidy(new mm.Mat(...size, d));
    return [matrix(sums(sq, r, c, dim).map((s, l) => s / total[l])),
      means.length > 1 ? mm.narrow(mm.cplx(...size, ...means)) : matrix(means[0])];
  };
  // median(Z, dim) of a complex Z, as MATLAB: the middle value in MATLAB's order (abs, then angle), or the mean of the
  // two middle values. The mean is numpy.mean's: their sum, then a complex quotient by the count. A lane with NaN
  // gives NaN + 0i, as numpy.median puts np.nan in a complex result.
  // omit, for 'omitnan': the values with a NaN part are left out of the lane first.
  const cmedian = (v, dim, omit = false) => {
    const { re, im, bad, cmp } = ckeys(v);
    const { len, at } = lanes(v, dim);
    return cbuild(v, dim, 1, (l) => {
      const all = Array.from({ length: len }, (_, k) => k);
      const ks = omit ? all.filter((k) => !bad[at(l, k)]) : all;
      if (ks.length === 0 || ks.some((k) => bad[at(l, k)])) return [NaN, 0];
      const o = ks.sort((i, j) => cmp(at(l, i), at(l, j)));
      const h = Math.floor(o.length / 2);
      const mid = o.length % 2 ? [o[h]] : [o[h - 1], o[h]];
      const [sr, si] = cpairwise(Float64Array.from(mid, (k) => re[at(l, k)]), Float64Array.from(mid, (k) => im[at(l, k)]),
        0, mid.length, 1);
      return A.complex.div(0 + sr, 0 + si, mid.length, 0);
    });
  };
  // 1 where a complex value is not 0 (either part; NaN is not 0), as numpy.nonzero on complex128.
  const nonzero = (v) => {
    const mm = M();
    const [r, c] = mm.shape(v);
    const im = mm.imagOf(v);
    return new mm.Mat(r, c, Float64Array.from(mm.values(v), (x, q) => (x !== 0 || im[q] !== 0 ? 1 : 0)));
  };
  // [k, rows, cols, values] = find(Z) of a complex Z: the places of nonzero(Z), and the complex values there.
  const cfind = (v, limit = Infinity, last = false) => {
    const mm = M();
    const [r, c] = mm.shape(v);
    const re = mm.values(v);
    const im = mm.imagOf(v);
    const [k, rows, cols] = find(nonzero(v), limit, last);
    const at = (p) => ((p - 1) % r) * c + Math.floor((p - 1) / r);
    return [k, rows, cols, mm.cmap1((p) => [re[at(p)], im[at(p)]], k)];
  };
  // trapz of a complex Y: the trapezoids d * (y[k + 1] + y[k]) / 2 of numpy.trapezoid, each part on its own since d and
  // 2 are real, then the complex sums along dim. X is real.
  const ctrapz = (y, dim, x) => {
    const { tRe, tIm, tr, tc } = cpieces(y, dim, x);
    const [sr, si] = csums(tRe, tIm, tr, tc, dim);
    return cbuild(y, dim, 1, (l) => [sr[l], si[l]]);
  };
  // The trapezoids of a complex Y, as pieces does for a real one.
  const cpieces = (y, dim, x) => {
    const mm = M();
    const [r, c] = mm.shape(y);
    const re = mm.values(y);
    const im = mm.imagOf(y);
    const { len, at, count } = lanes(y, dim);
    const n = Math.max(len - 1, 0);
    const step = stepOf(x, at);
    const tr = dim === 1 ? n : r;
    const tc = dim === 1 ? c : n;
    const tRe = new Float64Array(tr * tc);
    const tIm = new Float64Array(tr * tc);
    for (let l = 0; l < count; l++) {
      for (let k = 0; k < n; k++) {
        const p = at(l, k + 1);
        const q = at(l, k);
        // The step is real: it multiplies each part, and so does the half. So trapz(Inf, [1 2i 3]) is Inf + Inf i,
        // as MATLAB, where the product with step + 0i has 0 * Inf = NaN.
        const t = dim === 1 ? k * tc + l : l * tc + k;
        tRe[t] = (step(l, k) * (re[p] + re[q])) / 2;
        tIm[t] = (step(l, k) * (im[p] + im[q])) / 2;
      }
    }
    return { tRe, tIm, tr, tc };
  };
  // cumtrapz of a complex Y: the trapezoids of ctrapz, then numpy.cumsum on complex128, which adds both parts in
  // order. It starts from 0 + 0i.
  const ccumtrapz = (y, dim, x) => {
    const { tRe, tIm, tr, tc } = cpieces(y, dim, x);
    const { at } = lanes(new (M().Mat)(tr, tc), dim);
    const { len } = lanes(y, dim);
    let run = [0, 0];
    return cbuild(y, dim, len, (l, k) => {
      if (k === 0) return [0, 0];
      const p = at(l, k - 1);
      run = k === 1 ? [tRe[p], tIm[p]] : [run[0] + tRe[p], run[1] + tIm[p]];
      return run;
    });
  };

  // ----- mode, unique, cov and corrcoef -----
  // [M, F, C] = mode(A, dim): the value that comes most often in each lane, how often, and a cell array with, for each
  // lane, the column of every value that comes as often as M, in order. Each NaN is a value of its own that comes
  // once, after the numbers, as MATLAB: mode([NaN NaN]) is NaN with F = 1, and C holds both.
  // On a tie the smallest value wins. 0 and -0 are one value, and M is the first of them in the lane. A lane with no
  // value gives NaN, with F = 0. NumPy has no mode: the reference is numpy.unique(lane, return_counts=True) with
  // numpy.argmax of the counts, which takes the first, so the smallest.
  const mode = (v, dim) => {
    const d = M().values(v);
    const { len, at, count } = lanes(v, dim);
    const best = new Float64Array(count);
    const freq = new Float64Array(count);
    const ties = Array.from({ length: count }, () => []);
    for (let l = 0; l < count; l++) {
      const ks = [];
      for (let k = 0; k < len; k++) ks.push(k);
      // Array.prototype.sort is stable, so equal values keep the order of the lane. NaN goes last.
      ks.sort((i, j) => {
        const x = d[at(l, i)];
        const y = d[at(l, j)];
        if (Number.isNaN(x) || Number.isNaN(y)) return (Number.isNaN(x) ? 1 : 0) - (Number.isNaN(y) ? 1 : 0);
        return x < y ? -1 : x > y ? 1 : 0;
      });
      best[l] = NaN;
      for (let i = 0; i < ks.length;) {
        let j = i + 1;
        while (j < ks.length && d[at(l, ks[j])] === d[at(l, ks[i])]) j++;
        if (j - i > freq[l]) {
          freq[l] = j - i;
          best[l] = d[at(l, ks[i])];
          ties[l] = [];
        }
        if (j - i === freq[l]) ties[l].push(d[at(l, ks[i])]);
        i = j;
      }
    }
    // A lane with no value has no ties: 1×0, as MATLAB.
    const each = ties.map((t) => (t.length ? M().tidy(new (M().Mat)(t.length, 1, Float64Array.from(t))) : new (M().Mat)(1, 0)));
    return [reduce(v, dim, (l) => best[l]), reduce(v, dim, (l) => freq[l]), new (M().Cell)(dim === 1 ? 1 : count, dim === 1 ? count : 1, each)];
  };

  // [C, ia, ic] = unique(A, ...): the values of A once each, so that C = A(ia) and A(:) = C(ic). With rows, the rows
  // of A once each, so that C = A(ia, :) and A = C(ic, :). C is in order, or with stable in the order of ia.
  // ia points at the first place of each value, or with last at its last place, so of 0 and -0 C keeps the one ia
  // points at. NaN is never equal to NaN, and <missing> never to <missing>: each one stays, last, as
  // MATLAB. Numbers go in numeric order, complex values by abs and then angle (as sort), strings by their UTF-16
  // codes; rows by their first column, then the next. C is a row when A is a row, 0×0 when A is 0×0, and a column
  // otherwise; ia and ic are columns.
  // The reference is numpy.unique(A(:), return_index=True, return_inverse=True, equal_nan=False) for real values,
  // whose sort is stable when it gives return_index, and numpy.lexsort for the others (tests/oracle.py unique_ref).
  const unique = (v, stable = false, { last = false, rows = false } = {}) => {
    const mm = M();
    const str = mm.isStr(v);
    const cpx = !str && mm.isComplex(v);
    const [r, c] = str ? [v.rows, v.cols] : mm.shape(v);
    const n = r * c;
    // Each value, by its place in the row-major data: an order and an equality.
    let cmp;
    let eq;
    if (str) {
      const L = v.list;
      cmp = (p, q) => (L[p] === null || L[q] === null ? (L[p] === null) - (L[q] === null) : L[p] < L[q] ? -1 : L[p] > L[q] ? 1 : 0);
      eq = (p, q) => L[p] !== null && L[p] === L[q];
    } else if (cpx) {
      const { re, im, cmp: by } = ckeys(v);
      // Every zero is equal, whatever its signs, so their angles must not part them.
      const zero = (p) => re[p] === 0 && im[p] === 0;
      cmp = (p, q) => (zero(p) && zero(q) ? 0 : by(p, q));
      eq = (p, q) => re[p] === re[q] && im[p] === im[q];
    } else {
      const f = mm.values(v);
      cmp = (p, q) => {
        const a = Number.isNaN(f[p]);
        const b = Number.isNaN(f[q]);
        return a || b ? a - b : f[p] < f[q] ? -1 : f[p] > f[q] ? 1 : 0;
      };
      eq = (p, q) => f[p] === f[q];
    }
    // The units: each value of A(:), in column order, or each row.
    const count = rows ? r : n;
    const width = rows ? c : 1;
    const at = rows ? (u, j) => u * c + j : (u) => (u % r) * c + Math.floor(u / r);
    const ucmp = (u, w) => {
      for (let j = 0; j < width; j++) {
        const d = cmp(at(u, j), at(w, j));
        if (d) return d;
      }
      return 0;
    };
    const ueq = (u, w) => {
      for (let j = 0; j < width; j++) if (!eq(at(u, j), at(w, j))) return false;
      return true;
    };
    const idx = Array.from({ length: count }, (_, u) => u).sort(ucmp);
    const first = [];
    const final = [];
    const group = new Array(count);
    idx.forEach((u, q) => {
      if (q === 0 || !ueq(idx[q - 1], u)) { first.push(u); final.push(u); }
      final[final.length - 1] = u;
      group[u] = first.length - 1;
    });
    const m = first.length;
    const order = first.map((_, g) => g);
    if (stable) order.sort((g, h) => (last ? final[g] - final[h] : first[g] - first[h]));
    const rank = new Array(m);
    order.forEach((g, q) => { rank[g] = q; });
    const chosen = order.map((g) => (last ? final[g] : first[g]));
    // C, from the chosen units, as a list of row-major places.
    // C is a row for a row, and a column for any other shape, 0 × 0 too, as MATLAB: unique([]) is 0 × 1.
    const [cr, cc] = rows ? [m, c] : r === 1 ? [1, m] : [m, 1];
    const from = rows ? Array.from({ length: m * c }, (_, k) => at(chosen[Math.floor(k / c)], k % c)) : chosen.map((u) => at(u, 0));
    let C;
    if (str) C = new mm.Str(cr, cc, from.map((p) => v.list[p]));
    else {
      const re = mm.values(v);
      const data = Float64Array.from(from, (p) => re[p]);
      C = cpx ? mm.narrow(mm.cplx(cr, cc, data, Float64Array.from(from, (p) => v.imag[p]))) : mm.tidy(new mm.Mat(cr, cc, data));
    }
    const ia = new mm.Mat(m, 1, Float64Array.from(chosen, (u) => u + 1));
    const ic = new mm.Mat(count, 1, Float64Array.from(group, (g) => rank[g] + 1));
    return [C, mm.tidy(ia), mm.tidy(ic)];
  };

  // cov of an n×p matrix X, one variable a column, as numpy.cov(X, rowvar=False, ddof=1 - w)
  // (numpy/lib/_function_base_impl.py, cov): the mean of each column, as numpy.mean along axis 0; X minus its means;
  // each pair of columns multiplied and summed; then the product by 1 / (n - 1 + w), not a quotient, as NumPy does.
  // With n - 1 + w <= 0 NumPy takes 1 / 0, so the result is NaN. One row is divided by 1, as MATLAB: cov(5) is 0. NumPy sends the sums of products to BLAS, whose last
  // bit depends on the machine; Alisti uses Dot2, as A * B does (decision 1). The result is p×p.
  const cov = (X, w) => {
    const mm = M();
    const [n, p] = mm.shape(X);
    const d = mm.values(X);
    const s = sums(d, n, p, 1);
    const cols = Array.from({ length: p }, (_, j) => Float64Array.from({ length: n }, (_, i) => d[i * p + j] - s[j] / n));
    let fact = n === 1 ? 1 : n - (1 - w);
    if (fact <= 0) fact = 0;
    const scale = 1 / fact;
    const out = new mm.Mat(p, p);
    for (let i = 0; i < p; i++) for (let j = 0; j < p; j++) out.data[i * p + j] = mm.dot2(cols[i], cols[j]) * scale;
    return mm.tidy(out);
  };
  // corrcoef of an n×p matrix X, as numpy.corrcoef(X, rowvar=False): c = cov(X), then each value divided by the
  // square root of c(i, i) and then of c(j, j), and kept in [-1, 1]. One variable gives c / c, as NumPy does when the
  // covariance is a single number. Then the diagonal is exactly 1 (NaN stays NaN), as MATLAB's corrcoef sets it: NumPy
  // can leave 0.9999999999999998 there, a rounding of c(i, i) / sqrt(c(i, i))^2.
  const corrcoef = (X) => {
    const mm = M();
    const c = cov(X, 0);
    if (!mm.isMat(c)) return c / c;
    const p = c.rows;
    const sd = Float64Array.from({ length: p }, (_, i) => Math.sqrt(c.data[i * p + i]));
    const out = new mm.Mat(p, p);
    for (let i = 0; i < p; i++) {
      for (let j = 0; j < p; j++) out.data[i * p + j] = Math.min(Math.max(c.data[i * p + j] / sd[i] / sd[j], -1), 1);
      // numpy.sign: 1, -1, 0 for either zero, or NaN.
      const x = out.data[i * p + i];
      out.data[i * p + i] = x > 0 ? 1 : x < 0 ? -1 : x === 0 ? 0 : x;
    }
    return mm.tidy(out);
  };

  // cov of a complex X, as MATLAB defines it: c(i, j) is the sum of conj(x_i) .* x_j over n - 1 + w, with x_i the column i
  // minus its mean. numpy.cov gives the conjugate of it. Each part of a sum is one Dot2, so the diagonal is real.
  const ccov = (X, w) => {
    const mm = M();
    const [n, p] = mm.shape(X);
    const mean = complexOf('mean', X, 1);
    const [re, im, mr, mi] = [mm.values(X), mm.imagOf(X), mm.values(mean), mm.imagOf(mean)];
    const cols = Array.from({ length: p }, (_, j) => Array.from({ length: n }, (_, i) => [re[i * p + j] - mr[j], im[i * p + j] - mi[j]]));
    const scale = 1 / (n === 1 ? 1 : Math.max(n - (1 - w), 0));
    const [outR, outI] = [new Float64Array(p * p), new Float64Array(p * p)];
    for (let i = 0; i < p; i++) {
      const flat = cols[i].flat();
      for (let j = 0; j < p; j++) {
        outR[i * p + j] = mm.dot2(flat, cols[j].flat()) * scale;
        outI[i * p + j] = mm.dot2(flat, cols[j].flatMap(([x, y]) => [y, -x])) * scale;
      }
    }
    return mm.narrow(mm.cplx(p, p, outR, outI));
  };
  // corrcoef of a complex X, with the steps of numpy.corrcoef: each part goes over both deviations and stays in [-1, 1].
  const ccorrcoef = (X) => {
    const mm = M();
    const c = ccov(X, 0);
    const p = mm.shape(X)[1];
    const [re, im] = [mm.values(c), mm.imagOf(c)];
    if (p === 1) return re[0] / re[0];
    const sd = Array.from({ length: p }, (_, i) => Math.sqrt(re[i * p + i]));
    const part = (d, diagonal) => Float64Array.from(d, (x, k) => {
      const [i, j] = [Math.floor(k / p), k % p];
      const v = Math.min(Math.max(x / sd[i] / sd[j], -1), 1);
      return i !== j ? v : diagonal && !Number.isNaN(v) ? Math.sign(v) : diagonal ? v : 0;
    });
    return mm.narrow(mm.cplx(p, p, part(re, true), part(im, false)));
  };
  // cov or corrcoef with rows left out when they hold NaN: 'all' keeps every row, 'complete' drops a row with any NaN, and
  // 'pairwise' drops, for each pair of columns, the rows with a NaN in one of the two.
  // [R, P, RL, RU] = corrcoef(X, ..., 'Alpha', a). P is the chance of an r at least this far from 0 when the two columns have no
  // relation, from Student's t with n - 2 degrees of freedom. RL and RU are the ends of the interval that holds the true value
  // with confidence 1 - a: Fisher's z = atanh(r), whose standard error is 1 / sqrt(n - 3). They need more than 3 rows.
  const tested = (R, X, how, alpha) => {
    const mm = M();
    const [n, p] = mm.shape(X);
    const d = mm.values(X);
    const full = (cols) => { let k = 0; for (let i = 0; i < n; i++) if (cols.every((j) => !Number.isNaN(d[i * p + j]))) k++; return k; };
    const all = Array.from({ length: p }, (_, j) => j);
    const whole = how === 'complete' ? full(all) : n;
    const r = mm.values(R);
    const out = [0, 1, 2].map(() => new Float64Array(p * p));
    const width = -A.special.erfinv(alpha - 1) * Math.SQRT2;
    for (let i = 0; i < p; i++) {
      for (let j = 0; j < p; j++) {
        const [k, v] = [i * p + j, r[i * p + j]];
        const rows = how === 'pairwise' ? full([i, j]) : whole;
        const z = 0.5 * Math.log((1 + v) / (1 - v));
        const around = rows > 3 ? width / Math.sqrt(rows - 3) : NaN;
        const t = v * Math.sqrt((rows - 2) / (1 - v * v));
        [out[0][k], out[1][k], out[2][k]] = i === j ? [v, v, v] : [rows > 2 ? 2 * A.stats.tcdf(-Math.abs(t), rows - 2, false) : v * NaN, A.special.tanh(z - around), A.special.tanh(z + around)];
      }
    }
    return out.map((list) => mm.tidy(new mm.Mat(p, p, list)));
  };
  const related = (name, X, w, how) => {
    const mm = M();
    // Y may lose its complex values with the rows left out: X says which way to go.
    const cx = mm.isComplex(X);
    const f = (Y) => (name === 'cov' ? (cx ? ccov : cov)(Y, w) : (cx ? ccorrcoef : corrcoef)(Y));
    if (how === 'all') return f(X);
    const [n, p] = mm.shape(X);
    const [re, im] = [mm.values(X), mm.imagOf(X)];
    const without = (cols) => {
      const rows = Array.from({ length: n }, (_, i) => i).filter((i) => cols.every((j) => !Number.isNaN(re[i * p + j]) && !Number.isNaN(im[i * p + j])));
      const pick = (d) => Float64Array.from(rows.flatMap((i) => cols.map((j) => d[i * p + j])));
      return f(cx ? mm.cplx(rows.length, cols.length, pick(re), pick(im)) : new mm.Mat(rows.length, cols.length, pick(re)));
    };
    if (how === 'complete') return without(Array.from({ length: p }, (_, j) => j));
    const [outR, outI] = [new Float64Array(p * p), new Float64Array(p * p)];
    for (let i = 0; i < p; i++) {
      const own = without([i]);
      outR[i * p + i] = mm.values(own)[0];
      outI[i * p + i] = mm.imagOf(own)[0];
      for (let j = i + 1; j < p; j++) {
        const c = without([i, j]);
        for (const [k, q] of [[i * p + j, 1], [j * p + i, 2]]) { outR[k] = mm.values(c)[q]; outI[k] = mm.imagOf(c)[q]; }
      }
    }
    return outI.some((x) => x !== 0) ? mm.narrow(mm.cplx(p, p, outR, outI)) : mm.tidy(new mm.Mat(p, p, outR));
  };

  // The place of each value of v in MATLAB's order of all of them, from 0, as a matrix of doubles. Equal values get the same
  // number, and NaN and <missing> give NaN. method: 'abs' goes by absolute value and then by angle, 'real' by the real part
  // and then by the imaginary part. 'auto' is 'abs' for complex values and 'real' for the others.
  const ranks = (v, method = 'auto') => {
    const mm = M();
    const [r, c] = mm.shape(v);
    const n = r * c;
    const order = (x, y) => (x < y ? -1 : x > y ? 1 : 0);
    let cmp;
    let gone;
    if (mm.isComplex(v) && method !== 'real') {
      const keys = ckeys(v);
      ({ cmp } = keys);
      gone = (k) => keys.bad[k] === 1;
    } else {
      const list = mm.isStr(v) || mm.isTyped(v) ? v.list : mm.values(v);
      const im = mm.isComplex(v) ? mm.imagOf(v) : null;
      const size = method === 'abs' ? Array.from(list, (x) => (x < 0 ? -x : x)) : list;
      cmp = (p, q) => order(size[p], size[q]) || (im ? order(im[p], im[q]) : method === 'abs' ? (list[p] < 0) - (list[q] < 0) : 0);
      gone = (k) => list[k] === null || list[k] !== list[k] || (im !== null && im[k] !== im[k]);
    }
    const places = Array.from({ length: n }, (_, k) => k).filter((k) => !gone(k)).sort(cmp);
    const out = new Float64Array(n).fill(NaN);
    places.forEach((k, i) => { out[k] = i && cmp(places[i - 1], k) === 0 ? out[places[i - 1]] : i; });
    return new mm.Mat(r, c, out);
  };

  A.data = {
    firstDim, ranks, pairwise, sums, sum, prod, mean, variance, std, median, sort, ssort, cumsum, cumprod, cummax, cummin, fmax, fmin, max, min, any,
    all, diff, trapz, find, cpairwise, complexOf, csort, cmax: cextreme(1), cmin: cextreme(-1), cfmax: cpick(1),
    cfmin: cpick(-1), cvariance, cmedian, laneMean, weighted, nanvariance, cnanvariance, nonzero, cfind, ctrapz, cumtrapz, ccumtrapz, mode, unique, cov, corrcoef, related, tested,
  };
})(globalThis.Alisti = globalThis.Alisti || {});
