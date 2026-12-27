/*
  Alisti Session Tests

  Copyright (c) 2026, Augusto Damasceno.
  All rights reserved.

  SPDX-License-Identifier: BSD-2-Clause
*/
/* Battery for alisti/src/session.js. Output: session.json. Checked by test_session.py against session_ref.py.
   A value goes in and out as its description, which JSON keeps: { n: the 16 hex digits of a number }, { s: text },
   { b: true or false }, { z: 0 } for null, { u: 0 } for undefined, { a: [values] }, { o: [[key, value], ...] } and
   { t: kind, h: [hex digits of each number] } for an array of numbers of one type. Every NaN is 7ff8000000000000.
   Data that JSON keeps goes in and out as its text. */
const SN = Alisti.session;
const KINDS = { f64: Float64Array, f32: Float32Array, i8: Int8Array, u8: Uint8Array, i16: Int16Array, u16: Uint16Array, i32: Int32Array, u32: Uint32Array };
const two = new DataView(new ArrayBuffer(8));
const toHex = (x) => {
  if (Number.isNaN(x)) return '7ff8000000000000';
  two.setFloat64(0, x);
  return two.getBigUint64(0).toString(16).padStart(16, '0');
};
const fromHex = (h) => {
  two.setBigUint64(0, BigInt('0x' + h));
  return two.getFloat64(0);
};
const build = (d) => {
  if ('n' in d) return fromHex(d.n);
  if ('s' in d) return d.s;
  if ('b' in d) return d.b;
  if ('z' in d) return null;
  if ('u' in d) return undefined;
  if ('a' in d) return d.a.map(build);
  if ('t' in d) return KINDS[d.t].from(d.h.map(fromHex));
  return Object.fromEntries(d.o.map(([k, v]) => [k, build(v)]));
};
const describe = (v) => {
  if (v === undefined) return { u: 0 };
  if (v === null) return { z: 0 };
  if (typeof v === 'number') return { n: toHex(v) };
  if (typeof v === 'string') return { s: v };
  if (typeof v === 'boolean') return { b: v };
  if (Array.isArray(v)) return { a: v.map(describe) };
  if (ArrayBuffer.isView(v)) return { t: Object.keys(KINDS).find((k) => v instanceof KINDS[k]), h: Array.from(v, toHex) };
  return { o: Object.keys(v).map((k) => [k, describe(v[k])]) };
};

const NUMBERS = [0, -0, 1, -1, 0.1, -2.5, 1 / 3, NaN, Infinity, -Infinity, 5e-324, 1.7976931348623157e308, 2 ** 53, -(2 ** 53) - 2, 1e21, 1e-7, 123456789];
const TEXTS = ['', 'plot', 'var(--chart-1)', '#b069ff', 'rgb(1,2,3)', 'a/b; c', 'x "q" <b>', 'url(http://x)', 'NaN', '$', 'é ü 日本', 'line\nbreak', '--', 'none'];
const KEYS = ['x', 'y', 'series', 'title', 'legend', 'color', 'spec', 'kind', 'name', 'limits', 'a b', 'ünï', '0', 'v'];
const anyNumber = () => (int(0, 2) ? pick(NUMBERS) : anyDouble());
const range = { i8: [-128, 127], u8: [0, 255], i16: [-32768, 32767], u16: [0, 65535], i32: [-2147483648, 2147483647], u32: [0, 4294967295] };
const anyArray = () => {
  const kind = pick(Object.keys(KINDS));
  const one = () => (kind === 'f64' ? anyNumber() : kind === 'f32' ? Math.fround(pick([anyNumber(), int(-9, 9) / 8])) : int(0, 3) ? int(...range[kind]) : pick(range[kind]));
  return KINDS[kind].from({ length: pick([0, 1, 2, 3, 8, 40]) }, one);
};
const anyValue = (depth) => {
  const k = int(0, depth > 0 ? 11 : 7);
  if (k <= 2) return anyNumber();
  if (k === 3) return pick(TEXTS);
  if (k === 4) return pick([true, false, null, undefined]);
  if (k <= 7) return anyArray();
  if (k <= 9) return Array.from({ length: int(0, 4) }, () => anyValue(depth - 1));
  const out = {};
  for (let i = int(0, 4); i > 0; i--) out[pick(KEYS)] = anyValue(depth - 1);
  return out;
};

// encode: what a value becomes. trip: the value that comes back through JSON text, which must be the one that went.
for (const v of [...NUMBERS, ...TEXTS, true, false, null, undefined, [], {}, [undefined, null], { a: undefined }, new Float64Array(0), new Float64Array([NaN, -0, Infinity, -Infinity, 0.1]),
  new Float32Array([0.1, -0, NaN, 3.4028234663852886e38]), new Uint8Array([0, 255]), new Int32Array([-2147483648, 2147483647]), [[1, 2], [3, [4, [5]]]], { series: [{ x: new Float64Array([1, 2]), name: 'a' }] }]) {
  const d = describe(v);
  record('encode', d, JSON.stringify(SN.encode(build(d))));
  record('trip', d, describe(SN.decode(JSON.parse(JSON.stringify(SN.encode(build(d)))))));
}
for (let k = 0; k < 500; k++) {
  const d = describe(anyValue(int(0, 4)));
  record('encode', d, JSON.stringify(SN.encode(build(d))));
  record('trip', d, describe(SN.decode(JSON.parse(JSON.stringify(SN.encode(build(d)))))));
}
// Values with no JSON form: encode throws a TypeError, and writes nothing.
const thrown = (f) => {
  try { f(); return 'nothing'; } catch (e) { return e instanceof TypeError ? 'TypeError' : String(e); }
};
const proto = JSON.parse('{"__proto__": 1}');
const NO_FORM = [['function', () => 1], ['Map', new Map()], ['Set', new Set()], ['Date', new Date(0)], ['BigInt', 1n], ['symbol', Symbol('s')], ['RegExp', /x/], ['BigInt64Array', new BigInt64Array(1)],
  ['DataView', new DataView(new ArrayBuffer(8))], ['key $', { $: 1 }], ['key $x', { a: { $x: 1 } }], ['key __proto__', proto], ['key constructor', [{ constructor: 1 }]], ['key prototype', { prototype: 1 }],
  ['class', new (class Point {})()], ['inside', { a: [1, { b: () => 1 }] }]];
for (const [name, v] of NO_FORM) record('throws', name, thrown(() => SN.encode(v)));
// decode of data that encode does not write.
for (const text of ['{"$":"f64"}', '{"$":"f64","v":1}', '{"$":"other"}', '{"$":7}', '{"$":"toString","v":[]}', '[{"$":"hasOwnProperty","v":[1]}]']) record('throws', 'decode ' + text, thrown(() => SN.decode(JSON.parse(text))));
// decode leaves out the keys that would reach the prototype of an object.
record('trip', { o: [['a', { n: toHex(1) }]] }, describe(SN.decode(JSON.parse('{"a": 1, "__proto__": {"x": 1}, "constructor": 2, "prototype": 3}'))));

// safe: whether a text is a word of a plot.
const WORDS = [...TEXTS, 'var(--color-text)', 'VAR(--x)', 'rgba(1, 2, 3, .5)', 'hsl(10 20% 30%)', 'color-mix(in srgb, #fff 35%, #000)', 'url(x)', 'URL(x)', 'image-set(x)', 'element(#a)', 'attr(x)', 'calc(1+1)', '(', 'x(',
  ' (', 'var (--x)', 'var(--x) url(y)', 'rgb(1,2,3) rgb(4,5,6)', 'a;b', 'a/b', 'a\\b', "a'b", 'a"b', 'a{b}', 'a@b', 'a!b', 'a&b', 'a\tb', 'a\nb', 'aé', '<', '>', '^', '=', '|', '-.', ':', '+', '*', '%', '#', '8 4 2 4',
  'x'.repeat(200), 'x'.repeat(201), 'northeast', 'semilogx', 'bold', '0.5', '-var(--x)', 'my-var(--x)', 'var-(x)', '_(x)', '1rgb(1)'];
for (const w of WORDS) record('safe', { s: w }, SN.safe(w));
for (const w of [7, null, undefined, true, ['a'], { a: 1 }]) record('safe', describe(w), SN.safe(w));
for (let k = 0; k < 300; k++) {
  const w = Array.from({ length: int(0, 12) }, () => pick(['a', 'Z', '0', '_', ' ', '#', '(', ')', ',', '.', '%', ':', '+', '*', '^', '<', '>', '=', '|', '-', 'var(', 'rgb(', 'url(', 'color-mix(', ';', '/', '\\', '"', "'"])).join('');
  record('safe', { s: w }, SN.safe(w));
}

// sound: whether data is what encode writes. Data from encode, as it is or with one part changed.
const BAD_PARTS = ['a;b', 'url(x)', { $: 'other' }, { $: 'f64' }, { $: 'f64', v: [1, 'x'] }, { $: 'f64', v: [1, true] }, { $: 'f64', v: 1 }, { $: 'f64', v: [], w: 1 }, { $: 'NaN', v: 1 }, { $: 7 }, { $: 'undefined', a: 1 }, { $x: 1 },
  JSON.parse('{"__proto__": 1}'), { constructor: 1 }, { prototype: [] }, { ['k'.repeat(61)]: 1 }, { ['k'.repeat(60)]: 1 }, { $: 'f64', v: ['NaN', 'Inf', '-Inf', '-0', 1.5] }, { $: 'u8', v: [-1, 300, 1.5] }, 'ok', 'x'.repeat(10001),
  { $: ['NaN'] }, { $: 'toString', v: [] }];
const places = (j, path, out) => {
  out.push(path);
  if (Array.isArray(j)) j.forEach((x, i) => places(x, [...path, i], out));
  else if (j && typeof j === 'object' && !('$' in j)) for (const k of Object.keys(j)) places(j[k], [...path, k], out);
  return out;
};
const putAt = (j, path, value) => {
  if (!path.length) return value;
  const copy = Array.isArray(j) ? [...j] : { ...j };
  copy[path[0]] = putAt(j[path[0]], path.slice(1), value);
  return copy;
};
const nest = (depth, text) => (depth ? (int(0, 1) ? [nest(depth - 1, text)] : { [text ? 'title' : 'x']: nest(depth - 1, text) }) : 'a;b');
for (const text of [false, true]) for (const depth of [0, 1, 15, 16, 17, 18]) {
  const j = nest(depth, text);
  record('sound', { j: JSON.stringify(j), text: false, nodes: 1000 }, SN.sound(j, false, 0, { left: 1000 }));
}
for (let k = 0; k < 600; k++) {
  let j = SN.encode(anyValue(int(1, 4)));
  if (int(0, 2)) {
    const all = places(j, [], []);
    j = putAt(j, pick(all), pick(BAD_PARTS));
  }
  const text = !int(0, 3);
  const nodes = int(0, 5) ? 100000 : int(0, 30);
  record('sound', { j: JSON.stringify(j), text, nodes }, SN.sound(JSON.parse(JSON.stringify(j)), text, 0, { left: nodes }));
}

// check: a session as the page writes it, as it is or with parts changed, and data that is no session.
const anyAxes = () => ({
  series: Array.from({ length: int(0, 3) }, () => ({ x: new Float64Array([1, NaN, 3]), y: [1, 2, -0], kind: pick(['plot', 'bar', 'surf']), k: int(-1, 8), color: pick(['var(--chart-1)', '#ff8800', 'rgb(1,2,3)']),
    spec: { line: pick(['-', '--', ':', '-.', 'none']), marker: pick(['o', '+', '*', '.', 'x', '^', '<', '>', 'none']), color: pick([undefined, 'r', '#00ff00']) }, name: pick(TEXTS), width: pick([undefined, 2]) })),
  logx: false, title: pick(TEXTS), xlabel: pick(TEXTS), legend: pick([undefined, false, [pick(TEXTS), pick(TEXTS)]]), grid: 'default', limits: pick([{}, { x: [0, 1], y: [-Infinity, Infinity] }]),
  texts: [{ x: 1, y: 2, label: pick(TEXTS) }], view: pick([null, [37.5, 30]]), names: pick([{}, { x: [pick(TEXTS), 'b'] }]), titleStyle: pick([undefined, { size: 14, weight: 'bold', color: '#fd94ee' }]),
});
const anyPlot = (n) => {
  const rows = int(1, 3);
  const cols = int(1, 3);
  const at = [...new Set(Array.from({ length: int(0, rows * cols) }, () => int(1, rows * cols)))];
  return { n, rows, cols, place: int(1, rows * cols), chart: !int(0, 4), sgtitle: pick(TEXTS), sgtitleStyle: SN.encode(pick([undefined, { size: 16 }])), cmap: SN.encode(pick([null, ['rgb(0,0,0)', 'rgb(255,255,255)']])),
    map: SN.encode(pick([null, [[0, 0, 0], [1, 1, 1]]])), axes: at.map((p) => [p, SN.encode(anyAxes())]) };
};
const anySession = () => {
  const out = { app: 'alisti-session', v: 1, saved: pick(['2026-12-25T17:00:00.000Z', '2026-12-25', '', 7]) };
  if (int(0, 3)) out.layout = pick([{ v: 2, tree: { tabs: ['cmd'], on: 'cmd' }, hidden: [] }, { anything: [1, 'a;b'] }, [], 'x', null]);
  if (int(0, 3)) out.memory = pick(['', 'a = 1;\n', 'b = [1 2; 3 4];\ns = "x; y";\n']);
  if (int(0, 3)) out.files = { active: pick([0, 0, 1, 5, -1, 0.5, '0']), list: Array.from({ length: int(1, 3) }, (_, i) => ({ name: pick(['script.alt', 'a b.alt', 'é.alt', 'x'.repeat(100)]), text: pick(['', 'x = 1\n', '% a\n\tb']), extra: i })) };
  if (int(0, 3)) {
    const ns = [...new Set(Array.from({ length: int(0, 4) }, () => int(1, 12)))];
    out.plots = { current: pick([null, ns[0] ?? 1, 99, 1.5, 'x']), hold: pick([true, false, 1, null]), list: ns.map(anyPlot) };
  }
  return out;
};
// What the variables of a session may be: statements name = value, and nothing else.
const MEMORIES = ['save x\n', 'x = 1;\nsave data x\n', 'while true, end\n', "fprintf('hello\\n')\n", 'x = 1, y = 2\n', 'x(2) = 1;\n', '[a, b] = size(1);\n', 'x = 1 +\n', 'clear\n', 'x\n', 'function f()\nend\n',
  'a = 1; if a, b = 2; end\n', 'plot(1)\n', 'x = plot(1);\n', 'a = feval(@(a) (@(t) a * t), 2);\n', '% a comment\na = 1;\n', 'a = [1 2 ...\n 3];\n', 'a = 1\nb = a + 1\n', "error('stop here')\n", 'a.b = 1;\n', 'a{1} = 1;\n',
  'load data\n', 'a = 1; clc\n', 'for k = 1:3, a = k; end\n', 'a = 1;;\n', '\n\n', 'a = @(x) x + 1;\n', 'x = 1; x\n', 'a == 1\n', 'ans = 3;\n', 'pi = 3;\n', 'a = [1 2\n3 4];\n', "s = 'x = 1; save y';\n",
  "x = fprintf('hello\\n');\n", "x = input('a');\n", 'x = figure;\n', 'x = pause(1);\n', 'figure(2)\n', 'pause\n', 'x = 1; drawnow\n', "x = eval('1');\n", 'x = arrayfun(@(k) k, 1:3);\n', 'x = tic;\n', 'x = y;\n', 'close all\n', 'hold on\n', 'x = 1; clf\n', 'a = 1; b = 2; c = a + b;\n', 'a = 1;\r\nb = 2;\r\n'];
// A plot with one part changed.
const PLOT_PARTS = [{ n: 0 }, { n: 1000 }, { n: 1.5 }, { n: '1' }, { rows: 0 }, { rows: 51 }, { cols: 51 }, { cols: 2.5 }, { place: 0 }, { place: 99 }, { chart: 1 }, { chart: undefined },
  { sgtitle: 7 }, { sgtitle: 'x'.repeat(10001) }, { sgtitle: 'x'.repeat(10000) }, { sgtitleStyle: undefined }, { cmap: undefined }, { map: undefined }, { cmap: ['url(x)'] }, { cmap: ['a;b'] }, { sgtitleStyle: { color: 'red; x: y' } },
  { map: 'a/b' }, { axes: 7 }, { axes: [[1]] }, { axes: [[1, {}, 2]] }, { axes: [7] }, { axes: [[0, {}]] }, { axes: [[1, {}], [1, {}]] }, { axes: [[1, []]] }, { axes: [[1, null]] }, { axes: [[1, { $: 'NaN' }]] },
  { axes: [[1, { series: [{ color: 'url(x)' }] }]] }, { axes: [[1, { series: [{ color: 'a;b' }] }]] }, { axes: [[1, { series: [], title: 'a;b url(x) <' + '/script>' }]] }, { axes: [[1, { series: [{ kind: 'plot', name: 'a;b' }], legend: ['</b>'] }]] },
  { axes: [[1, { titleStyle: { weight: 'bold; fill: url(x)' } }]] }, { axes: [[1, { x: { $: 'f64', v: ['x'] } }]] }, { axes: [[1, JSON.parse('{"__proto__": {"a": 1}}')]] }, { axes: [[1, { a: { constructor: 1 } }]] },
  { rows: 1, cols: 1, axes: [[1, {}], [2, {}]] }, { rows: 50, cols: 50, place: 2500, axes: [[2500, { series: [] }]] },
  // The shape of an axes: series with a kind, and each known part of its kind.
  { axes: [[1, { series: 'plot' }]] }, { axes: [[1, { series: [7] }]] }, { axes: [[1, { series: [{}] }]] }, { axes: [[1, { series: [{ kind: 7 }] }]] }, { axes: [[1, { series: [], logx: 1 }]] }, { axes: [[1, { series: [], title: { toString: 'x' } }]] },
  { axes: [[1, { series: [], limits: [] }]] }, { axes: [[1, { series: [], view: [1] }]] }, { axes: [[1, { series: [], view: 'a' }]] }, { axes: [[1, { series: [], view: [1, 2, 3] }]] }, { axes: [[1, { series: [], texts: [7] }]] },
  { axes: [[1, { series: [{ kind: 'plot', x: 'plot' }] }]] }, { axes: [[1, { series: [{ kind: 'plot', y: 7 }] }]] }, { axes: [[1, { series: [], right: 7 }]] }, { axes: [[1, { series: [] }]] }, { axes: [[1, { series: [], hold: true }]] },
  { axes: [[1, { series: [], hold: 'on' }]] }, { axes: [[1, { series: [{ kind: 'plot', x: { $: 'f64', v: [1, 'NaN'] }, y: [1, 2], z: 'x' }], view: [37.5, 30], right: {}, crosses: [], texts: [{ x: 1 }] }]] },
  { axes: [[1, { series: [{ kind: 'plot', x: { $: 'undefined' }, y: null }], view: null }]] }, { axes: [[1, { series: [{ kind: 'plot', x: { $: 'NaN' } }] }]] }, { axes: [[1, { series: [], crosses: 'x' }]] }, { axes: [[1, { series: [], names: { $: 'NaN' } }]] },
  { axes: [[1, { series: [[]] }]] }, { axes: [[1, { series: [null] }]] }, { axes: [[1, { series: [], polar: null }]] }, { axes: [[1, { series: [], xlabel: 7 }]] }];
const CHANGES = [
  (r) => ({ ...r, app: pick(['alisti', 'Alisti-session', 7, null]) }), (r) => ({ ...r, v: pick([0, 2, 1.5, '1', null, 1e300, -1, true]) }), (r) => { const { app, ...rest } = r; return rest; },
  (r) => ({ ...r, memory: pick([7, null, ['a = 1'], 'a\0b', {}]) }),
  (r) => ({ ...r, memory: pick(MEMORIES) }), (r) => ({ ...r, layout: pick([7, 'x', [], null, { v: 3 }]) }),
  (r) => ({ ...r, files: pick([7, null, [], {}, { list: [] }, { list: 'x' }, { list: Array.from({ length: 13 }, () => ({ name: 'a', text: '' })) }, { list: [{ name: 'a', text: '' }], active: 3 }]) }),
  (r) => ({ ...r, files: { active: 0, list: [pick([{ name: '', text: '' }, { name: 'a/b', text: '' }, { name: 'a\\b', text: '' }, { name: 'a\nb', text: '' }, { name: 'x'.repeat(101), text: '' }, { name: 7, text: '' }, { name: 'a', text: 7 },
    { name: 'a', text: 'a\0' }, { name: 'a' }, 'a', null, [], { name: 'a\x7f', text: '' }, { name: 'a.alt', text: 'x'.repeat(4096) }])] } }),
  (r) => ({ ...r, plots: pick([7, null, [], {}, { list: 'x' }, { list: Array.from({ length: 41 }, (_, i) => anyPlot(i + 1)) }, { list: [anyPlot(1), anyPlot(1)] }, { list: [anyPlot(3)], current: 3, hold: true }]) }),
  (r) => ({ ...r, plots: { current: 1, hold: false, list: [{ ...anyPlot(1), ...pick(PLOT_PARTS) }] } }),
];
for (const raw of [null, 7, 'x', [], {}, [{ app: 'alisti-session', v: 1 }], { app: 'alisti-session' }, { app: 'alisti-session', v: 1 }, { app: 'alisti-session', v: 1, plots: { list: [] } },
  { app: 'alisti-session', v: 1, memory: '', files: { list: [{ name: 'a', text: '' }] }, plots: { list: [] }, layout: {}, other: 1 }]) record('check', { raw: JSON.stringify(raw) }, JSON.stringify(SN.check(raw)));
// Every text of the variables and every changed part of a plot, once each, so that none waits for the draw of a seed.
const WHOLE = { app: 'alisti-session', v: 1, memory: '', files: { active: 0, list: [{ name: 'a.alt', text: '' }] }, plots: { current: 0, hold: false, list: [] }, layout: {} };
for (const memory of MEMORIES) record('check', { raw: JSON.stringify({ ...WHOLE, memory }) }, JSON.stringify(SN.check({ ...WHOLE, memory })));
for (const part of PLOT_PARTS) {
  const text = JSON.stringify({ ...WHOLE, plots: { current: 1, hold: false, list: [{ ...anyPlot(1), ...part }] } });
  record('check', { raw: text }, JSON.stringify(SN.check(JSON.parse(text))));
}
// The limits of the size of a file and of the variables, with texts too long to write here: only their sizes go out.
for (const n of [1024 * 1024, 1024 * 1024 + 1]) record('limit', { part: 'files', n }, SN.check({ app: 'alisti-session', v: 1, files: { list: [{ name: 'a.alt', text: 'x'.repeat(n) }] } }).ok);
for (const n of [5 * 1024 * 1024, 5 * 1024 * 1024 + 1]) record('limit', { part: 'memory', n }, SN.check({ app: 'alisti-session', v: 1, memory: `a = '${'x'.repeat(n - 7)}';` }).ok);
for (let k = 0; k < 900; k++) {
  let raw = anySession();
  for (let c = pick([0, 0, 1, 1, 1, 2]); c > 0; c--) raw = pick(CHANGES)(raw);
  const text = JSON.stringify(raw);
  // The plots of some sessions may hold few values in all.
  const nodes = int(0, 7) ? null : int(0, 400);
  record('check', { raw: text, ...(nodes !== null && { nodes }) }, JSON.stringify(nodes === null ? SN.check(JSON.parse(text)) : SN.check(JSON.parse(text), nodes)));
}
// decode of an array whose values are not numbers or words, of a mark with a key more, and of a number that is not finite.
for (const text of ['{"$":"f64","v":["x"]}', '{"$":"f64","v":[null,{},[2]]}', '{"$":"u8","v":[1],"extra":2}', '{"$":"NaN","v":[1]}', '{"$":"undefined","v":[]}', '{"$":"f32","v":[true]}',
  '{"$":"i8","v":["1"]}', '{"$":"f64","v":[1,"nan"]}', '{"$":"f64","v":[[1]]}', '{"a":{"$":"u16","v":[1,2],"w":[]}}', '[1,{"$":"-0","x":0}]', '{"$":"f64","v":[1e999]}']) {
  record('throws', 'decode ' + text, thrown(() => SN.decode(JSON.parse(text))));
}
// What encode writes is still read.
record('trip', { o: [['a', { n: toHex(1) }]] }, describe(SN.decode(JSON.parse('{"a": 1}'))));
