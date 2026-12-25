/*
  Alisti Screen

  Copyright (c) 2026, Augusto Damasceno.
  All rights reserved.

  SPDX-License-Identifier: BSD-2-Clause
*/
/* The screen of Alisti: the panels (command line, Memory, Editor, Doc and each plot) drawn as groups of tabs with
   splits between them, and the Screen menu that shows, hides and arranges them. Where each panel goes is plain data,
   worked out by alisti/src/layout.js; this file draws that data and tells it what the user did.
   A panel that is in no group waits in the pool, which is hidden. On a phone the groups stack and the splits are off. */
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

  // texts: { tabs, group, resize, plots_here, no_panels }. saved: what onChange gave the last time, or anything else.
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

    // The room below the header and the title, on a wide screen.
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
      if (!leaf.tabs.length) body.append(el('p', 'alisti__note alisti__vacant', texts.plots_here));
      bar.append(list);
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
        root.classList.remove('alisti--drag', 'alisti--drag-row', 'alisti--drag-col');
        keepSizes(split, sizes);
      };
      split.addEventListener('pointermove', move);
      split.addEventListener('pointerup', up, { once: true });
      split.addEventListener('pointercancel', up, { once: true });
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
    const hide = (key) => {
      state = L.hide(state, key);
      draw();
      changed();
    };
    const add = (key, title, panel, closeTitle) => {
      panel.dataset.key = key;
      panels.set(key, { key, title, panel, closeTitle });
      pool.append(panel);
      show(key);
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
      const tab = e.target.closest('[role="tab"][data-key]');
      if (!tab) return;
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
      show, hide, add, remove, arrange, swap, fit,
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

  // The Screen menu: a check for each panel, the ready arrangements, and the two sides swapped. Then focus mode and
  // the About window. ids: alisti-screen (button), alisti-screen-list, alisti-screen-panels, alisti-focus,
  // alisti-about-open and alisti-about.
  const menu = (screen) => {
    const $ = (id) => document.getElementById(id);
    const button = $('alisti-screen');
    const list = $('alisti-screen-list');
    const checks = $('alisti-screen-panels');
    const items = () => [...list.querySelectorAll('[role^="menuitem"]')];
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
    };
    const open = (on, focus = true) => {
      if (on) fillChecks();
      list.hidden = !on;
      button.setAttribute('aria-expanded', String(on));
      if (!focus) return;
      if (on) items()[0].focus();
      else button.focus();
    };
    button.addEventListener('click', () => open(list.hidden));
    button.addEventListener('keydown', (e) => {
      if (e.key === 'ArrowDown' && list.hidden) { e.preventDefault(); open(true); }
    });
    list.addEventListener('click', (e) => {
      const item = e.target.closest('[role^="menuitem"]');
      if (!item) return;
      // A check leaves the menu open, to set several. The other items close it.
      if (item.dataset.key) {
        if (item.getAttribute('aria-checked') === 'true') screen.hide(item.dataset.key);
        else screen.show(item.dataset.key);
        return;
      }
      if (item.dataset.preset) screen.arrange(item.dataset.preset);
      else if (item.dataset.act === 'swap') screen.swap();
      open(false);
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
    screen.watch(() => { if (!list.hidden) fillChecks(); });

    // Focus mode: the header of the site and the title go, so the panels take the window. Esc brings them back.
    const focusButton = $('alisti-focus');
    const about = $('alisti-about');
    const focusMode = (on) => {
      document.body.classList.toggle('alisti-focus', on);
      focusButton.setAttribute('aria-pressed', String(on));
      screen.fit();
    };
    focusButton.addEventListener('click', () => focusMode(!document.body.classList.contains('alisti-focus')));
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && !e.defaultPrevented && list.hidden && !about.open && document.body.classList.contains('alisti-focus')) focusMode(false);
    });
    $('alisti-about-open').addEventListener('click', () => about.showModal());
    // A click on the dark part around the window closes it.
    about.addEventListener('click', (e) => { if (e.target === about) about.close(); });
  };

  return { create, menu };
})();
