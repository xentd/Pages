/* Chat and the weekly race. */
import { q, atomic } from './db.mjs';
import { audit } from './audit.mjs';
import { rude } from './auth.mjs';
import { clean, limit, refuse } from './util.mjs';
import { tell } from './live.mjs';
import { weekEnds, weekOf } from '../js/core/rewards.js';

const STAFF = ['moderator', 'admin', 'owner'];
const LINK =
  /https?:|www\.|\b[\w-]+\s*(\.|\(dot\)|\[dot\])\s*(com|net|org|gg|io|bet|xyz|me|co|casino|app|link|ru|uk)\b|discord\s*\.|t\s*\.\s*me/i;
const shape = m => ({ id: m.id, name: m.name, text: m.text, t: m.t, staff: STAFF.includes(m.role) });

export const messages = () =>
  q(
    'SELECT c.id,c.text,c.t,u.name,u.role FROM (SELECT * FROM chat WHERE hidden=0 ORDER BY id DESC LIMIT 60) c JOIN users u ON u.id=c.user ORDER BY c.id',
  )
    .all()
    .map(shape);
export function say(u, b) {
  if (u.muted_until > Date.now()) refuse(403, 'You’re muted for now');
  if (u.excluded) refuse(403, 'Chat is off while you’re self-excluded');
  const text = clean(b.text, 200);
  if (!text) refuse(400, 'Write something first');
  if (LINK.test(text)) refuse(400, 'Links aren’t allowed in chat');
  if (rude(text)) refuse(400, 'That message isn’t allowed');
  limit('chat' + u.id, 5, 12000);
  if (q('SELECT text FROM chat WHERE user=? ORDER BY id DESC LIMIT 1').get(u.id)?.text === text)
    refuse(400, 'You just said that');
  const t = Date.now();
  const id = Number(q('INSERT INTO chat(user,text,t) VALUES(?,?,?)').run(u.id, text, t).lastInsertRowid);
  tell('chat', shape({ id, text, t, name: u.name, role: u.role }));
  return { id };
}
function hide(id) {
  q('UPDATE chat SET hidden=1 WHERE id=?').run(id);
  tell('unsay', { id });
}
export function report(u, b) {
  limit('report' + u.id, 10, 6e5);
  const m = q('SELECT * FROM chat WHERE id=? AND hidden=0').get(Number(b.id) || 0);
  if (!m || m.user === u.id) refuse(404, 'That message is gone');
  q('INSERT OR IGNORE INTO reports VALUES(?,?)').run(m.id, u.id);
  if (q('SELECT COUNT(*) n FROM reports WHERE msg=?').get(m.id).n >= 3) hide(m.id);
}
export function moderate(u, b) {
  const m =
    q('SELECT c.*,u.role FROM chat c JOIN users u ON u.id=c.user WHERE c.id=?').get(Number(b.id) || 0) ||
    refuse(404, 'That message is gone');
  if (STAFF.indexOf(m.role) >= STAFF.indexOf(u.role) && m.user !== u.id) refuse(403, 'You can’t moderate them');
  atomic(() => {
    const hours = Math.min(168, Math.max(0, Number(b.mute) || 0));
    if (hours) q('UPDATE users SET muted_until=? WHERE id=?').run(Date.now() + hours * 36e5, m.user);
    audit(u.id, m.user, 'chat message hidden', { message: m.id, mutedHours: hours });
  });
  hide(m.id);
}

const TOP = `SELECT u.name, a.balance, r.best, r.rounds FROM race r JOIN users u ON u.id=r.user JOIN accounts a ON a.owner=r.user AND a.book='race' AND a.kind='cash' AND a.season=r.week WHERE r.week=? AND r.rounds>0 ORDER BY a.balance DESC, r.rounds ASC LIMIT ?`;
export function race(u) {
  const week = weekOf();
  const me =
    u &&
    q(
      "SELECT r.*, a.balance FROM race r JOIN accounts a ON a.owner=r.user AND a.book='race' AND a.kind='cash' AND a.season=r.week WHERE r.week=? AND r.user=?",
    ).get(week, u.id);
  return {
    ends: weekEnds(),
    players: q('SELECT COUNT(*) n FROM race WHERE week=? AND rounds>0').get(week).n,
    top: q(TOP).all(week, 50),
    last: q(TOP).all(week - 1, 3),
    me: me
      ? {
          balance: me.balance,
          best: me.best,
          rounds: me.rounds,
          place: me.rounds ? placeOf(week, me.balance) : null,
          restart: me.balance < 10000 && Date.now() - me.restart > 864e5,
        }
      : null,
  };
}
const placeOf = (week, balance) =>
  1 +
  q(
    "SELECT COUNT(*) n FROM race r JOIN accounts a ON a.owner=r.user AND a.book='race' AND a.kind='cash' AND a.season=r.week WHERE r.week=? AND r.rounds>0 AND a.balance>?",
  ).get(week, balance).n;
