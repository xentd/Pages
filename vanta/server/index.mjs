/* Vanta's server. Node 22.16 or newer, nothing to install: `node server/index.mjs`. */
import http from 'node:http';
import { config } from './config.mjs';
import { db } from './db.mjs';
import { audit } from './audit.mjs';
import * as auth from './auth.mjs';
import * as fair from './fair.mjs';
import * as play from './play.mjs';
import * as safer from './safer.mjs';
import * as rewards from './rewards.mjs';
import * as pay from './payments.mjs';
import * as social from './social.mjs';
import * as account from './account.mjs';
import * as admin from './admin.mjs';
import * as live from './live.mjs';
import * as tables from './tables.mjs';
import * as football from './football.mjs';
import { recordEvidence } from './compliance.mjs';
import { tick as sandboxTick } from './sandbox.mjs';
import { checkBooks, checkQuietly, quickCheck, running, status } from './status.mjs';
import * as notices from './notices.mjs';
import { serve } from './static.mjs';
import { limit, Refusal, refuse } from './util.mjs';

// ---- routes: [who may call it, what it does] ----
const any = 'anyone';
const player = 'player';
const signedIn = token => ({ token, me: account.me(auth.whoIs(token)) });
const done =
  f =>
  async (...a) => (await f(...a), {});

const GET = {
  health: [any, () => ({ ok: quickCheck(), paused: !!status.frozen, online: live.online(), version: config.version })],
  start: [
    any,
    c => ({
      me: c.user ? account.me(c.user) : null,
      signup: config.signup,
      setup: !!auth.ownerCode,
      policy: play.policy,
    }),
  ],
  feed: [any, () => play.feed()],
  popular: [any, () => play.popular()],
  notices: [player, c => notices.list(c.user.id)],
  table: [any, c => tables.table(c)],
  tables: [any, c => tables.glance(c)],
  football: [any, c => football.league(c.query.league)],
  slips: [player, c => football.slips(c.user.id, c.query.before)],
  chat: [any, () => ({ list: social.messages(), online: live.online() })],
  race: [any, c => social.race(c.user)],
  bets: [player, c => play.history(c.user.id, c.query)],
  overview: [player, c => account.overview(c.user)],
  visits: [player, c => account.visits(c.user, c.query.before)],
  transactions: [player, c => account.transactions(c.user, c.query)],
  payments: [player, c => ({ list: pay.payments(c.user.id) })],
  safer: [player, c => safer.controls(c.user)],
  security: [player, c => auth.security(c.user)],
  'admin/overview': ['admin', () => admin.dashboard()],
  'admin/people': ['admin', c => ({ list: admin.people(c.query.search) })],
  'admin/log': ['admin', c => ({ list: admin.log(c.query.before) })],
};
const POST = {
  signup: [any, async c => signedIn(await auth.signup(c.body, c.ip, c.agent))],
  login: [any, async c => signedIn(await auth.login(c.body, c.ip, c.agent))],
  reset: [any, async c => signedIn(await auth.useReset(c.body, c.ip, c.agent))],
  'notices/seen': [player, done(c => notices.seen(c.user.id))],
  logout: [player, c => (auth.signOut(c.user, c.body.id), c.body.id ? {} : { token: '' })],
  password: [player, done(c => auth.changePassword(c.user, c.body))],
  'two/start': [player, c => auth.startTwoStep(c.user)],
  'two/finish': [player, c => auth.finishTwoStep(c.user, c.body)],
  'two/stop': [player, done(c => auth.stopTwoStep(c.user, c.body))],
  close: [player, async c => (await auth.closeAccount(c.user, c.body), { token: '' })],
  prefer: [player, done(c => account.prefer(c.user, c.body))],
  play: [player, c => (running(), play.start(c.user, c.body))],
  'table/bet': [player, c => (running(), tables.bet(c.user, c.body))],
  slip: [player, c => (running(), football.place(c.user, c.body))],
  move: [player, c => (running(), play.move(c.user, c.body))],
  wait: [player, c => play.wait(c.user, c.body)],
  rotate: [player, c => fair.rotate(c.user.id, c.body.client)],
  claim: [player, c => (running(), rewards.claim(c.user, c.body))],
  swap: [player, c => (running(), rewards.swap(c.user, c.body))],
  'race/restart': [player, c => rewards.restartRace(c.user)],
  deposit: [player, c => (running(), pay.deposit(c.user, c.body))],
  'sandbox/pay': [player, c => pay.pretendToPay(c.user, c.body)],
  withdraw: [player, c => (running(), pay.withdraw(c.user, c.body))],
  vault: [player, c => (running(), pay.vault(c.user, c.body))],
  'safer/limit': [player, c => (safer.setLimit(c.user, c.body), safer.controls(c.user))],
  'safer/remind': [player, done(c => safer.setReminder(c.user, c.body.minutes))],
  'safer/seen': [player, done(c => safer.seenReminder(c.user))],
  'safer/break': [player, done(c => safer.takeBreak(c.user, c.body.ms))],
  'safer/exclude': [player, done(c => safer.exclude(c.user, c.body.ms))],
  'safer/return': [player, done(c => safer.comeBack(c.user))],
  chat: [player, c => social.say(c.user, c.body)],
  report: [player, done(c => social.report(c.user, c.body))],
  moderate: ['moderator', done(c => social.moderate(c.user, c.body))],
  'admin/invite': ['admin', c => admin.invite(c.user)],
  'admin/person': ['admin', done(c => admin.setPerson(c.user, c.body))],
  'admin/reset': ['admin', c => admin.resetFor(c.user, c.body)],
  'admin/review': ['admin', done(c => (running(), pay.review(c.user, c.body)))],
  'admin/check': ['admin', () => checkQuietly()],
  'admin/backup': ['admin', c => admin.backupNow(c.user.id)],
  'admin/gate': ['owner', done(c => recordEvidence(c.user, c.body))],
};

/** What a closed country can't do. Taking money out, limits, breaks and signing out always work. */
const HERE_ONLY = new Set(['signup', 'play', 'table/bet', 'slip', 'deposit', 'claim', 'swap', 'race/restart']);

// ---- requests ----
const CSP =
  "default-src 'none'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; font-src 'self'; connect-src 'self'; media-src 'self' blob:; manifest-src 'self'; worker-src 'self'; base-uri 'none'; form-action 'self'; frame-ancestors 'none'";
const HEAD = {
  'content-security-policy': CSP,
  'x-content-type-options': 'nosniff',
  'referrer-policy': 'same-origin',
  'cross-origin-opener-policy': 'same-origin',
  'cross-origin-resource-policy': 'same-origin',
  'permissions-policy': 'camera=(), microphone=(), geolocation=(), payment=(), usb=()',
  'x-frame-options': 'DENY',
};
const first = v =>
  String(v || '')
    .split(',')[0]
    .trim();

/** Who is asking. A visitor can send any header they like, so only what the host's own proxy wrote is believed. */
function visitor(req) {
  const direct = req.socket.remoteAddress || '?';
  if (!config.proxy) return direct;
  if (config.ipHeader) return String(req.headers[config.ipHeader] || '').trim() || direct;
  return (
    String(req.headers['x-forwarded-for'] || '')
      .split(',')
      .at(-1)
      .trim() || direct
  );
}

function readBody(req) {
  return new Promise((ok, no) => {
    const parts = [];
    let size = 0;
    req.on('data', d => {
      size += d.length;
      if (size > 16384) {
        no(new Refusal(413, 'Too much data'));
        req.removeAllListeners('data');
        req.resume();
      } else parts.push(d);
    });
    req.on('end', () => ok(Buffer.concat(parts).toString('utf8')));
    req.on('error', () => no(new Refusal(400, 'Bad request')));
  });
}
function parse(raw) {
  try {
    const o = raw ? JSON.parse(raw) : {};
    if (o && typeof o === 'object' && !Array.isArray(o)) return o;
  } catch {
    /* falls through */
  }
  return refuse(400, 'Bad request');
}

const server = http.createServer(async (req, res) => {
  const secure = config.proxy && first(req.headers['x-forwarded-proto']) === 'https';
  const head = { ...HEAD, ...(secure && { 'strict-transport-security': 'max-age=31536000' }) };
  const cookieName = secure ? '__Host-vanta' : 'vanta';
  const send = (code, data, more) => {
    if (res.headersSent || res.destroyed) return;
    res.writeHead(code, { ...head, 'content-type': 'application/json', 'cache-control': 'no-store', ...more });
    res.end(JSON.stringify(data));
  };
  try {
    let url;
    try {
      url = new URL(req.url, 'http://x');
    } catch {
      refuse(400, 'Bad request');
    }
    const ip = visitor(req);
    limit('ip' + ip, 1500, 6e4);
    if (!url.pathname.startsWith('/api/')) {
      if ((req.method === 'GET' || req.method === 'HEAD') && serve(req, res, url.pathname, head)) return;
      refuse(404, 'Not found');
    }
    const name = url.pathname.slice(5);
    if (req.method === 'POST' && name.startsWith('webhooks/'))
      return (pay.webhook(name.slice(9), req.headers, await readBody(req)), send(200, { ok: true }));

    const token = new RegExp(`(?:^|;\\s*)${cookieName}=([0-9a-f]{64})`).exec(req.headers.cookie || '')?.[1];
    const user = auth.whoIs(token);
    if (req.method === 'GET' && name === 'live') {
      limit('live' + ip, 60, 6e4);
      res.writeHead(200, {
        ...head,
        'content-type': 'text/event-stream',
        'cache-control': 'no-store',
        'x-accel-buffering': 'no',
      });
      if (!live.subscribe(res, user?.id)) res.end();
      return;
    }
    if (req.method === 'GET' && name === 'statement.csv' && user) {
      limit('csv' + user.id, 5, 6e4);
      res.writeHead(200, {
        ...head,
        'content-type': 'text/csv; charset=utf-8',
        'cache-control': 'no-store',
        'content-disposition': 'attachment; filename="vanta-transactions.csv"',
      });
      return res.end(account.statement(user));
    }
    const table = req.method === 'GET' ? GET : req.method === 'POST' ? POST : {};
    if (!Object.hasOwn(table, name)) refuse(404, 'Not found');
    const [who, run] = table[name];
    if (req.method === 'POST') {
      // A page on another site can't set this header or this origin, so it can't act as a signed-in player.
      const origin = req.headers.origin;
      if (
        req.headers['x-vanta'] !== '1' ||
        (origin && (!URL.canParse(origin) || new URL(origin).host !== req.headers.host))
      )
        refuse(403, 'Bad request');
    }
    if (config.closedTo.length && HERE_ONLY.has(name)) {
      const from = config.proxy && String(req.headers[config.countryHeader] || '').toUpperCase();
      if (!/^[A-Z]{2}$/.test(from) || from === 'XX' || config.closedTo.includes(from))
        refuse(451, 'Vanta isn’t open in your country', { closed: true });
    }
    if (who !== any) {
      if (!user) refuse(401, 'Sign in first');
      if (!admin.atLeast(user, who)) refuse(403, 'You can’t do that');
      user.token = token;
    }
    const out = await run({
      user,
      ip,
      agent: req.headers['user-agent'],
      query: Object.fromEntries(url.searchParams),
      body: req.method === 'POST' ? parse(await readBody(req)) : {},
    });
    let cookie;
    if (typeof out.token === 'string') {
      cookie = {
        'set-cookie': `${cookieName}=${out.token}; Path=/; HttpOnly; SameSite=Strict; Max-Age=${out.token ? 2592000 : 0}${secure ? '; Secure' : ''}`,
      };
      delete out.token;
    }
    send(200, out, cookie);
  } catch (e) {
    if (!(e instanceof Refusal)) console.error(new Date().toISOString(), req.method, req.url.split('?')[0], e);
    const known = e instanceof Refusal;
    send(known ? e.code : 500, {
      error: known ? e.message : 'Something broke on our side. Nothing was taken from your balance',
      ...(known && e.extra),
    });
  }
});
server.headersTimeout = 15000;
server.requestTimeout = 20000;
server.keepAliveTimeout = 65000;

// ---- start ----
const { frozen } = checkBooks();
if (frozen) console.error('Started in a paused state:', frozen);
const setup = auth.prepareOwner();
const every = (ms, f) =>
  setInterval(async () => {
    try {
      await f();
    } catch (e) {
      console.error(new Date().toISOString(), 'background job', e);
    }
  }, ms).unref();
every(1000, () => (play.sweep(), sandboxTick()));
every(200, tables.tick);
every(Math.max(200, 6e4 / config.sportsPace), football.tick);
every(6e4, pay.expireOld);
every(6e4, pay.chase);
every(36e5, checkQuietly);
every(36e5, () => db.prepare('DELETE FROM sessions WHERE until<?').run(Date.now()));
every(6e5, () => Date.now() - admin.lastBackup() > 864e5 && admin.backupNow());
server.listen({ port: config.port, backlog: 4096 }, () => {
  audit(0, null, 'server started', { node: process.version });
  console.log(`Vanta is running on http://localhost:${server.address().port}`);
  football.tick().catch(() => {});
  if (setup) console.log(`No owner yet. Open the site, choose New account, and use this code: ${setup}`);
});
let stopping = false;
for (const s of ['SIGTERM', 'SIGINT'])
  process.on(s, () => {
    if (stopping) return;
    stopping = true;
    live.closeStreams();
    server.close(() => {
      db.close();
      process.exit(0);
    });
    setTimeout(() => process.exit(0), 5000).unref();
  });
