/*
  Alisti Signals

  Copyright (c) 2026, Augusto Damasceno.
  All rights reserved.

  SPDX-License-Identifier: BSD-2-Clause
*/
/* Polynomials and signals, with MATLAB's names and call forms. Needs matrix.js, data.js, functions.js, fourier.js and eigen.js.
 * Tests: alisti/tests/signal.test.js and test_signal.py.
 *
 * - polyder, polyint, deconv, fftshift and unwrap take NumPy's steps, so they give its results bit for bit. gradient
 *   takes MATLAB's rule, which is numpy.gradient's only where the places are 1 apart.
 * - The others run one fixed algorithm with +, -, *, / and sqrt only, so a run gives the same bits everywhere. test_signal.py
 *   checks them against NumPy, SciPy and the exact value.
 * - Angles: sine and cosine of a part of a turn (fourier.js), with no rounded pi in the way.
 * - residue: the poles come from roots. Poles within 0.001 of each other are one pole, at their mean. The numbers over each one
 *   are the first terms of the Taylor series of the rest of the fraction at that pole.
 * - butter: the poles of the Butterworth circle go through the bilinear transform z = (1 + s) / (1 - s), with the edges at
 *   tan(pi Wn / 2). The denominator is the product of real factors, one for each pair of poles.
 * - filtfilt: the filter starts in the steady state of the first value, over a signal made longer by odd reflection
 *   (F. Gustafsson, Determining the initial states in forward-backward filtering, 1996).
 * - detrend: projections on the orthogonal polynomials of equally spaced points (Gram polynomials). */
(function (A) {
  'use strict';
  const M = () => A.matrix;
  const FUNCTIONS = {
    polyder: [1, 2], polyint: [1, 2], deconv: [2, 2], residue: [2, 3], gradient: [1, 3], del2: [1, 3], fftshift: [1, 2], ifftshift: [1, 2],
    fft2: [1, 3], ifft2: [1, 4], xcorr: [1, 4], hann: [1, 2], hamming: [1, 2], butter: [2, 4], freqz: [2, 5], filtfilt: [3, 3],
    detrend: [1, 2], unwrap: [1, 3],
  };
  // How many outputs a call with count values can give.
  const outputs = (name, count) => {
    if (name === 'polyder') return count === 2 ? 2 : 1;
    if (name === 'residue') return count === 3 ? 2 : 3;
    return { deconv: 2, gradient: 2, xcorr: 2, freqz: 2, butter: 3 }[name] || 1;
  };
  const NEAR = 1e-3; // poles closer than this part of their size are one pole
  const PI_LO = 1.2246467991473532e-16; // pi - Math.PI

  // ----- Lists of real numbers -----
  const dot = (x, y) => M().dot2(x, y);
  // The products of x and y, highest power first.
  const times = (x, y) => Array.from({ length: x.length + y.length - 1 }, (_, k) => {
    const [xs, ys] = [[], []];
    for (let i = Math.max(0, k - y.length + 1); i <= Math.min(k, x.length - 1); i++) { xs.push(x[i]); ys.push(y[k - i]); }
    return dot(xs, ys);
  });
  // x without its first zeros. All zeros leave one.
  const strip = (x) => {
    const k = x.findIndex((v) => v !== 0);
    return k < 0 ? [0] : x.slice(k);
  };
  const derivative = (p) => p.slice(0, -1).map((v, k) => v * (p.length - 1 - k));
  // numpy.polydiv, with the remainder as long as u.
  const divide = (u, v) => {
    const r = u.slice();
    const steps = u.length - v.length + 1;
    if (steps < 1) return [[0], r];
    const scale = 1 / v[0];
    const q = [];
    for (let k = 0; k < steps; k++) {
      const d = scale * r[k];
      q.push(d);
      for (let j = 0; j < v.length; j++) r[k + j] -= d * v[j];
    }
    return [q, r.fill(0, 0, steps)];
  };

  // ----- Complex numbers as pairs -----
  const cadd = (x, y) => [x[0] + y[0], x[1] + y[1]];
  const csub = (x, y) => [x[0] - y[0], x[1] - y[1]];
  const cmul = (x, y) => [x[0] * y[0] - x[1] * y[1], x[0] * y[1] + x[1] * y[0]];
  const cdiv = (x, y) => A.complex.div(x[0], x[1], y[0], y[1]);
  const size = (x) => Math.sqrt(x[0] * x[0] + x[1] * x[1]);
  // The square root with a real part of 0 or more.
  const root = ([x, y]) => {
    const a = Math.sqrt((size([x, y]) + Math.abs(x)) / 2);
    if (a === 0) return [0, 0];
    const b = Math.abs(y) / (2 * a);
    return x >= 0 ? [a, y < 0 ? -b : b] : [b, y < 0 ? -a : a];
  };

  // ----- residue -----
  const close = (p, q) => size(csub(p, q)) <= NEAR * (size(p) || 1);
  // The poles, largest first, as [pole, how many times].
  const gather = (roots) => {
    let left = roots.map((p, k) => [p, size(p), k]).sort((x, y) => y[1] - x[1] || x[2] - y[2]).map((x) => x[0]);
    const groups = [];
    while (left.length) {
      const same = left.filter((q) => close(left[0], q));
      left = left.filter((q) => !close(left[0], q));
      const sum = same.reduce(cadd);
      groups.push([[sum[0] / same.length, sum[1] / same.length], same.length]);
    }
    return groups;
  };
  // b / a in partial fractions: the residues, the poles and the polynomial left over.
  const fractions = (b, a, roots) => {
    const den = a.map((v) => v / a[0]);
    const num = b.map((v) => v / a[0]);
    const [k, rest] = num.length < den.length ? [[], num] : divide(num, den);
    const groups = gather(roots);
    const r = [];
    const p = [];
    groups.forEach(([pole, m], g) => {
      // The first m terms of the numerator in powers of t = s - pole, by repeated synthetic division.
      let c = rest.map((v) => [v, 0]);
      const top = [];
      for (let j = 0; j < m; j++) {
        for (let i = 1; i < c.length; i++) c[i] = cadd(c[i], cmul(c[i - 1], pole));
        top.push(c.length ? c[c.length - 1] : [0, 0]);
        c = c.slice(0, -1);
      }
      // The same of the product of the other factors, (pole - q) + t for each.
      const low = Array.from({ length: m }, (_, j) => [j ? 0 : 1, 0]);
      groups.forEach(([q, times_], h) => {
        if (h === g) return;
        const d = csub(pole, q);
        for (let n = 0; n < times_; n++) for (let j = m - 1; j >= 0; j--) low[j] = j ? cadd(cmul(low[j], d), low[j - 1]) : cmul(low[j], d);
      });
      const s = [];
      for (let j = 0; j < m; j++) {
        let v = top[j];
        for (let i = 0; i < j; i++) v = csub(v, cmul(s[i], low[j - i]));
        s.push(cdiv(v, low[0]));
      }
      for (let j = 0; j < m; j++) { r.push(s[m - 1 - j]); p.push(pole); }
    });
    return [r, p, k];
  };
  const factors = (poles) => poles.reduce((poly, q) => {
    const out = [...poly, [0, 0]];
    for (let j = poly.length; j > 0; j--) out[j] = csub(out[j], cmul(poly[j - 1], q));
    return out;
  }, [[1, 0]]);
  // The fraction b / a with residues r at the poles p, plus the polynomial k.
  const together = (r, p, k) => {
    const n = p.length;
    const power = p.map((x, i) => p.slice(0, i + 1).filter((q) => close(x, q)).length);
    const a = factors(p);
    const b = Array.from({ length: Math.max(n, k.length ? k.length + n : 0) }, () => [0, 0]);
    const put = (list) => list.forEach((v, j) => { const at = b.length - list.length + j; b[at] = cadd(b[at], v); });
    p.forEach((x, i) => {
      let skip = power[i];
      put(factors(p.filter((q) => !(skip && close(x, q) && skip--))).map((v) => cmul(v, r[i])));
    });
    if (k.length) {
      const whole = Array.from({ length: k.length + n }, () => [0, 0]);
      k.forEach((x, i) => a.forEach((y, j) => { whole[i + j] = cadd(whole[i + j], cmul(x, y)); }));
      put(whole);
    }
    // Poles and residues in conjugate pairs make a real fraction.
    const real = k.every((x) => x[1] === 0) && p.every((x, i) => p.some((q, j) => power[i] === power[j] && q[0] === x[0] && q[1] === -x[1]
      && r[j][0] === r[i][0] && r[j][1] === -r[i][1]));
    return [b, a].map((list) => (real ? list.map((v) => [v[0], 0]) : list));
  };

  // ----- Angles -----
  // tan(pi x / 2) for 0 < x < 1.
  const tangent = (x) => {
    const F = A.fourier;
    const h = x / 2;
    if (h === 0.25) return 1;
    const y = h < 0.25 ? h : 0.5 - h;
    const t = y * Math.PI + y * PI_LO;
    return h < 0.25 ? F.kernelSin(t) / F.kernelCos(t) : F.kernelCos(t) / F.kernelSin(t);
  };
  // [cos, sin] of x radians, for |x| up to 1e6: x less a whole number of quarter turns, taken in three parts of pi / 2.
  const circle = (x) => {
    const k = Math.floor(x * 0.6366197723675814 + 0.5);
    const r = x - k * 1.5707963267341256 - k * 6.077100506303966e-11 - k * 2.0222662487959506e-21;
    const [c, s] = [A.fourier.kernelCos(r), A.fourier.kernelSin(r)];
    return [[c, s], [-s, c], [-c, -s], [s, -c]][((k % 4) + 4) % 4];
  };

  // ----- butter -----
  // The poles in s of the filter of order n: single edges give n of them, pairs of edges 2n. Conjugates come one after the other.
  const analog = (n, w) => {
    const out = [];
    const [wide, middle] = w.length === 2 ? [w[1] - w[0], w[0] * w[1]] : [];
    for (let k = 1; 2 * k <= n + 1; k++) {
      const real = 2 * k === n + 1;
      const [c, s] = real ? [-1, 0] : A.fourier.turn(2 * k + n - 1, 4 * n);
      if (w.length === 1) {
        out.push([w[0] * c, w[0] * s]);
        if (!real) out.push([w[0] * c, -w[0] * s]);
      } else if (real) {
        const disc = wide * wide - 4 * middle;
        if (disc < 0) out.push([-wide / 2, Math.sqrt(-disc) / 2], [-wide / 2, -Math.sqrt(-disc) / 2]);
        else {
          const t = -(wide + Math.sqrt(disc)) / 2;
          out.push([t, 0], [middle / t, 0]);
        }
      } else {
        // The roots of s^2 - p wide s + middle, the largest first.
        const h = [c * wide, s * wide];
        const q = root([(c - s) * (c + s) * wide * wide - 4 * middle, 2 * c * s * wide * wide]);
        const sum = h[0] * q[0] + h[1] * q[1] >= 0 ? cadd(h, q) : csub(h, q);
        const one = [sum[0] / 2, sum[1] / 2];
        const d = one[0] * one[0] + one[1] * one[1];
        const two = [(middle * one[0]) / d, (-middle * one[1]) / d];
        for (const z of [one, two]) out.push(z, [z[0], -z[1]]);
      }
    }
    return out;
  };
  // The polynomial with these roots, conjugates one after the other: real factors only.
  const fromRoots = (roots) => {
    let poly = [1];
    for (let k = 0; k < roots.length; k++) {
      const [x, y] = roots[k];
      if (y === 0) poly = times(poly, [1, -x]);
      else {
        poly = times(poly, [1, -2 * x, x * x + y * y]);
        k += 1;
      }
    }
    return poly;
  };
  // { b, a, z, p, k } of a Butterworth filter. type: low, high, bandpass or stop. digital: edges from 0 to 1.
  const butterworth = (n, edges, type, digital) => {
    const w = digital ? edges.map(tangent) : edges;
    const s = analog(n, w);
    const middle = w.length === 2 ? w[0] * w[1] : 0;
    const base = type === 'low' ? w[0] : type === 'bandpass' ? w[1] - w[0] : type === 'stop' && digital ? 1 + middle : 1;
    let k = 1;
    for (let j = 0; j < n; j++) k *= base;
    let p = s;
    if (digital) {
      // The product of 1 - s over the poles, a real number.
      let whole = 1;
      for (let j = 0; j < s.length; j++) {
        const [x, y] = s[j];
        whole *= y === 0 ? 1 - x : (1 - x) * (1 - x) + y * y;
        if (y !== 0) j += 1;
      }
      k /= whole;
      p = s.map(([x, y]) => {
        const d = (1 - x) * (1 - x) + y * y;
        return y === 0 ? [(1 + x) / (1 - x), 0] : [((1 - x) * (1 + x) - y * y) / d, (2 * y) / d];
      });
    }
    // One factor of the numerator and its roots.
    let top;
    let zeros;
    if (type === 'low') [top, zeros] = digital ? [[1, 1], [[-1, 0]]] : [[1], []];
    else if (type === 'high') [top, zeros] = digital ? [[1, -1], [[1, 0]]] : [[1, 0], [[0, 0]]];
    else if (type === 'bandpass') [top, zeros] = digital ? [[1, 0, -1], [[1, 0], [-1, 0]]] : [[1, 0], [[0, 0]]];
    else if (digital) {
      const x = (1 - middle) / (1 + middle);
      const y = (2 * Math.sqrt(middle)) / (1 + middle);
      [top, zeros] = [[1, -2 * x, 1], [[x, y], [x, -y]]];
    } else [top, zeros] = [[1, 0, middle], [[0, Math.sqrt(middle)], [0, -Math.sqrt(middle)]]];
    let b = [1];
    const z = [];
    for (let j = 0; j < n; j++) { b = times(b, top); z.push(...zeros); }
    const a = fromRoots(p);
    return { b: [...new Array(a.length - b.length).fill(0), ...b.map((v) => v * k)], a, z, p, k };
  };

  // ----- filtfilt -----
  const forward = (b, a, x, steady) => {
    const n = b.length;
    const z = steady.map((v) => v * x[0]);
    return x.map((v) => {
      if (n === 1) return v * b[0];
      const y = z[0] + b[0] * v;
      for (let k = 0; k < n - 2; k++) z[k] = z[k + 1] + v * b[k + 1] - y * a[k + 1];
      z[n - 2] = v * b[n - 1] - y * a[n - 1];
      return y;
    });
  };
  const bothWays = (b, a, x) => {
    const n = b.length;
    const pad = 3 * (n - 1);
    const last = x.length - 1;
    // The state after a long run of ones.
    const level = dot(b, b.map(() => 1)) / dot(a, a.map(() => 1));
    const steady = new Array(n - 1).fill(0);
    for (let k = n - 2; k >= 0; k--) steady[k] = (k === n - 2 ? 0 : steady[k + 1]) + b[k + 1] - level * a[k + 1];
    const long = [];
    for (let k = pad; k > 0; k--) long.push(2 * x[0] - x[k]);
    for (const v of x) long.push(v);
    for (let k = 1; k <= pad; k++) long.push(2 * x[last] - x[last - k]);
    const there = forward(b, a, long, steady).reverse();
    return forward(b, a, there, steady).reverse().slice(pad, pad + x.length);
  };

  // ----- detrend: x less its least-squares polynomial of this degree -----
  const flatten = (x, degree) => {
    const n = x.length;
    let before = new Array(n).fill(0);
    let now = new Array(n).fill(1);
    let out = x;
    for (let j = 0; j <= Math.min(degree, n - 1); j++) {
      if (j) {
        const c = j === 1 ? 0 : ((j - 1) * (j - 1) * (n * n - (j - 1) * (j - 1))) / (4 * (4 * (j - 1) * (j - 1) - 1));
        const next = now.map((v, i) => (i - (n - 1) / 2) * v - c * before[i]);
        before = now;
        now = next;
      }
      const s = dot(now, out) / dot(now, now);
      const q = now;
      out = out.map((v, i) => v - s * q[i]);
    }
    return out;
  };

  // ----- unwrap and gradient -----
  // A value that is not finite stays as it is and the others go on as if it were not there, as MATLAB:
  // unwrap([0 NaN 7]) is [0 NaN 0.7168]. numpy.unwrap makes every value after it NaN.
  const unwrapped = (p, jump) => {
    const turn = 2 * Math.PI;
    let sum = 0;
    let last = null;
    return p.map((v) => {
      if (!Number.isFinite(v)) return v;
      if (last === null) { last = v; return v; }
      const d = v - last;
      last = v;
      let m = A.functions.remainders.modNp(d + Math.PI, turn) - Math.PI;
      if (m === -Math.PI && d > 0) m = Math.PI;
      sum += Math.abs(d) < jump ? 0 : m - d;
      return v + sum;
    });
  };
  // at: the distance between the points, or the place of each one. The rule is MATLAB's, found by typing calls in
  // MATLAB R2026b (tests/matlab_values.json): the slope at a point inside is the rise between its two neighbours over
  // the distance between them, (f[k+1] - f[k-1]) / (x[k+1] - x[k-1]), and a distance h stands for the places
  // h * (1:n). So gradient([1 4 9 16], 0.1) has 39.99999999999999, and gradient(y, Inf) is NaN.
  // numpy.gradient weighs the two sides by their gaps when the places are uneven, which gives other values.
  // kind and step are the classes of the values and of the spacing. As MATLAB, a difference stays in the class of its
  // values, and with single in either the result is rounded to single.
  const slopes = (f, at, kind = 'double', step = 'double') => {
    const n = f.length;
    if (n < 2) return f.map(() => 0);
    const near = kind === 'single' || step === 'single' ? Math.fround : (v) => v;
    const fit = (v) => (kind === 'double' ? v : kind === 'single' ? Math.fround(v) : Number(A.types.convert(v, kind).list[0]));
    const gap = step === 'single' ? Math.fround : (v) => v;
    const x = Array.isArray(at) ? at : f.map((_, k) => gap(at * (k + 1)));
    return f.map((_, k) => {
      const [lo, hi] = [Math.max(k - 1, 0), Math.min(k + 1, n - 1)];
      return near(fit(f[hi] - f[lo]) / gap(x[hi] - x[lo]));
    });
  };

  // del2 along one lane: half of the second derivative at each point, from the slopes on its two sides, and at the two ends the
  // straight line through the two values next to it. at, kind and step: as in slopes. Fewer than 3 points have none.
  const bends = (f, at, kind, step) => {
    const n = f.length;
    if (n < 3) return f.map(() => 0);
    const round = (single) => (single ? Math.fround : (v) => v);
    const [near, fit, gap] = [round(kind === 'single' || step === 'single'), round(kind === 'single'), round(step === 'single')];
    const x = Array.isArray(at) ? at : f.map((_, k) => gap(at * (k + 1)));
    const h = x.slice(1).map((v, k) => gap(v - x[k]));
    const slope = f.slice(1).map((v, k) => near(fit(v - f[k]) / h[k]));
    const out = f.map((_, k) => (k && k < n - 1 ? near(near(slope[k] - slope[k - 1]) / gap(h[k] + h[k - 1])) : 0));
    if (n === 3) return [out[1], out[1], out[1]];
    // From the value next to the end, a, and the one after it, b, with the gaps g and w.
    const end = (a, b, g, w) => near(near(near(a * gap(g + w)) / w) - near(near(b * g) / w));
    out[0] = end(out[1], out[2], h[0], h[1]);
    out[n - 1] = end(out[n - 2], out[n - 3], h[n - 2], h[n - 3]);
    return out;
  };

  // bad(code, text, count) throws an error. moved(v, r, c, f): the r by c array of the values of v at the places f(i, j).
  const run = (name, args, n, bad, moved) => {
    const mm = M();
    const word = (v) => (mm.isStr(v) ? (v.list.length === 1 ? v.list[0] : null) : mm.isChar(v) && v.rows <= 1 ? mm.string(v) : null);
    const numbers = (v, complex = false) => {
      if (mm.isFn(v)) bad('fnop');
      if (mm.isCell(v)) bad('cellop');
      if (mm.isStruct(v)) bad('structop');
      if (mm.isStr(v)) bad('strop');
      if (mm.isChar(v)) bad('text');
      if (mm.isComplex(v)) return complex ? v : bad('realonly');
      return mm.toDouble(v);
    };
    const vector = (v) => {
      const x = numbers(v);
      const [r, c] = mm.shape(x);
      if (r * c && r !== 1 && c !== 1) bad('vector');
      return Array.from(mm.values(x));
    };
    // A vector with values, all of them finite.
    const list = (v) => {
      const x = vector(v);
      if (!x.length) bad('novalues');
      if (!x.every(Number.isFinite)) bad('finite');
      return x;
    };
    const single = (v) => {
      const x = numbers(v);
      return mm.numel(x) === 1 ? mm.values(x)[0] : NaN;
    };
    const none = (v) => v === undefined || (mm.isMat(v) && !mm.numel(v));
    // The one word of a list that starts with these letters, as MATLAB takes them. null for none, or for two.
    const wordIn = (v, list) => {
      const start = (word(v) || '').toLowerCase();
      const found = start ? list.filter((full) => full.startsWith(start)) : [];
      return found.length === 1 || found.includes(start) ? found[0] : null;
    };
    const isColumn = (v) => mm.shape(v)[1] === 1 && mm.shape(v)[0] > 1;
    const row = (x) => mm.tidy(new mm.Mat(1, x.length, Float64Array.from(x)));
    const column = (x) => mm.tidy(new mm.Mat(x.length, 1, Float64Array.from(x)));
    const like = (v, x) => (isColumn(v) ? column(x) : row(x));
    const pairs = (x, upright) => mm.narrow(mm.cplx(upright ? x.length : 1, upright ? 1 : x.length, Float64Array.from(x, (v) => v[0]), Float64Array.from(x, (v) => v[1])));
    const dimension = (v) => {
      const d = single(v);
      if (d !== 1 && d !== 2) bad('dim');
      return d;
    };
    // A dim above 2 has one place in every array here, so there is nothing to move or to unwrap.
    const above = (v) => v !== undefined && Number.isInteger(single(v)) && single(v) > 2;
    // f over each lane of v along dim, each list as long as it was.
    const lanes = (v, dim, f) => {
      const [r, c] = mm.shape(v);
      const x = mm.values(v);
      const out = new mm.Mat(r, c);
      const len = dim === 1 ? r : c;
      for (let l = 0; l < (dim === 1 ? c : r); l++) {
        const at = (k) => (dim === 1 ? k * c + l : l * c + k);
        f(Array.from({ length: len }, (_, k) => x[at(k)])).forEach((y, k) => { out.data[at(k)] = y; });
      }
      return mm.tidy(out);
    };
    // The coefficients b and a of a filter, over a(1) and of one length.
    const filter = (b, a) => {
      let [x, y] = [list(b), list(a)];
      if (y[0] === 0) bad('firstzero');
      const len = Math.max(x.length, y.length);
      if (y[0] !== 1) [x, y] = [x.map((v) => v / y[0]), y.map((v) => v / y[0])];
      return [x, y].map((v) => [...v, ...new Array(len - v.length).fill(0)]);
    };

    switch (name) {
      case 'polyder': {
        // A matrix gives its values down the columns, as MATLAB.
        const down = (v) => { const x = numbers(v); const [r, c] = mm.shape(x); const w = mm.values(x); return Array.from(w, (_, k) => w[(k % r) * c + Math.floor(k / r)]); };
        const a = down(args[0]);
        const b = args.length > 1 ? down(args[1]) : [1];
        // As MATLAB, a' b + a b' with each of the two products as long as the other. The derivative of a constant is 0,
        // and 0 times NaN or Inf is NaN there: polyder([1 Inf 3]) is [NaN Inf].
        if (!a.length || !b.length) {
          if (n > 1) bad('novalues');
          return [0];
        }
        if (n < 2) {
          if (a.concat(b).every(Number.isFinite)) return [row(strip(derivative(times(a, b))))];
          const [p, q] = [times(a.length > 1 ? derivative(a) : [0], b), times(a, b.length > 1 ? derivative(b) : [0])];
          const size = Math.max(1, a.length + b.length - 2);
          const from = (v, k) => (k < size - v.length ? 0 : v[k - size + v.length]);
          return [row(strip(Array.from({ length: size }, (_, k) => from(p, k) + from(q, k))))];
        }
        // (a / b)' = (a' b - a b') / b^2
        const [x, y] = [times(derivative(a).concat(a.length > 1 ? [] : [0]), b), times(a, derivative(b).concat(b.length > 1 ? [] : [0]))];
        const len = Math.max(x.length, y.length);
        const at = (v, k) => (k < len - v.length ? 0 : v[k - len + v.length]);
        const d = times(b, b);
        if (d.every((v) => v === 0)) bad('firstzero');
        return [row(strip(Array.from({ length: len }, (_, k) => at(x, k) - at(y, k)))), row(strip(d))];
      }
      case 'polyint': {
        const p = vector(args[0]);
        // The polynomial is a row, as MATLAB asks: polyint of a column is an error there.
        if (p.length > 1 && M().shape(args[0])[0] !== 1) bad('rowvec');
        const k = args.length > 1 ? single(args[1]) : 0;
        if (args.length > 1 && mm.numel(args[1]) > 1) bad('polyconst');
        // [] as the constant leaves its place out, as MATLAB.
        if (args.length > 1 && none(args[1])) return [row(p.map((v, j) => v / (p.length - j)))];
        return [row([...p.map((v, j) => v / (p.length - j)), k])];
      }
      case 'deconv': {
        const [y, h] = [vector(args[0]), vector(args[1])];
        if (!h.length) bad('novalues');
        if (h[0] === 0) bad('firstzero');
        if (!Number.isFinite(h[0])) bad('finite');
        const [q, r] = divide(y, h);
        return [q, r].map((x) => like(args[0], x));
      }
      case 'residue': {
        if (args.length === 3) {
          const [r, p, k] = args.map((v) => {
            const x = numbers(v, true);
            const [rows, cols] = mm.shape(x);
            if (rows * cols && rows !== 1 && cols !== 1) bad('vector');
            const im = mm.imagOf(x);
            const out = Array.from(mm.values(x), (re, j) => [re, im[j]]);
            if (!out.flat().every(Number.isFinite)) bad('finite');
            return out;
          });
          if (r.length !== p.length) bad('polecount');
          if (p.length > 200) bad('polylong', name, 200);
          // As MATLAB, the zeros at the start of k do not count: with k = 0, b has one value for each pole.
          const lead = k.findIndex((v) => v[0] !== 0 || v[1] !== 0);
          const rest = lead < 0 ? [] : k.slice(lead);
          if (!p.length && !rest.length) return [mm.tidy(new mm.Mat(1, 1)), row([1])];
          return together(r, p, rest).map((x) => pairs(x));
        }
        const [b, a] = [strip(list(args[0])), strip(list(args[1]))];
        if (a[0] === 0) bad('firstzero');
        if (a.length > 200) bad('polylong', name, 200);
        const roots = A.eigen.roots(row(a), bad);
        const im = mm.imagOf(roots);
        const [r, p, k] = fractions(b, a, Array.from(mm.values(roots), (re, j) => [re, im[j]]));
        const none_ = () => new mm.Mat(0, 0);
        return [r.length ? pairs(r, true) : none_(), p.length ? pairs(p, true) : none_(), k.length ? row(k) : none_()];
      }
      case 'gradient': {
        const kindOf = (v) => (mm.isTyped(v) ? v.kind : 'double');
        const kind = kindOf(args[0]);
        const f = numbers(args[0]);
        const [r, c] = mm.shape(f);
        // No values: the empty array as it came, as MATLAB.
        if (!(r * c) && args.length === 1 && n < 2) return [f];
        if (!(r * c)) bad('novalues');
        const flat = r === 1 || c === 1;
        if (flat && args.length > 2) bad('spacing');
        if (flat && n > 1) bad('gradflat');
        // The spacing along a dimension with len values: one number, or a place for each value.
        const spacing = (v, len) => {
          if (v === undefined) return 1;
          const x = mm.isTyped(v) ? Array.from(v.list) : vector(v);
          if (x.length !== 1 && x.length !== len) bad('spacing');
          return x.length === 1 ? x[0] : x;
        };
        if (flat) return [lanes(f, r === 1 ? 2 : 1, (x) => slopes(x, spacing(args[1], r * c), kind, kindOf(args[1])))];
        if (args.length === 2 && mm.numel(args[1]) !== 1) bad('spacing');
        const across = spacing(args[1], c);
        const down = spacing(args.length > 2 ? args[2] : args[1], r);
        const steps = [args[1], args.length > 2 ? args[2] : args[1]].map(kindOf);
        return [lanes(f, 2, (x) => slopes(x, across, kind, steps[0])), lanes(f, 1, (x) => slopes(x, down, kind, steps[1]))];
      }
      case 'del2': {
        // A quarter of the Laplacian: the sum of the second derivatives along the columns and along the rows, over 4. The rule
        // is MATLAB's, found by typing calls in MATLAB R2026b (tests/matlab_values.json).
        const f = numbers(args[0], true);
        const [r, c] = mm.shape(f);
        if (!(r * c)) bad('novalues');
        const spacing = (v, len) => {
          if (v === undefined) return 1;
          const x = vector(v);
          if (x.length !== 1 && x.length !== len) bad('spacing');
          return x.length === 1 ? x[0] : x;
        };
        const kindOf = (v) => (mm.isTyped(v) ? v.kind : 'double');
        const kinds = [args[0], args[1], args.length > 2 ? args[2] : args[1]].map(kindOf);
        const near = kinds.includes('single') ? Math.fround : (v) => v;
        const flat = r === 1 || c === 1;
        if (!flat && args.length === 2 && mm.numel(args[1]) !== 1) bad('spacing');
        const across = spacing(args[1], flat ? r * c : c);
        const down = flat ? across : spacing(args.length > 2 ? args[2] : args[1], r);
        const quarter = (v) => {
          if (flat) return mm.map1((x) => x / 2, lanes(v, r === 1 ? 2 : 1, (x) => bends(x, across, kinds[0], kinds[1])));
          return mm.map2((x, y) => near(near(x + y) / 2), lanes(v, 1, (x) => bends(x, down, kinds[0], kinds[2])), lanes(v, 2, (x) => bends(x, across, kinds[0], kinds[1])));
        };
        if (!mm.isComplex(f)) return [quarter(f)];
        const [re, im] = [mm.realOf(f), mm.cmap1((x, y) => y, f)].map((v) => mm.values(quarter(v)));
        return [mm.narrow(mm.cplx(r, c, Float64Array.from(re), Float64Array.from(im)))];
      }
      case 'fftshift': case 'ifftshift': {
        const x = mm.isLogical(args[0]) || mm.isBox(args[0]) ? args[0] : numbers(args[0], true);
        const [r, c] = mm.shape(x);
        if (above(args[1])) return [x];
        const dim = args.length > 1 ? dimension(args[1]) : 0;
        const by = (len, d) => (dim && dim !== d ? 0 : name === 'fftshift' ? Math.ceil(len / 2) : Math.floor(len / 2));
        const [sr, sc] = [by(r, 1), by(c, 2)];
        return [r * c ? moved(x, r, c, (i, j) => ((i + sr) % r) * c + ((j + sc) % c)) : x];
      }
      case 'fft2': case 'ifft2': {
        // ifft2 takes 'symmetric' or 'nonsymmetric' as its last value.
        const given = args.slice();
        let how = 'nonsymmetric';
        if (name === 'ifft2' && args.length > 1 && (mm.isChar(args[args.length - 1]) || mm.isStr(args[args.length - 1]))) {
          how = wordIn(given.pop(), ['symmetric', 'nonsymmetric']);
          if (!how) bad('ifftopt');
        }
        const x = numbers(given[0], true);
        if (given.length === 2) bad('fft2size');
        if (given.length > 3) bad('ifftopt');
        const [r, c] = mm.shape(x);
        const [rows, cols] = given.length > 2 ? given.slice(1).map((v) => numbers(v)) : [r, c];
        if (given.length < 3 && !(rows * cols)) return [x];
        for (const size of [rows, cols]) if (mm.isMat(size) || !Number.isInteger(size) || size < 1 || size > mm.MAX) bad('integer');
        if (rows * cols > mm.MAX) bad('big');
        const [re, im] = [mm.values(x), mm.imagOf(x)].map((d) => {
          const out = new Float64Array(rows * cols);
          for (let i = 0; i < Math.min(r, rows); i++) for (let j = 0; j < Math.min(c, cols); j++) out[i * cols + j] = d[i * c + j];
          return out;
        });
        // Conjugate symmetry in two dimensions: the value at (-i, -j), counted round the ends, is the conjugate of the one
        // at (i, j). halve writes the second of each pair, down the columns, from the first one.
        const twin = (i, j) => [(rows - i) % rows, (cols - j) % cols];
        const halve = (a, b) => {
          for (let j = 0; j < cols; j++) {
            for (let i = 0; i < rows; i++) {
              const [p, q] = twin(i, j);
              const [from, to] = [i * cols + j, p * cols + q];
              if (from === to) b[to] = 0;
              else if (j < q || (j === q && i < p)) { a[to] = a[from]; b[to] = -b[from]; }
            }
          }
        };
        const same = () => {
          for (let i = 0; i < rows; i++) {
            for (let j = 0; j < cols; j++) {
              const [p, q] = twin(i, j);
              if (re[i * cols + j] !== re[p * cols + q] || im[i * cols + j] !== -im[p * cols + q]) return false;
            }
          }
          return true;
        };
        if (how === 'symmetric') halve(re, im);
        // As fft and ifft: of a real x the result is conjugate symmetric, and of a conjugate symmetric x it is real.
        const real = im.every((t) => t === 0);
        const even = how === 'symmetric' || same();
        const one = name === 'fft2' ? 'fft' : 'ifft';
        const out = A.fourier.fourier(one, [A.fourier.fourier(one, [mm.cplx(rows, cols, re, im), rows, 1], bad), cols, 2], bad);
        const [outR, outI] = [Float64Array.from(mm.values(out)), Float64Array.from(mm.imagOf(out))];
        if (real) halve(outR, outI);
        if (even) outI.fill(0);
        return [mm.narrow(mm.cplx(rows, cols, outR, outI))];
      }
      case 'xcorr': {
        const rest = args.slice(1);
        let scale = 'none';
        // The first letters of a word are enough, as MATLAB.
        if (rest.length && word(rest[rest.length - 1]) !== null) scale = wordIn(rest.pop(), ['none', 'biased', 'unbiased', 'normalized', 'coeff']);
        if (scale === 'coeff') scale = 'normalized';
        if (!scale || rest.length > 2) bad('corropt');
        // Of a matrix: every column with every column, each pair in a column of the result.
        const wide = numbers(args[0]);
        const [height, width] = mm.shape(wide);
        if (height > 1 && width > 1) {
          if (rest.length > 1 || (rest.length && mm.numel(numbers(rest[0])) !== 1)) bad('corropt');
          if (width * width * (2 * height - 1) > mm.MAX) bad('big', name, mm.MAX);
          const lane = (j) => column(Array.from({ length: height }, (_, i) => wide.data[i * width + j]));
          const all = Array.from({ length: width * width }, (_, k) => run(name, [lane(Math.floor(k / width)), lane(k % width), ...rest, mm.text(scale)], 2, bad, moved));
          const long = mm.numel(all[0][0]);
          return [mm.tidy(new mm.Mat(long, all.length, Float64Array.from({ length: long * all.length }, (_, k) => mm.values(all[k % all.length][0])[Math.floor(k / all.length)]))), all[0][1]];
        }
        const x = vector(args[0]);
        let y = x;
        let most;
        if (rest.length && (rest.length === 2 || mm.numel(numbers(rest[0])) !== 1)) y = vector(rest.shift());
        if (!x.length && args.length === 1) return [args[0], mm.empty()];
        if (!x.length && !y.length) bad('novalues');
        const len = Math.max(x.length, y.length);
        if (rest.length) {
          most = Math.abs(single(rest[0]));
          if (!Number.isInteger(most)) bad('maxlag');
        } else most = len - 1;
        if (scale !== 'none' && x.length !== y.length) bad('corrlen');
        if (2 * most + 1 > mm.MAX) bad('big', name, mm.MAX);
        if ((2 * most + 1) * Math.min(x.length, y.length) > mm.WORK) bad('big', name, mm.MAX);
        const lags = Array.from({ length: 2 * most + 1 }, (_, k) => k - most);
        const over = scale === 'normalized' ? Math.sqrt(dot(x, x) * dot(y, y)) : 1;
        const r = lags.map((m) => {
          const from = Math.max(0, -m);
          const to = Math.max(from, Math.min(y.length, x.length - m));
          const s = dot(x.slice(from + m, to + m), y.slice(from, to));
          // A lag from the length on has no pair of values: 0 with every scale, and not 0 / 0.
          if (Math.abs(m) >= len) return 0;
          if (scale === 'unbiased') return s / (len - Math.abs(m));
          return scale === 'biased' ? s / len : scale === 'normalized' ? s / over : s;
        });
        // One value with a vector gives a column, as MATLAB.
        return [x.length === 1 && r.length > 1 ? column(r) : like(args[0], r), row(lags)];
      }
      case 'hann': case 'hamming': {
        // The length is rounded, and [] is 0, as MATLAB.
        const len = none(args[0]) ? 0 : Math.round(single(args[0]));
        if (!Number.isInteger(len) || single(args[0]) < 0) bad('winlen');
        if (len > mm.MAX) bad('big', name, mm.MAX);
        const how = none(args[1]) ? 'symmetric' : wordIn(args[1], ['symmetric', 'periodic']);
        if (!how) bad('winopt');
        const over = how === 'periodic' ? len : len - 1;
        if (len === 1) return [1];
        return [column(Array.from({ length: len }, (_, k) => {
          if (name === 'hamming') return 0.54 - 0.46 * A.fourier.turn(k, over)[0];
          // sin^2 keeps the digits near 0, and the cosine gives 0.5 and 1 exactly.
          const c = A.fourier.turn(k, over)[0];
          const s = A.fourier.turn(k, 2 * over)[1];
          return c < 0.5 ? 0.5 - 0.5 * c : s * s;
        }))];
      }
      case 'butter': {
        const order = single(args[0]);
        if (!Number.isInteger(order) || order < 1 || order > 100) bad('butterorder');
        const words = args.slice(2).map((v) => (word(v) || '').toLowerCase());
        const digital = words[words.length - 1] !== 's';
        if (!digital) words.pop();
        const w = vector(args[1]);
        const pair = w.length === 2;
        if (words.length > 1 || (words.length && !(pair ? ['bandpass', 'stop'] : ['low', 'high']).includes(words[0]))) bad('buttertype');
        if ((!pair && w.length !== 1) || !w.every((v) => v > 0 && v < (digital ? 1 : Infinity)) || (pair && !(w[0] < w[1]))) bad(digital ? 'butterfreq' : 'butteranalog');
        const f = butterworth(order, w, words[0] || (pair ? 'bandpass' : 'low'), digital);
        if (n < 3) return [row(f.b), row(f.a)];
        return [f.z.length ? pairs(f.z, true) : new mm.Mat(0, 1), pairs(f.p, true), f.k];
      }
      case 'freqz': {
        // Real or complex coefficients, as pairs of lists: the real and the imaginary parts.
        const parts = (v) => {
          const x = numbers(v, true);
          const [r, c] = mm.shape(x);
          if (r * c && r !== 1 && c !== 1) bad('vector');
          if (Array.from(mm.values(mm.realOf(x))).some((v_) => Math.abs(v_) === Infinity)) bad('finite');
          return { length: r * c, re: Array.from(mm.values(mm.realOf(x))), im: mm.isComplex(x) ? Array.from(mm.imagOf(x)) : null };
        };
        const [b, a] = [parts(args[0]), parts(args[1])];
        const rest = args.slice(2);
        const grid = rest.length && word(rest[0]) === null ? rest.shift() : new mm.Mat(0, 0);
        let whole = false;
        if (rest.length && word(rest[0]) !== null) {
          if (wordIn(rest.shift(), ['whole']) === null) bad('freqopt');
          whole = true;
        }
        const rate = rest.length ? single(rest.shift()) : null;
        if (rest.length || (rate !== null && !(rate > 0 && rate < Infinity))) bad('freqopt');
        const places = none(grid) ? [512] : vector(grid);
        let w;
        let angle; // [cos, sin] of j times the angle of point k
        if (places.length === 1) {
          const count = places[0];
          if (!Number.isInteger(count) || count < 1) bad('freqopt');
          if (count > mm.MAX) bad('big', name, mm.MAX);
          const den = whole ? count : 2 * count;
          const step = (rate === null ? (whole ? 2 * Math.PI : Math.PI) : whole ? rate : rate / 2) / count;
          w = Array.from({ length: count }, (_, k) => k * step);
          angle = (k, j) => A.fourier.turn((k * j) % den, den);
        } else {
          if (whole || !places.length) bad('freqopt');
          w = places;
          const x = rate === null ? w : w.map((v) => (2 * Math.PI * v) / rate);
          const far = Math.max(a.length, b.length) - 1;
          if (!x.every((v) => Math.abs(v) * Math.max(far, 1) <= 1e6)) bad('freqrange');
          angle = (k, j) => circle(x[k] * j);
        }
        if (w.length * (a.length + b.length) > mm.WORK / 10) bad('big', name, mm.MAX);
        const sum = (p, k) => {
          const at = p.re.map((_, j) => angle(k, j));
          const [co, si] = [at.map((v) => v[0]), at.map((v) => v[1])];
          const real = [dot(p.re, co), -dot(p.re, si)];
          return p.im ? [real[0] + dot(p.im, si), real[1] + dot(p.im, co)] : real;
        };
        // Frequencies given in a row give rows, as MATLAB. A count of points gives columns.
        const flat = places.length > 1 && mm.shape(grid)[0] === 1;
        return [pairs(w.map((_, k) => cdiv(sum(b, k), sum(a, k))), !flat), flat ? row(w) : column(w)];
      }
      case 'filtfilt': {
        if (args.some(mm.isChar)) bad('text');
        if (args.some((v) => none(v))) return [mm.empty()];
        const [b, a] = filter(args[0], args[1]);
        const x = numbers(args[2]);
        const dim = A.data.firstDim(x);
        const pad = 3 * (b.length - 1);
        if (mm.shape(x)[dim - 1] <= pad || !mm.numel(x)) bad('filtlen', name, pad);
        if (dot(a, a.map(() => 1)) === 0) bad('filtsum');
        return [lanes(x, dim, (v) => bothWays(b, a, v))];
      }
      case 'detrend': {
        const x = numbers(args[0]);
        const how = args.length > 1 ? word(args[1]) : 'linear';
        const degree = how === null ? single(args[1]) : { constant: 0, linear: 1 }[how.toLowerCase()];
        if (!Number.isInteger(degree) || degree < 0 || degree > 20) bad('detrendn');
        return [lanes(x, A.data.firstDim(x), (v) => (v.length ? flatten(v, degree) : v))];
      }
      default: {
        // unwrap(P, tol, dim)
        const x = numbers(args[0]);
        // NaN counts as pi, as MATLAB.
        const jump = none(args[1]) || Number.isNaN(args[1]) ? Math.PI : single(args[1]);
        if (Number.isNaN(jump)) bad('jump');
        if (above(args[2])) return [x];
        const dim = args.length > 2 ? dimension(args[2]) : A.data.firstDim(x);
        return [lanes(x, dim, (v) => unwrapped(v, Math.max(jump, Math.PI)))];
      }
    }
  };

  A.signal = { FUNCTIONS, outputs, run, butterworth, times, divide, fractions, together, fromRoots, circle, tangent };
})(globalThis.Alisti = globalThis.Alisti || {});
