/* Small shared pieces: errors meant for the player, encryption, rate limits and random codes. */
import { createCipheriv, createDecipheriv, createHash, createHmac, randomBytes, randomInt } from 'node:crypto';
import { config } from './config.mjs';

/** An error whose message is safe to show the player. Anything else is reported as a generic fault. */
export class Refusal extends Error {
  constructor(code, message, extra) {
    super(message);
    this.code = code;
    this.extra = extra;
  }
}
export const refuse = (code, message, extra) => {
  throw new Refusal(code, message, extra);
};
export const sha = s => createHash('sha256').update(s).digest('hex');
export const hmacHex = (key, s) => createHmac('sha256', key).update(s).digest('hex');

/** AES-256-GCM. `about` ties a secret to its place, so it can't be copied from one row to another. */
export function seal(text, about) {
  const iv = randomBytes(12);
  const c = createCipheriv('aes-256-gcm', config.key, iv).setAAD(Buffer.from(about));
  return Buffer.concat([iv, c.update(text, 'utf8'), c.final(), c.getAuthTag()]).toString('base64');
}
export function unseal(box, about) {
  const b = Buffer.from(box, 'base64');
  const d = createDecipheriv('aes-256-gcm', config.key, b.subarray(0, 12)).setAAD(Buffer.from(about));
  d.setAuthTag(b.subarray(-16));
  return d.update(b.subarray(12, -16), undefined, 'utf8') + d.final('utf8');
}

const LETTERS = '23456789ABCDEFGHJKLMNPQRSTUVWXYZ';
export const code = (n = 10) => Array.from({ length: n }, () => LETTERS[randomInt(LETTERS.length)]).join('');

/** Plain text from a player: no control or invisible characters, single spaces, cut to length. */
export const clean = (v, max) =>
  typeof v === 'string'
    ? v
        .normalize('NFKC')
        .replace(/[\p{C}\p{Zl}\p{Zp}]/gu, '')
        .replace(/\s+/g, ' ')
        .trim()
        .slice(0, max)
    : '';

const hits = new Map();
/** Allows `max` calls per `ms` for each key. */
export function limit(key, max, ms, message = 'Too fast. Wait a moment and try again') {
  const now = Date.now();
  const recent = (hits.get(key)?.times || []).filter(t => now - t < ms);
  if (recent.length >= max * config.rate) {
    hits.set(key, { times: recent, ms });
    refuse(429, message);
  }
  recent.push(now);
  hits.set(key, { times: recent, ms });
}
setInterval(() => {
  const now = Date.now();
  for (const [k, h] of hits) if (now - h.times.at(-1) > h.ms) hits.delete(k);
}, 6e4).unref();
