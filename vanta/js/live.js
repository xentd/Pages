/* Live messages from the server: chat, real bets, payments. */
import { API } from './config.js';
const subs = new Map();
let source = null;
export const live = {
  on(type, f) {
    if (!subs.has(type)) subs.set(type, new Set());
    subs.get(type).add(f);
    source?.addEventListener(type, relay);
    return () => subs.get(type).delete(f);
  },
  /** Opens the line, or opens it again after signing in or out so the server knows whose it is. */
  start() {
    if (!API) return;
    source?.close();
    source = new EventSource(API + 'live');
    for (const type of subs.keys()) source.addEventListener(type, relay);
  },
};
const relay = e => subs.get(e.type)?.forEach(f => f(JSON.parse(e.data)));
