/* The live tables. Each round has its own seed, whose hash is on show while people bet. When betting closes, the seed
   gives one result for everyone, every bet is settled in one step, and the seed is revealed.
   Tables run only while somebody is watching. */
import { q, atomic } from './db.mjs';
import { config } from './config.mjs';
import { limit, refuse } from './util.mjs';
import { liveSeed, revealSeed, secretOf, seedById } from './fair.mjs';
import { liveBets, settleLive, start, walletOf } from './play.mjs';
import { replay } from '../js/core/games.js';
import { LIVE as TABLES, TOKEN_BET } from '../js/core/catalog.js';

const LIVE = TABLES.map(t => ({ ...t, bet: t.bet * config.livePace, play: t.play * config.livePace }));
const liveById = Object.fromEntries(LIVE.map(t => [t.id, t]));
const PATIENCE = 45000; // a table closes this long after the last person leaves
const PAST = 24;
const seats = Object.fromEntries(LIVE.map(t => [t.id, new Map()])); // who is watching, and when they last looked
const current = id => q('SELECT * FROM live WHERE tbl=? ORDER BY no DESC LIMIT 1').get(id);
const looked = new Map(); // people in the lobby with the table cards on screen, who keep the rounds turning too
const watched = id => {
  const from = Date.now() - PATIENCE;
  for (const [who, t] of seats[id]) if (t < from) seats[id].delete(who);
  return seats[id].size;
};

const glances = () => {
  const from = Date.now() - PATIENCE;
  for (const [who, t] of looked) if (t < from) looked.delete(who);
  return looked.size;
};

function open(def, no) {
  const now = Date.now();
  atomic(() => {
    if ((current(def.id)?.no || 0) >= no) return; // another server on the same database got there first
    const seed = liveSeed(def.id);
    q("INSERT INTO live(tbl,no,seed,state,opened,closes,ends) VALUES(?,?,?,'bet',?,?,?)").run(
      def.id,
      no,
      seed.id,
      now,
      now + def.bet,
      now + def.bet + def.play,
    );
  });
}
/** Ends the betting: works out the result from the seed that was promised, pays everyone, and reveals the seed. */
function close(row) {
  const def = liveById[row.tbl];
  let tell = () => {};
  atomic(() => {
    if (q('SELECT state FROM live WHERE id=?').get(row.id).state !== 'bet') return;
    const seed = seedById(row.seed);
    const round = replay({
      game: def.game,
      params: TOKEN_BET[def.game],
      stake: 1,
      server: secretOf(seed),
      client: seed.client,
      nonce: row.no,
    });
    tell = settleLive(row);
    q("UPDATE live SET state='play', result=? WHERE id=?").run(JSON.stringify(round.view()), row.id);
    revealSeed(row.seed);
  });
  tell();
}
function turn(def) {
  const row = current(def.id);
  const now = Date.now();
  if (row?.state === 'bet' && row.closes <= now) close(row);
  else if (row?.state === 'play' && row.ends <= now) q("UPDATE live SET state='done' WHERE id=?").run(row.id);
  else if ((!row || row.state === 'done') && (watched(def.id) || glances())) return open(def, (row?.no || 0) + 1);
  else return;
  turn(def);
}
/** Called a few times a second, and once at the start, when it settles any round the server left unfinished. */
export const tick = () => LIVE.forEach(turn);

const find = id => (Object.hasOwn(liveById, String(id)) ? liveById[id] : refuse(404, 'That table doesn’t exist'));
/** Everything a page needs to draw the table right now. */
export function table({ user, ip, query }) {
  const def = find(query.id);
  limit('table' + (user?.id || ip), 90, 6e4);
  seats[def.id].set(user?.id || ip, Date.now());
  turn(def);
  const row = current(def.id);
  const seed = seedById(row.seed);
  const over = row.state !== 'bet';
  return {
    id: def.id,
    no: row.no,
    phase: over ? 'play' : 'bet',
    left: Math.max(0, (over ? row.ends : row.closes) - Date.now()),
    hash: seed.hash,
    watching: watched(def.id),
    past: q("SELECT no,result FROM live WHERE tbl=? AND state<>'bet' ORDER BY no DESC LIMIT ?")
      .all(def.id, PAST)
      .map(r => ({ no: r.no, out: JSON.parse(r.result) })),
    // real players who have bet on this round. What they staked is shown, and what they backed is not
    players: q(
      'SELECT u.name, u.hidden, SUM(r.staked) bet, SUM(r.pay) pay FROM rounds r JOIN users u ON u.id=r.user WHERE r.live=? GROUP BY r.user ORDER BY bet DESC LIMIT 12',
    )
      .all(row.id)
      .map(p => ({ name: p.hidden ? null : p.name, bet: p.bet, ...(over && { pay: p.pay }) })),
    ...(over && { out: JSON.parse(row.result), secret: secretOf(seed) }),
    ...(user && { mine: liveBets(row.id, user.id), wallet: walletOf(user.id) }),
  };
}
/** Every table at a glance, for the lobby. Nobody's bets are in it, and a result only appears once betting has closed. */
export function glance({ user, ip }) {
  limit('glance' + (user?.id || ip), 90, 6e4);
  looked.set(user?.id || ip, Date.now());
  return {
    list: LIVE.map(def => {
      turn(def);
      const row = current(def.id);
      const over = row.state !== 'bet';
      return {
        id: def.id,
        no: row.no,
        phase: over ? 'play' : 'bet',
        left: Math.max(0, (over ? row.ends : row.closes) - Date.now()),
        watching: watched(def.id),
        past: q("SELECT no,result FROM live WHERE tbl=? AND state<>'bet' ORDER BY no DESC LIMIT 12")
          .all(def.id)
          .map(r => ({ no: r.no, out: JSON.parse(r.result) })),
      };
    }),
  };
}
export function bet(u, b) {
  const def = find(b.id);
  turn(def);
  const row = current(def.id);
  // a bet sent for one round never slips into the next
  if (!row || row.no !== b.no || row.state !== 'bet') refuse(409, 'Bets are closed for this round', { late: true });
  return start(u, { ...b, game: def.game }, row);
}
