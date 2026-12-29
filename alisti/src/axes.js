/*
  Alisti Engine

  Copyright (c) 2026, Augusto Damasceno.
  All rights reserved.

  SPDX-License-Identifier: BSD-2-Clause
*/
// The open figures, the axes in each one and what each axes holds, with the ends and the ticks of an axis. The worker keeps
// one of these, so that r = xlim knows what was drawn, and the page keeps another and draws from it. Both take the same results
// of the engine, in the same order. The rules for the ends come from calls typed in MATLAB R2026b (tests/matlab_values.json).

(function (A) {
  'use strict';

  const BIG = Number.MAX_VALUE;
  const MAX_SERIES = 9;
  const SHADED = new Set(['imagesc', 'surf', 'mesh', 'contour', 'contourf']);
  const FLAT = new Set(['contour', 'contourf']);
  const SOLID = new Set(['plot3', 'scatter3', 'surf', 'mesh']);
  const BARS = new Set(['bar', 'barh', 'histogram']);
  const LINES = new Set(['plot', 'semilogx', 'semilogy', 'loglog', 'fplot', 'area']);

  // Every object of a figure has a number, its id, which h = plot(...) keeps. An axes takes nine of them, its own and one for each
  // part it has, in this order, and a figure two, its own and that of sgtitle.
  const PARTS = ['axes', 'title', 'xlabel', 'ylabel', 'zlabel', 'yright', 'legend', 'colorbar'];
  // A new y axis of the axes a, whose label takes 1.1 times the FontSize of a, and its FontWeight.
  const styleIn = (a) => (a && (a.font || a.weight) ? { ...(a.font && { size: 1.1 * a.font }), ...(a.weight && { weight: a.weight }) } : undefined);
  const newSide = (a) => ({ logy: false, ylabel: '', ylabelStyle: styleIn(a), limits: {}, ticks: {}, names: {} });
  const labels = (a) => [[a, 'xlabel'], [a, 'ylabel'], [a, 'zlabel'], [a.right, 'ylabel']];
  const newAxes = (cmap = null) => ({
    series: [], logx: false, logy: false, title: '', xlabel: '', ylabel: '', zlabel: '', legend: undefined, grid: 'default',
    limits: {}, texts: [], crosses: [], off: false, view: null, colorbar: false, reverse: false, aspect: 'normal',
    polar: false, cmap, pie: false, logz: false, ticks: {}, names: {}, yy: false, side: 'left', right: newSide(), hold: false,
    id: 0, rank: 0, heads: null, tag: '', user: undefined, turns: 0, ghost: false, marks: undefined, picked: undefined, out: undefined, exact: null,
    font: undefined, weight: undefined, thick: undefined, box: false, minor: undefined, links: undefined, legendSize: undefined, spot: undefined, flow: undefined,
  });
  // The place of an axes in its figure, the higher the nearer to the front: the last one made, or the one that axes(a) took last.
  const rankOf = (a) => a.rank || a.id || 0;
  // What the legend names: the lines, markers and bars, and the lines of xline and yline, in the order they were drawn. picked: the
  // ones that legend(names) or legend(h, names) named, which come first, and out: those that call left out. A line drawn later
  // joins them, as MATLAB.
  const entries = (a) => {
    const every = [...(a.all || a.series).filter((sr) => sr.k >= 0), ...(a.every || a.crosses)].sort((p, q) => p.id - q.id);
    if (!a.picked) return every;
    return [...a.picked.map((id) => every.find((v) => v.id === id)).filter(Boolean), ...every.filter((v) => !a.picked.includes(v.id) && !a.out.includes(v.id))];
  };
  // Each entry with its name, { sr, name }: its DisplayName, or data1, data2... for those with none. With no legend asked, the
  // lines of the plot, and null for one with no name.
  const named = (a) => {
    if (a.legend !== 'show') return (a.all || a.series).filter((sr) => sr.k >= 0).map((sr) => ({ sr, name: sr.name || null }));
    let n = 0;
    return entries(a).map((sr) => ({ sr, name: sr.name === undefined ? `data${n += 1}` : sr.name }));
  };
  // legend(names) and legend(h, names) name the lines, where from are the ids of h, and legend alone shows the names they have.
  // Names past the lines go nowhere. null takes the legend away.
  const legendTo = (a, names, from) => {
    if (names === null) { Object.assign(a, { legend: null, picked: undefined, out: undefined, legendSize: undefined, spot: undefined, flow: undefined }); return; }
    if (names === 'show' && !from && a.legend === 'show') return;
    const every = entries({ ...a, picked: undefined });
    const list = (from ? from.map((id) => every.find((v) => v.id === id)).filter(Boolean) : every).slice(0, names === 'show' ? Infinity : names.length);
    if (names !== 'show') list.forEach((v, k) => { v.name = names[k]; });
    Object.assign(a, { legend: 'show', picked: list.map((v) => v.id), out: every.filter((v) => !list.includes(v)).map((v) => v.id) });
  };
  // An axes with plot3, surf or mesh, or one turned by view, is drawn in 3-D.
  const solid = (a) => Boolean(a.view) || a.series.some((sr) => sr.z && !FLAT.has(sr.kind) && sr.kind !== 'patch');

  // The axes with what it shows: without the lines, texts and titles whose Visible is off. all keeps every line, for its number.
  const seen = (a) => {
    const shown = (list) => list.filter((v) => !v.hidden);
    const words = ['title', 'xlabel', 'ylabel', 'zlabel'].filter((d) => a.marks && a.marks[d] && a.marks[d].hidden && a[d]);
    const right = a.marks && a.marks.yright && a.marks.yright.hidden && a.right.ylabel;
    if (!words.length && !right && ![a.series, a.texts, a.crosses].some((list) => list.some((v) => v.hidden))) return a;
    return { ...a, all: a.series, every: a.crosses, series: shown(a.series), texts: shown(a.texts), crosses: shown(a.crosses), ...Object.fromEntries(words.map((d) => [d, ''])), ...(right && { right: { ...a.right, ylabel: '' } }) };
  };
  // The directions of the grid: { x, y, z }. With no grid asked the page draws the lines of y in a flat axes and all of them in a 3-D
  // one, and here they are off, as in MATLAB.
  const gridOf = ({ grid }) => (typeof grid === 'object' ? grid : Object.fromEntries(['x', 'y', 'z'].map((d) => [d, grid === true])));
  const gridFrom = (g) => (g.x === g.y && g.y === g.z ? g.x : g);

  // ----- the ends of an axis -----
  // The most steps between the ends of an axis. In MATLAB they go with the size of the axes: these are those of a figure of the usual
  // size, with a grid of m rows and k columns.
  const mostOf = (d, [m, k], deep) => {
    if (deep) return { x: m > 1 && k > 1 ? 2 : m > 1 || k > 1 ? 4 : 5, y: k > 1 ? 2 : 4, z: m > 1 ? 2 : k > 1 ? 7 : 6 }[d];
    return d === 'x' ? [m > 1 ? 10 : 9, 4, 2, 2][k - 1] : [10, 5, 4, 3][m - 1];
  };
  // The same for the powers of ten of a log axis.
  const mostLog = (d, [m, k], deep) => (deep || (d === 'x' ? k : m) > 1 ? 2 : d === 'x' ? 6 : 8);
  // An end goes out to the next tick when that adds up to a quarter of the range. Otherwise it stays at the data.
  const WASTE = 0.25;
  const CLOSE = 1e-9;
  // A single value gets 1 on each side. A range of a few steps of the doubles gets 1.5e-13 of its size, and does not grow.
  const roomy = (lo, hi) => {
    const size = Math.max(Math.abs(lo), Math.abs(hi));
    const room = Math.max(1.5e-13 * size, 1.5e-308);
    if (lo === hi && room < 1) return [lo - 1, hi + 1, true];
    if (lo === hi || hi / 2 - lo / 2 < room) return [Math.max(-BIG, lo / 2 + hi / 2 - room), Math.min(BIG, lo / 2 + hi / 2 + room), false];
    return [lo, hi, true];
  };
  const POWER = (k) => Number(`1e${k}`);
  // The ticks around lo and hi: the smallest step of 1, 2 or 5 times a power of ten that takes at most this many steps. When 5 leaves
  // less room at the ends than 2, it is 5. count steps from first; on and end say if lo and hi are ticks already.
  const stepOf = (lo, hi, most, least = -400) => {
    const wide = hi - lo;
    const at = (m, k) => {
      const step = m * POWER(k);
      const q = lo / step;
      const on = Math.abs(q - Math.round(q)) < CLOSE;
      const first = on ? Math.round(q) : Math.floor(q);
      const last = on ? first + Math.ceil(wide / step) : Math.ceil(hi / step - CLOSE);
      return { step, first, count: last - first, on, end: Math.abs(last - hi / step) < CLOSE };
    };
    for (let k = Math.max(least, Math.floor(Math.log10(wide / most)) - 1); ; k++) {
      for (const m of [1, 2, 5]) {
        const t = at(m, k);
        if (!(t.step > 0) || t.count > most) continue;
        const five = m === 2 ? at(5, k) : t;
        return five.count > 1 && five.count * five.step < t.count * t.step * (1 - CLOSE) ? five : t;
      }
    }
  };
  const inside = (ticks, lo, hi, step) => ticks.filter((t) => t >= lo - step * CLOSE && t <= hi + step * CLOSE);
  // The ends and the ticks of an axis from low to high. tight: the ends stay at the data.
  const linear = (low, high, most, tight = false) => {
    let [lo, hi, grows] = roomy(low, high);
    // Past half of the largest double the range is not a number: the steps are those of a tenth of it.
    const big = Number.isFinite(hi - lo) ? 1 : 10;
    const t = stepOf(lo / big, hi / big, most);
    const step = t.step * big;
    const from = t.on ? lo / big : t.first * t.step;
    const at = Array.from({ length: t.count + 1 }, (_, i) => from + i * t.step);
    if (grows && !tight) {
      const wide = (hi / big - lo / big) * WASTE;
      const [low1, high1] = [lo / big, hi / big];
      if (!t.on && low1 - from <= wide) lo = Math.max(-BIG, from * big);
      if (!t.end && at[t.count] - high1 <= wide) hi = Math.min(BIG, at[t.count] * big);
    }
    return { lo, hi, step, ticks: inside(at.map((v) => v * big).filter(Number.isFinite), lo, hi, step), log: false };
  };
  // A log axis: the ticks are powers of ten, and its ends go out to them by the same rule. A range inside one decade goes out only
  // when its other end is a power of ten, hi of a decade from 1 up and lo of one below 1. One from 0.1 to 10 does not go out. With
  // fewer than two powers of ten and less than a decade, the ticks are those of a linear axis.
  const logarithmic = (low, high, most, plain, tight = false) => {
    let [lo, hi] = low === high ? [Math.max(5e-324, low / 10), Math.min(BIG, high * 10)] : [low, high];
    const [from, to] = [Math.log10(lo), Math.log10(hi)];
    const near = (l) => (Math.abs(l - Math.round(l)) < 1e-12 ? Math.round(l) : l);
    const t = stepOf(near(from), near(to), most, 0);
    const powers = Array.from({ length: t.count + 1 }, (_, i) => Math.round((t.first + i) * t.step)).filter((k) => k >= -323 && k <= 308);
    const start = Math.floor(near(from));
    const decades = Math.ceil(near(to)) - start;
    const goes = [true, true];
    if (decades === 1) { goes[0] = start >= 0 && t.end; goes[1] = start < 0 && t.on; }
    if (decades === 2 && start === -1) goes.fill(false);
    if (!tight) {
      const wide = (to - from) * WASTE;
      if (goes[0] && !t.on && from - powers[0] <= wide) lo = Math.min(lo, POWER(powers[0]));
      if (goes[1] && !t.end && powers[powers.length - 1] - to <= wide) hi = Math.max(hi, POWER(powers[powers.length - 1]));
    }
    const ticks = powers.map(POWER).filter((v) => v >= lo && v <= hi);
    if (ticks.length < 2 && hi / lo < 10 * (1 - CLOSE)) return { ...linear(lo, hi, plain, true), log: true, plain: true };
    return { lo, hi, step: t.step, ticks, log: true };
  };
  // Ends that are not numbers, as a session file may bring, are 0 and 1, or 1 and 10.
  const axis = (from, to, log, most, tight = false, plain = 9) => {
    const [lo, hi] = Number.isFinite(from) && Number.isFinite(to) && from <= to && !(log && from <= 0) ? [from, to] : log ? [1, 10] : [0, 1];
    return log ? logarithmic(lo, hi, most, plain, tight) : linear(lo, hi, most, tight);
  };

  // ----- what a series takes of the axes -----
  const wider = (to, d, v) => { if (Number.isFinite(v)) to[d] = to[d] ? [Math.min(to[d][0], v), Math.max(to[d][1], v)] : [v, v]; };
  // The bars of a group stand side by side. In MATLAB n groups of bars fill min(0.8, n / (n + 1.5)) of the place, and the axis goes
  // on for 0.8 of the place of one bar.
  // The places in order, each once: b.XData = [3 1 2] may leave them in any order.
  const barPlaces = (at) => [...new Set(at)].filter(Number.isFinite).sort((x, y) => x - y);
  const barShare = (places, n) => {
    let gap = Infinity;
    for (let i = 1; i < places.length; i++) gap = Math.min(gap, places[i] - places[i - 1]);
    return ((n > 1 ? Math.min(0.8, n / (n + 1.5)) : 1) / n) * (Number.isFinite(gap) ? gap : 1);
  };
  // From where to where a bar of a series goes, from its place: the k-th one of a group of n.
  const barPlace = (sr) => {
    const [k, n] = sr.group || [0, 1];
    const each = barShare(barPlaces(sr.kind === 'barh' ? sr.y : sr.x), n);
    const half = ((sr.wide === undefined ? 0.8 : sr.wide) * each) / 2;
    const mid = (k - (n - 1) / 2) * each;
    return [mid - half, mid + half];
  };
  const barRoom = (list, sr, tight) => {
    const at = barPlaces(list);
    const n = sr.group ? sr.group[1] : 1;
    const each = barShare(at, n);
    const half = ((n - 1) * each + (sr.wide === undefined ? 0.8 : sr.wide) * each) / 2;
    const beside = half + (tight ? 0 : 0.8 * each);
    return [at[0] - beside, at[at.length - 1] + beside];
  };
  // free: the data, whose ends go out to the ticks. kept: ends that stay as they are, as the room beside the bars and the edge of an
  // image. seen(x, y) says if a point counts, when the other axis has limits of its own.
  const spanOf = (list, { logx = false, logy = false, view = {}, tight = {} } = {}) => {
    const free = {};
    const kept = {};
    const within = (range, v) => !range || (v >= range[0] && v <= range[1]);
    const good = (x, y) => Number.isFinite(x) && Number.isFinite(y) && !(logx && x <= 0) && !(logy && y <= 0);
    for (const sr of list) {
      const { kind, x, y } = sr;
      let shows = false;
      const point = (px, py) => {
        if (!good(px, py)) return;
        shows = shows || (within(view.y, py) && within(view.x, px));
        if (within(view.y, py)) wider(free, 'x', px);
        if (within(view.x, px)) wider(free, 'y', py);
      };
      if (kind === 'imagesc') {
        const side = (ends, d) => [Math.min(ends[0], ends[1]) - Math.abs(d) / 2, Math.max(ends[0], ends[1]) + Math.abs(d) / 2];
        for (const [d, v] of [...side(x, sr.dx).map((v) => ['x', v]), ...side(y, sr.dy).map((v) => ['y', v])]) wider(kept, d, v);
        continue;
      }
      if (FLAT.has(kind)) {
        for (let i = 0; i < x.length; i++) if (good(x[i], y[i])) { wider(kept, 'x', x[i]); wider(kept, 'y', y[i]); }
        continue;
      }
      if (kind === 'boxplot') {
        for (const v of [0.5, x.length + 0.5]) wider(kept, 'x', v);
        // A twentieth of room past the values, and a half for a single value.
        // The notches count, drawn or not: 1.57 (q3 - q1) / sqrt(n) on each side of the median.
        const of = {};
        const notch = Array.from(y, (v, i) => (1.57 * (sr.q3[i] - sr.q1[i])) / Math.sqrt(sr.count ? sr.count[i] : Infinity));
        for (const part of [sr.low, sr.high, sr.outy, y.map((v, i) => v - notch[i]), y.map((v, i) => v + notch[i])]) for (const v of part) if (!(logy && v <= 0)) wider(of, 'y', v);
        if (of.y) { const more = of.y[1] > of.y[0] ? 0.05 * (of.y[1] - of.y[0]) : 0.5; for (const v of [of.y[0] - more, of.y[1] + more]) if (!(logy && v <= 0)) wider(kept, 'y', v); }
        continue;
      }
      if (kind === 'pie') {
        for (const d of ['x', 'y']) { wider(kept, d, -1.2); wider(kept, d, 1.2); }
        continue;
      }
      if (kind === 'quiver') {
        for (let i = 0; i < x.length; i++) if (good(x[i] + sr.u[i], y[i] + sr.v[i])) { point(x[i], y[i]); point(x[i] + sr.u[i], y[i] + sr.v[i]); }
        continue;
      }
      if (BARS.has(kind)) {
        const [at, up] = kind === 'barh' ? ['y', 'x'] : ['x', 'y'];
        const logged = up === 'x' ? logx : logy;
        const places = sr[at];
        if (!places.length) continue;
        const ends = sr.edges ? [sr.edges[0], sr.edges[sr.edges.length - 1]] : barRoom(places, sr, tight[at]);
        const more = sr.edges && !tight[at] ? 0.05 * (ends[1] - ends[0]) : 0;
        for (const v of [ends[0] - more, ends[1] + more]) if (!((at === 'x' ? logx : logy) && v <= 0)) wider(kept, at, v);
        for (let i = 0; i < places.length; i++) {
          if (!within(view[at], places[i])) continue;
          for (const v of [sr[up][i], sr.foot ? sr.foot[i] : 0]) if (Number.isFinite(sr[up][i]) && !(logged && v <= 0)) wider(free, up, v);
        }
        continue;
      }
      // The x axis of fplot is its interval. Near a pole it shows the middle of its values.
      const shown = (v) => !sr.room || (v >= sr.room[0] && v <= sr.room[1]);
      if (kind === 'fplot') for (const v of x) if (Number.isFinite(v) && !(logx && v <= 0)) wider(kept, 'x', v);
      for (let i = 0; i < x.length; i++) {
        if (!good(x[i], y[i]) || !shown(y[i])) continue;
        point(x[i], y[i]);
        if (sr.y0 && kind === 'area') point(x[i], sr.y0[i]);
        for (const [part, d, turn] of [['yneg', 1, -1], ['ypos', 1, 1], ['xneg', 0, -1], ['xpos', 0, 1]]) if (sr[part] && Number.isFinite(sr[part][i])) point(d ? x[i] : x[i] + turn * sr[part][i], d ? y[i] + turn * sr[part][i] : y[i]);
        // Where a line crosses the limits of the other axis, its value there counts.
        if (LINES.has(kind) && i && good(x[i - 1], y[i - 1]) && shown(y[i - 1])) {
          for (const [d, p, q] of [['x', x, y], ['y', y, x]]) {
            if (!view[d]) continue;
            for (const v of view[d]) {
              if (!Number.isFinite(v) || !(Math.min(p[i - 1], p[i]) < v && v < Math.max(p[i - 1], p[i]))) continue;
              wider(free, d === 'x' ? 'y' : 'x', q[i - 1] + ((v - p[i - 1]) / (p[i] - p[i - 1])) * (q[i] - q[i - 1]));
            }
          }
        }
      }
      if (kind === 'stem' && x.length > 1 && shows && !tight.x) {
        let [lo, hi] = [Infinity, -Infinity];
        for (let i = 0; i < x.length; i++) if (good(x[i], y[i])) { lo = Math.min(lo, x[i]); hi = Math.max(hi, x[i]); }
        const more = (0.8 * (hi - lo)) / x.length;
        if (hi > lo) for (const v of [lo - more, hi + more]) if (!(logx && v <= 0)) wider(kept, 'x', v);
      }
      if (kind === 'stem' && !logy && shows) wider(free, 'y', 0);
    }
    return { free, kept };
  };
  // A stem alone keeps the room beside its places, and fplot its interval, so they do not go out to the ticks.
  const settled = (list) => list.length > 0 && list.every((sr) => sr.kind === 'fplot' || (sr.kind === 'stem' && sr.x.length > 1));

  // ----- the axes -----
  const given = (set) => (Array.isArray(set) ? [set[0] ?? -Infinity, set[1] ?? Infinity] : null);
  // The ends and the ticks of axis d (x, y or z) of the axes a: { lo, hi, step, ticks, log }. side: 'right' for the y axis that
  // yyaxis adds. grid: the rows and the columns of the figure.
  const ends = (every, d, { side = 'left', grid = [1, 1] } = {}) => {
    const a = seen(every);
    const right = side === 'right' && d === 'y';
    const own = right ? a.right : a;
    const set = own.limits[d];
    const log = Boolean(d === 'x' ? a.logx : d === 'y' ? own.logy : a.logz);
    const deep = solid(a);
    const [m, k] = [Math.min(4, grid[0]), Math.min(4, grid[1])];
    // Seen from above, a 3-D axes has the room of a flat one.
    const tilted = deep && !(a.view && a.view[1] === 90 && d !== 'z');
    const plain = mostOf(d, [m, k], tilted);
    const most = log ? mostLog(d, [m, k], tilted) : plain;
    const fixed = given(set);
    const whole = fixed && Number.isFinite(fixed[0]) && Number.isFinite(fixed[1]);
    if (whole && fixed[0] < fixed[1] && !(log && fixed[0] <= 0)) return { ...axis(fixed[0], fixed[1], log, most, true, plain), lo: fixed[0], hi: fixed[1] };
    const tight = set === 'tight';
    let free = null;
    let kept = null;
    if (deep) {
      // A flat plot in a 3-D axes lies at z = 0.
      const to = {};
      for (const sr of a.series) {
        if (d !== 'z' && (sr.kind === 'imagesc' || BARS.has(sr.kind))) {
          const { free: g, kept: h } = spanOf([sr], { logx: a.logx, logy: a.logy });
          for (const q of [g[d], h[d]]) if (q) for (const v of q) wider(to, 'v', v);
        } else if (sr[d]) { for (let i = 0; i < sr[d].length; i++) if (!(log && sr[d][i] <= 0)) wider(to, 'v', sr[d][i]); } else if (d === 'z' && !log) wider(to, 'v', 0);
      }
      free = to.v || null;
    } else if (d === 'z') free = a.series.length ? [0, 0] : null;
    else {
      const mine = (v) => (v.side === 'right') === right;
      const list = a.series.filter((v) => d === 'x' || mine(v));
      const view = d === 'x' ? { y: given(a.limits.y) } : { x: given(a.limits.x) };
      const found = spanOf(list, { logx: a.logx, logy: own.logy, view, tight: { [d]: tight } });
      if (d === 'x' && settled(list) && found.kept.x) found.free.x = null;
      free = found.free[d] || null;
      kept = found.kept[d] || null;
      const to = { v: free };
      for (const c of a.crosses) if (c.d === d && (d === 'x' || mine(c))) for (const v of c.at) if (!(log && v <= 0)) wider(to, 'v', v);
      free = to.v || null;
    }
    if (!free && !kept) free = log ? [1, 10] : [0, 1];
    const base = free ? axis(free[0], free[1], log, most, tight, plain) : { lo: Infinity, hi: -Infinity };
    let [lo, hi] = kept ? [Math.min(base.lo, kept[0]), Math.max(base.hi, kept[1])] : [base.lo, base.hi];
    if (fixed) { if (Number.isFinite(fixed[0])) lo = fixed[0]; if (Number.isFinite(fixed[1])) hi = fixed[1]; }
    if (!(lo < hi)) hi = lo + 1;
    return !kept && !fixed ? base : { ...axis(lo, hi, log, most, true, plain), lo, hi };
  };
  // The limits of the colors: those of clim or of imagesc, or the smallest and the largest value. contour and contourf go from the
  // first level to the last one.
  const levelEnds = (sr) => { const c = A.figure.climOf(sr.z); return c && sr.levels.length ? [sr.levels[0], sr.levels[sr.levels.length - 1]] : c; };
  const colors = (a) => {
    if (a.limits.c) return [...a.limits.c];
    const to = {};
    for (const sr of seen(a).series) {
      const { kind } = sr;
      const own = sr.c && (kind === 'imagesc' || kind === 'patch' || kind.startsWith('scatter') || (sr.flat && BARS.has(kind))) ? sr.c : kind === 'surf' || kind === 'mesh' ? sr.c || sr.z : null;
      const c = FLAT.has(kind) ? levelEnds(sr) : own && A.figure.climOf(own);
      if (c) for (const v of c) wider(to, 'v', v);
    }
    const [lo, hi] = to.v || [0, 1];
    return lo < hi ? [lo, hi] : [lo - 1, hi + 1];
  };
  // The ends of the radius of polar axes: from 0 to the tick past the largest one. When all are the same, to 1 past it.
  const radius = (a) => {
    if (Array.isArray(a.limits.r)) return { ...axis(a.limits.r[0], a.limits.r[1], false, 10, true), lo: a.limits.r[0], hi: a.limits.r[1] };
    const to = {};
    for (const sr of seen(a).series) for (const v of sr.y) wider(to, 'v', Math.abs(v));
    const [low, most] = to.v || [0, 1];
    return low === most && most > 0 ? { ...axis(0, most + 1, false, 10, true), lo: 0, hi: most + 1 } : axis(0, most || 1, false, 10);
  };

  // ----- the figures -----
  // hooks: what the page does when a figure opens, when its axes go away, when it closes, what it adds to a new series, and the
  // colors of a map as it writes them.
  const create = ({ open = () => {}, wipe = () => {}, close = () => {}, dress = () => {}, tint = (rows) => rows, drop = () => {} } = {}) => {
    const figs = new Map();
    // The figures in the order they became the current one, the last at the end. When the current one closes, the one before it
    // takes its place, as in MATLAB.
    const order = [];
    // next: the id of the next object. The page and the worker give the same ids, since both take the same results.
    // last: the ids of what the last plot drew.
    const st = { figs, order, current: null, next: 1, last: [] };
    const take = (n = 1) => { st.next += n; return st.next - n; };
    // The titles, the labels, the legend and the color bar have ids of their own, new ones each time the axes start over.
    const heads = () => Object.fromEntries(PARTS.slice(1).map((part) => [part, take()]));
    const made = ({ cmap, exact }, id = take()) => ({ ...newAxes(cmap), exact, id, heads: heads() });
    // aimed: the statement names its axes, as plot(ax, x, y), so the plot goes in them.
    let aimed = false;
    const turnTo = (n) => {
      // again: figure(n) asked for this figure, so the next plot is drawn in it. Another figure ends that.
      if (n !== st.current && figs.has(st.current)) figs.get(st.current).again = false;
      const at = order.indexOf(n);
      if (at >= 0) order.splice(at, 1);
      order.push(n);
      st.current = n;
    };
    // A new figure with a grid of m by k axes. It takes the lowest number not in use from at on.
    const add = (m = 1, k = 1, at = 1) => {
      let n = at;
      while (figs.has(n)) n += 1;
      const f = { n, rows: m, cols: k, place: 1, axes: new Map(), cmap: null, map: null, exact: null, sgtitle: '', sgtitleStyle: undefined, chart: false, again: false,
        id: take(), sub: take(), label: '', tag: '', user: undefined, props: {} };
      figs.set(n, f);
      open(f);
      turnTo(n);
      return f;
    };
    const axesAt = (f, p = f.place) => {
      if (!f.axes.has(p)) f.axes.set(p, made(f));
      return f.axes.get(p);
    };
    const now = () => {
      const f = figs.get(st.current) || add();
      const a = axesAt(f);
      a.ghost = false;
      return { f, a };
    };
    const remove = (n) => {
      const f = figs.get(n);
      if (!f) return null;
      figs.delete(n);
      const at = order.indexOf(n);
      if (at >= 0) order.splice(at, 1);
      if (st.current === n) st.current = order.length ? order[order.length - 1] : null;
      close(f);
      return f;
    };
    // The axes of a figure go away, and it gets a new grid.
    const empty = (f, rows, cols) => {
      f.axes.clear();
      Object.assign(f, { rows, cols });
      wipe(f);
    };
    // Everything in a figure, itself too, gets a new id. The old ids then have no object, unless another figure takes them.
    const renumber = (f) => {
      // In the order they were made. A file of a session from before has no ids.
      const sub = f.sub || 0;
      const tops = [...f.axes.values()].sort((a, b) => rankOf(a) - rankOf(b));
      f.id = take();
      if (!tops.some((a) => rankOf(a) < sub)) f.sub = take();
      for (const [k, a] of tops.entries()) {
        const was = a.heads;
        const next = tops[k + 1];
        const under = rankOf(a) < sub && (!next || rankOf(next) > sub);
        Object.assign(a, { id: take(), rank: 0, heads: heads() });
        if (was && was.legend > was.colorbar) Object.assign(a.heads, { legend: a.heads.colorbar, colorbar: a.heads.legend });
        if (under) f.sub = take();
        const fresh = new Map();
        for (const o of [...a.series, ...a.texts, ...a.crosses].sort((p, q) => (p.id || 0) - (q.id || 0))) { const was = o.id; o.id = take(); fresh.set(was, o.id); }
        for (const list of ['picked', 'out']) if (a[list]) a[list] = a[list].map((id) => fresh.get(id) || 0);
      }
    };
    // Where the object id is: { f, p, a, kind, o }, or null when there is none. kind is figure, sgtitle, series, text, cross or one of
    // PARTS, and o holds its fields.
    const find = (id) => {
      for (const f of figs.values()) {
        if (id === f.id) return { f, kind: 'figure', o: f };
        if (id === f.sub) return f.sgtitle === '' ? null : { f, kind: 'sgtitle', o: f };
        for (const [p, a] of f.axes) {
          const kind = id === a.id ? 'axes' : PARTS.find((part) => part !== 'axes' && a.heads[part] === id);
          if (kind) return (kind === 'legend' && !a.legend) || (kind === 'colorbar' && !a.colorbar) || (kind === 'yright' && !a.yy) ? null : { f, p, a, kind, o: a };
          for (const [one, list] of [['series', a.series], ['text', a.texts], ['cross', a.crosses]]) {
            const o = list.find((v) => v.id === id);
            if (o) return { f, p, a, kind: one, o };
          }
        }
      }
      return null;
    };
    // Runs go with the axes id as the current one, for a statement that names its axes. The current axes and figure stay the same.
    const within = (id, go) => {
      const at = id === undefined ? null : find(id);
      if (!at || at.p === undefined) return go();
      const { f, p } = at;
      const kept = [st.current, [...order], f.place, f.again];
      [st.current, f.place, f.again, aimed] = [f.n, p, true, true];
      try {
        return go();
      } finally {
        const [current, turns, place, again] = kept;
        order.splice(0, order.length, ...turns);
        Object.assign(f, { place, again });
        st.current = current;
        aimed = false;
      }
    };
    // The axes that linkaxes linked: when a statement gives one of them other limits, the rest of its group takes those. out is what
    // the statement gave, and comes back with every figure that changed.
    const follow = (out) => {
      const linked = [...figs.values()].flatMap((f) => [...f.axes.values()].filter((a) => a.links && !a.polar).map((a) => ({ f, a })));
      if (!linked.length) return out;
      const all = new Set(out.all || (out.f ? [out.f] : []));
      for (const d of 'xy') for (const { a } of linked) {
        if (!a.links[d]) continue;
        const [group, ...was] = a.links[d];
        const span = read(`${d}lim`, false, a.id);
        if (was.every((v, k) => v === span[k])) continue;
        for (const { f, a: b } of linked) if (b.links[d] && b.links[d][0] === group) {
          b.links = { ...b.links, [d]: [group, ...span] };
          if (b === a) continue;
          limitsTo(b, b.yy && b.side === 'right', { [d]: [...span] });
          all.add(f);
        }
      }
      return { ...out, all: [...all] };
    };
    const added = () => { st.last.push(take()); return st.last[st.last.length - 1]; };
    // Puts the series of a plot in the current axes, or in a new figure. Gives the figure, if it is new, and note: the code of the
    // error when a plot does not go with these axes, or series_skip when it has too many lines, which the page says. inner: one of the two plots of bode or margin. Their figure (chart) takes no other
    // plot, unless hold is on.
    const draw = ({ at, ...plot }, inner = false) => follow(within(at, () => drawn(plot, inner)));
    const drawn = ({ kind, series: all }, inner) => {
      st.last = [];
      const fresh = !figs.get(st.current);
      if (kind === 'xline' || kind === 'yline') {
        const { f, a } = now();
        if (a.polar || a.view || a.pie) return { f, fresh, note: 'crossflat' };
        // One object for each place, as MATLAB.
        const { at, labels, ...rest } = all[0];
        Array.from(at).forEach((v, k) => a.crosses.push({ id: added(), d: kind[0], ...rest, at: Float64Array.of(v), ...(labels && { label: labels[k] }), ...(a.yy && { side: a.side }) }));
        return { f, fresh };
      }
      // text writes on the current axes, with hold on or off, as MATLAB. It is not a series.
      if (kind === 'text') {
        const { f, a } = now();
        const { x, y, z, labels, ...rest } = all[0];
        Array.from(x).forEach((v, k) => a.texts.push({ id: added(), ...rest, x: Float64Array.of(v), y: Float64Array.of(y[k]), ...(z && { z: Float64Array.of(z[k]) }), ...(labels && { label: labels[k] }), ...(a.yy && { side: a.side }) }));
        return { f, fresh };
      }
      let series = all;
      let f = figs.get(st.current);
      let a = f && f.axes.get(f.place);
      const polar = kind === 'polarplot';
      const pie = kind === 'pie';
      // yyaxis takes flat plots only. With hold off, a plot starts its side over and leaves the other. patch adds to the axes with
      // hold off too, as MATLAB.
      const twoSides = Boolean(a && a.yy) && !polar && !pie && !SOLID.has(kind) && !SHADED.has(kind) && kind !== 'barh';
      const held = Boolean(a && a.hold);
      const keep = held || kind === 'patch' || twoSides;
      // After figure(n), the plot goes in that figure, in the place of what it shows.
      const other = !f || (!aimed && !keep && ((f.rows * f.cols === 1 && a && a.series.length > 0 && !f.again) || (f.chart && !inner)));
      // Polar axes are a new object in the place of the others, and the others in the place of polar ones.
      let id = a && a.polar === polar ? a.id : undefined;
      // A new tab takes the place of the figure that MATLAB would draw over, so it keeps its color map.
      // Its objects are the ones of that figure from now on, and what the old tab shows belongs to no variable.
      const links = a && a.links;
      if (other) {
        const old = f;
        f = add();
        if (old) {
          for (const b of old.axes.values()) b.links = undefined;
          const { cmap, map, exact, label, tag, user, props, id: was } = old;
          renumber(old);
          Object.assign(f, { cmap, map, exact, label, tag, user, props, id: was });
        }
        a = undefined;
      }
      if (a && keep && a.series.length && (a.polar !== polar || a.pie || pie || (a.yy && !twoSides))) return { f, fresh: false, note: 'polarmix' };
      if (twoSides && a && !held && kind !== 'patch') {
        const across = (v) => (v.side === 'right') !== (a.side === 'right');
        for (const list of ['series', 'texts', 'crosses']) a[list] = a[list].filter(across);
        a.turns = a.series.length;
        if (a.side === 'right') a.right = newSide(a);
        else { delete a.limits.y; delete a.ticks.y; delete a.names.y; Object.assign(a, { logy: false, ylabel: '', ylabelStyle: styleIn(a) }); }
        if (kind === 'loglog' || kind === 'semilogx') a.logx = true;
        if (kind === 'loglog' || kind === 'semilogy') (a.side === 'right' ? a.right : a).logy = true;
      }
      if (!a || !keep) {
        a = made(f, id);
        // What linkaxes linked stays so.
        if (id) a.links = links;
        a.logx = kind === 'loglog' || kind === 'semilogx';
        a.logy = kind === 'loglog' || kind === 'semilogy';
        // plot3, surf and mesh turn to MATLAB's 3-D view; imagesc puts row 1 at the top.
        if (SOLID.has(kind)) a.view = A.figure.VIEW3;
        a.reverse = kind === 'imagesc';
        // surf, mesh and scatter3 turn the grid on, as MATLAB. The page draws the one of plot3 too.
        if (SOLID.has(kind) && kind !== 'plot3') a.grid = true;
        a.polar = polar;
        f.axes.set(f.place, a);
      }
      if (a.polar !== polar) Object.assign(a, { polar, id: take() });
      a.pie = pie && series.length > 0;
      // An axes takes 9 lines; the others are left out, with a note. imagesc, surf, mesh, contour and contourf take their colors
      // from the map, so they do not count.
      const lines = a.series.filter((v) => v.k >= 0).length;
      const toned = SHADED.has(kind) || pie || Boolean(series[0] && kind === 'patch' && series[0].c);
      let note = null;
      if (!toned && lines + series.length > MAX_SERIES) {
        note = 'series_skip';
        series = series.slice(0, MAX_SERIES - lines);
      }
      const sum = pie ? series.reduce((t, sr) => t + sr.y[0], 0) : 0;
      for (const sr of series) {
        // k counts the lines, markers and bars, which take a color and a legend entry; colored series have k = -1.
        // A line that goes does not give its color to the next one, as MATLAB.
        const k = toned && !pie ? -1 : a.turns;
        const one = { ...sr, kind, k, id: take() };
        a.turns = Math.max(a.turns, k + 1);
        // Each side of yyaxis has one color, and its lines differ by their dashes.
        if (a.yy) {
          one.side = a.side;
          one.turn = a.series.filter((v) => v.side === a.side || (a.side === 'left' && !v.side)).length;
        }
        // Stacked bars stand on foot. barh has its places on y.
        if (BARS.has(kind) && sr.y0) one.foot = sr.y0;
        if (kind === 'barh') Object.assign(one, { x: sr.y, y: sr.x });
        if (sr.clim) a.limits.c = Array.from(sr.clim);
        // The step from one cell center to the next, along x (columns) or y (rows). One cell is 1 wide.
        const gap = (at, count) => (count > 1 && at[1] !== at[0] ? (at[1] - at[0]) / (count - 1) : 1);
        if (kind === 'imagesc') Object.assign(one, { dx: gap(sr.x, sr.cols), dy: gap(sr.y, sr.rows) });
        if (sr.spec) one.look = sr.spec;
        dress(one, sr, a);
        a.series.push(one);
        st.last.push(one.id);
        // The text by a slice is an object of its own, in MATLAB's place for it. slice holds the middle of the part of the circle and
        // whether it is pulled out, and the page keeps the text beside the slice until the text gets another place.
        if (pie) {
          const turn = Math.PI / 2 + 2 * Math.PI * sr.from + Math.PI * (sum > 1 ? sr.y[0] / sum : sr.y[0]);
          const far = 1.1 + 0.1 * sr.push;
          const text = { id: take(), x: Float64Array.of(far * Math.cos(turn)), y: Float64Array.of(far * Math.sin(turn)), label: sr.label, style: { align: 'center' }, slice: [(sr.from + sr.to) / 2, sr.push] };
          one.apart = true;
          a.texts.push(text);
          st.last.push(text.id);
        }
      }
      // A plot after title(...) on an empty axes, with hold off, starts it over, as in MATLAB.
      f.again = false;
      return { f, fresh: other, note };
    };
    // Which limits of a the words of axis change: { x, y, z } with the set of the y axis that yyaxis chose.
    const limitsTo = (a, right, set) => {
      for (const [d, v] of Object.entries(set)) {
        const to = right && d === 'y' ? a.right.limits : a.limits;
        if (v === undefined) delete to[d];
        else to[d] = v;
      }
    };
    const axisWord = (f, a, right, word) => {
      if (['equal', 'square', 'normal'].includes(word)) a.aspect = word;
      else if (word === 'image') { a.aspect = 'equal'; limitsTo(a, right, { x: 'tight', y: 'tight', ...(!right && { z: 'tight' }) }); }
      else if (word === 'on' || word === 'off') a.off = word === 'off';
      else if (word === 'ij' || word === 'xy') a.reverse = word === 'ij';
      else if (word === 'tight') limitsTo(a, right, { x: 'tight', y: 'tight', ...(!right && { z: 'tight' }) });
      else if (word.startsWith('auto')) {
        const which = word.slice(4).trim() || (right ? 'xy' : 'xyz');
        limitsTo(a, right, Object.fromEntries(Array.from(which, (d) => [d, undefined])));
      } else if (word === 'manual') {
        const grid = [f.rows, f.cols];
        for (const d of solid(a) ? 'xyz' : 'xy') { const e = ends(a, d, { side: a.side, grid }); limitsTo(a, right, { [d]: [e.lo, e.hi] }); }
      }
    };
    // title, labels, legend, grid, hold, axis, subplot, colorbar, colormap, shading and view. Gives { f, fresh, note }.
    const change = ({ at, ...c }) => follow(within(at, () => changed(c)));
    const changed = (c) => {
      // hold belongs to the current axes, as MATLAB, and makes them when there are none. A new figure, a new subplot and a plot with
      // hold off start with hold off. The two plots of bode and margin hold together.
      const fresh = !figs.get(st.current);
      if ('hold' in c) {
        const { f, a } = now();
        const on = c.hold === 'toggle' ? !a.hold : c.hold;
        for (const v of f.chart ? f.axes.values() : [a]) v.hold = on;
        return { f, fresh };
      }
      // clf empties the current figure: no axes, no title, hold off. With no figure it opens one, as MATLAB.
      if ('clf' in c) {
        const f = (c.of !== undefined && find(c.of) ? find(c.of).f : figs.get(st.current)) || add();
        Object.assign(f, { place: 1, chart: false, sgtitle: '', sgtitleStyle: undefined, sub: take(), again: false });
        empty(f, 1, 1);
        return { f, fresh };
      }
      // New fields of one object, as h.LineWidth = 2 gives (handles.js).
      if ('set' in c) {
        const { id, ...patch } = c.set;
        const at = find(id);
        if (!at) return { f: null, fresh: false };
        const { f, a, o, kind } = at;
        if (kind !== 'series') Object.assign(kind === 'yright' ? a.right : o, patch, patch.spec && { spec: { ...o.spec, ...patch.spec } });
        else {
          const { spec, ...rest } = patch;
          Object.assign(o, rest);
          if (o.look || o.spec) {
            o.look = { ...(o.look || o.spec), ...spec };
            o.spec = o.look;
            dress(o, { ...o }, a);
          }
        }
        return { f, fresh: false };
      }
      // linkaxes: from here on the axes have the same limits along x, y or both, from the lowest of theirs to the highest. links has, for
      // each direction, a number that they share, and those limits (follow). An axes linked to others brings them along.
      if ('link' in c) {
        const { ids, by } = c.link;
        const list = ids.map(find).filter(Boolean);
        for (const d of by === 'off' ? '' : by) {
          const spans = list.map(({ a }) => read(`${d}lim`, false, a.id));
          const span = [Math.min(...spans.map((v) => v[0])), Math.max(...spans.map((v) => v[1]))];
          const old = list.map(({ a }) => a.links && a.links[d] && a.links[d][0]).filter(Boolean);
          const group = take();
          for (const f of figs.values()) for (const a of f.axes.values()) {
            if (!list.some((v) => v.a === a) && !(a.links && a.links[d] && old.includes(a.links[d][0]))) continue;
            a.links = { ...a.links, [d]: [group, ...span] };
            limitsTo(a, a.yy && a.side === 'right', { [d]: [...span] });
          }
        }
        if (by === 'off') for (const { a } of list) a.links = undefined;
        return { f: list[0].f, all: [...figs.values()].filter((f) => [...f.axes.values()].some((a) => a.links)), fresh: false };
      }
      // delete(h). An axes that goes leaves the one in front as the current one.
      if ('remove' in c) {
        const seen = new Set();
        for (const id of c.remove) {
          const at = find(id);
          if (!at) continue;
          const { f, p, a, o, kind } = at;
          seen.add(f);
          if (kind === 'figure') { seen.delete(f); remove(f.n); } else if (kind === 'axes') {
            f.axes.delete(p);
            drop(f, p);
            if (f.place === p && f.axes.size) f.place = [...f.axes].reduce((q, r) => (rankOf(r[1]) > rankOf(q[1]) ? r : q))[0];
          } else if (kind === 'series') a.series = a.series.filter((v) => v !== o);
          else if (kind === 'text') a.texts = a.texts.filter((v) => v !== o);
          else if (kind === 'cross') a.crosses = a.crosses.filter((v) => v !== o);
          else {
            // A title that goes leaves a new one, empty, in its place.
            const word = kind === 'yright' ? 'ylabel' : kind;
            if (kind === 'legend') legendTo(a, null);
            else if (kind === 'colorbar') a.colorbar = false;
            else Object.assign(kind === 'yright' ? a.right : o, { [word]: '', [word + 'Style']: undefined });
            const holder = a || f;
            if (holder.marks) holder.marks = { ...holder.marks, [kind]: undefined };
            if (a) a.heads[kind] = take();
            else f.sub = take();
          }
        }
        return { f: [...seen][0] || null, all: [...seen], fresh: false };
      }
      // cla takes away what the axes shows and keeps its limits, title, legend and hold. cla reset starts the axes over.
      if ('cla' in c) {
        const { f, a } = now();
        if (c.cla === 'reset') f.axes.set(f.place, { ...made(f, a.id), links: a.links });
        else {
          // With yyaxis only the side in use goes.
          const other = (v) => a.yy && (v.side === 'right') !== (a.side === 'right');
          for (const list of ['series', 'texts', 'crosses']) a[list] = a[list].filter(other);
          Object.assign(a, { legend: a.legend && 'show', picked: undefined, out: undefined, pie: false, turns: a.series.length });
        }
        return { f, fresh };
      }
      // gca, and axes(a) and subplot(a), which make a the current axes. The next plot goes in it. axes(a) also brings a to the front.
      if ('turn' in c) {
        const at = c.turn === null ? null : find(c.turn);
        if (at) { turnTo(at.f.n); Object.assign(at.f, { place: at.p, again: true }); if (c.front) at.a.rank = take(); }
        return { f: now().f, fresh };
      }
      if ('subplot' in c) {
        const [m, k, p] = c.subplot;
        let f = figs.get(st.current);
        // A figure with nothing drawn, as the one that figure opens, takes the grid asked, as in MATLAB.
        const blank = f && !f.chart && [...f.axes.values()].every((a) => !a.series.length);
        const other = f && (f.rows !== m || f.cols !== k);
        const held = Boolean(f) && [...f.axes.values()].some((a) => a.hold);
        const opens = !f || (!blank && (other || (c.chart ? c.chart === 'new' && !(f.chart && held) : f.chart)));
        if (opens) f = add(m, k);
        else if (other) {
          empty(f, m, k);
          // hold on before bode or margin, on an empty figure, holds their two plots.
          if (c.chart && held) for (let q = 1; q <= m * k; q++) f.axes.set(q, { ...made(f), hold: true });
        }
        if (c.chart) f.chart = true;
        f.place = p;
        f.again = false;
        // The axes show at once, empty, as in MATLAB.
        axesAt(f, p).ghost = false;
        return { f, fresh: opens };
      }
      // rlim and thetalim need polar axes, as MATLAB, also before anything is drawn.
      const round = 'limits' in c && ['r', 'theta'].includes(c.limits[0]);
      if (round && fresh) return { f: null, fresh, note: 'limitspolar' };
      const { f, a } = now();
      // The y axis that yyaxis chose: that of the axes, or the one on the right.
      const right = a.yy && a.side === 'right';
      const word = Object.keys(c).find((v) => ['title', 'xlabel', 'ylabel', 'zlabel', 'sgtitle'].includes(v));
      // What MATLAB refuses on polar axes: the limits, ticks, labels and scales of x, y and z, view, and axis equal.
      const flat = ('limits' in c && ['x', 'y', 'z'].includes(c.limits[0])) || 'ticks' in c || 'ticklabels' in c || 'scale' in c || 'view' in c
        || ['xlabel', 'ylabel', 'zlabel'].includes(word) || (c.axis && c.axis.some((w) => Array.isArray(w) || ['equal', 'image', 'ij', 'xy'].includes(w)));
      if (a.polar && flat) return { f, fresh, note: 'polarflat' };
      const { legend, picked, ...others } = c;
      // grid alone switches each direction, and a.XGrid = 'on' names one.
      if ('grid' in c) {
        const { grid, ...words } = others;
        const was = gridOf(a);
        const fine = a.minor || {};
        // grid minor switches the lines between the ticks, in each direction, and grid off takes them away too.
        if (grid === 'minor') a.minor = { x: !fine.x, y: !fine.y, z: !fine.z };
        else if (grid === false) a.minor = undefined;
        if (grid !== 'minor') a.grid = typeof grid === 'object' ? gridFrom({ ...was, ...grid }) : grid === 'toggle' ? gridFrom({ x: !was.x, y: !was.y, z: !was.z }) : grid;
        Object.assign(a, words);
      } else if ('minor' in c) a.minor = { ...a.minor, ...c.minor };
      else if ('box' in c) a.box = c.box === 'toggle' ? !a.box : c.box;
      else if ('font' in c) {
        // The labels and the title take their size from the axes, also when they had one of their own, as MATLAB.
        a.font = c.font;
        for (const [to, name] of [[a, 'title'], ...labels(a)]) to[`${name}Style`] = { ...to[`${name}Style`], size: 1.1 * c.font };
      } else if ('weight' in c) {
        a.weight = c.weight;
        for (const [to, name] of labels(a)) to[`${name}Style`] = { ...to[`${name}Style`], weight: c.weight };
      } else if ('axis' in c) {
        for (const v of c.axis) {
          if (typeof v === 'string') axisWord(f, a, right, v);
          else limitsTo(a, right, { x: v.slice(0, 2), y: v.slice(2, 4), ...(v.length > 4 && { z: v.slice(4, 6) }), ...(v.length > 6 && { c: v.slice(6) }) });
        }
      } else if ('limits' in c) {
        const [d, v] = c.limits;
        if (round && !a.polar) return { f, fresh, note: 'limitspolar' };
        limitsTo(a, right, { [d]: v === 'auto' ? undefined : v });
      } else if ('colormap' in c) {
        // One map for every axes of the figure, as MATLAB, or for the axes that the statement names.
        const map = { cmap: c.colormap && tint(c.colormap), exact: c.exact || null };
        for (const v of aimed ? [a] : [f, ...f.axes.values()]) Object.assign(v, map);
      } else if ('shading' in c) {
        // shading sets the faces and the lines anew. A mesh keeps its faces.
        for (const sr of a.series) Object.assign(sr, { shading: c.shading, ...((sr.kind === 'surf' || sr.kind === 'mesh') && { edge: undefined }), ...(sr.kind === 'surf' && { skin: undefined }) });
      }
      else if ('ticks' in c || 'ticklabels' in c) {
        const [d, v] = c.ticks || c.ticklabels;
        const to = (right && d === 'y' ? a.right : a)[c.ticks ? 'ticks' : 'names'];
        // xticklabels gives an empty text to each tick past the last one. a.XTickLabel keeps the list as it is (bare).
        const more = v === 'auto' || c.ticks || c.bare ? 0 : (told(`${d}ticks`, false) || []).length - v.length;
        if (v === 'auto') delete to[d];
        else to[d] = more > 0 ? [...v, ...new Array(more).fill('')] : v;
      } else if ('scale' in c) (right && c.scale[0] === 'y' ? a.right : a)[`log${c.scale[0]}`] = c.scale[1] === 'log';
      else if ('yyaxis' in c) {
        const full = a.view || a.series.some((sr) => SHADED.has(sr.kind) || (sr.kind === 'patch' && sr.c) || sr.z || sr.kind === 'barh');
        if (a.polar || a.pie || full) return { f, fresh, note: 'yyflat' };
        Object.assign(a, { yy: true, side: c.yyaxis });
      } else if (word) {
        // A new text keeps the look of the one before it, but for sgtitle, which is a new title each time.
        const to = word === 'sgtitle' ? f : word === 'ylabel' && right ? a.right : a;
        const style = `${word}Style`;
        const look = c[style] && { ...(c[style].color && { rgb: undefined }), ...c[style] };
        if (word === 'sgtitle') Object.assign(f, { sub: take(), marks: undefined });
        Object.assign(to, others, { [style]: word === 'sgtitle' ? look : look || to[style] ? { ...to[style], ...look } : undefined });
      } else {
        // Each colorbar is a new object.
        if (c.colorbar) a.heads.colorbar = take();
        Object.assign(a, others);
      }
      if ('legend' in c) {
        const had = Boolean(a.legend);
        legendTo(a, legend, picked);
        if (!had && a.legend) a.heads.legend = take();
      }
      return { f, fresh };
    };
    // figure opens a new, empty figure, as MATLAB, and the next plot goes in it. figure(n) shows plot n when it is open, and the next
    // plot is drawn there. When it is not open, it opens with that number. Gives the figure, and whether it is new.
    const openAt = (n) => {
      const old = n === null ? null : figs.get(n);
      if (old) {
        turnTo(old.n);
        old.again = true;
        return { f: old, fresh: false };
      }
      // Its empty axes show, but MATLAB makes them only when something asks for them: until then no variable sees them.
      const f = add(1, 1, n === null ? 1 : n);
      axesAt(f).ghost = true;
      return { f, fresh: true };
    };
    // MATLAB's close: the current figure (null), every figure ('all') or figure n. Gives the ones it closed.
    const shut = (which) => (which === 'all' ? [...figs.keys()].sort((x, y) => x - y) : [which === null ? st.current : which]).map(remove).filter(Boolean);
    // The value of a word that reads the current axes, or '!' and the code of an error. With no figure it is that of new axes, and
    // none opens.
    const read = (name, mode, at) => within(at, () => told(name, mode));
    const told = (name, mode) => {
      const f = figs.get(st.current);
      const a = (f && f.axes.get(f.place)) || newAxes();
      const grid = f ? [f.rows, f.cols] : [1, 1];
      if (name === 'ishold') return a.hold;
      if (name === 'view') return [...(a.view || A.figure.VIEW2)];
      const d = { clim: 'c', rlim: 'r', thetalim: 'theta' }[name] || name[0];
      const round = d === 'r' || d === 'theta';
      if (name !== 'axis' && round !== a.polar && d !== 'c') return round ? '!readpolar' : '!readflat';
      const own = d === 'y' && a.yy && a.side === 'right' ? a.right : a;
      if (name.endsWith('scale')) return own[`log${d}`] ? 'log' : 'linear';
      const of = (v) => {
        const set = (v === 'y' && a.yy && a.side === 'right' ? a.right : a).limits[v];
        if (Array.isArray(set)) return v === 'c' ? [...set] : given(set);
        if (v === 'c') return colors(a);
        if (v === 'theta') return [0, 360];
        const e = v === 'r' ? radius(a) : ends(a, v, { side: a.side, grid });
        return [e.lo, e.hi];
      };
      if (name === 'axis') return (a.polar ? ['theta', 'r'] : a.view && a.view[1] !== 90 ? ['x', 'y', 'z'] : ['x', 'y']).flatMap(of);
      if (name.endsWith('ticks')) {
        const set = own.ticks[d];
        if (mode) return set ? 'manual' : 'auto';
        return set ? (set.length ? Array.from(set) : null) : ends(a, d, { side: a.side, grid }).ticks;
      }
      return mode ? (Array.isArray(own.limits[d]) ? 'manual' : 'auto') : of(d);
    };
    // What the page says of its figures before a run (figureState in alisti.js), for the worker.
    const sync = ({ order: turn, current, list, next = 1 }) => {
      st.next = Math.max(st.next, next);
      const open = new Set(list.map((f) => f.n));
      for (const n of [...figs.keys()]) if (!open.has(n)) figs.delete(n);
      for (const { n, again, whole } of list) {
        if (whole) figs.set(n, { n, cmap: null, map: null, sgtitleStyle: undefined, ...whole });
        if (figs.has(n)) figs.get(n).again = again;
      }
      order.splice(0, order.length, ...turn);
      st.current = current;
    };
    // What a statement of the engine gave, for the worker, which draws nothing. Gives the code of the error when it does not go with
    // the axes, or null.
    const apply = (r, inner = false) => {
      if (r.parts) return r.parts.reduce((bad, p) => bad || apply(p, true), null);
      if (r.figure && !r.draw && 'open' in r.figure) openAt(r.figure.open);
      else if (r.figure && !r.draw && 'close' in r.figure) {
        if (typeof r.figure.close === 'number' && !figs.has(r.figure.close)) return 'closemissing';
        shut(r.figure.close);
      }
      else {
        for (const [part, go] of [['draw', (v) => draw(v, inner)], ['figure', change]]) {
          const { note = null } = r[part] ? go(r[part]) : {};
          if (note && note !== 'series_skip') return note;
        }
      }
      return null;
    };
    return Object.assign(st, { turnTo, add, axesAt, now, remove, draw, change, openAt, shut, read, apply, sync, find, within, renumber });
  };

  A.axes = { create, PARTS, rankOf, newAxes, newSide, solid, seen, named, legendTo, gridOf, ends, colors, radius, axis, spanOf, barPlace, SHADED, FLAT, SOLID, BARS, MAX_SERIES };
})(globalThis.Alisti = globalThis.Alisti || {});
