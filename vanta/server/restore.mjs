/* node server/restore.mjs <backup file>      or: node server/restore.mjs offsite [name]
   Stop the server first. This checks the backup, keeps the database it replaces, and puts the backup in its place. */
import { copyFileSync, existsSync, renameSync, rmSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { config } from './config.mjs';
import { verify } from './backup.mjs';
import { fetchOut, listOut } from './offsite.mjs';

let from = process.argv[2];
if (from === 'offsite') {
  if (!config.offsite) {
    console.error('Set the BACKUP_S3_ settings first');
    process.exit(1);
  }
  const all = await listOut();
  const name = process.argv[3] ? all.find(n => n.includes(process.argv[3])) : all[0];
  if (!name) {
    console.error('There’s no such backup in the store');
    process.exit(1);
  }
  from = join(config.data, 'fetched.db');
  await fetchOut(name, from);
  console.log(`Fetched ${name}`);
}
if (!from || !existsSync(from)) {
  console.error('Give the path of a backup, such as data/backups/vanta-20261227-040000.db');
  process.exit(1);
}
const up = await fetch(`http://127.0.0.1:${config.port}/api/health`, { signal: AbortSignal.timeout(1500) }).then(
  () => true,
  () => false,
);
if (up) {
  console.error('Vanta is still running. Stop it first');
  process.exit(1);
}
const check = verify(resolve(from));
if (!check.ok) {
  console.error('That backup is damaged, so nothing was changed');
  process.exit(1);
}
const to = join(config.data, 'vanta.db');
const kept = `${to}.before-restore-${Date.now()}`;
copyFileSync(resolve(from), to + '.new');
if (existsSync(to)) renameSync(to, kept);
for (const x of ['-wal', '-shm'])
  if (existsSync(to + x)) existsSync(kept) ? renameSync(to + x, kept + x) : rmSync(to + x);
renameSync(to + '.new', to);
console.log(`Restored ${check.users} accounts, ${check.rounds} rounds and ${check.transfers} transfers.`);
if (existsSync(kept)) console.log(`The old database is at ${kept}`);
