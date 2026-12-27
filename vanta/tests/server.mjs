// node tests/server.mjs  -  starts the server on a spare port with an empty database and tries to break it.
import { spawn } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { settle, check, RACE } from '../js/rounds.js';
const dir = mkdtempSync(join(tmpdir(), 'vanta-')),
  port = 18000 + Math.floor(Math.random() * 2000),
  base = `http://127.0.0.1:${port}`,
  OK = 'https://xentd.github.io',
  run = () =>
    spawn(process.execPath, ['--no-warnings', new URL('../server/index.mjs', import.meta.url).pathname], {
      env: {
        ...process.env,
        PORT: port,
        DATA_DIR: dir,
        ADMIN_NAMES: 'Boss',
        BLOCKED_WORDS: 'badword',
        SIGNUPS_PER_HOUR: '9',
      },
      stdio: ['ignore', 'pipe', 'inherit'],
    });
let p = run();
const up = () => new Promise(f => p.stdout.once('data', f)),
  call = async (path, b, token, o = {}) => {
    const r = await fetch(base + path, {
      method: b === undefined ? 'GET' : 'POST',
      headers: {
        origin: OK,
        ...(b !== undefined && { 'content-type': 'application/json' }),
        ...(token && { authorization: 'Bearer ' + token }),
        ...o,
      },
      body: b === undefined ? undefined : typeof b === 'string' ? b : JSON.stringify(b),
    });
    return { code: r.status, h: r.headers, ...(await r.json().catch(() => ({}))) };
  },
  wait = ms => new Promise(f => setTimeout(f, ms)),
  done = s => console.log('ok  ' + s);
try {
  await up();
  const who = async (name, pass = 'correct horse') => call('/api/signup', { name, pass, adult: true });
  assert.equal((await who('ab')).code, 400);
  assert.equal((await who('<script>')).code, 400);
  assert.equal((await who('Badw0rd')).code, 400);
  assert.equal((await who('Short', '1234567')).code, 400);
  assert.equal((await call('/api/signup', { name: 'Young', pass: 'correct horse' })).code, 400);
  const a = await who('Alice');
  assert.equal(a.code, 200);
  assert.equal(a.me.race.balance, 10000);
  assert.equal((await who('alice')).code, 409);
  const b = await who('Bob'),
    c = await who('Cara'),
    d = await who('Dan'),
    boss = await who('Boss');
  assert(boss.me.admin && !a.me.admin);
  done('accounts: names, passwords and duplicates are checked');
  assert.equal((await call('/api/login', { name: 'Alice', pass: 'wrong' })).code, 401);
  assert.equal((await call('/api/login', { name: { $: 1 }, pass: ['x'] })).code, 401);
  const a2 = await call('/api/login', { name: 'ALICE', pass: 'correct horse' });
  assert.equal(a2.code, 200);
  assert.notEqual(a2.token, a.token);
  assert.equal((await call('/api/me', undefined, 'f'.repeat(64))).code, 401);
  assert.equal((await call('/api/me')).code, 401);
  assert.equal((await call('/api/logout', {}, a2.token)).code, 200);
  assert.equal((await call('/api/me', undefined, a2.token)).code, 401);
  done('sign in, sign out, and fake tokens are refused');
  const good = {
    dice: { t: 50, over: true },
    limbo: { t: 2 },
    wheel: { risk: 'medium', n: 20 },
    plinko: { risk: 'high', rows: 16 },
    keno: { mode: 'bold', picks: [1, 5, 9] },
    roulette: { bets: { red: 60, 17: 40 } },
    baccarat: { bets: { banker: 100 } },
  };
  let bal = 10000,
    next = a.me.race.next;
  for (let i = 0; i < 42; i++) {
    const game = Object.keys(good)[i % 7],
      r = await call('/api/play', { game, params: good[game], bet: 100, client: 'mine' }, a.token);
    assert.equal(r.code, 200, r.error);
    assert.equal(createHash('sha256').update(r.seed).digest('hex'), next);
    next = r.race.next;
    const k = check(game, good[game], 100),
      s = settle(game, k.p, k.stake, r.seed, 'mine', i + 1);
    assert.equal(r.pay, s.pay);
    bal = Math.round((bal - 100 + r.pay) * 100) / 100;
    assert.equal(r.race.balance, bal);
    if (i % 8 === 7) await wait(2100);
  }
  done('race: every seed matches the hash shown before the bet, and pay and balance agree');
  await wait(2100);
  for (const x of [
    { game: 'dice', params: { t: 50, over: true }, bet: -5 },
    { game: 'dice', params: { t: 50, over: true }, bet: 1e6 },
    { game: 'dice', params: { t: 1, over: true }, bet: 10 },
    { game: 'dice', params: { t: 50, over: true }, bet: '10' },
    { game: 'limbo', params: { t: 1 }, bet: 10 },
    { game: 'keno', params: { mode: 'bold', picks: [1, 1] }, bet: 10 },
  ])
    assert.equal((await call('/api/play', x, b.token)).code, 400);
  await wait(2100);
  for (const x of [
    { game: 'roulette', params: { bets: { red: -5, black: 20 } } },
    { game: 'roulette', params: { bets: { 99: 20 } } },
    { game: 'mines', params: {}, bet: 10 },
    { game: '__proto__', params: {}, bet: 10 },
    { game: 'constructor', bet: 1 },
    { game: 'dice', params: null, bet: 10 },
    { game: 'plinko', params: { risk: 'high', rows: 99 }, bet: 5 },
  ])
    assert.equal((await call('/api/play', x, b.token)).code, 400);
  assert.equal((await call('/api/me', undefined, b.token)).race.balance, 10000);
  assert.equal((await call('/api/play', { game: 'dice', params: good.dice, bet: 5 })).code, 401);
  done('race: bad bets are refused and cost nothing');
  await wait(2100);
  const many = await Promise.all(
      Array.from({ length: 8 }, () => call('/api/play', { game: 'limbo', params: { t: 1e6 }, bet: 3000 }, c.token)),
    ),
    won = many.filter(r => r.code === 200);
  assert(won.length <= 3 && won.length > 0);
  const left = (await call('/api/me', undefined, c.token)).race;
  assert.equal(left.balance, 10000 - 3000 * won.length + won.reduce((s, r) => s + r.pay, 0));
  done('race: bets sent at once can’t overspend');
  await wait(2100);
  const fast = await Promise.all(
    Array.from({ length: 20 }, () => call('/api/play', { game: 'dice', params: good.dice, bet: 1 }, d.token)),
  );
  assert(fast.some(r => r.code === 429));
  const top = await call('/api/board', undefined, a.token);
  assert(top.top.length >= 3);
  for (let i = 1; i < top.top.length; i++) assert(top.top[i - 1].balance >= top.top[i].balance);
  assert.equal(top.top.findIndex(x => x.name === 'Alice') + 1, top.me.place);
  assert(!JSON.stringify(top).match(/pass|salt|seed/));
  assert.equal((await call('/api/restart', {}, a.token)).code, 400);
  done('leaderboard: in order, with no private fields');
  assert.equal((await call('/api/chat', { text: 'hello' })).code, 401);
  for (const t of ['', '   ', 'go to evil.com', 'join discord . gg/x', 'https://x', 'b@dword', 'free t.me/abc'])
    assert.equal((await call('/api/chat', { text: t }, a.token)).code, 400, t);
  const m = await call('/api/chat', { text: '<img src=x onerror=alert(1)>\u202e hi' }, a.token);
  assert.equal(m.code, 200);
  const got = await call('/api/chat?after=0');
  assert.equal(got.list.at(-1).text, '<img src=x onerror=alert(1)> hi');
  assert.equal((await call('/api/chat', { text: '<img src=x onerror=alert(1)> hi' }, a.token)).code, 400);
  for (let i = 0; i < 4; i++) await call('/api/chat', { text: 'line ' + i }, a.token);
  assert.equal((await call('/api/chat', { text: 'line 9' }, a.token)).code, 429);
  done('chat: links, blocked words, repeats and floods are stopped');
  assert.equal((await call('/api/report', { id: m.id }, a.token)).code, 404);
  for (const t of [b, b, c]) await call('/api/report', { id: m.id }, t.token);
  assert((await call('/api/chat')).list.some(x => x.id === m.id));
  await call('/api/report', { id: m.id }, d.token);
  const after = await call('/api/chat');
  assert(!after.list.some(x => x.id === m.id) && after.gone.includes(m.id));
  const n = (await call('/api/chat', { text: 'morning all' }, b.token)).id;
  assert.equal((await call('/api/moderate', { id: n, mute: 2 }, a.token)).code, 403);
  assert.equal((await call('/api/moderate', { id: n, mute: 2 }, boss.token)).code, 200);
  assert.equal((await call('/api/chat', { text: 'still here' }, b.token)).code, 403);
  done('chat: three reports hide a message, and only moderators can mute');
  assert.equal((await call('/api/play', '{"a":', a.token)).code, 400);
  const big = await call('/api/chat', { text: 'x'.repeat(20000) }, a.token).catch(() => ({ code: 413 }));
  assert.equal(big.code, 413);
  assert.equal((await call('/api/nope')).code, 404);
  assert.equal(
    (await call('/api/health', undefined, null, { origin: 'https://evil.example' })).h.get(
      'access-control-allow-origin',
    ),
    null,
  );
  assert.equal((await call('/api/health')).h.get('access-control-allow-origin'), OK);
  done('bad JSON, huge requests and other websites are refused');
  p.kill('SIGTERM');
  await new Promise(f => p.once('exit', f));
  p = run();
  await up();
  assert.equal((await call('/api/me', undefined, a.token)).race.balance, bal);
  done('accounts and balances survive a restart');
  assert.equal((await call('/api/delete', { pass: 'nope' }, a.token)).code, 401);
  assert.equal((await call('/api/delete', { pass: 'correct horse' }, a.token)).code, 200);
  assert.equal((await call('/api/me', undefined, a.token)).code, 401);
  assert(!(await call('/api/chat')).list.some(x => x.name === 'Alice'));
  assert(!(await call('/api/board')).top.some(x => x.name === 'Alice'));
  done('deleting an account removes its messages and scores');
  for (let i = 0; i < 12; i++) var last = await call('/api/login', { name: 'Bob', pass: 'guess' + i });
  assert.equal(last.code, 429);
  done('password guessing is slowed down');
  assert.equal(Object.keys(RACE).length, 7);
  console.log('All server checks passed');
} finally {
  p.kill('SIGKILL');
  rmSync(dir, { recursive: true, force: true });
}
