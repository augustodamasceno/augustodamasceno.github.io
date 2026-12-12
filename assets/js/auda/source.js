/*
  Auda Source

  Copyright (c) 2026, Augusto Damasceno.
  All rights reserved.

  SPDX-License-Identifier: BSD-2-Clause
*/
/* Auda code panel: the way of a line from text to the processor, one stage at a time. The tree is below. */
import { assemble, JUMPS } from './assembler.js';
import { AudaError, compare, tokenize } from './compiler.js';
import { codeAddr } from './cpu.js';
import { button, el, table } from './dom.js';
import { LAYOUT, PROGRAM_START } from './machine.js';
import { analyze } from './names.js';
import { count, lineOf } from './nodes.js';
import { createTabs } from './tabs.js';

const LIMIT = 400;
const STAGES = ['text', 'tokens', 'tree', 'names', 'optimizer', 'instructions', 'bytes', 'memory', 'cpu'];
const TABLES = ['numbers', 'texts', 'names'];
// The stack of the browser has a limit, and very long expressions pass it.
const attempt = (work, otherwise) => {
  try {
    return work();
  } catch (e) {
    if (e instanceof RangeError || e instanceof AudaError) return otherwise;
    throw e;
  }
};
const hex2 = (n) => n.toString(16).toUpperCase().padStart(2, '0');

// `getWorld` has the machine, `optimized` says if the optimizer is on and `setOptimized` changes it.
// `showBits` opens the bits of an address and `openHardware` the hardware. `changed` is called when the stage changes.
export const createSource = (root, { s, fill, hex, instruction, getWorld, optimized, setOptimized, showBits, openHardware, changed }) => {
  const t = s.source;
  const strip = el('div', { class: 'stages', role: 'tablist', 'aria-label': t.title });
  const empty = el('p', { class: 'lab__note', text: s.ast.empty });
  const panels = {};
  const counts = {};
  for (const [i, name] of STAGES.entries()) {
    counts[name] = el('span', { class: 'stages__count' });
    strip.append(el('button', { type: 'button', class: 'stages__tab', role: 'tab', id: `auda-stage-${name}`, 'data-tab': name, 'aria-controls': `auda-stage-panel-${name}`, 'aria-selected': String(i === 0), tabindex: i ? '-1' : '0' },
      el('span', { text: t.stages[name] }), ' ', counts[name]));
    panels[name] = el('section', { class: 'stage', role: 'tabpanel', id: `auda-stage-panel-${name}`, 'aria-labelledby': `auda-stage-${name}`, hidden: i > 0 });
  }
  const body = el('div', {}, strip, ...STAGES.map((name) => panels[name]));
  root.append(el('h3', { text: t.title }), empty, body);

  let drawn;                   // the codes on the screen
  let facts = null;            // what is known of them
  let built = new Set();       // stages already made
  let last = [null, {}];
  const marks = {};            // stage -> what changes in it at each step
  const note = (name) => el('p', { class: 'lab__note', text: t.notes[name] });
  const more = (n) => (n > LIMIT ? [el('p', { class: 'lab__note', text: fill(s.more_items, { n: n - LIMIT }) })] : []);
  const inView = (list, row) => {
    if (row.offsetTop < list.scrollTop || row.offsetTop > list.scrollTop + list.clientHeight - 24) list.scrollTop = row.offsetTop - list.clientHeight / 2;
  };
  const stageOf = (ins, stages) => ['execute', 'decode', 'fetch'].find((k) => stages[k] === ins);

  // ----- stages -----
  const build = {
    text: (unit) => {
      const lines = unit[0].src.split('\n');
      const rows = lines.slice(0, LIMIT).map((line) => el('li', { text: line || ' ' }));
      const list = el('ol', { class: 'code__text', tabindex: '0', 'aria-label': t.stages.text }, ...rows);
      marks.text = (now) => {
        const at = now ? lineOf(now.src, now.ins.pos) - 1 : -1;
        rows.forEach((li, i) => li.classList.toggle('hw__row--execute', i === at));
        if (rows[at]) inView(list, rows[at]);
      };
      return [note('text'), list, ...more(lines.length)];
    },
    tokens: (unit) => {
      const { src } = unit[0];
      const chips = facts.tokens.slice(0, LIMIT).map((x) => {
        const value = x.kind === 'str' ? JSON.stringify(x.value) : x.kind === 'num' ? x.text : src[x.pos] === '\n' ? '↵' : String(x.value);
        return { pos: x.pos, node: el('span', { class: `token token--${x.kind}`, title: t.kinds[x.kind], text: value }) };
      });
      const kinds = Object.keys(t.kinds).map((k) => [k, facts.tokens.filter((x) => x.kind === k).length]).filter(([, n]) => n);
      marks.tokens = (now) => chips.forEach((c) => c.node.classList.toggle('token--on', Boolean(now) && c.pos === now.ins.pos));
      return [note('tokens'),
        el('ul', { class: 'stage__legend' }, ...kinds.map(([k, n]) => el('li', {}, el('span', { class: `token token--${k}`, text: String(n) }), ` ${t.kinds[k]}`))),
        el('div', { class: 'code__tokens' }, ...chips.map((c) => c.node)), ...more(facts.tokens.length)];
    },
    tree: () => [note('tree')],
    names: () => {
      const { scopes, warnings } = facts.analysis;
      const where = (n) => {
        if (n.slot !== null) return n.slot ? `FP - ${8 * n.slot}` : 'FP';
        return t.where[n.kind];
      };
      const src = last[0].unit[0].src;
      return [note('names'),
        ...(warnings.length ? [el('ul', { class: 'stage__warnings' }, ...warnings.slice(0, 20).map((w) => el('li', { text: fill(t.warning, { line: lineOf(src, w.pos), need: s.types[w.need], got: s.types[w.got] }) })))] : [el('p', { class: 'lab__note', text: t.no_warnings })]),
        ...scopes.flatMap((scope) => [el('h4', { text: scope.name }),
          scope.names.length ? el('div', { class: 'lab__scroll' }, table(`${t.stages.names} ${scope.name}`, [t.name, t.kind, t.place, t.lines],
            scope.names.map((n) => [el('span', { class: `name--${n.kind}`, text: n.name }), s.ast.notes[n.kind], where(n), [...n.lines].sort((a, b) => a - b).join(', ')]))) : el('p', { class: 'lab__note', text: t.no_names })])];
    },
    optimizer: (unit) => {
      const { before, after, changes } = facts.compared;
      const box = el('input', { type: 'checkbox', checked: optimized(), onchange: (e) => setOptimized(e.target.checked) });
      const ran = el('p', { class: 'lab__note', text: unit[0].optimized ? t.ran_with : t.ran_without });
      const list = (code) => el('ol', { class: 'code__list' }, ...code.ins.slice(0, LIMIT).map((ins, i) => el('li', { text: `${i} ${instruction(ins)}` })));
      const pairs = before.unit.map((code, i) => [code, after.unit[i]]).filter(([a, b]) => b && a.ins.length !== b.ins.length);
      marks.optimizer = () => { box.checked = optimized(); };
      return [note('optimizer'),
        el('div', { class: 'lab__row' }, el('label', { class: 'check' }, box, ` ${t.use_optimizer}`)), ran,
        changes.length
          ? el('ul', { class: 'stage__changes' }, ...changes.slice(0, 50).map((c) => el('li', { text: fill(t.changes[c.kind], { line: lineOf(before.src, c.pos), before: c.before, after: c.after }) })))
          : el('p', { class: 'lab__note', text: t.no_changes }),
        ...pairs.flatMap(([a, b]) => [el('h4', { text: fill(t.shorter, { name: a.name, before: a.ins.length, after: b.ins.length }) }),
          el('div', { class: 'stage__pair' }, el('div', {}, el('p', { class: 'lab__note', text: t.before }), list(a)), el('div', {}, el('p', { class: 'lab__note', text: t.after }), list(b)))])];
    },
    instructions: (unit) => {
      const lists = unit.map((code) => ({ code, list: el('ol', { class: 'code__list', tabindex: '0', 'aria-label': `${t.stages.instructions} ${code.name}` }) }));
      for (const x of lists) {
        x.rows = x.code.ins.slice(0, LIMIT).map(() => el('li'));
        x.list.append(...x.rows);
      }
      marks.instructions = (now, stages) => {
        for (const { code, list, rows } of lists) {
          rows.forEach((li, i) => {
            const ins = code.ins[i];
            const at = stageOf(ins, stages);
            const line = `${hex(codeAddr(code, i))} ${instruction(ins)}`;
            if (li.textContent !== line) li.textContent = line;
            li.className = at ? `hw__row--${at}` : '';
            if (at === 'execute') inView(list, li);
          });
        }
      };
      return [note('instructions'), ...lists.flatMap(({ code, list }) => [el('h4', { text: code.name }), list, ...more(code.ins.length)])];
    },
    bytes: (unit) => {
      const lists = unit.map((code) => ({ code, list: el('ol', { class: 'code__list bytes', tabindex: '0', 'aria-label': `${t.stages.bytes} ${code.name}` }) }));
      for (const x of lists) {
        x.where = el('p', { class: 'bytes__labels' });
        x.rows = x.code.ins.slice(0, LIMIT).map(() => ({ li: el('li'), text: null }));
        x.list.append(...x.rows.map((r) => r.li));
      }
      const sizes = el('div');
      let shown;
      marks.bytes = (now, stages) => {
        const object = assemble(unit);
        lists.forEach(({ code, list, rows, where }, n) => {
          const { labels, rows: lines } = object.codes[n];
          const found = [...labels].map(([ip, label]) => `${label} = ${hex(codeAddr(code, ip))}`).join(', ');
          if (where.textContent !== found) where.textContent = found;
          rows.forEach((r, i) => {
            const { ins, bytes, label, target } = lines[i];
            const addr = hex(codeAddr(code, i));
            const asm = JUMPS.has(ins.op) ? `${ins.op} ${labels.get(target)}` : instruction(ins);
            const text = `${label ?? ''} ${addr} ${[...bytes].join()} ${asm}`;
            const at = stageOf(ins, stages);
            if (text !== r.text) {
              r.text = text;
              const part = (from, to, name) => el('span', { class: `bytes__${name}`, text: [...bytes.slice(from, to)].map(hex2).join(' ') });
              r.li.replaceChildren(el('span', { class: 'bytes__label', text: label ? `${label} ` : '' }), el('span', { class: 'bytes__addr', text: `${addr} ` }),
                el('span', { class: 'bytes__hex' }, part(0, 1, 'op'), ' ', part(1, 2, 'small'), ' ', part(2, 4, 'spare'), ' ', part(4, 8, 'operand'), ' '), el('span', { class: 'bytes__asm', text: asm }));
            }
            r.li.className = at ? `hw__row--${at}` : '';
            if (at === 'execute') inView(list, r.li);
          });
        });
        const all = TABLES.map((k) => object.tables[k].map(String).join('\n')).join('\n\n');
        if (all === shown) return;
        shown = all;
        sizes.replaceChildren(...TABLES.filter((k) => object.tables[k].length).flatMap((k) => [el('h4', { text: t.tables[k] }),
          el('ol', { class: 'code__list', start: '0' }, ...object.tables[k].slice(0, LIMIT).map((v, i) => el('li', { text: `${i} ${k === 'texts' ? JSON.stringify(v) : Object.is(v, -0) ? '-0' : v}` })))]));
      };
      return [note('bytes'),
        el('ul', { class: 'stage__legend' }, ...['op', 'small', 'spare', 'operand'].map((k) => el('li', {}, el('span', { class: `bytes__${k}`, text: t.parts[k].bytes }), ` ${t.parts[k].text}`))),
        ...lists.flatMap(({ code, list, where }) => [el('h4', { text: `${code.name}, ${fill(t.size, { n: 8 * code.ins.length })}` }), list, ...more(code.ins.length), where]), sizes];
    },
    memory: (unit) => {
      const map = el('div', { class: 'lab__scroll' });
      const pieces = el('div', { class: 'lab__scroll' });
      let shown;
      const isSafe = (m, code) => code.addr !== undefined && [...m.codes.values()].includes(code);
      marks.memory = () => {
        const m = getWorld().machine;
        const main = unit[0];
        const end = PROGRAM_START + 8 * main.ins.length;
        const static_ = LAYOUT.static.cells * 8;
        const areas = [
          [t.program, PROGRAM_START, end - 1, 8 * main.ins.length],
          [s.stack, LAYOUT.stack.start, LAYOUT.stack.start + LAYOUT.stack.cells * 8 - 1, 8 * [m, ...m.others].reduce((n, x) => n + x.stack.length, 0)],
          [s.heap, LAYOUT.heap.start, LAYOUT.heap.start + LAYOUT.heap.cells * 8 - 1, 8 * [...m.blocks.values()].reduce((n, b) => n + b.cells, 0)],
          [s.io, LAYOUT.io.start, LAYOUT.io.start + LAYOUT.io.cells * 8 - 1, 8 * LAYOUT.io.cells],
          [s.static, LAYOUT.static.start, LAYOUT.static.start + static_ - 1, 8 * m.static.length],
        ];
        const texts = [...new Set(unit.flatMap((c) => c.ins.filter((i) => i.op === 'TEXT').map((i) => i.arg)))];
        const globals = [...new Set(unit.flatMap((c) => c.ins.filter((i) => i.op === 'STORE').map((i) => i.arg)))];
        const list = [
          { what: t.entry, addr: PROGRAM_START, size: 8 * main.ins.length, plain: true },
          ...unit.slice(1).map((c) => ({ what: `${s.function} ${c.name}`, addr: isSafe(m, c) ? c.addr - 8 : null, size: 8 * (c.ins.length + 1), when: 'DEF' })),
          ...texts.map((x) => ({ what: `${s.constant} ${JSON.stringify(x.length > 20 ? `${x.slice(0, 19)}…` : x)}`, addr: m.literals.get(x) ?? null, size: 8 * m.textCells(x).length, when: 'TEXT' })),
          ...globals.map((x) => ({ what: `${s.variable} ${x}`, addr: m.globals.has(x) ? m.staticAddr(m.globals.get(x)) : null, size: 8, when: 'STORE' })),
        ];
        const text = JSON.stringify([areas, list]);
        if (text === shown) return;
        shown = text;
        const held = pieces.contains(document.activeElement) ? document.activeElement.dataset.at : null;
        map.replaceChildren(table(t.map, [t.area, t.from, t.to, t.used], areas.map(([name, from, to, used]) => [name, hex(from), hex(to), String(used)])));
        pieces.replaceChildren(table(t.pieces, [s.address, t.piece, 'bytes'], list.slice(0, LIMIT).map((x) => {
          const link = x.addr !== null && !x.plain ? button(hex(x.addr), () => showBits(x.addr), 'mem__addr') : x.addr !== null ? hex(x.addr) : el('span', { class: 'stage__wait', text: fill(t.waits, { op: x.when }) });
          if (link instanceof HTMLButtonElement) link.dataset.at = x.addr;
          return { className: x.plain ? 'lab__mine' : '', cells: [link, x.what, String(x.size)] };
        })));
        if (held) pieces.querySelector(`[data-at="${held}"]`)?.focus({ preventScroll: true });
      };
      return [note('memory'), el('h4', { text: t.pieces }), pieces, el('h4', { text: t.map }), map];
    },
    cpu: () => {
      const rows = {};
      const list = el('dl', { class: 'stage__cpu' }, ...['entry', 'state', 'pc', 'ins', 'steps'].map((k) => {
        rows[k] = el('dd');
        return el('div', {}, el('dt', { text: t.cpu[k] }), rows[k]);
      }));
      const set = (k, text) => { if (rows[k].textContent !== text) rows[k].textContent = text; };
      marks.cpu = (now) => {
        const { machine: m, cpu } = getWorld();
        set('entry', hex(PROGRAM_START));
        set('state', now ? t.running : t.ended);
        set('pc', cpu ? hex(cpu.regs.PC) : now ? hex(codeAddr(now.code, now.code.ins.indexOf(now.ins))) : '·');
        set('ins', now ? instruction(now.ins) : '·');
        set('steps', String(m.ran));
      };
      return [note('cpu'), list, button(t.open_hardware, openHardware)];
    },
  };

  const tabs = createTabs(strip, () => {
    draw(...last);
    changed();
  });
  // What the stages need, when the line changes.
  const learn = (unit) => {
    const { src, tree } = unit[0];
    const whole = tree.old ?? tree;
    const same = { unit, ins: [], src };
    facts = {
      tokens: tokenize(src).filter((x) => x.kind !== 'end'),
      analysis: attempt(() => analyze(whole, src), { scopes: [], notes: new Map(), warnings: [] }),
      compared: attempt(() => compare(src), { before: same, after: same, changes: [] }),
    };
    const names = facts.analysis.scopes.reduce((n, x) => n + x.names.length, 0);
    const size = unit.reduce((n, c) => n + c.ins.length, 0);
    const numbers = { text: src.length, tokens: facts.tokens.length, tree: attempt(() => count(whole), '·'), names, optimizer: facts.compared.changes.length, instructions: size, bytes: 8 * size };
    for (const [k, n] of Object.entries(numbers)) counts[k].textContent = String(n);
    counts.memory.textContent = hex(PROGRAM_START);
  };
  // `stages` has the instruction in each stage of the pipeline.
  const draw = (code, stages = {}) => {
    last = [code, stages];
    empty.hidden = Boolean(code);
    body.hidden = !code;
    if (!code) {
      drawn = null;
      return;
    }
    const { unit } = code;
    if (unit !== drawn) {
      // Going back in time makes a copy of the codes, and the tree stays the same one.
      if (!facts || facts.tree !== unit[0].tree) {
        learn(unit);
        facts.tree = unit[0].tree;
      }
      drawn = unit;
      built = new Set();
    }
    const stage = tabs.active;
    if (!built.has(stage)) {
      delete marks[stage];
      panels[stage].replaceChildren(...build[stage](unit));
      built.add(stage);
    }
    const ins = stages.execute;
    const now = ins && code.ins.includes(ins) ? { ins, code, src: code.src } : null;
    marks[stage]?.(now, stages);
    counts.cpu.textContent = String(getWorld().machine.ran);
    strip.classList.toggle('stages--optimized', optimized());
  };
  return {
    draw,
    // How the tree is drawn in this stage.
    get treeView() {
      const at = STAGES.indexOf(tabs.active);
      return { whole: at < STAGES.indexOf('optimizer'), notes: tabs.active === 'names' && facts ? facts.analysis.notes : null };
    },
    refresh: () => draw(...last),
  };
};
