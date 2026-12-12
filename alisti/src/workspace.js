/*
  Alisti Workspace

  Copyright (c) 2026, Augusto Damasceno.
  All rights reserved.

  SPDX-License-Identifier: BSD-2-Clause
*/
/* The workspace: named variables in memory.
 * Tests: alisti/tests/workspace.test.js and test_workspace.py.
 * Each variable is a float64 of 8 bytes in one ArrayBuffer, little-endian as on x86 and ARM, the same bytes as
 * numpy.float64(x).tobytes(). A new variable takes the lowest free address. The buffer doubles when it is full. */
(function (A) {
  'use strict';
  const BYTES = 8;

  const create = () => {
    let buffer, view, top; // top: first address never used
    const slots = new Map(); // name -> address
    const free = []; // addresses of deleted variables, lowest first
    // Deletes every variable: memory goes back to 8 empty slots, as when it was made. MATLAB's clear.
    const clear = () => {
      buffer = new ArrayBuffer(8 * BYTES);
      view = new DataView(buffer);
      slots.clear();
      free.length = 0;
      top = 0;
    };
    clear();

    const grow = () => {
      const next = new ArrayBuffer(buffer.byteLength * 2);
      new Uint8Array(next).set(new Uint8Array(buffer));
      buffer = next;
      view = new DataView(buffer);
    };
    const has = (name) => slots.has(name);
    const get = (name) => view.getFloat64(slots.get(name), true);
    // Writes the value and returns its address.
    const set = (name, value) => {
      let at = slots.get(name);
      if (at === undefined) {
        if (free.length) at = free.shift();
        else {
          if (top + BYTES > buffer.byteLength) grow();
          at = top;
          top += BYTES;
        }
        slots.set(name, at);
      }
      view.setFloat64(at, value, true);
      return at;
    };
    // Deletes a variable and zeroes its bytes. False if there is no such variable.
    const remove = (name) => {
      if (!slots.has(name)) return false;
      const at = slots.get(name);
      slots.delete(name);
      view.setFloat64(at, 0, true);
      free.push(at);
      free.sort((a, b) => a - b);
      return true;
    };
    const bytes = (at) => Array.from(new Uint8Array(buffer, at, BYTES));
    // The variables by address: [{ name, address, value, bytes }].
    const list = () => [...slots]
      .map(([name, address]) => ({ name, address, value: view.getFloat64(address, true), bytes: bytes(address) }))
      .sort((a, b) => a.address - b.address);
    // Bytes in use by variables, and bytes of the buffer.
    const used = () => slots.size * BYTES;
    const size = () => buffer.byteLength;
    // Every byte from address 0 to the last one ever used.
    const dump = () => Array.from(new Uint8Array(buffer, 0, top));

    return { has, get, set, remove, clear, list, used, size, dump };
  };

  A.workspace = { create, BYTES };
})(globalThis.Alisti = globalThis.Alisti || {});
