/* Public IP from httpbin.org, used by the IP app and the terminal. BSD-2-Clause. */
window.publicIp = async () => {
  const r = await fetch('https://httpbin.org/ip', { signal: AbortSignal.timeout(10000), referrerPolicy: 'no-referrer', credentials: 'omit' });
  if (!r.ok) throw new Error(`httpbin.org answered ${r.status}`);
  return (await r.json()).origin;
};
