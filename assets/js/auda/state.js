/*
  Auda State

  Copyright (c) 2026, Augusto Damasceno.
  All rights reserved.

  SPDX-License-Identifier: BSD-2-Clause
*/
/* Auda state: saves the machine as JSON and loads it back.
   The file has the source of the code, not its instructions: loading compiles it again.
   Everything is checked, so a file changed by hand cannot leave the machine in an impossible state. */
import { compile } from './compiler.js';
import { Fn, hex, IO, LAYOUT, Machine, Meta, PROGRAM_START, Ref } from './machine.js';

const FORMAT = 'auda-state';
const VERSION = 2;            // version 1 had no devices and no interrupts
export const SIZE_LIMIT = 2000000;

export const save = (m) => {
  const units = [];
  const codeId = (code) => {
    if (!units.includes(code.unit)) units.push(code.unit);
    return { program: units.indexOf(code.unit), code: code.unit.indexOf(code) };
  };
  const value = (v) => {
    if (v instanceof Ref) return { ref: hex(v.addr) };
    if (v instanceof Fn) return { function: hex(v.addr) };
    if (v instanceof Meta) return v.kind === 'return' ? { return: { ...codeId(v.data.code), ip: v.data.ip, ...(v.data.interrupt ? { interrupt: true } : {}) } } : { frame: v.data.fp };
    return Object.is(v, -0) ? { number: '-0' } : v;
  };
  // A pointer memset left where the collector does not look may have lost its block.
  const alive = (v) => !(v instanceof Ref) || !m.inHeap(v.addr) || ['text', 'list'].includes(m.blocks.get(m.heapIndex(v.addr))?.kind);
  const original = (addr, cell) => (m.poked.has(addr) ? m.poked.get(addr) : cell);
  const textOf = (b) => {
    const [, ...cells] = m.heap.slice(b.index, b.index + b.cells).map((c, i) => original(m.heapAddr(b.index + i), c));
    return new TextDecoder().decode(new Uint8Array(cells.flatMap((c) => [...c])));
  };
  const cellOf = (addr) => {
    if (addr >= PROGRAM_START) return m.main.ins[(addr - PROGRAM_START) / 8].arg;
    if (addr >= LAYOUT.stack.start) return m.stack[(m.stackAddr(0) - addr) / 8];
    return m.inHeap(addr) ? m.heap[m.heapIndex(addr)] : m.static[(addr - LAYOUT.static.start) / 8];
  };
  const inUse = (addr) => addr < LAYOUT.stack.start || (m.running && (addr >= PROGRAM_START || (m.stackAddr(0) - addr) / 8 < m.stack.length));
  const patches = [...[...m.poked.keys()].filter(inUse).map((addr) => [addr, cellOf(addr)]), ...m.loose]
    .map(([addr, v]) => ({ address: hex(addr), value: alive(v) ? value(v) : null }));
  const statics = m.items.map((item) => {
    const address = hex(m.staticAddr(item.index));
    if (item.kind === 'global') return { address, kind: 'variable', name: item.name, value: value(m.static[item.index]) };
    if (item.kind === 'text') return { address, kind: 'text', text: item.text };
    return { address, kind: 'function', name: item.name, ...codeId(item.code) };
  });
  const heap = [...m.blocks.values()].sort((a, b) => a.index - b.index).map((b) => {
    const addr = m.heapAddr(b.index);
    const block = { address: hex(addr), kind: b.kind };
    if (b.kind === 'text') return { ...block, text: textOf(b) };
    const cells = m.heap.slice(b.index, b.index + b.cells);
    if (b.kind === 'list') {
      const head = original(addr, cells[0]).data;
      return { ...block, length: head.length, room: head.room, data: m.poked.has(addr + 8) || !(cells[1] instanceof Ref) ? null : hex(cells[1].addr) };
    }
    const used = cells.findLastIndex((c) => c !== undefined) + 1;
    return { ...block, room: b.cells, cells: cells.slice(0, used).map((c) => (c === undefined ? { free: true } : value(c))) };
  });
  const run = m.running ? { ...codeId(m.code), ip: m.ip, fp: m.fp, steps: m.steps, peak: m.peak, ticks: m.ticks, stack: m.stack.map((v, i) => value(original(m.stackAddr(i), v))) } : null;
  return JSON.stringify({ format: FORMAT, version: VERSION, programs: units.map((u) => u[0].src), optimized: units.flatMap((u, i) => (u[0].optimized ? [i] : [])), static: statics, heap, io: m.io.flatMap((v, i) => (v === 0 && !Object.is(v, -0) ? [] : [[i, value(v)]])), run, patches }, null, 2);
};

// How many operands are on the stack before each instruction. Undefined where it never gets.
const depths = (code) => {
  const out = [];
  const todo = [[0, 0]];
  while (todo.length) {
    const [ip, depth] = todo.pop();
    if (out[ip] !== undefined) continue;
    out[ip] = depth;
    const { op, arg, n } = code.ins[ip];
    let change = -1; // operations with two operands, STORE, SHOW, INDEX
    if (['PUSH', 'TEXT', 'LOCAL', 'LOAD', 'DUP'].includes(op)) change = 1;
    else if (op === 'ENTER') change = arg;
    else if (['DEF', 'JUMP', 'BOOL', 'NEG', 'NOT'].includes(op)) change = 0;
    else if (op === 'LIST') change = 1 - arg;
    else if (op === 'SETIDX') change = -3;
    else if (op === 'CALL') change = -arg;
    else if (op === 'NATIVE') change = 1 - n;
    if (op === 'END' || op === 'RET') continue;
    if (op === 'JUMP') todo.push([arg, depth]);
    else todo.push([ip + 1, depth + change]);
    if (op === 'JUMPF') todo.push([arg, depth - 1]);
    if (op === 'AND' || op === 'OR') todo.push([arg, depth]);
  }
  return out;
};

const check = (ok) => { if (!ok) throw new Error('bad state'); };
const isCount = (n, max) => Number.isInteger(n) && n >= 0 && n <= max;

// Returns a new machine, or throws when the text is not a valid state.
export const load = (text) => {
  check(text.length <= SIZE_LIMIT);
  const data = JSON.parse(text);
  check(data && data.format === FORMAT && (data.version === VERSION || data.version === 1));
  check(Array.isArray(data.programs) && Array.isArray(data.static) && Array.isArray(data.heap) && Array.isArray(data.patches));
  const m = new Machine();
  // Older files do not have the list of the optimized ones.
  const optimized = data.optimized ?? [];
  check(Array.isArray(optimized) && optimized.every((i) => isCount(i, data.programs.length - 1)));
  const units = data.programs.map((src, i) => {
    check(typeof src === 'string');
    return compile(src, optimized.includes(i)).unit;
  });
  const codeOf = (o) => {
    const code = units[o.program]?.[o.code];
    check(code && isCount(o.program, units.length) && isCount(o.code, units[o.program].length));
    return code;
  };
  const address = (s) => {
    check(typeof s === 'string' && /^0x[0-9A-F]{4,5}$/.test(s));
    return parseInt(s, 16);
  };

  // Static: the items come in order, so each one gets the address it had.
  const texts = new Set();     // addresses a value can point to
  const lists = new Set();
  const variables = [];
  for (const item of data.static) {
    check(item && address(item.address) === m.staticAddr(m.static.length));
    const addr = m.staticAddr(m.static.length);
    if (item.kind === 'variable') {
      check(typeof item.name === 'string' && /^[\p{L}_][\p{L}\p{N}_]*$/u.test(item.name) && !m.globals.has(item.name));
      m.globals.set(item.name, m.growStatic([null], { kind: 'global', name: item.name }));
      variables.push(item);
    } else if (item.kind === 'text') {
      check(typeof item.text === 'string' && !m.literals.has(item.text));
      m.growStatic(m.textCells(item.text), { kind: 'text', text: item.text });
      m.literals.set(item.text, addr);
      texts.add(addr);
    } else {
      check(item.kind === 'function');
      const code = codeOf(item);
      check(code !== code.unit[0] && code.addr === undefined);
      m.growFunction(code);
    }
  }

  // Heap: first the blocks, then what they point to.
  const rooms = new Map();     // address of the elements of a list -> { room, used }
  let end = LAYOUT.heap.start;
  for (const b of data.heap) {
    check(b);
    const addr = address(b.address);
    check(addr >= end && addr % 8 === 0);
    let cells;
    if (b.kind === 'text') {
      check(typeof b.text === 'string');
      cells = m.textCells(b.text);
      texts.add(addr);
    } else if (b.kind === 'list') {
      check(isCount(b.length, b.room) && isCount(b.room, LAYOUT.heap.cells));
      cells = [new Meta('header', { kind: 'list', length: b.length, room: b.room }), b.data === null ? null : new Ref(address(b.data))];
      lists.add(addr);
    } else {
      check(b.kind === 'data' && Array.isArray(b.cells) && isCount(b.room, LAYOUT.heap.cells) && b.room > 0 && b.cells.length <= b.room);
      cells = new Array(b.room).fill(undefined);
      rooms.set(addr, { room: b.room, used: b.cells.length, holes: b.cells.flatMap((c, i) => (c?.free === true ? [i] : [])) });
    }
    end = addr + cells.length * 8;
    check(end <= LAYOUT.heap.start + LAYOUT.heap.cells * 8);
    const index = m.heapIndex(addr);
    m.blocks.set(index, { index, cells: cells.length, kind: b.kind });
    cells.forEach((c, i) => m.write(index + i, c));
  }
  m.findGaps();
  const value = (v) => {
    if (v === null || typeof v === 'boolean') return v;
    if (typeof v === 'number') {
      check(Number.isFinite(v));
      return v;
    }
    check(typeof v === 'object' && Object.keys(v).length === 1);
    if (v.number === '-0') return -0;
    if ('ref' in v) {
      const addr = address(v.ref);
      check(texts.has(addr) || lists.has(addr));
      return new Ref(addr);
    }
    const addr = address(v.function);
    check(m.codes.has(addr));
    return new Fn(addr);
  };
  for (const b of data.heap) {
    if (b.kind === 'list') {
      // Without its elements, a list only works as a broken one.
      if (b.data === null) continue;
      const elements = rooms.get(address(b.data));
      check(elements && elements.room === b.room && elements.used >= b.length && !elements.holes.some((i) => i < b.length));
    } else if (b.kind === 'data') b.cells.forEach((c, i) => m.write(m.heapIndex(address(b.address)) + i, c?.free === true ? undefined : value(c)));
  }
  for (const v of variables) m.static[m.globals.get(v.name)] = value(v.value);

  // Devices: numbers, and functions without arguments in the interrupt cells.
  if (data.version === 1) check(data.io === undefined);
  else check(Array.isArray(data.io));
  for (const entry of data.io ?? []) {
    check(Array.isArray(entry) && entry.length === 2 && isCount(entry[0], LAYOUT.io.cells - 1));
    const v = value(entry[1]);
    if (v instanceof Fn) check((entry[0] === IO.timer || entry[0] === IO.onkey) && m.codes.get(v.addr).params.length === 0);
    else check(typeof v === 'number');
    m.io[entry[0]] = v;
  }

  // A line that was running: every frame must have what its code expects.
  if (data.run !== null) {
    const { run } = data;
    check(run && Array.isArray(run.stack) && run.stack.length <= LAYOUT.stack.cells);
    check(isCount(run.steps, 1e6) && isCount(run.peak, LAYOUT.stack.cells) && run.peak >= run.stack.length);
    const entry = run.stack.length;
    let at = entry;            // frames are read from the top to the bottom
    let code = codeOf(run);
    let { ip, fp } = run;
    let suspended = null;      // why the code below is waiting: 'call', 'interrupt' or null for the one on top
    let interrupts = 0;
    const cache = new Map();
    for (;;) {
      if (!cache.has(code)) cache.set(code, depths(code));
      const depth = cache.get(code)[ip];
      check(isCount(ip, code.ins.length - 1) && depth !== undefined);
      const isMain = code === code.unit[0];
      // A suspended caller lost the function and the arguments, which belong to the frame above.
      const operands = suspended === 'call' ? depth - 1 : depth;
      if (suspended === 'call') check(ip > 0 && code.ins[ip - 1].op === 'CALL');
      for (let i = 0; i < operands; i++) {
        at--;
        check(at >= 0);
        m.stack[at] = value(run.stack[at]);
        m.labels[at] = 'temp';
      }
      code.locals.forEach((name, i) => { if (i < operands) m.labels[at + i] = { local: name }; });
      if (isMain) {
        check(at === 0 && fp === 0);
        break;
      }
      const n = code.params.length;
      const base = at - 2 - n;
      check(base >= 1 && fp === base && code.addr !== undefined);
      const { return: back } = run.stack[at - 2] ?? {};
      const { frame } = run.stack[at - 1] ?? {};
      check(back && isCount(frame, entry));
      for (let i = 0; i < n; i++) {
        m.stack[base + i] = value(run.stack[base + i]);
        m.labels[base + i] = { param: code.params[i] };
      }
      const callee = value(run.stack[base - 1]);
      check(callee instanceof Fn && m.codes.get(callee.addr) === code);
      m.stack[base - 1] = callee;
      m.labels[base - 1] = { frame: code.name };
      const caller = codeOf(back);
      m.stack[at - 2] = new Meta('return', { code: caller, ip: back.ip, ...(back.interrupt === true ? { interrupt: true } : {}) });
      m.labels[at - 2] = 'return';
      m.stack[at - 1] = new Meta('frame', { fp: frame });
      m.labels[at - 1] = 'frame';
      if (back.interrupt === true) {
        interrupts++;
        m.handler = callee.addr;
        check(n === 0);
      } else check(back.interrupt === undefined && caller.ins[back.ip - 1]?.op === 'CALL' && caller.ins[back.ip - 1].arg === n);
      at = base - 1;
      code = caller;
      ip = back.ip;
      fp = frame;
      suspended = back.interrupt === true ? 'interrupt' : 'call';
    }
    m.code = codeOf(run);
    m.main = code;
    m.ip = run.ip;
    m.fp = run.fp;
    m.steps = run.steps;
    m.peak = run.peak;
    check(interrupts <= 1 && (run.ticks === undefined || isCount(run.ticks, 1e6)));
    m.ticks = run.ticks ?? 0;
    m.inInterrupt = interrupts === 1;
  }
  // What memset changed, over the sound state.
  const operandsOf = (p) => [address(p?.address), value(p.value)];
  for (const [addr, v] of data.patches.map(operandsOf)) m.memset(addr, v);
  m.changed.clear();
  return m;
};
