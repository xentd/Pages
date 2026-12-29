/* Betting. The server picks the result, holds the stake, works out the payout and writes it all down in one step.
   The page only ever sends choices, and is only ever told what the player is allowed to know. */
import { EventEmitter, once } from 'node:events';
import { q, atomic } from './db.mjs';
import { account, post, HOUSE, VAULT } from './ledger.mjs';
import { config } from './config.mjs';
import { code as newCode, limit, refuse } from './util.mjs';
import { takeNonce, seedById, secretOf } from './fair.mjs';
import { allowPlay, spend, visitFor } from './safer.mjs';
import { tellBet } from './live.mjs';
import { check, replay, publicView, RULES, RuleError } from '../js/core/games.js';
import { liveById, tableById } from '../js/core/catalog.js';
import { coinById } from '../js/core/coins.js';
import { rakeback, rankFor, tasksWon, weekOf } from '../js/core/rewards.js';
import { notify } from './notices.mjs';
import { POLICY } from '../js/core/safer.js';
import { SLOTS } from '../js/core/slots.js';

export const policy = config.rules === 'uk' ? POLICY.live : POLICY.test;
const settled = new EventEmitter().setMaxListeners(0);
const byCode = (user, code) =>
  q('SELECT * FROM rounds WHERE user=? AND code=? AND live IS NULL').get(user, String(code || '')) ||
  refuse(404, 'That round doesn’t exist');

/** Turns a broken rule into a message for the player, and leaves real faults alone. */
const rules = f => {
  try {
    return f();
  } catch (e) {
    if (e instanceof RuleError) refuse(400, e.message);
    throw e;
  }
};
const rebuild = (row, moves = JSON.parse(row.moves)) => {
  const seed = seedById(row.seed);
  return replay({
    game: row.game,
    params: JSON.parse(row.params),
    stake: row.bet,
    server: secretOf(seed),
    client: row.client,
    nonce: row.nonce,
    moves,
  });
};
const accounts = row => ({
  cash: account(row.user, row.book, row.asset, 'cash', row.season),
  stakes: account(HOUSE, row.book, row.asset, 'stakes', row.season),
  bank: account(HOUSE, row.book, row.asset, 'bank', row.season),
});

export function walletOf(user) {
  const balances = {};
  const vault = {};
  for (const a of q("SELECT asset,balance,season FROM accounts WHERE owner=? AND book='test' AND kind='cash'").all(
    user,
  ))
    (a.season === VAULT ? vault : balances)[a.asset] = a.balance;
  const r = q('SELECT * FROM rewards WHERE user=?').get(user);
  const week = weekOf();
  return {
    balances,
    vault,
    race:
      q("SELECT balance FROM accounts WHERE owner=? AND book='race' AND kind='cash' AND season=?").get(user, week)
        ?.balance ?? null,
    wagered: r.wagered,
    rake: r.rake,
    claimed: r.claimed,
    daily: r.daily_at,
    week,
    tasks: Object.fromEntries(
      q('SELECT key,claimed FROM tasks WHERE user=? AND week=?')
        .all(user, week)
        .map(t => [t.key, t.claimed ? 'claimed' : 'ready']),
    ),
  };
}
/** Everything a page needs to draw a round. */
const HIDDEN = row => ({ over: false, staked: row.staked, view: {}, can: [] });
export function describe(row, r) {
  const seed = seedById(row.seed);
  // a bet waiting on a live table: the result exists, and nobody may see it until betting closes
  const wait = row.live && row.state === 'open';
  r ??= wait ? null : rebuild(row);
  return {
    code: row.code,
    game: row.game,
    table: row.tbl,
    race: row.book === 'race',
    coin: row.asset,
    bet: row.bet,
    params: JSON.parse(row.params),
    nonce: row.nonce,
    client: row.client,
    hash: seed.hash,
    step: JSON.parse(row.moves).length,
    t: row.started,
    ...(wait ? HIDDEN(row) : publicView(r)),
    ...(r?.over && { moves: JSON.parse(row.moves) }),
    ...(row.live && !wait && { secret: secretOf(seed) }),
    ...(row.ends && row.state === 'open' && { elapsed: Date.now() - row.started }),
  };
}

function raise(row, amount, ref) {
  const a = accounts(row);
  if (a.cash.balance < amount) refuse(400, 'Not enough balance for that bet', { funds: true });
  post(ref === row.code ? 'bet' : 'raise', row.user, ref, [
    [a.cash, -amount],
    [a.stakes, amount],
  ]);
}

function finish(row, r) {
  const now = Date.now();
  const a = accounts(row);
  post('settle', row.user, row.code, [
    [a.stakes, -r.staked],
    [a.cash, r.pay],
    [a.bank, r.staked - r.pay],
  ]);
  q("UPDATE rounds SET state='done', pay=?, note=?, ended=? WHERE id=?").run(r.pay, r.note, now, row.id);
  count({
    user: row.user,
    book: row.book,
    season: row.season,
    visit: row.visit,
    game: row.game,
    staked: r.staked,
    pay: r.pay,
  });
}
/** Adds a finished bet to everything that keeps count: totals, limits, the visit, rank, rakeback and challenges. */
export function count({ user, book = 'test', season = 0, visit, game, staked, pay }) {
  const now = Date.now();
  const mult = pay / staked;
  q(`INSERT INTO totals(user,book,game,rounds,staked,paid,won,best,top) VALUES(?,?,?,1,?,?,?,?,?)
     ON CONFLICT DO UPDATE SET rounds=rounds+1, staked=staked+excluded.staked, paid=paid+excluded.paid, won=won+excluded.won, best=MAX(best,excluded.best), top=MAX(top,excluded.top)`).run(
    user,
    book,
    game,
    staked,
    pay,
    pay > staked ? 1 : 0,
    mult,
    Math.max(0, pay - staked),
  );
  if (book === 'race')
    return q('UPDATE race SET rounds=rounds+1, best=MAX(best,?) WHERE week=? AND user=?').run(mult, season, user);
  spend(user, { paid: pay });
  q('UPDATE visits SET rounds=rounds+1, staked=staked+?, paid=paid+? WHERE id=?').run(staked, pay, visit);
  const { wagered } = q('SELECT wagered FROM rewards WHERE user=?').get(user);
  q('UPDATE rewards SET wagered=wagered+?, rake=rake+? WHERE user=?').run(staked, rakeback(staked, wagered), user);
  const rank = rankFor(wagered + staked);
  if (rank.id !== rankFor(wagered).id) notify(user, 'rank', { rank: rank.name });
  for (const t of tasksWon(weekOf(now), { game, stake: staked, pay }))
    if (q('INSERT OR IGNORE INTO tasks(user,week,key) VALUES(?,?,?)').run(user, weekOf(now), t.key).changes)
      notify(user, 'task', { key: t.key, week: weekOf(now) });
}
/** After the step is saved: let waiting pages know, and add the bet to the live list. */
function announce(row, r) {
  settled.emit(row.code);
  if (row.book !== 'test') return;
  const u = q('SELECT name,hidden FROM users WHERE id=?').get(row.user);
  tellBet({
    id: row.code,
    name: u.hidden ? null : u.name,
    game: row.game,
    bet: r.staked,
    pay: r.pay,
    coin: row.asset,
    t: Date.now(),
  });
}

/** Places a bet. `live` is the round of a live table it belongs to, whose result comes later. */
export function start(u, b, live = null) {
  limit('bets' + u.id, 24, 2000);
  if (typeof b.key !== 'string' || !/^[\w-]{8,40}$/.test(b.key)) refuse(400, 'Bad request');
  const again = q('SELECT * FROM rounds WHERE user=? AND key=?').get(u.id, b.key);
  if (again) return { round: describe(again), wallet: walletOf(u.id) }; // the same request sent twice is one bet
  const c = rules(() => check(b.game, b.params, b.bet));
  const race = b.race === true && !live;
  const table = live ? liveById[live.tbl] : b.table ? tableById[b.table] : null;
  if (!live && b.table && (table?.game !== b.game || race)) refuse(400, 'That table doesn’t exist');
  if (table && (c.main < table.min * 100 || c.stake > table.max * 100))
    refuse(400, `Bets at this table are $${table.min} to $${table.max}`);
  if (policy.slotStake && Object.hasOwn(SLOTS, b.game) && c.stake > policy.slotStake)
    refuse(400, `Slots are limited to ${policy.slotStake / 100} a spin`);
  if (c.params.buy && !policy.buy) refuse(400, 'Buying a feature is switched off');
  if (c.params.pace > 1 && !policy.fast) refuse(400, 'Faster play is switched off');
  const asset = race ? 'RACE' : coinById[String(b.coin).toLowerCase()]?.sym || refuse(400, 'Choose a coin');
  let row, r;
  atomic(() => {
    allowPlay(u, race ? 0 : c.stake);
    if (live) stillOpen(live, u.id);
    else if (
      q("SELECT 1 FROM rounds WHERE user=? AND game=? AND book=? AND state='open' AND live IS NULL").get(
        u.id,
        b.game,
        race ? 'race' : 'test',
      )
    )
      refuse(409, 'You have a round open in this game', { open: true });
    if (
      q("SELECT COUNT(DISTINCT COALESCE(-live,id)) n FROM rounds WHERE user=? AND state='open' AND live IS NOT ?").get(
        u.id,
        live?.id ?? null,
      ).n >= policy.together
    )
      refuse(400, 'Finish your open game first');
    if (
      !live &&
      policy.cycle &&
      q('SELECT 1 FROM rounds WHERE user=? AND started>?').get(u.id, Date.now() - policy.cycle)
    )
      refuse(429, `Rounds are at least ${policy.cycle / 1000} seconds apart`, { cycle: true });
    if (race) enterRace(u.id);
    const seed = live ? { ...seedById(live.seed), nonce: live.no } : takeNonce(u.id);
    const code = newCode(12);
    q(
      'INSERT INTO rounds(code,key,user,visit,game,tbl,book,asset,season,seed,client,nonce,params,bet,staked,started,live) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)',
    ).run(
      code,
      b.key,
      u.id,
      visitFor(u).id,
      b.game,
      table?.id ?? null,
      race ? 'race' : 'test',
      asset,
      race ? weekOf() : 0,
      seed.id,
      seed.client,
      seed.nonce,
      JSON.stringify(c.params),
      c.stake,
      c.stake,
      Date.now(),
      live?.id ?? null,
    );
    row = q('SELECT * FROM rounds WHERE code=?').get(code);
    raise(row, c.stake, code);
    if (!race) spend(u.id, { stake: c.stake });
    if (live) return;
    r = rebuild(row);
    if (r.over) finish(row, r);
    else if (r.endsAt) {
      row.ends = row.started + r.endsAt;
      q('UPDATE rounds SET ends=? WHERE id=?').run(row.ends, row.id);
    }
    row = q('SELECT * FROM rounds WHERE id=?').get(row.id);
  });
  if (r?.over) announce(row, r);
  return { round: describe(row, r), wallet: walletOf(u.id) };
}

/** The most separate bets one player can add to a live round. */
const LIVE_BETS = 12;
function stillOpen(live, user) {
  const now = q('SELECT state,closes FROM live WHERE id=?').get(live.id);
  if (now.state !== 'bet' || now.closes <= Date.now()) refuse(409, 'Bets are closed for this round', { late: true });
  if (q('SELECT COUNT(*) n FROM rounds WHERE live=? AND user=?').get(live.id, user).n >= LIVE_BETS)
    refuse(400, 'That’s the most bets you can add to one round');
}
/** Pays out every bet on a live round, all in the caller's one step. Returns what to announce once that's saved. */
export function settleLive(live) {
  const done = [];
  for (const row of q("SELECT * FROM rounds WHERE live=? AND state='open'").all(live.id)) {
    const r = rebuild(row);
    finish(row, r);
    done.push([row, r]);
  }
  return () => done.forEach(([row, r]) => announce(row, r));
}
export const liveBets = (live, user) =>
  q('SELECT * FROM rounds WHERE live=? AND user=? ORDER BY id')
    .all(live, user)
    .map(r => describe(r));

/** Plays one move. `step` is how many moves the page has seen, so a repeat or a late tap changes nothing. */
function play(row, step, move) {
  let r;
  atomic(() => {
    row = q('SELECT * FROM rounds WHERE id=?').get(row.id);
    r = rebuild(row);
    const moves = JSON.parse(row.moves);
    if (row.state === 'done' || step !== moves.length) return;
    const m = RULES[row.game].timed ? { a: move?.a, at: Date.now() - row.started } : cleanMove(move);
    const cost = rules(() => r.cost(m));
    if (cost) {
      if (row.book === 'test') {
        allowPlay(q('SELECT * FROM users WHERE id=?').get(row.user), cost, true);
        spend(row.user, { stake: cost });
      }
      raise(row, cost, `${row.code}:${step}`);
    }
    rules(() => r.move(m));
    q('UPDATE rounds SET moves=?, staked=? WHERE id=?').run(JSON.stringify([...moves, m]), r.staked, row.id);
    if (r.over) finish({ ...row, staked: r.staked }, r);
  });
  const now = q('SELECT * FROM rounds WHERE id=?').get(row.id);
  if (now.state === 'done' && row.state === 'open') announce(now, r);
  return now;
}
/** Only the fields a move can have, so nothing else a page sends is ever stored. */
const cleanMove = m => ({
  a: String(m?.a || '').slice(0, 12),
  ...(Number.isInteger(m?.i) && { i: m.i }),
  ...(Array.isArray(m?.hold) && { hold: m.hold.slice(0, 5) }),
});

export function move(u, b) {
  limit('moves' + u.id, 40, 2000);
  const row = play(byCode(u.id, b.code), b.step, b.move);
  return { round: describe(row), wallet: walletOf(u.id) };
}
/** Holds the line until a timed round ends, so the page learns about a crash the moment it happens and no sooner. */
export async function wait(u, b) {
  limit('wait' + u.id, 120, 6e4);
  let row = byCode(u.id, b.code);
  if (row.state === 'open' && row.ends) {
    const left = row.ends - Date.now();
    if (left > 0) {
      const stop = new AbortController();
      await Promise.race([
        once(settled, row.code, { signal: stop.signal }).catch(() => {}),
        new Promise(f => setTimeout(f, Math.min(left + 1, 25000))),
      ]);
      stop.abort();
    }
    row = byCode(u.id, b.code);
    if (row.state === 'open' && row.ends <= Date.now()) row = play(row, 0, { a: 'end' });
  }
  return { round: describe(row), wallet: walletOf(u.id) };
}
/** Settles timed rounds nobody is watching. */
export function sweep() {
  for (const row of q("SELECT * FROM rounds WHERE state='open' AND ends IS NOT NULL AND ends<=?").all(Date.now()))
    play(row, 0, { a: 'end' });
}

export const openRounds = user =>
  q("SELECT * FROM rounds WHERE user=? AND state='open' AND live IS NULL ORDER BY id")
    .all(user)
    .map(r => describe(r));
const line = r => ({
  id: r.code,
  g: r.game,
  table: r.tbl,
  race: r.book === 'race',
  b: r.staked,
  first: r.bet,
  p: r.pay,
  t: r.ended,
  n: r.nonce,
  h: r.hash,
  c: r.client,
  k: r.asset.toLowerCase(),
  note: r.note,
  params: JSON.parse(r.params),
  moves: JSON.parse(r.moves),
  sealed: r.revealed !== 'revealed',
  ...(r.live && { seed: secretOf(r) }),
});
export function history(user, { before, game, only }) {
  const id = Math.max(0, Number(before) || 0) || Number.MAX_SAFE_INTEGER;
  const rows = q(
    `SELECT r.*, s.hash, s.secret, s.state revealed FROM rounds r JOIN seeds s ON s.id=r.seed WHERE r.user=? AND r.state='done' AND r.id<? AND (?='' OR r.game=?) AND (?='' OR (?='wins' AND r.pay>r.staked) OR (?='race' AND r.book='race')) ORDER BY r.id DESC LIMIT 40`,
  ).all(user, id, game || '', game || '', only || '', only || '', only || '');
  return { list: rows.map(line), more: rows.length === 40 ? rows.at(-1).id : null };
}
const shown = rows =>
  rows.map(r => ({
    id: r.code,
    name: r.hidden ? null : r.name,
    game: r.game,
    bet: r.staked,
    pay: r.pay,
    coin: r.asset,
    t: r.ended,
  }));
/** Real bets by real accounts, and nothing else. An empty list stays empty. */
export const feed = () => ({
  latest: shown(
    q(
      "SELECT r.*,u.name,u.hidden FROM rounds r INDEXED BY rounds_recent JOIN users u ON u.id=r.user WHERE r.state='done' AND r.book='test' ORDER BY r.ended DESC LIMIT 12",
    ).all(),
  ),
  top: shown(
    q(
      "SELECT r.*,u.name,u.hidden FROM rounds r INDEXED BY rounds_recent JOIN users u ON u.id=r.user WHERE r.state='done' AND r.book='test' AND r.ended>? AND r.pay>r.staked ORDER BY r.pay-r.staked DESC LIMIT 12",
    ).all(Date.now() - 864e5),
  ),
});

let popularAt = 0;
let popularList = [];
/** What people have really been playing this week, counted by person first so one busy player can't decide it. */
export function popular() {
  if (Date.now() - popularAt > 3e5) {
    popularAt = Date.now();
    popularList = q(
      "SELECT game, COUNT(DISTINCT user) people, COUNT(*) rounds FROM rounds INDEXED BY rounds_recent WHERE state='done' AND book='test' AND ended>? GROUP BY game ORDER BY people DESC, rounds DESC",
    ).all(Date.now() - 7 * 864e5);
  }
  return { list: popularList };
}

export const RACE_START = 1000000;
/** Every player starts each week's race with the same credits. They can't be bought, sent or paid out. */
export function enterRace(user) {
  const week = weekOf();
  atomic(() => {
    if (!q('INSERT OR IGNORE INTO race(week,user) VALUES(?,?)').run(week, user).changes) return;
    post('race entry', user, `race:${week}:${user}`, [
      [account(user, 'race', 'RACE', 'cash', week), RACE_START],
      [account(HOUSE, 'race', 'RACE', 'rewards', week), -RACE_START],
    ]);
  });
}
