/*
  augustodamasceno.org App Helpers

  Copyright (c) 2026, Augusto Damasceno.
  All rights reserved.

  SPDX-License-Identifier: BSD-2-Clause
*/
/* Shared helpers for the app pages: forms, numbers and SVG charts. */
window.App = (() => {
  const lang = document.documentElement.lang || 'en';
  const { common, app } = JSON.parse(document.getElementById('app-strings').textContent);
  const $ = (id) => document.getElementById(id);
  const fill = (text, values) => text.replace(/\{(\w+)\}/g, (all, k) => (k in values ? String(values[k]) : all));

  // ----- numbers -----
  const num = (v, digits = 2) => {
    const value = Math.abs(v) < 0.5 * 10 ** -digits ? 0 : v;
    return new Intl.NumberFormat(lang, { minimumFractionDigits: digits, maximumFractionDigits: digits }).format(value);
  };
  const short = (v) => {
    const a = Math.abs(v);
    const notation = a >= 1e15 || (a > 0 && a < 1e-4) ? 'scientific' : a >= 1e4 ? 'compact' : 'standard';
    return new Intl.NumberFormat(lang, { notation, maximumSignificantDigits: 4 }).format(v === 0 ? 0 : v);
  };
  const unit = (v, name, digits = 0) => new Intl.NumberFormat(lang, { style: 'unit', unit: name, unitDisplay: 'long', maximumFractionDigits: digits }).format(v);

  // ----- forms -----
  const read = (form) => {
    const out = {};
    for (const el of form.elements) {
      if (!el.name || el.disabled) continue;
      if (el.type === 'radio') { if (el.checked) out[el.name] = el.value; }
      else if (el.type === 'checkbox') out[el.name] = el.checked;
      else if (el.type === 'number') out[el.name] = el.valueAsNumber;
      else out[el.name] = el.value;
    }
    return out;
  };
  // Runs `compute(values)` on every change. It may return an error message; results hide while there is one.
  const live = (form, compute) => {
    const error = form.querySelector('.app-error');
    const results = document.querySelector('.app-results');
    const run = () => {
      for (const el of form.elements) {
        if (el.matches('.input')) el.setAttribute('aria-invalid', String(!el.disabled && !el.validity.valid));
      }
      const message = form.checkValidity() ? compute(read(form)) || '' : common.invalid;
      if (error.textContent !== message) error.textContent = message;
      if (results) results.toggleAttribute('data-stale', message !== '');
    };
    form.addEventListener('input', run);
    form.addEventListener('submit', (e) => { e.preventDefault(); run(); });
    run();
    return run;
  };
  const show = (wrapId, on) => {
    const wrap = $(wrapId);
    wrap.hidden = !on;
    wrap.querySelectorAll('input, select').forEach((el) => { el.disabled = !on; });
  };
  const options = (select, list, selected) => {
    for (const [value, label] of list) select.append(new Option(label, value, false, String(value) === String(selected)));
  };
  const rows = (tbody, list, className = 'num') => {
    tbody.replaceChildren(...list.map((cells) => {
      const tr = document.createElement('tr');
      for (const c of cells) {
        const td = document.createElement('td');
        td.className = className;
        td.textContent = c;
        tr.append(td);
      }
      return tr;
    }));
  };

  // ----- charts -----
  const COLOR = { grid: '#2c2340', axis: '#3d3157', muted: '#9a90ad', text: '#ece6f5', surface: '#161122', series: ['#b069ff', '#1fa64a'] };
  const svgEl = (name, attrs, text) => {
    const el = document.createElementNS('http://www.w3.org/2000/svg', name);
    for (const k in attrs) el.setAttribute(k, attrs[k]);
    if (text !== undefined) el.textContent = text;
    return el;
  };
  const ticksFor = (lo, hi, count = 5) => {
    const raw = (hi - lo) / count;
    const p = 10 ** Math.floor(Math.log10(raw));
    const m = raw / p;
    const step = (m < 1.5 ? 1 : m < 3 ? 2 : m < 7 ? 5 : 10) * p;
    const start = Math.floor(lo / step);
    const out = [];
    for (let i = start; i < start + 30; i++) {
      out.push(i * step);
      if (i * step >= hi) break;
    }
    return out;
  };

  /* o: { label, xLabel, yLabel, x: [], series: [{ name, values, dash }], bars, marker: { x, y, text }, fmtX, fmtY, table } */
  const draw = (host, o) => {
    const color = (i) => COLOR.series[i % COLOR.series.length];
    const fmtX = o.fmtX || short;
    const fmtY = o.fmtY || short;
    const W = Math.max(host.clientWidth, 260);
    const H = 320;
    const multi = o.series.length > 1;
    const m = { l: 64, r: multi ? 76 : 18, t: 14, b: 48 };
    const pw = W - m.l - m.r;
    const ph = H - m.t - m.b;

    const all = o.series.flatMap((s) => s.values).filter(Number.isFinite);
    let lo = Math.min(...all);
    let hi = Math.max(...all);
    if (lo > 0) lo = 0;
    if (hi < 0) hi = 0;
    if (lo === hi) hi = lo + 1;
    const yt = ticksFor(lo, hi);
    lo = yt[0];
    hi = yt[yt.length - 1];
    const x0 = o.x[0];
    const x1 = o.x[o.x.length - 1];
    const band = pw / o.x.length;
    const X = o.bars ? (v, i) => m.l + band * (i + 0.5) : (v) => m.l + (x1 === x0 ? pw / 2 : ((v - x0) / (x1 - x0)) * pw);
    const Y = (v) => m.t + ph - ((v - lo) / (hi - lo)) * ph;

    const svg = svgEl('svg', { xmlns: 'http://www.w3.org/2000/svg', viewBox: `0 0 ${W} ${H}`, width: W, height: H, role: 'img', 'aria-label': o.label, tabindex: 0, 'font-family': 'Inter, system-ui, sans-serif', 'font-size': 12 });
    for (const v of yt) {
      svg.append(svgEl('line', { x1: m.l, x2: m.l + pw, y1: Y(v), y2: Y(v), stroke: v === 0 ? COLOR.axis : COLOR.grid, 'stroke-width': 1 }));
      svg.append(svgEl('text', { x: m.l - 8, y: Y(v) + 4, 'text-anchor': 'end', fill: COLOR.muted }, fmtY(v)));
    }
    const wanted = Math.max(2, Math.floor(pw / 90));
    if (o.bars || x1 === x0) {
      const every = Math.ceil(o.x.length / wanted);
      o.x.forEach((v, i) => { if (i % every === 0) svg.append(svgEl('text', { x: X(v, i), y: m.t + ph + 18, 'text-anchor': 'middle', fill: COLOR.muted }, fmtX(v))); });
    } else {
      for (const v of ticksFor(x0, x1, wanted)) {
        if (v < x0 - 1e-9 || v > x1 + 1e-9) continue;
        svg.append(svgEl('text', { x: X(v), y: m.t + ph + 18, 'text-anchor': 'middle', fill: COLOR.muted }, fmtX(v)));
      }
    }
    svg.append(svgEl('text', { x: m.l + pw / 2, y: H - 8, 'text-anchor': 'middle', fill: COLOR.muted }, o.xLabel));

    const ends = [];
    o.series.forEach((s, si) => {
      if (o.bars) {
        const w = Math.max(1, Math.min(24, band - 2));
        s.values.forEach((v, i) => {
          if (!Number.isFinite(v)) return;
          svg.append(svgEl('rect', { x: X(o.x[i], i) - w / 2, y: Math.min(Y(v), Y(0)), width: w, height: Math.max(1, Math.abs(Y(v) - Y(0))), rx: Math.min(3, w / 2), fill: color(si) }));
        });
        return;
      }
      let d = '';
      let pen = false;
      let last = null;
      s.values.forEach((v, i) => {
        if (!Number.isFinite(v)) { pen = false; return; }
        d += `${pen ? 'L' : 'M'}${X(o.x[i], i).toFixed(2)} ${Y(v).toFixed(2)}`;
        pen = true;
        last = i;
      });
      svg.append(svgEl('path', { d, fill: 'none', stroke: color(si), 'stroke-width': 2, 'stroke-linejoin': 'round', 'stroke-linecap': 'round', 'stroke-dasharray': s.dash ? '6 5' : 'none' }));
      if (o.x.length === 1 && last !== null) svg.append(svgEl('circle', { cx: X(o.x[0], 0), cy: Y(s.values[0]), r: 4, fill: color(si) }));
      if (multi && last !== null) ends.push({ name: s.name, y: Y(s.values[last]) });
    });
    ends.sort((a, b) => a.y - b.y).forEach((e, i) => { if (i && e.y - ends[i - 1].y < 15) e.y = ends[i - 1].y + 15; });
    const overflow = ends.length ? Math.max(0, ends[ends.length - 1].y - (m.t + ph)) : 0;
    for (const e of ends) svg.append(svgEl('text', { x: m.l + pw + 8, y: e.y - overflow + 4, fill: COLOR.text }, e.name));
    if (o.marker) {
      svg.append(svgEl('circle', { cx: X(o.marker.x), cy: Y(o.marker.y), r: 5, fill: COLOR.text, stroke: COLOR.surface, 'stroke-width': 2 }));
      const right = X(o.marker.x) < m.l + pw / 2;
      svg.append(svgEl('text', { x: X(o.marker.x) + (right ? 10 : -10), y: Y(o.marker.y) - 10, 'text-anchor': right ? 'start' : 'end', fill: COLOR.text }, o.marker.text));
    }

    // Hover and keyboard: crosshair plus one tooltip with every series.
    const hair = svgEl('line', { y1: m.t, y2: m.t + ph, stroke: COLOR.muted, 'stroke-width': 1, visibility: 'hidden', 'data-ui': '' });
    svg.append(hair);
    const tip = document.createElement('div');
    tip.className = 'chart__tip';
    tip.hidden = true;
    let at = -1;
    const point = (i) => {
      at = Math.max(0, Math.min(o.x.length - 1, i));
      const px = X(o.x[at], at);
      hair.setAttribute('x1', px);
      hair.setAttribute('x2', px);
      hair.setAttribute('visibility', 'visible');
      const head = document.createElement('p');
      head.textContent = `${o.xLabel}: ${fmtX(o.x[at])}`;
      tip.replaceChildren(head, ...o.series.map((s, si) => {
        const p = document.createElement('p');
        const key = document.createElement('span');
        key.className = 'chart__key' + (s.dash ? ' chart__key--dash' : '');
        key.style.borderColor = color(si);
        const value = document.createElement('strong');
        value.textContent = Number.isFinite(s.values[at]) ? (o.fmtTip || fmtY)(s.values[at]) : '—';
        p.append(key, value, ' ' + s.name);
        return p;
      }));
      tip.hidden = false;
      const left = px + 12 + tip.offsetWidth > W ? px - 12 - tip.offsetWidth : px + 12;
      tip.style.transform = `translate(${Math.max(0, left)}px, ${m.t + 4 + svg.offsetTop}px)`;
    };
    tip.style.top = '0';
    const leave = () => { tip.hidden = true; hair.setAttribute('visibility', 'hidden'); };
    svg.addEventListener('pointermove', (e) => {
      const box = svg.getBoundingClientRect();
      const px = ((e.clientX - box.left) / box.width) * W;
      const i = o.bars ? Math.floor((px - m.l) / band) : Math.round(((px - m.l) / pw) * (o.x.length - 1));
      point(i);
    });
    svg.addEventListener('pointerleave', leave);
    svg.addEventListener('blur', leave);
    svg.addEventListener('keydown', (e) => {
      const step = { ArrowLeft: -1, ArrowRight: 1 }[e.key];
      if (!step) return;
      e.preventDefault();
      point(at < 0 ? 0 : at + step);
    });

    const parts = [];
    if (multi) {
      const legend = document.createElement('ul');
      legend.className = 'chart__legend';
      o.series.forEach((s, si) => {
        const li = document.createElement('li');
        const key = document.createElement('span');
        key.className = 'chart__key' + (s.dash ? ' chart__key--dash' : '');
        key.style.borderColor = color(si);
        li.append(key, s.name);
        legend.append(li);
      });
      parts.push(legend);
    }
    host.replaceChildren(...parts, svg, tip);
  };

  const charts = new WeakMap();
  const resize = new ResizeObserver((entries) => {
    for (const { target } of entries) {
      const c = charts.get(target);
      if (c && c.width !== target.clientWidth) {
        c.width = target.clientWidth;
        draw(target, c.o);
      }
    }
  });
  const chart = (host, o) => {
    if (!charts.has(host)) resize.observe(host);
    charts.set(host, { o, width: host.clientWidth });
    draw(host, o);
    const tbody = host.parentElement.querySelector('details tbody');
    if (tbody) rows(tbody, o.x.map((v, i) => [(o.fmtX || short)(v), ...o.series.map((s) => (Number.isFinite(s.values[i]) ? (o.fmtTip || o.fmtY || short)(s.values[i]) : '—'))]));
  };

  return { lang, common, s: app, $, fill, num, short, unit, live, show, options, rows, chart };
})();
