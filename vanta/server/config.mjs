/* Every setting the server reads from its environment, checked once at start-up. */
import { randomBytes } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const env = process.env;
const DATA = resolve(env.DATA_DIR || './data');
mkdirSync(DATA, { recursive: true, mode: 0o700 });

/** The master key encrypts unrevealed game seeds and two-step secrets. Losing it makes both unreadable. */
function masterKey() {
  if (env.VANTA_KEY) {
    if (!/^[0-9a-f]{64}$/i.test(env.VANTA_KEY)) throw new Error('VANTA_KEY must be 64 hex characters');
    return Buffer.from(env.VANTA_KEY, 'hex');
  }
  const file = join(DATA, 'master.key');
  if (!existsSync(file)) writeFileSync(file, randomBytes(32).toString('hex'), { mode: 0o600, flag: 'wx' });
  return Buffer.from(readFileSync(file, 'utf8').trim(), 'hex');
}
const pick = (value, options, fallback) => (options.includes(value) ? value : fallback);

export const config = {
  port: +(env.PORT || 8787),
  livePace: +(env.LIVE_PACE || 1), // the tests run live tables faster than real time
  data: DATA,
  /** Where people reach this copy, such as https://play.example.com/, so shared links show the right picture. */
  url: env.SITE_URL ? new URL(env.SITE_URL).href : '',
  site: resolve(dirname(fileURLToPath(import.meta.url)), '..'),
  key: masterKey(),
  /** Who can open an account: anyone, people with an invite, or nobody. */
  signup: pick(env.SIGNUP, ['open', 'invite', 'closed'], 'invite'),
  /** One-time code that makes the first account the owner. Printed at start-up if it isn't set. */
  ownerCode: env.OWNER_CODE || '',
  /** "uk" applies the live-money pace rules to test play as well. */
  rules: pick(env.RULES, ['standard', 'uk'], 'standard'),
  proxy: env.TRUST_PROXY === '1',
  /** Countries that can't join, pay in or play, as two-letter codes: BLOCKED_COUNTRIES=GB,US. The proxy in front says where
      someone is, in the header named here, and when a list is set, anyone it can't place is turned away too. */
  closedTo: (env.BLOCKED_COUNTRIES || '')
    .toUpperCase()
    .split(',')
    .map(s => s.trim())
    .filter(Boolean),
  countryHeader: (env.COUNTRY_HEADER || 'cf-ipcountry').toLowerCase(),
  blocked: (env.BLOCKED_WORDS || '')
    .toLowerCase()
    .split(',')
    .map(s => s.trim())
    .filter(Boolean),
  /** Multiplies every rate limit. Only the tests change it. */
  rate: +(env.RATE_LIMITS || 1),
  reviewOver: Math.round(+(env.REVIEW_WITHDRAWALS_OVER || 5000) * 100),
  backupsKept: +(env.BACKUPS_KEPT || 14),
  /** How fast the sandbox payment provider confirms, in milliseconds. */
  sandboxDelay: +(env.SANDBOX_DELAY || 2500),
};
