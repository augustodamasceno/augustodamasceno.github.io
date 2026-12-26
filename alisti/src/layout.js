/*
  Alisti Layout

  Copyright (c) 2026, Augusto Damasceno.
  All rights reserved.

  SPDX-License-Identifier: BSD-2-Clause
*/
/* The layout of the page, as plain data with no DOM: where each panel is, which ones are hidden and how the room is
 * shared. The page (assets/js/pages/alisti-screen.js) draws it and calls these functions when the user moves, hides
 * or shows a panel.
 * A panel has a key: cmd (the command line), memory, editor, doc, or plot:N for Plot N.
 * A state is { v: 2, tree, hidden }. The tree is null, a group or a split.
 *   group: { tabs: [keys], on: the key in front or null, plots: true in the one group where new plots open }
 *   split: { dir: 'row' (side by side) or 'col' (stacked), sizes: [whole numbers], kids: [groups and splits] }
 * A size is a share: a kid takes its size over the sum of the sizes. They are whole numbers, so every result is exact
 * and the same in any language. hidden lists { key, mates, at }: the tabs the panel had beside it and its place among
 * them, so it goes back there when shown again.
 * Every function gives a new state and leaves its input as it was. A tree that comes out has no empty group (but the
 * one for plots), no split with one kid and no split inside a split of the same direction.
 * Tests: the layout battery, against a second implementation in Python (tests/layout_ref.py). */
(function (A) {
  'use strict';
  const FIXED = ['cmd', 'memory', 'editor', 'doc'];
  const MAX_GROUPS = 9;
  const MAX_DEPTH = 6;
  const MAX_TABS = 64;
  const SIZE_MAX = 100000;
  // An edge of a group or of the whole layout: the direction of the split, and whether the new group comes after.
  const EDGES = { left: ['row', false], right: ['row', true], top: ['col', false], bottom: ['col', true] };
  const PRESETS = ['default', 'editor', 'plots', 'three'];

  const isPlot = (key) => typeof key === 'string' && /^plot:[1-9][0-9]{0,3}$/.test(key);
  const plotKey = (n) => `plot:${n}`;
  const plotN = (key) => Number(key.slice(5));
  const isKey = (key) => FIXED.includes(key) || isPlot(key);
  const isLeaf = (node) => Array.isArray(node.tabs);
  const add = (a, b) => a + b;
  // a / b rounded down, exact for whole numbers below 2^53.
  const div = (a, b) => (a - (a % b)) / b;
  const gcd = (a, b) => { while (b) [a, b] = [b, a % b]; return a; };
  const leaf = (tabs, on, plots) => ({ tabs, on, ...(plots && { plots: true }) });
  const copy = (node) => (node === null ? null
    : isLeaf(node) ? leaf([...node.tabs], node.on, node.plots)
      : { dir: node.dir, sizes: [...node.sizes], kids: node.kids.map(copy) });
  // The groups, left to right and top to bottom.
  const leaves = (node, out = []) => {
    if (node === null) return out;
    if (isLeaf(node)) out.push(node);
    else for (const k of node.kids) leaves(k, out);
    return out;
  };
  const keys = (node) => leaves(node).flatMap((l) => l.tabs);

  // Sizes with no common factor. Past SIZE_MAX they become shares of 10000, each 1 or more.
  const tidy = (sizes) => {
    const g = sizes.reduce(gcd);
    const out = sizes.map((s) => div(s, g));
    if (Math.max(...out) <= SIZE_MAX) return out;
    const sum = out.reduce(add, 0);
    return out.map((s) => Math.max(1, div(2 * s * 10000 + sum, 2 * sum)));
  };

  const norm = (node) => {
    if (node === null) return null;
    if (isLeaf(node)) {
      if (!node.tabs.length && !node.plots) return null;
      return leaf([...node.tabs], node.tabs.includes(node.on) ? node.on : node.tabs.length ? node.tabs[0] : null, node.plots);
    }
    const kids = [];
    let sizes = [];
    node.kids.forEach((k, i) => {
      const c = norm(k);
      if (c !== null) { kids.push(c); sizes.push(node.sizes[i]); }
    });
    if (!kids.length) return null;
    if (kids.length === 1) return kids[0];
    sizes = tidy(sizes);
    // A split inside one of the same direction joins it. Its kids share the room it had.
    for (let i = 0; i < kids.length;) {
      const c = kids[i];
      if (isLeaf(c) || c.dir !== node.dir) { i += 1; continue; }
      const sum = c.sizes.reduce(add, 0);
      const w = sizes[i];
      sizes = sizes.map((s) => s * sum);
      sizes.splice(i, 1, ...c.sizes.map((s) => s * w));
      kids.splice(i, 1, ...c.kids);
      sizes = tidy(sizes);
      i += c.kids.length;
    }
    return { dir: node.dir, sizes, kids };
  };
  // A state from a tree that was changed in place. Only the first group for plots keeps that mark.
  const settle = (tree, hidden) => {
    let seen = false;
    for (const l of leaves(tree)) {
      if (!l.plots) continue;
      if (seen) delete l.plots;
      seen = true;
    }
    return { v: 2, tree: norm(tree), hidden };
  };

  const holder = (tree, key) => leaves(tree).find((l) => l.tabs.includes(key)) || null;
  // Takes a tab out of its group. The tab before it comes to the front, as when a plot is closed.
  const pull = (l, key) => {
    const i = l.tabs.indexOf(key);
    l.tabs.splice(i, 1);
    if (l.on === key) l.on = l.tabs.length ? l.tabs[Math.max(0, i - 1)] : null;
  };
  // The parent of a node and its place there, or null for the root.
  const parentOf = (tree, node) => {
    if (tree === null || isLeaf(tree)) return null;
    const i = tree.kids.indexOf(node);
    if (i >= 0) return { parent: tree, i };
    for (const k of tree.kids) {
      const found = parentOf(k, node);
      if (found) return found;
    }
    return null;
  };
  // A new group with one tab at an edge of the whole layout.
  const atRoot = (tree, fresh, edge) => {
    const [dir, after] = EDGES[edge];
    if (tree === null) return fresh;
    if (!isLeaf(tree) && tree.dir === dir) {
      const size = Math.max(1, div(tree.sizes.reduce(add, 0), tree.sizes.length));
      tree.kids.splice(after ? tree.kids.length : 0, 0, fresh);
      tree.sizes.splice(after ? tree.sizes.length : 0, 0, size);
      return tree;
    }
    return { dir, sizes: [1, 1], kids: after ? [tree, fresh] : [fresh, tree] };
  };
  // A new group with one tab at an edge of a group, which gives it half of its room.
  const atGroup = (tree, target, fresh, edge) => {
    const [dir, after] = EDGES[edge];
    const up = parentOf(tree, target);
    if (up && up.parent.dir === dir) {
      const { parent, i } = up;
      const s = parent.sizes[i];
      parent.sizes = parent.sizes.map((x) => x * 2);
      parent.sizes.splice(i, 1, s, s);
      parent.kids.splice(after ? i + 1 : i, 0, fresh);
      return tree;
    }
    const box = { dir, sizes: [1, 1], kids: after ? [target, fresh] : [fresh, target] };
    if (!up) return box;
    up.parent.kids[up.i] = box;
    return tree;
  };

  // Where a tab goes among the tabs of a group: memory, editor and doc in that order, then the plots by number.
  const slot = (tabs, key) => {
    const rank = (k) => (isPlot(k) ? FIXED.length + plotN(k) : FIXED.indexOf(k));
    const i = tabs.findIndex((k) => rank(k) > rank(key));
    return i < 0 ? tabs.length : i;
  };
  // Puts a key that is in no group where its kind goes when nothing says more.
  const home = (tree, hidden, key) => {
    const all = leaves(tree);
    const fresh = leaf([key], key, isPlot(key));
    const join = (l) => { l.tabs.splice(slot(l.tabs, key), 0, key); l.on = key; return settle(tree, hidden); };
    if (!all.length) return settle(fresh, hidden);
    if (isPlot(key)) {
      const l = all.find((x) => x.plots) || all.find((x) => x.tabs.includes('memory')) || all[all.length - 1];
      l.plots = true;
      return join(l);
    }
    const full = all.length >= MAX_GROUPS;
    if (key === 'cmd') return full ? join(all[0]) : settle(atRoot(tree, fresh, 'left'), hidden);
    const l = all.find((x) => x.tabs.some((k) => k !== 'cmd' && FIXED.includes(k))) || all.find((x) => x.plots);
    if (l) return join(l);
    return full ? join(all[all.length - 1]) : settle(atRoot(tree, fresh, 'right'), hidden);
  };

  // Moves a key. where is { group, at } to join a group as its tab number at (the end when left out),
  // { group, edge } to open a new group at an edge of that group, or { edge } for an edge of the whole layout.
  // group counts the groups of the state as it is, from 0. A move that cannot be done gives the state back.
  const place = (state, key, where) => {
    if (!isKey(key) || !where || typeof where !== 'object') return state;
    const tree = copy(state.tree);
    const all = leaves(tree);
    const target = where.group === undefined ? null : (Number.isInteger(where.group) && all[where.group]) || null;
    if (where.group !== undefined && !target) return state;
    const from = holder(tree, key);
    const hidden = state.hidden.filter((h) => h.key !== key);
    if (where.edge === undefined) {
      if (!target) return state;
      let at = Number.isInteger(where.at) ? Math.max(0, Math.min(target.tabs.length, where.at)) : target.tabs.length;
      if (from === target) {
        const i = target.tabs.indexOf(key);
        target.tabs.splice(i, 1);
        if (i < at) at -= 1;
      } else if (from) pull(from, key);
      target.tabs.splice(at, 0, key);
      target.on = key;
      return settle(tree, hidden);
    }
    if (typeof where.edge !== 'string' || !Object.hasOwn(EDGES, where.edge)) return state;
    if (from && from === target && from.tabs.length === 1) return state;
    if (from) pull(from, key);
    const fresh = leaf([key], key, false);
    const out = settle(target ? atGroup(tree, target, fresh, where.edge) : atRoot(tree, fresh, where.edge), hidden);
    return leaves(out.tree).length > MAX_GROUPS ? state : out;
  };
  // Hides a panel, and keeps what was beside it.
  const hide = (state, key) => {
    const tree = copy(state.tree);
    const from = holder(tree, key);
    if (!from) return state;
    const at = from.tabs.indexOf(key);
    pull(from, key);
    return settle(tree, [...state.hidden.filter((h) => h.key !== key), { key, mates: [...from.tabs], at }]);
  };
  // Brings a panel to the front: a hidden one goes back beside a tab it had beside it, a new one goes home.
  const show = (state, key) => {
    if (!isKey(key)) return state;
    const tree = copy(state.tree);
    const now = holder(tree, key);
    if (now) { now.on = key; return settle(tree, state.hidden); }
    const was = state.hidden.find((h) => h.key === key);
    const hidden = state.hidden.filter((h) => h.key !== key);
    for (const mate of was ? was.mates : []) {
      const l = holder(tree, mate);
      if (!l) continue;
      l.tabs.splice(Math.min(was.at, l.tabs.length), 0, key);
      l.on = key;
      return settle(tree, hidden);
    }
    return home(tree, hidden, key);
  };
  // Forgets a panel that was closed.
  const drop = (state, key) => {
    const tree = copy(state.tree);
    const from = holder(tree, key);
    if (from) pull(from, key);
    return settle(tree, state.hidden.filter((h) => h.key !== key));
  };
  // The two sides of the layout change places.
  const swap = (state) => {
    const tree = copy(state.tree);
    if (tree === null || isLeaf(tree)) return state;
    tree.kids.reverse();
    tree.sizes.reverse();
    return settle(tree, state.hidden);
  };
  // New sizes for the split at path, the place of each kid on the way down from the root.
  const resize = (state, path, sizes) => {
    const tree = copy(state.tree);
    let node = tree;
    for (const i of path) {
      if (node === null || isLeaf(node) || !Number.isInteger(i) || !node.kids[i]) return state;
      node = node.kids[i];
    }
    if (node === null || isLeaf(node) || !Array.isArray(sizes) || sizes.length !== node.kids.length) return state;
    if (!sizes.every((s) => Number.isInteger(s) && s >= 1 && s <= SIZE_MAX)) return state;
    node.sizes = [...sizes];
    return settle(tree, state.hidden);
  };

  // A ready arrangement. plots: the keys of the open plots.
  const preset = (name, plots) => {
    const open = [...new Set(plots.filter(isPlot))].sort((a, b) => plotN(a) - plotN(b));
    const front = (tabs) => (open.length ? open[open.length - 1] : tabs[0]);
    const group = (tabs) => leaf([...tabs, ...open], front(tabs), true);
    const one = (key) => leaf([key], key, false);
    const gone = (key) => ({ key, mates: [], at: 0 });
    if (name === 'editor') {
      return settle({ dir: 'row', sizes: [1, 1], kids: [{ dir: 'col', sizes: [13, 7], kids: [one('editor'), one('cmd')] }, group(['memory', 'doc'])] }, []);
    }
    if (name === 'plots') return settle(leaf([...open], open.length ? open[open.length - 1] : null, true), FIXED.map(gone));
    if (name === 'three') {
      return settle({ dir: 'row', sizes: [1, 1, 1], kids: [leaf(['editor', 'doc'], 'editor', false), one('cmd'), group(['memory'])] }, []);
    }
    return settle({ dir: 'row', sizes: [11, 9], kids: [one('cmd'), group(['memory', 'editor', 'doc'])] }, []);
  };

  // Shares the open plots among groups of their own, one plot each. mode: 'row' side by side, 'col' stacked, 'grid'
  // in rows of the same length, 'tabs' back in one group.
  // The tiles take the room that the plots had: the group of the first plot, with the groups around it that hold
  // only plots. So the plots can be shared again, in another way, and keep their room. When the first plot shares
  // its group with other tabs, those tabs stay and the tiles go below them, with two thirds of the room ('tabs' then
  // brings every plot to that group). When the groups would pass the limit, the last tile takes the plots that are
  // left, as tabs. New plots open in the last tile.
  const TILES = ['row', 'col', 'grid', 'tabs'];
  const tile = (state, mode) => {
    if (!TILES.includes(mode)) return state;
    const tree = copy(state.tree);
    const all = leaves(tree);
    const open = all.flatMap((l) => l.tabs.filter(isPlot)).sort((a, b) => plotN(a) - plotN(b));
    if (!open.length) return state;
    const home = all.find((l) => l.tabs.includes(open[0]));
    const was = home.on;
    // Whether every group under a node is for plots alone.
    const only = (node) => leaves(node).every((l) => l.tabs.every(isPlot) && (l.tabs.length > 0 || l.plots === true));
    // The room of the plots: the largest part of the tree around the first plot that holds plots alone, then the
    // kids beside it that do too. { parent, from, to }, { parent: null } for the whole tree, or null.
    let room = null;
    if (only(home)) {
      let node = home;
      let up = parentOf(tree, node);
      while (up && only(up.parent)) { node = up.parent; up = parentOf(tree, node); }
      room = { parent: null };
      if (up) {
        const kids = up.parent.kids;
        let from = up.i;
        let to = up.i;
        while (from > 0 && only(kids[from - 1])) from -= 1;
        while (to < kids.length - 1 && only(kids[to + 1])) to += 1;
        room = { parent: up.parent, from, to };
      }
    }
    for (const l of all) {
      l.tabs = l.tabs.filter((k) => !isPlot(k));
      delete l.plots;
    }
    const front = open.includes(was) ? was : open[open.length - 1];
    let box = null;
    if (mode === 'tabs') {
      if (!room) {
        home.tabs.push(...open);
        home.on = front;
        home.plots = true;
        return settle(tree, state.hidden);
      }
      box = leaf([...open], front, true);
    } else {
      const free = MAX_GROUPS - all.filter((l) => l.tabs.length).length;
      if (free < 1) return state;
      const count = Math.min(open.length, free);
      const tiles = open.slice(0, count).map((k) => leaf([k], k, false));
      tiles[count - 1].tabs.push(...open.slice(count));
      tiles[count - 1].plots = true;
      const line = (dir, kids) => (kids.length === 1 ? kids[0] : { dir, sizes: kids.map(() => 1), kids });
      if (mode === 'grid') {
        let cols = 1;
        while (cols * cols < count) cols += 1;
        const rows = [];
        for (let i = 0; i < count; i += cols) rows.push(line('row', tiles.slice(i, i + cols)));
        box = line('col', rows);
      } else box = line(mode, tiles);
    }
    if (!room) {
      const fresh = { dir: 'col', sizes: [1, 2], kids: [home, box] };
      const up = parentOf(tree, home);
      if (up) up.parent.kids[up.i] = fresh;
      return settle(up ? tree : fresh, state.hidden);
    }
    if (!room.parent) return settle(box, state.hidden);
    const n = room.to - room.from + 1;
    const size = room.parent.sizes.slice(room.from, room.to + 1).reduce(add, 0);
    room.parent.kids.splice(room.from, n, box);
    room.parent.sizes.splice(room.from, n, size);
    return settle(tree, state.hidden);
  };

  // A state from data that came from a file or from the browser, which may hold anything. known: the keys of the
  // panels that exist. Keys that are not known go, a key stays once, and every known key ends in a group or hidden.
  const clean = (raw, known) => {
    const ok = new Set(known.filter(isKey));
    const seen = new Set();
    const walk = (n, depth) => {
      if (!n || typeof n !== 'object' || depth > MAX_DEPTH) return null;
      if (Array.isArray(n.tabs)) {
        const tabs = [];
        for (const k of n.tabs.slice(0, MAX_TABS)) {
          if (typeof k === 'string' && ok.has(k) && !seen.has(k)) { seen.add(k); tabs.push(k); }
        }
        return leaf(tabs, typeof n.on === 'string' ? n.on : null, n.plots === true);
      }
      if ((n.dir !== 'row' && n.dir !== 'col') || !Array.isArray(n.kids)) return null;
      const kids = [];
      const sizes = [];
      n.kids.slice(0, MAX_TABS).forEach((k, i) => {
        const c = walk(k, depth + 1);
        if (c === null) return;
        const s = Array.isArray(n.sizes) ? n.sizes[i] : 1;
        kids.push(c);
        sizes.push(Number.isInteger(s) && s >= 1 && s <= SIZE_MAX ? s : 1);
      });
      return kids.length ? { dir: n.dir, sizes, kids } : null;
    };
    const obj = raw && typeof raw === 'object' ? raw : {};
    const tree = walk(obj.tree, 0);
    const hidden = [];
    for (const h of Array.isArray(obj.hidden) ? obj.hidden.slice(0, MAX_TABS) : []) {
      if (!h || typeof h !== 'object' || typeof h.key !== 'string' || !ok.has(h.key) || seen.has(h.key)) continue;
      seen.add(h.key);
      const mates = (Array.isArray(h.mates) ? h.mates.slice(0, MAX_TABS) : []).filter(isKey);
      hidden.push({ key: h.key, mates, at: Number.isInteger(h.at) && h.at >= 0 && h.at <= MAX_TABS ? h.at : 0 });
    }
    const plots = [...ok].filter(isPlot);
    let state = settle(tree, hidden);
    if (leaves(state.tree).length > MAX_GROUPS) { state = preset('default', plots); seen.clear(); keys(state.tree).forEach((k) => seen.add(k)); }
    const rest = [...FIXED.filter((k) => ok.has(k)), ...plots.sort((a, b) => plotN(a) - plotN(b))].filter((k) => !seen.has(k));
    for (const k of rest) state = show(state, k);
    return state;
  };

  // 'tree' for a panel in a group, 'hidden' for a hidden one, null for one the state does not know.
  const where = (state, key) => (holder(state.tree, key) ? 'tree' : state.hidden.some((h) => h.key === key) ? 'hidden' : null);

  A.layout = { FIXED, MAX_GROUPS, EDGES, PRESETS, TILES, tile, isPlot, plotKey, plotN, isKey, isLeaf, leaves, keys, tidy, norm, place, hide, show, drop, swap, resize, preset, clean, where };
})(globalThis.Alisti = globalThis.Alisti || {});
