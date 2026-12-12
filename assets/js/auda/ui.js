/*
  Auda Ui

  Copyright (c) 2026, Augusto Damasceno.
  All rights reserved.

  SPDX-License-Identifier: BSD-2-Clause
*/
/* Auda screen: interpreter, memory and hardware. */
import { createAdder } from './adder.js';
import { APPS } from './apps.js';
import { createBits } from './bits.js';
import { Cache } from './cache.js';
import { createCaches } from './caches.js';
import { createChart } from './chart.js';
import { AudaError, isOpen } from './compiler.js';
import { createCores } from './cores.js';
import { Cpu } from './cpu.js';
import { createDevices } from './devices.js';
import { button } from './dom.js';
import { createHardware } from './hardware.js';
import { areaOf, Fn, hex, LAYOUT, Machine, Meta, Ref } from './machine.js';
import { createMenu } from './menu.js';
import { Mmu } from './mmu.js';
import { createPages } from './pages.js';
import { formats, pictureOf } from './picture.js';
import { Predictor } from './predictor.js';
import { createSource } from './source.js';
import { load, save, SIZE_LIMIT } from './state.js';
import { createTabs } from './tabs.js';
import { Timeline } from './timeline.js';
import { createTree } from './tree.js';

const s = JSON.parse(document.getElementById('auda-data').textContent);
const dialog = document.getElementById('auda');
const $ = (selector) => dialog.querySelector(selector);
const log = $('.auda__log');
const form = $('.auda__form');
const input = $('#auda-input');
const stepBox = $('#auda-step');
const stepper = $('.auda__stepper');
const pauseButton = $('[data-auda="pause"]');
const nextButton = $('[data-auda="next"]');
const hardwareBox = $('#auda-hardware');
const speedBox = $('#auda-speed');
const fileInput = $('#auda-file');
const backButton = $('[data-auda="back"]');
const prompt = $('.auda__form .terminal__prompt span');
// Everything that changes while a line runs. The timeline copies it whole.
let world = {
  machine: new Machine(),
  cpu: null,                 // the processor, while the hardware simulation runs the line
  cpu2: null,                // the second core
  cache: new Cache(),        // goes on from line to line, until a line runs without the hardware
  predictor: new Predictor(),
  mmu: new Mmu(),
};
const timeline = new Timeline();
let timer = 0;
let waiting = false;         // this line waits for each step
let free = 0;                // the timer of a line that runs by itself, in slices
let spent = 0;               // milliseconds that line has used since it last waited
let pending = '';            // a block that is not closed yet
let tracking = false;        // the hardware simulation is doing a cycle
let printed = [];            // what the line wrote in the console: { node, tick }
// {n} is the value of n. {n|one|many} is the first text when n is 1 and the second when it is not.
const fill = (text, values) => text.replace(/\{(\w+)(?:\|([^|}]*)\|([^}]*))?\}/g, (all, k, one, many) => {
  if (!(k in values)) return all;
  if (one === undefined) return String(values[k]);
  return Number(values[k]) === 1 ? one : many;
});
const history = [];
let historyPos = 0;
// On a touch screen the focus in the input opens the keyboard, which covers half the screen.
// There the cursor never goes to the input by itself. The person taps the input to type.
const touch = matchMedia('(pointer: coarse)');
const toInput = () => {
  if (!touch.matches) input.focus({ preventScroll: true });
};
let onClose = () => {};
const openFunctions = new Set();

// ----- console -----
const print = (text, className, tag = 'p') => {
  const line = document.createElement(tag);
  if (className) line.className = className;
  line.textContent = text;
  log.append(line);
  if (tracking) printed.push({ node: line, tick: timeline.tick });
};
const printHelp = () => {
  const list = document.createElement('dl');
  list.className = 'auda__help';
  for (const { name, text } of s.help) {
    const row = document.createElement('div');
    const dt = document.createElement('dt');
    const dd = document.createElement('dd');
    dt.textContent = name;
    dd.textContent = text;
    row.append(dt, dd);
    list.append(row);
  }
  log.append(list);
};
// The programs to load, from the simplest to the most complex.
const printApps = () => {
  const list = document.createElement('dl');
  list.className = 'auda__help auda__apps';
  for (const { name } of APPS) {
    const row = document.createElement('div');
    const dt = document.createElement('dt');
    const dd = document.createElement('dd');
    dt.append(button(name, () => loadApp(name)));
    dd.textContent = s.apps.list[name];
    row.append(dt, dd);
    list.append(row);
  }
  print(s.apps.intro, 'auda__note');
  const top = log.lastElementChild;
  log.append(list);
  log.scrollTop = top.offsetTop - log.offsetTop;
};
const atEnd = () => { log.scrollTop = log.scrollHeight; };
// The line of `src` that has the position, with a mark under it. Of a very long line, only the part around it.
const AROUND = 100;
const pointAt = (src, pos) => {
  const line = src.slice(src.lastIndexOf('\n', pos - 1) + 1).split('\n')[0];
  const at = pos - src.lastIndexOf('\n', pos - 1) - 1;
  const from = Math.max(0, at - AROUND);
  const to = at + AROUND;
  const before = from ? '…' : '';
  return `${before}${line.slice(from, to)}${to < line.length ? '…' : ''}\n${' '.repeat(before.length + at - from)}^`;
};
const printError = (e, src) => {
  if (!(e instanceof AudaError)) throw e;
  print(pointAt(e.src || src, e.pos), 'auda__mark', 'pre');
  // In the errors about types, `got` is the name of a type.
  const values = e.code.startsWith('want') ? { got: s.types[e.values.got] ?? e.values.got } : e.values;
  print(fill(s.errors[e.code], values), 'terminal__error');
};
// Stops a machine, and tells when its interrupt was turned off.
const halt = (machine, reason) => {
  const name = machine.halt(reason);
  if (name) print(fill(s.interrupt_off, { name }), 'auda__note');
};

// ----- memory -----
const pointer = (addr) => `→ ${hex(addr)}`;
const cellText = (cell) => {
  if (cell === undefined) return s.free;
  if (cell instanceof Uint8Array) return [...cell].map((b) => b.toString(16).toUpperCase().padStart(2, '0')).join(' ');
  if (cell instanceof Ref) return pointer(cell.addr);
  if (cell instanceof Fn) return `${pointer(cell.addr)} ${world.machine.codes.get(cell.addr)?.name ?? ''}`;
  if (cell instanceof Meta) {
    if (cell.kind === 'return') return fill(s.back, { name: cell.data.code.name, n: cell.data.ip });
    if (cell.kind === 'frame') return String(cell.data.fp);
    if (cell.kind === 'code') return instruction(cell.data);
    return '';
  }
  return world.machine.format(cell);
};
function instruction(ins) {
  if (ins.op === 'BAD') return `? ${cellText(ins.arg)}`;
  if (ins.op === 'DEF') return `DEF ${ins.arg.name}`;
  return ins.arg === undefined ? ins.op : `${ins.op} ${typeof ins.arg === 'string' && ins.op === 'TEXT' ? JSON.stringify(ins.arg) : String(ins.arg)}`;
}

// The cell at an address, or null where there is no memory. A free cell is undefined.
const cellAt = (addr) => {
  if (!Number.isInteger(addr) || !areaOf(addr)) return null;
  return { cell: world.machine.peek(addr) };
};
const render = (area, cells, rows, note = '') => {
  const box = $(`[data-mem="${area}"]`);
  const held = box.contains(document.activeElement) ? document.activeElement.dataset : {};
  const total = LAYOUT[area].cells * 8;
  box.querySelector('.mem__usage').textContent = fill(s.usage, { used: cells * 8, total }) + note;
  box.querySelector('.mem__bar span').style.width = `${(cells / LAYOUT[area].cells) * 100}%`;
  box.querySelector('.mem__empty').hidden = rows.length > 0;
  box.querySelector('tbody').replaceChildren(...rows.map((r) => {
    const tr = document.createElement('tr');
    if (r.className) tr.className = r.className;
    const addr = document.createElement('td');
    const what = document.createElement('td');
    const value = document.createElement('td');
    if (r.addr !== undefined) {
      const sign = document.createElement('span');
      const said = document.createElement('span');
      said.className = 'visually-hidden';
      sign.append(said);
      const open = document.createElement('button');
      open.type = 'button';
      open.className = 'mem__addr';
      open.textContent = hex(r.addr);
      open.title = s.bits.title;
      open.dataset.bits = r.addr;
      addr.append(open, sign);
      sign.className = 'mem__mark';
      tr.dataset.addr = r.addr;
      tr.dataset.cells = r.cells || 1;
    }
    what.textContent = r.what || '';
    if (r.toggle) {
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'mem__toggle';
      button.textContent = r.value;
      button.setAttribute('aria-expanded', String(openFunctions.has(r.addr)));
      button.addEventListener('click', () => {
        if (!openFunctions.delete(r.addr)) openFunctions.add(r.addr);
        draw();
      });
      button.dataset.fn = r.addr;
      value.append(button);
    } else value.textContent = r.value;
    if (r.addr !== undefined && world.machine.changed.has(r.addr)) {
      tr.classList.add('mem__changed');
      const mark = document.createElement('span');
      mark.className = 'visually-hidden';
      mark.textContent = ` (${s.changed})`;
      what.append(mark);
    }
    tr.append(addr, what, value);
    return tr;
  }));
  // The rows are new, so the cursor goes to the one that took the place of the old one.
  const key = ['bits', 'fn'].find((k) => held[k] !== undefined);
  if (key) (box.querySelector(`[data-${key}="${held[key]}"]`) ?? box).focus({ preventScroll: true });
};

// What memset changed: cells the machine depends on, and free cells.
const pokedRows = (addr, cells) => [...world.machine.poked.keys()].filter((a) => a >= addr && a < addr + cells * 8).sort((a, b) => a - b)
  .map((a) => ({ addr: a, what: s.poked, value: cellText(world.machine.peek(a)), className: 'mem__inner' }));
const looseRows = (area) => [...world.machine.loose].filter(([a]) => a >= LAYOUT[area].start && a < LAYOUT[area].start + LAYOUT[area].cells * 8)
  .sort((a, b) => b[0] - a[0]).slice(0, 60).map(([addr, v]) => ({ addr, what: s.free, value: cellText(v) }));
const textAt = (addr) => {
  try { return world.machine.format(new Ref(addr)); } catch (e) { return s.broken; }
};
const staticRows = () => world.machine.items.flatMap((item) => {
  const addr = world.machine.staticAddr(item.index);
  if (item.kind === 'global') return [{ addr, what: `${s.variable} ${item.name}`, value: cellText(world.machine.static[item.index]) }];
  if (item.kind === 'text') return [{ addr, what: s.constant, value: textAt(addr), cells: item.cells }, ...pokedRows(addr, item.cells)];
  const head = { addr, what: `${s.function} ${item.name}(${item.code.params.join(', ')})`, value: fill(s.instructions, { n: item.code.ins.length }), toggle: true, cells: openFunctions.has(addr) ? 1 : item.cells };
  if (world.machine.poked.has(addr)) head.what += ` (${s.broken})`;
  if (!openFunctions.has(addr)) return [head, ...pokedRows(addr, item.cells)];
  return [head, ...pokedRows(addr, 1), ...item.code.ins.map((ins, i) => ({ addr: addr + 8 * (i + 1), what: String(i), value: instruction(ins), className: 'mem__inner' }))];
}).concat(looseRows('static'));

const STACK_ROWS = 60;
const coreRows = (m) => {
  const rows = [];
  for (let i = m.stack.length - 1; i >= 0 && rows.length < STACK_ROWS; i--) {
    const label = m.labels[i];
    let what = s.operand;
    if (label === 'return') what = s.return_to;
    else if (label === 'frame') what = s.previous;
    else if (label.local) what = fill(s.local, { name: label.local });
    else if (label.param) what = fill(s.param, { name: label.param });
    else if (label.frame) what = fill(s.frame, { name: label.frame });
    const cell = m.stack[i];
    const value = label === 'frame' && cell instanceof Meta ? (cell.data.fp ? hex(m.stackAddr(cell.data.fp)) : 'main') : cellText(cell);
    rows.push({ addr: m.stackAddr(i), what, value, className: label.frame ? 'mem__frame' : '' });
  }
  if (m.stack.length > STACK_ROWS) rows.push({ what: '', value: fill(s.more, { n: m.stack.length - STACK_ROWS }), className: 'mem__inner' });
  return rows;
};
// With two cores, each one has its part of the stack.
const cores = () => [world.machine, ...world.machine.others];
const stackRows = () => cores().flatMap((m, i, all) => [
  ...(all.length > 1 ? [{ what: fill(s.cores.core, { n: i + 1 }), value: fill(s.usage, { used: m.stack.length * 8, total: m.stackCells * 8 }), className: 'mem__core' }] : []),
  ...coreRows(m),
]).concat(looseRows('stack'));

const BLOCK_ROWS = 24;
const HEAP_ROWS = 300;
const heapRows = () => {
  const used = world.machine.reachable();
  const rows = [];
  for (const b of [...world.machine.blocks.values()].sort((x, y) => x.index - y.index)) {
    if (rows.length >= HEAP_ROWS) break;
    const addr = world.machine.heapAddr(b.index);
    const lost = used.has(b.index) ? '' : ` (${s.unreachable})`;
    const className = lost ? 'mem__lost' : '';
    if (b.kind === 'text') {
      const head = world.machine.heap[b.index];
      const size = head instanceof Meta ? ` ${fill(s.text_size, { n: head.data.length })}` : '';
      rows.push({ addr, what: s.constant + lost, value: textAt(addr) + size, className, cells: b.cells }, ...pokedRows(addr, b.cells));
    } else if (b.kind === 'list') {
      const head = world.machine.heap[b.index];
      rows.push({ addr, what: s.list + lost, value: head instanceof Meta ? fill(s.list_size, { n: head.data.length, room: head.data.room }) : `${s.broken} ${cellText(head)}`, className });
      rows.push({ addr: addr + 8, what: s.data, value: cellText(world.machine.heap[b.index + 1]), className: `mem__inner ${className}` });
    } else {
      for (let i = 0; i < Math.min(b.cells, BLOCK_ROWS); i++) {
        rows.push({ addr: addr + 8 * i, what: `[${i}]${i ? '' : lost}`, value: cellText(world.machine.heap[b.index + i]), className: `mem__inner ${className}` });
      }
      if (b.cells > BLOCK_ROWS) rows.push({ value: fill(s.more, { n: b.cells - BLOCK_ROWS }), className: `mem__inner ${className}` });
    }
  }
  return rows.concat(looseRows('heap'));
};

// A mark on the cells that have a copy in the cache. One row may show many cells.
const markCache = () => {
  for (const tr of dialog.querySelectorAll('.mem__table tr[data-addr]')) {
    let line = null;
    for (let n = 0; n < Number(tr.dataset.cells) && !line?.dirty; n++) line = world.cache.find(Number(tr.dataset.addr) + 8 * n) || line;
    const mark = tr.querySelector('.mem__mark');
    mark.className = `mem__mark${line ? ' mem__mark--on' : ''}${line?.dirty ? ' mem__mark--dirty' : ''}`;
    mark.querySelector('.visually-hidden').textContent = line ? ` ${line.dirty ? s.in_cache_changed : s.in_cache}` : '';
  }
};

function draw() {
  render('static', world.machine.static.length, staticRows());
  const peak = cores().reduce((n, m) => n + m.peak, 0);
  render('stack', cores().reduce((n, m) => n + m.stack.length, 0), stackRows(), peak ? ` · ${fill(s.peak, { n: peak * 8 })}` : '');
  render('heap', [...world.machine.blocks.values()].reduce((n, b) => n + b.cells, 0), heapRows());
  markCache();
}

// ----- panels -----
const isAlive = () => (world.cpu ? !world.cpu.done || Boolean(world.cpu2 && !world.cpu2.done) : world.machine.running);
const isRunning = () => Boolean(free) || isAlive();
const isPlaying = () => Boolean(world.cpu) && isAlive() && !waiting && !free;
const stagesOf = () => {
  const { cpu, machine } = world;
  if (cpu && !cpu.done) return { code: (cpu.execute || cpu.decode || cpu.fetch)?.code ?? machine.main, fetch: cpu.fetch?.ins, decode: cpu.decode?.ins, execute: cpu.execute?.ins };
  if (machine.running) return { code: machine.code, execute: machine.next };
  return { code: lastCode };
};
let lastCode = null;         // the code to show while nothing runs
// Settings of the simulated hardware. They change only between lines.
const settings = ({ predictor, cache, mmu }) => {
  if (isRunning()) return;
  timeline.clear();
  if (predictor) {
    world.predictor.mode = predictor;
    world.predictor.clear();
  }
  if (cache) {
    world.cache.configure(cache);
    world.cpu = null;
    world.cpu2 = null;
  }
  if (mmu !== undefined) {
    world.mmu.clear();
    world.mmu.on = mmu;
  }
  refresh();
};
// The instruction in the middle ends first, so the memory is between two instructions.
const settle = () => {
  for (const c of [world.cpu, world.cpu2]) {
    if (c && !c.done && c.execute?.events && !c.retiring) advanceCpu(() => [world.cpu, world.cpu2].some((x) => x && !x.done && x.execute?.events && !x.retiring));
  }
};
const changeCell = (addr, value) => {
  if (world.cpu2 && isRunning()) {
    print(s.cores.no_save, 'terminal__error');
    atEnd();
    return;
  }
  if (isPlaying()) pause();
  settle();
  try {
    world.machine.memset(addr, value);
  } catch (e) {
    printError(e, '');
    return;
  }
  if (addr < LAYOUT.io.start || addr >= LAYOUT.heap.start) {
    world.cache.poke(addr, value);
    world.cache.peer?.poke(addr, value);
  }
  // The change did not come from the program, so there is no way back from it.
  timeline.clear();
  draw();
  drawLab();
};
const press = (code) => {
  if (world.cpu && isRunning()) timeline.key(code);
  world.machine.pressKey(code);
  if (tabs.active === 'screen') panels.screen.draw(world);
};
let optimized = false;       // the next lines go through the optimizer
const setOptimized = (on) => {
  optimized = on;
  print(on ? s.source.optimizer_on : s.source.optimizer_off, 'auda__note');
  atEnd();
  source.refresh();
};
// Where the memory and the panels share one scroll, as on a phone, the panel chosen comes into view from its start, under the tabs.
const showPanel = () => {
  const side = $('.auda__side');
  if (getComputedStyle(side).display === 'contents') return;
  const panel = tabs.panel(tabs.active);
  side.scrollTop += panel.getBoundingClientRect().top - side.getBoundingClientRect().top - $('.lab__head').offsetHeight;
};
const showBits = (addr) => {
  tabs.select('bits');
  panels.bits.show(addr);
  $('#auda-tab-bits').focus({ preventScroll: true });
  showPanel();
};
const openHardware = () => {
  tabs.select('hardware');
  $('#auda-tab-hardware').focus({ preventScroll: true });
  showPanel();
};
const tools = { s, fill, hex, cellText, instruction, cellAt, codes: () => world.machine.codes, change: changeCell, settings, press, start: (...programs) => startCores(...programs) };
const hardware = createHardware($('.hw'), tools);
const tree = createTree($('.ast'), s.ast);
const source = createSource($('#auda-panel-code'), { ...tools, getWorld: () => world, optimized: () => optimized, setOptimized, showBits, openHardware, changed: () => drawLab() });
const panels = {
  hardware,
  pipeline: createChart($('#auda-panel-pipeline'), tools),
  code: { draw: () => { const { code, ...stages } = stagesOf(); source.draw(code, stages); } },
  bits: createBits($('#auda-panel-bits'), tools),
  alu: createAdder($('#auda-panel-alu'), tools),
  cache: createCaches($('#auda-panel-cache'), tools),
  pages: createPages($('#auda-panel-pages'), tools),
  screen: createDevices($('#auda-panel-screen'), tools),
  cores: createCores($('#auda-panel-cores'), tools),
};
// Only the panel in view is drawn.
const drawLab = () => {
  panels[tabs.active].draw(world, isRunning());
  const { code, ...stages } = stagesOf();
  if (!$('.ast').hidden) tree.draw(code, stages, tabs.active === 'code' ? source.treeView : {});
  backButton.disabled = !timeline.canGoBack || isPlaying() || Boolean(free);
};
const tabs = createTabs($('.lab__tabs'), (name) => {
  // The tree shares the space with the hardware and the code.
  $('.ast').hidden = name !== 'hardware' && name !== 'code';
  drawLab();
});
$('.lab__tabs').addEventListener('click', (e) => {
  if (e.target.closest('[role="tab"]')) showPanel();
});
$('.auda__memory').addEventListener('click', (e) => {
  const target = e.target.closest('[data-bits]');
  if (!target) return;
  showBits(Number(target.dataset.bits));
});

// ----- running -----
let shown = 0;
const printOutput = () => {
  const { machine } = world;
  for (; shown < machine.output.length; shown++) print(machine.output[shown]);
};
const printCollected = () => {
  const { machine } = world;
  if (machine.collected !== null) {
    print(fill(s.collected, { n: machine.collected }), 'auda__note');
    machine.collected = null;
  }
};
const showStepper = () => {
  stepper.hidden = !isRunning();
  if (!isRunning()) return;
  const { cpu, machine } = world;
  const slot = cpu && (cpu.execute || cpu.decode || cpu.fetch);
  const code = slot ? slot.code : machine.code;
  const ins = slot ? slot.ins : machine.next;
  // Screen readers get each instruction in step by step, not in the animation.
  for (const el of [$('.auda__status'), $('.hw__now')]) el.setAttribute('aria-live', isPlaying() || free ? 'off' : 'polite');
  $('.auda__source').textContent = code && ins ? pointAt(code.src, ins.pos) : '';
  $('.auda__label').textContent = cpu || free ? s.now_label : s.next_label;
  $('.auda__next').textContent = ins ? instruction(ins) : '';
  nextButton.hidden = isPlaying() || Boolean(free);
  nextButton.textContent = cpu ? s.next_cycle : s.next;
  $('[data-auda="finish"]').hidden = Boolean(free);
  pauseButton.hidden = !cpu;
  pauseButton.textContent = isPlaying() || free ? s.pause : s.play;
};
const refresh = () => {
  showStepper();
  draw();
  drawLab();
  atEnd();
};
const advance = () => {
  const { machine } = world;
  const { src } = machine.code;
  machine.changed.clear();
  try {
    machine.step();
    machine.pause = 0;
    printOutput();
  } catch (e) {
    printOutput();
    printError(e, src);
    halt(machine, e.code);
  }
  printCollected();
  refresh();
};
// At the end of a line the cursor is in the input, unless the person is using something else.
const backToInput = () => {
  const at = document.activeElement;
  if (!isRunning() && (!dialog.contains(at) || stepper.contains(at))) toInput();
};
// Without steps, the line runs in slices, so the screen, the keys and Stop work in the middle.
const SLICE = 50;
const runFree = () => {
  const { machine } = world;
  const { src } = machine.code;
  clearTimeout(free);
  free = 0;
  const begin = performance.now();
  machine.changed.clear();
  try {
    machine.runFor(SLICE);
    spent += performance.now() - begin;
    if (machine.running && !machine.pause && spent > 3000) machine.fail('timeLimit', { n: 3 });
    printOutput();
  } catch (e) {
    printOutput();
    printError(e, src);
    halt(machine, e.code);
  }
  printCollected();
  if (machine.running) {
    if (machine.pause) {
      spent = 0;
      machine.steps = 0;
    }
    free = setTimeout(() => { if (world.machine.running) runFree(); else free = 0; }, machine.pause);
    machine.pause = 0;
  }
  refresh();
  backToInput();
};

// Hardware simulation: one cycle at a time. The memory is drawn when an instruction ends.
const period = () => 1000 / Number(speedBox.value);
const tickOf = (w) => {
  for (const c of [w.cpu, w.cpu2]) {
    if (!c || c.done) continue;
    if (c.retiring && !w.cpu2) w.machine.changed.clear();
    try {
      c.cycle();
    } catch (e) {
      w.failed = c;
      throw e;
    }
  }
};
const dropCore = () => {
  if (!world.cpu2) return;
  world.machine.join();
  world.cache.peer = null;
};
const advanceCpu = (more) => {
  const { cpu } = world;
  const { src } = cpu;
  let ended = false;
  tracking = true;
  try {
    do {
      timeline.record(world);
      tickOf(world);
      if (cpu.retiring || world.cpu2?.retiring) {
        ended = true;
        // Now, so what each line wrote goes away in the right cycle when the person goes back.
        printOutput();
      }
    } while (isAlive() && more());
  } catch (e) {
    ended = true;
    const { failed = cpu } = world;
    // Stopped in the middle of an instruction, the cache may not have all it wrote.
    if (!failed.retiring || world.cpu2) world.cache.clear();
    printOutput();
    if (world.cpu2) print(fill(s.cores.failed, { n: failed === cpu ? 1 : 2 }), 'auda__note');
    printError(e, failed.src ?? src);
    for (const c of [cpu, world.cpu2]) {
      if (!c) continue;
      c.done = true;
      c.machine.trace = null;
      halt(c.machine, c === failed ? e.code : undefined);
    }
    dropCore();
  }
  if (ended) printCollected();
  tracking = false;
  if (!isAlive()) {
    clearTimeout(timer);
    clearTimeout(free);
    free = 0;
    dropCore();
  }
  showStepper();
  if (ended) draw(); else markCache();
  drawLab();
  if (ended) atEnd();
};
const play = () => {
  clearTimeout(timer);
  if (!isPlaying()) return;
  timer = setTimeout(() => {
    advanceCpu(() => false);
    if (!isRunning() && !$('.auda__side').contains(document.activeElement)) toInput();
    play();
  }, period());
};
// To the end with the hardware, also in slices. Here wait gives its time, because no clock runs the cycles.
const rush = () => {
  clearTimeout(timer);
  clearTimeout(free);
  waiting = false;
  free = setTimeout(rush, 0);
  const { cpu } = world;
  const asked = () => (cpu.retiring && !world.cpu2 ? cpu.waits : 0);
  const end = performance.now() + SLICE;
  advanceCpu(() => !asked() && (timeline.tick % 64 !== 0 || performance.now() < end));
  if (free && asked()) {
    clearTimeout(free);
    free = setTimeout(rush, asked());
  }
  backToInput();
};
const pause = () => {
  waiting = true;
  clearTimeout(timer);
  clearTimeout(free);
  free = 0;
  showStepper();
  drawLab();
};
const goBack = () => {
  if (!timeline.canGoBack || isPlaying() || free) return;
  clearTimeout(timer);
  world = timeline.back(tickOf, (w, code) => w.machine.pressKey(code), (w) => {
    world = w;
    shown = w.machine.output.length;
    w.machine.collected = null;
    draw();
  });
  lastCode = world.machine.main;
  printed = printed.filter(({ node, tick }) => {
    if (tick > timeline.tick) node.remove();
    return tick <= timeline.tick;
  });
  // From the end of a line, it is running again, and waits.
  waiting = true;
  showStepper();
  markCache();
  drawLab();
  atEnd();
};
const plugCpu = () => {
  const { machine, cache, predictor, mmu } = world;
  world.cpu2 = null;
  world.failed = undefined;
  // The counters are of one line.
  predictor.clear();
  cache.restart();
  mmu.restart();
  timeline.clear();
  printed = [];
  world.cpu = new Cpu(machine, cache, predictor, mmu);
  world.cpu.src = machine.code.src;
};
const unplug = () => {
  clearTimeout(timer);
  clearTimeout(free);
  free = 0;
  timeline.clear();
  printed = [];
  world.cpu = null;
  world.cpu2 = null;
};
// Takes the processor away between two instructions. The machine goes on from there.
const unplugCpu = () => {
  clearTimeout(timer);
  if (!world.cpu) return;
  if (world.cpu2 && isRunning()) stop();
  settle();
  unplug();
  world.cache.clear();
};

const start = (src) => {
  unplug();
  spent = 0;
  waiting = stepBox.checked;
  const { machine } = world;
  try {
    machine.load(src, optimized);
  } catch (e) {
    printError(e, src);
    refresh();
    return;
  }
  shown = 0;
  lastCode = machine.code;
  if (hardwareBox.checked) plugCpu(); else world.cache.clear();
  if (!world.cpu && !waiting) {
    runFree();
    return;
  }
  refresh();
  play();
};
// Two programs, each one in its core. The setup runs first, in one go.
const startCores = (setup, one, two) => {
  if (isRunning()) return;
  unplug();
  waiting = stepBox.checked;
  const { machine, cache, predictor, mmu } = world;
  let src = setup;
  let core = null;
  try {
    machine.load(setup, optimized);
    machine.run();
    src = one;
    machine.load(one, optimized);
    src = two;
    core = machine.fork();
    core.load(two, optimized);
  } catch (e) {
    printError(e, src);
    halt(machine, e.code);
    machine.join();
    refresh();
    return;
  }
  shown = 0;
  hardwareBox.checked = true;
  dialog.classList.add('auda--hardware');
  cache.clear();
  plugCpu();
  // The second core has its own cache, predictor and pages, and the same RAM.
  const second = new Cache({ lines: cache.count, cells: cache.cells, ways: cache.ways });
  second.seeded = true;
  second.ram = cache.ram;
  second.peer = cache;
  cache.peer = second;
  const cpu2 = new Cpu(core, second, new Predictor(predictor.mode), new Mmu(mmu.on));
  cpu2.src = two;
  world.cpu2 = cpu2;
  world.cpu.peer = cpu2;
  cpu2.peer = world.cpu;
  lastCode = machine.code;
  refresh();
  play();
};
const stop = () => {
  clearTimeout(timer);
  clearTimeout(free);
  free = 0;
  for (const c of [world.cpu, world.cpu2]) {
    if (!c) continue;
    c.done = true;
    c.machine.trace = null;
    if (c === world.cpu2) c.machine.halt();
  }
  dropCore();
  world.cache.clear();
  print(s.stopped, 'auda__note');
  halt(world.machine);
  world.machine.changed.clear();
  timeline.clear();
  refresh();
};

stepBox.addEventListener('change', () => {
  if (!isRunning()) return;
  waiting = stepBox.checked;
  // A line that was running freely waits for the next step, and the other way around.
  if (waiting) {
    clearTimeout(free);
    free = 0;
  } else if (!world.cpu) {
    spent = 0;
    runFree();
    return;
  }
  showStepper();
  drawLab();
  play();
});
const toggleHardware = () => {
  dialog.classList.toggle('auda--hardware', hardwareBox.checked);
  const running = isRunning();
  if (hardwareBox.checked) {
    clearTimeout(free);
    free = 0;
    if (running) plugCpu();
    // Where the panels share one scroll, the panel comes into view.
    showPanel();
  } else {
    unplugCpu();
    if (running && world.machine.running && !waiting) {
      spent = 0;
      runFree();
      return;
    }
  }
  refresh();
  play();
};
hardwareBox.addEventListener('change', toggleHardware);
speedBox.addEventListener('change', () => {
  hardware.speed(period());
  play();
});

// ----- files -----
const download = (blob, name) => {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = name;
  dialog.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10000);
};
// The tree on the screen as an image.
const savePicture = async (format) => {
  const file = `auda-ast-${tree.name}.${format}`;
  try {
    download(await pictureOf(tree.svg, format), file);
    print(fill(s.ast.saved, { file }), 'auda__note');
  } catch (e) {
    print(s.ast.failed, 'terminal__error');
  }
  atEnd();
};
const saveState = () => {
  if (world.cpu2 && isRunning()) {
    print(s.cores.no_save, 'terminal__error');
    atEnd();
    return;
  }
  // An instruction in the middle ends first: the state is always between two instructions.
  settle();
  download(new Blob([save(world.machine)], { type: 'application/json' }), 'auda-state.json');
  print(s.saved, 'auda__note');
  atEnd();
};
const loadState = async (file) => {
  let next;
  try {
    if (file.size > SIZE_LIMIT) throw new Error('too big');
    next = load(await file.text());
  } catch (e) {
    print(s.bad_state, 'terminal__error');
    atEnd();
    return;
  }
  unplug();
  world.cache.peer = null;
  world.cache.clear();
  world.machine = next;
  lastCode = next.main;
  shown = 0;
  openFunctions.clear();
  if (next.running) {
    // A line that was running comes back paused.
    waiting = true;
    if (hardwareBox.checked) plugCpu();
  }
  print(s.loaded, 'auda__note');
  refresh();
};
const pickState = () => {
  // The animation waits while the person chooses the file.
  if (world.cpu && isRunning()) pause();
  fileInput.click();
};
$('[data-auda="save"]').addEventListener('click', saveState);
$('[data-auda="load"]').addEventListener('click', pickState);
const menu = createMenu($('[data-auda="apps"]'), $('#auda-apps'), APPS.map(({ name }) => ({ name, text: s.apps.list[name] })), (name) => loadApp(name));
const pictureMenu = createMenu($('[data-auda="picture"]'), $('#auda-picture'), formats().map((name) => ({ name, text: s.ast.formats[name] })), savePicture);
fileInput.addEventListener('change', async () => {
  const [file] = fileInput.files;
  if (file) await loadState(file);
  fileInput.value = '';
});

const resetMachine = () => {
  unplug();
  world.cache.peer = null;
  world.cache.clear();
  world.predictor.clear();
  world.mmu.clear();
  world.machine.reset();
  lastCode = null;
  openFunctions.clear();
};
// Loads a program of the list in an empty memory and runs it.
function loadApp(name) {
  const app = APPS.find((a) => a.name === name);
  if (!app) {
    print(fill(s.apps.missing, { name }), 'terminal__error');
    return;
  }
  if (isRunning()) stop();
  pending = '';
  prompting();
  resetMachine();
  if (app.screen) {
    // Cycle by cycle, what moves on the screen would be too slow.
    stepBox.checked = false;
    if (hardwareBox.checked) commands.hardware();
    tabs.select('screen');
  }
  const src = app.code({ ...s.apps.list, ...s.apps.texts });
  print(src, 'terminal__echo');
  print(fill(s.apps.loaded, { name }), 'auda__note');
  start(src);
  atEnd();
  if (app.screen) {
    showPanel();
    panels.screen.reveal();
  }
  // The keys go to the program.
  if (app.keys) panels.screen.focus();
}

const commands = {
  help: printHelp,
  step: () => {
    stepBox.checked = !stepBox.checked;
    print(stepBox.checked ? s.step_on : s.step_off, 'auda__note');
  },
  hardware: () => {
    hardwareBox.checked = !hardwareBox.checked;
    toggleHardware();
    print(hardwareBox.checked ? s.hardware_on : s.hardware_off, 'auda__note');
  },
  save: saveState,
  load: pickState,
  reset: () => {
    resetMachine();
    print(s.reset_done, 'auda__note');
    refresh();
  },
  clear: () => log.replaceChildren(),
  exit: () => dialog.close(),
};

const prompting = () => {
  prompt.textContent = pending ? '…' : '>';
  input.placeholder = pending ? s.more_input : s.input;
};
const cancelBlock = () => {
  pending = '';
  prompting();
  print(s.block_canceled, 'auda__note');
  atEnd();
};
// One line of input. A block that is not closed waits for the next lines.
const enter = (typed) => {
  // The keyboards of phones write curly quotes.
  const text = typed.replace(/[“”„‟]/g, '"');
  const line = pending ? text.trimEnd() : text.trim();
  if (!line) return;
  history.push(line);
  if (history.length > 200) history.shift();
  historyPos = history.length;
  print((pending ? '… ' : '> ') + line, 'terminal__echo');
  const all = pending ? `${pending}\n${line}` : line;
  const app = /^load\s+([\p{L}\p{N}_]+)$/u.exec(line);
  if (!pending && Object.hasOwn(commands, line)) commands[line]();
  else if (!pending && app?.[1] === 'apps') {
    // The list is seen from its start.
    printApps();
    return;
  } else if (!pending && app) loadApp(app[1]);
  else if (isOpen(all)) pending = all;
  else {
    pending = '';
    start(all);
  }
  prompting();
  atEnd();
};
form.addEventListener('submit', (e) => {
  e.preventDefault();
  const line = input.value;
  if (isRunning()) {
    // While stepping, an empty Enter runs the next instruction, or the next cycle of the hardware.
    if (line.trim() === '') {
      if (world.cpu && !isPlaying() && !free) advanceCpu(() => false);
      else if (!world.cpu && !free) advance();
    }
    else if (line.trim() === 'exit') { input.value = ''; dialog.close(); }
    else { print(s.busy, 'terminal__error'); atEnd(); }
    return;
  }
  input.value = '';
  // An empty line gives up the block.
  if (pending && line.trim() === '') cancelBlock();
  else enter(line);
});
// Many lines at once become one program.
input.addEventListener('paste', (e) => {
  const text = e.clipboardData?.getData('text') ?? '';
  if (!/\n/.test(text.trim()) || isRunning()) return;
  e.preventDefault();
  const before = input.value.slice(0, input.selectionStart);
  const after = input.value.slice(input.selectionEnd);
  input.value = '';
  enter(`${before}${text.replace(/\r\n?/g, '\n').trim()}${after}`);
});
input.addEventListener('keydown', (e) => {
  if (e.key !== 'ArrowUp' && e.key !== 'ArrowDown') return;
  e.preventDefault();
  historyPos = Math.max(0, Math.min(history.length, historyPos + (e.key === 'ArrowUp' ? -1 : 1)));
  input.value = history[historyPos] ?? '';
  input.setSelectionRange(input.value.length, input.value.length);
});
backButton.addEventListener('click', goBack);
stepper.addEventListener('click', (e) => {
  const action = e.target.closest('[data-auda]')?.dataset.auda;
  if (!action || !isRunning()) return;
  if (action === 'stop') stop();
  else if (action === 'pause') {
    if (isPlaying() || free) pause();
    else {
      waiting = false;
      showStepper();
      drawLab();
      play();
    }
  } else if (world.cpu) {
    clearTimeout(timer);
    if (action === 'finish') rush(); else advanceCpu(() => false);
  } else if (action === 'finish') {
    spent = 0;
    waiting = false;
    runFree();
  } else advance();
  // The buttons hide, so the cursor goes to one that stays, or to the input at the end.
  if (!isRunning()) toInput();
  else if (action === 'finish') $('[data-auda="stop"]').focus({ preventScroll: true });
});
$('.auda__console').addEventListener('click', (e) => {
  if (!touch.matches && !e.target.closest('button, label, input') && String(getSelection()) === '') input.focus({ preventScroll: true });
});
$('.auda__close').addEventListener('click', () => dialog.close());
// Escape closes the menu or gives up the block first.
dialog.addEventListener('cancel', (e) => {
  if (menu.close() || pictureMenu.close()) {
    e.preventDefault();
    return;
  }
  if (!pending) return;
  e.preventDefault();
  cancelBlock();
});
dialog.addEventListener('close', () => {
  menu.close(false);
  pictureMenu.close(false);
  if (isRunning()) stop();
  document.documentElement.classList.remove('auda-open');
  onClose();
});

print(s.intro);
// A phone: a touch screen too narrow for the panels beside the code.
if (touch.matches && matchMedia('(max-width: 899.98px)').matches) print(s.phone, 'auda__note');
hardware.speed(period());
refresh();

export const open = (whenClosed) => {
  onClose = whenClosed;
  document.documentElement.classList.add('auda-open');
  dialog.showModal();
  // On a touch screen the dialog itself has the focus, with no button marked.
  if (touch.matches) dialog.focus(); else toInput();
};
