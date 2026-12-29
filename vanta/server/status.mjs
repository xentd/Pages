/* Whether the platform is fit to take bets. If the books ever fail to add up, play and payments stop by themselves. */
import { Worker } from 'node:worker_threads';
import { q } from './db.mjs';
import { reconcile } from './ledger.mjs';
import { audit, checkAudit } from './audit.mjs';
import { refuse } from './util.mjs';

export const status = { frozen: null, books: null, log: null };
export const checkBooks = () => judge(reconcile(), checkAudit());
let checking = null;
/** The same check without holding anyone up. The longer the history gets, the longer it takes. */
export const checkQuietly = () =>
  (checking ||= new Promise((ok, no) => {
    const w = new Worker(new URL('./check-worker.mjs', import.meta.url));
    w.once('message', m => ok(judge(m.books, m.log)));
    w.once('error', no);
    w.once('exit', c => c && no(new Error(`The books check stopped (${c})`)));
  }).finally(() => (checking = null)));
function judge(books, log) {
  Object.assign(status, { books, log });
  const bad = !status.books.ok ? 'The books don’t add up' : !status.log.ok ? 'The audit log has been changed' : null;
  if (bad && !status.frozen) {
    console.error(bad, status.books.faults.slice(0, 5));
    audit(0, null, 'platform frozen', { reason: bad, faults: status.books.faults.slice(0, 5) });
  }
  status.frozen = bad;
  return status;
}
export const running = () =>
  status.frozen && refuse(503, 'Vanta is paused while we check something. Your balance is safe');
export const quickCheck = () => q('SELECT 1 ok').get().ok === 1;
