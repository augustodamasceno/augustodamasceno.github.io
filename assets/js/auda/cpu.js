/* Auda processor: a pipeline of three stages (fetch, decode, execute) in front of the machine. BSD-2-Clause.
   Every RAM access and every ALU operation takes one cycle of the execute stage. While an instruction uses
   the execute stage for more cycles, the others wait. A jump throws away what was fetched after it.
   Simplified on purpose: every operation takes one cycle, and the work of the garbage collector counts as one. */
import { AudaError } from './compiler.js';
import { LAYOUT, PROGRAM_START } from './machine.js';

const EVENT_LIMIT = 40;
const TWO = [[0, 'B'], [1, 'A']];
const ONE = [[0, 'A']];
const BINARY = new Set(['ADD', 'SUB', 'MUL', 'POW', 'DIV', 'MOD', 'LT', 'LE', 'GT', 'GE', 'EQ', 'NE', 'INDEX']);
const UNARY = new Set(['NEG', 'NOT', 'BOOL', 'AND', 'OR', 'JUMPF']);

// What each instruction reads from the stack first: [distance from the top, register].
const operands = (ins) => {
  if (BINARY.has(ins.op)) return TWO;
  if (UNARY.has(ins.op)) return ONE;
  switch (ins.op) {
    case 'STORE': case 'SHOW': case 'RET': return [[0, 'R']];
    case 'SETIDX': return [[1, 'B'], [2, 'A']];
    case 'CALL': return [[ins.arg, 'R']];
    case 'NATIVE': return [[], ONE, TWO][ins.n];
    default: return [];
  }
};

export const codeAddr = (code, ip) => (code.addr ?? PROGRAM_START) + 8 * ip;

export class Cpu {
  constructor(machine) {
    this.machine = machine;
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
    this.event = null;       // what execute does in this cycle
    this.alu = null;         // last ALU operation
    this.touched = new Set();
    this.line = machine.stackAddr(0);
    this.regs = { PC: codeAddr(machine.code, machine.ip), IR: undefined, SP: 0, FP: 0, A: undefined, B: undefined, R: undefined, AR: undefined };
    this.pointers(machine.stack.length, machine.fp);
    this.ram = new Map();
    machine.static.forEach((cell, i) => this.ram.set(machine.staticAddr(i), cell));
    machine.heap.forEach((cell, i) => { if (cell !== undefined) this.ram.set(machine.heapAddr(i), cell); });
    machine.stack.forEach((cell, i) => this.ram.set(machine.stackAddr(i), cell));
    machine.loose.forEach((cell, addr) => this.ram.set(addr, cell));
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

    // The instructions move one stage when there is room.
    if (!this.execute) {
      this.execute = this.decode;
      this.decode = null;
    }
    if (!this.decode) {
      this.decode = this.fetch;
      this.fetch = null;
      if (this.decode) this.set('IR', this.decode.ins);
    }
    this.fetching = false;
    if (!this.fetch && this.pc.ip < this.pc.code.ins.length) {
      this.fetch = { code: this.pc.code, ip: this.pc.ip, ins: this.pc.code.ins[this.pc.ip] };
      this.pc.ip++;
      this.fetching = true;
      this.set('PC', codeAddr(this.pc.code, this.pc.ip));
    }

    const slot = this.execute;
    if (!slot) return;
    if (!slot.events) this.begin(slot);
    this.apply(slot.events[slot.at++]);
    if (slot.at < slot.events.length) return;
    this.retiring = true;
    this.retired++;
    this.pointers(this.machine.stack.length, this.machine.fp);
    if (slot.error) {
      this.done = true;
      throw slot.error;
    }
    this.flushed = slot.jumps;
    this.done = !this.machine.running;
  }

  // Runs the instruction on the machine and turns what it did into one event per cycle.
  begin(slot) {
    const m = this.machine;
    const events = operands(slot.ins).map(([n, reg]) => ({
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
    if (events.length > EVENT_LIMIT) {
      const rest = events.splice(EVENT_LIMIT - 1);
      events.push({ kind: 'more', events: rest, n: rest.length });
    }
    slot.jumps = !slot.error && m.running && (m.code !== slot.code || m.ip !== slot.ip + 1);
    if (slot.jumps) events.push({ kind: 'jump', addr: codeAddr(m.code, m.ip) });
    if (slot.ins.op === 'END') events.push({ kind: 'end' });
    if (!events.length) events.push({ kind: 'control' });
    slot.events = events;
    slot.at = 0;
  }

  apply(ev) {
    this.event = ev;
    if (ev.sp !== undefined) this.pointers(ev.sp, ev.fp);
    switch (ev.kind) {
      case 'read':
        this.set('AR', ev.addr);
        this.line = ev.addr;
        this.ram.set(ev.addr, ev.value);
        // PC and FP change when the instruction ends.
        if (ev.reg in this.regs && ev.reg !== 'PC' && ev.reg !== 'FP') this.set(ev.reg, ev.value);
        break;
      case 'write':
        this.set('AR', ev.addr);
        this.line = ev.addr;
        this.ram.set(ev.addr, ev.value);
        break;
      case 'alu':
        this.alu = ev;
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
        for (const e of ev.events) this.apply(e);
        this.event = ev;
        break;
    }
  }

  // The cells around the last RAM access: { name, cells: [{ addr, value }] }, from the highest address.
  ramLine(size = 8) {
    const name = Object.keys(LAYOUT).find((k) => this.line >= LAYOUT[k].start && this.line < LAYOUT[k].start + LAYOUT[k].cells * 8);
    const from = this.line - (this.line % (size * 8));
    const cells = Array.from({ length: size }, (_, i) => ({ addr: from + 8 * i, value: this.ram.get(from + 8 * i) }));
    return { name, cells };
  }
}
