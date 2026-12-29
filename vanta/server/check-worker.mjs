/* Proves the books and the audit log on a thread of its own, from one frozen moment, while bets carry on. */
import { parentPort } from 'node:worker_threads';
import { db } from './db.mjs';
import { reconcile } from './ledger.mjs';
import { checkAudit } from './audit.mjs';

db.exec('BEGIN');
const books = reconcile();
const log = checkAudit();
db.exec('COMMIT');
db.close();
parentPort.postMessage({ books, log });
