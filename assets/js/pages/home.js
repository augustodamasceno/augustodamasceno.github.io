/*
  augustodamasceno.org Home Terminal

  Copyright (c) 2026, Augusto Damasceno.
  All rights reserved.

  SPDX-License-Identifier: BSD-2-Clause
*/
/* Terminal on the home page. */
(() => {
  const term = document.getElementById('terminal');
  const dataNode = document.getElementById('terminal-data');
  if (!term || !dataNode) return;

  const data = JSON.parse(dataNode.textContent);
  const log = term.querySelector('.terminal__log');
  const form = term.querySelector('.terminal__form');
  const input = term.querySelector('.terminal__input');
  const closeButton = term.querySelector('.terminal__close');
  const history = [];
  let historyPos = 0;

  const print = (text, className) => {
    const line = document.createElement('p');
    if (className) line.className = className;
    line.textContent = text;
    log.append(line);
  };

  // Rows of { name, text, url }; a name with a url becomes a link.
  const printList = (rows) => {
    const list = document.createElement('dl');
    const width = Math.max(...rows.map((r) => r.name.length + (r.sub ? 2 : 0)));
    list.style.setProperty('--name', `${Math.max(width, 10)}ch`);
    for (const { name, text, url, sub } of rows) {
      const row = document.createElement('div');
      const dt = document.createElement('dt');
      const dd = document.createElement('dd');
      if (url) {
        const a = document.createElement('a');
        a.href = url;
        a.textContent = name;
        dt.append(a);
      } else {
        dt.textContent = name;
      }
      if (sub) dt.className = 'terminal__sub';
      dd.textContent = text;
      row.append(dt, dd);
      list.append(row);
    }
    log.append(list);
  };

  // Full size: the terminal covers the site, and everything behind it is inert until it closes.
  // A dialog is not behind it: closed it is out of the page, and open it is on top.
  let full = false;
  let scrollBefore = 0;
  let madeInert = [];
  const setFull = (on) => {
    if (on === full) return;
    full = on;
    if (on) {
      scrollBefore = window.scrollY;
      for (let node = term; node !== document.body; node = node.parentElement) {
        for (const other of node.parentElement.children) {
          if (other !== node && !other.inert && other.localName !== 'dialog') {
            other.inert = true;
            madeInert.push(other);
          }
        }
      }
    } else {
      madeInert.forEach((node) => { node.inert = false; });
      madeInert = [];
    }
    document.documentElement.classList.toggle('terminal-full', on);
    closeButton.hidden = !on;
    if (!on) window.scrollTo({ top: scrollBefore, behavior: 'instant' });
    input.focus({ preventScroll: true });
  };

  const subpagesOf = (name) => (data.subpages[name] || []).map((p) => ({ ...p, path: `${name}/${p.name}`, sub: true }));
  const places = [...data.pages, ...data.pages.flatMap((p) => subpagesOf(p.name)), ...data.extras];

  // Auda is a separate full screen application, loaded on first use.
  const inDialog = () => document.querySelector('dialog[open]') !== null;
  const openAuda = async (whenClosed) => {
    try {
      const auda = await import(data.audaUrl);
      if (!inDialog()) auda.open(whenClosed);
    } catch (e) {
      print(data.audaError, 'terminal__error');
      term.scrollIntoView({ block: 'center' });
    }
  };

  const commands = {
    help: () => printList(Object.entries(data.commands).map(([name, text]) => ({ name, text }))),
    extras: () => printList(data.extras),
    ls: (arg) => {
      if (!arg) return printList(data.pages);
      if (arg !== '-R') return print(data.lsUsage, 'terminal__error');
      // Pages with their subpages indented right below.
      printList(data.pages.flatMap((p) => [p, ...subpagesOf(p.name)]));
    },
    open: (arg) => {
      if (!arg) return print(data.openUsage, 'terminal__error');
      const wanted = arg.toLowerCase().replace(/\/$/, '');
      const place = places.find((p) => p.name === wanted || p.path === wanted);
      if (!place) return print(data.openMissing.replace('%s', () => arg), 'terminal__error');
      print(data.opening.replace('%s', () => arg));
      setFull(false);
      location.assign(place.url);
    },
    ip: async () => {
      print('…');
      const line = log.lastElementChild;
      try {
        line.textContent = await window.publicIp();
      } catch (e) {
        line.textContent = data.ipError;
        line.className = 'terminal__error';
      }
    },
    auda: () => openAuda(() => input.focus({ preventScroll: true })),
    lang: () => {
      const link = document.querySelector('.lang-switch');
      if (link) location.assign(link.href);
    },
    clear: () => log.replaceChildren(),
    full: () => setFull(true),
    exit: () => setFull(false),
  };

  const run = (line) => {
    const [word, arg] = line.split(/\s+/);
    const name = word.toLowerCase();
    if (Object.prototype.hasOwnProperty.call(commands, name)) commands[name](arg);
    else print(data.notFound.replace('%s', () => name), 'terminal__error');
  };

  form.addEventListener('submit', (e) => {
    e.preventDefault();
    const line = input.value.trim();
    input.value = '';
    if (!line) return;
    history.push(line);
    historyPos = history.length;
    print('$ ' + line, 'terminal__echo');
    const echo = log.lastElementChild;
    run(line);
    // Show the command at the top when its output is taller than the window.
    if (echo.isConnected) log.scrollTop = echo.offsetTop - log.offsetTop;
  });

  input.addEventListener('keydown', (e) => {
    if (e.key !== 'ArrowUp' && e.key !== 'ArrowDown') return;
    e.preventDefault();
    historyPos = Math.max(0, Math.min(history.length, historyPos + (e.key === 'ArrowUp' ? -1 : 1)));
    input.value = history[historyPos] ?? '';
    input.setSelectionRange(input.value.length, input.value.length);
  });

  // Clicking anywhere in the terminal types in it, unless the click selects text or opens a link.
  term.addEventListener('click', (e) => {
    const link = e.target.closest('a');
    if (link && link.hash && link.pathname === location.pathname && link.origin === location.origin) setFull(false);
    if (!e.target.closest('a, button') && String(getSelection()) === '') input.focus({ preventScroll: true });
  });

  // Ctrl+K (or Cmd+K) moves the cursor to the terminal.
  document.addEventListener('keydown', (e) => {
    if (inDialog()) return;
    if (!(e.ctrlKey || e.metaKey) || e.altKey || e.shiftKey || e.key.toLowerCase() !== 'k') return;
    e.preventDefault();
    term.scrollIntoView({ block: 'center' });
    input.focus({ preventScroll: true });
  });

  // Ctrl+Enter (or Cmd+Enter) toggles full size, Esc leaves it.
  document.addEventListener('keydown', (e) => {
    if (inDialog()) return;
    if (e.key === 'Escape' && full) {
      e.preventDefault();
      setFull(false);
    } else if (e.key === 'Enter' && (e.ctrlKey || e.metaKey) && !e.altKey && !e.shiftKey && !e.repeat) {
      e.preventDefault();
      setFull(!full);
    }
  });
  closeButton.addEventListener('click', () => setFull(false));

  // Links to #auda open Auda, in this page or coming from another one.
  const audaHash = '#auda';
  const fromHash = () => {
    if (location.hash !== audaHash) return;
    openAuda(() => window.history.replaceState(null, '', location.pathname + location.search));
  };
  document.addEventListener('click', (e) => {
    const link = e.target.closest('a');
    if (!link || link.hash !== audaHash || link.pathname !== location.pathname || link.origin !== location.origin) return;
    if (e.button !== 0 || e.ctrlKey || e.metaKey || e.shiftKey || e.altKey) return;
    e.preventDefault();
    // In the menu of small screens the link is hidden by now, so the focus goes back to the button of the menu.
    openAuda(() => (link.getClientRects().length ? link : document.querySelector('.nav-toggle')).focus({ preventScroll: true }));
  });
  window.addEventListener('hashchange', fromHash);
  fromHash();
})();
