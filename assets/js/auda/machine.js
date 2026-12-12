/*
  Auda Machine

  Copyright (c) 2026, Augusto Damasceno.
  All rights reserved.

  SPDX-License-Identifier: BSD-2-Clause
*/
/* Auda machine: runs the instructions one by one on a simulated memory of 8-byte cells.
   static: globals, text literals and function code. It only grows, until reset.
   heap:   lists and texts made while running. Reused by the garbage collector.
   stack:  operands and call frames. It grows down. */
import { AudaError, compile } from './compiler.js';

export const LAYOUT = {
  static: { start: 0x1000, cells: 1024 },
  io: { start: 0x3000, cells: 512 },
  heap: { start: 0x4000, cells: 2048 },
  stack: { start: 0x8000, cells: 4096 },
};
export const PROGRAM_START = 0x10000; // the line being run; functions are in the static memory
const STACK_TOP = LAYOUT.stack.start + LAYOUT.stack.cells * 8;
// The io area is memory that talks to the outside: one cell for each pixel, then the devices.
export const SCREEN = { width: 16, height: 16, colors: 8 };
const PIXELS = SCREEN.width * SCREEN.height;
export const IO = { key: PIXELS, period: PIXELS + 1, timer: PIXELS + 2, onkey: PIXELS + 3 };
export const ioAddr = (i) => LAYOUT.io.start + 8 * i;
const STEP_LIMIT = 1000000;
const TIME_LIMIT = 3000;
const OUTPUT_LIMIT = 500;
// Reasons to stop that may come in the middle of a good interrupt function, and the instructions that show a bad one.
const LIMITS = new Set(['stop', 'stepLimit', 'timeLimit', 'outputLimit']);
const STUCK = 10000;

export class Ref { constructor(addr) { this.addr = addr; } }
export class Fn { constructor(addr) { this.addr = addr; } }
// A cell that holds machine data instead of a value: kind 'return', 'frame', 'header' or 'code'.
export class Meta { constructor(kind, data) { this.kind = kind; this.data = data; } }

export const hex = (n) => '0x' + n.toString(16).toUpperCase().padStart(4, '0');
// The memory area of an address: static, io, stack or heap.
export const areaOf = (addr) => Object.keys(LAYOUT).find((k) => addr >= LAYOUT[k].start && addr < LAYOUT[k].start + LAYOUT[k].cells * 8);
const numberBytes = (number, size) => {
  const view = new DataView(new ArrayBuffer(8));
  if (size === 32) view.setFloat32(0, number); else view.setFloat64(0, number);
  return view;
};
// The bits of a number in IEEE 754: sign, exponent and fraction.
const ieee754 = (number, size) => {
  const view = numberBytes(number, size);
  let bits = '';
  for (let i = 0; i < size / 8; i++) bits += view.getUint8(i).toString(2).padStart(8, '0');
  const fraction = size === 32 ? 9 : 12;
  return `${bits[0]} ${bits.slice(1, fraction)} ${bits.slice(fraction)}`;
};
const encoder = new TextEncoder();
const decoder = new TextDecoder();

export class Machine {
  constructor() { this.reset(); }

  reset() {
    this.static = [];            // cells
    this.io = new Array(LAYOUT.io.cells).fill(0);
    this.ticks = 0;              // instructions since the last interrupt of the timer
    this.keyPending = false;
    this.released = false;       // the key went up before its interrupt
    this.inInterrupt = false;
    this.handler = 0;            // address of the function the interrupt called
    this.inside = 0;             // instructions that function has run
    this.pause = 0;              // milliseconds the program asked to wait
    this.stackTop = STACK_TOP;
    this.stackCells = LAYOUT.stack.cells;
    this.others = [];            // cores that share this memory
    this.heap = new Array(LAYOUT.heap.cells).fill(undefined);
    this.stack = [];             // cells, the last one is the top
    this.labels = [];            // what each stack cell is, for the screen
    this.globals = new Map();    // name -> static index
    this.items = [];             // static content in order: { kind, name, index, cells }
    this.literals = new Map();   // text -> static address
    this.codes = new Map();      // static address -> code object
    this.blocks = new Map();     // heap index -> { index, cells, kind, length }
    this.gaps = [{ index: 0, cells: LAYOUT.heap.cells }]; // free heap space, in order
    this.poked = new Map();      // address -> what memset replaced in a cell the machine depends on
    this.loose = new Map();      // address -> value memset left in free memory, until it is used
    this.output = [];
    this.changed = new Set();
    this.trace = null;           // when it is a list, gets every memory access and operation
    this.code = null;
    this.main = null;
    this.ip = 0;
    this.fp = 0;
    this.steps = 0;
    this.ran = 0;                // like steps, and a wait does not set it back to 0
    this.peak = 0;
    this.collected = null;
  }

  // ----- trace, for the hardware simulation -----
  note(kind, data) { this.trace.push({ kind, sp: this.stack.length, fp: this.fp, ...data }); }
  alu(op, a, b, r, reg = 'R') {
    if (this.trace) this.note('alu', { op, a, b, value: r, reg });
    return r;
  }
  readStack(i, reg) {
    if (this.trace) this.note('read', { addr: this.stackAddr(i), value: this.stack[i], reg });
    return this.stack[i];
  }

  // ----- addresses -----
  stackAddr(i) { return this.stackTop - 8 * (i + 1); }
  staticAddr(i) { return LAYOUT.static.start + 8 * i; }
  heapAddr(i) { return LAYOUT.heap.start + 8 * i; }
  heapIndex(addr) { return (addr - LAYOUT.heap.start) / 8; }
  inHeap(addr) { return addr >= LAYOUT.heap.start && addr < LAYOUT.heap.start + LAYOUT.heap.cells * 8; }

  // The error carries the source of the code that was running, which may be an older line.
  fail(code, values) {
    const error = new AudaError(code, this.ins ? this.ins.pos : 0, values);
    error.src = this.code ? this.code.src : '';
    throw error;
  }

  // ----- static -----
  growStatic(cells, item) {
    if (this.static.length + cells.length > LAYOUT.static.cells) this.fail('staticFull');
    const index = this.static.length;
    this.static.push(...cells);
    this.items.push({ ...item, index, cells: cells.length });
    cells.forEach((cell, i) => {
      this.changed.add(this.staticAddr(index + i));
      if (this.loose.size) this.loose.delete(this.staticAddr(index + i));
      if (this.trace && item.kind !== 'global') this.note('write', { addr: this.staticAddr(index + i), value: cell });
    });
    return index;
  }

  literal(text) {
    if (!this.literals.has(text)) {
      const index = this.growStatic(this.textCells(text), { kind: 'text', text });
      this.literals.set(text, this.staticAddr(index));
    }
    return new Ref(this.literals.get(text));
  }

  store(name, value) {
    if (!this.globals.has(name)) this.globals.set(name, this.growStatic([null], { kind: 'global', name }));
    const index = this.globals.get(name);
    this.static[index] = value;
    this.changed.add(this.staticAddr(index));
    if (this.trace) this.note('write', { addr: this.staticAddr(index), value });
  }

  define(code) {
    // The room for the global is checked first, so a full memory leaves nothing half done.
    if (this.static.length + code.ins.length + 1 + (this.globals.has(code.name) ? 0 : 1) > LAYOUT.static.cells) this.fail('staticFull');
    this.store(code.name, new Fn(this.growFunction(code)));
  }
  growFunction(code) {
    const cells = [new Meta('header', { kind: 'fn', length: code.ins.length }), ...code.ins.map((ins) => new Meta('code', ins))];
    const addr = this.staticAddr(this.growStatic(cells, { kind: 'fn', name: code.name, code }));
    code.addr = addr + 8;
    this.codes.set(addr, code);
    return addr;
  }

  // ----- texts and lists: a header cell, then the content -----
  textCells(text) {
    const bytes = encoder.encode(text);
    const cells = [new Meta('header', { kind: 'text', length: bytes.length })];
    for (let i = 0; i < bytes.length; i += 8) cells.push(bytes.slice(i, i + 8));
    return cells;
  }
  cellAt(addr, reg = 'R') {
    const value = this.inHeap(addr) ? this.heap[this.heapIndex(addr)] : this.static[(addr - LAYOUT.static.start) / 8];
    if (this.trace) this.note('read', { addr, value, reg });
    return value;
  }
  header(ref) {
    const cell = this.cellAt(ref.addr);
    if (!(cell instanceof Meta) || cell.kind !== 'header') this.fail('corrupted', { addr: hex(ref.addr) });
    return cell.data;
  }
  readText(ref) {
    const { length } = this.header(ref);
    const bytes = new Uint8Array(length);
    for (let i = 0; i < length; i += 8) {
      let cell = this.cellAt(ref.addr + 8 + i);
      // A number put here by memset is read as its eight bytes.
      if (typeof cell === 'number') cell = new Uint8Array(numberBytes(cell, 64).buffer);
      if (!(cell instanceof Uint8Array)) this.fail('corrupted', { addr: hex(ref.addr + 8 + i) });
      bytes.set(cell.subarray(0, length - i), i);
    }
    return decoder.decode(bytes);
  }
  // A list points to its elements: header cell { length, room }, then `room` cells.
  readList(ref) {
    const data = this.cellAt(ref.addr + 8, 'A');
    const from = data instanceof Ref && this.inHeap(data.addr) ? this.heapIndex(data.addr) : -1;
    if (this.blocks.get(from)?.kind !== 'data') this.fail('corrupted', { addr: hex(ref.addr + 8) });
    return { length: this.header(ref).length, from };
  }
  kindOf(v) {
    if (v === null) return 'nil';
    if (typeof v === 'number') return 'number';
    if (typeof v === 'boolean') return 'bool';
    if (v instanceof Fn) return 'function';
    return this.header(v).kind;
  }

  // ----- heap -----
  // First gap that fits.
  findRoom(cells) {
    const gap = this.gaps.find((g) => g.cells >= cells);
    if (!gap) return -1;
    const { index } = gap;
    gap.index += cells;
    gap.cells -= cells;
    return index;
  }
  // `sources` are the addresses the first cells are copied from.
  alloc(content, kind, sources = []) {
    let index = this.findRoom(content.length);
    if (index < 0) {
      this.collect();
      index = this.findRoom(content.length);
      if (index < 0) {
        const free = this.gaps.reduce((n, g) => n + g.cells, 0);
        if (free < content.length) this.fail('heapFull');
        this.fail('heapSplit', { free: free * 8, need: content.length * 8 });
      }
    }
    this.blocks.set(index, { index, cells: content.length, kind });
    content.forEach((c, i) => {
      if (this.trace && i < sources.length) this.note('read', { addr: sources[i], value: c, reg: 'R' });
      this.write(index + i, c);
    });
    return new Ref(this.heapAddr(index));
  }
  write(i, value) {
    this.heap[i] = value;
    this.forget(this.heapAddr(i));
    this.changed.add(this.heapAddr(i));
    if (this.trace && value !== undefined) this.note('write', { addr: this.heapAddr(i), value });
  }
  makeText(text) { return this.alloc(this.textCells(text), 'text'); }
  makeList(values) {
    const room = Math.max(4, values.length);
    // The elements are still on the stack here, so a collection cannot free them.
    const base = this.stack.length - values.length;
    const data = this.alloc([...values, ...new Array(room - values.length).fill(undefined)], 'data', values.map((_, i) => this.stackAddr(base + i)));
    this.push(data, 'temp');
    const list = this.alloc([new Meta('header', { kind: 'list', length: values.length, room }), data], 'list');
    this.pop();
    return list;
  }
  append(list, value) {
    const head = this.header(list);
    if (head.length === head.room) {
      const { from, length } = this.readList(list);
      const room = head.room * 2;
      const data = this.alloc([...this.heap.slice(from, from + length), ...new Array(room - length).fill(undefined)], 'data', Array.from({ length }, (_, i) => this.heapAddr(from + i)));
      this.write(this.heapIndex(list.addr) + 1, data);
      head.room = room;
    }
    this.write(this.readList(list).from + head.length, value);
    head.length++;
    this.changed.add(list.addr);
    if (this.trace) this.note('write', { addr: list.addr, value: this.heap[this.heapIndex(list.addr)] });
  }

  noCell(addr) { this.fail('badAddress', { addr: Number.isInteger(addr) && addr >= 0 ? hex(addr) : String(addr) }); }
  // The core that has the address in its stack.
  coreAt(addr) { return [this, ...this.others].find((m) => addr < m.stackTop && addr >= m.stackTop - 8 * m.stackCells); }
  // The cell at an address, without the program knowing. A free cell is undefined.
  peek(addr) {
    const area = areaOf(addr);
    let cell;
    if (area === 'stack') {
      const core = this.coreAt(addr);
      cell = core.stack[(core.stackTop - addr) / 8 - 1];
    } else cell = this[area][(addr - LAYOUT[area].start) / 8];
    return cell === undefined ? this.loose.get(addr) : cell;
  }
  // A normal write covers what memset left in the cell.
  forget(addr) {
    if (this.poked.size) this.poked.delete(addr);
    if (this.loose.size) this.loose.delete(addr);
  }
  // Writes any value in any cell. Cells the machine depends on keep a copy of what they had, for the saved state.
  memset(addr, value) {
    const area = areaOf(this.number(addr));
    const line = (addr - PROGRAM_START) / 8;
    const inLine = this.main !== null && line >= 0 && line < this.main.ins.length;
    if (addr % 8 !== 0 || (!area && !inLine)) this.noCell(addr);
    if (area === 'io') {
      this.writeIo((addr - LAYOUT.io.start) / 8, value);
      return;
    }
    const keep = (old) => { if (!this.poked.has(addr)) this.poked.set(addr, old); };
    const patch = (code, ip) => { code.ins[ip] = { op: 'BAD', pos: code.ins[ip].pos, node: code.ins[ip].node, arg: value, addr }; };
    if (inLine) {
      keep(new Meta('code', this.main.ins[line]));
      patch(this.main, line);
    } else if (area === 'static') {
      const i = (addr - LAYOUT.static.start) / 8;
      if (i >= this.static.length) this.loose.set(addr, value);
      else {
        const item = this.items.findLast((x) => x.index <= i);
        if (item.kind !== 'global') keep(this.static[i]);
        if (item.kind === 'fn' && i > item.index) patch(item.code, i - item.index - 1);
        this.static[i] = value;
      }
    } else if (area === 'heap') {
      const i = this.heapIndex(addr);
      const block = this.blockAt(i);
      if (!block) this.loose.set(addr, value);
      else {
        if (block.kind !== 'data') keep(this.heap[i]);
        this.heap[i] = value;
      }
    } else {
      const core = this.coreAt(addr);
      const i = (core.stackTop - addr) / 8 - 1;
      if (i >= core.stack.length) this.loose.set(addr, value);
      else {
        if (core.stack[i] instanceof Meta) keep(core.stack[i]);
        core.stack[i] = value;
      }
    }
    this.changed.add(addr);
    if (this.trace) this.note('write', { addr, value });
  }
  // The devices hold numbers, and the two interrupt cells hold a function.
  writeIo(i, value) {
    const vector = i === IO.timer || i === IO.onkey;
    if (vector && value instanceof Fn) {
      const code = this.codes.get(value.addr);
      if (code.params.length) this.fail('argCount', { name: code.name, need: code.params.length, got: 0 });
    } else this.number(value);
    this.io[i] = value;
    // A key that waits for a function that is gone does not wait for the next one.
    if (i === IO.onkey && !(value instanceof Fn)) {
      this.keyPending = false;
      this.releaseKey();
    }
    this.changed.add(ioAddr(i));
    if (this.trace) this.note('write', { addr: ioAddr(i), value });
  }
  readIo(i) {
    if (this.trace) this.note('read', { addr: ioAddr(i), value: this.io[i], reg: 'R' });
    return this.io[i];
  }
  // Reads the value of a cell. Cells with machine data are not values.
  memget(addr) {
    const area = areaOf(this.number(addr));
    if (addr % 8 !== 0 || !area) this.noCell(addr);
    if (area === 'io') return this.readIo((addr - LAYOUT.io.start) / 8);
    const cell = this.peek(addr) ?? null;
    if (this.trace) this.note('read', { addr, value: cell, reg: 'R' });
    // A pointer left by memset may have lost its block, and the elements of a list are not a value.
    const lost = cell instanceof Ref && this.inHeap(cell.addr) && !['text', 'list'].includes(this.blocks.get(this.heapIndex(cell.addr))?.kind);
    if (cell instanceof Meta || cell instanceof Uint8Array || lost) this.fail('notValue', { addr: hex(addr) });
    return cell;
  }

  // ----- interrupts -----
  // Which one is waiting: 'timer', 'onkey' or null. One does not stop another.
  get due() {
    if (this.inInterrupt) return null;
    if (this.keyPending && this.io[IO.onkey] instanceof Fn) return 'onkey';
    if (this.io[IO.timer] instanceof Fn && this.io[IO.period] >= 1 && this.ticks >= this.io[IO.period]) return 'timer';
    return null;
  }
  // Saves where the program is and goes to the function. It is a call the program did not make.
  interrupt(kind) {
    const fn = this.io[IO[kind]];
    if (kind === 'onkey') this.keyPending = false;
    const code = this.codes.get(fn.addr);
    this.handler = fn.addr;
    this.inside = 0;
    if (this.poked.has(fn.addr)) {
      this.inInterrupt = true;
      this.fail('corrupted', { addr: hex(fn.addr) });
    }
    this.push(fn, { frame: code.name });
    const base = this.stack.length;
    this.push(new Meta('return', { code: this.code, ip: this.ip, interrupt: true }), 'return');
    this.push(new Meta('frame', { fp: this.fp }), 'frame');
    this.fp = base;
    this.code = code;
    this.ip = 0;
    this.inInterrupt = true;
  }
  pressKey(code) {
    // A quick tap waits for its interrupt, so the function still sees which key it was.
    this.released = code === 0 && this.keyPending;
    if (this.released) return;
    this.io[IO.key] = code;
    if (code && this.io[IO.onkey] instanceof Fn) this.keyPending = true;
  }
  // The key that had gone up leaves the device.
  releaseKey() {
    if (this.released) this.io[IO.key] = 0;
    this.released = false;
  }

  // ----- cores -----
  // Another core on the same memory. Each one has half of the stack area.
  fork() {
    const core = new Core();
    core.host = this;
    this.stackCells = LAYOUT.stack.cells / 2;
    core.stackCells = this.stackCells;
    core.stackTop = STACK_TOP - this.stackCells * 8;
    core.others = [this];
    this.others = [core];
    return core;
  }
  // The other core goes away and the stack is whole again.
  join() {
    this.others = [];
    this.stackCells = LAYOUT.stack.cells;
  }

  blockAt(i) {
    for (const b of this.blocks.values()) if (i >= b.index && i < b.index + b.cells) return b;
    return null;
  }

  // Heap blocks that can be reached from the globals and from the stack.
  reachable() {
    const seen = new Set();
    const todo = [...this.globals.values()].map((i) => this.static[i]).concat(this.stack, ...this.others.map((m) => m.stack));
    while (todo.length) {
      const v = todo.pop();
      if (!(v instanceof Ref) || !this.inHeap(v.addr)) continue;
      const index = this.heapIndex(v.addr);
      if (seen.has(index)) continue;
      seen.add(index);
      const block = this.blocks.get(index);
      if (!block) continue;
      if (block.kind !== 'text') for (let i = 0; i < block.cells; i++) todo.push(this.heap[index + i]);
    }
    return seen;
  }
  collect() {
    const keep = this.reachable();
    let cells = 0;
    for (const b of [...this.blocks.values()]) {
      if (keep.has(b.index)) continue;
      for (let i = 0; i < b.cells; i++) this.write(b.index + i, undefined);
      cells += b.cells;
      this.blocks.delete(b.index);
    }
    this.findGaps();
    this.collected = (this.collected || 0) + cells * 8;
    if (this.trace) this.note('gc', {});
    return cells * 8;
  }
  findGaps() {
    this.gaps = [];
    let from = 0;
    for (const b of [...this.blocks.values()].sort((a, c) => a.index - c.index)) {
      if (b.index > from) this.gaps.push({ index: from, cells: b.index - from });
      from = b.index + b.cells;
    }
    if (from < LAYOUT.heap.cells) this.gaps.push({ index: from, cells: LAYOUT.heap.cells - from });
  }

  // ----- stack -----
  push(value, label) {
    if (this.stack.length >= this.stackCells) this.fail('stackOverflow');
    this.stack.push(value);
    this.labels.push(label);
    if (this.poked.size || this.loose.size) this.forget(this.stackAddr(this.stack.length - 1));
    this.changed.add(this.stackAddr(this.stack.length - 1));
    if (this.trace) this.note('write', { addr: this.stackAddr(this.stack.length - 1), value });
    if (this.stack.length > this.peak) this.peak = this.stack.length;
  }
  pop() {
    this.labels.pop();
    return this.stack.pop();
  }
  top(n = 0) { return this.stack[this.stack.length - 1 - n]; }
  drop(n) { this.stack.length -= n; this.labels.length -= n; }

  // ----- values -----
  number(v) {
    if (typeof v !== 'number') this.fail('wantNumber', { got: this.kindOf(v) });
    return v;
  }
  bool(v) {
    if (typeof v !== 'boolean') this.fail('wantBool', { got: this.kindOf(v) });
    return v;
  }
  test() { return this.alu('TEST', this.top(), undefined, this.bool(this.top())); }
  finite(v) {
    if (Number.isNaN(v)) this.fail('notNumber');
    if (!Number.isFinite(v)) this.fail('tooBig');
    return v;
  }
  same(a, b) {
    const kind = this.kindOf(a);
    if (kind !== this.kindOf(b)) return false;
    if (kind === 'text') return this.readText(a) === this.readText(b);
    if (kind === 'list' || kind === 'function') return a.addr === b.addr;
    return a === b;
  }
  format(value, quote = true) {
    let left = 1000;
    const go = (v, depth, q) => {
      if (left <= 0) return '…';
      let text;
      switch (this.kindOf(v)) {
        case 'nil': text = 'nil'; break;
        case 'text': text = q ? JSON.stringify(this.readText(v)) : this.readText(v); break;
        case 'function': { const c = this.codes.get(v.addr); text = `${c.name}(${c.params.join(', ')})`; break; }
        case 'list': {
          if (depth > 4) return '[…]';
          const { length, from } = this.readList(v);
          const parts = [];
          for (let i = 0; i < length && left > 0; i++) parts.push(i === 50 ? '…' : go(this.cellAt(this.heapAddr(from + i)), depth + 1, true));
          return `[${(length > 50 ? parts.slice(0, 51) : parts).join(', ')}]`;
        }
        default: text = Object.is(v, -0) ? '0' : String(v);
      }
      left -= text.length;
      return text;
    };
    return go(value, 0, quote);
  }
  position(v, length) {
    this.number(v);
    if (!Number.isInteger(v) || v < 0 || v >= length) this.fail('badIndex', { index: String(v), length });
    return v;
  }

  // ----- running -----
  load(src, optimized = false) {
    const code = compile(src, optimized);
    this.ins = null;
    this.stack.length = 0;
    this.labels.length = 0;
    this.output = [];
    this.changed.clear();
    this.collected = null;
    this.code = code;
    this.main = code;
    for (const addr of this.poked.keys()) if (addr >= LAYOUT.stack.start) this.poked.delete(addr);
    this.ip = 0;
    this.fp = 0;
    this.steps = 0;
    this.ran = 0;
    this.peak = 0;
    this.ticks = 0;
    this.keyPending = false;
    this.releaseKey();
    this.inInterrupt = false;
    this.pause = 0;
  }
  // Empties the stack after an error or a stop. Globals and heap stay as they are.
  // An interrupt function that fails would stop the next lines too, so its interrupt is turned off. Returns its name then.
  halt(reason = 'stop') {
    const failed = this.inInterrupt && (!LIMITS.has(reason) || this.inside > STUCK);
    const off = failed ? ['timer', 'onkey'].filter((k) => this.io[IO[k]] instanceof Fn && this.io[IO[k]].addr === this.handler) : [];
    for (const k of off) this.io[IO[k]] = 0;
    if (off.includes('timer')) this.io[IO.period] = 0;
    this.stack.length = 0;
    this.labels.length = 0;
    this.code = null;
    this.main = null;
    this.inInterrupt = false;
    this.keyPending = false;
    this.releaseKey();
    this.pause = 0;
    return off.length ? this.codes.get(this.handler).name : null;
  }
  get running() { return this.code !== null; }
  get next() { return this.code && this.code.ins[this.ip]; }

  run() {
    const end = performance.now() + TIME_LIMIT;
    for (let i = 1; this.running; i++) {
      this.step();
      if (i % 2048 === 0 && performance.now() > end) this.fail('timeLimit', { n: TIME_LIMIT / 1000 });
    }
  }
  // Runs for some milliseconds, or until the program asks to wait.
  runFor(ms) {
    const end = performance.now() + ms;
    for (let i = 1; this.running && !this.pause; i++) {
      this.step();
      if (i % 512 === 0 && performance.now() > end) return;
    }
  }
  show(text) {
    if (this.output.length >= OUTPUT_LIMIT) this.fail('outputLimit', { n: OUTPUT_LIMIT });
    this.output.push(text);
    if (this.trace) this.note('out', { text });
  }

  step() {
    this.ran++;
    if (++this.steps > STEP_LIMIT) this.fail('stepLimit', { n: STEP_LIMIT });
    const { due } = this;
    if (due) {
      this.interrupt(due);
      return;
    }
    const ins = this.code.ins[this.ip++];
    this.ins = ins;
    if (this.inInterrupt) this.inside++; else this.ticks++;
    const binary = (fn) => {
      const b = this.number(this.top());
      const a = this.number(this.top(1));
      const r = this.alu(ins.op, a, b, fn(a, b));
      this.drop(2);
      this.push(r, 'temp');
    };
    switch (ins.op) {
      case 'PUSH': this.push(ins.arg, 'temp'); break;
      case 'TEXT': this.push(this.literal(ins.arg), 'temp'); break;
      case 'LOCAL': this.push(this.readStack(this.fp + ins.n, 'R'), 'temp'); break;
      case 'LOAD':
        if (!this.globals.has(ins.arg)) this.fail('unknownName', { name: ins.arg });
        this.push(this.cellAt(this.staticAddr(this.globals.get(ins.arg))), 'temp');
        break;
      case 'SETLOCAL':
        this.stack[this.fp + ins.n] = this.top();
        this.changed.add(this.stackAddr(this.fp + ins.n));
        if (this.trace) this.note('write', { addr: this.stackAddr(this.fp + ins.n), value: this.top() });
        this.pop();
        break;
      case 'ENTER': this.code.locals.forEach((n) => this.push(null, { local: n })); break;
      case 'DUP': this.push(this.readStack(this.stack.length - 1, 'R'), 'temp'); break;
      case 'POP': this.pop(); break;
      case 'STORE':
        this.store(ins.arg, this.top());
        this.pop();
        break;
      case 'DEF': this.define(ins.arg); break;
      case 'LIST': {
        const list = this.makeList(ins.arg ? this.stack.slice(-ins.arg) : []);
        this.drop(ins.arg);
        this.push(list, 'temp');
        break;
      }
      case 'INDEX': {
        const kind = this.kindOf(this.top(1));
        let value;
        if (kind === 'list') {
          const { length, from } = this.readList(this.top(1));
          const at = this.heapAddr(from + this.position(this.top(), length));
          value = this.cellAt(this.alu('ADDR', this.heapAddr(from), this.top(), at, 'AR'));
        } else if (kind === 'text') {
          const chars = [...this.readText(this.top(1))];
          value = this.makeText(chars[this.position(this.top(), chars.length)]);
        } else this.fail('wantList', { got: kind });
        this.drop(2);
        this.push(value, 'temp');
        break;
      }
      case 'SETIDX': {
        const list = this.top(2);
        if (this.kindOf(list) !== 'list') this.fail('wantOnlyList', { got: this.kindOf(list) });
        const { length, from } = this.readList(list);
        const at = from + this.position(this.top(1), length);
        this.alu('ADDR', this.heapAddr(from), this.top(1), this.heapAddr(at), 'AR');
        this.write(at, this.readStack(this.stack.length - 1, 'R'));
        this.drop(3);
        break;
      }
      case 'ADD':
        if (this.kindOf(this.top()) === 'text' && this.kindOf(this.top(1)) === 'text') {
          const text = this.makeText(this.readText(this.top(1)) + this.readText(this.top()));
          this.drop(2);
          this.push(text, 'temp');
        } else binary((a, b) => this.finite(a + b));
        break;
      case 'SUB': binary((a, b) => this.finite(a - b)); break;
      case 'MUL': binary((a, b) => this.finite(a * b)); break;
      case 'POW': binary((a, b) => this.finite(a ** b)); break;
      case 'DIV': binary((a, b) => (b === 0 ? this.fail('divZero') : this.finite(a / b))); break;
      case 'MOD': binary((a, b) => (b === 0 ? this.fail('divZero') : this.finite(((a % b) + b) % b))); break;
      case 'LT': binary((a, b) => a < b); break;
      case 'LE': binary((a, b) => a <= b); break;
      case 'GT': binary((a, b) => a > b); break;
      case 'GE': binary((a, b) => a >= b); break;
      case 'EQ': case 'NE': {
        const r = this.alu(ins.op, this.top(1), this.top(), this.same(this.top(1), this.top()) === (ins.op === 'EQ'));
        this.drop(2);
        this.push(r, 'temp');
        break;
      }
      case 'NEG': { const v = this.alu('NEG', this.top(), undefined, -this.number(this.top())); this.pop(); this.push(v, 'temp'); break; }
      case 'NOT': { const v = this.alu('NOT', this.top(), undefined, !this.bool(this.top())); this.pop(); this.push(v, 'temp'); break; }
      case 'BOOL': this.test(); break;
      case 'AND': if (!this.test()) this.ip = ins.arg; else this.pop(); break;
      case 'OR': if (this.test()) this.ip = ins.arg; else this.pop(); break;
      case 'JUMP': this.ip = ins.arg; break;
      case 'JUMPF': if (!this.test()) this.ip = ins.arg; this.pop(); break;
      case 'CALL': {
        const callee = this.top(ins.arg);
        if (!(callee instanceof Fn)) this.fail('wantFunction', { got: this.kindOf(callee) });
        const code = this.codes.get(callee.addr);
        if (this.poked.has(callee.addr)) this.fail('corrupted', { addr: hex(callee.addr) });
        if (code.params.length !== ins.arg) this.fail('argCount', { name: code.name, need: code.params.length, got: ins.arg });
        // Frame, from bottom to top: function, arguments, return point, previous frame.
        const base = this.stack.length - ins.arg;
        this.labels[base - 1] = { frame: code.name };
        code.params.forEach((p, i) => { this.labels[base + i] = { param: p }; });
        this.push(new Meta('return', { code: this.code, ip: this.ip }), 'return');
        this.push(new Meta('frame', { fp: this.fp }), 'frame');
        this.fp = base;
        this.code = code;
        this.ip = 0;
        break;
      }
      case 'RET': {
        const value = this.top();
        const base = this.fp;
        const n = this.code.params.length;
        const ret = this.readStack(base + n, 'PC');
        const frame = this.readStack(base + n + 1, 'FP');
        if (!(ret instanceof Meta)) this.fail('corrupted', { addr: hex(this.stackAddr(base + n)) });
        if (!(frame instanceof Meta)) this.fail('corrupted', { addr: hex(this.stackAddr(base + n + 1)) });
        const back = ret.data;
        this.fp = frame.data.fp;
        this.drop(this.stack.length - base + 1);
        // An interrupt gives nothing back: the program goes on as if nothing happened.
        if (back.interrupt) {
          this.inInterrupt = false;
          this.ticks = 0;
          if (!this.keyPending) this.releaseKey();
        } else this.push(value, 'temp');
        this.code = back.code;
        this.ip = back.ip;
        break;
      }
      case 'NATIVE': {
        const value = this.native(ins.arg);
        this.drop(ins.n);
        this.push(value, 'temp');
        break;
      }
      case 'SHOW':
        if (this.top() !== null) this.show(this.format(this.top()));
        this.pop();
        break;
      case 'BAD': this.fail('badInstruction', { addr: hex(ins.addr) }); break;
      case 'END': this.code = null; this.main = null; break;
    }
  }

  native(name) {
    const a = this.top();
    switch (name) {
      case 'print': this.show(this.format(a, false)); return null;
      case 'len': {
        const kind = this.kindOf(a);
        if (kind === 'list') return this.header(a).length;
        if (kind === 'text') return [...this.readText(a)].length;
        return this.fail('wantList', { got: kind });
      }
      case 'push':
        if (this.kindOf(this.top(1)) !== 'list') this.fail('wantOnlyList', { got: this.kindOf(this.top(1)) });
        this.append(this.top(1), a);
        return null;
      case 'str': return this.kindOf(a) === 'text' ? a : this.makeText(this.format(a));
      case 'type': return this.literal(this.kindOf(a));
      case 'ieee754': {
        const number = this.number(this.top(1));
        if (this.number(a) !== 32 && a !== 64) this.fail('badBits', { got: String(a) });
        if (a === 32 && !Number.isFinite(Math.fround(number))) this.fail('noFit', { got: String(number) });
        return this.makeText(this.alu(name, number, a, ieee754(number, a)));
      }
      case 'memget': return this.memget(a);
      case 'swap': {
        // Reads and writes in one instruction, so another core cannot come in between.
        const old = this.memget(this.top(1));
        this.memset(this.top(1), a);
        return old;
      }
      case 'pixel': {
        const [x, y, color] = [this.number(this.top(2)), this.number(this.top(1)), this.number(a)];
        const inside = (n, size) => Number.isInteger(n) && n >= 0 && n < size;
        if (!inside(x, SCREEN.width) || !inside(y, SCREEN.height) || !inside(color, SCREEN.colors)) this.fail('badPixel');
        this.writeIo(y * SCREEN.width + x, color);
        return null;
      }
      case 'key': return this.readIo(IO.key);
      case 'wait':
        if (this.number(a) < 0 || a > 10000) this.fail('badWait');
        this.pause = a;
        return null;
      case 'every':
        if (!Number.isInteger(this.number(this.top(1))) || this.top(1) < 0) this.fail('badPeriod');
        if (this.top(1) > 0 && !(a instanceof Fn)) this.fail('wantFunction', { got: this.kindOf(a) });
        this.writeIo(IO.timer, this.top(1) > 0 ? a : 0);
        this.writeIo(IO.period, this.top(1));
        this.ticks = 0;
        return null;
      case 'onkey':
        if (a !== null && !(a instanceof Fn)) this.fail('wantFunction', { got: this.kindOf(a) });
        this.writeIo(IO.onkey, a === null ? 0 : a);
        return null;
      case 'memset': this.memset(this.top(1), a); return null;
      case 'gc': return this.collect();
      case 'min': return this.alu(name, this.top(1), a, Math.min(this.number(this.top(1)), this.number(a)));
      case 'max': return this.alu(name, this.top(1), a, Math.max(this.number(this.top(1)), this.number(a)));
      case 'round': return this.alu(name, a, undefined, Math.sign(this.number(a)) * Math.round(Math.abs(a)));
      case 'ln': return this.alu(name, a, undefined, this.finite(Math.log(this.number(a))));
      default: return this.alu(name, a, undefined, this.finite(Math[name](this.number(a))));
    }
  }
}

// The second core: its own stack and position, and the memory of the first. Interrupts go to the first.
const SHARED = ['static', 'io', 'heap', 'globals', 'items', 'literals', 'codes', 'blocks', 'gaps', 'poked', 'loose', 'output', 'changed', 'collected'];
class Core extends Machine {
  get due() { return null; }
}
for (const k of SHARED) {
  Object.defineProperty(Core.prototype, k, {
    get() { return this.host?.[k]; },
    set(v) { if (this.host) this.host[k] = v; },
  });
}
