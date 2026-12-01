/* Auda hardware panel: draws the processor of cpu.js after each cycle. BSD-2-Clause. */
import { codeAddr } from './cpu.js';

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
  const ram = rows($('[data-hw="ram"] .hw__rows'), 8);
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
    if (ev.op === 'TEST') return `${a}?`;
    if (ev.op === 'NEG') return `-(${a}) = ${r}`;
    if (ev.op === 'NOT') return `not ${a} = ${r}`;
    if (SYMBOLS[ev.op]) return `${a} ${SYMBOLS[ev.op]} ${show(ev.b)} = ${r}`;
    return `${ev.op}(${ev.b === undefined ? a : `${a}, ${show(ev.b)}`}) = ${r}`;
  };
  const describe = (cpu) => {
    const ev = cpu.event;
    if (!ev) return h.filling;
    switch (ev.kind) {
      case 'read': return fill(h.read, { value: show(ev.value), addr: hex(ev.addr), reg: ev.reg });
      case 'write': return fill(h.write, { value: show(ev.value), addr: hex(ev.addr) });
      case 'alu': return fill(h.alu_does, { text: aluText(ev) });
      case 'jump': return fill(h.jump, { addr: hex(ev.addr) });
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

  const draw = (cpu) => {
    const kind = cpu?.event?.kind;
    $('.hw__count').textContent = fill(h.count, { n: cpu ? cpu.cycles : 0, m: cpu ? cpu.retired : 0 });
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
      fillRow(row, [hex(codeAddr(code, ip)), instruction(ins), at ? h[at][0] : ''], at ? `hw__row--${at}` : '');
    });

    for (const [name, el] of regs) {
      const text = cpu ? regText(name, cpu.regs[name]) : '·';
      el.textContent = text;
      el.title = text;
      el.parentElement.classList.toggle('hw__row--changed', Boolean(cpu?.touched.has(name)));
    }

    const line = cpu?.ramLine();
    $('[data-hw="ram"] .hw__sub').textContent = line?.name ? s[line.name] : '';
    ram.forEach((row, i) => {
      const cell = line?.cells[7 - i];
      if (!cell) { fillRow(row, ['', '', '']); return; }
      const active = (kind === 'read' || kind === 'write') && cpu.event.addr === cell.addr;
      const tag = cell.addr === cpu.regs.SP ? 'SP' : cell.addr === cpu.regs.FP ? 'FP' : '';
      fillRow(row, [hex(cell.addr), show(cell.value), tag], active ? `hw__row--${kind}` : '');
    });

    const alu = cpu?.alu;
    $('[data-alu="a"]').textContent = alu ? (alu.op === 'ADDR' ? hex(alu.a) : show(alu.a)) : 'A';
    $('[data-alu="b"]').textContent = alu ? (alu.b === undefined ? '' : show(alu.b)) : 'B';
    $('[data-alu="op"]').textContent = alu ? (alu.op === 'ADDR' ? '+ 8 ×' : SYMBOLS[alu.op] ?? alu.op) : h.alu;
    $('[data-alu="r"]').textContent = alu ? (alu.op === 'ADDR' ? hex(alu.value) : show(alu.value)) : 'R';

    const memory = kind === 'read' || kind === 'write' || kind === 'more';
    on('program', Boolean(cpu?.fetching));
    on('ram', memory);
    on('regs', memory || kind === 'alu');
    on('alu', kind === 'alu');
    bus('program', cpu?.fetching ? 'forward' : '');
    bus('control', cpu?.execute ? 'forward' : '');
    bus('ram', kind === 'read' || kind === 'more' ? 'forward' : kind === 'write' ? 'back' : '');
    bus('alu', kind === 'alu' ? 'forward' : '');
  };
  const drawn = { decode: null };
  return { draw, speed: (ms) => root.style.setProperty('--hw-cycle', `${Math.min(ms, 2000)}ms`) };
};
