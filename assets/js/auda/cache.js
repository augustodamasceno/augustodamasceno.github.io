/* Copyright (c) 2026 Augusto Damasceno
   SPDX-License-Identifier: BSD-2-Clause */
/* Auda cache: 8 lines of 8 cells (64 bytes) between the processor and the RAM.
   Each line of the RAM has only one place in the cache. A changed line goes back to the RAM when it leaves. */
import { LAYOUT, PROGRAM_START } from './machine.js';

export const LINES = 8;
export const CELLS = 8;
export const RAM_CYCLES = 4;    // cycles to move a line between the cache and the RAM
const LINE_BYTES = CELLS * 8;

// The memory area of an address: static, stack or heap.
export const areaOf = (addr) => Object.keys(LAYOUT).find((k) => addr >= LAYOUT[k].start && addr < LAYOUT[k].start + LAYOUT[k].cells * 8);

export class Cache {
  constructor() { this.clear(); }

  clear() {
    this.lines = new Array(LINES).fill(null);   // { base, dirty, cells }
    this.ram = new Map();
    this.hits = 0;
    this.misses = 0;
    this.seeded = false;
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

  base(addr) { return addr - (addr % LINE_BYTES); }
  index(addr) { return (this.base(addr) / LINE_BYTES) % LINES; }
  find(addr) {
    const line = this.lines[this.index(addr)];
    return line && line.base === this.base(addr) ? line : null;
  }
  ramLine(base) { return Array.from({ length: CELLS }, (_, i) => this.ram.get(base + 8 * i)); }
  // What the program sees at the address.
  peek(addr) {
    const line = this.find(addr);
    return line ? line.cells[(addr - line.base) / 8] : this.ram.get(addr);
  }

  // Counts an access and returns the work it needs first: nothing on a hit, or the miss and the lines that move.
  access(addr) {
    if (addr >= PROGRAM_START) return [];   // the program memory has its own path
    if (this.find(addr)) {
      this.hits++;
      return [];
    }
    this.misses++;
    const old = this.lines[this.index(addr)];
    const move = (kind, base) => Array.from({ length: RAM_CYCLES }, (_, i) => ({ kind, addr: base, n: i + 1 }));
    return [{ kind: 'miss', addr }, ...(old && old.dirty ? move('back', old.base) : []), ...move('fill', this.base(addr))];
  }
  // A line moves in the last of its cycles.
  move(ev) {
    if (ev.n < RAM_CYCLES) return;
    if (ev.kind === 'fill') {
      this.lines[this.index(ev.addr)] = { base: ev.addr, dirty: false, cells: this.ramLine(ev.addr) };
      return;
    }
    const line = this.find(ev.addr);
    line.cells.forEach((cell, i) => this.ram.set(line.base + 8 * i, cell));
    line.dirty = false;
  }
  write(addr, value) {
    const line = this.find(addr);
    if (!line) {
      this.ram.set(addr, value);
      return;
    }
    line.cells[(addr - line.base) / 8] = value;
    line.dirty = true;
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
