/*
  augustodamasceno.org Exponential App

  Copyright (c) 2026, Augusto Damasceno.
  All rights reserved.

  SPDX-License-Identifier: BSD-2-Clause
*/
/* Exponential function study. */
(() => {
  const { $, s, num, live, chart, fill, lang } = App;
  const plain = (v) => new Intl.NumberFormat(lang, { maximumSignificantDigits: 6 }).format(v);
  const precise = (v) => new Intl.NumberFormat(lang, { maximumSignificantDigits: 6, notation: v !== 0 && (Math.abs(v) >= 1e9 || Math.abs(v) < 1e-5) ? 'scientific' : 'standard' }).format(v);
  const run = live($('form'), (v) => {
    if (v.xmin >= v.xmax) return s.bad_range;
    if (v.tau2 * v.k2 === 0) return s.bad_divisor;
    const k = ((v.tau1 * v.k1) / (v.tau2 * v.k2)) * (v.negative ? -1 : 1);
    const f = (x) => v.amplitude * v.base ** (k * x);
    const base = Math.abs(v.base - Math.E) < 0.001 ? 'e' : plain(v.base);
    $('formula').textContent = `f(x) = ${plain(v.amplitude)} × ${base} ^ ((${v.negative ? '−' : ''}x × ${plain(v.tau1)} × ${plain(v.k1)}) / (${plain(v.tau2)} × ${plain(v.k2)}))`;
    const x = Array.from({ length: 201 }, (_, i) => v.xmin + ((v.xmax - v.xmin) * i) / 200);
    const y = x.map(f);
    if (!y.some(Number.isFinite)) return s.too_big;
    const ratio = v.amplitude / v.target;
    const tau = (v.xmax - v.xmin) / Math.log(ratio);
    $('helper').textContent = ratio > 0 && ratio !== 1 && Number.isFinite(tau) ? num(tau, 4) : '—';
    // f(x) = target  ->  x = ln(target / A) / (k ln(base))
    const at = Math.log(v.target / v.amplitude) / (k * Math.log(v.base));
    const inside = Number.isFinite(at) && at >= v.xmin && at <= v.xmax;
    $('cross').textContent = inside ? `x = ${num(at, 4)}` : s.no_cross;
    chart($('chart'), {
      label: s.chart, xLabel: 'x', x, fmtTip: precise, fmtX: (n) => precise(n),
      series: [{ name: 'f(x)', values: y }, { name: s.target, values: x.map(() => v.target), dash: true }],
      marker: inside ? { x: at, y: v.target, text: `x = ${num(at, 2)}` } : null,
    });
  });
  document.querySelectorAll('[data-base]').forEach((b) => b.addEventListener('click', () => {
    $('base').value = b.dataset.base === 'e' ? Math.E : b.dataset.base;
    run();
  }));

  const download = (href, name) => {
    const a = document.createElement('a');
    a.href = href;
    a.download = name;
    a.click();
  };
  document.querySelectorAll('[data-save]').forEach((b) => b.addEventListener('click', () => {
    const svg = document.querySelector('#chart svg').cloneNode(true);
    const [w, h] = [Number(svg.getAttribute('width')), Number(svg.getAttribute('height'))];
    svg.querySelectorAll('[data-ui]').forEach((el) => el.remove());
    svg.removeAttribute('tabindex');
    const back = document.createElementNS('http://www.w3.org/2000/svg', 'rect');
    for (const [k, val] of Object.entries({ width: w, height: h, fill: '#161122' })) back.setAttribute(k, val);
    svg.prepend(back);
    const url = URL.createObjectURL(new Blob([new XMLSerializer().serializeToString(svg)], { type: 'image/svg+xml' }));
    const done = () => setTimeout(() => URL.revokeObjectURL(url), 1000);
    if (b.dataset.save === 'svg') { download(url, 'exponential.svg'); done(); return; }
    const img = new Image();
    img.onload = () => {
      const canvas = document.createElement('canvas');
      canvas.width = w * 2;
      canvas.height = h * 2;
      canvas.getContext('2d').drawImage(img, 0, 0, w * 2, h * 2);
      download(canvas.toDataURL(`image/${b.dataset.save}`, 0.95), `exponential.${b.dataset.save === 'jpeg' ? 'jpg' : 'png'}`);
      done();
    };
    img.src = url;
  }));
})();
