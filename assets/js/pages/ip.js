/*
  augustodamasceno.org IP App

  Copyright (c) 2026, Augusto Damasceno.
  All rights reserved.

  SPDX-License-Identifier: BSD-2-Clause
*/
/* IP app. */
(() => {
  const { $, s } = App;
  const load = async () => {
    $('ip').textContent = '…';
    $('ip-error').textContent = '';
    $('again').disabled = true;
    try {
      $('ip').textContent = await window.publicIp();
    } catch (e) {
      $('ip').textContent = '—';
      $('ip-error').textContent = s.error;
    }
    $('again').disabled = false;
  };
  $('again').addEventListener('click', load);
  load();
})();
