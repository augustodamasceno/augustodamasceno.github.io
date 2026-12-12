/*
  Auda Mmu

  Copyright (c) 2026, Augusto Damasceno.
  All rights reserved.

  SPDX-License-Identifier: BSD-2-Clause
*/
/* Auda virtual memory: pages of 1024 bytes, few frames of RAM and a table with the last translations (TLB).
   It counts the time and shows the path. The values stay where they are. */
import { PROGRAM_START } from './machine.js';

export const PAGE = 1024;
export const FRAMES = 6;
export const TLB = 4;
const WALK_CYCLES = 2;
const FAULT_CYCLES = 6;

export class Mmu {
  constructor(on = false) {
    this.on = on;
    this.clear();
  }
  clear() {
    this.frames = new Array(FRAMES).fill(null);   // { page, used }
    this.tlb = [];                                // pages, the last used first
    this.clock = 0;
    this.tlbHits = 0;
    this.tlbMisses = 0;
    this.faults = 0;
    this.last = null;                             // { addr, page, offset, frame }
  }
  // The counters of the next line. The pages stay.
  restart() {
    this.tlbHits = 0;
    this.tlbMisses = 0;
    this.faults = 0;
  }
  // The frame the next page takes: an empty one, or the one used longest ago.
  nextFrame() {
    const empty = this.frames.findIndex((f) => f === null);
    return empty >= 0 ? empty : this.frames.reduce((best, f, i) => (f.used < this.frames[best].used ? i : best), 0);
  }
  frameOf(page) { return this.frames.findIndex((f) => f?.page === page); }
  // Counts an access and returns the work it needs first.
  access(addr) {
    if (!this.on || addr >= PROGRAM_START) return [];
    const page = Math.floor(addr / PAGE);
    const work = [];
    if (this.tlb.includes(page)) this.tlbHits++;
    else {
      this.tlbMisses++;
      for (let n = 1; n <= WALK_CYCLES; n++) work.push({ kind: 'walk', page, n, total: WALK_CYCLES });
      if (this.frameOf(page) < 0) {
        this.faults++;
        const frame = this.nextFrame();
        for (let n = 1; n <= FAULT_CYCLES; n++) work.push({ kind: 'fault', page, frame, old: this.frames[frame]?.page ?? null, n, total: FAULT_CYCLES });
      }
    }
    return work;
  }
  // The end of the work of an access: the page is in a frame and in the TLB.
  settle(addr) {
    if (!this.on || addr >= PROGRAM_START) return;
    const page = Math.floor(addr / PAGE);
    let frame = this.frameOf(page);
    if (frame < 0) {
      frame = this.nextFrame();
      const old = this.frames[frame];
      if (old) this.tlb = this.tlb.filter((p) => p !== old.page);
      this.frames[frame] = { page, used: 0 };
    }
    this.frames[frame].used = ++this.clock;
    this.tlb = [page, ...this.tlb.filter((p) => p !== page)].slice(0, TLB);
    this.last = { addr, page, offset: addr % PAGE, frame };
  }
}
