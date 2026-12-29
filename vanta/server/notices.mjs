/* A player's notifications: payments, ranks, challenges and anything to do with their security. The page writes the words. */
import { q } from './db.mjs';
import { tell } from './live.mjs';

const KEPT = 60;
export function notify(user, kind, detail = {}) {
  const t = Date.now();
  const id = Number(
    q('INSERT INTO notices(user,kind,detail,t) VALUES(?,?,?,?)').run(user, kind, JSON.stringify(detail), t)
      .lastInsertRowid,
  );
  q(
    'DELETE FROM notices WHERE user=? AND id<=(SELECT id FROM notices WHERE user=? ORDER BY id DESC LIMIT 1 OFFSET ?)',
  ).run(user, user, KEPT);
  // told only once the step it belongs to has been saved
  queueMicrotask(
    () =>
      q('SELECT 1 FROM notices WHERE id=? AND user=?').get(id, user) &&
      tell('notice', { id, kind, detail, t, seen: false }, user),
  );
}
export const list = user => ({
  list: q('SELECT id,kind,detail,t,seen FROM notices WHERE user=? ORDER BY id DESC LIMIT 40')
    .all(user)
    .map(n => ({ ...n, detail: JSON.parse(n.detail), seen: !!n.seen })),
});
export const seen = user => q('UPDATE notices SET seen=1 WHERE user=? AND seen=0').run(user);
