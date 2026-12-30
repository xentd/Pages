// node --test tests/   -  runs a real server on an empty database and tries to break it.
import { after, before, test } from 'node:test';
import assert from 'node:assert/strict';
import { createHmac, createHash, randomUUID } from 'node:crypto';
import { DatabaseSync } from 'node:sqlite';
import { execFileSync, spawn, spawnSync } from 'node:child_process';
import { existsSync, mkdtempSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { boot, PASS, ROOT, wait } from './helper.mjs';
import { replay, RULES } from '../js/core/games.js';
import { advise, Round } from '../js/core/blackjack.js';
import { SLOTS } from '../js/core/slots.js';
import { LIVE } from '../js/core/catalog.js';

let s, owner, ann, bob;
const GOOD = {
  dice: { t: 50, over: true },
  limbo: { t: 2 },
  wheel: { risk: 'medium', n: 20 },
  plinko: { risk: 'high', rows: 16 },
  keno: { mode: 'bold', picks: [1, 5, 9] },
  roulette: { bets: { red: 60, 17: 40 } },
  baccarat: { bets: { banker: 100 } },
  mines: { mines: 3 },
  tower: { d: 'medium' },
  heist: { d: 'medium' },
  coinflip: {},
  hilo: {},
  poker: {},
  blackjack: {},
  three: { plus: 40 },
  holdem: {},
  crash: { auto: 1.5, pace: 2.5 },
  sevens: {},
  vault: {},
  abyss: {},
  fox: {},
  rush: {},
  wyrm: {},
  tomb: {},
  storm: {},
  gems: {},
  cases: { risk: 'medium' },
  sicbo: { bets: { big: 60, x6: 20, t11: 20 } },
  dragontiger: { bets: { dragon: 60, suited: 40 } },
  balloon: { d: 'medium' },
  race: { race: 5, bets: { w3: 60, p1: 40 } },
};
const books = async () => {
  const b = (await owner.post('admin/check')).books;
  assert.deepEqual(b.faults, []);
  return b;
};
/** Plays any game to its end the way a cautious player would. */
async function finish(p, r) {
  for (let i = 0; !r.over && i < 60; i++) {
    let m;
    if (r.game === 'crash') r = (await p.post('wait', { code: r.code })).round;
    else {
      if (r.game === 'blackjack') m = { a: advise(Object.assign(Object.create(Round.prototype), r.view)) };
      else if (r.game === 'poker') m = { a: 'draw', hold: [0, 1] };
      else if (r.can.includes('cash') && i > 1) m = { a: 'cash' };
      else m = { mines: { a: 'pick', i }, tower: { a: 'pick', i: 0 } }[r.game] || { a: r.can[0] };
      const x = await p.move(r, m);
      assert.equal(x.status, 200, x.error);
      r = x.round;
    }
  }
  assert(r.over);
  return r;
}

before(async () => {
  s = await boot();
  [owner, ann, bob] = [s.person(), s.person(), s.person()];
});
after(async () => {
  assert.equal(s.errors, '', 'the server logged faults');
  await s.end();
});

test('accounts: names, passwords, age and duplicates are checked, and the first owner needs the code', async () => {
  const p = s.person();
  for (const [name, pass, adult] of [
    ['ab', PASS, true],
    ['<script>', PASS, true],
    ['Shorty', 'short 1', true],
    ['Easy', 'password1234', true],
    ['Hasname', 'hasname12345', true],
    ['Young', PASS, false],
    [{ a: 1 }, PASS, true],
  ])
    assert.equal((await p.post('signup', { name, pass, adult })).status, 400);
  const o = await owner.join('Boss', { invite: 'ownercode' });
  assert.equal(o.me.role, 'owner');
  assert.equal((await ann.join('Ann', { invite: 'ownercode' })).me.role, 'player', 'the code works once');
  assert.equal((await bob.join('Bob')).status, 200);
  assert.equal((await p.join('ANN')).status, 409);
});

test('sign-in: the cookie is HttpOnly and SameSite, wrong passwords fail alike, and signing out works', async () => {
  const r = await s.raw('/api/login', {
    method: 'POST',
    headers: { 'x-vanta': '1' },
    body: JSON.stringify({ name: 'ann', pass: PASS }),
  });
  assert.match(r.headers.get('set-cookie'), /^vanta=[0-9a-f]{64}; Path=\/; HttpOnly; SameSite=Strict/);
  assert(!(await r.text()).includes('token'));
  const p = s.person();
  const a = await p.post('login', { name: 'Ann', pass: 'nope nope nope' });
  const b = await p.post('login', { name: 'Nobody', pass: 'nope nope nope' });
  assert.deepEqual([a.status, a.error], [b.status, b.error]);
  assert.equal((await p.post('login', { name: { $ne: 1 }, pass: ['x'] })).status, 401);
  await p.post('login', { name: 'Ann', pass: PASS });
  assert.equal((await p.get('start')).me.name, 'Ann');
  const old = p.cookie;
  await p.post('logout');
  p.cookie = old;
  assert.equal((await p.get('overview')).status, 401);
  for (const cookie of ['', 'vanta=' + 'f'.repeat(64), "vanta=' OR 1=1"])
    assert.equal((await (await s.raw('/api/overview', { headers: { cookie } })).json()).error, 'Sign in first');
});

test('other websites can’t act for a player', async () => {
  const body = JSON.stringify({ to: 'btc' });
  assert.equal(
    (await s.raw('/api/rotate', { method: 'POST', headers: { cookie: ann.cookie }, body })).status,
    403,
    'no header',
  );
  for (const origin of ['https://evil.example', 'null'])
    assert.equal((await ann.post('rotate', {}, { origin })).status, 403);
  const r = await s.raw('/api/start', { headers: { origin: 'https://evil.example' } });
  assert.equal(r.headers.get('access-control-allow-origin'), null);
});

test('pages are served with strict headers, and server files, tests and data never are', async () => {
  const r = await s.raw('/');
  assert.equal(r.status, 200);
  assert.match(r.headers.get('content-security-policy'), /script-src 'self';/);
  assert.equal(r.headers.get('x-content-type-options'), 'nosniff');
  assert.match(await (await s.raw('/js/config.js')).text(), /\/api\//);
  for (const p of [
    '/server/index.mjs',
    '/server/config.mjs',
    '/tests/helper.mjs',
    '/package.json',
    '/data/vanta.db',
    '/../package.json',
    '/%2e%2e/package.json',
    '/js/..%2fserver/db.mjs',
    '/.git/config',
    '/js/',
  ])
    assert.equal((await s.raw(p)).status, 404, p);
  const part = await s.raw('/sfx/win.mp3', { headers: { range: 'bytes=0-1' } });
  assert.deepEqual([part.status, (await part.arrayBuffer()).byteLength], [206, 2]);
});

test('the lobby’s view of the live tables: rounds turn for people looking, and no result shows before betting closes', async () => {
  const t = await boot({ LIVE_PACE: '0.05' });
  const p = t.person();
  await p.join('Lola');
  await p.fund(5000);
  const first = (await p.get('tables')).list;
  assert.deepEqual(
    first.map(x => [x.id, x.phase, x.watching]),
    LIVE.map(x => [x.id, 'bet', 0]),
  );
  // someone looking from the lobby isn't counted as sitting at a table
  const table = await p.get('table?id=live-roulette');
  assert.equal((await p.get('tables')).list[0].watching, 1);
  await p.post('table/bet', {
    id: table.id,
    no: table.no,
    params: { bets: { red: 100 } },
    coin: 'usdt',
    key: randomUUID(),
  });
  let moved = false;
  for (let i = 0; i < 80 && !moved; i++) {
    const { list } = await t.person().get('tables');
    for (const x of list) {
      assert.deepEqual(Object.keys(x).sort(), ['id', 'left', 'no', 'past', 'phase', 'watching']);
      if (x.phase === 'bet')
        assert(
          x.past.every(r => r.no < x.no),
          'an open round’s result is already showing',
        );
    }
    moved = list.every(x => x.past.length > 1);
    await wait(60);
  }
  assert(moved, 'the rounds stopped turning');
  await t.end();
});

test('the page asks for every start-up file at once, and shared links use this copy’s address', async () => {
  const { listed, modules } = await import('./modules.mjs');
  assert.deepEqual(listed().sort(), modules().sort(), 'run node tests/modules.mjs --write');
  const demo = 'js/backend/local.js';
  for (const f of listed().filter(f => f !== demo))
    assert.equal((await s.raw('/' + f, { method: 'HEAD' })).status, 200, f);
  // the demo can never run by accident here: the page is told where its server is, and the demo's code isn't handed out
  assert.equal((await s.raw('/' + demo)).status, 404);
  const names = text => [...text.matchAll(/export const (\w+) = '(.*)'/g)].map(m => [m[1], m[2]]);
  assert.deepEqual(names(await (await s.raw('/js/config.js')).text()), [
    ['API', '/api/'],
    ['HOME', ''],
  ]);
  assert.deepEqual(
    names(readFileSync('js/config.js', 'utf8')).map(n => n[0]),
    ['API', 'HOME'],
  );
  assert(!(await (await s.raw('/')).text()).includes('js/backend/local.js'));
  const t = await boot({ SITE_URL: 'https://play.example.com/' });
  const page = await (await t.raw('/')).text();
  assert(page.includes('content="https://play.example.com/img/share.jpg"') && !page.includes('github.io'));
  await t.end();
});

test('a visitor can’t make up an address to dodge the limits', async () => {
  const tries = async (env, headers) => {
    const t = await boot({ TRUST_PROXY: '1', RATE_LIMITS: '1', ...env });
    const codes = [];
    for (let i = 0; i < 25; i++)
      codes.push(
        (
          await t
            .person()
            .post('login', { name: 'Nobody' + i, pass: 'x' }, { 'x-forwarded-proto': 'http', ...headers(i) })
        ).status,
      );
    await t.end();
    return codes.filter(c => c === 429).length;
  };
  // the host's proxy adds the real address last, after whatever the visitor sent
  assert.equal(await tries({}, i => ({ 'x-forwarded-for': `9.9.9.${i}, 5.5.5.5` })), 5);
  assert.equal(await tries({}, i => ({ 'x-forwarded-for': '5.5.5.5', 'x-real-ip': `9.9.9.${i}` })), 5);
  assert.equal(
    await tries({ CLIENT_IP_HEADER: 'x-real-ip' }, i => ({ 'x-forwarded-for': `9.9.9.${i}`, 'x-real-ip': '5.5.5.5' })),
    5,
  );
  assert.equal(await tries({}, i => ({ 'x-forwarded-for': `5.5.5.${i}` })), 0, 'different people aren’t held back');
});

test('a stranger’s wrong guesses don’t lock the owner of a name out', async () => {
  const t = await boot({ TRUST_PROXY: '1', RATE_LIMITS: '1' });
  const from = ip => ({ 'x-forwarded-for': ip, 'x-forwarded-proto': 'http' });
  await t.person().post('signup', { name: 'Victim', pass: PASS, adult: true }, from('1.1.1.1'));
  let last;
  for (let i = 0; i < 14; i++)
    last = await t.person().post('login', { name: 'Victim', pass: 'wrong' + i }, from('6.6.6.6'));
  assert.equal(last.status, 429);
  assert.equal((await t.person().post('login', { name: 'Victim', pass: PASS }, from('1.1.1.1'))).status, 200);
  await t.end();
});

test('a forgotten password: a one-time code gets the owner back in, and nobody else', async () => {
  const t = await boot();
  const [boss, lee, mod] = [t.person(), t.person(), t.person()];
  await boss.join('Boss', { invite: 'OWNERCODE' });
  await lee.join('Lee');
  await mod.join('Mody');
  await lee.fund(20000);
  const id = (await boss.get('admin/people')).list.find(p => p.name === 'Lee').id;
  assert.equal((await mod.post('admin/reset', { id })).status, 403);
  const first = await boss.post('admin/reset', { id });
  const { code } = await boss.post('admin/reset', { id });
  const lost = t.person();
  const use = (name, reset, next = 'a brand new one 9') => lost.post('reset', { name, reset, next });
  assert.equal((await use('Lee', first.code)).status, 403, 'a newer code replaces the old one');
  assert.equal((await use('Mody', code)).status, 403, 'a code only fits its own account');
  assert.equal((await use('Lee', code, 'short')).status, 400);
  const both = await Promise.all([use('Lee', code), use('Lee', code)]);
  assert.deepEqual(both.map(r => r.status).sort(), [200, 403], 'it works once');
  assert.equal((await lee.get('bets')).status, 401, 'every other device is signed out');
  assert.equal((await t.person().post('login', { name: 'Lee', pass: PASS })).status, 401);
  const back = t.person();
  assert.equal((await back.post('login', { name: 'Lee', pass: 'a brand new one 9' })).status, 200);
  assert(!JSON.stringify(await boss.get('admin/log')).includes(code), 'the code is never written down');
  const w = await back.post('withdraw', {
    coin: 'usdt',
    amount: 1000,
    address: 'SANDBOX-LEE1',
    key: randomUUID(),
    pass: 'a brand new one 9',
  });
  assert.deepEqual([w.payment.state, w.payment.reason], ['review', 'Password reset in the last day']);
  assert((await back.get('notices')).list.some(n => n.kind === 'reset'));
  assert.equal(
    (await boss.post('admin/reset', { id: (await boss.get('admin/people')).list.find(p => p.name === 'Boss').id }))
      .status,
    403,
  );
  await t.end();
});

test('payments: lost messages are chased up, more coins to a used address still count, and a repeat never asks twice', async () => {
  const t = await boot({ SANDBOX_DELAY: '50' });
  const p = t.person();
  await p.join('Penny');
  const a = (await p.post('deposit', { coin: 'usdt', net: 'solana', key: randomUUID() })).payment;
  await p.post('sandbox/pay', { code: a.code, amount: 5000 });
  const until = async f => {
    for (let i = 0; i < 300; i++) {
      if (await f()) return true;
      await wait(20);
    }
  };
  assert(await until(async () => (await p.balance()) === 5000));
  await until(async () => (await p.get('notices')).list.length > 0);
  await t.stop();
  // the provider has finished a payment, and the message about it never arrived
  const db = new DatabaseSync(join(t.dir, 'vanta.db'));
  const row = db.prepare('SELECT * FROM payments WHERE code=?').get(a.code);
  db.prepare(
    "INSERT INTO sandbox(ref,way,asset,amount,address,state,paid,need) VALUES('dep_lost','in','USDT',1000,'SANDBOX-LOST','done',7000,1)",
  ).run();
  db.prepare(
    "INSERT INTO payments(code,key,user,way,book,asset,amount,provider,provider_ref,address,state,made,updated,need,anyway) VALUES('LOSTLOSTLOST','lost-lost',?,'in','test','USDT',1000,'sandbox','dep_lost','SANDBOX-LOST','confirming',1,1,1,1)",
  ).run(row.user);
  db.close();
  const out = spawnSync(
    process.execPath,
    [
      '--no-warnings',
      '--input-type=module',
      '-e',
      `const pay = await import(${JSON.stringify(ROOT + 'server/payments.mjs')});
       await pay.chase(0); await pay.chase(0);
       const { sandbox } = await import(${JSON.stringify(ROOT + 'server/sandbox.mjs')});
       const raw = (id, tx) => JSON.stringify({ id, type: 'deposit.confirmed', ref: ${JSON.stringify(row.provider_ref)}, amount: 300, asset: 'USDT', tx });
       const { hmacHex } = await import(${JSON.stringify(ROOT + 'server/util.mjs')});
       const { config } = await import(${JSON.stringify(ROOT + 'server/config.mjs')});
       const send = (id, tx) => { const t = Date.now(), r = raw(id, tx); pay.webhook('sandbox', { 'vanta-signature': 't=' + t + ',v1=' + hmacHex(hmacHex(config.key, 'sandbox webhook'), t + '.' + r) }, r); };
       send('m1', 'tx-a'); send('m1', 'tx-a'); send('m2', 'tx-a'); send('m3', 'tx-b'); send('m4', ${JSON.stringify(row.tx)}); send('m5');
       const { reconcile } = await import(${JSON.stringify(ROOT + 'server/ledger.mjs')});
       console.log(JSON.stringify(reconcile().faults)); process.exit(0);`,
    ],
    { env: { ...process.env, DATA_DIR: t.dir }, encoding: 'utf8' },
  );
  assert.equal(out.stdout.trim(), '[]', out.stderr);
  const back = await boot({ SANDBOX_DELAY: '50' }, t.dir);
  const q2 = back.person();
  q2.cookie = p.cookie;
  assert.equal(await q2.balance(), 5000 + 7000 + 600);
  const key = randomUUID();
  const ask = pass => q2.post('withdraw', { coin: 'usdt', amount: 2000, address: 'SANDBOX-PEN1', key, pass });
  const one = await ask(PASS);
  assert.equal(one.status, 200, one.error);
  assert.equal((await ask('')).payment.code, one.payment.code, 'the same request again gets the same answer');
  assert.equal(await q2.balance(), 10600);
  assert.equal(back.errors, '');
  await back.end();
});

test('notifications and what’s popular come from real play', async () => {
  const t = await boot();
  const [a, b] = [t.person(), t.person()];
  await a.join('Abe');
  await b.join('Bea');
  await a.fund(3000000);
  await b.fund(1000);
  assert.deepEqual((await a.get('popular')).list, []);
  await a.play('dice', GOOD.dice, 2500000);
  const kinds = (await a.get('notices')).list.map(n => n.kind);
  assert(kinds.includes('payment') && kinds.includes('rank'), kinds.join());
  assert(
    (await b.get('notices')).list.every(n => n.kind !== 'rank'),
    'nobody sees someone else’s',
  );
  await a.post('notices/seen');
  assert((await a.get('notices')).list.every(n => n.seen));
  assert.equal((await t.person().get('notices')).status, 401);
  await t.end();
});

test('off-site backups: signed properly, unreadable without the key, and restorable on an empty disk', async () => {
  const { createServer } = await import('node:http');
  const store = new Map();
  const seen = [];
  const s3 = createServer(async (req, res) => {
    const parts = [];
    for await (const d of req) parts.push(d);
    const url = new URL(req.url, 'http://x');
    const name = decodeURIComponent(url.pathname).split('/').slice(2).join('/');
    seen.push(req.headers.authorization);
    if (
      !/^AWS4-HMAC-SHA256 Credential=ID\/\d{8}\/auto\/s3\/aws4_request, SignedHeaders=host;x-amz-content-sha256;x-amz-date, Signature=[0-9a-f]{64}$/.test(
        req.headers.authorization,
      )
    )
      return res.writeHead(403).end('no');
    if (req.method === 'PUT') store.set(name, Buffer.concat(parts));
    if (req.method === 'GET' && !name) return res.end([...store.keys()].map(k => `<Key>${k}</Key>`).join(''));
    if (req.method === 'GET' && !store.has(name)) return res.writeHead(404).end('gone');
    res.end(req.method === 'GET' ? store.get(name) : '');
  });
  await new Promise(f => s3.listen(0, f));
  const env = {
    VANTA_KEY: 'ab'.repeat(32),
    BACKUP_S3_ENDPOINT: `http://127.0.0.1:${s3.address().port}`,
    BACKUP_S3_BUCKET: 'box',
    BACKUP_S3_KEY: 'ID',
    BACKUP_S3_SECRET: 'SECRET',
  };
  const t = await boot(env);
  const boss = t.person();
  await boss.join('Boss', { invite: 'OWNERCODE' });
  await boss.fund(4200);
  const made = await boss.post('admin/backup');
  assert.equal(made.offsite, true);
  assert.equal((await boss.get('admin/overview')).offsite.on, true);
  const [box] = store.values();
  assert(!box.includes('Boss') && !box.includes('SQLite format'), 'nothing readable leaves the server');
  await t.end();
  const empty = mkdtempSync(join(tmpdir(), 'vanta-'));
  const restore = more =>
    new Promise(f => {
      const c = spawn(process.execPath, ['--no-warnings', ROOT + 'server/restore.mjs', 'offsite'], {
        env: { ...process.env, ...env, DATA_DIR: empty, PORT: '1', ...more },
      });
      let text = '';
      c.stdout.on('data', d => (text += d));
      c.stderr.on('data', d => (text += d));
      c.on('exit', code => f({ code, text }));
    });
  assert.notEqual((await restore({ VANTA_KEY: 'cd'.repeat(32) })).code, 0, 'the wrong key opens nothing');
  const r = await restore();
  assert.equal(r.code, 0, r.text);
  const again = await boot(env, empty);
  const back = again.person();
  assert.equal((await back.post('login', { name: 'Boss', pass: PASS })).status, 200);
  assert.equal(await back.balance(), 4200);
  await again.end();
  s3.close();
});

test('the signature matches Amazon’s published example', async () => {
  const { sign } = await import('../server/offsite.mjs');
  const empty = createHash('sha256').update('').digest('hex');
  const h = sign({
    method: 'GET',
    url: new URL('https://examplebucket.s3.amazonaws.com/test.txt'),
    headers: { range: 'bytes=0-9', 'x-amz-content-sha256': empty },
    payload: empty,
    region: 'us-east-1',
    key: 'AKIAIOSFODNN7EXAMPLE',
    secret: 'wJalrXUtnFEMI/K7MDENG/bPxRfiCYEXAMPLEKEY',
    now: new Date('2013-05-24T00:00:00Z'),
  });
  assert.match(h.authorization, /Signature=f0e8bdb87c964420e857bd35b5d6ed310bd44f0170aba48dd91039c6036bdb41$/);
});

test('a production server won’t start where it would lose people’s accounts', () => {
  const run = env =>
    spawnSync(process.execPath, ['--no-warnings', ROOT + 'server/index.mjs'], {
      env: {
        PATH: process.env.PATH,
        NODE_ENV: 'production',
        DATA_DIR: mkdtempSync(join(tmpdir(), 'vanta-')),
        PORT: '1',
        ...env,
      },
      encoding: 'utf8',
      timeout: 5000,
    });
  const key = 'ab'.repeat(32);
  assert.match(run({}).stderr, /Set VANTA_KEY/);
  assert.match(run({ VANTA_KEY: key, RAILWAY_ENVIRONMENT_ID: 'x' }).stderr, /Add a volume/);
  assert.match(
    run({ VANTA_KEY: key, RAILWAY_ENVIRONMENT_ID: 'x', RAILWAY_VOLUME_MOUNT_PATH: '/elsewhere' }).stderr,
    /on the volume/,
  );
});

test('films are served, whole or in the parts Safari asks for', async () => {
  const get = range => s.raw('/vid/elena/idle.mp4', { headers: range ? { range } : {} });
  const all = Buffer.from(await (await get()).arrayBuffer());
  const part = await get('bytes=10-99');
  assert.deepEqual(
    [part.status, part.headers.get('content-range'), part.headers.get('content-type')],
    [206, `bytes 10-99/${all.length}`, 'video/mp4'],
  );
  assert.deepEqual(Buffer.from(await part.arrayBuffer()), all.subarray(10, 100));
  assert.deepEqual(Buffer.from(await (await get('bytes=-50')).arrayBuffer()), all.subarray(-50));
  assert.equal((await get(`bytes=${all.length}-`)).status, 416);
  const { DEALERS } = await import('./lines.mjs');
  for (const [id, lines] of Object.entries(DEALERS))
    for (const l of [...lines, 'idle', 'card'])
      assert.equal((await s.raw(`/vid/${id}/${l}.mp4`, { method: 'HEAD' })).status, 200, `${id} has no film of ${l}`);
});

test('roles: players can’t reach the operator’s tools', async () => {
  for (const x of ['admin/overview', 'admin/people', 'admin/log']) assert.equal((await ann.get(x)).status, 403);
  for (const x of [
    'admin/invite',
    'admin/person',
    'admin/review',
    'admin/backup',
    'admin/gate',
    'admin/check',
    'moderate',
  ])
    assert.equal((await ann.post(x)).status, 403, x);
  assert.equal((await s.person().get('admin/overview')).status, 401);
});

test('a new wallet is empty, and an empty wallet can’t bet', async () => {
  assert.equal(await ann.balance(), 0);
  const r = await ann.play('dice', GOOD.dice, 100);
  assert.deepEqual([r.status, r.funds], [400, true]);
});

test('deposits: only a signed message from the provider credits money, once, for what arrived', async () => {
  const d = await ann.post('deposit', { coin: 'usdt', amount: 100000, key: 'same-key-1' });
  assert.match(d.payment.address, /^SANDBOX-/);
  assert.equal(
    (await ann.post('deposit', { coin: 'usdt', amount: 100000, key: 'same-key-1' })).payment.code,
    d.payment.code,
    'sent twice, made once',
  );
  const db = new DatabaseSync(join(s.dir, 'vanta.db'), { readOnly: true });
  const { provider_ref: ref } = db.prepare('SELECT provider_ref FROM payments WHERE code=?').get(d.payment.code);
  const event = JSON.stringify({ id: ref + ':fake', type: 'deposit.confirmed', ref, amount: 100000, asset: 'USDT' });
  const hook = (raw, sig) =>
    s.raw('/api/webhooks/sandbox', { method: 'POST', headers: sig ? { 'vanta-signature': sig } : {}, body: raw });
  const t = Date.now();
  assert.equal((await hook(event)).status, 401, 'unsigned');
  assert.equal((await hook(event, `t=${t},v1=${'0'.repeat(64)}`)).status, 401, 'forged');
  const secret = createHmac('sha256', Buffer.from(readFileSync(join(s.dir, 'master.key'), 'utf8'), 'hex'))
    .update('sandbox webhook')
    .digest('hex');
  const sign = (raw, at = Date.now()) =>
    `t=${at},v1=${createHmac('sha256', secret).update(`${at}.${raw}`).digest('hex')}`;
  assert.equal((await hook(event, sign(event, t - 6e5))).status, 401, 'too old');
  assert.equal((await hook(event.replace('100000', '900000'), sign(event))).status, 401, 'changed after signing');
  assert.equal(await ann.balance(), 0);
  assert.equal((await bob.post('sandbox/pay', { code: d.payment.code })).status, 404, 'someone else’s deposit');
  await ann.post('sandbox/pay', { code: d.payment.code, amount: 90000 });
  for (let i = 0; i < 60 && !(await ann.balance()); i++) await wait(100);
  assert.equal(await ann.balance(), 90000, 'credits what arrived, not what was asked');
  const real = JSON.stringify({
    id: ref + ':deposit.confirmed',
    type: 'deposit.confirmed',
    ref,
    amount: 90000,
    asset: 'USDT',
  });
  for (let i = 0; i < 3; i++) assert.equal((await hook(real, sign(real))).status, 200);
  const other = JSON.stringify({ id: 'another-id', type: 'deposit.confirmed', ref, amount: 90000, asset: 'USDT' });
  assert.equal((await hook(other, sign(other))).status, 200);
  assert.equal(await ann.balance(), 90000, 'repeats count once');
  assert.equal((await ann.post('sandbox/pay', { code: d.payment.code })).status, 400);
  for (const amount of [999, -5000, 1.5, '5000', 1e12, null])
    assert.equal((await ann.post('deposit', { coin: 'usdt', amount, key: randomUUID() })).status, 400);
  db.close();
  await books();
});

test('every game: the balance, the result and the payout all agree, and can be worked out again from the seeds', async () => {
  await ann.fund(3000000);
  const played = [];
  for (const game of Object.keys(RULES))
    for (let i = 0; i < 6; i++) {
      const was = await ann.balance();
      const x = await ann.play(game, GOOD[game], 100);
      assert.equal(x.status, 200, `${game}: ${x.error}`);
      const r = await finish(ann, x.round);
      assert.equal(await ann.balance(), was - r.staked + r.pay, game);
      played.push(r);
    }
  const { hash } = (await ann.get('start')).me.fair;
  const { old, next } = await ann.post('rotate', { client: 'my own seed' });
  assert.equal(old[0].hash, hash);
  assert.equal(
    createHash('sha256').update(old[0].server).digest('hex'),
    hash,
    'the revealed seed matches the hash shown first',
  );
  assert.notEqual(next, hash);
  const list = [];
  for (let before = 0; ;) {
    const h = await ann.get('bets?before=' + before);
    list.push(...h.list);
    if (!(before = h.more)) break;
  }
  assert.equal(list.length, played.length);
  for (const b of list) {
    const again = replay({
      game: b.g,
      params: b.params,
      stake: b.first,
      server: old[0].server,
      client: b.c,
      nonce: b.n,
      moves: b.moves,
    });
    assert.deepEqual([again.over, again.pay, again.staked, again.note], [true, b.p, b.b, b.note], b.g);
  }
  await books();
});

test('blackjack side bets: settled on the first cards, paid with the round, and never on their own', async () => {
  for (let i = 0; i < 25; i++) {
    const was = await ann.balance();
    const x = await ann.play('blackjack', { pairs: 100, poker3: 50 }, 1150, { table: 'noir' });
    assert.equal(x.status, 200, x.error);
    const first = structuredClone(x.round.view);
    assert.equal(first.unit, 1000, 'the main bet is what is left');
    const r = await finish(ann, x.round);
    assert.deepEqual(r.view.sides, first.sides, 'later cards don’t change them');
    const [a, b] = first.hands[0].cards;
    const pair = first.sides.find(q => q.k === 'pairs');
    assert.equal(!!pair.hit, a.r === b.r);
    assert.equal(
      pair.back,
      a.r !== b.r ? 0 : a.s === b.s ? 2600 : [1, 2].includes(a.s) === [1, 2].includes(b.s) ? 1400 : 700,
    );
    const main = r.view.hands.reduce(
      (t, q) => t + ({ win: 2, push: 1, blackjack: 2.5 }[q.res] || 0) * (q.doubled ? 2 : 1),
      0,
    );
    assert.equal(r.pay, main * 1000 + (r.view.insuranceBack || 0) + first.sides.reduce((t, q) => t + q.back, 0));
    assert.equal(await ann.balance(), was - r.staked + r.pay);
  }
  await books();
});

test('the page is never told more than the player may know', async () => {
  const see = async (game, bad) => {
    const { round } = await ann.play(game, GOOD[game], 100);
    if (!round.over)
      for (const word of bad) assert(!JSON.stringify(round).includes(`"${word}"`), `${game} leaks ${word}`);
    assert(!JSON.stringify(round).match(/secret|"server"/));
    await finish(ann, round);
  };
  await see('mines', ['bombs', 'hit']);
  await see('tower', ['plan', 'hit']);
  await see('heist', ['safe']);
  await see('poker', ['hand2', 'deck']);
  await see('three', ['dealer', 'dealerName', 'deck']);
  await see('holdem', ['dealer', 'dealerName', 'deck']);
  const h = (await ann.play('holdem', {}, 100)).round;
  assert.equal(h.view.board.length, 3, 'the last two cards stay hidden');
  await finish(ann, h);
  await see('balloon', ['safe']);
  for (let i = 0; i < 12; i++) {
    const { round } = await ann.play('blackjack', {}, 100);
    if (!round.over) assert.equal(round.view.dealer.length, 1, 'the face-down card stays hidden');
    await finish(ann, round);
  }
  const { round } = await ann.play('crash', { auto: null, pace: 1 }, 100);
  if (!round.over) assert(!JSON.stringify(round).match(/point|ends/));
  await finish(ann, round);
});

test('bad bets and moves are refused and cost nothing', async () => {
  const was = await ann.balance();
  const bad = [
    ['dice', GOOD.dice, -5],
    ['dice', GOOD.dice, 0],
    ['dice', GOOD.dice, 0.5],
    ['dice', GOOD.dice, '100'],
    ['dice', GOOD.dice, 1e9],
    ['dice', GOOD.dice, null],
    ['dice', { t: 1, over: true }, 100],
    ['dice', { t: 50 }, 100],
    ['dice', null, 100],
    ['limbo', { t: 1 }, 100],
    ['limbo', { t: 1e9 }, 100],
    ['limbo', { t: 2.001 }, 100],
    ['keno', { mode: 'bold', picks: [1, 1] }, 100],
    ['keno', { mode: 'bold', picks: [40] }, 100],
    ['plinko', { risk: 'high', rows: 99 }, 100],
    ['wheel', { risk: 'x', n: 10 }, 100],
    ['roulette', { bets: { red: -5, black: 20 } }],
    ['roulette', { bets: { 99: 20 } }],
    ['roulette', { bets: { red: 0.5 } }],
    ['baccarat', { bets: {} }],
    ['mines', { mines: 25 }, 100],
    ['cases', { risk: 'free' }, 100],
    ['balloon', { d: 'constructor' }, 100],
    ['sicbo', { bets: { t3: 100 } }],
    ['sicbo', { bets: { s7: 100 } }],
    ['sicbo', { bets: { big: 1, __proto__x: 5 } }],
    ['dragontiger', { bets: { dragon: -100, tiger: 200 } }],
    ['three', { plus: -5 }, 100],
    ['three', { plus: 0.5 }, 100],
    ['three', { plus: 100 }, 100],
    ['blackjack', { pairs: -5 }, 100],
    ['blackjack', { pairs: 0.5 }, 100],
    ['blackjack', { pairs: 100 }, 100],
    ['blackjack', { pairs: 60, poker3: 60 }, 100],
    ['crash', { auto: 1 }, 100],
    ['crash', { auto: 2, pace: 9 }, 100],
    ['__proto__', {}, 100],
    ['constructor', {}, 100],
  ];
  for (const [g, p, bet] of bad)
    assert.equal((await ann.play(g, p, bet)).status, 400, `${g} ${JSON.stringify(p)} ${bet}`);
  assert.equal((await ann.play('blackjack', {}, 100, { table: 'noir' })).status, 400, 'under the table minimum');
  assert.equal(
    (await ann.play('blackjack', { pairs: 600 }, 1500, { table: 'noir' })).status,
    400,
    'a side bet can’t make up the table minimum',
  );
  assert.equal((await ann.play('dice', GOOD.dice, 1000, { table: 'noir' })).status, 400, 'wrong table');
  assert.equal(await ann.balance(), was);
  const { round } = await ann.play('mines', GOOD.mines, 100);
  for (const m of [{ a: 'cash' }, { a: 'pick', i: 25 }, { a: 'pick' }, { a: 'win' }, null, { a: 'pick', i: '1' }])
    assert.equal((await ann.move(round, m)).status, 400, JSON.stringify(m));
  assert.equal((await bob.move(round, { a: 'pick', i: 1 })).status, 404, 'someone else’s round');
  assert.equal((await ann.play('mines', GOOD.mines, 100)).status, 409, 'one round at a time');
  assert.equal((await ann.post('rotate')).status, 400, 'seeds can’t be revealed mid-round');
  const late = await ann.post('move', { code: round.code, step: 5, move: { a: 'pick', i: 3 } });
  assert.equal(late.round.step, 0, 'a move out of turn changes nothing');
  await finish(ann, round);
});

test('money: tiny bets can’t round into a profit', async () => {
  for (let i = 0; i < 40; i++) {
    const { round } = await ann.play('dice', { t: 35, over: true }, 1); // pays 1.52x
    assert(round.pay <= 1);
  }
});

test('at the same moment: bets can’t overspend, and one request sent many times is one bet', async () => {
  await bob.fund(10000);
  const many = await Promise.all(Array.from({ length: 40 }, () => bob.play('limbo', { t: 1e6 }, 3000)));
  const won = many.filter(r => r.status === 200);
  const back = won.reduce((a, r) => a + r.round.pay, 0);
  assert(won.length >= 3 && many.filter(r => r.status === 400).length > 30);
  assert.equal(await bob.balance(), 10000 - 3000 * won.length + back);
  const was = await ann.balance();
  const key = randomUUID();
  const same = await Promise.all(Array.from({ length: 20 }, () => ann.play('dice', GOOD.dice, 5000, { key })));
  assert.equal(new Set(same.map(r => r.round.code)).size, 1);
  assert.equal(await ann.balance(), was - 5000 + same[0].round.pay);
  const { round } = await ann.play('mines', { mines: 1 }, 1000);
  const taps = await Promise.all(Array.from({ length: 12 }, () => ann.move(round, { a: 'pick', i: 4 })));
  assert(
    taps.every(t => t.status === 200 && t.round.step === 1),
    'a double tap is one move',
  );
  if (!taps[0].round.over) {
    const before = await ann.balance();
    const cash = await Promise.all(Array.from({ length: 12 }, () => ann.move(taps[0].round, { a: 'cash' })));
    assert.equal(await ann.balance(), before + cash[0].round.pay, 'cashing out twelve times pays once');
  }
  await books();
});

test('two servers on one database still can’t overspend', async () => {
  const two = await boot({}, s.dir);
  const carl = s.person();
  await carl.join('Carl');
  await carl.fund(10000);
  const twin = two.person();
  twin.cookie = carl.cookie;
  const all = await Promise.all(
    Array.from({ length: 60 }, (_, i) => (i % 2 ? carl : twin).play('limbo', { t: 1e6 }, 1000)),
  );
  const won = all.filter(r => r.status === 200);
  assert.equal(await carl.balance(), 10000 - 1000 * won.length + won.reduce((a, r) => a + r.round.pay, 0));
  assert(won.length >= 10);
  await two.stop();
  await books();
});

test('crash: the server’s clock decides, and an abandoned rocket settles itself', async () => {
  let early = 0;
  for (let i = 0; i < 12; i++) {
    const { round } = await ann.play('crash', { auto: null, pace: 2.5 }, 100);
    if (round.over) continue;
    await wait(120);
    const x = await ann.post('move', { code: round.code, step: 0, move: { a: 'cash', at: 9e6 } });
    if (x.round.pay) {
      early++;
      assert(
        x.round.view.got < 1.3 && x.round.pay === Math.floor(x.round.view.got * 100 + 1e-6),
        'the time the page claims is ignored',
      );
    }
  }
  assert(early > 3);
  for (let i = 0; i < 6; i++) {
    const { round } = await ann.play('crash', { auto: 1.2, pace: 2.5 }, 100);
    if (round.over) continue;
    await wait(2200);
    assert.deepEqual((await ann.get('start')).me.open, []);
    return;
  }
});

test('blackjack: doubling and splitting take real stakes, and are refused without the money', async () => {
  const dee = s.person();
  await dee.join('Dee');
  await dee.fund(100000);
  let refused = 0;
  for (let i = 0; i < 40 && !refused; i++) {
    const bal = await dee.balance();
    if (bal < 200) break;
    const { round } = await dee.play('blackjack', {}, Math.ceil(bal * 0.6)); // too little left to match it
    if (round.can.includes('double')) {
      const r = await dee.move(round, { a: 'double' });
      assert.deepEqual([r.status, r.funds], [400, true]);
      refused++;
    }
    // she can't afford to double, so she declines insurance and stands
    for (let r = round; !r.over;) {
      const x = await dee.move(r, { a: r.can.includes('stand') ? 'stand' : r.can.at(-1) });
      assert.equal(x.status, 200, x.error);
      r = x.round;
    }
  }
  assert(refused);
  for (let i = 0; i < 60; i++) {
    const { round } = await ann.play('blackjack', {}, 1000);
    if (round.can.includes('double')) {
      const was = await ann.balance();
      const r = await ann.move(round, { a: 'double' });
      assert.equal(r.round.staked, 2000);
      assert.equal(await ann.balance(), was - 1000 + (r.round.pay || 0));
      break;
    }
    await finish(ann, round);
  }
  await books();
});

test('live tables: one result for everyone, sealed before the betting, and hidden until it closes', async () => {
  const live = await boot({ LIVE_PACE: '0.08' });
  const [gus, ivy, boss] = [live.person(), live.person(), live.person()];
  await boss.join('Boss', { invite: 'OWNERCODE' });
  await gus.join('Gus');
  await ivy.join('Ivy');
  await gus.fund(100000);
  await ivy.fund(100000);
  const next = async (p, id) => {
    for (;;) {
      const t = await p.get('table?id=' + id);
      if (t.phase === 'bet' && t.left > LIVE.find(l => l.id === id).bet * 0.08 * 0.75) return t;
      await wait(60);
    }
  };
  const closed = async (p, id, no) => {
    for (;;) {
      const t = await p.get('table?id=' + id);
      if (t.no === no && t.phase === 'play') return t;
      assert(t.no <= no, 'missed the round');
      await wait(40);
    }
  };
  const bet = (p, t, bets, more) =>
    p.post('table/bet', { id: t.id, no: t.no, params: { bets }, coin: 'usdt', key: randomUUID(), ...more });
  for (const [id, a, b] of [
    ['live-roulette', { red: 500, 17: 100 }, { black: 500, 0: 100 }],
    ['live-baccarat', { player: 500, tie: 100 }, { banker: 600 }],
    ['live-speed-roulette', { red: 500, 17: 100 }, { black: 500, 0: 100 }],
    ['live-speed-baccarat', { player: 500, tie: 100 }, { banker: 600 }],
  ]) {
    const t = await next(gus, id);
    const cash = (await gus.balance()) + 0;
    assert.equal(t.secret, undefined);
    assert.equal(t.out, undefined);
    const key = randomUUID();
    const one = await bet(gus, t, a, { key });
    assert.equal(one.status, 200, one.error);
    assert.deepEqual(
      [one.round.over, one.round.view, one.round.pay, one.round.note],
      [false, {}, undefined, undefined],
    );
    assert.equal((await bet(gus, t, a, { key })).round.code, one.round.code, 'the same request twice is one bet');
    assert.equal((await bet(ivy, t, b)).status, 200);
    // nothing about the result can be coaxed out early
    assert.equal((await gus.post('move', { code: one.round.code, step: 0, move: { a: 'cash' } })).status, 404);
    assert.equal((await gus.post('wait', { code: one.round.code })).status, 404);
    assert.deepEqual((await gus.get('start')).me.open, []);
    assert.deepEqual(
      (await gus.get('bets')).list.filter(x => x.n === t.no && x.table === id),
      [],
    );
    const early = await ivy.get('table?id=' + id);
    assert(!early.out && !early.secret && early.mine.every(m => !m.over));
    // wrong round, wrong table, too big, and someone signed out
    assert.equal((await bet(gus, { ...t, no: t.no + 1 }, a)).late, true);
    assert.equal((await bet(gus, { ...t, id: 'live-poker' }, a)).status, 404);
    assert.equal((await bet(gus, t, { [Object.keys(a)[0]]: 1e8 })).status, 400);
    assert.equal((await bet(live.person(), t, a)).status, 401);
    const end = await closed(gus, id, t.no);
    assert.equal((await bet(gus, t, a)).late, true, 'no bets once it closes');
    const ends = await ivy.get('table?id=' + id);
    assert.deepEqual(end.out, ends.out, 'everyone sees the same result');
    assert.equal(
      createHash('sha256').update(end.secret).digest('hex'),
      t.hash,
      'the seed is the one that was promised',
    );
    for (const m of [...end.mine, ...ends.mine]) {
      const again = replay({
        game: m.game,
        params: m.params,
        stake: m.bet,
        server: end.secret,
        client: id,
        nonce: t.no,
      });
      assert.deepEqual([m.over, m.pay, m.note, m.secret], [true, again.pay, again.note, end.secret]);
      assert.deepEqual(m.view, again.view());
    }
    assert.equal(await gus.balance(), cash - 600 + end.mine[0].pay);
    assert.deepEqual(end.players.map(p => p.name).sort(), ['Gus', 'Ivy']);
    assert.equal((await gus.get('bets')).list[0].seed, end.secret);
    // a player's own seeds are untouched, and can still be rotated
    assert.equal((await gus.post('rotate', {})).status, 200);
  }
  // many bets at once can't overspend, and there's a ceiling on how many
  const t = await next(ivy, 'live-roulette');
  const had = await ivy.balance();
  const all = await Promise.all(Array.from({ length: 20 }, () => bet(ivy, t, { red: 1000 })));
  const ok = all.filter(r => r.status === 200).length;
  assert.equal(ok, 12);
  assert.equal(await ivy.balance(), had - 12000);
  // the server dies mid-round: the promised seed still decides it
  await live.stop('SIGKILL');
  const back = await boot({ LIVE_PACE: '0.08' }, live.dir);
  await wait(1600);
  const ivy2 = back.person();
  ivy2.cookie = ivy.cookie;
  const mine = (await ivy2.get('bets')).list.filter(x => x.table === 'live-roulette' && x.n === t.no);
  assert.equal(mine.length, 12);
  assert(mine.every(m => createHash('sha256').update(m.seed).digest('hex') === t.hash));
  const boss2 = back.person();
  boss2.cookie = boss.cookie;
  assert.deepEqual((await boss2.post('admin/check')).books.faults, []);
  assert.equal(back.errors, '');
  await back.end();
});

test('a database from the first version of Vanta moves up without losing a bet', async () => {
  const old = await boot();
  const jo = old.person();
  await jo.join('Joan');
  await jo.fund(5000);
  await jo.play('dice', GOOD.dice, 100);
  const { round } = await jo.play('mines', GOOD.mines, 100);
  const before = (await jo.get('bets')).list;
  await old.stop();
  // put the tables back as the first version had them
  const db = new DatabaseSync(join(old.dir, 'vanta.db'));
  db.exec(`DROP TRIGGER live_kept; DROP INDEX rounds_live; DROP INDEX rounds_nonce; DROP INDEX rounds_open; ALTER TABLE rounds DROP COLUMN live; DROP TABLE live;
    CREATE UNIQUE INDEX rounds_open ON rounds(user,game,book) WHERE state='open'; PRAGMA user_version=1`);
  db.exec(
    'DROP TABLE slips; DROP TABLE matches; DROP TABLE feeds; DROP TABLE notices; DROP TABLE resets; DROP INDEX payments_open; DROP INDEX payments_tx; ALTER TABLE users DROP COLUMN held_until',
  );
  for (const c of ['net', 'tag', 'conf', 'need', 'anyway', 'chased', 'tx'])
    db.exec(`ALTER TABLE payments DROP COLUMN ${c}`);
  db.exec('ALTER TABLE sandbox DROP COLUMN need');
  db.close();
  const up = await boot({}, old.dir);
  const jo2 = up.person();
  jo2.cookie = jo.cookie;
  assert.deepEqual((await jo2.get('bets')).list, before);
  assert.equal((await jo2.get('start')).me.open[0].code, round.code);
  assert.equal((await jo2.move(round, { a: 'pick', i: 3 })).status, 200);
  assert.equal(up.errors, '');
  await up.end();
});

test('limits: the server stops the bet, stricter is instant and looser waits a day', async () => {
  const eve = s.person();
  await eve.join('Eve');
  await eve.fund(100000);
  const set = (kind, period, amount) => eve.post('safer/limit', { kind, period, amount });
  await set('stake', 'day', 5000);
  assert.equal((await eve.play('dice', GOOD.dice, 5001)).limit, true);
  assert.equal((await eve.play('dice', GOOD.dice, 5000)).status, 200);
  assert.equal((await eve.play('dice', GOOD.dice, 1)).limit, true);
  let c = await set('stake', 'day', 900000);
  assert.deepEqual([c.limits[0].amount, c.limits[0].pending], [5000, 900000]);
  assert(c.limits[0].pendingAt > Date.now() + 86e6);
  c = await set('stake', 'day', null);
  assert.deepEqual([c.limits[0].amount, c.limits[0].pending], [5000, null]);
  assert.equal((await eve.play('dice', GOOD.dice, 1)).limit, true, 'still in force');
  await set('deposit', 'week', 110000);
  const d = await eve.post('deposit', { coin: 'btc', amount: 20000, key: randomUUID() });
  assert.deepEqual([d.status, d.limit], [403, true]);
  for (const b of [
    { kind: 'x', period: 'day', amount: 1 },
    { kind: 'loss', period: 'year', amount: 1 },
    { kind: 'loss', period: 'day', amount: -1 },
    { kind: 'loss', period: 'day', amount: 'all' },
  ])
    assert.equal((await eve.post('safer/limit', b)).status, 400);
});

test('breaks and self-exclusion stop play, deposits and rewards, can’t be shortened, and still allow withdrawing', async () => {
  const fay = s.person();
  await fay.join('Fay');
  await fay.fund(5000);
  await fay.play('dice', GOOD.dice, 100);
  const { round } = await fay.play('mines', GOOD.mines, 100);
  assert.equal((await fay.post('safer/break', { ms: 5 })).status, 400);
  await fay.post('safer/break', { ms: 7 * 864e5 });
  await fay.post('safer/break', { ms: 864e5 });
  assert((await fay.get('safer')).breakUntil > Date.now() + 6 * 864e5);
  assert.equal((await fay.play('dice', GOOD.dice, 100)).safer, true);
  await finish(fay, round);
  await fay.post('safer/exclude', { ms: 182 * 864e5 });
  for (const r of [
    await fay.play('dice', GOOD.dice, 100),
    await fay.play('dice', GOOD.dice, 100, { race: true }),
    await fay.post('deposit', { coin: 'usdt', amount: 5000, key: randomUUID() }),
    await fay.post('claim', { what: 'daily', coin: 'usdt' }),
    await fay.post('chat', { text: 'hi' }),
    await fay.post('safer/return'),
    await fay.post('close', { pass: PASS }),
  ])
    assert.equal(r.status, 403);
  const w = await fay.post('withdraw', {
    coin: 'usdt',
    amount: 1000,
    address: 'SANDBOX-mine-1234',
    pass: PASS,
    key: randomUUID(),
  });
  assert.equal(w.status, 200, w.error);
});

test('reminders pause betting until they’re seen', async () => {
  const db = new DatabaseSync(join(s.dir, 'vanta.db'));
  db.exec(
    "UPDATE visits SET reminded=reminded-36e5, started=started-36e5 WHERE id=(SELECT MAX(v.id) FROM visits v JOIN users u ON u.id=v.user WHERE u.name='Ann')".replaceAll(
      '36e5',
      '3600000',
    ),
  );
  db.close();
  const r = await ann.play('dice', GOOD.dice, 100);
  assert.equal(r.status, 409);
  assert(r.remind.minutes >= 60 && r.remind.rounds > 10);
  await ann.post('safer/seen');
  assert.equal((await ann.play('dice', GOOD.dice, 100)).status, 200);
});

test('withdrawals: password needed, money held at once, failures come back, and large ones wait for someone else', async () => {
  const wes = s.person();
  await wes.join('Wes');
  await wes.fund(5000);
  const ask = (p, o) =>
    p.post('withdraw', {
      coin: 'usdt',
      amount: 1000,
      address: 'SANDBOX-mine-1234',
      pass: PASS,
      key: randomUUID(),
      ...o,
    });
  for (const [o, code] of [
    [{ pass: 'wrong' }, 403],
    [{ address: 'bc1qxy2kgdygjrsqtzq2n0yrf2493p83kkfjhx0wlh' }, 400],
    [{ amount: 1e6 }, 400],
    [{ amount: -1000 }, 400],
  ])
    assert.equal((await ask(wes, o)).status, code);
  const quick = await ask(wes);
  assert.equal(quick.payment.state, 'review', 'money in and straight out again gets looked at');
  await owner.post('admin/review', { code: quick.payment.code, ok: false });
  for (let i = 0; i < 30; i++) await wes.play('wheel', { risk: 'low', n: 10 }, 100);
  let was = await wes.balance();
  const both = await Promise.all([1, 2, 3].map(() => ask(wes, { key: 'one-withdrawal' })));
  assert.equal(new Set(both.map(b => b.payment.code)).size, 1);
  assert.equal(await wes.balance(), was - 1000);
  const state = async code => (await wes.get('payments')).list.find(x => x.code === code).state;
  for (let i = 0; i < 60 && (await state(both[0].payment.code)) !== 'done'; i++) await wait(100);
  assert.equal(await state(both[0].payment.code), 'done');
  was = await wes.balance();
  const f = await ask(wes, { address: 'SANDBOX-this-will-FAIL' });
  for (let i = 0; i < 60 && (await state(f.payment.code)) !== 'failed'; i++) await wait(100);
  assert.equal(await wes.balance(), was, 'a failed withdrawal comes back');
  await wes.fund(700000);
  was = await wes.balance();
  const big = await ask(wes, { amount: 600000 });
  assert.equal(big.payment.state, 'review');
  await owner.post('admin/review', { code: big.payment.code, ok: false, reason: 'Testing' });
  assert.equal(await wes.balance(), was);
  assert.equal((await owner.post('admin/review', { code: big.payment.code, ok: true })).status, 404, 'decided once');
  await owner.fund(700000);
  const own = await ask(owner, { amount: 650000 });
  assert.equal((await owner.post('admin/review', { code: own.payment.code, ok: true })).status, 403, 'not your own');
  await books();
});

test('deposit addresses: one for each coin and network, any amount over the minimum, counted block by block', async () => {
  const p = s.person();
  await p.join('Nettie');
  const ask = (coin, net) => p.post('deposit', { coin, net, key: randomUUID() });
  const a = (await ask('usdt', 'ethereum')).payment;
  assert.deepEqual([a.net, a.need, a.any, a.state], ['ethereum', 3, true, 'waiting']);
  assert.equal((await ask('usdt', 'ethereum')).payment.code, a.code, 'asking again shows the same address');
  assert.notEqual((await ask('usdt', 'tron')).payment.address, a.address);
  assert.equal((await ask('usdt', 'made-up')).payment.net, 'tron', 'an unknown network falls back to the usual one');
  assert.match((await ask('xrp')).payment.tag, /^\d{9}$/);
  assert.equal((await p.post('sandbox/pay', { code: a.code, amount: 999 })).status, 400, 'under the minimum');
  await p.post('sandbox/pay', { code: a.code, amount: 12345 });
  const seen = new Set();
  let now;
  for (let i = 0; i < 800 && now?.state !== 'done'; i++) {
    now = (await p.get('payments')).list.find(x => x.code === a.code);
    seen.add(`${now.state} ${now.conf}`);
    if (now.state !== 'done') assert.equal(await p.balance(), 0, 'nothing is credited early');
    await wait(15);
  }
  assert.equal(await p.balance(), 12345);
  assert(seen.has('confirming 1') || seen.has('confirming 2'), [...seen].join());
  assert.notEqual((await ask('usdt', 'ethereum')).payment.code, a.code, 'a used address isn’t given out again');
  await p.post('safer/limit', { kind: 'deposit', period: 'day', amount: 14000 });
  const b = (await ask('usdt', 'ethereum')).payment;
  assert.equal(
    (await p.post('sandbox/pay', { code: b.code, amount: 5000 })).limit,
    true,
    'limits count on any address',
  );
  await books();
});

test('the vault: money in it can’t be bet, and taking it out needs the password', async () => {
  const p = s.person();
  await p.join('Vera');
  await p.fund(50000);
  const move = (way, amount, more) => p.post('vault', { coin: 'usdt', way, amount, key: randomUUID(), ...more });
  const key = randomUUID();
  for (let i = 0; i < 3; i++) await p.post('vault', { coin: 'usdt', way: 'in', amount: 30000, key });
  assert.equal(await p.balance(), 20000, 'the same request counts once');
  assert.equal((await p.get('start')).me.wallet.vault.USDT, 30000);
  assert.equal((await p.play('dice', GOOD.dice, 20001)).funds, true);
  assert.equal((await move('in', 20001)).status, 400);
  assert.equal((await move('out', 100)).status, 403, 'no password');
  assert.equal((await move('out', 30001, { pass: PASS })).status, 400);
  assert.equal((await move('out', 30000, { pass: PASS })).status, 200);
  assert.equal(await p.balance(), 50000);
  for (const amount of [0, -5, 1.5, '10']) assert.equal((await move('in', amount)).status, 400);
  const all = await Promise.all(Array.from({ length: 8 }, () => move('in', 10000)));
  assert.equal(all.filter(x => x.status === 200).length, 5, 'eight at once can’t overdraw');
  await books();
});

test('buying a feature: the exact price, a round that can be checked, and only on slots that sell one', async () => {
  const p = s.person();
  await p.join('Fenella');
  await p.fund(3000000);
  const made = [];
  for (const [id, S] of Object.entries(SLOTS)) {
    const was = await p.balance();
    const x = await p.play(id, { buy: true }, 100 * (S.buy || 1));
    if (!S.buy) {
      assert.equal(x.status, 400, id);
      continue;
    }
    assert.equal(x.status, 200, `${id}: ${x.error}`);
    assert.equal(await p.balance(), was - 100 * S.buy + x.round.pay, id);
    made.push(x.round);
    assert.equal((await p.play(id, { buy: true }, 100 * S.buy + 1)).status, 400, 'not a whole number of bets');
  }
  assert.equal(made.length, 7);
  const { old } = await p.post('rotate', { client: 'again' });
  for (const b of (await p.get('bets')).list) {
    const again = replay({
      game: b.g,
      params: b.params,
      stake: b.first,
      server: old[0].server,
      client: b.c,
      nonce: b.n,
      moves: [],
    });
    assert.deepEqual([b.params, again.pay], [{ buy: true }, b.p], b.g);
  }
  await books();
});

test('rewards and swaps come out of the books, once each', async () => {
  const was = await ann.balance('BTC');
  const all = await Promise.all(Array.from({ length: 8 }, () => ann.post('claim', { what: 'daily', coin: 'btc' })));
  assert.equal(all.filter(r => r.status === 200).length, 1);
  assert.equal(await ann.balance('BTC'), was + 100000);
  assert.equal((await ann.post('claim', { what: 'task', key: 'dice15', coin: 'btc' })).status >= 400, true);
  assert.equal((await ann.post('claim', { what: 'rank', coin: 'btc' })).status, 400);
  const key = randomUUID();
  for (let i = 0; i < 3; i++) await ann.post('swap', { from: 'btc', to: 'eth', amount: 40000, key });
  assert.deepEqual([await ann.balance('BTC'), await ann.balance('ETH')], [was + 60000, 40000]);
  for (const b of [
    { from: 'btc', to: 'btc', amount: 5 },
    { from: 'btc', to: 'eth', amount: 1e9 },
    { from: 'btc', to: 'eth', amount: -5 },
    { from: 'btc', to: 'xyz', amount: 5 },
  ])
    assert.equal((await ann.post('swap', { ...b, key: randomUUID() })).status, 400);
  await books();
});

test('two-step sign-in: codes work once, are needed for withdrawals, and recovery codes work once', async () => {
  const gus = s.person();
  await gus.join('Gus');
  const { secret } = await gus.post('two/start');
  const { totpAt } = await import('./totp.mjs');
  const now = () => totpAt(secret, Math.floor(Date.now() / 30000));
  assert.equal((await gus.post('two/finish', { pass: PASS, code: '000000' })).status, 400);
  const on = await gus.post('two/finish', { pass: PASS, code: now() });
  assert.equal(on.codes.length, 8);
  const p = s.person();
  assert.equal((await p.post('login', { name: 'Gus', pass: PASS })).two, true);
  assert.equal(
    (await p.post('login', { name: 'Gus', pass: PASS, code: now() })).status,
    401,
    'the same code can’t be used twice',
  );
  assert.equal((await p.post('login', { name: 'Gus', pass: PASS, code: on.codes[0] })).status, 200);
  assert.equal((await p.post('login', { name: 'Gus', pass: PASS, code: on.codes[0] })).status, 401);
  assert.equal((await gus.post('two/stop', { pass: PASS })).status, 403);
});

test('changing a password signs out everywhere else', async () => {
  const p = s.person();
  await p.post('login', { name: 'Bob', pass: PASS });
  assert.equal((await bob.post('password', { pass: 'wrong', next: 'a new passphrase 8' })).status, 403);
  assert.equal((await bob.post('password', { pass: PASS, next: 'a new passphrase 8' })).status, 200);
  assert.equal((await p.get('overview')).status, 401);
  assert.equal((await bob.get('overview')).status, 200);
});

test('the race: everyone starts level, and it can’t touch the wallet', async () => {
  const was = await bob.balance();
  for (let i = 0; i < 5; i++)
    await finish(
      bob,
      (
        await bob.play(
          ['dice', 'mines', 'blackjack', 'plinko', 'hilo'][i],
          [GOOD.dice, GOOD.mines, {}, GOOD.plinko, {}][i],
          1000,
          { race: true },
        )
      ).round,
    );
  assert.equal(await bob.balance(), was);
  const r = await bob.get('race');
  assert.deepEqual([r.me.rounds, r.top[0].name, r.me.place], [5, 'Bob', 1]);
  assert(!JSON.stringify(r).match(/pass|salt|seed/));
  assert.equal((await bob.post('race/restart')).status, 400);
  await books();
});

test('chat: links, repeats and floods are stopped, three reports hide a message, and only staff can mute', async () => {
  for (const text of ['', '  ', 'go to evil.com', 'join discord . gg/x', 'https://x'])
    assert.equal((await ann.post('chat', { text })).status, 400, text);
  const m = await ann.post('chat', { text: '<img src=x onerror=alert(1)>\u202e hi' });
  assert.equal((await ann.get('chat')).list.at(-1).text, '<img src=x onerror=alert(1)> hi');
  assert.equal((await ann.post('report', { id: m.id })).status, 404);
  const others = [];
  for (const n of ['R_one', 'R_two', 'R_three']) (others.push(s.person()), await others.at(-1).join(n));
  await others[0].post('report', { id: m.id });
  await others[0].post('report', { id: m.id });
  await others[1].post('report', { id: m.id });
  assert((await ann.get('chat')).list.some(x => x.id === m.id));
  await others[2].post('report', { id: m.id });
  assert(!(await ann.get('chat')).list.some(x => x.id === m.id));
  const n = await bob.post('chat', { text: 'morning all' });
  assert.equal((await owner.post('moderate', { id: n.id, mute: 2 })).status, 200);
  assert.equal((await bob.post('chat', { text: 'still here' })).status, 403);
});

test('live updates carry real bets, and a hidden player has no name', async () => {
  await ann.post('prefer', { hidden: true });
  const stream = await s.raw('/api/live');
  const reader = stream.body.getReader();
  const got = (async () => {
    let text = '';
    while (!text.includes('event: bets')) text += new TextDecoder().decode((await reader.read()).value);
    return text;
  })();
  const { round } = await ann.play('dice', GOOD.dice, 777);
  const text = await got;
  assert(text.includes(round.code) && text.includes('"name":null') && !text.includes('Ann'));
  await reader.cancel();
  const f = await ann.get('feed');
  assert.equal(f.latest[0].id, round.code);
  assert(!JSON.stringify(f).includes('Ann'));
  await ann.post('prefer', { hidden: false });
});

test('dashboard: totals, statement and history add up', async () => {
  const o = await ann.get('overview');
  const { list } = await ann.get('transactions');
  assert(list.length && list.every(l => Number.isInteger(l.amount)));
  const csv = await (await s.raw('/api/statement.csv', { headers: { cookie: ann.cookie } })).text();
  const rows = csv
    .split('\r\n')
    .slice(1)
    .map(l => l.split(','));
  const sum = Math.round(rows.reduce((a, r) => a + +r[3], 0) * 100);
  const w = Object.values((await ann.get('start')).me.wallet.balances).reduce((a, b) => a + b, 0);
  assert.equal(sum, w, 'the statement adds up to the wallet');
  const net = o.games.reduce((a, g) => a + g.paid - g.staked, 0);
  assert.equal(o.paidIn - o.paidOut + o.rewards + net, w, 'paid in − paid out + rewards + game results = wallet');
  const v = await ann.get('visits');
  assert.equal(
    v.list.reduce((a, x) => a + x.rounds, 0),
    o.games.reduce((a, g) => a + g.rounds, 0),
  );
});

test('bad requests are turned away', async () => {
  assert.equal((await ann.post('play', '{"a":')).status, 400);
  assert.equal((await ann.post('chat', { text: 'x'.repeat(40000) })).status, 413);
  assert.equal((await ann.get('nope')).status, 404);
  assert.equal((await ann.post('__proto__')).status, 404);
  assert.equal((await ann.get("bets?before=1;DROP TABLE users&game=' OR 1=1")).status, 200);
  assert.equal(
    (await ann.get('bets?game=dice')).list.every(b => b.g === 'dice'),
    true,
  );
});

test('rate limits: password guessing, sign-ups, bets and chat are all slowed down', async () => {
  const t = await boot({ RATE_LIMITS: '1' });
  const [p, q] = [t.person(), t.person()];
  await p.join('Kim');
  const tries = [];
  for (let i = 0; i < 11; i++) tries.push((await q.post('login', { name: 'Kim', pass: 'guess number ' + i })).status);
  assert.deepEqual([tries[0], tries.at(-1)], [401, 429]);
  assert(
    (await Promise.all(Array.from({ length: 40 }, () => p.play('dice', GOOD.dice, 100)))).some(r => r.status === 429),
  );
  const said = [];
  for (let i = 0; i < 6; i++) said.push((await p.post('chat', { text: 'line ' + i })).status);
  assert.equal(said.at(-1), 429);
  const more = [];
  for (let i = 0; i < 5; i++) more.push((await t.person().join('New_' + i)).status);
  assert.equal(more.at(-1), 429);
  await t.end();
});

test('the live-money gate stays shut, whatever is recorded against it', async () => {
  let g = (await owner.get('admin/overview')).gate;
  assert.equal(g.open, false);
  for (const i of g.items) await owner.post('admin/gate', { item: i.id, evidence: 'TEST-REF' });
  g = (await owner.get('admin/overview')).gate;
  assert(g.items.every(i => i.evidence));
  assert.equal(g.open, false);
  const db = new DatabaseSync(join(s.dir, 'vanta.db'));
  assert.throws(
    () => db.exec("INSERT INTO accounts(owner,book,asset,kind) VALUES(1,'live','BTC','cash')"),
    /switched off/,
  );
  assert.throws(() => db.exec("UPDATE accounts SET book='live'"), /can't change book/);
  assert.throws(
    () =>
      db.exec(
        "INSERT INTO payments(code,key,user,way,book,asset,amount,provider,state,made,updated) VALUES('a','a',1,'in','live','BTC',5,'x','waiting',1,1)",
      ),
    /CHECK/,
  );
  for (const sql of [
    'UPDATE entries SET amount=1',
    'DELETE FROM entries',
    'DELETE FROM transfers',
    'UPDATE audit SET detail=1',
    'DELETE FROM audit',
    "UPDATE rounds SET pay=1e6 WHERE state='done'",
    'DELETE FROM rounds',
    'DELETE FROM payment_events',
  ])
    assert.throws(() => db.exec(sql), /can't be/, sql);
  db.close();
});

test('closing an account removes the person and keeps the books', async () => {
  const hal = s.person();
  await hal.join('Hal');
  await hal.fund(2000);
  await hal.play('dice', GOOD.dice, 100);
  assert.equal((await hal.post('close', { pass: 'nope' })).status, 403);
  assert.equal((await hal.post('close', { pass: PASS })).status, 200);
  assert.equal((await hal.get('overview')).status, 401);
  assert.equal((await s.person().post('login', { name: 'Hal', pass: PASS })).status, 401);
  assert(!JSON.stringify(await owner.get('admin/people')).includes('Hal'));
  await books();
});

test('secrets are never stored or logged in the clear', async () => {
  const db = new DatabaseSync(join(s.dir, 'vanta.db'), { readOnly: true });
  const all = JSON.stringify([
    db.prepare('SELECT * FROM users').all(),
    db.prepare('SELECT * FROM sessions').all(),
    db.prepare('SELECT * FROM audit').all(),
    db.prepare('SELECT * FROM invites').all(),
  ]);
  for (const x of [PASS, ann.cookie.split('=')[1], 'OWNERCODE']) assert(!all.includes(x));
  for (const x of db.prepare('SELECT hash,secret FROM seeds').all()) assert(!/^[0-9a-f]{64}$/.test(x.secret));
  db.close();
});

test('backup and restore: a killed server loses nothing, and a backup brings everything back', async () => {
  const was = await ann.balance();
  const { round } = await ann.play('mines', { mines: 1 }, 500);
  const b = await owner.post('admin/backup');
  assert.equal(b.status, 200, b.error);
  await ann.play('dice', GOOD.dice, 100);
  const after = await ann.balance();
  await s.stop('SIGKILL');
  const { dir, port } = s;
  s = await boot({}, dir);
  for (const p of [owner, ann, bob]) Object.assign(p, { ...s.person(), cookie: p.cookie });
  const back = s.person();
  await back.post('login', { name: 'Ann', pass: PASS });
  assert.equal(await back.balance(), after, 'nothing lost when the server is killed');
  assert.equal((await back.get('start')).me.open[0].code, round.code, 'the open round is still there');
  await s.stop();
  const file = join(dir, 'backups', b.name);
  const env = { ...process.env, DATA_DIR: dir, PORT: String(port) };
  const broken = join(mkdtempSync(join(tmpdir(), 'v-')), 'bad.db');
  const bytes = readFileSync(file);
  bytes.fill(7, 20000, 60000);
  writeFileSync(broken, bytes);
  assert.notEqual(
    spawnSync(process.execPath, ['--no-warnings', ROOT + 'server/restore.mjs', broken], { env }).status,
    0,
    'a damaged backup is refused',
  );
  execFileSync(process.execPath, ['--no-warnings', ROOT + 'server/restore.mjs', file], { env });
  assert(readdirSync(dir).some(f => f.includes('before-restore')) && existsSync(join(dir, 'vanta.db')));
  s = await boot({}, dir);
  const again = s.person();
  await again.post('login', { name: 'Ann', pass: PASS });
  assert.equal(await again.balance(), was - 500, 'back to the moment of the backup');
  await finish(again, (await again.get('start')).me.open[0]);
  owner = s.person();
  await owner.post('login', { name: 'Boss', pass: PASS });
  await books();
});

test('if the books are ever changed by hand, play stops by itself', async () => {
  const t = await boot();
  const [o, p] = [t.person(), t.person()];
  await o.join('Boss', { invite: 'OWNERCODE' });
  await p.join('Ivy');
  await p.fund(5000);
  const db = new DatabaseSync(join(t.dir, 'vanta.db'));
  db.exec(
    "UPDATE accounts SET balance=balance+1000000 WHERE owner=(SELECT id FROM users WHERE name='Ivy') AND kind='cash'",
  );
  db.close();
  const c = await o.post('admin/check');
  assert(!c.books.ok && c.frozen);
  assert.equal((await p.play('dice', GOOD.dice, 100)).status, 503);
  await t.end();
});

test('invite-only: each code works once', async () => {
  const t = await boot({ SIGNUP: 'invite' });
  const [o, a, b] = [t.person(), t.person(), t.person()];
  assert.equal((await a.join('Early')).status, 403);
  await o.join('Boss', { invite: 'OWNERCODE' });
  const { code } = await o.post('admin/invite');
  const both = await Promise.all([a.join('First', { invite: code }), b.join('Second', { invite: code })]);
  assert.deepEqual(both.map(x => x.status).sort(), [200, 403]);
  await t.end();
});

test('closed countries can’t join or play, and can still take their money out', async () => {
  const c = await boot({ BLOCKED_COUNTRIES: 'gb, us', TRUST_PROXY: '1', RATE_LIMITS: '1000' });
  const from = (country, path, body, cookie = '') =>
    c.raw('/api/' + path, {
      method: 'POST',
      headers: { 'x-vanta': '1', cookie, ...(country && { 'cf-ipcountry': country }) },
      body: JSON.stringify(body),
    });
  const who = name => ({ name, pass: 'plum teapot 47', adult: true });
  assert.equal((await from('GB', 'signup', who('Brit'))).status, 451);
  assert.equal((await from('us', 'signup', who('Yank'))).status, 451);
  assert.equal((await from('', 'signup', who('Ghost'))).status, 451, 'nobody it can’t place');
  assert.equal((await from('XX', 'signup', who('Ghost'))).status, 451);
  const ok = await from('CW', 'signup', who('Local'));
  assert.equal(ok.status, 200);
  const cookie = ok.headers.get('set-cookie').split(';')[0];
  for (const path of ['play', 'table/bet', 'deposit', 'claim'])
    assert.equal((await from('GB', path, {}, cookie)).status, 451, path);
  // travelling doesn't trap anyone: withdrawing, limits and breaks still answer
  assert.notEqual((await from('GB', 'withdraw', {}, cookie)).status, 451);
  assert.equal((await from('GB', 'safer/break', { ms: 864e5 }, cookie)).status, 200);
  await c.end();
});

test('UK pace rules: five seconds between rounds and no faster play', async () => {
  const t = await boot({ RULES: 'uk' });
  const p = t.person();
  const j = await p.join('Joe');
  assert.deepEqual([j.me.policy.autobet, j.me.policy.fast], [false, false]);
  await p.fund(5000);
  assert.equal((await p.play('crash', { auto: 1.01, pace: 2.5 }, 100)).status, 400);
  assert.equal((await p.play('rush', { buy: true }, SLOTS.rush.buy)).status, 400, 'no feature buys');
  assert.equal((await p.play('dice', GOOD.dice, 100)).status, 200);
  assert.equal((await p.play('limbo', GOOD.limbo, 100)).status, 429);
  await wait(5100);
  assert.equal((await p.play('limbo', GOOD.limbo, 100)).status, 200);
  await t.end();
});
