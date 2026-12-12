/*
  Auda Assembler

  Copyright (c) 2026, Augusto Damasceno.
  All rights reserved.

  SPDX-License-Identifier: BSD-2-Clause
*/
/* Auda assembler: turns the instructions of a line into bytes. Each instruction has 8 bytes.
   Byte 0 is the operation and byte 1 is a small number, like how many arguments there are. Bytes 4 to 7 are the operand,
   with the most significant byte first. What does not fit stays in a table, and the operand is its place there.
   The machine runs the same instructions without turning them into bytes first. */
import { BUILTINS } from './compiler.js';

const OPERATIONS = [
  'PUSH', 'TEXT', 'POP', 'DUP', 'LOAD', 'STORE', 'LOCAL', 'SETLOCAL', 'ENTER',
  'ADD', 'SUB', 'MUL', 'DIV', 'MOD', 'POW', 'EQ', 'NE', 'LT', 'LE', 'GT', 'GE', 'NEG', 'NOT', 'BOOL',
  'JUMP', 'JUMPF', 'AND', 'OR', 'LIST', 'INDEX', 'SETIDX', 'DEF', 'CALL', 'RET', 'NATIVE', 'SHOW', 'END',
];
export const OPCODES = new Map(OPERATIONS.map((op, i) => [op, i + 1]));
export const JUMPS = new Set(['JUMP', 'JUMPF', 'AND', 'OR']);
const NATIVES = [...BUILTINS.keys()];
// Byte 1 of PUSH.
export const PUSHED = { nil: 0, false: 1, true: 2, integer: 3, number: 4 };
const isInteger = (n) => Number.isInteger(n) && Math.abs(n) < 2 ** 31 && !Object.is(n, -0);

export const doubleBytes = (n) => {
  const bytes = new Uint8Array(8);
  new DataView(bytes.buffer).setFloat64(0, n);
  return bytes;
};

// The codes of a line -> { tables, codes }. In each code, `labels` has the name of each place a jump goes to,
// and each row is { ins, bytes, label, target }.
export const assemble = (unit) => {
  const tables = { numbers: [], texts: [], names: [] };
  const place = (table, value) => {
    const at = tables[table].indexOf(value);
    return at < 0 ? tables[table].push(value) - 1 : at;
  };
  const operand = (ins) => {
    switch (ins.op) {
      case 'PUSH':
        if (ins.arg === null) return [PUSHED.nil, 0];
        if (typeof ins.arg === 'boolean') return [PUSHED[ins.arg], 0];
        if (isInteger(ins.arg)) return [PUSHED.integer, ins.arg];
        // Number.indexOf would take -0 for 0.
        return [PUSHED.number, Object.is(ins.arg, -0) ? tables.numbers.push(-0) - 1 : place('numbers', ins.arg)];
      case 'TEXT': return [0, place('texts', ins.arg)];
      case 'LOAD': case 'STORE': return [0, place('names', ins.arg)];
      case 'LOCAL': case 'SETLOCAL': return [0, ins.n];
      case 'DEF': return [0, unit.indexOf(ins.arg)];
      case 'NATIVE': return [ins.n, NATIVES.indexOf(ins.arg)];
      // A jump counts from the start of its code, so the code works at any address.
      case 'JUMP': case 'JUMPF': case 'AND': case 'OR': return [0, 8 * ins.arg];
      default: return [0, ins.arg ?? 0];
    }
  };
  const encode = (ins) => {
    const bytes = new Uint8Array(8);
    // A cell memset changed is not an instruction any more.
    if (!OPCODES.has(ins.op)) return typeof ins.arg === 'number' ? doubleBytes(ins.arg) : bytes;
    const [small, large] = operand(ins);
    bytes[0] = OPCODES.get(ins.op);
    bytes[1] = small;
    new DataView(bytes.buffer).setInt32(4, large);
    return bytes;
  };
  const codes = unit.map((code) => {
    // First pass: where the labels are. Second pass: the bytes.
    const targets = [...new Set(code.ins.filter((i) => JUMPS.has(i.op)).map((i) => i.arg))].sort((a, b) => a - b);
    const labels = new Map(targets.map((ip, i) => [ip, `L${i + 1}`]));
    const rows = code.ins.map((ins, ip) => ({ ins, bytes: encode(ins), label: labels.get(ip), target: JUMPS.has(ins.op) ? ins.arg : null }));
    return { code, labels, rows };
  });
  return { tables, codes };
};
