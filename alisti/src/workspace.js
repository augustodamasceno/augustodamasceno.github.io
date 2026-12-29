/*
  Alisti Workspace

  Copyright (c) 2026, Augusto Damasceno.
  All rights reserved.

  SPDX-License-Identifier: BSD-2-Clause
*/
/* The workspace: named variables in memory.
 * Tests: alisti/tests/workspace.test.js and test_workspace.py.
 * A number takes 8 bytes and a matrix of n values takes 8n bytes in a row, in one ArrayBuffer, row by row as NumPy
 * keeps it (C order). Each value is a float64, little-endian as on x86 and ARM: the same bytes as
 * numpy.array(v, dtype='<f8').tobytes(). A char array takes 4 bytes a letter, as numpy.array(text).tobytes(), in a
 * block rounded up to 8 bytes. That holds for letters up to U+FFFF: one past it is two letters, as MATLAB counts it,
 * so it takes 8 bytes, where NumPy keeps one code in 4. A string array takes 4k bytes a string, k the longest one (at least 1), as
 * numpy.array(strings).tobytes() with dtype '<Uk': each string, then zeros up to k letters. The lengths stay with the
 * variable, so a string that ends in char(0) and <missing> (all zeros) come back as they were. A logical array takes
 * 1 byte a value, 0 or 1, as numpy.array(v, dtype=bool).tobytes(), in a block rounded up to 8 bytes. A complex value
 * takes 16 bytes, the real part then the imaginary part, as numpy.array(v, dtype='<c16').tobytes().
 * A new variable takes the lowest free block that fits (first fit). Freed blocks are zeroed and joined with free
 * neighbors. When nothing fits, the variable goes after the last address ever used, and the buffer doubles until it
 * fits. An empty matrix, such as [], takes no bytes and has no address (null). A function handle has no bytes either:
 * NumPy has no such value, so it stays beside the memory.
 * A cell array takes 8 bytes a place, as a NumPy object array: each is the address of its value, a whole number of 64
 * bits, and each value sits in a block of its own. A struct array takes 8 bytes for each field of each struct, struct by
 * struct, as a NumPy structured array whose fields are objects. A value with no bytes, [] or a handle, has the address
 * 2^64 - 1 there (all ones), which no block has. The table takes its block first, then the values in order, each with
 * those inside it. A variable that is or was one of these is freed whole and written again. */
(function (A) {
  'use strict';
  const BYTES = 8;
  // A letter of a char array: its UTF-16 code in 4 bytes, as NumPy keeps text (dtype '<U', UTF-32) up to U+FFFF.
  const CHAR = 4;
  // A value of a logical array: 1 byte, as NumPy's bool.
  const BOOL = 1;
  // A complex value: two float64, as NumPy's complex128.
  const CPLX = 16;
  // A single or integer value: 1, 2, 4 or 8 bytes, as NumPy's float32 and int8 to uint64.
  const wide = (kind) => A.matrix.LISTS[kind].BYTES_PER_ELEMENT;
  // Most values inside a cell or a struct that list() tells one by one.
  const PARTS = 40;

  const create = () => {
    let buffer, view, top; // top: first address never used
    const slots = new Map(); // name -> { address, rows, cols, matrix }; rows×cols values
    let fresh = new Set(); // the names set since the last call of touched
    let free = []; // free blocks below top, [address, bytes], by address, never touching each other
    // Deletes every variable: memory goes back to 8 empty slots, as when it was made. MATLAB's clear.
    const clear = () => {
      buffer = new ArrayBuffer(8 * BYTES);
      view = new DataView(buffer);
      slots.clear();
      free = [];
      top = 0;
    };
    clear();

    const alloc = (bytes) => {
      const i = free.findIndex(([, size]) => size >= bytes);
      if (i >= 0) {
        const [at, size] = free[i];
        if (size === bytes) free.splice(i, 1);
        else free[i] = [at + bytes, size - bytes];
        return at;
      }
      let size = buffer.byteLength;
      while (top + bytes > size) size *= 2;
      if (size > buffer.byteLength) {
        const next = new ArrayBuffer(size);
        new Uint8Array(next).set(new Uint8Array(buffer));
        buffer = next;
        view = new DataView(buffer);
      }
      const at = top;
      top += bytes;
      return at;
    };
    // Frees blocks, [address, bytes] each.
    const release = (blocks) => {
      for (const [at, bytes] of blocks) {
        new Uint8Array(buffer, at, bytes).fill(0);
        free.push([at, bytes]);
      }
      free.sort((a, b) => a[0] - b[0]);
      const joined = [];
      for (const block of free) {
        const last = joined[joined.length - 1];
        if (last && last[0] + last[1] === block[0]) last[1] += block[1];
        else joined.push([...block]);
      }
      free = joined;
    };

    const has = (name) => slots.has(name);
    const read = ({ address, rows, cols, matrix, char, logical, complex, k, lengths, absent, fn, fields, kids, kind, onoff }) => {
      if (fn) return fn;
      if (onoff) return A.matrix.onOff(view.getUint8(address));
      if (kind) {
        const n = rows * cols;
        const List = A.matrix.LISTS[kind];
        return new A.matrix.Typed(rows, cols, kind, n ? new List(buffer.slice(address, address + n * wide(kind))) : new List(0));
      }
      if (kids && !fields) return new A.matrix.Cell(rows, cols, kids.map(read));
      if (kids) {
        const n = fields.length;
        return new A.matrix.Struct(rows, cols, fields, Array.from({ length: rows * cols }, (_, i) => kids.slice(i * n, (i + 1) * n).map(read)));
      }
      if (lengths) {
        const strs = new A.matrix.Str(rows, cols, lengths.map((n, i) => {
          if (n === null) return null;
          let s = '';
          for (let j = 0; j < n; j++) s += String.fromCharCode(view.getUint32(address + (i * k + j) * CHAR, true));
          return s;
        }));
        return absent ? A.matrix.absent(strs) : strs;
      }
      if (!matrix) return view.getFloat64(address, true);
      if (complex) {
        const n = rows * cols;
        const re = new Float64Array(n);
        const im = new Float64Array(n);
        const both = n ? new Float64Array(buffer, address, 2 * n) : re;
        for (let i = 0; i < n; i++) {
          re[i] = both[2 * i];
          im[i] = both[2 * i + 1];
        }
        return A.matrix.cplx(rows, cols, re, im);
      }
      // Numbers are copied as a block, byte by byte: their address is a multiple of 8, so the block is read in place.
      if (!char && !logical && address !== null) return new A.matrix.Mat(rows, cols, new Float64Array(buffer, address, rows * cols).slice());
      const out = new A.matrix.Mat(rows, cols, undefined, char, logical);
      for (let i = 0; i < out.data.length; i++) {
        if (logical) out.data[i] = view.getUint8(address + i * BOOL);
        else out.data[i] = char ? view.getUint32(address + i * CHAR, true) : view.getFloat64(address + i * BYTES, true);
      }
      return out;
    };
    // The bytes of a block: its values, and for text the zeros up to a multiple of 8, so every number stays at an
    // address that is a multiple of 8, as NumPy aligns its arrays.
    const item = (slot) => (slot.fn ? 0 : slot.kind ? wide(slot.kind) : slot.fields ? BYTES * slot.fields.length : slot.kids ? BYTES : slot.lengths ? slot.k * CHAR : slot.char ? CHAR : slot.logical ? BOOL : slot.complex ? CPLX : BYTES);
    const width = (slot) => Math.ceil((slot.rows * slot.cols * item(slot)) / BYTES) * BYTES;
    const get = (name) => read(slots.get(name));
    // The slot of a value and of every value inside it, the outer one first.
    const inside = (slot) => [slot, ...(slot.kids || []).flatMap(inside)];
    // Puts a value in a new block, and for a cell or a struct the values inside it in theirs. Returns its slot.
    const store = (value) => {
      const mm = A.matrix;
      if (!mm.isCell(value) && (!mm.isStruct(value) || mm.isGraphics(value))) return fill({ ...form(value), address: null }, value);
      const fields = mm.isStruct(value) ? value.fields : null;
      const slot = { address: null, rows: value.rows, cols: value.cols, matrix: true, fn: null, fields, kids: [] };
      const bytes = width(slot);
      if (bytes) slot.address = alloc(bytes);
      slot.kids = (fields ? value.list.flat() : value.list).map(store);
      slot.kids.forEach((kid, i) => {
        view.setUint32(slot.address + i * BYTES, kid.address === null ? 0xffffffff : kid.address, true);
        view.setUint32(slot.address + i * BYTES + 4, kid.address === null ? 0xffffffff : 0, true);
      });
      return slot;
    };
    // Writes the value (a number, a matrix or a char array) and returns its address. Same number of bytes: in place.
    const set = (name, value) => {
      const old = slots.get(name);
      fresh.add(name);
      if (A.matrix.isFn(value) || A.matrix.isCell(value) || A.matrix.isStruct(value) || (old && old.kids)) {
        remove(name);
        const slot = store(value);
        slots.set(name, slot);
        return slot.address;
      }
      const next = form(value);
      let slot = old;
      if (slot && width(slot) !== width(next)) {
        remove(name);
        slot = null;
      }
      slot = fill({ ...next, address: slot ? slot.address : null }, value);
      slots.set(name, slot);
      return slot.address;
    };
    // What a slot says of a number, a matrix, text, strings or a handle, with no address yet.
    const form = (value) => {
      if (A.matrix.isFn(value)) return { rows: 1, cols: 1, matrix: false, fn: value };
      // Objects of plots stay beside the memory too: the figures hold them.
      if (A.matrix.isGraphics(value)) return { rows: value.rows, cols: value.cols, matrix: value.list.length !== 1, fn: value };
      const strs = A.matrix.isStr(value) ? value.list : null;
      const kind = A.matrix.isTyped(value) ? value.kind : null;
      const matrix = A.matrix.isMat(value) || Boolean(strs) || Boolean(kind);
      const char = A.matrix.isChar(value);
      const logical = A.matrix.isLogical(value);
      const complex = A.matrix.isComplex(value);
      const [rows, cols] = A.matrix.shape(value);
      const lengths = strs && strs.map((s) => (s === null ? null : s.length));
      const k = strs ? lengths.reduce((most, n) => Math.max(most, n ?? 0), 1) : 0;
      return { rows, cols, matrix, char, logical, complex, k, lengths, absent: A.matrix.isAbsent(value), fn: null, kind, onoff: A.matrix.isOnOff(value) };
    };
    // Writes the bytes of value at the address of its slot, in a new block when it has none yet. Returns the slot.
    const fill = (slot, value) => {
      if (slot.fn) return slot;
      const { char, logical, complex, k } = slot;
      const length = slot.rows * slot.cols;
      if (length && slot.address === null) slot.address = alloc(width(slot));
      const data = slot.lengths || slot.kind ? null : A.matrix.values(value);
      // In place, the padding of text must be zero again: 'a' may take the block of a number.
      if (length) new Uint8Array(buffer, slot.address, width(slot)).fill(0);
      if (slot.kind) {
        if (length) new A.matrix.LISTS[slot.kind](buffer, slot.address, length).set(value.list);
        return slot;
      }
      if (slot.lengths) {
        value.list.forEach((s, i) => {
          for (let j = 0; s !== null && j < s.length; j++) view.setUint32(slot.address + (i * k + j) * CHAR, s.charCodeAt(j), true);
        });
        return slot;
      }
      // Numbers go as a block, with the bits they have.
      if (length && !complex && !logical && !char) {
        new Float64Array(buffer, slot.address, length).set(data);
        return slot;
      }
      for (let i = 0; i < length; i++) {
        if (complex) {
          view.setFloat64(slot.address + i * CPLX, data[i], true);
          view.setFloat64(slot.address + i * CPLX + BYTES, value.imag[i], true);
        } else if (logical) view.setUint8(slot.address + i * BOOL, data[i]);
        else if (char) view.setUint32(slot.address + i * CHAR, data[i], true);
        else view.setFloat64(slot.address + i * BYTES, data[i], true);
      }
      return slot;
    };
    // Deletes a variable and zeroes its bytes. False if there is no such variable.
    const remove = (name) => {
      const slot = slots.get(name);
      if (!slot) return false;
      slots.delete(name);
      release(inside(slot).filter((s) => s.address !== null).map((s) => [s.address, width(s)]));
      return true;
    };
    const bytes = (at, n) => (at === null ? [] : Array.from(new Uint8Array(buffer, at, n)));
    // The variables by address, empty matrices last: [{ name, address, rows, cols, length, matrix, char, logical,
    // complex, string, fn, kind, cell, struct, graphics, value, bytes }]. kind: the class of a single or integer value, or null. graphics: objects of a plot, which take no bytes here, as a handle.
    // bytes: the bytes of the first value, 8 for a number, 4 for a letter and for the first letter of a string, 1 for a logical value, 16 for a complex one, 8 for a cell or a struct. A cell or a struct
    // also has parts: the first PARTS values inside it, each as a variable is here, named c{2} or s.a. more is how many
    // values are left out.
    const row = (name, s) => {
      const length = s.rows * s.cols;
      const first = length ? (s.lengths ? CHAR : s.fields ? Math.min(BYTES, item(s)) : item(s)) : 0;
      return {
        name, address: s.address, rows: s.rows, cols: s.cols, length, matrix: s.matrix, char: Boolean(s.char),
        logical: Boolean(s.logical), complex: Boolean(s.complex), string: Boolean(s.lengths), fn: A.matrix.isFn(s.fn), graphics: A.matrix.isGraphics(s.fn),
        kind: s.kind || null, cell: Boolean(s.kids && !s.fields), struct: Boolean(s.fields), value: read(s), bytes: bytes(s.address, first),
      };
    };
    const parts = (name, s, out = []) => {
      const wide = s.fields ? s.fields.length : 1;
      for (let i = 0; i < (s.kids || []).length && out.length < PARTS; i++) {
        const at = Math.floor(i / wide);
        const place = s.rows === 1 || s.cols === 1 ? `${at + 1}` : `${Math.floor(at / s.cols) + 1}, ${(at % s.cols) + 1}`;
        const label = !s.fields ? `${name}{${place}}` : `${name}${s.rows * s.cols === 1 ? '' : `(${place})`}.${s.fields[i % wide]}`;
        out.push(row(label, s.kids[i]));
        parts(label, s.kids[i], out);
      }
      return out;
    };
    // list(names) reads the values of those names alone: the others come as { name, address, same: true }. A page that
    // keeps the last list has their rows already, and a large matrix that did not change is not read again.
    const list = (names) => [...slots]
      .map(([name, s]) => {
        if (names && !names.has(name)) return { name, address: s.address, same: true };
        if (!s.kids) return row(name, s);
        const some = parts(name, s);
        return { ...row(name, s), parts: some, more: inside(s).length - 1 - some.length };
      })
      .sort((a, b) => (a.address ?? Infinity) - (b.address ?? Infinity) || (a.name < b.name ? -1 : 1));
    // Bytes in use by variables, and bytes of the buffer.
    const used = () => [...slots.values()].flatMap(inside).reduce((sum, s) => sum + width(s), 0);
    const size = () => buffer.byteLength;
    // Every byte from address 0 to the last one ever used.
    const dump = () => Array.from(new Uint8Array(buffer, 0, top));

    // [rows, cols] of a variable that is a matrix of plain numbers (double, real, not text, not logical) with at least
    // one value, and null for any other. one and put read and write one number of such a matrix where it is in memory,
    // at place p counted along the rows from 0, so a loop over x(k) does not copy x at each step.
    const plain = (name) => {
      const s = slots.get(name);
      const numbers = s && s.matrix && s.address !== null && !s.fn && !s.kind && !s.kids && !s.lengths && !s.char && !s.logical && !s.complex;
      return numbers ? [s.rows, s.cols] : null;
    };
    const one = (name, p) => view.getFloat64(slots.get(name).address + p * BYTES, true);
    const put = (name, p, x) => {
      fresh.add(name);
      view.setFloat64(slots.get(name).address + p * BYTES, x, true);
    };
    // The names set since the last call, as a Set. It starts again empty.
    const touched = () => {
      const names = fresh;
      fresh = new Set();
      return names;
    };

    return { has, get, set, remove, clear, list, touched, plain, one, put, used, size, dump };
  };

  // A row of whos for a variable of list(): its size, MATLAB's class, and its bytes as NumPy counts them
  // (numpy.array(v).nbytes), with no rounding up: 8 a number, 4 a letter, 4k a string (k the longest one, at least 1),
  // 1 a logical value, 16 a complex one, 0 for a handle. A cell takes 8 a place and a struct 8 a field, plus the bytes of
  // every value inside. attr is MATLAB's Attributes column: complex, or empty.
  const sizeOf = (x) => {
    const mm = A.matrix;
    const n = mm.numel(x);
    if (mm.isFn(x) || mm.isGraphics(x)) return 0;
    if (mm.isCell(x)) return x.list.reduce((sum, y) => sum + sizeOf(y), BYTES * n);
    if (mm.isStruct(x)) return x.list.flat().reduce((sum, y) => sum + sizeOf(y), BYTES * n * x.fields.length);
    if (mm.isTyped(x)) return n * wide(x.kind);
    if (mm.isStr(x)) return CHAR * n * x.list.reduce((most, s) => Math.max(most, s === null ? 0 : s.length), 1);
    return n * (mm.isChar(x) ? CHAR : mm.isLogical(x) ? BOOL : mm.isComplex(x) ? CPLX : BYTES);
  };
  const whos = (v) => {
    const bytes = sizeOf(v.value);
    const kind = v.graphics || A.matrix.isOnOff(v.value) ? A.handles.classOf(v.value) : v.fn ? 'function_handle' : v.kind ? v.kind : v.cell ? 'cell' : v.struct ? (A.matrix.objectOf(v.value) || 'struct') : v.string ? 'string' : v.char ? 'char' : v.logical ? 'logical' : 'double';
    return { name: v.name, size: `${v.rows}x${v.cols}`, bytes, kind, attr: v.complex ? 'complex' : '' };
  };

  A.workspace = { create, whos, BYTES, CHAR, BOOL, CPLX };
})(globalThis.Alisti = globalThis.Alisti || {});
