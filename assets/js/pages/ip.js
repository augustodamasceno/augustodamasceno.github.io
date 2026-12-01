/* IP app. BSD-2-Clause. */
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
