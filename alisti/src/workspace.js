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
 * block rounded up to 8 bytes. A string array takes 4k bytes a string, k the longest one (at least 1), as
 * numpy.array(strings).tobytes() with dtype '<Uk': each string, then zeros up to k letters. The lengths stay with the
 * variable, so a string that ends in char(0) and <missing> (all zeros) come back as they were. A logical array takes
 * 1 byte a value, 0 or 1, as numpy.array(v, dtype=bool).tobytes(), in a block rounded up to 8 bytes. A complex value
 * takes 16 bytes, the real part then the imaginary part, as numpy.array(v, dtype='<c16').tobytes().
 * A new variable takes the lowest free block that fits (first fit). Freed blocks are zeroed and joined with free
 * neighbors. When nothing fits, the variable goes after the last address ever used, and the buffer doubles until it
 * fits. An empty matrix, such as [], takes no bytes and has no address (null). A function handle has no bytes either:
 * NumPy has no such value, so it stays beside the memory. */
(function (A) {
  'use strict';
  const BYTES = 8;
  // A letter of a char array: its UTF-16 code in 4 bytes, as NumPy keeps text (dtype '<U', UTF-32).
  const CHAR = 4;
  // A value of a logical array: 1 byte, as NumPy's bool.
  const BOOL = 1;
  // A complex value: two float64, as NumPy's complex128.
  const CPLX = 16;

  const create = () => {
    let buffer, view, top; // top: first address never used
    const slots = new Map(); // name -> { address, rows, cols, matrix }; rows×cols values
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
    const release = (at, bytes) => {
      new Uint8Array(buffer, at, bytes).fill(0);
      free.push([at, bytes]);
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
    const read = ({ address, rows, cols, matrix, char, logical, complex, k, lengths, fn }) => {
      if (fn) return fn;
      if (lengths) {
        return new A.matrix.Str(rows, cols, lengths.map((n, i) => {
          if (n === null) return null;
          let s = '';
          for (let j = 0; j < n; j++) s += String.fromCharCode(view.getUint32(address + (i * k + j) * CHAR, true));
          return s;
        }));
      }
      if (!matrix) return view.getFloat64(address, true);
      if (complex) {
        const n = rows * cols;
        const re = new Float64Array(n);
        const im = new Float64Array(n);
        for (let i = 0; i < n; i++) {
          re[i] = view.getFloat64(address + i * CPLX, true);
          im[i] = view.getFloat64(address + i * CPLX + BYTES, true);
        }
        return A.matrix.cplx(rows, cols, re, im);
      }
      const out = new A.matrix.Mat(rows, cols, undefined, char, logical);
      for (let i = 0; i < out.data.length; i++) {
        if (logical) out.data[i] = view.getUint8(address + i * BOOL);
        else out.data[i] = char ? view.getUint32(address + i * CHAR, true) : view.getFloat64(address + i * BYTES, true);
      }
      return out;
    };
    // The bytes of a block: its values, and for text the zeros up to a multiple of 8, so every number stays at an
    // address that is a multiple of 8, as NumPy aligns its arrays.
    const item = (slot) => (slot.fn ? 0 : slot.lengths ? slot.k * CHAR : slot.char ? CHAR : slot.logical ? BOOL : slot.complex ? CPLX : BYTES);
    const width = (slot) => Math.ceil((slot.rows * slot.cols * item(slot)) / BYTES) * BYTES;
    const get = (name) => read(slots.get(name));
    // Writes the value (a number, a matrix or a char array) and returns its address. Same number of bytes: in place.
    const set = (name, value) => {
      if (A.matrix.isFn(value)) {
        remove(name);
        slots.set(name, { address: null, rows: 1, cols: 1, matrix: false, fn: value });
        return null;
      }
      const strs = A.matrix.isStr(value) ? value.list : null;
      const matrix = A.matrix.isMat(value) || Boolean(strs);
      const char = A.matrix.isChar(value);
      const logical = A.matrix.isLogical(value);
      const complex = A.matrix.isComplex(value);
      const [rows, cols] = A.matrix.shape(value);
      const length = rows * cols;
      const lengths = strs && strs.map((s) => (s === null ? null : s.length));
      const k = strs ? lengths.reduce((most, n) => Math.max(most, n ?? 0), 1) : 0;
      const next = { rows, cols, matrix, char, logical, complex, k, lengths, fn: null };
      let slot = slots.get(name);
      if (slot && width(slot) !== width(next)) {
        if (slot.address !== null) release(slot.address, width(slot));
        slot = null;
      }
      if (!slot) {
        slot = { address: length ? alloc(width(next)) : null };
        slots.set(name, slot);
      }
      Object.assign(slot, next);
      const data = A.matrix.values(value);
      // In place, the padding of text must be zero again: 'a' may take the block of a number.
      if (length) new Uint8Array(buffer, slot.address, width(next)).fill(0);
      if (strs) {
        strs.forEach((s, i) => {
          for (let j = 0; s !== null && j < s.length; j++) view.setUint32(slot.address + (i * k + j) * CHAR, s.charCodeAt(j), true);
        });
        return slot.address;
      }
      for (let i = 0; i < length; i++) {
        if (complex) {
          view.setFloat64(slot.address + i * CPLX, data[i], true);
          view.setFloat64(slot.address + i * CPLX + BYTES, value.imag[i], true);
        } else if (logical) view.setUint8(slot.address + i * BOOL, data[i]);
        else if (char) view.setUint32(slot.address + i * CHAR, data[i], true);
        else view.setFloat64(slot.address + i * BYTES, data[i], true);
      }
      return slot.address;
    };
    // Deletes a variable and zeroes its bytes. False if there is no such variable.
    const remove = (name) => {
      const slot = slots.get(name);
      if (!slot) return false;
      slots.delete(name);
      if (slot.address !== null) release(slot.address, width(slot));
      return true;
    };
    const bytes = (at, n) => (at === null ? [] : Array.from(new Uint8Array(buffer, at, n)));
    // The variables by address, empty matrices last: [{ name, address, rows, cols, length, matrix, char, logical,
    // complex, string, value, bytes }]. bytes: the bytes of the first value, 8 for a number, 4 for a letter and for the
    // first letter of a string, 1 for a logical value, 16 for a complex one.
    const list = () => [...slots]
      .map(([name, s]) => {
        const length = s.rows * s.cols;
        const first = length ? (s.lengths ? CHAR : item(s)) : 0;
        return {
          name, address: s.address, rows: s.rows, cols: s.cols, length, matrix: s.matrix, char: s.char,
          logical: Boolean(s.logical), complex: Boolean(s.complex), string: Boolean(s.lengths), fn: Boolean(s.fn), value: read(s),
          bytes: bytes(s.address, first),
        };
      })
      .sort((a, b) => (a.address ?? Infinity) - (b.address ?? Infinity) || (a.name < b.name ? -1 : 1));
    // Bytes in use by variables, and bytes of the buffer.
    const used = () => [...slots.values()].reduce((sum, s) => sum + width(s), 0);
    const size = () => buffer.byteLength;
    // Every byte from address 0 to the last one ever used.
    const dump = () => Array.from(new Uint8Array(buffer, 0, top));

    return { has, get, set, remove, clear, list, used, size, dump };
  };

  // A row of whos for a variable of list(): its size, MATLAB's class, and its bytes as NumPy counts them
  // (numpy.array(v).nbytes), with no rounding up: 8 a number, 4 a letter, 4k a string (k the longest one, at least 1),
  // 1 a logical value, 16 a complex one, 0 for a handle. attr is MATLAB's Attributes column: complex, or empty.
  const whos = (v) => {
    const n = v.rows * v.cols;
    const k = v.string ? Math.max(1, ...v.value.list.map((s) => (s === null ? 0 : s.length))) : 1;
    const bytes = v.fn ? 0 : v.string ? CHAR * k * n : v.char ? CHAR * n : v.logical ? BOOL * n : v.complex ? CPLX * n : BYTES * n;
    const kind = v.fn ? 'function_handle' : v.string ? 'string' : v.char ? 'char' : v.logical ? 'logical' : 'double';
    return { name: v.name, size: `${v.rows}x${v.cols}`, bytes, kind, attr: v.complex ? 'complex' : '' };
  };

  A.workspace = { create, whos, BYTES, CHAR, BOOL, CPLX };
})(globalThis.Alisti = globalThis.Alisti || {});
