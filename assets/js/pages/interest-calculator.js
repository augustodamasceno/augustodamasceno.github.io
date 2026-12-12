/*
  augustodamasceno.org Interest Calculator App

  Copyright (c) 2026, Augusto Damasceno.
  All rights reserved.

  SPDX-License-Identifier: BSD-2-Clause
*/
/* Interest calculator. */
(() => {
  const { $, s, num, live, show, rows, chart, fill } = App;
  const depositAt = (v, n) => {
    if (v.growth === 'linear') return v.deposit * (1 + (v.growthRate / 100) * (n - 1));
    if (v.growth === 'exponential') return v.deposit * (1 + v.growthRate / 100) ** (n - 1);
    return v.deposit;
  };
  // Each period: interest on the balance, then the deposit.
  const simulate = (v) => {
    const list = [];
    let balance = v.initial;
    let deposits = 0;
    for (let n = 1; n <= v.periods; n++) {
      const deposit = depositAt(v, n);
      const interest = balance * (v.rate / 100);
      list.push({ n, deposit, start: balance, interest, end: balance + interest + deposit });
      balance += interest + deposit;
      deposits += deposit;
    }
    return { list, final: balance, deposits, interest: balance - v.initial - deposits };
  };
  const bisect = (v, key, high) => {
    const at = (x) => simulate({ ...v, [key]: x }).final;
    if (!(at(high) >= v.target) || at(0) > v.target) return null;
    let lo = 0;
    let hi = high;
    for (let i = 0; i < 100; i++) {
      const mid = (lo + hi) / 2;
      if (at(mid) < v.target) lo = mid; else hi = mid;
    }
    return hi;
  };
  const solve = (v) => {
    if (v.solve === 'initial') return bisect(v, 'initial', Math.max(v.target, 1) * 2 + Math.abs(simulate({ ...v, initial: 0 }).final));
    if (v.solve === 'rate') return bisect(v, 'rate', 100);
    if (v.solve === 'deposit') return bisect(v, 'deposit', Math.max(v.target, 1) * 2);
    let balance = v.initial;
    for (let n = 1; n <= 10000; n++) {
      balance += balance * (v.rate / 100) + depositAt(v, n);
      if (balance >= v.target) return n;
    }
    return null;
  };

  live($('form'), (v) => {
    show('growth-rate', v.growth !== 'none');
    show('target-wrap', v.solve !== 'none');
    if (v.growth !== 'none' && v.growthRate === undefined) v.growthRate = $('growthRate').valueAsNumber;
    if (v.solve !== 'none' && v.target === undefined) v.target = $('target').valueAsNumber;
    const r = simulate(v);
    if (!Number.isFinite(r.final)) return s.too_big;
    $('final').textContent = num(r.final);
    $('interest').textContent = num(r.interest);
    $('deposits').textContent = num(r.deposits);
    $('solved-wrap').hidden = v.solve === 'none';
    if (v.solve !== 'none') {
      const x = solve(v);
      $('solved-label').textContent = s.solved[v.solve];
      $('solved').textContent = x === null ? s.unreachable : v.solve === 'periods' ? num(x, 0) : v.solve === 'rate' ? fill('{x}%', { x: num(x) }) : num(x);
    }
    rows($('rows'), r.list.map((p) => [p.n, num(p.deposit), num(p.start), num(p.interest), num(p.end)]));
    const x = r.list.map((p) => p.n);
    chart($('chart'), { label: s.chart, xLabel: s.period, x, series: [{ name: s.balance, values: r.list.map((p) => p.end) }], fmtTip: num });
    $('deposit-panel').hidden = v.growth === 'none';
    if (v.growth !== 'none') chart($('deposit-chart'), { label: s.deposit_chart, xLabel: s.period, x, bars: true, series: [{ name: s.deposit, values: r.list.map((p) => p.deposit) }], fmtTip: num });
  });
})();
