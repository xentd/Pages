/* Every setting the server reads from its environment, checked once at start-up. */
import { randomBytes } from 'node:crypto';
import { chownSync, existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const env = process.env;
const DATA = resolve(env.DATA_DIR || './data');
mkdirSync(DATA, { recursive: true, mode: 0o700 });
const production = env.NODE_ENV === 'production';
const railway = !!env.RAILWAY_ENVIRONMENT_ID;
if (production) {
  // better not to start than to start and lose everyone's accounts at the next deploy
  const stop = why => {
    console.error(`Vanta didn’t start. ${why}`);
    process.exit(78);
  };
  if (!env.VANTA_KEY) stop('Set VANTA_KEY, and keep a copy of it somewhere safe');
  if (railway && !env.RAILWAY_VOLUME_MOUNT_PATH)
    stop('Add a volume first, or every account would vanish at the next deploy');
  if (railway && !DATA.startsWith(resolve(env.RAILWAY_VOLUME_MOUNT_PATH)))
    stop(`DATA_DIR has to be on the volume, which is at ${env.RAILWAY_VOLUME_MOUNT_PATH}`);
}
/** Containers start as root so they can take over a new disk. This hands the disk to an ordinary user and becomes them. */
if (env.RUN_AS && process.getuid?.() === 0) {
  const id = Number(env.RUN_AS);
  const own = path => {
    chownSync(path, id, id);
    for (const f of readdirSync(path, { withFileTypes: true }))
      f.isDirectory() ? own(join(path, f.name)) : chownSync(join(path, f.name), id, id);
  };
  own(DATA);
  process.setgroups([id]);
  process.setgid(id);
  process.setuid(id);
}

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
  /** Where football fixtures and scores are read from. SPORTS_FEED=off closes the football pages to new bets. */
  sportsFeed: env.SPORTS_FEED || 'https://api.openligadb.de/',
  sportsPace: +(env.SPORTS_PACE || 1), // the tests settle matches faster than real time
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
  /** The header the host's proxy puts the visitor's address in. Without one, the last address in X-Forwarded-For is used:
      the proxy wrote that itself, while anything before it could have been made up by the visitor. */
  ipHeader: (env.CLIENT_IP_HEADER || (railway ? 'x-real-ip' : '')).toLowerCase(),
  production,
  version: (env.RAILWAY_GIT_COMMIT_SHA || env.GIT_COMMIT || '').slice(0, 7) || 'local',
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
  /** A bucket somewhere else for backups, in any S3-compatible store. All five are needed. */
  offsite:
    env.BACKUP_S3_ENDPOINT && env.BACKUP_S3_BUCKET && env.BACKUP_S3_KEY && env.BACKUP_S3_SECRET
      ? {
          endpoint: env.BACKUP_S3_ENDPOINT.replace(/\/$/, ''),
          bucket: env.BACKUP_S3_BUCKET,
          region: env.BACKUP_S3_REGION || 'auto',
          key: env.BACKUP_S3_KEY,
          secret: env.BACKUP_S3_SECRET,
          kept: +(env.BACKUP_S3_KEPT || 60),
        }
      : null,
  /** How fast the sandbox payment provider confirms, in milliseconds. */
  sandboxDelay: +(env.SANDBOX_DELAY || 2500),
};
