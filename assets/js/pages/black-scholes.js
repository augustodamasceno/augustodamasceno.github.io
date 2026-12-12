/*
  augustodamasceno.org Black-Scholes App

  Copyright (c) 2026, Augusto Damasceno.
  All rights reserved.

  SPDX-License-Identifier: BSD-2-Clause
*/
/* Black-Scholes option pricing. */
(() => {
  const { $, s, num, live, chart } = App;
  const pdf = (x) => Math.exp(-0.5 * x * x) / Math.sqrt(2 * Math.PI);
  // Standard normal CDF (Hart 1968, as in West 2005), double precision.
  const cdf = (x) => {
    const a = Math.abs(x);
    let c = 0;
    if (a <= 37) {
      const e = Math.exp(-a * a / 2);
      if (a < 7.07106781186547) {
        const n = ((((((0.0352624965998911 * a + 0.700383064443688) * a + 6.37396220353165) * a + 33.912866078383) * a + 112.079291497871) * a + 221.213596169931) * a + 220.206867912376);
        const d = (((((((0.0883883476483184 * a + 1.75566716318264) * a + 16.064177579207) * a + 86.7807322029461) * a + 296.564248779674) * a + 637.333633378831) * a + 793.826512519948) * a + 440.413735824752);
        c = e * n / d;
      } else {
        c = e / (a + 1 / (a + 2 / (a + 3 / (a + 4 / (a + 0.65))))) / 2.506628274631;
      }
    }
    return x > 0 ? 1 - c : c;
  };
  const bs = (S, K, T, r, vol, type) => {
    const q = Math.sqrt(T);
    const d1 = (Math.log(S / K) + (r + 0.5 * vol * vol) * T) / (vol * q);
    const d2 = d1 - vol * q;
    const disc = K * Math.exp(-r * T);
    const call = type === 'call';
    const decay = -S * pdf(d1) * vol / (2 * q);
    return {
      d1, d2,
      price: call ? S * cdf(d1) - disc * cdf(d2) : disc * cdf(-d2) - S * cdf(-d1),
      delta: call ? cdf(d1) : cdf(d1) - 1,
      gamma: pdf(d1) / (S * vol * q),
      theta: (call ? decay - r * disc * cdf(d2) : decay + r * disc * cdf(-d2)) / 365,
      vega: S * pdf(d1) * q / 100,
      rho: (call ? T * disc * cdf(d2) : -T * disc * cdf(-d2)) / 100,
    };
  };

  const N = 100;
  const curve = (axis, v) => {
    const [from, to] = axis === 'stock' ? [v.K * 0.5, v.K * 1.5]
      : axis === 'time' ? [v.years * 2 / N, v.years * 2]
        : [Math.min(0.05, v.sigma / 2), Math.max(0.3, Math.min(v.sigma * 3, Math.max(1, v.sigma * 1.5)))];
    const points = Array.from({ length: N + 1 }, (_, i) => from + ((to - from) * i) / N);
    const price = (p, type) => bs(axis === 'stock' ? p : v.S, v.K, axis === 'time' ? p : v.years, v.rate, axis === 'volatility' ? p : v.sigma, type).price;
    const scale = { stock: 1, time: 365, volatility: 100 }[axis];
    return { x: points.map((p) => p * scale), call: points.map((p) => price(p, 'call')), put: points.map((p) => price(p, 'put')) };
  };

  const run = live($('form'), (v) => {
    v.years = v.unit === 'days' ? v.T / 365 : v.T;
    v.rate = v.r / 100;
    v.sigma = v.vol / 100;
    const b = bs(v.S, v.K, v.years, v.rate, v.sigma, v.type);
    if (!Object.values(b).every(Number.isFinite)) return App.common.invalid;
    const intrinsic = Math.max(v.type === 'call' ? v.S - v.K : v.K - v.S, 0);
    $('price').textContent = num(b.price, 4);
    $('intrinsic').textContent = num(intrinsic, 4);
    $('timeValue').textContent = num(b.price - intrinsic, 4);
    for (const k of ['delta', 'gamma', 'theta', 'vega', 'rho', 'd1', 'd2']) $(k).textContent = num(b[k], 4);
    const axis = document.querySelector('input[name="axis"]:checked').value;
    const c = curve(axis, v);
    $('axis-head').textContent = s.axis[axis];
    chart($('chart'), { label: s.chart, xLabel: s.axis[axis], x: c.x, series: [{ name: 'Call', values: c.call }, { name: 'Put', values: c.put }], fmtX: (x) => App.short(x), fmtTip: (y) => num(y, 4) });
  });
  $('axis').addEventListener('change', run);
})();
