/* The books. Every movement of value goes through post(), and nothing else touches a balance. */
import { q, atomic } from './db.mjs';
import { COINS } from '../js/core/coins.js';

export const HOUSE = 0;
/** A player's vault is a second cash account beside the one they play from, told apart by this season number. */
export const VAULT = -1;
/* Player wallets hold US dollar value inside a named coin pocket, in cents, exactly as the wallet shows it.
   A native-unit asset (satoshis, or pence for GBP) is one more row here and needs no change to the books. */
const ASSETS = [...COINS.map(c => [c.sym, `${c.name} pocket, US cents`, 2]), ['RACE', 'Race credits', 2]];
atomic(() => ASSETS.forEach(a => q('INSERT OR IGNORE INTO assets(code,name,decimals) VALUES(?,?,?)').run(...a)));

/** Finds an account, or opens it. */
export function account(owner, book, asset, kind = 'cash', season = 0) {
  const find = () =>
    q('SELECT * FROM accounts WHERE owner=? AND book=? AND asset=? AND kind=? AND season=?').get(
      owner,
      book,
      asset,
      kind,
      season,
    );
  const got = find();
  if (got) return got;
  q('INSERT INTO accounts(owner,book,asset,kind,season) VALUES(?,?,?,?,?)').run(owner, book, asset, kind, season);
  return find();
}
export const balance = (owner, book, asset, kind, season) => account(owner, book, asset, kind, season).balance;

/** Moves value between accounts. `lines` is [[account, amount], …] and has to add up to zero in every asset.
    `ref` names what caused it, so the same event can never be posted twice. */
export function post(kind, user, ref, lines) {
  return atomic(() => {
    const id = Number(
      q('INSERT INTO transfers(kind,user,ref,t) VALUES(?,?,?,?)').run(kind, user, ref, Date.now()).lastInsertRowid,
    );
    for (const [acc, amount] of lines) {
      if (!Number.isSafeInteger(amount)) throw new Error('Amounts must be whole cents');
      if (!amount) continue;
      const { balance: after } = q('UPDATE accounts SET balance=balance+? WHERE id=? RETURNING balance').get(
        amount,
        acc.id,
      );
      if (!Number.isSafeInteger(after)) throw new Error('Balance out of range');
      q('INSERT INTO entries(transfer,account,amount,after) VALUES(?,?,?,?)').run(id, acc.id, amount, after);
    }
    q('UPDATE transfers SET posted=1 WHERE id=?').run(id); // the database refuses this unless the entries balance
    return id;
  });
}

/** Proves the books: every transfer balances, every balance matches its history, and open stakes match open rounds. */
export function reconcile() {
  const faults = [];
  const rows = (sql, text) =>
    q(sql)
      .all()
      .forEach(r => faults.push({ text, ...r }));
  rows('SELECT id FROM transfers WHERE posted=0', 'Transfer never posted');
  rows(
    'SELECT e.transfer id, a.asset, SUM(e.amount) off FROM entries e JOIN accounts a ON a.id=e.account GROUP BY e.transfer,a.book,a.asset HAVING off<>0',
    'Transfer doesn’t balance',
  );
  rows(
    'SELECT a.id, a.balance, COALESCE(SUM(e.amount),0) history FROM accounts a LEFT JOIN entries e ON e.account=a.id GROUP BY a.id HAVING a.balance<>history',
    'Balance doesn’t match its history',
  );
  rows(
    'SELECT book, asset, SUM(balance) off FROM accounts GROUP BY book,asset HAVING off<>0',
    'Book doesn’t add up to zero',
  );
  rows(
    `SELECT a.book, a.asset, a.season, a.balance held, COALESCE((SELECT SUM(staked) FROM rounds r WHERE r.state='open' AND r.book=a.book AND r.asset=a.asset AND r.season=a.season),0) + CASE WHEN a.book='test' AND a.season=0 THEN COALESCE((SELECT SUM(stake) FROM slips b WHERE b.state='open' AND b.asset=a.asset),0) ELSE 0 END open
     FROM accounts a WHERE a.kind='stakes' AND held<>open`,
    'Stakes held don’t match open bets',
  );
  rows(
    `SELECT a.owner, a.asset, a.balance held, COALESCE((SELECT SUM(amount) FROM payments p WHERE p.way='out' AND p.user=a.owner AND p.asset=a.asset AND p.state IN ('review','sending')),0) due
     FROM accounts a WHERE a.kind='held' AND held<>due`,
    'Money held doesn’t match withdrawals in progress',
  );
  rows("SELECT id FROM accounts WHERE book='live'", 'A live-money account exists');
  return { ok: !faults.length, faults, transfers: q('SELECT COUNT(*) n FROM transfers').get().n, t: Date.now() };
}
