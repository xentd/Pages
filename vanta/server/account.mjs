/* The personal dashboard: everything Vanta knows about a player, shown back to that player. */
import { q } from './db.mjs';
import { clean, refuse } from './util.mjs';
import { controls } from './safer.mjs';
import { fairness } from './fair.mjs';
import { openRounds, policy, walletOf } from './play.mjs';
import { GAME_IDS } from './games-list.mjs';
import { coinById } from '../js/core/coins.js';
import { DAY, HOUR } from '../js/core/safer.js';

/** What the page loads first. */
export const me = u => ({
  name: u.name,
  role: u.role,
  made: u.made,
  coin: u.coin.toLowerCase(),
  favs: JSON.parse(u.favs),
  hidden: !!u.hidden,
  two: !!u.totp_on,
  wallet: walletOf(u.id),
  open: openRounds(u.id),
  fair: fairness(u.id),
  safer: controls(u),
  policy,
});
export function overview(u) {
  const games = q(
    "SELECT game,rounds,staked,paid,won,best,top FROM totals WHERE user=? AND book='test' ORDER BY staked DESC",
  ).all(u.id);
  const from = Math.floor((Date.now() - 30 * DAY) / HOUR);
  const days = {};
  for (const h of q('SELECT hour,stake,paid,deposit FROM hours WHERE user=? AND hour>? ORDER BY hour').all(
    u.id,
    from,
  )) {
    const d = new Date(h.hour * HOUR).toISOString().slice(0, 10);
    const x = (days[d] ||= { staked: 0, paid: 0 });
    x.staked += h.stake;
    x.paid += h.paid;
  }
  const pay = way =>
    q("SELECT COALESCE(SUM(settled),0) n FROM payments WHERE user=? AND way=? AND state='done'").get(u.id, way).n;
  const reward = q(
    `SELECT COALESCE(SUM(e.amount),0) n FROM transfers t JOIN entries e ON e.transfer=t.id JOIN accounts a ON a.id=e.account AND a.owner=? AND a.kind='cash' AND a.book='test' WHERE t.user=? AND t.kind IN ('daily drop','rakeback','rank prize','challenge')`,
  ).get(u.id, u.id).n;
  return { games, days, paidIn: pay('in'), paidOut: pay('out'), rewards: reward };
}
export const visits = (u, before) => {
  const rows = q(
    'SELECT id,started,last,rounds,staked,paid FROM visits WHERE user=? AND id<? ORDER BY id DESC LIMIT 30',
  ).all(u.id, Number(before) || Number.MAX_SAFE_INTEGER);
  return { list: rows, more: rows.length === 30 ? rows.at(-1).id : null };
};
const MONEY = `t.kind NOT IN ('bet','raise','settle')`;
const LINES = where =>
  `SELECT t.id, t.kind, t.ref, t.t, a.asset coin, e.amount, e.after FROM transfers t JOIN entries e ON e.transfer=t.id JOIN accounts a ON a.id=e.account AND a.owner=t.user AND a.book='test' AND a.kind='cash' AND a.season=0 WHERE t.user=? AND t.id<? ${where} ORDER BY e.id DESC LIMIT ?`;
export function transactions(u, { before, only }, max = 40) {
  const rows = q(LINES(only === 'bets' ? `AND NOT (${MONEY})` : only === 'money' ? `AND ${MONEY}` : '')).all(
    u.id,
    Number(before) || Number.MAX_SAFE_INTEGER,
    max,
  );
  return { list: rows, more: rows.length === max ? rows.at(-1).id : null };
}
export function statement(u) {
  const rows = transactions(u, {}, 100000).list;
  return [
    'Date (UTC),Type,Coin,Amount (USD),Balance (USD),Reference',
    ...rows.map(r =>
      [
        new Date(r.t).toISOString().replace('T', ' ').slice(0, 19),
        r.kind,
        r.coin,
        (r.amount / 100).toFixed(2),
        (r.after / 100).toFixed(2),
        r.ref || r.id,
      ].join(','),
    ),
  ].join('\r\n');
}
export function prefer(u, b) {
  if (b.coin !== undefined)
    q('UPDATE users SET coin=? WHERE id=?').run(coinById[String(b.coin)]?.sym || refuse(400, 'Unknown coin'), u.id);
  if (b.hidden !== undefined) q('UPDATE users SET hidden=? WHERE id=?').run(b.hidden ? 1 : 0, u.id);
  if (Array.isArray(b.favs))
    q('UPDATE users SET favs=? WHERE id=?').run(
      JSON.stringify([...new Set(b.favs.map(f => clean(f, 20)))].filter(f => GAME_IDS.includes(f))),
      u.id,
    );
}
