/*
  Alisti Statistics

  Copyright (c) 2026, Augusto Damasceno.
  All rights reserved.

  SPDX-License-Identifier: BSD-2-Clause
*/
/* Statistics with MATLAB's names and call forms: quantiles, shape of a sample, moving mean, z-scores and distributions (normal,
 * Student's t, binomial, Poisson). Needs matrix.js, data.js and special.js.
 * Tests: alisti/tests/stats.test.js and test_stats.py. Quantiles, means and z-scores must be NumPy's, bit for bit. NumPy has no
 * distributions, so they are checked against the exact value.
 *
 * - quantile and prctile: the sorted values stand at (k - 0.5) / n, with straight lines between them. This is
 *   method='hazen' of numpy.quantile. quantile, prctile, iqr, skewness and kurtosis leave NaN out, as MATLAB.
 * - normpdf, normcdf: the rounding error of (x - mu) / sigma is kept and corrected at the end, or it would grow with its square.
 * - norminv: algorithm AS 241 (Wichura, 1988), then one Newton step on normcdf.
 * - tcdf: the incomplete beta function, by its series near 0 and by a continued fraction in the tails (DLMF 8.17 and Didonato and Morris, 1992).
 * - binopdf, poisspdf: C. Loader, Fast and accurate computation of binomial probabilities, 2000. */
(function (A) {
  'use strict';
  const M = () => A.matrix;
  const FUNCTIONS = {
    quantile: [2, 3], prctile: [2, 3], iqr: [1, 2], skewness: [1, 3], kurtosis: [1, 3], movmean: [2, 7], zscore: [1, 3],
    normpdf: [1, 3], normcdf: [1, 4], norminv: [1, 3], tcdf: [2, 3], binopdf: [3, 3], poisspdf: [2, 2],
  };
  const OUTPUTS = { zscore: 3 };
  const DISTRIBUTIONS = new Set(['normpdf', 'normcdf', 'norminv', 'tcdf', 'binopdf', 'poisspdf']);

  // ----- Exact sums and products: the result and its rounding error -----
  const plus = (a, b) => {
    const s = a + b;
    const t = s - a;
    return [s, (a - (s - t)) + (b - t)];
  };
  // Dekker's product.
  const times = (a, b) => {
    const p = a * b;
    // Past 2^990 the cut itself would overflow. There the error comes from the product of the halves 2^-60 a and b.
    if (Math.abs(a) > 2 ** 990 || Math.abs(b) > 2 ** 990) {
      const [fa, fb] = [Math.abs(a) > 2 ** 990 ? 2 ** -60 : 1, Math.abs(b) > 2 ** 990 ? 2 ** -60 : 1];
      return [p, Number.isFinite(p) ? times(a * fa, b * fb)[1] / fa / fb : 0];
    }
    const cut = (x) => { const t = 134217729 * x; const h = t - (t - x); return [h, x - h]; };
    const [ah, al] = cut(a);
    const [bh, bl] = cut(b);
    return [p, ((ah * bh - p) + ah * bl + al * bh) + al * bl];
  };
  // An error past the range of the doubles says nothing.
  const sound = (e) => (Number.isFinite(e) ? e : 0);

  // ----- Normal distribution -----
  const HALF = [Math.SQRT1_2, -4.8336466567264565e-17]; // 1 / sqrt(2) in two parts
  const ROOT = Math.sqrt(2 * Math.PI);
  // z = (x - mu) / sigma and what it lost to rounding.
  const standard = (x, mu, sigma) => {
    const [d, e] = plus(x, -mu);
    const z = d / sigma;
    const [p, pe] = times(z, sigma);
    return [z, sound(((d - p) - pe + sound(e)) / sigma)];
  };
  // exp(-z^2 / 2), with the square taken in two parts.
  const bell = (z) => {
    const h = Math.fround(z);
    return Math.abs(z) > 40 ? 0 : Math.exp((-h * h) / 2) * Math.exp(((h - z) * (h + z)) / 2);
  };
  const density = (z, dz) => (Math.abs(z) > 40 ? 0 : (bell(z) / ROOT) * (1 - z * dz));
  // The probability below z + dz.
  const below = (z, dz) => {
    if (Math.abs(z) > 40) return z < 0 ? 0 : 1;
    const [t, e] = times(-z, HALF[0]);
    const dt = e - z * HALF[1] - dz * HALF[0];
    return A.special.erfc(t) / 2 - (dt * bell(z)) / Math.sqrt(Math.PI);
  };
  const normpdf = (x, mu, sigma) => {
    if (Number.isNaN(x) || Number.isNaN(mu) || !(sigma > 0) || (x === mu && Math.abs(x) === Infinity)) return NaN;
    if ([x, mu, sigma].some((v) => Math.abs(v) === Infinity)) return 0;
    return density(...standard(x, mu, sigma)) / sigma;
  };
  const normcdf = (x, mu, sigma, upper) => {
    if (Number.isNaN(x) || Number.isNaN(mu) || Number.isNaN(sigma) || sigma < 0) return NaN;
    // With sigma 0 the whole distribution is at mu.
    if (sigma === 0) return (x < mu) === upper ? 1 : 0;
    if (x === mu) return Math.abs(x) === Infinity ? NaN : 0.5;
    if (Math.abs(mu) === Infinity) return (mu < 0) !== upper ? 1 : 0;
    const [z, dz] = Math.abs(x) === Infinity ? [x, 0] : standard(x, mu, sigma);
    return upper ? below(-z, -dz) : below(z, dz);
  };
  // The z with probability p below it.
  const inverse = (p) => {
    if (!(p >= 0 && p <= 1)) return NaN;
    if (p === 0 || p === 1) return p ? Infinity : -Infinity;
    if (p >= 0.25 && p <= 0.75) return Math.SQRT2 * A.special.erfinv(2 * p - 1);
    if (p > 0.5) return -inverse(1 - p); // 1 - p is exact
    const z = A.special.wichura(p);
    // Below 1e-290 the density is too small for the step.
    return p < 1e-290 ? z : z - (below(z, 0) - p) / density(z, 0);
  };
  const norminv = (p, mu, sigma) => (sigma > 0 ? mu + sigma * inverse(p) : NaN);

  // ----- Student's t -----
  // gamma(a + 1/2) / gamma(a).
  const RATIO = [1, -1 / 8, 1 / 128, 5 / 1024, -21 / 32768, -399 / 262144, 869 / 4194304, 39325 / 33554432];
  const ratio = (a) => {
    if (a < 100) return A.special.gamma(a + 0.5) / A.special.gamma(a);
    let s = 0;
    for (let k = RATIO.length - 1; k >= 0; k--) s = s / a + RATIO[k];
    return Math.sqrt(a) * s;
  };
  // The probability past |t| on one side, or between 0 and |t|: [value, true for the first].
  const side = (t, nu) => {
    const a = nu / 2;
    const u = t / Math.sqrt(nu);
    // x = nu / (nu + t^2) and y = 1 - x. x^a = exp(-a log(1 + t^2 / nu)).
    // When t^2 is past the largest double (t above 1.3e154, with a nu above 1e292), the same values from u^2 = t^2 / nu.
    const far = !Number.isFinite(t * t);
    const w = u * u;
    const log = u > 1e8 ? 2 * Math.log(u) : far ? Math.log1p(w) : Math.log1p((t * t) / nu);
    const x = u > 1e8 ? 1 / u / u : far ? 1 / (1 + w) : nu / (nu + t * t);
    const y = u > 1e8 ? 1 : far ? w / (1 + w) : (t * t) / (nu + t * t);
    const rootY = u > 1e8 ? 1 : far ? u / Math.sqrt(1 + w) : t / Math.sqrt(nu + t * t);
    const front = (ratio(a) / Math.sqrt(Math.PI)) * Math.exp(-a * log) * rootY;
    if (x >= (a + 1) / (a + 2.5)) {
      let sum = 1;
      let term = 1;
      for (let k = 0; term > sum * 1e-17; k++) {
        term *= ((a + 0.5 + k) / (1.5 + k)) * y;
        sum += term;
      }
      return [front * sum, false];
    }
    // The even part of the continued fraction of I_x(a, b), b = 1/2 (DLMF 8.17.22, in the form of Didonato and Morris, 1992), by
    // the method of Lentz. a - (a + b) x, which loses its digits for a large nu, comes from t.
    const lambda = u > 1e8 ? a : far ? (nu * y + y - 1) / 2 : (t * t * x + y - 1) / 2;
    let c = (a / (a + 1)) * (lambda + 1);
    let d = 0;
    let h = c;
    for (let m = 1; m < 100000; m++) {
      const over = (((a + m - 1) / (a + 2 * m - 1)) * ((a + m - 0.5) / (a + 2 * m - 1))) * m * (0.5 - m) * x * x;
      const under = m + (m * (0.5 - m) * x) / (a + 2 * m - 1) + ((a + m) / (a + 2 * m + 1)) * (lambda + 1 + m * (1 + y));
      d = 1 / (under + over * d);
      c = under + over / c;
      h *= c * d;
      if (Math.abs(c * d - 1) < 2 ** -52) break;
    }
    return [front / h / 2, true];
  };
  const tcdf = (t, nu, upper) => {
    if (Number.isNaN(t) || !(nu > 0)) return NaN;
    if (nu === Infinity) return normcdf(t, 0, 1, upper);
    const right = (t > 0) !== upper; // the larger half
    if (t === 0) return 0.5;
    if (Math.abs(t) === Infinity) return right ? 1 : 0;
    const [p, tail] = side(Math.abs(t), nu);
    if (tail) return right ? 1 - p : p;
    return right ? 0.5 + p : 0.5 - p;
  };

  // ----- Binomial and Poisson: Loader's steps -----
  // log(n!) less Stirling's formula, for n from 1 to 15 and then by its series.
  const STIRLING = [0, 0.08106146679532726, 0.041340695955409294, 0.02767792568499834, 0.020790672103765093, 0.016644691189821192,
    0.013876128823070748, 0.01189670994589177, 0.010411265261972096, 0.009255462182712733, 0.008330563433362871, 0.00757367548795184,
    0.00694284010720953, 0.006408994188004207, 0.005951370112758848, 0.005554733551962801];
  const stirling = (n) => {
    if (n <= 15) return STIRLING[n];
    const s = 1 / (n * n);
    return (1 / 12 - (1 / 360 - (1 / 1260 - (1 / 1680 - s / 1188) * s) * s) * s) / n;
  };
  // x log(x / m) + m - x, without the digits that cancel when x is near m. The mean is m + more (what m lost to rounding) and
  // the count x + dx (what n - k lost, past 2^53). Loader takes the series up to 0.1 (x + m). Here it goes to 0.5, since the
  // logs lose digits before that.
  const deviance = (x, m, more = 0, dx = 0) => {
    // x + m past the largest double: the value is twice that of the halves.
    if (!Number.isFinite(x + m)) return 2 * deviance(x / 2, m / 2, more / 2, dx / 2);
    // Far from the mean: the logarithm, and the first terms of its series in more and dx.
    if (Math.abs(x - m) >= 0.5 * (x + m)) {
      return x * Math.log(x / m) + m - x + (more * ((m - x) / m) + (more / m) * (more / m) * (x / 2) + dx * Math.log(x / m));
    }
    // Near the mean the series is in v = (x - mean) / (x + mean). The difference takes more and dx before the division:
    // past 2^100 they are larger than the standard deviation, and a correction added at the end would cancel most of the sum.
    const d = ((x - m) - more) + dx;
    const v = d / (x + m);
    let s = d * v;
    let e = 2 * (x * v);
    // What each sum loses to rounding goes to lost (Knuth's two-sum) and comes back at the end. With v near 0.5 the
    // series takes some 40 terms, and without this the result was 50 ULP off after exp.
    let lost = 0;
    for (let j = 3; ; j += 2) {
      e *= v * v;
      const t = e / j;
      const next = s + t;
      // A sum that is NaN or Inf never changes again: it must end the series too.
      if (next === s || !Number.isFinite(next)) return next + lost;
      const back = next - s;
      lost += (s - (next - back)) + (t - back);
      s = next;
    }
  };
  const poisspdf = (k, lambda) => {
    if (Number.isNaN(k) || !(lambda >= 0)) return NaN;
    // At k = Inf MATLAB gives NaN, but for a mean of 0 or Inf, where it gives 0.
    if (k === Infinity) return lambda === 0 || lambda === Infinity ? 0 : NaN;
    if (!Number.isInteger(k) || k < 0) return 0;
    if (lambda === 0) return k === 0 ? 1 : 0;
    if (lambda === Infinity) return 0;
    if (k === 0) return Math.exp(-lambda);
    return Math.exp(-stirling(k) - deviance(k, lambda)) / (ROOT * Math.sqrt(k));
  };
  const binopdf = (k, n, p) => {
    if (Number.isNaN(k) || !(p >= 0 && p <= 1)) return NaN;
    // n = Inf, as MATLAB R2026b gives it (tests/matlab_values.json): the values at p = 0 and p = 1 as for any n, 0 at
    // k = Inf, exp(Inf * log(1 - p)) at k = 0, which is 0, or NaN when 1 - p rounds to 1, and NaN at any other k.
    if (n === Infinity) {
      if (k !== Infinity && (!Number.isInteger(k) || k < 0)) return 0;
      if (p === 0) return k === 0 ? 1 : 0;
      if (p === 1) return k === Infinity ? 1 : 0;
      if (k === Infinity) return 0;
      return k === 0 && 1 - p !== 1 ? 0 : NaN;
    }
    if (!Number.isInteger(n) || n < 0) return NaN;
    if (!Number.isInteger(k) || k < 0 || k > n) return 0;
    if (p === 0) return k === 0 ? 1 : 0;
    if (p === 1) return k === n ? 1 : 0;
    if (k === 0) return Math.exp(n * Math.log1p(-p));
    if (k === n) return p ** n;
    const [q, lost] = plus(1, -p);
    const [a, ae] = times(n, p);
    const [b, be] = times(n, q);
    // n - k is not exact past 2^53: rest is what it lost.
    const [left, rest] = plus(n, -k);
    const e = stirling(n) - stirling(k) - stirling(left) - deviance(k, a, ae) - deviance(left, b, be + n * lost, rest);
    return Math.exp(e) * Math.sqrt(n / left / k) / ROOT;
  };

  // ----- Samples -----
  const mean = (list) => A.data.pairwise(list, 0, list.length, 1) / list.length;
  // The quantiles of one sample, as numpy.quantile(x, q, method='hazen'), line by line, but for a sample with an
  // infinite value, where the convention is MATLAB's.
  const quantiles = (list, qs) => {
    const x = Float64Array.from(list).filter((v) => !Number.isNaN(v)).sort();
    const n = x.length;
    return qs.map((q) => {
      if (!n) return NaN;
      const at = n * q + 0.5 - 1;
      let k = Math.floor(at);
      let [a, b] = [x[k], x[k + 1]];
      if (at >= n - 1) { k = -1; a = b = x[n - 1]; }
      if (at < 0) { k = 0; a = b = x[0]; }
      const g = at - k;
      const v = g >= 0.5 ? b - (b - a) * (1 - g) : a + (b - a) * g;
      // An infinite value in the sample: NumPy's formula gives NaN, from inf - inf or inf * 0. MATLAB gives the value
      // itself where the place falls on one, and the line between the two neighbors elsewhere, which is inf, -inf, or
      // NaN between -inf and inf.
      if (Number.isNaN(v) && !Number.isNaN(at)) return a === b || g === 0 ? a : (1 - g) * a + g * b;
      return v;
    });
  };
  // The third or fourth moment about the mean, over the power of the second. corrected takes the bias of small samples out.
  const moment = (list, four, corrected) => {
    const x = list.filter((v) => !Number.isNaN(v));
    const n = x.length;
    if (!n) return NaN;
    const m = mean(x);
    const d = x.map((v) => v - m);
    const two = mean(d.map((v) => v * v));
    const high = mean(d.map((v) => (four ? (v * v) * (v * v) : (v * v) * v)));
    if (two === 0) return NaN;
    const r = four ? high / (two * two) : high / (two * Math.sqrt(two));
    if (!corrected) return r;
    if (n < (four ? 4 : 3)) return NaN;
    if (four) return ((n - 1) / ((n - 2) * (n - 3))) * ((n + 1) * r - 3 * (n - 1)) + 3;
    return (r * Math.sqrt(n * (n - 1))) / (n - 2);
  };

  // The outputs of a call. bad(code, text, count) stops with that error.
  const run = (name, args, bad) => {
    const mm = M();
    const word = (v) => (mm.isStr(v) ? (v.list.length === 1 ? v.list[0] : null) : mm.isChar(v) && v.rows <= 1 ? mm.string(v) : null);
    const numbers = (v) => {
      if (mm.isFn(v)) bad('fnop');
      if (mm.isCell(v)) bad('cellop');
      if (mm.isStruct(v)) bad('structop');
      if (mm.isStr(v)) bad('strop');
      if (mm.isChar(v)) bad('text');
      if (mm.isComplex(v)) bad('realonly');
      return mm.toDouble(v);
    };
    if (DISTRIBUTIONS.has(name)) {
      let upper = false;
      let given = args;
      if ((name === 'normcdf' || name === 'tcdf') && args.length > 1 && word(args[args.length - 1]) !== null) {
        if (word(args[args.length - 1]).toLowerCase() !== 'upper') bad('upperopt');
        upper = true;
        given = args.slice(0, -1);
      }
      if (name === 'normcdf' && given.length > 3) bad('upperopt');
      if (name === 'tcdf' && given.length !== 2) bad('upperopt');
      const vs = given.map(numbers);
      // Arrays of one size, and single numbers with any of them.
      const big = vs.find((v) => mm.numel(v) !== 1) || vs[0];
      const [r, c] = mm.shape(big);
      if (vs.some((v) => mm.numel(v) !== 1 && mm.shape(v).join() !== [r, c].join())) {
        // Of these six, normpdf and norminv alone take sizes that broadcast, as MATLAB.
        if (name !== 'normpdf' && name !== 'norminv') bad('distsize');
        const wide = vs.reduce((z, v) => (typeof z === 'string' || z === null ? z : mm.map2(() => 0, z, v)), 0);
        if (wide === null) bad('distsize');
        if (wide === 'big') bad('big', name, mm.MAX);
        return run(name, vs.map((v) => mm.map2((x, y) => y, wide, v)), bad);
      }
      const lists = vs.map((v) => mm.values(v));
      const get = (j, k, other) => (j < lists.length ? lists[j][lists[j].length === 1 ? 0 : k] : other);
      const f = {
        normpdf: (k) => normpdf(get(0, k), get(1, k, 0), get(2, k, 1)),
        normcdf: (k) => normcdf(get(0, k), get(1, k, 0), get(2, k, 1), upper),
        norminv: (k) => norminv(get(0, k), get(1, k, 0), get(2, k, 1)),
        tcdf: (k) => tcdf(get(0, k), get(1, k), upper),
        binopdf: (k) => binopdf(get(0, k), get(1, k), get(2, k)),
        poisspdf: (k) => poisspdf(get(0, k), get(1, k)),
      }[name];
      return [mm.tidy(new mm.Mat(r, c, Float64Array.from({ length: r * c }, (_, k) => f(k))))];
    }

    const a = numbers(args[0]);
    // A value that is not given, or that holds nothing: [], '' and {}.
    const none = (v) => v === undefined || ((mm.isMat(v) || mm.isCell(v)) && !mm.numel(v));
    const single = (v) => (!mm.isFn(v) && !mm.isBox(v) && !mm.isStr(v) && !mm.isChar(v) && !mm.isComplex(v) && mm.numel(v) === 1 ? mm.values(mm.toDouble(v))[0] : NaN);
    // The array and the dimension it is read along: 1, 2, or 'all' for all of it as one column.
    // [] is one column with no value, except where the result has the size of the array.
    const along = (d) => {
      if (none(d)) return mm.isMat(a) && !a.rows && !a.cols && !['zscore', 'movmean'].includes(name) ? [new mm.Mat(0, 1), 1] : [a, A.data.firstDim(a)];
      if (word(d) === 'all') {
        const [r, c] = mm.shape(a);
        const x = mm.values(a);
        return [mm.tidy(new mm.Mat(r * c, 1, Float64Array.from({ length: r * c }, (_, k) => x[(k % r) * c + Math.floor(k / r)]))), 1, true];
      }
      const dim = single(d);
      if (dim !== 1 && dim !== 2) bad('dim');
      return [a, dim];
    };
    // One array of values for each lane of v along dim, and the array with the lists f gives, n values each.
    const lanes = (v, dim, n, f) => {
      const [r, c] = mm.shape(v);
      const x = mm.values(v);
      const count = dim === 1 ? c : r;
      const len = dim === 1 ? r : c;
      const out = dim === 1 ? new mm.Mat(n, c) : new mm.Mat(r, n);
      for (let l = 0; l < count; l++) {
        const got = f(Array.from({ length: len }, (_, k) => x[dim === 1 ? k * c + l : l * c + k]));
        for (let k = 0; k < n; k++) out.data[dim === 1 ? k * c + l : l * n + k] = got[k];
      }
      return mm.tidy(out);
    };

    switch (name) {
      case 'quantile': case 'prctile': {
        const most = name === 'quantile' ? 1 : 100;
        const p = numbers(args[1]);
        const [pr, pc] = mm.shape(p);
        // quantile(x, n) with a whole n from 2 up is at n points between the ends: (1:n) / (n + 1), as MATLAB. NaN gives NaN.
        const spread = name === 'quantile' && mm.numel(p) === 1 && Number.isInteger(mm.values(p)[0]) && mm.values(p)[0] > 1;
        if (spread && mm.values(p)[0] > mm.MAX) bad('probs', name, most);
        const qs = spread ? Array.from({ length: mm.values(p)[0] }, (_, k) => (k + 1) / (mm.values(p)[0] + 1)) : Array.from(mm.values(p));
        if ((pr !== 1 && pc !== 1) || !qs.length || !qs.every((q) => Number.isNaN(q) || (q >= 0 && q <= most))) bad('probs', name, most);
        const [v, dim, all] = along(args[2]);
        const out = lanes(v, dim, qs.length, (x) => quantiles(x, qs.map((q) => q / most)));
        // For a vector with no dim, the result has the shape of p.
        const [r, c] = mm.shape(a);
        if (all || (args.length < 3 && (r === 1 || c === 1 || !(r + c)))) return [mm.tidy(new mm.Mat(spread ? 1 : pr, spread ? qs.length : pc, Float64Array.from(mm.values(out))))];
        return [out];
      }
      case 'iqr': {
        const [v, dim] = along(args[1]);
        return [lanes(v, dim, 1, (x) => { const [lo, hi] = quantiles(x, [0.25, 0.75]); return [hi - lo]; })];
      }
      case 'skewness': case 'kurtosis': {
        const flag = none(args[1]) ? 1 : single(args[1]);
        if (flag !== 0 && flag !== 1) bad('biasflag');
        const [v, dim] = along(args[2]);
        return [lanes(v, dim, 1, (x) => [moment(x, name === 'kurtosis', flag === 0)])];
      }
      case 'zscore': {
        const flag = none(args[1]) ? 0 : single(args[1]);
        if (flag !== 0 && flag !== 1) bad('weight');
        const [v, dim] = along(args[2]);
        const mu = A.data.mean(v, dim);
        const sigma = A.data.std(v, flag, dim);
        const [r, c] = mm.shape(a);
        const [m, s] = [mm.values(mu), mm.values(sigma)];
        const at = (k) => (m.length === 1 ? 0 : dim === 1 ? k % c : Math.floor(k / c));
        // A lane of equal values has sigma 0, and its scores are 0.
        const z = Float64Array.from(mm.values(a), (x, k) => (x - m[at(k)]) / (s[at(k)] === 0 ? 1 : s[at(k)]));
        return [mm.tidy(new mm.Mat(r, c, z)), mu, sigma];
      }
      default: {
        // movmean(x, k), (x, [before after]), then a dimension, 'omitnan' and 'Endpoints'.
        const w = Array.from(mm.values(numbers(args[1])));
        if (!(w.length === 1 ? w[0] > 0 && w[0] < Infinity : w.length === 2 && w.every((x) => x >= 0 && x < Infinity))) bad('window');
        // A window that is not a whole number takes the values within half of it on each side, as MATLAB.
        const [before, after] = w.length === 2 ? w.map(Math.floor) : [Math.floor(w[0] / 2), Number.isInteger(w[0]) ? Math.ceil(w[0] / 2) - 1 : Math.floor(w[0] / 2)];
        let rest = args.slice(2);
        // One value counts as a row: movmean(5, 3, 'Endpoints', 'discard') is 1×0, as MATLAB.
        let dim = mm.numel(a) === 1 ? 2 : A.data.firstDim(a);
        if (rest.length && word(rest[0]) === null) {
          dim = single(rest[0]);
          if (dim !== 1 && dim !== 2) bad('dim');
          rest = rest.slice(1);
        }
        let omit = false;
        let ends = 'shrink';
        while (rest.length) {
          const o = (word(rest[0]) || '').toLowerCase();
          if (['omitnan', 'includenan', 'omitmissing', 'includemissing'].includes(o)) {
            omit = o.startsWith('omit');
            rest = rest.slice(1);
          } else if (o === 'endpoints' && rest.length > 1) {
            const e = word(rest[1]);
            ends = e === null ? single(rest[1]) : e.toLowerCase();
            if (e === null ? Number.isNaN(ends) : !['shrink', 'discard', 'fill'].includes(ends)) bad('movopt');
            rest = rest.slice(2);
          } else bad('movopt');
        }
        if (omit && ends === 'fill') bad('movopt');
        const len = mm.shape(a)[dim - 1];
        const first = ends === 'discard' ? before : 0;
        const n = ends === 'discard' ? Math.max(len - before - after, 0) : len;
        const pad = ends === 'fill' ? NaN : ends;
        return [lanes(a, dim, n, (x) => Array.from({ length: n }, (_, j) => {
          const k = first + j;
          let part = x.slice(Math.max(k - before, 0), k + after + 1);
          if (ends === 'fill' || typeof ends === 'number') {
            part = [...new Array(Math.max(before - k, 0)).fill(pad), ...part, ...new Array(Math.max(k + after + 1 - len, 0)).fill(pad)];
          }
          if (omit) part = part.filter((v) => !Number.isNaN(v));
          return part.length ? mean(part) : NaN;
        }))];
      }
    }
  };

  A.stats = { FUNCTIONS, OUTPUTS, run, normpdf, normcdf, norminv, tcdf, binopdf, poisspdf };
})(globalThis.Alisti = globalThis.Alisti || {});
