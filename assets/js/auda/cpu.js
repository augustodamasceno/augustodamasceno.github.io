/*
  Auda Cpu

  Copyright (c) 2026, Augusto Damasceno.
  All rights reserved.

  SPDX-License-Identifier: BSD-2-Clause
*/
/* Auda processor: a pipeline of three stages (fetch, decode, execute) in front of the machine.
   Every cache access and every ALU operation takes one cycle of the execute stage, and a line that comes from
   the RAM or goes back to it takes more. While an instruction uses the execute stage, the others wait.
   A jump the predictor did not expect throws away what was fetched after it.
   Simplified on purpose: every operation takes one cycle, and the work of the garbage collector counts as one. */
import { AudaError } from './compiler.js';
import { Cache, isCached } from './cache.js';
import { LAYOUT, PROGRAM_START } from './machine.js';
import { Mmu } from './mmu.js';
import { BRANCHES, Predictor } from './predictor.js';

const EVENT_LIMIT = 40;
const HISTORY = 60;             // instructions kept for the pipeline chart
const ACCESSES = 20000;         // memory accesses kept to compare caches
const TWO = [[0, 'B'], [1, 'A']];
const ONE = [[0, 'A']];
const BINARY = new Set(['ADD', 'SUB', 'MUL', 'POW', 'DIV', 'MOD', 'LT', 'LE', 'GT', 'GE', 'EQ', 'NE', 'INDEX']);
const UNARY = new Set(['NEG', 'NOT', 'BOOL', 'AND', 'OR', 'JUMPF']);

// What each instruction reads from the stack first: [distance from the top, register].
const operands = (ins) => {
  if (BINARY.has(ins.op)) return TWO;
  if (UNARY.has(ins.op)) return ONE;
  switch (ins.op) {
    case 'STORE': case 'SETLOCAL': case 'SHOW': case 'RET': return [[0, 'R']];
    case 'SETIDX': return [[1, 'B'], [2, 'A']];
    case 'CALL': return [[ins.arg, 'R']];
    case 'NATIVE': return [[], ONE, TWO, [[0, 'R'], [1, 'B'], [2, 'A']]][ins.n];
    default: return [];
  }
};

export const codeAddr = (code, ip) => (code.addr ?? PROGRAM_START) + 8 * ip;

export class Cpu {
  constructor(machine, cache = new Cache(), predictor = new Predictor(), mmu = new Mmu()) {
    this.machine = machine;
    this.predictor = predictor;
    this.mmu = mmu;
    this.history = [];       // { id, code, ip, ins, stages: Map(cycle -> letter) }
    this.accesses = [];      // { addr, write }
    this.nextId = 1;
    this.cache = cache;
    cache.seed(machine);
    this.pc = { code: machine.code, ip: machine.ip };
    this.fetch = null;       // stages: { code, ip, ins }
    this.decode = null;
    this.execute = null;
    this.cycles = 0;
    this.retired = 0;
    this.retiring = false;   // the instruction in execute ends in this cycle
    this.flushed = false;    // a jump throws away fetch and decode in this cycle
    this.fetching = false;   // an instruction was read in this cycle
    this.done = false;
    this.peer = null;        // the processor of the other core
    this.stalled = false;
    this.waits = 0;          // milliseconds the last instruction asked to wait
    this.event = null;       // what execute does in this cycle
    this.alu = null;         // the ALU operation of this cycle
    this.sum = null;         // the last addition or subtraction
    this.touched = new Set();
    this.moved = new Set();
    this.line = cache.base(machine.stackAddr(0));  // the last line of the RAM that moved
    this.regs = { PC: codeAddr(machine.code, machine.ip), IR: undefined, SP: 0, FP: 0, A: undefined, B: undefined, R: undefined, AR: undefined };
    this.pointers(machine.stack.length, machine.fp);
  }

  set(reg, value) {
    if (this.regs[reg] !== value) this.touched.add(reg);
    this.regs[reg] = value;
  }
  // SP is the address of the top of the stack. FP is 0 outside functions.
  pointers(cells, fp) {
    this.set('SP', this.machine.stackAddr(cells - 1));
    this.set('FP', fp ? this.machine.stackAddr(fp) : 0);
  }

  // One clock cycle. Throws the error of the program when its instruction ends.
  cycle() {
    if (this.done) return;
    this.cycles++;
    this.touched.clear();
    this.event = null;
    this.alu = null;
    if (this.retiring) {
      if (this.flushed) {
        this.fetch = null;
        this.decode = null;
        this.pc = { code: this.machine.code, ip: this.machine.ip };
      }
      this.execute = null;
    }
    this.retiring = false;
    this.flushed = false;
    this.moved = new Set();  // stages with a new instruction in this cycle

    // The instructions move one stage when there is room.
    if (!this.execute) {
      this.execute = this.decode;
      this.decode = null;
      if (this.execute) this.moved.add('execute');
    }
    if (!this.decode) {
      this.decode = this.fetch;
      this.fetch = null;
      if (this.decode) {
        this.set('IR', this.decode.ins);
        this.moved.add('decode');
      }
    }
    this.fetching = false;
    if (!this.fetch && this.pc.ip < this.pc.code.ins.length) {
      const { code, ip } = this.pc;
      const ins = code.ins[ip];
      this.fetch = { id: this.nextId++, code, ip, ins, next: this.predictor.next(ins, ip, codeAddr(code, ip)), stages: new Map() };
      this.pc.ip = this.fetch.next;
      this.fetching = true;
      this.moved.add('fetch');
      this.history.push(this.fetch);
      if (this.history.length > HISTORY) this.history.shift();
      this.set('PC', codeAddr(this.pc.code, this.pc.ip));
    }

    const slot = this.execute;
    // For the chart: a capital letter when the instruction arrives or works, a small one when it waits.
    this.fetch?.stages.set(this.cycles, this.moved.has('fetch') ? 'F' : 'f');
    this.decode?.stages.set(this.cycles, this.moved.has('decode') ? 'D' : 'd');
    slot?.stages.set(this.cycles, 'E');
    if (!slot) return;
    // The other core is in the middle of a shared access: one at a time.
    this.stalled = !slot.events && Boolean(this.peer?.holdsBus);
    if (this.stalled) {
      slot.stages.set(this.cycles, 'e');
      return;
    }
    if (!slot.events) this.begin(slot);
    const next = slot.events[slot.at];
    if ((next.kind === 'read' || next.kind === 'write') && next.hit === undefined) {
      const pages = this.mmu.access(next.addr);
      this.mmu.settle(next.addr);
      const work = this.cache.access(next.addr, next.kind === 'write');
      next.hit = !work.some((w) => w.kind === 'miss') && isCached(next.addr);
      this.remember(next);
      slot.events.splice(slot.at, 0, ...pages, ...work);
    }
    this.apply(slot.events[slot.at++]);
    if (slot.at < slot.events.length) return;
    this.retiring = true;
    this.retired++;
    this.pointers(this.machine.stack.length, this.machine.fp);
    if (slot.error) {
      this.done = true;
      throw slot.error;
    }
    if (slot.branch) this.predictor.learn(slot.ins, codeAddr(slot.code, slot.ip), slot.taken, !slot.jumps);
    this.flushed = slot.jumps;
    if (this.flushed) for (const lost of [this.fetch, this.decode]) lost?.stages.set(this.cycles + 1, 'x');
    this.done = !this.machine.running;
  }

  remember(ev) {
    if (isCached(ev.addr) && this.accesses.length < ACCESSES) this.accesses.push({ addr: ev.addr, write: ev.kind === 'write' });
  }

  get holdsBus() {
    const slot = this.execute;
    return Boolean(slot?.events) && slot.at < slot.events.length && slot.shared;
  }

  // Runs the instruction on the machine and turns what it did into one event per cycle.
  begin(slot) {
    const m = this.machine;
    // An interrupt takes the place of the instruction, which is fetched again later.
    slot.interrupt = m.due;
    const events = (slot.interrupt ? [] : operands(slot.ins)).map(([n, reg]) => ({
      kind: 'read', addr: m.stackAddr(m.stack.length - 1 - n), value: m.top(n), reg, sp: m.stack.length, fp: m.fp,
    }));
    const seen = new Set();
    m.trace = [];
    try {
      m.step();
    } catch (e) {
      if (!(e instanceof AudaError)) throw e;
      slot.error = e;
    }
    for (const ev of m.trace) {
      // A value that is already in a register is not read again.
      if (ev.kind === 'write') seen.delete(ev.addr);
      if (ev.kind === 'read') {
        if (seen.has(ev.addr)) continue;
        seen.add(ev.addr);
      }
      events.push(ev);
    }
    m.trace = null;
    // In the animation the clock already gives time.
    this.waits = m.pause;
    if (m.pause) m.steps = 0;
    m.pause = 0;
    if (events.length > EVENT_LIMIT) {
      const rest = events.splice(EVENT_LIMIT - 1);
      events.push({ kind: 'more', events: rest, n: rest.length });
    }
    const went = !slot.error && m.running;
    slot.taken = went && (m.code !== slot.code || m.ip !== slot.ip + 1);
    slot.jumps = went && (m.code !== slot.code || m.ip !== slot.next);
    slot.branch = went && !slot.interrupt && BRANCHES.has(slot.ins.op);
    if (slot.interrupt && went) events.unshift({ kind: 'interrupt', name: slot.interrupt });
    if (slot.jumps) events.push({ kind: 'jump', addr: codeAddr(m.code, m.ip), missed: slot.branch });
    else if (slot.taken) events.push({ kind: 'predicted', addr: codeAddr(m.code, m.ip) });
    if (slot.ins.op === 'END' && !slot.interrupt) events.push({ kind: 'end' });
    if (!events.length) events.push({ kind: 'control' });
    const outside = (e) => (e.kind === 'more' ? e.events.some(outside) : e.kind === 'gc' || ((e.kind === 'read' || e.kind === 'write') && e.addr < LAYOUT.stack.start));
    slot.shared = events.some(outside);
    slot.events = events;
    slot.at = 0;
  }

  apply(ev) {
    this.event = ev;
    if (ev.sp !== undefined) this.pointers(ev.sp, ev.fp);
    switch (ev.kind) {
      case 'read':
        this.set('AR', ev.addr);
        // PC and FP change when the instruction ends.
        if (ev.reg in this.regs && ev.reg !== 'PC' && ev.reg !== 'FP') this.set(ev.reg, ev.value);
        break;
      case 'write':
        this.set('AR', ev.addr);
        this.cache.write(ev.addr, ev.value);
        break;
      case 'miss':
        this.set('AR', ev.addr);
        break;
      case 'fill': case 'back': case 'snoop': case 'invalidate':
        this.line = ev.addr;
        this.cache.move(ev);
        break;
      case 'gc':
        this.cache.sweep(this.machine);
        this.cache.peer?.sweep(this.machine);
        break;
      case 'alu':
        this.alu = ev;
        if (ev.op === 'ADD' || ev.op === 'SUB') this.sum = ev;
        if (ev.op === 'ADDR') {
          this.set('A', ev.a);
          this.set('AR', ev.value);
        } else this.set(ev.reg, ev.value);
        break;
      case 'jump':
        this.set('PC', ev.addr);
        break;
      case 'more':
        this.cycles += ev.n - 1;
        for (const e of ev.events) {
          let work = [];
          if (e.kind === 'read' || e.kind === 'write') {
            work = [...this.mmu.access(e.addr), ...this.cache.access(e.addr, e.kind === 'write')];
            this.mmu.settle(e.addr);
            this.remember(e);
          }
          this.cycles += work.length;
          for (const w of work) this.apply(w);
          this.apply(e);
        }
        this.event = ev;
        break;
    }
  }
}
