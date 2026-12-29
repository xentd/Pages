/* Bets on real football. The server reads fixtures and scores itself, sets the prices, and pays out once the final score is
   in. A page only ever sends which bets it wants and the prices it was shown. */
import { q, atomic } from './db.mjs';
import { account, post, HOUSE } from './ledger.mjs';
import { config } from './config.mjs';
import { code as newCode, limit, refuse } from './util.mjs';
import { allowPlay, spend, visitFor } from './safer.mjs';
import { count, walletOf } from './play.mjs';
import { notify } from './notices.mjs';
import { tell } from './live.mjs';
import { status } from './status.mjs';
import { coinById } from '../js/core/coins.js';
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
} from '../js/core/football.js';

const open = config.sportsFeed !== 'off';
const matchOf = r => ({
  id: r.id,
  league: r.league,
  t: r.t,
  home: r.home,
  away: r.away,
  round: r.round,
  ...(r.gh !== null && { score: [r.gh, r.ga] }),
});
const find = id => {
  const r = Number.isSafeInteger(id) && q('SELECT * FROM matches WHERE id=?').get(id);
  return r ? matchOf(r) : null;
};

// ---- reading the matches ----
const boards = {}; // league -> { read, list }
const readAt = league => q('SELECT read FROM feeds WHERE league=?').get(league)?.read || 0;
function build(league, matches, read) {
  boards[league] = {
    read,
    list: board(matches, Date.now(), league).map(m => ({ ...m, league })),
    table: standings(matches),
  };
}
async function get(url) {
  const r = await fetch(url, { signal: AbortSignal.timeout(20000), headers: { accept: 'application/json' } });
  if (!r.ok) throw new Error(`${url} answered ${r.status}`);
  return r.json();
}
async function refresh(league) {
  const list = await readLeague(get, league, Date.now(), config.sportsFeed);
  const now = Date.now();
  atomic(() => {
    for (const m of list)
      q(
        `INSERT INTO matches(id,league,t,home,away,round,gh,ga) VALUES(?,?,?,?,?,?,?,?)
         ON CONFLICT(id) DO UPDATE SET t=excluded.t, home=excluded.home, away=excluded.away, round=excluded.round, gh=excluded.gh, ga=excluded.ga WHERE league=excluded.league`,
      ).run(m.id, league, m.t, m.home, m.away, m.round, m.score?.[0] ?? null, m.score?.[1] ?? null);
    q('INSERT INTO feeds(league,read) VALUES(?,?) ON CONFLICT DO UPDATE SET read=excluded.read').run(league, now);
  });
  build(league, list, now);
}
/** After a restart, the last list read is used until a new one arrives. */
for (const league of Object.keys(LEAGUES)) {
  const from = Date.UTC(seasonOf(Date.now()), 6, 1);
  const list = q('SELECT * FROM matches WHERE league=? AND t>=? ORDER BY t,id').all(league, from).map(matchOf);
  if (list.length) build(league, list, readAt(league));
}
const HALF_HOUR = 18e5;
const tried = {};
/** The source is run by volunteers, so it's asked twice an hour, and every five minutes only while a match is being played. */
function due(league) {
  const now = Date.now();
  const playing = boards[league]?.list.some(m => m.t <= now && !m.score && m.t > now - HALF_HOUR * 8);
  return now - (tried[league] || 0) >= (playing ? 3e5 : HALF_HOUR) / config.sportsPace;
}
let busy = false;
export async function tick() {
  if (busy) return;
  busy = true;
  try {
    for (const league of open ? Object.keys(LEAGUES) : [])
      if (due(league)) {
        tried[league] = Date.now();
        await refresh(league).catch(e => console.error(new Date().toISOString(), 'football', league, e.message));
      }
    if (!status.frozen) settleAll();
  } finally {
    busy = false;
  }
}

// ---- what pages see ----
const fresh = b => !!b && Date.now() - b.read < STALE;
export function league(name) {
  const id = Object.hasOwn(LEAGUES, String(name)) ? name : Object.keys(LEAGUES)[0];
  const b = boards[id];
  return { league: id, read: b?.read || 0, open: open && fresh(b), list: b?.list || [], table: b?.table || [] };
}
const shown = b => {
  const row = { ...b, legs: JSON.parse(b.legs) };
  const legs = b.state === 'open' ? settleSlip(row, find, Date.now(), config.sportsPace).legs : row.legs;
  return {
    id: b.id,
    code: b.code,
    coin: b.asset.toLowerCase(),
    stake: b.stake,
    most: b.most,
    pay: b.pay,
    state: b.state,
    t: b.t,
    settled: b.settled,
    legs,
  };
};
export function slips(user, before) {
  const rows = q('SELECT * FROM slips WHERE user=? AND id<? ORDER BY id DESC LIMIT 40').all(
    user,
    Number(before) || Number.MAX_SAFE_INTEGER,
  );
  return { list: rows.map(shown), more: rows.length === 40 ? rows.at(-1).id : null };
}

// ---- betting ----
/** How many bets one player can have waiting. */
const MOST_OPEN = 100;
const books = (user, asset) => ({
  cash: account(user, 'test', asset, 'cash'),
  stakes: account(HOUSE, 'test', asset, 'stakes'),
  bank: account(HOUSE, 'test', asset, 'bank'),
});
export function place(u, b) {
  limit('slips' + u.id, 12, 1e4);
  if (typeof b.key !== 'string' || !/^[\w-]{8,40}$/.test(b.key)) refuse(400, 'Bad request');
  const sent = () => q('SELECT * FROM slips WHERE user=? AND key=? ORDER BY no').all(u.id, b.key).map(shown);
  const again = sent();
  if (again.length) return { bets: again, wallet: walletOf(u.id) }; // the same request sent twice is one bet
  const asset = coinById[String(b.coin).toLowerCase()]?.sym || refuse(400, 'Choose a coin');
  const onBoard = id => {
    for (const x of Object.values(boards)) {
      const m = fresh(x) && x.list.find(y => y.id === id);
      if (m) return m;
    }
    return null;
  };
  if (!open || !Object.values(boards).some(fresh))
    refuse(503, 'Football betting is paused until the fixtures load again');
  let bets;
  try {
    bets = checkSlip(b.bets, onBoard, Date.now());
  } catch (e) {
    if (e instanceof SlipError) refuse(e.info?.moved ? 409 : 400, e.message, e.info);
    throw e;
  }
  const total = bets.reduce((a, x) => a + x.stake, 0);
  atomic(() => {
    allowPlay(u, total);
    if (q("SELECT COUNT(*) n FROM slips WHERE user=? AND state='open'").get(u.id).n + bets.length > MOST_OPEN)
      refuse(400, `You can have up to ${MOST_OPEN} football bets waiting`);
    if (books(u.id, asset).cash.balance < total) refuse(400, 'Not enough balance for that bet', { funds: true });
    const visit = visitFor(u).id;
    bets.forEach((x, no) => {
      const code = newCode(12);
      q('INSERT INTO slips(code,key,no,user,visit,asset,legs,stake,most,t) VALUES(?,?,?,?,?,?,?,?,?,?)').run(
        code,
        b.key,
        no,
        u.id,
        visit,
        asset,
        JSON.stringify(x.legs),
        x.stake,
        x.most,
        Date.now(),
      );
      const a = books(u.id, asset);
      post('bet', u.id, code, [
        [a.cash, -x.stake],
        [a.stakes, x.stake],
      ]);
    });
    spend(u.id, { stake: total });
  });
  return { bets: sent(), wallet: walletOf(u.id) };
}
/** Pays out every bet whose matches are over. Each is its own step, so one fault can't hold up the rest. */
export function settleAll() {
  for (const row of q("SELECT * FROM slips WHERE state='open' ORDER BY id").all()) {
    const r = settleSlip({ ...row, legs: JSON.parse(row.legs) }, find, Date.now(), config.sportsPace);
    if (r.state === 'open') continue;
    try {
      atomic(() => {
        const a = books(row.user, row.asset);
        post('settle', row.user, row.code, [
          [a.stakes, -row.stake],
          [a.cash, r.pay],
          [a.bank, row.stake - r.pay],
        ]);
        q('UPDATE slips SET state=?, pay=?, legs=?, settled=? WHERE id=?').run(
          r.state,
          r.pay,
          JSON.stringify(r.legs),
          Date.now(),
          row.id,
        );
        if (r.state === 'void') spend(row.user, { paid: r.pay });
        else count({ user: row.user, visit: row.visit, game: 'football', staked: row.stake, pay: r.pay });
        notify(row.user, 'slip', { state: r.state, pay: r.pay, stake: row.stake, coin: row.asset, n: r.legs.length });
      });
      tell('wallet', walletOf(row.user), row.user);
    } catch (e) {
      console.error(new Date().toISOString(), 'football bet', row.code, e);
    }
  }
}
