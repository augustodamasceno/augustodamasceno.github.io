/*
  Auda Cache

  Copyright (c) 2026, Augusto Damasceno.
  All rights reserved.

  SPDX-License-Identifier: BSD-2-Clause
*/
/* Auda cache, between the processor and the RAM. It starts with 8 lines of 8 cells (64 bytes), one place for each line.
   A changed line goes back to the RAM when it leaves. */
import { areaOf, PROGRAM_START } from './machine.js';

export const DEFAULT = { lines: 8, cells: 8, ways: 1 };
// Cycles to move a line between the cache and the RAM.
export const ramCycles = (cells) => 2 + Math.ceil(cells / 4);

// The program memory has its own path, and the devices must not be copied.
export const isCached = (addr) => addr < PROGRAM_START && areaOf(addr) !== 'io';

export class Cache {
  constructor(shape = DEFAULT) {
    this.peer = null;            // the cache of the other core, on the same RAM
    this.configure(shape);
  }

  configure({ lines, cells, ways }) {
    Object.assign(this, { count: lines, cells, ways, sets: lines / ways, lineBytes: cells * 8, ramCycles: ramCycles(cells) });
    this.clear();
  }
  clear() {
    this.lines = new Array(this.count).fill(null);   // { base, dirty, cells, used }, the ways of a set together
    this.ram = new Map();
    this.hits = 0;
    this.misses = 0;
    this.clock = 0;
    this.seeded = false;
  }
  // The counters of the next line. The lines stay.
  restart() {
    this.hits = 0;
    this.misses = 0;
  }
  // Copies the memory of the machine to the RAM. It stays until something changes the memory without the cache.
  seed(machine) {
    if (this.seeded) return;
    this.clear();
    this.seeded = true;
    machine.static.forEach((cell, i) => this.ram.set(machine.staticAddr(i), cell));
    machine.heap.forEach((cell, i) => { if (cell !== undefined) this.ram.set(machine.heapAddr(i), cell); });
    machine.stack.forEach((cell, i) => this.ram.set(machine.stackAddr(i), cell));
    machine.loose.forEach((cell, addr) => this.ram.set(addr, cell));
  }

  base(addr) { return addr - (addr % this.lineBytes); }
  set(addr) { return (this.base(addr) / this.lineBytes) % this.sets; }
  // The places where the line of an address may be.
  places(addr) {
    const first = this.set(addr) * this.ways;
    return Array.from({ length: this.ways }, (_, i) => first + i);
  }
  // The place where the line is, or the one it takes: an empty one, or the one used longest ago.
  index(addr) {
    const places = this.places(addr);
    const base = this.base(addr);
    const here = places.find((i) => this.lines[i]?.base === base);
    if (here !== undefined) return here;
    return places.find((i) => this.lines[i] === null) ?? places.reduce((a, b) => (this.lines[b].used < this.lines[a].used ? b : a));
  }
  find(addr) {
    const line = this.lines[this.index(addr)];
    return line && line.base === this.base(addr) ? line : null;
  }
  ramLine(base) { return Array.from({ length: this.cells }, (_, i) => this.ram.get(base + 8 * i)); }
  // What the program sees at the address.
  peek(addr) {
    const line = this.find(addr);
    return line ? line.cells[(addr - line.base) / 8] : this.ram.get(addr);
  }

  // Counts an access and returns the work it needs first: nothing on a hit, or the miss and the lines that move.
  access(addr, write = false) {
    if (!isCached(addr)) return [];
    const line = this.find(addr);
    const other = this.peer?.find(addr);
    // A line has one writer: the other core loses its copy before the write.
    const drop = write && other ? [{ kind: 'invalidate', addr: this.base(addr) }] : [];
    if (line) {
      this.hits++;
      line.used = ++this.clock;
      return drop;
    }
    this.misses++;
    const old = this.lines[this.index(addr)];
    const move = (kind, base) => Array.from({ length: this.ramCycles }, (_, i) => ({ kind, addr: base, n: i + 1 }));
    return [{ kind: 'miss', addr }, ...(old && old.dirty ? move('back', old.base) : []),
      ...(other?.dirty ? move('snoop', this.base(addr)) : []), ...drop, ...move('fill', this.base(addr))];
  }
  // A line moves in the last of its cycles.
  move(ev) {
    if (ev.kind === 'invalidate') {
      const at = this.peer.find(ev.addr) ? this.peer.index(ev.addr) : -1;
      if (at >= 0) this.peer.lines[at] = null;
      return;
    }
    if (ev.n < this.ramCycles) return;
    if (ev.kind === 'snoop') {
      this.peer.writeBack(ev.addr);
      return;
    }
    if (ev.kind === 'fill') {
      this.lines[this.index(ev.addr)] = { base: ev.addr, dirty: false, cells: this.ramLine(ev.addr), used: ++this.clock };
      return;
    }
    this.writeBack(ev.addr);
  }
  writeBack(addr) {
    const line = this.find(addr);
    if (!line) return;
    line.cells.forEach((cell, i) => this.ram.set(line.base + 8 * i, cell));
    line.dirty = false;
  }
  write(addr, value) {
    const line = isCached(addr) ? this.find(addr) : null;
    if (!line) {
      this.ram.set(addr, value);
      return;
    }
    line.cells[(addr - line.base) / 8] = value;
    line.dirty = true;
  }
  // Changes a cell from outside the program, in the RAM and in the copy.
  poke(addr, value) {
    this.ram.set(addr, value);
    const line = this.find(addr);
    if (line) line.cells[(addr - line.base) / 8] = value;
  }
  // The garbage collector empties cells in the RAM and in the cache.
  sweep(machine) {
    const free = (addr) => machine.inHeap(addr) && machine.heap[machine.heapIndex(addr)] === undefined;
    for (const addr of this.ram.keys()) if (free(addr) && !machine.loose.has(addr)) this.ram.delete(addr);
    for (const line of this.lines) {
      if (line) line.cells.forEach((_, i) => { if (free(line.base + 8 * i) && !machine.loose.has(line.base + 8 * i)) line.cells[i] = undefined; });
    }
  }
}

// Hits, misses and cycles of a list of accesses { addr, write } in a cache of another shape.
export const simulate = (shape, accesses) => {
  const cache = new Cache(shape);
  let cycles = 0;
  for (const { addr, write } of accesses) {
    const work = cache.access(addr);
    for (const w of work) if (w.kind !== 'miss') cache.move(w);
    cycles += work.length + 1;
    if (write) cache.write(addr, 0);
  }
  return { hits: cache.hits, misses: cache.misses, cycles };
};
