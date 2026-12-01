/* Copyright (c) 2026 Augusto Damasceno
   SPDX-License-Identifier: BSD-2-Clause */
/* Auda screen: interpreter, memory and hardware. */
import { AudaError } from './compiler.js';
import { Cache } from './cache.js';
import { Cpu } from './cpu.js';
import { createHardware } from './hardware.js';
import { Fn, LAYOUT, Machine, Meta, Ref } from './machine.js';
import { load, save, SIZE_LIMIT } from './state.js';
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
let machine = new Machine();
let cpu = null;              // the processor, while the hardware simulation runs the line
let timer = 0;
const cache = new Cache();   // goes on from line to line, until a line runs without the hardware
const fill = (text, values) => text.replace(/\{(\w+)\}/g, (all, k) => (k in values ? String(values[k]) : all));
const hex = (n) => '0x' + n.toString(16).toUpperCase().padStart(4, '0');
const history = [];
let historyPos = 0;
let onClose = () => {};
const openFunctions = new Set();

// ----- console -----
const print = (text, className, tag = 'p') => {
  const line = document.createElement(tag);
  if (className) line.className = className;
  line.textContent = text;
  log.append(line);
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
const atEnd = () => { log.scrollTop = log.scrollHeight; };
// The line of `src` that has the position, with a mark under it.
const pointAt = (src, pos) => {
  const from = src.lastIndexOf('\n', pos - 1) + 1;
  return `${src.slice(from).split('\n')[0]}\n${' '.repeat(pos - from)}^`;
};
const printError = (e, src) => {
  if (!(e instanceof AudaError)) throw e;
  print(pointAt(e.src || src, e.pos), 'auda__mark', 'pre');
  print(fill(s.errors[e.code], e.values), 'terminal__error');
};

// ----- memory -----
const pointer = (addr) => `→ ${hex(addr)}`;
const cellText = (cell) => {
  if (cell === undefined) return s.free;
  if (cell instanceof Uint8Array) return [...cell].map((b) => b.toString(16).toUpperCase().padStart(2, '0')).join(' ');
  if (cell instanceof Ref) return pointer(cell.addr);
  if (cell instanceof Fn) return `${pointer(cell.addr)} ${machine.codes.get(cell.addr).name}`;
  if (cell instanceof Meta) {
    if (cell.kind === 'return') return fill(s.back, { name: cell.data.code.name, n: cell.data.ip });
    if (cell.kind === 'frame') return String(cell.data.fp);
    if (cell.kind === 'code') return instruction(cell.data);
    return '';
  }
  return machine.format(cell);
};
function instruction(ins) {
  if (ins.op === 'BAD') return `? ${cellText(ins.arg)}`;
  if (ins.op === 'DEF') return `DEF ${ins.arg.name}`;
  return ins.arg === undefined ? ins.op : `${ins.op} ${typeof ins.arg === 'string' && ins.op === 'TEXT' ? JSON.stringify(ins.arg) : String(ins.arg)}`;
}

const render = (area, cells, rows, note = '') => {
  const box = $(`[data-mem="${area}"]`);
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
      addr.append(hex(r.addr), sign);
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
        $(`[data-fn="${r.addr}"]`)?.focus({ preventScroll: true });
      });
      button.dataset.fn = r.addr;
      value.append(button);
    } else value.textContent = r.value;
    if (r.addr !== undefined && machine.changed.has(r.addr)) {
      tr.classList.add('mem__changed');
      const mark = document.createElement('span');
      mark.className = 'visually-hidden';
      mark.textContent = ` (${s.changed})`;
      what.append(mark);
    }
    tr.append(addr, what, value);
    return tr;
  }));
};

// What memset changed: cells the machine depends on, and free cells.
const pokedRows = (addr, cells) => [...machine.poked.keys()].filter((a) => a >= addr && a < addr + cells * 8).sort((a, b) => a - b)
  .map((a) => ({ addr: a, what: s.poked, value: cellText(machine.inHeap(a) ? machine.heap[machine.heapIndex(a)] : machine.static[(a - LAYOUT.static.start) / 8]), className: 'mem__inner' }));
const looseRows = (area) => [...machine.loose].filter(([a]) => a >= LAYOUT[area].start && a < LAYOUT[area].start + LAYOUT[area].cells * 8)
  .sort((a, b) => b[0] - a[0]).slice(0, 60).map(([addr, v]) => ({ addr, what: s.free, value: cellText(v) }));
const textAt = (addr) => {
  try { return machine.format(new Ref(addr)); } catch (e) { return s.broken; }
};
const staticRows = () => machine.items.flatMap((item) => {
  const addr = machine.staticAddr(item.index);
  if (item.kind === 'global') return [{ addr, what: `${s.variable} ${item.name}`, value: cellText(machine.static[item.index]) }];
  if (item.kind === 'text') return [{ addr, what: s.constant, value: textAt(addr), cells: item.cells }, ...pokedRows(addr, item.cells)];
  const head = { addr, what: `${s.function} ${item.name}(${item.code.params.join(', ')})`, value: fill(s.instructions, { n: item.code.ins.length }), toggle: true, cells: openFunctions.has(addr) ? 1 : item.cells };
  if (machine.poked.has(addr)) head.what += ` (${s.broken})`;
  if (!openFunctions.has(addr)) return [head, ...pokedRows(addr, item.cells)];
  return [head, ...pokedRows(addr, 1), ...item.code.ins.map((ins, i) => ({ addr: addr + 8 * (i + 1), what: String(i), value: instruction(ins), className: 'mem__inner' }))];
}).concat(looseRows('static'));

const STACK_ROWS = 60;
const stackRows = () => {
  const rows = [];
  for (let i = machine.stack.length - 1; i >= 0 && rows.length < STACK_ROWS; i--) {
    const label = machine.labels[i];
    let what = s.operand;
    if (label === 'return') what = s.return_to;
    else if (label === 'frame') what = s.previous;
    else if (label.param) what = fill(s.param, { name: label.param });
    else if (label.frame) what = fill(s.frame, { name: label.frame });
    const cell = machine.stack[i];
    const value = label === 'frame' && cell instanceof Meta ? (cell.data.fp ? hex(machine.stackAddr(cell.data.fp)) : 'main') : cellText(cell);
    rows.push({ addr: machine.stackAddr(i), what, value, className: label.frame ? 'mem__frame' : '' });
  }
  if (machine.stack.length > STACK_ROWS) rows.push({ what: '', value: fill(s.more, { n: machine.stack.length - STACK_ROWS }), className: 'mem__inner' });
  return rows.concat(looseRows('stack'));
};

const BLOCK_ROWS = 24;
const HEAP_ROWS = 300;
const heapRows = () => {
  const used = machine.reachable();
  const rows = [];
  for (const b of [...machine.blocks.values()].sort((x, y) => x.index - y.index)) {
    if (rows.length >= HEAP_ROWS) break;
    const addr = machine.heapAddr(b.index);
    const lost = used.has(b.index) ? '' : ` (${s.unreachable})`;
    const className = lost ? 'mem__lost' : '';
    if (b.kind === 'text') {
      const head = machine.heap[b.index];
      const size = head instanceof Meta ? ` ${fill(s.text_size, { n: head.data.length })}` : '';
      rows.push({ addr, what: s.constant + lost, value: textAt(addr) + size, className, cells: b.cells }, ...pokedRows(addr, b.cells));
    } else if (b.kind === 'list') {
      const head = machine.heap[b.index];
      rows.push({ addr, what: s.list + lost, value: head instanceof Meta ? fill(s.list_size, { n: head.data.length, room: head.data.room }) : `${s.broken} ${cellText(head)}`, className });
      rows.push({ addr: addr + 8, what: s.data, value: cellText(machine.heap[b.index + 1]), className: `mem__inner ${className}` });
    } else {
      for (let i = 0; i < Math.min(b.cells, BLOCK_ROWS); i++) {
        rows.push({ addr: addr + 8 * i, what: `[${i}]${i ? '' : lost}`, value: cellText(machine.heap[b.index + i]), className: `mem__inner ${className}` });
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
    for (let n = 0; n < Number(tr.dataset.cells) && !line?.dirty; n++) line = cache.find(Number(tr.dataset.addr) + 8 * n) || line;
    const mark = tr.querySelector('.mem__mark');
    mark.className = `mem__mark${line ? ' mem__mark--on' : ''}${line?.dirty ? ' mem__mark--dirty' : ''}`;
    mark.querySelector('.visually-hidden').textContent = line ? ` ${line.dirty ? s.in_cache_changed : s.in_cache}` : '';
  }
};

function draw() {
  render('static', machine.static.length, staticRows());
  render('stack', machine.stack.length, stackRows(), machine.peak ? ` · ${fill(s.peak, { n: machine.peak * 8 })}` : '');
  render('heap', [...machine.blocks.values()].reduce((n, b) => n + b.cells, 0), heapRows());
  markCache();
}

// ----- running -----
const hardware = createHardware($('.hw'), { s, fill, hex, cellText, instruction });
const tree = createTree($('.ast'), s.ast);
let lastCode = null;         // the code in the tree while nothing runs
const drawTree = () => {
  if (cpu && !cpu.done) {
    const { fetch, decode, execute } = cpu;
    const of = (slot) => slot?.ins;
    tree.draw((execute || decode || fetch)?.code ?? machine.main, { fetch: of(fetch), decode: of(decode), execute: of(execute) });
  } else if (machine.running) tree.draw(machine.code, { execute: machine.next });
  else tree.draw(lastCode);
};
let shown = 0;
const isRunning = () => (cpu ? !cpu.done : machine.running);
const isPlaying = () => Boolean(cpu) && !cpu.done && !stepBox.checked;
const printOutput = () => {
  for (; shown < machine.output.length; shown++) print(machine.output[shown]);
  if (machine.collected !== null) {
    print(fill(s.collected, { n: machine.collected }), 'terminal__hint');
    machine.collected = null;
  }
};
const showStepper = () => {
  stepper.hidden = !isRunning();
  if (!isRunning()) return;
  const slot = cpu && (cpu.execute || cpu.decode || cpu.fetch);
  const code = slot ? slot.code : machine.code;
  const ins = slot ? slot.ins : machine.next;
  // Screen readers get each instruction in step by step, not in the animation.
  $('.auda__status').setAttribute('aria-live', isPlaying() ? 'off' : 'polite');
  $('.auda__source').textContent = pointAt(code.src, ins.pos);
  $('.auda__label').textContent = cpu ? s.now_label : s.next_label;
  $('.auda__next').textContent = instruction(ins);
  nextButton.hidden = isPlaying();
  nextButton.textContent = cpu ? s.next_cycle : s.next;
  pauseButton.hidden = !cpu;
  pauseButton.textContent = isPlaying() ? s.pause : s.play;
};
const refresh = () => {
  showStepper();
  draw();
  hardware.draw(cpu);
  drawTree();
  atEnd();
};
const advance = (all) => {
  const { src } = machine.code;
  machine.changed.clear();
  try {
    if (all) machine.run(); else machine.step();
    printOutput();
  } catch (e) {
    printOutput();
    machine.halt();
    printError(e, src);
  }
  refresh();
};

// Hardware simulation: one cycle at a time. The memory is drawn when an instruction ends.
const period = () => 1000 / Number(speedBox.value);
const advanceCpu = (more) => {
  const { src } = cpu;
  let ended = false;
  if (cpu.retiring) machine.changed.clear();
  try {
    const end = performance.now() + 3000;
    do {
      cpu.cycle();
      if (cpu.retiring) ended = true;
      if (cpu.cycles % 1024 === 0 && performance.now() > end) machine.fail('timeLimit', { n: 3 });
    } while (!cpu.done && more());
    if (ended) printOutput();
  } catch (e) {
    ended = true;
    // Stopped in the middle of an instruction, the cache may not have all it wrote.
    if (!cpu.retiring) cache.clear();
    cpu.done = true;
    printOutput();
    machine.halt();
    printError(e, src);
  }
  if (cpu.done) clearTimeout(timer);
  showStepper();
  if (ended) draw(); else markCache();
  hardware.draw(cpu);
  drawTree();
  if (ended) atEnd();
};
const play = () => {
  clearTimeout(timer);
  if (!isPlaying()) return;
  timer = setTimeout(() => {
    advanceCpu(() => false);
    if (!isRunning()) input.focus({ preventScroll: true });
    play();
  }, period());
};
const plugCpu = () => {
  cpu = new Cpu(machine, cache);
  cpu.src = machine.code.src;
};
// Takes the processor away between two instructions. The machine goes on from there.
const unplugCpu = () => {
  clearTimeout(timer);
  if (!cpu) return;
  if (cpu.execute && !cpu.retiring) advanceCpu(() => !cpu.retiring);
  cpu = null;
  cache.clear();
};

const start = (src) => {
  cpu = null;
  try {
    machine.load(src);
  } catch (e) {
    printError(e, src);
    return;
  }
  shown = 0;
  lastCode = machine.code;
  if (hardwareBox.checked) plugCpu(); else cache.clear();
  if (!cpu && !stepBox.checked) {
    advance(true);
    return;
  }
  refresh();
  play();
};
const stop = () => {
  clearTimeout(timer);
  if (cpu) cpu.done = true;
  cache.clear();
  machine.halt();
  machine.changed.clear();
  print(s.stopped, 'terminal__hint');
  refresh();
};

stepBox.addEventListener('change', () => {
  if (!isRunning()) return;
  showStepper();
  play();
});
const toggleHardware = () => {
  dialog.classList.toggle('auda--hardware', hardwareBox.checked);
  const running = isRunning();
  if (hardwareBox.checked) {
    if (running) plugCpu();
    // Where the panels share one scroll, the hardware comes into view.
    $('.hw').scrollIntoView({ block: 'start' });
  } else {
    unplugCpu();
    if (running && machine.running && !stepBox.checked) {
      advance(true);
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

// ----- state -----
const saveState = () => {
  // An instruction in the middle ends first: the state is always between two instructions.
  if (cpu && !cpu.done && cpu.execute && !cpu.retiring) advanceCpu(() => !cpu.retiring);
  const url = URL.createObjectURL(new Blob([save(machine)], { type: 'application/json' }));
  const link = document.createElement('a');
  link.href = url;
  link.download = 'auda-state.json';
  dialog.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10000);
  print(s.saved, 'terminal__hint');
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
  clearTimeout(timer);
  cpu = null;
  cache.clear();
  machine = next;
  lastCode = machine.main;
  shown = 0;
  openFunctions.clear();
  if (machine.running) {
    // A line that was running comes back paused.
    stepBox.checked = true;
    if (hardwareBox.checked) plugCpu();
  }
  print(s.loaded, 'terminal__hint');
  refresh();
};
const pickState = () => {
  // The animation waits while the person chooses the file.
  if (isPlaying()) {
    stepBox.checked = true;
    clearTimeout(timer);
    showStepper();
  }
  fileInput.click();
};
$('[data-auda="save"]').addEventListener('click', saveState);
$('[data-auda="load"]').addEventListener('click', pickState);
fileInput.addEventListener('change', async () => {
  const [file] = fileInput.files;
  if (file) await loadState(file);
  fileInput.value = '';
});

const commands = {
  help: printHelp,
  step: () => {
    stepBox.checked = !stepBox.checked;
    print(stepBox.checked ? s.step_on : s.step_off, 'terminal__hint');
  },
  hardware: () => {
    hardwareBox.checked = !hardwareBox.checked;
    toggleHardware();
    print(hardwareBox.checked ? s.hardware_on : s.hardware_off, 'terminal__hint');
  },
  save: saveState,
  load: pickState,
  reset: () => {
    cpu = null;
    cache.clear();
    machine.reset();
    lastCode = null;
    openFunctions.clear();
    print(s.reset_done, 'terminal__hint');
    refresh();
  },
  clear: () => log.replaceChildren(),
  exit: () => dialog.close(),
};

form.addEventListener('submit', (e) => {
  e.preventDefault();
  const line = input.value.trim();
  if (isRunning()) {
    // While stepping, an empty Enter runs the next instruction, or the next cycle of the hardware.
    if (line === '') {
      if (cpu && !isPlaying()) advanceCpu(() => false);
      else if (!cpu) advance(false);
    }
    else if (line === 'exit') { input.value = ''; dialog.close(); }
    else { print(s.busy, 'terminal__error'); atEnd(); }
    return;
  }
  input.value = '';
  if (!line) return;
  history.push(line);
  historyPos = history.length;
  print('> ' + line, 'terminal__echo');
  if (Object.hasOwn(commands, line)) commands[line]();
  else start(line);
  atEnd();
});
input.addEventListener('keydown', (e) => {
  if (e.key !== 'ArrowUp' && e.key !== 'ArrowDown') return;
  e.preventDefault();
  historyPos = Math.max(0, Math.min(history.length, historyPos + (e.key === 'ArrowUp' ? -1 : 1)));
  input.value = history[historyPos] ?? '';
  input.setSelectionRange(input.value.length, input.value.length);
});
stepper.addEventListener('click', (e) => {
  const action = e.target.closest('[data-auda]')?.dataset.auda;
  if (!action || !isRunning()) return;
  if (action === 'stop') stop();
  else if (action === 'pause') {
    stepBox.checked = !stepBox.checked;
    showStepper();
    play();
  } else if (cpu) {
    clearTimeout(timer);
    advanceCpu(() => action === 'finish');
  } else advance(action === 'finish');
  // The buttons hide at the end, so the cursor goes back to the input.
  if (!isRunning()) input.focus({ preventScroll: true });
});
$('.auda__console').addEventListener('click', (e) => {
  if (!e.target.closest('button, label, input') && String(getSelection()) === '') input.focus({ preventScroll: true });
});
$('.auda__close').addEventListener('click', () => dialog.close());
dialog.addEventListener('close', () => {
  if (isRunning()) stop();
  document.documentElement.classList.remove('auda-open');
  onClose();
});

print(s.intro);
hardware.speed(period());
refresh();

export const open = (whenClosed) => {
  onClose = whenClosed;
  document.documentElement.classList.add('auda-open');
  dialog.showModal();
  input.focus({ preventScroll: true });
};
