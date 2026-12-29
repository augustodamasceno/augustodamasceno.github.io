/*
  Alisti Screen

  Copyright (c) 2026, Augusto Damasceno.
  All rights reserved.

  SPDX-License-Identifier: BSD-2-Clause
*/
/* The screen of Alisti: the panels (command line, Memory, Editor, Doc and each plot) drawn as groups of tabs with
   splits between them, and the Screen menu that shows, hides and arranges them. Where each panel goes is plain data,
   worked out by alisti/src/layout.js; this file draws that data and tells it what the user did.
   A tab moves when it is dragged to another group, to an edge of a group or to an edge of the whole layout. The menu
   of each group does the same from the keyboard, and so does a right click on a tab.
   A panel that is in no group waits in the pool, which is hidden. On a phone the groups stack, and the splits and the
   drag are off. */
window.AlistiScreen = (() => {
  const L = Alisti.layout;
  const MIN = { row: 280, col: 160 };
  const STEP = 24;
  const el = (tag, className, text) => {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text !== undefined) node.textContent = text;
    return node;
  };
  const fill = (text, values) => text.replace(/\{(\w+)\}/g, (all, k) => (k in values ? String(values[k]) : all));
  const tabId = (key) => `alisti-tab-${key.replace(':', '-')}`;
  const SIDES = ['left', 'right', 'top', 'bottom'];
  const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);

  // A menu that opens beside a button or a tab. parts: [{ head, items: [{ text, run }] }]. Arrow keys move in it,
  // Esc closes it, and a click outside closes it too.
  // A press and a click that are both on the dark part around a window close it. A click on the edge of the window,
  // or one that starts inside it and ends outside, as when text is selected, does not.
  const closeOutside = (box) => {
    const out = (e) => {
      const r = box.getBoundingClientRect();
      return e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom;
    };
    let pressed = false;
    box.addEventListener('pointerdown', (e) => { pressed = e.target === box && out(e); });
    box.addEventListener('click', (e) => {
      if (pressed && e.target === box && out(e)) box.close();
      pressed = false;
    });
  };
  const float = (() => {
    let box = null;
    let back = null;
    const away = (e) => { if (box && !box.contains(e.target)) close(false); };
    const close = (focus) => {
      if (!box) return;
      box.remove();
      box = null;
      document.removeEventListener('pointerdown', away, true);
      if (focus && back && back.isConnected) back.focus();
    };
    const open = (anchor, label, parts) => {
      close(false);
      back = anchor;
      box = el('div', 'alisti-menu__list alisti-menu__list--float');
      box.setAttribute('role', 'menu');
      box.setAttribute('aria-label', label);
      for (const part of parts) {
        if (part.head) box.append(el('div', 'alisti-menu__head', part.head));
        for (const it of part.items) {
          // A part with no head starts after a line.
          const item = el('button', `alisti-menu__item${!part.head && box.childElementCount && it === part.items[0] ? ' alisti-menu__item--line' : ''}`, it.text);
          item.type = 'button';
          item.tabIndex = -1;
          item.setAttribute('role', 'menuitem');
          item.addEventListener('click', () => { close(false); it.run(); });
          box.append(item);
        }
      }
      document.body.append(box);
      const r = anchor.getBoundingClientRect();
      const left = Math.max(8, Math.min(window.innerWidth - box.offsetWidth - 8, r.right - box.offsetWidth));
      const below = r.bottom + 4;
      const top = below + box.offsetHeight > window.innerHeight - 8 ? Math.max(8, r.top - box.offsetHeight - 4) : below;
      box.style.left = `${Math.round(left)}px`;
      box.style.top = `${Math.round(top)}px`;
      box.addEventListener('keydown', (e) => {
        const all = [...box.querySelectorAll('[role="menuitem"]')];
        const i = all.indexOf(document.activeElement);
        const to = { ArrowUp: i - 1, ArrowDown: i + 1, Home: 0, End: all.length - 1 }[e.key];
        if (to !== undefined) {
          e.preventDefault();
          all[(to + all.length) % all.length].focus();
        } else if (e.key === 'Escape') {
          e.preventDefault();
          e.stopPropagation();
          close(true);
        } else if (e.key === 'Tab') close(false);
      });
      document.addEventListener('pointerdown', away, true);
      box.querySelector('[role="menuitem"]').focus();
    };
    return { open, close };
  })();

  // texts: the js strings of the page (tabs, group, resize, plots_here, no_panels, more, move_title and the others). saved: what onChange gave the last time, or anything else.
  // onSelect(key): a tab came to the front. onClose(key, focus): the user closed a tab. onChange(state): to keep.
  const create = ({ root, dock, pool, texts, saved, onSelect, onClose, onChange }) => {
    // key to { key, title, panel, closeTitle }: closeTitle is set for a panel that can be closed.
    const panels = new Map();
    for (const panel of [...pool.children]) panels.set(panel.dataset.key, { key: panel.dataset.key, title: panel.dataset.title, panel, closeTitle: null });
    const known = () => [...panels.keys()];
    const plots = () => known().filter(L.isPlot);
    // Before the tree, the layout kept was { swap, side }.
    let state = saved && saved.v === 2 ? L.clean(saved, known()) : L.preset('default', []);
    if (saved && saved.v !== 2 && saved.swap === true) state = L.swap(state);
    const wide = window.matchMedia('(min-width: 900px)');
    const listeners = [];
    const changed = () => {
      onChange(state);
      for (const f of listeners) f();
    };

    // The room below the title, on a wide screen.
    const fit = () => {
      if (!wide.matches) { root.style.removeProperty('--alisti-h'); return; }
      const top = dock.getBoundingClientRect().top + window.scrollY;
      root.style.setProperty('--alisti-h', `${Math.max(416, Math.round(window.innerHeight - top - 12))}px`);
    };

    const tabOf = (p, on) => {
      const tab = el('button', `alisti__tab${p.closeTitle ? ' alisti__tab--plot' : ''}`);
      tab.type = 'button';
      tab.id = tabId(p.key);
      tab.dataset.key = p.key;
      tab.setAttribute('role', 'tab');
      tab.setAttribute('aria-selected', String(on));
      tab.setAttribute('aria-controls', p.panel.id);
      tab.tabIndex = on ? 0 : -1;
      tab.append(el('span', '', p.title));
      if (p.closeTitle) {
        const close = el('span', 'alisti__close', '×');
        close.setAttribute('aria-hidden', 'true');
        close.title = p.closeTitle;
        tab.append(close);
      }
      p.panel.setAttribute('aria-labelledby', tab.id);
      return tab;
    };
    const groupOf = (leaf, n) => {
      const box = el('section', 'alisti__group');
      box.setAttribute('aria-label', fill(texts.group, { n: n + 1 }));
      box.classList.toggle('alisti__group--cmd', leaf.on === 'cmd');
      const bar = el('div', 'alisti__bar');
      const list = el('div', 'alisti__tabs');
      list.setAttribute('role', 'tablist');
      list.setAttribute('aria-label', texts.tabs);
      const body = el('div', 'alisti__panels');
      for (const key of leaf.tabs) {
        const p = panels.get(key);
        list.append(tabOf(p, key === leaf.on));
        p.panel.hidden = key !== leaf.on;
        body.append(p.panel);
      }
      // The empty place of the plots. With every panel hidden it is all that is left, so it says how to show one.
      if (!leaf.tabs.length) body.append(el('p', 'alisti__note alisti__vacant', L.keys(state.tree).length ? texts.plots_here : texts.no_panels));
      bar.append(list);
      if (leaf.tabs.length) {
        const more = el('button', 'alisti__more', '⋮');
        more.type = 'button';
        more.title = texts.more;
        more.setAttribute('aria-label', texts.more);
        more.setAttribute('aria-haspopup', 'menu');
        bar.append(more);
      }
      box.append(bar, body);
      return box;
    };

    // ----- splits: drag, or arrow keys -----
    // The two kids beside a split share their room again: the one before it takes px of it.
    const share = (split, px) => {
      const box = split.parentElement;
      const kids = [...box.children].filter((c) => !c.classList.contains('alisti__split'));
      const dir = box.classList.contains('alisti__box--row') ? 'row' : 'col';
      const sizes = kids.map((k) => k.getBoundingClientRect()[dir === 'row' ? 'width' : 'height']);
      const i = Number(split.dataset.i);
      const both = sizes[i - 1] + sizes[i];
      if (both < 2 * MIN[dir]) return null;
      sizes[i - 1] = Math.max(MIN[dir], Math.min(both - MIN[dir], px === null ? both / 2 : px));
      sizes[i] = both - sizes[i - 1];
      const whole = sizes.map((v) => Math.max(1, Math.round(v)));
      kids.forEach((k, j) => k.style.setProperty('--size', String(whole[j])));
      split.setAttribute('aria-valuenow', String(Math.round((100 * sizes[i - 1]) / both)));
      return whole;
    };
    const keepSizes = (split, sizes) => {
      if (!sizes) return;
      state = L.resize(state, JSON.parse(split.dataset.path), sizes);
      changed();
    };
    const before = (split) => {
      const kid = split.previousElementSibling.getBoundingClientRect();
      return split.parentElement.classList.contains('alisti__box--row') ? kid.width : kid.height;
    };
    const splitOf = (node, path, i) => {
      const split = el('div', 'alisti__split');
      split.dataset.path = JSON.stringify(path);
      split.dataset.i = String(i);
      split.tabIndex = 0;
      split.setAttribute('role', 'separator');
      split.setAttribute('aria-orientation', node.dir === 'row' ? 'vertical' : 'horizontal');
      split.setAttribute('aria-label', texts.resize);
      split.setAttribute('aria-valuemin', '0');
      split.setAttribute('aria-valuemax', '100');
      split.setAttribute('aria-valuenow', String(Math.round((100 * node.sizes[i - 1]) / (node.sizes[i - 1] + node.sizes[i]))));
      return split;
    };
    dock.addEventListener('pointerdown', (e) => {
      const split = e.target.closest('.alisti__split');
      if (!split || e.button > 0) return;
      e.preventDefault();
      split.setPointerCapture(e.pointerId);
      const row = split.parentElement.classList.contains('alisti__box--row');
      root.classList.add('alisti--drag', row ? 'alisti--drag-row' : 'alisti--drag-col');
      const from = row ? e.clientX : e.clientY;
      const start = before(split);
      let sizes = null;
      const move = (m) => { sizes = share(split, start + (row ? m.clientX : m.clientY) - from) || sizes; };
      const up = () => {
        split.removeEventListener('pointermove', move);
        split.removeEventListener('pointerup', up);
        split.removeEventListener('pointercancel', up);
        root.classList.remove('alisti--drag', 'alisti--drag-row', 'alisti--drag-col');
        keepSizes(split, sizes);
      };
      split.addEventListener('pointermove', move);
      split.addEventListener('pointerup', up);
      split.addEventListener('pointercancel', up);
    });
    // Arrows move a split by 24 px, Home and End take it to the limits, Enter shares the room in two.
    const splitKey = (split, e) => {
      const row = split.parentElement.classList.contains('alisti__box--row');
      const step = (row ? { ArrowLeft: -STEP, ArrowRight: STEP } : { ArrowUp: -STEP, ArrowDown: STEP })[e.key];
      const px = step ? before(split) + step : { Home: 0, End: 1e6, Enter: null }[e.key];
      if (px === undefined) return;
      e.preventDefault();
      keepSizes(split, share(split, px));
    };

    // ----- drawing -----
    const draw = () => {
      const focused = document.activeElement;
      // A panel that moves loses where it was scrolled, so that is put back.
      const scrolled = [];
      for (const p of panels.values()) {
        if (!p.panel.isConnected || p.panel.hidden || pool.contains(p.panel)) continue;
        for (const n of [p.panel, ...p.panel.querySelectorAll('*')]) if (n.scrollTop || n.scrollLeft) scrolled.push([n, n.scrollTop, n.scrollLeft]);
      }
      const groups = L.leaves(state.tree);
      const build = (node, path) => {
        if (L.isLeaf(node)) return groupOf(node, groups.indexOf(node));
        const box = el('div', `alisti__box alisti__box--${node.dir}`);
        node.kids.forEach((k, i) => {
          if (i) box.append(splitOf(node, path, i));
          const kid = build(k, [...path, i]);
          kid.style.setProperty('--size', String(node.sizes[i]));
          box.append(kid);
        });
        return box;
      };
      const shown = new Set(L.keys(state.tree));
      for (const p of panels.values()) if (!shown.has(p.key)) { p.panel.removeAttribute('aria-labelledby'); pool.append(p.panel); }
      dock.replaceChildren(state.tree ? build(state.tree, []) : el('p', 'alisti__note alisti__vacant', texts.no_panels));
      for (const [n, top, left] of scrolled) { n.scrollTop = top; n.scrollLeft = left; }
      if (focused && focused !== document.body && focused.isConnected && dock.contains(focused)) focused.focus({ preventScroll: true });
      fit();
    };
    const tabNode = (key) => document.getElementById(tabId(key));
    // The tab comes to the front of its group. The other groups stay as they are.
    const front = (key, focus) => {
      const tab = tabNode(key);
      if (!tab) return;
      for (const t of tab.parentElement.children) {
        const on = t === tab;
        t.setAttribute('aria-selected', String(on));
        t.tabIndex = on ? 0 : -1;
        panels.get(t.dataset.key).panel.hidden = !on;
      }
      tab.closest('.alisti__group').classList.toggle('alisti__group--cmd', key === 'cmd');
      tab.scrollIntoView({ block: 'nearest', inline: 'nearest' });
      if (focus) tab.focus();
    };
    // Shows a panel: in front of its group, or back from the hidden ones.
    const show = (key, focus = false) => {
      if (!panels.has(key)) return;
      const there = L.where(state, key) === 'tree';
      const next = L.show(state, key);
      const same = there && JSON.stringify(next) === JSON.stringify(state);
      state = next;
      if (there) front(key, focus);
      else { draw(); if (focus) tabNode(key).focus(); }
      onSelect(key);
      if (!same) changed();
    };
    // When what had the focus is gone, as the tab of a panel that was hidden or closed, the focus would fall to the top
    // of the page. It goes to the tab in front of the first group, or to the Screen button when no panel shows.
    const refocus = () => {
      if (document.activeElement && document.activeElement !== document.body) return;
      const first = L.leaves(state.tree).find((l) => l.on);
      const to = (first && tabNode(first.on)) || document.getElementById('alisti-screen');
      if (to) to.focus();
    };
    const hide = (key) => {
      state = L.hide(state, key);
      draw();
      refocus();
      changed();
    };
    const add = (key, title, panel, closeTitle) => {
      panel.dataset.key = key;
      panels.set(key, { key, title, panel, closeTitle });
      pool.append(panel);
      show(key);
    };
    // Another title for a panel, as the Name of a figure gives.
    const rename = (key, title, closeTitle) => {
      const p = panels.get(key);
      if (!p || (p.title === title && p.closeTitle === closeTitle)) return;
      Object.assign(p, { title, closeTitle });
      draw();
    };
    // Closes a panel for good. The tab that comes to the front in its place is told to onSelect.
    const remove = (key, focus = false) => {
      const p = panels.get(key);
      if (!p) return;
      const leaf = L.leaves(state.tree).find((l) => l.tabs.includes(key));
      const wasOn = leaf && leaf.on === key;
      const mate = leaf && leaf.tabs.find((k) => k !== key);
      state = L.drop(state, key);
      panels.delete(key);
      p.panel.remove();
      draw();
      const now = mate && L.leaves(state.tree).find((l) => l.tabs.includes(mate));
      if (wasOn && now && now.on) {
        onSelect(now.on);
        if (focus) tabNode(now.on).focus();
      }
      refocus();
      changed();
    };
    // ----- moving a tab -----
    const moved = (key, next) => {
      state = next;
      draw();
      onSelect(key);
      changed();
    };
    // The menu of a tab: every place it can go, and Hide. A move that would change nothing is left out.
    const openMoves = (key, anchor) => {
      const groups = L.leaves(state.tree);
      const g = groups.findIndex((l) => l.tabs.includes(key));
      const title = panels.get(key).title;
      const item = (text, where) => {
        const next = L.place(state, key, where);
        return same(next, state) ? null : { text, run: () => { moved(key, next); tabNode(key).focus(); } };
      };
      const sides = (name, where) => SIDES.map((edge) => item(texts[`${name}_${edge}`], where(edge))).filter(Boolean);
      const parts = [
        { head: texts.move_split, items: sides('split', (edge) => ({ group: g, edge })) },
        { head: texts.move_edge, items: sides('edge', (edge) => ({ edge })) },
        { head: texts.move_join, items: groups.map((l, j) => (j === g ? null : item(l.on ? fill(texts.move_with, { name: panels.get(l.on).title }) : texts.move_plots, { group: j }))).filter(Boolean) },
        { head: null, items: [{ text: fill(texts.hide, { name: title }), run: () => hide(key) }] },
      ].filter((p) => p.items.length);
      float.open(anchor, fill(texts.move_title, { name: title }), parts);
    };
    dock.addEventListener('contextmenu', (e) => {
      const tab = e.target.closest('[role="tab"][data-key]');
      if (!tab) return;
      e.preventDefault();
      show(tab.dataset.key);
      openMoves(tab.dataset.key, tabNode(tab.dataset.key));
    });

    // Where a tab that is dragged would go if dropped at (x, y), and the part of the screen that shows it: the
    // edges of the whole layout first (from 24 px outside it to 8 px inside), then a place among the tabs of a group,
    // then an edge of a group (a quarter of it on each side), then the group itself.
    const EDGE = 8;
    const OUT = 24;
    const aim = (x, y) => {
      const d = dock.getBoundingClientRect();
      if (x < d.left - OUT || x > d.right + OUT || y < d.top - OUT || y > d.bottom + OUT) return null;
      const band = { left: [d.left, d.top, d.width / 4, d.height], right: [d.right - d.width / 4, d.top, d.width / 4, d.height], top: [d.left, d.top, d.width, d.height / 4], bottom: [d.left, d.bottom - d.height / 4, d.width, d.height / 4] };
      const near = { left: x - d.left, right: d.right - x, top: y - d.top, bottom: d.bottom - y };
      const outer = SIDES.find((s) => near[s] < EDGE);
      if (outer) return { where: { edge: outer }, box: band[outer] };
      const groups = [...dock.querySelectorAll('.alisti__group')];
      const g = groups.findIndex((n) => { const r = n.getBoundingClientRect(); return x >= r.left && x <= r.right && y >= r.top && y <= r.bottom; });
      if (g < 0) return null;
      const r = groups[g].getBoundingClientRect();
      const bar = groups[g].querySelector('.alisti__bar').getBoundingClientRect();
      const tabs = [...groups[g].querySelectorAll('.alisti__bar [role="tab"]')];
      if (y <= bar.bottom) {
        const at = tabs.filter((t) => { const b = t.getBoundingClientRect(); return b.left + b.width / 2 < x; }).length;
        const edge = tabs.length ? (at < tabs.length ? tabs[at].getBoundingClientRect().left : tabs[tabs.length - 1].getBoundingClientRect().right) : bar.left + 12;
        return { where: { group: g, at }, box: [edge - 2, bar.top + 6, 4, bar.height - 12] };
      }
      const part = { left: (x - r.left) / r.width, right: (r.right - x) / r.width, top: (y - bar.bottom) / (r.bottom - bar.bottom), bottom: (r.bottom - y) / (r.bottom - bar.bottom) };
      const side = SIDES.reduce((a, b) => (part[b] < part[a] ? b : a));
      if (tabs.length && part[side] < 0.25) {
        const half = { left: [r.left, r.top, r.width / 2, r.height], right: [r.left + r.width / 2, r.top, r.width / 2, r.height], top: [r.left, r.top, r.width, r.height / 2], bottom: [r.left, r.top + r.height / 2, r.width, r.height / 2] };
        return { where: { group: g, edge: side }, box: half[side] };
      }
      return { where: { group: g }, box: [r.left, r.top, r.width, r.height] };
    };
    // A tab is dragged with a mouse or a pen, on a wide screen. A touch scrolls the tabs, so it uses the menu.
    let drag = null;
    let dragged = false;
    const endDrag = () => {
      if (!drag) return;
      if (drag.mark) drag.mark.remove();
      root.classList.remove('alisti--moving');
      document.removeEventListener('pointermove', onDrag);
      document.removeEventListener('pointerup', onDrop);
      document.removeEventListener('pointercancel', endDrag);
      document.removeEventListener('keydown', onDragKey, true);
      drag = null;
    };
    const onDrag = (e) => {
      // The button was let go outside the window: the drag ends, and the tab stays where it was.
      if (e.buttons === 0) { endDrag(); return; }
      if (!drag.on) {
        if (Math.hypot(e.clientX - drag.x, e.clientY - drag.y) < 6) return;
        drag.on = true;
        drag.mark = el('div', 'alisti__drop');
        document.body.append(drag.mark);
        root.classList.add('alisti--moving');
      }
      const to = aim(e.clientX, e.clientY);
      drag.next = to && !same(L.place(state, drag.key, to.where), state) ? L.place(state, drag.key, to.where) : null;
      drag.mark.hidden = !drag.next;
      if (drag.next) Object.assign(drag.mark.style, { left: `${to.box[0]}px`, top: `${to.box[1]}px`, width: `${to.box[2]}px`, height: `${to.box[3]}px` });
    };
    const onDrop = () => {
      const { key, next, on } = drag;
      endDrag();
      if (!on) return;
      // The click that ends a drag does not choose a tab.
      dragged = true;
      setTimeout(() => { dragged = false; }, 0);
      if (next) moved(key, next);
    };
    const onDragKey = (e) => {
      if (e.key !== 'Escape') return;
      e.preventDefault();
      e.stopPropagation();
      endDrag();
    };
    dock.addEventListener('pointerdown', (e) => {
      const tab = e.target.closest('[role="tab"][data-key]');
      if (!tab || e.button > 0 || e.pointerType === 'touch' || !wide.matches || e.target.closest('.alisti__close')) return;
      drag = { key: tab.dataset.key, x: e.clientX, y: e.clientY, on: false, mark: null, next: null };
      document.addEventListener('pointermove', onDrag);
      document.addEventListener('pointerup', onDrop);
      document.addEventListener('pointercancel', endDrag);
      document.addEventListener('keydown', onDragKey, true);
    });
    // The open plots in groups of their own, or back in one group (layout.js tile).
    const tile = (mode) => {
      const next = L.tile(state, mode);
      if (same(next, state)) return;
      state = next;
      draw();
      changed();
    };

    // A layout that came from a profile or from a file, which may hold anything.
    const load = (raw) => {
      if (!raw || raw.v !== 2) return;
      state = L.clean(raw, known());
      draw();
      changed();
    };
    const arrange = (name) => {
      state = L.preset(name, plots());
      draw();
      changed();
    };
    const swap = () => {
      state = L.swap(state);
      draw();
      changed();
    };

    dock.addEventListener('click', (e) => {
      const more = e.target.closest('.alisti__more');
      if (more) {
        const on = more.parentElement.querySelector('[role="tab"][aria-selected="true"]');
        if (on) openMoves(on.dataset.key, more);
        return;
      }
      const tab = e.target.closest('[role="tab"][data-key]');
      if (!tab || dragged) return;
      if (e.target.closest('.alisti__close')) onClose(tab.dataset.key, false);
      else show(tab.dataset.key);
    });
    // Arrow keys move between the tabs of a group, Home and End go to its ends, Delete closes a plot.
    dock.addEventListener('keydown', (e) => {
      const split = e.target.closest('.alisti__split');
      if (split) { splitKey(split, e); return; }
      const tab = e.target.closest('[role="tab"][data-key]');
      if (!tab) return;
      const list = [...tab.parentElement.children];
      const i = list.indexOf(tab);
      const to = { ArrowLeft: i - 1, ArrowRight: i + 1, Home: 0, End: list.length - 1 }[e.key];
      if (to !== undefined) {
        e.preventDefault();
        show(list[(to + list.length) % list.length].dataset.key, true);
      } else if (e.key === 'Delete' && panels.get(tab.dataset.key).closeTitle) {
        e.preventDefault();
        onClose(tab.dataset.key, true);
      }
    });
    wide.addEventListener('change', fit);
    window.addEventListener('resize', fit);
    draw();

    return {
      show, hide, add, rename, remove, arrange, swap, tile, load, fit,
      // The panels in the order of the menu, each with whether it shows now.
      list: () => [...L.FIXED, ...plots().sort((a, b) => L.plotN(a) - L.plotN(b))].filter((k) => panels.has(k))
        .map((key) => ({ key, title: panels.get(key).title, shown: L.where(state, key) === 'tree' })),
      // Whether a panel is in a group, in front or behind another tab.
      has: (key) => L.where(state, key) === 'tree',
      // Whether a panel is in front of its group.
      inFront: (key) => L.leaves(state.tree).some((l) => l.on === key),
      // Whether two panels are tabs of one group.
      together: (a, b) => L.leaves(state.tree).some((l) => l.tabs.includes(a) && l.tabs.includes(b)),
      state: () => state,
      watch: (f) => listeners.push(f),
    };
  };

  // A menu that opens under its button. ready() comes before it shows, and picked(item) says whether the menu stays open.
  // Arrow keys move in it, Esc closes it, and so does a click outside. Gives { isOpen }.
  const dropdown = (button, list, { ready = () => {}, picked }) => {
    // The items on screen: one that CSS hides, as on a narrow screen, takes no key.
    const items = () => [...list.querySelectorAll('[role^="menuitem"]')].filter((i) => !i.closest('[hidden]') && i.offsetParent !== null);
    const open = (on, focus = true) => {
      if (on) ready();
      list.hidden = !on;
      button.setAttribute('aria-expanded', String(on));
      if (!focus) return;
      // A menu of choices opens at the one in use.
      if (on) (items().find((i) => i.getAttribute('role') === 'menuitemradio' && i.getAttribute('aria-checked') === 'true') || items()[0]).focus();
      else button.focus();
    };
    button.addEventListener('click', () => open(list.hidden));
    button.addEventListener('keydown', (e) => {
      if (e.key === 'ArrowDown' && list.hidden) { e.preventDefault(); open(true); }
    });
    list.addEventListener('click', (e) => {
      const item = e.target.closest('[role^="menuitem"]');
      if (item && !picked(item)) open(false);
    });
    list.addEventListener('keydown', (e) => {
      const all = items();
      const i = all.indexOf(document.activeElement);
      const to = { ArrowUp: i - 1, ArrowDown: i + 1, Home: 0, End: all.length - 1 }[e.key];
      if (to !== undefined) {
        e.preventDefault();
        all[(to + all.length) % all.length].focus();
      } else if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        open(false);
      } else if (e.key === 'Tab') open(false, false);
    });
    document.addEventListener('pointerdown', (e) => {
      if (!list.hidden && !list.contains(e.target) && !button.contains(e.target)) open(false, false);
    });
    return { isOpen: () => !list.hidden };
  };

  // The Screen menu: a check for each panel, the ways to share the plots, the ready arrangements, and the two sides swapped. Then focus mode and
  // the About window. ids: alisti-screen (button), alisti-screen-list, alisti-screen-panels, alisti-screen-tiles,
  // alisti-focus, alisti-about-open and alisti-about.
  const menu = (screen) => {
    const $ = (id) => document.getElementById(id);
    const checks = $('alisti-screen-panels');
    const tiles = $('alisti-screen-tiles');
    const fillChecks = () => {
      const at = document.activeElement && document.activeElement.dataset ? document.activeElement.dataset.key : undefined;
      checks.replaceChildren(...screen.list().map((p) => {
        const item = el('button', 'alisti-menu__item', p.title);
        item.type = 'button';
        item.tabIndex = -1;
        item.dataset.key = p.key;
        item.setAttribute('role', 'menuitemcheckbox');
        item.setAttribute('aria-checked', String(p.shown));
        return item;
      }));
      const back = at && checks.querySelector(`[data-key="${at}"]`);
      if (back) back.focus();
      // The ways to share the plots show when a plot does.
      const none = !screen.list().some((p) => L.isPlot(p.key) && p.shown);
      tiles.hidden = none;
      tiles.previousElementSibling.hidden = none;
    };
    const shown = dropdown($('alisti-screen'), $('alisti-screen-list'), {
      ready: fillChecks,
      picked: (item) => {
        // A check leaves the menu open, to set several. The other items close it.
        if (item.dataset.key) {
          if (item.getAttribute('aria-checked') === 'true') screen.hide(item.dataset.key);
          else screen.show(item.dataset.key);
          return true;
        }
        if (item.dataset.preset) screen.arrange(item.dataset.preset);
        else if (item.dataset.tile) screen.tile(item.dataset.tile);
        else if (item.dataset.act === 'swap') screen.swap();
        return false;
      },
    });
    screen.watch(() => { if (shown.isOpen()) fillChecks(); });

    // Focus mode: the title goes, so the panels take the window. Esc brings it back.
    const focusButton = $('alisti-focus');
    const about = $('alisti-about');
    const focusMode = (on) => {
      document.body.classList.toggle('alisti-focus', on);
      focusButton.setAttribute('aria-pressed', String(on));
      screen.fit();
    };
    focusButton.addEventListener('click', () => focusMode(!document.body.classList.contains('alisti-focus')));
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && !e.defaultPrevented && !document.querySelector('.alisti-menu__list:not([hidden]), dialog[open]') && document.body.classList.contains('alisti-focus')) focusMode(false);
    });
    $('alisti-about-open').addEventListener('click', () => about.showModal());
    closeOutside(about);
  };

  return { create, menu, dropdown, closeOutside };
})();
