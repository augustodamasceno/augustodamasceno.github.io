/*
  Alisti Workspace

  Copyright (c) 2026, Augusto Damasceno.
  All rights reserved.

  SPDX-License-Identifier: BSD-2-Clause
*/
/* The workspace: named variables in memory.
 * Tests: alisti/tests/workspace.test.js and test_workspace.py.
 * A number takes 8 bytes and a vector of n values takes 8n bytes in a row, in one ArrayBuffer. Each value is a
 * float64, little-endian as on x86 and ARM: the same bytes as numpy.array(v, dtype='<f8').tobytes().
 * A new variable takes the lowest free block that fits (first fit). Freed blocks are zeroed and joined with free
 * neighbors. When nothing fits, the variable goes after the last address ever used, and the buffer doubles until it
 * fits. The empty vector [] takes no bytes and has no address (null). */
(function (A) {
  'use strict';
  const BYTES = 8;

  const create = () => {
    let buffer, view, top; // top: first address never used
    const slots = new Map(); // name -> { address, length, vector }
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
    const read = ({ address, length, vector }) => {
      if (!vector) return view.getFloat64(address, true);
      const out = new Float64Array(length);
      for (let i = 0; i < length; i++) out[i] = view.getFloat64(address + i * BYTES, true);
      return out;
    };
    const get = (name) => read(slots.get(name));
    // Writes the value (a number or a Float64Array) and returns its address. Same length: in place.
    const set = (name, value) => {
      const vector = value instanceof Float64Array;
      const length = vector ? value.length : 1;
      let slot = slots.get(name);
      if (slot && slot.length !== length) {
        if (slot.address !== null) release(slot.address, slot.length * BYTES);
        slot = null;
      }
      if (!slot) {
        slot = { address: length ? alloc(length * BYTES) : null, length, vector };
        slots.set(name, slot);
      }
      slot.vector = vector;
      for (let i = 0; i < length; i++) view.setFloat64(slot.address + i * BYTES, vector ? value[i] : value, true);
      return slot.address;
    };
    // Deletes a variable and zeroes its bytes. False if there is no such variable.
    const remove = (name) => {
      const slot = slots.get(name);
      if (!slot) return false;
      slots.delete(name);
      if (slot.address !== null) release(slot.address, slot.length * BYTES);
      return true;
    };
    const bytes = (at, n) => (at === null ? [] : Array.from(new Uint8Array(buffer, at, n)));
    // The variables by address, empty vectors last: [{ name, address, length, vector, value, bytes }].
    // bytes: the 8 bytes of the first value.
    const list = () => [...slots]
      .map(([name, s]) => ({ name, address: s.address, length: s.length, vector: s.vector, value: read(s), bytes: bytes(s.address, s.length ? BYTES : 0) }))
      .sort((a, b) => (a.address ?? Infinity) - (b.address ?? Infinity) || (a.name < b.name ? -1 : 1));
    // Bytes in use by variables, and bytes of the buffer.
    const used = () => [...slots.values()].reduce((sum, s) => sum + s.length * BYTES, 0);
    const size = () => buffer.byteLength;
    // Every byte from address 0 to the last one ever used.
    const dump = () => Array.from(new Uint8Array(buffer, 0, top));

    return { has, get, set, remove, clear, list, used, size, dump };
  };

  A.workspace = { create, BYTES };
})(globalThis.Alisti = globalThis.Alisti || {});
