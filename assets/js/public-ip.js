/*
  augustodamasceno.org Public IP

  Copyright (c) 2026, Augusto Damasceno.
  All rights reserved.

  SPDX-License-Identifier: BSD-2-Clause
*/
/* Public IP from httpbin.org, used by the IP app and the terminal. */
window.publicIp = async () => {
  const r = await fetch('https://httpbin.org/ip', { signal: AbortSignal.timeout(10000), referrerPolicy: 'no-referrer', credentials: 'omit' });
  if (!r.ok) throw new Error(`httpbin.org answered ${r.status}`);
  return (await r.json()).origin;
};
