/*
  Alisti Command Line

  Copyright (c) 2026, Augusto Damasceno.
  All rights reserved.

  SPDX-License-Identifier: BSD-2-Clause
*/
/* Runs Alisti in a Web Worker, so a long loop does not freeze the page and Stop can end it. The worker holds the
   workspace; the page shows what happens.
   The page posts { type: 'init', scripts, errors } with the addresses of alisti/src/ and the texts of the errors, { type: 'run', id, source, map, figures, palette } for a line
   or a script, with the color map of the current plot, the figures that are open and the palette of the page, and { type: 'restore', vars } to put variables back after Stop.
   The worker posts { type: 'events', events, memory, changed } at most every 100 ms and at the end of each run, then
   { type: 'done', id, ok }. Events: { e: 'stmt', text, line, r } after a statement, { e: 'cmd', text, line } for a
   command of the page, { e: 'clear', names, missing } and { e: 'error', code, pos, text, count, line, at }.
   figure, close, clf, hold, drawnow and pause are statements of the engine, not commands: they come as 'stmt'. */
'use strict';
let ws = null;
// Commands of the page, as MATLAB's: they run as they are, not through the engine.
const COMMAND = /^\s*(clc|(help|doc)(\s+[A-Za-z][A-Za-z0-9_]*)?|clear(\s+[A-Za-z_][A-Za-z0-9_]*)*|clearvars(\s+-except)?(\s+[A-Za-z_][A-Za-z0-9_]*)*|format(\s+(short|long|compact|loose))?|who|whos|load(\s+\S+)?|save(\s+[\w.-]+(\s+[A-Za-z_][A-Za-z0-9_]*)*)?)\s*;?\s*(%.*)?$/;
// After clear, these words empty the memory, and those clear things Alisti does not have, as MATLAB R2026b. A variable
// with one of these names comes first: after variables = 1, clear variables deletes that variable and nothing else.
const CLEAR_ALL = ['all', 'variables', 'classes'];
const CLEAR_NONE = ['functions', 'global', 'import', 'java', 'mex'];
const isCommand = (text) => COMMAND.test(text);
let events = [];
let dirty = false;
// The names set since the last message, for the page to mark them in Memory.
let changed = new Set();
let last = 0;
// A message goes each 100 ms of a run, or less often when the memory is large: the time between two of them is 10
// times what the last one took to make, up to 2 s, so sending takes about a tenth of the run.
const FLUSH_MS = 100;
let wait = FLUSH_MS;
// The names the page has a copy of. Their values travel again only when a statement sets them.
let known = new Set();

const pack = (v) => Alisti.matrix.pack(v);
// What engine.execute gave, as plain data.
const packResult = (r) => {
  const out = { ...r };
  if ('value' in r) out.value = pack(r.value);
  if ('disp' in r) out.disp = pack(r.disp);
  if (r.map) out.map = pack(r.map);
  if (r.outputs) out.outputs = r.outputs.map((o) => ({ name: o.name, value: pack(o.value) }));
  return out;
};
const memory = () => {
  const set = ws.touched();
  for (const name of known) if (!ws.has(name)) known.delete(name);
  const rows = ws.list(new Set([...set, ...ws.list(new Set()).map((v) => v.name).filter((name) => !known.has(name))]));
  for (const v of rows) known.add(v.name);
  return {
    // A cell or a struct also has parts, the values inside it. A row with same has no value: the page keeps its own.
    vars: rows.map((v) => (v.same ? v : { ...v, value: pack(v.value), ...(v.parts && { parts: v.parts.map((p) => ({ ...p, value: pack(p.value) })) }) })),
    used: ws.used(),
    size: ws.size(),
  };
};
const flush = () => {
  const from = performance.now();
  self.postMessage({ type: 'events', events, memory: dirty ? memory() : null, changed: [...changed] });
  events = [];
  dirty = false;
  changed = new Set();
  last = performance.now();
  wait = Math.min(2000, Math.max(FLUSH_MS, 10 * (last - from)));
};
const tick = () => { if (performance.now() - last > wait) flush(); };

// What the solves of a statement noted, as the dependent columns of A \ b, where MATLAB warns. A run sends 20 at most.
let notes = 0;
const noted = () => {
  const list = Alisti.numeric.takeNotes();
  if (!list.length || notes >= 20) return;
  notes += list.length;
  events.push({ e: 'note', notes: list });
};

const hooks = {
  // The text of eval may hold a command of the page, such as clear x.
  isCommand,
  // A quiet assignment shows nothing, so only its name goes, with the memory: a loop of a million steps stays light.
  statement: (node, r) => {
    noted();
    if (r.outputs) r.outputs.forEach((o) => changed.add(o.name));
    else if (r.name) changed.add(r.name);
    dirty = true;
    if (r.none || (r.quiet && ('value' in r || r.outputs))) return;
    events.push({ e: 'stmt', text: node.text, line: node.line, r: packResult(r) });
  },
  // clear changes the workspace here. The other commands change only the page. w is the workspace where the command
  // stands: inside a function clear, who, whos and save see the variables of that function, as in MATLAB.
  command: (node, w = ws) => {
    const words = Alisti.syntax.uncomment(node.text).trim().replace(/;$/, '').trim().split(/\s+/);
    if (words[0] === 'clear' || words[0] === 'clearvars') {
      let names = words.slice(1);
      let all = !names.length;
      if (words[0] === 'clear' && names.length === 1 && !w.has(names[0]) && (CLEAR_ALL.includes(names[0]) || CLEAR_NONE.includes(names[0]))) {
        all = CLEAR_ALL.includes(names[0]);
        if (!all) return;
        names = [];
      }
      // clearvars -except a b keeps a and b and deletes the rest.
      if (names[0] === '-except') names = w.list().map((v) => v.name).filter((name) => !names.includes(name));
      if (all) w.clear();
      const missing = names.filter((name) => !w.remove(name));
      events.push({ e: 'clear', names: names.filter((n) => !missing.includes(n)), missing, all });
      dirty = true;
      return;
    }
    if (words[0] === 'who' || words[0] === 'whos') {
      events.push({ e: words[0], vars: w.list().map(Alisti.workspace.whos) });
      return;
    }
    // save writes each variable as MATLAB code that gives it back: a script, which also runs in MATLAB.
    if (words[0] === 'save') {
      const file = words[1] ? (/\.alt$/i.test(words[1]) ? words[1] : `${words[1]}.alt`) : 'workspace.alt';
      const asked = words.slice(2);
      const vars = w.list().filter((v) => !asked.length || asked.includes(v.name));
      // A name that is not in memory stops save, with no file, as MATLAB.
      const missing = asked.filter((n) => !w.has(n));
      if (missing.length) throw new Alisti.AlistiError('savemissing', 0, missing.join(', '), 0);
      const lines = vars.map((v) => `${v.name} = ${Alisti.text.source(v.value)};`);
      events.push({ e: 'save', file, n: vars.length, text: `% Variables saved by Alisti. Run this script to get them back.\n${lines.join('\n')}\n` });
      return;
    }
    events.push({ e: 'cmd', text: words.join(' '), line: node.line });
  },
  tick,
};

const run = ({ id, source, map, figures, palette }) => {
  let ok = true;
  notes = 0;
  Alisti.numeric.takeNotes();
  Alisti.engine.setMap(ws, map ? Alisti.matrix.unpack(map) : null);
  if (figures) Alisti.engine.figures(ws).sync(figures);
  Alisti.figure.paint(palette);
  last = performance.now();
  try {
    Alisti.program.run(Alisti.program.parse(source, isCommand), ws, hooks);
  } catch (e) {
    ok = false;
    noted();
    // A JavaScript error is a bug of Alisti: it is told as one, and the page goes on.
    if (e instanceof Alisti.AlistiError) events.push({ e: 'error', code: e.code, pos: e.pos, text: e.text, count: e.count, line: e.line, at: e.at });
    else events.push({ e: 'error', code: 'internal', pos: 0, text: String(e && e.message), count: 0, line: e && e.line, at: 0 });
  }
  // The page is told that the run ended even when the last message cannot be made, as with a value that cannot travel.
  try {
    flush();
  } catch (e) {
    ok = false;
    self.postMessage({ type: 'events', events: [{ e: 'error', code: 'internal', pos: 0, text: String(e && e.message), count: 0, at: 0 }], memory: null, changed: [] });
    events = [];
    // What that message had did not arrive: the next one takes every variable.
    known = new Set();
    dirty = true;
  }
  self.postMessage({ type: 'done', id, ok });
};

self.onmessage = ({ data }) => {
  if (data.type === 'init') {
    importScripts(...data.scripts);
    Alisti.language.texts.errors = data.errors;
    ws = Alisti.workspace.create();
  } else if (data.type === 'restore') {
    for (const [name, value] of data.vars) ws.set(name, Alisti.matrix.unpack(value));
    dirty = true;
    flush();
  } else if (data.type === 'run') {
    run(data);
  }
};
