// An authenticator app in a few lines, written apart from the server's own so each checks the other.
import { createHmac } from 'node:crypto';
export function totpAt(secret, step) {
  let bits = 0n;
  for (const c of secret) bits = (bits << 5n) | BigInt('ABCDEFGHIJKLMNOPQRSTUVWXYZ234567'.indexOf(c));
  const key = Buffer.from(bits.toString(16).padStart((secret.length * 5) / 4, '0'), 'hex');
  const msg = Buffer.from(step.toString(16).padStart(16, '0'), 'hex');
  const h = createHmac('sha1', key).update(msg).digest();
  return String((h.readUInt32BE(h[19] & 15) & 0x7fffffff) % 1e6).padStart(6, '0');
}
