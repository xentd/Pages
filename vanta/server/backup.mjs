/* Backups: a full copy taken while Vanta keeps running, opened and checked before it counts, and old ones cleared away.
   The master key is never in a backup. Keep a copy of it somewhere else, because seeds can't be read without it. */
import { backup as copy, DatabaseSync } from 'node:sqlite';
import { createHash } from 'node:crypto';
import { createReadStream, existsSync, mkdirSync, readdirSync, renameSync, rmSync, statSync } from 'node:fs';
import { join } from 'node:path';

const NAME = /^vanta-\d{8}-\d{6}(-\d+)?\.db$/;
/** Opens a copy read-only and proves it's whole and that its books balance. */
export function verify(file) {
  const d = new DatabaseSync(file, { readOnly: true });
  try {
    const whole =
      d.prepare('PRAGMA integrity_check').get().integrity_check === 'ok' &&
      !d.prepare('PRAGMA foreign_key_check').get();
    const books = !d
      .prepare(
        'SELECT 1 FROM accounts a LEFT JOIN entries e ON e.account=a.id GROUP BY a.id HAVING a.balance<>COALESCE(SUM(e.amount),0) LIMIT 1',
      )
      .get();
    return {
      ok: whole && books,
      users: d.prepare("SELECT COUNT(*) n FROM users WHERE role<>'house'").get().n,
      rounds: d.prepare('SELECT COUNT(*) n FROM rounds').get().n,
      transfers: d.prepare('SELECT COUNT(*) n FROM transfers').get().n,
    };
  } finally {
    d.close();
  }
}
const digest = file =>
  new Promise((ok, no) => {
    const h = createHash('sha256');
    createReadStream(file)
      .on('data', x => h.update(x))
      .on('end', () => ok(h.digest('hex')))
      .on('error', no);
  });

export async function backup(db, dir, keep = 14) {
  mkdirSync(dir, { recursive: true, mode: 0o700 });
  const stamp = new Date().toISOString().replace(/[-:]/g, '').replace('T', '-').slice(0, 15);
  let name = `vanta-${stamp}.db`;
  for (let i = 2; existsSync(join(dir, name)); i++) name = `vanta-${stamp}-${i}.db`;
  const part = join(dir, name + '.part');
  await copy(db, part);
  const d = new DatabaseSync(part);
  d.exec('PRAGMA journal_mode=DELETE'); // so the copy is one file on its own
  d.close();
  const check = verify(part);
  if (!check.ok) {
    rmSync(part);
    throw new Error('The backup failed its checks and was thrown away');
  }
  renameSync(part, join(dir, name));
  for (const old of list(dir).slice(keep)) rmSync(join(dir, old.name));
  return { name, sha256: await digest(join(dir, name)), ...check };
}
export const list = dir =>
  existsSync(dir)
    ? readdirSync(dir)
        .filter(f => NAME.test(f))
        .sort()
        .reverse()
        .map(name => ({ name, size: statSync(join(dir, name)).size, t: statSync(join(dir, name)).mtimeMs }))
    : [];
