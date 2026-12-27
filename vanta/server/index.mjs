/* Vanta's server: accounts, chat and the weekly race. Node 22.13 or newer, nothing to install.
   There is no money here. Race credits start at 10,000 each week and can't be bought, sent or withdrawn. */
import http from 'node:http';
import { DatabaseSync } from 'node:sqlite';
import { randomBytes, scrypt, timingSafeEqual, createHash } from 'node:crypto';
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { promisify } from 'node:util';
import { check, settle } from '../js/rounds.js';

const env = process.env,
  PORT = +(env.PORT || 8787),
  DIR = env.DATA_DIR || './data',
  ORIGINS = (env.ALLOW_ORIGIN || 'https://xentd.github.io').split(',').map(s => s.trim()),
  ADMINS = new Set(
    (env.ADMIN_NAMES || '')
      .toLowerCase()
      .split(',')
      .map(s => s.trim())
      .filter(Boolean),
  ),
  BLOCKED = (env.BLOCKED_WORDS || '')
    .toLowerCase()
    .split(',')
    .map(s => s.trim())
    .filter(Boolean),
  PROXY = env.TRUST_PROXY === '1';
const DAY = 864e5,
  START = 10000,
  kdf = promisify(scrypt),
  sha = s => createHash('sha256').update(s).digest('hex'),
  week = () => Math.floor((Date.now() / DAY + 3) / 7),
  ends = () => ((week() + 1) * 7 - 3) * DAY,
  two = x => Math.round(x * 100) / 100;
mkdirSync(DIR, { recursive: true });
const db = new DatabaseSync(join(DIR, 'vanta.db'));
db.exec(`PRAGMA journal_mode=WAL; PRAGMA foreign_keys=ON; PRAGMA busy_timeout=4000;
CREATE TABLE IF NOT EXISTS users(id INTEGER PRIMARY KEY, name TEXT NOT NULL UNIQUE COLLATE NOCASE, pass TEXT NOT NULL, salt TEXT NOT NULL, made INTEGER NOT NULL, muted INTEGER NOT NULL DEFAULT 0);
CREATE TABLE IF NOT EXISTS sessions(hash TEXT PRIMARY KEY, user INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE, until INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS chat(id INTEGER PRIMARY KEY, user INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE, text TEXT NOT NULL, t INTEGER NOT NULL, hidden INTEGER NOT NULL DEFAULT 0);
CREATE TABLE IF NOT EXISTS reports(msg INTEGER NOT NULL REFERENCES chat(id) ON DELETE CASCADE, user INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE, PRIMARY KEY(msg,user));
CREATE TABLE IF NOT EXISTS race(week INTEGER NOT NULL, user INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE, balance REAL NOT NULL, best REAL NOT NULL DEFAULT 0, rounds INTEGER NOT NULL DEFAULT 0, restart INTEGER NOT NULL DEFAULT 0, seed TEXT NOT NULL, PRIMARY KEY(week,user));
CREATE INDEX IF NOT EXISTS race_top ON race(week, balance DESC);
CREATE TABLE IF NOT EXISTS plays(id INTEGER PRIMARY KEY, week INTEGER NOT NULL, user INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE, game TEXT NOT NULL, params TEXT NOT NULL, bet REAL NOT NULL, pay REAL NOT NULL, seed TEXT NOT NULL, client TEXT NOT NULL, nonce INTEGER NOT NULL, note TEXT NOT NULL, t INTEGER NOT NULL);`);
const cache = new Map(),
  q = s => cache.get(s) || (cache.set(s, db.prepare(s)), cache.get(s));

class Fail extends Error {
  constructor(code, text) {
    super(text);
    this.code = code;
  }
}
const no = (code, text) => {
  throw new Fail(code, text);
};
// ---- limits: how many of each thing one address or player may do in a window ----
const hits = new Map();
function limit(key, max, ms) {
  const now = Date.now(),
    l = (hits.get(key) || []).filter(t => now - t < ms);
  if (l.length >= max) {
    hits.set(key, l);
    no(429, 'Too fast. Wait a moment and try again.');
  }
  l.push(now);
  hits.set(key, l);
}
setInterval(() => {
  const now = Date.now();
  for (const [k, l] of hits) if (now - l.at(-1) > 36e5) hits.delete(k);
  q('DELETE FROM sessions WHERE until<?').run(now);
  q('DELETE FROM chat WHERE t<?').run(now - 30 * DAY);
  q('DELETE FROM plays WHERE t<?').run(now - 60 * DAY);
}, 6e5).unref();
const seen = new Map(),
  online = () => {
    const now = Date.now();
    let n = 0;
    for (const [k, t] of seen) now - t < 9e4 ? n++ : seen.delete(k);
    return n;
  };

// ---- accounts ----
const NAME = /^[A-Za-z0-9_]{3,16}$/,
  text = (v, max) =>
    typeof v === 'string'
      ? v
          .normalize('NFKC')
          .replace(/[\p{C}\p{Zl}\p{Zp}]/gu, '')
          .replace(/\s+/g, ' ')
          .trim()
          .slice(0, max)
      : '';
const plain = s =>
    s
      .toLowerCase()
      .replace(/[@4]/g, 'a')
      .replace(/3/g, 'e')
      .replace(/[1!|]/g, 'i')
      .replace(/0/g, 'o')
      .replace(/[5$]/g, 's')
      .replace(/7/g, 't')
      .replace(/[^a-z]/g, ''),
  rude = s => {
    const p = plain(s);
    return BLOCKED.some(w => p.includes(plain(w)));
  };
function session(user) {
  const token = randomBytes(32).toString('hex');
  q('INSERT INTO sessions VALUES(?,?,?)').run(sha(token), user, Date.now() + 60 * DAY);
  return token;
}
const mine = u => {
  const r = entry(u.id);
  return { name: u.name, admin: ADMINS.has(u.name.toLowerCase()), race: status(r) };
};
function who(req) {
  const t = /^Bearer ([0-9a-f]{64})$/.exec(req.headers.authorization || '')?.[1],
    u =
      t &&
      q('SELECT u.* FROM sessions s JOIN users u ON u.id=s.user WHERE s.hash=? AND s.until>?').get(sha(t), Date.now());
  if (!u) no(401, 'Sign in first');
  seen.set(u.id, Date.now());
  return { ...u, token: sha(t) };
}
const guest = req => {
  try {
    return who(req);
  } catch {
    return null;
  }
};

// ---- race ----
function entry(user) {
  const w = week();
  q('INSERT OR IGNORE INTO race(week,user,balance,seed) VALUES(?,?,?,?)').run(
    w,
    user,
    START,
    randomBytes(32).toString('hex'),
  );
  return q('SELECT * FROM race WHERE week=? AND user=?').get(w, user);
}
const status = r => ({
  balance: r.balance,
  best: r.best,
  rounds: r.rounds,
  next: sha(r.seed),
  ends: ends(),
  place: 1 + q('SELECT COUNT(*) n FROM race WHERE week=? AND rounds>0 AND balance>?').get(r.week, r.balance).n,
  restart: r.balance < 100 && Date.now() - r.restart > DAY,
});
const board = me => {
  const l = q(
      'SELECT u.name, r.balance, r.best, r.rounds FROM race r JOIN users u ON u.id=r.user WHERE r.week=? AND r.rounds>0 ORDER BY r.balance DESC, r.rounds ASC LIMIT 50',
    ).all(week()),
    last = q(
      'SELECT u.name, r.balance FROM race r JOIN users u ON u.id=r.user WHERE r.week=? AND r.rounds>0 ORDER BY r.balance DESC, r.rounds ASC LIMIT 3',
    ).all(week() - 1);
  return {
    ends: ends(),
    players: q('SELECT COUNT(*) n FROM race WHERE week=? AND rounds>0').get(week()).n,
    top: l,
    last,
    me: me ? status(entry(me.id)) : null,
  };
};

const routes = {
  'GET /api/health': () => ({ ok: true, online: online() }),
  async 'POST /api/signup'(req, b, ip) {
    if (!NAME.test(b.name || '')) no(400, 'Names are 3 to 16 letters, numbers or underscores');
    if (rude(b.name)) no(400, 'Pick a different name');
    if (typeof b.pass !== 'string' || b.pass.length < 8 || b.pass.length > 128)
      no(400, 'Passwords need 8 to 128 characters');
    if (b.adult !== true) no(400, 'You need to be 18 or over');
    limit('signup' + ip, +(env.SIGNUPS_PER_HOUR || 5), 36e5);
    const salt = randomBytes(16).toString('hex'),
      pass = (await kdf(b.pass, salt, 32)).toString('hex');
    let id;
    try {
      id = Number(
        q('INSERT INTO users(name,pass,salt,made) VALUES(?,?,?,?)').run(b.name, pass, salt, Date.now()).lastInsertRowid,
      );
    } catch {
      no(409, 'That name is taken');
    }
    return { token: session(id), me: mine({ id, name: b.name }) };
  },
  async 'POST /api/login'(req, b, ip) {
    const name = String(b.name || '').slice(0, 16);
    limit('login' + ip, 20, 9e5);
    limit('login:' + name.toLowerCase(), 10, 9e5);
    const u = q('SELECT * FROM users WHERE name=?').get(name),
      got = await kdf(String(b.pass || '').slice(0, 128), u?.salt || 'none', 32); // the same work either way, so timing doesn't reveal which names exist
    if (!u || !timingSafeEqual(got, Buffer.from(u.pass, 'hex'))) no(401, 'Wrong name or password');
    return { token: session(u.id), me: mine(u) };
  },
  'POST /api/logout': req => {
    const u = who(req);
    q('DELETE FROM sessions WHERE hash=?').run(u.token);
    seen.delete(u.id);
    return {};
  },
  async 'POST /api/delete'(req, b) {
    const u = who(req);
    limit('delete' + u.id, 5, 9e5);
    if (!timingSafeEqual(await kdf(String(b.pass || '').slice(0, 128), u.salt, 32), Buffer.from(u.pass, 'hex')))
      no(401, 'Wrong password');
    q('DELETE FROM users WHERE id=?').run(u.id);
    seen.delete(u.id);
    return {};
  },
  'GET /api/me': req => mine(who(req)),
  'GET /api/board': req => board(guest(req)),
  'POST /api/play'(req, b) {
    const u = who(req);
    limit('play' + u.id, 12, 2000);
    let c;
    try {
      c = check(b.game, b.params, b.bet);
    } catch {
      no(400, 'That bet isn’t valid');
    }
    const client = text(b.client, 40) || 'vanta';
    db.exec('BEGIN IMMEDIATE');
    try {
      const r = entry(u.id);
      if (c.stake > r.balance) no(400, 'Not enough race credits');
      const nonce = r.rounds + 1,
        { pay, note } = settle(b.game, c.p, c.stake, r.seed, client, nonce),
        next = randomBytes(32).toString('hex'),
        balance = two(r.balance - c.stake + pay);
      q('UPDATE race SET balance=?, best=MAX(best,?), rounds=?, seed=? WHERE week=? AND user=?').run(
        balance,
        two(pay / c.stake),
        nonce,
        next,
        r.week,
        u.id,
      );
      q('INSERT INTO plays(week,user,game,params,bet,pay,seed,client,nonce,note,t) VALUES(?,?,?,?,?,?,?,?,?,?,?)').run(
        r.week,
        u.id,
        b.game,
        JSON.stringify(c.p),
        c.stake,
        pay,
        r.seed,
        client,
        nonce,
        note,
        Date.now(),
      );
      db.exec('COMMIT');
      return { seed: r.seed, client, nonce, bet: c.stake, pay, note, race: status(entry(u.id)) };
    } catch (e) {
      db.exec('ROLLBACK');
      throw e;
    }
  },
  'POST /api/restart': req => {
    const u = who(req),
      r = entry(u.id);
    if (!status(r).restart) no(400, 'You can restart once a day, when you have under 100 credits');
    q('UPDATE race SET balance=2500, restart=? WHERE week=? AND user=?').run(Date.now(), r.week, u.id);
    return { race: status(entry(u.id)) };
  },
  'GET /api/chat'(req, _, ip, url) {
    const u = guest(req),
      after = Math.max(0, parseInt(url.searchParams.get('after'), 10) || 0);
    if (!u) seen.set('g' + sha(ip), Date.now());
    const l = q(
        'SELECT c.id, u.name, c.text, c.t FROM (SELECT * FROM chat WHERE hidden=0 AND id>? ORDER BY id DESC LIMIT 60) c JOIN users u ON u.id=c.user ORDER BY c.id',
      ).all(after),
      gone = q('SELECT id FROM chat WHERE hidden=1 ORDER BY id DESC LIMIT 40')
        .all()
        .map(x => x.id);
    return { list: l.map(m => ({ ...m, admin: ADMINS.has(m.name.toLowerCase()) })), gone, online: online() };
  },
  'POST /api/chat'(req, b) {
    const u = who(req);
    if (u.muted > Date.now()) no(403, 'You’re muted for now');
    const s = text(b.text, 200);
    if (!s) no(400, 'Write something first');
    if (
      /https?:|www\.|\b[\w-]+\s*(\.|\(dot\)|\[dot\])\s*(com|net|org|gg|io|bet|xyz|me|co|casino|app|link|ru|uk)\b|discord\s*\.|t\s*\.\s*me/i.test(
        s,
      )
    )
      no(400, 'Links aren’t allowed in chat');
    if (rude(s)) no(400, 'That message isn’t allowed');
    limit('chat' + u.id, 5, 12000);
    const last = q('SELECT text FROM chat WHERE user=? ORDER BY id DESC LIMIT 1').get(u.id);
    if (last?.text === s) no(400, 'You just said that');
    return { id: Number(q('INSERT INTO chat(user,text,t) VALUES(?,?,?)').run(u.id, s, Date.now()).lastInsertRowid) };
  },
  'POST /api/report'(req, b) {
    const u = who(req),
      id = parseInt(b.id, 10) || 0;
    limit('report' + u.id, 10, 6e5);
    const m = q('SELECT * FROM chat WHERE id=?').get(id);
    if (!m || m.user === u.id) no(404, 'That message is gone');
    q('INSERT OR IGNORE INTO reports VALUES(?,?)').run(id, u.id);
    if (q('SELECT COUNT(*) n FROM reports WHERE msg=?').get(id).n >= 3)
      q('UPDATE chat SET hidden=1 WHERE id=?').run(id);
    return {};
  },
  'POST /api/moderate'(req, b) {
    const u = who(req);
    if (!ADMINS.has(u.name.toLowerCase())) no(403, 'Moderators only');
    const m = q('SELECT * FROM chat WHERE id=?').get(parseInt(b.id, 10) || 0);
    if (!m) no(404, 'That message is gone');
    q('UPDATE chat SET hidden=1 WHERE id=?').run(m.id);
    if (b.mute)
      q('UPDATE users SET muted=? WHERE id=?').run(
        Date.now() + Math.min(7 * 24, Math.max(1, +b.mute || 1)) * 36e5,
        m.user,
      );
    return {};
  },
};

const body = req =>
  new Promise((ok, fail) => {
    let n = 0;
    const l = [];
    req.on('data', d => {
      n += d.length;
      if (n > 8192) {
        fail(new Fail(413, 'Too much data'));
        req.destroy();
      } else l.push(d);
    });
    req.on('end', () => {
      try {
        const o = l.length ? JSON.parse(Buffer.concat(l)) : {};
        ok(o && typeof o === 'object' && !Array.isArray(o) ? o : {});
      } catch {
        fail(new Fail(400, 'Bad request'));
      }
    });
    req.on('error', () => fail(new Fail(400, 'Bad request')));
  });
const server = http.createServer(async (req, res) => {
  const origin = req.headers.origin,
    head = {
      'content-type': 'application/json',
      'cache-control': 'no-store',
      'x-content-type-options': 'nosniff',
      vary: 'Origin',
    };
  if (origin && ORIGINS.includes(origin))
    Object.assign(head, {
      'access-control-allow-origin': origin,
      'access-control-allow-headers': 'authorization,content-type',
      'access-control-allow-methods': 'GET,POST',
      'access-control-max-age': '86400',
    });
  const send = (code, o) => {
    if (res.headersSent || res.destroyed) return;
    res.writeHead(code, head);
    res.end(code === 204 ? undefined : JSON.stringify(o));
  };
  try {
    if (req.method === 'OPTIONS') return send(204);
    const url = new URL(req.url, 'http://x'),
      f = Object.hasOwn(routes, `${req.method} ${url.pathname}`) && routes[`${req.method} ${url.pathname}`];
    if (!f) no(404, 'Not found');
    const ip =
      (PROXY &&
        (req.headers['x-real-ip'] ||
          String(req.headers['x-forwarded-for'] || '')
            .split(',')[0]
            .trim())) ||
      req.socket.remoteAddress ||
      '?';
    limit('all' + ip, 600, 6e4);
    send(200, await f(req, req.method === 'POST' ? await body(req) : {}, ip, url));
  } catch (e) {
    if (!(e instanceof Fail)) console.error(e);
    send(e instanceof Fail ? e.code : 500, { error: e instanceof Fail ? e.message : 'Something broke on our side' });
  }
});
server.headersTimeout = 15000;
server.requestTimeout = 20000;
server.listen(PORT, () => console.log(`Vanta server on ${server.address().port}`));
for (const s of ['SIGTERM', 'SIGINT'])
  process.on(
    s,
    () =>
      server.close(() => {
        db.close();
        process.exit(0);
      }) && setTimeout(() => process.exit(0), 3000).unref(),
  );
