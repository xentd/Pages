/* Vanta without a server: the same calls, rules and safer-play controls, kept in this browser. Good for a demo and
   nothing more, because anyone can edit what their own browser has saved. */
import { ApiError } from './error.js';
import { randomSeed, sha256hex } from '../core/engine.js';
import { check, publicView, replay, RuleError, RULES } from '../core/games.js';
import { COINS, PAY_MAX, PAY_MIN, coinById, netOf } from '../core/coins.js';
import { LIVE, TOKEN_BET, liveById, tableById } from '../core/catalog.js';
import {
  LEAGUES,
  STALE,
  SlipError,
  board,
  checkSlip,
  readLeague,
  seasonOf,
  settleSlip,
  standings,
} from '../core/football.js';
import { DAY, RAKE_UNIT, rakeback, rankFor, rankPrize, tasksFor, tasksWon, weekOf } from '../core/rewards.js';
import {
  BREAKS,
  COOLING,
  EXCLUSIONS,
  HOUR,
  LIMITS,
  PERIODS,
  POLICY,
  REMINDERS,
  SESSION_GAP,
  breaks,
  changeLimit,
  inForce,
} from '../core/safer.js';

const KEY = 'vanta-2';
const START = Object.fromEntries(COINS.map(c => [c.sym, c.start * 100]));
const word = () => randomSeed().slice(0, 12);
const refuse = (message, info) => {
  throw new ApiError(message, { status: 400, ...info });
};
const fresh = () => ({
  coin: 'usdt',
  cash: { ...START },
  seed: { server: randomSeed(), client: word(), nonce: 0, next: randomSeed() },
  old: [],
  open: [],
  live: [],
  bets: [],
  lines: [],
  id: 0,
  favs: [],
  wagered: 0,
  rake: 0,
  claimed: 0,
  daily: 0,
  week: 0,
  tasks: {},
  totals: {},
  hours: {},
  visits: [],
  limits: {},
  remind: 60,
  breakUntil: 0,
  excluded: false,
  excludedUntil: 0,
  backAt: null,
  topped: 0,
  vault: {},
  pays: [],
  notices: [],
  slips: [],
  mended: true,
});
/** Brings over a wallet saved by the first version of Vanta. */
function older() {
  const o = JSON.parse(localStorage.getItem('vanta-1') || 'null');
  if (!o?.server) return null;
  const s = fresh();
  const coin = coinById[o.coin] ? o.coin : 'usdt'; // the very first wallet had one balance and no coins
  const inPlay = (Number(o.balance) || 0) + (Number(o.open) || 0);
  for (const c of COINS)
    s.cash[c.sym] = Math.max(0, Math.round((c.id === coin ? inPlay : Number(o.purse?.[c.id]) || 0) * 100));
  return Object.assign(s, {
    coin,
    favs: o.favs || [],
    wagered: Math.round((o.wagered || 0) * 100),
    rake: Math.round((o.rake || 0) * 100 * RAKE_UNIT),
    claimed: o.rank || 0,
    daily: o.daily || 0,
    topped: Object.values(s.cash).reduce((a, b) => a + b, 0) - 1000000,
  });
}
/** Until 28 December 2026 the very first wallets were brought over empty. This gives those players their balance back, once. */
function mend(saved) {
  if (!saved || saved.mended) return saved;
  saved.mended = true;
  const o = JSON.parse(localStorage.getItem('vanta-1') || 'null');
  const lost = o?.server && !coinById[o.coin] ? older() : null;
  if (!lost) return saved;
  saved.coin = coinById[saved.coin] ? saved.coin : 'usdt';
  saved.cash = { ...saved.cash, USDT: (saved.cash?.USDT || 0) + lost.cash.USDT };
  saved.topped = (saved.topped || 0) + lost.cash.USDT;
  return saved;
}
let s;
try {
  s = { ...fresh(), ...(mend(JSON.parse(localStorage.getItem(KEY))) || older()) };
} catch {
  s = fresh(); // private mode, or a damaged save
}
const save = () => {
  try {
    localStorage.setItem(KEY, JSON.stringify(s));
  } catch {
    /* full or blocked: play on without saving */
  }
};

const now = () => Date.now();
const coinOf = id => coinById[String(id).toLowerCase()]?.sym || refuse('Choose a coin');
function move(kind, asset, amount, ref) {
  if (!amount) return;
  if ((s.cash[asset] || 0) + amount < 0) refuse('Not enough balance for that bet', { funds: true });
  s.cash[asset] = (s.cash[asset] || 0) + amount;
  s.lines.unshift({ id: ++s.id, kind, coin: asset, amount, after: s.cash[asset], t: now(), ref });
  s.lines.length = Math.min(s.lines.length, 1000);
}
function notify(kind, detail) {
  const n = { id: ++s.id, kind, detail, t: now(), seen: false };
  s.notices = [n, ...s.notices].slice(0, 40);
  dispatchEvent(new CustomEvent('vanta:notice', { detail: structuredClone(n) }));
}
function week() {
  if (s.week !== weekOf()) Object.assign(s, { week: weekOf(), tasks: {} });
  return s.week;
}
const wallet = () => ({
  balances: { ...s.cash },
  vault: { ...s.vault },
  race: null,
  wagered: s.wagered,
  rake: s.rake,
  claimed: s.claimed,
  daily: s.daily,
  week: week(),
  tasks: { ...s.tasks },
  topped: s.topped,
});
const fair = () => ({
  hash: sha256hex(s.seed.server),
  client: s.seed.client,
  nonce: s.seed.nonce,
  next: sha256hex(s.seed.next),
  old: s.old,
});

// ---- safer play ----
const used = period => {
  const from = Math.floor((now() - PERIODS[period][1]) / HOUR);
  return Object.entries(s.hours).reduce(
    (a, [h, v]) => (h > from ? { stake: a.stake + v[0], paid: a.paid + v[1], deposit: 0 } : a),
    { stake: 0, paid: 0, deposit: 0 },
  );
};
function spend(stake, paid) {
  const h = (s.hours[Math.floor(now() / HOUR)] ||= [0, 0]);
  h[0] += stake;
  h[1] += paid;
}
function visit() {
  const v = s.visits[0];
  if (v && now() - v.last < SESSION_GAP) {
    v.last = now();
    return v;
  }
  s.visits.unshift({ id: ++s.id, started: now(), last: now(), rounds: 0, staked: 0, paid: 0, reminded: now() });
  s.visits.length = Math.min(s.visits.length, 200);
  return s.visits[0];
}
function allowed() {
  if (s.excluded)
    refuse(
      s.excludedUntil > now()
        ? 'You’ve excluded yourself from playing'
        : 'Your self-exclusion is still on. You can end it in Safer play',
      { safer: true },
    );
  if (s.breakUntil > now()) refuse('You’re taking a break from playing', { safer: true });
}
function allowPlay(stake, inRound) {
  if (!inRound) {
    allowed();
    const v = visit();
    if (s.remind && now() - v.reminded >= s.remind * 6e4)
      refuse('Time for your reminder', {
        remind: { minutes: Math.round((now() - v.started) / 6e4), rounds: v.rounds, staked: v.staked, paid: v.paid },
      });
  }
  for (const [id, l] of Object.entries(s.limits)) {
    const [kind, period] = id.split(':');
    const text = breaks(kind, period, inForce(l, now()), used(period), stake);
    if (text) refuse(text, { limit: true });
  }
}
const controls = () => ({
  limits: Object.entries(s.limits)
    .map(([id, l]) => {
      const [kind, period] = id.split(':');
      const n = used(period);
      return {
        kind,
        period,
        amount: inForce(l, now()),
        ...(l.pendingAt > now() && { pending: l.pending, pendingAt: l.pendingAt }),
        used: kind === 'loss' ? Math.max(0, n.stake - n.paid) : n[kind],
      };
    })
    .filter(l => l.amount !== null || l.pendingAt),
  remind: s.remind,
  breakUntil: s.breakUntil > now() ? s.breakUntil : 0,
  excluded: s.excluded,
  excludedUntil: s.excludedUntil,
  backAt: s.backAt,
});

// ---- rounds ----
const rebuild = r =>
  replay({
    game: r.game,
    params: r.params,
    stake: r.bet,
    server: r.seed || s.seed.server,
    client: r.client,
    nonce: r.nonce,
    moves: r.moves,
  });
const describe = (r, g) => ({
  code: r.code,
  game: r.game,
  table: r.table,
  race: false,
  coin: r.coin,
  bet: r.bet,
  params: r.params,
  nonce: r.nonce,
  client: r.client,
  hash: r.hash,
  step: r.moves.length,
  t: r.t,
  ...publicView(g),
  ...(g.over && { moves: r.moves }),
  ...(r.ends && !g.over && { elapsed: now() - r.t }),
  ...(r.seed && g.over && { secret: r.seed }),
});
/** What a bet on a live table looks like until betting closes. */
const SECRET = { over: false, staked: 0, view: () => ({}), moves: () => [] };
const answers = new Map(); // finished rounds, for a request that arrives twice
/** Adds a finished bet to everything that keeps count. */
function count(game, staked, pay) {
  spend(0, pay);
  const v = visit();
  v.rounds++;
  v.staked += staked;
  v.paid += pay;
  const t = (s.totals[game] ||= { game, rounds: 0, staked: 0, paid: 0, won: 0, best: 0, top: 0 });
  t.rounds++;
  t.staked += staked;
  t.paid += pay;
  t.won += pay > staked ? 1 : 0;
  t.best = Math.max(t.best, pay / staked);
  t.top = Math.max(t.top, pay - staked);
  s.rake += rakeback(staked, s.wagered);
  s.wagered += staked;
  week();
  const rank = rankFor(s.wagered);
  if (rank.i > rankFor(s.wagered - staked).i) notify('rank', { rank: rank.name });
  for (const x of tasksWon(s.week, { game, stake: staked, pay }))
    if (!s.tasks[x.key]) {
      s.tasks[x.key] = 'ready';
      notify('task', { key: x.key, week: s.week });
    }
}
function settle(r, g) {
  s.open = s.open.filter(x => x.code !== r.code);
  move('settle', r.coin, g.pay, r.code);
  count(r.game, g.staked, g.pay);
  s.bets.unshift({
    i: ++s.id,
    id: r.code,
    g: r.game,
    table: r.table,
    race: false,
    b: g.staked,
    first: r.bet,
    p: g.pay,
    t: now(),
    n: r.nonce,
    h: r.hash,
    c: r.client,
    k: r.coin.toLowerCase(),
    note: g.note,
    params: r.params,
    moves: r.moves,
    ...(r.seed && { seed: r.seed }),
  });
  s.bets.length = Math.min(s.bets.length, 500);
  const d = describe(r, g);
  answers.set(r.code, d);
  return d;
}
function play(b, live = null) {
  const c = check(b.game, b.params, b.bet);
  const table = live ? liveById[live.id] : b.table ? tableById[b.table] : null;
  if (table && (c.main < table.min * 100 || c.stake > table.max * 100))
    refuse(`Bets at this table are $${table.min} to $${table.max}`);
  if (!live && s.open.some(r => r.game === b.game)) refuse('You have a round open in this game', { open: true });
  const coin = coinOf(b.coin);
  allowPlay(c.stake);
  const code = randomSeed().slice(0, 12).toUpperCase();
  move('bet', coin, -c.stake, code);
  spend(c.stake, 0);
  const r = {
    code,
    game: b.game,
    table: table?.id ?? null,
    coin,
    bet: c.stake,
    params: c.params,
    moves: [],
    ...(live
      ? { nonce: live.no, client: live.id, hash: live.hash, seed: live.seed }
      : { nonce: ++s.seed.nonce, client: s.seed.client, hash: sha256hex(s.seed.server) }),
    t: now(),
  };
  if (live) {
    s.live.push(r);
    return describe(r, { ...SECRET, staked: r.bet });
  }
  const g = rebuild(r);
  if (g.over) return settle(r, g);
  if (g.endsAt) r.ends = r.t + g.endsAt;
  s.open.push(r);
  return describe(r, g);
}
function step(b) {
  const r = s.open.find(x => x.code === b.code);
  if (!r) return answers.get(b.code) || refuse('That round doesn’t exist');
  const g = rebuild(r);
  if (b.step !== r.moves.length) return describe(r, g);
  const m = RULES[r.game].timed ? { a: b.move?.a, at: now() - r.t } : b.move;
  const cost = g.cost(m);
  if (cost) {
    allowPlay(cost, true);
    move('raise', r.coin, -cost, r.code);
    spend(cost, 0);
  }
  g.move(m);
  r.moves.push(m);
  return g.over ? settle(r, g) : describe(r, g);
}
const waiting = new Map();
async function wait(b) {
  const find = () => s.open.find(x => x.code === b.code);
  let r = find();
  if (r?.ends) {
    if (r.ends > now())
      await new Promise(f => {
        const t = setTimeout(f, Math.min(r.ends - now() + 1, 25000));
        waiting.set(r.code, () => (clearTimeout(t), f()));
      });
    waiting.delete(r.code);
    r = find();
    if (r && r.ends <= now()) return step({ code: r.code, step: 0, move: { a: 'end' } });
  }
  return r ? describe(r, rebuild(r)) : answers.get(b.code) || refuse('That round doesn’t exist');
}
/** Rounds with a clock carry on while the page is closed, so they settle when it comes back. */
for (const r of [...s.open]) {
  try {
    if (r.ends && r.ends <= now()) step({ code: r.code, step: 0, move: { a: 'end' } });
    else rebuild(r);
  } catch {
    s.open = s.open.filter(x => x !== r); // saved by an older version: hand the stake back
    move('bet returned', r.coin, r.bet, r.code);
  }
}

// ---- live tables: the same rounds as a server's, played for one ----
for (const r of s.live) settle(r, rebuild(r)); // left behind when the page closed
s.live = [];
const tables = {};
function turn(id) {
  const def = liveById[id] || refuse('That table doesn’t exist');
  let t = tables[id];
  if (!t || (t.phase === 'play' && t.ends <= now())) {
    const seed = randomSeed();
    const from = now();
    t = tables[id] = {
      id,
      no: (t?.no || Math.floor(from / 1000) % 100000) + 1,
      seed,
      hash: sha256hex(seed),
      phase: 'bet',
      closes: from + def.bet,
      ends: from + def.bet + def.play,
      past: t?.past || [],
      mine: [],
    };
  }
  if (t.phase === 'bet' && t.closes <= now()) {
    const r = { game: def.game, params: TOKEN_BET[def.game], bet: 1, moves: [], seed: t.seed, client: id, nonce: t.no };
    t.out = rebuild(r).view();
    t.phase = 'play';
    t.past = [{ no: t.no, out: t.out }, ...t.past].slice(0, 60);
    const bets = s.live.filter(x => x.table === id);
    s.live = s.live.filter(x => x.table !== id);
    t.mine = bets.map(x => settle(x, rebuild(x)));
    save();
    if (t.ends <= now()) return turn(id);
  }
  return t;
}
function table({ id }) {
  const t = turn(id);
  const over = t.phase === 'play';
  return {
    id,
    no: t.no,
    phase: t.phase,
    left: (over ? t.ends : t.closes) - now(),
    hash: t.hash,
    past: t.past,
    ...(over && { out: t.out, secret: t.seed }),
    mine: over ? t.mine : s.live.filter(x => x.table === id).map(r => describe(r, { ...SECRET, staked: r.bet })),
    wallet: wallet(),
  };
}
/** Every table at a glance, for the lobby. */
const tablesNow = () => ({
  list: LIVE.map(({ id }) => {
    const t = turn(id);
    return {
      id,
      no: t.no,
      phase: t.phase,
      left: (t.phase === 'play' ? t.ends : t.closes) - now(),
      past: t.past.slice(0, 12),
    };
  }),
});
function tableBet(b) {
  const t = turn(b.id);
  if (t.no !== b.no || t.phase !== 'bet') refuse('Bets are closed for this round', { late: true });
  if (s.live.filter(x => x.table === b.id).length >= 12) refuse('That’s the most bets you can add to one round');
  return play({ ...b, game: liveById[b.id].game }, t);
}

// ---- football: real matches, read from the same open source the server uses ----
const SAVED = 'vanta-football-2';
const AGAIN = 6e5;
let boards = {};
try {
  boards = JSON.parse(localStorage.getItem(SAVED)) || {};
} catch {
  /* private mode, or a damaged save */
}
const reading = {};
async function getJson(url) {
  const r = await fetch(url, { signal: AbortSignal.timeout(20000) });
  if (!r.ok) throw new Error(`${r.status}`);
  return r.json();
}
/** Whole seasons read since the page opened. Bets are settled from these: the board only shows the last week, and someone
    can come back long after their match was played. */
const seasons = {};
const seasonKey = (league, t) => `${league}-${seasonOf(t)}`;
/** Reads the season a date falls in, at most once every ten minutes. If the source can't be reached, what was there stays. */
function readSeason(league, t = now(), forBoard = false) {
  const key = seasonKey(league, t);
  const current = key === seasonKey(league, now());
  const last = seasons[key]?.read || (forBoard && boards[league]?.read) || 0;
  if (now() - last < AGAIN) return null;
  return (reading[key] ||= readLeague(getJson, league, t)
    .then(list => {
      seasons[key] = { read: now(), list };
      if (!current) return;
      boards[league] = {
        read: now(),
        list: board(list, now(), league).map(m => ({ ...m, league })),
        table: standings(list),
      };
      try {
        localStorage.setItem(SAVED, JSON.stringify(boards));
      } catch {
        /* full or blocked: it's read again next time */
      }
    })
    .catch(() => {})
    .finally(() => delete reading[key]));
}
const freshBoard = b => !!b && now() - b.read < STALE;
const matchOf = id => {
  for (const b of Object.values(boards)) {
    const m = b.list.find(x => x.id === id);
    if (m) return m;
  }
  return null;
};
/** Legs of open bets whose match should have started. */
const waitedFor = b => (b.state === 'open' ? b.legs.filter(l => !l.state && l.t < now()) : []);
/** Pays out bets whose matches are over. */
function settleSlips() {
  let paid = false;
  for (const b of s.slips) {
    const legs = waitedFor(b);
    // with no fresh copy of the season there's nothing to go on, so nothing is paid or called off
    if (!legs.length || legs.some(l => !freshBoard(seasons[seasonKey(l.league, l.t)]))) continue;
    const find = id => {
      const l = b.legs.find(x => x.m === id);
      return seasons[seasonKey(l.league, l.t)]?.list.find(m => m.id === id);
    };
    const r = settleSlip(b, find, now());
    if (r.state === 'open') continue;
    Object.assign(b, r, { settled: now() });
    move('settle', b.coin, r.pay, b.code);
    if (r.state === 'void') spend(0, r.pay);
    else count('football', b.stake, r.pay);
    notify('slip', { state: r.state, pay: r.pay, stake: b.stake, coin: b.coin, n: b.legs.length });
    paid = true;
  }
  if (!paid) return;
  save();
  dispatchEvent(new CustomEvent('vanta:wallet', { detail: structuredClone(wallet()) }));
}
async function catchUp() {
  await Promise.all(s.slips.flatMap(waitedFor).map(l => readSeason(l.league, l.t)));
  settleSlips();
}
setInterval(catchUp, AGAIN / 2);
setTimeout(catchUp, 1500);
const slipSeen = b => ({
  ...b,
  coin: b.coin.toLowerCase(),
  // a match that isn't on the board says nothing about how its leg stands
  legs:
    b.state === 'open'
      ? b.legs.map(l => (matchOf(l.m) ? settleSlip({ ...b, legs: [l] }, matchOf, now()).legs[0] : l))
      : b.legs,
});
function placeSlip({ bets, coin }) {
  if (!Object.values(boards).some(freshBoard)) refuse('Football betting is paused until the fixtures load again');
  const list = checkSlip(bets, id => (freshBoard(boards[matchOf(id)?.league]) ? matchOf(id) : null), now());
  const asset = coinOf(coin);
  const total = list.reduce((a, x) => a + x.stake, 0);
  allowPlay(total);
  if (s.slips.filter(b => b.state === 'open').length + list.length > 100)
    refuse('You can have up to 100 football bets waiting');
  const made = list.map(x => {
    const code = randomSeed().slice(0, 12).toUpperCase();
    move('bet', asset, -x.stake, code);
    return {
      id: ++s.id,
      code,
      coin: asset,
      stake: x.stake,
      most: x.most,
      pay: 0,
      state: 'open',
      t: now(),
      settled: null,
      legs: x.legs,
    };
  });
  spend(total, 0);
  const all = [...made.reverse(), ...s.slips];
  s.slips = all.filter((b, i) => b.state === 'open' || i < 200);
  return made.map(slipSeen);
}

// ---- the cashier ----
/* The same steps as the server's sandbox: an address, coins seen, blocks counted, money added. Nothing leaves the device,
   and every address starts with SANDBOX, so none can be mistaken for a real one. */
const BLOCK = 1900;
const letters = n =>
  Array.from(crypto.getRandomValues(new Uint8Array(n)), b => (b & 255).toString(16).padStart(2, '0')).join('');
const cash = b => {
  const coin = coinOf(b.coin);
  const amount = b.amount ?? PAY_MIN;
  if (!Number.isInteger(amount) || amount < PAY_MIN || amount > PAY_MAX) refuse('Amounts are $10 to $50,000');
  return { coin, amount, net: netOf(coin.toLowerCase(), b.net) };
};
const tellPayment = p =>
  dispatchEvent(new CustomEvent('vanta:payment', { detail: { ...structuredClone(p), wallet: wallet() } }));
function blockFound(code) {
  const p = s.pays.find(x => x.code === code);
  if (!p || !['confirming', 'sending'].includes(p.state)) return;
  if (p.way === 'out') {
    const lost = /FAIL$/i.test(p.address);
    if (lost) move('withdrawal returned', p.coin, p.amount, p.code);
    Object.assign(
      p,
      lost
        ? { state: 'failed', reason: 'It couldn’t be sent, so it’s back in your wallet' }
        : { state: 'done', settled: p.amount },
    );
  } else if (++p.conf >= p.need) {
    p.state = 'done';
    move('deposit', p.coin, p.settled, p.code);
  } else setTimeout(blockFound, BLOCK, code);
  if (['done', 'failed'].includes(p.state))
    notify('payment', { way: p.way, state: p.state, coin: p.coin, amount: p.settled || p.amount, code: p.code });
  save();
  tellPayment(p);
}
for (const p of s.pays) if (['confirming', 'sending'].includes(p.state)) setTimeout(blockFound, BLOCK, p.code);
function newPayment(p) {
  s.pays.unshift({ code: 'p' + letters(6), settled: null, reason: null, conf: 0, made: now(), ...p });
  s.pays.length = Math.min(s.pays.length, 60);
  return s.pays[0];
}

// ---- the calls ----
const page = (list, before, max) => {
  const l = list.filter(x => !before || (x.i || x.id) < +before).slice(0, max);
  return { list: l, more: l.length === max ? l.at(-1).i || l.at(-1).id : null };
};
const GET = {
  start: () => ({
    me: {
      name: null,
      role: 'player',
      coin: s.coin,
      favs: s.favs,
      wallet: wallet(),
      open: s.open.map(r => describe(r, rebuild(r))),
      fair: fair(),
      safer: controls(),
      policy: POLICY.demo,
    },
  }),
  bets: x =>
    page(
      s.bets
        .filter(b => (!x.game || b.g === x.game) && (x.only !== 'wins' || b.p > b.b))
        .map(b => ({ ...b, sealed: !b.seed && !s.old.some(o => o.hash === b.h) })),
      x.before,
      40,
    ),
  table,
  tables: tablesNow,
  football: async x => {
    const id = Object.hasOwn(LEAGUES, String(x.league)) ? x.league : Object.keys(LEAGUES)[0];
    await readSeason(id, now(), true);
    const b = boards[id];
    return { league: id, read: b?.read || 0, open: freshBoard(b), list: b?.list || [], table: b?.table || [] };
  },
  slips: async x => {
    await catchUp();
    const { list, more } = page(s.slips, x.before, 40);
    return { list: list.map(slipSeen), more };
  },
  overview: () => {
    const days = {};
    for (const [h, v] of Object.entries(s.hours)) {
      if (h * HOUR < now() - 30 * DAY) continue;
      const d = (days[new Date(h * HOUR).toISOString().slice(0, 10)] ||= { staked: 0, paid: 0 });
      d.staked += v[0];
      d.paid += v[1];
    }
    return {
      games: Object.values(s.totals).sort((a, b) => b.staked - a.staked),
      days,
      paidIn: null,
      paidOut: null,
      rewards: null,
    };
  },
  visits: x => page(s.visits, x.before, 30),
  transactions: x =>
    page(
      s.lines.filter(l => !x.only || (x.only === 'bets') === ['bet', 'raise', 'settle'].includes(l.kind)),
      x.before,
      40,
    ),
  safer: controls,
  payments: () => ({ list: s.pays.slice(0, 60) }),
  notices: () => ({ list: s.notices }),
  popular: () => ({ list: [] }), // there's nobody else here to count
};
const POST = {
  play: b => ({ round: play(b), wallet: wallet() }),
  'table/bet': b => ({ round: tableBet(b), wallet: wallet() }),
  slip: b => ({ bets: placeSlip(b), wallet: wallet() }),
  move: b => {
    const round = step(b);
    if (round.over) waiting.get(b.code)?.();
    return { round, wallet: wallet() };
  },
  wait: async b => ({ round: await wait(b), wallet: wallet() }),
  rotate(b) {
    if (s.open.length) refuse('Finish your open games first');
    s.old.unshift({ hash: sha256hex(s.seed.server), server: s.seed.server, client: s.seed.client, bets: s.seed.nonce });
    s.old.length = Math.min(s.old.length, 30);
    s.seed = {
      server: s.seed.next,
      client:
        String(b.client || '')
          .trim()
          .slice(0, 40) || word(),
      nonce: 0,
      next: randomSeed(),
    };
    return fair();
  },
  claim({ what, key, coin }) {
    allowed();
    const asset = coinOf(coin);
    let amount = 0;
    if (what === 'daily') {
      if (now() < s.daily + DAY) refuse('You’ve already had today’s drop');
      s.daily = now();
      amount = rankFor(s.wagered).daily;
    } else if (what === 'rake') {
      amount = Math.floor(s.rake / RAKE_UNIT);
      if (amount < 100) refuse('Rakeback can be claimed from $1');
      s.rake -= amount * RAKE_UNIT;
    } else if (what === 'rank') {
      amount = rankPrize(s.wagered, s.claimed) || refuse('There’s no prize waiting');
      s.claimed = rankFor(s.wagered).i;
    } else if (what === 'task') {
      const t = tasksFor(week()).find(x => x.key === key);
      if (s.tasks[key] !== 'ready' || !t) refuse('That challenge isn’t ready to claim');
      s.tasks[key] = 'claimed';
      amount = t.prize;
    } else if (what === 'refill') {
      amount = Math.max(
        0,
        1000000 -
          Object.values(s.cash).reduce((a, b) => a + b, 0) -
          [...s.open, ...s.live].reduce((a, r) => a + r.bet, 0) -
          s.slips.reduce((a, b) => a + (b.state === 'open' ? b.stake : 0), 0),
      );
      if (!amount) refuse('Your demo wallet is already full');
    }
    move(
      { daily: 'daily drop', rake: 'rakeback', rank: 'rank prize', task: 'challenge', refill: 'demo top-up' }[what],
      asset,
      amount,
    );
    return { amount, wallet: wallet() };
  },
  swap({ from, to, amount }) {
    const [a, b] = [coinOf(from), coinOf(to)];
    if (a === b || !Number.isInteger(amount) || amount < 1) refuse('Enter an amount to swap');
    if (s.cash[a] < amount) refuse('You don’t have that much to swap');
    move('swap', a, -amount);
    move('swap', b, amount);
    return { wallet: wallet() };
  },
  deposit(b) {
    allowed();
    const { coin, amount, net } = cash(b);
    const any = b.amount === undefined;
    const open = any && s.pays.find(p => p.any && p.state === 'waiting' && p.coin === coin && p.net === net[0]);
    return {
      payment:
        open ||
        newPayment({
          way: 'in',
          state: 'waiting',
          coin,
          amount,
          any,
          net: net[0],
          need: net[2],
          address: `SANDBOX-${coin}-${letters(10)}`,
          tag: coin === 'XRP' ? String(1e8 + Math.floor(Math.random() * 9e8)) : null,
        }),
    };
  },
  'sandbox/pay'({ code, amount }) {
    allowed();
    const p = s.pays.find(x => x.code === code && x.way === 'in') || refuse('That deposit doesn’t exist');
    if (p.state !== 'waiting') refuse('That deposit has already been paid');
    Object.assign(p, { state: 'confirming', settled: cash({ coin: p.coin, amount: amount ?? p.amount }).amount });
    setTimeout(blockFound, BLOCK, p.code);
    return { payment: p };
  },
  withdraw(b) {
    const { coin, amount, net } = cash(b);
    const address = String(b.address || '').trim();
    if (!/^SANDBOX-[A-Za-z0-9-]{4,60}$/.test(address))
      refuse('These are test funds, so only addresses that start with SANDBOX- are accepted. Never enter a real one');
    if ((s.cash[coin] || 0) < amount) refuse('You don’t have that much in this coin');
    const p = newPayment({ way: 'out', state: 'sending', coin, amount, net: net[0], need: 1, address, tag: null });
    move('withdrawal', coin, -amount, p.code);
    setTimeout(blockFound, BLOCK * 2, p.code);
    return { payment: p, wallet: wallet() };
  },
  vault({ coin, amount, way }) {
    const c = coinOf(coin);
    if (!Number.isSafeInteger(amount) || amount < 1) refuse('Enter an amount');
    if (way === 'in') {
      if ((s.cash[c] || 0) < amount) refuse('You don’t have that much in this coin');
      move('vault in', c, -amount);
      s.vault[c] = (s.vault[c] || 0) + amount;
    } else {
      if ((s.vault[c] || 0) < amount) refuse('Your vault doesn’t hold that much');
      s.vault[c] -= amount;
      move('vault out', c, amount);
    }
    return { wallet: wallet() };
  },
  prefer(b) {
    if (b.coin) s.coin = coinOf(b.coin).toLowerCase();
    if (b.favs) s.favs = b.favs;
    return {};
  },
  'safer/limit'({ kind, period, amount }) {
    if (!LIMITS[kind] || !PERIODS[period] || kind === 'deposit') refuse('Unknown limit');
    if (amount !== null && !(Number.isInteger(amount) && amount >= 0)) refuse('Enter an amount in dollars');
    const id = `${kind}:${period}`;
    if (s.limits[id] || amount !== null) s.limits[id] = changeLimit(s.limits[id], amount, now());
    return controls();
  },
  'safer/remind': ({ minutes }) => (
    REMINDERS.includes(minutes) || refuse('Choose one of the reminder times'),
    (s.remind = minutes),
    {}
  ),
  'safer/seen': () => ((visit().reminded = now()), {}),
  'safer/break': ({ ms }) => (
    BREAKS.some(b => b[0] === ms) || refuse('Choose how long'),
    (s.breakUntil = Math.max(s.breakUntil, now() + ms)),
    {}
  ),
  'safer/exclude': ({ ms }) => (
    EXCLUSIONS.some(e => e[0] === ms) || refuse('Choose how long'),
    Object.assign(s, { excluded: true, excludedUntil: Math.max(s.excludedUntil, now() + ms), backAt: null }),
    {}
  ),
  'safer/return'() {
    if (s.excludedUntil > now()) refuse('Your self-exclusion hasn’t ended yet');
    if (!s.backAt) s.backAt = now() + COOLING;
    else if (s.backAt <= now()) Object.assign(s, { excluded: false, backAt: null });
    else refuse('You can come back once the last day is up');
    return {};
  },
  'notices/seen': () => (s.notices.forEach(n => (n.seen = true)), {}),
  wipe() {
    if (s.excluded || s.breakUntil > now()) refuse('You can start over once your break ends');
    const keep = { limits: s.limits, remind: s.remind, favs: s.favs, hours: s.hours };
    s = { ...fresh(), ...keep };
    return {};
  },
};
/** Works on a copy, so a refused call leaves nothing half done. */
async function run(table, path, arg) {
  const [name, query] = path.split('?');
  if (!Object.hasOwn(table, name)) throw new ApiError('This needs a Vanta server', { status: 404 });
  const before = JSON.stringify(s);
  try {
    const out = await table[name](arg || Object.fromEntries(new URLSearchParams(query)));
    if (table === POST) save();
    return structuredClone(out);
  } catch (e) {
    if (table === POST && name !== 'wait') s = JSON.parse(before);
    if (e instanceof RuleError) throw new ApiError(e.message, { status: 400 });
    if (e instanceof SlipError) throw new ApiError(e.message, { status: e.info?.moved ? 409 : 400, ...e.info });
    throw e;
  }
}
addEventListener('pagehide', save);
export const local = { online: false, get: path => run(GET, path), post: (path, body) => run(POST, path, body || {}) };
