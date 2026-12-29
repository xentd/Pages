/* Accounts and sign-in: scrypt passwords, two-step codes, HttpOnly cookies, and a list of signed-in devices. */
import { createHmac, randomBytes, scrypt, timingSafeEqual } from 'node:crypto';
import { promisify } from 'node:util';
import { q, atomic } from './db.mjs';
import { config } from './config.mjs';
import { audit } from './audit.mjs';
import { newSeeds } from './fair.mjs';
import { notify } from './notices.mjs';
import { code, clean, limit, refuse, seal, sha, unseal } from './util.mjs';

const DAY = 864e5;
const IDLE = 30 * DAY;
const COST = { N: 2 ** 16, r: 8, p: 1, maxmem: 128 * 1024 * 1024 };
const kdf = promisify(scrypt);
const hashPass = async (pass, salt) => (await kdf(pass, salt, 32, COST)).toString('hex');
const same = (a, b) => a.length === b.length && timingSafeEqual(Buffer.from(a), Buffer.from(b));

/** Hashing takes real memory, so only a few run at once. The rest wait their turn. */
let running = 0;
const queue = [];
async function slot(f) {
  if (running >= 3) {
    if (queue.length > 40) refuse(503, 'Busy right now. Try again in a moment');
    await new Promise(go => queue.push(go));
  }
  running++;
  try {
    return await f();
  } finally {
    running--;
    queue.shift()?.();
  }
}

const NAME = /^[A-Za-z0-9_]{3,16}$/;
const plain = s =>
  s
    .toLowerCase()
    .replace(/[@4]/g, 'a')
    .replace(/3/g, 'e')
    .replace(/[1!|]/g, 'i')
    .replace(/0/g, 'o')
    .replace(/[5$]/g, 's')
    .replace(/7/g, 't')
    .replace(/[^a-z]/g, '');
export const rude = s => config.blocked.some(w => plain(s).includes(plain(w)));
const COMMON = ['password', '12345678', 'qwertyui', 'iloveyou', 'letmein1', 'vantavanta', 'casino123'];
function goodPassword(pass, name) {
  if (typeof pass !== 'string' || pass.length < 10 || pass.length > 128)
    refuse(400, 'Passwords need 10 to 128 characters');
  const low = pass.toLowerCase();
  if (COMMON.some(c => low.startsWith(c)) || low.includes(name.toLowerCase()) || new Set(low).size < 5)
    refuse(400, 'That password is too easy to guess');
}

export let ownerCode = '';
export function prepareOwner() {
  if (!q("SELECT 1 FROM users WHERE role='owner'").get()) ownerCode = config.ownerCode || code(12);
  return ownerCode;
}
const DEVICE = [
  [/iPhone/, 'iPhone'],
  [/iPad/, 'iPad'],
  [/Android/, 'Android'],
  [/Macintosh/, 'Mac'],
  [/Windows/, 'Windows'],
  [/CrOS/, 'Chromebook'],
  [/Linux/, 'Linux'],
];
const APP = [
  [/Edg/, 'Edge'],
  [/OPR/, 'Opera'],
  [/Firefox|FxiOS/, 'Firefox'],
  [/Chrome|CriOS/, 'Chrome'],
  [/Safari/, 'Safari'],
];
const deviceName = ua =>
  `${APP.find(([r]) => r.test(ua))?.[1] || 'Browser'} on ${DEVICE.find(([r]) => r.test(ua))?.[1] || 'unknown device'}`;

function openSession(user, ua) {
  const token = randomBytes(32).toString('hex');
  const now = Date.now();
  q('INSERT INTO sessions(hash,id,user,made,seen,until,device) VALUES(?,?,?,?,?,?,?)').run(
    sha(token),
    code(8),
    user,
    now,
    now,
    now + IDLE,
    deviceName(String(ua || '').slice(0, 300)),
  );
  return token;
}
/** The signed-in player, from the session cookie. */
export function whoIs(token) {
  if (!/^[0-9a-f]{64}$/.test(token || '')) return null;
  const now = Date.now();
  const s = q('SELECT * FROM sessions WHERE hash=? AND until>?').get(sha(token), now);
  const u = s && q("SELECT * FROM users WHERE id=? AND status='active'").get(s.user);
  if (!u) return null;
  if (now - s.seen > 6e4)
    q('UPDATE sessions SET seen=?, until=? WHERE hash=?').run(now, Math.min(now + IDLE, s.made + 180 * DAY), s.hash);
  return { ...u, session: s };
}

export async function signup({ name, pass, adult, invite }, ip, ua) {
  if (config.signup === 'closed' && !ownerCode) refuse(403, 'New accounts are closed');
  if (!NAME.test(name || '')) refuse(400, 'Names are 3 to 16 letters, numbers or underscores');
  if (rude(name)) refuse(400, 'Pick a different name');
  goodPassword(pass, name);
  if (adult !== true) refuse(400, 'You need to be 18 or over');
  limit('signup' + ip, 5, 36e5, 'Too many new accounts from here. Try again later');
  const typed = clean(invite, 40).toUpperCase();
  const owner = !!ownerCode && typed.length > 0 && same(sha(typed), sha(ownerCode.toUpperCase()));
  const now = Date.now();
  const ticket = () => q('SELECT * FROM invites WHERE hash=? AND used_by IS NULL AND until>?').get(sha(typed), now);
  if (!owner && config.signup !== 'open' && !ticket()) refuse(403, 'You need a valid invite code');
  const salt = randomBytes(16).toString('hex');
  const hash = await slot(() => hashPass(pass, salt));
  const id = atomic(() => {
    if (q('SELECT 1 FROM users WHERE name=?').get(name)) refuse(409, 'That name is taken');
    if (owner && q("SELECT 1 FROM users WHERE role='owner'").get()) refuse(403, 'You need a valid invite code');
    const id = Number(
      q('INSERT INTO users(name,pass,salt,role,made,adult_at) VALUES(?,?,?,?,?,?)').run(
        name,
        hash,
        salt,
        owner ? 'owner' : 'player',
        now,
        now,
      ).lastInsertRowid,
    );
    if (!owner && config.signup !== 'open') {
      const used = q('UPDATE invites SET used_by=? WHERE hash=? AND used_by IS NULL AND until>?').run(
        id,
        sha(typed),
        now,
      );
      if (!used.changes) refuse(403, 'You need a valid invite code');
    }
    q('INSERT INTO rewards(user) VALUES(?)').run(id);
    newSeeds(id);
    audit(id, id, 'account opened', { role: owner ? 'owner' : 'player' });
    return id;
  });
  if (owner) ownerCode = '';
  return openSession(id, ua);
}

// ---- two-step codes (TOTP, RFC 6238) ----
const B32 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
const base32 = buf => {
  let bits = '';
  for (const b of buf) bits += b.toString(2).padStart(8, '0');
  return bits
    .match(/.{1,5}/g)
    .map(x => B32[parseInt(x.padEnd(5, '0'), 2)])
    .join('');
};
const unbase32 = s =>
  Buffer.from(
    [...s]
      .map(c => B32.indexOf(c).toString(2).padStart(5, '0'))
      .join('')
      .match(/.{8}/g)
      .map(x => parseInt(x, 2)),
  );
export function totpAt(secret, step) {
  const msg = Buffer.alloc(8);
  msg.writeBigUInt64BE(BigInt(step));
  const h = createHmac('sha1', unbase32(secret)).update(msg).digest();
  const at = h[19] & 15;
  return String((h.readUInt32BE(at) & 0x7fffffff) % 1e6).padStart(6, '0');
}
/** Accepts the current code and its neighbours, and never the same one twice. */
function checkTotp(u, typed) {
  const given = String(typed || '').replace(/\s/g, '');
  if (/^\d{6}$/.test(given)) {
    const now = Math.floor(Date.now() / 30000);
    const secret = unseal(u.totp, 'totp' + u.id);
    for (const step of [now, now - 1, now + 1])
      if (step > u.totp_step && same(totpAt(secret, step), given))
        return q('UPDATE users SET totp_step=? WHERE id=? AND totp_step<?').run(step, u.id, step).changes === 1;
    return false;
  }
  return q('DELETE FROM recovery WHERE user=? AND hash=?').run(u.id, sha(given.toUpperCase())).changes === 1;
}

const checkPass = async (u, pass) => {
  const got = await slot(() => hashPass(String(pass || '').slice(0, 128), u?.salt || 'nobody'));
  return !!u && same(got, u.pass);
};
/** Asks for the password (and two-step code) again before anything sensitive. */
export async function confirm(u, { pass, code: two }) {
  limit('confirm' + u.id, 8, 9e5, 'Too many tries. Wait 15 minutes');
  if (!(await checkPass(u, pass))) refuse(403, 'Wrong password');
  if (u.totp_on && !checkTotp(u, two)) refuse(403, 'Wrong two-step code', { two: true });
}
export async function login({ name, pass, code: two }, ip, ua) {
  const typed = String(name || '').slice(0, 16);
  limit('login' + ip, 20, 9e5, 'Too many tries. Wait 15 minutes');
  // counted for each place someone is trying from, so a stranger's guesses can't lock the owner of the name out
  limit(`login:${ip}:${typed.toLowerCase()}`, 10, 9e5, 'Too many tries. Wait 15 minutes');
  limit('login:' + typed.toLowerCase(), 200, 9e5, 'Too many tries. Wait 15 minutes');
  const u = q("SELECT * FROM users WHERE name=? AND role<>'house'").get(typed);
  const ok = await checkPass(u, pass); // takes the same time whether or not the name exists
  if (!ok || u.status === 'closed') {
    if (u) audit(0, u.id, 'sign-in failed', {});
    refuse(401, 'Wrong name or password');
  }
  if (u.status === 'locked') refuse(403, 'This account is locked. Ask whoever runs this Vanta');
  if (u.totp_on) {
    if (!two) refuse(401, 'Enter the code from your authenticator app', { two: true });
    if (!checkTotp(u, two)) {
      audit(0, u.id, 'two-step code failed', {});
      refuse(401, 'Wrong two-step code', { two: true });
    }
  }
  const device = deviceName(String(ua || '').slice(0, 300));
  const known = q('SELECT 1 FROM sessions WHERE user=? AND device=?').get(u.id, device);
  const token = openSession(u.id, ua);
  audit(u.id, u.id, 'signed in', { device });
  if (!known) notify(u.id, 'device', { device });
  return token;
}

export const security = u => ({
  two: !!u.totp_on,
  codes: q('SELECT COUNT(*) n FROM recovery WHERE user=?').get(u.id).n,
  devices: q('SELECT id,device,made,seen FROM sessions WHERE user=? AND until>? ORDER BY seen DESC')
    .all(u.id, Date.now())
    .map(s => ({ ...s, here: s.id === u.session.id })),
  events: q('SELECT t,action,detail FROM audit WHERE subject=? ORDER BY id DESC LIMIT 30')
    .all(u.id)
    .map(e => ({ ...e, detail: JSON.parse(e.detail) })),
});
export function signOut(u, id) {
  const gone =
    id === 'others'
      ? q('DELETE FROM sessions WHERE user=? AND id<>?').run(u.id, u.session.id)
      : q('DELETE FROM sessions WHERE user=? AND id=?').run(u.id, id || u.session.id);
  if (gone.changes) audit(u.id, u.id, id === 'others' ? 'signed out other devices' : 'signed out', {});
}
export async function changePassword(u, b) {
  goodPassword(b.next, u.name);
  await confirm(u, b);
  const salt = randomBytes(16).toString('hex');
  const hash = await slot(() => hashPass(b.next, salt));
  atomic(() => {
    q('UPDATE users SET pass=?, salt=? WHERE id=?').run(hash, salt, u.id);
    q('DELETE FROM sessions WHERE user=? AND id<>?').run(u.id, u.session.id);
    audit(u.id, u.id, 'password changed', {});
    notify(u.id, 'password');
  });
}
/** Lets someone back in with a one-time code from whoever runs this Vanta. Every other device is signed out, and for the
    next day withdrawals wait for a person to look at them. */
export async function useReset({ name, reset, next }, ip, ua) {
  limit('reset' + ip, 8, 9e5, 'Too many tries. Wait 15 minutes');
  const typed = clean(reset, 40).toUpperCase();
  const find = () =>
    q(
      "SELECT r.*, u.name FROM resets r JOIN users u ON u.id=r.user WHERE r.hash=? AND r.used IS NULL AND r.until>? AND u.name=? AND u.status='active'",
    ).get(sha(typed), Date.now(), String(name || '').slice(0, 16)) ||
    refuse(403, 'That code isn’t right, or it has run out');
  const r = find();
  goodPassword(next, r.name);
  const salt = randomBytes(16).toString('hex');
  const hash = await slot(() => hashPass(next, salt));
  atomic(() => {
    find();
    q('UPDATE resets SET used=? WHERE hash=?').run(Date.now(), r.hash);
    q('UPDATE users SET pass=?, salt=?, held_until=? WHERE id=?').run(hash, salt, Date.now() + DAY, r.user);
    if (r.two) {
      q('UPDATE users SET totp_on=0, totp=NULL WHERE id=?').run(r.user);
      q('DELETE FROM recovery WHERE user=?').run(r.user);
    }
    q('DELETE FROM sessions WHERE user=?').run(r.user);
    audit(r.user, r.user, 'password reset with a code', { two: !!r.two });
    notify(r.user, 'reset');
  });
  return openSession(r.user, ua);
}
export function startTwoStep(u) {
  if (u.totp_on) refuse(400, 'Two-step sign-in is already on');
  const secret = base32(randomBytes(20));
  q('UPDATE users SET totp=?, totp_step=0 WHERE id=?').run(seal(secret, 'totp' + u.id), u.id);
  return { secret, link: `otpauth://totp/Vanta:${u.name}?secret=${secret}&issuer=Vanta` };
}
export async function finishTwoStep(u, b) {
  if (!u.totp || u.totp_on) refuse(400, 'Start again');
  await confirm(u, b);
  if (!checkTotp(u, b.code)) refuse(400, 'That code doesn’t match. Check your phone’s clock and try the next one');
  const codes = Array.from({ length: 8 }, () => code(10));
  atomic(() => {
    q('UPDATE users SET totp_on=1 WHERE id=?').run(u.id);
    q('DELETE FROM recovery WHERE user=?').run(u.id);
    codes.forEach(c => q('INSERT INTO recovery VALUES(?,?)').run(u.id, sha(c)));
    audit(u.id, u.id, 'two-step sign-in turned on', {});
  });
  return { codes };
}
export async function stopTwoStep(u, b) {
  await confirm(u, b);
  atomic(() => {
    q('UPDATE users SET totp_on=0, totp=NULL WHERE id=?').run(u.id);
    q('DELETE FROM recovery WHERE user=?').run(u.id);
    audit(u.id, u.id, 'two-step sign-in turned off', {});
  });
}
/** Closes an account. The name and sign-in go, and the money records stay, because the books have to keep adding up. */
export async function closeAccount(u, b) {
  await confirm(u, b);
  if (u.excluded) refuse(403, 'You can close the account once your self-exclusion ends');
  if (u.role === 'owner') refuse(403, 'The owner’s account can’t be closed from here');
  if (q("SELECT 1 FROM rounds WHERE user=? AND state='open'").get(u.id)) refuse(400, 'Finish your open games first');
  if (q("SELECT 1 FROM slips WHERE user=? AND state='open'").get(u.id))
    refuse(400, 'Wait for your football bets to settle first');
  if (q("SELECT 1 FROM payments WHERE user=? AND state IN ('confirming','review','sending')").get(u.id))
    refuse(400, 'Wait for your payments to finish first');
  atomic(() => {
    q("UPDATE users SET name=?, pass='', salt='', status='closed', totp=NULL, totp_on=0, favs='[]' WHERE id=?").run(
      'closed_' + u.id,
      u.id,
    );
    for (const t of ['sessions', 'recovery', 'limits']) q(`DELETE FROM ${t} WHERE user=?`).run(u.id);
    q('DELETE FROM reports WHERE msg IN (SELECT id FROM chat WHERE user=?)').run(u.id);
    q('DELETE FROM chat WHERE user=?').run(u.id);
    audit(u.id, u.id, 'account closed', {});
  });
}
