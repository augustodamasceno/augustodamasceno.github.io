/*
  augustodamasceno.org Site

  Copyright (c) 2026, Augusto Damasceno.
  All rights reserved.

  SPDX-License-Identifier: BSD-2-Clause
*/
/* Shared UI behavior. */
(() => {
  const root = document.documentElement;

  // Email links: the address is joined here, so it is not in the HTML.
  const address = (el) => `${el.dataset.user}\u0040${el.dataset.domain}`;
  for (const link of document.querySelectorAll('.email-link')) {
    link.href = `mailto:${address(link.dataset.user ? link : link.querySelector('.email-text'))}`;
    link.hidden = false;
  }
  for (const text of document.querySelectorAll('.email-text')) text.textContent = address(text);

  const toggle = document.querySelector('.nav-toggle');
  const nav = document.getElementById('site-nav');
  if (!toggle || !nav) return;

  const setOpen = (open) => {
    toggle.setAttribute('aria-expanded', String(open));
    root.classList.toggle('nav-open', open);
  };

  toggle.addEventListener('click', () => setOpen(toggle.getAttribute('aria-expanded') !== 'true'));
  nav.addEventListener('click', (e) => { if (e.target.closest('a')) setOpen(false); });
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && root.classList.contains('nav-open')) {
      setOpen(false);
      toggle.focus();
    }
  });
  window.matchMedia('(min-width: 800px)').addEventListener('change', (e) => { if (e.matches) setOpen(false); });
})();
