/* The audit log: who did what, when. Rows are chained by hash, so changing or removing one breaks every row after it. */
import { q, atomic } from './db.mjs';
import { sha } from './util.mjs';

const link = r => sha([r.prev, r.t, r.actor, r.subject ?? '', r.action, r.detail].join('|'));

/** actor is the account that did it (0 for the system), subject the account it happened to. */
export function audit(actor, subject, action, detail = {}) {
  atomic(() => {
    const prev = q('SELECT hash FROM audit ORDER BY id DESC LIMIT 1').get()?.hash || '0'.repeat(64);
    const r = { t: Date.now(), actor, subject, action, detail: JSON.stringify(detail), prev };
    q('INSERT INTO audit(t,actor,subject,action,detail,prev,hash) VALUES(?,?,?,?,?,?,?)').run(
      r.t,
      r.actor,
      r.subject,
      r.action,
      r.detail,
      r.prev,
      link(r),
    );
  });
}
export function checkAudit() {
  let prev = '0'.repeat(64);
  let n = 0;
  let last = 0;
  for (const r of q('SELECT * FROM audit ORDER BY id').iterate()) {
    if (r.prev !== prev || r.hash !== link(r) || r.id !== last + 1) return { ok: false, row: r.id, rows: n };
    prev = r.hash;
    last = r.id;
    n++;
  }
  return { ok: true, rows: n };
}
