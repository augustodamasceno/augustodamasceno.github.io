/*
  Auda Hardware

  Copyright (c) 2026, Augusto Damasceno.
  All rights reserved.

  SPDX-License-Identifier: BSD-2-Clause
*/
/* Auda hardware panel: draws the processor of cpu.js after each cycle. */
import { isCached } from './cache.js';
import { codeAddr } from './cpu.js';
import { areaOf } from './machine.js';

const PROGRAM_ROWS = 7;
const SYMBOLS = { ADD: '+', SUB: '-', MUL: '×', DIV: '÷', MOD: '%', POW: '^', LT: '<', LE: '<=', GT: '>', GE: '>=', EQ: '==', NE: '!=' };

// `tools` has the helpers of the screen: s, fill, hex, cellText, instruction.
export const createHardware = (root, tools) => {
  const { s, fill, hex, cellText, instruction } = tools;
  const h = s.hw;
  const $ = (selector) => root.querySelector(selector);
  const make = (tag, className, text) => {
    const el = document.createElement(tag);
    if (className) el.className = className;
    if (text !== undefined) el.textContent = text;
    return el;
  };
  // Rows are made once and reused, because this runs on every cycle.
  const rows = (box, count) => Array.from({ length: count }, () => {
    const row = make('div', 'hw__row');
    const cells = [make('span', 'hw__addr'), make('span', 'hw__value'), make('span', 'hw__tag')];
    row.append(...cells);
    box.append(row);
    return { row, cells };
  });
  const fillRow = ({ row, cells }, texts, className = '') => {
    row.className = `hw__row ${className}`;
    texts.forEach((t, i) => { cells[i].textContent = t; cells[i].title = t; });
  };
  const program = rows($('[data-hw="program"] .hw__rows'), PROGRAM_ROWS);
  let ram = [];
  let cache = [];
  let shape = '';
  // The rows follow the shape of the cache.
  const reshape = (store) => {
    if (shape === `${store.count} ${store.cells}`) return;
    shape = `${store.count} ${store.cells}`;
    for (const name of ['ram', 'cache']) $(`[data-hw="${name}"] .hw__rows`).replaceChildren();
    ram = rows($('[data-hw="ram"] .hw__rows'), store.cells);
    cache = rows($('[data-hw="cache"] .hw__rows'), store.count);
  };
  const regs = new Map([...root.querySelectorAll('[data-reg]')].map((el) => [el.dataset.reg, el]));

  const show = (v) => {
    if (v === undefined) return '·';
    if (typeof v === 'string') return v;
    if (v && v.data && v.kind === 'return') return hex(codeAddr(v.data.code, v.data.ip));
    if (v && v.data && v.kind === 'header') return fill(h.header, { n: v.data.length });
    return cellText(v);
  };
  const regText = (name, v) => {
    if (v === undefined) return '·';
    if (name === 'IR') return instruction(v);
    if (name === 'FP' && v === 0) return 'main';
    if (name === 'PC' || name === 'SP' || name === 'FP' || name === 'AR') return hex(v);
    return show(v);
  };
  const aluText = (ev) => {
    const a = ev.op === 'ADDR' ? hex(ev.a) : show(ev.a);
    const r = ev.op === 'ADDR' ? hex(ev.value) : show(ev.value);
    if (ev.op === 'ADDR') return `${a} + 8 × ${show(ev.b)} = ${r}`;
    if (ev.op === 'NEG') return `-(${a}) = ${r}`;
    if (ev.op === 'NOT') return `not ${a} = ${r}`;
    if (SYMBOLS[ev.op]) return `${a} ${SYMBOLS[ev.op]} ${show(ev.b)} = ${r}`;
    return `${ev.op}(${ev.b === undefined ? a : `${a}, ${show(ev.b)}`}) = ${r}`;
  };
  const describe = (cpu) => {
    if (cpu.stalled) return h.stalled;
    const ev = cpu.event;
    if (!ev) return h.filling;
    switch (ev.kind) {
      case 'read': return (ev.hit ? fill(h.hit, { addr: hex(ev.addr) }) : '') + fill(h.read, { value: show(ev.value), addr: hex(ev.addr), reg: ev.reg });
      case 'write': return (ev.hit ? fill(h.hit, { addr: hex(ev.addr) }) : '') + fill(h.write, { value: show(ev.value), addr: hex(ev.addr) });
      case 'miss': return fill(h.miss, { addr: hex(ev.addr), n: cpu.cache.index(ev.addr) });
      case 'fill': return fill(h.fill, { addr: hex(ev.addr), n: ev.n, total: cpu.cache.ramCycles });
      case 'back': return fill(h.back, { addr: hex(ev.addr), n: ev.n, total: cpu.cache.ramCycles });
      case 'snoop': return fill(h.snoop, { addr: hex(ev.addr), n: ev.n, total: cpu.cache.ramCycles });
      case 'invalidate': return fill(h.invalidate, { addr: hex(ev.addr) });
      case 'walk': return fill(h.walk, { page: ev.page, n: ev.n, total: ev.total });
      case 'fault': return fill(ev.old === null ? h.fault : h.fault_old, { page: ev.page, frame: ev.frame, old: ev.old, n: ev.n, total: ev.total });
      case 'interrupt': return ev.name === 'timer' ? h.timer : h.onkey;
      case 'predicted': return fill(h.predicted, { addr: hex(ev.addr) });
      case 'alu': return ev.op === 'TEST' ? fill(h.test, { value: show(ev.a) }) : fill(h.alu_does, { text: aluText(ev) });
      case 'jump': return fill(ev.missed ? h.missed : h.jump, { addr: hex(ev.addr) });
      case 'out': return fill(h.out, { text: ev.text });
      case 'more': return fill(h.more, { n: ev.n });
      case 'gc': return h.gc;
      case 'end': return h.end;
      default: return fill(h.control, { op: cpu.execute.ins.op });
    }
  };

  // A dot runs along the bus. A new element restarts the animation.
  const bus = (name, dir) => {
    const el = $(`[data-bus="${name}"]`);
    el.className = `hw__bus hw__bus--${el.dataset.axis}${dir ? ' hw__bus--on' : ''}`;
    el.replaceChildren(...(dir ? [make('i', `hw__dot hw__dot--${dir}`)] : []));
  };
  const on = (name, active) => $(`[data-hw="${name}"]`).classList.toggle('hw__block--on', active);

  const stage = (name, slot, { moving = false, flushed = false } = {}) => {
    const el = $(`[data-stage="${name}"]`);
    el.className = `hw__stage${slot ? ' hw__stage--full' : ''}${slot && moving ? ' hw__stage--on' : ''}${slot && flushed ? ' hw__stage--flushed' : ''}`;
    const text = el.querySelector('.hw__ins');
    text.textContent = slot ? instruction(slot.ins) : h.bubble;
    text.title = text.textContent;
    let state = '';
    if (slot && flushed) state = h.flushed;
    else if (slot && !moving) state = h.waiting;
    el.querySelector('.hw__state').textContent = state;
  };

  const draw = ({ cpu, cache: store }) => {
    reshape(store);
    const kind = cpu?.event?.kind;
    $('.hw__count').textContent = fill(h.count, { n: cpu ? cpu.cycles : 0, m: cpu ? cpu.retired : 0 }) + (cpu ? `, ${fill(h.rate, { hits: cpu.cache.hits, misses: cpu.cache.misses })}` : '');
    $('.hw__now').textContent = cpu ? (cpu.cycles ? describe(cpu) : h.ready) : h.idle;

    const flushed = Boolean(cpu?.flushed);
    stage('fetch', cpu?.fetch, { moving: cpu?.fetching, flushed });
    // The instruction in decode is new when it was not there in the cycle before.
    stage('decode', cpu?.decode, { moving: cpu?.decode !== drawn.decode, flushed });
    stage('execute', cpu?.execute, { moving: true });
    drawn.decode = cpu?.decode;

    // Program: the code being fetched, around the instruction in execute.
    const slots = cpu ? { fetch: cpu.fetch, decode: cpu.decode, execute: cpu.execute } : {};
    const code = cpu?.pc.code;
    const focus = [cpu?.execute, cpu?.decode, cpu?.fetch].find((x) => x && x.code === code)?.ip ?? cpu?.pc.ip ?? 0;
    const from = code ? Math.max(0, Math.min(focus - 2, code.ins.length - PROGRAM_ROWS)) : 0;
    $('[data-hw="program"] .hw__sub').textContent = code ? code.name : '';
    program.forEach((row, i) => {
      const ip = from + i;
      const ins = code?.ins[ip];
      if (!ins) { fillRow(row, ['', '', '']); return; }
      const at = Object.keys(slots).find((k) => slots[k]?.code === code && slots[k].ip === ip);
      fillRow(row, [hex(codeAddr(code, ip)), instruction(ins), at ? at[0].toUpperCase() : ''], at ? `hw__row--${at}` : '');
    });

    for (const [name, el] of regs) {
      const text = cpu ? regText(name, cpu.regs[name]) : '·';
      el.textContent = text;
      el.title = text;
      el.parentElement.classList.toggle('hw__row--changed', Boolean(cpu?.touched.has(name)));
    }

    const access = kind === 'read' || kind === 'write';
    const moving = kind === 'fill' || kind === 'back' || kind === 'snoop';
    cache.forEach((row, i) => {
      const line = cpu ? store.lines[i] : null;
      const active = (access || moving || kind === 'miss') && isCached(cpu.event.addr) && store.index(cpu.event.addr) === i;
      let className = '';
      if (active) className = moving || kind === 'miss' ? 'hw__row--miss' : cpu.event.hit ? 'hw__row--hit' : `hw__row--${kind}`;
      fillRow(row, [String(i), line ? `${hex(line.base)} ${s[areaOf(line.base)]}` : '·', line?.dirty ? '●' : ''], `${line?.dirty ? 'hw__row--dirty ' : ''}${className}`);
      if (line?.dirty) row.cells[2].title = h.dirty;
    });
    const badge = (name, text, className = '') => {
      const el = $(`[data-hw="${name}"] .hw__badge`);
      el.textContent = text;
      el.className = `hw__badge ${className}`;
    };
    if (kind === 'miss') badge('cache', 'MISS', 'hw__badge--miss');
    else badge('cache', cpu?.event?.hit ? 'HIT' : '', 'hw__badge--hit');
    badge('ram', moving ? `${cpu.event.n}/${store.ramCycles}` : '', 'hw__badge--miss');
    $('[data-hw="ram"] .hw__sub').textContent = cpu ? s[areaOf(cpu.line)] : '';
    const ramCells = cpu ? store.ramLine(store.base(cpu.line)) : [];
    ram.forEach((row, i) => {
      // The highest address comes first, as in the stack.
      const at = store.cells - 1 - i;
      if (!cpu) { fillRow(row, ['', '', '']); return; }
      const addr = store.base(cpu.line) + 8 * at;
      const tag = addr === cpu.regs.SP ? 'SP' : addr === cpu.regs.FP ? 'FP' : '';
      fillRow(row, [hex(addr), show(ramCells[at]), tag], moving ? `hw__row--${kind === 'fill' ? 'read' : 'write'}` : '');
    });

    const alu = cpu?.alu;
    $('[data-alu="a"]').textContent = alu ? (alu.op === 'ADDR' ? hex(alu.a) : show(alu.a)) : 'A';
    $('[data-alu="b"]').textContent = alu ? (alu.b === undefined ? '' : show(alu.b)) : 'B';
    $('[data-alu="op"]').textContent = alu ? (alu.op === 'ADDR' ? '+ 8 ×' : SYMBOLS[alu.op] ?? alu.op) : h.alu;
    $('[data-alu="r"]').textContent = alu ? (alu.op === 'ADDR' ? hex(alu.value) : show(alu.value)) : 'R';

    on('program', Boolean(cpu?.fetching));
    const bulk = kind === 'more';
    const looking = kind === 'miss';
    on('cache', access || moving || bulk || looking);
    on('ram', moving || bulk);
    on('regs', access || bulk || looking || kind === 'alu');
    on('alu', kind === 'alu');
    bus('program', cpu?.fetching ? 'forward' : '');
    bus('control', cpu?.execute ? 'forward' : '');
    // The address goes to the cache. On a hit the value comes back in the same cycle.
    let cacheDir = kind === 'write' || looking ? 'back' : '';
    if (kind === 'read' || bulk) cacheDir = cpu.event.hit ? 'round' : 'forward';
    bus('cache', cacheDir);
    bus('ram', kind === 'back' ? 'forward' : kind === 'fill' || bulk ? 'back' : '');
    bus('alu', kind === 'alu' ? 'forward' : '');
  };
  const drawn = { decode: null };
  return { draw, speed: (ms) => root.style.setProperty('--hw-cycle', `${Math.min(ms, 2000)}ms`) };
};
