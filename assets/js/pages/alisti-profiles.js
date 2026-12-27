/*
  Alisti Screen

  Copyright (c) 2026, Augusto Damasceno.
  All rights reserved.

  SPDX-License-Identifier: BSD-2-Clause
*/
/* The Profiles window of the Alisti page. A profile keeps a session under a name in this browser (localStorage, key
   alisti-profiles): the layout, the variables, the plots and the files of the Editor, each only when its box is
   checked. The same session goes to a file, alisti-session.json, and comes back from one. Whatever is opened goes
   through Alisti.session.check first.
   ids: alisti-profiles (the window), alisti-profiles-open, alisti-part-layout, -memory, -plots and -files,
   alisti-profile-form, alisti-profile-name, alisti-profile-list, alisti-profile-status, alisti-session-save,
   alisti-session-open, alisti-session-file and alisti-profile-default. */
window.AlistiProfiles = (() => {
  'use strict';
  const KEY = 'alisti-profiles';
  const MAX = 20;
  const NAME_MAX = 40;
  const FILE = 'alisti-session.json';
  const PARTS = ['layout', 'memory', 'plots', 'files'];
  const $ = (id) => document.getElementById(id);
  const el = (tag, className, text) => {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text !== undefined) node.textContent = text;
    return node;
  };

  // texts: the texts of the page. fill: puts values in a text. session: Alisti.session. take(parts): the session of
  // the page now. put(session, done): opens a session, then calls done with the numbers of the plots it could not
  // draw and, when the variables stopped at an error, its line and text. open(): which of memory, plots and files hold something now. reset(): the usual layout. note(text, bad):
  // writes on the command line.
  const create = ({ texts: s, fill, session: S, take, put, open: inUse, reset, note }) => {
    const box = $('alisti-profiles');
    const list = $('alisti-profile-list');
    const status = $('alisti-profile-status');
    const nameInput = $('alisti-profile-name');
    const fileInput = $('alisti-session-file');
    // The name of a part, as its box shows it.
    const label = (p) => $(`alisti-part-${p}`).parentElement.textContent.trim();
    const tell = (text, bad = false) => {
      status.textContent = text;
      status.classList.toggle('alisti-profiles__status--bad', bad);
    };

    // The profiles kept in this browser: [{ name, saved, size, session }]. What is not a profile is left out.
    const read = () => {
      try {
        const kept = JSON.parse(localStorage.getItem(KEY));
        const all = kept && kept.v === 1 && Array.isArray(kept.list) ? kept.list : [];
        return all.filter((p) => p && typeof p === 'object' && typeof p.name === 'string' && p.name && p.name.length <= NAME_MAX && p.session && typeof p.session === 'object')
          .slice(0, MAX).map((p) => ({ name: p.name, saved: typeof p.saved === 'string' ? p.saved : '', size: Number.isFinite(p.size) ? p.size : 0, session: p.session }));
      } catch { return []; }
    };
    // False when the browser has no room, or keeps nothing, as in a private window.
    const keep = (all) => {
      try {
        localStorage.setItem(KEY, JSON.stringify({ v: 1, list: all }));
        return true;
      } catch { return false; }
    };
    const when = (iso) => {
      const d = new Date(iso);
      return Number.isNaN(d.getTime()) ? '' : d.toLocaleString(document.documentElement.lang || undefined, { dateStyle: 'medium', timeStyle: 'short' });
    };
    const draw = () => {
      const all = read();
      list.replaceChildren(...all.map((p, i) => {
        const li = el('li', 'alisti-profiles__row');
        const text = el('div', 'alisti-profiles__text');
        text.append(el('div', 'alisti-profiles__name', p.name), el('div', 'alisti-profiles__info', [when(p.saved), fill(s.profile_kb, { n: Math.max(1, Math.round(p.size / 1024)) })].filter(Boolean).join(' · ')));
        const acts = el('div', 'alisti-profiles__acts');
        for (const act of ['open', 'rename', 'delete']) {
          const b = el('button', 'btn btn--ghost btn--sm', s[`profile_${act}`]);
          b.type = 'button';
          b.dataset.act = act;
          b.dataset.i = String(i);
          b.setAttribute('aria-label', `${s[`profile_${act}`]} ${p.name}`);
          acts.append(b);
        }
        li.append(text, acts);
        return li;
      }));
      if (!all.length) list.append(el('li', 'alisti-profiles__none', s.profile_none));
    };

    // The session of the page as text, with the parts whose boxes are checked. null, with a message, when it passes
    // the limit or would not open again.
    const build = () => {
      let text = null;
      try { text = JSON.stringify(take(Object.fromEntries(PARTS.map((p) => [p, $(`alisti-part-${p}`).checked])))); } catch { text = null; }
      if (text !== null && text.length > S.MAX_BYTES) { tell(s.session_big, true); return null; }
      if (text === null || !S.check(JSON.parse(text)).ok) { tell(s.session_fail, true); return null; }
      return text;
    };
    // Opens data that came from a profile or from a file. It asks first when variables, plots or files would go.
    const open = (raw, name) => {
      const r = S.check(raw);
      if (!r.ok) {
        tell(r.error === 'form' ? fill(s.session_bad, { name }) : r.error === 'newer' ? fill(s.session_newer, { name }) : fill(s.session_part, { name, part: label(r.error) }), true);
        return;
      }
      const now = inUse();
      const goes = ['memory', 'plots', 'files'].filter((p) => r.session[p] !== undefined && now[p]).map(label);
      if (goes.length && !window.confirm(fill(s.session_ask, { name, parts: goes.join(', ') }))) return;
      box.close();
      put(r.session, (lost, stopped) => {
        note(fill(s.profile_opened, { name }));
        for (const n of lost) note(fill(s.plot_lost, { n }), true);
        // The variables after the one that failed did not come back.
        if (stopped) note(fill(stopped.n ? s.session_stopped : s.session_stopped_any, stopped), true);
      });
    };

    $('alisti-profile-form').addEventListener('submit', (e) => {
      e.preventDefault();
      const name = nameInput.value.trim().slice(0, NAME_MAX);
      if (!name) { tell(s.profile_name_need, true); nameInput.focus(); return; }
      const all = read();
      const at = all.findIndex((p) => p.name === name);
      if (at < 0 && all.length >= MAX) { tell(fill(s.profile_max, { n: MAX }), true); return; }
      if (at >= 0 && !window.confirm(fill(s.profile_replace, { name }))) return;
      const text = build();
      if (text === null) return;
      const item = { name, saved: new Date().toISOString(), size: new Blob([text]).size, session: JSON.parse(text) };
      if (at >= 0) all[at] = item;
      else all.push(item);
      if (!keep(all)) { tell(s.profile_full, true); return; }
      nameInput.value = '';
      draw();
      tell(fill(s.profile_saved, { name }));
    });
    list.addEventListener('click', (e) => {
      const b = e.target.closest('button[data-act]');
      if (!b) return;
      const all = read();
      const i = Number(b.dataset.i);
      const p = all[i];
      if (!p) { draw(); return; }
      if (b.dataset.act === 'open') { open(p.session, p.name); return; }
      if (b.dataset.act === 'delete') {
        if (!window.confirm(fill(s.profile_delete_ask, { name: p.name }))) return;
        all.splice(i, 1);
        keep(all);
        tell(fill(s.profile_deleted, { name: p.name }));
      } else {
        const typed = window.prompt(fill(s.profile_rename_ask, { name: p.name }), p.name);
        const name = typed === null ? '' : typed.trim().slice(0, NAME_MAX);
        if (!name || name === p.name) return;
        if (all.some((x) => x.name === name)) { tell(fill(s.profile_taken, { name }), true); return; }
        p.name = name;
        if (!keep(all)) { tell(s.profile_full, true); return; }
        tell(fill(s.profile_saved, { name }));
      }
      draw();
      nameInput.focus();
    });

    $('alisti-session-save').addEventListener('click', () => {
      const text = build();
      if (text === null) return;
      const url = URL.createObjectURL(new Blob([text], { type: 'application/json' }));
      const a = document.createElement('a');
      a.href = url;
      a.download = FILE;
      box.append(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
      tell(fill(s.profile_saved, { name: FILE }));
    });
    $('alisti-session-open').addEventListener('click', () => fileInput.click());
    fileInput.addEventListener('change', async () => {
      const file = fileInput.files[0];
      fileInput.value = '';
      if (!file) return;
      if (file.size > S.MAX_BYTES) { tell(fill(s.session_large, { name: file.name }), true); return; }
      let raw = null;
      try { raw = JSON.parse(await file.text()); } catch { raw = null; }
      open(raw, file.name);
    });
    $('alisti-profile-default').addEventListener('click', () => {
      reset();
      box.close();
    });
    $('alisti-profiles-open').addEventListener('click', () => {
      draw();
      tell('');
      box.showModal();
    });
    // A click on the dark part around the window closes it.
    globalThis.AlistiScreen.closeOutside(box);
    return { open, read };
  };

  return { create };
})();
