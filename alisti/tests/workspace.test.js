/*
  Alisti Workspace Battery

  Copyright (c) 2026, Augusto Damasceno.
  All rights reserved.

  SPDX-License-Identifier: BSD-2-Clause
*/
/* Battery for alisti/src/workspace.js. Output: workspace.json. Checked by test_workspace.py. */
const { create, BYTES } = Alisti.workspace;
record('BYTES', null, BYTES);

// Each case: a list of steps, the state after each step, and every byte of memory at the end.
const state = (ws) => ({
  list: ws.list().map((v) => ({ name: v.name, address: v.address, value: enc(v.value), bytes: v.bytes })),
  used: ws.used(),
  size: ws.size(),
});
const steps = (list) => {
  const ws = create();
  const out = list.map(([op, name, x]) => {
    const result = op === 'set' ? ws.set(name, x) : op === 'remove' ? ws.remove(name) : op === 'get' ? enc(ws.get(name))
      : op === 'clear' ? (ws.clear(), null) : ws.has(name);
    return { result: typeof result === 'number' && op !== 'set' ? enc(result) : result, state: state(ws) };
  });
  record('steps', list.map(([op, name, x]) => (x === undefined ? [op, name ?? null] : [op, name, enc(x)])), { steps: out, dump: ws.dump() });
};

steps([['set', 'a', 1], ['set', 'b', 2], ['get', 'a'], ['has', 'c'], ['remove', 'a'], ['remove', 'a'], ['set', 'c', 3], ['get', 'c']]);
steps(SPECIAL.map((x, i) => ['set', `v${i}`, x]));
steps([['set', 'a', -0], ['set', 'a', NaN], ['set', 'a', Infinity], ['get', 'a'], ['remove', 'a'], ['has', 'a']]);
// clear deletes everything and starts again at address 0 with 64 bytes, after the buffer grew.
steps([...'abcdefghij'.split('').map((v, i) => ['set', v, i]), ['remove', 'c'], ['clear'], ['has', 'a'], ['set', 'z', 7], ['get', 'z']]);

const NAMES = ['a', 'b', 'c', 'x', 'y', 'z', 'ans', 'v1', 'v2', 'long_name_1'];
for (let n = 0; n < 80; n++) {
  const list = Array.from({ length: int(1, 20) }, () => {
    const r = random();
    if (r < 0.6) return ['set', pick(NAMES), pick([anyDouble(), Number(decimal()), pick(SPECIAL)])];
    if (r < 0.8) return ['remove', pick(NAMES)];
    if (r < 0.83) return ['clear'];
    return ['has', pick(NAMES)];
  });
  steps(list);
}
