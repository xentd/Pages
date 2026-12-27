import { randomSeed, sha256hex, stream } from './engine.js';
const KEY = 'vanta-1', START = 10000, DAY = 864e5;
export const cents = x => Math.round((x + Number.EPSILON) * 100) / 100;
const word = () => randomSeed().slice(0, 12);
const fresh = () => ({ balance: START, wagered: 0, daily: 0, favs: [], rake: 0, rank: 0, tasks: { week: 0, done: {} }, server: randomSeed(), client: word(), nonce: 0, old: [], rounds: [], open: 0, set: { sound: true, fast: false, slim: false } });
let s = fresh();
try { const saved = JSON.parse(localStorage.getItem(KEY)); if (saved && saved.server) s = { ...s, ...saved, set: { ...s.set, ...saved.set } }; } catch { /* private mode: play on without saving */ }
if (s.open) { s.balance = cents(s.balance + s.open); s.open = 0; } // page was closed mid-round: hand the stake back

const subs = new Set();
let timer = 0;
const write = () => { clearTimeout(timer); timer = 0; try { localStorage.setItem(KEY, JSON.stringify(s)); } catch { /* full or blocked */ } };
const changed = (what, info) => { if (!timer) timer = setTimeout(write, 150); subs.forEach(f => f(what, info)); };
addEventListener('pagehide', write);

export const session = { since: Date.now(), rounds: 0, staked: 0, back: 0, line: [0] };
export const store = {
  get state() { return s; },
  on(f) { subs.add(f); return () => subs.delete(f); },
  hash: () => sha256hex(s.server),
  /** Take the stake and open a round. Returns null when there aren't enough credits. */
  start(game, bet) {
    bet = cents(bet);
    if (!(bet > 0) || bet > s.balance) return null;
    s.balance = cents(s.balance - bet); s.open = cents(s.open + bet);
    const nonce = ++s.nonce, server = s.server, client = s.client;
    const round = {
      nonce, bet, rnd: stream(server, client, nonce), done: false,
      raise(extra) { extra = cents(extra); if (extra > s.balance) return false; s.balance = cents(s.balance - extra); s.open = cents(s.open + extra); round.bet = cents(round.bet + extra); changed('balance'); return true; },
      settle(pay, note) {
        if (round.done) return null; round.done = true; pay = Number.isFinite(pay) && pay >= 0 ? cents(pay) : round.bet; // a broken result hands the stake back
        s.balance = cents(s.balance + pay); s.wagered = cents(s.wagered + round.bet); s.open = Math.max(0, cents(s.open - round.bet));
        const rec = { id: `${sha256hex(server).slice(0, 6)}-${nonce}`, g: game, b: round.bet, p: pay, t: Date.now(), n: nonce, h: sha256hex(server), c: client, note };
        s.rounds.unshift(rec); s.rounds.length = Math.min(s.rounds.length, 300);
        session.rounds++; session.staked = cents(session.staked + round.bet); session.back = cents(session.back + pay);
        session.line.push(cents(session.back - session.staked)); if (session.line.length > 400) session.line.splice(1, 1);
        changed('round', rec); return rec;
      },
    };
    changed('balance'); return round;
  },
  /** Free credits once a day. Returns 0 if it has already been taken. */
  claimDaily(amount) { if (Date.now() < s.daily + DAY) return 0; s.daily = Date.now(); s.balance = cents(s.balance + amount); changed('balance'); return amount; },
  dailyIn: () => Math.max(0, s.daily + DAY - Date.now()),
  /** Add free credits from a reward. */
  give(amount) { s.balance = cents(s.balance + amount); changed('balance'); },
  patch(part) { Object.assign(s, part); changed('rewards'); },
  fav(id) { s.favs = s.favs.includes(id) ? s.favs.filter(x => x !== id) : [...s.favs, id]; changed('fav'); },
  refill() { s.balance = Math.max(s.balance, START); changed('balance'); },
  rotate(client) {
    if (s.open) return false;
    s.old.unshift({ server: s.server, hash: sha256hex(s.server) }); s.old.length = Math.min(s.old.length, 30);
    s.server = randomSeed(); s.client = (client || '').trim().slice(0, 40) || word(); s.nonce = 0; changed('seed'); return true;
  },
  seedFor: hash => s.old.find(o => o.hash === hash)?.server,
  set(k, v) { s.set[k] = v; changed('set'); },
  wipe() { const set = s.set; s = fresh(); s.set = set; Object.assign(session, { since: Date.now(), rounds: 0, staked: 0, back: 0, line: [0] }); changed('round'); },
};
