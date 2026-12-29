/*
  Alisti Calculator Tests

  Copyright (c) 2026, Augusto Damasceno.
  All rights reserved.

  SPDX-License-Identifier: BSD-2-Clause
*/
/* Battery for alisti/src/calculator.js. Output: calculator.json. Checked by test_calculator.py.
   session: a list of keys, and the state after each one, { stack, entry, last, angle, shown, error }. A key is a name of
   calculator.js KEYS, or { put: a number } for a number that RCL brings, a complex one as a list of two. */
const C = Alisti.calculator;
const mm = Alisti.matrix;
const complexOf = ([re, im]) => mm.cplx(1, 1, Float64Array.of(re), Float64Array.of(im));
const valueOf = (v) => (Array.isArray(v) ? complexOf(v) : v);
const told = (v) => (Array.isArray(v) ? v.map(enc) : enc(v));
const errorOf = (e) => (e ? { ...e, ...(e.engine && { engine: { error: e.engine.code, pos: e.engine.pos, text: e.engine.text } }) } : null);
const look = ({ stack, entry, last, angle, shown }) => ({ stack: stack.map(enc), entry, last: last === null ? null : enc(last), angle, shown });

const session = (keys) => record('session', keys.map((k) => (typeof k === 'string' ? k : { put: told(k.put) })), () => {
  let state = C.start();
  return keys.map((k) => {
    const before = JSON.stringify(look(state));
    const r = typeof k === 'string' ? C.press(state, k) : C.put(state, valueOf(k.put));
    // A key gives a new state and leaves the one before as it was.
    const kept = JSON.stringify(look(state)) === before;
    state = r.state;
    return { ...look(state), error: errorOf(r.error), ...(!kept && { changed: true }) };
  });
});
// The keys of a number written as text: 1.5e-3 is 1 dot 5 eex neg 3, and -2 is 2 neg.
const keysOf = (text) => {
  const minus = text.startsWith('-');
  const [front, power] = text.replace('-', () => (minus ? '' : '-')).split('e');
  const keys = [...front].map((c) => (c === '.' ? 'dot' : c));
  if (minus) keys.push('neg');
  if (power === undefined) return keys;
  return [...keys, 'eex', ...(power.startsWith('-') ? ['neg'] : []), ...power.replace(/^[+-]/, '')];
};
const line = (text) => text.split(' ').flatMap((w) => (C.KEYS.includes(w) && !/^\d$/.test(w) ? [w] : keysOf(w)));

// ----- by hand -----
for (const text of ['3 enter 4 add', '3 enter 4 add 2 mul', '2 enter 3 enter 4 mul add', '10 enter 4 sub', '1 enter 3 div', '2 enter 10 pow', '2 sqrt', '-2 sqrt', '27 enter 3 root', '-8 enter 3 root',
  '-8 enter 2 root', '5 fact', '2.5 fact', '-1 fact', '170 fact', '171 fact', '5 enter 2 ncr', '5 enter 2 npr', '2 enter 5 ncr', '52 enter 5 ncr', '30 sin', 'angle 30 sin', 'angle 180 sin', 'angle 90 cos', 'angle 90 tan',
  'angle 0.5 asin', 'angle 0.5 acos', 'angle 1 atan', 'angle 1 enter 1 atan2', 'angle 2 asin', '2 asin', '0 ln', '-1 ln', '0 inv', '-0 inv', '0 enter 0 div', '200 enter 10 percent', '200 enter 10 percent add',
  '7 enter 3 mod', '-7 enter 3 mod', '7 enter 0 mod', '12 enter 18 gcd', '1.5 enter 3 gcd', '3 enter 4 hypot', '2.5 round', '-2.5 round', '-2.5 floor', 'pi', 'e', 'i', 'i i mul', 'i sq', 'pi sin', 'angle pi sin',
  'pi 2 div sin', '1 enter 2 enter 3 down', '1 enter 2 enter 3 down down down', '1 enter 2 enter 3 up', '1 enter 2 swap', '1 swap', 'add', '1 add', 'last', '3 enter 4 add last', '3 enter 4 add last mul', '3 enter 4 add undo',
  '3 enter 4 add undo undo', '3 enter 4 add undo redo', '3 enter 4 add undo 5 redo', '3 enter 4 undo undo undo undo redo redo redo', '12 back', '12 back back', '12 back back back', '3 enter back', '-1 back back',
  '1e5 back back back', '1e-5 back back back', '1.5e-3', '1.5e-3 neg', '1.5e-3 neg enter neg', 'eex 3', 'dot 5', 'dot dot 5', '1.5 dot 5', '1e5 dot 5', '1e5 eex 3', '0 0 0 5', '0 neg 5', '5 neg neg', '1e enter', '1e400', '1e-400',
  '1e400 neg enter sqrt', '1 enter enter enter enter add add add', 'drop', '1 enter 2 drop', '1 2 3 clear', 'clear', '1 enter 2 enter 3 clear undo', '3 neg enter 2 pow', '-8 enter 1 3 div pow', '0.1 enter 0.2 add', '0.1 enter 0.2 add shown',
  '0.1 enter 0.2 add shown shown', '1 enter 3 div shown', 'angle angle 1 sin', '1 sinh', '1 asinh', '0.5 acosh', '1 atanh', '2 atanh', '1 tanh', '3 gamma', '0 gamma', '-1 gamma', '8 log2', '10 alog2', '1000 log', '3 alog', '1 exp', '-5 abs'])
  session(line(text));
session([]);
// Letters of a number: the most it takes. The stack: the most it holds.
session(Array.from({ length: 40 }, (_, i) => String(i % 10)));
session([...'123', 'dot', ...Array.from({ length: 28 }, () => '7'), 'eex', '5', 'neg', 'neg', 'neg', 'enter']);
session([...Array.from({ length: 101 }, () => ['1', 'enter']).flat(), '2', 'pi', 'enter', 'i', { put: 5 }, 'add', '7', 'enter', '8', 'last', 'drop', 'last']);
// Undo goes back 100 steps.
session([...Array.from({ length: 105 }, () => 'pi').flatMap((k, i) => (i % 2 ? ['drop'] : [k])), ...Array.from({ length: 105 }, () => 'undo'), ...Array.from({ length: 105 }, () => 'redo')]);

// ----- every operation, with numbers of every kind -----
const EDGES = [0, -0, 1, -1, 2, -2, 0.5, -0.5, 3, 10, 1 / 3, 1e-300, -1e300, 5e-324, 1.7976931348623157e308, NaN, Infinity, -Infinity, Math.PI, 45, 60, 90, 180, 270, -30, 360, 1e16, 2 ** 53, [0, 1], [1, -1], [-2, 0.5], [3, 0]];
const OPS = C.KEYS.filter((k) => !/^\d$/.test(k) && !['dot', 'eex', 'back', 'enter', 'drop', 'clear', 'swap', 'down', 'up', 'last', 'undo', 'redo', 'angle', 'shown'].includes(k));
for (const op of OPS) {
  for (const angle of [false, true]) {
    for (const x of EDGES) session([...(angle ? ['angle'] : []), { put: pick(EDGES) }, { put: x }, op]);
    for (let k = 0; k < 12; k++) {
      const some = () => pick([() => int(-20, 200), () => int(-4000, 4000) / 16, () => (random() - 0.5) * 20, () => 10 ** (random() * 40 - 20), anyDouble, () => [int(-9, 9), int(-9, 9) / 4]])();
      session([...(angle ? ['angle'] : []), { put: some() }, { put: some() }, op, 'last', 'undo']);
    }
  }
}

// ----- any keys -----
const DIGITS = [...'0123456789'];
const HANDS = ['dot', 'eex', 'neg', 'back', 'enter', 'enter', 'enter', 'drop', 'swap', 'down', 'up', 'last', 'undo', 'undo', 'redo', 'redo', 'angle', 'shown', 'clear'];
const EASY = ['add', 'sub', 'mul', 'div', 'sqrt', 'sq', 'inv', 'neg', 'pi', 'sin', 'cos', 'ln', 'abs', 'round', 'percent'];
for (let k = 0; k < 500; k++) {
  session(Array.from({ length: int(5, 45) }, () => {
    const p = random();
    if (p < 0.45) return pick(DIGITS);
    if (p < 0.72) return pick(HANDS);
    if (p < 0.9) return pick(EASY);
    if (p < 0.97) return pick(OPS);
    return { put: pick(EDGES) };
  }));
}

// ----- numbers as text -----
for (const v of [...EDGES, 0.1 + 0.2, 999999999999.5, 9999999999995, 123456789012345, 1e21, 1e20, 1e-7, 1e-6, 999.9999999999, 999999.9999999, 1000, 1e5, 0.001, 0.00012345678901234, 2.5e-9, ...Array.from({ length: 1500 }, () => pick([anyDouble, () => 10 ** (random() * 30 - 15), () => int(-1e9, 1e9) / 1000, () => (int(0, 1e12) + 0.5) * 10 ** int(-3, 3)])())])
  for (const shown of ['std', 'eng', 'all']) record('text', [told(v), shown], () => C.text(valueOf(v), shown));

// ----- what the browser keeps -----
const anyState = () => ({ ...C.start(), stack: Array.from({ length: int(0, 6) }, () => valueOf(pick([() => pick(EDGES), anyDouble])())), entry: pick(['', '', '1', '-2.', '0.5e', '1e-', '-1.5e-3', '7'.repeat(32)]), last: pick([null, 1, -0, NaN, complexOf([1, -2])]), angle: pick(['rad', 'deg']), shown: pick(['std', 'eng', 'all']) });
for (let k = 0; k < 300; k++) {
  const s = anyState();
  record('trip', look(s), () => { const back = C.open(JSON.parse(JSON.stringify(C.keep(s)))); return { ...look(back), steps: back.past.length + back.next.length }; });
}
const GOOD = () => ({ stack: ['1', '-0', 'nan', ['0.5', '-inf']], entry: '1.5e-', last: '2', angle: 'deg', shown: 'eng' });
const BAD = [null, undefined, 0, 'x', '', '1e', '--1', '0x10', ' 1', '1 ', 'NaN', 'Infinity', 'constructor', [], ['1'], ['1', '2', '3'], ['1', 'x'], {}, true, 1.5, '1e400', '1e+3', '1e3', '.5', '5.', '-', 'e5', '1.2.3', '<b>', '9'.repeat(34), '9'.repeat(35)];
for (const data of [null, undefined, 1, 'x', [], {}, true, GOOD(), { stack: Array(100).fill('1'), entry: '5' }, { stack: Array(101).fill('1') }, { stack: {} }]) record('open', JSON.stringify(data) ?? null, () => look(C.open(data)));
for (const v of BAD) {
  for (const part of ['stack', 'entry', 'last', 'angle', 'shown']) record('open', JSON.stringify({ ...GOOD(), [part]: v }), () => look(C.open(JSON.parse(JSON.stringify({ ...GOOD(), [part]: v })))));
  record('open', JSON.stringify({ ...GOOD(), stack: ['1', v] }), () => look(C.open(JSON.parse(JSON.stringify({ ...GOOD(), stack: ['1', v] })))));
}

// ----- the variables that RCL takes -----
for (const source of ['5', '-0', 'NaN', 'true', 'int8(7)', 'uint64(18446744073709551615)', 'single(0.1)', '2 + 3i', 'complex(2, 0)', "'a'", '"a"', "'ab'", '[1 2]', '[]', '{1}', '@sin', "struct('a', 1)"]) {
  record('number', source, () => {
    const ws = Alisti.workspace.create();
    Alisti.engine.evaluate(`v = ${source}`, ws);
    const v = C.number(ws.get('v'));
    return v === null ? null : enc(v);
  });
}
record('keys', null, () => C.KEYS);
record('start', null, () => look(C.start()));
