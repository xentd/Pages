/* Seeds. Each player has a seed in play and the next one waiting, and sees the hash of both. A seed stays secret and
   encrypted until the player rotates it, and it is never used again after that. */
import { q, atomic } from './db.mjs';
import { audit } from './audit.mjs';
import { clean, refuse, seal, unseal } from './util.mjs';
import { randomBytes } from 'node:crypto';
import { sha256hex, stream } from '../js/core/engine.js';

const fresh = (user, state, client) => {
  const secret = randomBytes(32).toString('hex');
  const hash = sha256hex(secret);
  q('INSERT INTO seeds(user,hash,secret,client,state,made) VALUES(?,?,?,?,?,?)').run(
    user,
    hash,
    seal(secret, 'seed' + hash),
    client,
    state,
    Date.now(),
  );
};
/** A seed for one round of a live table. Its hash is on show before anyone can bet, and it is revealed with the result. */
export function liveSeed(table) {
  const secret = randomBytes(32).toString('hex');
  const hash = sha256hex(secret);
  return q("INSERT INTO seeds(user,hash,secret,client,state,made) VALUES(0,?,?,?,'active',?) RETURNING *").get(
    hash,
    seal(secret, 'seed' + hash),
    table,
    Date.now(),
  );
}
export const revealSeed = id =>
  q("UPDATE seeds SET state='revealed', revealed_at=? WHERE id=? AND user=0").run(Date.now(), id);
const word = () => randomBytes(6).toString('hex');
export function newSeeds(user) {
  fresh(user, 'active', word());
  fresh(user, 'next', null);
}
const get = (user, state) => q('SELECT * FROM seeds WHERE user=? AND state=?').get(user, state);
export const secretOf = s => unseal(s.secret, 'seed' + s.hash);
export const seedById = id => q('SELECT * FROM seeds WHERE id=?').get(id);

export function fairness(user) {
  const a = get(user, 'active');
  const old = q(
    "SELECT * FROM seeds WHERE user=? AND state='revealed' ORDER BY revealed_at DESC, id DESC LIMIT 10",
  ).all(user);
  return {
    hash: a.hash,
    client: a.client,
    nonce: a.nonce,
    next: get(user, 'next').hash,
    old: old.map(s => ({ hash: s.hash, server: secretOf(s), client: s.client, bets: s.nonce })),
  };
}
/** Takes the next number for a new round. */
export function takeNonce(user) {
  return q("UPDATE seeds SET nonce=nonce+1 WHERE user=? AND state='active' RETURNING *").get(user);
}
/** Reveals the seed in play and brings in the next. Never while a round still depends on it. */
export function rotate(user, client) {
  atomic(() => {
    if (q("SELECT 1 FROM rounds WHERE user=? AND state='open' AND live IS NULL").get(user))
      refuse(400, 'Finish your open games first');
    const old = get(user, 'active');
    q("UPDATE seeds SET state='revealed', revealed_at=? WHERE id=?").run(Date.now(), old.id);
    q("UPDATE seeds SET state='active', client=? WHERE user=? AND state='next'").run(clean(client, 40) || word(), user);
    fresh(user, 'next', null);
    audit(user, user, 'seeds rotated', { revealed: old.hash });
  });
  return fairness(user);
}
export { stream };
