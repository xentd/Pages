/* Live updates to open pages: chat, real bets, payments. One stream per page (server-sent events). */
const streams = new Set();
let bets = [];

export function subscribe(res, user) {
  if (streams.size > 2000) return false;
  const s = { res, user };
  streams.add(s);
  res.on('close', () => streams.delete(s));
  res.write(`retry: 4000\n\n`);
  send(s, 'online', online());
  return true;
}
function send(s, type, data) {
  if (!s.res.write(`event: ${type}\ndata: ${JSON.stringify(data)}\n\n`) && s.res.writableLength > 1e6) s.res.destroy(); // a stalled page is dropped, not queued for
}
export const online = () => new Set([...streams].map(s => s.user || s)).size;
/** To everyone, or to one player's pages. */
export function tell(type, data, user) {
  for (const s of streams) if (!user || s.user === user) send(s, type, data);
}
export const tellBet = b => bets.push(b);
export const closeStreams = () => streams.forEach(s => s.res.end());
setInterval(() => {
  if (bets.length) tell('bets', bets.slice(-12));
  bets = [];
}, 1000).unref();
setInterval(() => streams.forEach(s => s.res.write(': still here\n\n')), 25000).unref();
