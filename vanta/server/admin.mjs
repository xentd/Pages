/* What the people running Vanta can see and do. Nobody here can change a balance, a result or the audit log. */
import { q, atomic, db } from './db.mjs';
import { join } from 'node:path';
import { audit } from './audit.mjs';
import { config } from './config.mjs';
import { code as newCode, refuse, sha } from './util.mjs';
import { backup, list } from './backup.mjs';
import { gate } from './compliance.mjs';
import { reviewList, stuck } from './payments.mjs';
import { copyOut, offsiteStatus } from './offsite.mjs';
import { status } from './status.mjs';
import { online } from './live.mjs';
import { used } from './safer.mjs';

const RANK = ['player', 'moderator', 'admin', 'owner'];
export const atLeast = (u, role) => RANK.indexOf(u.role) >= RANK.indexOf(role);
const BACKUPS = join(config.data, 'backups');

export function dashboard() {
  const day = Math.floor((Date.now() - 864e5) / 36e5);
  const sum = q(
    'SELECT COALESCE(SUM(stake),0) staked, COALESCE(SUM(paid),0) paid, COUNT(DISTINCT user) players FROM hours WHERE hour>?',
  ).get(day);
  return {
    online: online(),
    signup: config.signup,
    today: sum,
    players: q("SELECT COUNT(*) n FROM users WHERE role<>'house' AND status<>'closed'").get().n,
    house: q("SELECT kind, SUM(balance) balance FROM accounts WHERE owner=0 AND book='test' GROUP BY kind").all(),
    owed: q("SELECT COALESCE(SUM(balance),0) n FROM accounts WHERE owner<>0 AND book='test'").get().n,
    games: q(
      "SELECT game, SUM(rounds) rounds, SUM(staked) staked, SUM(paid) paid FROM totals WHERE book='test' GROUP BY game ORDER BY staked DESC",
    ).all(),
    status,
    reviews: reviewList(),
    stuck: stuck(),
    backups: list(BACKUPS),
    offsite: offsiteStatus(),
    gate: gate(),
    invites: q(
      'SELECT i.made, i.until, u.name used FROM invites i LEFT JOIN users u ON u.id=i.used_by ORDER BY i.made DESC LIMIT 20',
    ).all(),
  };
}
export const people = search =>
  q(
    "SELECT id,name,role,status,made,excluded,break_until,(SELECT wagered FROM rewards WHERE user=users.id) wagered,(SELECT MAX(seen) FROM sessions WHERE user=users.id) seen FROM users WHERE role<>'house' AND status<>'closed' AND name LIKE ? ESCAPE '\\' ORDER BY id DESC LIMIT 50",
  )
    .all(
      '%' +
        String(search || '')
          .slice(0, 16)
          .replace(/[\\%_]/g, '\\$&') +
        '%',
    )
    .map(p => ({ ...p, month: used(p.id, 'month') }));
export const log = before =>
  q(
    'SELECT a.id,a.t,a.action,a.detail,x.name actor,s.name subject FROM audit a LEFT JOIN users x ON x.id=a.actor LEFT JOIN users s ON s.id=a.subject WHERE a.id<? ORDER BY a.id DESC LIMIT 60',
  )
    .all(Number(before) || Number.MAX_SAFE_INTEGER)
    .map(r => ({ ...r, detail: JSON.parse(r.detail) }));

export function invite(u) {
  const code = newCode(12);
  const until = Date.now() + 14 * 864e5;
  q('INSERT INTO invites(hash,by,made,until) VALUES(?,?,?,?)').run(sha(code), u.id, Date.now(), until);
  audit(u.id, null, 'invite made', { until });
  return { code, until };
}
/** A one-time code that lets a player choose a new password. Whoever gives it out has to be sure who they're talking to. */
export function resetFor(u, { id, two }) {
  const p =
    q("SELECT * FROM users WHERE id=? AND role<>'house' AND status='active'").get(Number(id) || -1) ||
    refuse(404, 'No such player');
  if (p.id === u.id || p.role === 'owner' || (p.role === 'admin' && u.role !== 'owner'))
    refuse(403, 'You can’t change that account');
  const code = newCode(12);
  const until = Date.now() + 864e5;
  atomic(() => {
    q('DELETE FROM resets WHERE user=? AND used IS NULL').run(p.id);
    q('INSERT INTO resets(hash,user,by,made,until,two) VALUES(?,?,?,?,?,?)').run(
      sha(code),
      p.id,
      u.id,
      Date.now(),
      until,
      two === true ? 1 : 0,
    );
    audit(u.id, p.id, 'reset code made', { two: two === true });
  });
  return { code, until, name: p.name };
}
export function setPerson(u, { id, role, state }) {
  const p =
    q("SELECT * FROM users WHERE id=? AND role<>'house' AND status<>'closed'").get(Number(id) || -1) ||
    refuse(404, 'No such player');
  if (p.id === u.id || p.role === 'owner' || (p.role === 'admin' && u.role !== 'owner'))
    refuse(403, 'You can’t change that account');
  atomic(() => {
    if (role) {
      if (u.role !== 'owner' || !['player', 'moderator', 'admin'].includes(role))
        refuse(403, 'Only the owner can change roles');
      q('UPDATE users SET role=? WHERE id=?').run(role, p.id);
      audit(u.id, p.id, 'role changed', { from: p.role, to: role });
    }
    if (state) {
      if (!['active', 'locked'].includes(state)) refuse(400, 'Unknown state');
      q('UPDATE users SET status=? WHERE id=?').run(state, p.id);
      if (state === 'locked') q('DELETE FROM sessions WHERE user=?').run(p.id);
      audit(u.id, p.id, state === 'locked' ? 'account locked' : 'account unlocked', {});
    }
  });
}
export async function backupNow(by = 0) {
  const b = await backup(db, BACKUPS, config.backupsKept);
  audit(by, null, 'backup made', { name: b.name, sha256: b.sha256 });
  if (config.offsite) b.offsite = await copyOut(join(BACKUPS, b.name));
  return b;
}
export const lastBackup = () => list(BACKUPS)[0]?.t || 0;
