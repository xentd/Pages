/* Whether the platform is fit to take bets. If the books ever fail to add up, play and payments stop by themselves. */
import { q } from './db.mjs';
import { reconcile } from './ledger.mjs';
import { audit, checkAudit } from './audit.mjs';
import { refuse } from './util.mjs';

export const status = { frozen: null, books: null, log: null };
export function checkBooks() {
  status.books = reconcile();
  status.log = checkAudit();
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
