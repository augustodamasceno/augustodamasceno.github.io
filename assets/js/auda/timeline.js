/*
  Auda Timeline

  Copyright (c) 2026, Augusto Damasceno.
  All rights reserved.

  SPDX-License-Identifier: BSD-2-Clause
*/
/* Auda timeline: goes back in the hardware simulation. It keeps copies of the world from time to time.
   To reach a cycle it starts from the copy before it and runs again, with the same keys. */
const COPIES = 24;
const LONGEST = 32768;         // ticks between copies, so going back is quick even in a very long run

// A copy of the machine, the processor and all they hold. The code tree never changes, so it is not copied.
export const clone = (value, seen = new Map()) => {
  if (typeof value !== 'object' || value === null) return value;
  if (seen.has(value)) return seen.get(value);
  let copy;
  if (value instanceof Uint8Array) {
    copy = value.slice();
    seen.set(value, copy);
    return copy;
  }
  if (Array.isArray(value)) {
    copy = new Array(value.length);
    seen.set(value, copy);
    for (let i = 0; i < value.length; i++) if (i in value) copy[i] = clone(value[i], seen);
    return copy;
  }
  if (value instanceof Map) {
    copy = new Map();
    seen.set(value, copy);
    for (const [k, v] of value) copy.set(clone(k, seen), clone(v, seen));
    return copy;
  }
  if (value instanceof Set) {
    copy = new Set();
    seen.set(value, copy);
    for (const v of value) copy.add(clone(v, seen));
    return copy;
  }
  copy = value instanceof Error ? value : Object.create(Object.getPrototypeOf(value));
  seen.set(value, copy);
  if (copy === value) return copy;
  for (const k of Object.keys(value)) copy[k] = k === 'node' || k === 'tree' ? value[k] : clone(value[k], seen);
  return copy;
};

// An instruction ended in the last tick.
const ended = ({ cpu, cpu2 }) => Boolean(cpu.retiring || cpu2?.retiring);

export class Timeline {
  constructor() { this.clear(); }
  clear() {
    this.copies = [];        // { tick, world }, with the keys of the tick already pressed
    this.keys = [];          // { tick, code }, pressed before the tick
    this.tick = 0;
    this.space = 16;
    this.next = 0;           // tick of the next copy
  }
  // Called before each tick. `world` is everything that changes.
  record(world) {
    // Only between two instructions, where the memory on the screen is the one of the machine.
    if (this.tick >= this.next && (this.tick === 0 || ended(world))) {
      this.copies.push({ tick: this.tick, world: clone(world) });
      // Twice the space between copies, so a long run keeps few of them.
      if (this.copies.length > COPIES) {
        if (this.space < LONGEST) {
          this.space *= 2;
          this.copies = this.copies.filter((_, i) => i % 2 === 0);
        } else {
          this.copies.shift();
          this.keys = this.keys.filter((k) => k.tick > this.copies[0].tick);
        }
      }
      this.next = this.tick + this.space;
    }
    this.tick++;
  }
  key(code) { if (this.copies.length) this.keys.push({ tick: this.tick, code }); }
  get canGoBack() { return this.copies.length > 0 && this.tick > this.copies[0].tick; }
  // Returns the world one tick before. `run` does one tick and `press` a key on a world.
  // `paint` gets the world where the last instruction ended, which is what the memory on the screen shows.
  back(run, press, paint = () => {}) {
    const to = this.tick - 1;
    while (this.copies.length > 1 && this.copies.at(-1).tick > to) this.copies.pop();
    const from = this.copies.at(-1);
    this.keys = this.keys.filter((k) => k.tick <= to);
    const keys = this.keys.filter((k) => k.tick > from.tick);
    const replay = (visit) => {
      const world = clone(from.world);
      visit(world, from.tick);
      for (let t = from.tick; t < to; t++) {
        run(world);
        for (const k of keys) if (k.tick === t + 1) press(world, k.code);
        visit(world, t + 1);
      }
      return world;
    };
    let last = from.tick;
    replay((world, t) => { if (ended(world)) last = t; });
    const world = replay((w, t) => { if (t === last) paint(w); });
    this.tick = to;
    this.next = Math.min(this.next, to + this.space);
    return world;
  }
}
