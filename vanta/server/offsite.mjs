/* Copies of backups kept somewhere else, in any S3-compatible bucket. Each is encrypted here first with a key made from
   VANTA_KEY, so the store never sees anyone's data, and nobody without that key can open one. */
import { createCipheriv, createDecipheriv, createHash, createHmac, hkdfSync, randomBytes } from 'node:crypto';
import { createReadStream, createWriteStream, openSync, readSync, closeSync, statSync, rmSync } from 'node:fs';
import { basename } from 'node:path';
import { Readable } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import { config } from './config.mjs';

const MAGIC = Buffer.from('VANTAB1\n');
const key = () => Buffer.from(hkdfSync('sha256', config.key, '', 'vanta offsite backup', 32));
const state = { at: 0, name: null, error: null };
export const offsiteStatus = () => ({ on: !!config.offsite, ...state });

export async function lock(from, to) {
  const iv = randomBytes(12);
  const c = createCipheriv('aes-256-gcm', key(), iv).setAAD(MAGIC);
  const out = createWriteStream(to, { mode: 0o600 });
  out.write(Buffer.concat([MAGIC, iv]));
  await pipeline(createReadStream(from), c, out, { end: false });
  await new Promise((ok, no) => out.end(c.getAuthTag(), e => (e ? no(e) : ok())));
}
export async function unlock(from, to) {
  const size = statSync(from).size;
  const fd = openSync(from, 'r');
  const head = Buffer.alloc(20);
  const tag = Buffer.alloc(16);
  readSync(fd, head, 0, 20, 0);
  readSync(fd, tag, 0, 16, size - 16);
  closeSync(fd);
  if (!head.subarray(0, 8).equals(MAGIC)) throw new Error('That isn’t a Vanta backup');
  const d = createDecipheriv('aes-256-gcm', key(), head.subarray(8)).setAAD(MAGIC);
  d.setAuthTag(tag);
  await pipeline(createReadStream(from, { start: 20, end: size - 17 }), d, createWriteStream(to, { mode: 0o600 }));
}

// ---- just enough of the S3 protocol: a signed PUT, GET, DELETE and list ----
const sha = s => createHash('sha256').update(s).digest('hex');
const mac = (k, s) => createHmac('sha256', k).update(s).digest();
const enc = s => encodeURIComponent(s).replace(/[!'()*]/g, c => '%' + c.charCodeAt(0).toString(16).toUpperCase());
/** AWS Signature Version 4. */
export function sign({ method, url, headers, payload, region, key: id, secret, now = new Date(), service = 's3' }) {
  const time = now.toISOString().replace(/[-:]|\.\d{3}/g, '');
  const day = time.slice(0, 8);
  const all = { host: url.host, 'x-amz-date': time, ...headers };
  const names = Object.keys(all).sort();
  const query = [...url.searchParams]
    .map(([k, v]) => `${enc(k)}=${enc(v)}`)
    .sort()
    .join('&');
  const ask = [
    method,
    url.pathname,
    query,
    ...names.map(n => `${n}:${String(all[n]).trim()}`),
    '',
    names.join(';'),
    payload,
  ].join('\n');
  const scope = `${day}/${region}/${service}/aws4_request`;
  const k = ['aws4_request', service, region, day].reduceRight((a, b) => mac(a, b), 'AWS4' + secret);
  const signature = mac(k, ['AWS4-HMAC-SHA256', time, scope, sha(ask)].join('\n')).toString('hex');
  return {
    ...headers,
    'x-amz-date': time,
    authorization: `AWS4-HMAC-SHA256 Credential=${id}/${scope}, SignedHeaders=${names.join(';')}, Signature=${signature}`,
  };
}
async function call(method, name, { body, size, query = {} } = {}) {
  const o = config.offsite;
  const url = new URL(`${o.endpoint}/${enc(o.bucket)}${name ? '/' + name.split('/').map(enc).join('/') : ''}`);
  for (const [k, v] of Object.entries(query)) url.searchParams.set(k, v);
  const payload = body ? 'UNSIGNED-PAYLOAD' : sha('');
  const headers = sign({ ...o, method, url, payload, headers: { 'x-amz-content-sha256': payload } });
  const r = await fetch(url, {
    method,
    headers: { ...headers, ...(size !== undefined && { 'content-length': String(size) }) },
    body,
    ...(body && { duplex: 'half' }),
    signal: AbortSignal.timeout(6e5),
  });
  if (!r.ok) throw new Error(`The backup store said ${r.status}: ${(await r.text()).slice(0, 200)}`);
  return r;
}
export async function listOut() {
  const xml = await (await call('GET', '', { query: { 'list-type': '2', prefix: 'vanta/' } })).text();
  return [...xml.matchAll(/<Key>([^<]+)<\/Key>/g)]
    .map(m => m[1])
    .filter(n => n.endsWith('.db.locked'))
    .sort()
    .reverse();
}
/** Encrypts a finished backup, sends it, and clears out the oldest. A failure is remembered and shown, never fatal. */
export async function copyOut(file) {
  const locked = file + '.locked';
  try {
    await lock(file, locked);
    const size = statSync(locked).size;
    const name = 'vanta/' + basename(locked);
    await call('PUT', name, { body: Readable.toWeb(createReadStream(locked)), size });
    const check = await call('GET', name);
    let got = 0;
    for await (const part of check.body) got += part.length;
    if (got !== size) throw new Error('The copy came back a different size');
    for (const old of (await listOut()).slice(config.offsite.kept)) await call('DELETE', old);
    Object.assign(state, { at: Date.now(), name: basename(file), error: null });
    return true;
  } catch (e) {
    state.error = String(e.message || e).slice(0, 200);
    console.error(new Date().toISOString(), 'off-site backup', state.error);
    return false;
  } finally {
    rmSync(locked, { force: true });
  }
}
/** Brings one back and opens it, ready to be checked and restored. */
export async function fetchOut(name, to) {
  const r = await call('GET', name);
  await pipeline(Readable.fromWeb(r.body), createWriteStream(to + '.locked', { mode: 0o600 }));
  await unlock(to + '.locked', to);
  rmSync(to + '.locked');
}
