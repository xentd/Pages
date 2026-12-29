/* Starts real Vanta servers with empty databases, and signs players in over real HTTP. */
import { spawn } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { randomUUID } from 'node:crypto';

export const ROOT = new URL('..', import.meta.url).pathname;
export const wait = ms => new Promise(f => setTimeout(f, ms));
let port = 10000 + Math.floor(Math.random() * 22000); // below the range the system hands out itself

export async function boot(env = {}, dir = mkdtempSync(join(tmpdir(), 'vanta-'))) {
  const at = ++port;
  const child = spawn(process.execPath, ['--no-warnings', ROOT + 'server/index.mjs'], {
    env: {
      ...process.env,
      PORT: at,
      DATA_DIR: dir,
      OWNER_CODE: 'OWNERCODE',
      SIGNUP: 'open',
      RATE_LIMITS: '1000',
      SANDBOX_DELAY: '150',
      SPORTS_FEED: 'off', // the tests never bother the real source
      ...env,
    },
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  const s = { dir, port: at, base: `http://127.0.0.1:${at}`, errors: '', child };
  child.stderr.on('data', d => (s.errors += d));
  await new Promise((ok, no) => {
    child.stdout.once('data', ok);
    child.once('exit', c => no(new Error(`Server stopped (${c}): ${s.errors}`)));
  });
  s.stop = (how = 'SIGTERM') =>
    new Promise(f => (child.exitCode !== null ? f() : (child.once('exit', f), child.kill(how))));
  s.end = async () => {
    await s.stop('SIGKILL');
    rmSync(dir, { recursive: true, force: true });
  };
  s.raw = (path, o) => fetch(s.base + path, o);
  /** A person with their own cookie. */
  s.person = () => {
    const p = { cookie: '' };
    const read = async r => {
      const set = r.headers.get('set-cookie');
      if (set) p.cookie = set.split(';')[0];
      return { status: r.status, ...(await r.json().catch(() => ({}))) };
    };
    p.get = async path => read(await fetch(`${s.base}/api/${path}`, { headers: { cookie: p.cookie } }));
    p.post = async (path, body = {}, headers = {}) =>
      read(
        await fetch(`${s.base}/api/${path}`, {
          method: 'POST',
          headers: { cookie: p.cookie, 'x-vanta': '1', 'content-type': 'application/json', ...headers },
          body: typeof body === 'string' ? body : JSON.stringify(body),
        }),
      );
    p.join = async (name, extra) => ((p.name = name), p.post('signup', { name, pass: PASS, adult: true, ...extra }));
    p.play = (game, params, bet, o = {}) =>
      p.post('play', { game, params, bet, coin: 'usdt', key: randomUUID(), ...o });
    p.move = (r, move) => p.post('move', { code: r.code, step: r.step, move });
    p.balance = async (coin = 'USDT') => (await p.get('start')).me.wallet.balances[coin] || 0;
    /** Puts sandbox money in, the same way a player does. */
    p.fund = async (amount, coin = 'usdt') => {
      const d = await p.post('deposit', { coin, amount, key: randomUUID() });
      if (d.status !== 200) throw new Error(d.error);
      await p.post('sandbox/pay', { code: d.payment.code });
      for (let i = 0; i < 100; i++) {
        const got = (await p.get('payments')).list.find(x => x.code === d.payment.code);
        if (got.state === 'done') return got;
        await wait(100);
      }
      throw new Error('Deposit never arrived');
    };
    return p;
  };
  return s;
}
export const PASS = 'plum teapot 47';
