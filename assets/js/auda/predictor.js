/*
  Auda Predictor

  Copyright (c) 2026, Augusto Damasceno.
  All rights reserved.

  SPDX-License-Identifier: BSD-2-Clause
*/
/* Auda branch predictor. Each branch has a counter from 0 to 3: 0 and 1 bet that it does not jump, 2 and 3 that it does.
   Each result moves the counter by one, so one surprise does not change a strong bet. */
export const BRANCHES = new Set(['JUMPF', 'AND', 'OR']);

export class Predictor {
  constructor(mode = 'bits') {
    this.mode = mode;            // 'none': always the next instruction, 'bits': the counters
    this.clear();
  }
  clear() {
    this.counters = new Map();   // address -> { counter, right, wrong }
    this.right = 0;
    this.wrong = 0;
  }
  // The next instruction to fetch after the one at `ip`.
  next(ins, ip, addr) {
    if (this.mode === 'none') return ip + 1;
    if (ins.op === 'JUMP') return ins.arg;
    if (BRANCHES.has(ins.op) && (this.counters.get(addr)?.counter ?? 1) >= 2) return ins.arg;
    return ip + 1;
  }
  // What the branch really did.
  learn(ins, addr, taken, correct) {
    if (!BRANCHES.has(ins.op)) return;
    if (correct) this.right++; else this.wrong++;
    const entry = this.counters.get(addr) ?? { counter: 1, right: 0, wrong: 0 };
    entry.counter = Math.max(0, Math.min(3, entry.counter + (taken ? 1 : -1)));
    if (correct) entry.right++; else entry.wrong++;
    this.counters.set(addr, entry);
  }
}
