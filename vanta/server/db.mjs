/* The database: SQLite through Node, one file, nothing to install. The rules that must never break (books that balance,
   history that can't be edited, live money staying off) are enforced here by the database itself, not just by the code. */
import { DatabaseSync } from 'node:sqlite';
import { join } from 'node:path';
import { config } from './config.mjs';

const MIGRATIONS = [
  `
  CREATE TABLE users(
    id INTEGER PRIMARY KEY, name TEXT NOT NULL UNIQUE COLLATE NOCASE, pass TEXT NOT NULL, salt TEXT NOT NULL,
    role TEXT NOT NULL DEFAULT 'player' CHECK(role IN ('house','player','moderator','admin','owner')),
    status TEXT NOT NULL DEFAULT 'active' CHECK(status IN ('active','locked','closed')),
    made INTEGER NOT NULL, adult_at INTEGER, hidden INTEGER NOT NULL DEFAULT 0,
    totp TEXT, totp_on INTEGER NOT NULL DEFAULT 0, totp_step INTEGER NOT NULL DEFAULT 0,
    muted_until INTEGER NOT NULL DEFAULT 0, break_until INTEGER NOT NULL DEFAULT 0,
    excluded_until INTEGER NOT NULL DEFAULT 0, excluded INTEGER NOT NULL DEFAULT 0, back_at INTEGER,
    remind INTEGER NOT NULL DEFAULT 60, coin TEXT NOT NULL DEFAULT 'USDT', favs TEXT NOT NULL DEFAULT '[]'
  ) STRICT;
  CREATE TABLE recovery(user INTEGER NOT NULL REFERENCES users(id), hash TEXT NOT NULL, PRIMARY KEY(user,hash)) STRICT;
  CREATE TABLE sessions(
    hash TEXT PRIMARY KEY, id TEXT NOT NULL UNIQUE, user INTEGER NOT NULL REFERENCES users(id),
    made INTEGER NOT NULL, seen INTEGER NOT NULL, until INTEGER NOT NULL, device TEXT NOT NULL
  ) STRICT;
  CREATE INDEX sessions_user ON sessions(user);
  CREATE TABLE invites(hash TEXT PRIMARY KEY, by INTEGER NOT NULL REFERENCES users(id), made INTEGER NOT NULL, until INTEGER NOT NULL, used_by INTEGER REFERENCES users(id)) STRICT;

  -- Double-entry books. Every movement of value is a transfer whose entries add up to zero in each asset.
  CREATE TABLE assets(code TEXT PRIMARY KEY, name TEXT NOT NULL, decimals INTEGER NOT NULL) STRICT;
  CREATE TABLE accounts(
    id INTEGER PRIMARY KEY, owner INTEGER NOT NULL REFERENCES users(id),
    book TEXT NOT NULL CHECK(book IN ('test','race','live')), asset TEXT NOT NULL REFERENCES assets(code),
    kind TEXT NOT NULL CHECK(kind IN ('cash','held','stakes','bank','rewards','clearing','exchange')),
    season INTEGER NOT NULL DEFAULT 0, balance INTEGER NOT NULL DEFAULT 0,
    UNIQUE(owner,book,asset,kind,season),
    CHECK(owner=0 OR balance>=0), CHECK(kind<>'stakes' OR balance>=0)
  ) STRICT;
  CREATE TABLE transfers(
    id INTEGER PRIMARY KEY, kind TEXT NOT NULL, user INTEGER NOT NULL REFERENCES users(id), ref TEXT, t INTEGER NOT NULL,
    posted INTEGER NOT NULL DEFAULT 0
  ) STRICT;
  CREATE INDEX transfers_user ON transfers(user,id);
  CREATE UNIQUE INDEX transfers_once ON transfers(kind,ref) WHERE ref IS NOT NULL;
  CREATE TABLE entries(
    id INTEGER PRIMARY KEY, transfer INTEGER NOT NULL REFERENCES transfers(id), account INTEGER NOT NULL REFERENCES accounts(id),
    amount INTEGER NOT NULL CHECK(amount<>0), after INTEGER NOT NULL
  ) STRICT;
  CREATE INDEX entries_transfer ON entries(transfer);
  CREATE INDEX entries_account ON entries(account,id);
  CREATE TRIGGER entries_open BEFORE INSERT ON entries WHEN (SELECT posted FROM transfers WHERE id=NEW.transfer)
    BEGIN SELECT RAISE(ABORT,'transfer already posted'); END;
  CREATE TRIGGER entries_fixed BEFORE UPDATE ON entries BEGIN SELECT RAISE(ABORT,'entries can''t be changed'); END;
  CREATE TRIGGER entries_kept BEFORE DELETE ON entries BEGIN SELECT RAISE(ABORT,'entries can''t be deleted'); END;
  CREATE TRIGGER transfers_fixed BEFORE UPDATE ON transfers WHEN OLD.posted OR NEW.id<>OLD.id OR NEW.kind<>OLD.kind OR NEW.user<>OLD.user OR NEW.t<>OLD.t OR NEW.ref IS NOT OLD.ref
    BEGIN SELECT RAISE(ABORT,'transfers can''t be changed'); END;
  CREATE TRIGGER transfers_kept BEFORE DELETE ON transfers BEGIN SELECT RAISE(ABORT,'transfers can''t be deleted'); END;
  CREATE TRIGGER transfers_balance BEFORE UPDATE OF posted ON transfers WHEN NEW.posted=1 AND (
    NOT EXISTS(SELECT 1 FROM entries WHERE transfer=NEW.id) OR
    EXISTS(SELECT 1 FROM entries e JOIN accounts a ON a.id=e.account WHERE e.transfer=NEW.id GROUP BY a.book,a.asset HAVING SUM(e.amount)<>0))
    BEGIN SELECT RAISE(ABORT,'transfer doesn''t balance'); END;
  CREATE TRIGGER accounts_kept BEFORE DELETE ON accounts BEGIN SELECT RAISE(ABORT,'accounts can''t be deleted'); END;
  -- The compliance gate. No live-money account can exist, so no live money can be paid in, bet or paid out.
  CREATE TRIGGER live_closed BEFORE INSERT ON accounts WHEN NEW.book='live' BEGIN SELECT RAISE(ABORT,'live money is switched off'); END;
  CREATE TRIGGER live_closed2 BEFORE UPDATE OF book ON accounts BEGIN SELECT RAISE(ABORT,'an account can''t change book'); END;

  CREATE TABLE seeds(
    id INTEGER PRIMARY KEY, user INTEGER NOT NULL REFERENCES users(id), hash TEXT NOT NULL UNIQUE, secret TEXT NOT NULL,
    client TEXT, nonce INTEGER NOT NULL DEFAULT 0, state TEXT NOT NULL CHECK(state IN ('next','active','revealed')),
    made INTEGER NOT NULL, revealed_at INTEGER
  ) STRICT;
  CREATE UNIQUE INDEX seeds_one ON seeds(user,state) WHERE state<>'revealed';
  CREATE TABLE visits(id INTEGER PRIMARY KEY, user INTEGER NOT NULL REFERENCES users(id), started INTEGER NOT NULL, last INTEGER NOT NULL, rounds INTEGER NOT NULL DEFAULT 0, staked INTEGER NOT NULL DEFAULT 0, paid INTEGER NOT NULL DEFAULT 0, reminded INTEGER NOT NULL) STRICT;
  CREATE INDEX visits_user ON visits(user,id);
  CREATE TABLE rounds(
    id INTEGER PRIMARY KEY, code TEXT NOT NULL UNIQUE, key TEXT NOT NULL, user INTEGER NOT NULL REFERENCES users(id), visit INTEGER NOT NULL REFERENCES visits(id),
    game TEXT NOT NULL, tbl TEXT, book TEXT NOT NULL, asset TEXT NOT NULL, season INTEGER NOT NULL DEFAULT 0,
    seed INTEGER NOT NULL REFERENCES seeds(id), client TEXT NOT NULL, nonce INTEGER NOT NULL,
    params TEXT NOT NULL, moves TEXT NOT NULL DEFAULT '[]', bet INTEGER NOT NULL CHECK(bet>0), staked INTEGER NOT NULL, pay INTEGER NOT NULL DEFAULT 0 CHECK(pay>=0),
    state TEXT NOT NULL DEFAULT 'open' CHECK(state IN ('open','done')), note TEXT, ends INTEGER, started INTEGER NOT NULL, ended INTEGER,
    UNIQUE(user,key), UNIQUE(seed,nonce)
  ) STRICT;
  CREATE INDEX rounds_user ON rounds(user,id);
  CREATE INDEX rounds_recent ON rounds(ended) WHERE state='done' AND book='test';
  CREATE UNIQUE INDEX rounds_open ON rounds(user,game,book) WHERE state='open';
  CREATE TRIGGER rounds_fixed BEFORE UPDATE ON rounds WHEN OLD.state='done' BEGIN SELECT RAISE(ABORT,'settled rounds can''t be changed'); END;
  CREATE TRIGGER rounds_kept BEFORE DELETE ON rounds BEGIN SELECT RAISE(ABORT,'rounds can''t be deleted'); END;
  -- Running totals, so limits and the dashboard never have to add up every bet.
  CREATE TABLE totals(user INTEGER NOT NULL REFERENCES users(id), book TEXT NOT NULL, game TEXT NOT NULL, rounds INTEGER NOT NULL, staked INTEGER NOT NULL, paid INTEGER NOT NULL, won INTEGER NOT NULL, best REAL NOT NULL, top INTEGER NOT NULL, PRIMARY KEY(user,book,game)) STRICT;
  CREATE TABLE hours(user INTEGER NOT NULL REFERENCES users(id), hour INTEGER NOT NULL, stake INTEGER NOT NULL DEFAULT 0, paid INTEGER NOT NULL DEFAULT 0, deposit INTEGER NOT NULL DEFAULT 0, PRIMARY KEY(user,hour)) STRICT;
  CREATE TABLE limits(user INTEGER NOT NULL REFERENCES users(id), kind TEXT NOT NULL CHECK(kind IN ('deposit','loss','stake')), period TEXT NOT NULL CHECK(period IN ('day','week','month')), amount INTEGER, pending INTEGER, pending_at INTEGER, PRIMARY KEY(user,kind,period)) STRICT;
  CREATE TABLE rewards(user INTEGER PRIMARY KEY REFERENCES users(id), wagered INTEGER NOT NULL DEFAULT 0, rake INTEGER NOT NULL DEFAULT 0, claimed INTEGER NOT NULL DEFAULT 0, daily_at INTEGER NOT NULL DEFAULT 0) STRICT;
  CREATE TABLE tasks(user INTEGER NOT NULL REFERENCES users(id), week INTEGER NOT NULL, key TEXT NOT NULL, claimed INTEGER NOT NULL DEFAULT 0, PRIMARY KEY(user,week,key)) STRICT;
  CREATE TABLE race(week INTEGER NOT NULL, user INTEGER NOT NULL REFERENCES users(id), rounds INTEGER NOT NULL DEFAULT 0, best REAL NOT NULL DEFAULT 0, restart INTEGER NOT NULL DEFAULT 0, PRIMARY KEY(week,user)) STRICT;

  CREATE TABLE payments(
    id INTEGER PRIMARY KEY, code TEXT NOT NULL UNIQUE, key TEXT NOT NULL, user INTEGER NOT NULL REFERENCES users(id), way TEXT NOT NULL CHECK(way IN ('in','out')),
    book TEXT NOT NULL CHECK(book IN ('test','live')), asset TEXT NOT NULL, amount INTEGER NOT NULL CHECK(amount>0), settled INTEGER, provider TEXT NOT NULL, provider_ref TEXT, address TEXT,
    state TEXT NOT NULL CHECK(state IN ('waiting','confirming','review','sending','done','failed','expired','refused')), reason TEXT, reviewed_by INTEGER REFERENCES users(id), made INTEGER NOT NULL, updated INTEGER NOT NULL, until INTEGER,
    UNIQUE(user,key), UNIQUE(provider,provider_ref), CHECK(book<>'live')
  ) STRICT;
  CREATE INDEX payments_user ON payments(user,id);
  CREATE TABLE payment_events(id INTEGER PRIMARY KEY, payment INTEGER NOT NULL REFERENCES payments(id), state TEXT NOT NULL, detail TEXT NOT NULL, t INTEGER NOT NULL) STRICT;
  CREATE TRIGGER payment_events_fixed BEFORE UPDATE ON payment_events BEGIN SELECT RAISE(ABORT,'payment history can''t be changed'); END;
  CREATE TRIGGER payment_events_kept BEFORE DELETE ON payment_events BEGIN SELECT RAISE(ABORT,'payment history can''t be deleted'); END;
  CREATE TABLE webhooks(provider TEXT NOT NULL, event TEXT NOT NULL, t INTEGER NOT NULL, PRIMARY KEY(provider,event)) STRICT;
  CREATE TABLE sandbox(ref TEXT PRIMARY KEY, way TEXT NOT NULL, asset TEXT NOT NULL, amount INTEGER NOT NULL, address TEXT NOT NULL, state TEXT NOT NULL, paid INTEGER NOT NULL DEFAULT 0, step INTEGER NOT NULL DEFAULT 0, due INTEGER) STRICT;

  -- What has to be true before live money can be considered. Recording evidence here doesn't open the gate.
  CREATE TABLE gate(item TEXT PRIMARY KEY, evidence TEXT NOT NULL, by INTEGER NOT NULL REFERENCES users(id), t INTEGER NOT NULL) STRICT;

  -- Each audit row carries the hash of the one before it, so a missing or edited row shows up.
  CREATE TABLE audit(id INTEGER PRIMARY KEY, t INTEGER NOT NULL, actor INTEGER NOT NULL, subject INTEGER, action TEXT NOT NULL, detail TEXT NOT NULL, prev TEXT NOT NULL, hash TEXT NOT NULL) STRICT;
  CREATE INDEX audit_subject ON audit(subject,id);
  CREATE TRIGGER audit_fixed BEFORE UPDATE ON audit BEGIN SELECT RAISE(ABORT,'the audit log can''t be changed'); END;
  CREATE TRIGGER audit_kept BEFORE DELETE ON audit BEGIN SELECT RAISE(ABORT,'the audit log can''t be deleted'); END;

  CREATE TABLE chat(id INTEGER PRIMARY KEY, user INTEGER NOT NULL REFERENCES users(id), text TEXT NOT NULL, t INTEGER NOT NULL, hidden INTEGER NOT NULL DEFAULT 0) STRICT;
  CREATE TABLE reports(msg INTEGER NOT NULL REFERENCES chat(id) ON DELETE CASCADE, user INTEGER NOT NULL REFERENCES users(id), PRIMARY KEY(msg,user)) STRICT;
  INSERT INTO users(id,name,pass,salt,role,status,made) VALUES(0,'(house)','','','house','closed',0);
  `,
  // Live tables: a round everyone shares. Its seed belongs to the house, so several bets can point at one seed and number.
  `
  CREATE TABLE live(
    id INTEGER PRIMARY KEY, tbl TEXT NOT NULL, no INTEGER NOT NULL, seed INTEGER NOT NULL REFERENCES seeds(id),
    state TEXT NOT NULL CHECK(state IN ('bet','play','done')), opened INTEGER NOT NULL, closes INTEGER NOT NULL, ends INTEGER NOT NULL,
    result TEXT, UNIQUE(tbl,no)
  ) STRICT;
  CREATE TRIGGER live_fixed BEFORE UPDATE ON live WHEN OLD.state<>'bet' AND NEW.result IS NOT OLD.result BEGIN SELECT RAISE(ABORT,'a live result can''t be changed'); END;
  CREATE TRIGGER live_kept BEFORE DELETE ON live BEGIN SELECT RAISE(ABORT,'live rounds can''t be deleted'); END;
  DROP INDEX seeds_one;
  CREATE UNIQUE INDEX seeds_one ON seeds(user,state) WHERE state<>'revealed' AND user<>0;
  CREATE TABLE rounds2(
    id INTEGER PRIMARY KEY, code TEXT NOT NULL UNIQUE, key TEXT NOT NULL, user INTEGER NOT NULL REFERENCES users(id), visit INTEGER NOT NULL REFERENCES visits(id),
    game TEXT NOT NULL, tbl TEXT, book TEXT NOT NULL, asset TEXT NOT NULL, season INTEGER NOT NULL DEFAULT 0,
    seed INTEGER NOT NULL REFERENCES seeds(id), client TEXT NOT NULL, nonce INTEGER NOT NULL,
    params TEXT NOT NULL, moves TEXT NOT NULL DEFAULT '[]', bet INTEGER NOT NULL CHECK(bet>0), staked INTEGER NOT NULL, pay INTEGER NOT NULL DEFAULT 0 CHECK(pay>=0),
    state TEXT NOT NULL DEFAULT 'open' CHECK(state IN ('open','done')), note TEXT, ends INTEGER, started INTEGER NOT NULL, ended INTEGER,
    live INTEGER REFERENCES live(id), UNIQUE(user,key)
  ) STRICT;
  INSERT INTO rounds2 SELECT *, NULL FROM rounds;
  DROP TABLE rounds;
  ALTER TABLE rounds2 RENAME TO rounds;
  CREATE UNIQUE INDEX rounds_nonce ON rounds(seed,nonce) WHERE live IS NULL;
  CREATE INDEX rounds_user ON rounds(user,id);
  CREATE INDEX rounds_recent ON rounds(ended) WHERE state='done' AND book='test';
  CREATE UNIQUE INDEX rounds_open ON rounds(user,game,book) WHERE state='open' AND live IS NULL;
  CREATE INDEX rounds_live ON rounds(live) WHERE live IS NOT NULL;
  CREATE TRIGGER rounds_fixed BEFORE UPDATE ON rounds WHEN OLD.state='done' BEGIN SELECT RAISE(ABORT,'settled rounds can''t be changed'); END;
  CREATE TRIGGER rounds_kept BEFORE DELETE ON rounds BEGIN SELECT RAISE(ABORT,'rounds can''t be deleted'); END;
  `,
  // The cashier: networks, destination tags, confirmations as they are counted, and addresses that take any amount.
  `
  ALTER TABLE payments ADD COLUMN net TEXT;
  ALTER TABLE payments ADD COLUMN tag TEXT;
  ALTER TABLE payments ADD COLUMN conf INTEGER NOT NULL DEFAULT 0;
  ALTER TABLE payments ADD COLUMN need INTEGER NOT NULL DEFAULT 1;
  ALTER TABLE payments ADD COLUMN anyway INTEGER NOT NULL DEFAULT 0;
  ALTER TABLE sandbox ADD COLUMN need INTEGER NOT NULL DEFAULT 1;
  `,
  // Getting back into an account, chasing lost payment messages, and a player's notifications.
  `
  CREATE TABLE resets(hash TEXT PRIMARY KEY, user INTEGER NOT NULL REFERENCES users(id), by INTEGER NOT NULL REFERENCES users(id), made INTEGER NOT NULL, until INTEGER NOT NULL, used INTEGER, two INTEGER NOT NULL DEFAULT 0) STRICT;
  ALTER TABLE users ADD COLUMN held_until INTEGER NOT NULL DEFAULT 0;
  ALTER TABLE payments ADD COLUMN chased INTEGER;
  ALTER TABLE payments ADD COLUMN tx TEXT;
  CREATE UNIQUE INDEX payments_tx ON payments(provider,tx) WHERE tx IS NOT NULL;
  CREATE INDEX payments_open ON payments(updated) WHERE state IN ('waiting','confirming','sending');
  CREATE TABLE notices(id INTEGER PRIMARY KEY, user INTEGER NOT NULL REFERENCES users(id), kind TEXT NOT NULL, detail TEXT NOT NULL, t INTEGER NOT NULL, seen INTEGER NOT NULL DEFAULT 0) STRICT;
  CREATE INDEX notices_user ON notices(user,id);
  `,
  // Football: real matches read from an outside source, and bets that wait for them to be played.
  `
  CREATE TABLE matches(id INTEGER PRIMARY KEY, league TEXT NOT NULL, t INTEGER NOT NULL, home TEXT NOT NULL, away TEXT NOT NULL, round INTEGER NOT NULL, gh INTEGER, ga INTEGER) STRICT;
  CREATE INDEX matches_league ON matches(league,t);
  CREATE TABLE feeds(league TEXT PRIMARY KEY, read INTEGER NOT NULL) STRICT;
  CREATE TABLE slips(
    id INTEGER PRIMARY KEY, code TEXT NOT NULL UNIQUE, key TEXT NOT NULL, no INTEGER NOT NULL, user INTEGER NOT NULL REFERENCES users(id), visit INTEGER NOT NULL REFERENCES visits(id),
    asset TEXT NOT NULL, legs TEXT NOT NULL, stake INTEGER NOT NULL CHECK(stake>0), most INTEGER NOT NULL, pay INTEGER NOT NULL DEFAULT 0 CHECK(pay>=0 AND pay<=MAX(most,stake)),
    state TEXT NOT NULL DEFAULT 'open' CHECK(state IN ('open','won','lost','void')), t INTEGER NOT NULL, settled INTEGER,
    UNIQUE(user,key,no)
  ) STRICT;
  CREATE INDEX slips_user ON slips(user,id);
  CREATE INDEX slips_open ON slips(state) WHERE state='open';
  CREATE TRIGGER slips_fixed BEFORE UPDATE ON slips WHEN OLD.state<>'open' OR NEW.legs IS NULL OR NEW.stake<>OLD.stake OR NEW.user<>OLD.user BEGIN SELECT RAISE(ABORT,'a settled bet can''t be changed'); END;
  CREATE TRIGGER slips_kept BEFORE DELETE ON slips BEGIN SELECT RAISE(ABORT,'bets can''t be deleted'); END;
  `,
];

export function open(file = join(config.data, 'vanta.db')) {
  const db = new DatabaseSync(file);
  db.exec(
    'PRAGMA journal_mode=WAL; PRAGMA synchronous=FULL; PRAGMA foreign_keys=ON; PRAGMA busy_timeout=5000; PRAGMA trusted_schema=OFF;',
  );
  return db;
}
export const db = open();

const statements = new Map();
/** A prepared statement, compiled once. Values always go in as parameters, never as text. */
export const q = sql => {
  let s = statements.get(sql);
  if (!s) statements.set(sql, (s = db.prepare(sql)));
  return s;
};

let depth = 0;
/** Runs f as one all-or-nothing step. IMMEDIATE takes the write lock first, so nothing read here can go stale. */
export function atomic(f) {
  if (depth) return f();
  db.exec('BEGIN IMMEDIATE');
  depth++;
  try {
    const out = f();
    db.exec('COMMIT');
    return out;
  } catch (e) {
    if (db.isTransaction) db.exec('ROLLBACK');
    throw e;
  } finally {
    depth--;
  }
}

export function migrate() {
  atomic(() => {
    const at = db.prepare('PRAGMA user_version').get().user_version;
    if (at > MIGRATIONS.length) throw new Error('This database was made by a newer version of Vanta');
    for (let i = at; i < MIGRATIONS.length; i++) db.exec(MIGRATIONS[i]);
    db.exec(`PRAGMA user_version=${MIGRATIONS.length}`);
  });
}
migrate();
