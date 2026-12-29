/* The one way the pages reach Vanta. With a server, calls go over the network. Without one (a plain static copy of the
   site), the same calls are answered on this device by backend/local.js, which runs the same rules. */
import { API } from './config.js';
import { ApiError } from './backend/error.js';

async function call(method, path, body) {
  let r;
  try {
    r = await fetch(API + path, {
      method,
      headers: method === 'POST' ? { 'content-type': 'application/json', 'x-vanta': '1' } : {},
      body: method === 'POST' ? JSON.stringify(body || {}) : undefined,
      credentials: 'same-origin',
      signal: AbortSignal.timeout(35000),
    });
  } catch {
    throw new ApiError('Can’t reach Vanta. Check your connection', { offline: true });
  }
  const o = await r.json().catch(() => ({}));
  if (!r.ok) throw new ApiError(o.error || 'Something went wrong', { ...o, status: r.status });
  return o;
}
/** Bets and moves are safe to send again: the server recognises a repeat, so a dropped connection can't bet twice. */
async function steady(path, body) {
  for (let i = 0; ; i++) {
    try {
      return await call('POST', path, body);
    } catch (e) {
      if (!e.offline || i === 2) throw e;
      await new Promise(f => setTimeout(f, 600 * (i + 1)));
    }
  }
}
const remote = {
  online: true,
  get: path => call('GET', path),
  post: (path, body) =>
    ['play', 'table/bet', 'slip', 'move', 'wait'].includes(path) ? steady(path, body) : call('POST', path, body),
};
export const api = API ? remote : (await import('./backend/local.js')).local;
/** A fresh name for a request, so sending it twice counts once. */
export const once = () =>
  crypto.randomUUID?.() ||
  Array.from(crypto.getRandomValues(new Uint8Array(16)), b => b.toString(16).padStart(2, '0')).join('');
